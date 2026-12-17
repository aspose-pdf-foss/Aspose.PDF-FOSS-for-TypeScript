# JBIG2 page regressions

Copied from [Aspose.PDF-FOSS-for-Cpp at db3c09f3](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/tree/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/jbig2)
under the included [MIT license](LICENSE). The upstream
`generate_fixtures_ext.py` constructs the streams and uses `jbig2dec -e`
for these binary PBM references. The two-page reference uses the first
page alone. The tests read the committed files without external tools.

| File stem | Input | Reference |
| --- | --- | --- |
| `ext_two_pages` | Two page associations with different dimensions | 83 × 61 |
| `ext_striped_unknown_height` | Three 20-row stripes with arithmetic terminators and trailing row counts | 83 × 60 |
| `ext_text_arith` | Text regions referring to the symbol dictionary in the separate `.glob` file | 83 × 61 |

Run `npm test -- test/jbig2-pages.test.ts`. The decoder check inverts
PDF samples to match PBM black bits and skips the five padding bits in
each row. The rendering check compares every RGBA pixel at native size.
