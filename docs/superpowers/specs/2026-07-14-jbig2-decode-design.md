# JBIG2Decode image decode — Design

> **Current behaviour (utax).** The decoder now supports Huffman, refinement and halftone regions.
> [JBIG2 decoding](../../../README.md#jbig2-decoding) · [Verification](../notes/2026-12-18-jbig2-decoding.md#segment-dispatch)

> For current page isolation, composition and aggregate handling, follow `fdcy.1–3`.
> See the [verification guide](../notes/2026-12-17-scanned-images-and-embedded-fonts.md).

**Issue:** `aspose-pdf-foss-for-ts-8t9`
**Date:** 2026-07-14
**Status:** Implemented (`8t9`), extended by `utax` and `fdcy`.

## Goal

[`ImageInfo.Decode()`](../../../README.md#jbig2-decoding) returns packed
one-bit samples for the first page of a JBIG2 stream in a PDF image
XObject. The same decoded bitmap supplies rendering. A text region
paints symbols into this bitmap and creates no PDF text objects.
For a standalone PNG, [request explicit encoding](../notes/2026-12-18-jbig2-decoding.md#export-the-decoded-image).
The default export can reject an otherwise decodable scan (`sd53`).

## Scope

**In scope** — JBIG2 **embedded (PDF) organization** only (sequential segment
headers, no file header / random-access table):

- **Generic regions** — arithmetic coding (generic templates GB0–GB3, with
  TPGDON typical-prediction), and **MMR (Group-4)** coding via the existing
  `decodeCcitt` engine.
- **Symbol dictionaries** — arithmetic coding.
- **Text regions** — arithmetic coding; referenced symbols composited onto the
  region bitmap (strips, S/T coordinates, per-region combination operator).
- **`/JBIG2Globals`** — shared segments (typically a global symbol dictionary)
  parsed and made available to the embedded stream's region segments.
- **Page composition** — region bitmaps combined onto the page bitmap using the
  page default pixel value and the segment combination operator (OR default).

**Extensions since `8t9`.** The [follow-up design](2026-08-18-jbig2-completeness-design.md)
covers pattern dictionaries and halftones, generic refinement, `REFAGG`
and `SBREFINE`, and Huffman coding with standard or custom tables.
See [segment dispatch](../notes/2026-12-18-jbig2-decoding.md#segment-dispatch)
for the current supported types.

**Malformed structure** (truncated segment, impossible dimensions, dangling
referred-to segment) → `PdfParseError`.

## Architecture

The initial decoder split the work across five modules. It
**reuses** the existing MQ arithmetic decoder (`jpxmq.ts`) and the existing
CCITT Group-4 engine (`ccitt.ts`) — no new arithmetic-coder code.

| Module | Responsibility |
|---|---|
| `jbig2.ts` | Internal `decodeJbig2(data, globals, width, height, limits?)`. Parse segment headers, resolve references, assemble the page and pack samples. |
| `jbig2arith.ts` | Arithmetic **integer** decoding procedures `IADH, IADW, IAEX, IAAI, IADT, IAFS, IADS, IAIT, IARI, IARDW, IARDH, IARDX, IARDY` and the symbol-ID decoder `IAID` (T.88 Annex A), built on the reused `MqDecoder`. |
| `jbig2generic.ts` | Generic region decode: arithmetic (GB0–GB3 templates + TPGDON) and MMR (delegates to `decodeCcitt`). |
| `jbig2symbol.ts` | Symbol-dictionary decode → ordered array of symbol bitmaps (height-class walk). |
| `jbig2text.ts` | Text-region decode: place referenced symbols onto the region bitmap (strip walk, S/T advance, transposition, combination op). |

### Reused engines

- **`jpxmq.ts` `MqDecoder`** — JBIG2's arithmetic coder (T.88 Annex E) is the
  same MQ coder as JPEG 2000's (T.800 Annex C). The `MqDecoder(data, start, end)`
  + `decode(cx, i)` interface with per-context `Int8Array` state
  (`index<<1 | mps`) is used directly. Each JBIG2 arithmetic procedure allocates
  its own context array sized to its template/procedure.
- **`ccitt.ts` `decodeCcitt`** — MMR-coded generic regions are Group-4. They are
  decoded with `{ k: -1, columns: regionWidth, rows: regionHeight,
  blackIs1: true, byteAlign: false, endOfBlock: false }`, producing the region
  bitmap.

## Data flow

1. [`ImageInfo.Decode()`](../../../src/image.ts) delegates to
   [`decodeImageStream`](../../../src/imagedecode.ts). Decode preceding
   filters and resolve `/JBIG2Globals` from the terminal filter's parameters.
   Decode that stream with its own filters. Pass both byte arrays, the PDF
   image dimensions and document limits to `decodeJbig2`.
2. Select shared segments and the first embedded page before populating
   resource maps. A later page may reuse segment numbers.
3. Store dictionaries and intermediate bitmaps by segment number. Resolve
   references as each region needs them. Only immediate regions paint.
4. Use the PDF image width and height for the output and clip painting to
   that rectangle. Page information supplies the default pixel value.
5. **Pack** — serialize the page bitmap to **1-bpp, MSB-first, each row padded
   to a byte boundary** (standard PDF image sample layout). JBIG2 uses
   `1 = black`; PDF 1-bpc DeviceGray treats `0 = black` under the default
   `[0 1]` decode, so the packed output is **bit-inverted** before return
   (matches pdf.js `Jbig2Stream`). The inverted, packed bytes are the decoded
   sample data `Decode()` returns.

## Error handling

- `PdfParseError` — truncated / structurally invalid segment stream, impossible
  region or symbol dimensions, unresolved referred-to segment.
- `UnsupportedFeatureError` — an unassigned segment type reaches dispatch,
  as in [the type 60 check](../../../test/jbig2-unsupported.test.ts).
- `ResourceLimitError` — a page, region, halftone grid or symbol exceeds
  `maxImagePixels`.
- The decoder is pure and side-effect free: it reads the input bytes and returns
  new sample bytes. A throw mutates nothing in the document model, consistent
  with the rest of the image-decode path.

## Testing

- **Unit — integer arithmetic decoders (`jbig2arith.ts`):** decode hand-authored
  MQ-encoded vectors. A tiny MQ **encoder** helper in `test/helpers/` (the
  encode counterpart of `MqDecoder`) generates the vectors, giving
  encode→decode round-trips for each `IAx` procedure and `IAID`.
- **Unit — segment-header parse (`jbig2.ts`):** hand-built segment-header blobs
  cover short/long form, referred-to-segment count encodings, and page-
  association sizes.
- **Unit — generic region:** small round-trip via a minimal arithmetic
  generic-region encoder helper (or an offline fixture) exercising GB0 template
  and TPGDON.
- [End-to-end tests](../../../test/jbig2.test.ts) compare all packed bytes
  for a generic region and a text region with local or shared symbols.
  They also render the generic image to PNG. See [sample counts](../notes/2026-12-18-jbig2-decoding.md#check-the-public-api).
- [Page comparisons](../../../test/jbig2-pages.test.ts) cover MMR,
  refinement, halftones and Huffman streams against reference images.
- **Gates:** `npm run typecheck` and `npm test` both green.

## Implementation notes

- **Spec reference:** ITU-T T.88 (JBIG2). Cross-check against pdf.js
  `src/core/jbig2.js` and `jbig2enc` output.
- **Segment types** (T.88 §7.3) touched: 0 (symbol dict), 4/6/7 (text region,
  intermediate/immediate/immediate-lossless), 36/38/39 (generic region),
  48 (page info), 49 (end of page), 50 (end of stripe), 51 (end of file),
  62 (extension). Later coverage includes 16 (pattern dictionary),
  20/22/23 (halftone), 40/42/43 (refinement), 52 (profiles) and
  53 (custom Huffman tables).
- **Plan decomposition:** ~6–7 tasks, each a `bd` sub-issue under
  `aspose-pdf-foss-for-ts-8t9`, landed TDD: (1) arithmetic integer decoders +
  MQ encoder helper, (2) segment-header parse + orchestration skeleton,
  (3) generic region (arithmetic + MMR), (4) symbol dictionary, (5) text region,
  (6) `image.ts` dispatch + globals + packing/inversion + end-to-end fixtures,
  (7) graceful rejection + README.
