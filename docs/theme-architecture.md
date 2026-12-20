# Theme architecture

[Back to README](../README.md)

## Package structure

- `resume.hbs`: main Handlebars template.
- `partials/`: section partials.
- `helpers/`: helper functions.
- `style.css`: theme-specific styles.
- `index.js`: renderer and runtime CSS embedding from `@wintermuted/ui-theme`.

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

## Shared theme dependency

The shared `@wintermuted/ui-theme` package is installed automatically as a
dependency. It is pinned to the official `2.3.0` GitHub release tarball, with its
integrity recorded in `package-lock.json`. Installation requires access to GitHub
release assets rather than npm registry metadata for this dependency.

To upgrade it, select a versioned asset from the upstream release and regenerate
the lockfile; do not use a local tarball path or a moving release URL. CI's
lockfile check allows only this exact asset URL outside `registry.npmjs.org`, so
update `--allowed-urls` in `.github/workflows/ci-build.yml` in the same change. The
automated dependency updater recognizes this pin for version comparisons; it
still requires npm publication verification before proposing a newer registry
version. It does not silently fall back to another source. See
[dependency update operations](publishing.md#shared-theme-dependency-updates).

## Shared presentation contracts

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

## Shared CSS embedding

Static exports embed the pinned library's public `styles/tokens.css`,
`styles/base.css`, `styles/components/button.css`, `styles/components/tag.css`,
`styles/components/list.css`, `styles/components/heading-anchor.css`,
`styles/components/separator.css`, `styles/components/side-nav.css`,
`styles/components/layout.css`, `styles/components/gallery.css`,
and `styles/components/editorial-label.css`,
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

## Shared token adoption history

The previous `@wintermuted/ui-theme` 0.21.4 pin supplied `--wm-font-sans`
for body typography and `--wm-radius-base` (8px) for lightbox media. Local
color aliases already consumed its text, background, surface, border, and link
tokens, while retaining print-specific colors and standalone fallbacks.

That package did not export spacing tokens. Resume spacing remained local,
as did the 3px navigation corners, 6px gallery corners, Game of Life styling,
and the dark navigation/gallery surface (`#1e1e1e`), which had no equivalent
shared token. Do not substitute approximate scale values or upgrade the
dependency solely to remove these local values.
