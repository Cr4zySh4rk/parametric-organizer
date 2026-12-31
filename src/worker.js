// Builds the model off the page's thread. One build at a time; only the newest waiting request is kept.
import { makeKernel } from './core/kernel.js';
import { normalize, resolve, plateFor } from './core/params.js';
import { buildOrganizer } from './core/organizer.js';
import { buildCase, caseInfo } from './core/case.js';
import { makeText } from './core/text.js';
import { packPlates, footprint } from './core/plates.js';
import { write3mf, writePlates } from './core/threemf.js';

let assets = null, last = null, waiting = [];

async function build(params) {
  const p = normalize(params), key = JSON.stringify(p);
  if (last?.key === key) return last;
  const k = await makeKernel(assets.wasm), text = makeText(k, assets.fonts), content = resolve(p);
  const made = buildOrganizer(k, p, content, text), notes = [...(made.notes ?? [])];
  let parts = [...made], info = null;
  if (p.case.on) {
    const shell = buildCase(k, p, content, text);
    info = caseInfo(p, content);
    parts = parts.concat(shell);
    notes.push(...(shell.notes ?? []), ...(info.notes ?? []));
  }
  const meshes = parts.map((part) => part.bodies.map((b) => ({ name: b.name, slot: b.slot, ...k.mesh(b.solid) })));
  const items = parts.map((part) => footprint(part));
  // the plates grow, and the printer may change, to hold the biggest part that can be printed at all
  const side = (it) => Math.max(it.w, it.d), widest = [...items].sort((a, b) => side(b) - side(a));
  const lead = widest.find((it) => plateFor(p, side(it)).fits) ?? widest[0];
  const { plates, tooBig, size } = packPlates(items, { p, margin: 4, gap: 3 });
  const plate = { ...plateFor(p, side(lead)), size, biggest: side(lead), part: lead.part.name };
  last = { key, p, parts, meshes, items, plate, plates, tooBig, notes: [...new Set(notes)], info };
  return last;
}

async function answer({ id, type, params, format }) {
  const t0 = performance.now();
  const r = await build(params);
  if (type === 'export') {
    const bytes = (format === 'zip' ? writePlates : write3mf)({ plates: r.plates, p: r.p });
    return postMessage({ id, type, format, printer: r.plate.printer, bytes }, [bytes.buffer]);
  }
  const transfer = [];
  const parts = r.parts.map((part, i) => ({
    id: part.id, name: part.name, kind: part.kind, joint: part.joint ?? null, toBed: Array.from(part.toBed),
    bodies: r.meshes[i].map((b) => {
      const vertices = b.vertices.slice(), triangles = b.triangles.slice();
      transfer.push(vertices.buffer, triangles.buffer);
      return { name: b.name, slot: b.slot, vertices, triangles };
    }),
  }));
  const big = r.tooBig.map((part) => { const it = r.items.find((q) => q.part === part); return { id: part.id, name: part.name, w: it?.w, d: it?.d }; });
  const plates = r.plates.map((pl) => ({ name: pl.name, items: pl.items.map((it) => ({ partId: it.part.id, x: it.x, y: it.y, turn: it.turn })) }));
  postMessage({ id, type, parts, notes: r.notes, caseInfo: r.info, plate: r.plate, plates, tooBig: big, ms: performance.now() - t0 }, transfer);
}

const readable = (e) => String(e?.message || e?.code || e || 'unknown error');

let busy = false;
async function run() {
  if (busy || !assets) return;
  busy = true;
  while (waiting.length) {
    const msg = waiting.shift();
    try { await answer(msg); } catch (e) { last = null; postMessage({ id: msg.id, type: 'error', of: msg.type, message: readable(e) }); }
    // let newer requests arrive and replace older ones before starting the next
    await new Promise((r) => setTimeout(r, 0));
  }
  busy = false;
}

onmessage = ({ data }) => {
  if (data.type === 'init') assets = data;
  else {
    if (data.type === 'build') waiting = waiting.filter((m) => m.type !== 'build');
    waiting.push(data);
  }
  setTimeout(run, 0);
};
