#!/usr/bin/env node
// calendar-file: build a standards-compliant .ics file (RFC 5545) and add-to-calendar links for an event,
// with Let's Calendar branding. No dependencies.
//
// CLI:  node scripts/ics.mjs <event.json> [--out event.ics] [--url https://event.page] [--links]
// Lib:  import { buildIcs, calendarLinks, widgetHtml } from './ics.mjs'
//
// event.json needs: id, name, start, end (ISO 8601 with offset or Z), timezone (IANA), and optionally
// summary, lang, venue {name,address,city,country}, online {platform}, organiser {name,email}.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const branding = JSON.parse(readFileSync(join(HERE, '..', 'branding.json'), 'utf8'));

const utc = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error(`Invalid date: ${iso}`);
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); // 20270121T010000Z
};
// RFC 5545 §3.3.11: escape backslash, semicolon, comma, newline.
const esc = (s = '') => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// RFC 5545 §3.1: fold lines longer than 75 octets (UTF-8 aware), continuation lines start with a space.
function fold(line) {
  const bytes = Buffer.from(line, 'utf8');
  if (bytes.length <= 75) return line;
  const out = []; let cur = ''; let len = 0; let limit = 75;
  for (const ch of line) {
    const n = Buffer.byteLength(ch, 'utf8');
    if (len + n > limit) { out.push(cur); cur = ''; len = 0; limit = 74; } // 74 + leading space = 75
    cur += ch; len += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}
export const locationOf = (e) => {
  if (e.venue?.name || e.venue?.address) return [e.venue.name, e.venue.address, e.venue.city, e.venue.country].filter(Boolean).join(', ');
  if (e.online?.platform) return `Online (${e.online.platform})`;
  return '';
};
export function descriptionOf(e, url) {
  const brand = branding.letsCalendarUrl ? `${branding.addedWith}: ${branding.letsCalendarUrl}` : branding.addedWith;
  return [e.summary, url, '', `— ${brand}`].filter((x) => x !== undefined && x !== null).join('\n').replace(/\n{3,}/g, '\n\n');
}

export function buildIcs(e, { url = e.url, now = new Date() } = {}) {
  for (const k of ['id', 'name', 'start', 'end']) if (!e[k]) throw new Error(`event.${k} is required for the .ics file`);
  if (new Date(e.end) <= new Date(e.start)) throw new Error('event.end must be after event.start');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:${branding.productId}`, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.id}@events.letscalendar`,
    `DTSTAMP:${utc(now.toISOString())}`,
    `DTSTART:${utc(e.start)}`,
    `DTEND:${utc(e.end)}`,
    `SUMMARY:${esc(e.name)}`,
    `DESCRIPTION:${esc(descriptionOf(e, url))}`,
  ];
  const loc = locationOf(e);
  if (loc) lines.push(`LOCATION:${esc(loc)}`);
  if (url) lines.push(`URL:${url}`);
  if (e.organiser?.email) lines.push(`ORGANIZER;CN=${esc(e.organiser.name || e.organiser.email)}:mailto:${e.organiser.email}`);
  if (e.lang) lines.push(`X-LETSCALENDAR-LANG:${e.lang}`);
  lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.name)}`, 'TRIGGER:-PT30M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

export function calendarLinks(e, { url = e.url } = {}) {
  const details = descriptionOf(e, url);
  const loc = locationOf(e);
  const q = (o) => Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  const msParams = { subject: e.name, startdt: new Date(e.start).toISOString(), enddt: new Date(e.end).toISOString(), body: details, location: loc, path: '/calendar/action/compose', rru: 'addevent' };
  return {
    google: `https://calendar.google.com/calendar/render?${q({ action: 'TEMPLATE', text: e.name, dates: `${utc(e.start)}/${utc(e.end)}`, details, location: loc, ctz: e.timezone })}`,
    outlook: `https://outlook.live.com/calendar/0/action/compose?${q(msParams)}`,
    office365: `https://outlook.office.com/calendar/0/action/compose?${q(msParams)}`,
  };
}

const h = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Add-to-calendar widget: plain links, no third-party script. `t` = UI strings for the page language. */
export function widgetHtml(e, { t, icsHref = 'event.ics', url, iconSprite } = {}) {
  const L = calendarLinks(e, { url });
  const icon = (name) => (iconSprite ? `<svg class="icon" aria-hidden="true"><use href="${iconSprite}#${name}"/></svg>` : '');
  const brand = branding.letsCalendarUrl
    ? `<a href="${h(branding.letsCalendarUrl)}" rel="noopener">${h(branding.poweredBy)}</a>`
    : h(branding.poweredBy);
  return `<div class="addcal">
  <p class="addcal__title">${icon('calendar-plus')}${h(t['cta.add_to_calendar'])}</p>
  <ul class="addcal__list" role="list">
    <li><a href="${h(L.google)}" target="_blank" rel="noopener">${h(t['cal.google'])}</a></li>
    <li><a href="${h(L.outlook)}" target="_blank" rel="noopener">${h(t['cal.outlook'])}</a></li>
    <li><a href="${h(L.office365)}" target="_blank" rel="noopener">${h(t['cal.office365'])}</a></li>
    <li><a href="${h(icsHref)}" download>${h(t['cal.ics'])}</a></li>
  </ul>
  <p class="addcal__brand">${brand}</p>
</div>`;
}

// CLI
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [file, ...rest] = process.argv.slice(2);
  if (!file) { console.error('Usage: ics.mjs <event.json> [--out event.ics] [--url <page url>] [--links]'); process.exit(1); }
  const opt = (k) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : undefined; };
  const e = JSON.parse(readFileSync(file, 'utf8'));
  const url = opt('url') || e.url;
  if (rest.includes('--links')) { console.log(JSON.stringify(calendarLinks(e, { url }), null, 2)); process.exit(0); }
  const out = opt('out') || 'event.ics';
  writeFileSync(out, buildIcs(e, { url }));
  console.log(`✓ ${out}`);
}
