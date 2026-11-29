import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '../..');
const cli = path.join(root, 'node_modules', '@playwright', 'test', 'cli.js');
const probes = [
  { name: 'visual', project: 'desktop-light', grep: 'summary, disclosures', matcher: 'toHaveScreenshot' },
  { name: 'disclosure', project: 'desktop-light', grep: 'summary, disclosures', matcher: 'toHaveAttribute', text: 'aria-expanded' },
  { name: 'print', project: 'desktop-dark', grep: 'print from dark', matcher: 'toBeHidden', text: '.controls' },
  { name: 'missing', project: 'desktop-light', grep: 'summary, disclosures', matcher: 'toHaveScreenshot', text: "A snapshot doesn't exist" },
];

for (const probe of probes) {
  const output = path.join(root, 'test-results', 'probes', probe.name);
  fs.mkdirSync(output, { recursive: true });
  const result = spawnSync(process.execPath, [
    cli, 'test', '--project', probe.project, '--grep', probe.grep,
    '--update-snapshots=none', '--output', path.join(output, 'artifacts'), '--reporter=json,html',
  ], {
    cwd: root,
    env: { ...process.env, BROWSER_PROBE: probe.name, PLAYWRIGHT_HTML_OUTPUT_DIR: path.join(output, 'report') },
    encoding: 'utf8',
    timeout: 120_000,
  });
  fs.writeFileSync(path.join(output, 'result.json'), result.stdout || '');
  fs.writeFileSync(path.join(output, 'stderr.txt'), result.stderr || '');
  assert.ifError(result.error);
  assert.equal(result.status, 1, `${probe.name}: gate must fail, not pass or crash`);
  const report = JSON.parse(result.stdout);
  const results = [];
  function collect(suite) {
    for (const spec of suite.specs || []) {
      for (const test of spec.tests) results.push(...test.results);
    }
    for (const child of suite.suites || []) collect(child);
  }
  for (const suite of report.suites) collect(suite);
  assert.equal(results.length, 1, `${probe.name}: exactly one selected test must run`);
  assert.equal(results[0].status, 'failed');
  const messages = results[0].errors.map(error => error.message).join('\n');
  assert.ok(messages.includes(probe.matcher), `${probe.name}: wrong failure: ${messages}`);
  if (probe.text) assert.ok(messages.includes(probe.text), `${probe.name}: wrong failure: ${messages}`);
  if (probe.name === 'missing') {
    assert.equal(fs.existsSync(path.join(root, 'scripts', 'browser', 'missing-probe-baselines')), false,
      'A missing baseline must not be silently written');
  }
  console.log(`${probe.name}: intended regression rejected (${probe.matcher})`);
}
