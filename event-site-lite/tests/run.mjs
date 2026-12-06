#!/usr/bin/env node
// event-site-lite self-test: builds both examples, checks output, and checks the validator refuses bad input.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'esl-'));
const build = (eventPath, out, extra = []) => spawnSync('node', [join(SKILL, 'scripts', 'build.mjs'), eventPath, '--out', out, ...extra], { encoding: 'utf8' });
const variant = (patch, name) => {
  const e = JSON.parse(readFileSync(join(SKILL, 'examples', 'summit-en.json'), 'utf8'));
  const p = join(tmp, `${name}.json`); writeFileSync(p, JSON.stringify(patch(e))); return p;
};
let failed = 0;
const t = (name, fn) => { try { fn(); console.log(`PASS  ${name}`); } catch (e) { failed++; console.log(`FAIL  ${name}\n      ${e.message.split('\n').slice(0, 6).join('\n      ')}`); } };
const expect = (c, m) => { if (!c) throw new Error(m); };

t('English 6-page site builds and passes checks', () => {
  const r = build(join(SKILL, 'examples', 'summit-en.json'), join(tmp, 'en'));
  expect(r.status === 0, r.stdout + r.stderr);
  for (const f of ['index.html', 'about.html', 'agenda.html', 'speakers.html', 'venue.html', 'contact.html', 'thank-you.html', 'event.ics', 'assets/css/site.css', 'assets/icons/sprite.svg', 'THIRD_PARTY_NOTICES.md'])
    expect(existsSync(join(tmp, 'en', f)), `missing ${f}`);
  const home = readFileSync(join(tmp, 'en', 'index.html'), 'utf8');
  expect(home.includes('Built with Crowdella') && home.includes('utm_source=free-kit'), 'badge with UTM missing');
  expect(/<input id="f-consent" name="consent" type="checkbox" required/.test(home) && !/f-consent[^>]*checked/.test(home), 'consent must be unticked and required');
  expect(home.includes('href="https://example.org/privacy"'), 'privacy link missing from consent');
});
t('Japanese landing page builds with Japanese UI text and times', () => {
  const r = build(join(SKILL, 'examples', 'webinar-ja.json'), join(tmp, 'ja'));
  expect(r.status === 0, r.stdout + r.stderr);
  const html = readFileSync(join(tmp, 'ja', 'index.html'), 'utf8');
  expect(html.includes('<html lang="ja"') && html.includes('今すぐ申し込む') && html.includes('10:00～10:45 JST'), 'Japanese text or time missing');
  expect(html.includes('noto-sans-jp'), 'Japanese font not linked');
  expect(!existsSync(join(tmp, 'ja', 'agenda.html')), 'landing page must be one page');
});
t('.ics carries Let\'s Calendar branding', () => {
  const ics = readFileSync(join(tmp, 'en', 'event.ics'), 'utf8').replace(/\r\n /g, ''); // unfold RFC 5545 continuation lines
  expect(ics.includes("PRODID:-//Let's Calendar//") && ics.includes("Added with Let's Calendar") && ics.includes('DTSTART:20270304T010000Z'), ics.slice(0, 400));
});
t('premium design variant is refused with upgrade hint', () => {
  const r = build(variant((e) => ({ ...e, design: { hero: 'video' } }), 'v1'), join(tmp, 'x1'));
  expect(r.status === 1 && /not in the free kit/.test(r.stderr) && /with Crowdella: video/.test(r.stderr), r.stderr);
});
t('missing privacy policy is refused', () => {
  const r = build(variant((e) => ({ ...e, registration: { ...e.registration, privacyUrl: '' } }), 'v2'), join(tmp, 'x2'));
  expect(r.status === 1 && /privacyUrl/.test(r.stderr), r.stderr);
});
t('invalid time zone and offset-less dates are refused', () => {
  const r = build(variant((e) => ({ ...e, timezone: 'Singapore Time', start: '2027-03-04T09:00:00' }), 'v3'), join(tmp, 'x3'));
  expect(r.status === 1 && /IANA/.test(r.stderr) && /UTC offset/.test(r.stderr), r.stderr);
});
t('unsupported language is refused', () => {
  const r = build(variant((e) => ({ ...e, lang: 'it' }), 'v4'), join(tmp, 'x4'));
  expect(r.status === 1 && /not supported/.test(r.stderr), r.stderr);
});
t('font that is not self-hosted is refused with match-font hint', () => {
  const r = build(variant((e) => ({ ...e, brand: { ...e.brand, headingFont: 'Proxima Nova' } }), 'v5'), join(tmp, 'x5'));
  expect(r.status === 1 && /match-font/.test(r.stderr), r.stderr);
});
t('second event in the same folder is refused (one event per free project)', () => {
  const r = build(variant((e) => ({ ...e, id: 'another-event-2027' }), 'v6'), join(tmp, 'en'));
  expect(r.status === 1 && /free kit covers one event/.test(r.stderr), r.stderr);
});
t('rebuilding the same event in its folder is allowed', () => {
  const r = build(join(SKILL, 'examples', 'summit-en.json'), join(tmp, 'en'));
  expect(r.status === 0, r.stderr);
});
process.exit(failed ? 1 : 0);
