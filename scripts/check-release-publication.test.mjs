import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { checkPublication } from './check-release-publication.mjs';

const pack = [{ name: 'jsonresume-theme-wintermuted', version: '0.1.1', integrity: `sha512-${'A'.repeat(86)}==` }];
const metadata = { ...pack[0], dist: { integrity: pack[0].integrity } };
const registry = (status, value = metadata) => ({
  fetchMetadata: async () => ({ status, ok: status === 200, json: async () => value }),
});

test('only a registry 404 permits publication; matching contents permit recovery', async () => {
  assert.equal(await checkPublication(pack, registry(404)), true);
  assert.equal(await checkPublication(pack, registry(200)), false);
  assert.equal(await checkPublication(pack, { ...registry(200), requirePublished: true }), false);
  await assert.rejects(checkPublication(pack, { ...registry(404), requirePublished: true }), /not visible/);
});

test('registry errors, malformed responses, and mismatched contents fail closed', async () => {
  for (const status of [401, 403, 429, 500, 503]) {
    await assert.rejects(checkPublication(pack, registry(status)), /lookup failed/);
  }
  for (const value of [{}, { ...metadata, name: 'other' }, { ...metadata, version: '0.1.0' },
    { ...metadata, dist: {} }, { ...metadata, dist: { integrity: `sha512-${'B'.repeat(86)}==` } }]) {
    await assert.rejects(checkPublication(pack, registry(200, value)), /do not match/);
  }
  await assert.rejects(checkPublication(pack, { fetchMetadata: async () => { throw new Error('Network failed'); } }), /Network failed/);
  await assert.rejects(checkPublication(pack, {
    fetchMetadata: async () => ({ status: 200, ok: true, json: async () => { throw new Error('Invalid JSON'); } }),
  }), /Invalid JSON/);
  for (const value of [[], [...pack, ...pack], [{}]]) {
    await assert.rejects(checkPublication(value), /packed release|Packed release/);
  }
});

test('lookup uses the exact version and public registry with a timeout', async () => {
  await checkPublication(pack, { fetchMetadata: async (url, options) => {
    assert.equal(url, 'https://registry.npmjs.org/jsonresume-theme-wintermuted/0.1.1');
    assert.ok(options.signal instanceof AbortSignal);
    return { status: 404 };
  } });
});

test('CLI emits GitHub outputs only for successful checks and exits nonzero on failed verification', t => {
  const directory = mkdtempSync(join(tmpdir(), 'release-check-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const packPath = join(directory, 'pack.json');
  writeFileSync(packPath, JSON.stringify(pack));
  const scriptPath = fileURLToPath(new URL('./check-release-publication.mjs', import.meta.url));
  const run = (status, mode = []) => {
    const preload = `globalThis.fetch = async () => new Response(${JSON.stringify(JSON.stringify(metadata))}, { status: ${status} });`;
    return spawnSync(process.execPath, [
      '--import', `data:text/javascript,${encodeURIComponent(preload)}`, scriptPath, packPath, ...mode,
    ], { encoding: 'utf8' });
  };
  for (const [status, output] of [[404, 'publish=true'], [200, 'publish=false']]) {
    const result = run(status);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), output);
  }
  for (const [status, mode] of [[503, []], [404, ['--require-published']]]) {
    const result = run(status, mode);
    assert.notEqual(result.status, 0);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /lookup failed|not visible/);
  }
});

test('workflow enables OIDC before publishing and verifies contents before markers', () => {
  const workflow = readFileSync(new URL('../.github/workflows/publish-release.yml', import.meta.url), 'utf8');
  assert.match(workflow, /id-token: write/);
  assert.match(workflow, /if: github.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /runs-on: ubuntu-latest/);
  assert.match(workflow, /node-version: 22/);
  assert.match(workflow, /npm install --global npm@11\.6\.4/);
  assert.ok(workflow.indexOf('Install OIDC-capable npm') < workflow.indexOf('Install dependencies'));
  assert.match(workflow, /if: steps.preflight.outputs.publish == 'true'/);
  assert.match(workflow, /NODE_AUTH_TOKEN: ""/);
  assert.doesNotMatch(workflow, /secrets\.NPM_TOKEN|continue-on-error|always\(\)/);
  const steps = ['Update package version files', 'Check package publication', 'Publish to npm',
    'Verify published package before release markers', 'Push version commit to main',
    'Create and push tag', 'Create GitHub release'];
  for (let index = 1; index < steps.length; index++) {
    assert.ok(workflow.indexOf(`- name: ${steps[index - 1]}`) < workflow.indexOf(`- name: ${steps[index]}`));
  }
  assert.match(workflow, /check-release-publication\.mjs "\$RUNNER_TEMP\/release-pack\.json" --require-published/);
});
