import { normalize, resolve, DEFAULTS, LIMITS, FONTS, PRINTERS, GF } from '../core/params.js';
import { evenGrid, splitBin, removeBin, editBin, setBinSize, splitGrid } from '../core/layout.js';
import { makeStore, toHash, fromHash } from './store.js';
import { makePlan, mm } from './plan.js';
import { makeView } from './view.js';

const $ = (id) => document.getElementById(id);
const radios = (name) => [...document.querySelectorAll(`input[name=${name}]`)];
const slug = (f) => f.toLowerCase().replaceAll(' ', '-');

const view = makeView($('gl'), $('platenames'));
const store = makeStore(() => { sync(); rebuild(); });
const plan = makePlan($('plan'), store, () => syncBin(), () => withMessage(() => {}, 'These bins can’t be joined, because the walls around them would interlock. Join or split a neighbour first.', false));

// ---- the worker ----------------------------------------------------------

async function unpack(el) {
  const bytes = Uint8Array.from(atob(el.textContent), (c) => c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

let worker = null, sent = 0, timer = 0, model = null, exporting = null;

async function start() {
  const wasm = await unpack($('wasm')), fonts = {};
  for (const family of FONTS) {
    const regular = $(`font-${slug(family)}-400`), bold = $(`font-${slug(family)}-700`);
    if (regular && bold) fonts[family] = { regular: await unpack(regular), bold: await unpack(bold) };
  }
  // the interface is set in one of the bundled fonts
  if (fonts.Barlow) for (const [data, weight] of [[fonts.Barlow.regular, '400 500'], [fonts.Barlow.bold, '600 800']]) {
    new FontFace('Barlow', data.slice(0), { weight }).load().then((f) => { document.fonts.add(f); plan.draw(); }, () => {});
  }
  worker = new Worker(URL.createObjectURL(new Blob([$('worker').textContent], { type: 'text/javascript' })));
  worker.onmessage = receive;
  worker.onerror = (e) => fail(e.message || 'The model builder stopped.');
  worker.postMessage({ type: 'init', wasm, fonts }, [wasm]);
  request();
}

function request() {
  clearTimeout(timer);
  timer = 0;
  if (worker) worker.postMessage({ id: ++sent, type: 'build', params: store.p });
}
function rebuild() {
  $('busy').classList.add('on');
  delete document.body.dataset.built;
  clearTimeout(timer);
  timer = setTimeout(request, 250);
}

function fail(message) {
  $('error').hidden = false;
  $('error').textContent = `Couldn’t build this: ${message}${model ? ' The last model that worked is still shown.' : ''}`;
  if (!model) $('counts').textContent = 'No model yet';
}

function receive({ data }) {
  if (data.type === 'export') return save(data);
  if (data.type === 'error' && data.of === 'export') { exported(); return fail(data.message); }
  if (data.id !== sent || timer) return; // an older request
  $('busy').classList.remove('on');
  if (data.type === 'error') return fail(data.message);
  $('error').hidden = true;
  model = window.organizerModel = data; // also read by test/ui.py
  view.setColors(store.p.colors);
  view.setModel(model);
  report();
  document.body.dataset.built = String(data.id);
}

// ---- results --------------------------------------------------------------

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : /(ch|s|x)$/.test(word) ? 'es' : 's'}`;
const size3 = (a, b, c) => `${mm(a)} × ${mm(b)} × ${mm(c)} mm`;
const short = (printer) => (printer === 'custom' ? 'custom bed' : PRINTERS[printer].name.replace('Bambu Lab ', ''));
const isBambu = (printer) => PRINTERS[printer].maker === 'Bambu Lab';

function report() {
  const { parts, plates, plate, tooBig, caseInfo, notes } = model, p = store.p, c = plan.content;
  $('counts').textContent = `${plural(plates.length, 'plate')} of ${plate.size} × ${plate.size} mm, ${plural(parts.length, 'part')}.`
    + (plate.grew ? ` Plates are bigger than 180 mm because ${plate.part} is ${Math.ceil(plate.biggest)} mm wide.` : '');
  $('switched').hidden = !plate.switched;
  $('switched').textContent = plate.switched ? `${plate.part} is ${Math.ceil(plate.biggest)} mm wide, too big for the ${short(p.printer)}. This file is set up for the ${short(plate.printer)}.` : '';
  $('toobig').hidden = plate.fits && !tooBig.length;
  // only a Bambu choice moves to another printer when none of its maker's is big enough
  const own = isBambu(p.printer) ? '' : ` for the ${short(p.printer)}`;
  $('toobig').textContent = tooBig.length
    ? `Too big to print${own}, so left out of the file: ${tooBig.map((q) => (q.w ? `${q.name} (${mm(q.w)} × ${mm(q.d)} mm)` : q.name)).join(', ')}.`
    : plate.fits ? '' : `${plate.part} is too big for ${own ? `the ${short(p.printer)}` : 'any supported printer'}.`;
  offer(plate.printer);
  const info = p.case.on ? caseInfo : null;
  $('ci-size').textContent = info ? size3(info.outer.l, info.outer.w, info.outer.h) : '';
  $('ci-latches').textContent = info ? String(info.latches) : '';
  $('ci-fil').textContent = info ? info.filament.map((f) => `${f.count} × ${mm(f.length)} mm, ${f.use}`).join('\n') : '';
  $('dims').textContent = `${p.mode === 'gridfinity' ? 'Bins' : 'Organizer'} ${size3(c.l, c.w, c.h)}${info ? `\nCase ${size3(info.outer.l, info.outer.w, info.outer.h)}` : ''}`;
  const all = [...narrow(), ...notes];
  $('notes').hidden = !all.length;
  $('notelist').replaceChildren(...all.map((n) => Object.assign(document.createElement('li'), { textContent: n })));
}
function narrow() {
  const n = resolve(store.p).bins.filter((b) => b.w < LIMITS.bin[0] - 0.05 || b.d < LIMITS.bin[0] - 0.05).length;
  return n ? [`${plural(n, 'bin')} narrower than ${LIMITS.bin[0]} mm. Use fewer bins or a bigger organizer.`] : [];
}

// ---- download ---------------------------------------------------------------

/** What a button gives: the project file with its plates, or a zip with one plain 3MF for each plate. */
const LABELS = { '3mf': 'Download 3MF', zip: 'One 3MF per plate (.zip)', project: '3MF project for OrcaSlicer' };

/** Sets the buttons and the text beside them for the printer the file is set up for. */
function offer(printer) {
  const { main = '3mf', name } = PRINTERS[printer], bambu = isBambu(printer), custom = printer === 'custom';
  const project = bambu ? '3mf' : 'project';
  const kinds = bambu ? ['3mf'] : custom ? ['zip'] : main === 'zip' ? ['zip', project] : [project, 'zip'];
  for (const [i, id] of ['download', 'download2'].entries()) {
    const button = $(id), kind = kinds[i];
    button.hidden = !kind;
    if (!kind) continue;
    button.dataset.format = kind === 'zip' ? 'zip' : '3mf';
    button.dataset.label = LABELS[kind];
    button.textContent = exporting?.id === id ? 'Preparing' : LABELS[kind];
    button.disabled = !!exporting;
  }
  const added = `Add the ${name} in OrcaSlicer first. Without it, Orca uses generic start G-code and asks you to confirm it: don't print that.`;
  $('printer-note').hidden = bambu;
  $('printer-note').textContent = bambu ? '' : custom ? 'One plain 3MF per plate, centered on your bed. Pick your printer in your slicer.'
    : main === 'zip' ? `PrusaSlicer ignores plates, hence the zip. For the Orca project: ${added}`
      : `${added} PrusaSlicer and Cura: use the zip.`;
}

function exported() {
  const button = $(exporting?.id ?? 'download');
  exporting = null;
  button.textContent = button.dataset.label ?? LABELS['3mf'];
  for (const id of ['download', 'download2']) $(id).disabled = false;
}
function give(blob, name) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
/** The name of a download: the size, and for another maker's printer also which one. */
const fileName = (ext, printer) => {
  const p = store.p, s = p.size, g = p.grid;
  const base = p.mode === 'gridfinity' ? `gridfinity-${g.cols}x${g.rows}x${g.units}` : `organizer-${s.l}x${s.w}x${s.h}`;
  const tail = !printer || isBambu(printer) ? '' : `-${printer}`;
  return `${base}${tail}${ext === 'zip' ? '-plates' : ''}.${ext}`;
};
function save({ bytes, format, printer }) {
  const zip = format === 'zip';
  // the name says which printer the file is for, which is not always the one chosen
  give(new Blob([bytes], { type: zip ? 'application/zip' : 'model/3mf' }), fileName(zip ? 'zip' : '3mf', printer));
  exported();
}
for (const id of ['download', 'download2']) {
  $(id).onclick = () => {
    if (!worker || exporting) return;
    const format = $(id).dataset.format ?? '3mf', zip = format === 'zip';
    exporting = { id };
    for (const other of ['download', 'download2']) $(other).disabled = true;
    $(id).textContent = zip ? 'Preparing zip' : 'Preparing 3MF';
    worker.postMessage({ id: `x${Date.now()}`, type: 'export', format, params: store.p });
  };
}

// ---- settings ---------------------------------------------------------------

$('font').replaceChildren(...FONTS.map((f) => new Option(f, f)));
const makers = [...new Set(Object.values(PRINTERS).map((q) => q.maker))];
$('printer').replaceChildren(...makers.map((maker) => {
  const group = Object.assign(document.createElement('optgroup'), { label: maker });
  group.append(...Object.entries(PRINTERS).filter(([, q]) => q.maker === maker).map(([id, q]) => new Option(q.name, id)));
  return group;
}));

const numbers = [
  ['l', 'size', 'l', LIMITS.l], ['w', 'size', 'w', LIMITS.w], ['h', 'size', 'h', LIMITS.h], ['corner', 'size', 'corner', LIMITS.corner], ['floor', 'size', 'floor', LIMITS.floor],
  ['cols', 'grid', 'cols', LIMITS.cols], ['rows', 'grid', 'rows', LIMITS.rows], ['units', 'grid', 'units', LIMITS.units],
  ['tsize', 'text', 'size', LIMITS.textSize], ['depth', 'text', 'depth', LIMITS.depth], ['lidh', 'case', 'lidH', LIMITS.lidH], ['play', 'case', 'play', LIMITS.play],
  ['bedw', 'bed', 'w', LIMITS.bed], ['bedd', 'bed', 'd', LIMITS.bed],
];
/** A number box applies what is typed once it is in range, and tidies itself when left. */
function number(input, lo, hi, apply) {
  input.min = lo; input.max = hi;
  input.addEventListener('input', () => { const v = input.valueAsNumber; if (v >= lo && v <= hi) apply(v); });
  input.addEventListener('change', () => {
    const v = input.valueAsNumber;
    if (Number.isFinite(v)) apply(Math.min(hi, Math.max(lo, v)));
    input.dataset.stale = '1';
    sync();
    store.seal();
  });
}
for (const [id, group, key, [lo, hi]] of numbers) number($(id), lo, hi, (v) => store.edit((p) => { p[group][key] = v; }, id));

$('corner-slide').oninput = () => store.edit((p) => { p.size.corner = $('corner-slide').valueAsNumber; }, 'corner');
$('corner-slide').onchange = () => store.seal();

const check = (id, apply) => $(id).addEventListener('change', () => store.edit((p) => apply(p, $(id).checked)));
check('gf', (p, v) => { p.mode = v ? 'gridfinity' : 'organizer'; });
check('lids', (p, v) => { p.lids = v; });
check('tcolor', (p, v) => { p.text.color = v; });
check('bold', (p, v) => { p.text.bold = v; });
check('case', (p, v) => { p.case.on = v; });
for (const r of radios('style')) r.addEventListener('change', () => store.edit((p) => { p.text.style = r.value; }));
$('sizemode').onchange = () => store.edit((p) => { p.text.size = $('sizemode').value === 'mm' ? 5 : null; });
$('snap').onchange = () => store.edit((p) => { p.case.snap = $('snap').value; });
$('font').onchange = () => store.edit((p) => { p.text.font = $('font').value; });
$('printer').onchange = () => store.edit((p) => { p.printer = $('printer').value; });
$('title').oninput = () => store.edit((p) => { p.case.title = $('title').value; }, 'title');
for (const name of Object.keys(DEFAULTS.colors)) {
  $(`c-${name}`).oninput = () => store.edit((p) => { p.colors[name] = $(`c-${name}`).value; }, `c-${name}`);
}

/** Changes the selected bin in whichever layout is in use. */
function editSelected(change, group) {
  const id = plan.selected?.id;
  store.edit((p) => {
    if (p.mode === 'gridfinity') Object.assign(p.grid.bins.find((b) => b.id === id), change);
    else p.layout = editBin(p.layout, id, change);
  }, group && `${group}${id}`);
}
$('label').oninput = () => editSelected({ label: $('label').value }, 'label');
$('binlid').onchange = () => editSelected({ lid: $('binlid').checked });
const inner = () => { const c = plan.content; return [c.l - 2 * c.wall, c.w - 2 * c.wall, c.wall]; };
for (const [id, dir] of [['bw', 'x'], ['bd', 'y']]) {
  number($(id), LIMITS.bin[0], LIMITS.bin[1], (v) => store.edit((p) => { p.layout = setBinSize(p.layout, plan.selected.id, dir, v, ...inner()); }, `${id}${plan.selected.id}`));
}
for (const [id, dir] of [['splitx', 'x'], ['splity', 'y']]) $(id).onclick = () => store.edit((p) => { p.layout = splitBin(p.layout, plan.selected.id, dir); });
$('remove').onclick = () => store.edit((p) => { p.layout = removeBin(p.layout, plan.selected.id); });
const JOINS = { left: [-1, 0], right: [1, 0], back: [0, 1], front: [0, -1] };
for (const [id, dir] of Object.entries(JOINS)) $(`join-${id}`).onclick = () => plan.joinToward(dir);
$('unmerge').onclick = () => store.edit((p) => { p.grid.bins = splitGrid(p.grid, plan.selected.id); });
$('evengrid').onclick = () => {
  const [w, d, t] = inner(), fits = (v, room) => Math.max(1, Math.min(20, Math.floor((room + t) / (LIMITS.bin[0] + t)), Math.round(v) || 1));
  const nx = fits($('ex').valueAsNumber, w), ny = fits($('ey').valueAsNumber, d);
  $('ex').value = nx; $('ey').value = ny;
  // labels stay in reading order: front row first, left to right
  const labels = [...plan.content.bins].sort((a, b) => Math.round(a.y - b.y) || a.x - b.x).map((b) => b.label);
  const lost = labels.slice(nx * ny).filter(Boolean).length;
  withMessage(() => store.edit((p) => { p.layout = evenGrid(nx, ny, labels); }), lost ? `${plural(lost, 'label')} did not fit the new grid.` : '', lost > 0);
};

const HINTS = {
  engraved: 'Letters are cut into the lid.',
  embossed: 'Letters stand up inside a sunken panel, level with the lid.',
  embedded: 'Letters are filled flush with the surface.',
};

function put(id, value) {
  const n = $(id);
  // leave the box being typed in alone while it already means the same thing
  if (n === document.activeElement && !n.dataset.stale && (n.type === 'number' ? n.valueAsNumber === +value || n.value === '' : n.value === value)) return;
  delete n.dataset.stale;
  if (n.value !== String(value)) n.value = value;
}

function sync() {
  const p = store.p, gf = p.mode === 'gridfinity';
  for (const [id, group, key] of numbers) if (id !== 'tsize') put(id, p[group][key]);
  put('corner-slide', p.size.corner);
  $('gf').checked = gf;
  $('size-org').hidden = gf; $('size-gf').hidden = !gf;
  $('gfmm').textContent = `${size3(p.grid.cols * GF.pitch, p.grid.rows * GF.pitch, p.grid.units * GF.unitH)} of bins: 42 mm squares, 7 mm height units.`;
  $('lids').checked = p.lids;
  $('even').hidden = gf;
  $('planhint').textContent = gf ? 'Drag across squares to join them into one bin. Shift and arrow keys do the same.' : 'Drag across bins to join them into one bigger bin. Drag a wall to move it. Shift and arrow keys join too.';
  for (const r of radios('style')) r.checked = r.value === p.text.style;
  $('stylehint').textContent = HINTS[p.text.style];
  $('tcolor').checked = p.text.color;
  $('bold').checked = p.text.bold;
  $('sizemode').value = p.text.size == null ? 'fit' : 'mm';
  $('tsize').disabled = p.text.size == null;
  put('tsize', p.text.size ?? '');
  $('font').value = p.text.font;
  $('snap').value = p.case.snap;
  $('case').checked = p.case.on;
  $('casebox').hidden = !p.case.on;
  $('caselidbox').hidden = !p.case.on || viewMode() !== 'closed';
  put('title', p.case.title);
  $('playout').textContent = `${p.case.play.toFixed(2)} mm, ${p.case.play < 0.2 ? 'tight' : p.case.play < 0.33 ? 'light grip' : 'slides freely'}`;
  for (const [name, v] of Object.entries(p.colors)) put(`c-${name}`, v);
  $('printer').value = p.printer;
  $('bedsize').hidden = p.printer !== 'custom';
  offer(p.printer);
  $('undo').disabled = !store.canUndo;
  $('redo').disabled = !store.canRedo;
  view.setColors(p.colors);
  plan.draw();
  syncBin();
  if (!keepFlash) $('flash').replaceChildren();
}

function syncBin() {
  const p = store.p, b = plan.selected, gf = p.mode === 'gridfinity';
  if (!b) return;
  put('label', b.label);
  $('binname').textContent = gf
    ? `Selected bin: ${b.unit.cw} × ${b.unit.rh} ${b.unit.cw * b.unit.rh > 1 ? 'squares' : 'square'}`
    : `Selected bin ${plan.content.bins.findIndex((q) => q.id === b.id) + 1} of ${plan.content.bins.length}`;
  $('org-actions').hidden = gf; $('gf-actions').hidden = !gf; $('binsize').hidden = gf;
  let why = gf ? `${mm(b.w)} × ${mm(b.d)} mm inside.` : '';
  if (!gf) {
    const can = { x: false, y: false };
    let n = p.layout;
    for (const i of b.path) { can[n.split] = true; n = n.parts[i].node; }
    for (const [id, dir, v] of [['bw', 'x', b.w], ['bd', 'y', b.d]]) { $(id).disabled = !can[dir]; put(id, +mm(v)); }
    if (!can.x || !can.y) why = `${!can.x && !can.y ? 'Both sizes follow' : !can.x ? 'The width follows' : 'The depth follows'} the outside size. Split the bin to set it.`;
    const t = plan.content.wall;
    $('splitx').disabled = (b.w - t) / 2 < LIMITS.bin[0];
    $('splity').disabled = (b.d - t) / 2 < LIMITS.bin[0];
    $('remove').disabled = plan.content.bins.length < 2;
  } else $('unmerge').disabled = b.unit.cw * b.unit.rh === 1;
  for (const [id, dir] of Object.entries(JOINS)) $(`join-${id}`).disabled = !plan.canJoin(dir);
  $('binhint').textContent = why;
  $('binlid').checked = b.lid;
  $('binlid').disabled = !p.lids;
}

// ---- view, history, files ---------------------------------------------------

const viewMode = () => radios('mode').find((r) => r.checked).value;
for (const r of radios('mode')) r.addEventListener('change', () => {
  view.setMode(r.value);
  $('dims').hidden = r.value === 'plates';
  $('caselidbox').hidden = !store.p.case.on || r.value !== 'closed';
});
$('caselid').onchange = () => view.setCaseLid($('caselid').value);
$('fit').onclick = () => view.fit();

let keepFlash = false;
function flash(text, undo) {
  $('flash').replaceChildren(text);
  if (undo) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Undo' });
    b.onclick = () => store.undo();
    $('flash').append(b);
  }
}
/** Runs a change whose message must survive the redraw it causes. */
function withMessage(change, text, undo) {
  keepFlash = true;
  change();
  keepFlash = false;
  flash(text, undo);
}

$('undo').onclick = () => store.undo();
$('redo').onclick = () => store.redo();
addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k !== 'z' && k !== 'y') return;
  e.preventDefault();
  if (document.activeElement?.matches('input, textarea')) document.activeElement.dataset.stale = '1';
  if (k === 'y' || e.shiftKey) store.redo(); else store.undo();
});
$('reset').onclick = () => {
  let changed = false;
  withMessage(() => { changed = store.set(DEFAULTS); }, 'Settings reset.', true);
  if (!changed) flash('Already at the defaults.');
};
$('save').onclick = () => give(new Blob([JSON.stringify(store.p, null, 2)], { type: 'application/json' }), fileName('json'));
$('open').onclick = () => $('file').click();
$('file').onchange = async () => {
  const f = $('file').files[0];
  $('file').value = '';
  if (!f) return;
  let data;
  try { data = JSON.parse(await f.text()); } catch { return flash(`${f.name} is not a settings file.`); }
  if (!data || data.v !== 1) return flash(`${f.name} is not a settings file from this app.`);
  withMessage(() => store.set(normalize(data)), `Opened ${f.name}.`, true);
};
$('link').onclick = async () => {
  const hash = toHash(store.p), url = location.href.split('#')[0] + hash;
  try { await navigator.clipboard.writeText(url); flash('Link copied.'); } catch {
    try { history.replaceState(null, '', hash); } catch { location.hash = hash; }
    flash('Copy the link from the address bar.');
  }
};
addEventListener('hashchange', () => {
  const p = fromHash(location.hash);
  if (p) withMessage(() => store.set(p), 'Opened the settings in the link.', true);
});

// the download bar is fixed on narrow screens; leave room for it under the settings
new ResizeObserver(([e]) => document.body.style.setProperty('--foot', `${e.target.offsetHeight}px`)).observe(document.querySelector('#panel footer'));

sync();
$('busy').classList.add('on');
start().catch((e) => fail(e.message));
