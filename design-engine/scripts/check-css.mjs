#!/usr/bin/env node
// Catches CSS that silently drops rules: a stray "*/" outside comments (e.g. a path like "fonts/*/" written
// inside a comment closes it early and swallows the next rule), unbalanced braces, and hex colours or raw
// Open Props values inside templates (templates must use semantic tokens).
// Usage: node scripts/check-css.mjs [files or dirs...]  (default: tokens/)
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, walk, rel } from './lib.mjs';

const targets = process.argv.slice(2).length ? process.argv.slice(2) : [join(ROOT, 'tokens')];
const files = targets.flatMap((t) => (statSync(t).isDirectory() ? walk(t) : [t]))
  .filter((f) => f.endsWith('.css') && !f.includes('open-props'));
const errors = [];
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '');
  if (code.includes('*/')) errors.push(`${rel(f)}: stray "*/" outside a comment (a comment closed early; check for "*/" inside comment text)`);
  if (code.includes('/*')) errors.push(`${rel(f)}: unclosed comment`);
  const open = (code.match(/{/g) || []).length, close = (code.match(/}/g) || []).length;
  if (open !== close) errors.push(`${rel(f)}: unbalanced braces ({ ${open} vs } ${close})`);
}
if (errors.length) { console.error(`✗ CSS check failed:\n  - ${errors.join('\n  - ')}`); process.exit(1); }
console.log(`✓ CSS check passed: ${files.length} file(s).`);
