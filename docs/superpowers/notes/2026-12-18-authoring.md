# PDF authoring verification

For [proof sheets, rotated labels and Standard-14 widths](2026-12-19-proof-sheets-and-text.md),
compare the saved page geometry with the original layout.
For [multi-column flow](2026-12-30-flow-layout.md), compare heading placement,
list hierarchy and the order of deferred floats after reopening.
For [flow boxes](2026-12-30-flow-boxes.md), compare the width available
beside a sidebar with the width of the following block. Check the
content origin with all four edges, a left rule and no stroke.

For opening actions, stored scripts and opt-in form calculations, see
[the script checks](2026-12-18-migration-and-scope.md#separate-storage-calculation-and-conversion).

Epic `lucg` covers four ways to author PDF content and behaviour. Start with
the linked README examples. Reopen each saved PDF with `Document.Open(bytes)`
before inspecting its structure, resources or catalog.

| Issue | Implementation | Regression tests |
|---|---|---|
| `lucg.1` | [Grid](../../../src/tablespan.ts), [page breaks](../../../src/tablerender.ts), [flow breaks](../../../src/flowtable.ts) and [cell attributes](../../../src/tabletag.ts) | [Grid cases](../../../test/tablespan.test.ts), [layout and tags](../../../test/table-rowspan.test.ts), [repeated headers](../../../test/table-authoring-tagged.test.ts) |
| `lucg.2` | [Tile geometry](../../../src/tiling.ts) and [drawing state](../../../src/graphics.ts) | [Matrices and validation](../../../test/tiling.test.ts), [pattern resources and painting](../../../test/tiling-pattern.test.ts) |
| `lucg.3` | [Template and placement](../../../src/template.ts) | [Form creation](../../../test/template.test.ts), [fit, opacity and tagging](../../../test/template-place.test.ts) |
| `lucg.4` | [Catalog actions](../../../src/docaction.ts) and [name trees](../../../src/nametree.ts) | [Opening behaviour](../../../test/docaction.test.ts), [named scripts](../../../test/docjs.test.ts), [tree updates](../../../test/nametree.test.ts) |

## Run locally

```sh
npm test -- test/untagged-vector.test.ts test/struct-element-remove.test.ts test/barcode.test.ts
npm test -- test/readme-api.test.ts test/table-rowspan.test.ts test/tablespan.test.ts test/table-authoring-tagged.test.ts test/table-tagged.test.ts test/table-slice-identity.test.ts test/flow-table.test.ts test/flow-overtall.test.ts test/tiling.test.ts test/tiling-pattern.test.ts test/template.test.ts test/template-place.test.ts test/svg-embed.test.ts test/docaction.test.ts test/docjs.test.ts test/nametree.test.ts test/pdfaconvert.test.ts test/pdfxconvert.test.ts
```

## Compare shape properties and appearances

Run the [rectangle, ellipse and line example](../../../README.md#edit-rectangles-ellipses-and-lines)
for `i1p`. Compare the [typed handles](../../../src/annotation.ts) with
the normal appearance from [annotdraw.ts](../../../src/annotdraw.ts).
Use `ToPixels({ scale: 1, annotations: true })` on a reopened page.
For a 120×60 page containing only the two shapes from the example,
sample the centres at (30, 30) and (90, 30).

| Edit on a fresh copy | Reopened properties | Reopened appearance |
|---|---|---|
| Change red `InteriorColor` to blue | `/IC [0 0 1]` | Both centres still red |
| Clear `InteriorColor` | No `/IC` | Both centres still red |
| Set blue and call `RegenerateAppearance()` | `/IC [0 0 1]` | Both centres blue |
| Change `BorderWidth` from 2 to 12 | `/BS /W 12`, original `/RD [1 1 1 1]` | Six-point inset, as when created at width 12 (`f1ej`) |

For the width control, create the shapes directly at 12 points. The
rectangle uses `6 6 38 38 re` in both appearances. Only the newly
created pair records `/RD [6 6 6 6]`.

On the 120×100 example, the line's four-point stroke and endings
require 12 points of padding. Check `/L [20 80 70 80]`, `/LE` and
`/Rect [8 68 82 92]`. In a separate copy set `Line = undefined`.
The setter drops `/L` and `RegenerateAppearance()` returns false.
The previous `/AP /N` still paints (`xpvl`).

Compare [path edits](#edit-polygons-polylines-and-ink) and [callouts and popups](#freetext-callouts-and-popup-windows)
separately. Path edits can require a new rectangle and a redraw.
A popup is a second annotation linked to its parent.

```sh
npm test -- test/annotation.test.ts test/annotdraw.test.ts test/annot-dash-leader.test.ts
```

## Edit polygons, polylines and ink

For `g6p`, run the [three drawing examples together](../../../README.md#edit-polygons-polylines-and-ink).
Compare the saved properties with the **normal appearance**. Read
`/AP /N` using `decodeStream`. Its coordinates start at the lower-left
corner of `Rect`. Each row below keeps the original bounds.

| PDF subtype | Initial `Rect` | After editing and regenerating |
|---|---|---|
| `/Polygon` | `[70, 598, 154, 662]` | Green fill (`0 1 0 rg`), apex at `42 42` instead of `42 62`, closed and filled with a stroke. |
| `/PolyLine` | `[172, 592, 268, 668]` | Open path with a filled arrowhead at `88 8`. The first ending stays `None`. |
| `/Ink` | `[298, 608, 352, 642]` | Two strokes. The second runs from `32 22` to `52 2` with no connecting segment. |

Omit the redraw loop on a fresh input. After saving, the new values
remain in the dictionaries but the streams still paint the yellow
triangle, open arrowhead and rising second stroke. Compare the
[annotation tests](../../../test/annotation.test.ts), [appearance bodies](../../../test/annotdraw.test.ts)
and [calibration metadata](../../../test/annotation-measure.test.ts).

### Move an ink stroke

For `cctp`, add `page.AddInk({ paths: [[10, 10, 40, 40]] })` to a
blank Letter page. Assign `ink.InkList = [[100, 100, 150, 150]]`.
After each step, save, reopen and inspect a small area around each
midpoint in the scale-1 rendering.

| Step | Around (25, 25) | Around (125, 125) |
|---|---|---|
| Assignment alone | Ink | White |
| `ink.RegenerateAppearance()` with original `Rect` of `[9, 9, 41, 41]` | White | White |
| Assign `ink.Rect = [99, 99, 151, 151]` and regenerate | White | Ink |

Both redraw calls return `true`. That confirms a stream was built.
The form bounds still clip strokes outside the rectangle.
The same happens with `AddPolygon` and `AddPolyline`. Start with
`[10, 20, 30, 50, 45, 20]` and add 100 to every coordinate. With
the original `[9, 19, 46, 51]` bounds, both regenerated drawings
produce a completely white page.

### Check path inputs

* For `u5hi`, use `const points = [10, 20, , 50]` in JavaScript.
  Passing `vertices: points` to either polygon or polyline creation,
  or `paths: [points]` to ink creation, throws after attachment.
  Assigning this list to `Vertices` or wrapping it in `InkList` on an
  existing drawing can instead make `Save()` throw. Validate every
  index before editing. Array methods such as `every` skip holes.
* For `oswm`, reopen `/InkList [[100 100] [120 120 130 130]]`.
  The getter returns both lists. The appearance builder skips the
  single point and `ink.InkList = ink.InkList` throws `TypeError`.
  Decide how to handle these short strokes before writing the list back.

## FreeText callouts and popup windows

For `ur5`, reopen the [callout example](../../../README.md#add-a-freetext-callout-and-popup).
The page has two annotations. Compare their underlying dictionaries,
since resolving `Parent` can create a new handle.

| Check | Result after saving |
|---|---|
| FreeText leader | `Intent` was `FreeTextCallout` and `CalloutEnding` was `OpenArrow`. The tip at (80, 600) has eight points of padding. |
| Box and padded extent | `InnerRect` was `[160, 620, 340, 670]` and `Rect` was `[72, 592, 340, 670]`. |
| Popup placement | `Rect` was `[340, 570, 540, 670]`, `Open` was true and `/AP` was absent. |
| Reciprocal links | `popup.Parent?.Dict === note.Dict` and `doc.resolve(note.Dict.get('Popup')) === popup.Dict` were both true. |

Repeat with `popup: { open: true }` on `AddFreeText` instead of a separate
call. The [annotation tests](../../../test/annotation.test.ts) cover both
creation paths, four- and six-number leaders and malformed inputs.
Compare [what remains after flattening](2026-12-19-form-removal-and-flattening.md#text-markup-and-popup-windows)
and [what a renderer draws](../../../README.md#update-a-freetext-appearance)
after editing the parent's text.

Run the [saved popup edit](../../../README.md#add-a-freetext-callout-and-popup)
and reopen `updated`. Expect one FreeText and one closed popup. Compare
with calling `AddPopup` on a FreeText created with `popup: { open: true }`.
With `open: false` on the second call, both windows survive the save.
The first still points to the parent, but only the second has a link
back from it (`nul7`). Count the windows as well as checking both links.

```sh
npm test -- test/annotation.test.ts test/ap-font-key.test.ts test/annot-freetext-style.test.ts test/freetext-rich.test.ts
```

### Edit the leader

Run [`confirmDelivery`](../../../README.md#edit-a-saved-callout) on
the saved callout above. The new tip (100, 610) and attachment (160, 645)
fit the original outer box. Subtract the lower-left corner (72, 592)
to compare the local coordinates in the decoded `/AP /N` stream.

| Edit | Stored `/CL` | Leader segment in the appearance |
|---|---|---|
| Original | `[80, 600, 130, 645, 160, 645]` | `8 8 m 58 53 l 88 53 l S` |
| Set `CalloutLine` and `CalloutEnding = 'None'` only | `[100, 610, 160, 645]` | Original bent line and arrow |
| Also call `RegenerateAppearance()` | `[100, 610, 160, 645]` | `28 18 m 88 53 l S` without the arrow |

After reopening, both rectangles and the open popup are unchanged.
Check `SearchAnnotations('Delivery confirmed')` before flattening the
parent. A full save after flattening has that text on the page and no
annotations. Compare [the protected copies](2026-12-16-protected-document-interoperability.md#reopen-an-edited-comment)
and [the original drawing after a text-only edit](2026-12-19-form-removal-and-flattening.md#check-the-popup-parent).

Use fresh copies for two input checks.

- Delete index 1 from `[80, 600, 160, 645]`. Creation rejects the
  missing coordinate. Assigning that array to `CalloutLine` succeeds,
  the getter returns `undefined` and `Save()` throws (`lu1g`).
- From JavaScript, supply `open: 'false'` through `AddPopup` or the
  `popup` option on `AddFreeText`. Both reopen with `Open === true`.
  The `Open` setter rejects the same string with `TypeError` (`bjir`).
  Use the boolean `false` to request a closed window.

## FreeText appearance fonts

For `cu3b`, check the [saved callout](../../../README.md#update-a-freetext-appearance)
and a plain box. The original normal appearance (`/AP /N`) selected
`/Helv` with `Tf` but registered only `/F0`. A viewer can substitute a face and make
the result look plausible.

On reopening two fresh copies of the callout example, the default face
resolved to Helvetica and the selected face to Courier-Bold. Both streams
used and registered `/F0`. The same key can name different fonts in
different Forms.

1. Follow [the FreeText builder](../../../src/annotdraw.ts) through
   [font resolution](../../../src/annotfont.ts). With no bound resource,
   plain text uses `AP_FONT_KEY` (`F0`). A resolved font keeps its `/DA`
   key and encoding. Rich runs can add other faces.
2. Inspect each normal appearance stream separately, including individual
   button states. Compare every name used by `Tf` with **that stream's**
   `/Resources /Font`. A page resource with the same name cannot establish
   this property. The [font key tests](../../../test/ap-font-key.test.ts)
   check new annotations, regenerated appearances and form fields.
3. Reopen, change the text and regenerate. Compare stored contents with
   [appearance search](../../../README.md#search-text). Also test an embedded
   subset, a page that already uses `/Helv` for another face and an imported
   encoding. The [style tests](../../../test/annot-freetext-style.test.ts)
   flatten a separate copy to check the actual face and text. Keep the
   [rich text tests](../../../test/freetext-rich.test.ts) for mixed runs.

### Compare page and appearance fonts

On a fresh Letter page, call `page.AddText('Heading', 72, 750, { font: 'Courier' })`.
Add the [callout](../../../README.md#update-a-freetext-appearance) without
the `font` option. Save and reopen before editing. Inspect the page
font dictionary and the [normal appearance](../../../src/annotappearance.ts)
independently. These keys depend on registration order.

| Step | Page fonts | Annotation `/DA` | Appearance `Tf` and local font |
|---|---|---|---|
| Reopen the draft | `F0` Courier | `/Helv 12 Tf` | `/F0 12 Tf` selects Helvetica |
| Set `Contents = 'Approved'` | Unchanged | Unchanged | Still draws `Draft` in Helvetica |
| Call `SetFont('Courier-Bold')` and reopen | `F0` Courier and `F1` Courier-Bold | `/F1 12 Tf` | `/F1 12 Tf` selects Courier-Bold and draws `Approved` |

The initial `/Helv` in the annotation's default appearance is valid input
to the builder. The old defect was a missing resource for the `Tf`
**inside the drawing**. Flatten the final copy and inspect `GetTextFragments()`.
The heading stays in Courier and the comment reads `Approved` in Courier-Bold.
The [imported font test](../../../test/annot-freetext-style.test.ts) also
checks the escaped name `/Alias#20Font` against the key `Alias Font`.

For `8pm0`, [repeat the redaction with a retained comment](2026-12-16-redaction-coverage.md#when-only-the-popup-overlaps).
The appearance search reads the annotation's own drawing. The
`UntaggedContent` check below examines the page drawing, including
the replacement fill. It cannot establish that the comment disappeared.

## Draw and reopen four shapes

For `abhw.1` and `abhw.2`, run [`drawShapes`](../../../README.md#draw-shapes-and-control-sharp-corners)
with limits 2 and 10. Reopen each PDF and compare `GetPaths()` in paint
order with the operators in `page.Contents`. On 30 December 2026 both
files had four paths with the following bounds in user space.

| Shape | `bbox` | Operator check |
|---|---|---|
| Open chevron | `[30, 20, 70, 80]` | `0 j`, then `2 M` or `10 M`, then `m l l S` |
| Triangle | `[90, 20, 130, 80]` | `m l l h B` closes the third edge and paints fill and stroke |
| Rounded rectangle | `[150, 60, 220, 84]` | Starts at (162, 60), then four lines and four cubics before `h f` |
| Upper semicircle | `[160, 15, 210, 40]` | `m l c c h S` connects to the start, draws two quarters and closes the diameter |

The chevron's bounds describe the path geometry. To check the ink above
the vertex, call `ToPixels()` and read four bytes at
`12 * stride + 50 * 4`. The top-left pixel is (0, 0). At limit 2 the probe
was white. At limit 10 it was `[0, 51, 128, 255]`. Both `ToSvg()` strings
were identical. The [SVG writer](../../../src/svgrender.ts) omits
`stroke-miterlimit` (`xp9c`).

The [builder tests](../../../test/graphics.test.ts) cover ordinary invalid
coordinates and minimum point counts. To check state after a failed call,
use a new builder for each case. Catch the error, then call
`g.arc(60, 60, 10, 0, Math.PI / 2).stroke().apply()`. A clean builder
starts the arc with `70 60 m`.

- With `g.moveTo(NaN, 10)` or `g.lineTo(NaN, 10)`, the arc started with
  `70 60 l` despite the missing current point (`56g3`).
- In JavaScript pass `[[5, 5], [10, 10], [, 20]]` to `polyline` or
  `polygon`. The [point validator](../../../src/graphics.ts) skips the
  hole. Both calls threw after buffering `5 5 m 10 10 l`, which the arc
  then extended and painted (`fs2l`).

```sh
npm test -- test/graphics.test.ts test/graphics-box-primitives.test.ts test/graphics-identity.test.ts test/raster-stroke.test.ts test/svgrender.test.ts
```

## Painted paths and PDF/UA

For `hdsx`, start with the [tagged drawing example](../../../README.md#tag-drawings-and-mark-decoration).
Check `Warnings` on the reopened file. The example returned zero
`UntaggedContent` warnings. Removing the artifact wrapper from the stroke
produced one. Multiple unmarked objects on that page share the warning.
For `p7se`, [repeat with a fill next to a tagged replacement](2026-12-16-redaction-coverage.md#locate-a-warning-after-application).
The warning names the page even when the replacement itself is marked.
Use separate copies to isolate a fill, a stroke, an image and a glyph.

- The [validator](../../../src/structvalidate.ts) checks painted paths.
  A clip with no fill or stroke does not trigger the rule. Inspect
  `PathEvent.mcid` and `artifact` across a Form invocation in the
  [vector tests](../../../test/untagged-vector.test.ts). Also check
  [a released parent-tree slot](../../../test/struct-element-remove.test.ts).
  An MCID alone cannot establish that the element is reachable.
- Compare [SVG placement](../../../test/svg-embed.test.ts) and
  [barcode symbols](../../../test/barcode.test.ts) with no marking, a
  caller's element, alternate text and an artifact. Verify element count
  and alternate text. A warning count alone cannot distinguish a correctly
  tagged figure from decoration.

### Compare path paints with direct shading

Run the [two-page warning check](../../../README.md#find-pages-with-unmarked-artwork)
for `hdsx`. Then use [`buildSvgPdf`](../../../test/helpers/build-svg-fixtures.ts)
with the default 200-point square. Add a structure tree with a
`Document` child, save and reopen. Count only `UntaggedContent`
warnings for each PDF/UA part. In `ToPixels({ scale: 1 })` inspect
column 15, row 185 counting from the top.

| Page content | RGB | Warnings per part |
|---|---|---:|
| `0 0 30 30 re f` | 0, 0, 0 | 1 |
| `0 0 30 30 re f 30 30 20 20 re S` | 0, 0, 0 | 1 |
| `/Artifact BMC 0 0 30 30 re f EMC` | 0, 0, 0 | 0 |
| `0 0 30 30 re W n` | 255, 255, 255 | 0 |
| `0 0 30 30 re W n /Sh1 sh` | 124, 0, 131 | 0 |

For `Sh1` use a type 2 DeviceRGB shading from `[0 0]` to `[30 0]`
with a type 2 function, domain `[0 1]`, `C0 [1 0 0]`, `C1 [0 0 1]`
and exponent 1. The clip produces a path event with neither paint flag.
The separate `sh` operator paints the gradient and escapes the check
(`2txj`). A pattern painted by a path fill still has a fill event.

Check visibility separately. Draw an unmarked rectangle inside a layer
with `visible: false` on a tagged page. `GetPaths()` returned no visible
path, but both validators reported the page. A [pagination artifact](2026-12-19-interactive-actions-and-stamps.md#verify-page-decoration)
can instead remain visible without contributing a warning.

### Barcode symbols and labels

For PDF417 and Data Matrix, [check row height and margin](2026-12-30-form-data-and-barcodes.md#measure-the-printed-matrix)
before sampling the saved page. An editable [paper barcode field](../../../README.md#add-a-paper-forms-barcode)
uses opposite corners for its rectangle.

For `66f`, run the [two-symbol example](../../../README.md#generate-barcodes-and-qr-codes).
The vector EAN-13 computes `5901234123457`. The QR payload `01234567`
selects numeric mode, version 1 and level M. Its 21 × 21 matrix plus
four quiet modules per edge gives one 29 × 29 image resource on reopening.
At one bit per pixel each row occupies four bytes, including padding.
Check `mask.Decode().length === 116` regardless of the placement width.

Use the [test decoder](../../../test/helpers/decode-barcode.ts) to check
1D module runs independently of PDF drawing. Reject a wrong EAN check
digit. The QR tests also compare known data codewords and read back
the matrix.

For `81g`, compare `decode128(symbol.modules)` with the original input
from [the tracking code example](../../../README.md#encode-control-characters-in-code-128).
Reading `symbol.text` alone checks only the retained caption. For code
selection, compare each group of six run widths with `CODE128_PATTERNS`.
The stop pattern has seven runs.

| Input | What to check before the checksum |
|---|---|
| `'A\tB'` | Start A (103). The tab is the first character exclusive to one set, so this case needs no shift. |
| `'a\tb'` | Start B (104), SHIFT (98) for the tab, then resume B for `b`. |
| `'a\t\nb'` | Two adjacent controls switch to A (101). The final `b` uses SHIFT. |
| `'123456'` | Start C (105), then pairs 12, 34 and 56. |

To verify the check symbol, add the start value to the sum of the
remaining data and control values weighted by their one-based position,
then take the remainder modulo 103. For `'a\tb'` this gives
`(104 + 65 + 2 × 98 + 3 × 73 + 4 × 66) % 103 = 24`. The tracking
code in the README has check value 13. Its values through the check are
`104 76 79 84 98 73 20 18 98 93 99 12 34 56 13`. The two shifts cover
TAB and GS. Fifteen 11-module symbols plus the 13-module stop and
two 10-module margins give 198 modules in the placement rectangle.

Compare `'1234\t'` with `'1234'` (`rlz5`). With the tab the encoder emits
`105 12 101 19 20 73` before the check. It leaves C before the second
pair. Keeping `34` together would save 11 modules. The current width
including margins is 110. Verify width separately from the decoded text.

Round-trip `String.fromCharCode(...Array.from({ length: 128 }, (_, i) => i))`
to include NUL and DEL. Verify that `'\x80'` raises `PdfParseError`.
The decoder shares the pattern table and skips the check symbol.
For a separate pixel-level check, the [XFA fixtures](../../../test/fixtures/barcode-zxing/PROVENANCE.md)
cover the explicit Code 128 sets. They exercise field rendering.

#### Measure barcode modules

For each linear model sum the alternating run widths in `modules`.
Add `quietLeft` and `quietRight` to obtain the default raster width.
The stencil has one row. The placement matrix stretches it to the
available bar height. The label is separate text.

| Generator input | Encoded text | Runs in modules | Quiet left and right | Mask width |
|---|---|---:|---|---:|
| `makeCode128('123456')` | 123456 | 68 | 10, 10 | 88 |
| `makeEan13('590123412345')` | 5901234123457 | 95 | 11, 7 | 113 |
| `makeUpcA('03600029145')` | 036000291452 | 95 | 11, 7 | 113 |
| `makeEan8('9638507')` | 96385074 | 67 | 7, 7 | 81 |

For the numeric QR example above, draw just the code at `[0, 0, 116, 116]`
on a page of that size. Reopen both render modes and read `ToPixels` at
scale 1. Sample the red channel at each module centre, starting at (2, 2)
in raster coordinates and stepping by four pixels. With black ink on
white, a value below 128 identified all 220 dark modules in each mode.
Compare all 841 centres with `makeQr('01234567').dark` padded by four
light modules per side. Raster samples can have intermediate shades.

Run [the fixed version example](../../../README.md#fit-a-qr-code-to-a-label)
with the same data. The version 2 matrix has 25 modules per side and
the mask has 33. At level M, `'a'.repeat(15)` fits this version but
raises `PdfParseError` at version 1. Version 41 raises `TypeError`.
Check dense rectangles as well. A JavaScript array with a hole at index
2 passes the current check and writes `NaN` operands in both modes (`9r9s`).

#### Barcode layer removal

For `l2x9`, start with a blank Letter page. Create a `Draft` layer and
place the [EAN-13 example](../../../README.md#generate-barcodes-and-qr-codes)
at `[50, 650, 180, 60]` with `{ layer, render }`. Call
`doc.OptionalContent.RemoveLayer(layer)`, save and reopen the result.
Repeat with `render: 'vector'` and `render: 'raster'`.

Both modes leave zero paths and zero image placements on the reopened
page. With the default label, `GetText()` returns `5901234123457`.
With `text: false` it returns an empty string. Adding a structure tag
does not put the label inside the layer.

Use local handles for both placement and removal.
See the [two-document check](2026-12-19-layer-removal.md#check-layer-ownership) and the
[hidden QR comparison](2026-12-19-composition-and-navigation.md#check-hidden-artwork-after-import).

#### Barcode structure marking

Before `zdae`, the [placement code](../../../src/barcodeplace.ts) emitted
the label after closing the symbol's marked content. In the README
example, check the second `Figure` after reopening. Its `GetText()`
must include the calculated check digit. The first figure is the status
square. Both vector and raster placements gave `5901234123457` and zero
`UntaggedContent` warnings.

The [barcode tests](../../../test/barcode.test.ts) isolate each placement
on a fresh page under a `Document` element. Run each row with vector
bars and a raster mask. Only Code 128 needs `text: true` in this table.

| Input | Marking | Saved label | Expected structure |
|---|---|---|---|
| EAN-13 `590123412345` | `alt: 'Product'` | `5901234123457` | One new `Figure` with that description |
| UPC-A `03600029145` | `tag` and `alt` | `036000291452` | The supplied figure keeps its own description |
| Code 128 `ABC-123` | `tag` and `alt` | `ABC-123` | The supplied figure contains the label |
| EAN-8 `9638507` | `artifact: true` | `96385074` | Both parts are artifacts, with no figure |
| EAN-13 `590123412345` | Omitted | `5901234123457` | Both parts are unmarked, with one page warning |

Use `visitContent` to compare each glyph with the path or image event.
For a tagged barcode all events must share one MCID. A missing label or
a label marked as decoration could also give zero warnings.

Run the appearance and vector checks from the repository root.

```sh
npm test -- test/ap-font-key.test.ts test/annot-freetext-style.test.ts test/freetext-rich.test.ts test/untagged-vector.test.ts test/structvalidate.test.ts test/struct-element-remove.test.ts test/svg-embed.test.ts test/barcode.test.ts
```

For a fill and a meaningful replacement on the same page, see the
[redaction overlay checks](2026-12-16-redaction-coverage.md#marker-and-overlay-tagging).

## Table layout and pagination

For `49l`, [measure the grid and reopen the printed pages](2026-12-30-table-authoring.md).
Check the heading position after dropping the widest row from a manual
remainder. For a table with figures, compare the image bounds and the
number of printed copies with the logical rows below.

## Tagged table authoring

Run the [two-page table example](../../../README.md#tagged-tables)
for `7efj`. A 78-point area fits three 24-point rows. Start again with
`autoPaginate: true` on the first call and omit the continuation call.
For the untagged control, keep the document's structure tree, omit
`tagged` and `structParent`, and use automatic pagination.

The three copies reopened with these results on 2026-12-19.

| Drawing mode | Pages | Tables under `Document` | `TR` children | Pages with `UntaggedContent` |
|---|---:|---:|---:|---:|
| Manual, reusing `first.struct` | 2 | 1 | 5 | 0 |
| Automatic, tagged | 2 | 1 | 5 | 0 |
| Automatic, untagged | 2 | 0 | 0 | 2 |

1. Inspect the cells on the first and fourth rows. Both rows contain
   two `TH` elements with `Column` scope. Their first cells resolve to
   pages 1 and 2, respectively. Each item name has `Row` scope and each
   quantity is a `TD`. Reprinting a header adds a real row to the tree.
   [Compare the five document rows with each split HTML file](2026-12-19-semantic-figures-and-tables.md#compare-document-and-page-rows).
2. Try `header: false` on a blank corner cell. Check the saved type on
   both pages. Try a [spanning header](#table-spans) and inspect the
   effective spans. Compare the tree with the cells recovered by
   [tagged extraction](../../../src/tablestruct.ts) and check the
   [HTML header scopes](2026-12-19-semantic-figures-and-tables.md#tagged-tables-without-a-page-reference).
3. Give a cell an image with `alt` and check its `Figure` precedes the
   text in the cell's `/K`. With `artifact: true` alone, the image stays
   visible and the cell has no figure. Check the backgrounds and borders
   in separate artifact sequences. A pass with nothing to paint should
   emit no empty sequence.
4. Confirm a fresh empty table produces no `struct` or structure tree.
   Try a parent from another document and a parent without `tagged: true`.
   Both must fail before painting. For manual pagination, compare the
   returned table dictionaries by identity before saving.

[TableTagger](../../../src/tabletag.ts) decides cell roles and continuation.
[The renderer](../../../src/tablerender.ts) binds the content to each page.
Run the [authoring cases](../../../test/table-authoring-tagged.test.ts)
alongside the read-back and pagination checks.

```sh
npm test -- test/table-authoring-tagged.test.ts test/table-tagged.test.ts test/table-rowspan.test.ts test/table-slice-identity.test.ts test/untagged-vector.test.ts
```

### Check a two-row heading

Run [the authored spans example](../../../README.md#read-back-authored-spans)
and read the same saved page with and without `structure: 'off'`.
Both passes recover a 3 × 3 grid with seven cells on this ruled example.
The first cell in the second row has `col === 1` because `Area` continues
from the first row. The last row starts at column 0.

| Check | Default reading | Geometry alone |
|---|---|---|
| Table bounds in points | `[74, 636, 242.004, 698]` from text | `[72, 625, 312, 700]` from rules |
| Headers | `Area`, `Count`, `A` and `B` have column scope. `North` has row scope. | Ordinary cells with no scope |
| HTML | Five `th` elements, two `td` elements | Seven `td` elements |

The [writer](../../../src/tabletag.ts) puts three `TR` children under
one `Table`. Only explicit section elements supply `row.section` on
[read-back](2026-12-18-extraction-fidelity.md#compare-a-tagged-directory-with-its-drawing).
To test the warning separately, keep the same tree and omit both
`tagged` and `structParent` at placement. The grid still prints, but
`UntaggedContent` now names page 1. Neither variant supplies PDF/UA
identification metadata.

### Read back the repeated header

Use the same saved bytes for each row count. The two manual variants
differ only in the `structParent` passed on the second call.

| Continuation | `doc.GetTables()` | With `stitch: false` | With `structure: 'off'` | Each page's `GetTables()` |
|---|---|---|---|---|
| Reuse `first.struct` or paginate automatically | `[5]` | `[3, 2]` | `[4]` | `[[5], [2]]` |
| Pass the enclosing `body` again | `[3, 2]` | `[3, 2]` | `[4]` | `[[3], [2]]` |

For the shared owner, the first page returns the whole tagged table.
The second page can detect the printed grid again. The document's
joined result has two page-local spans with indices 0 and 1. Its
tagged rectangles cover the text. Geometry follows the borders.
Compare [the AutoTag case](2026-12-18-extraction-fidelity.md#cross-page-tables),
where the repeated header is an artifact.

### When only the header fits

Change `bottomMargin` from 642 to 690 in the manual example. That leaves
30 points for a 24-point header and a 24-point body row. Limit the
experiment to three calls on separate pages. Each prints only
`Item Units` and returns four rows, including the header (`x9fv`).
Reopening shows three header rows and no items. At 642 the first
remainder has two rows and the second call finishes. Use the
[progress check](../../../README.md#multi-page-tables) when repeating
the same layout. Automatic pagination can draw a body group below
the margin to make progress.

## Table spans

In the [sales table](../../../README.md#span-table-rows-and-columns), inspect
the first `TR` in the saved structure tree. Region and Sales are column
headers. Region has `rowSpan` 2 and Sales has `colSpan` 2. Change Region to
`rowSpan: 4`. The repeated header ends after row two, so the recorded span
stays at two. A span reduced to one needs no attribute.

Test a break inside a group connected by overlapping spans. Both page and
flow layout move the break before the group. In a fresh 400-point flow
column, two rows of minimum height 240 joined by a span stay together and
overflow. Check the last row's position as well as the extracted text.
A tagged auto-paginated table has one `Table` with a `TR` for each reprinted
header. [Inferring structure from existing pages](2026-12-18-accessible-structure.md)
has separate rules for repeated headers.

### Check a wide cell below a row span

For `lucg.1` create a three-column table with a one-point border.
In the first row put A, B with `rowSpan: 2` and C. In the next
row put D with `colSpan: 2`. Place it at (50, 720) with width 300
and `tagged: true`. Reopen the file and inspect the rectangle
operators in `page.Contents`.

| Cell | Grid columns (zero-based) | Rectangle |
|---|---|---|
| B | 1 | `150 683.2 100 36.8 re` |
| D | 0 and 1 | `50 683.2 200 18.4 re` |

[The grid](../../../src/tablespan.ts) skips occupied starting columns.
It can miss an occupied column inside a wider cell (`7l6p`). The
rectangles overlap for 100 × 18.4 points even though extraction
returns all four labels. As a control, put separate cells on either
side of B. Also [check the row heights and breaks](2026-12-30-table-authoring.md#check-the-grid-and-the-line-breaks)
when a spanning cell contains wrapped text.

## Sample two gradient fills

Run [`gradientSample`](../../../README.md#fill-a-path-with-a-gradient) for
`lqp5`. Use [`decodePng`](../../../test/helpers/decode-png.ts) on the
returned PNG. At scale 1, the 200 × 100 image uses a top-left origin.
The filled rectangles meet at row 50. Sample away from that boundary.

| Pixel (x, y) | RGB | Check |
|---|---|---|
| (0, 25) | 253, 3, 1 | Upper band starts nearly opaque red. |
| (100, 25) | 192, 255, 192 | The middle green stop has 25% opacity over white. |
| (199, 25) | 255, 255, 255 | The blue endpoint fades away. |
| (90, 75) | 248, 0, 7 | Lower band starts near the displaced focus. |
| (100, 75) | 165, 0, 90 | The circle's centre lies partway along the ramp. |
| (119, 75) | 4, 0, 251 | Just inside the rim. |
| (120, 75) | 255, 255, 255 | The outer colour stops at the circle. |

For `lqp5.1` and `lqp5.2` open `pdf` and resolve `/Resources /Pattern`.
Both patterns have `/PatternType 2`. Check the enclosed shading
dictionaries separately.

| Shading | `/ShadingType` | `/Coords` | `/Extend` |
|---|---:|---|---|
| Axial | 2 | `[0 0 200 0]` | `[true true]` |
| Radial | 3 | `[90 25 0 100 25 20]` | `[false false]` |

The radial focus uses the supplied `fx` and inherits `cy` for `fy`.
For a separate full-page rectangle with `cx: 100, cy: 50, r: 40`,
try `fx: 140` and `fx: 160`. Both produce the inner circle
`[139.96 50 0]`. A zero radius, coincident axial endpoints or a single
stop yields a solid fill without a pattern.

### Compare colour and alpha stops

For `lqp5.3`, use an opaque linear ramp across the same 200-point
width. Compare [the stop functions](../../../test/gradient.test.ts)
with the reopened PDF and the RGB at row 50.

| Colours and offsets | Function | Sample |
|---|---|---|
| Red 0, blue 1 | Type 2 | At x = 100, `[127, 0, 128]` |
| Red 0.25, blue 0.75 | Type 3 with bounds `[0.25, 0.75]` | Pure red at x = 49 and pure blue at 150 |
| Red 0 and 0.5, blue 0.5 and 1 | Type 3 with one bound `[0.5]` | Pure red at x = 99 and pure blue at 100 |
| Red 0, green 0.8, blue 0.3 | Type 3 with one bound `[0.8]` | `[1, 254, 0]` at x = 159 and pure blue at 160 |

The last offset advances to 0.8. The original stop order determines
the two sides of the discontinuity. With both stops at opacity 0.5,
the first example instead gives `[191, 128, 191]` at x = 100. Inspect
`ca` alone for a uniform translucent fill and `CA` alone for a stroke.

For `lqp5.4`, return to the upper band of `gradientSample`. Resolve
the `gs` resource and follow `/SMask /G` to its transparency group.
Check `/S /Luminosity` on the mask, both alpha constants at 1 and the
group box `[0 0 200 100]`. The group's gray ramp and the RGB ramp
share coordinates, `/Bounds [0.5]` and `/Encode [0 1 0 1]`.
The untransformed example gives an identity group matrix. Repeat
[with a transform](../../../test/graphics-gradient-render.test.ts)
to check the inverse matrix keeps the two ramps aligned.

For a mask lifetime check, fill the upper half with an axial ramp
from transparent red to opaque blue. Paint solid green below it.
Restoring state between fills gives `[0, 255, 0]` at (100, 75).
Deferring `restore()` until after the second fill gives
`[127, 255, 127]`. Compare the [stroke case](#check-the-stroke-after-a-fade).

### Check gradient inputs

Use a fresh document for each case. Compare saved bytes before and
after a rejected setter. [Builder tests](../../../test/graphics.test.ts)
exercise empty stop lists and invalid values. The mask conflict has
a [separate allocation check](#check-resources-after-a-mask-conflict).

- **Finite offsets outside the domain (`ycuc`).** Set three offsets to
  `[0, 1.2, 1.6]` or `[-0.7, -0.5, 1]`. The writer emits `/Bounds [1.2]`
  or `/Bounds [-0.5]` for `/Domain [0 1]`. Keep offsets within the domain.
- **Sparse arrays (`5cv3`).** In JavaScript, try `color: [1, , 0]` or
  `extend: Array(2)` with the two-stop linear example. The setter and
  `apply()` accept these values. `Save()` throws `TypeError` when it
  encounters the missing element. Supply all three RGB components
  and both booleans when specifying `extend`.

## Gradient strokes

For `menf`, run the [two-pass example](../../../README.md#draw-a-gradient-stroke)
and reopen the saved bytes. Render page one with `ToImage()` at the
default scale and read the PNG with [decodePng](../../../test/helpers/decode-png.ts).
These pixel positions use the top-left origin of the 612 × 792 image.

| Sample | Red at x = 88 | Red at x = 296 |
|---|---|---|
| Interior fill, y = 152 | 16 | 214 |
| Outer half of the top stroke, y = 110 | 213 | 15 |
| White margin, y = 106 | 255 | 255 |

The two rows of paint should fade in opposite directions. At y = 112
the stroke overlaps the fill. Both red values were 13 there, so that
row alone cannot show whether the stroke mask worked.

- Check [stroke rendering](../../../test/graphics-gradient-render.test.ts)
  on a horizontal line and a radial circle. Inspect the centre of the
  circle and pixels outside the line for accidental fills.
- Inspect [the emitted operators](../../../test/graphics.test.ts). Stroke
  patterns use `CS` and `SCN`. A constant translucent stroke sets `CA`
  alone. A varying gradient installs a luminosity mask affecting both
  paints. Selecting the opposite varying gradient before painting must
  throw `UnsupportedFeatureError`.
- A paint consumes the path and releases the builder's mask check.
  `restore()` restores the actual graphics state. Use both when repeating
  the outline with a different mask. Compare the [builder](../../../src/graphics.ts)
  and [resource registration](../../../src/pagecontent.ts) if the next
  shape inherits an earlier fade.

```sh
npm test -- test/gradient.test.ts test/graphics.test.ts test/graphics-gradient-render.test.ts test/graphics-identity.test.ts test/tiling-pattern.test.ts
```

For an opaque stroke on a reusable template, [compare the two
wordmark sizes](2026-12-18-page-rendering.md#compare-a-wordmark-at-two-sizes).
The underline uses a path clip and the SVG lettering uses a glyph clip.

### Check the stroke after a fade

On a fresh Letter page, set the line width to 8. Call `save()`, then
select a linear black stroke from x = 72 to 312 with opacity increasing
from 0.1 to 1. Stroke a horizontal line between those endpoints at
y = 650. Set `setStrokeColor([0, 0, 0])` and draw another line at y = 600.
Vary the position of `restore()` and compare the red channel after
reopening, at the same scale as above.

| State restored | First line, row 142 at x = 88 and 296 | Second line, row 192 at x = 88 and 296 |
|---|---|---|
| Between the lines | 213 and 15 | 0 and 0 |
| After both lines | 213 and 15 | 213 and 15 |

Replacing the solid black with a second gradient with two opaque black
stops gives the same readings. The previous mask remains active until
the graphics state changes. The [line chart](2026-12-19-reflow-figures.md#check-a-line-chart-on-a-layer)
checks that the varying opacity also reaches a cropped PNG.

### Check resources after a mask conflict

The [graphics tests](../../../test/graphics.test.ts) compare saved bytes
after a validation error. Check a mask conflict separately (`mgq9`).

1. Use the [line chart's stops](../../../README.md#export-a-line-chart-on-a-layer)
   on a fresh Letter page. Set a linear fill gradient from x = 72 to 312
   and inspect the page's `/Resources /Pattern`. It contains `P0`.
2. Before painting, try three stroke gradients with the same stops,
   using x = 350, 380 and 420 as their endpoints. Each call throws
   `UnsupportedFeatureError`. Each also registers another colour pattern.
3. Fill the rectangle at (72, 600) with size 240 × 80, call `apply()`,
   save and reopen. Only `P0` paints, but `P1`, `P2` and `P3` remain in
   the dictionary. Reverse fill and stroke throughout for the same result.

The [builder](../../../src/graphics.ts) registers the colour pattern
before checking the pending mask. For independent fades use [two
separate paints](../../../README.md#draw-a-gradient-stroke) from the start.

## Tiling patterns

The [hatch and dots example](../../../README.md#fill-and-stroke-with-tiling-patterns)
uses one page `apply()`. Reopen the result and check for three `Pattern`
entries. The hatch and both sets of dots carry their own colours.
Compare the two dot streams and check the page uses the red dots for
a fill (`scn`) and the green dots for a stroke (`SCN`).

For comparison, make just one dot tile with `{ uncolored: true }`.
Omit the colour setter inside the callback and supply the RGB triples
as the second argument to `setFillPattern` and `setStrokePattern`.
Both operations should now reference the same tile. Check that the
uncoloured callback rejects a colour setter.

For `sudz`, inspect the colour-space operand as well as the RGB numbers.
[The writer](../../../src/graphics.ts) emits `/Pattern /DeviceRGB cs`
or `CS`. [The existing test](../../../test/tiling-pattern.test.ts)
checks that literal fill sequence. A named colour space such as
`/PatRGB [/Pattern /DeviceRGB]` would let the stream select `/PatRGB cs`
or `/PatRGB CS`. Use a [separately built PDF](2026-12-18-page-rendering.md#tile-colour-and-opacity)
to test the reader. Both previews can lose the colour even with that
resource present (`tw9i`).

### Check tile resources

For `lucg.2` create an 8 × 6 coloured tile containing a 4 × 4
rectangle. Use `{ xStep: 12, yStep: 10, x: 3, y: 7, rotation: 90 }`.
Inspect the pattern stream. Expect `/BBox [0 0 8 6]`, steps 12 and 10
and a matrix approximately `[0 1 -1 0 3 7]`. Fill and stroke with the
same handle on a page. Check for one pattern reference reused by both
operators. Tile-local resources belong to the pattern.

Use a fresh document for each negative case. Check the object count
as well as the saved bytes.

- **Ownership (`zxqd`).** A first pattern allocated in `Document.New()`
  can have reference `3 0 R`. On a new Letter document that reference
  resolved to its page. A pattern handle cannot be transferred safely.
- **Shape-only callbacks (`19g1`).** A direct colour setter throws in
  an uncoloured callback. A nested `setFillPattern` with a coloured
  handle can still emit `/Pattern cs` and `/P0 scn` inside the tile.
- **RGB validation (`yos1`).** Select an uncoloured tile with
  `[1, , 0]` in JavaScript. After filling and reopening, inspect
  `1 NaN 0 /P0 scn`. A value of `[1, 7, 0]` throws but leaves a page
  pattern entry even without calling `apply()`. Repeat for stroke.
- **Callback failure (`a22n`).** On a fresh Letter document, call
  `setOpacity(0.5)` then `setFillColor([1, 0, 0])` inside an uncoloured
  tile. The setter throws. The internal object count grew from three
  to four while both saved files were 356 bytes.

## Template placement

In the [badge example](../../../README.md#place-a-reusable-template) compare
the two pages' `XObject` references. Both point to the same form. Containing
160 × 40 inside `[40, 700, 200, 80]` gives `1.25 0 0 1.25 40 715 cm`.
The first placement has a `Figure` with alt text “Review copy”. The second
is an artifact at half opacity. Accessing `badge.page` after placement must
throw. Create a second template to test a different drawing.

For `lucg.3` repeat the first placement with `rotation: 90`. The
matrix becomes `0 1.25 -1.25 0 25 700 cm`. With the default stretch
fit it becomes `0 1.25 -2 0 40 700 cm`. The 15-point centring offset
turns with the artwork. Use a fresh template for each rejection test.

In JavaScript, a 20 × 20 template with text and a placement rectangle
`[, 0, 20, 20]` produced `NaN 0 0 1 NaN 0 cm` and froze the template
(`crdp`). Validate all coordinates before placement. Also compare
[placements across documents](#check-two-placements-of-one-svg) (`0z9c`).
A page reference retained before freezing can still accept edits.
The original content stays in the form. A subsequent placement detects
a changed content length and throws.

## A tagged contents page and its print copy

For `1gg0`, start with the [ten-page reading copy](../../../README.md#continue-a-tagged-table-of-contents).
Before saving, add [chart.svg](../../../test/fixtures/svg-input/chart.svg)
to page 3 at `[36, 430, 240, 160]` with `fit: 'meet'`. Both `skipped` and
`rasterized` were empty. Save, reopen and check the following.

| Issues | Check | Evidence |
|---|---|---|
| `1gg0.1`, `1gg0.14` | Each 16 pt box holds one 14 pt row. Both calls return `drawn: 1` and `endY: 682`. The second has no remainder. Check `behind` against pre-existing content in the stream. | [Layout](../../../test/toc.test.ts), [order](../../../test/toc-inherited-options.test.ts) |
| `1gg0.5`, `1gg0.16` | Under the root TOC, the first TOCI has a Reference and a nested TOC. Follow the latter to the second TOCI. Each page has one link. Check targets 3 and 4 and the leader's artifact marking. | [Structure and continuation](../../../test/tocstruct.test.ts) |
| `1gg0.4`, `1gg0.15` | Check separate rules under title, dots and number. For a list, compare the marker and body backgrounds and an item override. | [TOC decoration](../../../test/toc-decoration.test.ts), [list decoration](../../../test/flow-decoration.test.ts) |
| `1gg0.2`, `1gg0.6` | Pass the saved source to `printBooklet`. Check the first signature, short final signature and full padding separately. | [Sheet order and placement](2026-12-19-proof-sheets-and-text.md#booklet-signatures) |

Two [TOC options](../../../src/toc.ts) checks explain why a successful
save alone cannot verify a title.

- Use `Ω` with the default Helvetica and Liberation Sans as a fallback.
  `AddTextBlock` retains the letter. `AddTOC` drops it. Without a fallback,
  `onUndrawable` reports it for the block only (`z5v7`). Select a covering
  font directly on the row.
- With a 65 pt box, 10 pt Helvetica, `leading: 12` and `leader: 'none'`,
  `ABCDEFGHIJKLMNOPQRST` runs into the label even with `breakAnywhere: true`.
  `rotate: 30` also leaves the row horizontal (`4e1s`). Check
  `rowBlockOptions`, `rowMeasure` and `rowStampOptions` together.

## SVG import coverage

Run `npm test -- test/svg`. The [input fixtures](../../../test/fixtures/svg-input/PROVENANCE.md)
pair readable and optimized SVG and supply independent images for a chart
and an icon. Compare the reopened page with its reference alongside the
import report. The [showcase cover](../../../examples/feature-showcase/cover.ts)
uses direct placement. For several pages, [reuse a template](#reusing-svg-artwork).

| Issues | What to compare |
|---|---|
| `1gg0.3`, `1gg0.13` | [Viewport fitting](../../../test/svg-embed.test.ts) and [input pixels](../../../test/svg-input-fixtures.test.ts) for paths, transforms and arcs. |
| `1gg0.7`, `1gg0.17`, `1gg0.18`, `1gg0.19` | [Gradient stops, varying opacity and radial repeats](../../../test/svg-gradient-render.test.ts) versus [pattern tiles](../../../test/svg-pattern-render.test.ts). Inspect the soft mask as well as the colour shading. |
| `1gg0.8`, `1gg0.20`, `1gg0.24`, `1gg0.25` | Check [text and span metrics](../../../test/svg-text.test.ts), [path alignment](../../../test/svg-textpath-render.test.ts) and [stretched outlines](../../../test/svg-textstretch.test.ts). Compare text extraction with painted contours. |
| `1gg0.9`, `1gg0.21`, `1gg0.22` | Test [image resolution](../../../test/svg-image.test.ts) with supplied bytes and a declined href. Inspect [nested SVG](../../../test/svg-embed-image.test.ts) with its own viewport and IDs. |
| `1gg0.10`, `1gg0.10.1`, `1gg0.10.2`, `1gg0.12` | Compare [mask coverage](../../../test/svg-mask-render.test.ts), [marker direction](../../../test/svg-marker-render.test.ts) and [opacity over overlapping children](../../../test/svg-opacity-render.test.ts). |
| `1gg0.10.3` through `1gg0.10.7` | Compare [filter images](#svg-filter-resolution), [vector cases](../../../test/svg-filter-fast.test.ts), [paint inputs](../../../test/svg-filter-paint.test.ts) and [nested filters](../../../test/svg-filter-render.test.ts). Check whether text remains searchable. |
| `1gg0.11`, `1gg0.23` | Apply and [cancel a clip](../../../test/svg-draw.test.ts) through the [CSS cascade](../../../test/svg-css.test.ts). Check transformed clips against the [reference renders](../../../test/svg-golden.test.ts). |

## Reusing SVG artwork

Issue `4p2w` closed without adding an SVG-specific handle. Each
[direct import](../../../src/svgembed.ts) builds a form and reports
skipped and rasterized elements. The [repeated logo](../../../README.md#reuse-an-svg-on-several-pages)
imports the SVG on a template page before either placement.

1. Save without optimization and inspect each destination page's
   `/Resources /XObject`. Both placements must refer to the same indirect
   form. Matching resource names alone cannot prove sharing.
2. Follow that form's resources to the SVG form. The simple example has
   **two** Form XObjects in total, one wrapper and one SVG. A template
   containing plain text alone can have just one. More complex SVGs can
   introduce additional forms.
3. Render both Letter pages at the same scale. In this example the
   images should match. Try a second size with `fit: 'contain'` and check
   the proportions. Place tags or artifact flags on the destination page.
4. Repeat with 15 Letter pages and the same logo at `[460, 720, 96, 32]`.
   Compare direct imports with one template. Keep `artifact: true` on
   each placement. Save and reopen before and after the isolated pass
   `doc.Optimize({ dedup: true, fonts: false, dr: false, compress: false })`.

On 2026-12-25, counting distinct page-level XObject references and then
all reachable Form streams gave these results.

| Method | Imports | Page references before → after | Forms before → after | `dedup.merged` |
|---|---:|---:|---:|---:|
| Direct | 15 | 15 → 1 | 15 → 1 | 28 |
| Template | 1 | 1 → 1 | 2 → 2 | 14 |

`dedup.merged` counts streams, including identical page content. It
cannot tell you how many times the importer ran or how many Forms remain.

See [template placement tests](../../../test/template-place.test.ts),
[SVG import tests](../../../test/svg-embed.test.ts) and the [showcase wordmark](../../../examples/feature-showcase/furniture.ts).
For gradient lettering, check [the rendered text](2026-12-18-page-rendering.md#pattern-fills-on-text)
as well as the import report.

### Check two placements of one SVG

Use the [logo example](../../../README.md#reuse-an-svg-on-several-pages)
with `doc.Lang = 'en-US'` and `doc.CreateStructTree().Append('Document')`
before placement. Keep `{ artifact: true }` on page 1. Reopen after
each choice for page 2. Compare the resolved page XObject references,
the structure under `Document` and the pages with `UntaggedContent`.

| Page 2 options | Structure added | Warning pages |
|---|---|---|
| `{ artifact: true }` | None | None |
| `{ alt: 'Review mark' }` | One `Figure` on page 2 with that alternative text | None |
| `{}` | None | 2 |

Both pages point to the same template Form in every run. Compare the
object numbers across pages because resource names are local. At scale
1 the centre of each circle reads RGBA `[40, 88, 140, 255]`. The page
stream wraps the placement in `/Artifact BMC` or a `/Figure` marked
sequence with an MCID, or leaves the placement unmarked.

Keep the template in its creating document. In a separate check, using
`[0, 0, 96, 32]` on a different document's 96 × 32 page returned
normally. The saved destination had empty contents and an unresolved
Form reference. The centre was white (`0z9c`).

### SVG filter resolution

The `4p2w` decision on 2026-08-06 compared `parseXml` with a full
`AddSVGObject` call on a blank page over 20 runs per
[fixture](../../../test/fixtures/svg-input). These historical timings
explain the scope of the decision. They are workload-specific.

| Input | XML parse | Full import | Reported parse share |
|---|---:|---:|---:|
| `chart.svg` | 0.07 ms | 0.97 ms | 7% |
| `icon.svg` | 0.01 ms | 0.37 ms | 2% |
| `showcase.min.svg` | 0.06 ms | 1.34 ms | 4% |
| `showcase.svg` | 0.13 ms | 1.06 ms | 13% |

Caching just the parsed tree would still require drawing and allocating
resources on every call. The [importer](../../../src/svgembed.ts) supplies
document-specific font, stream, image and raster handlers to `drawSvg`.
It also computes `deviceScale` from the placement matrix before drawing.
A template shares the completed drawing, including any filter bitmaps.

To reproduce the [size comparison](../../../README.md#size-filtered-svg-artwork),
use `SHIFT_RASTER` from the [filter tests](../../../test/svg-filter-render.test.ts).
The second zero offset keeps the filter on the raster path. A single
offset can stay vector. Check `rasterized` contains `'filter'` first.

On two fresh Letter pages, place the square at 100 and 200 points with
default `filterScale`. After saving and reopening, follow each page's
`/Resources /XObject` through the Forms to the image. On 2026-12-19 the
stored image dimensions were as follows.

| Import strategy | 100 pt placement | 200 pt placement |
|---|---:|---:|
| Two direct imports | 200 × 200 px | 400 × 400 px |
| Two direct imports followed by `Optimize({ dedup: true })` | 200 × 200 px | 400 × 400 px |
| One 100 × 100 pt template placed twice | 200 × 200 px | 200 × 200 px |

On 2026-12-25 the same 100 pt template with `filterScale: 4` stored a
400 × 400 px image and matching soft mask for both placements. As a
control, two direct imports at 100 pt and the default scale shared one
Form after the isolated pass above. At 100 and 200 pt they retained two
Forms, each with its own image and mask. Check `/Width` and `/Height` on
the image itself and follow `/SMask` separately.

Profile the full drawing step on the target workload before revisiting
an SVG-specific handle. Include filtered input at two scales and compare
the image resources as well as file size.

```sh
npm test -- test/svg-embed.test.ts test/svg-filter-render.test.ts test/svg-filter-fast.test.ts test/template-place.test.ts
```

## Catalog actions

The [opening example](../../../README.md#set-document-open-behaviour-and-document-level-javascript)
first reports `dest`. A GoTo action targeting the same page reopens as
`action`. Replacing `init` leaves one script, `var total = 10;`. Removing
the opening action leaves the named script available. Removing `init`
twice returns `true` then `false`.

### Check the three catalog entries

For `lucg.4` start with one Letter page. Set an opening destination
for page 1, add scripts named `z` then `a` and use
`SetDocumentActions({ WP: 'var p = 1;' })`. Save and reopen after
each row. Inspect the entries without executing the scripts.

| Change | Opening entry | Named scripts | Before print |
|---|---|---|---|
| Initial setup | `dest` with `Fit` | `a` then `z` | `var p = 1;` |
| `SetOpenAction({ type: 'goto', page: 1 })` and remove both names | `action` with `goto` and `Fit` | Empty | `var p = 1;` |

Compare `kind` as well as the page number. A GoTo action has `/S`
and `/D`. A bare destination or a supported destination wrapper
with only `/D` takes the destination path. See [the catalog reader](../../../src/docaction.ts)
and [stream script cases](../../../test/docjs.test.ts).

### Check event and conversion behaviour

For `w7ma.1`, run `npm test -- test/document-actions.test.ts test/docaction.test.ts test/docjs.test.ts test/sanitize.test.ts`.
The [event example](../../../README.md#set-document-event-actions)
deletes WS while retaining DS and WP. The [fixture](../../../test/helpers/build-document-actions.ts)
uses a stream for WC and shares the indirect dictionary with another
catalog entry. Inspect that entry after a change. Check `Sanitize()`
on an independent copy. Five event bindings contribute one dictionary
to `actions.additionalActions`. [Repeat with two page links](2026-12-30-hidden-data.md#compare-the-category-switches)
to see which actions survive long enough for the action pass to count.

For each conversion below, start with a fresh one-page document. Call
`SetOpenAction({ type: 'javascript', script: 'var x = 1;' })` and
`SetJavaScript('hello', 'var y = 2;')`. Bind distinct scripts to WC,
WS, DS, WP and DP with `SetDocumentActions`. Apply one operation with
default options, save and reopen. Read all three getters without running
the scripts. These [catalog checks](../../../README.md#check-scripts-after-conversion)
were repeated on 2026-12-22. They measure script retention only.

| Operation | `GetOpenAction()` | `GetJavaScripts()` | `GetDocumentActions()` |
|---|---|---|---|
| Save only | JavaScript action | `hello` retained | All five |
| `Sanitize()` | `undefined` | Empty | `{}` |
| `ConvertToPdfA('1b')`, `'2b'` or `'3b'` | `undefined` | Empty | `{}` |
| `ConvertToPdfA('4')`, `'4e'` or `'4f'` | JavaScript action | `hello` retained | `{}` |
| `ConvertToPdfX('3')` or `'4'` | `undefined` | `hello` retained | `{}` |

For the font used in a drawing, see [font sourcing verification](2026-12-18-font-sourcing.md).
