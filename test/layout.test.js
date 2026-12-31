import test from 'node:test';
import assert from 'node:assert/strict';
import { evenGrid, splitBin, removeBin, setBinSize, moveWall, walls, resolveTree, cleanGrid, mergeGrid, splitGrid, joinBins } from '../src/core/layout.js';
import { normalize, resolve, plateFor, DEFAULTS } from '../src/core/params.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
const byId = (t, id, w = 96.8, d = 66.8) => resolveTree(t, w, d, 1.6).find((b) => b.id === id);

test('even grid fills the organizer exactly', () => {
  const b = resolveTree(evenGrid(5, 4), 96.8, 66.8, 1.6);
  assert.equal(b.length, 20);
  near(b[0].w, (96.8 - 4 * 1.6) / 5);
  near(b[0].x - b[0].w / 2, -48.4);
  near(b[19].y + b[19].d / 2, 33.4);
  assert.deepEqual(b[0].round, [true, false, false, false]);
  assert.deepEqual(b[19].round, [false, false, true, false]);
});
test('bins split, resize and join', () => {
  let t = splitBin(evenGrid(3, 2), 'b2', 'y');
  assert.equal(resolveTree(t, 96.8, 66.8, 1.6).length, 7);
  t = setBinSize(t, 'b1', 'x', 50, 96.8, 66.8, 1.6);
  near(byId(t, 'b1').w, 50);
  near(byId(t, 'b4').w, (96.8 - 3.2) / 3);
  t = setBinSize(t, 'b1', 'x', 500, 96.8, 66.8, 1.6);
  assert.ok(resolveTree(t, 96.8, 66.8, 1.6).every((b) => b.w >= 7.999));
  t = removeBin(t, 'b1');
  assert.equal(resolveTree(t, 96.8, 66.8, 1.6).length, 6);
  const w = walls(t, 96.8, 66.8, 1.6)[0], m = moveWall(t, w.path, w.i, 3, w.room, 1.6);
  assert.notDeepEqual(m, t);
});
test('grid bins merge to whole rectangles and split back', () => {
  const g = { cols: 3, rows: 2, bins: null };
  g.bins = cleanGrid(g);
  assert.equal(g.bins.length, 6);
  g.bins = mergeGrid(g, 0, 0, 1, 0);
  assert.equal(g.bins.length, 5);
  g.bins = mergeGrid(g, 1, 0, 1, 1);
  assert.equal(g.bins.length, 3);
  assert.equal(splitGrid(g, g.bins.find((b) => b.cw === 2).id).length, 6);
});
test('settings are always safe', () => {
  assert.deepEqual(normalize({}).size, DEFAULTS.size);
  const p = normalize({ mode: 'gridfinity', size: { l: 'x', h: -5 }, grid: { cols: 99, bins: [{ c: 0, r: 0, cw: 50, rh: 1 }] }, layout: { split: 'x', parts: [] }, colors: { lid: 'red' } });
  assert.equal(p.size.l, 100); assert.equal(p.size.h, 21); assert.equal(p.grid.cols, 6);
  assert.equal(resolve(p).bins.length, 12);
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(p))), p);
});
test('plates grow only when a part needs it', () => {
  const p = normalize({ printer: 'A1M' });
  assert.deepEqual(plateFor(p, 150), { size: 180, printer: 'A1M', grew: false, switched: false, fits: true });
  assert.equal(plateFor(p, 178).size, 180);
  const b = plateFor(p, 215);
  assert.equal(b.size, 230); assert.equal(b.switched, true); assert.equal(b.fits, true);
  assert.equal(plateFor(normalize({ printer: 'P2S' }), 215).printer, 'P2S');
  assert.equal(plateFor(p, 300).printer, 'H2S');
  assert.equal(plateFor(p, 330).fits, false);
});
test('organizer bins join into bigger ones and the rest stay put', () => {
  const W = 96.8, D = 66.8, T = 1.6, all = (t) => resolveTree(t, W, D, T), tree = evenGrid(5, 4, ['M2']), before = all(tree);
  const area = (a, b) => ({ x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y) });
  // 2 x 2 in the middle of the grid
  const t1 = joinBins(tree, area(before[6], before[12]), W, D, T), after = all(t1);
  assert.equal(after.length, 17);
  const big = after.find((b) => b.w > 30);
  near(big.w, 2 * before[0].w + T); near(big.d, 2 * before[0].d + T);
  for (const b of after) if (b !== big) { const was = before.find((q) => q.id === b.id); for (const k of ['x', 'y', 'w', 'd']) assert.ok(Math.abs(b[k] - was[k]) < 1e-6, `${b.id} ${k}`); }
  // a second one beside it, then one that grows to swallow both
  const t2 = joinBins(t1, area(before[3], before[9]), W, D, T);
  assert.equal(all(t2).length, 14);
  // labels survive, and a label wins over a blank
  assert.equal(all(joinBins(tree, area(before[0], before[1]), W, D, T)).find((b) => b.label).label, 'M2');
  assert.equal(all(joinBins(tree, { x0: -W, x1: W, y0: -D, y1: D }, W, D, T)).length, 1);
  // four bins around a fifth lock each other in: refused, not mangled
  let p = evenGrid(3, 3); const b = all(p), at = (i, j) => area(b[i], b[j]);
  for (const [i, j] of [[0, 1], [2, 5], [7, 8]]) { p = joinBins(p, at(i, j), W, D, T); assert.ok(p); }
  assert.equal(joinBins(p, at(3, 6), W, D, T), null);
  // random joins never lose space or overlap
  for (let n = 0; n < 200; n++) {
    let q = evenGrid(1 + n % 6, 1 + n % 5);
    for (let i = 0; i < 4; i++) { const l = all(q), [c, d] = [l[Math.floor(Math.random() * l.length)], l[Math.floor(Math.random() * l.length)]]; q = joinBins(q, area(c, d), W, D, T) ?? q; }
    const l = all(q), walled = l.reduce((s, r) => s + (r.w + T) * (r.d + T), 0);
    assert.ok(Math.abs(walled - (W + T) * (D + T)) < 1e-6, 'space adds up');
  }
});
