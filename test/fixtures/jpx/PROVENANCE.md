# Truncated JPEG 2000 regression (u2lw.1)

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
