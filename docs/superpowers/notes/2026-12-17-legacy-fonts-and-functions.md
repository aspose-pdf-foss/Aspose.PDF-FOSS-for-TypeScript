# Legacy font and calculator function verification

The [reader example](../../../README.md#inspect-legacy-fonts-and-calculator-functions)
uses `Document.Fonts`, `Page.GetTextFragments()` and `Page.ToImage()`.
These APIs expose font metadata, positions and rendered colours. The
interpreters are internal. See also the [predefined Type1C charset checks](2026-12-17-scanned-images-and-embedded-fonts.md#check-the-selected-glyph).

For a Standard-14 face with no widths array, [compare program advances and AFM widths](2026-12-19-proof-sheets-and-text.md#standard-14-advance-widths)
before investigating an apparent spacing error in a renderer.

For symbolic TrueType recovery and downloaded PostScript fonts, see the
[font recovery and PostScript checks](2026-12-17-font-recovery-and-postscript.md).

## StandardEncoding high codes

For `4m2`, use [`buildSimpleTextPdf`](../../../test/helpers/build-text-pdf.ts)
with the content stream `BT /F1 12 Tf 25 100 Td <B7D0E1E9FB> Tj ET`.
Open each result and check [`GetText()`](../../../README.md#decode-a-standardencoding-font).

| Fixture options | Extracted text |
|---|---|
| `{ encoding: 'StandardEncoding' }` | `•—ÆØß` |
| `{ encoding: 'WinAnsiEncoding' }` | `·Ðáéû` |
| `{ encoding: 'StandardEncoding', differences: '183 /A' }` | `A—ÆØß` |
| `{ encoding: null }` (omit the Helvetica encoding) | `·Ðáéû` (current limitation, `8mar`) |

For a partial map, use `buildToUnicodePdf` with the same stream and
`1 beginbfchar <B7> <0058> endbfchar`. Set the font's `/Encoding` to
`/StandardEncoding` before the first read. Expect `X—ÆØß`. Only the
first code has an explicit mapping. Check the [Unicode table](../../../test/encoding.test.ts)
and [glyph names](../../../test/encoding-names.test.ts) together. The
unassigned slot 0xB0 stays undefined.

To exercise all three lookup steps in one read, give the partial-map
fixture this encoding dictionary before calling `readLabel` from the README.

```pdf
/Encoding << /BaseEncoding /StandardEncoding /Differences [183 /A 208 /B] >>
```

Expect `XBÆØß`. Code 183 has both a Unicode mapping and a glyph name.
Code 208 has only a name override. The last three codes use the base.
For a control, remove the map and retain the dictionary. Expect `ABÆØß`.

On 2026-12-25, each byte from `0xB0` through `0xFF` was also extracted in
its own explicitly encoded Helvetica fixture. All 39 entries in the
[design table](../specs/2026-06-16-standardencoding-completion-design.md#defined-high-codes-added-by-4m2)
matched `standardEncoding`, `standardEncodingNames`, `glyphToUnicode(name)`
and `GetText()`. The other 41 positions were undefined in both tables and
yielded empty text. Use separate strings so a missing code cannot shift
the comparison for the next byte.

```sh
npm test -- test/encoding.test.ts test/encoding-names.test.ts
```

## Run the regression tests

```sh
npm test -- test/type3-render.test.ts test/type1 test/embed-fonts-type1.test.ts test/optimize-type1.test.ts test/font-program-widths.test.ts test/pdffunction.test.ts test/psfunc.test.ts test/raster-shading.test.ts test/grayshading.test.ts test/colorsep.test.ts test/readme-api.test.ts
```

On 17 December 2026, 179 tests in 16 files passed on Node.js 24.16.0.

| Issue | What to check | Evidence |
| --- | --- | --- |
| `imxw.1` Type 3 glyphs | Resolve a name from the code. Draw under the full matrix with the font's resources or the containing stream's resources. Check the second origin, nested text, images, missing procedures and recursion. | [Renderer](../../../src/pagerender.ts), [render tests](../../../test/type3-render.test.ts) |
| `imxw.2` Type 1 programs | Read PFA and PFB framing, decrypt `eexec` and use the PDF and built-in encodings. Exercise `/Subrs`, flex and `seac` with constructed programs. Compare real outlines with OpenType and widths with AFM. | [Design](../specs/2026-08-11-type1-fontfile-design.md), [reader](../../../test/type1.test.ts), [charstrings](../../../test/type1-charstring.test.ts), [Nimbus Sans](../../../test/type1-real.test.ts), [fixture provenance](../../../test/fixtures/fonts/PROVENANCE.md) |
| `imxw.3` Type 4 functions | Check arithmetic, bitwise and Boolean operations, stack manipulation, branching, multiple outputs, clipping and faults. Compare the gradient at three points and the tint inside and outside the painted area. | [Design](../specs/2026-08-11-type4-function-design.md), [operators](../../../test/psfunc.test.ts), [PDF dispatch](../../../test/pdffunction.test.ts), [render tests](../../../test/raster-shading.test.ts) |
| `imxw.4` Advances | Test an explicit width that differs from the program, a gap with and without explicit zero, an absent table, an unreadable program and a Type 3 matrix with scale 0.01. | [Design](../specs/2026-08-11-embedded-program-widths-design.md), [width tests](../../../test/font-program-widths.test.ts), [program metrics](../../../src/glyphprogram.ts) |

## Reproduce the public example

Compile `inspectLegacy` against [the package entry point](../../../src/index.ts)
and pass the fixture bytes below. Coordinates in `runs` are in page space.
Use [decodePng](../../../test/helpers/decode-png.ts) on `png` for pixel
coordinates measured from the top left. The following values were
observed at the default scale.

- [Type 3](../../../test/helpers/build-type3.ts) — `type3Pdf()` yields
  `program: 'Type3'`, `embedded: true` and `aa` in `[20, 20, 120, 70]`.
  Pixel (95, 155) is red, inside the second glyph.
- [Type 1](../../../test/helpers/build-type1-pdf.ts) — pass the Type 1
  program from the width tests to `buildType1Pdf` with
  `{ text: 'AA', size: 50, omitWidths: true }`. The box is
  `[10, 20, 84.2, 70]`. Each A advances 742 / 1000 × 50 = 37.1.
  The synthetic glyphs only set widths. Use Nimbus Sans for outlines.
- [Calculator fixtures](../../../test/helpers/build-svg-fixtures.ts) —
  `type4ShadingPdf()` gives RGB (8, 0, 247), (128, 0, 127) and
  (248, 0, 7) at x = 6, 100 and 194 on row 100. At the same positions,
  `type4SeparationPdf()` gives white, green and white.

## Related paths

[Type 1 authoring](../specs/2026-08-24-type1-embedding-design.md)
converts standalone programs to OpenType-CFF via `AddFont`. See the
[discovery and embedding checks](2026-12-18-font-sourcing.md#isolate-discovery-from-loading)
for the Nimbus Sans fixture. A separate
[embedding pass](../../../test/embed-fonts-type1.test.ts) can supply an
existing PDF font with a Type 1 program in `/FontFile`.
[Composite font widths](2026-12-17-cjk-text.md) follow CID metrics.
For text drawn inside a Type 3 glyph procedure, check the font's own
resources and the [replacement report](2026-12-30-font-management.md#replacement-checks).
