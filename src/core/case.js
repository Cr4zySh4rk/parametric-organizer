// The rugged case: a port of the reference design (ref/base, lid, lever, hook .part.txt) that adapts to the content.
// The shell is built in the reference's own frame (latch side +X, hinges at x = 0, long side along Y, floor underside at z = 0),
// then turned so that the latches face -Y and moved so that the content's underside is at z = 0.
import { GF } from './params.js';
import { platePockets } from './gridfinity.js';

const T = 1.6, RIB = 2.8, SLOPE = 8, KR = 3.2, RIB_W = 9, S2 = Math.SQRT2;
const HOLE = 2.12, UP_HOLE = 2.15;                          // filament holes: lying down, standing up
const HINGE_HALF = 17.4, HINGE_ROOM = 18, LATCH_HALF = 19.4; // half lengths along the long side
const LATCH_W = 28, LUG_W = 5, PIVOT_OUT = 0.9, THROW = 4.3, PAST = 1;
const HOOK_W = 16, GROOVE = 4, CATCH = 6.5, HOOK_T = 3;
const FULL_ZS = 37, MIN_ZS = 15.8;                          // base heights for the reference's latch and for the smallest one
const LOW_LID = 14, GRIP = 8, LOW_GRIP = 6;
const LID_GAP = 0.15, CRUSH = 0.12, CRUSH_R = 1, PIN_X = -T - RIB - 2;
const SEG = 64;

// ---- sizes ----

/** The latch for a base this high: the reference's from FULL_ZS up, below that a shorter one. `drop` is from the rim down to the
 * lever's pivot, `reach` from there to the lever's end, 0.5 above the table. The hook moves the same way in all of them. */
export function latchSize(zs) {
  const drop = zs >= FULL_ZS ? 13.5 : 5 + 8.5 * Math.max(0, (zs - 20.5) / (FULL_ZS - 20.5)), reach = Math.min(23, zs - 0.5 - drop);
  // a short lever has less leverage, so its hook pulls less tightly
  return { drop, reach, squeeze: 0.4 * Math.min(1, Math.max(0.65, reach / 16)) };
}

/** Where hinges, latches and outer ribs sit for a case of this inside size. The reference's own sizes give the reference. */
export function shellDims({ inX, inY, height, lidH = 20, roundR = 10 }) {
  const L = inY, two = L >= 120, cr = roundR - T;
  const latchC = Math.min(70, L * 70 / 214.6, (L - 43) / 2), hingeC = Math.min(66, L * 66 / 214.6);
  const latchYs = two ? [latchC, L - latchC] : [L / 2], hingeYs = two ? [hingeC, L - hingeC] : [L / 2];
  // long-side ribs: the reference's two from each end, where no latch or hinge is in the way
  const taken = [...latchYs.map((y) => [y - LATCH_HALF, y + LATCH_HALF]), ...hingeYs.map((y) => [y - HINGE_ROOM, y + HINGE_ROOM])];
  const fits = (y) => y - RIB_W / 2 >= cr - 0.5 && y <= L / 2 - 5 && taken.every(([a, b]) => y + RIB_W / 2 + 1 <= a || y - RIB_W / 2 - 1 >= b);
  let low = [20, 42].filter(fits);
  const first = Math.min(...taken.map((s) => s[0]));
  if (!low.length && first - cr >= RIB_W + 2) low = [(first + cr) / 2];
  const ribYs = [...low, ...low.map((y) => L - y)];
  // a long bare stretch between the middle fittings gets one rib
  const inner = Math.max(...taken.filter(([a]) => a < L / 2).map((s) => s[1]));
  if (L - 2 * inner >= 60) ribYs.push(L / 2);
  const ribXs = inX * 0.25 - RIB_W / 2 >= cr - 1 ? [inX * 0.25, inX * 0.75] : inX >= RIB_W + 2 * cr - 2 ? [inX / 2] : [];
  return { inX, inY, height, lidH, roundR, zs: height - lidH, latchYs, hingeYs, ribXs, ribYs };
}

/** Everything the case needs to know about its size, shared by buildCase and caseInfo. */
function layout(p, content) {
  const gf = p.mode === 'gridfinity', c0 = p.case, c = c0.play, h = content.h, long = content.l + 2 * c;
  // round corners follow the content, never under 6, which the lid's wide bevel needs; a short side takes less, so that the latch and hinge still sit on flat wall
  const roundR = Math.max(6, Math.min(22.5, content.corner + c + T, (long + 2 * T - 31) / 2));
  const inR = Math.min(roundR - T, content.corner + c);
  // a content much sharper than the case's corner needs a little more depth all round, to leave 1.2 of wall there
  const extra = Math.max(0, roundR - T - inR - (roundR - 1.2 - inR) / S2);
  // How far the content stands above the base's rim, to lift it out by: as high as the lid's bevel allows, so that the
  // lid's flat underside, which stops just above it, leaves the lid no thicker than it must be. `slack` is how far inside
  // the bevel has come at that height, measured from the reference's inner wall; a sharp content meets its round corners sooner.
  const slack = Math.max(0.3 - c - extra, (0.2929 * (roundR - T - content.corner) - c - extra + 0.2) / 0.7071);
  const over = SLOPE + (S2 - 1) * T - RIB + slack;          // what the lid needs above the content's top
  const most = Math.max(GRIP, Math.min(c0.lidH - over, h - 8));
  // The case is as high as the content needs. A low one gives the base as much of that as it can, for the latch, and gets a
  // lower lid and a smaller latch; only under MIN_ZS does the content have to be raised.
  const want = T + h - most;
  const grip = want >= FULL_ZS ? most : T + h - GRIP >= MIN_ZS ? Math.min(most, Math.max(GRIP, T + h - FULL_ZS)) : Math.max(LOW_GRIP, T + h - MIN_ZS);
  const zs = Math.max(MIN_ZS, T + h - grip), rise = zs + grip - h - T, lidH = Math.min(c0.lidH, Math.max(LOW_LID, grip + over));
  // The lid's latch backing reaches 1.6 inside the wall and would catch the content's top corner as it swings,
  // so the case is that much deeper on the latch side and the base wall is thickened to suit.
  const far = content.w + c + extra - PIN_X;                // hinge axis to the content's far edge
  const thick = Math.max(0, 1.6 - c - extra + Math.sqrt(far * far + grip * grip - 4.3 * 4.3) - far + 0.2);
  const inX = content.w + 2 * (c + extra) + thick, inY = long + 2 * extra;
  return { ...shellDims({ inX, inY, height: zs + lidH, lidH, roundR }), gf, c, grip, rise, thick, extra, inR, flat: zs + grip + LID_GAP };
}

export function caseInfo(p, content) {
  const d = layout(p, content), n = d.latchYs.length;
  const notes = [];
  if (d.rise > 0.05) notes.push(`The organizer stands ${d.rise.toFixed(1)} mm above the case floor on ${d.rise > 4 ? 'support ribs' : 'a raised floor'}, so that the latch fits below it.`);
  if (d.lidH < p.case.lidH - 0.5) notes.push(`The lid is ${d.lidH.toFixed(0)} mm high: this ${d.gf ? 'set' : 'organizer'} needs no more.`);
  if (n === 1) notes.push('The case is short, so it has one latch and one hinge.');
  return {
    outer: { l: d.inY + 2 * (T + RIB), w: d.inX + T + RIB + PIVOT_OUT + 4.3 - (PIN_X - KR), h: d.height },
    floorRise: Math.max(0, d.rise),
    latches: n,
    filament: [{ length: 33, count: n, use: 'hinge' }, { length: 38, count: n, use: 'latch lever' }, { length: 27, count: n, use: 'latch hook' }],
    notes,
  };
}

// ---- shapes ----

/** A polyline with a width: mitred joints, flat ends. */
function stroke(k, pts, width) {
  const h = width / 2, dir = pts.slice(1).map(([x, y], i) => { const dx = x - pts[i][0], dy = y - pts[i][1], l = Math.hypot(dx, dy); return [-dy / l, dx / l]; });
  const side = (s) => pts.map(([x, y], i) => {
    const a = dir[i - 1] ?? dir[i], b = dir[i] ?? dir[i - 1], m = h * s / (1 + a[0] * b[0] + a[1] * b[1]);
    return [x + (a[0] + b[0]) * m, y + (a[1] + b[1]) * m];
  });
  return k.poly([...side(1), ...side(-1).reverse()]);
}

/** A cone or cylinder along Y at (x, z), from radius r0 at y0 to r1 at y1. */
const coneY = (k, x, z, y0, y1, r0, r1) => k.Manifold.cylinder(y1 - y0, r0, r1, SEG).rotate([-90, 0, 0]).translate([x, y0, z]);
/** Axle hole outline with a sloped top that ends in a narrow flat; s = -1 points it down. */
const tear = (k, d, x, z, s) => k.circle(d, x, z, SEG).add(k.poly([[x - d * 0.35355, z + s * d * 0.35355], [x - d * 0.2071 + 0.05, z + s * (d / 2 + 0.05)],
  [x + d * 0.2071 - 0.05, z + s * (d / 2 + 0.05)], [x + d * 0.35355, z + s * d * 0.35355], [x, z]]));
/** Hinge knuckle outline: a round with a 45 degree brace to the wall, below (s = -1) or above (s = 1). */
const knuckle = (k, x, z, wall, s) => k.circle(2 * KR, x, z, SEG).add(k.poly([[wall, z], [x, z], [x - KR * S2 / 2, z + s * KR * S2 / 2], [wall, z + s * (KR * S2 + Math.abs(x - wall))]]));

// ---- the reference parts ----

/** Base and lid in the reference frame, lever and hook in their own frames. */
export function shell(k, d) {
  const { inX, inY, height, zs, roundR, latchYs, hingeYs, ribXs, ribYs } = d;
  const { box } = k;
  /** The inside outline grown by `out`, corners following. */
  const rr = (out) => k.rrect(inX + 2 * out, inY + 2 * out, Math.max(0.01, roundR - T + out), inX / 2, inY / 2);
  const all = (list) => k.union(list);
  /** A block whose edges at one end are bevelled by `c`: from the flat end z0 to z1. */
  const bevelled = (x0, x1, y0, y1, c, z0, z1) => k.stack([[k.poly([[x0 + c, y0 + c], [x1 - c, y0 + c], [x1 - c, y1 - c], [x0 + c, y1 - c]]), z0],
    [k.poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]), z0 + (z1 > z0 ? c : -c)], [k.poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]), z1]]);
  /** The outer ribs as separate tabs at both ends of each bar; they stop `off` outside the inside outline. */
  const tabs = (off, c, z0, z1) => {
    const o = T + RIB, list = [];
    for (const x of ribXs) for (const [a, b] of [[-o, -off], [inY + off, inY + o]]) list.push(bevelled(x - RIB_W / 2, x + RIB_W / 2, a, b, c, z0, z1));
    for (const y of ribYs) for (const [a, b] of [[-o, -off], [inX + off, inX + o]]) list.push(bevelled(a, b, y - RIB_W / 2, y + RIB_W / 2, c, z0, z1));
    return all(list);
  };
  const sideX = inX + T, rimX = sideX + RIB, pivotX = rimX + PIVOT_OUT, latch = latchSize(zs), pivotZ = zs - latch.drop;

  // base: block with a bevelled foot, hollowed; rim band; ribs; lugs; lip
  const inFoot = 2.4 - T + T * S2;                          // the hollow's own bevel, one wall in from the outer one
  let base = k.stack([[rr(T - 2.4), 0], [rr(T), 2.4], [rr(T), zs]])
    .subtract(k.stack([[rr(T - inFoot), T], [rr(0), 2.4 + T * S2 - T], [rr(0), zs + 1]]));
  const rim = k.stack([[rr(T + 0.3), zs - 9], [rr(T + RIB), zs - 9 + RIB - 0.3], [rr(T + RIB), zs]]).subtract(k.up(rr(T / 2), 12, zs - 10));
  const ribs = tabs(T / 2, 1.2, 0, zs - 1);
  const lugSide = k.poly([[sideX - 0.8, 2.4], [sideX + 0.6, 0], [rimX - 1.2, 0], [rimX, 1.2], [rimX, pivotZ - 4.8 - PIVOT_OUT],
    [pivotX + 2.4, pivotZ - 2.4], [pivotX + 2.4, pivotZ + 2.4], [rimX - 0.2, pivotZ + 5.7], [rimX - 0.2, zs - 5], [sideX - 0.8, zs - 5]]).intersect(k.rect(40, zs - 0.3, rimX, (zs - 0.3) / 2));
  const lugs = all(latchYs.flatMap((y) => [k.alongY(lugSide, y - LATCH_HALF, y - LATCH_W / 2 - 0.4), k.alongY(lugSide, y + LATCH_W / 2 + 0.4, y + LATCH_HALF)]));
  const lip = k.up(rr(RIB - 0.3).subtract(rr(RIB - 1.7)), 2.4, zs - 0.4);
  // a low base has the lever in front of its rim band, which makes room for it under a 45 degree ceiling
  const bay = k.poly([[sideX, -1], [rimX + 1, -1], [rimX + 1, pivotZ + 5.6], [sideX, pivotZ + 0.9]]);
  const bays = all(latchYs.map((y) => k.alongY(bay, y - LATCH_W / 2 - 0.4, y + LATCH_W / 2 + 0.4)));
  base = all([base, rim.subtract(bays), ribs, lugs, lip]);
  for (const y of hingeYs) {
    base = base.subtract(k.alongY(k.circle(2 * KR + 0.8, PIN_X, zs, SEG).add(k.rect(5, 4, -2.7, zs + 2)), y - 7.4, y + 7.4))
      .subtract(box(-5.2, y - 18, zs, -0.2, y + 18, zs + 4));
  }
  for (const y of hingeYs) {
    const kn = knuckle(k, PIN_X, zs, -T / 2, -1);
    base = base.add(k.alongY(kn, y - HINGE_HALF, y - 7.4)).add(k.alongY(kn, y + 7.4, y + HINGE_HALF))
      .subtract(k.alongY(tear(k, HOLE, PIN_X, zs, 1), y - 18, y + 16.2))
      .subtract(coneY(k, PIN_X, zs, y - 17.5, y - 16.6, HOLE / 2 + 0.7, HOLE / 2 - 0.1));
  }
  // latch axles go in from the middle of the case and stop at a closed end
  latchYs.forEach((y, i) => {
    const toMiddle = i === 0 ? 1 : -1, hole = [y - toMiddle * (LATCH_HALF - 0.7), y + toMiddle * (LATCH_HALF + 0.1)].sort((a, b) => a - b);
    const mouth = y + toMiddle * (LATCH_HALF + 0.1), end = y + toMiddle * (LATCH_HALF - 0.8);
    const cone = toMiddle > 0 ? coneY(k, pivotX, pivotZ, end, mouth, HOLE / 2 - 0.1, HOLE / 2 + 0.7) : coneY(k, pivotX, pivotZ, mouth, end, HOLE / 2 + 0.7, HOLE / 2 - 0.1);
    base = base.subtract(k.alongY(tear(k, HOLE, pivotX, pivotZ, 1), ...hole)).subtract(cone);
  });

  // lid: a flat block with a wide bevel, hollow, the ribs carried on as raised blocks
  const inner = height - SLOPE - (S2 - 1) * T;              // where the inside starts to slope
  const block = k.stack([[rr(T + RIB), zs], [rr(T + RIB), height - SLOPE], [rr(T + RIB - SLOPE), height]]);
  const hollow = k.stack([[rr(RIB), zs - 1], [rr(RIB), inner], [rr(T + RIB - SLOPE - (S2 - 1) * T), height - T]]);
  const blocks = tabs(T + RIB - SLOPE - 0.8, 1.2, height, inner);
  // flat: the inside ends there in one plain face
  let lid = block.add(blocks).subtract(d.flat ? hollow.trimByPlane([0, 0, -1], -d.flat) : hollow);
  const backX = rimX - GROOVE - 2, catchZ = zs + CATCH;
  for (const y of hingeYs) {
    lid = lid.add(box(PIN_X + 2.5, y - 17.5, zs, PIN_X + 5.5, y + 17.5, zs + Math.min(8, height - SLOPE - zs)))
      .subtract(k.alongY(k.circle(2 * KR + 0.8, PIN_X, zs, SEG), y - HINGE_ROOM, y + HINGE_ROOM))
      .add(k.alongY(knuckle(k, PIN_X, zs, -T - RIB + 1, 1), y - 7.15, y + 7.15))
      .subtract(k.alongY(tear(k, HOLE, PIN_X, zs, -1), y - 8, y + 8));
  }
  // each hook drops into a pocket in the band, backed by a pad inside
  const backing = k.poly([[rimX - 1, catchZ - 3.7], [backX + 1.5, catchZ - 3.7], [backX, catchZ - 2.2], [backX, height - SLOPE + GROOVE + 0.4], [rimX - 1, height - SLOPE]]);
  const pocket = k.poly([[rimX - GROOVE, catchZ - 0.16 * GROOVE], [rimX, catchZ], [rimX + 2, catchZ + 0.32], [rimX + 2, height - SLOPE + GROOVE + 0.3], [rimX - GROOVE, height - SLOPE + GROOVE + 0.3]]);
  for (const y of latchYs) lid = lid.add(k.alongY(backing, y - HOOK_W / 2 - 3.5, y + HOOK_W / 2 + 3.5));
  for (const y of latchYs) lid = lid.subtract(k.alongY(pocket, y - HOOK_W / 2 - 0.5, y + HOOK_W / 2 + 0.5));

  return { base, lid, lever: lever(k, latch), hook: hook(k, latch) };
}

/** Drawn closed about its pivot, x pointing away from the case. */
function lever(k, { reach: REACH }) {
  const front = 2.3, back = 0.1 - RIB - PIVOT_OUT, half = LATCH_W / 2;
  const side = k.poly([[front, 0.6 - REACH], [front, 1.3], [1.3, 2.3], [-1.6, 2.3], [-2.5, 1.5], [back, -1.6], [back, -THROW - 2.4],
    [-0.5, -THROW - 5.5], ...(REACH > THROW + 11.5 ? [[-0.5, 6 - REACH]] : []), [1, -REACH], [front - 0.6, -REACH]]);
  const point = (d, x, z) => k.circle(d, x, z, SEG).add(k.poly([[-0.35355, 0.35355], [-0.5 - 0.05 / d, 0.2071 - 0.05 / d], [-0.5 - 0.05 / d, -0.2071 + 0.05 / d], [-0.35355, -0.35355], [0, 0]].map(([u, v]) => [x + u * d, z + v * d])));
  const gap = HOOK_W + 0.8;
  return k.alongY(side, -half, half)
    .subtract(k.box(-6, -gap / 2, 10 - THROW - 13.6, 6, gap / 2, 10 - THROW + 6.4))
    .subtract(k.alongY(point(HOLE, 0, 0), -half - 1, half + 1))
    .subtract(k.alongY(point(HOLE, -PAST, -THROW), -half + 0.7, half + 0.7))
    .subtract(coneY(k, -PAST, -THROW, half - 0.8, half + 0.1, HOLE / 2 - 0.1, HOLE / 2 + 0.7));
}

/** Drawn closed about its axle on the lever. It bows out round the case's axle, and that bow is the spring. */
function hook(k, { drop, squeeze }) {
  const rim = PAST - PIVOT_OUT, up = CATCH + drop + THROW - squeeze, lip = GROOVE - 0.4;
  const bow = PAST + 1.3 + HOOK_T / 2, run = rim + 0.5 + HOOK_T / 2, h = HOOK_T / 2;
  const bar = stroke(k, [[0, 0], [bow, THROW - 1], [bow, THROW + 1.2], [run, THROW + 4.3], [run, up + 0.6]], HOOK_T);
  const tip = k.poly([[run + h, up - 1], [run + h, up + 1.8], [run + h - 1.2, up + 3], [rim - lip + 1, up + 3], [rim - lip, up + 2], [rim - lip, up - 0.16 * lip], [rim, up], [run - h, up - 0.3], [run, up - 1]]);
  const side = k.circle(4.8, 0, 0, SEG).add(bar).add(tip);
  return k.alongY(side, -HOOK_W / 2, HOOK_W / 2)
    .subtract(k.alongY(k.circle(UP_HOLE, 0, 0, SEG), -HOOK_W / 2 - 1, HOOK_W / 2 + 1))
    // the dot that marks the size
    .subtract(k.Manifold.cylinder(1.6, 0.8, 0.8, 32).rotate([0, 90, 0]).translate([run + h - 0.6, 0, up - 4]));
}

// ---- fitting the content, in the organizer's frame ----

/** Thin walls on a grid that hold the content at z = 0 over a floor `rise` below it. */
function supports(k, d, content, cav) {
  const { rise, gf } = d, [x0, x1, y0, y1] = cav;
  const room = k.up(k.rrect(x1 - x0, y1 - y0, d.inR, (x0 + x1) / 2, (y0 + y1) / 2), rise, -rise);
  if (rise <= 4) return room;
  const w = 0.6, walls = [];
  /** A wall along one axis at position `at`, widening at 45 degrees near the top to lo..hi. */
  const wall = (alongX, at, lo = at - w, hi = at + w) => {
    const flare = Math.max(at - w - lo, hi - at - w, 0);
    const pts = k.poly([[at - w, -rise - 0.1], [at + w, -rise - 0.1], [at + w, -flare], [hi, -flare + (hi - at - w)], [hi, 0], [lo, 0], [lo, -flare + (at - w - lo)], [at - w, -flare]]);
    walls.push(alongX ? k.alongX(pts, x0, x1) : k.alongY(pts, y0, y1));
  };
  for (const [alongX, size, a, b] of [[false, content.l, x0, x1], [true, content.w, y0, y1]]) {
    if (gf) {
      // every 21 mm: under each square's middle for the foot, under each grid line for the baseplate's ridge
      const n = Math.round(size / GF.pitch), ridge = 2.85;
      for (let i = 0; i < n; i++) wall(alongX, -size / 2 + (i + 0.5) * GF.pitch);
      for (let i = 1; i < n; i++) { const at = -size / 2 + i * GF.pitch; wall(alongX, at, at - ridge, at + ridge); }
      wall(alongX, a + w, a, -size / 2 + ridge);
      wall(alongX, b - w, size / 2 - ridge, b);
    } else {
      const n = Math.max(2, Math.round(size / 20));
      for (let i = 1; i < n; i++) wall(alongX, -size / 2 + i * size / n);
    }
  }
  return k.union(walls).intersect(room);
}

/** Positions for crush ribs along a wall of this length, clear of the corners. */
function spread(d, length, corner) {
  if (d.gf) {
    const n = Math.round(length / GF.pitch), at = (i) => -length / 2 + (i + 0.5) * GF.pitch;
    return [...new Set(n > 2 ? [0, Math.floor((n - 1) / 2), n - 1] : [0, n - 1])].map(at);
  }
  const flat = length - 2 * corner - 3;
  if (flat < 8) return [0];
  const a = Math.min(flat / 2, length * 0.3);
  return flat < 90 ? [-a, a] : [-a, 0, a];
}

/** Half-round ribs inside the base walls that bear lightly on the content, with a lead-in at the top. */
function crushRibs(k, d, content, cav) {
  const [x0, x1, y0, y1] = cav, out = d.c + (d.gf ? GF.gap : 0) + CRUSH;
  const bottom = d.gf ? GF.plate : -d.rise, top = d.zs - T - d.rise + 2.5, corner = Math.max(content.corner, d.inR);
  // drawn on a wall at y = 0 that faces +Y; `back` slides the round into the wall
  const half = (back, z) => [k.circle(2 * CRUSH_R, 0, out - CRUSH_R - back, 32).intersect(k.rect(2 * CRUSH_R + 1, out + 0.4, 0, (out - 0.4) / 2)), z];
  const full = (z) => half(0, z), gone = (z) => half(out - 0.02, z);
  const parts = [k.stack([full(bottom), full(top - 2.5)]), k.stack([full(top - 2.5), gone(top)])];
  if (d.gf) parts[0] = k.stack([gone(bottom), full(bottom + 1), full(top - 2.5)]);
  const one = k.union(parts), list = [];
  for (const x of spread(d, content.l, corner)) list.push(one.translate([x, y0, 0]), one.rotate([0, 0, 180]).translate([x, y1, 0]));
  for (const y of spread(d, content.w, corner)) list.push(one.rotate([0, 0, -90]).translate([x0, y, 0]), one.rotate([0, 0, 90]).translate([x1, y, 0]));
  return k.union(list);
}

/** Turns a solid about X, Y or Z and sets it on the bed: the 4x4 column-major array. */
function toBed(rotation, solids) {
  const turned = solids.map((s) => s.rotate(rotation).boundingBox());
  const lo = [0, 1, 2].map((i) => Math.min(...turned.map((b) => b.min[i]))), hi = [0, 1].map((i) => Math.max(...turned.map((b) => b.max[i])));
  const [a, b] = rotation.map((v) => v * Math.PI / 180), cos = (v) => Math.round(Math.cos(v)), sin = (v) => Math.round(Math.sin(v));
  // only quarter or half turns about X or about Y are used
  const m = a ? [1, 0, 0, 0, 0, cos(a), sin(a), 0, 0, -sin(a), cos(a), 0] : [cos(b), 0, -sin(b), 0, 0, 1, 0, 0, sin(b), 0, cos(b), 0];
  return [...m, -(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2], 1];
}

export function buildCase(k, p, content, text) {
  const d = layout(p, content), { inX, inY, c, rise, extra } = d;
  const raw = shell(k, d);
  // reference frame -> organizer frame: (x, y, z) -> (y - yc, xc - x, z - T - rise)
  const xc = c + extra + content.w / 2, yc = inY / 2, down = T + rise;
  const at = (x, y, z) => [y - yc, xc - x, z - down];
  const place = (s) => s.rotate([0, 0, -90]).translate([-yc, xc, -down]);
  const top = d.height - down, rim = d.zs - down;
  // cav is the inside that the content sits in; the shell's own inside is `extra` wider, and `thick` more on the latch side (-Y)
  const cav = [-content.l / 2 - c, content.l / 2 + c, -content.w / 2 - c, content.w / 2 + c];
  const room = (cs, z0, z1) => k.up(cs, z1 - z0, z0);
  const outline = (x0, x1, y0, y1, r) => k.rrect(x1 - x0, y1 - y0, r, (x0 + x1) / 2, (y0 + y1) / 2);

  let base = place(raw.base);
  const outer = [cav[0] - extra, cav[1] + extra, cav[2] - extra - d.thick, cav[3] + extra];
  const liner = room(outline(...outer, d.roundR - T), -rise, rim).subtract(room(outline(...cav, d.inR), -rise - 1, rim + 1));
  if (!liner.isEmpty()) base = base.add(liner);
  if (extra) base = base.subtract(room(outline(...cav, d.inR), -rise, rim));
  if (rise > 0.05) base = base.add(supports(k, d, content, cav));
  if (d.gf) {
    const slab = room(outline(...cav, d.inR), 0, GF.plate);
    base = base.add(slab.subtract(platePockets(k, Math.round(content.l / GF.pitch), Math.round(content.w / GF.pitch), 0)));
  }
  base = base.add(crushRibs(k, d, content, cav));

  let lid = place(raw.lid);

  const lidBodies = [];
  if (text && p.case.title.trim()) {
    const flat = 2 * (SLOPE - T - RIB) + 2;                  // the bevel and a margin, off each way
    const plan = text.plan(p.case.title, { w: inY - flat, d: inX - flat, size: p.text.size, font: p.text.font, bold: p.text.bold });
    const done = text.apply(k, lid, plan, { x: 0, y: (outer[2] + outer[3]) / 2, top, turn: 0, style: p.text.style, depth: p.text.depth, color: p.text.color, slot: 'text' });
    lid = done.solid;
    if (done.inlay) lidBodies.push({ name: 'Title', slot: 'text', solid: done.inlay });
  }

  const walls = { walls: 3, infill: 20 }, solidPrint = { walls: 4, infill: 100 };
  const part = (id, name, kind, bodies, rotation, joint, print) => ({ id, name, kind, bodies, toBed: toBed(rotation, bodies.map((b) => b.solid)), joint, print });
  const pin = (x, y, z, open) => ({ origin: at(x, y, z), axis: [-1, 0, 0], open });
  const parts = [
    part('case-base', 'Case base', 'caseBase', [{ name: 'Case base', slot: 'case', solid: base }], [0, 0, 0], null, walls),
    part('case-lid', 'Case lid', 'caseLid', [{ name: 'Case lid', slot: 'case', solid: lid }, ...lidBodies], [180, 0, 0], pin(PIN_X, d.hingeYs[0], d.zs, 105), walls),
  ];
  const pivotX = inX + T + RIB + PIVOT_OUT, pivotZ = d.zs - latchSize(d.zs).drop;
  d.latchYs.forEach((y, i) => {
    const n = d.latchYs.length > 1 ? ` ${i + 1}` : '', swing = pin(pivotX, y, pivotZ, 68);
    // the hook stays upright as the lever opens, only moving out with its axle: a small turn about a point far below shows that
    const lift = { origin: at(pivotX, y, pivotZ - 100), axis: [1, 0, 0], open: 2.8 };
    parts.push(
      // the lever prints on its front, the hook on its side so that the layers run round it
      part(`latch-lever-${i + 1}`, `Latch lever${n}`, 'lever', [{ name: 'Lever', slot: 'latch', solid: place(raw.lever.translate([pivotX, y, pivotZ])) }], [90, 0, 0], swing, solidPrint),
      part(`latch-hook-${i + 1}`, `Latch hook${n}`, 'hook', [{ name: 'Hook', slot: 'latch', solid: place(raw.hook.translate([pivotX - PAST, y, pivotZ - THROW])) }], [0, -90, 0], lift, solidPrint),
    );
  });
  return parts;
}
