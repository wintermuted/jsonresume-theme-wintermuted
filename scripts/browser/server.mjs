import fs from 'node:fs';
import http from 'node:http';
import { render } from '../../index.js';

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
http.createServer((request, response) => {
  if (request.url !== '/') {
    response.writeHead(404).end('Not found');
    return;
  }
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
}).listen(4176, '127.0.0.1');
