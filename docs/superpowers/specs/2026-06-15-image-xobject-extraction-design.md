# Image (XObject) extraction — design

Issue `5ua` introduced [`Page.Images`](../../../README.md#extract-and-replace-embedded-images)
and the exported [`ImageInfo`](../../../src/image.ts) handle. The
[original plan](../plans/2026-06-15-image-xobject-extraction.md) covered
Flate and JPEG. The rules below include later codec and export support.

## Goal

Inspect embedded image resources without parsing content operators or
decoding pixels. Callers can read metadata, retrieve the stored stream,
decode it or save a picture at its native dimensions.

## API

`Page.Images` returns an `ImageInfo[]`. Each handle resolves references
through its owning document and exposes the live stream dictionary as
`Dict`. Read it while the document is open. Enumerate again after edits.

| Property | Meaning |
|---|---|
| `Name` | Resource key in the page or Form, such as `Im0`. |
| `Width`, `Height` | Declared dimensions in pixels, defaulting to zero when unavailable. |
| `Bits` | Bits per component. The default is one for a stencil and eight otherwise. |
| `ColorSpace` | Name, first name of a colour-space array, or an empty string. |
| `Filter` | Last filter in the chain, or `undefined`. |
| `Stream` | Live stream. Compare object identity within a document to recognize aliases. |
| `RawData` | Live stored bytes, including filters preceding the image codec. |

For a JPEG with no outer filter or mask, decoding and file export may
reuse the underlying array. Make a copy with `new Uint8Array(bytes)`
before changing it. The [fixture checks](../notes/2026-12-17-image-placement-and-raster-tools.md#enumerate-image-resources)
compare this case with Flate-wrapped DCT data.

## Walk

[`collectImages`](../../../src/image.ts) starts with the page's resources.
Visit each resolved `/XObject` dictionary once and enforce `maxNestingDepth`.
For each image stream emit a handle under its local key. At a Form,
descend into its own resources. A repeated name in a different dictionary
can identify a different stream. Two keys for one stream yield two entries.

A named `/ImageMask` stencil is an image. Following an image's `/SMask`
or `/Mask` is outside this traversal. A mask needs its own resource
entry to appear separately. Inline images live in content streams.
Use `Page.InlineImages` for those operators or `Page.GetImagePlacements()`
for actual draws, including repeated uses.

## ColorSpace label

A named colour-space resource keeps its local name. An array reports
its first name, for example `ICCBased` or `Indexed`. The label alone
does not describe the rendered colour or account for masks.

## Decode()

[`decodeImageStream`](../../../src/imagedecode.ts) handles the filter chain.
Flate and LZW yield decompressed samples. JPEG retains its encoded bytes
after any outer filters are removed. CCITT and JBIG2 yield packed rows
with byte padding. JPEG 2000 yields interleaved 8-bit colour samples.
Use `DecodeJpx()` for decoded dimensions, precision and separate opacity.

See [the filter table](../../../README.md#inspect-a-scanned-page) for row
stride and bit polarity. Use [`Save()`](../../../README.md#export-embedded-images-to-files)
for a PNG or JPEG with its media type. Use `Page.ToPixels()` to include
page transforms, masks and surrounding artwork.

## Testing

[The fixture checks](../notes/2026-12-17-image-placement-and-raster-tools.md#enumerate-image-resources)
cover the page and Form entries, the separately named stencil and the
soft mask reachable only from the JPEG. Compare decoded samples and JPEG
bytes with the fixture in [the image tests](../../../test/image.test.ts).
Check file export separately from resource enumeration.
