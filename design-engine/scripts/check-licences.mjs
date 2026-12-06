#!/usr/bin/env node
// Fails (exit 1) if any vendored asset is unregistered, changed since registration, missing its licence,
// or under a licence that is not allow-listed. With --site <dir>, also fails if built pages load
// fonts, icons or components from third-party CDNs (everything must be self-hosted).
// Usage: node scripts/check-licences.mjs [--site path/to/built/site]
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, rel, sha256, walk, loadRegistry, loadAllowlist, parseArgs } from './lib.mjs';

const args = parseArgs(process.argv.slice(2));
const reg = loadRegistry();
const allow = loadAllowlist();
const errors = [];
const byPath = new Map(reg.assets.map((a) => [a.path, a]));

const governed = [...walk(join(ROOT, 'assets')), ...walk(join(ROOT, 'tokens', 'open-props'))]
  .filter((p) => !p.endsWith('.gitkeep'));

for (const p of governed) {
  const r = rel(p);
  const a = byPath.get(r);
  if (!a) { errors.push(`${r}: not in registry. Add assets only with the add-* scripts.`); continue; }
  if (a.sha256 !== sha256(readFileSync(p))) errors.push(`${r}: file changed since it was registered (sha256 mismatch). Re-add it with the script.`);
}
for (const a of reg.assets) {
  if (!existsSync(join(ROOT, a.path))) errors.push(`${a.path}: in registry but file is missing.`);
  const rule = allow.licenses[a.license];
  if (!rule) errors.push(`${a.path}: licence "${a.license}" is not allow-listed.`);
  else if (rule.credit && !a.credit) errors.push(`${a.path}: ${a.license} needs a credit line.`);
  const src = reg.sources[a.source];
  if (!src) errors.push(`${a.path}: source ${a.source} not registered.`);
  else if (!existsSync(join(ROOT, src.licenseFile))) errors.push(`${a.path}: licence file ${src.licenseFile} missing.`);
}
for (const d of walk(join(ROOT, 'assets', 'fonts')).filter((p) => p.endsWith('.woff2'))) {
  const lic = join(d, '..', 'LICENSE.txt');
  if (!existsSync(lic)) errors.push(`${rel(d)}: font folder has no LICENSE.txt (OFL requires it).`);
}

if (args.site) {
  const CDN = /(fonts\.googleapis\.com|fonts\.gstatic\.com|use\.typekit\.net|unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|api\.iconify\.design|code\.iconify\.design|21st\.dev|kit\.fontawesome\.com)/i;
  for (const p of walk(args.site).filter((f) => /\.(html?|css|js)$/i.test(f))) {
    readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
      const m = line.match(CDN);
      if (m) errors.push(`${p}:${i + 1}: loads from ${m[1]}. Self-host it via the design engine.`);
    });
  }
}

if (errors.length) {
  console.error(`✗ Licence check failed (${errors.length}):\n  - ` + errors.join('\n  - '));
  process.exit(1);
}
console.log(`✓ Licence check passed: ${reg.assets.length} assets, ${Object.keys(reg.sources).length} sources${args.site ? ', no CDN references in site' : ''}.`);
