# Publishing and dependency updates

[Back to README](../README.md)

## GitHub Pages

The theme's public page is the
[project page on www.jnyeholt.dev](https://www.jnyeholt.dev/projects/jsonresume-theme-wintermuted/).
GitHub Pages serves only redirect pages, so every old
`wintermuted.github.io/jsonresume-theme-wintermuted/` URL, including old PR
previews, lands on that project page. See
[ADR 0003](adr/0003-redirect-github-pages-to-the-jnyeholt-dev-project-page.md).

- Pushes to `main` publish `.github/pages-redirect/` to Pages.
- Every run renders the sample resume and uploads it as the `theme-preview`
  workflow artifact. Pull requests get a comment linking to the run.
- To view the preview locally, run `npm run preview:view`.

The workflow is `.github/workflows/deploy-pages.yml`.

## npm publishing

```bash
npm publish --access public
```

Automated publishing uses npm trusted publishing (OIDC) from GitHub Actions.
The release job uses GitHub-hosted Ubuntu, Node 22, and explicitly installs
npm 11.6.4: [trusted publishing](https://docs.npmjs.com/trusted-publishers/)
requires npm >=11.5.1 and Node >=22.14.0. Node 22's bundled npm 10 cannot
authenticate using OIDC, even with `id-token: write` and `--provenance`.

### Release flow

1. Merge or push changes to `main`.
2. The serialized `Publish And Release` workflow checks out current `main`, even for queued pushes or manual recovery, installs dependencies and runs `npm test`.
3. It reads stable versions directly from `registry.npmjs.org` and canonical `v<major.minor.patch>` tags. It selects the next patch above both, or an explicit higher `package.json` version. With neither tags nor published versions, the baseline is `0.1.0`. Prereleases and unrelated tags are ignored.
4. It updates `package.json` and both lockfile root versions, commits them, and atomically pushes `main` and the matching tag **before** publication. The tag reserves immutable source; it is not proof of npm publication. A concurrent `main` update rejects both pushes and stops publishing; a fresh dispatch then includes the newer source. The bot's `[skip ci]` commit uses `GITHUB_TOKEN` and does not recursively trigger publishing.
5. It packs one real tarball with lifecycle scripts disabled, checks its exact version and SHA-512 integrity on npm, and publishes that same tarball using OIDC.
6. Only after the public registry reports identical package contents does it create the GitHub release. It compares the version with fresh npm metadata and published stable GitHub releases, using `--latest=false` for an older recovered version so Latest never moves backwards. Drafts, prereleases and unrelated tags do not participate. An existing release is left intact.

### Permissions and trusted publisher

No long-lived `NPM_TOKEN` secret is required. A package maintainer must verify
the npm package's **Settings > Trusted publishing** connection: GitHub user
`wintermuted`, repository `jsonresume-theme-wintermuted`, workflow filename
`publish-release.yml` (not its path), and no environment name (this job uses none).
The connection must allow direct `npm publish`, not just staging. An unvalidated
connection expires after two days; recreate it if expired. These private
package-side settings cannot be verified or repaired in repository code.

The workflow needs `contents: write` for its version commit and tag reservation,
and `id-token: write` for npm. Branch rules must permit the Actions bot's
fast-forward version push; no force push, PAT, or new secret is used. Current
`Protect Main` rules prohibit deletion/non-fast-forward pushes but do not require
a PR for this bot commit. If that policy changes, a maintainer must permit the
release actor or switch the repository to a reviewed version-PR process.

### Verification and recovery

Only `main` runs the release job, including manual dispatches. Version selection
fails closed on registry errors or malformed metadata; only 404 means a new
package. Pre-publication exact-version lookup remains a single request
(30-second timeout); only HTTP 404 permits publication.

After publication (or a matching skip), HTTP 404 is retried up to 31 requests,
20 seconds apart, with a 10-second timeout per request including the response
body. npm can take several minutes to process a successful publish, so the waits
add up to 10 minutes. The total request-and-wait budget is at most 910 seconds
(15 minutes 10 seconds), plus scheduling overhead. Retry progress goes to stderr;
exhaustion fails without success output. HTTP errors other than 404, network
errors/timeouts, invalid metadata, and integrity mismatches fail immediately,
without retries.
An existing reserved version is skipped only when its SHA-512 integrity matches
the local packed contents. Verification must succeed before the GitHub release
is created. The reservation remains available for recovery if publication or
verification fails. No credentials are tested with `npm whoami`, which does not
validate OIDC permissions.

Do not rerun a failed historical run: it retains the old workflow.
If publication, verification, or GitHub release creation fails, manually dispatch
the current workflow on `main`. If `HEAD` is still the reserved tag's commit,
recovery checks live remote `main` still equals `HEAD`, then uses that same
version: it publishes if absent, skips an identical published tarball, and
completes a missing GitHub release without another bump.

Changed source on `main` gets a new patch above every reservation and published
stable version instead. A reservation missing from npm but older than an already
published version fails rather than moving `latest` backwards.
Different contents at an existing reservation always fail closed: inspect the
package/refs, then commit a corrected higher version to both manifests to start
a new reservation. Never move/delete a published tag or overwrite npm contents.
Queued pushes may coalesce into the newest `main` source rather than releasing
each intermediate commit individually.

No live publication, tag/release mutation, or publishing rerun is needed for
development validation. `npm test` covers offline registry failures, integrity
mismatches, numeric registry-aware selection, local-bare-repository atomic pushes,
concurrent source changes during new reservation and recovery, clean-clone
recovery, monotonic Latest selection and workflow step ordering.

### Publication gap diagnosed on 2026-12-01

The [successful `0.1.4` run](https://github.com/wintermuted/jsonresume-theme-wintermuted/actions/runs/46520397230)
published to the public npm registry and verified identical contents before
creating its GitHub release. A local `npm view` reporting only `0.1.0` used
`packagefeedproxy.microsoft.io`, not the authoritative registry. Check explicit
public npm metadata before concluding GitHub releases were never published.

The [`0.1.5` run](https://github.com/wintermuted/jsonresume-theme-wintermuted/actions/runs/46712206696)
reported publication success but exhausted the registry propagation wait, leaving
no version commit or tag. The [next source-change run](https://github.com/wintermuted/jsonresume-theme-wintermuted/actions/runs/46730639178)
selected `0.1.5` again from `v0.1.4`, found different immutable contents on npm,
and correctly stopped. This stranded subsequent source updates.
Registry-aware selection now advances past occupied versions without inventing
historical tags or overwriting packages. Reservation before publication prevents
the same unrecorded-source failure for future releases. Packing only once also
ensures the artifact checked is the artifact actually submitted.

## Shared theme dependency updates

The current dependency uses an official `2.2.1` GitHub release asset; see
[the dependency contract](theme-architecture.md#shared-theme-dependency).
The receiver recognizes that pin for comparisons, but proposed registry updates
must still pass public npm publication verification.

`.github/workflows/update-ui-theme.yml` receives the library's
`repository_dispatch` event `ui-theme-release`, with `client_payload.version`
(canonical stable `major.minor.patch`) and `client_payload.release_tag`
(`ui-theme@<version>` or legacy `v<version>`). Prereleases, build metadata,
leading zeros, mismatched tags, and non-version input are rejected, matching
the upstream stable-release contract.

The receiver runs only code checked out from the repository's default branch.
It verifies the exact version, npm registry tarball, and SHA-512 integrity,
then uses npm with lifecycle scripts disabled in an isolated manifest/lockfile
copy. Only the exact theme pin and its corresponding lock entries may change.
It creates `dependencies/ui-theme-<version>` from the checked-out default-branch
commit and opens a PR; **even major upgrades require review and are never merged
automatically**. The renderer and current pin stay unchanged until that PR merges.

Equal/older versions are logged as skipped. Repeated events for an existing open
or closed PR are also logged as skipped, without overwriting reviewer edits or
reopening rejected updates. Branches without a matching PR are treated as
collisions, not force-pushed. A moving default branch, npm/network failure,
unsynchronized existing lockfile, or incidental dependency changes fail explicitly.
If a future library release introduces transitive dependencies or npm rewrites
unrelated lock entries, update those manually in a reviewed PR instead.

### Permissions and rollout

- Merge this receiver and the CI workflow change to the default branch before
  enabling the upstream recipient.
- In **Settings > Actions > General**, enable **Allow GitHub Actions to create
  and approve pull requests**. The receiver checks this setting before creating
  a branch; it does not approve reviews. The default read-only token setting can
  remain: the update job requests `contents: write`, `pull-requests: write`, and
  `actions: write` explicitly. Repository/organization policies must permit
  these permissions and creation of the update branches.
- The upstream `wintermuted/wintermuted-ui` workflow must list this repository
  and its existing `DOWNSTREAM_PAT` must have access to dispatch here (fine-grained
  token: repository **Contents: write**; classic token: `repo`).
  No downstream PAT, npm token, or new secret is required. Public npm reads
  use `https://registry.npmjs.org`.
- PRs created with `GITHUB_TOKEN` do not trigger ordinary `pull_request` workflows.
  The receiver explicitly dispatches **CI Build** on the new update branch
  (`workflow_dispatch` is exempt from that suppression). It runs the usual
  `npm ci`, module-load check, renderer/automation tests, and package-content check.
  The workflow code initially comes from the trusted default branch, not the payload.
  Inspect this branch run before merging. A dispatched run may not satisfy rules
  requiring a `pull_request` event or a merge-ref check; a human must close/reopen
  the PR to trigger normal PR CI and the Pages preview. No token workaround or
  preview/deployment permissions are added to the receiver.
- If branch creation succeeds but PR creation fails, inspect the orphan branch
  and create its PR manually (or delete that specific branch before retrying).
  If CI dispatch fails after PR creation, run CI Build manually on the update
  branch or human-close/reopen the PR. Repeated events deliberately do not
  overwrite, reopen, or retrigger existing PRs.
- GitHub concurrency keeps one running and one pending receiver; bursts can
  replace a pending event. There is no automatic retry or backfill. After rollout,
  a library maintainer can re-dispatch an already published release using the
  upstream workflow. No live/test dispatch is needed when developing the receiver.

`npm test` includes offline tests with fake npm and GitHub responses for payload
validation, publication failures, synchronized/preserved dependency files, version
ordering, repeated/closed PRs, branch collisions, permissions, and API failures.

### Previous registry pin

The previous pin, **0.21.4**, was verified as the public npm registry's latest
stable version on 2026-11-29. Its published tarball preserved all five then-embedded
CSS sheets byte-for-byte relative to 0.21.3; that upstream release changed only
the showcase's mobile title/hamburger layout, which this renderer does not use.
No template, React dependency, CSS entry-point migration, or visual baseline
change was required for that update.

Registry selection matters: the development machine's configured Microsoft
package feed advertised 1.0.0, while explicit `registry.npmjs.org` lookups returned
404 for 1.0.0 and the upstream GitHub release 2.0.2. GitHub releases and mirrored
feed versions are not proof of public npm publication. The old pin retained the
public npm tarball URL and verified SHA-512 integrity; registry upgrades must
recheck the public registry rather than infer availability from an upstream manifest.
