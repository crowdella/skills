#!/usr/bin/env node
// Copy the selected Open Props token files (tokens/open-props.json) from the pinned package into tokens/open-props/.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  ROOT, rel, sha256, ensureDir, today, readJSON, loadRegistry, saveRegistry, loadAllowlist, pkgInfo,
  registerSource, assertAllowed, upsertAsset, fail, ok,
} from './lib.mjs';

const { files } = readJSON(join(ROOT, 'tokens', 'open-props.json'));
const info = pkgInfo('open-props');
assertAllowed(info.license, loadAllowlist(), 'open-props');
const reg = loadRegistry();
registerSource(reg, info);
const out = join(ROOT, 'tokens', 'open-props');
ensureDir(out);
for (const f of files) {
  const src = join(info.dir, f);
  if (!existsSync(src)) fail(`open-props@${info.version} has no ${f}`);
  const text = `/* Open Props ${info.version} (MIT) - ${f} - see licenses/open-props.LICENSE.txt */\n` + readFileSync(src, 'utf8');
  writeFileSync(join(out, f), text);
  upsertAsset(reg, {
    path: rel(join(out, f)), type: 'tokens', family: 'open-props', source: info.name, version: info.version,
    license: info.license, sha256: sha256(Buffer.from(text)), credit: null, added: today(),
  });
  ok(`tokens/open-props/${f}`);
}
saveRegistry(reg);
