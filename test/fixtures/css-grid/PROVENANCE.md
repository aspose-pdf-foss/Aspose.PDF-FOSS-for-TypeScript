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

## Short unspanned rows

The `short-row-*.pdf` files were printed by Chrome 152.0.7977.54 with
DevTools `Page.printToPDF`, `printBackground: true`, and
`preferCSSPageSize: true`. Prepend the following to the matching HTML fragment
to reproduce each print.

```html
<!doctype html>
<style>
@page{size:125px 70px;margin:0}
html,body{margin:0}
body{font:12px/20px Arial}
</style>
```

In the empty and text cases, the first 45 px row and the 5 px gap leave 20 px
for the second row, which has a 25 px continuation. The rectangles in Chrome's
content stream use CSS pixels, with page two's printed origin at y = 70.
`Blue1` and `Pink` print in the head of the second row, and `Blue2` prints in
the continuation. In the deferred case, 8 px of padding leaves 12 px for a
20 px line, so both cells start on page two at the full 45 px height.

The aligned grid retains 5 px of its leading alignment space on page two.
The bottom-border case leaves 3 px of blank space at the first page edge and
paints the border in the 5 px continuation. The top-border case moves the
empty row to page two because its 8 px border cannot start in 5 px.

`test/cssgrid-oracle.test.ts` checks the page-local rectangles and text
placement against these measurements.

## Break avoidance and line counts

Chrome 158.0.8127.108 printed variants of `short-row-text.html` on the same
125 × 70 CSS-pixel pages. `break-inside: avoid` on the blue item or on a
wrapper inside it moves the entire second row. Two lines in a single block
also move together with the default line counts. With `orphans` and `widows`
both set to one, the first line and the pink cell start on page one. Leaving
60 px for a block with four 20 px lines puts two lines on each page. The
tests generate these variants from the original HTML and check the page-local
text and the deferred row's rectangles.

## Visible overflow from fixed rows

Chrome 158.0.8127.108 printed a 30 px Lead, a 45 px row with four 20 px lines
in one cell, and a following block on 125 × 70 CSS-pixel pages. Two lines
printed on each page. The row used 40 px on page one and 5 px on page two,
where the following block started at y = 5 px. When the row fit entirely on
page one, the following block started at its ending edge on that page and
the remaining lines printed on page two. The tests also check ending borders,
zero-height tracks, and an aligned 10 px track on 25 px pages.
