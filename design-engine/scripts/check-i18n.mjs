#!/usr/bin/env node
// Checks the UI string catalogues in i18n/: every language has exactly the keys of en.json,
// the same {placeholders}, no empty strings, untranslated brand lines kept as-is, and a font that exists.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';

const dir = join(ROOT, 'i18n');
const load = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
const en = load('en.json');
const keys = Object.keys(en).filter((k) => k !== '_meta');
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
const KEEP = ['footer.built_with', 'footer.powered_by_letscalendar', 'ics.added_with']; // brand lines are never translated
const errors = [];
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

for (const f of files) {
  const t = load(f);
  const m = t._meta || {};
  for (const k of ['language', 'nativeName', 'dir', 'htmlLang']) if (!m[k]) errors.push(`${f}: _meta.${k} missing`);
  if (m.font && !existsSync(join(ROOT, 'assets', 'fonts', m.font, `${m.font}.css`))) errors.push(`${f}: font ${m.font} is not vendored (npm run add-font)`);
  const tk = Object.keys(t).filter((k) => k !== '_meta');
  for (const k of keys) if (!(k in t)) errors.push(`${f}: missing "${k}"`);
  for (const k of tk) if (!(k in en)) errors.push(`${f}: extra key "${k}" not in en.json`);
  for (const k of keys) {
    if (!(k in t)) continue;
    if (typeof t[k] !== 'string' || !t[k].trim()) errors.push(`${f}: "${k}" is empty`);
    else if (ph(t[k]) !== ph(en[k])) errors.push(`${f}: "${k}" placeholders {${ph(t[k])}} ≠ {${ph(en[k])}}`);
  }
  for (const k of KEEP) if (t[k] !== en[k]) errors.push(`${f}: "${k}" must stay "${en[k]}" (brand line)`);
}
if (errors.length) { console.error(`✗ i18n check failed (${errors.length}):\n  - ${errors.join('\n  - ')}`); process.exit(1); }
console.log(`✓ i18n check passed: ${files.length} languages × ${keys.length} strings.`);
