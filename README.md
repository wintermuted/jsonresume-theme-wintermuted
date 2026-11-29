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

Toolbar controls, detail disclosures, keyword/project tags, and section navigation
use the shared `wm-btn-pill`, `wm-btn-expand`, `wm-tag`, `wm-tag-accent`, and
`wm-side-nav` classes. The local stylesheet owns resume layout, nested navigation,
view visibility, and print overrides; component appearance comes from the library.
Disclosure buttons keep `aria-expanded` synchronized with their visible details.

### Shared CSS embedding

Static exports embed the pinned library's public `styles/tokens.css`,
`styles/base.css`, `styles/components/button.css`, `styles/components/tag.css`,
and `styles/components/side-nav.css`, in that order, followed by `style.css`.
The base sheet retains element resets, selection, table, and inline-code styles;
tokens retain both light and dark palettes. Unused component sheets are not embedded.
Resume layout, print overrides, galleries, and interactions remain application-owned.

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

The pinned `@wintermuted/ui-theme` 0.21.3 package supplies `--wm-font-sans`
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

For automated publishing, this repo is configured for npm trusted publishing from GitHub Actions.

Release flow:

1. Merge or push changes to `main`.
2. The `Publish And Release` workflow computes the next patch version from the latest `v*` tag.
3. The workflow updates `package.json` and `package-lock.json`, commits the version bump back to `main`, and publishes the package to npm.
4. The workflow creates and pushes the matching `v<version>` tag.
5. The workflow creates the corresponding GitHub release.

Because trusted publishing is enabled, no long-lived `NPM_TOKEN` secret is required for the GitHub Actions publish step.
