# Surfaces: borders, radii, shadows

- **Radius family:** one per site, taken from the brand's buttons. `--radius` for controls, `--radius-lg` (2×) for cards and media. Sharp brands use `--radius-1`, friendly brands `--radius-2`/`--radius-3`, pill buttons `--radius-round` on buttons only.
- **Shadows:** at most two levels: `--elevation-1` (cards, inputs) and `--elevation-2` (popovers, sticky header, dialogs). Prefer a border plus a soft shadow over a heavy shadow.
- **Borders:** `--border` (1px, `--color-border`). Use a border *or* a background change to separate a surface, rarely both plus a shadow.
- **Cards:** `.card`: raised background, border, `--radius-lg`, `--elevation-1`, padding `--space-sm`. A card that is a link gets a hover lift (translateY(-2px) plus `--elevation-2`) and a visible focus ring.
- **Dividers:** prefer spacing; when needed, a 1px `--color-border` line.
- **Don't:** use glassmorphism blur over busy images (contrast fails), use more than two shadow styles, or round some cards and not others.
