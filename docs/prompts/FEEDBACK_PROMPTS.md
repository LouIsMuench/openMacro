# Prompts – Feedback-Runde (docs/TODO_feedback.md)

Reihenfolge und Modell:

| # | Prompt | Punkte | Modell | Stufe | Voraussetzung |
|---|---|---|---|---|---|
| A | UI-Feinschliff | 1–5 | Sonnet 5.5 | medium | – |
| B | Modelle & Zuweisung | 11–13 | Opus 5.5 | high | – |
| C | Sprache übers Modell | 10 | Opus 5.5 | high | B fertig |
| D | „Was passt?“ neu | 7–9 | Opus 5.5 | high | B fertig, C fertig |

A und B können parallel laufen (keine gemeinsamen Dateien). C und D nacheinander, weil beide
`lib/ai/schemas.ts`, `prompts.ts` und `platform/ai/run.ts` anfassen. Jeweils neue Session.

---

## A – UI-Feinschliff (Punkte 1–5)

```text
Setze in docs/TODO_feedback.md die Punkte 1, 2, 3, 4 und 5 um (Übersicht: Tageskarte und Wochenkarte;
Mehr: Health-Connect-Zeile; Plan: Tagesziele farbig und Diet-Break-Sheet). Nur diese Punkte, nichts anderes.

Halte dich an CLAUDE.md §4 (Design-Tokens, Farbe nach Rolle, kcal neutral, hit-44, Undo-Regeln).
Texte in Englisch und in i18n/de.ts. Diet-Break-Segmente müssen auch bei 360 px Breite und auf Deutsch
vollständig im Segment stehen. Das Datum dort ist korrekt, nicht ändern.

Prüfe im Browser-Preview (hell und dunkel, Mobile-Breite) und schick Screenshots. Danach npm test und
die e2e-Tests a11y.spec.ts. Hake erledigte Punkte in docs/TODO_feedback.md ab und committe als
„R39: Feedback-UI (Tageskarte, Woche, Health Connect, Ziele, Diet Break)“.
```

---

## B – Mehrere Modelle, Namen, Zuweisung (Punkte 11–13)

```text
Setze in docs/TODO_feedback.md die Punkte 11, 12 und 13 um (KI: mehrere Modelle, Namen, Zuweisung pro
Funktion). Ziel-Verhalten steht in CLAUDE.md §5 unter „Models“.

Kurz: ein Anbieter + ein Key für alles. Modellliste live von GET {baseUrl}/models (OpenRouter-kompatibel),
durchsuchbar, Badges/Filter für Bild- und Audio-Eingabe (aus den Modell-Metadaten), bei Fehler/offline
manuelle ID-Eingabe. Nutzer speichert mehrere Modelle als { id, modelId, name } und weist je eines den
Funktionen Label photo, Describe, Speech, What fits zu. Warnung, wenn das zugewiesene Modell die nötige
Fähigkeit nicht meldet. Bestehende Einstellung migrieren (altes Modell → ein Eintrag, allen Funktionen
zugewiesen). platform/ai/run.ts wählt das Modell pro Funktion. Server-Route in api/server.js muss die
Modellwahl durchreichen; CSP (vite.config.ts, web/security-headers.inc.template) für den /models-Abruf prüfen.
Der Key bleibt in platform/secrets.ts, nie im State/Backup/Sync.

Reine Logik (Migration, Fähigkeits-Erkennung, Auswahl pro Funktion, Parsing der /models-Antwort) in
src/lib/ai/ mit Tests. e2e in e2e/ai.spec.ts mit abgefangenem /models-Call. UI nach CLAUDE.md §4.
Prüfe im Preview, npm test + e2e, hake ab, committe als „R40: KI – mehrere Modelle und Zuweisung“.
```

---

## C – Sprache über das gewählte Modell (Punkt 10)

```text
Setze in docs/TODO_feedback.md Punkt 10 um. Voraussetzung: Modell-Zuweisung pro Funktion (R40) ist da.
Ziel-Verhalten steht in CLAUDE.md §5 unter F1.

Aufnahme per MediaRecorder auf dem Gerät, Audio als input_audio an das Modell, das „Speech“ zugewiesen ist.
Antwort im selben Schema wie F1 (Lebensmittel-Struktur), Validierung in src/lib/ai/ mit Tests, danach
der bestehende Abgleich gegen den lokalen Katalog. Kann das Modell kein Audio (Fehler oder Metadaten),
zeige AiError mit zwei Aktionen: „Change model“ (springt zu More → AI assistant, Bereich Speech) und
„Use browser speech recognition“ (bisheriger Weg über platform/speech.ts). Consent-Text anpassen
(Audio verlässt das Gerät). Mikrofon-Berechtigung im Android-Build prüfen (nur prüfen, kein APK bauen).
Format-Auswahl (webm/ogg/mp4) je nach Browser sauber behandeln.

e2e in e2e/ai.spec.ts mit abgefangenem Provider-Call (Erfolg + „kann kein Audio“). npm test, hake ab,
committe als „R41: Sprache über das zugewiesene Modell“.
```

---

## D – „Was passt?“ neu (Punkte 7–9)

```text
Setze in docs/TODO_feedback.md die Punkte 7, 8 und 9 um. Ziel-Verhalten steht in CLAUDE.md §5
(Regel 2 inkl. Ausnahme für geschätzte Nährwerte, und F3).

7: Feste Chips ersetzen durch Chips aus dem heutigen Rest – reine Funktion in src/lib/ai/ mit Tests:
nur offene Makros, größte relative Lücke zuerst, konkrete Zahlen, inkl. Carbs-Option.
8: „Rest of the day“ ab ~400 kcal Rest = Plan aus mehreren kommenden Mahlzeiten; Anzahl, Slots und
kcal-Aufteilung aus Rest und Uhrzeit als reine Funktion mit Tests; darunter eine Kleinigkeit. Jede
Mahlzeit einzeln mit Uhrzeit auf den Teller übernehmbar.
9: Vorschläge dürfen Lebensmittel außerhalb des eigenen Katalogs enthalten. Reihenfolge fest: eigener
Katalog → Open Food Facts (bester Treffer, wählbar) → KI-Schätzung pro 100 g. Schätzungen immer als
„Estimated – check this value“ markiert, durch Validierung und plausibility.ts, gespeichert erst nach
Bestätigung. Alle Summen/Rest-Werte rechnet recompute.ts. Schema/Validierung erweitern (Tests).

Texte neutral (CLAUDE.md §5.7), Englisch + i18n/de.ts. e2e in e2e/ai.spec.ts mit abgefangenen Provider-
und Open-Food-Facts-Calls. Prüfe im Preview, npm test + e2e, hake ab, committe als
„R42: „Was passt?“ – dynamische Vorschläge, Tagesplan, neue Lebensmittel“.
```
