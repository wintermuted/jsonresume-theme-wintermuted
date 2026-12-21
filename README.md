# jsonresume-theme-wintermuted

Open-source JSON Resume theme extracted from the private CV repository.

## Preview

These screenshots use the bundled Alex Winter sample resume rendered with this theme.

### Summary and experience

![Alex Winter summary and experience preview](examples/screenshots/alex-winter-summary.png)

### Projects

![Alex Winter projects preview](examples/screenshots/alex-winter-projects.png)

## Install

```bash
npm install jsonresume-theme-wintermuted
```

The shared `@wintermuted/ui-theme` dependency installs automatically from a
pinned official GitHub release asset, so installation requires access to GitHub
release assets.

## Usage with resumed

```bash
resumed render resume.json -t jsonresume-theme-wintermuted -o resume.html
```

Project screenshots declared in `resume.json` are inlined automatically when
`src` points to a local image file. Relative paths resolve from the directory
where you run `resumed render`, keeping exported HTML self-contained for local
viewing, GitHub Pages, and other static hosts.

## Local preview

After cloning this repository:

```bash
npm install
npm run preview:view
```

This renders `examples/resume.sample.json`, ensures a local server is available,
and opens `http://localhost:4175/examples/preview.html`.

## Development

Every registry tarball in `package-lock.json` must resolve from
`https://registry.npmjs.org/`. The only other allowed source is
`https://github.com/wintermuted/` release downloads, such as the pinned
`@wintermuted/ui-theme` asset.

Installs through a private registry mirror can write the mirror's tarball URLs
into the lockfile. After any `npm install` or dependency change, run:

```bash
npm run lockfile:normalize
```

It rewrites registry tarball URLs to `registry.npmjs.org` and changes only
`resolved` lines, so integrity values stay the same. Never commit a lockfile
that resolves from anywhere else: **CI Build / lockfile-registry** runs
`npm run lockfile:check` and fails if any `resolved` URL uses another source.

`npm ci` needs no extra flags on a machine whose default registry is a mirror:
npm's default `replace-registry-host=npmjs` fetches `registry.npmjs.org` URLs
through the configured registry.

## Accessibility

This theme follows the wintermuted accessibility standard: WCAG 2.2 Level AA
(`accessibility/STANDARD.md` in wintermuted/corpo). The standard has three
automated layers; this repository uses the one that fits a Handlebars theme.

**Checked in CI**

- `npm run test:a11y` scans every page the preview site publishes with
  `@axe-core/playwright` using the `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`
  and `wcag22aa` tags, plus the experimental Label in Name rule. Any violation
  fails **CI Build / browser-compatibility**.
- The pages come from `scripts/preview-pages.mjs`. The same list builds the
  published site and drives the scan, so a new page is scanned as soon as it is
  added. `npm run preview:site` builds that site into `_site/`.
- Each page is scanned in light and dark themes at desktop and 390px mobile
  sizes, in summary view, with every disclosure expanded, in detailed view, in
  the focused layout with the navigation on the right, scrolled to the end while
  the Game of Life easter egg runs, and with reduced motion requested. A
  fixture with project screenshots and diagrams covers the preview dialog.
- The theme's own behavior is covered by tests too: skip link, accessible names
  that contain their visible text, and the reduced-motion handling.

**Not applicable here**

- Static lint (`jsx-a11y`) and Storybook component checks: the theme has no JSX
  and no Storybook, so `.oxlintrc.a11y.json` is deliberately not copied. The
  axe page scans cover the rendered templates instead.

**Not checked automatically**

- The print and PDF output.
- Screen-reader behavior: do the smoke test by hand before a release.
- Real Mermaid diagrams: CI scans a stub renderer, not the CDN script.
- Whether the Game of Life easter egg flashes more than three times a second
  (it is not offered when reduced motion is requested).
- Colour contrast over the tiled and gradient backgrounds, which axe reports as
  "needs review" rather than pass or fail. Those results are recorded as test
  annotations, and contrast is checked by hand in every theme.

**Known gaps**

- Project diagrams have no text alternative: a diagram is announced only as
  `Preview <caption>`. The axe Label in Name rule is excluded on
  `.project-diagram` until
  [#29](https://github.com/wintermuted/jsonresume-theme-wintermuted/issues/29)
  is fixed.
- `--wm-color-text-muted` from `@wintermuted/ui-theme` is below 4.5:1 on the
  light tiled background. `style.css` overrides it for the light theme until
  [wintermuted/wintermuted-ui#160](https://github.com/wintermuted/wintermuted-ui/issues/160)
  is fixed, and the "needs review" contrast results depend on
  [wintermuted/wintermuted-ui#162](https://github.com/wintermuted/wintermuted-ui/issues/162).

Report a barrier by opening an issue labeled `accessibility` (see "Reporting
barriers" in the standard). Exclusions in `scripts/browser/accessibility.spec.mjs`
must be as narrow as possible and link to such an issue.

## Documentation

- [Development and browser testing](docs/development.md): preview scripts, isolated packed-consumer CI, regression coverage, and baseline review.
- [Theme architecture](docs/theme-architecture.md): templates, shared CSS, dependency contracts, and local styling.
- [Publishing and dependency updates](docs/publishing.md): GitHub Pages, npm releases, recovery, and automated updates.

## License

[MIT](LICENSE)
