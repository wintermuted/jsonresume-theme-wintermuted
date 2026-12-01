import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Keep public entry points in the aggregate's cascade order, before local CSS.
const stylesheets = [
  'styles/tokens.css',
  'styles/base.css',
  'styles/components/button.css',
  'styles/components/tag.css',
  'styles/components/list.css',
  'styles/components/heading-anchor.css',
  'styles/components/separator.css',
  'styles/components/side-nav.css',
  'styles/components/layout.css',
  'styles/components/gallery.css',
  'styles/components/editorial-label.css',
];

export function sharedCss() {
  return stylesheets.map(sheet => {
    const specifier = `@wintermuted/ui-theme/${sheet}`;
    let entry;
    try {
      entry = new URL(import.meta.resolve(specifier));
    } catch (cause) {
      throw new Error(`Cannot resolve required stylesheet "${specifier}"`, { cause });
    }
    return inlineCssImports(entry);
  }).join('\n');
}

// Skip comments and strings without mistaking their contents for directives.
function skipLiteral(source, offset) {
  if (source.startsWith('/*', offset)) {
    const end = source.indexOf('*/', offset + 2);
    if (end === -1) throw new Error('Unterminated CSS comment');
    return end + 2;
  }
  const quote = source[offset];
  if (quote !== '"' && quote !== "'") return offset;
  for (let i = offset + 1; i < source.length; i++) {
    if (source[i] === '\\') i++;
    else if (source[i] === quote) return i + 1;
  }
  throw new Error('Unterminated CSS string');
}

function importEnd(source, offset) {
  let parentheses = 0;
  for (let i = offset; i < source.length; i++) {
    const next = skipLiteral(source, i);
    if (next !== i) {
      i = next - 1;
      continue;
    }
    if (source[i] === '(') parentheses++;
    if (source[i] === ')') parentheses--;
    if (source[i] === ';' && parentheses === 0) return i;
    if (parentheses < 0 || source[i] === '{' || source[i] === '}') break;
  }
  throw new Error('Malformed CSS @import (expected a terminating semicolon)');
}

function withoutComments(source) {
  let result = '';
  for (let i = 0; i < source.length; i++) {
    const next = skipLiteral(source, i);
    if (next !== i) {
      result += source.startsWith('/*', i) ? ' ' : source.slice(i, next);
      i = next - 1;
    } else {
      result += source[i];
    }
  }
  return result;
}

export function inlineCssImports(entry, ancestors = new Set()) {
  const entryUrl = entry instanceof URL ? entry : pathToFileURL(path.resolve(entry));
  if (entryUrl.protocol !== 'file:' || entryUrl.search || entryUrl.hash) {
    throw new Error(`Only local file stylesheets without query or fragment are supported: ${entryUrl}`);
  }
  const entryPath = fileURLToPath(entryUrl);
  let source;
  let identity;
  try {
    identity = fs.realpathSync(entryPath);
    source = fs.readFileSync(entryPath, 'utf8');
  } catch (cause) {
    throw new Error(`Cannot read required stylesheet "${entryPath}"`, { cause });
  }
  if (ancestors.has(identity)) {
    throw new Error(`Circular CSS import at "${entryPath}"`);
  }
  const chain = new Set(ancestors).add(identity);
  let output = '';
  let start = 0;
  let rulesStarted = false;

  for (let i = 0; i < source.length; i++) {
    const next = skipLiteral(source, i);
    if (next !== i) {
      if (!source.startsWith('/*', i)) rulesStarted = true;
      i = next - 1;
      continue;
    }
    if (!/^@import\b/i.test(source.slice(i, i + 8))) {
      if (!/\s/.test(source[i])) rulesStarted = true;
      continue;
    }
    if (rulesStarted) {
      throw new Error(`CSS @import must precede all rules in "${entryPath}"`);
    }
    const end = importEnd(source, i + 7);
    const statement = withoutComments(source.slice(i + 7, end)).trim();
    const match = /^(?:"([^"]+)"|'([^']+)'|url\(\s*(?:"([^"]+)"|'([^']+)'|([^"'()\s]+))\s*\))$/i.exec(statement);
    if (!match) {
      throw new Error(`Unsupported CSS @import in "${entryPath}": ${statement}`);
    }
    const target = match.slice(1).find(value => value !== undefined);
    // CSS escapes and conditional/layered imports need a full CSS parser.
    // Reject them instead of changing their meaning or leaving network imports.
    if (target.includes('\\') || target.startsWith('//') || /^[a-z][a-z\d+.-]*:/i.test(target)) {
      throw new Error(`Unsupported CSS import target "${target}" in "${entryPath}"`);
    }
    const targetUrl = new URL(target, entryUrl);
    try {
      output += source.slice(start, i) + inlineCssImports(targetUrl, chain) + '\n';
    } catch (cause) {
      throw new Error(`Cannot inline CSS import "${target}" from "${entryPath}"`, { cause });
    }
    i = end;
    start = end + 1;
  }
  return output + source.slice(start);
}
