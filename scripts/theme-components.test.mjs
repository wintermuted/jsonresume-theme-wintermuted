import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import handlebars from 'handlebars';
import { render } from '../index.js';

const resume = JSON.parse(fs.readFileSync(
  new URL('../examples/resume.sample.json', import.meta.url), 'utf8'
));
resume.work[0].keywords = ['CSS'];
resume.projects = [
  {
    name: 'Work project', entity: resume.work[0].name,
    startDate: resume.work[0].startDate, keywords: ['Design'], highlights: ['Built a theme'],
  },
  {
    name: 'Open source project', entity: 'Personal',
    keywords: ['JavaScript'], highlights: ['Published a library'],
  },
];
resume.education = [{ institution: 'Sample University', courses: ['Design'] }];
resume.languages = [{ language: 'English', fluency: 'Native' }];
resume.interests = [{ name: 'Art', keywords: ['Photography'] }];
resume.volunteer = [{ organization: 'Community', highlights: ['Mentored students'] }];

test('rendered controls and tags consume embedded shared component CSS', () => {
  const html = render(resume);
  for (const control of ['print-btn', 'view-toggle', 'nav-pos-toggle', 'layout-mode-toggle', 'theme-toggle']) {
    assert.match(html, new RegExp(`<button class="wm-btn-pill ${control}"`));
  }
  const keywordLists = [...html.matchAll(/<ul class="keywords">([\s\S]*?)<\/ul>/g)];
  assert.ok(keywordLists.length >= 6);
  for (const [, list] of keywordLists) {
    const items = [...list.matchAll(/<li\b([^>]*)>/g)];
    assert.ok(items.length > 0);
    for (const [, attributes] of items) {
      assert.match(attributes, /class="wm-tag"/);
    }
  }
  const projectLists = [...html.matchAll(/<ul class="role-projects-list">([\s\S]*?)<\/ul>/g)];
  assert.ok(projectLists.length > 0);
  for (const [, list] of projectLists) {
    for (const [, attributes] of list.matchAll(/<li\b([^>]*)>/g)) {
      assert.match(attributes, /class="wm-tag-accent"/);
    }
  }
  assert.match(html, /English <em>\(Native\)<\/em>/);
  const highlightLists = [...html.matchAll(/<ul class="wm-list highlights">([\s\S]*?)<\/ul>/g)];
  assert.ok(highlightLists.length >= 5, 'Work, both project categories and volunteer must use shared lists');
  for (const [, list] of highlightLists) {
    assert.doesNotMatch(list, /class="wm-tag"/);
  }
  assert.match(html, /<hr class="wm-separator separator"/);
  assert.match(html, /class="wm-btn wm-btn-expand expand-toggle" aria-expanded="false"/);
  for (const selector of [
    '.wm-btn-pill', '.wm-btn-expand', '.wm-tag', '.wm-tag-accent', '.wm-side-nav',
    '.wm-list', '.wm-separator', '.wm-gallery', '.wm-gallery-item',
    '.wm-gallery-lightbox-overlay', '.wm-gallery-lightbox-close', '.wm-gallery-lightbox-img',
  ]) {
    assert.ok(html.includes(`${selector} {`), `Missing embedded CSS for ${selector}`);
  }
});

test('both project categories render mixed, image-only, diagram-only and absent media', () => {
  const projects = ['work', 'personal'].flatMap(category =>
    ['mixed', 'images', 'diagrams', 'none'].map(media => ({
      name: `${category} ${media}`,
      entity: category === 'work' ? resume.work[0].name : 'Personal',
      startDate: resume.work[0].startDate,
      images: ['mixed', 'images'].includes(media)
        ? [{ src: 'data:image/svg+xml,test', alt: 'Sample image', caption: 'Image caption' }] : [],
      diagrams: ['mixed', 'diagrams'].includes(media)
        ? [{ definition: 'graph TD;\n  A-->B;', title: 'Diagram caption' }] : [],
    }))
  );
  const html = render({ ...resume, projects });
  const projectMarkup = handlebars.compile('{{> projects}}')({ resume: { ...resume, projects } });
  const definitions = [...projectMarkup.matchAll(/<pre class="wm-mermaid mermaid">([\s\S]*?)<\/pre>/g)];
  assert.equal(definitions.length, 4);
  for (const [, definition] of definitions) assert.equal(definition, 'graph TD;\n  A--&gt;B;');
  const galleries = [...html.matchAll(/<div class="wm-gallery project-gallery">([\s\S]*?)<\/div>/g)];
  assert.equal(galleries.length, 6);
  for (const [, gallery] of galleries) {
    if (!gallery.includes('project-diagram')) continue;
    assert.match(gallery, /class="wm-gallery-item wm-gallery-item-figure wm-gallery-item-diagram project-diagram"/);
    assert.match(gallery, /<pre class="wm-mermaid mermaid">graph TD;\n\s+A--&gt;B;<\/pre>/);
    assert.match(gallery, /<figcaption>Diagram caption<\/figcaption>/);
  }
  assert.equal(galleries.filter(([, gallery]) => gallery.includes('project-diagram')).length, 4);
  assert.equal(galleries.filter(([, gallery]) => gallery.includes(
    'class="wm-gallery-item wm-gallery-item-figure project-screenshot"'
  )).length, 4);
  for (const [, gallery] of galleries.filter(([, gallery]) => gallery.includes('project-screenshot'))) {
    assert.match(gallery, /src="data:image\/svg\+xml,test" alt="Sample image" loading="lazy"/);
    assert.match(gallery, /<figcaption>Image caption<\/figcaption>/);
    if (gallery.includes('project-diagram')) {
      assert.ok(gallery.indexOf('project-screenshot') < gallery.indexOf('project-diagram'));
    }
  }
  assert.match(html, /class="wm-gallery-lightbox-overlay wm-gallery-lightbox-viewer lightbox-overlay"[^>]+role="dialog"/);
  assert.match(html, /class="wm-gallery-lightbox-close lightbox-close"/);
  assert.match(html, /class="wm-gallery-lightbox-img lightbox-img"/);
});

test('editorial labels opt in without changing semantic headings or ordinary metadata', () => {
  const html = render(resume);
  for (const label of ['Key Projects', 'Skills', 'Relevant Positions']) {
    assert.ok(html.includes(`<span class="wm-editorial-label role-projects-label">${label}</span>`));
  }
  for (const category of ['Work-Related Projects', 'Open Source Projects']) {
    assert.ok(html.includes(`<h3 class="wm-editorial-label projects-subheading">${category}</h3>`));
  }
  const labels = [...html.matchAll(/<(\w+)\b[^>]*class="[^"]*\bwm-editorial-label\b[^"]*"[^>]*>/g)];
  assert.ok(labels.length >= 5);
  assert.ok(labels.every(([, tag]) => tag === 'span' || tag === 'h3'));
  assert.doesNotMatch(html, /class="[^"]*(?:date|location|label|position)[^"]*\bwm-editorial-label\b/);
  assert.doesNotMatch(html, /class="[^"]*\bwm-editorial-label\b[^"]*\b(?:date|location|position)\b/);
  const localCss = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.doesNotMatch(localCss, /\.role-projects-label\s*\{/);
  const categoryRule = /\.projects-subheading\s*\{([^}]+)\}/.exec(localCss)[1];
  assert.match(categoryRule, /margin:/);
  assert.match(categoryRule, /border-top:/);
  assert.doesNotMatch(categoryRule, /font-|text-transform|letter-spacing|color:/);
});

test('shared entries preserve category order, work-only role links and optional content', () => {
  const project = {
    entity: resume.work[0].name, startDate: '2023-01-01', endDate: '2023-12-01',
    url: 'https://example.com/project', description: 'Built <carefully>',
    highlights: ['Kept <markup> escaped'], keywords: ['CSS'],
  };
  const html = render({ ...resume, projects: [
    { ...project, name: 'Community', projectCategory: 'open-source', showPositions: true },
    { ...project, name: 'Platform', projectCategory: 'work', showPositions: false },
    { name: 'Minimal', projectCategory: 'work' },
  ] });
  const section = html.slice(html.indexOf('<section class="section" id="projects">'), html.indexOf('<!-- Lightbox overlay'));
  const [platform, minimal, community] = section.split('<div class="project-entry"').slice(1);
  assert.match(platform, /^ id="project-platform"/);
  assert.match(minimal, /^ id="project-minimal"/);
  assert.match(community, /^ id="project-community"/);
  assert.ok(section.indexOf('Work-Related Projects') < section.indexOf('Open Source Projects'));
  assert.match(platform, /Relevant Positions/);
  assert.match(platform, /href="#role-northwind-labs-senior-software-engineer-0"/);
  assert.doesNotMatch(community, /Relevant Positions|role-projects-list/);
  for (const entry of [platform, community]) {
    assert.match(entry, /class="wm-entry-header role-header"/);
    assert.match(entry, /href="https:\/\/example.com\/project"/);
    assert.match(entry, /Jan 2023\s*&ndash; Dec 2023/);
    assert.match(entry, /<p>Built &lt;carefully&gt;<\/p>/);
    assert.match(entry, /<li>Kept &lt;markup&gt; escaped<\/li>/);
    assert.match(entry, /<li class="wm-tag">CSS<\/li>/);
    assert.match(entry, /aria-expanded="false"[^>]*>Show details/);
  }
  assert.doesNotMatch(minimal, /class="date"|<p>|project-gallery|class="keywords"|class="wm-list highlights"/);
  assert.equal((html.match(/id="lightbox-overlay"/g) || []).length, 1);
  const empty = render({ ...resume, projects: [] });
  assert.doesNotMatch(empty, /<section class="section" id="projects">|id="lightbox-overlay"/);
});

test('theme font and lightbox radii consume tokens from the embedded package', () => {
  const html = render(resume);
  const embeddedCss = /<style>([\s\S]*?)<\/style>/.exec(html)?.[1];
  assert.ok(embeddedCss, 'Rendered HTML must embed its CSS');
  const localCss = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const sharedTokens = fs.readFileSync(
    new URL(import.meta.resolve('@wintermuted/ui-theme/styles/tokens.css')), 'utf8'
  );
  for (const [selector, property, token] of [
    ['body', 'font-family', '--wm-font-sans'],
    ['.lightbox-img', 'border-radius', '--wm-radius-base'],
  ]) {
    const rule = localCss.slice(localCss.indexOf(`${selector} {`)).split('}')[0];
    assert.ok(rule.includes(`${property}: var(${token},`), `${selector} must consume ${token}`);
    const declaration = new RegExp(`${token}:\\s*([^;]+);`).exec(sharedTokens)?.[0];
    assert.ok(declaration, `${token} must exist in the installed token contract`);
    assert.ok(embeddedCss.includes(declaration), `${token} must be embedded for standalone HTML`);
    assert.ok(embeddedCss.includes(rule), `${selector} must retain its token reference in exported HTML`);
  }
});

test('disclosure state and shared chevron reset together when changing views', () => {
  const html = render(resume);
  const script = html.slice(
    html.indexOf('/* --- Detailed / Summary view --- */'),
    html.indexOf('/* --- Nav Position Toggle --- */')
  );
  function element() {
    const classes = new Set();
    const attributes = new Map();
    return {
      firstChild: { textContent: 'Show details' },
      classList: {
        contains: name => classes.has(name),
        remove: name => classes.delete(name),
        toggle(name, force = !classes.has(name)) {
          if (force) classes.add(name);
          else classes.delete(name);
          return force;
        },
      },
      setAttribute: (name, value) => attributes.set(name, value),
      getAttribute: name => attributes.get(name),
      addEventListener(_name, callback) { this.click = callback; },
    };
  }
  const root = element();
  const view = element();
  const button = element();
  const content = element();
  button.nextElementSibling = content;
  button.setAttribute('aria-expanded', 'false');
  const document = {
    querySelector: () => view,
    querySelectorAll(selector) {
      if (selector === '.expand-toggle') return [button];
      if (selector === '.expand-toggle.expanded') return button.classList.contains('expanded') ? [button] : [];
      if (selector === '.detail-content.expanded') return content.classList.contains('expanded') ? [content] : [];
      throw new Error(`Unexpected selector: ${selector}`);
    },
  };
  const storage = new Map();
  vm.runInNewContext(script, {
    html: root, document, window: {},
    localStorage: {
      getItem: key => storage.get(key),
      setItem: (key, value) => storage.set(key, value),
    },
  });
  assert.equal(root.getAttribute('data-view'), 'summary');
  button.click();
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.equal(content.classList.contains('expanded'), true);
  assert.equal(button.firstChild.textContent, 'Hide details');
  button.click();
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(content.classList.contains('expanded'), false);
  button.click();
  view.click();
  assert.equal(root.getAttribute('data-view'), 'detailed');
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(button.classList.contains('expanded'), false);
  assert.equal(content.classList.contains('expanded'), false);
  assert.equal(button.firstChild.textContent, 'Show details');
  view.click();
  assert.equal(root.getAttribute('data-view'), 'summary');
  assert.equal(button.getAttribute('aria-expanded'), 'false');
});
