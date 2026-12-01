# jsonresume-theme-wintermuted

Open-source JSON Resume theme extracted from the private CV repository.

## Preview

These screenshots use the bundled Alex Winter sample resume rendered with this theme.

### Summary And Experience

![Alex Winter summary and experience preview](examples/screenshots/alex-winter-summary.png)

### Projects

![Alex Winter projects preview](examples/screenshots/alex-winter-projects.png)

## Install

```bash
npm install jsonresume-theme-wintermuted
```

The shared `@wintermuted/ui-theme` package is installed automatically as a dependency of this theme.
It is pinned to the official `2.3.0` GitHub release tarball, with its integrity
recorded in `package-lock.json`. Installation requires access to GitHub release
assets rather than npm registry metadata for this dependency. To upgrade it,
select a versioned asset from the upstream release and regenerate the lockfile;
do not use a local tarball path or a moving release URL.
The automated dependency updater recognizes this pin for version comparisons;
it still requires npm publication verification before proposing a newer registry
version. It does not silently fall back to another source.

### Shared presentation contracts

The `ui-theme@2.3.0` release asset was retrieved and checked against its official
SHA-256 digest:
`aa6903bddbeff87c468d12ef162bbc39021d83263fbaad397bb48055df450f07`.
Source: [official release asset](https://github.com/wintermuted/wintermuted-ui/releases/download/ui-theme%402.3.0/wintermuted-ui-theme-2.3.0.tgz),
published December 1, 2026. Its downloaded bytes also match the lockfile's
SHA-512 integrity; failed aggregate release runs do not invalidate this asset.
The installed public CSS and packaged consumer guide, not unreleased upstream
source, define the contracts consumed here:

- Navigation uses `.wm-side-nav-nested`, its group/sublist/subitem/sublink/label
  slots, and `.wm-side-nav-end` for the existing right-side setting.
  Adjacent anchors supply `aria-expanded` and unique `aria-controls`; one link
  supplies `aria-current="location"`. Scroll tracking and focus recovery before
  automatic collapse remain resume-owned.
- Project media uses `.wm-gallery-lightbox-viewer`, shared header/title/meta,
  content/image/SVG, navigation/icon, close and status/caption/counter slots.
  `.wm-active`, `aria-hidden` and direct-media `hidden` state are synchronized
  by the local controller, which also owns focus trapping/return, background
  inertness, keyboard navigation, scroll locking and Mermaid rendering.
- Entry rows use `.wm-entry-header` from the public `layout.css` sheet, whose
  other layout selectors are opt-in and do not match the resume shell. Local
  `role-header` hooks retain heading margins and mobile layout; date typography,
  helpers, nowrap and print policy are unchanged. Shared date/meta typography
  is deliberately not applied.
- Existing permalink-bearing section/company/entry headings use `.wm-heading`
  and direct-child `a.wm-heading-anchor` links from public `heading-anchor.css`.
  The resume still supplies IDs, accessible names, insertion, replace-history
  navigation and scroll targets. Local rules preserve sticky section headings
  and align their marker with the padded heading text.
- Repeated "Key Projects", "Skills" and "Relevant Positions" spans, plus project
  category `h3` headings, use `.wm-editorial-label` from public
  `editorial-label.css`. They intentionally become 0.875rem, secondary text,
  weight 500, line-height 1.6 and tracking 0.06em, with normal/anywhere wrapping.
  Their semantic levels, local margins/borders and surrounding layout remain.
  Dates, positions, professional labels, navigation and viewer metadata do not
  opt in. Section headings retain their existing typography.

The nested navigation has brighter secondary labels/sublinks and shared CSS
chevrons. The viewer intentionally has brighter wrapping metadata/captions,
non-overlapping mobile controls and a full-stage, aspect-preserving SVG surface.
Small local compatibility rules preserve the resume backdrop/image treatment,
bound intrinsic media tracks and stretch the stage within its grid row, and
make visibility immediate for reliable modal focus entry. Gallery captions can
break unbroken references. Application spacing, sticky/mobile placement, print,
summary/detail behavior, scrolling and Game of Life remain local.

Permalink markers are now visible at rest in an inside, logical-start gutter
instead of hidden at negative offsets. Shared hover/focus underline, keyboard
focus ring, forced-color treatment and motion-free appearance apply, including
on touch layouts. Print hides markers, removes their gutter/minimum height,
keeps section headings non-sticky, and forces editorial labels to local light
secondary text even when the screen theme is dark. Only selected public CSS
sheets are embedded; no additional shared JavaScript/controller is loaded.

For local development before publish:

```bash
npm install ../jsonresume-theme-wintermuted
```

## Usage with resumed

```bash
resumed render resume.json -t jsonresume-theme-wintermuted -o resume.html
```

Project screenshots declared in `resume.json` are inlined automatically when `src` points to a local image file. Relative paths are resolved from the directory where you run `resumed render`, which keeps exported HTML self-contained for local viewing, GitHub Pages, and other static hosts.

## Scripts

The package includes these local preview scripts:

- `npm run preview:render` renders `examples/resume.sample.json` to `examples/preview.html`
- `npm run preview:serve` serves the repository at `http://localhost:4175/`
- `npm run preview:open` opens `http://localhost:4175/examples/preview.html`
- `npm run preview:view` renders the sample, ensures a local server is available, and opens the preview page

## Local Viewing

This repository includes a sample resume payload for quickly previewing theme changes.

```bash
npm run preview:render
npm run preview:serve
npm run preview:open
```

`preview:render` uses the local theme renderer (`index.js`) directly, so it works in this repository without publishing or npm linking.

Recommended local preview flow:

1. Run `npm run preview:render` after changing templates, helpers, or CSS.
2. Run `npm run preview:serve` to start the local preview server.
3. Run `npm run preview:open` to open the rendered sample resume.
4. Use `npm run preview:view` when you want the render, server check, and open steps handled for you.

Files:

- `examples/resume.sample.json`
- `examples/preview.html` (generated)

You can also run:

```bash
npm run preview:view
```

This renders the sample and starts a local server on `http://localhost:4175/`.
If a preview server is already running on that port, the script reuses it and opens the preview page.

## Browser regression gate

**CI Build** also runs the actual `render()` output with embedded shared/local CSS
in Chromium using Playwright **1.58.2**, inside
`mcr.microsoft.com/playwright:v1.58.2-noble` on an `ubuntu-24.04` runner.
The workflow also pins that image's observed SHA-256 digest and Node 20.20.2.
The npm/browser image versions must stay synchronized. This is a pinned
Playwright/Ubuntu userspace, not a cross-platform screenshot promise; the hosted
runner kernel/hardware and Actions implementations can still change.

The bounded matrix is 1280 x 900 desktop and 390 x 844 mobile emulation, each
with OS light/dark preference, at device scale 1, en-US and UTC. Fifteen committed
images cover summary, expanded experience and detailed media in all four cases,
plus focused/right desktop navigation and print from dark summary. Assertions
check actual visibility, disclosure ARIA/classes and view reset, persisted theme
and layout choices, section/subsection navigation, horizontal overflow, and
print overrides. Screenshots complement these assertions rather than replacing
them. The print button is observed via a `window.print` spy; print CSS is
emulated and an A4 PDF retained as pagination evidence, **not** a PDF comparison
or a test of the native print dialog.

Additional behavioral cases cover nested-navigation expansion/current-location
ARIA, unique controls, collapsed keyboard order, explicit hidden state, focus
recovery and persisted end alignment; shared entry-header layout; and modal
image/SVG navigation, focus/inert/scroll restoration, stage bounds and control
separation. Directional navigation skips unrendered or invalid diagrams without
changing direct-open rejection; screenshot preview labels fall back to visible
captions when alternative text is empty or missing. Viewer image/SVG captures
are retained as evidence, not baselines.
Typography cases additionally check direct-child permalink semantics/targets,
accessible names, native keyboard activation/focus, replace-history URLs,
fragment reload, sticky placement, wrapping and inside-gutter bounds at 320px
in LTR/RTL, forced-color focus, editorial typography and light-print visibility.
The label/heading adoption intentionally changes screen and print captures;
existing Linux baselines must be captured and reviewed in the pinned CI
environment before merging, never regenerated on Windows.
On Windows, `npx playwright test --ignore-snapshots` exercises these assertions
without comparing or rewriting the Linux baselines. It does not establish that
the Linux visual gate passes: intentional visual changes require the CI
capture/review procedure below before merging.

`scripts/browser/server.mjs` renders the bundled Alex Winter sample directly,
adding work/project keywords, a linked work project, languages/interests and an
inline SVG image for representative tags and media. No production template,
styles or package version are altered for tests. Each test gets a fresh browser
context; persistence assertions reload within that context rather than seeding
the expected UI state.

Google Fonts CSS is replaced with an empty sheet: screenshots exercise the
pinned Linux system-font fallback, not downloaded Inter. The default fixture
contains no Mermaid diagrams. The additional `/?viewer` fixture uses long
metadata/captions and deterministic SVGs supplied by a Mermaid-module stub to
exercise dimension/viewBox normalization, containment and theme refresh.
`/?viewer-feedback` additionally covers caption-based labels and consecutive
unpreviewable diagrams between valid media in both navigation directions. This
checks the consumer controller, not the real Mermaid renderer. Other external
requests and browser script errors fail. This does **not** verify CDN availability, real Mermaid,
remote project assets, Firefox/WebKit, physical phones, accessibility compliance,
Game of Life, or animation timing. Decorative randomness is seeded without
removing its DOM. Reduced motion is requested, and Playwright finishes CSS
animations/transitions during screenshots; real scroll listeners and smooth
navigation still execute. There are no broad element masks or visibility fixes.
Full-page captures include the real fixed viewport-sized tile background:
the change of background below the initial viewport is existing behavior.
The print baseline also preserves existing dark shared accent tags rather than
changing production CSS to make them white.

### Reviewing and changing baselines

The initial fifteen baselines were observed and visually reviewed from
[CI capture 46321519427](https://github.com/wintermuted/jsonresume-theme-wintermuted/actions/runs/46321519427)
at renderer/test revision `29c1b8c4445602807f453815d9e17a410292bf69`:
Ubuntu 24.04.3 LTS, Node 20.20.2, Chromium 145.0.7632.6. Its capture and
subsequent strict comparison both passed (six cases, six matrix exclusions).
The first proof-runner rejected the missing image correctly but then failed on
its own wording check; that check was corrected to Playwright's observed error.
The committed images must also pass an ordinary **no-capture** CI run.

The six desktop navigation baselines (light/dark summary and detailed, plus
focused left/right) were subsequently reviewed from
[CI capture 46728598044](https://github.com/wintermuted/jsonresume-theme-wintermuted/actions/runs/46728598044)
at `a0c2efb395b8f1725b944c4cc86a8efa9f76454e` on the same pinned renderer.
Changes were confined to the intended shared navigation text spacing and
chevrons at the configured visual threshold; all nine other baselines still
passed unchanged. Only those six desktop candidates were committed. Capture,
strict comparison and all failure probes passed with 24 behavioral cases and
eight intentional matrix exclusions.

All fifteen heading/editorial-label baselines were then reviewed from
[CI capture 46763845641](https://github.com/wintermuted/jsonresume-theme-wintermuted/actions/runs/46763845641)
at `cad599ea6d874a807f02c73f8920213a8565c3b5`, again on Ubuntu 24.04.3,
Node 20.20.2 and Chromium 145.0.7632.6. Old/new comparisons covered summary,
expanded experience, detailed, focused left/right and dark-to-print output.
The visible inside-gutter markers, larger/brighter wrapping editorial labels
and resulting vertical reflow were intentional; print retained hidden markers,
no gutter and light label text. Capture and strict comparison each passed
32 cases with eight intentional exclusions, and all four failure probes passed.
Only those reviewed Linux PNGs were copied; comparison settings were unchanged.

`npm run test:browser` defaults to **no updates**, locally and in CI. Missing
baselines fail without being written; changed screenshots fail at zero differing
pixels after Playwright's per-pixel 0.2 color threshold. No retries are used.
Never use a Windows/macOS run to bless the Linux baselines.

For an intentional visual change, manually dispatch **CI Build** on the branch
with `capture_baselines=true`. That explicit step captures **candidates**, then
immediately reruns the no-update gate and failure probes on the same platform.
Download `browser-baseline-candidates`, review every affected PNG against the
intended change (and old expected/actual/diff images), and commit only the reviewed
files under `scripts/browser/baselines/`. Capture never commits or approves them.
Rerun normal CI with the input left false before merging. A capture-only run
does not establish that the committed baselines pass. Upgrading Playwright or
the image requires the same explicit review; don't bulk-accept unexplained diffs.

The `browser-results` artifact retains the HTML report, failed-test traces,
expected/actual/diff PNGs, print PDF and platform/revision evidence for 14 days,
including failed capture attempts. Open the downloaded HTML report with
Playwright's `show-report` command; inspect traces with `show-trace`.
`npm run test:browser:probes` deliberately changes heading size, disables a
disclosure click, exposes print controls, and selects nonexistent baselines.
It requires exactly one test failure at the intended assertion for each probe,
and retains separate JSON/HTML/trace evidence. Probe failures are expected;
a probe escaping the gate or failing for an unrelated reason fails the job.

## GitHub Pages Publishing

This repository publishes a live preview of the sample resume through GitHub Pages using Actions.

- Pushes to `main` publish production content to the root Pages site.
- Pull requests to `main` publish isolated previews under `previews/pr-<number>/`.
- Closing a pull request removes its preview directory from `gh-pages`.

Workflows:

- `.github/workflows/deploy-pages.yml`
- `.github/workflows/cleanup-pr-preview.yml`

## What this package contains

- `resume.hbs` main Handlebars template
- `partials/` section partials
- `helpers/` helper functions
- `style.css` theme-specific styles
- Runtime CSS embedding from `@wintermuted/ui-theme`

`partials/projects.hbs` owns category grouping and the single lightbox overlay.
Both categories render `partials/project-entry.hbs`; only work-related entries
enable relevant-position links. `partials/project-gallery.hbs` renders images
before diagrams and is included only when either media collection is nonempty.

Toolbar controls, detail disclosures, keyword/project tags, and section navigation
use the shared `wm-btn-pill`, `wm-btn-expand`, `wm-tag`, `wm-tag-accent`, and
`wm-side-nav` classes. Highlights and separators use `wm-list` and `wm-separator`.
Project media use `wm-gallery`, its figure/diagram variants, and the shared
lightbox overlay, close button, and image styles.
The local stylesheet owns resume layout, nested navigation, view visibility,
and print overrides; shared component appearance comes from the library.
Disclosure buttons keep `aria-expanded` synchronized with their visible details.

### Shared CSS embedding

Static exports embed the pinned library's public `styles/tokens.css`,
`styles/base.css`, `styles/components/button.css`, `styles/components/tag.css`,
`styles/components/list.css`, `styles/components/separator.css`,
`styles/components/side-nav.css`, and `styles/components/gallery.css`,
in that order, followed by `style.css`.
The base sheet retains element resets, selection, table, and inline-code styles;
tokens retain both light and dark palettes. Unused component sheets are not embedded.
Resume layout, print overrides, and interactions remain application-owned.
Local gallery compatibility styles preserve uncropped images, 6px corners,
overlay borders, persistent caption colors, and the existing dark surfaces.
The lightbox retains its resume-specific dimensions, backdrop, SVG container,
navigation controls, project metadata, and `.active` state adapter. Shared
lists retain resume spacing and print colors. No library upgrade is required.

Stylesheets resolve through Node's package exports, including installed local
directory dependencies and npm links with their own dependencies installed.
File URLs are decoded with Node's file URL utilities, including Windows drive
letters, spaces, and percent-encoded filenames. No legacy package names or
uninstalled sibling checkouts are searched.

The embedder expands local relative imports written as quoted strings or
`url(...)` (quoted or unquoted), including multiline directives and comments.
Imports must precede rules. Repeated imports retain their cascade order.
Missing required sheets, missing imports, and cycles throw contextual errors.
Conditional imports (media, supports, or layer), CSS-escaped import targets,
remote/protocol-relative URLs, and query/fragment targets fail explicitly:
they are not stripped, fetched, or inlined with altered semantics.
This does not change the template's existing external font and Mermaid resources.

### Shared tokens

The pinned `@wintermuted/ui-theme` 0.21.4 package supplies `--wm-font-sans`
for body typography and `--wm-radius-base` (8px) for lightbox media. Local
color aliases already consume its text, background, surface, border, and link
tokens, while retaining print-specific colors and standalone fallbacks.

That package does not export spacing tokens. Resume spacing remains local,
as do the 3px navigation corners, 6px gallery corners, Game of Life styling,
and the dark navigation/gallery surface (`#1e1e1e`), which have no equivalent
shared token. Do not substitute approximate scale values or upgrade the
dependency solely to remove these local values.

## Publish

```bash
npm publish --access public
```

Automated publishing uses npm trusted publishing (OIDC) from GitHub Actions.
The release job uses GitHub-hosted Ubuntu, Node 22, and explicitly installs
npm 11.6.4: [trusted publishing](https://docs.npmjs.com/trusted-publishers/)
requires npm >=11.5.1 and Node >=22.14.0. Node 22's bundled npm 10 cannot
authenticate using OIDC, even with `id-token: write` and `--provenance`.

Release flow:

1. Merge or push changes to `main`.
2. The serialized `Publish And Release` workflow checks out current `main`, even for queued pushes or manual recovery, installs dependencies and runs `npm test`.
3. It reads stable versions directly from `registry.npmjs.org` and canonical `v<major.minor.patch>` tags. It selects the next patch above both, or an explicit higher `package.json` version. With neither tags nor published versions, the baseline is `0.1.0`. Prereleases and unrelated tags are ignored.
4. It updates `package.json` and both lockfile root versions, commits them, and atomically pushes `main` and the matching tag **before** publication. The tag reserves immutable source; it is not proof of npm publication. A concurrent `main` update rejects both pushes and stops publishing; a fresh dispatch then includes the newer source. The bot's `[skip ci]` commit uses `GITHUB_TOKEN` and does not recursively trigger publishing.
5. It packs one real tarball with lifecycle scripts disabled, checks its exact version and SHA-512 integrity on npm, and publishes that same tarball using OIDC.
6. Only after the public registry reports identical package contents does it create the GitHub release. It compares the version with fresh npm metadata and published stable GitHub releases, using `--latest=false` for an older recovered version so Latest never moves backwards. Drafts, prereleases and unrelated tags do not participate. An existing release is left intact.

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

Only `main` runs the release job, including manual dispatches. Version selection
fails closed on registry errors or malformed metadata; only 404 means a new
package. Pre-publication exact-version
lookup remains a single request (30-second timeout); only HTTP 404 permits
publication. After publication (or a matching skip), HTTP 404 is retried up to
12 requests, 10 seconds apart, with a 10-second timeout per request including
the response body. The total request-and-wait budget is at most 230 seconds
(3 minutes 50 seconds), plus scheduling overhead. Retry progress goes to stderr;
exhaustion fails without success output. HTTP errors other than 404, network
errors/timeouts, invalid metadata, and integrity mismatches fail immediately,
without retries. An existing reserved version is
skipped only when its SHA-512 integrity matches the local packed contents.
After publication (or a matching skip), verification must succeed before the
GitHub release is created. The reservation remains available for recovery if
publication or verification fails. No credentials are tested with
`npm whoami`, which does not validate OIDC permissions.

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

Do not rerun a failed historical run: it retains the old workflow.
If publication, verification, or GitHub release creation fails, manually dispatch
the current workflow on `main`. If `HEAD` is still the reserved tag's commit,
recovery checks live remote `main` still equals `HEAD`, then uses that same
version: it publishes if absent, skips an identical
published tarball, and completes a missing GitHub release without another bump.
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

## Shared theme dependency updates

The current pin, **0.21.4**, was verified as the public npm registry's latest
stable version on 2026-11-29. Its published tarball preserves all five embedded
CSS sheets byte-for-byte relative to 0.21.3; the upstream release changes only
the showcase's mobile title/hamburger layout, which this renderer does not use.
No template, React dependency, CSS entry-point migration, or visual baseline
change is required.

Registry selection matters: the development machine's configured Microsoft
package feed advertised 1.0.0, while explicit `registry.npmjs.org` lookups returned
404 for 1.0.0 and the upstream GitHub release 2.0.2. GitHub releases and mirrored
feed versions are not proof of public npm publication. This pin retains the public
npm tarball URL and verified SHA-512 integrity; later upgrades must recheck the
public registry rather than infer availability from an upstream manifest.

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
