# Save({ streamFilter }): document-wide re-encode pass

**Issue:** aspose-pdf-foss-for-ts-3jf
**Date:** 2026-07-06
**Depends on:** aspose-pdf-foss-for-ts-ox6 (filter encoders + `encodeStream` helper, shipped)

**Status:** Implemented. [Choose a stream filter](../../../README.md#choose-a-stream-filter)
compares all current targets. [Brotli](2026-11-12-brotli-stream-filter-design.md)
extended the original four choices.
The [single-stream helpers](../../../README.md#encode-one-stream)
also accept Flate and short names. Use full target names here.

## API and ordering

`SaveOptions.streamFilter?: StreamFilterName` selects one target for
a full save. `Save` and `SaveAsync` share the implementation. With
this option [`WriteTo`](../../../src/document.ts) calls `Save` and
buffers the complete output before publishing the file.
[serializer.ts](../../../src/serializer.ts) plans and remaps objects
before delegating to `applyStreamFilterSteps` in
[streamfilter.ts](../../../src/streamfilter.ts). The pass replaces
entries in the output plan. It never writes into a shared input buffer
or changes the filter choice for a later save. The `filter` progress
counter also advances over skipped objects.

## Eligibility

An unfiltered stream qualifies, as does a chain consisting entirely
of the following byte filters and their supported short names.

| Input | Short form | Available as a target |
|---|---|---|
| `FlateDecode` | `Fl` | No |
| `LZWDecode` | `LZW` | Yes |
| `RunLengthDecode` | `RL` | Yes |
| `ASCII85Decode` | `A85` | Yes |
| `ASCIIHexDecode` | `AHx` | Yes |
| `BrotliDecode` | — | Yes |

Use full names for targets. Unknown filters and image codecs such
as DCT, CCITT, JBIG2 or JPX exclude the entire chain. For example, an
ASCII wrapper around a JPEG does not make the JPEG eligible. Skip
`/Type /Metadata`, `/ObjStm` and `/XRef` even with no filters.

Apply the same rules to direct and indirect entries. Resolve object
`N` through `plan.objs[N - 1]` after renumbering. Use that lookup for
`/Type`, the filter list and its parameters, and for replacement decoding.
The shared filter reader also resolves array members and predictor values.
See [the JPEG and predictor cases](../notes/2026-12-17-codecs-standards-and-loaders.md#compare-direct-and-indirect-stream-entries)
for `nvw9`.

## Transformations

**ASCII85 and ASCIIHex** encode the current raw payload. Prepend the
target to the decoding order. Keep inner parameters aligned by adding
a leading null when parameters are present. For example, a Flate
stream with a PNG predictor becomes `[/ASCII85Decode /FlateDecode]`
with `/DecodeParms [null << /Predictor 12 … >>]`. If the requested
name is already first, leave the stream alone.

**LZW, RunLength and Brotli** decode through all byte filters and
predictors, then encode the resulting bytes once. Remove `/DP` and
`/DecodeParms`. Skip an existing chain of exactly the target name.
Decoding is subject to the document's [load limits](../../../test/limits-save.test.ts)
and can fail on malformed input. A larger payload is allowed.

Both paths clone the stream dictionary, update `/Filter` and `/Length`,
and preserve unrelated entries such as `/Length1`. For valid inputs,
compare the decoded bytes after saving. Object numbers, encoded
lengths and the file size can all change.

For [the combined reader and writer check](../notes/2026-12-17-codecs-standards-and-loaders.md#compare-the-reader-and-writer-on-one-input),
test both a direct page draw and the same operators in a Form. On the
second input the page bytes can stay identical while the inner stream
changes. Check the searchable text, the replacement after reopening
and the exempt JPEG's terminal filter as well.

## Output modes

| Mode | Behaviour |
|---|---|
| Classic or `compressed: true` | Both support the pass. Object packing and structural streams are separate. |
| Encryption | The writer filters plaintext before encrypting. |
| `BrotliDecode` | Declare PDF 2.0 or later and merge `/Extensions /PDFa` level 1 on the remapped catalog. |
| Incremental or linearized | Reject the combination with `UnsupportedFeatureError`. |
| Signing | The signing serializer rejects `streamFilter`. When `Document.Save` already has sealed bytes, it returns them without re-filtering. |

ASCII encoding covers eligible payloads before encryption. A classic
file can still contain the binary header comment, image data and XMP.
Compressed output can also contain binary structural streams. Neither
layout guarantees a seven-bit file.

## Verification

[Check all five targets](../notes/2026-12-17-codecs-standards-and-loaders.md#full-save-stream-filters)
on the same input. Inspect filter order, predictor alignment, a
previously unfiltered Form, excluded streams and decrypted content.
Use [Brotli output tests](../../../test/brotli-save.test.ts) for the
extension declaration and output modes.
