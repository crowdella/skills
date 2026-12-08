/* Crowdella free event kit: countdown to the event start (Apache-2.0). Unit names come from the browser (Intl), in the page language. */
(() => {
  const el = document.querySelector('[data-countdown]');
  if (!el) return;
  const start = Date.parse(el.dataset.start), end = Date.parse(el.dataset.end), lang = el.dataset.lang || document.documentElement.lang;
  const clock = el.querySelector('[data-countdown-clock]'), title = el.querySelector('[data-countdown-title]'), fallback = el.querySelector('[data-countdown-fallback]');
  const SIZES = { day: 86400, hour: 3600, minute: 60, second: 1 };
  const label = (unit, n) => { try { return new Intl.NumberFormat(lang, { style: 'unit', unit, unitDisplay: 'long' }).formatToParts(n).filter((p) => p.type === 'unit').map((p) => p.value).join('').trim(); } catch { return unit; } };
  let timer;
  const tick = () => {
    const now = Date.now();
    if (now >= start) {
      title.textContent = now < end ? el.dataset.live : el.dataset.ended;
      clock.hidden = true; fallback.hidden = false; el.classList.add(now < end ? 'is-live' : 'is-over'); clearInterval(timer); return;
    }
    let s = Math.floor((start - now) / 1000);
    for (const unit of Object.keys(SIZES)) {
      const n = Math.floor(s / SIZES[unit]); s -= n * SIZES[unit];
      const v = clock.querySelector(`[data-unit-value="${unit}"]`), l = clock.querySelector(`[data-unit-label="${unit}"]`);
      if (v) v.textContent = unit === 'day' ? String(n) : String(n).padStart(2, '0');
      if (l) l.textContent = label(unit, n);
    }
    clock.hidden = false; fallback.hidden = true;
  };
  tick(); timer = setInterval(tick, 1000);
})();
