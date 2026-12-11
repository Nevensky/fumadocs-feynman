// The diagram model shared by the DSL parser and the templates. Coordinates are in diagram units with y
// pointing up; one unit is `unit` px (40 by default). The main line of a diagram sits on y = 0, which is
// the height at which the operators of an equation are set.

// ---------- line styles ----------
// pattern: solid | dash | dot | wave | zigzag | coil ; double: two parallel strokes ; heavy: thick stroke
export const LINE_STYLES = {
  fermion: { pattern: 'solid', color: 'electron', arrow: true },
  fermion2: { pattern: 'solid', color: 'electron', arrow: true, double: true },
  phonon: { pattern: 'zigzag', color: 'phonon' },
  phonon2: { pattern: 'zigzag', color: 'phonon', heavy: true },
  photon: { pattern: 'wave', color: 'photon' },
  photon2: { pattern: 'wave', color: 'photon', heavy: true },
  coulomb: { pattern: 'dash', color: 'photon' },
  screened: { pattern: 'dash', color: 'photon', double: true },
  field: { pattern: 'wave', color: 'photon', underlay: 'dash' },
  field2: { pattern: 'wave', color: 'photon', underlay: 'dash', heavy: true },
  gluon: { pattern: 'coil', color: 'c5' },
  gluon2: { pattern: 'coil', color: 'c5', heavy: true },
  scalar: { pattern: 'dash', color: 'ink' },
  scalar2: { pattern: 'dash', color: 'ink', double: true },
  ghost: { pattern: 'dot', color: 'ink', arrow: true },
  plain: { pattern: 'solid', color: 'ink' },
  plain2: { pattern: 'solid', color: 'ink', double: true },
  boson: { pattern: 'wave', color: 'ink' },
  boson2: { pattern: 'wave', color: 'ink', heavy: true },
  impurity: { pattern: 'dash', color: 'muted', marker: 'cross' }
};
export const STYLE_ALIASES = { electron: 'fermion', electron2: 'fermion2', hole: 'fermion', higgs: 'scalar', interaction: 'coulomb' };
const DRESSED = { fermion: 'fermion2', phonon: 'phonon2', photon: 'photon2', coulomb: 'screened', field: 'field2', gluon: 'gluon2', scalar: 'scalar2', plain: 'plain2', boson: 'boson2' };
const BARE = Object.fromEntries(Object.entries(DRESSED).map(([k, v]) => [v, k]));

export const dressedOf = (s) => DRESSED[STYLE_ALIASES[s] || s] || s;
export const bareOf = (s) => BARE[STYLE_ALIASES[s] || s] || s;

// ---------- vertex shapes ----------
// size: px for the small glyphs, units (u) for blobs, boxes and triangles
export const SHAPES = {
  dot: { kind: 'dot', r: 3, color: 'ink' },
  // the density ρ in green, the current j in teal
  charge: { kind: 'dot', r: 3.4, color: 'charge' },
  current: { kind: 'dot', r: 3.6, color: 'c4' },
  // couplings: electron-phonon g in a pale yellow of its own; dipole d·E (rose) and spin σ·B (violet) in their particle's hue
  eph: { kind: 'dot', r: 3.6, color: 'eph' },
  dipole: { kind: 'dot', r: 3.6, color: 'photon' },
  spin: { kind: 'dot', r: 3.6, color: 'c5' },
  none: { kind: 'none', r: 0 },
  point: { kind: 'none', r: 0 },
  disk: { kind: 'disk', r: 6.5, color: 'muted', trim: true },
  hatched: { kind: 'hatched', r: 8, color: 'muted', trim: true },
  open: { kind: 'open', r: 4.5, color: 'ink', trim: true },
  cross: { kind: 'cross', r: 4.5, color: 'ink' },
  otimes: { kind: 'otimes', r: 6.5, color: 'ink', trim: true },
  square: { kind: 'square', r: 3.4, color: 'ink' },
  blob: { kind: 'blob', ru: 0.42, color: 'muted', trim: true },
  bubble: { kind: 'blob', ru: 0.42, color: 'electron', trim: true },
  box: { kind: 'box', wu: 0.9, hu: 1.3, color: 'muted', trim: true },
  triangle: { kind: 'tri', ru: 0.46, color: 'muted', trim: true },
  // a response function χ between two points: a lens, upright unless dir=right or left; w and h are its width and
  // height on the page, as for a box (by default wu thick and hu long, tip to tip)
  lens: { kind: 'lens', wu: 0.8, hu: 1.4, color: 'electron', trim: true }
};

/** Endpoint spec: 'a', 'a.nw', [x, y] (absolute, units) or { rel: [dx, dy] } (relative to the other end). */
export function endpoint(e) {
  if (Array.isArray(e)) return { at: e };
  if (e && typeof e === 'object') return e;
  const s = String(e);
  const k = s.indexOf('.');
  return k > 0 ? { node: s.slice(0, k), anchor: s.slice(k + 1) } : { node: s };
}

/**
 * A line name without its trailing number groups, before an optional -leg: G2 → G, W0_2 → W, top0_1 → top,
 * line2_3 → line, in2-leg → in-leg, in2-leg1 → in-leg. A name without numbers is its own stem.
 */
export function stemOf(name) {
  const m = /^(.*?)(\d+(?:_\d+)*)?(-leg)?(\d+)?$/.exec(String(name));
  if (!m) return name;
  const base = m[1] || name, leg = m[3] || '';
  return m[2] || m[4] ? `${base}${leg}` : name;
}

export class Term {
  constructor() {
    this.nodes = new Map();
    this.edges = [];
    this.texts = [];
    this.caption = null;
    this.title = null; // set by templates: used for the aria description
    this._anon = 0;
    // other names for vertices: a template calls its outer vertices in and out and keeps their earlier names
    // (a and b, a0 and b2, …) here, mapped to the vertex they stand for
    this.aliases = new Map();
  }
  /** Add a vertex. shape: a key of SHAPES. opts: { label, pos, color, r, w, h, dir, faint } */
  node(name, x, y, shape = 'dot', opts = {}) {
    this.nodes.set(name, { name, x, y, shape, opts });
    return name;
  }
  /** A vertex by its name, or by an alias of it; undefined when there is none. */
  vertex(name) {
    return this.nodes.get(name) ?? this.nodes.get(this.aliases.get(name));
  }
  /** An invisible point (ends of external legs). Its name starts with '#', which the language cannot write. */
  pt(x, y) {
    const name = `#p${this._anon++}`;
    this.nodes.set(name, { name, x, y, shape: 'none', opts: {}, anon: true });
    return name;
  }
  /**
   * Add a line. opts.arrow: 'fwd' (from -> to), 'back' (to -> from) or 'none'; left out, fermion-like
   * styles get 'fwd' and the others none.
   * opts: { arrow, label, side, dist, pos, bend, loop, dir, size, cw, mom, momside, momdir, mompos, color, width, amp, wl, faint, dressed, bare }
   */
  edge(from, to, style = 'fermion', opts = {}, name = null) {
    // a line's name lives beside its options, so that a shared options object can never carry one name to two lines
    const e = { from: endpoint(from), to: endpoint(to), style, opts: { ...opts } };
    if (name) e.name = name;
    this.edges.push(e);
    return this;
  }
  /** The lines of the term named `name`, or, when none is, those whose stem is `name` (G for G1, G2; W for W0_2). */
  lines(name) {
    const exact = this.edges.filter((e) => e.name === name);
    if (exact.length) return exact;
    // the pieces of one numbered line or bubble: line2 for line2_1, line2_2; top0 for top0_1; in2-leg for in2-leg1
    const esc = String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const piece = new RegExp(/-leg$/.test(name) ? `^${esc}\\d+$` : `^${esc}(?:_\\d+)+$`);
    const pieces = this.edges.filter((e) => e.name && piece.test(e.name));
    return pieces.length ? pieces : this.edges.filter((e) => e.name && stemOf(e.name) === name);
  }
  text(str, x, y, opts = {}) {
    this.texts.push({ text: str, x, y, opts });
    return this;
  }
}

/** An equation: terms joined by operators. ops[i] is set before terms[i] ('' for none). */
export class Equation {
  constructor() { this.terms = []; this.ops = []; this.title = null; }
  add(op, term) { this.ops.push(op || ''); this.terms.push(term); return this; }
}

/** Placeholder term drawn as an ellipsis (⋯). */
export const ELLIPSIS = { ellipsis: true };
