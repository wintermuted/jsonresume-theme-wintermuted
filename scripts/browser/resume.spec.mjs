import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  const errors = [];
  const unexpectedRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === 'http://127.0.0.1:4176') return route.continue();
    if (url.hostname === 'fonts.googleapis.com') {
      return route.fulfill({ contentType: 'text/css', body: '' });
    }
    if (url.href === 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs') {
      return route.fulfill({
        contentType: 'text/javascript',
        body: 'export default { initialize() {}, async render() { throw new Error("Mermaid rendering is outside this fixture"); } };',
      });
    }
    unexpectedRequests.push(url.href);
    return route.abort('blockedbyclient');
  });
  await page.addInitScript(() => {
    // Only decorative tiles use randomness in this fixture. Keep their real DOM.
    let seed = 12345;
    Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  });
  page.__browserErrors = errors;
  page.__unexpectedRequests = unexpectedRequests;
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.tile-bg .tile').first()).toBeAttached();
  await expect(page.getByRole('heading', { name: 'Alex Winter', exact: true })).toBeVisible();
  if (process.env.BROWSER_PROBE === 'visual') {
    await page.addStyleTag({ content: 'h1 { font-size: 48px !important; }' });
  } else if (process.env.BROWSER_PROBE === 'disclosure') {
    await page.locator('#experience .expand-toggle').first().evaluate(button => {
      button.addEventListener('click', event => event.stopImmediatePropagation(), true);
    });
  } else if (process.env.BROWSER_PROBE === 'print') {
    await page.addStyleTag({ content: '@media print { .controls { display: flex !important; } }' });
  }
});

test.afterEach(async ({ page }) => {
  expect(page.__browserErrors, 'Unexpected browser script errors').toEqual([]);
  expect(page.__unexpectedRequests, 'Unexpected external resources').toEqual([]);
});

async function noOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function top(page) {
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  // Let scroll listeners and the compact header settle, without disabling them.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.mouse.move(0, 0);
}

test('summary, disclosures and detailed-view reset', async ({ page }, testInfo) => {
  const root = page.locator('html');
  const dark = testInfo.project.name.endsWith('-dark');
  await expect(root).toHaveAttribute('data-view', 'summary');
  await expect(root).toHaveAttribute('data-layout-mode', 'full');
  if (dark) await expect(root).toHaveAttribute('data-theme', 'dark');
  else await expect(root).not.toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.side-nav')).toBeVisible({ visible: testInfo.project.name.startsWith('desktop') });
  await noOverflow(page);
  await expect(page).toHaveScreenshot('summary.png', { fullPage: true });

  const button = page.locator('#experience .expand-toggle').first();
  const detail = page.locator('#experience .detail-content').first();
  await expect(detail).toBeHidden();
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(button).toHaveClass(/expanded/);
  await expect(button).toContainText('Hide details');
  await expect(detail).toBeVisible();
  await expect(detail.locator('.wm-tag').first()).toBeVisible();
  await expect(detail.locator('.wm-tag-accent').first()).toBeVisible();
  await expect(page.locator('#experience')).toHaveScreenshot('experience-expanded.png');
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(button).not.toHaveClass(/expanded/);
  await expect(detail).toBeHidden();
  await button.click();
  await page.getByRole('button', { name: 'Toggle view', exact: true }).click();
  await expect(root).toHaveAttribute('data-view', 'detailed');
  await expect(button).toBeHidden();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(button).not.toHaveClass(/expanded/);
  await expect(button).toContainText('Show details');
  await expect(detail).not.toHaveClass(/expanded/);
  for (const content of await page.locator('.detail-content').all()) await expect(content).toBeVisible();
  const image = page.getByAltText('Local layout fixture');
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate(img => img.complete && img.naturalWidth === 480)).toBe(true);
  // Complete the real return navigation before capturing; an immediate jump
  // races the scroll spies while the lazy image's project is entering view.
  await page.evaluate(() => {
    window.__summaryScrollEnd = new Promise(resolve => addEventListener('scrollend', resolve, { once: true }));
  });
  await page.locator('#summary .heading-anchor').click();
  await page.evaluate(() => window.__summaryScrollEnd);
  await expect(page.locator('.side-nav a[href="#summary"]')).toHaveClass(/active/);
  await expect(page.locator('#projects h2')).not.toHaveAttribute('data-subsection', /.+/);
  await top(page);
  await noOverflow(page);
  await expect(page).toHaveScreenshot('detailed.png', { fullPage: true });
  await page.getByRole('button', { name: 'Toggle view', exact: true }).click();
  await expect(root).toHaveAttribute('data-view', 'summary');
  await expect(detail).toBeHidden();
  await expect(button).toHaveAttribute('aria-expanded', 'false');

  await page.getByRole('button', { name: 'Toggle dark mode' }).click();
  await expect(root).toHaveAttribute('data-theme', dark ? 'light' : 'dark');
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', dark ? 'light' : 'dark');
  await expect(root).toHaveAttribute('data-view', 'summary');
});

test('desktop navigation and focused/right layout', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-light', 'Representative desktop navigation/layout case');
  const nav = page.getByRole('navigation', { name: 'Section navigation' });
  // The expandable nav link's accessible name includes its CSS chevron.
  await nav.getByRole('link', { name: /^Experience/ }).click();
  await expect(page).toHaveURL(/#experience$/);
  await expect(nav.locator('a[href="#experience"]')).toHaveClass(/active/);
  const company = nav.getByRole('link', { name: 'Northwind Labs', exact: true });
  await expect(company).toBeVisible();
  await company.click();
  await expect(page).toHaveURL(/#company-northwind-labs$/);
  await expect(company).toHaveClass(/active/);
  await expect.poll(() => page.locator('#company-northwind-labs').evaluate(el => el.getBoundingClientRect().top))
    .toBeLessThan(300);
  await top(page);
  await page.getByRole('button', { name: 'Toggle layout width' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-layout-mode', 'focused');
  expect((await page.locator('body').boundingBox()).width).toBe(980);
  await expect(page).toHaveScreenshot('focused.png', { fullPage: true });
  await page.getByRole('button', { name: 'Toggle nav position' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-nav', 'right');
  const navBox = await nav.boundingBox();
  const mainBox = await page.locator('main').boundingBox();
  expect(navBox.x).toBeGreaterThan(mainBox.x + mainBox.width);
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot('focused-right.png', { fullPage: true });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-layout-mode', 'focused');
  await expect(page.locator('html')).toHaveAttribute('data-nav', 'right');
});

test('print from dark summary reveals details and removes screen chrome', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-dark', 'Representative print case starts from dark summary');
  await page.evaluate(() => {
    window.__printCalls = 0;
    window.print = () => window.__printCalls++;
  });
  await page.getByRole('button', { name: 'Print resume' }).click();
  expect(await page.evaluate(() => window.__printCalls)).toBe(1);
  await page.emulateMedia({ media: 'print' });
  for (const selector of ['.controls', '.side-nav', '.tile-bg', '.gol-btn', '.expand-toggle']) {
    for (const element of await page.locator(selector).all()) await expect(element).toBeHidden();
  }
  for (const detail of await page.locator('.detail-content').all()) await expect(detail).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(0, 0, 0)');
  await expect(page.locator('.header')).toHaveCSS('position', 'static');
  await expect(page.locator('#experience h2')).toHaveCSS('position', 'static');
  await expect(page.locator('.role-summary--full').first()).toBeVisible();
  await expect(page.locator('.role-summary--short').first()).toBeHidden();
  await page.getByAltText('Local layout fixture').scrollIntoViewIfNeeded();
  await top(page);
  await expect(page).toHaveScreenshot('print.png', { fullPage: true });
  await page.pdf({ path: testInfo.outputPath('resume-print.pdf'), format: 'A4', printBackground: true });
  await testInfo.attach('print PDF (pagination evidence, not a PDF snapshot)', {
    path: testInfo.outputPath('resume-print.pdf'), contentType: 'application/pdf',
  });
  await page.emulateMedia({ media: 'screen' });
  await expect(page.locator('.controls')).toBeVisible();
  await expect(page.locator('#experience .detail-content').first()).toBeHidden();
});
