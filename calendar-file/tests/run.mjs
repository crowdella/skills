#!/usr/bin/env node
import { buildIcs, calendarLinks, widgetHtml } from '../scripts/ics.mjs';
const e = { id: 'evt-1', name: 'Café, Talk; Q&A\nNight', summary: 'Line one, with comma.\nLine two — 日本語のテキストが長く続く場合でも正しく折り返されることを確認します。', start: '2027-01-21T10:00:00+09:00', end: '2027-01-21T11:00:00+09:00', timezone: 'Asia/Tokyo', online: { platform: 'Zoom' }, url: 'https://x.example/e' };
let failed = 0;
const t = (n, f) => { try { f(); console.log(`PASS  ${n}`); } catch (err) { failed++; console.log(`FAIL  ${n}\n      ${err.message}`); } };
const ok = (c, m) => { if (!c) throw new Error(m); };
const ics = buildIcs(e, { now: new Date('2026-12-05T00:00:00Z') });
const lines = ics.split('\r\n');
t('CRLF line endings only', () => ok(!ics.replace(/\r\n/g, '').includes('\n'), 'bare LF found'));
t('no line over 75 octets', () => ok(lines.every((l) => Buffer.byteLength(l) <= 75), lines.find((l) => Buffer.byteLength(l) > 75)));
t('UTC times', () => ok(ics.includes('DTSTART:20270121T010000Z') && ics.includes('DTEND:20270121T020000Z'), 'times'));
t('text escaped', () => ok(ics.replace(/\r\n /g, '').includes('SUMMARY:Café\\, Talk\\; Q&A\\nNight'), 'escaping'));
t('branding present', () => ok(ics.includes("PRODID:-//Let's Calendar//") && ics.replace(/\r\n /g, '').includes("Added to your calendar with Let's Calendar"), 'brand'));
t('end before start refused', () => { let threw = false; try { buildIcs({ ...e, end: e.start }); } catch { threw = true; } ok(threw, 'no error'); });
t('calendar links', () => { const L = calendarLinks(e); ok(L.google.includes('dates=20270121T010000Z%2F20270121T020000Z') && L.outlook.startsWith('https://outlook.live.com/') && L.office365.startsWith('https://outlook.office.com/'), JSON.stringify(L)); });
t('widget escapes and brands', () => { const w = widgetHtml({ ...e, name: '<script>' }, { t: { 'cta.add_to_calendar': 'Add', 'cal.google': 'G', 'cal.outlook': 'O', 'cal.office365': 'M', 'cal.ics': 'I' } }); ok(!w.includes('<script>') && w.includes('Add to calendar powered by Let&#39;s Calendar'), w); });
process.exit(failed ? 1 : 0);
