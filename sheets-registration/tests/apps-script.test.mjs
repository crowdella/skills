// Runs Code.gs in a Node VM with fake Google services (SpreadsheetApp, LockService, CacheService,
// ContentService, MailApp, UrlFetchApp) and checks every path of doPost.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'apps-script', 'Code.gs'), 'utf8');

function makeEnv({ eventId = 'evt-1', turnstile } = {}) {
  const rows = []; const cache = new Map(); const mails = [];
  const sheet = {
    getLastRow: () => rows.length, appendRow: (r) => rows.push(r), setFrozenRows() {},
    getRange: (r, c, n) => ({ getValues: () => rows.slice(r - 1, r - 1 + n).map((row) => [row[c - 1]]) }),
  };
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => (ctx.__created ? sheet : null), insertSheet: () => { ctx.__created = true; return sheet; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ body: s, setMimeType() { return this; } }) },
    MailApp: { sendEmail: (...a) => mails.push(a) },
    UrlFetchApp: { fetch: (_u, o) => ({ getContentText: () => JSON.stringify({ success: o.payload.response === 'good' }) }) },
    Date, JSON, Math, Number, String,
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  vm.runInContext(`CONFIG.EVENT_ID = ${JSON.stringify(eventId)}; ${turnstile ? `CONFIG.TURNSTILE_SECRET='s';` : ''}`, ctx);
  const post = (data) => JSON.parse(ctx.doPost({ postData: { contents: typeof data === 'string' ? data : JSON.stringify(data) } }).body);
  return { ctx, rows, mails, post, setConfig: (js) => vm.runInContext(js, ctx) };
}

const good = { event_id: 'evt-1', first_name: 'Aiko', last_name: 'Tanaka', email: 'Aiko@Example.com', company: '=HYPERLINK("http://x")', consent: true, consent_text: 'I agree', language: 'ja', utm_source: 'linkedin', elapsed_ms: 9000 };
let failed = 0;
const t = (name, fn) => { try { fn(); console.log(`PASS  ${name}`); } catch (e) { failed++; console.log(`FAIL  ${name}\n      ${e.message}`); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || ''} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };

t('doGet health check', () => { const env = makeEnv(); eq(JSON.parse(env.ctx.doGet().body).ok, true); });
t('valid registration is stored with headers', () => {
  const env = makeEnv(); eq(env.post(good), { ok: true });
  eq(env.rows.length, 2); eq(env.rows[0][0], 'submitted_at');
  const r = env.rows[1]; const H = env.rows[0];
  eq(r[H.indexOf('email')], 'aiko@example.com', 'email lower-cased');
  eq(r[H.indexOf('consent')], 'yes'); eq(r[H.indexOf('utm_source')], 'linkedin'); eq(r[H.indexOf('language')], 'ja');
});
t('formula injection is neutralised', () => { const env = makeEnv(); env.post(good); eq(env.rows[1][env.rows[0].indexOf('company')].startsWith("'="), true); });
t('duplicate email for same event is rejected', () => { const env = makeEnv(); env.post(good); eq(env.post({ ...good, email: 'aiko@example.COM' }).error, 'already_registered'); eq(env.rows.length, 2); });
t('honeypot pretends success but stores nothing', () => { const env = makeEnv(); eq(env.post({ ...good, website: 'spam.biz' }), { ok: true }); eq(env.rows.length, 0); });
t('too-fast submission rejected', () => { const env = makeEnv(); eq(env.post({ ...good, elapsed_ms: 400 }).error, 'too_fast'); });
t('wrong event id rejected', () => { const env = makeEnv(); eq(env.post({ ...good, event_id: 'other' }).error, 'unknown_event'); });
t('missing required field rejected', () => { const env = makeEnv(); eq(env.post({ ...good, last_name: ' ' }), { ok: false, error: 'missing_field', field: 'last_name' }); });
t('invalid email rejected', () => { const env = makeEnv(); eq(env.post({ ...good, email: 'nope@' }).error, 'invalid_email'); });
t('consent must be explicitly true', () => { const env = makeEnv(); eq(env.post({ ...good, consent: 'on' }).error, 'consent_required'); });
t('malformed JSON handled', () => { const env = makeEnv(); eq(env.post('{not json').error, 'bad_request'); });
t('flood guard after MAX_PER_MINUTE', () => {
  const env = makeEnv(); env.setConfig('CONFIG.MAX_PER_MINUTE = 2;');
  env.post({ ...good, email: 'a@b.co' }); env.post({ ...good, email: 'c@d.co' });
  eq(env.post({ ...good, email: 'e@f.co' }).error, 'rate_limited');
});
t('optional organiser email notification', () => { const env = makeEnv(); env.setConfig("CONFIG.NOTIFY_EMAIL='me@x.co';"); env.post(good); eq(env.mails.length, 1); });
t('Turnstile enforced when configured', () => {
  const env = makeEnv({ turnstile: true });
  eq(env.post({ ...good, turnstile_token: 'bad' }).error, 'bot_check_failed');
  eq(env.post({ ...good, turnstile_token: 'good' }), { ok: true });
});
process.exit(failed ? 1 : 0);
