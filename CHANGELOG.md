# Changelog

All notable changes to fumadocs-feynman are listed here. The project follows [semantic versioning](https://semver.org).

## Unreleased

- **`init` sets a site up in one command.** `npx --allow-git=root github:Nevensky/fumadocs-feynman init` (or
  `pnpm dlx` / `bunx`) installs the package with the site's package manager, adds `remarkFeynman` to the MDX options
  (`lib/source.ts` with fumadocs-mdx 15, `source.config.ts` with 11–14) and `Feynman` to the MDX components
  (`components/mdx.tsx`), and prints each change as a diff. It inserts lines and leaves the rest of each file as it
  was, a second run changes nothing, and a file it cannot read is left alone with a link to the manual steps. With
  npm 12 it adds `allow-git=root` to `.npmrc`, and with Yarn 4 it approves the repository in `.yarnrc.yml`, so that
  later installs work too. `--dry-run` shows the changes without making them.
- **Installation guide** rewritten around `init`. The manual steps follow it as diffs of the files a fumadocs site has
  already, so that it is clear what to add.
- **The same vertex names in the templates.** The vertex where the particle, or the external line, comes in is `in`,
  and the one where it goes out is `out`; where the lines come in at several vertices, those are `in1`, `in2`, … and
  `out1`, `out2`, …, numbered from the top. A statement after a template can label a vertex or attach a line to it
  without knowing how the template is built. A vertex that is both (`S` of `sigma`, `v` of `debye-waller`, `a` of
  `hartree`), and the vertices of `gt` and of the exchange diagrams, keep their names, with `in` and `out` (`in1`,
  `out1`, `in2` and `out2` in the exchange diagrams) as other names, which `grid` writes in brackets; `box`,
  `propagator` and the box form of `gt` have no `in`. The earlier names (`a` and `b`, `a0` and `b0`, `v0` and `v3`,
  `A` and `B` of `vertex-correction`, …) still work, and By hand and `grid` write the new ones.
- **Breaking: a template that would take a name its term has already is an error,** as a vertex or as another name
  for one: two templates in one term, or a template after a vertex `in` of your own (a vertex of yours with one of its
  earlier names, such as `a` before `fock`, keeps that name). Before, the template's vertex replaced the earlier one
  without a word. A line between two names of one vertex (`in -- a` after `hartree`) is an error too, unless it is a
  `loop`. After a template, `in at x,y` (or `out`, `in1`, …) now places the template's vertex anew instead of a new
  vertex of yours: a block that names its own vertices `in`, `out` or `in1` next to a template has to rename them.
- **The template reference** lists the vertices of each template's example, with the earlier names that still work,
  and gives each default as it is drawn (`G^0`, or `G` with `dressed`, on the electron line, where it was blank).
- **Breaking, in code:** a term built by a template has its vertices under the new names: find one by any name with
  `term.vertex(name)`, as `term.nodes.get('a')` no longer finds `fock`'s `in`. `Term.aliases` holds the other names,
  and `TemplateSpec.drawn` the defaults as drawn.
- **Every line a template draws has a name, and a statement changes the line by it.** The names follow the same rules
  in every template: the symbol of what the template draws there (`G`, `F`, `D`, `W`, `v`, `U`), numbered from the
  left where a count sets how many there are (`W1`, `W2`, …), an arc over one electron line by the vertices it joins
  (`F13` and `F24` in `sigma2 crossed`), `in-leg` and `out-leg` for the external lines (`in1-leg`, … where there are
  several), and roles such as `top` and `bottom` where electron lines run together. After the template, the name
  followed by the words a line takes changes that line in place: `F photon "D"`, `F below`, `in-leg "n\mathbf{k}"`,
  `out-leg none` to leave it out, `dressed=false`, `flip`. A label given this way without a place goes where the
  template's own option would put it, even after `""` took it away, keeps a `pos=` written before, and on a line
  curved by name goes outside the arc unless the template puts it left or right of the line and no `above` or `below`
  places the arc; a `side=` of your own, or `above` or `below` on a straight line, replaces the template's side and
  keeps its place along the line. A momentum arrow given this way to a line without a label goes opposite where its
  label would go, and at its place along the line; the template's own arrow given again stays where it is, and the
  order of such statements does not matter. In a mirror image, a label or a momentum arrow given this way is mirrored
  too, a label still moves clear of another, and a triangle without a `dir=` points left. The arrow follows the style:
  a line restyled as a phonon, a photon or another style that takes no arrow loses it, a boson line made a `fermion`
  gains one along its written direction, and a line made a `scalar`, `boson` or `plain` line keeps the arrow it has. A
  name without its number, such as `W`, changes every line it numbers. On the template line, an option named like a
  line sets its label: `sigma2 crossed G2="k-q"`. After an equation template, a statement now changes the vertex or
  line of that name in every term; before, any statement there was an error. `name=` names a line or a leg written by
  hand. By hand writes each line with its `name=` and leaves out a line changed to `none`, `grid` writes the names in
  violet, and the template reference lists the vertices and the lines of each example, term by term for an equation,
  and the part each option sets. In code, `Term.edge()` takes the name as a fifth argument, `Term.lines()` finds lines
  by name, and a line in `Term.edges` carries `name`, `changed`, `hidden`, `mirrored` and `placed`; a vertex in
  `Term.nodes` carries `mirrored`.
- **A label keeps clear of the labels before it and of vertices.** A label whose side is not given (no `side=`,
  `above` or `below`) that would land on the label of a line written before it, or on a vertex, goes to the other
  side of its line when that side is clear; otherwise it stays. A loop's label stays outside its loop. Labels are
  placed in the order of their lines, so a diagram changes only when its block does.
- **A momentum arrow keeps clear of labels, vertices, other lines and other momentum arrows.** Where its head or its
  label would land on one, or where it would lie inside an arc too tight for it (within 4 px of the arc's centre), it
  goes to the first clear place: the other side of its line (out of an arc, past a label there), then along its line,
  or straight inside a small arc; a loop's arrow stays where it is. `momside=` keeps its side, and `mompos=` its place
  along the line, and `momside=in` on a template keeps its arrow inside. Before, q could land on a neighbouring rung's
  W, and in a tight arc the arrow turned inside out. A template's `momside=out` arrow stays outside its arc when a
  change by name turns the arc over, and `mom=0` draws an arrow labelled 0.
- **By hand draws what the template draws in more cases, and writes less.** A half circle given with `bulge=` on a
  line whose ends By hand rounds, the zigzags and dashes of `vertex-correction` at 56 px, the arc of a half circle, an
  arrowhead pointing left, a lens lying down, a triangle in a mirror image, a `marker=none` on a style of yours that
  has a cross, and the grid of a drawing that ends on a whole unit now come out the same in both. A template's own
  numbers are rounded to the four decimals By hand writes, so that a label moves clear of another in the copy where it
  does in the template, and a number of yours that four decimals would change is written as you gave it. Options that
  place nothing are left out: `side=` on a line with no label and no momentum arrow (or one that `momside=` places),
  unless `grid` places the line's name there, `dist=` without a label, `pos=` without a label unless a momentum arrow
  or, with `grid`, the line's name sits at it, `arrowpos=` on a line without an arrow or with its arrow at an end,
  `arrow=end` or `arrow=start` on a line without an arrow, `bare` or `dressed` where the style is so already, a vertex
  label's `pos=` where the shape puts its label anyway, a shape's own size and colour, an option a vertex's shape does
  not use (the `w=` and `h=` of a box made a triangle), a loop's `dir=up`, and `marker=none` on a style without a
  marker. A side that a template gives a line without a word, such as the right of a straight line in a mirror image,
  is written where a line written by hand would end up on another.
- **Flags take `true` or `false`.** On a line or a leg, every flag but `above`, `below`, `bend`, `arc` and `ccw` may
  be written with a value, as in `dressed=false`, which a change by name uses to turn off a flag that a template set.
  `double=false` draws a double style, such as `screened`, with one strand. A value other than `true` or `false` is
  an error. By hand writes `FLAG=false` only where the style itself has the flag.
- **Charge vertices have a colour of their own.** The token `charge` (`--feyn-charge`) is a green, `#49a078` in light
  and dark mode; charge vertices were dots in ink.
- **Electron–phonon vertices have a colour of their own.** The token `eph` (`--feyn-eph`) is a pale yellow, `#f6e27f`;
  labels drawn in it take `eph-text` (`#8c6d0b` in light mode, the yellow in dark mode). `eph` vertices were in the
  phonon amber, which phonon lines keep.
- **A diagram inside the interaction lying down.** `fock` and `fan-migdal` take `inner=chi` and `inner=bubble` without
  `vertical` too, with `chi=`, `vtop=`, `momtop=`, `ladder=`, `rung=` and `rungLabel=`: the interaction rises from
  `in`, crosses the top through the inner diagram and comes down to `out`, each piece a quarter turn. The diagram is
  as wide as that takes unless `width=` is given: narrower, the pieces rise more steeply, and a width too small is an
  error that names the smallest that fits; wider, they flatten until they leave the line at 60°, and the inner diagram
  then rises with the width. The pieces are `F1` and `F2` (`v1` and `v2`), left and right; the bubble's lines are
  `top` and `bottom`, its rung ends `t1`, `u1`, …. These options were errors without `vertical`; only `height=` still
  needs it.
- **Σ = iGWΓ standing up.** `gw vertical gamma=` was an error; it now stands up as the other self-energies do, with
  Γ at the foot, where the electron comes in, and W straight up from its tip. `dir=left` mirrors it, and `height=`
  counts from the electron line.

## 0.1.0

The first release.

- **Feynman code blocks.** ```` ```feynman ```` blocks in MDX become static SVG at build time. The remark plugin
  (`fumadocs-feynman/remark`) checks every block and turns it into a `<Feynman>` server component
  (`fumadocs-feynman/react`). No client JavaScript is shipped.
- **A small language.** Vertices on a coarse grid, lines with styles and labels, legs, loops, arcs placed with
  `above` / `below` and `bulge=`, anchors on boxes and blobs, text and captions, and equations with `=`, `+` and rows.
  Labels take a TeX subset.
- **Templates** for the standard diagrams:
  - propagators and Dyson equations;
  - the Fan–Migdal, Debye–Waller, Hartree, Fock and GW self-energies, lying down or standing up, with response
    functions and bubbles inside the interaction;
  - GWΓ, second-order diagrams and the exchange diagrams of Hedin's expansion;
  - bubbles, RPA chains and excitons;
  - ladders of any number of lines (trions, biexcitons);
  - the T matrix, Bethe–Salpeter and parquet equations, vertex corrections and Hedin's vertex;
  - the GT self-energy;
  - for particle physics: tree-level scattering in the s, t and u channels, Compton scattering, pair annihilation,
    and triangle and box loops.
- **Momentum arrows.** `mom=` puts a grey arrow beside a line, never on it: arrowheads mark fermions only. On the
  self-energy templates it points towards the vertex where the electron enters (the k+q convention); `momdir=back`
  turns it round.
- **Copy button.** With the plugin's `copy` option (or a fence's bare word `copy`), a button at the top right of a
  diagram shows on hover and copies it as a PNG and as SVG markup. It is a small client component and off by
  default, so that out of the box no JavaScript ships.
- **By hand.** `expand()` writes any block out vertex by vertex. With `source` in the fence meta, a block shows its
  source in Template and By hand tabs.
- **Checked at build time.** An error becomes a build warning that names the file and line and suggests the fix,
  and an error box on the page. `strict: true` turns warnings into build errors.
- **Theming.** Every colour is a CSS variable that follows the fumadocs light and dark themes. Labels use the KaTeX
  fonts when the page loads them, and a prime is set as TeX sets it (`G'` is `G^{\prime}`, raised and smaller), so
  it reads as a prime in KaTeX's fonts as well as in text fonts. Strokes and type keep their size at any `unit`.
- **Documentation site** in `docs/`, with installation, a quick start, guides, a reference generated from the code,
  and every example.
