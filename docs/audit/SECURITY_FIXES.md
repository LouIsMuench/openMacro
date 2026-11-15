# Security-Fixes – Arbeitspakete

Aus dem Audit vom 2026-11-15. Details und Szenarien stehen in `docs/audit/SECURITY_REPORT.md` (nicht im Repo).
Die Pakete teilen keine Dateien und können parallel laufen. Jedes Paket bringt einen Test mit, der ohne den Fix
fehlschlägt.

| Paket | Ziel | Befunde | Status |
|------:|------|---------|--------|
| 1 | Importierter und gepullter Zustand wird strukturell geprüft | 2 | behoben in 67daa35, 1995d8c, 8945258, dcb1223 |
| 2 | Server härten | 15–19 | behoben in ae5b65e |
| 3 | Import und Export härten | 9, 10, 25 | behoben in ec7a0df, 67eb9e2 |
| 4 | Deployment und CI | 1, 6, 13, 14, 20, 22, 23, 24 | behoben in 09973f6, 31761e1 |
| 5 | KI-Einstellungen, Key und Einwilligung | 3, 4, 12, 27–33 | behoben in 5698b1a, 66a039c |
| 6 | Open-Food-Facts-Antworten prüfen | 11, 26 | behoben in 95e0a8a, 8e629cc |
| 7 | Content-Security-Policy | 7, 8, 21 | behoben in 2104b5b |
| 8 | Android-Backup | 5 | behoben in a80642b |

## Paket 1 – Zustand prüfen
- Ziel: Ein Backup oder Server-Stand mit falscher Struktur wird abgelehnt statt gespeichert; die App startet auch
  mit einem beschädigten gespeicherten Stand; ein Zeitstempel aus der Zukunft stoppt den Sync nicht.
- Dateien: `frontend/src/lib/appState.ts`, `lib/migrations.ts`, `store/useStore.ts`, `lib/api.ts` und deren Tests.
- Prüfung: Unit-Tests für abgelehnte Strukturen, für den Start mit beschädigtem Stand und für den begrenzten
  Zeitstempel; volle Prüfung.

## Paket 2 – Server
- Ziel: KI-Routen nur mit Token; Body-Limit auch bei ungültiger Einstellung; Zustandsdatei nur für den Besitzer
  lesbar; Warnung bei kurzem Token; Verzeichnis nach dem Schreiben syncen.
- Dateien: `api/server.js`, `api/server.test.js`.
- Prüfung: `npm test` in `api/` mit neuen Fällen.

## Paket 3 – Import und Export
- Ziel: Nur plausible Kalenderdaten werden importiert; Dateien über der Größengrenze werden vor dem Lesen abgelehnt;
  exportierte Textzellen können keine Formeln sein.
- Dateien: `frontend/src/lib/importer.ts`, `lib/healthImport.ts`, `lib/dates.ts`, `lib/csvExport.ts`,
  `store/health.ts` und deren Tests.
- Prüfung: Unit-Tests; Benchmarks aus CLAUDE.md (Trend, Expenditure) unverändert; volle Prüfung.

## Paket 4 – Deployment und CI
- Ziel: Dev-Stack standardmäßig nur lokal erreichbar; Klartext-Risiko des Web-Ports dokumentiert (lokale Bindung über `WEB_PORT`);
  aktuelles nginx-Image; `/api/` hat Vorrang vor Regex-Locations; Pages-Build bekommt `CSP_CONNECT_EXTRA`;
  Dependabot deckt Docker und Gradle ab; Release-Checkout ohne gespeichertes Token; Fremd-Action auf SHA;
  Gradle-Wrapper wird validiert.
- Dateien: `docker-compose.yml`, `docker-compose.dev.yml`, `web/Dockerfile`, `web/nginx.conf.template`,
  `README.md`, `.github/dependabot.yml`, `.github/workflows/*.yml`.
- Prüfung: `docker compose config` für beide Dateien (falls Docker vorhanden); Durchsicht des Diffs.

## Paket 5 – KI-Einstellungen, Key und Einwilligung
- Ziel: Beim Wechsel des Anbieters oder der Adresse wird der gespeicherte Key entfernt und die Einwilligung neu
  eingeholt; „Alles löschen" entfernt auch Key und Fehlerprotokoll; Hinweis bei unverschlüsselter KI-Adresse;
  Einwilligungstext nennt Open Food Facts und die Spracherkennung des Geräts; keine eigene Adresse an den Anbieter;
  Kandidatenliste ohne Rangfolge; Hinweis beim automatischen Backup auf den gemeinsamen Speicher.
- Dateien: `frontend/src/views/settings/AiSettings.tsx`, `views/Settings.tsx`, `components/ai/ConsentSheet.tsx`,
  `platform/ai/openaiCompatible.ts`, `lib/ai/candidates.ts`, `i18n/de.ts`, `e2e/ai.spec.ts` und zugehörige Tests.
- Prüfung: Unit- und E2E-Tests (`ai.spec.ts`), `i18n.test.ts`; volle Prüfung.

## Paket 6 – Open Food Facts
- Ziel: Nährwerte und Portionsgrößen außerhalb plausibler Grenzen werden verworfen; ein leerer Barcode passt auf
  nichts.
- Dateien: `frontend/src/lib/openFoodFacts.ts`, `lib/openFoodFacts.test.ts`.
- Prüfung: Unit-Tests; volle Prüfung.

## Paket 7 – Content-Security-Policy
- Ziel: Auch der Android-Build hat eine CSP (nur die Verbindungsziele bleiben offen); die Meta-CSP enthält
  `object-src`, `base-uri`, `form-action`; `CSP_CONNECT_EXTRA` wird beim Build geprüft.
- Dateien: `frontend/vite.config.ts`, `frontend/e2e-android/app.spec.ts`, CSP-Test in `frontend/e2e/smoke.spec.ts`.
- Prüfung: Test auf den gebauten `index.html` (Web und nativ); volle Prüfung. Auf einem Gerät testen, bevor ein APK
  verteilt wird.

## Paket 8 – Android-Backup
- Ziel: App-Daten gehen nicht ins Cloud-Backup.
- Dateien: `frontend/android/app/src/main/AndroidManifest.xml`, neu `res/xml/data_extraction_rules.xml`.
- Prüfung: Test auf das Manifest; APK neu bauen und auf einem Gerät prüfen.

## Bewusst nicht umgesetzt
- Weiterleitungen bei Fetch mit Bearer sperren (würde Self-Hosting mit Weiterleitung brechen).
- FileProvider-Pfade einengen (ohne Gerätetest riskant, kein Angriffsweg).
- Signieren in einen eigenen CI-Job auslagern (größerer Umbau des Release-Workflows).
- Basis-Images per Digest pinnen (nach Dependabot für Docker).
- `npm audit`-Meldungen im Build (einziger angebotener Fix ist ein Downgrade).
