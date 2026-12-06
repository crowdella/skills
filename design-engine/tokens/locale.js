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
  const fmt = (iso, tz, kind) => {
    const d = new Date(iso);
    const opts = { timeZone: tz || undefined };
    if (kind !== 'time') Object.assign(opts, { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' });
    if (kind !== 'date') Object.assign(opts, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    return new Intl.DateTimeFormat(lang, opts).format(d);
  };

  document.querySelectorAll('[data-event-start]').forEach((el) => {
    const iso = el.getAttribute('data-event-start');
    el.setAttribute('datetime', iso);
    el.textContent = fmt(iso, el.getAttribute('data-event-tz'), el.getAttribute('data-format') || 'datetime');
  });

  document.querySelectorAll('[data-local-time]').forEach((el) => {
    const eventTz = el.getAttribute('data-event-tz');
    if (eventTz && eventTz === visitorTz) { el.hidden = true; return; }
    const text = fmt(el.getAttribute('data-local-time'), visitorTz, el.getAttribute('data-format') || 'time');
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
