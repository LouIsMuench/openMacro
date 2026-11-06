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
- **UI-Sprache:** Englisch (bis Phase 7.1 ein Umschalter kommt).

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
- [ ] Nachtrag zu 2.2: automatisches Backup in der App (Documents) mit `@capacitor/filesystem`.

---

## Phase 3.5 – Nachbesserungen (aus Phase 0–3)

Beim Umsetzen aufgefallen. **A** = jetzt, **B** = später/wenn Bedarf.

### Daten & Sync
- [ ] A1 Undo nach „Replace everything“ (Import) und „Restore backup“ (über `checkpoint`).
- [ ] A2 Backup wiederherstellen wahlweise per Merge (Dreiwege-Merge ohne Basis) statt nur Ersetzen.
- [ ] A3 Erster Sync ohne gemerkten Stand: Hinweis in den Sync-Einstellungen (einmalige Vereinigung, gelöschte Einträge können zurückkommen).
- [ ] A4 Sync-Konflikte anzeigen („2 changes from another device replaced yours“).
- [ ] A5 Warnung bei `http://`-Sync-URL (außer localhost): Token und Daten nur über HTTPS.
- [ ] B1 Gemerkter Sync-Stand ist eine volle Kopie der Daten (doppelter Speicher) – bei Bedarf komprimieren.

### Android-App
- [ ] A6 APK verkleinern: R8-Shrinking + Ressourcen-Kürzung (danach Gerätetest).
- [ ] A7 Automatisches Backup in der App (Documents/openMacro, wöchentlich) – Nachtrag zu 2.2.
- [ ] A8 Versionsnummer aus `package.json` + Release-Ablauf (Version hochzählen, Tag, Changelog); GitHub-Secrets für den Android-Workflow hinterlegen (Nutzer).
- [ ] B2 Build-Skript ohne laufenden Dev-Container (eigenes Build-Image).
- [ ] B3 Automatische App-Tests (Android-Emulator in CI oder Maestro).
- [ ] B4 Gradle-Deprecations vor Gradle 9 aufräumen.
- [ ] B5 App-Shortcuts am Icon („Gewicht eintragen“, „Barcode scannen“), später Widget „kcal übrig“.

### Bedienung
- [ ] A9 Zwischenablage endet nach dem ersten Einfügen (statt „Paste“ an allen Stunden bis „Cancel“).
- [ ] A10 Mahlzeiten direkt bearbeiten (Mengen ändern, Zutaten entfernen) auf der Mahlzeit-Seite.
- [ ] A11 Mahlzeiten nach Tageszeit vorschlagen (Uhrzeit der letzten Verwendung merken).
- [ ] A12 „Ganze Stunde / ganzen Tag auswählen“ für die Mehrfachauswahl.
- [ ] A13 Vorgeschlagene Lebensmittel in der Liste darunter nicht doppelt zeigen.
- [ ] B6 Gesten erklären (langes Drücken, Wischen, rundes Symbol) – gehört zu 7.5.
- [ ] B7 Sheets: Ausfahr-Animation auch bei der Zurück-Taste; Ziehen aus dem Inhalt, wenn er oben steht.
- [ ] B8 Toast verdeckt oben kurz die Tagesleiste – Position prüfen (Gerätetest).
- [ ] B9 Helles Design nach Systemeinstellung (Farb-Tokens sind vorbereitet).

### Pipeline & Code
- [ ] B10 GitHub Actions auf Node-24-Versionen (Dependabot schlägt vor); Ubuntu-26-Umstellung beobachten.
- [ ] B11 Lighthouse auch für Food Log/Dashboard mit Testdaten.
- [ ] B12 Biome-Formatter einschalten (einmaliger Umformatier-Commit).

---

## Phase 4 – Health Connect

**Ziel:** Schritte, Gewicht und Körperfett automatisch aus Health Connect übernehmen; optional Ernährung zurückschreiben. Hintergrund: Anhang B.

### 4.1 Spike: Machbarkeit auf echtem Gerät · S
- [ ] Mit Test-APK prüfen: Schritte als Tagessumme (Aggregation), Gewicht, Körperfett lesen; Ernährung schreiben.
- [ ] Plugin-Wahl entscheiden: vorhandenes Capacitor-Health-Plugin (Lizenz und Datentypen prüfen) **oder** eigenes kleines Capacitor-Plugin in Kotlin direkt gegen das Health-Connect-SDK (volle Kontrolle, v. a. für `NutritionRecord`).
- [ ] Prüfen: Android 14+ (Health Connect im System) und Android ≤ 13 (Health-Connect-App nötig).

### 4.2 Berechtigungen und Manifest · S
- [ ] Nur benötigte Berechtigungen deklarieren: `READ_STEPS`, `READ_WEIGHT`, `READ_BODY_FAT`, optional `WRITE_NUTRITION`.
- [ ] Pflicht-Activity für die Berechtigungs-Begründung/Datenschutzerklärung (Health Connect zeigt sie im Berechtigungsdialog an).
- [ ] Verfügbarkeit prüfen; falls Health Connect fehlt → Link zur Installation.

### 4.3 Daten übernehmen – reine Logik · M
- [ ] `src/lib/healthImport.ts`: `mergeHealthData(days, { steps, weights, bodyFat }, options)`.
- [ ] Regeln:
  - Schritte: Tagessumme aus der Health-Connect-Aggregation (vermeidet Doppelzählung Uhr + Handy). Werte < 1.000 → `null` (Regel aus `CLAUDE.md`).
  - Gewicht: pro Tag die **erste** Messung (einstellbar: erste / Durchschnitt), Zeitstempel → lokales Datum.
  - Körperfett: nur zusammen mit einer Wiegung desselben Tages.
  - Manuelle Werte werden **nie** überschrieben: Herkunft pro Wert speichern (`days[date].sources = { weight: 'manual' | 'health', steps: … }`, Migration).
  - Idempotent: erneuter Import desselben Zeitraums ändert nichts.
- [ ] Tests: Zeitzonen/Zeitumstellung, mehrere Messungen pro Tag, manuelle Werte vorhanden, leere Antworten.

### 4.4 Sync-Ablauf · M
- [ ] Beim App-Start und beim Zurückkehren in die App: letzte 30 Tage lesen (Erstimport: Zeitraum wählbar, z. B. 1 Jahr).
- [ ] „Last synced …“ und „Sync now“ in den Einstellungen.
- [ ] Datenmanager zeigt die Herkunft („from Health Connect“).
- [ ] Prüfen, dass die Expenditure-Benchmarks unverändert grün sind (Schritte speisen nur die Step-Informed-Anzeige).

### 4.5 Ernährung zurückschreiben (optional) · M
- [ ] Lib: `toNutritionRecord(entry)` – Abbildung von Kalorien, Protein, Kohlenhydraten, Fett, Ballaststoffen, Zucker, gesättigten Fettsäuren, Natrium … auf Health-Connect-Felder. Tests.
- [ ] Schreiben mit `clientRecordId = entry.id` (Upsert), Löschen beim Löschen des Eintrags; nur Einträge ab Aktivierung.
- [ ] Mahlzeit-Typ aus der Uhrzeit ableiten (Frühstück/Mittag/Abend/Snack).

### 4.6 Einstellungsseite „Health Connect“ · S
- [ ] Status, erteilte Berechtigungen, Schalter pro Datentyp, letzter Sync, „Disconnect“.
- [ ] E2E im Browser: Seite ist in der PWA ausgeblendet; Logik über Unit-Tests abgedeckt.

### 4.7 Ausweichweg für die PWA · S
- [ ] CSV-Import für Schritte/Gewicht (z. B. Exporte aus Health-Sync-Apps oder Google Takeout).
- [ ] Lib `parseHealthCsv()` mit Tests; nutzt dieselbe Zusammenführung wie 4.3.

---

## Phase 5 – Coaching & Insights

### 5.1 Check-in-Bericht und Verlauf · M
- [ ] Datenmodell (Migration): `checkIns: { date, before, after, basis: { tdee, trendWeight }, goalRate }[]`.
- [ ] Lib: `explainCheckIn(prev, next)` → Anteile: Verbrauchsänderung, Gewichtsentwicklung, Zieländerung. Tests.
- [ ] UI: Nach dem Check-in ein Bericht („Targets −45 kcal: expenditure −30, goal rate −15“); Verlauf in Strategy.

### 5.2 Prognose zum Zielgewicht · S
- [ ] Lib: `projectGoalDate(trendWeight, ratePctPerWeek, goalWeight)`. Tests (Ziel bereits erreicht, Rate 0, falsche Richtung).
- [ ] Gestrichelte Linie im Gewichtsdiagramm, Datum auf der Ziel-Karte („Goal ≈ Feb 14, 2027“).

### 5.3 Wochenbericht · S
- [ ] Lib: `weeklyReport(grid, targets, week)` → Ø kcal/Protein, geloggte Tage, Wiegungen, Trendänderung.
- [ ] Karte bzw. Sheet jeden Montag; neutral formuliert.

### 5.4 Eigene Programme (Erweiterung der Spezifikation) · M
> Abweichung von „Pure Coached Mode: gleiche Ziele an allen 7 Tagen“. Erst nach Entscheidung umsetzen und `CLAUDE.md` anpassen.
- [ ] Lib: `distributeWeekly(targets, weights[7])` – Wochensumme bleibt gleich (Test).
- [ ] UI: Verteilung pro Wochentag (z. B. Wochenende +300 kcal), Makros pro Tag.
- [ ] Zieltyp „Diet break“ (befristete Erhaltungsphase).

---

## Phase 6 – Lebensmittel & Rezepte

### 6.1 Eigene Einheiten für jedes Lebensmittel · S
- [ ] Auf der Lebensmittelseite „Add unit“ (z. B. „1 slice = 30 g“), auch für Open-Food-Facts-Produkte.
- [ ] Tests: Einheiten bleiben beim erneuten Laden des Produkts aus Open Food Facts erhalten.

### 6.2 Nährwerte lokal korrigieren · M
- [ ] Korrektur-Schicht über Open-Food-Facts-Daten („Edit nutrition“), Original bleibt für „Reset“ erhalten.
- [ ] Anzeige „edited“ auf der Lebensmittelseite.

### 6.3 Rezepte: Zubereitung und Skalieren · M
- [ ] Zubereitungsschritte im Rezept-Builder.
- [ ] „Prepare“-Modus: Schritt für Schritt, Bildschirm bleibt an (Wake Lock API).
- [ ] Rezept skalieren (×0,5 / ×2 / beliebig) – Lib-Funktion mit Tests.

### 6.4 Bessere Open-Food-Facts-Suche · S
- [ ] Clientseitig sortieren: Produkte mit deutschem Namen bzw. `countries_tags` Deutschland zuerst (die Parameter `cc`/`lc` führten zu 503-Fehlern).
- [ ] Mehr Ergebnisse nachladen („Load more“).

### 6.5 Lebensmittelverwaltung · S
- [ ] Liste aller eigenen Lebensmittel/Rezepte/Mahlzeiten unter More: suchen, Duplikate zusammenführen, löschen (Undo).

---

## Phase 7 – Sprache, Erinnerungen, Feinschliff

### 7.1 Sprachumschalter Deutsch/Englisch · M
- [ ] `src/i18n/en.ts` und `de.ts` mit typisierten Schlüsseln, `t()`-Funktion, Sprache als gerätelokale Einstellung (Standard: Browsersprache).
- [ ] Zahlen-/Datumsformat folgt der Sprache (`lib/format.ts` bekommt das Locale als Parameter).
- [ ] Test: beide Wörterbücher haben dieselben Schlüssel.
- [ ] Ansichten schrittweise umstellen (eine Ansicht pro Commit).

### 7.2 Erinnerungen · S (nativ)
- [ ] Native App: `@capacitor/local-notifications` – Wiegen (morgens), Loggen (abends), Check-in-Tag.
- [ ] PWA: zuverlässige Erinnerungen sind ohne Push-Server nicht möglich → nur in der App anbieten.

### 7.3 Barrierefreiheit · S
- [ ] `@axe-core/playwright` in den Browser-Tests für alle Hauptansichten.
- [ ] Fokus in Sheets, Beschriftungen, Kontraste, Bedienung ohne Drag & Drop (Alternative über das Eintragsmenü existiert).

### 7.4 Performance · S
- [ ] Bundle-Analyse; selten genutzte Ansichten (Importer, Details) lazy laden.
- [ ] Lange Listen bei Bedarf virtualisieren.

### 7.5 Einführung nach dem Onboarding · S
- [ ] Drei kurze Karten: Trendgewicht, Verbrauch, wöchentlicher Check-in.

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
