import fs from 'node:fs';
import path from 'node:path';
import { render } from '../index.js';

const rootDir = path.resolve(import.meta.dirname, '..');

// Every page the preview site publishes. `npm run preview:site` writes each one
// into the Pages artifact, `npm run preview:render` writes the local copy, and
// scripts/browser/accessibility.spec.mjs scans each one with axe. Add a new page
// here and it is built, published and scanned together.
export const previewPages = [
  {
    title: 'Sample résumé',
    source: 'examples/resume.sample.json',
    site: 'index.html',
    local: 'examples/preview.html',
  },
];

export function renderPreviewPage(page) {
  const resume = JSON.parse(fs.readFileSync(path.join(rootDir, page.source), 'utf-8'));
  return render(resume);
}

export function writePreviewPages(outputDir, key) {
  const written = [];
  for (const page of previewPages) {
    const target = path.join(outputDir, page[key]);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, renderPreviewPage(page), 'utf-8');
    written.push(target);
  }
  return written;
}
