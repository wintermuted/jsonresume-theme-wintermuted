import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { previewPages, renderPreviewPage } from './preview-pages.mjs';

const root = path.resolve(import.meta.dirname, '..');

test('the page list names unique pages that render with a title and a language', () => {
  assert.ok(previewPages.length > 0);
  assert.equal(new Set(previewPages.map(page => page.site)).size, previewPages.length);
  for (const page of previewPages) {
    assert.match(page.site, /^[\w-]+(?:\/[\w-]+)*\.html$/);
    const html = renderPreviewPage(page);
    assert.match(html, /<html lang="[a-z-]+">/i);
    assert.match(html, /<title>[^<]+<\/title>/);
  }
});

test('the Pages site contains exactly the pages in the list', () => {
  const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-site-'));
  try {
    const result = spawnSync(process.execPath, ['scripts/build-pages-site.mjs', siteDir], {
      cwd: root,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    const published = fs.readdirSync(siteDir, { recursive: true })
      .map(file => file.split(path.sep).join('/'))
      .filter(file => file.endsWith('.html'))
      .sort();
    assert.deepEqual(published, previewPages.map(page => page.site).sort());
    assert.ok(fs.existsSync(path.join(siteDir, '.nojekyll')));
  } finally {
    fs.rmSync(siteDir, { recursive: true, force: true });
  }
});

test('the Pages workflow builds the site from the page list the axe scans use', () => {
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'deploy-pages.yml'), 'utf8');
  assert.match(workflow, /npm run preview:site/);
  assert.doesNotMatch(workflow, /cp\b.*examples\/preview\.html/);
});
