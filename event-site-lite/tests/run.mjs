#!/usr/bin/env node
// event-site-lite self-test: examples, registration states, thank-you text, safe builds, date handling.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdtempSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
process.env.CROWDELLA_KIT_EXAMPLES = '1'; // the kit's own examples use example.com links; real builds refuse them

const SKILL = join(dirname(fileURLToPath(import.meta.url)), '..');
const COLOUR = await import(pathToFileURL(join(SKILL, '..', 'design-engine', 'tokens', 'colour.mjs')).href);
const ENGINE = join(SKILL, '..', 'design-engine');
const tmp = mkdtempSync(join(tmpdir(), 'esl-'));
mkdirSync(join(tmp, 'img')); for (const f of readdirSync(join(SKILL, 'examples', 'img'))) copyFileSync(join(SKILL, 'examples', 'img', f), join(tmp, 'img', f));
const build = (eventPath, out, extra = []) => spawnSync('node', [join(SKILL, 'scripts', 'build.mjs'), eventPath, '--out', out, ...extra], { encoding: 'utf8' });
const example = (n) => JSON.parse(readFileSync(join(SKILL, 'examples', n), 'utf8'));
let n = 0;
const write = (ev) => { const p = join(tmp, `ev${++n}.json`); writeFileSync(p, JSON.stringify(ev)); return p; };
const summit = (patch = (e) => e) => write(patch(example('summit-en.json')));
const SHEETS_URL = 'https://script.google.com/macros/s/AKfycbTEST123/exec';
const withSheets = (e) => ({ ...e, registration: { ...e.registration, mode: 'sheets', endpoint: SHEETS_URL } });
const read = (dir, f) => readFileSync(join(dir, f), 'utf8');
let failed = 0;
const t = (name, fn) => { try { fn(); console.log(`PASS  ${name}`); } catch (e) { failed++; console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 8).join('\n      ')}`); } };
const expect = (c, m) => { if (!c) throw new Error(m); };
const okBuild = (r) => expect(r.status === 0, r.stdout + r.stderr);
const unfold = (ics) => ics.replace(/\r\n /g, '');
const utc = (iso) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

// ---------- shipped examples ----------
t('English example builds (Sheets chosen, no endpoint yet → preview with registration inactive)', () => {
  const out = join(tmp, 'ex-en'); const r = build(join(SKILL, 'examples', 'summit-en.json'), out); okBuild(r);
  for (const f of ['index.html', 'agenda.html', 'speakers.html', 'venue.html', 'thank-you.html', 'event.ics', 'assets/css/site.css', 'assets/icons/sprite.svg', 'THIRD_PARTY_NOTICES.md'])
    expect(existsSync(join(out, f)), `missing ${f}`);
  const home = read(out, 'index.html');
  expect(home.includes('data-registration-inactive') && home.includes('noindex') && home.includes('preview-banner'), 'inactive preview markers missing');
  expect(!home.includes('data-register ') && !existsSync(join(out, 'assets/js/register.js')), 'inactive preview must not ship a live form');
  expect(home.includes('Built with Crowdella') && home.includes('utm_source=free-kit'), 'badge with UTM missing');
});
t('Japanese example builds (external Zoom registration link)', () => {
  const out = join(tmp, 'ex-ja'); okBuild(build(join(SKILL, 'examples', 'webinar-ja.json'), out));
  const html = read(out, 'index.html');
  expect(html.includes('<html lang="ja"') && html.includes('10:00～10:45 JST') && html.includes('noto-sans-jp'), 'Japanese text, time or font missing');
  expect(html.includes('href="https://events.mednova.example/zoom-register"') && html.includes('Zoomで申し込む') && html.includes('お申し込みと確認はZoomで行われます'), 'external link or provider note missing');
});

// ---------- three registration states ----------
t('state 1, Sheets configured: live form, consent unticked + privacy link, new error messages, no preview markers', () => {
  const out = join(tmp, 'st-sheets'); okBuild(build(summit(withSheets), out));
  const home = read(out, 'index.html');
  expect(home.includes(`data-endpoint="${SHEETS_URL}"`) && existsSync(join(out, 'assets/js/register.js')), 'form or script missing');
  expect(/<input id="f-consent" name="consent" type="checkbox" required/.test(home) && !/f-consent[^>]*checked/.test(home), 'consent must be unticked and required');
  expect(home.includes('href="https://example.org/privacy"'), 'privacy link missing');
  expect(home.includes('data-msg-ratelimited="Lots of people') && home.includes('data-msg-unavailable="Registration isn'), 'actionable error messages missing');
  expect(!home.includes('noindex') && !home.includes('preview-banner') && !home.includes('data-registration-inactive'), 'publish build must not carry preview markers');
});
t('state 2, external link: Register goes to the provider, no form, no thank-you page, no form script', () => {
  const out = join(tmp, 'st-ext');
  okBuild(build(summit((e) => ({ ...e, registration: { mode: 'external', externalUrl: 'https://forms.example.com/r/abc' } })), out));
  const home = read(out, 'index.html'), agenda = read(out, 'agenda.html');
  expect(home.includes('Registration and confirmation are handled by forms.example.com.'), 'provider note missing (provider from host name)');
  expect((home.match(/href="https:\/\/forms\.example\.com\/r\/abc"/g) || []).length >= 3 && agenda.includes('href="https://forms.example.com/r/abc"'), 'Register links must go to the external page on every page');
  expect(!home.includes('data-register') && !existsSync(join(out, 'thank-you.html')) && !existsSync(join(out, 'assets/js/register.js')), 'no built-in form expected');
});
t('state 3, nothing chosen: preview, registration visibly inactive, disabled inputs', () => {
  const out = join(tmp, 'st-none');
  const r = build(summit((e) => ({ ...e, registration: { privacyUrl: 'https://example.org/privacy' } })), out); okBuild(r);
  const home = read(out, 'index.html');
  expect(/No registration route chosen/.test(r.stderr), 'should warn');
  expect(home.includes('Registration isn&#39;t connected yet') && /<input type="email" disabled/.test(home) && /type="button" disabled/.test(home), 'inactive block not visible/disabled');
});
t('bad registration settings are refused with the fix', () => {
  let r = build(summit((e) => ({ ...e, registration: { mode: 'external', externalUrl: 'http://insecure.example/r' } })), join(tmp, 'x-r1'));
  expect(r.status === 1 && /externalUrl must be the https/.test(r.stderr), r.stderr);
  r = build(summit((e) => ({ ...e, registration: { ...e.registration, mode: 'sheets', endpoint: 'https://docs.google.com/spreadsheets/d/abc/edit' } })), join(tmp, 'x-r2'));
  expect(r.status === 1 && /ending in \/exec/.test(r.stderr), r.stderr);
  r = build(summit((e) => ({ ...withSheets(e), registration: { ...withSheets(e).registration, privacyUrl: '' } })), join(tmp, 'x-r3'));
  expect(r.status === 0 && /no privacy policy link yet/.test(r.stderr) && /PREVIEW build: not ready to publish\. Add the privacy policy link/.test(r.stdout), r.stdout + r.stderr);
  { const h = read(join(tmp, 'x-r3'), 'index.html'); expect(h.includes('class="preview-banner') || /Preview: not ready to publish/.test(h), 'preview banner when privacy link is missing'); expect(/privacy policy/.test(h) && !/href=""/.test(h), 'consent text without an empty link'); }
  r = build(summit((e) => ({ ...e, registration: { mode: 'eventbrite' } })), join(tmp, 'x-r4'));
  expect(r.status === 1 && /registration.mode must be/.test(r.stderr), r.stderr);
});

// ---------- thank-you text ----------
const EMAIL_WORDS = /e-?mail|inbox|join link|correo|E-Mail|メール|이메일|邮件|参会链接|参加用リンク|참가 링크/i;
t('publish build without a message: neutral fallback, no placeholder, no email/join-link claim', () => {
  const out = join(tmp, 'ty-fallback');
  okBuild(build(summit((e) => { const x = withSheets(e); delete x.registration.thankYouMessage; return x; }), out));
  const ty = read(out, 'thank-you.html');
  expect(ty.includes('Thanks for registering. Add this event to your calendar.'), 'fallback missing');
  expect(!ty.includes('[Add how attendees') && !ty.includes('data-organiser-placeholder'), 'placeholder leaked into publish build');
  const body = ty.replace(/<a [^>]*>[^<]*<\/a>/g, '').replace(/<[^>]+>/g, ' ');
  expect(!EMAIL_WORDS.test(body), `implies an email: ${body.match(EMAIL_WORDS)}`);
  expect(ty.includes('class="addcal"'), 'Add to Calendar widget must stay');
});
t('fallback text in all 7 languages never mentions email or join links', () => {
  for (const f of readdirSync(join(ENGINE, 'i18n'))) {
    const s = JSON.parse(readFileSync(join(ENGINE, 'i18n', f), 'utf8'));
    expect(!EMAIL_WORDS.test(s['thanks.fallback']), `${f}: ${s['thanks.fallback']}`);
    expect(!('thanks.body' in s) && !('thanks.body_in_person' in s), `${f}: old email-implying strings still present`);
  }
});
t('Japanese publish build without a message uses the Japanese fallback', () => {
  const out = join(tmp, 'ty-ja');
  okBuild(build(write({ ...example('webinar-ja.json'), registration: { mode: 'sheets', endpoint: SHEETS_URL, privacyUrl: 'https://mednova.example/privacy', fields: ['last_name', 'first_name', 'email'] } }), out));
  const ty = read(out, 'thank-you.html');
  expect(ty.includes('お申し込みありがとうございます。このイベントをカレンダーに追加してください。') && !ty.includes('［参加方法'), 'Japanese fallback missing or placeholder leaked');
});
t('preview without a message shows the editable placeholder (organiser only)', () => {
  const out = join(tmp, 'ty-preview');
  okBuild(build(summit((e) => { const x = withSheets(e); delete x.registration.thankYouMessage; return x; }), out, ['--preview']));
  const ty = read(out, 'thank-you.html');
  expect(ty.includes('[Add how attendees will receive joining instructions]') && ty.includes('noindex') && ty.includes('preview-banner'), 'placeholder or preview markers missing');
});
t("organiser's message is rendered as escaped plain text, one paragraph per line", () => {
  const out = join(tmp, 'ty-custom');
  okBuild(build(summit((e) => ({ ...withSheets(e), registration: { ...withSheets(e).registration, thankYouMessage: 'Zoom will email your link.\n<script>alert(1)</script> See you there & bring questions.' } })), out));
  const ty = read(out, 'thank-you.html');
  expect(ty.includes('<p class="hero__lead">Zoom will email your link.</p>') && ty.includes('&lt;script&gt;alert(1)&lt;/script&gt; See you there &amp; bring questions.') && !ty.includes('<script>alert'), ty.match(/thanks__message[\s\S]{0,300}/)?.[0]);
});

// ---------- safe builds ----------
t('refuses a non-empty folder it does not own, and leaves it untouched', () => {
  const out = join(tmp, 'foreign'); mkdirSync(out); writeFileSync(join(out, 'notes.txt'), 'keep me');
  const r = build(summit(withSheets), out);
  expect(r.status === 1 && /not empty and wasn't created by this builder/.test(r.stderr), r.stderr);
  expect(readdirSync(out).join() === 'notes.txt' && read(out, 'notes.txt') === 'keep me', 'folder was modified');
  expect(!readdirSync(tmp).some((f) => f.startsWith('foreign.building')), 'staging folder left behind');
});
t('failed rebuild (missing image) keeps the previous working build byte-for-byte', () => {
  const out = join(tmp, 'rebuild'); okBuild(build(summit(withSheets), out));
  const before = read(out, 'index.html'); const files = readdirSync(out).sort().join();
  const r = build(summit((e) => ({ ...withSheets(e), name: 'Changed name', hero: { image: 'missing.jpg', alt: 'x' } })), out);
  expect(r.status === 1 && /image not found/.test(r.stderr) && /previous build was left untouched/.test(r.stderr), r.stderr);
  expect(read(out, 'index.html') === before && readdirSync(out).sort().join() === files, 'previous build changed');
  expect(!readdirSync(tmp).some((f) => f.startsWith('rebuild.building') || f.startsWith('rebuild.previous')), 'staging/previous folder left behind');
});
t('failed rebuild (validation error) keeps the previous build', () => {
  const out = join(tmp, 'rebuild'); const before = read(out, 'index.html');
  const r = build(summit((e) => ({ ...withSheets(e), end: '2027-03-03T09:00:00+08:00' })), out);
  expect(r.status === 1 && read(out, 'index.html') === before, r.stderr);
});
t('successful rebuild replaces the previous build', () => {
  const out = join(tmp, 'rebuild'); okBuild(build(summit((e) => ({ ...withSheets(e), name: 'Health AI Summit 2027 (updated)' })), out));
  expect(read(out, 'index.html').includes('Health AI Summit 2027 (updated)'), 'not replaced');
});
t('a different event cannot overwrite another event\'s folder (one event per folder; unlimited folders)', () => {
  const r = build(summit((e) => ({ ...withSheets(e), id: 'another-event-2027' })), join(tmp, 'rebuild'));
  expect(r.status === 1 && /Use a separate output folder for each event/.test(r.stderr) && !/upgrade|Crowdella account/i.test(r.stderr), r.stderr);
  okBuild(build(summit((e) => ({ ...withSheets(e), id: 'another-event-2027' })), join(tmp, 'another')));
});

// ---------- dates ----------
const kolkata = (e) => ({ ...withSheets(e), timezone: 'Asia/Kolkata', start: '2027-03-04T18:30:00+05:30', end: '2027-03-04T20:00:00+05:30',
  agenda: [{ start: '2027-03-04T18:30:00+05:30', end: '2027-03-04T19:15:00+05:30', type: 'keynote', title: 'Opening' }] });
t('Asia/Kolkata (+05:30): page, visitor-local and calendar all describe the same instant', () => {
  const out = join(tmp, 'kolkata'); okBuild(build(summit(kolkata), out));
  const home = read(out, 'index.html'), ics = unfold(read(out, 'event.ics'));
  const dt = home.match(/<time datetime="([^"]+)">/)[1], local = home.match(/data-local-time="([^"]+)"/)[1];
  expect(utc(dt) === '20270304T130000Z' && utc(local) === '20270304T130000Z' && ics.includes('DTSTART:20270304T130000Z') && ics.includes('DTEND:20270304T143000Z'), `${dt} ${local}`);
  expect(/6:30\s?[–-]\s?8:00\s?PM IST/.test(home), `page time text: ${home.match(/clock[\s\S]{0,200}?<span>([^<]*)/)?.[1]}`);
  const g = home.match(/calendar\.google\.com[^"]*dates=([^&"]+)/); // widget only on thank-you; check links there
  const ty = read(out, 'thank-you.html'); expect(decodeURIComponent(ty.match(/dates=([^&"]+)/)[1]) === '20270304T130000Z/20270304T143000Z', 'Google link dates');
});
t('wrong offset for the zone is refused with the correct local time', () => {
  const r = build(summit((e) => ({ ...kolkata(e), start: '2027-03-04T18:30:00+05:00' })), join(tmp, 'x-d1'));
  expect(r.status === 1 && /has offset \+05:00, but Asia\/Kolkata is \+05:30/.test(r.stderr) && /2027-03-04T19:00:00\+05:30/.test(r.stderr), r.stderr);
});
const nyDst = (e) => ({ ...withSheets(e), timezone: 'America/New_York', start: '2027-03-14T01:30:00-05:00', end: '2027-03-14T03:30:00-04:00', agenda: [] });
t('daylight-saving change (New York, 14 Mar 2027): one real hour, zone names shown on each side, calendar matches', () => {
  const out = join(tmp, 'dst'); okBuild(build(summit(nyDst), out));
  const home = read(out, 'index.html'), ics = unfold(read(out, 'event.ics'));
  expect(ics.includes('DTSTART:20270314T063000Z') && ics.includes('DTEND:20270314T073000Z'), 'calendar instants');
  expect(/1:30\s?AM EST – 3:30\s?AM EDT/.test(home), `page shows: ${home.match(/clock[\s\S]{0,200}?<span>([^<]*)/)?.[1]}`);
});
t('after the change, the old winter offset is refused', () => {
  const r = build(summit((e) => ({ ...nyDst(e), start: '2027-03-14T04:00:00-05:00', end: '2027-03-14T05:00:00-05:00' })), join(tmp, 'x-d2'));
  expect(r.status === 1 && /America\/New_York is -04:00/.test(r.stderr) && /daylight saving/.test(r.stderr), r.stderr);
});
t('missing zone, abbreviations and offset-less times are refused (event and agenda)', () => {
  const r = build(summit((e) => ({ ...withSheets(e), timezone: 'IST', start: '2027-03-04T09:00:00', agenda: [{ start: '2027-03-04T09:00', end: '2027-03-04T10:00:00+08:00', title: 'A' }] })), join(tmp, 'x-d3'));
  expect(r.status === 1 && /IANA time zone/.test(r.stderr) && /start "2027-03-04T09:00:00" must be ISO 8601 with a UTC offset/.test(r.stderr) && /agenda\[0\] "A" start/.test(r.stderr), r.stderr);
});
t('reversed event and agenda ranges are refused', () => {
  const r = build(summit((e) => ({ ...withSheets(e), end: '2027-03-04T08:00:00+08:00', agenda: [{ start: '2027-03-04T11:00:00+08:00', end: '2027-03-04T10:00:00+08:00', title: 'Backwards' }] })), join(tmp, 'x-d4'));
  expect(r.status === 1 && /end \(2027-03-04T08:00:00\+08:00\) must be after start/.test(r.stderr) && /"Backwards": end must be after start/.test(r.stderr), r.stderr);
});

// ---------- registration placement and organiser images ----------
const place = (p, extra = {}) => summit((e) => ({ ...withSheets(e), registration: { ...withSheets(e).registration, placement: p }, ...extra }));
const order = (html, a, b) => html.indexOf(a) > -1 && html.indexOf(b) > -1 && html.indexOf(a) < html.indexOf(b);
t('placement "bottom" (default) puts the form after the speakers', () => {
  const out = join(tmp, 'pl-b'); okBuild(build(summit(withSheets), out)); const h = read(out, 'index.html');
  expect(order(h, 'class="speakers', 'class="section register-band') && h.includes('id="register"') && existsSync(join(out, 'register.html')), 'order wrong');
});
t('placement "after-hero" puts the form straight after the hero', () => {
  const out = join(tmp, 'pl-a'); okBuild(build(place('after-hero'), out)); const h = read(out, 'index.html');
  expect(order(h, 'register-band', 'class="about') && h.includes('href="#register"'), 'form not after hero');
});
t('placement "hero" puts the form inside the hero and hides the hero Register button', () => {
  const out = join(tmp, 'pl-h'); okBuild(build(place('hero'), out)); const h = read(out, 'index.html');
  const hero = h.slice(h.indexOf('class="hero'), h.indexOf('</section>', h.indexOf('class="hero')));
  expect(hero.includes('register-form') && hero.includes('id="register"') && !h.includes('register-band') && (h.match(/id="register"/g) || []).length === 1, 'form not in hero');
});
t('placement "page" builds register.html and every Register link points there', () => {
  const out = join(tmp, 'pl-p'); okBuild(build(place('page'), out)); const h = read(out, 'index.html'), r = read(out, 'register.html');
  expect(r.includes('register-form') && r.includes('register.js') && !h.includes('register-form') && !h.includes('register.js') && h.includes('href="register.html"') && !h.includes('#register'), 'page placement wrong');
});
t('placement "page" is refused for a landing page', () => {
  const r = build(write({ ...withSheets(example('summit-en.json')), format: 'landing', registration: { ...withSheets(example('summit-en.json')).registration, placement: 'page' } }), join(tmp, 'pl-x'));
  expect(r.status === 1 && /needs format "site"/.test(r.stderr), r.stderr);
});
t('unknown placement is refused', () => {
  const r = build(place('sidebar'), join(tmp, 'pl-y')); expect(r.status === 1 && /registration.placement/.test(r.stderr), r.stderr);
});
t('no hero image: crowd art in the brand colours is generated; ticket shows day numerals', () => {
  const out = join(tmp, 'pl-art'); okBuild(build(summit((e) => ({ ...withSheets(e), hero: {}, design: { ...e.design, hero: 'split' } })), out)); const h = read(out, 'index.html'), svg = read(out, 'assets/img/crowd.svg');
  const ev = example('summit-en.json');
  expect(svg.toLowerCase().includes(ev.brand.primary.toLowerCase()) && h.includes('assets/img/crowd.svg') && /ticket__day[^>]*>4–5</.test(h), 'art or ticket missing');
});

t('poster hero: full-bleed photo under a brand wash (natural by default), title, date, time, venue and CTA; no photo credit by default', () => {
  const out = join(tmp, 'po-1'); okBuild(build(summit(withSheets), out)); const h = read(out, 'index.html');
  const hero = h.slice(h.indexOf('class="hero hero--poster'), h.indexOf('</section>', h.indexOf('hero--poster')));
  expect(hero.includes('hero--natural') && hero.includes('assets/img/conference-audience-headway.jpg') && hero.includes('hero__facts') && hero.includes('Marina Conference Centre') && hero.includes('btn--primary') && hero.includes('object-position: 50% 70%'), 'hero');
  expect(!h.includes('site-footer__credit'), 'no credit unless hero.credit is set');
});
t('countdown band is the second section on the home page, with its script; not on inner pages', () => {
  const out = join(tmp, 'po-2'); okBuild(build(summit(withSheets), out)); const h = read(out, 'index.html'), a = read(out, 'agenda.html');
  expect(order(h, 'hero--poster', 'data-countdown') && order(h, 'data-countdown', 'class="about') && h.includes('assets/js/countdown.js') && existsSync(join(out, 'assets/js/countdown.js')) && !a.includes('data-countdown') && h.includes('data-countdown-fallback'), 'countdown');
});
t('theme hooks: custom duotone colours and treatment are applied; bad values refused', () => {
  const out = join(tmp, 'po-3'); okBuild(build(summit((e) => ({ ...withSheets(e), hero: { ...e.hero, treatment: 'tint', duotone: { shadow: '#101820', highlight: '#F2AA4C' } } })), out));
  const h = read(out, 'index.html'); expect(h.includes('hero--tint') && h.includes('style="--duo-shadow:#101820;--duo-highlight:#F2AA4C"'), 'hooks');
  const r1 = build(summit((e) => ({ ...withSheets(e), hero: { ...e.hero, treatment: 'sepia' } })), join(tmp, 'po-4')); expect(r1.status === 1 && /hero.treatment/.test(r1.stderr), r1.stderr);
  const r2 = build(summit((e) => ({ ...withSheets(e), hero: { ...e.hero, duotone: { shadow: 'red' } } })), join(tmp, 'po-5')); expect(r2.status === 1 && /hero.duotone/.test(r2.stderr), r2.stderr);
});

// ---------- Indian B2B event patterns: partners, sections, form, closed state, upgrade hooks ----------
const conclave = (patch = (e) => e) => write(patch(example('conclave-in.json')));
t('conclave example: partner strip, form in hero with B2B fields and labels, optional partner consent, sections in order', () => {
  const out = join(tmp, 'cv-1'); okBuild(build(conclave((e) => ({ ...e, registration: { ...e.registration, endpoint: SHEETS_URL } })), out)); const h = read(out, 'index.html');
  expect(h.includes('class="topbar"') && h.includes('In association with') && h.includes('Cloudline'), 'co-branding');
  const hero = h.slice(h.indexOf('class="hero hero--poster'), h.indexOf('</section>', h.indexOf('hero--poster')));
  for (const f of ['first_name', 'last_name', 'email', 'phone', 'company', 'job_title', 'department', 'address']) expect(hero.includes(`name="${f}"`), 'field ' + f);
  expect(hero.includes('>Contact number') && hero.includes('>Company name') && hero.includes('>Job title') && /name="department"(?![^>]*required)/.test(hero) && /name="address"(?![^>]*required)/.test(hero) && /name="phone"[^>]*required/.test(hero), 'labels/required');
  expect(/I agree to the <a href="https:\/\/example\.com\/terms"[^>]*>terms<\/a> and the <a href="https:\/\/example\.com\/privacy"[^>]*>privacy policy<\/a>, and to the processing of my data/.test(hero), 'consent with terms');
  expect(/name="partner_consent" type="checkbox">/.test(hero) && !/name="partner_consent"[^>]*required/.test(hero), 'partner consent optional');
  expect(hero.includes('5th Edition') && hero.includes('#FinTechConclave') && hero.includes('followed by networking dinner'), 'hero extras');
  expect(order(h, 'data-countdown', 'You&#39;re invited') && order(h, 'You&#39;re invited', 'class="section takeaways') && order(h, 'takeaways', 'class="section audience') && order(h, 'audience', 'class="speakers'), 'section order');
  expect(h.includes('Be a sponsor') && h.includes('href="https://example.com/speak" rel="noopener"'), 'nav links');
  expect(h.includes('Join us in Mumbai') && h.includes('Reserve your seat'), 'closing');
  expect(h.includes('aria-label="LinkedIn"') && read(out, 'assets/icons/sprite.svg').includes('id="brand-linkedin"'), 'social');
});
t('themes render as cards with an icon each, without decorative numbers', () => {
  const out = join(tmp, 'cv-2'); okBuild(build(conclave((e) => ({ ...e, themes: [{ title: 'AI at scale' }, { title: 'Cyber resilience', text: 'From compliance to confidence.' }] })), out));
  const h = read(out, 'index.html'); expect(/<span class="theme__icon"><svg class="icon"[^>]*><use href="#layers"\/><\/svg><\/span><h3 class="theme__title">AI at scale<\/h3>/.test(h) && h.includes('Cyber resilience') && !h.includes('theme__num'), 'themes');
});
t('speakers without photos get abstract artwork with their initials (labelled in previews); the keynote is led by its session', () => {
  const out = join(tmp, 'sp-text'); okBuild(build(summit(), out));
  const h = read(out, 'index.html');
  expect(/class="speaker"/.test(h) && /<div class="art art--\d"><span class="art__mono" aria-hidden="true">[A-Z]{1,2}<\/span><span class="art__tag">/.test(h) && !h.includes('avatar--tile'), 'art speaker cards in preview');
  expect(/<p class="keynote__session">/.test(h) && h.indexOf('keynote__session') < h.indexOf('keynote__name') && h.includes('keynote__frame'), 'keynote layout');
  const pub = join(tmp, 'sp-pub'); okBuild(build(summit(withSheets), pub)); const p = read(pub, 'index.html');
  expect(p.includes('art__mono') && !p.includes('art__tag'), 'published build keeps the artwork but drops the "replace" label');
});
t('photo-led sections: collage uses the organiser\'s photos, keynote band and blurred audience panel borrow from them, icons per item, reveal script', () => {
  const out = join(tmp, 'pl-1'); okBuild(build(conclave((e) => ({ ...e, gallery: [{ src: 'img/audience-stage-kevin-gonzalez.jpg', alt: 'Last year on stage' }], takeaways: [{ title: 'One', text: 'x', icon: 'rocket' }, 'Two'], audience: [{ label: 'CIO', icon: 'briefcase' }, 'CTO'] })), out));
  const a = read(out, 'about.html'), h = read(out, 'index.html');
  expect(/class="collage__item"><img src="assets\/img\/audience-stage-kevin-gonzalez.jpg" alt="Last year on stage"/.test(a), 'collage photo');
  expect(a.includes('#rocket') && a.includes('#sparkles') || a.includes('#lightbulb'), 'item icons with defaults');
  expect(a.includes('audience--photo') && a.includes('#briefcase') && a.includes('>CIO</li>'), 'audience panel');
  expect(h.includes('keynote--band') && h.includes('assets/js/reveal.js') && existsSync(join(out, 'assets/js/reveal.js')), 'keynote band and reveal');
  const r = build(conclave((e) => ({ ...e, takeaways: [{ title: 'One', icon: 'unicorn' }] })), join(tmp, 'pl-2'));
  expect(r.status === 1 && /icon "unicorn" is not in the kit's icon set/.test(r.stderr), r.stderr);
  const r2 = build(conclave((e) => ({ ...e, gallery: [{ src: 'img/audience-stage-kevin-gonzalez.jpg' }] })), join(tmp, 'pl-3'));
  expect(r2.status === 1 && /gallery/.test(r2.stderr), r2.stderr);
});
t('motion layer: page cross-fades, overlay keynote band, rolling countdown; hero text never starts invisible; reduced motion respected', () => {
  const out = join(tmp, 'mo-1'); okBuild(build(summit(), out));
  const css = read(out, 'assets/css/site.css'), js = read(out, 'assets/js/reveal.js'), cd = read(out, 'assets/js/countdown.js');
  expect(css.includes('@view-transition { navigation: auto; }') && css.includes('animation-timeline: view()') && css.includes('.rv-on .keynote--band { position: sticky;'), 'css');
  expect(/@keyframes de-lift \{ from \{ transform: translateY\(\.35em\); \} \}/.test(css) && css.includes('[data-enter] .hero__title { animation: de-lift'), 'hero text stays visible');
  expect(css.includes('@media (prefers-reduced-motion: no-preference)') && js.includes("prefers-reduced-motion: reduce") && js.includes('--stick-top'), 'reduced motion and band fit');
  expect(cd.includes("classList.add('is-tick')"), 'rolling digits');
});
t('colour check: muted brand colours get a brighter suggestion (never applied silently); preset palettes for organisers without a brand', () => {
  const r = build(summit((e) => ({ ...e, brand: { ...e.brand, primary: '#5B6B73' } })), join(tmp, 'cl-1'));
  expect(r.status === 0 && /colour check: brand.primary #5B6B73 looks muted/.test(r.stderr + r.stdout) && /#[0-9A-F]{6}/.test(r.stderr + r.stdout), r.stdout + r.stderr);
  expect(read(join(tmp, 'cl-1'), 'assets/css/site.css').includes('--brand-primary: #5B6B73;'), 'organiser colour kept');
  const r2 = build(summit((e) => ({ ...e, brand: { ...e.brand, primary: '#0F6E6E' } })), join(tmp, 'cl-2'));
  expect(/can't get much brighter/.test(r2.stderr + r2.stdout) && /brand.palette/.test(r2.stderr + r2.stdout), r2.stdout + r2.stderr);
  const r3 = build(summit(), join(tmp, 'cl-3')); expect(!/colour check/.test(r3.stderr + r3.stdout), 'vivid brand passes quietly');
  const { brand, ...rest } = example('summit-en.json');
  okBuild(build(write({ ...rest, brand: { palette: 'magenta', headingFont: brand.headingFont, bodyFont: brand.bodyFont } }), join(tmp, 'cl-4')));
  const css = read(join(tmp, 'cl-4'), 'assets/css/site.css'); expect(css.includes('--brand-primary: #BE185D;') && css.includes('--brand-accent: #FFB21F;'), 'palette applied');
  const r5 = build(write({ ...rest, brand: { palette: 'teal' } }), join(tmp, 'cl-5')); expect(r5.status === 1 && /brand.palette "teal" is not a preset/.test(r5.stderr), r5.stderr);
  const { PALETTES, contrast } = COLOUR;
  for (const [k, p] of Object.entries(PALETTES)) expect(contrast(p.primary, '#FFFFFF') >= 4.5 && contrast(p.ink, p.surface) >= 7 && Math.max(contrast(p.accent, p.ink), contrast(p.accent, '#FFFFFF')) >= 4.5, `palette ${k} contrast`);
});
t('registration closed: message instead of the form, no form script, no thank-you page', () => {
  const out = join(tmp, 'cv-3'); okBuild(build(conclave((e) => ({ ...e, registration: { ...e.registration, endpoint: SHEETS_URL, status: 'closed', closedMessage: 'Registrations are closed. See you at the next edition.' } })), out));
  const h = read(out, 'index.html');
  expect(h.includes('data-registration-closed') && h.includes('See you at the next edition') && !h.includes('register-form') && !h.includes('register.js') && !existsSync(join(out, 'thank-you.html')), 'closed');
});
t('premium items are skipped with an "available with Crowdella" note, build still succeeds', () => {
  const r = build(conclave((e) => ({ ...e, stats: [{ value: '80+' }], awards: [{ name: 'Best CIO' }] })), join(tmp, 'cv-4'));
  expect(r.status === 0 && /available with Crowdella/.test(r.stdout) && /awards: Awards/.test(r.stdout) && /stats:/.test(r.stdout), r.stdout + r.stderr);
  expect(!read(join(tmp, 'cv-4'), 'index.html').includes('80+'), 'stats rendered');
});
t('free-kit limits and bad values are refused with the fix', () => {
  const r1 = build(conclave((e) => ({ ...e, partners: Array(5).fill({ role: 'Partner', name: 'P' }) })), join(tmp, 'cv-5')); expect(r1.status === 1 && /partners: up to 4/.test(r1.stderr), r1.stderr);
  const r2 = build(conclave((e) => ({ ...e, registration: { ...e.registration, labels: { fax: 'Fax' } } })), join(tmp, 'cv-6')); expect(r2.status === 1 && /registration.labels.fax/.test(r2.stderr), r2.stderr);
  const r3 = build(conclave((e) => ({ ...e, organiser: { ...e.organiser, social: { myspace: 'https://myspace.com/x' } } })), join(tmp, 'cv-7')); expect(r3.status === 1 && /organiser.social.myspace/.test(r3.stderr), r3.stderr);
  const r4 = build(conclave((e) => ({ ...e, registration: { ...e.registration, status: 'paused' } })), join(tmp, 'cv-8')); expect(r4.status === 1 && /registration.status/.test(r4.stderr), r4.stderr);
});
t('preview banner links to the Crowdella account (organiser only); published build has no upgrade link', () => {
  const out = join(tmp, 'cv-9'); okBuild(build(conclave(), out)); const h = read(out, 'index.html');
  expect(/preview-banner[\s\S]{0,300}utm_medium=preview/.test(h), 'preview link');
  const out2 = join(tmp, 'cv-10'); okBuild(build(conclave((e) => ({ ...e, registration: { ...e.registration, endpoint: SHEETS_URL } })), out2));
  expect(!read(out2, 'index.html').includes('utm_medium=preview'), 'leaked into publish');
});
t('Sheets build tells the assistant how to make the ready-to-paste Apps Script', () => {
  const r = build(conclave((e) => ({ ...e, registration: { ...e.registration, endpoint: SHEETS_URL } })), join(tmp, 'cv-11'));
  expect(/make-script\.mjs .+ --sheet "<their sheet link>"/.test(r.stdout), r.stdout);
});

// ---------- recipes, structured menu, keynote, sponsors ----------
t('recipe sets defaults: media-sponsored-event → site with Sponsors page; brand-webinar → one page, form in hero', () => {
  const out = join(tmp, 'rc-1'); okBuild(build(conclave((e) => { const x = { ...e }; delete x.format; x.registration = { ...e.registration }; delete x.registration.placement; return x; }), out));
  expect(existsSync(join(out, 'sponsors.html')) && existsSync(join(out, 'register.html')), 'site + register page by default');
  const out2 = join(tmp, 'rc-2'); okBuild(build(write({ ...example('webinar-media-en.json'), recipe: 'brand-webinar' }), out2));
  const h = read(out2, 'index.html'); expect(!existsSync(join(out2, 'agenda.html')) && /hero--with-form/.test(h), 'landing + form in hero');
  const r = build(conclave((e) => ({ ...e, recipe: 'gala' })), join(tmp, 'rc-3')); expect(r.status === 1 && /recipe "gala"/.test(r.stderr), r.stderr);
});
t('menu: primary Home · Agenda · Speakers · Sponsors · Venue in that order, Register button, secondary links in the top bar and the mobile menu', () => {
  const out = join(tmp, 'rc-4'); okBuild(build(conclave(), out)); const h = read(out, 'index.html');
  const nav = h.slice(h.indexOf('class="mainnav"'), h.indexOf('</nav>', h.indexOf('class="mainnav"')));
  const labels = [...nav.matchAll(/>([^<>]+)<\/a>/g)].map((m) => m[1]);
  expect(JSON.stringify(labels) === JSON.stringify(['Home', 'About', 'Agenda', 'Speakers', 'Sponsors', 'Venue', 'Contact']), labels.join(','));
  expect(/class="btn btn--cta btn--sm mainbar__cta"/.test(h) && /topbar__links[\s\S]*Be a sponsor[\s\S]*Apply to speak/.test(h) && /mobilenav__secondary[\s\S]*Apply to speak/.test(h), 'cta/secondary');
});
t('menu items appear only when content exists; one-page sites link to sections', () => {
  const out = join(tmp, 'rc-5'); okBuild(build(write(example('webinar-media-en.json')), out)); const h = read(out, 'index.html');
  const nav = h.slice(h.indexOf('class="mainnav"'), h.indexOf('</nav>', h.indexOf('class="mainnav"')));
  expect(nav.includes('href="#about"') && nav.includes('href="#speakers"') && !nav.includes('Sponsors') && !nav.includes('Venue') && !nav.includes('Agenda'), nav);
});
t('keynote speaker gets the spotlight with their keynote session; grid shows the others', () => {
  const out = join(tmp, 'rc-6'); okBuild(build(conclave(), out)); const h = read(out, 'index.html');
  const k = h.slice(h.indexOf('class="section keynote'), h.indexOf('</section>', h.indexOf('class="section keynote')));
  const g = h.slice(h.indexOf('id="speakers"'), h.indexOf('</section>', h.indexOf('id="speakers"')));
  expect(k.includes('Ananya Rao') && k.includes('From pilots to production') && !g.includes('Ananya Rao') && g.includes('Vikram Sethi'), 'keynote');
  const sp = read(out, 'speakers.html'); expect(sp.includes('class="section keynote') && (sp.match(/Ananya Rao/g) || []).length === 1, 'speakers page');
});
t('sponsors: tier rows on home and sponsors page, "Be a sponsor" button; over 8 logos refused with the upgrade note', () => {
  const out = join(tmp, 'rc-7'); okBuild(build(conclave(), out)); const s1 = read(out, 'sponsors.html');
  expect(s1.includes('Platinum partner') && s1.includes('sponsor-tier--lg') && s1.includes('Paysphere') && /Be a sponsor[\s\S]{0,80}arrow-right/.test(s1), 'sponsors');
  const r = build(conclave((e) => ({ ...e, sponsors: Array.from({ length: 9 }, (_, i) => ({ name: `S${i}` })) })), join(tmp, 'rc-8'));
  expect(r.status === 1 && /up to 8 logos/.test(r.stderr) && /Crowdella/.test(r.stderr), r.stderr);
});
t('About and Contact pages are optional (pages: ["about", "contact"])', () => {
  const out = join(tmp, 'rc-9'); okBuild(build(summit((e) => ({ ...withSheets(e), pages: ['about', 'contact'] })), out));
  expect(existsSync(join(out, 'about.html')) && existsSync(join(out, 'contact.html')), 'pages');
  const r = build(summit((e) => ({ ...withSheets(e), pages: ['blog'] })), join(tmp, 'rc-10')); expect(r.status === 1 && /pages: "blog"/.test(r.stderr), r.stderr);
});

// ---------- webinar layout ----------
t('webinar recipe: live badge, "Register for this live webinar", date/time/duration/platform, presenters in the hero, no big countdown band', () => {
  const out = join(tmp, 'wb-1'); okBuild(build(write(example('webinar-media-en.json')), out)); const h = read(out, 'index.html');
  const hero = h.slice(h.indexOf('class="hero hero--poster hero--webinar'), h.indexOf('</section>', h.indexOf('hero--webinar')));
  expect(hero.includes('data-live-badge') && hero.includes('>Live webinar<') && hero.includes('Register for this live webinar') && hero.includes('45 minutes') && hero.includes('Online · Zoom'), 'hero');
  expect(hero.includes('presenters-inline') && hero.includes('Priya Nair') && hero.includes('Dr. Sameer Joshi') && hero.includes('data-countdown-compact'), 'presenters/countdown');
  expect(!h.includes('class="countdown"') && !h.includes('class="section keynote"') && h.includes('>Presenters<') && h.includes('class="cta-band"'), 'sections');
});
t('event layout keeps the event form title', () => {
  const out = join(tmp, 'wb-2'); okBuild(build(conclave(), out)); expect(read(out, 'index.html').includes('Register for this event') && !read(out, 'index.html').includes('live webinar'), 'title');
});

t('webinar description block replaces "You\'re invited": paragraphs, bullet list with intro line, escaped text, session card', () => {
  const out = join(tmp, 'wb-3'); okBuild(build(write({ ...example('webinar-media-en.json'), description: 'First <b>para</b>.\n\nYou will see:\n- One\n- Two & three\n\nLast.' }), out)); const h = read(out, 'index.html');
  const d = h.slice(h.indexOf('class="section description"'), h.indexOf('</section>', h.indexOf('class="section description"')));
  expect(d.includes('About this webinar') && d.includes('class="description__lead">First &lt;b&gt;para&lt;/b&gt;.') && /<p>You will see:<\/p><ul class="description__list"><li>One<\/li><li>Two &amp; three<\/li><\/ul>/.test(d) && d.includes('<p>Last.</p>'), d.slice(0, 600));
  expect(d.includes('session-card') && d.includes('45 minutes') && d.includes('Register for this live webinar') && !h.includes('class="section about"'), 'card');
});

// ---------- about page, register page, speaker links, contacts, form defaults, multi-track ----------
t('site events get a detailed About page (description + why attend + themes + who should attend) and a "More about the event" link on home', () => {
  const out = join(tmp, 'ab-1'); okBuild(build(conclave(), out)); const a = read(out, 'about.html'), h = read(out, 'index.html');
  expect(a.includes('class="section description"') && a.includes('What you will learn:') && a.includes('class="description__list"') && a.includes('class="section takeaways"') && a.includes('class="section themes"') && a.includes('class="section audience') && a.includes('icon" aria-hidden="true"><use href="#map-pin"'), 'about page');
  expect(h.includes('href="about.html"') && h.includes('More about the event'), 'home link');
});
t('every multi-page site gets a form-first register.html for campaigns; inner pages link to it', () => {
  const out = join(tmp, 'ab-2'); okBuild(build(conclave((e) => ({ ...e, registration: { ...e.registration, endpoint: SHEETS_URL } })), out));
  const r = read(out, 'register.html'); expect(r.includes('register-form') && r.includes('register.js') && r.includes('Why attend') && r.includes('Scale AI safely'), 'register page');
  expect(read(out, 'agenda.html').includes('href="register.html"') && read(out, 'index.html').includes('href="#register"'), 'links');
});
t('speaker names link: home/agenda → speakers page profile; speakers page → official profile; LinkedIn icon', () => {
  const out = join(tmp, 'ab-3'); okBuild(build(conclave(), out));
  const sp = read(out, 'speakers.html'), ag = read(out, 'agenda.html');
  expect(sp.includes('id="speaker-ananya-rao"') && sp.includes('href="https://example.com/people/ananya-rao"') && sp.includes('href="https://www.linkedin.com/in/example-ananya-rao"') && sp.includes('#brand-linkedin'), 'speakers page');
  expect(ag.includes('href="speakers.html#speaker-vikram-sethi">Vikram Sethi</a>') && /Vikram Sethi<\/a>, <a href="speakers.html#speaker-rahul-khanna"/.test(ag), 'agenda links');
  const r = build(conclave((e) => ({ ...e, speakers: [{ ...e.speakers[0], linkedin: 'https://example.com/me' }, ...e.speakers.slice(1)] })), join(tmp, 'ab-4')); expect(r.status === 1 && /linkedin must be/.test(r.stderr), r.stderr);
});
t('sponsor logos link to their sites; contacts show on the Contact and Sponsors pages', () => {
  const out = join(tmp, 'ab-5'); okBuild(build(conclave(), out)); const s1 = read(out, 'sponsors.html'), c = read(out, 'contact.html');
  expect(s1.includes('href="https://example.com/ledgerwise"') && s1.includes('class="contact-card"') && c.includes('Sponsorship') && c.includes('mailto:sponsors@example.com') && c.includes('tel:+91 22 0000 0001'), 'sponsors/contacts');
});
t('default form is the minimum set: names, work email, contact number, company, job title (required); department and address optional', () => {
  const out = join(tmp, 'ab-6'); okBuild(build(summit((e) => { const x = withSheets(e); x.registration = { ...x.registration }; delete x.registration.fields; delete x.registration.required; return x; }), out)); const h = read(out, 'register.html');
  for (const f of ['first_name', 'last_name', 'email', 'phone', 'company', 'job_title']) expect(new RegExp(`name="${f}"[^>]*required`).test(h), 'required ' + f);
  for (const f of ['department', 'address']) expect(h.includes(`name="${f}"`) && !new RegExp(`name="${f}"[^>]*required`).test(h), 'optional ' + f);
});
t('multi-track agenda is a Crowdella feature: tracks ignored with a note', () => {
  const r = build(conclave((e) => ({ ...e, agenda: e.agenda.map((a, i) => ({ ...a, track: i % 2 ? 'B' : 'A' })) })), join(tmp, 'ab-7'));
  expect(r.status === 0 && /multiTrack: Multi-track agendas/.test(r.stdout), r.stdout + r.stderr);
});

t('Be a sponsor / Apply to speak can be an email address instead of a web page', () => {
  const out = join(tmp, 'nl-1'); okBuild(build(conclave(), out)); const h = read(out, 'index.html'), sp = read(out, 'sponsors.html');
  const mail = 'mailto:sponsors@example.com?subject=Be%20a%20sponsor%3A%20FinTech%20Leaders%20Conclave%202027';
  expect(h.includes(`href="${mail}"`) && sp.includes(`href="${mail}"`) && h.includes('href="https://example.com/speak"'), 'mailto');
  const r = build(conclave((e) => ({ ...e, navLinks: [{ label: 'Be a sponsor', email: 'not-an-email' }] })), join(tmp, 'nl-2')); expect(r.status === 1 && /navLinks/.test(r.stderr), r.stderr);
});
t('FAQ and a multi-day agenda work on the sponsored-event recipe', () => {
  const out = join(tmp, 'nl-3'); okBuild(build(conclave((e) => ({ ...e, end: '2027-02-19T22:00:00+05:30', faq: [{ q: 'Is parking available?', a: 'Yes, valet parking at the hotel.' }],
    agenda: [...e.agenda, { start: '2027-02-19T10:00:00+05:30', end: '2027-02-19T11:00:00+05:30', type: 'workshop', title: 'Hands-on: AI governance' }] })), out));
  const a = read(out, 'agenda.html'); expect(a.includes('Day 1') && a.includes('Day 2') && a.includes('Hands-on: AI governance'), 'days');
  expect(read(out, 'venue.html').includes('Is parking available?') && read(out, 'contact.html').includes('Is parking available?'), 'faq');
});

// ---------- email registration (Web3Forms) ----------
const KEY = '11111111-2222-4333-8444-555555555555';
t('email mode: live form posting to Web3Forms with the access key, form script included, publish-ready, thank-you page', () => {
  const out = join(tmp, 'em-1'); const r = build(conclave((e) => ({ ...e, registration: { ...e.registration, mode: 'email', accessKey: KEY } })), out); okBuild(r);
  const h = read(out, 'register.html');
  expect(h.includes('data-endpoint="https://api.web3forms.com/submit"') && h.includes('data-provider="web3forms"') && h.includes(`data-access-key="${KEY}"`) && h.includes('data-subject="New registration: FinTech Leaders Conclave 2027"'), 'form attrs');
  expect(h.includes('assets/js/register.js') && existsSync(join(out, 'assets/js/register.js')) && existsSync(join(out, 'thank-you.html')) && !h.includes('data-registration-inactive') && /your inbox/.test(r.stdout) && !/CONFIG\.REQUIRED/.test(r.stdout), 'publish');
});
t('email mode without a key: preview with registration inactive and how to get a key; bad key refused', () => {
  const r = build(conclave((e) => ({ ...e, registration: { ...e.registration, mode: 'email' } })), join(tmp, 'em-2'));
  expect(r.status === 0 && /web3forms\.com/.test(r.stderr + r.stdout) && read(join(tmp, 'em-2'), 'register.html').includes('data-registration-inactive'), r.stdout + r.stderr);
  const r2 = build(conclave((e) => ({ ...e, registration: { ...e.registration, mode: 'email', accessKey: 'my-key' } })), join(tmp, 'em-3'));
  expect(r2.status === 1 && /registration.accessKey/.test(r2.stderr), r2.stderr);
});

// ---------- other guards ----------
t('premium design variant is refused', () => {
  const r = build(summit((e) => ({ ...withSheets(e), design: { hero: 'video' } })), join(tmp, 'x-v1'));
  expect(r.status === 1 && /not in the free kit/.test(r.stderr), r.stderr);
});
t('unsupported language is refused', () => {
  const r = build(summit((e) => ({ ...withSheets(e), lang: 'it' })), join(tmp, 'x-v2'));
  expect(r.status === 1 && /not supported/.test(r.stderr), r.stderr);
});
t('font that is not self-hosted is refused with match-font hint', () => {
  const r = build(summit((e) => ({ ...withSheets(e), brand: { ...e.brand, headingFont: 'Proxima Nova' } })), join(tmp, 'x-v3'));
  expect(r.status === 1 && /match-font/.test(r.stderr), r.stderr);
});

// ---------- placeholder links, generated legal pages, photo credit ----------
t('publish build refuses example.com / *.example links; preview only warns', () => {
  const env = { ...process.env }; delete env.CROWDELLA_KIT_EXAMPLES;
  const file = summit(withSheets);
  const r = spawnSync('node', [join(SKILL, 'scripts', 'build.mjs'), file, '--out', join(tmp, 'ph-1')], { encoding: 'utf8', env });
  expect(r.status === 1 && /placeholder links must be replaced/.test(r.stderr) && /registration\.privacyUrl/.test(r.stderr), r.stdout + r.stderr);
  const p = spawnSync('node', [join(SKILL, 'scripts', 'build.mjs'), file, '--out', join(tmp, 'ph-2'), '--preview'], { encoding: 'utf8', env });
  expect(p.status === 0 && /placeholder links \(fine in a preview/.test(p.stderr), p.stdout + p.stderr);
});
t('privacyUrl/termsUrl "site" generate privacy.html and terms.html from the event details', () => {
  const out = join(tmp, 'legal-1');
  const r = build(conclave((e) => ({ ...e, organiser: { ...e.organiser, email: 'events@meridian.test' }, registration: { ...e.registration, mode: 'email', accessKey: '00000000-0000-4000-8000-000000000000', privacyUrl: 'site', termsUrl: 'site', retention: 'We delete registrations six months after the event.' } })), out);
  okBuild(r); expect(/Generated privacy\.html and terms\.html/.test(r.stdout) && /Ready to publish/.test(r.stdout), r.stdout);
  const pr = readFileSync(join(out, 'privacy.html'), 'utf8'), te = readFileSync(join(out, 'terms.html'), 'utf8'), home = readFileSync(join(out, 'index.html'), 'utf8');
  expect(pr.includes('<h1>Privacy notice</h1>') && pr.includes('Web3Forms') && pr.includes('six months after the event') && pr.includes('mailto:events@meridian.test') && pr.includes('company name') && pr.includes("event&#39;s partners") , 'privacy content missing');
  expect(!pr.includes('data-register') && !pr.includes('{'), 'privacy page must have no form and no unfilled placeholders');
  expect(te.includes('<h1>Registration terms</h1>') && te.includes('href="privacy.html"'), 'terms content missing');
  expect(home.includes('href="privacy.html"') && home.includes('href="terms.html"'), 'consent and footer must link the generated pages');
});
t('"site" legal pages need organiser.email and English', () => {
  let r = build(conclave((e) => { const x = { ...e, organiser: { ...e.organiser } }; delete x.organiser.email; x.registration = { ...e.registration, privacyUrl: 'site' }; return x; }), join(tmp, 'legal-2'));
  expect(r.status === 1 && /needs organiser\.email/.test(r.stderr), r.stderr);
  r = build(write({ ...example('webinar-ja.json'), registration: { mode: 'sheets', endpoint: SHEETS_URL, privacyUrl: 'site' } }), join(tmp, 'legal-3'));
  expect(r.status === 1 && /generates an English page/.test(r.stderr), r.stderr);
});
t('photo credit sits on its own small line in the footer', () => {
  const out = join(tmp, 'credit-1'); okBuild(build(summit((e) => ({ ...withSheets(e), hero: { ...e.hero, credit: { name: 'Jane Doe (CC BY 4.0)', url: 'https://creativecommons.org/licenses/by/4.0/' } } })), out));
  expect(!readFileSync(join(tmp, 'ex-en', 'index.html'), 'utf8').includes('site-footer__credit'), 'examples must not carry a photo credit');
  const home = readFileSync(join(out, 'index.html'), 'utf8');
  expect(/<p class="site-footer__credit">[^<]*<a /.test(home), 'credit line missing');
});

t('English sites name zones like Asia/Kolkata "IST", not "GMT+5:30"; long venue names are marked', () => {
  const out = join(tmp, 'tz-ist');
  okBuild(build(conclave((e) => ({ ...e, timezone: 'Asia/Kolkata', venue: { ...e.venue, name: 'Jio World Convention Centre', city: 'Mumbai' }, registration: { ...e.registration, endpoint: SHEETS_URL } })), out));
  const h = readFileSync(join(out, 'index.html'), 'utf8');
  expect(/PM IST/.test(h) && !h.includes('GMT+5:30'), 'IST label: ' + (h.match(/[^>]{0,30}GMT[^<]{0,10}/) || [''])[0]);
  expect(/<dd data-long>Jio World Convention Centre, Mumbai<\/dd>/.test(h), 'long place marked');
});
t('icons are inlined in each page so they show when opened from disk (file://)', () => {
  const out = join(tmp, 'icons-inline'); okBuild(build(summit(withSheets), out));
  for (const f of ['index.html', 'thank-you.html']) {
    const h = read(out, f);
    expect(!/sprite\.svg#/.test(h), `${f}: no external sprite references`);
    const used = [...h.matchAll(/<use href="#([a-z0-9-]+)"/g)].map((m) => m[1]);
    expect(used.length && used.every((id) => h.includes(`<symbol id="${id}"`)), `${f}: every icon has an inline symbol`);
  }
});
t('build lists every outside link for the organiser to confirm', () => {
  const r = build(conclave((e) => ({ ...e, registration: { ...e.registration, endpoint: SHEETS_URL } })), join(tmp, 'links-list'));
  okBuild(r); expect(/Links on this site \(confirm each one with the organiser; never guess a link\):/.test(r.stdout) && /registration\.privacyUrl: https:/.test(r.stdout) && !/endpoint:/.test(r.stdout), r.stdout.slice(-800));
});
t('privacyUrl "none": the organiser can publish without a privacy page, with a warning and no empty links', () => {
  const out = join(tmp, 'no-privacy');
  const r = build(summit((e) => ({ ...withSheets(e), registration: { ...withSheets(e).registration, privacyUrl: 'none', termsUrl: 'none' } })), out);
  okBuild(r); expect(/Ready to publish/.test(r.stdout) && /published without a privacy policy link/.test(r.stderr), r.stdout + r.stderr);
  const h = read(out, 'index.html');
  expect(!/href="none"/.test(h) && !/href=""/.test(h) && /privacy policy/.test(h) && !/Preview: not ready to publish/.test(h), 'consent text, no fake links, no preview banner');
});
t('publish: zip / Netlify Drop / Surge from a publish build; previews are refused', () => {
  const out = join(tmp, 'pub-site'); okBuild(build(summit(withSheets), out));
  const pub = (to) => spawnSync('node', [join(SKILL, 'scripts', 'publish.mjs'), out, '--to', to], { encoding: 'utf8' });
  const z = pub('zip'); expect(z.status === 0 && /Zipped \d+ files/.test(z.stdout), z.stdout + z.stderr);
  const zipPath = z.stdout.match(/: (\/\S+\.zip)/)[1], buf = readFileSync(zipPath);
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(eocd + 10), names = [];
  for (let o = buf.readUInt32LE(eocd + 16), i = 0; i < count; i++) { const n = buf.readUInt16LE(o + 28), e = buf.readUInt16LE(o + 30), c = buf.readUInt16LE(o + 32); names.push(buf.toString('utf8', o + 46, o + 46 + n)); o += 46 + n + e + c; }
  expect(names.includes('index.html') && names.includes('thank-you.html') && !names.some((n) => n.split('/').some((x) => x.startsWith('.'))), 'zip has the site files and no hidden files: ' + names.slice(0, 5));
  const n = pub('netlify'); expect(n.status === 0 && /app\.netlify\.com\/drop/.test(n.stdout) && /claim/.test(n.stdout), n.stdout);
  const g = pub('surge'); expect(g.status === 0 && /npx surge ".+" [a-z0-9-]+\.surge\.sh/.test(g.stdout), g.stdout);
  const prev = join(tmp, 'pub-prev'); okBuild(build(summit(withSheets), prev, ['--preview']));
  const p = spawnSync('node', [join(SKILL, 'scripts', 'publish.mjs'), prev, '--to', 'zip'], { encoding: 'utf8' });
  expect(p.status === 1 && /PREVIEW build/.test(p.stderr), p.stderr);
});
t('design pass A: venue photo band, keynote row marked, contact cards full width, no side-bar error style', () => {
  const out = join(tmp, 'passA');
  okBuild(build(conclave((e) => ({ ...e, venue: { ...e.venue, photo: e.hero.image?.src || e.hero.image }, registration: { ...e.registration, endpoint: SHEETS_URL } })), out));
  const v = read(out, 'venue.html'); expect(/class="section venue venue--photo"/.test(v) && /<div class="venue__photo"><img src="assets\/img\/[^"]+" alt="[^"]+"/.test(v), 'venue photo band');
  const a = read(out, 'agenda.html'); expect(/timeline__item is-keynote/.test(a), 'keynote row');
  const c = read(out, 'contact.html'); expect(/contact__grid contact__grid--cards/.test(c), 'contact cards layout');
  const css = readFileSync(join(out, 'assets', 'css', 'site.css'), 'utf8'); expect(!/\.form-status \{ border-inline-start/.test(css), 'no side bar on form messages');
});
process.exit(failed ? 1 : 0);
