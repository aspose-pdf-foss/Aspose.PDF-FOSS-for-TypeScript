# Partial inline image redaction (BI…EI) — design

**Issue:** aspose-pdf-foss-for-ts-357 (discovered from gq8, "Partial image redaction").

**Status:** Implemented. `2zs` extended the original `357` work to
[one-bit inline stencils](../../../README.md#redact-part-of-an-inline-stencil).

## Placement and coverage

Full coverage removes the inline image. For partial coverage,
`removeRegionContent` and `removeImagesUnder` in
[redact.ts](../../../src/redact.ts) keep the placement operators and
replace the affected `BI … ID … EI` in the same content stream.
`reencodeRedactedInline` needs no new image XObject. When a Form is
drawn more than once, [isolate the affected draw](../../../src/redactformplacements.ts)
before changing its content. Compare [both placements](../notes/2026-12-16-redaction-coverage.md#two-placements-of-one-inline-image)
after saving. The other draw can still contain the original samples.

`inlineImageToStream` in [inlinedict.ts](../../../src/inlinedict.ts)
expands keys, device and indexed colour space names, and filter names
for decoding. For example, `/IM` becomes `/ImageMask`, `/D` becomes
`/Decode` and `/Fl` becomes `/FlateDecode`. The temporary stream uses
the document's decode budget.

For each rectangle, `coveredPixelRegion` in
[imageredact.ts](../../../src/imageredact.ts) maps the area back into
the image. Axis-aligned placements round outwards to pixel bounds.
For [rotation or skew](2026-07-07-partial-image-redaction-design.md#rotation-and-skew)
(`66r`) it selects pixel centres inside or on the mapped
quadrilateral and returns spans by row.
As with image XObjects, rounding can exclude centres on the boundary.
[Inspect the saved inline samples](../notes/2026-12-16-redaction-coverage.md#check-a-cut-through-pixel-centres)
after a quarter turn (`xf1h`).

## Choosing the replacement

1. **Ordinary samples.** When `sampleRedactPlan` accepts the stream,
   decode the [original components](2026-07-08-redact-preserve-colorspace-design.md)
   and zero only the covered fields with `blankSamples`. Keep the
   original colour space, bit depth and sample mapping.
2. **Inline stencil (`2zs`).** For `/ImageMask true`, decode the
   packed bits directly. `maskClearBit` selects the non-painting value
   before any conversion to RGBA. `blankImageMaskSamples` changes only
   covered bits, most significant bit first, with a row stride of
   `Math.ceil(width / 8)`. Preserve uncovered pixels and row padding.
   The remaining marks still take their colour from the graphics state.
3. **RGBA fallback.** Blank the covered pixels and check every resulting
   alpha value. If all are 255, emit eight-bit DeviceRGB. Inline images
   cannot carry an `/SMask`, so remaining transparency raises
   `UnsupportedFeatureError`. Undecodable images also fail partial
   redaction. Resource limit errors propagate.

All paths deflate the new samples. For the first two, `reflatedInlineDict`
copies the author's dictionary, omits both spellings of the filter,
decode parameters and length, and sets `/F /Fl`. The stencil flag,
dimensions and `/Decode` mapping survive. The RGB fallback writes a
fresh dictionary.

The [resource alias check](../notes/2026-12-16-redaction-coverage.md#named-inline-colour-spaces)
distinguishes `/CS /RGB` from `/CS /MyRGB` bound to DeviceRGB.
The second form can reach the fallback with the wrong component count.
Check the original raster (`16fq`) and all surviving samples after
redaction (`nmb1`) separately.

## Checking the stored bits

For an ordinary one-bit DeviceGray row, covering the left four white
pixels turns `FF` into `0F` under the default mapping. The
[reopen checks for ordinary images](../notes/2026-12-16-redaction-coverage.md#partial-inline-images)
also cover RGB, rotation, JPEG fallback and a decode failure.

### Stencils

Cover the left half of an eight-pixel row that initially paints
everywhere. With the default `[0 1]` mapping, zero paints and the
byte changes from `00` to `F0`. With `[1 0]`, one paints and the byte
changes from `FF` to `0F`. Inspect the decoded image after a full save
because the page marker obscures the replacement. See the
[reopen checks](../notes/2026-12-16-redaction-coverage.md#inline-image-masks).

[Integration tests](../../../test/redact-image.test.ts) exercise both
mappings, ordinary images, rotated placement, DCT conversion, broken
input and full removal. [Bit-level tests](../../../test/imageredact.test.ts)
check row padding independently. [Cut through a byte boundary](../notes/2026-12-16-redaction-coverage.md#check-a-cut-across-two-bytes)
to check placement and padding together. [Repeat with a nonzero crop origin](../notes/2026-12-16-redaction-coverage.md#redact-a-stencil-after-cropping)
to check the unrotated coordinates against the same saved bytes.
In a [CCITT stencil](../notes/2026-12-16-redaction-coverage.md#fax-images-after-partial-redaction),
the uncovered ink bits keep their values but change meaning when
copied directly to Flate (`at8z`).
