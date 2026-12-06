# Icons

## Which family

| Context | Family | Weight | Why |
|---|---|---|---|
| UI chrome: nav, buttons, form fields, agenda meta, footer | **Lucide** | line, `--icon-stroke` (1.75) | Neutral, consistent, ISC/MIT |
| A UI or industry concept Lucide lacks | **Tabler** outline | line, same stroke | Same 24px grid and stroke, so it reads as one set with Lucide |
| Marketing feature blocks, "what you'll get", benefit grids | **Phosphor** | one of regular / duotone / fill **per page** | More expressive; duotone works well with brand colour |
| Anything else | **Iconify** set on the allow-list | n/a | Discovery only; copied locally; brand-logo and emoji sets blocked |

## Rules

- **One style group per page:** `line` (Lucide + Tabler outline), `filled`, `phosphor-<weight>` or `other`. A page may use line icons in the chrome *and* Phosphor in a feature grid only with `<meta name="icon-mix-reason" content="feature grid uses duotone for emphasis">`. `check-icons` enforces this.
- **One stroke width per site:** `--icon-stroke`, default 1.75 (1.5 for light, airy brands; 2 for bold brands). Never mix values.
- **Sizes:** `--icon-sm` 16px (inline with small text), `--icon-md` 20px (default), `--icon-lg` 24px (buttons, nav), `--icon-feature` 40px (Phosphor feature icons). Icons sit on the text baseline; in buttons, the gap is `--space-2xs`.
- **Colour:** `currentColor` always. Feature icons may use `--brand-primary`; duotone gets its second tone from the 20% opacity layer automatically.
- **Accessibility:** decorative icons get `aria-hidden="true"`. An icon-only button needs `aria-label` (and ideally a tooltip). Never use an icon as the only signal of a state; pair it with text.
- **No emoji** as icons, bullets or decoration. No icon fonts.
- **Brand logos** (Zoom, LinkedIn, sponsors): not from icon sets. Use the brand's official asset following its brand guidelines, or the sponsor's uploaded logo.
- **Delivery:** prefer the sprite (`npm run sprite`, `<use href>`): one cached file per family. Inline SVG for one or two icons is fine. Tag inline icons with `data-icon="family/weight/name"` so checks can read them.

## Adding icons

```
npm run add-icon -- lucide calendar-clock
npm run add-icon -- tabler presentation --weight outline
npm run add-icon -- phosphor rocket-launch --weight duotone
npm i -D -E @iconify-json/<prefix>   # read the set's info.json licence first
npm run add-icon -- iconify:<prefix> <name>
npm run sprite && npm run notices
```
