# App-Icon-Prompts (Nano Banana Pro)

Auftrag für ein neues openMacro-App-Icon. Die Prosa hier ist deutsch, die Prompts selbst sind englisch –
Bildmodelle folgen englischen Prompts verlässlicher.

## Warum überhaupt neu

Das aktuelle `frontend/public/icon.svg` ist für ein Icon zu kleinteilig: zwei Achsen, eine Kurve, fünf Punkte
und drei Macro-Quadrate. Bei 48–64 px (Android-Launcher, Browser-Tab, Favicon) verschmelzen Punkte und
Quadrate zu Grau. Ziel ist **eine** Idee pro Icon mit dicken Strichen.

## Wie der Output in die App kommt

Alle PNGs (`pwa-192x192`, `pwa-512x512`, `maskable-icon-512x512`, `apple-touch-icon-180x180`, `favicon.ico`)
werden aus **einer einzigen** Quelle erzeugt: `frontend/public/icon.svg` via `frontend/pwa-assets.config.ts`.

1. Bild in Nano Banana Pro erzeugen (1:1, höchste verfügbare Auflösung, mindestens 1024 × 1024).
2. Ergebnis zu SVG nachzeichnen (Illustrator/Inkscape/Figma oder von Hand neu bauen – die Formen sind simpel).
   Alternativ `icon.svg` durch das PNG ersetzen und `images:` in der Config anpassen, dann aber mit ≥ 1024 px.
3. `cd frontend && npx pwa-assets-generator`
4. Light-/Sand-Variante ist optional – die App nutzt derzeit nur ein Icon; hebe sie für Store-Listing,
   README-Header und Social-Preview auf.

**Referenzbilder anhängen** (Nano Banana Pro nimmt Bild-Referenzen): `frontend/public/pwa-512x512.png` als
Farb-/Stil-Anker und `docs/screenshots/dashboard.png` für die Anmutung der App. Seitenverhältnis und Auflösung
in der Oberfläche einstellen, **keine** Midjourney-Flags wie `--ar` in den Prompt schreiben.

---

## Basis-Block (steht in jedem Prompt drin)

Dieser Block ist in den Varianten unten schon enthalten. Hier nur zum Nachschlagen / für eigene Varianten:

```text
Design a single mobile app icon, square 1:1, flat vector style, full-bleed solid background with no
transparency. The app is a calm nutrition and weight-trend tracker called openMacro.

Palette (use these exact hex values, no others):
- background #151312 (near-black warm charcoal)
- primary accent #d6a8e4 (soft plum)
- ink / light strokes #f4efe9 (warm off-white)
- teal #45b8ac, gold #e3b341, blue #7c9cf0 (only as small secondary marks)

Style: geometric, flat, no gradients beyond a very subtle one, no textures, no 3D, no glossy highlights,
no outer drop shadow, no skeuomorphism. Thick confident strokes with rounded caps, generous spacing,
high contrast. The feeling is calm, precise and data-driven, never aggressive or motivational.

Composition rules (critical):
- Keep the whole motif inside the central 60% of the square. The outer ring will be cropped by Android
  adaptive icon masks and iOS corner rounding.
- Do NOT draw rounded corners, a border, a frame, a device mockup, a phone, a sticker outline or a shadow
  into the image. The background must run edge to edge.
- Exactly one idea. The icon must still be readable at 48 pixels.

Do not include: any text, letters, numbers or logos; the colour red in any shade; dumbbells, barbells,
flames, bathroom scales, measuring tapes, muscles, before/after figures, apples, forks, knives, spoons,
plates, cutlery crossed in a circle; checkmarks; stock-icon clichés.
```

---

## Variante 1 – Trendlinie durch Rauschen

Der Kern der App: aus schwankenden Messwerten wird eine ruhige Kurve.

```text
Design a single mobile app icon, square 1:1, flat vector style, full-bleed solid background with no
transparency. The app is a calm nutrition and weight-trend tracker called openMacro.

Motif: one smooth, confident plum curve (#d6a8e4) sweeping gently from lower left to upper right with a
single soft dip in the middle — a trend line. Behind it, four or five small warm off-white (#f4efe9) dots
at about 40% opacity scattered slightly above and below the curve, like noisy daily measurements the line
smooths out. The curve is clearly dominant; the dots are a quiet whisper. No axes, no grid, no chart frame.

Palette (use these exact hex values, no others): background #151312, accent #d6a8e4, dots #f4efe9.
Style: geometric, flat, no gradients, no textures, no 3D, no glossy highlights, no outer drop shadow.
Very thick stroke with rounded caps — the curve should be roughly 1/8 as thick as the icon is wide.

Composition rules (critical):
- Keep the whole motif inside the central 60% of the square. The outer ring will be cropped by Android
  adaptive icon masks and iOS corner rounding.
- Do NOT draw rounded corners, a border, a frame, a device mockup, a sticker outline or a shadow into the
  image. The background must run edge to edge.
- Exactly one idea. The icon must still be readable at 48 pixels.

Do not include: any text, letters, numbers or logos; the colour red in any shade; dumbbells, flames,
bathroom scales, measuring tapes, muscles, before/after figures, cutlery, plates, checkmarks.
```

## Variante 2 – Offener Ring, drei Macros

Der offene Ring ist in der App bereits die Sprache für „Tag läuft noch“; die drei Segmente sind Protein,
Fett, Kohlenhydrate.

```text
Design a single mobile app icon, square 1:1, flat vector style, full-bleed solid background with no
transparency. The app is a calm nutrition and weight-trend tracker called openMacro.

Motif: one thick open ring, centred, with a clear gap of about 70 degrees at the top right — an unfinished
day. The ring is drawn in three arc segments that meet without gaps: teal #45b8ac, gold #e3b341 and blue
#7c9cf0, in that order clockwise from the gap. The remaining arc after the coloured segments is plum
#d6a8e4. Rounded stroke caps at both ends of the open ring. The ring interior stays empty background —
no number, no icon, no dot inside it.

Palette (use these exact hex values, no others): background #151312, ring segments #45b8ac, #e3b341,
#7c9cf0 and #d6a8e4.
Style: geometric, flat, no gradients, no textures, no 3D, no glossy highlights, no outer drop shadow.
Stroke weight roughly 1/7 of the icon width. Ring diameter about 58% of the icon width.

Composition rules (critical):
- Keep the whole motif inside the central 60% of the square. The outer ring will be cropped by Android
  adaptive icon masks and iOS corner rounding.
- Do NOT draw rounded corners, a border, a frame, a device mockup, a sticker outline or a shadow into the
  image. The background must run edge to edge.
- Exactly one idea. The icon must still be readable at 48 pixels.

Do not include: any text, letters, numbers or logos; the colour red in any shade; dumbbells, flames,
bathroom scales, measuring tapes, cutlery, plates, checkmarks; tick marks or scale markings on the ring.
```

## Variante 3 – Drei Balken, eine Linie darüber

Macros als Balken, die Trendlinie als verbindende Geste. Robusteste Form bei kleinen Größen.

```text
Design a single mobile app icon, square 1:1, flat vector style, full-bleed solid background with no
transparency. The app is a calm nutrition and weight-trend tracker called openMacro.

Motif: three thick vertical rounded bars of different heights standing on an invisible baseline, evenly
spaced — left bar teal #45b8ac and medium height, centre bar gold #e3b341 and tallest, right bar blue
#7c9cf0 and shortest. Above them, one single plum (#d6a8e4) line with rounded caps arcs gently from left
to right, passing just over the tops of the bars without touching them. No axes, no grid, no baseline
stroke, no labels.

Palette (use these exact hex values, no others): background #151312, bars #45b8ac, #e3b341, #7c9cf0,
line #d6a8e4.
Style: geometric, flat, no gradients, no textures, no 3D, no glossy highlights, no outer drop shadow.
Bars are wide and chunky with fully rounded tops, gaps between bars about half a bar width.

Composition rules (critical):
- Keep the whole motif inside the central 60% of the square. The outer ring will be cropped by Android
  adaptive icon masks and iOS corner rounding.
- Do NOT draw rounded corners, a border, a frame, a device mockup, a sticker outline or a shadow into the
  image. The background must run edge to edge.
- Exactly one idea. The icon must still be readable at 48 pixels.

Do not include: any text, letters, numbers or logos; the colour red in any shade; dumbbells, flames,
bathroom scales, measuring tapes, cutlery, plates, checkmarks.
```

## Variante 4 – Die Welle als Monogramm

Abstrakter, markenfähiger: die Trendkurve wird zur eigenständigen Form.

```text
Design a single mobile app icon, square 1:1, flat vector style, full-bleed solid background with no
transparency. The app is a calm nutrition and weight-trend tracker called openMacro.

Motif: a single continuous plum (#d6a8e4) stroke forming a calm wave — one shallow trough and one shallow
crest, like a horizontal letter S stretched flat — centred in the square with rounded caps. At the very end
of the stroke on the right sits one solid warm off-white (#f4efe9) dot, slightly larger than the stroke
width: today's measurement. Nothing else. The negative space around the wave is generous and quiet.

Palette (use these exact hex values, no others): background #151312, wave #d6a8e4, dot #f4efe9.
Style: geometric, flat, no gradients, no textures, no 3D, no glossy highlights, no outer drop shadow.
Single stroke, very thick, roughly 1/6 of the icon width, perfectly even weight along its whole length.

Composition rules (critical):
- Keep the whole motif inside the central 60% of the square. The outer ring will be cropped by Android
  adaptive icon masks and iOS corner rounding.
- Do NOT draw rounded corners, a border, a frame, a device mockup, a sticker outline or a shadow into the
  image. The background must run edge to edge.
- Exactly one idea. The icon must still be readable at 48 pixels.

Do not include: any text, letters, numbers or logos; the colour red in any shade; water, liquid, ocean or
wave imagery with foam; dumbbells, flames, bathroom scales, measuring tapes, cutlery, plates, checkmarks.
```

---

## Light-/Sand-Variante (für README, Store-Listing, Social-Preview)

An den gewählten Varianten-Prompt anhängen und die Palette-Zeile ersetzen:

```text
Change only the colours, keep the exact same motif, proportions and composition: background #f6f2ed
(warm off-white), primary accent #55306b (deep plum), secondary marks teal #29615b, gold #755214,
blue #3b5fc4. Everything else stays identical.
```

Für das Sand-Theme statt `#f6f2ed` das Hintergrund-Hex `#d9d1c7` nehmen.

## Nachschärfen (Edit-Prompt)

Nano Banana Pro kann ein bestehendes Ergebnis bearbeiten. Ergebnisbild anhängen und nur die Änderung nennen:

```text
Keep everything exactly as it is — same motif, same colours, same position, same background. Change only
this: make the stroke noticeably thicker and scale the whole motif down by about 15 percent so there is
more empty background around it. Do not add any new elements, text, shadow, border or rounded corners.
```

Weitere nützliche Einzeländerungen (jeweils statt des „Change only this“-Satzes):

- `Remove the small dots entirely and leave only the curve.`
- `Make the gap in the ring larger and move it to the top.`
- `Increase the contrast between the background and the motif.`
- `Centre the motif precisely and make the empty margins equal on all four sides.`

## Abnahme-Checkliste

- [ ] Auf 48 px verkleinert noch als eine Form erkennbar?
- [ ] Hintergrund randlos, keine eingebackenen runden Ecken, kein Schlagschatten?
- [ ] Motiv innerhalb der mittleren 60 % – ein Kreis-Crop schneidet nichts Wichtiges ab?
- [ ] Kein Rot, keine Schrift, keine Zahlen?
- [ ] Hex-Werte stimmen (Pipette prüfen), vor allem `#d6a8e4` und `#151312`?
- [ ] Auf dunklem **und** hellem Launcher-Hintergrund getestet?
