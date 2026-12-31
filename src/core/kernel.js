// Thin helpers over Manifold. All sizes are mm, Z is up.
import Module from 'manifold-3d';

let compiled = null;
/**
 * A fresh kernel. Each build gets its own, so dropping it frees every solid it made; nothing needs .delete().
 * Pass the .wasm bytes in the browser; Node finds the file by itself.
 */
export async function makeKernel(wasmBinary) {
  compiled ??= wasmBinary ? await WebAssembly.compile(wasmBinary) : null;
  const M = await Module(compiled ? {
    locateFile: (x) => x,
    instantiateWasm: (imports, done) => { WebAssembly.instantiate(compiled, imports).then((i) => done(i, compiled)); return {}; },
  } : {});
  M.setup();
  return kernel(M);
}

function kernel(M) {
  const { Manifold, CrossSection } = M;
  const k = {
    M, Manifold, CrossSection,
    /** 2D polygon from [x, y] points, wound either way. */
    poly(pts) {
      const a = pts.reduce((s, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return s + x * v - u * y; }, 0);
      return new CrossSection([a < 0 ? [...pts].reverse() : pts]);
    },
    rect: (w, d, x = 0, y = 0) => CrossSection.square([w, d], true).translate([x, y]),
    /** Rounded rectangle. r is one radius or [front-left, front-right, back-right, back-left]; front is -Y. */
    rrect(w, d, r = 0, x = 0, y = 0) {
      const rs = (Array.isArray(r) ? r : [r, r, r, r]).map((v) => Math.max(0, Math.min(v, w / 2, d / 2)));
      const at = [[-1, -1], [1, -1], [1, 1], [-1, 1]], pts = [];
      rs.forEach((q, i) => {
        const cx = at[i][0] * (w / 2 - q), cy = at[i][1] * (d / 2 - q), a0 = Math.PI * (1 + i / 2);
        const n = q < 0.01 ? 0 : 12;
        for (let j = 0; j <= n; j++) { const a = a0 + (n ? j / n : 0) * Math.PI / 2; pts.push(q < 0.01 ? [cx, cy] : [cx + q * Math.cos(a), cy + q * Math.sin(a)]); }
      });
      return new CrossSection([pts]).translate([x, y]);
    },
    circle: (d, x = 0, y = 0, n = 48) => CrossSection.circle(d / 2, n).translate([x, y]),
    /** Extrude a plan upward from z. */
    up: (cs, h, z = 0) => cs.extrude(h).translate([0, 0, z]),
    /** Extrude an (x, z) outline along Y, from y0 to y1. */
    alongY: (cs, y0, y1) => cs.extrude(y1 - y0).rotate([90, 0, 0]).translate([0, y1, 0]),
    /** Extrude a (y, z) outline along X, from x0 to x1. */
    alongX: (cs, x0, x1) => cs.extrude(x1 - x0).rotate([90, 0, 90]).translate([x0, 0, 0]),
    /** Convex solid through stacked convex plans: [[plan, z], ...]. Straight bevels and tapers. */
    stack(list) {
      const pts = [];
      for (const [cs, z] of list) for (const c of cs.toPolygons()) for (const [x, y] of c) pts.push([x, y, z]);
      return Manifold.hull(pts);
    },
    union: (list) => { const l = list.filter(Boolean); return l.length ? Manifold.union(l) : null; },
    box: (x0, y0, z0, x1, y1, z1) => Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0]),
    /** Plain mesh, for other threads and files. */
    mesh(solid) {
      const m = solid.getMesh(), n = m.numProp, v = new Float32Array(m.vertProperties.length / n * 3);
      for (let i = 0, j = 0; i < m.vertProperties.length; i += n) { v[j++] = m.vertProperties[i]; v[j++] = m.vertProperties[i + 1]; v[j++] = m.vertProperties[i + 2]; }
      return { vertices: v, triangles: new Uint32Array(m.triVerts) };
    },
  };
  return k;
}
