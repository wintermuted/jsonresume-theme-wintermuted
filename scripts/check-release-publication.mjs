import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

export async function checkPublication(pack, {
  fetchMetadata = fetch, requirePublished = false, wait = sleep, reportProgress = console.error,
} = {}) {
  if (!Array.isArray(pack) || pack.length !== 1) {
    throw new Error('Expected exactly one packed release package.');
  }
  const { name, version, integrity } = pack[0];
  if (typeof name !== 'string' || !name || typeof version !== 'string' || !version
    || typeof integrity !== 'string' || !/^sha512-[A-Za-z0-9+/]{86}==$/.test(integrity)) {
    throw new Error('Packed release metadata must include name, version, and SHA-512 integrity.');
  }
  // npm can take several minutes to process a successful publish: 30 waits of 20 seconds is 10 minutes.
  const attempts = requirePublished ? 31 : 1;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const response = await fetchMetadata(
      `https://registry.npmjs.org/${encodeURIComponent(name)}/${encodeURIComponent(version)}`,
      { signal: AbortSignal.timeout(requirePublished ? 10_000 : 30_000) },
    );
    if (response.status === 404) {
      if (!requirePublished) return true;
      if (attempt === attempts) {
        throw new Error(`${name}@${version} is not visible on npm after ${attempts} attempts; no GitHub release will be created.`);
      }
      reportProgress(`${name}@${version} is not visible on npm (attempt ${attempt}/${attempts}); retrying in 20 seconds.`);
      await wait(20_000);
      continue;
    }
    if (!response.ok) throw new Error(`npm registry lookup failed: HTTP ${response.status}.`);
    const metadata = await response.json();
    if (metadata?.name !== name || metadata.version !== version || metadata.dist?.integrity !== integrity) {
      throw new Error(`${name}@${version} registry contents do not match the packed release; refusing GitHub release.`);
    }
    return false;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , packPath, mode] = process.argv;
  if (!packPath || (mode !== undefined && mode !== '--require-published')) {
    throw new Error('Usage: node scripts/check-release-publication.mjs <pack.json> [--require-published]');
  }
  const publish = await checkPublication(JSON.parse(readFileSync(packPath, 'utf8')), {
    requirePublished: mode === '--require-published',
  });
  console.log(`publish=${publish}`);
}
