# Codec, standards and loader verification

The transparency checks here target PDF/A-1. See [PDF/A-4 verification](2026-12-18-standards-and-document-properties.md#pdfa-4)
for identification, attachments and metadata at part 4.

These are the six features from `nh1t`. The [operation guide](../../../README.md#cancel-operations-and-report-progress)
covers the shared progress and cancellation contract. Run the following
from the repository root with development dependencies installed.

```sh
npm test -- test/jbig2-encode.test.ts test/optimize-jbig2.test.ts test/pdfa-flatten-transparency.test.ts test/shape-features.test.ts test/rich-run-features.test.ts test/feature-consumers.test.ts test/brotli- test/plaintext test/thumbnails.test.ts test/raster-backend.test.ts test/readme-api.test.ts
```

On 17 December 2026, 281 tests in 14 files passed on Node.js 24.16.0.
The examples below also ran against the TypeScript package entry point.
The saved PDFs were reopened with this library. Those checks exercise
integration and provide no independent certification of conformance.

## nh1t.1 — Lossless JBIG2

Run [`compressScans`](../../../README.md#compress-bilevel-scans-with-jbig2)
on the saved default [bilevel fixture](../../../test/helpers/build-bilevelopt-pdf.ts).
One 513 × 128 image changed. The pass reported 8,200 fewer stream bytes.
The first page rendered to identical PNG bytes before optimization and
after reopening. Compare the sample bits separately because padding at
the end of a packed row is outside the visible image.
For externally generated streams see the [JBIG2 page comparisons](2026-12-17-scanned-images-and-embedded-fonts.md#jbig2).
The [decoder tests](2026-12-18-jbig2-decoding.md#coding-paths) also cover
Huffman, refinement and halftone inputs beyond the generic regions the
optimizer writes.

[Design](../specs/2026-11-11-jbig2-lossless-design.md) · [Encoder](../../../src/jbig2encode.ts) · [Eligibility](../../../src/bilevelopt.ts) · [Packed rows](../../../test/jbig2-encode.test.ts) · [Optimization](../../../test/optimize-jbig2.test.ts)

## nh1t.2 — PDF/A-1 transparency

Run [`prepareArchiveCopy`](../../../README.md#flatten-transparency-for-pdfa-1)
on [`constantAlphaPdf()`](../../../test/helpers/build-transparency-fixtures.ts).
At 150 DPI the conversion reported one rasterization. The saved PDF passed
the library's PDF/A-1b check. The centre of the red square over white rendered
as RGBA `[255, 128, 128, 255]`. This fixture contains no text. Use the
separate rotated, vertical and mixed-writing tests for extraction and
selection geometry. Vertical text support was added in `izia` after the
initial design.

[Design](../specs/2026-11-11-pdfa1-transparency-design.md) · [Pass selection](../../../src/pdfaconvert.ts) · [Page replacement](../../../src/pdfaflatten.ts) · [Saved pages, guards and cancellation](../../../test/pdfa-flatten-transparency.test.ts)

## nh1t.3 — OpenType feature selection

Run [`typesetInvoice`](../../../README.md#choose-opentype-features)
on a new document with `fonts/LiberationSans-Regular.ttf`. The first line
measured 61.376953125 pt. Both lines extracted as `Invoice 123` after saving.
That result alone cannot show whether a font supplies a particular alternate.
Use the synthetic lookups to verify the selected glyphs, kerning, precedence,
wrapping and the case where two strings share an outline.

[Design](../specs/2026-11-12-opentype-features-design.md) · [Shaping](../../../src/shape.ts) · [Lookups](../../../test/shape-features.test.ts) · [Rich spans](../../../test/rich-run-features.test.ts) · [Tables and Flow](../../../test/feature-consumers.test.ts)

## nh1t.4 — Brotli

Pass the saved invoice to [`saveWithBrotli`](../../../README.md#save-streams-with-brotli).
The output reopened as PDF 2.0 with one page and both lines intact. Inspect
the filter names and `/Extensions /PDFa` separately in the save tests.
Exercise the expansion limit during decoding and check that the PDF/A
and PDF/X reports still name unsupported streams.

[Design](../specs/2026-11-12-brotli-stream-filter-design.md) · [Byte filters](../../../src/filters.ts) · [Declaration](../../../src/serializer.ts) · [Bounds](../../../test/brotli-filter.test.ts) · [Output modes](../../../test/brotli-save.test.ts) · [Standards](../../../test/brotli-conformance.test.ts)

## nh1t.5 — Literal text

Use the [`convertNotes` example](../../../README.md#render-plain-text) with
UTF-8 `Привет\f\flast` and `fonts/LiberationMono-Regular.ttf`. Supply actual
form feeds. The output reopened with three pages, Cyrillic text on the first
and a blank middle page. A second call to the same destination rejected
with `overwrite: false`. Check BOM precedence, malformed input, unsupported
glyphs and cancellation in the separate file and in-memory tests.

[Design](../specs/2026-11-13-plain-text-loader-design.md) · [Layout](../../../src/plaintext.ts) · [File helper](../../../src/node.ts) · [Pages](../../../test/plaintext.test.ts) · [Files](../../../test/plaintext-file.test.ts)

## nh1t.6 — Thumbnails

Pass `Document.New(PageFormat.custom(400, 600))` to
[`renderPreviews`](../../../README.md#render-page-thumbnails). The decoded
PNG measured 171 × 256 pixels. Verify rotation, crop, enlargement and
page order on nonblank pages. Test explicit built-in dimensions and a
custom backend separately because the canvas limit applies differently.
See the [raster backend and composition checks](2026-12-17-image-placement-and-raster-tools.md).

[Design](../specs/2026-11-16-thumbnails-design.md) · [Fitting and rendering](../../../src/raster.ts) · [Thumbnails](../../../test/thumbnails.test.ts) · [Backend snapshots and limits](../../../test/raster-backend.test.ts)
