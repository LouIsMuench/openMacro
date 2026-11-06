#!/usr/bin/env python3
"""Build frontend/public/local_seed.json from local TrackerApp exports in data_raw/.

Local development helper only — the output contains private health data and is gitignored.

Inputs (newest file of each kind is used):
  data_raw/TrackerApp-*.xlsx  sheets: Calories & Macros, Scale Weight, Weight Trend, Expenditure, Steps
  data_raw/TrackerApp-*.csv   granular food log (one row per logged food)

Cleaning (mirrors frontend/src/lib/cleaning.ts):
  * Isolated early weigh-in cutoff: drop everything before the first date that follows a >180-day gap.
  * Steps < 1000 (incl. 0) -> null (sensor dropout).
  * 0 < calories < 800 -> isPartial = true.

Dependencies: openpyxl only (pure Python; no pandas).
"""
from __future__ import annotations

import csv
import json
import math
import re
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

try:
    import openpyxl
except ImportError:  # pragma: no cover
    sys.exit("openpyxl is required: pip install openpyxl")

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data_raw"
OUT_PATH = ROOT / "frontend" / "public" / "local_seed.json"

GAP_DAYS = 180
MIN_VALID_STEPS = 1000
PARTIAL_KCAL = 800

# CSV column -> catalog/log key for the core nutrients. Everything else lands in `micros`.
CORE_COLUMNS = {
    "Calories (kcal)": "calories",
    "Protein (g)": "protein",
    "Carbs (g)": "carbs",
    "Fat (g)": "fat",
    "Alcohol (g)": "alcohol",
    "Fiber (g)": "fiber",
}
LOG_META_COLUMNS = {"Date", "Time", "Food Name", "Serving Size", "Serving Qty", "Serving Weight (g)"}


def is_classic(path: Path) -> bool:
    """The full export pair: a workbook with separate sheets and a text CSV food log.

    Newer quick exports (one "Quick Export" sheet, sometimes saved as .csv but really a zip/xlsx) are
    skipped here; the in-browser importer reads those too.
    """
    head = path.read_bytes()[:2]
    if path.suffix == ".csv":
        return head != b"PK"
    import openpyxl

    return "Scale Weight" in openpyxl.load_workbook(path, read_only=True).sheetnames


def newest(pattern: str) -> Path:
    files = sorted(f for f in RAW_DIR.glob(pattern) if is_classic(f))
    if not files:
        sys.exit(f"No {pattern} found in {RAW_DIR}")
    return files[-1]


def to_iso(value) -> str | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    s = str(value).strip()
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%d.%m.%Y"):
        try:
            return datetime.strptime(s, fmt).date().isoformat()
        except ValueError:
            pass
    return None


def to_num(value) -> float | None:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


TIME_RE = re.compile(r"^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?$")


def to_24h(value: str | None) -> str | None:
    """`04:00 PM` -> `16:00`. Lenient like importer.ts: the export contains e.g. `00:41 AM`."""
    m = TIME_RE.match((value or "").strip())
    if not m:
        return None
    h = int(m.group(1)) % (12 if m.group(3) else 24)
    if m.group(3) and m.group(3).upper() == "PM":
        h += 12
    return f"{h:02d}:{m.group(2)}"


def read_sheet(wb, name: str) -> list[dict]:
    if name not in wb.sheetnames:
        return []
    rows = list(wb[name].iter_rows(values_only=True))
    if not rows:
        return []
    header = [str(h).strip() if h is not None else "" for h in rows[0]]
    return [dict(zip(header, r)) for r in rows[1:] if any(v is not None for v in r)]


def detect_cutoff(dates: list[str], gap_days: int = GAP_DAYS) -> str | None:
    """Return the first date after the last gap > gap_days, or None if there is no such gap."""
    ds = sorted(set(dates))
    cutoff = None
    for prev, cur in zip(ds, ds[1:]):
        if (date.fromisoformat(cur) - date.fromisoformat(prev)).days > gap_days:
            cutoff = cur
    return cutoff


def r2(x: float | None) -> float | None:
    # Half-up exactly like JS Math.round(x * 100) / 100 (Python round() is half-to-even).
    return None if x is None else math.floor(x * 100 + 0.5) / 100


def main() -> None:
    xlsx_path = newest("TrackerApp-*.xlsx")
    csv_path = newest("TrackerApp-*.csv")
    print(f"xlsx: {xlsx_path.name}\ncsv:  {csv_path.name}")

    wb = openpyxl.load_workbook(xlsx_path, read_only=True, data_only=True)

    weights: dict[str, dict] = {}
    for r in read_sheet(wb, "Scale Weight"):
        d, w = to_iso(r.get("Date")), to_num(r.get("Weight (kg)"))
        if d and w:
            weights[d] = {"scaleWeight": w, "fatPercent": to_num(r.get("Fat Percent"))}

    macros: dict[str, dict] = {}
    for r in read_sheet(wb, "Calories & Macros"):
        d = to_iso(r.get("Date"))
        if d:
            macros[d] = {
                "calories": to_num(r.get("Calories (kcal)")),
                "protein": to_num(r.get("Protein (g)")),
                "carbs": to_num(r.get("Carbs (g)")),
                "fat": to_num(r.get("Fat (g)")),
            }

    steps: dict[str, float | None] = {}
    for r in read_sheet(wb, "Steps"):
        d = to_iso(r.get("Date"))
        if d:
            steps[d] = to_num(r.get("Steps"))

    mf_trend = {to_iso(r.get("Date")): to_num(r.get("Trend Weight (kg)")) for r in read_sheet(wb, "Weight Trend")}
    mf_exp = {to_iso(r.get("Date")): to_num(r.get("Expenditure")) for r in read_sheet(wb, "Expenditure")}

    # --- food log CSV ---
    with csv_path.open(encoding="utf-8-sig", newline="") as fh:
        csv_rows = list(csv.DictReader(fh))

    # --- cutoff from all user-entered activity (weigh-ins + calorie logs + food logs) ---
    activity = list(weights) + [d for d, m in macros.items() if m["calories"]] + [to_iso(r["Date"]) for r in csv_rows]
    cutoff = detect_cutoff([d for d in activity if d])
    start = cutoff or min(d for d in activity if d)
    end = max(d for d in list(mf_trend) + list(mf_exp) + activity if d)
    print(f"cutoff: {cutoff}  grid: {start} .. {end}")

    # --- contiguous daily grid ---
    days = []
    stats = {"stepsNulled": 0, "partialDays": 0}
    d0, d1 = date.fromisoformat(start), date.fromisoformat(end)
    cur = d0
    while cur <= d1:
        iso = cur.isoformat()
        w = weights.get(iso, {})
        m = macros.get(iso, {})
        raw_steps = steps.get(iso)
        clean_steps = raw_steps if raw_steps is not None and raw_steps >= MIN_VALID_STEPS else None
        if raw_steps is not None and clean_steps is None:
            stats["stepsNulled"] += 1
        kcal = m.get("calories")
        is_partial = kcal is not None and 0 < kcal < PARTIAL_KCAL
        stats["partialDays"] += is_partial
        days.append({
            "date": iso,
            "scaleWeight": w.get("scaleWeight"),
            "fatPercent": w.get("fatPercent"),
            "steps": None if clean_steps is None else int(clean_steps),
            "calories": kcal if kcal else None,
            "protein": m.get("protein"),
            "carbs": m.get("carbs"),
            "fat": m.get("fat"),
            "isPartial": is_partial,
            "mfTrendWeight": mf_trend.get(iso),
            "mfExpenditure": mf_exp.get(iso),
        })
        cur += timedelta(days=1)

    # --- food logs + catalog ---
    food_logs = []
    catalog: dict[str, dict] = {}
    for idx, r in enumerate(csv_rows):
        d = to_iso(r.get("Date"))
        if not d or d < start:
            continue
        name = (r.get("Food Name") or "").strip()
        grams = to_num(r.get("Serving Weight (g)"))
        qty = to_num(r.get("Serving Qty"))
        core = {key: to_num(r.get(col)) for col, key in CORE_COLUMNS.items()}
        micros = {
            col: v for col, raw in r.items()
            if col not in LOG_META_COLUMNS and col not in CORE_COLUMNS and (v := to_num(raw)) is not None
        }
        time24 = to_24h(r.get("Time"))
        food_logs.append({
            "id": f"mf-{idx}",
            "date": d,
            "time": time24,
            "foodName": name,
            "servingSize": r.get("Serving Size"),
            "servingQty": qty,
            "servingWeightG": grams,
            **core,
            "micros": micros,
        })

        entry = catalog.setdefault(name, {"name": name, "logCount": 0, "lastLogged": d})
        entry["logCount"] += 1
        # Every unit this food was logged in (latest weight wins) — mirrors importer.ts.
        unit = (r.get("Serving Size") or "").strip()
        if unit and unit != "g" and grams and grams > 0:
            portions = entry.setdefault("portions", [])
            existing = next((p for p in portions if p["label"] == unit), None)
            if existing:
                existing["grams"] = grams
            else:
                portions.append({"label": unit, "grams": grams})
        # Keep nutrient density from the most recent log with a usable gram weight.
        if d >= entry["lastLogged"] or "per100g" not in entry:
            entry["lastLogged"] = d
            total_g = grams * (qty if qty and qty > 0 else 1) if grams else None
            if total_g and total_g > 0:
                f = 100.0 / total_g
                entry["per100g"] = {k: r2(v * f) if v is not None else None for k, v in core.items()}
                entry["micros100g"] = {k: r2(v * f) for k, v in micros.items()}
                entry["defaultServing"] = {"label": r.get("Serving Size"), "qty": qty, "grams": math.floor(total_g * 10 + 0.5) / 10}  # half-up like JS Math.round
            entry["isQuickAdd"] = name.lower() == "quick add"

    foods = sorted(catalog.values(), key=lambda e: (-e["logCount"], e["name"].lower()))
    for i, f in enumerate(foods):
        f["id"] = f"mf-food-{i}"

    seed = {
        "version": 1,
        "meta": {
            "generatedAt": datetime.now().isoformat(timespec="seconds"),
            "sources": [xlsx_path.name, csv_path.name],
            "cutoffDate": cutoff,
            "startDate": start,
            "endDate": end,
            "dayCount": len(days),
            "foodLogCount": len(food_logs),
            "foodCount": len(foods),
            **stats,
        },
        "days": days,
        "foodLogs": food_logs,
        "foods": foods,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(seed, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(json.dumps(seed["meta"], indent=2))
    print(f"wrote {OUT_PATH.relative_to(ROOT)} ({OUT_PATH.stat().st_size / 1024:.0f} KiB)")


if __name__ == "__main__":
    main()
