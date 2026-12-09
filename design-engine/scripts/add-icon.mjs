#!/usr/bin/env node
// Copy named icons from a pinned, installed package into assets/icons/ and register them.
// Usage:
//   node scripts/add-icon.mjs lucide calendar ticket users
//   node scripts/add-icon.mjs tabler microphone --weight outline
//   node scripts/add-icon.mjs phosphor users-three --weight duotone
//   node scripts/add-icon.mjs iconify:mdi presentation   (needs @iconify-json/mdi installed)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  ROOT, rel, sha256, ensureDir, today, loadRegistry, saveRegistry, loadAllowlist, pkgInfo,
  registerSource, assertAllowed, upsertAsset, parseArgs, fail, ok,
} from './lib.mjs';

const args = parseArgs(process.argv.slice(2));
const [family, ...names] = args._;
if (!family || !names.length) fail('Usage: add-icon <lucide|tabler|phosphor|iconify:<prefix>> <name...> [--weight <w>]');
// Names become file paths: allow only plain icon names, so nothing can be read or written outside the icon folders.
const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
for (const n of names) if (!NAME_RE.test(n)) fail(`"${n}" is not a valid icon name (lowercase letters, digits and single hyphens only)`);
if (family.startsWith('iconify:') && !NAME_RE.test(family.slice('iconify:'.length))) fail('Iconify prefix must be lowercase letters, digits and hyphens');
if (args.weight !== undefined && !NAME_RE.test(String(args.weight))) fail('--weight must be a plain name');

const allow = loadAllowlist();
const reg = loadRegistry();

// Icons are drawings only: drop scripts, event handlers, external references and foreign content before saving.
function cleanSvg(svg) {
  return svg
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject\s*>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(?:xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, '');
}

function save(name, rawSvg, { familyKey, weight, info, license, style, credit }) {
  const svg = cleanSvg(rawSvg);
  const dir = join(ROOT, 'assets', 'icons', familyKey, ...(weight ? [weight] : []));
  ensureDir(dir);
  const file = join(dir, `${name}.svg`);
  writeFileSync(file, svg);
  upsertAsset(reg, {
    path: rel(file), type: 'icon', family: familyKey, weight: weight || null, style, name,
    source: info.name, version: info.version, license, sha256: sha256(Buffer.from(svg)),
    credit: credit || null, added: today(),
  });
  ok(`${familyKey}${weight ? '/' + weight : ''}/${name}.svg  (${info.name}@${info.version}, ${license})`);
}

if (family.startsWith('iconify:')) {
  const prefix = family.slice('iconify:'.length);
  if (allow.iconifyBlockedPrefixes.prefixes.includes(prefix)) fail(`Iconify set "${prefix}" is blocked: ${allow.iconifyBlockedPrefixes.reason}`);
  const info = pkgInfo(`@iconify-json/${prefix}`);
  const meta = JSON.parse(readFileSync(join(info.dir, 'info.json'), 'utf8'));
  // The set's own licence, not the npm package field, decides.
  const license = meta.license?.spdx || 'UNKNOWN';
  const rule = assertAllowed(license, allow, `Iconify set ${prefix}`);
  if (rule.credit && !args['allow-credit']) fail(`Set ${prefix} is ${license}: needs a credit line. Re-run with --allow-credit to accept.`);
  const set = JSON.parse(readFileSync(join(info.dir, 'icons.json'), 'utf8'));
  const credit = rule.credit ? `${meta.name} by ${meta.author?.name || 'unknown'} (${meta.author?.url || ''}), ${license}` : null;
  // @iconify-json packages carry the licence as metadata only: build the text from licenses/spdx/<ID>.txt.
  const tpl = join(ROOT, 'licenses', 'spdx', `${license}.txt`);
  if (!existsSync(tpl)) fail(`No standard text for ${license} in licenses/spdx/. Add it first (see licenses/spdx/README.md).`);
  const holder = `${meta.author?.name || 'the authors'}${meta.author?.url ? ' (' + meta.author.url + ')' : ''}`;
  const licenseText = `Icon set: ${meta.name} (Iconify prefix "${prefix}")\nAuthor: ${holder}\nLicence: ${meta.license?.title || license} (${license}) ${meta.license?.url || ''}\nPackage: ${info.name}@${info.version}\n\n` +
    readFileSync(tpl, 'utf8').replace('{{COPYRIGHT}}', holder);
  registerSource(reg, info, { licenseText, licenseName: license, note: `Icon set "${meta.name}" by ${holder}; set licence ${license}` });
  for (const n of names) {
    const icon = set.icons[n] || (set.aliases?.[n] && set.icons[set.aliases[n].parent]);
    if (!icon) fail(`No icon "${n}" in Iconify set ${prefix}`);
    const w = icon.width || set.width || 16, h = icon.height || set.height || 16;
    const svg = `<!-- ${meta.name} (${prefix}) - ${license} -->\n<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 ${w} ${h}">${icon.body}</svg>\n`;
    save(n, svg, { familyKey: `iconify-${prefix}`, info, license, style: 'other', credit });
  }
} else {
  const fam = allow.iconFamilies[family];
  if (!fam) fail(`Unknown family "${family}". Use lucide, tabler, phosphor or iconify:<prefix>.`);
  const info = pkgInfo(fam.package);
  assertAllowed(info.license, allow, fam.package);
  registerSource(reg, info);
  let weight = null;
  if (fam.weights) {
    weight = args.weight || fam.weights[0];
    if (!fam.weights.includes(weight)) fail(`${family} weights: ${fam.weights.join(', ')}`);
  }
  for (const n of names) {
    let src;
    if (family === 'lucide') src = join(info.dir, 'icons', `${n}.svg`);
    if (family === 'tabler') src = join(info.dir, 'icons', weight, `${n}.svg`);
    if (family === 'phosphor') src = join(info.dir, 'assets', weight, weight === 'regular' ? `${n}.svg` : `${n}-${weight}.svg`);
    if (!existsSync(src)) fail(`No ${family}${weight ? ' ' + weight : ''} icon named "${n}" in ${info.name}@${info.version}`);
    const style = family === 'tabler' && weight === 'filled' ? 'filled' : fam.style === 'line' ? 'line' : `phosphor-${weight}`;
    // Lucide: a few icons derived from Feather are MIT, not ISC (listed in Lucide's LICENSE).
    const license = family === 'lucide' && featherDerived(info.dir).has(n) ? 'MIT' : info.license;
    save(n, readFileSync(src, 'utf8'), { familyKey: family, weight: family === 'lucide' ? null : weight, info, license, style });
  }
}
saveRegistry(reg);

function featherDerived(dir) {
  const text = readFileSync(join(dir, 'LICENSE'), 'utf8');
  const m = text.match(/derived from the Feather project:\s*\n\s*\n?([^\n]+)/i);
  return new Set(m ? m[1].split(',').map((s) => s.trim()).filter(Boolean) : []);
}
