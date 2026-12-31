# Verify PDF/A colour repairs

For `ixxw` use [`checkArchiveColour`](../../../README.md#check-pdfa-colour-repairs)
on separate copies of the input. Check the original errors, conversion
actions and reopened file. These measurements use Node.js 24.16.0 and
the built-in renderer. They describe the library's checks.

On 31 December 2026, 182 tests in the seven files below passed.

```sh
npm test -- test/pdfavalidate.test.ts test/pdfa-convert-color.test.ts test/image-colorspace-scan.test.ts test/colorsep.test.ts test/pdfa-inert-group.test.ts test/pdfa-flatten-transparency.test.ts test/readme-api.test.ts
```

## Compare the intent and its profile

For `ixxw.1` and `ixxw.2` start with [`buildPdfaPdf`](../../../test/helpers/build-pdfa-pdf.ts)
using `{ deviceColorSpace: 'CMYK', fillRect: true }` and part 2.
The rectangle uses `0 1 1 0 k`. Check that the patch is red at
(60, height − 60) before comparing colours. Add the options below.
The table lists only colour-related rules and actions for `'2b'`.

| Additional fixture options | Original errors | Conversion action and saved outcome |
|---|---|---|
| `omitOutputIntent: true` | `OutputIntent` and `DeviceColorWithoutIntent` on page 1 | Adds sRGB, reports `DeviceColor` for one operator and saves RGB. Both errors clear. |
| Same, with conversion option `preserve: ['deviceColor']` | Same errors | Adds sRGB. CMYK remains and page 1 still reports `DeviceColorWithoutIntent`. |
| `iccSpace: 'RGB', iccN: 4` | `DeviceColorWithoutIntent` | Converts to RGB. The inconsistent count remains undiagnosed. |
| `iccSpace: 'CMYK', iccN: 3` | None | Keeps CMYK despite the conflicting count. |
| `iccSpace: 'GRAY'` | `DeviceColorWithoutIntent` | Leaves CMYK and the error in place. |
| No additional options | None | The default four-byte profile is unreadable. No comparison or colour repair runs. |

[Validation](../../../src/pdfavalidate.ts) takes the space from the ICC
header. `ICCBasedN` catches 2 but misses a disagreement between a permitted
count and the profile (`5fn8`). A CMYK page under a gray profile tests
the RGB target guard. An RGB page under a CMYK profile would also miss
the CMYK trigger. Check a blank signature field with the [conversion
tests](../../../test/pdfa-convert-color.test.ts) to isolate the signature
guard.

To check filter resolution, deflate the RGB profile in object 8 and
update `/Length`. Save and reopen. A direct `/Filter /FlateDecode`
preserves the error and repair. An indirect reference to the same name
can suppress both (`ej4d`). Compare the [profile tests](../../../test/pdfavalidate.test.ts)
with the earlier [PDF/X checks](2026-12-18-standards-and-document-properties.md#compare-pdfx-repairs).

## Compare CMYK images

For `ixxw.3` use [`buildImageCsPdf`](../../../test/helpers/build-image-cs-pdf.ts)
with `intent: 'RGB'`. Render the original and reopened output at scale 1.
For each of 61 × 37 pixels compare R, G and B separately, ignoring
alpha. Both [APP14 inputs](../../../test/fixtures/jpeg/PROVENANCE.md#adobe-app14-sample-checks)
produce the `jpeg` route, 8-bit DeviceRGB and `/DCTDecode`. Check for
stale `/Decode` and `/DecodeParms`. The [regression tests](../../../test/image-colorspace-scan.test.ts)
compare channel means. Individual samples show more variation.

| `jpeg` | Changed channels out of 6,771 | Sum of absolute differences | Largest difference |
|---|---:|---:|---:|
| `'cmyk-t0'` | 5,323 | 20,436 | 33 |
| `'cmyk-ycck'` | 5,356 | 20,808 | 32 |

Repeat with `colorSpace: '[/ICCBased 7 0 R]', iccComponents: 4`.
This image alone does not trigger a rewrite. A separate CMYK operator
can trigger the [whole-document pass](2026-12-18-document-colour-conversion.md).

### Compare resource names with direct spaces

- In the JPEG fixture, set `colorSpace: '/CS0', namedSpace: '/DeviceCMYK'`.
  The scan detects the mismatch. The action reports zero images and the
  saved page still fails the rule (`msxo`). Check `unresolved` even when
  `applied` includes `DeviceColor`.
- In the part 2 RGB-intent fixture, replace the content with
  `q 100 0 0 100 0 0 cm /Im0 Do Q`. Give the 1 × 1 image eight bits,
  sample 0 and `[/Indexed /DeviceCMYK 1 <00FFFF00FF000000>]`.
  A direct array triggers the `palette` route. Put the array in the page
  colour spaces under `/Palette` and use that name on the image. The
  scan misses the base (`lf1c`). The original also paints black at
  (25, height − 50) where the direct version paints red (`gskw`).
- For an inline control replace the draw with `BI /W 1 /H 1 /BPC 8 /CS /CMYK ID`,
  a space, bytes `00 FF FF 00`, then ` EI`. The direct colour converts.
  With `/CS /Ink` and `/Ink /DeviceCMYK` in resources the check misses
  it (`lf1c`). Check [inline rendering](2026-12-17-colour-and-raster.md)
  separately from the page scan.

## Check the spot plates

For `ixxw.4` compare [`buildSpotPdf`](../../../test/colorsep.test.ts)
with a copy omitting the process CMYK rectangle. Only the mixed page
triggers automatic RGB conversion. The right half keeps `/Sep cs 1 scn`
and the name `/Spot`. Check the DeviceRGB alternate and the sampled
type 0 function. In the spot-only copy the alternate remains DeviceCMYK.
This observation describes the trigger and establishes no independent
conformance result for that alternate.

In [`colorsep.ts`](../../../src/colorsep.ts) a single colourant uses
256 samples. For DeviceN check two distinct inputs at asymmetric tints.
The first axis varies fastest. Reversing the axes can produce a plausible
colour at equal tints. Check the names and optional attributes as well.

## Compare page groups

For `ixxw.5` use `buildPdfaPdf({ transparencyGroup: true }, 1)` and
convert to `'1b'`. The `Transparency` action removes `/Group`. Reopen
and check the page dictionary. Repeat with `lowAlpha: true`. The group
survives and transparency remains unresolved. [Group tests](../../../test/pdfa-inert-group.test.ts)
also move the resources to the parent and keep an unused `/ca 0.5`.

[Resource inspection](../../../src/pdfatransparency.ts) includes graphics
states, image masks, nested groups, form and pattern resources and Type 3
font resources. It reads no drawing operators. Compare
`preserve: ['transparency']` and a part 2 conversion with default options. Both keep
the group. [Opt-in rasterization](../../../README.md#flatten-transparency-for-pdfa-1)
runs before the ordinary repairs and has separate eligibility checks.
For a PDF previously saved with Brotli, [check the surviving streams
and catalog](2026-12-17-codecs-standards-and-loaders.md#check-the-catalog-after-replacing-brotli-streams).
Rasterizing a transparent page can remove its last Brotli stream while
leaving the extension declaration in the converted file (`twje`).
