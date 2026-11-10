# REDESIGN_PLAN – eigenständige UI für openMacro

> Arbeitsdokument für die Umsetzung. Es wird vor der Veröffentlichung wieder entfernt (Task T23),
> weil es den Namen der Original-App in Prüfmustern enthält.

---

## 1. Kontext & Ziel

openMacro ist ein lokaler Ernährungs-, Gewichtstrend- und Verbrauchs-Tracker (React 19, Vite 7, TypeScript,
Tailwind v4, Zustand, Capacitor für Android). Die Oberfläche wurde ursprünglich eng an eine bekannte kommerzielle
App angelehnt (im Folgenden nur **„die Original-App"**). Das Projekt soll als Open Source veröffentlicht werden.
Dafür braucht es ein eigenes Erscheinungsbild und darf weder optisch noch im Text als Kopie erkennbar sein.

**Ziel:** neues Design-System (Farben, Formen, Diagramme, Navigation, Begriffe), eine von Grund auf neue
Wochenansicht und die Entfernung aller Bezüge zur Original-App aus allen Dateien.

**Nicht-Ziel:** neue Features, andere Berechnungen, ein anderes Datenmodell. Die App kann nach dem Redesign
genau dasselbe wie vorher.

**So arbeitest du mit dem Projekt** (alle Befehle in `frontend/`):

| Zweck | Befehl |
|---|---|
| Abhängigkeiten | `npm install` |
| Dev-Server | `npm run dev` → `http://localhost:5173` |
| Alles prüfen (TypeScript, Biome-Lint, Biome-Format, Vitest) | `npm run check` |
| Formatieren | `npm run format` |
| Produktions-Build | `npm run build` |
| Browser-Tests (brauchen den Build) | `npm run build && npx playwright test smoke a11y` |

Theme zum Prüfen umschalten: in der App unter **More → Appearance**, oder in der Browser-Konsole
`document.documentElement.dataset.theme = 'dark' | 'light' | 'navy' | 'sand'`.

**Projektstruktur (relevant):**

```
frontend/src/index.css          alle Design-Tokens (Tailwind v4 @theme) und Utilities
frontend/src/lib/               reine Domänenlogik + Tests           ← TABU (Ausnahmen stehen im Task)
frontend/src/store/             Zustand-Store, Persistenz, Sync      ← TABU
frontend/src/components/        wiederverwendbare UI
frontend/src/views/             Screens
frontend/src/i18n/de.ts         deutsches Wörterbuch; die Schlüssel sind die englischen Texte
frontend/e2e/                   Playwright-Tests (smoke, a11y, visual)
api/                            optionaler Sync-Server               ← TABU
```

**i18n-Mechanik (wichtig für jede Textänderung):** `t('English text')` – der englische Text ist der Schlüssel.
Jeder Schlüssel muss in `frontend/src/i18n/de.ts` stehen, sonst schlägt `src/i18n/i18n.test.ts` fehl. Wer einen
Text ändert, ändert also (a) den Aufruf im Code, (b) den Eintrag in `de.ts` (alter Schlüssel raus, neuer rein),
(c) Stellen in `frontend/e2e/*.ts`, die den alten Text suchen.

---

## 2. Feste Regeln für alle Umsetzer

1. **Nur auf dem Branch `redesign/ui` arbeiten.** Nie auf `main` committen, nie pushen, nie Tags setzen.
   Vor Arbeitsbeginn: `git status` (muss sauber sein) und `git branch --show-current` (muss `redesign/ui` zeigen).
2. **Logik und Datenmodell nicht ändern.** Dateien unter `frontend/src/lib/`, `frontend/src/store/` und `api/`
   werden nicht angefasst – außer ein Task nennt die Datei ausdrücklich unter „Dateien".
3. **Nur Design-Tokens.** Keine Hex-/RGB-Farben in `.tsx`/`.ts`. Farben nur über Tailwind-Klassen der Tokens
   (`bg-surface`, `text-muted`, `bg-kcal` …) oder `var(--color-…)`. Abstände nur über die Tailwind-Skala
   (`p-4`, `gap-3` …), keine neuen Pixelwerte in eckigen Klammern. Schriftgrößen nur über die Typo-Tokens aus
   Abschnitt 3.3. Radien nur `rounded-card`, `rounded-control`, `rounded-full`.
4. **Keine Assets, Texte oder Namen der Original-App.** Auch nicht in Kommentaren, Commit-Messages oder Tests.
   Formulierungen wie „like the reference app" sind verboten.
5. **Adhärenz-Neutralität:** Nichts wird rot oder anders gefärbt, wenn ein Ziel überschritten ist.
6. **Nach jedem Task:** `cd frontend && npm run format && npm run check && npm run build`. Alles muss grün sein.
   Schlägt etwas fehl, das schon vor deinem Task fehlschlug: unter „Offene Fragen" notieren, nicht „reparieren".
7. **Ein Commit pro Task**, Message: `T07: <kurzer Titel>`. Danach die Zeile des Tasks im Fortschrittsprotokoll
   (Abschnitt 9) ausfüllen und diese Änderung in denselben Commit nehmen.
8. **Nicht raten.** Ist etwas unklar oder passt die Beschreibung nicht zum Code: Eintrag unter „Offene Fragen"
   (Abschnitt 9), Task-Status `blockiert`, mit dem nächsten unabhängigen Task weitermachen.
9. **Bewegung:** Für jeden Task mit Animation oder Geste zuerst den Skill `apple-design` laden (im Repo als
   `SKILL.md` im Wurzelverzeichnis, solange T20 nicht gelaufen ist) und dessen Regeln befolgen: sofortige
   Rückmeldung beim Drücken, Bewegung startet vom aktuellen Wert, ist unterbrechbar, `prefers-reduced-motion`
   wird respektiert. Vorhandene Bausteine nutzen: `SpringValue` (`components/motion.ts`), `SPRINGS`
   (`lib/physics.ts`), `usePageSwipe`, `useSwipe`, `RollingNumber`.
10. **`data-testid`- und `data-hour`/`data-date`-Attribute bleiben** erhalten; die Tests hängen daran.
11. **Keine neuen npm-Abhängigkeiten.**

---

## 3. Design-System „Glut auf Tinte"

Leitidee: warmes Anthrazit statt neutralem Schwarz, ein glutfarbener Akzent (aus dem vorhandenen Marken-Rost)
als Signatur in allen Themes, ruhige Flächen, Zahlen als Hauptdarsteller.

### 3.1 Farb-Tokens (exakte Werte)

Alle Tokens stehen in `frontend/src/index.css`. Vier Themes: `dark` (Standard im `@theme`-Block), `light`
(zweimal vorhanden: Media-Query-Block **und** `:root[data-theme="light"]` – beide identisch halten), `navy`, `sand`.

| Token | dark | light | navy | sand |
|---|---|---|---|---|
| `--color-bg` | `#151312` | `#f4f5f7` | `#121e2c` *(bleibt)* | `#d9d1c7` *(bleibt)* |
| `--color-surface` | `#1e1b19` | `#ffffff` | `#1b2a39` *(bleibt)* | `#f6f2ed` *(bleibt)* |
| `--color-surface-2` | `#292523` | `#eceef2` | `#233445` *(bleibt)* | `#e8e1d8` *(bleibt)* |
| `--color-surface-3` | `#36312e` | `#dcdfe6` | `rgb(255 255 255 / 0.08)` *(bleibt)* | `#d3cabf` *(bleibt)* |
| `--color-line` | `#302b28` | `#e1e4ea` | `transparent` *(bleibt)* | `#c4b9ad` *(bleibt)* |
| `--color-muted` | `#a39b94` | `#5d626c` | `#a69c94` *(bleibt)* | `#5a524c` *(bleibt)* |
| `--color-text` | `#f4efe9` | `#16181d` | `#ffffff` *(bleibt)* | `#233445` *(bleibt)* |
| `--color-accent` | `#f0764a` | `#b8481a` | `#732f16` *(bleibt)* | `#732f16` *(bleibt)* |
| `--color-on-accent` | `#1a0f0a` | `#ffffff` | `#ffffff` *(bleibt)* | `#ffffff` *(bleibt)* |
| `--color-highlight` | `var(--color-accent)` | `var(--color-accent)` | `#e06a3b` *(bleibt)* | `var(--color-accent)` |
| `--color-ink` | `#151312` | `#ffffff` | `#121e2c` *(bleibt)* | `#ffffff` *(bleibt)* |
| `--color-edge` | `rgb(255 240 225 / 0.07)` | `rgb(0 0 0 / 0.08)` | `transparent` *(bleibt)* | `rgb(35 52 69 / 0.1)` *(bleibt)* |
| **`--color-kcal`** | `#f0764a` | `#b8481a` | `#e8875c` | `#9c4424` |
| **`--color-protein`** | `#45b8ac` | `#0f766e` | `#5fbfb3` | `#2f6f68` |
| **`--color-carbs`** | `#e3b341` | `#8a6400` | `#dcb556` | `#8f6418` |
| **`--color-fat`** | `#7c9cf0` | `#3b5fc4` | `#8fa8ee` | `#4a6b82` **(dieser Blauton ist unveränderlich)** |
| **`--color-trend`** | `#8fc47a` | `#3d7a2e` | `#9ccb8a` | `#4a7c59` |
| **`--color-tdee`** | `#e58aa5` | `#b33a62` | `#e39ab0` | `#9a4460` |

Neue Makro-Zuordnung in **allen** Themes: Kalorien = Glut/Rost, Protein = Türkis, Kohlenhydrate = Gold,
Fett = Blau, Trendgewicht = Moosgrün, Verbrauch = Rosé.

`--color-on-kcal`, `--color-on-protein`, `--color-on-fat`, `--color-on-carbs` sind in jedem Theme
`var(--color-ink)`.

**Sand:** Nur die sechs fett markierten Datenfarben ändern sich. Alle neutralen Sand-Werte und der Akzent bleiben
Zeichen für Zeichen wie sie sind. Der Wert `#4a6b82` darf nicht verändert werden, auch nicht zur
Kontrastkorrektur.

Neue Hilfs-Tokens (in `@theme`, für alle Themes gleich):

| Token | Wert | Zweck |
|---|---|---|
| `--color-track` | `var(--color-surface-3)` | leere Balkenbahn |
| `--radius-card` | `1.375rem` (22 px) | Karten, Sheets |
| `--radius-control` | `0.875rem` (14 px) | Buttons, Felder, Kacheln in Karten |
| `--ease-spring` | `cubic-bezier(0.22, 1, 0.36, 1)` | CSS-Übergänge (kritisch gedämpft, kein Überschwingen) |
| `--motion-fast` | `140ms` | Drück-Rückmeldung |
| `--motion-base` | `320ms` | Balken, Daumen, Aufklappen |
| `--dock-height` | `3.5rem` | Höhe der Navigations-Kapsel |
| `--dock-clearance` | `calc(var(--dock-height) + 1.5rem + env(safe-area-inset-bottom))` | Platz, den fixierte Elemente und Seitenenden über der Navigation lassen |

### 3.2 Kontrastregeln

- Text (`--color-text`, `--color-muted`, jede Datenfarbe als Textfarbe) auf `--color-bg` und `--color-surface`: ≥ 4,5 : 1.
- `--color-on-accent` auf `--color-accent`, `--color-ink` auf jeder Makrofarbe: ≥ 4,5 : 1.
- Grafische Elemente (Balken, Linien) auf `--color-surface`: ≥ 3 : 1.
- T01 legt dafür einen automatischen Test an. Schlägt ein Wert fehl, darf **nur die Helligkeit** der
  betroffenen Farbe in 2-%-Schritten (HSL-L) angepasst werden, bis der Test besteht; die Änderung kommt ins
  Fortschrittsprotokoll. Ausnahme: `#4a6b82` (Sand-Fett) und alle „bleibt"-Werte werden nie angepasst; für sie
  bekommt der Test eine dokumentierte Ausnahmeliste.

### 3.3 Typografie

Schrift bleibt **DM Sans Variable** (bereits eingebunden, SIL OFL). Neue Größen-Tokens im `@theme`-Block
(Tailwind v4 erzeugt daraus `text-display` usw.):

| Token | Größe / Zeilenhöhe | Gewicht | Einsatz | ersetzt |
|---|---|---|---|---|
| `--text-display` | `2.5rem` / 1 | 700 | eine Hauptzahl pro Karte | `text-[40px]` |
| `--text-title` | `1.75rem` / 1.1 | 650 | Seitentitel | `text-[26px]`, `text-[28px]` |
| `--text-section` | `1.25rem` / 1.2 | 600 | Abschnittstitel | `text-[22px]` |
| `--text-body` | `0.9375rem` / 1.4 | 400–600 | Fließtext, Kartenwerte | `text-[15px]` |
| `--text-label` | `0.8125rem` / 1.35 | 400–500 | Beschriftungen | `text-[13px]` |
| `--text-micro` | `0.6875rem` / 1.3 | 500 | Achsen, Eyebrows | `text-[10px]`, `text-[11px]` |

`text-xs`, `text-sm`, `text-base`, `text-lg`, `text-xl`, `text-2xl` von Tailwind bleiben erlaubt.

- **Seitentitel:** normale Schreibweise (kein `uppercase`, kein `font-black`), `text-title font-[650] tracking-tight`.
  Darüber eine Eyebrow-Zeile `text-micro uppercase tracking-wider text-muted` (z. B. das Datum).
- **Zahlen:** immer `tabular-nums`.
- Die Regel am Ende von `index.css`, die kleinen Schriften mehr Laufweite gibt, wird auf `.text-xs`,
  `.text-micro` und `.text-label` umgestellt.

### 3.4 Komponentenstile

| Baustein | Stil |
|---|---|
| **Karte** | `rounded-card bg-surface p-4`. Kein Rahmen, kein Schatten. |
| **Abschnittstitel** | `text-section font-semibold`, Abstand `mt-8 mb-3 px-1`. |
| **Button (`btn`)** | `border-radius: var(--radius-control)`, Hintergrund `surface-2`, kein sichtbarer Rahmen (`border-color: transparent`), Drücken: `scale(0.97)` in `--motion-fast`. |
| **Primär-Button (`btn-primary`)** | Hintergrund `accent`, Text `on-accent`. |
| **Feld (`field`)** | Radius `--radius-control`, Fokus-Rahmen `highlight`. |
| **Umschalter (`Segmented`)** | Bahn `bg-surface-2 rounded-control p-0.5`. Segmente gleich breit (`grid grid-flow-col auto-cols-fr`). Ein absolut positionierter **Daumen** (`bg-surface rounded-[calc(var(--radius-control)-2px)]`, Breite `100% / n`) gleitet per `transform: translateX(index × 100%)` mit `transition: transform var(--motion-base) var(--ease-spring)`. Aktiver Text `font-semibold text-text`, inaktiv `text-muted`. Keine invertierte (weiß/schwarz) Pille mehr. |
| **Navigation (`TabBar`)** | Schwebende Kapsel: `fixed`, `left/right 1rem`, `bottom: calc(env(safe-area-inset-bottom) + 0.75rem)`. Links die Kapsel (`material-thick rounded-full h-[var(--dock-height)] flex-1`) mit den vier Zielen; rechts daneben mit `gap-3` der runde Plus-Button (`h-[var(--dock-height)] w-[var(--dock-height)] rounded-full bg-accent text-on-accent`). Aktives Ziel: Icon gefüllt + Label in `text-highlight`, dahinter eine Pille `bg-surface-2 rounded-full`. Inaktiv `text-muted`. |
| **Balken** | Bahn `bg-track rounded-full`, Füllung in Datenfarbe, Übergang `transform`/`width` in `--motion-base var(--ease-spring)`. Zielmarke (falls vorhanden): 2 px breiter Strich in `text` mit 55 % Deckkraft. |
| **Drück-Rückmeldung** | `pressable` bleibt (Skalierung beim Drücken, nicht beim Loslassen). |

### 3.5 Diagramm-Stil

Gilt für `components/charts.tsx` und `components/BarCharts.tsx`. Die Pfad- und Achsenberechnung
(`lib/analytics.ts`) bleibt unverändert; Linien bleiben Polylinien.

| Element | Vorher | Nachher |
|---|---|---|
| Linien | 2 px, Punktmarker auf jedem Wert | 2,25 px, `stroke-linecap` und `-linejoin` `round`, **keine Marker** |
| Letzter Wert | wie alle | gefüllter Punkt r = 3,5 in Linienfarbe mit 2 px Ring in `--color-surface` |
| Fläche | keine | unter der Hauptlinie ein `linearGradient` von 22 % Deckkraft (oben) auf 0 % (unten) |
| Raster | gestrichelt, `muted` | durchgezogen, 1 px, `--color-line` (in navy: `rgb(255 255 255 / 0.07)`) |
| Y-Beschriftung | rechts außen, 13 px | **links innen**, direkt über der Rasterlinie, `text-micro`, `fill: var(--color-muted)`; `PAD.right` wird 12 |
| Sondermarker „Halten" (`marker` liefert `'square'`/`'hollow'`) | Quadrat / hohler Kreis | offener Ring r = 3, 1,5 px Linie, gefüllt mit `--color-surface`. Die Bedeutung bleibt, nur die Form ändert sich. |
| Hover/Scrub | senkrechte Linie + Punkt | senkrechte 1-px-Linie in `--color-muted`, Punkt r = 5 mit Ring in `--color-surface` |
| Balken | `rx` 1–2 | `rx = min(4, Balkenbreite / 2)` |
| Ziel-/Referenzlinie | gestrichelt bzw. gepunktet | durchgezogen 1,5 px, `--color-text` mit 60 % Deckkraft |
| Sparkline | Punkte auf jedem Wert | keine Punkte außer dem letzten, Fläche wie oben |

**Animation:** Balken wachsen beim ersten Erscheinen aus der Grundlinie (`transform: scaleY` von 0 auf 1,
`transform-origin: bottom`, `--motion-base`, `--ease-spring`). Linien blenden mit der Fläche in `--motion-base`
ein. Zahlen laufen über `RollingNumber`. Mit `prefers-reduced-motion` gibt es keine Bewegung (die globale Regel
in `index.css` setzt die Dauer auf 1 ms – nicht entfernen).

### 3.6 Begriffe (Umbenennungstabelle)

Fachbegriffe wie „Expenditure", „Trend weight", „Check-in", „Scale weight", „Energy balance" bleiben.
Geändert werden die markanten Produkt- und Abschnittsnamen:

| Alt (englischer Schlüssel) | Neu (englischer Schlüssel) | Deutsch |
|---|---|---|
| `Dashboard` (Tab) | `Overview` | Übersicht |
| `DASHBOARD` | `Overview` | Übersicht |
| `Food Log` (Tab) | `Journal` | Tagebuch |
| `Strategy` (Tab), `STRATEGY` | `Plan` | Plan |
| `MORE` | `More` | Mehr |
| `TODAY`, `YESTERDAY` | `Today`, `Yesterday` | Heute, Gestern |
| `Weekly Nutrition` | `Week` | Woche |
| `Daily Nutrition` | `Day in detail` | Tag im Detail |
| `Energy Balance` | `Energy balance` | Energiebilanz |
| `Insights & Analytics` | `Trends` | Verläufe |
| `Habits` | `Consistency` | Regelmäßigkeit |
| `Nutrition` (Abschnitt im Dashboard) | `Nutrients` | Nährstoffe |
| `Body Metrics` | `Body` | Körper |
| `General` | `Activity` | Aktivität |
| `Weight Trend` | `Trend weight` | Trendgewicht |
| `Coached Program` | `Adaptive plan` | Adaptiver Plan |
| `New Program` | `Update targets` | Ziele aktualisieren |
| `Edit Program` | `Customize plan` | Plan anpassen |
| `CHECK-IN` | `Check-in` | Check-in |
| `Dashboard pages` | *(entfällt mit dem Karussell)* | – |

Wochentags-Titel im Tagebuch (bisher in Versalien per `.toUpperCase()`) werden normal geschrieben.

---

## 4. Spezifikation der neuen Wochenansicht („Tagesliste mit Wochenkopf")

### 4.1 Was verschwindet

Die Komponente `WeeklyNutrition` in `frontend/src/views/Dashboard.tsx` (7 × 4 Farbkacheln, Rahmen um den
gewählten Tag, Tagesbuchstaben darunter, rechte Zahlenspalte mit „of X", Pfeil-Navigation mit „This week",
Umschalter unten) und das umgebende Karussell `TopCarousel` mit Seitenpunkten. Nichts davon darf in neuer
Farbe weiterleben.

### 4.2 Aufbau

Neue Komponente `frontend/src/components/WeekList.tsx`, Datenaufbereitung in `frontend/src/lib/weekSummary.ts`.
Die Tage stehen **untereinander** (7 Zeilen), die Werte verlaufen waagerecht.

```
┌──────────────────────────────────────────────────────┐
│ WEEK 46                                    [ Today ] │  ← Eyebrow; „Today" nur in fremden Wochen
│ Nov 9 – Nov 15  ▾                                    │  ← Titel = Button, öffnet Datumsauswahl
│                                                      │
│ 12,400 / 17,136 kcal                  Ø 2,066 / day  │  ← Wochensumme / Wochenziel, Tagesschnitt
│ ████████████████████▏░░░░░░░░░░░                     │  ← Wochenbudget-Balken, ▏ = „heute"-Marke
│ ● P Ø 141 g    ● F Ø 58 g    ● C Ø 203 g             │  ← Wochenschnitte je Makro
│ ──────────────────────────────────────────────────── │
│                                          eaten  ⇄    │  ← Modus-Schalter (Spaltenkopf)
│  Mon  9   ███████████████████│░░░           2,310    │
│           ▬▬▬▬▬▬   ▬▬▬▬▬   ▬▬▬▬▬▬▬                   │  ← P, F, C als dünne Linien
│  Tue 10   █████████████████████│██          2,602    │  ← über Ziel: gleiche Farbe, läuft über die Marke
│           ▬▬▬▬▬▬▬  ▬▬▬▬▬▬  ▬▬▬▬▬▬                    │
│▌ Today    ███████████░░░░░░░░│░░░           1,980    │  ← Glut-Schiene links, Wort „Today"
│▌          ▬▬▬▬     ▬▬▬     ▬▬▬▬                      │
│▌   ● Calories   1,980 / 2,448 kcal        468 left   │  ← aufgeklappter Bereich des gewählten Tags
│▌   ● Protein      132 / 176 g              44 left   │
│▌   ● Fat           61 / 68 g                7 left   │
│▌   ● Carbs        210 / 265 g              55 left   │
│  Thu 12   ░░░░░░░░░░░░░░░░░░░│░░░           2,448    │  ← Zukunft: gedimmt, nur Ziel
│  Fri 13   ░░░░░░░░░░░░░░░░░░░│░░░           2,448    │
│  …                                                   │
└──────────────────────────────────────────────────────┘
```

### 4.3 Maße und Tokens

- Karte: `rounded-card bg-surface p-4`.
- Kopf: Eyebrow `text-micro uppercase tracking-wider text-muted`; Titel `text-section font-semibold`;
  Wochensumme `text-2xl font-semibold tabular-nums`, „/ Ziel kcal" dahinter in `text-label text-muted`;
  Schnitt rechts `text-label text-muted tabular-nums`.
- Wochenbudget-Balken: Höhe `h-1.5`, Bahn `bg-track`, Füllung `bg-kcal`, Breite =
  `min(1, week.eaten.calories / week.target.calories)`. „Heute"-Marke: 2 px × 10 px, `bg-text` mit 55 %
  Deckkraft, Position `(Index von heute + 1) / 7`; nur in der laufenden Woche.
- Makro-Schnitte: `text-label tabular-nums`, davor je ein Punkt `h-2 w-2 rounded-full` in Makrofarbe **und**
  der Buchstabe (P / F / C), damit die Zuordnung nicht nur an der Farbe hängt.
- Zeile (eingeklappt, Mindesthöhe `min-h-11` = 44 px, `py-2`), CSS-Grid mit Spalten
  `[0.1875rem_3.25rem_1fr_4rem]` (Schiene, Tag, Balken, Zahl) und `gap-x-3`:
  - **Schiene:** 3 px breit, volle Zeilenhöhe, `rounded-full`. Heute: `bg-highlight`. Sonst transparent.
  - **Tag:** Wochentag kurz (`formatDate(d, 'dayName').slice(0, 3)`-Äquivalent: vorhandene `formatDate`-Stile
    verwenden) in `text-label`, dahinter die Tageszahl in `text-muted`. Heute: stattdessen `t('Today')` in
    `text-highlight font-semibold`.
  - **Kalorienbalken:** Höhe `h-2.5`, `rounded-full`, Bahn `bg-track`. Die Bahnbreite entspricht **120 % des
    Tagesziels**. Füllbreite = `min(ratio, 1.2) / 1.2`. Zielmarke bei `1 / 1.2` = 83,33 % der Bahn: 2 px breit,
    `h-3.5` (ragt oben und unten über), `bg-text` mit 55 % Deckkraft.
  - **Makro-Linien** direkt darunter (`mt-1`): drei Bahnen nebeneinander (`grid grid-cols-3 gap-1.5`),
    Reihenfolge Protein, Fett, Kohlenhydrate, Höhe `h-[3px]` (einzige erlaubte Pixelangabe dieser Komponente),
    gleiche 120-%-Skala, keine Zielmarke.
  - **Zahl:** rechtsbündig, `text-body font-semibold tabular-nums`.
- Aufgeklappter Bereich: beginnt in Spalte 2 und reicht bis zum rechten Rand, `pt-2 pb-1`, vier Zeilen
  `text-label tabular-nums`: Punkt + Name links, „gegessen / Ziel Einheit" mittig-rechts, „N left" bzw.
  „N over" ganz rechts in `text-muted`.

### 4.4 Daten (reine Funktion, `lib/weekSummary.ts`)

```ts
export type MacroKey = 'calories' | 'protein' | 'fat' | 'carbs'
export interface WeekDay {
  date: ISODate
  isToday: boolean
  isFuture: boolean                 // date > today
  hasData: boolean                  // calories > 0
  eaten: Record<MacroKey, number>   // 0, wenn nichts geloggt
  target: Record<MacroKey, number> | null   // null, wenn es für den Tag keine Ziele gibt
  ratio: Record<MacroKey, number>   // eaten / target, 0 wenn target fehlt oder 0; NICHT auf 1 begrenzt
}
export interface WeekSummary {
  days: WeekDay[]                   // immer 7, Montag bis Sonntag
  isCurrentWeek: boolean
  eaten: Record<MacroKey, number>   // Summe über Tage ≤ today
  target: Record<MacroKey, number> | null   // Summe aller 7 Tagesziele; null, wenn ein Tagesziel fehlt
  average: Record<MacroKey, number> | null  // Mittel über Tage mit hasData && !isFuture; null ohne solche Tage
  loggedDays: number
}
export function weekSummary(
  week: ISODate[],                                  // von weekOf()
  days: Record<ISODate, { calories?: number | null; protein?: number | null; fat?: number | null; carbs?: number | null } | undefined>,
  targetsFor: (d: ISODate) => { kcal: number; proteinG: number; fatG: number; carbsG: number } | null,
  today: ISODate,
): WeekSummary
export function isoWeekNumber(date: ISODate): number   // ISO-8601-Kalenderwoche (Woche mit dem ersten Donnerstag = KW 1)
```

Datenquellen in der Komponente (alle existieren bereits, nichts davon ändern):
`useStore((s) => s.days)`, `useTargetsFor()` aus `store/selectors`, `weekOf()` aus `lib/insights`,
`useUI((s) => s.selectedDate)` / `selectDate`, `todayISO()` und `addDays()` aus `lib/dates`,
Formatierung über `fmtE` (Energie in kcal/kJ), `fmt0`, `eu()`, `formatDate` aus `lib/format`.

### 4.5 Interaktion

| Aktion | Wirkung |
|---|---|
| Zeile antippen | `selectDate(d)`; diese Zeile klappt auf, die vorher offene zu. Die offene Zeile ist immer der in `useUI` gewählte Tag, sofern er in der angezeigten Woche liegt. Erneutes Antippen der offenen Zeile klappt sie zu (lokaler Zustand, Standard: offen). |
| Waagerecht wischen auf der Liste | Woche zurück / vor über `usePageSwipe` (Verwendung wie beim Wochenstreifen in `views/FoodLog.tsx`; Vorzeichen von dort übernehmen). `selectDate(addDays(selected, ±7))`. Vorwärts über die laufende Woche hinaus ist gesperrt: `onPage` tut dann nichts. |
| Titel antippen | öffnet die native Datumsauswahl (unsichtbares `<input type="date">` über dem Button, gleiches Muster wie „Pick date" in `views/FoodLog.tsx`); Auswahl → `selectDate`. `max` = heute. |
| Chip „Today" | nur sichtbar, wenn nicht die laufende Woche gezeigt wird; `selectDate(todayISO())`. |
| Spaltenkopf „eaten ⇄" | schaltet lokal zwischen `eaten` (Standard) und `remaining`. Die Balken ändern sich **nicht** (sie zeigen immer Gegessenes gegen das Ziel); nur die Zahlenspalte wechselt. Text des Kopfs: `t('eaten')` bzw. `t('left')`. |
| Tastatur / Screenreader / Maus | Zwei Buttons „Previous week" / „Next week" stehen im Kopf, standardmäßig `sr-only`, sichtbar bei Tastaturfokus (`focus-visible:not-sr-only`) und auf Geräten mit Maus (`@media (hover: hover) and (pointer: fine)`). „Next week" ist in der laufenden Woche `disabled`. |

Zahlenspalte je Modus:

| Zeilentyp | Modus `eaten` | Modus `remaining` |
|---|---|---|
| Vergangenheit/heute mit Daten | gegessene Energie (`fmtE`) | `remaining`; bei Überschreitung `+N` (`over`), gleiche Farbe |
| Vergangenheit ohne Daten | `–` in `text-muted` | `–` in `text-muted` |
| Zukunft | Tagesziel in `text-muted` | Tagesziel in `text-muted` |

### 4.6 Zustände

| Zustand | Darstellung |
|---|---|
| **Heute** | Schiene `bg-highlight`, Label „Today" in `text-highlight font-semibold`. Kein Rahmen, keine Fläche. |
| **Gewählter Tag** | aufgeklappt; Zeilenhintergrund `bg-surface-2` mit `rounded-control` (negativer Rand `-mx-2 px-2`). |
| **Vergangenheit** | normale Deckkraft. |
| **Zukunft** | ganze Zeile `opacity-55`, Balkenbahn leer mit Zielmarke, Makro-Linien nicht gerendert, nicht aufklappbar erst recht nicht gesperrt: antippen wählt den Tag und zeigt im Aufklappbereich nur die Ziele. |
| **Ziel überschritten** | Füllung läuft über die Zielmarke bis maximal zum Bahnende, **gleiche Farbe**, kein Symbol, kein Rot. Text „N over". |
| **Keine Daten (Tag)** | leere Bahn mit Zielmarke, Zahl `–`. |
| **Keine Daten (ganze Woche)** | Zeilen wie oben; statt Wochensumme der Text `t('Nothing logged this week yet')` in `text-label text-muted`; Budget-Balken leer; Makro-Schnitte ausgeblendet. |
| **Keine Ziele** (`target === null`) | keine Zielmarken; Bahnskala = größter Wochenwert des jeweiligen Makros; Kopf zeigt nur die Summe ohne „/ Ziel"; Modus-Schalter ausgeblendet. |
| **Laden** | Die Komponente rendert synchron aus dem Store; es gibt keinen Skelett-Zustand. Beim Wochenwechsel gleitet der Inhalt über `usePageSwipe` hinaus und herein. |
| **Bewegung** | Balkenfüllungen: `transform: scaleX()` mit `transform-origin: left`, `transition: transform var(--motion-base) var(--ease-spring)`. Beim ersten Erscheinen und beim Wochenwechsel von 0 auf den Wert, Zeilen um je 20 ms versetzt (`transition-delay`). Aufklappen: `grid-template-rows: 0fr → 1fr` in `--motion-base`. Zahlen im Kopf über `RollingNumber`. Alles ohne Bewegung bei `prefers-reduced-motion`. |

### 4.7 Barrierefreiheit

- Die Liste ist ein `<ol aria-label={t('Days of the week')}>`; jede Zeile ein `<li>` mit einem `<button>`
  über die ganze Zeile, `aria-expanded`, `aria-current="date"` für heute.
- `aria-label` jeder Zeile, vollständig ausgeschrieben, z. B.
  `"Tuesday, November 10: 2,602 of 2,448 kcal eaten, 154 over. Protein 150 of 176 g, fat 70 of 68 g, carbs 280 of 265 g."`
  Zukunft: `"Thursday, November 12: target 2,448 kcal."` Ohne Daten: `"… nothing logged."`
  Heute beginnt mit `"Today, …"`. Datum über `formatDate(d, 'long')` ohne Jahr bzw. den vorhandenen Stil `weekday`.
- Balken und Linien sind `aria-hidden`; die Information steckt im Label und im Aufklappbereich (echter Text).
- Modus-Schalter: `<button aria-pressed>` mit `aria-label` `t('Show remaining')` bzw. `t('Show eaten')`
  (beide Schlüssel existieren bereits).
- Kopf-Zusammenfassung als Text lesbar; der Budget-Balken hat `role="img"` und
  `aria-label` „12,400 of 17,136 kcal this week".
- Tippziele ≥ 44 × 44 px (`min-h-11`, für kleine Buttons die Utility `hit-44`).
- Kontraste nach Abschnitt 3.2. Die Zielmarke (Text mit 55 %) muss auf Bahn **und** Füllung ≥ 3 : 1 erreichen;
  falls nicht, Deckkraft erhöhen, nicht die Farbe wechseln.
- Fokus sichtbar: `focus-visible:outline-2 outline-highlight outline-offset-2`.

---

## 5. Task-Liste

Reihenfolge: Tokens → Basiskomponenten → Screens → Bereinigung. Standard-Prüfung für **jeden** Task:
`cd frontend && npm run format && npm run check && npm run build` muss grün sein (im Folgenden „Standardprüfung").

---

### T01 – Farb-, Radius-, Typo- und Motion-Tokens
- **Modell:** Sonnet · **Abhängig von:** –
- **Dateien:** `frontend/src/index.css`, `frontend/src/lib/theme.ts` *(Ausnahme von Regel 2: nur die Konstante `THEME_BG`)*, `frontend/src/lib/theme.test.ts` (falls dort Farbwerte geprüft werden), neu: `frontend/src/theme.contrast.test.ts`
- **Vorher:** neutrale Palette (`#121212`, weißer Akzent), Makrofarben Salbei/Stahl/Mauve/Terrakotta (dark, navy) bzw. Blau/Rot/Gelb/Grün (light, sand).
- **Nachher:**
  1. Alle Werte aus Tabelle 3.1 in den vier Theme-Blöcken (light in **beiden** Blöcken). „bleibt"-Werte nicht anfassen.
  2. Neue Tokens aus 3.1 (`--color-track`, `--radius-card`, `--radius-control`, `--ease-spring`, `--motion-fast`, `--motion-base`, `--dock-height`, `--dock-clearance`) und die sechs `--text-*`-Tokens aus 3.3 im `@theme`-Block. Für die Zeilenhöhe die Tailwind-v4-Schreibweise `--text-display--line-height: 1` usw. verwenden.
  3. `on-kcal/-protein/-fat/-carbs` in jedem Theme `var(--color-ink)`.
  4. Die drei Regeln am Dateiende, die `.text-carbs` in dunklen Themes aufhellen, entfernen.
  5. Kommentare in `index.css` aktualisieren (keine alten Farbnamen mehr).
  6. `THEME_BG` in `lib/theme.ts`: `dark: '#151312'`, `light: '#f4f5f7'`; navy und sand unverändert.
  7. `theme.contrast.test.ts`: liest `index.css` per `import css from './index.css?raw'`, zieht je Theme die Token-Werte heraus (dark aus `@theme`, die anderen aus ihrem `:root[data-theme="…"]`-Block; fehlende Werte erben von dark), berechnet WCAG-Kontraste und prüft die Regeln aus 3.2. Ausnahmeliste als benannte Konstante mit Kommentar: navy `--color-line`/`--color-edge` (transparent), navy `--color-accent` als Fläche, sand `--color-fat` auf `--color-bg`.
- **Akzeptanz:** Tabelle 3.1 stimmt Wert für Wert mit `index.css` überein · Kontrasttest grün (Anpassungen nach 3.2 protokolliert) · `git diff` zeigt im Sand-Block nur die sechs Datenfarben · Standardprüfung.

### T02 – Farbwerte außerhalb von CSS angleichen
- **Modell:** Haiku · **Abhängig von:** T01
- **Dateien:** `frontend/index.html`, `frontend/vite.config.ts`, `frontend/capacitor.config.ts`, `frontend/pwa-assets.config.ts`, `frontend/scripts/make-app-icons.mjs`
- **Vorher → Nachher:** jedes `#0b0b0d` und `#121212` → `#151312`; in `capacitor.config.ts` `iconColor: '#8ab4ff'` → `'#f0764a'`. Kommentare, die „matches --color-bg" sagen, bleiben richtig. Sonst nichts ändern (insbesondere `appId` nicht).
- **Akzeptanz:** `git grep -nE "#0b0b0d|#121212|#8ab4ff" -- frontend ':!frontend/android' ':!frontend/public' ':!frontend/assets'` liefert nichts · Standardprüfung.

### T03 – Mechanische Migration auf Typo- und Radius-Tokens
- **Modell:** Sonnet · **Abhängig von:** T01
- **Dateien:** alle `frontend/src/**/*.tsx` (keine `.ts`-Logik, keine Tests)
- **Vorher → Nachher (reines Suchen/Ersetzen in `className`-Strings):**
  `text-[40px]`→`text-display` · `text-[28px]`, `text-[26px]`→`text-title` · `text-[22px]`→`text-section` · `text-[15px]`→`text-body` · `text-[13px]`→`text-label` · `text-[12px]`→`text-xs` · `text-[11px]`, `text-[10px]`→`text-micro` · `rounded-2xl`→`rounded-card` · `rounded-xl`→`rounded-control` · `font-black`→`font-[650]`.
  In SVG-`<text className="… text-[13px]">`/`text-[12px]` ebenfalls ersetzen. `rounded-md`, `rounded-sm`, `rounded-[3px]`, `rounded-full` nicht anfassen (werden in späteren Tasks ersetzt).
- **Akzeptanz:** `git grep -nE "text-\[(10|11|12|13|15|22|26|28|40)px\]|rounded-2xl|rounded-xl|font-black" -- frontend/src` liefert nichts · keine anderen Änderungen im Diff · Standardprüfung.

### T04 – Begriffe umbenennen
- **Modell:** Sonnet · **Abhängig von:** T03
- **Dateien:** `frontend/src/components/TabBar.tsx`, `frontend/src/views/Dashboard.tsx`, `frontend/src/views/FoodLog.tsx`, `frontend/src/views/Strategy.tsx`, `frontend/src/views/More.tsx`, weitere Fundstellen laut `git grep`, `frontend/src/i18n/de.ts`, `frontend/e2e/*.ts`, `frontend/e2e-android/app.spec.ts`
- **Vorher → Nachher:** Tabelle 3.6 vollständig umsetzen (Code-Aufruf, `de.ts`, Tests). Im Tagebuch-Titel das `.toUpperCase()` entfernen. Interne Bezeichner (`View`-Werte `'dashboard' | 'foodlog' | 'strategy' | 'more'`, Komponentennamen, Icon-Namen) bleiben. Der Test-Helfer `tab(page, name)` in `frontend/e2e/fixtures.ts` sucht nach dem sichtbaren Tab-Text – alle Aufrufe auf die neuen Namen umstellen.
- **Akzeptanz:** `git grep -nE "'(DASHBOARD|STRATEGY|MORE|TODAY|YESTERDAY|CHECK-IN|Weekly Nutrition|Daily Nutrition|Insights & Analytics|Habits|Coached Program|New Program|Edit Program|Body Metrics|Food Log|Strategy)'" -- frontend/src frontend/e2e frontend/e2e-android` liefert nichts · kein unbenutzter alter Schlüssel in `de.ts` · Standardprüfung · `npm run build && npx playwright test smoke a11y` grün (Screenshot-Tests `visual` dürfen fehlschlagen; sie werden in T22 erneuert).

### T05 – Buttons, Felder, Umschalter
- **Modell:** Sonnet · **Abhängig von:** T03
- **Dateien:** `frontend/src/index.css` (Utilities `btn`, `btn-primary`, `field`, `pressable`, navy-Regel `.segmented`), `frontend/src/components/Segmented.tsx`
- **Vorher:** Buttons mit 0,75 rem Radius und Rahmen; Umschalter als Pillenbahn, aktives Segment invertiert (`bg-text text-bg`).
- **Nachher:** Stile aus 3.4. `Segmented` behält seine Props und `role="radiogroup"`/`role="radio"`/`aria-checked` exakt; neu ist der gleitende Daumen (ein `<span aria-hidden>` als erstes Kind, `position: absolute`). Die navy-Sonderregel `.segmented` so anpassen, dass die Bahn `rgb(255 255 255 / 0.06)` bleibt und der Daumen `--color-surface-2` nutzt. Übergangsdauern über `--motion-fast`/`--motion-base`.
- **Akzeptanz:** Umschalter zeigt in allen vier Themes einen gleitenden Daumen, nie eine weiß/schwarz invertierte Pille · Tastatur (Tab, Leertaste/Enter) funktioniert wie zuvor · Standardprüfung · `npx playwright test smoke a11y` grün.

### T06 – Navigation als schwebende Kapsel
- **Modell:** Sonnet · **Abhängig von:** T04, T05
- **Dateien:** `frontend/src/components/TabBar.tsx`, `frontend/src/index.css` (Utilities `pb-dock`, `bottom-dock`), sowie alle Stellen, die Platz für die alte Leiste reservieren: `git grep -nE "65px|pb-28|pb-44|bottom-\[calc" -- frontend/src`
- **Vorher:** randlose Leiste über die volle Breite, Plus-Button in der Mitte zwischen zwei Tab-Paaren.
- **Nachher:** Aufbau aus 3.4. Reihenfolge der Ziele: Overview, Journal, Plan, More; Plus rechts außerhalb der Kapsel. Das `<nav>`-Element umschließt Kapsel **und** Plus (der Test-Helfer sucht `nav button`). `aria-current="page"` bleibt. Neue Utilities: `pb-dock` = `padding-bottom: var(--dock-clearance)`, `bottom-dock` = `bottom: var(--dock-clearance)`. Alle Fundstellen des `git grep` auf diese Utilities umstellen (Seitenenden `pb-dock` plus bisheriger Zusatzabstand über Tailwind-Skala, fixierte Leisten `bottom-dock`).
- **Akzeptanz:** Kein Inhalt und keine fixierte Leiste wird von der Kapsel verdeckt (prüfen: Overview ganz nach unten scrollen; Journal mit ausgewählten Einträgen; Toast) · Kapsel respektiert `env(safe-area-inset-bottom)` · Plus-Button öffnet weiterhin das Kurzbefehl-Sheet · Standardprüfung · `npx playwright test smoke a11y` grün.

### T07 – Kleine Diagramme (Sparkline, MiniBars)
- **Modell:** Sonnet · **Abhängig von:** T01
- **Dateien:** `frontend/src/components/charts.tsx` (nur `Sparkline`, `MiniBars`)
- **Vorher → Nachher:** Stil aus 3.5. `Sparkline`: Prop `dots` bleibt in der Signatur, zeichnet aber nur noch den letzten Punkt; Fläche immer (Prop `fill` bleibt, Standard `true`); `<linearGradient>` braucht eine eindeutige `id` über `useId()`. `MiniBars`: `rx = min(3, bw / 2)`, Nulllinie durchgezogen in `--color-line`.
- **Akzeptanz:** keine Punktmarker außer dem letzten · kein `strokeDasharray` mehr in diesen beiden Komponenten · Standardprüfung.

### T08 – Große Diagramme (DetailChart, BarChart, WaterfallChart)
- **Modell:** Sonnet · **Abhängig von:** T07
- **Dateien:** `frontend/src/components/charts.tsx` (`DetailChart`), `frontend/src/components/BarCharts.tsx`
- **Vorher → Nachher:** Stil aus 3.5 vollständig. Props und Hover-/`onHover`-Verhalten unverändert. `data-testid="chart-target"` bleibt. Der eine hartcodierte Hex-Wert in `BarCharts.tsx` wird durch ein Token ersetzt. Balken-Einblendung nach 3.5.
- **Akzeptanz:** `git grep -nE "#[0-9a-fA-F]{3,8}\b|strokeDasharray" -- frontend/src/components/charts.tsx frontend/src/components/BarCharts.tsx` liefert nichts · Y-Werte stehen links innen · „Halten"-Tage sind als offene Ringe erkennbar · Standardprüfung · `npx playwright test smoke a11y` grün.

### T09 – Wochenansicht, Teil 1: Datenfunktion
- **Modell:** Sonnet · **Abhängig von:** –
- **Dateien:** neu `frontend/src/lib/weekSummary.ts`, neu `frontend/src/lib/weekSummary.test.ts`
- **Nachher:** `weekSummary` und `isoWeekNumber` exakt mit den Signaturen aus 4.4, rein und ohne Uhr-Zugriff. Tests mindestens: laufende Woche mit Lücken; Woche komplett in der Zukunft (nicht erreichbar über die UI, aber definiert: `eaten` = 0, `average` = null); Tag über Ziel (`ratio > 1`); fehlende Ziele (`target === null`); Summe der Ziele über 7 Tage bei unterschiedlichen Tageszielen; `isoWeekNumber('2026-11-10') === 46`, `('2027-01-01') === 53`, `('2024-12-30') === 1`.
- **Akzeptanz:** Tests grün · Datei importiert nur aus `./dates` und `./types` · Standardprüfung.

### T10 – Wochenansicht, Teil 2: Komponente (statisch) und Einbau
- **Modell:** Sonnet · **Abhängig von:** T03, T09
- **Dateien:** neu `frontend/src/components/WeekList.tsx`, `frontend/src/views/Dashboard.tsx`, `frontend/src/i18n/de.ts`, `frontend/e2e/smoke.spec.ts`, `frontend/e2e/visual.spec.ts`
- **Vorher:** `WeeklyNutrition` (Kachelraster) als erste Seite des Karussells.
- **Nachher:** `WeekList` nach 4.2–4.4 und 4.6 (alle Zustände außer Bewegung), 4.7 (Barrierefreiheit). Interaktion in diesem Task: Zeile antippen (wählen/aufklappen), Modus-Schalter, die beiden Wochen-Buttons, Chip „Today". In `Dashboard.tsx` wird die Funktion `WeeklyNutrition` **gelöscht** und im Karussell vorläufig durch `<WeekList />` ersetzt (das Karussell selbst entfernt T12). Neue Texte mit Deutsch: `Week {n}`→`KW {n}`, `Nothing logged this week yet`→`Diese Woche ist noch nichts eingetragen`, `Days of the week`→`Tage der Woche`, `eaten`→`gegessen`, `{n} over`→`{n} drüber`, `Ø {n} / day`→`Ø {n} / Tag`, sowie die Label-Bausteine aus 4.7. Vorhandene Schlüssel wiederverwenden, wo es sie gibt (`Today`, `left`, `Previous week`, `Next week`, `Show remaining`, `Show eaten`, `Protein`, `Fat`, `Carbs`, `Calories`). Tests, die „This week", `radio`-Rollen der alten Wochenkarte oder die Kachel-Buttons nutzen, auf die neue Struktur umstellen.
- **Akzeptanz:** In `Dashboard.tsx` existiert kein 7-spaltiges Raster (`grid-cols-7`) und kein „of {n}" der Wochenkarte mehr · alle Zustände aus 4.6 sind mit Testdaten sichtbar (Dev-Server, Datum wechseln) · Screenreader-Label einer Zeile entspricht dem Muster aus 4.7 · keine Farbe außer Tokens · Standardprüfung · `npx playwright test smoke a11y` grün.

### T11 – Wochenansicht, Teil 3: Gesten und Bewegung
- **Modell:** Sonnet · **Abhängig von:** T10 · **Skill:** `apple-design` laden
- **Dateien:** `frontend/src/components/WeekList.tsx`
- **Nachher:** Wischen zum Wochenwechsel mit `usePageSwipe` (Sperre nach vorn laut 4.5), Datumsauswahl über den Titel, Bewegung laut 4.6 (Balken, Versatz, Aufklappen, `RollingNumber` im Kopf), leichter `haptic()`-Tick beim Wochenwechsel. Senkrechtes Scrollen der Seite darf durch die Geste nicht blockiert werden.
- **Akzeptanz:** Wischen wechselt die Woche und lässt sich mitten in der Bewegung umkehren · mit „Bewegung reduzieren" (DevTools → Rendering) springt alles ohne Animation · die sr-only-Buttons funktionieren weiter · Standardprüfung · `npx playwright test smoke a11y` grün.

### T12 – Übersicht neu ordnen (Karussell entfernen, Kacheln, Regelmäßigkeit)
- **Modell:** Sonnet · **Abhängig von:** T04, T07, T10
- **Dateien:** `frontend/src/views/Dashboard.tsx`, `frontend/src/i18n/de.ts`, `frontend/e2e/smoke.spec.ts`, `frontend/e2e/visual.spec.ts`
- **Vorher:** Karussell mit drei Seiten und Seitenpunkten; darunter 2-Spalten-Karten (Titel, Untertitel, Diagramm, Wert unten, Pfeil); Gewohnheiten als 10 × 3-Punkteraster.
- **Nachher:**
  1. `TopCarousel` löschen. `settings.dashboardPage` wird nicht mehr gelesen oder geschrieben (das Feld im Datenmodell bleibt unangetastet).
  2. Reihenfolge der Seite: Kopf (Eyebrow = heutiges Datum lang, Titel „Overview", Einstellungs-Button) → `BackupReminder` → `TodayCard` → `NextActions` → `WeeklyReportCard` → Abschnitt **Week** (`WeekList`) → Abschnitt **Trends** → **Day in detail** (`DailyNutrition`) → **Energy balance** (`EnergyBalance`) → **Consistency** → **Nutrients** → **Body** → **Activity** → Liste „More".
  3. `InsightCard` wird zu `MetricTile` (gleiche Props): oben Eyebrow-Label (`text-micro uppercase text-muted`), darunter der Wert (`text-section font-semibold tabular-nums`), darunter der Untertitel (`text-xs text-muted`), das Diagramm am unteren Kartenrand. Kein Pfeil-Icon mehr; die ganze Kachel bleibt ein Button mit `pressable`.
  4. Abschnitt Trends: „Trend weight" und „Expenditure" als **breite** Kacheln (volle Breite, Wert links, Sparkline rechts, `grid-cols-[auto_1fr]`), „Energy balance" (7 Tage) und „Goal progress" darunter zweispaltig.
  5. `HabitCard`: statt Punkteraster ein **Strichband** – 30 senkrechte Striche in einer Reihe (`flex gap-0.5 items-end h-8`), erfüllter Tag: volle Höhe in der Kartenfarbe, nicht erfüllt: `h-2` in `bg-track`. `rounded-full`, Breite `flex-1`.
  6. Fortschrittsbalken `Bar` nach 3.4.
- **Akzeptanz:** kein `snap-x`, kein `role="tablist"` mehr in `Dashboard.tsx` · alle bisherigen Kacheln sind noch vorhanden und führen zum selben Ziel wie vorher (jede antippen) · `git grep -n "dashboardPage" -- frontend/src/views` liefert nichts · Standardprüfung · `npx playwright test smoke a11y` grün.

### T13 – Karten „Day in detail" und „Energy balance"
- **Modell:** Sonnet · **Abhängig von:** T05, T12
- **Dateien:** `frontend/src/views/DashboardPages.tsx`, `frontend/src/i18n/de.ts`, `frontend/e2e/smoke.spec.ts`
- **Vorher:** `DailyNutrition`: 270°-Bogen mit großer Zahl in der Mitte, Werte links und rechts, Umschalter unten. `EnergyBalance`: Balken mit gepunkteter Linie, darunter die Rechenzeile „A − B = C", Umschalter unten.
- **Nachher:**
  - `DailyNutrition`: kein Bogen, kein Kreis. Oben links die gegessene Energie (`text-display`, `RollingNumber`) mit Einheit; rechts zwei kleine Kennzahlen untereinander („Target", „Left" bzw. „Over"). Darunter ein **Zusammensetzungsbalken** (`h-3 rounded-full bg-track`, darin nebeneinander drei Segmente Protein/Fett/Kohlenhydrate, Breite = Energieanteil des Makros am Tagesziel: `4·P`, `9·F`, `4·C` geteilt durch Ziel-kcal, Summe auf 100 % begrenzt). Darunter drei Makrozeilen: Punkt + Name, Balken mit Zielmarke (120-%-Skala wie in 4.3), rechts „gegessen / Ziel g · N left". Der Umschalter entfällt, weil beide Werte immer sichtbar sind.
  - `EnergyBalance`: Diagramm wie bisher aufgebaut, aber Linie durchgezogen (2 px, `--color-tdee`), Balken nach 3.5. Der Umschalter „Expenditure / Targets" wandert in den Kartenkopf (rechts, `size="sm"`). Statt der Rechenzeile eine Definitionsliste mit drei Zeilen (`Intake Ø`, `Expenditure Ø` bzw. `Target Ø`, `Balance Ø`), Wert rechtsbündig `text-body font-semibold tabular-nums`; vor den ersten beiden ein Farbpunkt bzw. Farbstrich als Legende.
- **Akzeptanz:** kein `<circle>` und kein `strokeDasharray` in `DashboardPages.tsx` · alle bisher gezeigten Zahlen sind weiter sichtbar (gegessen, Ziel, verbleibend je Makro; Aufnahme, Referenz, Differenz) · Standardprüfung · `npx playwright test smoke a11y` grün.

### T14 – Tagebuch: Kopf, Tagesleiste, Makro-Zusammenfassung
- **Modell:** Sonnet · **Abhängig von:** T04, T06
- **Dateien:** `frontend/src/views/FoodLog.tsx` (nur `<header>`), `frontend/src/views/foodlog/DayPill.tsx`, `frontend/src/views/foodlog/MacroSummary.tsx`
- **Vorher:** Titel in Versalien; Tagespillen (hohe Kapsel, umlaufender Fortschrittsrand, Punkt für heute); Kopfzeile mit Flammen-Icon und „P / F / C" samt 3-px-Balken.
- **Nachher:**
  - Kopf: Eyebrow = volles Datum, Titel „Today"/„Yesterday"/Wochentag in `text-title`.
  - `DayPill` (Dateiname und Props bleiben): Spalte aus Wochentag (`text-micro`, heute `text-highlight font-semibold`), Tageszahl in einem Kreis `h-9 w-9 rounded-full` (gewählt: `bg-surface-3` plus `outline-2 outline-highlight`), darunter ein Fortschrittsstrich `h-[3px] w-6 rounded-full bg-track` mit Füllung `bg-kcal` nach `fraction`. Kein umlaufender Rand, kein Punkt. `aria-pressed`, `data-date` und der `sr-only`-Text bleiben.
  - `MacroSummary`: oben eine Zeile für Energie – links „gegessen / Ziel kcal" (bzw. „N left") in `text-body font-semibold`, darunter ein Balken `h-1.5` über die volle Breite. Darunter drei Spalten Protein/Fett/Kohlenhydrate: Farbpunkt + Buchstabe, Wert, Balken `h-1`. Kein Flammen-Icon. Den Kommentar über der Funktion `plain` neu formulieren („Compact numbers without thousands separator.").
- **Akzeptanz:** kein `<rect … rx="19">` und kein `IconFlame` mehr in diesen Dateien · Tageswechsel per Tippen und Wischen funktioniert · Standardprüfung · `npx playwright test smoke a11y` grün.

### T15 – Tagebuch: Zeitleiste
- **Modell:** Sonnet · **Abhängig von:** T14
- **Dateien:** `frontend/src/views/FoodLog.tsx` (`<main>`, `Badge`, `SelectionBar`), `frontend/src/views/foodlog/EntryCard.tsx`, `frontend/src/views/foodlog/NextMealCard.tsx`
- **Vorher:** Uhrzeit als gefüllte Pille, runder Plus-Button, Stundensummen mit runden Buchstaben-Badges.
- **Nachher:** Uhrzeit als reiner Text (`text-label tabular-nums text-muted`, feste Breite `w-11`); auf der senkrechten Leitlinie pro Stunde ein Punkt (`h-1.5 w-1.5 rounded-full`, mit Einträgen `bg-muted`, ohne `bg-line`). Der Uhrzeit-Text bleibt der Button für das Stundenmenü (gleiches `aria-label`, `hit-44`). Plus-Button: `h-8 w-8 rounded-control bg-surface-2`. Stundensummen: Zahl + Buchstabe in Makrofarbe als Text (`text-protein` usw.), ohne Kreis. Drop-Ziel und gezogener Eintrag: Umrandung `outline-highlight` statt `outline-kcal`/`ring-kcal`. Gewählte Einträge: `outline-2 outline-highlight` statt `ring-text`. Alle `data-hour`-, `data-entry`- und `aria-label`-Attribute bleiben. Gesten (Wischen, Halten-und-Ziehen) nicht verändern.
- **Akzeptanz:** Loggen, Bearbeiten, Löschen mit Undo, Kopieren/Einfügen, Verschieben per Ziehen funktionieren wie zuvor · Standardprüfung · `npx playwright test smoke a11y` grün.

### T16 – Plan-Screen
- **Modell:** Sonnet · **Abhängig von:** T04, T05
- **Dateien:** `frontend/src/views/Strategy.tsx`, `frontend/src/views/strategy/shared.tsx`, `frontend/src/views/strategy/CheckInSheet.tsx`, `frontend/src/views/strategy/GoalSheet.tsx`, `frontend/src/views/strategy/ProgramSheet.tsx`
- **Vorher:** runder Countdown-Ring bis zum Check-in; Aktionen als Pillen-Buttons.
- **Nachher:** `CheckInRing` wird zu einem **Countdown-Streifen**: sieben Segmente nebeneinander (`flex gap-1`, je `h-1.5 flex-1 rounded-full`), vergangene Tage seit dem letzten Check-in `bg-highlight`, übrige `bg-track`; daneben/darunter der Text („{n} days until check-in" bzw. „Check-in is due") und bei Fälligkeit ein `btn btn-primary`. Kein `<circle>`. `PillButton` nutzt `btn` mit `rounded-control`. Kopf wie in 3.3. In den drei Sheets nur Token-Pflege (Radien, Abstände, Umschalter kommen aus T05); Ablauf und Felder bleiben.
- **Akzeptanz:** kein `<circle>` in `Strategy.tsx` · Check-in, Ziel setzen, Plan anpassen und Diätpause funktionieren wie zuvor · `data-testid="diet-break"` vorhanden · Standardprüfung · `npx playwright test smoke a11y` grün.

### T17 – Detail-Screens
- **Modell:** Sonnet · **Abhängig von:** T08
- **Dateien:** `frontend/src/views/Details.tsx`, `frontend/src/views/metrics/*.tsx`, `frontend/src/views/Body.tsx`, `frontend/src/views/Nutrients.tsx`, `frontend/src/components/WeightRuler.tsx`, `frontend/src/components/MonthList.tsx`, `frontend/src/components/WeeklyReport.tsx`
- **Vorher → Nachher:** `Screen`-Kopf: Titel linksbündig neben dem Zurück-Button (`text-section font-semibold`), nicht mehr zentriert. `Header` (Wert + Differenz): Hauptwert in `text-display`, Differenz und Zeitraum darunter in einer Zeile `text-label text-muted`. Legenden als Punkt/Strich + Text. Alle Hex-Werte ersetzen: die Sekundärlinie im Gewichtsdiagramm (`color-mix(… #5a3fb0)`) wird `color-mix(in srgb, var(--color-trend) 45%, var(--color-muted))`; die Fundstellen in `GoalDetail.tsx` und `WeightRuler.tsx` bekommen passende Tokens. Den Kommentar in `Details.tsx` mit „reference UI" neu formulieren (nur beschreiben, was der Code tut).
- **Akzeptanz:** `git grep -nE "#[0-9a-fA-F]{3,8}\b" -- 'frontend/src/**/*.tsx'` liefert nichts · jeder Detail-Screen öffnet und schließt (Zurück-Button und Android-Zurück) · Standardprüfung · `npx playwright test smoke a11y` grün.

### T18 – Übrige Screens und Overlays (Token-Pflege)
- **Modell:** Sonnet · **Abhängig von:** T05, T06
- **Dateien:** `frontend/src/views/More.tsx`, `Settings.tsx`, `Onboarding.tsx`, `DataManager.tsx`, `FoodManager.tsx`, `frontend/src/components/Sheet.tsx`, `Sheets.tsx`, `Numpad.tsx`, `NumpadPad.tsx`, `Intro.tsx`, `FoodDrawer.tsx`, `BarcodeScanner.tsx`, `TodayCard.tsx`, `BackupReminder.tsx`, `ErrorBoundary.tsx`, `frontend/src/components/drawer/*.tsx`
- **Vorher → Nachher:** Seitenköpfe nach 3.3. Jede Auswahl-/Fokusmarkierung, die `ring-text`, `bg-text text-bg` oder `border-text` nutzt, wird `outline-highlight` bzw. `bg-highlight text-on-accent` (in navy: Text auf `highlight` muss ≥ 4,5 : 1 erreichen, sonst `bg-surface-3 outline-2 outline-highlight` verwenden). Verbliebene `rounded-md`/`rounded-sm`/`rounded-[3px]` auf `rounded-control` oder `rounded-full`. `TodayCard`: Balken nach 3.4, sonst unverändert. Keine Änderung an Abläufen, Feldern oder Texten.
- **Akzeptanz:** `git grep -nE "ring-text|bg-text text-bg|rounded-\[" -- frontend/src` liefert höchstens Fundstellen, die im Fortschrittsprotokoll begründet sind · Onboarding (frischer Start), Import-Seite, Backup, Numpad, Barcode-Dialog öffnen fehlerfrei · Standardprüfung · `npx playwright test smoke a11y` grün.

### T19 – Bezüge zur Original-App aus dem Code entfernen
- **Modell:** Sonnet (sorgfältig; berührt ausnahmsweise `lib/` und `store/`) · **Abhängig von:** T18
- **Dateien:** `frontend/src/lib/importer.ts` (+ Test), `trackerImport.ts` (+ Test), `importMerge.ts` (+ Test), `appState.ts` (+ Test), `backup.ts` (+ Test), `migrations.ts` (+ Test), `types.ts`, `expenditure.ts` (+ Test), `foodLog.ts` (+ Test), `nutrients.ts`, `format.ts`, `goalPlan.ts`, `weightTrend.test.ts`, `insights.test.ts`, `frontend/src/store/useStore.ts` (+ Test), `frontend/src/views/Settings.tsx`, `More.tsx`, `Onboarding.tsx`, `FoodManager.tsx`, `Dashboard.tsx`, `frontend/src/i18n/de.ts`, `frontend/e2e/smoke.spec.ts`, `frontend/scripts/*.sh`, `frontend/scripts/check-bundle.mjs`, `scripts/prepare_seed.py`, `.gitignore`, `.dockerignore`
- **Dies ist die einzige erlaubte Änderung am Datenmodell.** Die Import-Funktion selbst bleibt vollständig erhalten.
- **Nachher:**
  1. **Bezeichner:** `importTrackerApp`→`importTrackerFiles`, `parseTrackerApp`→`parseTrackerFiles`, `importTrackerAppFiles`→`importExportFiles`, `parseTrackerAppWorkbook`→`parseExportWorkbook`, `parseTrackerAppCsv`→`parseExportCsv`, `isTrackerAppCsv`→`isWorkbookFoodCsv`, Komponente `TrackerAppImport`→`TrackerImport`. Alle Aufrufer und Tests anpassen.
  2. **Gespeicherte Werte:** `DataSource`-Wert `'TrackerApp-import'`→`'file-import'`; `Food.source`-Wert `'TrackerApp'`→`'imported'`; `TrackerFormat`-Wert `'TrackerApp'`→`'workbook'`. `SCHEMA_VERSION` von 3 auf 4. Neue Migration `MIGRATIONS[3]`, die **ohne den alten Namen** auskommt: (a) ist `state.source` keiner der Werte `'onboarding' | 'file-import' | 'dev-seed' | 'backup' | 'server'`, wird es `'file-import'`; (b) für jedes Element von `state.foods` (falls Array): ist `source` gesetzt und keiner der Werte `'custom' | 'recipe' | 'openfoodfacts' | 'imported'`, wird es `'imported'`. Tests für beide Fälle plus „unveränderte Werte bleiben". `api/server.js` nicht ändern; nur prüfen, ob dort eine Schema-Version festgeschrieben ist – falls ja, unter „Offene Fragen" notieren.
  3. **ID-Präfixe:** neue Importe erzeugen `imp-${idx}` und `imp-food-${i}` statt `mf-…`. Vorhandene gespeicherte IDs werden nicht migriert. Kommentar in `importMerge.ts` neutral formulieren. Tests anpassen.
  4. **Blatt- und Spaltennamen des Exportformats** (`'Scale Weight'`, `'Calories & Macros'`, `'Quick Export'`, `'Food Log'`, `'Serving Weight (g)'` …) **bleiben** – sie sind nötig, damit der Import funktioniert.
  5. **UI-Texte:** `TrackerApp .xlsx / .csv`→`Spreadsheet export (.xlsx / .csv)` (de: `Tabellen-Export (.xlsx / .csv)`); `Import TrackerApp`→`Import from another app` (de: `Aus anderer App importieren`); `TrackerApp data merged`→`Imported data merged` (de: `Importierte Daten zusammengeführt`); `TrackerApp import complete`→`Import complete` (de: `Import abgeschlossen`); `Please choose .xlsx or .csv files from your TrackerApp export.`→`Please choose .xlsx or .csv export files.` (de: `Bitte wähle exportierte .xlsx- oder .csv-Dateien.`); `No TrackerApp data found in the selected files.`→`No usable data found in the selected files.` (de: `In den gewählten Dateien wurden keine verwertbaren Daten gefunden.`); in allen Aufzählungen von Import-Quellen den Namen streichen und am Ende `and compatible spreadsheet exports` (de: `und kompatible Tabellen-Exporte`) ergänzen; der Quellen-Name in `FoodManager.tsx` (`SOURCE`) wird `Imported` (de: `Importiert`); der einzelne Wörterbuch-Eintrag mit dem Namen entfällt.
  6. **Kommentare:** jede Erwähnung der Original-App und jede Formulierung „reference app / reference header / reference UI / reference dashboard cards / like the reference" neutral umschreiben: beschreiben, was der Code tut, ohne Vergleich. Wo importierte Vergleichswerte gemeint sind: „reference values contained in an imported export". Abkürzung „MF" in Tests ausschreiben als „imported".
  7. **Skripte und Ignore-Dateien:** Container-/Volume-Namen `TrackerApp20-frontend-1` und `TrackerApp20_frontend_node_modules` durch Variablen mit neutralem Standard ersetzen (`${OPENMACRO_CONTAINER:-openmacro-frontend-1}`, `${OPENMACRO_NODE_MODULES_VOLUME:-openmacro_frontend_node_modules}`). In `prepare_seed.py` die Muster auf `*.xlsx` und `*.csv` in `data_raw/` ändern und den Docstring neutral fassen. In `.gitignore`/`.dockerignore` die Zeile mit dem Dateinamenmuster durch `data_raw/**` ersetzen (der Ordner ist bereits ignoriert; `*.xlsx` bleibt ignoriert). Die Test-Dateinamen in `smoke.spec.ts` auf `export-test.csv` ändern.
- **Akzeptanz:** `git grep -niE "macro ?factor|\bMF\b|reference (app|ui|header|dashboard)|like the reference" -- . ':!docs/REDESIGN_PLAN.md' ':!README.md' ':!claude.md' ':!Planung.md' ':!CHANGELOG.md'` liefert nichts · Migrationstests grün · Import einer Export-Datei funktioniert weiter (vorhandene Importer-Tests grün) · ein Backup mit `schemaVersion: 3` lässt sich wiederherstellen (Test) · Standardprüfung · `npx playwright test smoke a11y` grün.

### T20 – Dokumentation, Hinweise, Fremdinhalte
- **Modell:** Sonnet · **Abhängig von:** T19
- **Dateien:** `README.md`, `claude.md`, `Planung.md`, `CHANGELOG.md`, `frontend/public/privacypolicy.html`, `SKILL.md` (löschen), neu `NOTICE.md`
- **Nachher:**
  1. `README.md`: Einleitung ohne Bezug („Local-first nutrition, trend-weight and adaptive expenditure tracker"). Die Zeile „Inspired by …", der Benchmark-Absatz („Verified against a real … export") und der Abschnitt „Importing your … data" werden neutral neu geschrieben („Importing data from other apps": unterstützte Formate sind Cronometer, MyFitnessPal, Lose It, openGym sowie kompatible Tabellen-Exporte). Begriffe nach 3.6. Docker-Befehle mit den neuen Volume-Namen. Abschnitt „License" verweist auf `LICENSE` (Datei legt der Projektinhaber an, siehe 6.4). Hinweis-Absatz **ohne Namensnennung**: „openMacro is an independent open-source project. It is not affiliated with, endorsed by or derived from any commercial nutrition app. All product names mentioned are trademarks of their respective owners."
  2. `claude.md`: alle Erwähnungen entfernen; Benchmarks heißen „against the reference values contained in the imported export"; „…-style holding rule" wird „weekly holding rule"; Abschnitt 4 (Views) an die neue UI anpassen (Begriffe, Wochenliste statt Raster, kein Karussell); Datenquellen-Wert und Importer-Namen aus T19.
  3. `Planung.md` und `CHANGELOG.md`: Erwähnungen neutral umformulieren („Tabellen-Import", „spreadsheet import"); Befehle mit alten Container-Namen und absoluten lokalen Pfaden (`C:\Users\…`) durch relative, neutrale ersetzen.
  4. `SKILL.md` löschen (fremder Inhalt mit ungeklärter Lizenz). In Regel 9 dieses Plans gilt danach nur noch der installierte Skill `apple-design`.
  5. `NOTICE.md`: Fremdbestandteile und Lizenzen – DM Sans (SIL OFL 1.1), Google Material Symbols (Apache-2.0), SheetJS (Apache-2.0), ZXing (Apache-2.0), Open Food Facts (ODbL, Datenbankinhalte DbCL) – jeweils mit Link.
- **Akzeptanz:** `git grep -niE "macro ?factor|stronger ?by ?science|reference app" -- . ':!docs/REDESIGN_PLAN.md'` liefert nichts · `git grep -n "C:\\\\Users" -- .` liefert nichts außerhalb dieses Plans · `SKILL.md` existiert nicht mehr · Standardprüfung.

### T21 – App-Icon, Splash, Android-Widget
- **Modell:** Sonnet · **Abhängig von:** T02
- **Dateien:** `frontend/public/icon.svg`, erzeugte Dateien in `frontend/public/` und `frontend/assets/`, `frontend/android/app/src/main/res/drawable/widget_bg.xml`, `widget_progress.xml`, `frontend/android/app/src/main/res/layout/widget_kcal.xml`, `frontend/android/app/src/main/java/io/github/louismuench/openmacro/KcalWidget.kt`, die `mipmap-*`/`drawable*`-Bilder unter `frontend/android/app/src/main/res/`
- **Nachher:** `icon.svg` in der neuen Palette, gleiche Idee (eigene Grafik, kein Fremd-Asset): Hintergrund `#151312`, Achsen `#36312e`, Kurve `#f0764a`, Punkte `#f4efe9`, die drei Quadrate `#45b8ac`, `#e3b341`, `#7c9cf0`. Danach neu erzeugen: `npx pwa-assets-generator`, `node scripts/make-app-icons.mjs`, `npx @capacitor/assets generate --android --iconBackgroundColor '#151312' --splashBackgroundColor '#151312'`. Widget-Farben: Hintergrund `#1e1b19`, Fortschritt `#f0764a`, Bahn `#36312e`, Text `#f4efe9`, Nebentext `#a39b94`. (Native Ressourcen können keine CSS-Tokens lesen; hier sind feste Werte zulässig.) Schlägt ein Generator fehl: nicht nachinstallieren, sondern unter „Offene Fragen" notieren und nur `icon.svg` und die Widget-Dateien committen.
- **Akzeptanz:** `git grep -nE "#8ab4ff|#7cc4ff|#f2c36b|#b79cff|#0b0b0d" -- frontend ':!frontend/package-lock.json'` liefert nichts · Standardprüfung. Der APK-Build wird nicht ausgeführt.

### T22 – Testlauf und neue Screenshot-Referenzen
- **Modell:** Sonnet · **Abhängig von:** T11–T21
- **Dateien:** `frontend/e2e/*.ts`, `frontend/e2e/visual.spec.ts-snapshots/*.png`
- **Nachher:** Alle Playwright-Tests auf die neue UI gebracht. Die vier alten Referenzbilder löschen und im CI-Container neu erzeugen (aus dem Repo-Wurzelverzeichnis; benötigt Docker):
  `docker run --rm -v "$PWD:/app" -w /app/frontend mcr.microsoft.com/playwright:v1.64.1-noble sh -c "npm ci && npm run build && npx playwright test visual --update-snapshots && npm run size && npx playwright test"`
  Ist Docker nicht verfügbar: alte Bilder trotzdem löschen, Status `blockiert`, Eintrag unter „Offene Fragen".
- **Akzeptanz:** `npx playwright test` vollständig grün im Container · `npm run size` grün (Bundle-Budget) · die vier PNGs zeigen die neue UI.

### T23 – Schlussprüfung
- **Modell:** Sonnet · **Abhängig von:** T22
- **Dateien:** `docs/REDESIGN_PLAN.md` (Protokoll), keine Code-Änderungen
- **Nachher:** Abschluss-Checkliste (Abschnitt 8) Punkt für Punkt prüfen und abhaken; jede Abweichung als „Offene Frage". Diesen Plan **nicht** löschen – das Entfernen aus dem öffentlichen Stand passiert bei der Veröffentlichung (Abschnitt 7).
- **Akzeptanz:** Checkliste vollständig bearbeitet · Standardprüfung.

---

## 6. Bereinigung (Übersicht)

1. **Bezüge entfernen:** T19 (Code, Tests, Skripte, gespeicherte Werte) und T20 (Dokumente). Prüfmuster:
   `git grep -niE "macro ?factor|stronger ?by ?science|\bMF\b|reference (app|ui|header|dashboard)|like the reference"`.
2. **Umbenennung:** Der App-Name **openMacro**, die App-ID `io.github.louismuench.openmacro` und der Paketname
   bleiben (Entscheidung des Projektinhabers). Umbenannt werden Feature-Begriffe (T04) und interne Importer-Namen (T19).
3. **Asset-Ersatz:** Icon, Splash, Widget in der neuen Palette (T21); Screenshot-Referenzen neu (T22). Es gibt
   keine aus der Original-App stammenden Bilder, Icons oder Schriften im Projekt.
4. **Lizenzvorschlag (Entscheidung trifft der Projektinhaber):**
   - **MIT** – empfohlen, wenn kein fremder Copyleft-Code enthalten ist: maximal einfache Nutzung, passt zu allen Abhängigkeiten (Apache-2.0, OFL, ODbL-Daten werden nur abgerufen).
   - **AGPL-3.0** – wenn Ableger (auch gehostete) offen bleiben sollen. **Pflicht**, falls irgendwo Code aus dem AGPL-Projekt openGym übernommen wurde; das muss der Projektinhaber bestätigen.
   - **Apache-2.0** – wie MIT, zusätzlich mit ausdrücklicher Patent- und Markenklausel.
5. **Hinweis im README:** unabhängiges Projekt ohne Verbindung zu kommerziellen Apps (T20). Auf Wunsch des
   Projektinhabers ohne Namensnennung.

---

## 7. Veröffentlichung – NICHT automatisch ausführen

Kein Umsetzer pusht, erstellt Repos oder ändert die Sichtbarkeit. Optionen für den Projektinhaber:

| Option | Vorgehen | Bewertung |
|---|---|---|
| **A – Neues öffentliches Repo mit frischer History** | Stand von `redesign/ui` ohne `.git` in einen neuen Ordner kopieren (`git archive redesign/ui \| tar -x -C ../openmacro-public`), dort `docs/REDESIGN_PLAN.md` löschen, `git init`, ein Start-Commit, neues öffentliches Repo. Das bisherige Repo bleibt privat als Archiv. | **Empfohlen.** Alte Screenshots, Texte und Commit-Messages werden nie öffentlich. |
| B – Bisheriges Repo öffentlich schalten | `redesign/ui` nach `main` mergen, Sichtbarkeit ändern. | Nicht empfohlen: Tag `v0-pre-redesign`, Branch `archive/pre-redesign` und die gesamte History wären öffentlich. |
| C – History umschreiben | Squash auf einen Commit, alte Branches/Tags löschen, Force-Push. | Möglich, aber fehleranfällig; alte Objekte können auf GitHub eine Zeit lang erreichbar bleiben. |

Vor dem ersten öffentlichen Push in jedem Fall: Abschluss-Checkliste, Lizenzdatei, lokaler Ordner und
Docker-Volumes umbenannt, GitHub-Pages-Variable `DEPLOY_PAGES` bewusst gesetzt oder nicht.

---

## 8. Abschluss-Checkliste vor der Veröffentlichung

- [ ] Alle Tasks T01–T23 `fertig`, „Offene Fragen" leer oder vom Projektinhaber entschieden — *Tasks fertig; offen beim Projektinhaber: F2 (T20, Hinweis ohne Namen), F3 (Lizenz/openGym)*
- [x] `npm run check`, `npm run build`, `npm run size` grün; Playwright komplett grün im Container (45/45)
- [x] Prüfmuster aus 6.1 liefert im zu veröffentlichenden Stand keinen Treffer (dieser Plan ist dort gelöscht) — *auch keine Treffer mehr in Binärdateien*
- [x] Keine Hex-Farben in `frontend/src/**/*.tsx`; Kontrasttest grün
- [ ] Wochenansicht: kein Raster, kein Karussell, keine Seitenpunkte; alle Zustände aus 4.6 geprüft — *kein Raster/Karussell/Punkte ✓; gesehen: heute, gewählt, Vergangenheit, Zukunft, über Ziel, Vorwoche. Nicht sichtbar geprüft: „keine Ziele", „ganze Woche ohne Daten"*
- [ ] Vier Themes durchgesehen (dark, light, navy, sand); Sand-Neutralfarben und `#4a6b82` unverändert — *Sand-Werte ✓ (Test + Diff); dark/light per Screenshot, navy/sand nur per Kontrasttest – Durchsicht am Gerät steht aus*
- [ ] Screenreader-Durchgang Übersicht + Tagebuch (TalkBack oder NVDA) — *nur axe-Tests; echter Durchgang steht aus*
- [ ] Projektinhaber hat die neue UI Seite für Seite neben die Original-App gelegt und sieht keine Verwechslungsgefahr
- [ ] Altes Backup (Schema 3) lässt sich wiederherstellen; Sync zwischen zwei Geräten mit neuer Version funktioniert — *Schema 3 ✓ (Test `migrations.test.ts`); Sync zwischen zwei Geräten nicht geprüft*
- [ ] `LICENSE` vorhanden (Entscheidung 6.4), `NOTICE.md` vollständig, `SKILL.md` entfernt — *NOTICE ✓, SKILL.md entfernt ✓, LICENSE fehlt (F3)*
- [x] Keine privaten Daten: `data/`, `data_raw/`, `frontend/public/local_seed.json`, `dist-android/`, `*.jks` nicht im Stand
- [ ] Keine absoluten lokalen Pfade, keine alten Container-/Volume-Namen — *in den Dateien ✓; lokal heißen Ordner, Compose-Projekt und Volume noch `TrackerApp20…` (Skripte nehmen sie per `OPENMACRO_CONTAINER` / `OPENMACRO_NODE_MODULES_VOLUME`)*
- [ ] Namensrecherche „openMacro" (Marken, App-Stores, GitHub) durch den Projektinhaber
- [ ] Veröffentlichungsweg nach Abschnitt 7 gewählt; altes Repo bleibt privat

---

## 9. Fortschrittsprotokoll

| Task | Status | Commit | Notizen |
|---|---|---|---|
| T01 Tokens | fertig | `T01:` (git log) | Kontrasttest liest `index.css` per `readFileSync` (`?raw` wird vom Tailwind-Plugin umgeschrieben). Sand-Helligkeit nach 3.2 angepasst (HSL-L −2 %-Schritte, Text auf `bg` ≥ 4,5): kcal `#9c4424`→`#944022`, protein `#2f6f68`→`#29615b`, carbs `#8f6418`→`#755214`, trend `#4a7c59`→`#3b6247`, tdee `#9a4460`→`#8c3e57`. Fett `#4a6b82` unverändert (Ausnahme `sand:fat-text-on-bg`). |
| T02 Farbwerte außerhalb CSS | fertig | `T02:` (git log) | 5 Dateien; Akzeptanz-grep leer. |
| T03 Typo-/Radius-Migration | fertig | `T03:` (git log) | 45 Dateien; einziger Nebeneffekt: Biome bricht eine Zeile in `BarcodeScanner.tsx` wegen der längeren Klasse um. |
| T04 Begriffe | fertig | `T04:` (git log) | Akzeptanz-grep findet nur `'Food Log'` als Blattname des Exportformats in `lib/importer.ts` (+ Test) – bleibt laut T19 Punkt 4. `Nutrition` bleibt in `RecipeBuilder`/`DashboardPages` (nur der Dashboard-Abschnitt heißt jetzt `Nutrients`), `General` bleibt als Nährstoffgruppe. `Dashboard pages` bleibt bis T12. a11y-Test „fixed to dark“ prüfte noch die alte Hintergrundfarbe aus T01 → auf `rgb(21, 19, 18)` aktualisiert. `e2e-android` angepasst, aber nicht ausgeführt (kein Gerät). |
| T05 Buttons, Felder, Umschalter | fertig | `T05:` (git log) | Daumen nutzt `rounded-[calc(var(--radius-control)-2px)]` wie in 3.4 vorgegeben (für den T18-grep begründet). Navy-Daumen zusätzlich `background-image: none`, sonst greift der radiale Verlauf von `.bg-surface`. Die zwei handgebauten Umschalter in `Details.tsx` und `Nutrients.tsx` (nicht über `Segmented`) gehören zu T17-Dateien und sind hier unverändert. |
| T06 Navigation | fertig | `T06:` (git log) | Neue Utilities `pb-dock`, `pb-dock-N` (= Freiraum + N Spacing-Schritte, statt eckiger Klammern), `bottom-dock` und `bottom-dock-edge` (Position der Kapsel selbst). Seitenenden `pb-28`→`pb-dock-12`, Tagebuch `pb-44`→`pb-dock-28` (bisheriger Zusatzabstand über der Leiste). Toast sitzt oben, unberührt. |
| T07 Kleine Diagramme | fertig | `T07:` (git log) | Neue Helfer in `charts.tsx`: `useAppear`/`fadeIn` (Einblenden), `AreaGradient`, `useGradientId` (useId, für `url(#…)` bereinigt). Zusätzlich in `index.css` eine navy-Regel `.stroke-line` (wie die vorhandene `.bg-line`), weil `--color-line` in navy transparent ist und das Raster laut 3.5 dort `rgb(255 255 255 / 0.07)` braucht. |
| T08 Große Diagramme | fertig | `T08:` (git log) | Hex `#000` im Wasserfall (`towards`) → `var(--color-bg)` (abgetönt statt abgedunkelt; in hellen Themes damit heller statt dunkler, bleibt unterscheidbar). Marker `'circle'` wird nicht mehr gezeichnet (keine Punktmarker), `'square'`/`'hollow'` als offener Ring. Zielbeschriftung jetzt rechts, weil links die Y-Werte stehen. X-Beschriftung ebenfalls `text-micro fill-muted`. |
| T09 Woche: Datenfunktion | fertig | `T09:` (git log) | Zusätzlich exportiert: `MACRO_KEYS` (Reihenfolge kcal, P, F, C). |
| T10 Woche: Komponente | fertig | `T10:` (git log) | (1) Schlüssel `Week {n}` ist schon für die Wasserfall-Wochen belegt („Woche {n}“) → Kalenderwoche als `Calendar week {n}` → „KW {n}“. (2) Zielmarke: 55 % Textfarbe erreicht auf der Glut-Füllung in keinem Theme 3 : 1, auch nicht bei 100 % → Deckkraft 75 % (Bahn ≥ 3 : 1 in allen Themes, Sand vorher 2,8) plus 1-px-Kante `outline-surface` (Fläche/Glut ≥ 5 : 1). Siehe Offene Frage F4. (3) Zukunftszeilen: `opacity-55` nur auf den Balken, Text in `text-muted` – ganze Zeile gedimmt fiel im axe-Test unter 4,5 : 1. (4) Zeilen-Label und Modus-Schalter-Label als `sr-only`-Text statt `aria-label` (axe „label-content-name-mismatch“, WCAG 2.5.3); Name für Screenreader unverändert. (5) Datum im Label über Stil `weekday` („Tue, Nov 10“). Titel-Datumsauswahl folgt in T11. Entfernte, unbenutzte Schlüssel: `of {n}`, `This week`, `Eaten`. |
| T11 Woche: Gesten, Bewegung | fertig | `T11:` (git log) | Haptik beim Wischen kommt aus `usePageSwipe` selbst (Tick beim Seitenwechsel). Vorwärts-Sperre: `onPage` tut in der laufenden Woche nichts (die Karte gleitet dann zurück in dieselbe Woche). `RollingNumber` für die Wochensumme; der Tagesschnitt bleibt einfacher Text (steckt in einem übersetzten Satz). Einblend-Hooks (`WeekList`, `useAppear` in `charts.tsx`) haben zusätzlich einen 120-ms-Timer, weil `requestAnimationFrame` in versteckten Webviews nicht läuft und die Balken sonst bei 0 hängen. Titel-Button: „Pick date“ als `sr-only`-Text (axe 2.5.3). Neuer Smoke-Test „week list: swipe …“. |
| T12 Übersicht neu ordnen | fertig | `T12:` (git log) | `MetricTile` hat zusätzlich die optionale Prop `wide` (breite Kacheln im Abschnitt Trends). Der Wert bricht um statt abgeschnitten zu werden („212 kcal/day deficit“ passt nicht in eine halbe Kachel). Schlüssel `Dashboard pages` entfernt. Tests suchen Kacheln jetzt über `/^Titel .*Untertitel/`, weil der Wert zwischen Label und Untertitel steht; der Test „dashboard page remembered“ entfällt mit dem Karussell. |
| T13 Tag im Detail, Energiebilanz | fertig | `T13:` (git log) | Makrozeilen: Balken unter Name/Zahlen statt in einer Spalte dazwischen, damit die Zielmarken aller drei Zeilen bündig stehen. Zielmarke wie in T10 (75 % + Kante, siehe F4). Neue Schlüssel `Intake Ø`, `Expenditure Ø`, `Target Ø`, `Balance Ø`, `Left`, `Over`; `Remaining` entfernt (unbenutzt). Die Rechenzeile „A − B = C“ ist durch die Liste ersetzt; Smoke-Test entsprechend. |
| T14 Tagebuch: Kopf | fertig | `T14:` (git log) | Aktiver Modus-Knopf im Kopf („Verbleibend anzeigen“) war `bg-text text-bg` → `bg-surface-3 outline-2 outline-highlight` (Regel aus T18, Datei gehört zu T14). `DayPill` ohne feste Pixelbreite: `w-11`. Titel bei anderen Tagen bleibt der Kurzstil `weekday` („Tue Nov 10“), die Eyebrow trägt das volle Datum. |
| T15 Tagebuch: Zeitleiste | fertig | `T15:` (git log) | Zeile als 3-Spalten-Raster (Zeit · Punkt · Inhalt); die Leitlinie hängt am Listeneintrag und läuft per `calc(2.75rem + 0.5rem + 0.1875rem)` (Spaltenbreiten, Inline-Style) durch die Punktmitte – vorher `left-[46px]`. Einträge beginnen jetzt in der Inhaltsspalte (vorher `pl-[52px]`). Gefaltete Stunden: Zeit-Text zeigt die Startzeit, das Ende steht rechts („– 16:00 empty“); `aria-label` unverändert. Energie-Summe der Stunde mit Einheit (`kcal`/`kJ`) statt Flammen-Icon. Auswahl-Häkchen `bg-highlight text-on-accent`. In `NextMealCard` nur `text-[16px]` → `text-base`. |
| T16 Plan-Screen | fertig | `T16:` (git log) | Countdown-Text nutzt vorhandene Schlüssel `Check-in in {n} day(s)`, `Check-in is due`, Button `Check in`; alte Versalien-Schlüssel (`{n} DAY(S)`, `until check-in`, `is due`) entfernt. Neue Utility `chip-selected` in `index.css` für gewählte Optionen (Zieltyp, Wochentage): `bg-highlight text-on-accent`, in navy `surface-3` + Highlight-Kontur (Weiß auf Vibrant Rust < 4,5 : 1) – kann T18 wiederverwenden. Kopf mit Datums-Eyebrow. `rounded-md` in `shared.tsx` → `rounded-control`. |
| T17 Detail-Screens | fertig | `T17:` (git log) | Korrektur zu T08 (in `charts.tsx`): nur `'square'` (Halten) wird als offener Ring gezeichnet; `'hollow'` war die normale Aktualisierung bzw. beim Trendgewicht jeder Punkt – beide als Ring hätten die Halte-Tage unkenntlich gemacht. Trendgewicht ohne Marker. Bereichswahl in `ChartControls` jetzt über `Segmented` (gleitender Daumen, gleiche radio-Rollen); Achsen-Knopf `chip-selected`. Drei Makrowerte in `MacrosDetail` als `text-title` (drei `text-display` nebeneinander passen nicht). `WeightRuler`: Maske mit `var(--color-text)` statt `#000` (nur Alpha zählt). Wasserfall-Legende „Towards“ wie in T08 mit `var(--color-bg)` gemischt. |
| T18 Übrige Screens | fertig | `T18:` (git log) | Auswahl `bg-text text-bg` → `chip-selected` (aus T16). Verbleibender `rounded-[…]`-Treffer: Daumen in `Segmented.tsx` (Vorgabe 3.4, siehe T05). Sheets `rounded-t-card`; Numpad-„Fertig“ `bg-accent text-on-accent`; `text-[14/16/17/38px]` → Skala; navy-Regel `.ring-text` entfernt (keine Nutzer mehr). Portions-Chip: Grammzahl im gewählten Chip ohne `opacity-60` (axe-Kontrast). Mini-Makrobalken in `Dashboard.tsx` `rounded-full bg-track`. Onboarding/Import/Backup/Numpad/Barcode nur über Smoke-/a11y-Tests geprüft, nicht manuell. |
| T19 Bezüge im Code | fertig | `T19:` (git log) | Bezeichner, gespeicherte Werte (`file-import`, `imported`, `workbook`), `SCHEMA_VERSION` 4 mit `MIGRATIONS[3]` (+ Tests inkl. Wiederherstellung eines Schema-3-Backups), ID-Präfixe `imp-`, UI-Texte, Kommentare, Skripte, Ignore-Dateien. `api/server.js` legt keine Schema-Version fest. Fünf Wörterbuch-Einträge mit dem Namen waren schon vorher unbenutzt und sind entfernt. Lokale Testdaten in `data_raw/` werden jetzt über `*.xlsx`/`*.csv` gefunden; der gitignorierte `local_seed.json` wurde mit `prepare_seed.py` neu erzeugt (neue ID-Präfixe). Prüfmuster findet nur noch Binärdateien (Icons/Splash/Screenshot-PNGs, Text in Metadaten) – werden in T21/T22 neu erzeugt. |
| T20 Dokumentation | fertig | `T20:` (git log) | README, claude.md (inkl. Abschnitt 4 an die neue UI angepasst), Planung.md, CHANGELOG.md neutral; Docker-Befehle mit `openmacro_frontend_node_modules` und `$PWD`. `privacypolicy.html` enthielt keine Bezüge. `SKILL.md` gelöscht, `NOTICE.md` neu. Hinweis im README ohne Namensnennung (F2/T20 bleibt beim Projektinhaber). |
| T21 Icon, Splash, Widget | fertig | `T21:` (git log) | `icon.svg` und Widget-Farben neu; `pwa-assets-generator` und `make-app-icons.mjs` gelaufen. `make-app-icons.mjs` scheiterte am Leerzeichen im Projektpfad (`%20` in der URL) → `fileURLToPath`. `@capacitor/assets` ist nicht installiert (nicht nachinstalliert): stattdessen neues Skript `scripts/make-android-res.mjs`, das jede vorhandene Launcher-/Splash-PNG unter `android/app/src/main/res` in ihrer bisherigen Größe aus `assets/` neu zeichnet (nur `sharp`). |
| T22 Tests, Screenshots | fertig | `T22:` (git log) | Vier Referenzbilder im Container `playwright:v1.64.1-noble` neu erzeugt (`node_modules` über das vorhandene Docker-Volume, damit die Windows-Installation unberührt bleibt). `npm run size` schlug zuerst fehl (Startbundle 162,8 kB > 160 kB durch Wochenliste/Diagramme) → Übersicht (`Dashboard`) wird wie `More` verzögert geladen und im Leerlauf vorgeladen (die App startet im Tagebuch): 154,0 kB. Danach im Container: Build, `npm run size` und alle 45 Playwright-Tests grün. Zusätzlich neuer Smoke-Test für „Up next“ antippen und Eingabe nach Nährwert. |
| T23 Schlussprüfung | fertig | `T23:` (git log) | Checkliste Abschnitt 8 bearbeitet; was nur der Projektinhaber erledigen kann (Lizenz, Namensrecherche, Vergleich am Gerät, Screenreader, Sync, Veröffentlichungsweg) ist dort vermerkt. |

Status-Werte: `offen`, `in Arbeit`, `fertig`, `blockiert`.

### Offene Fragen

| Nr. | Task | Frage | Entscheidung |
|---|---|---|---|
| F1 | T01 | Sand: Der unveränderliche Blauton `#4a6b82` ist jetzt die Fett-Farbe (wie Blau in allen anderen Themes), Kalorien nutzen das Rost `#9c4424`. Soll das Blau stattdessen bei den Kalorien bleiben? | **entschieden:** Blau = Fett, wie in Tabelle 3.1 |
| F4 | T10 | Zielmarke der Wochenliste: Mit nur Deckkraft (ohne Farbwechsel) ist auf der Kalorienfüllung kein Kontrast ≥ 3 : 1 möglich. Umgesetzt: Textfarbe 75 % + 1-px-Kante in Kartenfarbe. Ist die Kante in Ordnung? | **entschieden:** in Ordnung |
| F2 | T20 | Der Hinweis im README nennt die Original-App nicht beim Namen. Ein namentlicher Hinweis wäre eindeutiger, widerspricht aber „kein Vorkommen in den Dateien". | offen (Projektinhaber) |
| F3 | 6.4 | Lizenzwahl; wurde Code aus openGym (AGPL) übernommen? | offen (Projektinhaber) |
