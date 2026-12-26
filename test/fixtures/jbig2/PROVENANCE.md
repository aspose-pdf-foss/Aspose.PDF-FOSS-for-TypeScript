# JBIG2 decoding and rendering regressions

Copied from [Aspose.PDF-FOSS-for-Cpp at db3c09f3](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/tree/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/jbig2)
under the included [MIT license](LICENSE). The upstream
`generate_fixtures_ext.py` constructs the streams. It uses `jbig2dec -e`
for 13 PBMs, taking only the first page of the two-page stream. For
`ext_refinement` and `ext_huffman_refine` it writes the intended page
directly with `write_expected`. The tests read the committed files
without external tools.

For the smaller `8t9` cases, run `npm test -- test/jbig2.test.ts`. The
[PDF fixtures](../../helpers/jbig2-fixtures.ts) include a generic region
and the same text bitmap with local and shared symbols. Check the
[packed samples](../../../docs/superpowers/notes/2026-12-18-jbig2-decoding.md#check-the-public-api)
before comparing the larger streams below. Each 12 × 6 bitmap has rows
`FFFF 877F 863F FF7F FFFF FFFF` in hexadecimal. Compare only the high
12 bits per row with [the exported PNG](../../../docs/superpowers/notes/2026-12-18-jbig2-decoding.md#export-the-decoded-image).
These two files test dictionary placement with the same expected pixels.

Run `npm test -- test/jbig2-pages.test.ts` from the repository root.
The [page tests](../../jbig2-pages.test.ts) compare active bits and rendered
pixels. PBM uses 1 for black. Default DeviceGray uses 0 for black. Ignore
the five padding bits in each 83-pixel row. See the [decoder guide](../../../docs/superpowers/notes/2026-12-18-jbig2-decoding.md)
for the segment tests and PDF examples.

| File stem | Input | Reference |
| --- | --- | --- |
| `ext_generic_t0` through `ext_generic_t3` | Offset arithmetic regions with moved adaptive pixels and row prediction on templates 0 and 2 | 83 × 61 |
| `ext_generic_combops` | OR, AND, XOR, XNOR and REPLACE on a black page | 83 × 61 |
| `ext_generic_mmr` | MMR generic region | 83 × 61 |
| `ext_two_pages` | Two page associations with different dimensions | 83 × 61 |
| `ext_striped_unknown_height` | Three 20-row stripes with arithmetic terminators and trailing row counts | 83 × 60 |
| `ext_text_arith` | Text regions referring to the symbol dictionary in the separate `.glob` file | 83 × 61 |
| `ext_refinement` | Refinement with intermediate and page references, row prediction and XOR | 83 × 61 |
| `ext_symdict_refagg` | Arithmetic dictionary with single-symbol refinement and a two-symbol aggregate | 83 × 61 |
| `ext_huffman` | Raw and MMR collective bitmaps with a custom Huffman table | 83 × 61 |
| `ext_huffman_refine` | Huffman text with per-instance arithmetic refinement | 83 × 61 |
| `ext_halftone` | Arithmetic halftone region with skip enabled | 83 × 61 |
| `ext_halftone_mmr` | MMR halftone region | 83 × 61 |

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

In `ext_refinement`, template 1 row prediction shares a probability
state with the context where only the right reference neighbour is set.
The two-pixel example in `test/jbig2-refine.test.ts` isolates that choice.

In `ext_symdict_refagg`, the second dictionary skips three input symbols
and exports the refined symbol and the aggregate. The aggregate ends
with an IADS strip terminator followed by an IADW height-class terminator.
`test/jbig2-refagg.test.ts` also checks the older local fixtures, which
omit the last strip terminator.

Run `npm test -- test/jbig2`. The decoder check inverts
PDF samples to match PBM black bits and skips the five padding bits in
each row. The rendering check compares every RGBA pixel at native size.
