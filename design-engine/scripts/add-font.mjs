#!/usr/bin/env node
// Self-host a Google Font from a pinned Fontsource package: copies woff2 files and the font licence,
// writes assets/fonts/<id>/<id>.css with @font-face rules (unicode-range kept, so browsers fetch only
// the files a page needs), and registers everything.
//
// Latin fonts:  node scripts/add-font.mjs inter --weights 400,500,700 [--subsets latin,latin-ext] [--styles normal,italic]
// CJK fonts:    node scripts/add-font.mjs noto-sans-jp --weights 400,700 --subsets japanese
//   Fontsource splits Chinese, Japanese and Korean into ~100 numbered chunks per weight. Asking for the
//   subset "japanese", "korean", "chinese-simplified" or "chinese-traditional" copies those chunks.
//   Pair CJK fonts after a Latin font in font-family, e.g. 'Inter', 'Noto Sans JP', sans-serif.
import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  ROOT, rel, sha256, ensureDir, today, loadRegistry, saveRegistry, loadAllowlist, pkgInfo,
  registerSource, assertAllowed, upsertAsset, parseArgs, fail, ok,
} from './lib.mjs';

const CJK = new Set(['japanese', 'korean', 'chinese-simplified', 'chinese-traditional', 'chinese-hongkong']);

const args = parseArgs(process.argv.slice(2));
const id = args._[0];
if (!id) fail('Usage: add-font <fontsource-id> [--weights 400,700] [--styles normal] [--subsets latin]');

const info = pkgInfo(`@fontsource/${id}`);
const allow = loadAllowlist();
assertAllowed(info.license, allow, info.name);
const meta = JSON.parse(readFileSync(join(info.dir, 'metadata.json'), 'utf8'));
const weights = String(args.weights || '400,700').split(',').map(Number);
const styles = String(args.styles || 'normal').split(',');
const subsets = String(args.subsets || meta.defSubset || 'latin').split(',');

for (const w of weights) if (!meta.weights.includes(w)) fail(`${meta.family} has no weight ${w} (has ${meta.weights.join(', ')})`);
for (const s of styles) if (!meta.styles.includes(s)) fail(`${meta.family} has no style ${s}`);
for (const s of subsets) if (!meta.subsets.includes(s)) fail(`${meta.family} has no subset ${s} (has ${meta.subsets.join(', ')})`);
const wantChunks = subsets.some((s) => CJK.has(s));

const reg = loadRegistry();
const licFile = registerSource(reg, info, { note: `${meta.family}, Google Fonts ${meta.version}, via Fontsource` });
const outDir = join(ROOT, 'assets', 'fonts', id);
ensureDir(outDir);
// The OFL requires the licence to travel with the font files.
copyFileSync(join(ROOT, licFile), join(outDir, 'LICENSE.txt'));

const faces = [];
let files = 0, bytes = 0;
for (const w of weights) for (const style of styles) {
  const cssName = `${w}${style === 'italic' ? '-italic' : ''}.css`;
  const cssPath = join(info.dir, cssName);
  if (!existsSync(cssPath)) fail(`Missing ${cssName} in ${info.name}@${info.version}`);
  // Each block: /* <id>-<subset or [n]>-<w>-<style> */ @font-face { ... }
  const blocks = readFileSync(cssPath, 'utf8').split(/(?=\/\*\s)/).filter((b) => b.includes('@font-face'));
  for (const block of blocks) {
    const label = (block.match(/\/\*\s*(\S+)\s*\*\//) || [])[1] || '';
    const part = label.slice(id.length + 1).replace(new RegExp(`-${w}-${style}$`), ''); // "latin" or "[12]"
    const isChunk = /^\[\d+\]$/.test(part);
    if (isChunk ? !wantChunks : !subsets.includes(part)) continue;
    const fileName = (block.match(/url\(\.\/files\/([^)]+\.woff2)\)/) || [])[1];
    if (!fileName) fail(`No woff2 for ${label}`);
    const src = join(info.dir, 'files', fileName);
    copyFileSync(src, join(outDir, fileName));
    const buf = readFileSync(join(outDir, fileName));
    files++; bytes += buf.length;
    const range = (block.match(/unicode-range:\s*([^;]+);/) || [])[1];
    faces.push(`@font-face {\n  font-family: '${meta.family}';\n  font-style: ${style};\n  font-display: swap;\n  font-weight: ${w};\n  src: url('./${fileName}') format('woff2');${range ? `\n  unicode-range: ${range};` : ''}\n}`);
    upsertAsset(reg, {
      path: rel(join(outDir, fileName)), type: 'font', family: meta.family, weight: w, style, subset: isChunk ? `chunk${part}` : part,
      source: info.name, version: info.version, license: info.license, sha256: sha256(buf), credit: null, added: today(),
    });
  }
}
if (!faces.length) fail(`Nothing matched subsets [${subsets.join(', ')}] for ${meta.family}`);

const cssOut = join(outDir, `${id}.css`);
const cssText = `/* ${meta.family}: self-hosted from ${info.name}@${info.version} (${info.license}). Licence: ./LICENSE.txt */\n${faces.join('\n')}\n`;
writeFileSync(cssOut, cssText);
for (const [p, buf, type] of [[cssOut, Buffer.from(cssText), 'font-css'], [join(outDir, 'LICENSE.txt'), readFileSync(join(outDir, 'LICENSE.txt')), 'license']]) {
  upsertAsset(reg, { path: rel(p), type, family: meta.family, source: info.name, version: info.version,
    license: info.license, sha256: sha256(buf), credit: null, added: today() });
}
saveRegistry(reg);
ok(`${meta.family}: ${files} file(s), ${(bytes / 1024 / 1024).toFixed(1)} MB in repo${wantChunks ? ' (browsers download only the chunks a page uses)' : ''}`);
ok(`Use: <link rel="stylesheet" href="assets/fonts/${id}/${id}.css">`);
