# Chrome print-media grid placement

`goldens.json` records each item's border box from Chrome's
`getBoundingClientRect()` in the fixture's identified browser version. Chrome
ran headless in print media with a 320 × 260 CSS-pixel viewport, zero body
margins, and empty styled items to isolate positioning from font metrics.

Regenerate with `node scripts/gen-flex-goldens.mjs <path-to-chrome> grid-placement`.
The tests compare each coordinate to a painted rectangle in the PDF, with a
0.025 CSS-pixel subpixel tolerance.
