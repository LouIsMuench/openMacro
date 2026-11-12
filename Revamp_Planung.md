# Revamp-Planung openMacro

Stand: Teile A bis C abgeschlossen, 2026-11-11. Diese Datei ist die einzige Quelle für die spätere Umsetzung.
In der Planung wurde kein App-Code geändert.

Lesehilfe:
- Maßnahmen haben eine Kennung in eckigen Klammern, z. B. `[E-03]`. Teil C (Ausführungsplan) verweist darauf.
- „Datei:Zeile“ bezieht sich auf den Stand von Commit `f74e623` (Branch `redesign/ui`). Zeilen können sich verschieben; der genannte Code-Ausschnitt ist maßgeblich.
- Pfade ohne Präfix liegen unter `frontend/src/`.
- Texte stehen als `EN-Schlüssel` → „Deutsch“. Jeder neue Text braucht beides (`i18n/de.ts`).

---

## 0. Zusammenfassung

**Was sich für Nutzer ändert**

Die App behält ihre vier Bereiche und das „+“. Neu ist, dass jede Aufgabe genau einen Weg hat: Das „+“ öffnet sofort die Suche, nur der Teller trägt mehrere Lebensmittel ein, und jeder Knopf nennt, was er wohin einträgt. Jede Änderung lässt sich mit „Rückgängig“ zurücknehmen. Das Tagebuch zeigt mehr vom Tag und hat feste Plätze für Gewicht, Schritte und Wasser. Plan, Übersicht und Einstellungen verlieren ihre Dopplungen. Berechnungen (Trend, Verbrauch, Check-in) bleiben unverändert.

**Neue Hauptfarbe**

Orange verschwindet. Vorgeschlagen ist **Pflaume** (`#55306b` im Sand-Theme, `#d6a8e4` im dunklen Theme) für Aktionen. Eine gewählte Option ist eine getönte Fläche mit Rand statt einer gefüllten Pille. Kalorien werden neutral (Textfarbe); Farbe tragen nur Protein, Fett und Kohlenhydrate. Die Sand-Flächen bleiben Zeichen für Zeichen. Rot gibt es nirgends.

**Die fünf größten Verbesserungen**

1. Eintragen: „+“ → Lebensmittel → Eintragen in drei Taps statt vier, ohne Zwischenmenü (R10–R13).
2. Rückgängig für alles, Bestätigung unten, und das Tagebuch springt zum neuen Eintrag (R06, R14).
3. Eine Mengeneingabe und eine Tastatur in der ganzen App (R08).
4. Tagebuch mit kleinerem Kopf und der Zeile „Tageswerte“; Bearbeiten und Kopieren über eine Frage „Wohin?“ statt einer Zwischenablage (R16, R17).
5. Klare Farbrollen und Bedienelemente mit mindestens 44 px, automatisch geprüft (R01, R02, R07, R26).

**Umfang**

37 Aufgaben in fünf Blöcken: Designsystem (R01–R04), Bausteine (R05–R09), Flows (R10–R25), Abschluss der Oberfläche (R26–R28), KI-Modul mit den drei festgelegten Funktionen (R30–R38). Jede Aufgabe ist ein Commit. Der KI-Block lässt sich weglassen, ohne dass der Rest davon abhängt.

**Entscheidungen** (alle am 2026-11-11 entschieden: die Empfehlungen aus Abschnitt 8.2 gelten, siehe 8.1)

- Palette B „Pflaume“ (F-5), Kalorien neutral (F-6), Fett-Blau im Sand-Theme wird `#3f62a6` (F-7), heller Navy-Knopf (F-8), Löschen ohne Rot (F-9), App-Icon bleibt dunkel (F-10).
- Tagebuch-Leiste entfällt (F-2), Scan öffnet die Detailseite (F-3), Erklär-Karten entfallen (F-4), keine Namen anderer Apps in der Oberfläche (F-1).
- KI: OpenAI-kompatible Schnittstelle mit freier Wahl von Anbieter und Modell, Vorgabe OpenRouter (Nachtrag 2026-11-11), feste Zugriffsregel im Web-Build (F-11), Vorgabe-Modell „Genau“ (F-12), Spracheingabe aus by default mit Hinweis (F-13).

**Was dieser Plan nicht belegt**

Die neue Palette ist gerechnet, aber nicht in der laufenden App gesehen worden. Kamera-Scan, Import, Editoren und Touch-Gesten wurden im Audit nur im Code geprüft. Alles, was eine APK braucht (Keystore, Kamera- und Mikrofon-Berechtigung, Widget, Icon), bleibt ungeprüft, bis du eine APK bauen lässt.

---

## 1. Design-Prinzipien

An diesen acht Sätzen wird jede Entscheidung gemessen. Wenn ein Vorschlag gegen einen Satz verstößt, gilt der Satz.

1. **Eine Aufgabe, ein Weg.** Für jede Aufgabe gibt es genau einen Haupteinstieg. Abkürzungen dürfen existieren, führen aber in denselben Bildschirm im selben Zustand. Zwei Knöpfe, die dasselbe tun, sind ein Fehler.
2. **Der häufigste Fall braucht höchstens drei Taps und keine Tastatur.** Der häufigste Fall ist: etwas essen, das man schon einmal eingetragen hat, in der gewohnten Menge.
3. **Jederzeit sichtbar: was, wohin, wie viel.** Bevor man bestätigt, steht auf dem Knopf, was eingetragen wird, an welchem Tag und zu welcher Uhrzeit. Kein Knopf trägt still mehr ein, als er nennt.
4. **Alles ist umkehrbar.** Jede schreibende Aktion zeigt eine Bestätigung mit „Rückgängig“. Rückfragen („Wirklich?“) gibt es nur, wenn Rückgängig technisch nicht möglich ist. Nichts geht still verloren, nichts wird still verworfen.
5. **Neutral und ruhig.** Zahlen statt Urteile. Über dem Ziel ist kein Fehler: kein Rot, kein Warnsymbol, kein Ausrufezeichen. Eine Zahl steht pro Bildschirm nur einmal.
6. **Daumen zuerst.** Die Hauptaktion liegt unten, Lesbares oben. Jedes Ziel ist mindestens 44 × 44 px groß. Was man oft antippt, liegt im unteren Drittel.
7. **Eine Eingabe, überall gleich.** Mengen, Gewichte und Uhrzeiten werden überall mit demselben Baustein eingegeben und nach derselben Regel gespeichert.
8. **Lokal ist der Normalfall und sichtbar.** Alles, was das Netz braucht, ist beschriftet, optional und funktioniert offline mit einer klaren Meldung statt eines Fehlers.

---

## 2. Informationsarchitektur heute → Vorschlag

### 2.1 Heute

Navigation (`components/TabBar.tsx`): Kapsel mit Übersicht, Tagebuch, Plan, Mehr; daneben das runde „+“.

| Ort | Was dort lebt | Auffälligkeit |
|---|---|---|
| „+“ im Dock | öffnet das Sheet „Schnellzugriff“ (`components/Sheets.tsx:58-91`) mit 8 Zielen | „Suche“ und „Deine Lebensmittel“ tun dasselbe (beide `log('search')`, Z. 74 und 77). „Tag bearbeiten“ ist kein Eintrag, steht aber hier. |
| Tagebuch, Leiste unten | Rezepte, Barcode, Gewicht, Suche (`views/FoodLog.tsx:367-382`) | Dieselben vier Ziele wie im Schnellzugriff, nur als Symbole ohne Text. Kostet dauerhaft 68 px Höhe. |
| Tagebuch, Stunde | „+“ an jeder Stunde; Tippen auf die Uhrzeit | Die Uhrzeit ist ein Knopf mit zwei Bedeutungen: leere Stunde → Logger, gefüllte Stunde → Stunden-Menü (`FoodLog.tsx:292-298`). |
| Tagebuch, Kopf | Datum wählen, „Verbleibend anzeigen“, „Tag bearbeiten“ | „Verbleibend anzeigen“ nutzt das Regler-Symbol (`FoodLog.tsx:203`). Dasselbe Symbol bedeutet in der Übersicht „Einstellungen“ (`views/Dashboard.tsx:174`). |
| Übersicht | Tageskarte, Up next, Wochenbericht, Woche, Verläufe, Energiebilanz, Regelmäßigkeit, Nährstoffe, Körper, Aktivität, „Mehr“ | Seite ist 3.726 px lang (4,6 Bildschirme). Abschnitt „Mehr“ unten (`Dashboard.tsx:350-367`) wiederholt zwei Zeilen aus dem Tab „Mehr“. |
| Plan | Check-in-Streifen, Links „Ziel“ und „Check-in“, Adaptiver Plan, Ziel, Verlauf | Drei Wege zum Check-in auf einem Bildschirm (`views/Strategy.tsx:77`, `84`, `102`). „Neues Ziel“ und „Ziel bearbeiten“ öffnen dasselbe Sheet (`Strategy.tsx:149-156`). |
| Mehr | Deine Daten (3 Zeilen), Einstellungen (7 Unterseiten), darunter 6 lose Zeilen mit Auswahlfeldern | Drei Unterseiten haben dasselbe Zahnrad-Symbol (`views/More.tsx:53-66`). Darstellung, Einheiten und Sprache hängen ohne Überschrift unter der Liste. |

Begriffe, die heute für dieselbe Sache nebeneinander stehen (deutsche Oberfläche):

| Sache | Heutige Wörter | Fundstelle |
|---|---|---|
| etwas eintragen | „Loggen“, „eintragen“, „hinzufügen“, „Schnell hinzufügen“ | Drawer-Titel, Knöpfe, Tabs |
| wöchentliche Zielanpassung | „Check-in“, „Programm-Update“, „Ziele aktualisieren“ | `Strategy.tsx`, `strategy/CheckInSheet.tsx:69` |
| Tagesziele | „Adaptiver Plan“, „Programm“, „Ziele“ | `Strategy.tsx:92`, `CheckInSheet.tsx:78` |
| gespeicherte Kombination | „Mahlzeit“ (mehrere Lebensmittel) und „Rezept“ (ein Lebensmittel aus Zutaten) | Suche zeigt beide ohne Erklärung |
| Mehrfachauswahl | „Teller“ (Logger) und „Auswahl“ (Tagebuch) | `drawer/Plate.tsx`, `FoodLog.tsx:41` |

### 2.2 Vorschlag

Die vier Tabs und das „+“ bleiben. Geändert wird, was wo lebt.

| Bereich | Aufgabe in einem Satz | Inhalt nach dem Revamp |
|---|---|---|
| **+** | „Ich trage Essen ein.“ | Öffnet direkt den Logger (kein Zwischen-Sheet). `[E-01]` |
| **Tagebuch** | „Was habe ich an diesem Tag gegessen, gewogen, getrunken?“ | Zeitleiste; darüber eine Zeile „Tageswerte“ mit Gewicht, Schritten und Wasser `[J-03]`. Die Leiste unten entfällt `[E-02]`. |
| **Übersicht** | „Wie läuft es?“ | Tageskarte, Up next, Woche (kompakt), Verläufe. Datenpflege-Zeilen entfallen hier `[O-04]`. |
| **Plan** | „Was ist mein Ziel und was sind meine Tagesziele?“ | Ein Check-in-Einstieg, ein Ziel-Einstieg `[P-01]`, `[P-02]`. |
| **Mehr** | „App einstellen und Daten pflegen.“ | Drei Gruppen mit Überschrift: Daten, Verbindungen, App `[M-01]`. |

Festgelegte Begriffe (ab jetzt überall, EN-Schlüssel → Deutsch):

| Sache | EN | DE | Ersetzt |
|---|---|---|---|
| Aktion, Essen speichern | `Log` | „Eintragen“ | „Loggen“ |
| Sheet zum Eintragen | `Log food` | „Essen eintragen“ | „Loggen“, „Schnellzugriff“ |
| Makros ohne Lebensmittel | `Quick entry` | „Schnelleintrag“ | „Schnell hinzufügen“ |
| Sammelliste im Logger | `Plate` | „Teller“ | (bleibt) |
| Mehrfachauswahl im Tagebuch | `Selection` | „Auswahl“ | (bleibt) |
| wöchentliche Anpassung | `Check-in` | „Check-in“ | „Programm-Update“, „Ziele aktualisieren“ |
| Tagesziele | `Daily targets` | „Tagesziele“ | „Programm“, „Adaptiver Plan“ |
| gespeicherte Kombination | `Meal` | „Mahlzeit“ | (bleibt, bekommt Untertitel „mehrere Lebensmittel“) |
| Lebensmittel aus Zutaten | `Recipe` | „Rezept“ | (bleibt, bekommt Untertitel „Zutaten, pro Portion“) |

Symbol-Regel: Ein Symbol hat in der ganzen App eine Bedeutung. Das Regler-Symbol steht nur noch für „Ansicht umschalten“ im Tagebuch und wird dort durch einen beschrifteten Umschalter ersetzt `[J-02]`; der Knopf „Einstellungen“ im Kopf der Übersicht entfällt (der Tab „Mehr“ ist immer sichtbar) `[O-05]`.

---

## 3. Flow-Audit

### Methode

- App im Browser-Pane bei 375 × 812 px, Sprache Deutsch, Daten aus „Lokalen Dev-Seed laden“ (257 Lebensmittel, letzte Wiegung im Seed Mitte Oktober 2026, die laufende Woche ist also leer). Themes dark und sand.
- **Getippt:** Onboarding-Bildschirm, Dev-Seed laden, „+“ → Schnellzugriff → Suche, Lebensmittel-Detail, Eintragen, Tagebuch mit Eintrag, Eintrag-Sheet, „+“ an Stunde, Suche mit Text, zwei Lebensmittel auf den Teller, Teller aufklappen, Tabs Scannen und Schnell hinzufügen, Gewicht-Sheet, Übersicht, Trendgewicht-Detail, Plan, Check-in-Sheet, Mehr, Algorithmus-Seite, Theme-Wechsel.
- **Nur im Code gelesen** (im Pane nicht möglich oder nicht ausgeführt): Kamera-Scan (Kamera ist im Pane gesperrt), Online-Suche, Datei-Import, Backup laden, Rezept-Editor, eigenes Lebensmittel, Programm-Sheet, manuelle Ziele, Health Connect, Erinnerungen, Sync, Wisch- und Halte-Gesten (brauchen echte Touch-Eingabe).
- Screenshots wurden während der Sitzung ausgewertet, aber nicht im Repo abgelegt. Für die Umsetzung gelten die Referenzbilder aus `e2e/visual.spec.ts`; sie müssen nach jedem Schritt neu erzeugt werden.
- Touch-Ziele wurden per `getBoundingClientRect` gemessen. Elemente mit der Klasse `hit-44` haben eine unsichtbare Trefferfläche von 44 px und gelten als ausreichend.

Rubrik (je 0–2, Summe /10): Auffindbarkeit · Effizienz · Eindeutigkeit · Feedback und Fehlertoleranz · Barrierefreiheit und Ergonomie.

Übersicht der Scores:

| Nr. | Flow | Heute | Ziel |
|---|---|---|---|
| 3.1 | Erster Start und Onboarding | 6 | 10 |
| 3.2 | Import und Backup laden | 6 | 10 |
| 3.3 | Eintragen: Suche → Lebensmittel → Menge | 5 | 10 |
| 3.4 | Barcode | 6 | 10 |
| 3.5 | Schnelleintrag | 6 | 10 |
| 3.6 | Teller (mehrere Lebensmittel), Mahlzeit speichern | 4 | 10 |
| 3.7 | Rezept und eigenes Lebensmittel | 5 | 10 |
| 3.8 | Up next / gewohnte Mahlzeit | 7 | 10 |
| 3.9 | Eintrag bearbeiten, löschen, kopieren, verschieben | 6 | 10 |
| 3.10 | Gewicht, Körperfett, Schritte | 6 | 10 |
| 3.11 | Tagebuch lesen | 6 | 10 |
| 3.12 | Übersicht und Detailseiten lesen | 6 | 10 |
| 3.13 | Plan: Check-in, Ziel, Diet Break, Programm | 5 | 10 |
| 3.14 | Mehr / Einstellungen | 5 | 10 |
| 3.15 | Querschnitt | 5 | 10 |

---

### 3.0 Schwerpunkt: Eintrag hinzufügen – das Modell

#### Mentales Modell (ein Satz)

> „Plus öffnet immer denselben Logger für den Tag und die Uhrzeit, die oben stehen; was ich dort antippe, landet auf dem Teller, und ein Knopf trägt den Teller ein.“

#### Karte der heutigen Einstiege

| # | Einstieg | Taps bis zur Suche | Vorbelegte Uhrzeit | Code |
|---|---|---|---|---|
| 1 | „+“ im Dock → Schnellzugriff → „Suche“ | 2 | aktuelle Stunde | `TabBar.tsx:57`, `Sheets.tsx:74` |
| 2 | „+“ → „Deine Lebensmittel“ | 2 | aktuelle Stunde | `Sheets.tsx:77` (identisch mit 1) |
| 3 | „+“ → „Rezepte“ | 2 | aktuelle Stunde | `Sheets.tsx:71`, Suche gefiltert auf Rezepte |
| 4 | „+“ → „Barcode“ | 2 | aktuelle Stunde | `Sheets.tsx:72` |
| 5 | „+“ → „Schnell hinzufügen“ | 2 | aktuelle Stunde | `Sheets.tsx:78` |
| 6 | „+“ → „Neues Rezept“ | 2 | aktuelle Stunde | `Sheets.tsx:79` |
| 7 | Tagebuch-Leiste: Rezepte / Barcode / Suche | 1 | aktuelle Stunde | `FoodLog.tsx:371-374` |
| 8 | „+“ an einer Stunde | 1 | diese Stunde | `FoodLog.tsx:301-307` |
| 9 | Tippen auf die Uhrzeit einer leeren Stunde | 1 | diese Stunde | `FoodLog.tsx:295` |
| 10 | Up next: „Eintragen“ (direkt) oder Karte (öffnet Logger) | 1 | übliche Stunde | `foodlog/NextMealCard.tsx:35`, `store/usualMeal.ts:57` |
| 11 | Im Logger: Tabs Scannen / Schnell hinzufügen / Suche | – | – | `FoodDrawer.tsx:228-245` |
| 12 | Im Logger: Knöpfe „+ Lebensmittel“ / „+ Rezept“ | – | – | `drawer/CatalogSearch.tsx:193-208` |

Warum es so viele sind: Der Logger hat intern drei gleichrangige Tabs. Jeder äußere Einstieg ist eine Abkürzung auf einen Tab oder einen Filter. Weil das „+“ im Dock nicht weiß, welcher Tab gemeint ist, fragt es per Sheet nach. Das Tagebuch hat dieselbe Frage mit einer eigenen Leiste beantwortet. So entstanden zwei Menüs für dieselbe Entscheidung, plus die Stunden-Knöpfe.

Dazu kommen zwei Wege, etwas zu speichern:
- Zeile antippen → Detailseite → „… um 11:00 eintragen“ (trägt sofort ein) **oder** „Auf den Teller“.
- „+“ an der Zeile → Teller → „Loggen“ im Teller-Fuß.

Die beiden Wege überschneiden sich: Liegt etwas auf dem Teller, trägt der Knopf auf der Detailseite den Teller **mit** ein („3 Lebensmittel um 13:00 eintragen“, `FoodDrawer.tsx:215`, `drawer/FoodDetail.tsx:426-432`). Der Schnelleintrag ignoriert den Teller dagegen und trägt nur sich selbst ein (`FoodDrawer.tsx:308-314`), während der Teller-Fuß darunter sichtbar bleibt.

#### Vorschlag: ein Modell

**Einstiege (drei, alle öffnen denselben Logger im selben Zustand „Suche“):**

1. **„+“ im Dock** → Logger. Tag = gewählter Tag im Tagebuch, sonst heute. Stunde = jetzt (06–23 begrenzt, wie `defaultLogHour`). `[E-01]`
2. **„+“ an einer Stunde** im Tagebuch → Logger mit dieser Stunde.
3. **Up next** → trägt mit einem Tap ein (mit Rückgängig). Tippen auf den Text der Karte öffnet den Logger mit vorbelegtem Teller.

Es entfallen: das Sheet „Schnellzugriff“ `[E-01]`, die Leiste unten im Tagebuch `[E-02]`, die Logger-Tabs `[E-03]`, der Knopf-Doppelsinn der Uhrzeit `[J-04]`.

**Was wo passiert:**

- Scannen ist ein Knopf im Suchfeld (rechts). Schnelleintrag, Mahlzeiten, Rezepte und Favoriten sind Filter-Chips direkt unter dem Suchfeld. Neues Lebensmittel und neues Rezept stehen am Ende der Liste und im leeren Suchergebnis. `[E-03]`
- Gewicht ist kein Essen und gehört nicht in den Logger. Es bekommt einen festen, sichtbaren Platz in der Zeile „Tageswerte“ im Tagebuch und in „Up next“ `[J-03]`.
- Als Beschleuniger: langes Drücken auf das „+“ im Dock zeigt drei Ziele (Scannen, Schnelleintrag, Gewicht). Das ist eine Abkürzung, kein eigener Weg; alles ist auch ohne sie erreichbar. `[E-04]`

**Eine Regel fürs Speichern:** `[E-05]`

- Der Teller ist der einzige Ort, der mehrere Lebensmittel einträgt.
- Detailseite, Teller leer: Hauptknopf „Eintragen · 12:00“ trägt genau dieses Lebensmittel ein. Zweitknopf „Auf den Teller“.
- Detailseite, Teller nicht leer: Hauptknopf „Auf den Teller (3)“. Es gibt keinen Knopf, der den Teller von hier aus einträgt. Der Teller-Fuß bleibt sichtbar und trägt ein.
- Schnelleintrag: Teller leer → „Eintragen · 12:00“. Teller nicht leer → „Auf den Teller“ (der Schnelleintrag wird eine Teller-Zeile).
- Der Teller-Knopf nennt immer Anzahl und Uhrzeit: „3 eintragen · 12:00“.

**Wireframes** (375 px breit; `▓` = Hauptknopf, `[ ]` = Knopf, `( )` = Chip)

Zustand 1 – geschlossen (Tagebuch, heute 11:48):

```
┌───────────────────────────────────────┐
│ MI., 11. NOV.               [📅] [⋮]  │
│ Heute                                 │
│  Mo  Di  Mi  Do  Fr  Sa  So           │
│   9  10 (11) 12  13  14  15           │
│ 350 / 2.618 kcal      [Gegessen|Übrig]│  ← bleibt beim Scrollen stehen
├───────────────────────────────────────┤
│ P 61/194    F 2/73    K 20/296        │  ← scrollt mit
│ (⚖ Gewicht +) (👣 – ) (💧 0 ml +)     │  ← Tageswerte
│ ┌ Jetzt 12:00 · üblich ─────────────┐ │
│ │ Haferflocken, Magerquark +1       │ │
│ │ 640 kcal · 52 P        ▓Eintragen▓│ │
│ └───────────────────────────────────┘ │
│ 06:00 – 08:00 · leer               ⌄  │
│ 09:00  [+]                            │
│ 11:00  [+]            350 kcal        │
│        (M) Magerquark   500 g  350    │
│ 12:00  [+]                            │
│                                       │
│  ( Übersicht Tagebuch Plan Mehr ) (▓+▓)│
└───────────────────────────────────────┘
```

Zustand 2 – Logger, Suche leer (direkt nach „+“):

```
┌───────────────────────────────────────┐
│ [✕]  Essen eintragen   (Heute · 12:00 ⌄)│
│ ┌───────────────────────────────┬───┐ │
│ │ 🔍 257 Lebensmittel durchsuchen│ ▥ │ │  ▥ = Scannen
│ └───────────────────────────────┴───┘ │
│ (Alle)(Favoriten)(Mahlzeiten)(Rezepte)(Schnelleintrag)│
│                                       │
│ UM 12:00 MEIST                        │
│ Wie gestern um 12:00 · 3 Einträge 640 kcal   [+] │
│ Basmati Reis        40 g · 142 kcal   [+] │
│ Hähnchenbrust      200 g · 220 kcal   [+] │
│ ZULETZT UND HÄUFIG                    │
│ Magerquark         500 g · 350 kcal   [+] │
│ Eier               210 g · 288 kcal   [+] │
│ …                                     │
│ [+ Neues Lebensmittel] [+ Neues Rezept]│
├───────────────────────────────────────┤
│ (Teller-Fuß nur sichtbar, wenn Teller nicht leer) │
└───────────────────────────────────────┘
```

Zustand 3 – Logger, Ergebnis (Text „reis“, ein Lebensmittel schon auf dem Teller):

```
┌───────────────────────────────────────┐
│ [✕]  Essen eintragen   (Heute · 12:00 ⌄)│
│ ┌───────────────────────────────┬───┐ │
│ │ 🔍 reis                    [✕]│ ▥ │ │
│ └───────────────────────────────┴───┘ │
│ DEIN KATALOG · 2                      │
│ Basmati Reis        40 g · 142 kcal  [✓] │  ← ✓ = liegt auf dem Teller, Tap nimmt es herunter
│ Bio Basmati Reis   100 g · 360 kcal  [+] │
│ ONLINE · OPEN FOOD FACTS              │
│ [🔍 „reis“ online suchen]             │  offline: „Offline – nur dein Katalog“
│ Nichts Passendes?                     │
│ [+ „reis“ als Lebensmittel anlegen]   │
├───────────────────────────────────────┤
│ Teller · 1 · 142 kcal ⌃   ▓1 eintragen · 12:00▓│
└───────────────────────────────────────┘
```

Zustand 4 – Lebensmittel-Detail (Teller leer):

```
┌───────────────────────────────────────┐
│ [‹]  Magerquark                 [♡][⋯]│  ⋯ = Bearbeiten, Duplizieren, Teilen,
│                                       │      Einheit, Nährwerte, Löschen
│   [−]  ┌──────────────┐ (g ⌄)  [+]    │
│        │     500      │               │
│        └──────────────┘               │
│ (↺ Wie zuletzt 250 g)(100 g)(250 g)(500 g)(1 Becher)│
│ Eingabe in  [ g | kcal | P | F | K ]  │
│                                       │
│ 350 kcal    61 P     2 F     20 K     │
│ Heute danach  700 / 2.618 kcal        │
│ ▬▬▬▬▬▭▭▭▭▭▭▭▭▭▭▭  P 122/194 F 4/73 K 40/296│
│                                       │
│ ⌄ Nährwerte im Detail (scrollt)       │
├───────────────────────────────────────┤
│ [Auf den Teller]  ▓Eintragen · 12:00▓ │
└───────────────────────────────────────┘
```

Mit Teller ≥ 1 lautet der Fuß: `▓Auf den Teller (2)▓`, darunter der Teller-Fuß aus Zustand 3.

Zustand 5 – Teller aufgeklappt:

```
┌───────────────────────────────────────┐
│ Teller · 2 Lebensmittel         [⌄]   │
│ Basmati Reis        [ 40 ] g     [🗑] │  Zeile ≥ 48 px, 🗑 ≥ 44 px
│ Bio Basmati Reis    [100 ] g     [🗑] │
│ 502 kcal · 11 P · 111 K · 3 F         │
│ Heute danach 852 / 2.618 kcal         │
│ [Als Mahlzeit speichern] [Teller leeren]│  beide als Knöpfe, „leeren“ mit Rückgängig
│ ▓2 eintragen · 12:00▓                 │
└───────────────────────────────────────┘
```

Zustand 6 – Bestätigung (zurück im Tagebuch):

```
┌───────────────────────────────────────┐
│ Heute                                 │
│ 852 / 2.618 kcal                      │
│ 11:00  [+]            350 kcal        │
│        (M) Magerquark   500 g  350    │
│ 12:00  [+]            502 kcal        │  ← Stunde ist in den sichtbaren Bereich gescrollt
│      ▒ (B) Basmati Reis  40 g  142 ▒  │  ← neue Einträge 1,2 s leicht hervorgehoben
│      ▒ (B) Bio Basmati  100 g  360 ▒  │
│                                       │
│ ┌───────────────────────────────────┐ │
│ │ 2 Einträge um 12:00   [Rückgängig]│ │  ← Meldung unten, über dem Dock, 5 s
│ └───────────────────────────────────┘ │
│  ( Übersicht Tagebuch Plan Mehr ) (▓+▓)│
└───────────────────────────────────────┘
```

**Taps im Vergleich** (bekanntes Lebensmittel, gewohnte Menge, über das „+“ im Dock):

| Fall | Heute | Soll |
|---|---|---|
| ein Lebensmittel, gewohnte Menge | 4 (+ → Suche → Zeile → Eintragen) | 3 (+ → „+“ an Zeile → Eintragen) |
| ein Lebensmittel, Menge über Chip | 5 | 4 (+ → Zeile → Chip → Eintragen) |
| drei Lebensmittel | 6 (+ → Suche → 3 × „+“ → Loggen) | 5 (+ → 3 × „+“ → Eintragen) |
| gewohnte Mahlzeit | 1 (Up next) | 1 |
| Scannen | 2 bzw. 1 über Tagebuch-Leiste | 2 (+ → ▥), 1 per langem Druck `[E-04]` |

**Neue und geänderte Texte für den Logger:**

| EN-Schlüssel | Deutsch |
|---|---|
| `Log food` | „Essen eintragen“ |
| `Log · {time}` | „Eintragen · {time}“ |
| `Log {n} · {time}` | „{n} eintragen · {time}“ |
| `Add to plate ({n})` | „Auf den Teller ({n})“ |
| `Usually at {time}` | „Um {time} meist“ |
| `Recent and frequent` | „Zuletzt und häufig“ |
| `Quick entry` | „Schnelleintrag“ |
| `Offline – your catalog only` | „Offline – nur dein Katalog“ |
| `Create “{q}” as a food` | „„{q}“ als Lebensmittel anlegen“ |
| `{items} at {time}` | „{items} um {time}“ (Bestätigung, mit „Rückgängig“) |
| `Plate cleared` | „Teller geleert“ |
| `On the plate – tap to remove` | „Auf dem Teller – tippen zum Entfernen“ (Screenreader-Name von ✓) |

---

### 3.1 Erster Start und Onboarding

**Ist-Ablauf** (`views/Onboarding.tsx`)
1. Ein Bildschirm mit vier Karten: „Neu starten“, „Aus einer anderen App importieren“, „Backup wiederherstellen“, (lokal) „Dev-Seed“.
2. „Neu starten“: Geschlecht, Einheiten, Alter, Größe, Gewicht, Aktivität (Auswahlfeld), Ziel (3 Knöpfe), Startverbrauch erscheint, „Los geht’s“.
3. Danach vier Erklär-Karten (`components/Intro.tsx`), dann das leere Tagebuch.

**Score 6/10**
- Auffindbarkeit 2: Alles steht auf einem Bildschirm.
- Effizienz 1: Neun Eingaben ohne Vorbelegung auf einer Seite; drei Zahlenfelder nebeneinander sind bei 375 px je 77 px breit.
- Eindeutigkeit 1: Der Untertitel beginnt mit einem Formelnamen („Startverbrauch nach Mifflin-St Jeor“, `Onboarding.tsx:146`). Man sieht den Startverbrauch, aber nie die Tagesziele, die daraus folgen. Das Ziel hat drei feste Raten ohne Zielgewicht.
- Feedback 1: Fehlerhinweis erst unter dem Knopf, klein und rechtsbündig (`Onboarding.tsx:255-263`); das falsche Feld wird nicht markiert. Nach „Los geht’s“ gibt es keine Ergebnis-Seite.
- Barrierefreiheit 1: Zahlenfelder nutzen die System-Tastatur statt des App-Ziffernblocks (`Onboarding.tsx:169`, `195`, `199`). Die Auswahl der Knöpfe zeigt sich nur über Rand- und Textfarbe (`Onboarding.tsx:149`).

**Konkrete Probleme**
- Import-Text nennt drei andere Apps beim Namen (`Onboarding.tsx:268-271`, ebenso `views/More.tsx:30`). Das widerspricht der Regel „keine Namen anderer Ernährungs-Apps“. Siehe offene Frage F-1.
- Die Seite ist nach dem Laden des Seeds im Tagebuch nicht am Anfang (beobachtet: `scrollY = 394`), weil das Onboarding kein Tab-Wechsel ist (`App.tsx:165-167` reagiert nur auf `view`).
- Die Erklär-Karten kommen nach der Eingabe. Wer nicht weiß, wozu die App die Daten braucht, soll sie trotzdem zuerst eintragen.

**Soll-Ablauf** `[ON-01]` bis `[ON-05]`
1. Schritt 1 „Willkommen“: ein Satz („Deine Daten bleiben auf diesem Gerät.“), drei Wege als große Zeilen: „Neu starten“, „Daten importieren“, „Backup laden“. Sprache oben rechts.
2. Schritt 2 „Über dich“: Geschlecht, Alter, Größe, Gewicht. Ein Feld pro Zeile, App-Ziffernblock (`NumInput`), Einheiten-Umschalter am Feld.
3. Schritt 3 „Alltag“: Aktivität als fünf Zeilen mit je einem Beispielsatz (kein Auswahlfeld).
4. Schritt 4 „Ziel“: Abnehmen / Halten / Zunehmen, darunter Rate als Schieber mit kg pro Woche; Zielgewicht optional.
5. Schritt 5 „Dein Start“: Startverbrauch und die vier Tagesziele (kcal, P, F, K) als Karte, ein Satz „Die ersten Wochen sind eine Schätzung, sie wird mit jedem Eintrag genauer.“, Knopf „Los geht’s“.
6. Danach direkt das Tagebuch mit leerem Zustand, der genau einen Knopf zeigt: „Erstes Essen eintragen“. Die vier Erklär-Karten entfallen als Pflicht; ihr Inhalt steht als Hinweis dort, wo er gebraucht wird (Trendgewicht beim ersten Wiegen, Check-in im Plan).

**Für 10/10 nötig**
- `[ON-01]` Onboarding in fünf Schritte mit Fortschrittsanzeige und „Zurück“ zerlegen; Eingaben bleiben beim Zurückgehen erhalten.
- `[ON-02]` Alle Zahlenfelder auf `NumInput` umstellen; Fehler direkt am Feld, mit Text „Alter zwischen 14 und 100“ (`role="alert"`).
- `[ON-03]` Ergebnis-Schritt mit Tageszielen (Werte aus `computeCoachedTargets`, keine neue Berechnung).
- `[ON-04]` `window.scrollTo(0, 0)` auch beim Wechsel von Onboarding zur App (Abhängigkeit `initialized` in `App.tsx:165`).
- `[ON-05]` Auswahlknöpfe zeigen den gewählten Zustand zusätzlich mit Haken oder Fläche (`chip-selected`), nicht nur mit Farbe.

---

### 3.2 Import aus Tabellen-Exports, Backup laden

(Nur Code gelesen: `views/Settings.tsx:59-211` `TrackerImport`, `594-690` `Backup`.)

**Ist-Ablauf**
1. Onboarding-Karte oder Mehr → „Daten importieren“ → „Dateien wählen“.
2. Dateien werden gelesen; bei vorhandenen Daten erscheint eine Vorschau mit „Ersetzen“ oder „Zusammenführen“.
3. „Ersetzen“ fragt mit einem Browser-Dialog nach (`Settings.tsx:177`).
4. Backup: Mehr → Backup → Datei wählen → wird eingelesen.

**Score 6/10**
- Auffindbarkeit 2: Im Onboarding und unter „Mehr“ vorhanden.
- Effizienz 1: Mehrere Dateien auf einmal möglich; aber kein Hinweis, welche Dateien erwartet werden und wie sie heißen.
- Eindeutigkeit 1: „Kompatible Tabellen-Exporte“ sagt nicht, welche Spalten gebraucht werden. Der Unterschied zwischen „Importieren“ (Tabellen) und „Backup“ (JSON) steht nur im Kleingedruckten.
- Feedback 1: Fehler erscheinen als Zeile mit „⚠️“ und der rohen Fehlermeldung (`Onboarding.tsx:144`). Rückfragen nutzen `confirm()` des Browsers (`Settings.tsx:177`, `191`, `861`): nicht im App-Stil, nicht übersetzbar in der Knopfbeschriftung, kein Rückgängig.
- Barrierefreiheit 1: Datei-Knöpfe sind `label` mit verstecktem `input` – per Tastatur erreichbar, aber ohne sichtbaren Fokusring am Label.

**Soll-Ablauf** `[IM-01]` bis `[IM-04]`
1. „Daten importieren“ zeigt zuerst, was erkannt wird: eine Liste „Erkannte Inhalte“ (Gewicht, Tageswerte, Einträge, Katalog) mit je einem Beispiel-Dateinamen.
2. Dateien wählen → Vorschau-Karte: Zeitraum, Anzahl Tage, Einträge, Lebensmittel, übersprungene Zeilen mit Grund.
3. Zwei Knöpfe: „Zusammenführen“ (Hauptknopf) und „Alles ersetzen“. „Alles ersetzen“ legt vorher automatisch ein lokales Backup an und bietet danach 10 s lang „Rückgängig“.
4. Ergebnis-Seite: „924 Tage importiert“ mit Knopf „Zum Tagebuch“.

**Für 10/10 nötig**
- `[IM-01]` Alle drei `confirm()`-Aufrufe durch ein App-Sheet mit klar benannten Knöpfen ersetzen; destruktive Aktionen legen vorher einen Wiederherstellungspunkt an (`checkpoint()` existiert im Store) und bieten Rückgängig.
- `[IM-02]` Vorschau vor dem Schreiben auch beim ersten Import (heute nur bei vorhandenen Daten).
- `[IM-03]` Fehlertexte in Klartext mit Handlungsvorschlag (EN/DE), rohe Meldung nur unter „Details“.
- `[IM-04]` Ladezustand mit Fortschritt („Datei 2 von 3“), Knopf währenddessen gesperrt mit sichtbarem Grund.

---

### 3.3 Eintragen: Suche → Lebensmittel → Menge → eintragen

**Ist-Ablauf** (über das „+“ im Dock)
1. „+“ → Sheet „Schnellzugriff“ mit 8 Zielen.
2. „Suche“ → Logger öffnet sich auf dem Tab „Suche“. Das Suchfeld hat keinen Fokus (`FoodDrawer.tsx:346`).
3. Zeile antippen → Detailseite. Oder „+“ an der Zeile → Teller.
4. Menge: Feld, −/+, Reihe „Eingabe in“, Reihe Schnellwerte, ggf. Reihe Einheiten.
5. „500 g um 11:00 eintragen“ → Logger schließt, Meldung oben „1 Eintrag um 11:00 geloggt“.

**Score 5/10**
- Auffindbarkeit 1: Das „+“ ist klar, führt aber in ein Menü mit doppelten Zielen statt zur Aufgabe.
- Effizienz 1: Vier Taps für den häufigsten Fall. Nach dem Hinzufügen bleibt der Suchtext stehen; für das nächste Lebensmittel muss man ihn erst löschen.
- Eindeutigkeit 1: Zwei Speicherwege (siehe 3.0). Der Kopf des Logger zeigt „Loggen · Heute · 11:00 · 0 / 2618“ in einer Zeile; die Zahl bricht bei 375 px auf zwei bis drei Zeilen um (beobachtet, `FoodDrawer.tsx:194-198`).
- Feedback 1: Die Bestätigung hat kein „Rückgängig“ (`FoodDrawer.tsx:125`). Sie erscheint oben über dem Wochenstreifen (`App.tsx:99`, `top-20`). Das Tagebuch scrollt nicht zur Stunde: nach dem Eintragen um 11:00 waren 16:00 bis 23:00 sichtbar, der neue Eintrag nicht.
- Barrierefreiheit 1: Siehe Liste.

**Konkrete Probleme**
- Detailseite: Fester Kopf (Name, „Heute nach dem Eintragen“, große Makros) und fester Fuß (4 Reihen) lassen bei 812 px Höhe nur etwa 185 px zum Scrollen (23 % des Bildschirms). Die Aktionen und die Nährwerte sind kaum erreichbar (`drawer/FoodDetail.tsx:260-279`, `309-434`).
- „Löschen“ (entfernt das Lebensmittel aus dem Katalog) steht als dritter Knopf neben „Favorit“ (`drawer/foodActions.ts:44-60`). Es ist rückgängig machbar, aber an dieser Stelle rechnet man mit „diesen Eintrag verwerfen“.
- Zwei Schließen-Knöpfe übereinander: „✕“ (Logger) und „‹“ (zurück zur Suche).
- Touch-Ziele unter 44 px ohne `hit-44`: Zurück-Pfeil 38 × 38 (`FoodDetail.tsx:262`), Segmente „Eingabe in“ 54 × 32 (`FoodDetail.tsx:346-357`), Schnellwerte 32 px hoch (`FoodDetail.tsx:380-395`), Uhrzeit-Auswahl 80 × 31 (`FoodDrawer.tsx:182-193`), „+ Lebensmittel“ / „+ Rezept“ 34 px hoch (`CatalogSearch.tsx:196-205`).
- Uhrzeit ist ein natives Auswahlfeld mit 24 Einträgen (`FoodDrawer.tsx:182-193`). Der Tag lässt sich im Logger nicht ändern.
- Der Tab „Schnell hinzufügen“ bricht auf zwei Zeilen um (`FoodDrawer.tsx:228-245`).
- Nicht übersetzt: `'entry' : 'entries'` (`CatalogSearch.tsx:219`), Abzeichen `'in catalog'` (`CatalogSearch.tsx:317`).
- Der Haken an einer Zeile bedeutet „liegt auf dem Teller“, ein weiterer Tap legt aber ein zweites Exemplar dazu (`drawer/plateActions.ts:9` hängt immer an). Der Screenreader-Name bleibt „… auf den Teller legen“ (`CatalogSearch.tsx:68`).
- Das Sheet setzt beim Öffnen keinen Fokus in den Dialog und gibt ihn beim Schließen nicht zurück (`components/Sheet.tsx:209-218`; `document.activeElement` war nach dem Öffnen `BODY`). Es gibt keine Fokus-Falle.
- Die Zahl im Kopf („0 / 2618“) hat nur ein `title` als Erklärung (`FoodDrawer.tsx:195`); auf Touch-Geräten ist das unsichtbar.

**Soll-Ablauf**: siehe 3.0, Zustände 2 bis 6.

**Für 10/10 nötig**
- `[E-01]` `TabBar.tsx:57`: „+“ ruft `openDrawer()` statt `openSheet('shortcuts')`. Außerhalb des Tagebuchs vorher `selectDate(todayISO())` und `setView('foodlog')` (Logik aus `Sheets.tsx:63-67` übernehmen). `ShortcutsSheet` und `SheetKind 'shortcuts'` entfernen.
- `[E-02]` Leiste unten im Tagebuch entfernen (`FoodLog.tsx:367-382`); `pb-dock-28` auf `pb-dock-12` zurücksetzen (`FoodLog.tsx:231`). Die Auswahl-Leiste (`SelectionBar`) bleibt.
- `[E-03]` Logger ohne Tabs: Suchzustand ist die Startseite. Scan-Knopf im Suchfeld (44 × 44, Name `Scan barcode` → „Barcode scannen“). Filter-Chips „Alle, Favoriten, Mahlzeiten, Rezepte, Schnelleintrag“ als horizontale Reihe, Höhe 36 px sichtbar plus `hit-44`. `DrawerTab` (`store/useUI.ts:22`) bleibt als Startzustand erhalten (`scan`, `quick`, `recipes`), damit Abkürzungen weiter funktionieren.
- `[E-04]` Langes Drücken (500 ms) auf das „+“ öffnet ein kleines Menü mit „Barcode scannen“, „Schnelleintrag“, „Gewicht“. Für Screenreader zusätzlich als `aria-haspopup` mit eigener Aktion erreichbar.
- `[E-05]` Speicherregel aus 3.0 umsetzen (`FoodDrawer.tsx:201-217`, `FoodDetail.tsx:422-433`, `QuickAdd`).
- `[E-06]` Kopf des Logger: Titel „Essen eintragen“; rechts ein Chip „Heute · 12:00“ (min. 44 px hoch), der ein kleines Sheet öffnet: Tag (Gestern / Heute / Datum) und Stunde als Raster 06–23 plus „früher“. Die Zahl „gegessen / Ziel“ verlässt den Kopf und steht im Teller-Fuß und auf der Detailseite („Heute danach“).
- `[E-07]` Suchfeld bekommt nur dann automatisch den Fokus, wenn es für diese Stunde keine Vorschläge gibt. Nach „+“ an einer Zeile wird der Suchtext markiert (nicht gelöscht), sodass Tippen ihn ersetzt.
- `[E-08]` „+“ an der Zeile wird nach dem Hinzufügen zu „✓“; ein Tap auf „✓“ nimmt das Lebensmittel wieder vom Teller. `aria-pressed` und Name wechseln.
- `[E-09]` Detailseite neu ordnen wie in Zustand 4: Menge zuerst, dann Ergebnis, dann „Heute danach“, Nährwerte darunter im Scrollbereich. Fest stehen nur die Kopfzeile (Name) und der Knopf-Fuß. Aktionen wandern in ein „⋯“-Menü; „Löschen“ steht dort als letzter Punkt mit dem Text `Delete from catalog` → „Aus dem Katalog löschen“. „Favorit“ bleibt als Herz im Kopf.
- `[E-10]` Bestätigung: `logPlate` (`FoodDrawer.tsx:121-127`) und Schnelleintrag (`FoodDrawer.tsx:309-313`) über `undoable(...)` (`store/undo.ts`) ausführen. Text „{items} um {time}“ mit Knopf „Rückgängig“.
- `[E-11]` Nach dem Schließen scrollt das Tagebuch die Zielstunde in die Mitte (`li[data-hour]`, `scrollIntoView({ block: 'center' })`), neue Einträge erhalten für 1,2 s die Fläche `surface-3` (bei „Bewegung reduzieren“ ohne Übergang).
- `[E-12]` Meldungen erscheinen unten über dem Dock (`bottom-dock` plus 8 px) statt oben (`App.tsx:99`). Mit Aktion bleiben sie 5 s, ohne 2,6 s (wie heute).
- `[E-13]` `Sheet.tsx`: beim Öffnen Fokus auf das erste sinnvolle Element (oder den Titel mit `tabIndex={-1}`), Fokus-Falle mit Tab/Shift+Tab, beim Schließen Fokus zurück auf den Auslöser.
- `[E-14]` Alle in „Konkrete Probleme“ gemessenen Ziele auf mindestens 44 px (sichtbar oder per `hit-44`).
- `[E-15]` Die zwei unübersetzten Texte in `CatalogSearch.tsx` über `tn(...)` bzw. `t('in catalog')` → „im Katalog“.

---

### 3.4 Barcode

**Ist-Ablauf** (`FoodDrawer.tsx:97-115`, `257-305`, `components/BarcodeScanner.tsx`)
1. Tagebuch-Leiste „Barcode“ (1 Tap) oder „+“ → „Barcode“ (2 Taps).
2. Kamera startet; bei Treffer wird das Produkt **sofort auf den Teller gelegt**.
3. Karte: „Name ist auf deinem Teller“, Link „Details & Menge anpassen“, Knopf „Nächsten Barcode scannen“.
4. Eintragen über den Teller-Fuß.

**Score 6/10**
- Auffindbarkeit 1: Im Tagebuch ein Symbol ohne Text; aus anderen Tabs erst über das Menü.
- Effizienz 2: Ein Scan plus ein Tap zum Eintragen; mehrere Produkte hintereinander gehen gut.
- Eindeutigkeit 1: Nach dem Scan ist der Hauptknopf „Nächsten Barcode scannen“ – wer nur ein Produkt hat, sucht „Eintragen“ und findet es im Fuß mit dem Wort „Loggen“. Der Weg zur Menge ist ein unterstrichener Textlink (`FoodDrawer.tsx:271-282`), der das Produkt wieder vom Teller nimmt.
- Feedback 1: Kamera verweigert: klarer Text und Handeingabe (gut). Offline: „Lookup failed ({error}). Offline? …“ mit roher Fehlermeldung (`FoodDrawer.tsx:293-295`) und ohne Knopf zum Anlegen. Die Kennzeichnung der Scan-Engine („ZXing“) im Bild ist für Nutzer ohne Wert (`BarcodeScanner.tsx:182-186`).
- Barrierefreiheit 1: Der Zustandswechsel (suche, gefunden, unbekannt) wird nicht angesagt (kein `aria-live`). Der Textlink ist kleiner als 44 px.

**Soll-Ablauf** `[B-01]` bis `[B-04]`
1. Logger → ▥ im Suchfeld (oder langes Drücken auf „+“).
2. Kamera füllt den oberen Teil; darunter Handeingabe.
3. Treffer → **Detailseite des Produkts** mit der Standardmenge (Zustand 4). Dort „Eintragen · 12:00“ oder „Auf den Teller“. Danach kehrt die Ansicht zum Scanner zurück, wenn „Auf den Teller“ gewählt wurde, sonst schließt der Logger.
4. Unbekannt → Karte mit Hauptknopf „Als Lebensmittel anlegen“ (Barcode vorbelegt) und Zweitknopf „Erneut scannen“.
5. Offline → dieselbe Karte mit dem Text „Offline. Dein Katalog kennt diesen Barcode nicht.“ und denselben zwei Knöpfen.

**Für 10/10 nötig**
- `[B-01]` Scan-Treffer öffnet die Detailseite statt still auf den Teller zu legen (`onBarcode` in `FoodDrawer.tsx:97-115`).
- `[B-02]` Offline- und Fehlerfall mit Klartext und Knopf „Als Lebensmittel anlegen“; rohe Meldung nur als Zusatz.
- `[B-03]` Statusbereich mit `role="status"`; Engine-Abzeichen entfernen.
- `[B-04]` Kurzes haptisches Signal bei Treffer (Funktion `haptic()` in `components/motion.ts`).

---

### 3.5 Schnelleintrag (Quick Add)

**Ist-Ablauf** (`drawer/QuickAdd.tsx`)
1. „+“ → „Schnell hinzufügen“ oder im Logger der mittlere Tab.
2. Protein, Kohlenhydrate, Fett; Kalorien rechnen sich mit oder werden überschrieben; Name optional.
3. „350 kcal loggen“ → Eintrag, Logger schließt.

**Score 6/10**
- Auffindbarkeit 1: In einer Liste unter „Deine Lebensmittel“ und als Tab mit Blitz-Symbol.
- Effizienz 2: Nur Kalorien tippen reicht; die Formel rechnet mit.
- Eindeutigkeit 1: Liegt etwas auf dem Teller, stehen zwei Speicherknöpfe untereinander („… kcal loggen“ und „Loggen“ im Teller-Fuß) mit unterschiedlicher Wirkung. Die Reihenfolge der Felder ist P, K, F; überall sonst P, F, K.
- Feedback 1: Kein Rückgängig (`FoodDrawer.tsx:311`). Das Namensfeld hat nur einen Platzhalter als Beschriftung (`QuickAdd.tsx:72`).
- Barrierefreiheit 1: Der Knopf „↺ aus Makros“ ist reiner Text in Akzentfarbe und kleiner als 44 px (`QuickAdd.tsx:55-57`).

**Soll-Ablauf** `[Q-01]` bis `[Q-03]`
1. Logger → Chip „Schnelleintrag“.
2. Kalorien oben und groß (häufigster Fall: nur Kalorien), darunter P, F, K, darunter Name.
3. Knopf nach Speicherregel `[E-05]`.

**Für 10/10 nötig**
- `[Q-01]` Feldreihenfolge Kalorien, Protein, Fett, Kohlenhydrate; sichtbare Beschriftung für „Name“.
- `[Q-02]` Schnelleintrag kann auf den Teller (neue Teller-Zeile ohne Lebensmittel; in `PlateItem` ein optionales Feld für freie Werte – reine UI-Struktur in `store/useUI.ts`, keine Berechnungsänderung).
- `[Q-03]` Rückgängig in der Bestätigung; „↺ aus Makros“ als Knopf mit 44 px.

---

### 3.6 Teller (mehrere Lebensmittel), Mahlzeit speichern

**Ist-Ablauf** (`drawer/Plate.tsx`)
1. „+“ an Zeilen legt Lebensmittel auf den Teller. Fuß: „Teller · 2 Lebensmittel ▴“ und „Loggen“.
2. Tippen auf den Fuß klappt eine Liste mit Mengenfeldern, Papierkorb, „Als Mahlzeit speichern“, „Teller leeren“ auf.
3. „Loggen“ trägt alles zur Stunde im Kopf ein.
4. Schließt man den Logger, bleibt der Teller; Meldung „Teller behalten · 2 Lebensmittel“.

**Score 4/10**
- Auffindbarkeit 1: Der Teller erscheint erst, wenn etwas darauf liegt; dass der Fuß aufklappt, zeigt nur ein kleines „▴“.
- Effizienz 1: Mengen ändern geht nur über ein 64 px breites Feld; keine Schnellwerte, kein −/+.
- Eindeutigkeit 1: Der Knopf heißt nur „Loggen“ – ohne Anzahl und Uhrzeit. Die Detailseite trägt den Teller still mit ein (3.0). Ein erneuter Tap auf „✓“ erzeugt Duplikate.
- Feedback 1: „Teller leeren“ hat kein Rückgängig (`Plate.tsx:120`). Der behaltene Teller ist nach dem Schließen nirgends sichtbar, bis man den Logger wieder öffnet; die Meldung dazu überdeckte in der Übersicht die Überschrift der obersten Karte.
- Barrierefreiheit 0: Papierkorb 24 × 24 px (`Plate.tsx:109`), „Als Mahlzeit speichern“ und „Teller leeren“ sind unterstrichener 12-px-Text (`Plate.tsx:116`, `120`), Mengenfeld 64 px breit mit 30 px Höhe (`Plate.tsx:40`), Einheit als natives Auswahlfeld mit 12-px-Text (`Plate.tsx:51-68`). Die Pfeile „▾ / ▴“ sind Textzeichen und werden vorgelesen (`Plate.tsx:154`).

**Soll-Ablauf**: siehe 3.0, Zustände 3 und 5.

**Für 10/10 nötig**
- `[T-01]` Teller-Fuß immer zweizeilig lesbar: links „Teller · 2 · 502 kcal“ mit Pfeil-Symbol (SVG, `aria-hidden`), rechts Hauptknopf „2 eintragen · 12:00“.
- `[T-02]` Aufgeklappter Teller als eigener Zustand in voller Sheet-Höhe (nicht `max-h-56`): Zeilen 56 px hoch, Tippen auf eine Zeile öffnet die Detailseite dieses Lebensmittels mit seiner Teller-Menge (ändern statt neu hinzufügen), Papierkorb 44 px, Wischen nach links entfernt.
- `[T-03]` „Teller leeren“ und das Entfernen einer Zeile mit Rückgängig.
- `[T-04]` Summe und „Heute danach“ im aufgeklappten Teller.
- `[T-05]` „Als Mahlzeit speichern“ als Knopf; nach dem Speichern Meldung mit dem Namen. Namensvorschlag nach Stunde (`defaultMealName` aus `lib/meals`).
- `[T-06]` Behaltener Teller ist außerhalb des Logger sichtbar: kleiner Zähler am „+“ im Dock (Zahl in einem Kreis, Name „Teller: 2 Lebensmittel“). Die Meldung „Teller behalten“ entfällt.
- `[T-07]` Dasselbe Lebensmittel zweimal hinzufügen ist nur über die Detailseite möglich (`[E-08]` macht „✓“ zum Umschalter).

---

### 3.7 Rezept und eigenes Lebensmittel

(Im Pane nur geöffnet, nicht durchgespielt; sonst Code: `drawer/RecipeBuilder.tsx`, `drawer/FoodEditor.tsx`, `drawer/MealDetail.tsx`.)

**Ist-Ablauf**
1. Im Logger „+ Lebensmittel“ oder „+ Rezept“ unter dem Suchfeld (immer sichtbar), oder „+“ → „Neues Rezept“.
2. Lebensmittel: Name, Marke, Barcode, P/K/F/kcal pro 100 g, Einheiten, flüssig. „Speichern & auf den Teller“.
3. Rezept: Name, Portionen, Gesamtgewicht, Zutaten über eine zweite Suche, Schritte, Nährwerte. „Rezept erstellen“.

**Score 5/10**
- Auffindbarkeit 1: Zwei Knöpfe belegen dauerhaft eine Reihe im Suchzustand, obwohl man selten etwas anlegt. Der Unterschied Rezept ↔ Mahlzeit wird nirgends erklärt.
- Effizienz 1: Beim Anlegen aus einer erfolglosen Suche wird der Suchtext nicht als Name übernommen. Zutaten müssen einzeln gesucht werden; der Teller lässt sich nicht als Rezept speichern.
- Eindeutigkeit 1: Lebensmittel-Editor öffnet sich innerhalb der Tabs (Tabs bleiben sichtbar und verwerfen den Editor beim Antippen ohne Rückfrage, `FoodDrawer.tsx:234-238`). Felder haben nur Platzhalter als Beschriftung (`FoodEditor.tsx:82-85`).
- Feedback 1: Abbrechen und der Zurück-Pfeil verwerfen Eingaben ohne Hinweis (`RecipeBuilder.tsx:140`). Pflichtfelder werden nur durch den gesperrten Knopf angezeigt.
- Barrierefreiheit 1: Papierkörbe 24 px (`RecipeBuilder.tsx:209`, `FoodEditor.tsx:124`), Kontrollkästchen 16 px (`FoodEditor.tsx:134`). Nicht übersetzt: „No longer in your catalog (removed on save)“ (`RecipeBuilder.tsx:185`), „ by “ (`195`), „P / F / C“ fest (`199`), `Remove ${name}` (`209`), Platzhalter der Schritte (`227`).

**Soll-Ablauf** `[R-01]` bis `[R-06]`
1. Anlegen steht am Ende der Liste und im leeren Ergebnis: „„{q}“ als Lebensmittel anlegen“ (Name vorbelegt).
2. Eigenes Lebensmittel ist eine eigene Seite im Logger (wie das Rezept), Reihenfolge: Name, Nährwerte pro 100 g (Kalorien, P, F, K), dann einklappbar „Marke, Barcode, Einheiten“.
3. Rezept: Zutaten zuerst (Hauptarbeit), Name und Portionen darüber, Gewicht nach Zubereitung und Schritte einklappbar. Zutaten wählen über dieselbe Suche mit „✓“-Umschalter (mehrere auf einmal), Knopf „3 Zutaten übernehmen“.
4. Im aufgeklappten Teller zusätzlich: „Als Rezept speichern“.
5. Speichern → Detailseite des neuen Lebensmittels, bereit zum Eintragen.

**Für 10/10 nötig**
- `[R-01]` Knöpfe „+ Lebensmittel“ / „+ Rezept“ aus dem festen Suchkopf entfernen (`CatalogSearch.tsx:193-208`); Anlegen-Zeilen am Listenende und im leeren Ergebnis.
- `[R-02]` Sichtbare Beschriftungen über allen Feldern; Pflichtfelder mit Text „erforderlich“ am Feld.
- `[R-03]` Ungespeicherte Eingaben: Beim Verlassen ein Sheet „Entwurf verwerfen?“ mit „Weiter bearbeiten“ (Hauptknopf) und „Verwerfen“. Nur wenn etwas eingegeben wurde.
- `[R-04]` Mehrfachauswahl bei Zutaten; Teller als Rezept speichern.
- `[R-05]` Fünf unübersetzte Stellen in `RecipeBuilder.tsx` über `t(...)`.
- `[R-06]` Ein Satz Erklärung in den Filter-Chips bzw. beim ersten Öffnen: Mahlzeit = „mehrere Lebensmittel, zusammen eingetragen“; Rezept = „ein Gericht aus Zutaten, pro Portion eingetragen“.

---

### 3.8 Up next / gewohnte Mahlzeit

**Ist-Ablauf** (`views/foodlog/NextMealCard.tsx`, `store/usualMeal.ts`)
1. Im Tagebuch (heute) erscheint über der Zeitleiste „Jetzt 12:00 · üblich um diese Zeit“ mit Namen, Summe und „Eintragen“.
2. „Eintragen“ trägt sofort ein, mit Rückgängig. Chips darunter tragen einzelne Alternativen sofort ein.
3. „✕“ blendet die Karte für diese Stunde aus.

(Mit dem Dev-Seed erschien die Karte nicht, weil die Historie am 14. Okt. endet. Bewertung nach Code.)

**Score 7/10**
- Auffindbarkeit 2: Steht oben, wenn es etwas gibt.
- Effizienz 2: Ein Tap.
- Eindeutigkeit 1: „Haferflocken, Magerquark +1“ zeigt nicht, was das dritte Lebensmittel ist und in welchen Mengen. Der Knopf nennt keine Uhrzeit. Chips sehen aus wie Filter, tragen aber sofort ein (`NextMealCard.tsx:42`).
- Feedback 1: Rückgängig vorhanden (gut). Ausgeblendete Karte lässt sich nicht zurückholen.
- Barrierefreiheit 1: Chips etwa 32 px hoch (`NextMealCard.tsx:42`).

**Soll-Ablauf** `[U-01]` bis `[U-03]`
1. Karte zeigt alle Bestandteile mit Menge in einer zweizeiligen Liste (ab vier: „+2 weitere“ aufklappbar).
2. Hauptknopf „Eintragen · 12:00“. Tippen auf die Liste öffnet den Logger mit vorbelegtem Teller.
3. Alternativen als Zeilen mit „+“ (gleiches Muster wie in der Suche), nicht als Chips.

**Für 10/10 nötig**
- `[U-01]` Inhalt der Mahlzeit sichtbar; Uhrzeit auf dem Knopf.
- `[U-02]` Alternativen im Zeilen-Muster der Suche (44 px), Wirkung gleich wie dort („+“ → Teller, wenn offen; sonst direkt eintragen mit Rückgängig – auf dem Knopf steht „Eintragen“).
- `[U-03]` Nach dem Ausblenden Meldung „Für 12:00 ausgeblendet“ mit „Rückgängig“.

---

### 3.9 Eintrag bearbeiten, löschen, kopieren, verschieben; Stunde und Tag kopieren

**Ist-Ablauf**
- Tippen auf einen Eintrag oder den Stift → Sheet „Eintrag“ mit Menge, Uhrzeit, Kopieren, Verschieben, Löschen, Speichern (`Sheets.tsx:470-602`).
- Wischen nach links löscht, nach rechts kopiert in eine Zwischenablage; gedrückt halten verschiebt per Ziehen (`foodlog/EntryCard.tsx:61-67`, `components/useEntryDrag.ts`).
- Tippen auf den runden Buchstaben startet die Mehrfachauswahl (`EntryCard.tsx:107-115`).
- Tippen auf die Uhrzeit einer gefüllten Stunde → Stunden-Menü: als Mahlzeit speichern, auswählen, kopieren, verschieben, löschen (`Sheets.tsx:286-376`).
- „⋮“ → „Tag bearbeiten“: Tag kopieren, einfügen, alle Stunden zeigen, auswählen, auf morgen kopieren, alles löschen (`Sheets.tsx:379-467`).
- Kopiert/Verschoben wird über eine Zwischenablage: Danach erscheinen „Einfügen“-Knöpfe an jeder Stunde.

**Score 6/10**
- Auffindbarkeit 1: Wischen, Halten und der Buchstabe als Auswahl-Knopf sind unsichtbar; sie stehen nur in einem Tipp am Ende der Liste (`FoodLog.tsx:343-347`). Das Stunden-Menü versteckt sich hinter der Uhrzeit.
- Effizienz 1: Kopieren auf einen anderen Tag braucht: Kopieren → Tag wechseln → „⋮“ → „Einfügen“ (4 Schritte, zwei Menüs).
- Eindeutigkeit 1: Im Eintrag-Sheet wirkt die Uhrzeit sofort (`Sheets.tsx:541`), die Menge erst mit „Speichern“ (`Sheets.tsx:586-594`). „Kopieren“ meldet „Kopiert – bei einer Stunde einfügen“, aber die Stunden-Knöpfe sind unter dem Sheet. Die Mengeneingabe ist eine andere als auf der Detailseite (kein −/+, keine Schnellwerte, kein „Eingabe in“).
- Feedback 2: Löschen, Verschieben, Einfügen sind rückgängig machbar. Ausnahme: „Auf morgen kopieren“ hat kein Rückgängig (`Sheets.tsx:447-452`) und trägt das Verschieben-Symbol.
- Barrierefreiheit 1: Für Wischen und Ziehen gibt es Ersatz über Knöpfe (gut). „Einfügen“-Knöpfe sind deutlich unter 44 px hoch (`px-2.5 py-1.5 text-xs`, `FoodLog.tsx:309`; nach Klassen gerechnet, nicht gemessen). Der eingeklappte Stunden-Block überlagert einen zweiten Knopf (`FoodLog.tsx:258-280`).

**Soll-Ablauf** `[C-01]` bis `[C-07]`
1. Tippen auf einen Eintrag → dieselbe Detailseite wie beim Eintragen (Zustand 4) im Modus „Bearbeiten“: Menge, Einheit, Uhrzeit-Chip, Hauptknopf „Speichern“, im „⋯“-Menü „Duplizieren“, „Auf anderen Tag kopieren …“, „Löschen“.
2. Alles in diesem Sheet wird erst mit „Speichern“ übernommen; „✕“ verwirft (bei Änderungen mit Rückfrage wie `[R-03]`).
3. Kopieren/Verschieben fragt direkt nach dem Ziel: ein Sheet „Wohin?“ mit Tag (Gestern, Heute, Morgen, Datum) und Stunde. Die Zwischenablage mit Einfügen-Knöpfen entfällt.
4. Mehrfachauswahl startet über „⋮“ → „Einträge auswählen“ und über langes Drücken, wenn kein Ziehen folgt. Der Buchstabe bleibt reine Dekoration.
5. Stunden-Menü öffnet sich über ein eigenes „⋯“ rechts in der Stundenzeile (nur bei gefüllten Stunden). Die Uhrzeit ist kein Knopf mehr.

**Für 10/10 nötig**
- `[C-01]` Eine Mengen-Komponente für Detailseite, Teller-Zeile (über Detailseite), Eintrag bearbeiten (`AmountInput` in `Plate.tsx:17-74` und das Feld in `FoodDetail.tsx:309-421` zusammenführen).
- `[C-02]` Uhrzeit im Eintrag-Sheet erst mit „Speichern“ (`Sheets.tsx:541` auf lokalen Zustand umstellen).
- `[C-03]` Ziel-Sheet „Wohin?“ ersetzt `Clipboard` (`store/useUI.ts:27-31`), die Einfügen-Knöpfe (`FoodLog.tsx:272-280`, `308-313`) und den Zwischenablage-Hinweis (`FoodLog.tsx:233-242`).
- `[C-04]` Jede schreibende Aktion über `undoable`, auch „Auf morgen kopieren“.
- `[C-05]` Gesten-Hinweis einmalig beim ersten Eintrag als kleine Karte mit „Verstanden“ (lokal gemerkt), nicht dauerhaft am Listenende.
- `[C-06]` Stundenzeile: Uhrzeit als Text, „+“ (44 px), rechts Summe und bei gefüllten Stunden „⋯“ (44 px) (`FoodLog.tsx:291-322`).
- `[C-07]` Passende Symbole: Kopieren = Kopier-Symbol, nie das Verschieben-Symbol.

---

### 3.10 Gewicht, Körperfett, Schritte

**Ist-Ablauf** (`Sheets.tsx:94-283`)
1. Tagebuch-Leiste: Waagen-Symbol, oder „+“ → „Gewicht“.
2. Sheet „Gewicht“: Datum-Chip, großes Feld mit −/+, Hinweiszeile, darunter Körperfett und Schritte, „Speichern“.

**Score 6/10**
- Auffindbarkeit 1: Symbol ohne Text; ob heute schon gewogen wurde, sieht man im Tagebuch nicht.
- Effizienz 2: −/+ startet beim letzten Wert; ein Tap auf „+“ und „Speichern“ reicht oft.
- Eindeutigkeit 1: Der letzte Wert steht als grauer Platzhalter im Feld („88,2“) und wirkt wie ein eingetragener Wert. Der Hinweis „Vorschlag aus deinem letzten Wert (…) – − / + starten dort“ ist schwer zu lesen (`Sheets.tsx:234`).
- Feedback 1: „Speichern“ mit leerem Feld meldet „Gespeichert“, speichert aber kein Gewicht (`Sheets.tsx:142-154`). Schritte unter 1.000 werden still verworfen (`Sheets.tsx:150`), Körperfett ohne Gewicht ebenfalls (`Sheets.tsx:149`).
- Barrierefreiheit 1: Die drei Felder nutzen die System-Tastatur statt des App-Ziffernblocks (`Sheets.tsx:206-214`, `249-255`, `262-268`). Körperfett- und Schritte-Feld haben keinen eigenen `aria-label` (nur das umschließende `label`, ausreichend, aber die Einheit fehlt bei Schritte).

**Soll-Ablauf** `[W-01]` bis `[W-05]`
1. Einstieg: Chip „Gewicht“ in der Zeile „Tageswerte“ im Tagebuch (zeigt „88,2 kg“ oder „+“), Zeile in „Up next“ („Heute noch nicht gewogen“), langes Drücken auf „+“.
2. Sheet: Feld ist mit dem letzten Wert **vorbelegt und markiert** (dunkel, nicht grau), darunter eine Zeile „Letzter Wert: Mi., 14. Okt.“. −/+ ändert um 0,1.
3. „Speichern“ ist gesperrt, solange nichts geändert oder bestätigt wurde; der Knopf heißt „88,2 kg speichern“.
4. Körperfett und Schritte unter „Weitere Werte“ eingeklappt, wenn leer.
5. Bestätigung: „Gewicht 88,2 kg · Trend 88,3 kg (−0,1)“ mit „Rückgängig“.

**Für 10/10 nötig**
- `[W-01]` Vorbelegung statt Platzhalter; Knopf nennt den Wert; kein „Gespeichert“ ohne Änderung.
- `[W-02]` Ungültige Eingaben werden am Feld erklärt statt verworfen: „Schritte unter 1.000 zählen als nicht erfasst“, „Körperfett braucht ein Gewicht am selben Tag“.
- `[W-03]` `NumInput` für alle drei Felder.
- `[W-04]` Zeile „Tageswerte“ `[J-03]` als Einstieg und Statusanzeige.
- `[W-05]` Speichern über `undoable`.

---

### 3.11 Tagebuch lesen

**Ist-Ablauf** (`views/FoodLog.tsx`)
- Fester Kopf: Datum, Titel, drei runde Knöpfe, Wochenstreifen, Kalorien- und Makro-Zeile, optional Wasser.
- Zeitleiste 06–23 Uhr; leere vergangene Stunden eingeklappt; Tag wechseln per Wochenstreifen oder Wischen; Woche wechseln per Wischen auf dem Streifen.
- Unten die Leiste mit vier Symbolen, darunter das Dock.

**Score 6/10**
- Auffindbarkeit 2: Tag und Woche sind sofort verständlich.
- Effizienz 1: Der feste Kopf ist 235 px hoch, Leiste und Dock belegen 148 px. Für die Zeitleiste bleiben 429 von 812 px (53 %).
- Eindeutigkeit 1: Bei einer Stunde mit einem Eintrag steht die Summe doppelt (Stundenzeile und Eintrag). Im Eintrag ersetzt ein Flammen-Symbol die Einheit („350🔥 61P 2F 20K“, `EntryCard.tsx:28-38`), in der Stundenzeile steht „kcal“. Der Knopf „Verbleibend anzeigen“ ist ein Regler-Symbol ohne sichtbaren Zustandstext.
- Feedback 1: Leerer Tag hat einen Hinweistext, der auf „die Buttons unten“ verweist (`FoodLog.tsx:247`). Die Wasser-Knöpfe sind deutlich unter 44 px hoch (`px-2.5 py-1 text-xs`, `FoodLog.tsx:403-417`; nach Klassen gerechnet, nicht gemessen).
- Barrierefreiheit 1: Tages-Pillen 44 × 69 (gut). Das Flammen-Symbol ist `aria-hidden`, die Zahl hat dann keine Einheit für Screenreader. Sand-Theme: die „+“-Flächen (`surface-2` `#e8e1d8`) heben sich vom Hintergrund (`#d9d1c7`) mit etwa 1,2 : 1 kaum ab (Teil B).

**Soll-Ablauf** `[J-01]` bis `[J-06]`
1. Fest bleibt: Titelzeile, Wochenstreifen, eine Zeile „350 / 2.618 kcal“ mit Umschalter „Gegessen | Übrig“. Zusammen höchstens 150 px.
2. Makro-Balken und die Zeile „Tageswerte“ (Gewicht, Schritte, Wasser) scrollen mit.
3. Stundenzeile nach `[C-06]`. Die Stundensumme erscheint nur ab zwei Einträgen.
4. Eintrag: „Magerquark · 500 g“ links, „350 kcal“ rechts, darunter „61 P · 2 F · 20 K“.

**Für 10/10 nötig**
- `[J-01]` Kopf verkleinern: `MacroSummary` und `WaterRow` aus dem `header` in den Scrollbereich (`FoodLog.tsx:226-227`); im Kopf bleibt eine einzeilige Kalorienzeile.
- `[J-02]` Umschalter „Gegessen | Übrig“ als `Segmented` mit Text (wie in der Tageskarte der Übersicht) statt Regler-Symbol (`FoodLog.tsx:198-204`); Auswahl mit der Übersicht teilen (gleicher `localStorage`-Schlüssel).
- `[J-03]` Zeile „Tageswerte“: drei Chips (min. 44 px hoch). Gewicht → Gewicht-Sheet. Schritte → Gewicht-Sheet mit Fokus auf Schritte (bei Health Connect nur Anzeige). Wasser → +250 ml, langes Drücken → −250 ml und eigenes Feld; nur sichtbar, wenn Wasser eingeschaltet ist.
- `[J-04]` Uhrzeit ist Text, kein Knopf (`FoodLog.tsx:292-298`).
- `[J-05]` Eintrag mit Einheit „kcal“ als Text; Stundensumme erst ab zwei Einträgen.
- `[J-06]` Leerer Tag: Karte mit einem Knopf „Essen eintragen“ (heute) bzw. „Tag von gestern kopieren“ als Zweitknopf.

---

### 3.12 Übersicht und Detailseiten lesen

**Ist-Ablauf** (`views/Dashboard.tsx`, `components/WeekList.tsx`, `views/Details.tsx`, `views/metrics/*`)
- Reihenfolge: (Backup-Erinnerung), Tageskarte, Up next, Wochenbericht, Woche, Verläufe, Energiebilanz, Regelmäßigkeit, Nährstoffe (8 Kacheln), Körper, Aktivität, Mehr.
- Kacheln öffnen Detailseiten, die von rechts hereingleiten; zurück per Pfeil, Wischen oder Zurück-Taste.

**Score 6/10**
- Auffindbarkeit 2: Tageskarte oben, Kacheln klar als antippbar erkennbar.
- Effizienz 1: 3.726 px Seitenlänge. Die Wochenliste zeigt für jeden der sieben Tage vier Zeilen (Kalorien, P, F, K) – auch für künftige Tage, dort mit siebenmal denselben Zielen.
- Eindeutigkeit 1: Die Backup-Erinnerung steht über der Tageskarte und zusätzlich oben in „Mehr“ (`Dashboard.tsx:179`, `More.tsx:99`). „Kalorien heute“ erscheint dreimal (Tageskarte, Woche → Heute, Nährstoffe → Kalorien). Abschnitt „Mehr“ am Ende doppelt die Datenpflege.
- Feedback 1: Ohne Daten zeigen Kacheln „–“ ohne Hinweis, was fehlt (z. B. Energiebilanz „–“). Die Kachel „Energiebilanz“ ist nicht antippbar, sieht aber aus wie die anderen (`Dashboard.tsx:211-217`, kein `onClick`).
- Barrierefreiheit 1: Umschalter „Gegessen | Übrig“ und „Verbrauch | Ziele“ 28 px hoch, „Alle anzeigen“ 21 px hoch (gemessen). Jeder Wochentag hat einen guten Vorlesetext (gut).

Beobachtung ohne gesicherte Ursache: In einem Durchlauf blieb eine Detailseite halb eingeschoben stehen, während ein Sheet offen war. Das Pane lief dabei gedrosselt; die Animationen hängen an `requestAnimationFrame` (`components/motion.ts`, `DetailStack.tsx`, `Sheet.tsx`). Zu prüfen: Endzustand muss auch ohne laufende Animation erreicht werden (siehe Testplan).

**Soll-Ablauf** `[O-01]` bis `[O-06]`
1. Oben: Tageskarte. Darunter „Als Nächstes“ (höchstens drei Zeilen: Mahlzeit, Wiegen, Check-in fällig, Backup fällig).
2. „Woche“: eine Zeile pro Tag mit Kalorien-Balken und Zahl; Antippen klappt die Makros dieses Tages auf. Künftige Tage als eine zusammengefasste Zeile „Do–So: Ziel 2.618 kcal“.
3. „Verläufe“: Trendgewicht, Verbrauch, Energiebilanz, Zielfortschritt.
4. Regelmäßigkeit, Nährstoffe (4 Kacheln plus „Alle anzeigen“), Körper, Aktivität.

**Für 10/10 nötig**
- `[O-01]` Backup-Erinnerung wird eine Zeile in „Als Nächstes“ (gleiche Funktionen „Später“ / „Jetzt sichern“), erscheint frühestens nach sieben Tagen Nutzung und nur an einer Stelle.
- `[O-02]` Wochenliste: einzeilige Tage, aufklappbar (`components/WeekList.tsx`); künftige Tage zusammengefasst.
- `[O-03]` Leere Kacheln nennen den nächsten Schritt („Noch 3 Tage eintragen“), berechnet aus vorhandenen Selektoren, keine neue Mathematik.
- `[O-04]` Abschnitt „Mehr“ am Ende entfernen (`Dashboard.tsx:350-367`).
- `[O-05]` Einstellungs-Knopf im Kopf entfernen (`Dashboard.tsx:169-175`).
- `[O-06]` Alle Umschalter und „Alle anzeigen“ auf 44 px Trefferfläche; Energiebilanz-Kachel entweder antippbar (Detailseite Verbrauch) oder sichtbar als reine Anzeige gestaltet.

---

### 3.13 Plan: Check-in, Ziel, Rate, Diet Break, eigenes Programm, manuelle Ziele

**Ist-Ablauf** (`views/Strategy.tsx`, `views/strategy/*`)
- Oben Streifen mit sieben Segmenten und „Check-in ist fällig“ / „Check-in starten“. Darunter zwei Textlinks „Ziel“ und „Check-in“.
- Karte „Adaptiver Plan“ mit sieben Säulen (kcal, P, F, K je Wochentag), Knöpfe „Ziele aktualisieren“ und „Plan anpassen“.
- Karte Ziel mit „Neues Ziel“ und „Ziel bearbeiten“; Diet Break als Zeile mit Auswahlfeld und „Start“.
- Check-in-Sheet „Programm-Update“: Säulen, „Was ändert sich?“, Begründung, „Ablehnen“ / „Änderungen übernehmen“.

**Score 5/10**
- Auffindbarkeit 1: Drei Check-in-Einstiege und zwei Ziel-Einstiege auf einem Bildschirm; Diet Break und manuelle Ziele sind in Unterzeilen bzw. im Programm-Sheet versteckt.
- Effizienz 1: Diet Break braucht zwei Schritte in zwei Bereichen (Start, dann Check-in ausführen; die Meldung sagt das, `Strategy.tsx:272`).
- Eindeutigkeit 1: Bei gleichen Tageszielen zeigen sieben Säulen 28-mal dieselben vier Zahlen. Drei Wörter für dieselbe Sache (siehe 2.1). „Dein Programm-Update ist da!“ erscheint auch, wenn sich nichts ändert (vier Zeilen „Bleibt gleich“, `CheckInSheet.tsx:78`).
- Feedback 1: „Änderungen übernehmen“ ist nicht rückgängig zu machen (`CheckInSheet.tsx:130-134`). Manuelle Ziele speichern beim Verlassen des Feldes ohne Rückmeldung (`ProgramSheet.tsx:166-170`). Schieber im Programm-Sheet ändern Einstellungen sofort, wirksam werden sie aber erst nach dem Check-in.
- Barrierefreiheit 1: Die zwei Textlinks sind etwa 24 px hoch (`Strategy.tsx:80-87`); „End“ beim Diet Break ist unterstrichener Text (`Strategy.tsx:245-253`). Die Tempo-Marke „Schneller (Vorsicht)“ nutzt die Fett-Farbe als Warnfarbe (`GoalSheet.tsx:209`) – das ist eine Bedeutungsfarbe aus den Makros in anderer Rolle.

**Soll-Ablauf** `[P-01]` bis `[P-07]`
1. Kopfkarte „Check-in“: Streifen, „in 3 Tagen“ oder Hauptknopf „Check-in starten“. Das ist der einzige Einstieg; „vorzeitig ausführen“ steht als Textknopf (44 px) in derselben Karte.
2. Karte „Tagesziele“: bei gleichen Zielen eine Zeile „2.618 kcal · 194 P · 73 F · 296 K“; Säulen nur, wenn ein eigenes Programm Tage unterscheidet. Ein Knopf „Anpassen“ (Protein, Fettanteil, höhere Tage, manuelle Ziele).
3. Karte „Ziel“: Zielgewicht, Rate, Enddatum. Ein Knopf „Ziel ändern“; im Sheet oben die Wahl „Aktuelles anpassen | Neues Ziel“ (existiert schon).
4. Diet Break als eigene Zeile in der Ziel-Karte: „Pause einlegen …“ öffnet ein Sheet (Dauer 1–4 Wochen, Vorschau der Erhaltungsziele, „Pause starten“). Start führt den Check-in gleich mit aus (ruft die vorhandene Check-in-Aktion auf, keine neue Berechnung).
5. Check-in-Sheet: Titel „Check-in“. Überschrift je nach Ergebnis: „Deine Ziele bleiben gleich“ oder „Neue Tagesziele“. Vorher → nachher als Tabelle mit vier Zeilen. Begründung. Knöpfe „Übernehmen“ / „Alte Ziele behalten“.
6. Nach „Übernehmen“: Meldung mit „Rückgängig“ (stellt den Stand vor dem Check-in wieder her).

**Für 10/10 nötig**
- `[P-01]` Ein Check-in-Einstieg; Textlinks entfernen (`Strategy.tsx:79-88`), „Ziele aktualisieren“ entfernen (`Strategy.tsx:102-105`).
- `[P-02]` Ein Ziel-Knopf (`Strategy.tsx:148-157`).
- `[P-03]` Tagesziele kompakt bei gleichen Tagen (`ProgramBars` nur bei `settings.program`).
- `[P-04]` Check-in-Sheet mit ergebnisabhängiger Überschrift, Vorher/Nachher-Tabelle, ohne Ausrufezeichen. Begriffe nach 2.2.
- `[P-05]` Check-in und Ablehnen über `undoable` (`checkpoint()` vor `checkIn`).
- `[P-06]` Programm-Sheet: Änderungen sammeln und mit „Übernehmen und Check-in öffnen“ bestätigen; manuelle Ziele mit sichtbarem „Speichern“.
- `[P-07]` Diet Break als Sheet mit Vorschau; „Pause beenden“ als Knopf.

---

### 3.14 Mehr / Einstellungen

**Ist-Ablauf** (`views/More.tsx`, `views/Settings.tsx`)
- Liste „Deine Daten“ (3), Liste „Einstellungen“ (7 Unterseiten), darunter lose Zeilen: Darstellung, Wasser, Energieeinheit, Maßeinheiten, Zahleneingabe, Sprache.
- Unterseiten ersetzen die Liste; zurück per Pfeil.

**Score 5/10**
- Auffindbarkeit 1: „Darstellung“ und „Sprache“ – die zwei häufigsten Einstellungen – stehen ganz unten ohne Überschrift, unter sieben Unterseiten. „Speicher & Sync“, „Algorithmus“ und „Gerät & Daten“ haben dasselbe Symbol.
- Effizienz 1: Theme-Wahl über ein natives Auswahlfeld mit zwei Gruppen und sechs Einträgen; keine Vorschau.
- Eindeutigkeit 1: „Zahleneingabe: App-Ziffernblock / System-Tastatur“ ohne Erklärung. Die Algorithmus-Seite zeigt griechische Buchstaben (ρ, β, γ) als Feldnamen; leere Felder bedeuten Standard, es gibt keinen Knopf „Zurücksetzen“ und keinen Hinweis, was eine Änderung bewirkt.
- Feedback 1: Destruktive Aktionen über `confirm()` (`Settings.tsx:861`). Einstellungen speichern sofort ohne Rückmeldung (in Ordnung bei Umschaltern, unklar bei Textfeldern wie Wasserziel, das beim Verlassen des Feldes speichert und ungültige Werte still verwirft, `More.tsx:263-266`).
- Barrierefreiheit 1: Auswahlfelder 37 px hoch, Schalter „Wasser“ 20 × 20 px (`More.tsx:271-279`), Zurück-Pfeil 42 px (`More.tsx:80`). Der Schalter ist ein eingefärbtes Kontrollkästchen, kein erkennbarer Schalter.

**Soll-Ablauf** `[M-01]` bis `[M-06]`

Gliederung der Seite „Mehr“:

| Gruppe | Zeilen |
|---|---|
| **App** | Darstellung (öffnet Seite mit vier Vorschau-Kacheln plus „Automatisch“), Sprache, Einheiten (kcal/kJ, kg/lb in einer Seite), Zahleneingabe, Wasser |
| **Deine Daten** | Lebensmittel und Rezepte, Tageswerte prüfen, Wiegungen, Importieren, Backup |
| **Verbindungen** | Health Connect, Erinnerungen, Sync |
| **Für Fortgeschrittene** | Algorithmus, Gerät und Fehlerprotokoll |

**Für 10/10 nötig**
- `[M-01]` Seite nach der Tabelle gliedern; jede Zeile ein eigenes Symbol; alle Zeilen im selben Muster (Symbol, Titel, aktueller Wert rechts, Pfeil).
- `[M-02]` Darstellung als Seite mit Vorschau-Kacheln (dark, light, navy, sand) und „Automatisch“; Auswahl wirkt sofort.
- `[M-03]` Schalter als eigener Baustein (44 px Trefferfläche, `role="switch"`), ersetzt alle `type="checkbox"` in `More.tsx:271`, `Settings.tsx:461`, `534`, `FoodEditor.tsx:134`.
- `[M-04]` Algorithmus: Klartext-Namen zuerst („Lernrate am Anfang“), Symbol in Klammern; aktueller Standardwert als Platzhalter (vorhanden); Knopf „Auf Standard zurücksetzen“ mit Rückgängig; ein Satz Warnung oben. Keine Änderung an Parametern oder Formeln.
- `[M-05]` `confirm()` ersetzen (siehe `[IM-01]`).
- `[M-06]` Felder, die beim Verlassen speichern, zeigen kurz „Gespeichert“ am Feld oder eine Fehlermeldung mit dem erlaubten Bereich.

---

### 3.15 Querschnitt

**Zurück-Geste und Zurück-Taste** (`store/backButton.ts`, `components/useBackLayer.ts`, `DetailStack.tsx`)
Schichten (Sheet, Logger-Seiten, Teller, Ziffernblock, Auswahl) sind sauber als Zurück-Ebenen angemeldet. Detailseiten lassen sich nach rechts wegwischen; Diagramme, Schieber und Eingabefelder sind ausgenommen (`DetailStack.tsx:12`). Offen: Im Logger gibt es „✕“ (alles schließen) und „‹“ (eine Ebene zurück) – nach `[E-09]` steht pro Zustand nur eines davon links oben: „✕“ im Suchzustand, „‹“ auf Unterseiten.

**Gesten**
Tag wischen im Tagebuch, Woche wischen auf dem Streifen und in der Wochenliste, Eintrag wischen (löschen/kopieren), Eintrag halten und ziehen, Sheet herunterziehen, Detailseite zur Seite wischen. Jede Geste hat einen Knopf als Ersatz (gut). Problem: Tag-Wischen und Eintrag-Wischen liegen auf derselben Achse; die Trennung über `exclude: '[data-entry]'` (`FoodLog.tsx:139`) bedeutet, dass derselbe Wisch je nach Startpunkt den Tag wechselt oder einen Eintrag löscht. `[X-01]`: Wischen nach links auf einem Eintrag deckt zuerst einen Knopf „Löschen“ auf (zweistufig) statt sofort zu löschen; volles Durchwischen löscht weiterhin mit Rückgängig.

**Ladezustände**
„Laden …“ erscheint erst nach 400 ms (`App.tsx:79-86`, gut). Online-Suche zeigt Text im Knopf. `[X-02]`: Skelett-Zeilen (3 graue Zeilen) für die Online-Suche und für nachgeladene Seiten statt reinem Text.

**Fehler und offline**
Online-Fehler zeigen „⚠️“ plus rohe Meldung (`CatalogSearch.tsx:331`, `339`). Es gibt keine Offline-Erkennung (`navigator.onLine` kommt im Code nicht vor). `[X-03]`: Ein Hook `useOnline()`; offline sind Online-Knöpfe gesperrt mit Text „Offline – nur dein Katalog“. Fehlertexte in Klartext (EN/DE), kein Emoji.

**Tastatur und App-Ziffernblock**
Der App-Ziffernblock (`components/Numpad.tsx`) gilt nur für `NumInput`. Roh-Felder mit System-Tastatur: `Sheets.tsx:206`, `249`, `262`; `GoalSheet.tsx:33`, `176`; `ProgramSheet.tsx:161`; `Onboarding.tsx:169-205`; `FoodEditor.tsx:94`, `116`, `139`; `More.tsx:258`; `Settings.tsx:713`. Folge: Je nach Bildschirm erscheint eine andere Tastatur. `[X-04]`: Alle Zahlenfelder auf `NumInput`.

**Bestätigungen**
Position oben (`App.tsx:99`), teils mit, teils ohne Rückgängig. `[E-10]`, `[E-12]` regeln das einheitlich. `[X-05]`: Meldungen mit Aktion verschwinden nicht, solange der Fokus auf dem Knopf liegt; `role="status"` bleibt.

**Dialog-Fokus**
Siehe `[E-13]`. Zusätzlich hat `Intro.tsx:37` einen Dialog ohne Fokus-Falle.

**Zahlenformat**
Im Logger-Kopf stehen Zahlen ohne Tausenderpunkt („2618“, `FoodDrawer.tsx:196` nutzt `roundE`), überall sonst mit („2.618“, `fmtE`). `[X-06]`: Überall `fmtE`.

**Score 5/10**
- Auffindbarkeit 1: Gesten ohne sichtbaren Hinweis.
- Effizienz 1: Zwei Tastatur-Systeme, natives Auswahlfeld für die Uhrzeit.
- Eindeutigkeit 1: Zwei Schließen-Knöpfe, uneinheitliche Speicherregeln (sofort, beim Verlassen, mit Knopf).
- Feedback 1: Rückgängig lückenhaft; Fehler roh; keine Offline-Erkennung.
- Barrierefreiheit 1: Kein Fokus-Management in Dialogen; viele Ziele unter 44 px (Listen in 3.3, 3.6, 3.12–3.14).

**Für 10/10 nötig:** `[X-01]` bis `[X-06]`, `[E-13]`.

---

## 4. Designsystem und Farben

Stand: Teil B, 2026-11-11. Alle Kontrastwerte sind nach der WCAG-Formel gerechnet (dieselbe wie in `src/theme.contrast.test.ts`). Navy `surface-3` ist halbtransparent; für die Rechnung wurde der deckende Ersatzwert `#263443` (8 % Weiß auf `surface`) benutzt.

Maßnahmen dieses Abschnitts tragen die Kennung `[D-..]`.

### 4.1 Bestandsaufnahme: Wo Farbe heute die falsche Rolle hat

Angesehen in dark, light, navy und sand (Tagebuch, Übersicht, Plan, Logger).

**1. Orange hat fünf Rollen gleichzeitig.** In `index.css` sind `--color-accent`, `--color-kcal` und (außer in navy) `--color-highlight` derselbe Wert. Auf einem einzigen Bildschirm (Plan, navy) ist Orange: der Hauptknopf „Check-in starten“, der Fortschritt im Check-in-Streifen, die Kalorien-Pillen „2618“, der aktive Tab und das „+“. Im Tagebuch kommen dazu: der Ring um den gewählten Tag, der Kalorienbalken, das Wort „kcal“ in der Stundenzeile. Man kann nicht an der Farbe erkennen, ob etwas eine Aktion, eine Auswahl oder ein Messwert ist.

| Rolle | Heute | Fundstelle |
|---|---|---|
| primäre Aktion | `accent` (orange) | `btn-primary`, `TabBar.tsx:58` |
| Auswahl | `highlight` (orange) als Füllung | `chip-selected` (`index.css:381-390`) |
| aktiver Tab, Fokus, Zielstunde beim Ziehen | `highlight` (orange) | `TabBar.tsx:42`, `field:focus`, `FoodLog.tsx:256` |
| Fortschritt | `highlight` (orange) | `Strategy.tsx:26` |
| Kalorien als Messwert | `kcal` (orange) | 11 × `bg-kcal`, `FoodLog.tsx:316` |
| Schalter „an“ | `kcal` (orange) | `More.tsx:277`, `FoodEditor.tsx:134` |
| Status „Problem“ | `kcal` (orange) | `More.tsx:184` |
| ausgewählte Auswahlknöpfe im Onboarding | `accent` als Rand und Text | `Onboarding.tsx:149` |

**2. „Ausgewählt“ sieht aus wie „Hauptknopf“.** `chip-selected` füllt mit der Akzentfarbe und setzt `on-accent`-Text – identisch zu `btn-primary`. Im Ziel-Sheet stehen der gewählte Zieltyp (Chip) und „Speichern“ (Hauptknopf) in derselben Farbe untereinander. Navy weicht ab (Kontur statt Füllung), also verhält sich dieselbe Komponente je Theme unterschiedlich.

**3. Navy hat zwei Orangetöne mit vertauschter Wirkung.** `accent` `#732f16` (dunkles Rostbraun) für Hauptknöpfe, `highlight` `#e06a3b` (hell) für Fortschritt und aktiven Tab. Das Unwichtigere leuchtet stärker als die Hauptaktion. Der Test führt dafür eine Ausnahme (`navy:accent-on-surface`).

**4. Datenfarben werden als Bedeutungsfarben zweckentfremdet.** Fett-Blau als Warnfarbe für „Schneller (Vorsicht)“ (`GoalSheet.tsx:209`), Protein-Grün als „verbunden“ (`More.tsx:184`), Kohlenhydrat-Gelb als Ziel-Symbol und Zielfortschritt (`Strategy.tsx:81`, `Dashboard.tsx:232`, `GoalSheet.tsx:157`) und für Wiegungen (`Dashboard.tsx:261`), Verbrauchs-Rosa für Wasser (`FoodLog.tsx:401`) und Schritte (`Dashboard.tsx:346`).

**5. Zu viele gleich aussehende Pillen.** Dieselbe Form (voll gerundet, `surface-2`) steht für: Aktion (`btn` mit `!rounded-full`), Filter, Schnellwert, Einheit, Datum-Chip, Zeit-Auswahl, Status. Auf der Lebensmittel-Detailseite liegen drei Pillen-Reihen untereinander (Segmente, Schnellwerte, Einheiten).

**6. Flächenkontrast in sand.** `surface-2` auf `bg` 1,17 : 1, `surface-3` auf `bg` 1,07 : 1, `line` auf `bg` 1,28 : 1. Bedienelemente, die direkt auf dem Seitenhintergrund liegen (Stunden-„+“, runde Kopf-Knöpfe, Tagebuch-Leiste), sind nur am Symbol erkennbar. Eingabefelder (`field`) haben in keinem Theme eine Kante mit 3 : 1.

**7. Datenfarben: gleich gemeint, aber nicht gleich gut trennbar.** Die Zuordnung ist in allen Themes gleich (gut). Schwachstellen: In sand liegt Fett `#4a6b82` als Text auf `bg` bei 3,74 : 1 (dokumentierte Ausnahme im Test). Protein (Blaugrün) und Trend (Grün) sind bei Rot-Grün-Schwäche schwer zu trennen; sie stehen aber nie im selben Diagramm. Im gestapelten Makrobalken (Protein, Fett, Kohlenhydrate) trennt nur die Farbe; das Fett-Segment ist oft wenige Pixel breit.

**8. Inline-Farben am Token-System vorbei.** 14 Stellen mit `var(--color-kcal|accent|highlight)` in `style`-Attributen, dazu `color-mix` in `EntryCard.tsx:21`.

### 4.2 Drei Paletten-Richtungen

Gemeinsame Grundlage aller drei: Die neutralen Flächen bleiben in allen vier Themes unverändert (sand ist Vorgabe; dark, light, navy sind stimmig und tragen kein Orange). Die Datenfarben für Protein, Kohlenhydrate, Fett, Trend und Verbrauch bleiben, wo nicht anders genannt. Orange verschwindet überall.

Freier Farbton: Die Datenfarben belegen Blaugrün (174°), Gelb (45°), Blau (223°), Grün (105°) und Rosa (342°). Frei sind nur Violett/Pflaume (260–310°) und – wenn Orange geht – der Bereich um 20°.

#### Richtung A – „Tinte“

Stimmung: Schwarz-Weiß-Druck auf Sandpapier; Farbe gehört allein den Daten.

| | dark | sand |
|---|---|---|
| Akzent (Hauptknopf, „+“) | `#f4efe9` | `#233445` |
| on-accent | `#151312` | `#f6f2ed` |
| Auswahl | `#403d3a` Fläche + Tinte-Rand | `#d4d4d2` Fläche + Tinte-Rand |
| Kalorien | `#b9a2ea` (Violett) | `#5b3a7a` |
| Protein / KH / Fett / Trend / Verbrauch | unverändert | unverändert |

Kontraste: Akzent auf `bg` 16,2 (dark) / 8,4 (sand); auf `surface` 15,0 / 11,4; on-accent auf Akzent 16,2 / 11,4; Kalorien auf `surface` 7,7 / 8,1; Kalorien auf Track 5,8 / 5,6; Text auf Auswahl 9,4 / 8,6.

Für: stärkste Ruhe, keine Farbkollision mit Daten möglich, höchste Kontraste. Gegen: Hauptknopf hat dieselbe Farbe wie Fließtext – er hebt sich nur durch die Fläche ab; die App verliert ein Wiedererkennungsmerkmal; Kalorien bekämen eine neue Buntfarbe.

#### Richtung B – „Pflaume“ (Empfehlung)

Stimmung: warmes Sandpapier mit einem einzigen tiefen Pflaumenton – ruhig, eigenständig, erwachsen.

| | dark | sand |
|---|---|---|
| Akzent (Hauptknopf, „+“) | `#d6a8e4` | `#55306b` |
| on-accent | `#1d1020` | `#ffffff` |
| Auswahl | `#3b3239` Fläche + Akzent-Rand | `#dcd3d8` Fläche + Akzent-Rand |
| Kalorien | `#f4efe9` (= Text, neutral) | `#233445` (= Text, neutral) |
| Protein / KH / Fett / Trend / Verbrauch | unverändert | unverändert |

Kontraste: Akzent auf `bg` 9,3 / 6,9; auf `surface` 8,6 / 9,3; auf `surface-2` 7,7 / 8,0; on-accent auf Akzent 9,2 / 10,4; Kalorien auf `surface` 15,0 / 11,4; Kalorien auf Track 11,2 / 7,9; Text auf Auswahl 10,8 / 8,7; Akzent als Text auf Auswahl 6,2 / 7,1.

Für: Pflaume ist der einzige Farbton, den keine Datenfarbe belegt. Er passt zu den warmen Sandflächen und zum Marineblau des Textes. Der Akzent ist in allen vier Themes hell bzw. dunkel genug, um auch als Text und Linie zu dienen – das zweite Token `highlight` und die Navy-Sonderregeln entfallen. Kalorien werden neutral: Die Tagessumme ist die Hauptzahl und braucht keine Buntfarbe; Farbe tragen nur die drei Makros. Gegen: Violett liegt bei Farbsehschwäche nahe an Blau (Fett) – unkritisch, weil der Akzent nie als Datenfarbe und Fett nie als Knopf vorkommt.

#### Richtung C – „Kiefer“

Stimmung: Sand und Nadelwald – natürlich, gesund, etwas konventioneller.

| | dark | sand |
|---|---|---|
| Akzent (Hauptknopf, „+“) | `#8fd3b4` | `#24513f` |
| on-accent | `#0e1f18` | `#ffffff` |
| Auswahl | `#303832` Fläche + Akzent-Rand | `#d4d8d1` Fläche + Akzent-Rand |
| Kalorien | `#f4efe9` (neutral) | `#233445` (neutral) |
| Protein | muss weichen: `#4fb3d1` | `#1c647c` |
| Trend | wird zum Akzent (`#8fd3b4` / `#24513f`) | |
| KH / Fett / Verbrauch | unverändert | unverändert |

Kontraste: Akzent auf `bg` 10,7 / 6,0; auf `surface` 9,9 / 8,1; on-accent auf Akzent 9,9 / 9,0; Kalorien wie B; Text auf Auswahl 10,6 / 8,8.

Für: Grün ist für eine Ernährungs-App sofort verständlich. Gegen: Grün liegt zwischen Protein (Blaugrün) und Trend (Grün). Protein müsste zu Blau wandern und rückt damit an Fett heran; die gelernte Zuordnung „Protein = Blaugrün“ ginge verloren. Grün wird außerdem als „gut/erlaubt“ gelesen – das widerspricht der neutralen Haltung.

#### Empfehlung

**Richtung B „Pflaume“.** Sie trennt als einzige die drei Rollen Aktion (Pflaume, gefüllt), Auswahl (getönte Fläche mit Rand) und Messwert (Makrofarben; Kalorien neutral), ohne eine gelernte Datenfarbe zu verschieben. Der Rest von Abschnitt 4 ist für Richtung B ausgeschrieben. Wählt der Nutzer A oder C, ändern sich nur die Zeilen `accent`, `on-accent`, `select`, `kcal` (bei C zusätzlich `protein`, `trend`) in 4.3; alle Regeln ab 4.4 gelten unverändert.

### 4.3 Token-Tabellen (Richtung B, fertige Werte)

Schreibweise in `index.css`: `--color-<Token>`. „=“ heißt unverändert gegenüber heute.

**Flächen und Text**

| Token | dark | light | navy | sand | Rolle |
|---|---|---|---|---|---|
| `bg` | `#151312` = | `#f4f5f7` = | `#121e2c` = | `#d9d1c7` = | Seitenhintergrund |
| `surface` | `#1e1b19` = | `#ffffff` = | `#1b2a39` = | `#f6f2ed` = | Karten, Sheets |
| `surface-2` | `#292523` = | `#eceef2` = | `#233445` = | `#e8e1d8` = | Bedienelemente auf Karten, Eingabefelder |
| `surface-3` | `#36312e` = | `#dcdfe6` = | `rgb(255 255 255 / 0.08)` = | `#d3cabf` = | gedrückter Zustand, leere Balken |
| `line` | `#302b28` = | `#e1e4ea` = | `transparent` = | `#c4b9ad` = | Trennlinien (rein dekorativ) |
| `border` **neu** | `#7a7068` | `#80858f` | `#7f8a98` | `#7d7167` | Kante von Eingabefeldern und von Bedienelementen direkt auf `bg`; ≥ 3 : 1 |
| `text` | `#f4efe9` = | `#16181d` = | `#ffffff` = | `#233445` = | Text, Symbole |
| `muted` | `#a39b94` = | `#5d626c` = | `#a69c94` = | `#5a524c` = | Nebentext (nicht auf `select`) |
| `edge` | `rgb(255 240 225 / 0.07)` = | `rgb(0 0 0 / 0.08)` = | `transparent` = | `rgb(35 52 69 / 0.1)` = | Lichtkante an Materialien |
| `track` | `var(--color-surface-3)` = | = | = | = | leerer Balken |

**Aktion, Auswahl, Fokus**

| Token | dark | light | navy | sand | Rolle |
|---|---|---|---|---|---|
| `accent` | `#d6a8e4` | `#6a2f7a` | `#d9b0e6` | `#55306b` | primäre Aktion: Füllung von Hauptknopf und „+“; als Text/Symbol: aktiver Tab, Textknöpfe, Links |
| `on-accent` | `#1d1020` | `#ffffff` | `#1a1226` | `#ffffff` | Text und Symbol auf `accent` |
| `select` **neu** | `#3b3239` | `#e7deea` | `#393f55` | `#dcd3d8` | Füllung einer gewählten Option (Chip, Wochentag, Filter, Listenzeile) |
| `on-select` **neu** | `var(--color-text)` | = | = | = | Text auf `select` |
| `focus` **neu** | `var(--color-accent)` | = | = | = | Fokusring, Rand des aktiven Eingabefelds, Zielmarkierung beim Ziehen |
| `highlight` **entfällt** | – | – | – | – | ersetzt durch `accent` (Text/Füllung) bzw. `focus` (Ring) |

Kontraste Richtung B (alle vier Themes, in der Reihenfolge dark / light / navy / sand):

| Paar | Werte | Mindestwert |
|---|---|---|
| `accent` auf `bg` | 9,3 / 8,4 / 9,1 / 6,9 | 4,5 (dient auch als Text) |
| `accent` auf `surface` | 8,6 / 9,1 / 7,9 / 9,3 | 4,5 |
| `accent` auf `surface-2` | 7,7 / 7,9 / 6,9 / 8,0 | 4,5 |
| `on-accent` auf `accent` | 9,2 / 9,1 / 9,8 / 10,4 | 4,5 |
| `text` auf `select` | 10,8 / 13,6 / 10,4 / 8,7 | 4,5 |
| `accent` auf `select` | 6,2 / 7,0 / 5,6 / 7,1 | 4,5 |
| `muted` auf `select` | 4,5 / 4,7 / 3,9 / 5,2 | – (deshalb Regel: kein `muted` auf `select`) |
| `border` auf `bg` | 3,8 / 3,4 / 4,8 / 3,1 | 3 |
| `border` auf `surface` | 3,5 / 3,7 / 4,2 / 4,3 | 3 |
| `border` auf `surface-2` | 3,1 / 3,2 / 3,6 / 3,7 | 3 |

`select` ist `accent` zu 16 % über `surface` gemischt und als fester Wert eingetragen (kein `color-mix` zur Laufzeit, damit der Kontrasttest Hex-Werte lesen kann). `select` hebt sich von `surface` nur mit 1,3–1,4 : 1 ab; deshalb trägt jede Auswahl zusätzlich einen 1,5-px-Rand in `accent` und, wo Platz ist, einen Haken (4.4).

**Datenfarben**

| Token | dark | light | navy | sand | Rolle |
|---|---|---|---|---|---|
| `kcal` | `var(--color-text)` | `var(--color-text)` | `var(--color-text)` | `var(--color-text)` | Kalorien: neutral |
| `protein` | `#45b8ac` = | `#0f766e` = | `#5fbfb3` = | `#29615b` = | Protein |
| `carbs` | `#e3b341` = | `#8a6400` = | `#dcb556` = | `#755214` = | Kohlenhydrate |
| `fat` | `#7c9cf0` = | `#3b5fc4` = | `#8fa8ee` = | `#3f62a6` (bisher `#4a6b82`, entschieden F-7) | Fett |
| `trend` | `#8fc47a` = | `#3d7a2e` = | `#9ccb8a` = | `#3b6247` = | Trendgewicht |
| `tdee` | `#e58aa5` = | `#b33a62` = | `#e39ab0` = | `#8c3e57` = | Verbrauch |
| `ink` | `#151312` = | `#ffffff` = | `#121e2c` = | `#ffffff` = | Text auf Datenflächen |
| `on-kcal`, `on-protein`, `on-fat`, `on-carbs` | `var(--color-ink)` = | = | = | = | Text auf der jeweiligen Datenfläche |

Kontraste der Datenfarben (dark / light / navy / sand):

| Farbe | auf `surface` | auf `bg` | auf Track |
|---|---|---|---|
| Kalorien (neu) | 15,0 / 17,8 / 14,6 / 11,4 | 16,2 / 16,3 / 16,8 / 8,4 | 11,2 / 13,3 / 12,7 / 7,9 |
| Protein | 7,1 / 5,5 / 6,7 / 6,4 | 7,7 / 5,0 / 7,7 / 4,7 | 5,3 / 4,1 / 5,8 / 4,4 |
| Kohlenhydrate | 8,8 / 5,4 / 7,5 / 6,3 | 9,5 / 4,9 / 8,6 / 4,7 | 6,6 / 4,0 / 6,5 / 4,4 |
| Fett | 6,4 / 5,8 / 6,3 / 5,4 | 6,9 / 5,3 / 7,2 / **4,0** | 4,8 / 4,4 / 5,4 / 3,7 |
| Trend | 8,4 / 5,2 / 7,9 / 6,2 | 9,1 / 4,8 / 9,1 / 4,6 | 6,3 / 3,9 / 6,8 / 4,3 |
| Verbrauch | 6,9 / 5,7 / 6,6 / 6,4 | 7,5 / 5,2 / 7,6 / 4,7 | 5,2 / 4,3 / 5,8 / 4,4 |

Entschieden (F-7): Das Fett-Blau in sand wechselt von `#4a6b82` auf `#3f62a6` (5,4 auf `surface`, 4,0 auf `bg`; klarer vom neutralen Kalorien-Marineblau zu unterscheiden). Als Text direkt auf `bg` bleibt es unter 4,5 : 1; die Ausnahme `sand:fat-text-on-bg` im Test bleibt deshalb bestehen. Regel: Fett-Text in sand nur auf `surface`; auf `bg` trägt die Zahl `text` und nur der Buchstabe die Fett-Farbe (so ist es in der Stundensumme heute schon).

**Was sich in `index.css` ändert `[D-01]`**

1. Kopfkommentar: „Glut auf Tinte“ → „Pflaume auf Sand“; Zeile zu den Datenfarben: „calories = neutral ink“.
2. `@theme`: `--color-accent: #d6a8e4`, `--color-on-accent: #1d1020`, `--color-kcal: var(--color-text)`; neu `--color-select: #3b3239`, `--color-on-select: var(--color-text)`, `--color-focus: var(--color-accent)`, `--color-border: #7a7068`; `--color-highlight` löschen.
3. Beide Light-Blöcke (Media-Query und `[data-theme="light"]`): `accent #6a2f7a`, `on-accent #ffffff`, `kcal` löschen (erbt `var(--color-text)`), neu `select #e7deea`, `border #80858f`.
4. Navy: `accent #d9b0e6`, `on-accent #1a1226`, `highlight` und `kcal` löschen, neu `select #393f55`, `border #7f8a98`. Die Ausnahme `navy:accent-on-surface` im Test entfällt.
5. Sand: `accent #55306b`, `kcal` löschen, `fat #3f62a6`, neu `select #dcd3d8`, `border #7d7167`. Flächen, `line`, `text`, `muted` und alle übrigen Datenfarben bleiben Zeichen für Zeichen.
6. Utility `chip-selected`: `background: var(--color-select); color: var(--color-on-select); box-shadow: inset 0 0 0 1.5px var(--color-accent);` – der Navy-Sonderfall (`index.css:384-389`) wird gelöscht.
7. Utility `field`: `border: 1px solid var(--color-border)`; `&:focus { border-color: var(--color-focus); box-shadow: 0 0 0 1px var(--color-focus); }`.
8. Neu im `@layer base`: `:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }` für `button, a, select, [role="radio"], [role="tab"], [role="switch"]`.
9. Neue Utilities: `btn-text` (4.4), `on-bg` (Bedienelement direkt auf dem Seitenhintergrund: `background: var(--color-surface); box-shadow: inset 0 0 0 1px var(--color-border);`), `toast-in` Richtung umkehren (`translateY(12px)`, weil Meldungen nach `[E-12]` unten erscheinen).

**Ersetzungen im Code `[D-02]`** (mechanisch, per Suche)

| Heute | Neu | Anzahl |
|---|---|---|
| `text-highlight` | `text-accent` | 3 |
| `bg-highlight` | `bg-accent` | 3 |
| `border-highlight` | `border-focus` | 3 |
| `outline-highlight` | `outline-focus` | 11 |
| `border-accent text-accent` als Auswahlzustand (`Onboarding.tsx:149`, `161`, `226`) | `chip-selected` | 3 |
| `border-accent` an Feldern mit eigener Eingabe (`QuickAdd.tsx:63`) | `border-focus` | 1 |
| `accent-[var(--color-kcal)]` an Kontrollkästchen | entfällt mit dem Schalter-Baustein `[M-03]`; bis dahin `accent-[var(--color-accent)]` | 3 |
| `var(--color-highlight)` in `style` | `var(--color-accent)` | alle |
| `bg-kcal` / `text-kcal` / `border-kcal` | bleiben (Wert ist jetzt neutral) | 14 |
| `bg-carbs` / `text-carbs` für Ziel und Wiegungen (`Strategy.tsx:81`, `Dashboard.tsx:232`, `261`, `GoalSheet.tsx:157`) | `text-accent` / `var(--color-accent)` bzw. `bg-select` | 4 |
| `bg-tdee` für Wasser (`FoodLog.tsx:401`), `var(--color-tdee)` für Schritte (`Dashboard.tsx:346`) | `bg-text/60` bzw. `var(--color-muted)` (kein Makro, kein Verbrauch → neutral) | 2 |
| `bg-fat/20 text-fat` für „Vorsicht“ (`GoalSheet.tsx:209`) | Hinweis-Baustein (4.4): `bg-surface-2 text-text` mit Info-Symbol | 1 |
| `bg-protein` / `bg-kcal` als Statuspunkt (`More.tsx:184`) | gefüllter Punkt in `text` = in Ordnung; Ring in `text` + Text = Problem | 1 |

**Test `src/theme.contrast.test.ts` `[D-03]`**
- Ausnahme `navy:accent-on-surface` löschen.
- Neu: `accent` auf `bg`, `surface`, `surface-2` ≥ 4,5 in jedem Theme; `text` und `accent` auf `select` ≥ 4,5; `border` auf `bg`, `surface`, `surface-2` ≥ 3 (navy `surface-3` ist halbtransparent und wird nicht geprüft).
- Neu: `kcal` löst in jedem Theme auf denselben Wert wie `text` auf.
- Neu: In `index.css` kommt die Zeichenfolge `highlight` nicht mehr vor.
- Die Prüfung „sand keeps its fixed fat blue“ erwartet neu `#3f62a6`; der Kommentar zur Ausnahme `sand:fat-text-on-bg` nennt den neuen Wert.

### 4.4 Komponenten-Regeln

Jede Regel ist so geschrieben, dass sie ohne Ermessensspielraum anwendbar ist.

**Farbe nach Rolle – die Grundregel**

| Rolle | Aussehen | Nie |
|---|---|---|
| primäre Aktion | Füllung `accent`, Text `on-accent` | mehr als ein Hauptknopf pro Bildschirm oder Sheet |
| Auswahl | Füllung `select`, Rand 1,5 px `accent`, Text `text` | Füllung `accent` |
| aktiver Ort (Tab, heutiger Tag) | Text/Symbol in `accent`, Fläche `surface-2` | Füllung `accent` |
| Fortschritt | Balken in Datenfarbe oder `text`; Check-in-Streifen in `text` | `accent` |
| Messwert | Datenfarbe mit Buchstabe oder Wort | Datenfarbe ohne Beschriftung; Datenfarbe für etwas anderes |
| Hinweis | Fläche `surface-2`, Info-Symbol, Text `text` | Buntfarbe |
| über dem Ziel | dieselbe Darstellung wie unter dem Ziel, Text „120 kcal über Ziel“ in `muted` | Rot, Orange, Warnsymbol |

Rot kommt in der App nicht vor – auch nicht für Löschen.

**Buttons** `[D-04]`

| Typ | Klassen | Maße | Verwendung |
|---|---|---|---|
| Primär | `btn btn-primary` | Höhe 48 px, Radius `rounded-control`, volle Breite im Fuß von Sheets | die eine Hauptaktion; Beschriftung = Verb + Gegenstand („2 eintragen · 12:00“) |
| Sekundär | `btn` | Höhe 48 px im Fuß, sonst 44 px | Alternative zur Hauptaktion, Aktionen in Karten |
| Text | `btn-text` **neu**: kein Hintergrund, Text `accent`, `font-weight: 500`, Mindestfläche 44 × 44 px, Polster 12 px | – | Nebenwege („Alte Ziele behalten“, „Teller leeren“); ersetzt alle unterstrichenen Textlinks |
| Symbol | rund, 44 × 44 px, `surface-2` auf Karten, `on-bg` direkt auf dem Hintergrund | Symbol 20 px | nur mit `aria-label`; nur für die in „Icon-Regeln“ erlaubten Symbole |
| Destruktiv | wie Sekundär, mit Papierkorb-Symbol links und eindeutigem Verb („Aus dem Katalog löschen“) | – | immer mit Rückgängig; keine eigene Farbe |

- Ein Knopf im Fuß eines Sheets ist immer `rounded-control`. Die heutigen `!rounded-full`-Überschreibungen an Hauptknöpfen entfallen (z. B. `Sheets.tsx:271`, `587`; `CheckInSheet.tsx:118`, `129`; `GoalSheet.tsx:255`). Voll gerundet sind nur Symbol-Knöpfe, Chips und das Dock.
- Gesperrt: `opacity: 0.4` (vorhanden) plus sichtbarer Grund direkt darüber oder darunter in `text-label text-muted`.
- Zwei Knöpfe nebeneinander: links Sekundär (2 Teile), rechts Primär (3 Teile).

**Chips, Segmented Control, Tabs – wann welches** `[D-05]`

| Baustein | Bedeutung | Aussehen | Beispiele |
|---|---|---|---|
| **Segmented Control** (`components/Segmented.tsx`) | 2–5 Ansichten oder Modi derselben Sache; genau eine ist aktiv; wirkt sofort | zusammenhängende Leiste `surface-2`, Daumen `surface` mit `text`, `rounded-control`, Höhe 36 px + `hit-44` | Gegessen/Übrig, Eingabe in g/kcal/P/F/K, Portion/Rezept, 1W/1M/3M |
| **Filter-Chip** | schränkt eine Liste ein; einer aus mehreren | einzelne Pillen `rounded-full`, Höhe 36 px + `hit-44`; aktiv = `chip-selected` | Alle/Favoriten/Mahlzeiten/Rezepte im Logger |
| **Wert-Chip** | setzt einen Wert in ein Feld | Pille mit Zahl und Einheit; aktiv = `chip-selected`, wenn der Feldwert genau passt | Schnellwerte 100 g, 250 g |
| **Options-Kachel** | eine Wahl in einem Formular, 2–4 Optionen mit Erklärung | Rechteck `rounded-control`, min. 56 px hoch, Titel + Untertitel; aktiv = `chip-selected` + Haken rechts oben | Ziel-Typ, Geschlecht, Aktivität |
| **Tabs** | – | es gibt keine Tabs innerhalb von Seiten; die einzige Tab-Leiste ist das Dock | |
| **Auswahlfeld (`select`)** | nur für lange, selten geänderte Listen in Einstellungen | `field` | Sprache |

- Pro Bildschirmbereich höchstens eine Chip-Reihe. Auf der Detailseite: Schnellwerte als Chips, Einheit als Auswahl im Mengenfeld (`g ⌄`), „Eingabe in“ als Segmented Control.
- Chips, die eine Aktion auslösen (heute: Alternativen in „Up next“), gibt es nicht. Aktionen sind Knöpfe oder Zeilen mit „+“.

**Auswahlzustände**
- Einfachauswahl: `chip-selected`; `role="radio"` + `aria-checked` in einer `radiogroup`.
- Mehrfachauswahl (Wochentage, Einträge): `chip-selected` + Haken; `aria-pressed`.
- Liste mit „+“/„✓“ (`[E-08]`): „+“ = Symbol-Knopf `surface-2`; „✓“ = Symbol-Knopf mit `select`-Füllung, `accent`-Rand, Haken in `accent`.
- Gewählter Tag im Wochenstreifen: Zahl in einem Kreis mit `select`-Füllung und `accent`-Rand; „heute“ zusätzlich Wochentagskürzel in `accent`.
- Aktiver Tab im Dock: Symbol gefüllt, Text und Symbol in `accent`, Fläche `surface-2`.

**Eingabefelder mit Einheit** `[D-06]`
- Ein Baustein `AmountField` (entsteht aus `[C-01]`): `[−] [ Zahl  Einheit ⌄ ] [+]`. Feld `field`, Höhe 52 px, Zahl `text-value` (22 px), rechtsbündig vor der Einheit; Einheit in `muted`, mit Pfeil nur, wenn es mehr als eine Einheit gibt. −/+ sind Symbol-Knöpfe 48 px.
- Einfache Zahlenfelder (Alter, Schritte): `field`, Höhe 48 px, Beschriftung darüber in `text-label text-muted`, Einheit im Feld rechts.
- Beschriftung steht immer über dem Feld, nie nur als Platzhalter. Platzhalter zeigt ein Beispiel („z. B. 80“).
- Fehler: Text unter dem Feld in `text-label text-text` mit Info-Symbol, Feldrand 2 px `text`; `aria-invalid`, `aria-describedby`. Keine Farbe.
- Alle Zahlenfelder sind `NumInput` (`[X-04]`).

**Listenzeilen**
- Höhe min. 56 px, Polster 16 px seitlich. Aufbau: optional Symbol in 40-px-Kreis (`surface-2`) · Titel `text-body` (ggf. `font-medium`) + Untertitel `text-label text-muted` · rechts Wert in `muted`, Pfeil 18 px oder Symbol-Knopf.
- Die ganze Zeile ist ein Ziel; ein zweiter Knopf in der Zeile (z. B. „+“) hat eine eigene 44-px-Fläche und einen eigenen Namen.
- Trennung durch `divide-line` innerhalb einer Karte; in navy durch 8 px Abstand (Linien sind dort transparent).

**Karten**
- `rounded-card bg-surface p-4`, kein Rand, kein Schatten. Abstand zwischen Karten 12 px, vor einer Abschnittsüberschrift 32 px.
- Eine Karte hat höchstens eine Überschrift (`text-section` bei Hauptkarten, sonst `text-body font-semibold`) und höchstens zwei Knöpfe am unteren Rand.
- Karten in Karten gibt es nicht. Hervorgehobene Bereiche in einer Karte sind `rounded-control bg-surface-2 p-3`.

**Sheets und Logger**
- Kopf: links genau ein Knopf („✕“ auf der Startseite eines Sheets, „‹“ auf Unterseiten), Titel mittig `text-section` ohne Zusatzinhalte, rechts höchstens zwei Symbol-Knöpfe.
- Fuß: fester Bereich mit `border-t border-line`, Polster 12/16 px + `pb-safe`, enthält die Hauptaktion. Inhalte, die scrollen können, liegen nie im Fuß.
- Größe: `auto` für bis zu etwa 60 % Bildschirmhöhe, sonst `full` (88 dvh).
- Hintergrund-Abdunklung `bg-black/55` (vorhanden); in sand und light `bg-black/40`, damit der Sprung kleiner ist (neues Token `--color-scrim`: dark/navy `rgb(0 0 0 / 0.55)`, light/sand `rgb(0 0 0 / 0.4)`).

**Leere Zustände**
- Aufbau: eine Zeile, was fehlt (`text-body font-medium`); eine Zeile, was es bringt (`text-label text-muted`); genau ein Knopf (Sekundär, in der Tagebuch-Leerkarte Primär). Kein Bild, kein Emoji.
- Kacheln ohne Daten zeigen statt „–“ den nächsten Schritt (`[O-03]`).

**Meldungen (Toasts)**
- Position unten über dem Dock (`[E-12]`), `rounded-control`, Fläche `text`, Schrift `bg` (umgekehrte Farben: in jedem Theme ≥ 8 : 1 und klar von Karten getrennt). Aktion als `btn-text` in der Schriftfarbe der Meldung, unterstrichen.
- Text: Was ist passiert, in einem Satzteil, ohne Ausrufezeichen. Höchstens eine Aktion („Rückgängig“).
- Dauer 2,6 s ohne, 5 s mit Aktion. Nur eine Meldung gleichzeitig; eine neue ersetzt die alte.

**Typografie pro Seitentyp** `[D-07]`

Neue Größen in `@theme`: `--text-value: 1.375rem` (Zeilenhöhe 1.15, Gewicht 600) für Zahlenwerte in Karten; `--text-hero: 2rem` (Zeilenhöhe 1, Gewicht 700) für die eine Hauptzahl in Sheets. `display` (40 px) bleibt der Tageskarte vorbehalten.

| Seitentyp | Titel | Abschnitt | Hauptzahl | Inhalt | Nebentext | Kleinstes |
|---|---|---|---|---|---|---|
| Hauptseite (Tab) | `text-title` | `text-section` | `text-display` (nur Tageskarte) | `text-body` | `text-label` | `text-micro` nur für Großbuchstaben-Etiketten |
| Detailseite | `text-section` im Kopf | `text-section` | `text-hero` | `text-body` | `text-label` | Achsenbeschriftung `text-micro` |
| Sheet / Logger | `text-section` | `text-body font-semibold` | `text-hero` | `text-body` | `text-label` | – |
| Listenzeile | – | – | `text-value` rechts | `text-body` | `text-label` | – |

Ersetzung der Tailwind-Standardgrößen (damit nur noch die Skala vorkommt): `text-xs` → `text-label`; `text-sm` → `text-body` (Inhalt) oder `text-label` (Nebentext); `text-base` → `text-body`; `text-lg` → `text-section` (Überschrift) oder `text-body font-semibold`; `text-xl`, `text-2xl` → `text-value`; `text-4xl` → `text-hero`. Zahlen immer `tabular-nums`. Großbuchstaben nur bei `text-micro`-Etiketten mit `tracking-wide`.

**Abstände**
- Raster 4 px. Seitenrand 16 px. In Karten 16 px. Zwischen Beschriftung und Feld 4 px, zwischen Feldern 12 px, zwischen Gruppen 24 px, vor Abschnittsüberschriften 32 px.
- Mindestabstand zwischen zwei antippbaren Zielen 8 px.

**Ecken**
- `rounded-card` (22 px): Karten, Sheets oben. `rounded-control` (14 px): Knöpfe, Felder, Options-Kacheln, Meldungen, Bereiche in Karten. `rounded-full`: Symbol-Knöpfe, Chips, Dock, Balken. Andere Radien (z. B. `rounded-lg` in `GoalSheet.tsx:209`) kommen nicht vor.

**Bewegung** `[D-08]`
- `--motion-fast` 140 ms: Druck-Rückmeldung, Farbwechsel, Chip-Auswahl. `--motion-base` 320 ms: Ein- und Ausblenden, Aufklappen, Hervorhebung neuer Einträge (dort 1.200 ms Ausklingen). Federn (`SPRINGS` in `lib/physics`) nur für Sheets, Detailseiten und Ziehen.
- Kurve `--ease-spring` für alles, was erscheint; verschwindende Elemente dieselbe Kurve mit `--motion-fast`.
- Bewegt wird nur `transform` und `opacity`.
- „Bewegung reduzieren“: Sheets und Detailseiten erscheinen ohne Fahrt (bei Detailseiten vorhanden, `DetailStack.tsx:43`; für `Sheet.tsx` ergänzen: `prefersReducedMotion()` → `spring.set(0)` statt `spring.to`), Zahlen rollen nicht (`RollingNumber.tsx`), Hervorhebungen wechseln ohne Übergang.
- Jede Animation hat einen Endzustand, der auch ohne `requestAnimationFrame` erreicht wird (Sicherung: `setTimeout` mit 600 ms, der den Zielwert setzt – siehe Risiko in Abschnitt 8).

**Icon-Regeln** `[D-09]`
- Eine Strichstärke: 1,8 (Standard in `components/icons.tsx`). Die Ausnahme `strokeWidth={2.2}` am „+“ im Dock (`TabBar.tsx:61`) bleibt als einzige, weil das Symbol dort 26 px groß auf einer Füllung steht.
- Drei Größen: 16 px (in Chips und neben `text-label`), 20 px (in Knöpfen und Zeilen), 24 px (Dock, Kopf-Knöpfe). Andere Größen (10, 11, 14, 15, 18, 22, 26 px) werden auf die nächste erlaubte gesetzt; das Dock-„+“ behält 26 px.
- Symbol allein ist nur erlaubt für: Schließen, Zurück, Plus, Mehr („⋯“), Suche, Kalender, Papierkorb in Zeilen, Favorit, Barcode im Suchfeld. Alles andere hat Symbol + Text.
- Kein Symbol ersetzt eine Einheit: „kcal“ wird ausgeschrieben; `IconFlame` entfällt in `EntryCard.tsx:32` und `RecipeBuilder.tsx:199`.
- Textzeichen als Symbole („▾“, „▴“, „⇄“, „↺“, „★“, „⚠️“) werden durch SVG-Symbole mit `aria-hidden` ersetzt.
- Ein Symbol hat eine Bedeutung (2.2). Jedes Symbol ist `aria-hidden`; den Namen trägt der Knopf.

### 4.5 App-Icon, Splash, Android-Widget `[D-10]`

Orange steckt außerhalb von `index.css` an diesen Stellen:

| Datei | Heute | Neu |
|---|---|---|
| `frontend/public/icon.svg` | Kurve `stroke="#f0764a"` | `#d6a8e4`; Hintergrund `#151312`, Achsen `#36312e`, Punkte `#f4efe9`, die drei Makro-Quadrate bleiben |
| `frontend/capacitor.config.ts:19` | `iconColor: '#f0764a'` (Benachrichtigungen) | `'#d6a8e4'` |
| `frontend/android/app/src/main/res/drawable/widget_progress.xml` | Fortschritt `#FFF0764A` | `#FFF4EFE9` (Kalorien sind neutral; 11,2 : 1 auf dem Track `#36312E`) |
| `frontend/android/app/src/main/res/drawable/ic_launcher_background.xml` | Vorlagen-Grün `#26A69A` mit Raster | einfarbig `#151312` |
| `frontend/android/app/src/main/res/values/ic_launcher_background.xml` | `#FFFFFF` | `#151312` |
| `frontend/assets/icon-only.png`, `icon-foreground.png`, `icon-background.png`, `splash.png`, `splash-dark.png` | aus `icon.svg` erzeugt | neu erzeugen mit `frontend/scripts/make-app-icons.mjs`, danach `npx @capacitor/assets generate --android --iconBackgroundColor '#151312' --splashBackgroundColor '#151312'` (Befehl steht im Skript, Zeile 2) |
| `frontend/public/pwa-*.png`, `maskable-icon-512x512.png`, `apple-touch-icon-180x180.png`, `favicon.ico` | aus `icon.svg` erzeugt | `npx pwa-assets-generator` (siehe `pwa-assets.config.ts`) |
| alle `android/app/src/main/res/drawable*/splash.png`, `mipmap-*` | erzeugt | entstehen durch die beiden Befehle oben; nicht von Hand ändern |
| `frontend/android/app/src/main/assets/capacitor.config.json` | Kopie mit `#f0764a` | entsteht bei `npx cap sync`; nicht von Hand ändern |

Unverändert bleiben (kein Orange, Hintergrund bleibt `#151312`): `index.html:6`, `vite.config.ts:52-53`, `pwa-assets.config.ts:5`, `scripts/make-android-res.mjs:12`, `lib/theme.ts:11`, `widget_bg.xml`, die Textfarben in `layout/widget_kcal.xml`.

Hinweise:
- Das Widget hat nur ein dunkles Aussehen. Ein helles Gegenstück ist ein neues Feature und steht in Teil C zur Bewertung.
- Icons und Splash zu erzeugen ändert viele Binärdateien, aber keine APK. Eine APK wird nur gebaut, wenn der Nutzer es ausdrücklich verlangt.
- Bei Richtung A wäre die Kurve im Icon `#f4efe9` und die Punkte entfielen; bei Richtung C `#8fd3b4`.

## 5. Fehlende Features und Verbesserungen

Stand: Teil C, 2026-11-11. Die Fragen F-1 bis F-13 sind entschieden (8.1): Es gelten die Empfehlungen. Stellen mit „(Annahme F-x)“ sind damit bestätigt.

Spalten: Aufwand S (bis 2 h) / M (halber Tag) / L (ein Tag und mehr) · Wirkung 1 (nett) bis 3 (verändert den Alltag) · „Lokal?“ = funktioniert ohne Netz und ohne Server. Sortiert nach Wirkung, dann Aufwand. Die Spalte „Aufgabe“ verweist auf Abschnitt 7.

### 5.1 Muss für 10/10

| # | Problem / Nutzen | Vorschlag | Aufw. | Wirk. | Dateien | Lokal? | Aufgabe |
|---|---|---|---|---|---|---|---|
| 1 | Jede schreibende Aktion soll umkehrbar sein; heute fehlt das bei Eintragen, Schnelleintrag, Check-in, Teller leeren, „Auf morgen kopieren“, Gewicht | alles über `undoable` | S | 3 | `FoodDrawer.tsx`, `Sheets.tsx`, `strategy/CheckInSheet.tsx`, `drawer/Plate.tsx` | ja | R06, R12, R18, R22 |
| 2 | „+“ führt in ein Menü statt zur Aufgabe | „+“ öffnet den Logger direkt | S | 3 | `TabBar.tsx`, `Sheets.tsx`, `store/useUI.ts` | ja | R10 |
| 3 | Nach dem Eintragen sieht man den Eintrag nicht | zur Stunde scrollen, hervorheben, Meldung unten | S | 3 | `FoodLog.tsx`, `App.tsx` | ja | R06, R14 |
| 4 | Zwei Speicherwege, Teller wird still mit eingetragen | eine Speicherregel `[E-05]` | M | 3 | `FoodDrawer.tsx`, `drawer/FoodDetail.tsx`, `drawer/Plate.tsx`, `drawer/QuickAdd.tsx` | ja | R12 |
| 5 | Mengeneingabe sieht an drei Stellen verschieden aus | ein Baustein `AmountField` | M | 3 | `drawer/Plate.tsx`, `drawer/FoodDetail.tsx`, `Sheets.tsx` | ja | R08 |
| 6 | Farbe unterscheidet Aktion, Auswahl und Messwert nicht | Palette und Rollen aus Abschnitt 4 | M | 3 | `index.css`, alle Komponenten | ja | R01, R02 |
| 7 | Gewicht: Platzhalter wirkt wie Wert, „Gespeichert“ ohne Speichern | Vorbelegung, Knopf nennt den Wert | S | 3 | `Sheets.tsx` | ja | R18 |
| 8 | Viele Ziele unter 44 px | Bausteine mit festen Maßen, automatischer Test | M | 2 | alle Komponenten, `e2e/a11y.spec.ts` | ja | R07, R26 |
| 9 | Dialoge ohne Fokus-Führung | Fokus setzen, halten, zurückgeben | S | 2 | `components/Sheet.tsx`, `components/Intro.tsx` | ja | R05 |
| 10 | Zwei Tastaturen je nach Bildschirm | alle Zahlenfelder `NumInput` | M | 2 | siehe `[X-04]` | ja | R08 |
| 11 | Kein Offline-Zustand, rohe Fehlermeldungen | `useOnline`, Klartext | S | 2 | `drawer/CatalogSearch.tsx`, `FoodDrawer.tsx`, neu `store/online.ts` | ja | R09 |
| 12 | Kopieren auf anderen Tag braucht vier Schritte und zwei Menüs | Ziel-Sheet „Wohin?“ | M | 2 | `Sheets.tsx`, `FoodLog.tsx`, `store/useUI.ts` | ja | R17 |
| 13 | Tagebuch zeigt nur 53 % Inhalt | Kopf verkleinern, Leiste entfernen | M | 2 | `FoodLog.tsx`, `foodlog/MacroSummary.tsx` | ja | R10, R16 |
| 14 | Gewicht hat keinen sichtbaren Platz und Status | Zeile „Tageswerte“ | M | 2 | `FoodLog.tsx`, neu `foodlog/DayValues.tsx` | ja | R16 |
| 15 | Drei Check-in-Einstiege, nichts umkehrbar | ein Einstieg, Vorher/Nachher, Rückgängig | M | 2 | `Strategy.tsx`, `strategy/*` | ja | R22 |
| 16 | `confirm()` des Browsers für Zerstörendes | App-Sheet mit Wiederherstellungspunkt | S | 2 | `Settings.tsx` | ja | R23 |
| 17 | Onboarding ohne Ergebnis, alles auf einer Seite | fünf Schritte mit Ergebnis | L | 2 | `Onboarding.tsx`, `Intro.tsx` | ja | R25 |
| 18 | Unübersetzte Texte | über `t(...)` | S | 1 | `drawer/CatalogSearch.tsx`, `drawer/RecipeBuilder.tsx` | ja | R11, R20 |
| 19 | Namen anderer Apps in UI-Texten (Annahme F-1) | allgemeine Formulierung | S | 1 | `Onboarding.tsx`, `More.tsx`, `i18n/de.ts` | ja | R23, R25 |

### 5.2 Sollte

| # | Problem / Nutzen | Vorschlag | Aufw. | Wirk. | Dateien | Lokal? | Aufgabe |
|---|---|---|---|---|---|---|---|
| 20 | Rezept anlegen heißt: jede Zutat einzeln suchen | Teller „Als Rezept speichern“, Mehrfachauswahl bei Zutaten | M | 2 | `drawer/Plate.tsx`, `drawer/RecipeBuilder.tsx` | ja | R20 |
| 21 | Leerer Tag: man fängt bei null an | „Tag von gestern kopieren“ im leeren Zustand | S | 2 | `FoodLog.tsx` | ja | R16 |
| 22 | Kacheln ohne Daten zeigen „–“ | nächster Schritt als Text | S | 2 | `Dashboard.tsx`, `DashboardPages.tsx` | ja | R21 |
| 23 | Wer viele Produkte scannt, will keinen Zwischenschritt (F-3) | Einstellung „Scans direkt auf den Teller“ (aus) | S | 1 | `FoodDrawer.tsx`, `More.tsx`, `lib/appState.ts` | ja | R27 |
| 24 | Online-Suche braucht immer einen Extra-Tap | Einstellung „Online automatisch suchen, wenn dein Katalog nichts findet“ (aus; 600 ms Verzögerung) | S | 1 | `drawer/CatalogSearch.tsx`, `More.tsx`, `lib/appState.ts` | optional | R27 |
| 25 | Schnelleintrag lässt sich nicht wiederverwenden | im Eintrag-Menü „Als Lebensmittel speichern“ (öffnet den Editor vorbelegt) | S | 1 | `Sheets.tsx`, `drawer/FoodEditor.tsx` | ja | R27 |
| 26 | Theme-Wahl ohne Vorschau | Seite mit vier Vorschau-Kacheln | S | 1 | `More.tsx` | ja | R23 |
| 27 | Algorithmus-Seite ohne Zurücksetzen | Knopf mit Rückgängig, Klartext-Namen | S | 1 | `Settings.tsx` | ja | R23 |

### 5.3 Später (keine Aufgabe in Abschnitt 7)

| # | Idee | Aufw. | Wirk. | Lokal? | Warum später |
|---|---|---|---|---|---|
| 28 | Helles Widget bzw. Widget folgt dem Theme | M | 1 | ja | eigener Android-Umbau, kein Flow hängt daran |
| 29 | Zweites Widget „Gewicht eintragen“ | M | 1 | ja | App-Shortcuts decken es ab (`lib/shortcuts.ts`) |
| 30 | Breites Layout ab Tablet (zwei Spalten in der Übersicht) | L | 1 | ja | Zielgerät ist das Handy |
| 31 | Notiz pro Tag | M | 1 | ja | ändert das Datenmodell |
| 32 | Zuletzt gesuchte Begriffe | S | 1 | ja | Vorschläge nach Stunde decken den Hauptfall |
| 33 | Wochenbericht als Bild teilen | M | 1 | ja | Zusatznutzen, kein Kern-Flow |
| 34 | Tippfehler-tolerante Suche | M | 2 | ja | `searchFoods` liegt in `lib/` und braucht eigene Tests und Messung; erst nach dem Revamp bewerten |

Nicht aufgenommen, weil gegen harte Regeln: Serien/Abzeichen mit Wertung, Ampelfarben für Ziele, Pflicht-Konto, serverseitige Lebensmittel-Datenbank.

---

## 6. KI-Funktionen über API

Umfang und Grundregeln sind vom Nutzer festgelegt (drei Funktionen F1–F3). Dieser Abschnitt beschreibt Verhalten, Texte, Datenfluss und Technik. Die Aufgaben dazu sind R30–R38 in Abschnitt 7.

### 6.1 Grundsätze (gelten für jede KI-Aufgabe)

1. KI ist ein Zusatzmodul: standardmäßig aus, eigener Schlüssel pro Nutzer, die App funktioniert ohne KI vollständig.
2. KI rechnet nichts. Trend, Verbrauch, Ziele und jede Nährwertsumme entstehen in `src/lib/`. Die KI liefert nur Struktur (Namen, Mengen, Auswahl von Kandidaten, abgelesene Etikettwerte).
3. Jede KI-Ausgabe ist ein bearbeitbarer Vorschlag (Teller oder Lebensmittel-Formular). Gespeichert wird erst nach einer Bestätigung durch den Nutzer.
4. Antworten kommen als JSON nach festem Schema und laufen durch eine reine Prüf-Funktion in `src/lib/ai/`, bevor irgendetwas den Store erreicht.
5. Vor dem ersten Senden zeigt die App einmal, was das Gerät verlässt. Gesendet wird nur das Nötigste.
6. Ohne Netz, ohne Schlüssel oder mit ausgeschaltetem Modul sind KI-Einstiege unsichtbar; nur in „Mehr → KI-Assistent“ steht, wie man sie einschaltet.
7. KI-Texte sind neutral: kein „du musst“, kein „zu viel“, keine Wertung.

### 6.2 Technik

**Anbieter-Adapter und Aufrufweg**

- Schnittstelle `AiProvider` in `src/lib/ai/provider.ts` (nur Typen): `complete(req: AiRequest, opts: { signal: AbortSignal }): Promise<AiResult>` mit `AiRequest = { system: string; text: string; images?: { mediaType: 'image/jpeg'; base64: string }[]; schema: JsonSchema; schemaName: string }` und `AiResult = { ok: true; json: unknown } | { ok: false; error: AiError }`. `AiError = 'no-key' | 'invalid-key' | 'no-credit' | 'bad-model' | 'rate-limit' | 'overloaded' | 'offline' | 'timeout' | 'refused' | 'truncated' | 'bad-response' | 'cancelled' | 'server'`.
- **Schnittstelle: OpenAI-kompatibel (Chat Completions).** Die App spricht ein einziges Protokoll, das OpenRouter, OpenAI und viele andere Anbieter (auch lokale wie Ollama oder LM Studio) verstehen. Damit wählt der Nutzer Anbieter und Modell frei; die App hängt an keinem Hersteller. (Änderung vom 2026-11-11 auf Wunsch des Nutzers; ersetzt den früheren Anthropic-SDK-Adapter.)
- Umsetzung `src/platform/ai/openaiCompatible.ts` mit einem schlanken `fetch` (kein SDK-Paket; hält das Bundle klein und passt zur Regel „dependency-light“). Die Datei wird per `import()` erst geladen, wenn eine KI-Funktion startet (`scripts/check-bundle.mjs` muss grün bleiben).
- **Vor dem Schreiben des Adapters prüft der Ausführende die aktuelle Doku des Chat-Completions-Formats bei OpenRouter (`openrouter.ai/docs`) und OpenAI** (Felder für strukturierte Ausgabe, Bild-Inhalte, Fehlercodes). Festgelegt ist:
  - Aufruf: `POST {baseUrl}/chat/completions` mit `Authorization: Bearer {apiKey}`, `Content-Type: application/json`, Zeitlimit 45 s (`AbortSignal.any([signal, AbortSignal.timeout(45_000)])`), ein Wiederholversuch nur bei 429/5xx. Bei OpenRouter zusätzlich die optionalen Kopfzeilen `HTTP-Referer` (App-Adresse) und `X-Title: openMacro`. Im Server-Weg stattdessen `baseUrl = <serverUrl>/ai/v1` und der Sync-Token als `Authorization: Bearer …`; der Server setzt den echten Schlüssel ein.
  - Körper: `{ model, messages: [{ role: 'system', content: system }, { role: 'user', content: [...] }], response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } }, max_tokens: 4000 }`. **Kein** `temperature`, **keine** Werkzeugaufrufe, **keine** anbieterspezifischen Reasoning-Parameter (die Tiefe wählt der Nutzer über das Modell). Das Feld `effort` aus `AiRequest` entfällt.
  - Lehnt der Anbieter `json_schema` ab (400 mit Hinweis auf `response_format`), wiederholt der Adapter die Anfrage einmal mit `response_format: { type: 'json_object' }` und dem Schema als Text im System-Prompt. Die Prüfung in `src/lib/ai/validate.ts` gilt in beiden Fällen unverändert.
  - Bilder als Inhaltsteil `{ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,…' } }` vor dem Textteil `{ type: 'text', text }`.
  - Vor dem Lesen des Inhalts `choices[0].finish_reason` und `message.refusal` prüfen: `refusal` gesetzt oder `content_filter` → `refused`; `length` → `truncated`. Inhalt `choices[0].message.content` mit `JSON.parse` lesen (umschließende Code-Zäune aus drei Backticks vorher entfernen); schlägt das fehl → `bad-response`.
  - Fehler nach HTTP-Status: 401/403 → `invalid-key`; 402 → `no-credit`; 429 → `rate-limit`; 502/503/529 → `overloaded`; sonstige ≥ 500 → `server`; 400/404 mit Modellbezug → `bad-model`; `TypeError` von `fetch` (kein Netz, CORS) → `offline`; Zeitlimit → `timeout`; Abbruch über das `AbortSignal` → `cancelled`. OpenRouter liefert Fehler teils mit Status 200 und `{ error: { code } }` im Körper; der Adapter wertet `error.code` dann wie einen Status aus.
- Anbieter: Einstellung `ai.baseUrl` (Text), Vorgabe `https://openrouter.ai/api/v1`. Schnellwahlen auf der Einstellungsseite: „OpenRouter“ (`https://openrouter.ai/api/v1`), „OpenAI“ (`https://api.openai.com/v1`), „Eigene Adresse“ (freies Feld, z. B. `http://localhost:11434/v1` für Ollama). Die Adressen stehen nur in `src/lib/ai/defaults.ts`.
- Modell: Einstellung `ai.model` (Text, frei änderbar). Vorgaben in `src/lib/ai/defaults.ts`, nie in Komponenten: für OpenRouter „Genau“ = `anthropic/claude-opus-5.5`, „Günstig“ = `anthropic/claude-haiku-5.5`; für OpenAI und eigene Adressen keine Vorgabe (Feld leer, Pflicht). **Die genauen IDs prüft der Ausführende in R32 gegen `GET https://openrouter.ai/api/v1/models`** und vermerkt Abweichungen. Das Modell muss Bilder (F2) und strukturierte Ausgabe unterstützen; die Einstellungsseite sagt das in einem Satz. Optional: Knopf „Modelle laden“ ruft `GET {baseUrl}/models` und bietet die IDs als Liste an (nur wenn die Antwort gültig ist; sonst bleibt das Textfeld).

**Reine Funktionen in `src/lib/ai/` (jede mit `*.test.ts`)**

| Datei | Inhalt |
|---|---|
| `schemas.ts` | JSON-Schemas für F1, F2, F3 (alle Objekte mit `additionalProperties: false` und `required`), dazu die TypeScript-Typen |
| `validate.ts` | `validateParse`, `validateLabel`, `validateSuggestions`: prüfen Typ, Bereich, Länge; geben `{ ok: true, value } | { ok: false, reason }` zurück; schneiden Texte auf 80 Zeichen, begrenzen Listen (F1: 20 Positionen, F3: 3 Vorschläge mit je 5 Teilen) |
| `prompts.ts` | `buildParsePrompt`, `buildLabelPrompt`, `buildSuggestPrompt`: bauen System- und Nutzertext; deterministisch (gleiche Eingabe → gleicher Text) |
| `match.ts` | F1: `matchItem(item, foods)` → Treffer aus dem Katalog nach Namensähnlichkeit, sortiert nach `logCount`; `resolveAmount(item, food)` → Menge und Einheit aus `portionsFor(food)` oder Gramm |
| `plausibility.ts` | F2: `checkLabel(values)` → Liste von Hinweisen: Energie weicht um mehr als 15 % von `4·P + 4·K + 9·F` ab; ein Wert über 100 g pro 100 g; Summe P + K + F über 100 g; kcal über 900 pro 100 g; negative Werte |
| `candidates.ts` | F3: `buildCandidates(foods, meals, logs, remaining, limit = 40)` → kompakte Liste `{ id, name, per100g: { kcal, p, f, c }, usual: { qty, unit, grams } }`, bevorzugt nach `logCount`, Favoriten und Passung zum Rest |
| `recompute.ts` | F3: `scoreSuggestion(parts, foods, eaten, targets)` → rechnet Makros jeder Kombination mit `foodAtGrams` nach und liefert „danach“-Werte über `dayAfter` |
| `errors.ts` | `aiErrorText(error)` → EN-Schlüssel der Fehlermeldung |
| `image.ts` | reine Maßberechnung `fitWithin(w, h, 1568)`; das eigentliche Verkleinern (Canvas) liegt in `src/platform/image.ts` |

**Schemas (Kurzform)**

- F1 `ParseResult`: `{ hourHint: number | null, items: [{ name: string, quantity: number | null, unit: 'g' | 'ml' | 'piece' | 'slice' | 'cup' | 'tbsp' | 'tsp' | 'serving' | null, alternatives: string[] }] }`. `alternatives` enthält genauere Bezeichnungen, wenn der Name mehrdeutig ist (höchstens 4).
- F2 `LabelResult`: `{ name: string | null, brand: string | null, basis: 'per100g' | 'per100ml', kcal: number | null, kj: number | null, protein: number | null, carbs: number | null, sugar: number | null, fat: number | null, saturatedFat: number | null, fiber: number | null, salt: number | null, servingSize: { amount: number, unit: 'g' | 'ml' } | null, uncertain: string[] }`. `uncertain` nennt Feldnamen, die schlecht lesbar waren.
- F3 `SuggestResult`: `{ suggestions: [{ title: string, reason: string, parts: [{ id: string, grams: number }] }] }`. `id` muss aus der gesendeten Kandidatenliste stammen; unbekannte IDs verwirft `validateSuggestions`.

**Schlüssel-Speicher (`src/platform/secrets.ts`)**

- Funktionen: `getAiKey(): Promise<string | null>`, `setAiKey(key, { sessionOnly }): Promise<void>`, `clearAiKey(): Promise<void>`, `maskKey(key): string` (zeigt `sk-…` plus die letzten vier Zeichen).
- Android: Plugin `@aparajita/capacitor-secure-storage` (speichert verschlüsselt mit einem Schlüssel aus dem Android Keystore; wird aktiv gepflegt und folgt den Capacitor-Hauptversionen). Bei der Umsetzung die Version wählen, die zur installierten Capacitor-Hauptversion passt; passt keine, Ausweichplugin `capacitor-secure-storage-plugin` und Umsetzungsnotiz.
- Browser/PWA: eigener IndexedDB-Eintrag `openmacro_secret_ai_v1` über `idb-keyval` – nicht im App-State `openmacro_state_v1`.
- „Nur für diese Sitzung merken“: Schlüssel liegt nur in einer Modul-Variable und ist nach dem Neuladen weg.
- Der Schlüssel ist nie Teil von `Settings`, `selectData`, `exportBackup`, Sync, Auto-Backup oder CSV-Export. Ein Test belegt das (R31).

**Einstellungen (`Settings.ai`, geräte-lokal)**

`ai?: { enabled: boolean; baseUrl?: string; model?: string; route?: 'direct' | 'server'; consentAt?: number; speech?: boolean }` in `lib/appState.ts`, Schlüssel `'ai'` in `DEVICE_LOCAL_SETTINGS` (damit weder Sync noch Backup es übertragen). Kein Migrationsschritt nötig: fehlt das Feld, gilt „aus“.

**Server-Weg (nur Self-Hosted, optional)**

- `api/server.js`: neue Route `POST /api/ai/v1/chat/completions`. Sie verlangt denselben Bearer-Token wie `/api/state`, leitet den Körper unverändert an `${AI_BASE_URL}/chat/completions` weiter (Umgebungsvariable, Vorgabe `https://openrouter.ai/api/v1`), ersetzt `Authorization` durch `Bearer ${AI_API_KEY}` und gibt Status und Körper zurück. Optional `AI_MODEL`: wenn gesetzt, überschreibt der Server das Feld `model` (damit der Betreiber das Modell festlegt). Ohne `AI_API_KEY` antwortet sie 503. Körpergrenze 10 MB. Keine Protokollierung des Inhalts.
- In der App wählbar unter „KI-Assistent → Weg“: „Direkt (Schlüssel auf diesem Gerät)“ – Vorgabe – oder „Über meinen Server (Schlüssel liegt nur dort)“; nur sichtbar, wenn `syncMode === 'server'`.

**Content-Security-Policy**

Heute gibt es keine. Geplant (Annahme F-11):
- Web-Build (nicht `OPENMACRO_NATIVE`): `vite.config.ts` fügt beim Build ein `<meta http-equiv="Content-Security-Policy">` ein: `default-src 'self'; connect-src 'self' https://world.openfoodfacts.org https://openrouter.ai https://api.openai.com; img-src 'self' data: blob: https://images.openfoodfacts.org; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; media-src 'self' blob:; worker-src 'self'`.
- Self-Hosted: dieselbe Richtlinie als `add_header` in `web/nginx.conf.template`, mit Platzhalter `${CSP_CONNECT_EXTRA}` für einen Sync-Server auf anderer Adresse.
- Android-Build: keine `connect-src`-Einschränkung, weil der Sync-Server dort immer eine fremde Adresse ist. Begründung als Kommentar in `vite.config.ts`.
- Eigene KI-Adressen („Eigene Adresse“) funktionieren damit in der Android-App und im Self-Hosting (Adresse in `CSP_CONNECT_EXTRA` eintragen), in der statisch gehosteten Web-App nur für OpenRouter und OpenAI. Die Einstellungsseite sagt das im Web-Build unter dem Adressfeld: `This web version can only reach OpenRouter and OpenAI. Other addresses work in the Android app or when you host openMacro yourself.` → „Diese Web-Version erreicht nur OpenRouter und OpenAI. Andere Adressen gehen in der Android-App oder wenn du openMacro selbst hostest.“ Lokale Anbieter brauchen außerdem CORS-Freigabe beim Anbieter; schlägt der Aufruf deshalb fehl, meldet die App `offline`.
- Im Dev-Server keine CSP (Vite braucht Inline-Skripte und WebSocket).

**Einwilligung**

Beim ersten Start einer KI-Funktion (wenn `ai.consentAt` fehlt) erscheint einmal ein Sheet:

| EN-Schlüssel | Deutsch |
|---|---|
| `What leaves this device` | „Was dieses Gerät verlässt“ |
| `Only what the request needs goes to the AI provider you set up: the text you type or speak, the photo you take, or a short list of your foods with their nutrition per 100 g and today’s remaining targets. Your history, weight and goals stay here.` | „An den von dir eingerichteten KI-Anbieter geht nur, was die Anfrage braucht: der Text, den du tippst oder sprichst, das Foto, das du aufnimmst, oder eine kurze Liste deiner Lebensmittel mit Nährwerten pro 100 g und den Restwerten von heute. Dein Verlauf, dein Gewicht und deine Ziele bleiben hier.“ |
| `Photos are sent once and not stored in the app.` | „Fotos werden einmal gesendet und in der App nicht gespeichert.“ |
| `The provider bills your key for each request.` | „Der Anbieter rechnet jede Anfrage über deinen Schlüssel ab.“ |
| `Agree and continue` | „Einverstanden, weiter“ |
| `Not now` | „Jetzt nicht“ |

### 6.3 Einstellungen: Mehr → KI-Assistent

Seite (neue `MorePage 'ai'`, Gruppe „Verbindungen“):

1. Schalter „KI-Assistent“ (aus). Darunter ein Satz: `Optional. Turns typed or spoken text and label photos into editable suggestions. Needs your own API key.` → „Optional. Macht aus getipptem oder gesprochenem Text und Etikett-Fotos bearbeitbare Vorschläge. Braucht deinen eigenen API-Schlüssel.“
2. Nur wenn eingeschaltet:
   - Feld „API-Schlüssel“ (`type="password"`, `autocomplete="off"`), Knöpfe „Speichern“, „Testen“, „Löschen“. Gespeichert wird nur maskiert angezeigt (`sk-…abcd`).
   - Kontrollschalter „Nur für diese Sitzung merken“.
   - Hinweis im Browser: `A browser cannot protect a key as well as the phone app. Create a key just for openMacro and set a spending limit at the provider.` → „Ein Browser kann einen Schlüssel nicht so gut schützen wie die Handy-App. Lege einen Schlüssel nur für openMacro an und setze beim Anbieter ein Ausgabenlimit.“ In der Android-App: `Stored encrypted in the Android Keystore. Create a key just for openMacro and set a spending limit at the provider.` → „Verschlüsselt im Android Keystore gespeichert. Lege einen Schlüssel nur für openMacro an und setze beim Anbieter ein Ausgabenlimit.“
   - „Anbieter“: Segmented „OpenRouter | OpenAI | Eigene Adresse“; bei „Eigene Adresse“ ein Textfeld „API-Adresse“ (`type="url"`, Platzhalter `https://…/v1`). Satz darunter: `Any service with an OpenAI-compatible API works.` → „Jeder Dienst mit OpenAI-kompatibler Schnittstelle funktioniert.“
   - „Modell“: bei OpenRouter Segmented „Genau | Günstig“, darunter einklappbar „Eigene Modell-ID“; bei OpenAI und eigener Adresse nur das Feld „Modell-ID“ (Pflicht). Satz: `The model must read images and return structured answers (JSON).` → „Das Modell muss Bilder lesen und strukturierte Antworten (JSON) liefern können.“
   - „Weg“ (nur bei Server-Sync): Segmented „Direkt | Über meinen Server“.
   - „Spracheingabe“: Schalter (aus) mit Satz `Speech is turned into text by your browser or phone, which may use its maker’s online service.` → „Sprache wird von deinem Browser oder Handy in Text umgewandelt; dafür kann der Onlinedienst des Herstellers genutzt werden.“
   - Textknopf „Was verlässt das Gerät?“ öffnet das Einwilligungs-Sheet zum Nachlesen.
3. „Testen“ sendet eine Mini-Anfrage (`text: 'ping'`, Schema `{ ok: boolean }`) und zeigt am Feld „Schlüssel funktioniert“ oder den Fehlertext.

Fehlertexte (`aiErrorText`):

| Fehler | EN-Schlüssel | Deutsch |
|---|---|---|
| `no-key` | `Add your API key under More → AI assistant.` | „Trage deinen API-Schlüssel unter Mehr → KI-Assistent ein.“ |
| `invalid-key` | `The provider rejected the key. Check it under More → AI assistant.` | „Der Anbieter hat den Schlüssel abgelehnt. Prüfe ihn unter Mehr → KI-Assistent.“ |
| `no-credit` | `The provider reports no credit left on this key. Top it up at the provider.` | „Der Anbieter meldet kein Guthaben mehr für diesen Schlüssel. Lade es beim Anbieter auf.“ |
| `bad-model` | `The provider does not know this model. Check the model ID under More → AI assistant.` | „Der Anbieter kennt dieses Modell nicht. Prüfe die Modell-ID unter Mehr → KI-Assistent.“ |
| `rate-limit` | `The provider’s limit is reached. Try again in a moment.` | „Das Limit beim Anbieter ist erreicht. Versuch es gleich noch einmal.“ |
| `overloaded`, `server` | `The provider is busy right now. Try again or enter it by hand.` | „Der Anbieter ist gerade ausgelastet. Versuch es noch einmal oder trag es von Hand ein.“ |
| `offline` | `No connection. Enter it by hand or try again later.` | „Keine Verbindung. Trag es von Hand ein oder versuch es später.“ |
| `timeout` | `That took too long. Try again or enter it by hand.` | „Das hat zu lange gedauert. Versuch es noch einmal oder trag es von Hand ein.“ |
| `refused`, `bad-response`, `truncated` | `No usable answer came back. Enter it by hand.` | „Es kam keine brauchbare Antwort. Trag es von Hand ein.“ |
| `cancelled` | (keine Meldung) | |

Jede Fehlermeldung steht in der Karte, in der die Anfrage lief, mit zwei Knöpfen: „Noch einmal“ und der passende manuelle Weg („Zur Suche“ bzw. „Von Hand ausfüllen“).

### 6.4 F2 – Barcode nicht gefunden → Foto der Nährwerttabelle → neues Lebensmittel

**Einstiege**
- Scan-Ergebnis „unbekannt“ (`[B-01]`, R15): Karte mit drei Knöpfen: `Photograph the nutrition table` → „Nährwerttabelle fotografieren“ (Hauptknopf, nur wenn KI aktiv und online), „Als Lebensmittel anlegen“ (von Hand), „Erneut scannen“.
- Editor „Neues Lebensmittel“ (`drawer/FoodEditor.tsx`): oben Sekundär-Knopf „Nährwerttabelle fotografieren“ (nur wenn KI aktiv und online).

**Ablauf**
1. Sheet „Etikett fotografieren“: Feld 1 „Nährwerttabelle“ (Pflicht), Feld 2 „Vorderseite mit Name (optional)“. Jedes Feld: Knopf „Foto aufnehmen“ → Android `@capacitor/camera` (`CameraSource.Prompt`, Ergebnis als Daten-URL), Browser `<input type="file" accept="image/*" capture="environment">`. Nach der Aufnahme eine Vorschau (80 px) mit „Neu aufnehmen“.
2. „Werte auslesen“ (Hauptknopf): Bilder werden auf höchstens 1568 px Kantenlänge verkleinert und als JPEG (Qualität 0,8) kodiert (`platform/image.ts`). Die Bilder liegen nur im Arbeitsspeicher.
3. Ladezustand: Text „Lese Etikett …“ mit „Abbrechen“ (bricht die Anfrage ab).
4. Antwort → `validateLabel` → `checkLabel`.
5. Der Editor `FoodEditor` öffnet sich vorbelegt: Name, Marke, Barcode (vom Scan), Nährwerte pro 100 g, Einheit aus `servingSize` (`{ label: 'Portion', grams }`), bei `basis: 'per100ml'` „Flüssig“ gesetzt. Fehlt kcal, aber kJ ist da, rechnet die App um (kJ ÷ 4,184) – in `validate.ts`, nicht in der KI.
6. Felder aus `uncertain` und alle Felder, auf die ein Plausibilitäts-Hinweis zeigt, tragen den Zusatz `Check this value` → „Bitte prüfen“ (Text unter dem Feld mit Info-Symbol, Regeln aus 4.4; keine Farbe). Über den Feldern steht ein Hinweis-Baustein: `Read from your photo. Compare with the label before saving.` → „Aus deinem Foto gelesen. Vergleiche mit dem Etikett, bevor du speicherst.“ Plausibilitäts-Hinweise einzeln darunter, z. B. `Energy does not match the macros ({a} vs. {b} kcal).` → „Energie passt nicht zu den Makros ({a} statt {b} kcal).“
7. „Speichern“ → Lebensmittel mit `source: 'custom'` und Barcode → Detailseite dieses Lebensmittels (Zustand 4 aus 3.0). Der nächste Scan desselben Barcodes findet es lokal (`findByBarcode`).

**Fehlerfälle**: Kamera verweigert → Text und Knopf „Von Hand ausfüllen“. Antwort ohne einen einzigen Nährwert → Meldung `No nutrition table found in the photo.` → „Im Foto wurde keine Nährwerttabelle gefunden.“ mit „Neu aufnehmen“ und „Von Hand ausfüllen“. Alle anderen Fehler nach 6.3.

**Gesendet wird**: ein oder zwei Bilder und ein fester Anweisungstext. Keine Nutzerdaten.

### 6.5 F1 – Freitext- und Spracheingabe → Teller

**Einstieg** (passend zu 3.0): Im Suchzustand des Logger steht im Suchfeld rechts neben dem Scan-Knopf ein zweiter Symbol-Knopf „Beschreiben“ (Symbol Sprechblase mit Text; nur sichtbar, wenn KI aktiv und online). Zusätzlich: Enthält der Suchtext ein Komma oder eine Zahl mit Einheit und findet der Katalog nichts, erscheint über der Online-Suche die Zeile `Add “{q}” as several foods` → „„{q}“ als mehrere Lebensmittel eintragen“.

**Ablauf**
1. Seite „Beschreiben“ im Logger (Unterseite mit „‹“): mehrzeiliges Textfeld, Platzhalter `e.g. 2 eggs, 1 slice of wholegrain bread, coffee with 50 ml milk` → „z. B. 2 Eier, 1 Scheibe Vollkornbrot, Kaffee mit 50 ml Milch“. Mikrofon-Knopf im Feld, wenn Spracheingabe eingeschaltet und verfügbar ist. Hauptknopf „Vorschlag erstellen“.
2. Sprache: Browser `SpeechRecognition`/`webkitSpeechRecognition` (Sprache = App-Sprache, Zwischenergebnisse im Feld); Android Plugin `@capacitor-community/speech-recognition` (Berechtigung `RECORD_AUDIO` wird beim ersten Tippen erfragt). Nicht verfügbar → kein Mikrofon-Knopf. Während der Aufnahme: Knopf zeigt „Stopp“, `aria-pressed`, Text `Listening …` → „Höre zu …“.
3. Anfrage: nur der Text und die App-Sprache. Antwort → `validateParse`.
4. Für jede Position: `matchItem` im eigenen Katalog. Kein Treffer und online → eine Open-Food-Facts-Suche mit dem Namen (`searchOffProducts`, höchstens 5 Positionen nacheinander, um das Suchlimit zu schonen). `resolveAmount` bestimmt Menge und Einheit; fehlt die Menge, gilt die Standardmenge des Lebensmittels.
5. Seite „Vorschlag prüfen“: eine Zeile pro Position.
   - Gefunden: Name des Lebensmittels, Menge (antippen → Detailseite im Modus „Menge ändern“), rechts kcal. Unter dem Namen in `muted` der ursprüngliche Wortlaut („aus: 2 Eier“).
   - Mehrdeutig (mehrere gute Treffer oder `alternatives` nicht leer): Zeile zeigt „Brot – welches?“ und darunter bis zu vier Options-Kacheln (eigene Treffer zuerst, nach `logCount`); nichts ist vorausgewählt.
   - Nicht gefunden: Zeile `Not found: {name}` → „Nicht gefunden: {name}“ mit drei Knöpfen „Suchen“, „Scannen“, „Schnelleintrag“ (öffnen den jeweiligen Zustand mit vorbelegtem Text; das Ergebnis ersetzt die Zeile).
   - Jede Zeile hat einen Papierkorb (44 px).
   - Unten Summe und „Heute danach“ (aus `plateNutrients` und `dayAfter`).
   - Hat die Antwort `hourHint` und weicht er von der Logger-Stunde ab: Hinweis-Zeile `Your text mentions {time}. Log at {time}?` → „Dein Text nennt {time}. Um {time} eintragen?“ mit „Ja“ / „Nein“.
6. Hauptknopf „Auf den Teller ({n})“ – gesperrt, solange eine mehrdeutige Zeile offen ist; nicht gefundene Zeilen werden nicht mitgenommen (Text darüber: „1 Position ohne Lebensmittel wird ausgelassen“). Danach gilt der normale Teller (Zustand 5).

**Fehlerfälle**: leere `items` → `Nothing to log was found in the text.` → „Im Text wurde nichts zum Eintragen gefunden.“ Spracherkennung liefert nichts → Feld bleibt, Text `Nothing understood. Try again or type.` → „Nichts verstanden. Versuch es noch einmal oder tippe.“ Sonst nach 6.3; der eingegebene Text bleibt immer erhalten.

**Gesendet wird**: der Text, die App-Sprache. Der Katalog wird nicht gesendet; der Abgleich passiert auf dem Gerät.

### 6.6 F3 – „Was passt noch?“

**Einstiege**: (a) Tageskarte der Übersicht im Zustand „Übrig“: Textknopf `What fits?` → „Was passt noch?“; (b) im Logger als Filter-Chip „Was passt?“ am Ende der Chip-Reihe. Beide nur, wenn KI aktiv und online und Tagesziele vorhanden sind.

**Ablauf**
1. Sheet „Was passt noch?“: oben die Restwerte von heute (`Left today: 936 kcal · P 21 · F 16 · C 208` → „Heute übrig: 936 kcal · P 21 · F 16 · K 208“; bei Überschreitung neutral „120 kcal über Ziel“). Darunter Schnell-Chips (Wert-Chips, setzen den Text im Feld): `Rest of the day` → „Rest des Tages“, `+30 g protein` → „+30 g Protein“, `+20 g fat, few carbs` → „+20 g Fett, kaum Kohlenhydrate“, `About 400 kcal` → „Etwa 400 kcal“. Darunter Textfeld `Or ask in your own words` → „Oder frag mit eigenen Worten“. Hauptknopf „Vorschläge zeigen“.
2. Die App baut mit `buildCandidates` höchstens 40 Kandidaten aus Katalog, Rezepten und gewohnten Mahlzeiten.
3. Anfrage: Frage, Restwerte (kcal, P, F, K), Kandidatenliste. Antwort → `validateSuggestions` (unbekannte IDs und Mengen ≤ 0 oder > 2.000 g fallen heraus; Vorschläge ohne gültigen Teil auch).
4. `scoreSuggestion` rechnet jeden Vorschlag nach. Anzeige: bis zu drei Karten, je Titel, Bestandteile mit Menge, Summe („412 kcal · 38 P · 9 F · 41 K“), Zeile „danach: 1.682 / 2.618 kcal · P 194/194 · F 60/62 · K 129/296“, ein Satz Begründung der KI (`reason`, höchstens 140 Zeichen, in `muted`). Zahlen stammen immer aus der App, nie aus dem KI-Text.
5. Jede Karte hat den Knopf „Auf den Teller“ → Bestandteile landen mit ihren Mengen auf dem Teller, der Logger öffnet sich im Zustand 5 mit der aktuellen Stunde.
6. Unter den Karten: Textknopf „Andere Vorschläge“ (neue Anfrage mit dem Zusatz, die gezeigten Kombinationen zu meiden).

**Fehlerfälle**: weniger als fünf Kandidaten im Katalog → keine Anfrage, Text `Log a few more foods first – suggestions come from your own catalog.` → „Trag erst noch ein paar Lebensmittel ein – die Vorschläge kommen aus deinem eigenen Katalog.“ Keine gültigen Vorschläge → `No fitting combination found.` → „Keine passende Kombination gefunden.“ mit „Noch einmal“. Sonst nach 6.3.

**Gesendet wird**: die Frage, vier Restwerte, höchstens 40 Lebensmittel mit Name, Nährwerten pro 100 g und üblicher Menge. Keine Daten zu Gewicht, Zielen, Verlauf.

### 6.7 Tests für die KI-Aufgaben

- Unit (Vitest): jede Datei in `src/lib/ai/` mit Beispiel-Antworten (gültig, unvollständig, mit Zusatzfeldern, mit falschen Typen, mit fremden IDs). `secrets`: Backup (`exportBackup()`), `toPortable(...)` und die Sync-Nutzlast enthalten weder den Schlüssel noch `settings.ai`.
- Unit für den Adapter (`platform/ai/openaiCompatible.test.ts`, mit ersetztem `fetch`): Körperform (Modell, Nachrichten, Bildteil, `response_format`), Rückfall auf `json_object`, Statuscode → `AiError`, Fehler im 200-Körper, Code-Zäune um JSON.
- E2E (Playwright, `e2e/ai.spec.ts`): Anfragen an `**/chat/completions` werden mit `page.route` abgefangen und mit festen Antworten bedient. Fälle: F2 vom unbekannten Barcode bis zur Detailseite; F1 mit einer mehrdeutigen und einer nicht gefundenen Position; F3 mit „Auf den Teller“; ungültiger Schlüssel (401); ohne Schlüssel sind die Einstiege unsichtbar; offline sind sie unsichtbar.
- Es gibt keinen Test, der den echten Anbieter aufruft.

---

## 7. Ausführungsplan für Opus

### 7.0 Regeln für alle Aufgaben

- Reihenfolge einhalten. Eine Aufgabe = ein Commit („R07: Titel“). Nicht pushen, keine APK bauen.
- Pfade ohne Präfix liegen unter `frontend/src/`. Kennungen wie `[E-05]` verweisen auf Abschnitt 3, `[D-..]` auf Abschnitt 4. Dort stehen Begründung, Wireframes und Zeilenangaben. **Die Aufgabe ist maßgeblich, wenn sie von Abschnitt 3 abweicht.**
- Jeder neue oder geänderte Text: englischer Schlüssel im Code über `t('…')` bzw. `tn(...)`, deutsche Übersetzung in `i18n/de.ts`. Nicht mehr benutzte Schlüssel aus `de.ts` entfernen (`i18n/i18n.test.ts` prüft Platzhalter).
- Farben nur über Tokens. Kein Hex, kein `color-mix`, kein `rgb(...)` in Komponenten. Kein Rot.
- Maße: jedes antippbare Ziel ≥ 44 × 44 px (sichtbar oder `hit-44`).
- `frontend/src/lib/` wird nur angefasst, wo eine Aufgabe es ausdrücklich nennt. Berechnungen (`weightTrend.ts`, `expenditure.ts`, `coachedProgram.ts`, `checkIn.ts`, `program.ts`, `cleaning.ts`) sind in jeder Aufgabe tabu.
- Tests, die wegen geänderter Texte oder Abläufe rot werden, werden in derselben Aufgabe angepasst – nie gelöscht, außer der geprüfte Ablauf existiert nicht mehr (dann durch den neuen Ablauf ersetzen).
- `e2e/visual.spec.ts`: Baselines nie lokal aktualisieren. Am Ende jeder Aufgabe unter „Umsetzungsnotiz“ vermerken: „Visual-Baselines neu erzeugen“.
- Entscheidungen: Alle Fragen aus Abschnitt 8 sind entschieden (8.1). Es gilt: Palette B „Pflaume“, Kalorien neutral, sand-Fett `#3f62a6`, Tagebuch-Leiste entfällt, Scan öffnet die Detailseite (Einstellung für Vielscanner in R27), Erklär-Karten entfallen, kein Rot, Icon bleibt dunkel, keine App-Namen in UI-Texten (Bezeichner im Code bleiben), CSP wie in 6.2, KI-Vorgabemodell „Genau“, Spracheingabe aus by default mit Hinweis. Stellen mit „(Annahme F-x)“ sind bestätigt.
- Standardprüfung („Prüfen“ in jeder Aufgabe): `cd frontend && npm run check` · `npm run build && npx playwright test smoke a11y` · Screenshots in dark und sand bei 375 × 812 · `e2e/visual.spec.ts`-Baselines werden NICHT lokal aktualisiert, nur vermerkt.

Übersicht:

| Block | Aufgaben | Inhalt |
|---|---|---|
| 1 Designsystem | R01–R04 | Tokens, Rollenfarben, Typografie und Symbole, Icon/Widget |
| 2 Bausteine | R05–R09 | Sheet, Meldungen und Rückgängig, Bausteine, Mengenfeld, Online-Zustand |
| 3 Flows | R10–R25 | Logger, Teller, Detail, Tagebuch, Bearbeiten, Gewicht, Up next, Rezept, Übersicht, Plan, Mehr, Import, Onboarding |
| 4 Abschluss UI | R26–R28 | Trefferflächen-Test, kleine Einstellungen, Dokumentation |
| 5 KI | R30–R38 | Grundlage, F2, F1, F3, Server-Weg, Abschluss |

(R29 ist absichtlich frei.)

Zuordnung der Maßnahmen aus Abschnitt 3 und 4 zu Aufgaben (zur Kontrolle, dass nichts fehlt):

| Maßnahmen | Aufgabe |
|---|---|
| `[D-01]`, `[D-03]` | R01 |
| `[D-02]` | R02 |
| `[D-07]`, `[D-09]` | R03 |
| `[D-10]` | R04 |
| `[E-13]`, `[D-08]` | R05 |
| `[E-10]`, `[E-12]`, `[X-05]` | R06 |
| `[D-04]`, `[D-05]`, `[M-03]` | R07 |
| `[C-01]`, `[D-06]`, `[X-04]` | R08 |
| `[X-02]`, `[X-03]`, `[X-06]` | R09 |
| `[E-01]`, `[E-02]`, `[E-04]` | R10 |
| `[E-03]`, `[E-06]`, `[E-07]`, `[E-08]`, `[E-15]`, `[R-01]` | R11 |
| `[E-05]`, `[T-01]`–`[T-07]`, `[Q-02]` | R12 |
| `[E-09]`, `[E-14]` | R13 (Rest von `[E-14]` in R26) |
| `[E-11]` | R14 |
| `[B-01]`–`[B-04]`, `[Q-01]`, `[Q-03]` | R15 |
| `[J-01]`–`[J-06]`, `[C-06]`, `[W-04]` | R16 |
| `[C-02]`–`[C-05]`, `[C-07]`, `[X-01]` | R17 |
| `[W-01]`–`[W-03]`, `[W-05]` | R18 |
| `[U-01]`–`[U-03]` | R19 |
| `[R-02]`–`[R-06]` | R20 |
| `[O-01]`–`[O-06]` | R21 |
| `[P-01]`–`[P-07]` | R22 |
| `[M-01]`, `[M-02]`, `[M-04]`–`[M-06]`, `[IM-01]` | R23 |
| `[IM-02]`–`[IM-04]` | R24 |
| `[ON-01]`–`[ON-05]` | R25 |

Bewusste Abweichungen der Aufgaben von Abschnitt 3 (die Aufgabe gilt):
- 3.9 nennt langes Drücken als Start der Mehrfachauswahl. Umgesetzt wird nur der Weg über „⋮ → Einträge auswählen“ (R16), weil langes Drücken schon das Ziehen startet.
- 3.11 `[J-03]` nennt langes Drücken auf Wasser für „−250 ml“. Umgesetzt wird „+250 ml“ mit „Rückgängig“ in der Meldung (R16); genaue Korrekturen laufen über „Tageswerte prüfen“ unter „Mehr“.
- 3.3 `[E-06]` nennt die Zahl „gegessen / Ziel“ im Teller-Fuß. Umgesetzt wird sie auf der Detailseite („Heute danach“) und im aufgeklappten Teller (R12), nicht im eingeklappten Fuß.

---

### R01 – Neue Palette und Tokens

- Status: ✅ erledigt (2026-11-11)

- Ziel: Die App zeigt in allen vier Themes Pflaume statt Orange; Flächen bleiben wie bisher.
- Abhängig von: –
- Dateien: `index.css`, `theme.contrast.test.ts`
- Schritte:
  1. `index.css` nach 4.3 „Was sich in `index.css` ändert“ Punkte 1–5 ändern (Werte aus den Token-Tabellen 4.3, Spalten dark/light/navy/sand). Der Light-Block existiert zweimal (Media-Query Zeile 70–91 und `[data-theme="light"]` Zeile 92–111): beide identisch ändern.
  2. `--color-highlight` vorerst als Alias behalten: `--color-highlight: var(--color-accent);` im `@theme`-Block, aus dem Navy-Block löschen. (R02 entfernt den Alias.)
  3. Neues Token `--color-scrim`: `rgb(0 0 0 / 0.55)` im `@theme`-Block; in beiden Light-Blöcken und in sand `rgb(0 0 0 / 0.4)`.
  4. `chip-selected` nach 4.3 Punkt 6 ersetzen (Navy-Sonderfall löschen). `field` nach Punkt 7. `:focus-visible`-Regel nach Punkt 8. Utilities `on-bg` und `btn-text` nach Punkt 9 und 4.4 anlegen: `btn-text { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; min-height: 44px; min-width: 44px; padding: 0 0.75rem; font-weight: 500; color: var(--color-accent); border-radius: var(--radius-control); }`.
  5. Navy-Regeln für `.segmented` und `.segmented-thumb` (Zeile 160–166) behalten.
  6. `theme.contrast.test.ts` nach `[D-03]` anpassen, außer der Prüfung „`highlight` kommt nicht mehr vor“ (kommt in R02).
- Nicht anfassen: Werte von `bg`, `surface`, `surface-2`, `surface-3`, `line`, `text`, `muted` in sand; alle Datenfarben außer `kcal` und sand-`fat`; `--radius-*`, `--motion-*`, Typo-Tokens.
- Akzeptanzkriterien: In keinem Theme ist Orange zu sehen (Tagebuch, Übersicht, Plan, Mehr, Logger). Hauptknopf sand: Füllung `#55306b`, Schrift weiß. Kalorienbalken hat die Textfarbe. `getComputedStyle(document.documentElement).getPropertyValue('--color-accent')` liefert je Theme den Wert aus 4.3. Der gewählte Zieltyp im Ziel-Sheet hat eine getönte Fläche mit Rand und unterscheidet sich vom Knopf „Speichern“.
- Tests: `theme.contrast.test.ts` (neue Paare `accent` auf `bg`/`surface`/`surface-2` ≥ 4,5; `text` und `accent` auf `select` ≥ 4,5; `border` auf `bg`/`surface`/`surface-2` ≥ 3; `kcal` = `text`; Ausnahme `navy:accent-on-surface` entfernt; sand-`fat` = `#3f62a6`).
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - `toast-in` (4.3 Punkt 9) bleibt noch nach oben gerichtet; die Umkehr kommt mit der Verlegung der Meldungen nach unten in R06 (sonst fährt die Meldung oben aus der falschen Richtung ein).
  - Zusätzlicher Test: der Media-Query-Light-Block muss dem `[data-theme="light"]`-Block gleichen (beide Blöcke werden doppelt gepflegt).
  - `--color-scrim` steht im CSS, Tailwind gibt es aber erst aus, wenn `bg-scrim` benutzt wird (R05).
  - Gold (`carbs`) steckt noch im Ziel-Lineal und im Tempo-Regler des Ziel-Sheets und als Statusfarbe an mehreren Stellen; das ordnet R02 zu.
  - Visual-Baselines neu erzeugen.

### R02 – Farben nach Rolle, Alias `highlight` entfernen

- Status: ✅ erledigt (2026-11-11)

- Ziel: Aktion, Auswahl, aktiver Ort und Messwert sind an der Farbe unterscheidbar; keine Datenfarbe wird zweckentfremdet.
- Abhängig von: R01
- Dateien: alle `.tsx` unter `components/` und `views/`, `index.css`, `theme.contrast.test.ts`
- Schritte:
  1. Ersetzungstabelle `[D-02]` in 4.3 Zeile für Zeile anwenden (Suche über das ganze `src/`).
  2. `--color-highlight` aus `index.css` löschen; im Test die Prüfung ergänzen, dass `index.css` die Zeichenfolge `highlight` nicht enthält.
  3. Check-in-Streifen (`views/Strategy.tsx:26`): gefüllte Segmente `bg-text`, leere `bg-track`.
  4. Tages-Pille (`views/foodlog/DayPill.tsx`): gewählter Tag = Kreis mit `bg-select` und `shadow-[inset_0_0_0_1.5px_var(--color-accent)]`; „heute“ = Wochentagskürzel `text-accent`. Fortschrittsstrich unter dem Tag `bg-text`.
  5. Dock (`components/TabBar.tsx`): aktiver Tab `text-accent`; „+“ bleibt `bg-accent text-on-accent`.
  6. Alle `style={{ … 'var(--color-…)' }}` mit `kcal`, `accent`, `highlight` prüfen (14 Stellen): `highlight` → `accent`; Sparklines/Balken für Dinge, die weder Makro noch Trend noch Verbrauch sind (Schritte, Wiegungen, Zielfortschritt, Wasser) → `var(--color-muted)` bzw. Klasse `bg-text/60`.
  7. `views/foodlog/EntryCard.tsx:13-26`: Inline-`color-mix` ersetzen. Der Kreis bekommt `bg-surface-2`, der Buchstabe die Farbe des dominanten Makros über Klassen `text-protein` / `text-carbs` / `text-fat`.
  8. `views/strategy/GoalSheet.tsx:209`: „Vorsicht“-Marke als `rounded-control bg-surface-2 px-3 py-1.5 text-label text-text` mit Info-Symbol (16 px) davor.
  9. `views/More.tsx:184`: Statuspunkt nach `[D-02]` (gefüllt `bg-text` = in Ordnung; `border-2 border-text` ohne Füllung = Problem).
- Nicht anfassen: Bedeutung der Datenfarben in Diagrammen (`components/charts.tsx`, `components/BarCharts.tsx`): Protein, Kohlenhydrate, Fett, Trend, Verbrauch behalten ihre Tokens.
- Akzeptanzkriterien: Suche nach `highlight` in `src/` liefert 0 Treffer. Suche nach `color-mix` in `.tsx` liefert 0 Treffer. Auf dem Plan-Bildschirm hat nur der Hauptknopf und das „+“ eine Akzent-Füllung. Wasserbalken und Schritte-Balken sind neutral grau.
- Tests: `theme.contrast.test.ts` (Zeichenfolge `highlight` fehlt). `e2e/smoke.spec.ts` anpassen, falls Selektoren auf Klassen wie `outline-highlight` zielen.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - `index.css` enthält `-webkit-tap-highlight-color` (Browser-Eigenschaft, keine Farbrolle). Der Test prüft deshalb „kein `highlight` außer dieser Eigenschaft“.
  - `IconInfo` schon hier angelegt (für den „Vorsicht“-Hinweis in Schritt 8); R03 legt die übrigen Symbole an.
  - Über Schritt 6 hinaus neutral (`muted`) gesetzt, weil dort Datenfarben für Fremdes standen: Körperfett-Sparkline und -Verlauf (Fett-Blau), Waage-Verlauf und Wiegungen in den Detailseiten (Gold), Schritte-Detail (Rosa). Ziel-Linie im Gewichtsdiagramm, Ziel-Lineal und Tempo-Regler → `accent`/`select`.
  - Budget-Kachel im Ziel-Sheet (`bg-carbs/15`) → `bg-surface-2` statt `bg-select`, weil sie keine Auswahl ist (Regel 4.4 „Hervorgehobene Bereiche“).
  - Auswahlzustände außerhalb der Tabelle ebenfalls auf die Rolle „Auswahl“ gebracht: gewählter Eintrag und sein Haken im Tagebuch, Umschalter „Verbleibend“, gewählte Einheit auf der Detailseite, gewählter Sync-Weg.
  - `color-mix` in `.tsx` ersetzt: „Richtung Ziel“-Balken über `fillOpacity` bzw. `swatch(color, 0.45)`, Waage-Linie im Gewichtsdiagramm `muted`.
  - Nicht geändert (Datenbedeutung in Diagrammen): Farben der Nährstoffgruppen (`views/Nutrients.tsx` `GROUP_COLOR`).
  - Visual-Baselines neu erzeugen.

### R03 – Typografie-Skala, Ecken, Symbole

- Status: ✅ erledigt (2026-11-11)

- Ziel: Schriftgrößen, Radien und Symbole folgen überall derselben Skala; keine Textzeichen als Symbole.
- Abhängig von: R02
- Dateien: `index.css`, `components/icons.tsx`, alle `.tsx` unter `components/` und `views/`
- Schritte:
  1. `index.css` `@theme`: `--text-value: 1.375rem; --text-value--line-height: 1.15; --text-value--font-weight: 600; --text-hero: 2rem; --text-hero--line-height: 1; --text-hero--font-weight: 700;`.
  2. Größen nach der Ersetzungsregel in 4.4 „Typografie“ ersetzen: `text-xs` → `text-label`; `text-sm` → `text-body`, bei Nebentext (steht zusammen mit `text-muted`) → `text-label`; `text-base` → `text-body`; `text-lg` → bei `h2`/`h3`/Kartenüberschrift `text-section`, sonst `text-body font-semibold`; `text-xl`, `text-2xl` → `text-value`; `text-4xl` → `text-hero`. `text-display`, `text-title`, `text-section`, `text-body`, `text-label`, `text-micro` bleiben.
  3. Radien: `rounded-lg`, `rounded-md`, `rounded-xl`, `rounded-2xl` → `rounded-control`. `!rounded-full` an `btn`/`btn-primary` entfernen (Fundstellen in 4.4 „Buttons“; per Suche alle).
  4. Symbole: in `components/icons.tsx` neue Symbole im Stil der vorhandenen (24er-Raster, `strokeWidth` 1.8, `fill="none"`, `aria-hidden`): `IconChevronDown`, `IconChevronUp`, `IconSwap`, `IconReset`, `IconStar`, `IconInfo`, `IconMoreH` (drei Punkte waagrecht), `IconMic`, `IconCamera`, `IconDescribe` (Sprechblase mit zwei Linien), `IconFootprints`, `IconDrop`. Textzeichen „▾“, „▴“ (`drawer/Plate.tsx:154`), „⇄“ (`components/WeekList.tsx`), „↺“ (`drawer/QuickAdd.tsx:56`), „★“ (`drawer/CatalogSearch.tsx:254`), „⚠️“ (`drawer/CatalogSearch.tsx:331`, `339`, `views/Onboarding.tsx:144`) durch die Symbole ersetzen („⚠️“ → `IconInfo`).
  5. Symbolgrößen auf 16 / 20 / 24 setzen: 10, 11, 14, 15 → 16; 18, 22 → 20; 26 bleibt nur in `TabBar.tsx:61`.
  6. `IconFlame` in `views/foodlog/EntryCard.tsx:32` und `drawer/RecipeBuilder.tsx:199` entfernen; stattdessen ` {eu()}` hinter der Zahl.
- Nicht anfassen: `font-size: 16px` für Eingaben (`index.css:228-232`, verhindert Zoom auf iOS); SVG-Pfade vorhandener Symbole.
- Akzeptanzkriterien: Suche nach `text-xs|text-sm|text-base|text-lg|text-xl|text-2xl|text-4xl` in `.tsx` liefert 0 Treffer. Suche nach `rounded-lg|rounded-md|rounded-xl|!rounded-full` liefert 0 Treffer. Im Tagebuch steht am Eintrag „350 kcal“ (kein Flammen-Symbol). Kein Text läuft bei 375 px über oder bricht in Knöpfen um.
- Tests: `e2e/smoke.spec.ts`: Stellen anpassen, die „▾/▴/⇄“ im Text erwarten.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - Ersetzung per Skript (439 Stellen). Abweichend von der reinen Tabelle, nach 4.4 „Typografie pro Seitentyp“: `text-xl`/`text-2xl` an Überschriften (`h2`–`h4`) → `text-section`, an `h1` (Onboarding, Fehlerseite) → `text-title`; `text-lg` an Kartenüberschriften ohne `h`-Element (Plan-Karten, Detail-Kacheln, Eintrag-Sheet, Sheet-Titel) → `text-section`; `text-lg` an Eingabefeldern, grauen Einheiten und dem Intro-Absatz → nur `text-body` (ohne `font-semibold`). `text-3xl` (zwei Eingabefelder in `DataManager.tsx`) → `text-value`.
  - `!rounded-full` auch an zwei Auswahlfeldern (`HabitDetail.tsx`) und einem Feld in `FoodCustomize.tsx` entfernt (Akzeptanzkriterium: 0 Treffer).
  - `Segmented` Größe `sm` nutzt `text-label`, sonst `text-body`: mit `text-body` brach in der Tageskarte „Gegessen · Heute“ um.
  - Symbolgrößen: Vorgabe in `icons.tsx` 22 → 20; Dock-Symbole 22 → 24 (Icon-Regel „Dock 24 px“) statt 20; übrige 26er (Zurück in Detailseiten und „Mehr“, Plus in „Waagengewicht“) → 24.
  - Zusätzlich ersetzt: „★“ in `FoodManager.tsx` und „⚠️“ in `Settings.tsx` (zwei Stellen). „✓“ in `Settings.tsx` (Sync-Test) bleibt, weil die Regel es nicht nennt.
  - Text `↺ from macros ({n})` → `from macros ({n})` mit `IconReset` davor (de: „aus Makros ({n})“).
  - Mit „kcal“ statt Flamme wird die Unterzeile eines Eintrags im Tagebuch bei 375 px abgeschnitten („• 80…“). Kein Überlauf, aber die Menge ist nicht mehr ganz sichtbar; die Eintragszeile wird in R16 neu aufgebaut.
  - Visual-Baselines neu erzeugen.

### R04 – App-Icon, Splash, Benachrichtigungsfarbe, Widget

- Status: ✅ erledigt (2026-11-11)

- Ziel: Icon, Startbild und Widget zeigen kein Orange mehr.
- Abhängig von: R01
- Dateien: nach Tabelle 4.5 (`frontend/public/icon.svg`, `frontend/capacitor.config.ts`, `frontend/android/app/src/main/res/drawable/widget_progress.xml`, `…/drawable/ic_launcher_background.xml`, `…/values/ic_launcher_background.xml`, erzeugte PNGs)
- Schritte:
  1. Handänderungen aus Tabelle 4.5 (Zeilen 1–5).
  2. `cd frontend && node scripts/make-app-icons.mjs`, dann den Befehl aus Zeile 2 dieses Skripts, dann `npx pwa-assets-generator`.
  3. `npx cap sync android` (aktualisiert `android/app/src/main/assets/`), **kein** Gradle-Build.
- Nicht anfassen: `widget_bg.xml`, `layout/widget_kcal.xml`, `KcalWidget.kt`; keine APK.
- Akzeptanzkriterien: Suche nach `f0764a` (ohne Rücksicht auf Groß-/Kleinschreibung) in `frontend/` außerhalb von `node_modules`, `dist` und `android/app/build` liefert 0 Treffer. `public/icon.svg` zeigt die Kurve in `#d6a8e4`.
- Tests: keine neuen.
- Prüfen: Standardprüfung (7.0); zusätzlich `public/pwa-512x512.png` ansehen.
- Umsetzungsnotiz:
  - `npx @capacitor/assets generate` formatiert `AndroidManifest.xml` um (nur Zeilenumbruch im `<manifest>`-Tag); die Änderung wurde verworfen.
  - Vor `npx cap sync android` lief `OPENMACRO_NATIVE=1 vite build` (der Native-Build), damit die Kopie unter `android/app/src/main/assets/public` der Android-Fassung entspricht und das neue `icon.svg` enthält; danach wieder `npm run build` für die Web-Tests. `npm run build:native` selbst scheitert unter Windows-cmd an der Umgebungsvariable (`OPENMACRO_NATIVE=1 …` ist Shell-Syntax) – unverändert gelassen, kein Teil dieser Aufgabe.
  - `android/app/src/main/assets/` ist in `android/.gitignore`; die synchronisierten Dateien sind deshalb nicht im Commit.
  - Widget, Launcher-Icon und Benachrichtigungsfarbe sind erst mit einer APK prüfbar.

### R05 – Sheet: Fokus, reduzierte Bewegung, sicherer Endzustand

- Status: ✅ erledigt (2026-11-11)

- Ziel: Sheets sind mit Tastatur und Screenreader bedienbar und bleiben nie halb offen stehen.
- Abhängig von: R01
- Dateien: `components/Sheet.tsx`, `components/DetailStack.tsx`, `components/motion.ts`, `components/Intro.tsx`, neu `components/useFocusTrap.ts`
- Schritte:
  1. `useFocusTrap(ref, active)`: merkt `document.activeElement` beim Aktivieren; setzt den Fokus auf das erste Element mit `[data-autofocus]`, sonst auf den Container (`tabIndex={-1}`); hält Tab/Shift+Tab im Container; gibt beim Deaktivieren den Fokus an das gemerkte Element zurück, wenn es noch im Dokument ist.
  2. In `Sheet.tsx` auf dem Panel (`ref={panel}`) anwenden, aktiv solange `open`. Panel bekommt `tabIndex={-1}` und `outline-none`.
  3. `Sheet.tsx`: bei `prefersReducedMotion()` (aus `components/motion.ts`) Öffnen mit `spring.set(0)` und Schließen direkt `onClose()`/`setMounted(false)` ohne Fahrt.
  4. Sicherung: In `SpringValue.to(...)` (`components/motion.ts`) einen `setTimeout` von 700 ms starten, der – falls `onRest` bis dahin nicht lief – den Zielwert setzt, `render` aufruft und `onRest` einmal auslöst. Beim regulären Ende und bei `stop()` den Timer löschen.
  5. Abdunklung: Klasse `bg-black/55` in `Sheet.tsx:220` durch `bg-scrim` ersetzen (Tailwind erzeugt sie aus dem Token `--color-scrim` aus R01).
  6. Kopf: Titel `text-section`; der rechte Platz bleibt.
  7. `Intro.tsx`: `useFocusTrap` anwenden (wird in R25 entfernt; bis dahin korrekt).
- Nicht anfassen: Gesten- und Federlogik (`lib/physics.ts`, `lib/gestures.ts`).
- Akzeptanzkriterien: Nach dem Öffnen eines Sheets liegt `document.activeElement` im Dialog; Tab verlässt ihn nicht; nach dem Schließen liegt der Fokus wieder auf dem Auslöser. Mit `prefers-reduced-motion: reduce` erscheint das Sheet ohne Fahrt. Mit pausiertem `requestAnimationFrame` ist ein Sheet nach 1 s vollständig offen bzw. geschlossen.
- Tests: `e2e/a11y.spec.ts`: neuer Fall „sheet focus: enters, stays, returns“. `e2e/smoke.spec.ts` im Block „motion“: neuer Fall, der `window.requestAnimationFrame = () => 0` per `addInitScript` setzt, ein Sheet öffnet und schließt und danach prüft, dass kein `[role=dialog]` mehr existiert und kein Element ein `transform` trägt.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - `useFocusTrap` führt einen Stapel offener Fallen; nur die oberste behandelt Tab (Bestätigungs-Sheet über einem Sheet).
  - Der rAF-Test prüft „kein Element mit `translate3d`“ statt „kein `transform`“: Fortschrittsstriche (z. B. Tages-Pille) tragen absichtlich `scaleX(...)` als Inline-Transform. Gegenprobe: mit abgeschalteter Zeitsicherung schlägt der Test fehl.
  - `SpringValue.to` beendet jede Fahrt spätestens nach 700 ms (Plan 4.4 nennt 600 ms, die Aufgabe 700 ms; die Aufgabe gilt). Eine sehr lange Federfahrt würde dort hart enden.
  - `DetailStack.tsx` brauchte keine Änderung: es nutzt `SpringValue` und hat die Sicherung damit automatisch.
  - Kopf: Titel war seit R03 schon `text-section`.
  - Visual-Baselines neu erzeugen.

### R06 – Meldungen unten, Rückgängig für jede schreibende Aktion

- Status: ✅ erledigt (2026-11-11)

- Ziel: Jede Bestätigung erscheint über dem Dock und bietet „Rückgängig“.
- Abhängig von: R05
- Dateien: `App.tsx` (Komponente `Toast`), `index.css` (`toast-in`), `components/FoodDrawer.tsx`, `components/Sheets.tsx`, `views/strategy/CheckInSheet.tsx`, `views/strategy/GoalSheet.tsx`, `store/undo.ts`
- Schritte:
  1. `Toast` in `App.tsx:99-118`: Position `fixed inset-x-0 bottom-dock z-50 px-4 pb-2`; Körper `rounded-control bg-text text-bg px-4 py-2.5 text-body font-medium flex items-center gap-3 max-w-xl mx-auto`; Aktion als Knopf rechts: `min-h-11 px-2 underline underline-offset-4 font-semibold` in derselben Schriftfarbe. `toast-in`: `translateY(12px)` statt `-12px`.
  2. Ist ein Sheet offen (`sheet != null`, `drawerHour != null` oder `editEntryId != null`), steht die Meldung stattdessen `bottom: calc(env(safe-area-inset-bottom) + 6rem)`, damit sie nicht auf dem Fuß des Sheets liegt.
  3. Dauer wie bisher (2600 / 5000 ms). Der Timer pausiert, solange der Aktionsknopf den Fokus hat.
  4. Über `undoable(...)` führen: `logPlate` (`FoodDrawer.tsx:121-127`), Schnelleintrag (`FoodDrawer.tsx:308-314`), „Auf morgen kopieren“ (`Sheets.tsx:444-453`), `WeightSheet.save` (`Sheets.tsx:142-154`), `checkIn` und `declineCheckIn` (`CheckInSheet.tsx:119-134`), `GoalSheet.save` (`GoalSheet.tsx:120-126`).
  5. Texte: `Logged {items} at {time}` → Schlüssel `{items} at {time}` → „{items} um {time}“; `Copied to the next day` bleibt; `Saved` beim Gewicht → `Weight {kg} {wu} saved` → „Gewicht {kg} {wu} gespeichert“.
  6. Die Meldung „Teller behalten“ (`FoodDrawer.tsx:86-88`) bleibt bis R12.
- Nicht anfassen: `checkpoint()` im Store.
- Akzeptanzkriterien: Nach dem Eintragen steht unten über dem Dock „1 Eintrag um 11:00“ mit „Rückgängig“; ein Tap entfernt den Eintrag wieder und die Tagessumme stimmt. Nach „Änderungen übernehmen“ im Check-in stellt „Rückgängig“ die alten Ziele und das alte Check-in-Datum wieder her. Die Meldung überdeckt weder Dock noch den Kopf.
- Tests: `e2e/smoke.spec.ts`: Fall „deleting an entry can be undone from the toast“ um „logging can be undone“ und „check-in can be undone“ erweitern.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - Die beiden neuen Fälle stehen als eigene Tests neben „deleting an entry …“ („logging can be undone from the toast at the bottom“ prüft zusätzlich, dass die Meldung über dem Dock endet; „check-in can be undone from the toast“).
  - Schnelleintrag: Schlüssel `Logged {n} {unit} at {time}` → `{n} {unit} at {time}` („{n} {unit} um {time}“), analog zu Schritt 5.
  - „Mahlzeit eintragen“ (`logMeal`) markiert die Mahlzeit innerhalb derselben Rückgängig-Aktion als benutzt, damit „Rückgängig“ auch diese Markierung zurücknimmt.
  - Gewicht-Sheet ohne Gewicht (nur Schritte/Körperfett) meldet weiter „Gespeichert“, ebenfalls mit „Rückgängig“.
  - Rückgängig nach dem Eintragen legt den Teller nicht wieder zurück (Teller ist UI-Zustand); das regelt R12.
  - Visual-Baselines neu erzeugen.

### R07 – Gemeinsame Bausteine

- Status: ✅ erledigt (2026-11-11)

- Ziel: Schalter, Chips, Options-Kacheln, Symbol-Knöpfe, Zeilen und Hinweise sehen überall gleich aus und sind groß genug.
- Abhängig von: R03
- Dateien: neu `components/ui/Switch.tsx`, `components/ui/Chip.tsx`, `components/ui/OptionTile.tsx`, `components/ui/IconButton.tsx`, `components/ui/ListRow.tsx`, `components/ui/Notice.tsx`, `components/ui/EmptyState.tsx`, `components/ui/Menu.tsx`; geändert `components/Segmented.tsx`, `components/Sheets.tsx`, `views/More.tsx`, `views/Settings.tsx`, `components/drawer/FoodEditor.tsx`
- Schritte:
  1. `Switch({ checked, onChange, label })`: `<button role="switch" aria-checked aria-label>`; Bahn 44 × 26 px `rounded-full`, aus `bg-surface-3`, an `bg-accent`; Knopf 22 px `bg-surface` (an: `bg-on-accent`); Klasse `hit-44`.
  2. `Chip({ selected, onClick, children, kind })` mit `kind: 'filter' | 'value'`: `rounded-full h-9 px-3.5 text-body hit-44 shrink-0`; nicht gewählt `bg-surface-2`; gewählt `chip-selected`; `aria-pressed`.
  3. `OptionTile({ selected, onClick, title, hint })`: `rounded-control min-h-14 px-3 py-2 text-left`; nicht gewählt `bg-surface-2`; gewählt `chip-selected` plus `IconCheck` 16 px rechts oben; `role="radio"`, `aria-checked`.
  4. `IconButton({ label, onClick, children, on })` mit `on: 'surface' | 'bg'`: `grid h-11 w-11 place-items-center rounded-full pressable`; `surface` → `bg-surface-2`, `bg` → `on-bg`; `aria-label={label}`.
  5. `ListRow` aus `components/Sheets.tsx:46-55` und dem dreifach kopierten Zeilen-Markup in `views/More.tsx:108-148` zusammenführen: Props `Icon?`, `title`, `subtitle?`, `value?`, `onClick`, `chevron = true`; `min-h-14 px-4 py-3`.
  6. `Notice({ children })`: `rounded-control bg-surface-2 p-3 text-body flex gap-2` mit `IconInfo` 20 px.
  7. `EmptyState({ title, text, action })` nach 4.4 „Leere Zustände“.
  8. `Menu({ label, items })`: `IconButton` mit `IconMoreH`, öffnet ein `Sheet size="auto"` mit `ListRow`-Einträgen (`{ Icon, label, onClick }`).
  9. `Segmented.tsx`: Höhe `sm` und `md` je 36 px sichtbar, Wurzel `hit-44`.
  10. Alle `type="checkbox"` mit `role="switch"` oder Schalter-Bedeutung durch `Switch` ersetzen: `views/More.tsx:271-279`, `views/Settings.tsx:461`, `534`, `components/drawer/FoodEditor.tsx:134`.
  11. `views/More.tsx` und `components/Sheets.tsx` auf `ListRow` umstellen.
- Nicht anfassen: Verhalten der Einstellungen; Reihenfolge der Seite „Mehr“ (kommt in R23).
- Akzeptanzkriterien: Der Wasser-Schalter in „Mehr“ misst ≥ 44 × 44 px Trefferfläche und meldet `role="switch"`. „Gegessen | Übrig“ in der Übersicht misst ≥ 44 px Trefferhöhe. Die Seite „Mehr“ sieht bis auf den Schalter unverändert aus.
- Tests: `e2e/a11y.spec.ts` läuft grün (axe); `e2e/smoke.spec.ts`: Selektoren für den Wasser-Schalter (`getByRole('switch')`) prüfen.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - `Switch` aus: Bahn `surface-3` zusätzlich mit 1-px-Kante `border` (in sand hob sich die Bahn sonst nur mit ~1,3 : 1 von der Karte ab; Regel „Kante ≥ 3 : 1“ aus 4.3). Gesperrt: `opacity-40`.
  - `Segmented`: `hit-44` an der Wurzel (wie verlangt) und zusätzlich an jedem Segment, damit ein Tap knapp neben dem sichtbaren Segment auch dieses Segment trifft und nicht nur die Leiste.
  - `ListRow` hat nach Schritt 5 `py-3` statt bisher `py-4`: Zeilen in „Mehr“ sind dadurch 8 px niedriger (64 statt 72 px); sonst unverändert. In den Sheets „Tag bearbeiten“ und Stunden-Menü stehen die Symbole jetzt im 40-px-Kreis (gleiches Zeilenmuster wie „Mehr“); die Trennlinien kommen vom Container (`divide-y`).
  - Das Schnellzugriff-Sheet nutzt bis R10 ebenfalls `ListRow`; `RoundAction` bleibt bis zu seiner Löschung in R10.
  - `IconButton` nimmt zusätzlich `aria-haspopup`, `aria-expanded`, `aria-pressed` (für `Menu` und die „+/✓“-Zeilen in R11).
  - `Health Connect → Ernährung schreiben`: Text links, Schalter rechts (vorher Kontrollkästchen links in einem `label`).
  - Playwright `check()` funktioniert unverändert mit dem `role="switch"`-Knopf.
  - Visual-Baselines neu erzeugen.

### R08 – Ein Mengenfeld, `NumInput` überall

- Status: ✅ erledigt (2026-11-11)

- Ziel: Mengen und Zahlen gibt man überall auf dieselbe Weise ein.
- Abhängig von: R07
- Dateien: neu `components/AmountField.tsx`; geändert `components/drawer/Plate.tsx`, `components/drawer/FoodDetail.tsx`, `components/Sheets.tsx`, `views/Onboarding.tsx`, `views/strategy/GoalSheet.tsx`, `views/strategy/ProgramSheet.tsx`, `components/drawer/FoodEditor.tsx`, `views/More.tsx`, `views/Settings.tsx`
- Schritte:
  1. `AmountField({ food, amount, portion, onChange, label, steppers = true })`: Aufbau `[−] [ NumInput · Einheit ] [+]` nach 4.4 „Eingabefelder mit Einheit“. Einheit: bei mehr als einer Einheit ein Knopf im Feld (Text der Einheit + `IconChevronDown`), der ein `Sheet size="auto"` „Einheit“ mit `OptionTile`-Liste öffnet (Text wie heute in `FoodDetail.tsx:416-417`: Name plus Gramm). Einheitenwechsel behält das Gewicht (Logik aus `Plate.tsx:55-61` übernehmen). −/+ mit Halte-Wiederholung (`StepButton` aus `FoodDetail.tsx:67-110` hierher verschieben). Schrittweite: g/ml 10, sonst 0,5.
  2. `AmountInput` in `Plate.tsx:17-74` löschen; `Plate`, `RecipeBuilder` und `EntrySheet` nutzen `AmountField` (in engen Zeilen `steppers={false}`).
  3. `FoodDetail.tsx:310-337` durch `AmountField` ersetzen; die Einheiten-Reihe `FoodDetail.tsx:398-421` entfällt (Einheit ist jetzt im Feld). „Eingabe in“ und Schnellwerte bleiben bis R13.
  4. Alle Roh-Zahlenfelder aus `[X-04]` (3.15) auf `NumInput` umstellen; `label` = sichtbare Beschriftung, `unit` setzen.
- Nicht anfassen: `lib/numpad.ts`, `components/NumpadPad.tsx`, `lib/amountByNutrient.ts`.
- Akzeptanzkriterien: Suche nach `inputMode="decimal"` und `inputMode="numeric"` in `.tsx` liefert nur noch Treffer in `components/Numpad.tsx` und im Barcode-Feld (`components/BarcodeScanner.tsx`, `components/drawer/FoodEditor.tsx` Barcode). Auf einem Touch-Gerät öffnet das Gewichtsfeld den App-Ziffernblock. Im Eintrag-Sheet gibt es −/+ und dieselbe Einheiten-Auswahl wie auf der Detailseite.
- Tests: `e2e/smoke.spec.ts`: „food detail page: units, impact, add to plate and log“ (Einheit jetzt über das Feld), „own units …“, „weight sheet …“ anpassen.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - `AmountField` nimmt zusätzlich `name` (Name des Zahlenfelds; Detailseite bleibt „Amount“), `ops` (× / ÷ bei System-Tastatur) und `enterBy` (Detailseite „Eingabe in“ kcal/P/F/K: das Feld zeigt dann diesen Wert, −/+ schrittweise 10 kcal bzw. 1 g). Im `enterBy`-Modus ist die Einheit nur Text, kein Knopf: die Einheit wählt man in „Eingabe in → Menge“. Bisher ließ sich die Einheit auch im Nährstoff-Modus wechseln.
  - Einheiten-Knopf: Name = sichtbare Einheit + „Einheit {name}“ (axe `label-content-name-mismatch` verlangte, dass der sichtbare Text im Namen steht). Tests suchen ihn mit `/Unit Toast$/`.
  - Ohne −/+ (Teller, Rezept-Editor) ist das Feld kompakt: 44 px hoch, Zahl `text-body`. Im Eintrag-Sheet steht die Menge jetzt in einer eigenen Zeile über „Uhrzeit“ (mit −/+ passt sie nicht in die halbe Breite).
  - Über die `[X-04]`-Liste hinaus auf `NumInput` umgestellt, damit das Akzeptanzkriterium gilt: `FoodCustomize.tsx` (3), `QuickAdd.tsx`, `DataManager.tsx` (3). `NumInput` hat statt `inputMode` jetzt `integer` (ganze Zahlen → `numeric`).
  - Felder, die beim Verlassen speichern (Wasserziel, Algorithmus-Parameter, manuelle Ziele), nutzen den neuen `DraftNumInput` (eigener Entwurf, übernimmt neue Werte von außen); `biome.json` kennt ihn als Eingabe-Baustein. Rückmeldung „Gespeichert“ am Feld bleibt R23 (`[M-06]`).
  - Felder ohne `aria-label` (Alter, Größe, Gewicht im Onboarding; Körperfett, Schritte; Datenpflege) bekommen `label` für den Kopf des App-Ziffernblocks.
  - Ob das Gewichtsfeld auf einem Touch-Gerät den App-Ziffernblock öffnet, ist im Browser-Pane nicht prüfbar (kein `pointer: coarse`); im Code ist es jetzt ein `NumInput` wie alle anderen.
  - Visual-Baselines neu erzeugen.

### R09 – Online-Zustand, Fehlertexte, Zahlenformat

- Status: ✅ erledigt (2026-11-11)

- Ziel: Ohne Netz sagt die App das klar, statt eine Fehlermeldung zu zeigen.
- Abhängig von: R07
- Dateien: neu `store/online.ts`; geändert `components/drawer/CatalogSearch.tsx`, `components/FoodDrawer.tsx`, `components/BarcodeScanner.tsx`, `views/Onboarding.tsx`
- Schritte:
  1. `store/online.ts`: `useOnline()` über `useSyncExternalStore` auf `window`-Ereignisse `online`/`offline`, Startwert `navigator.onLine`.
  2. `CatalogSearch.tsx:340-343`: offline ist der Knopf gesperrt und heißt `Offline – your catalog only` → „Offline – nur dein Katalog“.
  3. Fehleranzeige `CatalogSearch.tsx:331`, `339`: `Notice` mit `The online search did not answer. Try again.` → „Die Online-Suche hat nicht geantwortet. Versuch es noch einmal.“ und Knopf „Noch einmal“. Rohe Meldung nicht anzeigen.
  4. Online-Suche und „Mehr laden“ zeigen während des Ladens drei Platzhalter-Zeilen (`h-12 rounded-control bg-surface-2 animate-pulse`, `aria-hidden`) plus `role="status"` mit „Suche läuft …“.
  5. `FoodDrawer.tsx:196`: `roundE(...)` → `fmtE(...)` an beiden Stellen (`[X-06]`).
  6. `Onboarding.tsx:144`: Fehler als `Notice`; Text `That file could not be read. Check that it is an export from this app or a supported spreadsheet.` → „Die Datei konnte nicht gelesen werden. Prüfe, ob es ein Export dieser App oder eine unterstützte Tabelle ist.“ mit einklappbarem „Details“ (rohe Meldung).
- Nicht anfassen: `lib/openFoodFacts.ts`.
- Akzeptanzkriterien: Mit `context.setOffline(true)` zeigt die Suche nach „reis“ den gesperrten Knopf „Offline – nur dein Katalog“ und keine Fehlermeldung. Kein „⚠️“ mehr im Code.
- Tests: `e2e/smoke.spec.ts`: neuer Fall „offline: search stays local, no error“.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - Offline sind auch „Mehr laden“ und die Enter-Taste im Suchfeld gesperrt (Enter startet sonst die Online-Suche). Der Test schaltet danach wieder online und prüft, dass der Knopf „„reis“ online suchen“ zurückkommt.
  - Ist man offline, zeigt die Suche nach einem früheren Fehler statt der Fehlermeldung den gesperrten Offline-Knopf (offline ist kein Fehler).
  - Während des Ladens ersetzen die drei Platzhalter-Zeilen den Knopf; „Suche läuft …“ steht nur für Screenreader (`role="status"`, sichtbar wären es zwei Ladeanzeigen).
  - Onboarding: die einklappbare Fehlermeldung heißt „Details“ (`<details>`, Zusammenfassung ≥ 44 px hoch). Der Text gilt für alle drei Einstiege (Import, Backup, Dev-Seed), weil alle drei eine Datei lesen.
  - Das letzte „⚠️“ stand im Sync-Test (`Settings.tsx`, R03 hatte es übersehen) → `IconInfo`.
  - Nicht geändert: die Fehlermeldung beim Barcode-Nachschlagen („Lookup failed …“, `FoodDrawer.tsx`) – Scan-Ergebnis gehört zu R15 und ist dort „Nicht anfassen“ erst ab R11.
  - Schlüssel `Searching Open Food Facts…` entfernt (nicht mehr benutzt).
  - Visual-Baselines neu erzeugen.

### R10 – „+“ öffnet den Logger direkt; Schnellzugriff und Tagebuch-Leiste entfallen

- Status: ✅ erledigt (2026-11-11)

- Ziel: Ein Tap auf „+“ und ich kann Essen suchen.
- Abhängig von: R06
- Dateien: `components/TabBar.tsx`, `components/Sheets.tsx`, `App.tsx`, `main.tsx`, `store/useUI.ts`, `views/FoodLog.tsx`, `i18n/de.ts`, `lib/shortcuts.ts` (nur lesen)
- Schritte:
  1. `store/useUI.ts`: neue Aktion `logFood(tab?: DrawerTab, hour?: number)`: wenn `view !== 'foodlog'`, `selectedDate = todayISO()`; `view = 'foodlog'`; danach `openDrawer(hour ?? defaultLogHour(), tab)`.
  2. `TabBar.tsx:57`: `onClick={() => logFood()}`; `aria-label={t('Log food')}` (→ „Essen eintragen“).
  3. Langes Drücken `[E-04]`: auf dem „+“ `onPointerDown` startet einen 500-ms-Timer, `onPointerUp`/`Leave`/`Cancel` löschen ihn; läuft er ab, `haptic()` und ein `Sheet size="auto"` „Schnell eintragen“ (`Quick actions` → „Schnell eintragen“) mit drei `ListRow`: „Barcode scannen“ (`logFood('scan')`), „Schnelleintrag“ (`logFood('quick')`), „Gewicht“ (`openWeight()`). Der folgende Klick wird verschluckt. Der Knopf bekommt `aria-haspopup="menu"`; für Tastatur öffnet `ContextMenu`/`Shift+F10` dasselbe Sheet.
  4. `ShortcutsSheet` (`Sheets.tsx:57-91`), `RoundAction`, `SheetKind 'shortcuts'` und die Einbindung in `App.tsx:196` löschen. Aufrufer von `openSheet('shortcuts')` suchen und ersetzen. App-Shortcuts (`lib/shortcuts.ts`, Aufrufer in `main.tsx`) rufen `logFood('scan' | 'quick' | 'search')` bzw. `openWeight()`.
  5. `FoodLog.tsx:367-382` (Leiste unten) löschen; `pb-dock-28` → `pb-dock-12` (`FoodLog.tsx:231`). `SelectionBar` bleibt.
  6. Leerer-Tag-Text `FoodLog.tsx:247`: `Tap + to log your first food.` → „Tippe auf +, um dein erstes Essen einzutragen.“ (wird in R16 durch den Leerzustand ersetzt).
  7. `de.ts`: `Log: 'Eintragen'` (statt „Loggen“); alle deutschen Texte mit „logg“ auf „eintragen“/„eingetragen“ umstellen (Suche nach `ogg` in `de.ts`).
- Nicht anfassen: `DaySheet` (bleibt über „⋮“ im Tagebuch erreichbar); `defaultLogHour`.
- Akzeptanzkriterien: Tap auf „+“ in jedem Tab zeigt sofort den Logger (kein Zwischen-Sheet). In der Übersicht getippt, landet der Eintrag auf heute. Unten im Tagebuch gibt es keine Symbol-Leiste; über dem Dock ist nur Inhalt. Langes Drücken zeigt drei Einträge. In der deutschen Oberfläche kommt „Loggen“ nicht mehr vor.
- Tests: `e2e/smoke.spec.ts`: alle Schritte, die „+ → Shortcuts → …“ oder die Leiste nutzen, auf `getByRole('button', { name: 'Log food' })` umstellen; neuer Fall „long press on + offers scan, quick entry, weight“. `store/backButton.test.ts` prüfen.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - Das Menü „Schnell eintragen“ ist ein Store-Sheet (`SheetKind 'quickActions'`) statt lokalem Zustand im Dock: so ist es ohne Zusatzcode eine Zurück-Ebene. `'shortcuts'` ist entfernt.
  - Langes Drücken: Zeitgeber 500 ms auf `pointerdown`; das `contextmenu`-Ereignis (Touch-Langdruck in Chrome, Kontextmenü-Taste) öffnet dasselbe Sheet genau einmal, der Klick nach dem Loslassen wird verschluckt. Zusätzlich `Shift+F10`.
  - Der Logger hat bis R11 noch seine Tabs; der Tab heißt bis dahin weiter „Schnell hinzufügen“, das Menü sagt schon „Schnelleintrag“.
  - Gewicht ist bis R16 (Zeile „Tageswerte“) nur über langes Drücken erreichbar; die E2E-Tests nutzen dafür den neuen Helfer `quickAction()` in `e2e/fixtures.ts` (plus `plusButton()`).
  - Nicht mehr benutzte Schlüssel entfernt: `Shortcuts`, `Your Foods`, `New Recipe`, alter Leerer-Tag-Text.
  - Visual-Baselines neu erzeugen.

### R11 – Logger: Suchzustand ohne Tabs

- Status: ✅ erledigt (2026-11-11)

- Ziel: Der Logger startet in der Suche; Scannen, Schnelleintrag, Mahlzeiten, Rezepte und Favoriten sind von dort mit einem Tap erreichbar.
- Abhängig von: R10, R09
- Dateien: `components/FoodDrawer.tsx`, `components/drawer/CatalogSearch.tsx`, neu `components/drawer/TimeChip.tsx`, `store/useUI.ts`, `i18n/de.ts`
- Schritte:
  1. Aufbau nach Wireframe „Zustand 2/3“ in 3.0. Sheet-Titel `t('Log food')`; `right` = `TimeChip`.
  2. `TimeChip`: Knopf `rounded-full bg-surface-2 h-9 px-3 hit-44 text-label tabular-nums` mit Text „Heute · 12:00“ (`formatDayLabel` + `hourToTime`) und `IconChevronDown`. Öffnet `Sheet size="auto"` „Wann?“ (`When?`): Zeile Tag als `Chip`s „Gestern“, „Heute“, „Datum …“ (natives Datumsfeld wie `FoodLog.tsx:188-196`); Raster Stunde 6 Spalten mit `OptionTile`-artigen Knöpfen 06–23 (je ≥ 44 px), darunter `btn-text` „Früher (00–05)“ klappt sechs weitere auf. Auswahl setzt `selectedDate` bzw. `drawerHour` und schließt.
  3. Das native `select` und die Zahl „gegessen / Ziel“ aus dem Kopf entfernen (`FoodDrawer.tsx:178-200`).
  4. Tab-Leiste (`FoodDrawer.tsx:228-245`) löschen. Lokaler Zustand `mode: 'search' | 'scan' | 'quick'` (Start aus `drawerTab`), `filter: 'all' | 'favorites' | 'meals' | 'recipes'`. `mode === 'scan'` und `'quick'` sind Unterseiten mit Kopfzeile „‹ Barcode scannen“ bzw. „‹ Schnelleintrag“ (Zurück → `search`; als Zurück-Ebene über `useBackLayer` anmelden).
  5. `CatalogSearch`: Suchfeld `field` mit Lupe links, rechts im Feld `IconButton` „Barcode scannen“ (`Scan barcode`) → `mode = 'scan'`. Darunter Chip-Reihe (horizontal scrollbar, `role="radiogroup"`): „Alle“, „Favoriten“, „Mahlzeiten“, „Rezepte“ (Filter-Chips) und „Schnelleintrag“ (öffnet `mode = 'quick'`, wird nie „gewählt“ dargestellt). Prop `recipesOnly` durch `filter` ersetzen: `favorites` → `foods.filter(f => f.favorite)`; `meals` → nur der Mahlzeiten-Abschnitt (ohne Begrenzung auf 5); `recipes` → `source === 'recipe'`.
  6. Abschnitts-Überschriften (`text-micro uppercase`): `Usually at {time}` → „Um {time} meist“ (Vorschläge und die Zeile „Wie gestern um {time}“ als erste Zeile im selben Zeilen-Muster mit „+“), `Meals` → „Mahlzeiten“, `Recent and frequent` → „Zuletzt und häufig“ (ohne Suchtext) bzw. `Your catalog · {n}` → „Dein Katalog · {n}“ (mit Suchtext), `Online · Open Food Facts`.
  7. Zeile `FoodRow`: Mindesthöhe 56 px; rechts `IconButton`. Nicht auf dem Teller: `IconPlus`, Name `Add {name} to plate`. Auf dem Teller: `IconCheck` in `accent` auf `bg-select` mit Rand, `aria-pressed="true"`, Name `{name} is on the plate – tap to remove` → „{name} liegt auf dem Teller – tippen zum Entfernen“; Tap entfernt **alle** Teller-Zeilen dieses Lebensmittels (`[E-08]`).
  8. Nach „+“: `input.select()` auf dem Suchfeld, wenn es Text enthält (`[E-07]`). `autoFocus` nur, wenn `suggestions.length === 0 && yesterday.count === 0`.
  9. Knöpfe „+ Lebensmittel“ / „+ Rezept“ aus dem festen Kopf entfernen (`CatalogSearch.tsx:193-208`). Am Listenende zwei `btn` nebeneinander: `New food` → „Neues Lebensmittel“, `New recipe` → „Neues Rezept“. Bei Suchtext ohne lokalen Treffer zusätzlich über der Online-Suche: `Create “{q}” as a food` → „„{q}“ als Lebensmittel anlegen“ (öffnet den Editor mit vorbelegtem Namen: `DrawerEditor` um `name?: string` erweitern).
  10. Unübersetzte Stellen `CatalogSearch.tsx:219` (`tn(count, '{n} entry', '{n} entries')`) und `:317` (`t('in catalog')` → „im Katalog“).
- Nicht anfassen: `lib/foodLog.ts#searchFoods`, `lib/suggestions.ts`, `lib/meals.ts`; Plate-Fuß (R12); Scan-Ergebnis (R15).
- Akzeptanzkriterien: Logger bei 375 × 812: Kopf einzeilig „✕ · Essen eintragen · Heute · 12:00“, kein Umbruch. Darunter Suchfeld mit Scan-Knopf, eine Chip-Reihe, dann die Liste. Tippen auf „Rezepte“ zeigt nur Rezepte. „+“ wird zu „✓“; erneuter Tap nimmt das Lebensmittel vom Teller. Stunde über den Chip auf 08:00 ändern → Einträge landen um 08:00. Alle Ziele ≥ 44 px.
- Tests: `e2e/smoke.spec.ts`: „food drawer: back steps through its pages …“, „suggestions for the hour …“, „saved meals …“, „recipe builder …“ auf Chips und Zeit-Chip umstellen; neuer Fall „time chip changes day and hour“.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - `Chip` hat eine Option `radio` (`role="radio"` + `aria-checked` statt `aria-pressed`), damit die Filter-Chips und die Tag-Chips im „Wann?“-Sheet echte Einfachauswahl in einer `radiogroup` sind. Der Chip „Schnelleintrag“ steht in derselben scrollbaren Reihe, aber außerhalb der `radiogroup` (er öffnet eine Seite und ist nie gewählt).
  - Unterseiten „Barcode scannen“ und „Schnelleintrag“: eigene Kopfzeile im Inhalt mit „‹“ (`Back to search`); das „✕“ des Sheets bleibt oben stehen (wie heute auf der Detailseite). Die Bereinigung auf genau einen Knopf links oben folgt mit R13.
  - Die Zeile „Wie gestern um {time}“ ist eine ganze Zeile (ein Ziel) mit „+“-Symbol als Dekoration, statt eines zweiten Knopfs mit derselben Wirkung (Prinzip 1).
  - Filter „Favoriten“ zeigt nur Lebensmittel (Mahlzeiten-Favoriten bleiben unter „Mahlzeiten“). Leere Filter haben einen Satz („Noch keine Rezepte.“ usw.); die ausführlichen Erklärungen kommen in R20.
  - Makro-Reihenfolge in den Zeilen jetzt P · F · K (wie überall sonst), vorher P · K · F.
  - Das „Wann?“-Sheet setzt Tag (sofort) und Stunde (schließt dabei); der gewählte Tag gilt auch für das Tagebuch dahinter (`selectedDate`), so bleiben Logger und Tagebuch beim selben Tag.
  - Suchfeld hat jetzt den Namen `Search foods` (vorher nur Platzhalter).
  - Nicht mehr benutzte Schlüssel entfernt: `Scan`, `Eaten today / target`, `Suggested for {time}`, `Suggested`, `Your Catalog`, `No recipes yet – create a new recipe above.`
  - Visual-Baselines neu erzeugen.

### R12 – Eine Speicherregel; Teller neu

- Status: ✅ erledigt (2026-11-11)

- Ziel: Ich sehe immer, was eingetragen wird, und nur der Teller trägt mehrere Lebensmittel ein.
- Abhängig von: R11, R08
- Dateien: `components/FoodDrawer.tsx`, `components/drawer/Plate.tsx`, `components/drawer/FoodDetail.tsx`, `components/drawer/QuickAdd.tsx`, `components/TabBar.tsx`, `store/useUI.ts`, `i18n/de.ts`
- Schritte:
  1. `PlateItem` (`store/useUI.ts:33-39`) erweitern: `food` wird optional; neu `quick?: { name: string; calories: number; protein: number; carbs: number; fat: number }`. Hilfsfunktion `plateEntry(item, date, time)` in `components/drawer/plateActions.ts`: `quick` → `quickAddEntry(...)`, sonst `entryFromFood(...)`. `plateNutrients`/`plateGrams` berücksichtigen `quick`.
  2. Speicherregel `[E-05]`:
     - `FoodDetail` bekommt `plateCount`. `plateCount === 0`: Fuß `[Auf den Teller] [Eintragen · {time}]` (2fr/3fr; primär rechts) – „Eintragen“ trägt nur dieses Lebensmittel ein. `plateCount > 0`: ein Hauptknopf `Add to plate ({n})` → „Auf den Teller ({n})“ mit n = `plateCount + 1`; kein Eintragen-Knopf. `onLog` in `FoodDrawer.tsx:215` trägt nie den Teller mit ein.
     - `QuickAdd`: `plateCount === 0` → Hauptknopf `Log · {time}`; sonst `Add to plate ({n})` (legt eine `quick`-Zeile auf den Teller, zurück zur Suche).
     - „Heute danach“ auf der Detailseite rechnet weiterhin Teller + dieses Lebensmittel (bestehende Logik `FoodDetail.tsx:238-246`), Beschriftung dann `Today after logging (with plate)` → „Heute nach dem Eintragen (mit Teller)“.
  3. Teller-Fuß (`Plate`, eingeklappt): links Knopf (ganze Fläche, `aria-expanded`) mit Zeile 1 `Plate · {n}` → „Teller · {n}“ + `IconChevronUp`, Zeile 2 Summe „502 kcal · 11 P · 3 F · 111 K“; rechts `btn btn-primary` `Log {n} · {time}` → „{n} eintragen · {time}“. Der Fuß ist in allen Logger-Zuständen sichtbar, sobald der Teller nicht leer ist (auch auf Detail-, Scan- und Schnelleintrag-Seite): `footer`-Bedingung in `FoodDrawer.tsx:201` ändern.
  4. Teller aufgeklappt = eigene Unterseite im Logger (`UIState.drawerPlateOpen: boolean`, Zurück-Ebene): Kopf „‹ Teller · 2 Lebensmittel“; Liste mit Zeilen (min. 56 px): Name, darunter Menge + Einheit in `muted`, rechts kcal und `IconButton` Papierkorb. Tap auf die Zeile öffnet `FoodDetail` im Modus `mode="plate"` (Titel wie gewohnt, ein Hauptknopf `Apply` → „Übernehmen“, der Menge/Einheit der Teller-Zeile ersetzt). `quick`-Zeilen öffnen `QuickAdd` vorbelegt. Darunter Summe und „Heute danach“ (`dayAfter`). Darunter zwei `btn`: `Save as meal` → „Als Mahlzeit speichern“ (öffnet Namensfeld mit Vorschlag `defaultMealName(hour)`), `Clear plate` → „Teller leeren“. Fuß: derselbe Hauptknopf.
  5. Rückgängig: „Teller leeren“ und Papierkorb merken den vorigen Teller und zeigen `Plate cleared` → „Teller geleert“ bzw. `{name} removed` → „{name} entfernt“ mit „Rückgängig“ (setzt `plate` zurück; kein `checkpoint`, weil der Teller UI-Zustand ist).
  6. Zähler am „+“ (`TabBar.tsx`): bei `plate.length > 0` und geschlossenem Logger ein Kreis 18 px oben rechts am Knopf (`bg-text text-bg text-micro tabular-nums`), `aria-label` des Knopfs dann `Log food, plate: {n}` → „Essen eintragen, Teller: {n}“. Meldung „Teller behalten“ (`FoodDrawer.tsx:86-88`) löschen.
  7. `saveNew` (`FoodDrawer.tsx:130-135`): neues Lebensmittel öffnet seine Detailseite statt still auf dem Teller zu landen; Knopftext im Editor `Save` → „Speichern“ (statt „Speichern & auf den Teller“).
- Nicht anfassen: `lib/meals.ts`, `lib/foodLog.ts`.
- Akzeptanzkriterien: Mit zwei Lebensmitteln auf dem Teller zeigt die Detailseite eines dritten nur „Auf den Teller (3)“ und darunter den Teller-Fuß „2 eintragen · 12:00“. Schnelleintrag bei gefülltem Teller landet als Zeile auf dem Teller und wird mit eingetragen. „Teller leeren“ → „Rückgängig“ stellt den Teller wieder her. Logger schließen mit Teller: am „+“ steht „2“. Papierkorb misst ≥ 44 px.
- Tests: `e2e/smoke.spec.ts`: „food detail page … add to plate and log“, „food drawer … accidental close keeps the plate“, „saved meals …“, „recipe builder … explode“ anpassen; neuer Fall „quick entry joins the plate“. `store/undo.test.ts` unverändert grün.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - Neue Store-Felder `drawerPlateOpen` (Teller-Seite) und `drawerPlateEdit` (Teller-Zeile wird geändert); beide sind Zurück-Ebenen (`backButton.ts`, im Typ optional, damit bestehende Tests unverändert bleiben).
  - Teller-Fuß ist auf Such-, Detail-, Mahlzeit-, Scan- und Schnelleintrag-Seite sichtbar, aber nicht in den Editoren (Rezept, eigenes Lebensmittel) und nicht, während eine Teller-Zeile geändert wird: dort gibt es eigene Speichern-/„Übernehmen“-Knöpfe, ein zweiter Hauptknopf würde mit veraltetem Stand eintragen.
  - Auf der Teller-Seite ist der Fuß nur der Hauptknopf über volle Breite („2 eintragen · 12:00“).
  - Mahlzeit-Seite „Eintragen“ trägt nur die Mahlzeit ein und lässt den Teller unberührt (vorher wurde der Teller mit eingetragen und geleert).
  - Neues Rezept und neues Lebensmittel öffnen nach dem Speichern ihre Detailseite (auch das Rezept, nicht nur das Lebensmittel).
  - „Als Mahlzeit speichern“ übernimmt nur Teller-Zeilen mit Lebensmittel (Schnelleinträge haben keins); der Knopf ist gesperrt, wenn nur Schnelleinträge auf dem Teller liegen. Namensvorschlag `defaultMealName(hour)` ist wie im Stunden-Menü der englische Name („Dinner“).
  - Teller-Zeilen-Detail (`mode="plate"`): „Heute danach“ rechnet die übrigen Teller-Zeilen plus die neue Menge.
  - Nicht mehr benutzte Schlüssel entfernt (`Plate kept · {items}`, `Remove from plate`, `Log {n} {unit}`, `Save & add to plate`, `Log {amount} at {time}`, `Log {n} food(s) at {time}`); `lib/format.test.ts` prüft den Platzhalter `{unit}` jetzt an `{n} {unit} at {time}` (nur Testtext, keine Logik).
  - Visual-Baselines neu erzeugen.

### R13 – Lebensmittel-Detail: Menge zuerst

- Status: ✅ erledigt (2026-11-11)

- Ziel: Auf der Detailseite sehe ich sofort die Menge, das Ergebnis und den Knopf – ohne zu scrollen.
- Abhängig von: R12
- Dateien: `components/drawer/FoodDetail.tsx`, `components/drawer/foodActions.ts`, `components/drawer/FoodCustomize.tsx`, `i18n/de.ts`
- Schritte:
  1. Reihenfolge nach Wireframe „Zustand 4“ (3.0), von oben: Kopfzeile (fest) · `AmountField` · Schnellwerte (`Chip kind="value"`, „Wie zuletzt“ als erster Chip mit `IconReset`) · „Eingabe in“ (`Segmented`, Optionen g/kcal/P/F/K, Beschriftung links) · Ergebniszeile · `DayAfterStrip` · Panels (Einheit, Nährwerte korrigieren) · `RecipeSection` · `NutrientBreakdown`. Alles zwischen Kopfzeile und Fuß scrollt gemeinsam. Der feste obere Block (`FoodDetail.tsx:260-279`) schrumpft auf die Kopfzeile; der feste Fuß (`:309-434`) enthält nur noch die Knöpfe aus R12.
  2. Kopfzeile: `IconButton` „‹“ (`Back to search`), Name (`text-section`, `truncate`, Marke in `muted` in zweiter Zeile `text-label`), rechts `IconButton` Favorit (Herz; `aria-pressed`) und `Menu`.
  3. Ergebniszeile (ersetzt `MacroHeader` hier): eine Zeile, vier Spalten: Zahl `text-value` + Etikett `text-label text-muted` („kcal“, „Protein“, „Fett“, „Kohlenh.“); unter jeder Makro-Zahl ein 3-px-Balken in Datenfarbe mit dem Kalorienanteil (aus `calorieShares`). `MacroHeader` bleibt exportiert für andere Aufrufer.
  4. `Menu`-Einträge aus `foodActions(food)` ohne „Favorit“: Bearbeiten (nur eigene/Rezepte), Duplizieren, Teilen, „Einheit hinzufügen“, „Nährwerte korrigieren“ (nur Online/Import), Rezept-Aktionen, zuletzt `Delete from catalog` → „Aus dem Katalog löschen“. Die waagrechte Aktionsleiste (`FoodDetail.tsx:282-298`) löschen.
  5. Im Modus `plate` (R12) und später `edit` (R17) entfällt „Auf den Teller“; es gibt genau einen Hauptknopf.
- Nicht anfassen: `lib/amountByNutrient.ts`, `lib/progress.ts`; Inhalte von `NutrientBreakdown`.
- Akzeptanzkriterien: Bei 375 × 812 sind ohne Scrollen sichtbar: Name, Mengenfeld, Schnellwerte, „Eingabe in“, Ergebniszeile, „Heute danach“ und die Knöpfe. Der Scrollbereich ist ≥ 480 px hoch. „Löschen“ steht nur im Menü, als letzter Punkt. Es gibt genau einen Knopf links oben.
- Tests: `e2e/smoke.spec.ts`: „food detail page …“, „own units, nutrition corrections …“, „up next … amounts can be entered by kcal or a macro“ (Test-IDs `day-total`, `amount-from-target` bleiben erhalten) anpassen.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - „Genau ein Knopf links oben“: `Sheet` hat eine Option `back` – auf Unterseiten steht dort „‹“ statt „✕“. Der Logger nutzt sie für Detailseite, Teller-Seite, Teller-Zeile, Scan- und Schnelleintrag-Seite; der eigene „‹“ in der Kopfzeile der Detailseite entfällt. Mahlzeit-Seite und Editoren behalten bis R20 ihren eigenen Zurück-Knopf.
  - `Sheet` rendert jetzt per Portal in `<body>`: Ein Sheet, das aus einem Sheet geöffnet wird (das „⋯“-Menü, die Einheitenliste), lag bisher im Panel des äußeren Sheets, das wegen `will-change: transform` sein Bezugsrahmen war – lange Menüs wurden abgeschnitten („Aus dem Katalog löschen“ war nicht erreichbar).
  - Favorit ist ein Herz-`IconButton` in der Kopfzeile (`toggleFavorite` in `foodActions.ts`), nicht mehr im Menü.
  - `FoodAction` hat ein Feld `group` (`'recipe' | 'delete'`), damit die Menü-Reihenfolge aus der Aufgabe entsteht: Bearbeiten, Duplizieren, Teilen, Einheit hinzufügen, Nährwerte korrigieren, Rezept-Aktionen, Aus dem Katalog löschen.
  - „Eingabe in“ bleibt eigenes Markup im Segmented-Stil (36 px, `hit-44`), weil `Segmented` keine gesperrten Optionen und keine getrennten Vorlese-Namen kennt.
  - Die Panels „Einheit hinzufügen“ / „Nährwerte korrigieren“ öffnen sich unter „Heute danach“ im Scrollbereich.
  - E2E: neuer Helfer `foodMenu()`; `closeSheet()` wartet auf das Sheet und schließt Unterseiten mit Escape (dort gibt es kein „✕“ mehr).
  - Visual-Baselines neu erzeugen.

### R14 – Nach dem Eintragen: zur Stunde scrollen und hervorheben

- Status: ✅ erledigt (2026-11-11)

- Ziel: Nach dem Eintragen sehe ich den neuen Eintrag an seinem Platz.
- Abhängig von: R12
- Dateien: `store/useUI.ts`, `components/FoodDrawer.tsx`, `views/FoodLog.tsx`, `views/foodlog/EntryCard.tsx`, `index.css`
- Schritte:
  1. `UIState.justLogged: { ids: string[]; hour: number; at: number } | null`. `logPlate`, Schnelleintrag, `logUsualMeal`, `logSuggestion` und das Einfügen setzen es mit den neuen IDs.
  2. `FoodLog`: Effekt auf `justLogged`: Stunde aus den eingeklappten Gruppen öffnen (`unfold([hour])`), dann `document.querySelector('li[data-hour="…"]')?.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })`; nach 1500 ms `justLogged` leeren.
  3. `EntryCard`: Prop `fresh` (ID in `justLogged.ids`) → Klasse `entry-fresh`. `index.css`: `@utility entry-fresh { animation: entry-fresh 1200ms var(--ease-spring) both; } @keyframes entry-fresh { from { background: var(--color-surface-3); } to { background: var(--color-surface); } }`.
  4. Beim „Rückgängig“ der Meldung `justLogged` leeren.
- Nicht anfassen: `lib/timeline.ts`.
- Akzeptanzkriterien: Um 19:00 eintragen, während das Tagebuch oben steht: Danach ist die Zeile 19:00 im sichtbaren Bereich und der neue Eintrag kurz dunkler hinterlegt. War 07:00 eingeklappt und man trägt dort ein, ist die Stunde danach offen.
- Tests: `e2e/smoke.spec.ts`: neuer Fall „after logging the hour is in view“ (`toBeInViewport()` auf dem neuen Eintrag).
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - `justLogged` wird zentral über den neuen Helfer `undoableLog(message, hour, action, ids?)` in `store/undo.ts` gesetzt: er merkt sich die Eintrags-IDs vor der Aktion und nimmt die neuen (bei Kopieren entstehen die IDs im Store); beim Verschieben werden die bewegten IDs übergeben. „Rückgängig“ leert `justLogged`. Genutzt von Teller/Eintragen, Schnelleintrag, „Wie gestern“, `logUsualMeal`, `logSuggestion` und Einfügen.
  - Scrollen per kurzem Timer (80 ms) statt `requestAnimationFrame`: so ist die Stunde schon aufgeklappt und das Sheet hat die Seite freigegeben; läuft auch in einem Hintergrund-Tab (Plan-Abschnitt 4.4 „Endzustand ohne rAF“).
  - „Bewegung reduzieren“: der Eintrag ist ohne Übergang 1,5 s dunkler hinterlegt (`@media (prefers-reduced-motion)` in `index.css`).
  - Der Test „phase 10 … folded hours“ prüft jetzt das neue Verhalten: Einfügen in eine eingeklappte Stunde öffnet sie, der Rest des Laufs bleibt eingeklappt.
  - Visual-Baselines neu erzeugen.

### R15 – Barcode und Schnelleintrag

- Status: ✅ erledigt (2026-11-11)

- Ziel: Nach einem Scan lande ich auf dem Produkt und kann sofort eintragen; ohne Netz komme ich trotzdem weiter.
- Abhängig von: R13
- Dateien: `components/FoodDrawer.tsx`, `components/BarcodeScanner.tsx`, `components/drawer/QuickAdd.tsx`, `i18n/de.ts`
- Schritte:
  1. `onBarcode` (`FoodDrawer.tsx:97-115`): Treffer (lokal oder online) → `haptic()`, **nicht** `addToPlate`, sondern `setUI({ drawerDetailId: food.id })`. Nach „Auf den Teller“ von dieser Detailseite zurück zur Scan-Seite (Scanner läuft wieder); nach „Eintragen“ schließt der Logger.
  2. Ergebnis-Karten: „suche“ → `role="status"` „Suche {code} …“. „unbekannt“ → `Notice` `No product found for {code}.` → „Kein Produkt zu {code} gefunden.“ + Hauptknopf `Create as a food` → „Als Lebensmittel anlegen“ + `btn` `Scan again` → „Erneut scannen“. „Fehler“/offline → `Notice` `Offline. Your catalog does not know this barcode.` → „Offline. Dein Katalog kennt diesen Barcode nicht.“ (bei `useOnline() === false`) bzw. `The lookup did not answer.` → „Die Abfrage hat nicht geantwortet.“ + dieselben zwei Knöpfe. Karte „gefunden“ und der Textlink (`FoodDrawer.tsx:264-284`) entfallen.
  3. `BarcodeScanner.tsx:182-186` (Engine-Abzeichen) löschen. Hinweistext unter dem Scanner (`FoodDrawer.tsx:303`) kürzen: `Looks in your catalog first, then online.` → „Sucht zuerst in deinem Katalog, dann online.“
  4. `QuickAdd` `[Q-01]`, `[Q-03]`: Reihenfolge Kalorien (groß, `text-value`), dann Reihe Protein · Fett · Kohlenhydrate, dann Name mit sichtbarer Beschriftung `Name (optional)`. „↺ aus Makros“ als `btn-text` mit `IconReset`. Felder mit Beschriftung darüber.
- Nicht anfassen: Scan-Engines und Kamera-Logik in `BarcodeScanner.tsx` (oberhalb Zeile 160); `lib/openFoodFacts.ts`.
- Akzeptanzkriterien: Handeingabe eines bekannten Barcodes öffnet die Detailseite des Produkts; der Teller bleibt leer. Unbekannter Barcode zeigt genau zwei Knöpfe. Offline zeigt den Offline-Text. Schnelleintrag: oberstes Feld ist Kalorien.
- Tests: `e2e/smoke.spec.ts`: Barcode-Schritte (Handeingabe) anpassen; „English number input: 1,500 kcal in Quick Add …“ auf neue Feldreihenfolge.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - Nach einem Treffer öffnet sich die Detailseite über der Scan-Seite; „Auf den Teller“ führt zurück zum (neu gestarteten) Scanner, „Eintragen“ schließt den Logger – das ergibt sich aus der Seitenfolge, ohne Sonderlogik.
  - Ergebnis-Karte: „Erneut scannen“ links (Zweitknopf), „Als Lebensmittel anlegen“ rechts (Hauptknopf), nach der Regel „links Sekundär, rechts Primär“ (4.4). Der ganze Bereich ist `role="status"`.
  - Das Engine-Abzeichen ist weg; die Engine steht nur noch als `data-engine` am Videobereich (zur Fehlersuche, unsichtbar). Scan-Logik oberhalb Zeile 160 unverändert.
  - **Gefunden beim Prüfen:** Die Größen `text-value` und `text-hero` aus 4.4 (`[D-07]`) waren in `index.css` nie angelegt (R03), Klassen wie `text-value` hatten keine Wirkung. Jetzt im `@theme`-Block: `--text-value` 1,375 rem / 1,15 / 600, `--text-hero` 2 rem / 1 / 700. Dadurch werden u. a. das Mengenfeld, die Ergebniszeile der Detailseite und das Kalorienfeld im Schnelleintrag wie geplant größer. Die Detailseite passt weiter ohne Scrollen (Knöpfe bei 756–800 px).
  - Schnelleintrag: Name-Feld mit Beispiel-Platzhalter „z. B. Mittagessen im Restaurant“.
  - Es gab keinen bestehenden Barcode-Test mit Handeingabe; neu: „barcode: a hit opens the product page …“ (Open-Food-Facts-Antworten per `page.route` simuliert, offline per `context.setOffline`) und „quick entry: calories come first“.
  - Nicht mehr benutzte Schlüssel der alten Scan-Karte entfernt.
  - Visual-Baselines neu erzeugen.

### R16 – Tagebuch: kleiner Kopf, Tageswerte, klare Stundenzeile

- Status: ✅ erledigt (2026-11-11)

- Ziel: Ich sehe mehr vom Tag, und Gewicht, Schritte und Wasser haben einen festen Platz.
- Abhängig von: R14, R07
- Dateien: `views/FoodLog.tsx`, `views/foodlog/MacroSummary.tsx`, `views/foodlog/EntryCard.tsx`, neu `views/foodlog/DayValues.tsx`, `components/TodayCard.tsx` (nur der `localStorage`-Schlüssel), `i18n/de.ts`
- Schritte:
  1. Fester Kopf enthält nur: Titelzeile (Datum, Titel, `IconButton` Kalender, `IconButton` „⋮“), Wochenstreifen, eine Zeile Kalorien: links „350 / 2.618 kcal“ (im Modus „Übrig“: „2.268 kcal übrig“ bzw. „120 kcal über Ziel“), rechts `Segmented size="sm"` „Gegessen | Übrig“. Zielhöhe ≤ 150 px (ohne Safe-Area).
  2. Der Regler-Knopf (`FoodLog.tsx:198-204`) entfällt. Der Modus teilt den `localStorage`-Schlüssel mit der Tageskarte der Übersicht (Schlüssel aus `components/TodayCard.tsx` in eine gemeinsame Konstante `store/viewPrefs.ts` ziehen).
  3. `MacroSummary` (nur noch die drei Makro-Zeilen mit Balken, ohne Kalorienzeile) und `DayValues` wandern als erste Elemente in `<main>` (scrollen mit).
  4. `DayValues({ date })` (Wurzel mit `data-testid="day-values"`): Reihe aus Knöpfen `rounded-full bg-surface h-11 px-3 text-label` mit Symbol 16 px: Gewicht (`IconScale`; Text „88,2 kg“ oder `Weight` + `IconPlus`; Tap → `openWeight(date)`); Schritte (`IconFootprints`; „7.815“ oder „–“; Tap → `openWeight(date)`; bei `sources.steps === 'health'` ohne Tap, `aria-label` mit „Health Connect“); Wasser nur wenn `waterEnabled` (`IconDrop`; „750 ml“; Tap → +250 ml mit Meldung `+250 ml water` → „+250 ml Wasser“ und „Rückgängig“). `WaterRow` (`FoodLog.tsx:387-420`) löschen. Namen: `Weight today: {kg} {wu}` → „Gewicht heute: {kg} {wu}“, `Add weight` → „Gewicht eintragen“, `Steps: {n}` → „Schritte: {n}“, `Water: {n} ml, tap to add 250 ml` → „Wasser: {n} ml, tippen für +250 ml“.
  5. Stundenzeile (`FoodLog.tsx:291-322`) `[C-06]`, `[J-04]`: Uhrzeit als `<span>` (kein Knopf); `IconButton` „+“ (44 px, `on="bg"`); rechts Stundensumme nur bei ≥ 2 Einträgen, als ein Text „502 kcal“ in `text-label font-semibold` (ohne P/F/K); bei ≥ 1 Eintrag ganz rechts `IconButton` „⋯“ (`Hour menu {time}`) → `HourSheet`.
  6. Eintrag (`EntryCard`): Zeile 1 Name (`text-body font-semibold`, `truncate`) und rechts „350 kcal“ (`tabular-nums`); Zeile 2 `text-label text-muted`: „500 g · 61 P · 2 F · 20 K“. Der Stift-Knopf entfällt (die ganze Karte öffnet das Bearbeiten; für Tastatur wird die Karte ein `button`-Element mit Namen `Edit {name}`). Der Buchstaben-Kreis ist kein Knopf mehr (`[C-04]`): Mehrfachauswahl startet über „⋮ → Einträge auswählen“.
  7. Leerer Tag (`FoodLog.tsx:244-249`): `EmptyState` – heute: Titel `Nothing logged yet today` → „Heute noch nichts eingetragen“, Text `Your usual foods appear here once you log a few days.` → „Deine gewohnten Lebensmittel erscheinen hier, sobald du ein paar Tage eingetragen hast.“, Hauptknopf `Log food` → „Essen eintragen“, `btn-text` `Copy yesterday` → „Gestern kopieren“ (nur wenn gestern Einträge hat; `copyFoodLogs` über `undoable`). Andere Tage: Titel `Nothing logged on this day`, Knopf „Essen eintragen“.
  8. Tipp-Text am Listenende (`FoodLog.tsx:343-347`) löschen (R17 ersetzt ihn).
- Nicht anfassen: `lib/timeline.ts`, `usePageSwipe`, `useEntryDrag`, `DayPill`-Logik.
- Akzeptanzkriterien: `document.querySelector('header').getBoundingClientRect().height` ≤ 160 bei 375 × 812 (ohne Safe-Area). Sichtbarer Bereich für `<main>` ≥ 560 px. Die Uhrzeit ist kein Knopf. Bei einem Eintrag in einer Stunde steht keine Stundensumme. Tap auf den Gewicht-Chip öffnet das Gewicht-Sheet für den gezeigten Tag.
- Tests: `e2e/smoke.spec.ts`: „multi-select …“ (Start über Tag-Menü), „food log swipe between days …“, „repo-analysis features … water“ (Test-ID `water-row` → `day-values`), „phase 10 … folded hours“ anpassen. `e2e/a11y.spec.ts` grün.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - Der `localStorage`-Schlüssel der Tageskarte stand nicht in `components/TodayCard.tsx`, sondern in `views/DashboardPages.tsx` (`DailyNutrition`). Beide nutzen jetzt `store/viewPrefs.ts` (`useDayView`, Schlüssel `openmacro.dayView` unverändert); ein Wechsel an einer Stelle gilt sofort auch an der anderen.
  - Kopfhöhe 158 px bei 375 × 812 (gemessen, ohne Safe-Area): Titelzeile ohne unteren Abstand, Kalorienzeile 40 px hoch. Sichtbarer Bereich für die Zeitleiste ≈ 654 px.
  - Kalorienzeile: Zahlen jetzt mit Tausenderpunkt („2.618“, wie überall, `fmtE`); vorher ohne. Ein Test, der „/ 2000“ suchte, prüft jetzt „/ 2,000“.
  - Eintrag-Karte: die ganze Karte ist ein `button`; der Name beginnt für Screenreader mit „Bearbeiten“ bzw. beim Auswählen „Auswählen“ (unsichtbares Präfix) und enthält den sichtbaren Text – axe verlangt das (`label-content-name-mismatch`), ein reines `aria-label` „Edit {name}“ fiel durch. Der Buchstaben-Kreis ist `aria-hidden`.
  - `useSwipe` ist generisch im Element-Typ (Karte ist jetzt ein `button`); Verhalten unverändert.
  - Schritte aus Health Connect: der Chip ist eine Anzeige (`role="img"` mit Namen inkl. „Health Connect“), kein Knopf.
  - Leerer Tag „heute“: Hauptknopf „Essen eintragen“ (öffnet den Logger), darunter `btn-text` „Gestern kopieren“ über `undoableLog` (Hervorhebung wie nach dem Eintragen).
  - Die Zwischenablage-Einfügen-Knöpfe bleiben bis R17 an der Stundenzeile.
  - E2E: Drag-&-Drop-Test (Touch) scrollt vorher 08:00 unter den Kopf, weil die Stundenzeilen jetzt 44 px hoch sind und das Ziel sonst am Dock lag. Mehrfachauswahl startet im Test über „⋮ → Einträge auswählen“.
  - Visual-Baselines neu erzeugen.

### R17 – Eintrag bearbeiten, kopieren, verschieben über „Wohin?“

- Status: ✅ erledigt (2026-11-11)

- Ziel: Ich ändere einen Eintrag an derselben Stelle wie beim Eintragen und kopiere ihn mit einer Frage an sein Ziel.
- Abhängig von: R16, R13
- Dateien: `components/Sheets.tsx`, `components/FoodDrawer.tsx`, `components/drawer/FoodDetail.tsx`, neu `components/TargetSheet.tsx`, `views/FoodLog.tsx`, `views/foodlog/EntryCard.tsx`, `components/useSwipe.ts`, `store/useUI.ts`, `i18n/de.ts`
- Schritte:
  1. `TargetSheet` („Wohin?“ / `Where to?`): Zustand in `UIState.target: { ids: string[]; mode: 'copy' | 'move'; label: string } | null`. Inhalt: Zeile `label`; Tag-Chips „Gestern“, „Heute“, „Morgen“, „Datum …“; Schalter-Zeile `Keep the times` → „Uhrzeiten behalten“ (nur bei mehr als einer Quell-Stunde, Vorgabe an); sonst Stunden-Raster wie in `TimeChip`. Hauptknopf `Copy here` → „Hierhin kopieren“ bzw. `Move here` → „Hierhin verschieben“ → `copyFoodLogs`/`moveFoodLogs` über `undoable`, danach `selectDate(ziel)` und `justLogged` setzen (R14).
  2. `Clipboard`, `setClipboard`, `clipboard` aus `store/useUI.ts` entfernen; ebenso die Einfügen-Knöpfe (`FoodLog.tsx:272-280`, `308-313`), der Zwischenablage-Hinweis (`FoodLog.tsx:233-242`), die Funktion `paste` und der Eintrag „Einfügen“ in `DaySheet` (`Sheets.tsx:405-417`).
  3. `SelectionBar`, `HourSheet` („Stunde kopieren/verschieben“), `DaySheet` („Tag kopieren“ → `Copy day to …` → „Tag kopieren nach …“; „Auf morgen kopieren“ entfällt, weil „Wohin?“ es abdeckt) öffnen `TargetSheet`.
  4. Eintrag bearbeiten: `EntrySheet` (`Sheets.tsx:470-602`) ersetzen. Für Einträge mit Katalog-Lebensmittel öffnet sich der Logger auf `FoodDetail` im Modus `edit` (`UIState.drawerEditEntryId`): Menge/Einheit aus dem Eintrag, `TimeChip` zeigt Tag/Stunde des Eintrags, ein Hauptknopf `Save` → „Speichern“ (ruft `setFoodLogPortion` und bei geänderter Zeit `moveFoodLogs`, zusammen in einem `undoable`), `Menu`: „Duplizieren“ (kopiert zur selben Stunde), „Kopieren nach …“, „Verschieben nach …“ (beide → `TargetSheet`), „Löschen“. Für Einträge ohne Lebensmittel (Schnelleintrag, Import ohne Katalog): kleines Sheet „Eintrag“ mit Namen, Werten, `TimeChip`, denselben Menüpunkten und „Speichern“.
  5. Nichts wirkt vor „Speichern“ (`[C-02]`). „✕“ mit ungespeicherter Änderung: Sheet `Discard changes?` → „Änderungen verwerfen?“ mit `Keep editing` → „Weiter bearbeiten“ (primär) und `Discard` → „Verwerfen“.
  6. Wischen (`[X-01]`): nach links bis 96 px rastet die Karte ein und zeigt rechts einen Knopf „Löschen“ (72 px breit, `bg-surface-3`); Tap löscht (mit Rückgängig); Tap woanders schließt. Durchwischen über 60 % der Breite löscht sofort. Nach rechts: öffnet `TargetSheet` im Modus `copy`.
  7. Einmaliger Hinweis (`[C-05]`): nach dem ersten Eintrag überhaupt (`foodLogs.length === 1`) eine Karte über der Zeitleiste: `Swipe an entry left to delete or right to copy. Press and hold to move it.` → „Eintrag nach links wischen zum Löschen, nach rechts zum Kopieren. Gedrückt halten zum Verschieben.“ mit `Got it` → „Verstanden“; gemerkt in `localStorage` (`openmacro_hint_gestures`, try/catch).
  8. Symbole `[C-07]`: Kopieren = `IconCopy`, Verschieben = `IconMove`.
- Nicht anfassen: `lib/foodLog.ts` (`copyLogs`, `moveLogs`, `setEntryPortion`), `useEntryDrag`.
- Akzeptanzkriterien: Tap auf einen Eintrag zeigt dieselbe Mengeneingabe wie beim Eintragen, mit „Speichern“. Uhrzeit ändern und „✕“ → Eintrag bleibt an alter Stelle. „Kopieren nach … → Morgen → Hierhin kopieren“ wechselt auf morgen und zeigt den Eintrag hervorgehoben; „Rückgängig“ entfernt ihn. Im Code kommt `clipboard` nicht mehr vor.
- Tests: `e2e/smoke.spec.ts`: „multi-select: copy several entries …“, „swipe gestures with real touch …“, „drag & drop …“ (unverändert), Day-/Hour-Sheet-Schritte anpassen; neuer Fall „edit entry: nothing changes before Save“.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - „Wohin?“ ist ein Store-Sheet (`UIState.target`, Zurück-Ebene). Tag-Chips und Stunden-Raster sind aus `TimeChip` herausgelöst (`DayChips`, `HourGrid` in `components/drawer/TimeChip.tsx`) und werden in beiden Sheets genutzt. Vorgabe-Tag: beim Kopieren der Folgetag des Quell-Tags (häufigster Fall), beim Verschieben derselbe Tag; Vorgabe-Stunde: die (erste) Quell-Stunde.
  - Eintrag bearbeiten: neuer Helfer `store/editEntry.ts` entscheidet: Einträge mit Katalog-Lebensmittel und Mengenangabe öffnen den Logger auf `FoodDetail mode="edit"` (`UIState.drawerEditEntryId`), alle anderen das kleine Sheet „Eintrag“ (Name, Werte, Zeit-Chip, Menü, „Speichern“). Tag/Stunde im Zeit-Chip sind dort ein Entwurf und wirken erst mit „Speichern“ (zusammen mit der Menge in einem `undoableLog`, danach Hervorhebung wie nach dem Eintragen).
  - „Heute danach“ im Bearbeiten-Modus zieht die bisherigen Werte des Eintrags ab (sonst wäre er doppelt gezählt).
  - Rückfrage „Änderungen verwerfen?“: `Sheet` hat dafür `beforeClose` (gilt für ✕, Herunterziehen, Hintergrund, Escape). Die Zurück-Taste des Geräts schließt weiterhin ohne Rückfrage (sie läuft über den Store, nicht über das Sheet).
  - Neuer Baustein `components/ConfirmSheet.tsx` (R23 nutzt ihn für die `confirm()`-Ersetzungen); `safe="cancel"` macht „Weiter bearbeiten“ zum Hauptknopf.
  - Das Menü eines Eintrags (`components/entryMenu.ts`): Duplizieren, Kopieren nach …, Verschieben nach …, Löschen. Im Bearbeiten-Modus ersetzt es das Lebensmittel-Menü.
  - Wischen (`[X-01]`): `useSwipe` hat die Option `reveal` (nur die Eintrag-Karte nutzt sie, die Tageskarte der Übersicht wischt wie bisher). Halb nach links → Karte rastet bei 96 px ein, dahinter „Löschen“; Tippen daneben schließt. Mehr als 60 % der Breite (gemessen am Fingerweg) → sofort löschen mit Rückgängig.
  - Einmal-Hinweis zu den Gesten erscheint nach dem allerersten Eintrag über der Zeitleiste (`openmacro_hint_gestures`).
  - Tag-Menü: „Tag kopieren nach …“ (nur wenn der Tag Einträge hat); „Auf morgen kopieren“ und „Einfügen“ entfallen. 16 Zwischenablage-Texte aus `de.ts` entfernt.
  - Visual-Baselines neu erzeugen.

### R18 – Gewicht, Körperfett, Schritte

- Status: ✅ erledigt (2026-11-11)

- Ziel: Ich sehe, was gespeichert wird, und nichts wird still verworfen.
- Abhängig von: R08, R06
- Dateien: `components/Sheets.tsx` (`WeightSheet`), `i18n/de.ts`
- Schritte:
  1. Feld: ist für den Tag kein Gewicht gespeichert, wird das Feld mit dem letzten Wert **vorbelegt** (`fmtW(last.kg)`) und beim Öffnen markiert; Zustand `touched = false`. Darunter `text-label text-muted`: `Last value: {day}` → „Letzter Wert: {day}“. Kein Platzhalter mehr; ohne letzten Wert bleibt das Feld leer mit Platzhalter „z. B. 80“.
  2. Hauptknopf: `Save {kg} {wu}` → „{kg} {wu} speichern“. Gesperrt, wenn das Feld leer oder unter 20 kg ist. Bei vorbelegtem, unverändertem Wert ist er aktiv (Speichern bestätigt den Wert für heute).
  3. Trend-Vorschau (`data-testid="weight-hint"`) bleibt: „Trend danach 88,3 kg · −0,1 kg“.
  4. „Weitere Werte“: Körperfett und Schritte als zwei Felder unter einer einklappbaren Zeile (`More values` → „Weitere Werte“), offen, wenn einer der Werte gesetzt ist.
  5. Hinweise am Feld statt stillem Verwerfen: Schritte 1–999 → `Below 1,000 steps counts as not recorded.` → „Unter 1.000 Schritten zählt als nicht erfasst.“; Körperfett ohne Gewicht → `Body fat needs a weight on the same day.` → „Körperfett braucht ein Gewicht am selben Tag.“; Körperfett außerhalb 1–69 → `Enter a value between 1 and 69 %.` → „Gib einen Wert zwischen 1 und 69 % ein.“ Der Hauptknopf bleibt aktiv; ungültige Zusatzwerte werden nicht gespeichert und der Hinweis sagt das.
  6. Speichern über `undoable` (R06). Meldung: `Weight {kg} {wu} · trend {trend} {wu}` → „Gewicht {kg} {wu} · Trend {trend} {wu}“.
- Nicht anfassen: `lib/preview.ts`, `lib/weighIns.ts`, die Regel „Schritte < 1.000 = nicht erfasst“ selbst.
- Akzeptanzkriterien: Sheet öffnen bei letztem Wert 88,2: Feld zeigt „88,2“ in normaler Textfarbe, Knopf „88,2 kg speichern“. Feld leeren → Knopf gesperrt. Schritte „500“ eingeben → Hinweis sichtbar. Nach dem Speichern zeigt der Gewicht-Chip im Tagebuch den Wert.
- Tests: `e2e/smoke.spec.ts`: „weight sheet starts today …“, „phase 10 … weight stepper“, „several weigh-ins a day …“ anpassen.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - **Abweichung (Produktsinn):** Schritte allein bleiben speicherbar. Vom Schritte-Chip im Tagebuch geöffnet (`openWeight(date, 'steps')`, neu: `UIState.weightFocus`) wird **kein** Gewicht vorbelegt, „Weitere Werte“ ist offen und Schritte haben den Fokus – sonst würde „Speichern“ beim Eintragen von Schritten still eine Wiegung mit dem alten Wert anlegen (Prinzip 3). Der Hauptknopf heißt dann „Speichern“; ist weder Gewicht noch gültige Schrittzahl da, ist er gesperrt und darunter steht „Gib ein Gewicht ein, um zu speichern.“
  - Gesperrt bleibt der Knopf bei leerem Feld oder unter 20 kg (wie verlangt); er sitzt im festen Fuß des Sheets.
  - Vorbelegter Wert wird beim Fokussieren markiert (Tippen ersetzt ihn); die Zeile „Letzter Wert: …“ verschwindet, sobald man ihn ändert.
  - Meldung nach dem Speichern: „Gewicht … · Trend …“, wenn die Trend-Vorschau berechenbar ist, sonst die bisherige „Gewicht … gespeichert“.
  - Körperfett und Schritte haben jetzt die normalen Felder (`field`, Beschriftung darüber), Hinweise darunter mit `role="status"`.
  - Visual-Baselines neu erzeugen.

### R19 – Up next / gewohnte Mahlzeit

- Status: ✅ erledigt (2026-11-11)

- Ziel: Ich sehe, was genau eingetragen wird, bevor ich tippe.
- Abhängig von: R12
- Dateien: `views/foodlog/NextMealCard.tsx`, `store/usualMeal.ts`, `views/DashboardPages.tsx` (Aufrufer der Karte in der Übersicht), `i18n/de.ts`
- Schritte:
  1. Karte: Überschrift `Now {time} · usual at this time` bleibt. Darunter Liste der Bestandteile, je Zeile „Name · Menge“ (`text-body`), höchstens drei Zeilen, bei mehr `btn-text` `+{n} more` → „+{n} weitere“ (klappt auf). Summe in `text-label text-muted`.
  2. Hauptknopf `Log · {time}` → „Eintragen · {time}“ (volle Breite unten). Tap auf die Liste → `openUsualMeal(meal, date)` (Logger mit vorbelegtem Teller).
  3. Alternativen: Überschrift `Or` → „Oder“, darunter Zeilen im Muster der Suche (Name, Menge · kcal, rechts `IconButton` „+“ mit Namen `Log {name} at {time}` → „{name} um {time} eintragen“). Keine Chips.
  4. „✕“ → Meldung `Hidden for {time}` → „Für {time} ausgeblendet“ mit „Rückgängig“ (setzt `nextMealDismissed` zurück).
- Nicht anfassen: `lib/suggestions.ts`, `lib/nextActions.ts`.
- Akzeptanzkriterien: Die Karte nennt jedes Lebensmittel mit Menge. Der Knopf nennt die Uhrzeit. Alternativen sind ≥ 44 px hohe Zeilen. Ausblenden lässt sich rückgängig machen.
- Tests: `e2e/smoke.spec.ts`: „up next: tapping the usual meal opens the logger …“, „phase 10: usual meal …“ anpassen (Test-ID `next-meal` bleibt).
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - Der Aufrufer in der Übersicht ist nicht `DashboardPages.tsx`, sondern `NextActions` in `components/TodayCard.tsx` (kompakte Zeile „Wie üblich um …“ mit „+“). Sie bleibt hier unverändert; „Als Nächstes“ wird in R21 neu gegliedert.
  - Bestandteile: bei „wie gestern“ die gestrigen Einträge mit ihrer Menge, sonst die üblichen Lebensmittel mit üblicher Menge. Die Liste ist ein Knopf („{name} vor dem Eintragen anpassen“), der den Logger mit vorbelegtem Teller bzw. der Detailseite öffnet.
  - Die Karte liegt jetzt auf `surface` (wie die anderen Karten im Tagebuch) statt `surface-2`; das „✕“ ist ein 44-px-`IconButton`.
  - Alternativen tragen direkt ein (mit Rückgängig); der Name nennt die Uhrzeit („{name} um {time} eintragen“).
  - Im Browser-Pane erscheint die Karte mit dem Dev-Seed nicht (Historie endet im Oktober); geprüft per Playwright-Screenshot (dark, sand) und im Test „phase 10“.
  - Schlüssel `{n}× in {d} days` entfernt.
  - Visual-Baselines neu erzeugen.

### R20 – Rezept und eigenes Lebensmittel

- Status: ✅ erledigt (2026-11-11)

- Ziel: Ich lege ein Lebensmittel oder Rezept an, ohne Eingaben zu verlieren, und kann einen Teller als Rezept speichern.
- Abhängig von: R12, R13
- Dateien: `components/drawer/FoodEditor.tsx`, `components/drawer/RecipeBuilder.tsx`, `components/drawer/Plate.tsx`, `components/drawer/CatalogSearch.tsx`, `components/FoodDrawer.tsx`, `store/useUI.ts`, `i18n/de.ts`
- Schritte:
  1. `CustomFoodEditor` wird eine eigene Logger-Unterseite (wie das Rezept): `page`-Ermittlung in `FoodDrawer.tsx:172` um `'food'` erweitern; Kopf „‹ Neues Lebensmittel“ / „‹ Lebensmittel bearbeiten“.
  2. Reihenfolge und Beschriftungen (alle sichtbar über dem Feld): `Name` (Pflicht; vorbelegt aus `drawerEditor.name`), Abschnitt `Nutrition per 100 g` → „Nährwerte pro 100 g“ mit Kalorien, Protein, Fett, Kohlenhydrate (je `NumInput`), einklappbar `Brand, barcode and units` → „Marke, Barcode und Einheiten“ (offen, wenn ein Barcode vorbelegt ist). Pflichtfelder tragen `required` → „erforderlich“ in `text-label text-muted` neben der Beschriftung. Papierkörbe als `IconButton`.
  3. Fuß (fest): `btn` „Abbrechen“ und `btn btn-primary` „Speichern“.
  4. `RecipeBuilder`: Reihenfolge Name, Portionen, Abschnitt Zutaten (mit `btn` `Add ingredients` → „Zutaten hinzufügen“ statt des runden Plus), einklappbar `Weight after cooking and steps` → „Gewicht nach dem Kochen und Schritte“, Nährwerte. Zutaten-Auswahl: `CatalogSearch` im Mehrfach-Modus (Prop `multi`: „+“ wird „✓“ wie im Logger, Auswahl in lokalem Zustand), Fuß `Use {n} ingredients` → „{n} Zutaten übernehmen“.
  5. Unübersetzte Stellen `RecipeBuilder.tsx:185`, `195`, `199`, `209`, `227` über `t(...)`: `No longer in your catalog (removed on save): {list}` → „Nicht mehr im Katalog (wird beim Speichern entfernt): {list}“; `by {brand}` (Schlüssel existiert); `Remove {name}` → „{name} entfernen“; Platzhalter `e.g. Bring water to a boil` → „z. B. Wasser aufkochen“.
  6. Verwerfen-Schutz `[R-03]`: Beide Editoren merken, ob etwas geändert wurde. Zurück/Abbrechen/„✕“ mit Änderungen → Sheet `Discard draft?` → „Entwurf verwerfen?“ mit „Weiter bearbeiten“ (primär) und „Verwerfen“.
  7. Aufgeklappter Teller (R12): dritter Knopf `Save as recipe` → „Als Rezept speichern“ → öffnet `RecipeBuilder` mit den Teller-Zeilen als Zutaten (nur Zeilen mit `food`).
  8. Erklärung `[R-06]`: Ist der Filter „Mahlzeiten“ oder „Rezepte“ gewählt und die Liste leer, `EmptyState`: Mahlzeiten – `A meal is several foods you log together.` → „Eine Mahlzeit sind mehrere Lebensmittel, die du zusammen einträgst.“ / `Save a plate as a meal to see it here.` → „Speichere einen Teller als Mahlzeit, dann erscheint er hier.“; Rezepte – `A recipe is one dish made of ingredients, logged per serving.` → „Ein Rezept ist ein Gericht aus Zutaten, das du pro Portion einträgst.“ mit Knopf „Neues Rezept“.
- Nicht anfassen: `lib/foodLog.ts#buildRecipe`, `explodeRecipe`, `recipeToCustom`.
- Akzeptanzkriterien: Suche „xyz“ ohne Treffer → „„xyz“ als Lebensmittel anlegen“ → Editor mit Name „xyz“. Jedes Feld hat eine sichtbare Beschriftung. Name eintippen und „‹“ → Rückfrage erscheint. Teller mit zwei Lebensmitteln → „Als Rezept speichern“ → Rezept-Editor zeigt beide als Zutaten. Kein englischer Text in der deutschen Oberfläche des Rezept-Editors.
- Tests: `e2e/smoke.spec.ts`: „recipe builder, recipe actions …“, „own units …“ anpassen; neuer Fall „plate can be saved as a recipe“; neuer Fall „editor asks before discarding a draft“.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - Beide Editoren sind eigene Logger-Seiten (`page` `'food'` und `'recipe'`); links oben steht „‹“ (`Sheet back`), der eigene Zurück-Knopf im Editor entfällt. In der Zutaten-Auswahl führt „‹“ zurück zum Rezept.
  - Verwerfen-Schutz: Editoren melden Änderungen über `onDirty` (Vergleich mit dem Stand beim Öffnen). „‹“, „Abbrechen“, Herunterziehen/Hintergrund fragen dann „Entwurf verwerfen?“ (`ConfirmSheet`, „Weiter bearbeiten“ als Hauptknopf). Ein aus dem Teller gestartetes Rezept gilt sofort als Entwurf. Die Zurück-Taste des Geräts schließt ohne Rückfrage (wie in R17).
  - Fuß beider Editoren: „Abbrechen“ (2 Teile) und „Speichern“ bzw. „Rezept erstellen“ (3 Teile), fest unten. Pflichtfelder: „erforderlich“ rechts neben der Beschriftung (Name; im Rezept wie bisher „Required“-Kennzeichen über `Field`).
  - Zutaten-Auswahl: `CatalogSearch` mit `multi` – die ganze Zeile schaltet „+“/„✓“ (`aria-pressed`), Fuß „{n} Zutaten übernehmen“; ausgewählte bleiben über mehrere Suchen erhalten.
  - „Als Rezept speichern“ steht im aufgeklappten Teller als dritter Knopf (volle Breite unter den beiden anderen), gesperrt, wenn nur Schnelleinträge auf dem Teller liegen. Der Teller bleibt danach erhalten.
  - Leere Filter „Mahlzeiten“/„Rezepte“ zeigen die Erklärung als `EmptyState` (Rezepte mit Knopf „Neues Rezept“); der kurze Satz aus R11 („Noch keine Rezepte.“) gilt nur noch mit Suchtext.
  - Nicht mehr benutzte Schlüssel entfernt (u. a. `Custom Food`, `Edit Food`, `Add Ingredient`, `Cancel recipe`, der alte Leerer-Tag-Text aus R10).
  - Visual-Baselines neu erzeugen.

### R21 – Übersicht

- Status: ✅ erledigt (2026-11-11)

- Ziel: Die Übersicht zeigt das Wichtige zuerst und nichts doppelt.
- Abhängig von: R07, R19
- Dateien: `views/Dashboard.tsx`, `views/DashboardPages.tsx`, `components/WeekList.tsx`, `components/BackupReminder.tsx`, `lib/nextActions.ts` (nur neue Aktionsart, siehe Schritt 2), `lib/nextActions.test.ts`, `i18n/de.ts`
- Schritte:
  1. Kopf: Einstellungs-Knopf entfernen (`Dashboard.tsx:169-175`) `[O-05]`.
  2. Backup-Erinnerung `[O-01]`: `<BackupReminder>` aus `Dashboard.tsx:179` und `More.tsx:99` entfernen. In `lib/nextActions.ts` eine Aktionsart `{ kind: 'backup'; daysSince: number | null }` ergänzen, die erscheint, wenn `backupReminder(...)` (`lib/backup.ts`) fällig ist **und** `startDate` mindestens 7 Tage zurückliegt; Test dazu. In „Als Nächstes“ als Zeile: Titel `Back up your data` → „Sichere deine Daten“, Untertitel `Last backup {n} days ago` bzw. `Not backed up yet` → „Noch nie gesichert“, rechts `btn` `Back up` → „Sichern“ (`exportBackupFile()`), Ausblenden über den vorhandenen Mechanismus (`dismissActions`) plus `snoozeUntil`.
  3. Abschnitts-Titel `Up next` → „Als Nächstes“; höchstens drei Zeilen (Reihenfolge: Mahlzeit, Wiegen, Check-in, Backup).
  4. Wochenliste `[O-02]`: Jeder vergangene Tag und heute = eine Zeile (min. 48 px): Wochentag + Datum, Kalorien-Balken (`bg-kcal` auf `bg-track`, Zielmarke), rechts „1.682 / 2.618“. Tap klappt P/F/K dieses Tages auf (`aria-expanded`; vorhandene Öffnen/Schließen-Logik nutzen). Künftige Tage: eine zusammengefasste Zeile `{from}–{to}: target {n} {unit}` → „{from}–{to}: Ziel {n} {unit}“; bei eigenem Programm mit unterschiedlichen Tagen stattdessen je Tag eine Zeile nur mit Zielzahl. Der vorhandene Vorlesetext pro Tag bleibt.
  5. Leere Kacheln `[O-03]`: Energiebilanz ohne Wert → `Log {n} more days to see this` → „Noch {n} Tage eintragen, dann erscheint das hier“ mit n = `max(1, 5 − geloggte Tage der letzten 14)` (zählen mit `hasValidCalories` aus den vorhandenen Helfern; keine Änderung an `lib/expenditure.ts`). Trendgewicht ohne Wert → `Weigh in to start your trend` → „Wiege dich, um den Trend zu starten“.
  6. Energiebilanz-Kachel bekommt `onClick={() => openDetail('expenditure')}` `[O-06]`.
  7. Nährstoffe: vier Kacheln (Protein, Ballaststoffe, Zucker, Makros) statt acht; Rest über „Alle anzeigen“. „Alle anzeigen“ als `btn-text`.
  8. Abschnitt „Mehr“ am Seitenende löschen (`Dashboard.tsx:350-367`) `[O-04]`.
- Nicht anfassen: `lib/weekSummary.ts`, `lib/insights.ts`, `lib/metrics.ts`, Detailseiten.
- Akzeptanzkriterien: Direkt nach dem Laden des Dev-Seeds steht die Tageskarte ganz oben (keine Backup-Karte darüber). Seitenlänge bei 375 px ≤ 2.600 px (`document.documentElement.scrollHeight`) mit Seed-Daten. Wochenliste: sieben oder weniger Zeilen, jede einzeilig. Kein Ziel unter 44 px.
- Tests: `e2e/smoke.spec.ts`: „overview sections: week …“, „week list: swipe pages …; rows open and close“, „backup reminder: shows when never backed up …“ (jetzt in „Als Nächstes“ und erst nach 7 Tagen: Seed-Startdatum im Test entsprechend setzen) anpassen. `lib/nextActions.test.ts` erweitern.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - `lib/nextActions.ts` (wie erlaubt): neue Art `backup`; Reihenfolge jetzt Mahlzeit, Wiegen, Check-in, Backup (vorher Wiegen vor Mahlzeit); höchstens drei. Test ergänzt. `components/BackupReminder.tsx` gelöscht (nicht mehr benutzt).
  - Zeile „Sichere deine Daten“: Knopf „Sichern“ (`exportBackupFile`), Wegwischen blendet für heute aus **und** setzt `backupReminderSnoozedUntil` (wie „Später“ der alten Karte); „Alle erledigt“ blendet nur für heute aus.
  - Wochenliste: der Umschalter „gegessen/übrig“ entfällt (rechts steht immer „gegessen / Ziel“); die dünnen Makro-Linien und die Zeile mit Wochen-Durchschnitten P/F/K entfallen (Durchschnitte stehen im Wochenbericht und auf den Detailseiten). Aufklappen zeigt weiter Kalorien und P/F/K des Tages.
  - **Abweichung für die Seitenlänge ≤ 2.600 px:** Der eigene Abschnitt „Energiebilanz“ (30-Tage-Diagramm, 354 px) ist jetzt eine einklappbare Zeile „Energiebilanz – letzte 30 Tage“ unter den Verläufen (Inhalt unverändert, standardmäßig zu); die Kachel zeigt die Zahl schon. Die vier Verläufe-Kacheln stehen als 2 × 2 (vorher zwei breite Kacheln + zwei halbe), „Schritte“ steht im Raster von „Körper“ (Überschrift „Aktivität“ entfällt). Gemessen: Dev-Daten im Pane 2.600 px; Test-Seed 2.566 px ohne den Wochenbericht (der bis zum Abhaken oben steht und dann 244 px mehr braucht).
  - Leere Kacheln: Energiebilanz „Noch {n} Tage eintragen …“ mit n = max(1, 5 − Tage mit gültigen Kalorien der letzten 14), Trendgewicht „Wiege dich, um den Trend zu starten“.
  - Deutsch: `Up next` → „Als Nächstes“.
  - Visual-Baselines neu erzeugen.

### R22 – Plan und Check-in

- Status: ✅ erledigt (2026-11-11)

- Ziel: Ein Weg zum Check-in, ein Weg zum Ziel, und ich sehe vorher und nachher.
- Abhängig von: R06, R07
- Dateien: `views/Strategy.tsx`, `views/strategy/CheckInSheet.tsx`, `views/strategy/ProgramSheet.tsx`, `views/strategy/GoalSheet.tsx`, `views/strategy/shared.tsx`, neu `views/strategy/DietBreakSheet.tsx`, `store/useUI.ts` (`SheetKind` um `'dietbreak'`), `App.tsx`, `i18n/de.ts`
- Schritte:
  1. `CheckInStrip`: Text und rechts immer ein Knopf: fällig → `btn btn-primary` `Start check-in` → „Check-in starten“; nicht fällig → `btn-text` `Check in early` → „Vorzeitig ausführen“. Die Textlinks `Strategy.tsx:79-88` löschen.
  2. Karte „Tagesziele“ (Titel `Daily targets`; ersetzt „Adaptiver Plan“): Untertitel `Since {date}` → „Seit {date}“ bzw. `Estimate until your first check-in` → „Schätzung bis zum ersten Check-in“. Ohne `settings.program`: eine Zeile mit vier Werten (`text-value` + Etikett): kcal · Protein · Fett · Kohlenhydrate. Mit Programm: `ProgramBars` wie bisher. Ein Knopf `Adjust` → „Anpassen“ (`openSheet('program')`). „Ziele aktualisieren“ löschen.
  3. Ziel-Karte: ein Knopf `Change goal` → „Ziel ändern“ (statt zwei). Die doppelte Spalte „Rate / Woche“ behält ihre zwei Werte, das zweite Etikett wird `% of body weight / week` → „% Körpergewicht / Woche“.
  4. Diet Break `[P-07]`: Zeile in der Ziel-Karte `ListRow` `Take a diet break …` → „Pause einlegen …“ (nur bei Rate ≠ 0) → `DietBreakSheet`: Dauer als `Segmented` 1–4 Wochen; Vorschau `Maintenance until {date}: {kcal} {unit}` → „Erhaltung bis {date}: {kcal} {unit}“ (kcal aus `computeCoachedTargets` mit Rate 0, wie im Check-in berechnet); Hauptknopf `Start break` → „Pause starten“ ruft in **einem** `undoable`: `startDietBreak(weeks, today)` und `checkIn(today)`. Läuft eine Pause: `Notice` mit Text wie heute und `btn` `End break` → „Pause beenden“ (ruft `endDietBreak()` und `checkIn(today)` in einem `undoable`).
  5. `CheckInSheet`: Titel `Check-in`. Überschrift: alle vier Änderungen 0 → `Your targets stay the same` → „Deine Ziele bleiben gleich“, sonst `New daily targets` → „Neue Tagesziele“. Tabelle mit vier Zeilen (Kalorien, Protein, Fett, Kohlenhydrate): Spalten „bisher“, „neu“, Differenz mit Vorzeichen (`signed`) in `muted`; beim ersten Check-in fehlt „bisher“. `ProgramBars` nur bei eigenem Programm. Begründung (`data-testid="checkin-why"`) und „Grundlage“ bleiben. Abschnitt „Wie geht es weiter?“ auf einen Satz kürzen: `Next check-in in 7 days.` → „Nächster Check-in in 7 Tagen.“ Knöpfe: `Apply` → „Übernehmen“ (primär), `Keep current targets` → „Bisherige Ziele behalten“ (`btn`, nur wenn es bisherige gibt). Kein Ausrufezeichen.
  6. `ProgramSheet` `[P-06]`: Schieber und Wochentags-Wahl arbeiten auf lokalem Zustand; Fuß: `Apply and review check-in` → „Übernehmen und Check-in ansehen“ (schreibt die Einstellungen, öffnet `checkin`). Schließen ohne Übernehmen verwirft (mit Rückfrage wie R17 Schritt 5, wenn geändert). Manuelle Ziele: lokaler Zustand, Knopf „Speichern“, Meldung mit Rückgängig.
  7. Diagramm-Säulen (`shared.tsx#ProgramBars`): Texte in den Säulen über `text-on-…`-Tokens (unverändert); Kalorien-Pille oben wird Text in `text-label font-semibold` ohne Füllung.
- Nicht anfassen: `lib/checkIn.ts`, `lib/coachedProgram.ts`, `lib/program.ts`, `lib/goalPlan.ts`, `lib/coaching.ts`; Store-Aktionen `checkIn`, `declineCheckIn`, `startDietBreak`, `endDietBreak` (nur aufrufen).
- Akzeptanzkriterien: Auf dem Plan-Bildschirm gibt es genau einen Knopf, der den Check-in öffnet, und genau einen, der das Ziel-Sheet öffnet. Ohne eigenes Programm stehen die Tagesziele in einer Zeile (keine 7 Säulen). Check-in ohne Änderung zeigt „Deine Ziele bleiben gleich“. „Übernehmen“ → „Rückgängig“ stellt die alten Ziele her. „Pause starten“ setzt sofort Erhaltungsziele.
- Tests: `e2e/smoke.spec.ts`: „existing history: … strategy“, „custom program … diet break“ (Test-ID `diet-break` bleibt am Notice), „weight sheet …; goal editor; program update“, „repo-analysis features … manual targets“, „goal card names the goal once …“ anpassen. `store/useStore.test.ts` unverändert grün.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - Einziger Check-in-Einstieg ist der Streifen: fällig → „Check-in starten“, sonst `btn-text` „Vorzeitig ausführen“. Einziger Ziel-Einstieg: „Ziel ändern“ (ohne Ziel: „Ziel festlegen“).
  - Tagesziele ohne eigenes Programm: eine Zeile mit vier Werten (`data-testid="daily-targets"`); mit Programm weiter `ProgramBars`, dort die Kalorien als Text (`text-label font-semibold`) statt gefüllter Pille.
  - Diet Break: neues `DietBreakSheet` (`SheetKind 'dietbreak'`, lazy wie die anderen Plan-Sheets). Das Enddatum der Vorschau kommt aus `startDietBreak` (`lib/program.ts`, nur gelesen), die Erhaltungs-Kalorien aus `computeCoachedTargets` mit Rate 0 (gleiche Eingaben wie der Check-in). „Pause starten“ und „Pause beenden“ rufen jeweils die Store-Aktion **und** `checkIn(today)` in einem `undoable`.
  - Check-in-Sheet: Tabelle „bisher / neu / Änderung“ (Wochen-Durchschnitte, gerundet; Differenz neutral in `muted`, „±0“ bei gleich); beim ersten Check-in nur „neu“. „Deine Ziele bleiben gleich“, wenn alle vier Differenzen 0 sind. Knöpfe im festen Fuß: „Bisherige Ziele behalten“ (2 Teile) und „Übernehmen“ (3 Teile).
  - Programm-Sheet: Modus (Coach/Manuell), Schieber, Wochentage und manuelle Werte sind ein Entwurf. Coach-Modus: „Übernehmen und Check-in ansehen“ schreibt die Einstellungen (und entfernt manuelle Ziele) und öffnet den Check-in. Manuell: „Speichern“ mit Rückgängig. Schließen mit Änderungen fragt „Änderungen verwerfen?“. Manuelle Felder sind jetzt normale `NumInput`-Felder (vorher speicherten sie beim Verlassen).
  - Zweites Raten-Etikett „% Körpergewicht / Woche“.
  - 24 nicht mehr benutzte Schlüssel entfernt (alter Check-in-Text „Programm-Update“, „Was ändert sich?“-Zeilen, Diet-Break-Hinweise, Plan-Links; dazu `Select {name}`, `Edit {name}`, `Water` aus R16).
  - Visual-Baselines neu erzeugen.

### R23 – Mehr und Einstellungen

- Status: ✅ erledigt (2026-11-11)

- Ziel: Ich finde jede Einstellung über eine klare Gruppe, und nichts Zerstörendes passiert ohne Rückweg.
- Abhängig von: R07, R21
- Dateien: `views/More.tsx`, `views/Settings.tsx`, `components/icons.tsx`, neu `components/ConfirmSheet.tsx`, `store/useUI.ts` (`MorePage` um `'appearance' | 'units'`), `i18n/de.ts`
- Schritte:
  1. Seite „Mehr“ nach der Tabelle in 3.14 gliedern: vier Gruppen mit Überschrift (`App`, `Your data` → „Deine Daten“, `Connections` → „Verbindungen“, `Advanced` → „Für Fortgeschrittene“), jede eine Karte aus `ListRow`. Zeilen zeigen rechts den aktuellen Wert (z. B. „Sand“, „Deutsch“, „kcal · kg“).
  2. Neue Unterseite „Darstellung“: Option „Automatisch“ (folgt dem System, klassisch), „Marke automatisch“, darunter vier Vorschau-Kacheln (2 × 2): je ein Mini-Bild aus drei Flächen in den festen Theme-Farben. Die Farben dafür kommen aus einem `data-theme`-Attribut auf der Kachel selbst (`<div data-theme="sand">` mit `bg-bg`, `bg-surface`, `bg-accent`) – dafür in `index.css` die Selektoren `:root[data-theme="x"]` zu `:root[data-theme="x"], [data-theme="x"]` erweitern (light, navy, sand) und einen Block `[data-theme="dark"]` mit den Werten des `@theme`-Blocks ergänzen. Gewählte Kachel: `chip-selected`-Rand und Haken.
  3. Neue Unterseite „Einheiten“: `Segmented` Energie (kcal | kJ), `Segmented` Maße (Metrisch | Imperial).
  4. Zeile „Zahleneingabe“ mit Untertitel `The app’s own number pad, or your phone’s keyboard` → „Eigener Ziffernblock der App oder die Tastatur deines Handys“; als `Segmented` in der Zeile.
  5. Eigene Symbole je Zeile: Sync `IconSync` (neu), Algorithmus `IconSliders`, Gerät `IconPhone` (neu), Backup `IconArchive` (neu), Erinnerungen `IconBell` (neu); im Stil aus R03.
  6. `ConfirmSheet({ title, text, confirmLabel, onConfirm })`: `Sheet size="auto"` mit `Notice`, `btn` „Abbrechen“ und `btn btn-primary` mit eindeutigem Verb. Die drei `confirm()`-Aufrufe (`Settings.tsx:177`, `191`, `861`) ersetzen. „Ersetzen“ beim Import und „Dev-Seed laden“ laufen über `undoable`. „Alle lokalen Daten löschen“: vorher wird automatisch `saveBackupLocally()` versucht; Text `A backup file is saved first. This cannot be undone inside the app.` → „Vorher wird eine Backup-Datei gespeichert. In der App lässt sich das nicht rückgängig machen.“; Verb `Delete everything on this device` → „Alles auf diesem Gerät löschen“.
  7. Algorithmus `[M-04]`: Beschriftungen Klartext zuerst, Symbol in Klammern: `Tissue energy density (ρ)` → „Energiedichte des Gewebes (ρ)“, `Window in days` → „Fenster in Tagen“, `Learning rate at the start (β)` → „Lernrate am Anfang (β)“, `Learning rate later (β)` → „Lernrate später (β)“, `Largest change per day` → „Größte Änderung pro Tag“, `Energy per step (γ)` → „Energie pro Schritt (γ)“, `Baseline steps` → „Basis-Schritte“; übrige Felder sinngemäß. Oben `Notice`: `These values steer how your expenditure is estimated. The defaults are tested; change them only if you know why.` → „Diese Werte steuern, wie dein Verbrauch geschätzt wird. Die Vorgaben sind getestet; ändere sie nur, wenn du weißt, warum.“ Unten `btn` `Reset to defaults` → „Auf Standard zurücksetzen“ (über `undoable`).
  8. Felder, die beim Verlassen speichern (`[M-06]`: Wasserziel, Algorithmus): bei Erfolg 1,5 s lang `Saved` → „Gespeichert“ in `text-label text-muted` am Feld; bei ungültigem Wert der erlaubte Bereich als Hinweis am Feld.
  9. Import-Untertitel (Annahme F-1): `CSV exports of common tracking apps and compatible spreadsheets` → „CSV-Exporte gängiger Tracking-Apps und kompatible Tabellen“ in `More.tsx:30`.
- Nicht anfassen: Parameterwerte und -namen im Store (`settings.*`), `lib/expenditure.ts`, Sync-Logik, Health-Connect-Logik.
- Akzeptanzkriterien: „Darstellung“ und „Sprache“ stehen in der ersten Gruppe. Theme-Wechsel über eine Kachel wirkt sofort. Im Code kommt `confirm(` nicht mehr vor. Jede Zeile der Seite hat ein anderes Symbol. Algorithmus-Seite hat „Auf Standard zurücksetzen“.
- Tests: `e2e/smoke.spec.ts`: „German … language switch“, „imperial units … switch back to metric in More“, „kJ: every energy number follows the unit“, „uncaught errors land in the local error log“, „spreadsheet import … merge“ (Bestätigung jetzt über Sheet statt `page.on('dialog')`) anpassen.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - Gruppen „App“ (Darstellung, Sprache, Einheiten, Zahleneingabe, Wasser), „Deine Daten“, „Verbindungen“, „Für Fortgeschrittene“. Sprache bleibt ein Auswahlfeld in der Zeile (4.4: einzige erlaubte `select`-Stelle), Zahleneingabe ist ein `Segmented` unter der Zeile, Wasser ein Schalter mit Zielfeld darunter.
  - Neue Symbole `IconSync`, `IconPhone`, `IconArchive`, `IconBell`, dazu `IconPalette` (Darstellung), `IconGlobe` (Sprache), `IconKeypad` (Zahleneingabe), damit jede Zeile ein eigenes hat.
  - Darstellung: „Automatisch“ und „Marke · automatisch“ als `OptionTile`, darunter vier Vorschau-Kacheln mit `data-theme` an der Kachel. `index.css`: Selektoren von light, navy, sand um `[data-theme="x"]` erweitert, neuer Block `[data-theme="dark"]` mit den Farb-Tokens des `@theme`-Blocks. Kontrast-Test grün.
  - `ConfirmSheet` (aus R17) ersetzt alle drei `confirm()`: „Alles ersetzen“ (Import, dann `undoable` wie bisher), „Dev-Seed laden“ (vorher `checkpoint()`, Meldung mit „Rückgängig“ – `loadDevSeed` ist asynchron, daher nicht über `undoable`), „Alle Daten löschen“ (vorher `saveBackupLocally()`, Fehler dabei brechen nicht ab).
  - Algorithmus: Klartext-Namen, `Notice` oben, „Auf Standard zurücksetzen“ immer sichtbar (gesperrt, wenn nichts geändert ist) mit Rückgängig. Felder prüfen den erlaubten Bereich (aus der vorhandenen Tabelle) und zeigen „Zwischen … und …“ bzw. 1,5 s „Gespeichert“ (`components/useFieldNote.tsx`, auch fürs Wasserziel).
  - Nachtrag zu R21: Die Seitenlänge der Übersicht hängt vom Wochentag ab (jeder vergangene Tag ist eine Zeile). Der Test misst deshalb an einem festen Mittwoch (wie die Messung im Plan); an einem Sonntag ist die Seite mit Test-Seed etwa 100 px länger.
  - 20 nicht mehr benutzte Schlüssel entfernt (alte Theme-/Einheiten-Auswahlen, Algorithmus-Kürzel, `confirm`-Texte, `Settings`).
  - Visual-Baselines neu erzeugen.

### R24 – Import und Backup

- Status: ✅ erledigt (2026-11-12)

- Ziel: Vor jedem Import sehe ich, was passieren wird, und kann es zurücknehmen.
- Abhängig von: R23
- Dateien: `views/Settings.tsx` (`TrackerImport`, `Backup`), `views/Onboarding.tsx` (nur der Aufruf), `i18n/de.ts`
- Schritte:
  1. Vor der Dateiwahl eine Liste `What is recognised` → „Was erkannt wird“: Gewicht und Tageswerte, Essens-Einträge, Lebensmittel-Katalog – je mit einem Satz.
  2. Nach der Dateiwahl immer eine Vorschau-Karte (auch beim ersten Import): Zeitraum, Anzahl Tage, Einträge, Lebensmittel; übersprungene Zeilen mit Grund (aus dem vorhandenen Import-Ergebnis; wenn `lib/importer.ts` den Grund nicht liefert, nur die Anzahl zeigen – `lib/` nicht ändern).
  3. Knöpfe: `Merge` → „Zusammenführen“ (primär; beim ersten Import heißt er `Import` → „Importieren“), `Replace everything` → „Alles ersetzen“ (`btn`, über `ConfirmSheet` und `undoable`).
  4. Während des Lesens: `Reading file {i} of {n} …` → „Lese Datei {i} von {n} …“ (`role="status"`), Knöpfe gesperrt.
  5. Ergebnis: `Notice` `{days} days, {entries} entries and {foods} foods imported.` → „{days} Tage, {entries} Einträge und {foods} Lebensmittel importiert.“ mit `btn` `Open journal` → „Zum Tagebuch“.
  6. Fehler: `Notice` mit Klartext (Text aus R09 Schritt 6) und „Details“.
  7. Backup laden: Vorschau `Backup from {date}: {days} days, {entries} entries.` → „Backup vom {date}: {days} Tage, {entries} Einträge.“ und Knopf `Restore` → „Wiederherstellen“ (über `ConfirmSheet`, wenn schon Daten da sind; über `undoable`).
- Nicht anfassen: `lib/importer.ts`, `lib/trackerImport.ts`, `lib/importMerge.ts`, `lib/backup.ts`, `lib/opengym*.ts`.
- Akzeptanzkriterien: Datei wählen → es wird noch nichts geschrieben, die Vorschau nennt Zeitraum und Anzahlen. „Alles ersetzen“ → Rückfrage → danach Meldung mit „Rückgängig“, die den alten Stand herstellt.
- Tests: `e2e/smoke.spec.ts`: „spreadsheet import: preview, then merge …“, „first start: restore a backup file“, „OpenGym import …“ (unverändertes Verhalten prüfen), „health data CSV import …“ anpassen.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - Vorschau immer, auch beim ersten Import: ohne vorhandene Daten zeigt sie die Zahlen aus dem Import-Ergebnis (`meta`), der Hauptknopf heißt dann „Importieren“ und „Alles ersetzen“ entfällt (es gibt nichts zu ersetzen).
  - Übersprungene Zeilen: `lib/importer.ts` liefert weder Gründe noch eine Anzahl. Angezeigt wird nur, was das Ergebnis hergibt: der Abschnitt vor `cutoffDate` („Einzelne frühe Zeilen vor dem … werden weggelassen.“).
  - Fortschritt „Lese Datei {i} von {n} …“: die Dateien werden nacheinander eingelesen (Fortschritt), dann gemeinsam an `parseTrackerFiles` übergeben (sie gehören zu einem Export); der Datei-Knopf ist währenddessen gesperrt.
  - Ergebnis als `Notice` mit „Zum Tagebuch“; Fehler mit dem Klartext aus R09 und einklappbaren „Details“.
  - Backup laden: Vorschau „Backup vom …“ aus der Datei selbst (Zeitstempel, Anzahl Tage und Einträge). Hauptknopf „Wiederherstellen“ (mit Rückfrage über `ConfirmSheet`, wenn schon Daten da sind; `undoable`). **Abweichung:** „Mit diesem Gerät zusammenführen“ bleibt als Zweitknopf erhalten, weil es der Weg zum Umziehen zwischen Geräten ist.
  - Onboarding (nur der Aufruf): die Import-Karte ist jetzt dieselbe `TrackerImport`-Ansicht wie unter „Mehr“ (mit Vorschau statt sofortigem Schreiben). Der Neuaufbau des Onboardings folgt in R25.
  - Nicht mehr benutzte Schlüssel entfernt (alte Ergebnis- und Knopftexte).
  - Visual-Baselines neu erzeugen.

### R25 – Onboarding in fünf Schritten

- Status: ✅ erledigt (2026-11-12)

- Ziel: Ich verstehe beim Start, was ich eingebe und was dabei herauskommt.
- Abhängig von: R08, R24
- Dateien: `views/Onboarding.tsx`, `components/Intro.tsx` (löschen), `App.tsx`, `lib/appState.ts` (nur: `introSeen` nicht mehr auf `false` setzen, Zeile 220), `i18n/de.ts`
- Schritte:
  1. Zustand `step: 0…4`, Eingaben in einem Objekt, das über alle Schritte erhalten bleibt. Kopf jedes Schritts: `IconButton` „‹“ (ab Schritt 1), Fortschritt als fünf Segmente (`bg-text` / `bg-track`, `aria-label` `Step {n} of 5` → „Schritt {n} von 5“). Fuß: Hauptknopf `Next` → „Weiter“ (fest unten, `pb-safe`), gesperrt mit sichtbarem Grund.
  2. Schritt 0 „Willkommen“: Titel `openMacro`, Satz `Your data stays on this device.` → „Deine Daten bleiben auf diesem Gerät.“, drei `ListRow`: `Start fresh` → „Neu starten“ (→ Schritt 1), `Import data` → „Daten importieren“ (öffnet die Import-Ansicht aus R24), `Restore a backup` → „Backup laden“; lokal zusätzlich „Lokalen Dev-Seed laden“. Sprache oben rechts.
  3. Schritt 1 „Über dich“ (`About you`): Geschlecht (`OptionTile` × 2), Einheiten (`Segmented`), Alter, Größe, Gewicht – ein Feld pro Zeile (`NumInput`, Höhe 48 px). Fehler am Feld (`role="alert"`): `Age between 14 and 100` → „Alter zwischen 14 und 100“ usw. (Grenzen aus `Onboarding.tsx:74-83`).
  4. Schritt 2 „Alltag“ (`Daily life`): fünf `OptionTile` für Aktivität, je Titel + Beispiel (vorhandene Texte `ACTIVITY_LABELS` aufteilen in Titel und Klammerinhalt).
  5. Schritt 3 „Ziel“ (`Goal`): drei `OptionTile` (Abnehmen, Halten, Zunehmen); bei Abnehmen/Zunehmen Schieber Rate (Grenzen und Schritt aus `GOALS` in `lib/checkIn.ts`, Anzeige in % und kg pro Woche) und optional `Goal weight (optional)` → „Zielgewicht (optional)“.
  6. Schritt 4 „Dein Start“ (`Your start`): Karte mit `Estimated expenditure` → „Geschätzter Verbrauch“ (`initialExpenditure`) und den vier Tageszielen (`computeCoachedTargets` mit den Standardwerten `proteinGPerKg`, `fatCalorieShare` aus den Standard-Einstellungen); Satz `The first weeks are an estimate. It gets more accurate with every day you log.` → „Die ersten Wochen sind eine Schätzung. Sie wird mit jedem eingetragenen Tag genauer.“; Hauptknopf `Let’s go` → „Los geht’s“ → `completeOnboarding(...)`; wurde ein Zielgewicht eingegeben, danach `editGoal({ goalWeight })`.
  7. `Intro` entfernen (Datei, Einbindung `App.tsx:217`, Texte in `de.ts`). `introSeen` bleibt im Typ, wird aber nicht mehr gelesen. Die Erklärung „Trendgewicht“ erscheint als `Notice` im Gewicht-Sheet, solange weniger als drei Wiegungen existieren: `Your scale weight jumps around. The trend smooths it – that is the number to watch.` → „Dein Waagengewicht schwankt. Der Trend glättet es – auf diese Zahl kommt es an.“
  8. `App.tsx:165-167`: Abhängigkeit um `initialized` erweitern (`[ON-04]`).
  9. Import-Text (Annahme F-1): wie R23 Schritt 9, in `Onboarding.tsx:268-271`.
- Nicht anfassen: `completeOnboarding`, `initFromOnboarding`, `lib/coachedProgram.ts`; die Mifflin-Formel.
- Akzeptanzkriterien: Jeder Schritt passt bei 375 × 812 ohne Scrollen (Schritt 1 darf scrollen, wenn der Ziffernblock offen ist). „Zurück“ behält Eingaben. Schritt 4 zeigt vier Tagesziele, die nach „Los geht’s“ genau so im Plan stehen. Nach dem Start steht das Tagebuch am Seitenanfang mit dem Leerzustand aus R16. Das Wort „Mifflin“ kommt in der Oberfläche nicht mehr vor.
- Tests: `e2e/smoke.spec.ts`: „new user: onboarding and every tab“, „imperial units: onboarding in ft/in and lb …“, „first start: restore a backup file“ auf die Schritte umstellen (Test-ID `onboarding-hint` am gesperrten Hauptknopf-Grund behalten). `e2e/fixtures.ts`: falls die Seed-Funktion `introSeen` setzt, bleibt das unschädlich.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - Schritt 0 (Willkommen) zählt im Fortschritt mit: Schritt 1 „Über dich“ zeigt „Schritt 2 von 5“. Die Fortschrittsleiste steht ab Schritt 1 (auf dem Willkommens-Bildschirm stehen die drei Wege).
  - „Daten importieren“ öffnet die Import-Ansicht aus R24 im Onboarding (mit „‹“ zurück); „Backup laden“ ist eine Zeile, die die Dateiauswahl öffnet (Backup wird wie bisher direkt eingelesen – Vorschau gibt es unter „Mehr → Backup“).
  - Fehlertexte am Feld: „Alter zwischen 14 und 100“, „Größe zwischen …“, „Gewicht zwischen …“ (Grenzen wie bisher); der gesperrte „Weiter“-Knopf nennt darunter den Grund (`onboarding-hint`).
  - Ziel: drei `OptionTile`, Tempo-Schieber mit Grenzen/Schritt aus `GOALS` (`lib/checkIn.ts`, gelesen), Anzeige in % und kg (bzw. lb) pro Woche; Zielgewicht optional, wird nach dem Start über `editGoal` gesetzt (nur bei Rate ≠ 0).
  - „Dein Start“ rechnet mit `initialExpenditure` und `computeCoachedTargets` (Standard-Protein und -Fettanteil aus `DEFAULT_SETTINGS`); der Test prüft, dass die vier Werte danach genau so im Plan stehen.
  - Erklär-Karten entfernt (`components/Intro.tsx`, Einbindung, 16 Texte); `introSeen` bleibt im Typ, `initFromOnboarding` setzt es nicht mehr. Der Trend-Hinweis steht im Gewicht-Sheet, solange es weniger als drei Wiegungen gibt. `i18n.test.ts` prüft Platzhalter jetzt an „Lese Datei {i} von {n} …“ statt am entfernten „Karte {n} von {total}“.
  - Jeder Schritt passt bei 375 × 812 ohne Scrollen (gemessen in dark und sand: Seitenhöhe 812 px). Nach „Los geht’s“ steht das Tagebuch am Anfang mit dem Leerzustand.
  - Visual-Baselines neu erzeugen.

### R26 – Automatische Prüfung der Trefferflächen und Namen

- Status: ✅ erledigt (2026-11-12)

- Ziel: Kein Bedienelement ist kleiner als 44 px oder ohne Namen – und das bleibt so.
- Abhängig von: R10–R25
- Dateien: `frontend/e2e/a11y.spec.ts`, ggf. einzelne Komponenten
- Schritte:
  1. Hilfsfunktion `smallTargets(page)`: sammelt alle sichtbaren `button, a[href], select, input:not([type=hidden]), [role=radio], [role=switch], [role=tab]`; Größe = Element-Rechteck, bei Klasse `hit-44` mindestens 44; meldet alles unter 44 × 44. Ausnahme: Elemente in Fließtext (`a` innerhalb von `p`).
  2. Hilfsfunktion `unnamed(page)`: dieselben Elemente ohne zugänglichen Namen (`aria-label`, `aria-labelledby`, Textinhalt, zugehöriges `label`).
  3. Beide Prüfungen in dark bei 375 × 812 für: Tagebuch (leer und mit Einträgen), Logger (Suche, Ergebnis, Detail, Teller, Scan, Schnelleintrag, „Wann?“), Eintrag bearbeiten, „Wohin?“, Gewicht, Übersicht, eine Detailseite, Plan, Check-in, Ziel, Programm, Mehr, Darstellung, Algorithmus, Onboarding Schritte 0–4.
  4. Funde in den Komponenten beheben (sichtbare Größe erhöhen oder `hit-44`; Namen ergänzen).
- Nicht anfassen: Die Prüfung nicht durch Ausnahmelisten grün machen; Ausnahmen nur für Fließtext-Links.
- Akzeptanzkriterien: Beide Listen sind in allen genannten Zuständen leer.
- Tests: neuer Block „targets and names“ in `e2e/a11y.spec.ts`.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - Prüfung in drei Tests (Tagebuch/Logger/Eintrag/Gewicht; Übersicht/Detail/Plan/Mehr; Onboarding 0–4 und leeres Tagebuch), Viewport 375 × 812, dark. Elemente hinter einem offenen Sheet (`inert`/`aria-hidden`) werden im eigenen Zustand geprüft, nicht doppelt. Der Name wird wie im Plan bestimmt (`aria-label`, `aria-labelledby`, Textinhalt, `label`), zusätzlich `title` und `alt` als Rückfall.
  - Funde und Behebung: Tageskarte (Tageszeile `hit-44`, Kartenknopf `min-h-11`), „Gewicht eintragen“ in „Als Nächstes“ (`min-h-11`), Wochen-Datum (`hit-44`), Zurück auf Detailseiten (44 px), Felder im Ziel-Sheet, `AmountField` und Gewicht-Sheet (Eingabe selbst 44 px hoch statt nur der umgebende Rahmen), Schieber (`input[type=range]` global `min-height: 44px`).
  - Unbenannte Elemente gab es keine.
  - Visual-Baselines neu erzeugen.

### R27 – Kleine Einstellungen: Scans auf den Teller, automatische Online-Suche, Schnelleintrag als Lebensmittel

- Status: ✅ erledigt (2026-11-12)

- Ziel: Wer es schneller mag, kann zwei Abkürzungen einschalten.
- Abhängig von: R15, R23
- Dateien: `lib/appState.ts` (`Settings`, `DEVICE_LOCAL_SETTINGS`), `views/More.tsx`, `components/FoodDrawer.tsx`, `components/drawer/CatalogSearch.tsx`, `components/Sheets.tsx` bzw. das Eintrag-Sheet aus R17, `i18n/de.ts`
- Schritte:
  1. `Settings`: `scanToPlate?: boolean`, `autoOnlineSearch?: boolean` (beide geräte-lokal: in `DEVICE_LOCAL_SETTINGS` aufnehmen; fehlend = aus).
  2. „Mehr → App“: neue Unterseite `Logging` → „Eintragen“ mit zwei `Switch`-Zeilen: `Put scans straight on the plate` → „Scans direkt auf den Teller“ (Untertitel `For scanning several products in a row` → „Zum Scannen mehrerer Produkte hintereinander“); `Search online automatically` → „Automatisch online suchen“ (Untertitel `When your catalog finds nothing. Sends your search text to Open Food Facts.` → „Wenn dein Katalog nichts findet. Sendet deinen Suchtext an Open Food Facts.“).
  3. `scanToPlate`: Treffer → `addToPlate(food)`, Meldung `{name} is on the plate` → „{name} liegt auf dem Teller“ mit „Rückgängig“, Scanner läuft weiter.
  4. `autoOnlineSearch`: bei Suchtext ≥ 3 Zeichen, 0 lokalen Treffern und online nach 600 ms `searchOnline()` (ein laufender Timer wird bei jeder Eingabe neu gestartet; höchstens eine Anfrage pro Suchtext).
  5. Eintrag-Sheet für Einträge ohne Lebensmittel (R17 Schritt 4): Menüpunkt `Save as a food` → „Als Lebensmittel speichern“ öffnet den Editor (R20) vorbelegt mit Name und – wenn der Eintrag ein Gewicht hat – auf 100 g umgerechneten Werten; ohne Gewicht mit einer Einheit „Portion = 100 g“ und den Werten des Eintrags.
- Nicht anfassen: `lib/openFoodFacts.ts`; Sync-Zusammenführung (`lib/syncMerge.ts`) außer über `DEVICE_LOCAL_SETTINGS`.
- Akzeptanzkriterien: Beide Schalter sind aus, bis man sie einschaltet. Mit „Scans direkt auf den Teller“ bleibt nach einem Treffer der Scanner offen und der Teller-Fuß zählt hoch. Mit automatischer Suche und Suchtext ohne lokalen Treffer erscheinen Online-Ergebnisse ohne Tap; offline passiert nichts.
- Tests: `e2e/smoke.spec.ts`: neuer Fall „scan to plate setting“, neuer Fall „auto online search fires once per query“ (Open Food Facts per `page.route` bedienen). `lib/appState.test.ts`: die zwei neuen Schlüssel sind geräte-lokal.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - Unterseite „Eintragen“ in der Gruppe „App“ (zwischen „Zahleneingabe“ und „Wasser“) mit Zahnrad-Symbol: Das vorgesehene freie Symbol `IconRocket` ist zeichengleich mit dem Blitz von „Schnelleintrag“; das Zahnrad ist seit R23 sonst unbenutzt (eine Bedeutung je Symbol).
  - Scan auf den Teller: Rückgängig nimmt genau diese Teller-Zeile wieder herunter (der Teller liegt im UI-Zustand, nicht im Store, daher nicht über `undoable`). `addToPlate` gibt dafür den Schlüssel der neuen Zeile zurück.
  - Automatische Suche: höchstens eine Anfrage pro Suchtext und Sitzung des Loggers (gemerkte Suchtexte); Filter „Alle“ ist Voraussetzung, wie beim Knopf.
  - „Als Lebensmittel speichern“ steht nur im Eintrag-Sheet (Einträge ohne Lebensmittel), Symbol `IconBox` wie „In eigenes Lebensmittel umwandeln“. Der Editor bekommt dafür die allgemeine Vorbelegung `prefill` (`FoodPrefill` in `store/useUI.ts`), die R34 wiederverwendet; vorbelegte Werte zählen als ungespeichert (Schließen fragt nach). Der Standardname „Quick Add“ wird nicht übernommen (Feld bleibt leer). Hat der Eintrag eine Einheit mit Gewicht (z. B. „Scheibe“), wird sie als Einheit übernommen.
  - Zusätzlicher E2E-Fall „a quick entry can be saved as a food“.
  - Visual-Baselines neu erzeugen.

### R28 – Dokumentation und Schlussprüfung der Oberfläche

- Ziel: `CLAUDE.md` beschreibt die App so, wie sie jetzt ist.
- Abhängig von: R01–R27
- Dateien: `CLAUDE.md`, `Revamp_Planung.md`, `docs/FEEDBACK_PLAN.md` (nur Statuszeile)
- Schritte:
  1. `CLAUDE.md` Abschnitt 4 aktualisieren: Designsystem-Name „Pflaume auf Sand“; Rollenfarben (Aktion / Auswahl / Messwert, Kalorien neutral, kein Rot); Navigation („+“ öffnet den Logger direkt; langes Drücken = Schnellmenü); Tagebuch (kleiner Kopf, Tageswerte, keine Leiste unten); Logger (Suchzustand, Chips, Scan im Suchfeld, Teller-Regel, Zeit-Chip); Plan (ein Check-in-Einstieg, Tagesziele); Mehr (vier Gruppen). Neue Dateien nennen (`components/ui/*`, `components/AmountField.tsx`, `components/TargetSheet.tsx`, `views/foodlog/DayValues.tsx`).
  2. In `Revamp_Planung.md` jede erledigte Aufgabe mit „✅ erledigt (Datum)“ markieren und alle Umsetzungsnotizen prüfen.
  3. Gesamtdurchlauf: alle Flows aus Abschnitt 3 einmal in dark und sand durchtippen; Tap-Zahlen aus der Tabelle in 3.0 nachzählen; Abweichungen als Umsetzungsnotiz.
  4. `npm run size` ausführen; Überschreitungen beheben oder vermerken.
- Nicht anfassen: Mathematik-Abschnitte in `CLAUDE.md` (Abschnitt 2 dort).
- Akzeptanzkriterien: `CLAUDE.md` nennt weder „Glut auf Tinte“ noch die Tagebuch-Leiste noch die Logger-Tabs. Die Tap-Zahlen der Tabelle in 3.0 („Soll“) stimmen.
- Tests: keine neuen; alle Suiten grün.
- Prüfen: Standardprüfung (7.0) plus `npm run size`.
- Status: ✅ erledigt (2026-11-12)
- Umsetzungsnotiz:
  - `CLAUDE.md` Abschnitt 4 neu (Pflaume auf Sand, Rollenfarben, Bausteine, Rückgängig, Navigation, Tagebuch, Logger mit Speicherregel, Plan, Mehr in vier Gruppen). Mathematik-Abschnitte unverändert.
  - Statusmarken: alle erledigten Aufgaben tragen „✅ erledigt (Datum)“; die Umsetzungsnotizen wurden gelesen und passen zum Code.
  - Tap-Zahlen (3.0, „Soll“) nachgezählt mit einem Skript bei 375 × 812 in dark und sand: ein Lebensmittel in gewohnter Menge 3 (+ → „+“ an der Zeile → „1 eintragen · 09:00“), Menge über Chip 4, drei Lebensmittel 5, Scannen 2 (+ → Barcode), gewohnte Mahlzeit 1 (Up next, abgedeckt durch den Smoke-Test „phase 10“). Alle stimmen.
  - Durchlauf dark/sand (Tagebuch, Logger, Detail, Teller, Eintrag, Übersicht, Plan, Check-in, Mehr, Algorithmus): keine Farb- oder Layoutfehler. Gefunden und behoben: „no target“ in der Nährwert-Aufschlüsselung war unübersetzt („kein Ziel“). Offen und nur vermerkt (eigene Aufgabe, betrifft die Mengenlogik): im deutschen Mengenfeld steht nach einem Wert-Chip oder −/+ „0.5“ mit Punkt (Chips zeigen „0,5“); Einheiten im Singular nach Zahlen ≠ 1 („2 Portion“); im Plan steht „−0,5 %“ über „% Körpergewicht / Woche“ (Prozentzeichen doppelt).
  - `npm run size`: das Start-Bundle lag mit 161,3 kB über 160 kB. Behoben ohne Budget-Erhöhung: `views/DataManager.tsx` (Wiegungen, Ernährungsdaten und ihre Sheets) wird nachgeladen (`OnDemandWhen` in `App.tsx`, im Leerlauf vorgeladen). Jetzt 159,4 kB.
  - `docs/FEEDBACK_PLAN.md`: nur die Statuszeile (verweist auf den Revamp).
  - Visual-Baselines neu erzeugen (nach R28 einmal im CI-Container, siehe 8.3).

### R30 – KI als optionales Modul: Regeln, Einstellung, CSP

- Status: ✅ erledigt (2026-11-12)

- Ziel: Die Projektregeln erlauben ein abschaltbares KI-Modul, und die App darf nur die nötigen Adressen erreichen.
- Abhängig von: R28
- Dateien: `CLAUDE.md`, `lib/appState.ts`, `lib/appState.test.ts`, `frontend/vite.config.ts`, `web/nginx.conf.template`, `docker-compose.yml` (nur neue Umgebungsvariable), `README.md` (falls dort Self-Hosting beschrieben ist)
- Schritte:
  1. `CLAUDE.md`, Abschnitt „What this is“: „(no AI/photo logging, no workouts)“ ersetzen durch „(no workouts; AI is an optional module, off by default)“. Neuer Abschnitt „Optional AI module“ mit den sieben Grundsätzen aus 6.1 (auf Englisch) und den Orten `src/lib/ai/` (reine Funktionen mit Tests), `src/platform/ai/` (OpenAI-kompatibler Adapter), `src/platform/secrets.ts` (Schlüssel, nie im App-State).
  2. `lib/appState.ts`: `Settings.ai` nach 6.2 „Einstellungen“; `'ai'` in `DEVICE_LOCAL_SETTINGS`. Test: `toPortable(...)` und die Sync-Zusammenführung enthalten `settings.ai` nicht.
  3. CSP nach 6.2 „Content-Security-Policy“: in `vite.config.ts` ein kleines Plugin (`transformIndexHtml`), das nur bei `command === 'build'` und ohne `OPENMACRO_NATIVE` das Meta-Tag einfügt. `nginx.conf.template`: `add_header Content-Security-Policy "…"` im `location /`-Block mit `${CSP_CONNECT_EXTRA}` in `connect-src`; Vorgabewert leer.
  4. Nach dem Build prüfen, dass die App mit CSP startet (Service Worker, Schrift, Open-Food-Facts-Suche). Braucht ein vorhandenes Skript `'unsafe-inline'`, wird es nicht erlaubt, sondern in eine Datei ausgelagert.
- Nicht anfassen: Mathematik-Abschnitte in `CLAUDE.md`; Sync-Protokoll.
- Akzeptanzkriterien: `dist/index.html` enthält das CSP-Meta-Tag mit genau den Adressen aus 6.2; der Dev-Server nicht. `npm run build && npm run preview`: App lädt ohne CSP-Fehler in der Konsole; eine Online-Suche funktioniert.
- Tests: `lib/appState.test.ts` (siehe Schritt 2). `e2e/smoke.spec.ts`: neuer Fall „no CSP violations on start“ (hört auf `securitypolicyviolation` und erwartet 0 Ereignisse auf Tagebuch, Übersicht, Logger).
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - `CLAUDE.md`: Satz in „What this is“ ersetzt; neuer Abschnitt „5. Optional AI module“ (am Ende, nach Abschnitt 4, damit die Mathematik-Abschnitte unberührt bleiben).
  - `Settings.ai` als eigener Typ `AiSettings`; Test für `toPortable` und `mergeStates` (die Gegenseite überträgt `ai` nie, die eigene bleibt).
  - **Abweichung nginx:** Es gab schon eine CSP (`web/security-headers.conf`, in jedem `location` eingebunden). Statt eines zweiten Headers im `location /`-Block wurde diese Datei zur Vorlage `web/security-headers.inc.template` (envsubst des nginx-Images → `/etc/nginx/conf.d/security-headers.inc`), mit der Richtlinie aus 6.2 plus den vorhandenen Härtungen (`object-src`, `frame-ancestors`, `base-uri`, `form-action`, `manifest-src`) und `${CSP_CONNECT_EXTRA}` in `connect-src`. `img-src` jetzt genau `images.openfoodfacts.org` (die App zeigt keine Produktbilder). Geprüft mit einem nginx-Container: Header kommt auf `/` und `/index.html`, Zusatzadresse wird eingesetzt. `CSP_CONNECT_EXTRA` steht in `docker-compose.yml` beim Dienst `web` (Vorgabe leer) und als `ENV` im Dockerfile (sonst ersetzt envsubst den Platzhalter nicht).
  - **Ergänzung im Sinne von Prinzip 8:** Der statische Web-Build hätte mit fester CSP den dokumentierten Fall „PWA auf GitHub Pages synchronisiert mit einem Pi“ gebrochen. Deshalb liest `vite.config.ts` beim Build optional dieselbe Variable `CSP_CONNECT_EXTRA` (Pages-Workflow: Repository-Variable). Ohne sie gilt genau die Richtlinie aus 6.2.
  - Die Richtlinie steht als `CSP` in `vite.config.ts`; das Meta-Tag kommt nur bei `vite build` ohne `OPENMACRO_NATIVE`. Kein vorhandenes Skript brauchte `'unsafe-inline'`.
  - `README.md`: Abschnitt zu Sicherheits-Headern und `CSP_CONNECT_EXTRA` aktualisiert.
  - Visual-Baselines neu erzeugen.

### R31 – Schlüssel-Speicher

- Status: ✅ erledigt (2026-11-12)

- Ziel: Mein API-Schlüssel liegt nur auf diesem Gerät und landet in keinem Backup.
- Abhängig von: R30
- Dateien: neu `platform/secrets.ts`, `platform/secrets.test.ts`; `frontend/package.json`, `frontend/android/` (durch `npx cap sync`), `platform/pluginGuard.test.ts` (falls dort Plugins aufgelistet werden)
- Schritte:
  1. Paket `@aparajita/capacitor-secure-storage` in der Version installieren, die zur vorhandenen `@capacitor/core`-Hauptversion passt (Regel aus 6.2 „Schlüssel-Speicher“). `npx cap sync android` (keine APK).
  2. `platform/secrets.ts` mit `getAiKey`, `setAiKey(key, { sessionOnly })`, `clearAiKey`, `maskKey` nach 6.2. Android (`isNative()`): Plugin, Schlüsselname `openmacro_ai_key`. Browser: `idb-keyval` mit `openmacro_secret_ai_v1`. `sessionOnly`: Modul-Variable; ein dauerhaft gespeicherter Schlüssel wird dabei gelöscht.
  3. Plugin per `import()` laden (nicht im Start-Bundle).
  4. `maskKey('sk-ant-abc…wxyz')` → `sk-…wxyz`; kürzer als 8 Zeichen → `…`.
- Nicht anfassen: `store/useStore.ts` (`selectData`, `partialize`), `store/storage.ts`.
- Akzeptanzkriterien: Schlüssel speichern, Seite neu laden → `getAiKey()` liefert ihn. Mit `sessionOnly` nach dem Neuladen `null`. `JSON.stringify(useStore.getState().exportBackup())` enthält den Schlüssel nicht.
- Tests: `platform/secrets.test.ts` mit `fake-indexeddb`: speichern/lesen/löschen, Sitzungsmodus, Maskierung; **Kernfall**: nach `setAiKey('sk-test-123456')` enthalten `exportBackup()`, `toPortable(selectData(...))`, die Auto-Backup-Nutzlast (`lib/autoBackup.ts`) und die CSV-Exporte (`lib/csvExport.ts`) die Zeichenfolge `sk-test-123456` nicht.
- Prüfen: Standardprüfung (7.0).
- Umsetzungsnotiz:
  - `@aparajita/capacitor-secure-storage@8.0.1` (Hauptversion 8 = installiertes Capacitor 8, exakt gepinnt wie die anderen Plugins). Das Paket nennt `@capacitor/ios` als Peer-Abhängigkeit; npm legt es nur im Lockfile ab (kein iOS-Projekt, keine Wirkung auf Android). `OPENMACRO_NATIVE=1 vite build` + `npx cap sync android`: Plugin ist in `capacitor.settings.gradle`/`capacitor.build.gradle` eingetragen. Keine APK gebaut; Keystore-Verhalten ungeprüft bis zum Geräte-Test.
  - Zusätzlich zu den Funktionen aus 6.2: `onAiKeyChange(listener)` (für „Schlüssel vorhanden“ in R32) und `isSessionKey()`. Der Browser-Speicher nutzt den Standard-Store von `idb-keyval` mit eigenem Schlüssel `openmacro_secret_ai_v1`, getrennt von `openmacro_state_v1`.
  - Der Kerntest prüft außerdem den gespeicherten App-Zustand in IndexedDB und dass `settings.ai` nicht im Backup steht. „Neu laden“ wird im Test durch das Vergessen der Modul-Variable nachgestellt.
  - Visual-Baselines neu erzeugen (keine sichtbare Änderung).

### R32 – KI-Kern: Schemas, Prüfung, Adapter

- Status: ✅ erledigt (2026-11-12)

- Ziel: Es gibt einen geprüften Weg, eine Anfrage zu stellen und nur gültige Antworten weiterzugeben.
- Abhängig von: R31
- Dateien: neu `lib/ai/provider.ts`, `lib/ai/defaults.ts`, `lib/ai/schemas.ts`, `lib/ai/validate.ts`, `lib/ai/errors.ts`, je `*.test.ts`; neu `platform/ai/openaiCompatible.ts` + `openaiCompatible.test.ts`, `platform/ai/index.ts`; `i18n/de.ts` (kein neues Paket)
- Schritte:
  1. **Zuerst die aktuelle Chat-Completions-Doku von OpenRouter und OpenAI prüfen** (strukturierte Ausgabe, Bildteile, Fehlerformen) und die Modell-IDs gegen `GET https://openrouter.ai/api/v1/models`. Weicht etwas von 6.2 ab, gilt die Doku; Abweichung als Umsetzungsnotiz.
  2. `lib/ai/provider.ts`, `defaults.ts` (`AI_PROVIDERS = { openrouter: 'https://openrouter.ai/api/v1', openai: 'https://api.openai.com/v1' }`, `DEFAULT_AI_BASE_URL = AI_PROVIDERS.openrouter`, `DEFAULT_AI_MODEL = 'anthropic/claude-opus-5.5'`, `CHEAP_AI_MODEL = 'anthropic/claude-haiku-5.5'` – IDs nach Prüfung, `AI_TIMEOUT_MS = 45_000`), `schemas.ts`, `validate.ts`, `errors.ts` nach 6.2 und 6.3.
  3. `platform/ai/openaiCompatible.ts`: `createOpenAiCompatibleProvider({ baseUrl, apiKey, model, route, serverUrl, syncToken, fetchImpl = fetch }): AiProvider` nach 6.2 „Anbieter-Adapter“ (eigener `fetch`, dynamisch importiert). Der Text der Antwort wird mit `JSON.parse` gelesen; schlägt das fehl → `bad-response`.
  4. `platform/ai/index.ts`: `getProvider()`: liest `settings.ai` (Adresse, Modell, Weg) und `getAiKey()`; ohne Schlüssel (Weg „direkt“) → Anbieter, dessen `complete` sofort `{ ok: false, error: 'no-key' }` liefert. `aiAvailable()`: `settings.ai?.enabled && online && (Schlüssel vorhanden || route === 'server')` – als Hook `useAiAvailable()` (nutzt `useOnline()` aus R09 und einen kleinen Zustand „Schlüssel vorhanden“, der beim Start und nach `setAiKey`/`clearAiKey` gesetzt wird).
  5. Es gibt genau eine Stelle, die `complete` aufruft: `platform/ai/run.ts` mit `runAi(kind, request, signal)`; sie prüft `consentAt` (fehlt es → wirft `needs-consent`, das die Oberfläche in R33 abfängt), ruft den Anbieter und danach die passende `validate…`-Funktion. Ungültig → `bad-response`.
- Nicht anfassen: Store, alle `views/`; kein UI in dieser Aufgabe.
- Akzeptanzkriterien: `npm run size` bleibt grün (Adapter nicht im Start-Bundle; im Build als eigener Chunk sichtbar). Adapter-Tests decken Körperform, Rückfall auf `json_object`, jede Status-Zuordnung und den OpenRouter-Fehler im 200-Körper ab. Unit-Tests decken für jede `validate…`-Funktion ab: gültig; fehlendes Pflichtfeld; falscher Typ; Zusatzfeld; Liste zu lang (wird gekürzt); F3 mit fremder ID (wird entfernt).
- Tests: die genannten `*.test.ts`. Kein Test ruft den echten Anbieter auf.
- Prüfen: Standardprüfung (7.0) plus `npm run size`.
- Umsetzungsnotiz:
  - Doku geprüft am 2026-11-12 (OpenRouter: Structured Outputs, Fehler; OpenAI-Format). Modell-IDs über `GET https://openrouter.ai/api/v1/models`: `anthropic/claude-opus-5.5` („Genau“) und `anthropic/claude-haiku-5.5` („Günstig“) existieren, lesen Bilder und unterstützen `response_format`/`structured_outputs` – keine Abweichung.
  - Abweichungen nach Doku: (1) OpenRouter liefert Fehler eines Anbieters, der nach den Kopfzeilen ausfällt, als Status 200 mit `error` und **ohne** `code`; der Adapter wertet das als 502 (`overloaded`) und versucht es einmal neu. (2) 403 bedeutet bei OpenRouter auch Moderation/Guardrail → `refused`, wenn die Meldung das sagt, sonst `invalid-key`. (3) 408 → `timeout`. (4) Bei OpenRouter zusätzlich `provider: { require_parameters: true }`, damit nur Anbieter des Modells mit strukturierter Ausgabe gewählt werden (laut Doku sonst Fehler „lack of support“). (5) Sonstige 400 ohne Modellbezug → `bad-response`.
  - Strikte Schemas: „darf fehlen“ ist `null` (Typ `[x, 'null']`), alle Felder `required`, `additionalProperties: false` (Test prüft das für alle vier Schemas). Zusätzliches Mini-Schema `PING_SCHEMA` für „Testen“.
  - Prüf-Funktionen entfernen Zusatzfelder statt die Antwort abzulehnen; fehlende Pflicht-Struktur (z. B. `items`, `suggestions`, jedes Nährwertfeld) → nicht gültig. `validateLabel` behält negative Werte, damit `checkLabel` (R34) sie benennen kann; kJ → kcal dort. `hasNutrition` erkennt „keine Nährwerttabelle“.
  - `runAi` verlangt die Einwilligung nicht für „Testen“ (`ping` sendet keine Nutzerdaten). „Über meinen Server“ gilt nur bei `syncMode === 'server'` (`aiRoute`). `useAiAvailable`/`useHasAiKey` in `platform/ai/index.ts`; der Adapter wird erst bei einer Anfrage nachgeladen (noch nirgends eingebunden; als eigener Chunk sichtbar ab R33).
  - `npm run size`: Start-Bundle unverändert 159,4 kB.
  - Visual-Baselines neu erzeugen (keine sichtbare Änderung).

### R33 – Einstellungen „KI-Assistent“ und Einwilligung

- Status: ✅ erledigt (2026-11-12)

- Ziel: Ich schalte das Modul ein, trage meinen Schlüssel ein, teste ihn und sehe, was das Gerät verlässt.
- Abhängig von: R32, R23
- Dateien: `views/More.tsx`, neu `views/settings/AiSettings.tsx`, neu `components/ai/ConsentSheet.tsx`, neu `components/ai/AiError.tsx`, `store/useUI.ts` (`MorePage 'ai'`, `SheetKind 'aiconsent'`), `i18n/de.ts`
- Schritte:
  1. Zeile „KI-Assistent“ in der Gruppe „Verbindungen“ (Symbol `IconDescribe`), Wert rechts „Aus“ / „An“.
  2. Seite nach 6.3 Punkte 1–3 (Texte dort). Schlüssel-Feld: `type="password"`, `autoComplete="off"`, `spellCheck={false}`; nach „Speichern“ wird das Feld geleert und nur die Maske gezeigt.
  3. `ConsentSheet` mit den Texten aus 6.2 „Einwilligung“; „Einverstanden, weiter“ setzt `settings.ai.consentAt = Date.now()` und führt die wartende Aktion aus.
  4. `AiError({ error, onRetry, manualLabel, onManual })`: `Notice` mit `t(aiErrorText(error))` und zwei Knöpfen (6.3).
  5. Ausschalten des Schalters löscht den Schlüssel nicht; „Löschen“ tut es (mit `ConfirmSheet`).
- Nicht anfassen: `platform/secrets.ts`-Schnittstelle.
- Akzeptanzkriterien: Frische App: nirgends außer in „Mehr → KI-Assistent“ ist KI sichtbar. Einschalten ohne Schlüssel: Einstiege bleiben unsichtbar. „Testen“ mit abgefangener 401-Antwort zeigt „Der Anbieter hat den Schlüssel abgelehnt …“; mit gültiger Antwort „Schlüssel funktioniert“. Der Schlüssel erscheint nie im Klartext im DOM, nachdem er gespeichert wurde.
- Tests: neu `e2e/ai.spec.ts`: „AI is invisible by default“, „key test: ok and 401“ (mit `page.route('**/chat/completions', …)`), „provider switch: OpenAI and own address change the request URL“, „consent appears once“.
- Prüfen: Standardprüfung (7.0) plus `npx playwright test ai`.
- Umsetzungsnotiz:
  - **Abweichung Einwilligung:** Statt `SheetKind 'aiconsent'` ein eigener UI-Zustand `aiConsent: { next? } | null`, weil `sheet` nur ein Sheet gleichzeitig kennt und die Einwilligung über anderen Sheets (z. B. „Was passt noch?“) erscheinen muss. `withAiConsent(action)` fragt nur beim ersten Mal; das Sheet wird nachgeladen (`OnDemandWhen`).
  - Test „consent appears once“: In R33 gibt es noch keine Funktion, die eine Anfrage mit Nutzerdaten stellt („Testen“ braucht keine Einwilligung, siehe R32). Der Fall prüft deshalb hier Lesen/Ablehnen/Zustimmen über „Was verlässt das Gerät?“; das „nur einmal vor der ersten Anfrage“ prüft der Etikett-Fall in R34.
  - Schlüssel: nach „Speichern“ ist das Feld leer, angezeigt wird nur „Gespeicherter Schlüssel: sk-…abcd“ (Test: Klartext nicht im DOM). „Nur für diese Sitzung merken“ gilt beim Speichern. „Löschen“ über `ConfirmSheet` (Rückgängig ist für einen gelöschten Schlüssel nicht sinnvoll möglich), danach Meldung.
  - Anbieter-Wechsel setzt das Modell zurück (die Modell-ID des alten Anbieters passt nicht). „Eigene Adresse“ prüft auf `http(s)://` und zeigt „Gespeichert“ bzw. den Fehler am Feld. Bei OpenAI/eigener Adresse steht „Bei diesem Anbieter nötig.“, solange keine Modell-ID gespeichert ist.
  - E2E „provider switch“ nutzt als eigene Adresse die Herkunft der Vorschau selbst, weil die CSP des Web-Builds andere Adressen (richtig) sperrt.
  - Die Seite ist zusätzlich in der Trefferflächen-Prüfung (R26). Start-Bundle 159,5 kB; Adapter als eigener Chunk (1,6 kB).
  - Visual-Baselines neu erzeugen.

### R34 – F2: Nährwerttabelle fotografieren

- Status: ✅ erledigt (2026-11-12)

- Ziel: Ein unbekanntes Produkt lege ich mit einem Foto des Etiketts an.
- Abhängig von: R33, R20, R15
- Dateien: neu `lib/ai/prompts.ts` (`buildLabelPrompt`), `lib/ai/plausibility.ts`, `lib/ai/image.ts`, je Test; neu `platform/image.ts`, `platform/camera.ts`; neu `components/ai/LabelPhotoSheet.tsx`; geändert `components/FoodDrawer.tsx`, `components/drawer/FoodEditor.tsx`, `store/useUI.ts`, `frontend/package.json`, `frontend/android/app/src/main/AndroidManifest.xml` (Kamera-Berechtigung, falls das Plugin sie nicht selbst einträgt), `i18n/de.ts`
- Schritte:
  1. Paket `@capacitor/camera` (zur Capacitor-Hauptversion passend). `platform/camera.ts`: `takePhoto(): Promise<Blob | null>` – Android über das Plugin (`resultType: DataUrl`, `source: Prompt`, `quality: 85`), Browser über ein verstecktes `<input type="file" accept="image/*" capture="environment">`.
  2. `platform/image.ts`: `toJpegBase64(blob, maxEdge = 1568, quality = 0.8)` mit `createImageBitmap` + Canvas; Maße aus `lib/ai/image.ts#fitWithin`.
  3. `LabelPhotoSheet` und Ablauf nach 6.4 Schritte 1–4. Abbrechen über `AbortController`.
  4. `FoodEditor`: neue optionale Props `prefill?: Partial<…>` (Name, Marke, Barcode, Nährwerte, Einheit, flüssig) und `flags?: Record<Feld, string>` (Hinweistext je Feld). Hinweise nach 6.4 Schritt 6. Umrechnung kJ → kcal und `basis` → „flüssig“ passieren in `validateLabel`.
  5. Einstiege nach 6.4: Karte „unbekannt“ im Scan (R15) und Knopf im Editor „Neues Lebensmittel“ – beide nur bei `useAiAvailable()`.
  6. Nach dem Speichern: Detailseite des neuen Lebensmittels (wie R12 Schritt 7).
  7. Prompt (`buildLabelPrompt`, englisch, fest): Aufgabe „lies die Nährwerttabelle pro 100 g bzw. 100 ml ab; rate nicht; nicht lesbare Werte `null`; nenne unsichere Felder in `uncertain`; Name und Marke nur, wenn sie auf einem Bild stehen“.
- Nicht anfassen: `lib/foodLog.ts`, `lib/openFoodFacts.ts`; Bilder werden nirgends gespeichert (kein IndexedDB, kein `localStorage`).
- Akzeptanzkriterien: Unbekannter Barcode → „Nährwerttabelle fotografieren“ → (abgefangene Antwort) → Editor zeigt Werte, Barcode und Hinweis „Aus deinem Foto gelesen …“; Feld aus `uncertain` trägt „Bitte prüfen“. Antwort mit 60 g Protein, 60 g Fett pro 100 g → Hinweis zur Summe. „Speichern“ → Detailseite; erneute Handeingabe desselben Barcodes findet das Lebensmittel ohne Netz. Ohne KI gibt es den Foto-Knopf nicht.
- Tests: `lib/ai/plausibility.test.ts` (jede Regel aus 6.2), `lib/ai/image.test.ts`, `lib/ai/validate.test.ts` (kJ-Umrechnung, `per100ml`). `e2e/ai.spec.ts`: „label photo: unknown barcode to saved food“ (Datei-Upload über `setInputFiles` mit einem kleinen Testbild aus `e2e/fixtures/`), „label photo: no table found“.
- Prüfen: Standardprüfung (7.0) plus `npx playwright test ai`.
- Umsetzungsnotiz:
  - `@capacitor/camera@8.2.6` (Hauptversion 8). `Camera.getPhoto` ist in v8 als veraltet markiert, ist aber der einzige Aufruf mit Kamera **oder** Galerie in einer Abfrage (`source: Prompt`); umgestellt wird, wenn das Plugin ihn entfernt. Korrektur nach dem APK-Build (versionCode 166): Die APK fordert **keine** Kamera-Berechtigung an (der ML-Kit-Scanner braucht sie nicht). Das ist für `getPhoto` richtig so: Ohne angemeldete `CAMERA`-Berechtigung startet Android die Kamera-App über einen Intent ohne Rückfrage. Auf dem Gerät noch ungeprüft.
  - Die Daten-URL des Plugins wird von Hand in einen Blob umgewandelt (`fetch(data:…)` bräuchte `data:` in `connect-src`). Im Browser ein verstecktes `<input type="file" capture="environment">`, das bei jedem Tippen neu entsteht; der E2E-Test bedient es über `filechooser` (statt `setInputFiles` an einem festen Element) mit `e2e/fixtures/label.png`.
  - Vorschau als `blob:`-URL (in der CSP erlaubt), nach dem Schließen verworfen; Bilder liegen nur im Zustand des Sheets.
  - **Abweichung Zustand:** Statt eines neuen `SheetKind` ein eigener UI-Zustand `labelPhoto: { barcode? } | null` (das Sheet liegt über dem Logger, der selbst kein `sheet` ist). Sheet nachgeladen.
  - Editor: `prefill` erweitert um `fromPhoto`, `hints`, `flags` (Feld → „Bitte prüfen“, mit `aria-describedby`) und `micros100g`. Zucker, gesättigte Fettsäuren und Salz (als Natrium = Salz × 400 mg) werden als Nährstoffe gespeichert, Ballaststoffe in `per100g`. Portion aus dem Etikett als Einheit „Portion“; `per100ml` setzt „Flüssig“. Damit ein neuer Vorschlag den offenen Editor ersetzt, trägt `drawerEditor` einen `stamp` (Schlüssel der Komponente).
  - Einstiege: Karte „unbekannt“ im Scan (Foto = Hauptknopf, „Als Lebensmittel anlegen“ wird dann Zweitknopf) und Zweitknopf oben im Editor „Neues Lebensmittel“ – beide nur bei `useAiAvailable()`.
  - Einwilligung: „Werte auslesen“ fragt beim ersten Mal (`withAiConsent`); der E2E-Fall prüft, dass sie beim zweiten Mal nicht mehr kommt.
  - Zusätzlicher Fall „label photo: without AI there is no photo button“; „no table found“ startet aus dem Editor (prüft den zweiten Einstieg mit).
  - `npm run size`: Start-Bundle lag bei 161,3 kB. Der Tab „Plan“ (`views/Strategy.tsx`) wird jetzt wie „Übersicht“ und „Mehr“ nachgeladen (im Leerlauf vorgeladen): 159,2 kB.
  - Visual-Baselines neu erzeugen.

### R35 – F1: Beschreiben oder Sprechen → Teller

- Status: ✅ erledigt (2026-11-12)

- Ziel: Ich tippe oder sage, was ich gegessen habe, und bekomme einen Teller zum Prüfen.
- Abhängig von: R34
- Dateien: `lib/ai/prompts.ts` (`buildParsePrompt`), neu `lib/ai/match.ts` + Test; neu `platform/speech.ts`; neu `components/ai/DescribePage.tsx`, `components/ai/ReviewPage.tsx`; geändert `components/FoodDrawer.tsx`, `components/drawer/CatalogSearch.tsx`, `store/useUI.ts`, `frontend/package.json`, `AndroidManifest.xml` (`RECORD_AUDIO`), `i18n/de.ts`
- Schritte:
  1. `lib/ai/match.ts` nach 6.2: `matchItem` vergleicht kleingeschriebene, von Akzenten befreite Wörter; Treffer = alle Wörter des Namens kommen im Lebensmittelnamen vor oder umgekehrt; Rang nach `logCount`, Favoriten zuerst. „Eindeutig“ = genau ein Treffer oder der erste hat mindestens das Dreifache an `logCount` des zweiten **und** `alternatives` ist leer; sonst „mehrdeutig“ (bis zu vier Kandidaten). `resolveAmount`: Einheit `g`/`ml` → Gramm bzw. ml-Portion des Lebensmittels; `piece`/`slice`/`cup`/`tbsp`/`tsp`/`serving` → passende Einheit aus `portionsFor(food)` (Abgleich über eine kleine Synonymliste DE/EN in dieser Datei), sonst die Standardmenge des Lebensmittels mal `quantity`.
  2. `platform/speech.ts`: `speechAvailable()`, `startListening({ lang, onPartial, onFinal, onError }): () => void`. Browser: `SpeechRecognition`/`webkitSpeechRecognition`. Android: `@capacitor-community/speech-recognition` (passende Hauptversion; `npx cap sync android`).
  3. `DescribePage` und `ReviewPage` als Logger-Unterseiten (Zurück-Ebenen) nach 6.5 Schritte 1–6, Texte dort. Einstieg: `IconButton` „Beschreiben“ im Suchfeld (`Describe what you ate` → „Beschreiben, was du gegessen hast“) und die Zeile bei Suchtext mit Komma/Zahl.
  4. Online-Nachschlag für nicht gefundene Positionen: `searchOffProducts` nacheinander, höchstens fünf; der erste Treffer wird als Kandidat (nicht als eindeutig) gezeigt.
  5. „Auf den Teller ({n})“ legt die bestätigten Zeilen über `addToPlate` ab und wechselt zum aufgeklappten Teller.
  6. Prompt (`buildParsePrompt`): „zerlege den Text in einzelne Lebensmittel mit Menge und Einheit; erfinde keine Mengen (`null`, wenn nicht genannt); bei unklaren Bezeichnungen bis zu vier genauere `alternatives`; `hourHint` nur, wenn der Text eine Uhrzeit oder Mahlzeit nennt (Frühstück 8, Mittag 12, Abend 19)“; Antwortsprache = Eingabesprache.
- Nicht anfassen: `lib/foodLog.ts#searchFoods`; der Katalog wird nicht an den Anbieter gesendet.
- Akzeptanzkriterien: Text „2 Eier, 1 Scheibe Toast, Brot“ mit abgefangener Antwort → Prüfseite: „Eier“ eindeutig mit Menge 2 in der Stück-Einheit (falls vorhanden, sonst Standardmenge × 2), „Toast“ mit Einheit Scheibe, „Brot“ als offene Auswahl; „Auf den Teller“ ist gesperrt, bis „Brot“ gewählt oder entfernt ist. Fehler der Anfrage lässt den Text im Feld. Ohne Spracherkennung gibt es keinen Mikrofon-Knopf.
- Tests: `lib/ai/match.test.ts` (eindeutig, mehrdeutig, kein Treffer, Einheiten-Abgleich DE/EN, fehlende Menge). `e2e/ai.spec.ts`: „describe: ambiguous and missing items“, „describe: error keeps the text“.
- Prüfen: Standardprüfung (7.0) plus `npx playwright test ai`.
- Umsetzungsnotiz:
  - `@capacitor-community/speech-recognition@7.0.1`: Eine Version 8 gibt es nicht; 7.0.1 verlangt `@capacitor/core >= 7` und passt damit zu Capacitor 8. `RECORD_AUDIO` bringt das Plugin selbst mit; zur Sichtbarkeit zusätzlich mit Kommentar im App-Manifest. Mit Teilergebnissen kehrt `start()` sofort zurück; das Ende kommt über den Zustand „stopped“. `npx cap sync android`, keine APK – Spracheingabe auf dem Gerät ungeprüft.
  - Self-Hosting: `Permissions-Policy` erlaubt jetzt `microphone=(self)` (vorher gesperrt, sonst ginge die Browser-Spracheingabe dort nie); README angepasst.
  - Abgleich `match.ts`: „eindeutig“ gelesen als (genau ein Treffer **oder** erster ≥ 3 × so oft wie zweiter) **und** keine `alternatives`. Treffer für die `alternatives` kommen mit in die Auswahl (höchstens vier). Wortvergleich nach Kleinschreibung und ohne Akzente (`Stück` = `stuck`); Einheiten über eine kleine Wortliste DE/EN.
  - Logger: eigener UI-Zustand `drawerDescribe` (Seite, Text, Zeilen, Uhrzeit-Hinweis, gerade ersetzte Zeile) statt Komponenten-Zustand, damit der Text auf jedem Weg zurück erhalten bleibt und eine Zeile über Suche/Scan/Schnelleintrag ersetzt werden kann. „Suchen“ öffnet die Suche mit dem Namen der Zeile; das Gewählte ersetzt die Zeile, „‹“ führt zurück zur Prüfseite.
  - **Abweichung:** Die Menge einer gefundenen Zeile ist auf der Prüfseite nicht antippbar; nach „Auf den Teller“ öffnet sich der Teller, wo jede Zeile wie gewohnt ihre Detailseite mit Mengenfeld hat (ein Weg, Prinzip 1).
  - Online-Nachschlag für nicht gefundene Zeilen (höchstens fünf, nacheinander): der erste Treffer wird als Auswahl angeboten; gewählt wird er wie in der Online-Suche in den Katalog übernommen.
  - „aus: …“ zeigt Menge und Einheit in der App-Sprache (z. B. „aus: 1 Tasse Zaubertrank“), Stück ohne Einheitswort („aus: 2 Eier“).
  - Knöpfe innerhalb von Hinweis-Flächen (`Notice`) tragen jetzt `on-bg` (Fläche + Kante), auch in `AiError` und im Etikett-Sheet – vorher hoben sie sich von der Hinweis-Fläche nicht ab.
  - Start-Bundle: Der Rezept-Editor wird jetzt nachgeladen (sonst 160,1 kB); jetzt 158,0 kB. Die neuen Seiten sind ein eigener Chunk.
  - Visual-Baselines neu erzeugen.

### R36 – F3: „Was passt noch?“

- Status: ✅ erledigt (2026-11-12)

- Ziel: Ich frage, was zu meinem Rest des Tages passt, und übernehme einen Vorschlag auf den Teller.
- Abhängig von: R35
- Dateien: `lib/ai/prompts.ts` (`buildSuggestPrompt`), neu `lib/ai/candidates.ts`, `lib/ai/recompute.ts` + Tests; neu `components/ai/WhatFitsSheet.tsx`; geändert `components/TodayCard.tsx`, `components/drawer/CatalogSearch.tsx`, `store/useUI.ts` (`SheetKind 'whatfits'`), `App.tsx`, `i18n/de.ts`
- Schritte:
  1. `buildCandidates` nach 6.2: Quelle `foods` ohne `isQuickAdd`, mit `per100g`; Punktzahl = `logCount` (gedeckelt bei 50) + 20 für Favoriten + 20, wenn in den letzten 28 Tagen eingetragen; die besten 40. Gewohnte Mahlzeiten werden nicht als eigene Kandidaten gesendet, ihre Lebensmittel erhalten +10. Werte auf eine Nachkommastelle gerundet.
  2. `scoreSuggestion` nach 6.2 mit `foodAtGrams`, `sumNutrients` und `dayAfter` (vorhandene Funktionen; `lib/progress.ts` nicht ändern).
  3. `WhatFitsSheet` nach 6.6 Schritte 1–6. Restwerte = Tagesziele minus `useDayTotals(today)`.
  4. Einstiege nach 6.6 (Tageskarte im Zustand „Übrig“; Chip „Was passt?“ im Logger), beide nur bei `useAiAvailable()` und vorhandenen Zielen.
  5. Prompt (`buildSuggestPrompt`): „wähle aus der Liste bis zu drei Kombinationen (je 1–5 Lebensmittel mit Gramm), die zur Frage und zu den Restwerten passen; nutze nur IDs aus der Liste; realistische Portionen; `reason` ein neutraler Satz ohne Wertung und ohne Zahlen“. „Andere Vorschläge“ hängt die bisherigen Titel als „nicht noch einmal“ an.
- Nicht anfassen: `lib/progress.ts`, `lib/coachedProgram.ts`; keine Zahl aus dem KI-Text wird angezeigt.
- Akzeptanzkriterien: Mit abgefangener Antwort (zwei gültige Vorschläge, einer mit fremder ID) zeigt das Sheet genau zwei Karten; die Summen entsprechen der Rechnung der App; „Auf den Teller“ öffnet den Teller mit den Bestandteilen. Bei weniger als fünf Lebensmitteln im Katalog wird keine Anfrage gesendet. Der gesendete Körper enthält weder Gewicht noch Ziele außer den vier Restwerten (im Test am abgefangenen Körper geprüft).
- Tests: `lib/ai/candidates.test.ts`, `lib/ai/recompute.test.ts`. `e2e/ai.spec.ts`: „what fits: suggestion to plate“, „what fits: request body carries only candidates and remaining targets“.
- Prüfen: Standardprüfung (7.0) plus `npx playwright test ai`.
- Umsetzungsnotiz:
  - **Abweichung Einstieg Tageskarte:** Die Tageskarte der Übersicht ist `DailyNutrition` in `views/DashboardPages.tsx` (nicht `components/TodayCard.tsx`, dort liegt „Als Nächstes“). Der Textknopf „Was passt noch?“ steht dort im Zustand „Übrig“, nur in der Übersicht (nicht im Tagebuch-Kopf). Im Logger als letzter Chip der Reihe.
  - Restwerte immer für **heute** (nicht den im Tagebuch gewählten Tag), wie im Plan beschrieben. Über dem Ziel: „{n} kcal über Ziel“, neutral.
  - `buildCandidates` bekommt zusätzlich `today` (für „in den letzten 28 Tagen eingetragen“). „Passung zum Rest“ als eigene Punktzahl entfällt: die Auswahl unter den Kandidaten trifft das Modell anhand der Restwerte; die Punktzahl folgt genau der Regel aus Schritt 1.
  - Karten zeigen nur Zahlen aus `scoreSuggestion`; Vorschläge, deren Lebensmittel inzwischen fehlen, werden nicht gezeigt. „Andere Vorschläge“ hängt die bisherigen Titel als „Do not suggest these again“ an; „Keine passende Kombination“ bietet „Noch einmal“ (ebenfalls mit den gezeigten Titeln).
  - „Auf den Teller“ legt die Teile in Gramm auf den Teller und öffnet den Logger (falls zu) mit dem aufgeklappten Teller; die Stunde bleibt die aktuelle bzw. die des offenen Loggers.
  - Zusätzlicher Fall „what fits: fewer than five foods sends nothing“.
  - Start-Bundle 158,4 kB; das Sheet ist ein eigener Chunk.
  - Visual-Baselines neu erzeugen.

### R37 – Server-Weg für Self-Hosting

- Status: ✅ erledigt (2026-11-12)

- Ziel: Wer selbst hostet, kann den Schlüssel auf dem Server lassen.
- Abhängig von: R33
- Dateien: `api/server.js`, `api/server.d.ts`, `api/server.test.js` (vorhanden, `node:test`), `docker-compose.yml`, `web/nginx.conf.template` (nur falls `/api/ai` eine größere Körpergrenze braucht), `README.md`, `platform/ai/openaiCompatible.ts`, `views/settings/AiSettings.tsx`
- Schritte:
  1. Route nach 6.2 „Server-Weg“. Weitergabe mit `fetch` (Node 22), Zeitlimit 60 s, erlaubt ist nur der Pfad `/v1/chat/completions`, Methode `POST`. Antwort-Header `content-type` übernehmen. Kein Logging von Anfrage- oder Antwortkörper.
  2. `docker-compose.yml`: Variablen `AI_API_KEY` (leer), `AI_BASE_URL` (Vorgabe `https://openrouter.ai/api/v1`) und `AI_MODEL` (leer = Modell aus der App) mit Kommentar.
  3. App: Weg „Über meinen Server“ nach 6.2 und 6.3; nur wählbar bei `syncMode === 'server'`.
  4. `README.md`: Abschnitt „Optional: AI via your server“ mit den drei Variablen, einem Beispiel für OpenRouter und eines für einen lokalen Ollama, und dem Hinweis auf das Ausgabenlimit.
- Nicht anfassen: `/api/state`-Verhalten, Token-Prüfung, `atomicWrite`.
- Akzeptanzkriterien: Ohne `AI_API_KEY` antwortet die Route 503; ohne oder mit falschem Token 401; mit beidem wird an `${AI_BASE_URL}/chat/completions` (im Test ersetzte Adresse) weitergeleitet, `Authorization` trägt den Server-Schlüssel statt des Sync-Tokens, und mit `AI_MODEL` ist `model` überschrieben. `/api/state` verhält sich unverändert.
- Tests: Server-Tests für die vier Fälle (Zieladresse über eine Option von `createServer` ersetzbar machen, Vorgabe die echte Adresse).
- Prüfen: Standardprüfung (7.0) plus die Server-Tests (`cd api && npm test`).
- Umsetzungsnotiz:
  - Route `POST /api/ai/v1/chat/completions` in `api/server.js` mit den Optionen `aiApiKey`, `aiBaseUrl`, `aiModel`, `aiTimeoutMs` (Vorgaben aus den Umgebungsvariablen; `aiBaseUrl` ersetzt im Test die Zieladresse durch einen lokalen Stand-in-Anbieter). Reihenfolge: erst Token (401), dann Schlüssel (503 `ai_key_missing`) – ein fehlender Schlüssel wird nur Berechtigten verraten. Andere Methoden → 405. Körpergrenze 10 MB, Zeitlimit 60 s (504), nicht erreichbar → 502. Kein Logging von Inhalten.
  - Die App-Seite (Weg „Über meinen Server“, nur bei `syncMode === 'server'`) war schon in R32/R33 angelegt; neuer E2E-Fall „route via my server“: Anfrage geht an `/api/ai/v1/chat/completions` mit dem Sync-Token, ohne Schlüssel auf dem Gerät.
  - nginx: `client_max_body_size 50m` für `/api/` reicht; keine Änderung.
  - README: Abschnitt „Optional: AI via your server“ mit OpenRouter- und Ollama-Beispiel und Hinweis aufs Ausgabenlimit. (Hinweis: `host.docker.internal` braucht unter Linux ggf. `extra_hosts`; im Beispiel nicht ausgeführt.)
  - Visual-Baselines neu erzeugen (keine sichtbare Änderung).

### R38 – KI-Abschluss

- Status: ✅ erledigt (2026-11-12)

- Ziel: Das KI-Modul ist dokumentiert, getestet und stört niemanden, der es nicht nutzt.
- Abhängig von: R30–R37
- Dateien: `CLAUDE.md`, `Revamp_Planung.md`, `frontend/public/privacypolicy.html`, `e2e/ai.spec.ts`
- Schritte:
  1. `privacypolicy.html`: Abschnitt zum optionalen KI-Modul (welche Daten, an wen, nur nach Einschalten und Einwilligung; Spracherkennung über Browser/System).
  2. `e2e/ai.spec.ts`: zusätzliche Fälle „offline hides every AI entry point“, „switching AI off hides every entry point“, „refusal and truncated answers show the manual way“.
  3. Prüfen, dass bei ausgeschaltetem Modul keine Anfrage an den Anbieter möglich ist (Test: `page.route` zählt Aufrufe = 0 über einen kompletten Smoke-Durchlauf).
  4. `CLAUDE.md` um die drei Funktionen und ihre Dateien ergänzen. Aufgaben in `Revamp_Planung.md` abhaken.
- Nicht anfassen: –
- Akzeptanzkriterien: Alle Suiten grün. Mit ausgeschaltetem Modul zeigt die App an keiner Stelle außer „Mehr → KI-Assistent“ einen Hinweis auf KI, und es gibt keine Anfrage an den Anbieter.
- Tests: siehe Schritt 2 und 3.
- Prüfen: Standardprüfung (7.0) plus `npx playwright test ai` und `npm run size`.
- Umsetzungsnotiz:
  - `privacypolicy.html`: Abschnitt „Optional AI assistant“ (aus by default, nur nach Einschalten und Einwilligung, an den selbst gewählten Anbieter direkt oder über den eigenen Server, was genau gesendet wird, Fotos nur im Speicher, Schlüssel nur auf dem Gerät, Spracherkennung über Browser/System).
  - Schritt 3 umgesetzt als Absicherung in `e2e/fixtures.ts`: Jeder Test schlägt fehl, wenn die App einen Anbieter (`…/chat/completions`) erreicht, den der Test nicht selbst abfängt. Damit gilt „0 Anfragen bei ausgeschaltetem Modul“ für den kompletten Smoke- und a11y-Durchlauf (alle grün), nicht nur für einen Fall.
  - Neue Fälle „offline hides every AI entry point“, „switching AI off hides every entry point“ (prüfen jeweils Tageskarte, Logger-Suchfeld, Chip, Zeile „als mehrere Lebensmittel“, Editor), „refusal and truncated answers show the manual way“ (Beschreiben → „Zur Suche“, Etikett → „Von Hand ausfüllen“).
  - `CLAUDE.md`: drei Funktionen mit ihren Dateien, gemeinsamen Bausteinen, Server-Route und Tests.
  - Abschluss: Unit 510, Server 21, E2E 80 grün; Start-Bundle 158,4 kB.
  - Visual-Baselines neu erzeugen (nach R38 einmal im CI-Container, siehe 8.3).

---

## 8. Risiken, Testplan, offene Fragen

### 8.1 Antworten des Nutzers

(Antworten des Nutzers. Sie gehen jeder anderslautenden Stelle im Plan vor.)

| Frage | Antwort |
|---|---|
| F-1 bis F-13 | 2026-11-11: „Empfehlungen übernehmen“ – für jede Frage gilt die Empfehlung aus 8.2. Damit auch: F-7 ja (sand-Fett wird `#3f62a6`). |

### 8.2 Fragen und Entscheidungen

Alle entschieden (8.1): Die Spalte „Empfehlung“ ist die Entscheidung. „Betrifft“ nennt die Aufgaben, die sich bei einer anderen Antwort ändern.

| Nr. | Frage | Empfehlung (= Entscheidung) | Betrifft |
|---|---|---|---|
| F-1 | Import-Texte nennen drei andere Apps beim Namen (`Onboarding.tsx:268-271`, `More.tsx:30`). Ersetzen? Im Code gibt es außerdem Bezeichner und einen Testnamen mit einem dieser Namen (`lib/trackerImport.ts`, `e2e/smoke.spec.ts:699`). | In der Oberfläche ersetzen durch „CSV-Exporte gängiger Tracking-Apps“. Bezeichner im Code bleiben, bis du es anders willst – sie beschreiben Dateiformate. | R23, R25 |
| F-2 | Leiste unten im Tagebuch entfernen? Barcode braucht dann 2 Taps (oder langes Drücken auf „+“). | Ja, entfernen. | R10 |
| F-3 | Scan-Treffer öffnet die Detailseite statt direkt auf den Teller zu legen? | Ja; für Vielscanner die Einstellung „Scans direkt auf den Teller“. | R15, R27 |
| F-4 | Erklär-Karten nach dem Onboarding entfallen? | Ja; Hinweise erscheinen dort, wo sie gebraucht werden. | R25 |
| F-5 | Palette A „Tinte“, B „Pflaume“ oder C „Kiefer“? | B „Pflaume“. | R01, R04 |
| F-6 | Kalorien neutral (Textfarbe) statt bunt? | Ja. | R01, R02 |
| F-7 | Fett-Blau in sand von `#4a6b82` auf `#3f62a6`? | Ja: `#3f62a6`. | R01 |
| F-8 | Navy: heller Pflaume-Knopf mit dunkler Schrift (ein Token) oder dunkler gefüllter Knopf (zwei Töne)? | Heller Knopf. | R01 |
| F-9 | Löschen ohne Rot (Symbol, klares Verb, Rückgängig)? | Ja. | R07 |
| F-10 | App-Icon: Pflaume-Kurve auf dunklem Grund oder Wechsel auf Sand-Grund? | Dunkler Grund bleibt. | R04 |
| F-11 | CSP: Die Android-App und PWAs mit Sync-Server auf fremder Adresse können `connect-src` nicht fest einschränken. | Web-Build mit fester CSP; Self-Hosting über `CSP_CONNECT_EXTRA`; Android ohne `connect-src`-Grenze. | R30 |
| F-12 | Vorgabe-Modell für KI (über OpenRouter): „Genau“ (`anthropic/claude-opus-5.5`) oder „Günstig“ (`anthropic/claude-haiku-5.5`, deutlich billiger pro Anfrage)? | „Genau“ als Vorgabe, „Günstig“ ein Tap entfernt. Für das Ablesen von Etiketten und das Zerlegen von Text reicht „Günstig“ vermutlich; das lässt sich erst mit echten Anfragen beurteilen. | R32, R33 |
| F-13 | Spracheingabe im Browser läuft über den Sprachdienst des Browser-Herstellers. Trotzdem anbieten (mit Hinweis, standardmäßig aus)? | Ja, aus by default mit Hinweis. | R33, R35 |

### 8.3 Risiken und Absicherung

| Risiko | Wo | Absicherung |
|---|---|---|
| Fast alle E2E-Selektoren ändern sich (Logger ohne Tabs, „+“ direkt, neue Texte) | R10–R17 | Tests werden in derselben Aufgabe angepasst; Regel in 7.0: nie löschen, nur an den neuen Ablauf anpassen. Reihenfolge so gewählt, dass jede Aufgabe für sich grün wird. |
| Deutsche Texte: „Loggen“ → „Eintragen“ an vielen Stellen | R10 | Suche nach `ogg` in `de.ts`; `i18n.test.ts` prüft Platzhalter; der Fall „German“ in `smoke.spec.ts` prüft Stichproben. |
| Geräte-lokale Einstellungen (`scanToPlate`, `autoOnlineSearch`, `ai`) geraten in Sync oder Backup | R27, R30 | Aufnahme in `DEVICE_LOCAL_SETTINGS` mit Test in `lib/appState.test.ts`. Keine Datenmigration nötig: fehlende Felder bedeuten „aus“. |
| `PlateItem.food` wird optional (Schnelleintrag auf dem Teller) | R12 | TypeScript erzwingt die Prüfung an allen Stellen; `plateEntry` ist die einzige Umwandlung in Einträge. |
| Entfernen der Zwischenablage trifft vier Dateien gleichzeitig | R17 | Eine Aufgabe, ein Commit; Akzeptanzkriterium „`clipboard` kommt nicht mehr vor“. |
| Neue Palette: Kontrast auf halbtransparenten Flächen (navy `surface-3`) wird vom Test nicht erfasst | R01 | Screenshots navy für Plan, Logger, Tagebuch; gerechneter Ersatzwert in 4.3. |
| `select` hebt sich von `surface` nur schwach ab | R01, R07 | Auswahl trägt immer Rand und, wo möglich, Haken; `aria-checked`/`aria-pressed` gesetzt. |
| Animationen hängen an `requestAnimationFrame`; in gedrosselter Umgebung blieb eine Detailseite halb offen | R05 | Zeitsicherung in `SpringValue.to`, Test mit abgeschaltetem `requestAnimationFrame`. |
| Onboarding in Schritten bricht den Einstieg „Backup laden“/„Import“ | R25 | Beide bleiben auf Schritt 0; eigene E2E-Fälle. |
| Visual-Baselines veralten mit jeder Aufgabe | alle | Nie lokal aktualisieren; nach R28 und nach R38 einmal im CI-Container neu erzeugen (Aufgabe für den Nutzer). |
| KI-Adapter vergrößert das Start-Bundle | R32 | Kein SDK, eigener `fetch`; dynamischer Import; `npm run size` in den Akzeptanzkriterien. |
| Anbieter verstehen „OpenAI-kompatibel“ unterschiedlich (strukturierte Ausgabe, Fehlerform, Bildteile) | R32 | Rückfall auf `json_object`; Fehler im 200-Körper auswerten; jede Antwort läuft durch `validate.ts`; Adapter-Tests mit Antworten von OpenRouter und OpenAI. |
| CSP blockiert etwas Unerwartetes (Service Worker, Schrift, Bilder) | R30 | Test „no CSP violations on start“; Prüfung im Vorschau-Build. |
| Schlüssel gelangt in Backup/Sync | R31 | Eigener Speicher; Test über alle vier Ausgabewege. |
| API des Anbieters weicht vom Plan ab (Parameter, Modell-IDs) | R32 | Erst die Chat-Completions-Doku prüfen und die IDs über `/models`; Adresse und Modell-ID an einer Stelle; Abweichungen als Umsetzungsnotiz. |
| Capacitor-Plugins passen nicht zur installierten Hauptversion | R31, R34, R35 | Version passend wählen; Ausweichplugin für den Schlüssel-Speicher benannt; keine APK ohne Auftrag – Geräte-Test bleibt offen, bis der Nutzer eine APK verlangt. |

### 8.4 Testplan

- **Jede Aufgabe:** Standardprüfung aus 7.0.
- **Unit (Vitest):** bestehende Suiten bleiben unverändert grün (insbesondere `weightTrend`, `expenditure`, `coachedProgram`, `checkIn`, `program`). Neu: `nextActions` (Backup-Aktion), `appState` (geräte-lokale Schlüssel), alles unter `lib/ai/`, `platform/secrets`.
- **E2E (Playwright):** `smoke.spec.ts` deckt nach R25 jeden Soll-Ablauf aus Abschnitt 3 ab; neue Fälle sind in den Aufgaben benannt. `a11y.spec.ts`: axe plus „targets and names“ (R26) plus Fokus (R05). `ai.spec.ts`: nur mit abgefangenen Anfragen.
- **Von Hand nach R28 und R38 (Nutzer, auf dem Handy):** Eintragen über „+“ mit einer Hand; langes Drücken auf „+“; Scan mit echter Kamera; Wischen und Ziehen im Tagebuch; App-Ziffernblock in allen Feldern; Zurück-Geste durch Logger-Unterseiten; alle vier Themes im Sonnenlicht; mit KI: Etikett-Foto, Spracheingabe, „Was passt noch?“.
- **Nicht automatisch prüfbar und deshalb offen, bis der Nutzer eine APK bauen lässt:** Android Keystore, Kamera- und Mikrofon-Berechtigung, Widget-Farbe, Launcher-Icon.

