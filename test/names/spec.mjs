// The names the spec's table (the naming rules of the template reference and the templates guide) gives, written out from the table for
// the default build and the variants it lists, and facts that tie names to the drawing: which vertices a line joins.
// The names of a term are compared as sets; the order and the vertices are checked by FACTS and by the checker's
// numbering rule (N3).

const L4 = ['in1-leg', 'in2-leg', 'out1-leg', 'out2-leg'];
const self = (...x) => [['in-leg', 'out-leg', 'G', ...x]];
const range = (stem, a, b) => Array.from({ length: b - a + 1 }, (_, k) => `${stem}${a + k}`);

// [template, options, names per term]
export const SPEC = [
  ['propagator', {}, [['prop']]],
  ['dyson', {}, [['full'], ['free'], ['free', 'full']]],
  ['sigma', {}, [['in-leg', 'out-leg']]],
  ['fan-migdal', {}, self('F')],
  ['fan-migdal', { dir: 'left' }, self('F')],
  ['fan-migdal', { vertical: true }, self('F')],
  ['fan-migdal', { vertical: true, inner: 'chi' }, self('F1', 'F2')],
  ['fan-migdal', { vertical: true, inner: 'bubble' }, self('F1', 'F2', 'left', 'right')],
  ['fan-migdal', { vertical: true, inner: 'bubble', ladder: 2 }, self('F1', 'F2', ...range('left', 1, 3), ...range('right', 1, 3), 'W1', 'W2')],
  ['fan-migdal', { inner: 'chi' }, self('F1', 'F2')],
  ['fan-migdal', { inner: 'bubble' }, self('F1', 'F2', 'top', 'bottom')],
  ['fan-migdal', { inner: 'bubble', ladder: 2 }, self('F1', 'F2', ...range('top', 1, 3), ...range('bottom', 1, 3), 'W1', 'W2')],
  ['debye-waller', {}, [['in-leg', 'out-leg', 'F']]],
  ['gw', {}, self('W')], ['gw', { vertical: true }, self('W')], ['gw', { gamma: '\\Gamma' }, self('W')], ['gw', { gamma: '\\Gamma', dir: 'left' }, self('W')],
  ['gw', { vertical: true, gamma: '\\Gamma' }, self('W')], ['gw', { vertical: true, gamma: '\\Gamma', dir: 'left' }, self('W')],
  ['fock', {}, self('v')], ['fock', { vertical: true }, self('v')], ['fock', { vertical: true, inner: 'chi' }, self('v1', 'v2')],
  ['fock', { vertical: true, inner: 'bubble', ladder: 1 }, self('v1', 'v2', 'left1', 'left2', 'right1', 'right2', 'W1')],
  ['fock', { inner: 'chi' }, self('v1', 'v2')],
  ['fock', { inner: 'bubble', ladder: 1 }, self('v1', 'v2', 'top1', 'top2', 'bottom1', 'bottom2', 'W1')],
  ['hartree', {}, [['in-leg', 'out-leg', 'v', 'G']]],
  ['sigma2', { type: 'crossed' }, [['in-leg', 'out-leg', 'G1', 'G2', 'G3', 'F13', 'F24']]],
  ['sigma2', { type: 'rainbow' }, [['in-leg', 'out-leg', 'G1', 'G2', 'G3', 'F14', 'F23']]],
  ['sigma2', { type: 'sequential' }, [['in-leg', 'out-leg', 'G1', 'G2', 'G3', 'F12', 'F34']]],
  ['arcs', {}, [['in-leg', 'out-leg', 'G1', 'G2', 'G3', 'W13', 'W24']]],
  ['arcs', { above: '15 24', below: '36' }, [['in-leg', 'out-leg', ...range('G', 1, 5), 'W15', 'W24', 'W36']]],
  ['bubble', {}, [['top', 'bottom', 'in-leg', 'out-leg']]],
  ['bubble', { ext: 'none' }, [['top', 'bottom']]],
  ['bubble', { ladder: 2 }, [[...range('top', 1, 3), ...range('bottom', 1, 3), 'W1', 'W2', 'in-leg', 'out-leg']]],
  ['bubble', { gamma: '\\Gamma' }, [['top', 'bottom', 'in-leg', 'out-leg']]],
  ['rpa', { n: 1 }, [['top', 'bottom', 'in-leg', 'out-leg']]],
  ['rpa', { n: 3 }, [['top0', 'bottom0', 'top1', 'bottom1', 'top2', 'bottom2', 'in-leg', 'v1', 'v2', 'out-leg']]],
  ['rpa', { n: 2, ladder: 1 }, [['top0_1', 'top0_2', 'bottom0_1', 'bottom0_2', 'W0_1', 'top1_1', 'top1_2', 'bottom1_1', 'bottom1_2', 'W1_1', 'in-leg', 'v1', 'out-leg']]],
  ['exciton', { n: 0 }, [['top', 'bottom', 'in-leg', 'out-leg']]],
  ['exciton', {}, [[...range('top', 1, 4), ...range('bottom', 1, 4), 'W1', 'W2', 'W3', 'in-leg', 'out-leg']]],
  ['exciton', { n: 1, bubbles: 2 }, [['top0_1', 'top0_2', 'bottom0_1', 'bottom0_2', 'W0_1', 'top1_1', 'top1_2', 'bottom1_1', 'bottom1_2', 'W1_1', 'in-leg', 'D1', 'out-leg']]],
  ['ladder', { n: 1 }, [[...L4, 'W1']]],
  ['ladder', { n: 2 }, [[...L4, 'top', 'bottom', 'W1', 'W2']]],
  ['ladder', {}, [[...L4, 'top1', 'top2', 'bottom1', 'bottom2', 'W1', 'W2', 'W3']]],
  ['ladder', { crossed: true, channel: 'pp' }, [[...L4, 'top1', 'top2', 'bottom1', 'bottom2', 'W1', 'W2', 'W3']]],
  ['crossed', {}, [[...L4, ...range('top', 1, 3), ...range('bottom', 1, 3), ...range('U', 1, 4)]]],
  ['vertex-correction', {}, [['in-leg', 'top', 'out1-leg', 'out2-leg', 'bottom', 'F1']]],
  ['vertex-correction', { n: 3, crossed: true }, [['in-leg', ...range('top', 1, 3), 'out1-leg', 'out2-leg', ...range('bottom', 1, 3), 'F1', 'F2', 'F3']]],
  ['hedin-vertex', {}, [['in-leg', 'out1-leg', 'out2-leg'], ['in-leg', 'out1-leg', 'out2-leg'], ['in-leg', 'top', 'bottom', 'out1-leg', 'out2-leg']]],
  ['hedin-vertex', { ext: 'none' }, [['out1-leg', 'out2-leg'], ['out1-leg', 'out2-leg'], ['top', 'bottom', 'out1-leg', 'out2-leg']]],
  ['box', {}, [L4]],
  ['bse', {}, [L4, ['top', 'bottom'], [...L4, 'top', 'bottom']]],
  ['tmatrix', {}, [L4, [...L4, 'V'], [...L4, 'V', 'top', 'bottom']]],
  ['parquet', {}, [L4, L4, [...L4, 'top', 'bottom'], [...L4, 'left', 'right'], [...L4, 'top', 'bottom']]],
  ['gt', {}, [['outer', 'inner', ...range('W', 1, 5), 'G', 'in-leg', 'out-leg']]],
  ['gt', { form: 'box' }, [['G', 'in-leg', 'out-leg']]],
  ['gt', { form: 'box', n: 1 }, [['bottom', 'top', 'W1', 'G', 'in-leg', 'out-leg']]],
  ['gt', { form: 'box', n: 2 }, [['bottom1', 'bottom2', 'top1', 'top2', 'W1', 'W2', 'G', 'in-leg', 'out-leg']]],
  ['gt', { form: 'ladder', n: 2 }, [['bottom', 'top', 'W1', 'W2', 'G', 'in-leg', 'out-leg']]],
  ['gt', { form: 'ladder' }, [['bottom1', 'bottom2', 'top1', 'top2', 'W1', 'W2', 'W3', 'G', 'in-leg', 'out-leg']]],
  ['gt-bse', {}, [['G'], ['bottom1', 'bottom2', 'top1', 'top2', 'W1', 'W2', 'W3', 'G'], ['bottom', 'top', 'W1', 'G']]],
  ['nbody', {}, [['in1-leg', 'line1_1', 'line1_2', 'out1-leg', 'in2-leg', 'line2_1', 'line2_2', 'out2-leg', 'W1', 'W2', 'W3']]],
  ['nbody', { lines: 'e h e', rungs: '12 23 13' }, [['in1-leg', 'line1', 'out1-leg', 'in2-leg', 'line2', 'out2-leg1', 'out2-leg2', 'in3-leg', 'line3', 'out3-leg', 'W1', 'W2', 'W3']]],
  ['nbody', { lines: 'e h e', rungs: '13' }, [['in1-leg', 'out1-leg', 'line2_1', 'line2_2', 'in3-leg', 'out3-leg', 'W1']]],
  ['nbody', { lines: 'e h', rungs: '' }, [['line1', 'line2']]],
  ['trion', {}, [['in1-leg', 'line1_1', 'line1_2', 'out1-leg', 'in2-leg', ...range('line2_', 1, 4), 'out2-leg', 'in3-leg', 'line3_1', 'line3_2', 'out3-leg', ...range('W', 1, 5)]]],
  ['biexciton', {}, [['in1-leg', ...range('line1_', 1, 3), 'out1-leg', 'in2-leg', ...range('line2_', 1, 5), 'out2-leg', 'in3-leg', ...range('line3_', 1, 5), 'out3-leg', 'in4-leg', ...range('line4_', 1, 3), 'out4-leg', ...range('W', 1, 8)]]],
  ['s-channel', {}, [['in1-leg', 'in2-leg', 'prop', 'out1-leg', 'out2-leg']]],
  ['t-channel', {}, [['in1-leg', 'in2-leg', 'prop', 'out1-leg', 'out2-leg']]],
  ['u-channel', {}, [['in1-leg', 'in2-leg', 'prop', 'out1-leg', 'out2-leg']]],
  ['annihilation', { crossed: true }, [['in1-leg', 'in2-leg', 'prop', 'out1-leg', 'out2-leg']]],
  ['compton', { crossed: true }, [['in1-leg', 'prop', 'out1-leg', 'in2-leg', 'out2-leg']]],
  ['triangle-loop', {}, [['in-leg', 'loop1', 'loop2', 'loop3', 'out1-leg', 'out2-leg']]],
  ['triangle-loop', { fusion: true }, [['out-leg', 'loop1', 'loop2', 'loop3', 'in1-leg', 'in2-leg']]],
  ['box-loop', {}, [['loop1', 'loop2', 'loop3', 'loop4', 'in1-leg', 'in2-leg', 'out1-leg', 'out2-leg']]]
];

// [template, options, term index, line name, what it must be, test(e, term, h)] with helpers h.joins(e, a, b)
// (the line's two ends are the vertices a and b, by name or alias), h.touches(e, v), h.from(e, v)
const both = (opts) => [opts, { ...opts, dir: 'left' }];
export const FACTS = [
  // gt numbers by the paper's points, whatever dir= is
  ...both({}).flatMap((o) => [
    ['gt', o, 0, 'W1', 'joins C and D', (e, t, h) => h.joins(e, 'C', 'D')],
    ['gt', o, 0, 'W2', 'joins o1 and i1', (e, t, h) => h.joins(e, 'o1', 'i1')],
    ['gt', o, 0, 'W4', 'joins o3 and i3', (e, t, h) => h.joins(e, 'o3', 'i3')],
    ['gt', o, 0, 'W5', 'joins A and B', (e, t, h) => h.joins(e, 'A', 'B')],
    ['gt', o, 0, 'outer', 'joins D and A', (e, t, h) => h.joins(e, 'D', 'A')],
    ['gt', o, 0, 'inner', 'joins B and C', (e, t, h) => h.joins(e, 'B', 'C')],
    ['gt', o, 0, 'in-leg', 'reaches D', (e, t, h) => h.touches(e, 'D')],
    ['gt', o, 0, 'out-leg', 'reaches A', (e, t, h) => h.touches(e, 'A')]
  ]),
  ...both({ form: 'ladder', n: 3 }).flatMap((o) => [
    ...[1, 2, 3].map((k) => ['gt', o, 0, `W${k}`, `joins b${k} and t${k}`, (e, t, h) => h.joins(e, `b${k}`, `t${k}`)]),
    ['gt', o, 0, 'bottom1', 'joins b1 and b2', (e, t, h) => h.joins(e, 'b1', 'b2')],
    ['gt', o, 0, 'top2', 'joins t2 and t3', (e, t, h) => h.joins(e, 't2', 't3')],
    ['gt', o, 0, 'out-leg', 'reaches b1', (e, t, h) => h.touches(e, 'b1')],
    ['gt', o, 0, 'in-leg', 'reaches b3', (e, t, h) => h.touches(e, 'b3')]
  ]),
  ...both({ form: 'box', n: 2 }).flatMap((o) => [
    ['gt', o, 0, 'bottom2', 'joins b2 and T', (e, t, h) => h.joins(e, 'b2', 'T')],
    ['gt', o, 0, 'top1', 'joins t1 and t2', (e, t, h) => h.joins(e, 't1', 't2')],
    ['gt', o, 0, 'in-leg', 'reaches T', (e, t, h) => h.touches(e, 'T')]
  ]),
  // with no rung the legs reach T's corners: the electron goes out on the b1 side, the right (se) with dir=right
  ['gt', { form: 'box', n: 0 }, 0, 'out-leg', 'reaches T at se, on the right', (e) => [e.from, e.to].some((p) => p.node === 'T' && p.anchor === 'se')],
  ['gt', { form: 'box', n: 0, dir: 'left' }, 0, 'out-leg', 'reaches T at sw, on the left', (e) => [e.from, e.to].some((p) => p.node === 'T' && p.anchor === 'sw')],
  ['gt', { form: 'box', n: 0 }, 0, 'in-leg', 'reaches T at sw, on the left', (e) => [e.from, e.to].some((p) => p.node === 'T' && p.anchor === 'sw')],
  // arcs over one line by the places of their vertices
  ['sigma2', { type: 'crossed' }, 0, 'F13', 'joins in and v2', (e, t, h) => h.joins(e, 'in', 'v2')],
  ['sigma2', { type: 'crossed', dir: 'left' }, 0, 'F24', 'joins v1 and in (in is on the right)', (e, t, h) => h.joins(e, 'v1', 'in')],
  ['sigma2', { type: 'rainbow' }, 0, 'F14', 'joins in and out', (e, t, h) => h.joins(e, 'in', 'out')],
  ['arcs', { above: '15 24', below: '36' }, 0, 'W36', 'joins v3 and out', (e, t, h) => h.joins(e, 'v3', 'out')],
  // rungs by their end on the upper line
  ['ladder', { crossed: true }, 0, 'W1', 'leaves t1 (in1) for u3 (out2)', (e, t, h) => h.joins(e, 'in1', 'out2')],
  ['crossed', {}, 0, 'U2', 'leaves t2 for u3', (e, t, h) => h.joins(e, 't2', 'u3')],
  ['vertex-correction', { n: 3, crossed: true }, 0, 'F1', 'leaves A1 for B3', (e, t, h) => h.joins(e, 'A1', 'out2')],
  ['vertex-correction', { n: 3 }, 0, 'bottom1', 'ends at v (in)', (e, t, h) => h.touches(e, 'in')],
  ['vertex-correction', { n: 3 }, 0, 'top1', 'leaves v (in)', (e, t, h) => h.touches(e, 'in')],
  ['bubble', { ladder: 2 }, 0, 'bottom1', 'reaches a0 (in)', (e, t, h) => h.touches(e, 'in')],
  ['bubble', { ladder: 2 }, 0, 'W2', 'joins t0_2 and u0_2', (e, t, h) => h.joins(e, 't0_2', 'u0_2')],
  ['rpa', { n: 3 }, 0, 'v2', 'leads into bubble 2 (a2)', (e, t, h) => h.joins(e, 'b1', 'a2')],
  ['exciton', { n: 1, bubbles: 3 }, 0, 'D1', 'leads into bubble 1 (a1)', (e, t, h) => h.joins(e, 'b0', 'a1')],
  // standing up: from the bottom
  ...both({ vertical: true, inner: 'bubble', ladder: 2 }).flatMap((o) => [
    ['fan-migdal', o, 0, 'F1', 'joins a and c', (e, t, h) => h.joins(e, 'a', 'c')],
    ['fan-migdal', o, 0, 'F2', 'joins d and b', (e, t, h) => h.joins(e, 'd', 'b')],
    ['fan-migdal', o, 0, 'W1', 'joins l1 and r1', (e, t, h) => h.joins(e, 'l1', 'r1')],
    ['fan-migdal', o, 0, 'right1', 'joins r1 and c', (e, t, h) => h.joins(e, 'r1', 'c')],
    ['fan-migdal', o, 0, 'left3', 'joins l2 and d', (e, t, h) => h.joins(e, 'l2', 'd')],
    ['fan-migdal', o, 0, 'in-leg', 'reaches in', (e, t, h) => h.touches(e, 'in')]
  ]),
  // lying down: from the left
  ...both({ inner: 'bubble', ladder: 2 }).flatMap((o) => [
    ['fan-migdal', o, 0, 'F1', 'joins a and c', (e, t, h) => h.joins(e, 'a', 'c')],
    ['fan-migdal', o, 0, 'F2', 'joins d and b', (e, t, h) => h.joins(e, 'd', 'b')],
    ['fan-migdal', o, 0, 'W1', 'joins t1 and u1', (e, t, h) => h.joins(e, 't1', 'u1')],
    ['fan-migdal', o, 0, 'bottom1', 'joins u1 and c', (e, t, h) => h.joins(e, 'u1', 'c')],
    ['fan-migdal', o, 0, 'top3', 'joins t2 and d', (e, t, h) => h.joins(e, 't2', 'd')],
    ['fan-migdal', o, 0, 'in-leg', 'reaches in', (e, t, h) => h.touches(e, 'in')]
  ]),
  // nbody: rungs column by column, from the top in a column; a cut leg left to right
  ['nbody', { lines: 'e h e h', rungs: '34+12 13' }, 0, 'W1', 'joins lines 1 and 2', (e, t, h) => h.joins(e, 'v1_1', 'v2_1')],
  ['nbody', { lines: 'e h e h', rungs: '34+12 13' }, 0, 'W2', 'joins lines 3 and 4', (e, t, h) => h.joins(e, 'v3_1', 'v4_1')],
  ['nbody', { lines: 'e h e', rungs: '13 12' }, 0, 'in2-leg2', 'reaches in2', (e, t, h) => h.touches(e, 'in2')],
  ['nbody', { lines: 'e h e', rungs: '13 12' }, 0, 'in2-leg1', 'reaches no vertex', (e, t, h) => !h.touchesAny(e)],
  // particle physics: legs by their particle options, loops from the labelled side
  ['compton', { crossed: true }, 0, 'in2-leg', 'is the photon, reaching out', (e, t, h) => e.style === 'photon' && h.touches(e, 'out')],
  ['u-channel', {}, 0, 'out1-leg', 'leaves a (the upper vertex)', (e, t, h) => h.touches(e, 'a')],
  ['triangle-loop', {}, 0, 'loop1', 'carries loopLabel, from in to out1', (e, t, h) => e.opts.label === 't' && h.joins(e, 'in', 'out1')],
  ['triangle-loop', { fusion: true }, 0, 'loop1', 'carries loopLabel, from out to in1', (e, t, h) => e.opts.label === 't' && h.joins(e, 'out', 'in1')],
  ['box-loop', { loopLabel: 'f' }, 0, 'loop1', 'carries loopLabel, from in1 to out1', (e, t, h) => e.opts.label === 'f' && h.joins(e, 'in1', 'out1')],
  ['box-loop', {}, 0, 'loop2', 'joins out1 and out2 (clockwise)', (e, t, h) => h.joins(e, 'out1', 'out2')],
  ['tmatrix', {}, 2, 'top', 'runs into T', (e, t, h) => h.touches(e, 'T')],
  ['parquet', {}, 3, 'left', 'joins G and F on the left', (e) => e.from.node === 'G' && e.from.anchor === 'sw' && e.to.node === 'F' && e.to.anchor === 'nw'],
  ['hedin-vertex', {}, 2, 'top', 'runs into K', (e, t, h) => h.touches(e, 'K')],
  ['gw', { gamma: '\\Gamma', dir: 'left' }, 0, 'out-leg', 'reaches out (b)', (e, t, h) => h.touches(e, 'out')],
  ['gw', { vertical: true, gamma: '\\Gamma', dir: 'left' }, 0, 'out-leg', 'reaches out (b)', (e, t, h) => h.touches(e, 'out')],
  ['gw', { vertical: true, gamma: '\\Gamma' }, 0, 'W', 'reaches out (b), from the triangle', (e, t, h) => h.touches(e, 'out')],
  // the label options label the line the table says
  ['ladder', { n: 4, top: 'x' }, 0, 'top2', 'carries top=', (e) => e.opts.label === 'x'],
  ['ladder', { n: 1, top: 'x' }, 0, 'in1-leg', 'carries top=', (e) => e.opts.label === 'x'],
  ['vertex-correction', { n: 3, rungLabel: 'g' }, 0, 'F3', 'carries rungLabel=', (e) => e.opts.label === 'g'],
  ['gt', { rungLabel: 'w' }, 0, 'W5', 'carries rungLabel=', (e) => e.opts.label === 'w'],
  ['gt', { form: 'box', n: 2, rungLabel: 'w' }, 0, 'W1', 'carries rungLabel=', (e) => e.opts.label === 'w'],
  ['fan-migdal', { vertical: true, inner: 'chi', vtop: 'x' }, 0, 'F2', 'carries vtop=', (e) => e.opts.label === 'x'],
  ['fan-migdal', { vertical: true, inner: 'bubble', ladder: 1, chi: 'c' }, 0, 'left1', 'carries chi=', (e) => e.opts.label === 'c'],
  ['fock', { inner: 'chi', vtop: 'x' }, 0, 'v2', 'carries vtop=', (e) => e.opts.label === 'x'],
  ['fan-migdal', { inner: 'bubble', ladder: 1, chi: 'c' }, 0, 'top1', 'carries chi=', (e) => e.opts.label === 'c'],
  ['exciton', { n: 1, bubbles: 2 }, 0, 'D1', 'carries extLabel=', (e) => e.opts.label === 'D'],
  ['rpa', { n: 2, ladder: 1, top: 'x' }, 0, 'top0_1', 'carries top=', (e) => e.opts.label === 'x'],
  ['arcs', { above: '24 13', label: 'x' }, 0, 'W24', 'carries label= (the first pair written)', (e) => e.opts.label === 'x'],
  // the places a label given later takes
  ['fan-migdal', {}, 0, 'in-leg', 'records below', (e) => e.opts.place?.below === true && !e.opts.below],
  ['fan-migdal', { vertical: true }, 0, 'out-leg', 'records above', (e) => e.opts.place?.above === true],
  // in a mirror image the lines are marked mirrored (the renderer takes the right of a straight line that nothing
  // places), and keep the places they had
  ['gw', { gamma: '\\Gamma', dir: 'left' }, 0, 'in-leg', 'records below, mirrored', (e) => e.opts.place?.below === true && !e.opts.place.side && !e.opts.side && !e.opts.below && e.mirrored === true],
  ['gw', { vertical: true, gamma: '\\Gamma', dir: 'left' }, 0, 'in-leg', 'records below, mirrored', (e) => e.opts.place?.below === true && !e.opts.place.side && !e.opts.side && e.mirrored === true],
  ['gw', { vertical: true, gamma: '\\Gamma', dir: 'left', W: '' }, 0, 'W', 'mirrored, with no side of its own (the renderer takes its right)', (e) => e.mirrored === true && !e.opts.side && !e.opts.place?.side && !e.opts.label],
  ['gw', { vertical: true, gamma: '\\Gamma', W: '' }, 0, 'W', 'records no side (not mirrored)', (e) => !e.opts.side && !e.opts.place?.side && !e.mirrored],
  ['gw', { vertical: true, gamma: '\\Gamma' }, 0, 'out-leg', 'records above', (e) => e.opts.place?.above === true],
  ['fock', { inner: 'chi', mom: 'q', momside: 'out', v: '' }, 0, 'v2', 'records side=in', (e) => e.opts.place?.side === 'in' && e.opts.side == null],
  ['gt', {}, 0, 'W2', 'mirrored, with no place', (e) => e.mirrored === true && !e.opts.place && !e.opts.side],
  ['gt', { dir: 'left' }, 0, 'W2', 'records no place (not mirrored)', (e) => !e.opts.place && !e.mirrored],
  ['gt', {}, 0, 'in-leg', 'records below at the spin labels’ distance', (e) => e.opts.place?.below === true && e.opts.place.dist === 9.85],
  ['gt', { spin: false }, 0, 'outer', 'records side=out pos=0.85', (e) => e.opts.place?.side === 'out' && e.opts.place.pos === 0.85 && !e.opts.label],
  ['gt', { form: 'ladder' }, 0, 'bottom1', 'mirrored, with no place', (e) => e.mirrored === true && !e.opts.place],
  ['gt', { form: 'ladder', rungLabel: 'w' }, 0, 'W1', 'labelled with no side written: mirrored, the renderer takes its right', (e) => e.mirrored === true && e.opts.label === 'w' && !e.opts.side],
  ['triangle-loop', { fusion: true }, 0, 'loop2', 'mirrored, with no place', (e) => e.mirrored === true && !e.opts.place],
  ['triangle-loop', { fusion: true }, 0, 'in1-leg', 'records above, mirrored', (e) => e.opts.place?.above === true && !e.opts.place.side && e.opts.above && !e.opts.side && e.mirrored === true],
  ['triangle-loop', {}, 0, 'loop2', 'records no place', (e) => !e.opts.place],
  ['compton', {}, 0, 'prop', 'records below', (e) => e.opts.place?.below === true && !e.opts.below],
  // a side the template gives a line, with no place of its own, is kept as its place
  ['fock', {}, 0, 'G', 'records the right its label takes', (e) => e.opts.side === 'right' && e.opts.place?.side === 'right'],
  ['gw', {}, 0, 'G', 'records the right its label takes', (e) => e.opts.side === 'right' && e.opts.place?.side === 'right'],
  ['fock', { G: '' }, 0, 'G', 'records the right unlabelled too', (e) => e.opts.side === 'right' && e.opts.place?.side === 'right' && !e.opts.label],
  ['u-channel', {}, 0, 'out1-leg', 'records side=left', (e) => e.opts.place?.side === 'left'],
  ['nbody', { lines: 'e h e', rungs: '12 13' }, 0, 'W2', 'records pos=0.25 (it skips line 2)', (e) => e.opts.place?.pos === 0.25 && !e.opts.label],
  ['gw', { mom: 'q', momside: 'out' }, 0, 'W', 'records side=in', (e) => e.opts.place?.side === 'in' && e.opts.side === 'in'],
  ['fock', { vertical: true, inner: 'chi', mom: 'q', momside: 'out', v: '' }, 0, 'v2', 'records pos and mompos', (e) => e.opts.place?.pos === 0.75 && e.opts.place.mompos === 0.3 && e.opts.pos == null]
];
