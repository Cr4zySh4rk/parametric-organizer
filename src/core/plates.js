// Arranges printed parts on square plates. Each family of parts has its own plates, as few and as tightly packed as possible.
// The plate is 180 mm square and grows when a part is bigger (plateFor in params.js).
import { PRINTERS, PLATE, plateFor, bedOf } from './params.js';

// In plate order. A kind not listed here gets plates of its own under "Parts".
const FAMILIES = [
  ['organizer', 'Tray'], ['bin', 'Bins'], ['lid', 'Lids'],
  ['caseBase', 'Case base'], ['caseLid', 'Case lid'], ['clasp', 'Latches'],
];
const family = (part) => (part.kind === 'lever' || part.kind === 'hook' ? 'clasp' : part.kind);

// What to stay clear of on a bed, from the makers' machine profiles (Bambu Studio's and OrcaSlicer's):
// corner: a front-left corner that cannot print (P1S, X1C). back: nothing behind this y. right: nothing
// past this x. tower: that printer's prime tower width, if not 35. origin: the front-left corner of a bed
// whose coordinates do not start at 0.
const wide = { tower: 60 };
const BEDS = {
  P1S: { corner: [18, 28] }, X1C: { corner: [18, 28] }, H2S: { back: 302, tower: 60 },
  ender3v3se: wide, ender3v3ke: wide, k2plus: { tower: 40 }, mini: wide, mk4s: wide, coreone: wide, xl: wide,
  kobra3: { tower: 45 }, centauri: { right: 246 }, sv06: wide, sv08: wide, ad5m: { tower: 60, origin: [-110, -110] },
  q1pro: { back: 240 }, plus4: { right: 293, back: 302 }, voron300: wide, voron350: wide,
};

/** The coordinates of the bed's front-left corner. */
export const originOf = (printer) => BEDS[printer]?.origin ?? [0, 0];

/**
 * Where the working square of `size` sits on a printer's bed:
 * { x, y, tower } with x, y its front-left corner measured from the bed's and tower the prime tower's corner,
 * or null if there is no room for one beside the square. `dims` is needed for a custom bed (bedOf).
 */
export function squareOn(printer, size, dims = PRINTERS[printer]) {
  const bed = dims.bed, depth = dims.depth ?? bed;
  const { corner, back = depth, right = bed, tower = 35 } = BEDS[printer] ?? {};
  let x = (bed - size) / 2;
  const y = Math.min((depth - size) / 2, Math.max(0, back - size));
  // Room for the tower beside the parts: its width and a 5 mm edge, less the 2 mm the parts leave free.
  const left = bed - size - tower - 3;
  if (left >= 0) x = Math.min(x, left);
  x = Math.min(x, Math.max(0, right - size));
  if (corner && x < corner[0] && y < corner[1]) x = corner[0];
  const tx = bed - tower - 5;
  return { x, y, tower: tx >= x + size - 2 ? [tx, 110] : null };
}

/**
 * Where the square goes in a file for one plate alone: the middle of the bed, or squareOn's place on a bed
 * with a reserved area.
 */
export function centredOn(p, printer, size) {
  const { bed, depth = bed } = bedOf(p, printer), { corner, back, right } = BEDS[printer] ?? {};
  if (corner || back || right) return squareOn(printer, size, bedOf(p, printer));
  return { x: (bed - size) / 2, y: (depth - size) / 2 };
}

/** A part with its footprint in the printing pose, ready for packPlates. */
export function footprint(part) {
  const boxes = part.bodies.filter((b) => !b.solid.isEmpty()).map((b) => b.solid.transform(part.toBed).boundingBox());
  const span = (i) => Math.max(...boxes.map((b) => b.max[i])) - Math.min(...boxes.map((b) => b.min[i]));
  return { part, w: span(0), d: span(1) };
}

/** Takes the rectangle u out of the free rectangles (the "maximal rectangles" method). */
function cut(free, u) {
  const out = [];
  for (const f of free) {
    if (u.x >= f.x + f.w || u.x + u.w <= f.x || u.y >= f.y + f.d || u.y + u.d <= f.y) { out.push(f); continue; }
    if (u.x > f.x) out.push({ ...f, w: u.x - f.x });
    if (u.x + u.w < f.x + f.w) out.push({ ...f, x: u.x + u.w, w: f.x + f.w - u.x - u.w });
    if (u.y > f.y) out.push({ ...f, d: u.y - f.y });
    if (u.y + u.d < f.y + f.d) out.push({ ...f, y: u.y + u.d, d: f.y + f.d - u.y - u.d });
  }
  const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.d <= b.y + b.d;
  return out.filter((a, i) => !out.some((b, j) => i !== j && inside(a, b) && (j < i || !inside(b, a))));
}

const SCORES = [
  (f, x, y, w, d) => [Math.min(f.x + f.w - x - w, f.y + f.d - y - d), Math.max(f.x + f.w - x - w, f.y + f.d - y - d)], // tightest fit
  (f, x, y, w, d) => [y + d, x], // as low as it goes
  (f, x, y, w) => [x + w, y], // as far left as it goes
];
const TURNS = [[false], [false, true], [true]];
const less = (a, b) => { for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-9) return a[i] < b[i]; return false; };
const side = (it) => Math.max(it.w, it.d);

/**
 * Places the items in the given order, each on the first plate that takes it, into a space W by D.
 * Returns { plates: [[{ it, x, y, w, d, turn }]], left: [items that do not fit] }.
 */
function fill(list, { W, D, plate, margin, gap }, score, turns) {
  const inner = plate - 2 * margin;
  // Every item is grown by the gap, so the space is grown by one gap too.
  const find = (free, it) => {
    let best = null;
    for (const f of free) for (const turn of turns) {
      const w = turn ? it.d : it.w, d = turn ? it.w : it.d;
      if (w + gap > f.w + 1e-6 || d + gap > f.d + 1e-6) continue;
      const s = score(f, f.x, f.y, w + gap, d + gap);
      if (!best || less(s, best.s)) best = { s, x: f.x, y: f.y, w, d, turn };
    }
    return best;
  };
  const put = (pl, it, { x, y, w, d, turn }) => {
    pl.items.push({ it, x, y, w, d, turn });
    pl.free = cut(pl.free, { x, y, w: w + gap, d: d + gap });
  };
  const plates = [], left = [];
  for (const it of list) {
    let spot = null, pl = plates.find((q) => (spot = find(q.free, it)));
    if (!pl) {
      pl = { items: [], free: [{ x: 0, y: 0, w: W + gap, d: D + gap }] };
      spot = find(pl.free, it);
      if (!spot && side(it) > inner) {
        // A part too long for the normal margin reaches into it; whatever joins it still keeps the margin.
        const turn = turns[0], w = turn ? it.d : it.w, d = turn ? it.w : it.d;
        const across = (long, room) => {
          const lo = long > inner ? margin - (plate - long) / 2 : 0;
          return [lo, long > inner ? long - 2 * lo : room];
        };
        const [x, bw] = across(w, W), [y, bd] = across(d, D);
        pl.free = [{ x, y, w: bw + gap, d: bd + gap }];
        spot = { x: 0, y: 0, w, d, turn };
      }
      if (!spot) { left.push(it); continue; }
      plates.push(pl);
    }
    put(pl, it, spot);
  }
  return { plates: plates.map((pl) => pl.items), left };
}

const span = (placed, a, s) => Math.max(...placed.map((q) => q[a] + q[s])) - Math.min(...placed.map((q) => q[a]));
const BY = [
  (a, b) => b.w * b.d - a.w * a.d || side(b) - side(a),
  (a, b) => side(b) - side(a) || b.w * b.d - a.w * a.d,
  (a, b) => b.w - a.w || b.d - a.d,
  (a, b) => b.d - a.d || b.w - a.w,
];

/** The items in several orders: by size, then shuffled the same way every time. Orders that look alike are dropped. */
function orders(items, shuffles) {
  let seed = 1;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const out = BY.map((by) => [...items].sort(by));
  for (let n = 0; n < shuffles; n++) out.push(items.map((it) => [rnd(), it]).sort((a, b) => a[0] - b[0]).map((q) => q[1]));
  return [...new Map(out.map((o) => [o.map((it) => `${it.w},${it.d}`).join(';'), o])).values()];
}

/** The most compact, nearly square arrangement of items already known to share a plate. */
function compact(placed, opts) {
  const items = placed.map((q) => q.it), inner = opts.plate - 2 * opts.margin;
  const score = (list) => { const w = span(list, 'x', 'w'), d = span(list, 'y', 'd'); return [Math.max(w, d), w * d]; };
  let best = { list: placed, s: score(placed) };
  const tries = orders(items, 0), narrowest = Math.min(...items.map((it) => Math.min(it.w, it.d)));
  // Try every width: the narrower the space, the taller the group, and one of them comes out square.
  for (const turns of TURNS) {
    for (let W = narrowest; W <= Math.min(inner, best.s[0]) + 1; W += 1) {
      for (const order of tries) for (const rule of SCORES.slice(1)) {
        const r = fill(order, { ...opts, W: Math.min(W, inner), D: inner }, rule, turns);
        if (r.left.length || r.plates.length > 1) continue;
        const s = score(r.plates[0]);
        if (less(s, best.s)) best = { list: r.plates[0], s };
      }
    }
  }
  return best.list;
}

/** One family's plates: the fewest that hold it, each packed tight. */
function arrange(items, opts) {
  const inner = opts.plate - 2 * opts.margin;
  let best = null;
  for (const order of orders(items, 60)) for (const rule of SCORES) for (const turns of TURNS) {
    const r = fill(order, { ...opts, W: inner, D: inner }, rule, turns);
    if (!best || less([r.left.length, r.plates.length], [best.left.length, best.plates.length])) best = r;
  }
  return { plates: best.plates.map((pl) => compact(pl, opts)), left: best.left };
}

/**
 * items: { part, w, d }. Give the settings `p` to size the plate with plateFor, or `plate` to set it.
 * Returns { plates: [{ name, size, items: [{ part, x, y, w, d, turn }] }], tooBig: [part], size, printer }.
 * x, y is the center of the footprint from the plate area's front-left corner; w, d are as placed (after turning 90 deg).
 */
export function packPlates(items, { p, plate = PLATE, margin = 4, gap = 3 } = {}) {
  let printer = p?.printer;
  if (p) {
    const biggest = Math.max(0, ...items.map(side).filter((s) => plateFor(p, s, margin).fits));
    ({ size: plate, printer } = plateFor(p, biggest, margin));
  }
  const opts = { plate, margin, gap };
  const fits = (it) => side(it) <= plate - 2 * Math.min(1, margin) + 1e-6;
  const list = items.filter(fits), tooBig = items.filter((it) => !fits(it)).map((it) => it.part);
  const known = FAMILIES.map(([id]) => id), titles = new Map(FAMILIES);
  const plates = [];
  for (const id of new Set([...known, ...list.map((it) => family(it.part))])) {
    const group = list.filter((it) => family(it.part) === id);
    if (!group.length) continue;
    const r = arrange(group, opts);
    tooBig.push(...r.left.map((it) => it.part));
    r.plates.forEach((pl, i) => {
      // Center the group on the plate.
      const mid = (a, s) => (plate - span(pl, a, s)) / 2 - Math.min(...pl.map((q) => q[a]));
      const dx = mid('x', 'w'), dy = mid('y', 'd'), title = titles.get(id) ?? 'Parts';
      plates.push({
        name: i ? `${title} ${i + 1}` : title,
        size: plate,
        items: pl.map(({ it, x, y, w, d, turn }) => ({ part: it.part, x: x + dx + w / 2, y: y + dy + d / 2, w, d, turn })),
      });
    });
  }
  return { plates, tooBig, size: plate, printer };
}
