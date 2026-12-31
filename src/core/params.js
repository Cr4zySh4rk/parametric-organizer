// Every setting, its default and its limits. normalize() makes any saved or half-filled settings safe to build.
import { evenGrid, cleanTree, resolveTree, cleanGrid, resolveGrid } from './layout.js';

export const GF = { pitch: 42, gap: 0.25, unitH: 7, foot: 4.75, plate: 4.65, r: 3.75 };
export const TEXT_STYLES = { engraved: 'Engraved', embossed: 'Embossed', embedded: 'Embedded (flush)' };
export const FONTS = ['DejaVu Sans', 'Inter', 'Roboto Condensed', 'Barlow', 'Oswald', 'Nunito', 'Bitter'];
/** Printers whose own presets the exported project names, smallest bed first. bed is its width, depth its depth when that differs.
 * square is the biggest square clear of the bed's reserved corner. */
export const PRINTERS = {
  A1M: { name: 'Bambu Lab A1 mini', bed: 180 }, A1: { name: 'Bambu Lab A1', bed: 256 },
  P1S: { name: 'Bambu Lab P1S', bed: 256, square: 228 }, P2S: { name: 'Bambu Lab P2S', bed: 256 }, X1C: { name: 'Bambu Lab X1 Carbon', bed: 256, square: 228 },
  H2S: { name: 'Bambu Lab H2S', bed: 340, depth: 320 },
};
export const LIMITS = {
  l: [40, 290], w: [30, 290], h: [12, 120], corner: [0, 20], floor: [0.8, 3], bin: [8, 280],
  cols: [1, 6], rows: [1, 6], units: [2, 14], textSize: [2, 12], depth: [0.4, 0.8], play: [0.1, 0.6], lidH: [18, 30],
};

export const DEFAULTS = {
  v: 1,
  mode: 'organizer',                       // 'organizer' or 'gridfinity'
  size: { l: 100, w: 70, h: 23, corner: 8, floor: 0.8 }, // corner 0 is square; outside of the organizer, mm; l runs along X, the front is -Y
  layout: evenGrid(5, 4),                  // organizer mode: see layout.js
  grid: { cols: 3, rows: 2, units: 4, bins: null }, // gridfinity mode, in 42 mm squares and 7 mm height units; bins null = all 1 x 1
  lids: true,                              // snap-on hinged lid for each bin that is big enough
  text: { style: 'embedded', color: true, size: null, font: 'DejaVu Sans', bold: true, depth: 0.6 }, // size null = largest that fits
  case: { on: true, title: '', play: 0.25, lidH: 20 },
  colors: { body: '#dcd8cf', lid: '#2f6db5', text: '#ffffff', case: '#2f62c9', latch: '#d8322a' },
  printer: 'A1M', // plates are 180 x 180 and grow by themselves when a part is bigger: see plateFor()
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
    case: { on: c.on !== false, title: String(c.title ?? '').slice(0, 60), play: num(c.play, L.play, D.case.play), lidH: num(c.lidH, L.lidH, D.case.lidH) },
    colors: Object.fromEntries(Object.entries(D.colors).map(([n, d]) => [n, color(k[n], d)])),
    printer: PRINTERS[r.printer] ? r.printer : D.printer,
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
 * If the chosen printer's bed is smaller than that, the smallest listed printer that fits takes its place.
 */
export function plateFor(p, biggest, margin = 4) {
  const size = biggest <= PLATE - 2 ? PLATE : Math.ceil((biggest + 2 * margin) / 10) * 10;
  const room = (k) => PRINTERS[k].square ?? Math.min(PRINTERS[k].bed, PRINTERS[k].depth ?? PRINTERS[k].bed);
  // A part may use nearly the whole bed before a bigger printer is needed.
  const holds = (k) => room(k) >= size || room(k) >= biggest + 2;
  const printer = holds(p.printer) ? p.printer : Object.keys(PRINTERS).find(holds) ?? 'H2S';
  return { size: Math.min(size, room(printer)), printer, grew: size > PLATE, switched: printer !== p.printer, fits: holds(printer) };
}
