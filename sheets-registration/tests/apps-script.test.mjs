// Runs Code.gs in a Node VM with fakes that behave like a deployed web app: there is no active spreadsheet
// (getActiveSpreadsheet returns null), the sheet must be opened by ID, and openById throws for unknown or
// inaccessible IDs, as Apps Script does.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'apps-script', 'Code.gs'), 'utf8');
const SHEET_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789';

function makeEnv({ spreadsheetId = SHEET_ID, eventId = 'evt-1', accessible = [SHEET_ID] } = {}) {
  const rows = []; const cache = new Map(); const mails = []; let tab = null; const opened = [];
  const sheet = {
    getLastRow: () => rows.length, appendRow: (r) => rows.push(r), setFrozenRows() {},
    getRange: (r, c, n) => ({ getValues: () => rows.slice(r - 1, r - 1 + n).map((row) => [row[c - 1]]) }),
  };
  const ss = { getName: () => 'Summit 2027 registrations', getSheetByName: (n) => (tab === n ? sheet : null), insertSheet: (n) => { tab = n; return sheet; } };
  const ctx = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => null, // deployed web app: no container spreadsheet
      openById: (id) => { opened.push(id); if (!accessible.includes(id)) throw new Error(`Exception: You do not have permission to access the requested document.`); return ss; },
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ body: s, setMimeType() { return this; } }) },
    MailApp: { sendEmail: (...a) => mails.push(a) },
    Date, JSON, Math, Number, String, Error,
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  vm.runInContext(`CONFIG.SPREADSHEET_ID = ${JSON.stringify(spreadsheetId)}; CONFIG.EVENT_ID = ${JSON.stringify(eventId)};`, ctx);
  const post = (data) => JSON.parse(ctx.doPost({ postData: { contents: typeof data === 'string' ? data : JSON.stringify(data) } }).body);
  const get = () => JSON.parse(ctx.doGet().body);
  return { ctx, rows, mails, opened, post, get, setConfig: (js) => vm.runInContext(js, ctx) };
}

const good = { event_id: 'evt-1', first_name: 'Aiko', last_name: 'Tanaka', email: 'Aiko@Example.com', company: '=HYPERLINK("http://x")', consent: true, consent_text: 'I agree', language: 'ja', utm_source: 'linkedin', elapsed_ms: 9000 };
let failed = 0;
const t = (name, fn) => { try { fn(); console.log(`PASS  ${name}`); } catch (e) { failed++; console.log(`FAIL  ${name}\n      ${e.message}`); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || ''} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };

t('setup check: OK when the spreadsheet opens by ID', () => { const env = makeEnv(); const r = env.get(); eq([r.ok, r.spreadsheet, r.event], [true, 'Summit 2027 registrations', 'evt-1']); eq(env.opened, [SHEET_ID]); });
t('setup check: missing spreadsheet ID explains the fix', () => { const r = makeEnv({ spreadsheetId: 'REPLACE_WITH_SPREADSHEET_ID' }).get(); eq([r.ok, r.error], [false, 'setup_spreadsheet_id']); eq(/between \/d\/ and \/edit/.test(r.fix), true, 'fix text'); });
t('setup check: wrong or inaccessible ID explains the fix', () => { const r = makeEnv({ spreadsheetId: 'wrong-id' }).get(); eq([r.ok, r.error], [false, 'setup_no_access']); });
t('setup check: event id not set', () => { const r = makeEnv({ eventId: 'REPLACE_WITH_EVENT_ID' }).get(); eq(r.error, 'setup_event_id'); });
t('valid registration (signed-out visitor, no Google session needed) creates exactly one row plus headers', () => {
  const env = makeEnv(); eq(env.post(good), { ok: true });
  eq(env.rows.length, 2); eq(env.rows[0][0], 'submitted_at');
  const r = env.rows[1]; const H = env.rows[0];
  eq(r[H.indexOf('email')], 'aiko@example.com', 'email lower-cased');
  eq(r[H.indexOf('consent')], 'yes'); eq(r[H.indexOf('utm_source')], 'linkedin'); eq(r[H.indexOf('language')], 'ja');
});
t('B2B fields and optional partner consent land in their own columns', () => {
  const env = makeEnv(); eq(env.post({ ...good, phone: '9876543210', department: 'IT', city: 'Pune', pin_code: '411001', address: 'Baner Road', partner_consent: 'no', partner_consent_text: 'Share my details with partners' }).ok, true);
  const H = env.rows[0], r = env.rows[1], v = (k) => r[H.indexOf(k)];
  eq([v('phone'), v('department'), v('city'), v('pin_code'), v('address'), v('partner_consent'), v('partner_consent_text')], ['9876543210', 'IT', 'Pune', '411001', 'Baner Road', 'no', 'Share my details with partners']);
});
t('the sheet is opened by ID, never via getActiveSpreadsheet', () => { const env = makeEnv(); env.post(good); eq(env.opened.every((id) => id === SHEET_ID) && env.opened.length > 0, true); });
t('registration with a broken spreadsheet setup: attendee gets "unavailable", nothing lost silently', () => { const env = makeEnv({ spreadsheetId: 'wrong-id' }); eq(env.post(good), { ok: false, error: 'unavailable', reason: 'setup_no_access' }); });
t('formula injection is neutralised', () => { const env = makeEnv(); env.post(good); eq(env.rows[1][env.rows[0].indexOf('company')].startsWith("'="), true); });
t('duplicate email for same event is rejected (any case)', () => { const env = makeEnv(); env.post(good); eq(env.post({ ...good, email: 'aiko@example.COM' }).error, 'already_registered'); eq(env.rows.length, 2); });
t('double submit of the same form stores one row', () => { const env = makeEnv(); env.post(good); env.post(good); eq(env.rows.length, 2); });
t('honeypot pretends success but stores nothing', () => { const env = makeEnv(); eq(env.post({ ...good, website: 'spam.biz' }), { ok: true }); eq(env.rows.length, 0); });
t('too-fast submission asks to retry; a later retry succeeds', () => { const env = makeEnv(); eq(env.post({ ...good, elapsed_ms: 400 }).error, 'too_fast'); eq(env.post({ ...good, elapsed_ms: 4000 }), { ok: true }); });
t('wrong event id rejected', () => { const env = makeEnv(); eq(env.post({ ...good, event_id: 'other' }).error, 'unknown_event'); });
t('missing required field rejected', () => { const env = makeEnv(); eq(env.post({ ...good, last_name: ' ' }), { ok: false, error: 'missing_field', field: 'last_name' }); });
t('invalid email rejected', () => { const env = makeEnv(); eq(env.post({ ...good, email: 'nope@' }).error, 'invalid_email'); });
t('consent must be explicitly true', () => { const env = makeEnv(); eq(env.post({ ...good, consent: 'on' }).error, 'consent_required'); });
t('malformed JSON handled', () => { const env = makeEnv(); eq(env.post('{not json').error, 'bad_request'); });
t('flood guard after MAX_PER_MINUTE returns rate_limited', () => {
  const env = makeEnv(); env.setConfig('CONFIG.MAX_PER_MINUTE = 2;');
  env.post({ ...good, email: 'a@b.co' }); env.post({ ...good, email: 'c@d.co' });
  eq(env.post({ ...good, email: 'e@f.co' }).error, 'rate_limited');
});
t('lock timeout returns busy (temporary)', () => {
  const env = makeEnv(); env.setConfig("LockService = { getScriptLock: function () { return { waitLock: function () { throw new Error('timeout'); }, releaseLock: function () {} }; } };");
  eq(env.post(good).error, 'busy');
});
t('optional organiser email notification', () => { const env = makeEnv(); env.setConfig("CONFIG.NOTIFY_EMAIL='me@x.co';"); env.post(good); eq(env.mails.length, 1); });
t('no Turnstile code ships in this release', () => { eq(/turnstile/i.test(code), false); });
process.exit(failed ? 1 : 0);
