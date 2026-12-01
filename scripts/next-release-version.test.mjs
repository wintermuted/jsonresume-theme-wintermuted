import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { nextReleaseVersion } from './next-release-version.mjs';

test('automatic releases advance the latest tag by one patch, including numeric ordering', () => {
  assert.equal(nextReleaseVersion('0.1.0', 'v0.1.0'), '0.1.1');
  assert.equal(nextReleaseVersion('0.1.1', 'v0.1.0'), '0.1.1');
  assert.equal(nextReleaseVersion('0.1.0', 'v0.1.9'), '0.1.10');
  assert.equal(nextReleaseVersion('0.1.2', 'v0.1.2'), '0.1.3');
  assert.equal(nextReleaseVersion('0.0.1'), '0.1.0');
});

test('an explicit higher manifest version wins, including without a tag', () => {
  assert.equal(nextReleaseVersion('0.1.2', 'v0.1.0'), '0.1.2');
  assert.equal(nextReleaseVersion('0.1.10', 'v0.1.8'), '0.1.10');
  assert.equal(nextReleaseVersion('0.2.0', 'v0.1.9'), '0.2.0');
  assert.equal(nextReleaseVersion('1.0.0'), '1.0.0');
});

test('npm versions without source tags are never reused for changed contents', () => {
  assert.equal(nextReleaseVersion('0.1.4', 'v0.1.4', '0.1.5'), '0.1.6');
  assert.equal(nextReleaseVersion('0.1.4', 'v0.1.9', '0.1.5'), '0.1.10');
  assert.equal(nextReleaseVersion('0.2.0', 'v0.1.4', '0.1.5'), '0.2.0');
  assert.equal(nextReleaseVersion('0.1.0', '', '0.1.9'), '0.1.10');
  assert.throws(() => nextReleaseVersion('0.1.4', 'v0.1.4', 'bad'), /canonical stable version/);
});

test('invalid manifest versions and release tags fail rather than selecting a fallback', () => {
  for (const version of ['0.01.2', '0.1.2-beta.1', '0.1.2\n', '', undefined]) {
    assert.throws(() => nextReleaseVersion(version, 'v0.1.0'), /canonical stable version/);
  }
  for (const tag of ['0.1.0', 'vgarbage', 'v0.1.0-beta.1']) {
    assert.throws(() => nextReleaseVersion('0.1.2', tag), /release tag|canonical stable version/);
  }
});

test('workflow CLI reads the manifest and emits the selected v-prefixed tag', t => {
  const directory = mkdtempSync(join(tmpdir(), 'release-version-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const script = fileURLToPath(new URL('./next-release-version.mjs', import.meta.url));
  for (const [version, expected] of [['0.1.0', 'v0.1.1'], ['0.1.2', 'v0.1.2']]) {
    writeFileSync(join(directory, 'package.json'), JSON.stringify({ version }));
    const result = spawnSync(process.execPath, [script, 'v0.1.0'], { cwd: directory, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), expected);
  }
});
