// Bin layouts. An organizer is a tree of splits, so any bin can be cut in two and every wall can sit anywhere:
//   { id, label, lid }                          one bin
//   { split: 'x' | 'y', parts: [{ size, node }] }  bins side by side ('x', left to right) or front to back ('y', front first)
// `size` is a share of the clear space, in mm once fitted. A Gridfinity layout is a list of bins on 42 mm squares.
let next = 1;
export const newId = () => `b${Date.now().toString(36)}${(next++).toString(36)}`;
export const bin = (label = '', id = newId()) => ({ id, label, lid: true });
const isBin = (n) => !n?.split;
const row = (split, nodes) => (nodes.length === 1 ? nodes[0] : { split, parts: nodes.map((node) => ({ size: 1, node })) });

export function evenGrid(cols, rows, labels = []) {
  let i = 0;
  return row('y', Array.from({ length: rows }, () => row('x', Array.from({ length: cols }, () => bin(labels[i] ?? '', `b${++i}`)))));
}

/** Drops anything malformed, joins splits of the same direction, and gives every bin its own id. */
export function cleanTree(node, seen = new Set(), depth = 0) {
  if (node?.split && Array.isArray(node.parts) && depth < 12) {
    const split = node.split === 'y' ? 'y' : 'x', parts = [];
    for (const q of node.parts.slice(0, 40)) {
      const n = cleanTree(q?.node, seen, depth + 1), size = q?.size > 0 && Number.isFinite(q.size) ? q.size : 1;
      if (n.split === split) { const sum = n.parts.reduce((s, a) => s + a.size, 0); parts.push(...n.parts.map((a) => ({ size: size * a.size / sum, node: a.node }))); } else parts.push({ size, node: n });
    }
    if (parts.length > 1) return { split, parts };
    if (parts.length) return parts[0].node;
  }
  let id = typeof node?.id === 'string' && node.id ? node.id : newId();
  while (seen.has(id)) id = newId();
  seen.add(id);
  return { id, label: String(node?.label ?? '').slice(0, 80), lid: node?.lid !== false };
}

/** Clear sizes in mm of a split's parts, when it fills `room` with walls of `t` between. */
export const partSizes = (node, room, t) => { const sum = node.parts.reduce((s, a) => s + a.size, 0), free = room - t * (node.parts.length - 1); return node.parts.map((a) => free * a.size / sum); };

/** Every bin's clear opening, for a clear space w by d centered on the origin. */
export function resolveTree(tree, w, d, t) {
  const out = [];
  (function walk(n, x0, y0, W, D, edge, path) {
    if (isBin(n)) {
      const [l, r, f, b] = edge;
      out.push({ id: n.id, label: n.label, lid: n.lid, x: x0 + W / 2, y: y0 + D / 2, w: W, d: D, round: [f && l, f && r, b && r, b && l], path });
      return;
    }
    let at = n.split === 'x' ? x0 : y0;
    const sizes = partSizes(n, n.split === 'x' ? W : D, t), last = n.parts.length - 1;
    n.parts.forEach((q, i) => {
      const [l, r, f, b] = edge;
      if (n.split === 'x') walk(q.node, at, y0, sizes[i], D, [l && i === 0, r && i === last, f, b], [...path, i]);
      else walk(q.node, x0, at, W, sizes[i], [l, r, f && i === 0, b && i === last], [...path, i]);
      at += sizes[i] + t;
    });
  })(tree, -w / 2, -d / 2, w, d, [true, true, true, true], []);
  return out;
}

const copy = (o) => structuredClone(o);
const find = (tree, id, parents = []) => {
  if (isBin(tree)) return tree.id === id ? { node: tree, parents } : null;
  for (let i = 0; i < tree.parts.length; i++) { const r = find(tree.parts[i].node, id, [...parents, { node: tree, i }]); if (r) return r; }
  return null;
};

/** Cuts one bin into `n` equal ones, side by side ('x') or front to back ('y'). */
export function splitBin(tree, id, dir, n = 2) {
  const t = copy(tree), hit = find(t, id);
  if (!hit) return tree;
  const made = row(dir, [copy(hit.node), ...Array.from({ length: n - 1 }, () => bin())]), up = hit.parents.at(-1);
  if (!up) return cleanTree(made);
  up.node.parts[up.i].node = made;
  return cleanTree(t);
}

/** Removes a bin; its neighbours in the same split take the space. */
export function removeBin(tree, id) {
  const t = copy(tree), up = find(t, id)?.parents.at(-1);
  if (!up) return tree;
  up.node.parts.splice(up.i, 1);
  return cleanTree(t);
}

export function editBin(tree, id, change) { const t = copy(tree), hit = find(t, id); if (hit) Object.assign(hit.node, change); return t; }

/**
 * Sets one bin's clear width ('x') or depth ('y') in mm by moving the nearest wall that can. Neighbours in that split
 * share what is left in their present proportions, each keeping at least `min`. Returns the same tree if no wall can move.
 */
export function setBinSize(tree, id, dir, mm, w, d, t, min = 8) {
  const out = copy(tree), hit = find(out, id);
  if (!hit) return tree;
  let W = w, D = d, best = null;
  for (const { node, i } of hit.parents) {
    const room = node.split === 'x' ? W : D, sizes = partSizes(node, room, t);
    if (node.split === dir) best = { node, i, sizes };
    if (node.split === 'x') W = sizes[i]; else D = sizes[i];
  }
  if (!best) return tree;
  const { node, i, sizes } = best, total = sizes.reduce((a, b) => a + b, 0), others = total - sizes[i], floor = min * (sizes.length - 1);
  const want = Math.max(min, Math.min(total - floor, mm)), left = total - want;
  const spare = others - floor;
  node.parts.forEach((q, j) => { q.size = j === i ? want : min + (spare > 0.01 ? (sizes[j] - min) / spare : 1 / (sizes.length - 1)) * (left - floor); });
  return out;
}

/** Moves the wall after part `i` of the split at `path` by `delta` mm, for dragging. */
export function moveWall(tree, path, i, delta, room, t, min = 8) {
  const out = copy(tree);
  let n = out;
  for (const j of path) n = n.parts[j].node;
  const s = partSizes(n, room, t), k = Math.max(min - s[i], Math.min(s[i + 1] - min, delta));
  s[i] += k; s[i + 1] -= k;
  n.parts.forEach((q, j) => { q.size = s[j]; });
  return out;
}

/** Every movable wall: { path, i, dir, x, y, len, room }; x, y is its middle, len its length. */
export function walls(tree, w, d, t) {
  const out = [];
  (function walk(n, x0, y0, W, D, path) {
    if (isBin(n)) return;
    const X = n.split === 'x', sizes = partSizes(n, X ? W : D, t);
    let at = X ? x0 : y0;
    n.parts.forEach((q, i) => {
      if (X) walk(q.node, at, y0, sizes[i], D, [...path, i]); else walk(q.node, x0, at, W, sizes[i], [...path, i]);
      at += sizes[i];
      if (i < sizes.length - 1) out.push({ path, i, dir: n.split, x: X ? at + t / 2 : x0 + W / 2, y: X ? y0 + D / 2 : at + t / 2, len: X ? D : W, room: X ? W : D });
      at += t;
    });
  })(tree, -w / 2, -d / 2, w, d, []);
  return out;
}

/** The box around every bin that a box touches, grown until it cuts through none: { x0, y0, x1, y1, ids }. */
export function joinBox(bins, box) {
  let { x0, y0, x1, y1 } = box, hit = [], n = -1;
  const E = 0.01;
  while (n !== hit.length) {
    n = hit.length;
    hit = bins.filter((b) => b.x - b.w / 2 < x1 - E && b.x + b.w / 2 > x0 + E && b.y - b.d / 2 < y1 - E && b.y + b.d / 2 > y0 + E);
    for (const b of hit) { x0 = Math.min(x0, b.x - b.w / 2); x1 = Math.max(x1, b.x + b.w / 2); y0 = Math.min(y0, b.y - b.d / 2); y1 = Math.max(y1, b.y + b.d / 2); }
  }
  return { x0, y0, x1, y1, ids: hit.map((b) => b.id) };
}

/** Rebuilds the tree from boxes with walls of `t` between them, or null if no straight wall runs right across some part. */
function treeFromBoxes(boxes, t) {
  if (boxes.length === 1) return boxes[0].node;
  for (const [split, lo, hi] of [['y', 'y0', 'y1'], ['x', 'x0', 'x1']]) {
    const groups = [];
    let end = -Infinity;
    for (const b of [...boxes].sort((p, q) => p[lo] - q[lo])) {
      if (b[lo] > end + t - 0.01) groups.push([]);
      groups.at(-1).push(b);
      end = Math.max(end, b[hi]);
    }
    if (groups.length < 2) continue;
    const parts = groups.map((g) => ({ size: Math.max(...g.map((b) => b[hi])) - Math.min(...g.map((b) => b[lo])), node: treeFromBoxes(g, t) }));
    return parts.every((q) => q.node) ? { split, parts } : null;
  }
  return null;
}

/** Joins every bin that the box touches into one, growing to whole bins; the others stay as they are. Null if that can't be laid out. */
export function joinBins(tree, box, w, d, t) {
  const bins = resolveTree(tree, w, d, t), { ids, ...b } = joinBox(bins, box);
  if (ids.length < 2) return tree;
  const kept = ids.map((id) => find(tree, id).node), first = kept.find((n) => n.label) ?? kept[0];
  const boxes = bins.filter((q) => !ids.includes(q.id)).map((q) => ({ x0: q.x - q.w / 2, x1: q.x + q.w / 2, y0: q.y - q.d / 2, y1: q.y + q.d / 2, node: copy(find(tree, q.id).node) }));
  const made = treeFromBoxes([...boxes, { ...b, node: copy(first) }], t);
  return made && cleanTree(made);
}

// ---- Gridfinity: bins [{ id, label, lid, c, r, cw, rh }] on squares; c, r is the front-left square. ----
export function cleanGrid({ cols, rows, bins }) {
  const used = new Set(), ids = new Set(), out = [];
  const free = (c, r, cw, rh) => { for (let i = c; i < c + cw; i++) for (let j = r; j < r + rh; j++) if (i >= cols || j >= rows || used.has(`${i},${j}`)) return false; return true; };
  const put = (b) => {
    for (let i = b.c; i < b.c + b.cw; i++) for (let j = b.r; j < b.r + b.rh; j++) used.add(`${i},${j}`);
    let id = typeof b.id === 'string' && b.id ? b.id : `g${b.c}-${b.r}`;
    while (ids.has(id)) id = newId();
    ids.add(id);
    out.push({ id, label: String(b.label ?? '').slice(0, 80), lid: b.lid !== false, c: b.c, r: b.r, cw: b.cw, rh: b.rh });
  };
  for (const b of Array.isArray(bins) ? bins : []) {
    const [c, r, cw, rh] = [b?.c, b?.r, b?.cw, b?.rh].map((v) => Math.round(+v));
    if (c >= 0 && r >= 0 && cw >= 1 && rh >= 1 && free(c, r, cw, rh)) put({ ...b, c, r, cw, rh });
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (free(c, r, 1, 1)) put({ c, r, cw: 1, rh: 1 });
  return out;
}

/** Joins every bin that touches the box of squares from (c0, r0) to (c1, r1) into one, growing to whole bins. */
export function mergeGrid(grid, c0, r0, c1, r1) {
  let [a, b, c, d] = [Math.min(c0, c1), Math.min(r0, r1), Math.max(c0, c1), Math.max(r0, r1)], hit = [], n = -1;
  while (n !== hit.length) {
    n = hit.length;
    hit = grid.bins.filter((q) => q.c <= c && q.c + q.cw > a && q.r <= d && q.r + q.rh > b);
    for (const q of hit) { a = Math.min(a, q.c); b = Math.min(b, q.r); c = Math.max(c, q.c + q.cw - 1); d = Math.max(d, q.r + q.rh - 1); }
  }
  const first = hit.find((q) => q.label) ?? hit[0];
  return cleanGrid({ ...grid, bins: [...grid.bins.filter((q) => !hit.includes(q)), { ...first, c: a, r: b, cw: c - a + 1, rh: d - b + 1 }] });
}

export const splitGrid = (grid, id) => cleanGrid({ ...grid, bins: grid.bins.flatMap((q) => (q.id === id ? [{ ...q, cw: 1, rh: 1 }] : [q])) });

export function resolveGrid(grid, t) {
  const P = 42, g = 0.25;
  return grid.bins.map((b) => ({
    id: b.id, label: b.label, lid: b.lid, unit: { c: b.c, r: b.r, cw: b.cw, rh: b.rh },
    x: (b.c + b.cw / 2 - grid.cols / 2) * P, y: (b.r + b.rh / 2 - grid.rows / 2) * P,
    w: b.cw * P - 2 * g - 2 * t, d: b.rh * P - 2 * g - 2 * t, round: [true, true, true, true],
  }));
}
