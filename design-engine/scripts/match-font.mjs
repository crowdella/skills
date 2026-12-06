#!/usr/bin/env node
// Match a customer's brand fonts to Google fonts we can self-host. Used by the brand-kit skill.
//
//   node scripts/match-font.mjs "'Proxima Nova', Helvetica, Arial, sans-serif"
//   node scripts/match-font.mjs --heading "Gotham Bold" --body "Georgia, serif" [--style corporate] [--json]
//
// Input is any CSS font-family stack (or a plain name, e.g. read from a PDF or a logo spec).
// For each role it walks the stack left to right and takes the first font it can match:
//   1. a Google font (the customer already uses it): fit "google"
//   2. a known commercial/system font in fonts/font-map.json: fit "metric" | "close" | "approx"
// If nothing matches, it falls back by category (serif / mono / sans) and says so (fit "default").
// With --heading and --body it also fills a missing role from fonts/pairings.json and prints the
// CSS tokens for site.tokens.css plus the commands to vendor any font not yet in assets/fonts.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, NM, parseArgs, loadRegistry, fail } from './lib.mjs';

const map = JSON.parse(readFileSync(join(ROOT, 'fonts', 'font-map.json'), 'utf8'));
const pairings = JSON.parse(readFileSync(join(ROOT, 'fonts', 'pairings.json'), 'utf8'));
const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-sans-serif', 'ui-serif', 'ui-monospace', 'ui-rounded', 'emoji', 'math', 'fangsong', 'inherit', 'initial', 'unset']);
const WEIGHT_WORDS = /[\s-]+(thin|hairline|extra ?light|ultra ?light|light|book|regular|normal|roman|medium|semi ?bold|demi ?bold|demi|bold|extra ?bold|ultra ?bold|heavy|black|italic|oblique|buch|kraftig|halbfett|dreiviertelfett|fett|leicht|extraleicht|condensed|narrow|display|text|caption|subhead|std|lt|w\d+)$/i;
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['"]/g, '').replace(/[\s_-]+/g, ' ').trim();
const slug = (s) => norm(s).replace(/ /g, '-');

// Index: normalised name/alias → entry
const index = new Map();
for (const f of map.fonts) for (const n of [f.name, ...(f.aliases || [])]) index.set(norm(n), f);
const googleIds = new Set(map.googleFonts);
const familyOf = (id) => {
  const p = join(NM, '@fontsource', id, 'metadata.json');
  if (existsSync(p)) return JSON.parse(readFileSync(p, 'utf8')).family;
  return id.split('-').map((w) => (w.length <= 3 && /^(ibm|dm|eb)$/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' ');
};
const vendoredFamilies = new Set(loadRegistry().assets.filter((a) => a.type === 'font').map((a) => a.family));

function lookup(name) {
  let n = norm(name);
  for (let i = 0; i < 3 && n; i++) {
    if (googleIds.has(slug(n))) return { id: slug(n), fit: 'google', from: name };
    const e = index.get(n);
    if (e) return { id: e.match, fit: e.fit, from: name, mapped: e.name, alternatives: e.alternatives || [], note: e.note, category: e.category };
    n = n.replace(WEIGHT_WORDS, '').trim(); // "Gotham Bold" → "Gotham", "Proxima Nova Semibold" → "Proxima Nova"
  }
  return null;
}

function matchStack(stack) {
  if (!stack) return null;
  const names = stack.split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
  const tried = [];
  for (const n of names) {
    if (GENERIC.has(n.toLowerCase())) continue;
    tried.push(n);
    const m = lookup(n);
    if (m) return { ...m, tried };
  }
  const generic = names.map((n) => n.toLowerCase()).find((n) => GENERIC.has(n)) || 'sans-serif';
  const id = /serif/.test(generic) && !/sans/.test(generic) ? 'source-serif-4' : /mono/.test(generic) ? 'jetbrains-mono' : 'inter';
  return { id, fit: 'default', from: names.join(', '), tried, note: `No known font in the stack; defaulted by category (${generic}). Ask the customer for their brand font name.` };
}

function describe(role, m) {
  const family = familyOf(m.id);
  return { role, input: m.from, matched: family, fontsource: m.id, fit: m.fit, fitMeans: map._doc.fit[m.fit] || 'Category default, not a match.',
    ...(m.mapped ? { mappedFrom: m.mapped } : {}), ...(m.alternatives?.length ? { alternatives: m.alternatives.map(familyOf) } : {}),
    ...(m.note ? { note: m.note } : {}), vendored: vendoredFamilies.has(family) };
}

function partnerFor(id, role, style) {
  const all = Object.entries(pairings.styles).flatMap(([s, list]) => list.map((p) => ({ ...p, style: s })));
  const pool = style ? all.filter((p) => p.style === style) : all;
  const hit = pool.find((p) => p[role === 'heading' ? 'body' : 'heading'] === id) || all.find((p) => p[role === 'heading' ? 'body' : 'heading'] === id);
  if (hit) return { id: hit[role], pairing: hit.id };
  const fallback = (pool[0] || all[0]);
  return { id: role === 'body' ? (id.includes('serif') ? 'source-sans-3' : 'inter') : fallback.heading, pairing: `${fallback.id} (closest default)` };
}

const args = parseArgs(process.argv.slice(2));
const single = args._.join(' ');
if (!single && !args.heading && !args.body) fail('Usage: match-font "<font stack>" | --heading "<stack>" --body "<stack>" [--style <style>] [--json]');

let result;
if (single) {
  result = { fonts: [describe('font', matchStack(single))] };
} else {
  let h = matchStack(args.heading), b = matchStack(args.body);
  const filled = [];
  if (!b && h) { const p = partnerFor(h.id, 'body', args.style); b = { id: p.id, fit: 'paired', from: `(none given; paired via ${p.pairing})` }; filled.push('body'); }
  if (!h && b) { const p = partnerFor(b.id, 'heading', args.style); h = { id: p.id, fit: 'paired', from: `(none given; paired via ${p.pairing})` }; filled.push('heading'); }
  const fonts = [describe('heading', h), describe('body', b)];
  const missing = [...new Set(fonts.filter((f) => !f.vendored).map((f) => f.fontsource))];
  result = {
    fonts, filled,
    tokens: `--font-heading: '${fonts[0].matched}';\n--font-body: '${fonts[1].matched}';`,
    vendor: missing.map((id) => `npm i -D -E --ignore-scripts @fontsource/${id} && npm run add-font -- ${id} --weights 400,700`),
    tellCustomer: fonts.filter((f) => ['approx', 'default'].includes(f.fit)).map((f) => `${f.role}: "${f.input}" → ${f.matched} (${f.fit})`),
  };
}

if (args.json) { console.log(JSON.stringify(result, null, 2)); process.exit(0); }
for (const f of result.fonts) {
  console.log(`${f.role.padEnd(8)} ${f.input}  →  ${f.matched}  [${f.fit}]${f.vendored ? '' : '  (not vendored yet)'}`);
  if (f.mappedFrom && norm(f.mappedFrom) !== norm(f.input)) console.log(`         recognised as ${f.mappedFrom}`);
  if (f.note) console.log(`         ${f.note}`);
  if (f.alternatives) console.log(`         alternatives: ${f.alternatives.join(', ')}`);
}
if (result.tokens) console.log(`\nsite.tokens.css:\n${result.tokens}`);
if (result.vendor?.length) console.log(`\nVendor first:\n${result.vendor.join('\n')}`);
if (result.tellCustomer?.length) console.log(`\nTell the customer (visible difference):\n- ${result.tellCustomer.join('\n- ')}`);
