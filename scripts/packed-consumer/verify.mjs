import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { render } from 'jsonresume-theme-wintermuted';

const entry = fileURLToPath(import.meta.resolve('jsonresume-theme-wintermuted'));
const packageRoot = path.join(import.meta.dirname, 'node_modules', 'jsonresume-theme-wintermuted');
assert.equal(fs.realpathSync(entry), path.join(packageRoot, 'index.js'));
const requireTheme = createRequire(entry);
for (const name of ['handlebars', '@wintermuted/ui-theme/styles/tokens.css']) {
  assert.ok(fs.realpathSync(requireTheme.resolve(name)).startsWith(
    path.join(import.meta.dirname, 'node_modules') + path.sep), `Non-consumer dependency: ${name}`);
}

const image = '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><path d="M0 0h2v2H0z"/></svg>';
fs.writeFileSync('consumer-image.svg', image);
const diagram = 'graph TD;\n  A["Packed <theme>"]-->B;\n  B-->C;';
const media = {
  images: [{ src: 'consumer-image.svg', alt: 'Consumer image', caption: 'Image caption' }],
  diagrams: [{ definition: diagram, title: 'Diagram caption' }],
};
const fixture = {
  basics: { name: 'Packed Consumer', label: 'Engineer' },
  work: [{
    name: 'Fixture Labs', position: 'Engineer', startDate: '2023-01-01', endDate: '2023-12-01',
    highlights: ['Built the platform'],
  }],
  projects: [
    {
      name: 'Platform', projectCategory: 'work', entity: 'Fixture Labs',
      startDate: '2023-01-01', endDate: '2023-12-01', ...media,
      description: 'Built <carefully>', highlights: ['Kept <markup> escaped'], keywords: ['CSS'],
    },
    { name: 'Minimal', projectCategory: 'work' },
    { name: 'Community', projectCategory: 'open-source', entity: 'Personal', ...media },
  ],
};

const html = render(fixture);
assert.equal(render(fixture), html, 'Fixture output must be deterministic');
assert.match(html, /Packed Consumer/);
const section = html.slice(html.indexOf('<section class="section" id="projects">'),
  html.indexOf('<!-- Lightbox overlay'));
const entries = section.split('<div class="project-entry"').slice(1);
assert.equal(entries.length, 3);
const [platform, minimal, community] = entries;
assert.match(platform, /^ id="project-platform"/);
assert.match(minimal, /^ id="project-minimal"/);
assert.match(community, /^ id="project-community"/);
assert.ok(section.indexOf('Work-Related Projects') < section.indexOf('Open Source Projects'));
assert.match(platform, /Relevant Positions/);
assert.match(platform, /href="#role-fixture-labs-engineer-0"/);
assert.doesNotMatch(minimal + community, /Relevant Positions|role-projects-list/);
assert.doesNotMatch(minimal, /project-gallery|class="date"/);
assert.match(platform, /<p>Built &lt;carefully&gt;<\/p>/);
assert.match(platform, /<li>Kept &lt;markup&gt; escaped<\/li>/);
assert.match(platform, /<li class="wm-tag">CSS<\/li>/);
for (const markup of [platform, community]) {
  assert.match(markup, /class="wm-entry-header role-header"/);
  assert.match(markup, /class="wm-gallery project-gallery"/);
  assert.ok(markup.includes(`src="data:image/svg+xml;base64,${Buffer.from(image).toString('base64')}"`));
  assert.match(markup, /alt="Consumer image" loading="lazy"/);
  assert.match(markup, /<figcaption>Image caption<\/figcaption>/);
  assert.match(markup, /<pre class="wm-mermaid mermaid">graph TD;\n\s+A\[&quot;Packed &lt;theme&gt;&quot;\]--&gt;B;\n\s+B--&gt;C;<\/pre>/);
  assert.match(markup, /<figcaption>Diagram caption<\/figcaption>/);
}
const handlebars = requireTheme('handlebars');
const projectMarkup = handlebars.compile('{{> projects}}')({ resume: fixture });
const definitions = [...projectMarkup.matchAll(/<pre class="wm-mermaid mermaid">([\s\S]*?)<\/pre>/g)];
assert.equal(definitions.length, 2);
for (const [, definition] of definitions) assert.equal(definition, handlebars.escapeExpression(diagram));
assert.equal((html.match(/id="lightbox-overlay"/g) || []).length, 1);
assert.doesNotMatch(html, /\{\{[\s\S]*?\}\}/, 'No unresolved Handlebars references');
const css = /<style>([\s\S]*?)<\/style>/.exec(html)?.[1];
assert.ok(css, 'Export must embed CSS');
// CSS comments and quoted content may mention @import without being directives.
const directives = css.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '');
assert.doesNotMatch(directives, /@import\b/i, 'No actual CSS imports');
for (const selector of [
  '.wm-btn-pill', '.wm-tag', '.wm-list', '.wm-gallery', '.wm-gallery-item',
  '.wm-side-nav', '.wm-editorial-label',
]) {
  assert.ok(css.includes(`${selector} {`), `Missing shared CSS: ${selector}`);
}
assert.match(css, /--wm-font-sans:/);
assert.match(css, /\[data-theme="dark"\]/);
assert.match(css, /@media print/);
assert.doesNotMatch(css, /\.wm-card\b|\.wm-modal-overlay\b|\.wm-toast\b/,
  'Unselected shared components must stay excluded');
assert.ok(css.endsWith(fs.readFileSync(path.join(packageRoot, 'style.css'), 'utf8')));
for (const required of ['resume.hbs', 'partials/project-entry.hbs', 'partials/project-gallery.hbs', 'helpers/css.js']) {
  assert.ok(fs.statSync(path.join(packageRoot, required)).isFile(), `Missing installed asset: ${required}`);
}
console.log('Packed consumer: both categories, optional role links, inline images, exact multiline diagrams and selective CSS passed');
