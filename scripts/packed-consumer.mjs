import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const root = fs.realpathSync(path.resolve(import.meta.dirname, '..'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const sourceLock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
assert.equal(sourceLock.lockfileVersion, 3, 'Consumer projection requires a v3 lockfile');
assert.deepEqual(sourceLock.packages[''].dependencies, manifest.dependencies);
assert.ok(process.env.npm_execpath, 'Run via npm run test:package');
const env = Object.fromEntries(Object.entries(process.env)
  .filter(([name]) => !['NODE_PATH', 'NODE_OPTIONS'].includes(name.toUpperCase())));
const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'resume-packed-')));
const inside = (parent, child) => {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) &&
    relative !== '..' && !path.isAbsolute(relative));
};

function run(args, cwd = temp, executable = process.execPath) {
  const result = spawnSync(executable, args, {
    cwd, env, encoding: 'utf8', timeout: 180_000, maxBuffer: 4 * 1024 * 1024,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0,
    `${path.basename(executable)} ${args.join(' ')} failed\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
}

function npm(args, cwd) {
  return run([process.env.npm_execpath, ...args], cwd);
}

try {
  assert.ok(!inside(root, temp) && !inside(temp, root), 'Consumer must be outside the checkout');
  for (let ancestor = path.dirname(temp); ; ancestor = path.dirname(ancestor)) {
    assert.ok(!fs.existsSync(path.join(ancestor, 'node_modules')),
      `Ancestor dependency lookup would undermine isolation: ${ancestor}`);
    if (path.dirname(ancestor) === ancestor) break;
  }
  const [pack] = JSON.parse(npm([
    'pack', '--json', '--ignore-scripts', '--pack-destination', temp,
  ], root));
  assert.equal(pack.name, manifest.name);
  assert.equal(path.basename(pack.filename), pack.filename);
  const tarball = path.join(temp, pack.filename);
  const integrity = `sha512-${createHash('sha512').update(fs.readFileSync(tarball)).digest('base64')}`;
  assert.equal(pack.integrity, integrity);
  const requiredFiles = ['index.js', 'resume.hbs', 'style.css'];
  for (const [directory, extension] of [['helpers', '.js'], ['partials', '.hbs']]) {
    for (const file of fs.readdirSync(path.join(root, directory), { recursive: true })) {
      if (file.endsWith(extension)) requiredFiles.push(`${directory}/${file.split(path.sep).join('/')}`);
    }
  }
  for (const required of requiredFiles) {
    assert.ok(pack.files.some(file => file.path === required), `Missing packed file: ${required}`);
  }

  // Keep the original runtime tree, URLs and integrities; npm ci must not solve ranges.
  const dependencies = { ...manifest.dependencies, [manifest.name]: `file:./${pack.filename}` };
  const consumer = { name: 'packed-resume-consumer', version: '1.0.0', private: true, type: 'module', dependencies };
  const packages = { '': consumer };
  for (const [location, entry] of Object.entries(sourceLock.packages)) {
    if (!location || entry.dev) continue;
    assert.ok(location.startsWith('node_modules/') && !location.split('/').includes('..'));
    assert.ok(!entry.link && /^https:\/\//.test(entry.resolved) && entry.integrity,
      `Dependency must have a remote, integrity-locked artifact: ${location}`);
    packages[location] = entry;
  }
  packages[`node_modules/${manifest.name}`] = {
    version: manifest.version, resolved: `file:./${pack.filename}`, integrity,
    dependencies: manifest.dependencies, license: manifest.license,
  };
  const lock = JSON.stringify({
    name: consumer.name, version: consumer.version, lockfileVersion: 3, requires: true, packages,
  }, null, 2) + '\n';
  fs.writeFileSync(path.join(temp, 'package.json'), JSON.stringify(consumer));
  fs.writeFileSync(path.join(temp, 'package-lock.json'), lock);
  npm(['ci', '--ignore-scripts', '--no-audit', '--no-fund', '--bin-links=false', '--include=optional',
    '--fetch-retries=1', '--fetch-timeout=60000'], temp);
  assert.equal(fs.readFileSync(path.join(temp, 'package-lock.json'), 'utf8'), lock,
    'Consumer install must not rewrite the projected lock');

  function checkTree(directory) {
    for (const item of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, item.name);
      assert.ok(!item.isSymbolicLink(), `Installed tree must not contain links: ${file}`);
      assert.ok(inside(temp, fs.realpathSync(file)), `Installed file escaped consumer: ${file}`);
      if (item.isDirectory()) checkTree(file);
    }
  }
  checkTree(path.join(temp, 'node_modules'));
  for (const [location, entry] of Object.entries(packages)) {
    if (!location) continue;
    const installed = JSON.parse(fs.readFileSync(path.join(temp, location, 'package.json'), 'utf8'));
    assert.equal(installed.version, entry.version, `Wrong installed version: ${location}`);
  }
  for (const required of requiredFiles) {
    assert.ok(fs.statSync(path.join(temp, 'node_modules', manifest.name, required)).isFile(),
      `Missing installed file: ${required}`);
  }
  fs.copyFileSync(path.join(root, 'scripts', 'packed-consumer', 'verify.mjs'),
    path.join(temp, 'verify.mjs'));
  const verifyArgs = ['--no-global-search-paths', 'verify.mjs'];
  console.log(run(verifyArgs).trim());

  // Only damage the installed package copy; use a fresh process to avoid partial caches.
  const missing = 'project-gallery';
  fs.unlinkSync(path.join(temp, 'node_modules', manifest.name, 'partials', `${missing}.hbs`));
  const negative = spawnSync(process.execPath, verifyArgs, {
    cwd: temp, env, encoding: 'utf8', timeout: 30_000, maxBuffer: 1024 * 1024,
  });
  assert.ifError(negative.error);
  assert.equal(negative.status, 1, 'Missing-partial control must fail, not pass or crash');
  assert.match(negative.stderr, /The partial project-gallery could not be found/,
    'Negative control must fail at the required partial, not an unrelated assertion');
  console.log(`Negative control: missing ${missing}.hbs rejected by rendering`);
  console.log(JSON.stringify({
    package: `${pack.name}@${pack.version}`, integrity,
    packagedFiles: pack.files.length,
    runtimeDependencies: Object.keys(packages).length - 2,
    node: process.version, npm: npm(['--version'], temp).trim(),
    isolation: 'temporary consumer outside checkout; locked npm ci; no ancestor node_modules or links',
  }, null, 2));
} finally {
  fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
}
