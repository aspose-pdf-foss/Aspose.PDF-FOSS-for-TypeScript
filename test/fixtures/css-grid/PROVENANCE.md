# Chrome print-media grid geometry

`goldens.json` records direct item border boxes measured through
`getBoundingClientRect()` in the browser version listed in the fixture.
Chrome ran headless in print media at a 320 × 260 CSS-pixel viewport with
zero body margins. Empty styled items isolate block sizing and placement from
font metrics. The inline cases use 12 px Courier New and compare the grid's
position beside surrounding text and after a line wrap.

Regenerate with `node scripts/gen-flex-goldens.mjs <path-to-chrome> grid`.
The tests compare each recorded position and size with the corresponding
colored rectangle in the PDF, with a 0.025 px subpixel rounding tolerance.
`test/cssgrid-fragmentation-oracle.test.ts` records Chrome 152 `Page.printToPDF`
measurements with backgrounds enabled and 200 × 100 CSS-pixel pages. The
checks cover page-local rectangles, text, continuation borders, and breaks
inside oversized and spanning rows.
