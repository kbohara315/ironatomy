# Mobile revamp: task plan

Branch: `revamp/mobile-ui-sdk`. Builders never review their own work. Nothing merges to `main` without the owner's OK.

## Baseline (2026-12-17) and targets

Phone viewport 390x844, production build. Measured with `tools/measure.mjs`. Timings use 4x CPU slowdown in headless Chrome with software 3D, so only compare them with runs of the same script.

| Metric | Now | Target | Gain |
|---|---|---|---|
| Taps from opening the app to a playing exercise | 3 or more | 0 (next exercise: 1) | - |
| Open the library | 197 ms, 2,586 elements | <= 20 ms, <= 260 elements | 10x |
| Pick an exercise: until the next frame is drawn (`firstFrameMs`) | about 710 ms | <= 71 ms | 10x, unproven |
| Download on a repeat visit | not cached beyond host defaults | about 0 KB, works offline | > 10x |
| Triangles drawn in the default view | 344,574 | as few as possible with an identical picture | measured in G1 |
| Compressed download before play works | 2,357 KB | as small as possible at full detail | measured in G1 |
| Handwritten app code (below) | 2,073 lines | <= 1,035 lines | 2x less |

App code = index.html + main, viewer, model, style, solver, props, motion, studio, catalog.
Exercise content (clips 2,612 + exercises 755 + structures 322 = 3,689 lines) is data for 219 exercises and stays.

**Full detail is fixed.** No lighter model, no decimation, no lower resolution than today, on any device. Speed comes from not drawing what cannot be seen, loading later what is not needed yet, and less work per frame. The Simplified layer is removed.

Rejected: baking animations to files. It makes the solver 8x faster, but the solver costs only 0.12 ms a frame on this desktop, and baking turns 52 KB of compressed code and exercise data into about 840 KB of files.

## Rules for every task

- Use UI SDK's Web Components (`@ui-sdk/web`, `@ui-sdk/core`, exact version 0.1.0-beta.25) for every control it covers. No React.
- Touch only the files the task owns. Delete what you replace in the same task.
- Touch targets at least 44 px, keyboard and screen reader support, reduced motion respected.
- `npm test` and `npm run build` pass. Report the before and after numbers.

## Tasks

| ID | Owner | Task | Owns | Needs |
|---|---|---|---|---|
| T0 | Opus 5.5 (lead) | Repeatable measuring script; fix the viewer interface both builders code against | `tools/measure.mjs`, this file | - |
| S1 | Sonnet 5.5 | Sheet shell: Drawer at low/half/full, player bar, previous/next, opens playing | `index.html`, `main.js`, `style.css`, `package.json` | T0 |
| G1 | GPT-6.1 Terra | Same full-detail picture for less work: skip surfaces that are never visible, split loading by layer, remove Simplified | `model.js`, `viewer.js`, `studio.js`, `public/models`, `tools/` | T0 |
| R1 | Opus 5.5 + GPT-6.3 Astra | Review S1 and G1 | read only | S1, G1 |
| S2 | Sonnet 5.5 | Library and navigation: muscle tap filters, chips, search, remembered equipment, recents, link per exercise, back button | as S1 | R1 |
| G2 | GPT-6.1 Terra | Move push-up, squat and curl to the shared clip format; delete the old path, its JSON files and special cases | `motion.js`, `solver.js`, `clips/`, `model.js`, `viewer.js`, `test/` | R1 |
| G3 | GPT-6.1 Terra | Instant exercise switching: precompute camera framing | `viewer.js`, `model.js`, `clips/`, `tools/` | G2 |
| G4 | GPT-6.1 Terra | Render small WebP pictures for all 219 exercises; offline cache | `public/thumbs`, `tools/`, `public/sw.js` | G2 |
| S3 | Sonnet 5.5 | Visual polish, desktop side panel, landscape, delete unused CSS | as S1 | S2, G4 |
| R2 | Opus 5.5 + GPT-6.3 Astra | Final review of the whole branch | read only | all |
| T1 | Opus 5.5 (lead) | Fix small findings, rerun measurements, final report | all | R2 |

## UI SDK use

Drawer: main sheet. Segmented Control: view and layer. Toggle group: body-area chips. Slider: timeline. Combobox: search. Menu and Switch: the "more" menu and labels. Toast: loading and errors. Dialog: credits.
Load the 3D view first and the SDK's search code only when search opens.

## Review focus

- Opus 5.5 (fresh session): mobile flow, accessibility, UI SDK use, leftover code.
- GPT-6.3 Astra (high effort): 3D correctness, performance claims, memory leaks, race conditions, test gaps.
- A finding needs a file, a line and a way to reproduce it.

## Viewer interface (T0)

S1 and G1 run at the same time. Both code against this:

- `createViewer(select, viewChanged, framingChanged)` keeps its current methods and gains `inset(px)`: the bottom `px` of the canvas are covered by the sheet, so framing and labels use only the area above. The viewer stops reading `#camera-row`.
- `inset` is called on every sheet move, so it must be cheap and must not resize the canvas.
- `loadModel()` resolves when the Muscular view can be shown and played. `model.need(mode)` returns a promise that resolves when that layer is loaded; await it before painting the layer.
- `model.loadSimple` and the `simplified` mode no longer exist.
- The viewer still uses `canvas`, its parent element, `#annotations`, `#ground` and `#tooltip`.
- `push_up.json` and `squat.json` are fetched by `main.js` until G2.

## Status (2026-12-17)

S1, G1 and R1 are done. `firstFrameMs` replaced the old scripted number, which stopped before the new exercise was drawn. After S1 and G1 it is 529 to 745 ms, so no real gain yet. G2 and G3 are done together by one builder.

G2 and G3 are done. Measured with `GPU=1` (Intel UHD 620, 4x CPU slowdown, three runs each):

| Metric | Original | After G3 |
|---|---|---|
| Open the library / switch body area | 192 to 201 ms | 18 to 19 ms |
| Tap until the exercise is drawn | 358 to 390 ms | 116 to 132 ms |
| Frame rate | 61 | 61 |
| Download | 2,357 KB | 1,855 KB |

Earlier numbers used software 3D, which hid the gains in slow drawing.

S2 is done. App code is 1,921 lines: S2 added features (muscle filter, typo-tolerant search, recents, links, share). S3 should remove more than it adds.

## Final measurements before R2 (GPU=1, idle machine, three runs each)

| Metric | Original | Now |
|---|---|---|
| Open the library / switch body area | 202 to 231 ms | 22 to 25 ms |
| First exercise picked, until drawn | 360 to 398 ms | 96 to 114 ms |
| Later exercises, until drawn | 151 to 208 ms | 37 to 47 ms |
| Download until play works | 2,357 KB | 1,868 KB |
| Repeat visit | not cached beyond host defaults | 0 KB |

S1, S2, S3 and G1 to G4 are merged. The earlier `firstFrameMs` also switched body area in the same instant, which no person does.

## After R2 (2026-12-17)

All 12 findings of the final Opus review are fixed and checked in Chrome with real taps and typing. Three more `GPU=1` runs: body area 21 to 23 ms, first pick 94 to 112 ms, later picks 38 to 59 ms, download 1,875 KB, 61 frames per second.

App code is 1,891 lines, or 1,948 with `library.js` and `fit.js`. The 1,035 target was missed: both reviewers agree it would mean dropping features.

Open: try it on a real phone, then the owner decides about `main`.
