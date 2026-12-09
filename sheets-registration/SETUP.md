# Connect your registration form to Google Sheets (about 5 minutes)

Registrations go straight into a Google Sheet in **your** Google account. Crowdella never receives them. Steps 1–5 happen in your Google account; your AI assistant can't do them for you, but it prepares the script and guides you through each click.

## 1. Create the sheet and copy its ID
1. Go to **sheets.new** and name the sheet after your event (e.g. "Summit 2027 registrations").
2. Look at the address bar: `https://docs.google.com/spreadsheets/d/`**`1AbCdEf…xyz`**`/edit#gid=0`
3. The part between `/d/` and `/edit` is the **spreadsheet ID**. Copy it.

## 2. Add the script
1. Send your assistant the sheet's link, and the email address that should get a message on each registration (optional). It gives you a script already filled in for your sheet and event (`Code-<event-id>.gs`): nothing to edit.
   (Doing it by hand? Run `node scripts/make-script.mjs event.json --sheet "<sheet link>"`, or paste `apps-script/Code.gs` and fill in `SPREADSHEET_ID`, `EVENT_ID`, `REQUIRED` and `NOTIFY_EMAIL` at the top.)
2. In the sheet: **Extensions → Apps Script**. Select everything in the editor and delete it.
3. Paste **all** of the script. It ends with `function json_(obj) { … }`; if the editor says "Unexpected end of input", part of it is missing: paste again.
4. Click **Save** (disk icon). The toolbar should show `doGet` instead of "No functions".

## 3. Deploy it as a web app
1. **Deploy → New deployment**. Next to *Select type* click the gear and choose **Web app**.
2. *Execute as*: **Me**. *Who has access*: **Anyone**. (Anyone means attendees don't need a Google account; the script only ever writes to your sheet.)
3. Click **Deploy**, then **Authorize access** and choose your account. Google warns that it "hasn't verified this app" because the script is yours: click **Advanced → Go to … (unsafe)** and **Allow**.
   - If the Authorize step was skipped, visitors see Google's "You need access" page. Open the `/exec` URL while signed in, finish **Review permissions → Allow**, then check it again in a private window: it should show `"ok":true`.
   - Google Workspace (work) accounts: if a private window still shows "You need access" after authorising, your admin blocks sharing outside the organisation. Ask them to turn on **Admin console → Apps → Google Workspace → Drive and Docs → Sharing settings → Sharing outside of <your domain>**, or use a personal Gmail account for the sheet and script.
4. Copy the **Web app URL**. It looks like `https://script.google.com/macros/s/AKfy…/exec`. Make sure it ends in **`/exec`** (not `/dev`).

## 4. Run the setup check
Open the `/exec` URL in your browser.
- `{"ok":true, "spreadsheet":"Summit 2027 registrations", …}`: all good.
- `{"ok":false, "error":"setup_spreadsheet_id", "fix":"…"}`: the ID isn't filled in. Get a filled-in script (step 2.1), then deploy a new version (see *Changing the script*).
- `{"ok":false, "error":"setup_no_access", …}`: wrong ID, or the account in *Execute as* can't edit that sheet.
- `{"ok":false, "error":"setup_event_id", …}`: set `EVENT_ID`.

## 5. Connect your site and test, signed out
1. Give the `/exec` URL to your assistant. It goes in `event.json` → `registration.endpoint` with `registration.mode: "sheets"`, then the site is rebuilt.
2. Open your site in a **private/incognito window** (so you're signed out of Google, like your attendees) and register once.
3. Check the sheet: a **Registrations** tab now has a header row and **exactly one** new row.
4. Submit again with the same email: the form says this email is already registered, and no second row appears.

## Changing the script later
**Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.** The URL stays the same. (*New deployment* creates a new URL, which your site wouldn't know about.)

## What attendees see when something goes wrong
| Situation | Message on the form |
|---|---|
| Same email already registered | "This email is already registered for this event." |
| Many people registering at once (over 30 a minute) | "Lots of people are registering right now. Please wait a minute and try again." |
| Script busy, Google hiccup, network problem | "We couldn't save your registration. Please try again in a moment." |
| Setup problem (wrong ID, event id mismatch) | "Registration isn't available right now. Please contact the organiser." Run the setup check in step 4. |

## What's stored
Submitted time, event id, the form's fields (name, email, and any of mobile, company, designation/job title, department, city, country, address, pin code), page language, consent and its exact wording, the optional partner-sharing answer (yes/no) and its wording, UTM tags, page address and referrer. Values that start with `=`, `+`, `-` or `@` are stored as text so they can't run as formulas.

## Bot protection in this release
A hidden honeypot field, a minimum fill time (very fast submissions are asked to try again) and a per-minute limit. There's no CAPTCHA in this release.

## Google's limits
Apps Script has daily quotas set by Google (see "Quotas for Google Services" in Google's Apps Script documentation); notification emails, for example, are limited to about 100 a day on free Google accounts. Ordinary event registration volumes fit comfortably, but very large launches may not. If Google is unavailable, the attendee sees the "try again" message; nothing is retried automatically.
