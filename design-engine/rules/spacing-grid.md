# Spacing and grid

- **Base unit:** 4px, through the Open Props size scale. Use `--space-3xs` (4) · `--space-2xs` (8) · `--space-xs` (16) · `--space-sm` (24) · `--space-md` (32) · `--space-lg` (48) · `--space-xl` (64) · `--space-section` (64–120, fluid).
- **Rhythm:** related items close together, groups further apart. Inside a card use `--space-xs`/`--space-sm`; between cards use `--grid-gap`; between sections use `--space-section`.
- **Containers:** `.container` max 1200px (`--container`) with fluid side gutters; `.container--narrow` 720px for text pages (privacy, terms, long FAQ).
- **Grid:** `.grid` has 12 columns. Children are full width on mobile; add `md:span-6`, `lg:span-4` and so on. For card lists of unknown length, use `.auto-grid` (set `--auto-grid-min`, default 16rem).
- **Breakpoints:** 480 (large phones), 768 (tablet, `md:`), 1024 (laptop, `lg:`), 1280 (desktop). Design mobile first; test at 360, 768 and 1440 in Playwright.
- **Primitives:** `.stack` for vertical flow (set `--stack-space`), `.cluster` for inline groups such as buttons and tags (set `--cluster-gap`).
- **Touch targets:** at least 44×44px for buttons, links in nav and form controls.
- **Don't:** use magic numbers (13px, 37px), nested containers, or full-bleed text lines on wide screens.
