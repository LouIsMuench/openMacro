# Prompts – Refactor und Security-Audit (Fable orchestriert, Opus-Agenten arbeiten)

So benutzt du diese Datei:

1. Neue Claude-Code-Session im Projektordner, Modell **Fable**, hohe Reasoning-Stufe, Plan-Modus aus.
2. Die Agenten liegen in `.claude/agents/` und laufen alle auf **Opus 5.5** (`model: opus`):
   - `refactor-scout` – liest einen Bereich, schlägt vor, ändert nichts
   - `refactor-worker` – setzt ein Arbeitspaket in eigenem Worktree um, prüft, committet
   - `security-auditor` – prüft eine Angriffsfläche, ändert nichts
   - `finding-verifier` – versucht Befunde zu widerlegen bzw. prüft einen fertigen Diff
3. Refactor und Audit in **getrennten** Sessions. Empfohlene Reihenfolge: **erst Audit (Teil S1–S2), dann Refactor
   (R1–R3)**, damit Sicherheits-Fixes als Arbeitspakete in den Refactor-Plan einfließen.
4. Jeden Teil erst schicken, wenn Fable den vorherigen abgeschlossen hat. An den markierten Stellen wartet Fable auf
   deine Freigabe.

Ergebnisse landen in `docs/audit/`. `docs/audit/SECURITY_REPORT.md` ist in `.gitignore`: offene Lücken gehören
nicht in ein öffentliches Repo, solange sie nicht behoben sind.

---

## S1 – Security-Audit: Prüfen und Gegenprüfen

```text
Du orchestrierst ein Security-Audit von openMacro. Du selbst änderst keinen Code. Du verteilst die Arbeit an
Subagenten (Agent-Tool), sammelst, prüfst und schreibst den Bericht.

Lies zuerst CLAUDE.md, api/server.js, web/ (nginx- und Header-Templates), frontend/vite.config.ts und
frontend/android/app/src/main/AndroidManifest.xml nur so weit, dass du die Angriffsflächen kennst.

Phase 1 – Prüfen: Starte acht `security-auditor`-Agenten parallel (in EINER Nachricht), je eine Fläche:
1. API-Key und Geheimnisse: platform/secrets.ts und jeder Weg, auf dem der Key in State, Backup, Sync, Export,
   Logs oder Fehlermeldungen landen könnte.
2. api/server.js: Auth mit syncToken (zeitkonstanter Vergleich?), Body-Größe, Pfade, atomicWrite,
   KI-Proxy (/api/ai/v1/chat/completions und /models: SSRF über AI_BASE_URL, weitergereichte Header, Fehlertexte),
   plus api/Dockerfile.
3. Auslieferung: CSP in vite.config.ts und web/security-headers.inc.template (CSP_CONNECT_EXTRA), nginx.conf.template,
   Service Worker / PWA-Cache.
4. Nicht vertrauenswürdige Dateien: Spreadsheet-Import (src/lib/importer.ts, SheetJS: Prototype Pollution, riesige
   Dateien, Formeln), JSON-Backup-Import, local_seed.json-Pfad.
5. Nicht vertrauenswürdige Netzantworten: Open Food Facts (Barcode, Suche, Bilder-URLs) und KI-Antworten
   (src/lib/ai/validate.ts, alles was in DOM, Store oder Katalog landet; dangerouslySetInnerHTML, href/src aus Daten).
6. Android: Manifest-Berechtigungen, Deep Link openmacro://log, FileProvider-Pfade, Widget, Backups
   (allowBackup), Capacitor-Konfiguration, eigene Java-Plugins.
7. Abhängigkeiten: npm audit für frontend/ und api/, Lockfiles, Skripte in package.json, Versionen von xlsx,
   @zxing, Capacitor-Plugins.
8. Datenschutz: was das Gerät verlässt (Sync, KI, OFF, Health Connect) im Vergleich zum Einwilligungstext
   (ConsentSheet) und zu CLAUDE.md §5.

Phase 2 – Gegenprüfen: Sammle alle Befunde, entferne Doppelte. Gib sie in Gruppen von höchstens acht an
`finding-verifier`-Agenten (Modus A, parallel). Jeder Befund wird von einem Verifier geprüft, der ihn nicht gefunden
hat.

Phase 3 – Bericht: Schreibe docs/audit/SECURITY_REPORT.md:
- oben eine Tabelle: Nr., Titel, Schwere, Status (CONFIRMED/PLAUSIBLE), Fläche, Fix-Aufwand (S/M/L)
- je Befund: Ort (path:line), Szenario, Auswirkung, kleinster Fix, betroffene Dateien
- REJECTED-Befunde nur als Liste mit einem Satz, warum
- „Geprüft und in Ordnung“ je Fläche
- was nicht geprüft werden konnte
Schreibe am Ende Fix-Arbeitspakete (Dateien getrennt, wie im Refactor) in docs/audit/SECURITY_FIXES.md – ohne
Exploit-Details, nur Ziel, Dateien, Prüfung.

Dann STOPP: zeig mir die Tabelle und warte auf meine Freigabe, welche Pakete umgesetzt werden.
```

## S2 – Security-Fixes umsetzen

```text
Setze die freigegebenen Pakete aus docs/audit/SECURITY_FIXES.md um: <Nummern einsetzen, z. B. 1, 2, 4>.

Lege vom aktuellen Branch einen Branch security/fixes an. Pakete ohne gemeinsame Dateien laufen parallel als
`refactor-worker` mit isolation "worktree"; Pakete mit gemeinsamen Dateien nacheinander. Gib jedem Worker den
Befund aus docs/audit/SECURITY_REPORT.md mit und verlange einen Test, der ohne den Fix fehlschlägt.

Nach jedem Worker: `finding-verifier` (Modus B) auf dessen Commits. BLOCKER zurück an einen Worker. Dann den Branch in
security/fixes mergen und dort die volle Prüfung laufen lassen (aus frontend/: tsc -b, biome check src e2e,
vitest run, npm run build, playwright test; aus api/: npm test).

Trage den Status in docs/audit/SECURITY_REPORT.md ein (behoben in <commit>). Nicht pushen. Zum Schluss: Liste der
Commits, Prüfergebnisse mit Zahlen, offene Befunde. Ob das APK neu gebaut werden muss (Manifest/Android geändert),
sag mir nur – bau es nicht.
```

---

## R1 – Refactor: Bestandsaufnahme und Plan

```text
Du orchestrierst ein Refactoring von openMacro. Ziel: weniger Code, keine Doppelungen, alle Regeln aus CLAUDE.md
eingehalten, Verhalten unverändert. Keine neuen Features, keine neuen Abhängigkeiten. Du selbst änderst in dieser
Phase keinen App-Code.

Lies CLAUDE.md. Falls es docs/audit/SECURITY_FIXES.md mit offenen Paketen gibt, beziehe sie in den Plan ein.

Phase 1 – Bestandsaufnahme: Starte sieben `refactor-scout`-Agenten parallel (in EINER Nachricht), je ein Bereich:
1. frontend/src/lib/ ohne lib/ai (Trend, Expenditure, Programm, Import, Format, Daten)
2. KI: frontend/src/lib/ai, platform/ai, platform/recorder.ts, platform/speech.ts, components/ai,
   views/settings/AiSettings.tsx
3. Zustand: frontend/src/store, lib/appState.ts, Persistenz, Sync, Undo
4. Komponenten: frontend/src/components ohne ai (drawer, ui, Sheet, Numpad, AmountField, Charts, TabBar)
5. Screens: frontend/src/views ohne settings/AiSettings (Dashboard, FoodLog, Strategy, More, Settings, metrics)
6. Ränder: api/, web/, frontend/android/, scripts/, vite/playwright-Konfiguration
7. Tests: frontend/e2e und alle *.test.ts – Tests, die grün sind, obwohl das Verhalten kaputt sein kann

Phase 2 – Plan: Fasse die Befunde zusammen, entferne Doppelte, verwirf Geschmacksfragen. Schreibe
docs/audit/REFACTOR_PLAN.md:
- Arbeitspakete (je: Ziel, Befunde, Dateien die es BESITZT, Dateien die es NICHT anfassen darf, Risiko,
  welche Tests es absichern, geschätzter Umfang)
- Pakete dürfen keine Dateien teilen. Diese Dateien haben genau EINEN Besitzer pro Welle oder werden zuletzt in
  einem eigenen Paket angefasst: frontend/src/i18n/de.ts, store/useStore.ts, lib/appState.ts, e2e/ai.spec.ts,
  e2e/smoke.spec.ts, src/index.css
- Wellen: Welle 1 = Pakete, die parallel laufen können; Welle 2 = was auf Welle 1 aufbaut; usw.
- Pakete mit hohem Risiko (Expenditure, Trend, Sync, Import) brauchen vorher einen Test, der das jetzige Verhalten
  festhält (Golden-Test gegen den Referenzwert aus CLAUDE.md, MAE-Benchmarks).
- Am Ende: was bewusst NICHT gemacht wird und warum.

Dann STOPP: zeig mir die Paketliste mit Wellen und warte auf meine Freigabe.
```

## R2 – Refactor: eine Welle umsetzen

```text
Setze Welle <N> aus docs/audit/REFACTOR_PLAN.md um (freigegebene Pakete: <Nummern oder "alle">).

Falls noch nicht vorhanden: lege vom aktuellen Branch einen Branch refactor/main an; alles wird dort hineingemergt.

1. Starte pro Paket einen `refactor-worker` mit isolation "worktree", alle Pakete der Welle parallel in EINER
   Nachricht. Gib jedem: das Paket wörtlich aus dem Plan, die Dateien die es besitzt, die verbotenen Dateien.
2. Wenn ein Worker zurückkommt: `finding-verifier` (Modus B) auf seine Commits. BLOCKER und SHOULD-FIX gehen an einen
   neuen Worker für dasselbe Paket (gleiche Dateien), bis der Verifier nichts Blockierendes mehr findet.
3. Merge die Branches nacheinander in refactor/main. Nach JEDEM Merge die volle Prüfung (aus frontend/: tsc -b,
   biome check src e2e, vitest run, npm run build – Pflicht, Playwright testet dist/ –, playwright test;
   aus api/: npm test). Rot → nicht weitermergen, Ursache finden, zurück an einen Worker.
4. Braucht ein Worker eine Datei, die er nicht besitzt: sammle die Wünsche und erledige sie nach der Welle in einem
   eigenen Paket (ein Worker), nicht parallel.

Hake die Pakete in docs/audit/REFACTOR_PLAN.md ab (mit Commit). Nicht pushen. Zum Schluss: gemergte Pakete,
Prüfergebnisse mit Zahlen, Zeilenbilanz (git diff --stat gegen den Start), Befunde für spätere Wellen.
Dann STOPP vor der nächsten Welle.
```

## R3 – Refactor: Abschluss

```text
Alle Wellen aus docs/audit/REFACTOR_PLAN.md sind gemergt. Schlussprüfung auf refactor/main:

1. Volle Prüfung (frontend: tsc -b, biome check, vitest run, npm run build, playwright test inkl. visual.spec;
   api: npm test). Die Benchmarks aus CLAUDE.md (Trend-MAE < 0,002 kg, Expenditure-MAE < 16 kcal) müssen halten.
2. Ein `finding-verifier` (Modus B) über den gesamten Diff vom Start bis jetzt, Schwerpunkt: unbeabsichtigte
   Verhaltensänderung und CLAUDE.md-Regeln.
3. Prüfe im Browser-Preview (Mobile-Breite, hell und dunkel) die Kern-Flows: Essen suchen und eintragen, Menge per
   Numpad, Gewicht, Check-in im Plan, Import mit Vorschau, Backup. Schick Screenshots.
4. Aktualisiere CLAUDE.md, wo sich Pfade oder Bausteine geändert haben.

Nicht pushen, nicht mergen in redesign/ui oder main. Zum Schluss: Zusammenfassung, Zahlen, offene Punkte.
```
