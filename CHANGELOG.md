# Changelog

Versions follow `frontend/package.json` (`versionName` of the Android app; the build number is the commit count).
Release: bump the version here and in `package.json`, commit, then `git tag vX.Y.Z && git push origin vX.Y.Z`.

## 0.2.0 – 2026-11-06

- Health Connect (Android app): reads steps, weigh-ins and body fat; never overwrites your own values; CSV import as browser fallback. Android 8.0 or newer.
- Android app (Capacitor): offline start, ML Kit barcode scanner, native share sheet, hardware back button, edge-to-edge, own icon; signed APK via `frontend/scripts/build-apk.sh` or the `v*` tag workflow.
- Data safety: backup reminder, weekly automatic backups (desktop folder / Documents/openMacro in the app), TrackerApp import and backup restore by merge, undo for imports and restores.
- Sync between devices merges per record (three-way); merges and conflicts are reported; warning for http:// sync URLs.
- Faster logging: saved meals (edit foods, suggested by time of day), suggestions for the current hour, "same as yesterday", multi-select (select all / hour), swipe to delete or copy, one-shot clipboard with undo.
- Fluid UI: spring-based sheets and swipes, translucent materials, reduced-motion/transparency support.
- Foundation: schema migrations, Biome lint, screenshot tests, bundle budget, Lighthouse, Dependabot, local error log.

## 0.1.0

- Local-first PWA: weight trend, adaptive expenditure, coached macros, 24h food log, Open Food Facts, recipes, dashboard, optional self-hosted sync.
