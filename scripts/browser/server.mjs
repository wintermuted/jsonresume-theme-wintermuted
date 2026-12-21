import fs from 'node:fs';
import http from 'node:http';
import { render } from '../../index.js';
import { previewPages, renderPreviewPage } from '../preview-pages.mjs';

// Keep the public sample; add only content needed to exercise tags and media.
const resume = JSON.parse(fs.readFileSync(new URL('../../examples/resume.sample.json', import.meta.url), 'utf8'));
resume.work[0].keywords = ['TypeScript', 'CSS', 'Accessibility'];
Object.assign(resume.projects[0], {
  entity: 'Northwind Labs',
  startDate: '2023-01-01',
  keywords: ['CSS', 'Design tokens'],
  images: [{
    src: 'data:image/svg+xml,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="240" viewBox="0 0 480 240">' +
      '<rect width="480" height="240" fill="#e5e7eb"/><rect x="24" y="24" width="120" height="192" rx="8" fill="#334155"/>' +
      '<rect x="168" y="24" width="288" height="72" rx="8" fill="#64748b"/>' +
      '<rect x="168" y="120" width="288" height="96" rx="8" fill="#94a3b8"/></svg>'
    ),
    alt: 'Local layout fixture',
    caption: 'Deterministic inline media fixture',
  }],
});
resume.languages = [{ language: 'English', fluency: 'Native' }];
resume.interests = [{ name: 'Photography', keywords: ['Landscapes'] }];

const html = render(resume);
const viewerResume = structuredClone(resume);
viewerResume.projects[0].name = 'A long project title that wraps alongside its date without overlapping the close control';
viewerResume.projects[0].entity = 'Personal';
viewerResume.projects[0].images[0].caption = 'A caption with an unbroken reference: ' + 'reference'.repeat(18);
viewerResume.projects[0].diagrams = [
  { definition: 'graph TD; A-->B;', title: 'Contained diagram' },
  { definition: 'graph TD; dimensions-->B;', title: 'Dimension-only diagram' },
];
const viewerHtml = render(viewerResume);
const feedbackResume = structuredClone(viewerResume);
feedbackResume.projects[0].images = [
  { ...viewerResume.projects[0].images[0], alt: '', caption: 'Empty-alt screenshot caption' },
  { src: viewerResume.projects[0].images[0].src, caption: 'Missing-alt screenshot caption' },
];
feedbackResume.projects[0].diagrams.push(
  { definition: 'graph TD; A-->B;', title: 'Final valid diagram' }
);
const feedbackHtml = render(feedbackResume);
// The pages the preview site publishes, served as published at /published/<file>.
const publishedPages = new Map(previewPages.map(page => [page.site, renderPreviewPage(page)]));
http.createServer((request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1:4176');
  if (url.pathname.startsWith('/published/')) {
    const html = publishedPages.get(url.pathname.slice('/published/'.length) || 'index.html');
    if (html === undefined) {
      response.writeHead(404).end('Not found');
      return;
    }
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
    return;
  }
  if (url.pathname !== '/') {
    response.writeHead(404).end('Not found');
    return;
  }
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    .end(url.searchParams.has('viewer-feedback') ? feedbackHtml :
      url.searchParams.has('viewer') ? viewerHtml : html);
}).listen(4176, '127.0.0.1');
