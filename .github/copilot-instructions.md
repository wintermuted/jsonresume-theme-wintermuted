## Dependencies

- After any `npm install` or dependency change, run `npm run lockfile:normalize` before committing: installs through a private registry mirror write the mirror's URLs into `package-lock.json`, and CI rejects lockfiles that resolve from any registry other than registry.npmjs.org

## Accessibility

This repo follows the wintermuted accessibility standard: WCAG 2.2 Level AA, described in `accessibility/STANDARD.md` in wintermuted/corpo.

- This theme renders Handlebars templates, with no JSX and no Storybook, so the standard's static lint layer and component checks don't apply here and the shared accessibility lint config is not copied. The page scans are the automated check: `npm run test:a11y` runs axe against every published page.
- Don't turn off an axe rule or skip a page to make CI pass. Fix the barrier in the templates or CSS, or scope the exclusion as narrowly as possible (one rule on one selector in `scripts/browser/accessibility.spec.mjs`) with a reason and a link to an issue labeled `accessibility`.
- Give every new page a Playwright axe check: add it to `previewPages` in `scripts/preview-pages.mjs`, which builds, publishes and scans the page.
- Passing the automated checks doesn't prove a page is accessible. Before a public release, still check keyboard-only use, a screen reader, 200% zoom and 320px reflow, reduced motion, and contrast in every theme.
