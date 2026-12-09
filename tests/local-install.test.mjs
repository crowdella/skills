#!/usr/bin/env node
// Clean-install check for the README's ZIP / local-install fallback: copy only the four skill folders
// (no node_modules, no git, no build output) into a fresh "skills" directory, as a user would after
// unzipping, then build both shipped examples from there.
import { cpSync, mkdtempSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
process.env.CROWDELLA_KIT_EXAMPLES = '1'; // the kit's own examples use example.com links; real builds refuse them

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS = ['calendar-file', 'design-engine', 'event-site-lite', 'sheets-registration'];
const dest = join(mkdtempSync(join(tmpdir(), 'clean-install-')), 'skills');
for (const s of SKILLS) cpSync(join(REPO, s), join(dest, s), { recursive: true, filter: (p) => !/[\\/](node_modules|\.git)([\\/]|$)/.test(p) });
let failed = 0;
const t = (name, fn) => { try { fn(); console.log(`PASS  ${name}`); } catch (e) { failed++; console.log(`FAIL  ${name}\n      ${e.message}`); } };
t('copied skills contain no node_modules', () => { if (existsSync(join(dest, 'design-engine', 'node_modules'))) throw new Error('node_modules copied'); });
for (const [ex, files] of [['summit-en.json', ['index.html', 'agenda.html', 'thank-you.html', 'event.ics']], ['webinar-ja.json', ['index.html', 'event.ics']]]) {
  t(`clean install builds ${ex}`, () => {
    const out = join(dest, '..', 'sites', ex.replace('.json', ''));
    const r = spawnSync('node', [join(dest, 'event-site-lite', 'scripts', 'build.mjs'), join(dest, 'event-site-lite', 'examples', ex), '--out', out], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(r.stdout + r.stderr);
    for (const f of files) if (!existsSync(join(out, f))) throw new Error(`missing ${f} (have ${readdirSync(out)})`);
  });
}
process.exit(failed ? 1 : 0);
