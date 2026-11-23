#!/usr/bin/env node
// The fumadocs-feynman command. `init` sets the package up in a fumadocs site: see cli/init.js.

import { readFileSync } from 'node:fs';
import { init, InitError } from './init.js';

const HELP = `Usage: fumadocs-feynman init [options]

Sets up fumadocs-feynman in the fumadocs site in this folder. It installs the
package with the site's package manager, adds the remark plugin to the site's
MDX options and the Feynman component to its MDX components, and shows what it
changed.

Options:
  --dry-run      show what init would change, and change nothing
  --no-install   change the files, but do not install the package
  --cwd <dir>    the folder of the fumadocs site (default: this folder)
  -h, --help     show this help
  -v, --version  show the version`;

const args = process.argv.slice(2);
const options = {};
let command = null;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '-h' || a === '--help') command ??= 'help';
  else if (a === '-v' || a === '--version') command ??= 'version';
  else if (a === '--dry-run') options.dryRun = true;
  else if (a === '--no-install') options.install = false;
  else if (a === '--cwd' && args[i + 1]) options.cwd = args[++i];
  else if (a.startsWith('--cwd=')) options.cwd = a.slice(6);
  else if (!a.startsWith('-') && !command) command = a;
  else {
    console.error(`fumadocs-feynman: unknown option ${a}\n\n${HELP}`);
    process.exit(2);
  }
}

if (command === 'version') {
  console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
} else if (command === 'init') {
  // FUMADOCS_FEYNMAN_SPEC installs something else than the GitHub repository: the tests install a packed copy
  if (process.env.FUMADOCS_FEYNMAN_SPEC) options.spec = process.env.FUMADOCS_FEYNMAN_SPEC;
  try {
    process.exitCode = init(options);
  } catch (e) {
    if (!(e instanceof InitError)) throw e;
    console.error(e.message);
    process.exitCode = 1;
  }
} else {
  if (command && command !== 'help') console.error(`fumadocs-feynman: unknown command ${command}\n`);
  console.log(HELP);
  if (command && command !== 'help') process.exitCode = 2;
}
