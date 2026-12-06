# Licensing

Every third-party file in this skill is listed in `registry/registry.json` with source, version, licence and SHA-256. `npm run check:licences` fails if anything is unregistered, changed, missing its licence or not allow-listed. `THIRD_PARTY_NOTICES.md` is generated from the registry.

## Allow-list (`registry/allowlist.json`)

| Licence | Allowed | Conditions |
|---|---|---|
| MIT, ISC | Yes | Keep the licence text (in `licenses/`) |
| Apache-2.0 | Yes | Keep the licence and any NOTICE file; mark changed files |
| OFL-1.1 | Yes (fonts) | Licence travels with the font files; never sell fonts on their own |
| CC0-1.0 | Yes | None |
| CC-BY-4.0 | Only with `--allow-credit` | Credit line in notices and wherever required |
| GPL/LGPL, CC BY-SA, any NC, unknown | **No** | n/a |

## Sources (verified 4 Dec 2026)

| Source | Licence | How we use it |
|---|---|---|
| Lucide (`lucide-static`) | ISC; Feather-derived icons MIT (recorded per icon) | UI icons |
| Tabler Icons (`@tabler/icons`) | MIT | UI fallback, industry icons |
| Phosphor (`@phosphor-icons/core`) | MIT | Marketing icons |
| Iconify (`@iconify-json/<set>`) | Per set; framework MIT | Discovery; copy allow-listed sets only. Brand-logo and emoji sets are blocked |
| Open Props | MIT | Tokens |
| Google Fonts via Fontsource (`@fontsource/<id>`) | Fonts mostly OFL-1.1 (some Apache-2.0); packaging MIT | Self-hosted fonts |
| Impeccable | Apache-2.0 | Polish step (separate skill) |
| 21st.dev | Per component, sometimes unknown; its terms require a link back when redistributing | **Reference only.** React/Tailwind, so it doesn't fit our stack anyway. Never copy its code here |
| Figma Community | Free files CC BY 4.0 by default; paid files under Figma's paid licence | Reference. Reuse only CC BY 4.0 or more permissive files, registered with credit. No paid files |
| Figma MCP | Figma terms; full use needs a paid Dev or Full seat | Reference only now; paid Dev seat at launch |
| Krea | Krea terms; commercial licence only on paid plans; free output is watermarked | Not used in shipped work until the paid plan (before launch) |

## Adding a new resource

1. Read the original licence at the source (not a third-party summary) and every file you will ship.
2. If the licence is not allow-listed, stop and ask the owner.
3. Install the npm package pinned: `npm i -D -E <pkg>`. Never use `latest` or a CDN.
4. Add assets only through the scripts, so they are hashed and registered.
5. `npm run notices && npm run check:licences`, and commit the registry, licences and notices together.
6. Skills or code copied from other repos follow the repo-wide rule: lock the commit and list it in the root `THIRD_PARTY_NOTICES.md`.
