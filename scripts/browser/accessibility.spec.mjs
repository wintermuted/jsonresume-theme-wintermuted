import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { previewPages } from '../preview-pages.mjs';

// WCAG 2.2 Level AA: every Level A and AA criterion from WCAG 2.0, 2.1 and 2.2.
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Narrow exclusions only: one rule on one selector, with the reason and an open
// `accessibility` issue to track, as the wintermuted accessibility standard
// requires. Never skip a page or turn a rule off for the whole repository.
const exclusions = [
  {
    rule: 'label-content-name-mismatch',
    selector: '.project-diagram',
    // The button's name holds the caption, but its visible text also includes
    // the rendered diagram's own labels, and diagrams have no text alternative.
    issue: 'https://github.com/wintermuted/jsonresume-theme-wintermuted/issues/29',
  },
];

const origin = 'http://127.0.0.1:4176';

test.beforeEach(async ({ page }) => {
  const unexpectedRequests = [];
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.hostname === 'fonts.googleapis.com') {
      return route.fulfill({ contentType: 'text/css', body: '' });
    }
    if (url.href === 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs') {
      return route.fulfill({
        contentType: 'text/javascript',
        body: `export default {
          initialize() {},
          async render() {
            return { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" style="max-width:50px">' +
              '<rect width="800" height="500" fill="#64748b"/><text x="50" y="100">Diagram fixture</text></svg>' };
          }
        };`,
      });
    }
    unexpectedRequests.push(url.href);
    return route.abort('blockedbyclient');
  });
  // The decorative background tiles use randomness; keep every scan repeatable.
  await page.addInitScript(() => {
    let seed = 12345;
    Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  });
  page.__unexpectedRequests = unexpectedRequests;
});

test.afterEach(async ({ page }) => {
  expect(page.__unexpectedRequests, 'Unexpected external resources').toEqual([]);
});

function theme(testInfo) {
  return testInfo.project.name.endsWith('-dark') ? 'dark' : 'light';
}

async function open(page, testInfo, url) {
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('#side-nav .wm-side-nav')).toBeAttached();
  const expected = theme(testInfo);
  if (expected === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  else await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark');
}

// A readable failure: the rule, the criterion tags and every failing element.
function describeViolations(violations) {
  return violations.map(violation => ({
    rule: violation.id,
    impact: violation.impact,
    help: violation.help,
    criteria: violation.tags.filter(tag => /^wcag\d/.test(tag)),
    elements: violation.nodes.map(node => ({
      target: node.target.join(' '),
      summary: node.failureSummary?.replace(/\s+/g, ' '),
    })),
  }));
}

// The toggles are named for the action they take; each name contains the text
// shown on the button (WCAG 2.5.3 Label in Name).
const viewToggle = page => page.getByRole('button', { name: /^Switch to (summary|detailed) view$/ });
const layoutToggle = page => page.getByRole('button', { name: /^Switch to (focused|full width) layout$/ });
const navPositionToggle = page => page.getByRole('button', { name: /^Move navigation to the (left|right)$/ });

// Drop only the results an exclusion names: its rule, on elements matching its
// selector. (`AxeBuilder.exclude` would hide the element from every rule.)
async function withoutExclusions(page, violations) {
  const kept = [];
  const excluded = [];
  for (const violation of violations) {
    const rules = exclusions.filter(exclusion => exclusion.rule === violation.id);
    const nodes = [];
    for (const node of violation.nodes) {
      const isExcluded = await page.evaluate(
        ({ target, selectors }) => {
          const element = document.querySelector(target);
          return Boolean(element) && selectors.some(selector => element.matches(selector));
        },
        { target: node.target.join(' '), selectors: rules.map(rule => rule.selector) },
      );
      (isExcluded ? excluded : nodes).push(node);
    }
    if (nodes.length) kept.push({ ...violation, nodes });
  }
  return { kept, excluded };
}

async function scan(page, testInfo, state) {
  // Label in Name (2.5.3) is an experimental axe rule, so `withTags` skips it;
  // enable it explicitly because controls here are renamed as their state changes.
  // `options` replaces every option set before it, so it must come before `withTags`.
  const { violations: found, incomplete, passes, inapplicable } = await new AxeBuilder({ page })
    .options({ rules: { 'label-content-name-mismatch': { enabled: true } } })
    .withTags(tags)
    .analyze();
  const { kept: violations, excluded } = await withoutExclusions(page, found);
  for (const node of excluded) {
    testInfo.annotations.push({ type: 'axe-excluded', description: `${state}: ${node.target.join(' ')}` });
  }
  // A misconfigured scan that runs no rules would pass silently, so require the
  // rules this standard depends on to have run.
  const ran = new Set([...violations, ...incomplete, ...passes, ...inapplicable].map(result => result.id));
  for (const id of ['color-contrast', 'label-content-name-mismatch', 'target-size']) {
    expect(ran.has(id), `axe rule ${id} ran in ${state}`).toBe(true);
  }
  // Incomplete results need a person to check; they are reported, not passed.
  for (const result of incomplete) {
    testInfo.annotations.push({
      type: 'axe-incomplete',
      description: `${state}: ${result.id} on ${result.nodes.map(node => node.target.join(' ')).join(', ')}`,
    });
  }
  expect(describeViolations(violations), `axe violations in ${state}`).toEqual([]);
}

for (const previewPage of previewPages) {
  test.describe(`${previewPage.title} (${previewPage.site})`, () => {
    const url = `/published/${previewPage.site}`;

    test('has no axe violations in summary view', async ({ page }, testInfo) => {
      await open(page, testInfo, url);
      await scan(page, testInfo, 'summary view');
    });

    test('has no axe violations with every disclosure expanded', async ({ page }, testInfo) => {
      await open(page, testInfo, url);
      for (const toggle of await page.locator('.expand-toggle').all()) await toggle.click();
      await expect(page.locator('.expand-toggle[aria-expanded="false"]')).toHaveCount(0);
      // Clicking the last toggle leaves the page scrolled part-way, where a pinned
      // section heading can overlap a permalink; scan from the same place every time.
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await scan(page, testInfo, 'expanded disclosures');
    });

    test('has no axe violations in detailed view', async ({ page }, testInfo) => {
      await open(page, testInfo, url);
      await viewToggle(page).click();
      await expect(page.locator('html')).toHaveAttribute('data-view', 'detailed');
      await scan(page, testInfo, 'detailed view');
    });

    test('has no axe violations in focused layout with the navigation on the right', async ({ page }, testInfo) => {
      await open(page, testInfo, url);
      await layoutToggle(page).click();
      await navPositionToggle(page).click();
      await expect(page.locator('html')).toHaveAttribute('data-layout-mode', 'focused');
      await expect(page.locator('html')).toHaveAttribute('data-nav', 'right');
      await scan(page, testInfo, 'focused layout, navigation on the right');
    });

    test('has no axe violations scrolled to the end, before and during the game', async ({ page }, testInfo) => {
      // The Game of Life is offered only to visitors who have not asked for reduced motion.
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await open(page, testInfo, url);
      await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      const game = page.locator('#gol-btn');
      await expect(game).toHaveClass(/visible/);
      await scan(page, testInfo, 'scrolled to the end');
      await game.click();
      await expect(page.locator('body')).toHaveClass(/game-active/);
      await scan(page, testInfo, 'Game of Life running');
      await game.click();
      await expect(page.locator('body')).not.toHaveClass(/game-active/);
    });

    test('offers no animated game, and no extra tab stop, when reduced motion is requested', async ({ page }, testInfo) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await open(page, testInfo, url);
      await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      await expect(page.locator('#gol-btn')).toBeHidden();
      await page.locator('#gol-btn').evaluate(button => button.click());
      await expect(page.locator('body')).not.toHaveClass(/game-active/);
      await scan(page, testInfo, 'scrolled to the end with reduced motion');
    });

    test('starts with a skip link that moves focus to the content', async ({ page }, testInfo) => {
      await open(page, testInfo, url);
      await page.keyboard.press('Tab');
      const skip = page.getByRole('link', { name: 'Skip to main content' });
      await expect(skip).toBeFocused();
      await expect(skip).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Enter');
      await expect(page.locator('main')).toBeFocused();
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.querySelector('main').contains(document.activeElement))).toBe(true);
    });

    test('never hides a focused control behind the sticky header or headings', async ({ page }, testInfo) => {
      await open(page, testInfo, url);
      await viewToggle(page).click();
      await expect(page.locator('html')).toHaveAttribute('data-view', 'detailed');
      await page.keyboard.press('Tab');
      const hidden = [];
      let stops = 0;
      for (; stops < 500; stops++) {
        const stop = await page.evaluate(() => {
          const element = document.activeElement;
          if (!element || element === document.body || element === document.documentElement) return null;
          const rect = element.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
          const header = document.querySelector('.header');
          const pinned = header && ['sticky', 'fixed'].includes(getComputedStyle(header).position);
          const clearOfHeader = !pinned || header.contains(element) || rect.top >= header.getBoundingClientRect().bottom - 0.5;
          return {
            label: element.getAttribute('aria-label') || element.textContent.trim().slice(0, 40) || element.tagName,
            covered: Boolean(hit) && !element.contains(hit),
            clearOfHeader,
          };
        });
        if (!stop) break;
        if (stop.covered || !stop.clearOfHeader) hidden.push(stop);
        await page.keyboard.press('Tab');
      }
      expect(stops, 'Tab stops visited').toBeGreaterThan(20);
      expect(hidden, 'Focused controls that were covered').toEqual([]);
    });
  });
}

// The sample résumé has no project media. The template renders screenshots,
// diagrams and the preview dialog for résumés that do, so scan that state too.
test.describe('project media and the preview dialog', () => {
  test('has no axe violations with media in the page and the dialog open', async ({ page }, testInfo) => {
    await open(page, testInfo, '/?viewer');
    await viewToggle(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-view', 'detailed');
    await scan(page, testInfo, 'project media in detailed view');

    const figure = page.locator('.project-screenshot').first();
    await figure.scrollIntoViewIfNeeded();
    await figure.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Image preview' });
    await expect(dialog).toHaveAttribute('aria-hidden', 'false');
    await scan(page, testInfo, 'preview dialog showing an image');

    await dialog.getByRole('button', { name: 'Next image' }).click();
    await expect(dialog.locator('.lightbox-svg > svg')).toBeVisible();
    await scan(page, testInfo, 'preview dialog showing a diagram');
  });
});
