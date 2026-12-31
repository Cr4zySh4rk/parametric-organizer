import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';
import { FONTS } from '../src/core/params.js';

const { k, text, build } = await setup();
const unit = (id, label) => ({ id, label });
const split = (dir, ...parts) => ({ split: dir, parts: parts.map(([size, node]) => ({ size, node })) });
const H = 23;
const size = { l: 180, w: 90, h: H, corner: 10 };
// between them these put hinges at the back, front, left and right
const layoutsFor = (name) => [
  split('x', [60, split('y', [1, unit('a', name)], [1, unit('b', name)])], [50, unit('c', name)], [60, unit('d', name)]),
  split('x', [60, unit('e', name)], [120, unit('f', name)]),
];
const lids = (opts, name) => Object.assign({}, ...layoutsFor(name).map((layout) => {
  const r = build({ size, layout, ...opts });
  return Object.fromEntries(r.parts.filter((q) => q.kind === 'lid').map((q) => [q.id.slice(4), { ...q, notes: r.parts.notes }]));
}));
const plain = lids({}, '');
const mirrorDiff = (a, b) => a.subtract(b).area() + b.subtract(a).area();

test('the test layout has all four hinge sides', () => {
  assert.equal(new Set(Object.values(plain).map((l) => l.joint.axis.slice(0, 2).map(Math.round).join())).size, 4);
});

for (const style of ['engraved', 'embossed', 'embedded']) {
  for (const color of [true, false]) {
    test(`${style}, color ${color ? 'on' : 'off'}`, () => {
      const depth = 0.6, made = lids({ text: { style, color, depth } }, 'F4');
      assert.equal(Object.keys(made).length, 6);
      for (const [id, lid] of Object.entries(made)) {
        const [body, label] = lid.bodies, blank = plain[id].bodies[0].solid;
        const second = color ? label.solid : null;
        assert.equal(lid.bodies.length, color ? 2 : 1, id);
        const together = second ? body.solid.add(second) : body.solid;
        assert.ok(together.boundingBox().max[2] <= H + 1e-4, 'nothing above the face');
        if (second) assert.ok(body.solid.intersect(second).volume() < 1e-3, 'the two colors do not overlap');
        assert.equal(body.solid.decompose().length, 1);
        assert.ok(together.subtract(blank).volume() < 1e-3, 'nothing is added to the lid');

        // the letters as planned, read from above: taken from a cut just under the face
        const flush = style === 'embedded' && color;
        const cut = style === 'embossed' && color ? second.slice(H - depth / 2)
          : flush ? second.slice(H - depth / 2)
            : style === 'embossed' ? body.solid.slice(H - depth / 2) : blank.slice(H - depth / 2).subtract(body.solid.slice(H - depth / 2));
        let letters = cut;
        if (style === 'embossed' && !color) { // the letters are what stands inside the sunk panel
          const sunk = blank.slice(H - depth / 2).subtract(cut), b = sunk.bounds();
          letters = cut.intersect(k.rect(b.max[0] - b.min[0] - 1, b.max[1] - b.min[1] - 1, (b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2));
        }
        const b = letters.bounds(), cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2;
        const size = [b.max[0] - b.min[0], b.max[1] - b.min[1]];
        const fit = text.plan('F4', { w: size[0] + 0.01, d: size[1] + 0.01, size: null, bold: true }).shape;
        const straight = fit.translate([cx, cy]), flipped = fit.mirror([1, 0]).translate([cx, cy]);
        assert.ok(mirrorDiff(letters, straight) < 0.06 * letters.area(), `${id}: letters differ by ${mirrorDiff(letters, straight)} of ${letters.area()}`);
        assert.ok(mirrorDiff(letters, flipped) > 0.5 * letters.area(), `${id}: mirrored`);

        const removed = blank.volume() - together.volume(), area = letters.area();
        const near = (v, want, what) => assert.ok(Math.abs(v - want) < 0.03 * want + 0.05, `${id} ${what}: ${v} vs ${want}`);
        if (style === 'embedded' && color) { near(removed + 1, 1, 'removed'); near(second.volume(), area * depth, 'inlay'); }
        else if (style === 'embossed') {
          const panel = (size[0] + 2.4) * (size[1] + 2.4) - (4 - Math.PI) * 1.2 ** 2;
          near(removed, (panel - area) * depth, 'removed');
          if (color) near(second.volume(), area * depth, 'inlay');
        } else {
          near(removed, area * depth, 'removed');
          if (color) { near(second.volume(), area * 0.4, 'inlay'); near(second.boundingBox().max[2], H - depth, 'inlay top'); }
        }
      }
      const told = Object.values(made).filter((l) => l.notes.some((n) => /second color/.test(n))).length;
      assert.equal(told, style === 'embedded' && !color ? 6 : 0);
    });
  }
}

test('every family plans in both weights', () => {
  for (const font of FONTS) {
    for (const bold of [true, false]) {
      const p = text.plan('M3 x10 washers', { w: 40, d: 20, font, bold });
      assert.ok(p.shape && p.mm > 2.4, `${font} ${bold}`);
      const b = p.shape.bounds();
      assert.ok(b.max[0] - b.min[0] <= 40.01 && b.max[1] - b.min[1] <= 20.01);
    }
  }
});

test('plans break lines, keep to a set size and warn', () => {
  const two = text.plan('washers large', { w: 20, d: 20 }), one = text.plan('F', { w: 40, d: 20, size: 5 });
  const b = two.shape.bounds();
  assert.ok(b.max[1] - b.min[1] > 1.5 * two.mm, 'two lines');
  assert.equal(one.mm, 5);
  assert.match(text.plan('a very long label indeed', { w: 10, d: 5 }).warn, /Too small/);
  assert.match(text.plan('F4', { w: 8, d: 8, size: 12 }).warn, /does not fit/);
  assert.match(text.plan('字', { w: 20, d: 10 }).warn, /choose another font/);
  assert.equal(text.plan('  ', { w: 20, d: 10 }).shape, null);
});

test('a thin face gets shallower text or none, never a hole', () => {
  const plan = text.plan('F4', { w: 15, d: 10 }), face = (t) => text.apply(k, k.box(-10, -10, 0, 10, 10, t), plan, { top: t, style: 'engraved', depth: 0.8, color: true });
  const r = face(1.5);
  assert.match(r.warn, /0\.5 mm deep/);
  assert.ok(r.inlay.boundingBox().min[2] >= 0.6 - 1e-6 && r.solid.add(r.inlay).boundingBox().max[2] <= 1.5);
  const none = face(0.9);
  assert.match(none.warn, /too thin/);
  assert.equal(none.inlay, null);
});
