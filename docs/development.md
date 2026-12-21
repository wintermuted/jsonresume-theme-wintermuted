# Development and browser testing

[Back to README](../README.md)

## Local preview

The bundled `examples/resume.sample.json` payload lets you preview theme changes
without publishing or npm linking. Install dependencies with `npm install`
(run `npm run lockfile:normalize` before committing any lockfile change; see
[Development](../README.md#development)), then:

```bash
npm run preview:view
```

This renders `examples/preview.html`, ensures a server is available at
`http://localhost:4175/`, and opens the preview page. An existing server on that
port is reused.

The individual steps are also available:

| Script | Purpose |
| --- | --- |
| `npm run preview:render` | Render the sample using the local `index.js` renderer. |
| `npm run preview:serve` | Serve the repository at `http://localhost:4175/`. |
| `npm run preview:open` | Open `http://localhost:4175/examples/preview.html`. |
| `npm run preview:site` | Build the published preview site (the `_site/` folder that GitHub Pages deploys) from the page list in `scripts/preview-pages.mjs`. |

Rerun `preview:render` after changing templates, helpers, or CSS.

To try the unpublished theme from a separate consumer project:

```bash
npm install ../jsonresume-theme-wintermuted
```

## Packed-consumer gate

**CI Build / validate-package** runs `npm run test:package` after the Node tests
on pull requests, pushes to `main`, and manual workflow dispatches. This replaces
the package dry-run; browser checks and publishing remain separate. There is no
schedule, publication, or additional permission grant.

The runner uses `npm pack --ignore-scripts` to create the actual theme tarball,
then installs it in an OS temporary directory outside the checkout. A generated
v3 consumer lock projects the repository lock's non-development dependency tree,
preserving exact versions, resolved URLs and integrities, including the official
shared-theme release tarball. The packed theme has its own SHA-512 lock entry.
The consumer declares the runtime dependencies at its root to preserve that
locked tree; this is deliberately not a fresh semver-resolution test.
`npm ci --ignore-scripts --bin-links=false` must leave the lock unchanged, and installed versions
must match. Missing or incompatible lock entries fail rather than falling back
to newer dependencies.

A copied, self-contained verifier imports only the installed package. It checks
both project categories, present/absent relevant-position links, escaping,
consumer-local image inlining, exact nested-partial multiline Mermaid source
(allowing the existing outer page indentation in full HTML), required
templates/helpers/assets, and selectively embedded shared/local CSS without
unresolved templates or actual CSS imports. No fixture or renderer is imported
from the checkout. Ancestor `node_modules`, installed symlinks/junctions and
escaping realpaths are rejected; `NODE_PATH` and `NODE_OPTIONS` are removed.
Global CommonJS search paths are disabled in verifier processes. All source
helpers and partials must appear in both the pack manifest and installed tree.
The negative control deletes `project-gallery.hbs` only in the installed copy
and requires a fresh render process to fail specifically at that missing partial.
All temporary files are removed on success or failure; install/render errors and
command timeouts fail the check. Forced process termination can bypass cleanup.

Run the same bounded smoke check locally:

```bash
npm run test:package
```

It needs network access to the locked artifact URLs but no source-checkout
`node_modules`. CI logs retain package identity, SHA-512, file/dependency counts,
Node/npm versions and negative-control evidence. This proves the exercised
packed artifact can render standalone HTML with installed locked dependencies,
not npm registry publication, a minimal dependency layout, an adversarial
filesystem sandbox, browser/visual correctness, or offline availability of
fonts, Mermaid and other remote media. Existing focused tests remain the
detailed behavior/CSS contract; this smoke check is intentionally not a second
full suite and never invokes `npm test`.

## Browser regression gate

**CI Build** runs the actual `render()` output with embedded shared/local CSS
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

### Fixtures and limitations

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
requests and browser script errors fail.

This does **not** verify CDN availability, real Mermaid, remote project assets,
Firefox/WebKit, physical phones, Game of Life, or animation timing. Automated
accessibility checks are separate; see [Accessibility gate](#accessibility-gate).
Decorative randomness is seeded without removing its DOM.
Reduced motion is requested, and Playwright finishes CSS animations/transitions
during screenshots; real scroll listeners and smooth navigation still execute.
Because reduced motion is requested, the Game of Life button is not offered in
these captures. There are no broad element masks or visibility fixes. Full-page captures include
the real fixed viewport-sized tile background: the change of background below
the initial viewport is existing behavior. The print baseline also preserves
existing dark shared accent tags rather than changing production CSS to make
them white.

### Reviewing and changing baselines

`npm run test:browser` defaults to **no updates**, locally and in CI. Missing
baselines fail without being written; changed screenshots fail at zero differing
pixels after Playwright's per-pixel 0.2 color threshold. No retries are used.
Never use a Windows/macOS run to bless the Linux baselines.

For an intentional visual change:

1. Manually dispatch **CI Build** on the branch with `capture_baselines=true`.
   This captures **candidates**, then immediately reruns the no-update gate and
   failure probes on the same platform.
2. Download `browser-baseline-candidates` and review every affected PNG against
   the intended change and old expected/actual/diff images.
3. Commit only the reviewed files under `scripts/browser/baselines/`. Capture
   never commits or approves them.
4. Rerun normal CI with the input left false before merging. A capture-only run
   does not establish that the committed baselines pass.

Upgrading Playwright or the image requires the same explicit review; don't
bulk-accept unexplained diffs.

The `browser-results` artifact retains the HTML report, failed-test traces,
expected/actual/diff PNGs, print PDF and platform/revision evidence for 14 days,
including failed capture attempts. Open the downloaded HTML report with
Playwright's `show-report` command; inspect traces with `show-trace`.

`npm run test:browser:probes` deliberately changes heading size, disables a
disclosure click, exposes print controls, and selects nonexistent baselines.
It requires exactly one test failure at the intended assertion for each probe,
and retains separate JSON/HTML/trace evidence. Probe failures are expected;
a probe escaping the gate or failing for an unrelated reason fails the job.

### Baseline review history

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

Twelve baselines were then reviewed from
[CI capture 50707992171](https://github.com/wintermuted/jsonresume-theme-wintermuted/actions/runs/50707992171)
for the accessibility fixes, on the same pinned renderer. The light desktop and
mobile captures changed only by the darker muted text colour. On mobile in both
themes the header now scrolls away instead of sticking, which repositions the
full-page and expanded-experience captures. Desktop dark detailed changed by a
few anti-aliased pixels on tag pill edges. The other three desktop dark captures
and the print capture are unchanged.

## Accessibility gate

The theme follows the wintermuted accessibility standard (WCAG 2.2 Level AA).
**CI Build / browser-compatibility** runs `npm run test:a11y` after the
screenshot gate, in the same pinned Playwright image, and any axe violation
fails the job. The scan runs even if the screenshot gate failed, so both reports
reach the `browser-results` artifact (the accessibility report is under
`playwright-report/accessibility`).

`scripts/browser/accessibility.spec.mjs` uses `@axe-core/playwright` with the
tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa`, and also enables
axe's experimental Label in Name rule. It has no JSX or Storybook layer: the
standard's static lint and component checks don't apply to Handlebars templates,
so `.oxlintrc.a11y.json` isn't used here.

**The page list.** `scripts/preview-pages.mjs` lists every page the preview site
publishes (title, source résumé JSON, published path and local preview path).
`npm run preview:site` builds `_site/` from it for `deploy-pages.yml`, the
browser test server serves the same list under `/published/`, and the axe spec
scans each entry. To publish another page, add it there: it is then built,
published and scanned together, and `scripts/preview-pages.test.mjs` fails if
the workflow stops using the list.

**Modes and states.** Each page runs in the four Playwright projects (desktop
and 390px mobile, each in light and dark themes) and in these states: summary
view; every disclosure expanded; detailed view; focused layout with the
navigation on the right; scrolled to the end with the Game of Life running; and
reduced motion requested. A separate fixture (`/?viewer`) adds project
screenshots and diagrams, with the preview dialog open on an image and on a
diagram. Further tests check the skip link, that no focused control is covered
by the sticky header, and that the game is not offered under reduced motion.

**Failures.** A violation lists the rule, its WCAG criteria and every failing
element. axe results that need a person (`incomplete`, mostly contrast over the
tiled background) are attached to the test as `axe-incomplete` annotations
rather than treated as passes.

**Exclusions.** The `exclusions` list in the spec has one entry: the Label in Name
rule on `.project-diagram`, tracked in
[#29](https://github.com/wintermuted/jsonresume-theme-wintermuted/issues/29).
If another barrier can't be fixed here, such as one inherited from
`@wintermuted/ui-theme`, add the narrowest possible entry (one rule on one
selector) with a comment giving the reason and a link to an open issue labeled
`accessibility`; never skip a page or disable a rule globally. Excluded results
are attached to the test as `axe-excluded` annotations. `style.css` also carries
one workaround for the shared muted-text colour, described in the README's
Accessibility section.

**Not covered.** The scans don't test print/PDF output, a screen reader, the real
Mermaid renderer (a stub is used, as in the browser gate), or flashing in the
Game of Life. Run the manual checklist in the standard before a release.
