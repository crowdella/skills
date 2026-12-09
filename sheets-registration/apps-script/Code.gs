/**
 * Crowdella free event kit: registrations → your own Google Sheet.
 * Runs in YOUR Google account as an Apps Script web app. Crowdella never sees this data.
 * Setup: see SETUP.md. Licence: PolyForm Shield 1.0.0 (https://polyformproject.org/licenses/shield/1.0.0).
 * Required Notice: Copyright 2026 Manomay Informatics LLC (https://www.crowdella.com)
 */
var CONFIG = {
  SPREADSHEET_ID: 'REPLACE_WITH_SPREADSHEET_ID', // from the sheet's address: docs.google.com/spreadsheets/d/<THIS PART>/edit
  EVENT_ID: 'REPLACE_WITH_EVENT_ID',             // must match "id" in event.json; other ids are rejected
  REQUIRED: ['first_name', 'last_name', 'email'],
  SHEET_NAME: 'Registrations',                   // tab name; created on first registration if missing
  NOTIFY_EMAIL: '',                              // optional: email you on each registration (Gmail limit ~100/day)
  MAX_PER_MINUTE: 30,                            // flood guard across all visitors
  MIN_FILL_MS: 2500                              // forms submitted faster than this are asked to try again
};
var VERSION = '1.2.0';
var HEADERS = ['submitted_at', 'event_id', 'first_name', 'last_name', 'email', 'phone', 'company', 'job_title', 'department',
  'city', 'country', 'address', 'pin_code', 'language', 'consent', 'consent_text', 'partner_consent', 'partner_consent_text',
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'page', 'referrer'];
var FIELD_MAX = 300;

// Setup problems, with what the organiser should do. Attendees only ever see "Registration isn't available".
var SETUP_HELP = {
  setup_spreadsheet_id: 'Set CONFIG.SPREADSHEET_ID to the ID in your sheet\'s address (between /d/ and /edit), save, then Deploy > Manage deployments > Edit > New version.',
  setup_no_access: 'The script cannot open that spreadsheet. Check the ID, and that the Google account the web app runs as ("Execute as: Me") can edit the sheet.',
  setup_event_id: 'Set CONFIG.EVENT_ID to the "id" in your event.json, save, and deploy a new version.'
};

function SetupError_(code) { this.code = code; }

/** Opening the /exec URL in a browser runs this setup check. */
function doGet() {
  try {
    checkConfig_();
    var ss = spreadsheet_();
    return json_({ ok: true, service: 'crowdella-sheets-registration', version: VERSION, event: CONFIG.EVENT_ID,
      spreadsheet: ss.getName(), tab: CONFIG.SHEET_NAME, message: 'Setup looks good. Submit one test registration from your site, signed out of Google.' });
  } catch (err) {
    if (err instanceof SetupError_) return json_({ ok: false, error: err.code, fix: SETUP_HELP[err.code] });
    return json_({ ok: false, error: 'server', fix: String(err && err.message || err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (err) {
    return json_({ ok: false, error: 'busy' }); // temporary: attendee is asked to try again
  }
  try {
    var data;
    try { data = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ ok: false, error: 'bad_request' }); }

    if (data.website) return json_({ ok: true }); // honeypot filled: pretend success, store nothing
    if (typeof data.elapsed_ms === 'number' && data.elapsed_ms < CONFIG.MIN_FILL_MS) return json_({ ok: false, error: 'too_fast' });
    if (!underRateLimit_()) return json_({ ok: false, error: 'rate_limited' });

    checkConfig_();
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

    sheet.appendRow(HEADERS.map(function (h) {
      if (h === 'submitted_at') return new Date().toISOString();
      if (h === 'event_id') return CONFIG.EVENT_ID;
      if (h === 'email') return email;
      if (h === 'consent') return 'yes';
      return clean_(data[h]);
    }));

    if (CONFIG.NOTIFY_EMAIL) {
      try {
        MailApp.sendEmail(CONFIG.NOTIFY_EMAIL, 'New registration: ' + CONFIG.EVENT_ID,
          clean_(data.first_name) + ' ' + clean_(data.last_name) + ' <' + email + '>');
      } catch (err) { /* a failed notification must not lose the registration */ }
    }
    return json_({ ok: true });
  } catch (err) {
    if (err instanceof SetupError_) return json_({ ok: false, error: 'unavailable', reason: err.code });
    return json_({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}

function checkConfig_() {
  if (!CONFIG.SPREADSHEET_ID || /REPLACE/.test(CONFIG.SPREADSHEET_ID)) throw new SetupError_('setup_spreadsheet_id');
  if (!CONFIG.EVENT_ID || /REPLACE/.test(CONFIG.EVENT_ID)) throw new SetupError_('setup_event_id');
}

// A web app has no "active" spreadsheet, so open it by ID.
function spreadsheet_() {
  try {
    return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  } catch (err) {
    throw new SetupError_('setup_no_access');
  }
}

function sheet_() {
  var ss = spreadsheet_();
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

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
