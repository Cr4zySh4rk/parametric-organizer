import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeKernel } from '../src/core/kernel.js';
import { normalize, resolve, GF } from '../src/core/params.js';
import { buildCase, caseInfo, shell, shellDims } from '../src/core/case.js';
import { feet } from '../src/core/gridfinity.js';
import { makeText } from '../src/core/text.js';

/** A binary or text STL as a solid. */
function readStl(k, path) {
  const b = fs.readFileSync(path), verts = [], tris = [], ids = new Map();
  const vid = (x, y, z) => { const key = `${x},${y},${z}`; let i = ids.get(key); if (i === undefined) { i = verts.length / 3; verts.push(x, y, z); ids.set(key, i); } return i; };
  if (b.subarray(0, 5).toString() === 'solid' && b.includes('facet')) {
    for (const m of b.toString().matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) tris.push(vid(+m[1], +m[2], +m[3]));
  } else for (let t = 0; t < b.readUInt32LE(80); t++) for (let j = 0; j < 3; j++) { const o = 96 + t * 50 + j * 12; tris.push(vid(b.readFloatLE(o), b.readFloatLE(o + 4), b.readFloatLE(o + 8))); }
  return new k.Manifold(new k.M.Mesh({ numProp: 3, vertProperties: new Float32Array(verts), triVerts: new Uint32Array(tris) }));
}

test('the reference sizes give the reference parts', async (t) => {
  const k = await makeKernel();
  const mine = shell(k, shellDims({ inX: 120.6, inY: 214.6, height: 79.5, lidH: 20, roundR: 10 }));
  // the base without the reference's car, transmitter and camera fittings: the inside above the floor, and the magnet pocket
  const fittings = k.up(k.rrect(120.6, 214.6, 8.4, 60.3, 107.3), 100, 1.4).add(k.Manifold.cylinder(2, 7, 7, 48).translate([12.5, 100.8, 0.4]));
  // changed on purpose: the ribs' ends at the foot and on the lid, and the whole latch: lever, hook, lugs and the lid's pocket
  const grown = (out) => k.rrect(120.6 + 2 * out, 214.6 + 2 * out, 8.4 + out, 60.3, 107.3);
  const changed = {
    base: k.union([fittings, k.box(-20, -20, -1, 150, 240, 5.4), ...[70, 144.6].map((y) => k.box(121, y - 21, -1, 140, y + 21, 59.4))]),
    lid: k.box(-20, -20, 58, 150, 240, 90).subtract(k.stack([[grown(4.4), 57], [grown(4.4), 71.5], [grown(-3.6), 79.5]])).add(k.union([70, 144.6].map((y) => k.box(116, y - 24, 59, 128, y + 24, 76)))),
  };
  for (const [name, file] of [['base', 'base'], ['lid', 'lid']]) {
    const mask = changed[name];
    let a = mine[name], b = readStl(k, new URL(`../ref/stl/${file}.stl`, import.meta.url));
    if (mask) { a = a.subtract(mask); b = b.subtract(mask); }
    const diff = a.subtract(b).volume() + b.subtract(a).volume(), dv = Math.abs(a.volume() - b.volume());
    t.diagnostic(`${name}: ${b.volume().toFixed(0)} mm3, volume off ${(100 * dv / b.volume()).toFixed(3)} %, difference ${(100 * diff / b.volume()).toFixed(3)} %`);
    assert.ok(dv < 0.005 * b.volume() && diff < 0.005 * b.volume(), name);
  }
});

const organizer = (l, w, h, more = {}) => ({ size: { l, w, h, ...more } });
const gridfinity = (cols, rows, units = 4) => ({ mode: 'gridfinity', grid: { cols, rows, units } });
const THROW = 5, PAST = 1.6;
const CASES = {
  '60x40x21': organizer(60, 40, 21), '100x70x23': organizer(100, 70, 23), '160x110x40': organizer(160, 110, 40),
  '170x60x70': organizer(170, 60, 70), '250x180x60': organizer(250, 180, 60), '290x200x40': organizer(290, 200, 40),
  'gridfinity 1x1x3': gridfinity(1, 1, 3), 'gridfinity 3x2x5': gridfinity(3, 2, 5), 'gridfinity 3x2x6': gridfinity(3, 2, 6), 'gridfinity 3x2x7': gridfinity(3, 2, 7),
  '100x70x30': organizer(100, 70, 30), '100x70x44': organizer(100, 70, 44),
  'smallest': organizer(40, 30, 21, { corner: 10 }), 'no outer ribs': organizer(40, 30, 21, { corner: 14 }), 'sharp corners': organizer(120, 80, 30, { corner: 1 }),
  'square corners': organizer(120, 80, 30, { corner: 0 }), 'square, small': organizer(60, 40, 23, { corner: 0 }), 'square, big': organizer(290, 200, 40, { corner: 0 }),
  'corner 14': organizer(100, 70, 23, { corner: 14 }), 'corner 20': organizer(160, 110, 40, { corner: 20 }), 'corner 20, small': organizer(60, 40, 23, { corner: 20 }),
  'gridfinity 1x1': gridfinity(1, 1), 'gridfinity 3x2': gridfinity(3, 2), 'gridfinity 4x4': gridfinity(4, 4), 'gridfinity 6x6x14': gridfinity(6, 6, 14),
};

/** What goes in the case, `slim` mm narrower on each side: the tray with its bottom bevel, or the bins. Sharp top edges. */
function contentSolid(k, p, c, slim = 0) {
  if (p.mode !== 'gridfinity') {
    const at = (inset, z) => [k.rrect(c.l - 2 * (slim + inset), c.w - 2 * (slim + inset), Math.max(0, c.corner - inset)), z];
    return k.stack([at(1.5, 0), at(0, 1.5), at(0, c.h)]);
  }
  return k.union(c.bins.map(({ unit: u, x, y }) => feet(k, u.cw, u.rh).add(k.up(k.rrect(u.cw * GF.pitch - 2 * (GF.gap + slim), u.rh * GF.pitch - 2 * (GF.gap + slim), GF.r), c.h - GF.foot, GF.foot)).translate([x, y, 0])));
}

/** Turns a solid by `deg` about a joint's axis, which runs along X. */
const swing = (solid, joint, deg) => solid.translate(joint.origin.map((v) => -v)).rotate([deg * joint.axis[0], 0, 0]).translate(joint.origin);
const overlap = (a, b) => a.intersect(b).volume();

for (const [name, raw] of Object.entries(CASES)) {
  test(`case for ${name}`, async (t) => {
    const k = await makeKernel(), p = normalize(raw), c = resolve(p), info = caseInfo(p, c);
    const start = performance.now(), parts = buildCase(k, p, c, null);
    const bodies = parts.map((q) => q.bodies[0].solid);
    bodies.forEach((s) => s.volume());                         // Manifold works lazily
    const ms = performance.now() - start;
    assert.ok(ms < 3000, `built in ${ms.toFixed(0)} ms`);
    for (const part of parts) {
      for (const { solid } of part.bodies) {
        assert.equal(solid.status(), 'NoError', part.id);
        assert.equal(solid.decompose().length, 1, `${part.id} is in one piece`);
      }
      const m = part.toBed, mesh = k.mesh(part.bodies[0].solid).vertices;
      let low = Infinity;
      for (let i = 0; i < mesh.length; i += 3) low = Math.min(low, m[2] * mesh[i] + m[6] * mesh[i + 1] + m[10] * mesh[i + 2] + m[14]);
      assert.ok(Math.abs(low) < 0.001, `${part.id} stands on the bed: ${low}`);
    }

    const of = (kind) => parts.filter((q) => q.kind === kind).map((q) => q.bodies[0].solid);
    const [base] = of('caseBase'), [lid] = of('caseLid'), levers = of('lever'), hooks = of('hook'), content = contentSolid(k, p, c);
    assert.equal(levers.length, info.latches);

    // shut: the parts only touch where the reference squeezes (each hook on the lid)
    assert.ok(overlap(base, lid) < 0.01, `base and lid ${overlap(base, lid)}`);
    for (const [i, hook] of hooks.entries()) {
      const squeeze = overlap(hook, lid);
      assert.ok(squeeze > 1 && squeeze < 25, `hook on lid ${squeeze}`);
      for (const [what, a, b] of [['hook and base', hook, base], ['hook and lever', hook, levers[i]], ['lever and base', levers[i], base], ['lever and lid', levers[i], lid]])
        assert.ok(overlap(a, b) < 0.5, `${what} ${overlap(a, b)}`);
    }

    // the latch opens: the lever turns freely, and the hook, kept upright, comes clear of the lid before the lever reaches it
    const { origin } = parts.find((q) => q.kind === 'lever').joint;
    let free = null;
    for (let deg = 5; deg <= 65 && free === null; deg += 5) {
      const a = deg * Math.PI / 180, turned = swing(levers[0], { origin, axis: [-1, 0, 0] }, deg);
      const moved = hooks[0].translate([0, PAST * (Math.cos(a) - 1) - THROW * Math.sin(a), THROW * (1 - Math.cos(a)) - PAST * Math.sin(a)]);
      assert.ok(overlap(turned, base) < 0.05 && overlap(turned, lid) < 0.05 && overlap(turned, moved) < 0.05 && overlap(moved, base) < 0.05, `latch jams at ${deg}`);
      if (deg > 15 && overlap(moved, lid) < 0.01) free = deg;
    }
    assert.ok(free, 'the hook comes free');

    // shut, the hook can't be knocked off: even pulled up 1 mm by force, it runs into the lid's ridge as it turns outward
    const axle = { origin: [origin[0], origin[1] + PAST, origin[2] - THROW], axis: [-1, 0, 0] };
    const OUT = swing(hooks[0], axle, 5).boundingBox().min[1] < swing(hooks[0], axle, -5).boundingBox().min[1] ? 1 : -1;
    const caught = [2, 4, 6, 8, 10].map((deg) => overlap(swing(hooks[0], axle, OUT * deg).translate([0, 0, 1]), lid));
    assert.ok(Math.max(...caught) > 1, `the hook slips off: ${caught}`);

    // the lid can't shift along its hinge: free where it is, caught by the base's knuckles 0.15 to either side
    assert.ok(overlap(lid, base) < 0.05 && [-0.15, 0.15].every((x) => overlap(lid.translate([x, 0, 0]), base) > 1), 'sideways play at the hinge');

    // nothing stands out below the base's bevelled foot
    const low = base.boundingBox(), skirt = base.slice(low.min[2] + 0.2).bounds(), wall = base.slice(low.min[2] + 1).bounds();
    for (const i of [0, 1]) assert.ok(wall.min[i] - skirt.min[i] < -0.75 && wall.max[i] - skirt.max[i] > 0.75, 'the foot tapers all round');

    // a light friction fit: the ribs bite, by less than 0.06
    const bite = overlap(base, content);
    assert.ok(bite > 0.01, `crush ribs reach the content: ${bite}`);
    assert.ok(overlap(base, contentSolid(k, p, c, 0.06)) < 0.001, 'nothing but the ribs touches, and no deeper than 0.06');
    assert.equal(overlap(lid, content) < 0.001, true, 'the lid clears the content');
    const above = k.box(-c.l / 4 - 0.5, -2, c.h, -c.l / 4 + 0.5, 2, c.h + 0.3);
    assert.ok(overlap(lid, above) > 0.1, 'the lid ends just above the content');
    // and it does so in one flat face, all over the content
    const face = k.up(k.rrect(c.l - 4, c.w - 4, Math.max(0, c.corner - 2)), 0.1, c.h + 0.16);
    assert.ok(face.subtract(lid).volume() < 0.01, `the lid is flat inside: ${face.subtract(lid).volume()}`);

    // no higher than it must be: the content stands on the case's own floor
    assert.ok(Math.abs(base.boundingBox().min[2] + 1.6) < 1e-6, 'nothing under the content');
    assert.ok(info.outer.h <= c.h + 1.6 + 9.5 || c.corner < 6, `${info.outer.h} high for ${c.h}`);

    // enclosed, and enough of it stands above the base's rim to lift it out
    const joint = parts[1].joint, rim = joint.origin[2], box = lid.boundingBox(), inside = content.boundingBox(), floor = base.boundingBox();
    assert.ok(c.h - rim >= (c.h < 22.2 ? 6 : 8) - 1e-6, `stands ${c.h - rim} above the rim`);
    assert.ok(box.max[2] >= c.h + 1.6 && floor.min[2] <= -1.6 + 1e-6);
    for (const i of [0, 1]) assert.ok(box.min[i] < inside.min[i] - 1.6 && box.max[i] > inside.max[i] + 1.6);

    // the lid swings open over the content
    const fixed = base.add(content.subtract(base));
    let worst = 0;
    for (let deg = 0; deg <= 105; deg += 5) worst = Math.max(worst, overlap(swing(lid, joint, deg), fixed));
    assert.ok(worst < 0.01, `the swinging lid hits by ${worst} mm3`);

    t.diagnostic(`${ms.toFixed(0)} ms, outside ${info.outer.l.toFixed(1)} x ${info.outer.w.toFixed(1)} x ${info.outer.h.toFixed(1)}, ${info.latches} latch(es), rib bite ${bite.toFixed(1)} mm3, hook squeeze ${overlap(hooks[0], lid).toFixed(1)} mm3, swing ${worst.toFixed(3)} mm3`);
  });
}

test('a title goes into the lid and reads from the front', async (t) => {
  const fonts = { 'DejaVu Sans': {} };
  for (const [key, file] of [['regular', 'DejaVuSans.ttf'], ['bold', 'DejaVuSans-Bold.ttf']]) {
    const path = `/usr/share/fonts/truetype/dejavu/${file}`;
    if (!fs.existsSync(path)) return t.skip('DejaVu fonts are not installed');
    const b = fs.readFileSync(path);
    fonts['DejaVu Sans'][key] = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  }
  const k = await makeKernel();
  for (const style of ['embedded', 'embossed', 'engraved']) {
    const p = normalize({ case: { title: 'TOOLS' }, text: { style } }), c = resolve(p);
    const lid = buildCase(k, p, c, makeText(k, fonts))[1], [body, title] = lid.bodies;
    assert.equal(body.solid.decompose().length, 1, style);
    assert.equal(title.slot, 'text');
    assert.ok(overlap(body.solid, title.solid) < 0.001, style);
    const b = title.solid.boundingBox();
    assert.ok(b.max[0] - b.min[0] > b.max[1] - b.min[1], 'runs along X');
    assert.ok(b.max[2] <= body.solid.boundingBox().max[2] + 1e-6, 'nothing stands above the face');
  }
});

test('the lever snaps shut: the hook is stretched over a hump and then eases', async () => {
  const k = await makeKernel();
  // how far the hook must stretch for the lid to clear it, by the lever's angle: the lid's ridge is at a fixed height
  const top = (p) => { const parts = buildCase(k, p, resolve(p), null), lid = parts.find((q) => q.kind === 'caseLid').bodies[0].solid, hook = parts.find((q) => q.kind === 'hook').bodies[0].solid;
    let s = 0; while (overlap(hook.translate([0, 0, s]), lid) > 0.01 && s < 2) s += 0.01; return s; };
  const shut = Object.fromEntries(['light', 'normal', 'firm'].map((snap) => [snap, top(normalize({ size: { l: 100, w: 70, h: 45 }, case: { snap } }))]));
  const hump = Math.hypot(THROW, PAST) - THROW;
  assert.ok(hump > 0.2, `hump ${hump}`);
  assert.ok(Math.abs(shut.normal - 0.3) < 0.03 && shut.light < shut.normal - 0.1 && shut.firm > shut.normal + 0.1, JSON.stringify(shut));
});
