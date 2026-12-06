/**
 * Crowdella free event kit: registrations → your own Google Sheet.
 * Runs in YOUR Google account as an Apps Script web app. Crowdella never sees this data.
 * Setup: see SETUP.md. Licence: Apache-2.0 (Manomay Informatics LLC).
 */
var CONFIG = {
  EVENT_ID: 'REPLACE_WITH_EVENT_ID',        // must match "id" in event.json; other ids are rejected
  REQUIRED: ['first_name', 'last_name', 'email'],
  SHEET_NAME: 'Registrations',
  NOTIFY_EMAIL: '',                          // optional: email you on each registration (Gmail limit ~100/day)
  TURNSTILE_SECRET: '',                      // optional: Cloudflare Turnstile secret key for bot checks
  MAX_PER_MINUTE: 30,                        // simple flood guard across all visitors
  MIN_FILL_MS: 2500                          // forms submitted faster than this are treated as bots
};
var VERSION = '1.0.0';
var HEADERS = ['submitted_at', 'event_id', 'first_name', 'last_name', 'email', 'company', 'job_title', 'phone', 'country',
  'language', 'consent', 'consent_text', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'page', 'referrer'];
var FIELD_MAX = 300;

function doGet() {
  return json_({ ok: true, service: 'crowdella-sheets-registration', version: VERSION, event: CONFIG.EVENT_ID });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (err) {
    return json_({ ok: false, error: 'busy' });
  }
  try {
    var data;
    try { data = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ ok: false, error: 'bad_request' }); }

    // Bots: honeypot field filled → pretend success, store nothing.
    if (data.website) return json_({ ok: true });
    if (typeof data.elapsed_ms === 'number' && data.elapsed_ms < CONFIG.MIN_FILL_MS) return json_({ ok: false, error: 'too_fast' });
    if (!underRateLimit_()) return json_({ ok: false, error: 'rate_limited' });
    if (CONFIG.TURNSTILE_SECRET && !turnstileOk_(data.turnstile_token)) return json_({ ok: false, error: 'bot_check_failed' });

    if (data.event_id !== CONFIG.EVENT_ID) return json_({ ok: false, error: 'unknown_event' });
    for (var i = 0; i < CONFIG.REQUIRED.length; i++) {
      var f = CONFIG.REQUIRED[i];
      if (!data[f] || !String(data[f]).trim()) return json_({ ok: false, error: 'missing_field', field: f });
    }
    var email = String(data.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json_({ ok: false, error: 'invalid_email', field: 'email' });
    if (data.consent !== true) return json_({ ok: false, error: 'consent_required', field: 'consent' });

    var sheet = sheet_();
    if (isDuplicate_(sheet, email)) return json_({ ok: false, error: 'already_registered' });

    var row = HEADERS.map(function (h) {
      if (h === 'submitted_at') return new Date().toISOString();
      if (h === 'event_id') return CONFIG.EVENT_ID;
      if (h === 'email') return email;
      if (h === 'consent') return 'yes';
      return clean_(data[h]);
    });
    sheet.appendRow(row);

    if (CONFIG.NOTIFY_EMAIL) {
      try {
        MailApp.sendEmail(CONFIG.NOTIFY_EMAIL, 'New registration: ' + CONFIG.EVENT_ID,
          clean_(data.first_name) + ' ' + clean_(data.last_name) + ' <' + email + '>');
      } catch (err) { /* notification failure must not lose the registration */ }
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(CONFIG.SHEET_NAME) || ss.insertSheet(CONFIG.SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
  }
  return sh;
}

function isDuplicate_(sheet, email) {
  var last = sheet.getLastRow();
  if (last < 2) return false;
  var col = HEADERS.indexOf('email') + 1;
  var values = sheet.getRange(2, col, last - 1, 1).getValues();
  for (var i = 0; i < values.length; i++) if (String(values[i][0]).toLowerCase() === email) return true;
  return false;
}

// Spreadsheet formula injection: values starting with = + - @ would run as formulas. Prefix with '.
function clean_(v) {
  if (v === undefined || v === null) return '';
  var s = String(v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, FIELD_MAX);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function underRateLimit_() {
  var cache = CacheService.getScriptCache();
  var key = 'rl_' + Math.floor(Date.now() / 60000);
  var n = Number(cache.get(key) || 0) + 1;
  cache.put(key, String(n), 120);
  return n <= CONFIG.MAX_PER_MINUTE;
}

function turnstileOk_(token) {
  if (!token) return false;
  var res = UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'post', payload: { secret: CONFIG.TURNSTILE_SECRET, response: token }, muteHttpExceptions: true
  });
  try { return JSON.parse(res.getContentText()).success === true; } catch (err) { return false; }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
