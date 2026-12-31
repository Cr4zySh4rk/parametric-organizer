import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { write3mf, writePlates, plateOrigin, PRESETS } from '../src/core/threemf.js';
import { packPlates, footprint, squareOn, originOf } from '../src/core/plates.js';
import { normalize, resolve, PRINTERS, bedOf } from '../src/core/params.js';
import { buildOrganizer } from '../src/core/organizer.js';
import { buildCase } from '../src/core/case.js';
import { makeText } from '../src/core/text.js';
import { fonts } from './helpers.js';
import { makeKernel } from '../src/core/kernel.js';

const k = await makeKernel();
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const part = (name, kind, bodies, toBed = IDENTITY, print = { walls: 3, infill: 20 }) => ({ id: name, name, kind, toBed, print, joint: null, bodies });
const body = (name, slot, solid) => ({ name, slot, solid });

/** A lid printed face down: modelled with its face up, with a flush text inlay in the face. */
function lid(name, w = 40, d = 30) {
  const inlay = k.box(5, 5, 9.4, 15, 9, 10), plate = k.box(0, 0, 8, w, d, 10).subtract(inlay);
  // Half a turn about X, then up onto the bed.
  const toBed = [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1, 0, 0, 0, 10, 1];
  return part(name, 'lid', [body(name, 'lid', plate), body(`${name} text`, 'text', inlay)], toBed, { walls: 3, infill: 100 });
}
const block = (name, kind, slot, w, d, h = 10) => part(name, kind, [body(name, slot, k.box(100, -50, 7, 100 + w, -50 + d, 7 + h))], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -7, 1]);

/** Reads XML into { tag, attrs, kids, text }, failing on anything not well formed. */
function xml(source) {
  const unescape = (s) => s.replace(/&(\w+);/g, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[e] ?? assert.fail(`entity ${m}`));
  const root = { kids: [] }, stack = [root], token = /<\?[^>]*\?>|<\/([\w:.\[\]-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>|([^<]+)/y;
  let m;
  while (token.lastIndex < source.length) {
    const at = token.lastIndex;
    assert.ok((m = token.exec(source)), `bad XML at ${source.slice(at, at + 80)}`);
    const [, close, tag, attrs, single, text] = m, top = stack.at(-1);
    if (close) assert.equal(stack.pop().tag, close);
    else if (tag) {
      const node = { tag, attrs: {}, kids: [], text: '' };
      for (const [, key, value] of attrs.matchAll(/([\w:.-]+)="([^"]*)"/g)) node.attrs[key] = unescape(value);
      top.kids.push(node);
      if (!single) stack.push(node);
    } else if (text) top.text += text;
  }
  assert.equal(stack.length, 1);
  return root.kids[0];
}
const all = (node, tag) => node.kids.filter((c) => c.tag === tag);
const one = (node, tag) => all(node, tag)[0];
const metadata = (node) => Object.fromEntries(all(node, 'metadata').map((m) => [m.attrs.key, m.attrs.value]));

function read(bytes) {
  const files = Object.fromEntries(Object.entries(unzipSync(bytes)).map(([n, b]) => [n, strFromU8(b)]));
  const model = xml(files['3D/3dmodel.model']), settings = xml(files['Metadata/model_settings.config']);
  const objects = new Map(all(one(model, 'resources'), 'object').map((o) => [o.attrs.id, o]));
  return {
    files, model, objects, config: JSON.parse(files['Metadata/project_settings.config']),
    items: all(one(model, 'build'), 'item'),
    meta: new Map(all(settings, 'object').map((o) => [o.attrs.id, o])),
    plates: all(settings, 'plate'),
  };
}

/** Every edge must be shared by two triangles running opposite ways, and the volume must be positive. */
function mesh(object) {
  const m = one(object, 'mesh');
  const v = all(one(m, 'vertices'), 'vertex').map((q) => [+q.attrs.x, +q.attrs.y, +q.attrs.z]);
  const t = all(one(m, 'triangles'), 'triangle').map((q) => [+q.attrs.v1, +q.attrs.v2, +q.attrs.v3]);
  const edges = new Set();
  let volume = 0;
  for (const f of t) {
    assert.ok(f.every((i) => Number.isInteger(i) && i >= 0 && i < v.length), 'index out of range');
    assert.equal(new Set(f).size, 3, 'degenerate triangle');
    f.forEach((a, i) => { const e = `${a} ${f[(i + 1) % 3]}`; assert.ok(!edges.has(e), 'edge used twice'); edges.add(e); });
    const [a, b, c] = f.map((i) => v[i]);
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  for (const e of edges) assert.ok(edges.has(e.split(' ').reverse().join(' ')), 'open edge');
  assert.ok(v.every((q) => q.every(Number.isFinite)));
  assert.ok(volume > 0, 'inside out');
  return { v, volume };
}

/** Packs, writes, and checks everything that must hold for any job. */
function build(parts, settings = {}) {
  const p = normalize(settings);
  const packed = packPlates(parts.map(footprint), { p });
  assert.equal(packed.tooBig.length, 0);
  const r = read(write3mf({ plates: packed.plates, p }));
  const { printer, size } = packed, { bed, depth = bed } = PRINTERS[printer], square = squareOn(printer, size), [bx, by] = originOf(printer);
  const n = packed.plates.length, filaments = r.config.filament_colour.length;

  assert.equal(r.items.length, parts.length);
  assert.equal(r.meta.size, parts.length);
  assert.equal(r.plates.length, n);
  assert.equal(new Set(r.objects.keys()).size, r.objects.size);

  const placed = new Map();
  for (const item of r.items) {
    const object = r.objects.get(item.attrs.objectid), t = item.attrs.transform.split(' ').map(Number);
    assert.deepEqual(t.slice(0, 9), [1, 0, 0, 0, 1, 0, 0, 0, 1]);
    const info = r.meta.get(item.attrs.objectid);
    const ids = all(one(object, 'components'), 'component').map((c) => c.attrs.objectid);
    assert.deepEqual(all(info, 'part').map((q) => q.attrs.id), ids);
    for (const q of all(info, 'part')) assert.ok(+metadata(q).extruder >= 1 && +metadata(q).extruder <= filaments);
    const meshes = ids.map((id) => mesh(r.objects.get(id)));
    const pts = meshes.flatMap((m) => m.v);
    const lo = [0, 1, 2].map((a) => t[9 + a] + Math.min(...pts.map((q) => q[a])));
    const hi = [0, 1, 2].map((a) => t[9 + a] + Math.max(...pts.map((q) => q[a])));
    assert.ok(Math.abs(lo[2]) < 1e-4, `${object.attrs.name} is not on the bed`);
    placed.set(item.attrs.objectid, { name: object.attrs.name, lo, hi, meshes, info });
  }

  const seen = new Set();
  r.plates.forEach((plate, i) => {
    assert.equal(metadata(plate).plater_id, String(i + 1));
    assert.equal(metadata(plate).plater_name, packed.plates[i].name);
    const [ox, oy] = plateOrigin(i, n, printer);
    const boxes = all(plate, 'model_instance').map((q) => {
      const id = metadata(q).object_id;
      assert.ok(!seen.has(id), 'on two plates');
      seen.add(id);
      const b = placed.get(id), x0 = b.lo[0] - ox - bx, x1 = b.hi[0] - ox - bx, y0 = b.lo[1] - oy - by, y1 = b.hi[1] - oy - by;
      assert.ok(x0 >= square.x - 1e-4 && x1 <= square.x + size + 1e-4 && y0 >= square.y - 1e-4 && y1 <= square.y + size + 1e-4, `${b.name} leaves the ${size} mm area`);
      assert.ok(x0 >= 0 && y0 >= 0 && x1 <= bed && y1 <= depth, `${b.name} leaves the bed`);
      if (printer === 'P1S' || printer === 'X1C') assert.ok(x0 >= 18 - 1e-4 || y0 >= 28 - 1e-4, `${b.name} on the excluded corner`);
      return b;
    });
    boxes.forEach((a, j) => {
      for (const b of boxes.slice(j + 1)) {
        assert.ok(a.hi[0] < b.lo[0] || b.hi[0] < a.lo[0] || a.hi[1] < b.lo[1] || b.hi[1] < a.lo[1], `${a.name} overlaps ${b.name}`);
      }
    });
  });
  assert.equal(seen.size, parts.length);
  return { ...r, placed, packed, p, bytes: write3mf({ plates: packed.plates, p }) };
}

const sample = () => [
  block('Organizer tray', 'organizer', 'body', 100, 70, 23), lid('Lid: M3 x10'), lid('Lid: & <b> "q" \'s\' Ø 螺丝 Винт'),
  block('Case base', 'caseBase', 'case', 120, 95), block('Lever', 'lever', 'latch', 30, 12), block('Hook', 'hook', 'latch', 25, 12),
];

test('files, names, filaments and per-object settings', () => {
  const r = build(sample());
  for (const f of ['[Content_Types].xml', '_rels/.rels', '3D/3dmodel.model', 'Metadata/model_settings.config', 'Metadata/project_settings.config']) assert.ok(r.files[f], f);
  xml(r.files['[Content_Types].xml']);
  xml(r.files['_rels/.rels']);
  assert.match(r.files['3D/3dmodel.model'], /<metadata name="Application">BambuStudio-\d\d\.\d\d\.\d\d\.\d\d</);
  const names = [...r.placed.values()].map((q) => q.name);
  for (const q of sample()) assert.ok(names.includes(q.name), q.name);
  // body, lid, text, case, latch
  assert.deepEqual(r.config.filament_colour, ['#DCD8CF', '#2F6DB5', '#FFFFFF', '#2F62C9', '#D8322A']);
  for (const q of r.placed.values()) {
    const m = metadata(q.info), isLid = q.name.startsWith('Lid');
    assert.equal(m.name, q.name);
    assert.deepEqual([m.wall_loops, m.sparse_infill_density, m.sparse_infill_pattern], isLid ? ['3', '100%', 'zig-zag'] : ['3', '20%', undefined]);
    const extruders = all(q.info, 'part').map((o) => +metadata(o).extruder);
    assert.deepEqual(extruders, isLid ? [2, 3] : [{ 'Organizer tray': 1, 'Case base': 4, Lever: 5, Hook: 5 }[q.name]]);
  }
});

test('the text inlay stays in its lid', () => {
  for (const q of build([lid('a')]).placed.values()) {
    const [plate, text] = q.meshes.map((m) => [0, 1, 2].map((a) => [Math.min(...m.v.map((v) => v[a])), Math.max(...m.v.map((v) => v[a]))]));
    // Face down: the inlay is the bottom 0.6 mm, 5 mm in from the left and, turned over, from the back.
    assert.ok(Math.abs(plate[0][0] + 20) < 1e-4 && Math.abs(text[0][0] + 15) < 1e-4);
    assert.ok(Math.abs(text[1][0] - 6) < 1e-4 && Math.abs(text[1][1] - 10) < 1e-4);
    assert.ok(Math.abs(text[2][0]) < 1e-4 && Math.abs(text[2][1] - 0.6) < 1e-4);
    assert.ok(Math.abs(q.meshes[0].volume + q.meshes[1].volume - 40 * 30 * 2) < 1e-2);
  }
});

test('equal colors merge, and text without color takes its lid color', () => {
  const same = build(sample(), { colors: { body: '#111111', lid: '#222222', text: '#111111', case: '#222222', latch: '#333333' } });
  assert.deepEqual(same.config.filament_colour, ['#111111', '#222222', '#333333']);
  const plain = build([lid('a')], { text: { color: false } });
  assert.deepEqual(plain.config.filament_colour, ['#2F6DB5']);
  assert.equal(plain.config.enable_prime_tower, undefined);
});

test('the config names system presets and keeps every per-filament list the same length', () => {
  const expected = {
    A1M: '0.20mm Standard @BBL A1M', A1: '0.20mm Standard @BBL A1', P1S: '0.20mm Standard @BBL X1C', P2S: '0.20mm Standard @BBL P2S',
    X1C: '0.20mm Standard @BBL X1C', H2S: '0.20mm Standard @BBL H2S',
  };
  for (const printer of Object.keys(expected)) {
    for (const parts of [sample(), [block('one', 'bin', 'body', 40, 40)]]) {
      const c = build(parts, { printer }).config, n = c.filament_colour.length;
      assert.equal(c.printer_settings_id, `${PRINTERS[printer].name} 0.4 nozzle`);
      assert.equal(c.print_settings_id, expected[printer]);
      for (const key of ['filament_settings_id', 'filament_type', 'filament_diameter', 'filament_self_index', 'filament_extruder_variant']) assert.equal(c[key].length, n, key);
      assert.equal(c.different_settings_to_system.length, n + 2);
      assert.equal(c.flush_volumes_matrix.length, n * n);
      assert.equal(c.flush_multiplier.length, 1);
      assert.equal(c.flush_volumes_vector.length, 2 * n);
      // Nothing that could replace the printer's own G-code or bed.
      assert.ok(!Object.keys(c).some((key) => /gcode|printable|nozzle_diameter|bed_exclude/.test(key)));
      // The prime tower is off only where a color change has no room for it.
      const off = printer === 'A1M' && n > 1;
      assert.equal(c.enable_prime_tower, off ? '0' : undefined);
      assert.equal(c.different_settings_to_system[0], off ? 'enable_prime_tower' : '');
      assert.equal(!!c.wipe_tower_x, printer !== 'A1M');
    }
  }
});

test('1 to 12 plates on 180 and 256 mm beds', () => {
  for (const printer of ['A1M', 'A1', 'X1C']) {
    for (let n = 1; n <= 12; n++) {
      const r = build(Array.from({ length: n }, (_, i) => block(`bin ${i}`, 'bin', 'body', 150, 150)), { printer });
      assert.equal(r.plates.length, n);
    }
  }
});

test('plates sit where Studio puts them', () => {
  assert.deepEqual(plateOrigin(0, 1, 'A1M'), [0, -0]);
  assert.deepEqual(plateOrigin(3, 4, 'A1M'), [216, -216]);
  assert.deepEqual(plateOrigin(4, 5, 'A1'), [307.2, -307.2]);
  assert.deepEqual(plateOrigin(3, 5, 'H2S'), [0, -384]);
});

const OTHERS = Object.keys(PRINTERS).filter((id) => PRINTERS[id].maker !== 'Bambu Lab' && id !== 'custom');

test('an OrcaSlicer project names its printer\'s presets and states the bed', () => {
  assert.equal(OTHERS.length, 21);
  assert.deepEqual(Object.keys(PRESETS), Object.keys(PRINTERS).filter((id) => id !== 'custom'));
  for (const printer of OTHERS) {
    const parts = [...sample(), block('wide', 'bin', 'body', 170, 170)];
    const r = build(parts, { printer }), c = r.config, preset = PRESETS[printer], { bed, depth = bed } = PRINTERS[printer];
    assert.equal(c.printer_settings_id, preset.machine);
    assert.ok(/ 0\.4 [Nn]ozzle|\(0\.4 nozzle\)/.test(preset.machine), preset.machine);
    assert.equal(c.print_settings_id, preset.process);
    assert.deepEqual(c.filament_settings_id, c.filament_colour.map(() => preset.filament));
    const [x, y] = originOf(printer);
    assert.deepEqual(c.printable_area, [`${x}x${y}`, `${x + bed}x${y}`, `${x + bed}x${y + depth}`, `${x}x${y + depth}`]);
    assert.ok(+c.printable_height >= 180);
    // Nothing that could replace the printer's own G-code.
    assert.ok(!Object.keys(c).some((key) => /gcode/.test(key)));
    if (c.wipe_tower_x) assert.ok(+c.wipe_tower_x[0] >= x && +c.wipe_tower_x[0] + 35 <= x + bed, `${printer} tower`);
  }
  assert.deepEqual(originOf('ad5m'), [-110, -110]);
});

/** The plates of a zip of plain 3MF files: [{ name, files, objects, items }]. */
function unpack(bytes) {
  return Object.entries(unzipSync(bytes)).map(([name, data]) => {
    const files = Object.fromEntries(Object.entries(unzipSync(data)).map(([n, b]) => [n, strFromU8(b)]));
    const model = xml(files['3D/3dmodel.model']), resources = one(model, 'resources');
    return {
      name, files, objects: all(resources, 'object'), items: all(one(model, 'build'), 'item'),
      colors: all(one(resources, 'basematerials'), 'base').map((b) => b.attrs.displaycolor),
      config: all(xml(files['Metadata/Slic3r_PE_model.config']), 'object'),
    };
  });
}

test('one plain 3MF per plate: centred on the bed, one mesh per part with its bodies as volumes', () => {
  for (const settings of [{ printer: 'mk4s' }, { printer: 'ad5m' }, { printer: 'custom', bed: { w: 300, d: 200 } }, { printer: 'centauri' }]) {
    const p = normalize(settings), parts = sample(), { plates } = packPlates(parts.map(footprint), { p });
    const out = unpack(writePlates({ plates, p }));
    assert.deepEqual(out.map((q) => q.name), plates.map((pl, i) => `${i + 1} ${pl.name}.3mf`));
    const { bed, depth = bed } = bedOf(p), [bx, by] = originOf(p.printer);
    out.forEach((file, i) => {
      for (const f of ['[Content_Types].xml', '_rels/.rels', '3D/3dmodel.model']) assert.ok(file.files[f], f);
      assert.ok(!file.files['Metadata/project_settings.config'] && !file.files['3D/3dmodel.model'].includes('Application'));
      assert.deepEqual(file.colors, ['#DCD8CF', '#2F6DB5', '#FFFFFF', '#2F62C9', '#D8322A'], 'the same list in every file');
      assert.equal(file.objects.length, plates[i].items.length);
      const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
      file.objects.forEach((object, j) => {
        const item = file.items[j], info = file.config[j];
        // placed by their vertices: a transform would move only the first volume in PrusaSlicer
        assert.equal(item.attrs.transform, undefined);
        assert.equal(item.attrs.objectid, object.attrs.id);
        assert.equal(info.attrs.id, object.attrs.id);
        const m = one(object, 'mesh'), v = all(one(m, 'vertices'), 'vertex').map((q) => [+q.attrs.x, +q.attrs.y, +q.attrs.z]);
        const triangles = all(one(m, 'triangles'), 'triangle'), volumes = all(info, 'volume');
        let next = 0;
        for (const volume of volumes) {
          const first = +volume.attrs.firstid, last = +volume.attrs.lastid, extruder = +Object.fromEntries(all(volume, 'metadata').map((q) => [q.attrs.key, q.attrs.value])).extruder;
          assert.equal(first, next);
          next = last + 1;
          const own = triangles.slice(first, next);
          assert.ok(own.every((q) => +q.attrs.p1 === extruder - 1));
          // each volume on its own is a closed body
          const used = [...new Set(own.flatMap((q) => [+q.attrs.v1, +q.attrs.v2, +q.attrs.v3]))].sort((a, b) => a - b);
          mesh({ kids: [{ tag: 'mesh', kids: [
            { tag: 'vertices', kids: used.map((u) => ({ tag: 'vertex', attrs: { x: v[u][0], y: v[u][1], z: v[u][2] } })) },
            { tag: 'triangles', kids: own.map((q) => ({ tag: 'triangle', attrs: Object.fromEntries(['v1', 'v2', 'v3'].map((key) => [key, used.indexOf(+q.attrs[key])])) })) },
          ] }] });
        }
        assert.equal(next, triangles.length);
        const lidded = object.attrs.name.startsWith('Lid');
        assert.equal(volumes.length, lidded ? 2 : 1);
        for (const q of v) for (const a of [0, 1]) { lo[a] = Math.min(lo[a], q[a]); hi[a] = Math.max(hi[a], q[a]); }
      });
      assert.ok(lo[0] >= bx && lo[1] >= by && hi[0] <= bx + bed && hi[1] <= by + depth, `${file.name} leaves the bed`);
      // a bed with a reserved area keeps squareOn's place instead of the middle
      if (p.printer !== 'centauri') assert.ok(Math.abs((lo[0] + hi[0]) / 2 - bx - bed / 2) < 1e-3 && Math.abs((lo[1] + hi[1]) / 2 - by - depth / 2) < 1e-3, `${file.name} is off centre`);
    });
  }
});

test('a custom bed has no project file', () => {
  const p = normalize({ printer: 'custom' }), { plates } = packPlates(sample().map(footprint), { p });
  assert.throws(() => write3mf({ plates, p }), /custom/);
});

test('big parts grow the plates and name a printer that holds them', () => {
  for (const [w, printer] of [[215, 'A1'], [300, 'H2S']]) {
    const r = build([block('Case base', 'caseBase', 'case', w, 100), block('Organizer', 'organizer', 'body', w - 20, 80), lid('a')]);
    assert.equal(r.packed.printer, printer);
    assert.equal(r.config.printer_settings_id, `${PRINTERS[printer].name} 0.4 nozzle`);
  }
  for (const printer of ['P1S', 'X1C', 'H2S']) for (const w of [215, 235, 245]) {
    build([block('Case base', 'caseBase', 'case', w, 100), ...Array.from({ length: 12 }, (_, i) => block(`bin ${i}`, 'bin', 'body', 45, 45))], { printer });
  }
});

test('the real parts, for a plain organizer and a Gridfinity set', () => {
  const families = { organizer: 'Tray', bin: 'Bins', lid: 'Lids', caseBase: 'Case base', caseLid: 'Case lid', lever: 'Latches', hook: 'Latches' };
  for (const settings of [{}, { mode: 'gridfinity' }]) {
    const p = normalize(settings), content = resolve(p), text = makeText(k, fonts);
    const parts = [...buildOrganizer(k, p, content, text), ...buildCase(k, p, content, text)];
    const r = build(parts, settings);
    for (const pl of r.packed.plates) for (const q of pl.items) assert.ok(pl.name.startsWith(families[q.part.kind]), `${q.part.name} on ${pl.name}`);
    const names = r.packed.plates.map((q) => q.name);
    assert.ok(names.includes(settings.mode ? 'Bins' : 'Tray') && ['Lids', 'Case base', 'Case lid', 'Latches'].every((n) => names.includes(n)), names.join());
  }
});

test('nothing to export', () => assert.throws(() => write3mf({ plates: [], p: normalize({}) })));

const python = '/tmp/t 2/label-maker/.venv/bin/python';
test('trimesh reads the same bodies in the same places', { skip: !existsSync(python) && 'no Python with trimesh' }, () => {
  const r = build([...sample(), block('far', 'bin', 'body', 150, 150)]);
  const dir = mkdtempSync(join(tmpdir(), '3mf-')), file = join(dir, 'a.3mf');
  writeFileSync(file, r.bytes);
  const script = `
import json, sys, trimesh
scene = trimesh.load(sys.argv[1])
out = []
for node in scene.graph.nodes_geometry:
    matrix, name = scene.graph[node]
    g = scene.geometry[name].copy()
    g.apply_transform(matrix)
    out.append({"lo": g.bounds[0].tolist(), "hi": g.bounds[1].tolist(), "volume": float(g.volume), "watertight": bool(g.is_watertight)})
print(json.dumps(out))`;
  const got = JSON.parse(execFileSync(python, ['-I', '-c', script, file], { encoding: 'utf8' }));
  rmSync(dir, { recursive: true });
  const want = r.items.flatMap((item) => {
    const q = r.placed.get(item.attrs.objectid), t = item.attrs.transform.split(' ').slice(9).map(Number);
    return q.meshes.map((m) => ({ lo: [0, 1, 2].map((a) => t[a] + Math.min(...m.v.map((v) => v[a]))), volume: m.volume }));
  });
  assert.equal(got.length, want.length);
  assert.ok(got.every((g) => g.watertight));
  for (const w of want) {
    assert.ok(got.some((g) => Math.abs(g.volume - w.volume) < 0.1 && w.lo.every((v, a) => Math.abs(g.lo[a] - v) < 1e-3)), `missing body at ${w.lo}`);
  }
});
