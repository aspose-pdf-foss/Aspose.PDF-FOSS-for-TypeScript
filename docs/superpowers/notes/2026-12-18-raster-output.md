# Raster output and TIFF import verification

For text, shading, overprint and the original gray and bilevel modes, see
[page rendering checks](2026-12-18-page-rendering.md).

Epic `vk5h` covers the default PNG contract, four additional page encoders,
multi-page TIFF, frame import and raw Group 4 output. The current
[format table](../../../README.md#choose-a-raster-output-format) also covers
[WebP](../../../README.md#import-animation-frames-and-export-webp).
Check the [raster backend](2026-12-17-image-placement-and-raster-tools.md)
separately when replacing the software renderer.

Epic `beup` adds [indexed and adaptive TIFF output](../../../README.md#choose-a-tiff-color-mode).
Use the same odd-width input for all three paths. The source of the
pixels determines which options apply.

| Input | Implementation and design | What to compare |
|---|---|---|
| Raw indices (`beup.1`) | [Indexed frames](../specs/2026-12-21-indexed-tiff-design.md) in [the writer](../../../src/tiffencode.ts) | A 3 × 2 frame with indices 0, 1, 2 / 2, 1, 0 yields bytes `01 20 21 00` at 4 bits. Check the same indices unpacked at 8 bits. |
| PDF pages (`beup.2`) | [Palette mapping](../specs/2026-12-21-tiff-palette-mapping-design.md) in [the renderer](../../../src/raster.ts) | Check every pixel with both the default quantizer and a mapper that reverses the palette. |
| TIFF bytes or PDF pages (`beup.3`) | [Local thresholding](../specs/2026-12-21-bradley-design.md) in [the shared converter](../../../src/bradley.ts) | Read the bilevel samples back in frame order. Check that changing one page's brightness has no effect on another page. |

## Compare page encodings

Start with the [rotated crop](2026-12-18-page-rendering.md#compare-page-coordinates-and-pixels).
Keep the page box and target width fixed when comparing an encoded
page with the RGBA buffer. Check the decoded dimensions before indexing.

Before comparing codecs, [sample the backdrop](2026-12-30-inspection-and-output.md#sample-the-backdrop)
with `ToPixels()`. A translucent backdrop changes the RGB result of
Multiply even where the final pixel is opaque.

Use a coloured page with different top and bottom edges, an odd pixel width
and some unpainted area. Include solid red to distinguish Rec. 601 gray
(76) from a simple channel average. Check decoded pixels as well as file
signatures. A valid header alone cannot reveal an inverted row or a lost
alpha channel.

| Issue | What to verify | Source and tests |
|---|---|---|
| `vk5h.1` | Compare implicit and explicit PNG with the recorded digest. Check the runtime list and rejection of an unknown format. | [Dispatch](../../../src/raster.ts), [format tests](../../../test/raster-format.test.ts) |
| `vk5h.2` | Decode the baseline JPEG and compare dimensions and approximate colours. Compare quality 10 with 95. Reject a transparent background and bilevel mode. | [JPEG encoder](../../../src/jpegencode.ts), [JPEG tests](../../../test/raster-jpeg.test.ts), [mode tests](../../../test/raster-mode.test.ts) |
| `vk5h.3` | Compare original samples with decoded strips. Check unassociated alpha, byte count and row boundaries. Include differently sized frames in one file. | [TIFF encoder](../../../src/tiffencode.ts), [TIFF tests](../../../test/raster-tiff.test.ts) |
| `vk5h.5` | Check bottom-up BGR and four-byte row alignment in BMP. In GIF, verify the palette at and above 256 distinct RGB colours. Inspect the GIF LZW stream with the independent test decoder. | [BMP tests](../../../test/raster-bmp.test.ts), [GIF tests](../../../test/raster-gif.test.ts), [quantizer](../../../src/quantize.ts), [test decoder](../../../test/helpers/decode-gif.ts) |

### Sample three solid colours

Run the [three-square example](../../../README.md#compare-gray-and-bilevel-output)
for `4gtd.6`. At scale 1 the page is 120 × 40 pixels. Sample the centres
at x = 20, 60 and 100 with y = 20. The same values appear in the first
scanline, which uses PNG filter 0 in this example.

| Output | Red | Green | Blue |
|---|---|---|---|
| 8-bit gray PNG | 76 | 150 | 29 |
| Bilevel PNG, threshold 76 | 1 | 1 | 0 |
| Group 4 TIFF, threshold 77, after `decodeTiff` | 0 | 1 | 0 |

For 1-bit samples, strip the PNG filter byte and undo filtering before
reading the packed row. Each row here has 15 bytes. Read the high bit
first. [The TIFF decoder](../../../src/tiff.ts) normalizes these samples
to black = 0, white = 1. Inspect the photometric tag before comparing raw
TIFF bits with decoded pixels. The one-point change in threshold isolates
the global tie rule. [Bradley thresholding](#bradley-thresholding) uses
a neighbourhood and a different tie rule.

## Follow the TIFF frames

Run [`faxPages`](../../../README.md#export-selected-pages-to-one-tiff) on
three pages of widths 21, 33 and 45 points and height 50 points. At scale
2, expect 42 × 100 and 90 × 100 pixels. Importing frame 1 at 144 DPI gives
one 45 × 50 point page. The exported TIFF has no resolution tags, so the
metadata fallback alone would give a 90 × 100 point page.

| Issue | What to verify | Source and tests |
|---|---|---|
| `vk5h.4` | One-based `pages: [3, 1, 3]` selects pages 1 and 3. Check one file with two linked directories and only one copy of each frame. Reject empty and out-of-bounds selections. | [Page ranges](../../../src/pagerange.ts), [document TIFF tests](../../../test/document-totiff.test.ts) |
| `vk5h.6` | Import zero-based frames. Inspect the page list before saving, then reopen the PDF. For a corrupt frame check the original index in `skipped`. Fail when no chosen frame decodes. | [Page import](../../../src/imagepages.ts), [import tests](../../../test/document-addimagepages.test.ts), [density checks](../../../test/tiff-geometry.test.ts) |
| `vk5h.7` | Use the [nine-pixel row](../../../README.md#encode-raw-raster-samples). Check the first and ninth pixels are black, ignore padding and restart each row at a byte boundary. Decode raw T.6 separately from the TIFF container. | [CCITT encoder](../../../src/ccittencode.ts), [Group 4 tests](../../../test/ccitt-encode.test.ts), [compression tests](../../../test/tiff-compression-output.test.ts) |
| `vk5h.8` | Walk all three directories of the [big-endian utif2 file](../../../test/fixtures/tiff/PROVENANCE.md). Expect 40 × 24, 24 × 40 and 33 × 17 pixels and compare each frame against libvips. | [TIFF reader](../../../src/tiff.ts), [external input tests](../../../test/tiff-real.test.ts) |

The utif2 file exercises uncompressed big-endian directory links. The
library writer produces little-endian output. Use both directions to catch
byte-order errors. For compressed output, check the actual compression tags
and pixels, including rows on both sides of a strip boundary. The optional
Java ImageIO check covers LZW, PackBits, one-dimensional Group 3,
[indexed output](#verify-indexed-tiff-frames) and
[Bradley Group 4 output](#bradley-thresholding).

## Verify TIFF compression

For `cb4g`, run [`exportOrder`](../../../README.md#choose-tiff-compression)
on two pages. Expect one LZW frame, two PackBits frames and two fax
frames. Inspect tag 259 in **each** image directory. Page count alone
cannot distinguish the requested encoding from the Deflate default.

| Issue | Encoding | Checks |
|---|---|---|
| `cb4g.1` | LZW, 5 | Restart the dictionary at each strip. Exercise code-width changes, dictionary resets and the end code at the 9-bit boundary. |
| `cb4g.1` | PackBits, 32773 | Keep each row independent. Check the last singleton after a 128-byte packet. Omit the PDF RunLength end marker. |
| `cb4g.2` | Group 3, 3 | Expect T4Options (292) equal to zero. Check the unaligned end-of-line code before each row, the initial white run of length zero on a black-leading row and unused padding bits. |

Use the [compression tests](../../../test/tiff-compression-output.test.ts)
for the [strip writer](../../../src/tiffencode.ts) and [fax encoder](../../../src/ccittencode.ts).
Give `encodeTiff` a packed bilevel first frame and a gray second frame.
With `'g3'` or `'g4'`, expect `TypeError` identifying frame 1. Repeat
with a default RGB render and fax compression. The caller must select
bilevel mode explicitly.

On 2026-12-30 the [Java ImageIO reader](../../../test/helpers/VerifyTiffOutput.java)
verified both directories and every pixel for all three encodings.
The LZW and PackBits inputs are 129 and 257 pixels wide by 200 high.
The fax pages are 2689 and 2691 pixels wide by 199 high. Check the
change in black and white runs near the strip boundary on both pages.
At 337 bytes per packed row the first strip holds 194 rows. Row 193
starts black and ends with seven white pixels. Row 194 starts the
second strip with seven white pixels and ends black (zero-based rows).
Use the [opt-in command](#run-the-checks) to repeat the independent check.

### Check when fax options are rejected

Use two pages, 120 × 100 and 100 × 120 points, and a
[custom backend](../../../README.md#use-a-custom-raster-backend) that
records `pageNumber`. Return an opaque white buffer filled with 255,
with `stride = 4 * width` and `stride * height` bytes. Reset the call
log before each export. Set `format: 'tiff'` for page and thumbnail
output and `maxSize: 24` for thumbnails.

| Export | Calls with RGB or gray and `g3` | Calls with `indexed4` and `g3` | Valid bilevel output |
|---|---|---|---|
| First page's `ToImage` | `[1]` | `[]` | One file, one frame |
| `ToTiff` or `ToTiffAsync` | `[1, 2]` | `[]` | One file, two frames |
| `ToThumbnails` | `[]` | `[]` | Two files, one frame each |

The two middle columns both end in `TypeError` (`dbio`). Repeat with
`g4` for the same results. With `lzw` and `packbits`, all four modes
produce the file and frame counts in the last column. To reject a
bad pairing before a callback receives the PDF, check the
[`TiffExportOptions`](../../../README.md#choose-tiff-compression) first.

```ts
import type { TiffExportOptions } from '@asposefoss/pdf';

function checkFaxMode({ compression, mode }: TiffExportOptions) {
  if ((compression === 'g3' || compression === 'g4') && mode !== 'bilevel') {
    throw new TypeError('Fax compression requires bilevel mode');
  }
}
```

### Verify selected frame order

For `hkyg`, run the [three-page selection](../../../README.md#check-tiff-frame-order)
at scale 1. Repeat with `ToTiffAsync`. The two calls produced identical
bytes for each of the six compression settings. Inspect the two image
directories and compare with [the compression table](../../../README.md#choose-tiff-compression).
Only Group 3 carried T4Options (292), with value 0.

| TIFF frame | Source page | Dimensions | First row, black then white |
|---|---:|---|---|
| 0 | 1 | 9 × 7 | 1 black, 8 white |
| 1 | 3 | 17 × 11 | 3 black, 14 white |

The [decoder](../../../src/tiff.ts) returned the first rows as `7f ff`
and `1f ff ff` in one-bit gray. Its high bits represent the leftmost
pixels and zero denotes black here. Compare only the visible columns.
The raw bilevel **encoder input** below uses one for black.

`ToTiff` and `AddWatermark` both use [`resolvePages`](../../../src/pagerange.ts).
`[3, 1, 3]` produces pages 1 and 3 once each. `[]` raises `TypeError`
for TIFF and stamps no pages for a watermark. `'0'` raises `RangeError`,
while `'-0'` and `'1-0'` currently raise `TypeError` (`3cv1`). Compare
[repeated file inputs](2026-12-19-whole-document-merge.md#merge-the-same-file-twice)
when the goal is concatenation.

### Compare a nine-pixel frame

Run [the packed sample example](../../../README.md#compare-compression-on-the-same-pixels)
to isolate compression from thresholding. The two rows begin at byte
offsets 0 and 2. Compare the first nine bits of each row. The second
byte's low seven bits are outside the image.

| File | Compression (259) | T4Options (292) | Top row | Bottom row |
|---|---:|---|---|---|
| `lzw` | 5 | Absent | `BWWWWWWWB` | `WBBBBBBBW` |
| `packbits` | 32773 | Absent | `BWWWWWWWB` | `WBBBBBBBW` |
| `fax` | 3 | 0 | `BWWWWWWWB` | `WBBBBBBBW` |

For each file, use `page.AddImage(bytes, [10, 10, 9, 2])` on a fresh
Letter page. Save and reopen. At `scale: 1`, read columns 10–18 at
`height - 12` and `height - 11` in the [pixel buffer](../../../README.md#read-pixels-from-a-rendered-page).
Each red sample is 0 for black (B) or 255 for white (W). Keep the
placement at native size to avoid interpolating between pixels.
This checks the library's own round trip. The Java ImageIO check
above independently covers multiple pages and strips.

### Check row padding

Pass two copies of the nine-pixel frame to `encodeTiff`. Change only
the low seven bits of each final byte in the second copy. Read each
frame with [`decodeTiff(bytes, index)`](../../../src/tiff.ts). The
writer takes one for black and the decoder returns zero for black.
The following hex values cover **both** rows of each frame.

| Frame | Input bytes | Decoded LZW or PackBits | Decoded Group 3 |
|---|---|---|---|
| 0 | `80 80 7f 00` | `7f 7f 80 ff` | `7f 7f 80 ff` |
| 1 | `80 ff 7f 7f` | `7f 00 80 80` | `7f 7f 80 ff` |

For these widths, mask bytes 1 and 3 of each decoded frame with
`0x80`. All results then read `7f 00 80 80`. A difference only in the
discarded bits has no effect on the nine displayed pixels per row.
The [Group 3 bitstream test](../../../test/tiff-compression-output.test.ts)
also checks nonzero padding on a three-pixel row.

## Follow the diffusion across rows

For `kcap.3` use the [ramp fixture](../../../test/raster-mode.test.ts).
Its nine gray values are 0, 32, 64, 96, 112, 136, 160, 192 and 255,
repeated down four rows. With `Reorder([1, 1])`, run
[`bilevelProofs`](../../../README.md#dither-bilevel-images) on both copies.
Inspect the unpacked PNG scanlines with the test's `rawPng` helper.
Each table entry is a pair of hex bytes, most significant bit first,
with one for white.

| Mode | Row 1 | Row 2 | Row 3 | Row 4 |
|---|---|---|---|---|
| Global cutoff 128 | `07 80` | `07 80` | `07 80` | `07 80` |
| Floyd–Steinberg at 128 | `15 80` | `0b 80` | `2b 80` | `0a 80` |
| Floyd–Steinberg at 160 | `0b 80` | `15 80` | `0b 80` | `2a 80` |

The [renderer](../../../src/raster.ts) scans left to right. The next
pixel receives 7/16 of the error. The next row receives 3/16, 5/16
and 1/16 at the lower left, below and lower right. The next frame
starts with zero error.

Read both TIFF frames with `decodeTiff`. After [masking row padding](#check-row-padding),
the two frames match the row sequence at 128 for `none`, `deflate`,
`lzw`, `packbits`, `g3` and `g4` compression. The TIFF writer accepts
one for black. The decoder normalizes that polarity for comparison.
For a PNG thumbnail, set `maxSize: 9` to avoid scaling the ramp.
Run the [Bradley checks](#bradley-thresholding) separately with no
global threshold or error diffusion.

## Verify indexed TIFF frames

For `beup.1`, the [indexed tests](../../../test/tiff-indexed.test.ts)
inspect the raw bytes of an uncompressed file. Two three-pixel rows
with indices `1 2 1` and `2 0 1` must produce `12 10 20 10` in hex.
Check the three planes of tag 320, including zero-filled unused entries.
An index that points into padding must fail before encoding.

On 2026-12-21 Java ImageIO (JDK 26) verified every pixel, the strip
counts, the compression tags and the full 16-bit color tables in four
two-page files. Each file used one of Deflate, LZW, PackBits or no
compression. Page one used all 16 colors at 513 × 257 and page two used
all 256 colors at 257 × 257. Both widths produce 257 bytes per row.
The first strip holds 255 rows and the second holds two.

For `beup.2`, the [render tests](../../../test/tiff-palette-mapper.test.ts)
compare a 257-color input with the shared median-cut quantizer at both
depths. Check that the first frame keeps its colors and indices when the
mapper reuses buffers and a progress callback overwrites them. An invalid
second result must identify page two and stop before the third page.

On 2026-12-21 Java ImageIO also checked both pages of two rendered files.
The default 4-bit quantizer placed red first. The custom 8-bit mapper
placed white first. Both rendered the same red rectangle and seven-pixel
white margin across every row, at widths 129 and 257.

## Bradley thresholding

The [Bradley tests](../../../test/tiff-bradley.test.ts) compare rolling
sums with independent scans of each clipped window. They cover ties,
the threshold endpoints, uneven backgrounds, packed palette and fax
input, transparency, progress callbacks and pixel limits.

For a two-pixel row of 85 and 115 the mean is 100. At 15 percent
the first pixel equals the local cutoff and is black. At 16 percent
both are white. A constant gray frame goes black at threshold 0.
At 1 only luminance zero goes black. The [global cutoff](../../../test/raster-mode.test.ts)
still sends ties to white. Run the existing diffusion tests alongside
the local threshold checks.

For TIFF input, use two three-pixel frames and a five-pixel
`maxCanvasPixels` budget. Each frame fits alone and the batch must fail.
For PDF input check each page individually, including explicit sizes.
Both paths should report `ResourceLimitError` on overflow.

On 2026-12-21 Java ImageIO decoded both Group 4 frames from the red
rectangle fixture at widths 129 and 257. With radius one and the default
15 percent threshold, only the last red pixel in each row turns black.
Its window includes a white neighbor. The reader checked every pixel,
the page count, compression, bit depth and WhiteIsZero polarity.

## Run the checks

```sh
npm test -- test/raster-format.test.ts test/raster-jpeg.test.ts test/raster-tiff.test.ts test/raster-bmp.test.ts test/raster-gif.test.ts test/raster-mode.test.ts
npm test -- test/document-totiff.test.ts test/document-addimagepages.test.ts test/ccitt-encode.test.ts test/tiff-real.test.ts test/tiff-compression-output.test.ts
npm test -- test/tiff-indexed.test.ts test/tiff-palette-mapper.test.ts test/tiff-bradley.test.ts
```

With JDK 11 or later, run the independent decoder check in PowerShell.

```powershell
$previous = $env:TIFF_JAVA_ORACLE
try {
  $env:TIFF_JAVA_ORACLE = '1'
  npm test -- test/tiff-compression-output.test.ts
} finally {
  $env:TIFF_JAVA_ORACLE = $previous
}
```
