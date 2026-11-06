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
