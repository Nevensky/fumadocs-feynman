// Every template with the variants that change its lines, and its style options set to several styles.
// variants(TEMPLATES, LINE_STYLES, STYLE_ALIASES) -> [{ tpl, opts, kind, base }]
//   kind: 'base' (a structural variant), 'dir' (base + dir=left), 'dressed' (base with dressed toggled),
//         'style' (base + one style option set to one style); base: the index of the base entry it derives from.
// toSource(tpl, opts) writes the call as a line of the language.

// structural variants (and a few label options, which never rename a line but do record places)
const vertical = (o = {}) => ({ vertical: true, ...o });
const standing = (extra = []) => [
  vertical(), vertical({ legLabel: 'n' }), vertical({ mom: 'q' }), vertical({ mom: 'q', momside: 'out' }), vertical({ mom: 'q', momdir: 'back' }),
  vertical({ height: 3 }),
  vertical({ inner: 'chi' }), vertical({ inner: 'chi', mom: 'q', momside: 'out', momtop: 'Q' }), vertical({ inner: 'chi', vtop: 'x', chi: 'y' }),
  ...[0, 1, 2, 3].map((ladder) => vertical({ inner: 'bubble', ladder })),
  vertical({ inner: 'bubble', ladder: 2, rungLabel: 'W', chi: 'c' }), vertical({ inner: 'bubble', ladder: 1, mom: 'q', momside: 'out' }),
  ...extra
];
const lying = [{}, { legLabel: 'n' }, { mom: 'q' }, { mom: 'q', momside: 'out' }, { mom: 'q', momdir: 'back' }, { width: 3.5 }];
// lying down with a diagram inside the interaction (fan-migdal and fock)
const lyingInner = [
  { inner: 'chi' }, { inner: 'chi', mom: 'q', momside: 'out', momtop: 'Q' }, { inner: 'chi', vtop: 'x', chi: 'y' }, { inner: 'chi', width: 4 },
  ...[0, 1, 2, 3].map((ladder) => ({ inner: 'bubble', ladder })),
  { inner: 'bubble', ladder: 2, rungLabel: 'W', chi: 'c' }, { inner: 'bubble', ladder: 1, mom: 'q', momside: 'out' }, { inner: 'bubble', legLabel: 'n' }
];

export const STRUCT = {
  propagator: [{}, { label: 'G' }, { length: 3 }],
  dyson: [{}, { full: 'D', bare: 'D^0', self: '\\Pi' }],
  sigma: [{}, { r: 0.6 }],
  'fan-migdal': [...lying, ...lyingInner, { G: 'g', F: 'f' }, ...standing([vertical({ G: 'g', F: 'f' })])],
  'debye-waller': [{}, { F: 'f' }],
  gw: [...lying, { G: 'g', W: 'w' }, { W: '' }, { W: '', mom: 'q', momside: 'out' },
    { gamma: '\\Gamma' }, { gamma: '\\Gamma', legLabel: 'n' }, { gamma: '\\Gamma', mom: 'q', momside: 'out' }, { gamma: '\\Gamma', W: '' },
    vertical(), vertical({ legLabel: 'n' }), vertical({ mom: 'q', momside: 'out' }), vertical({ W: '' }),
    vertical({ gamma: '\\Gamma' }), vertical({ gamma: '\\Gamma', legLabel: 'n' }), vertical({ gamma: '\\Gamma', mom: 'q' }), vertical({ gamma: '\\Gamma', mom: 'q', momside: 'out' }),
    vertical({ gamma: '\\Gamma', W: '', mom: 'q' }), vertical({ gamma: '\\Gamma', W: '', height: 3 })],
  fock: [...lying, ...lyingInner, { v: '' }, { v: '', mom: 'q', momside: 'out' }, ...standing([vertical({ v: '' }), vertical({ v: '', inner: 'chi', mom: 'q', momside: 'out' })])],
  hartree: [{}, { legLabel: 'n' }, { G: 'g', v: 'u' }],
  sigma2: ['crossed', 'rainbow', 'sequential'].flatMap((type) => [{ type }, { type, label: 'F' }]),
  arcs: [{}, { above: '13 24' }, { above: '12' }, { below: '12' }, { above: '14 23' }, { above: '15 24', below: '36' },
    { above: '24', below: '13' }, { above: '12 34 56' }, { above: '16 25 34' }, { above: '13 24', label: 'W' }, { above: '24 13', label: 'W' }],
  bubble: [...[0, 1, 2, 3].flatMap((ladder) => [{ ladder }, { ladder, ext: 'none' }]), { ladder: 2, top: 'a', bottom: 'b', rungLabel: 'x', extLabel: 'e', label: 'P' },
    { gamma: '\\Gamma' }, { gamma: '\\Gamma', ext: 'none' }, { gamma: '\\Gamma', top: 'a', bottom: 'b', extLabel: 'e' }],
  rpa: [1, 2, 3, 4].flatMap((n) => [0, 1, 2].map((ladder) => ({ n, ladder }))).concat([{ n: 3, ext: 'none' }, { n: 2, ladder: 1, ext: 'none' }, { n: 3, top: 'a', linkLabel: 'u', extLabel: 'e' }]),
  exciton: [0, 1, 2, 3].flatMap((n) => [1, 2, 3].map((bubbles) => ({ n, bubbles }))).concat([{ n: 2, bubbles: 2, linkLabel: 'L' }, { n: 2, ext: 'none' }, { n: 1, bubbles: 2, ext: 'none' }]),
  ladder: [1, 2, 3, 4, 5].flatMap((n) => ['ph', 'pp'].flatMap((channel) => [false, true].map((crossed) => ({ n, channel, crossed })))).concat([{ n: 3, top: 'a', bottom: 'b', rungLabel: 'x' }]),
  crossed: [1, 2, 3, 4, 5].flatMap((n) => ['ph', 'pp'].map((channel) => ({ n, channel }))),
  'vertex-correction': [1, 2, 3, 4].flatMap((n) => [false, true].map((crossed) => ({ n, crossed }))).concat([{ n: 2, rungLabel: 'g', extLabel: 'e' }]),
  'hedin-vertex': [{}, { ext: 'none' }],
  box: [{ channel: 'ph' }, { channel: 'pp' }],
  bse: [{ channel: 'ph' }, { channel: 'pp' }],
  tmatrix: [{ channel: 'pp' }, { channel: 'ph' }, { G: 'g' }],
  parquet: [{}, { captions: false }],
  gt: [
    ...[0, 1, 2, 3, 4].flatMap((n) => ['ph', 'pp'].map((channel) => ({ form: 'arch', n, channel }))),
    ...[0, 1, 2, 3].flatMap((n) => ['ph', 'pp'].map((channel) => ({ form: 'box', n, channel }))),
    ...[2, 3, 4].flatMap((n) => ['ph', 'pp'].map((channel) => ({ form: 'ladder', n, channel }))),
    { form: 'arch', legs: false }, { form: 'box', n: 2, legs: false }, { form: 'ladder', legs: false },
    { form: 'arch', spin: false }, { form: 'box', n: 1, spin: false }, { form: 'ladder', spin: false },
    { form: 'arch', rungLabel: 'W' }, { form: 'box', n: 2, rungLabel: 'W', numbers: true }, { form: 'ladder', rungLabel: 'W', numbers: true, center: true },
    { form: 'box', n: 0, numbers: true }, { form: 'arch', label: 'GT' }
  ],
  'gt-bse': [{}, { channel: 'pp' }, { legs: true }, { spin: true }, { numbers: false }, { legs: true, spin: true, channel: 'pp' }],
  nbody: [{}, { lines: 'e h e', rungs: '12 23 13' }, { lines: 'e h e', rungs: '13' }, { lines: 'e h e', rungs: '13 12' },
    { lines: 'e h e h', rungs: '12+34 14' }, { lines: 'e h e h', rungs: '34+12 13' }, { lines: 'e h', rungs: '' }, { lines: 'e h e', rungs: '12' },
    { lines: 'e h e h', rungs: '14' }, { lines: 'h e', rungs: '12 12' }, { lines: 'e h e', rungs: '13 13' }, { lines: 'e h e', rungs: '12 13 23' },
    { lines: 'e h e h', rungs: '14 23 12+34' }, { lines: 'e h e', rungs: '13', rungLabel: 'U' }, { lines: 'e h e', rungs: '12 23 13', labels: 'none' }],
  trion: [{}, { lines: 'h e h' }, { rungs: '13' }, { rungs: '13 12 23' }],
  biexciton: [{}, { rungs: '12+34' }, { rungs: '14 23' }, { rungs: '34+12 14 23' }],
  's-channel': [{}, { mom: 'k' }, { label: 'Z' }],
  't-channel': [{}, { anti: true }, { mom: 'q' }],
  'u-channel': [{}, { anti: true }],
  compton: [{}, { crossed: true }, { label: 'e' }, { crossed: true, label: 'e' }],
  annihilation: [{}, { crossed: true }],
  'triangle-loop': [{}, { fusion: true }, { label: '' }, { fusion: true, loopLabel: '', top: '', bottom: '' }],
  'box-loop': [{}, { loopLabel: 'f' }]
};

// variants that a template refuses (the checker requires the error)
export const REFUSED = [
  { tpl: 'gt', opts: { form: 'ladder', n: 0 } }, { tpl: 'gt', opts: { form: 'ladder', n: 1 } },
  { tpl: 'gw', opts: { vertical: true, gamma: '\\Gamma', height: 1.2 } }, { tpl: 'fock', opts: { inner: 'chi', width: 2 } }, { tpl: 'fan-migdal', opts: { height: 3 } }
];

// options that only make sense with some structural variants
const STYLE_ONLY_WITH = { rung: { 'fan-migdal': (o) => o.inner === 'bubble', fock: (o) => o.inner === 'bubble' } };
// style options whose default is empty (they fall back to another option)
const EXTRA_STYLE_OPTS = { rpa: ['ext'], exciton: ['link'] };

export function styleOptions(name, tpl, LINE_STYLES, STYLE_ALIASES) {
  const isStyle = (v) => typeof v === 'string' && (v in LINE_STYLES || v in STYLE_ALIASES);
  return [...new Set([...Object.keys(tpl.params).filter((k) => isStyle(tpl.params[k])), ...(EXTRA_STYLE_OPTS[name] || [])])];
}

export function variants(TEMPLATES, LINE_STYLES, STYLE_ALIASES, styles = [...Object.keys(LINE_STYLES), ...Object.keys(STYLE_ALIASES)]) {
  const out = [];
  for (const [name, tpl] of Object.entries(TEMPLATES)) {
    const bases = STRUCT[name];
    if (!bases) throw new Error(`no variants for ${name}`);
    const opts = styleOptions(name, tpl, LINE_STYLES, STYLE_ALIASES);
    for (const b of bases) {
      const bi = out.length;
      out.push({ tpl: name, opts: b, kind: 'base', base: bi });
      if ('dir' in tpl.params && !('dir' in b)) out.push({ tpl: name, opts: { ...b, dir: 'left' }, kind: 'dir', base: bi });
      if ('dressed' in tpl.params) {
        const d = { ...b, dressed: !(b.dressed ?? tpl.params.dressed) };
        out.push({ tpl: name, opts: d, kind: 'dressed', base: bi });
        if ('dir' in tpl.params) out.push({ tpl: name, opts: { ...d, dir: 'left' }, kind: 'dir', base: out.length - 1 });
      }
      for (const k of opts) {
        if (k in b) continue;
        const only = STYLE_ONLY_WITH[k]?.[name];
        if (only && !only(b)) continue;
        for (const s of styles) if (s !== tpl.params[k]) out.push({ tpl: name, opts: { ...b, [k]: s }, kind: 'style', base: bi, styleOpt: k });
      }
    }
  }
  return out;
}

const value = (v) => (typeof v === 'number' || typeof v === 'boolean' ? String(v) : `"${String(v).replace(/"/g, '\\"')}"`);
export const toSource = (tpl, opts) => [tpl, ...Object.entries(opts).map(([k, v]) => `${k}=${value(v)}`)].join(' ');
