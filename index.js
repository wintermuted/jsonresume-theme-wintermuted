import handlebars from 'handlebars';
import fs from 'node:fs';
import path from 'node:path';
import helpers from './helpers/index.js';
import { sharedCss } from './helpers/css.js';

/**
 * @param {object} resume
 * @returns {string}
 */
export function render(resume) {
  const css = fs.readFileSync(
    path.join(import.meta.dirname, 'style.css'),
    'utf-8'
  );

  const wmCss = sharedCss() + '\n';

  const template = fs.readFileSync(
    path.join(import.meta.dirname, 'resume.hbs'),
    'utf-8'
  );

  // Register partials
  const partialsDir = path.join(import.meta.dirname, 'partials');
  for (const filename of fs.readdirSync(partialsDir)) {
    const match = /^([^.]+)\.hbs$/.exec(filename);
    if (!match) continue;
    const partial = fs.readFileSync(
      path.join(partialsDir, filename),
      'utf-8'
    );
    handlebars.registerPartial(match[1], partial);
  }

  // Register helpers
  for (const [name, helper] of Object.entries(helpers)) {
    handlebars.registerHelper(name, helper);
  }

  // Build sections visibility map from resume.meta.hiddenSections
  const allSections = [
    'summary', 'work', 'skills', 'projects',
    'education', 'volunteer', 'awards', 'languages', 'interests',
  ];
  const hidden = new Set(
    (resume.meta && resume.meta.hiddenSections) || []
  );
  const sections = Object.fromEntries(
    allSections.map((s) => [s, !hidden.has(s)])
  );

  return handlebars.compile(template)({ css: wmCss + css, resume, sections });
}
