// The 3D preview: the assembled model closed, open, exploded, or laid out on its print plates.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function makeView(canvas, names) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 1, 8000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, canvas);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x777370, 1.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5), fill = new THREE.DirectionalLight(0xffffff, 0.5);
  sun.position.set(-0.4, -0.8, 1); fill.position.set(1, 0.4, 0.3);
  scene.add(sun, fill);
  const root = new THREE.Group(), beds = new THREE.Group();
  scene.add(root, beds);

  const dark = matchMedia('(prefers-color-scheme: dark)');
  const edges = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 });
  const bed = new THREE.MeshBasicMaterial(), bedLine = new THREE.LineBasicMaterial();
  const theme = () => { bed.color.set(dark.matches ? 0x222427 : 0xf6f5f2); bedLine.color.set(dark.matches ? 0x5b5e65 : 0xa9a69e); edges.opacity = dark.matches ? 0.4 : 0.28; queue(); };

  let model = null, mode = 'closed', caseLid = 'solid', colors = {}, groups = [], frame = 0, anim = 0, signature = '';

  function render() {
    frame = 0;
    if (anim) {
      const t = Math.min(1, (performance.now() - anim) / 260), e = 1 - (1 - t) ** 3;
      for (const g of groups) {
        g.position.lerpVectors(g.userData.from.p, g.userData.to.p, e);
        g.quaternion.slerpQuaternions(g.userData.from.q, g.userData.to.q, e);
      }
      if (t < 1) queue(); else anim = 0;
    }
    renderer.render(scene, camera);
    placeNames();
  }
  function queue() { if (!frame) frame = requestAnimationFrame(render); }
  controls.addEventListener('change', queue);

  function placeNames() {
    const w = canvas.clientWidth, h = canvas.clientHeight, v = new THREE.Vector3(), u = new THREE.Vector3();
    [...names.children].forEach((s, i) => {
      const { name, width } = beds.children[i].userData;
      v.copy(name).project(camera);
      u.copy(name).setX(name.x + width).project(camera);
      s.style.width = `${Math.abs(u.x - v.x) / 2 * w}px`;
      s.style.left = `${(v.x + 1) / 2 * w}px`;
      s.style.top = `${(1 - v.y) / 2 * h}px`;
    });
  }

  function geometry(body) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(body.vertices, 3));
    g.setIndex(new THREE.BufferAttribute(body.triangles, 1));
    const c = toCreasedNormals(g, Math.PI / 6);
    g.dispose();
    c.computeBoundingBox();
    return c;
  }

  function setModel(m) {
    for (const g of groups) for (const mesh of g.children) { mesh.geometry.dispose(); mesh.material.dispose(); mesh.children[0]?.geometry.dispose(); }
    root.clear();
    model = m;
    groups = m.parts.map((part) => {
      const g = new THREE.Group();
      g.userData.part = part;
      for (const body of part.bodies) {
        if (!body.triangles.length) continue;
        const mesh = new THREE.Mesh(geometry(body), new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
        mesh.userData.slot = body.slot;
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 30), edges));
        g.add(mesh);
      }
      root.add(g);
      return g;
    });
    paint();
    layout(false);
    // keep the person's viewpoint unless the model's size changes
    const next = key(extent());
    if (next !== signature) fit(signature.split('|')[0] !== mode);
    queue();
  }
  const key = (box) => `${mode}|${box.getSize(new THREE.Vector3()).toArray().map((v) => Math.round(v / 4)).join()}`;

  function paint() {
    for (const g of groups) for (const mesh of g.children) {
      mesh.material.color.set(colors[mesh.userData.slot] ?? '#888888');
      const isLid = g.userData.part.kind === 'caseLid' && mode === 'closed', see = isLid && caseLid === 'see';
      mesh.visible = !(isLid && caseLid === 'hidden');
      mesh.material.transparent = see;
      mesh.material.opacity = see ? 0.25 : 1;
      mesh.material.depthWrite = !see;
      mesh.material.needsUpdate = true;
    }
    queue();
  }

  /** Where each part sits in the current mode. */
  function poses() {
    const out = groups.map(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() }));
    beds.clear(); names.replaceChildren();
    if (!model) return out;
    const hasCase = model.parts.some((q) => q.kind === 'caseBase'), loose = model.parts.some((q) => q.kind === 'bin');
    if (mode === 'open') groups.forEach((g, i) => {
      const j = g.userData.part.joint;
      if (!j) return;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...j.axis).normalize(), THREE.MathUtils.degToRad(j.open)), o = new THREE.Vector3(...j.origin);
      out[i].q.copy(q);
      out[i].p.copy(o).sub(o.clone().applyQuaternion(q));
    });
    if (mode === 'exploded') {
      const size = new THREE.Box3();
      for (const g of groups) for (const m of g.children) size.union(m.geometry.boundingBox);
      const H = size.max.z - size.min.z, gap = Math.max(18, H * 0.55), lift = hasCase ? gap * 1.6 : 0;
      groups.forEach((g, i) => {
        const k = g.userData.part.kind, p = out[i].p;
        if (k === 'organizer' || k === 'bin') p.z = lift;
        if (k === 'lid') p.z = lift + gap;
        if (k === 'caseLid') p.z = lift + gap * 3.3;
        if (k === 'lever') { p.y = -34; p.z = gap; }
        if (k === 'hook') { p.y = -18; p.z = gap; }
        if (loose && (k === 'bin' || k === 'lid')) {
          // spread loose bins apart so each reads as its own part
          const c = new THREE.Box3();
          for (const m of g.children) c.union(m.geometry.boundingBox);
          const mid = c.getCenter(new THREE.Vector3());
          p.x = mid.x * 0.18; p.y = mid.y * 0.18;
        }
      });
    }
    if (mode === 'plates') layPlates(out);
    return out;
  }

  function layPlates(out) {
    const S = model.plate.size, step = S * 1.13, n = model.plates.length;
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const across = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * aspect)) || 1));
    const placed = new Set();
    model.plates.forEach((plate, i) => {
      const col = i % across, row = Math.floor(i / across), cx = (col - (across - 1) / 2) * step, cy = -row * S * 1.26;
      const square = new THREE.Mesh(new THREE.PlaneGeometry(S, S), bed);
      square.position.set(cx, cy, -0.3);
      square.add(new THREE.LineSegments(new THREE.EdgesGeometry(square.geometry), bedLine));
      square.userData = { name: new THREE.Vector3(cx, cy - S / 2 - 3, 0), width: S };
      beds.add(square);
      const label = document.createElement('span');
      label.textContent = `${i + 1}. ${plate.name}`;
      names.append(label);
      for (const item of plate.items) {
        const at = groups.findIndex((g) => g.userData.part.id === item.partId);
        if (at < 0) continue;
        placed.add(at);
        place(out[at], groups[at], item, cx - S / 2, cy - S / 2);
      }
    });
    groups.forEach((g, i) => { if (!placed.has(i)) out[i].p.set(0, 0, -1e5); });
  }

  /** item.x, item.y: the middle of the footprint, measured from the plate's front-left corner. */
  function place(pose, group, item, x0, y0) {
    const bedM = new THREE.Matrix4().fromArray(group.userData.part.toBed);
    const m = new THREE.Matrix4().makeRotationZ(item.turn ? Math.PI / 2 : 0).multiply(bedM);
    const box = new THREE.Box3();
    for (const mesh of group.children) box.union(mesh.geometry.boundingBox.clone().applyMatrix4(m));
    const mid = box.getCenter(new THREE.Vector3());
    m.premultiply(new THREE.Matrix4().makeTranslation(x0 + item.x - mid.x, y0 + item.y - mid.y, 0));
    m.decompose(pose.p, pose.q, new THREE.Vector3());
  }

  function layout(animate) {
    const to = poses();
    anim = 0;
    groups.forEach((g, i) => {
      g.userData.from = { p: g.position.clone(), q: g.quaternion.clone() };
      g.userData.to = to[i];
      if (!animate) { g.position.copy(to[i].p); g.quaternion.copy(to[i].q); }
    });
    if (animate) anim = performance.now();
    queue();
  }

  function extent() {
    const box = new THREE.Box3(), m = new THREE.Matrix4();
    for (const g of groups) {
      const to = g.userData.to;
      if (!to || to.p.z < -1e4) continue;
      m.compose(to.p, to.q, new THREE.Vector3(1, 1, 1));
      for (const mesh of g.children) box.union(mesh.geometry.boundingBox.clone().applyMatrix4(m));
    }
    for (const b of beds.children) box.expandByObject(b);
    return box;
  }

  function fit(turn = true) {
    const box = extent();
    if (box.isEmpty()) return;
    const mid = box.getCenter(new THREE.Vector3());
    signature = key(box);
    // a long lens over the plates, so that tall parts do not seem to hang over the edges
    camera.fov = mode === 'plates' ? 6 : 30;
    const dir = turn
      ? new THREE.Vector3(...(mode === 'plates' ? [0, -0.001, 1] : [-0.5, -0.78, 0.62])).normalize()
      : camera.position.clone().sub(controls.target).normalize();
    // distance at which all eight corners of the box are inside the frame
    const fwd = dir.clone().negate(), right = fwd.clone().cross(camera.up).normalize(), up = right.clone().cross(fwd);
    const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), tx = ty * camera.aspect;
    let dist = 0;
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(mid);
      dist = Math.max(dist, Math.abs(c.dot(right)) / tx - c.dot(fwd), Math.abs(c.dot(up)) / ty - c.dot(fwd));
    }
    controls.target.copy(mid);
    camera.position.copy(mid).addScaledVector(dir, dist * 1.14);
    camera.near = dist / 20;
    camera.far = dist * 6;
    camera.updateProjectionMatrix();
    controls.update();
    queue();
  }

  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (model) { if (mode === 'plates') layout(false); fit(false); }
    render();
  }).observe(canvas);
  dark.addEventListener('change', theme);
  theme();

  return {
    setModel,
    setColors(c) { colors = c; paint(); },
    setCaseLid(v) { caseLid = v; paint(); },
    setMode(v) {
      mode = v; paint();
      layout(v !== 'plates' && !matchMedia('(prefers-reduced-motion: reduce)').matches);
      fit(true);
    },
    fit: () => fit(true),
  };
}
