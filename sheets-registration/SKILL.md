---
name: sheets-registration
description: Collect event or webinar registrations into the organiser's own Google Sheet with a free Apps Script web app, plus the form script for the page (validation, consent, UTM tags, duplicate and bot checks, clear error messages). Use when a self-hosted event page needs a working registration form without a backend.
---

# sheets-registration

A working registration form with no server: the form posts to a small Apps Script web app in the organiser's own Google account, which opens their spreadsheet by ID and adds one row per registration. Part of the free Crowdella event kit.

## Steps
1. Use a form built by `event-site-lite` with `registration.mode: "sheets"` (or follow the markup in `client/register.js`). Field names: `first_name`, `last_name`, `email`, optional `company`, `job_title`, `phone`, `country`, a required `consent` checkbox and the hidden `website` honeypot.
2. Walk the organiser through `SETUP.md` one step at a time, in their language. Steps in their Google account (create sheet, paste script, deploy, authorise) are theirs to do; tell them exactly what to click. Give them the `EVENT_ID` value.
3. Ask them to open the `/exec` URL and read you the result. If `ok` is false, the `fix` field says what to change.
4. Put the URL in `event.json` → `registration.endpoint` and rebuild.
5. Ask them to register once from a private window (signed out of Google) and confirm exactly one row appeared, then try the same email again and confirm it's refused.

## Rules
- Consent is a real, unticked checkbox with the privacy-policy link; its wording is stored with each row. Never pre-tick it.
- Never ask for more fields than the event needs. Name and email are enough for most webinars.
- The organiser's privacy page must say registrations are stored in their Google account.
- This form doesn't send attendees any email. Don't tell attendees they'll get one unless the organiser sends it themselves and says so in `registration.thankYouMessage`.

## When they outgrow this
If registrations need to reach a webinar platform or CRM automatically, they can link to that platform's own registration page instead (`registration.mode: "external"`), or use a Crowdella account.
