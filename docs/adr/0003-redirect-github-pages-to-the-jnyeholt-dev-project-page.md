# 0003: Redirect GitHub Pages to the jnyeholt.dev project page

- Status: Accepted
- Date: 2026-12-28
- Supersedes: None
- Superseded by: None

## Context

GitHub Pages published a live preview of the sample resume at `wintermuted.github.io/jsonresume-theme-wintermuted/`, with pull request previews under `previews/pr-<number>/` on the `gh-pages` branch. The `wintermuted.github.io` host has been flagged as phishing, and networks that use Lionic or Google Safe Browsing block every page on it. The theme's portfolio page at `https://www.jnyeholt.dev/projects/jsonresume-theme-wintermuted/` is hosted elsewhere and isn't affected.

## Decision

`www.jnyeholt.dev` is the theme's only public home. GitHub Pages serves only redirect pages:

- [`.github/workflows/deploy-pages.yml`](../../.github/workflows/deploy-pages.yml) uploads only [`.github/pages-redirect/`](../../.github/pages-redirect/) as the Pages artifact. Its `index.html` and custom `404.html` redirect every old path to the project page, with a canonical link and a `noindex` robots tag.
- The workflow still renders the sample resume on every run and uploads it as the `theme-preview` workflow artifact. Pull request previews are no longer pushed to `gh-pages`, so the preview cleanup workflow is removed.

## Consequences

- Old links keep working for readers whose network can still reach GitHub Pages, and search engines are pointed at `www.jnyeholt.dev`.
- There is no hosted live preview. The README screenshots and the project page show the theme, and `npm run preview:view` renders it locally. Hosting the preview on `www.jnyeholt.dev` would need a change in the blog repository.
- The `gh-pages` branch is no longer updated and can be deleted.
- Turning GitHub Pages off later would break the redirects, so keep Pages on while old links still matter.
