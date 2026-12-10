// Crowdella free kit: sections ease in as they scroll into view, and the photo bands hold while the next section slides over them.
// Content stays visible without JavaScript or with reduced motion: the hidden state only applies once this runs.
(function () {
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) return;
  var root = document.documentElement;
  root.classList.add('rv-on');
  var groups = new Map();
  document.querySelectorAll('[data-rv]').forEach(function (el) {
    var p = el.parentElement; var n = groups.get(p) || 0; groups.set(p, n + 1);
    el.style.setProperty('--rv-i', Math.min(n, 6));
  });
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('[data-rv]').forEach(function (el) { io.observe(el); });
  // Overlay bands: a band taller than the screen sticks only once its bottom is in view, so nothing is hidden.
  var bands = document.querySelectorAll('.keynote--band');
  var bar = document.querySelector('.mainbar');
  function fit() { var top = bar ? bar.offsetHeight : 0; bands.forEach(function (b) { b.style.setProperty('--stick-top', Math.min(top, innerHeight - b.offsetHeight) + 'px'); }); }
  if (bands.length) { fit(); addEventListener('resize', fit, { passive: true }); }
})();
