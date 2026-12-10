# Crowdella free event kit (beta)

Turn an event brief into a branded event site or webinar landing page. Collect registrations in your own Google Sheet, your email inbox, or link to your existing registration page. Add an event to attendees' calendars. Free to use, source available. No Crowdella account required.

**Website:** [www.crowdella.com](https://www.crowdella.com/kit/) · **Questions and feedback:** [info@crowdella.com](mailto:info@crowdella.com) · **Status:** beta. It is tested, but expect rough edges; please report anything odd through GitHub Issues or email.

The kit is four skills for AI assistants that load agent skills (such as Claude Code, Codex and Cursor). Your assistant asks a few questions, builds a static site in your brand, and hands you a folder to upload to any web host.

## Quick start: your first event

### 1. Install all four skills together
The skills work as a set and must sit side by side in the same folder.

Needs [Node.js](https://nodejs.org) 18 or later (check with `node -v`).

- **With the skills installer:** `npx skills add crowdella/skills`. On the selection screen press Space on **Select All** (4/4), then Enter; choose **Global** scope and keep **Symlink**. The skills go into `~/.agents/skills/`. It may then offer an extra skill, find-skills, which Crowdella doesn't need.
  - **Claude Code** isn't in the installer's Universal group: on **Which agents do you want to install to?**, arrow down to Claude Code and press Space to tick it, then Enter. Missed it? Copy them once: `mkdir -p ~/.claude/skills && cp -R ~/.agents/skills/{calendar-file,design-engine,event-site-lite,sheets-registration} ~/.claude/skills/`
- **From the ZIP:** unzip, then copy the four folders `calendar-file`, `design-engine`, `event-site-lite` and `sheets-registration` into your assistant's skills folder, next to each other. For Claude Code that's `~/.claude/skills/` (all projects) or `.claude/skills/` inside one project; for other assistants, see their documentation on skills. Nothing else is needed: no npm install, no account.

### 2. Give your assistant a brief
Copy, edit and paste:

> Build a landing page for our webinar "Scaling Clinical Trials with AI" on 21 January 2027, 10:00–10:45, time zone Asia/Tokyo, on Zoom. Hosted by MedNova (events@mednova.example). Speakers: Misaki Sato, Head of Clinical Development, and Ken Takahashi, Data Scientist. Agenda: why AI now (10 min), faster recruitment (15 min), audit-ready AI records (10 min), Q&A (10 min). Use our brand from mednova.example. Our privacy policy is at mednova.example/privacy.

The assistant will ask anything it still needs, including the two choices below.

### 3. Preview it on your computer
The assistant builds a preview into `sites/<event-id>` and serves it locally (`npx serve sites/<event-id>`, or `python3 -m http.server` inside that folder). Previews show a "Preview" banner and aren't meant for publishing.

### 4. Choose how people register
| Option | What happens | You need |
|---|---|---|
| **Google Sheets** (built in) | A form on your site adds each registration as a row in your own Google Sheet. Duplicate emails are refused. | A Google account and about 5 minutes: share your sheet's link, and the assistant gives you a filled-in script to paste and deploy ([Google Sheets setup guide](sheets-registration/SETUP.md)) |
| **Email** (built in) | A form on your site sends each registration to your inbox through Web3Forms, a free form-to-email service. Free plan: 250 a month; no duplicate check. | Your email address and a free access key from web3forms.com: about a minute ([email setup](sheets-registration/EMAIL-SETUP.md)) |
| **Your existing registration page** | Register buttons link to your Zoom, Teams, Google Forms, Microsoft Forms or other page (a free Microsoft Form syncs responses to Excel). That provider handles registration and confirmation. | The link to that page |

You also choose where registration sits: inside the hero, straight after it, near the bottom of the home page (default) or on its own register page. Supply your logo and a hero image if you have them; otherwise a crowd-under-stage-lights graphic is drawn in your brand colours.

Until you choose, the preview shows registration as inactive. The Google Sheets steps (creating the sheet, pasting the script, deploying and authorising it) happen in **your** Google account; the assistant prepares the script for your sheet and event and guides each click, but can't do them for you.

### 5. Write your thank-you message
With Google Sheets, attendees see a thank-you page after registering. Tell the assistant what they should do next, for example *"Zoom will email your joining link within a few minutes. Can't find it? Check your spam folder."* It's saved as `registration.thankYouMessage`. The kit never tells attendees an email is coming unless you write that. If you leave it out, published sites say "Thanks for registering. Add this event to your calendar." Every thank-you page has Add to Calendar buttons.

### 6. Publish
The final build prints "Ready to publish". Then pick how to put it online, always in your own accounts:

- **Netlify Drop** (easiest): `node event-site-lite/scripts/publish.mjs sites/<event-id> --to netlify` zips the site; drag the zip onto app.netlify.com/drop, then sign up free and claim it within the hour.
- **Surge** (free, own domain free): `--to surge` prints one command to run in your own Terminal.
- **Your own host**: `--to zip` gives you a zip for any static host or your IT team.

Crowdella never hosts free-kit sites. Hosting on your own domain comes with a free Crowdella account (coming soon).

### Build without an assistant
```bash
cd event-site-lite
node scripts/build.mjs examples/summit-en.json --out ../sites/summit --preview   # English, 6 pages, Google Sheets mode
node scripts/build.mjs examples/webinar-ja.json --out ../sites/webinar-ja        # Japanese landing page, external Zoom link
```
Every event goes in its own output folder; make as many event projects as you like. The builder only writes to an empty folder, or to a folder it created for the same event, and replaces a build only after every check passes.

## Six kinds of event
Tell your assistant who is hosting. It picks a recipe, and the site's sections, menu and form placement follow:

| Recipe | For | Typical page |
|---|---|---|
| `brand-event` | A brand's own event (e.g. a CIO forum) | Site: keynote, themes, speakers, agenda, venue, form at the bottom |
| `brand-partner-event` | A brand's event with partner sponsors | Same, plus sponsors and "Be a sponsor" |
| `brand-webinar` | A brand's webinar, demo or launch | One page, form in the hero, takeaways, presenters |
| `media-brand-event` | A media house event for one brand | One page, co-branded top bar, form in the hero |
| `media-sponsored-event` | A media house event with sponsors | Site with Sponsors page, own registration page, "Be a sponsor" / "Apply to speak" |
| `media-webinar` | A media house webinar with a brand | One page, co-branded, form in the hero |

## Skills in the kit
| Skill | What it does |
|---|---|
| `event-site-lite` | Brief → static event site (Home, About, Agenda, Speakers, Venue, Contact) or one-page landing page, in your brand: full-bleed poster hero, countdown, partner strip (up to 4), Why / Who should attend, themes, speakers, registration in the hero or its own page, closed state |
| `sheets-registration` | Registration form → your own Google Sheet, through a free Apps Script you deploy; duplicate, consent and spam checks |
| `calendar-file` | A time-zone-safe .ics file and Google, Outlook.com, Microsoft 365 and Apple calendar links |
| `design-engine` | The design system behind the sites: brand colours, self-hosted fonts and font matching, licensed icons, language support, quality checks |

**Languages:** English is supported. Spanish, French, German, Japanese, Korean and Chinese (Simplified) are in beta while their interface text awaits native-speaker review.

## Free kit, free Crowdella account and paid Crowdella
| | Free GitHub kit (this repo) | Free Crowdella account, through MCP (planned) | Paid Crowdella (planned) |
|---|---|---|---|
| Account | None | Crowdella sign-in | Crowdella sign-in |
| Events | Unlimited local projects, one folder each | 1 live event site + 1 landing page at a time | By plan |
| Designs | 1–2 per section | More components | Full library, premium designs and motion |
| Sections | Co-branded top bar (4 partners), keynote spotlight, sponsors (8 logos), why / who should attend, themes, speakers, agenda, venue, FAQ | Plus more sponsor logos, stats | Plus sponsor profiles, awards, testimonials, galleries, past editions, multi-city series |
| Hosting | You upload to any host; that host's terms and limits apply | Hosted by Crowdella | Hosted on your own domain, edits go live from chat |
| Registration | Your Google Sheet (Google's Apps Script quotas apply) or a link to your own registration page; B2B fields, partner-consent checkbox, closed state | Crowdella registration into Google Sheets | Stored in your chosen region and sent to Zoom, GoTo, Teams, Webex, Zoho and CRMs, with retries |
| Calendar | .ics file and calendar links | Served .ics, calendar adds counted | Same, with stats in chat |
| Search | Page title and description | Schema markup and share cards | Plus Search Console |
| Extras | | On-demand recording behind registration | AI images, site chatbot, language switcher |

The MCP columns describe planned capabilities; they're not live yet.

## Tests
`npm test` runs every skill's self-test plus a clean-install build of both examples.

## Licence and attribution
PolyForm Shield License 1.0.0; see `LICENSE` and `NOTICE`. In plain words: you can use, change and share the kit for your own events and for your clients' events, commercially or not. You can't offer it, or anything built from it, as a product that competes with this kit or with Crowdella, whether paid or free. Keep the licence and the `Required Notice` line from `NOTICE` with any copy you share. (This is a plain-language summary; `LICENSE` is what counts.) "Crowdella" and "Let's Calendar" are names of Manomay Informatics LLC and aren't licensed for reuse; please keep the "Built with Crowdella" badge and the Let's Calendar branding on the calendar widget. Third-party fonts (SIL Open Font License 1.1), icons (ISC and MIT) and design tokens (MIT) are listed in `design-engine/THIRD_PARTY_NOTICES.md`, and every vendored file is recorded with its licence and checksum in `design-engine/registry/registry.json`.
