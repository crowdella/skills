#!/usr/bin/env node
// Crowdella free event kit: write a ready-to-paste Apps Script (Code.gs) for one event, filled in from event.json.
// The organiser only pastes it into their sheet's Apps Script editor, saves and deploys. Nothing to edit by hand.
// Usage: node scripts/make-script.mjs <event.json> --sheet <Google Sheet link or ID> [--notify you@example.org] [--out Code.gs]
// Licence: PolyForm Shield 1.0.0 (https://polyformproject.org/licenses/shield/1.0.0). Required Notice: Copyright 2026 Manomay Informatics LLC (https://www.crowdella.com)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const die = (m) => { console.error(`✗ ${m}`); process.exit(1); };
const argv = process.argv.slice(2);
const opt = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
const file = argv.find((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--'));
if (!file) die('Usage: make-script.mjs <event.json> --sheet <Google Sheet link or ID> [--notify email] [--out Code.gs]');

let ev;
try { ev = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { die(`can't read ${file}: ${e.message}`); }
if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(ev.id || '')) die('event.json needs a valid "id" (it must match the site build)');

// The sheet: a full link (docs.google.com/spreadsheets/d/<ID>/edit…) or the bare ID.
const sheetArg = (opt('--sheet') || '').trim();
const fromUrl = sheetArg.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/);
const sheetId = fromUrl ? fromUrl[1] : sheetArg;
if (!/^[A-Za-z0-9_-]{20,}$/.test(sheetId)) die('--sheet must be the Google Sheet link (from the address bar) or its ID, the part between /d/ and /edit');

const notify = (opt('--notify') || '').trim();
if (notify && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(notify)) die('--notify must be an email address');

// Required fields: the same rule as the site build, so the sheet refuses exactly what the form requires.
const configPath = join(HERE, '..', '..', 'event-site-lite', 'config.json');
const rf = existsSync(configPath) ? JSON.parse(readFileSync(configPath, 'utf8')).registrationFields : { alwaysRequired: ['first_name', 'last_name', 'email'], default: ['first_name', 'last_name', 'email'], defaultRequired: [] };
const reg = ev.registration || {};
const fields = reg.fields || rf.default;
const required = new Set([...rf.alwaysRequired, ...(reg.required ?? (reg.fields ? [] : rf.defaultRequired))]);
const req = fields.filter((f) => required.has(f));

const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
let code = readFileSync(join(HERE, '..', 'apps-script', 'Code.gs'), 'utf8');
const set = (re, value, label) => { if (!re.test(code)) die(`template changed: can't find ${label} in apps-script/Code.gs`); code = code.replace(re, value); };
set(/SPREADSHEET_ID: '[^']*',/, `SPREADSHEET_ID: ${q(sheetId)},`, 'SPREADSHEET_ID');
set(/EVENT_ID: '[^']*',/, `EVENT_ID: ${q(ev.id)},`, 'EVENT_ID');
set(/REQUIRED: \[[^\]]*\],/, `REQUIRED: [${req.map(q).join(', ')}],`, 'REQUIRED');
set(/NOTIFY_EMAIL: '[^']*',/, `NOTIFY_EMAIL: ${q(notify)},`, 'NOTIFY_EMAIL');
code = code.replace(/^\/\*\*\n/, `/**\n * Filled in for "${String(ev.name || ev.id).replace(/\*\//g, '')}" (${ev.id}). Paste all of it into Extensions → Apps Script, save, deploy. Nothing to edit.\n`);

const out = resolve(opt('--out') || `Code-${ev.id}.gs`);
writeFileSync(out, code);
console.log(`✓ Apps Script ready: ${out}`);
console.log(`  Sheet ${sheetId} · event ${ev.id} · required ${req.join(', ')}${notify ? ` · notifies ${notify}` : ''}`);
console.log('  Next: open the sheet → Extensions → Apps Script → select all, delete, paste this file → Save → Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone) → Authorize → copy the /exec URL.');
