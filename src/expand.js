// Expand a ```feynman block into plain statements: every vertex, line and text that its templates stand for,
// written out by hand. render(expand(source)) draws the same picture as render(source) (with grid, the copy's names
// lack the other names a template keeps for a vertex, which the language cannot write), so the result is a starting
// point for a diagram that no template quite covers.
//
//   expand('fock')  ->  'in at (0, 0)\nout at (2.8, 0)\n(-0.575, 0) -- in fermion\n...'

import { parse } from './parse.js';
import { SHAPES } from './model.js';
import { resolveStyle, renderTerm, dirVec } from './render.js';

// numbers as the language reads them: no exponents, at most four decimals, no -0
const plain = (x) => {
  const s = String(Math.abs(x)), [m, ex] = s.split('e'), sign = x < 0 ? '-' : '';
  if (ex === undefined) return sign + s;
  const [i, d = ''] = m.split('.'), e = +ex;
  return sign + (e < 0 ? `0.${'0'.repeat(-e - 1)}${i}${d}` : `${i}${d.slice(0, e).padEnd(e, '0')}${d.length > e ? `.${d.slice(e)}` : ''}`);
};
const num = (v) => {
  const x = +v, r = Math.abs(x) < 1e11 ? Math.round(x * 1e4) / 1e4 : x;
  return Object.is(r, -0) || Math.abs(r) < 1e-9 ? '0' : plain(r);
};
// a value or a place its author gave keeps its digits where four decimals would change it: an arc's radius goes as
// 1/bend, a wave's count follows its length, and a bend= or size= too small for four decimals would read back as 0, a
// straight line or the default size. A template's own numbers have four (q4 in templates.js), and float noise about them
// is no digit
const optNum = (v) => {
  const x = +v;
  if (!isFinite(x) || Math.abs(x - Math.round(x * 1e4) / 1e4) <= 1e-9 * Math.max(1, Math.abs(x)) && Math.round(x * 1e4) !== 0) return num(v);
  return x ? plain(x) : '0';
};
// a coordinate an author gave keeps its digits too; one worked out (a leg's end) has four, and float noise is no digit
const coord = (v) => { const x = +(+v).toFixed(9); return Math.abs(x - Math.round(x * 1e4) / 1e4) <= 1e-9 ? num(x) : plain(x); };
const point = (x, y) => `(${coord(x)}, ${coord(y)})`;
const quote = (s) => `"${String(s).replace(/"/g, '\\"')}"`;
// a value that reads back as the same token: numbers and booleans bare, a plain word bare, any other text quoted
// (so that the text "0" or "true" stays text)
const value = (v) => (typeof v === 'number' ? optNum(v) : typeof v === 'boolean' ? String(v)
  : /^[A-Za-z_][\w-]*$/.test(String(v)) && v !== 'true' && v !== 'false' ? String(v) : quote(v));

// operators an equation line can start with; any other operator text is written op "..."
const BARE_OPS = new Set(['=', '+', '−', '-', '×', '·', '≈', '≃', '≡', '∝', '→', '⇒', ':=']);

const WAVY = new Set(['wave', 'zigzag', 'coil']);
const EDGE_FLAGS = ['dressed', 'bare', 'heavy', 'thin', 'faint', 'over', 'loop', 'cw'];
const EDGE_VALUES = ['bend', 'bulge', 'side', 'dist', 'pos', 'dir', 'size', 'mom', 'momside', 'momdir', 'mompos', 'color', 'width', 'amp', 'wl', 'dash', 'opacity', 'marker'];
const NODE_VALUES = ['pos', 'color', 'r', 'w', 'h', 'dir', 'size'];

function endpoint(term, ep) {
  if (ep.at) return point(ep.at[0], ep.at[1]);
  if (ep.rel) return `+${point(ep.rel[0], ep.rel[1])}`;
  // a vertex named through an alias (a template's earlier name for it, such as a for in) is written by its own name
  const name = term.nodes.has(ep.node) ? ep.node : term.aliases?.get(ep.node) ?? ep.node;
  const n = term.nodes.get(name);
  // points a template invents (the free ends of legs, the joints of a line) are written in place
  if (n && n.anon) return point(n.x, n.y);
  return ep.anchor ? `${name}.${ep.anchor}` : name;
}

// the options a vertex's shape reads: a vertex given another shape may keep some of its old one (w= and h= of a box)
const reads = (kind, k) => (k === 'w' || k === 'h' ? kind === 'box' || kind === 'lens' : k === 'r' ? kind !== 'box' && kind !== 'lens'
  : k === 'dir' ? kind === 'tri' || kind === 'lens' : k === 'color' ? kind !== 'none' : true);
// a vertex's options that are its shape's own anyway (a box's size and colour, a lens's as it lies, a triangle pointing
// right, a label's place: inside a blob, box, triangle or lens, below any other shape), and those of a label it does not
// have (pos=, size=), are left out
const ownOf = (shape, k, v, o = {}) => {
  const sh = SHAPES[shape] || {};
  // a lens lying down (dir= left or right, as the renderer reads it) is w long and h thick: hu by wu of its own
  const lying = sh.kind === 'lens' && Math.abs(dirVec(o.dir, 90)[0]) > 0.7;
  const inside = sh.kind === 'blob' || sh.kind === 'box' || sh.kind === 'tri' || sh.kind === 'lens';
  const down = () => { const [dx, dy] = dirVec(v, -90); return Math.abs(dx) < 1e-9 && Math.abs(dy - 1) < 1e-9; };
  return (k === 'w' && +v === (lying ? sh.hu : sh.wu)) || (k === 'h' && +v === (lying ? sh.wu : sh.hu)) || (k === 'color' && v === sh.color)
    || (k === 'dir' && ((sh.kind === 'tri' && (v === 'right' || v === 'e' || +v === 0)) || (sh.kind === 'lens' && !lying))) || (k === 'r' && sh.ru != null && +v === sh.ru)
    || (k === 'pos' && (inside ? v === 'center' : down()));
};
function vertexLine(n) {
  // a triangle of a template's mirror image that no dir= turns points left (render.js), which a vertex written by hand says
  const o0 = n.opts || {}, tri = SHAPES[n.shape]?.kind === 'tri';
  // (where the renderer falls back to the mirrored default, for no dir= or one it cannot read)
  const o = n.mirrored && tri && !isFinite(dirVec(o0.dir, NaN)[0]) ? { ...o0, dir: 'left' } : o0;
  const parts = [`${n.name} at ${point(n.x, n.y)}`];
  if (n.shape && n.shape !== 'dot') parts.push(n.shape);
  if (o.label) parts.push(quote(o.label));
  const kind = (SHAPES[n.shape || 'dot'] || {}).kind, inside = ['blob', 'box', 'tri', 'lens'].includes(kind) && (!o.pos || o.pos === 'center');
  for (const k of NODE_VALUES) {
    // (pos= and size= place and size a label outside the shape)
    if (o[k] == null || o[k] === '' || !reads(kind, k) || ownOf(n.shape || 'dot', k, o[k], o) || ((k === 'pos' || k === 'size') && !o.label) || (k === 'size' && inside)) continue;
    parts.push(`${k}=${value(o[k])}`);
  }
  if (o.faint && kind !== 'none') parts.push('faint');
  return parts.join(' ');
}

function lineLine(term, e, styles, sides, grid) {
  const o = e.opts || {};
  const st = resolveStyle(e.style, o, styles);
  const isLoop = !!o.loop || (!!e.from.node && e.from.node === e.to.node && !e.from.anchor && !e.to.anchor);
  // the arrow a template set with flip, or a style's own arrow, becomes the direction of the operator
  const arrow = o.arrow || (st && st.arrow ? (o.flip ? 'back' : 'fwd') : 'none');
  const op = arrow === 'fwd' ? '->' : arrow === 'back' ? '<-' : '--';
  const parts = [`${endpoint(term, e.from)} ${op} ${endpoint(term, e.to)}`, e.style];
  // the line's options without some (left out, not set to undefined, which would hide what a style of the block's own
  // sets: its marker=cross, its dressed)
  const without = (...ks) => Object.fromEntries(Object.entries(o).filter(([k]) => !ks.includes(k)));
  // a flag turned off is written only where the style itself has it (double=false on a screened line, heavy=false on a
  // dressed phonon): elsewhere off is what the line has anyway; dressed or bare where the style is that already (bare on
  // a fermion) is left out
  const own = resolveStyle(e.style, Object.fromEntries(['dressed', 'bare'].filter((f) => o[f] != null).map((f) => [f, o[f]])), styles) || {};
  const same = (f) => (f === 'dressed' || f === 'bare') && resolveStyle(e.style, without(f), styles)?.base === st?.base;
  for (const f of EDGE_FLAGS) if (o[f]) { if (!same(f) && (f !== 'cw' || isLoop)) parts.push(f); } else if (o[f] === false && own[f]) parts.push(`${f}=false`);
  if (o.double === true) parts.push('double'); else if (o.double === false && own.double) parts.push('double=false');
  const rec = sides?.get(e);
  // (not a template's word the renderer passed over, on a steep line)
  if (o.above && !rec?.noWord) parts.push('above');
  if (o.below && !rec?.noWord) parts.push('below');
  // the side the renderer gave a line that no word places, where a line written by hand would end on another: a
  // template's own (its place's, or the right of a straight line in a mirror image), or the other side, where its label
  // moved clear of another label or a vertex (sides: what renderTerm recorded). It places a label, a momentum arrow on the
  // other side (not one that momside= places), and with grid the line's name
  let side = o.side;
  if (rec && !side && (o.label || grid || (o.mom && !o.momside)) && rec.side !== rec.hand) {
    side = rec.bend ? (rec.side === (Math.sign(rec.bend) || 1) ? 'out' : 'in') : rec.side === 1 ? 'left' : 'right';
  }
  for (const k of EDGE_VALUES) {
    const v = k === 'side' ? side : o[k];
    if (v == null || v === '' || v === false || (k === 'bend' && !+v)) continue;
    // what places nothing is left out: a side places a label, and a momentum arrow on the other side (not one that
    // momside= places, nor a loop's), and with grid the line's name; dist= places a label; pos= a label, or a momentum
    // arrow that mompos= does not place (or, with grid, the line's name); dir=up is a loop's own; marker=none a style's
    // that has none
    if (k === 'side' && !o.label && !grid && (!o.mom || o.momside || isLoop)) continue;
    if (k === 'dist' && !o.label) continue;
    if (k === 'pos' && !o.label && (!o.mom || o.mompos != null) && !grid) continue;
    if (k === 'dir' && isLoop && (v === 'up' || v === 'n' || +v === 90)) continue;
    // a loop's words on another line, and a wave's or a dash's on a line that has none
    if ((k === 'dir' || k === 'size') && !isLoop) continue;
    if ((k === 'amp' || k === 'wl') && !(st && (WAVY.has(st.pattern) || st.underlay))) continue;
    if (k === 'dash' && !(st && (st.pattern === 'dash' || st.pattern === 'dot' || st.underlay))) continue;
    if (k === 'marker' && v === 'none' && resolveStyle(e.style, without('marker'), styles)?.marker !== 'cross') continue;
    parts.push(`${k}=${value(v)}`);
  }
  // where the line's arrow sits: on a line without one this places nothing, and arrowpos= nothing beside an arrow at an end
  const atEnd = o.arrowAt === 'end' || o.arrowAt === 'start';
  if (atEnd && arrow !== 'none') parts.push(`arrow=${o.arrowAt}`);
  if (o.arrowPos != null && arrow !== 'none' && !atEnd) parts.push(`arrowpos=${optNum(o.arrowPos)}`);
  // its name, so that the copy can still be changed by name (F photon) and grid shows it
  if (e.name && !term.nodes.has(e.name) && !term.aliases?.has(e.name)) parts.push(`name=${e.name}`);
  if (o.label) parts.push(quote(o.label));
  return parts.join(' ');
}

function textLine(x) {
  const o = x.opts || {}, parts = [`text ${quote(x.text)} at ${point(x.x, x.y)}`];
  for (const k of ['size', 'color', 'anchor']) if (o[k] != null && o[k] !== '') parts.push(`${k}=${value(o[k])}`);
  if (o.upright) parts.push('upright');
  return parts.join(' ');
}

/** The statements of one term: its vertices, then its lines in drawing order, then its texts. */
function termLines(term, styles, sides, grid) {
  const out = [];
  for (const n of term.nodes.values()) if (!n.anon) out.push(vertexLine(n));
  // a line left out with none is not written
  for (const e of term.edges) if (!e.hidden) out.push(lineLine(term, e, styles, sides, grid));
  for (const x of term.texts) out.push(textLine(x));
  // a template's title (the accessible description) is left out, as it would go stale once the copy is changed;
  // a title the author wrote is kept
  if (term.caption) out.push(`caption ${quote(term.caption)}`);
  if (term.titleGiven && term.title) out.push(`title ${quote(term.title)}`);
  return out;
}

/**
 * Write a block out by hand. Returns the expanded source; throws if the block has errors. The statements that
 * set up a whole block (unit, grid, style) are kept; templates become their vertices, lines and texts.
 */
export function expand(source, options = {}) {
  // the site's styles (as given to the remark plugin) are known while expanding, but not written out
  // the site's unit too (a fence's unit=), which a template may size itself by, as a render would
  const doc = parse(source, { styles: options.styles, unit: Number.isFinite(+options.unit) && +options.unit > 0 ? +options.unit : undefined });
  // the errors a render would report too (an unknown vertex is only found when the lines are drawn)
  const errors = [...doc.errors];
  // (and the sides it gives the lines that no word places, which the copy writes where they differ from a hand-written line's)
  const sides = new Map();
  for (const it of doc.items) if (it.term) renderTerm(it.term, { unit: doc.unit || 40, uid: 'expand', styles: doc.styles, errors, sides, scriptItalic: options.scriptItalic });
  errors.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  const lines = [...new Set(errors.map((e) => `${e.line ? `line ${e.line}: ` : ''}${e.message}`))];
  if (lines.length) throw new Error(lines.join('\n'));
  const out = [];
  if (doc.unitGiven) out.push(`unit ${optNum(doc.unit)}`);
  if (doc.grid) out.push('grid');
  for (const [name, def] of Object.entries(doc.styles)) {
    if (def.line == null) continue;
    const extra = Object.entries(def.opts).map(([k, v]) => (v === true ? k : `${k}=${value(v)}`));
    out.push(['style', name, '=', def.base, ...extra].join(' '));
  }
  doc.items.forEach((it, i) => {
    // the operator before a term goes on a line of its own; | sets a term beside the last, \\ starts a new row
    const op = it.op ? (BARE_OPS.has(it.op) ? it.op : `op ${quote(it.op)}`) : '';
    const head = [it.br ? '\\\\' : '', op || (i > 0 && !it.br ? '|' : '')].filter(Boolean).join(' ');
    if (it.ellipsis) { out.push(head ? `${head} ...` : '...'); return; }
    if (head) out.push(head);
    out.push(...termLines(it.term, doc.styles, sides, doc.grid));
  });
  return out.join('\n');
}

/** The names of the templates a block uses (none for a block written by hand). */
export function templatesIn(source, options = {}) {
  return parse(source, { styles: options.styles }).templates;
}
