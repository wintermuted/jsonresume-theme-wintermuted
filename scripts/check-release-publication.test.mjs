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
});

test('post-publication verification waits for propagation and checks the exact contents', async () => {
  let requests = 0;
  const waits = [];
  const progress = [];
  const urls = [];
  assert.equal(await checkPublication(pack, {
    requirePublished: true,
    fetchMetadata: async url => {
      urls.push(url);
      return registry(++requests < 3 ? 404 : 200).fetchMetadata();
    },
    wait: async delay => { waits.push(delay); },
    reportProgress: message => { progress.push(message); },
  }), false);
  assert.equal(requests, 3);
  assert.deepEqual(waits, [10_000, 10_000]);
  assert.deepEqual(urls, Array(3).fill('https://registry.npmjs.org/jsonresume-theme-wintermuted/0.1.1'));
  assert.match(progress[0], /attempt 1\/12.*retrying in 10 seconds/);
  assert.match(progress[1], /attempt 2\/12.*retrying in 10 seconds/);
});

test('permanently absent publication exhausts bounded requests and waits', async t => {
  let requests = 0;
  const waits = [];
  const timeouts = [];
  const progress = [];
  const timeout = AbortSignal.timeout;
  t.mock.method(AbortSignal, 'timeout', milliseconds => {
    timeouts.push(milliseconds);
    return timeout(milliseconds);
  });
  await assert.rejects(checkPublication(pack, {
    requirePublished: true,
    fetchMetadata: async () => { requests++; return { status: 404 }; },
    wait: async delay => { waits.push(delay); },
    reportProgress: message => { progress.push(message); },
  }), /not visible on npm after 12 attempts; no GitHub release will be created/);
  assert.equal(requests, 12);
  assert.deepEqual(waits, Array(11).fill(10_000));
  assert.deepEqual(timeouts, Array(12).fill(10_000));
  assert.equal(timeouts.reduce((sum, delay) => sum + delay, 0)
    + waits.reduce((sum, delay) => sum + delay, 0), 230_000);
  assert.equal(progress.length, 11);
  assert.match(progress.at(-1), /attempt 11\/12/);
});

test('preflight absence returns immediately without waiting or progress output', async () => {
  let requests = 0;
  assert.equal(await checkPublication(pack, {
    fetchMetadata: async () => { requests++; return { status: 404 }; },
    wait: async () => assert.fail('Preflight must not wait'),
    reportProgress: () => assert.fail('Preflight must not report retries'),
  }), true);
  assert.equal(requests, 1);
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

test('post-publication terminal failures stop immediately, including after a propagation wait', async () => {
  const failures = [
    ...[401, 403, 429, 500, 503].map(status => [registry(status).fetchMetadata, /lookup failed/]),
    ...[null, {}, { ...metadata, name: 'other' }, { ...metadata, version: '0.1.0' },
      { ...metadata, dist: {} }, { ...metadata, dist: { integrity: `sha512-${'B'.repeat(86)}==` } }]
      .map(value => [registry(200, value).fetchMetadata, /do not match/]),
    [async () => { throw new Error('Network failed'); }, /Network failed/],
    [async () => { throw new DOMException('Timed out', 'TimeoutError'); }, /Timed out/],
    [async () => ({ status: 200, ok: true, json: async () => { throw new Error('Invalid JSON'); } }), /Invalid JSON/],
    [async () => ({ status: 200, ok: true, json: async () => { throw new DOMException('Body timed out', 'TimeoutError'); } }), /Body timed out/],
  ];
  for (const [fail, expected] of failures) {
    for (const initiallyAbsent of [false, true]) {
      let requests = 0;
      let waits = 0;
      await assert.rejects(checkPublication(pack, {
        requirePublished: true,
        fetchMetadata: async () => {
          requests++;
          return initiallyAbsent && requests === 1 ? { status: 404 } : fail();
        },
        wait: async () => { waits++; },
        reportProgress: () => {},
      }), expected);
      assert.equal(requests, initiallyAbsent ? 2 : 1);
      assert.equal(waits, initiallyAbsent ? 1 : 0);
    }
  }
  for (const value of [[], [...pack, ...pack], [{}]]) {
    await assert.rejects(checkPublication(value, {
      requirePublished: true,
      fetchMetadata: async () => assert.fail('Invalid pack must not reach the registry'),
      wait: async () => assert.fail('Invalid pack must not wait'),
    }), /packed release|Packed release/);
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
    const preload = `
      import timers from 'node:timers/promises';
      import { syncBuiltinESMExports } from 'node:module';
      timers.setTimeout = async () => {};
      syncBuiltinESMExports();
      globalThis.fetch = async () => new Response(${JSON.stringify(JSON.stringify(metadata))}, { status: ${status} });
    `;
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
    if (status === 404) {
      assert.match(result.stderr, /attempt 11\/12/);
      assert.match(result.stderr, /after 12 attempts; no GitHub release will be created/);
    }
  }
});

test('workflow reserves source, publishes the exact archive via OIDC and verifies before GitHub release', () => {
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
  assert.match(workflow, /ref: main/);
  assert.match(workflow, /cancel-in-progress: false/);
  assert.match(workflow, /node scripts\/prepare-release\.mjs >> "\$GITHUB_OUTPUT"/);
  assert.match(workflow, /npm pack --json --ignore-scripts --pack-destination "\$RUNNER_TEMP"/);
  assert.match(workflow, /npm publish "\$RELEASE_TARBALL" --ignore-scripts --access public --provenance --registry=https:\/\/registry\.npmjs\.org/);
  assert.match(workflow, /--verify-tag/);
  assert.match(workflow, /gh release list --limit 1000 --json tagName,isDraft,isPrerelease/);
  assert.match(workflow, /LATEST=\$\(node scripts\/prepare-release\.mjs --latest-for-release "\$TAG" "\$RUNNER_TEMP\/releases\.json"\)/);
  assert.match(workflow, /--latest="\$LATEST"/);
  assert.doesNotMatch(workflow, /--latest\s*(?:\r?\n|$)/);
  const steps = ['Test release and theme behavior', 'Reserve release version and source',
    'Pack exact release artifact and check publication', 'Publish to npm',
    'Verify published package before GitHub release', 'Create GitHub release'];
  for (let index = 1; index < steps.length; index++) {
    assert.ok(workflow.indexOf(`- name: ${steps[index - 1]}`) < workflow.indexOf(`- name: ${steps[index]}`));
  }
  assert.match(workflow, /check-release-publication\.mjs "\$RUNNER_TEMP\/release-pack\.json" --require-published/);
});
