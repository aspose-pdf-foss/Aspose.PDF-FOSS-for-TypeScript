# JBIG2 page and generic region regressions

Copied from [Aspose.PDF-FOSS-for-Cpp at db3c09f3](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/tree/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/jbig2)
under the included [MIT license](LICENSE). The upstream
`generate_fixtures_ext.py` constructs the streams and uses `jbig2dec -e`
for these binary PBM references. The two-page reference uses the first
page alone. The tests read the committed files without external tools.

| File stem | Input | Reference |
| --- | --- | --- |
| `ext_generic_t0` through `ext_generic_t3` | Offset arithmetic regions with moved adaptive pixels and row prediction on templates 0 and 2 | 83 × 61 |
| `ext_generic_combops` | OR, AND, XOR, XNOR and REPLACE on a black page | 83 × 61 |
| `ext_generic_mmr` | MMR generic region | 83 × 61 |
| `ext_two_pages` | Two page associations with different dimensions | 83 × 61 |
| `ext_striped_unknown_height` | Three 20-row stripes with arithmetic terminators and trailing row counts | 83 × 60 |
| `ext_text_arith` | Text regions referring to the symbol dictionary in the separate `.glob` file | 83 × 61 |

The `ext_generic_t2` region uses AT1 at (1, −2), coincident with a
fixed pixel. It shares arithmetic context `0x00e5` with row prediction.
The small regression in `test/jbig2-generic.test.ts` uses the same
coordinates. Its MQ bytes `78 4B` encode the following context labels
and target bits. Each row starts with a zero prediction flag in `0x00e5`.

| Pixel context labels (decimal) | Target row |
| --- | --- |
| 0, 0, 0, 0 | `0001` |
| 0, 1, 11, 18 | `1100` |
| 24, 48, 229, 322 | `0100` |

Run `npm test -- test/jbig2-pages.test.ts test/jbig2-generic.test.ts`. The decoder check inverts
PDF samples to match PBM black bits and skips the five padding bits in
each row. The rendering check compares every RGBA pixel at native size.
