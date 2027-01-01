# Parametric Organizer with Snap Lids and Case

**Summary:** Size your own parts organizer: any bin layout, labelled snap-on hinged lids and a latching case.

## Description

I made this to keep my M2 and M3 screws, nuts and heat-set inserts in order, then turned it into a generator so you can size it for your own parts.

Open it in the customizer, set the size and the bins, and it makes:

- a tray with bins of any size, or separate Gridfinity bins
- a snap-on hinged lid for each bin that is big enough, with your label on it
- a case that fits around it in length, width and height, with printed latches

Trays, lids, case and latches are kept on separate plates.

**The first photo** shows my own print: the tray and engraved lids in a clear box with 100 x 69.6 mm of space inside. The other pictures are renders.

### Setting up the bins

Type the front row first and split rows with `|`. The numbers are relative widths.

- `1,1,1,1,1 | 2,1,1` makes five equal bins in front, with one double-width bin and two singles behind them.
- `1.5: 2,1 | 1,1,1` makes the front row 1.5 times deeper.
- `30mm` in place of a number sets an exact width.

For one big bin, draw a letter map. Squares with the same letter join up: `A A B C | A A D E`.

The tray is at least 21 mm high, or 3 Gridfinity units, so that the case and its latch fit it without wasted space.

### Labels

Type them in the same order as the bins: `M3,M4 | Nuts,Washers`. With a letter map, use `A = M3 x10, B = Nuts`. A `;` starts a new line. Labels can be engraved, embossed or flush, in one or two colors.

### Fit in the case

The tray is held by a light friction fit. If your printer makes it too tight or too loose, change `case snugness`: 0.1 is tight, 0.25 is a light grip and 0.35 or more slides freely.

If the latch is too stiff or too soft, change `latch snap` and print only the hooks again.

### Print settings

- No supports
- 3 walls for the tray and case
- 100 % infill for the bin lids
- 4 walls and 100 % infill for the latch levers and hooks

### Assembly

**Bin lids:** put the plain pin into its hole first, then press the sloped pin down over the other wall until it snaps in.

**Case:** the axles are pieces of 1.75 mm filament. Cut 33 mm for each hinge, 38 mm for each latch lever and 27 mm for each latch hook.

### What has been tested

I have printed and refined the tray, the lid hinge and the snap. The case's hinges and latch come from a bigger case that I printed for my RC car. The newest version of the resized case, with a latch that snaps shut and locks under the lid and a lighter tray fit, has not been printed yet, so print a small one first and tell me how it fits.

Gridfinity is by Zack Freedman.

## Form fields

- **License:** Creative Commons Attribution 4.0 (CC BY 4.0)
- **Tags:** organizer, storage, gridfinity, parametric, customizable, parts box, screws, hinged lid, case, workshop
