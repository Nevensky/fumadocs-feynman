// fumadocs-feynman init: installs the package in a fumadocs site with the site's own package manager, adds the
// remark plugin to its MDX options and the Feynman component to its MDX components, and shows what it changed.

import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { addComponent, addRemarkPlugin, EditError } from './edit.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const REPO = /github\.com[/:]([^/]+\/[^/#.]+)/.exec(pkg.repository.url)[1];
/** What init installs: the GitHub repository, as the package is not on npm. */
export const SPEC = `github:${REPO}`;
const GIT_URL = `https://github.com/${REPO}.git`;
const DOCS = `${pkg.homepage.replace(/\/$/, '')}/docs`;
export const BY_HAND = `${DOCS}/installation#set-up-by-hand`;

export class InitError extends Error {}

const tty = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const bold = paint(1), dim = paint(2), red = paint(31), green = paint(32);

function readJSON(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** The site in `root`: its package.json must depend on fumadocs. */
export function findProject(root) {
  const json = readJSON(join(root, 'package.json'));
  if (!json) throw new InitError(`There is no package.json in ${root}. Run init in the folder of your fumadocs site.`);
  const deps = { ...json.dependencies, ...json.devDependencies };
  if (!Object.keys(deps).some((d) => d !== 'fumadocs-feynman' && /^(?:fumadocs-|@fumadocs\/)/.test(d))) {
    throw new InitError(`${join(root, 'package.json')} does not depend on fumadocs. Run init in the folder of your fumadocs site.`);
  }
  return { root, deps };
}

const SKIP = new Set(['node_modules', 'dist', 'build', 'out', 'coverage', 'public']);
const CODE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const MACRO = /['"]fumadocs-mdx\/macro['"]/;
// a default import of fumadocs-ui's MDX components
const COMPONENTS = /import\s+[\w$]+\s*(?:,\s*\{[^}]*\}\s*)?from\s*['"]fumadocs-ui\/mdx['"]/;

/**
 * The files to change: configs (each file that uses fumadocs-mdx/macro, and source.config.ts) and the modules that
 * build the MDX components from fumadocs-ui/mdx. Folders that start with a dot, node_modules and build output are
 * left out.
 */
export function findFiles(root) {
  const configs = [], components = [];
  const visit = (dir, depth) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(dir, e.name);
      if (e.isDirectory()) {
        if (depth < 6 && !e.name.startsWith('.') && !SKIP.has(e.name)) visit(path, depth + 1);
        continue;
      }
      if (!e.isFile() || !CODE.test(e.name) || /\.d\.[cm]?ts$/.test(e.name)) continue;
      let src;
      try {
        src = readFileSync(path, 'utf8');
      } catch {
        continue;
      }
      if (src.length > 500_000) continue;
      if (MACRO.test(src) || (depth === 0 && /^source\.config\.[cm]?[jt]s$/.test(e.name))) configs.push(path);
      if (COMPONENTS.test(src)) components.push(path);
    }
  };
  visit(root, 0);
  return { configs, components };
}

const LOCKFILES = [['pnpm-lock.yaml', 'pnpm'], ['yarn.lock', 'yarn'], ['bun.lock', 'bun'], ['bun.lockb', 'bun'], ['package-lock.json', 'npm'], ['npm-shrinkwrap.json', 'npm']];

/**
 * The site's package manager: the packageManager field or the lockfile, in its folder or one above it (a
 * workspace), up to the repository's root; else the one that ran init; else npm.
 */
export function detectPackageManager(root, env = process.env) {
  for (let dir = root; ; dir = dirname(dir)) {
    const field = /^(npm|pnpm|yarn|bun)@/.exec(readJSON(join(dir, 'package.json'))?.packageManager ?? '');
    if (field) return { name: field[1], why: `the packageManager field in ${relative(root, join(dir, 'package.json'))}` };
    const lock = LOCKFILES.find(([file]) => existsSync(join(dir, file)));
    if (lock) return { name: lock[1], why: relative(root, join(dir, lock[0])) };
    if (existsSync(join(dir, '.git')) || dirname(dir) === dir) break;
  }
  const agent = /^(pnpm|yarn|bun)\//.exec(env.npm_config_user_agent ?? '');
  return agent ? { name: agent[1], why: 'the command that ran init' } : { name: 'npm', why: 'no lockfile' };
}

const major = (version) => Number(/(\d+)/.exec(version ?? '')?.[1] ?? NaN);
const isGit = (spec) => /^(?:github:|git\+|git:)/.test(spec);

/** The command that installs `spec`, given the package manager and its version. */
export function installCommand(pm, version, spec) {
  if (pm === 'npm') return ['npm', ['install', spec, ...(isGit(spec) && major(version) >= 12 ? ['--allow-git=root'] : [])]];
  if (pm === 'yarn') return ['yarn', ['add', `fumadocs-feynman@${spec}`]];
  return [pm, ['add', spec]];
}

function run(cmd, args, cwd, capture = false) {
  const win = process.platform === 'win32';
  return spawnSync(cmd, win ? args.map((a) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)) : args, {
    cwd,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    // package managers are .cmd files on Windows, which run only through a shell
    shell: win,
    env: { ...process.env, COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' },
  });
}

/** A line diff of two texts, with one line of context around each change. */
export function diff(a, b) {
  const x = a.split('\n'), y = b.split('\n'), n = x.length, m = y.length;
  if (n * m > 4_000_000) return [];
  const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ops = [];
  for (let i = 0, j = 0; i < n || j < m; ) {
    if (i < n && j < m && x[i] === y[j]) ops.push([' ', x[i++], j++]);
    else if (i < n && (j === m || L[i + 1][j] >= L[i][j + 1])) ops.push(['-', x[i++]]);
    else ops.push(['+', y[j++]]);
  }
  const changed = (k) => ops[k] && ops[k][0] !== ' ';
  const out = [];
  let skipped = false;
  ops.forEach((op, k) => {
    if (changed(k) || changed(k - 1) || changed(k + 1)) {
      if (skipped && out.length) out.push(['…', '']);
      out.push(op);
      skipped = false;
    } else skipped = true;
  });
  return out;
}

function showDiff(before, after, out) {
  for (const [op, line] of diff(before, after)) {
    if (op === '+') out(green(`  + ${line}`));
    else if (op === '-') out(red(`  - ${line}`));
    else if (op === '…') out(dim('    …'));
    else out(dim(`    ${line}`));
  }
}

/** Plans the change to one file: { file, kind, before, after, changed } or { file, kind, error }. */
function planFile(file, kind) {
  const before = readFileSync(file, 'utf8');
  try {
    const { code, changed } = (kind === 'config' ? addRemarkPlugin : addComponent)(before);
    return { file, kind, before, after: code, changed };
  } catch (e) {
    if (!(e instanceof EditError)) throw e;
    return { file, kind, error: e.message };
  }
}

/**
 * Runs init. Returns the exit code: 0 when the site is set up, 1 when something is left to do by hand.
 * spec: what to install (the GitHub repository; tests install a local copy).
 */
export function init({ cwd = process.cwd(), dryRun = false, install = true, spec = SPEC, out = console.log } = {}) {
  const root = resolve(cwd);
  const project = findProject(root);
  out(bold(`Setting up fumadocs-feynman in ${root}`));

  const { configs, components } = findFiles(root);
  const plans = [...configs.map((f) => planFile(f, 'config')), ...components.map((f) => planFile(f, 'components'))];
  const name = (p) => relative(root, p.file);

  // the package
  let left = 0;
  const pm = detectPackageManager(root);
  const version = 'fumadocs-feynman' in project.deps ? null : run(pm.name, ['--version'], root, true).stdout?.trim() || null;
  const [cmd, args] = installCommand(pm.name, version, spec);
  if ('fumadocs-feynman' in project.deps) out(`\nfumadocs-feynman is in package.json already, so init does not install it.`);
  else if (dryRun) out(`\ninit would install the package with ${pm.name} (from ${pm.why}):\n  ${[cmd, ...args].join(' ')}`);
  else if (!install) out(`\nWith --no-install, init does not install the package. Install it with:\n  ${[cmd, ...args].join(' ')}`);
  else {
    out(`\nInstalling fumadocs-feynman with ${pm.name}${version ? ` ${version}` : ''} (from ${pm.why}):`);
    // Yarn 4 refuses packages from git until their repository is approved in approvedGitRepositories
    if (pm.name === 'yarn' && major(version) >= 2 && isGit(spec)) {
      const got = run('yarn', ['config', 'get', 'approvedGitRepositories', '--json'], root, true);
      let approved = null;
      try {
        approved = got.status === 0 ? JSON.parse(got.stdout) : null;
      } catch {}
      if (Array.isArray(approved) && !approved.includes(GIT_URL)) {
        out(dim(`$ yarn config set approvedGitRepositories --json '${JSON.stringify([...approved, GIT_URL])}'`));
        const set = run('yarn', ['config', 'set', 'approvedGitRepositories', '--json', JSON.stringify([...approved, GIT_URL])], root);
        if (set.status !== 0) out(red('Yarn did not take the setting; the install may be refused.'));
      }
    }
    out(dim(`$ ${[cmd, ...args].join(' ')}`));
    const r = run(cmd, args, root);
    if (r.status !== 0) {
      out(red(`\nThe install failed${r.error ? `: ${r.error.message}` : ''}. init changed no files.`));
      return 1;
    }
    // npm 12 refuses packages from git unless allowed, on every later install too
    if (pm.name === 'npm' && isGit(spec) && major(version) >= 12) {
      const npmrc = join(root, '.npmrc');
      const text = existsSync(npmrc) ? readFileSync(npmrc, 'utf8') : '';
      if (!/^\s*allow-git\s*=/m.test(text)) {
        appendFileSync(npmrc, `${text && !text.endsWith('\n') ? '\n' : ''}allow-git=root\n`);
        out(`Added allow-git=root to .npmrc, so that later installs fetch the package from GitHub too.`);
      }
    }
  }

  // the files
  for (const p of plans) {
    if (p.error) continue;
    if (!p.changed) out(`\n${name(p)} ${p.kind === 'config' ? 'has the remark plugin' : 'registers Feynman'} already.`);
    else {
      out(`\n${bold(name(p))}: ${p.kind === 'config' ? 'the remark plugin, in the MDX options' : 'the Feynman component'}`);
      showDiff(p.before, p.after, out);
      if (!dryRun) writeFileSync(p.file, p.after);
    }
  }
  // a file init could not change matters only when no file of its kind is set up
  for (const kind of ['config', 'components']) {
    const mine = plans.filter((p) => p.kind === kind);
    if (mine.some((p) => !p.error)) continue;
    left++;
    const what = kind === 'config' ? 'the remark plugin to the MDX options' : 'the Feynman component to the MDX components';
    if (!mine.length) {
      out(red(`\ninit found no ${kind === 'config' ? 'fumadocs-mdx config (a file that uses fumadocs-mdx/macro, or source.config.ts)' : 'module that builds the MDX components from fumadocs-ui/mdx'}.`));
    }
    for (const p of mine) out(red(`\ninit left ${name(p)} as it is: ${p.error}.`));
    out(`Add ${what} by hand: ${BY_HAND}`);
  }

  // React 18 cannot put the stylesheet in <head> by itself
  const react = readJSON(join(root, 'node_modules', 'react', 'package.json'))?.version ?? project.deps.react;
  if (major(react) < 19) out(`\nThis site uses React ${react}, so the stylesheet needs one more line: ${DOCS}/installation#on-react-18`);

  if (dryRun) out(`\n${bold('Nothing was changed')}: this was a dry run.`);
  else if (!left) {
    out(`\n${bold('Done.')} Write a diagram in a page of your docs:\n\n  \`\`\`feynman\n  fan-migdal\n  \`\`\`\n\nThe quick start: ${DOCS}/quick-start`);
  }
  return left ? 1 : 0;
}
