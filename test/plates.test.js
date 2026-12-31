import test from 'node:test';
import assert from 'node:assert/strict';
import { packPlates, footprint, squareOn } from '../src/core/plates.js';
import { PRINTERS, normalize, plateFor, bedOf } from '../src/core/params.js';
import { makeKernel } from '../src/core/kernel.js';

const item = (w, d, kind = 'lid', slot = kind, name = `${kind} ${w}x${d}`) => ({ part: { name, kind, bodies: [{ slot }] }, w, d });

/** Inside the margin, apart by the gap, everything placed once. */
function check(items, { plates, tooBig }, { plate = 180, margin = 4, gap = 3 } = {}) {
  const placed = plates.flatMap((pl) => pl.items);
  assert.equal(placed.length + tooBig.length, items.length);
  assert.equal(new Set([...placed.map((q) => q.part), ...tooBig]).size, items.length);
  for (const pl of plates) {
    assert.ok(pl.items.length, 'no empty plate');
    assert.equal(pl.size, plate);
    pl.items.forEach((a, i) => {
      const it = items.find((q) => q.part === a.part);
      assert.deepEqual([a.w, a.d], a.turn ? [it.d, it.w] : [it.w, it.d]);
      for (const [c, s] of [[a.x, a.w], [a.y, a.d]]) {
        const m = Math.min(Math.max(it.w, it.d) > plate - 2 * margin ? 1 : margin, (plate - s) / 2);
        assert.ok(c - s / 2 >= m - 1e-6 && c + s / 2 <= plate - m + 1e-6, `${a.part.name} leaves the plate: ${c} ${s}`);
      }
      for (const b of pl.items.slice(i + 1)) {
        assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 + gap - 1e-6 || Math.abs(a.y - b.y) >= (a.d + b.d) / 2 + gap - 1e-6, `${a.part.name} and ${b.part.name} are too close`);
      }
    });
  }
}

test('random sets stay on the plate and apart', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const kinds = ['organizer', 'bin', 'lid', 'caseBase', 'caseLid', 'lever', 'hook'];
  for (let run = 0; run < 60; run++) {
    const items = Array.from({ length: 1 + Math.floor(rnd() * 40) }, (_, i) => item(5 + rnd() * 150, 5 + rnd() * 90, kinds[Math.floor(rnd() * kinds.length)], 'body', `p${i}`));
    check(items, packPlates(items));
  }
});

test('long parts use margin 1, longer ones are too big', () => {
  const items = [item(177, 60), item(178, 178), item(179, 20), item(100, 100)];
  const r = packPlates(items);
  check(items, r);
  assert.deepEqual(r.tooBig, [items[2].part]);
  // The 100 mm lid sits beside the 177 mm one.
  assert.equal(r.plates.length, 2);
});

test('a long part shares its plate with what fits beside it, and parts turn when that saves a plate', () => {
  for (const items of [[item(176, 60), item(100, 80)], [item(170, 80), item(80, 170)]]) {
    const r = packPlates(items);
    check(items, r);
    assert.equal(r.plates.length, 1);
  }
});

const FAMILY = { organizer: 'Tray', bin: 'Bins', lid: 'Lids', caseBase: 'Case base', caseLid: 'Case lid', lever: 'Latches', hook: 'Latches' };

test('families never share a plate, even when there is room', () => {
  const items = [item(20, 20, 'hook'), item(50, 50, 'lid'), item(60, 30, 'organizer'), item(40, 40, 'bin'), item(50, 50, 'lever'), item(70, 40, 'caseLid'), item(70, 40, 'caseBase'), item(50, 50, 'lid')];
  const r = packPlates(items);
  check(items, r);
  assert.deepEqual(r.plates.map((q) => q.name), ['Tray', 'Bins', 'Lids', 'Case base', 'Case lid', 'Latches']);
  for (const pl of r.plates) for (const q of pl.items) assert.equal(FAMILY[q.part.kind], pl.name);
});

/** The bounding box of a plate's parts, each part's distance to its nearest neighbor, and the share of the box they fill. */
function measure(pl) {
  const lo = (a, s) => Math.min(...pl.items.map((q) => q[a] - q[s] / 2)), hi = (a, s) => Math.max(...pl.items.map((q) => q[a] + q[s] / 2));
  const x = [lo('x', 'w'), hi('x', 'w')], y = [lo('y', 'd'), hi('y', 'd')];
  const near = pl.items.map((a) => Math.min(...pl.items.filter((b) => b !== a).map((b) =>
    Math.max(Math.abs(a.x - b.x) - (a.w + b.w) / 2, Math.abs(a.y - b.y) - (a.d + b.d) / 2))));
  const w = x[1] - x[0], d = y[1] - y[0];
  return { x, y, w, d, near, fill: pl.items.reduce((s, q) => s + q.w * q.d, 0) / (w * d) };
}
function centered(pl, plate = 180) {
  const { x, y } = measure(pl);
  assert.ok(Math.abs(x[0] + x[1] - plate) < 1e-6 && Math.abs(y[0] + y[1] - plate) < 1e-6, `${pl.name} is off center: ${x} ${y}`);
}

test('20 equal lids make one tight, centered block', () => {
  const items = Array.from({ length: 20 }, (_, i) => item(30, 25, 'lid', 'lid', `l${i}`));
  const r = packPlates(items);
  check(items, r);
  assert.equal(r.plates.length, 1);
  centered(r.plates[0]);
  const m = measure(r.plates[0]);
  assert.ok(m.near.every((g) => Math.abs(g - 3) < 1e-6), `gaps ${m.near}`);
  assert.ok(m.fill > 0.8 && Math.max(m.w, m.d) / Math.min(m.w, m.d) < 1.25, `${m.w} x ${m.d}, filled ${m.fill}`);
});

test('a mixed set packs tight and roughly square', () => {
  const sizes = [[60, 40], [60, 40], [45, 35], [45, 35], [30, 30], [30, 30], [30, 30], [70, 25], [25, 25], [25, 25], [40, 20], [40, 20]];
  const items = sizes.map(([w, d], i) => item(w, d, 'bin', 'body', `m${i}`));
  const r = packPlates(items);
  check(items, r);
  assert.equal(r.plates.length, 1);
  centered(r.plates[0]);
  const m = measure(r.plates[0]);
  assert.ok(m.near.every((g) => g >= 3 - 1e-6 && g < 8), `gaps ${m.near}`);
  assert.ok(m.fill > 0.72 && Math.max(m.w, m.d) / Math.min(m.w, m.d) < 1.3, `${m.w} x ${m.d}, filled ${m.fill}`);
});

test('one to twelve full plates, and numbered names', () => {
  for (let n = 1; n <= 12; n++) {
    const items = Array.from({ length: n }, (_, i) => item(150, 150, 'bin', 'body', `b${i}`));
    const r = packPlates(items);
    check(items, r);
    assert.equal(r.plates.length, n);
    assert.equal(r.plates[n - 1].name, n > 1 ? `Bins ${n}` : 'Bins');
    assert.equal(r.plates[0].name, 'Bins');
    r.plates.forEach((pl) => centered(pl));
  }
});

test('every plate grows to fit a 215 mm or a 300 mm part, on a printer that holds it', () => {
  for (const [big, size, printer] of [[175, 180, 'A1M'], [215, 230, 'A1'], [300, 310, 'H2S']]) {
    const items = [item(big, 100, 'caseBase'), item(60, 60), item(150, 150, 'organizer')];
    const r = packPlates(items, { p: normalize({ printer: 'A1M' }) });
    assert.deepEqual([r.size, r.printer, r.tooBig.length], [size, printer, 0]);
    check(items, r, { plate: size });
  }
  const r = packPlates([item(330, 40), item(100, 100)], { p: normalize({}) });
  assert.equal(r.tooBig.length, 1);
  assert.equal(r.size, 180);
});

test('a chosen printer with a big enough bed is kept, else one without the reserved corner takes its place', () => {
  for (const [big, printer] of [[100, 'X1C'], [215, 'X1C'], [225, 'X1C'], [227, 'A1'], [245, 'A1']]) {
    const items = [item(big, 60, 'caseBase'), ...Array.from({ length: 9 }, (_, i) => item(50, 50, 'bin', 'body', `b${i}`))];
    const r = packPlates(items, { p: normalize({ printer: 'X1C' }) });
    assert.equal(r.printer, printer, `${big}`);
    assert.equal(r.tooBig.length, 0);
    check(items, r, { plate: r.size });
  }
});

test('the working square is on every bed and off its reserved areas, with the prime tower beside it when there is room', () => {
  // [x0, y0, x1, y1] that nothing may stand on, from the printers' profiles (strips a few mm wide are left to the 4 mm margin)
  const reserved = {
    P1S: [[0, 0, 18, 28]], X1C: [[0, 0, 18, 28]], H2S: [[0, 302, 340, 320]],
    centauri: [[246, 0, 256, 20]], q1pro: [[25, 240, 245, 245]], plus4: [[0, 302, 35, 305], [293, 0, 305, 20]],
  };
  for (const printer of Object.keys(PRINTERS)) {
    const q = bedOf(normalize({ printer })), { bed, depth = bed, square } = q;
    for (let size = 180; size <= (square ?? Math.min(bed, depth)); size++) {
      const o = squareOn(printer, size, q);
      assert.ok(o.x >= 0 && o.y >= 0 && o.x + size <= bed && o.y + size <= depth, `${printer} ${size}`);
      // (a square deeper than the H2S's strip allows has to reach into it)
      for (const [x0, y0, x1, y1] of printer === 'H2S' && size > 302 ? [] : reserved[printer] ?? []) assert.ok(o.x >= x1 || o.x + size <= x0 || o.y >= y1 || o.y + size <= y0, `${printer} ${size} on a reserved area`);
      if (o.tower) assert.ok(o.tower[0] >= o.x + size - 2 && o.tower[0] + 35 <= bed, `${printer} ${size} tower`);
    }
  }
});

test('a bed too small switches only to another of the same maker', () => {
  const to = (printer, biggest) => { const r = plateFor(normalize({ printer }), biggest); return [r.printer, r.fits, r.size]; };
  assert.deepEqual(to('ender3v3se', 215), ['ender3v3se', true, 220]);
  assert.deepEqual(to('ender3v3se', 250), ['k1max', true, 260]);
  assert.deepEqual(to('mini', 200), ['mk4s', true, 210]);
  assert.deepEqual(to('mini', 240), ['xl', true, 250]);
  assert.deepEqual(to('sv06', 300), ['sv08', true, 310]);
  // nothing of the maker's holds it: the choice stays, and the part is too big
  assert.deepEqual(to('ad5m', 250), ['ad5m', false, 220]);
  assert.deepEqual(to('sv08', 360), ['sv08', false, 350]);
  assert.deepEqual(to('A1M', 330), ['H2S', false, 320]);
  for (const printer of Object.keys(PRINTERS)) for (const biggest of [100, 200, 260, 330, 440]) {
    const [other] = to(printer, biggest);
    assert.equal(PRINTERS[other].maker, PRINTERS[printer].maker, `${printer} ${biggest}`);
  }
});

test('a custom bed is never switched, and no plate is bigger than it', () => {
  const p = normalize({ printer: 'custom', bed: { w: 150, d: 130 } });
  assert.deepEqual(plateFor(p, 100), { size: 130, printer: 'custom', grew: false, switched: false, fits: true });
  assert.equal(plateFor(p, 200).fits, false);
  const items = [item(100, 100), item(140, 40)], r = packPlates(items, { p });
  assert.deepEqual([r.size, r.printer, r.tooBig.length], [130, 'custom', 1]);
  assert.equal(plateFor(normalize({ printer: 'custom', bed: { w: 500, d: 400 } }), 390).fits, true);
});

test('old and odd saved settings still open', () => {
  const old = normalize({ v: 1, printer: 'X1C' });
  assert.deepEqual([old.printer, old.bed], ['X1C', { w: 220, d: 220 }]);
  for (const printer of ['H2D', 'toString', 'constructor', '__proto__', 5]) assert.equal(normalize({ printer }).printer, 'A1M');
  assert.deepEqual(normalize({ bed: { w: 5, d: 'x' } }).bed, { w: 100, d: 220 });
});

test('footprint is measured in the printing pose', async () => {
  const k = await makeKernel();
  // Lying on its back: X stays, the height 30 becomes the depth.
  const toBed = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];
  const f = footprint({ toBed, bodies: [{ solid: k.box(0, 0, 0, 10, 20, 30) }] });
  assert.ok(Math.abs(f.w - 10) < 1e-6 && Math.abs(f.d - 30) < 1e-6);
});
