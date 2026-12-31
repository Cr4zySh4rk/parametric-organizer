// The organizer tray (or one Gridfinity bin per part) and the lid of every bin.
import { GF } from './params.js';
import { feet } from './gridfinity.js';
import { TOP, BACK, MIN_OPENING, lidFit, lidSolid, lidWalls, notchBox, holeBoxes, labelArea } from './lid.js';

const BOTTOM_BEVEL = 1.5, RIM_BEVEL = 0.7, BIN_RIM_BEVEL = 0.5, SCOOP = 1.2;
const BIN_FLOOR = 5.5;      // Gridfinity: flat, above the 4.75 mm foot
const HINGE_R = 0.5;        // Gridfinity: opening corners at the hinge end
const OPEN = 95;                  // degrees a lid opens in the preview
// Which opening corners [fl, fr, br, bl] sit at the hinge, and at the lid's own front-left and front-right, per turn.
// Turn 0 has the hinge at the back; it is the first choice, then front, left and right.
const SIDES = [[0, [2, 3], [0, 1]], [180, [0, 1], [2, 3]], [90, [0, 3], [1, 2]], [-90, [1, 2], [3, 0]]];

const spin = (turn, x, y) => { const a = turn * Math.PI / 180, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a)); return [x * c - y * s, x * s + y * c]; };
const place = (solid, l) => solid.rotate([0, 0, l.turn]).translate([l.hinge[0], l.hinge[1], l.hz]);

/** Each bin's opening in the organizer frame: the plan and the radius of its rounded corners. */
function openings(k, p, content) {
  const t = content.wall;
  if (p.mode === 'gridfinity') {
    const R = GF.r - t;
    return content.bins.map((bin) => ({ bin, plan: k.rrect(bin.w, bin.d, [R, R, HINGE_R, HINGE_R], bin.x, bin.y), radii: [R, R, 0, 0] }));
  }
  const iw = content.l - 2 * t, id = content.w - 2 * t, R = Math.max(0, content.corner - t), inner = k.rrect(iw, id, R);
  // the organizer's own corner cuts whichever bin corners stick out past it, however the bins are laid out
  const cut = (x, y) => { const qx = Math.abs(x) - (iw / 2 - R), qy = Math.abs(y) - (id / 2 - R); return qx > 0 && qy > 0 && Math.hypot(qx, qy) - R > 0.35 ? R : 0; };
  return content.bins.map((bin) => {
    const x0 = bin.x - bin.w / 2, x1 = bin.x + bin.w / 2, y0 = bin.y - bin.d / 2, y1 = bin.y + bin.d / 2;
    const rect = k.rect(bin.w, bin.d, bin.x, bin.y);
    return { bin, plan: R > 0 ? rect.intersect(inner) : rect, radii: [cut(x0, y0), cut(x1, y0), cut(x1, y1), cut(x0, y1)], inner: { iw, id, R } };
  });
}

/** How far the wall behind the hinge has to come forward until the organizer's round corners clear the lid's barrel. */
function thicken({ bin, inner: { iw, id, R } }) {
  const reach = Math.abs(bin.x) + bin.w / 2;
  for (let e = 0; e < bin.d; e += 0.05) {
    const up = bin.y + bin.d / 2 - e - (id / 2 - R);
    const half = up <= 0 ? iw / 2 : iw / 2 - R + Math.sqrt(Math.max(0, R * R - up * up));
    if (reach - half <= 0.2) return e;
  }
  return bin.d;
}

/** Chooses the hinge side of one bin's lid. Returns null if it cannot have one; may shorten the opening. */
function hingeFor(k, o) {
  for (const [turn, at] of SIDES) {
    if (at.some((i) => o.radii[i])) continue;
    const l = fitted(k, o, turn);
    if (l) return l;
  }
  return SIDES.every(([, at]) => at.some((i) => o.radii[i])) ? fitted(k, o, 0, thicken(o)) : null;
}

/** One bin's lid with its hinge on the side `turn` gives, the wall behind brought e forward. Null if it does not fit. */
function fitted(k, o, turn, e = 0) {
  const [a, b] = SIDES.find((s) => s[0] === turn)[2];
  const side = turn % 180 !== 0, d = (side ? o.bin.w : o.bin.d) - e, w = side ? o.bin.d : o.bin.w;
  const c = [o.bin.x, o.bin.y - e / 2];
  const hinge = spin(turn, 0, d / 2 - BACK).map((v, i) => v + c[i]);
  const plan = e ? o.plan.intersect(k.rect(o.bin.w, o.bin.d - e, c[0], c[1])) : o.plan;
  const fit = lidFit({ w, d, opening: plan.translate([-hinge[0], -hinge[1]]).rotate(-turn), rl: o.radii[a], rr: o.radii[b] });
  return fit && { turn, hinge, plan, fit };
}

/**
 * Hinges in a row face one way: if one bin of a row must hinge at the front, its neighbors that can, do too.
 * Columns need nothing like it: a bin only hinges left or right when it reaches both ends, so it has its column to itself.
 */
function alignRows(k, list) {
  const same = (a, b) => Math.abs(a.bin.y - b.bin.y) < 0.05 && Math.abs(a.bin.d - b.bin.d) < 0.05;
  const leaders = list.filter((o) => o.lid?.turn === 180);
  for (const o of list) {
    if (o.lid?.turn !== 0 || o.radii[0] || o.radii[1] || !leaders.some((q) => same(o, q))) continue;
    o.lid = fitted(k, o, 180) ?? o.lid;
  }
}

/**
 * How far each lid opens in the preview: 95 degrees, less where two open lids would meet. The one reaching further
 * behind its own hinge to where they meet gives way; back-to-back rows reach alike, so both stop short.
 */
function openAngles(lids) {
  const cache = new Map();
  const swung = (l) => {
    const key = `${lids.indexOf(l)} ${l.open}`;
    if (!cache.has(key)) {
      const solid = place(l.shape.solid.rotate([-l.open, 0, 0]), l);
      cache.set(key, { solid, box: solid.boundingBox() });
    }
    return cache.get(key);
  };
  /** Where two open lids run into each other, or null. */
  const meet = (a, b) => {
    if (![0, 1, 2].every((i) => a.box.min[i] < b.box.max[i] && b.box.min[i] < a.box.max[i])) return null;
    const both = a.solid.intersect(b.solid);
    if (both.volume() <= 1e-3) return null;
    const box = both.boundingBox();
    return [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2];
  };
  const behind = (l, [x, y]) => spin(-l.turn, x - l.hinge[0], y - l.hinge[1])[1];
  for (const l of lids) l.open = OPEN;
  for (let again = true; again;) {
    again = false;
    for (const [i, a] of lids.entries()) {
      for (const b of lids.slice(i + 1)) {
        for (let at; a.open > 0 && b.open > 0 && (at = meet(swung(a), swung(b))); again = true) {
          const more = behind(a, at) - behind(b, at);
          if (more > -0.5) a.open--;
          if (more < 0.5) b.open--;
        }
      }
    }
  }
}

/** A plan box in a lid's frame, moved to the organizer. */
const toWorld = (l, [x0, y0, x1, y1]) => {
  const [a, b] = spin(l.turn, x0, y0), [c, d] = spin(l.turn, x1, y1);
  return [Math.min(a, c) + l.hinge[0], Math.min(b, d) + l.hinge[1], Math.max(a, c) + l.hinge[0], Math.max(b, d) + l.hinge[1]];
};
const overlap = (a, b) => a[0] < b[2] - 0.01 && b[0] < a[2] - 0.01 && a[1] < b[3] - 0.01 && b[1] < a[3] - 0.01;

/** Slides a tab along its edge until its notch opens no other bin's pin hole. Returns false if it cannot. */
function clearTab(hinged, me, wall) {
  const holes = hinged.filter((l) => l !== me).flatMap((l) => holeBoxes(l.fit).map((b) => toWorld(l, b)));
  const reach = me.fit.half - me.fit.tabW / 2 - 2.6;
  for (let x = 0; x <= reach + 1e-9; x += 0.5) {
    for (const tabX of x ? [-x, x] : [0]) {
      const box = toWorld(me, notchBox({ ...me.fit, tabX }, wall));
      if (!holes.some((h) => overlap(box, h))) { me.fit.tabX = tabX; return true; }
    }
  }
  return false;
}

/** The cavity of one bin, with sloped floor edges so small parts slide out. */
function cavity(k, plan, floor, top) {
  const b = plan.bounds();
  if (Math.min(b.max[0] - b.min[0], b.max[1] - b.min[1]) < 2 * SCOOP + 1) return k.up(plan, top + 1 - floor, floor);
  return k.stack([[plan.offset(-SCOOP), floor], [plan, floor + SCOOP], [plan, top + 1]]);
}

/** Cuts the bins into a blank, and what their lids need into the walls. */
function hollow(k, blank, list, floor, top, wall) {
  const hinged = list.filter((o) => o.lid);
  let s = blank.subtract(k.union(list.filter((o) => !o.plan.isEmpty()).map((o) => cavity(k, o.lid?.plan ?? o.plan, floor, top))));
  if (!hinged.length) return s;
  return s.subtract(k.union(hinged.map((o) => place(lidWalls(k, o.lid.fit, wall), o.lid))));
}

export function buildOrganizer(k, p, content, text) {
  const { l, w, h: H, wall } = content, grid = p.mode === 'gridfinity', notes = [], parts = [];
  const list = openings(k, p, content);
  for (const [i, o] of list.entries()) {
    o.n = i + 1;
    o.lid = o.bin.lid && !o.plan.isEmpty() ? hingeFor(k, o) : null;
    if (p.lids && o.bin.lid && !o.lid) notes.push(Math.min(o.bin.w, o.bin.d) >= MIN_OPENING && o.radii.some((r) => r > 0)
      ? `Bin ${o.n} is left open: the organizer's corner is too round there for a lid. Use a smaller corner radius or a bigger bin.`
      : `Bin ${o.n} is too small for a lid (it needs ${MIN_OPENING} x ${MIN_OPENING} mm clear), so it is left open.`);
  }
  alignRows(k, list);
  const hinged = list.filter((o) => o.lid).map((o) => o.lid);
  for (const l of hinged) l.hz = H - TOP;
  for (const o of list) if (o.lid && !clearTab(hinged, o.lid, wall)) notes.push(`Bin ${o.n}: its fingernail notch opens a neighbor's hinge hole. Make the two bins' sizes differ less or turn one lid off.`);
  const bare = list.filter((o) => !o.lid && o.bin.label.trim()).length;
  if (bare) notes.push(`${bare} label${bare > 1 ? 's are' : ' is'} not printed: labels go on lids, and ${bare > 1 ? 'those bins have' : 'that bin has'} none.`);

  const at = (x, y) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, 0, 1];
  const tray = (id, name, kind, solid, toBed) => parts.push({ id, name, kind, bodies: [{ name, slot: 'body', solid }], toBed, joint: null, print: { walls: 3, infill: 20 } });
  if (grid) {
    for (const o of list) {
      const { bin } = o, { cw, rh } = bin.unit, ow = cw * GF.pitch - 2 * GF.gap, od = rh * GF.pitch - 2 * GF.gap;
      const plan = k.rrect(ow, od, GF.r, bin.x, bin.y);
      const body = k.stack([[plan, GF.foot], [plan, H - BIN_RIM_BEVEL], [k.rrect(ow - 2 * BIN_RIM_BEVEL, od - 2 * BIN_RIM_BEVEL, GF.r - BIN_RIM_BEVEL, bin.x, bin.y), H]]);
      const blank = body.add(feet(k, cw, rh).translate([bin.x, bin.y, 0]));
      tray(`bin-${bin.id}`, `Bin ${cw}x${rh}: ${bin.label.trim().replace(/\n/g, ' ') || o.n}`, 'bin', hollow(k, blank, [o], BIN_FLOOR, H, wall), at(-bin.x, -bin.y));
    }
  } else {
    const plan = (inset) => k.rrect(l - 2 * inset, w - 2 * inset, Math.max(0, content.corner - inset));
    const blank = k.stack([[plan(BOTTOM_BEVEL), 0], [plan(0), BOTTOM_BEVEL], [plan(0), H - RIM_BEVEL], [plan(RIM_BEVEL), H]]);
    tray('tray', 'Organizer tray', 'organizer', hollow(k, blank, list, p.size.floor, H, wall), at(0, 0));
  }

  // one lid per distinct shape, moved to its bin; the label is put on last, in the organizer's frame
  const shapes = new Map(), { style, color, depth, size, font, bold } = p.text;
  for (const l of hinged) {
    const { fit } = l, r = (v) => Math.round(v * 100);
    const key = [fit.w, fit.d, fit.rl, fit.rr, fit.tabX, ...fit.opening.toPolygons().flat(2)].map(r).join();
    let shape = shapes.get(key);
    if (!shape) shapes.set(key, shape = { id: shapes.size, solid: lidSolid(k, fit), area: labelArea(k, fit, style === 'embossed') });
    l.shape = shape;
  }
  openAngles(hinged);
  for (const o of list) {
    if (!o.lid) continue;
    const { turn, hinge, shape } = o.lid;
    let solid = place(shape.solid, o.lid), inlay = null;
    const label = o.bin.label.trim(), name = `Lid: ${label.replace(/\n/g, ' ') || o.n}`;
    if (label) {
      const side = turn % 180 !== 0, { area } = shape;
      const plan = text.plan(label, { w: side ? area.d : area.w, d: side ? area.w : area.d, size, font, bold });
      const [x, y] = spin(turn, area.x, area.y).map((v, i) => v + hinge[i]);
      const done = text.apply(k, solid, plan, { x, y, top: H, style, color, depth, slot: 'text' });
      ({ solid, inlay } = done);
      const warn = [plan.warn, done.warn].filter(Boolean).join(' ');
      if (warn) notes.push(`${name}: ${warn}`);
    }
    const box = solid.boundingBox(), cx = (box.min[0] + box.max[0]) / 2, cy = (box.min[1] + box.max[1]) / 2;
    const bodies = [{ name, slot: 'lid', solid }];
    if (inlay && !inlay.isEmpty()) bodies.push({ name: `Label: ${label.replace(/\n/g, ' ')}`, slot: 'text', solid: inlay });
    parts.push({
      id: `lid-${o.bin.id}`, name, kind: 'lid', bodies,
      toBed: [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1, 0, -cx, cy, H, 1], // face down
      joint: { origin: [hinge[0], hinge[1], o.lid.hz], axis: [...spin(turn, -1, 0), 0], open: o.lid.open },
      print: { walls: 3, infill: 100 },
    });
  }
  parts.notes = notes;
  return parts;
}
