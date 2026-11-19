# Refactor-Plan

Stand: 2026-11-15, Ausgangspunkt `main` bei `00ee195`. Grundlage: sieben `refactor-scout`-Berichte (lib, KI,
Zustand, Komponenten, Screens, Ränder, Tests).

Ziel: weniger Code, keine Doppelungen, alle Regeln aus `CLAUDE.md` eingehalten, Verhalten unverändert. Keine neuen
Features, keine neuen Abhängigkeiten.

`docs/audit/SECURITY_FIXES.md` hat keine offenen Pakete (1–8 sind behoben); von dort fließt nichts ein.

Schreibweise der Pfade: `src/…`, `e2e/…` und `e2e-android/…` meinen `frontend/src/…`, `frontend/e2e/…` und
`frontend/e2e-android/…`. Alles andere ist ab Repo-Wurzel angegeben.

## Wie die Befunde sortiert sind

Jeder Befund liegt in genau einer von drei Gruppen. Die Gruppen werden nie in einem Paket gemischt.

| Gruppe | Was | Wo im Plan |
|---|---|---|
| A | Verhaltensgleich: Umzug nach `lib/`, Doppelungen, toter Code, Tests | Wellen 0–2 |
| B | Regel aus `CLAUDE.md` wird hergestellt, mit sichtbarer Wirkung (Undo, 44 px, ein Primärbutton, Tokens, Texte) | Welle 3 |
| C | Fehlerbehebung oder Bedeutungsänderung, die keine Regel verlangt | Welle 4, jedes Paket einzeln freizugeben |

## Überblick

| Welle | Inhalt | Pakete | Ablauf |
|---|---|---|---|
| 0 | Sicherheitsnetz: nur Tests | 01–08 | parallel |
| 1 | lib, Zustand, Server, Ränder, neue Bausteine (A) | 10–17 | parallel |
| 2 | Oberfläche auf lib und Bausteine umstellen (A) | 20–26 | parallel |
| 3 | Regel-Fixes mit sichtbarer Wirkung (B) | 30–32 | nacheinander |
| 4 | Fehlerbehebungen und Bedeutungsänderungen (C) | F1–F13 | einzeln, Reihenfolge siehe dort |

Regeln für alle Wellen:

- Pakete einer Welle teilen keine Datei. In den Wellen 0–2 ist das maschinell geprüft (Liste „Besitzt").
- `src/i18n/de.ts`, `src/store/useStore.ts`, `src/lib/appState.ts`, `e2e/ai.spec.ts`, `e2e/smoke.spec.ts` und
  `src/index.css` haben pro Welle genau einen Besitzer. `src/index.css` fasst kein Paket an.
- Die Wellen 1 und 2 fügen keine neuen Texte hinzu und ändern nichts Sichtbares. Was einen neuen Schlüssel in
  `de.ts` oder eine geänderte Erwartung in `smoke.spec.ts` braucht, gehört in Welle 3.
- Muster „anlegen, dann umstellen": Welle 1 legt reine Funktionen und Bausteine mit Test an. Welle 2 stellt die
  Aufrufer um und löscht die alte Stelle. Dazwischen existiert die Logik kurz doppelt.
- Verschiebt ein Paket ein Symbol, das eine Datei eines anderen Pakets importiert, bleibt am alten Ort ein
  Re-Export stehen, bis Paket 32 ihn entfernt. Geprüft und betroffen: `TrackerImport` aus `views/Settings.tsx`
  (importiert von `Onboarding.tsx`), `plateActions.ts` und `foodActions.ts` (importiert von `Sheets.tsx` und
  `ai/WhatFitsSheet.tsx`), `AmountField.tsx` (importiert von `ai/DescribeFlow.tsx`), `Details.tsx`,
  `Nutrients.tsx`. So baut jeder Worktree für sich.
- Kein Paket ändert `CLAUDE.md`. Was dort anzupassen wäre, steht unter „Entscheidungen".

## Vor R2 zu klären

Erledigt. Biome 2.6.5 startet inzwischen. Der Ausgangsstand hatte 2 Fehler und 2 Warnungen; sie sind mit
begründeten Unterdrückungen behoben (`ea370f9`).

## Stand

Branch `refactor/main`, nicht gepusht.

| Paket | Status | Merge |
|---|---|---|
| 01 Engine-Golden-Test | erledigt | `6b380ae` |
| 02 Import-, Sync-, Backup-Snapshots | erledigt | `04de9ca` |
| 03 Regel-Wächter | erledigt | `879e7d7` |
| 04 E2E-Netz | erledigt | `3e952da` |
| 05 Store-Tests | erledigt | `8ff46ea` |
| 06 Server-Tests | erledigt | `0690639` |
| 07 Android-E2E | erledigt, nicht ausgeführt (braucht Emulator) | `1d79d23` |
| 08 Nährwert-Tests | erledigt | `bc71c0d` |
| 10 Kalender, Engine-Ränder | erledigt (E2, E3) | `ba968e4` |
| 11 Lebensmittel, Import | erledigt | `3078046` |
| 12 Zustand und Sync | erledigt (E4); `introSeen`/`dashboardPage` → Paket 18 | `e85ea62` |
| 13 KI lib und Plattform | erledigt | `6ebba0c` |
| 14 Server | erledigt | `26a6b5d` |
| 15 Ränder und Konfiguration | erledigt | `5c36804` |
| 16 Gemeinsame Bausteine | erledigt | `ea7efac` |
| 17 Seed-Skript | erledigt (E5) | `01a0f26` |
| 18 Nachpaket Welle 1 (tote Einstellungen, Test-Flakes) | erledigt | `c51293e` |
| 20 Logger | erledigt; `hourOf`-Kopien bleiben (leere Zeit möglich) | `cfde9df` |
| 21 Lebensmittelseiten | erledigt; drei Rechnungen → Paket 27; Nährwert-Raster, `Segmented`, Fehlerkasten → Welle 3 | `15a003e` |
| 22 Übersicht, Journal, Diagramme | erledigt; ±-Tasten im Gewichts-Sheet → Welle 3 | `ea8b79c` |
| 23 Plan und Onboarding | erledigt; Zieltyp-Knöpfe → Welle 3 (`OptionTile` ändert Rolle und Bild) | `473d0b0` |
| 24 Detail-Screens | erledigt; Legenden und Zeilen → Welle 3 (Pixel); Prozentrechnung → Paket 27 | `da8c09f` |
| 25 Mehr und Einstellungen | erledigt; `Settings.tsx` in 8 Dateien; Hinweiskästen und Backup-Zeile → Welle 3 | `5d3f490` |
| 26 KI-Oberfläche | erledigt; Abbrechen-Test nur für „Beschreiben" (siehe Welle 4) | `9714890` |
| 27 Nachpaket Welle 2 (Rechenreste nach lib, NutrientsPage verzögert geladen) | erledigt | `2aec81a` |
| 30 Logger und Lebensmittelseiten | erledigt; Undo, ein Primärbutton, 44 px, `MacroLine`, `Segmented`, Nährwert-Raster | `54697a8` |
| 31 Übersicht, Journal, Plan, Details | erledigt; Programm erst nach Check-in geschrieben, leere Kacheln, Minuszeichen | `710c7ab` |
| 32 Mehr, Einstellungen, KI, Aufräumen | erledigt; `Settings.tsx` gelöscht, 37 ungenutzte Texte und Ausnahmeliste entfernt | `bc58965` |
| W4-G Import-Grenzen (F5, 20/400 kg) | erledigt | `be8d71b` |
| W4-C Leere Uhrzeit beim Laden normalisieren | erledigt | `9103040` |
| W4-H1 Ziel-Datum (Regel der Übersicht), geloggte Tage = jeder Tag mit Kalorien (F9, F10) | erledigt | `a003f37` |
| W4-E KI: Abbrechen, Einwilligung beim Wiederholen, alte Modell-ID, „Beschreiben" entschlackt (F2, F7) | erledigt | `fb2c686` |
| W4-D Check-in-Vorschau mit Diätpause (F3) | erledigt | `d7b8c95` |
| W4-F Open-Food-Facts-Suche: Abbruch, Zeitgrenze, Meldung, späte/Offline-Antworten (F8) | erledigt | `ed77561` |
| W4-H2 Katalog-Zuordnung (F12) | erledigt | `735b9c6` |
| W4-A+N Start hängt nicht (F1), Löschmarken bei Restore und Import, Sperrbildschirm, Speicherschutz beim Laden | erledigt | `45f513b` |
| Nicht ausgewählt | F4, F6, F11, F13 und die übrigen Befunde unten | – |

### Auflagen für Welle 2 (aus der Gegenprüfung)

- **Paket 20, QuickAdd:** `caloriesFromInput(kcalOverride != null ? (parseNum(kcalOverride) ?? 0) : null, p, c, f,
  { round: false })`. Ein geleertes Kalorienfeld (`''`) ergibt heute 0 kcal, nicht die Makro-Kalorien.
- **Paket 20, `plateEntry`:** braucht eine explizite `id`; jeder Aufrufer übergibt `newId()`.
- **Paket 20, Stunde:** `hourOf('')` liefert 12, die Kopien in den Komponenten 0. Nur ersetzen, wo die Zeit nie
  leer ist.
- **Paket 21, RecipeBuilder:** `targetShares(v, target || null, 1.1)`. Bei Ziel 0 zeigt die Karte heute keine Marke.
- **Paket 21, FoodDetail:** Der Umstieg auf `Segmented` ändert das Bild (Daumen gleitet, andere Breiten). Das ist
  sichtbar, gehört also nach Welle 3 oder braucht ein neues Referenzbild mit Begründung.
- **Paket 24, Halte-Status:** `holdingStatus(s.grid, p, s.updated)`. Den ganzen `updated`-Verlauf übergeben, nicht
  `s.updated.at(-1)`.
- **Paket 26, WhatFits:** `cacheOnlineFood(food, { refresh: food.source === 'openfoodfacts' })`; die Prüfung „schon
  im Katalog?" bleibt beim Aufrufer.

### Neue Befunde für Welle 4

- **Löschmarken nach Restore** (bestätigt): `restoreBackup` behält die alten `deleted`-Marken des Geräts, wenn das
  Backup keine hat. Ein späterer Sync könnte wiederhergestellte Einträge löschen. Festgehalten in
  `portable.golden.test.ts`.
- **KI-Proxy:** Hängt der Anbieter nach den Headern, antwortet der Server mit 500 statt 504 (`upstream.text()`
  außerhalb des `try`).
- **Barcode offline:** Der Scan schickt auch ohne Netz eine Anfrage an Open Food Facts.
- **`recipeWeight`:** Ein gespeichertes Rezeptgewicht 0 ergibt Faktor 0, alle Zutaten 0 g.
- **Gewichtsgrenzen:** openGym nimmt 20 und 400 kg an, Health- und Tracker-Import lehnen genau diese Werte ab.
- **`editCurrentGoal`:** Ohne offenes Ziel ändert es trotzdem die Rate, und ein mitgegebenes Zielgewicht geht
  verloren.
- **Abbrechen hängt** (schon vor dem Refactor): In „Was passt?" und beim Etikettfoto bleibt nach „Abbrechen" der
  Ladezustand stehen, Eingabe und Foto-Knöpfe bleiben gesperrt. Fix: `settled` an `request.run` übergeben und auf
  `idle` setzen, wie in „Beschreiben". Danach Abbrechen-Tests für beide Abläufe in `e2e/ai.spec.ts`.
- **Leere Uhrzeit:** Ein Eintrag mit `time === ''` (möglich über Backup, Sync oder Seed) steht in der Zeitleiste
  unter 12:00, die Stunden-Aktionen (Bearbeiten, „Wohin?", Duplizieren, Stunde auswählen/löschen) behandeln ihn
  als 0:00. Beim Laden prüft niemand `time`.
- **`DraftNumInput`:** behält eine abgelehnte Eingabe, bis sich `initial` ändert (betrifft die Einstellungsfelder).
- **KI-Schalter:** ist nach „Alles auf diesem Gerät löschen" plus Seed aus.
- **Undo „Mahlzeit auf den Teller":** stellt den Teller von vorher her und verwirft damit auch Zeilen, die danach
  hinzukamen.
- **Undo nach asynchronem Import** (Health-CSV): der Checkpoint liegt vor dem `await`; Änderungen währenddessen
  (z. B. Sync) gehen beim Undo mit verloren.
- **Fehlerprotokoll-Undo** schreibt aus der Ansicht in IndexedDB; sauberer wäre `restoreErrorLog` in
  `store/errorLog.ts`.
- **Backup lokal speichern:** Ein Fehler beim nativen Schreiben ist eine unbehandelte Ablehnung ohne Hinweis.
- **„Später" an der Backup-Zeile:** Undo stellt `backupReminderSnoozedUntil` nicht wieder her (siehe F4).
- **Duplizieren/neues Lebensmittel:** Das Numpad öffnet sich auf der neuen Seite und verdeckt den Undo-Toast.
- **`OptionTile`-Radiogruppen:** keine Pfeiltasten, jede Kachel ist ein eigener Tab-Stopp.

### Nach Welle 4 offen

- **Ohne feste Uhr:** `e2e/a11y.spec.ts` (3 Tests) und `e2e/ai.spec.ts` (13 Tests) klicken „Log food at 18:00" ohne
  feste Uhr; in `smoke.spec.ts` sind alle umgestellt.
- **`.corrupt.<Zeit>`-Kopien** werden nie aufgeräumt; bei dauerhaft scheiterndem Schreiben könnten sie sich häufen.
- **`editEntry.ts` `entryFood`** sucht noch per exaktem Namen; `lib/ai/match.ts` hat einen eigenen Normalisierer.
- **Numpad verdeckt** auf der Lebensmittelseite „Auf den Teller" (ein Tipp auf „Fertig" nötig).
- **Ziel erreicht:** Ziel-Sheet und Ziel-Detail zeigen „–" statt „erreicht".
- **Linux-Referenzbilder** (veraltet) müssen im CI-Container neu erzeugt werden.

### R3 – Abschluss (2026-11-19)

- **Volle Prüfung auf `refactor/main`:**

  | Prüfung | Ergebnis |
  |---|---|
  | tsc | grün |
  | Biome | 0 Meldungen |
  | Vitest | 792 Tests |
  | Build | grün |
  | Playwright inkl. `visual.spec` | 123 von 123 |
  | api | 32 von 32 |

- **Benchmarks halten:** Trend-MAE 0,00096 kg mit Warmstart (Kaltstart 0,00254 kg), Expenditure-MAE 15,03 kcal,
  Update/Halten-Übereinstimmung 92,8 %.
- **Gesamt-Verifier über `main..refactor/main`:** kein BLOCKER. Die Pfade über Paketgrenzen hinweg sind
  nachverfolgt: Uhrzeit, Check-in-Entwurf, Speichersperre, Undo, KI-Einwilligung, lokaler Modus, i18n.
- **Browser** (fertiger Build, 375 px, dunkel und hell): Onboarding mit Numpad, Lebensmittel anlegen und eintragen,
  Gewicht, Check-in mit Rückgängig, Import mit Vorschau und Zusammenführen, Backup-Seite. Die Zahlen stimmen mit den
  E2E-Werten überein.
- **CLAUDE.md angepasst:** Import-Aktionen, Schritte (E2), Programm-Wochensumme (E3), Laden und Speichersperre,
  Bausteine, geloggte Tage (F10), Ziel-Datum (F9), Einstellungsdateien, KI-Modellliste und Route (E6), CSP.
  E1 (Wortlaut zum Trend-Warmstart) ist nicht freigegeben und unverändert.

### Nach R3 offen

- `store/editEntry.ts` `entryFood` sucht noch per exaktem Namen (nicht `findFoodFor`): Ein Tipp auf einen Eintrag
  kann ein Lebensmittel verfehlen, das „wie üblich" findet.
- Acht `hourOf`-Kopien (`FoodDrawer`, `TargetSheet`, `foodActions`, `entryMenu`, `Sheets` ×3, `editEntry`) sind
  seit der Uhrzeit-Normalisierung ersetzbar.
- Toter Code: `FieldError` (nur im Test genutzt), `updateLogGrams` (nur im Test genutzt), der Re-Export in
  `lib/coaching.ts:79`, der Kommentar zu `dashboardPage` in `store/selectors.ts` und `selectors.test.ts:45`.
- Sperrseite „Gespeicherte Daten exportieren": Der Rohwert enthält `syncToken` und `serverUrl`.
- „Bisherige Ziele behalten" im Check-in schreibt trotzdem den Programm-Entwurf (Wochenverteilung). Klären, ob
  das gewollt ist.
- Health „tägliches Gewicht" ändert die Tage ohne Undo; das bestand schon vor dem Refactor.
- Im Browser gesehen:
  - Das Nährwert-Raster kürzt auf Deutsch „Kohlenhydr…".
  - „Eingabe in" kürzt „Porti…".
  - Die Import-Vorschau sagt „1 Tage · 1 Einträge" statt Singular.
  - Der Schließen-Knopf im Gewichts-Sheet misst 36 × 36 px.
  - Das Gewichts-Sheet hat einen Löschen-Knopf an wechselnder Stelle.
- Dieser Plan ist im Repo und nennt offene Fehler; `SECURITY_REPORT.md` ist dagegen ausgeschlossen. Entscheiden, ob
  das so bleiben soll.

### Offen ohne Paket

- Die Linux-Referenzbilder der Screenshot-Tests (`*-linux.png`) waren schon vor dem Refactor veraltet. Mit der
  festen Zeitzone Europe/Berlin müssen sie im CI-Container neu erzeugt werden.
- `CLAUDE.md` nennt noch die Store-Aktion `importTrackerFiles` (gelöscht, E4); die Wortlaute zu E1–E3 und E6 stehen
  noch aus. Das gehört zu R3.

---

## Welle 0 – Sicherheitsnetz (nur Tests)

Kein Engine-, Sync-, Import- oder Store-Paket startet, bevor diese Welle gemergt ist. Hintergrund: Die
Benchmarks aus `CLAUDE.md` (Trend-MAE, Expenditure-MAE) stehen in `describe.skipIf(!hasSeed)` und laufen in CI
nie, weil der private Seed dort fehlt. Lokal mit Seed sind sie grün (26 von 26).

### Paket 01 – Engine-Golden-Test
- **Ziel:** Trend und Expenditure sind in CI auf den heutigen Zahlen festgenagelt.
- **Befunde:** Benchmarks laufen nie in CI. Die sechs synthetischen Expenditure-Tests lassen Schritt-Term,
  Beta-Umschaltung, `minLoggedDays` (5 gegen 6) und die Wiege-Haltregel frei. Die Benchmarks umgehen
  `deriveSeries`, den einzigen Weg, den die App nutzt. `preview.test.ts` vergleicht `previewTrend` nur mit sich
  selbst.
- **Inhalt:** Synthetische Historie (etwa 400 Tage: Lücken, Teil-Tage unter 800 kcal, Schritt-Aussetzer unter
  1000, Pause, über 35 geloggte Tage, eine Woche ohne Wiegen, Schritte abseits der Basis). Lauf durch
  `initFromDataset` → `deriveSeries`. `trendWeight`, `baseTdee`, `stepInformedTdee`, `updated` als Datei-Snapshot
  vom heutigen Code. Ein Fall mit `settings.algorithm = { rho: 7500, windowK: 21 }`. Dazu gezielte Fälle: genau 4
  und 5 geloggte Tage im 14-Tage-Fenster, Schritte über der Basis an Update-Tagen, ungeklemmtes Update vor und
  nach 35 Tagen. `preview.test.ts` prüft gegen `deriveSeries`.
- **Besitzt:** `src/lib/engine.golden.test.ts`, `src/lib/__fixtures__/engine.golden.json`, `src/lib/expenditure.test.ts`, `src/lib/preview.test.ts`
- **Nicht anfassen:** jede Datei ohne `.test.ts`, `src/lib/appState.test.ts`
- **Risiko:** niedrig (nur Tests)
- **Sichert ab:** Pakete 10, 12, F9, F10
- **Umfang:** M (etwa +250 Zeilen und ein Fixture)

### Paket 02 – Import-, Sync- und Backup-Snapshots
- **Ziel:** Ausgabe von Import, Merge und Backup ist als Ganzes festgehalten.
- **Befunde:** Import-Bereinigung (Schnitt bei über 180 Tagen Lücke, `keepEarlyData`) ist nur hinter dem
  Seed-Tor getestet. Sync hat gute Einzelfälle, aber keinen Gesamtzustand. Die Schlüsselmenge von `toPortable`
  ist nirgends festgehalten.
- **Inhalt:** Synthetischer `buildDataset`-Test (Wiegen im März 2023, dann täglich ab 2024-04-10, mit und ohne
  `keepEarlyData`, Teil-Tag, 400 Schritte). Datei-Snapshot des ganzen `ImportedDataset` für die vorhandenen
  synthetischen Arbeitsmappen und CSVs. Ein Zwei-Geräte-Szenario durch `mergeStates`. Genaue Schlüsselmenge von
  `toPortable(data)` und dessen `settings`. Rundlauf `exportBackup` → `restoreBackup`.
- **Besitzt:** `src/lib/importer.test.ts`, `src/lib/trackerImport.test.ts`, `src/lib/syncMerge.test.ts`, `src/lib/portable.golden.test.ts`
- **Nicht anfassen:** jede Datei ohne `.test.ts`, `src/lib/appState.test.ts`
- **Risiko:** niedrig
- **Sichert ab:** Pakete 11, 12, F5, F12
- **Umfang:** M (etwa +200 Zeilen und Snapshots)

### Paket 03 – Regel-Wächter
- **Ziel:** Die harten Design-Regeln und die zweite CSP-Kopie sind durch Tests gedeckt.
- **Befunde:** Kein Test verhindert Hex, `rgb()`, `color-mix`, Rot, `confirm()` oder `type="number"` in
  Komponenten und Views. Die CSP steht zweimal von Hand da (`frontend/csp.ts` und das Header-Template) und weicht
  schon ab (`manifest-src 'self'`).
- **Inhalt:** Neuer Vitest-Test über `src/components/**` und `src/views/**`. Tailwind-Palettennamen
  (`bg-black`, `ring-carbs` als Fokus) kommen mit einer Ausnahmeliste der drei bekannten Stellen hinein; Paket 32
  leert die Liste. Ein Testfall vergleicht das Template mit `buildCsp(...)` plus `frame-ancestors 'none'`;
  `manifest-src 'self'` fliegt aus dem Template.
- **Besitzt:** `src/designRules.test.ts`, `src/csp.test.ts`, `web/security-headers.inc.template`
- **Nicht anfassen:** `frontend/csp.ts`, `frontend/vite.config.ts`
- **Risiko:** niedrig (Template: eine redundante Direktive weniger)
- **Sichert ab:** Wellen 2 und 3
- **Umfang:** S (etwa +80 Zeilen)

### Paket 04 – E2E-Netz
- **Ziel:** E2E-Tests fahren den echten Eingabeweg, erreichen kein fremdes Netz und überleben einen
  verhaltensgleichen Umbau.
- **Befunde:**
  - Zahlenfelder werden fast überall mit `fill()` gesetzt; der Numpad-Weg wird nur an einer Stelle getippt. Der
    Onboarding-Fehler aus `00ee195` blieb deshalb unbemerkt und hat bis heute keinen Test.
  - `fixtures.ts` fängt nur `/chat/completions` ab, nicht `GET …/models` und nicht Open Food Facts.
    `smoke.spec.ts:605` hebt mit `unrouteAll()` auch diesen Wächter auf.
  - `smoke.spec.ts:306` nimmt jeden nativen Dialog an; ein zurückgekehrtes `confirm()` fiele nicht auf.
  - Kein E2E-Test prüft eine berechnete Zahl; die Screenshot-Toleranz von 1 % verdeckt Zahlenänderungen.
  - Selektoren hängen an Markup (`.grid-cols-7`, `main .divide-y button`, `li li`, `xpath=../..`, feste
    `rgb(...)`-Werte).
  - IndexedDB-Schreiben und -Lesen, Touch-Gesten und Barcode-Eingabe sind mehrfach kopiert.
  - Datumshelfer mischen UTC und lokale Zeit; keine feste Zeitzone.
  - „Mehr laden" der Online-Suche hat keinen Test.
- **Inhalt:** Helfer `typeOnPad`, `writeState`, `readState`, `swipe`, `longPress`, `scanBarcode`, `localIso` in
  `fixtures.ts`. Wächter für `**/models`, für `world.openfoodfacts.org/**` und für native Dialoge. `typeOnPad` in
  Onboarding (metrisch und imperial), Schnelleintrag, Gewicht, manuelle Ziele, Algorithmus-Fenster. Exakte
  Zahlen für die vier Onboarding-Ziele und die Übersichts-Kacheln beim festen Seed. Rollen, Namen oder
  `data-testid` statt Markup-Selektoren. Ein Test für „Mehr laden". Feste Zeitzone.
- **Besitzt:** `e2e/fixtures.ts`, `e2e/smoke.spec.ts`, `e2e/a11y.spec.ts`, `frontend/playwright.config.ts`
- **Darf zusätzlich:** in `src/views/**` und `src/components/**` ausschließlich `data-testid`-Attribute ergänzen
  (kein anderes Paket dieser Welle liegt dort).
- **Nicht anfassen:** `e2e/ai.spec.ts`, `e2e/visual.spec.ts`, jede Logik in `src/`
- **Risiko:** niedrig bis mittel (Tests werden langsamer; die neuen Wächter können Tests aufdecken, die heute
  das echte Netz erreichen)
- **Sichert ab:** Wellen 2–4
- **Umfang:** L (etwa 300 geänderte Zeilen)

### Paket 05 – Store-Tests
- **Ziel:** Schreibende Store-Aktionen und `undoableLog` haben Unit-Tests.
- **Befunde:** Ohne Test: `importDataset`, `setFoodLogPortion`, `saveMeal`, `deleteMeal`, `editGoal`. Von
  `undo.ts` ist nur `undoable` getestet. Zwei Undo-Tests stehen im falschen `describe`.
- **Besitzt:** `src/store/useStore.test.ts`, `src/store/undo.test.ts`
- **Nicht anfassen:** jede Datei ohne `.test.ts`
- **Risiko:** niedrig
- **Sichert ab:** Pakete 12, F1, F11
- **Umfang:** S (etwa +120 Zeilen)

### Paket 06 – Server-Tests
- **Ziel:** Die Fehlerwege des KI-Proxys sind getestet, bevor er zusammengelegt wird.
- **Befunde:** Ohne Test: Anbieter nicht erreichbar (502), Zeitüberschreitung (504), `AI_MODEL` mit ungültigem
  Body (400), Pfad mit Schrägstrich am Ende, zwei gleichzeitige POSTs.
- **Besitzt:** `api/server.test.js`
- **Nicht anfassen:** `api/server.js`
- **Risiko:** niedrig
- **Sichert ab:** Paket 14
- **Umfang:** S (etwa +70 Zeilen)

### Paket 07 – Android-E2E an den Stand anpassen
- **Ziel:** Die Android-Spec passt wieder zur heutigen Oberfläche.
- **Befunde:** Laut Scout suchen vier Stellen nach Namen, die es nicht mehr gibt (`Log`, `Quick Add` als Tab,
  `Log \d+ kcal`, Appearance als Auswahlliste). Ungeprüft: Der Worker bestätigt das zuerst am Quelltext und am
  letzten CI-Lauf.
- **Besitzt:** `e2e-android/app.spec.ts`
- **Nicht anfassen:** `frontend/android/**`
- **Risiko:** niedrig, aber nur in CI mit Emulator prüfbar
- **Umfang:** S

### Paket 08 – Fehlende Tests für Nährwert-Rechnung
- **Ziel:** Jede Funktion in `lib/`, die Nährwerte berechnet, hat einen direkten Test (Regel aus `CLAUDE.md` §1).
- **Befunde:** Kein Test ruft diese Funktionen beim Namen: `nutrientsForGrams`, `recipeWeight`, `scaleMicros`,
  `isGramEditable`, `updateLog`, `logsByDate` (`foodLog.ts`), `mergeRefreshedFood` (`foodEdits.ts`),
  `nutritionTotals` (`healthWrite.ts`), `entryNutrient` (`nutrients.ts`), `byTime` (`weighIns.ts`), `findFoods`
  (`ai/match.ts`), `catalogFood` und `estimatedFood` (`ai/newFoods.ts`). Der Worker prüft zuerst, was indirekt
  schon gedeckt ist.
- **Besitzt:** `src/lib/foodLog.test.ts`, `src/lib/foodEdits.test.ts`, `src/lib/healthWrite.test.ts`, `src/lib/nutrients.test.ts`, `src/lib/weighIns.test.ts`, `src/lib/ai/match.test.ts`, `src/lib/ai/newFoods.test.ts`
- **Nicht anfassen:** jede Datei ohne `.test.ts`
- **Risiko:** niedrig
- **Sichert ab:** Pakete 11, 13, F12
- **Umfang:** S (etwa +120 Zeilen)

---

## Welle 1 – lib, Zustand, Server, Ränder, Bausteine (verhaltensgleich)

Voraussetzung: Welle 0 gemergt.

### Paket 10 – Kalender, Engine-Ränder, toter lib-Code
- **Ziel:** Eine Stelle für Wochentag und Tagesdifferenz; die Schritt-Schwelle nur aus `cleaning.ts`; toter
  Code weg.
- **Befunde:**
  - Wochentag ab Montag in sieben Kopien (`program.ts:48`, `insights.ts:36`, `analytics.ts:108`,
    `metrics.ts:89,102`, `weekSummary.ts:83`, `reminders.ts:44`).
  - Tagesdifferenz ohne `daysBetween` (`format.ts:134`, `metrics.ts:40`, `weekSummary.ts:86`).
  - Schwelle 1000 Schritte von Hand (`coaching.ts:162`, `expenditure.ts:81-84`).
  - `coaching.ts:94` rechnet `kgPerWeek` selbst.
  - Tote Exporte: `cleanDays`, `weeklyTargets`, `projectionLine`, `waterFraction`, `change`.
  - `analytics.test.ts:66` vergleicht einen Wert mit sich selbst; Ziel-Phasen-Tests stehen in
    `insights.test.ts` statt in `checkIn.test.ts`.
  - Falsche Kommentare (`progress.ts:28-31`, Import `'../lib/format'` in `coaching.ts:1`).
- **Nach Entscheidung:** E2 → `baselineSteps()` löschen. E3 → Testfall `highDayOffsets([0,2,4], 250)` in
  `program.test.ts`, der den heutigen Wert festhält.
- **Legt für Welle 2 an (mit Test):** `avgOf` in `insights.ts`, `dominantMacro` in `metrics.ts`,
  `bodyComposition` in `insights.ts`, `fmtAmount` und `errorText` in `format.ts`, optionales Null-Zeichen für
  `signed`, optionaler Parameter `canUpdate` für `holdingStatus`, „Ziel am Wochenende" aus `WeeklyReport` als
  Funktion in `coaching.ts`.
- **Besitzt:** `src/lib/dates.ts`, `src/lib/dates.test.ts`, `src/lib/program.ts`, `src/lib/program.test.ts`, `src/lib/insights.ts`, `src/lib/insights.test.ts`, `src/lib/analytics.ts`, `src/lib/analytics.test.ts`, `src/lib/metrics.ts`, `src/lib/metrics.test.ts`, `src/lib/weekSummary.ts`, `src/lib/weekSummary.test.ts`, `src/lib/reminders.ts`, `src/lib/reminders.test.ts`, `src/lib/format.ts`, `src/lib/format.test.ts`, `src/lib/coaching.ts`, `src/lib/coaching.test.ts`, `src/lib/goalPlan.ts`, `src/lib/goalPlan.test.ts`, `src/lib/cleaning.ts`, `src/lib/cleaning.test.ts`, `src/lib/expenditure.ts`, `src/lib/coachedProgram.ts`, `src/lib/coachedProgram.test.ts`, `src/lib/water.ts`, `src/lib/water.test.ts`, `src/lib/progress.ts`, `src/lib/checkIn.test.ts`
- **Nicht anfassen:** `src/lib/weightTrend.ts`, `src/lib/appState.ts`, `src/lib/expenditure.test.ts`, alle Views und Komponenten
- **Risiko:** hoch wegen `expenditure.ts`. Der Snapshot aus Paket 01 muss ohne Aktualisierung grün bleiben;
  lokal zusätzlich die Seed-Benchmarks.
- **Sichert ab:** Paket 01, vorhandene Tests der genannten Dateien
- **Umfang:** M (etwa −120 Zeilen netto)

### Paket 11 – Lebensmittel, Katalog, Import
- **Ziel:** Nährwert-Skalierung und Summen an einer Stelle; Rechnen aus Komponenten hat ein Zuhause in `lib/`.
- **Befunde:**
  - `foodLog.ts`: `entryFromFood` rechnet nach, was `foodAtGrams` liefert; `scaleEntry` kopiert `scaleMicros`;
    das leere Nährwert-Objekt steht dreimal da.
  - `trackerImport.ts:141-153` kopiert `sumNutrients` samt Rundung.
  - Konstanten von Hand: lb→kg (`trackerImport.ts:17`, `opengym.ts:101`), kJ (`openFoodFacts.ts:77`), 20–400 kg
    (`healthImport.ts:92`, `trackerImport.ts:90`, `opengym.ts:102`).
  - Tot: `removeFoods`, vier ungenutzte openGym-Typen.
  - `suggestions.ts:45` rechnet Tage selbst.
  - `store/usualMeal.ts:37-51` wandelt Einträge in Mengen um (Fachlogik im Store, ohne Test).
- **Legt für Welle 2 an (mit Test):** in `foodLog.ts` `plateGrams`, `itemNutrients`, `plateNutrients`,
  `itemValid`, `plateEntry`, `prefillFromEntry`, `convertAmount`, `caloriesFromInput(typed, p, c, f, { round })`,
  `restoreItems`, `unitText`; in `numpad.ts` `isExpression` und `resolveExpression`; `hourOf` nimmt auch
  `null` und `undefined`. `usualItems` wandert nach `suggestions.ts`.
- **Besitzt:** `src/lib/foodLog.ts`, `src/lib/foodLog.test.ts`, `src/lib/meals.ts`, `src/lib/meals.test.ts`, `src/lib/suggestions.ts`, `src/lib/suggestions.test.ts`, `src/lib/foodEdits.ts`, `src/lib/foodEdits.test.ts`, `src/lib/trackerImport.ts`, `src/lib/openFoodFacts.ts`, `src/lib/opengym.ts`, `src/lib/opengym.test.ts`, `src/lib/healthImport.ts`, `src/lib/units.ts`, `src/lib/numpad.ts`, `src/lib/numpad.test.ts`, `src/store/usualMeal.ts`
- **Nicht anfassen:** `src/lib/importer.ts`, `src/lib/importMerge.ts`, `src/lib/csvExport.ts`, `src/lib/trackerImport.test.ts`, `src/store/useStore.ts`, alle Views und Komponenten
- **Risiko:** hoch wegen Import. Die Snapshots aus Paket 02 müssen ohne Aktualisierung grün bleiben.
- **Sichert ab:** Paket 02, `foodLog.test.ts`, `opengym.test.ts`, `e2e/smoke.spec.ts` (Logger, „wie üblich")
- **Umfang:** M (etwa +150 Zeilen neue Funktionen und Tests, −80 Zeilen Doppelungen)

### Paket 12 – Zustand und Sync
- **Ziel:** Kein quadratischer Merge; die Datenschlüssel stehen einmal da; Fachlogik raus aus dem Store.
- **Befunde:**
  - `syncMerge.ts:69-72` baut die ID-Karten in jeder Schleifenrunde neu (bei 4.000 Einträgen etwa 12.000
    Karten je Merge). Von zwei Scouts gefunden.
  - `selectData` (`useStore.ts:106-145`) wiederholt `DATA_KEYS` von Hand; ein neues Feld, das dort fehlt, wird
    still nicht gespeichert.
  - `updateSettings` (`useStore.ts:234-240`) entscheidet im Store, ob ein Patch `updatedAt` erhöht.
  - Health-Import (`store/health.ts:100-104,128-132`) schreibt am Store vorbei und bei jedem App-Resume den
    ganzen Zustand neu, weil der Vergleich `r.data === selectData(s)` nie zutrifft.
  - Tot: `updateFoodLogGrams`, `hasNutritionWritePermission`, Einstellungsfelder `introSeen` und
    `dashboardPage`.
  - „Backup erledigt" dreimal (`backup.ts:14-17,24-28`, `autoBackup.ts:48-50`).
  - Tagesziele dreimal (`selectors.ts:101-112`, `widget.ts:31-32`); Datum ohne `formatDate`
    (`selectors.ts:90`).
  - Die Rücksetzliste des Loggers zweimal (`useUI.ts:258-272,279-291`).
  - Zwei Attrappen des Sync-Servers in `api.test.ts`.
  - Falsche Kommentare (`api.ts:11-12,123`, `boot.ts:32`, `undo.ts:7`, `useUI.ts:68`).
- **Inhalt:** Karten einmal bauen. `pickData` in `appState.ts`, `selectData = pickData`. `applySettings` in
  `appState.ts` mit drei Tests. Store-Aktionen `mergeHealth` und `mergeHealthWorkouts`, die bei „nichts
  geändert" nichts schreiben, mit Test. `backupJson` und `markBackedUp`. `selectDayTargets`.
  `DRAWER_PAGES_CLOSED`.
- **Nach Entscheidung:** E4 → `importTrackerFiles` samt Test löschen.
- **Zwei kleine Wirkungen, die kein reiner Umzug sind:** Der Health-Merge läuft danach durch den normalen
  Schreibweg des Stores (bisher daran vorbei) und schreibt bei „nichts geändert" nicht mehr. Ein altes
  `dashboardPage` in einem alten Backup reist künftig mit, weil das Feld nicht mehr als gerätelokal geführt wird;
  niemand liest es.
- **Besitzt:** `src/lib/syncMerge.ts`, `src/lib/appState.ts`, `src/lib/appState.test.ts`, `src/store/useStore.ts`, `src/store/useStore.test.ts`, `src/store/health.ts`, `src/store/healthWrite.ts`, `src/store/backup.ts`, `src/store/autoBackup.ts`, `src/store/selectors.ts`, `src/store/widget.ts`, `src/store/useUI.ts`, `src/store/undo.ts`, `src/store/boot.ts`, `src/lib/api.ts`, `src/lib/api.test.ts`
- **Nicht anfassen:** `src/lib/migrations.ts`, `src/lib/syncMerge.test.ts`, `src/store/usualMeal.ts`, alle Views und Komponenten
- **Risiko:** hoch (Sync, Persistenz). Snapshots aus Paket 02 und die Store-Tests aus Paket 05 müssen grün
  bleiben. Der Health-Teil läuft nur in der Android-App.
- **Sichert ab:** Pakete 02 und 05, `syncMerge.test.ts`, `api.test.ts`, `boot.test.ts`
- **Umfang:** M (etwa −90 Zeilen netto)

### Paket 13 – KI: lib und Plattform
- **Ziel:** Grenzen und Einheiten stehen einmal; ein Weg zur Anbieter-Adresse; ungenutzte Optionen weg.
- **Befunde:**
  - `prompts.ts`: Der Sprach-Prompt ist fast eine Kopie des Text-Prompts; Grenzen („up to four", „at most two")
    und die Einheitenliste stehen von Hand im Text statt aus `validate.ts` und `schemas.ts`.
  - Adresse und Token der Server-Route werden zweimal gebaut (`listModels.ts:14-21`,
    `openaiCompatible.ts:65-69`, dazu `index.ts:62-65`).
  - Tot: `ctx.feature`, der Standardwert `feature = 'describe'`, `CHEAP_AI_MODEL`, der Parameter `model` von
    `aiModel`, die doppelte Schlüssel-Prüfung, der Zweig `small` in `dayPlan.ts`, ungenutzte Parameter von
    `toJpegBase64`, rund zehn Exporte, die nur die eigene Datei nutzt.
  - `run.ts:52-61`: Validator-Auswahl als fünffach verschachtelter Ausdruck.
  - Dieselben Typen für Rest und Ziele fünfmal.
  - Kommentare: `schemas.ts:4`, `run.ts:9`.
- **Legt für Welle 2 an (mit Test):** `restOf(targets, eaten)` in `quick.ts`.
- **Bedingung:** Die erzeugten Prompt-Texte bleiben Zeichen für Zeichen gleich (`prompts.test.ts`).
- **Besitzt:** `src/lib/ai/`, `src/platform/ai/`, `src/platform/recorder.ts`, `src/platform/image.ts`
- **Nicht anfassen:** `src/components/ai/**`, `src/views/settings/AiSettings.tsx`, `src/platform/secrets.ts`, `e2e/ai.spec.ts`
- **Risiko:** niedrig bis mittel (`e2e/ai.spec.ts` fängt alle Anbieter-Aufrufe ab und prüft Anfragen)
- **Sichert ab:** Tests in `src/lib/ai/`, `openaiCompatible.test.ts`, `run.test.ts`, `e2e/ai.spec.ts`
- **Umfang:** M (etwa −120 Zeilen)

### Paket 14 – Server
- **Ziel:** Ein Weiterleitungsweg für beide KI-Routen.
- **Befunde:** `forwardAiModels` (`server.js:220-231`) und `forwardAi` (`:255-268`) wiederholen Abruf,
  Fehlerzuordnung und Durchreichen. Die Pfadprüfungen stehen dreimal. Der Kopfkommentar nennt die Route
  `GET /api/ai/v1/models` nicht.
- **Besitzt:** `api/server.js`
- **Nicht anfassen:** `api/server.test.js`
- **Risiko:** niedrig (nach Paket 06 sind 502, 504 und 400 getestet)
- **Sichert ab:** `api/server.test.js`
- **Umfang:** S (etwa −20 Zeilen)

### Paket 15 – Ränder und Konfiguration
- **Ziel:** Weniger Handkopien in Konfiguration und Plattform-Schicht.
- **Befunde:**
  - Download und „in Dokumente speichern" je zweimal (`platform/index.ts:70-73,95-108`,
    `platform/localFiles.ts:12-21`).
  - `saveFileLocally` liefert nie `null`, verspricht es aber; `shareFile` hat einen nie übergebenen Parameter.
  - Die dunkle Hintergrundfarbe steht in neun Dateien. Lösung hier: `THEME_BG` in `lib/theme.ts` bleibt die eine
    TypeScript-Quelle und wird in `vite.config.ts`, `capacitor.config.ts` und `pwa-assets.config.ts` importiert.
    `THEME_CHOICES` ist tot.
  - `vite.config.ts`: ungenutzter Export `CSP`, drei Optionen mit Standardwert.
  - `tsc -b` prüft weder E2E-Specs noch Playwright- und Capacitor-Konfiguration.
  - `docker-compose.dev.yml` wiederholt die Polling-Variablen dreimal.
  - Dependabot beobachtet npm in `api/`, das keine Abhängigkeiten hat.
  - `data_raw/**` doppelt in `.gitignore` und `.dockerignore`.
  - Icon-Skripte nennen einen Befehl, der nicht installiert ist.
  - Android-Vorlagenreste: zwei Beispieltests (einer prüft den falschen Paketnamen), das ungenutzte
    google-services-Plugin, ein leerer ProGuard-Text. Ungeprüft: ob Capacitor `custom_url_scheme` liest.
- **Besitzt:** `frontend/vite.config.ts`, `frontend/capacitor.config.ts`, `frontend/pwa-assets.config.ts`, `frontend/tsconfig.node.json`, `frontend/scripts/`, `src/lib/theme.ts`, `src/platform/index.ts`, `src/platform/localFiles.ts`, `docker-compose.dev.yml`, `.github/dependabot.yml`, `.gitignore`, `.dockerignore`, `frontend/android/`
- **Nicht anfassen:** `src/store/backup.ts`, `src/store/autoBackup.ts`, `src/views/Settings.tsx` (deren tote
  `null`-Prüfungen räumt Paket 32 ab), `frontend/android/app/src/main/AndroidManifest.xml`, `scripts/prepare_seed.py`
- **Risiko:** niedrig bis mittel. Der Android-Teil ist nur in CI prüfbar (`assembleDebug`, `assembleRelease`).
  `dist/sw.js` vor und nach dem Umbau vergleichen.
- **Sichert ab:** `npm run build`, `e2e/smoke.spec.ts` (Offline), CI-Android-Build
- **Umfang:** M (etwa −100 Zeilen)

### Paket 16 – Gemeinsame Bausteine anlegen
- **Ziel:** Die Bausteine, die Welle 2 an mehreren Stellen einsetzt, existieren vorher.
- **Inhalt:**
  - `ProgressBar` (Anteil, Farbe, optionale Zielmarke, Skala als Parameter, damit jede Stelle ihr heutiges Bild
    behält) für sechs handgebaute Balken und drei Zielbalken.
  - `DiscardSheet` in `ConfirmSheet.tsx` für vier gleiche „Änderungen verwerfen?".
  - `NameForm` für das dreimal geschriebene Namensfeld.
  - `FieldLabel` und `FieldError` für die doppelten Formular-Beschriftungen und Fehlerzeilen.
  - `ListRow` bekommt einen optionalen Steuer-Platz; Icon und Pfeil werden optional.
  - `Segmented` bekommt `disabled` je Option und einen Namen.
  - `cacheOnlineFood(food)` für das dreimal kopierte „Online-Treffer in den Katalog legen und per Barcode
    wiederfinden".
- **Besitzt:** `src/components/ui/ProgressBar.tsx`, `src/components/ui/NameForm.tsx`, `src/components/ui/FieldLabel.tsx`, `src/components/ui/ListRow.tsx`, `src/components/Segmented.tsx`, `src/components/ConfirmSheet.tsx`, `src/components/drawer/onlineFood.ts`
- **Nicht anfassen:** jede Stelle, die die Bausteine später nutzt; `src/index.css`
- **Risiko:** niedrig (`ListRow` und `Segmented` nur additiv)
- **Sichert ab:** `e2e/a11y.spec.ts`, `e2e/visual.spec.ts`
- **Umfang:** S bis M (etwa +160 Zeilen, die Welle 2 mehrfach einspart)

### Paket 17 – Seed-Skript angleichen (nur nach Entscheidung E5)
- **Ziel:** Das lokale Seed-Skript liefert denselben Datensatz wie der Browser-Import.
- **Befunde:** `scripts/prepare_seed.py` weicht ab: keine Excel-Seriendaten und kein Datumsfenster (`:73-86`),
  Ende nicht an heute begrenzt (`:178`), Zeilen nach dem Ende bleiben (`:217`), leere Portionsgröße bleibt `""`
  (`:233,259`), `nan` und `inf` werden als Zahl angenommen (`:89-95`).
- **Besitzt:** `scripts/prepare_seed.py`
- **Nicht anfassen:** `src/lib/importer.ts`, `src/lib/importer.test.ts`
- **Risiko:** mittel. Die Benchmarks laufen auf der Ausgabe des Skripts. Nur lokal mit `data_raw/` prüfbar
  (Test „browser importer ≡ prepare_seed.py").
- **Umfang:** S

---

## Welle 2 – Oberfläche umstellen (verhaltensgleich, keine neuen Texte)

Voraussetzung: Welle 1 gemergt. Jede Datei hier hat genau einen Besitzer, der alle A-Befunde dieser Datei
erledigt. `e2e/visual.spec.ts` muss ohne neue Referenzbilder grün bleiben.

### Paket 20 – Logger
- **Ziel:** Der Logger rechnet nicht mehr selbst und hat eine Seitentabelle statt drei Ketten.
- **Befunde:**
  - `plateActions.ts:20-36` und `foodActions.ts:99-120` enthalten Rechenlogik ohne Test → auf `lib/foodLog`
    umstellen, Originale löschen.
  - Stunde aus Uhrzeit sechsmal von Hand (`FoodDrawer.tsx:48`, `TargetSheet.tsx:14`, `entryMenu.ts:15`,
    `foodActions.ts:125`, `store/editEntry.ts:21`) → `hourOf`. Achtung: Bei leerer Zeit liefern die Kopien 0,
    `hourOf` liefert 12. Nur ersetzen, wo eine leere Zeit nicht vorkommen kann; sonst den heutigen Rückfall
    behalten.
  - `FoodDrawer.tsx:254-290,325-332`: Seite, Zurück-Ziel und Fußzeile in drei verschachtelten Ketten → eine
    Tabelle.
  - Barcode-Formular zweimal (`BarcodeScanner.tsx:53-72,183-201`); Eigenschaft `paused` ist tot.
  - `DiscardSheet`, `NameForm`, `cacheOnlineFood` einsetzen.
  - „+/✓"-Knopf viermal in `CatalogSearch.tsx` → ein lokaler Baustein.
  - Tot: Re-Export `Plate.tsx:14`, Typ-Alias `QuickAdd.tsx:9`, leere `onAdd`/`onLog` (`FoodDrawer.tsx:387,428`).
  - `QuickAdd.tsx:27-29` → `caloriesFromInput` ohne Rundung.
- **Besitzt:** `src/components/FoodDrawer.tsx`, `src/components/drawer/CatalogSearch.tsx`, `src/components/drawer/Plate.tsx`, `src/components/drawer/plateActions.ts`, `src/components/drawer/foodActions.ts`, `src/components/drawer/QuickAdd.tsx`, `src/components/drawer/TimeChip.tsx`, `src/components/drawer/MealDetail.tsx`, `src/components/BarcodeScanner.tsx`, `src/components/TargetSheet.tsx`, `src/components/entryMenu.ts`, `src/store/editEntry.ts`
- **Nicht anfassen:** `src/components/drawer/FoodDetail.tsx` (Paket 21), `src/components/Sheets.tsx`, `src/components/ai/**`, `src/i18n/de.ts`, `e2e/**`
- **Risiko:** mittel (jeder Logger-Weg läuft durch `FoodDrawer.tsx`)
- **Sichert ab:** `e2e/smoke.spec.ts` (Logger, Teller, Scan), `e2e/a11y.spec.ts`
- **Umfang:** M (etwa −150 Zeilen)

### Paket 21 – Lebensmittelseiten und Eingabe
- **Ziel:** Lebensmittelseite, Editor und Rezept teilen Felder und Rechnung.
- **Befunde:**
  - Rechnen ohne Test: `AmountField.tsx:16-20`, `OperatorKeys.tsx:6,57-61`, `RecipeBuilder.tsx:21-38`,
    `FoodEditor.tsx:126-129,152-154`, `FoodDetail.tsx:185-210` (letzte Uhrzeit, Summe von Hand),
    `NutrientBreakdown.tsx:66` → auf `lib/` umstellen.
  - „Getippte Energie, sonst 4P + 4C + 9F": `FoodEditor.tsx:123-125`, `FoodCustomize.tsx:91,132` →
    `caloriesFromInput`.
  - Das Nährwert-Raster pro 100 g zweimal (`FoodEditor.tsx:193-198`, `FoodCustomize.tsx:92-117`) → ein lokaler
    Baustein; die Reihenfolge der Felder bleibt je Stelle wie heute.
  - `unitText` dreimal; `FieldLabel` zweimal; Segment-Umschalter in `FoodDetail.tsx:305-323` von Hand →
    `Segmented`.
  - Zielbalken von Hand in `NutrientBreakdown.tsx:32-37` und `RecipeBuilder.tsx:77-80` → `ProgressBar` mit
    der heutigen Skala.
  - `NumpadPad.tsx:46-47,61` zeigt „= Ergebnis" selbst → `ExpressionResult`. Die abweichende Erkennung von „x"
    bleibt in diesem Paket, wie sie ist.
  - Tot und Kommentare: `FoodAction.pressed`, doppelter Kommentar `FoodDetail.tsx:196-197`, Typ mitten in den
    Importen, und der Kommentar `FoodDetail.tsx:67`, der gegen die Projektregel zu Verweisen auf andere Apps
    verstößt.
  - `OpenGymImportSheet.tsx:107`: Fehlerkasten von Hand → `Notice` (nur wenn das Bild gleich bleibt).
- **Besitzt:** `src/components/drawer/FoodDetail.tsx`, `src/components/drawer/FoodCustomize.tsx`, `src/components/drawer/FoodEditor.tsx`, `src/components/drawer/RecipeBuilder.tsx`, `src/components/drawer/NutrientBreakdown.tsx`, `src/components/drawer/OperatorKeys.tsx`, `src/components/drawer/OpenGymImportSheet.tsx`, `src/components/NumpadPad.tsx`, `src/components/AmountField.tsx`
- **Nicht anfassen:** `src/components/Numpad.tsx`, `src/views/Nutrients.tsx` (Paket 24 lässt dort den Re-Export stehen), `src/i18n/de.ts`, `e2e/**`
- **Risiko:** mittel (`smoke.spec.ts` füllt diese Felder über ihre Beschriftung)
- **Sichert ab:** `e2e/smoke.spec.ts`, neue lib-Tests aus Paket 11
- **Umfang:** M (etwa −130 Zeilen)

### Paket 22 – Übersicht, Journal, Diagramme
- **Ziel:** Ein Diagramm-Gerüst, ein Balken, keine Rechnung in Übersicht und Journal.
- **Befunde:**
  - Diagramm-Gerüst dreimal (`charts.tsx:188-258`, `BarCharts.tsx:9,59-229`): Raster, Achsen, Zeiger,
    Leerzustand; `WeekList.tsx:173-185` kopiert `useAppear`.
  - 4/9/4 von Hand: `Dashboard.tsx:307-310` (rechnet das Maximum zudem je Balken neu),
    `foodlog/EntryCard.tsx:15-17` → `macroKcal`, `dominantMacro`.
  - Mittelwerte und Körperfett-Reihe in `Dashboard.tsx:136-145` → `avgOf`, `bodyComposition`. Der mittlere
    Saldo bleibt ungerundet wie heute.
  - Balken von Hand: `Dashboard.tsx:70-82`, `DashboardPages.tsx:121-136`, `foodlog/MacroSummary.tsx:12-21`,
    `foodlog/DayPill.tsx:33-35` → `ProgressBar`.
  - `Sheets.tsx`: Schwelle `1000` von Hand (`:104,113`), ±-Tasten von Hand (`:194-225`), Stunde von Hand
    (`:307,467,471`), `DiscardSheet`, `NameForm`.
  - `WeeklyReport.tsx:20-25` rechnet das Ziel am Wochenende → Funktion aus Paket 10.
  - Tot: Eigenschaft `dots` der Sparkline samt vier Übergaben, fünf Icons ohne Aufrufer, ungenutzte Felder in
    `WeekList.tsx:20-24`, das immer gesetzte `date` in `DashboardPages.tsx:143`.
  - Kommentare: `WeekList.tsx:143-145`, `DetailStack.tsx:10`.
- **Besitzt:** `src/components/Sheets.tsx`, `src/components/TodayCard.tsx`, `src/components/WeeklyReport.tsx`, `src/components/WeekList.tsx`, `src/components/charts.tsx`, `src/components/BarCharts.tsx`, `src/components/DetailStack.tsx`, `src/components/icons.tsx`, `src/views/Dashboard.tsx`, `src/views/DashboardPages.tsx`, `src/views/FoodLog.tsx`, `src/views/foodlog/`
- **Nicht anfassen:** `src/components/WeightRuler.tsx`, `src/views/Details.tsx`, `src/i18n/de.ts`, `e2e/**`
- **Risiko:** mittel (Diagramme; `visual.spec.ts` und die Test-IDs `chart-target`, `bar-target`,
  `waterfall-tip`). `icons.tsx` hat der Scout nur teilweise gelesen: jedes Icon vor dem Löschen per Suche prüfen.
- **Sichert ab:** `e2e/visual.spec.ts`, `e2e/smoke.spec.ts`
- **Umfang:** L (etwa −200 Zeilen)

### Paket 23 – Plan und Onboarding
- **Ziel:** Ziele werden an einer Stelle zusammengesetzt; Onboarding nutzt die Bausteine des Plans.
- **Befunde:**
  - Dieselbe Eingabe für `computeCoachedTargets` in fünf Views von Hand (`CheckInSheet.tsx:31`,
    `DietBreakSheet.tsx:27`, `GoalSheet.tsx:86`, `ProgramSheet.tsx:65`, `Onboarding.tsx:137`) → ein Helfer
    `coachedTargetsFor` in `lib/checkIn.ts` mit Test. Die Vorschau im Check-in rechnet dabei weiter wie heute;
    die Abweichung in der Diätpause ist Paket F3.
  - Programm-Versätze neu gebaut (`Strategy.tsx:88`, `CheckInSheet.tsx:47`), obwohl `lib/program.ts:53` das tut.
  - `(rate/100)*weight` von Hand (`Strategy.tsx:62`, `Onboarding.tsx:270`) → `kgPerWeek`.
  - Onboarding baut Regler, Prozent-Text und das Vierer-Raster der Ziele neu (`Onboarding.tsx:384-446`),
    obwohl `strategy/shared.tsx` sie hat.
  - „Entwurf tippen, beim Verlassen übernehmen" dreimal (`GoalSheet.tsx:27-51,176-192`) → `DraftNumInput`.
  - Zieltyp-Knöpfe in `GoalSheet.tsx:148-154` von Hand → `OptionTile`.
  - lb→kg-Rundung zweimal (`Onboarding.tsx:99,109`).
  - Tot: `num(_key, v)` in `CheckInSheet.tsx:69`; der Datums-Trick für Wochentage (`ProgramSheet.tsx:210`).
  - `strategy/shared.tsx:13` rechnet 4/9/4 → `macroKcal`.
- **Besitzt:** `src/views/Strategy.tsx`, `src/views/strategy/`, `src/views/Onboarding.tsx`, `src/lib/checkIn.ts`, `src/lib/checkIn.test.ts`
- **Nicht anfassen:** `src/lib/program.ts`, `src/lib/coachedProgram.ts`, `src/i18n/de.ts`, `e2e/**`
- **Risiko:** mittel (Ziel-Rechnung; `DraftNumInput` in `GoalSheet`)
- **Sichert ab:** `checkIn.test.ts`, `coachedProgram.test.ts`, `e2e/smoke.spec.ts` (Onboarding, Check-in,
  Ziel, manuelle Ziele), die exakten Zahlen aus Paket 04
- **Umfang:** M (etwa −140 Zeilen)

### Paket 24 – Detail-Screens und Datenverwaltung
- **Ziel:** Detail-Screens teilen ihr Gerüst aus einer Datei; keine Rechnung in den Views.
- **Befunde:**
  - `Details.tsx` exportiert das gemeinsame Gerüst (`Screen`, `Header`, `ChartControls`, `useBuckets`, …) und
    wird dafür von `Body.tsx`, `DataManager.tsx`, `Nutrients.tsx` und allen `metrics/*.tsx` importiert →
    nach `views/metrics/shared.tsx`. `Details.tsx` behält Re-Exporte, bis Paket 32 sie entfernt.
  - Ungeprüft: `App.tsx:14` lädt `NutrientsPage` fest und zieht damit vermutlich ganz `Details.tsx` in den
    Start. Der Worker misst die Chunks vor und nach dem Umbau (`scripts/check-bundle.mjs`) und meldet die Zahl.
  - Rechnen in Views: `metrics/shared.tsx:14-17`, `Nutrients.tsx:188-189`, `Body.tsx:16-29`,
    `metrics/NutrientDetail.tsx:139,171`, `metrics/MacrosDetail.tsx:75-76` → `avgOf`, `bodyComposition`.
  - `Details.tsx:318-345,461-485` baut Legende und Zeitraum-Text neu, obwohl `metrics/shared.tsx` beides hat.
  - `Details.tsx:276`: die Halte-Regel ein zweites Mal → `holdingStatus` bekommt `series.updated.at(-1)`.
    Kleine Wirkung: Die Kopie prüft heute nicht, ob ein Trend vorliegt. Ohne Trend zeigt die Erklärung danach
    „hält", wie die Engine es tut.
  - Zeilen von Hand (`DataManager.tsx:16-27`, `Body.tsx:113-130`, `Details.tsx:190-197`) → `ListRow`.
  - `FoodManager.tsx:35,59-61` zählt die Listen zweimal.
  - `Nutrients.tsx:45-55` Zielbalken → `ProgressBar`. `fmtAmount` kommt aus `lib/format`; `Nutrients.tsx`
    behält den Re-Export für Paket 21.
  - Tot: Trenn-Kommentare am Ende von fünf `metrics`-Dateien, drei Exporte ohne fremden Aufrufer, das feste
    Jahr in `metrics/HabitDetail.tsx:42-43`.
- **Besitzt:** `src/views/Details.tsx`, `src/views/metrics/`, `src/views/Nutrients.tsx`, `src/views/Body.tsx`, `src/views/DataManager.tsx`, `src/views/FoodManager.tsx`, `src/App.tsx`
- **Nicht anfassen:** `src/views/Dashboard.tsx`, `src/store/useUI.ts`, `src/i18n/de.ts`, `e2e/**`
- **Risiko:** mittel (viele Import-Pfade; Halte-Regel)
- **Sichert ab:** `tsc -b`, `insights.test.ts`, `e2e/visual.spec.ts`, `e2e/smoke.spec.ts`
- **Umfang:** M (etwa −120 Zeilen)

### Paket 25 – Mehr und Einstellungen
- **Ziel:** `Settings.tsx` (1.088 Zeilen) zerfällt entlang seiner Nähte; Zeilen kommen aus `ListRow`.
- **Befunde:**
  - Nähte: Import 45–278, Auto-Backup 280–345, tägliches Gewicht 351–371, Health Connect 373–559,
    Erinnerungen 561–609, Backup 611–768, Algorithmus 770–848, Sync 850–967, Gerät 969–1019, Fehlerprotokoll
    1021–1065, CSV-Export 1067–1088 → je eine Datei unter `views/settings/`.
  - Zeilen von Hand: `More.tsx:122-135,232-245,417-425`, `Settings.tsx:629-641` → `ListRow` mit Steuer-Platz.
  - Fehlertext zehnmal von Hand (`Settings.tsx:96,270,393,418,551,635,676,704`) → `errorText`; der
    Beschäftigt-Rahmen dreimal → ein lokaler Hook.
  - Hinweiskästen von Hand (`Settings.tsx:383,947`) → `Notice`.
  - Datum ohne `formatDate` (`Settings.tsx:664`, `More.tsx:229`).
  - Tot: Eigenschaft `onDone` von `TrackerImport`, verwaister Kommentar `Settings.tsx:347-350`.
- **Besitzt:** `src/views/More.tsx`, `src/views/Settings.tsx`, `src/views/settings/shared.tsx`, `src/views/settings/ImportSettings.tsx`, `src/views/settings/BackupSettings.tsx`, `src/views/settings/HealthSettings.tsx`, `src/views/settings/SyncSettings.tsx`, `src/views/settings/AlgorithmSettings.tsx`, `src/views/settings/DeviceSettings.tsx`, `src/views/settings/ReminderSettings.tsx`
- **Nicht anfassen:** `src/views/settings/AiSettings.tsx`, `src/views/Onboarding.tsx`, `src/store/**`, `src/i18n/de.ts`, `e2e/**`
- **Risiko:** niedrig bis mittel (reiner Umzug; viele Importe)
- **Sichert ab:** `tsc -b`, `e2e/smoke.spec.ts` (Import, Backup, Sync), `e2e/a11y.spec.ts`
- **Umfang:** L (verschiebt etwa 1.000 Zeilen, netto etwa −80)

### Paket 26 – KI-Oberfläche
- **Ziel:** Die drei KI-Abläufe teilen Anfrage-Rahmen und Fußzeile; die Zahlen der Vorschläge kommen aus `lib/`.
- **Befunde:**
  - Viermal derselbe Rahmen (Abbruch-Referenz, vorige Anfrage abbrechen, `cancelled` → Ruhe, nackter `catch`
    → `bad-response`, Fußzeile mit Status und Abbrechen): `DescribeFlow.tsx:188-230,289-304`,
    `WhatFitsSheet.tsx:101-151,181-196`, `LabelPhotoSheet.tsx:57-77,87-105`, `AiSettings.tsx:152-168` → ein
    Hook und eine Fußzeile in `components/ai/`.
  - `WhatFitsSheet.tsx:91-93` rechnet den Tagesrest selbst → `restOf`.
  - `labelPrefill.ts` enthält die Zahlen-Zuordnung des Etiketts ohne Test → unverändert nach
    `lib/ai/label.ts` mit Test.
  - `cacheOnlineFood` in `DescribeFlow.tsx:54-56` und `WhatFitsSheet.tsx:159-161` (dort ohne `refresh`).
  - Sprache der Spracherkennung dupliziert `locale()` (`DescribeFlow.tsx:174`); Mikrofon-Meldung zweimal.
  - `LabelPhotoSheet.tsx:112-132` baut den Hinweis mit zwei Knöpfen neu, den `AiError.tsx` schon hat.
  - `AiError.tsx:14-19` verlangt `manualLabel` und `onManual` auch dann, wenn `actions` sie ersetzt.
  - `e2e/ai.spec.ts`: `seedFoods` und IndexedDB-Lesen auf die Helfer aus Paket 04; `consent()` überall nutzen;
    bedingte Erwartung `:267`; Erwartung im Routen-Handler `:85`; Test `:1043` heißt „offline", geht aber nie
    offline.
- **Besitzt:** `src/components/ai/`, `src/views/settings/AiSettings.tsx`, `e2e/ai.spec.ts`, `src/lib/ai/label.ts`, `src/lib/ai/label.test.ts`
- **Nicht anfassen:** `src/lib/ai/models.ts` (Paket F2), `src/platform/ai/**`, `src/components/FoodDrawer.tsx`, `src/i18n/de.ts`
- **Risiko:** mittel (die drei Abläufe haben leicht verschiedene Endzustände: `few`, `none`, `noTable`)
- **Sichert ab:** `e2e/ai.spec.ts` (Fehler, Abbrechen, Wiederholen in allen drei Abläufen)
- **Umfang:** M (etwa −100 Zeilen)

---

## Welle 3 – Regel-Fixes mit sichtbarer Wirkung (nacheinander)

Diese Pakete stellen Regeln aus `CLAUDE.md` her und ändern, was man sieht. Sie laufen nacheinander, weil jedes
`src/i18n/de.ts`, `e2e/smoke.spec.ts`, `e2e/a11y.spec.ts` und die Referenzbilder von `e2e/visual.spec.ts`
braucht. Neue Referenzbilder legt der Worker dem Bericht bei.

### Paket 30 – Logger und Lebensmittelseiten
- **Undo:** `FoodCustomize.tsx:13-16` (Einheit, Nährwerte, Zurücksetzen), `foodActions.ts:38-41,65-68,94-96`
  (Duplizieren, Zu „Eigene", Favorit), `FoodDrawer.tsx:212-240` (Lebensmittel speichern, Teller als Mahlzeit,
  Mahlzeit hinzufügen), `MealDetail.tsx:55,97,122,125` (Favorit, Umbenennen, Menge, Entfernen).
- **Ein Primärbutton:** Schaltflächen der Einheiten- und Nährwert-Felder (`FoodCustomize.tsx:55,128`) neben dem
  Fuß-Button; bei gefülltem Teller die Seiten-Aktion (`FoodDetail.tsx:367`, `MealDetail.tsx:152`,
  `QuickAdd.tsx:79`) neben dem Teller-Fuß.
- **44 px:** `MealDetail.tsx:71,125`, `FoodCustomize.tsx:66,155,180-188,286`. `a11y.spec.ts` öffnet zusätzlich
  Mahlzeitseite, Editor, Rezept, Einheit, Nährwerte.
- **Tokens:** `BarcodeScanner.tsx:169` (`bg-black`).
- **Makro-Zeile:** „kcal · P · F · C" steht an sechs Stellen, dreimal ohne Datenfarbe, einmal in der
  Reihenfolge P-C-F → ein Baustein, überall farbig und in einer Reihenfolge (`CatalogSearch.tsx`, `Plate.tsx`,
  `RecipeBuilder.tsx`, `FoodCustomize.tsx`; `Sheets.tsx` und die KI-Stellen übernehmen ihn in 31 und 32).
- **Mahlzeitseite:** zwei Zurück-Schaltflächen (Sheet-Kopf zeigt „✕", die Seite einen eigenen 36-px-Knopf) →
  eine, über die Seitentabelle.
- **Texte:** `MealDetail.tsx:25,110,125,137,143`, `FoodCustomize.tsx:102`, `NutrientBreakdown.tsx:54`.
- **Bausteine:** Stunden-Raster (`TimeChip.tsx:55-65`) und Portionsgrößen (`FoodCustomize.tsx:180-191`) →
  `Chip radio`.
- **Besitzt:** `src/components/FoodDrawer.tsx`, `src/components/drawer/`, `src/components/BarcodeScanner.tsx`, `src/components/ui/MacroLine.tsx`, `src/i18n/de.ts`, `e2e/smoke.spec.ts`, `e2e/a11y.spec.ts`, Referenzbilder von `e2e/visual.spec.ts`
- **Nicht anfassen:** `src/components/Sheets.tsx`, `src/components/ai/**`, `src/views/**`, `src/lib/**`, `src/store/useStore.ts`
- **Sichert ab:** `e2e/smoke.spec.ts` (Undo-Toasts), `e2e/a11y.spec.ts` „targets and names", `src/designRules.test.ts`, `i18n.test.ts`
- **Risiko:** mittel. **Umfang:** L.

### Paket 31 – Übersicht, Journal, Plan, Detail-Screens
- **Undo:** `Sheets.tsx:313-323` (als Mahlzeit speichern), `WeeklyReport.tsx:59`, `DataManager.tsx:101`
  (Wiegen; überschreibt heute still einen vorhandenen Eintrag), `:283` (vollständig/unvollständig), `:309`
  (Tagessummen), `ProgramSheet.tsx:75-83` (`applyCoached` schreibt vor der Bestätigung des Check-ins).
- **Ein Primärbutton:** `TodayCard.tsx:157,193`; Journal heute mit üblicher Mahlzeit (`FoodLog.tsx:292-296`
  neben `foodlog/NextMealCard.tsx:72`).
- **Tokens:** `DetailStack.tsx:149` (`bg-black` statt `bg-scrim`), `WeightRuler.tsx:105` (Datenfarbe als
  Fokusring).
- **Kacheln ohne Daten:** `Dashboard.tsx:116,226,302,328,336,345` zeigen „–" oder „0" statt des nächsten
  Schritts.
- **44 px:** `metrics/ScaleDetail.tsx:16,42`, `Nutrients.tsx:109,115`, `metrics/HabitDetail.tsx:94,97`,
  `FoodManager.tsx:110,142`, `Body.tsx:106`, `DataManager.tsx:39`. `a11y.spec.ts` öffnet diese Screens.
- **Texte:** `DataManager.tsx:53,191,290,302`, `Nutrients.tsx:76`.
- **Minuszeichen:** `Strategy.tsx:131`, `Onboarding.tsx:388`, `WeeklyReport.tsx:29` nutzen `signed`.
- **Besitzt:** `src/components/Sheets.tsx`, `src/components/TodayCard.tsx`, `src/components/WeeklyReport.tsx`, `src/components/DetailStack.tsx`, `src/components/WeightRuler.tsx`, `src/views/Dashboard.tsx`, `src/views/FoodLog.tsx`, `src/views/foodlog/`, `src/views/DataManager.tsx`, `src/views/Body.tsx`, `src/views/Nutrients.tsx`, `src/views/FoodManager.tsx`, `src/views/metrics/`, `src/views/Strategy.tsx`, `src/views/strategy/`, `src/views/Onboarding.tsx`, `src/i18n/de.ts`, `e2e/smoke.spec.ts`, `e2e/a11y.spec.ts`, Referenzbilder von `e2e/visual.spec.ts`
- **Nicht anfassen:** `src/components/drawer/**`, `src/components/ai/**`, `src/views/Settings.tsx`, `src/views/More.tsx`, `src/lib/**`, `src/store/useStore.ts`
- **Sichert ab:** `e2e/smoke.spec.ts`, `e2e/a11y.spec.ts`, `src/designRules.test.ts`, `i18n.test.ts`
- **Risiko:** mittel. **Umfang:** L.

### Paket 32 – Mehr, Einstellungen, KI, Aufräumen
- **Undo:** in den Einstellungen Health trennen, Fehlerprotokoll leeren, Auto-Backup aus, einzelner
  Algorithmus-Wert, Health-CSV-Import.
- **Ein Primärbutton:** Backup mit gewählter Datei („Auf diesem Gerät speichern" neben „Wiederherstellen").
- **Farbe nach Rolle:** `More.tsx:236` nutzt die Protein-Farbe als „verbunden"-Punkt.
- **Texte:** Sync-Status als Rohwert, `'10,000 ml'` mit englischem Tausenderzeichen (`More.tsx:403`).
- **Bausteine:** Sync-Modus von Hand ohne `radiogroup` → `OptionTile`.
- **KI:** „Andere Treffer" unter 44 px (`WhatFitsSheet.tsx:293-299`); die Summe in „Vorschlag prüfen" wird in
  der Komponente ohne Rundung gebildet (`DescribeFlow.tsx:44-49,329-335`) → `sumNutrients`, damit Vorschau und
  Teller gleich runden; Makro-Zeile aus Paket 30.
- **Aufräumen:**
  - Ungenutzte Schlüssel in `de.ts` (der Scout nennt 30; ungeprüft, vier davon gehören zur KI-Seite) und ein
    Test, der ungenutzte Schlüssel meldet.
  - `I18N_READY` ist konstant `true` (`App.tsx`, `More.tsx`, `Onboarding.tsx`, `i18n/index.ts`).
  - Re-Exporte aus den Paketen 21 und 24, die Ausnahmeliste aus Paket 03, die toten `null`-Prüfungen zu
    `saveFileLocally` (`store/backup.ts`, Einstellungen), der Ordnername aus `platform/index.ts` in
    `store/autoBackup.ts:62`.
  - Sprachauswahl doppelt (`Onboarding.tsx:178-192`, `More.tsx:249-268`) → ein Baustein.
- **Besitzt:** `src/views/More.tsx`, `src/views/Settings.tsx`, `src/views/settings/`, `src/views/Onboarding.tsx`, `src/views/Details.tsx`, `src/views/Nutrients.tsx`, `src/components/ai/`, `src/components/drawer/plateActions.ts`, `src/components/drawer/foodActions.ts`, `src/components/AmountField.tsx`, `src/App.tsx`, `src/i18n/index.ts`, `src/i18n/i18n.test.ts`, `src/i18n/de.ts`, `src/store/backup.ts`, `src/store/autoBackup.ts`, `src/designRules.test.ts`, `e2e/smoke.spec.ts`, `e2e/a11y.spec.ts`, `e2e/ai.spec.ts`, Referenzbilder von `e2e/visual.spec.ts`
- **Nicht anfassen:** `src/lib/**`, `src/store/useStore.ts`, `src/platform/**`
- **Sichert ab:** `e2e/smoke.spec.ts`, `e2e/ai.spec.ts`, `e2e/a11y.spec.ts`, `i18n.test.ts`, `src/designRules.test.ts`
- **Risiko:** mittel. **Umfang:** L.

---

## Welle 4 – Fehlerbehebungen und Bedeutungsänderungen (einzeln freizugeben)

Jedes Paket besitzt genau die Dateien seiner Zeile und fasst nichts anderes an. Jedes bringt einen Test mit, der
ohne die Änderung fehlschlägt.

Reihenfolge:
- F6 → F7 → F8 → F11 → F4 nacheinander. Sie teilen `FoodDrawer.tsx`, `components/ai/`, `e2e/ai.spec.ts` oder
  `e2e/smoke.spec.ts`.
- F10 nach F9 (`coaching.ts`). F11 nach F1 (`useStore.ts`).
- F1, F2, F3, F5, F9, F12, F13 können parallel starten.

| Nr. | Was | Dateien | Wirkung | Risiko |
|---|---|---|---|---|
| F1 | Gespeicherter Zustand, dessen Migration fehlschlägt, lässt die App für immer auf „Laden" stehen (Zustand holt sich dann nie als geladen ab). Abfangen, Kopie beiseitelegen, leer starten. | `src/store/useStore.ts`, `src/store/useStore.test.ts` | App startet statt zu hängen | niedrig |
| F2 | Alte KI-Einstellung `model`: Die Seite zeigt den Eintrag mit ID `m1`, der erste Schreibvorgang vergibt eine neue ID. Erstes Umbenennen, Entfernen oder Zuordnen tut deshalb nichts. Einmal beim Laden migrieren. | `src/lib/ai/models.ts`, `src/lib/ai/models.test.ts`, `src/views/settings/AiSettings.tsx` | erster Klick wirkt | niedrig |
| F3 | Check-in-Vorschau ignoriert die Diätpause: Sie zeigt Diät- oder Aufbau-Ziele, „Übernehmen" speichert Erhaltung. Eine Funktion `previewCheckIn` für Vorschau und Speichern. | `src/lib/checkIn.ts`, `src/lib/checkIn.test.ts`, `src/views/strategy/CheckInSheet.tsx` | Vorschau = Ergebnis | mittel |
| F4 | „Später" an der Backup-Zeile: Rückgängig stellt die Zeile nicht wieder her, weil nur eine der zwei Einstellungen zurückgesetzt wird. | `src/components/TodayCard.tsx`, `e2e/smoke.spec.ts` | Rückgängig wirkt | niedrig |
| F5 | openGym-Import prüft Daten nur auf 1900–2200. Ein Wiegen von 1900 wird Startdatum; das Raster wächst auf etwa 46.000 Tage. `isPlausibleDate` verwenden. | `src/lib/opengym.ts`, `src/lib/opengym.test.ts` | unplausible Daten fallen weg | niedrig |
| F6 | „Vorschlag prüfen": Eine über die Suche ersetzte Zeile bekommt die übliche Menge statt der erkannten („1 Tasse"). | `src/components/FoodDrawer.tsx`, `src/components/ai/DescribeFlow.tsx`, `e2e/ai.spec.ts` | Menge bleibt erhalten | mittel |
| F7 | Nach einem Anbieterwechsel zeigt „Erneut versuchen" „Keine brauchbare Antwort" statt der Einwilligung, weil Wiederholungen die Einwilligung nicht prüfen. | `src/components/ai/`, `src/platform/ai/run.ts`, `e2e/ai.spec.ts` | richtige Meldung | niedrig |
| F8 | Online-Suche und Scan: Eine späte Antwort überschreibt einen neueren Stand; Enter löst bei Filter „Favoriten" eine unsichtbare Anfrage aus; ein spätes Barcode-Ergebnis öffnet eine Seite, nachdem man den Scan verlassen hat. Siehe „Open Food Facts", Punkte 1 und 2. | `src/components/drawer/CatalogSearch.tsx`, `src/components/FoodDrawer.tsx`, `src/lib/openFoodFacts.ts`, `e2e/smoke.spec.ts` | keine Geister-Ergebnisse | niedrig |
| F9 | Ziel-Datum wird zweimal mit verschiedenen Regeln berechnet: Übersicht kennt „erreicht" (0,05 kg) und eine Grenze von 260 Wochen, die Ziel-Screens nicht. | `src/lib/goalPlan.ts`, `src/lib/goalPlan.test.ts`, `src/lib/coaching.ts` | gleiche Angabe überall | mittel |
| F10 | „Geloggte Tage" der Woche zweimal verschieden gezählt: Wochenbericht ohne Teil-Tage, Wochenliste mit. Definition wählt der Besitzer. | `src/lib/coaching.ts`, `src/lib/coaching.test.ts`, `src/lib/weekSummary.ts`, `src/lib/weekSummary.test.ts` | gleiche Zahlen | mittel |
| F11 | Zwei Editoren für Wiegen (`WeighInSheet` in der Datenverwaltung, `WeightSheet` überall sonst) mit verschiedenen Grenzen (20 kg ohne Obergrenze gegen 20–400 kg) und verschiedenem Undo → einer. Entfernt auch die zweite Store-Aktion `setWeighIn`. | `src/views/DataManager.tsx`, `src/views/Body.tsx`, `src/App.tsx`, `src/store/useUI.ts`, `src/store/backButton.ts`, `src/store/useStore.ts`, `src/lib/dataManager.ts`, `src/lib/cleaning.ts`, `src/components/Sheets.tsx`, `e2e/smoke.spec.ts` | anderes Sheet in der Datenverwaltung; etwa −130 Zeilen | mittel |
| F12 | Katalog-Zuordnung eines Eintrags viermal verschieden, Namens-Normalisierung fünfmal verschieden. Die Nutzungszählung übersieht Groß-/Kleinschreibung und Akzente; „wie üblich" kann bei gleichem Namen das falsche Lebensmittel nehmen. | `src/lib/foodLog.ts`, `src/lib/meals.ts`, `src/lib/suggestions.ts`, `src/lib/importMerge.ts`, `src/lib/foodEdits.ts`, `src/store/usualMeal.ts` und die Tests dieser lib-Dateien | Zuordnung trifft etwas öfter | mittel |
| F13 | Server nimmt für `/api/state` auch `PUT` an; dokumentiert und genutzt ist nur `POST`. | `api/server.js`, `api/server.test.js` | `PUT` → 405 | niedrig |

---

## Open Food Facts: Suche schneller und angenehmer machen

Kein Refactor, sondern Vorschläge. Nichts davon ist umgesetzt.

### Was gemessen wurde

Wenige Einzelmessungen von diesem Rechner am 2026-11-15, kein Benchmark.

| Anfrage | Zeit | Größe |
|---|---|---|
| `search.pl`, 24 Treffer (wie die App) | 1,3 s und 1,4 s (curl), 1,0 s (Browser) | 65 kB |
| `search.pl`, 10 Treffer (anderer Suchbegriff) | 0,8 s | 18 kB |
| `search.openfoodfacts.org` (neuere Suche), 24 Treffer | 0,3 s und 0,9 s | 10 kB |

Von sieben Anfragen an `search.pl` scheiterten zwei sofort: eine mit 503 (curl, nach 0,3 s), eine im Browser
nach 0,1 s ohne lesbaren Status. Das passt zum Kommentar im Code („frequently overloaded"), belegt aber keine
Quote.

Die neuere Suche ist schneller und sortiert deutsche Namen selbst nach vorn. Sie ist aus dem Browser aber nicht
aufrufbar: Die Antwort trägt kein `Access-Control-Allow-Origin`, ein `fetch` von einer Webseite scheitert
(geprüft im Browser). Für die statische PWA scheidet sie damit aus. Über den eigenen Server oder in der
Android-App wäre sie erreichbar, bräuchte aber einen zweiten Host in der CSP und eine Änderung der Aussage in
`CLAUDE.md`, dass nur `world.openfoodfacts.org` angesprochen wird.

### Wo die Wartezeit heute entsteht (aus dem Code)

- `searchOffProducts` wiederholt bei 503 bis zu dreimal mit Pausen von 1,5 s und 3,45 s. Im schlechten Fall
  wartet man rund 5 s plus drei Anfragen, und sieht dabei nur „lädt".
- Es gibt keine Zeitgrenze und keinen Abbruch. Tippt man weiter, läuft die alte Anfrage zu Ende und zählt gegen
  das Limit von etwa 10 Suchen pro Minute.
- Ergebnisse werden nur für die Sitzung im Speicher gehalten; nach einem Neustart ist jede Suche wieder kalt.
- „Beschreiben" sucht für bis zu fünf fehlende Zeilen nacheinander, jeweils 24 Treffer mit bis zu drei
  Versuchen, und nutzt davon nur den ersten Treffer.
- Die Online-Suche startet nur auf Knopfdruck oder Enter. Die automatische Suche ist standardmäßig aus und
  greift nur bei null lokalen Treffern.

### Vorschläge, nach Nutzen geordnet

1. **Abbruch und Schutz vor veralteten Antworten.** `searchOffProducts` bekommt ein `AbortSignal`; eine neue
   Eingabe oder das Schließen bricht die laufende Anfrage ab. Klein, kein Risiko, schont das Limit. (Teil von F8.)
2. **Enter nur bei Filter „Alle"; späte Barcode-Antwort verwerfen.** (Teil von F8.)
3. **Zeitgrenze und ehrliche Rückmeldung.** Anfrage nach etwa 8 s abbrechen. Während der Wiederholung
   „Open Food Facts ist ausgelastet, neuer Versuch …" zeigen statt eines stummen Wartens; erste Wiederholung
   nach etwa 0,8 s statt 1,5 s.
4. **„Beschreiben" entschlacken.** Pro Zeile 5 Treffer statt 24, ein Versuch statt drei, zwei Zeilen
   gleichzeitig. Im schlechten Fall heute über 30 s, danach wenige Sekunden. „Was passt?" sucht schon mit
   8 Treffern und einem Versuch, aber ebenfalls nacheinander.
5. **Kleinere erste Seite.** 12 statt 24 Treffer: in einer einzelnen Messung mit anderem Suchbegriff 0,8 s statt
   1,3 s und ein Viertel der Daten; „Mehr laden" gibt es schon. Nachteil: Die Sortierung „in Deutschland verkauft, deutscher Name zuerst"
   wirkt nur innerhalb der geladenen Seite, bei 12 Treffern also schwächer. Vor einer Entscheidung mit einigen
   echten Suchbegriffen vergleichen.
6. **Suchergebnisse dauerhaft merken.** Die letzten etwa 50 Suchen für einige Tage in einem eigenen
   IndexedDB-Schlüssel (nicht im App-Zustand, nicht im Backup oder Sync). Wiederholte Suchen sind sofort da und
   gehen offline. Kleines Feature mit eigener Freigabe.
7. **Online-Treffer früher zeigen.** Automatische Suche auch bei wenigen (unter drei) lokalen Treffern, als
   eigener Abschnitt unter dem Katalog. Kostet Anfragen gegen das Limit und ändert die Voreinstellung;
   Entscheidung des Besitzers.

Nicht empfohlen: der Wechsel auf die neuere Suche (siehe oben).

Die Punkte 3 bis 7 ändern Verhalten und sind in keinem Paket enthalten. Punkte 1 und 2 stecken in F8.

---

## Entscheidungen des Besitzers

| Nr. | Frage | Empfehlung |
|---|---|---|
| E1 | `CLAUDE.md` §2.2 nennt `trendWeight[0] = wInterp[0]` mit MAE < 0,002 kg. Der Code erreicht das nur mit Warmstart (`initialTrend`); kalt sind es < 0,003 kg. Die App startet immer warm. | Wortlaut anpassen, Code lassen |
| E2 | §2.1 spricht von einem gleitenden Schritt-Durchschnitt. Der Code nutzt den festen Wert `baselineSteps`; die Funktion `baselineSteps()`, die den Durchschnitt berechnen würde, ruft niemand auf. | Wortlaut anpassen; Paket 10 löscht die Funktion |
| E3 | §2.4 sagt, die Wochensumme bleibe gleich. Durch die Rundung der Kohlenhydrate verschiebt sie sich um wenige kcal (Beispiel: drei Tage +250 → +4 kcal pro Woche). | hinnehmen und so beschreiben; Paket 10 hält den Wert im Test fest |
| E4 | `importTrackerFiles` steht in `CLAUDE.md`, wird aber nur vom Test aufgerufen; die Oberfläche nutzt `parseTrackerFiles` + `importDataset`. | löschen (Paket 12), `CLAUDE.md` anpassen |
| E5 | `scripts/prepare_seed.py` weicht in fünf Punkten vom Browser-Import ab (Excel-Seriendaten, Datumsfenster, Ende an heute, leere Portionsgröße, `nan`/`inf`). Die Benchmarks laufen auf seiner Ausgabe. | Python angleichen (Paket 17); nicht durch TypeScript ersetzen |
| E6 | `GET …/models` schickt den Schlüssel am „einzigen Aufrufer" `run.ts` vorbei; die Server-Route `/api/ai/v1/models` fehlt in `CLAUDE.md`. | als Ausnahme dokumentieren |
| E7 | Welche Pakete aus Welle 4? Für F9 und F10 jeweils die gewünschte Definition. | Empfohlen: F1–F8 und F11. Freigegeben (2026-11-18): F1, F2, F3, F5, F7, F8, F9 (Regel der Übersicht), F10 (jeder Tag mit Kalorien), F12, Löschmarken nach Restore, leere Uhrzeit, Import-Grenzen, OFF-Vorschläge 1–4 |
| E8 | Welche Vorschläge zu Open Food Facts? | 1–4 |

## Ungeprüfte Behauptungen (der Worker prüft zuerst)

- Paket 24: dass `NutrientsPage` das verzögerte Laden von `Details.tsx` aushebelt.
- Paket 07: dass die Android-Spec gegen den heutigen Stand fehlschlägt (kein Zugriff auf den CI-Status).
- Paket 32: die 30 ungenutzten Schlüssel in `de.ts` (nur per Skript gesucht).
- Paket 15: ob Capacitor `custom_url_scheme` liest.

Nicht oder nur teilweise gelesen: `src/components/icons.tsx`, `e2e/ai.spec.ts` (Zeilen 124–379 und 680–1071),
`src/i18n/de.ts` (nur per Skript), ein Großteil der lib-Tests außerhalb von Engine, Import und Sync, die
Gradle-Wrapper und Android-Ressourcen. Biome lief bei keinem Scout.

## Was bewusst nicht gemacht wird

- **`EmptyState`-Eigenschaft `primary` löschen:** Ein Scout hielt sie für tot; `FoodLog.tsx:295` nutzt sie.
- **Sprung zu „Modell ändern" ohne Warteschleife** (`DescribeFlow.tsx:151-164`): braucht einen neuen Zustand in
  `useUI`; der Weg funktioniert und ist durch `e2e/ai.spec.ts` gedeckt.
- **Kleinst-Helfer zentralisieren** (`round`, `mean`, JSON-Vergleich in etwa 20 Dateien): spart kaum Zeilen
  und birgt Rundungsabweichungen in der Engine.
- **`undoable` und `undoableLog` zu einer Funktion verschmelzen:** etwa 20 Aufrufer, kein Verhaltensgewinn.
- **Gemeinsamer Helfer für die nativen Hintergrund-Jobs** (Health, Health-Schreiben, Widget): kein Test, nur
  auf einem Gerät prüfbar.
- **`useStore.ts` aufteilen:** 320 Zeilen; die Pakete 12 und F11 kürzen die Datei, eine Teilung brächte nur
  Importe.
- **Migrationsschritte entdoppeln:** Die wiederholten Typlisten sind Absicht, eine Migration muss eingefroren
  bleiben.
- **`THEME_BG` löschen und die Farbe zur Laufzeit aus dem CSS lesen:** Die Build-Konfiguration braucht den Wert
  vor dem CSS; stattdessen eine TypeScript-Quelle (Paket 15). `index.html` und die Android-XML bleiben wörtlich.
- **Seitenkopf, Abschnittstitel und Karten-Container vereinheitlichen:** viel sichtbares Risiko für wenige
  Zeilen.
- **Salz→Natrium aus Etikett und Open Food Facts angleichen:** Abweichung unter 1 mg.
- **`csvExport` auf `entryGrams` umstellen:** würde den Export bei fehlender Menge ändern.
- **Erkennung von „x" als Rechenzeichen im Numpad angleichen:** Verhaltensänderung ohne Regelbezug.
- **KI-Begründungen mit Ziffern verwerfen:** nicht verhaltensgleich; Begründungen würden verschwinden.
- **Komponententests mit jsdom:** neue Abhängigkeit. Logik wandert stattdessen nach `lib/` und wird dort
  getestet.
- **`CHOKIDAR_USEPOLLING` entfernen, Shortcuts für das Test-APK:** nur von Hand prüfbar.
- **Dateien beim Import nur einmal lesen** (`Settings.tsx:87-90`): braucht eine Fortschrittsmeldung aus dem
  Store; lohnt erst mit einem eigenen Import-Umbau.
- **Neue Suche von Open Food Facts:** aus dem Browser nicht erreichbar.
