import path from 'node:path';
import { writePreviewPages } from './preview-pages.mjs';

const rootDir = path.resolve(import.meta.dirname, '..');

for (const written of writePreviewPages(rootDir, 'local')) {
  console.log(`Wrote preview HTML to ${written}`);
}
