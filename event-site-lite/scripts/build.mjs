#!/usr/bin/env node
// event-site-lite: event.json → a static event website (6 pages) or landing page, ready to upload anywhere.
// Usage: node scripts/build.mjs <event.json> [--out site] [--force]
// Needs the sibling skills from crowdella/skills: design-engine, calendar-file, sheets-registration.
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve, basename, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRenderer } from './template.mjs';

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS = resolve(SKILL, '..');
const ENGINE = process.env.CROWDELLA_DESIGN_ENGINE || join(SKILLS, 'design-engine');
const CAL = join(SKILLS, 'calendar-file');
const SHEETS = join(SKILLS, 'sheets-registration');
const config = JSON.parse(readFileSync(join(SKILL, 'config.json'), 'utf8'));

const die = (m) => { console.error(`✗ ${m}`); process.exit(1); };
const warn = (m) => console.warn(`! ${m}`);
const ok = (m) => console.log(`✓ ${m}`);
for (const [n, d] of [['design-engine', ENGINE], ['calendar-file', CAL], ['sheets-registration', SHEETS]])
  if (!existsSync(d)) die(`Missing sibling skill "${n}" (${d}). Install the whole set: npx skills add crowdella/skills`);
const { buildIcs, widgetHtml } = await import(pathToFileURL(join(CAL, 'scripts', 'ics.mjs')).href);

// ---------- args + event ----------
const argv = process.argv.slice(2);
const file = argv.find((a) => !a.startsWith('--'));
if (!file) die('Usage: build.mjs <event.json> [--out site] [--force]');
const outArg = argv[argv.indexOf('--out') + 1];
const OUT = resolve(argv.includes('--out') ? outArg : 'site');
const BASE = dirname(resolve(file));
const ev = JSON.parse(readFileSync(file, 'utf8'));

// ---------- validation ----------
const errors = [];
const need = (cond, msg) => { if (!cond) errors.push(msg); };
need(/^[a-z0-9][a-z0-9-]{2,60}$/.test(ev.id || ''), 'id: 3–60 lowercase letters, digits or dashes (e.g. "summit-2027")');
need(ev.name, 'name is required');
need(['webinar', 'in_person', 'hybrid'].includes(ev.type), 'type must be webinar, in_person or hybrid');
need(['site', 'landing'].includes(ev.format), 'format must be "site" (up to 6 pages) or "landing" (one page)');
const lang = ev.lang || 'en';
const stringsFile = join(ENGINE, 'i18n', `${lang}.json`);
need(existsSync(stringsFile), `lang "${lang}" not supported (have: ${readdirSync(join(ENGINE, 'i18n')).map((f) => f.replace('.json', '')).join(', ')})`);
const validTz = (tz) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };
need(validTz(ev.timezone), `timezone "${ev.timezone}" is not a valid IANA time zone (e.g. "Asia/Tokyo")`);
const start = new Date(ev.start), end = new Date(ev.end);
need(!isNaN(start) && /([+-]\d\d:\d\d|Z)$/.test(ev.start || ''), 'start must be ISO 8601 with a UTC offset, e.g. 2027-03-04T09:00:00+08:00');
need(!isNaN(end) && end > start, 'end must be after start (ISO 8601 with offset)');
need(ev.organiser?.name, 'organiser.name is required');
need(ev.type === 'webinar' || ev.venue?.name, 'venue.name is required for in-person and hybrid events');
need(ev.type === 'in_person' || ev.online?.platform, 'online.platform is required for webinars and hybrid events (e.g. "Zoom")');
need(ev.registration?.privacyUrl, 'registration.privacyUrl is required: the consent checkbox must link to the organiser\'s privacy policy');
for (const [slot, allowed] of Object.entries(config.variants)) {
  const v = ev.design?.[slot];
  if (v && !allowed.includes(v)) errors.push(`design.${slot} "${v}" is not in the free kit (free: ${allowed.join(', ')}${config.premium[slot] ? `; with Crowdella: ${config.premium[slot].join(', ')}` : ''})`);
}
const fields = ev.registration?.fields || config.registrationFields.default;
for (const f of fields) need(config.registrationFields.allowed.includes(f), `registration.fields: "${f}" not available (allowed: ${config.registrationFields.allowed.join(', ')})`);
for (const f of config.registrationFields.alwaysRequired) need(fields.includes(f), `registration.fields must include ${f}`);
for (const s of ev.premium || []) errors.push(`"${s}" needs a Crowdella account (premium feature). Connect the Crowdella MCP at mcp.crowdella.com`);
for (const a of ev.agenda || []) need(!isNaN(new Date(a.start)) && !isNaN(new Date(a.end)), `agenda item "${a.title}": start and end must be ISO 8601 with offset`);
if (errors.length) die(`event.json has problems:\n  - ${errors.join('\n  - ')}`);
if (!ev.registration.endpoint) warn('registration.endpoint is empty: the form will show an error until you connect Google Sheets (sheets-registration/SETUP.md)');

// ---------- soft limit: one event per free kit project ----------
const marker = join(OUT, '.crowdella-event.json');
if (existsSync(marker)) {
  const prev = JSON.parse(readFileSync(marker, 'utf8'));
  if (prev.id !== ev.id && !argv.includes('--force'))
    die(`This folder holds the site for "${prev.id}". The free kit covers one event: use a new folder, or run several events at once with a Crowdella account (mcp.crowdella.com).`);
}

// ---------- strings, dates ----------
const T = JSON.parse(readFileSync(stringsFile, 'utf8'));
const t = (k, vars = {}) => { let s = T[k]; if (s === undefined) die(`missing string ${k}`); for (const [a, b] of Object.entries(vars)) s = s.replace(`{${a}}`, b); return s; };
const htmlLang = T._meta.htmlLang;
const tz = ev.timezone;
const fmt = (o) => new Intl.DateTimeFormat(htmlLang, { timeZone: tz, ...o });
const dayKey = (d) => fmt({ year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const sameDay = dayKey(start) === dayKey(end);
const dateText = sameDay ? fmt({ weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' }).format(start)
  : fmt({ year: 'numeric', month: 'long', day: 'numeric' }).formatRange(start, end);
// Japanese and Chinese event pages use 10:00, not 10時00分
const timeOnly = fmt(['ja', 'zh'].some((l) => htmlLang.startsWith(l)) ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : { hour: 'numeric', minute: '2-digit' });
// Japanese ranges from Intl.formatRange switch to 10時00分～; build them from single times instead.
const timeRange = (a, b) => (htmlLang.startsWith('ja') ? `${timeOnly.format(a)}～${timeOnly.format(b)}` : timeOnly.formatRange(a, b));
const tzShort = fmt({ timeZoneName: 'short' }).formatToParts(start).find((p) => p.type === 'timeZoneName')?.value || tz;
const tzLong = fmt({ timeZoneName: 'long' }).formatToParts(start).find((p) => p.type === 'timeZoneName')?.value || tz;
const timeText = `${sameDay ? timeRange(start, end) : timeOnly.format(start)} ${tzShort}`;
const isOnline = ev.type === 'webinar';
const placeText = isOnline ? `${t('event.online')} · ${ev.online.platform}`
  : [ev.venue.name, ev.venue.city].filter(Boolean).join(', ') + (ev.type === 'hybrid' ? ` + ${t('event.online')}` : '');
const typeLabel = { webinar: t('event.live_webinar'), in_person: t('event.in_person'), hybrid: t('event.hybrid') }[ev.type];

// ---------- agenda ----------
const TYPE_KEYS = { keynote: 'agenda.keynote', panel: 'agenda.panel', workshop: 'agenda.workshop', break: 'agenda.break', lunch: 'agenda.lunch' };
const byName = new Map((ev.speakers || []).map((s) => [s.name, s]));
const days = [];
for (const a of [...(ev.agenda || [])].sort((x, y) => new Date(x.start) - new Date(y.start))) {
  const s = new Date(a.start), e = new Date(a.end); const key = dayKey(s);
  let day = days.find((d) => d.key === key);
  if (!day) { day = { key, items: [], date: s }; days.push(day); }
  for (const n of a.speakers || []) if (!byName.has(n)) warn(`agenda "${a.title}" names unknown speaker "${n}"`);
  day.items.push({ start: a.start, time: timeRange(s, e), title: a.title || (TYPE_KEYS[a.type] ? t(TYPE_KEYS[a.type]) : ''),
    typeLabel: ['keynote', 'panel', 'workshop'].includes(a.type) ? t(TYPE_KEYS[a.type]) : '', isBreak: ['break', 'lunch'].includes(a.type),
    description: a.description || '', speakerNames: (a.speakers || []).join(', ') });
}
days.forEach((d, i) => { d.label = `${t('agenda.day', { n: i + 1 })} · ${fmt({ weekday: 'long', month: 'long', day: 'numeric' }).format(d.date)}`; });

// ---------- fonts ----------
const registry = JSON.parse(readFileSync(join(ENGINE, 'registry', 'registry.json'), 'utf8'));
const pairings = JSON.parse(readFileSync(join(ENGINE, 'fonts', 'pairings.json'), 'utf8'));
const pair = Object.values(pairings.styles).flat().find((p) => p.id === (ev.brand?.pairing || config.defaultPairing));
const fontDirFor = (family) => {
  const a = registry.assets.find((x) => x.type === 'font-css' && x.family.toLowerCase() === family.toLowerCase());
  return a ? dirname(a.path) : null;
};
const headingFamily = ev.brand?.headingFont || (pair && fontDirFamily(pair.heading)) || 'Space Grotesk';
const bodyFamily = ev.brand?.bodyFont || (pair && fontDirFamily(pair.body)) || 'Inter';
function fontDirFamily(id) { const a = registry.assets.find((x) => x.type === 'font-css' && x.path.includes(`/fonts/${id}/`)); return a?.family; }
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
const B = { primary: '#4338CA', accent: '#E8573A', ink: '#15161A', surface: '#FAFAF7', radius: 'var(--radius-2)', ...ev.brand };
for (const k of ['primary', 'accent', 'ink', 'surface']) if (!hex(B[k])) die(`brand.${k} must be a 6-digit hex colour like #4338CA`);
const onColour = (bg) => (contrast(bg, '#FFFFFF') >= contrast(bg, B.ink) ? '#FFFFFF' : B.ink);
const primaryInk = onColour(B.primary);
if (contrast(B.primary, primaryInk) < 4.5) warn(`brand.primary ${B.primary} gives ${contrast(B.primary, primaryInk).toFixed(2)}:1 with its text colour (AA needs 4.5:1). Consider a darker primary for buttons.`);
if (contrast(B.ink, B.surface) < 7) warn(`text ${B.ink} on background ${B.surface} is ${contrast(B.ink, B.surface).toFixed(2)}:1; aim for 7:1 for body text.`);
const RADIUS = { sharp: 'var(--radius-1)', soft: 'var(--radius-2)', round: 'var(--radius-3)', pill: 'var(--radius-round)' };

// ---------- output ----------
if (existsSync(OUT)) for (const f of readdirSync(OUT)) if (f !== '.crowdella-event.json') rmSync(join(OUT, f), { recursive: true, force: true });
const mk = (p) => mkdirSync(p, { recursive: true });
['assets/css', 'assets/js', 'assets/icons', 'assets/img', 'assets/fonts'].forEach((d) => mk(join(OUT, d)));
const copyDir = (src, dst) => { mk(dst); for (const f of readdirSync(src)) { const s = join(src, f); statSync(s).isDirectory() ? copyDir(s, join(dst, f)) : copyFileSync(s, join(dst, f)); } };

const fontCss = fontDirs.map((d) => { copyDir(join(ENGINE, d), join(OUT, 'assets', 'fonts', basename(d))); return `assets/fonts/${basename(d)}/${basename(d)}.css`; });

let tokens = readFileSync(join(ENGINE, 'tokens', 'site.tokens.template.css'), 'utf8');
const setVar = (name, value) => { tokens = tokens.replace(new RegExp(`(--${name}:\\s*)[^;]+;`), `$1${value};`); };
setVar('brand-primary', B.primary); setVar('brand-primary-ink', primaryInk); setVar('brand-accent', B.accent);
setVar('brand-accent-ink', onColour(B.accent)); setVar('brand-ink', B.ink); setVar('brand-surface', B.surface);
setVar('font-heading', `'${headingFamily}'`); setVar('font-body', `'${bodyFamily}'`);
setVar('brand-radius', RADIUS[B.radius] || B.radius);
const css = [
  `/* Built by Crowdella free event kit ${config.version}. Open Props (MIT) © Adam Argyle; see THIRD_PARTY_NOTICES.md */`,
  ...config.openProps.map((f) => readFileSync(join(ENGINE, 'tokens', 'open-props', f), 'utf8')),
  tokens, readFileSync(join(ENGINE, 'tokens', 'base.css'), 'utf8'), readFileSync(join(SKILL, 'styles', 'site.css'), 'utf8'),
].join('\n');
writeFileSync(join(OUT, 'assets/css/site.css'), css);
copyFileSync(join(ENGINE, 'tokens', 'locale.js'), join(OUT, 'assets/js/locale.js'));
copyFileSync(join(SHEETS, 'client', 'register.js'), join(OUT, 'assets/js/register.js'));

// Images supplied by the organiser (paths relative to event.json)
const copyImg = (p) => { if (!p) return ''; const src = resolve(BASE, p); if (!existsSync(src)) die(`image not found: ${p}`); const name = basename(src); copyFileSync(src, join(OUT, 'assets/img', name)); return `assets/img/${name}`; };
const logo = copyImg(ev.organiser.logo);
const heroImage = copyImg(ev.hero?.image);
if (heroImage && !ev.hero.alt) die('hero.alt is required when hero.image is set (describe the image)');

// ---------- view model ----------
const HONORIFIC = /^(dr|prof|professor|mr|mrs|ms|mx|sir|dame|rev|hon)\.?$/i;
// CJK names: first character of the family name (佐藤 美咲 → 佐). Others: first letters of first and last name, skipping titles.
const initials = (n) => { const w = n.split(/\s+/).filter((x) => x && !HONORIFIC.test(x)); if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(n)) return [...w[0]][0]; return (w.length > 1 ? [w[0], w[w.length - 1]] : w).map((x) => [...x][0]).join('').toUpperCase(); };
const speakers = (ev.speakers || []).map((s) => ({ ...s, role: [s.title, s.company].filter(Boolean).join(', '), initials: initials(s.name), photo: copyImg(s.photo), photoAlt: s.photo ? (s.photoAlt || s.name) : '' }));
const FIELD = { first_name: ['form.first_name', 'text', 'given-name'], last_name: ['form.last_name', 'text', 'family-name'], email: ['form.email', 'email', 'email'],
  company: ['form.company', 'text', 'organization'], job_title: ['form.job_title', 'text', 'organization-title'], phone: ['form.phone', 'tel', 'tel'], country: ['form.country', 'text', 'country-name'] };
const required = new Set([...config.registrationFields.alwaysRequired, ...(ev.registration.required || [])]);
const h = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const consentHtml = h(t('form.consent')).replace('{privacy_policy}', `<a href="${h(ev.registration.privacyUrl)}" target="_blank" rel="noopener">${h(t('form.privacy_policy'))}</a>`);
const heroSvg = `<svg viewBox="0 0 600 450" role="img" aria-label="${h(ev.name)}" preserveAspectRatio="xMidYMid slice"><rect width="600" height="450" style="fill:color-mix(in oklab, var(--brand-primary) 12%, var(--color-bg-raised))"/>${
  [0, 1, 2, 3, 4].map((i) => `<circle cx="${430 - i * 4}" cy="${170 + i * 6}" r="${70 + i * 52}" fill="none" stroke-width="${18 - i * 3}" style="stroke:color-mix(in oklab, var(--brand-primary) ${70 - i * 13}%, transparent)"/>`).join('')
}<circle cx="170" cy="330" r="46" style="fill:var(--brand-accent)"/><circle cx="250" cy="300" r="22" style="fill:color-mix(in oklab, var(--brand-accent) 55%, transparent)"/></svg>`;

const pagesAll = { home: ['index.html', t('nav.home')], about: ['about.html', t('nav.about')], agenda: ['agenda.html', t('nav.agenda')], speakers: ['speakers.html', t('nav.speakers')], venue: ['venue.html', t('nav.venue')], contact: ['contact.html', t('nav.contact')] };
const pageIds = config.formats[ev.format].filter((p) => !(p === 'speakers' && !speakers.length) && !(p === 'agenda' && !days.length));
const eventForIcs = { ...ev, summary: ev.summary, url: ev.url };
const view = (pageId) => ({
  lang: htmlLang, dir: T._meta.dir, year: new Date().getFullYear(),
  page: { id: pageId, title: pageId === 'home' ? `${ev.name} | ${typeLabel}` : `${pageId === 'thanks' ? t('thanks.title') : pagesAll[pageId][1]} · ${ev.name}`, description: (ev.summary || ev.tagline || ev.name).slice(0, 155), hasForm: pageId === 'home' },
  site: { multiPage: ev.format === 'site', pages: pageIds.map((p) => ({ href: pagesAll[p][0], label: pagesAll[p][1], current: p === pageId })) },
  brand: { logo, name: ev.organiser.name },
  event: { ...ev, start: ev.start, timezone: tz, dateText, timeText, placeText, typeLabel, isOnline, free: ev.free !== false, localTemplate: t('agenda.your_time') },
  about: { paragraphs: ev.about?.length ? ev.about : [ev.summary].filter(Boolean), facts: [
    { label: t('nav.agenda'), value: `${dateText} · ${timeText}` }, { label: t('venue.title'), value: placeText }, ...(ev.about_facts || [])] },
  agenda: { days, multiDay: days.length > 1, timesIn: t('agenda.times_in', { timezone: tzLong }) },
  speakers, showBio: pageId !== 'home' || ev.format === 'landing',
  venue: { ...(ev.venue || {}), addressLine: [ev.venue?.address, ev.venue?.city, ev.venue?.country].filter(Boolean).join(', '),
    mapUrl: ev.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([ev.venue.name, ev.venue.address, ev.venue.city, ev.venue.country].filter(Boolean).join(', '))}` : '',
    onlineText: ev.online ? t('venue.online_only', { platform: ev.online.platform }) : '' },
  faq: ev.faq || [],
  organiser: { ...ev.organiser, websiteLabel: (ev.organiser.website || '').replace(/^https?:\/\//, '').replace(/\/$/, '') },
  registration: { endpoint: ev.registration.endpoint || '', consentHtml, fields: fields.map((f) => ({ name: f, label: t(FIELD[f][0]), type: FIELD[f][1], autocomplete: FIELD[f][2], required: required.has(f), wide: f === 'email', optionalLabel: t('form.optional') })) },
  hero: { image: heroImage, alt: ev.hero?.alt || '', svg: heroSvg },
  thanks: { body: isOnline ? t('thanks.body') : t('thanks.body_in_person'), widgetHtml: widgetHtml(eventForIcs, { t: T, icsHref: 'event.ics', iconSprite: 'assets/icons/sprite.svg' }) },
  links: { register: pageId === 'home' ? '#register' : 'index.html#register', calendar: 'event.ics', privacy: ev.registration.privacyUrl, terms: ev.registration.termsUrl || '',
    badge: `${config.crowdellaUrl}/?utm_source=free-kit&utm_medium=badge&utm_campaign=${encodeURIComponent(ev.id)}` },
  assets: { css: 'assets/css/site.css', locale: 'assets/js/locale.js', register: 'assets/js/register.js' },
  fontCss,
});

const partials = Object.fromEntries(readdirSync(join(SKILL, 'components')).filter((f) => f.endsWith('.html')).map((f) => [basename(f, '.html'), readFileSync(join(SKILL, 'components', f), 'utf8')]));
const render = createRenderer({ partials, strings: T, iconHref: 'assets/icons/sprite.svg' });
const d = { header: `header-${ev.design?.header || 'bar'}`, hero: `hero-${ev.design?.hero || 'split'}`, agenda: `agenda-${ev.design?.agenda || 'timeline'}`, speakers: `speakers-${ev.design?.speakers || 'grid'}` };
const SECTIONS = ev.format === 'landing'
  ? { home: [d.hero, 'about', ...(days.length ? [d.agenda] : []), ...(speakers.length ? [d.speakers] : []), 'venue', 'faq', 'register'] }
  : { home: [d.hero, 'about', ...(speakers.length ? [d.speakers] : []), 'register'], about: ['about', 'cta-band'], agenda: [d.agenda, 'cta-band'],
      speakers: [d.speakers, 'cta-band'], venue: ['venue', 'cta-band'], contact: ['contact', 'faq', 'cta-band'] };
SECTIONS.thanks = ['thanks'];

const written = [];
for (const [pageId, sections] of Object.entries(SECTIONS)) {
  if (pageId !== 'thanks' && !pageIds.includes(pageId)) continue;
  const v = view(pageId);
  const html = render('layout', { ...v, headerHtml: render(d.header, v), mainHtml: sections.map((s) => render(s, v)).join('\n') });
  const name = pageId === 'thanks' ? 'thank-you.html' : pagesAll[pageId][0];
  writeFileSync(join(OUT, name), html); written.push(name);
}

// Icons: one sprite with only the icons the pages use
const used = new Set();
for (const f of written) for (const m of readFileSync(join(OUT, f), 'utf8').matchAll(/sprite\.svg#([a-z0-9-]+)/g)) used.add(m[1]);
const symbols = [...used].sort().map((n) => {
  const p = join(ENGINE, 'assets', 'icons', 'lucide', `${n}.svg`);
  if (!existsSync(p)) die(`icon "${n}" is not registered in design-engine (npm run add-icon -- lucide ${n})`);
  const svg = readFileSync(p, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const root = svg.match(/<svg\b([^>]*)>/)[1];
  const keep = ['viewBox', 'fill', 'stroke', 'stroke-linecap', 'stroke-linejoin'].map((k) => (root.match(new RegExp(`\\s${k}="[^"]*"`)) || [''])[0]).join('');
  return `<symbol id="${n}"${keep}>${svg.replace(/^[\s\S]*?<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim()}</symbol>`;
});
const lucideVer = registry.sources['lucide-static']?.version;
writeFileSync(join(OUT, 'assets/icons/sprite.svg'), `<svg xmlns="http://www.w3.org/2000/svg" style="display:none"><!-- Lucide ${lucideVer} (ISC; some icons MIT). See THIRD_PARTY_NOTICES.md -->${symbols.join('')}</svg>\n`);

writeFileSync(join(OUT, 'event.ics'), buildIcs(eventForIcs, { url: ev.url }));
copyFileSync(join(ENGINE, 'THIRD_PARTY_NOTICES.md'), join(OUT, 'THIRD_PARTY_NOTICES.md'));
writeFileSync(marker, JSON.stringify({ id: ev.id, kit: 'free', version: config.version, builtAt: new Date().toISOString() }, null, 2));

ok(`${ev.format === 'site' ? 'Event website' : 'Landing page'} "${ev.name}" (${htmlLang}) → ${OUT}`);
ok(`Pages: ${written.join(', ')} · event.ics · ${used.size} icons · fonts: ${[headingFamily, bodyFamily, T._meta.font].filter(Boolean).join(', ')}`);

// Checks from design-engine on the finished site
let failed = false;
for (const [script, args] of [['check-icons.mjs', [OUT]], ['check-fonts.mjs', [OUT]], ['check-licences.mjs', ['--site', OUT]]]) {
  const r = spawnSync('node', [join(ENGINE, 'scripts', script), ...args], { encoding: 'utf8' });
  const last = (r.stdout + r.stderr).trim().split('\n').pop();
  if (r.status !== 0) { failed = true; console.error(r.stdout + r.stderr); } else ok(last.replace(/^✓\s*/, ''));
}
if (failed) die('Site checks failed (see above).');
console.log(`\nNext: upload the "${basename(OUT)}" folder to any static host (Netlify, GitHub Pages, your web server).`);
console.log('Want it live on your own domain with registrations going to Zoom or your CRM, stats in chat, and no upload after each edit? Connect Crowdella: mcp.crowdella.com');
