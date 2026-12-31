import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, stl } from './helpers.js';
import { lidFit, lidSolid } from '../src/core/lid.js';
import { buildOrganizer } from '../src/core/organizer.js';
import { platePockets, baseplate } from '../src/core/gridfinity.js';
import { evenGrid } from '../src/core/layout.js';
import { normalize } from '../src/core/params.js';

const { k, text, build } = await setup();
const unit = (id, label = '') => ({ id, label });
const split = (dir, ...parts) => ({ split: dir, parts: parts.map(([size, node]) => ({ size, node })) });
const uneven = split('x', [90, unit('wide', 'Washers')], [40, split('y', [1, unit('s', 'R4')], [3, split('x', [1, unit('t', 'F')], [1, unit('u', 'M2')])])], [12, unit('thin', 'no lid')]);
const mirrored = split('x', [40, unit('a', 'F')], [90, unit('wide', 'F4')]);
const bin = (c, r, cw, rh) => ({ c, r, cw, rh });
const grid = (cols, rows, units, bins) => ({ mode: 'gridfinity', grid: { cols, rows, units, bins } });
const layouts = {
  '5x4': { layout: evenGrid(5, 4) },
  'reference size': { size: { l: 100, w: 69.6, h: 22.9, corner: 7.6 } },
  '1x1': { layout: evenGrid(1, 1) },
  '2x1': { layout: evenGrid(2, 1) },
  '1x3': { layout: evenGrid(1, 3) },
  'uneven, corner 10': { size: { l: 180, w: 90, h: 30, corner: 10 }, layout: uneven },
  'mirrored, corner 8': { size: { l: 150, w: 90, h: 20, corner: 8 }, layout: mirrored },
  'square corners': { size: { corner: 0 }, layout: evenGrid(5, 4) },
  'corner 14': { size: { corner: 14 }, layout: evenGrid(5, 4) },
  'corner 20': { size: { l: 160, w: 110, h: 30, corner: 20 }, layout: evenGrid(4, 3) },
  'corner 20, small bins': { size: { corner: 20 }, layout: evenGrid(5, 4) },
  'corner 20, one bin': { size: { l: 80, w: 60, h: 25, corner: 20 }, layout: evenGrid(1, 1) },
  'corner 1': { size: { corner: 1 }, layout: evenGrid(3, 2) },
  'corner 4': { size: { corner: 4 }, layout: evenGrid(3, 2) },
  '90 mm wide bin': { size: { l: 93.2, w: 60, h: 30, corner: 1 }, layout: evenGrid(1, 1) },
  'smallest bins with lids': { size: { l: 51.2, w: 33.2, h: 12, corner: 1 }, layout: evenGrid(3, 2) },
  'gridfinity 1x1, 2 units': grid(1, 1, 2),
  'gridfinity 2x1, 4 units': grid(2, 1, 4, [bin(0, 0, 2, 1)]),
  'gridfinity 2x2, 8 units': grid(2, 2, 8, [bin(0, 0, 2, 2)]),
  'gridfinity 1x3, 4 units': grid(1, 3, 4, [bin(0, 0, 1, 3)]),
};
const built = Object.fromEntries(Object.entries(layouts).map(([n, raw]) => [n, build(raw)]));

const lidsOf = (r) => r.parts.filter((q) => q.kind === 'lid');
const whole = (part) => part.bodies.map((b) => b.solid).reduce((a, b) => a.add(b));
const houseOf = (r, lid) => r.parts.find((q) => q.id === 'tray' || q.id === lid.id.replace('lid', 'bin')).bodies[0].solid;
const swung = (solid, { origin, axis }, deg) => solid.translate(origin.map((v) => -v)).rotate(axis.map((v) => v * deg)).translate(origin);
/** Where a point of the organizer sits in the lid's own frame, as distances from the hinge line. */
const fromHinge = (box, { origin, axis }) => ({ across: Math.abs(axis[0]) > 0.5 ? [box.min[1] - origin[1], box.max[1] - origin[1]] : [box.min[0] - origin[0], box.max[0] - origin[0]], z: [box.min[2] - origin[2], box.max[2] - origin[2]] });

test('lids match the approved blanks', () => {
  for (const [name, rl, rr] of [['standard', 0, 0], ['corner_a1_d5', 6.2, 0], ['corner_a5_d1', 0, 6.2]]) {
    // the blanks are the reference's own frame, which is this one: hinge on X, top at z = 2, tab toward -Y
    const w = 17.92, d = 15.7, opening = k.rrect(w, d, [rl, rr, 0, 0], 0, 2.3 - d / 2);
    const mine = lidSolid(k, lidFit({ w, d, opening, rl, rr })), ref = stl(k, `./fixtures/${name}.stl`);
    const diff = mine.subtract(ref).volume() + ref.subtract(mine).volume();
    assert.ok(Math.abs(mine.volume() / ref.volume() - 1) < 0.01, `${name} volume ${mine.volume()} vs ${ref.volume()}`);
    assert.ok(diff / ref.volume() < 0.01, `${name} difference ${diff}`);
  }
});

test('every part is one watertight piece that prints flat on the bed', () => {
  for (const [name, r] of Object.entries(built)) {
    for (const part of r.parts) {
      const solid = part.bodies[0].solid;
      assert.equal(solid.status(), 'NoError', `${name} ${part.id}`);
      assert.equal(solid.decompose().length, 1, `${name} ${part.id} pieces`);
      const low = whole(part).transform(part.toBed).boundingBox().min[2];
      assert.ok(Math.abs(low) < 1e-3, `${name} ${part.id} bed ${low}`);
    }
  }
});

test('lids are where expected', () => {
  const count = (n) => lidsOf(built[n]).length;
  assert.deepEqual(['5x4', '1x1', '2x1', '1x3', '90 mm wide bin', 'smallest bins with lids'].map(count), [20, 1, 2, 3, 1, 6]);
  assert.equal(count('uneven, corner 10'), 4);
  assert.equal(count('square corners'), 20);
  assert.equal(count('corner 14'), 20);
  assert.equal(count('corner 20, small bins'), 16);
  assert.match(built['corner 20, small bins'].parts.notes.join(' '), /too round/);
  assert.equal(count('corner 20'), 12);
  assert.match(built['uneven, corner 10'].parts.notes.join(' '), /left open.*not printed/);
  const turns = new Set(Object.values(built).flatMap(lidsOf).map((l) => l.joint.axis.slice(0, 2).map(Math.round).join()));
  assert.equal(turns.size, 4, 'all four hinge sides are covered');
  const small = build({ size: { l: 60, w: 40 }, layout: evenGrid(5, 4) });
  assert.equal(lidsOf(small).length, 0);
  assert.equal(small.parts.notes.length, 20);
});

test('closed lids touch only at the snap bump, as the reference does', () => {
  for (const [name, r] of Object.entries(built)) {
    const lids = lidsOf(r);
    for (const lid of lids) {
      const hit = whole(lid).intersect(houseOf(r, lid));
      // the reference's preload: a bump 2.3 x 0.8 reaching into a groove that sits 0.18 lower
      assert.ok(hit.volume() < 0.18, `${name} ${lid.id} overlaps ${hit.volume()}`);
      for (const piece of hit.decompose().filter((s) => s.volume() > 1e-3)) {
        const b = piece.boundingBox(), size = b.max.map((v, i) => v - b.min[i]);
        assert.ok(Math.max(size[0], size[1]) < 2.4 && size[2] < 0.9 && Math.min(size[0], size[1]) < 0.7, `${name} ${lid.id} overlap ${size}`);
      }
    }
    for (let i = 0; i < lids.length; i++) for (let j = i + 1; j < lids.length; j++) assert.ok(whole(lids[i]).intersect(whole(lids[j])).volume() < 1e-3, `${name} ${lids[i].id} hits ${lids[j].id}`);
  }
});

test('lids swing open to 95 degrees, dragging only the bump out of its groove', () => {
  for (const [name, r] of Object.entries(built)) {
    for (const lid of lidsOf(r)) {
      const house = houseOf(r, lid), solid = whole(lid);
      for (let deg = 5; deg <= 95; deg += 5) {
        const hit = swung(solid, lid.joint, deg).intersect(house), v = hit.volume();
        if (deg >= 10) assert.ok(v < 0.01, `${name} ${lid.id} at ${deg}: ${v}`);
        else assert.ok(v < 0.6, `${name} ${lid.id} at ${deg}: ${v}`);
      }
    }
  }
});

test('both pins of every lid are held from above', () => {
  for (const [name, r] of Object.entries(built)) {
    for (const lid of lidsOf(r)) {
      const lifted = whole(lid).translate([0, 0, 0.6]).intersect(houseOf(r, lid));
      const { origin, axis } = lid.joint, along = Math.abs(axis[0]) > 0.5 ? 0 : 1;
      const ends = new Set();
      for (const piece of lifted.decompose()) {
        const b = piece.boundingBox();
        if (Math.abs((b.min[1 - along] + b.max[1 - along]) / 2 - origin[1 - along]) < 1.2 && b.max[2] > origin[2] + 1) ends.add(Math.sign((b.min[along] + b.max[along]) / 2 - origin[along]));
      }
      assert.equal(ends.size, 2, `${name} ${lid.id}`);
    }
  }
});

test('hinges in a row face the same way, as in the reference', () => {
  for (const name of ['5x4', 'reference size']) {
    const turns = lidsOf(built[name]).map((l) => Math.round(l.joint.axis[0]));
    // axis -X is a hinge at the back, +X at the front; rows run front to back, five bins each
    assert.deepEqual(turns, [...Array(15).fill(-1), ...Array(5).fill(1)], name);
  }
});

test('open lids do not meet', () => {
  for (const [name, r] of Object.entries(built)) {
    const open = lidsOf(r).map((l) => ({ id: l.id, solid: swung(whole(l), l.joint, l.joint.open) }));
    for (let i = 0; i < open.length; i++) for (let j = i + 1; j < open.length; j++) assert.ok(open[i].solid.intersect(open[j].solid).volume() < 1e-3, `${name} ${open[i].id} hits ${open[j].id}`);
  }
  // the back row and the one before it share a wall; the approved design opens these to 93
  const angles = lidsOf(built['reference size']).map((l) => l.joint.open);
  assert.deepEqual(angles.slice(0, 10), Array(10).fill(95));
  for (const a of angles.slice(10)) assert.ok(a >= 92 && a <= 94, `${a}`);
});

test('no ledge is left in the bins', () => {
  const r = built['5x4'], tray = r.parts[0].bodies[0].solid;
  for (const { x, y, w, d } of r.content.bins.filter((b) => !b.round.some(Boolean))) {
    // just inside the front face, where the ledge was: under the rim, below the notch
    assert.ok(tray.intersect(k.box(x - w / 2 + 1, y - d / 2 + 0.05, r.content.h - 4, x + w / 2 - 1, y - d / 2 + 0.8, r.content.h - 2.45)).isEmpty());
  }
});

test('a 5 x 4 organizer with labels builds quickly', () => {
  const names = Array.from({ length: 20 }, (_, i) => `M3 x${i + 4}`), start = performance.now();
  const r = build({ layout: evenGrid(5, 4, names) });
  assert.equal(lidsOf(r).filter((l) => l.bodies.length === 2).length, 20);
  assert.ok(performance.now() - start < 4000);
});

test('gridfinity feet drop into the plate pockets with room all round', () => {
  for (const [cols, rows, units] of [[1, 1, 2], [2, 1, 4], [2, 2, 8], [1, 3, 4]]) {
    const r = build({ ...grid(cols, rows, units, [bin(0, 0, cols, rows)]), lids: false });
    const solid = r.parts[0].bodies[0].solid, plate = baseplate(k, cols, rows, 0);
    const box = solid.boundingBox();
    assert.deepEqual(box.max.map((v, i) => +(v - box.min[i]).toFixed(2)), [cols * 42 - 0.5, rows * 42 - 0.5, units * 7]);
    const at = (x, y) => solid.translate([x, y, 0]).intersect(plate).volume();
    assert.ok(at(0, 0) < 1e-6);
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      assert.ok(at(x * 0.24, y * 0.24) < 1e-6, 'at least 0.24 free');
      assert.ok(at(x * 0.3, y * 0.3) > 0, 'no more than 0.3 free');
    }
  }
  assert.equal(platePockets(k, 2, 3, 5).boundingBox().min[2], 5);
});

test('buildOrganizer leaves its inputs alone and works without lids', () => {
  const p = normalize({ lids: false }), content = { l: 100, w: 70, h: 23, corner: 8, wall: 1.2, bins: [{ id: 'a', label: 'x', x: 0, y: 0, w: 97.6, d: 67.6, lid: false }] };
  const before = JSON.stringify(content), parts = buildOrganizer(k, p, content, text);
  assert.equal(JSON.stringify(content), before);
  assert.equal(parts.length, 1);
  assert.match(parts.notes.join(), /not printed/);
});
