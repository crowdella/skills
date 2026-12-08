---
name: event-site-lite
description: Build a branded event website (Home, About, Agenda, Speakers, Venue, Contact) or a one-page webinar landing page from an event brief, with registration either into the organiser's own Google Sheet or via a link to their existing registration page, and an add-to-calendar file. Static files the organiser hosts anywhere; no account needed. Use when someone wants an event or webinar page built from a brief.
---

# event-site-lite

Part of the free Crowdella event kit. Turns a brief into a finished static site: brand colours and fonts, agenda, speakers, venue, FAQ, registration, and a branded .ics calendar file. Needs the sibling skills `design-engine`, `calendar-file` and `sheets-registration` installed alongside it.

## Steps
1. **Who is hosting, and what kind of event?** This picks the `recipe`:
   - a brand's own event (`brand-event`), a brand's event with partner sponsors (`brand-partner-event`), a brand's own webinar, demo or launch (`brand-webinar`);
   - a media house event for one brand (`media-brand-event`), a media house event with several sponsors (`media-sponsored-event`), a media house webinar with a brand (`media-webinar`).
   The recipe sets the format, where the form sits, the section order and the menu. Webinar recipes use the webinar layout: live badge, date / time / duration / platform, presenters in the hero, form titled "Register for this live webinar", no big countdown band. For webinars also ask for a fuller `description` (what the session covers, what attendees will see, Q&A or recording): plain text, blank line between paragraphs, "- " for bullets; it fills the "About this webinar" block with a session card beside it. Anything the organiser asks for explicitly overrides it. For media-house recipes, put the media house and the brand in `partners` ("Organised by" / "In association with"); they show in the top bar.
2. **Read the brief.** Collect: event name, type (webinar, in person, hybrid), date, start and end time **and the time zone** (an IANA name like `Asia/Kolkata` or `America/New_York`), venue or online platform, organiser name and email, a short summary, speakers (name, title, company, short bio, photo only if they supply one), agenda, FAQ. Ask only for what's missing. Never invent speakers, numbers, quotes or photos.
3. **Ask how people should register** (a real choice; don't assume). The default form asks for first and last name, work email, contact number, company name and job title (required), plus optional department and address, with a consent box for the terms, privacy policy and data processing (set `registration.termsUrl` and `privacyUrl`). Other fields: city, country, pin code; any field can be required or optional and relabelled; an optional partner-sharing checkbox; custom questions are a Crowdella feature. Multi-page sites always get a form-first `register.html` for social, paid and email campaigns:
   - **Google Sheets** (built-in form, registrations land in their own sheet): `registration.mode: "sheets"`, plus their privacy-policy URL. They set up the sheet later with `sheets-registration/SETUP.md`.
   - **Their existing registration page** (Zoom, Teams, Google Forms, Eventbrite…): `registration.mode: "external"`, `externalUrl`, and `externalProvider` (e.g. "Zoom"). The provider handles registration and confirmation; there's no thank-you page on this site.
   - Not decided yet: leave `mode` out. The build is a **preview** with registration visibly inactive.
4. **Ask what attendees should do after registering** (Sheets mode). For webinars ask: "How will people receive their joining instructions?" Save their answer, in their own words and language, as `registration.thankYouMessage` (plain text, one paragraph per line). Only mention an email or a join link if they say they send one, and read it back to confirm it matches what they actually do. If they don't know yet, leave it out: previews show a placeholder they can edit; published sites show "Thanks for registering. Add this event to your calendar."
5. **Language.** Build in the organiser's language: `en` (supported) or, in beta, `es`, `fr`, `de`, `ja`, `ko`, `zh-Hans`. For beta languages, tell them the interface text is awaiting native-speaker review and ask them to check it. Write all content in that language directly.
6. **Format.** `site` (up to 6 pages) or `landing` (one page). Webinars usually suit `landing`.
7. **Brand.** From their website, logo or brochure, take the colours (primary, accent, text, background as hex) and fonts. Map fonts with `design-engine`: `npm run match-font -- --heading "<stack>" --body "<stack>"`, and tell them about any `approx` match. No brand fonts: pick a pairing id from `design-engine/fonts/pairings.json` as `brand.pairing`. Only copy a brand from a site on the organiser's own domain.
8. **Registration placement.** Ask where people should register: in the hero (`hero`), straight after it (`after-hero`), near the bottom of the home page (`bottom`, default) or on its own page (`page`, builds register.html; site format only). Save it as `registration.placement`. Every Register button follows it.
9. **Logo and hero image.** Ask for their logo (`organiser.logo`, shown in the header) and a wide hero photo (`hero.image`; landscape, at least 2000px wide, with empty space for the title). No photo of their own: offer a free stock photo of an audience, stage or venue from Unsplash or Pexels, check on its page that it is free to use commercially (not Unsplash+), and set `hero.credit`. Never use a stock photo to stand in for a named speaker. The poster hero shows it full-bleed as a duotone in their brand colours; set `hero.treatment` to `natural` if their photo is already on-brand, `hero.duotone` to set the two colours, and `hero.focus` to keep faces in frame. No image: a crowd-under-stage-lights graphic in their brand colours is used.
10. **Design.** Choose variants that suit the event: `header` bar|centered, `hero` poster (default: full-bleed photo, title, date, time, venue, CTA; countdown band below) | split | centered, `agenda` timeline|compact, `speakers` grid|list.
11. **Core content for every event and webinar.** Ask for a detailed `description` (what attendees will learn, why attend, benefits, practical details; it becomes the About page on multi-page sites). Speakers: official profile page (`url`) and LinkedIn (`linkedin`) if available. For sponsored events, contacts for sponsorship, delegates and speaking (`contacts`). Agendas can span several days; multi-track agendas are a Crowdella feature.
11b. **Also ask for every event and webinar.** Always ask for: themes or tracks (`themes`), why attend (`takeaways`), who should attend (`audience`), and the keynote or star speaker (`keynote: true`). These are what visitors scan for; a section appears only when it has content, so missing answers mean missing sections. Then ask for what their audience expects and fill only what they give you:
   - partners for the strip under the header ("Organised by", "In association with", "Platinum partner"; up to 4, logos they supply);
   - edition, hashtag and a time note ("followed by networking dinner"); event logo (ask for a light version for the dark hero);
   - a `closing` line ("Join us in Mumbai" / "Reserve your seat");
   - form fields: for Indian B2B events the usual set is mobile (`phone`), company, designation (`job_title`), city, optional department, address and pin code. Rename labels in their words with `registration.labels`. Ask whether they need a partner data-sharing checkbox (`registration.partnerConsent`), in their wording;
   - up to 3 `navLinks` to their own pages (sponsorship form with `kind: "sponsor"`, speaker application with `kind: "speak"`), shown in the top bar and the mobile menu, and a footer blurb and social links (`organiser.about`, `organiser.social`);
   - a `shortName` for the menu bar if the event name is long; `keynote: true` on star speakers for the spotlight; `sponsors` (up to 8 logos, optionally in tiers) when there are sponsors;
   - the menu builds itself: Home · Agenda · Speakers · Sponsors · Venue (only those with content), the Register button, and their links. About and Contact pages only if they ask (`pages`).
   If registration has ended, set `registration.status` to `closed` (optionally `closedMessage`).
12. **Upgrade hooks.** Sponsor tiers, stats, awards, testimonials, past editions, galleries, on-demand recordings behind registration and Zoom/CRM sync are Crowdella features. If the organiser wants them, say so plainly once and point to crowdella.com; the build skips those keys and prints what it skipped. Never put upgrade messages on the attendee-facing site; the preview banner link is for the organiser only.
13. **Write `event.json`** following `schema/event.schema.json` (see `examples/`). Every time must carry the offset that matches the time zone on that date; the build refuses mismatches (a common daylight-saving mistake).
14. **Preview:** `node scripts/build.mjs event.json --out sites/<event-id> --preview`, then serve the folder locally (`npx serve sites/<event-id>` or `python3 -m http.server`) and walk them through it, including the thank-you page.
15. **Registration.** Sheets: walk them through `sheets-registration/SETUP.md`, put the `/exec` URL in `registration.endpoint`. External: check the link opens their registration page.
16. **Publish build:** run the build again without `--preview`. It's ready when it prints "Ready to publish". They upload the folder to any static host (Netlify, GitHub Pages, their web server).

## Rules
- One event per output folder; use `sites/<event-id>` so each event gets its own. Organisers can make as many event projects as they like.
- The builder only writes to empty folders or folders it created for the same event, and replaces a build only after all checks pass.
- Never publish a preview: it shows a "Preview" banner and tells search engines not to index it.
- The consent checkbox stays unticked and links to the privacy policy.
- Never tell attendees they'll receive an email or join link unless the organiser wrote that in `thankYouMessage`.
- Keep the "Built with Crowdella" badge and the Let's Calendar branding on the calendar widget.
- Don't hand-add sponsors, countdowns, animations, multi-step forms, schema markup, chatbots or language switchers: they're outside the free kit.

## Example
`examples/summit-en.json`: 6-page in-person summit, Google Sheets mode with an organiser thank-you message (add your `/exec` URL to make it live).
`examples/webinar-ja.json`: Japanese webinar landing page linking to an external Zoom registration page.
