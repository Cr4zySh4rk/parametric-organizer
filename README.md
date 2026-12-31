# Parametric Organizer

A web app that designs a 3D-printable parts organizer, and a rugged case that fits it, then exports the lot as one multi-plate 3MF for Bambu Studio.

**Open it here: https://cr4zysh4rk.github.io/parametric-organizer/**

Or download [`docs/index.html`](docs/index.html) and double-click it. It is one file that works offline on Windows, macOS and Linux, and nothing leaves your computer.

## What it makes

- **Organizer:** set the outside length, width, height and corner radius (0 for square corners). Drag across bins to join them into a bigger one, split any bin, drag any wall, or type a bin's exact width and depth. Bins can all be different.
- **Snap-on lids:** each bin of at least 14 x 14 mm gets a hinged lid that clicks shut.
- **Gridfinity:** turn on "Make compatible with Gridfinity" and every bin becomes its own part on 42 mm squares, with a baseplate built into the case floor.
- **Rugged case:** sized around the organizer, with ribs, hinges and lever latches. Small ribs keep the organizer from rattling, and it stands above the rim so that you can lift it out.
- **Labels:** engraved, embossed or embedded (flush), with an optional second color for an AMS.

## The 3MF

- Trays, bin lids, case base, case lid, latches and Gridfinity bins each get their own plates, packed 3 mm apart.
- Plates are 180 x 180 mm. If a part is bigger, every plate grows to fit it, and the file names a printer that can hold it.
- Colors, walls and infill are set per part. In Bambu Studio, open the file **as a project**, or the plates are lost.
- The file names Bambu Studio's own printer, process and filament presets, so use a Studio version that has your printer. Check the preview before you print.

## Putting it together

- No part needs supports.
- The case hinges and latches turn on pieces of 1.75 mm filament. The app lists the lengths to cut.
- To fit a bin lid, stand it upright, push one hinge pin fully into its hole, then press the other side straight down until it clicks.

The lids' hinge and snap come from a design that was printed and refined on a real printer. The case is a resized version of an existing design, and its snug-fit ribs have not been tested in print yet. Print a small case first.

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
