#!/usr/bin/env node
// Build one SVG sprite per icon family/weight from the registered icons, so pages can use
// <svg class="icon"><use href="assets/icons/sprite-lucide.svg#calendar"/></svg>.
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, rel, sha256, today, loadRegistry, saveRegistry, ok } from './lib.mjs';

const reg = loadRegistry();
const iconsDir = join(ROOT, 'assets', 'icons');
if (!existsSync(iconsDir)) { ok('No icons yet.'); process.exit(0); }

const groups = new Map(); // "family[-weight]" -> [asset]
for (const a of reg.assets.filter((x) => x.type === 'icon')) {
  const key = a.weight ? `${a.family}-${a.weight}` : a.family;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(a);
}
for (const [key, list] of groups) {
  const symbols = list.map((a) => {
    const svg = readFileSync(join(ROOT, a.path), 'utf8');
    const viewBox = (svg.match(/viewBox=["']([^"']+)["']/) || [, '0 0 24 24'])[1];
    // Keep presentation attributes (stroke, fill) from the root <svg> on the symbol.
    const root = svg.match(/<svg\b([^>]*)>/)[1];
    // stroke-width is left to CSS (--icon-stroke) so one value applies site-wide.
    const keep = ['fill', 'stroke', 'stroke-linecap', 'stroke-linejoin']
      .map((k) => (root.match(new RegExp(`\\s${k}=["'][^"']*["']`)) || [''])[0]).join('');
    const body = svg.replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim();
    return `  <symbol id="${a.name}" viewBox="${viewBox}"${keep}>${body}</symbol>`;
  });
  const licenses = [...new Set(list.map((a) => `${a.source}@${a.version} (${a.license})`))].join(', ');
  const text = `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">\n<!-- Built from ${licenses}. See THIRD_PARTY_NOTICES.md -->\n${symbols.join('\n')}\n</svg>\n`;
  const out = join(iconsDir, `sprite-${key}.svg`);
  writeFileSync(out, text);
  const first = list[0];
  const idx = reg.assets.findIndex((a) => a.path === rel(out));
  const entry = { path: rel(out), type: 'sprite', family: first.family, weight: first.weight, source: first.source,
    version: first.version, license: first.license, sha256: sha256(Buffer.from(text)), credit: first.credit, added: today() };
  if (idx >= 0) reg.assets[idx] = entry; else reg.assets.push(entry);
  ok(`${rel(out)} (${list.length} icons)`);
}
saveRegistry(reg);
