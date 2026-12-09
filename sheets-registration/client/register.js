// Crowdella free event kit: registration form → Google Sheet (Apps Script web app) or, in email mode, your inbox via Web3Forms. No dependencies.
// Licence: PolyForm Shield 1.0.0 (https://polyformproject.org/licenses/shield/1.0.0). Required Notice: Copyright 2026 Manomay Informatics LLC (https://www.crowdella.com)
// Markup: <form data-register data-endpoint="https://script.google.com/macros/s/…/exec" data-event="<event id>"
//   data-thanks="thank-you.html" data-msg-required="…" data-msg-email="…" data-msg-consent="…"
//   data-msg-duplicate="…" data-msg-error="…" data-msg-ratelimited="…" data-msg-unavailable="…" data-msg-sending="…">
// Error codes from the Apps Script map to: already_registered → Duplicate; rate_limited → RateLimited (wait a minute);
// unavailable / unknown_event / bad_request → Unavailable (contact organiser); busy, server, too_fast, network → Error (try again). … <div role="alert" data-form-status></div></form>
// Field names: first_name, last_name, email, phone, company, job_title, department, city, country, address, pin_code,
// consent (required checkbox), partner_consent (optional checkbox), website (honeypot).
(() => {
  const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
  // Keep UTM tags for the visit even if the visitor browses to another page first.
  try {
    const qs = new URLSearchParams(location.search);
    UTM.forEach((k) => qs.get(k) && sessionStorage.setItem(k, qs.get(k)));
  } catch (e) { /* storage blocked: UTM falls back to the current URL */ }
  const utm = (k) => { try { return sessionStorage.getItem(k) || new URLSearchParams(location.search).get(k) || ''; } catch (e) { return ''; } };

  document.querySelectorAll('form[data-register]').forEach((form) => {
    const loadedAt = Date.now();
    const status = form.querySelector('[data-form-status]');
    const msg = (k) => form.dataset[`msg${k}`] || '';
    // Errors mark the whole form (red border) and bring the message into view, so nobody thinks the form did nothing.
    const markForm = (kind) => { if (kind) form.dataset.state = kind; else delete form.dataset.state; };
    const setStatus = (text, kind) => {
      if (status) { status.textContent = text; status.dataset.kind = kind || ''; }
      markForm(text ? kind : '');
      if (text && status && status.scrollIntoView) status.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    const fieldError = (input, text) => {
      input.setAttribute('aria-invalid', text ? 'true' : 'false');
      const el = form.querySelector(`[data-error-for="${input.name}"]`);
      if (el) el.textContent = text || '';
    };

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      setStatus('');
      let firstBad = null;
      form.querySelectorAll('input, select, textarea').forEach((input) => {
        if (input.name === 'website' || input.type === 'hidden') return;
        let err = '';
        if (input.type === 'checkbox' && input.required && !input.checked) err = msg('Consent') || msg('Required');
        else if (input.required && !String(input.value).trim()) err = msg('Required');
        else if (input.type === 'email' && input.value && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.value.trim())) err = msg('Email');
        fieldError(input, err);
        if (err && !firstBad) firstBad = input;
      });
      if (firstBad) { markForm('error'); firstBad.focus(); return; }

      const endpoint = form.dataset.endpoint;
      if (!endpoint || /REPLACE/.test(endpoint)) { setStatus(msg('Error'), 'error'); console.warn('Registration endpoint not set (see sheets-registration/SETUP.md)'); return; }

      const fd = new FormData(form);
      const data = { event_id: form.dataset.event, language: document.documentElement.lang || '', page: location.href.split('?')[0], referrer: document.referrer, elapsed_ms: Date.now() - loadedAt };
      for (const [k, v] of fd.entries()) data[k] = typeof v === 'string' ? v.trim() : v;
      data.consent = !!form.querySelector('input[name="consent"]')?.checked;
      data.consent_text = form.querySelector('[data-consent-text]')?.textContent.trim() || '';
      const pc = form.querySelector('input[name="partner_consent"]');
      if (pc) { data.partner_consent = pc.checked ? 'yes' : 'no'; data.partner_consent_text = form.querySelector('[data-partner-consent-text]')?.textContent.trim() || ''; } else delete data.partner_consent;
      UTM.forEach((k) => { data[k] = utm(k); });

      const button = form.querySelector('[type="submit"]');
      const label = button?.textContent;
      if (button) { button.disabled = true; button.textContent = msg('Sending') || label; }
      if (form.dataset.provider === 'web3forms') {
        // Email mode (Web3Forms): no server of our own, so the bot checks happen here.
        if (data.website) { location.href = form.dataset.thanks || 'thank-you.html'; return; } // honeypot filled: pretend success
        if (data.elapsed_ms < 2500) { setStatus(msg('Error'), 'error'); if (button) { button.disabled = false; button.textContent = label; } return; } // too fast to be a person
        delete data.website; delete data.elapsed_ms;
        const payload = { access_key: form.dataset.accessKey, subject: form.dataset.subject || 'New registration', from_name: document.title, replyto: data.email, ...data };
        try {
          const res = await fetch(form.dataset.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload) });
          const out = await res.json().catch(() => ({}));
          if (res.ok && out.success) { location.href = form.dataset.thanks || 'thank-you.html'; return; }
          if (res.status === 429) setStatus(msg('Ratelimited') || msg('Error'), 'warning');
          else if (res.status === 400 || res.status === 401 || res.status === 403) { setStatus(msg('Unavailable') || msg('Error'), 'error'); console.warn('Registration setup problem (check registration.accessKey):', out.message || res.status); }
          else setStatus(msg('Error'), 'error');
        } catch (e) { setStatus(msg('Error'), 'error'); }
        finally { if (button) { button.disabled = false; button.textContent = label; } }
        return;
      }
      try {
        // text/plain keeps this a "simple" request: no CORS preflight, which Apps Script can't answer.
        const res = await fetch(endpoint, { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' });
        const out = await res.json();
        if (out.ok) { location.href = form.dataset.thanks || 'thank-you.html'; return; }
        if (out.error === 'already_registered') setStatus(msg('Duplicate'), 'warning');
        else if (out.field) { const input = form.querySelector(`[name="${out.field}"]`); if (input) { fieldError(input, out.error === 'invalid_email' ? msg('Email') : msg('Required')); input.focus(); } }
        else if (out.error === 'rate_limited') setStatus(msg('Ratelimited') || msg('Error'), 'warning');
        else if (['unavailable', 'unknown_event', 'bad_request'].includes(out.error)) { setStatus(msg('Unavailable') || msg('Error'), 'error'); console.warn('Registration setup problem:', out.reason || out.error, '(open the /exec URL to run the setup check)'); }
        else setStatus(msg('Error'), 'error'); // busy, server, too_fast: temporary, the attendee can retry
      } catch (e) {
        setStatus(msg('Error'), 'error');
      } finally {
        if (button) { button.disabled = false; button.textContent = label; }
      }
    });
  });
})();
