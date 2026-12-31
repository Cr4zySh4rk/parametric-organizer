// makerworld/parametric-organizer.scad against the web app's geometry. Skipped when OpenSCAD isn't installed.
// OPENSCAD="command arg..." picks another build, such as a newer one with the Manifold backend.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir, availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { setup } from './helpers.js';
import { buildCase } from '../src/core/case.js';
import { evenGrid, joinBins } from '../src/core/layout.js';

const SCAD = fileURLToPath(new URL('../makerworld/parametric-organizer.scad', import.meta.url));
const [CMD, ...PRE] = (process.env.OPENSCAD || 'openscad').split(' ');
let installed = true;
try { execFileSync(CMD, [...PRE, '--version'], { stdio: 'ignore' }); } catch (e) { installed = e.code !== 'ENOENT'; }
const skip = !installed && 'OpenSCAD is not installed';

const { k, text, build } = await setup();
const dir = mkdtempSync(join(tmpdir(), 'scad-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
const run = promisify(execFile);
let files = 0;

/** At most as many OpenSCAD runs at once as there are processors. */
let free = Math.max(1, availableParallelism() - 1);
const queue = [];
async function limited(job) {
  if (free) free--; else await new Promise((go) => queue.push(go));
  try { return await job(); } finally { if (queue.length) queue.shift()(); else free++; }
}

const literal = (v) => (typeof v === 'string' ? `"${v.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"` : String(v));

/** Renders one thing: { log, data } with the STL's bytes. */
async function openscad(vars, show, n = 1) {
  const out = join(dir, `${++files}.stl`);
  const defs = Object.entries({ ...vars, show, show_n: n }).flatMap(([key, v]) => ['-D', `${key}=${literal(v)}`]);
  const { stdout, stderr } = await limited(() => run(CMD, [...PRE, '-o', out, ...defs, SCAD], { maxBuffer: 1 << 26 }));
  const log = stdout + stderr;
  assert.doesNotMatch(log, /^ERROR/m, `${show} ${n}: ${log}`);
  return { log, data: readFileSync(out) };
}

/** The triangles of a binary or text STL, vertices shared. */
function mesh(data) {
  const pos = [], tri = [], seen = new Map();
  const vertex = (q) => { const key = q.map((x) => Math.round(x * 1e4)).join(); if (!seen.has(key)) { seen.set(key, pos.length / 3); pos.push(...q); } return seen.get(key); };
  if (data.subarray(0, 5).toString() === 'solid') for (const m of data.toString().matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) tri.push(vertex([+m[1], +m[2], +m[3]]));
  else for (let i = 0; i < data.readUInt32LE(80); i++) for (let j = 0; j < 3; j++) tri.push(vertex([0, 4, 8].map((o) => data.readFloatLE(96 + i * 50 + j * 12 + o))));
  return { pos, tri };
}

/** A part from the STL, checked to be closed: every edge is run as often one way as the other. */
function solidOf(data, name) {
  const { pos, tri } = mesh(data), edges = new Map(), faces = [];
  for (let i = 0; i < tri.length; i += 3) {
    const [a, b, c] = tri.slice(i, i + 3);
    if (a === b || b === c || c === a) continue; // a sliver that rounding closed up
    faces.push(a, b, c);
    for (const [u, v] of [[a, b], [b, c], [c, a]]) { const key = u < v ? `${u} ${v}` : `${v} ${u}`; edges.set(key, (edges.get(key) ?? 0) + (u < v ? 1 : -1)); }
  }
  assert.ok([...edges.values()].every((n) => n === 0), `${name} is not watertight`);
  return new k.Manifold(new k.M.Mesh({ numProp: 3, vertProperties: new Float32Array(pos), triVerts: new Uint32Array(faces) }));
}

/** Pieces of any real size: cuts that touch can leave specks of no volume. */
const pieces = (solid) => solid.decompose().filter((s) => Math.abs(s.volume()) > 0.01).length;
const diff = (a, b) => (a.subtract(b).volume() + b.subtract(a).volume()) / b.volume();

const bin = (size, node) => ({ size, node });
const split = (dir2, list) => ({ split: dir2, parts: list });
const leaf = () => ({ label: '' });
const rows = (...list) => split('y', list.map(([depth, ...widths]) => bin(depth, split('x', widths.map((w) => bin(w, leaf()))))));

/** 5 x 4 with a 2 x 2 bin in the middle, joined as dragging does in the web app. */
const joined = joinBins(evenGrid(5, 4), { x0: -15, y0: -12, x1: 8, y1: 12 }, 100 - 3.2, 70 - 3.2, 1.6);
const MAP = 'a b c d e | f G G h i | j G G k l | m n o p q';

/** The same settings for the web app and for OpenSCAD. */
const SETTINGS = {
  'default 100 x 70 x 23, 5 x 4': { web: {}, scad: {} },
  'uneven rows': { web: { size: { l: 130, w: 90, h: 30 }, layout: rows([1, 1, 1, 1, 1, 1], [1.5, 2, 1, 1]) }, scad: { length: 130, width: 90, height: 30, bins: '1,1,1,1,1 | 1.5: 2,1,1' } },
  '2 x 2 bin in 5 x 4, as a letter map': { web: { layout: joined }, scad: { bins: MAP } },
  'square corners': { web: { size: { corner: 0 }, layout: rows([1, 1, 1, 1], [1, 1, 1, 1]) }, scad: { corner_radius: 0, bins: '1,1,1|1,1,1' } },
  'corner 14': { web: { size: { corner: 14 }, layout: rows([1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1]) }, scad: { corner_radius: 14, bins: '1,1,1|1,1,1|1,1,1' } },
  'gridfinity 3 x 2 with a 2-wide bin': {
    web: { mode: 'gridfinity', grid: { cols: 3, rows: 2, units: 4, bins: [{ c: 0, r: 0, cw: 2, rh: 1 }] } },
    scad: { type: 'gridfinity', gridfinity_bins: '2' },
  },
  'gridfinity 1 x 1, 2 units, the lowest case': {
    web: { mode: 'gridfinity', grid: { cols: 1, rows: 1, units: 2 } }, scad: { type: 'gridfinity', gridfinity_columns: 1, gridfinity_rows: 1, gridfinity_units: 2 },
  },
  'tall, with the full-size latch': {
    web: { size: { l: 130, w: 70, h: 60 }, layout: rows([1, 1, 1, 1]) }, scad: { length: 130, height: 60, bins: '1,1,1' },
  },
  'no case, sharp 250 x 60': {
    web: { size: { l: 250, w: 60, h: 40, corner: 1 }, layout: rows([1, 1, 1, 1]), case: { on: false } },
    scad: { length: 250, width: 60, height: 40, corner_radius: 1, bins: '1,1,1', case_on: false },
  },
};

const SHOW = { organizer: 'tray', bin: 'bin', lid: 'lid', caseBase: 'base', caseLid: 'caselid', lever: 'lever', hook: 'hook' };

for (const [name, { web, scad }] of Object.entries(SETTINGS)) {
  test(`same parts as the web app: ${name}`, { skip, concurrency: false }, async (t) => {
    const { p, content, parts } = build(web);
    if (p.case.on) parts.push(...buildCase(k, p, content, text));
    const count = {}, jobs = parts.map((part) => ({ part, show: SHOW[part.kind], n: (count[part.kind] = (count[part.kind] ?? 0) + 1) }));
    const made = await Promise.all(jobs.map(async (j) => ({ ...j, solid: solidOf((await openscad(scad, j.show, j.n)).data, `${name} ${j.part.id}`) })));
    // lids are numbered in a different order for joined bins, so pair them by where they are
    const middle = (s) => { const b = s.boundingBox(); return [0, 1].map((i) => (b.min[i] + b.max[i]) / 2); };
    const far = (a, b) => Math.hypot(middle(a)[0] - middle(b)[0], middle(a)[1] - middle(b)[1]);
    const lidSolids = made.filter((m) => m.show === 'lid').map((m) => m.solid);
    for (const m of made.filter((m) => m.show === 'lid')) m.solid = lidSolids.reduce((a, b) => (far(b, m.part.bodies[0].solid) < far(a, m.part.bodies[0].solid) ? b : a));
    const worst = {};
    for (const { part, show, solid } of made) {
      const ref = part.bodies[0].solid, off = Math.abs(solid.volume() / ref.volume() - 1), d = diff(solid, ref);
      const w = (worst[show] ??= [0, 0]);
      w[0] = Math.max(w[0], off); w[1] = Math.max(w[1], d);
      assert.equal(pieces(solid), 1, `${part.id} pieces`);
      assert.ok(off < 0.01 && d < 0.01, `${part.id}: volume ${(100 * off).toFixed(3)} %, difference ${(100 * d).toFixed(3)} %`);
    }
    for (const [kind, [off, d]] of Object.entries(worst)) t.diagnostic(`${kind}: volume off ${(100 * off).toFixed(3)} %, difference ${(100 * d).toFixed(3)} %`);
    assert.equal(new Set(made.map((m) => m.solid)).size, made.length, 'two parts were paired with one');
    const house = made.filter((m) => m.show === 'tray' || m.show === 'bin');
    for (const [i, lid] of made.filter((m) => m.show === 'lid').entries()) {
      const hit = lid.solid.intersect((house.length > 1 ? house[i] : house[0]).solid).volume();
      assert.ok(hit < 0.18, `lid ${i + 1} overlaps its bin by ${hit.toFixed(3)} mm3`);
    }
  });
}

/** Everything on every plate, as { plate: [[kind, index, x, y, w, d, turned]] }. */
async function plates(vars) {
  const { log } = await openscad(vars, 'info');
  return JSON.parse(log.match(/ECHO: plates = (.*)/)[1]);
}

test('plates keep the families apart, inside 180 mm, 3 mm apart', { skip }, async () => {
  const family = (kind) => (kind === 'hook' ? 'lever' : kind);
  for (const vars of [{}, { type: 'gridfinity', gridfinity_columns: 6, gridfinity_rows: 6 }, { length: 290, width: 200, bins: '1,1,1|1,1,1' }]) {
    const all = await plates(vars);
    const order = all.map((items) => family(items[0][0]));
    assert.deepEqual(order, [...order].sort((a, b) => ['tray', 'bin', 'lid', 'base', 'caselid', 'lever'].indexOf(a) - ['tray', 'bin', 'lid', 'base', 'caselid', 'lever'].indexOf(b)));
    for (const items of all) {
      assert.equal(new Set(items.map((q) => family(q[0]))).size, 1);
      const big = Math.max(180, ...items.flatMap((q) => [q[4], q[5]]));
      for (const [i, a] of items.entries()) {
        assert.ok(Math.abs(a[2]) + a[4] / 2 <= big / 2 + 1e-3 && Math.abs(a[3]) + a[5] / 2 <= big / 2 + 1e-3, `${a} is off the plate`);
        for (const b of items.slice(i + 1)) assert.ok(Math.max(Math.abs(a[2] - b[2]) - (a[4] + b[4]) / 2, Math.abs(a[3] - b[3]) - (a[5] + b[5]) / 2) > 2.99, `${a} crowds ${b}`);
      }
    }
  }
});

test('every plate renders flat on the bed, the parts where the layout says', { skip }, async () => {
  const vars = { bins: '1,1,1|2,1', labels: 'M3,M4,M5|Washers,R4', case_title: 'Fasteners' };
  const all = await plates(vars);
  for (const [i, items] of all.entries()) {
    const { pos } = mesh((await openscad(vars, 'plate', i + 1)).data);
    const axis = (a) => pos.filter((_, j) => j % 3 === a);
    for (const [a, c, s] of [[0, 2, 4], [1, 3, 5]]) {
      assert.ok(Math.abs(Math.min(...axis(a)) - Math.min(...items.map((q) => q[c] - q[s] / 2))) < 0.05, `plate ${i + 1} low ${a}`);
      assert.ok(Math.abs(Math.max(...axis(a)) - Math.max(...items.map((q) => q[c] + q[s] / 2))) < 0.05, `plate ${i + 1} high ${a}`);
    }
    assert.ok(Math.abs(Math.min(...axis(2))) < 1e-3, `plate ${i + 1} stands at ${Math.min(...axis(2))}`);
  }
});

test('typing mistakes still give an organizer and say what was wrong', { skip }, async () => {
  for (const [vars, note] of [
    [{ bins: '1,x,1 | 2' }, /"x" is not a number/],
    [{ bins: '' }, /5 x 4 bins/],
    [{ bins: '90mm,90mm' }, /scaled to fit/],
    [{ type: 'gridfinity', gridfinity_bins: '9' }, /do not fit/],
    [{ labels: 'a,b,c,d,e,f' }, /no bin/],
    [{ bins: 'A A B | A C C' }, /A squares don't make one filled rectangle/],
    [{ bins: 'AAB|AAC', labels: 'A = Nuts, Z = M3' }, /no bin/],
  ]) {
    const { log, data } = await openscad(vars, vars.type ? 'bin' : 'tray');
    assert.match(log, note);
    assert.ok(mesh(data).tri.length > 100);
  }
});

test('labels stay inside their lids, in all three styles', { skip }, async () => {
  for (const label_style of ['engraved', 'embossed', 'embedded']) {
    const vars = { bins: '1,1', labels: 'WWWWWWWW,gq;M3 x10', label_style };
    for (const n of [1, 2]) {
      const lid = solidOf((await openscad(vars, 'lid', n)).data, 'lid'), ink = solidOf((await openscad(vars, 'text', n)).data, 'text');
      const blank = solidOf((await openscad({ bins: '1,1' }, 'lid', n)).data, 'blank');
      assert.ok(ink.volume() > 1, `${label_style} ${n} has no letters`);
      assert.ok(ink.subtract(blank).volume() < 0.01, `${label_style} ${n}: letters leave the lid`);
      assert.ok(ink.intersect(lid).volume() < 0.01, `${label_style} ${n}: the two colors overlap`);
      assert.equal(pieces(lid), 1, `${label_style} ${n}: the lid is in pieces`);
    }
  }
});
