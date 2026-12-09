// design-engine: locale helpers for event pages. ~1.5 KB, no dependencies, uses the browser's Intl API.
//
// Markup it understands (all optional):
//   <time data-event-start="2027-01-21T15:00:00Z" data-event-tz="America/New_York" data-format="date|time|datetime">
//       → formatted in the page language (<html lang>) and the event's time zone.
//   <span data-local-time="2027-01-21T15:00:00Z" data-template="Your local time: {time}">
//       → shows the visitor's own local time (hidden if it matches the event time zone).
//   <div data-countdown="2027-01-21T15:00:00Z"> with children [data-unit="days|hours|minutes|seconds"]
//       → live countdown (numbers only; labels come from the string catalogue at build time).
(() => {
  const lang = document.documentElement.lang || 'en';
  const visitorTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const ABBR = { 'Asia/Kolkata': 'IST', 'Asia/Calcutta': 'IST', 'Asia/Dubai': 'GST', 'Asia/Singapore': 'SGT', 'Asia/Hong_Kong': 'HKT', 'Asia/Tokyo': 'JST', 'Asia/Seoul': 'KST', 'Asia/Karachi': 'PKT', 'Asia/Jakarta': 'WIB', 'Asia/Manila': 'PHT', 'Asia/Riyadh': 'AST' };
  const fmt = (iso, tz, kind) => {
    const d = new Date(iso);
    const opts = { timeZone: tz || undefined };
    if (kind !== 'time') Object.assign(opts, { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' });
    if (kind !== 'date') Object.assign(opts, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    const out = new Intl.DateTimeFormat(lang, opts).format(d);
    // English prints "GMT+5:30" for zones without a short name; use the name people there use (no daylight saving in these zones).
    const abbr = ABBR[tz || visitorTz];
    return abbr && lang.startsWith('en') ? out.replace(/(GMT|UTC)[+-]\d{1,2}(:\d{2})?/, abbr) : out;
  };
  // Same clock at that moment = same zone for the visitor (Asia/Kolkata and Asia/Calcutta are one zone with two names).
  const offset = (iso, tz) => new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new Date(iso)).find((p) => p.type === 'timeZoneName').value;

  document.querySelectorAll('[data-event-start]').forEach((el) => {
    const iso = el.getAttribute('data-event-start');
    el.setAttribute('datetime', iso);
    el.textContent = fmt(iso, el.getAttribute('data-event-tz'), el.getAttribute('data-format') || 'datetime');
  });

  document.querySelectorAll('[data-local-time]').forEach((el) => {
    const eventTz = el.getAttribute('data-event-tz');
    const iso = el.getAttribute('data-local-time');
    let same = eventTz === visitorTz;
    try { same = same || (eventTz && offset(iso, eventTz) === offset(iso, visitorTz)); } catch (e) { /* unknown zone: show the line */ }
    if (same) { el.hidden = true; return; }
    const text = fmt(iso, visitorTz, el.getAttribute('data-format') || 'time');
    el.textContent = (el.getAttribute('data-template') || '{time}').replace('{time}', text);
  });

  document.querySelectorAll('[data-countdown]').forEach((el) => {
    const end = new Date(el.getAttribute('data-countdown')).getTime();
    const nf = new Intl.NumberFormat(lang, { minimumIntegerDigits: 2 });
    const units = { days: 864e5, hours: 36e5, minutes: 6e4, seconds: 1e3 };
    const tick = () => {
      let left = Math.max(0, end - Date.now());
      for (const [u, ms] of Object.entries(units)) {
        const v = Math.floor(left / ms); left -= v * ms;
        const slot = el.querySelector(`[data-unit="${u}"]`);
        if (slot) slot.textContent = nf.format(v);
      }
      if (end - Date.now() <= 0) { el.dispatchEvent(new CustomEvent('countdown:done')); clearInterval(id); }
    };
    const id = setInterval(tick, 1000); tick();
  });
})();
