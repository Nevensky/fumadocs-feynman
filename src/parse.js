// The text language of a ```feynman block.
//
//   % comment (also //)                       statements end at a newline or ';'
//   a at 0,0                                  vertex (shape: dot, current, disk, blob, box, ... ; "label")
//   S at 2,0 blob "\Sigma"                   a self-energy blob
//   a -> b fermion "G_0"                      line with an arrow from a to b; <- reverses it, -- has none
//   a -- b phonon dressed bend=0.4 "F"        options: bend, dressed, side, dist, pos, mom="k", color, ...
//   a -- a phonon loop dir=up size=1.2        self-loop
//   (-0.6,0) -- a fermion                     inline points; +(dx,dy) is relative to the other end
//   leg a left fermion in                     external leg (in / out set the arrow)
//   K.nw -> L.sw fermion                      anchors on blobs and boxes: n s e w ne nw se sw or an angle
//   style D = photon                          name your own line styles
//   fan-migdal dressed                        a template (see templates.js)
//   = / + / − / × / ... at the start of a line split an equation into terms; op "= −i" for any text;
//   | sets the next diagram beside the last with no operator
//   caption "Fan–Migdal"                      caption under the current term

import { Term, Equation, ELLIPSIS, LINE_STYLES, STYLE_ALIASES, SHAPES, stemOf } from './model.js';
import { TEMPLATES } from './templates.js';
import { dirVec, resolveStyle, UNDIRECTED } from './render.js';

const OP_RE = /^(:=|=|\+(?!\()|−|-(?![->\d.])|×|·|≈|≃|≡|∝|→|⇒|\|)(\s*)(.*)$/;
const ELLIPSIS_RE = /^(\.\.\.|…|⋯|\\cdots|\\ldots)$/;
const EDGE_FLAGS = new Set(['dressed', 'bare', 'heavy', 'thin', 'double', 'bend', 'arc', 'loop', 'cw', 'ccw', 'faint', 'over']);
const NODE_FLAGS = new Set(['faint']);
// flags a line can also take as FLAG=true or FLAG=false (a change of a template's line turns one off that way)
const OFFABLE = new Set(['dressed', 'bare', 'heavy', 'thin', 'double', 'faint', 'over', 'loop', 'cw']);

function stripComment(line) {
  let inStr = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"' && line[i - 1] !== '\\') inStr = !inStr;
    if (inStr) continue;
    if (c === '%') return line.slice(0, i);
    if (c === '/' && line[i + 1] === '/') return line.slice(0, i);
  }
  return line;
}

function splitStatements(line) {
  const out = [];
  let inStr = false, depth = 0, cur = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"' && line[i - 1] !== '\\') inStr = !inStr;
    if (!inStr) { if (c === '(') depth++; if (c === ')') depth--; }
    if (c === ';' && !inStr && depth <= 0) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}

const TOKEN_RE = new RegExp([
  '("(?:[^"\\\\]|\\\\.)*")', // 1 string
  '(\\+?\\(\\s*-?[\\d.]+\\s*,\\s*-?[\\d.]+\\s*\\))', // 2 point (x,y) or +(dx,dy)
  '(<-|->|--)', // 3 line operator
  '([A-Za-z_][\\w]*(?:-[A-Za-z0-9_]\\w*)*)=("(?:[^"\\\\]|\\\\.)*"|\\+?\\([^)]*\\)|[^\\s;]+)', // 4,5 key=value
  '(-?\\d*\\.?\\d+(?:e-?\\d+)?)(?![\\w.])', // 6 number
  "([A-Za-z_\\u0370-\\u03ff][\\w.\\u0370-\\u03ff′']*(?:-[A-Za-z0-9_\\u0370-\\u03ff][\\w.\\u0370-\\u03ff′']*)*)", // 7 word
  '(,)', // 8 comma
  '(\\S)' // 9 anything else
].map((s) => `\\s*${s}`).join('|'), 'y');

const unquote = (s) => s.slice(1, -1).replace(/\\"/g, '"');
const parsePoint = (s) => {
  const rel = s.startsWith('+');
  const [x, y] = s.replace(/^\+?\(|\)$/g, '').split(',').map((v) => parseFloat(v));
  return rel ? { rel: [x, y] } : { at: [x, y] };
};
const value = (v) => {
  if (v.startsWith('"')) return unquote(v);
  if (/^\+?\(/.test(v)) return parsePoint(v);
  if (/^-?\d*\.?\d+(e-?\d+)?$/.test(v)) return parseFloat(v);
  if (v === 'true') return true;
  if (v === 'false') return false;
  return v;
};

export function tokenize(stmt) {
  const toks = [];
  TOKEN_RE.lastIndex = 0;
  let m;
  while (TOKEN_RE.lastIndex < stmt.length && (m = TOKEN_RE.exec(stmt))) {
    if (m[1] !== undefined) toks.push({ k: 'str', v: unquote(m[1]) });
    else if (m[2] !== undefined) toks.push({ k: 'pt', v: parsePoint(m[2]) });
    else if (m[3] !== undefined) toks.push({ k: 'op', v: m[3] });
    else if (m[4] !== undefined) toks.push({ k: 'kv', key: m[4], v: value(m[5]) });
    else if (m[6] !== undefined) toks.push({ k: 'num', v: parseFloat(m[6]) });
    else if (m[7] !== undefined) toks.push({ k: 'word', v: m[7] });
    else if (m[8] !== undefined) toks.push({ k: 'comma' });
    else if (m[9] !== undefined) toks.push({ k: 'other', v: m[9] });
    if (/^\s*$/.test(stmt.slice(TOKEN_RE.lastIndex))) break;
  }
  return toks;
}

// ---------- option checking ----------
const EDGE_KEYS = ['label', 'side', 'dist', 'pos', 'bend', 'bulge', 'dir', 'size', 'mom', 'momside', 'momdir', 'mompos', 'color', 'width', 'amp', 'wl', 'dash', 'arrow', 'arrowpos', 'marker', 'opacity'];
const NODE_KEYS = ['label', 'pos', 'color', 'r', 'w', 'h', 'dir', 'size'];
const TEXT_KEYS = ['size', 'color', 'anchor'];
// keys of the unreleased draft: an error that names the replacement, never silently ignored
const RETIRED = {
  height: 'height= is now bulge=, measured on the page: write bulge=1.2 above (or below)',
  toward: 'toward= is now a bare above or below, as in "arc above" or "bulge=1.2 below"'
};
const PAGE_HINT = { above: 'above', top: 'above', up: 'above', below: 'below', bottom: 'below', down: 'below' };
// a style says how a line looks; where it goes and what it says belong to the line itself
const STYLE_LOOKS = new Set(['dressed', 'bare', 'heavy', 'thin', 'double', 'faint', 'color', 'width', 'amp', 'wl', 'dash', 'marker', 'opacity']);

function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
/** The name among `names` nearest to `w`, within two edits and less than half its length, or null. */
function closest(w, names) {
  let best = null, bd = 3;
  for (const nm of names) { const d = editDistance(w, nm); if (d < bd && d < Math.max(2, w.length / 2)) { bd = d; best = nm; } }
  return best;
}
/** An error for momentum options on a line that has no momentum arrow, or null. */
const momLone = (o) => (!o.mom && (o.momside || o.momdir || o.mompos != null) ? 'momside=, momdir= and mompos= place a momentum arrow: give the line one with mom="…"' : null);

function unknownKey(key, keys, what) {
  let best = null, bd = 3;
  for (const k of keys) { const dd = editDistance(key, k); if (dd < bd) { bd = dd; best = k; } }
  return `unknown option "${key}=" on ${what}${best ? `; did you mean ${best}=?` : ` (options: ${keys.join(', ')})`}`;
}

/** Check one key=value of a line or leg and store it in opts. Returns an error message or null. */
function edgeOption(key, v, opts) {
  if (RETIRED[key]) return RETIRED[key];
  if (key === 'above' || key === 'below') return `${key} is a bare word: write ${key}, not ${key}=${v}`;
  if (OFFABLE.has(key)) {
    if (typeof v !== 'boolean') return `${key}=${v}: ${key} is on or off, as in ${key}=true or ${key}=false`;
    opts[key] = v;
    return null;
  }
  if (!EDGE_KEYS.includes(key)) return unknownKey(key, EDGE_KEYS, 'a line');
  if (key === 'side' && !['left', 'right', 'in', 'out'].includes(v)) {
    const w = PAGE_HINT[v];
    return `side=${v}: side is left or right of the written direction, or in or out of a curve${w ? `; to put the label ${w} a straight line, write the bare word ${w}` : ''}`;
  }
  if (key === 'momside' && !['left', 'right'].includes(v)) return `momside=${v}: momside is left or right of the written direction`;
  if (key === 'momdir' && v !== 'back') return `momdir=${v}: the momentum arrow runs along the written direction, and momdir=back turns it round`;
  if (key === 'mompos' && !(typeof v === 'number' && v >= 0 && v <= 1)) return `mompos=${v}: where the momentum arrow sits, as a fraction along the line from 0 to 1`;
  if (key === 'pos' && !(typeof v === 'number' && v >= 0 && v <= 1)) {
    const w = PAGE_HINT[v];
    return `pos=${v}: on a line, pos= is a fraction along it, from 0 to 1${w ? `; to put the label ${w} the line, write the bare word ${w}` : ''}`;
  }
  if (key === 'bulge' && typeof v !== 'number') return `bulge expects a number of units, as in bulge=1.2 above`;
  if (key === 'bend' && typeof v !== 'number') return 'bend expects a number: the height of the arc divided by the distance between its ends (0.5 is a half circle)';
  if (key === 'marker' && v !== 'none' && v !== 'cross') return `marker=${v}: a line's marker is cross or none`;
  if (key === 'mom') { opts.mom = typeof v === 'number' ? String(v) : v; return null; } // a label: mom=0 is an arrow labelled 0
  if (key === 'arrowpos') {
    if (!(typeof v === 'number' && v >= 0 && v <= 1)) return `arrowpos=${v}: where the arrow sits, as a fraction along the line from 0 to 1`;
    opts.arrowPos = v;
    return null;
  }
  opts[key] = v;
  return null;
}
function pageWord(opts, w) {
  if (opts[w === 'above' ? 'below' : 'above']) return 'a line is above or below, not both';
  opts[w] = true;
  return null;
}
// where a vertex label can go: a direction word or an angle (a number, or a number written as text)
const POS_WORDS = ['below', 'above', 'left', 'right', 'ne', 'nw', 'se', 'sw', 'n', 's', 'e', 'w', 'up', 'down', 'top', 'bottom', 'center'];
function posError(v) {
  if (typeof v === 'number' ? isFinite(v) : POS_WORDS.includes(v) || /^-?\d*\.?\d+$/.test(String(v))) return null;
  let best = null, bd = 3;
  for (const w of POS_WORDS) { const d = editDistance(String(v), w); if (d < bd) { bd = d; best = w; } }
  return `pos=${v}: a vertex label goes below, above, left, right, ne, nw, se, sw, center or at an angle${best ? `; did you mean pos=${best}?` : ''}`;
}

/** A vertex's shape, options and label, from tokens t[k0..]: { shape, opts } or { error }. */
function vertexTokens(name, t, k0, shape, opts, existing) {
  let labelled = false;
  for (let k = k0; k < t.length; k++) {
    const x = t[k];
    if (x.k === 'str' || (x.k === 'kv' && x.key === 'label')) {
      if (labelled) return { error: `vertex "${name}": a vertex takes one label` };
      labelled = true; opts.label = String(x.v);
    } else if (x.k === 'kv') {
      if (!NODE_KEYS.includes(x.key)) return { error: `vertex "${name}": ${unknownKey(x.key, NODE_KEYS, 'a vertex')}` };
      if (x.key === 'pos') { const pe = posError(x.v); if (pe) return { error: `vertex "${name}": ${pe}` }; }
      opts[x.key] = x.v;
    } else if (x.k === 'word' && SHAPES[x.v]) shape = x.v;
    else if (x.k === 'word' && NODE_FLAGS.has(x.v)) opts[x.v] = true;
    else if (x.k === 'word' && PAGE_HINT[x.v]) return { error: `vertex "${name}": to put its label ${PAGE_HINT[x.v]} it, write pos=${PAGE_HINT[x.v]}` };
    else return { error: existing ? `vertex "${name}": unexpected "${x.v ?? x.k}" (an existing vertex takes a shape, options and a label; "${name} at x,y" would replace it, shape and label included)` : `vertex "${name}": unexpected "${x.v ?? x.k}" (shapes: ${Object.keys(SHAPES).join(', ')})` };
  }
  return { shape, opts };
}

function styleWordError(name, w) {
  if (STYLE_LOOKS.has(w)) return null;
  return `style "${name}": a style only says how a line looks (${[...STYLE_LOOKS].join(', ')}); write ${w} on the line itself`;
}

/** Parse style definitions given as options: { D: 'photon', F: 'phonon dressed' }. */
export function styleDefs(map, errors) {
  const out = {};
  for (const [name, def] of Object.entries(map || {})) {
    const toks = tokenize(String(def));
    if (!toks.length || toks[0].k !== 'word') { errors.push({ message: `style "${name}": expected a base style` }); continue; }
    const opts = {};
    for (const t of toks.slice(1)) {
      const w = t.k === 'word' ? t.v : t.k === 'kv' ? t.key : null;
      const se = w && styleWordError(name, w);
      if (se) { errors.push({ message: se }); continue; }
      const oe = t.k === 'kv' && EDGE_KEYS.includes(t.key) && edgeOption(t.key, t.v, {});
      if (oe) { errors.push({ message: `style "${name}": ${oe}` }); continue; }
      if (t.k === 'word') opts[t.v] = true; else if (t.k === 'kv') opts[t.key] = t.v;
    }
    out[name] = { base: toks[0].v, opts };
  }
  return out;
}

/**
 * Parse a ```feynman block. Returns { items: [{ op, term | equation | ellipsis }], styles, unit, errors }.
 * Errors carry a 1-based line number.
 */
export function parse(source, options = {}) {
  const errors = [];
  const styles = styleDefs(options.styles, errors);
  let unit = options.unit, unitGiven = false;
  let grid = !!options.grid;
  const isStyle = (w) => !!(LINE_STYLES[w] || STYLE_ALIASES[w] || styles[w]);

  // 1. lines -> groups of statements separated by operators
  const groups = [];
  let cur = { op: '', stmts: [] };
  groups.push(cur);
  String(source ?? '').split(/\r?\n/).forEach((raw, idx) => {
    const line = idx + 1;
    let text = stripComment(raw).trim();
    if (!text) return;
    // as in TeX, \\ at the start of a line starts a new row of the equation; an operator may follow it
    let br = false;
    if (text.startsWith('\\\\')) { br = true; text = text.slice(2).trim(); }
    const custom = /^op\s+"((?:[^"\\]|\\.)*)"\s*(.*)$/.exec(text);
    const m = custom ? null : OP_RE.exec(text);
    if (custom || m || br) {
      // '|' separates diagrams set side by side with no operator between them; a row break alone on its line
      // carries over to the operator line after it
      if (cur.br && !cur.stmts.length) { br = true; groups.pop(); }
      cur = { op: custom ? custom[1] : m ? (m[1] === '|' ? '' : m[1] === '-' ? '−' : m[1]) : '', stmts: [], line, br };
      groups.push(cur);
      text = (custom ? custom[2] : m ? m[3] : text).trim();
      if (!text) return;
    }
    for (const s of splitStatements(text)) cur.stmts.push({ text: s, line });
  });

  // 2. global statements first (unit, style, grid), wherever they appear
  for (const g of groups) {
    g.stmts = g.stmts.filter((s) => {
      const t = tokenize(s.text);
      // a lone `grid` draws the unit grid under every term; `grid at 0,0` is still a vertex and `grid -- b` a line
      if (t[0]?.k === 'word' && t[0].v === 'grid' && !(t[1]?.k === 'word' && t[1].v === 'at') && t[1]?.k !== 'op') {
        if (t.length === 1) grid = true; else errors.push({ message: 'grid takes no options: write it alone on its own line', line: s.line });
        return false;
      }
      if (t[0]?.k === 'word' && t[0].v === 'unit') {
        if (t[1]?.k === 'num' && t[1].v > 0) { unit = t[1].v; unitGiven = true; } else errors.push({ message: 'unit expects a positive number (px per unit)', line: s.line });
        return false;
      }
      if (t[0]?.k === 'word' && t[0].v === 'style') {
        let k = 1;
        const name = t[k]?.k === 'word' ? t[k++].v : null;
        if (t[k]?.k === 'other' && t[k].v === '=') k++;
        const base = t[k]?.k === 'word' ? t[k++].v : null;
        if (!name || !base) { errors.push({ message: 'style expects: style NAME = BASE [options]', line: s.line }); return false; }
        const opts = {};
        for (; k < t.length; k++) {
          const w = t[k].k === 'word' ? t[k].v : t[k].k === 'kv' ? t[k].key : null;
          const se = w ? styleWordError(name, w) : `style "${name}": unexpected "${t[k].v ?? t[k].k}"`;
          if (se) { errors.push({ message: se, line: s.line }); continue; }
          const oe = t[k].k === 'kv' && EDGE_KEYS.includes(t[k].key) && edgeOption(t[k].key, t[k].v, {});
          if (oe) { errors.push({ message: `style "${name}": ${oe}`, line: s.line }); continue; }
          if (t[k].k === 'word') opts[t[k].v] = true; else opts[t[k].key] = t[k].v;
        }
        // line: written in the block (expand() writes these back; the site's styles it leaves to the site)
        styles[name] = { base, opts, line: s.line };
        return false;
      }
      return true;
    });
  }

  // 3. build the terms
  const items = [];
  // templates learn the unit: some keep room, in units, for labels whose size is fixed in px
  const ctx = { errors, isStyle, styles, templates: [], unit: unit || 40 };
  for (const g of groups) {
    if (!g.stmts.length) {
      if (g.op && items.length === 0 && groups.indexOf(g) === 0) continue;
      if (g.op) errors.push({ message: `operator "${g.op}" has no term after it`, line: g.line });
      continue;
    }
    if (g.stmts.length === 1 && ELLIPSIS_RE.test(g.stmts[0].text)) { items.push({ op: g.op, br: !!g.br, ellipsis: true }); continue; }
    const term = new Term();
    let equation = null;
    g.stmts.forEach((s, i) => {
      // after an equation template, a statement changes a vertex or a line of its terms by name
      if (equation) { changeEquation(equation, s, ctx); return; }
      const r = statement(term, s, ctx);
      if (r instanceof Equation) {
        if (i > 0) errors.push({ message: 'an equation template must be the first statement of its term (statements after it change its parts by name)', line: s.line });
        equation = r;
      }
    });
    if (equation) {
      equation.terms.forEach((t, i) => items.push({ op: i === 0 ? g.op || equation.ops[0] : equation.ops[i], br: i === 0 && !!g.br, ...(t.ellipsis ? { ellipsis: true } : { term: t }) }));
    } else items.push({ op: g.op, br: !!g.br, term });
  }
  return { items, styles, unit, unitGiven, grid, errors, templates: [...new Set(ctx.templates)] };
}

/**
 * The vertex a statement means by a name: the term's vertex of that name, or the one a template's alias stands for
 * (a template calls its outer vertices in and out, and keeps their earlier names, such as a and b, as aliases).
 */
const OUTER_NAME = /^(in|out)\d*$/;
// ---------- names of lines ----------
// a line's name: letters, digits and _, with - between parts (in-leg, in2-leg), so that it can begin a statement and be
// the key of a template's option
const NAME_RE = /^[A-Za-z_]\w*(?:-[A-Za-z0-9_]\w*)*$/;
const RESERVED = new Set(['caption', 'title', 'text', 'leg', 'grid', 'unit', 'style', 'op', 'none', 'flip', 'above', 'below', 'at']);
function nameError(v) {
  const w = String(v);
  if (!NAME_RE.test(w)) return `name=${w}: a line's name is a word of letters, digits and _, with - between its parts, as in in-leg`;
  if (RESERVED.has(w)) return `name=${w}: ${w} is a word of the language, so it cannot name a line`;
  if (Object.hasOwn(LINE_STYLES, w) || Object.hasOwn(STYLE_ALIASES, w)) return `name=${w}: ${w} is a line style, so it cannot name a line`;
  if (EDGE_FLAGS.has(w) || OFFABLE.has(w)) return `name=${w}: ${w} is a flag of a line, so it cannot name a line`;
  if (Object.hasOwn(TEMPLATES, w) || Object.hasOwn(TEMPLATES, stemOf(w))) return `name=${w}: ${Object.hasOwn(TEMPLATES, w) ? w : stemOf(w)} is a template, so it cannot name a line`;
  return null;
}
const lineNamesOf = (term) => [...new Set(term.edges.filter((e) => e.name).map((e) => e.name))];
const vertexNamesOf = (term) => [...term.nodes.values()].filter((n) => !n.anon).map((n) => n.name);
function vertexName(term, w) {
  if (term.nodes.has(w)) return w;
  const to = term.aliases?.get(w);
  return to != null && term.nodes.has(to) ? to : null;
}

function statement(term, s, ctx) {
  const { errors, isStyle } = ctx;
  const err = (message) => errors.push({ message, line: s.line });
  const t = tokenize(s.text);
  if (!t.length) return;
  const bad = t.find((x) => x.k === 'other');
  const w0 = t[0].k === 'word' ? t[0].v : null;

  // coordinate after 'at': (x,y) or x , y
  const readAt = (k) => {
    if (t[k]?.k === 'pt' && t[k].v.at) return [t[k].v.at, k + 1];
    if (t[k]?.k === 'num' && t[k + 1]?.k === 'comma' && t[k + 2]?.k === 'num') return [[t[k].v, t[k + 2].v], k + 3];
    return [null, k];
  };

  if (w0 === 'caption' || w0 === 'title') {
    if (t[1]?.k !== 'str') return err(`${w0} expects a quoted string`);
    if (w0 === 'caption') term.caption = t[1].v; else { term.title = t[1].v; term.titleGiven = true; }
    return;
  }

  if (w0 === 'text') {
    let k = 1, str = null, at = null;
    const opts = {};
    for (; k < t.length; k++) {
      if (t[k].k === 'str') str = t[k].v;
      else if (t[k].k === 'word' && t[k].v === 'at') { const [p, nk] = readAt(k + 1); at = p; k = nk - 1; }
      else if (t[k].k === 'kv') {
        if (!TEXT_KEYS.includes(t[k].key)) return err(unknownKey(t[k].key, TEXT_KEYS, 'text'));
        if (t[k].key === 'anchor' && !['start', 'middle', 'end'].includes(t[k].v)) return err(`text: anchor=${t[k].v}: the anchor is start, middle or end`);
        opts[t[k].key] = t[k].v;
      }
      else if (t[k].k === 'word' && t[k].v === 'upright') opts.upright = true;
      else return err(`text: unexpected "${t[k].v ?? t[k].k}" (write: text "..." at x,y [size=…] [color=…] [anchor=start|middle|end] [upright])`);
    }
    if (str == null || !at) return err('text expects: text "..." at x,y');
    term.text(str, at[0], at[1], opts);
    return;
  }

  if (w0 === 'leg') {
    const node = t[1]?.k === 'word' ? t[1].v : null;
    const vn = node && vertexName(term, node);
    if (!vn) return err(`leg expects an existing vertex, got "${t[1]?.v ?? ''}"`);
    let k = 2, dir = 'left', len = 0.6, style = null, label = '', inout = null, dirGiven = false, legName = null;
    const opts = {};
    // the first word after the vertex is the leg's direction: leg a below is a leg pointing down
    if ((t[k]?.k === 'word' && !isStyle(t[k].v) && !EDGE_FLAGS.has(t[k].v) && t[k].v !== 'in' && t[k].v !== 'out') || t[k]?.k === 'num') {
      dir = t[k++].v;
      dirGiven = isFinite(dirVec(dir, NaN)[0]);
      if (!dirGiven) return err(`leg: "${dir}" is not a direction (left, right, up, down, above, below, ne, nw, se, sw or an angle)`);
    }
    if (t[k]?.k === 'num') len = t[k++].v;
    for (; k < t.length; k++) {
      const x = t[k];
      if (x.k === 'str') label = x.v;
      else if (x.k === 'kv') {
        if (x.key === 'label') { label = String(x.v); continue; }
        if (x.key === 'name') { const ne = nameError(x.v) || (vertexName(term, String(x.v)) ? `name=${x.v}: ${x.v} is a vertex of this term; a statement that starts with ${x.v} would change the vertex, so give the leg another name` : null); if (ne) return err(`leg: ${ne}`); legName = String(x.v); continue; }
        if (x.key === 'arrow') return err('leg: a leg takes its arrow from in or out, as in "leg a left in", not from arrow=');
        const oe = edgeOption(x.key, x.v, opts);
        if (oe) return err(`leg: ${oe}`);
      } else if (x.k === 'word' && (x.v === 'in' || x.v === 'out')) inout = x.v;
      else if (x.k === 'word' && !style && isStyle(x.v)) style = x.v;
      else if (x.k === 'word' && EDGE_FLAGS.has(x.v)) {
        // the same meanings as on a line
        if (x.v === 'bend') opts.bend = opts.bend ?? 0.35;
        else if (x.v === 'arc') opts.bend = 0.5;
        else if (x.v === 'ccw') opts.cw = false;
        else opts[x.v] = true;
      } else if (x.k === 'word' && (x.v === 'above' || x.v === 'below')) {
        if (!dirGiven) return err(`leg: write the direction first, as in "leg ${node} left ${x.v}"; "leg ${node} ${x.v}" alone is a leg pointing ${x.v === 'above' ? 'up' : 'down'}`);
        const pe = pageWord(opts, x.v);
        if (pe) return err(`leg: ${pe}`);
      } else if (x.k === 'word') return err(`leg: unknown word "${x.v}" (line styles: ${Object.keys(LINE_STYLES).join(', ')})`);
      else return err(`leg: unexpected "${x.v ?? x.k}"`);
    }
    const ml = momLone(opts);
    if (ml) return err(`leg: ${ml}`);
    const n = term.nodes.get(vn);
    const [dx, dy] = dirVec(typeof dir === 'number' ? dir : dir, 180);
    // (its end to four decimals, as the templates' points, so that By hand writes it so)
    const r4 = (v) => Math.round(v * 1e4) / 1e4;
    const p = term.pt(r4(n.x + dx * len), r4(n.y - dy * len));
    // write the leg left to right (bottom to top when vertical) so that its label sits above / left
    const outerFirst = dx < -1e-9 || (Math.abs(dx) < 1e-9 && dy > 0);
    const [a, b] = outerFirst ? [p, node] : [node, p];
    const arrow = !inout ? 'none' : (inout === 'in') === outerFirst ? 'fwd' : 'back';
    term.edge(a, b, style || 'fermion', { ...opts, label, arrow }, legName);
    term.edges[term.edges.length - 1].line = s.line;
    return;
  }

  // vertex: NAME at x,y [shape] [options] ["label"]
  if (w0 && t[1]?.k === 'word' && t[1].v === 'at') {
    const [p, k0] = readAt(2);
    if (!p) return err(`vertex "${w0}": expected a position, as in "${w0} at 1,0" (x right, y up, in units of 40 px)`);
    const vt = vertexTokens(w0, t, k0, 'dot', {}, false);
    if (vt.error) return err(vt.error);
    const { shape, opts } = vt;
    if (w0.includes('.')) return err(`vertex names cannot contain "." (it marks an anchor): "${w0}"`);
    const name = vertexName(term, w0) ?? w0, prev = term.nodes.get(name);
    term.node(name, p[0], p[1], shape, opts);
    term.nodes.get(name).line = s.line;
    // a template's vertex placed anew is still the template's (so a later clash does not ask you to rename it)
    if (prev?.tpl) term.nodes.get(name).tpl = prev.tpl;
    if (prev?.mirrored) term.nodes.get(name).mirrored = true; // of a mirror image still: a triangle there points left
    // (moving an end may turn the arc of a line over: its template's momentum arrow follows)
    if (prev) for (const ed of term.edges) if (ed.placed?.tpl && [ed.from.node, ed.to.node].some((nm) => nm && term.vertex(nm) === term.nodes.get(name))) turnArrow(term, ed, ed.opts, ed.placed.tpl, ed.placed);
    return;
  }

  // line(s): EP op EP (op EP)* [style] [options] ["label"]
  if (t[1]?.k === 'op') {
    const eps = [], ops = [];
    let k = 0;
    const isEP = (x) => x && (x.k === 'word' || x.k === 'pt');
    if (!isEP(t[0])) return err('a line starts with a vertex name or a point (x,y)');
    eps.push(t[k++]);
    while (t[k]?.k === 'op') { ops.push(t[k++].v); if (!isEP(t[k])) return err(`expected a vertex or point after "${ops[ops.length - 1]}"`); eps.push(t[k++]); }
    let style = null, label, name = null;
    const opts = {};
    for (; k < t.length; k++) {
      const x = t[k];
      if (x.k === 'str') { if (label !== undefined) return err('a line takes one label'); label = x.v; }
      else if (x.k === 'kv') {
        if (x.key === 'label') label = String(x.v);
        else if (x.key === 'name') { const ne = nameError(x.v); if (ne) return err(ne); name = String(x.v); }
        else if (x.key === 'arrow') { if (x.v === 'none') opts.arrow = 'none'; else if (x.v === 'end' || x.v === 'start') opts.arrowAt = x.v; else if (x.v === 'mid') opts.arrowAt = 'mid'; else return err('arrow: mid, end, start or none'); }
        else { const oe = edgeOption(x.key, x.v, opts); if (oe) return err(oe); }
      } else if (x.k === 'word' && !style && isStyle(x.v)) style = x.v;
      else if (x.k === 'word' && EDGE_FLAGS.has(x.v)) {
        if (x.v === 'bend') opts.bend = opts.bend ?? 0.35;
        else if (x.v === 'arc') opts.bend = 0.5;
        else if (x.v === 'ccw') opts.cw = false;
        else opts[x.v] = true;
      } else if (x.k === 'word' && (x.v === 'above' || x.v === 'below')) { const pe = pageWord(opts, x.v); if (pe) return err(pe); }
      else if (x.k === 'word' && isStyle(x.v)) return err(`a line has one style; got "${style}" and "${x.v}"`);
      else return err(`unknown word "${x.v ?? x.k}" (line styles: ${Object.keys(LINE_STYLES).join(', ')})`);
    }
    if (eps.length > 2 && label) return err('a chain of lines (a -> b -> c) cannot take a label; write the lines separately');
    if (eps.length > 2 && name) return err('a chain of lines (a -> b -> c) cannot take a name; write the lines separately');
    if (name && vertexName(term, name)) return err(`name=${name}: ${name} is a vertex of this term; a statement that starts with ${name} would change the vertex, so give the line another name`);
    const ml = momLone(opts);
    if (ml) return err(ml);
    const ep = (x) => (x.k === 'pt' ? x.v : x.v);
    for (let i = 0; i < ops.length; i++) {
      const arrow = opts.arrow === 'none' ? 'none' : ops[i] === '->' ? 'fwd' : ops[i] === '<-' ? 'back' : 'none';
      term.edge(ep(eps[i]), ep(eps[i + 1]), style || (ops[i] === '--' ? 'plain' : 'fermion'), { ...opts, label, arrow }, name);
      term.edges[term.edges.length - 1].line = s.line;
    }
    return;
  }

  // an existing vertex, a template's too, restyled or labelled: NAME [shape] [options] ["label"]
  const vn = w0 && vertexName(term, w0);
  if (vn && t.length > 1 && !term.nodes.get(vn).anon) {
    const n = term.nodes.get(vn), vt = vertexTokens(w0, t, 1, n.shape, { ...n.opts }, true);
    // a vertex of yours named like a line of a template: the vertex wins, and the message says how to reach the line
    if (vt.error) return err(vt.error + (term.lines(w0).length ? ` (${w0} is also a line of this term; a statement that starts with ${w0} changes the vertex, so give your vertex another name to change the line)` : ''));
    term.nodes.set(vn, { ...n, shape: vt.shape, opts: vt.opts });
    return;
  }

  // a line changed by its name (a template's, or one written with name=): NAME [style | none] [flags] [options]
  // ["label"]; a name without its number (W for W1, W2) changes every line it numbers
  if (w0 && term.lines(w0).length) {
    if (t.length === 1) return err(`line "${w0}": write what changes, as in ${w0} photon, ${w0} below or ${w0} "label"`);
    for (const e of term.lines(w0)) changeLine(term, term.edges.indexOf(e), t, s, ctx, err);
    return;
  }

  // template
  if (w0 && TEMPLATES[w0]) {
    const tpl = TEMPLATES[w0];
    ctx.templates.push(w0);
    const params = { ...tpl.params }, given = new Set(), deferred = [];
    for (const x of t.slice(1)) {
      let key, v;
      if (x.k === 'word' && tpl.flags?.[x.v]) { Object.assign(params, tpl.flags[x.v]); continue; }
      if (x.k === 'kv') { key = x.key; v = x.v; }
      else if (x.k === 'word') { key = x.v; v = true; }
      else if (x.k === 'str' && 'label' in params) { key = 'label'; v = x.v; }
      else { err(`${w0}: unexpected "${x.v ?? x.k}"`); continue; }
      if (!(key in params)) {
        // perhaps a line of the template, G2="k-q": resolved once the template is drawn
        if (x.k === 'kv' && (typeof v === 'string' || typeof v === 'number')) { deferred.push({ key, v: String(v) }); continue; }
        if (linesOfTemplate(w0).has(key)) { err(`${w0}: ${key} is a line: give its label as ${key}="…"`); continue; }
        const near = closest(key, Object.keys(tpl.params));
        err(`${w0}: unknown option "${key}"${near ? `; did you mean ${near}?` : ''} (options: ${Object.keys(tpl.params).join(', ')})`);
        continue;
      }
      const def = tpl.params[key];
      given.add(key);
      if (typeof def === 'number') {
        const n = Number(v);
        if (v === true || !isFinite(n)) { err(`${w0}: ${key} expects a number, as in ${key}=${def || 3}`); continue; }
        params[key] = n;
      }
      else if (typeof def === 'boolean') params[key] = v === true || v === 'true';
      else if (v === true) { err(`${w0}: ${key} expects a value, as in ${key}=...`); continue; }
      // an option whose default is a line style takes a style (prop= of s-channel is the style of the line prop)
      else if (Object.hasOwn(LINE_STYLES, def) && !isStyle(String(v)) && String(v) !== 'none') { err(`${w0}: ${key}="${v}" is not a line style: ${key}= sets a line's style${linesOfTemplate(w0).has(key) ? `; to label the line ${key}, write the statement ${key} "${v}" after the template` : ''}`); continue; }
      else params[key] = key === 'mom' && v === false ? '' : String(v); // mom=false, as on a line: no arrow
    }
    let out;
    try { out = tpl.build(params, { unit: ctx.unit, given }); } catch (e) { return err(`${w0}: ${e.message}`); }
    // the options named like a line: that line's label, set as NAME "…" after the call would set it
    if (deferred.length) {
      const termsOf = out instanceof Equation ? out.terms.filter((tm) => tm && !tm.ellipsis) : [out];
      const names = [...new Set(termsOf.flatMap(lineNamesOf))];
      for (const d of deferred) {
        const hits = termsOf.filter((tm) => tm.lines(d.key).length);
        if (!hits.length) {
          if (termsOf.some((tm) => vertexName(tm, d.key))) { err(`${w0}: ${d.key} is a vertex: label it with the statement ${d.key} "…" after the template`); continue; }
          const near = closest(d.key, [...Object.keys(tpl.params), ...names]);
          err(`${w0}: unknown option "${d.key}"${near ? `; did you mean ${near}?` : ''} (options: ${Object.keys(tpl.params).join(', ')}${names.length ? `; lines: ${names.join(', ')}` : ''})`);
          continue;
        }
        const tt = [{ k: 'word', v: d.key }, { k: 'str', v: d.v }];
        for (const tm of hits) for (const e of tm.lines(d.key)) changeLine(tm, tm.edges.indexOf(e), tt, s, ctx, err);
      }
    }
    if (out instanceof Equation) {
      // its terms' vertices and lines carry the template's line too, for errors found while drawing them
      for (const tm of out.terms) if (tm && !tm.ellipsis) { for (const n of tm.nodes.values()) n.line ??= s.line; for (const e of tm.edges) e.line ??= s.line; }
      return out;
    }
    // merge a diagram template into the current term (its named vertices can be referenced afterwards);
    // its invented points are renumbered so that they cannot replace points the term already has
    // a template that would take a name the term has already, as a vertex or as another name for one (two templates
    // in one term, both with an in), would silently move the lines drawn to it: an error instead. A vertex of the
    // author's own may still have a template's earlier name (a at 5,5 then fock): those names are kept for old blocks.
    const own = [...out.nodes.values()].filter((n) => !n.anon).map((n) => n.name), keys = [...(out.aliases ?? new Map()).keys()];
    const taken = [...own.filter((k) => OUTER_NAME.test(k)), ...keys.filter((k) => OUTER_NAME.test(k)), ...own.filter((k) => !OUTER_NAME.test(k))];
    // an earlier name clashes only with another template's (a vertex of the author's own may have it, as before)
    const earlier = keys.filter((k) => !OUTER_NAME.test(k) && term.aliases?.has(k) && !term.nodes.has(k));
    for (const k of [...taken, ...earlier]) {
      const vn = vertexName(term, k);
      if (!vn) continue;
      const had = term.nodes.get(vn);
      return err(`${w0} names a vertex "${k}", and this term has one already${had.line ? ` (line ${had.line})` : ''}: set ${w0} beside it with |, in a term of its own${had.tpl ? '' : ', or give your vertex another name'}`);
    }
    // and its lines: two lines of one name could not be changed apart
    const dup = lineNamesOf(out).find((k) => term.edges.some((e) => e.name === k));
    if (dup) return err(`${w0} names a line "${dup}", and this term has one already: set ${w0} beside it with |, in a term of its own`);
    const rename = new Map();
    for (const [k, n] of out.nodes) {
      if (n.anon) { const nk = `#p${term._anon++}`; rename.set(k, nk); term.nodes.set(nk, { ...n, name: nk, line: n.line ?? s.line }); }
      else term.nodes.set(k, { ...n, line: n.line ?? s.line, tpl: w0 });
    }
    const re = (ep) => (ep.node && rename.has(ep.node) ? { ...ep, node: rename.get(ep.node) } : ep);
    term.edges.push(...out.edges.map((e) => ({ ...e, from: re(e.from), to: re(e.to), line: e.line ?? s.line, tpl: w0 })));
    term.texts.push(...out.texts);
    if (out.aliases) { term.aliases ??= new Map(); for (const [k, v] of out.aliases) term.aliases.set(k, v); }
    if (!term.title) term.title = out.title;
    if (out.caption && !term.caption) term.caption = out.caption;
    return;
  }

  if (bad) return err(`cannot read "${s.text}"`);
  // a misspelt template: a name close to one, with that template's options or flags after it
  if (w0 && !term.nodes.has(w0) && t.length > 1) {
    const tn = closest(w0, Object.keys(TEMPLATES));
    const opts = tn && TEMPLATES[tn] && t.slice(1).some((x) => (x.k === 'kv' && (x.key in TEMPLATES[tn].params || linesOfTemplate(tn).has(x.key))) || (x.k === 'word' && (TEMPLATES[tn].flags?.[x.v] || typeof TEMPLATES[tn].params[x.v] === 'boolean')));
    if (opts) return err(`unknown template "${w0}"; did you mean ${tn}?`);
  }
  // a vertex label or restyle for a name that is not a vertex of this term (a typo, or a label before its vertex)
  // the words of a vertex or of a line, after a name that is neither here (a typo, or a change before its vertex or line)
  const lineWord = (x) => isStyle(x.v) || x.v === 'none' || x.v === 'flip' || EDGE_FLAGS.has(x.v) || OFFABLE.has(x.v);
  if (w0 && t.length > 1 && t.slice(1).every((x) => x.k === 'str' || x.k === 'kv' || (x.k === 'word' && (SHAPES[x.v] || NODE_FLAGS.has(x.v) || PAGE_HINT[x.v] || lineWord(x))))) {
    if (w0.includes('.')) return err(`"${w0}" is an anchor of a vertex: label the vertex itself`);
    // the vertices' names, and the other names a template keeps for them (in and out, and earlier names such as a)
    const names = [...term.nodes.values()].filter((n) => !n.anon).map((n) => n.name);
    const others = [...term.aliases].filter(([k, v]) => term.nodes.has(v) && !term.nodes.has(k));
    const lines = lineNamesOf(term), stems = [...new Set(lines.map(stemOf))].filter((x) => !lines.includes(x));
    // a statement with words only a line takes (a style, none, flip, a line's flag) looks first among the lines
    const vx = [...names, ...others.filter(([k]) => OUTER_NAME.test(k)).map(([k]) => k)], ln = [...lines, ...stems];
    const best = closest(w0, [...(t.slice(1).some((x) => x.k === 'word' && lineWord(x)) ? [...ln, ...vx] : [...vx, ...ln]), ...others.filter(([k]) => !OUTER_NAME.test(k)).map(([k]) => k)]);
    // a numbered line with a number it does not have (F1 where the arcs are F13 and F24): the lines of its stem
    const kin = lines.filter((n) => n !== w0 && stemOf(n) === stemOf(w0) && stemOf(w0) !== w0);
    const said = kin.length && kin.length <= 4 ? kin.join(' or ') : best && !term.nodes.has(best) && term.aliases.has(best) ? `${best} (${term.aliases.get(best)})` : best;
    const list = names.map((nm) => { const o = others.filter(([k, v]) => v === nm && OUTER_NAME.test(k)).map(([k]) => k); return o.length ? `${nm} (also ${o.join(', ')})` : nm; });
    // a term with named lines (a template's) says both what it has; a term written by hand speaks of vertices
    if (!lines.length && t.slice(1).some((x) => x.k === 'word' && lineWord(x))) return err(`no vertex or line "${w0}" here (a line is changed after the statement that draws it${list.length ? `; the vertices so far: ${list.join(', ')}` : ''})`);
    if (lines.length) return err(`no vertex or line "${w0}" here${said ? `; did you mean ${said}?` : ''} (a vertex or a line is changed after it is drawn${list.length ? `; the vertices: ${list.join(', ')}` : ''}; the lines: ${lines.join(', ')})`);
    return err(`no vertex "${w0}" here${best ? `; did you mean ${said}?` : ''} (a vertex is labelled after it is placed${list.length ? `; the vertices so far: ${list.join(', ')}` : ''})`);
  }
  if (w0 && t.length === 1) {
    const tn = closest(w0, Object.keys(TEMPLATES));
    return err(`unknown template or statement "${w0}"${tn ? `; did you mean ${tn}?` : ''} (templates: ${Object.keys(TEMPLATES).join(', ')})`);
  }
  return err(`cannot read "${s.text}": expected a vertex (a at 0,0), a line (a -> b fermion) or a template`);
}

/** The names (and their stems) of the lines a template draws with its default options, for the misspelt-template check. */
const LINES_OF = new Map();
function linesOfTemplate(name) {
  if (!LINES_OF.has(name)) {
    let set = new Set();
    try {
      const out = TEMPLATES[name].build({ ...TEMPLATES[name].params }, { unit: 40, given: new Set() });
      const terms = out instanceof Equation ? out.terms.filter((tm) => tm && !tm.ellipsis) : [out];
      set = new Set(terms.flatMap((tm) => lineNamesOf(tm).flatMap((n) => [n, stemOf(n)])));
    } catch { /* a template that cannot draw bare has no default lines */ }
    LINES_OF.set(name, set);
  }
  return LINES_OF.get(name);
}

/**
 * NAME [style | none] [flags] [options] ["label"]: the words a line takes, applied to the line `idx` of the term, which
 * keeps its ends, its name and its place in the drawing order. What is given replaces what the line had: dressed and
 * bare, heavy and thin, above and below, and bend=, bulge=, bend and arc replace one another. none leaves the line out;
 * flip turns its arrow round. The arrow follows the style: a boson never carries one, and a line made a fermion gets
 * one along its written direction. A label given without a place takes the place the template's own option would.
 */
function changeLine(term, idx, t, s, ctx, err) {
  const e = term.edges[idx], name = e.name;
  const fail = (m) => err(`line "${name}": ${m}`);
  // what a label or a momentum arrow given by name took from the line's place (e.placed, below) is worked out anew at
  // each change, from the template's options and the author's, so that the order of the statements does not matter
  const was = new Set(e.placed?.keys || []);
  const o = Object.fromEntries(Object.entries(e.opts).filter(([k]) => !was.has(k))), upd = {}, flags = [];
  // what the template drew, kept from the first change on: whether it was an arc, the word that bulges its arc or places
  // its label, and the side of its momentum arrow with the side its arc bulges to
  const bent = (q) => (q.bend != null && +q.bend !== 0) || (q.bulge != null && +q.bulge !== 0);
  const tpl = e.placed?.tpl || (e.tpl ? { arc: bent(e.opts), word: e.opts.above ? 'above' : e.opts.below ? 'below' : null, momside: (e.opts.mom && e.opts.momside) || null, side: arcSideOf(term, e, e.opts) } : null);
  let style = null, label, page = null, flip = false, arrowNone = false, arrowAt = null, hide = false;
  for (let k = 1; k < t.length; k++) {
    const x = t[k];
    if (x.k === 'str') { if (label !== undefined) return fail('a line takes one label'); label = x.v; }
    else if (x.k === 'kv') {
      if (x.key === 'label') { if (label !== undefined) return fail('a line takes one label'); label = String(x.v); }
      else if (x.key === 'name') return fail(`a line keeps its name: to draw another line called ${x.v}, write it with its ends, as in a -- b name=${x.v}`);
      else if (OFFABLE.has(x.key) && typeof x.v === 'boolean') flags.push([x.key, x.v]);
      else if (x.key === 'arrow') { if (x.v === 'none') arrowNone = true; else if (x.v === 'end' || x.v === 'start' || x.v === 'mid') arrowAt = x.v; else return fail('arrow: mid, end, start or none'); }
      else if (x.key === 'mom' && x.v === '') upd.mom = '';
      else { const oe = edgeOption(x.key, x.v, upd); if (oe) return fail(oe); }
    }
    else if (x.k === 'word' && x.v === 'flip') flip = true;
    else if (x.k === 'word' && x.v === 'none') { if (style) return fail(`a line has one style; got "${style}" and "none"`); hide = true; }
    else if (x.k === 'word' && !style && ctx.isStyle(x.v)) { if (hide) return fail(`a line has one style; got "none" and "${x.v}"`); style = x.v; }
    else if (x.k === 'word' && ctx.isStyle(x.v)) return fail(`a line has one style; got "${style}" and "${x.v}"`);
    else if (x.k === 'word' && (x.v === 'above' || x.v === 'below')) { if (page && page !== x.v) return fail('a line is above or below, not both'); page = x.v; }
    else if (x.k === 'word' && EDGE_FLAGS.has(x.v)) {
      if (x.v === 'bend') upd.bend = upd.bend ?? 0.35;
      else if (x.v === 'arc') upd.bend = 0.5;
      else if (x.v === 'ccw') flags.push(['cw', false]);
      else flags.push([x.v, true]);
    }
    else if (x.k === 'word') {
      const near = closest(x.v, [...Object.keys(LINE_STYLES), ...Object.keys(ctx.styles || {}), 'none', ...EDGE_FLAGS, 'flip', 'above', 'below']);
      return fail(`unknown word "${x.v}"${near ? `; did you mean ${near}?` : ''} (a line takes a style, or none to leave it out, flags such as dressed, faint or flip, options and a label)`);
    }
    else if (x.k === 'pt') return fail(`unexpected point ${x.v.at ? `(${x.v.at.join(', ')})` : `+(${x.v.rel.join(', ')})`}: a line keeps its ends; to move them, change the vertices`);
    else return fail(`unexpected "${x.v ?? x.k}"`);
  }
  if (page && (upd.side === 'left' || upd.side === 'right')) return fail(`${page} already places the label: drop side=${upd.side}`);
  // flags in the order written; one turned off stays off (false), so that a style's own double or heavy stays off too
  for (const [f, v] of flags) {
    if (!v) { o[f] = false; continue; }
    o[f] = true;
    if (f === 'dressed') delete o.bare; if (f === 'bare') delete o.dressed; if (f === 'heavy') delete o.thin; if (f === 'thin') delete o.heavy;
  }
  const isLoop = !!o.loop || (e.from.node && e.from.node === e.to.node && !e.from.anchor && !e.to.anchor);
  // bulge=0 makes the line straight, as bend=0 does
  if ('bulge' in upd && +upd.bulge === 0) { delete upd.bulge; upd.bend = 0; }
  if ('bend' in upd || 'bulge' in upd) { delete o.bend; delete o.bulge; }
  if (page) {
    delete o.above; delete o.below; o[page] = true;
    if (isLoop) delete o.dir;
    if (o.side === 'left' || o.side === 'right') delete o.side;
    // above or below now gives the arc's side: a template's signed bend keeps its size; side=in or out stays, as it
    // counts from the curve
    if (o.bend != null && !('bend' in upd)) o.bend = Math.abs(+o.bend);
  }
  for (const [k, v] of Object.entries(upd)) o[k] = v;
  const curved = !isLoop && bent(o);
  if ('dir' in upd && isLoop) { delete o.above; delete o.below; }
  if ('bend' in upd && +upd.bend === 0) { delete o.bend; if (!isLoop && (o.side === 'in' || o.side === 'out')) delete o.side; }
  if (o.mom === '' || o.mom === false) { delete o.mom; delete o.momside; delete o.momdir; delete o.mompos; }
  // a label or a momentum arrow the author gives by name (an arrow the template drew, given again, stays the template's),
  // and a momside=, a page word or an arrow=none the author gives
  const byName = { label: !!e.placed?.label, mom: !!e.placed?.mom, momside: !!e.placed?.momside, page: !!e.placed?.page || !!page, arrow: arrowNone ? true : !arrowAt && !flip && !!e.placed?.arrow };
  if (label === '') {
    delete o.label;
    // its place goes with it, a side, and above or below on a straight line (on an arc they place the arc, on a loop
    // its direction), unless the same statement gives them: the line goes back to its own side (the renderer's, from
    // the template's place), which a label given again takes and a momentum arrow the other side of
    if (!page && !('side' in upd)) {
      delete o.side;
      if (!curved && !isLoop) { delete o.above; delete o.below; }
    }
  } else if (label !== undefined) { o.label = label; byName.label = true; }
  if (upd.mom && !e.opts.mom) byName.mom = true;
  if ('momside' in upd) byName.momside = true;
  byName.label = byName.label && !!o.label; byName.mom = byName.mom && !!o.mom; byName.momside = byName.momside && !!o.momside;
  byName.page = byName.page && !!(o.above || o.below);
  // the template's own words: above or below places the label of a straight line it drew, and gives way where the author
  // curves the line without a page word, as bend= says which way it bulges, and comes back with a label of the template's
  // when the line is straight again; the word of an arc it drew comes back when the line is curved again
  if (tpl?.word && !byName.page && !isLoop) {
    if (!tpl.arc && curved) { delete o.above; delete o.below; }
    else if (tpl.arc ? curved : !curved && o.label && !byName.label && !o.side) { delete o.above; delete o.below; o[tpl.word] = true; }
  }
  // a side=left or right the author gives replaces a page word on a straight line (in or out means nothing there, and is
  // an error unless the line is curved later)
  if (!curved && !isLoop && !page && (o.side === 'left' || o.side === 'right')) { delete o.above; delete o.below; }
  turnArrow(term, e, o, tpl, byName);
  // a label given by name without a place goes where the template's own option would put it (opts.place), and a momentum
  // arrow given by name to a line without a label sits where a label given now would go along it (on a rung that passes
  // over a line, clear of it), and on the other side (the renderer's own side, from the same place). The place fills in
  // what the line does not have (a pos= or dist= of the author's stays), as far as it fits the line as drawn now: left
  // or right on any line but a loop, as a side the template gave holds on a line curved by name; above or below on a
  // straight line; in or out on an arc or a loop. A side of the line's own (side=, or above or below on a straight line)
  // replaces the place's side, and the rest of the place still fills: on an arc, above and below place the arc.
  const pl = o.place, keys = [];
  if (pl && (byName.label || byName.mom || (tpl && o.label))) {
    const straight = !curved && !isLoop, sided = !!o.side || (straight && !!(o.above || o.below));
    // (a line steeper than 45° has no above or below)
    const chord = straight ? chordOf(term, e) : null, steep = !!chord && Math.abs(chord[1]) > Math.abs(chord[0]) + 1e-6;
    const fits = (k, v) => (k === 'above' || k === 'below' ? straight && !sided && !steep
      : k === 'side' ? !sided && (v === 'left' || v === 'right' ? !isLoop && !pl.above && !pl.below && !o.above && !o.below : !straight) : true);
    for (const [k, v] of Object.entries(pl)) {
      // (a label takes the whole place, with the arrow's part where it has one; an arrow on a line the template labels
      // takes the arrow's part only, and on a line without a label the label's place along the line too;
      // and a label of the template's that lost its side to the author's takes it back where the author's is gone)
      const takes = byName.label ? k !== 'mompos' || !!o.mom : !o.label ? k === 'pos' || k === 'mompos' : (k === 'mompos' && byName.mom) || (k === 'side' && tpl);
      if (v == null || o[k] != null || !fits(k, v) || !takes) continue;
      o[k] = v; keys.push(k);
    }
  }
  const filled = label !== undefined && label !== '' && keys.some((k) => !was.has(k));
  // the style, and with it the arrow (no memory: what the line has now decides)
  let newStyle = e.style, hidden = !!e.hidden;
  if (hide) hidden = true;
  if (style) {
    const st0 = resolveStyle(e.style, e.opts, ctx.styles), st1 = resolveStyle(style, o, ctx.styles);
    const had = e.opts.arrow || (st0 && st0.arrow ? (e.opts.flip ? 'back' : 'fwd') : 'none');
    if (st1 && UNDIRECTED.has(st1.base)) o.arrow = 'none';
    else if (st1 && st1.arrow && !(st0 && st0.arrow) && had === 'none') o.arrow = 'fwd';
    else o.arrow = had;
    delete o.flip;
    newStyle = style; hidden = false;
  }
  if (arrowAt) {
    if (arrowAt === 'mid') delete o.arrowAt; else o.arrowAt = arrowAt;
    // a fermion line without an arrow (a template's leg) gets one, along its written direction
    const st = resolveStyle(newStyle, o, ctx.styles);
    if (st && st.arrow && o.arrow === 'none') o.arrow = 'fwd';
  }
  if (flip) {
    const st = resolveStyle(newStyle, o, ctx.styles);
    const cur = o.arrow || (st && st.arrow ? (o.flip ? 'back' : 'fwd') : 'none');
    if (st && UNDIRECTED.has(st.base)) return fail(`flip turns a line's arrow round, and a ${st.base} line carries none`);
    if (cur === 'none') return fail("flip turns a line's arrow round, and this line has none");
    o.arrow = cur === 'fwd' ? 'back' : 'fwd'; delete o.flip;
  }
  if (byName.arrow) o.arrow = 'none';
  const ml = momLone(o);
  if (ml) return fail(ml);
  // the line keeps the line of the statement that drew it; a drawing error is reported at the last change that restyled
  // or reshaped it or moved its label or momentum arrow (a change of its label's text alone does none of these, but a
  // label that takes its place from the template places it)
  const looks = !!style || hide || flip || flags.length > 0 || (page && (curved || isLoop)) || arrowNone || !!arrowAt || Object.keys(upd).some((k) => !['label', 'pos', 'dist', 'side', 'mom', 'momside', 'momdir', 'mompos'].includes(k));
  const placed = looks || !!page || filled || Object.keys(upd).some((k) => ['pos', 'dist', 'side', 'mom', 'momside', 'momdir', 'mompos'].includes(k));
  const ne = { ...e, style: newStyle, opts: o, ...(placed ? { changed: s.line } : {}) };
  const given = Object.fromEntries(Object.entries(byName).filter(([, v]) => v));
  if (tpl) given.tpl = tpl;
  if (Object.keys(given).length) ne.placed = { ...given, keys }; else delete ne.placed;
  if (hidden) ne.hidden = true; else delete ne.hidden;
  term.edges[idx] = ne;
  // a template's title (the accessible description) may no longer hold once a line looks different: the lines describe
  // the diagram instead; a new label or place keeps it
  if (looks && !term.titleGiven) term.title = null;
}

/** A statement after an equation template: it changes, by name, a vertex or a line of every term that has it. */
function changeEquation(eq, s, ctx) {
  const t = tokenize(s.text), w0 = t[0]?.k === 'word' ? t[0].v : null;
  const err = (m) => ctx.errors.push({ message: m, line: s.line });
  const terms = eq.terms.filter((tm) => tm && !tm.ellipsis);
  const names = [...new Set(terms.flatMap((tm) => [...vertexNamesOf(tm), ...lineNamesOf(tm)]))];
  if (w0 && t.length === 1 && terms.some((tm) => tm.lines(w0).length)) return err(`line "${w0}": write what changes, as in ${w0} photon, ${w0} below or ${w0} "label"`);
  const adds = !w0 || t.length < 2 || t[1].k === 'op' || (t[1].k === 'word' && t[1].v === 'at') || RESERVED.has(w0) || TEMPLATES[w0];
  if (adds) return err(`after an equation template, a statement changes a vertex or a line of its terms by name (the names: ${names.join(', ')}); to add to a term, write the equation out by hand`);
  const hit = terms.filter((tm) => vertexName(tm, w0) || tm.lines(w0).length);
  if (!hit.length) {
    const near = closest(w0, names);
    return err(`no vertex or line "${w0}" in the terms of this equation${near ? `; did you mean ${near}?` : ''} (the names: ${names.join(', ')})`);
  }
  for (const tm of hit) statement(tm, s, ctx);
}

/**
 * A template's momentum arrow given a side (momside=, from the written direction) stays outside its arc, or inside,
 * however the arc is turned over, and goes opposite the label on a line made straight; the author's momside= and an arrow
 * of the author's stay as given. tpl: what the template drew, byName: what the author gave (see changeLine).
 */
function turnArrow(term, e, o, tpl, byName) {
  if (!tpl?.momside || !o.mom || byName.mom || byName.momside) return;
  const now = arcSideOf(term, e, o);
  if (tpl.side == null || now === tpl.side) o.momside = tpl.momside; // a line the template drew straight keeps it
  else if (now == null) delete o.momside;
  else o.momside = tpl.momside === 'left' ? 'right' : 'left';
}

/** The side of its written direction (1 left, -1 right) a line's arc bulges to, from its page word and ends or its signed bend; null where it is straight or a loop. */
function arcSideOf(term, e, o) {
  if (o.loop || (e.from.node && e.from.node === e.to.node && !e.from.anchor && !e.to.anchor)) return null;
  const b = +o.bend || 0;
  if (!b && o.bulge == null) return null;
  if (!o.above && !o.below) return b ? Math.sign(b) : null;
  const c = chordOf(term, e);
  if (!c || Math.abs(c[0]) < 1e-9) return null;
  // above is on the left of a line written left to right
  return (o.above ? 1 : -1) * Math.sign(c[0]);
}

/** A line's chord in units, [dx, dy] from its first end to its second (y up), or null where an end has no place yet. */
function chordOf(term, e) {
  const at = (ep) => (ep.at ? ep.at : ep.node ? (() => { const n = term.vertex(ep.node); return n ? [n.x, n.y] : null; })() : null);
  const A = at(e.from), B = e.to.rel && at(e.from) ? [at(e.from)[0] + e.to.rel[0], at(e.from)[1] + e.to.rel[1]] : at(e.to);
  return A && B ? [B[0] - A[0], B[1] - A[1]] : null;
}
