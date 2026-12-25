# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

openMacro is an open-source, local-first nutrition, weight-trend & expenditure (TDEE) coaching PWA (no workouts; AI is an optional module, off by default).
It is built for **Dual-Mode operation** and is ready for public GitHub releases:
1. **Standalone Local-Only Mode (Default):** Runs 100% client-side in the browser (IndexedDB via `idb-keyval`). Can be hosted as static files on GitHub Pages, Cloudflare Pages, or Vercel with zero backend. Only external network requests go directly from the client to the public Open Food Facts API (`world.openfoodfacts.org`) during barcode scans or food searches.
2. **Optional Self-Hosted Sync Mode (`api` + `web`):** Inspired by `openGym`, users who self-host via Docker (e.g., on a Raspberry Pi) get an optional `node:http` backup/sync server (`api/server.js`) persisting state to `./data/state.json`.

## Project layout

    frontend/  React 19 + Vite + TypeScript + Tailwind v4 PWA (src/views, src/components, src/store, src/lib).
               Builds to static files (`dist/`) deployable to any static host or served via the `web` container.
    api/       optional backend — server.js (Node 22, plain node:http, zero framework).
               Persists user state to ./data/state.json via atomicWrite (write-temp-then-rename).
    web/       multi-stage Dockerfile (builds frontend → nginx) + nginx.conf.template (serves PWA, proxies /api).
    scripts/   local calibration/seed helper (prepare_seed.py) for local testing against raw exports.
    data_raw/  gitignored folder for local spreadsheet exports (*.csv and *.xlsx).
    data/      gitignored runtime persistence folder mounted into the optional api container.

## Commands

    # 1. Frontend dev server (100% standalone local-first mode works without running api)
    cd frontend && npm install && npm run dev

    # 2. Run mathematical & domain unit tests (Vitest)
    cd frontend && npm test
    npx vitest run src/lib/expenditure.test.ts

    # 3. Generate local test seed from gitignored data_raw/ (if present)
    python3 scripts/prepare_seed.py

    # 4. Production static build (for GitHub Pages / Cloudflare / Vercel)
    cd frontend && npm run build

    # 5. Optional self-hosted Docker stack (api + web)
    docker compose up -d --build

## Privacy & GitHub Release Hygiene (CRITICAL)

- **NEVER commit personal user data:** `data_raw/`, `data/`, and `frontend/public/local_seed.json` MUST be in `.gitignore`.
- **Multi-User Onboarding & In-Browser Import:** Because new users cloning the repo or opening the static PWA will start with an empty IndexedDB, the app MUST support:
  1. **Fresh Onboarding Wizard:** Entering sex, age, height (cm), current weight (kg), activity level, and goal to calculate initial expenditure via the Mifflin-St Jeor equation.
  2. **Client-Side Spreadsheet Importer (`src/lib/importer.ts`, `importExportFiles` / store `parseTrackerFiles`, then `importDataset` (replace) or `mergeDataset` (merge)):** Users can select their own `.xlsx` and `.csv` export files directly in the browser UI (parsed client-side via `xlsx` / SheetJS) to populate their historical logs and personal food catalog without needing Python or a backend.
  3. **Local Dev Auto-Seed:** In local development, if `/local_seed.json` exists, offer a 1-click "Load Local Dev Seed" button on the onboarding screen.

## Architecture & Hard Rules

### 1. Dependency-Light & Pure Domain Logic (`frontend/src/lib/`)
- **Rule from openGym:** Anything that calculates weight trends, daily expenditure (TDEE), macro check-ins, or parses imported logs MUST be a pure, framework-free TypeScript function in `frontend/src/lib/` with a colocated `*.test.ts` file.
- **No external math black-boxes:** Implement all EWMA and TDEE equations in pure TypeScript and verify them with Vitest.

### 2. Mathematical Specifications (`frontend/src/lib/`)

1. **Logical Data Cleaning (`src/lib/cleaning.ts` & `scripts/prepare_seed.py`):**
   - **Isolated Early Weigh-in Cutoff:** When importing historical datasets with a >180-day unlogged gap after initial setup (such as isolated March 2023 weigh-ins followed by a 391-day gap until `2024-04-10`), automatically trim rows before the start of continuous tracking (`2024-04-10`).
   - **Steps Sanitization:** Any step count `< 1000` or `0` is treated as an unrecorded sensor dropout (`null`) and replaced by the fixed `baselineSteps` (default `7815` steps/day, user-adjustable) during TDEE calculation; there is no rolling average.
   - **Partial Logging Filter:** Days with `0 < calories < 800` are flagged `isPartial: true` and excluded from expenditure updates unless explicitly marked complete.

2. **Weight Trend Engine (`src/lib/weightTrend.ts`):**
   - Build a contiguous daily date grid from the start date to today.
   - Linearly interpolate missing `scaleWeight` days between known weigh-ins (`wInterp[t]`); forward-fill trailing days after the last weigh-in.
   - Apply EWMA with $\alpha = 0.10$:
     - `trendWeight[0] = wInterp[0]`
     - `trendWeight[t] = 0.10 * wInterp[t] + 0.90 * trendWeight[t - 1]`
   - Round output to 2 decimal places (`Math.round(val * 100) / 100`).
   - *Verification benchmark:* On the 924-day reference dataset (`2024-04-10` to `2026-10-20`), this achieves MAE < 0.002 kg against the reference values contained in the imported export (`Weight Trend`).

3. **Expenditure Engine V3 + Step-Informed Feedforward (`src/lib/expenditure.ts`):**
   - Default configurable parameters:
     - `windowK = 14` (rolling window in days)
     - `minLoggedDays = 5` (minimum valid logged calorie days inside `[t - 13, t]`)
     - Weekly holding rule: `holdWindowDays = 7`, `minNutritionDaysPerWindow = 3`, `minWeighInsPerWindow = 1`
       (benchmarked: 5/14 + 3/7 + 1 weigh-in beats 6/14 alone on MAE 15.03 vs 15.27 kcal and update/holding agreement 92.8 % vs 90.2 %;
       the pure weekly rule without the 14-day minimum matches holding days similarly but worsens MAE to ~20 kcal)
     - `betaInit = 0.0579` (learning rate for the first 35 cumulative logged calorie days)
     - `betaSteady = 0.0105` (steady-state learning rate after 35 logged calorie days)
     - `rho = 5250` (damped kcal/kg tissue constant for V3 stability; user-adjustable up to `7500`)
     - `maxDailyStep = 10.2` (kcal/day rate limiter)
     - `stepGamma = 0.032` (net kcal per step deviation from `baselineSteps`, default `7815`)
   - Daily update loop for $t \ge 1$ on the contiguous date grid:
     - Slice window $W = [t - 13, t]$. Count valid logged calorie days $N_{\text{cal}}$ in $W$.
     - `stepAdjToday = stepGamma * ((steps[t] ?? baselineSteps) - baselineSteps)`
     - If $N_{\text{cal}} \ge 5$, the last 7 days contain ≥ 3 logged calorie days and ≥ 1 weigh-in, and $t \ge 7$:
       - `avgCal` = mean of valid calories in $W$.
       - `avgSteps` = mean of valid steps ($\ge 1000$) in $W$ (fallback `baselineSteps`).
       - `avgStepAdj = stepGamma * (avgSteps - baselineSteps)`.
       - `deltaTw = (trendWeight[t] - trendWeight[t - lookback]) / lookback`.
       - `rawBase = avgCal - (rho * deltaTw) - avgStepAdj`.
       - `beta = (cumLoggedDays <= 35) ? betaInit : betaSteady`.
       - `proposed = beta * rawBase + (1 - beta) * baseTdee[t - 1]`.
       - `diff = clamp(proposed - baseTdee[t - 1], -maxDailyStep, +maxDailyStep)`.
       - `baseTdee[t] = baseTdee[t - 1] + diff`.
     - Else (hiatus / insufficient logging):
       - `baseTdee[t] = baseTdee[t - 1]` (freeze expenditure).
     - `stepInformedTdee[t] = Math.round(baseTdee[t] + stepAdjToday)`.
     - `baseTdee[t]` is rounded to the nearest integer for display.
   - *Verification benchmark:* On the 924-day reference dataset, `baseTdee` achieves MAE < 16 kcal against the reference values contained in the imported export (`Expenditure`).

4. **Pure Coached Macro Engine (`src/lib/coachedProgram.ts`):**
   - Uniform daily targets across all 7 weekdays (Pure Coached Mode).
   - Inputs: `currentBaseTdee`, `currentTrendWeight`, `goalRatePctPerWeek` (e.g., `-0.5` for cut, `0` for maintain, `+0.25` for bulk), `proteinGPerKg` (default `2.2`), `fatCalorieShare` (default `0.25`, floor `0.7 g/kg`).
   - Daily calorie adjustment: `deltaKcal = ((goalRatePctPerWeek / 100) * currentTrendWeight * 7500) / 7`.
   - `targetKcal = Math.round(currentBaseTdee + deltaKcal)`.
   - `targetProteinG = Math.round(proteinGPerKg * currentTrendWeight)`.
   - `targetFatG = Math.round(Math.max(0.7 * currentTrendWeight, (fatCalorieShare * targetKcal) / 9))`.
   - `targetCarbsG = Math.round(Math.max(0, (targetKcal - 4 * targetProteinG - 9 * targetFatG) / 4))`.
   - **Optional custom program (`src/lib/program.ts`, user-approved extension):** uniform targets stay the default. A program can give chosen weekdays `+extraKcal`; the same total is taken evenly from the other days (weekly sum unchanged up to carb rounding – a few kcal per week, e.g. three days +250 → +4 kcal; pinned in `program.test.ts`). Protein and fat stay fixed per day; carbs absorb the difference (never < 0). Stored as `settings.program = { highDays, extraKcal }`.
   - **Diet break:** `settings.dietBreak = { until, resumeRate }` – check-ins before `until` use rate `0` (maintenance); the first check-in on/after `until` restores `resumeRate` and clears the break.

### 3. State Management, Offline Persistence & Optional Sync (`frontend/src/store/`)
- **`useStore.ts`**: Single Zustand store persisted asynchronously to IndexedDB via `idb-keyval` (`openmacro_state_v1`) and requesting `navigator.storage.persist()` on boot.
  - **Loading never loses data:** the whole load runs in the persist storage's `getItem` (`loadStored`). A stored state that cannot be loaded is first copied aside raw (`openmacro_state_v1.corrupt.<time>`, awaited) before the empty start. A failed read, a failed copy or data from a newer app version sets `storageBlocked`: nothing is written, sync/backup/native jobs do not start, and `components/BlockedScreen.tsx` is shown instead of the app.
  - Entry times are normalised to `HH:MM` or `null` on every load, restore, sync pull and import (`normalizeEntryTimes`, `lib/appState.ts`).
  - A full replace (restore, import) takes the deletion marks from the incoming data, never the device's old ones.
- **`syncMode` setting (`"local"` | `"server"`):**
  - Default is `"local"`: Zero calls to `/api/state`. Full offline functionality. Users can export/import full JSON backups or spreadsheet `.xlsx`/`.csv` exports directly in the browser (stored as data source `file-import`).
  - When switched to `"server"` (with configurable `serverUrl`, default `/api` when self-hosted via Docker) and an optional `syncToken`: Debounce-pushes state JSON to `POST /api/state` and pulls on boot.

### 4. Core Views & UX Principles (Adherence-Neutral, design system "Pflaume auf Sand")
- **Adherence Neutrality:** Never color calorie or macro progress bars red when exceeding targets. Keep feedback neutral and data-driven. Red does not exist in the app, not even for delete.
- **Colour by role:** action = `accent` fill (plum) with `on-accent` text, one primary button per screen/sheet; selection = `select` fill + 1.5 px `accent` edge (`chip-selected`), never an `accent` fill; active place (tab, today) = `accent` text/icon; measurement = data colour with a letter or word. Calories are neutral (`kcal` = `text`); only protein, fat and carbs carry colour. Hints are `surface-2` with an info icon.
- **Design tokens only** (`src/index.css`): colours (incl. `select`, `on-select`, `focus`, `border`, `scrim`), radii (`rounded-card`, `rounded-control`, `rounded-full`), type scale (`text-display`, `text-hero`, `text-title`, `text-section`, `text-value`, `text-body`, `text-label`, `text-micro`), motion (`--motion-fast/base`, `--ease-spring`). No hex, `rgb()` or `color-mix` in components. Four themes: dark, light, navy, sand; `src/theme.contrast.test.ts` checks WCAG contrast. Own colours (More → Appearance, colour picker): main colour and protein / fat / carbs per theme, `settings.colors` (device-local), applied as root custom properties by `customColorVars` (`lib/theme.ts`, which also derives text-on-colour and the selection tint); low contrast shows a hint, never a block.
- **Building blocks:** `components/ui/*` (`IconButton`, `ListRow`, `Chip`, `OptionTile`, `Switch`, `Notice`, `EmptyState`, `Menu`, `ProgressBar`, `MacroLine` – the one "kcal · P · F · C" line, `FieldLabel`/`FieldError`, `NameForm`), `components/Segmented.tsx`, `components/drawer/NutrientFields.tsx` (per-100 g grid), `components/AmountField.tsx` (the one amount input), `components/Numpad.tsx` (`NumInput` for every number), `components/Sheet.tsx` (focus trap, reduced motion), `components/ConfirmSheet.tsx`, `components/TargetSheet.tsx` ("Where to?" for copy/move). Every target is at least 44 × 44 px (`hit-44`); `e2e/a11y.spec.ts` "targets and names" checks size and accessible name.
- **Undo for everything:** every writing action shows a toast at the bottom (above the dock) with "Undo" (`store/undo.ts`: `undoable`, `undoableLog`); confirmations only where undo is impossible (`ConfirmSheet`, never `confirm()`).
- **Navigation:** floating capsule (Overview, Journal, Plan, More) with the + button beside it (`components/TabBar.tsx`); "+" opens the logger directly, a long press offers a quick menu (scan, quick entry, weight); pages keep `pb-dock` free.
- **Journal (`views/FoodLog.tsx`):** small header (date, week strip of day pills, one energy line and macro summary `foodlog/MacroSummary.tsx`; the macros scroll away unless pinned in the header, More → Logging, `settings.pinMacros`, device-local), the "day values" row (`views/foodlog/DayValues.tsx`: weight, steps, optional water) with the day note under it (`views/foodlog/DayNote.tsx`: `DayLog.note`, a "Note +" chip until it has text, saved on blur, Enter, a change of day or when the app goes to the background, with undo, emptying removes it; also shown in the weigh-in list), hourly timeline (`06:00` to `23:00`) with "+" per hour; no icon bar at the bottom. Entries open their amount page; copy/move via "Where to?" (`components/TargetSheet.tsx`: one day + hour, or "Several days" – a month calendar with single dates or ranges, `components/MultiDateCalendar.tsx`, `lib/dateSelection.ts`, one undo for all days via `copyLogsToDates`); the day menu copies or moves the whole day; the title says Today / Yesterday / Tomorrow; multi-select from the "⋮" menu; swipe left reveals delete, right copies.
- **Food Logger (`components/FoodDrawer.tsx`):** one search state, no tabs:
  1. **Search** (`drawer/CatalogSearch.tsx`): search field with the scan button, one row of filter chips (All, Favorites, Meals, Recipes, Quick entry), "Fits what is left today", "Recent and frequent", online search on demand (optional automatically, More → Logging), "Create … as a food".
     **"Fits what is left today"** (`src/lib/fits.ts`, no AI, shown while the search is empty): `openMacro` takes the macro with the largest relative gap by the quick-chip rule, `amountThatFits` scales a food to fill it (capped by the calories left and at the usual serving, counted in the food's own unit), `fittingFoods` ranks by the macro's share of the calories × log2(1 + times logged), foods never logged last. The rest counts the plate; the suggestions and "Recent and frequent" never repeat a food.
  2. **Barcode Scanner (`components/BarcodeScanner.tsx`):** native `BarcodeDetector` with `@zxing/browser` fallback; local catalog first, then Open Food Facts (`https://world.openfoodfacts.org/api/v2/product/{barcode}.json`), cached locally. A hit opens the food page (optional: straight onto the plate, More → Logging).
  3. **Quick entry** (`drawer/QuickAdd.tsx`): calories first, macros (`4P + 4C + 9F` with manual calorie override); joins the plate as its own line.
  4. **One saving rule:** "+" on a row puts it on the plate; the plate footer logs everything ("Log 3 · 12:00"); a food page logs only that food. The time chip in the header ("Today · 12:00") sets day and hour. After logging the journal scrolls to the hour and highlights the new entries.
- **Overview (`views/Dashboard.tsx`):** day card on top (`DailyNutrition`, consumed | left switch; tapping the card toggles too), up next, weekly report, **Week** as a list of days (`components/WeekList.tsx`, data from `lib/weekSummary.ts`; swipe between weeks, no grid, no carousel), then the modular sections Week (week list, "Last month" – `MonthReportCard`, the weekly report's six numbers over the last complete calendar month, `rangeReport` / `lastMonth` in `lib/coaching.ts`), Trends (incl. the folded 30-day energy balance), Consistency, Nutrients (incl. "Micronutrients": the minimum nutrient the logged days of the 7 days before today stayed furthest below, `nutrientGaps` in `lib/nutrients.ts`, nutrients the foods barely report left out), Body. Below the fixed head the layout is the user's: sections and their cards can be reordered and hidden (cards stay in their own section) in More → Overview (`views/settings/OverviewSettings.tsx`: drag the handle, tap it for "Move up / down", ↑/↓ keys; a section sheet lists its cards), reached also from "Customize overview" at the bottom of the Overview. Stored as `settings.overviewLayout` (synced; absent = default), made complete and safe by `normalizeOverviewLayout` (`lib/overviewLayout.ts`: unknown ids dropped, new cards appended); a section without visible cards is left out. Tiles without data show the next step instead of "–". In the week list and the weekly report every day with calories counts as logged, partial days included (`hasLoggedCalories`, `lib/cleaning.ts`); expenditure and check-in keep `hasValidCalories`. The goal date uses one rule everywhere (`projectGoalDate`, `lib/goalPlan.ts`: reached within 0.05 kg, none beyond 260 weeks).
- **Plan (`views/Strategy.tsx`):** check-in strip with one entry to the check-in, only when due (before/after, undo; no early check-in). The check-in weekday (`settings.checkInWeekday`, 0 = Monday) is chosen on the last onboarding step and in More → Check-in day; it is due on the first such weekday at least 4 days after the last check-in (`nextCheckInDue`, `lib/insights.ts`), daily targets (`Adjust` → custom program), goal (one entry), diet break.
- **Detail screens (`views/Details.tsx`, `views/metrics/`):** charts with solid grid, labels inside on the left, soft area, open rings on holding days.
- **More (`views/More.tsx`, `views/settings/*` – `AlgorithmSettings`, `BackupSettings`, `DeviceSettings`, `HealthSettings`, `ImportSettings`, `ReminderSettings`, `SyncSettings`, `AiSettings`, `OverviewSettings`, `shared.tsx`):** four groups – App (appearance with preview tiles, language, overview layout, units, number entry, logging shortcuts, water), Your data (nutrition data, weigh-ins, check-in day, foods & recipes incl. "Share foods" – the filtered list as a JSON pack, a recipe with its ingredients, `lib/foodPack.ts` `packFoods` / `parseFoodPack`, read back field by field and without the sender's usage history; an import only adds what is missing (`newFromPack`), own entries never change –, import with preview, backup), Connections (Health Connect, reminders, sync), Advanced (algorithm with plain names and reset, device & error log).

### 5. Optional AI module (off by default)
1. **Optional add-on:** off by default, each user brings their own API key; the app works completely without AI.
2. **AI calculates nothing:** trend, expenditure, targets and every nutrient sum come from `src/lib/`. The AI only returns structure (names, amounts, a choice among candidates, values read from a label).
   **One exception — estimated nutrients for new foods:** when the AI suggests a food that is neither in the own catalog nor found on Open Food Facts, it may return estimated nutrients per 100 g. Order is fixed: own catalog → Open Food Facts → AI estimate. Estimated values are always marked "Estimated – check this value", pass validation and plausibility checks in `src/lib/ai/`, and are stored only after the user confirms. Sums, rests and targets are still computed by the app (`recompute.ts`), never taken from the AI.
3. **Every AI output is an editable suggestion** (plate or food form). Nothing is stored until the user confirms.
4. **Answers are JSON with a fixed schema** and pass a pure validation function in `src/lib/ai/` before anything reaches the store.
5. **Before the first request** the app shows once what leaves the device; only what the request needs is sent.
6. **Without network, without a key or with the module off** AI entry points are invisible; only More → AI assistant explains how to turn it on.
7. **Neutral texts:** no "you must", no "too much", no judgement.
- Places: `src/lib/ai/` (pure functions with tests: schemas, validation, prompts, matching, plausibility, candidates, recompute), `src/platform/ai/` (OpenAI-compatible Chat Completions adapter with plain `fetch`, loaded with `import()`), `src/platform/secrets.ts` (the API key — never in the app state, backups, sync or exports).
- Features (entry points only while `useAiAvailable()`: module on, online, key stored or server route):
  - **F2 Label photo** (`components/ai/LabelPhotoSheet.tsx`, `labelPrefill.ts`; `lib/ai/plausibility.ts`, `image.ts`; `platform/camera.ts`, `platform/image.ts`): unknown barcode or "New food" → photo of the nutrition table → food editor filled in, unsure / implausible fields marked "Check this value".
  - **F1 Describe or speak** (`components/ai/DescribeFlow.tsx`; `lib/ai/match.ts`; `platform/speech.ts`): text or speech → foods matched on the device (catalog never sent) → "Check the suggestion" (open choices, not found lines replaceable) → plate. Speech is recorded on the device and sent as audio to the model assigned to "Speech"; if that model cannot take audio, an error offers "Change model" (More → AI assistant) or the browser's speech recognition as fallback.
  - **F3 What fits?** (`components/ai/WhatFitsSheet.tsx`; `lib/ai/candidates.ts`, `recompute.ts`): quick chips are built from today's rest (pure function, only open macros, largest relative gap first, concrete numbers). "Rest of the day" gives a plan of several upcoming meals when ≥ ~400 kcal are left (count from rest and time of day, pure function), otherwise one small item. Suggestions may include foods outside the own catalog (nutrients per exception in rule 2); every number is recomputed by the app.
  - **Models:** one provider and one key for all features. Model list loaded live from `GET {baseUrl}/models` (OpenRouter-compatible, manual ID as fallback); the user saves several models with own names and assigns one per feature (Label photo, Describe, Speech, What fits).
  - Shared: `components/ai/ConsentSheet.tsx` (`withAiConsent`), `AiError.tsx`, `views/settings/AiSettings.tsx` (More → AI assistant), `platform/ai/run.ts` (the only caller that sends user data; `platform/ai/listModels.ts` only fetches the model list with the key), optional server routes `POST /api/ai/v1/chat/completions` and `GET /api/ai/v1/models` in `api/server.js` (`AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`).
  - Tests: `e2e/ai.spec.ts` (all provider calls intercepted); `e2e/fixtures.ts` fails any test that reaches a provider it did not intercept.
- Settings: `settings.ai` (`lib/appState.ts`, device-local). Content-Security-Policy: built in `frontend/csp.ts` (`buildCsp`, used by `frontend/vite.config.ts` for the static web build); `web/security-headers.inc.template` (self-hosting, `CSP_CONNECT_EXTRA`) is the same policy plus `frame-ancestors`, kept equal by `src/csp.test.ts`.
