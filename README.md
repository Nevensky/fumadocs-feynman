# fumadocs-feynman

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme-dark.svg">
  <img alt="Three Feynman diagrams drawn by fumadocs-feynman: the Fan–Migdal self-energy, the Fock self-energy standing up with a momentum arrow beside the Coulomb line, and an exciton bubble with a ladder of screened interactions." src=".github/assets/readme-light.svg">
</picture>

Feynman diagrams for [fumadocs](https://fumadocs.dev), written in ```` ```feynman ```` code blocks the way fumadocs
uses Mermaid. They become static SVG at build time. That means no client JavaScript and no layout engine, colours
that follow the light and dark themes, and mistakes reported as build warnings that name the line.

It is made for many-body (condensed-matter) physics: electrons and holes, phonons, photons, the bare and screened
Coulomb interaction, and templates for the self-energies, bubbles, ladders and vertices built from them. It draws
particle physics too: templates for tree-level scattering in the s, t and u channels, Compton scattering, pair
annihilation, and triangle and box loops, with gluon, scalar and ghost lines besides fermions and photons.

**[Documentation](https://nevensky.github.io/fumadocs-feynman/)**: installation, a quick start, guides, the reference
and every example.

## Install

In the folder of your fumadocs site, run:

```bash
npx --allow-git=root github:Nevensky/fumadocs-feynman init
```

`init` installs the package with your site's package manager, adds the remark plugin to its MDX options and the
`Feynman` component to its MDX components, and prints each change as a diff. With pnpm,
`pnpm dlx github:Nevensky/fumadocs-feynman init` does the same, and with bun,
`bunx github:Nevensky/fumadocs-feynman init`. The package comes from GitHub, as it is not published to npm. npm 12
refuses that unless allowed, which is what `--allow-git=root` does; earlier versions of npm ignore it.

It needs Node 18 or later and a fumadocs site with fumadocs-mdx 11 or later; if you have no site yet,
`npm create fumadocs-app` makes one. React is an optional peer: version 18 or 19 works, and with 19 the component puts
its stylesheet in `<head>` by itself.

### By hand

These are the changes `init` makes. First install the package:
`npm install github:Nevensky/fumadocs-feynman --allow-git=root` (the
[installation guide](https://nevensky.github.io/fumadocs-feynman/docs/installation#set-up-by-hand) has the commands
for pnpm, yarn and bun). Then add the remark plugin. With fumadocs-mdx 15, in `lib/source.ts`:

```diff
  import { defineDocs } from 'fumadocs-mdx/macro';
+ import { applyMdxPreset } from 'fumadocs-mdx/config';
+ import { remarkFeynman } from 'fumadocs-feynman/remark';

  const docs = defineDocs({
    dir: 'content/docs',
    docs: {
+     mdxOptions: applyMdxPreset({
+       remarkPlugins: (defaults) => [remarkFeynman, ...defaults],
+     }),
      schema: pageSchema,
```

A collection-level `mdxOptions` replaces fumadocs' defaults, so it goes through `applyMdxPreset`, which keeps them. With
fumadocs-mdx 11–14, add the plugin in `source.config.ts` instead:
`defineConfig({ mdxOptions: { remarkPlugins: [remarkFeynman] } })`.

Then register the component, in `components/mdx.tsx`:

```diff
  import defaultMdxComponents from 'fumadocs-ui/mdx';
  import type { MDXComponents } from 'mdx/types';
+ import { Feynman } from 'fumadocs-feynman/react';

  export function getMDXComponents(components?: MDXComponents) {
    return {
      ...defaultMdxComponents,
+     Feynman,
      ...components,
    } satisfies MDXComponents;
  }
```

## Write a diagram

````md
```feynman
fan-migdal dressed vertex=disk
```

```feynman source
a at (0, 0) disk; b at (2.8, 0) disk
leg a left; leg b right
a -> b fermion dressed "G" below
a -- b phonon dressed bulge=1.2 above "F"
```
````

A template draws a whole diagram from one line. The language places vertices on a grid and joins them with lines.
With `source` in the fence meta, the diagram is followed by its source. When the block uses a template, the source
comes in two tabs: **Template**, as written, and **By hand**, written out vertex by vertex.

## Features

- **Templates** for the standard diagrams:
  - self-energies (Fan–Migdal, Debye–Waller, Hartree, Fock, GW and GWΓ), lying down or standing up;
  - bubbles, RPA chains and excitons;
  - ladders of any number of lines (trions, biexcitons);
  - the T matrix and the Bethe–Salpeter and parquet equations;
  - vertex corrections and GT.
- **Momentum arrows** beside interaction lines, never on them: arrowheads mark fermions only.
- **Many-body notation and colours**: electrons blue, phonons amber, photons and Coulomb lines rose. Time runs from
  left to right.
- **Checked at build time**: an error names the file and line and suggests the fix. `strict: true` fails the build.
- **Theme-aware**: every colour is a CSS variable that follows fumadocs' light and dark themes.
- **Set up in one command**: `init` installs the package and adds it to a site's MDX setup, and shows the diff.
- **Outside fumadocs** too: `render()` returns HTML and standalone SVG, and `expand()` writes a template out by hand.

## Working on fumadocs-feynman

These commands are for working on the package and its documentation in a clone of this repository. A site that uses
the package needs none of them: see [Install](#install).

```bash
npm test             # the renderer, the language, every example, the error reporting and init's edits
npm run docs:install # the documentation site in docs/, which uses this package from the repository
npm run docs:dev     # serve the docs at http://localhost:3000
npm run docs:build   # build them (DOCS_EXPORT=1 builds a static site into docs/out)
npm run docs:gen     # regenerate the Examples pages and the template reference
```

| Path | What it is |
| --- | --- |
| `src/` | the renderer: `parse.js` (the language), `templates.js`, `expand.js` (By hand), `render.js` (SVG), `geometry.js`, `text.js` (labels), `theme.js` |
| `react/`, `remark/`, `types/`, `style.css` | the fumadocs integration and its type declarations |
| `cli/` | `fumadocs-feynman init`: `init.js` installs and reports, `edit.js` makes the changes to a site's files |
| `examples/examples.js` | the examples, shared by the tests, the docs and the gallery |
| `test/run.mjs` | the tests; `test/shots.mjs` renders every example to PNG, light and dark |
| `docs/` | the documentation site (fumadocs on Next.js) |
| `gallery/build.mjs` | a static gallery of every example, with a live playground |

Nothing needs Node on the host: every command also runs in Docker, for example
`docker run --rm -v "$PWD":/work -w /work node:22-bookworm-slim npm test`. The documentation site deploys itself to
GitHub Pages on every push to `main`.

## Support

fumadocs-feynman is free and open source. If it is useful to you or your group, you can support its development on
[thanks.dev](https://thanks.dev/u/gh/nevensky).

## Citing

If you use fumadocs-feynman in published work, please cite it. The **Cite this repository** button on the
repository's GitHub page gives the reference in APA and BibTeX, from [CITATION.cff](CITATION.cff).

## Author and licence

fumadocs-feynman is written by Dr. Neven Golenić ([@Nevensky](https://github.com/Nevensky)) and released under the
[MIT License](LICENSE). Copyright © 2026 Neven Golenić.
