# HTML export verification

For text clipping, stroke differences and shading patches in a vector
backdrop, see [page rendering checks](2026-12-18-page-rendering.md).

For semantic output, check [tables with page references on cells](2026-12-19-semantic-figures-and-tables.md#tagged-tables-without-a-page-reference),
[header scope and escaped IDs](2026-12-19-semantic-figures-and-tables.md#check-html-header-associations),
[image order in composite figures](2026-12-19-semantic-figures-and-tables.md#check-the-order-of-a-composite-figure),
[ruled cards](2026-12-19-semantic-figures-and-tables.md#ruled-cards-and-tables),
[image descriptions and inferred headers on the same page](2026-12-19-semantic-figures-and-tables.md#compare-a-schedule-with-an-illustration),
[vector plots in split bundles](2026-12-19-reflow-figures.md#crop-ownership-and-size)
and [character styles](2026-12-18-extraction-fidelity.md#styles-and-content-streams).
Check [text after slicing](2026-12-19-page-layout-and-output.md#check-editable-text-after-a-cut)
against the unsliced source. A semantic export can repeat lines clipped
from view in the PDF (`tctk`).
For the reverse conversion, see [HTML import](2026-12-18-html-import.md).

For fixed output, check the [WOFF options](../../../README.md#embed-fonts-in-fixed-html)
and [EOT decision](2026-12-09-eot-demand.md). Imported stylesheet fonts
have separate [print checks](2026-12-12-html-print-fidelity.md).
The [Nimbus Sans comparison](2026-12-12-html-print-fidelity.md#compare-imported-and-exported-fonts)
starts with a WOFF2 or OTF stylesheet source and follows one embedded PDF
font through complete and split HTML. Check each page's CSS URL before
deduplicating its WOFF assets.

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

## Compare tagged and inferred text

For `hdx`, run the [two-page example](../../../README.md#compare-semantic-html-with-page-text)
with and without `paragraph.ActualText`. `GetText()` on page 2 and
the positioned text in fixed HTML both contain `2 colis`. In semantic
output the paragraph changes from `2 colis` to `Deux colis`. Its
`lang="fr"` survives, and page 2 retains the enclosing `div` without
the first page's heading. Check `lang="en-US"` on the complete HTML
document. A fragment omits that outer element.

Use fresh inputs for the following checks after a full save.

| Input | Document fragment | Page fragments |
|---|---|---|
| One tagged `P` containing `Alpha` then `Beta` on separate pages | One `p` containing `AlphaBeta` | `Alpha` and `Beta` respectively |
| Same element with `ActualText = 'Whole paragraph'` | One replacement | Both pages repeat the whole replacement |
| Tagged heading on page 1 and plain `2 colis` on page 2 | Heading only | Page 2 is empty (`rro7`) |
| Both pages have plain text, with an empty `Document` structure element | Empty | Both empty |
| Plain text with no structure tree | Both pages in order | Each page's own text |

For the partial case omit the second element and its `tag` altogether.
Both PDF/UA parts [warn on page 2](2026-12-18-authoring.md#painted-paths-and-pdfua).
Compare [the shared reflow model](../../../src/docmodel.ts) with
[the HTML writer](../../../src/htmlsemantic.ts). An inferred plot can
switch the model to page-by-page processing. Keep the text controls
free of [figure crops](2026-12-19-reflow-figures.md#crop-ownership-and-size).

Run the [exhibit example](2026-12-19-interactive-actions-and-stamps.md#verify-page-decoration)
without a structure tree. Even with `artifact: true`, inferred HTML
contained two `<h1>DRAFT</h1>` headings, `Body` became an `h2`, and
the header and footer text appeared as paragraphs (`036z`). Check
heading levels as well as [text and image coverage](../../../test/html.test.ts).

## Horizontal text placement

For `ec5`, run `npm test -- test/html.test.ts test/htmlfont.test.ts`.
Compare the [two-line page](../../../README.md#check-fixed-html-text-positions)
with the [fixed mode tests](../../../test/html.test.ts). Both put a
24 point sans-serif baseline at (72, 100) in CSS coordinates. The test
page is 200 units high and the Letter page is 792. Subtract the PDF
baseline from the page height first. The [family ratio](../../../src/htmlfont.ts)
then gives `100 - 0.846 × 24 = 79.696` pixels. Check the emitted CSS
separately from how a browser draws a substituted font.

On the 200 × 200 page, check that `Hi` appears once and the SVG has
no `<text>`. For the rotated test, the origin is (90, 190) after the
page flip. Expect `matrix(0,-1,1,0,0,0) translateY(-20.304px)`. The
translation acts in the text's local axes. Subtracting the ascent from
the page Y coordinate would move this line along the wrong axis.

### Spacing within a span

Use [`buildTablePdf`](../../../test/helpers/build-table-pdf.ts) for a
300 × 300 page with Helvetica. Start with
`BT /F1 20 Tf 40 210 Td (A B) Tj (x) Tj ET`. Insert one operator at
a time after `Td`. Inspect both spans in `page.ToHtml({ mode: 'fixed' })`.

| Change | Left edge of A B | Left edge of x |
|---|---:|---:|
| None | 40 px | 72.24 px |
| `50 Tz` | 40 px | 56.12 px |
| `4 Tc` | 40 px | 84.24 px |
| `12 Tw` | 40 px | 84.24 px |

The first span's markup and font rule stayed identical in all four
exports (`wqde`). The interpreter advances the next run correctly,
but the browser has no corresponding adjustment inside the first span.
With `3 Tr` instead, neither span appears and `GetText()` returns
`A Bx`. Compare the [page read](2026-12-18-extraction-fidelity.md#page-text-and-drawing-order)
before diagnosing missing font data.

## Check embedded fonts

For split files, [follow the exported paths](2026-12-30-inspection-and-output.md#follow-the-exported-files)
from each entry point. Identical font files can share one asset even
when each page needs its own CSS.

For `kkh`, run [the export example](../../../README.md#embed-fonts-in-fixed-html)
on the [TrueType fixture](../../../test/helpers/build-optimize-pdf.ts)
and [restricted, ligature and two-run fixtures](../../../test/helpers/build-embed-fonts.ts).
Check both the returned HTML and the files referenced by its bundle counterpart.
For WOFF2 input, [reopen the PDF and reload the exported WOFF](2026-12-18-font-sourcing.md#compare-input-fonts-with-the-pdf-and-html-output)
to compare the same measured label across the three formats.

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

Before `6c88`, a WOFF could parse successfully with `1 → 65` in its
character map and no glyph for `A`. [The registry](../../../src/htmlfontembed.ts)
now uses `gidToCp` to write the span and `cpToGid` to supply
[the writer](../../../src/sfntwrite.ts). Both literal and generated
private-use characters occupy a place in the latter map.
See the [assignment rules](../specs/2026-07-16-html-font-embedding-design.md#hybrid-codepoint-assignment).

Run the [fixed embed tests](../../../test/html.test.ts) with the command
above. For each fixture, read the span in fixed HTML with `fonts: 'embed'`.
Decode the inline WOFF, then repeat with the asset referenced by the CSS
in the split bundle's `page-1.html`. Unpack each font with
[`sfntFromWoff`](../../../src/woff.ts) and [`parseSfnt`](../../../src/sfnt.ts).
Call `cmapLookup` for each span code point in order.

Running the README's `exportWithFonts` on the three single-letter fixtures
and the single ligature produced one WOFF asset per export. In each case
the asset bytes matched the decoded inline font. The table gives the
independent glyph check, including the collision and CID regression cases.

| Fixture | Span | Expected glyph IDs |
|---|---|---|
| `buildSimpleTtfPdf()`, `buildSimpleCffPdf()`, `buildCffOttoPdf()` | A | 1 |
| `buildLigatureTtfPdf()` | U+E000 | 1 |
| `buildLigatureTtfPdf('AB')` | U+E000, U+E001 | 1, 2 |
| `buildLigatureTtfPdf('BA')` | U+E000, U+E001 | 2, 1 |
| `buildWholeFontPdf('<00020001>')` | U+E000, U+E001 | 2, 1 |

In the ligature fixture, `A` decodes to “ffi” and `B` to U+E000. Each
glyph must remain addressable whichever comes first. The span can copy
as private-use text even when the glyphs display correctly. For non-Identity
encoding, [check two codes sharing one CID](../../../test/raster-cid-encoding.test.ts).
For Type 1, compare the converted outline of `B` with the original after
the converter moves `.notdef` to glyph zero.

### Compare fonts across split pages

Create one `doc.AddFont` handle from [Liberation Sans](../../../fonts/LiberationSans-Regular.ttf).
Use `page.AddText` at 18 pt to write `A`, `B` and `A` on three separate
pages with that handle. Save and reopen, then call `ToHtmlBundle` with
`mode: 'fixed'` and `fonts: 'embed'`. For each entry point follow the
URL in its `@font-face` rule. Load the referenced bytes with
[`parseSfnt`](../../../src/sfnt.ts) and call `cmapLookup` for 65 and 66.

| Options | Distinct WOFF files | Mappings found |
|---|---:|---|
| Default combined output | 1 | `index.html` maps A to glyph 1 and B to glyph 2 |
| `split: true` | 2 | Pages 1 and 3 share A → 1. Page 2 has B → 2. Each lacks the other mapping. |
| `split: true, pages: [3, 1]` | 1 | Both entries reference the same A → 1 file |

The [bundle writer](../../../src/exportbundle.ts) compares encoded
bytes. A repeated CSS family name across files does not establish
that the maps match. This check also works with [bookmark navigation](2026-12-18-bookmark-interchange.md#check-bookmark-links-in-html)
enabled. Inspect the PDF font used for page text separately from the
HTML navigation labels.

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

### Compare ink and spans

For `kf8h.2` and `kf8h.3`, start with `Document.New(PageFormat.custom(200, 100))`.
Call `page.AddText('Ink', 12, 40, { fontSize: 24 })` and
`page.AddSquare({ rect: [130, 10, 170, 50], fill: [1, 0, 0] })`.
Save, reopen and run [`compareHtmlLayers`](../../../README.md#compare-the-three-fixed-layers)
on the first page. All three strings contain one `Ink` span at
`left:12px` and `top:39.696px`. Inspect the backdrop separately.

| Backdrop | Drawing | Text |
|---|---|---|
| `vector` | One inline SVG with the square | Visible span |
| `raster` | Red pixel at (150, 70) | Visible span, 0 ink pixels in the PNG sample |
| `page` | Red pixel at (150, 70) | Transparent span, 252 ink pixels in the PNG sample |

Decode the two PNGs at scale 1. In the first 100 columns of all 100 rows,
count pixels with red below 255. This excludes the square and tests the
glyph ink independently of the HTML. With `fragment: true` the caller
must supply the styles, including the `.sel>span` rule for the page PNG.

## Check widget conversion

Run [`exportForm`](../../../README.md#export-fillable-html-forms) with
[`buildFormPdf()`](../../../test/helpers/build-form-pdf.ts). Check the
value Bob, the radio export names, selected choice and inherited field
name. There is no enclosing form. With
[`buildFormButtonsPdf()`](../../../test/helpers/build-form-buttons-pdf.ts)
inspect the POST action, submit and reset controls and disabled signatures.
Inspect the markup locally without submitting it.

Use the barcode test's ordinary field and barcode on one page. Include
a [pending symbol](2026-12-30-form-data-and-barcodes.md#preview-before-saving)
and verify that rendering leaves its saved value untouched. Repeat
with all three backdrops. Only the ordinary field becomes an input.
With annotations enabled the barcode still draws. With `annotations: false`
the control remains and the barcode appearance disappears. For a painted
widget, compare pixels in its rectangle with conversion on and off.
An empty appearance cannot demonstrate suppression.

### Check control geometry and visibility

On a Letter page, call `page.AddText('Order', 72, 730)` and
`page.AddTextField({ name: 'code', rect: [72, 700, 222, 722], value: 'AB1234' })`.
The label starts at `72px` and the input at `72pt`. Set
`page.CropBox = [12, 20, 600, 772]`, save and reopen. Compare the CSS
in fixed output with `forms: true` for each box and page rotation.

| Box | Rotation | Page size (px) | Label left, top (px) |
|---|---|---|---|
| Crop | 0° | 588 × 752 | 60, 31.848 |
| Media | 0° | 612 × 792 | 72, 51.848 |
| Crop | 90° | 752 × 588 | 710, 60 |
| Media | 90° | 792 × 612 | 730, 72 |

All four inputs use `left:60pt;top:50pt;width:150pt;height:22pt`.
This isolates the unit mismatch and the missing box and rotation changes
(`dnqg`). Check the generated attributes before publishing a form.

In a fresh `buildFormPdf()`, set `doc.Form.Get('name').Widgets[0].set('F', 2)`
for Hidden, then repeat with 32 for NoView. After saving and reopening,
`forms: true` emits an enabled input with value `Bob` even with
`annotations: false` (`iwz1`). The appearance switch cannot hide that value.
Use [`inspectChoices`](../../../README.md#check-the-exported-fields) to
compare the saved choices with the markup. The custom city `Hull` is
missing (`1s4y`). Both `Invoice` and `Manifest` carry `selected` but their
`select` lacks `multiple` (`hrje`). These checks inspect the output locally
without posting field data.

Add two text fields with `value: 'abcd'` and `maxLen: 5`. Set
`multiline: true` on the second. After reopening, both report `MaxLen`
of 5. The single-line input carries `maxlength="5"` and the `textarea`
omits the limit (`hwv2`).

## Check vertical writing

Use the three-glyph fixture in the vertical writing tests. Compare the
difference between successive HTML span origins with the SVG `tspan`
offsets. The HTML top includes a font ascent adjustment. Check both the
default and explicit vertical metrics, a changed font size and
`fonts: 'embed'`. A correct character sequence alone cannot show whether
the glyphs landed in a column.

In [`verticalPage`](../../../test/vertical-writing.test.ts), use the
300 × 300 page with Identity-V, default metrics and the following run.

```text
BT /F0 40 Tf 150 250 Td <000100020003> Tj ET
```

Read each of the three spans for `あいう`. Repeat with `20 Tf`.
Compare mapped fonts with `fonts: 'embed'` and check for `@font-face`
in the embedded version. Both give the same CSS coordinates.

| Font size | Left (px) | Successive tops (px) |
|---|---|---|
| 40 | 130 | 51.36, 91.36, 131.36 |
| 20 | 140 | 50.68, 70.68, 90.68 |
