// The settings, their history, and where they are kept (localStorage, a .json file, the address hash).
import { deflateSync, inflateSync, strToU8, strFromU8 } from 'fflate';
import { normalize, DEFAULTS } from '../core/params.js';

const KEY = 'parametric-organizer';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function toHash(p) {
  const bytes = deflateSync(strToU8(JSON.stringify(p)));
  return `#s=${btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}`;
}
export function fromHash(hash) {
  const m = /^#s=([\w-]+)$/.exec(hash);
  if (!m) return null;
  try {
    const bin = atob(m[1].replaceAll('-', '+').replaceAll('_', '/'));
    return normalize(JSON.parse(strFromU8(inflateSync(Uint8Array.from(bin, (c) => c.charCodeAt(0))))));
  } catch { return null; }
}

function saved() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
/** A shared link wins over the saved settings once; the hash is then dropped so later edits survive a reload. */
function clearHash() {
  if (!location.hash) return;
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* stays in the bar */ }
}

export function makeStore(onChange) {
  const shared = fromHash(location.hash), past = [], future = [];
  let state = shared ?? normalize(saved() ?? DEFAULTS), tag = null, tagAt = 0;
  // the settings that a shared link replaced can be brought back with undo
  if (shared && saved()) { const old = normalize(saved()); if (!same(old, shared)) past.push(old); }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private window */ } };
  const changed = () => { keep(); clearHash(); onChange(state); };
  if (shared) { keep(); clearHash(); }
  return {
    get p() { return state; },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    /** Applies new settings. Calls with the same `group` in quick succession (typing, dragging) are one undo step. */
    set(next, group = null, held = false) {
      const n = normalize(next);
      if (same(n, state)) return false;
      const joined = group && group === tag && (held || Date.now() - tagAt < 1200);
      if (!joined) { past.push(state); if (past.length > 200) past.shift(); }
      tag = group; tagAt = Date.now(); future.length = 0; state = n;
      changed();
      return true;
    },
    edit(fn, group, held) { const d = structuredClone(state); fn(d); return this.set(d, group, held); },
    /** Ends a group, so the next change is its own undo step. */
    seal() { tag = null; },
    undo() { if (past.length) { future.push(state); state = past.pop(); tag = null; changed(); } },
    redo() { if (future.length) { past.push(state); state = future.pop(); tag = null; changed(); } },
  };
}
