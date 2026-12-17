# CCITT fax decoding

The `.fax` streams and their `.pbm` reference images are unmodified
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

Each stream also runs through `image.Decode()` and `page.ToPixels()`
at native size with both `BlackIs1` settings. The clip leaves columns
3 through 49 visible. Hand-packed rows check colour restoration, zero-length
runs, end-of-block consumption and rejection of invalid escapes, missing
bits and literal runs that exceed the row.
