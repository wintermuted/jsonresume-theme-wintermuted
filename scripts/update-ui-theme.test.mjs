import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  compareVersions, dependencyVersion, updateTheme, validateDispatch, validatePublication, validateUpdate,
} from './update-ui-theme.mjs';

const packageName = '@wintermuted/ui-theme';
const packagePath = `node_modules/${packageName}`;
const baseSha = 'a'.repeat(40);
const headSha = 'b'.repeat(40);
const version = '1.0.0';
const event = (value = version, tag = `ui-theme@${value}`) => ({
  action: 'ui-theme-release', client_payload: { version: value, release_tag: tag },
});
const publication = (value = version) => ({
  version: value,
  dist: {
    tarball: `https://registry.npmjs.org/${packageName}/-/ui-theme-${value}.tgz`,
    integrity: `sha512-${'A'.repeat(86)}==`,
  },
});
const before = {
  manifest: {
    name: 'fixture', version: '0.1.0', description: 'Fixture manifest',
    dependencies: { [packageName]: '0.21.3', handlebars: '^4.7.8' },
  },
  lock: {
    name: 'fixture', version: '0.1.0', lockfileVersion: 3, requires: true,
    packages: {
      '': {
        name: 'fixture', version: '0.1.0',
        dependencies: { [packageName]: '0.21.3', handlebars: '^4.7.8' },
      },
      [packagePath]: {
        version: '0.21.3', resolved: publication('0.21.3').dist.tarball,
        integrity: publication('0.21.3').dist.integrity, license: 'MIT',
      },
      'node_modules/handlebars': { version: '4.7.9', license: 'MIT' },
    },
  },
};

function upgraded(input = before, value = version) {
  const after = structuredClone(input);
  after.manifest.dependencies[packageName] = value;
  after.lock.packages[''].dependencies[packageName] = value;
  Object.assign(after.lock.packages[packagePath], {
    version: value, resolved: publication(value).dist.tarball, integrity: publication(value).dist.integrity,
  });
  return after;
}

function writePackages(directory, packages) {
  writeFileSync(join(directory, 'package.json'), JSON.stringify(packages.manifest, null, 2));
  writeFileSync(join(directory, 'package-lock.json'), JSON.stringify(packages.lock, null, 2));
}

function harness(t, options = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'ui-theme-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  writePackages(directory, before);
  const calls = [];
  const method = (name, result) => async (args) => {
    calls.push({ name, args });
    if (options.fail === name) throw new Error(`Failed ${name}`);
    return { data: typeof result === 'function' ? result(args) : result };
  };
  const github = {
    request: method('permissions', { can_approve_pull_request_reviews: options.allowed !== false }),
    rest: {
      repos: { get: method('repository', { default_branch: 'main' }) },
      pulls: {
        list: method('pulls', options.pulls ?? []),
        create: method('createPull', { html_url: 'https://github.com/example/repo/pull/1' }),
      },
      git: {
        getRef: method('ref', ({ ref }) => {
          if (ref.startsWith('heads/dependencies/')) {
            if (options.branch) return { object: { sha: headSha } };
            throw Object.assign(new Error('Not found'), { status: 404 });
          }
          return { object: { sha: options.liveSha ?? baseSha } };
        }),
        getCommit: method('parent', { tree: { sha: 'tree-base' } }),
        createBlob: method('blob', { sha: 'blob' }),
        createTree: method('tree', { sha: 'tree-new' }),
        createCommit: method('commit', { sha: headSha }),
        createRef: method('createRef', {}),
      },
      actions: { createWorkflowDispatch: method('ci', {}) },
    },
  };
  const messages = [];
  const core = {
    info: message => messages.push(message),
    summary: { addRaw: () => ({ write: async () => {} }) },
  };
  const npmCalls = [];
  const runNpm = (args, cwd) => {
    npmCalls.push({ args, cwd });
    if (options.npmError) throw new Error(options.npmError);
    if (args[0] === 'view') return JSON.stringify(options.metadata ?? publication());
    writePackages(cwd, options.after ?? upgraded());
    return '';
  };
  return {
    calls, messages, npmCalls, directory,
    run: () => updateTheme({
      github, core, directory, runNpm, baseSha,
      context: { repo: { owner: 'example', repo: 'repo' }, payload: options.event ?? event() },
    }),
  };
}

test('dispatch accepts both matching upstream stable release tag forms', () => {
  for (const tag of ['ui-theme@1.0.0', 'v1.0.0']) {
    assert.deepEqual(validateDispatch(event(version, tag)), { version, releaseTag: tag });
  }
});

test('dispatch rejects missing, mismatched, noncanonical and shell-shaped values', () => {
  for (const value of [undefined, null, 1, '', '01.2.3', '1.2', 'v1.2.3', '1.2.3-beta.1',
    '1.2.3+build', '1.2.3\n', '1.2.3; echo injected', '$(whoami)', '--help', '1'.repeat(65) + '.0.0']) {
    const invalid = event();
    invalid.client_payload.version = value;
    assert.throws(() => validateDispatch(invalid), /canonical stable version/);
  }
  assert.throws(() => validateDispatch(event(version, 'v0.21.3')), /tag must match/);
  assert.throws(() => validateDispatch({ action: 'other', client_payload: event().client_payload }), /action/);
  assert.throws(() => validateDispatch({ action: 'ui-theme-release' }), /canonical stable version/);
});

test('version precedence is numeric and includes major releases', () => {
  assert.equal(compareVersions('0.21.10', '0.21.9'), 1);
  assert.equal(compareVersions('1.0.0', '0.99.99'), 1);
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
  assert.equal(compareVersions('0.9.9', '0.10.0'), -1);
  assert.equal(compareVersions('999999999999999999.0.0', '999999999999999998.0.0'), 1);
});

test('dependency versions accept only stable pins or matching official release assets', () => {
  const asset = 'https://github.com/wintermuted/wintermuted-ui/releases/download/ui-theme%402.2.1/wintermuted-ui-theme-2.2.1.tgz';
  assert.equal(dependencyVersion('2.2.1'), '2.2.1');
  assert.equal(dependencyVersion(asset), '2.2.1');
  for (const invalid of [
    asset.replace('theme-2.2.1', 'theme-2.2.0'),
    asset.replace('github.com', 'example.com'),
    asset + '?download=1', asset + '\n', 'file:theme.tgz', '^2.2.1',
  ]) assert.throws(() => dependencyVersion(invalid));
});

test('release asset pins skip older dispatches and can advance to registry-verified releases', async (t) => {
  const packages = structuredClone(before);
  const asset = 'https://github.com/wintermuted/wintermuted-ui/releases/download/ui-theme%400.21.3/wintermuted-ui-theme-0.21.3.tgz';
  packages.manifest.dependencies[packageName] = asset;
  packages.lock.packages[''].dependencies[packageName] = asset;
  packages.lock.packages[packagePath].resolved = asset;
  const skipped = harness(t, { event: event('0.21.3') });
  writePackages(skipped.directory, packages);
  assert.match(await skipped.run(), /equal or newer/);
  assert.equal(skipped.npmCalls.length, 0);
  const updated = harness(t);
  writePackages(updated.directory, packages);
  await updated.run();
  assert.ok(updated.calls.some(call => call.name === 'createPull'));
  const mismatched = harness(t);
  packages.lock.packages[packagePath].version = '0.21.2';
  writePackages(mismatched.directory, packages);
  await assert.rejects(mismatched.run(), /locked version is out of sync/);
  assert.equal(mismatched.npmCalls.length, 0);
});

test('publication requires the exact registry version, tarball and integrity', () => {
  validatePublication(publication(), version);
  for (const metadata of [
    publication('0.21.3'), {}, { version },
    { version, dist: { tarball: publication().dist.tarball } },
    { version, dist: { ...publication().dist, tarball: 'https://example.com/theme.tgz' } },
    { version, dist: { ...publication().dist, integrity: 'sha512-invalid' } },
    { version, dist: { ...publication().dist, integrity: `${publication().dist.integrity}\n` } },
  ]) assert.throws(() => validatePublication(metadata, version));
});

test('lock verification preserves unrelated edits and refuses incidental npm changes', () => {
  const edited = structuredClone(before);
  edited.manifest.description = 'An unrelated existing edit';
  edited.lock.packages['node_modules/handlebars'].license = 'An existing lock edit';
  validateUpdate(edited, upgraded(edited), version, publication());
  for (const mutate of [
    after => { after.manifest.version = '99.0.0'; },
    after => { after.lock.packages[''].dependencies[packageName] = '0.21.3'; },
    after => { after.lock.packages[packagePath].version = '0.21.3'; },
    after => { after.lock.packages[packagePath].integrity = 'wrong'; },
    after => { after.lock.packages[packagePath].resolved = 'https://example.com/theme.tgz'; },
    after => { after.lock.packages['node_modules/handlebars'].version = '99.0.0'; },
    after => { after.lock.packages['node_modules/new-transitive'] = { version: '1.0.0' }; },
  ]) {
    const after = upgraded();
    mutate(after);
    assert.throws(() => validateUpdate(before, after, version, publication()));
  }
});

test('valid major release creates only two synchronized files, a PR and explicit branch CI', async (t) => {
  const h = harness(t);
  await h.run();
  assert.equal(h.npmCalls.length, 2);
  assert.deepEqual(h.npmCalls[0].args, [
    'view', `${packageName}@${version}`, 'version', 'dist', '--json', '--registry=https://registry.npmjs.org',
  ]);
  assert.ok(h.npmCalls[1].args.includes('--ignore-scripts'));
  assert.ok(h.npmCalls[1].args.includes('--save-exact'));
  assert.ok(h.npmCalls[1].args.includes('--package-lock-only'));
  assert.notEqual(h.npmCalls[1].cwd, h.directory);
  const blobs = h.calls.filter(call => call.name === 'blob');
  assert.equal(blobs.length, 2);
  assert.equal(JSON.parse(blobs[0].args.content).dependencies[packageName], version);
  assert.equal(JSON.parse(blobs[1].args.content).packages[packagePath].version, version);
  assert.deepEqual(h.calls.find(call => call.name === 'tree').args.tree.map(entry => entry.path),
    ['package.json', 'package-lock.json']);
  assert.deepEqual(h.calls.find(call => call.name === 'commit').args.parents, [baseSha]);
  assert.equal(h.calls.find(call => call.name === 'createRef').args.ref, `refs/heads/dependencies/ui-theme-${version}`);
  const pull = h.calls.find(call => call.name === 'createPull').args;
  assert.equal(pull.base, 'main');
  assert.ok(pull.body.startsWith('<!-- copilot-assessment:v1 -->'));
  assert.ok(pull.body.includes(headSha));
  assert.ok(pull.body.includes('no auto-merge'));
  assert.equal(h.calls.at(-1).name, 'ci');
  assert.equal(h.calls.at(-1).args.ref, `dependencies/ui-theme-${version}`);
  assert.equal(h.calls.at(-1).args.workflow_id, 'ci-build.yml');
  assert.deepEqual(JSON.parse(readFileSync(join(h.directory, 'package.json'), 'utf8')), before.manifest);
  assert.deepEqual(JSON.parse(readFileSync(join(h.directory, 'package-lock.json'), 'utf8')), before.lock);
});

test('current and older releases explicitly skip without registry calls or writes', async (t) => {
  for (const value of [before.manifest.dependencies[packageName], '0.1.0']) {
    const h = harness(t, { event: event(value) });
    assert.match(await h.run(), /equal or newer/);
    assert.equal(h.npmCalls.length, 0);
    assert.deepEqual(h.calls.map(call => call.name), ['repository']);
  }
});

test('repeat events preserve open and closed PRs without overwriting or reopening', async (t) => {
  for (const state of ['open', 'closed']) {
    const h = harness(t, { pulls: [{ state, number: 1, html_url: 'https://github.com/example/repo/pull/1' }] });
    assert.match(await h.run(), new RegExp(`is ${state}`));
    assert.equal(h.npmCalls.length, 0);
    assert.deepEqual(h.calls.map(call => call.name), ['repository', 'pulls']);
  }
});

test('invalid dispatch, branch collisions and missing permissions fail before registry access or writes', async (t) => {
  for (const options of [
    { event: event('1.0.0\n') }, { branch: true }, { allowed: false }, { fail: 'ref' },
  ]) {
    const h = harness(t, options);
    await assert.rejects(h.run());
    assert.equal(h.npmCalls.length, 0);
    assert.ok(!h.calls.some(call => call.name === 'createRef'));
  }
});

test('unpublished versions, network failures, unrelated npm changes and stale bases create no branch', async (t) => {
  for (const options of [
    { metadata: publication('0.21.3') }, { npmError: 'npm E404' }, { npmError: 'network unavailable' },
    { after: before }, { liveSha: 'c'.repeat(40) },
  ]) {
    const h = harness(t, options);
    await assert.rejects(h.run());
    assert.ok(!h.calls.some(call => call.name === 'createRef'));
    assert.deepEqual(JSON.parse(readFileSync(join(h.directory, 'package.json'), 'utf8')), before.manifest);
  }
});

test('PR and CI API failures remain explicit, never success-shaped', async (t) => {
  for (const fail of ['createPull', 'ci']) {
    const h = harness(t, { fail });
    await assert.rejects(h.run(), new RegExp(`Failed ${fail}`));
    assert.equal(h.messages.length, 0);
    if (fail === 'createPull') assert.ok(!h.calls.some(call => call.name === 'ci'));
  }
});
