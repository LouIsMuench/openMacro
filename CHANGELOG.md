# Changelog

Versions follow `frontend/package.json` (`versionName` of the Android app; the build number is the commit count).
Release: bump the version here and in `package.json`, commit, then `git tag vX.Y.Z && git push origin vX.Y.Z`.

## Unreleased

- Sync: a device that has not seen the other one's latest upload no longer overwrites it; it merges first. Update the server (`api`) and the app together: with an older server the app syncs as before.
- Fixes: saved meals keep their foods after a replacing import; shared foods from someone who also imported a spreadsheet are no longer mixed up with yours; a day note survives swiping to another day, and a note before the first day no longer changes the expenditure; "Fits what is left" never goes over the calories left; editing a food keeps its usual serving; "Undo" right after a sync keeps what the other device changed; a new sync token syncs at once; the micronutrient tile says "no data" when too little is known.
- Android back button: no longer closes the app unexpectedly. Closing several layers at once (e.g. the drawer with a food page open) used to swallow the next back press; quick close-then-open no longer desyncs the history. Back on Dashboard, Strategy or More returns to the Food Log first; local overlays (numpad, nutrient history, prepare mode, expanded plate) close before what is below them.
- In-app numpad for amounts (food page, plate, saved meals, Quick Add, recipes) instead of the system keyboard on touch devices: shows the field, value, unit and the result of × / ÷; the first digit replaces the value. More → Number entry switches back to the system keyboard.
- "Up next": tick off single lines (× or swipe) or the whole block ("All done") for today, with Undo.
- Backup: "Save on this device" (app: Documents/openMacro; browser: direct download) next to "Share…"; the app lists the backups in that folder to restore with one tap. CSV exports are saved locally too.

- Workouts from Health Connect: trainings (e.g. from openGym, which writes them there) arrive automatically, one summary per day; More → Health Connect offers the permission to existing connections.
- Several weigh-ins a day with their time (smart scale, Health Connect, openGym): all are kept, the day value is the first of the day, the average or the last (More → Health Connect); a weight you type always counts.
- Sync: deleted entries, foods and meals carry a deletion mark, so they no longer come back when a device syncs for the first time. App-only features load only in the app (smaller web start bundle).
- Imperial units: body weight in lb and height in feet + inches, chosen in onboarding or under More → Units. Data stays in kg / cm; weights, goals, rates, charts, the goal ruler and protein (g/lb) follow the choice.
- Import from openGym (More → Import Data): weigh-ins and workouts from openGym’s “Export backup (JSON)” file (its real format: `bodyweight`, `workouts` with sets, kg or lb profile), read on the device only; the zip backup is recognized and explained. A preview shows what changes first; weights you entered yourself are always kept, workouts are stored per day (volume, duration, exercises, muscle groups) for later use in expenditure; Undo in the toast restores the data from before. Sheets now have an accessible name, and the goal, program and check-in sheets load on first use (startup bundle back under budget).
- Self-hosted sync is safe by default: the server refuses `/api/state` without a `SYNC_TOKEN` (`docker compose up` stops with a hint; `ALLOW_NO_TOKEN=1` only for local tests), allows no other websites unless `CORS_ORIGIN` is set, and a damaged `state.json` is moved aside instead of blocking every upload. The app explains a server without a token. nginx sends security headers including a Content-Security-Policy.
- Onboarding: example values look like examples ("e.g. 30", muted) and a line says what is still missing before you can start.
- Faster with long histories: trend and expenditure are no longer recalculated when only display settings change, and quick series of changes are saved to the device together (a single change is still saved at once; pending changes are saved when the app goes to the background).
- Reminders follow a change of the app language.
- Fixes: the goal card names the goal once ("3.2 / 6.8 kg → 80 kg", "≈ date"), says "Started today" instead of "Since 0 days" and no longer counts a move away from the goal as progress; Body Metrics shows the selected measurement in its header and has a real time axis (no repeated month labels); energy balance says per day; singular texts ("1 week", "1 day", "backup today").
- Phase 10 (UX concept): dashboard starts with "Left today" and "Up next" (weigh in, the usual meal now, check-in); the food log offers the usual meal at this hour in one tap and folds runs of empty past hours (day menu: show all hours); the food page has − / + (repeat when held), "as last time", "Your day afterwards" bars and a log button that names amount and time; the weight sheet starts at your last weigh-in (− / + 0.1 kg) and shows the trend afterwards.
- Design (fluid interfaces): detail pages slide in from the right and can be swiped back from anywhere outside charts, sliders and scrollers (1:1, flick decides, interruptible); screens are preloaded when the app is idle and a loading screen only appears after 400 ms (and is translated); compact buttons get a 44 px tap area; small text has slightly open tracking; calories eaten / remaining glide to new values instead of jumping.
- No shadows or glows for now: removed the calorie-ring glow, card and tab-bar shadows (Navy), the shadows of the + button, sheets, toast, chart tooltip and dragged entry, and the focus glow (focus keeps its highlight border).
- New macro colours in both dark themes (classic dark and Navy): protein #A7B4BA, fat #AA8BAF, kcal #72A783, carbs #B8704F (a lighter terracotta of the brand brown #6A331C, which was barely visible as bars on dark); small carbs text is lifted for contrast.
- Metric pages from the dashboard: one nutrient (protein, calories, fiber, …) with intake bars, target, reference range, today's top 3 contributors and a daily list; macros as stacked calories; steps; scale weight with every weigh-in to edit or delete; goal progress as a weekly waterfall (scale or trend weight) with target weight, duration and optimistic ETA; weigh-in and food-logging habits with streak, month calendar and a heatmap per year.
- Import: newer spreadsheet exports ("Quick Export" + "Food Log" sheets, also when saved as .csv) are read; several exports can be imported together (the newer one wins per day). Days with food entries but no daily totals get their totals from the entries, so charts and expenditure count them (also repaired on start for earlier imports).
- Goal editor: target weight on a ruler, goal rate with pace label, rate in kg and % body weight per week and month, initial daily budget and projected end date.
- Program update (check-in): the new week as bars, what changes on average, accept or decline (keeps the targets until the next check-in).
- Weight entry from + always starts on today; the date can be changed.
- Day swipe in the food log follows the finger (springs, momentum, interruptible); the week strip too.
- DM Sans font (self-hosted), Google Material Symbols for tabs, settings, recipes and quick add, and brand themes Navy / Sand next to the classic dark and light.
- Navy theme without borders: depth from surface contrast, soft radial gradients and ambient shadows; Vibrant Rust (#E06A3B) for progress, selection and focus with a glow on the calorie ring; macro colours steel blue / amber / sage.
- kJ as energy unit (More → Energy unit); data stays in kcal.
- Food page: common sizes in one tap and the day total including the food. Manual targets in kcal and grams. Optional water tracking. CSV export. Import from Cronometer, MyFitnessPal and Lose It. Android home-screen widget "kcal left".
- Health Connect: optionally writes daily nutrition totals (kcal, protein, fat, carbs) so other apps can use them.
- German / English: follows the browser language, switchable under More → Language; numbers and dates in the chosen language.
- Light theme (follows the system or fixed), app shortcuts on the Android icon, custom programs (more calories on chosen days) and diet breaks.
- Check-in report: the check-in explains why the calorie target changes (expenditure · weight change · goal rate); check-in history under Strategy.
- Goal date: when you reach your goal weight at the planned rate – on the goal card, in Strategy and as a dashed goal line in the weight chart.
- Weekly report: a neutral summary of last week on the dashboard.
- Your own units for any food ("1 slice = 30 g") and nutrition corrections with Reset – both kept when a product is loaded again from Open Food Facts.
- Recipes: preparation steps, batch size (×0.5 / ×2 / any) and a step-by-step Prepare mode that keeps the screen on.
- Open Food Facts search: products sold in Germany first, "Load more".
- More → Foods & Recipes: search your catalog, merge duplicates, delete (with Undo).
- Reminders in the Android app (weigh-in, logging, check-in day); short intro after onboarding; accessibility fixes; faster start (screens load on demand).
- Data version 3 (older backups are upgraded automatically).

## 0.2.0 – 2026-11-06

- Health Connect (Android app): reads steps, weigh-ins and body fat; never overwrites your own values; CSV import as browser fallback. Android 8.0 or newer.
- Android app (Capacitor): offline start, ML Kit barcode scanner, native share sheet, hardware back button, edge-to-edge, own icon; signed APK via `frontend/scripts/build-apk.sh` or the `v*` tag workflow.
- Data safety: backup reminder, weekly automatic backups (desktop folder / Documents/openMacro in the app), spreadsheet import and backup restore by merge, undo for imports and restores.
- Sync between devices merges per record (three-way); merges and conflicts are reported; warning for http:// sync URLs.
- Faster logging: saved meals (edit foods, suggested by time of day), suggestions for the current hour, "same as yesterday", multi-select (select all / hour), swipe to delete or copy, one-shot clipboard with undo.
- Fluid UI: spring-based sheets and swipes, translucent materials, reduced-motion/transparency support.
- Foundation: schema migrations, Biome lint, screenshot tests, bundle budget, Lighthouse, Dependabot, local error log.

## 0.1.0

- Local-first PWA: weight trend, adaptive expenditure, coached macros, 24h food log, Open Food Facts, recipes, dashboard, optional self-hosted sync.
