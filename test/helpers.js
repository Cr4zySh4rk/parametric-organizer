// Shared by the organizer and text tests.
import { readFileSync } from 'node:fs';
import { makeKernel } from '../src/core/kernel.js';
import { makeText } from '../src/core/text.js';
import { normalize, resolve, FONTS } from '../src/core/params.js';
import { buildOrganizer } from '../src/core/organizer.js';

const file = (path) => { const b = readFileSync(new URL(path, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
export const fonts = Object.fromEntries(FONTS.map((f) => {
  const slug = f.toLowerCase().replaceAll(' ', '-');
  return [f, { regular: file(`../assets/fonts/${slug}-400.ttf`), bold: file(`../assets/fonts/${slug}-700.ttf`) }];
}));

export async function setup() {
  const k = await makeKernel(), text = makeText(k, fonts);
  const build = (raw) => { const p = normalize(raw), content = resolve(p); return { p, content, parts: buildOrganizer(k, p, content, text) }; };
  return { k, text, build };
}

/** A binary STL as a solid. */
export function stl(k, path) {
  const v = new DataView(file(path)), n = v.getUint32(80, true), seen = new Map(), pos = [], tri = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) {
      const q = [0, 4, 8].map((o) => v.getFloat32(84 + i * 50 + 12 + j * 12 + o, true)), key = q.map((x) => Math.round(x * 1e4)).join();
      if (!seen.has(key)) { seen.set(key, pos.length / 3); pos.push(...q); }
      tri.push(seen.get(key));
    }
  }
  const mesh = new k.M.Mesh({ numProp: 3, vertProperties: new Float32Array(pos), triVerts: new Uint32Array(tri) });
  mesh.merge();
  return new k.Manifold(mesh);
}
