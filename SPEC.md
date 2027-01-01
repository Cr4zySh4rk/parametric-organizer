# Parametric Organizer: build contract

Plain ES modules (no TypeScript, no framework), Node 22, `manifold-3d` 4 for solids. mm, Z up, organizer front is -Y, organizer centered on X/Y with its underside at z = 0.
`src/core/*` runs in Node and in a browser worker: no DOM, no Node imports. Settings: `src/core/params.js` (`normalize`, `resolve`). Layout: `src/core/layout.js`. Solids: `src/core/kernel.js` (`k`). Don't change those three files' existing exports; ask in your report if you must, small additions are fine.
Code style: compact, readable, a short comment where a number needs a reason. Comments use plain words. No dead code. British/American: American spelling.

## Part (what every builder returns, in an array)
```
{ id, name,              // 'lid-b3', 'Lid: M3 x10'
  kind,                  // 'organizer' | 'lid' | 'bin' | 'caseBase' | 'caseLid' | 'lever' | 'hook'
  bodies: [{ name, slot, solid }],   // slot: 'body' | 'lid' | 'text' | 'case' | 'latch' = key of params.colors. Bodies of one part share one frame and must not overlap
  toBed,                 // 4x4 column-major array: assembly frame -> lying on the bed as printed, lowest point z = 0
  joint,                 // null or { origin, axis, open } for the preview: rotate by `open` degrees about it to show it open
  print: { walls, infill } }
```
Solids are in ASSEMBLY position (organizer frame, everything closed). Repeated parts (levers) are separate entries with their own position.
All solids must be valid, watertight, single-piece (`solid.decompose().length === 1` for structural bodies; text bodies can be many), printable without supports in the `toBed` pose.

## Files and owners
A `src/core/case.js`: `buildCase(k, p, content, text)` -> parts, plus `caseInfo(p, content)` -> { outer: {l, w, h}, latches, filament: [{ length, count, use }], notes: [string] }.
B `src/core/organizer.js`: `buildOrganizer(k, p, content, text)` -> parts (tray + lids, or Gridfinity bins + lids), `src/core/gridfinity.js` (`plateCutter`/`baseplate` used by A too), `src/core/lid.js`, `src/core/text.js`.
C `src/core/threemf.js`, `src/core/plates.js`.
D UI: `src/ui/*`, `src/worker.js`, `build.mjs` (later).
`content = resolve(p)`. `text` is the object from `makeText(k, fonts)` in text.js.

## text.js (B)
`makeText(k, fonts)`; `fonts` = { [family]: { regular: ArrayBuffer, bold: ArrayBuffer } } TTF. Port the text code in /home/claude/web/app.js (line breaking on spaces, "largest that fits", stroke check, missing letters).
`text.plan(label, { w, d, size, font, bold })` -> { shape: CrossSection|null centered on 0, mm, warn }.
`text.apply(k, solid, plan, { x, y, top, turn, style, depth, color, slot })` puts it into a flat face at z = top looking down +Z, and returns { solid, inlay } (inlay null when there is no second color). These faces are printed FACE DOWN, so nothing may stand above `top`:
- engraved: cut `depth` deep. With color: the inlay is a further 0.4 mm under the cut's floor.
- embossed: a rounded panel (text bounds + 1.2 mm) is sunk by `depth`, with the letters standing in it level with the face. With color the letters are the inlay.
- embedded: letters filled flush; the inlay is `depth` thick. With color off, treat as engraved (there would be nothing to see) and say so in warn.
Face must keep at least 0.6 mm under the deepest cut; reduce depth otherwise.

## Organizer and lids (B)
Reference, printed and approved by the user: ref/organizer-tray.part.txt and ref/organizer-lid.part.txt (Partdown source; `snap` = 3, `reach` 0.65). Keep every fit number: hinge line 2 mm under the rim and 2.3 mm in from the wall behind, pin d 1.85 in 2.1 holes, side_gap .2, bump, groove, notch 2.4 deep, keeper pads, guide pad. The reference's level ledge is left out: once the notch is cut only a dead sliver of it remains. Port them to a lid builder in a local frame (hinge along local X, opening edge at local -Y), then place it in 4 orientations.
- Walls are p-dependent (`content.wall`, 1.6 with lids), same both ways here (the reference had 1.2 between rows).
- Hinge holes are BLIND, 0.8 mm deep from each bin's own side, so unrelated neighbours never meet; two in line become one through hole.
- The hinge edge must not have a rounded opening corner. Choose per bin: hinge at the back (+Y) if both back corners are square; else at the front; else left/right (lid turned 90 deg) if that side is square; else keep the hinge at the back and thicken that wall inward locally until the hinge clears the round. Then rows line up: where one bin of a row (same y span) hinges at the front, the others in it that hinge at the back and have square front corners do too. `joint.open` is 95, less where two open lids would meet. The snap finger and the guide pad follow the reference's `corner` handling when an opening-edge corner is round.
- The label always reads from the front (-Y), whatever the lid's orientation.
- A bin gets a lid if its opening is at least 14 x 14 mm, else it is left open and gets a note. For long lids keep the pins' and snap's size. Lids wider than 60 mm get tabs up to 14 mm wide.
- Without lids, or where a bin has none, the label goes nowhere (say so in notes). `buildOrganizer` may attach `notes` to the returned array: `parts.notes`.
- Tray: outside l x w x h, corner radius, 1.5 mm bevel at the bottom edge, 0.7 mm at the rim, 1.2 mm sloped floor edges (skip where a bin is too small), floor thickness p.size.floor. Inner corner radius = corner - wall where a bin sits in the organizer's corner.
- Lid thickness 1.8. print: tray walls 3 infill 20; lids walls 3 infill 100, printed face down.
## Gridfinity (B)
Standard: 42 mm pitch, bin 41.5 per square with r 3.75, height 7 mm units including the foot. Foot from the bottom: 0.8 at 45 deg, 1.8 straight, 2.15 at 45 deg (4.75 total), one foot per square, 35.6 -> 37.2 -> 41.5 wide. Baseplate pocket per square, from the bottom: 0.7 at 45 deg, 1.8 straight, 2.15 at 45 deg (4.65), 42 wide at the top, corner radius 4 there. Export `platePockets(k, cols, rows, z)` (solid to subtract, for A) and test that a bin's foot drops in with 0.2-0.3 mm clearance all round and no overlap.
Each bin is its own part with its own lid. No stacking lip, since the lids sit flush. Opening corners at the hinge end may have radius 0.5 (wall stays about 0.7 there).
Bin floor: at least 0.8 mm above the foot profile everywhere (flat floor at z = 5.5 is fine).

## Case (A)
"Exactly like" ref/base.part.txt, lid, lever, hook, main.asm (Partdown) and ref/stl/*.stl: same wall, rim band, ribs, bevels, hinge knuckles, axle holes with teardrop and flare, lugs, lever, hook, pocket, lip. Drop the car/transmitter/camera/cable fences, dips and magnet pad.
Reference frame: latch side is +X, hinges at -X, long side along Y. Build there, then rotate so that the latch side faces -Y (reference +X -> organizer -Y) and center on the organizer.
Inside = content + 2 x `p.case.play`. Corner: round_r = content.corner + play + t (6..11.5).
Acceptance: with the reference's own sizes (in_x, in_y, height, lid_h, round_r as in the reference) the lid, lever and hook must match the STLs in volume and by boolean difference to < 0.5 % of volume, and the base outside the dropped inside fittings likewise. Write that as a test.
Adapt to size: two latches and two hinges as the reference when the long side allows; one of each, centered, when it does not; more if the long side exceeds about 320. Ribs that would hit a latch, hinge or corner are left out or moved; the look stays.
Changed from the reference on the user's request: the latch snaps: its pivot and the hook's axle are moved so that closing stretches the hook over a hump 0.25 mm higher than where it ends (0.11 in the reference), with `p.case.snap` light, normal or firm changing only the hook; the hook has no dot; it has a 1.4 mm tooth that drops behind a ridge in the lid's pocket, so that it can't be knocked off with the lever shut; the base's ribs and lugs end in the foot's 45 degree bevel; the lid's ribs end in the same 45 degree cut, flush with its top.
Height: the case follows the content; no empty space under it. The organizer's top stands up into the lid (that is how it is lifted out: at least 8 mm to grip, 6.1 mm for the lowest). From a base of 37 mm up the latch is the reference's. Below that `latchSize(zs)` moves its pivot up and shortens the lever, the rim band gets a bay for the lever, and the lid gets lower too (`p.case.lidH` is the most it may be, 14 the least). The hook's motion never changes: a shorter throw makes the lever hit the hook before it is free. Organizers and bins are at least 21 mm (3 Gridfinity units) high, the least that the smallest latch fits, so nothing is ever raised.
Snug: no wiggle when shaken, still lifts out by hand. Side play plus small vertical crush ribs inside the base walls (half-round, tapered lead-in at the top, 0.04 mm interference with the content at the default play of 0.25, firmer below and free from about 0.35: 0.12 was hard to slide in print, 2-3 per side, clear of corners) and the case lid's inside, one plain flat face (the user's choice, no ribs) that stops 0.15 mm above the content's flat top. Check the swing of the case lid over the raised content by rotating it in steps.
Gridfinity: the base's floor carries the baseplate: `platePockets` cut from a slab fused with the floor and walls. Bins drop into it; the crush ribs then act near the bins' tops.
Title text (`p.case.title`) on the case lid's flat top, same text rules, reading from the latch side.
print: base/lid walls 3 infill 20; lever/hook walls 4 infill 100. Axles are 1.75 mm filament (lengths in caseInfo), never printed.

## Plates and 3MF (C)
Plate size is automatic (user's rule): 180 x 180, and when the biggest part needs more, every plate grows to fit it (never past the bed). `plateFor(p, biggest)` in params.js gives the size and the printer to name. If the chosen printer can't hold the part, the smallest printer of the same maker that can takes its place; if none can, the choice stays and the part is left out as too big (a Bambu choice becomes the H2S, as before). `biggest` is the largest side of the largest part after the best 90 degree turn. A part is "too big" only if `fits` is false.
Printers (`PRINTERS`, grouped by maker): six Bambu, 21 others, and `custom`, whose bed is `p.bed` (100 to 600 mm) and never changes. Other makers' bed sizes and preset names come from OrcaSlicer's profiles; reserved areas, prime tower widths and a centred origin (Adventurer 5M) are in `BEDS` in plates.js.
`packPlates(items, { plate, margin: 4, gap: 3 })`: items { part, w, d } from each part's bed footprint; may turn 90 deg; plates never mix families (tray / Gridfinity bins / bin lids / case base / case lid / levers and hooks, named Tray, Bins, Lids, Case base, Case lid, Latches, then "Lids 2"...); within a family the fewest plates, each a compact, roughly square cluster with a 3 mm gap, centered in the working square; returns { plates: [{ name, items: [{ part, x, y, turn }] }], tooBig: [part] }. A part over 172 mm may use margin 1 before it counts as too big.
`write3mf({ plates, p })` -> Uint8Array, a Bambu Studio project that opens as many plates, one object per part with one <part> per body, extruder numbers per color, per-object walls and infill. For an OrcaSlicer printer it names that maker's presets and also writes the bed's outline and height (never G-code): Orca installs a maker's presets only once one of its printers is added, and otherwise warns "Customized Preset" and uses generic settings. Custom beds have no project file.
`writePlates({ plates, p })` -> a zip with one plain core 3MF per plate ("1 Tray.3mf", ...), for slicers that ignore plates. One object per part, one mesh holding all its bodies, core base materials for color, and Slic3r_PE_model.config for PrusaSlicer's volumes, extruders, walls and infill. Vertices are in place on the bed and items have no transform (PrusaSlicer 2.7.2 would apply it to the first volume only). Offered for every non-Bambu printer and custom; it is the main download for Prusa and custom.
