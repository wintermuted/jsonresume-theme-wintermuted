import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { inlineCssImports, sharedCss } from '../helpers/css.js';
import { render } from '../index.js';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'resume CSS # % '));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return {
    dir,
    write(name, content) {
      const file = path.join(dir, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content);
      return file;
    },
  };
}

function errors(error) {
  return error ? `${error.message}\n${errors(error.cause)}` : '';
}

test('file URLs decode spaces, percent signs, hashes and Unicode on the native platform', t => {
  const f = fixture(t);
  const file = f.write('entry # % \u00e9.css', '.entry { color: red; }');
  assert.equal(inlineCssImports(pathToFileURL(file)), '.entry { color: red; }');
  assert.equal(inlineCssImports(file), '.entry { color: red; }');
  if (process.platform === 'win32') assert.match(pathToFileURL(file).href, /^file:\/\/\/[A-Z]:\//i);
});

test('nested string and URL imports preserve order and repeats with encoded filenames', t => {
  const f = fixture(t);
  f.write('nested/leaf # %.css', '.leaf { color: red; }');
  f.write('nested/branch.css', '@import "leaf%20%23%20%25.css"; .branch { color: blue; }');
  const file = f.write('entry.css', `/* header */
@IMPORT /* comment */ url(
  "nested/branch.css"
);
@import 'nested/leaf%20%23%20%25.css';
@import url(nested/branch.css);
.entry { color: green; }`);
  const css = inlineCssImports(pathToFileURL(file));
  assert.doesNotMatch(css, /@import/i);
  assert.deepEqual([...css.matchAll(/\.(leaf|branch|entry) \{/g)].map(match => match[1]),
    ['leaf', 'branch', 'leaf', 'leaf', 'branch', 'entry']);
});

test('comment and string contents are not expanded as imports', t => {
  const f = fixture(t);
  const source = `/* @import "missing.css"; */
.example::before { content: '@import "missing.css";'; }`;
  assert.equal(inlineCssImports(f.write('entry.css', source)), source);
});

test('missing entry and nested imports report paths and retain filesystem causes', t => {
  const f = fixture(t);
  assert.throws(() => inlineCssImports(path.join(f.dir, 'missing.css')), error =>
    error.message.includes('missing.css') && error.cause.code === 'ENOENT');
  const entry = f.write('entry.css', '@import "nested/missing.css";');
  assert.throws(() => inlineCssImports(entry), error =>
    /entry\.css/.test(errors(error)) && /nested[/\\]missing\.css/.test(errors(error)) &&
    error.cause.cause.code === 'ENOENT');
});

test('cycles fail explicitly without suppressing independent repeated imports', t => {
  const f = fixture(t);
  const entry = f.write('entry.css', '@import "branch.css";');
  f.write('branch.css', '@import "./entry.css";');
  assert.throws(() => inlineCssImports(entry), error => /Circular CSS import/.test(errors(error)));
});

test('unsupported imports fail rather than dropping or broadening styles', t => {
  const f = fixture(t);
  f.write('leaf.css', '.leaf {}');
  for (const directive of [
    '@import "leaf.css" print;',
    '@import url(leaf.css) supports(display: grid);',
    '@import "leaf.css" layer(components);',
    '@import "leaf.css" layer;',
    '@import "https://example.invalid/style.css";',
    '@import url(//example.invalid/style.css);',
    '@import "data:text/css,.remote{}";',
    '@import "file:///leaf.css";',
    '@import "leaf.css?v=1";',
    '@import "leaf.css#fragment";',
    '@import "le\\61 f.css";',
    '@import url("leaf.css";',
    '@import "leaf.css"',
    '.before {} @import "leaf.css";',
    '@media print { @import "leaf.css"; }',
  ]) {
    const entry = f.write('entry.css', directive);
    assert.throws(() => inlineCssImports(entry), undefined, directive);
  }
});

test('selection embeds complete public sheets in original order ahead of unchanged local CSS', () => {
  const sheets = [
    'styles/tokens.css', 'styles/base.css', 'styles/components/button.css',
    'styles/components/tag.css', 'styles/components/list.css',
    'styles/components/heading-anchor.css',
    'styles/components/separator.css', 'styles/components/side-nav.css',
    'styles/components/layout.css',
    'styles/components/gallery.css',
    'styles/components/editorial-label.css',
  ];
  const expected = sheets.map(sheet =>
    fs.readFileSync(new URL(import.meta.resolve(`@wintermuted/ui-theme/${sheet}`)), 'utf8')
  ).join('\n');
  assert.equal(sharedCss(), expected);
  const html = render({ basics: { name: 'CSS test' } });
  const embedded = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.equal(embedded, `${expected}\n${fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8')}`);
  assert.doesNotMatch(embedded, /@import|\.wm-card\b|\.wm-modal-overlay\b|\.wm-toast\b/);
  for (const [, name, fallback] of embedded.matchAll(/var\((--wm-[\w-]+)(\s*,)?/g)) {
    assert.ok(expected.includes(`${name}:`) || fallback, `Missing token or fallback for ${name}`);
  }
  assert.match(embedded, /\[data-theme="dark"\]/);
  assert.match(embedded, /::selection/);
  assert.match(embedded, /@media print/);
  const aggregate = inlineCssImports(new URL(import.meta.resolve('@wintermuted/ui-theme/index.css')));
  assert.ok(Buffer.byteLength(expected) < Buffer.byteLength(aggregate) / 2);
});

test('missing dependency exports and required files fail in the real shared loader', t => {
  const f = fixture(t);
  const module = f.write('loader.mjs', fs.readFileSync(new URL('../helpers/css.js', import.meta.url), 'utf8'));
  const run = () => spawnSync(process.execPath, ['--input-type=module', '-e',
    `import { sharedCss } from ${JSON.stringify(pathToFileURL(module).href)}; sharedCss();`],
  { encoding: 'utf8', cwd: f.dir });
  let result = run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Cannot resolve required stylesheet "@wintermuted\/ui-theme\/styles\/tokens.css"/);
  f.write('node_modules/@wintermuted/ui-theme/package.json', JSON.stringify({
    name: '@wintermuted/ui-theme',
    exports: { './styles/tokens.css': './missing.css' },
  }));
  result = run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Cannot read required stylesheet .*missing.css/);
  f.write('node_modules/@wintermuted/ui-theme/missing.css', ':root {}');
  result = run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Cannot resolve required stylesheet "@wintermuted\/ui-theme\/styles\/base.css"/);
});

test('installed local directory links resolve dependencies without sibling searching', t => {
  const f = fixture(t);
  const modules = path.join(f.dir, 'node_modules');
  fs.mkdirSync(modules);
  fs.symlinkSync(fileURLToPath(new URL('..', import.meta.url)),
    path.join(modules, 'jsonresume-theme-wintermuted'), process.platform === 'win32' ? 'junction' : 'dir');
  const consumer = f.write('consumer.mjs', `import { render } from 'jsonresume-theme-wintermuted';
const html = render({ basics: { name: 'Linked resume' } });
if (!html.includes('.wm-btn-pill {') || !html.includes('Linked resume')) throw new Error('Missing styles');`);
  const result = spawnSync(process.execPath, [consumer], { cwd: f.dir, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});
