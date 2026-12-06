# Crowdella skills: the free event kit

Skills for AI assistants (Claude, Codex, Cursor and others that load agent skills) that turn an event brief into a branded event website or webinar landing page, with a working registration form and an add-to-calendar file. Free and open source (Apache 2.0).

```bash
npx skills add crowdella/skills
```

Then ask your assistant something like: *"Make a landing page for our webinar on 21 January, 10:00 Tokyo time, using our brand from mednova.example."*

## Skills

| Skill | What it does |
|---|---|
| `event-site-lite` | Brief → static event site (Home, About, Agenda, Speakers, Venue, Contact) or a one-page landing page, in your brand |
| `sheets-registration` | Registration form → your own Google Sheet (free Apps Script, no server); duplicate, consent and bot checks |
| `calendar-file` | Correct, time-zone-safe .ics file and Google / Outlook / Microsoft 365 / Apple calendar links |
| `design-engine` | Design system behind the sites: brand tokens, self-hosted fonts and font matching, licensed icons, 7 languages, quality checks |

Languages: English, Spanish, French, German, Japanese, Korean, Chinese (Simplified).

## Free kit vs Crowdella

| | Free kit (this repo) | Crowdella account (MCP: mcp.crowdella.com) |
|---|---|---|
| Pages | 6-page site or 1 landing page, 1–2 designs per section | Full component library, premium designs and motion |
| Hosting | You upload the files | Hosted on your domain, edits go live from chat |
| Registrations | Your Google Sheet | Your region's database, sent to Zoom, GoTo, Teams, Webex, Zoho and your CRM, retries and alerts |
| Calendar | .ics file | Served .ics with calendar-add stats |
| Events | One per project | Several at once |
| SEO | Page title and description | Schema markup, share cards, Search Console |
| Extras | | AI images, site chatbot, language switcher |

## Requirements
Node.js 18 or later. No npm install is needed to build sites. `design-engine` dev dependencies (`npm ci --ignore-scripts` inside it) are only needed to add new fonts or icons.

## Tests
`npm test` runs every skill's self-test.

## Licence
Apache License 2.0, see `LICENSE` and `NOTICE`. Third-party fonts (OFL-1.1), icons (ISC/MIT) and tokens (MIT) are listed in `design-engine/THIRD_PARTY_NOTICES.md`; every asset is recorded with its licence and checksum in `design-engine/registry/registry.json`. "Crowdella" and "Let's Calendar" are names of Manomay Informatics LLC and aren't licensed for reuse.
