import fs from 'node:fs';
import path from 'node:path';
import { writePreviewPages } from './preview-pages.mjs';

const rootDir = path.resolve(import.meta.dirname, '..');
const siteDir = path.resolve(rootDir, process.argv[2] || '_site');

fs.rmSync(siteDir, { recursive: true, force: true });
fs.mkdirSync(siteDir, { recursive: true });
fs.writeFileSync(path.join(siteDir, '.nojekyll'), '');

for (const written of writePreviewPages(siteDir, 'site')) {
  console.log(`Wrote ${path.relative(rootDir, written)}`);
}
