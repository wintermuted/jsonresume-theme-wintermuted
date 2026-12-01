import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { nextReleaseVersion } from './next-release-version.mjs';
import { compareVersions, parseVersion } from './update-ui-theme.mjs';

const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const latestVersion = versions => versions.reduce(
  (latest, version) => !latest || compareVersions(version, latest) > 0 ? version : latest, '',
);

export async function publishedVersions(name, fetchMetadata = fetch) {
  const response = await fetchMetadata(`https://registry.npmjs.org/${encodeURIComponent(name)}`, {
    signal: AbortSignal.timeout(30_000),
    headers: { accept: 'application/json' },
  });
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`npm registry lookup failed: HTTP ${response.status}.`);
  const metadata = await response.json();
  if (metadata?.name !== name || !metadata.versions || typeof metadata.versions !== 'object'
      || Array.isArray(metadata.versions)) {
    throw new Error('Invalid npm package version metadata.');
  }
  return Object.keys(metadata.versions).filter(version => stableVersion.test(version));
}

export function selectRelease(version, tags, headTags, versions) {
  parseVersion(version);
  const latest = latestVersion(versions);
  const tag = `v${version}`;
  if (headTags.includes(tag)) {
    if (latest && compareVersions(latest, version) > 0 && !versions.includes(version)) {
      throw new Error('An unpublished reservation is older than npm; inspect refs before recovery.');
    }
    return { tag, version, reserved: true };
  }
  const latestTag = latestVersion(tags.filter(tag => tag.startsWith('v'))
    .map(tag => tag.slice(1)).filter(version => stableVersion.test(version)));
  const next = nextReleaseVersion(version, latestTag ? `v${latestTag}` : '', latest);
  return { tag: `v${next}`, version: next, reserved: false };
}

export async function prepareRelease({ cwd = process.cwd(), fetchMetadata = fetch } = {}) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  if (git('status', '--porcelain')) throw new Error('Release checkout must be clean.');
  const manifestPath = join(cwd, 'package.json');
  const lockPath = join(cwd, 'package-lock.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  if (lock.version !== manifest.version || lock.packages?.['']?.version !== manifest.version
      || lock.name !== manifest.name || lock.packages[''].name !== manifest.name) {
    throw new Error('Manifest and lockfile root name/version must match before release.');
  }
  const versions = await publishedVersions(manifest.name, fetchMetadata);
  const lines = text => text ? text.split(/\r?\n/) : [];
  const release = selectRelease(manifest.version, lines(git('tag', '--list')),
    lines(git('tag', '--points-at', 'HEAD')), versions);
  if (release.reserved) return release;

  manifest.version = lock.version = lock.packages[''].version = release.version;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);
  git('add', 'package.json', 'package-lock.json');
  if (git('diff', '--cached', '--name-only')) {
    git('commit', '-m', `chore: bump version to ${release.version} [skip ci]`,
      '-m', 'Co-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>');
  }
  git('tag', release.tag);
  // Reserve the version and its exact source together, before npm can accept it.
  git('push', '--atomic', 'origin', 'HEAD:refs/heads/main', `refs/tags/${release.tag}`);
  return release;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const release = await prepareRelease();
  console.log(`tag=${release.tag}`);
}
