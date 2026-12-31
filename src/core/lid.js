// The snap-on hinged lid and what it needs in its bin's walls, ported from ref/organizer-lid and ref/organizer-tray.
// Local frame: the hinge line is the X axis, the lid's top is z = TOP (level with the rim) and its tab points to -Y.
// The bin's opening is w wide and d deep: x = +-w/2, from y = BACK - d (front face) to y = BACK (wall behind the hinge).

export const TOP = 2, BACK = 2.3, THICK = 1.8, MIN_OPENING = 14;
const GAP = 0.2;                       // lid to wall, each side
const PIN = 1.85, HOLE = 2.1, REACH = 0.65, HOLE_DEPTH = 0.8;  // holes are blind, so neighbours never meet
const HINGE_GAP = 0.35, CLICK_W = 1.4, BUMP = 0.85, GUIDE = 0.15, KEEP_GAP = 0.12;
const BUMP_AT = 1.95;                  // bump's middle from the front face
const FINGER = 8.45;                   // click finger, from its root to the bump

/**
 * Sizes for one lid, or null if the opening cannot take one.
 * opening: the bin's clear plan in this frame; rl, rr: radius of its front-left and front-right corners (0 = square).
 */
export function lidFit({ w, d, opening, rl = 0, rr = 0, tabX = 0 }) {
  if (w < MIN_OPENING - 1e-6 || d < MIN_OPENING - 1e-6) return null;
  // the click goes on a side whose front corner is square; on the left unless only the left one is round
  const hand = rl > 0 && !(rr > 0) ? 1 : -1;
  const round = (s) => (s < 0 ? rl : rr);
  const yo = d - BACK;                                                        // hinge line to the front face
  const bumpAt = round(hand) ? Math.max(BUMP_AT, round(hand) + 1.3) : BUMP_AT; // behind the round, on the straight wall
  if (yo - bumpAt < 5) return null;
  if (Math.max(rl, rr) > yo - 1.6) return null;                             // the round would reach the hinge
  return {
    w, d, opening, rl, rr, tabX, hand, round, yo, bumpAt,
    half: w / 2 - GAP, front: yo - GAP,
    tabW: w > 60 ? Math.min(14, 8 + (w - 60) * 0.2) : 8,
  };
}

/** How far behind the front face the opening starts under the tab's corners: more than 0 by a round corner. */
function sag({ opening, tabX, tabW, yo }) {
  const edge = (x) => {
    let y = Infinity;
    for (const c of opening.toPolygons()) c.forEach(([x0, y0], i) => { const [x1, y1] = c[(i + 1) % c.length]; if ((x0 - x) * (x1 - x) <= 0 && x0 !== x1) y = Math.min(y, y0 + (y1 - y0) * (x - x0) / (x1 - x0)); });
    return Number.isFinite(y) ? y : -yo;
  };
  return Math.max(0, edge(tabX - tabW / 2 + 0.05) + yo, edge(tabX + tabW / 2 - 0.05) + yo);
}

/** The lid. */
export function lidSolid(k, f) {
  const { half, front, hand, tabX, tabW, opening, yo } = f, pinEnd = f.w / 2 + REACH;
  const step = HINGE_GAP - GAP, by = -(yo - f.bumpAt), top = TOP;

  // side view: rounded behind the hinge line, so it swings past the wall, and thick in front to carry the pins
  const a0 = Math.atan2(-1.4, -1.4283) + 2 * Math.PI, a1 = Math.PI / 2 + 2 * Math.PI, arc = [];
  for (let i = 0; i <= 48; i++) { const a = a0 + (a1 - a0) * (i / 48); arc.push([top * Math.cos(a), top * Math.sin(a)]); }
  const profile = k.poly([[0, top], [-front, top], [-front, top - THICK], [-4, top - THICK], [-2.6, -1.4], ...arc.slice(0, -1)]);
  // the plan follows the opening, so round corners of the organizer are followed too
  const plan = opening.offset(-GAP).intersect(k.rrect(2 * half, front + 20, [0.6, 0.6, 0, 0], 0, (20 - front) / 2));
  let lid = k.alongX(profile, -half, half).intersect(k.up(plan, 20, -10));

  // a tab to lift with a fingernail, reaching further back where a round corner pulls the plate away
  const tabBack = -front + 1 + Math.max(0, sag(f) - 0.5);
  lid = lid.add(k.up(k.rrect(tabW, tabBack + front + 0.65, [0.4, 0.4, 0, 0], tabX, (tabBack - front - 0.65) / 2), 1, top - 1));

  // a slit frees the click finger
  const slitX = hand * (half - CLICK_W - 0.55), y0 = -front - 5, y1 = Math.min(-3, by + FINGER) - 0.55;
  lid = lid.subtract(k.up(k.rect(1.1, y1 - y0, slitX, (y0 + y1) / 2).add(k.circle(1.1, slitX, y1)), 20, -10));
  // the barrel's ends stand back from the walls, a touch more behind the pin that goes in first
  for (const s of [-1, 1]) lid = lid.subtract(k.box(s > 0 ? half - step : -half - 1, -2, -5, s > 0 ? half + 1 : -half + step, 4, 5));
  const tilt = half - step - 0.17;
  lid = lid.subtract(k.box(hand > 0 ? tilt : -half - 1, 0.6, -5, hand > 0 ? half + 1 : -tilt, 4.6, 5));
  // keeper pads: they drop between the walls as the lid closes, so it cannot slide off a pin
  const keep = half + GAP - KEEP_GAP;
  lid = lid.add(k.box(-keep, -3.25, 0.35, keep, -2.25, 1.65));
  // two solid pins, one with a slope that helps it over the wall
  lid = lid.add(k.alongX(k.circle(PIN), -pinEnd, pinEnd));
  const side = -hand, r = PIN / 2;
  lid = lid.subtract(k.up(k.poly([[side * (pinEnd - REACH), r + 0.1], [side * (pinEnd - REACH), r], [side * pinEnd, 0.1], [side * (pinEnd + 0.4), 0.1], [side * (pinEnd + 0.4), r + 0.1]]), 4, -2));

  // the bump that clicks into the side groove, its ends sloped so it slides out without catching
  const bz = top - 1;
  lid = lid.add(k.alongY(k.poly([[hand * (half - 0.3), bz + 0.8], [hand * half, bz + 0.8], [hand * (half + BUMP), bz + 0.1], [hand * (half + BUMP), bz - 0.1], [hand * half, bz - 0.8], [hand * (half - 0.3), bz - 0.8]]), by - 1.3, by + 1.3));
  for (const e of [-1, 1]) {
    const end = k.poly([[hand * half, by + e * 1.4], [hand * half, by + e * 1.3], [hand * (half + 1.1), by + e * 0.4], [hand * (half + 1.1), by + e * 1.4]]);
    lid = lid.subtract(k.up(end, THICK + 0.1, top - THICK));
  }
  // a pad opposite, almost touching the wall, so the lid cannot slide away from its click
  const round = f.round(-hand);
  const padY = round ? Math.max(5, front - Math.max(4.8, 0.8 * (round - GAP))) : -by;
  const pad = opening.offset(-(GAP - GUIDE)).intersect(k.rect(1.3, 2.6, -hand * (half - 0.25), -padY));
  return pad.isEmpty() ? lid : lid.add(k.up(pad, THICK - 0.8, top - THICK + 0.5));
}

/** What to cut from the bin's walls for this lid: holes, bevel, fingernail notch and grooves. */
export function lidWalls(k, f, wall) {
  // the reference's level ledge is left out: its notch leaves only a dead sliver of it
  const { w, hand, yo } = f, half = w / 2, face = -yo;

  const cut = pinHoles(k, f);
  // a bevel behind the hinge, so an open lid leans back and stays up
  cut.push(k.alongX(k.poly([[BACK - 0.1, TOP - 1], [BACK, TOP - 1], [BACK + 0.5, TOP], [BACK + 0.5, TOP + 0.1], [BACK - 0.1, TOP + 0.1]]), -half, half));
  // a notch, deep enough to get a fingernail well under the tab
  const [x0, y0, x1, y1] = notchBox(f, wall);
  cut.push(k.box(x0, y0, TOP - 2.4, x1, y1, TOP + 1));
  // grooves for the bump, a little lower than it, so the shut lid is pulled down and does not rattle
  const cz = TOP - 1.18, gy = face + f.bumpAt + 0.05;
  for (const s of [-1, 1]) {
    if (f.round(s) && s !== hand) continue;
    const x = (v) => s * (half + v);
    cut.push(k.alongY(k.poly([[x(-0.5), cz + 0.7], [x(0), cz + 0.7], [x(0.55), cz + 0.2], [x(0.55), cz - 0.2], [x(0), cz - 0.7], [x(-0.5), cz - 0.7]]), gy - 1.5, gy + 1.5));
  }
  return k.union(cut);
}

const pinHoles = (k, f) => [-1, 1].map((s) => k.alongX(k.circle(HOLE), s > 0 ? f.w / 2 - 0.5 : -f.w / 2 - HOLE_DEPTH, s > 0 ? f.w / 2 + HOLE_DEPTH : -f.w / 2 + 0.5));

/** Plan boxes [x0, y0, x1, y1] used to keep one bin's notch out of another's pin holes. */
// By a round corner it reaches further in, so the whole tab has room.
export const notchBox = (f, wall) => { const y = -f.yo - wall / 2, h = (wall + 1.6) / 2, s = sag(f); return [f.tabX - (f.tabW + 1) / 2, y - h, f.tabX + (f.tabW + 1) / 2, y + h + Math.max(0, s - 0.3)]; };
export const holeBoxes = (f) => [-1, 1].map((s) => [Math.min(s * f.w / 2, s * (f.w / 2 + HOLE_DEPTH)), -HOLE / 2, Math.max(s * f.w / 2, s * (f.w / 2 + HOLE_DEPTH)), HOLE / 2]);

/** The flat part of the top that can carry a label: { x, y, w, d } in the lid's frame. */
export function labelArea(k, f, embossed) {
  // clear of the click slit, and for embossed text room for the sunk panel too
  const mx = embossed ? 3.8 : 2.86;
  let w = 2 * (f.half - mx), d = f.front - 3.6;
  const y = -f.front / 2;
  const room = f.opening.offset(-GAP).intersect(k.rect(2 * f.half, f.front, 0, y)).offset(-0.8);
  for (let i = 0; i < 20 && k.rect(w, d, 0, y).subtract(room).area() > 0.05; i++) { w *= 0.93; d *= 0.93; }
  return { x: 0, y, w, d };
}
