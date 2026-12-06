# Colour

- **Source:** the brand kit fills the BRAND block in `site.tokens.css`: primary, primary-ink, accent, accent-ink, ink, surface. Everything else derives from those through `color-mix()`.
- **Contrast (WCAG 2.2 AA):** body text 4.5:1 against its background; large text (24px, or 19px bold) and UI parts such as borders of inputs and focus rings 3:1. If the brand primary fails on white, darken it for text and links (`--color-link`) and keep the original for large fills.
- **Roles, not colours:** templates use `--color-text`, `--color-text-muted`, `--color-bg`, `--color-bg-raised`, `--color-bg-sunken`, `--color-border`, `--color-link`, `--color-focus`, `--color-success`, `--color-danger`.
- **Accent:** at most one accent use per section (a badge, a highlighted word, the primary CTA). An accent everywhere is no accent.
- **Proportions:** roughly 60% surface, 30% ink and neutrals, 10% brand and accent.
- **Gradients:** subtle only (Open Props `gradients.min.css` or a two-stop brand gradient). No text gradients on body copy. Text over a gradient must pass contrast at its lightest point.
- **Dark sections:** swap `--color-bg` and `--color-text` inside the section; re-check contrast for links and the accent.
- **States:** hover darkens or lightens by about 8% (`color-mix(in oklab, var(--brand-primary) 92%, black)`), plus a focus ring that is always visible on keyboard focus.
- **Don't:** use colour alone to show meaning (add text or an icon), use pure #000 on #FFF for long text, or add colours outside the tokens.
