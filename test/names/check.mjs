// Checks the names of the lines that the templates draw, over every template × the variants that change its lines
// × its style options set to every style (see variants.mjs). For each built term:
//   - every line has a name, in the grammar ^[A-Za-z_]\w*(?:-[A-Za-z0-9_]\w*)*$;
//   - the names are unique in the term;
//   - no name is a vertex name or an alias of the term;
//   - a leg X-leg (in-leg, out2-leg, in2-leg1, …) whose term has a vertex or alias X reaches no other vertex than X;
//   - opts.place holds only placement keys, belongs to its line alone, and agrees with the label's own placement
//     where the line has a label;
//   - numbered lines are numbered on the page (N3): left to right by their left end, a rung (W, F, U) by its upper
//     end, bottom to top standing up, the few-body lines line1, line2, … from the top; ties allowed (gt and gt-bse
//     number by the paper's points, the loops round the loop: FACTS checks those);
// and across builds:
//   - a style option or dressed changes no name: the names, in drawing order, equal the default-style build's;
//   - dir=left changes no name but in ↔ out on legs, for every leg of a term or for none;
// and against the spec: the names of the spec table's rows (SPEC, compared as sets per term), facts that tie names
// to the drawing (FACTS: which vertices a line joins, which line a label option labels, the places recorded), and
// the variants a template refuses (REFUSED).
// Usage: node test/names/check.mjs [--table]   (exit code 1 on any failure; test/run.mjs runs it). SRC=… checks
// another copy of src/.
import { variants, toSource, REFUSED } from './variants.mjs';
import { SPEC, FACTS } from './spec.mjs';

const SRC = process.env.SRC || new URL('../../src', import.meta.url).pathname;
const { TEMPLATES } = await import(`${SRC}/templates.js`);
const { LINE_STYLES, STYLE_ALIASES, Equation } = await import(`${SRC}/model.js`);
const TABLE = process.argv.includes('--table');

const GRAMMAR = /^[A-Za-z_]\w*(?:-[A-Za-z0-9_]\w*)*$/;
const LEG = /^(in|out)(\d*)-leg(\d*)$/;
const PLACE_KEYS = new Set(['above', 'below', 'side', 'pos', 'dist', 'mompos']);
const swap = (nm) => nm.replace(LEG, (_, io, k, j) => `${io === 'in' ? 'out' : 'in'}${k}-leg${j}`);

const failures = [], throws = [];
const fail = (v, msg) => failures.push(`${toSource(v.tpl, v.opts)}: ${msg}`);

function build(v) {
  const tpl = TEMPLATES[v.tpl];
  const out = tpl.build({ ...tpl.params, ...v.opts }, { unit: 40, given: new Set(Object.keys(v.opts)) });
  return out instanceof Equation ? out.terms.filter((t) => t && !t.ellipsis) : [out];
}

function checkTerm(v, term, ti) {
  const where = (e, i) => `term ${ti + 1}, line ${i + 1} (${e.name ?? 'no name'})`;
  const vertexNames = new Set([...term.nodes.values()].filter((n) => !n.anon).map((n) => n.name));
  const aliases = new Set(term.aliases ? term.aliases.keys() : []);
  const seen = new Map(), places = new Set();
  term.edges.forEach((e, i) => {
    if (typeof e.name !== 'string' || !e.name) { fail(v, `${where(e, i)} has no name`); return; }
    if (!GRAMMAR.test(e.name)) fail(v, `${where(e, i)}: the name is not in the grammar`);
    if (e.opts && 'name' in e.opts) fail(v, `${where(e, i)}: a name inside opts`);
    if (seen.has(e.name)) fail(v, `${where(e, i)}: the name ${e.name} is line ${seen.get(e.name) + 1}'s too`);
    seen.set(e.name, i);
    if (vertexNames.has(e.name)) fail(v, `${where(e, i)}: ${e.name} is a vertex`);
    if (aliases.has(e.name)) fail(v, `${where(e, i)}: ${e.name} is an alias of ${term.aliases.get(e.name)}`);
    // legs and the vertices of the same name
    const m = LEG.exec(e.name);
    if (m) {
      const X = `${m[1]}${m[2]}`, vx = term.vertex(X);
      if (vx) for (const ep of [e.from, e.to]) {
        if (!ep.node) continue;
        const n = term.vertex(ep.node);
        if (n && !n.anon && n.name !== vx.name) fail(v, `${where(e, i)} reaches ${n.name}, but ${X} is ${vx.name}`);
      }
    }
    // the place a label given later takes
    const pl = e.opts?.place;
    if (pl != null) {
      if (typeof pl !== 'object') fail(v, `${where(e, i)}: place is not an object`);
      else {
        for (const k of Object.keys(pl)) if (!PLACE_KEYS.has(k)) fail(v, `${where(e, i)}: place has ${k}`);
        if (places.has(pl)) fail(v, `${where(e, i)}: its place object is another line's too`);
        places.add(pl);
        // (beside above or below, a side in the place is the one the line keeps without a label: in a mirror image the
        // right, so that a momentum arrow given later takes the left)
        if (e.opts.label) for (const [k, x] of Object.entries(pl)) if (e.opts[k] !== x && !(k === 'side' && (pl.above || pl.below))) fail(v, `${where(e, i)}: labelled with ${k}=${e.opts[k]}, but its place says ${k}=${x}`);
      }
    }
  });
  return term.edges.map((e) => e.name);
}

// N3: numbered lines in page order
const RUNGS = new Set(['W', 'F', 'U']);
function checkOrder(v, term, ti) {
  if (v.tpl === 'gt' || v.tpl === 'gt-bse') return;
  const up = !!v.opts.vertical;
  const at = (p) => { if (p.at) return p.at; const n = p.node && term.vertex(p.node); return n ? [n.x, n.y] : null; };
  const families = new Map();
  for (const e of term.edges) {
    const m = /^(.*?)(\d+)$/.exec(e.name || '');
    if (!m || m[1] === 'loop') continue;
    const [A, B] = [at(e.from), at(e.to)];
    if (!A || !B) continue;
    const rung = RUNGS.has(m[1].replace(/\d+_$/, '')) && Math.abs(A[1] - B[1]) > 1e-6;
    // the few-body lines line1, line2, … (one piece each) count from the top
    const key = m[1] === 'line' ? -Math.max(A[1], B[1]) : up ? Math.min(A[1], B[1]) : rung ? (A[1] > B[1] ? A : B)[0] : Math.min(A[0], B[0]);
    if (!families.has(m[1])) families.set(m[1], []);
    families.get(m[1]).push({ k: +m[2], key, name: e.name });
  }
  for (const [stem, list] of families) {
    list.sort((a, b) => a.k - b.k);
    for (let i = 1; i < list.length; i++) if (list[i].key < list[i - 1].key - 1e-6) fail(v, `term ${ti + 1}: ${list[i - 1].name} comes before ${list[i].name} but lies after it on the page (${list[i - 1].key.toFixed(2)} > ${list[i].key.toFixed(2)})`);
  }
}

const all = variants(TEMPLATES, LINE_STYLES, STYLE_ALIASES);
const names = new Map(); // index -> names per term
let builds = 0;
all.forEach((v, i) => {
  let terms;
  try { terms = build(v); } catch (e) { throws.push(`${toSource(v.tpl, v.opts)}: ${e.message}`); return; }
  builds++;
  const nm = terms.map((t, ti) => checkTerm(v, t, ti));
  terms.forEach((t, ti) => checkOrder(v, t, ti));
  names.set(i, nm);
  if (v.kind === 'base') return;
  const base = names.get(v.base);
  if (!base) { fail(v, 'its base variant did not build'); return; }
  if (base.length !== nm.length) { fail(v, `${nm.length} terms, the base has ${base.length}`); return; }
  nm.forEach((list, ti) => {
    const b = base[ti];
    if (list.length !== b.length) { fail(v, `term ${ti + 1}: ${list.length} lines, the base (${toSource(v.tpl, all[v.base].opts)}) has ${b.length}`); return; }
    if (v.kind === 'dir') {
      // dir=left: the names stay, but for in ↔ out on legs, which turn round for all of the term's legs or none
      const legs = b.map((x, k) => [x, list[k]]).filter(([x]) => LEG.test(x));
      const turned = legs.filter(([x, y]) => y === swap(x)).length, kept = legs.filter(([x, y]) => y === x).length;
      if (b.some((x, k) => list[k] !== x && (!LEG.test(x) || list[k] !== swap(x)))) fail(v, `term ${ti + 1}: dir=left renames: ${b.map((x, k) => (list[k] === x || (LEG.test(x) && list[k] === swap(x)) ? null : `${x} -> ${list[k]}`)).filter(Boolean).join(', ')}`);
      else if (turned && kept) fail(v, `term ${ti + 1}: dir=left turns some legs round and not others: ${legs.map(([x, y]) => `${x}->${y}`).join(', ')}`);
    } else if (b.some((x, k) => list[k] !== x)) fail(v, `term ${ti + 1}: names differ from the base (${toSource(v.tpl, all[v.base].opts)}): ${b.map((x, k) => (list[k] === x ? null : `${x} -> ${list[k]}`)).filter(Boolean).join(', ')}`);
  });
});

// the spec's table, its facts, and the variants refused
let specRows = 0, facts = 0;
for (const [tpl, opts, want] of SPEC) {
  const v = { tpl, opts };
  let terms;
  try { terms = build(v); } catch (e) { fail(v, `SPEC: threw ${e.message}`); continue; }
  specRows++;
  if (terms.length !== want.length) { fail(v, `SPEC: ${terms.length} terms, the table has ${want.length}`); continue; }
  terms.forEach((t, ti) => {
    const got = t.edges.map((e) => e.name).sort(), exp = [...want[ti]].sort();
    if (got.join(' ') !== exp.join(' ')) fail(v, `SPEC term ${ti + 1}: names ${got.join(' ')}; the table: ${exp.join(' ')}`);
  });
}
for (const [tpl, opts, ti, name, what, test] of FACTS) {
  const v = { tpl, opts };
  let terms;
  try { terms = build(v); } catch (e) { fail(v, `FACT: threw ${e.message}`); continue; }
  facts++;
  const t = terms[ti], e = t?.edges.find((x) => x.name === name);
  if (!e) { fail(v, `FACT: no line ${name} in term ${ti + 1}`); continue; }
  const end = (p) => (p.node ? t.vertex(p.node) : null);
  const h = {
    joins: (x, a, b) => { const [P, Q] = [end(x.from), end(x.to)], [A, B] = [t.vertex(a), t.vertex(b)]; return !!(P && Q && A && B) && ((P.name === A.name && Q.name === B.name) || (P.name === B.name && Q.name === A.name)); },
    touches: (x, a) => { const A = t.vertex(a); return !!A && [end(x.from), end(x.to)].some((P) => P && P.name === A.name); },
    touchesAny: (x) => [end(x.from), end(x.to)].some((P) => P && !P.anon)
  };
  if (!test(e, t, h)) fail(v, `FACT: ${name} ${what}`);
}
for (const v of REFUSED) {
  try { build(v); fail(v, 'REFUSED: built, but the template refuses it'); } catch { /* refused, as it should be */ }
}

// the names of every structural variant, for the reference (deduplicated per template)
if (TABLE) {
  for (const name of Object.keys(TEMPLATES)) {
    console.log(`\n## ${name}`);
    const shown = new Map();
    all.forEach((v, i) => {
      if (v.tpl !== name || (v.kind !== 'base' && v.kind !== 'dir') || !names.has(i)) return;
      const key = names.get(i).map((l) => l.join(' ')).join(' | ');
      if (!shown.has(key)) shown.set(key, []);
      shown.get(key).push(toSource(v.tpl, v.opts).slice(name.length + 1) || '(default)');
    });
    for (const [key, srcs] of shown) console.log(`- ${srcs.slice(0, 4).join('; ')}${srcs.length > 4 ? `; … (${srcs.length} variants)` : ''}\n    ${key}`);
  }
}

const kinds = all.reduce((o, v) => ((o[v.kind] = (o[v.kind] || 0) + 1), o), {});
console.log(`\n${all.length} builds (${Object.entries(kinds).map(([k, n]) => `${n} ${k}`).join(', ')}) of ${Object.keys(TEMPLATES).length} templates; ${builds} built, ${throws.length} threw; ${specRows} rows of the spec table, ${facts} facts, ${REFUSED.length} refused variants`);
if (throws.length) console.log(`threw:\n  ${[...new Set(throws)].slice(0, 30).join('\n  ')}`);
console.log(failures.length ? `${failures.length} failures:\n  ${failures.slice(0, 80).join('\n  ')}` : 'all checks pass');
process.exit(failures.length || throws.length ? 1 : 0);
