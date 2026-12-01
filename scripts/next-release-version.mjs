import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { compareVersions, parseVersion } from './update-ui-theme.mjs';

export function nextReleaseVersion(currentVersion, latestTag = '', latestPublished = '') {
  parseVersion(currentVersion);
  let automaticVersion = '0.1.0';
  let latest = latestPublished;
  if (latest) parseVersion(latest);
  if (latestTag) {
    if (!latestTag.startsWith('v')) throw new Error('Expected a v-prefixed release tag.');
    parseVersion(latestTag.slice(1));
    if (!latest || compareVersions(latestTag.slice(1), latest) > 0) latest = latestTag.slice(1);
  }
  if (latest) {
    const [major, minor, patch] = parseVersion(latest);
    automaticVersion = `${major}.${minor}.${patch + 1n}`;
  }
  return compareVersions(currentVersion, automaticVersion) > 0 ? currentVersion : automaticVersion;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  console.log(`v${nextReleaseVersion(version, process.argv[2])}`);
}
