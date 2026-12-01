import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const packageName = '@wintermuted/ui-theme';
const packagePath = `node_modules/${packageName}`;
const registry = 'https://registry.npmjs.org';

export function parseVersion(version) {
  // The upstream dispatch contract supports stable releases only.
  if (typeof version !== 'string' || /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(version)?.[0] !== version
      || version.length > 64) {
    throw new Error('Expected a canonical stable version (major.minor.patch).');
  }
  return version.split('.').map(BigInt);
}

export function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  }
  return 0;
}

export function dependencyVersion(specifier) {
  const asset = /^https:\/\/github\.com\/wintermuted\/wintermuted-ui\/releases\/download\/ui-theme%40([^/]+)\/wintermuted-ui-theme-([^/]+)\.tgz$/.exec(specifier);
  if (asset) {
    assert.equal(asset[0], specifier, 'Release asset URL must match exactly.');
    assert.equal(asset[1], asset[2], 'Release tag and asset version must match.');
  }
  const version = asset ? asset[1] : specifier;
  parseVersion(version);
  return version;
}

export function validateDispatch(event) {
  if (event.action !== 'ui-theme-release') throw new Error('Unexpected dispatch action.');
  const { version, release_tag: releaseTag } = event.client_payload ?? {};
  parseVersion(version);
  if (releaseTag !== `ui-theme@${version}` && releaseTag !== `v${version}`) {
    throw new Error('Release tag must match the dispatched version.');
  }
  return { version, releaseTag };
}

export function validatePublication(metadata, version) {
  if (metadata.version !== version) throw new Error('Requested version is not published.');
  const expectedTarball = `${registry}/${packageName}/-/ui-theme-${version}.tgz`;
  if (metadata.dist?.tarball !== expectedTarball
      || typeof metadata.dist?.integrity !== 'string'
      || /^sha512-[A-Za-z0-9+/]{86}==$/.exec(metadata.dist?.integrity ?? '')?.[0] !== metadata.dist?.integrity) {
    throw new Error('Published package must have an npm registry tarball and SHA-512 integrity.');
  }
}

export function validateUpdate(before, after, version, metadata) {
  assert.equal(after.manifest.dependencies[packageName], version, 'Manifest must pin the exact version.');
  assert.equal(after.lock.packages[''].dependencies[packageName], version, 'Lock root must match the pin.');
  const entry = after.lock.packages[packagePath];
  assert.equal(entry.version, version, 'Locked package must match the pin.');
  assert.equal(entry.resolved, metadata.dist.tarball, 'Locked tarball must match publication.');
  assert.equal(entry.integrity, metadata.dist.integrity, 'Locked integrity must match publication.');

  const unrelated = ({ manifest, lock }) => {
    const copy = structuredClone({ manifest, lock });
    delete copy.manifest.dependencies[packageName];
    delete copy.lock.packages[''].dependencies[packageName];
    delete copy.lock.packages[packagePath];
    return copy;
  };
  // Fail rather than include npm's incidental changes or new transitive dependencies.
  assert.deepEqual(unrelated(after), unrelated(before), 'Unrelated manifest/lockfile changes are not allowed.');
}

function readPackages(directory) {
  return {
    manifest: JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')),
    lock: JSON.parse(readFileSync(join(directory, 'package-lock.json'), 'utf8')),
  };
}

function npm(args, directory) {
  return execFileSync('npm', args, {
    cwd: directory, encoding: 'utf8', timeout: 120_000, maxBuffer: 4 * 1024 * 1024,
  });
}

async function optionalRequest(request) {
  try {
    return await request();
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

export async function updateTheme({
  github, context, core, directory = process.cwd(), runNpm = npm,
  baseSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
}) {
  const { version, releaseTag } = validateDispatch(context.payload);
  const repo = context.repo;
  const { data: repository } = await github.rest.repos.get(repo);
  const base = repository.default_branch;
  const before = readPackages(directory);
  const currentPin = before.manifest.dependencies?.[packageName];
  const current = dependencyVersion(currentPin);
  assert.equal(before.lock.lockfileVersion, 3, 'Expected lockfile version 3.');
  assert.equal(before.lock.packages[''].dependencies[packageName], currentPin, 'Existing lock root is out of sync.');
  assert.equal(before.lock.packages[packagePath].version, current, 'Existing locked version is out of sync.');

  const report = async (message) => {
    core.info(message);
    await core.summary.addRaw(`${message}\n`).write();
    return message;
  };
  if (compareVersions(version, current) <= 0) {
    return report(`Skipped ${version}: current pin ${current} is equal or newer.`);
  }

  const branch = `dependencies/ui-theme-${version}`;
  const { data: pulls } = await github.rest.pulls.list({
    ...repo, state: 'all', head: `${repo.owner}:${branch}`, base, per_page: 100,
  });
  if (pulls.length) {
    const existing = pulls[0];
    return report(`Skipped ${version}: update PR #${existing.number} is ${existing.state}. No edits or reopening: ${existing.html_url}`);
  }
  const branchRef = await optionalRequest(() => github.rest.git.getRef({ ...repo, ref: `heads/${branch}` }));
  if (branchRef) {
    throw new Error(`Branch ${branch} already exists without an update PR. Inspect it manually; it will not be overwritten.`);
  }
  const { data: permissions } = await github.request(
    'GET /repos/{owner}/{repo}/actions/permissions/workflow', repo,
  );
  if (!permissions.can_approve_pull_request_reviews) {
    throw new Error('Enable "Allow GitHub Actions to create and approve pull requests" in Settings > Actions > General before retrying. No update branch was created.');
  }

  const metadata = JSON.parse(runNpm([
    'view', `${packageName}@${version}`, 'version', 'dist', '--json', `--registry=${registry}`,
  ], directory));
  validatePublication(metadata, version);

  const temporary = mkdtempSync(join(tmpdir(), 'ui-theme-update-'));
  let files;
  try {
    for (const path of ['package.json', 'package-lock.json']) {
      writeFileSync(join(temporary, path), readFileSync(join(directory, path)));
    }
    runNpm([
      'install', `${packageName}@${version}`, '--package-lock-only', '--save-exact',
      '--ignore-scripts', '--no-audit', '--no-fund', `--registry=${registry}`,
    ], temporary);
    validateUpdate(before, readPackages(temporary), version, metadata);
    files = ['package.json', 'package-lock.json'].map(path => ({
      path, content: readFileSync(join(temporary, path), 'utf8'),
    }));
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }

  const { data: liveBase } = await github.rest.git.getRef({ ...repo, ref: `heads/${base}` });
  if (liveBase.object.sha !== baseSha) {
    throw new Error('Default branch moved after checkout. Retry the dispatch against fresh default-branch code.');
  }
  const { data: parent } = await github.rest.git.getCommit({ ...repo, commit_sha: baseSha });
  const tree = [];
  for (const file of files) {
    const { data: blob } = await github.rest.git.createBlob({
      ...repo, content: file.content, encoding: 'utf-8',
    });
    tree.push({ path: file.path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  const { data: newTree } = await github.rest.git.createTree({
    ...repo, base_tree: parent.tree.sha, tree,
  });
  const { data: commit } = await github.rest.git.createCommit({
    ...repo, tree: newTree.sha, parents: [baseSha],
    message: `chore: update ${packageName} to ${version}\n\nCo-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>`,
  });
  await github.rest.git.createRef({ ...repo, ref: `refs/heads/${branch}`, sha: commit.sha });

  const releaseUrl = `https://github.com/wintermuted/wintermuted-ui/releases/tag/${encodeURIComponent(releaseTag)}`;
  const body = `<!-- copilot-assessment:v1 -->
### Agent assessment

Self-reported assessment, not an independent review.

Assessed revision: \`${commit.sha}\`

| Dimension | Assessment | Rationale |
|---|---|---|
| Change confidence | 7/10 | ↑ Published version and integrity verified; only theme dependency entries changed.<br>↓ CI and renderer compatibility review are pending. |
<!-- /copilot-assessment -->

Updates the exact \`${packageName}\` pin from \`${current}\` to \`${version}\`, including the lockfile.

Source: [${releaseTag}](${releaseUrl}).

Major releases also require review; no auto-merge is enabled. CI Build is explicitly dispatched on this branch because PRs created with GITHUB_TOKEN do not trigger pull_request workflows. Check that run before merging. A human can close/reopen this PR to trigger normal required PR checks and the Pages preview.
`;
  const { data: pull } = await github.rest.pulls.create({
    ...repo, head: branch, base, title: `chore: update ${packageName} to ${version}`, body,
  });
  // workflow_dispatch is an explicit exception to GITHUB_TOKEN's event suppression.
  await github.rest.actions.createWorkflowDispatch({
    ...repo, workflow_id: 'ci-build.yml', ref: branch,
  });
  return report(`Opened ${pull.html_url} for ${current} -> ${version}; CI Build dispatched on ${branch}. Review required.`);
}
