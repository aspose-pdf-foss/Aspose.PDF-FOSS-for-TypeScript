# RRD filing fidelity

The final pinned comparison matched Chrome's 340 pages and all 243 section
spans when TypeScript used Times New Roman for generic serif and the measured
466.50 pt body width. With the original TypeScript settings it printed 352
pages. Chrome controls reproduced the 12 extra pages by matching the original
TypeScript body width and blank spacer leading. The sections below preserve
the baseline and the successive measurements.

The initial TypeScript `Document.AddHtml` run aborted in a table on the fourth
source section. A six-section excerpt exposed gaps in page breaks, internal
links, and table sizing. The `f2jz.10` remeasurement follows the baseline.

For the smaller regression cases and how to compare page geometry, see
[HTML print verification](2026-12-12-html-print-fidelity.md#reproduce-the-print-checks).
For a local check without the filing or Chrome, run
[`checkPrintedLinks`](../../../README.md#check-links-when-a-header-moves-below-a-float).
It exercises a forced break, fragment destinations in both directions
and a width change. Use the [filing tests](../../../test/html-filing-import.test.ts)
for the legacy width row, empty break paragraph and named anchor.
Only the full comparison below measures all 243 section spans.

## Filing and setup

The source is R.R. Donnelley & Sons Company's December 2013 S-4/A, accession
`0001193125-13-480090`, sequence 1. Its HTML has no stylesheet. It includes 242
explicit `page-break-before:always` paragraphs with a size-3 rule and contents
backlink, 112 named anchors, and legacy tables with percentage-width cells.
The filing uses Times New Roman for most content and Arial Narrow in a notice.
The case-sensitive .NET detector only accepts the break markers after changing
their `Style` attribute name to `style`. [SEC filing](https://www.sec.gov/Archives/edgar/data/29669/000119312513480090/d633964ds4a.htm) ·
[Original HTML mirror](https://edgar-mirror.sec-api.io/29669/000119312513480090/d633964ds4a.htm) ·
[Pinned .NET detector](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-.NET/blob/f2031d86385754816d35804717d2e02a6e1ecbd6/src/Converters/EdgarHtmlRenderer.cs#L29-L42)

- Source SHA-256, including the EDGAR document wrapper, is
  `17674874655f383d2c07d79caa3fe2262689dde15c6b930e99b539b48e9a1633`.
- The excerpt keeps source sections 1, 2, 3, 7, 11, and 19, counted from the
  first cover section and split at the explicit break paragraphs. It retains
  the registration table, contents table, and two linked headings. Its HTML
  SHA-256 is `c5fac8aae05dbefaa28103919de300443cf014baca0534b96dc17f9b578b5ce6`.
- TypeScript at `9a4ce064` and Chrome 152.0.7977.54 used a 658 × 842 pt page with
  90 pt side margins and 72 pt top and bottom margins. TypeScript registered
  the Windows system fonts. The .NET run used default `HtmlLoadOptions` on
  `f2031d86385754816d35804717d2e02a6e1ecbd6` with external resources disabled.
  Its output width was 648.92 pt for the original filing, 657.97 pt for the
  case-normalized filing, and 595 pt for the case-normalized excerpt. All runs
  omitted external images. Chrome's measured media box was 658.08 × 841.92 pt.

## Page breaks and link targets

Count the printed contents backlinks on distinct pages and record how many
baselines fall within the top 120 pt. The source has one cover backlink in
addition to those following explicit breaks. Count PDF link annotations with
positive area and a resolvable local destination. A wrapped HTML link can
produce several PDF annotations. The excerpt omits the targets of some
contents entries, so the two sampled entries both point to retained sections.

| Input and renderer | PDF pages | Backlinks in top 120 pt | Clickable local destinations | Contents page | Two sampled entry destinations |
| --- | ---: | ---: | ---: | ---: | --- |
| Full, Chrome | 340 | 243 / 243 | 359 | 10 | 14, 28 |
| Full, .NET original markup | 418 | 243 / 243 | 243 | 11 | None |
| Full, .NET RRD renderer | 254 | 243 / 243 | 359 | 9 | 13, 21 |
| Excerpt, Chrome | 9 | 6 / 6 | 9 | 6 | 7, 8 |
| Excerpt, .NET RRD renderer | 9 | 6 / 6 | 9 | 6 | 7, 8 |
| Excerpt, TypeScript | 7 | 1 / 6 | 0 | 4 | None |

Chrome and the .NET RRD renderer link the excerpt's cover backlink to page 6
and its Q&A and Summary entries to their headings on pages 7 and 8. Chrome's
`/XYZ` top coordinates are 81.00 and 81.75 pt above those heading baselines,
respectively. The .NET top coordinates match the baselines. Both offsets also
hold in the full filing. TypeScript reports all five excerpt break declarations
as unsupported. Its five post-break backlinks land 354.79 to 625.99 pt below
their page tops. It reports all 37 fragment links as degraded, including the
six backlinks and both sampled entries.

## Table geometry

The registration table declares `width="100%"`, zero cell padding and spacing,
and uses an empty first row to declare percentage-width columns. The
measurements below use the left text-fragment position of each of the five data
cells in the cover registration row. The source row is identical in the full
filing and the excerpt.

| Renderer | PDF page | Text-fragment positions from page left, pt |
| --- | ---: | --- |
| Chrome, full and excerpt | 1 | 96.00, 260.41, 361.82, 421.01, 507.50 |
| .NET RRD renderer, full | 1 | 96.00, 260.38, 361.70, 420.81, 507.02 |
| TypeScript, excerpt | 2 | 96.75, 270.64, 348.46, 411.52, 484.69 |

At the same requested page width, TypeScript shifts the second cell 10.23 pt
right and the last cell 22.81 pt left of Chrome. The .NET RRD renderer's full
filing keeps all five edges within 0.48 pt of Chrome. The narrower .NET excerpt
is used for the break and link comparison only.

The full TypeScript import throws `TypeError: each cell span width must exceed
the cell's horizontal padding` after allocating four pages. Rendering the
first agenda table from source section 4 on its own reproduces the exception.
The table starts with a nonbreaking-space cell and a numbered cell, both
declared at 4%, followed by a wide text cell. The HTML table adapter calls
`autoFitColumns()` without passing the declared cell widths. The renderer also
uses the default 1 px cell padding despite the table's `CELLPADDING="0"`.
The error occurs when the resolved width of a cell leaves zero or negative
space after horizontal padding.

The same defects can affect other HTML with forced breaks, fragment links, and
percent-width tables. The current evidence supports fixing those generic
behaviors first. The comparison covers one filing and one table row, with the
case normalization required to run the .NET RRD renderer.

## Remeasurement after `f2jz.10`

The same input and print settings now produce complete PDFs through the general
TypeScript importer. The full filing preserves all 242 authored breaks, and all
243 contents backlinks appear in the top 120 pt on separate pages. Both
renderers produce working local links to 112 distinct destinations in the full
filing. The annotations differ in count because they follow each renderer's
line wrapping.

| Input and renderer | PDF pages | Backlinks in top 120 pt | Clickable local destinations | Contents page | Two sampled entry destinations |
| --- | ---: | ---: | ---: | ---: | --- |
| Full, TypeScript | 386 | 243 / 243 | 356 | 10 | 14, 23 |
| Full, Chrome | 340 | 243 / 243 | 359 | 10 | 14, 28 |
| Excerpt, TypeScript | 9 | 6 / 6 | 9 | 6 | 7, 8 |
| Excerpt, Chrome | 9 | 6 / 6 | 9 | 6 | 7, 8 |

The TypeScript destinations land on the rendered headings. The two sampled
`/XYZ` top coordinates sit 10 pt above their heading baselines. All full-file
fragment targets resolve. In the excerpt, the 28 reported missing targets point
to sections omitted by the excerpt selection.

The five TypeScript registration-row text starts are 96.00, 260.39, 361.72,
420.83, and 507.05 pt in both runs. The largest horizontal difference from
Chrome is 0.45 pt, within the 1 pt comparison tolerance for these text edges.
TypeScript places the row on page 2 and Chrome on page 1. Both TypeScript PDFs
passed `qpdf --check`.

Comparing the page spans between corresponding contents backlinks accounts for
the 46-page total difference. TypeScript uses one more page in 73 spans, one
fewer page in 27, and the same page count in 143. The results support keeping
the general importer for the measured filing features. The remaining
within-section pagination differences are tracked in `f2jz.16`.

## Within-section pagination after the first `f2jz.16` fixes

Chrome 158.0.8127.108 reproduced the 340-page reference on the same input and
print settings. The starting TypeScript checkout, `3a991c22`, reproduced all
386 pages and the original section counts.

| TypeScript changes applied | Total pages | Equal spans | Longer spans | Shorter spans |
| --- | ---: | ---: | ---: | ---: |
| Starting checkout | 386 | 143 | 73 | 27 |
| Paragraph line spacing uses the computed block font size | 253 | 156 | 0 | 87 |
| Preserve nonbreaking-space lines and legacy `<center>` blocks | 296 | 199 | 0 | 44 |
| Preserve margins after forced page breaks | 340 | 221 | 11 | 11 |

Both PDFs retain all 242 authored breaks and have a contents backlink near the
top of each of the 243 section starts. TypeScript emits 356 clickable local link
annotations and reports no missing fragment targets.

The only extracted text on the extra page in each of the 22 unequal spans is
the printed page number. In source section 46, many 10 pt lines match Chrome's
12 pt baseline advance, and the first content baseline is within 0.47 pt.
TypeScript moves the printed page number to the next page. In the cover,
TypeScript still advances 8 pt text by 9.6 pt in several places, compared with
Chrome's 8.25 pt. The registration row remains on TypeScript page 2 and Chrome
page 1. A scratch run set the cover's 8 pt paragraphs and tables to the
measured 11 px line height and moved the registration row to page 1 at
735.84 pt from the top, compared with Chrome's 734.25 pt. Font-derived line
spacing is tracked in `f2jz.16.1`. The comparison script records section spans
in source order for further diagnosis.

## Font-derived normal line spacing

The `f2jz.16.1` probe loaded the repository's Liberation Serif and Liberation
Sans Regular files as data-URL `@font-face` rules in Chrome 158 on Windows.
It measured the vertical distance between identical spans on either side of
a `<br>`, in a paragraph and in a zero-padding table cell.

| Font | 8 pt | 10 pt | 12 pt |
| --- | ---: | ---: | ---: |
| Liberation Serif | 8.25 pt | 12 pt | 13.5 pt |
| Liberation Sans | 9 pt | 11.25 pt | 13.5 pt |

`test/html-line-height.test.ts` checks those same advances in both HTML paths.
It also checks an authored cell line height, mixed inline fonts, and placement
at the top and foot of a page. The importer quantizes CSS font size to a 1/64 px grid
and rounds ascent, descent and gap individually. It uses horizontal font
metrics or the explicitly selected OpenType typographic metrics. The line band
includes the block and inline extents. The glyph bounds of each packed line
keep ink inside the available page space while preserving the measured line
advances. Browser platforms can expose different metrics.

The full filing now prints 339 TypeScript pages against Chrome's 340.
TypeScript matches 220 of 243 section spans, uses one page more in 11 spans,
and one page fewer in 12. Section 224 is the only span whose page count
changed from the preceding TypeScript measurement. All 242 explicit page
breaks, 243 section-start backlinks, and 112 distinct fragment targets remain.
TypeScript emits 356 clickable local link annotations and reports no missing
fragment targets. The registration row now prints on page 1 at 724.75 pt from
the top, compared with Chrome's page 1 at 734.25 pt. `qpdf --check` passed on the
TypeScript PDF.

## Table spacer rows and first-line indentation

Chrome 158 measured an empty `height="8"` table cell at 6 pt and a
`height="20"` cell with 3 CSS px of padding on each side at 19.5 pt.
The TypeScript importer had reduced the first row to zero and the second
to the padding alone. The table adapter now treats absolute row and cell
heights as minimums. Author CSS can override the legacy attributes, and a
spanning cell contributes to the total height of the rows it covers.

The importer also parsed `text-indent` without passing it to line layout.
In section 59, Chrome starts the first line of the September 4 paragraph at
114.66 pt from the left edge. TypeScript previously started it at 96 pt and
laid out the paragraph in five lines against Chrome's six. Block text now
uses the resolved indent when wrapping its first line. The continuation
starts at the ordinary content edge.

| TypeScript changes applied | Total pages | Equal spans | Longer spans | Shorter spans |
| --- | ---: | ---: | ---: | ---: |
| Starting checkout | 339 | 220 | 11 | 12 |
| Preserve fixed table row and cell heights | 343 | 224 | 11 | 8 |
| Also apply block text indentation | 356 | 225 | 17 | 1 |

The spacer rows bring sections 119, 120, 134, and 142 into agreement with
Chrome. The 18 remaining differences concern which page holds the printed
page number. The default run keeps the registration row on page 1 at
724.75 pt from the top, all 242 authored breaks, all 243 section starts, and
356 clickable local links with zero reported missing fragment targets.
`qpdf --check` passes on the TypeScript PDF.

Scratch runs isolated differences in print settings and font fallback.
Chrome emitted a 466.5 pt link rectangle for a block link spanning the
filing's content area. TypeScript calculates 466 pt from the requested page
width and margins. Giving TypeScript 0.5 pt more horizontal space produced
354 pages and 227 matching spans. Applying Times New Roman as the default
family produced 345 pages and 234 matches. Combining both changes produced
343 pages and 236 matches. These runs modified the TypeScript inputs only.
The pinned comparison uses the original settings.

A 51 pt tall page with zero margins reproduces the font difference. Print
a 30 pt line, then a paragraph containing only `&nbsp;` at 8 pt, then a 10 pt
Times New Roman footer. Chrome fits the footer on the first page. TypeScript
fits it on the first page when the spacer also uses Times New Roman. With the
default generic serif face, the spacer advances 9.6 pt and the footer moves
to the next page. `f2jz.16.3` tracks the font and print-area differences.

## Soft wrapping inside words after `f2jz.16.2`

A Chrome 158 print probe used a 120 CSS px paragraph, 10 pt Courier New,
and a 12 pt line height. Both engines now print `alpha post-` on the first
line and `effective` on the next. Before the fix, TypeScript moved the whole
compound to line two. The regression test carries `effective` across a page
break. Paragraphs and table cells use the same Unicode break opportunities.

The pinned full filing now prints 354 TypeScript pages against Chrome's 340.
Sections 25 and 43 each go from two pages to one, bringing the totals to
227 matching spans, 15 longer and one shorter. TypeScript preserves all 242
authored breaks and 243 section starts, with 356 clickable local jumps and
zero missing fragment targets. The registration row stays on page 1.
`qpdf --check` passes on the TypeScript PDF.

Section 239 now wraps the compound in `each such post-effective amendment`
after `post-`. This changes where the two lines end and keeps their total
height. On the pinned settings Chrome fits `post-effective` on that line.
TypeScript's final body baseline remains at 754.49 pt from the top, compared
with 737.25 pt in Chrome. TypeScript still prints `II-3` on the section's
second page. Chrome places it at 757.50 pt on the first page. The remaining
section span differences are tracked in `f2jz.16`.

## Generic serif and print-area dimensions after `f2jz.16.3`

Chrome 158 and TypeScript both measure the full in-flow print area at 478 pt
wide. With the filing's 8 CSS px body inset on each side, Chrome emits a
466.50 pt link rectangle from x=96 to x=562.50 pt. The same insets leave
466 pt in TypeScript. Chrome's fixed-position probe measures 477.75 × 697.50 pt
inside a 658.08 × 841.92 pt PDF media box. TypeScript's requested page and
margins give a 478 × 698 pt content area. The width experiment matches the
inset in-flow box by changing only the TypeScript right margin to 89.5 pt.
The original comparison uses 90 pt on both sides. [Chrome print parameters](https://chromedevtools.github.io/devtools-protocol/tot/Page/#method-printToPDF)

The 51 pt page-foot probe has a 30 pt opening line, an 8 pt generic-serif
nonbreaking-space paragraph, and a 10 pt Times New Roman footer. In Chrome
the three paragraph boxes measure 30, 8.25, and 12 pt in the unfragmented
print-media DOM. On the printed PDF, the page measures 50.88 pt high and the
footer sits on page 1 at 47.25 pt from the top. TypeScript measures 30, 9.60,
and 12 pt with its built-in serif and moves the footer to page 2. Resolving
bare `serif` to Times New Roman
gives 30, 8.25, and 12 pt in TypeScript and places the footer on page 1 at
47.63 pt. In both TypeScript runs the opening baseline is 10 pt from the
top. Chrome places it at 18 pt. The explicit line-height baseline difference
is tracked separately in `f2jz.25`.

In the original filing's section 46, the last body baselines are 746.09 pt
from the top in TypeScript and 746.25 pt in Chrome. TypeScript puts footer
`36` on page 71 and Chrome puts it on page 70. Mapping `serif` to Times New
Roman keeps it on page 70 at 766.39 pt, compared with Chrome's 766.50 pt.
The width-only adjustment leaves this footer on page 71.

| TypeScript settings on the pinned filing | Pages | Equal spans | Longer spans | Shorter spans |
| --- | ---: | ---: | ---: | ---: |
| Original settings | 354 | 227 | 15 | 1 |
| Bare `serif` resolved to Times New Roman | 345 | 236 | 6 | 1 |
| Right margin adjusted to match Chrome's in-flow body width | 352 | 229 | 13 | 1 |
| Both adjustments | 343 | 238 | 4 | 1 |

Chrome prints 340 pages. All four TypeScript renders preserve the 242 authored
breaks, 243 section starts, and 356 clickable local jumps. All four PDFs pass
`qpdf --check`. Section 239 still uses two pages with both adjustments and one
in Chrome. The remaining span differences stay with `f2jz.16`.

The default importer uses built-in Times-Roman for generic `serif`. A caller
matching this browser's font settings can explicitly configure `resolveFamily`
as the diagnostic does. Generic family mappings vary by user agent, platform,
and locale. The importer continues to use the page size and margins requested
by the caller. The measured half-point difference is specific to the inset
Chrome flow box under these print settings. [CSS font matching](https://www.w3.org/TR/css-fonts-4/#font-matching-algorithm)

## Explicit CSS line-height baselines

For `f2jz.25`, Chrome 158.0.8127.108 printed two Times New Roman lines using
10 pt text and 30 pt CSS line height. Their baselines were at 18 and 48 pt
from the top of the paragraph. TypeScript previously placed them at 10 and
40 pt. With half-leading, TypeScript places them at 18.375 and 48.375 pt and
consumes the same 60 pt total band. The two fonts used in the regression
measurements, Times New Roman and the bundled Liberation Serif, have the
same `hhea` ascender and descender. Chrome snaps the printed baseline to a
CSS pixel. [CSS leading and half-leading](https://www.w3.org/TR/CSS22/visudet.html#leading)

The paired tests cover paragraphs, cells, a Standard-14 substitute, a tight
line height, and an initial blank line. The separate 8 pt spacer probe still
uses the chosen serif font to determine whether the footer fits on page one.

## Embedded-font kerning

In section 153, the same Times New Roman text measured 467.35 pt with nominal
advances and 463.76 pt with OpenType kerning. Chrome printed it in a 463.50 pt
link rectangle. HTML now includes supported Latin pair adjustments in
intrinsic sizing, line fitting, and PDF placement. The regression uses the
bundled Liberation Serif at 10 pt in a 28.5 pt column. Two `AV` groups fit only
when the adjustments across their separating space are included. Both a
paragraph and a table cell keep the following line on the same page.

The pair path measures units and their boundaries incrementally. In a local
6,000-word, six-page probe, it took 0.31 seconds with kerning and 0.22 seconds
with the pair path bypassed. The earlier prototype, which reshaped each
growing line prefix, took 2.66 seconds even with cached positioning tables.

| TypeScript settings on the pinned filing | Pages | Equal spans | Longer spans | Shorter spans |
| --- | ---: | ---: | ---: | ---: |
| Original settings | 352 | 229 | 13 | 1 |
| Bare `serif` resolved to Times New Roman | 344 | 237 | 5 | 1 |
| Right margin adjusted to match Chrome's in-flow body width | 348 | 233 | 9 | 1 |
| Both adjustments | 340 | 241 | 1 | 1 |

Chrome 158 still prints 340 pages. The original settings now match sections
137 and 153. The combined diagnostic now matches sections 153, 169, and 239.
All TypeScript runs retain 242 breaks, 243 section starts, 356 clickable local
jumps and the registration row on page 1. All four pass `qpdf --check`.

With both adjustments, section 224 uses one TypeScript page and two Chrome
pages. Chrome prints the `LOGO` fallback for an unresolved image in the
address table. In a scratch Chrome print removing that one tag, the filing
uses 339 pages and `C-1` moves back onto the section's first page. The table
fallback is tracked in `f2jz.16.4`.

Section 230 uses two TypeScript pages and one Chrome page. Its first-line
indent leaves 405.855 pt. The full line measures 405.898 pt with TypeScript's
kerned Times New Roman advances and 405.797 pt in the unfragmented Chrome DOM.
That difference moves the last word onto another line in TypeScript. In the
reduced paragraph, widening the box from 466.50 to 466.55 pt keeps the word on
the first line. The fractional advance comparison is tracked in `f2jz.16.5`.

## Unavailable images inside table cells

On a 50 pt page with zero margins, Chrome 158 places a nonblank fallback
label 12 pt from the left of its table cell. The 8 pt label's fallback box
is 12 pt high, compared with 8.25 pt for the same label as ordinary text.
The row grows from 37.00 pt with the plain label to 40.75 pt with the
unavailable image. This moves the footer onto page 2. HTML import measures
and places the label as an inline box and reports the unavailable image.

Section 224 now spans two pages in TypeScript and Chrome with the pinned
input. TypeScript prints `LOGO` in the address row and `C-1` on the second
page. No other section span changes. The standard settings give 353 pages
and 230 of 243 matching spans. With Times New Roman and the measured
466.50 pt body width, TypeScript prints 341 pages with 242 matching spans.
Section 230 remains the sole difference in the adjusted comparison and is
tracked in `f2jz.16.5`.

## Fractional embedded font sizes

In the pinned print geometry, Chrome 158 places an ordinary line at x = 96 pt
and a line with `text-indent: 50%` at x = 329.25 pt. The difference confirms
the 466.50 pt body width independently of link rectangles. The left edge of
the 13% indented line is x = 156.645 pt to three decimals, leaving 405.855 pt
of line width.

The section 230 line measures 405.89844 pt at exactly 10 pt with Times New
Roman or the bundled Liberation Serif. In Chrome, both faces measure
405.79688 pt in the unfragmented print-media DOM. The PDF selects 13.33 CSS px
for the authored 10 pt size. The same font advances at 13.33 px (9.9975 pt)
give 405.79696 pt in TypeScript. Chrome uses single-precision arithmetic and
truncates the effective glyph size to hundredths of a CSS pixel. [Blink font description](https://chromium.googlesource.com/chromium/src/+/500947f508e484696c809b5ea84568bfd51b320a/third_party/blink/renderer/platform/fonts/font_description.cc#272) [Blink font size precision](https://chromium.googlesource.com/chromium/src/+/11023945ec0c56553bf2e39c5d422b1bcdcb6aa2/third_party/blink/renderer/platform/fonts/font_cache_key.h#50)

The portable regression uses the same Liberation Serif file in Chrome and
TypeScript. At 10 pt it fits the last word. At 13.34 px the line grows to
406.10156 pt in Chrome and the word wraps. Additional cases at 13.329 px,
8.03 px, and 8.11 px distinguish truncation and the single-precision boundary.
The test checks layout widths through link geometry and reads the emitted
font size from the PDF. PDF font width arrays already round entries to a
thousandth of an em, so extracted glyph bounds can differ from layout widths.

| TypeScript settings on the pinned filing | Pages | Equal spans |
| --- | ---: | ---: |
| Original settings | 352 | 231 |
| Bare `serif` resolved to Times New Roman | 344 | 239 |
| Right margin adjusted to match Chrome's in-flow body width | 347 | 236 |
| Both adjustments | 340 | 243 |

With both adjustments, section 230 now prints `D-4` on the first page of the
section at 760.39 pt from the top, compared with 760.50 pt in Chrome. Both
print 340 pages and every section span agrees. The original settings give
TypeScript the requested paper size and margins, with a 466 pt inset body
and the importer's built-in serif fallback. The 12 extra pages contain only
their printed page numbers. All variants retain the 242 breaks, 243 section
starts, and 356 local jumps and pass `qpdf --check`.
(f2jz.16.5)

## Reproducing the original-settings differences in Chrome

The original TypeScript print uses a 466 pt inset body and the built-in
Times-Roman serif fallback. Seven section footers (46, 49, 107, 136, 167,
175, and 213) move back to the first page when the generic serif alone is
matched. Their last body baselines are already within 0.16 pt of Chrome.
Sections 169, 181, 230, and 239 match when the body width alone is matched.
Either adjustment is sufficient for section 70, where both affect the fit.

Reverse controls use the pinned filing with Chrome's body width set to
466 pt. One control reduces Chrome's bottom margin by 0.5 pt to account for
the measured difference in its fixed print area. A separate control retains
Chrome's original bottom margin and gives its 254 blank 8 pt inherited
serif paragraphs the same 1.2 line height as the built-in TypeScript serif.

| Chrome control | Pages | TypeScript reference | Matching spans |
| --- | ---: | --- | ---: |
| 466 pt body | 345 | Times New Roman serif, original geometry | 242/243 |
| 466 pt body and bottom-margin control | 344 | Times New Roman serif, original geometry | 243/243 |
| 466 pt body and blank 8 pt spacer leading | 352 | Original settings | 243/243 |

Section 70 is the sole difference in the width-only control. The combined
width and spacer control reproduces the same 12 extra pages as the original
TypeScript run and the same page number on each. Conversely, the TypeScript
run with Chrome's measured body width and Times New Roman matches the
unmodified Chrome print across all 243 sections. The two comparisons isolate
the original-settings difference to the print box and default serif metrics.
All ten PDFs passed `qpdf --check`. (f2jz.16)

## Reproduce

Save the original HTML from the SEC or its mirror, then run the following in
the TypeScript repository with Node 24, dependencies installed, and a Chrome
executable. Use a fresh output directory for each run. Each run writes the
HTML input, PDFs that finished rendering, and `metrics.json`. The filing
text and generated PDFs are kept outside the repository.

```powershell
npx tsx scripts/measure-rrd-filing.ts $filing $chrome $fullOutput
npx tsx scripts/measure-rrd-filing.ts $filing $chrome $sampleOutput --sample
npx tsx scripts/measure-rrd-filing.ts $filing $chrome $diagnosticOutput --diagnose-layout
```

`--diagnose-layout` requires Times New Roman to be installed. It writes the
primary comparison, two reduced Chrome probes, three TypeScript variants,
and three Chrome controls. The font variants use the existing resolver
callback to map bare `serif` and delegate other family lists to the default
resolver. This filing has no stylesheet font faces, which a custom resolver
overrides. The Chrome controls adjust layout in scratch renders and leave the
saved filing intact. The JSON records probe geometry, section 46's baselines,
and the Chrome control differences against both the original Chrome print
and the corresponding TypeScript render.

For the .NET comparison, build the pinned checkout for `net9.0`. Use a console
project that references that build and runs the following code with input and
output paths. Run it on the full `filing.html` unchanged, then on copies of
the full and excerpt HTML in which only the break paragraph's `Style`
attribute name is lowercased. This is equivalent to replacing
`(?i)<p(\s+)style(?==.page-break-before:always)` with `<p$1style`.

```csharp
using Aspose.Pdf;

using var doc = new Document(args[0],
    new HtmlLoadOptions { WithoutExternalResources = true });
doc.Save(args[1]);
```

Append the .NET PDF paths to the corresponding measurement commands to
include their metrics. The six measured PDFs passed `qpdf --check`.
