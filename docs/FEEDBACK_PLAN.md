# Feedback-Planung (Screenshot-Runde, Nov 2026)

Sammelt Änderungswünsche aus den Screenshots. Wird nach und nach ergänzt.
Status: `[ ]` offen · `[~]` in Arbeit · `[x]` erledigt — Umsetzung 2026-11-11; seit 2026-11-12 durch den Revamp (`Revamp_Planung.md`, R01–R28) überholt, dort ist der aktuelle Stand beschrieben (Screenshot-Baselines in `e2e/visual.spec.ts` müssen im CI-Container neu erzeugt werden).

---

## 1. Food-Detail: „Your day afterwards“ (Bild 1 + 2)

Datei: `frontend/src/components/drawer/FoodDetail.tsx` (Abschnitt ab ca. Z. 283)

**Problem**
- Der Block „Your day afterwards“ nimmt viel Höhe ein. Wenn der Ziffernblock offen ist, liegt dieser darüber und schneidet den Block mitten in der Protein-Zeile ab (Bild 1). Darüber verschwindet auch die Überschrift „Food Breakdown“ halb hinter dem Block (sichtbar als abgeschnittenes „…d Breakdo…“).
- Für Nutzer ist schwer zu erkennen, was gemeint ist: „69 / 2,618 kcal +69“ mischt Tagessumme, Ziel und Anteil dieses Lebensmittels in einer Zeile.

**Geplante Änderung**
- [x] Den großen Block „Your day afterwards“ entfernen und durch eine **kompakte, oben angepinnte Zeile** ersetzen, direkt unter der Kopfzeile mit 69 kcal / P / F / C des Lebensmittels:
  - Zeile 1 (Lebensmittel, wie bisher groß): `69 kcal · 6 P · 4.8 F · 0.7 C`
  - Zeile 2 (klein, gedämpft): `Tag danach: 1.737 / 2.618 kcal · P 207 / 194 · F 57 / 62 · C 88 / 321`
  - Optional ein einziger dünner Balken für kcal (gegessen = voll, dieses Lebensmittel = heller Abschnitt). Keine eigene Karte mehr.
- [x] Die angepinnte Zeile bleibt beim Scrollen und beim offenen Ziffernblock sichtbar (sticky im Kopf des Drawers, nicht im Scrollbereich).
- [x] Neutral bleiben: kein Rot beim Überschreiten (Adherence-Neutralität), nur Zahlen.
- [x] Beschriftung klar: „Heute nach dem Eintragen“ statt „Your day afterwards“ (EN: „Today after logging“), Übersetzung in `i18n/de.ts`.

## 2. Mengeneingabe: Einheit vs. Menge klarer trennen (Bild 2)

Datei: `frontend/src/components/drawer/FoodDetail.tsx` (Mengenfeld, Chips `g / kcal / P / F / C`, Schnellwerte `50 / 100 / 150 …`)

**Problem**
- Die Einheiten-Chips (`g`, `kcal`, `P`, `F`, `C`) und die Mengen-Chips (`As last time · 210 g`, `50`, `100`, `150`, …) sehen identisch aus (gleiche Pillen, gleiche aktive Farbe). Man erkennt nicht, dass die erste Reihe *wählt, worin man eingibt* und die zweite Reihe *eine Menge setzt*.

**Geplante Änderung**
- [x] Einheitenwahl als **Segmented Control** direkt am Eingabefeld (z. B. rechts im Feld statt des festen „g“-Suffixes, oder als zusammenhängende Leiste unter dem Feld) mit Label „Eingabe in“. Aktives Segment mit Fläche `surface-3`/Rand, **nicht** in Akzentorange.
- [x] Mengen-Chips bleiben Pillen, aber mit Einheit im Text (`50 g`, `100 g`, bei kcal-Modus `100 kcal` usw.) und mit kleinem Label „Schnellwahl“. Nur diese Reihe nutzt die Akzentfarbe für den aktiven Wert.
- [x] „As last time · 210 g“ visuell abgesetzt (z. B. Outline mit Verlaufs-Icon), da es eine andere Art von Vorschlag ist.
- [ ] Der Log-Button zeigt immer die umgerechneten Gramm, auch im P/F/C/kcal-Modus (z. B. „Log 50 g (20 g P) at 22:00“). *Offen: der Button nennt die Menge in der gewählten Portion; die Umrechnung steht neben der Umschaltleiste („= 54 g“).*

## 3. Journal: vergangene Stunden einklappen (Bild 3)

Datei: `frontend/src/views/FoodLog.tsx` (Stundentimeline 06:00–23:00)

**Regel**
- [x] Nur für **heute**: Alle *leeren* Stunden, die weiter als 2 Stunden vor der aktuellen Uhrzeit liegen, werden zu einer Zeile zusammengeklappt.
  - Beispiel 13:46 Uhr: Grenze = 11:00. Leere Stunden 06:00–10:00 → eingeklappt; ab 11:00 normal sichtbar.
  - Stunden **mit Einträgen** bleiben immer sichtbar. Liegen leere Stunden zwischen gefüllten (z. B. 06 leer, 07 gefüllt, 08–10 leer), entstehen mehrere eingeklappte Gruppen.
- [x] Eingeklappte Gruppe: eine schmale Zeile auf der Timeline, z. B. `06:00 – 10:00 · ausblenden ▾`, leicht ausgegraut (`text-muted`, reduzierte Deckkraft), Antippen klappt auf. Aufgeklappte Stunden ebenfalls leicht ausgegraut (vergangen), „+“ bleibt nutzbar.
- [x] Vergangene Tage: alle leeren Stunden eingeklappt. Zukünftige Tage: alles offen.
- [x] Aufklapp-Zustand nur pro Ansicht merken (kein Persistieren), Uhrzeitgrenze aktualisiert sich zur vollen Stunde.
- [x] „Alle Stunden zeigen“ (Tag bearbeiten) schaltet das Einklappen weiterhin ab.
- [x] Logik als reine Funktion in `src/lib/timeline.ts` (`foldBefore` + `collapseEmptyHours`, Tests in `timeline.test.ts`): Eingabe = Stunden mit Einträgen, aktuelle Uhrzeit, Tagestyp → Ausgabe = Liste aus Stunden und eingeklappten Gruppen.

## 4. Overview: „Day in detail“ ersetzt die obere Tagesübersicht (Bild 4)

Dateien: `frontend/src/views/Dashboard.tsx`, bestehende Today-Karte + Day-in-detail-Karte

**Geplante Änderung**
- [x] Die Karte „Day in detail“ (kcal groß, gestapelter Makrobalken, P/F/C mit Zielmarke) wandert **ganz nach oben** und ersetzt die bisherige Tageskarte. Der separate Abschnitt „Day in detail“ weiter unten entfällt.
- [x] Zeigt standardmäßig **heute** (aktuell zeigt Bild 4 „Tue, Nov 3“ – Tagewahl über Week-Liste bleibt möglich).
- [x] Neuer Umschalter (Segmented Control) in der Karte: **Gegessen | Übrig**
  - *Gegessen*: `1.682 kcal`, `173 / 194 g` …
  - *Übrig*: `936 kcal übrig`, `21 g übrig` … (Balken bleiben Fortschritt gegessen/Ziel, damit sie beim Umschalten nicht springen). Bei Überschreitung neutral „120 kcal über Ziel“, keine Rotfärbung.
  - Auswahl lokal merken (`localStorage`, try/catch) – reine Ansichtsvorliebe.
- [x] Rechte Spalte „Target / Left“ entsprechend vereinfachen (im Modus „Übrig“ zeigt sie Gegessen, und umgekehrt).
- [ ] Nebenbei (Bild 4): Der Seitenkopf überlappt beim Scrollen mit Inhalt („2,520 kcal / Last 7 days“ scheint durch den Header) → Header-Hintergrund/Blur prüfen.

## 5. Health Connect: kein Hinweis bei jedem App-Start

Dateien: `frontend/src/store/health.ts` (`installHealthSync`, Z. ~153–166), `frontend/src/views/Settings.tsx` (More-Seite)

**Problem**
- Beim Öffnen/Zurückkehren in die App erscheint jedes Mal ein Toast „Health Connect: imported …“, sobald z. B. neue Schritte da sind – also praktisch immer.

**Geplante Änderung**
- [x] Toast in `installHealthSync` entfernen. Sync läuft still im Hintergrund. Ein Toast nur noch bei manuellem „Jetzt synchronisieren“ in den Einstellungen bzw. bei Fehlern, die der Nutzer beheben muss (Berechtigung entzogen) – letzteres höchstens einmal pro Sitzung.
- [x] Ergebnis des letzten Syncs speichern (Zeitpunkt, was importiert wurde, Fehlerstatus) – existiert teilweise schon im device-lokalen State (`lib/appState.ts`, „last import“).
- [x] **More-Seite, ganz oben**: Status-Zeile/Karte, **nur sichtbar wenn Health Connect aktiviert ist**:
  - Verbunden: `● Health Connect verbunden · zuletzt synchronisiert 10:14` (+ kurz was zuletzt kam, z. B. „1 Wiegung, 1 Schritttag“)
  - Problem: `● Health Connect getrennt – Berechtigungen prüfen` (antippen → Health-Connect-Bereich)
  - Antippen öffnet den Health-Connect-Abschnitt; optional Button „Jetzt synchronisieren“.
- [x] Ist Health Connect aus (oder im Browser), wird die Zeile nicht angezeigt.

---

## Reihenfolge (Vorschlag)

1. Punkt 5 (klein, sofort spürbar)
2. Punkt 1 + 2 (gleiche Datei, zusammen umsetzen)
3. Punkt 3 (reine Logik + Tests, dann UI)
4. Punkt 4 (Overview-Umbau)

Nach Umsetzung: `npm test`, Screenshots der betroffenen Ansichten in hell/dunkel prüfen.
