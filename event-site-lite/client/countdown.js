/* Crowdella free event kit: countdown and live state (PolyForm Shield 1.0.0, https://polyformproject.org/licenses/shield/1.0.0. Required Notice: Copyright 2026 Manomay Informatics LLC (https://www.crowdella.com)). Unit names come from the browser (Intl), in the page language. */
(() => {
  const SIZES = { day: 86400, hour: 3600, minute: 60, second: 1 };
  const label = (lang, unit, n, display = 'long') => { try { return new Intl.NumberFormat(lang, { style: 'unit', unit, unitDisplay: display }).formatToParts(n).filter((p) => p.type === 'unit').map((p) => p.value).join('').trim(); } catch { return unit; } };
  const full = (lang, unit, n) => { try { return new Intl.NumberFormat(lang, { style: 'unit', unit, unitDisplay: 'long' }).format(n); } catch { return `${n} ${unit}`; } };
  const lang0 = document.documentElement.lang;

  // Big countdown band (events).
  const band = document.querySelector('[data-countdown]');
  // Compact "Starts in 12 days, 4 hours" line (webinars).
  const compact = document.querySelector('[data-countdown-compact]');
  // Live badge (webinars): "Live webinar" → "Live now" → "This webinar has ended".
  const badge = document.querySelector('[data-live-badge]');
  if (!band && !compact && !badge) return;

  const tick = () => {
    const now = Date.now();
    if (band) {
      const start = Date.parse(band.dataset.start), end = Date.parse(band.dataset.end), lang = band.dataset.lang || lang0;
      const clock = band.querySelector('[data-countdown-clock]'), title = band.querySelector('[data-countdown-title]'), fallback = band.querySelector('[data-countdown-fallback]');
      if (now >= start) {
        title.textContent = now < end ? band.dataset.live : band.dataset.ended;
        clock.hidden = true; fallback.hidden = false; band.classList.add(now < end ? 'is-live' : 'is-over');
      } else {
        let s = Math.floor((start - now) / 1000);
        for (const unit of Object.keys(SIZES)) {
          const n = Math.floor(s / SIZES[unit]); s -= n * SIZES[unit];
          const v = clock.querySelector(`[data-unit-value="${unit}"]`), l = clock.querySelector(`[data-unit-label="${unit}"]`);
          if (v) { const txt = unit === 'day' ? String(n) : String(n).padStart(2, '0'); if (v.textContent !== txt) { v.textContent = txt; v.classList.remove('is-tick'); void v.offsetWidth; v.classList.add('is-tick'); } }
          if (l) l.textContent = label(lang, unit, n);
        }
        clock.hidden = false; fallback.hidden = true;
      }
    }
    if (compact) {
      const start = Date.parse(compact.dataset.start), lang = compact.dataset.lang || lang0;
      const secs = Math.floor((start - now) / 1000);
      if (secs <= 0) compact.hidden = true;
      else {
        const d = Math.floor(secs / 86400), h = Math.floor((secs % 86400) / 3600), m = Math.floor((secs % 3600) / 60);
        const parts = d > 0 ? [full(lang, 'day', d), full(lang, 'hour', h)] : h > 0 ? [full(lang, 'hour', h), full(lang, 'minute', m)] : [full(lang, 'minute', Math.max(m, 1))];
        let joined; try { joined = new Intl.ListFormat(lang, { style: 'narrow', type: 'unit' }).format(parts); } catch { joined = parts.join(' '); }
        compact.textContent = `${compact.dataset.prefix} ${joined}`;
        compact.hidden = false;
      }
    }
    if (badge) {
      const start = Date.parse(badge.dataset.start), end = Date.parse(badge.dataset.end);
      const state = now < start ? 'upcoming' : now < end ? 'live' : 'over';
      if (badge.dataset.state !== state) {
        badge.dataset.state = state;
        if (state !== 'upcoming') badge.querySelector('[data-live-label]').textContent = state === 'live' ? badge.dataset.liveNow : badge.dataset.ended;
      }
    }
  };
  tick();
  setInterval(tick, 1000);
})();
