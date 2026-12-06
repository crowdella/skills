# Imagery

## Sources, in order of preference
1. **Customer uploads:** logos, speaker photos, sponsor logos, venue photos. These are the only source for real people.
2. **Stock:** Unsplash and Pexels. Store each photo's credit (photographer, URL, licence) with the site. Don't use photos with visible third-party brands or recognisable people in a way that implies endorsement.
3. **Our own SVG and CSS:** patterns, shapes, gradients, noise and abstract backgrounds drawn in code.
4. **AI images (Krea or another provider):** hero art, backgrounds and illustrations, on credits. Use them **only once a paid plan with a commercial licence is active** (Krea: before launch). Never depict real people (speakers, staff, customers). Record the provider, model, plan and date in the site's image credits.

## Treatment
- **Ratios:** 16:9 (heroes, video), 4:3 (venue, cards), 1:1 (speakers, sponsors). Use `.media.ratio-*` with `object-fit: cover`. Speaker photos are the same ratio and crop across the page.
- **Consistency:** one treatment per site: either all natural colour, or all with the same brand duotone or overlay. Text over images needs a scrim (gradient overlay) that keeps 4.5:1.
- **Formats:** AVIF or WebP with a JPEG fallback through `<picture>`; SVG for logos and illustrations. Hero at most about 200 KB, cards at most about 80 KB.
- **Performance:** always set `width`/`height` (or `aspect-ratio`) to prevent layout shift; `loading="lazy"` below the fold; `fetchpriority="high"` on the hero image only.
- **Alt text:** describe the content and purpose; `alt=""` for decorative images. Speaker photos: `alt="Portrait of <name>"`.
- **Sponsor logos:** single-colour versions on busy backgrounds; equal optical size, not equal width.
- **Don't:** use stretched or pixelated images, watermarked previews, images from Google search, or images copied from a site the customer doesn't own (this matches the brand ownership check).
