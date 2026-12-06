#!/usr/bin/env node
// Vendor every family listed in fonts/pairings.json → vendor.families (Latin subset), via add-font.
// Packages must already be installed (npm i -D -E @fontsource/<id>); weights are intersected with the family's own.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, NM, fail, ok } from './lib.mjs';

const { vendor } = JSON.parse(readFileSync(join(ROOT, 'fonts', 'pairings.json'), 'utf8'));
for (const [id, spec] of Object.entries(vendor.families)) {
  let meta;
  try { meta = JSON.parse(readFileSync(join(NM, '@fontsource', id, 'metadata.json'), 'utf8')); }
  catch { fail(`@fontsource/${id} not installed. Run: npm i -D -E --ignore-scripts @fontsource/${id}`); }
  const weights = spec.weights.filter((w) => meta.weights.includes(w));
  if (!weights.length) fail(`${id}: none of ${spec.weights} available (has ${meta.weights})`);
  const styles = spec.italic && meta.styles.includes('italic') ? 'normal,italic' : 'normal';
  const r = spawnSync('node', [join(ROOT, 'scripts', 'add-font.mjs'), id, '--weights', weights.join(','), '--styles', styles, '--subsets', 'latin'], { encoding: 'utf8' });
  if (r.status !== 0) fail(`${id}: ${r.stderr || r.stdout}`);
  ok(`${meta.family} ${weights.join('/')}${styles.includes('italic') ? ' + italic' : ''}`);
}
