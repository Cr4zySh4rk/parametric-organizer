// Every setting, its default and its limits. normalize() makes any saved or half-filled settings safe to build.
import { evenGrid, cleanTree, resolveTree, cleanGrid, resolveGrid } from './layout.js';

export const GF = { pitch: 42, gap: 0.25, unitH: 7, foot: 4.75, plate: 4.65, r: 3.75 };
export const TEXT_STYLES = { engraved: 'Engraved', embossed: 'Embossed', embedded: 'Embedded (flush)' };
export const FONTS = ['DejaVu Sans', 'Inter', 'Roboto Condensed', 'Barlow', 'Oswald', 'Nunito', 'Bitter'];
/**
 * The printers offered, grouped by maker, smallest bed first within each. bed is the bed's width, depth its
 * depth when that differs; square is the biggest square clear of the bed's reserved areas. main: 'zip' where
 * the maker's own slicer ignores plates, so one file per plate is the main download. Sizes of other makers'
 * beds are the printable_area values in OrcaSlicer's printer profiles. 'custom' takes its size from p.bed.
 */
export const PRINTERS = Object.fromEntries(Object.entries({
  'Bambu Lab': {
    A1M: { name: 'Bambu Lab A1 mini', bed: 180 }, A1: { name: 'Bambu Lab A1', bed: 256 },
    P1S: { name: 'Bambu Lab P1S', bed: 256, square: 228 }, P2S: { name: 'Bambu Lab P2S', bed: 256 }, X1C: { name: 'Bambu Lab X1 Carbon', bed: 256, square: 228 },
    H2S: { name: 'Bambu Lab H2S', bed: 340, depth: 320 },
  },
  Creality: {
    ender3v3se: { name: 'Creality Ender-3 V3 SE', bed: 220 }, ender3v3ke: { name: 'Creality Ender-3 V3 KE', bed: 220 },
    k1c: { name: 'Creality K1C', bed: 220 }, k1max: { name: 'Creality K1 Max', bed: 300 }, k2plus: { name: 'Creality K2 Plus', bed: 350 },
  },
  Prusa: {
    mini: { name: 'Prusa MINI', bed: 180, main: 'zip' }, mk4s: { name: 'Prusa MK4S', bed: 250, depth: 210, main: 'zip' },
    coreone: { name: 'Prusa CORE One', bed: 250, depth: 220, main: 'zip' }, xl: { name: 'Prusa XL', bed: 360, main: 'zip' },
  },
  Anycubic: { kobras1: { name: 'Anycubic Kobra S1', bed: 250 }, kobra3: { name: 'Anycubic Kobra 3', bed: 255 } },
  Elegoo: {
    neptune4pro: { name: 'Elegoo Neptune 4 Pro', bed: 230 }, centauri: { name: 'Elegoo Centauri Carbon', bed: 256, square: 246 },
    neptune4max: { name: 'Elegoo Neptune 4 Max', bed: 426 },
  },
  Sovol: { sv06: { name: 'Sovol SV06', bed: 220 }, sv08: { name: 'Sovol SV08', bed: 350 } },
  Flashforge: { ad5m: { name: 'Flashforge Adventurer 5M', bed: 220 } },
  Qidi: { q1pro: { name: 'Qidi Q1 Pro', bed: 245, square: 240 }, plus4: { name: 'Qidi X-Plus 4', bed: 305, square: 293 } },
  Voron: { voron300: { name: 'Voron 2.4 300', bed: 300 }, voron350: { name: 'Voron 2.4 350', bed: 350 } },
  Other: { custom: { name: 'Custom bed size', main: 'zip' } },
}).flatMap(([maker, list]) => Object.entries(list).map(([id, q]) => [id, { maker, ...q }])));

/** A printer's entry with its bed size filled in, which for 'custom' comes from the settings. */
export function bedOf(p, id = p.printer) {
  return id === 'custom' ? { ...PRINTERS.custom, bed: p.bed.w, depth: p.bed.d } : PRINTERS[id];
}

export const LIMITS = {
  l: [40, 290], w: [30, 290], h: [21, 120], corner: [0, 20], floor: [0.8, 3], bin: [8, 280],
  cols: [1, 6], rows: [1, 6], units: [3, 14], textSize: [2, 12], depth: [0.4, 0.8], play: [0.1, 0.6], lidH: [18, 30], bed: [100, 600],
};

export const DEFAULTS = {
  v: 1,
  mode: 'organizer',                       // 'organizer' or 'gridfinity'
  size: { l: 100, w: 70, h: 23, corner: 8, floor: 0.8 }, // corner 0 is square; outside of the organizer, mm; l runs along X, the front is -Y
  layout: evenGrid(5, 4),                  // organizer mode: see layout.js
  grid: { cols: 3, rows: 2, units: 4, bins: null }, // gridfinity mode, in 42 mm squares and 7 mm height units; bins null = all 1 x 1
  lids: true,                              // snap-on hinged lid for each bin that is big enough
  text: { style: 'embedded', color: true, size: null, font: 'DejaVu Sans', bold: true, depth: 0.6 }, // size null = largest that fits
  case: { on: true, title: '', play: 0.25, snap: 'normal', lidH: 20 },
  colors: { body: '#dcd8cf', lid: '#2f6db5', text: '#ffffff', case: '#2f62c9', latch: '#d8322a' },
  printer: 'A1M', // plates are 180 x 180 and grow by themselves when a part is bigger: see plateFor()
  bed: { w: 220, d: 220 }, // the bed of the 'custom' printer
};

const num = (v, [lo, hi], d) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d);
const color = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);
const round = (v) => Math.round(v * 100) / 100;

export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}, D = DEFAULTS, L = LIMITS, s = r.size ?? {}, t = r.text ?? {}, c = r.case ?? {}, g = r.grid ?? {}, k = r.colors ?? {};
  const p = {
    v: 1, mode: r.mode === 'gridfinity' ? 'gridfinity' : 'organizer',
    size: { l: round(num(s.l, L.l, D.size.l)), w: round(num(s.w, L.w, D.size.w)), h: round(num(s.h, L.h, D.size.h)), corner: num(s.corner, L.corner, D.size.corner), floor: num(s.floor, L.floor, D.size.floor) },
    grid: { cols: Math.round(num(g.cols, L.cols, D.grid.cols)), rows: Math.round(num(g.rows, L.rows, D.grid.rows)), units: Math.round(num(g.units, L.units, D.grid.units)), bins: g.bins },
    lids: r.lids !== false,
    text: { style: TEXT_STYLES[t.style] ? t.style : D.text.style, color: t.color !== false, size: t.size == null || t.size === '' ? null : num(t.size, L.textSize, null), font: FONTS.includes(t.font) ? t.font : D.text.font, bold: t.bold !== false, depth: num(t.depth, L.depth, D.text.depth) },
    case: { on: c.on !== false, title: String(c.title ?? '').slice(0, 60), play: num(c.play, L.play, D.case.play), snap: ['light', 'normal', 'firm'].includes(c.snap) ? c.snap : D.case.snap, lidH: num(c.lidH, L.lidH, D.case.lidH) },
    colors: Object.fromEntries(Object.entries(D.colors).map(([n, d]) => [n, color(k[n], d)])),
    printer: Object.hasOwn(PRINTERS, r.printer) ? r.printer : D.printer,
    bed: { w: num(r.bed?.w, L.bed, D.bed.w), d: num(r.bed?.d, L.bed, D.bed.d) },
  };
  p.layout = cleanTree(r.layout ?? D.layout);
  p.grid.bins = cleanGrid(p.grid);
  return p;
}

/** Walls between bins, and the space the bins share. Hinged lids need 1.6 mm walls. */
export const wallOf = (p) => (p.lids ? 1.6 : 1.2);

/**
 * The size of what goes in the case, and every bin's clear opening:
 * { l, w, h, corner, bins: [{ id, label, x, y, w, d, lid, round: [fl, fr, br, bl], unit? }] }
 * x, y is the opening's center with the organizer centered on the origin; w is along X and d along Y.
 * `round` marks corners of the opening that sit in the organizer's own rounded corners.
 */
export function resolve(p) {
  if (p.mode === 'gridfinity') {
    const l = p.grid.cols * GF.pitch, w = p.grid.rows * GF.pitch, h = p.grid.units * GF.unitH;
    return { l, w, h, corner: 4, wall: wallOf(p), bins: resolveGrid(p.grid, wallOf(p)).map((b) => ({ ...b, lid: p.lids && b.lid })) };
  }
  const { l, w, h, corner } = p.size, t = wallOf(p);
  return { l, w, h, corner, wall: t, bins: resolveTree(p.layout, l - 2 * t, w - 2 * t, t).map((b) => ({ ...b, lid: p.lids && b.lid })) };
}

export const PLATE = 180;
/**
 * The plate size for a job whose biggest part has this footprint, and the printer to name for it:
 * { size, printer, grew, switched, fits }. Plates are 180 mm square; a bigger part makes them just big enough, in 10 mm steps.
 * If the chosen printer's bed is smaller than that, the smallest printer of the same maker that fits takes its
 * place; if none does, the choice stays and fits is false (a Bambu choice then becomes the H2S). A custom bed
 * never changes. No plate is bigger than the bed.
 */
export function plateFor(p, biggest, margin = 4) {
  const size = biggest <= PLATE - 2 ? PLATE : Math.ceil((biggest + 2 * margin) / 10) * 10;
  const room = (k) => { const q = bedOf(p, k); return q.square ?? Math.min(q.bed, q.depth ?? q.bed); };
  // A part may use nearly the whole bed before a bigger printer is needed.
  const holds = (k) => room(k) >= biggest + 2;
  const { maker } = PRINTERS[p.printer];
  const other = () => (p.printer === 'custom' ? undefined : Object.keys(PRINTERS).find((k) => PRINTERS[k].maker === maker && holds(k)));
  const printer = holds(p.printer) ? p.printer : other() ?? (maker === 'Bambu Lab' ? 'H2S' : p.printer);
  const side = Math.min(size, room(printer));
  return { size: side, printer, grew: side > PLATE, switched: printer !== p.printer, fits: holds(printer) };
}
