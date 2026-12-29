# WOFF / WOFF2 → sfnt ingestion

**Issue:** aspose-pdf-foss-for-ts-6al (P3, feature)
**Date:** 2026-07-14

> `spv` covers [an OTTO face with no transformed tables](../notes/2026-12-18-font-sourcing.md#nimbus-sans-reconstruction).
> Compare the decoded tables before measuring a PDF subset.

## Goal

Let `Document.AddFont` / `AddFontFile` accept `.woff` and `.woff2` font
containers by unpacking them to a raw sfnt (TrueType/OpenType) in memory, then
feeding the existing parse → subset/embed pipeline unchanged. No new public API
surface, no signature changes, zero new runtime dependencies — decompression
uses `node:zlib` (`inflateSync` for WOFF, `brotliDecompressSync` for WOFF2).

## Non-goals

- This design covers ingestion. [HTML export](../../../README.md#embed-fonts-in-fixed-html)
  has a separate WOFF writer.
- No preservation of WOFF metadata/private blocks (ExtendedMetadata, private
  data). They are read past and dropped.
- No variable-font or `hmtx`-beyond-v1 transform support (they don't exist in
  the spec for the affected tables).

## Entry point

[`Document.AddFontFile`](../../../src/document.ts) reads the file and
delegates to `AddFont`. [`parseSfnt`](../../../src/sfnt.ts) recognizes
`wOFF` and `wOF2` by signature and calls `sfntFromWoff(bytes, limits)`
before constructing `SfntFont`. The constructor itself expects an sfnt.
Folder discovery skips both web formats. Use [direct loading](../../../README.md#embed-a-web-font)
for a single face.

## Module: `src/woff.ts`

The decoder is internal to the package.

```ts
function sfntFromWoff(bytes: Uint8Array, limits?: LoadLimits): Uint8Array
```

`limits` defaults to `LoadLimits.defaults`. `AddFont` passes `doc.loadLimits`.

### 1. WOFF decoder — `decodeWoff1(bytes, limits)`

One `InputDecoder` accounts for the compressed tables together.

- Read the 44-byte header (signature `wOFF`, flavor, length, numTables, …).
- Read `numTables` directory entries, each 20 bytes:
  `tag, offset, compLength, origLength, origChecksum`.
- For each table: slice `[offset, offset+compLength)`. If
  `compLength < origLength` → `inflateSync` (zlib). If `compLength == origLength`
  → stored verbatim. A larger `compLength` is inconsistent but currently
  also takes the stored path (`4p5q`).
- Reassemble via the shared sfnt writer (below), using `flavor` as the sfnt
  version (`0x00010000` glyf, `0x4F54544F` CFF).

### 2. WOFF2 decoder — `decodeWoff2(bytes, limits)`

**a. Header + compact table directory.**
Header: signature `wOF2`, flavor, length, numTables, reserved, totalSfntSize,
totalCompressedSize, versions, meta/priv offsets+lengths. Then `numTables`
variable-length directory entries:

- 1 flags byte: bits 0–5 = known-tag index into the static tag table
  (WOFF2 spec Table 6, 63 entries); index `0x3f` means a 4-byte arbitrary tag
  follows. Bits 6–7 = transform version.
- `UIntBase128` origLength.
- `UIntBase128` transformLength — **present only** when the table has a non-null
  transform (glyf/loca with transform version 0, or any table whose
  transformVersion ≠ the null value for its type). Per spec: for glyf/loca the
  null transform is version 3 and carries no transformLength; for all other
  tables the null transform is version 0 and carries none.

Record for each table: `{ tag, transformVersion, origLength, transformLength }`.

**b. Brotli decompress + slice.**
`brotliDecompressSync` the single stream at
`headerEnd + directoryLength` of `totalCompressedSize` bytes. Walk the
decompressed buffer, slicing each table's bytes in directory order using
`transformLength` when the table is transformed, else `origLength`.

**c. glyf/loca reconstruction — `reconstructGlyf(data)`.**
For `glyf` transform version 0:

- Parse the transformed glyf header: `reserved(u16), optionFlags(u16),
  numGlyphs(u16), indexFormat(u16)`, then seven sub-stream sizes (u32 each):
  nContourStream, nPointsStream, flagStream, glyphStream, compositeStream,
  bboxStream, instructionStream. Slice the seven sub-streams.
- For each glyph read `numberOfContours` (i16) from nContourStream:
  - `== 0`: empty glyph (no glyf record).
  - `> 0`: simple glyph. Read per-contour point counts from nPointsStream
    (255UShort), then flags from flagStream and x/y deltas from glyphStream via
    the WOFF2 triplet encoding. Read the instruction length from glyphStream
    and the bytes from instructionStream. Re-encode coordinates using short
    deltas, `SAME` flags and `REPEAT` runs where possible. For `8me`, encode
    each zero delta with `SAME` alone. A nonzero magnitude up to 255 uses
    one byte with `SHORT` and the sign in `SAME`. Store larger deltas in
    two bytes. Run-length encode identical flags in groups of up to 256.
    Compare [whole-face packing](../notes/2026-12-18-font-sourcing.md#liberation-sans-reconstruction)
    and the [saved subset](../notes/2026-12-18-font-sourcing.md#compare-the-saved-liberation-sans-subsets)
    separately. Subsetting preserves simple glyph packing and updates
    component IDs in composite records.
  - `< 0` (0xFFFF -1): composite. Copy the composite component records from
    compositeStream verbatim (they're already in sfnt form) up to the
    end-of-components flag; pull instructions from instructionStream if the
    WE_HAVE_INSTRUCTIONS flag is set.
  - Bounding box: emitted from bboxStream when the per-glyph bbox bitmap bit is
    set, else computed from points (simple glyphs) — composites always carry an
    explicit bbox in bboxStream.
- Return `glyf`, `loca` and `indexFormat` together. Promote short offsets to
  long if the rebuilt table exceeds `0x1fffe` bytes. Set
  `head.indexToLocFormat` at offset 50 to match.

Null transform (glyf/loca transform version 3): both tables pass through the
brotli stream verbatim.

**d. hmtx transform (version 1).**
Read `numHMetrics` unsigned advances. Bits 0 and 1 mark the leading
and trailing bearing arrays as omitted, respectively. Reconstruct each
omitted array from glyph minima. Read [stored bearings](../notes/2026-12-18-font-sourcing.md#check-stored-bearings)
as signed values. The [Mono Italic fixture](../notes/2026-12-18-font-sourcing.md#liberation-mono-italic-horizontal-metrics)
omits both arrays. Other nonzero transform versions raise `UnsupportedFeatureError`.

**e. Reassembly.** Shared sfnt writer, `flavor` as version.

### 3. Shared helpers

- `read255UShort(reader)`, `readUIntBase128(reader)` — WOFF2 variable-length ints.
- `KNOWN_TAGS: string[]` — the 63-entry static table (spec Table 6).
- `writeSfnt(version, tables: {tag, data}[]): Uint8Array` — offset table with
  recomputed searchRange/entrySelector/rangeShift, directory sorted by tag
  ascending, 4-byte-padded bodies, recomputed offsets. Checksums written as 0
  (the parser ignores them, matching `test/helpers/build-sfnt.ts`).
- A small `Reader` mirroring `sfnt.ts` (u8/u16/u32/i16/tag + bounds `need`).

## Error handling

- A transformed `hmtx` with a version other than 1 or a transformed table
  outside `glyf`, `loca` and `hmtx` raises `UnsupportedFeatureError`.
- `InputDecoder` checks declared sizes before decompression. For WOFF2
  the bound covers the sum of all stored table lengths in the Brotli block.
  Exceeding a policy bound raises `ResourceLimitError`.
- Truncated container reads, decompression failures and directory entries
  past the buffer can raise `PdfParseError`. A short required sfnt table
  can still cause a native `RangeError` after decompression. See the
  [stored-length control](../notes/2026-12-18-font-sourcing.md#compare-input-fonts-with-the-pdf-and-html-output).
- CFF (OTTO-flavored) WOFF2: no glyf transform present; tables pass through after
  brotli and reconstruction is skipped, feeding the existing CFF path.

## Testing

The original tests combine generated inputs with hand-built byte vectors.
The [verification guide](../notes/2026-12-18-font-sourcing.md#load-web-fonts-directly)
also covers independently encoded WOFF2 files and decompression limits.

**Helper `test/helpers/build-woff.ts`:**
- `wrapWoff1(sfnt)` — per-table zlib WOFF.
- `wrapWoff2Null(sfnt)` — WOFF2, null transform (glyf/loca verbatim).
- `wrapWoff2Transformed(sfnt)` — WOFF2 with the real glyf transform encoded.

The [ingestion tests](../../../test/woff.test.ts) separate four checks.

- WOFF and untransformed WOFF2 both wrap `buildMinimalTtf()` and
  `makeOttoWithCff()`. Both checks compare outline type and glyph count.
  The TrueType cases also compare `cmap`, advances and every outline.
- For `buildCompositeTtf()`, compare transformed WOFF2 against the source
  and compare its outlines against the untransformed version. Hand-built
  vectors check exact `glyf` bytes, short `loca` offsets and `hmtx` bearings
  reconstructed from glyph minima.
- Register the transformed font with `AddFont`, draw `AB`, save and reopen.
  The extracted text must contain `AB`.
- A transformed `cmap` raises `UnsupportedFeatureError`. Truncating the
  Brotli block raises `PdfParseError`.

The [committed fixtures](../../../test/fixtures/fonts/PROVENANCE.md#woff2-fixtures)
exercise the `glyf` transform, optional `hmtx` reconstruction and CFF input
separately. Tests need no external font tools. See the [Liberation Sans comparison](../notes/2026-12-18-font-sourcing.md#liberation-sans-reconstruction)
for `da9`'s table, outline and embedding checks.

## Files touched

- `src/woff.ts` — new module (decoder).
- `src/sfnt.ts` — call `sfntFromWoff` at the top of `parseSfnt` on WOFF magic.
- `test/helpers/build-woff.ts` — new encoders.
- `test/woff.test.ts` — new tests.
- `README.md` — font-input note.
