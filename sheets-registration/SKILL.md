---
name: sheets-registration
description: Collect event or webinar registrations into the organiser's own Google Sheet with a free Apps Script web app, plus the form script for the page (validation, consent, UTM tags, duplicate and bot checks). Use when a self-hosted event page needs a working registration form without a backend.
---

# sheets-registration

A working registration form with no server: the form posts to a small Apps Script web app in the organiser's own Google account, which writes each registration to their sheet. Part of the free Crowdella event kit.

## Steps
1. Make sure the page has a form built by `event-site-lite` (or follow the markup in `client/register.js`). Field names: `first_name`, `last_name`, `email`, optional `company`, `job_title`, `phone`, `country`, a required `consent` checkbox and the hidden `website` honeypot.
2. Walk the organiser through `SETUP.md` step by step, in their language. Fill `EVENT_ID` for them so it matches `event.json`.
3. Put the Web app URL they give you in `event.json` → `registration.endpoint` and rebuild the site.
4. Ask them to open the URL (expect `{"ok":true,…}`) and submit one test registration.

## Rules
- Consent is a real, unticked checkbox with the privacy-policy link; its wording is stored with each row. Never pre-tick it.
- Never ask for more fields than the event needs. Name and email are enough for most webinars.
- The organiser's privacy page must say registrations are stored in their Google account.
- Don't put the Apps Script URL anywhere except the form's `data-endpoint`.

## When they outgrow this
Registrations that need to reach Zoom, GoTo, Teams, Webex or a CRM (HubSpot, Salesforce, Zoho, Pipedrive, Dynamics), automatic retries, regional data storage or live stats need a Crowdella account: connect the Crowdella MCP at mcp.crowdella.com. Their existing sheet can stay connected.
