# Parametric Organizer

A web app that designs a 3D-printable parts organizer, and a rugged case that fits it, then exports the lot as one multi-plate 3MF for Bambu Studio or OrcaSlicer, or as one 3MF per plate for other slicers.

**Open it here: https://cr4zysh4rk.github.io/parametric-organizer/**

Or download [`docs/index.html`](docs/index.html) and double-click it. It is one file that works offline on Windows, macOS and Linux, and nothing leaves your computer.

## What it makes

- **Organizer:** set the outside length, width, height and corner radius (0 for square corners). Drag across bins to join them into a bigger one, split any bin, drag any wall, or type a bin's exact width and depth. Bins can all be different.
- **Snap-on lids:** each bin of at least 14 x 14 mm gets a hinged lid that clicks shut.
- **Gridfinity:** turn on "Make compatible with Gridfinity" and every bin becomes its own part on 42 mm squares, with a baseplate built into the case floor.
- **Rugged case:** sized around the organizer, in height too, with ribs, hinges and lever latches. Small ribs keep the organizer from rattling, and it stands above the rim so that you can lift it out.
- **Labels:** engraved, embossed or embedded (flush), with an optional second color for an AMS.

## The 3MF

- Trays, bin lids, case base, case lid, latches and Gridfinity bins each get their own plates, packed 3 mm apart.
- Plates are 180 x 180 mm, or the size of your bed if that is smaller. If a part is bigger than 180 mm, every plate grows to fit it. If your printer can't hold it, the file is set up for a bigger one of the same maker and the app says so. If that maker has none, the part is left out and the app says that too.
- Colors, walls and infill are set per part.

Pick your printer: Bambu Lab, Creality, Prusa, Anycubic, Elegoo, Sovol, Flashforge, Qidi, Voron, or your own bed size.

**Bambu Lab:** one download. In Bambu Studio, open it **as a project**, or the plates are lost. It names Bambu's own presets, so use a Studio version that has your printer.

**Other makers:** there are two downloads.

- *3MF project for OrcaSlicer* keeps the plates and names that printer's own presets. **Add the printer in OrcaSlicer before you open the file.** If you have not, Orca shows a "Customized Preset" warning and fills in generic settings, including a start G-code that is not your printer's: do not print that. The preset names are those of OrcaSlicer 2.5. An older Orca may lack some of them and shows the same warning.
- *One 3MF per plate (.zip)* is for PrusaSlicer, Cura and other slicers that ignore plates. Each file is one plate, centered on the bed. PrusaSlicer also gets which extruder prints what, and per-part walls and infill; the colors are also in the file the standard 3MF way, which not every slicer reads. It is the main download for Prusa printers and custom beds.

Colored labels need a multi-material unit, or turn their color off. Always check the preview before you print.

## Putting it together

- No part needs supports.
- The case hinges and latches turn on pieces of 1.75 mm filament. The app lists the lengths to cut.
- To fit a bin lid, stand it upright, push one hinge pin fully into its hole, then press the other side straight down until it clicks.

The lids' hinge and snap come from a design that was printed and refined on a real printer. The case is a resized version of one that was printed for an RC car. Its snug-fit ribs, and the smaller latch that cases for trays under about 45 mm get, have not been tested in print yet. Print a small case first.

## Building it

```
npm install
npm test        # geometry, layout, plates and 3MF
npm run build   # writes docs/index.html
```

`test/ui.py` drives the built page in Chrome with Playwright. `SPEC.md` describes how the parts fit together, and `ref/` holds the designs that the geometry is checked against.

Built with [Manifold](https://github.com/elalish/manifold), [three.js](https://threejs.org), [opentype.js](https://opentype.js.org) and [fflate](https://github.com/101arrowz/fflate).

## License

[MIT](LICENSE), copyright 2026 Adithya Manjunath. You can use, change and sell this and what you print with it. Keep the copyright notice with the code.

The libraries and fonts that the app includes keep their own licenses: see [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) and [assets/fonts/LICENSES.md](assets/fonts/LICENSES.md).

An OpenSCAD version for MakerWorld's Parametric Model Maker is in [`makerworld/`](makerworld). The files in that folder are licensed under CC BY 4.0 instead. Test it with `npm run test:scad` (needs OpenSCAD).
