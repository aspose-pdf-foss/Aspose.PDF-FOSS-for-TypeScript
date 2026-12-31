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

On 31 December 2026, these 16 files passed all 179 tests on Node.js
24.16.0 as part of a run with the [form contract tests](2026-12-31-form-contracts.md).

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

## Compare advances with painted glyphs

These checks use the README's `inspectLegacy` at scale 1. For `imxw.1`
and `imxw.4` start with `type3Pdf()`. Keep the two letters and change
one setting at a time. Compare the fragment with the two path origins
in `ToSvg()` and the geometry in `ToHtml({ mode: 'fixed' })`.

| Change to the fixture | Fragment for `aa` | Painted horizontal spans in SVG |
|---|---|---|
| None | `[20, 20, 120, 70]` | 20–70 and 70–120 |
| `extra: { 6: '<< >>' }` clears `/CharProcs` | `[20, 20, 120, 70]` | Neither square paints. Pixel (95, 155) is white. |
| `fontMatrix: '0.01 0 0 0.01 0.2 0'` | `[20, 20, 120, 70]` | 30–80 and 80–130 |
| `widths: '[160]'` and change the first `d1` operand to 160 | `[20, 20, 180, 70]` | 20–70 and 100–150 |

The last case changes the advance to 80 and retains the 50-unit
square. In the [recursion case](../../../test/type3-render.test.ts),
count fills. A single visible rectangle cannot distinguish one paint
from repeated paints in the same position. The active procedure's
dictionary identifies the cycle.

For `imxw.2` and `imxw.4` pass the [Nimbus Sans Type 1 bytes](../../../test/fixtures/fonts/PROVENANCE.md#nimbussans-regulart1--nimbussans-regularafm)
to `buildType1Pdf` with `text: 'AA'` and `size: 50`. Both copies report
`program: 'Type1'`. At each x, count the column as painted if any pixel
has a red channel below 128.

| `omitWidths` | Advance per A | Fragment | Painted columns, inclusive |
|---|---|---|---|
| `true` | 667 / 1000 × 50 = 33.35 | `[10, 20, 76.7, 70]` | 11–41 and 44–75 |
| `false` | 1000 / 1000 × 50 = 50 | `[10, 20, 110, 70]` | 11–41 and 61–91 |

Check the AFM's `WX` for A independently. The [real program tests](../../../test/type1-real.test.ts)
compare 855 named widths and compare outline bounds with the sibling
OpenType face. Use the [synthetic width tests](../../../test/font-program-widths.test.ts)
for a partial array. With only A stated at 900, B gets 333 from the
program. Adding `/MissingWidth 0` makes B advance zero.

## Compare calculator results

For `imxw.3` reuse the [function test helper](../../../test/pdffunction.test.ts)
with `/Domain [0 1]` and `/Range [0 1]`. Evaluate
`{ dup 0 eq { pop add } if }` at 0.25, 0, 0.75 and 0, in that order.
Expect 0.25, 0.5, 0.75 and 0.5. The zero branch underflows. Repeating
the fault checks the cached result. An unterminated outer brace gives
the midpoint on every call. Unknown operators are skipped.

For an end-to-end comparison, replace `prog` in `type4ShadingPdf`.
Keep the three unit ranges and recompute `/Length` from each program.
Sample row 100 of the PNG. The following observations on 2026-12-31
include two open defects.

| Program | RGB at x = 6 | RGB at x = 194 |
|---|---|---|
| `{ dup .5 lt { pop add } if 0 0 }` | (128, 128, 128) | (248, 0, 0) |
| `{ dup .5 lt { pop 1 0 div 0 gt {1} {0} ifelse } if 0 0 }` | (255, 0, 0) | (248, 0, 0) |
| `{ pop 1 32 bitshift 0 0 }` | (255, 0, 0) | (255, 0, 0) |
| `{ pop 1 16 bitshift 16 bitshift 0 0 }` | (0, 0, 0) | (0, 0, 0) |

In the second row, the comparison consumes infinity before the output
check (`6geo`). In the third, a single 32-bit shift wraps to a shift
by zero (`gn1w`). Keep the fourth row as a control. Compare the
[operator implementation](../../../src/psfunc.ts) with the
[range and cache handling](../../../src/pdffunction.ts).

## Related paths

[Check the Type 1 character map](2026-12-18-font-sourcing.md#check-the-type-1-character-map)
when using the same program for authoring. A glyph accessible by name
in a PDF can still be missing from the converted Unicode map (`cf07`).

[Type 1 authoring](../specs/2026-08-24-type1-embedding-design.md)
converts standalone programs to OpenType-CFF via `AddFont`. See the
[discovery and embedding checks](2026-12-18-font-sourcing.md#isolate-discovery-from-loading)
for the Nimbus Sans fixture. A separate
[embedding pass](../../../test/embed-fonts-type1.test.ts) can supply an
existing PDF font with a Type 1 program in `/FontFile`.
[Composite font widths](2026-12-17-cjk-text.md) follow CID metrics.
For text drawn inside a Type 3 glyph procedure, check the font's own
resources and the [replacement report](2026-12-30-font-management.md#replacement-checks).
