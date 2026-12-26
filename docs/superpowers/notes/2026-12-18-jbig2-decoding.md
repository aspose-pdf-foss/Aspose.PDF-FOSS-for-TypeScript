# JBIG2 decoder verification

The [first decoder tests](../../../test/jbig2.test.ts) (`8t9`) cover
generic regions and text regions with local or shared symbol dictionaries.
Epic `utax` extended the supported coding paths. The later
[scanned image checks](2026-12-17-scanned-images-and-embedded-fonts.md#jbig2)
cover page selection, stripes, adaptive pixels and mixed symbol dictionaries.
[Lossless compression](../../../README.md#compress-bilevel-scans-with-jbig2)
uses a separate generic-region encoder.

## Run locally

```sh
npm test -- test/jbig2 test/optimize-jbig2.test.ts
```

The [fixture inventory](../../../test/fixtures/jbig2/PROVENANCE.md) identifies
which expected pages came from jbig2dec and which came from the generator.
Use the committed files. No external decoder or fixture regeneration is
needed for the tests.

## Segment dispatch

[Page assembly](../../../src/jbig2.ts) selects the first page before
populating its symbol, pattern, intermediate bitmap and Huffman table maps.
Resolve shared resources from `/JBIG2Globals` and the embedded stream.
A reference must resolve to the right kind of resource. An unused
intermediate contributes no page pixels.

| Region | Buffered | Immediate | Check |
|---|---|---|---|
| Text | 4 | 6, 7 | A symbol dictionary supplies the bitmaps. |
| Halftone | 20 | 22, 23 | A pattern dictionary supplies the tiles. |
| Generic | 36 | 38, 39 | Only 38 and 39 can have unknown data length. |
| Refinement | 40 | 42, 43 | Without a buffer reference, immediate output replaces the page rectangle. |

Profiles (52) add no pixels. The [rejection tests](../../../test/jbig2-unsupported.test.ts)
check that assigned types avoid `UnsupportedFeatureError`, while unassigned
type 60 raises it. Truncated region headers are parse errors. For an
unknown-length generic region, test the arithmetic `FF AC` and MMR `00 00`
terminators followed by a four-byte row count. The [page tests](../../../test/jbig2-pages.test.ts)
also exercise unknown striped height, incomplete trailers, stripe bounds,
pixel limits and a second page that must leave the first intact.

## Coding paths

| Issue | What to verify | Implementation and tests |
|---|---|---|
| `utax.4` | Compare intermediate and immediate text and generic regions. An unused intermediate leaves a blank page. | [Dispatch](../../../src/jbig2.ts), [assembly](../../../test/jbig2-assembly.test.ts) |
| `utax.3` | Check both refinement templates, typical prediction, a buffered reference and replacement of page pixels. | [Refinement](../../../src/jbig2refine.ts), [contexts](../../../test/jbig2-refine.test.ts) |
| `utax.5` | Refine a text instance and a single symbol, then combine multiple symbols. Compare mixed dictionaries with and without the final strip terminator. | [Symbol production](../../../src/jbig2symbol.ts), [REFAGG and SBREFINE](../../../test/jbig2-refagg.test.ts) |
| `utax.1` | Check pattern slicing, Gray-code folding, rotated grids, negative origins, fully skipped cells and consecutive MMR planes. | [Halftones](../../../src/jbig2halftone.ts), [placement and samples](../../../test/jbig2-halftone.test.ts) |
| `utax.6` | Compare canonical codes with printed prefixes for B.1–B.15. Decode custom segment 53 and test out-of-band values. | [Huffman tables](../../../src/jbig2huffman.ts), [codes and tables](../../../test/jbig2-huffman.test.ts) |
| `utax.2` | Use one height-class walk for both integer sources. Test raw and MMR collective bitmaps, custom table order and aggregate IDs. | [Integer sources](../../../src/jbig2ints.ts), [source tests](../../../test/jbig2-intsource.test.ts), [dictionaries](../../../test/jbig2-huffman-symbol.test.ts) |
| `utax.7` | Use one strip walk. Standalone Huffman text builds a symbol-ID table. Aggregates use fixed-width IDs. Refinement switches to arithmetic coding and resumes at the declared byte boundary. | [Text regions](../../../src/jbig2text.ts), [Huffman text](../../../test/jbig2-huffman-text.test.ts) |

## Check the public API

Pass the PDF constants from [the local fixtures](../../../test/helpers/jbig2-fixtures.ts)
to [`inspectJbig2`](../../../README.md#jbig2-decoding). Use
[`inspectScan`](../../../README.md#inspect-a-scanned-page) to check the
decoded length and rendered RGBA buffer separately.

| PDF | Size | Bytes per row | Total bytes | Zero samples |
|---|---|---|---|---|
| `generic_pdf` | 16 × 16 | 2 | 32 | 74 |
| `symtext_pdf` | 12 × 6 | 2 | 12 | 13 |
| `globals_pdf` | 12 × 6 | 2 | 12 | 13 |

The last two PDFs store the same dictionary in different places.
Follow [`decodeImageStream`](../../../src/imagedecode.ts) through the
filters preceding `JBIG2Decode`. Read `/JBIG2Globals` from the terminal
filter's parameters and decode the shared stream with its own filters.
Compare every active sample with the expected arrays. Equal totals alone cannot
detect displaced pixels. For the 15 external streams, the page tests
wrap each stream in a PDF, compare `ImageInfo.Decode()` with the PBM
and check `Page.ToPixels({ scale: 1 })` at native resolution. Invert
each active PBM bit for the default DeviceGray mapping and ignore row
padding. For the HTML path see [backdrop checks](2026-12-18-html-export.md#check-the-backdrops).

## Export the decoded image

For each PDF in the table, call `image.Save({ format: 'png' })` and
read the returned bytes with [`decodePng`](../../../test/helpers/decode-png.ts).
For pixel `(x, y)`, read the expected sample at `y * stride + (x >> 3)`
with mask `0x80 >> (x & 7)`. Expect opaque white for a set bit and
opaque black for a clear bit. Stop at the PDF width on every row.
The PNGs matched all 256, 72 and 72 active pixels respectively.

Check `image.Save()` separately. All three default calls currently throw
`UnsupportedFeatureError` (`sd53`). The [default PNG path](../../../src/imagehref.ts)
requires eight bits per component for these unmasked images. Explicit
PNG export falls back to [packed grayscale decoding](../../../src/imagergba.ts).
The [Node batch helper](../../../src/node.ts) records encoding failures in
`skipped`. Pass `format: 'png'` to exercise the same fallback in a batch.
