// Gridfinity shapes: the foot under a bin and the baseplate pockets it drops into.
import { GF } from './params.js';

const binR = GF.r, topW = GF.pitch - 2 * GF.gap; // one square: 41.5 wide, 3.75 corner

/** One solid through a list of [width, radius, z] rounded squares, bevel by bevel. */
const tapered = (k, levels) => k.union(levels.slice(1).map((b, i) => {
  const a = levels[i];
  return k.stack([[k.rrect(a[0], a[0], a[1]), a[2]], [k.rrect(b[0], b[0], b[1]), b[2]]]);
}));

/** Middle of each square of a cols x rows block centered on the origin. */
const squares = (cols, rows) => Array.from({ length: cols * rows }, (_, i) => [((i % cols) + 0.5 - cols / 2) * GF.pitch, (Math.floor(i / cols) + 0.5 - rows / 2) * GF.pitch]);

/** The feet of a bin of cols x rows squares, centered, from z = 0 to 4.75. */
export function feet(k, cols, rows) {
  const one = tapered(k, [[35.6, 0.8, 0], [37.2, 1.6, 0.8], [37.2, 1.6, 2.6], [topW, binR, GF.foot]]);
  return k.union(squares(cols, rows).map(([x, y]) => one.translate([x, y, 0])));
}

/** What to subtract from a slab to make baseplate pockets, cols x rows squares centered on the origin, pocket floor at z. */
export function platePockets(k, cols, rows, z = 0) {
  // 42 wide at the top with radius 4; the last 0.01 lets the cut break through a slab of exactly the pocket's height.
  const one = tapered(k, [[36.3, 1.15, 0], [37.7, 1.85, 0.7], [37.7, 1.85, 2.5], [GF.pitch, 4, GF.plate], [GF.pitch, 4, GF.plate + 0.01]]);
  return k.union(squares(cols, rows).map(([x, y]) => one.translate([x, y, z])));
}

/** A free-standing baseplate, 4.65 high, its underside at z. */
export const baseplate = (k, cols, rows, z = 0) => k.up(k.rrect(cols * GF.pitch, rows * GF.pitch, 4), GF.plate, z).subtract(platePockets(k, cols, rows, z));
