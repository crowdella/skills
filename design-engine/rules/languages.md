# Languages

## Languages (English supported, six in beta)

| Code (`<html lang>`) | Language | Font (CJK fallback) | Strings |
|---|---|---|---|
| `en` | English | brand font | `i18n/en.json` (source) |
| `es` | Spanish | brand font | `i18n/es.json` |
| `fr` | French | brand font | `i18n/fr.json` |
| `de` | German | brand font | `i18n/de.json` |
| `ja` | Japanese | Noto Sans JP | `i18n/ja.json` |
| `ko` | Korean | Noto Sans KR | `i18n/ko.json` |
| `zh-Hans` | Chinese (Simplified) | Noto Sans SC | `i18n/zh-Hans.json` |

Next candidates: Traditional Chinese (`zh-Hant`, Taiwan and Hong Kong) and Portuguese (`pt-BR`). Right-to-left languages (Arabic, Hebrew) need logical CSS properties throughout and are not supported yet. **English is the supported launch language.** The other six are **beta**: their catalogues are AI translations marked `"status": "beta…"` in `_meta`, pending native-speaker review. Tell organisers building in a beta language to check the interface text.

## Tiers
- **Native-language site** (one language, not English): every tier, free skills included.
- **Language switcher** (several languages on one site): paid plans; each extra language uses credits.

## Building a site in one language
1. Set `<html lang="…">` from the table. This one attribute drives fonts, line-breaking and date formats.
2. Write all content directly in that language (don't translate from English if the brief isn't English).
3. Take every interface string (buttons, form labels and errors, consent, footer, chatbot labels) from `i18n/<code>.json`. Never hard-code English UI text. `footer.built_with` and `footer.powered_by_letscalendar` stay in English in every language (brand lines).
4. For `ja`, `ko`, `zh-Hans`: also link the Noto Sans font CSS from `_meta.font`. Keep the brand's Latin font first; base.css adds the Noto font through `--font-cjk`, and `unicode-range` makes browsers download only the character chunks the page uses (about 200–300 KB per weight for a typical page). Use at most two weights (400 and 700).
5. Dates and times: never write them by hand. Use `<time data-event-start="ISO" data-event-tz="IANA zone" data-format="date|time|datetime">` and load `tokens/locale.js`; it formats in the page language. Add `data-local-time` to show visitors their own time.
6. The .ics file uses the same language for its description and the Let's Calendar line.

## Typography by script
- **CJK:** body line-height 1.8, no letter-spacing on headings, no italics (emphasis by weight), measure about 40em. Japanese and Chinese use strict line-breaking; Korean keeps words together (`word-break: keep-all`). All handled in base.css by `:lang()`.
- **German and French:** words and phrases run 20–35% longer than English. Buttons must wrap or shrink gracefully; headings get `hyphens: auto`. Test the longest strings ("Zum Kalender hinzufügen") at 360px wide.
- **Spanish:** inverted punctuation (¿ ¡) is part of the text; don't strip it.
- Mixed scripts (a Japanese page with English product names) are normal: Latin runs use the brand font, CJK runs use Noto.

## Language switcher (paid)
- One path per language: `/` (default), `/ja/`, `/es/` … with `<link rel="alternate" hreflang="…">` on every page (paid SEO).
- Switcher lists languages by their own names (`_meta.nativeName`: 日本語, Español), never flags.
- Optional suggestion banner (`lang.suggest`) when the browser language differs; never redirect automatically.
- Registrations record the page language, so the CRM and webinar platform can follow up in it.

## Adding a language
1. Copy `i18n/en.json` to `i18n/<code>.json`, fill `_meta`, translate every value, keep `{placeholders}` exactly.
2. If the script needs a font, `npm run add-font -- <fontsource-id> --weights 400,700 --subsets <subset>` and set `_meta.font`.
3. Add `:lang()` rules to base.css if the script needs them.
4. `npm run check:i18n` must pass; then get a native-speaker review.
