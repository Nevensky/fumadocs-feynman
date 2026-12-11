// node test/run.mjs  — renders every example, checks conventions and error reporting, writes test/out/*.svg
import { mkdirSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { render, renderSVG, parse, themeCSS, Term, renderModel } from '../src/index.js';
import { parseLabel } from '../src/text.js';
import * as G from '../src/geometry.js';
import { EXAMPLES } from '../examples/examples.js';

let failures = 0, checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) { failures++; console.error('FAIL', msg); } };
const out = new URL('./out/', import.meta.url);
mkdirSync(out, { recursive: true });

// ---- geometry conventions ----
{
  const c = G.arc([0, 0], [100, 0], 0.4); // left-to-right on screen, positive bend
  const mid = G.at(c, 0.5);
  ok(Math.abs(mid[1] + 40) < 1e-6 && Math.abs(mid[0] - 50) < 1e-6, `positive bend bulges up by bend*chord (got ${mid})`);
  const half = G.arc([0, 0], [100, 0], -0.5);
  ok(Math.abs(G.length(half) - Math.PI * 50) < 1e-6, 'bend 0.5 is a half circle');
  ok(Math.abs(G.at(half, 0.5)[1] - 50) < 1e-6, 'negative bend bulges down');
  const tr = G.trim(G.line([0, 0], [100, 0]), { kind: 'circle', x: 0, y: 0, r: 10 }, { kind: 'rect', x: 100, y: 0, w: 20, h: 20 });
  ok(Math.abs(tr.a[0] - 10) < 1e-3 && Math.abs(tr.b[0] - 90) < 1e-3, 'trim at a circle and a box');
  const lp = G.loop([0, 0], -Math.PI / 2, 40);
  ok(Math.abs(G.at(lp, 0.5)[1] + 40) < 1e-6, 'loop "up" reaches one diameter above its vertex');
  const lt = G.trim(lp, { kind: 'circle', x: 0, y: 0, r: 8 }, { kind: 'circle', x: 0, y: 0, r: 8 });
  ok(lt && G.length(lt) < G.length(lp) && G.length(lt) > 0.6 * G.length(lp), 'a loop trims at both ends on its own vertex');
}

// ---- labels ----
{
  const r = parseLabel('\\Sigma^{ep}');
  ok(r.length === 2 && r[0].t === 'Σ' && !r[0].it && r[1].s === 1 && r[1].t === 'ep' && !r[1].it, 'capital Greek upright, superscript names upright');
  const g = parseLabel('G_0');
  ok(g[0].it && g[1].s === -1 && g[1].t === '0', 'G_0');
  const v = parseLabel('\\bar{v}');
  ok(v[0].t === 'v̄' && v[0].it, '\\bar{v} is v + combining macron, italic');
  const k = parseLabel('m\\,\\mathbf{k}+\\mathbf{q}');
  ok(k.some((x) => x.bf && x.t.includes('k')) && k.some((x) => x.t.includes('+')), '\\mathbf and a thin space');
  const ph = parseLabel('\\Gamma_{\\overline{ph}}');
  ok(ph[1].t === 'ph' && ph[1].over === true, 'one continuous overline over the whole argument');
  const kq = parseLabel('k+q');
  ok(kq.map((r) => r.t).join('') === 'k\u205F+\u205Fq', 'a binary + gets medium spaces; a sign does not');
  ok(parseLabel('-q').map((r) => r.t).join('') === '\u2212q', 'a leading minus is a sign');
  ok(parseLabel('\\delta G').map((r) => r.t).join('') === '\u03b4G', 'a space after a control word ends it and is not typeset (TeX)');
  ok(parseLabel('\\Sigma = x', { text: true }).map((r) => r.t).join('') === '\u03a3 = x', 'text (captions) keeps its spaces');
  const txt = (s) => parseLabel(s).map((r) => r.t).join('');
  ok(txt('A \\times B') === 'A × B' && txt('n \\pm 1') === 'n ± 1' && txt('\\omega \\approx 0') === 'ω ≈ 0', 'a space beside an operator stays, on both sides');
  ok(txt('\\Sigma = x') === 'Σ = x' && txt('\\delta\\Sigma/\\delta G') === 'δΣ/δG', 'a space before an operator stays too; one before a letter goes');
}

// ---- examples ----
const index = [];
for (const ex of EXAMPLES) {
  const r = render(ex.source, { id: `t-${ex.id}` });
  ok(r.errors.length === 0, `${ex.id}: ${JSON.stringify(r.errors)}`);
  ok(!/NaN|undefined|Infinity/.test(r.html), `${ex.id}: NaN/undefined/Infinity in output`);
  ok(r.svg.startsWith('<svg') && r.svg.endsWith('</svg>'), `${ex.id}: standalone svg`);
  writeFileSync(new URL(`${ex.id}.svg`, out), r.svg);
  index.push(`<section><h3>${ex.title}</h3>${r.html}</section>`);
}
writeFileSync(new URL('index.html', out), `<!doctype html><meta charset="utf-8"><style>${themeCSS()}</style><body style="font-family:system-ui;max-width:900px;margin:auto">${index.join('\n')}</body>`);

// ---- equations, ids, options ----
{
  const r = render('dyson');
  ok((r.html.match(/<svg/g) || []).length === 3 && r.html.includes('feyn-op'), 'dyson renders three terms with operators');
  const a = render('debye-waller', { id: 'x1' }).svg, b = render('debye-waller', { id: 'x2' }).svg;
  ok(a.includes('id="x1-0-hatch"') && b.includes('id="x2-0-hatch"'), 'SVG ids are prefixed per diagram');
  ok(render('fan-migdal').svg === render('fan-migdal').svg, 'deterministic output (safe for SSR hydration)');
  const styled = render('a at 0,0; b at 2,0\na -- b D "D"', { styles: { D: 'photon' } });
  ok(styled.errors.length === 0 && styled.svg.includes('--feyn-photon'), 'site-wide styles option');
  const unit = render('unit 20\n(0,0) -> (2,0) fermion');
  ok(/width="5\d"/.test(unit.svg), `unit sets px per unit (${unit.svg.match(/width="(\d+)"/)?.[1]})`);
  const lead = render('- fan-migdal');
  ok(lead.errors.length === 0 && lead.html.includes('feyn-op'), 'a leading operator stays in front of the first term');
  const rel = render('a at 0,0\n+(-0.8,0) -> a fermion');
  ok(rel.errors.length === 0, 'a relative point at the start of a line is not an operator');
}

// ---- page words and bulge: sides of the page and heights in units, whatever the typing order ----
{
  const { bendOf } = await import('../src/render.js');
  const u = 40, a = [0, 0], b = [112, 0]; // a 2.8-unit chord, left to right
  ok(Math.abs(bendOf({ bend: 0.42 }, a, b, u).bend - 0.42) < 1e-12, 'bend keeps its meaning');
  ok(Math.abs(bendOf({ bulge: 1.176, above: true }, a, b, u, 1).bend - 0.42) < 1e-12, 'bulge 1.176 units over a 2.8-unit chord is bend 0.42');
  ok(/needs above or below/.test(bendOf({ bulge: 1 }, a, b, u).error), 'bulge never takes its side from the typing order');
  ok(/more than half/.test(bendOf({ bulge: 1.5, above: true }, a, b, u, 1).error), 'a bulge wider than the gap is an error');
  ok(/drop the minus sign/.test(bendOf({ bulge: -1, above: true }, a, b, u, 1).error), 'a negative bulge with a page word is an error');
  const top = (src) => +render(src).svg.match(/viewBox="-?[\d.]+ (-?[\d.]+)/)[1];
  ok(top('a at 0,0; b at 2.8,0\nb -- a phonon bulge=1.2 above "F"') === top('a at 0,0; b at 2.8,0\na -- b phonon bulge=1.2 above "F"'), 'above draws the same arc in either typing order');
  ok(top('a at 0,0; b at 2.8,0\nb -- a phonon arc above') < -50, 'arc above on a right-to-left line still bulges up');
  // straight lines: the page word places the label
  const lab = (src) => +render(src).svg.match(/<text[^>]*y="(-?[\d.]+)"/)[1];
  ok(lab('(2,0) -> (0,0) fermion "G" below') > 0 && lab('(0,0) -> (2,0) fermion "G" below') > 0, '"G" below sits under a straight line in either typing order');
  ok(lab('(2,0) -> (0,0) fermion "G" above') < 0, '"G" above sits over it');
  // the same picture as the old forms
  ok(render('a at 0,0 disk; b at 2.8,0 disk\na <- b fermion dressed "G" below\na -- b phonon dressed bend=0.42 above "F"').svg ===
     render('a at 0,0 disk; b at 2.8,0 disk\na <- b fermion dressed "G" side=right\na -- b phonon dressed bend=0.42 "F"').svg, 'the page words reproduce the original fm-hand block exactly');
  // loops
  ok(render('v at 0,0 hatched\nv -- v phonon loop above size=1.2 "F"', { id: 'L' }).svg === render('v at 0,0 hatched\nv -- v phonon loop dir=up size=1.2 "F"', { id: 'L' }).svg, 'loop above is loop dir=up');
  // side=in / out
  const inLab = lab('(0,0) -- (2,0) phonon bulge=0.8 above "F" side=in'), outLab = lab('(0,0) -- (2,0) phonon bulge=0.8 above "F"');
  ok(inLab > -32 && outLab < -32, `side=in puts the label inside the arc (${inLab}), outside by default (${outLab})`);
  // errors that say what to write instead
  const e = (src) => render(src).errors.map((x) => x.message).join(' | ');
  ok(/bulge=, measured on the page/.test(e('(0,0) -- (2,0) phonon height=1')), 'height= names its replacement');
  ok(/bare above or below/.test(e('(0,0) -- (2,0) phonon bend toward=up')), 'toward= names its replacement');
  ok(/not both/.test(e('(0,0) -- (2,0) phonon arc above below')), 'above and below together is an error');
  ok(/steeper than 45/.test(e('(0,0) -- (0.5,2) phonon arc above')), 'a steep line has no above or below');
  ok(/has none/.test(e('(0,0) -- (2,0) phonon above')), 'a page word on a straight line with no label is an error');
  ok(/side=in or side=out/.test(e('(0,0) -- (2,0) phonon arc above side=left "F"')), 'side=left on an arc with a page word points to side=in|out');
  ok(/bare word below/.test(e('(0,0) -- (2,0) fermion "G" pos=below')), 'pos=below on a line points to the bare word');
  ok(/did you mean bend=/.test(e('(0,0) -- (2,0) phonon bnd=0.4')), 'a misspelled option suggests the right one');
  ok(/a style only says how a line looks/.test(e('style F = phonon above\n(0,0) -- (2,0) F')), 'a style cannot say where a line goes');
  ok(/write pos=below/.test(e('a at 0,0 "x" below')), 'a page word on a vertex points to pos=');
  ok(/write the direction first/.test(e('a at 0,0\nleg a "q" below')), 'a leg needs its direction before a page word');
  ok(/grid takes no options/.test(e('grid fine\n(0,0) -- (1,0) plain')), 'grid takes no options');
  // leg: a bare bend means 0.35, as on a line
  const pathOf = (src) => render(src).svg.match(/<path d="([^"]+)"/)[1];
  ok(pathOf('a at 0,0\nleg a left 1 phonon bend') === pathOf('a at 0,0\n(-1,0) -- a phonon bend=0.35'), 'bend on a leg is 0.35, not 1');
  // grid: names of the vertices you wrote, never of points the parser invents
  const grid = render('grid\na at 0,0; b at 2,0\nleg a left\na -- b phonon arc above').svg;
  ok(grid.includes('class="feyn-grid"') && />a<\/text>/.test(grid) && />b<\/text>/.test(grid) && !/#p/.test(grid), 'grid draws whole units and labels a and b, not the invented leg end');
  ok(render('grid at 0,0\n(1,0) -- grid plain').errors.length === 0, 'a vertex called grid still works');
  // template merge: its invented points never replace the term's own
  const merged = render('a at 0,0; b at 2,0\nleg a left\nfan-migdal');
  ok(merged.errors.length === 0 && (merged.svg.match(/<path d="M/g) || []).length >= 6, 'a template merged after a leg keeps the leg');
}

// ---- box ports: lines enter a face 0.2 units in from the corner, not the (rounded) corner itself ----
{
  // box 0.9 x 1.3 units at the origin = 36 x 52 px: west face at x = -18, ports 26 - 8 = 18 px above and below
  const side = render('K at 0,0 box\n(-1.2,0.45) -> K.nw fermion\nK.se -> (1.2,-0.45) fermion').svg;
  ok(/M-48 -18L-18 -18/.test(side), 'a horizontal line enters the west face at the port (-18, -18)');
  ok(/M18 18L48 18/.test(side), 'and leaves the east face at (18, 18)');
  const top = render('K at 0,0 box\n(-0.25,1.5) -> K.nw fermion').svg;
  ok(/M-10 -60L-10 -26/.test(top), 'a vertical line enters the north face at (-10, -26)');
  const rel = render('K at 0,0 box\nK.nw -- +(-0.8,0) fermion').svg;
  ok(/M-18 -18L-50 -18/.test(rel), 'a relative end follows the port, so the leg stays horizontal');
  const dbl = render('box').svg;
  ok(!/-26(\.\d+)? /.test(dbl.match(/<g fill="none"[^]*?<\/g>/)[0]), 'no leg of the box template runs along the top or bottom edge');
}

// ---- lines that pass over others: a gap where a later line marked over crosses an earlier one ----
{
  const halos = (src) => (render(src).svg.match(/stroke:var\(--feyn-surface[^;]*;stroke-width/g) || []).length;
  ok(halos('(-1,0) -> (1,0) fermion\n(0,-1) -- (0,1) coulomb') === 0, 'a dashed line crossing a solid one cuts no gap by default');
  ok(halos('(-1,0) -> (1,0) fermion\n(0,-1) -- (0,1) coulomb over') === 1, 'over cuts one gap where it crosses');
  ok(halos('a at 0,0\n(-1,0) -> a fermion\na -- (0,1) coulomb over') === 0, 'lines that meet at a vertex do not cross there');
  ok(halos('nbody lines="e h e" rungs="13"') === 1, 'a rung from line 1 to line 3 passes over line 2, even where that line is split');
  ok(halos('nbody lines="e h e" rungs="12 23"') === 0, 'rungs between neighbours cross nothing');
  ok(halos('biexciton') === 4, 'biexciton: 13 and 24 skip one line each, 14 skips two');
  ok(halos('vertex-correction n=2 crossed rung=phonon') === 1 && halos('vertex-correction n=2 rung=phonon') === 0, 'crossed rungs: the second passes over the first');
  ok(halos('arcs above="13 24" boson=phonon') === 1 && halos('arcs above="14 23" boson=phonon') === 0, 'crossing arcs on one side get a gap, nested ones do not');
  ok(halos('arcs above="13 24"') === 0 && halos('vertex-correction n=2 crossed rung=screened') === 0, 'a dashed line crossed by another keeps its own gaps: no cut, so no slivers of dashes');
  // a line that passes over others keeps a dash on each crossing
  const { dashFit } = await import('../src/render.js');
  const dashes = (L, pat) => { const [d, g] = pat.split(' ').map(Number); return Math.round((L + g) / (d + g)); };
  ok(dashFit(64, '5 4') === '5 3.43' && dashes(64, dashFit(64, '5 4')) === 8, 'dashFit: 8 dashes on 64 px by default');
  ok(dashes(64, dashFit(64, '5 4', 1, [32])) % 2 === 1, 'dashFit: an odd number of dashes puts one on a crossing at the middle');
  const rung = render('nbody lines="e h e" rungs="13"').svg.match(/stroke-dasharray:([\d.]+) ([\d.]+)/);
  ok(rung && Math.abs((+rung[1] + +rung[2]) * Math.floor(dashes(68, `${rung[1]} ${rung[2]}`) / 2) + +rung[1] / 2 - 34) < 3.5, 'the rung that skips line 2 has a dash where it crosses it');
}

// ---- equations: rows and captions ----
{
  const rb = parse('gw\n| gw\n\\\\ gw');
  ok(rb.items.map((x) => !!x.br).join() === 'false,false,true' && render('gw\n| gw\n\\\\ gw').html.includes('<br><span class="feyn-pair"'), '\\\\ at the start of a line starts a new row');
  const lone = parse('gw\n\\\\\n+ gw');
  ok(lone.items.length === 2 && lone.items[1].br && lone.items[1].op === '+', 'a \\\\ alone on its line breaks before the next term, which keeps its operator');
  const h = (src) => +render(src).svg.match(/height="(\d+)"/)[1];
  ok(h('gw\n\\\\ gw') > h('gw\n| gw') + 40, 'the standalone SVG stacks the rows');
  // captions of a row of gently deepening terms share one baseline
  const html = render('nbody\ncaption "a"\n| trion\ncaption "b"\n| biexciton\ncaption "c"').html;
  const bottoms = [...html.matchAll(/vertical-align:(-?[\d.]+)px;padding-bottom:([\d.]+)px/g)].map((m) => 0.27 * 22 - +m[1] + +m[2]);
  ok(bottoms.length === 3 && Math.max(...bottoms) - Math.min(...bottoms) < 0.05, `exciton, trion and biexciton captions share a baseline (${bottoms.map((b) => b.toFixed(1))})`);
}

// ---- under a CSS reset (fumadocs' Tailwind preflight makes svg display:block) the diagrams stay inline ----
{
  const r = render('nbody\ncaption "a"\n| trion\ncaption "b"');
  ok((r.html.match(/<svg [^>]*style="display:inline;vertical-align:baseline;/g) || []).length === 2 && r.svg.includes('style="display:inline;vertical-align:baseline;'), 'every svg says display:inline and vertical-align:baseline itself');
  ok(/class="feyn-eq" style="[^"]*text-wrap:balance/.test(r.html), 'a wrapping equation balances its lines');
}

// ---- box ports and arcs: an arc leaves a port along its tangent ----
{
  const s = render('K at 0,0 box\nK.ne -> K.nw fermion arc above').svg;
  ok(/<path d="M10 -26A10 10 0 0 0 -10 -26"/.test(s), 'a half circle over a box leaves and enters its top face, 8 px in from the corners');
  ok(/M18 -18L48 -18/.test(render('K at 0,0 box\nK.ne -- (1.2,0.45) plain').svg), 'a straight line still leaves the side face');
  const fit = render('K at 0,0 box\nK.ne -> K.nw fermion bulge=0.3 above');
  ok(fit.errors.length === 0 && /<path d="M18 -18A/.test(fit.svg), 'a bulge too wide for the top-face ports leaves from the side faces, as before');
  // an arrowhead at a crossing moves off it, to the middle of the longer piece of its line
  const xing = render('(-1,0) -> (1,0) fermion\n(0,-1) -- (0,1) coulomb over').svg.match(/translate\((-?[\d.]+) /);
  ok(xing && Math.abs(+xing[1]) > 15, `the arrow under an over line moves off the crossing (x = ${xing && xing[1]})`);
}

// ---- new templates ----
{
  const term = (src, k = 0) => parse(src).items[k].term;
  const count = (t, style) => t.edges.filter((e) => e.style === style).length;
  const xOf = (t, name) => t.vertex(name).x;
  // GT drawn like GW (the paper's Fig. 2): two half-circle rails, n radial rungs plus the two along the base line
  const arch = term('gt dir=left');
  ok(count(arch, 'screened') === 5 && count(arch, 'fermion') === 5, 'gt: 5 rungs W; outer rail, inner rail, base line and two legs');
  const rail = (t, a, b) => t.edges.find((e) => e.from.node === a && e.to.node === b);
  ok(rail(arch, 'D', 'A') && rail(arch, 'B', 'C') && rail(arch, 'C', 'B'), 'gt (ph): outer rail D → A, inner rail B → C against it, the spin-flipped G C → B along the base');
  ok(xOf(arch, 'D') > 0 && xOf(arch, 'A') < 0, 'dir=left is the paper’s orientation: the electron enters on the right');
  const pp = term('gt pp dir=left');
  ok(rail(pp, 'D', 'A') && rail(pp, 'C', 'B') && rail(pp, 'B', 'C'), 'gt pp: both rails run the same way and the base line is a hole');
  ok(term('gt n=5').nodes.size >= 14, 'n radial rungs');
  // dir=right is the mirror image, with the same lines
  const L = term('gt box n=1 dir=left'), R = term('gt box n=1');
  ok([...L.nodes.values()].every((n) => Math.abs(R.vertex(n.name).x + n.x) < 1e-9 && R.vertex(n.name).y === n.y), 'gt dir=right mirrors every vertex of dir=left');
  ok(L.edges.length === R.edges.length && L.edges.every((e, i) => e.from.node === R.edges[i].from.node && e.to.node === R.edges[i].to.node), 'the mirror keeps every line and its direction');
  ok(R.edges.find((e) => e.from.anchor === 'nw' || e.to.anchor === 'nw') && !L.edges.some((e) => e.from.anchor === 'nw' && e.to.node === 'b1'), 'mirrored box anchors swap east and west');
  // main line on y = 0: the external electron, unless center
  const lad = term('gt ladder');
  ok([...lad.nodes.values()].filter((n) => /^b\d/.test(n.name)).every((n) => Math.abs(n.y) < 1e-9), 'gt ladder: the external line 1–3 lies on y = 0');
  ok(Math.abs(term('gt box center').vertex('T').y) < 1e-9, 'center puts the T box on the axis');
  // the paper's Fig. 3
  const bse = parse('gt-bse dir=left');
  ok(bse.items.length === 3 && bse.items[1].op === '=' && bse.items[2].op === '+', 'gt-bse: T box = closed WKWKW + closed WKT');
  const t3 = bse.items[2].term, labels = [...t3.nodes.values()].map((n) => n.opts.label).filter(Boolean).concat(t3.texts.map((x) => x.text));
  ok(['1', '2', '3', '4', '5', '6'].every((k) => labels.includes(k)), 'gt-bse numbers the points 1–6 as in the paper');
  const e = (src) => render(src).errors.map((x) => x.message).join(' | ');
  ok(/n=2 rungs at least/.test(e('gt ladder n=1')), 'a closed ladder needs two rungs');
  ok(/forms are arch, box and ladder/.test(e('gt form=ring')), 'unknown gt form');
  // Hedin's expansion: arcs above and below
  const ex = term('arcs above="15 24" below="36"');
  ok(count(ex, 'screened') === 3 && ex.vertex('v6') && !ex.vertex('v7'), 'arcs: 3 arcs on 6 vertices');
  ok(ex.edges.filter((x) => x.style === 'screened').every((x) => x.opts.over), 'arcs pass over the arcs they cross');
  ok(/vertex 3 has no arc/.test(e('arcs above="12 45"')), 'arcs: every vertex ends an arc');
  ok(/ends 2 arcs/.test(e('arcs above="12 13"')), 'arcs: no vertex ends two');
  // vertex corrections
  ok(term('vertex-correction').vertex('A') && term('vertex-correction n=2').vertex('A2'), 'vertex-correction keeps A and B at first order, A1, A2, ... beyond');
  const hv = render('hedin-vertex');
  ok(hv.errors.length === 0 && (hv.html.match(/<svg/g) || []).length === 3 && (hv.html.match(/<polygon/g) || []).length === 4, 'hedin-vertex: three terms, Γ in two of them');
  const t3svg = render('hedin-vertex').html.split('<svg')[3];
  ok(/M[\d.]+ -15\.8L[\d.]+ -15\.8/.test(t3svg) && /M[\d.]+ -20\.2L[\d.]+ -20\.2/.test(t3svg), 'Γ’s corners sit level with the kernel’s ports: both strands of the dressed G run horizontally, 2.2 px either side of y = −18');
  const gg = term('gw gamma="\\Gamma"'), gl = term('gw gamma="\\Gamma" dir=left');
  ok(xOf(gg, 'Gam') < xOf(gg, 'b') && xOf(gl, 'Gam') > xOf(gl, 'b'), 'Σ = iGWΓ: the electron enters through Γ and leaves at the bare vertex, for either dir');
  ok((render('gw gamma="\\Gamma"').svg.match(/<polygon/g) || []).length === 2 && (render('bubble gamma="\\Gamma"').svg.match(/<polygon/g) || []).length === 2, 'gamma= puts a vertex triangle in gw and bubble');
  // trions and biexcitons
  const tr = term('trion');
  ok(tr.texts.map((x) => x.text).join(' ') === 'e_1 h e_2', 'trion: lines e_1, h, e_2');
  ok(term('trion positive').texts.map((x) => x.text).join(' ') === 'h_1 e h_2', 'trion positive: h_1, e, h_2');
  ok(term('biexciton').texts.map((x) => x.text).join(' ') === 'e_1 h_1 e_2 h_2', 'biexciton: e_1, h_1, e_2, h_2');
  const holes = tr.edges.filter((x) => x.style === 'fermion' && Math.abs(tr.vertex(x.from.node).y) < 1e-9);
  ok(holes.length > 0 && holes.every((x) => x.opts.flip), 'the hole line runs against the electrons');
  ok((render('trion').svg.match(/M5 0L-4 -4\.5L-2 0L-4 4\.5Z/g) || []).length === 13, 'trion: one arrow per propagator, also where a rung splits a line');
  ok(e('arcs below="13 24"') === '' && e('arcs') === '', 'arcs: below= alone works, and with neither the default is above="13 24"');
  const nb = term('nbody lines="e h e" rungs="13 12"'), lab1 = nb.edges.find((x) => x.opts.label === 'W');
  ok(lab1 && nb.vertex(lab1.from.node) === nb.vertex('v1_2') && nb.vertex(lab1.to.node) === nb.vertex('v2_2'), 'the rung label goes on the first rung between neighbours, not on one that skips a line');
  const lab2 = term('nbody lines="e h e" rungs="13"').edges.find((x) => x.opts.label === 'W');
  ok(lab2 && Math.abs(lab2.opts.pos - 0.25) < 1e-9, 'with only a skipping rung, its label sits between the first two lines');
  // the mirror marks its lines, and the renderer puts a straight line's label on the right where nothing places it
  const wLab = (src) => { const m = /<text class="feyn-lab" x="(-?[\d.]+)" y="(-?[\d.]+)"[^>]*>(?:<tspan[^>]*>)?W</.exec(render(src, { id: 'x' }).svg); return m ? [+m[1], +m[2]] : null; };
  const [wr, wl] = [wLab('gt ladder rungLabel=W'), wLab('gt ladder rungLabel=W dir=left')];
  ok(term('gt ladder rungLabel=W').edges.find((x) => x.opts.label === 'W').mirrored && !term('gt ladder rungLabel=W').edges.find((x) => x.opts.label === 'W').opts.side
    && !term('gt ladder rungLabel=W dir=left').edges.find((x) => x.opts.label === 'W').mirrored && wr && wl && Math.abs(wr[0] + wl[0]) < 0.6 && Math.abs(wr[1] - wl[1]) < 0.6,
  'the mirror turns the default side of a straight line’s label over');
  ok(/X⁻/.test(term('trion').title) && /X⁺/.test(term('trion lines="e h h"').title) && /^ladder/.test(term('trion lines="e e e"').title) && /biexciton/.test(term('biexciton').title), 'trion and biexciton are named by their particles');
  ok(term('gt ladder numbers').vertex('b1').opts.pos === 'ne' && term('gt ladder numbers legs=false').vertex('b1').opts.pos === 'e', 'with legs, the end numbers go above the legs (the spin labels sit below)');
  ok(/overlap/.test(e('nbody lines="e h e" rungs="12+23"')) && /between 1 and 3/.test(e('nbody lines="e h e" rungs="14"')) && /not e/.test(e('nbody lines="e x"')), 'nbody explains bad lines and rungs');
}

// ---- by hand: expand() writes a block out vertex by vertex, and draws the same picture ----
{
  const { expand, templatesIn } = await import('../src/index.js');
  // the same markup, numbers within a tolerance (a bend written to four decimals moves a large arc radius a little)
  const differ = (A, B) => {
    // the accessible description is not part of the picture (expand leaves a template's title out)
    A = A.replace(/aria-label="[^"]*"/g, ''); B = B.replace(/aria-label="[^"]*"/g, '');
    const re = /-?\d+(?:\.\d+)?/g, ta = A.split(re), tb = B.split(re), na = A.match(re) || [], nb = B.match(re) || [];
    if (ta.length !== tb.length || ta.some((x, i) => x !== tb[i])) return 'markup';
    for (let i = 0; i < na.length; i++) if (Math.abs(+na[i] - +nb[i]) > Math.max(0.15, 2e-3 * Math.abs(+na[i]))) return `${na[i]} vs ${nb[i]}`;
    return null;
  };
  for (const ex of EXAMPLES) {
    let hand = null, why = 'threw';
    try { hand = expand(ex.source); const b = render(hand, { id: 'x' }); why = b.errors.length ? JSON.stringify(b.errors) : differ(render(ex.source, { id: 'x' }).html, b.html); } catch (e) { why = e.message; }
    ok(!why, `${ex.id}: expand() draws the same picture (${why})`);
    if (templatesIn(ex.source).length) ok(!templatesIn(hand).length, `${ex.id}: the expansion uses no template`);
  }
  // the momentum arrow written out: its direction and sides, and the mirrored GWΓ
  for (const src of ['gw gamma="\\Gamma" mom=q dir=left momside=out', 'fan-migdal mom=q dir=left momdir=back', 'fock vertical inner=bubble ladder=1 mom=q momside=out dir=left', 'gw vertical mom="\\mathbf{q}" W=""']) {
    let why = 'threw';
    try { const b = render(expand(src), { id: 'x' }); why = b.errors.length ? JSON.stringify(b.errors) : differ(render(src, { id: 'x' }).html, b.html); } catch (e) { why = e.message; }
    ok(!why, `${src}: expand() draws the same picture (${why})`);
  }
  // the shapes of inner= lying down and gamma= standing up, at units where By hand's four decimals could move a px
  for (const unit of [24, 30, 56]) for (const src of ['fock inner=chi mom=q', 'fan-migdal inner=bubble ladder=2 mom=q momside=out', 'gw vertical gamma="\\Gamma" mom=q', 'gw vertical gamma="\\Gamma" mom=q momside=out dir=left legLabel=k']) {
    let why = 'threw';
    try { const b = render(expand(src, { unit }), { id: 'x', unit }); why = b.errors.length ? JSON.stringify(b.errors) : differ(render(src, { id: 'x', unit }).html, b.html); } catch (e) { why = e.message; }
    ok(!why, `${src} at ${unit} px per unit: expand() draws the same picture (${why})`);
  }
  {
    const src = 'fock vertical inner=chi mom=q momside=out', hand = expand(src, { unit: 30 }), b = render(hand, { id: 'x', unit: 30 });
    const why = b.errors.length ? JSON.stringify(b.errors) : differ(render(src, { id: 'x', unit: 30 }).html, b.html);
    ok(!why && !/^unit/m.test(hand) && /^out at \(0, 6\.1267\)$/m.test(hand) && /^X at .* w=1\.0667 h=1\.8667$/m.test(hand), `expand() at the site's unit sizes the templates by it, and leaves the unit to the site (${why})`);
  }
  ok(/^unit 30$/m.test(expand('unit 30\nfock vertical mom=q', { unit: 30 })) && !/^unit/m.test(expand('fock vertical mom=q', { unit: 30 })), "the block's own unit is kept, the site's left to the site");
  ok(templatesIn('fock\n+ gw').join() === 'fock,gw' && templatesIn('a at 0,0; b at 1,0\na -> b fermion').length === 0, 'templatesIn names the templates a block uses');
  const fock = expand('fock');
  ok(/^in at \(0, 0\)$/m.test(fock) && /^in -> out fermion side=right name=G "G\^0"$/m.test(fock) && /^in -- out coulomb bend=0.45 name=v "v"$/m.test(fock), 'expand writes vertices and lines');
  ok(/^unit 30$/m.test(expand('unit 30\nfock')) && /^style D = photon$/m.test(expand('style D = photon\na at 0,0; b at 2,0\na -- b D')), 'unit and style are kept');
  const eq = expand('gw\n| fock\n\\\\ + hartree');
  ok(/^\|$/m.test(eq) && /^\\\\ \+$/m.test(eq), 'an equation keeps its operators, | and \\\\, each on a line of its own');
  ok(/^\(0, 0\) -> \(2, 0\) fermion arrowpos=0.25$/m.test(expand('(0,0) -> (2,0) fermion arrowpos=0.25')), 'arrowpos= is written back');
  let threw = false; try { expand('a at 0,0\na -> c fermion'); } catch { threw = true; }
  ok(threw, 'expand throws on a block with errors');
}

// ---- vertices: labelled or restyled after the fact, new kinds, the lens ----
{
  const term = (src) => parse(src).items[0].term;
  const e = (src) => render(src).errors.map((x) => x.message).join(' | ');
  const a = term('fock\na "\\rho_{n\\mathbf{k}}" pos=below color=c5').vertex('a');
  ok(a.opts.label === '\\rho_{n\\mathbf{k}}' && a.opts.pos === 'below' && a.opts.color === 'c5' && a.x === 0, 'a template vertex takes a label, pos and colour after the fact, and stays put');
  ok(term('fock\na current').vertex('a').shape === 'current', 'and a shape');
  ok(/write pos=below/.test(e('fock\na "x" below')), 'a page word on an existing vertex points to pos=');
  ok(/an existing vertex takes/.test(e('fock\na wobble')), 'an unknown word on an existing vertex is an error');
  ok(term('(0,0) -> (2,0) fermion arrowpos=0.25').edges[0].opts.arrowPos === 0.25 && /fraction along the line/.test(e('(0,0) -> (2,0) fermion arrowpos=2')), 'arrowpos= places the arrow');
  ok(term('(0,0) -- (2,0) impurity marker=none').edges[0].opts.marker === 'none' && /cross or none/.test(e('(0,0) -- (2,0) impurity marker=x')), 'marker= is cross or none');
  for (const [s, tok] of [['eph', 'eph'], ['charge', 'charge'], ['dipole', 'photon'], ['spin', 'c5']]) ok(render(`a at 0,0 ${s}`).svg.includes(`fill:var(--feyn-${tok},`), `${s} vertices are ${tok}`);
  ok(render('a at 0,0 eph').svg.includes('var(--feyn-eph,#f6e27f)') && render('a at 0,0 charge').svg.includes('var(--feyn-charge,#49a078)'), 'eph vertices are a pale yellow, charge vertices a green');
  ok(render('a at 0,0; b at 2,0\na -- b phonon').svg.includes('var(--feyn-phonon,#c26a00)'), 'phonon lines keep the amber that eph vertices had');
  ok(/stroke:var\(--feyn-eph-text,#8c6d0b\)|fill:var\(--feyn-eph-text,#8c6d0b\)/.test(render('a at 0,0; b at 2,0\na -- b phonon color=eph "g"').svg), 'a label in the eph yellow takes eph-text, which reads on white');
  const lens = render('X at (0,0) lens "\\chi"\n(-1.5,0) -- X coulomb').svg;
  ok(/<path d="M0 -28A32.5 32.5 0 0 0 0 28A32.5 32.5 0 0 0 0 -28Z"/.test(lens) && lens.includes('fill:var(--feyn-electron,'), 'an upright lens 0.8 x 1.4 units, tinted like the bubble');
  ok(/<path d="M-60 0L-16 0"/.test(lens), 'a line stops at the edge of a lens');
  ok(/<path d="M-28 0A32.5 32.5 0 0 1 28 0/.test(render('X at (0,0) lens dir=right').svg), 'dir=right lays it down');
}

// ---- self-energies standing up ----
{
  const term = (src) => parse(src).items[0].term;
  const e = (src) => render(src).errors.map((x) => x.message).join(' | ');
  const up = term('fock vertical'), arc = up.edges.find((x) => x.style === 'fermion' && x.opts.bend);
  ok(up.vertex('a').x === up.vertex('b').x && up.vertex('b').y > up.vertex('a').y, 'vertical puts b straight above a');
  ok(arc && arc.from.node === 'in' && arc.to.node === 'out' && arc.opts.bend < 0, 'the electron runs up, arcing round on the right');
  ok(term('fock vertical dir=left').edges.find((x) => x.style === 'fermion' && x.opts.bend).opts.flip === true, 'dir=left reverses it');
  ok(['fock vertical', 'fock vertical inner=chi', 'gw vertical', 'fan-migdal vertical inner=bubble'].every((s2) => term(s2).edges.filter((x) => x.style !== 'fermion').every((x) => !x.opts.arrow || x.opts.arrow === 'none')),
    'a standing interaction carries no arrow: an arrow marks a fermion');
  const chi = term('fock vertical inner=chi');
  ok(chi.vertex('X').shape === 'lens' && chi.vertex('c') && chi.vertex('d') && chi.vertex('X').opts.label === '\\chi', 'inner=chi: the lens X between c and d');
  const bub = term('fock vertical inner=bubble ladder=2');
  ok(bub.edges.filter((x) => x.style === 'screened').length === 2 && bub.vertex('l2') && bub.vertex('r2'), 'inner=bubble ladder=2: two rungs across the bubble');
  ok(term('fan-migdal vertical inner=chi').vertex('X').opts.label === '\\Pi', 'in a phonon line the inner response is Π');
  ok(/chi \(a lens\) and bubble/.test(e('fock vertical inner=loop')) && /chi \(a lens\) and bubble/.test(e('fock inner=loop')) && /room/.test(e('fock vertical inner=chi height=1')) && /room/.test(e('fock inner=chi width=2')), 'inner= is checked, standing and lying');
  // lying down, the interaction rises from a, crosses the top through the inner diagram and comes down to b
  const lchi = term('fock inner=chi');
  ok(!e('fock inner=chi') && lchi.vertex('X').shape === 'lens' && lchi.vertex('X').opts.dir === 'right' && lchi.vertex('c').y === lchi.vertex('d').y && lchi.vertex('c').y > 0.5
    && lchi.edges.some((x) => x.name === 'v1' && x.opts.bend > 0) && lchi.vertex('in').y === 0, 'lying down, inner=chi: a lens X lying between c and d, above the electron line');
  const lbub = term('fan-migdal inner=bubble ladder=2');
  ok(lbub.vertex('t2').x - lbub.vertex('t1').x > 0.9 && lbub.vertex('u1').y > 0.3 && lbub.edges.filter((x) => x.style === 'screened').length === 2, 'lying down, inner=bubble ladder=2: two rungs, the bubble clear of the electron line');
  ok(!e('fock inner=chi width=2.6') && /give it 2\.6 at least/.test(e('fock inner=chi width=2.5')), 'lying down, the minimum width the error asks for is accepted');
  // each piece turns through a quarter circle or less, so that it stays in the box between its ends: a bend of
  // tan(22.5°)/2 ≈ 0.2071 at most, at the default width exactly, and less wider or narrower (the narrowest a bubble
  // with rungs takes used to swing a piece out over the legs)
  const pieceBends = (src) => term(src).edges.filter((x) => /^[Fv][12]$/.test(x.name)).map((x) => x.opts.bend);
  ok(['fock inner=chi', 'fan-migdal inner=bubble ladder=2', 'fock inner=bubble ladder=6 mom=q'].every((x) => pieceBends(x).every((b) => b === 0.2071))
    && ['fock inner=chi width=2.6', 'fan-migdal inner=bubble ladder=6 width=7.85', 'fock inner=bubble ladder=3 width=5', 'fock inner=chi width=6'].every((x) => pieceBends(x).every((b) => b > 0 && b < 0.2071)),
    'lying down, the pieces turn through a quarter circle at the default width, and less at any other');
  ok(!e('fan-migdal inner=bubble ladder=2\nF1 above\nF2 below') && !e('fock inner=bubble ladder=3\nv1 above'), 'a quarter turn is 45° exactly, so the page words above and below apply to it');
  // wider than the default the pieces flatten only until they leave the line at 60° (a bend of tan(15°)/2 ≈ 0.134), and
  // then the inner diagram rises with the width, so that a zigzag's teeth keep clear of the electron line
  const wide = (src) => { const tm = term(src); return { bends: pieceBends(src), y: tm.vertex('c').y }; };
  ok(['fock inner=chi dressed width=12.8', 'fan-migdal inner=bubble ladder=3 dressed width=14.464', 'fan-migdal inner=chi width=9.6'].every((x) => { const w = wide(x); return w.bends.every((b) => b >= 0.1339 && b <= 0.1341) && w.y > 1; })
    && wide('fock inner=chi width=4').y === 0.9 && wide('fock inner=chi width=4').bends.every((b) => b > 0.134),
    'lying down, a wide width= flattens the pieces to 60° at most, and then raises the inner diagram');
  // standing GWΓ: the momentum arrow between W and G, labelled or not, mirrored or not; the in-leg shows 1.1 units whatever vertex= is
  const wOpts = (src) => term(src).edges.find((x) => x.name === 'W').opts;
  // (the arrow takes the side opposite W's label, which is set away from G whether W is labelled or not, and turned over
  // by the mirror image; the arrow's place in the SVG: the x of its shaft against W's, at x = 0)
  const arrowX = (src) => { const m = /<path d="M(-?[\d.]+) -?[\d.]+(?:L-?[\d.]+ -?[\d.]+)+" style="stroke:var\(--feyn-muted/.exec(render(src, { id: 'x' }).svg); return m ? +m[1] : NaN; };
  ok(!wOpts('gw vertical gamma="\\Gamma" mom=q W=""').side && !wOpts('gw vertical gamma="\\Gamma" mom=q W="" dir=left').side
    && term('gw vertical gamma="\\Gamma" W="" dir=left').edges.find((x) => x.name === 'W').mirrored && wOpts('gw vertical gamma="\\Gamma" mom=q momside=out').momside === 'left'
    && arrowX('gw vertical gamma="\\Gamma" mom=q W=""') > 0 && arrowX('gw vertical gamma="\\Gamma" mom=q W="" dir=left') < 0
    && arrowX('gw vertical gamma="\\Gamma" dir=left W=""\nW mom=q') < 0 && arrowX('gw vertical gamma="\\Gamma" W=""\nW mom=q') > 0
    && arrowX('gw vertical gamma="\\Gamma" dir=left\nW mom=q') < 0 && arrowX('gw vertical gamma="\\Gamma" mom=q momside=out dir=left') > 0,
    'gw vertical gamma=: the momentum arrow between W and G, given on the template line or later by name, mirrored or not; outside with momside=out');
  // a label given later by W's name goes where the template's own option would put it, away from G, mirrored or not, and
  // with momside=out low on W, below the arrow (labelX: the x of a label's text; W is at x = 0, G at +x, or -x mirrored)
  const labelAt = (src, txt) => { const m = new RegExp(`<text class="feyn-lab" x="(-?[\\d.]+)" y="(-?[\\d.]+)"[^>]*>(?:<tspan[^>]*>)?${txt}<`).exec(render(src, { id: 'x' }).svg); return m ? { x: +m[1], y: +m[2] } : null; };
  const arrowY = (src) => { const m = /<path d="M-?[\d.]+ (-?[\d.]+)(?:L-?[\d.]+ -?[\d.]+)+" style="stroke:var\(--feyn-muted/.exec(render(src, { id: 'x' }).svg); return m ? +m[1] : NaN; };
  ok(labelAt('gw vertical gamma="\\Gamma" dir=left\nW ""\nW "x"', 'x').x > 0 && labelAt('gw vertical gamma="\\Gamma"\nW ""\nW "x"', 'x').x < 0
    && labelAt('gw vertical gamma="\\Gamma" W="" mom=q momside=out\nW "x"', 'x').y > arrowY('gw vertical gamma="\\Gamma" W="" mom=q momside=out\nW "x"')
    && labelAt('gw vertical gamma="\\Gamma" W="" mom=q momside=out dir=left\nW "x"', 'x').y > arrowY('gw vertical gamma="\\Gamma" W="" mom=q momside=out dir=left\nW "x"')
    && arrowX('gw vertical gamma="\\Gamma" dir=left\nW ""\nW mom=q') < 0,
    'gw vertical gamma=: a label given later by name sits away from G, and below the arrow with momside=out, mirrored or not');
  // the arrow takes the side opposite the label in any order of statements, and the two directions stay mirror images
  // (with dir=right G is on +x, so an arrow between W and G has x > 0; a later side= on the label sends it to the other side)
  const flows = [['', ''], ['\nW mom=q', '\nW mom=q'], ['\nW ""\nW mom=q', '\nW ""\nW mom=q'], ['\nW "x"\nW mom=q', '\nW "x"\nW mom=q'],
    ['\nW mom=q\nW side=right', '\nW mom=q\nW side=left'], [' W=""\nW mom=q\nW "x" side=right', ' W=""\nW mom=q\nW "x" side=left'],
    [' mom=q\nW "x"\nW side=right', ' mom=q\nW "x"\nW side=left'], [' W="" mom=q\nW "x" side=right', ' W="" mom=q\nW "x" side=left'],
    [' mom=q momside=out\nW mom=""\nW mom=q', ' mom=q momside=out\nW mom=""\nW mom=q'], [' mom=q', ' mom=q']];
  const gws = (rest, left) => { const [opts, stmts] = rest.startsWith(' ') ? [rest.split('\n')[0], rest.slice(rest.split('\n')[0].length)] : ['', rest]; return `gw vertical gamma="\\Gamma"${opts}${left ? ' dir=left' : ''}${stmts}`; };
  const between = (x, left) => (left ? x < 0 : x > 0);
  const wantBetween = [true, true, true, true, false, false, false, false, true, true];
  ok(flows.every(([r, l], i) => {
    const xr = arrowX(gws(r, false)), xl = arrowX(gws(l, true));
    return (r === '' || (between(xr, false) === wantBetween[i] && between(xl, true) === wantBetween[i] && Math.abs(xr + xl) < 0.02));
  }), 'gw vertical gamma=: the arrow opposite the label in any order of statements, and dir=left its mirror image');
  // a label taken away and given again by the line's name goes back where the template put it (fock's and gw's G are
  // labelled below, on their right, which the template gives them with no place of its own), and so does an arrow
  // given after the label is taken away: on the other side
  const at = (src, txt) => labelAt(src, txt);
  const muted = (src) => [...render(src, { id: 'x', unit: 40 }).svg.matchAll(/<path d="(M[^"]+)" style="stroke:var\(--feyn-muted/g)].map((m) => m[1]).join(' ');
  ok(['fock', 'gw', 'fock vertical', 'gw gamma="\\Gamma"'].every((tp) => { const a = at(`${tp} G="x"`, 'x'), b = at(`${tp}\nG ""\nG "x"`, 'x'); return a && b && a.x === b.x && a.y === b.y; })
    && muted('fock\nG mom=q') === muted('fock\nG ""\nG mom=q') && muted('gw\nG mom=q') === muted('gw\nG ""\nG mom=q'),
    'a label taken away and given again goes back where the template put it, and an arrow given after it is taken away keeps the other side');
  // a label given again fills only what the line does not have: a pos= given before stays
  const pOf = (src, name) => term(src).edges.find((x) => x.name === name).opts;
  ok(pOf('gt\nouter pos=0.3\nouter "x"', 'outer').pos === 0.3 && pOf('gw gamma="\\Gamma"\nin-leg pos=0.2\nin-leg "k"', 'in-leg').pos === 0.2 && pOf('gw gamma="\\Gamma"\nin-leg "k"', 'in-leg').pos > 0.3
    && pOf('fock\nG "" side=left', 'G').side === 'left' && !pOf('fock\nG side=left\nG ""', 'G').side && muted('fock\nG side=left\nG ""\nG mom=q') === muted('fock\nG mom=q')
    && /this line has none/.test(e('fock\nG "" above')),
    "a label given again keeps a pos= given before; taking a label away keeps a side= given with it, and otherwise goes back to the template's side");
  // the mirror images: every line of each mirrored template, a label and a momentum arrow given later by its name in any
  // order, drawn as the mirror image of the template the other way round (x turned over; triangle-loop fusion also
  // turns its legs round in time, so its loop lines only)
  {
    const pts = (svg) => [...svg.matchAll(/<path d="(M[^"]+)" style="stroke:var\(--feyn-muted/g)].flatMap((m) => [...m[1].matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((q) => [+q[1], +q[2]]));
    const labY = (svg) => [...svg.matchAll(/<text class="feyn-lab" x="-?[\d.]+" y="(-?[\d.]+)"[^>]*>(?:<tspan[^>]*>)?x</g)].map((m) => +m[1]);
    const bad = [];
    for (const [R, L] of [['gw vertical gamma="\\Gamma"', 'gw vertical gamma="\\Gamma" dir=left'], ['gw gamma="\\Gamma"', 'gw gamma="\\Gamma" dir=left'], ['gt dir=left', 'gt'], ['gt form=ladder dir=left', 'gt form=ladder'], ['triangle-loop', 'triangle-loop fusion']]) {
      const names = term(R).edges.map((x) => x.name).filter((x) => !R.startsWith('triangle') || /^loop/.test(x));
      for (const X of names) for (const f of [`${X} mom=q`, `${X} ""\n${X} mom=q`, `${X} mom=q\n${X} "x"`, `${X} "x"\n${X} mom=q`, `${X} mom=q\n${X} ""`, `${X} "x" mom=q`, `${X} "x"`, `${X} ""\n${X} "x"`]) {
        const r = render(`${R}\n${f}`, { id: 'x', unit: 40 }), l = render(`${L}\n${f}`, { id: 'x', unit: 40 });
        const pr = pts(r.svg).map(([x, y]) => [-x, y]), pl = pts(l.svg), yr = labY(r.svg), yl = labY(l.svg);
        if (r.errors.length || l.errors.length || pr.length !== pl.length || !pr.every(([x, y]) => pl.some(([u, v]) => Math.abs(x - u) < 0.6 && Math.abs(y - v) < 0.6))
          || yr.length !== yl.length || yr.some((y, i) => Math.abs(y - yl[i]) > 0.6)) bad.push(`${L} + ${JSON.stringify(f)}`);
      }
    }
    ok(!bad.length, `a label or a momentum arrow given later by name is drawn as the mirror image in a mirrored template (${bad.slice(0, 4).join('; ')})`);
  }
  // By hand writes a side only where it places something: a label, or a momentum arrow on the other side
  const { expand: ex } = await import('../src/index.js');
  ok(/^A -- B screened name=W5$/m.test(ex('gt')) && /^C -- D screened name=W1$/m.test(ex('gt')) && /^A -- B screened mom=q name=W5$/m.test(ex('gt\nW5 mom=q'))
    && /^o1 -- i1 screened side=right mom=q name=W2$/m.test(ex('gt\nW2 mom=q'))
    && /^\(-0\.3216, 0\) -> out fermion dressed side=left/m.test(ex('gw gamma="\\Gamma" dir=left')) && !/side=/.test(ex('gw vertical gamma="\\Gamma" dir=left W=""').split('\n').find((x) => /name=W\b/.test(x))),
    'By hand writes a side where it places a label or a momentum arrow, and not on a line with neither');
  // what the review of the mirror images found, each pair drawn as mirror images: U the template built as it is, M its
  // mirror image, the chiral words (side=, a signed bend=) turned over between the two
  {
    const pts = (svg, re) => [...svg.matchAll(re)].flatMap((m) => [...m[1].matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((q) => [+q[1], +q[2]]));
    const muted2 = (svg) => pts(svg, /<path d="(M[^"]+)" style="stroke:var\(--feyn-muted/g);
    const labs = (svg) => [...svg.matchAll(/<text class="feyn-lab" x="(-?[\d.]+)" y="(-?[\d.]+)"/g)].map((m) => [+m[1], +m[2]]);
    const same = (A, B) => A.length === B.length && A.every(([x, y]) => B.some(([u, v]) => Math.abs(-x - u) < 0.6 && Math.abs(y - v) < 0.6));
    const mirrors = (u, m) => { const a = render(u, { id: 'x' }), b = render(m, { id: 'x' }); return !a.errors.length && !b.errors.length && same(muted2(a.svg), muted2(b.svg)) && same(labs(a.svg), labs(b.svg)); };
    const G = 'gw gamma="\\Gamma"', GV = 'gw vertical gamma="\\Gamma"';
    const pairs = [
      // a side the author gives before a label stays (the mirror records no side beside a leg's below)
      [`${G}\nin-leg side=left\nin-leg "x"`, `${G} dir=left\nin-leg side=right\nin-leg "x"`], ['gt pp dir=left\nG side=left\nG "x"', 'gt pp\nG side=right\nG "x"'],
      // a line curved by name takes its label and arrow outside the arc, as a line written by hand does
      [`${G}\nin-leg mom=q\nin-leg bend=-0.3`, `${G} dir=left\nin-leg mom=q\nin-leg bend=0.3`], ['gt ladder dir=left\nW1 mom=q\nW1 bend=-0.3', 'gt ladder\nW1 mom=q\nW1 bend=0.3'],
      ['triangle-loop\nloop1 bend=-0.3', 'triangle-loop fusion\nloop1 bend=0.3'], [`${GV}\nW bend=-0.3`, `${GV} dir=left\nW bend=0.3`],
      // a label given again to a line curved by name stays beside the arc, which it does not move
      [`${G}\nin-leg bend=0.3\nin-leg "x"`, `${G} dir=left\nin-leg bend=-0.3\nin-leg "x"`], ['gt arch n=0 dir=left spin=false\nG bend=0.3\nG "x"', 'gt arch n=0 spin=false\nG bend=-0.3\nG "x"'],
      // an arc straightened by name takes the side a straight line of its template takes
      ['gt dir=left\nouter bend=0', 'gt\nouter bend=0'], ['gt dir=left\ninner bend=0', 'gt\ninner bend=0'], ['gt arch pp n=0 dir=left\nG side=in\nG bend=0', 'gt arch pp n=0\nG side=in\nG bend=0'],
      // a long label moves clear of another or of a vertex in the mirror image too
      ['gt box pp n=1 dir=left\ntop "abcdefghijklmnop"', 'gt box pp n=1\ntop "abcdefghijklmnop"'], ['gt ladder pp n=4 dir=left\nW1 "abcdefghijklmnop"\nW2 "abcdefghijklmnop"', 'gt ladder pp n=4\nW1 "abcdefghijklmnop"\nW2 "abcdefghijklmnop"'],
      ['gt spin=false dir=left\nW4 "k+q+p+q\'"', 'gt spin=false\nW4 "k+q+p+q\'"'],
    ];
    const badM = pairs.filter(([u, m]) => !mirrors(u, m));
    ok(!badM.length, `the review's mirror pairs draw as mirror images (${badM.map((p) => JSON.stringify(p[1])).join('; ')})`);
    // a momentum arrow on a line without a label goes opposite where a label given later goes: above a leg, whose label
    // goes below, labelled or not, before or after the label is taken away, in either order
    const arrowYs = (src) => muted2(render(src, { id: 'x' }).svg).map(([, y]) => y);
    const above = (src) => { const ys = arrowYs(src); return ys.length > 0 && ys.every((y) => y < 0); };
    ok(['fock\nin-leg mom=q', 'fock legLabel=k\nin-leg mom=q', 'fock legLabel=k\nin-leg ""\nin-leg mom=q', 'fock legLabel=k\nin-leg mom=q\nin-leg ""', 'fan-migdal\nin-leg mom=q', 'gw\nout-leg mom=q', 'gt dir=left\nout-leg ""\nout-leg mom=q', 'gt\nout-leg ""\nout-leg mom=q'].every(above)
      && muted('fock legLabel=k\nin-leg ""\nin-leg mom=q') === muted('fock legLabel=k\nin-leg mom=q\nin-leg ""') && muted('s-channel\nin1-leg ""\nin1-leg mom=p') === muted('s-channel\nin1-leg mom=p\nin1-leg ""'),
      'a momentum arrow on a line without a label goes opposite where its label goes, and "" and mom= give the same picture in either order');
    // "" sends an arc, a loop or a line with an arrow back to its template's side too
    const labAt = (src, txt) => labelAt(src, txt);
    ok([['fock\nv side=in\nv ""\nv "y"', 'fock v="y"'], ['hartree\nG side=in\nG ""\nG "y"', 'hartree G="y"'], ['fan-migdal vertical mom=q\nF side=right\nF ""\nF "y"', 'fan-migdal vertical mom=q F="y"']]
      .every(([a, b]) => { const p = labAt(a, 'y'), q = labAt(b, 'y'); return p && q && p.x === q.x && p.y === q.y; }) && muted('fock\nv side=in\nv ""\nv mom=q') === muted('fock\nv mom=q'),
      '"" sends an arc, a loop or a line with a momentum arrow back to the side its template gave it');
    // a label given to an arc straightened by name goes beside the straight line, and an error points at the statement that causes it
    ok(!e('fock v="" mom=q momside=out\nv bend=0\nv "y"') && !e('gt\nouter bend=0\nouter "y"') && !e('gt\nouter bend=0\nouter ""\nouter "y"')
      && !e('fan-migdal\nin at (0, 2)\nin-leg "k"') && render('fan-migdal\nin at (0, 2)\nin-leg "k"', { id: 'x' }).svg === render('fan-migdal\nin at (0, 2)\nin-leg "k" side=left', { id: 'x' }).svg,
      'a label given to an arc straightened with bend=0 goes beside the straight line, and one given to a leg made steep beside it, on its left');
    // an arrow given by name to a rung that passes over a line sits where its label would, clear of that line
    ok(pOf('trion\nW3 mom=q', 'W3').pos === 0.25 && pOf('trion\nW3 "y"\nW3 mom=q', 'W3').pos === 0.25 && pOf('gw gamma="\\Gamma"\nin-leg mom=q', 'in-leg').pos > 0.3,
      'a momentum arrow given to a line without a label sits where a label given later would go along it');
  }
  // By hand: as the template draws, at any unit; and without words that place nothing
  {
    const differ = (A, B) => {
      A = A.replace(/aria-label="[^"]*"/g, ''); B = B.replace(/aria-label="[^"]*"/g, '');
      const re = /-?\d+(?:\.\d+)?/g, ta = A.split(re), tb = B.split(re), na = A.match(re) || [], nb = B.match(re) || [];
      if (ta.length !== tb.length || ta.some((x, i) => x !== tb[i])) return 'markup';
      for (let i = 0; i < na.length; i++) if (Math.abs(+na[i] - +nb[i]) > Math.max(0.15, 2e-3 * Math.abs(+na[i]))) return `${na[i]} vs ${nb[i]}`;
      return null;
    };
    const dif = (src, unit) => { const a = render(src, { id: 'x', unit }), b = render(ex(src, { unit }), { id: 'x', unit }); return a.errors.length || b.errors.length ? 'errors' : differ(a.svg, b.svg); };
    const cases = [['gt n=4\nW5 bulge=0.4 above', 40], ['gt n=7\nW2 bulge=0.4 below', 24], ['vertex-correction crossed n=3 line=phonon', 56], ['vertex-correction crossed n=3 rung=screened', 56],
      ['exciton\ntop2 arc below', 24], ['rpa n=1 ladder=2\nbottom1 arc below', 24], ['bubble ladder=1\nbottom2 arrow=end', 20], ['exciton charge\nbottom2 arrow=start', 20],
      ['hartree\nG size=0.00004', 40], ['gw gamma="\\Gamma" dir=left\nW bend=-0.00002', 40], ['gt box pp n=1\ntop "abcdefghijklmnop"', 40], ['gt ladder pp n=4\nW1 "abcdefghijklmnop"\nW2 "abcdefghijklmnop"', 40]];
    const badH = cases.filter(([src, u]) => dif(src, u));
    ok(!badH.length, `By hand draws what the template draws (${badH.map(([s2, u]) => `${JSON.stringify(s2)} at ${u}: ${dif(s2, u)}`).join('; ')})`);
    const line = (src, name) => ex(src).split('\n').find((x) => new RegExp(`name=${name}\\b`).test(x));
    ok(!/ side=/.test(line('gt\nW1 mom=q momside=left', 'W1')) && !/dist=/.test(line('gt\nin-leg ""', 'in-leg')) && !/pos=/.test(line('t-channel in1=""', 'in1-leg'))
      && !/arrowpos=/.test(line('gt\nouter photon', 'outer')) && !/ color=| w=| h=/.test(ex('box pp').split('\n')[0]) && !/dir=up/.test(line('debye-waller', 'F'))
      && !/pos=/.test(ex('debye-waller vertexLabel=""').split('\n')[0]) && /mompos=|pos=/.test(line('trion\nW3 mom=q', 'W3')),
      'By hand leaves out what places nothing: a side beside momside=, dist= and pos= without a label, arrowpos= without an arrow, a shape\'s own size and colour, a loop\'s dir=up');
  }
  const inLeg = (src) => term(src).edges.find((x) => x.name === 'in-leg').from.at[0];
  ok(inLeg('gw vertical gamma="\\Gamma" vertex=disk') === inLeg('gw vertical gamma="\\Gamma"') && inLeg('gw vertical gamma="\\Gamma" vertex=current') === inLeg('gw vertical gamma="\\Gamma"'),
    'gw vertical gamma=: the in-leg, which runs into Γ, does not depend on vertex=');
  ok(term('fock inner=chi').title.includes('response function') && term('fan-migdal inner=bubble').title.includes('bubble'), 'the title names the inner diagram, lying down too');
  // standing up, Σ = GWΓ: the triangle at the foot, where the electron enters, W straight up from its tip
  const gs = term('gw vertical gamma="\\Gamma"'), gsW = gs.edges.find((x) => x.name === 'W'), gsL = term('gw vertical gamma="\\Gamma" dir=left');
  ok(!e('gw vertical gamma="\\Gamma"') && gs.vertex('in').shape === 'triangle' && gs.vertex('out').y > 2 && gsW.style === 'screened' && gsW.from.at?.[0] === 0 && !gsW.opts.bend
    && gsL.edges.find((x) => x.name === 'in-leg').from.at[0] > 0, 'gw vertical gamma=: Γ at the foot, W straight up from its tip; dir=left mirrors it');
  ok(/no room for W above the triangle: give it 1\.5 at least/.test(e('gw vertical gamma="\\Gamma" height=1.2')) && !e('gw vertical gamma="\\Gamma" height=1.5'), 'gw vertical gamma=: the minimum height the error asks for is accepted');
  // dressed: the line drawn and its label agree
  const phon = (src) => term(src).edges.filter((x) => x.style === 'phonon');
  ok(phon('fan-migdal vertical dressed').every((x) => x.opts.dressed && x.opts.label === 'F'), 'fan-migdal vertical dressed: the dressed phonon F');
  ok(phon('fan-migdal vertical dressed inner=chi').every((x) => !x.opts.dressed && x.opts.label === 'F^0') && phon('fan-migdal dressed inner=chi').every((x) => !x.opts.dressed && x.opts.label === 'F^0'),
    'around an inner diagram the phonon pieces stay F^0 (F holds every Π), standing or lying');
  const el = (src) => term(src).edges.find((x) => x.style === 'fermion' && x.opts.label && !x.opts.below);
  ok(['fock vertical dressed', 'fock dressed', 'hartree dressed'].every((s2) => el(s2).opts.dressed && el(s2).opts.label === 'G'), 'fock and hartree dressed: a double line labelled G');
  ok(el('fock vertical').opts.label === 'G^0' && el('fock G=H dressed').opts.label === 'H', "G^0 stays for a bare line, and a G the author gives is kept");
  ok(term('fock vertex=current').vertex('a').shape === 'current' && term('fock line=hole').edges.some((x) => x.style === 'hole'), 'fock lying down takes vertex= and line=');
  ok(term('fan-migdal vertical inner=bubble vertex=eph').vertex('c').shape === 'eph' && term('fock vertical inner=chi vertex=disk').vertex('c').shape === 'dot', 'c and d take the coupling of a and b when it is a dot kind');
  const rungs = term('fock vertical inner=bubble ladder=2');
  ok(rungs.vertex('l2').y - rungs.vertex('l1').y > 0.9, 'the rungs inside a standing bubble are spaced as lying down');
  ok(!e('fock vertical inner=bubble ladder=2 height=3.65') && /room/.test(e('fock vertical inner=bubble ladder=2 height=3.6')), 'the minimum height the error asks for is accepted');
  ok(/height= needs vertical/.test(e('fock height=3')) && /height= needs vertical/.test(e('gw height=3')) && /ladder= needs inner=bubble/.test(e('fock vertical ladder=2'))
    && /rungLabel= needs inner=bubble/.test(e('fock vertical inner=chi rungLabel=W')) && /chi=, vtop= need inner=/.test(e('fock vertical chi=x vtop=y')) && /above 0/.test(e('fock vertical height=-1')),
    'standing-only options are errors where they would do nothing');
  ok(term('gw legLabel=n').edges.filter((x) => x.opts.label === 'n').length === 2 && term('fan-migdal legLabel=n').edges.filter((x) => x.opts.label === 'n').length === 2
    && term('gw gamma="\\Gamma" legLabel=n').edges.filter((x) => x.opts.label === 'n').length === 2, 'legLabel labels the legs lying down too');
  ok(term('rpa n=1 ladder=1').title === 'RPA chain of 1 bubble with 1 ladder rung' && term('bubble ladder=2.4').title === 'polarization bubble with 2 ladder rungs'
    && /bubble with 1 rung in/.test(term('fock vertical inner=bubble ladder=1').title) && /response function inside the interaction/.test(term('fock vertical inner=chi').title), 'titles count what is drawn');
}

// ---- arrows mark fermions: phonon, photon and interaction lines carry none ----
{
  const e = (src) => render(src).errors;
  const no = (src) => e(src).some((x) => /carries no arrow/.test(x.message));
  const two = 'a at 0,0; b at 2,0\n';
  ok(e(two + 'a -> b coulomb').some((x) => x.line === 2 && /a coulomb line carries no arrow/.test(x.message) && /mom=/.test(x.message)), 'an arrow on a Coulomb line is an error, on its line, pointing to mom=');
  ok(['a <- b photon', 'a -> b screened', 'a -> b phonon dressed', 'a -> b gluon', 'a -> b impurity', 'a -> b interaction', 'a -> b field'].every((l) => no(two + l)), 'photons, W, dressed phonons, gluons, impurity lines and aliases take no arrow');
  ok(no('style D = photon\n' + two + 'a -> b D') && no(two + 'leg a left phonon in'), "a style's base counts, and so does a leg's in or out");
  ok(['a -> b fermion', 'a <- b hole', 'a -> b ghost', 'a -> b scalar', 'a -> b boson', 'a -> b plain', 'a -- b phonon', 'a -- b photon mom="q"', 'leg a left phonon'].every((l) => !e(two + l).length), 'fermions, ghosts and charged lines keep their arrows; undirected lines and momentum arrows are fine');
  // every template, with its example and each of its flags, draws no arrow on a boson line
  const { TEMPLATES } = await import('../src/index.js');
  const bad = [];
  for (const [name, spec] of Object.entries(TEMPLATES)) {
    for (const src of [name, spec.example, ...Object.keys(spec.flags || {}).map((f) => `${name} ${f}`)]) if (no(src)) bad.push(src);
  }
  for (const src of ['fock vertical', 'fock vertical inner=chi', 'fock vertical inner=bubble ladder=2', 'gw vertical', 'fan-migdal vertical dressed', 'fan-migdal vertical inner=bubble dir=left',
    'fock mom=q', 'gw gamma="\\Gamma" mom=q momdir=back', 'fan-migdal vertical inner=chi mom=q momside=out', 'fock vertical inner=bubble mom=q dir=left']) if (no(src)) bad.push(src);
  ok(!bad.length, `no template puts an arrow on a boson line (${bad.join('; ')})`);
  ok(EXAMPLES.every((ex) => !no(ex.source)), 'no example does');
}

// ---- particle physics: time left to right, a fermion's arrow along the particle, an antiparticle's back ----
{
  const { expand } = await import('../src/index.js');
  const s = expand('s-channel');
  ok(/^\(-1\.1, 0\.85\) -> in fermion above name=in1-leg "e\^-"$/m.test(s) && /^in -> \(-1\.1, -0\.85\) fermion below name=in2-leg "e\^\+"$/m.test(s) && /^\(3\.1, -0\.85\) -> out fermion below name=out2-leg "\\mu\^\+"$/m.test(s), 's-channel: the electron comes in towards its vertex, the positron points back out, the outgoing antimuon points in');
  ok(/^in -- out photon name=prop "\\gamma"$/m.test(s) && /^in -- out scalar name=prop "H"$/m.test(expand('s-channel prop=scalar label=H')), 'the propagator carries no arrow unless it is a fermion');
  ok(/^b -> \(-1\.1, -1\.3\)/m.test(expand('t-channel anti')) && /^\(-1\.1, -1\.3\) -> b/m.test(expand('t-channel')), 'anti turns the lower line of the t channel round');
  ok(['u-channel', 'compton crossed', 'annihilation crossed'].every((x) => / over /.test(expand(x))) && !/ over /.test(expand('t-channel')), 'crossed lines pass over each other');
  ok(/^a -> b fermion name=prop$/m.test(expand('annihilation')) && /^b -> \(-1\.1, -1\.3\) fermion/m.test(expand('annihilation')), 'annihilation: the electron runs down the exchanged line and leaves as the positron, back in time');
  ok(/^in1 at \(-1\.3, 0\.78\)$/m.test(expand('triangle-loop fusion')) && /^out -- \(1\.2, 0\) scalar above name=out-leg "H"$/m.test(expand('triangle-loop fusion')), 'fusion mirrors the triangle: the pair comes in on the left, the Higgs leaves on the right');
  ok(!render('s-channel in1="" in2=""').errors.length && !render('u-channel out1="" out2=""').errors.length && !render('compton label=""').errors.length, 'a leg without a label is given no above, below or side');
}

// ---- the momentum through the interaction: mom= beside it, towards the vertex where the electron enters ----
{
  const term = (src) => parse(src).items[0].term;
  const e = (src) => render(src).errors.map((x) => x.message).join(' | ');
  // which way each interaction's momentum arrow runs, along its written direction or back
  const way = (src) => term(src).edges.filter((x) => x.style !== 'fermion').map((x) => (!x.opts.mom ? '-' : x.opts.momdir === 'back' ? 'back' : 'fwd')).join(' ');
  ok(way('fock mom=q') === 'back' && way('gw mom=q') === 'back' && way('fan-migdal mom=q') === 'back', 'lying down, the arrow runs back along a -> b, to a, where the electron enters (k+q on the inner line)');
  ok(way('fock mom=q dir=left') === 'fwd' && way('gw mom=q dir=left') === 'fwd' && way('fan-migdal mom=q dir=left') === 'fwd', 'dir=left: to b, where the electron enters then');
  ok(way('fock mom=q momdir=back') === 'fwd' && way('fock mom=q dir=left momdir=back') === 'back', 'momdir=back turns it round (k−q)');
  ok(way('gw gamma="\\Gamma" mom=q') === 'back' && way('gw gamma="\\Gamma" mom=q dir=left') === 'back', 'GWΓ: to the triangle, mirrored or not');
  ok(way('fock vertical mom=q') === 'back' && way('fock vertical mom=q dir=left') === 'fwd' && way('gw vertical mom=q') === 'back' && way('fan-migdal vertical inner=bubble mom=q') === 'back back',
    'standing up: down to a, up to b with dir=left, and through both pieces around an inner diagram');
  ok(term('fock vertical inner=chi mom=Q momtop="Q+G"').edges.filter((x) => x.style === 'coulomb').map((x) => x.opts.mom).join() === 'Q,Q+G'
    && term('fock vertical inner=chi mom=Q').edges.filter((x) => x.style === 'coulomb').every((x) => x.opts.mom === 'Q'), 'momtop= labels the upper piece, which carries mom= otherwise');
  ok(['fock', 'gw', 'fan-migdal vertical', 'gw gamma="\\Gamma"'].every((s) => term(s).edges.every((x) => !x.opts.mom)), 'no mom=, no momentum arrow');
  // inside (opposite the label) by default; momside=out swaps arrow and label
  const opt = (src) => term(src).edges.find((x) => x.style !== 'fermion' && x.opts.mom).opts;
  ok(opt('fock mom=q').momside == null && opt('fock mom=q').side == null && opt('fock mom=q momside=in').momside === 'right', 'the arrow sits inside by default, and momside=in keeps it there');
  ok(opt('fock mom=q momside=out').momside === 'left' && opt('fock mom=q momside=out').side === 'in', 'momside=out on an arc: the arrow outside, the label inside');
  const so = opt('fock vertical mom=q momside=out');
  ok(so.momside === 'left' && so.side == null && so.pos === 0.3 && so.mompos === 0.7 && opt('gw vertical mom=q momside=out W=""').mompos == null,
    'momside=out standing up: the label stays outside, low on the line, and the arrow goes above it (with no label, the arrow keeps the middle)');
  ok(term('fock vertical inner=chi mom=q momside=out').edges.filter((x) => x.style === 'coulomb').map((x) => `${x.opts.pos}/${x.opts.mompos}`).join(' ') === '0.25/0.7 0.75/0.3',
    'around an inner diagram, each label near a or b and each arrow near the inner diagram');
  // standing up, the interaction is longer with mom=, so that the arrow clears the electron, and the label with momside=out
  const tall = (src) => { const t = term(src); return +(t.vertex('b').y - t.vertex('a').y).toFixed(3); };
  ok(tall('fock vertical') === 2.2 && tall('fock vertical mom=q') === 2.8 && tall('fock vertical inner=chi') === 3.2 && tall('fock vertical inner=chi mom=q') === 4.3
    && tall('fock vertical inner=chi mom=q momside=out') === 4.6 && tall('fock vertical inner=chi mom=q height=4.5') === 4.5 && tall('fock mom=q') === 0, 'mom= lengthens a standing interaction, unless height= says otherwise');
  ok(/momentum arrow beside it: give it 4.1 at least/.test(e('fock vertical inner=chi mom=q height=3.9')) && !e('fock vertical inner=chi mom=q height=4.1')
    && /give it 2.6 at least/.test(e('gw vertical mom=q height=2.5')) && !e('gw vertical height=2') && !e('fock vertical inner=chi height=2.2'), 'a height too short for the momentum arrow is an error, and only with mom=');
  // that room is for an arrow and a label of fixed size in px: below 40 px per unit it takes more units
  const tallAt = (src, unit) => { const t = parse(src, { unit }).items[0].term; return +(t.vertex('b').y - t.vertex('a').y).toFixed(3); };
  ok(tall('unit 30\nfock vertical mom=q') === 3.73 && tallAt('fock vertical mom=q', 30) === 3.73 && tallAt('fock vertical mom=q', 48) === 2.8 && tallAt('fock vertical', 30) === 2.2,
    'the momentum room grows by 40/unit below 40 px, from the block or the site, and only with mom=');
  ok(/give it 3.47 at least/.test(e('unit 30\ngw vertical mom=q height=3.4')) && !e('unit 30\ngw vertical mom=q height=3.47'), 'and so does the shortest height it accepts');
  // the label keeps clear of the arrowhead whatever the font: it is anchored at its near edge, beside a line that runs up the page
  const momText = (src) => (render(src).svg.match(/<text class="feyn-lab" x="(-?[\d.]+)" y="[^"]*" font-size="12.5"( text-anchor="(\w+)")?/) || []).slice(1);
  const [xin, , ain] = momText('fock vertical mom=q'), [xout, , aout] = momText('fock vertical mom=q momside=out');
  ok(ain == null && +xin > 12 && aout === 'end' && +xout < -12, 'the momentum label starts at its edge nearest the line, at least 12 px from it');
  // a line's own momentum arrow: mompos= moves it along the line, and it stays an arrow on a short line
  ok(term('(0,0) -- (0,2) photon mom=q mompos=0.8').edges[0].opts.mompos === 0.8 && /mompos=2: .*fraction along the line/.test(e('(0,0) -- (0,2) photon mom=q mompos=2')), 'mompos= is a fraction along the line');
  const shaft = (src) => { const d = render(src).svg.match(/<path d="([^"]+)" style="stroke:var\(--feyn-muted[^;]*;stroke-width:1\.2;fill:none"/)[1]; const n = d.match(/-?[\d.]+/g).map(Number); return Math.hypot(n[n.length - 2] - n[0], n[n.length - 1] - n[1]); };
  ok(shaft('(0,0) -- (0,0.5) photon mom=q') > 12, 'on a line 20 px long the arrow is no mere arrowhead');
  // on a loop the arrow goes outside: on top with no label or one inside, a sixth of the way round from one outside
  const grey = (src) => { const d = render(src).svg.match(/<path d="([^"]+)" style="stroke:var\(--feyn-muted[^;]*;stroke-width:1\.2;fill:none"/)[1]; const n = d.match(/-?[\d.]+/g).map(Number); return n.reduce((acc, v, i) => (i % 2 ? acc : [...acc, [v, n[i + 1]]]), []); };
  const loopAt = (lab) => grey(`a at (0,0)\na -- a photon loop size=1.2 ${lab} mom=q`), r0 = (p) => Math.hypot(p[0], p[1] + 24);
  const onTop = loopAt(''), beside = loopAt('"\\gamma"'), insideLab = loopAt('side=in "\\gamma"');
  ok(onTop.every((p) => r0(p) > 28) && insideLab.every((p) => r0(p) > 28) && beside.every((p) => r0(p) > 28), 'on a loop the momentum arrow runs outside it');
  ok(Math.abs(onTop[6][0]) < 3 && Math.abs(insideLab[6][0]) < 3 && Math.abs(beside[6][0]) > 15, 'on top of the loop, unless an outside label is there');
  // clear of the line's own arrowhead wherever they overlap along the line, and of the line's ends
  const offAt = (src) => { const p = grey(src); return Math.min(...p.map((q) => Math.abs(q[1]))); };
  ok(offAt('a at (0,0); b at (2,0)\na -> b fermion "G" mom=k mompos=0.35') > 9 && offAt('a at (0,0); b at (2,0)\na -> b fermion "G" mom=k mompos=0.85') < 8, 'mompos= beside the arrowhead of the line keeps out of its way');
  ok(Math.min(...grey('(0,0) -- (0,1.5) photon mom=q mompos=0.9').map((q) => -q[1])) >= 0 && Math.max(...grey('(0,0) -- (0,1.5) photon mom=q mompos=0.9').map((q) => -q[1])) <= 60 - 7, 'the arrow keeps clear of the end of the line');
  // moved in from an end of the line rather than cut short or run into the vertex, with its label beside it as drawn
  const span = (src) => { const p = grey(src); return { x0: Math.min(...p.map((q) => q[0])), x1: Math.max(...p.map((q) => q[0])) }; };
  const nearEnd = span('a at (0,0); b at (5,0)\na -> b fermion "G" mom=q mompos=0.95'), atEnd = span('a at (0,0); b at (5,0)\na -> b fermion "G" mom=q mompos=1');
  ok(nearEnd.x1 <= 191 && nearEnd.x1 - nearEnd.x0 > 12 && atEnd.x1 <= 191 && atEnd.x1 - atEnd.x0 > 12, 'near an end the arrow keeps 9 px off the vertex, and its length');
  const lab9 = +render('a at (0,0); b at (2,0)\na -> b fermion "G" mom=q mompos=0.05').svg.match(/<text class="feyn-lab" x="(-?[\d.]+)" y="[^"]*" font-size="12.5"/)[1], sp9 = span('a at (0,0); b at (2,0)\na -> b fermion "G" mom=q mompos=0.05');
  ok(lab9 > sp9.x0 && lab9 < sp9.x1 && sp9.x0 >= 8.9, 'and its label goes beside the arrow as drawn');
  const long = span('a at (0,0); b at (12,0)\na -> b fermion "G" mom=k');
  ok(Math.abs(long.x1 - long.x0 - 27) < 3, 'on a long line the arrow keeps its 30 px');
  // a loop's arrow goes outside whatever side= puts its label on, and keeps to the far half of the loop
  const loopR = (src, R, cy) => grey(src).every((p) => Math.hypot(p[0], p[1] - cy) > R + 3);
  ok(loopR('a at (0,0)\na -- a photon loop size=1 side=right "\\gamma" mom=q', 20, -20) && loopR('a at (0,0)\na -- a photon loop size=1 cw side=left "\\gamma" mom=q', 20, -20), 'side=left|right on a loop still puts the arrow outside');
  ok(grey('a at (0,0)\na -- a photon loop size=1.2 side=in pos=0.2 "\\gamma" mom=q').every((p) => p[1] < -12), 'a label moved down the loop does not drag the arrow down to its vertex');
  // the line's arrowhead, moved by a line passing over it, still pushes the momentum arrow out
  ok(offAt('a at (0,0); b at (4,0)\na -> b fermion "G" mom=k mompos=0.125\n(2,1) -- (2,-1) photon over') > 9, 'an arrowhead moved by a line passing over pushes the momentum arrow out');
  // the shortest height the error asks for is accepted, at any unit
  const hint = (src) => +(e(src).match(/give it ([\d.]+) at least/) || [])[1];
  const h30 = hint('unit 30\nfock vertical inner=bubble ladder=1 mom=q height=5'), h20 = hint('unit 20\nfock vertical inner=bubble ladder=1 height=1');
  ok(h30 > 5 && !e(`unit 30\nfock vertical inner=bubble ladder=1 mom=q height=${h30}`) && h20 > 1 && !e(`unit 20\nfock vertical inner=bubble ladder=1 height=${h20}`), 'the height the error suggests is accepted, with mom= and without');
  // lying down, the default width grows below 40 px per unit too, with mom= only
  const wAt = (src, unit) => parse(src, { unit }).items[0].term.vertex('b').x;
  ok(wAt('fock mom=q', 30) === 3.73 && wAt('fock', 30) === 2.8 && wAt('fan-migdal mom=q width=3', 30) === 3 && wAt('fock mom=q width=2.8', 30) === 2.8 && wAt('gw mom=q', 40) === 2.8, 'lying down, the default width keeps its size in px with mom=, and a width= given is kept');
  // drawn: the head of the grey arrow, where it is and which way it points (0 = right, 90 = down the page)
  const head = (src) => { const m = render(src).svg.match(/translate\((-?[\d.]+) (-?[\d.]+)\) rotate\((-?[\d.]+)\) scale\(0\.8\)/); return m ? { x: +m[1], y: +m[2], ang: +m[3] } : null; };
  const st = head('fock vertical mom=q'), stL = head('fock vertical mom=q dir=left'), stO = head('fock vertical mom=q momside=out');
  ok(head('(0,0) -- (0,2) photon mom=q mompos=0.8').y < head('(0,0) -- (0,2) photon mom=q').y - 15, 'mompos=0.8 moves the arrow up a line written upwards');
  ok(st && st.x > 0 && st.ang === 90 && stL.ang === -90 && stO.x < 0 && stO.ang === 90, 'standing up: the arrow right of v and pointing down to a, up to b with dir=left; momside=out puts it left');
  const ly = head('fock mom=q'), lyL = head('fock mom=q dir=left'), lyO = head('fock mom=q momside=out'), top = -0.45 * 2.8 * 40;
  ok(ly && ly.y > top && ly.x < 56 && Math.abs(ly.ang) > 135 && lyL.x > 56 && Math.abs(lyL.ang) < 45 && lyO.y < top, 'lying down: under the arc, pointing back to a (to b with dir=left); momside=out puts it above');
  // errors
  ok(/momdir=sideways: .*momdir=back turns it round/.test(e('fock mom=q momdir=sideways')) && /momside=up: .*\bin\b.*\bout\b/.test(e('fock mom=q momside=up')), 'momdir= and momside= are checked');
  ok(/momdir= needs mom=/.test(e('fock momdir=back')) && /momside= needs mom=/.test(e('gw momside=out')) && /momtop= needs mom=/.test(e('fock vertical inner=chi momtop=x'))
    && /momdir=, momside= need mom=/.test(e('fan-migdal momdir=back momside=out')), 'momdir, momside and momtop need mom=');
  ok(/momtop= needs inner=/.test(e('fock momtop=x')) && /momtop= needs inner=/.test(e('fock vertical momtop=x')) && /unknown option "momtop"/.test(e('gw momtop=x')), 'momtop= needs an interaction in two pieces');
  ok(/momdir=forward: .*momdir=back turns it round/.test(e('(0,0) -- (2,0) phonon mom=q momdir=forward')) && !e('(0,0) -- (2,0) phonon mom=q momdir=back'), "a line's momdir= is back, or left out");
}

// ---- lens extents, label reach, stacked scripts, the | gap ----
{
  const vb = (src) => render(src).svg.match(/viewBox="([^"]*)"/)[1];
  ok(vb('a at 0,0 lens dir=right w=2 h=0.6') === '-46 -18 92 36' && vb('a at 0,0 lens w=0.6 h=2') === '-18 -46 36 92', 'a lens is w wide and h high on the page, lying or standing');
  ok(vb('a at 0,0 lens w=2 h=1') === '-26 -26 52 52', 'a lens is never thicker than it is long');
  const sh = { kind: 'lens', x: 0, y: 0, horiz: false, w: 32, h: 56 }, d = Math.SQRT1_2;
  ok(Math.abs(G.lensReach(sh, 1, 0) - 16) < 0.01 && Math.abs(G.lensReach(sh, 0, 1) - 28) < 0.01 && G.lensReach(sh, d, d) < (16 + 28) * d - 5, 'a lens reaches less far diagonally than its box');
  const { measureRuns, labelSVG, labelText } = await import('../src/text.js');
  const w = (L) => measureRuns(parseLabel(L), 14).w;
  ok(Math.abs(w('G^0_{ab}') - w('G_{ab}')) < 1e-9 && Math.abs(w('G_{ab}^{0}') - w('G_{ab}')) < 1e-9 && Math.abs(w("G'_z") - w('G_z')) < 1e-9 && Math.abs(w("G'_{\\,}") - w("G'")) < 1e-9, 'a subscript and a superscript (or prime) stack: the wider sets the width');
  ok(/dx="-7.17"/.test(labelSVG(parseLabel('\\rho^*_{nk}'), 0, 0, { color: 'x' })) && /dx="-3.94"/.test(labelSVG(parseLabel("G'_z"), 0, 0, { color: 'x' })), 'the subscript moves back under the superscript or prime');
  const svgOf = (L) => labelSVG(parseLabel(L), 0, 0, { color: 'x' });
  ok(svgOf("G'") === svgOf('G^{\\prime}') && svgOf("G''_z") === svgOf('G^{\\prime\\prime}_z') && w("k'") === w('k^{\\prime}'), "' is TeX's ^{\\prime}: a raised prime at script size, not a full-size one on the baseline (KaTeX_Main's sits low)");
  ok(/<tspan dy="-4.03" font-size="7.26" font-style="normal">′<\/tspan>/.test(svgOf("\\delta_{kk'}")) && labelText("\\delta_{kk'}") === 'δ sub kk′', 'a prime inside a script is raised over that script, a size smaller');
  ok(measureRuns(parseLabel('spin'), 14).top === -0.66 * 14 && measureRuns(parseLabel('\\mathbf{q}'), 14).top === -0.47 * 14, 'the dots of i and j count, bold does not make a letter tall');
  const eq = render('fock\n| gw').html;
  ok(eq.includes('word-spacing:28px') && !eq.includes('8px 0 8px 28px'), 'the | gap is a space that a line break swallows');
}

// ---- friendlier parser messages, expand's values and title ----
{
  const e = (src) => render(src).errors.map((x) => x.message).join(' | ');
  ok(/no vertex or line "c" here; did you mean .*the lines: in-leg, out-leg, G, v\)$/.test(e('fock\nc "x" pos=below')) && /no vertex "c" here; did you mean a\?/.test(e('a at 0,0\nc "x"')) && /an anchor of a vertex/.test(e('fock\na.nw "x"')), 'a label for a name that is not a vertex says so');
  ok(/did you mean pos=below/.test(e('a at 0,0 "x" pos=bellow')) && !e('a at 0,0 "x" pos=30') && !e('a at 0,0 "x" pos=center') && /did you mean pos=below/.test(e('fock\na pos=bellow')), 'pos= is checked, in both statements');
  ok(/one label/.test(e('a at 0,0 "x" "y"')) && /one label/.test(e('fock\na "x" label=y')), 'a vertex takes one label');
  ok(/style "I": marker=x/.test(e('style I = impurity marker=x\na at 0,0; b at 1,0\na -- b I')), 'style values are checked like a line\'s');
  ok(/replace it, shape and label included/.test(e('fock\na wobble')), 'the hint for an existing vertex says that at x,y replaces it');
  const { expand } = await import('../src/index.js');
  ok(expand('(0,0) -- (2,0) phonon mom="0"').includes('mom="0"') && expand('(0,0) -- (2,0) phonon mom="true"').includes('mom="true"'), 'text that reads like a number or a boolean stays quoted');
  ok(/^title "My GW"$/m.test(expand('title "My GW"\ngw')) && !/^title/m.test(expand('gw')), "the author's title is kept, a template's is not");
  const site = expand('gw\nb -- (3,1) D', { styles: { D: 'photon' } });
  ok(site.includes('out -- (3, 1) D') && !site.includes('style D'), "the site's styles are known to expand and left to the site");
  ok(expand('style D = photon dressed\ngw\nb -- (3,1) D').startsWith('style D = photon dressed'), "the block's own styles are written out");
}

// ---- remark: source shows the block, and By hand when it uses a template ----
{
  const { remarkFeynman } = await import('../remark/index.js');
  const run = (meta, value, opts = {}) => { const tree = { type: 'root', children: [{ type: 'code', lang: 'feynman', meta, value }] }; remarkFeynman({ quiet: true, ...opts })(tree, { message() {}, fail() {} }); return tree.children; };
  const copyOf = (meta, opts) => run(meta, 'fock', opts)[0].attributes.filter((a) => a.name === 'copy').map((a) => a.value);
  ok(!copyOf('').length && JSON.stringify(copyOf('', { copy: true })) === '[null]' && JSON.stringify(copyOf('copy')) === '[null]'
    && JSON.stringify(copyOf('copy=false', { copy: true })) === '["false"]' && !copyOf('caption="copy this"').length,
    'copy: off by default; the option or a bare word turns it on, a fence\'s copy=false wins, a quoted copy is a caption');
  const rc = await readFile(new URL('../react/copy.js', import.meta.url), 'utf8'), ri = await readFile(new URL('../react/index.js', import.meta.url), 'utf8');
  ok(rc.startsWith("'use client';") && !/^'use client'/.test(ri) && /copy = false/.test(ri), 'the copy button is the one client component, and off unless asked for');
  const k = run('source', 'fock');
  const tabs = k[1], [list, tpl, hand] = tabs?.children ?? [];
  ok(k.length === 2 && k[0].name === 'Feynman' && tabs.name === 'CodeBlockTabs' && tabs.data?._code_tab_visited
    && tabs.attributes.some((a) => a.name === 'defaultValue' && a.value === 'Template') && !tabs.attributes.some((a) => a.name === 'groupId'),
    'source: the diagram, then a finished CodeBlockTabs element of its own (no tab group)');
  ok(list.name === 'CodeBlockTabsList' && list.children.map((t) => t.name + ':' + t.attributes[0].value + ':' + t.children[0].value).join() === 'CodeBlockTabsTrigger:Template:Template,CodeBlockTabsTrigger:By hand:By hand',
    'the tab list has a Template and a By hand trigger');
  ok(tpl.name === 'CodeBlockTab' && tpl.attributes[0].value === 'Template' && tpl.children[0].value === '```feynman\nfock\n```'
    && hand.attributes[0].value === 'By hand' && hand.children[0].type === 'code' && hand.children[0].value.includes('in at (0, 0)'), 'the tabs hold the block as written and the block by hand');
  const h = run('source', 'a at 0,0; b at 1,0\na -> b fermion');
  ok(h.length === 2 && h[1].type === 'code' && !h[1].meta && h[1].value.includes('a -> b'), 'a block written by hand: one source block, no tabs');
  ok(run('caption="the source term"', 'fock').length === 1 && run(null, 'fock', { source: true }).length === 2, 'source inside a quoted value does not count; the option turns it on for every block');
  const u30 = run('source unit=30', 'fock vertical mom=q');
  ok(/^out at \(0, 3\.73\)$/m.test(u30[1].children[2].children[0].value) && u30[0].attributes.some((a) => a.name === 'unit' && a.value === '30'), "the fence's unit= reaches the component and the By hand tab");
  ok(/^out at \(0, 3\.73\)$/m.test(run('source', 'fock vertical mom=q', { unit: 30 })[1].children[2].children[0].value), "the site's unit (the remark option) reaches the By hand tab when the fence has none");
  const unitAttr = (meta, opts) => run(meta, 'fock vertical mom=q', opts)[0].attributes.filter((x) => x.name === 'unit').map((x) => x.value).join();
  ok(unitAttr('unit=30 unit=abc') === '30' && unitAttr('unit=abc') === '' && unitAttr('unit=36 unit=30') === '30' && /^out at \(0, 3\.73\)$/m.test(run('source unit=abc', 'fock vertical mom=q', { unit: 30 })[1].children[2].children[0].value),
    "the component gets the fence's last unit= that is a positive number, or none, so that it draws at the unit checked");
  const said = (meta, value) => { const m = []; remarkFeynman({ quiet: true })({ type: 'root', children: [{ type: 'code', lang: 'feynman', meta, value }] }, { message(x) { m.push(x); }, fail() {} }); return m; };
  ok(['unit=-30', 'unit=Infinity', 'unit=abc'].every((meta) => !said(meta, 'a at 0,0; b at 2,0\na -- b photon bulge=0.8 above "D"').length) && said('unit=30', 'gw vertical mom=q height=3').length === 1,
    "a fence's unit is used as the component uses it: a positive number, else none");
  const site = run('source', 'gw\nb -- (3,1) D', { styles: { D: 'photon' } });
  ok(site[1].name === 'CodeBlockTabs' && /out -- \(3, 1\) D/.test(site[1].children[2].children[0].value) && !/style D/.test(site[1].children[2].children[0].value),
    "the site's styles are known to By hand, and left to the site");
  const msgs = [], tree2 = { type: 'root', children: [{ type: 'code', lang: 'feynman', meta: 'source', value: 'fock\na -- (3,0) wobbly' }] };
  remarkFeynman({ quiet: true })(tree2, { message(m) { msgs.push(m); }, fail() {} });
  ok(msgs.length === 1 && tree2.children.length === 2 && tree2.children[1].type === 'code', 'a block with errors is reported once, and its source shown without a By hand tab');
}

// ---- what the docs writers found: consistency, accessibility, messages ----
{
  const e = (src) => render(src).errors.map((x) => x.message).join(' | ');
  const { expand, renderModel: rm, Term: T } = await import('../src/index.js');
  // a style's dressed is kept inside a template, so the template and its By hand form draw the same
  for (const src of ['style F = phonon dressed\nfan-migdal phonon=F', 'style S = coulomb dressed\nsigma2 boson=S']) {
    const a = render(src, { id: 'x' }).svg.replace(/aria-label="[^"]*"/, ''), b = render(expand(src), { id: 'x' }).svg.replace(/aria-label="[^"]*"/, '');
    ok(a === b && (src.includes('phonon') ? /stroke-width:3\.2/.test(a) : (a.match(/stroke-dasharray/g) || []).length >= 4), `${src.split('\n')[1]}: a style's dressed holds in the template, as By hand draws it`);
  }
  // renderModel takes styles as render() does; render() keeps the default unit for one that is not positive
  const tm = new T(); tm.node('a', 0, 0); tm.node('b', 2, 0); tm.edge('a', 'b', 'D', {});
  ok(!rm(tm, { styles: { D: 'photon' } }).errors.length, 'renderModel takes { D: "photon" } styles');
  ok(render('fock', { unit: -5 }).svg === render('fock').svg && render('fock', { unit: 'abc' }).svg === render('fock').svg, 'a unit that is not a positive number leaves the default');
  // accessible descriptions: TeX read as text, and vertices when there are no lines
  const aria = (src) => (render(src).svg.match(/aria-label="([^"]*)"/) || [])[1];
  ok(!/\\/.test(aria('dyson')) && /G sup 0/.test(aria('dyson')) && aria('a at 0,0 blob "\\Sigma"; b at 2,0 box "K"') === 'blob Σ, box K', 'descriptions read TeX as text, and list the vertices of a diagram without lines');
  // the drafting grid names its vertices on top of everything
  const gsvg = render('fock vertical inner=chi\ngrid').svg;
  ok(gsvg.lastIndexOf('feyn-grid') > gsvg.lastIndexOf('<path d="M0 -'), 'the grid writes the vertex names over the shapes');
  // drawing
  const coils = (render('(0,0) -- (2,0) gluon double').svg.match(/<path d="M[^"]+"/g) || []).slice(0, 2);
  ok(coils.length === 2 && coils[0] !== coils[1], 'a double gluon draws two strands');
  ok(/opacity:0[;"]/.test(render('(0,0) -- (2,0) phonon opacity=0').svg), 'opacity=0 is an opacity');
  const startHead = +render('(0,0) -> (2,0) fermion arrow=start').svg.match(/translate\((-?[\d.]+) /)[1];
  ok(startHead > 0 && startHead < 10, 'arrow=start puts the head inside the line, at its start');
  // messages
  ok(/loop draws a line from a vertex back to itself/.test(e('a at 0,0; b at 2,0\na -- b phonon loop')), 'a loop between two vertices is an error');
  ok(/anchor is start, middle or end/.test(e('text "x" at 0,0 anchor=foo')), "a text's anchor is checked");
  ok(/takes its arrow from in or out/.test(e('a at 0,0\nleg a left arrow=end')) && /leg: unknown word "D"/.test(e('a at 0,0\nleg a left D')), 'a leg rejects arrow= and names an unknown word as a line does');
  ok(/give the line one with mom=/.test(e('(0,0) -- (2,0) phonon momside=left')) && /leg: momside=/.test(e('a at 0,0\nleg a left phonon mompos=0.3')), 'momentum options need mom= on a line too');
  ok(/unknown option "rungs"; did you mean rung\?/.test(e('ladder rungs=3')) && /n expects a number, as in n=/.test(e('ladder n')), 'a template suggests the option meant, and a number option wants a number');
  ok(/unknown template "fok"; did you mean fock\?/.test(e('fok vertical')) && /unknown template "fok"; did you mean fock\?/.test(e('fok mom=q')) && /did you mean ladder\?/.test(e('ladderr')), 'a misspelt template is named, with options or alone');
  ok(parse('\n\nfock').items[0].term.vertex('a').line === 3, "a template's vertices carry the line of its statement");
  const eq = render('a at 0,0\n\ndyson style=D').errors;
  ok(eq.filter((x) => /is not a line style/.test(x.message)).length === 1 && eq.every((x) => x.line === 3), "an equation template's errors carry its line, each message once");
  ok(/write a -- a … loop/.test(e('a at 0,0\nleg a left loop')), 'a loop on a leg names the vertex, not a point the leg invented');
  ok(render('fock\n- hartree').html.includes('−') && !/>-</.test(render('fock\n- hartree').html), 'a - operator is set as a minus');
  ok(parseLabel('\\Uparrow')[0].t === '⇑', '\\Uparrow is ⇑');
  let order = ''; try { expand('a at 0,0\na -> c fermion\nb -- d photon\nwiggle'); } catch (x) { order = x.message; }
  ok(order.indexOf('line 2') < order.indexOf('line 3'), 'expand() lists its errors in the order of the lines');
  ok(parse('bubble width=2.4').items[0].term.vertex('b0').x - parse('bubble width=2.4').items[0].term.vertex('a0').x === 2.4, 'bubble width= sets its width');
}
// ---- remark: line numbers and strict ----
{
  const { remarkFeynman } = await import('../remark/index.js');
  const msgs = [], tree = { type: 'root', children: [{ type: 'code', lang: 'feynman', meta: null, value: '\n\na at 0,0\na -> c fermion', position: { start: { line: 10 } } }] };
  remarkFeynman({ quiet: true })(tree, { message(r, place) { msgs.push(place?.line); }, fail() {} });
  ok(msgs[0] === 14, `blank lines at the top of a block still count for the line reported (got ${msgs[0]})`);
  const seen = []; let threw = false;
  const two = { type: 'root', children: [1, 2].map(() => ({ type: 'code', lang: 'feynman', meta: null, value: 'a at 0,0\na -> c fermion', position: { start: { line: 1 } } })) };
  try { remarkFeynman({ quiet: true, strict: true })(two, { message(r) { seen.push(r); }, fail(r) { threw = r; throw new Error(r); } }); } catch {}
  ok(seen.length === 2 && /1 more/.test(threw), 'strict reports every error, then fails once');
}

// ---- programmatic API ----
{
  const t = new Term();
  t.node('a', 0, 0); t.node('b', 2, 0);
  t.edge('a', 'b', 'fermion', { label: 'G' }).edge('a', 'b', 'phonon', { bend: 0.4 });
  const r = renderModel(t);
  ok(r.errors.length === 0 && r.svg.includes('<path'), 'Term builder renders');
}

// ---- errors carry line numbers ----
{
  const bad = render('a at 0,0\na -> c fermion\nwiggle');
  ok(bad.errors.length === 2, `two errors expected, got ${JSON.stringify(bad.errors)}`);
  ok(bad.errors.some((e) => e.line === 2 && /unknown vertex "c"/.test(e.message)), 'unknown vertex on line 2');
  ok(bad.errors.some((e) => e.line === 3), 'unknown statement on line 3');
  ok(bad.html.includes('feyn-error') && bad.svg === '', 'error box instead of a diagram');
  const opt = render('ladder n=3 wobble=2');
  ok(opt.errors.length === 1 && /unknown option "wobble"/.test(opt.errors[0].message), 'unknown template option is named');
  let threw = false; try { renderSVG('nonsense'); } catch { threw = true; }
  ok(threw, 'renderSVG throws on errors');
  const p = parse('fan-migdal\n= sigma\n+');
  ok(p.errors.some((e) => /operator "\+" has no term/.test(e.message)), 'dangling operator');
}

// ---- init: the edits it makes to a fumadocs site ----
{
  const { addRemarkPlugin, addComponent, EditError } = await import('../cli/edit.js');
  const { init, findFiles, detectPackageManager, installCommand, diff, SPEC } = await import('../cli/init.js');
  const fs = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { spawnSync } = await import('node:child_process');
  const { stripTypeScriptTypes } = await import('node:module');
  const scratch = fs.mkdtempSync(join(tmpdir(), 'feynman-init-'));
  // an edited file must still parse: where Node can strip TypeScript (22.13 and later), node --check reads the result
  let parsed = 0;
  const parses = (code, name) => {
    if (!stripTypeScriptTypes) return true;
    const emit = process.emitWarning;
    process.emitWarning = () => {};
    try {
      const file = join(scratch, `check-${parsed++}.mjs`);
      fs.writeFileSync(file, stripTypeScriptTypes(code));
      const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
      if (r.status !== 0) console.error(name, r.stderr);
      return r.status === 0;
    } catch (e) {
      console.error(name, e.message);
      return false;
    } finally {
      process.emitWarning = emit;
    }
  };
  const refuses = (fn, src, re) => { try { fn(src); return false; } catch (e) { return e instanceof EditError && re.test(e.message); } };

  // the templates of create-fumadocs-app 16 (Next.js; React Router has docs: { async: true, ... })
  const NEXT_SOURCE = `import { llms, loader } from 'fumadocs-core/source';
import { lucideIconsPlugin } from 'fumadocs-core/source/lucide-icons';
import { docsRoute } from './shared';
import { defineDocs } from 'fumadocs-mdx/macro';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';

const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    schema: pageSchema,
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
  meta: {
    schema: metaSchema,
  },
});

// See https://fumadocs.dev/docs/headless/source-api for more info
export const source = loader({
  baseUrl: docsRoute,
  source: docs.toFumadocsSource(),
  plugins: [lucideIconsPlugin()],
});

export const docsLlms = llms(source, {
  renderPage: async (page) => \`# \${page.data.title} (\${page.url})

\${await page.data.getText('processed')}\`,
  // link to the files under \`/llms.mdx\`
  renderUrl: (item) => (/^\\/.*\\.(md|txt)$/.test(item.url) ? \`/llms.mdx\${item.url}\` : item.url),
});
`;
  const nextSource = addRemarkPlugin(NEXT_SOURCE);
  ok(nextSource.changed && nextSource.code === NEXT_SOURCE
    .replace("schema';\n", "schema';\nimport { applyMdxPreset } from 'fumadocs-mdx/config';\nimport { remarkFeynman } from 'fumadocs-feynman/remark';\n")
    .replace('  docs: {\n', '  docs: {\n    mdxOptions: applyMdxPreset({\n      remarkPlugins: (defaults) => [remarkFeynman, ...defaults],\n    }),\n'),
  `init: the Next.js template's lib/source.ts gets the plugin through applyMdxPreset\n${nextSource.code}`);
  ok(parses(nextSource.code, 'lib/source.ts'), 'init: the edited lib/source.ts parses');
  ok(!addRemarkPlugin(nextSource.code).changed, 'init: a second run leaves lib/source.ts as it is');
  const rr = addRemarkPlugin("import { defineDocs } from 'fumadocs-mdx/macro';\n\nexport const docs = defineDocs({\n  dir: 'content/docs',\n  docs: {\n    async: true,\n  },\n});\n");
  ok(rr.code.includes('  docs: {\n    mdxOptions: applyMdxPreset({\n      remarkPlugins: (defaults) => [remarkFeynman, ...defaults],\n    }),\n    async: true,'), 'init: React Router\'s async docs get the plugin too');

  const NEXT_COMPONENTS = `import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    ...components,
  } satisfies MDXComponents;
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
`;
  const comp = addComponent(NEXT_COMPONENTS);
  ok(comp.changed && comp.code === NEXT_COMPONENTS
    .replace("'mdx/types';\n", "'mdx/types';\nimport { Feynman } from 'fumadocs-feynman/react';\n")
    .replace('    ...defaultMdxComponents,\n', '    ...defaultMdxComponents,\n    Feynman,\n'),
  `init: components/mdx.tsx registers Feynman after the default components\n${comp.code}`);
  ok(parses(comp.code, 'components/mdx.tsx') && !addComponent(comp.code).changed, 'init: the edited components/mdx.tsx parses, and a second run leaves it');

  // source.config.ts of fumadocs-mdx 11 to 14: the global MDX options
  const CLASSIC = `import { defineConfig, defineDocs, frontmatterSchema, metaSchema } from 'fumadocs-mdx/config';

export const docs = defineDocs({
  docs: {
    schema: frontmatterSchema,
  },
  meta: {
    schema: metaSchema,
  },
});

export default defineConfig({
  mdxOptions: {
    // MDX options
  },
});
`;
  const classic = addRemarkPlugin(CLASSIC);
  ok(classic.code === CLASSIC
    .replace("config';\n", "config';\nimport { remarkFeynman } from 'fumadocs-feynman/remark';\n")
    .replace('  mdxOptions: {\n', '  mdxOptions: {\n    remarkPlugins: [remarkFeynman],\n'),
  `init: source.config.ts gets the plugin in its global MDX options\n${classic.code}`);
  ok(parses(classic.code, 'source.config.ts'), 'init: the edited source.config.ts parses');
  const cfg = (body) => addRemarkPlugin(`import { defineConfig } from 'fumadocs-mdx/config';\n\nexport default ${body};\n`).code;
  ok(cfg('defineConfig()').includes('defineConfig({\n  mdxOptions: {\n    remarkPlugins: [remarkFeynman],\n  },\n})'), 'init: an empty defineConfig() gets MDX options');
  ok(cfg("defineConfig({ lastModifiedTime: 'git' })").includes("defineConfig({ mdxOptions: { remarkPlugins: [remarkFeynman] }, lastModifiedTime: 'git' })"), 'init: a one-line defineConfig() stays on one line');
  ok(cfg('defineConfig({\n  mdxOptions: {\n    remarkPlugins: [remarkMath],\n  },\n})').includes('remarkPlugins: [remarkFeynman, remarkMath]'), 'init: an existing remarkPlugins array gets the plugin first');
  const own = addRemarkPlugin("import { defineConfig, defineDocs } from 'fumadocs-mdx/config';\n\nexport const docs = defineDocs({\n  docs: {\n    mdxOptions: {\n      remarkPlugins: [remarkMath],\n    },\n  },\n});\n\nexport default defineConfig();\n").code;
  ok(own.includes('remarkPlugins: [remarkFeynman, remarkMath]') && own.includes('defineConfig();'), "init: a collection's own mdxOptions, which replaces the global ones, gets the plugin");

  // fumadocs-mdx 15: existing MDX options, no docs, other shapes
  const macro = (body, head = '') => addRemarkPlugin(`import { defineDocs } from 'fumadocs-mdx/macro';\n${head}\nconst docs = defineDocs(${body});\n`).code;
  const preset = "import { applyMdxPreset } from 'fumadocs-mdx/config';\n";
  const fnForm = macro('{\n  docs: {\n    mdxOptions: applyMdxPreset({ remarkPlugins: (v) => [remarkMath, ...v] }),\n  },\n}', preset);
  ok(fnForm.includes('(v) => [remarkFeynman, remarkMath, ...v]') && fnForm.split('applyMdxPreset }').length === 2, 'init: an applyMdxPreset remarkPlugins function gets the plugin first, and no second import');
  ok(macro('{ docs: { mdxOptions: applyMdxPreset({ rehypePlugins: [x] }) } }', preset).includes('applyMdxPreset({ remarkPlugins: (defaults) => [remarkFeynman, ...defaults], rehypePlugins: [x] })'), 'init: applyMdxPreset without remarkPlugins gets one');
  ok(macro("{ dir: 'content/docs' }").includes("defineDocs({ docs: { mdxOptions: applyMdxPreset({ remarkPlugins: (defaults) => [remarkFeynman, ...defaults] }) }, dir: 'content/docs' })"), 'init: a defineDocs() without docs gets them');
  const noDocs = macro("{\n  dir: 'content/docs',\n}");
  ok(noDocs.includes("defineDocs({\n  docs: {\n    mdxOptions: applyMdxPreset({\n      remarkPlugins: (defaults) => [remarkFeynman, ...defaults],\n    }),\n  },\n  dir: 'content/docs',\n})") && parses(noDocs, 'no docs'), 'init: docs added on lines of their own');
  const tabs = macro("{\n\tdir: 'content/docs',\n\tdocs: {\n\t\tschema: pageSchema,\n\t},\n}");
  ok(tabs.includes('\tdocs: {\n\t\tmdxOptions: applyMdxPreset({\n\t\t\tremarkPlugins: (defaults) => [remarkFeynman, ...defaults],\n\t\t}),\n\t\tschema'), 'init: a file indented with tabs keeps its tabs');
  const dq = addRemarkPlugin('import { defineDocs } from "fumadocs-mdx/macro"\n\nconst docs = defineDocs({ docs: {} })\n').code;
  ok(dq.includes('import { applyMdxPreset } from "fumadocs-mdx/config"\nimport { remarkFeynman } from "fumadocs-feynman/remark"\n'), "init: new imports follow the file's quotes and missing semicolons");
  const crlf = addRemarkPlugin(NEXT_SOURCE.replace(/\n/g, '\r\n')).code;
  ok(!/[^\r]\n/.test(crlf) && crlf.replace(/\r\n/g, '\n') === nextSource.code, 'init: a file with CRLF line ends keeps them');
  const tricky = macro("{ dir: 'x', docs: {} }", "// { a brace in a comment\n/* ) and ( */\nconst re = /[}{]/g, half = 1 / 2;\nconst t = `${'}'} ${ { a: 1 }.a } \\` ${`${'{'}`}`;\n");
  ok(tricky.includes("docs: {\n  mdxOptions: applyMdxPreset({\n    remarkPlugins: (defaults) => [remarkFeynman, ...defaults],\n  }),\n} });") && parses(tricky, 'tricky'), 'init: brackets in comments, strings, template literals and regular expressions do not count');
  ok(!addRemarkPlugin(fs.readFileSync(new URL('../docs/lib/source.ts', import.meta.url), 'utf8')).changed, "init: this site's lib/source.ts, with [remarkFeynman, { copy: true }], is set up already");
  ok(refuses(addRemarkPlugin, "import { defineDocs } from 'fumadocs-mdx/macro';\nconst docs = defineDocs({ docs: { mdxOptions: myOptions } });\n", /mdxOptions is not an object/), 'init: leaves mdxOptions it cannot read alone');
  ok(refuses(addRemarkPlugin, "import { defineDocs } from 'fumadocs-mdx/macro';\nconst docs = defineDocs({ docs: { compiler: 'satteri' } });\n", /satteri/), 'init: leaves the Sätteri compiler alone');
  ok(refuses(addRemarkPlugin, "import { defineConfig } from 'fumadocs-mdx/config';\nexport default defineConfig({ mdxOptions: { remarkPlugins: plugins } });\n", /remarkPlugins is not an array/), 'init: leaves remarkPlugins it cannot read alone');
  ok(refuses(addRemarkPlugin, "import { loader } from 'fumadocs-core/source';\n", /imports neither/), 'init: a file without a fumadocs-mdx config is left alone');

  // other shapes of MDX components
  const OLD = "import defaultMdxComponents from 'fumadocs-ui/mdx';\nimport type { MDXComponents } from 'mdx/types';\n\nexport function getMDXComponents(components?: MDXComponents): MDXComponents {\n  return {\n    ...defaultMdxComponents,\n    ...components,\n  };\n}\n";
  ok(addComponent(OLD).code.includes('    ...defaultMdxComponents,\n    Feynman,\n    ...components,'), 'init: the older mdx-components.tsx');
  const page = (attr) => addComponent(`import defaultMdxComponents from 'fumadocs-ui/mdx';\n\nexport default function Page() {\n  return <MDX components={${attr}} />;\n}\n`).code;
  ok(page('{ ...defaultMdxComponents }').includes('{{ ...defaultMdxComponents, Feynman }}') && page('{ ...defaultMdxComponents, a: link }').includes('{{ ...defaultMdxComponents, Feynman, a: link }}'), 'init: components spread on one line, as older page.tsx files do');
  const jsx = addComponent("import defaultMdxComponents from 'fumadocs-ui/mdx';\nimport { ImageZoom } from 'fumadocs-ui/components/image-zoom';\n\nexport function getMDXComponents(components) {\n  return {\n    ...defaultMdxComponents, // the defaults\n    img: (props) => <ImageZoom {...props} />,\n    Note: () => <p>Don't panic</p>,\n    ...components,\n  };\n}\n").code;
  ok(jsx.includes('    ...defaultMdxComponents, // the defaults\n    Feynman,\n    img:'), 'init: JSX and a comment after the spread');
  ok(addComponent("import defaultMdxComponents from 'fumadocs-ui/mdx';\nexport const components = {\n  ...other,\n  ...defaultMdxComponents\n};\n").code.includes('  ...defaultMdxComponents,\n  Feynman\n};'), 'init: a spread without a trailing comma');
  ok(refuses(addComponent, "import { Callout } from 'fumadocs-ui/components/callout';\n", /no default import/) && refuses(addComponent, "import defaultMdxComponents from 'fumadocs-ui/mdx';\nexport default defaultMdxComponents;\n", /does not spread/), 'init: components it cannot find are left alone');

  // init on a site: finding the files and the package manager, changing the files, and a second run
  const site = join(scratch, 'site');
  const put = (path, text) => { fs.mkdirSync(join(site, path, '..'), { recursive: true }); fs.writeFileSync(join(site, path), text); };
  put('package.json', JSON.stringify({ dependencies: { 'fumadocs-core': '16', 'fumadocs-mdx': '15', 'fumadocs-ui': '16', react: '19' } }));
  put('pnpm-lock.yaml', '');
  put('lib/source.ts', NEXT_SOURCE);
  put('components/mdx.tsx', NEXT_COMPONENTS);
  put('node_modules/x/lib/source.ts', NEXT_SOURCE);
  put('.source/index.ts', NEXT_SOURCE);
  const found = findFiles(site);
  ok(found.configs.length === 1 && found.configs[0].endsWith(join('lib', 'source.ts')) && found.components.length === 1, `init: finds lib/source.ts and components/mdx.tsx, and not node_modules or .source (${JSON.stringify(found)})`);
  ok(detectPackageManager(site).name === 'pnpm' && detectPackageManager(join(site, 'lib'), {}).name === 'pnpm', 'init: the lockfile names the package manager, in the folder or one above');
  const lines = [];
  ok(init({ cwd: site, dryRun: true, out: (l) => lines.push(l) }) === 0 && fs.readFileSync(join(site, 'lib/source.ts'), 'utf8') === NEXT_SOURCE && lines.join('\n').includes('pnpm add github:'), 'init --dry-run shows the install and the changes, and writes nothing');
  ok(init({ cwd: site, install: false, out: () => {} }) === 0 && fs.readFileSync(join(site, 'lib/source.ts'), 'utf8') === nextSource.code && fs.readFileSync(join(site, 'components/mdx.tsx'), 'utf8') === comp.code, 'init changes both files');
  const again = [];
  ok(init({ cwd: site, install: false, out: (l) => again.push(l) }) === 0 && again.filter((l) => /already/.test(l)).length === 2, 'a second init finds both files set up');
  fs.rmSync(join(site, 'components'), { recursive: true });
  const missing = [];
  ok(init({ cwd: site, install: false, out: (l) => missing.push(l) }) === 1 && missing.join('\n').includes('installation#set-up-by-hand'), 'init without a components module says what to do by hand, and fails');
  let notSite = false;
  try { init({ cwd: join(site, 'lib'), out: () => {} }); } catch (e) { notSite = /no package.json/.test(e.message); }
  ok(notSite, 'init outside a site says so');
  const npm12 = installCommand('npm', '12.2.3', SPEC)[1], npm11 = installCommand('npm', '11.0.0', SPEC)[1];
  ok(npm12.includes('--allow-git=root') && !npm11.includes('--allow-git=root') && installCommand('yarn', '4.19.0', SPEC)[1][1] === `fumadocs-feynman@${SPEC}`, 'init: npm 12 allows the git package; Yarn names it');
  ok(diff('a\nb\nc', 'a\nb\nx\nc').some(([op, l]) => op === '+' && l === 'x'), 'init: the diff shows an added line');
  fs.rmSync(scratch, { recursive: true, force: true });
}

// ---- every template's outer vertices: in and out (in1, out1, … for several lines); the earlier names still work ----
{
  const term = (src) => parse(src).items[0].term;
  const V = (src, name) => term(src).vertex(name);
  // the vertices of one parse, so that two names can be compared as one vertex
  const T = (src) => { const t = term(src); return (name) => t.vertex(name); };
  const e = (src) => render(src).errors.map((x) => x.message).join(' | ');
  const left = (src) => V(src, 'in').x < V(src, 'out').x;
  ok(['fan-migdal', 'fock', 'gw', 'sigma2', 'arcs', 'bubble', 'rpa', 'exciton', 's-channel', 'compton', 'gw gamma="\\Gamma"', 'bubble gamma="\\Gamma"'].every(left), 'in is left of out: time runs from left to right');
  ok(['fan-migdal dir=left', 'fock dir=left', 'gw dir=left', 'sigma2 dir=left', 'arcs dir=left', 'gw gamma="\\Gamma" dir=left'].every((src) => !left(src)), 'dir=left turns the particle round: in is on the right');
  ok(V('fock vertical', 'in').y < V('fock vertical', 'out').y && V('fock vertical dir=left', 'in').y > V('fock vertical dir=left', 'out').y, 'standing up, in is at the bottom, or at the top with dir=left');
  ok(V('gw gamma="\\Gamma"', 'in').shape === 'triangle' && V('bubble gamma="\\Gamma"', 'out').shape === 'triangle', 'with gamma=, the electron enters GW through Γ, and Γ closes the bubble');
  const l1 = T('ladder n=1');
  ok(V('ladder', 'in1').y > V('ladder', 'in2').y && V('ladder', 'in1').x < V('ladder', 'out1').x && l1('out1') === l1('in1'), 'ladders: in1 and in2 on the left, numbered from the top; one rung is in and out at once');
  const vc = T('vertex-correction'), vc2 = T('vertex-correction n=2');
  ok(vc('in') === vc('v') && vc2('out1') === vc2('A2') && vc('out2') === vc('B'), 'vertex-correction: in where the external line arrives, out1 and out2 past the last rung');
  const nb = term('nbody lines="e h e" rungs="12 23"');
  ok(nb.vertex('in1').x === nb.vertex('out1').x && nb.vertex('in2').x < nb.vertex('out2').x && nb.vertex('in3') && nb.vertex('in1').y > nb.vertex('in3').y, 'nbody: in and out per line, numbered from the top; a line with one vertex has it as both');
  ok(['sigma', 'debye-waller', 'hartree'].every((src) => { const f = T(src); return f('in') && f('in') === f('out'); }), 'one vertex where the particle comes in and goes out: in and out both name it');
  const gt = T('gt'), gl = T('gt ladder'), gb = T('gt box n=1');
  ok(gt('in') === gt('D') && gt('out') === gt('A') && gl('in') === gl('b3') && gb('out') === gb('b1') && !V('gt box', 'in'), 'gt keeps the paper names; in and out where the electron’s ends are vertices');
  ok(['t-channel', 'u-channel', 'annihilation'].every((src) => { const f = T(src); return f('in1') === f('a') && f('out1') === f('a') && f('in2') === f('b') && f('out2') === f('b'); }), 'exchange diagrams: a is in1 and out1, b is in2 and out2');
  const tl = T('triangle-loop'), tf = T('triangle-loop fusion'), bl = T('box-loop');
  ok(tl('in') === tl('a') && tf('out') === tf('a') && tf('in1') === tf('b') && bl('in2') === bl('d') && bl('out1') === bl('b'), 'loops: in and out as their particles attach');
  // the earlier names reach the same vertices, in statements as in lookups
  const same = (a, b) => render(a, { id: 'x' }).svg === render(b, { id: 'x' }).svg;
  ok([['fock', 'a', 'in'], ['fock', 'b', 'out'], ['rpa n=2', 'a0', 'in'], ['rpa n=2', 'b1', 'out'], ['ladder', 't1', 'in1'], ['ladder', 'u3', 'out2'], ['sigma2', 'v3', 'out'], ['arcs', 'v1', 'in'], ['crossed', 't4', 'out1']].every(([src, old, now]) => { const f = T(src); return f(old) && f(old) === f(now); }), 'every earlier name resolves to the vertex it named');
  ok(same('fock\na "x" pos=below', 'fock\nin "x" pos=below') && same('rpa n=2 ext=none\nb1 -- a0 coulomb bulge=1.8 below "v"', 'rpa n=2 ext=none\nout -- in coulomb bulge=1.8 below "v"') && same('vertex-correction\nv current', 'vertex-correction\nin current') && same('gw\nleg b down photon', 'gw\nleg out down photon'), 'a statement by an earlier name draws what it draws by the new one');
  ok(same('fock\na at (0.4, 0.6) disk', 'fock\nin at (0.4, 0.6) disk') && term('fock\na at (0.4, 0.6) disk').vertex('in').shape === 'disk', 'a at x,y after the template places its in anew, and the lines follow');
  const { expand } = await import('../src/index.js');
  ok(/^in at \(0, 0\) "r"$/m.test(expand('fock\na "r"')) && /^out -- in coulomb below bulge=1.8 "v"$/m.test(expand('rpa n=2 ext=none\nb1 -- a0 coulomb bulge=1.8 below "v"')), 'By hand writes a vertex reached by an earlier name under its present name');
  // a template never takes a name the term has already
  ok(/gw names a vertex "in", and this term has one already \(line 1\): set gw beside it with \|, in a term of its own$/.test(e('fock\ngw')), 'two templates in one term: an error that says to set them apart');
  ok(/fock names a vertex "in".*or give your vertex another name/.test(e('in at (0, 0)\nfock')) && /sigma names a vertex "in"/.test(e('hartree\nsigma')) && /hartree names a vertex "in"/.test(e('fock\nhartree')), 'the check covers other names (in and out of hartree and sigma) and your own vertices');
  ok(!e('a at (5, 5) disk\nfock\na -- in phonon') && !e('fock\n| gw') && !e('box\n| fock'), 'your own vertex may have an earlier name; templates side by side are fine');
  ok(/in and a name one vertex, a: write a -- a … loop for a loop/.test(e('hartree\nin -- a fermion')), 'a line between two names of one vertex is an error, not a loop');
  ok(/no vertex or line "outt" here; did you mean out\?/.test(e('fock\noutt "x"')) && /no vertex or line "in" here; did you mean in1 \(a\)\?.*a \(also in1, out1\)/.test(e('t-channel\nin "x"')), 'suggestions and the list of vertices include in and out where they are other names');
  ok(/no vertex or line "W" here; did you mean G\?.*the lines: in-leg, out-leg, G, F\)$/.test(e('fan-migdal\nW photon')) && /did you mean F13 or F24\?/.test(e('sigma2\nF1 photon')), 'a change of a line the template does not draw names the lines it does');
  ok(render('grid\nhartree').svg.includes('a (in, out)') && render('grid\nfock').svg.includes('>in<'), 'grid writes in and out next to a vertex that keeps its own name');
  ok(/box-loop names a vertex "a"/.test(e('fock\nbox-loop')) && !/your vertex/.test(e('fock\na at 1,1\nhartree')) && /"a" lies inside/.test(e('fock\nleg a left 0.01 photon')), 'earlier names of two templates clash; a template vertex placed anew stays the template’s; a leg’s error quotes the name written');
}

// ---- a label with no side given keeps clear of labels placed before it ----
{
  const vee = 'v at (0, 0)\n(-0.8, 1.2) -- v phonon "F^0"\nv -- (0.8, 1.2) phonon "F^0"';
  const xs = (src) => [...render(src, { id: 'x' }).svg.matchAll(/<text[^>]* x="(-?[\d.]+)"[^>]*>/g)].map((m) => +m[1]);
  const [x1, x2] = xs(vee);
  ok(xs(vee).length === 2 && x2 - x1 > 30, 'two labels that would meet between two lines: the second goes to the other side of its line');
  ok(render(vee.replace('phonon "F^0"\nv', 'phonon "F^0"\nv').replace(/"F\^0"$/, '"F^0" side=left'), { id: 'x' }).svg !== render(vee, { id: 'x' }).svg, 'side= still decides');
}

// ---- changing a template's lines by name ----
{
  const { expand, TEMPLATES } = await import('../src/index.js');
  const e = (src) => render(src).errors.map((x) => `L${x.line}: ${x.message}`).join(' | ');
  const differ = (A, B) => {
    A = A.replace(/aria-label="[^"]*"/g, ''); B = B.replace(/aria-label="[^"]*"/g, '');
    const re = /-?\d+(?:\.\d+)?/g, ta = A.split(re), tb = B.split(re), na = A.match(re) || [], nb = B.match(re) || [];
    if (ta.length !== tb.length || ta.some((x, i) => x !== tb[i])) return 'markup';
    for (let i = 0; i < na.length; i++) if (Math.abs(+na[i] - +nb[i]) > Math.max(0.15, 2e-3 * Math.abs(+na[i]))) return `${na[i]} vs ${nb[i]}`;
    return null;
  };
  // every named line of every template's example, changed in several ways: no throw, and By hand draws the same
  const CHANGES = ['photon "D"', 'fermion', 'none', '"x"', 'dressed', 'dressed=false', 'faint', 'color=c5', 'bend=0', 'label=""'];
  let tried = 0; const bad = [];
  for (const [name, t] of Object.entries(TEMPLATES)) {
    const names = [...new Set(parse(t.example).items.filter((it) => it.term).flatMap((it) => it.term.edges.map((x) => x.name).filter(Boolean)))];
    for (const nm of names) for (const ch of CHANGES) {
      const src = `${t.example}\n${nm} ${ch}`;
      tried++;
      try {
        const a = render(src, { id: 'x' });
        if (a.errors.length) continue;
        const b = render(expand(src), { id: 'x' });
        const why = b.errors.length ? b.errors[0].message : differ(a.html, b.html);
        if (why) bad.push(`${name} / ${nm} ${ch}: ${why}`);
      } catch (err) { bad.push(`${name} / ${nm} ${ch}: threw ${err.message}`); }
    }
  }
  ok(tried > 1000 && !bad.length, `every line of every template changed ten ways draws, and By hand draws the same (${tried} changes; ${bad.slice(0, 3).join(' | ')})`);
  const same = (a, b) => render(a, { id: 'x' }).svg === render(b, { id: 'x' }).svg;
  // the words of a change
  ok(/^in -- out photon bend=0\.42 name=F "D"$/m.test(expand('fan-migdal\nF photon "D"')), 'a style and a label: the line keeps its ends, its name and its arc');
  ok(/^in -> out fermion/m.test(expand('fan-migdal\nG photon\nG fermion')) && /^in -- out photon/m.test(expand('fan-migdal\nG photon')) && /^in -> out fermion/m.test(expand('fan-migdal\nF fermion')), 'the arrow rule: a fermion made a photon loses its arrow; a phonon made a fermion gets one along its written direction');
  ok(/flip turns a line's arrow round, and a phonon line carries none/.test(e('fan-migdal\nF flip')) && /^in <- out fermion/m.test(expand('fan-migdal\nG flip')), 'flip turns an arrow round, and is an error on a boson');
  ok(!expand('fan-migdal\nF none').includes('name=F') && /^in -- out phonon/m.test(expand('fan-migdal\nF none\nF phonon')), 'none leaves a line out of the picture and of By hand; a style brings it back');
  ok(/every line of this term is left out with none/.test(e('propagator\nprop none')) && /every line of this term is left out/.test(e('dyson\nfull none')), 'a term with nothing left to draw is an error');
  ok(same('a at 0,0; b at 2,0\na -- b screened double=false "W"', expand('a at 0,0; b at 2,0\na -- b screened double=false "W"')) && !same('gw\nW double=false', 'gw') && same('gw\nW double=false', expand('gw\nW double=false')), 'FLAG=false turns a flag off, a style\'s own double too, and By hand keeps it');
  ok(/^\(-0\.575, 0\) -- in fermion below name=in-leg "k"$/m.test(expand('fan-migdal\nin-leg "k"')), 'a label without a place goes where the template\'s own option puts it (below a leg)');
  ok(!e('fan-migdal vertical mom=q momside=out\nF mom=""\nF "x"') && !e('gt\ninner above') && !e('gw gamma="\\Gamma" dir=left\nW above'), 'a page word on a template\'s arc, and a label after its momentum arrow is gone');
  ok(/^\(-0\.575, 0\) -> in fermion name=in-leg$/m.test(expand('fan-migdal\nin-leg arrow=mid')), 'arrow=mid gives an arrowless fermion leg an arrow');
  ok(render('fan-migdal\nF "D"').html.includes('Fan–Migdal') && !render('fan-migdal\nF photon').html.includes('Fan–Migdal'), 'a new label keeps the template\'s description; a new look replaces it with one made from the lines');
  ok(render('fan-migdal\nF bulge=9 above\nF "x"').errors.every((x) => x.line === 2), 'a drawing error points at the change that shaped the line, not a later label');
  // names: exact, the pieces of one line, a stem; shortcuts on the template's line; errors
  ok(!e('nbody lines="e h e" rungs="13"\nline2 dressed') && !e('rpa n=2 ladder=2\ntop0 dressed') && !e('nbody lines="e h e" rungs="12 23 13"\nout2-leg "x"'), 'a name reaches the pieces of one line (line2, top0, out2-leg)');
  ok((expand('ladder n=3\nW phonon').match(/ phonon /g) || []).length === 3, 'a name without its number changes every line it numbers');
  ok(same('sigma2 crossed G2="k" F13="q"', 'sigma2 crossed\nG2 "k"\nF13 "q"') && same('ladder n=3 W2="F"', 'ladder n=3\nW2 "F"'), 'an option named like a line sets its label, as the statement does');
  ok(/sigma2: G2 is a line: give its label as G2="…"/.test(e('sigma2 G2')) && /unknown option "F9".*lines: in-leg/.test(e('sigma2 F9="x"')) && /unknown template "fan-migdl"; did you mean fan-migdal\?/.test(e('fan-migdl in-leg="x"')), 'shortcut errors name the lines');
  ok(/s-channel: prop="x" is not a line style: prop= sets a line's style; to label the line prop, write the statement prop "x"/.test(e('s-channel prop="x"')), 'a style option given a label says what it is');
  ok(/no vertex or line "W" here/.test(e('fan-migdal\nW photon')) && /no vertex or line "F" here \(a line is changed after the statement that draws it/.test(e('F photon\nfan-migdal')), 'a change that misses its line says so');
  ok(/name=none: none is a word of the language/.test(e('a at 0,0; b at 1,0\na -- b name=none')) && /name=box1: box is a template/.test(e('a at 0,0; b at 1,0\na -- b name=box1')) && /name=a: a is a vertex of this term/.test(e('a at 0,0; b at 1,0\na -- b name=a')) && /cannot take a name/.test(e('a at 0,0; b at 1,0; c at 2,0\na -> b -> c name=x')), 'name= refuses words of the language, templates, vertex names and chains');
  ok(/ladder names a line "in1-leg", and this term has one already/.test(e('box\nladder')), 'two templates in one term cannot share a line name');
  ok(/line "G": unexpected point \(1, 2\)/.test(e('fan-migdal\nG (1,2)')) && /below already places the label: drop side=right/.test(e('fan-migdal\nG below side=right')), 'a change refuses a point, and a page word with side=');
  // equation templates, hand-written names, grid
  ok(!e('dyson\nfull "\\mathcal{G}"') && /line "full": write what changes/.test(e('dyson\nfull')) && /must be the first statement of its term/.test(e('a at 0,0\ndyson')) && /after an equation template, a statement changes/.test(e('dyson\nS at 0,0')), 'after an equation template a statement changes its parts by name, and cannot add');
  ok(/^a -- b phonon above bend=0\.5 name=F "D"$/m.test(expand('a at 0,0; b at 2,0\na -- b phonon arc above name=F "F"\nF "D"')), 'a line written by hand with name= is changed by name, and By hand keeps the name');
  const strip = (x) => x.replace(/aria-label="[^"]*"/g, '');
  const rt = (src) => { const a = render(src, { id: 'x' }), b = render(expand(src), { id: 'x' }); return !a.errors.length && !b.errors.length && strip(a.svg) === strip(b.svg); };
  ok(rt('fock\nG at (1.4, -1)') && rt('fan-migdal dressed\nF heavy=false') && rt('a at 0,0; b at 2,0\na -- b phonon2 heavy=false'), 'By hand copies a vertex named like a line, and heavy=false');
  ok(render('fan-migdal\nG side=in').errors.every((x) => x.line === 2) && /side=in mom=q momside=right/.test(expand('fan-migdal mom=q momside=out\nF below')) && !e('fan-migdal\nF above side=in'), 'a change of place: errors at the change; an arc turned over keeps its momentum arrow outside; side=in with a page word on an arc');
  ok(render('sigma2 crossed\nG2 "k" below').html.includes('crossed self-energy') && /leg: name=a: a is a vertex/.test(e('a at (0,0)\nleg a left name=a')), 'a page word on a straight line keeps the description; a leg cannot take a vertex\'s name');
  ok(/>F</.test(render('grid\nfan-migdal', { id: 'x' }).svg) && render('grid\nfan-migdal', { id: 'x' }).svg.includes('>in-leg<'), 'grid writes the lines\' names');
}

// ---- what the second review found: By hand draws the same picture, and the mirror images stay mirror images ----
{
  const { expand } = await import('../src/index.js');
  const R = (src, unit = 40, styles) => render(src, { id: 'x', unit, styles });
  // the same picture to a rounding: the markup the same, every number within 0.15 px or 0.2 % (grid writes the vertices
  // of a line by name, which a copy by hand may call otherwise)
  const strip = (svg) => svg.replace(/\saria-label="[^"]*"/g, '').replace(/id="[^"]*"/g, '').replace(/ \((?:in|out)\d*(?:, (?:in|out)\d*)*\)</g, '<');
  const differ = (a, b) => {
    const sa = strip(a), sb = strip(b), re = /-?\d*\.?\d+(?:e[-+]?\d+)?/g;
    if (sa.replace(re, '#') !== sb.replace(re, '#')) return 'markup';
    const na = sa.match(re) || [], nb = sb.match(re) || [];
    for (let i = 0; i < na.length; i++) if (Math.abs(+na[i] - +nb[i]) > Math.max(0.15, 2e-3 * Math.max(Math.abs(+na[i]), Math.abs(+nb[i])))) return `${na[i]} vs ${nb[i]}`;
    return null;
  };
  const byHand = (src, unit = 40, styles) => {
    const a = R(src, unit, styles); if (a.errors.length) return `errors ${a.errors[0].message}`;
    let x; try { x = expand(src, { unit, styles }); } catch (err) { return `threw ${err.message}`; }
    const b = R(x, unit, styles); return b.errors.length ? `copy errors ${b.errors[0].message}` : differ(a.html, b.html);
  };
  const handBad = (srcs, units = [24, 40], styles) => srcs.flatMap((s) => units.map((u) => [s, u, byHand(s, u, styles)])).filter((x) => x[2]).map(([s, u, w]) => `${JSON.stringify(s)} @${u}: ${w}`);
  const same = (a, b, unit = 40) => { const ra = R(a, unit), rb = R(b, unit); return !ra.errors.length && !rb.errors.length && !differ(ra.html, rb.html); };
  // mirror images: the momentum arrows, the labels and the triangles of one, x turned over, are those of the other
  const pts = (svg, re) => [...svg.matchAll(re)].flatMap((m) => [...m[1].matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((q) => [+q[1], +q[2]]));
  const parts = (svg) => [pts(svg, /<path d="(M[^"]+)" style="stroke:var\(--feyn-muted/g), [...svg.matchAll(/<text class="feyn-lab" x="(-?[\d.]+)" y="(-?[\d.]+)"/g)].map((m) => [+m[1], +m[2]]), pts(svg, /<polygon points="([^"]+)"/g)];
  const flipped = (A, B) => A.length === B.length && A.every(([x, y]) => B.some(([u, v]) => Math.abs(-x - u) < 0.6 && Math.abs(y - v) < 0.6));
  const mirrors = (u, m, unit = 40) => { const a = R(u, unit), b = R(m, unit); if (a.errors.length || b.errors.length) return false; const pa = parts(a.svg), pb = parts(b.svg); return pa.every((p, i) => flipped(p, pb[i])); };

  // a lying lens: its own w= and h= are the template's turned round, and By hand writes neither
  ok(!handBad(['X at (0, 0) lens dir=right w=0.8', 'X at (0, 0) lens dir=left w=0.8 h=0.5', 'fock vertical inner=chi\nX dir=right', 'fock vertical inner=chi\nX dir=0', 'fock inner=chi\nX w=0.8', 'fock inner=chi\nX h=1.4', 'fan-migdal inner=chi chi="\\chi"\nX w=0.8']).length
    && !handBad(['fock inner=chi mom=q', 'fan-migdal inner=chi mom=q'], [22.857, 22.857142857]).length && !/ w=1\.4| h=0\.8/.test(expand('fock inner=chi')),
  'By hand draws a lying lens the same, and writes none of its own sizes');
  // marker=none where a style of the author's or of the site gives a cross; FLAG=false on a style that is dressed
  ok(!handBad(['style X = coulomb marker=cross\nladder crossed rung=X', 'style X = coulomb marker=cross\nfock\nv X marker=none', 'style X = coulomb marker=cross\nfock\nv X\nv marker=none', 'style D = fermion dressed\na at (0,0)\nb at (2,0)\na -> b D double=false', 'style X = coulomb dressed\nladder rung=X\nW1 double=false']).length
    && !handBad(['ladder crossed rung=X'], [24, 40], { X: 'coulomb marker=cross' }).length && !/marker=none/.test(expand('ladder crossed')) && /marker=none/.test(expand('fock\nv impurity marker=none')),
  'By hand keeps marker=none where a style crosses the line, and writes it nowhere else');
  // a momentum arrow and a label given later by name, in either order, or taken away again, draw the same
  ok([['trion\nW3 side=left\nW3 mom=q\nW3 "y"', 'trion\nW3 side=left\nW3 "y"\nW3 mom=q'], ['trion\nW3 mom=q\nW3 mom=""\nW3 "y" side=left', 'trion\nW3 "y" side=left'],
    ['gw gamma="\\Gamma"\nin-leg arc above\nin-leg mom=q\nin-leg "y"', 'gw gamma="\\Gamma"\nin-leg arc above\nin-leg "y"\nin-leg mom=q'], ['gt spin=false\ninner side=out\ninner mom=q\ninner "y"', 'gt spin=false\ninner side=out\ninner "y"\ninner mom=q'],
    ['gt spin=false\ninner mom=q\ninner mom=""\ninner "y" side=out', 'gt spin=false\ninner "y" side=out'], ['trion rungLabel=""\nW3 mom=q\nW3 "y" side=right', 'trion rungLabel=""\nW3 "y" side=right\nW3 mom=q'],
    ['gw gamma="\\Gamma"\nin-leg mom=q\nin-leg "y" above', 'gw gamma="\\Gamma"\nin-leg "y" above\nin-leg mom=q'], ['trion\nW3 mom=q\nW3 "y"', 'trion\nW3 "y"\nW3 mom=q']].every(([a, b]) => same(a, b))
    && !same('trion\nW3 mom=q', 'trion\nW3 mom=q pos=0.5'),
  'a momentum arrow and a label given later draw the same in either order; a side or a page word the author gives stays');
  // a momentum arrow the template draws, given again by name, changes nothing
  ok(same('gw vertical W="" mom=q momside=out', 'gw vertical W="" mom=q momside=out\nW mom=q') && same('fock vertical v="" mom=q momside=out', 'fock vertical v="" mom=q momside=out\nv mom=q')
    && same('fock vertical inner=chi mom=q', 'fock vertical inner=chi mom=q\nv1 mom=q'), "the template's own momentum arrow given again changes nothing");
  // a label given to a line the author has curved goes where the template puts it, whenever it is given
  ok([['fock\nG bend=0.3\nG "y"', 'fock G="y"\nG bend=0.3', 'fock\nG bend=0.3\nG ""\nG "y"', 'fock\nG ""\nG bend=0.3\nG "y"'],
    ['fan-migdal\nG bend=0.3\nG "QQ"', 'fan-migdal G="QQ"\nG bend=0.3', 'fan-migdal\nG bend=0.3\nG ""\nG "QQ"', 'fan-migdal\nG ""\nG bend=0.3\nG "QQ"'],
    ['gw gamma="\\Gamma" dir=left\nG bend=-0.3\nG "y"', 'gw gamma="\\Gamma" dir=left G="y"\nG bend=-0.3', 'gw gamma="\\Gamma" dir=left\nG bend=-0.3\nG ""\nG "y"', 'gw gamma="\\Gamma" dir=left\nG ""\nG bend=-0.3\nG "y"']].every(([b1, ...bs]) => bs.every((b) => same(b1, b)))
    && same('crossed n=2 channel="pp"\nin2-leg bend=0.3\nin2-leg mom=q', 'crossed n=2 channel="pp"\nin2-leg bend=0.3\nin2-leg ""\nin2-leg mom=q')
    && mirrors('gw gamma="\\Gamma"\nG bend=0.3\nG ""\nG "y"', 'gw gamma="\\Gamma" dir=left\nG bend=-0.3\nG ""\nG "y"') && !same('fan-migdal\nG bend=0.3 side=out\nG "QQ"', 'fan-migdal\nG bend=0.3\nG "QQ"'),
  "a template's left or right on a line curved by name: the label goes where the template puts it, given before the bend or after; the author's side stays");
  // a triangle turns over with its template; By hand writes the side it points to
  const triPairs = [['gw gamma="\\Gamma" vertex=triangle', 'gw gamma="\\Gamma" vertex=triangle dir=left'], ['gw vertical gamma="\\Gamma" vertex=triangle', 'gw vertical gamma="\\Gamma" vertex=triangle dir=left'],
    ['gt dir=left\nD triangle', 'gt\nD triangle'], ['gt ladder dir=left\nb2 triangle', 'gt ladder\nb2 triangle'], ['gw gamma="\\Gamma" vertex=triangle\nout-leg "x"\nW mom=q', 'gw gamma="\\Gamma" vertex=triangle dir=left\nout-leg "x"\nW mom=q'],
    ['gt dir=left\nD triangle dir=right', 'gt\nD triangle dir=left']];
  ok(triPairs.every(([u, m]) => [25, 40].every((unit) => mirrors(u, m, unit))) && !handBad(triPairs.flat(), [25, 40]).length && /^D at \([^)]*\) triangle dir=left$/m.test(expand('gt\nD triangle')),
    'a triangle in a mirrored template is the mirror image, and By hand writes dir=left');
  // a momentum arrow inside a tight arc goes outside, as its mirror image does
  // (arc bulges to the left of the written direction, whatever word places the leg's label: bend=-0.5 in the twin)
  const tight = [['gt ladder pp n=3 dir=left\nin-leg double width=2 mom=q arc', 'gt ladder pp n=3\nin-leg double width=2 mom=q bend=-0.5'], ['gt ladder pp n=3 dir=left\nin-leg mom=q arc', 'gt ladder pp n=3\nin-leg mom=q bend=-0.5'], ['gt box dir=left\nG mom=q', 'gt box\nG mom=q']];
  ok(tight.every(([u, m]) => [25, 32, 40].every((unit) => mirrors(u, m, unit))) && !handBad(tight.flat(), [25, 32, 40]).length, 'a momentum arrow in a tight arc: the mirror images stay mirror images, and By hand draws the same');
  // inside an arc, a momentum arrow whose label would land on a vertex, a label or another line goes outside, unless
  // momside= puts it inside
  const out = (src, unit, side) => same(src, `${src} momside=${side}`, unit);
  ok(out('sigma2 crossed\nF13 mom=q', 24, 'left') && out('sigma2 crossed\nF13 mom=q', 40, 'left') && out('exciton n=3 vertex=charge ext=screened extLabel="W^T"\ntop2 mom=q', 36, 'left')
    && out('fock\nv mom=q', 24, 'right') && out('a at (0,0)\nb at (2,0)\na -> b fermion arc mom=q "x"', 40, 'right') && !same('gt box\nG mom=q', 'gt box\nG mom=q momside=right', 40),
  'a momentum arrow inside an arc goes outside where its label would land on a vertex, a label or another line, and momside= keeps it in');
  // the template's numbers to four decimals, as By hand writes them, at any unit
  ok(!handBad(['nbody lines="e h e h" rungs="14"\nline2_2 "y"'], [52]).length && !handBad(['exciton n=3 bubbles=2\nW1_2 "y"\nW1_3 "y"', 'rpa n=2 ladder=3\nW1_2 "y"\nW1_3 "y"'], [16]).length
    && !handBad(['bubble ladder=2\nu0_2 at (3.275, -0.243)\nbottom3 mom=k'], [20]).length && !handBad(['bubble ladder=1 rung="phonon2"'], [26]).length
    && !handBad(['gw gamma="\\Gamma" dir="left"\nG "WWWWWWWWWWWW"', 'gw gamma="\\Gamma" legLabel="n" dir="left"\nG "WWWWWWWWWWWW"', 'gw gamma="\\Gamma"\nW "x_{nnnnnn}"', 'gw gamma="\\Gamma"\nin-leg "WWWWWWWWWWWW"'], [22.857, 25, 30]).length,
  "the template's numbers are those By hand writes: the same picture at any unit");
  // By hand writes no word that changes nothing: bare, a box's pos=below, an arrow at an end that pos= does not move
  ok(!/ bare/.test(expand('dyson')) && / bare/.test(expand('dyson style=fermion2')) && !/pos=below/.test(expand('debye-waller')) && !/pos=s\b/.test(expand('gt-bse')) && !/pos=s\b/.test(expand('gt box n=2 numbers'))
    && !/arrow=end arrowpos=/.test(expand('gt\nouter arrow=end')) && /arrow=end/.test(expand('gt\nouter arrow=end')) && !/arrow=start arrowpos=/.test(expand('gt\ninner arrow=start')) && !/arrow=end/.test(expand('fock\nv arrow=end')) && !/arrow=start/.test(expand('gt\nW1 arrow=start'))
    && !handBad(['dyson', 'dyson style=fermion2', 'debye-waller', 'gt-bse', 'fock\nK at (1, 1.5) box "K" pos=below', 'gt\nouter arrow=end', 'gt\ninner arrow=start', 'fock\nv arrow=end', 'gt\nouter arrow=end ghost']).length,
  'By hand writes no word that changes nothing, and draws the same');
  // a label that moved clear of another, or of a vertex: By hand writes its side only where a line written so would not go there
  ok(!handBad(['gt box n=1 pp\ntop "G_{k+q}"\nW1 "G_{k+q}"', 'gt\nW2 "G_{k+q}"\nW1 "G_{k+q}"', 'gt form=box pp n=1\ntop "abcdefghijklmnop"', 'gt ladder pp n=4\nW1 "abcdefghijklmnop"\nW2 "abcdefghijklmnop"', 'gt-bse\ntop "abcdefghijklmnop"'], [20, 25, 40, 64]).length
    && /name=top/.test(expand('gt form=box pp n=1\ntop "abcdefghijklmnop"')) && !/side=left name=top/.test(expand('gt form=box pp n=1\ntop "abcdefghijklmnop"')) && !/side=right name=W1/.test(expand('gt box n=1 pp\ntop "G_{k+q}"\nW1 "G_{k+q}"')),
  'a label that moved: By hand draws it the same, with a side only where it is needed');
  // tiny values: written so that they read back as the same number
  ok(!handBad(['gt\nouter bend=0.0000000005', 'fock\nG bend=-0.0000000005 "y"', 'fock\nv bulge=0.0000000005 above', 'hartree\nG size=0.0000000005', 'a at (0,0)\nb at (2,0)\na -> b fermion bend=-0.0000000005 "x"', 'fock\nv bend=0.00003', 'hartree\nG size=0.00004']).length,
    'By hand writes a tiny number so that it reads back the same');
  // grid: the names of the lines, and their sides, in the copy too
  ok(!handBad(['grid\nfock', 'grid\nfock vertical inner=chi\n| fock vertical inner=bubble ladder=1', 'grid\ngw', 'grid\ngt', 'grid\ngt-bse', 'grid\nladder pp', 'grid\ncompton crossed', 'grid\ntriangle-loop fusion', 'grid\ngw gamma="\\Gamma" dir=left'], [25, 40]).length,
    'grid: By hand draws the names of the lines where the template does');
  // what the third review found. The statements that change a line may come in any order, alone or in one statement
  const perms = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((q) => [x, ...q])));
  const anyOrder = (T, L, set) => {
    const rs = [...perms(set).map((q) => q.map((x) => `${L} ${x}`).join('\n')), `${L} ${set.join(' ')}`].map((q) => R(`${T}\n${q}`));
    return rs.some((r) => r.errors.length) ? null : rs.every((r) => !differ(rs[0].html, r.html));
  };
  const lines = [['trion', 'W3'], ['trion rungLabel=""', 'W3'], ['gt spin=false', 'outer'], ['gt spin=false', 'inner'], ['gw gamma="\\Gamma"', 'in-leg'], ['biexciton', 'W3'], ['fan-migdal', 'in-leg'], ['fan-migdal legLabel=k', 'in-leg'], ['gw vertical gamma="\\Gamma"', 'W'], ['sigma2', 'F13'], ['gw mom=q', 'W']];
  const sets = [['"y"', 'side=left'], ['"y"', 'side=right'], ['"y"', 'above'], ['"y"', 'below'], ['mom=q', 'side=left'], ['mom=q', 'side=right'], ['mom=q', 'below'], ['"y"', 'bend=0.3'], ['mom=q', 'arc'], ['"y"', 'mom=q', 'side=left'], ['"y"', 'mom=q', 'pos=0.3'], ['"y"', 'mom=q', 'bend=0.3'], ['"y"', 'side=in', 'arc'], ['side=in', 'bend=0.3'], ['below', 'momside=left'], ['below', 'bend=0.3']];
  const tried = lines.flatMap(([T, L]) => sets.map((set) => [T, L, set, anyOrder(T, L, set)])).filter((x) => x[3] !== null), badO = tried.filter((x) => !x[3]);
  ok(tried.length > 120 && !badO.length, `the changes to a line draw the same in any order, and in one statement (${tried.length} sets; ${badO.slice(0, 3).map(([T, L, q]) => `${T} / ${L} ${q.join(' + ')}`).join('; ')})`);
  ok(same('fan-migdal mom=q momside=out\nF below bend=0.3', 'fan-migdal mom=q momside=out\nF below\nF bend=0.3') && same('gw mom=q\nW momside=left\nW below', 'gw mom=q\nW below\nW momside=left')
    && same('hartree\nG side=in\nG bend=0', 'hartree\nG bend=0\nG side=in'), "the template's momentum arrow turns over with its arc, and an author's momside= stays; bend=0 on a loop keeps its side=in");
  // a template's vertex placed anew is still of the mirror image; a dir= the renderer cannot read falls back the same in both
  ok(same('gw gamma="\\Gamma" dir=left\nout at (-2.8, 0) triangle', 'gw gamma="\\Gamma" dir=left\nout triangle') && mirrors('gt dir=left\nD at (0, 2) triangle', 'gt\nD at (0, 2) triangle')
    && /^D at \(-2, 0\) triangle dir=left$/m.test(expand('gt\nD at (-2, 0) triangle')) && !handBad(['gt\nD triangle dir=rigth', 'gw gamma="\\Gamma" dir=left\nout triangle dir="  "', 'gt\nD at (0, 2) triangle'], [25, 40]).length,
    'a vertex placed anew, and a dir= that says nothing, in a mirror image: a triangle points left, and By hand draws it the same');
  // an option keeps the digits its author gave, and no number is written with an exponent
  const b5 = 'a at (0,0)\nb at (2,0)\na -> b fermion';
  ok(/bend=0\.00005 /.test(expand(`${b5} bend=0.00005 "x"`)) && /bend=0\.01234 /.test(expand(`${b5} bend=0.01234 "x"`)) && !/e\+/.test(expand(`${b5} bend=1000000000000000000000 "x"`))
    && !handBad([`${b5} bend=0.00005 "x"`, `${b5} bend=0.00015 "x"`, `${b5} bend=0.01234 "x"`, 'fock\nG bend=0.00005 "y"', `${b5} bend=1000000000000000000000 "x"`, 'a at (1000000000000000000000, 0)\nb at (2,0)\na -> b fermion "x"']).length,
    'By hand keeps the digits of an option and writes no exponent');
  // a momentum arrow keeps clear of labels, vertices and other lines, on the other side of its line or along it: its own
  // label (12.5 px) at least a letter's width or a line's height from every other
  const texts = (svg) => [...svg.matchAll(/<text class="feyn-lab" x="(-?[\d.]+)" y="(-?[\d.]+)"([^>]*)>/g)].map((m) => ({ x: +m[1], y: +m[2], mom: /font-size="12\.5"/.test(m[3]) }));
  const apart = (src, unit = 40) => { const { svg, errors } = R(src, unit), t = texts(svg), q = t.filter((x) => x.mom); return !errors.length && q.length > 0 && q.every((m) => t.every((x) => x.mom || Math.max(Math.abs(m.x - x.x) / 8, Math.abs(m.y - x.y) / 10) > 1.5)); };
  ok(['nbody lines="e h e h" rungs="12+34 14"\nW3 mom=q', 'biexciton\nW3 mom=q', 'ladder\nW2 mom=q', 'tmatrix\ntop mom=q', 'exciton n=3 vertex=charge ext=screened extLabel="W^T"\nW2 mom=q', 'fan-migdal vertical inner=chi\nin-leg mom=q', 'gt ladder pp n=2\ntop mom=q', 'compton crossed\nprop mom=q'].every((x) => apart(x))
    && apart('hartree\nout-leg mom=q', 24) && apart('hartree\nout-leg mom="\\mathbf{k}+\\mathbf{q}"') && apart('fock mom=q') && apart('trion\nW3 mom=q'), "a momentum arrow's label keeps clear of every other label");
  const clear = (src, unit = 40) => { const { svg, errors } = R(src, unit), vs = [...svg.matchAll(/<circle cx="(-?[\d.]+)" cy="(-?[\d.]+)" r="([\d.]+)"/g)].map((m) => [+m[1], +m[2], +m[3]]); const heads = [...svg.matchAll(/transform="translate\((-?[\d.]+) (-?[\d.]+)\)[^"]*" style="fill:var\(--feyn-muted/g)].map((m) => [+m[1], +m[2]]); return !errors.length && heads.length > 0 && heads.every(([x, y]) => vs.every(([u, v, r]) => Math.hypot(x - u, y - v) > r + 5)); };
  ok(['gt spin=false\ninner mom=q', 'gt\ninner mom=q', 'gt dir=left\ninner mom=q', 'trion\nW3 mom=q', 'fock mom=q', 'gw vertical gamma="\\Gamma" mom=q'].every((x) => clear(x) && clear(x, 24)), 'a momentum arrow keeps clear of the vertices');
  ok(!same('a at (0,0)\nb at (2,0)\na -> b fermion mom=q momside=left "x"', 'a at (0,0)\nb at (2,0)\na -> b fermion mom=q momside=left mompos=0.5 "x"') && apart('a at (0,0)\nb at (2,0)\na -> b fermion mom=q momside=left "x"') && out('fock\nv mom=q', 40, 'right'),
    'an arrow on the side of its line\'s label moves along the line; one that fits stays where it was');
  // an author's side replaces the template's side and keeps its place along the line, and the template's own side given again
  // changes nothing; on an arc above and below place the arc, and its label keeps its place
  ok(same('trion\nW3 "y" side=left', 'trion\nW3 "y" side=left pos=0.25') && same('gw gamma="\\Gamma"\nin-leg "k"', 'gw gamma="\\Gamma"\nin-leg "k" below') && same('gt spin=false\nouter "y"', 'gt spin=false\nouter side=out "y"')
    && same('fock mom=q momside=out\nv bulge=1.3 above\nv "y"', 'fock mom=q momside=out\nv bulge=1.3 above\nv ""\nv "y"') && same('fock\nin-leg "k"\nin-leg bend=-0.3', 'fock\nin-leg bend=-0.3\nin-leg "k"')
    && same('fock legLabel=k\nin-leg bend=-0.3', 'fock\nin-leg "k"\nout-leg "k"\nin-leg bend=-0.3') && same('fock legLabel=k\nin-leg arc\nin-leg bend=0', 'fock legLabel=k')
    && same('gw vertical mom=q momside=out\nW mom=""\nW mom=q', 'gw vertical mom=q momside=out\nW mom=""\nW mom=q\nW "W"'),
    "an author's side keeps the template's place along the line, and a page word on an arc keeps its label's place");
  // a template's momentum arrow outside its arc stays outside however the arc is turned over
  ok(same('fock mom=q momside=out\nv arc below', 'fock mom=q momside=out\nv below\nv arc') && same('fock mom=q momside=out\nv bulge=1.1 below', 'fock mom=q momside=out\nv below\nv bulge=1.1')
    && same('fock mom=q momside=out\nv bend=-0.45', 'fock mom=q momside=out\nv below') && same('fan-migdal mom=q momside=out\nF below bend=0.3', 'fan-migdal mom=q momside=out\nF bend=0.3\nF below'),
    "a template's momside=out arrow stays outside an arc turned over with a page word, a signed bend or a bulge");
  ok(same('fock\nv mom=0', 'fock\nv mom="0"') && texts(R('fock\nv mom=0').svg).some((x) => x.mom) && !texts(R('fock\nv mom=false').svg).some((x) => x.mom), 'mom=0 draws an arrow labelled 0, and mom=false none');
  // By hand: the options a vertex's shape reads, coordinates as given, and the grid's extent
  ok(!/ [whr]=/.test(expand('box\nK triangle').split('\n').find((l) => /^K /.test(l))) && !/ r=/.test(expand('sigma\nS box').split('\n').find((l) => /^S /.test(l))) && !/ (r|dir)=/.test(expand('hedin-vertex\nGam box').split('\n').find((l) => /^Gam /.test(l)))
    && !handBad(['box\nK triangle', 'sigma\nS box', 'hedin-vertex\nGam box', 'fock inner=chi\nX blob', 'a at (0.123456, 0.2)\nb at (2, 0)\na -> b fermion bend=0.40193 "x"'], [25, 40]).length
    && !handBad(['grid\ncrossed line=photon'], [25]).length && !handBad(['grid\nrpa n=2 ladder=1 ext=photon'], [20]).length,
    "By hand writes a vertex's options its shape reads, an author's coordinates as given, and a grid of the same extent");
  // momentum arrows on short legs beside large dots, beside arrowheads and beside each other, and arrows no line comes between
  const qs = (src, unit) => { const { svg, errors } = R(src, unit), q = texts(svg).filter((x) => x.mom); return errors.length ? [] : q; };
  const side2 = (src, d, unit = 40) => same(src, `${src} momside=${d}`, unit);
  ok(side2('gw\nin-leg mom="\\mathbf{k}+\\mathbf{q}"', 'right') && side2('gt\nin-leg mom=q', 'right') && side2('hartree\nout-leg mom=q', 'right') && side2('fan-migdal inner=bubble\nout-leg mom=q', 'right')
    && apart('hartree\nout-leg mom=q') && !same('fock vertical inner=bubble ladder=2\nright3 "G" mom=q', 'fock vertical inner=bubble ladder=2\nright3 "G" mom=q momside=left')
    && (() => { const q = qs('ladder\nW mom=q', 40); return q.length === 3 && q.every((a, i) => q.every((b, j) => i === j || Math.abs(a.x - b.x) > 12 || Math.abs(a.y - b.y) > 12)); })(),
    'a momentum arrow beside a short leg, a letter, a wave, or another momentum arrow');
  // a template's momside=in keeps its arrow inside where a longer label would take it out
  ok(!same('fock vertical mom="\\mathbf{k}+\\mathbf{q}"', 'fock vertical mom="\\mathbf{k}+\\mathbf{q}" momside=in') && same('fock vertical mom="\\mathbf{k}+\\mathbf{q}" momside=in', 'fock vertical mom="\\mathbf{k}+\\mathbf{q}"\nv momside=right'),
    "a template's momside=in keeps its arrow inside, and a longer label takes the arrow of a template without it outside");
  // By hand: a leg's end to four decimals, an author's arrowpos= and unit as given, no r= that is the shape's own
  ok(/^\(-0\.6, 0\) -- in photon$/m.test(expand('fock\nleg in left photon')) && /^\(-0\.4243, 0\.4243\) -- in photon$/m.test(expand('fock\nleg in nw 0.6 photon')) && /\(2\.90833, 0\)/.test(expand('fock width=2.33333')) && [...EXAMPLES.map((x) => x.source), ...Object.values((await import('../src/index.js')).TEMPLATES).map((t) => t.example)].every((x) => !/\d\.\d{6}/.test(expand(x)))
    && /arrowpos=0\.33333/.test(expand('a at (0, 0); b at (3, 0)\na -> b fermion arrowpos=0.33333')) && /^unit 33\.33333$/m.test(expand('unit 33.33333\na at (0, 0); b at (3, 0)\na -> b fermion')) && !/ r=/.test(expand('sigma r=0.42')),
    'By hand writes a leg end to four decimals, and what an author gave as they gave it');
  // what the template drew, and what the author gave, held apart through every change
  const sameAll = (...a) => a.every(([x, y]) => same(x, y));
  ok(sameAll(['arcs below="13 24" label=W\nW13 bend=0\nW13 arc', 'arcs below="13 24" label=W\nW13 arc'], ['gt ladder pp\nG bend=0\nG ""\nG arc', 'gt ladder pp\nG ""\nG arc'], ['gt ladder pp\nG bend=0\nG arc', 'gt ladder pp\nG arc'])
    && sameAll(['fock legLabel=k\nin-leg bend=0.3\nin-leg side=left\nin-leg bend=0', 'fock legLabel=k\nin-leg side=left'], ['gt ladder\nG side=left\nG bend=0', 'gt ladder\nG bend=0\nG side=left'], ['fock mom=q momside=out\nv side=left\nv above', 'fock mom=q momside=out\nv above'])
    && sameAll(['gt spin=false\nouter "x" bulge=0 above', 'gt spin=false\nouter "x" bend=0 above'], ['fock legLabel=k\nin-leg bulge=0', 'fock legLabel=k']),
    "a template's arc and its words come back after they are straightened or taken away, and an author's side replaces a word on a straight line");
  ok(sameAll(['fock mom=q momside=out\nv above\nin at 5.2, 0', 'fock mom=q momside=out\nin at 5.2, 0\nv above'], ['a at 0, 0; b at 3, 0\na -- b phonon arc above mom=q momside=left name=F\nF below', 'a at 0, 0; b at 3, 0\na -- b phonon arc below mom=q momside=left name=F']),
    "a template's arrow turns with its arc when a vertex moves, and a hand-written momside= stays");
  const headed = (src) => /transform="translate\([^)]*\)[^"]*" style="fill:var\(--feyn-electron/.test(R(src).svg.replace(/--feyn-muted/g, '')) ;
  ok(headed('fock\nin-leg fermion arrow=end') && headed('fock\nin-leg ghost arrow=mid') && !headed('fock\nG none\nv arrow=none\nv fermion') && same('fock\nv arrow=none\nv fermion', 'fock\nv fermion\nv arrow=none')
    && !texts(R('fock mom=q\nv mom=false').svg).some((x) => x.mom) && !texts(R('fock mom=false').svg).some((x) => x.mom),
    'a style with arrow= in one statement, an arrow=none that a later style keeps, and mom=false on a template');
  ok(!handBad(['a at (0, 0) none r=0.5\nb at (2, 0)\na.n -> b fermion', 'gt box\nT none r=0.3', 'fock\nG size=1.4 dir=up cw wl=12 amp=5', 'fock vertical inner=chi\nX dir=up']).length
    && / r=0\.5/.test(expand('a at (0, 0) none r=0.5\nb at (2, 0)\na.n -> b fermion')) && !/ (size|dir|wl|amp|cw)/.test(expand('fock\nG size=1.4 dir=up cw wl=12 amp=5')) && !/ dir=/.test(expand('fock vertical inner=chi\nX dir=up')),
    "By hand keeps the radius of an invisible vertex, whose anchors use it, and leaves out words a line or a lens does not use");
  // a template's word for a label gives way on a line steeper than 45°, as a label given by name does; an author's is an error
  ok(sameAll(['fock legLabel=k\nin at (0, 2)', 'fock\nin at (0, 2)\nin-leg "k"\nout-leg "k"']) && !handBad(['fock legLabel=k\nin at (0, 2)', 's-channel\nin at -0.4, 0.4', 'fan-migdal legLabel=k\nin at (0, -1.5)']).length
    && /steeper than 45/.test(R('fock\nin at (0, 2)\nin-leg "k" below').errors.map((x) => x.message).join()), "a template's below gives way on a steep leg, and an author's is an error there");
  // an above or below arc to a box's corner does not depend on the order its ends are written in
  // (the numbers of a picture, whichever end its paths start from; a path's 0 and 1 flags turn with its direction)
  const drawn = (svg) => [...svg.matchAll(/-?\d*\.?\d+/g)].map((m) => Math.round(+m[0] * 5) / 5).filter((v) => Math.abs(v) > 1).sort((a, b) => a - b).join(' ');
  const faces = [['T at (0, 0) box w=1.3\na at (-2.25, 2.35)', 'a -> T.nw', 'T.nw <- a'], ['K at (0, 0) box\na at (1.6, 1.7)', 'K.ne -> a', 'a <- K.ne'], ['gt box n=1 pp\nt1 at -0.6, -0.6', '', ''], ['gt box n=1 pp dir=left\nt1 at 0.6, -0.6', '', '']];
  ok(faces.slice(0, 2).every(([s0, u, v]) => ['above', 'below'].every((w) => [0.2, 0.36, 0.5].every((b) => { const x = R(`${s0}\n${u} fermion ${w} bend=${b}`), y = R(`${s0}\n${v} fermion ${w} bend=${b}`); return !x.errors.length && !y.errors.length && drawn(x.svg) === drawn(y.svg); })))
    && faces.slice(2).every(([s0]) => !R(s0).errors.length) && mirrors('gt box n=1 pp dir=left\nt1 at 0.6, -0.6', 'gt box n=1 pp\nt1 at -0.6, -0.6'), 'an arc placed above or below to the corner of a box draws the same written from either end, and in a mirror image');
}

// ---- the names of the lines every template draws (test/names/check.mjs: every template × its variants × its styles) ----
{
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, [new URL('./names/check.mjs', import.meta.url).pathname], { encoding: 'utf8' });
  const said = (r.stdout + r.stderr).trim().split('\n');
  ok(r.status === 0, `every line of every template has a stable, unique name, as the naming rules give it (${said.slice(-3).join(' | ')})`);
}

console.log(`${checks - failures}/${checks} checks passed; ${EXAMPLES.length} examples written to test/out/`);
process.exit(failures ? 1 : 0);
