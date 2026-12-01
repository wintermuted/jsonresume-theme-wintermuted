import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { prepareRelease, publishedVersions, selectRelease, shouldMarkLatest } from './prepare-release.mjs';

const name = 'jsonresume-theme-wintermuted';
const registry = (versions = ['0.1.0', '0.1.5']) => async () => ({
  status: 200, ok: true, json: async () => ({
    name, versions: Object.fromEntries(versions.map(version => [version, {}])),
  }),
});

test('uses public npm stable versions, not a mirrored latest dist-tag', async () => {
  const versions = await publishedVersions(name, async (url, options) => {
    assert.equal(url, `https://registry.npmjs.org/${name}`);
    assert.ok(options.signal instanceof AbortSignal);
    return registry(['0.1.0', '0.1.9', '0.1.10', '1.0.0-beta.1'])();
  });
  assert.deepEqual(versions, ['0.1.0', '0.1.9', '0.1.10']);
  assert.deepEqual(selectRelease('0.1.4', ['v0.1.4', 'v0.1.8', 'other', 'vbad'], [], versions),
    { tag: 'v0.1.11', version: '0.1.11', reserved: false });
  assert.deepEqual(selectRelease('0.2.0', ['v0.1.4'], [], versions),
    { tag: 'v0.2.0', version: '0.2.0', reserved: false });
});

test('only registry 404 permits a new package; malformed/auth/network failures stop reservation', async () => {
  assert.deepEqual(await publishedVersions(name, async () => ({ status: 404 })), []);
  for (const status of [401, 403, 429, 500]) {
    await assert.rejects(publishedVersions(name, async () => ({ status })), /lookup failed/);
  }
  for (const metadata of [null, {}, { name, versions: [] }, { name: 'other', versions: {} }]) {
    await assert.rejects(publishedVersions(name, async () => ({
      status: 200, ok: true, json: async () => metadata,
    })), /Invalid npm/);
  }
  await assert.rejects(publishedVersions(name, async () => { throw new Error('Network failed'); }), /Network failed/);
});

test('recovery reuses exact head reservations, but never rolls latest back to an unpublished older version', () => {
  assert.deepEqual(selectRelease('0.1.6', ['v0.1.6'], ['v0.1.6'], []),
    { tag: 'v0.1.6', version: '0.1.6', reserved: true });
  assert.equal(selectRelease('0.1.6', ['v0.1.6'], ['v0.1.6'], ['0.1.6', '0.1.7']).reserved, true);
  assert.equal(selectRelease('0.1.6', ['v0.1.6'], [], ['0.1.6']).version, '0.1.7');
  assert.throws(() => selectRelease('0.1.6', ['v0.1.6'], ['v0.1.6'], ['0.1.7']), /older than npm/);
});

test('older recovery never takes Latest from newer npm or published GitHub versions', () => {
  const release = (tagName, flags = {}) => ({ tagName, isDraft: false, isPrerelease: false, ...flags });
  assert.equal(shouldMarkLatest('0.1.6', [release('v0.1.7')], ['0.1.6']), false);
  assert.equal(shouldMarkLatest('0.1.6', [release('v0.1.5')], ['0.1.6', '0.1.7']), false);
  assert.equal(shouldMarkLatest('0.1.10', [release('v0.1.9')], ['0.1.10']), true);
  assert.equal(shouldMarkLatest('0.1.6', [], ['0.1.6']), true);
  assert.equal(shouldMarkLatest('0.1.6', [
    release('v1.0.0', { isDraft: true }), release('v2.0.0', { isPrerelease: true }),
    release('v3.0.0-beta.1'), release('other-release'),
  ], ['0.1.6']), true);
  for (const releases of [null, {}, [null], [{ tagName: 'v0.1.7' }]]) {
    assert.throws(() => shouldMarkLatest('0.1.6', releases, []), /Invalid GitHub release metadata/);
  }
});

test('workflow latest CLI emits false for older recovery and fails closed on registry errors', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'release-latest-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ name }));
  const releasesPath = join(cwd, 'releases.json');
  const script = fileURLToPath(new URL('./prepare-release.mjs', import.meta.url));
  for (const [status, releases, versions, expected] of [
    [200, [{ tagName: 'v0.1.7', isDraft: false, isPrerelease: false }], ['0.1.6'], 'false'],
    [200, [], ['0.1.6', '0.1.7'], 'false'],
    [200, [], ['0.1.6'], 'true'],
    [503, [], [], null],
  ]) {
    writeFileSync(releasesPath, JSON.stringify(releases));
    const metadata = { name, versions: Object.fromEntries(versions.map(version => [version, {}])) };
    const preload = `globalThis.fetch = async () => new Response(${JSON.stringify(JSON.stringify(metadata))}, {status: ${status}});`;
    const result = spawnSync(process.execPath, [
      '--import', `data:text/javascript,${encodeURIComponent(preload)}`, script,
      '--latest-for-release', 'v0.1.6', releasesPath,
    ], { cwd, encoding: 'utf8' });
    if (expected === null) {
      assert.notEqual(result.status, 0);
      assert.equal(result.stdout, '');
      assert.match(result.stderr, /lookup failed/);
    } else {
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout.trim(), expected);
    }
  }
});

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'release-reservation-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const remote = join(root, 'origin.git');
  const cwd = join(root, 'work');
  const gitAt = (directory, ...args) => execFileSync('git',
    directory === remote ? ['--git-dir', remote, ...args] : args, {
    cwd: directory, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  gitAt(root, 'init', '--bare', '--initial-branch=main', remote);
  gitAt(root, 'clone', remote, cwd);
  const git = (...args) => gitAt(cwd, ...args);
  git('config', 'user.name', 'Release Test');
  git('config', 'user.email', 'release@example.test');
  const manifest = { name, version: '0.1.4' };
  writeFileSync(join(cwd, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(join(cwd, 'package-lock.json'), `${JSON.stringify({
    ...manifest, lockfileVersion: 3, packages: { '': manifest },
  }, null, 2)}\n`);
  git('add', '.');
  git('commit', '-m', 'Initial source');
  git('tag', 'v0.1.4');
  writeFileSync(join(cwd, 'index.js'), 'export const updated = true;\n');
  git('add', '.');
  git('commit', '-m', 'Theme change');
  git('push', '--tags', 'origin', 'main');
  return { root, remote, cwd, git, gitAt };
}

test('reserves manifest, lock root and source atomically; clean-clone recovery never bumps again', async t => {
  const { root, remote, cwd, git, gitAt } = fixture(t);
  const fetchMetadata = registry();
  assert.deepEqual(await prepareRelease({ cwd, fetchMetadata }),
    { tag: 'v0.1.6', version: '0.1.6', reserved: false });
  const sha = git('rev-parse', 'HEAD');
  assert.equal(gitAt(remote, 'rev-parse', 'main'), sha);
  assert.equal(gitAt(remote, 'rev-parse', 'v0.1.6'), sha);
  const manifest = JSON.parse(readFileSync(join(cwd, 'package.json')));
  const lock = JSON.parse(readFileSync(join(cwd, 'package-lock.json')));
  assert.equal(manifest.version, '0.1.6');
  assert.equal(lock.version, manifest.version);
  assert.equal(lock.packages[''].version, manifest.version);
  assert.equal(git('status', '--porcelain'), '');

  const recovery = join(root, 'recovery');
  gitAt(root, 'clone', remote, recovery);
  for (const versions of [['0.1.0', '0.1.5'], ['0.1.0', '0.1.5', '0.1.6']]) {
    assert.deepEqual(await prepareRelease({ cwd: recovery, fetchMetadata: registry(versions) }),
      { tag: 'v0.1.6', version: '0.1.6', reserved: true });
    assert.equal(gitAt(recovery, 'rev-parse', 'HEAD'), sha);
  }
  writeFileSync(join(cwd, 'index.js'), 'export const updated = 2;\n');
  git('add', '.');
  git('commit', '-m', 'Next theme change');
  git('push', 'origin', 'main');
  assert.equal((await prepareRelease({ cwd, fetchMetadata: registry(['0.1.6']) })).version, '0.1.7');
});

test('a concurrent main push rejects both release refs before publication can run', async t => {
  const { root, remote, cwd, gitAt } = fixture(t);
  const concurrent = join(root, 'concurrent');
  gitAt(root, 'clone', remote, concurrent);
  gitAt(concurrent, 'config', 'user.name', 'Concurrent Test');
  gitAt(concurrent, 'config', 'user.email', 'concurrent@example.test');
  writeFileSync(join(concurrent, 'new.txt'), 'New main change\n');
  gitAt(concurrent, 'add', '.');
  gitAt(concurrent, 'commit', '-m', 'Concurrent main change');
  await assert.rejects(prepareRelease({ cwd, fetchMetadata: async () => {
    gitAt(concurrent, 'push', 'origin', 'main');
    return registry()();
  } }), /git push/);
  assert.equal(gitAt(remote, 'rev-parse', 'main'), gitAt(concurrent, 'rev-parse', 'HEAD'));
  assert.equal(gitAt(remote, 'tag', '--list', 'v0.1.6'), '');
});

test('recovery refuses a reservation if remote main advances during registry lookup', async t => {
  const { root, remote, cwd, git, gitAt } = fixture(t);
  await prepareRelease({ cwd, fetchMetadata: registry() });
  const reserved = git('rev-parse', 'HEAD');
  const concurrent = join(root, 'concurrent');
  gitAt(root, 'clone', remote, concurrent);
  gitAt(concurrent, 'config', 'user.name', 'Concurrent Test');
  gitAt(concurrent, 'config', 'user.email', 'concurrent@example.test');
  writeFileSync(join(concurrent, 'new.txt'), 'New main change\n');
  gitAt(concurrent, 'add', '.');
  gitAt(concurrent, 'commit', '-m', 'Concurrent source change during recovery');
  await assert.rejects(prepareRelease({ cwd, fetchMetadata: async () => {
    gitAt(concurrent, 'push', 'origin', 'main');
    return registry(['0.1.6'])();
  } }), /Remote main advanced; refusing stale reservation recovery/);
  assert.equal(gitAt(remote, 'rev-parse', 'main'), gitAt(concurrent, 'rev-parse', 'HEAD'));
  assert.equal(gitAt(remote, 'rev-parse', 'v0.1.6'), reserved);
  assert.equal(git('rev-parse', 'HEAD'), reserved);
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(gitAt(remote, 'tag', '--list', 'v0.1.7'), '');
});

test('dirty checkouts, registry failures and inconsistent lock roots never change remote refs', async t => {
  const { cwd, remote, gitAt } = fixture(t);
  const sha = gitAt(remote, 'rev-parse', 'main');
  await assert.rejects(prepareRelease({ cwd, fetchMetadata: async () => {
    throw new Error('Registry unavailable');
  } }), /Registry unavailable/);
  const lockPath = join(cwd, 'package-lock.json');
  const lock = JSON.parse(readFileSync(lockPath));
  lock.packages[''].version = '0.1.3';
  writeFileSync(lockPath, JSON.stringify(lock));
  await assert.rejects(prepareRelease({ cwd, fetchMetadata: registry() }), /must be clean/);
  gitAt(cwd, 'add', '.');
  gitAt(cwd, 'commit', '-m', 'Broken lock');
  await assert.rejects(prepareRelease({ cwd, fetchMetadata: registry() }), /must match/);
  assert.equal(gitAt(remote, 'rev-parse', 'main'), sha);
  assert.equal(gitAt(remote, 'tag', '--list', 'v0.1.6'), '');
});
