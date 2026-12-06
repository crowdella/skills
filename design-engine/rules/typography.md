# Typography

## Matching the customer's brand fonts (brand kit)

"We match your brand" covers fonts as well as colours. The brand kit reads the font names from the customer's site CSS (`font-family` of headings and body), PDFs or brand guide, then:

1. `npm run match-font -- --heading "<heading stack>" --body "<body stack>" [--style <style>]`
2. The result gives each role a Google font and a **fit**:
   - `google`: they already use a Google font; we self-host the same one.
   - `metric`: same character widths (Arimo for Arial/Helvetica, Tinos for Times, Carlito for Calibri, Caladea for Cambria, Gelasio for Georgia, Cousine for Courier).
   - `close`: same style and proportions (e.g. Proxima Nova → Figtree, Gotham → Montserrat, Futura → Jost, Avenir → Nunito Sans, Garamond → EB Garamond).
   - `approx`: same mood, visibly different. **Tell the customer** in the preview message.
   - `default`: unknown font; ask the customer for the font name.
   - `paired`: the brand had no font for that role; a partner came from `fonts/pairings.json`.
3. Put the printed tokens into `site.tokens.css`; run the printed vendor commands if a font isn't in `assets/fonts` yet.
4. `npm run check:fonts -- <site>` must pass: no unhosted font names left in the CSS.

Map: `fonts/font-map.json` (57 commercial and system fonts with aliases and weight words such as "Gotham Bold" or "Söhne Buch"). Pairings: `fonts/pairings.json` (17 pairs across professional, editorial, corporate, premium, minimal, modern; all pre-vendored). Specimen: `examples/font-pairings/`.

**Never** copy the customer's font files from their site. A customer who uploads font files they hold a licence for is handled per site by the MCP and never stored in this repo. **Never modify** vendored font files: several OFL fonts (Lora, Playfair Display, Source) have Reserved Font Names, which forbid modified versions under the same name.

## General rules

- **Families:** at most two (heading + body) plus a mono for code. One family for both is fine and often better.
- **Source:** Google Fonts only, self-hosted through `npm run add-font` (Fontsource). Never copy font files from a customer's site; if their font is paid, use the closest Google Fonts match, or files the customer uploads and holds a licence for.
- **Weights:** load only what the page uses, usually 400 and 700 for body and 500 or 700 for headings. Each weight costs about 15–30 KB.
- **Subsets:** `latin` by default; CJK fonts use `--subsets japanese|korean|chinese-simplified` (chunked automatically); add `latin-ext`, `cyrillic` and so on only when the content needs them.
- **Scale:** use `--text-xs` … `--text-4xl` (fluid `clamp()`). Hero H1 is `--text-4xl`; section H2 is `--text-3xl`; card titles are `--text-lg`/`--text-xl`. Don't skip more than one step between adjacent levels.
- **Line height:** headings `--leading-tight` (1.1), sub-heads `--leading-snug`, body `--leading-body` (1.6).
- **Measure:** body text 60–75 characters (`--measure: 68ch`). Centred text: three lines at most.
- **Wrapping:** `text-wrap: balance` on headings and `pretty` on paragraphs (already in base.css).
- **Pairing guide:** geometric or grotesk heading + humanist body (Space Grotesk / Inter); serif display + sans body (DM Serif Display / IBM Plex Sans) for premium or editorial looks; avoid two display faces.
- **Numbers:** for agendas and countdowns use `font-variant-numeric: tabular-nums`.
- **Other scripts:** Japanese, Korean and Chinese use Noto Sans JP/KR/SC behind the brand's Latin font, with their own line-height and line-breaking rules. See `rules/languages.md`.
- **Don't:** all-caps paragraphs, letter-spacing on body text, weights under 400 for body, or more than 3 font sizes in one card.
