# 0002: Release to npm with trusted publishing and automatic patch versions

- Status: Accepted
- Date: 2026-12-21
- Supersedes: None
- Superseded by: None

## Context

The theme is published to the public npm registry as `jsonresume-theme-wintermuted`. The release process was built up in steps:

- On 2026-07-31, [d1b0c09](https://github.com/wintermuted/jsonresume-theme-wintermuted/commit/d1b0c09e900cefb4d5c84f8114956b0a0a5d29e8) added the CI and npm publish workflows, and [d984c64](https://github.com/wintermuted/jsonresume-theme-wintermuted/commit/d984c646d8438effdf8555645f7d7d6b612e955c) switched publishing to npm trusted publishing.
- On 2026-08-02, [8d52c9c](https://github.com/wintermuted/jsonresume-theme-wintermuted/commit/8d52c9cd628c17ecafebb3986840fc2a5dc9cad8), merged in [#3](https://github.com/wintermuted/jsonresume-theme-wintermuted/pull/3), made every push to `main` bump the version.
- [#13](https://github.com/wintermuted/jsonresume-theme-wintermuted/pull/13), merged on 2026-11-30, installed an npm version that supports trusted publishing, after a release failed to authenticate with the npm bundled with Node 22.
- [#21](https://github.com/wintermuted/jsonresume-theme-wintermuted/pull/21), merged on 2026-12-01, made releases recoverable after a release published a version without recording its source, which stopped later releases.

[Publishing](../publishing.md#npm-publishing) records the reasons for the current design: trusted publishing means "No long-lived `NPM_TOKEN` secret is required"; reserving the version before publication "prevents the same unrecorded-source failure for future releases"; and "Packing only once also ensures the artifact checked is the artifact actually submitted." Why every push releases a patch version, and which alternatives were considered: not recorded.

## Decision

We will publish the package only from the `Publish And Release` workflow, [`.github/workflows/publish-release.yml`](../../.github/workflows/publish-release.yml), on `main`:

- Every push to `main`, and a manual dispatch on `main`, runs `npm test` and then releases. The workflow selects the next patch version above both the stable versions on npm and the `v<major.minor.patch>` tags, unless `package.json` already names a higher version. Pushes that queue up while a release runs may be released together.
- It commits the version and pushes the matching tag before publishing, so the tag reserves the exact source of the release.
- It authenticates to npm with trusted publishing (OIDC), using an npm version that supports it, with no long-lived npm token, and publishes with provenance.
- It packs one tarball, publishes that same tarball, and creates the GitHub release only after the registry reports identical contents.
- A published tag or npm version is never moved, deleted or overwritten. A failed release is recovered by dispatching the current workflow on `main`.

## Consequences

- Every merge to `main` starts a release, even for a documentation-only change, because `package.json` packs `README.md` and `docs/**/*.md`. Unless `package.json` names a higher version, the release is a patch.
- A minor or major release needs a reviewed change that sets the higher version in `package.json`.
- The npm package's trusted-publisher settings live outside the repository and name this repository and the workflow file `publish-release.yml`, with no environment. Renaming the workflow or adding an environment breaks publishing until those settings are updated.
- Branch rules must keep allowing the Actions bot's fast-forward version commit on `main`. Requiring a pull request for it would need a different release process and a new ADR that supersedes this one.
- A version tag shows that source was reserved, not that it was published. The workflow checks npm for the published package before it creates the GitHub release, so a GitHub release marks a completed release.
