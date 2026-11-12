# TODO – Feedback-Runde (12.11.2026)

## Übersicht

### 1. Tageskarte: Consumed/Left
Dateien: `views/DashboardPages.tsx`, `components/TodayCard.tsx`
- [x] Kopfzeile „CONSUMED · TODAY“ → nur „TODAY“ (bzw. Datum).
- [x] Schalter: „Eaten | Left“ → „Consumed | Left“ (en + `i18n/de.ts`).
- [x] Tipp auf die gesamte Karte wechselt Consumed ↔ Left (Schalter bleibt zusätzlich; `aria-pressed`, Tastatur, `hit-44`).

### 2. Wochenkarte
Dateien: `components/WeekList.tsx`, `lib/weekSummary.ts`
- [x] Ø pro Tag groß links („1,099 kcal Ø / day“, Stil wie bisher die Wochensumme).
- [x] Wochensumme klein rechts („7,691 / 18,326 kcal“, Stil wie bisher der Ø).
- [x] kcal-Balken unter der Summe komplett entfernen (P/F/C-Ø-Zeile bleibt).

## Mehr

### 3. Health Connect Zeile
Datei: `views/More.tsx` (Status aus `store/health.ts`)
- [x] Titel: „Health Connect“, Untertitel: „Connected · 12:41“ – kein „Imported N step days …“.
- [x] Verbunden-Status grafisch (Punkt/Icon in Datenfarbe), nicht als Text-Block.

## Plan

### 4. Tagesziele farbig
Datei: `views/Strategy.tsx`
- [x] Protein/Fett/Carbs-Werte in ihren Datenfarben (wie Tageskarte), kcal bleibt neutral (`text`).

### 5. Diet-Break-Sheet
Datei: `views/strategy/DietBreakSheet.tsx`
- [x] Segment-Texte laufen über / brechen um („2 / weeks“) → passend machen (Kurzform „1 wk“/„2 Wo.“ oder Zahl + kleine Einheit darunter, `whitespace-nowrap`, min-width prüfen).
- [x] Ausgewähltes Segment folgt `chip-selected`-Regel (kein dunkler Block, Text vollständig im Segment).
- [ ] Hinweis: Datum „Nov 26, 2026“ ist korrekt (heute + 2 Wochen) – kein Fix nötig.
- [x] Auch auf 360 px Breite und in Deutsch prüfen.

### 14. Buttons „Adjust“ / „Change goal“
Datei: `views/Strategy.tsx`
- [ ] Rechtsbündig unten in der jeweiligen Karte (Daumenreichweite).

## Mengenfeld

### 6. Kein System-Copy/Paste-Menü
Dateien: `components/AmountField.tsx`, `components/Numpad.tsx`
- [ ] Beim Antippen kein Samsung/Android-Auswahlmenü (Cut/Copy/Translate).
- [ ] Antippen = ganzer Wert gilt als „ausgewählt“: die erste Ziffer ersetzt den alten Wert, danach wird normal weitergetippt.
- [ ] Umsetzung z. B. Feld als Button/`readOnly` + `inputMode="none"`, `user-select: none`, `-webkit-touch-callout: none`, Auswahl-Zustand selbst darstellen (Hervorhebung statt nativer Selektion).
- [ ] Gilt für alle `NumInput`-Felder, nicht nur die Portionsmenge.
- [ ] e2e: Antippen + „5“ → Wert 5 (nicht 15).

## KI

### 7. „Was passt?“ – dynamische Schnellvorschläge
Dateien: `components/ai/WhatFitsSheet.tsx`, `lib/ai/candidates.ts`, `lib/ai/prompts.ts`
- [ ] Feste Chips ersetzen durch Chips aus dem heutigen Rest (reine Funktion in `lib/ai/`, mit Test):
  - „Rest of the day“ (immer, wenn Rest ≥ ~400 kcal)
  - „+{fehlendes P} g protein“ nur wenn P offen
  - „Fill carbs (~{C} g)“ nur wenn C offen  ← neue Carbs-Option
  - „+{F} g fat“ nur wenn F offen
  - „~{Rest} kcal snack“
- [ ] Reihenfolge nach größter relativer Lücke (Rest / Ziel); erledigte Makros ausblenden.
- Vorschlag: Chips zeigen die konkrete Zahl, damit klar ist, worauf die KI zielt.

### 8. „Rest of the day“ = Mehrmahlzeiten-Plan
- [ ] Ab ~400 kcal Rest: Plan aus mehreren Mahlzeiten (z. B. Mittag/Snack/Abend), Anzahl dynamisch nach Rest-kcal und Uhrzeit (nur noch kommende Mahlzeiten).
- [ ] Unter ~400 kcal: eine Kleinigkeit statt Plan.
- [ ] Logik (Anzahl/Slots/kcal-Aufteilung) als reine Funktion in `lib/ai/` mit Test; KI füllt nur Inhalte.
- [ ] Ergebnis pro Mahlzeit einzeln auf den Teller übernehmbar, mit Uhrzeit.

### 9. Vorschläge nicht nur aus eigener Datenbank
- [ ] KI darf neue Lebensmittel/Gerichte vorschlagen (Name + Menge).
- [ ] Nährwerte: zuerst Open Food Facts suchen (bester Treffer, wählbar); ohne Treffer KI-Schätzung.
- [ ] Geschätzte Werte sichtbar als „Estimated – check this value“ markiert; nichts wird ohne Bestätigung gespeichert.
- [ ] Alle Summen/Restwerte rechnet weiter die App (`recompute.ts`).
- [ ] Schema + Validierung in `lib/ai/schemas.ts` / `validate.ts` erweitern (Tests).
- [x] CLAUDE.md §5 Punkt 2 ergänzt (Ausnahme: geschätzte Nährwerte, Reihenfolge Katalog → OFF → Schätzung, immer markiert).

### 10. Sprache über das gewählte Modell
Dateien: `platform/speech.ts`, `components/ai/DescribeFlow.tsx`, `platform/ai/openaiCompatible.ts`
- [x] Aufnahme per `MediaRecorder`, Audio als `input_audio` an das Sprach-Modell (Funktion „Speech“).
- [x] Modell gibt Transkript bzw. direkt die Lebensmittel-Struktur zurück (gleiches Schema wie F1).
- [x] Modell kann kein Audio → Fehlermeldung mit zwei Aktionen: „Change model“ (springt zu More → AI assistant → Speech) und „Use browser speech recognition“.
- [x] Consent-Text anpassen (Audio verlässt das Gerät); Mikrofon-Berechtigung (APK) geprüft: `RECORD_AUDIO` steht im Manifest, Capacitors `BridgeWebChromeClient` fragt sie bei `getUserMedia` zur Laufzeit ab (kein Plugin nötig); Format: `MediaRecorder` webm/ogg/mp4 je nach Browser, auf dem Gerät nach 16-kHz-WAV gewandelt (Fallback: Container unverändert).
- [x] e2e mit abgefangenem Provider-Call.

### 11 + 12 + 13. Mehrere Modelle, Namen, Zuweisung
Dateien: `views/settings/AiSettings.tsx`, `lib/appState.ts` (`settings.ai`), `lib/ai/provider.ts`, `lib/ai/defaults.ts`, `platform/ai/run.ts`
- [x] Ein Anbieter + ein Key für alle Modelle (vorerst).
- [x] Modellliste live von `GET {baseUrl}/models` (OpenRouter-kompatibel), durchsuchbar, Filter/Badges für Bild- und Audio-Eingabe; offline/Fehler → manuelle ID-Eingabe.
- [x] Mehrere Modelle speichern: `{ id, modelId, name }`, Name frei vergebbar.
- [x] Zuweisung pro Funktion: Label photo, Describe (text), Speech (audio), What fits → je ein gespeichertes Modell.
- [x] Warnung, wenn zugewiesenes Modell die Fähigkeit nicht meldet (z. B. kein Audio).
- [x] Migration bestehender Einstellung (bisheriges Modell → Eintrag, allen Funktionen zugewiesen).
- [x] CSP prüfen (`vite.config.ts`, `web/security-headers.inc.template`) für `/models`-Abruf.
- [x] Server-Route (`api/server.js`): Modellwahl pro Anfrage durchreichen.

## Abschluss
- [ ] `npm test`, e2e (`a11y.spec.ts`, `ai.spec.ts`), Kontrast-Test.
- [ ] Texte in `i18n/de.ts` ergänzen.
- [ ] CLAUDE.md-Abschnitte (Overview, AI) aktualisieren.
