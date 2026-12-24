# Verify document and image optimization

Issue `kqy` added the [opt-in JPEG pass](../../../README.md#downsample-photographs).
Use fresh copies of each fixture and disable `dr`, `fonts`, `dedup` and
`compress` to measure this pass alone. Save and reopen the output before
checking the pixel dimensions, page rendering and text.

```sh
npm test -- test/imageusage.test.ts test/resample.test.ts test/imageopt.test.ts test/jpegencode.test.ts test/optimize.test.ts test/optimize-jbig2.test.ts test/control-optimize.test.ts
```

## Measure the default passes

For `doo`, run the [two-page example](../../../README.md#measure-optimization-savings)
with a fresh document for each save mode. Both pages must extract `Sample`
after reopening. Edit the text on page one and verify that page two still
reads `Sample` even though the pages shared a content stream.

| Measurement | Observed bytes |
|---|---:|
| Original classic save | 1,040 |
| `dedup.bytesSaved` for one merged stream | 58 |
| Classic save after deduplication | 912 |
| `Save({ compressed: true })` after deduplication | 616 |

Use the same save options on both sides to isolate optimization. The report
adds the stream savings from each pass. The file also contains dictionaries,
object headers and cross-reference data. Treat these sizes as observations
for this fixture.

Run `npm test -- test/optimize.test.ts test/optimize-dr.test.ts test/dedup.test.ts test/dedup-images.test.ts test/recompress.test.ts test/control-optimize.test.ts`.

- Check `dr.removed` before counting font savings. Inspect `fonts` and
  `skipped` for the retained glyphs and any incomplete usage scans.
- Compare images with identical samples but different lossless encodings.
  Check the smaller copy survives and shared masks allow a later merge.
- Reopen a Flate stream with a predictor and compare the decoded bytes.
  Recompression must preserve predictor parameters and skip larger results.
- Run the same options through `OptimizeAsync`. Cancellation can leave
  earlier changes in place. Reopen the original bytes before retrying.

## Measure both placements

Run the README's `compressPhotos` on `buildTwoPlacementPdf().bytes` from
[the image fixtures](../../../test/helpers/build-imageopt-pdf.ts). The
same 64 × 64 RGB stream appears twice. [The scan](../../../src/imageusage.ts)
measures the transformed unit square, taking the higher DPI across both
axes and all placements. Here the smaller draw determines the scale.

| `images` option | `lossy` | Changed streams | Output pixels | DPI at 16 pt and 64 pt |
|---|---|---|---|---|
| Omitted | false | 0 | 64 × 64 | 288 and 72 |
| `{}` | true | 1 | 64 × 64 | 288 and 72 |
| `{ dpi: 144, quality: 75 }` | true | 1 | 32 × 32 | 144 and 36 |
| `{ dpi: 144, quality: 75, progressive: true }` | true | 1 | 32 × 32 | 144 and 36 |

These are results for this fixture. An image that would grow stays
unchanged. Check `report.images[0].bytesSaved` against the difference
between the original and replacement encoded stream lengths. Compare
the saved file lengths separately. In the reopened PDF, call
`GetImagePlacements({ minDpi: 144 })` on the first page. Only the larger
draw should fall below the threshold after downsampling.

## Check what stayed in the PDF

- [Placement scan](../../../test/imageusage.test.ts) — draw a Form twice
  at different scales and inspect both draws. Check a rotated placement,
  a widget appearance and an image drawn by a Type 3 glyph. An incomplete
  measurement should prevent replacement.
- [Image rewrite](../../../test/imageopt.test.ts) — confirm the same live
  object number, the retained ICC colour space and the reference to a
  separate `/SMask`. A mask with no draw of its own stays untouched.
  Reacquire the image after saving because object numbers can change.
- [Codec selection](../../../src/imageopt.ts) — a valid 8-bit
  [JPEG 2000 ramp](2026-12-16-jpx-acceptance.md#check-the-original-decoder)
  yields samples through `Decode()` but is skipped by this pass. Expect
  `lossy: true`, an empty `images` list and a `skippedImages` reason
  naming `JPXDecode` when this is the only image.
- [Bilevel optimization](../../../test/optimize-jbig2.test.ts) — inspect
  `report.jbig2` independently. Enabling only the JBIG2 pass leaves
  `lossy` false and both JPEG report lists empty.
