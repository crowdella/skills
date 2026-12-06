# Connect your registration form to Google Sheets (about 5 minutes)

Registrations go straight into a Google Sheet in **your** Google account. Crowdella never receives them.

1. **Create a sheet.** Go to sheets.new and name it after your event (for example "Summit 2027 registrations").
2. **Open Apps Script.** In the sheet: **Extensions → Apps Script**. Delete any code in the editor.
3. **Paste the script.** Copy all of `apps-script/Code.gs` into the editor. At the top, set:
   - `EVENT_ID`: the `id` from your `event.json` (the skill tells you).
   - `NOTIFY_EMAIL` (optional): your email, to get a message for each registration.
   Click **Save**.
4. **Deploy.** Click **Deploy → New deployment**. Under *Select type* choose **Web app**. Set:
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
   Click **Deploy**, then **Authorize access** and allow it with your Google account. (Google shows "Google hasn't verified this app" because the script is yours: choose *Advanced → Go to … (unsafe)*. It only touches this sheet.)
5. **Copy the Web app URL** (ends in `/exec`) and give it to the skill. It goes in `event.json` → `registration.endpoint`.
6. **Test.** Open the URL in your browser: you should see `{"ok":true,…}`. Then submit the form on your site once; a row appears in the *Registrations* tab.

## Changing the script later
**Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.** The URL stays the same. (A *New deployment* creates a new URL, which your site wouldn't know.)

## What's stored
Submitted time, event id, name, email, company, job title, phone, country (only the fields your form has), page language, consent and its exact wording, UTM tags and the page address. Duplicate emails for the same event are refused.

## Bot protection
Built in: a hidden honeypot field, a minimum fill time and a per-minute limit. For stronger protection, create a free Cloudflare Turnstile widget, put its secret key in `TURNSTILE_SECRET` and its site key in `event.json` → `registration.turnstileSiteKey`.

## Limits of a self-hosted sheet
Google limits scripts on free accounts (roughly 20,000 web requests and 100 notification emails a day), there are no retries if Google is down, and nothing is sent to Zoom, Teams or your CRM. Crowdella's paid plans handle that: registrations are stored in your chosen region and sent on to your webinar platform, CRM and sheets automatically.
