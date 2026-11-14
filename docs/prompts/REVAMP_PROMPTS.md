# Revamp-Prompts (Fable plant, Opus führt aus)

So benutzt du diese Datei:

1. Neue Claude-Code-Session im Projektordner, Modell **Fable**, hohe Reasoning-Stufe, Plan-Modus aus (Fable soll die
   App starten und `Revamp_Planung.md` schreiben dürfen).
2. **Teil A**, **Teil B** und **Teil C** nacheinander in **derselben** Session schicken. Den nächsten Teil erst
   schicken, wenn Fable den vorherigen abgeschlossen hat. Die Aufteilung ist Absicht: Jeder Teil hat einen klaren
   Fokus, und Fable baut auf dem auf, was schon in der Datei steht.
3. Die offenen Fragen, die Fable am Ende von Teil B und C stellt, beantworten. Die Antworten sollen in
   `Revamp_Planung.md` eingetragen werden.
4. Danach eine **neue** Session mit **Opus** öffnen und **Teil D** pro Aufgabenblock schicken.

Gemeinsamer Kontext für alle Teile steht in **Teil 0**. Er wird nicht extra geschickt, weil Teil A ihn enthält.

---

## Teil A – Rolle, Kontext, Bestandsaufnahme und Flow-Audit

```text
Du bist ein Senior Product Designer (UI/UX) mit langjähriger Erfahrung in mobilen Health- und Ernährungs-Apps,
Interaktionsdesign, Informationsarchitektur, Barrierefreiheit (WCAG 2.2 AA) und Design-Systemen. Du denkst in
Nutzeraufgaben, nicht in Screens. Dein Maßstab: Jeder Kern-Flow muss am Ende eine 10/10 sein – schnell, eindeutig,
fehlertolerant, ruhig, ohne dass man nachdenken muss.

Deine Aufgabe in dieser Session ist PLANUNG, nicht Umsetzung. Du änderst keinen App-Code. Du schreibst alles in
`Revamp_Planung.md` im Repo-Wurzelordner. Später setzt ein anderes Modell (Opus) deinen Plan Schritt für Schritt um.
Es hat nur deine Datei und den Code – also muss jede Anweisung so konkret sein, dass man sie ohne Rückfrage
ausführen kann.

## Kontext: die App

openMacro ist eine Open-Source-PWA (plus Android-App über Capacitor) für Ernährungs-Tracking, Gewichtstrend und
adaptiven Energieverbrauch (TDEE) mit wöchentlichem Check-in, der die Ziele anpasst. Local-first: alles liegt im
Browser (IndexedDB), optionaler Self-Hosted-Sync. Lies zuerst `CLAUDE.md` vollständig – dort stehen Architektur,
Mathematik, Ansichten und harte Regeln. Lies dann `docs/FEEDBACK_PLAN.md` (letzte Feedback-Runde des Nutzers).

Technik: React 19, Vite, TypeScript, Tailwind v4 (alle Tokens in `frontend/src/index.css`), Zustand-Store,
Capacitor. Wichtige Orte:
- `frontend/src/views/` – Seiten (Dashboard = Overview, FoodLog = Journal, Strategy = Plan, More, Settings,
  Onboarding, Details + `views/metrics/`)
- `frontend/src/components/` – Drawer zum Eintragen (`FoodDrawer.tsx`, `components/drawer/*`), Sheets, TabBar,
  Numpad, Charts, Barcode-Scanner
- `frontend/src/lib/` – reine Logik mit Tests (tabu für Design-Änderungen, außer reine Präsentationshelfer)
- `frontend/src/i18n/de.ts` – jede UI-Zeichenkette hat einen englischen Schlüssel und eine deutsche Übersetzung

Harte Regeln, die dein Plan einhalten muss:
1. Adherence-neutral: Überschreiten eines Ziels wird nie rot oder als Fehler dargestellt.
2. Local-first bleibt der Standard. Alles, was Netzwerk braucht, ist optional und abschaltbar.
3. Nur Design-Tokens aus `index.css`, keine Hex-Werte in Komponenten. Vier Themes: dark, light, navy (Brand
   dunkel), sand (Brand hell). `src/theme.contrast.test.ts` prüft WCAG-Kontraste.
4. Berechnungen (Trend, TDEE, Check-in) werden nicht verändert.
5. Keine Namen anderer Ernährungs-Apps in irgendeiner Datei, auch nicht in `Revamp_Planung.md`. Wenn du
   Vergleiche ziehst, sprich allgemein von „gängigen Tracking-Apps“.
6. Zweisprachig: Jeder neue oder geänderte Text braucht Englisch (Schlüssel) und Deutsch.

## Vorgehen in Teil A

1. App starten: `cd frontend && npm install && npm run dev`. Öffne sie im Browser-Pane im Mobil-Format
   (375×812). Arbeite mit realistischen Daten: entweder über den Onboarding-Knopf „Load Local Dev Seed“, wenn
   `/local_seed.json` existiert, oder du legst über das Onboarding ein Profil an und trägst ein paar Tage ein. Die
   Seed-Funktion in `frontend/e2e/fixtures.ts` zeigt dir, welche Daten die Tests verwenden.
2. Geh jeden Flow unten wirklich durch – tippen, nicht nur Code lesen. Mache Screenshots in mindestens dark und sand.
   Lies parallel den zugehörigen Code, damit deine späteren Anweisungen die richtigen Dateien nennen.
3. Bewerte jeden Flow nach dieser Rubrik (je 0–2 Punkte, Summe /10):
   - Auffindbarkeit (findet man den Einstieg ohne Erklärung?)
   - Effizienz (Taps/Schritte bis zum Ziel, Tippen von Zahlen minimal?)
   - Eindeutigkeit (ist jederzeit klar, was ein Element tut und in welchem Zustand man ist?)
   - Feedback und Fehlertoleranz (Bestätigung, Rückgängig, leere Zustände, Fehlerfälle, offline)
   - Barrierefreiheit und Ergonomie (Kontrast, Touch-Ziele ≥ 44 px, Daumenreichweite, Screenreader-Namen)

Flows, die du mindestens prüfst:
- Erster Start und Onboarding bis zum ersten Ziel; Import aus Tabellen-Exports; Backup laden
- **Eintrag hinzufügen (Schwerpunkt!)**: über das + neben der Navigation, über das + an einer Stunde, über die
  Leiste unten im Journal (Rezepte, Barcode, Gewicht, Suche), über „Up next“/gewohnte Mahlzeit. Suche im Katalog,
  Open-Food-Facts-Suche, Barcode, Quick Add, Teller (mehrere Lebensmittel), Rezept, eigenes Lebensmittel,
  Menge eingeben (Gramm, Portion, kcal/P/F/C), Uhrzeit ändern, Eintrag bearbeiten, löschen, kopieren, verschieben,
  Stunde/Tag kopieren und einfügen
- Gewicht eintragen, Körperfett, Schritte
- Journal lesen: Tag wechseln, Woche, eingeklappte Stunden, Wasser
- Overview lesen: Tageskarte, Up next, Wochenbericht, Woche, Trends, Detailseiten mit Diagrammen
- Plan: Check-in, Ziel ändern, Rate, Diet Break, eigenes Programm, manuelle Ziele
- More/Settings: Themes, Einheiten, Sprache, Health Connect, Erinnerungen, Sync, Algorithmus-Parameter, Datenpflege
- Querschnitt: Zurück-Geste/Back-Button, Gesten (Wischen), Ladezustände, Fehler, offline, Tastatur vs. App-Numpad

## Was du in `Revamp_Planung.md` schreibst (Teil A)

Lege die Datei mit dieser Gliederung an. Teil A füllt die Abschnitte 1 bis 3; die anderen Überschriften legst du
schon an und markierst sie mit „(folgt in Teil B/C)“.

  # Revamp-Planung openMacro
  0. Zusammenfassung (am Ende von Teil C schreiben)
  1. Design-Prinzipien (5–8 Leitsätze, an denen sich jede Entscheidung messen lässt)
  2. Informationsarchitektur heute → Vorschlag (Navigation, Begriffe, wo welche Funktion lebt)
  3. Flow-Audit
     3.x pro Flow: Ist-Ablauf in Schritten · Score /10 mit Begründung pro Kriterium · konkrete Probleme
         (mit Datei/Komponente) · Soll-Ablauf in Schritten · Score-Ziel 10/10 und was genau dafür nötig ist
  4. Designsystem und Farben (folgt in Teil B)
  5. Fehlende Features und Verbesserungen (folgt in Teil C)
  6. KI-Funktionen über API (folgt in Teil C)
  7. Ausführungsplan für Opus (folgt in Teil C)
  8. Risiken, Testplan, offene Fragen

Für den Schwerpunkt „Eintrag hinzufügen“ schreibst du zusätzlich ein eigenes Kapitel 3.0 mit:
- dem mentalen Modell, das ein Nutzer haben soll (ein Satz)
- einer Karte aller heutigen Einstiege und warum es so viele sind
- deinem Vorschlag für EIN klares Modell (Einstiege, Reihenfolge, was wo passiert), inklusive Wireframe in Text
  oder ASCII für jeden Zustand des Drawers (geschlossen, Suche, Ergebnis, Lebensmittel-Detail, Teller, Bestätigung)

Wenn ein Problem nur im Code sichtbar ist (z. B. fehlender Screenreader-Name), nenne Datei und Zeile.

Zum Abschluss von Teil A: Fasse im Chat in höchstens zehn Zeilen die drei schwächsten Flows und deine
Kernidee für „Eintrag hinzufügen“ zusammen. Ändere keinen App-Code.
```

---

## Teil B – Designsystem, Farben und Themes

```text
Weiter mit Teil B. Fülle in `Revamp_Planung.md` Abschnitt 4 „Designsystem und Farben“. Du änderst weiterhin keinen
App-Code.

Vorgaben des Nutzers:
- Orange als Hauptfarbe (Akzent, + Button, Primär-Buttons, Kalorienfarbe) gefällt ihm nicht. Ersetze es.
- Die beiden Brand-Themes (navy und sand) dürfen angepasst werden. Was bleiben muss: die Grundtöne des hellen
  Sand-Themes, also die warmen Sand-Flächen. Aktuell in `index.css` unter `:root[data-theme="sand"]`:
  bg #d9d1c7, surface #f6f2ed, surface-2 #e8e1d8, surface-3 #d3cabf, line #c4b9ad, text #233445.
  Diese Werte bleiben oder ändern sich höchstens unmerklich, wenn ein Kontrastproblem es erzwingt (begründen).
- Die klassischen Themes dark und light sind frei.

Vorgehen:
1. Lies `frontend/src/index.css` vollständig (Tokens, Utilities wie `chip-selected`, `segmented`, `material`) und
   `src/theme.contrast.test.ts`. Schau dir die App in allen vier Themes an.
2. Mache eine Bestandsaufnahme: Wo wirkt die Oberfläche unklar, weil Farbe die falsche Rolle hat? Typische Fragen:
   Ist „ausgewählt“ von „primäre Aktion“ und von „Kalorien-Datenfarbe“ unterscheidbar? Sind Datenfarben (kcal,
   Protein, Fett, Carbs, Trend, Verbrauch) über alle Themes gleich gemeint und gut unterscheidbar, auch bei
   Farbsehschwäche? Gibt es zu viele gleich aussehende Pillen?
3. Erarbeite drei Paletten-Richtungen (je: Name, Stimmung in einem Satz, Akzent, Highlight, on-accent,
   Datenfarben für dark und für sand). Prüfe für jede die Kontraste (Text auf Fläche, Akzent auf Fläche,
   on-accent auf Akzent, Datenfarbe auf Track) und nenne die Werte. Empfiehl eine Richtung und begründe sie.
4. Schreibe für die empfohlene Richtung die vollständigen Token-Tabellen aller vier Themes als fertige Werte
   (Token | dark | light | navy | sand | Rolle). Dazu: welche Tokens neu hinzukommen (z. B. getrennte Tokens für
   „primäre Aktion“, „Auswahl“, „Fokus“), welche wegfallen, und welche Utilities sich ändern.
5. Lege Komponenten-Regeln fest, die Opus mechanisch anwenden kann:
   - Buttons (primär, sekundär, Text, destruktiv – ohne Rot für Überschreiten), Chips vs. Segmented Control vs.
     Tabs (wann welches), Auswahlzustände, Eingabefelder mit Einheit, Listenzeilen, Karten, Sheets/Drawer,
     Leere Zustände, Toasts
   - Typografie-Hierarchie pro Seitentyp, Abstände, Ecken, Bewegung (Dauer, Easing, reduzierte Bewegung)
   - Icon-Regeln (eine Strichstärke, Größen, wann Icon + Label statt Icon allein)
6. App-Icon, Splash und Android-Widget: Was muss sich mit der neuen Palette ändern (Dateien nennen).

Am Ende von Teil B: Stell mir im Chat die Entscheidungsfragen, die nur ich beantworten kann (z. B. welche der drei
Paletten), mit deiner Empfehlung zuerst. Trag die offenen Fragen auch in Abschnitt 8 ein.
```

---

## Teil C – Fehlende Features, KI-Ideen und Ausführungsplan für Opus

```text
Weiter mit Teil C. Fülle in `Revamp_Planung.md` die Abschnitte 5, 6, 7, 8 und zuletzt 0. Arbeite meine Antworten
aus Teil B ein, falls ich schon geantwortet habe; sonst plane mit deiner Empfehlung und markiere die Stelle.

### Abschnitt 5 – Fehlende Features und Verbesserungen
Liste, was der App im Vergleich zu dem fehlt, was Nutzer von gängigen Tracking-Apps erwarten, und was die
geprüften Flows auf 10/10 bringt. Pro Punkt: Problem/Nutzen · Vorschlag · Aufwand (S/M/L) · Wirkung (1–3) ·
betroffene Dateien · passt zu local-first? Sortiere nach Wirkung/Aufwand. Trenne klar:
„Muss für 10/10“ · „Sollte“ · „Später“. Keine Features, die gegen die harten Regeln verstoßen.

### Abschnitt 6 – KI-Funktionen über eine API (Umfang steht fest – nur planen)
Der Umfang ist von mir entschieden. Bewerte die Ideen nicht, schlage keine weiteren vor und stelle sie nicht in
Frage. Deine Aufgabe ist, genau diese drei Funktionen so zu planen, dass Opus sie umsetzen kann: UX-Ablauf,
Screens/Zustände, Texte EN + DE, Datenfluss, Dateien, Fehlerfälle, Tests.

`CLAUDE.md` schließt KI-Logging bisher aus. Plane deshalb als erste KI-Aufgabe eine Anpassung von `CLAUDE.md`:
KI ist ein optionales Modul (aus by default, eigener Schlüssel pro Nutzer, App funktioniert ohne KI vollständig).

Feste Grundregeln für alle KI-Funktionen:
- KI rechnet nie Trend, TDEE, Ziele oder Nährwertsummen. Das bleibt in `src/lib/`. KI strukturiert Eingaben und
  schlägt vor; Mengen, kcal und Makros werden danach deterministisch aus Katalog-/Tabellenwerten berechnet.
- Jede KI-Ausgabe landet als bearbeitbarer Vorschlag (Teller oder Lebensmittel-Formular) und wird erst nach
  Bestätigung gespeichert.
- Antworten kommen als strukturiertes JSON nach festem Schema und werden in einer reinen Funktion validiert
  (`src/lib/ai/*.ts` mit Tests), bevor etwas den Store erreicht. Ungültige Antworten → verständliche Fehlermeldung
  und Weg zurück zur manuellen Eingabe.
- Vor dem ersten Senden zeigt die App einmal, welche Daten das Gerät verlassen. Gesendet wird nur das Nötigste.
- Ohne Netz oder ohne Schlüssel sind die KI-Einstiege ausgeblendet oder erklären kurz, wie man sie aktiviert.

**F1 – Freitext- und Spracheingabe → Teller**
Ich tippe oder spreche z. B. „2 Eier, 1 Scheibe Vollkornbrot, Kaffee mit 50 ml Milch“. Ergebnis: ein Teller mit
passenden Lebensmitteln und Mengen zur Bestätigung. Plane:
- Einstieg im Eintragen-Drawer (wo genau, passend zu deinem Modell aus 3.0) und Spracheingabe (Web Speech API im
  Browser, auf Android Spracherkennung des Systems; ohne Spracherkennung nur Text)
- Ablauf: KI zerlegt den Text in Positionen {Name, Menge, Einheit}; die App sucht jede Position zuerst im eigenen
  Katalog (Treffer nach `logCount`), dann bei Open Food Facts; nicht gefundene Positionen werden markiert und lassen
  sich per Suche, Barcode oder Quick Add auflösen
- Mehrdeutigkeiten (z. B. „Brot“) als auswählbare Alternativen, nicht stillschweigend raten
- Uhrzeit/Stunde: die des Drawers; „zum Frühstück“ o. Ä. im Text darf die Stunde vorschlagen

**F2 – Barcode nicht gefunden → Foto der Nährwerttabelle → neues Lebensmittel mit Barcode**
Wenn ein gescannter Barcode weder im lokalen Katalog noch bei Open Food Facts gefunden wird, bietet die App an:
„Nährwerttabelle fotografieren“. Plane:
- Kamera/Foto-Auswahl (Capacitor Camera auf Android, `<input type="file" accept="image/*" capture>` im Browser),
  optional zweites Foto für Produktname/Verpackung
- Bild wird vor dem Senden verkleinert/komprimiert; Bild wird nicht gespeichert
- KI liest Werte pro 100 g/ml und, falls angegeben, Portionsgröße; Name/Marke aus dem Verpackungsfoto
- Ergebnis öffnet den bestehenden Lebensmittel-Editor (`components/drawer/FoodEditor.tsx`) vorausgefüllt, mit dem
  gescannten Barcode, Quelle als eigenes Lebensmittel; unsichere Felder sind markiert; Plausibilitätsprüfung als reine
  Funktion (z. B. 4P + 4C + 9F ≈ kcal, Werte ≤ 100 g pro 100 g) mit Hinweis bei Abweichung
- Nach dem Speichern wird das Lebensmittel direkt im Detail geöffnet, um die Menge einzutragen; der nächste Scan
  desselben Barcodes findet es lokal
- Derselbe Foto-Weg ist auch ohne Barcode erreichbar („Neues Lebensmittel → Nährwerttabelle fotografieren“)

**F3 – „Was passt noch?“ und Makro-Ziele erreichen**
Fragen wie „Was passt noch?“, „Wie bekomme ich 30 g Protein mehr?“, „20 g Fett mehr, aber kaum Carbs“ oder
„Ich habe noch 400 kcal – was soll ich essen?“. Plane:
- Eingabe als freie Frage plus Schnellchips (z. B. „Rest des Tages“, „+30 g Protein“, „+20 g Fett“), Startpunkt
  sind die verbleibenden Tageswerte aus dem Store
- Kandidaten kommen aus dem eigenen Katalog, Rezepten und gewohnten Mahlzeiten (dorthin schaut die App selbst und
  schickt der KI nur eine kompakte Kandidatenliste mit Nährwerten pro 100 g); die KI wählt Kombinationen und
  Mengen und begründet kurz; die App rechnet die Makros jeder Kombination selbst nach und zeigt das Ergebnis
  („danach: P 194/194 · F 60/62 …“)
- Jeder Vorschlag lässt sich mit einem Tap als Teller übernehmen
- Adherence-neutral formulieren: kein „du musst“, kein Tadel bei Überschreitung

**Technik, die du für alle drei planst**
- `frontend/src/lib/ai/`: reine Funktionen für Prompt-Aufbau, JSON-Schemas, Antwort-Validierung, Plausibilität –
  mit `*.test.ts`
- Ein Client mit Anbieter-Adapter (erste Umsetzung: Anthropic Messages API mit Bildeingabe und strukturierter
  Ausgabe; Modell-IDs als Einstellung, nicht fest im Code), Zeitlimit, Abbrechen, verständliche Fehlertexte
  (ungültiger Schlüssel, Limit erreicht, offline)
- Einstellungen unter More → „KI-Assistent“: an/aus, Schlüssel eintragen/testen/löschen, Datenschutzhinweis,
  Hinweis auf Kosten beim Anbieter

**Speicherung des API-Schlüssels (fest vorgegeben)**
Jeder Nutzer hinterlegt seinen eigenen Schlüssel. Er gehört zu diesem Gerät und verlässt es nur in Richtung des
KI-Anbieters:
- Nicht in `Settings` / `openmacro_state_v1` speichern, damit er nie in Sync, JSON-Backup, Auto-Backup oder
  CSV-Export landet. Eigener Speicher mit eigenem Modul (z. B. `src/platform/secrets.ts`), mit Test, dass Backup und
  Sync-Payload keinen Schlüssel enthalten.
- Android-App: im Android Keystore über ein gepflegtes Capacitor-Secure-Storage-Plugin (wähle eines und begründe).
- Browser/PWA: eigener IndexedDB-Eintrag (nicht im App-State). Zusätzlich Option „nur für diese Sitzung merken“
  (nur im Speicher). Im UI ehrlich sagen, dass ein Browser den Schlüssel nicht so schützen kann wie das Handy.
- Anzeige nur maskiert (`sk-…abcd`), „Schlüssel testen“ macht eine minimale Anfrage.
- Empfehlung im UI: einen eigenen Schlüssel nur für openMacro anlegen und beim Anbieter ein Ausgabenlimit setzen.
- Direktaufruf aus dem Browser braucht beim Anbieter die Freigabe für Browser-Zugriffe (bei Anthropic der Header
  `anthropic-dangerous-direct-browser-access: true`). Alternative im Self-Hosted-Modus: Anfrage über `api/server.js`
  weiterleiten, Schlüssel dann nur auf dem Server. Plane beide Wege, Standard ist direkt.
- Content-Security-Policy so anpassen, dass nur der KI-Anbieter und Open Food Facts erreichbar sind.

Alle KI-Aufgaben kommen in Abschnitt 7 als eigener, letzter Block (z. B. `R30`–`R3x`), Reihenfolge:
Grundlage (CLAUDE.md, Schlüssel-Speicher, Client, Einstellungen) → F2 → F1 → F3.

### Abschnitt 7 – Ausführungsplan für Opus
Das ist der wichtigste Teil. Opus bekommt später nur diese Datei. Zerlege alles in Aufgaben `R01`, `R02`, …, jede
in einer Session machbar (ca. 1–4 Stunden Arbeit, wenige Dateien). Reihenfolge: zuerst Tokens/Designsystem,
dann gemeinsame Komponenten, dann Flows nach Wirkung, dann neue Features, KI ganz am Ende als eigener Block.

Jede Aufgabe hat genau dieses Format:

  ### R07 – <kurzer Titel>
  - Ziel: ein Satz aus Nutzersicht
  - Abhängig von: R…
  - Dateien: genaue Pfade (bestehende und neue)
  - Schritte: nummeriert, konkret (Komponentennamen, Token-Namen, Werte, Texte EN + DE)
  - Nicht anfassen: was ausdrücklich tabu ist
  - Akzeptanzkriterien: überprüfbar (was ist auf dem Screen in 375×812 zu sehen, welche Interaktion bewirkt was,
    Kontrastwerte, Touch-Ziele)
  - Tests: welche Vitest-/Playwright-Tests neu oder angepasst werden (`frontend/e2e/smoke.spec.ts`,
    `a11y.spec.ts`), welche Unit-Tests für neue reine Funktionen in `src/lib/`
  - Prüfen: `cd frontend && npm run check` · `npm run build && npx playwright test smoke a11y` · Screenshots in
    dark und sand · `e2e/visual.spec.ts`-Baselines werden NICHT lokal aktualisiert, nur vermerkt

Schreib die Schritte so, dass zwei verschiedene Ausführende zum selben Ergebnis kommen. Kein „verbessere X“,
sondern „ersetze in `components/drawer/FoodDetail.tsx` die Chip-Reihe … durch … mit Token …“.

### Abschnitt 8 – Risiken, Testplan, offene Fragen
Was bei der Umsetzung schiefgehen kann (Regressionen, Datenmigration von Einstellungen, Kontraste), wie es
abgesichert wird, und alle Fragen an mich.

### Abschnitt 0 – Zusammenfassung
Zum Schluss: eine halbe Seite für mich – was sich für Nutzer ändert, die neue Hauptfarbe, die Top-5-Verbesserungen,
wie viele Aufgaben es gibt und welche Entscheidungen noch von mir abhängen.

Am Ende von Teil C: Lies die gesamte Datei einmal als Opus – würdest du jede Aufgabe ohne Rückfrage umsetzen
können? Bessere nach, wo nicht. Stelle mir dann im Chat die verbleibenden offenen Fragen. Ändere keinen App-Code.
```

---

## Teil D – Ausführung mit Opus (pro Aufgabenblock, neue Session)

```text
Du setzt den Plan in `Revamp_Planung.md` um. Lies zuerst `CLAUDE.md` und dann `Revamp_Planung.md` vollständig
(besonders Abschnitt 1 Prinzipien, 4 Designsystem und 7 Ausführungsplan).

Bearbeite jetzt die Aufgaben <R01 bis R05> in dieser Reihenfolge. Für jede Aufgabe:
1. Halte dich exakt an „Schritte“ und „Nicht anfassen“. Wenn etwas im Plan nicht zum Code passt oder unklar ist,
   entscheide im Sinne der Design-Prinzipien aus Abschnitt 1, notiere die Abweichung unter der Aufgabe in
   `Revamp_Planung.md` („Umsetzungsnotiz“) und mach weiter. Nur bei echten Produktentscheidungen fragst du mich.
2. Erfülle die Akzeptanzkriterien und prüfe sie selbst im Browser-Pane (375×812, Themes dark und sand).
3. Führe die genannten Tests aus: `cd frontend && npm run check`, dann
   `npm run build && npx playwright test smoke a11y`. Alles muss grün sein.
4. Markiere die Aufgabe in `Revamp_Planung.md` als erledigt und committe sie einzeln auf dem aktuellen Branch
   (Nachricht: „R07: <Titel>“). Nicht pushen und keine APK bauen, solange ich es nicht sage.
Zum Schluss: kurze Liste, was erledigt ist, was abweicht und was ich mir auf dem Handy ansehen sollte.
```
