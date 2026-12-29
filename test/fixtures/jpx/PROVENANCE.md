# JPEG 2000 decoder regressions

The 28 `ext_*` streams and their reference data come from
[Aspose.PDF-FOSS-for-Cpp at db3c09f3](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/tree/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/jpx).
The repository keeps one copy of each distinct `.pixels` reference.
These are 61×47 RGBA images with opaque fourth bytes. For
`ext_rgba_cdef.jp2`, compare opacity separately with `ext_rgba_cdef.alpha`.
See the [acceptance report](../../../docs/superpowers/notes/2026-12-16-jpx-acceptance.md)
for the thresholds and the command to run the local checks.

The original fixtures in [jpx-fixtures.ts](../../helpers/jpx-fixtures.ts)
have their own [generator](../../../scripts/gen-jpx-fixtures.mjs).
Running it does not refresh this directory. The [original stream comparison](../../../docs/superpowers/notes/2026-12-16-jpx-acceptance.md#compare-encoded-bytes-and-decoded-samples)
uses the helper's grayscale and RGB references before page composition.

## Three quality layers

Issue `pol` added two 16 × 16 lossless J2K codestreams to
[jpx-fixtures.ts](../../helpers/jpx-fixtures.ts). Both use the reversible
5/3 transform and LRCP packet order (layer, resolution, component, position).
These fixtures are separate from the `ext_*` files in this directory.

| Stream | Encoded bytes | Expected samples after all three layers | SHA-256 of the J2K bytes |
|---|---:|---|---|
| `multilayer_gray_j2k` | 181 | 256 bytes from `lossless_gray_rgb.data` | `d0ce3dcef21ede5c733d66a0a71906be935626113cfcdaf1028d00595c558fe3` |
| `multilayer_rgb_j2k` | 438 | 768 bytes from `multilayer_rgb_rgb.data` | `65b9af4d32ce72916fe8243ab8da5f26f32196687d7fa957e2348a0ae1b3c256` |

The [offline generator](../../../scripts/gen-jpx-fixtures.mjs) starts
with single-layer OpenJPEG output. It reuses the grayscale ramp and makes
a fresh LRCP RGB encode. The [re-layering script](../../../scripts/jpx-relayer.mjs)
redistributes each code-block's passes and bytes across packets without
changing their totals. Before writing the fixture module the generator
decodes both streams with the OpenJPEG WASM decoder and checks the samples.
The committed tests run without that package.

[Decoder tests](../../jpx.test.ts) check `cod.layers === 3` before comparing
every output byte. The count catches accidental replacement with a
single-layer encode of the same pixels. [Re-layering tests](../../jpx-relayer.test.ts)
also exercise 2, 3 and 5 layers and an RPCL source. Packet boundaries
are artificial. Judge only the full decode here. Use the
[recovery fixtures](#recovery-quality-u2lw2) for truncated input.

See the [public API checks](../../../docs/superpowers/notes/2026-12-16-jpx-acceptance.md#verify-three-quality-layers)
for the PDF wrapper and expected results.
The [layer count comparison](../../../docs/superpowers/notes/2026-12-16-jpx-acceptance.md#compare-layer-counts-through-pdf-and-png)
also checks PNG export and page rendering. It derives the two- and
five-layer controls from the one-layer ramp in memory.

## Truncated input (u2lw.1)

[`ext_truncated.j2k`](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/jpx/ext_truncated.j2k)
is an unchanged fixture from Aspose.PDF-FOSS-for-Cpp, copyright 2026 Aspose
Pty Ltd, distributed under the [MIT license](../../../LICENSE).
The [generator](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/jpx/generate_fixtures_ext.py#L435-L444)
encodes a 61×47 RGB pattern with OpenJPEG and retains the first 60% of a
three-layer irreversible codestream. The child process checks the SHA-256
of these 1,041 bytes before testing every prefix.

## Diagnosis

On TypeScript commit `3bf880d6`, a five-second child process expired after
the SOC and six more markers through SOD. SOT starts at byte 123
and declares 1,610 bytes. Tile data starts at 137, leaving 904 bytes.
Packet 24 began at tile offset 825. A short body slice silently returned
fewer bytes than requested, but the cursor advanced to 961. In packet 25,
the Tier-2 reader supplied ones forever while reading the unary length
increment. A probe counted 1,000,000 bit reads in that packet with the
cursor still at 961 and zero Tier-1 MQ calls.

The regression requires a parse error in packet 24 before Tier-1. It also
checks every prefix of a complete grayscale control, including exact pixels
when only the end marker is missing. The deadline covers the entire sweep,
including Node startup.

## Recovery quality (u2lw.2)

[`ext_truncated.pixels`](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/jpx/ext_truncated.pixels)
comes from the same commit and license. Its 11,468 RGBA bytes are OpenJPEG's
decode of the full codestream before the cut. The SHA-256 is
`d79621bcf60f59d24d0ba1b390ba69e5c59d8828d7d83a9d5b426e08d556cbba`.

The [C++ quality test](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/jpx_ext_smoke_test.cpp#L126-L134)
requires 22 dB over RGB. Keeping 23 complete packets gives a squared error
sum of 1,663,014 across all 8,601 colour samples, or 25.27 dB. The isolated
test moves the cut from the beginning of packet 24 to the last available
byte. Each cut must preserve the same pixels, 769 Tier-1 input bytes and
25,860 coefficient visits.

## Coding flags and overrides (u2lw.3)

The eight `ext_cblk_*` streams, `ext_comp_overrides`, `ext_tile_overrides`,
`ext_roi_53`, `ext_roi_97` and the two RGBA references are unchanged from the
[same C++ fixture directory](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/tree/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/jpx)
under the same MIT license. The [generator](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/jpx/generate_fixtures_ext.py#L367-L405)
uses OpenJPEG and rewrites headers for the two override cases.

On TypeScript commit `07251d67`, seven code-block cases returned wrong
samples. For `ext_cblk_all_97`, 8,592 of 8,601 RGB samples differed from
OpenJPEG, yielding 5.904 dB against the [60 dB requirement](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/jpx_ext_smoke_test.cpp#L89-L104).
PTERM alone matched the reference exactly. The component override returned
7.72 dB. The tile override already stopped at the multi-tile check, so the
test also inserts individual markers into a single-tile grayscale stream
to exercise tile-part scope and QCC independently of COC.

## Codeword segments (u2lw.4)

The seven lossless streams use one grayscale input. Their upstream
`.pixels` files all have SHA-256
`690a6cc2dd8749c7bb4b8e22304323d006f10fd36d446db11f3396423e177246`.
The tests use the PTERM copy for all seven and require exact samples.
The three-layer `ext_cblk_all_97` has 240 segments, 33 of them raw.
Four RGB samples differ by one from OpenJPEG, giving 81.46 dB.
Disabling bit unstuffing in the raw reader breaks BYPASS and both
combined cases.

## Tile and precinct geometry (u2lw.5)

The `ext_offsets_*`, `ext_prog_*`, `ext_sub422_cprl`, `ext_poc`, `ext_ppm`,
`ext_ppt`, `ext_sop_eph` and `ext_tileparts` streams and both offset references
come from the same commit and MIT license above. The
[OpenJPEG generator](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/jpx/generate_fixtures_ext.py#L325-L365)
places a 61×47 image at (5, 3) on a 24×20 tile grid starting at (2, 1).
Both offset cases have 108 packets across nine tiles. The 9/7 image differs
from OpenJPEG by one in 15 of 8,601 RGB samples, giving 75.72 dB.

The three position progressions have 63 packets apiece. Their lossless
RGBA references and `ext_offsets_53.pixels` all have SHA-256
`97b27cad936a91a6065a4456fe85fdf5119a87e27b8da1e231d9b7b54d11c725`.
All four stream decodes must match those RGB samples exactly. The 4:2:2
case originally checked packet geometry only. See the sample checks below.

## Tile-parts and packet headers (u2lw.6)

The upstream RGBA references for `ext_poc`, `ext_ppm`, `ext_ppt`,
`ext_sop_eph` and `ext_tileparts` share the SHA-256 above. Each test
compares all 8,601 RGB samples with `ext_offsets_53.pixels`. The POC stream
has 24 packets across two tile-parts. The three packet header variants
each have 72 packets. The last stream has 36 packets across 12 tile-parts.
The tests also split and reorder packed marker segments in memory and move
a body byte across a tile-part boundary to check length enforcement.

## Component overrides and Maxshift (u2lw.7)

The [fixture generator](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/jpx/generate_fixtures_ext.py#L393-L405)
puts misleading defaults in the main header of both override streams.
The new `ext_comp_overrides.pixels` and `ext_roi_97.pixels` references are
the unchanged OpenJPEG RGBA files from that same MIT-licensed commit.
The component override differs by one in 11 of 8,601 RGB samples, giving
77.06 dB. The 9/7 Maxshift image matches all 2,867 grayscale samples.
Both lossy cases require at least 60 dB.

The lossless tile override shares the `ext_offsets_53.pixels` reference.
The lossless Maxshift image shares `ext_cblk_pterm_53.pixels`. Their
respective upstream SHA-256 values match those recorded above. The tests
require exact samples and check that a tile's QCC changes only the
selected channel within that tile when the colour transform is disabled.

## Precision and subsampled colour (u2lw.8)

`ext_gray12.j2k`, `ext_sycc420.jp2` and the three RGBA references for
these images and `ext_sub422_cprl.j2k` come unchanged from the same
MIT-licensed commit. The [OpenJPEG oracle](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/jpx/generate_fixtures_ext.py#L76-L128)
samples each component at absolute coordinates and rounds to 8 bits.
It treats raw 4:2:2 as RGB and converts the JP2 4:2:0 image from sYCC.
The tests compare 2,867 gray samples and 8,601 RGB samples per colour
image exactly. Truncation previously changed 447 gray values.

A separate 5×5 test stream starts at (1, 1) and has 25 one-pixel tiles.
Only four tiles carry chroma. Its 8-bit values exercise clipping, while
its 12-bit version checks that RGB conversion precedes scaling.

## Palette, colour and opacity channels (u2lw.9)

`ext_palette.jp2`, `ext_palette.pixels`, `ext_rgba_cdef.jp2` and
`ext_rgba_cdef.alpha` come unchanged from the same MIT-licensed commit.
The [generator](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/jpx/generate_fixtures_ext.py#L410-L433)
maps one component through a 16-entry RGB palette. Its second image
stores opacity, blue, green and red in that order. The upstream
`ext_rgba_cdef.pixels` has the same SHA-256 as `ext_offsets_53.pixels`,
so the tests share that reference. Both images must match all 8,601
colour samples. The test compares opacity independently with all 2,867
bytes of the alpha file (SHA-256
`95228a3ad4b03869c4c2f47ea0202a9989e94d80411d23394c415b0040147ef6`).

## PDF composition (u2lw.10)

`test/jpx-composition.test.ts` uses the colour and opacity references above
to calculate composited pixels on black and white. For premultiplied colour
it keeps the index codestream from `ext_palette.jp2` and rewrites the palette
and channel boxes in memory. The new entries encode orange with alpha 0,
64, 128 or 255. The original palette reference supplies the expected indices.

The transform test uses the unchanged `ext_rgba_cdef.jp2` on a blue page.
A 90° rotation maps columns to rows, and scaling doubles their extent.
Each output pixel centre falls one quarter of a sample from the source
centre. The expected colour and alpha each use weights of ¾ and ¼ before
compositing. The test also checks the margins after translation.
