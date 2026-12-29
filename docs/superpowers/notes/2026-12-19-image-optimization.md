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

### Compare framed proof sheets

Run [`priceProof`](../../../README.md#optimize-a-framed-proof-sheet)
with `test/fixtures/fonts/LiberationSans-Regular.woff2` and then
`fonts/LiberationSans-Regular.ttf`. Check the [embedded labels and
frames](2026-12-19-proof-sheets-and-text.md#check-embedded-labels) on
the input to `Optimize()`. Keep the source save in both runs.

| Bytes on `696d45db`, Node 24.16.0 | WOFF2 | TTF |
|---|---:|---:|
| Framed PDF before optimization | 30,936 | 30,941 |
| `dedup.bytesSaved`, 17 merged streams | 17,862 | 17,866 |
| `compress.bytesSaved`, 12 smaller streams | 171 | 171 |
| `report.bytesSaved` | 18,033 | 18,037 |
| Optimized PDF with the same save options | 11,580 | 11,581 |
| Optimized PDF with `Save({ compressed: true })` | 7,897 | 7,899 |

The source save already contains a [font subset](2026-12-18-font-sourcing.md#compare-the-saved-liberation-sans-subsets).
Both runs had an empty `fonts` list and five `skipped` entries with
reason `shrunk program would not be smaller`. Deduplication still
saved space. Compare both pages' `ToPixels().data` byte for byte
against the corresponding unoptimized sheet. Both output layouts
matched, including the last sheet's unused cells.

Reopen the ordinary optimized output and run the defaults again.
On these two files the second report showed zero merged streams,
zero recompressed streams and zero bytes saved. The ordinary save
lengths stayed at 11,580 and 11,581 bytes respectively.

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

Keep a reference to `page.Images[0]` before the 144 DPI run. Its
`Width` remains 64. Read `page.Images[0]` again on the same page and
expect 32. The replacement uses the old object number but a different
stream. On Node 24.16.0 the encoded payload fell from 2,282 to 702
bytes. The JPEG report counted 1,580 bytes saved and the full PDF
shrank by 1,571 bytes.

### Check the JPEG settings

Use fresh copies of the same two-placement fixture. These observations
on `3a71ba87` reproduce `9bv0`. Keep the original file for comparison.

| `images` | Saved pixels | Encoded bytes | Check |
|---|---|---:|---|
| `{}` | 64 × 64 | 1,448 | Default quality 75 retains the gradient |
| `{ dpi: 0 }` or `{ dpi: -72 }` | 1 × 1 | 284 | Both dimensions hit the one-pixel floor |
| `{ quality: NaN }` | 64 × 64 | 305 | All 64 entries in the first JPEG quantization table are zero |

For the last case, read `page.Images[0].RawData` after reopening.
Find the first `FF DB` marker and skip its length and table selector.
Compare the next 64 bytes with the default run. [Quality scaling](../../../src/jpegfdct.ts)
rounds finite input and clamps it to 1–100. `NaN` survives those
operations and becomes zero in the integer table. Check the rendered
gradient even when dimensions match and `bytesSaved` is positive.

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
