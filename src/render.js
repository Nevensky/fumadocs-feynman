// Model -> SVG strings. Pure functions: no DOM, so the same code runs in a React server component, a
// remark plugin at build time, or the browser. Line weights and label sizes are fixed in px and only the
// geometry scales with `unit`, so every diagram on a site has the same strokes and type.

import * as G from './geometry.js';
import { cssColor, cssTextColor } from './theme.js';
import { parseLabel, measureRuns, labelSVG, labelText, labelHTML, escapeXML } from './text.js';
import { LINE_STYLES, STYLE_ALIASES, SHAPES, dressedOf, bareOf } from './model.js';

const THIN = 1.8, HEAVY = 3.2, DOUBLE = 2.2, AMP = 3.6, LABEL = 14, PAD = 6;
export const FONT_INLINE = "'Source Serif 4','STIX Two Text',Cambria,Georgia,'Times New Roman',serif";

const f = (v) => { const r = Math.round(v * 100) / 100; return Object.is(r, -0) ? '0' : String(r); };
const f1 = (v) => { const r = Math.round(v * 10) / 10; return Object.is(r, -0) ? '0' : String(r); };

class BBox {
  constructor() { this.x0 = Infinity; this.y0 = Infinity; this.x1 = -Infinity; this.y1 = -Infinity; }
  add(x, y, pad = 0) {
    if (!isFinite(x) || !isFinite(y)) return;
    this.x0 = Math.min(this.x0, x - pad); this.x1 = Math.max(this.x1, x + pad);
    this.y0 = Math.min(this.y0, y - pad); this.y1 = Math.max(this.y1, y + pad);
  }
  box(x0, y0, x1, y1) { this.add(x0, y0); this.add(x1, y1); }
  get empty() { return this.x0 === Infinity; }
}

// ---------- styles ----------
/** Resolve a style name (built-in, alias or user-defined) plus edge options into drawing parameters. */
export function resolveStyle(name, opts = {}, userStyles = {}) {
  let base = name, mods = {};
  for (let k = 0; k < 8 && userStyles[base]; k++) { const def = userStyles[base]; mods = { ...def.opts, ...mods }; base = def.base; }
  base = STYLE_ALIASES[base] || base;
  // a flag left false on the line (as templates pass them) does not undo one the style sets
  const all = { ...mods };
  for (const [k, v] of Object.entries(opts)) if (v !== false || !(k in mods)) all[k] = v;
  if (all.dressed) base = dressedOf(base);
  if (all.bare) base = bareOf(base);
  const st0 = LINE_STYLES[base];
  if (!st0) return null;
  const st = { ...st0, base };
  if (all.heavy) st.heavy = true;
  // heavy=false written on a line turns a heavy style's weight off, as thin does (templates never pass it)
  if (all.thin || all.heavy === false) st.heavy = false;
  if (all.double !== undefined) st.double = !!all.double;
  if (all.color) st.color = all.color;
  st.width = +all.width || (st.heavy ? HEAVY : THIN);
  // a heavy zigzag gets wider, taller teeth so that its V's stay open instead of filling into a band
  const heavyZig = st.pattern === 'zigzag' && st.heavy;
  st.amp = +all.amp || (st.pattern === 'coil' ? 4 : heavyZig ? 4.2 : AMP);
  st.wl = +all.wl || (st.pattern === 'zigzag' ? (heavyZig ? 9.5 : 7) : 9);
  if (all.dash) st.dash = String(all.dash);
  if (all.marker !== undefined) st.marker = all.marker;
  st.faint = !!all.faint;
  if (all.opacity != null) st.opacity = all.opacity;
  return st;
}

const DOUBLE_HEAD = 1.3, ARROW_CLEAR = 4.5 * 1.3;
// lines that carry no arrow: an arrow marks a fermion (an electron, or a hole running back), and phonons, photons,
// gluons and the Coulomb, screened and impurity interactions are none (their momentum goes beside them, mom=)
export const UNDIRECTED = new Set(['phonon', 'phonon2', 'photon', 'photon2', 'coulomb', 'screened', 'field', 'field2', 'gluon', 'gluon2', 'impurity']);

/** Label clearance from a line's centre: one value per family, so labels of G and G^0 share a baseline. */
function clearance(st) {
  if (st.pattern === 'wave' || st.pattern === 'zigzag' || st.pattern === 'coil') return st.amp + st.width / 2;
  return DOUBLE + THIN / 2;
}

/** Parameters t (along polyline a, 0..1) where two polylines cross. */
function crossings(a, b) {
  const out = [], n = a.length - 1, eps = 1e-7;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = a[i], [x2, y2] = a[i + 1];
    for (let j = 0; j < b.length - 1; j++) {
      const [x3, y3] = b[j], [x4, y4] = b[j + 1];
      const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
      if (Math.abs(den) < 1e-9) continue;
      const ta = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den, tb = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / den;
      // a little slack, so that a crossing exactly where two pieces of a line meet is not lost between them
      if (ta >= -eps && ta <= 1 + eps && tb >= -eps && tb <= 1 + eps) out.push((i + Math.min(1, Math.max(0, ta))) / n);
    }
  }
  return out;
}

function halfWidth(st) {
  // mitered corners of a heavy zigzag reach about one stroke width past the tooth
  if (st.pattern === 'zigzag' && st.heavy) return st.amp + st.width * 1.1;
  if (st.pattern === 'wave' || st.pattern === 'zigzag' || st.pattern === 'coil') return st.amp + st.width / 2;
  return (st.double ? DOUBLE : 0) + st.width / 2;
}

// ---------- line patterns ----------
// a count of waves, teeth, dashes or dots: rounded to 1/1000 first, so that a length at exactly n + 1/2 periods
// rounds the same way whether its ends carry floating-point noise or were written out to four decimals
const cnt = (x) => Math.round(Math.round(x * 1000) / 1000);

function poly(P, dec = f1) {
  let d = `M${dec(P[0][0])} ${dec(P[0][1])}`;
  for (let i = 1; i < P.length; i++) d += `L${dec(P[i][0])} ${dec(P[i][1])}`;
  return d;
}

function solidD(c, off) {
  if (c.type === 'line') {
    const [p0, p1] = G.sample(c, 1);
    const a = G.offset(p0, off), b = G.offset(p1, off);
    return `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`;
  }
  const sg = Math.sign(c.span) || 1, R = Math.max(0.1, c.R + off * sg);
  const pt = (th) => [c.cx + R * Math.cos(th), c.cy + R * Math.sin(th)];
  const segs = Math.abs(c.span) > Math.PI * 1.99 ? 2 : 1;
  const p0 = pt(c.th0);
  let d = `M${f(p0[0])} ${f(p0[1])}`;
  for (let k = 1; k <= segs; k++) {
    const p1 = pt(c.th0 + (c.span * k) / segs);
    // (a half circle's span is pi give or take float noise: either flag draws it, so the short one, whatever the noise)
    const large = Math.abs(c.span / segs) > Math.PI + 1e-3 ? 1 : 0, sweep = c.span > 0 ? 1 : 0;
    d += `A${f(R)} ${f(R)} 0 ${large} ${sweep} ${f(p1[0])} ${f(p1[1])}`;
  }
  return d;
}

function waveD(c, off, amp, wl) {
  const L = G.length(c), nw = Math.max(1, cnt(L / wl)), N = Math.max(16, nw * 10);
  return poly(G.sample(c, N).map((p, i) => G.offset(p, off + amp * Math.sin((G.TAU * nw * i) / N))));
}

function zigzagD(c, off, amp, wl) {
  const L = G.length(c), nz = Math.max(2, cnt(L / wl));
  const pts = G.sample(c, nz * 2);
  return poly(pts.map((p, i) => G.offset(p, off + (i === 0 || i === pts.length - 1 ? 0 : (i % 2 ? 1 : -1) * amp))));
}

// gluon: a helix seen from the side; loops form where the backward swing beats the forward drift.
// theta runs over n turns less half a turn, so the coil is mirror-symmetric: n arches and n - 1 open loops,
// both ends leave the axis on an arch, and the coil never runs past its ends
function coilD(c, amp, wl, off = 0) {
  const L = G.length(c), n = Math.max(2, cnt(L / wl)), Th = G.TAU * n - Math.PI;
  let kr = 1.1 * amp, lam = (L - 2 * kr) / Th;
  if (kr < 1.3 * lam) { kr = 1.3 * lam; lam = (L - 2 * kr) / Th; }
  const N = n * 24, P = [];
  for (let i = 0; i <= N; i++) {
    const th = (Th * i) / N;
    const u = lam * th + kr * (1 - Math.cos(th)), v = amp * Math.sin(th) + off;
    const s = u / L, sc = Math.min(1, Math.max(0, s)), p = G.at(c, sc), d = G.tan(c, sc), ex = (s - sc) * L;
    P.push([p[0] + d[0] * ex + d[1] * v, p[1] + d[1] * ex - d[0] * v]);
  }
  return poly(P);
}

// dashes stretched so that a line starts and ends on a full dash; `centers` (px along the line) are crossings of
// a line that passes over others, which should each fall on a dash, not between two
export function dashFit(L, spec, scale = 1, centers = []) {
  const [d, g] = spec.split(/[\s,]+/).map(Number);
  if (!(d > 0) || !(g >= 0)) return spec;
  // keep the dash length and put the rest into the gaps, so that every line of a style has the same rhythm
  // and starts and ends on a full dash; very short lines fall back to scaling both
  let k = Math.max(2, cnt((L + g) / (d + g))), gap = (L - k * d) / (k - 1);
  while (k > 2 && gap < 0.75 * g) { k--; gap = (L - k * d) / (k - 1); }
  while (gap > 1.4 * g && (L - (k + 1) * d) / k >= 0.75 * g) { k++; gap = (L - k * d) / (k - 1); }
  let dd = d;
  if (gap < 0.75 * g) { const sc = L / (2 * d + g); dd = d * sc; gap = g * sc; }
  else if (centers.length) {
    // of the dash counts whose gaps stay within reason, take the one whose dashes sit closest to the crossings
    const miss = (kk, gg) => Math.max(...centers.map((c) => {
      const j = Math.min(kk - 1, Math.max(0, Math.round((c - d / 2) / (d + gg))));
      return Math.abs(c - (d / 2 + j * (d + gg)));
    }));
    let best = { gap, e: miss(k, gap) };
    for (let kk = Math.max(2, k - 2); kk <= k + 2; kk++) {
      const gg = (L - kk * d) / (kk - 1);
      if (kk === k || gg < 0.6 * g || gg > 1.6 * g) continue;
      const e = miss(kk, gg);
      if (e < best.e - 0.5) best = { gap: gg, e };
    }
    gap = best.gap;
  }
  // a strand of a double line on an arc is longer or shorter than the centre line: the same dashes, scaled
  return `${f(dd * scale)} ${f(gap * scale)}`;
}
const dotFit = (L) => `0 ${f(L / Math.max(2, cnt(L / 4.2)))}`;

function arrowHead(x, y, tx, ty, color, scale = 1) {
  // one angle for a head that points left, whatever the sign of a vanishing y component (about 180, never -180), so
  // that a head within a degree of it is written alike when its line's ends move by a rounding
  let ang = Math.round((Math.atan2(ty, tx) * 18000) / Math.PI) / 100;
  if (ang < -179) ang += 360;
  return `<path d="M5 0L-4 -4.5L-2 0L-4 4.5Z" transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})${scale !== 1 ? ` scale(${f(scale)})` : ''}" style="fill:${color}"/>`;
}

// ---------- labels ----------
/** A title as plain text: the words that hold TeX (a template's labels) are read as labels, the rest kept as written. */
const plainTitle = (t) => String(t).split(/(\s+)/).map((w) => (/[\\^_]/.test(w) ? labelText(w) : w)).join('');
function placeLabel(out, bb, runs, px, py, nx, ny, gap, color, size = LABEL, { edge = false, boxes = null } = {}) {
  const m = measureRuns(runs, size), h = m.bottom - m.top;
  const ext = Math.abs(nx) * (m.w / 2) + Math.abs(ny) * (h / 2);
  const cx = px + nx * (gap + ext), cy = py + ny * (gap + ext);
  const base = cy - (m.top + m.bottom) / 2;
  // edge: beside a line that runs up the page, the label starts at the gap whatever its width in the font in use
  // (wider than the measure for some), so that its near edge keeps clear of what lies between it and the line
  if (edge && Math.abs(nx) > 0.92) {
    const x = px + nx * gap, s = Math.sign(nx), far = x + s * (m.w + Math.max(3, 0.15 * m.w));
    out.push(labelSVG(runs, x, base, { size, color, anchor: s > 0 ? 'start' : 'end' }));
    bb.box(Math.min(x, far), base + m.top, Math.max(x, far), base + m.bottom);
    boxes?.push([Math.min(x, far), base + m.top, Math.max(x, far), base + m.bottom]);
    return;
  }
  out.push(labelSVG(runs, cx, base, { size, color }));
  bb.box(cx - m.w / 2, base + m.top, cx + m.w / 2, base + m.bottom);
  boxes?.push([cx - m.w / 2, base + m.top, cx + m.w / 2, base + m.bottom]);
}
/** The box [x0, y0, x1, y1] a label would take, placed as placeLabel places it (not beside a line up the page). */
function labelBox(runs, px, py, nx, ny, gap, size = LABEL) {
  const m = measureRuns(runs, size), h = m.bottom - m.top;
  const ext = Math.abs(nx) * (m.w / 2) + Math.abs(ny) * (h / 2);
  const cx = px + nx * (gap + ext), cy = py + ny * (gap + ext), base = cy - (m.top + m.bottom) / 2;
  return [cx - m.w / 2, base + m.top, cx + m.w / 2, base + m.bottom];
}
/** Where a vertex's label goes: inside its shape, or beside it in pos='s direction (dx, dy), 4 px beyond its reach there. */
function vertexLabelAt(n) {
  const { sh, shape, o } = n, kind = sh.kind;
  if ((kind === 'blob' || kind === 'box' || kind === 'tri' || kind === 'lens') && (!o.pos || o.pos === 'center')) return { inside: true };
  const [dx, dy] = dirVec(o.pos || 'below', -90);
  // (a box's reach is its half-sides')
  const gap = kind === 'lens' ? G.lensReach(shape, dx, dy) + 4 : kind === 'box' ? Math.abs(dx) * shape.w / 2 + Math.abs(dy) * shape.h / 2 + 4 : (kind === 'none' ? 0 : shape.r) + 4;
  return { inside: false, dx, dy, gap, size: o.size ? +o.size : 13 };
}
/** The corners of a triangle vertex: pointing right unless dir= turns it, or left on a mirrored one (a mirror image's). */
function triangle(n) {
  const [dx, dy] = dirVec(n.o.dir, n.mirrored ? 180 : 0), r = n.shape.r;
  return [0, 120, 240].map((a) => { const t = (a * Math.PI) / 180; return [n.px + r * (dx * Math.cos(t) - dy * Math.sin(t)), n.py + r * (dx * Math.sin(t) + dy * Math.cos(t))]; });
}
/** Where the segments from a to b and from c to d cross, or null. */
function segmentsMeet(a, b, c, d) {
  const u = [b[0] - a[0], b[1] - a[1]], v = [d[0] - c[0], d[1] - c[1]], w = [c[0] - a[0], c[1] - a[1]], x = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(x) < 1e-9) return null;
  const s = (w[0] * v[1] - w[1] * v[0]) / x, t = (w[0] * u[1] - w[1] * u[0]) / x;
  return s >= 0 && s <= 1 && t >= 0 && t <= 1 ? [a[0] + s * u[0], a[1] + s * u[1]] : null;
}
/** The part of the segment from a to b inside a box, as [t0, t1] along it, or null (Liang and Barsky). */
function cutByBox(a, b, [x0, y0, x1, y1]) {
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [t0, t1];
}
const segmentMeetsBox = (a, b, box) => cutByBox(a, b, box) != null;
/** Whether a box overlaps a convex polygon by more than a px, to 1/100 px (separating axes: the box's sides and the polygon's). */
function boxOnPolygon([x0, y0, x1, y1], pts) {
  const axes = [[1, 0], [0, 1], ...pts.map((p, i) => { const q = pts[(i + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; })];
  const span = (ps, [ax, ay]) => { const v = ps.map(([x, y]) => x * ax + y * ay); return [Math.min(...v), Math.max(...v)]; };
  const box = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  return axes.every((a) => { const [p, q] = span(box, a), [u, v] = span(pts, a); return r100(q - u) > 1 && r100(v - p) > 1; });
}
/**
 * Whether two boxes overlap by more than a px (boxes that only touch do not), to 1/100 px: an overlap of a px give or
 * take float noise, or the four decimals a copy written out by hand (By hand) rounds a point to, reads alike.
 */
const r100 = (v) => Math.round(v * 100) / 100;
const overlaps = (a, b) => r100(b[2] - a[0]) > 1 && r100(a[2] - b[0]) > 1 && r100(b[3] - a[1]) > 1 && r100(a[3] - b[1]) > 1;

const DIRS = { up: 90, n: 90, above: 90, top: 90, down: -90, s: -90, below: -90, bottom: -90, left: 180, w: 180, right: 0, e: 0, ne: 45, nw: 135, se: -45, sw: -135 };
/** Direction word or degrees (counter-clockwise from east) -> screen unit vector. */
export function dirVec(d, fallback = 90) {
  let deg = typeof d === 'number' ? d : d == null || d === '' ? fallback : DIRS[d] ?? parseFloat(d);
  if (!isFinite(deg)) deg = fallback;
  const r = (deg * Math.PI) / 180;
  return [Math.cos(r), -Math.sin(r)];
}

/**
 * Signed bend (the arc's height divided by its chord; positive = left of the written direction a -> b) of a line:
 *   bend=0.42            ratio; its sign counts from the written direction
 *   bulge=1.2 above      height in diagram units, on the side of the page that above/below names
 * s is the page side resolved from above/below (+1 = left of a -> b, -1 = right, 0 = none given).
 * Returns { bend, error }.
 */
export function bendOf(o, a, b, u, s = 0) {
  if (o.height != null) return { bend: 0, error: 'height= is now bulge=, measured on the page: write bulge=1.2 above (or below)' };
  if (o.toward != null) return { bend: 0, error: 'toward= is now a bare above or below, as in "arc above" or "bulge=1.2 below"' };
  const c = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (c < 1e-9) return { bend: 0 };
  let v;
  if (o.bulge != null) {
    if (o.bend != null) return { bend: 0, error: 'bulge= and bend= (or bend, arc) all set the size of the arc: keep one' };
    const h = +o.bulge;
    if (!isFinite(h)) return { bend: 0, error: 'bulge expects a number of units, as in bulge=1.2 above' };
    // bulge never takes its side from the order the ends are written in
    if (!s) return { bend: 0, error: `bulge=${o.bulge} needs above or below, as in bulge=${o.bulge} above` };
    if (h < 0) return { bend: 0, error: `bulge=${o.bulge}: ${o.above ? 'above' : 'below'} already gives the side, so drop the minus sign` };
    // (with room for By hand's rounding of the ends to four decimals, which can shorten the gap by a little)
    if (h * u > c / 2 + Math.max(1e-6, 2e-4 * u)) {
      return { bend: 0, error: `bulge=${o.bulge} is more than half the ${+(c / u).toFixed(2)}-unit distance between the ends, so the arc would be wider than the gap; use arc for a half circle, a smaller bulge, or bend= for more than a half circle` };
    }
    v = Math.min(h * u, c / 2) / c;
  } else if (o.bend != null) {
    v = +o.bend;
    if (!isFinite(v)) return { bend: 0, error: 'bend expects a number: the arc’s height divided by the distance between its ends' };
  } else return { bend: 0 };
  if (s && v) {
    if (v < 0) return { bend: 0, error: `bend=${o.bend}: ${o.above ? 'above' : 'below'} already gives the side, so drop the minus sign` };
    v *= s;
  }
  return { bend: v };
}

/**
 * The side of its own a line's label takes where no side=, above or below places it, and its momentum arrow the other
 * side of (1 the left of the written direction, -1 the right): its place's (opts.place, where a template puts a label
 * given later by the line's name) where that fits the line as it is drawn now (left or right, which hold on an arc too,
 * as a side the template gave does; above or below on a straight line; in or out on an arc), else outside an arc, and
 * the left of a straight line, or its right on a line of a mirror image (mirrored, which the template sets), so that a
 * label or an arrow given later is mirrored too.
 */
function ownSide(o, mirrored, bend, a, b) {
  const pl = o.place, convex = Math.sign(bend) || 1;
  if (bend) {
    if (pl?.side === 'in') return -convex;
    if ((pl?.side === 'left' || pl?.side === 'right') && !pl.above && !pl.below) return pl.side === 'left' ? 1 : -1;
    return convex;
  }
  if (pl?.side === 'left' || pl?.side === 'right') return pl.side === 'left' ? 1 : -1;
  if (pl?.above || pl?.below) {
    const cdx = b[0] - a[0], cdy = b[1] - a[1];
    if (Math.hypot(cdx, cdy) > 1e-9 && Math.abs(cdy) <= Math.abs(cdx) + 1e-6) return (pl.above ? 1 : -1) * Math.sign(cdx);
  }
  return mirrored ? -1 : 1;
}

// ---------- the term ----------
export function renderTerm(term, ctx) {
  const u = ctx.unit, uid = ctx.uid, styles = ctx.styles || {}, errors = ctx.errors;
  const lopt = { scriptItalic: ctx.scriptItalic };
  const bb = new BBox();
  const lines = [], marks = [], nodes = [], labels = [], defs = [];
  // the boxes of the lines' labels placed so far, so that a label with no side given keeps clear of them
  const placed = [];
  const err = (msg, line) => errors.push({ message: msg, line });

  // vertices in px
  const N = new Map();
  for (const nd of term.nodes.values()) {
    const sh = SHAPES[nd.shape];
    if (!sh) { err(`unknown vertex shape "${nd.shape}"`, nd.line); continue; }
    const o = nd.opts || {}, x = nd.x * u, y = -nd.y * u;
    let shape;
    if (sh.kind === 'box') shape = { kind: 'rect', x, y, w: (+o.w || sh.wu) * u, h: (+o.h || sh.hu) * u };
    else if (sh.kind === 'lens') {
      // upright unless dir says left or right; w and h are its width and height on the page, as for a box (by
      // default wu thick and hu long). It is never thicker than it is long: two circles cannot make that lens.
      const horiz = Math.abs(dirVec(o.dir, 90)[0]) > 0.7;
      const along = (+(horiz ? o.w : o.h) || sh.hu) * u, across = Math.min(along, (+(horiz ? o.h : o.w) || sh.wu) * u);
      shape = { kind: 'lens', x, y, horiz, w: horiz ? along : across, h: horiz ? across : along };
    }
    else shape = { kind: 'circle', x, y, r: o.r != null ? +o.r * u : sh.ru ? sh.ru * u : sh.r };
    N.set(nd.name, { ...nd, px: x, py: y, sh, shape, o });
  }
  // whether a box lies on a vertex that is drawn (a point a template invents is not): on a triangle itself, not on the
  // circle through its corners
  const onVertex = (bx, skip = () => false) => [...N.values()].some((n) => {
    if (n.anon || n.sh.kind === 'none' || skip(n)) return false;
    const sh = n.shape;
    if (n.sh.kind === 'tri') return boxOnPolygon(bx, triangle(n));
    if (sh.kind === 'rect' || sh.kind === 'lens') return overlaps(bx, [sh.x - sh.w / 2, sh.y - sh.h / 2, sh.x + sh.w / 2, sh.y + sh.h / 2]);
    const dx = Math.max(bx[0] - n.px, 0, n.px - bx[2]), dy = Math.max(bx[1] - n.py, 0, n.py - bx[3]);
    return r100(Math.hypot(dx, dy)) < r100(sh.r || 0);
  });
  // a vertex by its name, or by an alias a template keeps for it (its earlier name: a for in, b for out, …)
  const named = (nm) => N.get(nm) ?? (term.aliases?.has(nm) ? N.get(term.aliases.get(nm)) : undefined);
  // a double line is wider than a plain dot: where one ends on a dot, every dot of the term grows so that
  // both strands end on its rim, and all dots keep one size
  const doubleAtDot = term.edges.some((e) => {
    if (e.hidden) return false;
    const st = resolveStyle(e.style, e.opts || {}, styles);
    return st && st.double && [e.from.node, e.to.node].some((nm) => nm && named(nm)?.sh.kind === 'dot');
  });
  if (doubleAtDot) for (const n of N.values()) if (n.sh.kind === 'dot' && n.o.r == null) n.shape.r = Math.max(n.shape.r, DOUBLE + THIN / 2 + 1.2);

  const NAMED = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne: [1, -1], nw: [-1, -1], se: [1, 1], sw: [-1, 1], c: [0, 0], center: [0, 0] };
  const CORNERS = { ne: [1, -1], nw: [-1, -1], se: [1, 1], sw: [-1, 1] };
  const anchorPoint = (n, a, line) => {
    let d = NAMED[a];
    if (!d) {
      const deg = parseFloat(a);
      if (!isFinite(deg)) { err(`unknown anchor ".${a}" on vertex "${n.name}"`, line); d = [0, 0]; }
      else d = [Math.cos((deg * Math.PI) / 180), -Math.sin((deg * Math.PI) / 180)];
    }
    if (!d[0] && !d[1]) return [n.px, n.py];
    if (n.shape.kind === 'rect' && NAMED[a]) return [n.px + (d[0] * n.shape.w) / 2, n.py + (d[1] * n.shape.h) / 2];
    const L = Math.hypot(d[0], d[1]);
    return G.boundary(n.shape, d[0] / L, d[1] / L);
  };
  // The corner names of a box (nw, ne, sw, se) are ports: points on a face, 0.2 units in from that corner.
  // A line that arrives more horizontally enters the side face, one that arrives more vertically the top or
  // bottom face, so single and double lines meet the face squarely instead of grazing the rounded corner.
  const port = (n, a, otherEnd) => {
    const [sx, sy] = CORNERS[a], hw = n.shape.w / 2, hh = n.shape.h / 2;
    const cx = n.px + sx * hw, cy = n.py + sy * hh;
    const inset = Math.min(0.2 * u, hw / 2, hh / 2);
    const horizontal = Math.abs(otherEnd[0] - cx) >= Math.abs(otherEnd[1] - cy);
    return horizontal ? [cx, cy - sy * inset] : [cx - sx * inset, cy];
  };
  const resolve = (ep, line) => {
    if (ep.node) {
      const n = named(ep.node);
      if (!n) { err(`unknown vertex "${ep.node}"`, line); return null; }
      if (ep.anchor && n.shape.kind === 'rect' && CORNERS[ep.anchor]) {
        const [sx, sy] = CORNERS[ep.anchor];
        return { p: [n.px + (sx * n.shape.w) / 2, n.py + (sy * n.shape.h) / 2], shape: null, node: n, port: ep.anchor };
      }
      if (ep.anchor) return { p: anchorPoint(n, ep.anchor, line), shape: null, node: n };
      // small dots do not stop plain lines (they meet at the centre), but patterned, dashed and double lines stop at
      // the rim, so that their pattern starts where it can be seen
      const rim = n.sh.kind === 'dot' || n.sh.kind === 'square' ? n.shape : null;
      return { p: [n.px, n.py], shape: n.sh.trim ? n.shape : null, rim, node: n };
    }
    if (ep.at) return { p: [ep.at[0] * u, -ep.at[1] * u], shape: null };
    return null;
  };
  const place = (ep, other) => ({ p: [other.p[0] + ep.rel[0] * u, other.p[1] - ep.rel[1] * u], shape: null });

  // lines
  const desc = [];
  // every line drawn so far, sampled, for the gaps where later lines cross it, and for the momentum arrows to keep clear of
  const drawn = [];
  const momentum = []; // momentum arrows, drawn after every line
  const gridLines = []; // line names for the grid: where each named line's name goes
  for (const e0 of term.edges) {
    // a line left out with none draws nothing, cuts no gaps and holds no place
    if (e0.hidden) continue;
    // a drawing error of a line that a statement changed is reported at that statement
    const e = e0.changed != null ? { ...e0, line: e0.changed } : e0;
    const o = e.opts || {};
    const st = resolveStyle(e.style, o, styles);
    if (!st) { err(`unknown line style "${e.style}"`, e.line); continue; }
    if ((o.arrow === 'fwd' || o.arrow === 'back') && UNDIRECTED.has(st.base)) {
      err(`a ${st.base} line carries no arrow (an arrow marks a fermion: an electron, or a hole running back): draw it with -- (a leg without in or out), and show the momentum it carries with mom="q" beside it`, e.line);
      continue;
    }
    let A = e.from.rel ? null : resolve(e.from, e.line);
    let B = e.to.rel ? null : resolve(e.to, e.line);
    if (e.from.rel && e.to.rel) { err('a line needs a vertex or a point at one end at least; both ends are relative +(dx,dy)', e.line); continue; }
    if (e.from.rel && B) A = place(e.from, B);
    if (e.to.rel && A) B = place(e.to, A);
    if (!A || !B) continue;
    // box ports take their face from the direction in which the line leaves them: towards the other end for a
    // straight line, along the tangent for an arc (an arc over the top of a box leaves from its top face);
    // a relative end then follows the port
    const Ap = A.p, Bp = B.p;
    let towardA = Bp, towardB = Ap;
    if ((A.port || B.port) && !o.loop && (o.bend != null || o.bulge != null)) {
      const pw = o.above ? 1 : o.below ? -1 : 0, cdx = Bp[0] - Ap[0];
      const s0 = pw * Math.sign(cdx), steep = (P, Q) => pw && Math.abs(Q[1] - P[1]) > Math.abs(Q[0] - P[0]) + 1e-6;
      const b0 = bendOf(o, Ap, Bp, u, s0).bend;
      if (b0) {
        const c0 = G.arc(Ap, Bp, b0), ta = G.tan(c0, 0), tb = G.tan(c0, 1);
        const tA = [Ap[0] + ta[0] * 1e3, Ap[1] + ta[1] * 1e3], tB = [Bp[0] - tb[0] * 1e3, Bp[1] - tb[1] * 1e3];
        // the tangent's faces only if the arc still fits between the ports they give (two ports on one face are
        // closer than the corners, so a bulge measured on the corners may not fit) and leave it an above and a below;
        // else the chord's faces
        const up = ([x, y]) => [x, y - 1e3], ends = ([a, b]) => [A.port ? port(A.node, A.port, a) : Ap, B.port ? port(B.node, B.port, b) : Bp];
        const t = [[tA, tB], [Bp, Ap], [up(Ap), up(Bp)]].find((q) => { const [pa, pb] = ends(q); return !steep(pa, pb) && !bendOf(o, pa, pb, u, s0).error; });
        if (t) [towardA, towardB] = t;
      }
    }
    if (A.port) { A.p = port(A.node, A.port, towardA); if (e.to.rel) B = place(e.to, A); }
    if (B.port) { B.p = port(B.node, B.port, towardB); if (e.from.rel) A = place(e.from, B); }

    if (o.loop && A.node !== B.node) {
      // name a vertex the loop could be on, not a point a leg invented
      const nm = [e.from.node, e.to.node].find((x) => x && !named(x)?.anon);
      err(`loop draws a line from a vertex back to itself${nm ? `: write ${nm} -- ${nm} … loop` : ''}`, e.line);
      continue;
    }
    // a line between two names of one vertex (in and a, the earlier name a template keeps for it) is a mistake, not a loop
    if (!o.loop && A.node && A.node === B.node && e.from.node !== e.to.node && !e.from.anchor && !e.to.anchor) {
      err(`${e.from.node} and ${e.to.node} name one vertex, ${A.node.name}: write ${A.node.name} -- ${A.node.name} … loop for a loop`, e.line);
      continue;
    }
    const isLoop = o.loop || (A.node && A.node === B.node && !e.from.anchor && !e.to.anchor);
    // above / below name a side of the page, whatever order the ends are written in
    if (o.above && o.below) err('a line is above or below, not both', e.line);
    // (a template's word for a label gives way on a straight line steeper than 45°, which has no above or below: the
    // label then goes beside it; By hand leaves the word out)
    const word = o.above ? 'above' : o.below ? 'below' : null, straightW = o.bend == null && o.bulge == null && !o.loop;
    const gives = !!word && straightW && !!o.place?.[word] && !e0.placed?.page && Math.abs(B.p[1] - A.p[1]) > Math.abs(B.p[0] - A.p[0]) + 1e-6;
    const pageW = gives ? null : word;
    let curve, bend = 0, s = 0;
    if (isLoop) {
      if (pageW && o.dir != null) err(`${pageW} already gives the loop's direction: drop dir=${o.dir}`, e.line);
      if (o.bulge != null || o.bend != null) err("a loop's size is size=, its diameter in units", e.line);
      if (pageW && o.size != null && !(+o.size > 0)) err(`size=${o.size}: ${pageW} already gives the loop's side, so the size must be positive`, e.line);
      if (o.side === 'left' || o.side === 'right') { if (pageW) err(`${pageW} places the loop; put its label with side=in or side=out`, e.line); }
      const [dx, dy] = dirVec(pageW ? (pageW === 'above' ? 'up' : 'down') : o.dir, 90);
      const sz = (+o.size || 1) * u;
      if (A.shape) {
        // a loop on a disk, blob or box starts inside it and is trimmed, so it enters the shape symmetrically
        const b = G.boundary(A.shape, dx, dy), r = Math.hypot(b[0] - A.p[0], b[1] - A.p[1]);
        const p = [A.p[0] + dx * 0.55 * r, A.p[1] + dy * 0.55 * r];
        curve = G.trim(G.loop(p, Math.atan2(dy, dx), sz + 0.45 * r, !!o.cw), A.shape, A.shape) || G.loop(b, Math.atan2(dy, dx), sz, !!o.cw);
      } else curve = G.loop(A.p, Math.atan2(dy, dx), sz, !!o.cw);
    } else {
      if (pageW) {
        // resolved once against the chord: centres after anchors, box ports and relative ends, before trimming
        const cdx = B.p[0] - A.p[0], cdy = B.p[1] - A.p[1];
        if (Math.hypot(cdx, cdy) < 1e-9) err(`${pageW}: this line has no length`, e.line);
        else if (Math.abs(cdy) > Math.abs(cdx) + 1e-6) err(`${pageW}: this line is steeper than 45°, so it has no above or below; use side=left or side=right, counted along the written direction (written upwards, left is the page's left)`, e.line);
        else s = (pageW === 'above' ? 1 : -1) * Math.sign(cdx);
      }
      const bo = bendOf(o, A.p, B.p, u, s);
      if (bo.error) err(bo.error, e.line);
      bend = bo.bend;
      if (s && !bend) {
        // on a straight line a page word places the label, so there has to be one
        if (!o.label && !o.mom) err(`${pageW} places the label of a straight line, and this line has none; to curve it write arc ${pageW}, bend ${pageW} or bulge=1 ${pageW}`, e.line);
        if (o.side) err(`${pageW} already places the label: drop side=${o.side}`, e.line);
      }
      if (bend && s && (o.side === 'left' || o.side === 'right')) err(`${pageW} places the arc; put its label with side=in or side=out`, e.line);
      if (!bend && (o.side === 'in' || o.side === 'out')) err(`side=${o.side} is for arcs and loops; a straight line has no inside`, e.line);
      const soft = st.pattern !== 'solid' || st.double;
      // a double line is trimmed where its strands (not its centre line) meet the rim
      const rimOf = (X) => (X.shape || !soft || !X.rim ? X.shape : { ...X.rim, r: st.double ? Math.sqrt(Math.max(0, X.rim.r ** 2 - DOUBLE ** 2)) + 0.2 : X.rim.r + 0.4 });
      curve = G.trim(G.arc(A.p, B.p, bend), rimOf(A), rimOf(B));
      if (!curve) {
        // nothing of it lies outside the shapes at its ends: say so rather than leave it out without a word
        const nm = (ep) => (ep.node && !named(ep.node)?.anon ? `"${ep.node}"` : 'a point');
        err(`the line from ${nm(e.from)} to ${nm(e.to)} lies inside the vertex at its end: move its ends apart`, e.line);
        continue;
      }
    }
    const L = G.length(curve);
    // arrows and labels sit halfway between two vertices, even when only one end was trimmed;
    // with a free end (a leg), halfway along what is drawn
    const bothVertices = !isLoop && A.node && B.node && !A.node.anon && !B.node.anon && curve.t1 != null;
    const tMid = bothVertices ? Math.min(0.9, Math.max(0.1, (0.5 - curve.t0) / (curve.t1 - curve.t0))) : 0.5;
    const col = cssColor(st.color);
    const fade = st.faint ? ';opacity:.35' : st.opacity != null && st.opacity !== '' ? `;opacity:${+st.opacity}` : '';
    const hw = halfWidth(st);
    // Where this line crosses a line drawn before it, a band of the page colour laid under it cuts a gap in the
    // other line, so that it reads as passing over. Patterned lines do this among themselves; a line marked
    // `over` does it to every line it crosses (a rung between rails that are not neighbours, crossed rungs).
    const patterned = st.pattern === 'wave' || st.pattern === 'zigzag' || st.pattern === 'coil';
    const mine = G.sample(curve, 48).map((p) => [p.x, p.y]);
    const cuts = [], over = [];
    const seen = (list, t) => list.some((c) => Math.abs(c - t) * L < 4);
    const haloW = patterned ? 2 * st.amp + st.width + 3 : 2 * hw + 5;
    // arrowheads are painted after every line, so one at a crossing would sit on top of the line passing over it:
    // it moves to the middle of the longer piece of its line beside the gap
    const moveArrow = (ln, pt) => {
      const a = ln.arrow;
      let k = 0, dmin = Infinity;
      ln.pts.forEach((q, i) => { const dd = Math.hypot(q[0] - pt[0], q[1] - pt[1]); if (dd < dmin) { dmin = dd; k = i; } });
      const tc = k / (ln.pts.length - 1);
      if (Math.abs(tc - a.t) * ln.L > 22.01) return;
      const g = (haloW / 2 + 6) / ln.L, left = tc - g, right = 1 - tc - g;
      if (Math.max(left, right) * ln.L < 13.99) return;
      const t = left >= right ? left / 2 : tc + g + right / 2;
      const p = G.at(ln.curve, t), d = G.tan(ln.curve, t), tx = d[0] * a.sgn, ty = d[1] * a.sgn;
      marks[a.idx] = arrowHead(p[0] - tx * 0.5, p[1] - ty * 0.5, tx, ty, a.col, a.head);
      a.t = t;
    };
    for (const other of drawn) {
      if (!o.over && !(patterned && other.patterned)) continue;
      const oa = other.pts[0], ob = other.pts[other.pts.length - 1];
      for (const t of crossings(mine, other.pts)) {
        const pt = G.at(curve, t), near = (q) => Math.hypot(pt[0] - q[0], pt[1] - q[1]) < 10;
        if (near(mine[0]) || near(mine[mine.length - 1])) continue;
        // lines that meet at a vertex do not cross there, but a rail that is only split at a point (to place
        // its arrows) still runs on through it
        if (near(oa) && (!o.over || other.realA)) continue;
        if (near(ob) && (!o.over || other.realB)) continue;
        if (o.over && !seen(over, t)) over.push(t);
        // a dashed or dotted line has gaps of its own: a cut would only leave slivers of dashes beside this line
        if (other.pattern !== 'dash' && other.pattern !== 'dot' && !seen(cuts, t)) cuts.push(t);
        if (other.arrow) moveArrow(other, pt);
      }
    }
    for (const t of cuts) {
      const dt = 11 / L;
      lines.push(`<path d="${solidD(G.sub(curve, Math.max(0, t - dt), Math.min(1, t + dt)), 0)}" style="stroke:${cssColor('surface')};stroke-width:${f(haloW)}"/>`);
    }
    const me = { e: e0, hw, width: st.width, waves: [], ends: [A.p, B.p], pts: mine, patterned, pattern: st.pattern, realA: !!(A.node && !A.node.anon), realB: !!(B.node && !B.node.anon), curve, L, arrow: null };
    drawn.push(me);
    if (st.underlay === 'dash') {
      // the dashes under a field line follow the wave: one dash per period, centred where the wave rises through the axis
      const per = L / Math.max(1, cnt(L / st.wl));
      lines.push(`<path d="${solidD(curve, 0)}" style="stroke:${col};stroke-width:1.2;stroke-dasharray:${f(per / 2)} ${f(per / 2)};stroke-dashoffset:${f(per / 4)}${fade}"/>`);
    }
    for (const off of st.double ? [-DOUBLE, DOUBLE] : [0]) {
      let d, extra = '';
      const strand = curve.type === 'circ' ? (Math.abs(curve.span) * Math.max(0.1, curve.R + off * (Math.sign(curve.span) || 1))) / L : 1;
      switch (st.pattern) {
        case 'dash': d = solidD(curve, off); extra = `;stroke-dasharray:${dashFit(L, st.dash || '5 4', strand, over.map((t) => t * L))}`; break;
        case 'dot': {
          const aMid = (o.arrow || (st.arrow ? 'fwd' : 'none')) !== 'none' && o.arrowAt !== 'end' && o.arrowAt !== 'start';
          if (aMid) {
            const tc = o.arrowPos != null ? +o.arrowPos : tMid, dt = 8 / L;
            for (const [t0, t1] of [[0, tc - dt], [tc + dt, 1]]) {
              if (t1 - t0 <= 0.02) continue;
              const part = G.sub(curve, Math.max(0, t0), Math.min(1, t1));
              lines.push(`<path d="${solidD(part, off)}" style="stroke:${col};stroke-width:${f(st.width)};stroke-dasharray:${dotFit(G.length(part))}${fade}"/>`);
            }
            continue;
          }
          d = solidD(curve, off); extra = `;stroke-dasharray:${dotFit(L)}`; break;
        }
        case 'wave': d = waveD(curve, off, st.amp, st.wl); break;
        case 'zigzag': d = zigzagD(curve, off, st.amp, st.wl); break;
        case 'coil': d = coilD(curve, st.amp, st.wl, off); break;
        default: d = solidD(curve, off);
      }
      // the waves as drawn, for the momentum arrows to keep off them
      if (patterned) me.waves.push([...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]));
      const join = st.pattern === 'zigzag' && st.heavy ? ';stroke-linejoin:miter;stroke-miterlimit:3' : '';
      lines.push(`<path d="${d}" style="stroke:${col};stroke-width:${f(st.width)}${extra}${join}${fade}"/>`);
    }
    for (const p of G.sample(curve, 24)) bb.add(p.x, p.y, hw + 0.5);

    // arrow
    // explicit arrows come from the DSL (-> <- --); templates set flip to reverse a fermion's default arrow
    const arrow = o.arrow || (st.arrow ? (o.flip ? 'back' : 'fwd') : 'none');
    let arrowMid = null, endHead = null;
    if (arrow === 'fwd' || arrow === 'back') {
      const sgn = arrow === 'back' ? -1 : 1;
      if (o.arrowAt === 'end' || o.arrowAt === 'start') {
        const t = (o.arrowAt === 'end') === (sgn === 1) ? 1 : 0;
        endHead = t; me.endHead = t;
        const p = G.at(curve, t), d = G.tan(curve, t), tx = d[0] * sgn, ty = d[1] * sgn;
        // inside the line: ending on its last point, or starting from its first
        const c = o.arrowAt === 'end' ? -5 : 4;
        marks.push(arrowHead(p[0] + tx * c, p[1] + ty * c, tx, ty, col));
      } else {
        const t = o.arrowPos != null ? +o.arrowPos : tMid;
        const p = G.at(curve, t), d = G.tan(curve, t), tx = d[0] * sgn, ty = d[1] * sgn;
        // a double line needs a head that clears both strands, but a short leg should not be all arrow
        const head = st.double ? Math.min(DOUBLE_HEAD, Math.max(1.15, L / 24)) : 1;
        arrowMid = { t, half: ARROW_CLEAR };
        me.arrow = { idx: marks.length, t, sgn, col, head };
        marks.push(arrowHead(p[0] - tx * 0.5, p[1] - ty * 0.5, tx, ty, col, head));
      }
    }
    if (st.marker === 'cross') {
      const p = G.at(curve, tMid), r = 4.2;
      marks.push(`<path d="M${f(p[0] - r)} ${f(p[1] - r)}L${f(p[0] + r)} ${f(p[1] + r)}M${f(p[0] - r)} ${f(p[1] + r)}L${f(p[0] + r)} ${f(p[1] - r)}" style="stroke:${cssColor('ink')};stroke-width:1.8;fill:none" stroke-linecap="round"/>`);
    }

    // label: the page side of above/below; else outside of an arc or a loop (side=in puts it inside);
    // else the left of the written direction (side=right for the other side). A template's line has a side of its own
    // instead (ownSide), which side=, above and below still override.
    const convex = Math.sign(bend) || 1;
    const own = isLoop ? convex : ownSide(o, e.mirrored, bend, A.p, B.p);
    let side = o.side === 'right' ? -1 : o.side === 'left' ? 1 : o.side === 'out' ? convex : o.side === 'in' ? -convex : s || own;
    const tl = o.pos != null ? +o.pos : tMid;
    const pm = G.at(curve, tl), dm = G.tan(curve, tl);
    let nx = dm[1] * side, ny = -dm[0] * side;
    if (isLoop && o.side !== 'left' && o.side !== 'right') {
      const L2 = Math.hypot(pm[0] - curve.cx, pm[1] - curve.cy) || 1, k = o.side === 'in' ? -1 : 1;
      nx = (k * (pm[0] - curve.cx)) / L2; ny = (k * (pm[1] - curve.cy)) / L2;
    }
    const near = arrowMid && Math.abs(tl - arrowMid.t) * L < 12 ? arrowMid.half : 0;
    // the side a line written by hand would end its label on (it starts outside an arc, or on the left of a straight
    // line), for By hand (ctx.sides); and how far from the line the label reaches, which a momentum arrow moved to its
    // side keeps clear of
    let hand = convex, labelReach = 0;
    if (o.label) {
      const runs = parseLabel(o.label, lopt), gap = o.dist != null ? +o.dist : Math.max(clearance(st), near) + 4;
      // a label whose side is not given (no side=, above or below) that would land on a label placed before it, or on
      // a vertex, goes to the other side of its line when that side is clear; otherwise it stays. Labels go in the
      // order of their lines, so a result does not change unless the block does, and side= still decides.
      if (!o.side && !s && !isLoop) {
        const hit = (bx) => placed.some((q) => overlaps(q, bx)) || onVertex(bx);
        const moves = (sx, sy) => hit(labelBox(runs, pm[0], pm[1], sx, sy, gap)) && !hit(labelBox(runs, pm[0], pm[1], -sx, -sy, gap));
        if (moves(dm[1] * convex, -dm[0] * convex)) hand = -convex;
        if (moves(nx, ny)) { side = -side; nx = -nx; ny = -ny; }
      }
      placeLabel(labels, bb, runs, pm[0], pm[1], nx, ny, gap, cssTextColor(st.color), LABEL, { boxes: placed });
      const m = measureRuns(runs, LABEL);
      labelReach = gap + 2 * (Math.abs(nx) * (m.w / 2) + Math.abs(ny) * ((m.bottom - m.top) / 2));
    }
    // a side that no word gave, for By hand to write where a line written by hand would end on another (ctx.sides)
    if (ctx.sides && !o.side && !s && !isLoop) ctx.sides.set(e0, { own, side, bend, hand, noWord: gives });
    let nameOn = null; // puts the line's name on the side k, where the momentum arrow left it (grid)
    if (ctx.grid && e.name) {
      // opposite the label, or, where the momentum arrow takes that side, a fifth of the way along on the label's side
      if (o.mom && !isLoop) {
        const q = G.at(curve, 0.2), d = G.tan(curve, 0.2), off = clearance(st) + 9, at = { name: e.name };
        nameOn = (k) => { at.x = q[0] + d[1] * k * off; at.y = q[1] - d[0] * k * off + 3; };
        nameOn(side); gridLines.push(at);
      } else {
        const k = o.label ? -1 : 1, off = clearance(st) + 9;
        gridLines.push({ name: e.name, x: pm[0] + nx * k * off, y: pm[1] + ny * k * off + 3 });
      }
    }

    // crystal-momentum arrow beside the line: drawn once every line is, as a later line passing over this one can
    // still move its arrowhead, which the momentum arrow keeps clear of
    if (o.mom) momentum.push(() => {
      const PX = Math.max(L, 1);
      // the arrow runs about 30 px, and 16 px at least where the line is long enough, so that its head (7 px) is not all of it;
      // on a loop a sixth of the way round at most, so that it does not reach down to the loop's vertex and the lines there
      const half = Math.min(isLoop ? 0.085 : 0.45, Math.max(Math.min(0.24, 15 / PX), 8 / PX));
      // beside the label, or where mompos= puts it along the line; opposite the label, and on a straight line with no
      // label, where a page word puts it
      let tm = o.mompos != null ? +o.mompos : tl;
      let ms = o.momside === 'left' ? 1 : o.momside === 'right' ? -1 : s && !bend && !o.label ? s : -side;
      if (isLoop) {
        // a loop's goes outside, a sixth of the way round from a label outside, and stays on the far half of the loop,
        // away from its vertex and the lines there
        const labelOut = !!o.label && nx * (pm[0] - curve.cx) + ny * (pm[1] - curve.cy) > 0;
        if (o.mompos == null) tm = Math.min(0.68, Math.max(0.32, labelOut ? (tl <= 0.5 ? tl + 0.18 : tl - 0.18) : tl));
        if (!o.momside) {
          const p0 = G.at(curve, tm), d0 = G.tan(curve, tm);
          ms = d0[1] * (p0[0] - curve.cx) - d0[0] * (p0[1] - curve.cy) > 0 ? 1 : -1;
        }
      }
      // clear of the line's ends, where its vertices and the lines and labels there are (a loop's ends are its
      // vertex, which the far half keeps clear of), and 16 px long at least: moved in from an end rather than cut short
      const lo = isLoop ? 0 : Math.min(9, 0.12 * L) / PX, hi = 1 - lo, need = Math.min(hi - lo, 16 / PX);
      const heads = [me.arrow && me.arrow.t, endHead].filter((h) => h != null);
      const arc = !isLoop && curve.type === 'circ';
      const runsM = parseLabel(o.mom, lopt);
      // the arrow about t on side k: where it runs (t0 to t1), the middle of it (tc, at), and how far from the line, clear
      // of the line's own arrowheads wherever it comes within 12 px of one, or (far) beyond the line's own label
      const place = (t, k, far = false) => {
        let t0 = Math.max(lo, t - half), t1 = Math.min(hi, t + half);
        if (t1 - t0 < need) { if (t - half < lo) t1 = t0 + need; else t0 = t1 - need; }
        const tc = (t0 + t1) / 2, at = G.at(curve, tc), dt = G.tan(curve, tc);
        const nearM = heads.some((h) => r100((t0 - h) * PX) < 12 && r100((h - t1) * PX) < 12) ? ARROW_CLEAR : 0;
        const d = Math.max(Math.max(hw, nearM) + 6, far ? labelReach + 4 : 0);
        return { t0, t1, tc, at, dt, k, d };
      };
      // a short straight arrow inside an arc, along the line at t or, at its middle, across its chord, where a small arc
      // leaves no room for one that follows it (null where no 14 px fit)
      const p0 = G.at(curve, 0), p1 = G.at(curve, 1), chord = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const straight = (k, t, across = false) => {
        const at = G.at(curve, t), dt = G.tan(curve, t), R = curve.R, mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
        const sag = Math.abs((mid[0] - at[0]) * dt[1] - (mid[1] - at[1]) * dt[0]), d = across ? sag : hw + 6;
        const h = Math.min(15, (across ? chord / 2 - 8 : Math.sqrt(Math.max(0, R * R - (R - d) * (R - d))) - hw - 3)), c = [at[0] + dt[1] * k * d, at[1] - dt[0] * k * d];
        return r100(h) < 7 || r100(d - hw - 6) < 0 ? null : { tc: t, at, dt, k, d, ends: [[c[0] - dt[0] * h, c[1] - dt[1] * h], [c[0] + dt[0] * h, c[1] + dt[1] * h]] };
      };
      const run = (a) => (a.ends ? [0, 0.25, 0.5, 0.75, 1].map((x) => [a.ends[0][0] + x * (a.ends[1][0] - a.ends[0][0]), a.ends[0][1] + x * (a.ends[1][1] - a.ends[0][1])])
        : G.sample(G.sub(curve, a.t0, a.t1), 12).map((p) => G.offset(p, a.d * a.k)));
      // inside an arc that comes within 4 px of its centre, or goes past it, it would turn inside out, and one shorter than
      // 11 px there would be little more than its head
      const inArc = (a) => arc && !a.ends && a.k === -convex;
      const fits = (a) => !!a && !(inArc(a) && (r100(curve.R - a.d) < 4 || r100(((a.t1 - a.t0) * PX * (curve.R - a.d)) / curve.R) < 11));
      const boxOf = (a) => labelBox(runsM, a.at[0], a.at[1], a.dt[1] * a.k, -a.dt[0] * a.k, a.d + 6.5, 12.5);
      // whether a box (a label's) meets another by more than a margin, wider on one line of text, so that they do not read
      // as one label; the boxes' widths are estimates, and a px or two short of wide letters
      const grown = (b, q, mx, my) => r100(b[2] + mx - q[0]) > 0 && r100(q[2] + mx - b[0]) > 0 && r100(b[3] + my - q[1]) > 0 && r100(q[3] + my - b[1]) > 0;
      const reads = (b, q, gap = 4) => grown(b, q, r100(Math.min(b[3], q[3]) - Math.max(b[1], q[1]) - 0.5 * Math.min(b[3] - b[1], q[3] - q[1])) > 0 ? gap : 1.5, 0.5);
      // whether its label, or the arrow itself (its shaft 1.2 px wide, its head 3.6 px to a side), lands on a label or a
      // vertex: the arrow may end close to the vertices of its own line
      const mine = (n) => n === A.node || n === B.node;
      const hits = (a, gap) => {
        const bx = boxOf(a), ps = run(a), tip = o.momdir === 'back' ? ps[0] : ps[ps.length - 1];
        return placed.some((q) => reads(bx, q, gap)) || onVertex([bx[0] - 1.5, bx[1] - 1, bx[2] + 1.5, bx[3] + 1]) || ps.some((p) => {
          const r = r100(Math.hypot(p[0] - tip[0], p[1] - tip[1])) < 7.5 ? 4 : 1.6, b = [p[0] - r, p[1] - r, p[0] + r, p[1] + r], b3 = [p[0] - 3, p[1] - 3, p[0] + 3, p[1] + 3];
          return placed.some((q) => grown(b, q, 0, 0)) || onVertex(b3, mine) || onVertex([p[0] - 1.5, p[1] - 1.5, p[0] + 1.5, p[1] + 1.5], (n) => !mine(n));
        });
      };
      // whether its label or the arrow crosses another line, or lies on another line's arrowhead, or another line runs
      // between the arrow and its line or its label; the arrow may come by a line that starts at a vertex of its own line
      // within 14 px of it, as its end does anyway, but not touch it
      const others = drawn.filter((q) => q.e !== e0).map((q) => ({ ...q, shared: [A.p, B.p].filter((v) => q.ends.some((w) => Math.hypot(v[0] - w[0], v[1] - w[1]) < 1)) }));
      const byShared = (q, p) => q.shared.some((v) => r100(Math.hypot(p[0] - v[0], p[1] - v[1])) < 14);
      const onLine = (b, m, by = false) => others.some((q) => q.pts.some((p1, i) => {
        // (margins a hair under round values, so that a line drawn exactly that far off counts as clear, noise or not)
        const p0 = q.pts[i - 1], r = q.hw + m - 0.005;
        if (!i || (by && byShared(q, p0) && byShared(q, p1))) return false;
        return segmentMeetsBox(p0, p1, [b[0] - r, b[1] - r, b[2] + r, b[3] + r]);
      }));
      // the lines that start at a vertex of its own line, as they are drawn (a wave by its teeth), within 14 px of it
      const touches = (p) => others.some((q) => q.shared.length > 0 && (q.waves.length ? q.waves : [q.pts]).some((w) => w.some((p1, i) => {
        if (!i || !byShared(q, p1)) return false;
        const r = (q.waves.length ? q.width / 2 : q.hw) + 0.595;
        return segmentMeetsBox(w[i - 1], p1, [p[0] - r, p[1] - r, p[0] + r, p[1] + r]);
      })));
      const onHead = (b) => others.some((q) => [q.arrow && q.arrow.t, q.endHead].filter((t) => t != null).some((t) => {
        const p = G.at(q.curve, t), r = 4.5 * ((q.arrow && q.arrow.head) || 1);
        return grown(b, [p[0] - r, p[1] - r, p[0] + r, p[1] + r], 0, 0);
      }));
      const splits = (a) => {
        const bx = boxOf(a), to = [(bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2];
        // (not one that runs along its own line, as two arcs turned the same way may)
        return others.some((q) => q.pts.some((p1, i) => i && (() => { const x = segmentsMeet(a.at, to, q.pts[i - 1], p1); return x && r100(Math.hypot(x[0] - a.at[0], x[1] - a.at[1])) > r100(q.hw + hw) && !byShared(q, x); })()));
      };
      // how much of another line, in px, runs through its label (an arrowhead there counts as 10), and through the arrow
      const cost = (a) => {
        const bx = boxOf(a), ps = run(a);
        let c = onHead(bx) ? 10 : 0;
        for (const q of others) for (let i = 1; i < q.pts.length; i++) {
          const p0 = q.pts[i - 1], p1 = q.pts[i], r = q.hw, len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
          // (through the letters, counted fully; along their edge, a tenth)
          const cut = cutByBox(p0, p1, bx), edge = cutByBox(p0, p1, [bx[0] - r, bx[1] - r, bx[2] + r, bx[3] + r]);
          if (cut) c += (cut[1] - cut[0]) * len;
          if (edge) c += 0.1 * (edge[1] - edge[0]) * len;
          if (!(byShared(q, p0) && byShared(q, p1)) && ps.some(([x, y]) => segmentMeetsBox(p0, p1, [x - r - 1, y - r - 1, x + r + 1, y + r + 1]))) c += 2;
        }
        return c;
      };
      const least = (cs) => { let b = null, m = Infinity; for (const c of cs) { const v = cost(c); if (b == null || r100(v - m) < -0.5) { m = v; b = c; } } return b; };
      const crosses = (a) => onLine(boxOf(a), 0) || onHead(boxOf(a)) || run(a).some((p) => onLine([p[0] - 1, p[1] - 1, p[0] + 1, p[1] + 1], 0.5, true) || touches(p)) || splits(a);
      // where it would hit, it goes to the other side of the line (out of an arc, beyond the label there), along the line
      // on its own side, beyond its own label, along the other side, and straight at the middle of a small arc, to the
      // first place where it hits nothing: where it crosses no other line either, or else where it hits
      // no label and no vertex; momside= keeps its side and mompos= its place along the line
      const cands = [place(tm, ms)];
      if (!isLoop) {
        const along = [];
        if (o.mompos == null) {
          for (let i = 1, st = 8 / PX; i * st < hi - lo; i++) for (const sg of [1, -1]) { const t = tm + sg * i * st; if (t > lo && t < hi) along.push(t); }
          along.push(lo, hi);
        }
        const mine = !!o.label && ms === side, theirs = !!o.label && ms !== side, free = !o.momside;
        const far = (k) => [place(tm, k, true), ...along.map((t) => place(t, k, true))];
        if (mine && arc) cands.push(place(tm, ms, true));
        if (free) cands.push(place(tm, -ms));
        if (free && theirs && arc && ms === -convex) cands.push(place(tm, -ms, true));
        cands.push(...along.map((t) => place(t, ms)));
        if (mine) cands.push(...far(ms));
        if (free) cands.push(...along.map((t) => place(t, -ms)), ...(theirs ? far(-ms) : []));
        if (arc && ms === -convex) cands.push(straight(ms, tm), ...along.map((t) => straight(ms, t)), ...(o.mompos == null ? [straight(ms, 0.5, true)] : []));
      }
      const ok = cands.filter(fits);
      // (letters of two labels on one line of text need not stand 4 px apart where that is the only clear place; and where
      // none is clear of every line, the one the lines run through least, with none between the arrow and its line)
      const loose = ok.filter((c) => !hits(c, 1));
      const a = ok.find((c) => !hits(c, 4) && !crosses(c)) || loose.find((c) => !crosses(c)) || least(loose.filter((c) => !splits(c))) || least(loose) || ok[0] || place(tm, -ms);
      // later arrows keep clear of this one
      placed.push(boxOf(a), ...run(a).map(([x, y]) => [x - 1.6, y - 1.6, x + 1.6, y + 1.6]));
      const { at, dt } = a, off = a.d * a.k;
      if (nameOn && !o.label && a.k === side) nameOn(-side);
      let pts = run(a);
      if (o.momdir === 'back') pts = pts.reverse();
      const a0 = pts[pts.length - 2], b = pts[pts.length - 1], dl = Math.hypot(b[0] - a0[0], b[1] - a0[1]) || 1;
      const tx = (b[0] - a0[0]) / dl, ty = (b[1] - a0[1]) / dl;
      pts[pts.length - 1] = [b[0] - tx * 3, b[1] - ty * 3];
      marks.push(`<path d="${poly(pts, f)}" style="stroke:${cssColor('muted')};stroke-width:1.2;fill:none" stroke-linecap="round"/>`);
      marks.push(arrowHead(b[0] - tx * 4, b[1] - ty * 4, tx, ty, cssColor('muted'), 0.8));
      pts.forEach((p) => bb.add(p[0], p[1], 2));
      // the label beyond the arrow, clear of its head, which reaches 3.6 px either side of it
      placeLabel(labels, bb, runsM, at[0], at[1], dt[1] * a.k, -dt[0] * a.k, Math.abs(off) + 6.5, cssColor('ink'), 12.5, { edge: true });
    });
    desc.push(`${st.base}${o.label ? ' ' + labelText(o.label) : ''}${isLoop ? ' loop' : bend ? ' arc' : ''}`);
  }

  // the labels of the vertices and the free texts are drawn after the momentum arrows, which keep clear of them too
  for (const n of N.values()) {
    const at = n.o.label ? vertexLabelAt(n) : null;
    if (at && !at.inside) placed.push(labelBox(parseLabel(n.o.label, lopt), n.px, n.py, at.dx, at.dy, at.gap, at.size));
  }
  for (const t of term.texts) {
    const size = +(t.opts || {}).size || LABEL, m = measureRuns(parseLabel(t.text, lopt), size), x = t.x * u, y = -t.y * u, an = (t.opts || {}).anchor || 'middle';
    const x0 = an === 'start' ? x : an === 'end' ? x - m.w : x - m.w / 2, base = y - (m.top + m.bottom) / 2;
    placed.push([x0, base + m.top, x0 + m.w, base + m.bottom]);
  }
  for (const draw of momentum) draw();
  // a term whose every line is left out with none, and that has no vertex or text to show, draws nothing
  if (term.edges.length && term.edges.every((e) => e.hidden) && ![...term.nodes.values()].some((n) => !n.anon && n.shape !== 'none' && n.shape !== 'point') && !term.texts.length) {
    const last = term.edges.reduce((m, e) => Math.max(m, e.changed ?? e.line ?? 0), 0);
    err('every line of this term is left out with none, and nothing else is drawn: keep one line, or leave the term out', last || undefined);
  }

  // vertices on top of the lines (blobs have an opaque base that hides line ends)
  let hatchId = null;
  const surface = cssColor('surface');
  for (const n of N.values()) {
    const { sh, shape, o } = n, x = n.px, y = n.py;
    const c = cssColor(o.color || sh.color);
    const fade = o.faint ? ' opacity="0.35"' : '';
    const r = shape.r;
    switch (sh.kind) {
      case 'dot': nodes.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" style="fill:${c}"${fade}/>`); break;
      case 'square': nodes.push(`<rect x="${f(x - r)}" y="${f(y - r)}" width="${f(2 * r)}" height="${f(2 * r)}" style="fill:${c}"${fade}/>`); break;
      case 'disk':
        nodes.push(`<g${fade}><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" style="fill:${surface}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" style="fill:${c};fill-opacity:.55;stroke:${c};stroke-width:1.3"/></g>`);
        break;
      case 'hatched':
        if (!hatchId) {
          hatchId = `${uid}-hatch`;
          defs.push(`<pattern id="${hatchId}" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0.85" y1="0" x2="0.85" y2="3.4" style="stroke:${cssColor('muted')};stroke-width:1.2"/></pattern>`);
        }
        nodes.push(`<g${fade}><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" style="fill:${surface}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="url(#${hatchId})" style="stroke:${c};stroke-width:1.4"/></g>`);
        break;
      case 'open': nodes.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" style="fill:${surface};stroke:${c};stroke-width:1.6"${fade}/>`); break;
      case 'cross': case 'otimes': {
        const k = sh.kind === 'otimes' ? r * 0.62 : r;
        const ring = sh.kind === 'otimes' ? `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" style="fill:${surface};stroke:${c};stroke-width:1.5"/>` : '';
        nodes.push(`<g${fade}>${ring}<path d="M${f(x - k)} ${f(y - k)}L${f(x + k)} ${f(y + k)}M${f(x - k)} ${f(y + k)}L${f(x + k)} ${f(y - k)}" style="stroke:${c};stroke-width:1.7;fill:none" stroke-linecap="round"/></g>`);
        break;
      }
      case 'blob':
        nodes.push(`<g${fade}><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" style="fill:${surface}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" style="fill:${c};fill-opacity:.13;stroke:${c};stroke-width:1.6"/></g>`);
        break;
      case 'lens': {
        const { R, c: half } = G.lensCircles(shape), sw = shape.horiz ? 1 : 0;
        const [p0, p1] = shape.horiz ? [[x - half, y], [x + half, y]] : [[x, y - half], [x, y + half]];
        const d = `M${f(p0[0])} ${f(p0[1])}A${f(R)} ${f(R)} 0 0 ${sw} ${f(p1[0])} ${f(p1[1])}A${f(R)} ${f(R)} 0 0 ${sw} ${f(p0[0])} ${f(p0[1])}Z`;
        nodes.push(`<g${fade}><path d="${d}" style="fill:${surface}"/><path d="${d}" style="fill:${c};fill-opacity:.13;stroke:${c};stroke-width:1.6;stroke-linejoin:round"/></g>`);
        break;
      }
      case 'box': {
        const { w, h } = shape;
        const rect = (style) => `<rect x="${f(x - w / 2)}" y="${f(y - h / 2)}" width="${f(w)}" height="${f(h)}" rx="3" style="${style}"/>`;
        nodes.push(`<g${fade}>${rect(`fill:${surface}`)}${rect(`fill:${c};fill-opacity:.13;stroke:${c};stroke-width:1.6`)}</g>`);
        break;
      }
      case 'tri': {
        const pp = triangle(n).map((p) => `${f(p[0])},${f(p[1])}`).join(' ');
        nodes.push(`<g${fade}><polygon points="${pp}" style="fill:${surface}"/><polygon points="${pp}" style="fill:${c};fill-opacity:.13;stroke:${c};stroke-width:1.6;stroke-linejoin:round"/></g>`);
        break;
      }
      default: break;
    }
    if (sh.kind === 'box' || sh.kind === 'lens') bb.box(x - shape.w / 2, y - shape.h / 2, x + shape.w / 2, y + shape.h / 2);
    else if (sh.kind !== 'none') bb.add(x, y, r + 1);
    // an invisible point (a template's leg end or joint) counts only through the lines drawn to it
    else if (!n.anon) bb.add(x, y, 0);

    if (o.label) {
      const runs = parseLabel(o.label, lopt), at = vertexLabelAt(n), inside = at.inside;
      const sc = o.color || sh.color;
      const tc = sc === 'muted' || sc === 'ink' ? cssColor('ink') : cssTextColor(sc);
      if (inside) {
        const m = measureRuns(runs, LABEL);
        labels.push(labelSVG(runs, x, y - (m.top + m.bottom) / 2, { size: LABEL, color: tc }));
      } else {
        placeLabel(labels, bb, runs, x, y, at.dx, at.dy, at.gap, sh.kind === 'none' || sh.kind === 'dot' ? cssColor('ink') : tc, at.size);
      }
    }
  }

  // free text
  for (const t of term.texts) {
    const o = t.opts || {}, size = +o.size || LABEL, runs = parseLabel(t.text, lopt);
    if (o.upright) runs.forEach((r) => { r.it = false; });
    const m = measureRuns(runs, size), x = t.x * u, y = -t.y * u, anchor = o.anchor || 'middle';
    const base = y - (m.top + m.bottom) / 2;
    labels.push(labelSVG(runs, x, base, { size, anchor, color: o.color ? cssTextColor(o.color) : cssColor('ink') }));
    const x0 = anchor === 'start' ? x : anchor === 'end' ? x - m.w : x - m.w / 2;
    bb.box(x0, base + m.top, x0 + m.w, base + m.bottom);
  }

  // drafting grid (the `grid` statement): whole units under everything, with each vertex's name
  let gridSVG = '', gridNames = '';
  if (ctx.grid && !bb.empty) {
    // (to four decimals, as By hand writes the points, so that a drawing that ends on a whole unit ends there in the copy)
    const r4 = (v) => Math.round(v * 1e4) / 1e4;
    const gx0 = Math.floor(r4(bb.x0 / u)), gx1 = Math.ceil(r4(bb.x1 / u));
    const gyTop = Math.ceil(r4(-bb.y0 / u)), gyBot = Math.floor(r4(-bb.y1 / u));
    const X = (i) => i * u, Y = (j) => -j * u, muted = cssColor('muted'), teal = cssColor('c4-text');
    const num = (v) => String(v).replace('-', '−');
    const g = [];
    // hairlines in the muted ink, so they never read as part of a line; y = 0 a little stronger
    for (let i = gx0; i <= gx1; i++) g.push(`<path d="M${f(X(i))} ${f(Y(gyTop))}V${f(Y(gyBot))}" style="stroke:${muted};stroke-width:0.6;opacity:0.3"/>`);
    for (let j = gyBot; j <= gyTop; j++) g.push(`<path d="M${f(X(gx0))} ${f(Y(j))}H${f(X(gx1))}" style="stroke:${muted};stroke-width:${j === 0 ? 1 : 0.6};opacity:${j === 0 ? 0.55 : 0.3}"/>`);
    const tick = (x, y, t, anchor, col = muted) => `<text x="${f(x)}" y="${f(y)}" text-anchor="${anchor}" font-size="9.5" style="fill:${col};font-family:ui-monospace,SFMono-Regular,Menlo,monospace">${t}</text>`;
    for (let i = gx0; i <= gx1; i++) g.push(tick(X(i), Y(gyBot) + 12, num(i), 'middle'));
    for (let j = gyBot; j <= gyTop; j++) g.push(tick(X(gx0) - 5, Y(j) + 3.5, j === 0 ? 'y=0' : num(j), 'end'));
    // the vertices' names go over everything, so that a lens or a blob drawn on top does not hide them
    const names = [];
    // in and out (in1, out1, …) where a template keeps them as other names for a vertex: hartree's a is (in, out)
    const outer = new Map();
    for (const [k, v] of term.aliases ?? []) if (/^(in|out)\d*$/.test(k) && N.has(v) && !N.has(k)) outer.set(v, [...(outer.get(v) || []), k]);
    for (const n of N.values()) {
      if (n.anon) continue;
      const ox = n.shape.kind === 'rect' || n.shape.kind === 'lens' ? n.shape.w / 2 : (n.shape.r || 0) * 0.7, oy = n.shape.kind === 'rect' || n.shape.kind === 'lens' ? n.shape.h / 2 : (n.shape.r || 0) * 0.7;
      names.push(tick(n.px + ox + 3, n.py - oy - 3, escapeXML(n.name + (outer.has(n.name) ? ` (${outer.get(n.name).join(', ')})` : '')), 'start', teal));
    }
    // the lines' names in violet, at their middle: beside the line, opposite its label
    const violet = cssColor('c5-text');
    for (const l of gridLines) names.push(tick(l.x, l.y, escapeXML(l.name), 'middle', violet));
    gridSVG = `<g class="feyn-grid">${g.join('')}</g>`;
    gridNames = `<g class="feyn-grid">${names.join('')}</g>`;
    bb.box(X(gx0) - 28, Y(gyTop) - 2, X(gx1) + 2, Y(gyBot) + 15);
  }

  if (bb.empty) bb.box(0, -10, 20, 10);
  // whole pixels, snapped to 1/100 px first, so that floating-point noise in a coordinate (or a coordinate written
  // to four decimals) cannot add a pixel of margin
  const snap = (v) => Math.round(v * 100) / 100;
  const x0 = Math.floor(snap(bb.x0 - PAD)), y0 = Math.floor(snap(bb.y0 - PAD));
  const W = Math.ceil(snap(bb.x1 + PAD)) - x0, H = Math.ceil(snap(bb.y1 + PAD)) - y0;
  const inner = (defs.length ? `<defs>${defs.join('')}</defs>` : '') + gridSVG +
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${lines.join('')}</g>` + marks.join('') + nodes.join('') + labels.join('') + gridNames;
  // the accessible description: the title (TeX read as text), else the lines, else the vertices
  const vertices = [...term.nodes.values()].filter((n) => !n.anon).map((n) => `${n.shape || 'dot'}${n.opts?.label ? ' ' + labelText(n.opts.label) : ''}`);
  const description = term.title ? plainTitle(term.title) : desc.length ? desc.join(', ') : vertices.length ? vertices.join(', ') : 'empty diagram';
  return { inner, x0, y0, W, H, axis: -y0, desc: description, caption: term.caption };
}

// The SVG stays inline on the baseline even where a CSS reset (Tailwind's preflight in fumadocs) makes every svg
// display:block; vertical-align:middle: an equation term's baseline is the bottom of its diagram, which puts the
// diagram's axis on the math axis, and a block svg would let a captioned term's padding lift the diagram instead.
export function svgWrap(r, desc, cls = 'feyn-svg') {
  return `<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" viewBox="${r.x0} ${r.y0} ${r.W} ${r.H}" width="${r.W}" height="${r.H}" role="img" aria-label="${escapeXML(desc)}" style="display:inline;vertical-align:baseline;font-family:var(--feyn-font-text,${FONT_INLINE});max-width:100%;height:auto;overflow:visible">${r.inner}</svg>`;
}

// Equations are laid out as text: each term is an inline box whose diagram axis (y = 0) sits on the
// math axis of the line (0.27 em above the baseline, where = and + are centred). Rows that wrap
// align on their own, and an operator stays with the term after it.
const OP_PX = 22, MATH_AXIS = 0.27 * OP_PX, CAP_H = 21, CAP_STEP = 36, ROW_GAP = 18;
const OP_STYLE = 'color:var(--feyn-muted,#5a6477);margin:0 12px';
const CAP_STYLE = 'position:absolute;left:50%;bottom:0;transform:translateX(-50%);white-space:nowrap;font-size:12.5px;line-height:1.35;color:var(--feyn-muted,#5a6477)';

/** Responsive HTML for an equation; breaks[i] starts a new row before term i. */
export function equationHTML(results, ops, breaks = []) {
  // captions of terms of similar depth share a line: depths that follow one another in steps of at most CAP_STEP
  // px form a group, and each captioned term is padded down to the deepest of its group, so that a deep term
  // does not strand the others' captions but a row of gently deepening terms still shares one baseline
  const depths = results.filter((r) => !r.ellipsis && r.caption).map((r) => r.H - r.axis).sort((a, b) => a - b);
  const groupDepth = (d0) => { let m = d0; for (const d of depths) if (d > m && d - m <= CAP_STEP) m = d; return m; };
  const pairs = results.map((r, i) => {
    const op = ops[i] ? `<span class="feyn-op" style="${OP_STYLE}">${escapeXML(ops[i])}</span>` : '';
    let body;
    if (r.ellipsis) body = '<span class="feyn-op" style="color:var(--feyn-muted,#5a6477)">⋯</span>';
    else {
      const below = r.H - r.axis;
      // a captioned term is padded down to the deepest captioned term at most CAP_STEP (36 px) deeper than itself, so
      // captions of terms of similar depth share a line, and an unusually deep term does not strand the others'
      const near = groupDepth(below);
      const pad = r.caption ? near - below + CAP_H : 0;
      const cap = r.caption ? `<span class="feyn-cap" style="${CAP_STYLE}">${labelHTML(r.caption, { text: true })}</span>` : '';
      body = `<span class="feyn-term" style="display:inline-block;position:relative;font-size:0;line-height:0;vertical-align:${f(MATH_AXIS - below)}px${pad ? `;padding-bottom:${f(pad)}px` : ''}">${svgWrap(r, r.desc)}${cap}</span>`;
    }
    // pairs touch (atomic inlines still wrap between them); a diagram set beside another with | gets a 28 px space,
    // which a line break swallows, so that a wrapped row stays centred
    const br = i > 0 && breaks[i];
    const gap = !ops[i] && i > 0 && !br ? '<span style="font-size:0;word-spacing:28px"> </span>' : '';
    return `${br ? '<br>' : ''}${gap}<span class="feyn-pair" style="display:inline-block;white-space:nowrap;margin:8px 0">${op}${body}</span>`;
  });
  // a row too wide for the column wraps into lines of even length (2 + 2 rather than 3 + 1)
  return `<div class="feyn-eq" style="text-align:center;text-wrap:balance;font-family:var(--feyn-font-text,${FONT_INLINE});font-size:${OP_PX}px;line-height:1.1;max-width:100%;overflow-x:auto;overflow-y:hidden">${pairs.join('')}</div>`;
}

/** One SVG for a whole equation (for export): the operators of each row sit on its axis; rows are centred. */
export function equationSVG(results, ops, breaks = []) {
  const rows = [];
  let row = null;
  const opText = (t) => {
    const w = 22 * 0.62 * [...t].length + 8;
    row.parts.push((dx, dy) => `<text x="${f(dx + w / 2)}" y="${f(dy + MATH_AXIS)}" text-anchor="middle" font-size="22" style="fill:var(--feyn-muted,#5a6477)">${escapeXML(t)}</text>`);
    row.xs.push(row.x); row.x += w + 4; row.y0 = Math.min(row.y0, -16); row.y1 = Math.max(row.y1, 10);
  };
  results.forEach((r, i) => {
    if (!row || (i > 0 && breaks[i])) { row = { parts: [], xs: [], x: 0, y0: Infinity, y1: -Infinity }; rows.push(row); }
    if (ops[i]) opText(ops[i]);
    if (r.ellipsis) { opText('⋯'); return; }
    row.parts.push((dx, dy) => `<g transform="translate(${f(dx - r.x0)} ${f(dy)})">${r.inner}</g>`);
    row.xs.push(row.x); row.x += r.W + 4; row.y0 = Math.min(row.y0, r.y0); row.y1 = Math.max(row.y1, r.y0 + r.H);
  });
  const W = Math.ceil(Math.max(...rows.map((q) => q.x)));
  const parts = [];
  let y = 0;
  rows.forEach((q, k) => {
    if (k > 0) y += rows[k - 1].y1 + ROW_GAP - q.y0;
    const shift = rows.length > 1 ? (W - q.x) / 2 : 0;
    q.parts.forEach((p, j) => parts.push(p(shift + q.xs[j], y)));
  });
  const top = rows[0].y0, bottom = y + rows[rows.length - 1].y1;
  return { inner: parts.join(''), x0: 0, y0: Math.floor(top), W, H: Math.ceil(bottom - top) };
}
