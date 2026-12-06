# Motion

- **Purpose first:** motion explains (where something came from, what changed) or guides attention (countdown, CTA). No motion for decoration alone.
- **Durations:** `--dur-fast` 150ms (hover, press), `--dur-base` 250ms (menus, tabs, accordions), `--dur-slow` 400ms (section reveals). Nothing over 400ms except a countdown tick or a looping hero background.
- **Easing:** `--ease-out` for entering, `--ease-emphasis` for reveals, `--ease-spring` sparingly for playful brands. All come from Open Props `easings.min.css`.
- **What may move:** `transform` and `opacity` only. Never animate layout properties (width, height, top, margin).
- **Patterns in the template set:** scroll reveal (`.reveal` + `reveal.js`, 12px rise, once), countdown to event start, animated agenda (stagger 40–60ms per row, at most 8 rows animated), button hover lift, accordion height through `grid-template-rows` 0fr → 1fr.
- **Reduced motion:** `prefers-reduced-motion: reduce` turns all of it off (handled globally in base.css; `reveal.js` shows content at once). Countdown numbers still update, without animation.
- **Never:** autoplaying video with sound, parallax on text, scroll-jacking, infinite pulsing CTAs, or motion that blocks reading or the form.
- **Emil Kowalski skills** decide the micro-interaction details; they take their durations and easings from these tokens.
