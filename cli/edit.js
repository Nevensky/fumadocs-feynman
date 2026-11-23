// The two edits `fumadocs-feynman init` makes to a fumadocs site: remarkFeynman into the MDX options of its
// fumadocs-mdx config, and Feynman into its MDX components. Each inserts text into the file, so that the rest of it
// keeps its formatting. A small scanner finds the place: it knows comments, strings, template literals and regular
// expressions, so that brackets inside them do not count. When a file is not shaped the way fumadocs' templates are,
// nothing in it changes, and the EditError says why, for the user to finish by hand.

export class EditError extends Error {}

const REMARK = 'fumadocs-feynman/remark';
const REACT = 'fumadocs-feynman/react';
const MDX_CONFIG = 'fumadocs-mdx/config';
const MDX_MACRO = 'fumadocs-mdx/macro';
const MDX_COMPONENTS = 'fumadocs-ui/mdx';

// ---- the scanner ----

const ID_START = /[\p{ID_Start}$_]/u;
const ID_PART = /[\p{ID_Continue}$\u200c\u200d]/u;
// after one of these words, a / starts a regular expression rather than a division
const BEFORE_REGEX = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);
const CLOSE = { '(': ')', '[': ']', '{': '}' };

function regexMayFollow(prev) {
  if (!prev) return true;
  if (prev.t === 'p') return prev.v !== ')' && prev.v !== ']';
  return prev.t === 'id' && BEFORE_REGEX.has(prev.v);
}

function endOfString(src, i) {
  for (let j = i + 1; j < src.length; j++) {
    if (src[j] === '\\') j++;
    else if (src[j] === src[i]) return j + 1;
    else if (src[j] === '\n') break;
  }
  throw new EditError('a string in it does not end');
}

function endOfRegex(src, i) {
  let inClass = false;
  for (let j = i + 1; j < src.length; j++) {
    const c = src[j];
    if (c === '\\') j++;
    else if (c === '\n') break;
    else if (inClass) inClass = c !== ']';
    else if (c === '[') inClass = true;
    else if (c === '/') {
      for (j++; j < src.length && /\w/.test(src[j]); j++);
      return j;
    }
  }
  throw new EditError('a regular expression in it does not end');
}

function endOfTemplate(src, i) {
  for (let j = i + 1; j < src.length; j++) {
    const c = src[j];
    if (c === '\\') j++;
    else if (c === '`') return j + 1;
    else if (c === '$' && src[j + 1] === '{') {
      // the expression runs to the } that closes it
      const next = lexer(src, j + 2);
      let depth = 0, tok;
      for (tok = next(); tok; tok = next()) {
        if (tok.t !== 'p') continue;
        if (tok.v === '{') depth++;
        else if (tok.v === '}') {
          if (depth === 0) break;
          depth--;
        }
      }
      if (!tok) break;
      j = tok.e - 1;
    }
  }
  throw new EditError('a template literal in it does not end');
}

/** Returns a function that gives the next token from `start` on, or null at the end: { t, v, s, e }. */
function lexer(src, start = 0) {
  let i = start === 0 && src.startsWith('#!') ? Math.max(src.indexOf('\n'), 0) : start;
  let prev = null;
  return function next() {
    for (;;) {
      if (i >= src.length) return null;
      const c = src[i];
      if (c === '/' && src[i + 1] === '/') {
        const e = src.indexOf('\n', i);
        i = e < 0 ? src.length : e;
      } else if (c === '/' && src[i + 1] === '*') {
        const e = src.indexOf('*/', i + 2);
        if (e < 0) throw new EditError('a comment in it does not end');
        i = e + 2;
      } else if (/\s/.test(c)) i++;
      else break;
    }
    const s = i, c = src[i];
    let t = 'p', e = i + 1;
    if (c === '"' || c === "'") { t = 'str'; e = endOfString(src, i); }
    else if (c === '`') { t = 'tpl'; e = endOfTemplate(src, i); }
    else if (c === '/' && regexMayFollow(prev)) { t = 're'; e = endOfRegex(src, i); }
    else if (ID_START.test(c)) { t = 'id'; while (e < src.length && ID_PART.test(src[e])) e++; }
    else if (/\d/.test(c) || (c === '.' && /\d/.test(src[i + 1] ?? ''))) { t = 'num'; while (e < src.length && /[\w.]/.test(src[e])) e++; }
    else if (src.startsWith('...', i)) e = i + 3;
    else if (src.startsWith('=>', i)) e = i + 2;
    i = e;
    return (prev = { t, v: t === 'str' ? src.slice(s + 1, e - 1) : src.slice(s, e), s, e });
  };
}

export function tokenize(src) {
  const next = lexer(src), toks = [];
  for (let t = next(); t; t = next()) toks.push(t);
  return toks;
}

function balanced(toks) {
  const want = [];
  for (const { t, v } of toks) {
    if (t !== 'p') continue;
    if (CLOSE[v]) want.push(CLOSE[v]);
    else if ((v === ')' || v === ']' || v === '}') && want.pop() !== v) return false;
  }
  return want.length === 0;
}

/** The index of the bracket that closes the one at toks[i]. */
function match(toks, i) {
  const want = [];
  for (let k = i; k < toks.length; k++) {
    const { t, v } = toks[k];
    if (t !== 'p') continue;
    if (CLOSE[v]) want.push(CLOSE[v]);
    else if (v === ')' || v === ']' || v === '}') {
      if (want.pop() !== v) throw new EditError('its brackets do not match');
      if (!want.length) return k;
    }
  }
  throw new EditError('a bracket in it is not closed');
}

const isP = (tok, v) => tok?.t === 'p' && tok.v === v;

/** The properties of the object literal that opens at toks[open]. */
function readObject(toks, open) {
  const close = match(toks, open);
  const props = [];
  for (let k = open + 1; k < close; ) {
    let end = k, depth = 0;
    for (; end < close; end++) {
      const { t, v } = toks[end];
      if (t !== 'p') continue;
      if (CLOSE[v]) depth++;
      else if (v === ')' || v === ']' || v === '}') depth--;
      else if (v === ',' && depth === 0) break;
    }
    if (end > k) props.push(readProp(toks, k, end));
    k = end + 1;
  }
  return { open, close, props };
}

function readProp(toks, s, e) {
  const first = toks[s];
  if (isP(first, '...')) return { kind: 'spread', s, e };
  const key = first.t === 'id' || first.t === 'str' || first.t === 'num' ? first.v : null;
  if (key !== null && isP(toks[s + 1], ':')) return { kind: 'value', key, s, e, value: s + 2 };
  return { kind: key !== null && e === s + 1 ? 'shorthand' : 'other', key, s, e };
}

/** What the expression toks[s..e) is: an object, an array, a call, or an arrow function that returns an array. */
function readValue(toks, s, e) {
  const t = toks[s];
  if (!t || s >= e) return { kind: 'none' };
  if (isP(t, '{') && match(toks, s) === e - 1) return { kind: 'object', open: s };
  if (isP(t, '[') && match(toks, s) === e - 1) return { kind: 'array', open: s };
  if (t.t === 'id' && isP(toks[s + 1], '(') && match(toks, s + 1) === e - 1) return { kind: 'call', callee: t.v, open: s + 1 };
  const arrow = t.t === 'id' && t.v !== 'async' ? s + 1 : isP(t, '(') ? match(toks, s) + 1 : -1;
  if (arrow > 0 && isP(toks[arrow], '=>') && isP(toks[arrow + 1], '[') && match(toks, arrow + 1) === e - 1) return { kind: 'arrow', open: arrow + 1 };
  return { kind: 'other' };
}

// ---- imports ----

/** The import declarations at the top of a module (after any directives), and where they end. */
function readImports(src) {
  const next = lexer(src), buf = [];
  const at = (k) => {
    while (buf.length <= k) {
      const t = next();
      if (!t) return undefined;
      buf.push(t);
    }
    return buf[k];
  };
  const is = (k, v) => isP(at(k), v);
  const word = (k, v) => at(k)?.t === 'id' && at(k).v === v;
  const list = [];
  let k = 0, end = 0;
  // directives, such as 'use client'
  while (at(k)?.t === 'str') {
    end = at(k++).e;
    if (is(k, ';')) end = at(k++).e;
  }
  while (word(k, 'import') && !is(k + 1, '(') && !is(k + 1, '.')) {
    const imp = { s: at(k).s, names: [], def: null, ns: null, type: false, semi: false };
    k++;
    if (word(k, 'type') && !word(k + 1, 'from') && !is(k + 1, ',')) { imp.type = true; k++; }
    if (at(k)?.t !== 'str') {
      if (at(k)?.t === 'id') {
        imp.def = at(k++).v;
        if (is(k, ',')) k++;
      }
      if (is(k, '*') && word(k + 1, 'as') && at(k + 2)?.t === 'id') { imp.ns = at(k + 2).v; k += 3; }
      else if (is(k, '{')) {
        let seg = [];
        for (k++; !is(k, '}'); k++) {
          if (!at(k)) throw new EditError('an import in it does not end');
          if (is(k, ',')) { addName(imp, seg); seg = []; }
          else seg.push(at(k));
        }
        addName(imp, seg);
        k++;
      }
      if (!word(k, 'from')) throw new EditError('an import in it could not be read');
      k++;
    }
    if (at(k)?.t !== 'str') throw new EditError('an import in it could not be read');
    const spec = at(k++);
    Object.assign(imp, { from: spec.v, quote: src[spec.s], e: spec.e });
    // import attributes: with { type: 'json' }
    if ((word(k, 'with') || word(k, 'assert')) && is(k + 1, '{')) {
      while (!is(k, '}')) if (!at(k++)) throw new EditError('an import in it does not end');
      imp.e = at(k++).e;
    }
    if (is(k, ';')) { imp.e = at(k++).e; imp.semi = true; }
    list.push(imp);
    end = imp.e;
  }
  return { list, end };
}

function addName(imp, seg) {
  if (!seg.length) return;
  let type = false;
  if (seg.length > 1 && seg[0].v === 'type' && seg[1].v !== 'as') { type = true; seg = seg.slice(1); }
  const imported = seg[0].v;
  imp.names.push({ imported, local: seg[1]?.v === 'as' ? seg[2]?.v : imported, type });
}

/** The local name of an import, or null. */
function localName({ list }, from, imported) {
  for (const imp of list) {
    if (imp.from !== from || imp.type) continue;
    const n = imp.names.find((x) => x.imported === imported && !x.type);
    if (n) return n.local;
  }
  return null;
}

/** New import lines after the last import, in the file's quotes and with or without its semicolons. */
function importEdit(imports, lines) {
  const last = imports.list[imports.list.length - 1];
  const q = last?.quote ?? "'", semi = last ? last.semi : true;
  const text = lines.map(([names, from]) => `import { ${names.join(', ')} } from ${q}${from}${q}${semi ? ';' : ''}`).join('\n');
  return imports.end === 0 ? { pos: 0, text: `${text}\n\n` } : { pos: imports.end, text: `\n${text}` };
}

// ---- inserting ----

function lineIndent(src, pos) {
  return /^[ \t]*/.exec(src.slice(src.lastIndexOf('\n', pos - 1) + 1))[0];
}

/** The file's step of indentation: a tab, or the smallest run of spaces that starts a line (not a comment's *). */
function indentUnit(src) {
  let best = null;
  for (const m of src.matchAll(/^([ \t]+)[^\s*]/gm)) {
    if (m[1].startsWith('\t')) return '\t';
    if (!best || m[1].length < best.length) best = m[1];
  }
  return best ?? '  ';
}

/**
 * Inserts a property at the start of an object literal: on a line of its own when the object spreads over lines,
 * and inline when it is on one line. render(indent, unit, multiline) writes the property, without a comma.
 */
function insertProp(src, toks, obj, unit, render) {
  const open = toks[obj.open], close = toks[obj.close];
  const first = obj.props.length ? toks[obj.props[0].s] : close;
  if (src.slice(open.e, first.s).includes('\n')) {
    const indent = obj.props.length ? lineIndent(src, first.s) : lineIndent(src, open.s) + unit;
    return { pos: open.e, text: `\n${indent}${render(indent, unit, true)},` };
  }
  if (!obj.props.length) {
    const base = lineIndent(src, open.s);
    return { pos: open.e, text: `\n${base}${unit}${render(base + unit, unit, true)},\n${base}` };
  }
  return { pos: open.e, text: ` ${render('', unit, false)},${src[open.e] === ' ' ? '' : ' '}` };
}

/** Inserts an item at the start of the array literal that opens at toks[open]. */
function prepend(src, toks, open, item) {
  const o = toks[open];
  if (match(toks, open) === open + 1) return { pos: o.e, text: item };
  const first = toks[open + 1];
  return src.slice(o.e, first.s).includes('\n')
    ? { pos: o.e, text: `\n${lineIndent(src, first.s)}${item},` }
    : { pos: first.s, text: `${item}, ` };
}

function apply(src, edits) {
  const sorted = edits.map((e, i) => ({ ...e, i })).sort((a, b) => b.pos - a.pos || b.i - a.i);
  let out = src;
  for (const { pos, text } of sorted) out = out.slice(0, pos) + text + out.slice(pos);
  return out;
}

/** Runs an edit on text with LF line ends, and gives the result the file's own line ends. */
function withLineEnds(src, edit) {
  const crlf = src.includes('\r\n');
  const r = edit(crlf ? src.replace(/\r\n/g, '\n') : src);
  return crlf && r.changed ? { ...r, code: r.code.replace(/\n/g, '\r\n') } : { ...r, code: r.changed ? r.code : src };
}

// ---- the edits ----

const presetProp = (preset, name) => (ind, u, multi) => multi
  ? `mdxOptions: ${preset}({\n${ind}${u}remarkPlugins: (defaults) => [${name}, ...defaults],\n${ind}})`
  : `mdxOptions: ${preset}({ remarkPlugins: (defaults) => [${name}, ...defaults] })`;
const docsProp = (preset, name) => (ind, u, multi) => multi
  ? `docs: {\n${ind}${u}${presetProp(preset, name)(ind + u, u, true)},\n${ind}}`
  : `docs: { ${presetProp(preset, name)('', u, false)} }`;
const globalProp = (name) => (ind, u, multi) => multi
  ? `mdxOptions: {\n${ind}${u}remarkPlugins: [${name}],\n${ind}}`
  : `mdxOptions: { remarkPlugins: [${name}] }`;

/**
 * Adds remarkFeynman to a fumadocs-mdx config: the docs collections of a fumadocs-mdx/macro file (lib/source.ts in
 * fumadocs-mdx 15), or source.config.ts. Returns { code, changed }; changed is false when the plugin is there already.
 */
export function addRemarkPlugin(source) {
  return withLineEnds(source, (src) => {
    const imports = readImports(src);
    const toks = tokenize(src);
    if (!balanced(toks)) throw new EditError('it could not be read');
    const inBody = (k) => toks[k].s >= imports.end;
    const plugin = localName(imports, REMARK, 'remarkFeynman');
    if (plugin && toks.some((t, k) => inBody(k) && t.t === 'id' && t.v === plugin)) return { changed: false };
    const name = plugin ?? 'remarkFeynman';
    const preset = localName(imports, MDX_CONFIG, 'applyMdxPreset');
    const unit = indentUnit(src);
    const edits = [];
    let usesPreset = false;
    // the calls of fn: the index of each call's (
    const calls = (fn) => fn
      ? toks.flatMap((t, k) => (inBody(k) && t.t === 'id' && t.v === fn && isP(toks[k + 1], '(') && !isP(toks[k - 1], '.') ? [k + 1] : []))
      : [];
    const valueOf = (prop) => (prop?.kind === 'value' ? readValue(toks, prop.value, prop.e) : { kind: 'other' });

    // remarkPlugins in an object of MDX options. withDefaults: the object goes to applyMdxPreset, whose
    // remarkPlugins function gets fumadocs' default plugins
    const options = (obj, withDefaults) => {
      const rp = obj.props.find((p) => p.key === 'remarkPlugins');
      if (!rp) {
        edits.push(insertProp(src, toks, obj, unit, () => (withDefaults ? `remarkPlugins: (defaults) => [${name}, ...defaults]` : `remarkPlugins: [${name}]`)));
        return;
      }
      const v = valueOf(rp);
      if (v.kind !== 'array' && v.kind !== 'arrow') throw new EditError('its remarkPlugins is not an array or a function that returns one');
      edits.push(prepend(src, toks, v.open, name));
    };

    // the MDX options of one collection. A collection-level mdxOptions replaces fumadocs' defaults, so a new one goes
    // through applyMdxPreset, which keeps them
    const collection = (obj) => {
      const compiler = obj.props.find((p) => p.key === 'compiler' && p.kind === 'value');
      if (compiler && toks[compiler.value]?.v === 'satteri') throw new EditError("its docs use compiler: 'satteri', which runs no remark plugins");
      const mdx = obj.props.find((p) => p.key === 'mdxOptions');
      if (!mdx) {
        usesPreset = true;
        edits.push(insertProp(src, toks, obj, unit, presetProp(preset ?? 'applyMdxPreset', name)));
        return;
      }
      const v = valueOf(mdx);
      if (v.kind === 'call' && v.callee === preset && isP(toks[v.open + 1], '{')) options(readObject(toks, v.open + 1), true);
      else if (v.kind === 'object') options(readObject(toks, v.open), false);
      else throw new EditError('its mdxOptions is not an object or an applyMdxPreset() call');
    };

    const macro = localName(imports, MDX_MACRO, 'defineDocs');
    if (macro) {
      const found = calls(macro);
      if (!found.length) throw new EditError(`it does not call ${macro}()`);
      for (const open of found) {
        if (!isP(toks[open + 1], '{')) throw new EditError(`its ${macro}() is not given an object`);
        const obj = readObject(toks, open + 1);
        const docs = obj.props.find((p) => p.key === 'docs');
        if (!docs) {
          usesPreset = true;
          edits.push(insertProp(src, toks, obj, unit, docsProp(preset ?? 'applyMdxPreset', name)));
          continue;
        }
        const v = valueOf(docs);
        if (v.kind !== 'object') throw new EditError(`the docs of its ${macro}() is not an object`);
        collection(readObject(toks, v.open));
      }
    } else {
      // source.config.ts: the global MDX options, unless a docs collection has its own
      const config = localName(imports, MDX_CONFIG, 'defineConfig');
      const docsCalls = calls(localName(imports, MDX_CONFIG, 'defineDocs'));
      if (!config && !docsCalls.length) throw new EditError(`it imports neither defineDocs from ${MDX_MACRO} nor defineConfig from ${MDX_CONFIG}`);
      let global = !docsCalls.length;
      for (const open of docsCalls) {
        const obj = isP(toks[open + 1], '{') ? readObject(toks, open + 1) : null;
        const v = valueOf(obj?.props.find((p) => p.key === 'docs'));
        const own = v.kind === 'object' ? readObject(toks, v.open) : null;
        if (own?.props.some((p) => p.key === 'mdxOptions')) collection(own);
        else global = true;
      }
      if (global) {
        const [open] = calls(config);
        if (open === undefined) throw new EditError('it does not call defineConfig(), where the MDX options go');
        if (isP(toks[open + 1], ')')) {
          const base = lineIndent(src, toks[open].s);
          edits.push({ pos: toks[open].e, text: `{\n${base}${unit}${globalProp(name)(base + unit, unit, true)},\n${base}}` });
        } else if (isP(toks[open + 1], '{')) {
          const obj = readObject(toks, open + 1);
          const mdx = obj.props.find((p) => p.key === 'mdxOptions');
          if (!mdx) edits.push(insertProp(src, toks, obj, unit, globalProp(name)));
          else {
            const v = valueOf(mdx);
            if (v.kind !== 'object') throw new EditError('the mdxOptions of its defineConfig() is not an object');
            options(readObject(toks, v.open), false);
          }
        } else throw new EditError('its defineConfig() is not given an object');
      }
    }

    const lines = [];
    if (usesPreset && !preset) lines.push([['applyMdxPreset'], MDX_CONFIG]);
    if (!plugin) lines.push([['remarkFeynman'], REMARK]);
    if (lines.length) edits.push(importEdit(imports, lines));
    const code = apply(src, edits);
    if (!balanced(tokenize(code))) throw new EditError('the change would break it');
    return { code, changed: true };
  });
}

/**
 * Registers Feynman in a module that builds the MDX components from fumadocs-ui/mdx (components/mdx.tsx in current
 * fumadocs, mdx-components.tsx in older ones): after each spread of the default components, so that components
 * passed in later still win. Returns { code, changed }; changed is false when Feynman is there already.
 */
export function addComponent(source) {
  return withLineEnds(source, (src) => {
    const imports = readImports(src);
    const def = imports.list.find((i) => i.from === MDX_COMPONENTS && i.def && !i.type);
    if (!def) throw new EditError(`it has no default import from ${MDX_COMPONENTS}`);
    const rest = src.slice(imports.end);
    if (imports.list.some((i) => i.from === REACT) && /\bFeynman\b/.test(rest)) return { changed: false };
    const edits = [];
    const spread = new RegExp(String.raw`\.\.\.\s*${def.def.replace(/\$/g, '\\$')}(?![\w$])`, 'g');
    for (const m of rest.matchAll(spread)) {
      const at = imports.end + m.index, pos = at + m[0].length;
      // not in a comment
      if (src.slice(src.lastIndexOf('\n', at - 1) + 1, at).includes('//') || src.lastIndexOf('/*', at) > src.lastIndexOf('*/', at)) continue;
      const gap = /^[ \t]*/.exec(src.slice(pos))[0], c = src[pos + gap.length], indent = lineIndent(src, at);
      if (c === ',') {
        const after = pos + gap.length + 1;
        if (/^[ \t]*(?:\/\/[^\n]*)?(?:\n|$)/.test(src.slice(after))) {
          // the spread ends its line: Feynman goes on the next one
          const nl = src.indexOf('\n', after);
          edits.push({ pos: nl < 0 ? src.length : nl, text: `\n${indent}Feynman,` });
        } else edits.push({ pos: after, text: ' Feynman,' });
      } else if (c === '}') edits.push({ pos, text: ', Feynman' });
      else if (c === '\n' || c === undefined) edits.push({ pos, text: `,\n${indent}Feynman` });
    }
    if (!edits.length) throw new EditError(`it does not spread ${def.def} into an object of components`);
    edits.push(importEdit(imports, [[['Feynman'], REACT]]));
    return { code: apply(src, edits), changed: true };
  });
}
