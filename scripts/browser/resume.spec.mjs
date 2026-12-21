import { test, expect } from '@playwright/test';

// The toggles are named for the action they take, and each name contains the
// text shown on the button (WCAG 2.5.3 Label in Name).
const viewToggle = page => page.getByRole('button', { name: /^Switch to (summary|detailed) view$/ });
const layoutToggle = page => page.getByRole('button', { name: /^Switch to (focused|full width) layout$/ });
const navPositionToggle = page => page.getByRole('button', { name: /^Move navigation to the (left|right)$/ });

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
        body: `export default {
          initialize(options) { window.__fixtureMermaidTheme = options.theme; },
          async render(_id, source) {
            window.__fixtureRenderCount = (window.__fixtureRenderCount || 0) + 1;
            const dimensions = source.includes('dimensions') ? 'width="800" height="500"' : 'viewBox="0 0 800 500"';
            return { svg: '<svg xmlns="http://www.w3.org/2000/svg" ' + dimensions +
              ' style="max-width:50px;width:50px;height:20px"><rect width="800" height="500" fill="#64748b"/>' +
              '<text x="50" y="100">Diagram fixture</text></svg>' };
          }
        };`,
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
  if (testInfo.project.name.startsWith('desktop')) {
    await expect(page.locator('.side-nav')).toBeVisible();
  } else {
    await expect(page.locator('.side-nav')).toBeHidden();
  }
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
  await viewToggle(page).click();
  await expect(root).toHaveAttribute('data-view', 'detailed');
  await expect(button).toBeHidden();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(button).not.toHaveClass(/expanded/);
  await expect(button).toContainText('Show details');
  await expect(detail).not.toHaveClass(/expanded/);
  for (const content of await page.locator('.detail-content').all()) await expect(content).toBeVisible();
  const image = page.getByAltText('Local layout fixture');
  await top(page);
  // This small fixture's image is within Chromium's lazy-load distance. Wait
  // for real loading, without a transient project scroll racing its observers.
  await expect.poll(() => image.evaluate(img => img.complete && img.naturalWidth === 480)).toBe(true);
  await noOverflow(page);
  await expect(page).toHaveScreenshot('detailed.png', { fullPage: true });
  await viewToggle(page).click();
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
  await layoutToggle(page).click();
  await expect(page.locator('html')).toHaveAttribute('data-layout-mode', 'focused');
  expect((await page.locator('body').boundingBox()).width).toBe(980);
  await expect(page).toHaveScreenshot('focused.png', { fullPage: true });
  await navPositionToggle(page).click();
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

test('shared lists, separators and media retain resume styling and lightbox behavior', async ({ page }, testInfo) => {
  const dark = testInfo.project.name.endsWith('-dark');
  await viewToggle(page).click();
  const list = page.locator('#experience .highlights').first();
  await expect(list).toHaveClass(/wm-list/);
  await expect(list).toHaveCSS('color', dark ? 'rgb(184, 184, 184)' : 'rgb(53, 53, 53)');
  await expect(list).toHaveCSS('margin-top', '6.4px');
  const separator = page.locator('.separator').first();
  await expect(separator).toHaveClass(/wm-separator/);
  await expect(separator).toHaveCSS('border-top-color', dark ? 'rgb(46, 46, 46)' : 'rgb(229, 229, 229)');
  const image = page.locator('.project-screenshot').getByAltText('Local layout fixture');
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate(img => img.complete && img.naturalWidth === 480)).toBe(true);
  await expect(image).toHaveCSS('aspect-ratio', 'auto');
  await expect(image).toHaveCSS('object-fit', 'fill');
  const figure = page.locator('.project-screenshot').first();
  await expect(figure).toHaveClass(/wm-gallery-item-figure/);
  await expect(figure).toHaveCSS('border-radius', '6px');
  await expect(figure).toHaveCSS('background-color', dark ? 'rgb(30, 30, 30)' : 'rgb(247, 247, 247)');
  await expect(figure.locator('figcaption')).toBeVisible();
  await expect(figure.locator('figcaption')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  const box = await image.boundingBox();
  expect(box.width / box.height).toBeCloseTo(2, 2);
  await image.click();
  const dialog = page.getByRole('dialog', { name: 'Image preview' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveClass(/wm-gallery-lightbox-overlay/);
  await expect(dialog).toHaveCSS('background-color', 'rgba(0, 0, 0, 0.85)');
  await expect(dialog.locator('.lightbox-img')).toHaveAttribute('alt', 'Local layout fixture');
  await expect(dialog.locator('.wm-gallery-lightbox-caption')).toHaveText('Deterministic inline media fixture');
  await expect(dialog.getByRole('button', { name: 'Previous image' })).toBeHidden();
  await expect(dialog.getByRole('button', { name: 'Next image' })).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await image.click();
  await dialog.getByRole('button', { name: 'Close preview' }).click();
  await expect(dialog).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(list).toHaveCSS('color', 'rgb(53, 53, 53)');
  await expect(separator).toHaveCSS('border-top-color', 'rgb(204, 204, 204)');
  await expect(figure.locator('figcaption')).toHaveCSS('border-top-color', 'rgb(204, 204, 204)');
  expect(await list.locator('li').first().evaluate(li => getComputedStyle(li, '::before').backgroundColor))
    .toBe('rgb(0, 0, 0)');
  await expect(dialog).toBeHidden();
});

test('nested navigation consumes expansion, current location and end alignment contracts', async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('desktop'), 'Sidebar is intentionally hidden on mobile');
  const nav = page.locator('#side-nav');
  const list = nav.locator(':scope > ul');
  const experience = nav.locator('a[href="#experience"]');
  const company = nav.locator('a[href="#company-northwind-labs"]');
  await expect(list).toHaveClass(/wm-side-nav-nested/);
  const controls = await nav.locator('a[aria-controls]').evaluateAll(links => links.map(link => ({
    id: link.getAttribute('aria-controls'),
    adjacent: link.nextElementSibling.id === link.getAttribute('aria-controls'),
  })));
  expect(new Set(controls.map(control => control.id)).size).toBe(controls.length);
  expect(controls.every(control => control.adjacent)).toBe(true);
  await expect(experience).toHaveAttribute('aria-expanded', 'false');
  await expect(company).toBeHidden();
  await experience.focus();
  await page.keyboard.press('Tab');
  await expect(nav.locator('a[href="#projects"]')).toBeFocused();
  await experience.focus();
  await page.keyboard.press('Enter');
  await expect(experience).toHaveAttribute('aria-expanded', 'true');
  await expect(company).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(company).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(company).toHaveAttribute('aria-current', 'location');
  await expect(nav.locator('[aria-current]')).toHaveCount(1);
  const sublist = nav.locator('#' + await experience.getAttribute('aria-controls'));
  await sublist.evaluate(element => { element.hidden = true; });
  await expect(company).toBeHidden();
  await sublist.evaluate(element => { element.hidden = false; });
  await company.focus();
  await page.locator('#skills').evaluate(element => element.scrollIntoView({ behavior: 'instant', block: 'start' }));
  await expect(experience).toHaveAttribute('aria-expanded', 'false');
  await expect(experience).toBeFocused();
  await expect(company).toBeHidden();
  await expect(nav.locator('[aria-current]')).toHaveCount(1);
  await top(page);
  await navPositionToggle(page).click();
  await expect(list).toHaveClass(/wm-side-nav-end/);
  await expect(company).toHaveCSS('text-align', 'end');
  await expect(company).toHaveCSS('border-left-width', '0px');
  await page.reload();
  await expect(page.locator('#side-nav > ul')).toHaveClass(/wm-side-nav-end/);
});

test('shared viewer contains image and SVG media and retains modal keyboard behavior', async ({ page }, testInfo) => {
  await page.goto('/?viewer');
  await viewToggle(page).click();
  await noOverflow(page);
  const figure = page.locator('.project-screenshot').first();
  await figure.scrollIntoViewIfNeeded();
  await figure.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Image preview' });
  const close = dialog.getByRole('button', { name: 'Close preview' });
  const previous = dialog.getByRole('button', { name: 'Previous image' });
  const next = dialog.getByRole('button', { name: 'Next image' });
  const content = dialog.locator('.wm-gallery-lightbox-content');
  const svg = dialog.locator('.lightbox-svg > svg');
  await expect(dialog).toHaveClass(/wm-gallery-lightbox-viewer.*wm-active/);
  await expect(dialog).toHaveAttribute('aria-hidden', 'false');
  await expect(close).toBeFocused();
  await expect(page.locator('.header')).toHaveJSProperty('inert', true);
  await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
  await expect(previous).toBeDisabled();
  await expect(dialog.locator('.lightbox-img')).toBeVisible();
  await expect(dialog.locator('.lightbox-svg')).toBeHidden();
  await expect(dialog.locator('.wm-gallery-lightbox-counter')).toHaveText('1 / 3');
  await page.keyboard.press('Shift+Tab');
  await expect(next).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await dialog.screenshot({ path: testInfo.outputPath('viewer-image.png') });
  await next.click();
  await expect(dialog.locator('.lightbox-img')).toBeHidden();
  await expect(svg).toBeVisible();
  await expect(svg).not.toHaveAttribute('style');
  await expect(svg).toHaveAttribute('viewBox', '0 0 800 500');
  await expect(svg).toHaveAttribute('preserveAspectRatio', 'xMidYMid meet');
  const stage = await content.boundingBox();
  const surface = await dialog.locator('.lightbox-svg').boundingBox();
  expect(surface.width).toBeCloseTo(stage.width, 0);
  expect(surface.height).toBeCloseTo(stage.height, 0);
  await expect(dialog.locator('.wm-gallery-lightbox-caption')).toHaveText('Contained diagram');
  await dialog.screenshot({ path: testInfo.outputPath('viewer-svg.png') });
  await next.click();
  await expect(svg).toHaveAttribute('viewBox', '0 0 800 500');
  await expect(svg).not.toHaveAttribute('width');
  await expect(svg).not.toHaveAttribute('height');
  await expect(next).toBeDisabled();
  await expect(close).toBeFocused();
  await expect(dialog.locator('.wm-gallery-lightbox-counter')).toHaveText('3 / 3');
  await page.keyboard.press('ArrowRight');
  await expect(dialog.locator('.wm-gallery-lightbox-counter')).toHaveText('3 / 3');
  await page.keyboard.press('ArrowLeft');
  await expect(dialog.locator('.wm-gallery-lightbox-counter')).toHaveText('2 / 3');
  const boxes = await dialog.evaluate(element => {
    const box = selector => {
      const { x, y, width, height } = element.querySelector(selector).getBoundingClientRect();
      return { x, y, width, height };
    };
    return {
      header: box('.wm-gallery-lightbox-header'), close: box('.lightbox-close'),
      media: box('.wm-gallery-lightbox-content'), status: box('.wm-gallery-lightbox-status'),
      previous: box('#lightbox-prev'), next: box('#lightbox-next'),
      overflow: element.scrollWidth > element.clientWidth,
    };
  });
  function overlaps(a, b) {
    return a.x < b.x + b.width && b.x < a.x + a.width &&
      a.y < b.y + b.height && b.y < a.y + a.height;
  }
  for (const [a, b] of [['header', 'close'], ['media', 'previous'], ['media', 'next'],
    ['status', 'previous'], ['status', 'next'], ['media', 'status']]) {
    expect(overlaps(boxes[a], boxes[b]), `${a} must not overlap ${b}`).toBe(false);
  }
  expect(boxes.overflow).toBe(false);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('#lightbox-overlay')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('.header')).toHaveJSProperty('inert', false);
  await expect(figure).toBeFocused();
  await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
  const before = await page.evaluate(() => window.__fixtureMermaidTheme);
  const renders = await page.evaluate(() => window.__fixtureRenderCount);
  await page.getByRole('button', { name: 'Toggle dark mode' }).click();
  await expect.poll(() => page.evaluate(() => window.__fixtureMermaidTheme)).not.toBe(before);
  await expect.poll(() => page.evaluate(() => window.__fixtureRenderCount)).toBeGreaterThan(renders);
  await figure.focus();
  await page.keyboard.press('Space');
  await expect(dialog).toBeVisible();
  await close.click();
  await expect(figure).toBeFocused();
  const invalidDiagram = page.locator('.project-diagram').last();
  await invalidDiagram.locator('svg').evaluate(element => {
    element.removeAttribute('viewBox');
    element.removeAttribute('width');
    element.removeAttribute('height');
  });
  const diagnostic = page.waitForEvent('console', {
    predicate: message => message.type() === 'error' &&
      message.text().includes('Cannot preview diagram without a viewBox or positive dimensions'),
  });
  await invalidDiagram.click();
  await diagnostic;
  await expect(dialog).toBeHidden();
  await noOverflow(page);
});

test('viewer skips failed diagrams in either direction and labels screenshots from captions', async ({ page }) => {
  await page.goto('/?viewer-feedback');
  await viewToggle(page).click();
  const first = page.getByRole('button', { name: 'Preview Empty-alt screenshot caption', exact: true });
  const second = page.getByRole('button', { name: 'Preview Missing-alt screenshot caption', exact: true });
  await expect(first).toHaveCount(1);
  await expect(second).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Preview Local layout fixture', exact: true })).toHaveCount(0);
  const diagrams = page.locator('.project-diagram');
  await expect(diagrams.locator('svg')).toHaveCount(3);
  await diagrams.nth(0).locator('svg').evaluate(element => element.remove());
  await diagrams.nth(1).locator('svg').evaluate(element => {
    element.removeAttribute('viewBox');
    element.removeAttribute('width');
    element.removeAttribute('height');
  });
  const dialog = page.getByRole('dialog', { name: 'Image preview' });
  const counter = dialog.locator('.wm-gallery-lightbox-counter');
  const close = dialog.getByRole('button', { name: 'Close preview' });
  const previous = dialog.getByRole('button', { name: 'Previous image' });
  const next = dialog.getByRole('button', { name: 'Next image' });
  for (const diagram of [diagrams.nth(0), diagrams.nth(1)]) {
    await diagram.click();
    await expect(dialog).toBeHidden();
  }
  await second.click();
  await expect(counter).toHaveText('2 / 5');
  await next.click();
  await expect(counter).toHaveText('5 / 5');
  await expect(dialog.locator('.wm-gallery-lightbox-caption')).toHaveText('Final valid diagram');
  await expect(close).toBeFocused();
  await previous.click();
  await expect(counter).toHaveText('2 / 5');
  await expect(dialog.locator('.lightbox-img')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(counter).toHaveText('5 / 5');
  await page.keyboard.press('ArrowLeft');
  await expect(counter).toHaveText('2 / 5');
  await page.keyboard.press('ArrowLeft');
  await expect(counter).toHaveText('1 / 5');
  await page.keyboard.press('ArrowLeft');
  await expect(counter).toHaveText('1 / 5');
  await close.click();
  await expect(second).toBeFocused();
  await first.click();
  await expect(dialog.locator('.wm-gallery-lightbox-caption')).toHaveText('Empty-alt screenshot caption');
});

test('shared heading permalinks retain real targets, keyboard focus, sticky placement and URL history', async ({ page }) => {
  // Expanded content leaves room for a pinned heading below the tall mobile header.
  await viewToggle(page).click();
  const anchors = page.locator('.wm-heading > a.wm-heading-anchor');
  expect(await anchors.count()).toBeGreaterThan(10);
  const contract = await anchors.evaluateAll(links => links.map(link => {
    const heading = link.parentElement.cloneNode(true);
    heading.querySelector('.wm-heading-anchor').remove();
    return {
      href: link.getAttribute('href'),
      name: link.getAttribute('aria-label'),
      text: heading.textContent.trim(),
      matches: document.querySelectorAll(link.getAttribute('href')).length,
      tag: link.parentElement.tagName,
    };
  }));
  for (const link of contract) {
    expect(link.matches).toBe(1);
    expect(link.name).toBe('Link to ' + link.text);
    expect(['H2', 'H3', 'H4']).toContain(link.tag);
  }
  const heading = page.locator('#experience > h2');
  const link = heading.locator(':scope > a');
  await expect(heading).toHaveClass('wm-heading');
  await expect(heading).toHaveCSS('position', 'sticky');
  await expect(link).toHaveAttribute('href', '#experience');
  await expect(link).toHaveCSS('opacity', '1');
  await expect(link).toHaveCSS('transition-duration', '0s');
  await link.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS('outline-style', 'solid');
  await expect(link).toHaveCSS('outline-width', '2px');
  await expect(link).toHaveCSS('text-decoration-line', 'underline');
  const historyLength = await page.evaluate(() => history.length);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#experience$/);
  expect(await page.evaluate(() => history.length)).toBe(historyLength);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  // Move past the section's scroll-margin to exercise the sticky threshold.
  await heading.evaluate(element => scrollTo({
    top: element.closest('.section').offsetTop + 100, behavior: 'instant',
  }));
  await expect.poll(() => heading.evaluate(element =>
    Math.abs(element.getBoundingClientRect().top - parseFloat(getComputedStyle(element).top))))
    .toBeLessThan(1);
  await page.locator('#company-northwind-labs h3 > a.wm-heading-anchor').click();
  await expect(page).toHaveURL(/#company-northwind-labs$/);
  const roleLink = page.locator('.work-role h4 > a.wm-heading-anchor').first();
  const roleHref = await roleLink.getAttribute('href');
  await roleLink.focus();
  await page.keyboard.press('Enter');
  expect(new URL(page.url()).hash).toBe(roleHref);
  await page.reload();
  expect(new URL(page.url()).hash).toBe(roleHref);
  await expect(page.locator('.work-role h4 > a.wm-heading-anchor').first()).toHaveAttribute('href', roleHref);
  await noOverflow(page);
});

test('shared editorial labels wrap at narrow widths and keep mixed-case metadata and light print', async ({ page }, testInfo) => {
  const dark = testInfo.project.name.endsWith('-dark');
  await viewToggle(page).click();
  const labels = page.locator('.wm-editorial-label');
  expect(await labels.count()).toBe(4);
  for (const label of await labels.all()) {
    await expect(label).toHaveCSS('font-size', '14px');
    await expect(label).toHaveCSS('font-weight', '500');
    await expect(label).toHaveCSS('line-height', '22.4px');
    await expect(label).toHaveCSS('letter-spacing', '0.84px');
    await expect(label).toHaveCSS('color', dark ? 'rgb(184, 184, 184)' : 'rgb(53, 53, 53)');
    await expect(label).toHaveCSS('white-space', 'normal');
    await expect(label).toHaveCSS('overflow-wrap', 'anywhere');
  }
  for (const selector of ['.date', '.header-name .label', '.work-role h4']) {
    await expect(page.locator(selector).first()).toHaveCSS('text-transform', 'none');
  }
  await page.setViewportSize({ width: 320, height: 844 });
  const longHeading = page.locator('.project-entry h4').first();
  await longHeading.evaluate(heading => {
    const link = heading.querySelector('.wm-heading-anchor');
    heading.replaceChildren(link, document.createTextNode('LongUnbrokenProjectReference'.repeat(8)));
  });
  const longLabel = labels.first();
  await longLabel.evaluate(label => { label.textContent = 'LongUnbrokenEditorialLabel'.repeat(8); });
  for (const direction of ['ltr', 'rtl']) {
    await page.locator('html').evaluate((element, value) => { element.dir = value; }, direction);
    await noOverflow(page);
    const bounds = await longHeading.evaluate(heading => {
      const box = heading.getBoundingClientRect();
      const marker = heading.querySelector('.wm-heading-anchor').getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(heading.lastChild);
      return {
        left: box.left, right: box.right, height: box.height,
        markerLeft: marker.left, markerRight: marker.right,
        firstLine: [...range.getClientRects()][0].toJSON(),
      };
    });
    expect(bounds.height).toBeGreaterThan(40);
    expect(bounds.markerLeft).toBeGreaterThanOrEqual(bounds.left);
    expect(bounds.markerRight).toBeLessThanOrEqual(bounds.right);
    if (direction === 'ltr') expect(bounds.firstLine.left).toBeGreaterThanOrEqual(bounds.markerRight);
    else expect(bounds.firstLine.right).toBeLessThanOrEqual(bounds.markerLeft);
    expect(await longLabel.evaluate(label => label.getBoundingClientRect().height)).toBeGreaterThan(44);
  }
  await page.emulateMedia({ forcedColors: 'active' });
  const marker = longHeading.locator('.wm-heading-anchor');
  await marker.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(marker).toBeFocused();
  await expect(marker).toHaveCSS('outline-style', 'solid');
  await page.emulateMedia({ forcedColors: 'none', media: 'print' });
  for (const anchor of await page.locator('.wm-heading-anchor').all()) await expect(anchor).toBeHidden();
  for (const label of await labels.all()) {
    await expect(label).toBeVisible();
    await expect(label).toHaveCSS('color', 'rgb(53, 53, 53)');
  }
  await expect(longHeading).toHaveCSS('padding-inline-start', '0px');
  await expect(page.locator('#experience > h2')).toHaveCSS('position', 'static');
});

test('entry header layout reuses shared flex rules without adopting metadata typography', async ({ page }, testInfo) => {
  const headers = page.locator('.role-header');
  for (const header of await headers.all()) {
    await expect(header).toHaveClass(/wm-entry-header/);
    await expect(header).toHaveCSS('display', 'flex');
    await expect(header).toHaveCSS('flex-wrap', 'wrap');
    await expect(header).toHaveCSS('justify-content', 'space-between');
    await expect(header).toHaveCSS('flex-direction',
      testInfo.project.name.startsWith('mobile') ? 'column' : 'row');
  }
  await expect(page.locator('.wm-entry-date, .wm-entry-meta')).toHaveCount(0);
  await expect(page.locator('.date').first()).toHaveCSS('white-space', 'nowrap');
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
