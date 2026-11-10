# openMacro – Phasenplan

Stand: 5. November 2026. Dieser Plan beschreibt die nächsten Ausbaustufen von openMacro so, dass man sie **Schritt für Schritt** abarbeiten kann. Jeder Schritt ist für sich lauffähig, testbar und (ab Phase 0.1) einzeln committbar.

---

## Leitplanken (gelten für jeden Schritt)

Aus `CLAUDE.md` und den bisherigen Entscheidungen:

- **Local-first:** Die App funktioniert ohne Server. Netzwerk nur für Open Food Facts und (optional) den eigenen Sync-Server.
- **Kein KI-/Foto-Logging, keine Workouts.**
- **Adherence-neutral:** Überschreitungen nie rot, Formulierungen neutral.
- **Reine Domänenlogik:** Berechnungen, Parser und Zusammenführungen gehören als framework-freie Funktionen nach `frontend/src/lib/` – mit Vitest-Tests daneben.
- **Datenschutz:** `data_raw/`, `data/` und `frontend/public/local_seed.json` werden nie committet. Keystores, Signaturschlüssel und Tokens ebenfalls nicht.
- **UI-Sprache:** Englisch und Deutsch (Phase 7.1). Neue Texte immer über `t()` mit deutscher Übersetzung in `src/i18n/de.ts`.

### Definition of Done (für jeden Schritt)

- [ ] Logik in `src/lib/` mit Unit-Tests (Randfälle: leere Daten, Zeitzonen/Zeitumstellung, alte Datenstände).
- [ ] UI umgesetzt, inklusive Zurück-Taste (neue Ebenen in `store/backButton.ts` eintragen) und Undo bei destruktiven Aktionen (`store/undo.ts`).
- [ ] Mindestens ein Browser-Test (`frontend/e2e/smoke.spec.ts`) für den Hauptablauf.
- [ ] `npm run check`, `npm run build` und `npm run test:e2e` grün (siehe README → Development).
- [ ] README bzw. `CLAUDE.md` aktualisiert, wenn sich Verhalten oder Architektur ändern.
- [ ] Commit mit aussagekräftiger Nachricht (ab Phase 0.1).

### Aufwand (grob)

**S** ≈ bis ½ Tag · **M** ≈ 1–2 Tage · **L** ≈ 3+ Tage

---

## Übersicht

| Phase | Inhalt | Aufwand | Voraussetzung |
|---|---|---|---|
| 0 | Fundament: Git, Linting, Schema-Migration, CI | M | – |
| 1 | Schneller loggen: Mahlzeiten, Vorschläge, Mehrfachauswahl | L | 0.3 |
| 2 | Datensicherheit: Backup-Erinnerung, Import-Merge, Sync-Merge | L | 0.3 |
| 3 | Android-App (APK) mit Capacitor | L | 0.1, 2.1 empfohlen |
| 4 | Health Connect: Schritte, Gewicht, Körperfett, Ernährung | L | 3 |
| 5 | Coaching & Insights: Check-in-Bericht, Prognose, Wochenbericht | M–L | 0.3 |
| 6 | Lebensmittel & Rezepte: Einheiten, Korrekturen, Zubereitung | M–L | – |
| 7 | Sprache, Erinnerungen, Barrierefreiheit, Feinschliff | M–L | 3 (für Erinnerungen) |

Phasen 5–7 sind untereinander frei umsortierbar. Phase 4 braucht Phase 3, weil Health Connect nur aus einer nativen Android-App erreichbar ist (siehe Anhang B).

---

## Phase 0 – Fundament

**Ziel:** Saubere Arbeitsgrundlage, damit alle weiteren Phasen nachvollziehbar und abgesichert sind.

### 0.1 Git-Repository und erster Commit · S (lokal ✅, GitHub offen)
- [x] `git init`, `.gitignore` geprüft (Privacy-Guard: `data_raw/`, `data/`, `local_seed.json`, neu `*.jks`, `*.keystore`), `.gitattributes` (LF für Docker/CI).
- [x] Erster Commit.
- [ ] GitHub-Repository anlegen, pushen (Name und öffentlich/privat entscheiden).
- [ ] GitHub Pages aktivieren (Settings → Pages → Source: GitHub Actions); der Workflow `.github/workflows/deploy-pages.yml` testet, baut und veröffentlicht.
- [ ] Branch-Schutz für `main`: Pipeline muss grün sein.

**Abnahme:** Push auf `main` → Pipeline grün → PWA unter `https://<user>.github.io/<repo>/` erreichbar.

### 0.2 Linting und Formatierung · S ✅
- [x] **Biome** statt ESLint: `typescript-eslint` unterstützt das installierte TypeScript 7 noch nicht. Biome bringt Hooks-, A11y- und Korrektheitsregeln mit und braucht die TypeScript-API nicht (`frontend/biome.json`).
- [x] Skript `npm run lint`; Teil von `npm run check` und damit der Pipeline.
- [x] Befunde behoben oder begründet unterdrückt (`biome-ignore` mit Grund). Abgeschaltet: `noNonNullAssertion`, `noArrayIndexKey`, `useButtonType`, `noSvgWithoutTitle` (Icons sind `aria-hidden`), `noAutofocus`, `useSemanticElements`, `useMathMinMax` (bricht Vergleiche von Datums-Strings).
- [ ] Formatter (Biome) bewusst noch aus: einmaliges Umformatieren aller Dateien als eigener Commit, wenn gewünscht.

### 0.3 Schema-Migrationen · M ✅
Mehrere Phasen erweitern das Datenmodell (`meals`, `checkIns`, Datenquellen pro Tag …). Heute akzeptiert `isAppData()` nur exakt `schemaVersion === 1` – ein neues Feld würde alte Backups und Sync-Stände unbrauchbar machen.
- [x] `src/lib/migrations.ts`: `migrateAppData(raw)` mit Schritten `MIGRATIONS[n]` (n → n+1). Neues Feld = `SCHEMA_VERSION` erhöhen + Schritt + Test.
- [x] Anwenden bei: Laden aus IndexedDB (zustand `persist` → `migrate`-Option), Backup-Wiederherstellung, Sync-Pull.
- [x] Tests: Schritte in Reihenfolge, zu neue Version wird abgelehnt (Sync bricht mit „Please update the app“ ab, statt Serverdaten zu überschreiben), fremde Dateien werden abgelehnt.

### 0.4 Pipeline erweitern · M ✅
- [x] Bundle-Budget: `npm run size` (`frontend/scripts/check-bundle.mjs`) – Start-Bundle und jeder Lazy-Chunk ≤ 160 kB gzip, CSS ≤ 15 kB. Stand: Start 124 kB, Importer 123 kB.
- [x] Screenshot-Vergleiche (`frontend/e2e/visual.spec.ts`) für Food Log, Dashboard, Food-Detail und Expenditure mit festem Datum (`page.clock.setFixedTime`). Gemeinsame Test-Helfer in `e2e/fixtures.ts`.
- [x] CI läuft im selben Playwright-Container wie lokal (gleiche Schriften → stabile Screenshots); Tests laufen jetzt auch für Pull Requests, Deploy nur von `main`.
- [x] Lighthouse-CI als Bericht (`frontend/lighthouserc.json`). Stand Startbildschirm: Performance 99, Accessibility 100, Best Practices 100.
- [x] Dependabot (`.github/dependabot.yml`): npm (frontend, api) und GitHub Actions wöchentlich; Tailwind/Vite-Minor/Major und Playwright bewusst ausgenommen.

### 0.5 Lokales Fehlerprotokoll · S ✅
- [x] `window.onerror`/`unhandledrejection` → Ringpuffer (letzte 50, gleiche Fehler zusammengefasst) unter eigenem IndexedDB-Schlüssel, **kein** Versand, nicht in Backups/Sync (`src/lib/errorLog.ts`, `src/store/errorLog.ts`).
- [x] Error Boundary: ein Renderfehler zeigt „Something went wrong · Reload“ statt eines weißen Bildschirms und landet im Protokoll.
- [x] More → Device & Data → Error log: anzeigen, kopieren (für Bug-Reports), löschen. Unit- und Browser-Test.

---

## Phase 1 – Schneller loggen

**Ziel:** Weniger Tipps pro Tag für wiederkehrende Mahlzeiten.

### 1.1 Gespeicherte Mahlzeiten · M ✅
- [x] Datenmodell (Schema v2 mit Migration): `meals: { id, name, items: { foodId, name, qty, unit, unitGrams }[], logCount, lastLogged, favorite? }[]`.
- [x] Lib `src/lib/meals.ts`: `mealFromParts`, `mealFromEntries` (Quick Adds/unbekannte werden gemeldet), `mealToParts` (gelöschte Lebensmittel werden gemeldet), `mealTotals`, `searchMeals`, `defaultMealName`. Tests.
- [x] UI: Teller → „Save as meal“; Tipp auf eine Uhrzeit mit Einträgen → Stundenmenü („Save as meal“ mit Namensvorschlag nach Tageszeit, Copy/Move hour, Delete entries mit Undo); Suche zeigt „Meals“ (Tipp → Mahlzeit-Seite, „+“ → alle Lebensmittel auf den Teller).
- [x] Mahlzeit-Seite: Inhalt, Summen, Rename, Favorite, Delete (Undo), „Add to Plate“ / „Log“. Inhalt ändern: auf den Teller legen, anpassen, neu speichern.
- [x] E2E: Teller und Stunde als Mahlzeit speichern → Mahlzeit loggen bzw. auf den Teller legen.

### 1.2 Vorschläge passend zur Uhrzeit · M ✅
- [x] Lib `src/lib/suggestions.ts`: `suggestFoods(logs, catalog, hour, date, { days: 28, window: 1, limit: 6 })` – jeder Tag zählt einmal pro Lebensmittel, neuere Tage stärker; Menge = zuletzt zu dieser Zeit gegessene Menge; `sameHourYesterday()`. Tests.
- [x] UI: leere Suche zeigt „Same as yesterday at 08:00“ (kopiert die Stunde, mit Undo) und „Suggested for 08:00“ mit der üblichen Menge (Lebensmittel auf dem Teller werden ausgeblendet).
- [x] E2E: Vorschlag mit üblicher Menge auf den Teller, „Same as yesterday“ + Undo.
- [x] Nebenbei behoben: Die Meldung „Plate kept“ hat beim Schließen des Drawers ein gerade angebotenes „Undo“ verdrängt.
- Gespeicherte Mahlzeiten erscheinen direkt darunter (sortiert nach Favorit/Nutzung); eine uhrzeitabhängige Sortierung der Mahlzeiten wäre ein späterer Ausbau.

### 1.3 Mehrfachauswahl in der Timeline · M ✅
- [x] UI-Store: `selection: string[] | null` mit `toggleSelected()`; endet bei Tageswechsel und Tab-Wechsel.
- [x] Start: Tipp auf das runde Symbol eines Eintrags oder Tagesmenü → „Select entries“. Im Auswahlmodus schaltet ein Tipp auf den Eintrag die Auswahl um; Drag & Drop und Bearbeiten-Knopf sind aus.
- [x] Aktionsleiste: Copy / Move (dann „Paste“/„Move here“ an einer Stunde oder per Edit Day an einem anderen Tag), Delete mit Undo, Done.
- [x] Zurück-Taste beendet den Auswahlmodus (Ebene in `backButton.ts`, Test).
- [x] E2E: zwei Einträge auswählen → zu 18:00 kopieren → löschen → Undo → Zurück verlässt den Modus.

### 1.4 Wischgesten auf Einträgen · S ✅
- [x] Nach links wischen → löschen (Undo), nach rechts → kopieren (Zwischenablage, dann „Paste“ an einer Stunde).
- [x] Keine Kollision mit Scrollen und Drag & Drop: Karte mit `touch-action: pan-y`, Richtung erst nach 10 px und nur bei klar seitlicher Bewegung (`src/lib/gestures.ts`, Tests); ein Wisch öffnet den Eintrag nicht; während Drag & Drop oder Auswahlmodus aus.
- [x] E2E mit echten Touch-Events (CDP): links löschen + Undo, rechts kopieren, senkrechtes Wischen scrollt weiter.

---

## Phase 2 – Datensicherheit

**Ziel:** Kein Datenverlust, auch ohne eigenen Server und beim Wechsel PWA → App.

### 2.1 Backup-Erinnerung · S ✅
- [x] Gerätelokale Einstellungen `lastBackupAt` und `backupReminderSnoozedUntil` (nie synchronisiert, nicht im Backup).
- [x] Lib `src/lib/backup.ts`: `backupReminder()` – nie bei Server-Sync oder ohne Daten; direkt nach einem Import; sonst alle 14 Tage; „Later“ = 3 Tage Ruhe. Tests.
- [x] Hinweis-Karte auf dem Dashboard und unter More („Back up now“ / „Later“); Backup-Seite zeigt den letzten Export.
- [x] Export über das Teilen-Menü (Datei direkt nach Drive/Mail/Dateien), sonst Download (`src/store/backup.ts`).
- [x] E2E: Hinweis erscheint, „Later“ blendet aus, Export lädt die Datei und merkt sich die Zeit.

### 2.2 Automatisches Backup · M ✅ (Desktop)
- [x] Desktop-Browser (Chrome/Edge): Ordner unter More → Backup wählen (z. B. von Google Drive/OneDrive synchronisiert); wöchentlich `openmacro-backup-YYYY-MM-DD.json`, die neuesten 8 bleiben, andere Dateien im Ordner bleiben unberührt (`src/lib/autoBackup.ts`, `src/store/autoBackup.ts`, Tests).
- [x] Läuft beim Start und beim Verlassen der App; verliert der Browser nach einem Neustart die Berechtigung, zeigt die Seite „Allow access“.
- [x] Android-PWA/Firefox/Safari: nicht möglich → Hinweis + Erinnerung aus 2.1.
- [ ] Native App (nach Phase 3): `@capacitor/filesystem` → Documents/openMacro.

### 2.3 TrackerApp-Import ergänzen statt ersetzen · M ✅
- [x] Lib `src/lib/importMerge.ts`: `mergeDataset()` – Tage feldweise (Export gewinnt, wo er Werte hat; eigene Werte füllen Lücken; Vollständig/Unvollständig-Markierungen bleiben); Einträge nur an Tagen ersetzt, für die der Export Einträge hat; Katalog per Barcode/Name zusammengeführt (eigene IDs, Favoriten, Einheiten bleiben); kollidierende `mf-…`-IDs werden umbenannt; reicht der Export weiter zurück, startet das Modell am ersten Exporttag. Tests.
- [x] Vorschau vor dem Import: Tage, Einträge, neue Lebensmittel, Überschneidungen, ersetzte/bleibende Einträge → „Merge (recommended)“ oder „Replace everything“ (mit Rückfrage). Leere App importiert direkt.
- [x] E2E: CSV mit einem Tag importieren → Vorschau → Merge → andere Tage unverändert.

### 2.4 Sync zwischen Geräten zusammenführen · L ✅
- [x] Dreiwege-Merge statt Zeitstempeln/Tombstones pro Datensatz (keine Migration nötig): jedes Gerät speichert den Stand des letzten erfolgreichen Syncs (`openmacro_sync_base`, gerätelokal). Pro Tag, Eintrag, Lebensmittel, Mahlzeit und Einstellung gewinnt die Seite, die seitdem geändert hat; nur bei Änderungen auf beiden Seiten am selben Datensatz gewinnt der neuere Stand. Löschungen werden als „geändert zu nicht vorhanden“ erkannt.
- [x] Lib `src/lib/syncMerge.ts` (`mergeStates`) mit Tests: parallele Änderungen, Löschungen, Konflikt, Einstellungen (gerätelokale bleiben lokal), erster Sync ohne Basis (alles von beiden Seiten bleibt), keine Änderung.
- [x] Ablauf (`src/lib/api.ts`): Pull → nur Server geändert = übernehmen; nur lokal = pushen; beide = mergen → pushen. Push mit 409 → mergen → erneut pushen (bis 3×). Server unverändert.
- [x] Integrationstest gegen den echten Sync-Server: zwei Geräte ändern offline parallel → beide Änderungen auf beiden Geräten.
- Hinweis: Beim allerersten Sync nach diesem Update gibt es noch keine Basis – dann wird vereinigt (nichts geht verloren, aber auf einem Gerät gelöschte Einträge können einmalig zurückkommen).

---

## Phase 3 – Android-App (APK) mit Capacitor ✅ (gebaut, noch nicht auf dem Gerät getestet)

**Ziel:** Installierbare APK, die offline startet und native Funktionen nutzen kann (Voraussetzung für Health Connect). Die PWA bleibt parallel bestehen.

- [x] 3.1 Capacitor 8, `appId` **io.github.louismuench.openmacro** (dauerhaft), `npm run build:native` (relative Pfade, ohne Service Worker), Ordner `frontend/android/` versioniert.
- [x] 3.2 Plattform-Schicht `src/platform/`: Teilen (Text, Backup-Datei über das native Teilen-Menü), Hardware-Zurück (durchläuft die App-Ebenen, sonst App in den Hintergrund), ML-Kit-Scanner; Plugins werden nur in der App geladen.
- [x] 3.3 Edge-to-Edge über Capacitor SystemBars (Safe-Area per `env()`), Tastatur `resize: body`, App-Icons und Splash aus `public/icon.svg` (`scripts/make-app-icons.mjs` + `@capacitor/assets`).
- [x] 3.4 Barcode nativ: Google Code Scanner (ML Kit) – eigene Kameraansicht, offline, **keine Kamera-Berechtigung nötig**; manuelle Eingabe bleibt.
- [x] 3.5 Build ohne Android Studio: `frontend/scripts/build-apk.sh` (Web-Build im Dev-Container, Gradle im Container `ghcr.io/cirruslabs/android-sdk:36`; Android-SDK-Lizenz akzeptiert). Ergebnis in `dist-android/` (nicht versioniert).
- [x] 3.6 Signieren: Keystore + `signing.properties` außerhalb des Repos in `C:\Users\Louis\openmacro-signing\` (**sichern!**). versionCode = Anzahl Commits. Workflow `.github/workflows/android.yml` baut bei Tag `v*` und hängt die APK an das Release (Secrets `OPENMACRO_KEYSTORE_BASE64`, `OPENMACRO_KEYSTORE_PASSWORD` nötig).
- [x] 3.7 Datenübernahme: Erststart-Bildschirm „Restore a backup“ (auch in der PWA), alternativ derselbe Sync-Server.
- [ ] 3.8 Auf dem Handy testen: Installation, Start offline, Loggen, Scanner, Zurück-Taste, Backup teilen, Sync. Danach Feinschliff.
- [ ] 3.9 Optional später: Google Play (AAB, Play App Signing mit dem bestehenden Schlüssel, Datenschutzerklärung).
- [x] Nachtrag zu 2.2: automatisches Backup in der App (Documents) mit `@capacitor/filesystem` (siehe 3.5 A7).

---

## Phase 3.5 – Nachbesserungen (aus Phase 0–3)

Beim Umsetzen aufgefallen. **A** = jetzt, **B** = später/wenn Bedarf.

### Daten & Sync
- [x] A1 Undo nach „Replace everything“ (Import) und „Restore backup“ (über `checkpoint`).
- [x] A2 Backup wiederherstellen wahlweise per Merge (Dreiwege-Merge ohne Basis) statt nur Ersetzen.
- [x] A3 Erster Sync ohne gemerkten Stand: Hinweis in den Sync-Einstellungen (einmalige Vereinigung, gelöschte Einträge können zurückkommen).
- [x] A4 Sync-Konflikte anzeigen („2 changes from another device replaced yours“).
- [x] A5 Warnung bei `http://`-Sync-URL (außer localhost): Token und Daten nur über HTTPS.
- [x] B1 Gemerkter Sync-Stand ist eine volle Kopie der Daten (doppelter Speicher) – bei Bedarf komprimieren.

### Android-App
- [x] A6 APK verkleinern: R8-Shrinking + Ressourcen-Kürzung (Gerätetest offen).
- [x] A7 Automatisches Backup in der App (Documents/openMacro, wöchentlich; Gerätetest offen) – Nachtrag zu 2.2.
- [x] A8 Versionsnummer aus `package.json` + Release-Ablauf (Version hochzählen, Tag, Changelog); GitHub-Secrets für den Android-Workflow hinterlegen (Nutzer).
- [ ] B2 Build-Skript ohne laufenden Dev-Container (eigenes Build-Image).
- [ ] B3 Automatische App-Tests (Android-Emulator in CI oder Maestro).
- [x] B4 Gradle-Deprecations vor Gradle 9 aufräumen (eigene Datei; Rest stammt aus von Capacitor erzeugten Dateien).
- [x] B5 App-Shortcuts am Icon („Log weight“, „Scan barcode“, „Search food“, „Quick add“). Widget „kcal übrig“ offen.

### Bedienung
- [x] A9 Zwischenablage endet nach dem ersten Einfügen (statt „Paste“ an allen Stunden bis „Cancel“).
- [x] A10 Mahlzeiten direkt bearbeiten (Mengen ändern, Zutaten entfernen) auf der Mahlzeit-Seite.
- [x] A11 Mahlzeiten nach Tageszeit vorschlagen (Uhrzeit der letzten Verwendung merken).
- [x] A12 „Ganze Stunde / ganzen Tag auswählen“ für die Mehrfachauswahl.
- [x] A13 Vorgeschlagene Lebensmittel in der Liste darunter nicht doppelt zeigen.
- [x] B6 Gesten erklären (langes Drücken, Wischen, rundes Symbol) – gehört zu 7.5.
- [x] B7 Sheets: Ausfahr-Animation auch bei der Zurück-Taste; Ziehen aus dem Inhalt, wenn er oben steht.
- [ ] B8 Toast verdeckt oben kurz die Tagesleiste – Position prüfen (Gerätetest).
- [x] B9 Helles Design nach Systemeinstellung (Farb-Tokens sind vorbereitet).

### Pipeline & Code
- [x] B10 GitHub Actions auf Node-24-Versionen (Dependabot schlägt vor); Ubuntu-26-Umstellung beobachten.
- [ ] B11 Lighthouse auch für Food Log/Dashboard mit Testdaten.
- [x] B12 Biome-Formatter einschalten (einmaliger Umformatier-Commit).

---

## Phase 4 – Health Connect ✅ (umgesetzt inkl. 4.5, Gerätetest offen)

**Ziel:** Schritte, Gewicht und Körperfett automatisch aus Health Connect übernehmen. Hintergrund: Anhang B.

- [x] 4.1 Plugin-Wahl: `@capgo/capacitor-health` 8.11.14 (Capacitor 8, MPL-2.0, aktiv gepflegt): liest Schritte als Tagessumme (Health Connect entfernt Doppelzählung Uhr/Handy), Gewicht, Körperfett; Verlauf über 30 Tage per `READ_HEALTH_DATA_HISTORY`. **Gerätetest steht noch aus.**
- [x] 4.2 Manifest: nur `READ_STEPS`, `READ_WEIGHT`, `READ_BODY_FAT`, `READ_HEALTH_DATA_HISTORY`; die übrigen 44 Berechtigungen des Plugins werden per `tools:node="remove"` entfernt. minSdk 26 (Android 8.0). Datenschutzerklärung `public/privacypolicy.html` (Health Connect zeigt sie im Berechtigungsdialog).
- [x] 4.3 Lib `src/lib/healthImport.ts`: Schritte < 1.000 → nicht übernommen; Gewicht = erste Messung des lokalen Tages; Körperfett nur mit Wiegung; **eigene Werte werden nie überschrieben** (`days[date].sources`, ein manueller Eintrag entfernt die Markierung); idempotent; erweitert das Startdatum bei älterer Historie. Tests.
- [x] 4.4 Ablauf (`src/store/health.ts`): beim Verbinden ein Jahr, danach beim Start und bei jeder Rückkehr in die App die letzten 30 Tage; Meldung nur, wenn etwas neu ist; „Import now“, „Disconnect“, Berechtigungen in Health Connect verwalten. Datenmanager zeigt „imported“.
- [x] 4.5 Ernährung zurückschreiben: eigenes Kotlin-Plugin `HealthNutritionPlugin.kt` (Health Connect Client 1.1.0) schreibt pro Tag einen NutritionRecord (kcal, Protein, Fett, KH) mit fester clientRecordId → Update statt Duplikat; geleerte Tage werden gelöscht. `lib/healthWrite.ts` plant, was neu/geändert/zu löschen ist (letzte 30 Tage, Tests). Standardmäßig aus; More → Health Connect → „Write nutrition“. Nur `WRITE_NUTRITION` zusätzlich. **Gerätetest offen.**
- [x] 4.6 Einstellungsseite More → Health Connect (Status, Verbinden, Import, Trennen; Hinweis, wenn Health Connect fehlt).
- [x] 4.7 Ausweichweg für Browser: CSV-Import (Datum + Schritte/Gewicht/Körperfett, `,`/`;`, lockere Spaltennamen) mit derselben Zusammenführung. E2E-Test.

---

## Phase 5 – Coaching & Insights ✅

### 5.1 Check-in-Bericht und Verlauf · M
- [x] Datenmodell (Migration v2 → v3): `checkIns: { date, before, after, basis: { tdee, trendWeight }, goalRate }[]`.
- [x] Lib: `explainCheckIn(prev, next)` → Anteile: Verbrauchsänderung, Gewichtsentwicklung, Zieländerung. Tests.
- [x] UI: Nach dem Check-in ein Bericht („Targets −45 kcal: expenditure −30, goal rate −15“); Verlauf in Strategy.

### 5.2 Prognose zum Zielgewicht · S
- [x] Lib: `projectGoalDate(trendWeight, ratePctPerWeek, goalWeight)`. Tests (Ziel bereits erreicht, Rate 0, falsche Richtung).
- [x] Gestrichelte Linie im Gewichtsdiagramm, Datum auf der Ziel-Karte („Goal ≈ Feb 14, 2027“).

### 5.3 Wochenbericht · S
- [x] Lib: `weeklyReport(grid, targets, week)` → Ø kcal/Protein, geloggte Tage, Wiegungen, Trendänderung.
- [x] Karte bzw. Sheet jeden Montag; neutral formuliert.

> Umsetzung 5.1–5.3: `src/lib/coaching.ts` (Tests). Check-in-Sheet zeigt vorab, warum sich das Ziel ändert (Verbrauch · Gewichtsänderung · Zielrate, die Teile ergeben die Summe); Verlauf unter Strategy → Check-In History (je Tag ein Eintrag, Sync führt nach Datum zusammen). Zieldatum auf der Ziel-Karte, in Strategy und im Gewichtsdiagramm (gestrichelte Ziellinie; mit „Expand axis“ immer sichtbar, „Goal Date“-Kachel). Wochenbericht „Last week“ oben im Dashboard bis „Done“.

### 5.4 Eigene Programme (Erweiterung der Spezifikation) · M
> Abweichung von „Pure Coached Mode: gleiche Ziele an allen 7 Tagen“. Erst nach Entscheidung umsetzen und `CLAUDE.md` anpassen.
- [x] Lib: `distributeWeekly(targets, offsets[7])` + `highDayOffsets` – Wochensumme bleibt gleich (Test). (Freigegeben 6.11.2026, `CLAUDE.md` angepasst.)
- [x] UI: Verteilung pro Wochentag (z. B. Wochenende +300 kcal), Makros pro Tag – Strategy → Edit Program; Tagebuch, Dashboard und Lebensmittelseite nutzen das Ziel des jeweiligen Tages.
- [x] Zieltyp „Diet break“ (befristete Erhaltungsphase, 1–4 Wochen; danach automatisch wieder das alte Tempo).

---

## Phase 6 – Lebensmittel & Rezepte ✅

### 6.1 Eigene Einheiten für jedes Lebensmittel · S
- [x] Auf der Lebensmittelseite „Add unit“ (z. B. „1 slice = 30 g“), auch für Open-Food-Facts-Produkte.
- [x] Tests: Einheiten bleiben beim erneuten Laden des Produkts aus Open Food Facts erhalten.

### 6.2 Nährwerte lokal korrigieren · M
- [x] Korrektur-Schicht über Open-Food-Facts-Daten („Edit nutrition“), Original bleibt für „Reset“ erhalten.
- [x] Anzeige „edited“ auf der Lebensmittelseite.

### 6.3 Rezepte: Zubereitung und Skalieren · M
- [x] Zubereitungsschritte im Rezept-Builder.
- [x] „Prepare“-Modus: Schritt für Schritt, Bildschirm bleibt an (Wake Lock API).
- [x] Rezept skalieren (×0,5 / ×2 / beliebig) – Lib-Funktion mit Tests.

### 6.4 Bessere Open-Food-Facts-Suche · S
- [x] Clientseitig sortieren: Produkte mit deutschem Namen bzw. `countries_tags` Deutschland zuerst (die Parameter `cc`/`lc` führten zu 503-Fehlern).
- [x] Mehr Ergebnisse nachladen („Load more“).

### 6.5 Lebensmittelverwaltung · S
- [x] Liste aller eigenen Lebensmittel/Rezepte/Mahlzeiten unter More: suchen, Duplikate zusammenführen, löschen (Undo).

> Umsetzung: `src/lib/foodEdits.ts` (Tests). Eigene Einheiten (`userPortions`) und Korrekturen (`originalNutrition` = Original für „Reset“) bleiben erhalten, wenn ein Produkt neu aus Open Food Facts geladen wird (`saveFood(food, { refresh: true })` bei Scan/Online-Suche). Lebensmittelseite: „Add Unit“, „Edit Nutrition“ (außer bei eigenen Lebensmitteln/Rezepten, die einen vollen Editor haben), Hinweis „Nutrition edited by you · Reset“. Rezepte: Schritte im Builder, Menge ×0,5/×1/×2/×3/beliebig, „Prepare“ mit Wake Lock. Open Food Facts: Rang deutscher Name + `countries_tags` Deutschland, „Load more“ (Seiten). More → Foods & Recipes: Suche, Duplikate (gleicher Name + Marke) zusammenführen – Einträge, Mahlzeiten und Rezeptzutaten zeigen danach auf das behaltene Lebensmittel –, löschen; alles mit Undo.

---

## Phase 7 – Sprache, Erinnerungen, Feinschliff ✅

### 7.1 Sprachumschalter Deutsch/Englisch · M
> **Fertig (6.11.2026):** Alle Ansichten, Sheets und Meldungen nutzen `t()`; `I18N_READY = true`. Die App folgt der Browsersprache, umschaltbar unter More → Language und auf dem Startbildschirm. Zahlen, Datum und Eingaben folgen der Sprache. Tests: jeder `t('…')`-Aufruf hat eine Übersetzung, alle Nährstoffnamen sind übersetzt, ein Browser-Test läuft auf Deutsch.

- [x] `src/i18n` mit typisierten Schlüsseln (englischer Text als Schlüssel, `de.ts`), `t()`-Funktion, Sprache als gerätelokale Einstellung (Standard: Browsersprache).
- [x] Zahlen-/Datumsformat folgt der Sprache (`lib/format.ts` bekommt das Locale als Parameter).
- [x] Test: jeder `t('…')`-Aufruf im Code hat eine Übersetzung, Platzhalter gleich.
- [x] Ansichten schrittweise umstellen (eine Ansicht pro Commit).

### 7.2 Erinnerungen · S (nativ)
- [x] Native App: `@capacitor/local-notifications` – Wiegen (morgens), Loggen (abends), Check-in-Tag.
- [x] PWA: zuverlässige Erinnerungen sind ohne Push-Server nicht möglich → nur in der App anbieten.

### 7.3 Barrierefreiheit · S
- [x] `@axe-core/playwright` in den Browser-Tests für alle Hauptansichten.
- [x] Fokus in Sheets, Beschriftungen, Kontraste, Bedienung ohne Drag & Drop (Alternative über das Eintragsmenü existiert).

### 7.4 Performance · S
- [x] Bundle-Analyse; selten genutzte Ansichten (Importer, Details) lazy laden.
- [x] Lange Listen bei Bedarf virtualisieren (seitenweise „Show more“ reicht; keine Virtualisierung nötig).

### 7.5 Einführung nach dem Onboarding · S
- [x] Drei kurze Karten: Trendgewicht, Verbrauch, wöchentlicher Check-in.

---

## Phase 9 – Aus der Repo-Analyse (OpenNutriTracker, Fud AI, MacroTrackr, MacroMate) ✅

- [x] Lebensmittelseite: Schnellmengen (50–250 g/ml, ½–3 Portionen) und „Tag gesamt damit“.
- [x] Manuelle Ziele in kcal und Gramm (Strategy → Edit Program → Manual; KH füllen den Rest, Check-in ändert sie nicht).
- [x] Wasser, optional (More → Wasser erfassen; Tagesziel; +250/−250 im Tagebuch).
- [x] CSV-Export (Tageswerte inkl. Trendgewicht/Verbrauch, alle Einträge).
- [x] Import aus Cronometer, MyFitnessPal und Lose It (`lib/trackerImport.ts`, nutzt Vorschau/Zusammenführen des TrackerApp-Imports).
- [x] Android-Widget „kcal übrig“ (Startbildschirm, Tippen öffnet die Suche). **Gerätetest offen.**
- [x] kJ als Energieeinheit (More → Energieeinheit): Daten bleiben kcal; Anzeige, Diagramme, Texte (`{unit}`), Eingaben (Schnell-Eintrag, Lebensmittel, Korrekturen, Tagessummen, manuelle Ziele) und Widget rechnen um. Browser-Test prüft alle Hauptansichten auf übrig gebliebenes „kcal“. CSV und Teilen-Text bleiben bewusst kcal.
- [ ] Deutsche Grundlebensmittel (BLS 4.0, CC BY 4.0) offline: zurückgestellt (Entscheidung 6.11.2026).
- [ ] F-Droid: nur mit freiem Scanner (ohne ML Kit) möglich.

---

## Phase 9.5 – Design, Detailseiten, Feinschliff ✅ (6.11.2026)

- [x] Tages-Swipe im Food Log folgt dem Finger (Feder, Schwung, unterbrechbar), Wochenleiste ebenso.
- [x] Import der neuen TrackerApp-Exporte („Quick Export“ + „Food Log“, auch als .csv getarnte xlsx), mehrere Exporte zusammen; fehlende Tagessummen aus Einträgen.
- [x] Ziel bearbeiten (Lineal, Tempo, kg/% pro Woche und Monat, Budget, Enddatum), Programm-Update (Balken, „Was ändert sich?“, Ablehnen/Übernehmen).
- [x] Detailseiten: Nährstoff, Makros, Schritte, Waagengewicht, Zielfortschritt (Wasserfall), Gewohnheiten (Kalender, Jahres-Heatmap).
- [x] DM Sans, Material Symbols, Themes Navy/Sand, neue Makrofarben der Dark-Themes, keine Schatten/Glow.
- [x] Apple-Design: Detailseiten schieben herein und lassen sich zurückwischen, Vorladen, 44-px-Tippflächen, Laufweite kleiner Schrift, gleitende Zahlen.

---

## Phase 10 – UX-Konzept aus dem Design-Review (Canvas „openMacro UI/UX Review“) ✅ (Web, APK auf Ansage)

**Ziel:** Weniger Suchen, weniger Tippen. Jeder der vier Screens beantwortet sofort „Was ist jetzt zu tun?“ und zeigt die Folge einer Eingabe, *bevor* man speichert.

**Leitplanken (gelten für alle Schritte):**
- Rechenlogik als reine Funktionen in `frontend/src/lib/` mit Vitest-Tests (Regel aus CLAUDE.md).
- Neutral bei Überschreitung (nie rot, „über“ statt Warnung), keine Schatten/Glow, Navy/Sand/Dunkel/Hell gleichermaßen.
- Alle Texte englischer Schlüssel + Deutsch (`i18n/de.ts`); `i18n.test` muss grün bleiben.
- Bewegung mit den vorhandenen Bausteinen (`SpringValue`, `RollingNumber`), „Bewegung reduzieren“ respektiert; Tippflächen ≥ 44 px (`hit-44`).
- Jeder Schritt ein eigener Commit + Push (Web). **APK nur auf ausdrückliche Ansage.**
- Prüfung pro Schritt: `npm run check`, komplette E2E-Suite, betroffene Screenshot-Referenzen aktualisieren.

### 10.0 Grundlagen (reine Logik) · S ✅

Damit die vier Screens dieselben Antworten geben, zuerst die gemeinsamen Funktionen:

| Funktion | Datei | Zweck |
|---|---|---|
| `usualMealAt(logs, catalog, date, hour)` | `lib/suggestions.ts` | „Das isst du üblicherweise jetzt“: bevorzugt die Einträge von gestern zur selben Stunde (wenn die Stunde in ≥ 2 der letzten 7 Tage ähnlich belegt war), sonst die Top-Vorschläge aus `suggestFoods` mit üblicher Menge. Ergebnis: Titel, Einträge, Summe kcal/P/F/C, „n× in 7 Tagen“. Nichts, wenn die Stunde heute schon Einträge hat. |
| `dayAfter(eaten, add, targets)` | `lib/progress.ts` | Tag *mit* diesem Lebensmittel: je Makro bisher / neu / Ziel / Anteil, neutral über 100 %. |
| `collapseEmptyHours(hours, byHour, { now?, minRun })` | `lib/timeline.ts` (neu) | Läufe von ≥ 3 leeren Stunden zu einer Zeile zusammenfassen (heute nur vor der aktuellen Stunde, vergangene Tage ganz). |
| `previewTrend(data, date, kg)` | `lib/preview.ts` (wegen Import-Reihenfolge nicht in `weightTrend.ts`) | Trendgewicht an `date`, *wenn* dieses Gewicht gespeichert würde (Grid mit geändertem Tag, gleiche EWMA). |
| `nextActions(state, now)` | `lib/nextActions.ts` (neu) | Priorisierte Liste für „Als Nächstes“ (max. 3), Regeln siehe 10.1. |

Tests: je Funktion Normalfall, Randfälle (keine Daten, Mitternacht, Stunde schon belegt, Überschreitung, leere Woche).

### 10.1 Dashboard: „Heute“ zuerst · M ✅

Oben auf dem Dashboard, vor Wochenbericht und Karussell:

- **Heute-Karte** (`components/TodayCard.tsx`): große Zahl „Noch übrig 1.403 kcal“ (`RollingNumber`, kJ-fähig), Fortschrittsbalken gegessen/Ziel, darunter Protein/Fett/KH „x g offen“ bzw. neutral „x g über“ mit dünnen Balken. Tippen → Food Log heute.
- **„Als Nächstes“** (`components/NextActions.tsx`, aus `nextActions`), höchstens 3 Zeilen, nur wenn etwas ansteht, Reihenfolge:
  1. *Nicht gewogen*: heute kein Gewicht und in den letzten 14 Tagen mindestens 1× gewogen → „Heute noch nicht gewogen · zuletzt 86,5 kg · gestern“, Knopf **Eintragen** (öffnet das Gewicht-Sheet auf heute).
  2. *Übliche Mahlzeit*: `usualMealAt` für die aktuelle oder nächste Stunde (bis +2 h) → „Abendessen wie üblich · 18:00 · Hähnchen & Reis · 640 kcal“, **+** trägt direkt ein (Toast mit Rückgängig).
  3. *Check-in*: fällig → „Check-in fällig“ mit Knopf (öffnet das Programm-Update); sonst „Check-in in 2 Tagen · 5 von 7 Tagen erfasst“ (aus `daysUntilCheckIn` und den erfassten Tagen der Woche).
- Wochenbericht, Karussell, Insights bleiben darunter in der heutigen Reihenfolge; Überschrift „DASHBOARD“ bleibt (Tab-Name = Seitenname).
- **Fertig, wenn:** Heute-Karte und Liste stimmen mit Food Log und Strategy überein; jede Aktion ein Tipp; E2E: Gewicht eintragen aus der Liste, übliche Mahlzeit eintragen + Rückgängig, Check-in-Zeile.

### 10.2 Food Log: nächste Mahlzeit in einem Tipp · M–L ✅

- **Karte „Jetzt 18:00 · üblich um diese Zeit“** oben in der Liste (nur heute, nur wenn die aktuelle Stunde leer ist, mit „×“ für heute ausblendbar): Titel und Summe aus `usualMealAt`, Knopf **Eintragen** (alle Einträge zur aktuellen Stunde, Toast mit Rückgängig), darunter bis zu 2 Chips mit Alternativen (einzelnes Lebensmittel mit üblicher Menge oder „Wie gestern 18:00“) – ein Tipp trägt ein.
- **Leere Stunden zusammenfassen** (`collapseEmptyHours`): z. B. eine Zeile „13:00 – 17:00 · leer“; Tippen klappt den Lauf auf, „+“ daneben öffnet die Suche zur ersten Stunde. *Umgesetzt anders als geplant:* Statt beim Ziehen alles aufzuklappen (Layout würde unter dem Finger springen), gilt ein zusammengefasster Lauf beim Ziehen und Einfügen als seine erste Stunde. Im Tagesmenü „Alle Stunden zeigen“ / „Leere Stunden zusammenfassen“ (gerätelokal `showAllHours`).
- Wochenleiste: siehe Entscheidung E10 (Ring behalten oder Balken unter dem Tag wie im Entwurf).
- **Fertig, wenn:** Ziehen in eine vorher zusammengefasste Stunde funktioniert; Screenreader liest „13:00 bis 17:00, leer, aufklappen“; bestehende E2E (Stunden-+, Drag & Drop, Einfügen) laufen, ggf. mit „Alle Stunden zeigen“ angepasst.

### 10.3 Menge: Wirkung auf den Tag sofort · M ✅

In der Lebensmittelseite (`components/drawer/FoodDetail.tsx`), unterer fester Bereich:

- **Große Menge mit − / +** (44 px): Schritt je Einheit (g/ml 10, Stück/Portion 0,5), Gedrückthalten wiederholt und beschleunigt; Feld bleibt tippbar inkl. × ÷.
- **Chips in einer Reihe:** Einheiten (g, Becher 500 g …), Schnellmengen und **„wie zuletzt“** (zuletzt geloggte Menge dieses Lebensmittels).
- **„Dein Tag danach“** (aus `dayAfter`) direkt über dem Mengenfeld, aktualisiert beim Tippen: Kalorien und Protein als Balken (bisher + dieses Lebensmittel heller), „782 / 2.017 +168“; Fett/KH in einer kompakten Zeile. Ersetzt die vier „Impact on Targets“-Ringe weiter oben (keine doppelte Anzeige) – siehe E12.
- **Knopf nennt die Folge:** „250 g um 18:00 eintragen“ (Menge, Einheit, Stunde); „Zum Teller“ bleibt daneben.
- **Fertig, wenn:** − / + und Chips ändern Menge und „Tag danach“ sofort; kJ richtig; E2E für Stepper, „wie zuletzt“ und Knopftext; bestehender ÷-Test bleibt grün.

### 10.4 Gewicht: Vorwert und Stepper · S ✅

Im Gewicht-Sheet (`components/Sheets.tsx`, `WeightSheet`):

- **Start beim letzten Wert:** großes Feld, daneben − / + (0,1 kg). Ist der Tag leer, steht der letzte Wert als Vorschlag im Feld (siehe E11) mit Hinweis „Vorschlag aus deinem letzten Wert (gestern 86,5 kg)“.
- **Trend danach:** „Trend danach 86,7 kg · −0,1 kg“ aus `previewTrend`, ändert sich beim Tippen.
- **Schritte:** zeigt die Quelle („Health Connect“), bleibt änderbar; Körperfett optional wie bisher. Datum oben als Knopf und „Wiegen löschen“ gibt es schon.
- **Fertig, wenn:** − / + startet beim Vorschlag; kein unbeabsichtigtes Speichern eines kopierten Werts (E11); Trend-Vorschau stimmt mit dem Wert nach dem Speichern überein (Unit-Test); E2E.

### 10.5 Abschluss · S ✅

- Screenshot-Referenzen, CHANGELOG, diese Planung abhaken; Canvas-Entwürfe bei Abweichungen nachziehen.
- APK erst, wenn du es sagst.
- Tests: 309 Unit, 39 E2E (neu: `phase 10`-Test mit fester Uhrzeit). Die E2E-Ausgangsdaten zeigen alle Stunden (`showAllHours: true`), das Zusammenfassen prüft der eigene Test.
- **Gerätetest offen.**

**Reihenfolge und Aufwand:** 10.0 → 10.4 (klein, wenig Risiko) → 10.3 → 10.1 → 10.2 (größter Eingriff, berührt Ziehen/Einfügen) → 10.5. Gesamt etwa M–L.

**Risiken:** Zusammengefasste Stunden vs. Drag & Drop und E2E-Selektoren („Log food at 13:00“) → während Interaktionen alles offen, Tests ggf. mit „Alle Stunden zeigen“. Vorgeschlagenes Gewicht könnte versehentlich gespeichert werden → E11. „Übliche Mahlzeit“ ohne Verlauf (neue Nutzer) → Karte und Zeile erscheinen dann nicht.

**Nicht Teil dieser Phase:** Tab-Leiste, Strategy, Detailseiten, neue Datenfelder (Schema bleibt v3).

---

## Qualität – Tests der echten Android-App ✅ (7.11.2026)

- [x] Debug-Build als eigene Test-App (`io.github.louismuench.openmacro.test`), installiert sich neben der echten App.
- [x] `frontend/e2e-android/app.spec.ts`: Playwright steuert die WebView der App über adb – Start als native App, alle Tabs und Einstellungsseiten mit nativen Plugins (Health Connect, Erinnerungen, Widget, Systemleisten), Android-Zurücktaste, Hintergrund/Rückkehr, `openmacro://`-Links; jeder JS-Fehler oder Eintrag im App-Fehlerprotokoll lässt den Test scheitern.
- [x] CI: `.github/workflows/android-e2e.yml` (Android-14-Emulator mit Health Connect, bei jedem Push auf `main`) – **erster Lauf grün (7.11.2026)**.
- [ ] Lokal mit Handy (USB-Debugging) oder MEmu über `scripts/test-apk.sh` – noch nicht ausprobiert.
- Weitere mögliche Prüfungen: Mutationstests (Stryker) für `lib/`, Zufallstests (fast-check), Abdeckungsgrenze.

---

## Phase 11 – Fixes aus dem Code-Review der gesamten Codebase (7.11.2026) ✅ (Web, Android-Lauf in Actions offen)

**Stand 7.11.2026:** alle zehn Punkte umgesetzt und einzeln gepusht (Abweichungen unten bei 11.5 und 11.9). Reihenfolge = Priorität. Jeder Punkt: eigener Commit + Push (Web). **APK nur bauen, wenn der Nutzer es ausdrücklich sagt.**

**Arbeitsweise / Befehle (Windows, Git Bash):**
- Prüfen: `docker exec TrackerApp20-frontend-1 sh -c "npm run check"` (tsc + Biome + Vitest). Fallback ohne Docker: in `frontend/` `npm run check` direkt (node_modules liegen auch auf dem Host).
- Browser-E2E (inkl. Screenshot-Vergleiche, nur im Linux-Container): `export MSYS_NO_PATHCONV=1; docker run --rm -v "C:\Users\Louis\Documents\Claude\TrackerApp 2.0:/app" -v TrackerApp20_frontend_node_modules:/app/frontend/node_modules -w /app/frontend mcr.microsoft.com/playwright:v1.64.1-noble sh -c "npm run build >/dev/null 2>&1 && npx playwright test"`. Nach gewollten UI-Änderungen: `npx playwright test visual --update-snapshots` im selben Container.
- Android-E2E: laufen bei jedem Push in GitHub Actions („Android app tests“); der Nutzer meldet das Ergebnis (privates Repo, kein `gh`).
- Texte: Schlüssel englisch, Deutsch in `frontend/src/i18n/de.ts`; `i18n.test` muss grün bleiben. Keine Schatten/Glow; neutral bei Überschreitung (nie rot).
- Sync-Server-Tests: `api/server.test.js` (in `api/`: `npm test`); neue Fälle für 11.1/11.2 dort ergänzen.

### 11.1 Sync-Server: sichere Standardwerte · M (Sicherheit, hoch) ✅
- **Problem:** Ohne `SYNC_TOKEN` ist `/api/state` offen; `CORS_ORIGIN` ist standardmäßig `*`. Jeder im Netz (WLAN/Tailnet) kann alle Gesundheitsdaten lesen und überschreiben; mit `*` kann auch eine fremde Website im selben Netz sie per Browser abfragen. Dateien: `api/server.js` (Z. 66–67, Token-Prüfung in `handle`), `docker-compose.yml` (Z. 12–14), README-Abschnitt „Self-hosting“.
- **Umsetzen:**
  - CORS-Standard: keine fremden Origins (nur gleiche Herkunft über nginx). `*` nur, wenn ausdrücklich gesetzt.
  - Ohne Token: Server startet, verweigert aber `/api/state` mit 503 + klarer Meldung „SYNC_TOKEN fehlt“ – außer `ALLOW_NO_TOKEN=1` ist gesetzt (z. B. reines localhost-Testen). Beim Start deutlich loggen.
  - `docker-compose.yml`: Kommentar + `SYNC_TOKEN` als Pflicht dokumentieren (`${SYNC_TOKEN:?…}` würde `compose up` ohne Token abbrechen – Entscheidung: abbrechen ist gewollt).
  - App-Seite (Settings → Sync): Fehlermeldung bei 503 verständlich anzeigen („Server verlangt einen Token“).
- **Fertig, wenn:** Tests: ohne Token → 503, mit `ALLOW_NO_TOKEN=1` → 200; CORS ohne Konfiguration setzt keinen `Access-Control-Allow-Origin` für fremde Origins; README beschreibt Token-Pflicht.

### 11.2 Sync-Server: beschädigte state.json blockiert nicht mehr · S (Korrektheit) ✅
- **Problem:** `api/server.js` Z. 140 `JSON.parse(stored)` läuft vor der `force`-Prüfung. Kaputte Datei → jedes POST endet mit 500, auch `?force=1`.
- **Umsetzen:** Parse in try/catch: bei Fehler die kaputte Datei als `state.json.corrupt-<zeit>` beiseitelegen, `current = null` behandeln (POST speichert die neuen Daten). GET bei kaputter Datei: 500 mit `{ error: 'corrupt_state' }` statt Absturz-Stack.
- **Fertig, wenn:** Test schreibt `{kaputt` in state.json → POST 200, Datei danach gültig, `.corrupt-…` vorhanden.

### 11.3 Onboarding: Platzhalter nicht wie Werte · S (UX, auf MEmu gefunden) ✅
- **Problem:** `frontend/src/views/Onboarding.tsx` Z. 126–132 haben `placeholder="30"/"180"/"80"`; die Utility `field` (`frontend/src/index.css` ~Z. 220) setzt keine Platzhalter-Farbe → sie sehen aus wie eingetragene Werte, „Startverbrauch –“ und grauer „Los geht’s“-Knopf ohne Erklärung.
- **Umsetzen:** In `@utility field`: `&::placeholder { color: var(--color-muted); opacity: 0.6; }` (alle Themes). Platzhalter als Beispiel kennzeichnen („z. B. 30“ → i18n-Schlüssel `e.g. {n}`). Solange etwas fehlt: unter dem Knopf kurz sagen, was fehlt („Alter, Größe und Gewicht eintragen“).
- **Fertig, wenn:** Browser-E2E „new user: onboarding“ prüft den Hinweis und dass der Knopf nach Eingabe aktiv wird; Screenshot-Referenzen ggf. aktualisieren.

### 11.4 Abgeleitete Werte nur bei relevanten Änderungen neu berechnen · S (Performance) ✅
- **Problem:** `frontend/src/store/selectors.ts` Z. 38: Memo-Schlüssel enthält `s.settings` komplett → Trend/Verbrauch über die ganze Historie neu bei jeder Einstellungsänderung (Dashboard-Karussellseite `dashboardPage`, `healthLastSyncAt`, `lastBackupAt`, Theme …).
- **Umsetzen:** Schlüssel nur aus dem, was `deriveSeries`/`currentTargets` lesen: `settings.algorithm`, `goalRatePctPerWeek`, `proteinGPerKg`, `fatCalorieShare`, `program`, `dietBreak`, `manualTargets` (und was `currentTargets` in `lib/progress.ts` sonst nutzt – dort nachsehen!). Unit-Test: Änderung von `dashboardPage` liefert dasselbe Objekt, Änderung von `goalRatePctPerWeek` ein neues.

### 11.5 IndexedDB-Schreiben bündeln · M (Performance) ✅
- **Problem:** `frontend/src/store/useStore.ts` (persist, Z. ~231) + `store/storage.ts`: jede Store-Änderung serialisiert den gesamten Zustand (bei echten Daten mehrere MB) und schreibt ihn, auch bei Kleinigkeiten.
- **Umsetzen:** In `store/storage.ts` `setItem` debouncen (z. B. 300 ms, letzter Wert gewinnt) und bei `visibilitychange`→hidden / `pagehide` sofort schreiben (Datenverlust vermeiden). Bestehende Tests (`useStore.test`, `boot.test`) müssen grün bleiben; neuer Test: 10 schnelle Änderungen → 1 Schreibvorgang, Flush bei pagehide.
- **Umgesetzt (Abweichung):** reines Debounce + Flush bei `pagehide` reicht nicht – Chromium verwirft IndexedDB-Schreibvorgänge, die erst beim Entladen starten (im Browser-E2E nachgewiesen). Daher Drosselung mit sofortigem erstem Schreiben: eine Änderung nach Ruhe wird sofort geschrieben, weitere innerhalb von 300 ms gesammelt und einmal am Ende geschrieben; Flush bei `visibilitychange`→hidden/`pagehide`. Onboarding, Import, Restore, Merge und Reset schreiben sofort (`store.flushPersist()`). Restrisiko: Tab schließt < 300 ms nach einer Änderung, die < 300 ms nach der vorigen kam.
- **Vorsicht:** Backup-/Restore- und Sync-Pfade lesen den Store, nicht die Datenbank – trotzdem prüfen, dass `whenHydrated` und Import danach sofort persistieren (ggf. explizites `flush()` nach Import/Restore).

### 11.6 Sicherheits-Header im nginx · S (Sicherheit, Absicherung) ✅
- **Datei:** `web/nginx.conf.template`.
- **Umsetzen:** `add_header X-Content-Type-Options nosniff always;`, `Referrer-Policy no-referrer`, `Permissions-Policy` (camera=(self)), und eine CSP: `default-src 'self'; img-src 'self' data: blob: https://images.openfoodfacts.org https://*.openfoodfacts.org; connect-src 'self' https://world.openfoodfacts.org; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'; base-uri 'self'`. **Achtung:** nginx-`add_header` in `location`-Blöcken ersetzt die Server-Header → Header in jeden `location` mit eigenem `add_header` wiederholen (z. B. per `include`). Prüfen, ob der Service Worker/Workbox und Google-Fonts (keine – DM Sans ist lokal) funktionieren.
- **Fertig, wenn:** `docker compose up -d --build` und im Browser keine CSP-Fehler in der Konsole beim Durchklicken (Scanner, Suche mit Open Food Facts, Import).

### 11.7 Erinnerungen bei Sprachwechsel neu planen · S (Korrektheit) ✅
- **Datei:** `frontend/src/store/reminders.ts` Z. 53–64 (`installReminders` plant nur bei geändertem `targets.setOn` neu).
- **Umsetzen:** Auch bei Änderung von `settings.language` (und `energyUnit`, falls Texte Einheiten enthalten) `applyReminders()` aufrufen. Texte kommen aus `planReminders` (lib/reminders) – prüfen, dass sie zur Laufzeit übersetzt werden.

### 11.8 Veralteter Kommentar Health Connect · XS ✅
- `frontend/src/store/health.ts` Z. 9: „nothing is written back“ → stimmt nicht mehr (optional Ernährung schreiben, `store/healthWrite.ts`). Kommentar korrigieren.

### 11.9 Große Dateien aufteilen · M (Wartbarkeit, ohne Verhaltensänderung) ✅
- `frontend/src/views/Strategy.tsx` (907 Z.): `GoalSheet`, `ProgramSheet`, `CheckInSheet` nach `views/strategy/*.tsx`.
- `frontend/src/views/Metrics.tsx` (673 Z.): je Detailseite eine Datei unter `views/metrics/`, Lazy-Imports in `App.tsx` anpassen.
- `frontend/src/views/FoodLog.tsx` (682 Z.): `NextMealCard`, `MacroSummary`, `EntryCard`, `DayPill` auslagern.
- Reine Verschiebung; Bundle-Budget (`npm run size`) und alle Tests müssen unverändert grün sein.
- **Befund:** Das Start-Bundle lag schon vor Phase 11 über dem Budget (161,7 kB gzip bei `fa03824`, Budget 160 kB); nach Phase 11: 162,6 kB. Tests grün. Vorschlag: die drei Strategie-Sheets (jetzt eigene Dateien) per `lazy` laden – Entscheidung beim Nutzer.

### 11.10 Android-Tests: Grenze dokumentieren · XS ✅
- Playwright 1.64 braucht im Gerät eine WebView ≥ 105 (`element.checkVisibility`). MEmu (Android 9, WebView 104) kann die Tests deshalb nicht ausführen – die App selbst läuft dort korrekt (am 7.11. geprüft). In README („Android app tests“) und `frontend/scripts/test-apk.sh` vermerken: Emulator/Handy mit aktueller „Android System WebView“ bzw. Chrome nötig; MEmu-WebView ggf. über den Play Store aktualisieren.
- Hinweis: MEmus `adb screencap` zeigt die WebView weiß – zum Ansehen `page.screenshot()` über Playwright nutzen.

**Abschluss Phase 11:** CHANGELOG-Einträge, diese Liste abhaken, alle Prüfungen grün, Push. Android-Lauf in Actions vom Nutzer bestätigen lassen.

---

## Phase 12 – Navigation, Eingabe, Todos, lokale Sicherung (10.11.2026)

### 12.1 Android-Zurück-Taste · M (Bug, Priorität 1) ✅
- `store/backButton.ts` neu: `history.go(-n)` löst nur **ein** `popstate` aus – vorher wurden n ignoriert, die nächste Zurück-Geste lief ins Leere und die App schloss sich. Jetzt höchstens ein `go()` gleichzeitig, eigene Zählung der History-Einträge, Abgleich nach jedem Ereignis (auch bei Schließen + Öffnen kurz hintereinander).
- Tabs außer „Tagebuch“ zählen als Ebene: Zurück → Tagebuch → App in den Hintergrund.
- Komponenten-Overlays (`components/useBackLayer`): Numpad, Nährstoff-Verlauf, Zubereitungsmodus, aufgeklappter Teller schließen zuerst.
- Native Taste ruft `backButton.back()` (Fallback ohne History) – Tests in `backButton.test.ts`.

### 12.2 Eigener Ziffernblock · M (UX, Priorität 1) ✅
- `components/Numpad.tsx` (`NumInput` + `NumpadHost`), Logik rein in `lib/numpad.ts` (Tests). Auf Touch-Geräten öffnet sich statt der Systemtastatur ein Ziffernblock mit Anzeige von Feld, Wert, Einheit und Rechenergebnis (× ÷ bleiben möglich). Erste Ziffer ersetzt den Wert. Zurück/„Fertig“/Tippen daneben schließt.
- Eingebaut: Lebensmittelseite (Menge), Teller, gespeicherte Mahlzeit, Quick Add, Rezept (Portionen, Gewicht). Abschaltbar: Mehr → Zahleneingabe → System-Tastatur.

### 12.3 „Als Nächstes“ abhaken · S ✅
- Jede Zeile: × oder wischen (links/rechts) → für heute ausgeblendet (mit Rückgängig). „Alle erledigt“ blendet den ganzen Block für heute aus. Gespeichert gerätelokal in `settings.dismissedActions` (`lib/nextActions`: `visibleActions`, `dismissActions`, Tests).

### 12.4 Sicherung lokal auf dem Gerät · S ✅
- „Lokal auf Gerät speichern“: App → `Documents/openMacro/` (wie Auto-Backup); Browser → direkter Download. „Teilen…“ bleibt.
- Wiederherstellen aus Datei oder (App) direkt aus der Liste der Sicherungen in `Documents/openMacro`. CSV-Export speichert ebenfalls lokal.

### 12.5 Weekly Nutrition – Planungsmodell · TODO (Architektur, noch nicht begonnen)
Ziel: Ernährung für die Woche **planen** (nicht nur loggen) – Grundlage für spätere Features (Wochenplan, Einkaufsliste, Vorkochen).
- **Datenmodell (Vorschlag):** `PlannedEntry { id, date, hour, foodId | mealId, qty, portion, status: 'planned' | 'logged' | 'skipped' }` getrennt von `FoodLogEntry`, damit Plan-Einträge Trend, TDEE und Check-in **nie** beeinflussen. „Loggen“ wandelt einen Plan-Eintrag in einen `FoodLogEntry` um (Verweis `plannedId`).
- **Wochensicht:** 7 Tage × Ziel des Tages (`program.ts`, inkl. High-Days) vs. geplante Summe; reine Funktion `weeklyPlanSummary(plan, targets)` in `src/lib/` mit Tests.
- **Vorlagen:** Woche kopieren, „wie letzte Woche“, Wiederholung pro Wochentag.
- **Sync:** eigener Schlüssel `plannedEntries` mit Löschmarken wie `foodLogs` (`syncMerge`).
- Offene Fragen an den Nutzer: Plan im Tagebuch eingeblendet (ausgegraut) oder eigene Ansicht? Einkaufsliste Teil davon?

---

## Offene Entscheidungen

| # | Frage | Empfehlung |
|---|---|---|
| E1 | Git-Repository und GitHub jetzt anlegen? | Ja – Voraussetzung für Pipeline, Releases und APK-Builds |
| E2 | APK über Capacitor oder TWA? | Capacitor (nur damit ist Health Connect möglich) |
| E3 | Package-Name / `appId` | z. B. `io.github.<user>.openmacro` – später nicht mehr änderbar |
| E4 | Nur Sideload-APK oder auch Google Play? | Zuerst Sideload; Play erst bei Bedarf (Prüfprozess für Gesundheitsdaten) |
| E5 | Health Connect nur lesen oder auch Ernährung schreiben? | Erst lesen (4.1–4.4), Schreiben danach |
| E6 | Eigene Programme trotz „Pure Coached Mode“? | Optional, erst nach Phase 5.1–5.3 |
| E7 | Deutsch/Englisch umschaltbar? | Ja, Phase 7.1 |
| E8 | KH-Braun `#6A331C` ist auf Navy als Balken/Ring kaum sichtbar – exakt lassen oder für Balken/Ringe einen helleren Ton derselben Farbe? | Für Balken/Ringe heller (z. B. `#B06A4C`), Chips/Legende exakt – **entschieden 6.11.: in beiden Dark-Themes überall `#B8704F` (helleres Terrakotta des Brauns, Kontrast ≥ 4,5 für dunkle Chip-Schrift)** |
| E9 | Leere Stunden zusammenfassen: nur vergangene (heute vor jetzt, frühere Tage ganz) oder alle? | Nur vergangene; kommende Stunden bleiben sichtbar zum Planen |
| E10 | Wochenleiste: heutigen Ring um den Tag behalten oder Balken unter dem Tag wie im Entwurf? | Ring behalten (bekannt, zeigt mehr) – Balken nur, wenn dir der Entwurf besser gefällt |
| E11 | Gewicht-Sheet: letzten Wert direkt ins Feld schreiben oder nur als Platzhalter (± übernimmt ihn)? | Platzhalter + ± startet dort – verhindert versehentlich kopierte Werte |
| E12 | „Dein Tag danach“ ersetzt die vier „Impact on Targets“-Ringe? | Ja, ersetzen (eine Anzeige statt zwei) |

---

## Anhang A – Wege zur APK

| | **Capacitor** (empfohlen) | **TWA** (Trusted Web Activity, z. B. Bubblewrap/PWABuilder) |
|---|---|---|
| Prinzip | Web-Build liegt **in** der App, läuft im Android-WebView | App öffnet die **gehostete** PWA in Chrome ohne Adressleiste |
| Offline ab Installation | ja | erst nach dem ersten Laden (Service Worker) |
| Native Funktionen | ja, über Plugins (Health Connect, ML-Kit-Scanner, Dateien, Benachrichtigungen) | nein – nur Web-APIs |
| Health Connect | **möglich** | **nicht möglich** |
| Voraussetzungen | Android SDK/Gradle (im Docker-Container oder in GitHub Actions) | Hosting mit HTTPS und `/.well-known/assetlinks.json` an der **Domain-Wurzel** – bei GitHub-Project-Pages (`user.github.io/repo/`) nicht möglich, nur mit eigener Domain, User-Pages-Repo oder dem eigenen Server |
| Datenspeicher | eigener Speicher der App | Speicher von Chrome für diese Domain (gleich wie die PWA) |
| Aufwand | mittel | gering |

## Anhang B – Google-Gesundheitsdaten

- **Google Fit APIs** (Android-API und REST-API) sind abgekündigt; Neuanmeldungen sind seit Mai 2024 nicht mehr möglich, die Abschaltung ist für 2026 angekündigt. Nicht mehr darauf aufbauen.
- **Health Connect** ist der Nachfolger auf Android: Gesundheitsdaten liegen **nur auf dem Gerät**, Zugriff ausschließlich über das Android-SDK – es gibt **keine Web- oder REST-Schnittstelle**. Eine PWA im Browser kommt daher nicht heran; eine native App (Phase 3) schon.
- **Google Health API** ist die Cloud-Schnittstelle (Nachfolger der Fitbit Web API, v. a. für Fitbit-/Pixel-Watch-Daten). Alle Zugriffsrechte sind „restricted“ und erfordern eine Datenschutz-/Sicherheitsprüfung durch Google – für ein privates Open-Source-Projekt unverhältnismäßig. Nur interessant, wenn Fitbit-Daten direkt auf dem eigenen Server landen sollen.
- Empfehlung: **Capacitor-App + Health Connect** für Schritte/Gewicht/Körperfett (und optional Ernährung schreiben); für die reine PWA ein CSV-Import als Ausweichweg.
