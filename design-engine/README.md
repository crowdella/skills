# design-engine

Crowdella's design system for vanilla HTML/CSS/JS event and webinar sites: brand tokens on top of Open Props, self-hosted Google Fonts, licensed icons (Lucide, Tabler, Phosphor, allow-listed Iconify sets), design rules, and checks that keep every asset's licence on record.

Lives at `crowdella/skills/design-engine`. Agents read `SKILL.md`; people start here.

## Quick start

```bash
cd design-engine
npm ci --ignore-scripts          # dev-only tools; sites ship no npm code
npm test                          # self-test of the checks
npm run check                     # licence + icon checks on the example
```

Open `examples/webinar/index.html` through a local server (`python3 -m http.server`); external SVG sprites don't load over `file://`.

## What's inside

| Path | What |
|---|---|
| `SKILL.md` | Agent instructions: hard rules, how to apply, scripts |
| `rules/` | Typography, icons, colour, spacing and grid, surfaces, imagery, motion, licensing |
| `tokens/open-props/` | Vendored Open Props files (MIT), listed in `tokens/open-props.json` |
| `tokens/site.tokens.template.css` | Semantic tokens; the brand kit fills the BRAND block per site |
| `tokens/base.css`, `tokens/reveal.js` | Reset, layout primitives, icon/image/motion rules; scroll reveal |
| `assets/icons/` | Registered icons plus sprites (`sprite-lucide.svg`, `sprite-tabler-outline.svg`, `sprite-phosphor-duotone.svg`) |
| `assets/fonts/` | Space Grotesk 500/700, Inter 400/500/700, JetBrains Mono 400 (Crowdella brand); Noto Sans JP/KR/SC 400/700 in unicode-range chunks; 25 Latin families for the pairings and width-compatible substitutes (Arimo, Tinos, Carlito, Caladea, Gelasio, Cousine); each with `LICENSE.txt` |
| `fonts/font-map.json`, `fonts/pairings.json` | 57 commercial/system fonts mapped to Google fonts (with fit rating); 17 curated pairings in 6 styles |
| `i18n/` | UI strings for en, es, fr, de, ja, ko, zh-Hans (English supported; the other six are beta, pending native-speaker review) |
| `tokens/locale.js` | Event date/time in the page language, visitor's local time, countdown |
| `registry/registry.json` | Every asset: path, source, version, licence, SHA-256 |
| `registry/allowlist.json` | Allowed licences, icon families, blocked Iconify sets (brand logos, emoji) |
| `licenses/` | Full licence texts; `licenses/spdx/` holds standard texts for metadata-only packages |
| `THIRD_PARTY_NOTICES.md` | Generated from the registry |
| `examples/webinar/`, `examples/webinar-ja/`, `examples/font-pairings/` | Reference pages (English, Japanese) and the pairing specimen |
| `tests/` | Self-test and failing fixtures |

## Pinned dev dependencies (4 Dec 2026)

| Package | Version | Licence |
|---|---|---|
| lucide-static | 1.87.0 | ISC (Feather-derived icons MIT, recorded per icon) |
| @tabler/icons | 3.55.0 | MIT |
| @phosphor-icons/core | 2.1.1 | MIT |
| open-props | 1.7.23 | MIT |
| @fontsource/inter, space-grotesk, jetbrains-mono | 5.3.0 | OFL-1.1 |
| @fontsource/noto-sans-jp, noto-sans-kr, noto-sans-sc | 5.3.1 | OFL-1.1 |
| 22 more @fontsource families for pairings and substitutes (see package.json) | 5.3.x | OFL-1.1 |

None of them has install scripts; install with `--ignore-scripts` anyway. `@iconify-json/<set>` packages are added one at a time, only when needed, after reading the set's licence.

## Typical changes

```bash
npm run add-icon -- lucide ticket badge-check
npm run add-icon -- phosphor rocket-launch --weight duotone
npm run add-font -- dm-serif-display --weights 400     # after: npm i -D -E @fontsource/dm-serif-display
npm run sprite && npm run notices && npm run check:licences
```

Commit `assets/`, `registry/`, `licenses/` and `THIRD_PARTY_NOTICES.md` together. CI should run `npm test` and `npm run check:licences`.

## Status of external tools

- Figma MCP: reference only; paid Dev seat at launch.
- Krea: not used in shipped work until the paid plan (bought before launch).
- 21st.dev: reference only (React/Tailwind; per-component licences).
