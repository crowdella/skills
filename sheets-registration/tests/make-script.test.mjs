// make-script: writes a ready-to-paste Code.gs filled in from event.json and the sheet link.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, '..', 'scripts', 'make-script.mjs');
const tmp = mkdtempSync(join(tmpdir(), 'mk-'));
let failed = 0;
const t = (name, fn) => { try { fn(); console.log(`PASS  ${name}`); } catch (e) { failed++; console.log(`FAIL  ${name}\n      ${e.message}`); } };
const expect = (c, m) => { if (!c) throw new Error(m); };
const run = (args) => spawnSync('node', [SCRIPT, ...args], { encoding: 'utf8' });
const ID = '1KX11MtXzZ3-YWNZ2C9i17An702ce9O5AVUj8PkHP34w';
const ev = join(tmp, 'event.json');
writeFileSync(ev, JSON.stringify({ id: 'summit-2027', name: 'Summit 2027', registration: { mode: 'sheets', fields: ['first_name', 'last_name', 'email', 'phone', 'company', 'city'], required: ['phone', 'company'] } }));

t('fills sheet ID (from a full link), event id, required fields and notify email; result is valid JavaScript', () => {
  const out = join(tmp, 'a.gs');
  const r = run([ev, '--sheet', `https://docs.google.com/spreadsheets/d/${ID}/edit?gid=0#gid=0`, '--notify', 'me@org.test', '--out', out]);
  expect(r.status === 0, r.stderr);
  const code = readFileSync(out, 'utf8');
  expect(code.includes(`SPREADSHEET_ID: '${ID}'`) && code.includes("EVENT_ID: 'summit-2027'") && code.includes("NOTIFY_EMAIL: 'me@org.test'"), 'values');
  expect(code.includes("REQUIRED: ['first_name', 'last_name', 'email', 'phone', 'company']"), 'required: always-required plus the event\'s, in form order');
  expect(!/REPLACE_WITH/.test(code), 'no placeholders left');
  new vm.Script(code); // parses
});
t('bare sheet ID works; no --notify leaves notifications off', () => {
  const out = join(tmp, 'b.gs'); expect(run([ev, '--sheet', ID, '--out', out]).status === 0, 'run');
  const code = readFileSync(out, 'utf8'); expect(code.includes(`SPREADSHEET_ID: '${ID}'`) && code.includes("NOTIFY_EMAIL: ''"), 'values');
});
t('bad sheet link and bad email are refused with a plain message', () => {
  let r = run([ev, '--sheet', 'https://example.com/not-a-sheet']); expect(r.status === 1 && /Google Sheet link/.test(r.stderr), r.stderr);
  r = run([ev, '--sheet', ID, '--notify', 'nope']); expect(r.status === 1 && /email address/.test(r.stderr), r.stderr);
});
process.exit(failed ? 1 : 0);
