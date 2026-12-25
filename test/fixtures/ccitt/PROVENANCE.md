# CCITT fax decoding

The three `ext_*.fax` streams and their `.pbm` reference images are unmodified
copies from [Aspose.PDF-FOSS-for-Cpp at db3c09f3](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/tree/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/ccitt)
under the included [MIT license](LICENSE). Each P4 image is 53 × 21
pixels with seven bytes per row, most significant bit first and one
for black. The final three bits of each row are padding.

Upstream `generate_fixtures_ext.py` uses Pillow and libtiff for the mixed
Group 3 stream and checks it against Ghostscript. For the other two
streams it assembles uncompressed codes from the T.4 and T.6 tables and
writes the source pixels as the expected image. The Group 4 stream
alternates uncompressed rows with vertical copies of the preceding row.

Run `npm test -- test/ccitt-uncompressed.test.ts`. The decoder checks
the entire packed body for all five [upstream cases](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/ccitt_ext_smoke_test.cpp).

| File stem | K | EndOfLine | Rows |
| --- | ---: | --- | ---: |
| `ext_g3_2d` | 4 | true | 21 |
| `ext_g3_2d` | 4 | true | 0 |
| `ext_g3_2d` | 4 | false | 21 |
| `ext_g3_1d_uncompressed` | 0 | false | 21 |
| `ext_g4_uncompressed` | -1 | false | 21 |

## Group 3 and Group 4 coverage

For `2qx`, compare [packed samples](../../../README.md#ccitt-fax-decoding)
with the 147 bytes following the PBM header. To reproduce the mode
inventory, record the return values of `readMode` in
[ccitt.ts](../../../src/ccitt.ts) while decoding each file once.
A vertical displacement is relative to the reference row. `H` and `P`
denote horizontal and pass modes.

| Stream | Observed 2D modes |
| --- | --- |
| `ext_g3_2d` | H, P, V0, VL1, VR1, VL2, VL3 |
| `ext_g3_1d_uncompressed` | None. The extension occurs at a 1D run boundary. |
| `ext_g4_uncompressed` | EXT, V0 |

Each of these three streams also runs through `image.Decode()` and `page.ToPixels()`
at native size with both `BlackIs1` settings. The clip leaves columns
3 through 49 visible. Hand-packed rows check colour restoration, zero-length
runs, end-of-block consumption and rejection of invalid escapes, missing
bits and literal runs that exceed the row.

## Independent mixed Group 3 strip (ickw)

The 53-column scans cannot exercise a 64-pixel makeup code. For
[`java_g3_2d.fax`](java_g3_2d.fax), the [generator](../../../scripts/GenerateCcitt.java)
draws two 4,940-pixel rows and writes a TIFF with Java ImageIO's
`CCITT T.4` compressor. It checks the TIFF pixels against the source
and copies the single strip unchanged. The TIFF has white at zero and
`T4Options = 1`. No project encoder or code table participates.

Regenerate from the repository root with `java scripts/GenerateCcitt.java`.
Oracle JDK 26 (build 26+35-2893) produced 29 bytes with SHA-256
`954168df8f9094fb48303402991068668df5afc8064af0b06f16830c0f63b2eb`.
The tests read the committed strip and require no JDK.

The [decoder test](../../ccitt.test.ts) reads the strip directly with
`k: 2`, `columns: 4940`, `rows: 2`, `endOfLine: true`, `endOfBlock: true`,
`byteAlign: false` and `blackIs1: false`. Each interval below excludes
its right endpoint. Run lengths alternate white and black.

| Row | Black intervals | Source run lengths |
|---|---|---|
| 1D | `[100, 200)`, `[2200, 4900)` | 100, 100, 2000, 2700, 40 |
| 2D | `[103, 197)`, `[2203, 4897)` | 103, 94, 2006, 2694, 43 |

The test packs the source runs independently and compares all 1,236
bytes, including four low padding bits per row. It also checks bits
105–146 of the compressed strip, from the second EOL through the final
V0. Tracing the matched run lengths in `readRun` and
the results of `readMode` gave these zero-based bit offsets.

| Start bit | Encoded content |
| ---: | --- |
| 0 | EOL and 1D tag |
| 13 | White 64 + 36 |
| 26 | Black 64 + 36 |
| 48 | White 1984 + 16 |
| 66 | Black 2560 + 128 + 12 |
| 97 | White 40 |
| 105 | EOL and 2D tag |
| 118, 125, 132, 139, 146 | VR3, VL3, VR3, VL3, V0 |
| 147 | Six EOLs with 1D tags, then seven zero padding bits |

Run `npm test -- test/ccitt`. The [mixed Group 3 tests](../../ccitt.test.ts)
also check the emitted bits of two 16-column examples. Edges at (4, 12)
→ (6, 10) → (7, 9) give VR2, VL2, V0 then VR1, VL1, V0. Going directly
from (4, 12) to (7, 9) gives VR3, VL3, V0. The [Group 4 staircase](../../ccitt-encode.test.ts)
checks the production encoder's size on repeated right shifts.

In `ccitt.test.ts`, temporarily swapping the black 64 and 128 makeup
codes broke only the Java strip. The synthetic encoder and decoder
share those tables. Decoding VR3 as +2 broke both the direct pair
and the Java strip, as well as the existing mixed 8-column example.

## Tagged end of data

The [README example](../../../README.md#ccitt-fax-decoding) expects this
strip inside a PDF. Use [the PDF fixture builder](../../helpers/build-svg-fixtures.ts)
with one image XObject, the 29 strip bytes as its stream and these entries.

```pdf
<< /Type /XObject /Subtype /Image /ColorSpace /DeviceGray
   /Width 4940 /Height 2 /BitsPerComponent 1 /Length 29
   /Filter /CCITTFaxDecode
   /DecodeParms << /Columns 4940 /K 2 /Rows 2 /EndOfLine true >> >>
```

In the decoded output, column 100 shares a byte with columns 96–103.
Compare byte 12 (`0F`) and byte 630 (`01`). The second row starts at
byte 618, even though the first row ends with four padding bits.

| `/Rows` | Observed result from `image.Decode()` |
|---|---|
| 1 | 618 bytes, first row only |
| 2 or omitted with `/Height 2` | 1,236 bytes |
| 0 or 3 | `PdfParseError` on a run code after the two rows |

The final six EOLs each carry a one-bit tag. The row loop checks for
two adjacent EOLs and reads the first tag as another row selector
(`q3ti`). The successful `/Rows 0` check on `ext_g3_2d` above uses a
different ending. Keep both cases when testing termination.
