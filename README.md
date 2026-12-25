<div align="center">

<img src="docs/screenshots/hero.png" alt="openMacro – adaptive nutrition and TDEE tracker" width="100%">

</div>

# openMacro

**Local-first nutrition, trend-weight and adaptive expenditure tracker — as an installable PWA.**
Open source, no account, no tracking: your data stays in your browser.

<table>
<tr>
<td width="25%"><img src="docs/screenshots/dashboard.png" alt="Overview"></td>
<td width="25%"><img src="docs/screenshots/food-log.png" alt="Journal"></td>
<td width="25%"><img src="docs/screenshots/food-detail.png" alt="Log food"></td>
<td width="25%"><img src="docs/screenshots/expenditure.png" alt="Expenditure"></td>
</tr>
<tr>
<td align="center"><sub><b>Overview</b>: today, targets, last week</sub></td>
<td align="center"><sub><b>Journal</b>: 24 h timeline</sub></td>
<td align="center"><sub><b>Log food</b>: impact on targets</sub></td>
<td align="center"><sub><b>Expenditure</b>: adaptive TDEE</sub></td>
</tr>
</table>

- 📈 **Weight trend** – EWMA trend weight (α = 0.10) with linear interpolation over missing weigh-ins
- 🔥 **Adaptive expenditure** – Expenditure Engine V3 learns your real TDEE from logged calories + trend weight, optionally with *step-informed* daily feedforward
- 🎯 **Coached macros** – Cut / Maintain / Bulk at a chosen rate (% body weight per week), protein per kg trend weight, fat share; weekly check-in updates your targets
- 🕒 **24h timeline** – hourly slots, tap to edit amounts, drag & drop entries between hours (long press), copy / move / paste hours or whole days; deletes and moves can be undone
- 📷 **Barcode scanner** – native Android `BarcodeDetector` with ZXing fallback; looks products up directly on [Open Food Facts](https://world.openfoodfacts.org) and caches them locally
- ⚡ **Quick Add**, catalog search (favorites first, then by usage), food pages with nutrient breakdown and impact on targets, a multi-add plate that survives closing the logger, custom foods and a recipe builder (servings, cooked weight, explode into ingredients)
- 📊 **Overview** – the week as a list of days, trends, day in detail, 30-day energy balance, consistency, nutrients and body metrics
- 📥 **Import from other apps** – Cronometer, MyFitnessPal, Lose It, openGym and compatible spreadsheet exports; parsed client-side, nothing is uploaded
- 💾 **JSON backup / restore**, works fully **offline**, installable on Android/iOS/desktop
- 🫥 **Adherence-neutral** dark UI – going over a target is shown neutrally, never in red

### 🤖 AI assistant: optional, any OpenAI-compatible model, cloud or local

AI in openMacro does the annoying parts of logging. The numbers always come from your catalogue and the app's own math, never from the model.

- **📷 Nutrition label → new food:** a barcode Open Food Facts doesn't know? Photograph the nutrition table (and optionally the front). The model reads the values, the app checks them for plausibility (kJ → kcal, macro sums, outliers) and opens the food editor pre-filled. Questionable fields are marked *"Check this value"*, and the next scan of that barcode finds the product locally.
- **🎙️ Describe or say what you ate:** *"2 eggs, a slice of wholegrain bread, coffee with 50 ml milk"*, typed or spoken. The model only splits the text into items. Matching happens **on the device** against your own catalogue (then Open Food Facts), you pick an option when it's ambiguous, and the result lands on the plate with the totals for the rest of the day.
- **🍽️ "What fits?" / "Rest of the day":** suggestions that fill your remaining macros, built only from up to 40 foods you actually eat. The app plans how many meals are left and recalculates every suggestion. Unknown IDs or absurd amounts are dropped.
- **Privacy by design:** each feature sends only what it needs (a photo, a sentence, or your remaining macros plus candidate foods). It never sends your weight, goals or history.
- **Your choice of provider:** OpenRouter, OpenAI, or **any OpenAI-compatible address, e.g. a local Ollama / LM Studio** (`http://localhost:11434/v1`). Self-hosters can keep the key on their own server and route all devices through it.
- **Off by default:** without a key the AI features are invisible, and a one-time consent explains what is sent where. End-to-end tests make sure the app sends no AI request while the module is off.

### 🎨 Make it yours

- **Four themes** (Dark, Light, Navy, Sand) plus **your own colours** for the accent and each macro, set per theme. Every theme passes automated WCAG contrast tests.
- **Modular overview:** sort, show and hide sections and cards. Pin the macros you care about.
- English and German, with all algorithm parameters adjustable under *Settings → Algorithm*.

> Checked against the reference values from 924 days of my own tracking data: trend weight MAE **0.001 kg** (continuing the exported trend at the import start; 0.0025 kg from a cold start), expenditure MAE **15.3 kcal**.

---

## Use it — no server needed

Open the hosted PWA (GitHub Pages) on your phone:

```
https://louismuench.github.io/openMacro/
```

1. Chrome on Android → menu → **“App installieren”** (or *Add to Home Screen* on iOS Safari).
2. Pick a start: **Start fresh** (Mifflin-St Jeor estimate), **import from another app**, or restore a JSON backup later under **More → Backup**.
3. Everything is stored in your browser's IndexedDB. The only network requests go from your browser to Open Food Facts when you scan or look up a barcode.

> Your data lives on *that* device/browser. Use **More → Backup** regularly, or the optional self-hosted sync below.

### Importing data from other apps

Supported: **Cronometer**, **MyFitnessPal** and **Lose It** (.csv exports), **openGym**, and **compatible spreadsheet exports** (an **.xlsx** with daily weight, calories, steps, trend & expenditure plus a **.csv** food log). In openMacro: **More → Import Data** and drop the files; you see a preview and can merge or replace. Isolated early weigh-ins before a gap of more than 180 days are trimmed automatically, step counts below 1,000 are treated as sensor dropouts, and trend weight and expenditure contained in the export are carried over at the start date.

---

## Android app (APK)

The same app also ships as an Android app (Capacitor): it starts offline from the APK, scans barcodes with Google's ML Kit scanner, uses the system share sheet for backups and handles the hardware back button. App ID: `io.github.louismuench.openmacro` (permanent — updates, data and permissions are tied to it).

**Install:** download the APK from a GitHub release (or build it, below), open it on the phone and allow "Install unknown apps" once for your browser/file manager. **Move your data:** in the browser version export a backup (More → Backup → Export), then choose **Restore a backup** on the app's first screen — or use the same sync server on both.

**Health Connect** (More → Health Connect): the app *reads* steps, weigh-ins and body fat — values you enter yourself are never overwritten. Optionally it *writes* daily nutrition totals (kcal, protein, fat, carbs; last 30 days) so other apps can use them (own small plugin, `android/app/src/main/java/…/HealthNutritionPlugin.kt`). First connect imports a year, then the last 30 days whenever you open the app. In the browser version, the same page imports a CSV (date + steps/weight/body fat). Privacy policy: [`frontend/public/privacypolicy.html`](frontend/public/privacypolicy.html).

**Build without Android Studio** (Docker; the SDK image comes with the Android SDK licenses accepted):

```bash
cd frontend && bash scripts/build-apk.sh        # signed release APK → dist-android/
cd frontend && bash scripts/build-apk.sh debug  # debug APK for testing
```

Signing: the keystore lives **outside** the repository in `~/openmacro-signing/` (`release.jks` + `signing.properties`). Back that folder up — without it the installed app can never be updated. For releases from GitHub, add the secrets `OPENMACRO_KEYSTORE_BASE64` and `OPENMACRO_KEYSTORE_PASSWORD`, then push a tag (`git tag v0.2.0 && git push origin v0.2.0`); [`.github/workflows/android.yml`](.github/workflows/android.yml) builds the APK and attaches it to the release. App icons are generated from `public/icon.svg` with `node scripts/make-app-icons.mjs` and `@capacitor/assets`.

## Self-hosting on a Raspberry Pi (optional sync)

Want the same data on phone and laptop? Run the tiny sync server (plain `node:http`, zero dependencies) plus the PWA on a Pi (arm64) or any Docker host:

```bash
git clone https://github.com/LouIsMuench/openMacro.git openmacro && cd openmacro
echo "SYNC_TOKEN=$(openssl rand -hex 24)" > .env      # required: protects your data
docker compose up -d --build
```

The token is **required**: without `SYNC_TOKEN`, `docker compose up` stops with a hint, and a server started some other way answers `/api/state` with `503 sync_token_missing` (the app shows “The server has no sync token set”). Only for testing on `localhost` can you run the API without a token via `ALLOW_NO_TOKEN=1`.

- `web` → `http://<pi>:8080` serves the PWA and proxies `/api` to the `api` container. This is plain HTTP on all network interfaces: without TLS, the sync token and your data travel in clear text over the network. Safer: `WEB_PORT=127.0.0.1:8080` in `.env` plus a TLS front end such as `tailscale serve` (see [HTTPS via Tailscale](#https-via-tailscale-needed-for-install--camera)).
- State is written atomically to `./data/state.json` (write-temp-then-rename). Back up that file. If it is ever damaged, the next upload moves it aside as `state.json.corrupt-<time>`.
- nginx sends security headers (`web/security-headers.inc.template`): a Content-Security-Policy that only allows this server, Open Food Facts and the two AI providers with a fixed address (OpenRouter, OpenAI), `nosniff`, `no-referrer`, camera and microphone for this site only (the microphone only for the optional AI speech input). Further addresses (a sync server on another origin, an own AI service such as a local Ollama) go into `CSP_CONNECT_EXTRA` in `.env`, space-separated.
- The static web build carries the same policy as a meta tag (`frontend/vite.config.ts`). A static PWA that syncs with a server on another origin (e.g. GitHub Pages + your Pi) needs that server at build time: `CSP_CONNECT_EXTRA="https://pi.tailnet.ts.net" npm run build` (for the Pages workflow: repository variable `CSP_CONNECT_EXTRA`). The Android app has no `connect-src` limit.
- In the app: **Settings → Speicherung & Sync → Self-Hosted Pi Sync**, server URL `/api` (or the full URL), and the token from `.env`. *Verbindung testen* checks reachability and the token.
- Sync merges per record (three-way, against the state of the last sync): changes from several devices to different days, entries, foods or meals are all kept, deletions included; only when the same record changed on both sides does the newer device win. A fresh, empty device adopts the server state. The server only stores: it refuses an upload from a device that has not seen its current state, and that device then merges and tries again (needs a server and an app from the same version on; update both). Sync URL, token and backup settings are device settings and never leave the device.

### Optional: AI via your server

The AI assistant is off by default and works with your own API key. If you host openMacro yourself, the key can stay on the server instead of the phone: set it in `.env`, then pick **More → AI assistant → Route → Via my server** in the app (shown while the app syncs with your server).

| Variable | Meaning |
|---|---|
| `AI_API_KEY` | Key of your AI provider. Empty = the route `/api/ai/v1/chat/completions` answers 503. |
| `AI_BASE_URL` | Any OpenAI-compatible API. Default `https://openrouter.ai/api/v1`. |
| `AI_MODEL` | Empty = the model chosen in the app. Set it to fix one model for everyone using this server. |

The route needs the same sync token as `/api/state`, forwards the request body unchanged (only `model` when `AI_MODEL` is set) and logs no content.

```bash
# OpenRouter
echo "AI_API_KEY=sk-or-v1-…" >> .env
# or a local Ollama on the same machine (its OpenAI-compatible endpoint)
echo "AI_BASE_URL=http://host.docker.internal:11434/v1" >> .env
echo "AI_API_KEY=ollama" >> .env     # Ollama ignores the key, but the route needs one
echo "AI_MODEL=llava" >> .env        # a model that reads images and answers JSON
docker compose up -d
```

Set a spending limit at your provider: every request from every device that syncs with this server is billed to this key.

### HTTPS via Tailscale (needed for install + camera)

Browsers only allow PWA installation, service workers and the camera on HTTPS (or `localhost`). The simplest way on a Pi is [Tailscale](https://tailscale.com):

```bash
sudo tailscale serve --bg 8080
# → https://<pi-name>.<tailnet>.ts.net  (valid certificate, reachable from all your Tailscale devices)
```

Open that URL on your phone, install the app, and use `/api` as the sync URL. Alternatively put any reverse proxy with TLS (Caddy, Traefik, nginx) in front of port 8080.

Using the GitHub Pages PWA with your Pi instead? Enter the full `https://…/api` URL and allow that site in `.env`, e.g. `CORS_ORIGIN=https://you.github.io` (by default the API allows no other origins).

| Variable | Default | Purpose |
|---|---|---|
| `SYNC_TOKEN` | *(required)* | Bearer token required for `/api/state` |
| `CORS_ORIGIN` | *(empty = same origin only)* | Other origins allowed to call the API (comma-separated; `*` = any website) |
| `ALLOW_NO_TOKEN` | *(unset)* | `1` serves `/api/state` without a token — local testing only. The AI route always needs `SYNC_TOKEN` |
| `WEB_PORT` | `8080` | Published port of the web container: plain HTTP for the whole network (token and data in clear text). `127.0.0.1:8080` limits it to this machine; use that with a TLS front end (e.g. `tailscale serve`) |

---

## Deploy your own GitHub Pages copy

1. Fork or push this repo to GitHub.
2. **Settings → Pages → Source: GitHub Actions** (public repositories, or private ones on a paid plan).
3. **Settings → Secrets and variables → Actions → Variables**: add `DEPLOY_PAGES` = `true`. Without it, CI only tests.
4. Push to `main`. [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) runs the tests, builds with the right base path (`/<repo>/`) and deploys. The workflow fails if a private dev seed ever ends up in the artifact.

---

## Development

Everything runs in Docker, so no native tooling is needed on the host:

```bash
docker compose -f docker-compose.dev.yml up            # Vite http :5173, https :5443 (camera), sync API :8787
docker compose -f docker-compose.dev.yml run --rm frontend npm run check   # typecheck + lint (Biome) + unit tests
docker compose -f docker-compose.dev.yml run --rm frontend npm run build
docker compose -f docker-compose.dev.yml run --rm api npm test
```

Without Docker: `cd frontend && npm install && npm run dev` (Node 22).

Open `http://localhost:5173`. All dev ports listen on `127.0.0.1` only. To test on your phone in a trusted network, start with `DEV_BIND=0.0.0.0 docker compose -f docker-compose.dev.yml up` and open `http://<pc-ip>:5173`. That exposes your synced state (the dev API needs no token) and `frontend/public/local_seed.json` to everyone on that network; the sync API port 8787 stays local. The camera / barcode scanner needs a secure context: on a phone use `https://<pc-ip>:5443` (self-signed certificate, accept the warning once).

### Browser tests, screenshots, bundle budget, Lighthouse

- [`frontend/e2e/smoke.spec.ts`](frontend/e2e/smoke.spec.ts) opens the production build in Chromium at phone size and clicks through every screen (new user, 90 days of synthetic history, back button, drawer, undo …); any JavaScript error fails the test ([`e2e/fixtures.ts`](frontend/e2e/fixtures.ts)).
- [`frontend/e2e/visual.spec.ts`](frontend/e2e/visual.spec.ts) compares the core screens with screenshot baselines (fixed date and data). Baselines are made in the same container as CI; after an intended UI change run `npx playwright test visual --update-snapshots` in that container and commit the new images.
- `npm run size` checks the gzip size of the startup bundle and every lazy chunk against a budget ([`scripts/check-bundle.mjs`](frontend/scripts/check-bundle.mjs)).
- CI also runs Lighthouse (report only, [`lighthouserc.json`](frontend/lighthouserc.json)) and uploads the report as an artifact. Dependabot opens weekly update PRs.

```bash
docker run --rm -v "$PWD:/app" -v openmacro_frontend_node_modules:/app/frontend/node_modules -w /app/frontend \
  mcr.microsoft.com/playwright:v1.64.1-noble sh -c "npm run build && npm run size && npm run test:e2e"
```

### Android app tests (emulator or phone)

[`frontend/e2e-android/app.spec.ts`](frontend/e2e-android/app.spec.ts) tests the real app: a debug build with its own package (`io.github.louismuench.openmacro.test`, installs next to the real app and never touches its data) is started on a device, and Playwright drives its WebView through adb. It covers what the browser tests cannot: native plugin calls (Health Connect, reminders, widget, system bars), the Android back button, going to the background and back, and app links. Any JavaScript error or entry in the app's error log fails a test.

- CI: [`.github/workflows/android-e2e.yml`](.github/workflows/android-e2e.yml) runs them on an Android 14 emulator (with Health Connect) on every push to `main`.
- Locally, with a phone (USB debugging) or an emulator in `adb devices`:

```bash
cd frontend && bash scripts/test-apk.sh
```

The device needs a current **Android System WebView** (or Chrome) – version 105 or newer, because Playwright uses `element.checkVisibility()`. Older emulators such as MEmu (Android 9, WebView 104) cannot run the tests even though the app itself works there; update the WebView through the Play Store first. On MEmu, `adb screencap` shows the WebView as a white area – use Playwright's `page.screenshot()` to see the app.

### Local dev seed from your own export

Put your exports in `data_raw/` (gitignored) and run:

```bash
python3 scripts/prepare_seed.py   # needs: pip install openpyxl
```

This writes `frontend/public/local_seed.json` (gitignored). On an empty store, the dev server then offers **Load Local Dev Seed**, and the benchmark tests compare the engines against the reference values contained in the imported export. The production build strips the file, and `.dockerignore` keeps it out of images.

### Project layout

```
frontend/   React 19 + Vite + TypeScript + Tailwind v4 PWA
  src/lib/      pure, framework-free domain logic + Vitest tests
                (weightTrend, expenditure, coachedProgram, cleaning, importer, foodLog, checkIn, api …)
  src/store/    Zustand store persisted to IndexedDB (idb-keyval), boot & sync wiring
  src/views/    Overview (Dashboard.tsx), Journal (FoodLog.tsx), Plan (Strategy.tsx), More, Settings, Onboarding
  src/components/ FoodDrawer, BarcodeScanner, TimeChart, …
api/        optional sync server (node:http, zero deps) + node:test tests
web/        nginx image: serves the PWA, proxies /api
scripts/    prepare_seed.py (local dev seed from your own export)
```

### Algorithms

| | |
|---|---|
| Trend weight | daily grid, linear interpolation, `trend[t] = 0.1·w[t] + 0.9·trend[t−1]` |
| Expenditure V3 | 14-day window, ≥ 6 logged days, `raw = avgCal − ρ·ΔTrend − γ·(avgSteps − baseline)`, β = 0.0579 for the first 35 logged days then 0.0105, ±10.2 kcal/day rate limit, ρ = 5250 |
| Step-informed TDEE | `base + γ·(steps − baseline)` with γ = 0.032 kcal/step, baseline 7815 |
| Coached targets | `kcal = TDEE + rate%·weight·7500/7`, protein g/kg, fat = max(0.7 g/kg, share·kcal/9), rest carbs |

All parameters are adjustable under **Settings → Algorithmus**.

---

## How it was built

openMacro was built **spec-first with AI coding agents**. I write the plans and acceptance criteria, the agent implements them, and every change is checked against unit tests, visual screenshot baselines and the reference values from 924 days of my own tracking data (see *Algorithms* above). Planning documents: [`Planung.md`](Planung.md), [`Revamp_Planung.md`](Revamp_Planung.md), [`docs/`](docs) and [`CLAUDE.md`](CLAUDE.md).

## Privacy

- No analytics, no accounts, no third-party requests except Open Food Facts lookups you trigger.
- `data_raw/`, `data/` and `frontend/public/local_seed.json` are gitignored and dockerignored. **Never commit personal exports.**

## License

[MIT](LICENSE) © 2026 Louis Münch. Third-party components and their licenses are listed in [`NOTICE.md`](NOTICE.md).

openMacro is an independent open-source project. It is not affiliated with, endorsed by or derived from any commercial nutrition app. All product names mentioned are trademarks of their respective owners.

## Credits

- [DM Sans](https://fonts.google.com/specimen/DM+Sans) (SIL Open Font License 1.1), bundled via `@fontsource-variable/dm-sans`.
- Icons for tabs, settings, recipes and quick add: [Google Material Symbols](https://fonts.google.com/icons) (Apache License 2.0), embedded as SVG paths.
- Food data: [Open Food Facts](https://world.openfoodfacts.org) (ODbL).
