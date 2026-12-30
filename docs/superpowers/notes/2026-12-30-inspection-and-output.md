# Inspection and distributable output

For epic `1t5g`, keep the received PDF bytes and compare each result with
the input it represents. Preflight sees those bytes. Comparisons, bundles,
page renders and OCR see the current PDF pages, including unsaved edits.
For a dynamic XFA form, [check which pages are being read](2026-12-19-interactive-forms-and-xfa.md#export-the-previewed-form).

## Inspect the received bytes

Run [preflight](../../../README.md#inspect-pdf-structure-before-recovery)
on the [committed samples](../../../test/fixtures/corrupt/PROVENANCE.md)
before opening them (`1t5g.1`). These are the observed results with the
default limits. Every finding in this table has category `malformed`.

| Input | Findings in order | Reason reported by Open |
|---|---|---|
| `gs-x3-offsets-shifted.pdf` | `header` at 0, then `xref` | `xref-unparsable` |
| `gs-x3-startxref-past-eof.pdf` | `xref`, offset absent | `startxref-unreadable` |
| `gs-x3-trailer-keyword-destroyed.pdf` | `xref` at 7352 | `xref-unparsable` |
| `gs-x3-truncated-mid-stream.pdf` | `xref`, missing startxref | `startxref-unreadable` |
| `qpdf-objstm-payload-damaged.pdf` | `object` 1 at 15 | `objstm-undecodable` |
| `qpdf-objstm-source.pdf` | None | No recovery |

All six open with one page each. [Check text and lost objects](2026-12-17-damaged-pdf-recovery.md)
before accepting the result. In the [structural tests](../../../test/source-preflight.test.ts),
repeat with a subarray and compare its backing buffer before and after.
An unsupported structural filter prevents that check. With `maxFileBytes`
set to 1, expect a terminal `limit` at `input` with `allowed: 1` and
`reached` equal to the view length. No object inspection follows that limit.

## Reopen both comparison outputs

First [count edits with and without page breaks](2026-12-30-document-comparison.md#count-the-edits)
on the same revisions. Compare the marked copy below with [paired sheets](2026-12-30-document-comparison.md#reopen-the-tagged-sheets)
to check where each deletion appears.

For `1t5g.2`, open the two [Word revisions](../../../test/fixtures/compare/PROVENANCE.md)
in revision order. Run [CompareMarkup](../../../README.md#compare-documents)
with `compare: { mode: 'pages' }` and each value of `side`. Save and reopen
the marked copies. Page 1 has seven annotations and page 2 has three.
The source has five strikeouts and five carets in total. The destination
has five highlights and five carets. A single edit can affect both sides.

Pass the returned `comparison` to `comparisonToPdf` with `context: 3`.
The reopened one-page report has headings for both original pages and
summarizes 41 deleted words, 106 inserted words and 92% similarity.
Switch to the [missing-page case](../../../test/compare-pdf-report.test.ts)
and search for “Page 2 (first document only)”. The destination has no
such page. Check the [rotated crop](../../../test/compare-markup.test.ts)
separately. The two changed lines have 16 QuadPoints numbers. Rendering
with annotations off should match the unmarked page.

## Follow the exported files

For `1t5g.3`, use [three pages](../../../README.md#export-selected-pages-and-assets)
and select `[3, 1, 3]`. Check the first occurrence of each number in
`entryPoints`, then resolve every asset path against `files`. In split
HTML follow a bookmark to `page-1.html#page-1` and check that an omitted
page keeps its title without a link. Repeat in a single HTML file with
`#page-1`. Inspect [fixed HTML font rules](2026-12-18-html-export.md#check-embedded-fonts)
in each split file.

The [bundle tests](../../../test/export-bundle.test.ts) repeat identical
image bytes from different streams. Two SVG entries share one PNG whose
bytes match the inline export. For the 200 pt mesh, doubling `patchDpi`
from 72 to 144 changes the PNG width from 200 to 400 pixels. The SVG
viewBox stays `0 0 200 200`. Inspect the transparent corner as well as
an interior colour sample.

## Sample the backdrop

For `1t5g.4`, the [pixel tests](../../../test/raster-pixels.test.ts)
paint red with Multiply on the right half of a 2 × 1 page. Compare the
two [straight RGBA samples](../../../README.md#read-pixels-from-a-rendered-page)
with the decoded PNG. Each row occupies eight bytes.

| Background | Left pixel | Right pixel |
|---|---|---|
| `'transparent'` | 0, 0, 0, 0 | 255, 0, 0, 255 |
| `[0.2, 0.4, 0.6]` | 51, 102, 153, 255 | 51, 0, 0, 255 |
| `[0.2, 0.4, 0.6, 0.5]` | 51, 102, 153, 128 | 153, 0, 0, 255 |

Overwrite the first result and compare a fresh synchronous render with
the earlier async buffer. Check the rotated crop separately with an
800-pixel limit. Its 20 × 40 pixels fit at scale 1. Scale 2 exceeds the
limit. For caller renderers see [backend checks](2026-12-17-image-placement-and-raster-tools.md).

## Locate recognized text

For `1t5g.5`, run [read-only OCR](../../../README.md#recognize-text-on-scanned-pages)
on the [rotated and signed inputs](../../../test/recognize-text.test.ts)
with the local test engine. On the 90° crop `[50, 60, 250, 160]` at 144 DPI
the engine receives a 200 × 400 PNG. Its first box `[-8, 20, 80, 40]`
clips to `[0, 20, 80, 40]`. The corresponding PDF corners in image order
are `[60, 60, 60, 100, 70, 100, 70, 60]`. One outside box is dropped.
The accepted text is `é` followed by a newline and `next`.

Compare `[3, 1, 3]` with the bundle check. OCR reports page 1 first
(`skipped`, `has-text`), then page 3 (`ocr`, empty result). Verify the
callback order and the single engine call. On the signed input compare
incremental bytes before and after recognition and verify signature
integrity. Exercise cancellation during the final call separately.

## Optional workflows

The November 26 assessment (`1t5g.6`) identified a concrete use for a
[reusable SVG](../../../README.md#reuse-an-svg-on-several-pages).
The [showcase](../../../examples/feature-showcase/furniture.ts) now draws
one foreground logo template (`1v6v`). In the [four-page check](../../../test/showcase-logo.test.ts),
pages 2 and 4 reference the same indirect Form after reopening. Pages 1
and 3 stay untouched. The separate Bootstrap icon check compares pixels
over red artwork with direct placement.

The assessment deferred six other proposals. These were the conditions
for revisiting them, independent of the logo change.

| Proposal | Evidence to collect |
|---|---|
| Import a particular foreign Form XObject | A caller needing the nested Form and its resources independently of the page. Ghostscript's `ps-reuse.pdf` supplies an input. |
| Author inline images | An output consumer requiring BI/ID/EI. Compare against Ghostscript's `ps-images.pdf`. |
| Author Type 3 glyphs | Independent expected appearance, advance and character mapping for a requested glyph. |
| Change an existing barcode field's symbology | Before and after PDFs with metadata, appearances and decoded values. |
| Keep AI conversation history | A multi-turn transcript with follow-up references, citations and a defined session lifetime. |
| Generate a summary PDF | A source document and an accepted example of the requested summary layout. |

## Run the focused checks

```sh
npm test -- test/source-preflight.test.ts test/corrupt-real.test.ts test/compare-markup.test.ts test/compare-pdf-report.test.ts
npm test -- test/export-bundle.test.ts test/raster-pixels.test.ts test/recognize-text.test.ts test/showcase-logo.test.ts
```
