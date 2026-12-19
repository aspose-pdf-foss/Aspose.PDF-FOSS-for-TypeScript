# HTML export verification

For text clipping, stroke differences and shading patches in a vector
backdrop, see [page rendering checks](2026-12-18-page-rendering.md).

For semantic output, check [tables with page references on cells](2026-12-19-semantic-figures-and-tables.md#tagged-tables-without-a-page-reference),
[figure sources and ruled cards](2026-12-19-semantic-figures-and-tables.md),
[vector plots in split bundles](2026-12-19-reflow-figures.md#crop-ownership-and-size)
and [character styles](2026-12-18-extraction-fidelity.md#styles-and-content-streams).
For the reverse conversion, see [HTML import](2026-12-18-html-import.md).

For fixed output, check the [WOFF options](../../../README.md#embed-fonts-in-fixed-html)
and [EOT decision](2026-12-09-eot-demand.md). Imported stylesheet fonts
have separate [print checks](2026-12-12-html-print-fidelity.md).

Epic `kf8h` covers the fixed layout of [PDF to HTML](../../../README.md#export-pdf-to-html).
There are two values of `mode`. The three graphics choices apply within
`'fixed'`. Test the complete HTML document when checking presentation.
A fragment intentionally omits the page styles and generated font CSS.

| Issue | What to compare | Source and regression tests |
|---|---|---|
| `kf8h.1` | Converted widgets, retained appearances and the enclosing form | [Controls](../../../src/htmlforms.ts), [markup](../../../test/html-forms.test.ts), [suppression](../../../test/html-forms-suppress.test.ts), [barcodes](../../../test/html-forms-barcode.test.ts) |
| `kf8h.2` | The same text rectangle in each PNG and the matching span style | [Fixed layout](../../../src/htmlfixed.ts), [raster and fallback cases](../../../test/html-raster-backdrop.test.ts) |
| `kf8h.3` | Inline SVG, paths, images and positioned text in the existing vector default | [Shell and styles](../../../src/html.ts), [fixed output](../../../test/html.test.ts), [assets and links](../../../test/export-bundle.test.ts) |
| `kf8h.4` | Vertical glyph positions with mapped and embedded fonts | [Vertical writing tests](../../../test/vertical-writing.test.ts), [CJK metrics](2026-12-17-cjk-text.md) |

## Run locally

```sh
npm test -- test/html.test.ts test/html-identity.test.ts test/html-raster-backdrop.test.ts test/html-forms test/text-render-mode.test.ts test/vertical-writing.test.ts test/export-bundle.test.ts test/control-export.test.ts test/export-emphasis.test.ts test/link-export.test.ts test/readme-api.test.ts
```

## Check embedded fonts

For `kkh`, run [the export example](../../../README.md#embed-fonts-in-fixed-html)
on the [TrueType fixture](../../../test/helpers/build-optimize-pdf.ts)
and [restricted, ligature and two-run fixtures](../../../test/helpers/build-embed-fonts.ts).
Check both the returned HTML and the files referenced by its bundle counterpart.

| Case | Expected check |
|---|---|
| `buildSimpleTtfPdf()` | Default fixed output equals `fonts: 'map'`. With `'embed'`, expect an inline `data:font/woff;base64,` URL and one `.woff` file in the bundle. |
| `buildTwoRunTtfPdf()` | Both runs use the same PDF font dictionary. Count one `@font-face`. |
| `buildRestrictedTtfPdf()` | `'embed'` skips the face with `fsType` bit `0x0002`. The `'embed-all'` test exercises the override. |
| `buildLigatureTtfPdf()` | A glyph representing multiple characters gets a private-use character. Inspect the new character map and test copy and search separately. |
| `fragment: true` | The result omits the generated font rules. Compare a complete document to see the font. |

The [font tests](../../../test/html.test.ts) unpack WOFF and inspect
TrueType, bare CFF, OpenType and Type 1 glyphs. Type 1 conversion can
move `.notdef` to glyph zero. Check the selected outlines and advances,
since a valid font file can still map to the wrong glyph.
[Bundle tests](../../../test/export-bundle.test.ts) check asset reuse.

```sh
npm test -- test/html.test.ts test/export-bundle.test.ts test/woffwrite.test.ts test/sfntwrite.test.ts test/vertical-writing.test.ts test/raster-cid-encoding.test.ts
```

### Verify the character map

Follow-up `6c88` records a defect reproduced on `fd9ad3c4` in both
standalone HTML and split bundles. The sfnt and bare CFF paths in
[the registry](../../../src/htmlfontembed.ts) pass a glyph-ID-to-character
map to [the writer](../../../src/sfntwrite.ts), which takes a character
code point as its key. The Type 1 conversion builds a separate map.

1. Export `buildSimpleTtfPdf()`, `buildSimpleCffPdf()` and
   `buildCffOttoPdf()` with `mode: 'fixed', fonts: 'embed'`. Read the
   character in the span and unpack the WOFF with [`sfntFromWoff`](../../../src/woff.ts).
2. Use [`parseSfnt`](../../../src/sfnt.ts) and check `cmapLookup(65)`
   for `A`. The expected glyph ID is 1. Each fixture instead returned
   `undefined` and contained the entry `1 → 65`.
3. Repeat with `buildLigatureTtfPdf()`. The span contains U+E000.
   Expect `57344 → 1`. The observed entry was `1 → 57344`.
4. Compare the `.woff` asset in `bundle.files` with the inline data URL.
   Both exhibited the same reversed entries. A nonempty map and a
   parseable font do not establish that the browser can display the span.

## Check the backdrops

1. Run [`exportReadingCopy`](../../../README.md#export-pdf-to-html) on
   three pages with distinct text. Check the title and all three texts.
   Run [`exportSelectedPages`](../../../README.md#export-selected-pages-and-assets)
   on the same bytes. Expect HTML entry points for pages 3 and 1 in that
   order and an SVG entry point for page 1.
2. On a page with text and a drawing, compare `mode: 'fixed'` with an
   explicit `backdrop: 'vector'`. Expect identical strings, one SVG per
   page and text in the positioned spans. Check curves and strokes in
   the SVG. With `fragment: true` the spans remain but the styles disappear.
3. For `'raster'` and `'page'`, decode the emitted PNG with the
   [test helper](../../../test/helpers/decode-png.ts). Check the same
   glyph rectangle. Only `'page'` should have glyph ink there. It also
   needs `class="pg sel"` and the transparent span rule. Both images
   retain the drawing. A recoverable raster failure should restore SVG
   and visible text together.
4. Run [`exportScan`](../../../README.md#choose-an-html-backdrop) on
   [the generic JBIG2 PDF](../../../test/helpers/jbig2-fixtures.ts).
   It uses scale 2. At scale 1 both PNG backdrops contain 74 black pixels
   on a 16 × 16 grid. The vector path produces a grey placeholder.
   See the [sample checks](2026-12-18-jbig2-decoding.md#check-the-public-api).
5. Compare invisible `3 Tr` text in `GetText()`, semantic HTML and fixed
   HTML. It remains extractable and can appear in semantic HTML. The
   [rendering tests](../../../test/text-render-mode.test.ts) check that
   it contributes no fixed span.

## Check widget conversion

Run [`exportForm`](../../../README.md#export-fillable-html-forms) with
[`buildFormPdf()`](../../../test/helpers/build-form-pdf.ts). Check the
value Bob, the radio export names, selected choice and inherited field
name. There is no enclosing form. With
[`buildFormButtonsPdf()`](../../../test/helpers/build-form-buttons-pdf.ts)
inspect the POST action, submit and reset controls and disabled signatures.
Inspect the markup locally without submitting it.

Use the barcode test's ordinary field and barcode on one page. Repeat
with all three backdrops. Only the ordinary field becomes an input.
With annotations enabled the barcode still draws. With `annotations: false`
the control remains and the barcode appearance disappears. For a painted
widget, compare pixels in its rectangle with conversion on and off.
An empty appearance cannot demonstrate suppression.

## Check vertical writing

Use the three-glyph fixture in the vertical writing tests. Compare the
difference between successive HTML span origins with the SVG `tspan`
offsets. The HTML top includes a font ascent adjustment. Check both the
default and explicit vertical metrics, a changed font size and
`fonts: 'embed'`. A correct character sequence alone cannot show whether
the glyphs landed in a column.
