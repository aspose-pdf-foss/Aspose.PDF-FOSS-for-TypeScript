# Chrome print-media grid geometry

`goldens.json` records direct item border boxes measured through
`getBoundingClientRect()` in the browser version listed in the fixture.
Chrome ran headless in print media at a 320 × 260 CSS-pixel viewport with
zero body margins. Empty styled items isolate sizing and placement from font
metrics.

Regenerate with `node scripts/gen-flex-goldens.mjs <path-to-chrome> grid`.
The tests compare each recorded position and size with the corresponding
colored rectangle in the PDF, with a 0.025 px subpixel rounding tolerance.
The pagination cases separately assert which colored boxes paint on each
page, including a span that ties two rows together.
