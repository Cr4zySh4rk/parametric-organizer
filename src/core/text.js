// Labels: text to outlines that fit a flat area, then into a face that is printed face down.
import * as opentype from 'opentype.js/dist/opentype.mjs';

const MAX_CAP = 12, MIN_CAP = 2.4;  // capital height, mm
const MIN_STROKE = 0.45;            // thinner lines than this don't print clearly
const LINE_GAP = 0.45;              // between two lines, as a share of the capital height
const INLAY = 0.4;                  // color under an engraved cut
const SKIN = 0.6;                   // what must be left of the face under the deepest cut
const PANEL = 1.2;                  // embossed: sunk panel around the letters
export const DEFAULT_FONT = 'DejaVu Sans';

/** Points along a font path, with y turned up. */
function flatten(path) {
  const out = [];
  let c = [], x = 0, y = 0;
  const end = () => { if (c.length > 2) out.push(c); c = []; };
  for (const q of path.commands) {
    if (q.type === 'M') { end(); c = [[q.x, -q.y]]; }
    else if (q.type === 'L') c.push([q.x, -q.y]);
    else if (q.type === 'Q') for (let i = 1; i <= 8; i++) { const t = i / 8, a = 1 - t; c.push([a * a * x + 2 * a * t * q.x1 + t * t * q.x, -(a * a * y + 2 * a * t * q.y1 + t * t * q.y)]); }
    else if (q.type === 'C') for (let i = 1; i <= 12; i++) { const t = i / 12, a = 1 - t; c.push([a * a * a * x + 3 * a * a * t * q.x1 + 3 * a * t * t * q.x2 + t * t * t * q.x, -(a * a * a * y + 3 * a * a * t * q.y1 + 3 * a * t * t * q.y2 + t * t * t * q.y)]); }
    else end();
    if (q.type !== 'Z') { x = q.x; y = q.y; }
  }
  end();
  return out;
}
const area = (c) => c.reduce((s, [x, y], i) => { const [u, v] = c[(i + 1) % c.length]; return s + x * v - u * y; }, 0) / 2;
const bounds = (cs) => { const b = [1 / 0, 1 / 0, -1 / 0, -1 / 0]; for (const c of cs) for (const [x, y] of c) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; };
const move = (cs, dx, dy, s = 1) => cs.map((c) => c.map(([x, y]) => [x * s + dx, y * s + dy]));

export function makeText(k, fonts) {
  const parsed = new Map(), plans = new Map();
  const load = (family, bold) => {
    const key = `${family}|${bold}`;
    if (!parsed.has(key)) parsed.set(key, opentype.parse(fonts[family][bold && fonts[family].bold ? 'bold' : 'regular']));
    return parsed.get(key);
  };

  /** One line as clean outlines with capitals 1 high. Fonts disagree on which way outlines run, so each glyph is turned to match. */
  function lineShape(line, font) {
    const cap = -font.getPath('H', 0, 0, 1000).getBoundingBox().y1 || 700, contours = [];
    for (const p of font.getPaths(line, 0, 0, 1000)) {
      const cs = flatten(p), back = cs.reduce((s, c) => s + area(c), 0) < 0;
      for (const c of cs) { const q = c.map(([x, y]) => [x / cap, y / cap]); contours.push(back ? q.reverse() : q); }
    }
    return contours.length ? new k.CrossSection(contours).toPolygons() : [];
  }

  /** Lines stacked and centered, with the largest capital height at which they fit w x d. */
  function stacked(lines, font, w, d) {
    const all = [];
    lines.forEach((line, i) => { const s = lineShape(line, font); if (!s.length) return; const b = bounds(s); all.push(...move(s, -(b[0] + b[2]) / 2, -i * (1 + LINE_GAP))); });
    if (!all.length) return null;
    const b = bounds(all);
    return { shape: move(all, -(b[0] + b[2]) / 2, -(b[1] + b[3]) / 2), fits: Math.min(w / (b[2] - b[0]), d / (b[3] - b[1])) };
  }

  /** True if hardly any of the label is thinner than MIN_STROKE. */
  const strokeOk = (cs) => cs.subtract(cs.offset(-MIN_STROKE / 2).offset(MIN_STROKE / 2 * 1.02 + 0.08)).area() < 0.04 * cs.area();

  function plan(label, { w, d, size = null, font = DEFAULT_FONT, bold = true }) {
    const lines = String(label ?? '').split('\n').map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
    const none = { shape: null, mm: 0, warn: '' };
    if (!lines.length || !(w > 0 && d > 0)) return none;
    const key = JSON.stringify([lines, w, d, size, font, bold]);
    if (plans.has(key)) return plans.get(key);
    const warn = [], family = fonts[font] ? font : DEFAULT_FONT;
    if (family !== font) warn.push(`The font ${font} is missing, so ${family} is used.`);
    const face = load(family, bold);
    const missing = [...new Set(lines.join(''))].filter((c) => c !== ' ' && !face.charToGlyphIndex(c));
    if (missing.length) warn.push(`${family} has no ${missing.join(' ')}, so choose another font.`);
    // one line may also break into two at any space
    const options = [lines];
    if (lines.length === 1) { const words = lines[0].split(' '); for (let i = 1; i < words.length; i++) options.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]); }
    const laid = options.map((o) => stacked(o, face, w, d)).filter(Boolean);
    let result = { ...none, warn: warn.join(' ') };
    if (laid.length) {
      const height = (x) => Math.min(x.fits, size || MAX_CAP);
      const best = laid.reduce((a, b) => (height(b) > height(a) + 1e-9 ? b : a)), mm = height(best);
      const shape = new k.CrossSection(move(best.shape, 0, 0, mm)).simplify(0.005);
      if (size && mm < size - 0.001) warn.push(`${size} mm does not fit, so the letters are ${mm.toFixed(1)} mm. Use fewer letters or two lines.`);
      if (mm < MIN_CAP) warn.push('Too small to print clearly. Use fewer letters.');
      else if (!strokeOk(shape)) warn.push('The strokes are too thin to print clearly. Try Bold, a larger size or another font.');
      result = { shape, mm, warn: warn.join(' ') };
    }
    if (plans.size > 600) plans.clear();
    plans.set(key, result);
    return result;
  }

  const prism = (cs, z0, z1) => k.up(cs, z1 - z0, z0);

  /**
   * Puts a planned label into the flat face at z = top, read from above; nothing ends up over `top`.
   * Returns { solid, inlay, warn }: inlay is the second color's body, or null.
   */
  function apply(_k, solid, plan, { x = 0, y = 0, top, turn = 0, style = 'embedded', depth = 0.6, color = true }) {
    if (!plan?.shape) return { solid, inlay: null, warn: '' };
    const warn = [];
    if (style === 'embedded' && !color) { style = 'engraved'; warn.push('Flush text needs a second color, so it is engraved.'); }
    const letters = plan.shape.rotate(turn).translate([x, y]);
    let footprint = letters;
    if (style === 'embossed') {
      const b = letters.bounds(), w = b.max[0] - b.min[0] + 2 * PANEL, d = b.max[1] - b.min[1] + 2 * PANEL;
      footprint = k.rrect(w, d, PANEL, (b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2);
    }
    // the face must keep SKIN under the deepest cut, so measure what is there and go shallower if needed
    const under = style === 'engraved' && color ? INLAY : 0;
    const solidUnder = (cut) => solid.intersect(prism(footprint, top - cut - SKIN, top - cut)).volume() > 0.995 * footprint.area() * SKIN;
    let deep = depth;
    while (deep >= 0.2 - 1e-9 && !solidUnder(deep + under)) deep = Math.round((deep - 0.1) * 100) / 100;
    if (deep < 0.2 - 1e-9) return { solid, inlay: null, warn: 'The face is too thin for text here.' };
    if (deep < depth) warn.push(`The text is ${deep} mm deep, as the face is thin.`);
    const floor = top - deep, open = (cs) => solid.subtract(prism(cs, floor, top + 1));

    let out, inlay = null;
    if (style === 'embossed') {
      if (color) { inlay = solid.intersect(prism(letters, floor, top)); out = open(footprint); }
      else out = solid.subtract(prism(footprint, floor, top + 1).subtract(prism(letters, floor - 0.1, top + 1.1)));
    } else if (style === 'engraved') {
      out = open(letters);
      if (color) { const band = prism(letters, floor - INLAY, floor); inlay = solid.intersect(band); out = out.subtract(band); }
    } else {
      inlay = solid.intersect(prism(letters, floor, top));
      out = open(letters);
    }
    return { solid: out, inlay, warn: warn.join(' ') };
  }

  return { plan, apply };
}
