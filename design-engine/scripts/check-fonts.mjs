#!/usr/bin/env node
// Fails if a built site names a font family that isn't self-hosted from the registry
// (e.g. 'Proxima Nova' or 'Helvetica' left in the CSS: it would render differently per visitor and
// may tempt someone to upload the customer's licensed files). System fallbacks and generics are allowed.
// Usage: node scripts/check-fonts.mjs <site dir or files...>
import { readFileSync, statSync } from 'node:fs';
import { walk, loadRegistry, fail } from './lib.mjs';

const targets = process.argv.slice(2);
if (!targets.length) fail('Usage: check-fonts <site dir or files>');
const vendored = new Set(loadRegistry().assets.filter((a) => a.type === 'font').map((a) => a.family.toLowerCase()));
const SYSTEM = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-sans-serif', 'ui-serif', 'ui-monospace', 'ui-rounded', '-apple-system', 'blinkmacsystemfont', 'segoe ui', 'emoji', 'math', 'inherit', 'initial', 'unset', 'revert', 'apple color emoji', 'segoe ui emoji']);
const files = targets.flatMap((t) => (statSync(t).isDirectory() ? walk(t) : [t])).filter((f) => /\.(css|html?)$/i.test(f));
const errors = [];
for (const f of files) {
  let src = readFileSync(f, 'utf8');
  // In HTML, only CSS counts: <style> blocks and style="" attributes.
  if (/\.html?$/i.test(f)) src = [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1])
    .concat([...src.matchAll(/style\s*=\s*"([^"]*)"/gi)].map((m) => m[1] + ';'), [...src.matchAll(/style\s*=\s*'([^']*)'/gi)].map((m) => m[1] + ';')).join('\n');
  src = src.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of src.matchAll(/(?:font-family|--font-[\w-]+)\s*:\s*([^;}]+)/gi)) {
    let value = m[1].replace(/!important/i, '').trim();
    while (/var\([^()]*\)/.test(value)) value = value.replace(/var\([^()]*\)/g, ''); // drop var(...) incl. fallbacks
    for (const raw of value.split(',')) {
      const name = raw.trim().replace(/^['"]|['"]$/g, '');
      if (!name || name.startsWith('var(') || SYSTEM.has(name.toLowerCase())) continue;
      if (!vendored.has(name.toLowerCase())) errors.push(`${f}: font "${name}" is not self-hosted. Run match-font to map it to a Google font, then add-font.`);
    }
  }
}
if (errors.length) { console.error(`✗ Font check failed (${errors.length}):\n  - ${[...new Set(errors)].join('\n  - ')}`); process.exit(1); }
console.log(`✓ Font check passed: ${files.length} file(s), only self-hosted fonts named.`);
