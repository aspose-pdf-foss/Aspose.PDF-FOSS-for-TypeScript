# Predefined CFF charsets

For [simple font optimization](../../../docs/superpowers/notes/2026-12-19-cff-subsetting.md#simple-fonts-in-existing-pdfs)
(`4by`), a predefined charset supplies glyph names. Code mapping also
depends on the PDF or embedded Encoding. These fixtures test charset
lookup. Use the optimizer fixtures for retained glyphs and savings.

The three `predefined_*.cff` files are unmodified copies from
[Aspose.PDF-FOSS-for-Cpp at db3c09f3](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/tree/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/cff).
The [MIT license](LICENSE) also covers the
[Expert and ExpertSubset string ID tables](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/src/internal/cff.cpp#L602)
used in `src/cff.ts`.

Upstream `generate_predefined_charsets.py` uses fontTools to build
five-glyph CFF programs. Each glyph order begins with `.notdef` and
`space`. The [upstream expectations](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/cff_charset_smoke_test.cpp)
give the remaining names in glyph order.

| File | Charset | Glyph 2 | Glyph 3 | Glyph 4 |
| --- | --- | --- | --- | --- |
| `predefined_isoadobe.cff` | 0 | `exclam` | `quotedbl` | `numbersign` |
| `predefined_expert.cff` | 1 | `exclamsmall` | `Hungarumlautsmall` | `dollaroldstyle` |
| `predefined_expertsubset.cff` | 2 | `dollaroldstyle` | `dollarsuperior` | `parenleftsuperior` |

Run `npm test -- test/cff-predefined.test.ts`. Each nonzero glyph has
a triangular Type 2 outline whose width and height depend on its index.
The PDF test assigns code 65 to `/dollaroldstyle` via `/Differences`.
At 100 points, the two selected triangles are 16 and 8 pixels wide.
The pixel checks distinguish both shapes from an empty glyph or a
substitute. Separate generated fonts exercise table boundaries, CID
isolation and name preservation during font optimisation.
