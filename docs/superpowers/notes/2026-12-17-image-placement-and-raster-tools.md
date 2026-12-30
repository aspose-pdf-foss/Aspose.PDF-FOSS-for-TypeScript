# Image placement and raster tools

For saving XObjects and deduplicating encoded pictures on disk, see
[embedded image checks](2026-12-18-standards-and-document-properties.md#embedded-images).

For page encoders, bilevel samples and multi-frame TIFF files, see
[raster output verification](2026-12-18-raster-output.md).

Epic `8v1q` covers editing a draw, rendering a page and combining encoded
images. Each operation has a different input and scope.
For edits to every use of a resource, inline removal, BMP and TIFF decoding
and grayscale conversion see the [10u9 checks](2026-12-17-colour-and-raster.md).

| Goal | API | Check |
| --- | --- | --- |
| Change one image on a page | [GetImagePlacements](../../../README.md#edit-one-image-placement) | Other uses of the same pixels still render as before. |
| Supply a page renderer | [RasterBackend](../../../README.md#use-a-custom-raster-backend) | The request describes the current document. The result is packed straight RGBA. |
| Combine files in memory | [composeImages](../../../README.md#combine-image-files) | Output dimensions, transparency, frame order and pixel limits agree with the layout. |

## Recheck image handles after editing

For `10u9.4`, embed only `gdi-24bpp.bmp` on a page. Save and reopen.
Remove it with `sanitize: true`, then run `ConvertToGrayscale()`.
The page has no image, yet the report lists one conversion (`y2ye`).
Starting again and replacing the BMP with frame 2 of
`utif-multipage-mm.tif` gives two conversions for one remaining picture.
Saving and reopening before conversion gives zero and one respectively.
The [conversion pass](../../../src/colorconvert.ts) scans the object map,
which can still contain detached streams.

For `10u9.10`, run [`removeFirstInline`](../../../README.md#remove-an-inline-image)
on [`buildInlineImagePdf()`](../../../test/helpers/build-inline-image-pdf.ts).
The first address has an empty path, stream 0 and operator 2. After
removal the gray inline image and the separate RGB XObject survive.

To isolate a false address mismatch (`1rzm`), pass the stream below to
[`buildTablePdf`](../../../test/helpers/build-table-pdf.ts). The fresh
handle decodes red but `Remove()` throws `RangeError`. Replacing
`/F [/AHx]` with `/F /AHx` lets removal succeed. Adding a decode array
or `/DP << >>` reproduces the mismatch.

```pdf
q 10 0 0 10 10 10 cm BI /W 1 /H 1 /CS /RGB /BPC 8 /F [/AHx] ID FF0000> EI Q
```

## Enumerate image resources

Run [`inspectImages`](../../../README.md#extract-and-replace-embedded-images)
on [`buildImagePdf().bytes`](../../../test/helpers/build-image-pdf.ts).
The [image tests](../../../test/image.test.ts) check these five resources
in traversal order (`5ua`).

| Name | Stored bytes | `Decode()` bytes | What to verify |
|---|---:|---:|---|
| `Im0` | 18 | 12 | Flate expands to the fixture's 2 × 2 RGB samples. |
| `Dct0` | 9 | 9 | Both arrays match the placeholder `jpegBytes`. The soft mask has no separate resource name. |
| `ImF` | 12 | 4 | The unused Form supplies a 2 × 2 grayscale image. |
| `Msk0` | 10 | 2 | The named stencil has one bit per pixel and an empty colour-space label. |
| `Jb0` | 45 | 8 | JBIG2 yields the fixture's packed one-bit rows. |

Run `imageCounts` on the same bytes. Only `Im0` is drawn. Add a second
key for each of `Im0` and `Fm0` in the page XObject dictionary, save and
reopen. Expect six entries, five distinct streams, one draw and no
inline images. The second image key adds an entry. Both Form keys
lead to the same dictionary, so `ImF` appears once.

Wrap `Dct0` in Flate and set `/Filter [/FlateDecode /DCTDecode]`.
After saving, `Filter` still reports `DCTDecode` and `Decode()` recovers
the nine original bytes. For file export use a real image instead.
With [the progressive JPEG](../../../test/fixtures/jpeg/testorig-prog.jpg)
inserted by `AddImage`, `RawData`, `Decode()` and `Save().bytes` returned
the same 6,890-byte array. Copy the bytes before modifying them.

```sh
npm test -- test/image.test.ts test/node-images.test.ts
```

Separate single-image tests cover LZW, Group 4 fax and JPEG 2000.
Use [the placement audit](#img1--verify-an-occurrence-after-saving)
to count draws of a shared resource.

## Run the regression tests

```sh
npm test -- test/image-placement-dpi.test.ts test/image-placement-edit.test.ts test/image-edit.test.ts test/raster-backend.test.ts test/raster-pixels.test.ts test/thumbnails.test.ts test/page-archive.test.ts test/compose-images.test.ts test/readme-api.test.ts test/package-metadata.test.ts
```

On 17 December 2026, 157 tests in ten files passed on Node.js 24.16.0.
The README examples also ran against local fixtures.

## IMG1 · Verify an occurrence after saving

Compare the [JPEG optimization scan](2026-12-19-image-optimization.md#measure-both-placements)
with the placement audit. The former scales a shared stream once. The
latter reports each draw and includes the page's `/UserUnit`.

The [DPI tests](../../../test/image-placement-dpi.test.ts) place one image
twice. The first draw measures 72 × 360 DPI and the enlarged draw
36 × 180 DPI. At a minimum of 72, only the enlarged draw fails. Compute
each axis from the transformed edge length and `/UserUnit`. The bounding
rectangle of a skewed image gives different lengths.

Use `buildPlacementEditPdf('own')` from the
[placement fixtures](../../../test/helpers/build-image-placement-pdf.ts)
with a red replacement PNG. Both pages share content. The first page
paints blue, green, blue, green across 80 × 20 points. The README example
produced a 160 × 20 preview. Only the first blue draw changed to red.
After reopening, the sibling page still produced the original PNG.

The [edit tests](../../../test/image-placement-edit.test.ts) separately
target the second XObject and second inline draw. They also change the
Form transform, filter and image binding to check stale handles. The
[editor](../../../src/imageplacement.ts) checks the call path and decoded
content before committing. An identified image remains removable under
its [original stamp ID](2026-12-19-interactive-actions-and-stamps.md#content-stamps).
The [partial redaction path](2026-12-19-interactive-actions-and-stamps.md#compare-a-redacted-image-stamp-with-a-rubber-stamp)
can lose the ID (`2hp6`). When two draws share an unfiltered stream,
[compare the input bytes and both draws](2026-12-16-redaction-coverage.md#compare-two-draws-of-an-unfiltered-image)
after redaction (`sqd2`).
An audit can report a draw that the editor cannot isolate, including
draws more than eight Forms deep.

### Reorder before selecting a draw

With `buildPlacementEditPdf('own')`, keep `const first = doc.Pages[0]`
and call `doc.Reorder([2, 1])`. Compare the first query on each wrapper.

| Query after reorder | Reported `page` | Page edited by the last handle |
|---|---:|---:|
| `first.GetImagePlacements()` | 1 | 2 |
| `doc.Pages[1].GetImagePlacements()` | 2 | 2 |

The old wrapper still has `Number === 1`. The [collector](../../../src/image.ts)
reads that number while the [editor](../../../src/imageplacement.ts)
locates the live dictionary. This affects **new** measurements on retained
pages (`oq43`). Read the page again from `doc.Pages` for current numbers.
An existing handle's measurements should stay fixed.

On 30 December 2026, replacing the last inline occurrence through
`first` with a 2 × 1 red PNG changed only page two. Save and reopen.
The draw at x = 60 became an XObject measuring 7.2 × 3.6 DPI in the
original 20 × 20 footprint. The other page retained the inline draw.
On the edited page, attempting to hide the first draw with a handle
from before replacement raised `RangeError`.

## IMG2 · Check the backend boundary

The README adapter reopens the unencrypted document snapshot and passes
the requested box, dimensions, background and annotation flag to the
built-in renderer. On the shared Form fixture its PNG matched the default
render at scale 2 byte for byte.

[Backend tests](../../../test/raster-backend.test.ts) also exercise an
encrypted source with an unsaved edit and reordered pages. The callback
sees page 2 in a three-page snapshot. A 120 × 30 request with rotation
and `/UserUnit 2` reports 18 × 9 DPI. Altering the supplied bytes leaves
the original document and later calls intact.

For batch exports, check selected page order as well as geometry.
[Thumbnails](../../../test/thumbnails.test.ts), TIFF and
[render archives](../../../test/page-archive.test.ts) share the snapshot
contract. A callback returning a promise, a padded row or a mismatched
size must fail. An opaque background requires every alpha byte to be 255.
For TIFF, [count callbacks with incompatible fax settings](2026-12-18-raster-output.md#check-when-fax-options-are-rejected).
RGB and gray document exports can render every selected page before
reporting the mode error (`dbio`).

### Compare the preview with the saved pages

Run [`previewWithoutInline`](../../../README.md#preview-an-edit-across-pages)
with the [README backend](../../../README.md#use-a-custom-raster-backend).
Use `buildPlacementEditPdf` with `'page'`, `'inherited'` and `'own'`.
Each case hides the first inline draw on page one. The following
observations held for all three on Node.js 24.16.0 on 30 December 2026.

- Both callbacks saw three draws on the first page and four on the second
  before the edited file was saved. The requests arrived in order, 1 then 2,
  each 160 × 40 pixels at 144 DPI on both axes with a 640-byte output stride.
  Filling `request.pdf` with zeros after rendering left the next call intact.
- [Decode the PNG](../../../test/helpers/decode-png.ts) using top-left
  coordinates. In the 160 × 80 strip, (60, 20) was white. The other
  invocation at (140, 20) and the sibling page at (60, 60) remained green.
- Reopen `output` and call `ToThumbnails({ maxSize: 160 })` with the built-in
  renderer. Composing those PNGs vertically reproduced `preview` byte for byte.
  With `maxCanvasPixels: 12_799` the strip failed with `ResourceLimitError`
  although each thumbnail needed only 6,400 pixels.
- Compose the same two PNGs in TIFF mode, then pass that TIFF alone to
  `composeImages` in vertical mode. The PNG was 160 × 40 with a white pixel
  at (60, 20). Only the first frame contributed.

## IMG3 · Count pixels before decoding

For JPEGs with multiple resolution levels, [compare the first and final
frame sizes](2026-12-17-scanned-images-and-embedded-fonts.md#compare-reference-and-final-jpeg-dimensions)
before counting pixels. The same header reader supplies placement dimensions
and composition preflight. An expanded hierarchy can give a low DPI report
and a composition error (`0gjz`).

The [composition tests](../../../test/compose-images.test.ts) combine a
2 × 1 RGBA PNG and a 1 × 2 BMP. Either strip needs six pixels including
transparent padding. TIFF needs four across two frames. A truncated PNG
header and a limit one pixel too low distinguish an early layout refusal
from a later decode error.

The TIFF test follows the directory links and inflates the strips directly.
It checks unassociated alpha, native sizes, order and repeated inputs
independently of the library's TIFF decoder. For the larger README example,
a 600 × 400 JPEG and a 200 × 800 PNG produced an 800 × 800 horizontal strip,
a 600 × 1,200 vertical strip and two original-sized TIFF frames. The
[composition code](../../../src/composeimages.ts) uses the first frame of
each input and never creates PDF pages.
