// The bin plan seen from above, front at the bottom: the main editor for the layout. Drawn in mm.
import { resolve, GF } from '../core/params.js';
import { walls, moveWall, mergeGrid, joinBox, joinBins } from '../core/layout.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, text) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
};
export const mm = (v) => String(Math.round(v * 10) / 10);
/** A box with its own radius at each corner, given front-left, front-right, back-right, back-left; the front is down. */
const outline = (x, y, w, d, [fl, fr, br, bl]) => `M${x + bl} ${y}h${w - bl - br}a${br} ${br} 0 0 1 ${br} ${br}v${d - br - fr}a${fr} ${fr} 0 0 1 ${-fr} ${fr}h${fr + fl - w}a${fl} ${fl} 0 0 1 ${-fl} ${-fl}v${fl + bl - d}a${bl} ${bl} 0 0 1 ${bl} ${-bl}z`;
const MIN = 8;

export function makePlan(svg, store, onSelect, onStuck = () => {}) {
  let selected = null, drag = null, content = null, scale = 1;
  const bins = () => content.bins;
  const clear = () => ({ t: content.wall, w: content.l - 2 * content.wall, d: content.w - 2 * content.wall });

  function select(id) {
    if (id !== selected) store.seal();
    selected = id; draw(); onSelect();
  }

  function draw() {
    const p = store.p;
    content = resolve(p);
    if (!bins().some((b) => b.id === selected)) selected = bins()[0]?.id ?? null;
    const focused = document.activeElement?.dataset?.wall;
    const { l, w } = content, box = svg.clientWidth || 340;
    // fit the panel's width, but never taller than 300 px
    scale = Math.min((box - 4) / l, 300 / w);
    const pad = 2 / scale, foot = 16 / scale;
    svg.setAttribute('viewBox', `${-box / scale / 2} ${-w / 2 - pad} ${box / scale} ${w + 2 * pad + foot}`);
    svg.style.height = `${(w + 2 * pad + foot) * scale}px`;
    const px = (v) => v / scale;
    const out = [el('rect', { class: 'shell', x: -l / 2, y: -w / 2, width: l, height: w, rx: content.corner })];
    for (const b of bins()) {
      const x = b.x - b.w / 2, y = -b.y - b.d / 2, sel = b.id === selected;
      // corners in the organizer's own rounded corners are as round as they will print
      const radii = b.round.map((round) => Math.max(0, Math.min(round ? content.corner - content.wall : 1, b.w / 2, b.d / 2)));
      const r = el('path', { class: sel ? 'bin sel' : 'bin', d: outline(x, y, Math.max(0, b.w), Math.max(0, b.d), radii), 'data-id': b.id });
      r.append(el('title', {}, `${b.label || 'Unnamed bin'}, ${mm(b.w)} × ${mm(b.d)} mm inside`));
      out.push(r, ...words(b, px));
    }
    if (p.mode === 'gridfinity') {
      for (let c = 0; c < p.grid.cols; c++) for (let r = 0; r < p.grid.rows; r++) out.push(el('rect', { class: 'cell', x: -l / 2 + c * GF.pitch + 3, y: w / 2 - (r + 1) * GF.pitch + 3, width: GF.pitch - 6, height: GF.pitch - 6 }));
      if (drag?.box) {
        const [a, b, c, d] = drag.box;
        out.push(el('rect', { class: 'join', x: -l / 2 + a * GF.pitch, y: w / 2 - (d + 1) * GF.pitch, width: (c - a + 1) * GF.pitch, height: (d - b + 1) * GF.pitch, rx: GF.r }));
      }
    } else {
      const { t, w: cw, d: cd } = clear();
      for (const wl of walls(p.layout, cw, cd, t)) {
        const X = wl.dir === 'x', key = `${wl.path.join('.')}:${wl.i}`;
        const hit = el('line', {
          class: `wall ${wl.dir}${drag?.key === key ? ' drag' : ''}`, 'data-wall': key, tabindex: 0, role: 'separator',
          'aria-orientation': X ? 'vertical' : 'horizontal', 'aria-label': 'Wall between bins. Arrow keys move it.',
          'aria-valuenow': mm(X ? wl.x : wl.y), 'stroke-width': Math.max(t, px(9)),
          x1: X ? wl.x : wl.x - wl.len / 2, x2: X ? wl.x : wl.x + wl.len / 2,
          y1: X ? -wl.y - wl.len / 2 : -wl.y, y2: X ? -wl.y + wl.len / 2 : -wl.y,
        });
        hit.wall = wl;
        out.push(hit);
      }
      if (drag?.key) out.push(...tags(px));
      if (drag?.join?.ids.length > 1) { const { x0, y0, x1, y1 } = drag.join; out.push(el('rect', { class: 'join', x: x0, y: -y1, width: x1 - x0, height: y1 - y0, rx: 1 })); }
    }
    out.push(el('text', { class: 'mm', x: 0, y: w / 2 + px(13), 'font-size': px(11) }, 'Front'));
    svg.replaceChildren(...out);
    if (focused) svg.querySelector(`[data-wall="${focused}"]`)?.focus();
  }

  /** Label and size written inside a bin, as far as they fit. */
  function words(b, px) {
    const W = b.w * scale, D = b.d * scale, out = [];
    const size = `${mm(b.w)} × ${mm(b.d)}`, fits = (s, f) => s.length * f * 0.52 <= W - 4;
    const lines = b.label ? b.label.split('\n') : [];
    const showLines = D >= 14 ? lines.slice(0, Math.max(1, Math.floor((D - 14) / 13))) : [];
    const showSize = !drag?.key && fits(size, 10) && D >= 14 + showLines.length * 13;
    let y = -b.y - px((showLines.length * 13 + (showSize ? 12 : 0)) / 2);
    for (let s of showLines) {
      if (!fits(s, 12)) s = `${s.slice(0, Math.max(1, Math.floor((W - 4) / 6.3) - 1))}…`;
      out.push(el('text', { x: b.x, y: y + px(10.5), 'font-size': px(12), 'font-weight': 600 }, s));
      y += px(13);
    }
    if (showSize) out.push(el('text', { class: 'mm', x: b.x, y: y + px(9.5), 'font-size': px(10) }, size));
    return out;
  }

  /** The two clear sizes beside the wall being moved. */
  function tags(px) {
    const { t, w, d } = clear(), wl = walls(store.p.layout, w, d, t).find((q) => `${q.path.join('.')}:${q.i}` === drag.key);
    if (!wl) return [];
    let node = store.p.layout;
    for (const j of wl.path) node = node.parts[j].node;
    const sum = node.parts.reduce((s, a) => s + a.size, 0), free = wl.room - t * (node.parts.length - 1);
    const X = wl.dir === 'x';
    return [-1, 1].map((side) => {
      const s = mm(free * node.parts[wl.i + (side > 0 ? 1 : 0)].size / sum), W = px(s.length * 7 + 10), H = px(18);
      const cx = wl.x + (X ? side * (W / 2 + px(4)) : 0), cy = -wl.y + (X ? 0 : -side * (H / 2 + px(4)));
      const g = el('g', { class: 'tag' });
      g.append(el('rect', { x: cx - W / 2, y: cy - H / 2, width: W, height: H, rx: px(3) }), el('text', { x: cx, y: cy + px(4.5), 'font-size': px(13) }, s));
      return g;
    });
  }

  const at = (e) => { const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [q.x, -q.y]; };
  const cell = ([x, y]) => {
    const g = store.p.grid, f = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v / GF.pitch + n / 2)));
    return [f(x, g.cols), f(y, g.rows)];
  };
  const moved = (path, i, delta, room, tree) => moveWall(tree, path, i, delta, room, content.wall, MIN);
  const holding = (c, r) => store.p.grid.bins.find((g) => g.c <= c && g.c + g.cw > c && g.r <= r && g.r + g.rh > r);

  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const gf = store.p.mode === 'gridfinity', wl = e.target.wall, pos = at(e);
    if (wl) drag = { wl, key: e.target.dataset.wall, from: pos, tree: store.p.layout, group: `wall${Date.now()}` };
    else if (gf) { const c = cell(pos); drag = { c, box: [...c, ...c] }; }
    else {
      const id = e.target.dataset.id;
      if (!id) return;
      select(id);
      const b = bins().find((q) => q.id === id);
      drag = { bin: { x0: b.x - b.w / 2, x1: b.x + b.w / 2, y0: b.y - b.d / 2, y1: b.y + b.d / 2 }, join: null };
    }
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    draw();
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const pos = at(e);
    if (drag.c) {
      const c = cell(pos);
      drag.box = [Math.min(c[0], drag.c[0]), Math.min(c[1], drag.c[1]), Math.max(c[0], drag.c[0]), Math.max(c[1], drag.c[1])];
      draw();
      return;
    }
    if (drag.bin) {
      // dragging from one bin over others joins them, once the pointer is well inside the next one
      const q = drag.bin, near = (v, lo, hi) => (v > hi ? Math.max(hi, v - 2) : v < lo ? Math.min(lo, v + 2) : v);
      const x = near(pos[0], q.x0, q.x1), y = near(pos[1], q.y0, q.y1);
      drag.join = joinBox(bins(), { x0: Math.min(q.x0, x), x1: Math.max(q.x1, x), y0: Math.min(q.y0, y), y1: Math.max(q.y1, y) });
      draw();
      return;
    }
    const { wl, from, tree, group } = drag, delta = Math.round((wl.dir === 'x' ? pos[0] - from[0] : pos[1] - from[1]) * 2) / 2;
    // a pause in the middle of a drag must not start a second undo step
    store.edit((p) => { p.layout = moved(wl.path, wl.i, delta, wl.room, tree); }, group, true);
  });
  const end = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.c) {
      const [a, b, c, e] = d.box;
      if (a !== c || b !== e) store.edit((p) => { p.grid.bins = mergeGrid(p.grid, a, b, c, e); });
      select(holding(...d.c).id);
    } else if (d.bin) { if (d.join?.ids.length > 1) join(d.join); else draw(); } else { store.seal(); draw(); }
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', () => { if (drag?.bin) drag.join = null; end(); });

  /** Joins the organizer's bins in a box into one and selects it. */
  function join(box) {
    const { t, w, d } = clear(), made = joinBins(store.p.layout, box, w, d, t);
    if (!made) { draw(); onStuck(); return; }
    store.edit((p) => { p.layout = made; });
    const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
    select(bins().find((b) => Math.abs(b.x - cx) < b.w / 2 && Math.abs(b.y - cy) < b.d / 2)?.id ?? selected);
  }

  /** The box that joining the selected bin with what lies in one direction would fill, or null at the edge. */
  function toward([dx, dy]) {
    const b = bins().find((q) => q.id === selected);
    if (!b) return null;
    if (b.unit) {
      const { c, r, cw, rh } = b.unit, g = store.p.grid, box = [c + Math.min(0, dx), r + Math.min(0, dy), c + cw - 1 + Math.max(0, dx), r + rh - 1 + Math.max(0, dy)];
      return box[0] < 0 || box[1] < 0 || box[2] >= g.cols || box[3] >= g.rows ? null : box;
    }
    const far = content.wall + 1, box = { x0: b.x - b.w / 2 + Math.min(0, dx) * far, x1: b.x + b.w / 2 + Math.max(0, dx) * far, y0: b.y - b.d / 2 + Math.min(0, dy) * far, y1: b.y + b.d / 2 + Math.max(0, dy) * far };
    const j = joinBox(bins(), box);
    return j.ids.length > 1 ? j : null;
  }
  function joinToward(dir) {
    const box = toward(dir), b = bins().find((q) => q.id === selected);
    if (!box) return;
    if (!b.unit) { join(box); return; }
    store.edit((p) => { p.grid.bins = mergeGrid(p.grid, ...box); });
    select(holding(b.unit.c, b.unit.r).id);
  }

  svg.addEventListener('keydown', (e) => {
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!dir || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    const wl = e.target.wall;
    if (wl) {
      const d = (wl.dir === 'x' ? dir[0] : dir[1]) * (e.shiftKey ? 5 : 0.5);
      if (d) store.edit((p) => { p.layout = moved(wl.path, wl.i, d, wl.room, p.layout); }, `key${e.target.dataset.wall}`);
      return;
    }
    const b = bins().find((q) => q.id === selected);
    if (!b) return;
    if (e.shiftKey) { joinToward(dir); return; }
    // nearest bin in that direction, preferring ones straight ahead
    const score = (q) => {
      const dx = q.x - b.x, dy = q.y - b.y, ahead = dx * dir[0] + dy * dir[1], aside = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]);
      const overlap = dir[0] ? Math.abs(dy) < (q.d + b.d) / 2 : Math.abs(dx) < (q.w + b.w) / 2;
      return ahead > 0.5 ? ahead + aside * 2 + (overlap ? 0 : 1000) : Infinity;
    };
    const best = bins().filter((q) => q.id !== b.id).sort((x, y) => score(x) - score(y))[0];
    if (best && score(best) < Infinity) select(best.id);
  });

  new ResizeObserver(() => { if (content) draw(); }).observe(svg.parentElement);
  return { draw, select, joinToward, canJoin: (dir) => !!toward(dir), get selected() { return bins().find((b) => b.id === selected); }, get content() { return content; } };
}
