// Templates: whole diagrams (or equations) from one line, e.g.  ladder n=4 pp  or  exciton vertex=charge.
// Each template lists its options with defaults (the default fixes the option's type) and builds a Term
// or an Equation in diagram units, main line on y = 0. Bare words in `flags` set several options at once.

import { Term, Equation, ELLIPSIS, SHAPES } from './model.js';
import * as G from './geometry.js';

// a line's own place: the side, above or below its template gives it, kept as its place (opts.place, see placed) where
// the template gives none, so that a label taken away and given again by the line's name goes back there
const ownPlace = (o) => {
  if (o.place) return o;
  const pl = {};
  for (const k of ['side', 'above', 'below']) if (o[k]) pl[k] = o[k];
  return Object.keys(pl).length ? { ...o, place: pl } : o;
};
const term = (title) => {
  const t = new Term(); t.title = title;
  const edge = t.edge.bind(t);
  t.edge = (from, to, style, opts = {}, name = null) => edge(from, to, style, ownPlace(opts), name);
  return t;
};
const flipOf = (dir) => dir === 'left';

// Four-point vertices: boxes BOX_W x BOX_H units. Their corner ports sit 0.2 units in from each corner
// (see render.js), that is PAIR above and below the centre, so two-particle lines run at y = ±PAIR.
const BOX_W = 0.9, BOX_H = 1.3, PAIR = BOX_H / 2 - 0.2;

// external stubs show the same length beyond every kind of vertex: STUB units past its rim (40 px per unit assumed
// for the small glyphs, whose size is fixed in px)
const STUB = 0.5;
const rimUnits = (shape) => { const sh = SHAPES[shape] || SHAPES.dot; return sh.ru ?? (sh.wu != null ? sh.wu / 2 : (sh.r || 0) / 40); };
// a count as drawn, and its noun: 1 rung, 2 rungs
const plural = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;
// a number to four decimals, as By hand writes it
const q4 = (v) => +v.toFixed(4);
const stubLen = (shape) => STUB + rimUnits(shape);

// The names of the lines. Every line a template draws has a name (the fifth argument of t.edge), fixed by the
// diagram's structure: options that change a style, dressed and dir= never rename a line. A line takes the symbol of
// what the template draws there by default (G an electron, F a phonon, D a photon, W the screened interaction, v the
// Coulomb one, U an impurity); lines that a count sets are numbered from 1 even when there is one (W1), left to right
// (bottom to top standing up). An external line is a leg, named after its particle: in-leg where it comes in, out-leg
// where it goes out, as the vertices in and out are (in1-leg, out2-leg, … where there are several), so that dir=left
// swaps them as it swaps the vertices. Electron lines that run together take their roles (top and bottom, left and
// right, outer and inner), and a line cut into pieces numbers them, top1, top2, … (a lone piece keeps the role's
// name). No line takes a name its term gives a vertex or an alias.

/**
 * A label and the place its option gives it, such as below the line. The place is kept on the line (opts.place) with
 * or without a label, so that a label given later by the line's name goes where the option would have put it. The
 * renderer reads only the label's own words.
 */
const placed = (label, place) => ({ ...(label ? { label, ...place } : {}), place: { ...place } });

/** Short external line with no arrow, from the vertex towards dx (units). */
function stub(t, v, x, y, dx, style = 'fermion', opts = {}, name = null) {
  const p = t.pt(x + dx, y);
  if (dx < 0) t.edge(p, v, style, { arrow: 'none', ...opts }, name); else t.edge(v, p, style, { arrow: 'none', ...opts }, name);
}

/**
 * Two-particle propagation between x0 and x1: top line rightwards, bottom line leftwards (ph) or rightwards (pp).
 * The last argument names the two lines, the top one first.
 */
function pair(t, A, B, C, D, ch, p, labels = {}, [top, bottom] = ['top', 'bottom']) {
  // A -> B on top; bottom between C (left) and D (right)
  t.edge(A, B, p.line, { dressed: p.dressed, label: labels.top || '' }, top);
  if (ch === 'pp') t.edge(C, D, p.line, { dressed: p.dressed, label: labels.bottom || '', side: 'right' }, bottom);
  else t.edge(D, C, p.line, { dressed: p.dressed, label: labels.bottom || '' }, bottom);
}

// the legs of a four-point vertex: the particles come in on the left and go out on the right, numbered from the top
const CORNER_LEGS = { nw: 'in1-leg', sw: 'in2-leg', ne: 'out1-leg', se: 'out2-leg' };
/** A four-point vertex (box) at (x, y) with legs of length `leg` on the requested corners, named by `legNames`. */
function vertex4(t, name, x, y, p, ch, { label, legs = 'nw sw ne se', leg = 0.7, color } = {}, legNames = CORNER_LEGS) {
  t.node(name, x, y, 'box', { label, color: color || p.color, w: BOX_W, h: BOX_H });
  const into = { nw: true, ne: false, sw: ch !== 'pp' ? false : true, se: ch !== 'pp' };
  for (const c of legs.split(/\s+/).filter(Boolean)) {
    const west = c.endsWith('w'), cy = y + (c.startsWith('n') ? PAIR : -PAIR);
    const P = t.pt(x + (west ? -BOX_W / 2 - leg : BOX_W / 2 + leg), cy);
    const left = west ? P : `${name}.${c}`, right = west ? `${name}.${c}` : P;
    // a leg written left to right; flip it when the particle runs leftwards
    t.edge(left, right, p.line, { dressed: p.dressed, flip: west ? !into[c] : into[c] }, legNames[c]);
  }
}

/**
 * A polarization bubble from a (x0) to b (x0 + w), optionally with m ladder rungs inside. Returns [a, b].
 * `nm(role, i)` names its lines: role top, bottom or W, and i the piece or rung from the left (none for a lone piece).
 */
function bubble(t, x0, w, p, k, nm) {
  const a = t.node(`a${k}`, x0, 0, p.left || p.vertex), b = t.node(`b${k}`, x0 + w, 0, p.right || p.vertex);
  const m = Math.max(0, Math.round(p.ladder || 0));
  if (!m) {
    t.edge(a, b, p.line, { bend: 0.4, dressed: p.dressed, label: k === 0 ? p.top : '' }, nm('top'));
    t.edge(b, a, p.line, { bend: 0.4, dressed: p.dressed, label: k === 0 ? p.bottom : '' }, nm('bottom'));
    if (p.label && k === 0) t.text(p.label, x0 + w / 2, 0);
    return [a, b];
  }
  // lens: both lines on one circle through a and b; rungs vertical between them
  const s = Math.max(0.6, 0.2 * w), R = (w * w / 4 + s * s) / (2 * s), cx = x0 + w / 2, cy = s - R;
  const yAt = (x) => cy + Math.sqrt(Math.max(0, R * R - (x - cx) ** 2));
  const top = [{ n: a, x: x0, y: 0 }], bot = [{ n: a, x: x0, y: 0 }];
  // (the points and bends to four decimals, as By hand writes them, so that its picture is this one at any unit)
  for (let i = 1; i <= m; i++) {
    const x = q4(x0 + (w * i) / (m + 1)), y = q4(yAt(x));
    top.push({ n: t.node(`t${k}_${i}`, x, y, 'dot'), x, y });
    bot.push({ n: t.node(`u${k}_${i}`, x, -y, 'dot'), x, y: -y });
  }
  top.push({ n: b, x: x0 + w, y: 0 }); bot.push({ n: b, x: x0 + w, y: 0 });
  const bendOf = (P, Q) => { const c = Math.hypot(Q.x - P.x, Q.y - P.y); return q4((R - Math.sqrt(Math.max(0, R * R - c * c / 4))) / c); };
  // the pieces numbered from the left: the bottom line is drawn from b, so its last piece (from u1 to a) is bottom1
  for (let i = 0; i <= m; i++) t.edge(top[i].n, top[i + 1].n, p.line, { bend: bendOf(top[i], top[i + 1]), dressed: p.dressed, label: k === 0 && i === 0 ? p.top : '' }, nm('top', i + 1));
  for (let i = m + 1; i > 0; i--) t.edge(bot[i].n, bot[i - 1].n, p.line, { bend: bendOf(bot[i], bot[i - 1]), dressed: p.dressed, label: k === 0 && i === 1 ? p.bottom : '' }, nm('bottom', i));
  for (let i = 1; i <= m; i++) t.edge(top[i].n, bot[i].n, p.rung, { label: k === 0 && i === 1 ? p.rungLabel : '' }, nm('W', i));
  return [a, b];
}

// ---------- mirror images ----------
// Templates whose two ends differ are built for one direction of travel and mirrored for the other. A mirror
// keeps every line's ends and arrow; it negates x, swaps left and right in sides, anchors and directions,
// turns a signed bend over (a bend that above / below already places stays as it is), and marks every line
// mirrored, which turns over the side a straight line takes where nothing places its label.
const MIRROR_DIR = { left: 'right', right: 'left', e: 'w', w: 'e', ne: 'nw', nw: 'ne', se: 'sw', sw: 'se', start: 'end', end: 'start' };
const mirrorDir = (d) => (d == null ? d : MIRROR_DIR[d] ?? (isFinite(parseFloat(d)) ? String(180 - parseFloat(d)) : d));
function mirror(t) {
  for (const n of t.nodes.values()) {
    n.x = -n.x;
    if (n.opts.pos != null) n.opts.pos = mirrorDir(n.opts.pos);
    if (n.opts.dir != null) n.opts.dir = mirrorDir(n.opts.dir);
    // a triangle that no dir= turns points right; on a vertex of a mirror image the renderer points it left, a shape
    // given later by the vertex's name too
    n.mirrored = !n.mirrored;
  }
  for (const x of t.texts) { x.x = -x.x; if (x.opts.anchor) x.opts.anchor = mirrorDir(x.opts.anchor); }
  const ep = (e) => (e.at ? { at: [-e.at[0], e.at[1]] } : e.rel ? { rel: [-e.rel[0], e.rel[1]] } : e.anchor ? { ...e, anchor: mirrorDir(e.anchor) } : e);
  for (const e of t.edges) {
    e.from = ep(e.from); e.to = ep(e.to);
    const o = e.opts;
    if (o.bend && !o.above && !o.below) o.bend = -o.bend;
    // a straight line's label goes on the left of its written direction where nothing places it, and its momentum arrow
    // on the other side: the renderer takes the right instead on a line of a mirror image (e.mirrored), labelled or not,
    // so that a label or an arrow given later by the line's name is mirrored too, and a label still moves clear of
    // another as it would (above and below, which name sides of the page, stay as they are)
    e.mirrored = !e.mirrored;
    if (o.side === 'left' || o.side === 'right') o.side = mirrorDir(o.side);
    // the place a label given later by the line's name takes (opts.place) turns over too
    const pl = o.place;
    if (pl?.side === 'left' || pl?.side === 'right') o.place = { ...pl, side: mirrorDir(pl.side) };
    if (o.momside) o.momside = mirrorDir(o.momside);
    if (o.dir != null) o.dir = mirrorDir(o.dir);
  }
  return t;
}

/** Move a whole term up by dy units. */
function shiftY(t, dy) {
  for (const n of t.nodes.values()) n.y += dy;
  for (const x of t.texts) x.y += dy;
  for (const e of t.edges) for (const k of ['from', 'to']) if (e[k].at) e[k] = { at: [e[k].at[0], e[k].at[1] + dy] };
  return t;
}

// ---------- the names of the outer vertices ----------
// A template with a vertex where the particle (or the external line) comes in and another where it goes out calls
// them in and out; one with several lines coming in and going out calls them in1, in2, … and out1, out2, …, numbered
// from the top. Time runs from left to right, so in is on the left (at the bottom, standing up) unless dir=left turns
// the particle round. The names these vertices had before (a and b, a0 and b2, t1 and u3, …) still work: they are
// kept as aliases, which a statement can use wherever it names a vertex (parse.js, render.js and expand.js read them).
/**
 * Give vertices of t their outer names: `names` maps an outer name to the vertex's present name. A vertex given two
 * outer names (the one top vertex of a ladder of one rung is in1 and out1) takes the first and answers to the second.
 */
function ports(t, names) {
  const renamed = new Map(), aliases = (t.aliases ??= new Map());
  for (const [outer, old] of Object.entries(names)) {
    if (renamed.has(old)) aliases.set(outer, renamed.get(old));
    else if (t.nodes.has(old)) renamed.set(old, outer);
  }
  if (!renamed.size) return t;
  // in place, so that the vertices keep their order (By hand writes them in it)
  t.nodes = new Map([...t.nodes].map(([k, n]) => (renamed.has(k) ? [renamed.get(k), { ...n, name: renamed.get(k) }] : [k, n])));
  const ep = (e) => (e.node && renamed.has(e.node) ? { ...e, node: renamed.get(e.node) } : e);
  for (const e of t.edges) { e.from = ep(e.from); e.to = ep(e.to); }
  for (const [old, outer] of renamed) aliases.set(old, outer);
  return t;
}
/** Outer names for vertices that keep their own names: `names` maps an outer name to a vertex's name. */
function alias(t, names) {
  const aliases = (t.aliases ??= new Map());
  for (const [outer, name] of Object.entries(names)) aliases.set(outer, name);
  return t;
}
/** A template drawn round one vertex, where the particle comes in and goes out: in and out both name it. */
const onePort = (t, name) => alias(t, { in: name, out: name });
/** The ends of the particle's line from a to b, or from b to a when dir=left turns it round. */
const inOut = (p, a = 'a', b = 'b') => (flipOf(p.dir) ? { in: b, out: a } : { in: a, out: b });
/** The names of the legs at the ends that inOut() gives, by the vertex they reach: in-leg at in, out-leg at out. */
const legsAt = (io) => ({ [io.in]: 'in-leg', [io.out]: 'out-leg' });

// A vertex triangle (Hedin's Γ). Lines run into it and end inside, where the triangle (drawn over them) hides
// their ends, so single and double lines alike stop exactly on its edge. The two electron lines enter its far
// side PAIR above and below its axis, the heights at which they leave a box; that side is taller than 2 PAIR.
// Its corners reach well past the lines' outer strands, so that a strand never pokes out of a sloping edge.
const TRI_R = 0.66, INSIDE = 0.07, TIP_IN = 0.25;
/** Line ends at a triangle centred at (x, y) that points left or right: tip (boson), a and b (electrons, h above and below), side. */
function triEnds(x, y, dir, h = PAIR) {
  const s = dir === 'left' ? 1 : -1, side = x + (s * TRI_R) / 2;
  return { tip: [x - s * (TRI_R - TIP_IN), y], a: [side - s * INSIDE, y + h], b: [side - s * INSIDE, y - h], side };
}
/** Arrow and label halfway along the part of a line that shows, when `hidden` units of its `from` end are inside a shape. */
const shown = (hidden, visible, hiddenAtStart = true) => (hiddenAtStart ? hidden + visible / 2 : visible / 2) / (hidden + visible);

/** Spin labels for the GT diagrams, or none. */
const spins = (p) => (p.spin ? { up: p.up, down: p.down } : { up: '', down: '' });
const lab = (label, where) => placed(label, { [where]: true });
// labels under the arrowless legs sit as far from the line as those beside an arrowhead, so that the spin labels
// along a base line share one height (ARROW_CLEAR + 4 px in render.js)
const legLab = (label) => placed(label, { below: true, dist: 9.85 });

// GT self-energies, built for an electron that runs from right to left (the paper's figures) and mirrored
// for dir=right. Points are numbered as in Müller, Blügel and Friedrich, PRB 100, 045130 (2019):
// Σ(13) = −i T(12,34) G(24), the T matrix a ladder between the line 1–3 (spin σ, the external electron) and
// the line 2–4 (spin σ′ = −σ), closed by the G from 4 back to 2. (The paper's Eq. 1 prints G(42); with its
// K(12,34) = iG(13)G(42) the line 2–4 inside T already runs from 2 to 4, so the loop closes with G(24), as its
// Fig. 3 draws.)
// The lines are named by the paper's points, whatever dir= is: the arch's rungs W1 (C–D), W2 … W{n+1} (o_k–i_k) and
// W{n+2} (A–B), which is page order with the default dir=right; the closed forms' rungs W_k (b_k–t_k), and their pieces
// bottom_k and top_k from b_k and t_k towards the next rung or T (bottom and top when there is one), counted from b1,
// which is on the right with dir=right; the closing G; the external electron's legs, in-leg where it comes in (at D,
// or at b_n or T) and out-leg where it goes out (at A, or at b1).
function gtArch(t, p, ph, n) {
  // the arch widens with the number of rungs, so that the inner rail keeps room for its arrow between them
  const Ro = 2.0 + 0.2 * Math.max(0, n - 3), Ri = Ro - 0.8, d = Math.PI / (n + 1), sp = spins(p);
  const ang = Array.from({ length: n + 2 }, (_, k) => k * d);
  const name = (outer, k) => (k === 0 ? (outer ? 'D' : 'C') : k === n + 1 ? (outer ? 'A' : 'B') : `${outer ? 'o' : 'i'}${k}`);
  // (the points to four decimals, as By hand writes them)
  const O = ang.map((th, k) => t.node(name(true, k), q4(Ro * Math.cos(th)), q4(Ro * Math.sin(th))));
  const I = ang.map((th, k) => t.node(name(false, k), q4(Ri * Math.cos(th)), q4(Ri * Math.sin(th))));
  const dl = { dressed: p.dressed };
  // each rail is one half circle through its rung vertices, as in the paper, with one arrow at the top (just
  // past the top rung when there is one)
  const ta = n % 2 ? q4(0.5 + 0.5 / (n + 1)) : 0.5;
  // the outer rail continues the external electron (σ) from D over the top to A
  t.edge(O[0], O[n + 1], p.line, { ...dl, bend: -0.5, arrowPos: ta, ...placed(sp.up, { side: 'out', pos: 0.85 }) }, 'outer');
  // the inner rail (σ′) runs against it for a particle–hole T matrix (B → C), with it for particle–particle
  const [i0, i1] = ph ? [I[n + 1], I[0]] : [I[0], I[n + 1]];
  t.edge(i0, i1, p.line, { ...dl, bend: ph ? 0.5 : -0.5, arrowPos: ta, ...placed(sp.down, { side: 'in', pos: ph ? 0.15 : 0.85 }) }, 'inner');
  // the two end rungs lie along the base line, the others are radial
  t.edge(O[n + 1], I[n + 1], p.rung, lab(p.rungLabel, 'below'), `W${n + 2}`);
  for (let k = 1; k <= n; k++) t.edge(O[k], I[k], p.rung, {}, `W${k + 1}`);
  t.edge(I[0], O[0], p.rung, {}, 'W1');
  // the electron after the spin flip (σ′) closes the T matrix along the base line: C → B, or B → C (a hole) for pp
  const [g0, g1] = ph ? [I[0], I[n + 1]] : [I[n + 1], I[0]];
  t.edge(g0, g1, p.line, { ...dl, ...lab(sp.down, 'below') }, 'G');
  if (p.legs) {
    stub(t, O[n + 1], -Ro, 0, -stubLen('dot'), 'fermion', legLab(sp.up), 'out-leg');
    stub(t, O[0], Ro, 0, stubLen('dot'), 'fermion', legLab(sp.up), 'in-leg');
  }
  if (p.label) t.text(p.label, 0, 0.42 * Ri);
}

/** Closed ladder (form=ladder, n rungs) or closed T box (form=box, after n rungs). */
function gtClosed(t, p, ph, n, box) {
  const y = PAIR, s = box ? 0.9 : 1.0, TW = 1.3, sp = spins(p), dl = { dressed: p.dressed };
  const xs = Array.from({ length: n }, (_, k) => k * s);
  const bot = xs.map((x, k) => t.node(`b${k + 1}`, x, -y)), top = xs.map((x, k) => t.node(`t${k + 1}`, x, y));
  const xT = n ? xs[n - 1] + 0.9 + TW / 2 : 0;
  if (box) t.node('T', xT, 0, 'box', { label: p.T, color: p.color, w: TW, h: BOX_H });
  // line 1–3 (σ): from the right end leftwards; line 2–4 (σ′): rightwards for ph, leftwards for pp
  const B = box ? [...bot, 'T.sw'] : bot, U = box ? [...top, 'T.nw'] : top;
  // piece k runs from b_k (t_k) towards the next rung or T
  const piece = (role, k) => (B.length === 2 ? role : `${role}${k}`);
  for (let k = B.length - 1; k > 0; k--) t.edge(B[k], B[k - 1], p.line, dl, piece('bottom', k));
  for (let k = 0; k + 1 < U.length; k++) { if (ph) t.edge(U[k], U[k + 1], p.line, dl, piece('top', k + 1)); else t.edge(U[k + 1], U[k], p.line, dl, piece('top', k + 1)); }
  for (let k = 0; k < n; k++) t.edge(bot[k], top[k], p.rung, { label: k === 0 ? p.rungLabel : '' }, `W${k + 1}`);
  // the closing G (σ′) from 4 over the top to 2
  const four = box ? 'T.ne' : top[n - 1], two = n ? top[0] : 'T.nw';
  // a double closing line leaves the corner dot more steeply, so that its strands clear the rail's
  const arc = { ...dl, above: true, bend: !n ? 0.5 : p.dressed ? 0.42 : box ? 0.36 : 0.33, ...(sp.down ? { label: sp.down } : {}) };
  if (ph) t.edge(four, two, p.line, arc, 'G'); else t.edge(two, four, p.line, arc, 'G');
  const x1 = n ? 0 : -TW / 2, x3 = box ? xT + TW / 2 : xs[n - 1];
  if (p.legs) {
    stub(t, n ? bot[0] : 'T.sw', x1, -y, -stubLen('dot'), 'fermion', legLab(sp.up), 'out-leg');
    stub(t, box ? 'T.se' : bot[n - 1], x3, -y, stubLen('dot'), 'fermion', legLab(sp.up), 'in-leg');
  }
  if (!p.numbers) return;
  // the paper's numbers: 1, 2 at the left end, 3, 4 at the right end, 5, 6, ... inside, bottom before top
  const num = (nd, label, pos) => { const o = t.nodes.get(nd).opts; o.label = label; o.pos = pos; o.size = 12.5; };
  const corner = (label, x, yy, anchor) => t.text(label, x, yy, { size: 12.5, anchor });
  let next = 5;
  for (let k = 0; k < n; k++) {
    const end = k === 0 ? 'w' : !box && k === n - 1 ? 'e' : null;
    const [lb, lt] = k === 0 ? ['1', '2'] : !box && k === n - 1 ? ['3', '4'] : [String(next++), String(next++)];
    num(bot[k], lb, end ? (p.legs ? `n${end}` : end) : 's');
    num(top[k], lt, end || 'n');
  }
  if (box) {
    const L = xT - TW / 2, R = xT + TW / 2, h = BOX_H / 2, low = p.legs ? -h + 0.43 : -h + 0.02;
    if (n) { corner(String(next++), L, -h - 0.28, 'middle'); corner(String(next++), L, h + 0.25, 'middle'); }
    else { corner('1', L - 0.1, low, 'end'); corner('2', L - 0.1, h - 0.02, 'end'); }
    corner('3', R + 0.1, low, 'start'); corner('4', R + 0.1, h - 0.02, 'start');
  }
}

// ---------- ladders of any number of lines (excitons, trions, biexcitons) ----------
/**
 * Parallel lines (e: electron, arrow along dir; h: hole, against it) with interaction rungs in columns. A
 * column is one pair of line numbers (12) or several that do not overlap (12+34). A rung between lines that
 * are not neighbours passes over the lines between them.
 */
function rails(t, p) {
  const sp = String(p.lines).trim().split(/\s+/).filter(Boolean);
  if (sp.length < 2) throw new Error('lines needs two particles at least, as in lines="e h"');
  const bad = sp.find((s) => s !== 'e' && s !== 'h');
  if (bad) throw new Error(`lines: "${bad}" is not e (an electron) or h (a hole)`);
  const m = sp.length;
  const cols = String(p.rungs).trim().split(/\s+/).filter(Boolean).map((tok) => {
    const col = tok.split('+').map((pr) => {
      const mm = /^(\d)-?(\d)$/.exec(pr);
      if (!mm) throw new Error(`rungs: "${pr}" is not two line numbers, as in 12 or 13 (lines count from the top)`);
      const i = Math.min(+mm[1], +mm[2]), j = Math.max(+mm[1], +mm[2]);
      if (i === j || i < 1 || j > m) throw new Error(`rungs: "${pr}" needs two different lines between 1 and ${m}`);
      return [i - 1, j - 1];
    }).sort((a, b) => a[0] - b[0]);
    for (let q = 1; q < col.length; q++) if (col[q][0] <= col[q - 1][1]) throw new Error(`rungs: the rungs of "${tok}" overlap; a column can only hold rungs side by side, as in 12+34`);
    return col;
  });
  const leg = 0.6, s = p.spacing, ys = sp.map((_, i) => ((m - 1) / 2 - i) * p.gap);
  const xs = cols.map((_, k) => leg + k * s), xe = cols.length ? xs[xs.length - 1] + leg : 2 * leg;
  const at = sp.map(() => new Map()), crossed = sp.map(() => new Set());
  cols.forEach((col, k) => col.forEach(([i, j]) => {
    for (const r of [i, j]) at[r].set(k, t.node(`v${r + 1}_${k + 1}`, xs[k], ys[r]));
    for (let r = i + 1; r < j; r++) crossed[r].add(k);
  }));
  // each line is cut at its vertices and where a rung passes over it, so that one arrow sits on each piece
  // and never under a crossing rung
  sp.forEach((kind, i) => {
    const P = [{ n: t.pt(0, ys[i]), x: 0, real: true }];
    xs.forEach((x, k) => { if (at[i].has(k)) P.push({ n: at[i].get(k), x, real: true }); else if (crossed[i].has(k)) P.push({ n: t.pt(x, ys[i]), x, real: false }); });
    P.push({ n: t.pt(xe, ys[i]), x: xe, real: true });
    const flip = (kind === 'h') !== flipOf(p.dir);
    // the names of the pieces of line r (ln, from the top), every drawn piece numbered from the left: the legs before
    // its first vertex and after its last are in{r}-leg and out{r}-leg (the other way round with dir=left, as the
    // vertices in{r} and out{r} are), in{r}-leg1, in{r}-leg2, … where rungs cut one; the pieces between are line{r}_1,
    // line{r}_2, … (line{r} when there is one), and so are those of a line with no vertex, which has no legs
    const ln = i + 1, vs = P.map((pt, s) => (pt.real && s > 0 && s < P.length - 1 ? s : -1)).filter((s) => s >= 0);
    const [first, last] = vs.length ? [vs[0], vs[vs.length - 1]] : [0, P.length - 1];
    const [L, R] = flipOf(p.dir) ? ['out', 'in'] : ['in', 'out'];
    const nameOf = (s) => {
      const run = (stem, k, of) => (of === 1 ? stem : `${stem}${stem.endsWith('leg') ? '' : '_'}${k}`);
      if (s < first) return run(`${L}${ln}-leg`, s + 1, first);
      if (s >= last) return run(`${R}${ln}-leg`, s - last + 1, P.length - 1 - last);
      return run(`line${ln}`, s - first + 1, last - first);
    };
    // the pieces between two vertices are one propagator: one arrow, on the longest piece
    for (let q = 0; q + 1 < P.length;) {
      let r = q + 1;
      while (!P[r].real) r++;
      let best = q;
      for (let s = q; s < r; s++) if (P[s + 1].x - P[s].x > P[best + 1].x - P[best].x + 1e-9) best = s;
      for (let s = q; s < r; s++) t.edge(P[s].n, P[s + 1].n, p.line, { dressed: p.dressed, flip, ...(s === best ? {} : { arrow: 'none' }) }, nameOf(s));
      q = r;
    }
  });
  let labels = String(p.labels).trim();
  if (labels === 'auto') labels = sp.map((s, i) => (sp.filter((x) => x === s).length > 1 ? `${s}_${sp.slice(0, i + 1).filter((x) => x === s).length}` : s)).join(' ');
  if (labels && labels !== 'none') labels.split(/\s+/).forEach((l, i) => { if (i < m) t.text(l, -0.15, ys[i], { anchor: 'end' }); });
  // the rung label goes on the first rung between neighbouring lines; on a rung that skips lines it sits between
  // the first two, never on a line the rung passes over (and so does a label given later by the rung's name)
  // the rungs are W1, W2, … column by column from the left, from the top in a column
  const all = cols.flat(), lab0 = all.find(([i, j]) => j - i === 1) || all[0];
  let w = 0;
  cols.forEach((col, k) => col.forEach((pr) => {
    const [i, j] = pr, label = pr === lab0 ? p.rungLabel : '';
    t.edge(at[i].get(k), at[j].get(k), p.rung, { over: j - i > 1, ...(j - i > 1 ? placed(label, { pos: q4(0.5 / (j - i)) }) : label ? { label } : {}) }, `W${++w}`);
  }));
  // the first and last vertex of each line, numbered from the top: in1 … and out1 …, in time order (dir=left runs
  // time from right to left); a line with one vertex has it as both
  const names = {};
  sp.forEach((_, r) => {
    const ks = [...at[r].keys()].sort((x, y) => x - y);
    if (!ks.length) return;
    const [first, last] = [at[r].get(ks[0]), at[r].get(ks[ks.length - 1])];
    [names[`in${r + 1}`], names[`out${r + 1}`]] = flipOf(p.dir) ? [last, first] : [first, last];
  });
  ports(t, names);
}

/** Accessible name of a ladder of lines, from its particles. */
function nameOf(lines) {
  const sp = String(lines).trim().split(/\s+/).filter(Boolean), ne = sp.filter((s) => s === 'e').length, nh = sp.length - ne;
  if (sp.length === 3 && ne === 2) return 'trion X⁻: ladder of two electrons and a hole';
  if (sp.length === 3 && nh === 2) return 'trion X⁺: ladder of two holes and an electron';
  if (sp.length === 4 && ne === 2) return 'biexciton: ladder of two electrons and two holes';
  return `ladder of the lines ${sp.join(' ')}`;
}

// ---------- self-energies standing up ----------
/**
 * A self-energy with its two vertices one above the other (vertical): the interaction runs straight up from a
 * (bottom) to b (top) and the electron arcs round on the right, in at the bottom from the left and out at the top
 * to the right (dir=left reverses the arrows). inner= puts a diagram inside the interaction, between c (below)
 * and d (above): chi, a response-function lens X, or bubble, a polarization bubble of two electron lines with
 * ladder= rungs inside. The interaction carries no arrow: an arrow marks a fermion, and a Coulomb line, W or a
 * phonon is none. The momentum it carries goes in its label, or beside it as a grey arrow with mom= (momOpts).
 * The lines are named in-leg and out-leg (the lower leg and the upper, or the other way round with dir=left), G (the
 * electron), `sym` (the interaction, its template's symbol), or sym1 and sym2 below and above an inner diagram, the
 * bubble's lines left and right (left1, left2, … from the bottom with rungs), and its rungs W1, W2, … from the bottom.
 */
function standing(t, p, { boson, label, innerLabel, bosonDressed = false, unit = 40 }, sym) {
  const inner = p.inner || '', n = Math.max(0, Math.round(p.ladder || 0));
  if (inner && inner !== 'chi' && inner !== 'bubble') throw new Error(`inner=${inner}: the inner diagrams are chi (a lens) and bubble (two electron lines)`);
  // a momentum arrow beside the interaction makes it longer (MOM_ROOM): room for an arrow and a label whose size is
  // fixed in px, so that below 40 px per unit the interaction and its inner diagram take more units, and keep their size in px
  const k = p.mom ? momScale(unit) : 1;
  // a bubble's rungs are spaced as in the bubbles lying down (chain()), so that a rung's label clears the next rung
  // (its points and sizes to four decimals, as By hand writes them, so that its picture is this one at any unit)
  const mid = q4(k * (!inner ? 0 : inner === 'chi' ? 1.4 : Math.max(1.4, 0.95 * (n + 1))));
  // (without mom=, a piece is 0.4 units at least, and 12 px, so that it still shows outside its vertices)
  const room = p.mom ? Object.fromEntries(Object.entries(MOM_ROOM).map(([key, v]) => [key, +(v * k).toFixed(2)])) : { h: 2.2, seg: 0.9, segOut: 0.9, segMin: Math.max(0.4, 12 / unit), hMin: 0 };
  const H = q4(+p.height > 0 ? +p.height : inner ? mid + 2 * (p.momside === 'out' ? room.segOut : room.seg) : room.h), seg = q4((H - mid) / 2);
  if (inner && seg < room.segMin - 1e-9) throw new Error(`height=${p.height} leaves no room for the interaction around the inner diagram${p.mom ? ' and the momentum arrow beside it' : ''}: give it ${Math.ceil((mid + 2 * room.segMin) * 100 - 1e-6) / 100} at least`);
  if (!inner && H < room.hMin - 1e-9) throw new Error(`height=${p.height} leaves no room for the momentum arrow beside the interaction: give it ${room.hMin} at least`);
  const dl = { dressed: p.dressed }, bo = bosonDressed ? { dressed: true } : {};
  if (inner === 'chi') t.node('X', 0, q4(H / 2), 'lens', { label: innerLabel, h: mid, w: q4(0.8 * k), pos: 'left' });
  const a = t.node('a', 0, 0, p.vertex), b = t.node('b', 0, H, p.vertex), legs = legsAt(inOut(p));
  // the legs are longer than a stub, so that their labels clear labels written on the vertices
  const leg = q4(1.1 + rimUnits(p.vertex));
  stub(t, a, 0, 0, -leg, 'fermion', placed(p.legLabel, { below: true }), legs.a);
  stub(t, b, 0, H, leg, 'fermion', placed(p.legLabel, { above: true }), legs.b);
  // the electron: up the right-hand side, its label outside the arc
  t.edge(a, b, p.line, { ...dl, bend: -0.36, label: p.G, flip: flipOf(p.dir) }, 'G');
  // the electron enters at a, or at b with dir=left: the momentum arrow points there
  const inA = !flipOf(p.dir);
  if (!inner) { t.edge(a, b, boson, { ...bo, label, ...momOpts(p, inA, { label, along: [0.3, 0.7] }) }, sym); return; }
  // the interaction in two pieces, written upwards so that their labels sit on the left; it meets the inner diagram
  // through the same coupling as the electron at a and b (a vertex of the dot kind; a dot otherwise)
  const vk = (SHAPES[p.vertex] || SHAPES.dot).kind === 'dot' ? p.vertex : 'dot';
  const c = t.node('c', 0, seg, vk), d = t.node('d', 0, q4(H - seg), vk);
  // with momside=out each piece has its label near a or b, and its arrow near the inner diagram
  t.edge(a, c, boson, { ...bo, label, ...momOpts(p, inA, { label, along: [0.25, 0.7] }) }, `${sym}1`);
  t.edge(d, b, boson, { ...bo, label: p.vtop || label, ...momOpts(p, inA, { mom: p.momtop || p.mom, label: p.vtop || label, along: [0.75, 0.3] }) }, `${sym}2`);
  if (inner === 'chi') return;
  // a bubble of two electron lines from c to d, the left one up, the right one down; rungs straight across
  const L = mid, s = Math.max(0.45, 0.32 * L), R = (L * L / 4 + s * s) / (2 * s), cy = seg + L / 2;
  const xAt = (y) => s - R + Math.sqrt(Math.max(0, R * R - (y - cy) ** 2));
  const ys = Array.from({ length: n }, (_, k) => q4(seg + (L * (k + 1)) / (n + 1)));
  const left = [c, ...ys.map((y, k) => t.node(`l${k + 1}`, -q4(xAt(y)), y)), d];
  const right = [c, ...ys.map((y, k) => t.node(`r${k + 1}`, q4(xAt(y)), y)), d];
  const P = (nm) => t.nodes.get(nm);
  const bendOf = (A, B) => { const q = Math.hypot(P(B).x - P(A).x, P(B).y - P(A).y); return q4((R - Math.sqrt(Math.max(0, R * R - q * q / 4))) / q); };
  // the pieces numbered from the bottom: the right line is drawn from d, so its last piece (from r1 to c) is right1
  const piece = (role, k) => (n ? `${role}${k}` : role);
  for (let k = 0; k + 1 < left.length; k++) t.edge(left[k], left[k + 1], p.line, { ...dl, bend: bendOf(left[k], left[k + 1]), ...(k === 0 && innerLabel ? { label: innerLabel } : {}) }, piece('left', k + 1));
  for (let k = right.length - 1; k > 0; k--) t.edge(right[k], right[k - 1], p.line, { ...dl, bend: bendOf(right[k], right[k - 1]) }, piece('right', k));
  for (let k = 1; k <= n; k++) t.edge(left[k], right[k], p.rung, { label: k === 1 ? p.rungLabel : '' }, `W${k}`);
}

// ---------- self-energies lying down, with a diagram inside the interaction ----------
/**
 * A self-energy lying down whose interaction holds an inner diagram, inner=chi or inner=bubble as standing up. The
 * electron runs straight from a to b; the interaction rises from a, crosses the top through the inner diagram, between c
 * (left) and d (right), and comes down to b, each piece turning through a quarter circle or less, inside the box between
 * its two ends. The interaction carries
 * no arrow (see standing()). `width` is the width= given, or null for one that fits the inner diagram. The pieces are
 * `sym`1 (left) and `sym`2 (right): vtop= and momtop= label the second, as they label the upper piece standing up. The
 * bubble's lines are top and bottom (top1, top2, … from the left with rungs), its rungs W1, W2, … from the left.
 */
function lying(t, p, { boson, label, innerLabel, bosonDressed = false, unit = 40, width = null }, sym) {
  const inner = p.inner, n = Math.max(0, Math.round(p.ladder || 0));
  if (inner !== 'chi' && inner !== 'bubble') throw new Error(`inner=${inner}: the inner diagrams are chi (a lens) and bubble (two electron lines)`);
  // as standing up: a momentum arrow beside the interaction makes its pieces longer, and keeps their size in px below 40 px per unit
  const k = p.mom ? momScale(unit) : 1;
  // (lengths to four decimals, as By hand writes them, so that its picture is this one to the px at any unit, and a
  // quarter turn's chord is 45° exactly, where the page words above and below still apply)
  const mid = q4(k * (inner === 'chi' ? 1.4 : Math.max(1.4, 0.95 * (n + 1))));
  // the bubble's lines on one circle, s from its axis at the middle (as standing up); the lens is 0.8 thick
  const s = Math.max(0.45, 0.32 * mid), R = (mid * mid / 4 + s * s) / (2 * s), half = inner === 'chi' ? 0.4 * k : s;
  // the inner diagram's axis is r above the electron line, with half a unit at least between them; each piece reaches
  // r across, so that it turns through a quarter circle, unless width= makes it wider or narrower
  const room = p.mom ? +((p.momside === 'out' ? MOM_ROOM.segOut : MOM_ROOM.seg) * k).toFixed(2) : 0.9;
  const r0 = q4(Math.max(room, half + 0.5)), segMin = p.mom ? +(MOM_ROOM.segMin * k).toFixed(2) : 0.6;
  const w = width ?? q4(mid + 2 * r0), across = width == null ? r0 : (w - mid) / 2;
  if (across < segMin - 1e-9) throw new Error(`width=${width} leaves no room for the interaction around the inner diagram${p.mom ? ' and the momentum arrow beside it' : ''}: give it ${Math.ceil((mid + 2 * segMin) * 100 - 1e-6) / 100} at least`);
  // a wider width= flattens the pieces until they leave the line at 60°; beyond that the inner diagram rises with the
  // width (r ≥ across tan 30°), so that they keep leaving it steeply and a zigzag's teeth stay clear of the electron line
  const r = width == null ? r0 : q4(Math.max(r0, across * Math.tan(Math.PI / 6)));
  const dl = { dressed: p.dressed }, bo = bosonDressed ? { dressed: true } : {};
  if (inner === 'chi') t.node('X', q4(w / 2), r, 'lens', { label: innerLabel, w: mid, h: q4(0.8 * k), dir: 'right', pos: 'above' });
  const legs = legsAt(inOut(p));
  const a = t.node('a', 0, 0, p.vertex), b = t.node('b', w, 0, p.vertex);
  // (the far end of the right-hand leg to four decimals too, where w + its length would carry a float's last digits)
  stub(t, a, 0, 0, -stubLen(p.vertex), 'fermion', legOpts(p), legs.a);
  t.edge(b, t.pt(q4(w + stubLen(p.vertex)), 0), 'fermion', { arrow: 'none', ...legOpts(p) }, legs.b);
  t.edge(a, b, p.line, { ...dl, label: p.G, side: 'right', flip: flipOf(p.dir) }, 'G');
  // the pieces meet the inner diagram through the same coupling as the electron at a and b (see standing())
  const vk = (SHAPES[p.vertex] || SHAPES.dot).kind === 'dot' ? p.vertex : 'dot';
  const c = t.node('c', q4(across), r, vk), d = t.node('d', q4(w - across), r, vk);
  // an arc from a vertex on the line to an end of the inner diagram, dx across and dy up: a quarter circle where dx = dy;
  // with more room across, the circle level where it meets the inner diagram (centred under that end), and with less,
  // the one upright where it leaves the line (centred on the line), the flatter of the two, so that it never leaves
  // the box between its ends. Its bend bulges out, to the left of a -> c and of d -> b.
  const bendOf = (dx, dy) => { const q2 = dx * dx + dy * dy, Rq = q2 / (2 * Math.min(dx, dy)); return q4((Rq - Math.sqrt(Math.max(0, Rq * Rq - q2 / 4))) / Math.sqrt(q2)); };
  // the electron enters at a, or at b with dir=left: the momentum arrow points there, on both pieces
  const inA = !flipOf(p.dir);
  t.edge(a, c, boson, { ...bo, bend: bendOf(t.nodes.get(c).x, r), label, ...momOpts(p, inA, { label }) }, `${sym}1`);
  t.edge(d, b, boson, { ...bo, bend: bendOf(w - t.nodes.get(d).x, r), label: p.vtop || label, ...momOpts(p, inA, { mom: p.momtop || p.mom, label: p.vtop || label }) }, `${sym}2`);
  if (inner === 'chi') return;
  // a bubble of two electron lines from c to d, the top one rightwards, the bottom one back; rungs straight across
  const cx = w / 2, yAt = (x) => s - R + Math.sqrt(Math.max(0, R * R - (x - cx) ** 2));
  const xs = Array.from({ length: n }, (_, i) => across + (mid * (i + 1)) / (n + 1));
  const top = [c, ...xs.map((x, i) => t.node(`t${i + 1}`, q4(x), q4(r + yAt(x)))), d];
  const bottom = [c, ...xs.map((x, i) => t.node(`u${i + 1}`, q4(x), q4(r - yAt(x)))), d];
  const P = (nm) => t.nodes.get(nm);
  const lensBend = (A, B) => { const l = Math.hypot(P(B).x - P(A).x, P(B).y - P(A).y); return q4((R - Math.sqrt(Math.max(0, R * R - l * l / 4))) / l); };
  // the pieces numbered from the left: the bottom line is drawn from d, so its last piece (from u1 to c) is bottom1
  const piece = (role, i) => (n ? `${role}${i}` : role);
  for (let i = 0; i + 1 < top.length; i++) t.edge(top[i], top[i + 1], p.line, { ...dl, bend: lensBend(top[i], top[i + 1]), ...(i === 0 && innerLabel ? { label: innerLabel } : {}) }, piece('top', i + 1));
  for (let i = bottom.length - 1; i > 0; i--) t.edge(bottom[i], bottom[i - 1], p.line, { ...dl, bend: lensBend(bottom[i], bottom[i - 1]) }, piece('bottom', i));
  for (let i = 1; i <= n; i++) t.edge(top[i], bottom[i], p.rung, { label: i === 1 ? p.rungLabel : '' }, `W${i}`);
}

// ---------- the momentum through the interaction ----------
// mom= draws the momentum an interaction carries as a grey arrow beside it (an arrowhead on the line would make it
// a fermion). The arrow points towards the vertex where the electron enters, the way q runs when the inner
// electron carries k+q, as in Σ(k) = i Σ_q v(q) G(k+q); momdir=back turns it round, for k−q. It sits inside, between
// the interaction and the electron, opposite the interaction's label, where a short momentum (q, Q) fits. momside=out
// puts it outside, for a longer one, and the label makes way: inside an arc, which has room for it, or along a
// straight interaction standing up, where the electron passes too close for a label inside.
// Standing up, the interaction is longer with mom=, so that the arrow and its label clear the electron, which
// runs close to the interaction near a and b, and so that with momside=out the label and the arrow fit one above
// the other: h for a single line, seg for each piece around an inner diagram (2.2 and 0.9 without mom=).
const MOM_ROOM = { h: 2.8, seg: 1.45, segOut: 1.6, segMin: 1.35, hMin: 2.6 };
/** How much larger, in units, a self-energy with a momentum arrow is drawn at `unit` px per unit: 1 from 40 px up. */
const momScale = (unit = 40) => Math.max(1, 40 / unit);
/** The width of a self-energy lying down: with a momentum arrow and no width= given, as wide in px as at 40 px per unit. */
const momWidth = (p, env) => (p.mom && !env.given?.has('width') ? +(p.width * momScale(env.unit)).toFixed(2) : p.width);
/**
 * Options for the momentum arrow of an interaction line: `toFrom` when the electron enters at the line's first
 * end, `label` the line's label; `along` (a straight line standing up) the label's and the arrow's places along
 * it with momside=out.
 */
function momOpts(p, toFrom, { mom = p.mom, label = '', along = null } = {}) {
  if (!mom) return {};
  const o = { mom };
  if (toFrom !== (p.momdir === 'back')) o.momdir = 'back';
  if (p.momside === 'out') {
    // outside is the left of the written direction: the convex side of these arcs, the left of a line written upwards
    o.momside = 'left';
    // where the label makes way, now or when it is given later by the line's name
    o.place = along ? { pos: along[0], mompos: along[1] } : { side: 'in' };
    if (label && along) { o.pos = along[0]; o.mompos = along[1]; } else if (label) o.side = 'in';
  } else if (p.momside === 'in') o.momside = 'right'; // kept inside, where it would go out for a label too long
  return o;
}
/** Errors for momdir=, momside= and momtop= where they mean nothing. */
function checkMom(p) {
  if (p.momdir && p.momdir !== 'back') throw new Error(`momdir=${p.momdir}: the momentum arrow points towards the vertex where the electron enters (k+q on the inner line); momdir=back turns it round (k−q)`);
  if (p.momside && p.momside !== 'in' && p.momside !== 'out') throw new Error(`momside=${p.momside}: the momentum arrow goes in, between the interaction and the electron, or out, where the interaction's label makes way for it`);
  const lone = ['momdir', 'momside', 'momtop'].filter((k) => p[k]);
  if (lone.length && !p.mom) throw new Error(`${optionNames(lone)} ${lone.length > 1 ? 'need' : 'needs'} mom=: mom="\\mathbf{q}" draws the momentum arrow, with its label`);
}

// the option only the standing forms use, and those of a diagram inside the interaction (lying or standing), with their defaults
const STANDING_ONLY = { height: 0 };
const INNER_OPTS = { inner: '', chi: '', vtop: '', momtop: '', ladder: 0, rung: 'screened', rungLabel: '' };
const DEFAULTS = { ...STANDING_ONLY, ...INNER_OPTS };
const optionNames = (ks) => ks.map((k) => `${k}=`).join(', ');
/** Errors for options given where they would do nothing: height= lying down, an inner diagram's options without it. */
function checkStanding(p) {
  const given = (k) => k in p && p[k] !== DEFAULTS[k];
  if (+p.height < 0) throw new Error(`height=${p.height}: the height is in units, and above 0`);
  if (!p.vertical && given('height')) throw new Error('height= needs vertical: only the self-energy standing up uses it (lying down, width= sets its size)');
  const rungs = ['ladder', 'rung', 'rungLabel'].filter(given);
  if (rungs.length && p.inner !== 'bubble') throw new Error(`${optionNames(rungs)} ${rungs.length > 1 ? 'need' : 'needs'} inner=bubble: the rungs go inside the bubble`);
  const around = ['chi', 'vtop', 'momtop'].filter(given);
  if (around.length && !p.inner) throw new Error(`${optionNames(around)} ${around.length > 1 ? 'need' : 'needs'} inner=chi or inner=bubble: without an inner diagram there is nothing for ${around.length > 1 ? 'them' : 'it'} to label`);
}
// the external legs' label, below them
const legOpts = (p) => placed(p.legLabel, { below: true });

/**
 * Chain of n bubbles joined by `link` lines, with `ext` legs at both ends. The legs are in-leg and out-leg, the links
 * `sym`1, `sym`2, … (the link k leads into bubble k). A lone bubble's lines are top and bottom, or top1, top2, …, with
 * rungs W1, W2, …; in a chain of several each name carries its bubble's index from 0, as its vertices a0, b1 do: top1,
 * or with rungs top1_2 and W1_2.
 */
function chain(t, p, sym = 'v') {
  const n = Math.max(1, Math.round(p.n));
  // a bubble's width= (rpa and exciton have none), and with rungs wide enough to keep a rung's label clear of the next
  const w = p.ladder ? Math.max(p.width ?? 0, 0.95 * (Math.round(p.ladder) + 1)) : p.width ?? 1.6, gap = 1.0, leg = 0.9;
  const ext = p.ext || p.link;
  const rimL = rimUnits(p.left || p.vertex), rimR = rimUnits(p.right || p.vertex);
  let prev = t.pt(0, 0), x = leg + rimL;
  for (let k = 0; k < n; k++) {
    const nm = (role, i) => (n > 1 ? `${role}${k}${i == null ? '' : `_${i}`}` : `${role}${i ?? ''}`);
    const [a, b] = bubble(t, x, w, p, k, nm);
    if (ext !== 'none' || k > 0) t.edge(prev, a, k === 0 ? ext : p.link, { label: k === 0 ? p.extLabel : k === 1 ? p.linkLabel : '' }, k === 0 ? 'in-leg' : `${sym}${k}`);
    prev = b; x += w + gap;
  }
  if (ext !== 'none') t.edge(prev, t.pt(x - gap + leg + rimR, 0), ext, {}, 'out-leg');
}

// ---------- particle physics ----------
// Time runs left to right. A fermion (or ghost) leg carries its arrow along the particle's flow: into the vertex for
// a particle coming in, out of it for one going out, and the other way round for an antiparticle. Other lines carry
// none. `at` and `arrowAt` count from the vertex towards the free end, and so does `outward`, the side (left or
// right) for the label of a leg too steep for above and below.
const ARROWED = /^(fermion|ghost)/;
const plainArrow = (style) => (ARROWED.test(style) ? {} : { arrow: 'none' });
const OTHER_SIDE = { left: 'right', right: 'left' };
function leg(t, v, x, y, style, label, { incoming, anti = false, at, arrowAt, outward, above, below, ...opts } = {}, name = null) {
  const P = t.pt(x, y), into = incoming !== anti, o = { ...plainArrow(style), label, ...opts };
  // a label's place only when there is a label: above or below one without is an error; the place is kept for a label
  // given later by the line's name
  const place = { ...(above ? { above } : {}), ...(below ? { below } : {}), ...(outward ? { side: into ? OTHER_SIDE[outward] : outward } : {}) };
  if (label) Object.assign(o, place);
  if (Object.keys(place).length) o.place = { ...place };
  if (at != null) o.pos = into ? 1 - at : at;
  if (arrowAt != null && ARROWED.test(style)) o.arrowPos = into ? 1 - arrowAt : arrowAt;
  if (into) t.edge(P, v, style, o, name); else t.edge(v, P, style, o, name);
}
/** A line between two vertices: an arrow only on a fermion or ghost, an optional momentum arrow beside it. */
const inner = (p, label, extra = {}) => ({ ...plainArrow(p.prop), label, ...(p.mom ? { mom: p.mom } : {}), ...extra });
// external legs reach LX across and LY up or down from their vertex
const LX = 1.1, LY = 0.85;

/**
 * Two vertices one above the other, a line exchanged between them: the t channel, or with the outgoing lines
 * swapped over each other the u channel. The upper line runs in1 -> out1, the lower in2 -> out2; anti makes the
 * lower one an antiparticle. With a fermion exchanged, the fermion runs in1 -> a -> b and leaves as anti in2.
 */
function exchange(t, p, crossed) {
  // the labels sit towards the free ends: at the middle of these short legs, the two on one side run together
  // the legs are named as the particle options that label them, in1-leg … out2-leg; the exchanged line is prop
  const h = p.height / 2, a = t.node('a', 0, h, p.vertex), b = t.node('b', 0, -h, p.vertex), dy = 0.55, at = 0.8;
  leg(t, a, -LX, h + dy, p.in, p.in1, { incoming: true, above: true, at }, 'in1-leg');
  leg(t, b, -LX, -h - dy, p.in, p.in2, { incoming: true, anti: p.anti, below: true, at }, 'in2-leg');
  // crossed lines meet to the right of the exchanged line, so its label goes to the left
  t.edge(a, b, p.prop, inner(p, p.label, crossed ? { side: 'right' } : {}), 'prop');
  if (!crossed) {
    leg(t, a, LX, h + dy, p.out, p.out1, { incoming: false, above: true, at }, 'out1-leg');
    leg(t, b, LX, -h - dy, p.out, p.out2, { incoming: false, anti: p.anti, below: true, at }, 'out2-leg');
  } else {
    // the upper vertex sends its line to the lower right, the lower one to the upper right, over the first
    const X = LX + 0.5;
    leg(t, a, X, -h - dy, p.out, p.out1, { incoming: false, outward: 'left', at: 0.86, arrowAt: 0.72 }, 'out1-leg');
    leg(t, b, X, h + dy, p.out, p.out2, { incoming: false, anti: p.anti, outward: 'right', at: 0.86, arrowAt: 0.72, over: true }, 'out2-leg');
  }
  // each vertex is where one particle comes in and one goes out: they keep their names, a above and b below
  return alias(t, { in1: 'a', out1: 'a', in2: 'b', out2: 'b' });
}
const EXCHANGE = { in: 'fermion', out: 'fermion', prop: 'photon', label: '\\gamma', anti: false, mom: '', height: 1.5, vertex: 'dot' };

export const TEMPLATES = {
  // ---------------- propagators and Dyson equations ----------------
  propagator: {
    title: 'A propagator line', example: 'propagator style=phonon dressed label="F"',
    params: { style: 'fermion', label: '', length: 1.8, dressed: false, dir: 'right' },
    build(p) {
      const t = term(`${p.dressed ? 'dressed ' : ''}${p.style} line ${p.label}`.trim());
      t.edge(t.pt(0, 0), t.pt(p.length, 0), p.style, { label: p.label, dressed: p.dressed, flip: flipOf(p.dir) }, 'prop');
      return t;
    }
  },
  dyson: {
    title: 'Dyson equation: full = bare + bare · self-energy · full', example: 'dyson style=photon full=D bare="D^0" self="\\Pi"',
    params: { style: 'fermion', full: 'G', bare: 'G^0', self: '\\Sigma', color: 'muted', dir: 'right' },
    build(p) {
      const flip = flipOf(p.dir), eq = new Equation();
      eq.title = `Dyson equation for ${p.full}`;
      // the lines are full and free (bare= labels free, as bare is a word that a line takes)
      const t1 = term(`full propagator ${p.full}`); t1.edge(t1.pt(0, 0), t1.pt(1.8, 0), p.style, { dressed: true, label: p.full, flip }, 'full');
      const t2 = term(`bare propagator ${p.bare}`); t2.edge(t2.pt(0, 0), t2.pt(1.8, 0), p.style, { bare: true, label: p.bare, flip }, 'free');
      const t3 = term(`${p.bare}, self-energy ${p.self}, ${p.full}`);
      const S = t3.node('S', 2.05, 0, 'blob', { label: p.self, color: p.color });
      t3.edge(t3.pt(0, 0), S, p.style, { bare: true, label: p.bare, flip }, 'free');
      t3.edge(S, t3.pt(4.1, 0), p.style, { dressed: true, label: p.full, flip }, 'full');
      return eq.add('', t1).add('=', t2).add('+', t3);
    }
  },
  sigma: {
    title: 'A self-energy blob with two stubs', example: 'sigma label="\\Sigma^{ep}"',
    params: { label: '\\Sigma', color: 'muted', line: 'fermion', r: 0.45 },
    build(p) {
      const t = term(`self-energy ${p.label}`);
      const S = t.node('S', 0, 0, 'blob', { label: p.label, color: p.color, r: p.r });
      stub(t, S, 0, 0, -(p.r + 0.5), p.line, {}, 'in-leg'); stub(t, S, 0, 0, p.r + 0.5, p.line, {}, 'out-leg');
      return onePort(t, 'S');
    }
  },

  // ---------------- electron self-energies ----------------
  'fan-migdal': {
    title: 'Fan–Migdal self-energy: an electron line spanned by a phonon arc', example: 'fan-migdal dressed vertex=disk',
    params: { dressed: false, phonon: 'phonon', vertex: 'dot', G: '', F: '', mom: '', momdir: '', momside: '', dir: 'right', width: 2.8, vertical: false, height: 0, inner: '', chi: '', vtop: '', momtop: '', ladder: 0, rung: 'screened', rungLabel: '', legLabel: '', line: 'fermion' },
    // what the options left empty or at 0 draw, for the template reference
    drawn: { G: '`G^0`, or `G` with `dressed`, on the electron line from `in` to `out`', F: '`F^0`, or `F` with `dressed`, on the phonon line (around `inner=`: `F^0`, on its first piece, `F1`)', momdir: 'towards `in`, where the electron comes in', momside: 'inside, between the interaction and the electron, where there is room (`momside=in` keeps it there)', width: '`2.8` (wider with `mom=` below 40 px per unit); around `inner=`, what the inner diagram needs', chi: '`\\Pi` with `inner=chi`', vtop: 'the label of `F`, on the second piece, `F2`', momtop: 'the value of `mom=`', height: 'what the diagram needs' },
    build(p, env = {}) {
      checkStanding(p); checkMom(p);
      const t = term(`Fan–Migdal self-energy${p.vertical ? ', standing up' : ''}${p.inner ? ` with ${p.inner === 'chi' ? 'a phonon self-energy' : 'a bubble'} inside the phonon line` : ''}`);
      // around an inner diagram the phonon pieces stay bare: F holds every Π insertion already, and F Π F counts one twice
      const bareF = !p.dressed || !!p.inner;
      const around = { boson: p.phonon, bosonDressed: !bareF, label: p.F || (bareF ? 'F^0' : 'F'), innerLabel: p.chi || (p.inner === 'chi' ? '\\Pi' : ''), unit: env.unit };
      if (p.vertical) {
        standing(t, { ...p, G: p.G || (p.dressed ? 'G' : 'G^0') }, around, 'F');
        return ports(t, inOut(p));
      }
      if (p.inner) {
        lying(t, { ...p, G: p.G || (p.dressed ? 'G' : 'G^0') }, { ...around, width: env.given?.has('width') ? p.width : null }, 'F');
        return ports(t, inOut(p));
      }
      const io = inOut(p), legs = legsAt(io);
      const w = momWidth(p, env), a = t.node('a', 0, 0, p.vertex), b = t.node('b', w, 0, p.vertex);
      stub(t, a, 0, 0, -stubLen(p.vertex), 'fermion', legOpts(p), legs.a); stub(t, b, w, 0, stubLen(p.vertex), 'fermion', legOpts(p), legs.b);
      t.edge(a, b, p.line, { dressed: p.dressed, label: p.G || (p.dressed ? 'G' : 'G^0'), side: 'right', flip: flipOf(p.dir) }, 'G');
      const F = p.F || (p.dressed ? 'F' : 'F^0');
      t.edge(a, b, p.phonon, { dressed: p.dressed, bend: 0.42, label: F, ...momOpts(p, !flipOf(p.dir), { label: F }) }, 'F');
      return ports(t, io);
    }
  },
  'debye-waller': {
    title: 'Debye–Waller self-energy: a phonon loop on one second-order vertex', example: 'debye-waller',
    params: { dressed: false, phonon: 'phonon', F: '', vertexLabel: 'g^{DW}' },
    // what the options left empty or at 0 draw, for the template reference
    drawn: { F: '`F^0`, or `F` with `dressed`, on the loop' },
    build(p) {
      const t = term('Debye–Waller self-energy');
      const v = t.node('v', 0, 0, 'hatched', { label: p.vertexLabel, pos: 'below' });
      stub(t, v, 0, 0, -stubLen('hatched'), 'fermion', {}, 'in-leg'); stub(t, v, 0, 0, stubLen('hatched'), 'fermion', {}, 'out-leg');
      t.edge(v, v, p.phonon, { loop: true, dir: 'up', size: 1.2, dressed: p.dressed, label: p.F || (p.dressed ? 'F' : 'F^0') }, 'F');
      return onePort(t, 'v');
    }
  },
  gw: {
    title: 'GW self-energy: an electron line spanned by the screened interaction; gamma= puts Hedin’s vertex at one end (Σ = GWΓ)', example: 'gw',
    params: { dressed: true, G: 'G', W: 'W', mom: '', momdir: '', momside: '', vertex: 'dot', dir: 'right', width: 2.8, gamma: '', gcolor: 'c4', vertical: false, height: 0, legLabel: '', line: 'fermion' },
    // what the options left empty or at 0 draw, for the template reference
    drawn: { momdir: 'towards `in`, where the electron comes in', momside: 'inside, between the interaction and the electron, where there is room (`momside=in` keeps it there)', width: '`2.8` (wider with `mom=` below 40 px per unit)', height: 'what the diagram needs' },
    build(p, env = {}) {
      checkStanding(p); checkMom(p);
      const w = momWidth(p, env);
      if (p.vertical && p.gamma) {
        // standing up, as standing() draws GW, with the triangle at the foot, where the electron enters: it comes in from
        // the left through the triangle, which stands on its line as lying down, and arcs up the right to b; W runs straight
        // up from the triangle's tip to b. Built for dir=right, mirrored.
        const t = term('GWΓ self-energy, standing up');
        const k = p.mom ? momScale(env.unit) : 1;
        const yc = TRI_R / 2 - 0.09, c = Math.cos(Math.PI / 6) * TRI_R, tip = [0, yc + TRI_R - 0.3];
        // W as long from the tip as GW's interaction standing up is from a (longer with mom=); height= counts from the electron line
        const hW = p.mom ? +(MOM_ROOM.h * k).toFixed(2) : 2.2, minW = p.mom ? +(MOM_ROOM.hMin * k).toFixed(2) : 0.9;
        const H = +p.height > 0 ? +p.height : +(tip[1] + hW).toFixed(2);
        if (H - tip[1] < minW - 1e-9) throw new Error(`height=${p.height} leaves no room for W above the triangle${p.mom ? ' and the momentum arrow beside it' : ''}: give it ${Math.ceil((tip[1] + minW) * 100 - 1e-6) / 100} at least`);
        t.node('Gam', 0, yc, 'triangle', { label: p.gamma, dir: 'up', r: TRI_R, color: p.gcolor });
        // (the points to four decimals, as By hand writes them, so that its picture is this one to the px at any unit)
        const b = t.node('b', 0, H, p.vertex), inR = q4(c - 0.25), edge = c - 0.09 / Math.tan(Math.PI / 3);
        // the legs show as much as standing up: 1.1 units past the triangle's edge, and past the rim of out
        const leg = q4(1.1 + rimUnits(p.vertex)), x0 = q4(-edge - 1.1);
        t.edge([x0, 0], [-inR, 0], 'fermion', { arrow: 'none', ...placed(p.legLabel, { below: true, pos: q4((-edge - x0) / 2 / (-inR - x0)) }) }, 'in-leg');
        t.edge([inR, 0], b, p.line, { dressed: p.dressed, bend: -0.36, label: p.G }, 'G');
        stub(t, b, 0, H, leg, 'fermion', placed(p.legLabel, { above: true }), 'out-leg');
        // the electron enters through the triangle, at W's first end. W's label goes on its left, away from G, and a
        // momentum arrow on the other side, between W and G, as on any line: written upwards, its left is that side (the
        // mirror image turns it over, labelled or not, so that a label and an arrow given later by W's name still go there)
        t.edge([0, q4(tip[1])], b, 'screened', { label: p.W, ...momOpts(p, true, { label: p.W, along: [0.35, 0.72] }) }, 'W');
        return ports(flipOf(p.dir) ? mirror(t) : t, { in: 'Gam', out: 'b' });
      }
      if (p.vertical) {
        const t = term('GW self-energy, standing up');
        standing(t, { ...p, inner: '', ladder: 0 }, { boson: 'screened', label: p.W, innerLabel: '', unit: env.unit }, 'W');
        return ports(t, inOut(p));
      }
      if (p.gamma) {
        // Σ(12) = i G(13) W(1⁺4) Γ(32;4): the electron enters through the vertex triangle, which stands on the
        // line with W arriving at its tip, runs to the bare vertex and leaves there. Built for dir=right, mirrored.
        // the triangle stands on the line with its base a little below it, and the lines end inside it
        const t = term('GWΓ self-energy');
        const yc = TRI_R / 2 - 0.09, c = Math.cos(Math.PI / 6) * TRI_R, tip = [0, yc + TRI_R - 0.3];
        t.node('Gam', 0, yc, 'triangle', { label: p.gamma, dir: 'up', r: TRI_R, color: p.gcolor });
        // (the points to four decimals, as By hand writes them, so that its picture is this one at any unit)
        const b = t.node('b', w, 0, p.vertex), inR = q4(c - 0.25), edge = c - 0.09 / Math.tan(Math.PI / 3);
        // a leg label sits under the part of the incoming line that shows, left of the triangle
        const x0 = q4(-c - STUB), legIn = placed(p.legLabel, { below: true, pos: q4((-edge - x0) / 2 / (-inR - x0)) });
        // the electron comes in at Gam and goes out at b whatever dir= is (dir=left mirrors the whole diagram)
        t.edge([x0, 0], [-inR, 0], 'fermion', { arrow: 'none', ...legIn }, 'in-leg');
        const tv = q4(shown(edge - inR, w - edge));
        t.edge([inR, 0], b, p.line, { dressed: p.dressed, label: p.G, side: 'right', pos: tv, arrowPos: tv }, 'G');
        stub(t, b, w, 0, stubLen(p.vertex), 'fermion', legOpts(p), 'out-leg');
        // W's label over the highest point of its arc, which leans towards the triangle
        const arc = G.arc([0, -tip[1]], [w, 0], 0.42);
        let tTop = 0.5, yTop = Infinity;
        for (let k = 0; k <= 60; k++) { const q = G.at(arc, k / 60); if (q[1] < yTop) { yTop = q[1]; tTop = k / 60; } }
        // the electron enters through the triangle, at W's first end, mirrored or not
        t.edge([0, q4(tip[1])], b, 'screened', { bend: 0.42, label: p.W, pos: q4(tTop), ...momOpts(p, true, { label: p.W }) }, 'W');
        return ports(flipOf(p.dir) ? mirror(t) : t, { in: 'Gam', out: 'b' });
      }
      const t = term('GW self-energy');
      const io = inOut(p), legs = legsAt(io);
      const a = t.node('a', 0, 0, p.vertex), b = t.node('b', w, 0, p.vertex);
      stub(t, a, 0, 0, -stubLen(p.vertex), 'fermion', legOpts(p), legs.a); stub(t, b, w, 0, stubLen(p.vertex), 'fermion', legOpts(p), legs.b);
      t.edge(a, b, p.line, { dressed: p.dressed, label: p.G, side: 'right', flip: flipOf(p.dir) }, 'G');
      t.edge(a, b, 'screened', { bend: 0.45, label: p.W, ...momOpts(p, !flipOf(p.dir), { label: p.W }) }, 'W');
      return ports(t, io);
    }
  },
  fock: {
    title: 'Fock (exchange) self-energy', example: 'fock',
    params: { G: 'G^0', v: 'v', mom: '', momdir: '', momside: '', dir: 'right', width: 2.8, vertical: false, height: 0, inner: '', chi: '', vtop: '', momtop: '', ladder: 0, rung: 'screened', rungLabel: '', legLabel: '', vertex: 'dot', dressed: false, line: 'fermion' },
    // what the options left empty or at 0 draw, for the template reference
    drawn: { G: '`G^0`, or `G` with `dressed`, on the electron line from `in` to `out`', v: '`v`, on the Coulomb line (around `inner=`, on its first piece, `v1`)', momdir: 'towards `in`, where the electron comes in', momside: 'inside, between the interaction and the electron, where there is room (`momside=in` keeps it there)', width: '`2.8` (wider with `mom=` below 40 px per unit); around `inner=`, what the inner diagram needs', chi: '`\\chi` with `inner=chi`', vtop: 'the label of `v`, on the second piece, `v2`', momtop: 'the value of `mom=`', height: 'what the diagram needs' },
    build(p, env = {}) {
      checkStanding(p); checkMom(p);
      // a dressed line is G: the default's bare G^0 goes with it
      const G = p.dressed && p.G === 'G^0' ? 'G' : p.G;
      const n = Math.max(0, Math.round(p.ladder || 0));
      const t = term(`Fock exchange self-energy${p.vertical ? ', standing up' : ''}${p.inner === 'chi' ? ', with a response function inside the interaction' : p.inner === 'bubble' ? `, a polarization bubble${n ? ` with ${plural(n, 'rung')}` : ''} in the interaction` : ''}`);
      const around = { boson: 'coulomb', label: p.v, innerLabel: p.chi || (p.inner === 'chi' ? '\\chi' : ''), unit: env.unit };
      if (p.vertical) {
        standing(t, { ...p, G }, around, 'v');
        return ports(t, inOut(p));
      }
      if (p.inner) {
        lying(t, { ...p, G }, { ...around, width: env.given?.has('width') ? p.width : null }, 'v');
        return ports(t, inOut(p));
      }
      const io = inOut(p), legs = legsAt(io);
      const w = momWidth(p, env), a = t.node('a', 0, 0, p.vertex), b = t.node('b', w, 0, p.vertex);
      stub(t, a, 0, 0, -stubLen(p.vertex), 'fermion', legOpts(p), legs.a); stub(t, b, w, 0, stubLen(p.vertex), 'fermion', legOpts(p), legs.b);
      t.edge(a, b, p.line, { dressed: p.dressed, label: G, side: 'right', flip: flipOf(p.dir) }, 'G');
      t.edge(a, b, 'coulomb', { bend: 0.45, label: p.v, ...momOpts(p, !flipOf(p.dir), { label: p.v }) }, 'v');
      return ports(t, io);
    }
  },
  hartree: {
    title: 'Hartree (tadpole) self-energy', example: 'hartree',
    params: { G: 'G^0', v: 'v', interaction: 'coulomb', dressed: false, legLabel: '' },
    // what the options left empty or at 0 draw, for the template reference
    drawn: { G: '`G^0`, or `G` with `dressed`, on the loop' },
    build(p) {
      const t = term('Hartree tadpole self-energy');
      const a = t.node('a', 0, 0), b = t.node('b', 0, 0.95);
      stub(t, a, 0, 0, -0.9, 'fermion', legOpts(p), 'in-leg'); stub(t, a, 0, 0, 0.9, 'fermion', legOpts(p), 'out-leg');
      t.edge(b, a, p.interaction, { label: p.v }, 'v');
      t.edge(b, b, 'fermion', { loop: true, dir: 'up', size: 1.05, dressed: p.dressed, label: p.dressed && p.G === 'G^0' ? 'G' : p.G }, 'G');
      return onePort(t, 'a');
    }
  },
  sigma2: {
    title: 'Second-order self-energy with two boson lines: rainbow, crossed or sequential', example: 'sigma2 crossed',
    flags: { rainbow: { type: 'rainbow' }, crossed: { type: 'crossed' }, sequential: { type: 'sequential' } },
    params: { type: 'crossed', boson: 'phonon', dressed: false, label: '', dir: 'right' },
    build(p) {
      const t = term(`second-order ${p.type} self-energy`);
      const xs = [0, 1.15, 2.3, 3.45], v = xs.map((x, i) => t.node(`v${i}`, x, 0)), io = inOut(p, 'v0', 'v3'), legs = legsAt(io);
      stub(t, v[0], 0, 0, -stubLen('dot'), 'fermion', {}, legs.v0); stub(t, v[3], 3.45, 0, stubLen('dot'), 'fermion', {}, legs.v3);
      for (let i = 0; i < 3; i++) t.edge(v[i], v[i + 1], 'fermion', { dressed: p.dressed, flip: flipOf(p.dir) }, `G${i + 1}`);
      const pairs = p.type === 'rainbow' ? [[0, 3, 0.4], [1, 2, 0.5]] : p.type === 'sequential' ? [[0, 1, 0.5], [2, 3, 0.5]] : [[0, 2, 0.5], [1, 3, 0.5]];
      // each boson by the places of the vertices it joins, counted from 1 at the left: F13 and F24 crossed
      pairs.forEach(([i, j, bend], k) => t.edge(v[i], v[j], p.boson, { bend, dressed: p.dressed, label: k === 0 ? p.label : '', ...(p.type === 'crossed' && k > 0 ? { over: true } : {}) }, `F${i + 1}${j + 1}`));
      return ports(t, io);
    }
  },
  arcs: {
    title: 'Self-energy with interaction arcs above and below one electron line (such as the exchange diagrams of Hedin’s expansion)', example: 'arcs above="15 24" below="36"',
    params: { above: '', below: '', boson: 'screened', label: '', spacing: 0.9, dressed: false, line: 'fermion', vertex: 'dot', dir: 'right' },
    // what the options left empty draw, for the template reference
    drawn: { above: '`13 24` when `below=` is empty too' },
    build(p) {
      const pairs = [];
      // with neither above= nor below=, the second-order exchange diagram
      const given = { above: String(p.above).trim(), below: String(p.below).trim() };
      if (!given.above && !given.below) given.above = '13 24';
      for (const side of ['above', 'below']) {
        for (const tok of given[side].split(/\s+/).filter(Boolean)) {
          const mm = /^(\d)-?(\d)$/.exec(tok);
          if (!mm) throw new Error(`${side}: "${tok}" is not two vertex numbers, as in 13 (vertices count from the left)`);
          const i = Math.min(+mm[1], +mm[2]), j = Math.max(+mm[1], +mm[2]);
          if (i === j || i < 1) throw new Error(`${side}: "${tok}" needs two different vertices, counted from 1`);
          pairs.push({ i, j, side });
        }
      }
      if (!pairs.length) throw new Error('arcs needs a pair of vertices at least, as in above="13 24"');
      const m = Math.max(...pairs.map((q) => q.j)), used = Array(m + 1).fill(0);
      for (const q of pairs) { used[q.i]++; used[q.j]++; }
      for (let k = 1; k <= m; k++) {
        if (!used[k]) throw new Error(`vertex ${k} has no arc: number the vertices 1 to ${m} from the left, each the end of one arc`);
        if (used[k] > 1) throw new Error(`vertex ${k} ends ${used[k]} arcs; each vertex ends one`);
      }
      const t = term(`self-energy with ${pairs.length} ${p.boson} arcs`);
      const xs = Array.from({ length: m }, (_, k) => k * p.spacing), v = xs.map((x, k) => t.node(`v${k + 1}`, x, 0, p.vertex));
      const io = inOut(p, 'v1', `v${m}`), legs = legsAt(io);
      stub(t, v[0], 0, 0, -stubLen(p.vertex), 'fermion', {}, legs.v1); stub(t, v[m - 1], xs[m - 1], 0, stubLen(p.vertex), 'fermion', {}, legs[`v${m}`]);
      for (let k = 0; k + 1 < m; k++) t.edge(v[k], v[k + 1], p.line, { dressed: p.dressed, flip: flipOf(p.dir) }, `G${k + 1}`);
      // arcs of one side that cross: the later one passes over the earlier; each is named by the vertices it joins, W13
      pairs.forEach((q, k) => t.edge(v[q.i - 1], v[q.j - 1], p.boson, { bend: 0.33, [q.side]: true, over: true, ...(k === 0 && p.label ? { label: p.label } : {}) }, `W${q.i}${q.j}`));
      return ports(t, io);
    }
  },

  // ---------------- polarization, RPA, excitons ----------------
  bubble: {
    title: 'Polarization bubble', example: 'bubble ext=photon vertex=current',
    params: { vertex: 'dot', left: '', right: '', ext: 'coulomb', extLabel: '', line: 'fermion', dressed: false, top: '', bottom: '', label: '', width: 1.6, ladder: 0, rung: 'screened', rungLabel: 'W', gamma: '', gcolor: 'c4' },
    // what the options left empty or at 0 draw, for the template reference
    drawn: { left: 'the `vertex` shape', right: 'the `vertex` shape' },
    build(p) {
      if (p.gamma) {
        // P = G G Γ: Hedin's vertex triangle closes the bubble on the right
        const t = term(`polarization bubble closed by the vertex ${p.gamma}`);
        const w = p.width, a = t.node('a', 0, 0, p.left || p.vertex), cx = w + TRI_R / 2, c = triEnds(cx, 0, 'right', 0.42);
        t.node('Gam', cx, 0, 'triangle', { label: p.gamma, dir: 'right', r: TRI_R, color: p.gcolor });
        t.edge(a, c.a, p.line, { bend: 0.32, dressed: p.dressed, label: p.top }, 'top');
        t.edge(c.b, a, p.line, { bend: 0.32, dressed: p.dressed, label: p.bottom }, 'bottom');
        if (p.ext !== 'none') {
          t.edge(t.pt(-0.9 - rimUnits(p.left || p.vertex), 0), a, p.ext, { label: p.extLabel }, 'in-leg');
          t.edge(c.tip, [cx + TRI_R + 0.9, 0], p.ext, {}, 'out-leg');
        }
        return ports(t, { in: 'a', out: 'Gam' });
      }
      const n = Math.max(0, Math.round(p.ladder || 0));
      const t = term(`polarization bubble${n ? ` with ${plural(n, 'ladder rung')}` : ''}`);
      chain(t, { ...p, n: 1, link: p.ext, linkLabel: '' });
      return ports(t, { in: 'a0', out: 'b0' });
    }
  },
  rpa: {
    title: 'RPA chain: bubbles joined by interaction lines', example: 'rpa n=3',
    params: { n: 3, link: 'coulomb', linkLabel: 'v', ext: '', extLabel: '', vertex: 'dot', line: 'fermion', dressed: false, ladder: 0, rung: 'screened', rungLabel: 'W', top: '', bottom: '', left: '', right: '', label: '' },
    // what the options left empty or at 0 draw, for the template reference
    drawn: { ext: 'the `link` style', left: 'the `vertex` shape', right: 'the `vertex` shape' },
    build(p) {
      const n = Math.max(0, Math.round(p.ladder || 0));
      const t = term(`RPA chain of ${plural(Math.max(1, Math.round(p.n)), 'bubble')}${n ? ` with ${plural(n, 'ladder rung')}${Math.round(p.n) > 1 ? ' each' : ''}` : ''}`);
      chain(t, p, 'v');
      return ports(t, { in: 'a0', out: `b${Math.max(1, Math.round(p.n)) - 1}` });
    }
  },
  exciton: {
    title: 'Polarization bubble with a ladder of screened interactions inside (excitons)', example: 'exciton n=3 vertex=charge ext=screened extLabel="W^T"',
    flags: { charge: { vertex: 'charge', ext: 'screened', extLabel: 'W' }, current: { vertex: 'current', ext: 'photon', extLabel: 'D' } },
    params: { n: 3, vertex: 'current', ext: 'photon', extLabel: 'D', rung: 'screened', rungLabel: 'W', line: 'fermion', dressed: false, top: '', bottom: '', left: '', right: '', bubbles: 1, link: '', linkLabel: '' },
    // what the options left empty or at 0 draw, for the template reference
    drawn: { link: 'the `ext` style', linkLabel: 'the `extLabel`', left: 'the `vertex` shape', right: 'the `vertex` shape' },
    build(p) {
      const t = term(`exciton: polarization bubble with ${p.n} rungs ${p.rung}, ${p.vertex} vertices, external ${p.ext}`);
      // the links are photons by default: D1, D2, …
      chain(t, { ...p, ladder: p.n, n: p.bubbles, link: p.link || p.ext, linkLabel: p.linkLabel || p.extLabel }, 'D');
      return ports(t, { in: 'a0', out: `b${Math.max(1, Math.round(p.bubbles)) - 1}` });
    }
  },

  // ---------------- two-particle ladders ----------------
  ladder: {
    title: 'Ladder: two lines exchanging n interactions', example: 'ladder n=4 pp rung=phonon',
    flags: { ph: { channel: 'ph' }, pp: { channel: 'pp' } },
    params: { n: 3, channel: 'ph', rung: 'screened', rungLabel: 'W', line: 'fermion', dressed: false, top: '', bottom: '', h: 1.3, spacing: 0.9, crossed: false },
    // `rung`: the rungs' symbol, W (crossed builds its ladder here with U, its impurity lines)
    build(p, env, rung = 'W') {
      const n = Math.max(1, Math.round(p.n)), y = p.h / 2, leg = 0.7;
      const t = term(`${p.crossed ? 'maximally crossed' : ''} ${p.channel} ladder with ${n} ${p.rung} rungs`.trim());
      const xs = Array.from({ length: n }, (_, i) => leg + i * p.spacing), xe = xs[n - 1] + leg;
      const top = [t.pt(0, y), ...xs.map((x, i) => t.node(`t${i + 1}`, x, y)), t.pt(xe, y)];
      const bot = [t.pt(0, -y), ...xs.map((x, i) => t.node(`u${i + 1}`, x, -y)), t.pt(xe, -y)];
      const mid = Math.min(1, n - 1) + (n > 2 ? Math.floor((n - 2) / 2) : 0);
      // the legs in1-leg, in2-leg (top, bottom) on the left and out1-leg, out2-leg on the right; the pieces between the
      // rungs top and bottom when there is one, top1, top2, … when there are several
      const piece = (i, role, k) => (i === 0 ? `in${k}-leg` : i === n ? `out${k}-leg` : n === 2 ? role : `${role}${i}`);
      for (let i = 0; i <= n; i++) {
        t.edge(top[i], top[i + 1], p.line, { dressed: p.dressed, label: i === mid ? p.top : '' }, piece(i, 'top', 1));
        if (p.channel === 'pp') t.edge(bot[i], bot[i + 1], p.line, { dressed: p.dressed, label: i === mid ? p.bottom : '', side: 'right' }, piece(i, 'bottom', 2));
        else t.edge(bot[i + 1], bot[i], p.line, { dressed: p.dressed, label: i === mid ? p.bottom : '' }, piece(i, 'bottom', 2));
      }
      // rung i leaves the upper line at t_i, crossed or not
      for (let i = 1; i <= n; i++) t.edge(top[i], bot[p.crossed ? n + 1 - i : i], p.rung, { label: i === 1 && !p.crossed ? p.rungLabel : '', ...(p.crossed ? { marker: 'none' } : {}) }, `${rung}${i}`);
      return ports(t, { in1: 't1', in2: 'u1', out1: `t${n}`, out2: `u${n}` });
    }
  },
  crossed: {
    title: 'Maximally crossed ladder (Cooperon)', example: 'crossed n=4',
    flags: { ph: { channel: 'ph' }, pp: { channel: 'pp' } },
    params: { n: 4, channel: 'ph', rung: 'impurity', line: 'fermion', dressed: false, top: 'G^R', bottom: 'G^A', h: 1.6, spacing: 0.8 },
    build(p, env) { return TEMPLATES.ladder.build({ ...TEMPLATES.ladder.params, ...p, crossed: true, rungLabel: '' }, env, 'U'); }
  },
  'vertex-correction': {
    title: 'Vertex correction: interactions across a three-point vertex (n of them, as a ladder or crossed)', example: 'vertex-correction ext=photon rung=phonon',
    flags: { crossed: { crossed: true }, ladder: { crossed: false } },
    params: { ext: 'photon', extLabel: '', rung: 'phonon', rungLabel: '', vertex: 'dot', line: 'fermion', dressed: false, n: 1, crossed: false },
    build(p) {
      const n = Math.max(1, Math.round(p.n)), k = 0.55 / 0.95, X = p.crossed && n > 1;
      const t = term(`vertex correction: ${p.ext} vertex with ${n === 1 ? `a ${p.rung}` : `${n} ${X ? 'crossed ' : ''}${p.rung} lines`} across the electron lines`);
      // first order: rung at x = 0.95; more rungs follow 0.55 apart along the two electron lines
      const xs = n === 1 ? [0.95] : X && n > 2 ? Array.from({ length: n }, (_, i) => 1.1 + i * 0.7) : Array.from({ length: n }, (_, i) => 0.85 + i * 0.5);
      const xe = xs[n - 1] + 0.8, ye = n === 1 ? 1.013 : q4(k * xe), dl = { dressed: p.dressed };
      const v = t.node('v', 0, 0, p.vertex);
      t.edge(t.pt(-1.1, 0), v, p.ext, { label: p.extLabel }, 'in-leg');
      // (the points to four decimals, as By hand writes them, so that its zigzags and dashes count alike at any unit)
      const A = xs.map((x, i) => t.node(n === 1 ? 'A' : `A${i + 1}`, x, q4(k * x))), B = xs.map((x, i) => t.node(n === 1 ? 'B' : `B${i + 1}`, x, -q4(k * x)));
      // arrows on the legs only: the short pieces between the feet of the rungs stay clear of them
      const bare = { ...dl, arrow: 'none' };
      // the electron lines' pieces from v: top and bottom when there is one rung, top1, top2, … when there are several;
      // past the last rung the legs out1-leg and out2-leg
      const piece = (role, i) => (n === 1 ? role : `${role}${i}`);
      const up = [v, ...A]; for (let i = 0; i < up.length; i++) t.edge(up[i], i + 1 < up.length ? up[i + 1] : t.pt(xe, ye), p.line, i > 0 && i + 1 < up.length ? bare : dl, i + 1 < up.length ? piece('top', i + 1) : 'out1-leg');
      const down = [t.pt(xe, -ye), ...B.slice().reverse(), v]; for (let i = 0; i + 1 < down.length; i++) t.edge(down[i], down[i + 1], p.line, i > 0 && i < n ? bare : dl, i === 0 ? 'out2-leg' : piece('bottom', n + 1 - i));
      // crossed rungs: each passes over the ones before it; the label goes outside, on the last rung; rung i leaves A_i
      for (let i = 0; i < n; i++) t.edge(A[i], B[X ? n - 1 - i : i], p.rung, { label: i === n - 1 ? p.rungLabel : '', ...(X ? { over: true } : {}) }, `F${i + 1}`);
      // the external line comes in at v; the electron and the hole go out past the last rung, above and below
      return ports(t, { in: 'v', out1: n === 1 ? 'A' : `A${n}`, out2: n === 1 ? 'B' : `B${n}` });
    }
  },
  'hedin-vertex': {
    title: 'Hedin’s vertex equation: Γ = 1 + (δΣ/δG) G G Γ', example: 'hedin-vertex',
    params: { Gamma: '\\Gamma', kernel: '\\delta\\Sigma/\\delta G', ext: 'screened', line: 'fermion', dressed: true, color: 'muted', gcolor: 'c4' },
    build(p) {
      const eq = new Equation();
      eq.title = 'Hedin’s vertex equation';
      const dl = { dressed: p.dressed }, leg = 0.8;
      // Γ(12;3): W (or whatever ext names) arrives at the tip, the electron leaves at the top and returns at the bottom;
      // in every term the line coming in is in-leg, the electron lines leaving out1-leg (upper) and out2-leg (lower)
      const gamma = (t, x) => {
        t.node('Gam', x, 0, 'triangle', { label: p.Gamma, dir: 'left', r: TRI_R, color: p.gcolor });
        const c = triEnds(x, 0, 'left');
        if (p.ext !== 'none') t.edge([x - TRI_R - 0.7, 0], c.tip, p.ext, {}, 'in-leg');
        return c;
      };
      const t1 = term(`vertex function ${p.Gamma}`), c1 = gamma(t1, 0);
      // (arrows placed to four decimals, as By hand writes them)
      t1.edge(c1.a, [c1.side + leg, PAIR], p.line, { ...dl, arrowPos: q4(shown(INSIDE, leg)) }, 'out1-leg');
      t1.edge([c1.side + leg, -PAIR], c1.b, p.line, { ...dl, arrowPos: q4(shown(INSIDE, leg, false)) }, 'out2-leg');
      // the bare vertex: its two legs leave the dot steeply and level out, so that double lines part cleanly
      const t2 = term('bare vertex'), v = t2.node('v', 0, 0);
      if (p.ext !== 'none') t2.edge(t2.pt(-0.7, 0), v, p.ext, {}, 'in-leg');
      t2.edge(v, [0.9, PAIR], p.line, { ...dl, bend: 0.12 }, 'out1-leg'); t2.edge([0.9, -PAIR], v, p.line, { ...dl, bend: 0.12 }, 'out2-leg');
      const t3 = term(`${p.Gamma}, two electron lines, then the kernel ${p.kernel}`), c3 = gamma(t3, 0);
      const KW = 1.5, xK = c3.side + 1.0 + KW / 2, xo = xK + KW / 2 + leg;
      t3.node('K', xK, 0, 'box', { label: p.kernel, color: p.color, w: KW, h: BOX_H });
      t3.edge(c3.a, 'K.nw', p.line, { ...dl, arrowPos: q4(shown(INSIDE, 1.0)) }, 'top'); t3.edge('K.sw', c3.b, p.line, { ...dl, arrowPos: q4(shown(INSIDE, 1.0, false)) }, 'bottom');
      t3.edge('K.ne', [xo, PAIR], p.line, dl, 'out1-leg'); t3.edge([xo, -PAIR], 'K.se', p.line, dl, 'out2-leg');
      return eq.add('', t1).add('=', t2).add('+', t3);
    }
  },
  box: {
    title: 'A four-point vertex with four legs', example: 'box label="\\Gamma" pp',
    flags: { ph: { channel: 'ph' }, pp: { channel: 'pp' } },
    params: { label: '\\Gamma', channel: 'ph', color: 'muted', line: 'fermion', dressed: true },
    build(p) {
      const t = term(`four-point vertex ${p.label} (${p.channel})`);
      vertex4(t, 'K', 0, 0, p, p.channel, { label: p.label });
      return t;
    }
  },

  // ---------------- two-particle equations ----------------
  bse: {
    title: 'Bethe–Salpeter equation L = L0 + L0 K L', example: 'bse',
    flags: { ph: { channel: 'ph' }, pp: { channel: 'pp' } },
    params: { L: 'L', K: 'K', channel: 'ph', line: 'fermion', dressed: true, color: 'muted' },
    build(p) {
      const ch = p.channel, eq = new Equation();
      eq.title = 'Bethe–Salpeter equation';
      const t1 = term(`two-particle correlation function ${p.L}`); vertex4(t1, 'L', 0, 0, p, ch, { label: p.L });
      const t2 = term('two independent propagators'); pair(t2, t2.pt(0, PAIR), t2.pt(1.6, PAIR), t2.pt(0, -PAIR), t2.pt(1.6, -PAIR), ch, p);
      const t3 = term(`${p.K} kernel followed by ${p.L}`);
      vertex4(t3, 'K', 1.2, 0, p, ch, { label: p.K, legs: 'nw sw', leg: 0.75 });
      vertex4(t3, 'L', 3.0, 0, p, ch, { label: p.L, legs: 'ne se' });
      pair(t3, 'K.ne', 'L.nw', 'K.se', 'L.sw', ch, p);
      return eq.add('', t1).add('=', t2).add('+', t3);
    }
  },
  tmatrix: {
    title: 'T-matrix equation T = V + V G G T', example: 'tmatrix',
    flags: { ph: { channel: 'ph' }, pp: { channel: 'pp' } },
    params: { T: 'T', V: 'V', interaction: 'coulomb', channel: 'pp', line: 'fermion', dressed: false, color: 'muted', G: '' },
    build(p) {
      const ch = p.channel, eq = new Equation();
      eq.title = 'T-matrix equation';
      const t1 = term(`T-matrix ${p.T}`); vertex4(t1, 'T', 0, 0, p, ch, { label: p.T });
      // the interaction is V, after its option; the legs are in1-leg, in2-leg on the left and out1-leg, out2-leg on the
      // right, and the two lines into T top and bottom
      const t2 = term(`bare interaction ${p.V}`), legsIn = ['in1-leg', 'in2-leg'];
      const v1 = t2.node('v1', 0.8, PAIR), v2 = t2.node('v2', 0.8, -PAIR);
      pair(t2, t2.pt(0, PAIR), v1, t2.pt(0, -PAIR), v2, ch, p, {}, legsIn); pair(t2, v1, t2.pt(1.6, PAIR), v2, t2.pt(1.6, -PAIR), ch, p, {}, ['out1-leg', 'out2-leg']);
      t2.edge(v1, v2, p.interaction, { label: p.V }, 'V');
      const t3 = term(`${p.V}, two propagators, then ${p.T}`);
      const w1 = t3.node('v1', 0.8, PAIR), w2 = t3.node('v2', 0.8, -PAIR);
      pair(t3, t3.pt(0, PAIR), w1, t3.pt(0, -PAIR), w2, ch, p, {}, legsIn);
      t3.edge(w1, w2, p.interaction, { label: p.V }, 'V');
      vertex4(t3, 'T', 2.15, 0, p, ch, { label: p.T, legs: 'ne se' });
      pair(t3, w1, 'T.nw', w2, 'T.sw', ch, p, { top: p.G, bottom: p.G });
      return eq.add('', t1).add('=', t2).add('+', t3);
    }
  },
  parquet: {
    title: 'Parquet decomposition F = Λ + Φ_ph + Φ_ph̄ + Φ_pp', example: 'parquet',
    params: { F: 'F', Lambda: '\\Lambda', line: 'fermion', dressed: true, color: 'muted', captions: true },
    build(p) {
      const eq = new Equation();
      eq.title = 'Parquet equation';
      const tF = term(`full vertex ${p.F}`); vertex4(tF, 'F', 0, 0, p, 'ph', { label: p.F, leg: 0.6 });
      const tL = term(`fully irreducible vertex ${p.Lambda}`); vertex4(tL, 'L', 0, 0, p, 'ph', { label: p.Lambda, color: 'c5', leg: 0.6 });
      const horiz = (ch, gl, cap) => {
        const t = term(`${cap}: ${gl} and ${p.F} joined by two lines in the ${ch} channel`);
        vertex4(t, 'G', 0, 0, p, ch, { label: gl, legs: 'nw sw', leg: 0.6 });
        vertex4(t, 'F', 1.8, 0, p, ch, { label: p.F, legs: 'ne se', leg: 0.6 });
        pair(t, 'G.ne', 'F.nw', 'G.se', 'F.sw', ch, p);
        if (p.captions) t.caption = cap;
        return t;
      };
      const tph = horiz('ph', '\\Gamma_{ph}', '\\Phi_{ph}');
      const tpp = horiz('pp', '\\Gamma_{pp}', '\\Phi_{pp}');
      // transverse particle-hole channel: the two vertices stacked, joined by two vertical lines
      const tv = term(`Φ_ph̄: ${p.F} below the transverse-channel vertex, joined by two vertical lines`);
      const Y = 1.0, legX = BOX_W / 2 + 0.6;
      tv.node('G', 0, Y, 'box', { label: '\\Gamma_{\\overline{ph}}', color: p.color, w: BOX_W, h: BOX_H });
      tv.node('F', 0, -Y, 'box', { label: p.F, color: p.color, w: BOX_W, h: BOX_H });
      // the upper legs (on Γ) are in1-leg and out1-leg, the lower (on F) in2-leg and out2-leg; the vertical lines left, right
      tv.edge(tv.pt(-legX, Y + PAIR), 'G.nw', p.line, { dressed: p.dressed }, 'in1-leg');
      tv.edge('G.ne', tv.pt(legX, Y + PAIR), p.line, { dressed: p.dressed }, 'out1-leg');
      tv.edge(tv.pt(-legX, -Y - PAIR), 'F.sw', p.line, { dressed: p.dressed, flip: true }, 'in2-leg');
      tv.edge('F.se', tv.pt(legX, -Y - PAIR), p.line, { dressed: p.dressed, flip: true }, 'out2-leg');
      tv.edge('G.sw', 'F.nw', p.line, { dressed: p.dressed }, 'left');
      tv.edge('F.ne', 'G.se', p.line, { dressed: p.dressed }, 'right');
      if (p.captions) tv.caption = '\\Phi_{\\overline{ph}}';
      return eq.add('', tF).add('=', tL).add('+', tph).add('+', tv).add('+', tpp);
    }
  },

  // ---------------- GT: the T matrix closed into a self-energy ----------------
  gt: {
    title: 'GT self-energy: a T matrix closed by G (ph: a ladder of W between opposite spins, the magnon; pp: a particle–particle ladder)', example: 'gt label="GT"',
    flags: { arch: { form: 'arch' }, box: { form: 'box' }, ladder: { form: 'ladder' }, ph: { channel: 'ph' }, pp: { channel: 'pp' } },
    params: { form: 'arch', n: -1, channel: 'ph', rung: 'screened', rungLabel: '', T: 'T', label: '', spin: true, up: '\\uparrow', down: '\\downarrow', numbers: false, legs: true, center: false, dressed: false, line: 'fermion', color: 'c5', dir: 'right' },
    // what the options left empty or at 0 draw, for the template reference
    drawn: { n: '3 for `arch` and `ladder`, 0 for `box`' },
    build(p) {
      const form = p.form, ph = p.channel !== 'pp';
      if (!['arch', 'box', 'ladder'].includes(form)) throw new Error(`form=${form}: the forms are arch, box and ladder`);
      // n counts rungs: radial ones in the arch (3), all of them in the ladder (3), those before the box (0)
      const n = p.n >= 0 ? Math.round(p.n) : form === 'box' ? 0 : 3;
      if (form === 'ladder' && n < 2) throw new Error('a closed ladder needs n=2 rungs at least (n=3 is where the T matrix starts)');
      const t = term(`GT self-energy (${ph ? 'particle–hole' : 'particle–particle'} T matrix, ${form === 'arch' ? `drawn like GW with ${n + 2} rungs` : form === 'box' ? `as a box${n ? ` after ${n} rung${n > 1 ? 's' : ''}` : ''}` : `as a ladder of ${n} rungs`}), closed by G`);
      if (form === 'arch') gtArch(t, p, ph, n); else gtClosed(t, p, ph, n, form === 'box');
      // the external electron is the main line, on y = 0 (it lines up with GW); center puts the middle of the
      // ladder there instead, for equations between T matrices
      if (form !== 'arch' && !p.center) shiftY(t, PAIR);
      // the vertices keep the paper's names; in and out name the external electron's ends where they are vertices:
      // in the box form it comes in at a corner of T, and goes out at b1 after one rung or more
      if (form === 'arch') alias(t, { in: 'D', out: 'A' }); else if (form === 'ladder') alias(t, { in: `b${n}`, out: 'b1' }); else if (n) alias(t, { out: 'b1' });
      return p.dir === 'left' ? t : mirror(t);
    }
  },
  'gt-bse': {
    title: 'GT self-energy with the T matrix in the ladder approximation: T = WKWKW + WKT, each closed by G', example: 'gt-bse',
    flags: { ph: { channel: 'ph' }, pp: { channel: 'pp' } },
    params: { channel: 'ph', rung: 'screened', T: 'T', spin: false, up: '\\uparrow', down: '\\downarrow', numbers: true, legs: false, dressed: false, line: 'fermion', color: 'c5', dir: 'right' },
    build(p) {
      const eq = new Equation();
      eq.title = 'GT self-energy with the T matrix in the ladder approximation';
      const base = { ...TEMPLATES.gt.params, ...p, rungLabel: '', label: '', center: true };
      return eq.add('', TEMPLATES.gt.build({ ...base, form: 'box', n: 0 }))
        .add('=', TEMPLATES.gt.build({ ...base, form: 'ladder', n: 3 }))
        .add('+', TEMPLATES.gt.build({ ...base, form: 'box', n: 1 }));
    }
  },

  // ---------------- three and four particles: ladders of more lines ----------------
  nbody: {
    title: 'Ladder of any number of particle lines, with rungs between any two of them', example: 'nbody lines="e h e" rungs="12 23 13"',
    params: { lines: 'e h', rungs: '12 12 12', labels: 'auto', rung: 'screened', rungLabel: 'W', gap: 0.9, spacing: 0.8, line: 'fermion', dressed: false, dir: 'right' },
    build(p) { const t = term(`ladder of the lines ${p.lines} with rungs ${p.rungs}`); rails(t, p); return t; }
  },
  trion: {
    title: 'Trion: two electrons and a hole (X⁻), or two holes and an electron (X⁺), every pair interacting', example: 'trion',
    flags: { negative: { lines: 'e h e' }, positive: { lines: 'h e h' } },
    params: { lines: 'e h e', rungs: '12 23 13 12 23', labels: 'auto', rung: 'screened', rungLabel: 'W', gap: 0.85, spacing: 0.8, line: 'fermion', dressed: false, dir: 'right' },
    build(p) { const t = term(`${nameOf(p.lines)} with rungs ${p.rungs}`); rails(t, p); return t; }
  },
  biexciton: {
    title: 'Biexciton: two electrons and two holes, every pair interacting', example: 'biexciton',
    params: { lines: 'e h e h', rungs: '12+34 13 24 23 14 12+34', labels: 'auto', rung: 'screened', rungLabel: 'W', gap: 0.85, spacing: 0.8, line: 'fermion', dressed: false, dir: 'right' },
    build(p) { const t = term(`${nameOf(p.lines)} with rungs ${p.rungs}`); rails(t, p); return t; }
  },

  // ---------------- particle physics: tree level, and triangle and box loops ----------------
  's-channel': {
    title: 'Tree-level 2 → 2 in the s channel: two particles annihilate into one line, which makes the outgoing pair (e⁻e⁺ → μ⁻μ⁺)',
    example: 's-channel prop=boson label="Z^0"',
    params: { in: 'fermion', out: 'fermion', prop: 'photon', in1: 'e^-', in2: 'e^+', out1: '\\mu^-', out2: '\\mu^+', label: '\\gamma', mom: '', width: 2, vertex: 'dot' },
    build(p) {
      const t = term(`s-channel diagram: a ${p.prop} line between the incoming and the outgoing pair`), w = p.width;
      const a = t.node('a', 0, 0, p.vertex), b = t.node('b', w, 0, p.vertex);
      leg(t, a, -LX, LY, p.in, p.in1, { incoming: true, above: true }, 'in1-leg');
      leg(t, a, -LX, -LY, p.in, p.in2, { incoming: true, anti: true, below: true }, 'in2-leg');
      t.edge(a, b, p.prop, inner(p, p.label), 'prop');
      leg(t, b, w + LX, LY, p.out, p.out1, { incoming: false, above: true }, 'out1-leg');
      leg(t, b, w + LX, -LY, p.out, p.out2, { incoming: false, anti: true, below: true }, 'out2-leg');
      return ports(t, { in: 'a', out: 'b' });
    }
  },
  't-channel': {
    title: 'Tree-level 2 → 2 in the t channel: the two particles exchange a line (e⁻μ⁻ → e⁻μ⁻); anti makes the lower one an antiparticle',
    example: 't-channel anti in2="e^+" out2="e^+"',
    params: { ...EXCHANGE, in1: 'e^-', in2: '\\mu^-', out1: 'e^-', out2: '\\mu^-' },
    build(p) { return exchange(term(`t-channel diagram: a ${p.prop} line exchanged between two particle lines`), p, false); }
  },
  'u-channel': {
    title: 'Tree-level 2 → 2 in the u channel: the t channel with the outgoing particles swapped, for identical ones (e⁻e⁻ → e⁻e⁻)',
    example: 'u-channel',
    params: { ...EXCHANGE, in1: 'e^-', in2: 'e^-', out1: 'e^-', out2: 'e^-' },
    build(p) { return exchange(term(`u-channel diagram: a ${p.prop} line exchanged, the outgoing particles swapped`), p, true); }
  },
  compton: {
    title: 'Compton scattering (e⁻γ → e⁻γ): the electron absorbs the photon, then emits one; crossed emits first',
    example: 'compton crossed',
    params: { line: 'fermion', boson: 'photon', in1: 'e^-', in2: '\\gamma', out1: 'e^-', out2: '\\gamma', label: '', crossed: false, width: 1.6, vertex: 'dot' },
    build(p) {
      const t = term(`Compton scattering${p.crossed ? ', crossed: the photon emitted before the other is absorbed' : ''}`), w = p.width;
      const a = t.node('a', 0, 0, p.vertex), b = t.node('b', w, 0, p.vertex);
      // the electron's legs in1-leg and out1-leg, the photons' in2-leg and out2-leg, as the options that label them
      leg(t, a, -LX, 0, p.line, p.in1, { incoming: true, below: true }, 'in1-leg');
      t.edge(a, b, p.line, { ...plainArrow(p.line), label: p.label, ...(p.label ? { below: true } : {}), place: { below: true } }, 'prop');
      leg(t, b, w + LX, 0, p.line, p.out1, { incoming: false, below: true }, 'out1-leg');
      if (!p.crossed) {
        leg(t, a, -1.05, 0.95, p.boson, p.in2, { incoming: true, above: true }, 'in2-leg');
        leg(t, b, w + 1.05, 0.95, p.boson, p.out2, { incoming: false, above: true }, 'out2-leg');
      } else {
        // the photon coming in reaches b, the one going out leaves a: they cross over the electron line
        leg(t, b, -0.35, 1.35, p.boson, p.in2, { incoming: true, above: true, at: 0.88 }, 'in2-leg');
        leg(t, a, w + 0.35, 1.35, p.boson, p.out2, { incoming: false, above: true, at: 0.88, over: true }, 'out2-leg');
      }
      return ports(t, { in: 'a', out: 'b' });
    }
  },
  annihilation: {
    title: 'Pair annihilation (e⁻e⁺ → γγ): the electron runs from one photon to the other and leaves as the positron; crossed swaps the photons',
    example: 'annihilation',
    params: { line: 'fermion', boson: 'photon', in1: 'e^-', in2: 'e^+', out1: '\\gamma', out2: '\\gamma', label: '', crossed: false, height: 1.5, vertex: 'dot' },
    build(p) {
      const t = term(`pair annihilation into two ${p.boson} lines${p.crossed ? ', crossed' : ''}`);
      return exchange(t, { ...p, in: p.line, out: p.boson, prop: p.line, anti: true, mom: '' }, p.crossed);
    }
  },
  'triangle-loop': {
    title: 'Triangle loop: one line into a loop of three propagators, two out (H → γγ through a top quark); fusion turns it round (gg → H)',
    example: 'triangle-loop fusion legs=gluon top=g bottom=g',
    params: { ext: 'scalar', legs: 'photon', loop: 'fermion', label: 'H', top: '\\gamma', bottom: '\\gamma', loopLabel: 't', fusion: false, size: 1.3, vertex: 'dot' },
    build(p) {
      // built as a decay, the single line coming in on the left, and mirrored for fusion
      const t = term(`triangle loop of ${p.loop} lines: one ${p.ext} line and two ${p.legs} lines${p.fusion ? ' coming in' : ' going out'}`);
      const s = p.size, h = 0.6 * s, a = t.node('a', 0, 0, p.vertex), b = t.node('b', s, h, p.vertex), c = t.node('c', s, -h, p.vertex);
      // the legs by their particles: the single line in-leg (out-leg with fusion), the pair out1-leg and out2-leg (in1-leg
      // and in2-leg); the loop's pieces loop1 (the one loopLabel= labels), loop2, loop3 round the loop as drawn
      const [one, two] = p.fusion ? ['out', 'in'] : ['in', 'out'];
      leg(t, a, -LX - 0.1, 0, p.ext, p.label, { incoming: !p.fusion, above: true }, `${one}-leg`);
      const lp = { ...plainArrow(p.loop) };
      t.edge(a, b, p.loop, { ...lp, label: p.loopLabel }, 'loop1'); t.edge(b, c, p.loop, lp, 'loop2'); t.edge(c, a, p.loop, lp, 'loop3');
      leg(t, b, s + LX, h + 0.6, p.legs, p.top, { incoming: p.fusion, above: true }, `${two}1-leg`);
      leg(t, c, s + LX, -h - 0.6, p.legs, p.bottom, { incoming: p.fusion, below: true }, `${two}2-leg`);
      return ports(p.fusion ? mirror(t) : t, p.fusion ? { in1: 'b', in2: 'c', out: 'a' } : { in: 'a', out1: 'b', out2: 'c' });
    }
  },
  'box-loop': {
    title: 'Box loop: four lines on a loop of four propagators (light-by-light scattering, γγ → γγ)',
    example: 'box-loop',
    params: { legs: 'photon', loop: 'fermion', in1: '\\gamma', in2: '\\gamma', out1: '\\gamma', out2: '\\gamma', loopLabel: '', size: 1.4, vertex: 'dot' },
    build(p) {
      const t = term(`box loop of ${p.loop} lines with four ${p.legs} lines`), s = p.size, h = s / 2;
      const a = t.node('a', 0, h, p.vertex), b = t.node('b', s, h, p.vertex), c = t.node('c', s, -h, p.vertex), d = t.node('d', 0, -h, p.vertex);
      const lp = { ...plainArrow(p.loop) };
      // the loop's pieces loop1 … loop4 clockwise from in1 (loop1 is the one loopLabel= labels); the legs in1-leg … out2-leg
      t.edge(a, b, p.loop, { ...lp, label: p.loopLabel }, 'loop1'); t.edge(b, c, p.loop, lp, 'loop2'); t.edge(c, d, p.loop, lp, 'loop3'); t.edge(d, a, p.loop, lp, 'loop4');
      leg(t, a, -0.85, h + 0.75, p.legs, p.in1, { incoming: true, above: true }, 'in1-leg');
      leg(t, d, -0.85, -h - 0.75, p.legs, p.in2, { incoming: true, below: true }, 'in2-leg');
      leg(t, b, s + 0.85, h + 0.75, p.legs, p.out1, { incoming: false, above: true }, 'out1-leg');
      leg(t, c, s + 0.85, -h - 0.75, p.legs, p.out2, { incoming: false, below: true }, 'out2-leg');
      return ports(t, { in1: 'a', in2: 'd', out1: 'b', out2: 'c' });
    }
  }
};

export { ELLIPSIS };
