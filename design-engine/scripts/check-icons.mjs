#!/usr/bin/env node
// Checks built HTML pages for icon consistency and emoji used as icons.
// Fails a page when it:
//   - mixes icon style groups (line / filled / phosphor-<weight> / other) without
//     <meta name="icon-mix-reason" content="..."> explaining why;
//   - uses more than one stroke-width on inline line icons;
//   - contains emoji in visible text or alt/aria-label/title, unless
//     <meta name="allow-emoji" content="..."> gives a reason (e.g. user-written content).
// Usage: node scripts/check-icons.mjs <file-or-dir> [...]
import { readFileSync, statSync } from 'node:fs';
import { walk, fail } from './lib.mjs';

const targets = process.argv.slice(2);
if (!targets.length) fail('Usage: check-icons <html file or folder> [...]');
const files = targets.flatMap((t) => (statSync(t).isDirectory() ? walk(t) : [t])).filter((f) => /\.html?$/i.test(f));

const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u;
const groupOf = (family, weight) => {
  if (family === 'lucide') return 'line';
  if (family === 'tabler') return weight === 'filled' ? 'filled' : 'line';
  if (family === 'phosphor') return `phosphor-${weight || 'regular'}`;
  return 'other';
};
const meta = (html, name) => (html.match(new RegExp(`<meta[^>]+name=["']${name}["'][^>]*content=["']([^"']+)["']`, 'i')) || [])[1];

let failed = 0;
for (const f of files) {
  const html = readFileSync(f, 'utf8');
  const problems = [];
  const groups = new Map(); // group -> example

  // <img src=".../icons/<family>/<weight?>/<name>.svg">
  for (const m of html.matchAll(/icons\/(lucide|tabler|phosphor|iconify-[a-z0-9-]+)\/(?:(outline|filled|regular|duotone|fill|light|bold|thin)\/)?([a-z0-9-]+)\.svg/gi))
    groups.set(groupOf(m[1], m[2]), m[0]);
  // <use href=".../sprite-<family>[-<weight>].svg#name">
  for (const m of html.matchAll(/sprite-(lucide|tabler|phosphor)(?:-([a-z]+))?\.svg#/gi))
    groups.set(groupOf(m[1], m[2]), m[0]);
  // Inline SVG tagged data-icon="family/weight/name" or with library classes
  const strokes = new Set();
  for (const m of html.matchAll(/<svg\b[^>]*>/gi)) {
    const tag = m[0];
    const di = (tag.match(/data-icon=["']([^"']+)["']/) || [])[1];
    let fam = null, weight = null;
    if (di) [fam, weight] = di.split('/').length === 3 ? di.split('/') : [di.split('/')[0], null];
    else if (/class=["'][^"']*\blucide\b/.test(tag)) fam = 'lucide';
    else if (/icons-tabler-filled/.test(tag)) { fam = 'tabler'; weight = 'filled'; }
    else if (/icon-tabler/.test(tag)) { fam = 'tabler'; weight = 'outline'; }
    if (!fam) continue;
    const g = groupOf(fam, weight);
    groups.set(g, di || tag.slice(0, 60));
    if (g === 'line') strokes.add((tag.match(/stroke-width=["']([\d.]+)["']/) || [])[1] || 'default');
  }

  if (groups.size > 1 && !meta(html, 'icon-mix-reason'))
    problems.push(`mixes icon styles [${[...groups.keys()].join(', ')}] without <meta name="icon-mix-reason">`);
  if (strokes.size > 1) problems.push(`line icons use several stroke widths [${[...strokes].join(', ')}]; use one per site`);

  if (!meta(html, 'allow-emoji')) {
    const visible = html
      .replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '');
    visible.split('\n').forEach((line, i) => {
      const text = line.replace(/<[^>]*?(alt|aria-label|title)=["']([^"']*)["'][^>]*>/gi, ' $2 ').replace(/<[^>]+>/g, ' ');
      const m = text.match(EMOJI);
      if (m) problems.push(`line ${i + 1}: emoji "${m[0]}"; use an SVG icon from the registry`);
    });
  }

  if (problems.length) { failed++; console.error(`✗ ${f}\n  - ${problems.join('\n  - ')}`); }
  else console.log(`✓ ${f}  [${[...groups.keys()].join(', ') || 'no icons'}]`);
}
if (failed) { console.error(`\n${failed} of ${files.length} page(s) failed the icon check.`); process.exit(1); }
console.log(`\n✓ Icon check passed: ${files.length} page(s).`);
