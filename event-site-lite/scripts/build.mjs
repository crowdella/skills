#!/usr/bin/env node
// event-site-lite: event.json → a static event website (up to 6 pages) or landing page, ready to upload anywhere.
// Usage: node scripts/build.mjs <event.json> [--out site] [--preview]
//
// Safety: the output folder must be empty, missing, or a folder this builder created for the same event.
// The site is built and checked in a staging folder next to it; the previous build is replaced only after
// every check passes, so a failed rebuild never leaves a broken or half-written site.
// Needs the sibling skills from crowdella/skills: design-engine, calendar-file, sheets-registration.
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, readdirSync, rmSync, statSync, renameSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRenderer } from './template.mjs';

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS = resolve(SKILL, '..');
const ENGINE = process.env.CROWDELLA_DESIGN_ENGINE || join(SKILLS, 'design-engine');
const CAL = join(SKILLS, 'calendar-file');
const SHEETS = join(SKILLS, 'sheets-registration');
const config = JSON.parse(readFileSync(join(SKILL, 'config.json'), 'utf8'));
const MARKER = '.crowdella-event.json';

let STAGE = null; // removed on any failure (see exit handler)
process.on('exit', () => { if (STAGE && existsSync(STAGE)) rmSync(STAGE, { recursive: true, force: true }); });
const die = (m) => { console.error(`✗ ${m}`); process.exit(1); };
const warn = (m) => console.warn(`! ${m}`);
const ok = (m) => console.log(`✓ ${m}`);
for (const [n, d] of [['design-engine', ENGINE], ['calendar-file', CAL], ['sheets-registration', SHEETS]])
  if (!existsSync(d)) die(`Missing sibling skill "${n}" (${d}). Install all four skills together (see README).`);
const { buildIcs, widgetHtml } = await import(pathToFileURL(join(CAL, 'scripts', 'ics.mjs')).href);
const { PALETTES, isDull, vivid } = await import(pathToFileURL(join(ENGINE, 'tokens', 'colour.mjs')).href);

// ---------- args + event ----------
const argv = process.argv.slice(2);
const file = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--out');
if (!file) die('Usage: build.mjs <event.json> [--out site] [--preview]');
const OUT = resolve(argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : 'site');
const BASE = dirname(resolve(file));
let ev;
try { ev = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { die(`Cannot read ${file}: ${e.message}`); }
// A recipe sets defaults for the kind of event; anything in event.json wins.
const recipe = ev.recipe ? config.recipes[ev.recipe] : null;
if (ev.recipe && !recipe) die(`recipe "${ev.recipe}" is not one of: ${Object.keys(config.recipes).join(', ')}`);
if (recipe) { ev.format ??= recipe.format; ev.design = { ...(recipe.hero && { hero: recipe.hero }), ...(recipe.speakers && { speakers: recipe.speakers }), ...(ev.design || {}) }; ev.registration = { placement: recipe.placement, ...(ev.registration || {}) }; }
const reg = ev.registration || {};

// ---------- dates: explicit zone, offset-bearing timestamps, offsets must match the zone ----------
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?([+-]\d{2}:\d{2}|Z)$/;
const validTz = (tz) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return typeof tz === 'string' && tz.includes('/') || tz === 'UTC'; } catch { return false; } };
const zoneOffset = (tz, d) => { // minutes east of UTC for zone tz at instant d
  const name = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(d).find((p) => p.type === 'timeZoneName').value; // "GMT+05:30" | "GMT"
  const m = name.match(/GMT([+-])(\d{2}):?(\d{2})?/); return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0)) : 0;
};
const givenOffset = (s) => { if (s.endsWith('Z')) return null; const m = s.match(/([+-])(\d{2}):(\d{2})$/); return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])); };
const fmtOffset = (min) => `${min < 0 ? '-' : '+'}${String(Math.floor(Math.abs(min) / 60)).padStart(2, '0')}:${String(Math.abs(min) % 60).padStart(2, '0')}`;
const localIso = (d, tz) => { // the same instant written in zone tz, e.g. 2027-03-04T18:30:00+05:30
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${fmtOffset(zoneOffset(tz, d))}`;
};

const errors = [];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const need = (cond, msg) => { if (!cond) errors.push(msg); };
function checkTime(label, value, tz) {
  if (typeof value !== 'string' || !ISO.test(value)) { errors.push(`${label} "${value ?? ''}" must be ISO 8601 with a UTC offset, e.g. 2027-03-04T09:00:00+08:00`); return null; }
  const d = new Date(value);
  if (isNaN(d)) { errors.push(`${label} "${value}" is not a real date`); return null; }
  const given = givenOffset(value);
  if (tz && validTz(tz) && given !== null && given !== zoneOffset(tz, d))
    errors.push(`${label} "${value}" has offset ${fmtOffset(given)}, but ${tz} is ${fmtOffset(zoneOffset(tz, d))} at that moment (daylight saving?). That instant is ${localIso(d, tz)} in ${tz}; fix the time or the offset.`);
  return d;
}
need(/^[a-z0-9][a-z0-9-]{2,60}$/.test(ev.id || ''), 'id: 3–60 lowercase letters, digits or dashes (e.g. "summit-2027")');
need(ev.name, 'name is required');
need(['webinar', 'in_person', 'hybrid'].includes(ev.type), 'type must be webinar, in_person or hybrid');
need(['site', 'landing'].includes(ev.format), 'format must be "site" (up to 6 pages) or "landing" (one page)');
const lang = ev.lang || 'en';
const stringsFile = join(ENGINE, 'i18n', `${lang}.json`);
need(existsSync(stringsFile), `lang "${lang}" not supported (have: ${readdirSync(join(ENGINE, 'i18n')).map((f) => f.replace('.json', '')).join(', ')})`);
const tz = ev.timezone;
need(validTz(tz), `timezone "${tz ?? ''}" must be an IANA time zone name such as "Asia/Tokyo" or "America/New_York" (not an abbreviation or offset)`);
const start = checkTime('start', ev.start, tz), end = checkTime('end', ev.end, tz);
if (start && end) need(end > start, `end (${ev.end}) must be after start (${ev.start})`);
(ev.agenda || []).forEach((a, i) => {
  const label = `agenda[${i}]${a.title ? ` "${a.title}"` : ''}`;
  const s = checkTime(`${label} start`, a.start, tz), e = checkTime(`${label} end`, a.end, tz);
  if (s && e) { need(e > s, `${label}: end must be after start`); if (start && end && (s < start || e > end)) warn(`${label} falls outside the event's start and end`); }
});
need(ev.organiser?.name, 'organiser.name is required');
need(ev.type === 'webinar' || ev.venue?.name, 'venue.name is required for in-person and hybrid events');
need(ev.type === 'in_person' || ev.online?.platform, 'online.platform is required for webinars and hybrid events (e.g. "Zoom")');
for (const [slot, allowed] of Object.entries(config.variants)) {
  const v = ev.design?.[slot];
  if (v && !allowed.includes(v)) errors.push(`design.${slot} "${v}" is not in the free kit (free: ${allowed.join(', ')}${config.premium[slot] ? `; with Crowdella: ${config.premium[slot].join(', ')}` : ''})`);
}
for (const s of ev.premium || []) errors.push(`"${s}" is a Crowdella feature, not part of the free kit`);

// ---------- registration route ----------
const mode = reg.mode;
need(mode === undefined || ['sheets', 'email', 'external'].includes(mode), 'registration.mode must be "sheets" (built-in form → your Google Sheet), "email" (built-in form → your inbox, via Web3Forms) or "external" (link to your Zoom, Teams, Google Forms, Microsoft Forms or other registration page)');
const isLocal = (u) => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u);
// Privacy notice and terms: the organiser's own https page, or "site" to generate a starting-point page on this site (English only for now).
const LEGAL_SITE = 'site';
for (const k of ['privacyUrl', 'termsUrl']) {
  const v = reg[k];
  if (v === undefined || v === '') continue;
  if (v === 'none') continue; // organiser's explicit choice to publish without this page
  if (v === LEGAL_SITE) {
    need(lang === 'en', `registration.${k}: "site" generates an English page; for a ${lang} site, link your own page (https://…)`);
    need(EMAIL_RE.test(ev.organiser?.email || ''), `registration.${k}: "site" needs organiser.email (where attendees can ask about their details)`);
  } else need(/^https:\/\/[^\s]+$/.test(v), `registration.${k} must be your page's https address, or "site" to generate one on this site, or "none" to publish without one (organiser's choice)`);
}
let regState = 'inactive';
if (mode === 'external') {
  need(/^https:\/\/[^\s]+$/.test(reg.externalUrl || ''), 'registration.externalUrl must be the https address of your registration page');
  regState = 'external';
} else if (mode === 'sheets') {
  const ep = reg.endpoint || '';
  if (ep) {
    need(/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(ep) || isLocal(ep), 'registration.endpoint must be the Apps Script Web app URL ending in /exec (see sheets-registration/SETUP.md)');
    if (isLocal(ep)) warn('registration.endpoint points at localhost: fine for testing, not for publishing');
    regState = 'sheets';
  }
} else if (mode === 'email') {
  // Web3Forms: free form-to-email service. The access key is sent to the organiser's inbox at web3forms.com and only ever emails that address.
  const key = reg.accessKey || '';
  if (key) { need(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key), 'registration.accessKey must be the Web3Forms access key emailed to you (looks like 1a2b3c4d-....); get one free at web3forms.com'); regState = 'email'; }
}
// No privacy link yet: allowed while building (organisers often add it later), but only as a preview; publishing needs one.
const missingPrivacy = ['sheets', 'email'].includes(mode) && !reg.privacyUrl;
const noPrivacy = reg.privacyUrl === 'none';
const legalUrl = (u) => (u && u !== 'none' ? u : '');
let hasLiveForm = ['sheets', 'email'].includes(regState);
const fields = reg.fields || config.registrationFields.default;
for (const f of fields) need(config.registrationFields.allowed.includes(f), `registration.fields: "${f}" not available (allowed: ${config.registrationFields.allowed.join(', ')})`);
for (const f of config.registrationFields.alwaysRequired) need(fields.includes(f), `registration.fields must include ${f}`);
const L = config.limits;
const status = reg.status || 'open';
need(['open', 'closed'].includes(status), 'registration.status must be "open" or "closed"');
if (status === 'closed') { regState = 'closed'; hasLiveForm = false; }
const fieldLabels = reg.labels || {};
for (const [k, v] of Object.entries(fieldLabels)) need(fields.includes(k) && typeof v === 'string' && v.length <= 40, `registration.labels.${k} must name a field in registration.fields and be up to 40 characters`);
need(reg.partnerConsent === undefined || (typeof reg.partnerConsent === 'string' && reg.partnerConsent.length <= 600), 'registration.partnerConsent must be plain text up to 600 characters (an optional checkbox, e.g. sharing details with co-hosts)');
const list = (v, max, name) => { if (v === undefined) return; need(Array.isArray(v) && v.length <= max, `${name}: up to ${max} items in the free kit`); };
list(ev.partners, L.partners, 'partners'); list(ev.navLinks, L.navLinks, 'navLinks');
list(ev.takeaways?.items ?? ev.takeaways, L.takeaways, 'takeaways'); list(ev.themes?.items ?? ev.themes, L.themes, 'themes'); list(ev.audience?.roles ?? ev.audience, L.audienceRoles, 'audience');
for (const p of ev.partners || []) need(p.role && p.name && (!p.url || /^https:\/\//.test(p.url)), 'each partner needs "role" (e.g. "Organised by") and "name"; "url" must be https');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
for (const n of ev.navLinks || []) need(n.label && (/^https:\/\//.test(n.url || '') || EMAIL.test(n.email || '')), 'each navLinks item needs "label" and either an https "url" (e.g. your sponsorship form) or an "email" (e.g. sponsors@yourcompany.com)');
const navHref = (n) => (n.url ? n.url : `mailto:${n.email}?subject=${encodeURIComponent(`${n.label}: ${ev.name}`)}`);
const SOCIAL = { linkedin: 'LinkedIn', x: 'X', facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube' };
for (const [k, v] of Object.entries(ev.organiser?.social || {})) need(SOCIAL[k] && /^https:\/\//.test(v), `organiser.social.${k}: use linkedin, x, facebook, instagram or youtube with an https URL`);
const sponsorGroups = (() => {
  const raw = ev.sponsors || []; if (!Array.isArray(raw)) { errors.push('sponsors must be a list'); return []; }
  const groups = raw.length && raw[0].items ? raw : [{ tier: '', items: raw }];
  return groups.map((g, i) => ({ tier: g.tier || '', size: i === 0 ? 'lg' : 'md', items: g.items || [] }));
})();
const sponsorCount = sponsorGroups.reduce((n, g) => n + g.items.length, 0);
need(sponsorCount <= L.sponsorLogos, `sponsors: up to ${L.sponsorLogos} logos in the free kit (you have ${sponsorCount}); unlimited logos and sponsor profiles come with Crowdella`);
for (const g of sponsorGroups) for (const x of g.items) need(x.name && (!x.url || /^https:\/\//.test(x.url)), 'each sponsor needs "name" (logo optional); "url" must be https');
for (const p of ev.pages || []) need(config.formats.site.includes(p), `pages: "${p}" is not a page in the free kit (${config.formats.site.join(', ')})`);
for (const sp of ev.speakers || []) {
  need(!sp.url || /^https:\/\//.test(sp.url), `speaker "${sp.name}": url must be https (their official profile page)`);
  need(!sp.linkedin || /^https:\/\/([a-z]+\.)?linkedin\.com\//.test(sp.linkedin), `speaker "${sp.name}": linkedin must be a https://www.linkedin.com/… address`);
}
list(ev.contacts, L.contacts, 'contacts');
for (const ct of ev.contacts || []) need(ct.label && (ct.email || ct.phone) && (!ct.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ct.email)), 'each contact needs "label" (e.g. "Sponsorship") and an email or phone; email must be valid');
need(reg.consentText === undefined || (typeof reg.consentText === 'string' && reg.consentText.length <= 600 && reg.consentText.includes('{privacy_policy}')), 'registration.consentText must be up to 600 characters and include {privacy_policy} (and {terms} if you have terms)');
if ((ev.agenda || []).some((a) => a.track)) { warn('agenda items have "track": multi-track agendas are a Crowdella feature; tracks are ignored and sessions are listed in time order'); }
const upgrades = Object.keys(config.upgradeKeys).filter((k) => ev[k] !== undefined || (k === 'multiTrack' && (ev.agenda || []).some((a) => a.track)));
const placement = reg.placement || 'bottom';
need(['hero', 'after-hero', 'bottom', 'page'].includes(placement), 'registration.placement must be "hero" (form inside the hero), "after-hero", "bottom" (default) or "page" (its own register.html)');
need(!(placement === 'page' && ev.format === 'landing'), 'registration.placement "page" needs format "site"; a landing page keeps registration on the page (use "hero", "after-hero" or "bottom")');
need(reg.thankYouMessage === undefined || (typeof reg.thankYouMessage === 'string' && reg.thankYouMessage.length <= 600), 'registration.thankYouMessage must be plain text, up to 600 characters');
if (errors.length) die(`event.json has problems:\n  - ${errors.join('\n  - ')}`);

const preview = argv.includes('--preview') || regState === 'inactive' || missingPrivacy;
if (missingPrivacy) warn('no privacy policy link yet (registration.privacyUrl): building a PREVIEW. Before publishing, add their privacy policy link or "site" to generate one; never guess it');
if (regState === 'inactive') warn(mode === 'sheets'
  ? 'Google Sheets chosen but registration.endpoint is empty: building a PREVIEW with registration inactive (sheets-registration/SETUP.md)'
  : mode === 'email' ? 'Email chosen but registration.accessKey is empty: building a PREVIEW with registration inactive. Get a free access key at web3forms.com (enter your email; the key arrives in your inbox).'
  : 'No registration route chosen: building a PREVIEW with registration inactive. Set registration.mode to "sheets" or "external".');

// ---------- placeholder links: never publish example.com / *.example addresses ----------
const PLACEHOLDER = /(^|[\/@.])(example\.(com|org|net)|[a-z0-9-]+\.example)([\/:?#]|$)/i;
const placeholders = [];
(function walk(v, path) {
  if (typeof v === 'string') { if (/^(https?:\/\/|mailto:)|@/.test(v) && (PLACEHOLDER.test(v.replace(/^https?:\/\//, '/')) || /^https:\/\/[^/]+\/(.*\/)?@?(example|yourcompany|your-company)\/?$/i.test(v))) placeholders.push(`${path}: ${v}`); }
  else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!k.startsWith('_')) walk(x, path ? `${path}.${k}` : k);
})(ev, '');
if (placeholders.length) {
  const list = placeholders.slice(0, 12).join('\n  - ') + (placeholders.length > 12 ? `\n  - …and ${placeholders.length - 12} more` : '');
  if (preview || process.env.CROWDELLA_KIT_EXAMPLES === '1') warn(`placeholder links (fine in a preview, not when publishing):\n  - ${list}`);
  else die(`placeholder links must be replaced before publishing (ask the organiser for the real ones, or remove the field):\n  - ${list}`);
}

// ---------- output folder ownership ----------
let prevMarker = null;
if (existsSync(OUT)) {
  if (!statSync(OUT).isDirectory()) die(`${OUT} exists and is not a folder`);
  const entries = readdirSync(OUT);
  if (existsSync(join(OUT, MARKER))) {
    try { prevMarker = JSON.parse(readFileSync(join(OUT, MARKER), 'utf8')); } catch { die(`${OUT}/${MARKER} is unreadable; move the folder aside or delete it`); }
    if (prevMarker.id !== ev.id) die(`${OUT} holds the site for "${prevMarker.id}". Use a separate output folder for each event (e.g. --out sites/${ev.id}).`);
  } else if (entries.length) {
    die(`${OUT} is not empty and wasn't created by this builder (${entries.slice(0, 3).join(', ')}${entries.length > 3 ? ', …' : ''}). Choose an empty or new folder; nothing was changed.`);
  }
}
STAGE = `${OUT}.building-${process.pid}`;
rmSync(STAGE, { recursive: true, force: true });

// ---------- strings, dates ----------
const T = JSON.parse(readFileSync(stringsFile, 'utf8'));
const t = (k, vars = {}) => { let s = T[k]; if (s === undefined) die(`missing string ${k}`); for (const [a, b] of Object.entries(vars)) s = s.replace(`{${a}}`, b); return s; };
const htmlLang = T._meta.htmlLang;
const fmt = (o) => new Intl.DateTimeFormat(htmlLang, { timeZone: tz, ...o });
const dayKey = (d) => fmt({ year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const sameDay = dayKey(start) === dayKey(end);
const dateText = sameDay ? fmt({ weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' }).format(start)
  : fmt({ year: 'numeric', month: 'long', day: 'numeric' }).formatRange(start, end);
// Japanese and Chinese event pages use 10:00, not 10時00分
const timeOnly = fmt(['ja', 'zh'].some((l) => htmlLang.startsWith(l)) ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : { hour: 'numeric', minute: '2-digit' });
// Japanese ranges from Intl.formatRange switch to 10時00分～; build them from single times instead.
const timeRange = (a, b) => (htmlLang.startsWith('ja') ? `${timeOnly.format(a)}～${timeOnly.format(b)}` : timeOnly.formatRange(a, b));
// English has no short name for many zones and prints "GMT+5:30"; use the name attendees there use (no daylight saving in these zones).
const TZ_ABBR = { 'Asia/Kolkata': 'IST', 'Asia/Calcutta': 'IST', 'Asia/Dubai': 'GST', 'Asia/Singapore': 'SGT', 'Asia/Hong_Kong': 'HKT', 'Asia/Tokyo': 'JST', 'Asia/Seoul': 'KST', 'Asia/Karachi': 'PKT', 'Asia/Jakarta': 'WIB', 'Asia/Manila': 'PHT', 'Asia/Riyadh': 'AST' };
const tzName = (d, style) => {
  const v = fmt({ timeZoneName: style }).formatToParts(d).find((p) => p.type === 'timeZoneName')?.value || tz;
  return style === 'short' && htmlLang.startsWith('en') && /^(GMT|UTC)[+-]/.test(v) && TZ_ABBR[tz] ? TZ_ABBR[tz] : v;
};
const tzStart = tzName(start, 'short'), tzEnd = tzName(end, 'short');
// Across a daylight-saving change the zone name differs (EST → EDT): show each end with its own name.
const timeText = !sameDay ? `${timeOnly.format(start)} ${tzStart}`
  : tzStart === tzEnd ? `${timeRange(start, end)} ${tzStart}` : `${timeOnly.format(start)} ${tzStart} – ${timeOnly.format(end)} ${tzEnd}`;
const tzLong = tzName(start, 'long');
const isOnline = ev.type === 'webinar';
const placeText = isOnline ? `${t('event.online')} · ${ev.online.platform}`
  : [ev.venue.name, ev.venue.city].filter(Boolean).join(', ') + (ev.type === 'hybrid' ? ` + ${t('event.online')}` : '');
const typeLabel = { webinar: t('event.live_webinar'), in_person: t('event.in_person'), hybrid: t('event.hybrid') }[ev.type];
// Ticket stub: big day numerals and month, in the event's zone and language.
const part = (d, o, type) => fmt(o).formatToParts(d).find((p) => p.type === type)?.value || '';
const sameMonth = part(start, { month: 'numeric' }, 'month') === part(end, { month: 'numeric' }, 'month');
const ticket = {
  day: sameDay ? part(start, { day: 'numeric' }, 'day') : `${part(start, { day: 'numeric' }, 'day')}–${part(end, { day: 'numeric' }, 'day')}`,
  month: sameMonth ? fmt({ month: 'short', year: 'numeric' }).format(start) : fmt({ month: 'short', year: 'numeric' }).formatRange(start, end),
};

// ---------- agenda ----------
const TYPE_KEYS = { keynote: 'agenda.keynote', panel: 'agenda.panel', workshop: 'agenda.workshop', break: 'agenda.break', lunch: 'agenda.lunch' };
const byName = new Map((ev.speakers || []).map((s) => [s.name, s]));
const slugify = (n) => n.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
const days = [];
for (const a of [...(ev.agenda || [])].sort((x, y) => new Date(x.start) - new Date(y.start))) {
  const s = new Date(a.start), e = new Date(a.end); const key = dayKey(s);
  let day = days.find((d) => d.key === key);
  if (!day) { day = { key, items: [], date: s }; days.push(day); }
  for (const n of a.speakers || []) if (!byName.has(n)) warn(`agenda "${a.title}" names unknown speaker "${n}"`);
  day.items.push({ start: a.start, time: timeRange(s, e), title: a.title || (TYPE_KEYS[a.type] ? t(TYPE_KEYS[a.type]) : ''),
    typeLabel: ['keynote', 'panel', 'workshop'].includes(a.type) ? t(TYPE_KEYS[a.type]) : '', isBreak: ['break', 'lunch'].includes(a.type), isKeynote: a.type === 'keynote',
    description: a.description || '', speakerNames: (a.speakers || []).join(', '), speakerLinks: (a.speakers || []).map((n, i) => ({ name: n, sep: i ? ', ' : '', slug: slugify(n) })) });
}
days.forEach((d, i) => { d.label = `${t('agenda.day', { n: i + 1 })} · ${fmt({ weekday: 'long', month: 'long', day: 'numeric' }).format(d.date)}`; });

// ---------- fonts ----------
const registry = JSON.parse(readFileSync(join(ENGINE, 'registry', 'registry.json'), 'utf8'));
const pairings = JSON.parse(readFileSync(join(ENGINE, 'fonts', 'pairings.json'), 'utf8'));
const pair = Object.values(pairings.styles).flat().find((p) => p.id === (ev.brand?.pairing || config.defaultPairing));
const familyOfDir = (id) => registry.assets.find((x) => x.type === 'font-css' && x.path.includes(`/fonts/${id}/`))?.family;
const fontDirFor = (family) => { const a = registry.assets.find((x) => x.type === 'font-css' && x.family.toLowerCase() === family.toLowerCase()); return a ? dirname(a.path) : null; };
const headingFamily = ev.brand?.headingFont || (pair && familyOfDir(pair.heading)) || 'Space Grotesk';
const bodyFamily = ev.brand?.bodyFont || (pair && familyOfDir(pair.body)) || 'Inter';
const fontDirs = [];
for (const fam of new Set([headingFamily, bodyFamily])) {
  const d = fontDirFor(fam);
  if (!d) die(`Font "${fam}" is not self-hosted in design-engine. Run: cd design-engine && npm run match-font -- "${fam}"  (then vendor the match with add-font)`);
  fontDirs.push(d);
}
if (T._meta.font) fontDirs.push(`assets/fonts/${T._meta.font}`);

// ---------- brand colours ----------
const hex = (c) => /^#[0-9a-f]{6}$/i.test(c || '');
const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const palette = ev.brand?.palette;
if (palette && !PALETTES[palette]) die(`brand.palette "${palette}" is not a preset. Use one of: ${Object.entries(PALETTES).map(([k, p]) => `${k} (${p.label})`).join(', ')}`);
const B = { primary: '#1B5BE8', accent: '#F2A91D', ink: '#121A33', surface: '#F7F8FC', radius: 'soft', ...(palette ? PALETTES[palette] : {}), ...ev.brand };
// Colour check: a muted brand colour makes the whole site look dull. Suggest, never change: the organiser decides.
if (!palette && ev.brand?.primary && isDull(ev.brand.primary)) {
  const v = vivid(ev.brand.primary, { forWhiteText: true });
  warn(v.gain >= 0.04
    ? `colour check: brand.primary ${ev.brand.primary} looks muted on screen. A brighter version of the same hue that still reads with white text: ${v.hex}. Ask the organiser whether to use it; keep theirs if they prefer.`
    : `colour check: brand.primary ${ev.brand.primary} looks muted on screen, and this hue can't get much brighter with readable white text. Offer a brighter accent, or a preset palette (brand.palette): ${Object.keys(PALETTES).join(', ')}. Keep theirs if they prefer.`);
}
if (!palette && ev.brand?.accent && isDull(ev.brand.accent, 0.12)) warn(`colour check: brand.accent ${ev.brand.accent} looks muted; buttons and highlights will be quiet. A brighter version of the same hue: ${vivid(ev.brand.accent).hex}. Ask the organiser whether to use it.`);
for (const k of ['primary', 'accent', 'ink', 'surface']) if (!hex(B[k])) die(`brand.${k} must be a 6-digit hex colour like #4338CA`);
const onColour = (bg) => (contrast(bg, '#FFFFFF') >= contrast(bg, B.ink) ? '#FFFFFF' : B.ink);
const primaryInk = onColour(B.primary);
if (contrast(B.primary, primaryInk) < 4.5) warn(`brand.primary ${B.primary} gives ${contrast(B.primary, primaryInk).toFixed(2)}:1 with its text colour (AA needs 4.5:1). Consider a darker primary for buttons.`);
if (contrast(B.ink, B.surface) < 7) warn(`text ${B.ink} on background ${B.surface} is ${contrast(B.ink, B.surface).toFixed(2)}:1; aim for 7:1 for body text.`);
const RADIUS = { sharp: 'var(--radius-1)', soft: 'var(--radius-2)', round: 'var(--radius-3)', pill: 'var(--radius-round)' };

// ---------- write everything into the staging folder ----------
const mk = (p) => mkdirSync(p, { recursive: true });
['assets/css', 'assets/js', 'assets/icons', 'assets/img', 'assets/fonts'].forEach((d) => mk(join(STAGE, d)));
const copyDir = (src, dst) => { mk(dst); for (const f of readdirSync(src)) { const s = join(src, f); statSync(s).isDirectory() ? copyDir(s, join(dst, f)) : copyFileSync(s, join(dst, f)); } };
const fontCss = fontDirs.map((d) => { copyDir(join(ENGINE, d), join(STAGE, 'assets', 'fonts', basename(d))); return `assets/fonts/${basename(d)}/${basename(d)}.css`; });

let tokens = readFileSync(join(ENGINE, 'tokens', 'site.tokens.template.css'), 'utf8');
const setVar = (name, value) => { tokens = tokens.replace(new RegExp(`(--${name}:\\s*)[^;]+;`), `$1${value};`); };
setVar('brand-primary', B.primary); setVar('brand-primary-ink', primaryInk); setVar('brand-accent', B.accent);
setVar('brand-accent-ink', onColour(B.accent)); setVar('brand-ink', B.ink); setVar('brand-surface', B.surface);
setVar('font-heading', `'${headingFamily}'`); setVar('font-body', `'${bodyFamily}'`);
setVar('brand-radius', RADIUS[B.radius] || B.radius);
writeFileSync(join(STAGE, 'assets/css/site.css'), [
  `/* Built by Crowdella free event kit ${config.version}. Open Props (MIT) © Adam Argyle; see THIRD_PARTY_NOTICES.md */`,
  ...config.openProps.map((f) => readFileSync(join(ENGINE, 'tokens', 'open-props', f), 'utf8')),
  tokens, readFileSync(join(ENGINE, 'tokens', 'base.css'), 'utf8'), readFileSync(join(SKILL, 'styles', 'site.css'), 'utf8'),
].join('\n'));
copyFileSync(join(ENGINE, 'tokens', 'locale.js'), join(STAGE, 'assets/js/locale.js'));
copyFileSync(join(SKILL, 'client', 'countdown.js'), join(STAGE, 'assets/js/countdown.js'));
copyFileSync(join(SKILL, 'client', 'reveal.js'), join(STAGE, 'assets/js/reveal.js'));
if (hasLiveForm) copyFileSync(join(SHEETS, 'client', 'register.js'), join(STAGE, 'assets/js/register.js'));

// Images supplied by the organiser (paths relative to event.json)
const copyImg = (p) => { if (!p) return ''; const src = resolve(BASE, p); if (!existsSync(src)) die(`image not found: ${p} (looked in ${src}). The previous build was left untouched.`); const name = basename(src); copyFileSync(src, join(STAGE, 'assets/img', name)); return `assets/img/${name}`; };
const logo = copyImg(ev.organiser.logo);
const heroImage = copyImg(ev.hero?.image);
const heroVariant = ev.design?.hero || 'poster';
if (heroImage && !ev.hero.alt && heroVariant !== 'poster') die('hero.alt is required when hero.image is set (describe the image)');
const HEX = /^#[0-9a-f]{6}$/i;
const treatment = ev.hero?.treatment || 'natural';
if (!['duotone', 'tint', 'natural'].includes(treatment)) die('hero.treatment must be "natural" (photo as supplied under a brand-colour wash, default), "tint" (stronger brand wash) or "duotone" (photo in two brand colours)');
const duo = ev.hero?.duotone || {};
for (const k of Object.keys(duo)) if (!['shadow', 'highlight'].includes(k) || !HEX.test(duo[k])) die('hero.duotone takes "shadow" and "highlight" as hex colours like "#0B2E2E"');
if (ev.hero?.focus && !/^\d{1,3}% \d{1,3}%$/.test(ev.hero.focus)) die('hero.focus must look like "50% 30%" (horizontal and vertical focal point of the photo)');
const heroStyle = [duo.shadow && `--duo-shadow:${duo.shadow}`, duo.highlight && `--duo-highlight:${duo.highlight}`].filter(Boolean).join(';');
const credit = ev.hero?.credit;
if (credit && (!credit.name || (credit.url && !/^https:\/\//.test(credit.url)))) die('hero.credit needs "name" (e.g. "Headway on Unsplash") and an optional https "url"');

// ---------- photo-led sections ----------
// The organiser's own photos carry the page: hero, a gallery (past editions, the venue), the venue photo. Each later
// section borrows from this pool (collage beside "why attend", the keynote band, the blurred "who should attend" panel,
// the closing band). Where there are not enough photos, an abstract artwork in the brand colours stands in; previews
// label it so the organiser knows to replace it. Never a stock photo of people presented as speakers or the venue.
if (ev.gallery && (!Array.isArray(ev.gallery) || ev.gallery.some((g) => !g?.src || !g.alt))) die('gallery is a list of { "src": "img/photo.jpg", "alt": "what the photo shows" }, each with alt text');
const galleryPhotos = (ev.gallery || []).map((g) => ({ src: copyImg(g.src), alt: g.alt }));
const venuePhotoSrc = copyImg(ev.venue?.photo);
const photoPool = [...galleryPhotos, venuePhotoSrc && { src: venuePhotoSrc, alt: ev.venue.photoAlt || ev.venue.name || '' }, heroImage && { src: heroImage, alt: ev.hero.alt || '' }]
  .filter((x, i, a) => x && a.findIndex((y) => y && y.src === x.src) === i);
const photos = { collage: [photoPool[0] || null, photoPool[1] || null], band: (photoPool[1] || photoPool[0] || {}).src || '', blur: (photoPool[2] || photoPool[0] || {}).src || '', close: heroImage || (photoPool[0] || {}).src || '' };
const ICON_SET = ['activity', 'award', 'badge-check', 'book-open', 'briefcase', 'building-2', 'chart-line', 'code', 'coffee', 'compass', 'cpu', 'flask-conical', 'graduation-cap', 'handshake', 'heart-pulse', 'landmark', 'layers', 'lightbulb', 'megaphone', 'mic', 'network', 'palette', 'presentation', 'rocket', 'scale', 'shield-check', 'shopping-cart', 'sparkles', 'star', 'stethoscope', 'target', 'ticket', 'trending-up', 'user-check', 'users', 'wrench', 'zap', 'globe', 'video', 'calendar', 'message-circle'];
const pickIcon = (x, fallback, where) => { if (!x) return fallback; if (!ICON_SET.includes(x)) die(`${where}: icon "${x}" is not in the kit's icon set. Use one of: ${ICON_SET.join(', ')}`); return x; };
const TAKE_ICONS = ['sparkles', 'lightbulb', 'users', 'target', 'trending-up', 'handshake'];
const THEME_ICONS = ['layers', 'target', 'compass', 'lightbulb', 'network', 'sparkles'];
const ROLE_ICONS = ['user-check', 'briefcase', 'compass', 'users', 'badge-check', 'graduation-cap', 'rocket', 'book-open'];
const artClass = (i) => `art art--${(i % 3) + 1}`;

// ---------- view model ----------
const HONORIFIC = /^(dr|prof|professor|mr|mrs|ms|mx|sir|dame|rev|hon)\.?$/i;
// CJK names: first character of the family name (佐藤 美咲 → 佐). Others: first letters of first and last name, skipping titles.
const initials = (n) => { const w = n.split(/\s+/).filter((x) => x && !HONORIFIC.test(x)); if (/[぀-ヿ㐀-鿿가-힯]/.test(n)) return [...w[0]][0]; return (w.length > 1 ? [w[0], w[w.length - 1]] : w).map((x) => [...x][0]).join('').toUpperCase(); };
const speakers = (ev.speakers || []).map((s, i) => ({ ...s, slug: slugify(s.name), role: [s.title, s.company].filter(Boolean).join(', '), initials: initials(s.name), art: artClass(i), photo: copyImg(s.photo), photoAlt: s.photo ? (s.photoAlt || s.name) : '' }));
const heroSpeakers = { list: speakers.slice(0, 4), names: speakers.length ? speakers.slice(0, 2).map((x) => x.name).join(', ') + (speakers.length > 2 ? ` +${speakers.length - 2}` : '') : '' };
const FIELD = { first_name: ['form.first_name', 'text', 'given-name'], last_name: ['form.last_name', 'text', 'family-name'], email: ['form.email', 'email', 'email'],
  company: ['form.company', 'text', 'organization'], job_title: ['form.job_title', 'text', 'organization-title'], phone: ['form.phone', 'tel', 'tel'], country: ['form.country', 'text', 'country-name'],
  department: ['form.department', 'text', 'off'], city: ['form.city', 'text', 'address-level2'], address: ['form.address', 'text', 'street-address'], pin_code: ['form.pin_code', 'text', 'postal-code'] };
const partners = (ev.partners || []).map((p) => ({ ...p, logo: copyImg(p.logo) }));
for (const g of sponsorGroups) g.items = g.items.map((x) => ({ ...x, logo: copyImg(x.logo) }));
const eventLogo = copyImg(ev.logo);
const required = new Set([...config.registrationFields.alwaysRequired, ...(reg.required ?? (reg.fields ? [] : config.registrationFields.defaultRequired))]);
const h = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const consentSrc = reg.consentText || (legalUrl(reg.termsUrl) ? t('form.consent_terms') : t('form.consent'));
const legalHref = (u, file) => (u === LEGAL_SITE ? file : u);
const consentHtml = h(consentSrc).replace('{privacy_policy}', legalUrl(reg.privacyUrl) ? `<a href="${h(legalHref(reg.privacyUrl, 'privacy.html'))}" target="_blank" rel="noopener">${h(t('form.privacy_policy'))}</a>` : h(t('form.privacy_policy')))
  .replace('{terms}', legalUrl(reg.termsUrl) ? `<a href="${h(legalHref(reg.termsUrl, 'terms.html'))}" target="_blank" rel="noopener">${h(t('form.terms'))}</a>` : h(t('form.terms')));
const provider = reg.externalProvider || (regState === 'external' ? new URL(reg.externalUrl).hostname.replace(/^www\./, '') : '');
// Built-in hero art: a crowd under stage lights, drawn in the brand's colours (deterministic per event).
const mixHex = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
let seed = [...ev.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
function crowdSvg(W, H) {
  const night = mixHex(B.primary, '#07080a', 0.62), deep = mixHex(B.primary, '#050608', 0.82), glow = mixHex(B.accent, '#ffffff', 0.15);
  const beams = [0.22, 0.5, 0.8].map((x, i) => { const cx = W * x + (rnd() - 0.5) * W * 0.06, top = 10, spread = W * (0.16 + rnd() * 0.08);
    return `<polygon points="${(cx - top).toFixed(1)},0 ${(cx + top).toFixed(1)},0 ${(cx + spread).toFixed(1)},${(H * 0.74).toFixed(1)} ${(cx - spread).toFixed(1)},${(H * 0.74).toFixed(1)}" fill="url(#${i === 1 ? 'ba' : 'bw'})"/>`; }).join('');
  let crowd = ''; let y = H * 0.64;
  for (let row = 0; row < 11 && y < H * 1.08; row++) {
    const r = 3 + row * 1.25, gap = r * 3.1, shade = mixHex(night, deep, Math.min(1, row / 8));
    for (let x = -r + rnd() * gap; x < W + r; x += gap * (0.85 + rnd() * 0.3)) {
      const yy = y + (rnd() - 0.5) * r * 0.8, lit = row < 4 && rnd() < 0.035;
      crowd += `<circle cx="${x.toFixed(1)}" cy="${yy.toFixed(1)}" r="${(lit ? r * 0.8 : r).toFixed(1)}" fill="${lit ? glow : shade}"${lit ? ' opacity=".85"' : ''}/><ellipse cx="${x.toFixed(1)}" cy="${(yy + r * 1.75).toFixed(1)}" rx="${(r * 1.75).toFixed(1)}" ry="${(r * 1.05).toFixed(1)}" fill="${shade}"/>`;
    }
    y += r * 2.1;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs>`
    + `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mixHex(B.primary, '#07080a', 0.35)}"/><stop offset="1" stop-color="${night}"/></linearGradient>`
    + `<linearGradient id="bw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".34"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>`
    + `<linearGradient id="ba" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${glow}" stop-opacity=".55"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></linearGradient>`
    + `<radialGradient id="stage" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${glow}" stop-opacity=".55"/><stop offset=".6" stop-color="${B.primary}" stop-opacity=".25"/><stop offset="1" stop-color="${B.primary}" stop-opacity="0"/></radialGradient>`
    + `</defs><rect width="${W}" height="${H}" fill="url(#sky)"/>${beams}<ellipse cx="${W / 2}" cy="${H * 0.63}" rx="${W * 0.62}" ry="${H * 0.13}" fill="url(#stage)"/>${crowd}</svg>\n`;
}
writeFileSync(join(STAGE, 'assets/img/crowd.svg'), crowdSvg(600, 750));
writeFileSync(join(STAGE, 'assets/img/crowd-wide.svg'), crowdSvg(1600, 900));

// Thank-you text: the organiser's own words, or a placeholder in previews, or a neutral fallback.
// Never claims an email or join link was sent unless the organiser wrote that.
const thankYou = (reg.thankYouMessage || '').trim();
const thanks = thankYou ? { paragraphs: thankYou.split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean), placeholder: '' }
  : preview ? { paragraphs: [], placeholder: t('thanks.placeholder') } : { paragraphs: [t('thanks.fallback')], placeholder: '' };

const pagesAll = { home: ['index.html', t('nav.home')], about: ['about.html', t('nav.about')], agenda: ['agenda.html', t('nav.agenda')], speakers: ['speakers.html', t('nav.speakers')], sponsors: ['sponsors.html', t('nav.sponsors')], venue: ['venue.html', t('nav.venue')], contact: ['contact.html', t('nav.contact')] };
const has = { agenda: days.length > 0, speakers: speakers.length > 0, sponsors: sponsorCount > 0, venue: ev.type !== 'webinar' };
// Keynote / star speakers: their own spotlight; the grid on the home page shows everyone else.
const isWebinarHero = (ev.design?.hero || 'poster') === 'webinar';
const keynotes = isWebinarHero ? [] : speakers.filter((x) => x.keynote).map((x) => ({ ...x, session: (ev.agenda || []).find((a) => a.type === 'keynote' && (a.speakers || []).includes(x.name))?.title || '' }));
const others = isWebinarHero ? speakers : speakers.filter((x) => !x.keynote);
const durationMin = start && end ? Math.round((end - start) / 60000) : 0;
const durationText = !isOnline || !durationMin ? '' : durationMin < 90 ? new Intl.NumberFormat(htmlLang, { style: 'unit', unit: 'minute', unitDisplay: 'long' }).format(durationMin) : new Intl.NumberFormat(htmlLang, { style: 'unit', unit: 'hour', unitDisplay: 'long', maximumFractionDigits: 1 }).format(durationMin / 60);
const pageIds = ev.format === 'landing' ? ['home'] : config.formats.site.filter((p) => (ev.pages ? ['home', ...ev.pages].includes(p) : config.defaultPages.includes(p)) && has[p] !== false);
// Menu: primary = pages (site) or sections on the page (landing); secondary = organiser's own links; Register is the button.
const landingAnchors = [['about', 'about'], ['agenda', has.agenda && 'agenda'], ['speakers', others.length ? 'speakers' : keynotes.length ? 'keynote' : false], ['sponsors', has.sponsors && 'sponsors'], ['venue', has.venue && 'venue']];
const primaryNav = (pageId) => ev.format === 'site'
  ? pageIds.map((p) => ({ href: pagesAll[p][0], label: pagesAll[p][1], current: p === pageId }))
  : landingAnchors.filter(([, id]) => id).map(([k, id]) => ({ href: `#${id}`, label: k === 'speakers' && isWebinarHero ? t('webinar.presenters') : (pagesAll[k] || [])[1] }));
const secondaryNav = (ev.navLinks || []).map((n) => ({ href: navHref(n), label: n.label, kind: n.kind || '' }));
const sponsorCta = (() => { const n = (ev.navLinks || []).find((x) => x.kind === 'sponsor'); return n ? { label: n.label, url: navHref(n) } : null; })();
const eventForIcs = { ...ev, url: ev.url };
const hasRegisterPage = (ev.format === 'site' && regState !== 'external') || placement === 'page';
const registerHref = (pageId) => (regState === 'external' && placement !== 'page' ? reg.externalUrl
  : pageId === 'register' ? '#register' : pageId === 'home' && placement !== 'page' ? '#register' : hasRegisterPage ? 'register.html' : 'index.html#register');
const view = (pageId) => ({
  lang: htmlLang, dir: T._meta.dir, year: new Date().getFullYear(), preview,
  page: { id: pageId, title: pageId === 'home' ? `${ev.name} | ${typeLabel}` : `${pageId === 'thanks' ? t('thanks.title') : pageId === 'register' ? t('form.title') : (pagesAll[pageId] || [])[1]} · ${ev.name}`, description: (ev.summary || ev.tagline || ev.name).slice(0, 155), hasForm: hasLiveForm && (pageId === 'register' || (pageId === 'home' && placement !== 'page')), isHome: pageId === 'home' },
  site: { multiPage: ev.format === 'site', hasNav: true, primary: primaryNav(pageId), secondary: secondaryNav, pages: [...primaryNav(pageId), ...secondaryNav.map((n) => ({ ...n, external: true }))] },
  description: (() => {
    // Plain text: paragraphs separated by blank lines; a block whose lines all start with "- " becomes a list.
    const src = typeof ev.description === 'string' ? ev.description : (ev.about?.length ? ev.about : [ev.summary].filter(Boolean)).join('\n\n');
    const blocks = [];
    for (const chunk of src.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)) {
      let para = [], list = [];
      const flushP = () => { if (para.length) blocks.push({ text: para.join(' '), lead: blocks.length === 0 }); para = []; };
      const flushL = () => { if (list.length) blocks.push({ list }); list = []; };
      for (const line of chunk.split('\n').map((l) => l.trim()).filter(Boolean)) {
        if (/^[-•*]\s+/.test(line)) { flushP(); list.push(line.replace(/^[-•*]\s+/, '')); } else { flushL(); para.push(line); }
      }
      flushP(); flushL();
    }
    return { title: ev.aboutTitle || (isWebinarHero ? t('webinar.about') : t('about.title')), blocks };
  })(),
  keynotes: keynotes.map((x) => ({ ...x, href: ev.format === 'site' && pageId !== 'speakers' ? `speakers.html#speaker-${x.slug}` : (x.url || '') })), sponsorGroups, sponsorCta, presentersInline: isWebinarHero ? speakers.slice(0, 3) : [], speakersTitle: isWebinarHero ? t('webinar.presenters') : t('speakers.title'),
  brand: { logo, name: ev.organiser.name },
  event: { ...ev, placeIcon: isOnline ? 'video' : 'map-pin', shortName: ev.shortName || ev.name, longTitle: [...ev.name].length > 42, durationText, logoSrc: eventLogo, tags: [ev.edition, ev.hashtag].filter(Boolean), start: ev.start, timezone: tz, dateText, timeText, placeText, placeLong: [...placeText].length > 28, typeLabel, isOnline, free: ev.free !== false, localTemplate: t('agenda.your_time') },
  about: (() => { const ps = ev.about?.length ? ev.about : [ev.summary].filter(Boolean); return { title: ev.aboutTitle || t('about.title'), lead: ps[0] || '', rest: ps.slice(1), facts: ev.about_facts || [] }; })(),
  ticket, heroSpeakers,
  agenda: { days, multiDay: days.length > 1, timesIn: t('agenda.times_in', { timezone: tzLong }) },
  speakers: others.map((x) => ({ ...x, href: ev.format === 'site' && pageId !== 'speakers' ? `speakers.html#speaker-${x.slug}` : (x.url || '') })),
  speakerBase: ev.format === 'site' && pageId !== 'speakers' ? 'speakers.html' : '',
  aboutMore: ev.format === 'site' && pageId === 'home' && pageIds.includes('about'),
  contacts: ev.contacts || [],
  registerWhy: ((ev.takeaways?.items ?? ev.takeaways) || []).slice(0, 4).map((x) => (typeof x === 'string' ? x : x.title)), showBio: pageId !== 'home' || ev.format === 'landing',
  venue: { ...(ev.venue || {}), photo: venuePhotoSrc, photoAlt: ev.venue?.photo ? (ev.venue.photoAlt || ev.venue?.name || '') : '', addressLine: [ev.venue?.address, ev.venue?.city, ev.venue?.country].filter(Boolean).join(', '),
    mapUrl: ev.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([ev.venue.name, ev.venue.address, ev.venue.city, ev.venue.country].filter(Boolean).join(', '))}` : '',
    onlineText: ev.online ? t('venue.online_only', { platform: ev.online.platform }) : '' },
  faq: ev.faq || [],
  organiser: { ...ev.organiser, socialLinks: Object.entries(ev.organiser.social || {}).map(([k, url]) => ({ url, label: SOCIAL[k], icon: `brand-${k}` })), websiteLabel: (ev.organiser.website || '').replace(/^https?:\/\//, '').replace(/\/$/, '') },
  registration: { title: isOnline ? t('form.title_webinar') : t('form.title'), anchorId: 'register', cardHtml: '', endpoint: regState === 'email' ? 'https://api.web3forms.com/submit' : (reg.endpoint || ''), provider: regState === 'email' ? 'web3forms' : '', accessKey: regState === 'email' ? reg.accessKey : '', notifySubject: `New registration: ${ev.name}`, consentHtml, externalUrl: reg.externalUrl || '', externalNote: provider ? t('reg.external_note', { provider }) : '', externalCta: provider ? t('reg.external_cta', { provider }) : '',
    fields: fields.map((f) => ({ name: f, label: fieldLabels[f] || t(FIELD[f][0]), type: FIELD[f][1], autocomplete: FIELD[f][2], required: required.has(f), wide: f === 'email' || f === 'address', optionalLabel: t('form.optional') })),
    partnerConsent: reg.partnerConsent || '', closedMessage: reg.closedMessage || t('reg.closed') },
  partners: partners.length ? partners : null,
  takeaways: (() => { const items = ev.takeaways?.items ?? ev.takeaways; return items?.length ? { title: ev.takeaways?.title || t('takeaways.title'), items: items.map((x, i) => { const o = typeof x === 'string' ? { title: x } : x; return { ...o, icon: pickIcon(o.icon, TAKE_ICONS[i % TAKE_ICONS.length], `takeaways item ${i + 1}`) }; }), photos: photos.collage.map((p, i) => (p ? { ...p } : { art: artClass(i + 2) })) } : null; })(),
  themes: (() => { const items = ev.themes?.items ?? ev.themes; return items?.length ? { title: ev.themes?.title || t('themes.title'), items: items.map((x, i) => { const o = typeof x === 'string' ? { title: x } : x; return { ...o, icon: pickIcon(o.icon, THEME_ICONS[i % THEME_ICONS.length], `themes item ${i + 1}`) }; }) } : null; })(),
  audience: (() => { const roles = ev.audience?.roles ?? ev.audience; return roles?.length ? { title: ev.audience?.title || t('audience.title'), bg: photos.blur, roles: roles.map((r, i) => { const o = typeof r === 'string' ? { label: r } : r; return { label: o.label, icon: pickIcon(o.icon, ROLE_ICONS[i % ROLE_ICONS.length], `audience role ${i + 1}`) }; }) } : null; })(),
  photos,
  closing: ev.closing || null,
  hero: { image: heroImage, alt: ev.hero?.alt || '', art: 'assets/img/crowd.svg', svgWide: `<img src="assets/img/crowd-wide.svg" alt="" width="1920" height="1080">`, svg: `<img src="assets/img/crowd.svg" alt="" width="1200" height="1500">`, formInHero: pageId === 'home' && placement === 'hero', formHtml: '', treatment, styleVars: heroStyle, focus: ev.hero?.focus || '' },
  credit: credit || null, countdownUnits: ['day', 'hour', 'minute', 'second'],
  thanks: { ...thanks, widgetHtml: widgetHtml(eventForIcs, { t: T, icsHref: 'event.ics', iconSprite: 'assets/icons/sprite.svg' }) },
  upgradeUrl: `${config.crowdellaUrl}/pricing/?utm_source=free-kit&utm_medium=preview&utm_campaign=${encodeURIComponent(ev.id)}`,
  links: { register: registerHref(pageId), calendar: 'event.ics', privacy: reg.privacyUrl === LEGAL_SITE ? 'privacy.html' : legalUrl(reg.privacyUrl), terms: reg.termsUrl === LEGAL_SITE ? 'terms.html' : legalUrl(reg.termsUrl),
    badge: `${config.crowdellaUrl}/?utm_source=free-kit&utm_medium=badge&utm_campaign=${encodeURIComponent(ev.id)}` },
  assets: { css: 'assets/css/site.css', locale: 'assets/js/locale.js', register: 'assets/js/register.js', countdown: 'assets/js/countdown.js', reveal: 'assets/js/reveal.js' },
  fontCss,
});

const partials = Object.fromEntries(readdirSync(join(SKILL, 'components')).filter((f) => f.endsWith('.html')).map((f) => [basename(f, '.html'), readFileSync(join(SKILL, 'components', f), 'utf8')]));
const render = createRenderer({ partials, strings: T, iconHref: 'assets/icons/sprite.svg' });
const d = { header: `header-${ev.design?.header || 'bar'}`, hero: `hero-${heroVariant}`, agenda: `agenda-${ev.design?.agenda || 'timeline'}`, speakers: `speakers-${ev.design?.speakers || 'grid'}`,
  card: `reg-card-${regState === 'email' ? 'sheets' : regState}` };
const regSection = 'register-section';
// Home sections follow the recipe (or the default order); a section only appears when it has content.
const present = { hero: true, countdown: true, about: true, description: true, keynote: keynotes.length > 0, themes: !!(ev.themes?.items ?? ev.themes)?.length, takeaways: !!(ev.takeaways?.items ?? ev.takeaways)?.length,
  speakers: others.length > 0, sponsors: has.sponsors, agenda: has.agenda, audience: !!(ev.audience?.roles ?? ev.audience)?.length, venue: true, faq: !!ev.faq?.length };
const onPages = ev.format === 'site' ? new Set(['agenda', 'venue', 'faq']) : new Set(); // these get their own page on a site
const COMPONENT = { hero: d.hero, speakers: d.speakers, agenda: d.agenda };
const useDescription = ev.format === 'landing' && typeof ev.description === 'string';
const homeOrder = (recipe?.home || config.defaultHome).map((k) => (k === 'about' && useDescription ? 'description' : k)).filter((k) => present[k] && !onPages.has(k)).map((k) => COMPONENT[k] || k);
if (placement === 'after-hero') homeOrder.splice(homeOrder.indexOf('countdown') + 1, 0, regSection);
if (placement === 'bottom') homeOrder.push(regSection); else homeOrder.push('cta-band');
const SECTIONS = { home: homeOrder };
if (ev.format === 'site') Object.assign(SECTIONS, { about: ['description', ...['takeaways', 'themes', 'audience'].filter((k) => present[k]), 'cta-band'], agenda: [d.agenda, 'cta-band'], speakers: [...(keynotes.length ? ['keynote'] : []), ...(others.length ? [d.speakers] : []), 'cta-band'],
  sponsors: ['sponsors', ...(ev.contacts?.length ? ['contact'] : []), 'cta-band'], venue: ['venue', 'faq', 'cta-band'], contact: ['contact', 'faq', 'cta-band'] });
// A form-first register page for campaigns (social, paid, email) on every multi-page site.
if (ev.format === 'site' && regState !== 'external') SECTIONS.register = ['register-page'];
if (placement === 'page') SECTIONS.register = ['register-page'];
if (!['external', 'closed'].includes(regState)) SECTIONS.thanks = ['thanks']; // external providers show their own confirmation
if (reg.privacyUrl === LEGAL_SITE) SECTIONS.privacy = ['legal'];
if (reg.termsUrl === LEGAL_SITE) SECTIONS.terms = ['legal'];
const LEGAL_PAGES = { privacy: 'privacy.html', terms: 'terms.html' };
const legalView = (kind) => {
  const L = JSON.parse(readFileSync(join(SKILL, 'legal', 'en.json'), 'utf8')), doc = L[kind];
  const fieldNames = fields.map((f) => (fieldLabels[f] || t(FIELD[f][0])).toLowerCase());
  const partnerNames = [...new Set([...(ev.partners || []).map((p) => p.name), ...sponsorGroups.flatMap((g) => g.items.map((x) => x.name))].filter((n) => n && n !== ev.organiser.name))];
  const contact = [h(ev.organiser.name), `<a href="mailto:${h(ev.organiser.email)}">${h(ev.organiser.email)}</a>`, ev.organiser.website ? `<a href="${h(ev.organiser.website)}" rel="noopener">${h(ev.organiser.website.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a>` : ''].filter(Boolean).join(' · ');
  const fill = (s) => h(s).replace(/\{(\w+)\}/g, (m, k) => ({ organiser: h(ev.organiser.name), event: h(ev.name), email: `<a href="mailto:${h(ev.organiser.email)}">${h(ev.organiser.email)}</a>`, contact,
    fields: h(fieldNames.length > 1 ? `${fieldNames.slice(0, -1).join(', ')} and ${fieldNames[fieldNames.length - 1]}` : fieldNames[0] || ''),
    partners: partnerNames.length ? h(` (${partnerNames.join(', ')})`) : '', storage: h(doc.storage?.[regState] || doc.storage?.sheets || ''), retention: h(reg.retention || doc.retention || ''),
    date: h(new Date().toISOString().slice(0, 10)) }[k] ?? m));
  const sections = doc.sections.map((sec) => ({ h: sec.h, p: [...sec.p, ...(sec.partner && reg.partnerConsent ? [sec.partner] : [])].map(fill) }))
    .map((sec) => (kind === 'terms' && sec.h === 'Your details' && reg.privacyUrl ? { ...sec, p: [`${sec.p[0].replace('privacy notice', `<a href="${h(legalHref(reg.privacyUrl, 'privacy.html'))}">privacy notice</a>`)}`] } : sec));
  return { title: doc.title, updated: h(L.updated).replace('{date}', new Date().toISOString().slice(0, 10)), intro: fill(doc.intro).replace(/&amp;/g, '&'), sections };
};

const written = [];
for (const [pageId, sections] of Object.entries(SECTIONS)) {
  if (!['thanks', 'register', 'privacy', 'terms'].includes(pageId) && !pageIds.includes(pageId)) continue;
  const v = view(pageId);
  if (LEGAL_PAGES[pageId]) { v.legal = legalView(pageId); v.page.title = `${v.legal.title} · ${ev.name}`; v.page.hasForm = false; }
  v.registration.cardHtml = render(d.card, v);
  if (v.hero.formInHero) v.hero.formHtml = v.registration.cardHtml;
  const html = render('layout', { ...v, headerHtml: render(d.header, v), mainHtml: sections.map((s) => render(s, v)).join('\n') });
  const name = pageId === 'thanks' ? 'thank-you.html' : pageId === 'register' ? 'register.html' : LEGAL_PAGES[pageId] || pagesAll[pageId][0];
  writeFileSync(join(STAGE, name), html); written.push(name);
}

// Icons: one sprite with only the icons the pages use
const used = new Set();
for (const f of written) for (const m of readFileSync(join(STAGE, f), 'utf8').matchAll(/sprite\.svg#([a-z0-9-]+)/g)) used.add(m[1]);
const symbols = [...used].sort().map((n) => {
  const p = n.startsWith('brand-') ? join(ENGINE, 'assets', 'icons', 'tabler', 'outline', `${n}.svg`) : join(ENGINE, 'assets', 'icons', 'lucide', `${n}.svg`);
  if (!existsSync(p)) die(`icon "${n}" is not registered in design-engine (npm run add-icon -- lucide ${n})`);
  const svg = readFileSync(p, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const root = svg.match(/<svg\b([^>]*)>/)[1];
  const keep = ['viewBox', 'fill', 'stroke', 'stroke-linecap', 'stroke-linejoin'].map((k) => (root.match(new RegExp(`\\s${k}="[^"]*"`)) || [''])[0]).join('');
  return `<symbol id="${n}"${keep}>${svg.replace(/^[\s\S]*?<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim()}</symbol>`;
});
writeFileSync(join(STAGE, 'assets/icons/sprite.svg'), `<svg xmlns="http://www.w3.org/2000/svg" style="display:none"><!-- Lucide ${registry.sources['lucide-static']?.version} (ISC; some icons MIT). See THIRD_PARTY_NOTICES.md -->${symbols.join('')}</svg>\n`);
// Inline each page's icons: browsers block <use href="file.svg#id"> on pages opened from disk (file://), so a preview
// would show empty icons. Each page carries only the symbols it uses; the sprite file stays for anything that links it.
const symbolById = Object.fromEntries([...used].sort().map((n, i) => [n, symbols[i]]));
for (const f of written.filter((x) => x.endsWith('.html'))) {
  const file = join(STAGE, f);
  let html = readFileSync(file, 'utf8');
  const ids = [...new Set([...html.matchAll(/assets\/icons\/sprite\.svg#([a-z0-9-]+)/g)].map((m) => m[1]))];
  if (!ids.length) continue;
  html = html.replace(/(?:\.\.\/)*assets\/icons\/sprite\.svg#/g, '#')
    .replace(/<body\b[^>]*>/, (m) => `${m}<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">${ids.map((id) => symbolById[id]).join('')}</svg>`);
  writeFileSync(file, html);
}
writeFileSync(join(STAGE, 'event.ics'), buildIcs(eventForIcs, { url: ev.url }));
copyFileSync(join(ENGINE, 'THIRD_PARTY_NOTICES.md'), join(STAGE, 'THIRD_PARTY_NOTICES.md'));
writeFileSync(join(STAGE, MARKER), JSON.stringify({ id: ev.id, kit: 'free', version: config.version, status: preview ? 'preview' : 'publish', registration: regState, builtAt: new Date().toISOString() }, null, 2));

// ---------- checks run on the staged site; the live folder is only replaced if they pass ----------
let failed = false;
const results = [];
for (const [script, args] of [['check-icons.mjs', [STAGE]], ['check-fonts.mjs', [STAGE]], ['check-licences.mjs', ['--site', STAGE]]]) {
  const r = spawnSync('node', [join(ENGINE, 'scripts', script), ...args], { encoding: 'utf8' });
  if (r.status !== 0) { failed = true; console.error((r.stdout + r.stderr).replaceAll(STAGE, OUT)); } else results.push((r.stdout + r.stderr).trim().split('\n').pop().replace(/^✓\s*/, ''));
}
if (failed) die('Site checks failed (see above). The previous build was left untouched.');

// Swap: staged → live, then remove the old build.
const OLD = `${OUT}.previous-${process.pid}`;
if (existsSync(OUT)) renameSync(OUT, OLD);
renameSync(STAGE, OUT); STAGE = null;
rmSync(OLD, { recursive: true, force: true });

ok(`${ev.format === 'site' ? 'Event website' : 'Landing page'} "${ev.name}" (${htmlLang}) → ${OUT}`);
ok(`Pages: ${written.join(', ')} · event.ics · ${used.size} icons · fonts: ${[headingFamily, bodyFamily, T._meta.font].filter(Boolean).join(', ')}`);
ok(`Registration: ${{ sheets: 'built-in form → Google Sheet', email: 'built-in form → your inbox (Web3Forms free plan: 250 registrations a month; keep the emails, Web3Forms keeps 30 days)', external: `link to ${provider} (they handle registration and confirmation; no thank-you page)`, inactive: 'INACTIVE (preview)', closed: 'CLOSED (message shown, no form)' }[regState]}${['external', 'closed'].includes(regState) ? '' : ` · thank-you text: ${thankYou ? "organiser's" : preview ? 'placeholder (preview only)' : 'neutral fallback'}`}`);
results.forEach((r) => ok(r));
if (mode === 'sheets') console.log(`\nGoogle Sheets: make the organiser's ready-to-paste script with  node ${join(SKILL, '..', 'sheets-registration', 'scripts', 'make-script.mjs')} ${file} --sheet "<their sheet link>" [--notify <their email>]  (fills in the sheet, event id and required fields; rerun it if the form's required fields change).`);
if (upgrades.length) console.log(`\n↑ Skipped, available with Crowdella (${config.crowdellaUrl}/pricing/):\n${upgrades.map((k) => `  - ${k}: ${config.upgradeKeys[k]}`).join('\n')}`);
if (noPrivacy) warn('published without a privacy policy link (registration.privacyUrl "none", the organiser\'s choice): the form collects personal data, so a privacy notice is usually expected by law');
if (SECTIONS.privacy || SECTIONS.terms) ok(`Generated ${[SECTIONS.privacy && 'privacy.html', SECTIONS.terms && 'terms.html'].filter(Boolean).join(' and ')} from the kit's starting-point template: show them to the organiser and suggest a legal review (not legal advice)`);
{ // every outside link on the site, for the organiser to confirm (assistants must not guess links)
  const links = [];
  (function walk(v, path) {
    if (typeof v === 'string') { if (/^(https?:\/\/|mailto:)/.test(v)) links.push(`${path}: ${v}`); }
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!k.startsWith('_') && !['src', 'image', 'logo', 'photo', 'endpoint', 'accessKey'].includes(k)) walk(x, path ? `${path}.${k}` : k);
  })(ev, '');
  if (links.length) console.log(`\nLinks on this site (confirm each one with the organiser; never guess a link):\n  - ${links.join('\n  - ')}`);
}
if (preview) console.log('\nPREVIEW build: not ready to publish. ' + (missingPrivacy ? 'Add the privacy policy link (registration.privacyUrl, or "site" to generate one) and rebuild. ' : '') + (regState !== 'inactive' ? 'Rebuild without --preview to publish.' : mode === 'email' ? 'Add your Web3Forms access key as registration.accessKey and rebuild.' : mode === 'sheets' ? 'Add your Apps Script /exec URL as registration.endpoint (sheets-registration/SETUP.md) and rebuild.' : 'Choose a registration route (Google Sheets or an external page) and rebuild.') + (thankYou || regState === 'external' ? '' : ' Add registration.thankYouMessage to replace the thank-you placeholder.'));
else console.log(`\nReady to publish: node ${join(SKILL, 'scripts', 'publish.mjs')} ${OUT} --to <netlify|surge|zip>  (Netlify Drop, Surge, or a zip for their own host).`);
