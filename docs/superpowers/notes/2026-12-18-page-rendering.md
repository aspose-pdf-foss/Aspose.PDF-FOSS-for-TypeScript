# Page rendering verification

Epic `4gtd` covers the PDF graphics state, shading evaluation and output
colour modes. Use [the same page](../../../README.md#check-text-shading-and-overprint)
with the built-in renderer for these checks. A custom raster backend
receives the whole PDF and can make different rendering decisions.
For a Type 3 or embedded Type 1 font, [compare advances with painted glyphs](2026-12-17-legacy-fonts-and-functions.md#compare-advances-with-painted-glyphs).
For a solid gradient, [sample both calculator branches](2026-12-17-legacy-fonts-and-functions.md#compare-calculator-results)
before checking the shading geometry.
For hidden layers, [compare the text advance and path clip](2027-01-01-optional-content.md#compare-painting-and-extraction)
with the same page after flattening. A later visible mark can move.

## Compare page coordinates and pixels

For `3sh.1` and `3sh.2`, start with the [rotated label](../../../README.md#match-svg-and-png-page-bounds).
Open the saved PDF once. Run both outputs on the same page. The shared
[interpreter](../../../src/pagerender.ts) sends painting operations to
the [SVG](../../../src/svgrender.ts) or [raster](../../../src/raster.ts)
renderer. A PNG preview does not require serialising an SVG.

For a [sharp join](2026-12-18-authoring.md#draw-and-reopen-four-shapes),
compare the same chevron with miter limits 2 and 10. The PDF operators
and raster tips differ. SVG omits the limit in both cases (`xp9c`).

At `194e4a79` the crop SVG had a 140 × 200 viewBox and a `Proof`
text transform of `matrix(0 1 -1 0 90 20)`. On the media box the
viewport became 160 × 240 and the translation became 100, 40.
At width 280 the crop PNG was 280 × 400 and the media PNG 280 × 420.
With both dimensions set to 280 × 300, both pages filled that size.
Read pixels from the top left at byte offset `y * stride + 4 * x`.

| Raster task | Check |
|---|---|
| `3sh.2.1` | Compare [interpreter events](../../../test/pagerender.test.ts) with the [SVG elements](../../../test/svgrender.test.ts). Trace the path, transform and active clip through save and restore. |
| `3sh.2.2` | In the [fill tests](../../../test/raster.test.ts), the red rectangle at PDF (20, 20) on a 200-point page covers pixel (50, 150). Look for partial coverage on a diagonal and check each winding rule. |
| `3sh.2.3` | Check [stroke caps and joins](../../../test/raster-stroke.test.ts), the gaps between dashes and the device width of a hairline under unequal scales. |
| `3sh.2.4` | Check [nested clips](../../../test/raster-clip.test.ts) at a point in the intersection and another inside just one path. Sample the hole in the even-odd ring. |
| `3sh.2.5` | Use the [four-colour image](../../../test/raster-image.test.ts) to distinguish a vertical flip from a rotation. In SVG, inspect the transform and the embedded image data separately. |
| `3sh.2.6` | For the [embedded TrueType box](../../../test/raster-text.test.ts), expect red at (100, 115) and white at (30, 30). Test the reversed inner contour on the second font. |
| `3sh.2.7` | Exercise the [CFF charstrings](../../../test/cff.test.ts) and check the rendered `/FontFile3` glyph in the text tests. |

## Measure a contact sheet

For `kcap.2` open two 300 × 300 pages filled red and blue in that order.
Run [`proofSheet`](../../../README.md#make-a-contact-sheet) and
[decode its PNG](../../../test/helpers/decode-png.ts). The two columns
are 64 pixels wide even though each thumbnail is only 48 pixels wide.
The caption takes another 20 pixels below each image. The 4-pixel
margins give a 140 × 148 canvas.

| Sample from the top left | Expected RGB | Reason |
|---|---|---|
| (0, 0) | 240, 240, 240 | Outer margin |
| (16, 16) and (16, 88) | 0, 0, 255 | Two copies of page 2 |
| (84, 16) | 255, 0, 0 | Page 1 |
| (84, 88) | 240, 240, 240 | Empty cell |

On page 2 add a green square annotation with `rect: [60, 60, 240, 240]`
and `fill: [0, 1, 0]`. Pixels (36, 28) and (36, 100) stay blue with
the example's `annotations: false`. Omit the option and both turn green.

Give page 2 a label starting at `startIndex: 1`. Compare its two
caption rows with the same page labelled `List`, then `付録-42`.
The latter matches the number fallback. The [contact sheet tests](../../../test/contact-sheet.test.ts)
also check the rotated crop and a larger thumbnail.

Reopen the original bytes with `LoadLimits.defaults.with({ maxCanvasPixels: 20719 })`
as the `limits` option. Expect `ResourceLimitError` with `reached` equal
to 20,720. At 20,720 the sheet fits. Repeats and the unused last cell
both consume space. For separate monochrome previews, [check the
thumbnail samples](2026-12-18-raster-output.md#follow-the-diffusion-across-rows).

## Check the bundled outlines

For non-embedded fonts, [compare render font sources](2026-12-30-font-management.md#compare-render-font-sources)
on the same page. Include an unregistered baseline. A substitute can
change the raster while leaving SVG text and PDF advances unchanged.

For `3sh.3`, use the [unembedded font fixture](../../../test/raster-std14.test.ts)
with a 200 × 100 page, 60-point text at (20, 25), no explicit encoding
and no registered render fonts. Render at scale 1. Count pixels where
each RGB channel is below 100. The following counts used `194e4a79`
and a capital H in all twelve Latin faces.

| Family | Regular | Bold | Italic or oblique | Bold italic or oblique |
|---|---:|---:|---:|---:|
| Helvetica | 525 | 823 | 548 | 809 |
| Times | 502 | 844 | 531 | 792 |
| Courier | 470 | 772 | 496 | 735 |

For Symbol code `61` hex the count was 427. For ZapfDingbats code
`21` hex it was 350. Visible ink alone cannot identify the character.
Check the interior of a glyph, the advance and the extracted Unicode
separately. For these two bytes, `GetText()` returned `a` and `!`
respectively (`lh8y`). Ordinary SVG text also uses the decoded string
and depends on the viewer's available fonts.

The [14 source fonts](../../../fonts/SOURCES.md) total 4,421,424 bytes.
The deflated payloads total 2,441,016 bytes before base64 encoding.
The generated TypeScript file occupies 3,255,346 bytes. These figures
measure the data in the checkout, before npm archive compression.

## Compare native gradients

For `PageGraphics` fills, [sample two gradient fills](2026-12-18-authoring.md#sample-two-gradient-fills)
and inspect the saved shading patterns and luminosity mask. The SVG
checks here exercise a separate output path.

For `3sh.4` and `3sh.5`, open the 200 × 200 pages in the
[fixture builders](../../../test/helpers/build-svg-fixtures.ts).
Compare `ToPixels()` with [decoded PNG samples](../../../test/helpers/decode-png.ts)
from `ToImage()`. On each of the first five pages below the two
raster paths matched at every pixel. Coordinates are zero-based
and all samples here had alpha 255.

For the SVG column, encode `page.ToSvg()` with `TextEncoder` and place
it on a new 200 × 200 page with `AddSVGObject(bytes, [0, 0, 200, 200])`.
Sample that page with `ToPixels()`. The SVG entry from `ToSvgBundle()`
matched the standalone markup for each of these inputs. This comparison
uses the library's SVG importer. It does not test a browser.

| Fixture and point | Direct raster RGB | After SVG placement | What to inspect |
|---|---|---|---|
| `axialShadingPdf`, (100, 100) | 127, 0, 128 | 127, 0, 129 | Midpoint of the red-to-blue ramp. Allow rounding. |
| `axialShadingClippedPdf`, (6, 100) | 255, 255, 255 | 255, 255, 255 | The explicit path clip starts at x = 50. |
| `shadingPatternPdf`, (191, 100) | 255, 255, 255 | 255, 255, 255 | The pattern fills a 100-point square. Check the sides of the square too. |
| `bboxShadingPdf`, (6, 100) | 255, 255, 255 | 247, 0, 8 | The SVG clip omits the shading's own `/BBox` (`6ecy`). |
| `radialShadingPdf`, (191, 100) | 255, 255, 255 | 0, 0, 255 | The radius is 80. The SVG extends blue beyond the rim despite `/Extend [false false]` (`w1l4`). |
| Axial with half opacity, (100, 100) | 191, 128, 191 | 127, 0, 129 | The SVG rectangle lacks the nonstroking opacity (`z2z7`). |

For the last row add `/ExtGState << /G << /ca 0.5 >> >>` to the axial
page resources and paint `q /G gs /Sh0 sh Q`. Inspect the SVG rectangle
and gradient definition before placing the SVG.

In [the shading tests](../../../test/raster-shading.test.ts), compare
direct `sh` with `scn` pattern paint. At x = 54 and 146 on row 100 the
pattern measured (243, 0, 12) and (9, 0, 246). The axial shading with
an explicit path clip measured (185, 0, 70) and (68, 0, 187). The
pattern's axis spans only the square. For `SCN` check the
[stroke outline](#patterned-stroke-clips) as well.

```sh
npm test -- test/pagerender.test.ts test/svgrender.test.ts test/raster.test.ts test/raster-stroke.test.ts test/raster-clip.test.ts test/raster-image.test.ts
npm test -- test/raster-text.test.ts test/cff.test.ts test/raster-std14.test.ts test/raster-shading.test.ts
```

## Annotation and widget previews

For `57b`, run the [preview example](../../../README.md#preview-annotations-and-widgets)
with the built-in renderer. At one pixel per point on Letter paper the
square covers pixel (72, 132) measured from the top left. The default
PNG has opaque red there. With `annotations: false` it has opaque white.
Only the default SVG contains the red fill and the field text `Checked`.
The example also samples the same point in [raw RGBA](../../../README.md#read-pixels-from-a-rendered-page).
At scale 1, use byte offset `132 * stride + 72 * 4`. Both renders have
alpha 255 because the default backdrop is opaque white.

For a fallback check, make three copies of the square before saving.
Change its annotation dictionary as shown, reopen each PDF and sample
the same pixel. Flatten only after checking the preview. On 2026-12-25
the results for a page containing just that square were as follows.

| Square dictionary | Pixel | Red fill in SVG | `page.FlattenAnnotations()` |
|---|---|---|---:|
| Omit `/AP` | Red | Yes | 1 |
| `/AP null` | White | No | 0 |
| `/AP << >>` | White | No | 0 |

The [resolver](../../../src/annotappearance.ts) currently tests for the
key before drawing a fallback. Track the explicit null case in `xou4`.
Keep the empty dictionary as a control for an unusable appearance.

The [rendering tests](../../../test/annotrender.test.ts) exercise stored
normal appearances on a 200 pt high page. Check these independently.

- A stamp at `[10, 20, 110, 60]` paints blue at (50, 160). The appearance
  with a 2× matrix occupies SVG coordinates (0, 60) to (100, 100).
- A widget's `/AS /On` selects the green normal state. Popup, Hidden
  and NoView annotations leave the page unchanged.
- A broken appearance can be skipped while a later stamp still paints.
  Check that rendering leaves the document unchanged. For missing
  appearances and popup removal, see the [flattening checks](2026-12-19-form-removal-and-flattening.md#text-markup-and-popup-windows).

```sh
npm test -- test/annotrender.test.ts test/flatten-annotations.test.ts
```

## Text paint and clipping

- **`4gtd.1`** Compare modes 0–3 in [the paint tests](../../../test/text-render-mode.test.ts).
  Sample inside a thick letter stem and at its edge. The centre of an O
  can stay white for both fill and stroke. Repeat with a doubled CTM to
  check stroke width. Follow an invisible word with a visible one and
  verify the advance. Check `GetText()` separately. Include a Type 3 font
  because its procedure bypasses the normal glyph painter.
- **`4gtd.2`** Use [two disjoint shows](../../../test/text-clip-mode.test.ts)
  between one `BT` and `ET`. A later rectangle must be visible through
  both words. Leave some letters outside the rectangle to distinguish
  mode 4 from 7. Check the original clip after `Q` and the mode after a
  second `BT`. In SVG inspect the children of one `clipPath`. If no
  outline is available the raster clip stays unchanged.

[The interpreter](../../../src/pagerender.ts) accumulates runs until `ET`.
[Raster](../../../src/raster.ts) intersects one mask with the existing clip.
[SVG](../../../src/svgrender.ts) uses the viewer's text shapes. For HTML
compare [the backdrops](2026-12-18-html-export.md#check-the-backdrops)
separately from selectable text.

### Compare text strokes and clips

Use [buildSvgPdf](../../../test/helpers/build-svg-fixtures.ts) with a
180 × 120 MediaBox starting at the origin and a Type 1 Helvetica resource
named `F1`. Replace `N` with each mode from 0 through 7.

```text
q 0 0 1 rg 0 1 0 RG 4 w
BT /F1 100 Tf 30 20 Td N Tr (H) Tj ET
1 0 0 rg 0 0 180 120 re f Q
```

At scale 1, count pixels with red 255 and green 0 in `ToPixels()`.
In modes 0–3 the rectangle covers all 21,600 pixels. In modes 4–7
only 1,422 match. Check the edge at device (36, 60) too. It is white
for 4 and 7, pale green `[52, 255, 52]` for 5 and 6. The clip follows
the glyph interior even when the stroke extends outside it.
`GetText()` returns “H” in every case. The counts use the bundled
outlines and can change with font substitution.

Remove the rectangle, change the stroke to red and use `1 Tr` to
isolate the outline. Count pixels with green below 255 and compare the
opening `<text>` tag in `ToSvg()`. These checks inspect the markup.

| PDF state | Raster pixels affected | SVG observation |
|---|---|---|
| `4 w`, `/ca 1 /CA 1` | 1,831 | Red stroke of width 4 |
| `4 w`, `/ca 1 /CA 0` | 0 | Same stroke with no `stroke-opacity` (`uky9`) |
| `1 w`, opaque | 744 | Stroke of width 1 |
| `0 w`, opaque | 744 | `fill="none"` and `stroke-width="0"` suppress the hairline (`svkr`) |

Apply the alpha pairs through an ExtGState before the text. Keep the
fill alpha unchanged to isolate the missing stroke alpha.

## Pattern fills on text

Issue `1z2m` concerned rendering a PDF whose glyphs already selected a
pattern. Use the [gradient lettering example](../../../README.md#check-pattern-fills-on-text)
to check import and preview separately.

1. Check the [imported stream](../../../test/svg-text-render.test.ts) for
   `/Pattern cs` and a named pattern selected by `scn` before the text.
   Then use [patternTextPdf](../../../test/helpers/build-svg-fixtures.ts)
   to exercise the renderer independently of the importer.
2. In [raster output](../../../test/raster-shading.test.ts), compare the
   leftmost and rightmost ink. Expect red to dominate on the left and blue
   on the right. Check the white background and the absence of the solid
   RGB (128, 128, 128) placeholder in this red-to-blue fixture.
3. In [SVG output](../../../test/svgrender.test.ts), find the `text`
   inside a `clipPath`. The rectangle carrying the gradient references
   that clip. Confirm the groups close and the text has no flat grey fill.
4. Check ordinary ink following the run. The temporary clip must be
   restored. Test [text clipping modes](../../../test/text-clip-mode.test.ts)
   separately. They combine glyphs until `ET` and can affect later paint.

The [page interpreter](../../../src/pagerender.ts) can also paint tiling
patterns through this glyph clip. Patterned text strokes are outside this
path. An unavailable outline can lead to solid fallback text. Type 3
procedures take their own rendering path.

### Compare a wordmark at two sizes

Run [`placeWordmark`](../../../README.md#reuse-gradient-lettering-at-two-sizes)
with the preceding `HHH` SVG. This combines the SVG reuse and glyph
fill checks from `ny1p` with the stroke gradient from `ogon`. Open the
LZW output, render each Letter page at scale 1 and read RGB from the
top left. Check the white gap above the line too.

| Page | Near the left end | Near the right end | White gap |
|---|---|---|---|
| 1, double size | (96, 216) → 249, 0, 6 | (432, 216) → 5, 0, 250 | (96, 206) |
| 2, original size | (84, 224) → 248, 0, 7 | (252, 224) → 5, 0, 250 | (84, 219) |

In `ToSvg()`, follow the two gradient rectangles to their clips.
One uses `text` containing `HHH`, the other a closed path around the
underline. The outer template adds another bounding box clip. Compare
the text transforms and gradient coordinates across pages, allowing
the identifiers to change. With the line omitted, compare [direct
imports and the shared form](2026-12-18-authoring.md#reusing-svg-artwork).
Both methods gave the same horizontal ink bounds, x = 101–421 on the
first page and 86–246 on the second.

### Pattern fills and solid strokes

For `p6rr`, start with the 200 × 200 `patternTextPdf()` above. Set
`0 1 0 RG 3 w` before `BT` and place the mode immediately before
`(HHH) Tj`. Use the default scale and a white background. On a second
copy replace `/Pattern cs /P0 scn` with `1 0 0 rg`. This changes only
the fill. Both pages request a solid green stroke.

| Mode | Expected paint | Pattern selected, observed | Solid red control, observed |
|---|---|---|---|
| 0, 4 | Fill | Red-to-blue gradient | Red |
| 1, 5 | Stroke | Gradient fill only | Green outline |
| 2, 6 | Fill and stroke | Gradient fill only | Red with a green outline |
| 3, 7 | None | Blank | Blank |

In the raster output count pixels where green exceeds both red and blue.
On 25 December 2026 the solid control had 4,032 such pixels in mode 1
and 3,891 in mode 2. Both pattern cases had zero. In `ToSvg()` check
for the green stroke alongside the gradient. A gradient declaration
alone cannot prove that the correct paint was selected. Check clipping
after `ET` separately by adding a second drawing.

## Shading coverage

| Issue | Input and observation | Tests |
|---|---|---|
| `4gtd.3` Function shading | Vary both inputs and the shading matrix. Probe inside and outside the domain. Compare `sh` with a pattern using `/Background`. A singular matrix should leave later artwork visible. Include axial and radial controls. | [Raster shading](../../../test/raster-shading.test.ts) |
| `4gtd.4` Gouraud meshes | Check a centroid and a point outside the triangle but inside its bounding rectangle. Vary lattice colour on both axes to expose a wrong diagonal. With a nonlinear function, interpolate the parameter before looking up colour. | [Mesh rendering](../../../test/mesh-shading.test.ts), [geometry](../../../src/meshtri.ts) |
| `4gtd.5` Patches | Bow a Coons edge and move a tensor interior control point. Check the join with a continuation patch, then truncate a record. Require coloured interior pixels so blank output fails. | [Patch geometry](../../../test/meshpatch.test.ts), [mesh rendering](../../../test/mesh-shading.test.ts) |

Keep the shading stream intact when changing the sink interface.
[The record reader](../../../src/colormesh.ts) supplies coordinates and
components. [The patch evaluator](../../../src/meshpatch.ts) reconstructs
shared edges and derives the Coons interiors. The geometry tests establish
internal identities and sampled results. They do not compare a full patch
render with an independent PDF viewer.

### Sample shading interiors and gaps

For `4gtd.3`–`4gtd.5`, use the [function fixtures](../../../test/helpers/build-svg-fixtures.ts)
and [mesh builder](../../../test/helpers/build-mesh-pdf.ts). All pages
here are 200 points square. Read RGB at zero-based device (x, y) from
the top left of `page.ToPixels()` at scale 1. The byte offset is
`y * stride + 4 * x`. Use a separate check for the dimensions of
the PNG in `doc.ToSvgBundle({ patchDpi: 144 }).files`.

| Fixture | Device point | RGB | PNG size in pixels |
|---|---|---|---|
| `type1ShadingPdf()` | (100, 100) | 128, 127, 0 | 400 × 400 |
| `type1BackgroundPdf('pattern')` | (100, 100) | 0, 0, 255 | 200 × 200 |
| `type1BackgroundPdf('sh')` | (100, 100) | 255, 255, 255 | 200 × 200 |
| Type 4, free triangle | (100, 100) | 63, 65, 127 | 400 × 400 |
| Type 5, lattice | (55, 100) | 2, 127, 126 | 400 × 400 |
| Type 6, Coons | (80, 64) | 255, 255, 255 | 400 × 400 |
| Type 7, tensor | (80, 64) | 31, 0, 224 | 400 × 400 |

For the first fixture move to (5, 5) and expect (7, 248, 0).
Both background fixtures agree at (55, 100), giving (28, 252, 0).
Their difference at the centre isolates the pattern background.
Standalone SVG emitted `fill="#808080"` on all seven fixtures.

Build the meshes with these PDF coordinates and full-strength RGB
primaries. See [the mesh tests](../../../test/mesh-shading.test.ts)
for the boundary point order and lattice construction.

- Type 4 uses three flag-zero vertices, red at (10, 10), green at
  (190, 10) and blue at (100, 190).
- Type 5 uses three vertices per row at x = 10, 100 and 190. Use red,
  green and blue at y = 190 and blue, red and green at y = 10.
- Types 6 and 7 share `squareBoundary(40, 40, 80 / 3)` and corner
  colours red, red, blue, blue. Append four copies of (80, 195) for
  type 7. The probe lies above the square in PDF space. Only the
  displaced tensor surface extends that far.

### Mesh pattern coverage

For `bir1`, compare [the saved meshes](../../../test/mesh-shading.test.ts)
after reopening with the [built-in renderer](../../../README.md#choose-an-output-for-shaded-artwork).
For each type from 4 to 7, the pattern paints the gap at (5,5) magenta
and matches direct `sh` at (100,100). Use the type 4 triangle to isolate
three ways the result can go wrong.

| Change to the fixture | Expected result at 72 dpi |
|---|---|
| Set `alpha: 0.5` on a white page | The pattern gap at (5,5) becomes RGBA `[255,128,255,255]`. The direct gap stays white. The centre must match direct paint or the background may have been blended under the triangle. |
| Set `fillPath: '11 11 m 190 11 l 11 190 l h'` | The gap at (20,150) turns magenta only with a background. Both (180,150) and (100,130) stay white outside the path, even though its bounding rectangle includes them. |
| Rotate or skew the shading box as below | Test a point on the mesh and a gap inside the enclosing rectangle but outside the transformed box. Both must stay white. |

On 2026-12-21 we compared six saved 200 × 200 point PDFs against Poppler
26.07.0 (`pdftoppm -r 72 -singlefile -png input.pdf output`). Use
[`buildMeshPdf`](../../../test/helpers/build-mesh-pdf.ts) with the type 4
RGB triangle at (10,10), (190,10), (100,190) and `background: [1,0,1]`.
For each row, test `pattern: true` and direct `sh`. Supply
`bbox: [40,40,160,160]` for the two transformed cases. Sample device
pixel `(x, 200 - y)` for the locations below.

| Matrix | Pattern gap, magenta | Same gap under direct sh | Outside box, white in both |
|---|---|---|---|
| Identity, no box | (5,5) | White | No box |
| `[0.6,0.6,-0.6,0.6,100,-20]` | (100,150) | White | (142,52), (50,50) |
| `[1,0,0.5,1,-50,0]` | (100,150) | White | (142,52), (50,150) |

We sampled (5,5), (100,100), (142,52), (50,50), (50,150) and (100,150)
in every file. All 36 samples agreed on coverage with Poppler.
Interpolated colors differed by at most four levels per 8-bit channel.
PDFium 153.0.7999.0 agreed on the untransformed background but painted
the triangle at (142,52) for both transformed boxes. The regression
tests follow Poppler and the inverse-coordinate check used for types 1–3.

For the rotated case, decode the PNG as in the [mesh tests](../../../test/mesh-shading.test.ts).
The patch spans (28,28) to (172,172) in page coordinates. At 72 and
144 `patchDpi` the PNG is 144 × 144 and 288 × 288 pixels respectively.
For scale `s = patchDpi / 72`, sample `((x - 28) * s, (172 - y) * s)`.
Expect alpha zero at (142,52) and (50,50) and full opacity at (100,100).
The gap at (100,150) is magenta for the pattern and transparent for
direct `sh`. Check that the [SVG dimensions in points](../../../test/export-bundle.test.ts) stay fixed.
Types 2 and 3 stay vector. Standalone SVG uses gray for
types 1 and 4–7. The [SVG transparency goldens](../../../test/fixtures/svg/PROVENANCE.md)
cover a separate set of effects.

## Colour modes and overlaps

- **`4gtd.6`** Compare default and explicit RGB, then check solid red
  becomes gray 76. Test values just below and exactly at the threshold.
  With the global cutoff and no dithering, ties go white. The
  [Bradley comparison](2026-12-18-raster-output.md#bradley-thresholding)
  sends local ties to black. Read back an odd-width 1-bit
  PNG and a Group 4 TIFF. Black is 0 in PNG and 1 in the library's
  bilevel TIFF. Check a multi-frame TIFF too. See [raster output](2026-12-18-raster-output.md)
  for raw samples, compression and format refusals. For indexed TIFF,
  [check the palette and indices](2026-12-18-raster-output.md#verify-indexed-tiff-frames)
  on each selected page.
- **`4gtd.7`** Put magenta over half-strength cyan. Preserving cyan gives
  roughly `(128, 0, 255)` instead of `(255, 0, 255)`. Vary `/OP`, `/op`
  and `/OPM` independently. Include a spot colour and a non-Normal blend
  such as Screen. Compare [overprint](../../../test/raster-overprint.test.ts)
  with [knockout](../../../test/raster-transparency.test.ts) separately.
  Knockout preceded this epic. Toggle `/K` on overlapping translucent
  elements and check both isolated and non-isolated groups. SVG has no
  equivalent backdrop reset. RGB samples cannot establish plate accuracy.

### Compare fill and stroke overprint

Use the [single H fixture](#compare-text-strokes-and-clips) with
`/G << /OP true /op false /OPM 1 >>` in the ExtGState resources.
Set `N` below to each rendering mode in the table.

```text
0.5 0 0 0 k 0 0 180 120 re f
/G gs 0 0 1 0 k 0 1 0 0 K 6 w
BT /F1 100 Tf 30 20 Td N Tr (H) Tj ET
```

Sample (36, 60) at scale 1 in the built-in renderer. The point lies on
the magenta stroke outside the yellow fill. The fill-only control
shows the half-strength cyan backdrop. Swap the two flags and repeat.

| Stroke / fill overprint | `0 Tr` | `1 Tr` | `2 Tr` and `6 Tr` |
|---|---|---|---|
| On / off | 128, 255, 255 | 128, 0, 255 | 255, 0, 255 |
| Off / on | 128, 255, 255 | 255, 0, 255 | 128, 0, 255 |

The combined paints should match the stroke-only control here.
Currently the stroke follows the fill flag in both combined modes
(`7zvk`). Keep this check separate from [group knockout](#knockout-groups).
It needs no transparency group or partial opacity.

## Patterns, masks and blends

For `a6i`, use the [PDF fixtures](../../../test/helpers/build-transparency-fixtures.ts)
at one pixel per point on white. Compare [raster pixels](../../../test/raster-transparency.test.ts)
and [SVG markup](../../../test/svg-transparency.test.ts) separately.
Coordinates below start at the top left.

| Fixture | What to check |
|---|---|
| `tilingPatternOffsetClipPdf()` | Blue at (45, 55) and (65, 35), white in the gap at (55, 45) and outside the clip at (5, 95). Clipping the source cell before repeating it loses the blue tiles. |
| `strokePatternPdf()` | Blue at (50, 50), white at (50, 10). Inspect the [stroke outline](../../../test/fixtures/svg/PROVENANCE.md#stroke-shaped-clips-are-ignored--fixed) in the SVG clip. |
| `constantAlphaPdf()` | Half-opacity red on white gives about (255, 128, 128) at (100, 100). Check SVG for `fill-opacity="0.5"`. |
| `luminositySoftMaskPdf()` | Red at (50, 100), white at (150, 100). Verify that the SVG references its luminance mask. |
| `blendModePdf('Multiply')` | Red over mid-gray gives about (128, 0, 0) at (50, 50). Screen gives (255, 128, 128). Check the CSS spelling of `ColorDodge` separately. |

To distinguish alpha from luminosity, use the [black mask after a save
and reopen](../../../test/svg-mask-render.test.ts). Opaque black reveals
red in alpha mode and hides it in luminosity mode. The [raster mask](../../../src/raster.ts)
uses `/BC` for the uncovered part of a luminosity mask. The [SVG writer](../../../src/svgrender.ts)
selects the mask type without adding that backdrop. Neither evaluates
the soft mask's `/TR`. See the [output comparison](../../../README.md#compare-patterns-and-soft-masks).

### Tile colour and opacity

Use [`buildSvgPdf`](../../../test/helpers/build-svg-fixtures.ts) to check
an imported pattern independently of [pattern authoring](2026-12-18-authoring.md#tiling-patterns).
On a 100 × 100 page register `/PatRGB [/Pattern /DeviceRGB]` under
`/ColorSpace` and `/P0` under `/Pattern`. Give the tile `/PaintType 2`,
a 10 × 10 box and steps of 10. Its entire drawing is `0 0 10 10 re f`.
Use this page content.

```text
/PatRGB cs 1 0 0 /P0 scn 0 0 100 50 re f
/PatRGB CS 0 1 0 /P0 SCN 20 w 0 70 m 100 70 l S
```

At scale 1, expect red at (25, 75) and green at (25, 35). Both samples
were grey (128, 128, 128) and both SVG patterns contained `#808080`
on `492ffa2f` (`tw9i`). [The interpreter](../../../src/pagerender.ts)
discards the colour operands when it reads the pattern name.

For opacity, keep the solid blue **coloured** tile in `strokePatternPdf()`.
Add `/ExtGState << /G << /ca 1 /CA 0.5 >> >>` to the page resources
and prepend `/G gs` to the page stream. Sample (50, 50) over white.

| Fill alpha `/ca` | Stroke alpha `/CA` | Expected stroke RGB | Observed raster RGB |
|---|---|---|---|
| 1 | 0.5 | (128, 128, 255) | (0, 0, 255) |
| 0.5 | 1 | (0, 0, 255) | (128, 128, 255) |
| 0.5 | 0.5 | (128, 128, 255) | (128, 128, 255) |

[The rasterizer](../../../src/raster.ts) uses fill alpha for both
operations (`lr99`). For the last row, also replace the stroke with
`/G gs /Pattern cs /P0 scn 0 0 100 100 re f`. Both raster samples
are light blue. In both [SVG outputs](../../../src/svgrender.ts) the
tile is opaque and the rectangle using it has no opacity attribute
(`jd8g`). These checks inspect markup and raster pixels. The
[stored browser images](../../../test/fixtures/svg/PROVENANCE.md#covers)
do not exercise these combinations.

### Patterned stroke clips

For `csi`, run `strokePatternPdf()` from the [pattern fixtures](../../../test/helpers/build-transparency-fixtures.ts).
It strokes a horizontal line through the centre of a 100 × 100 page
with a solid blue tile. [The interpreter](../../../src/pagerender.ts)
clips before painting the pattern. Both sinks use [the same outline](../../../src/strokegeom.ts).

1. In `ToSvg()`, find the clip referenced by the tiled rectangle.
   The [SVG test](../../../test/svgrender.test.ts) checks that the filled
   path contains (50, 50) and excludes (50, 10). A line with only a
   stroke width has no area for SVG clipping.
2. Compare the [raster samples](../../../test/raster-transparency.test.ts)
   with the [recorded browser result](../../../test/fixtures/svg/PROVENANCE.md#stroke-shaped-clips-are-ignored--fixed).
   The centre is blue and the upper point is white. The browser PNG
   came from `otk` after the `csi` fix.
3. For `kzcu`, insert `[1 200] 2 d` before `0 50 m`. The entire line
   lies in a dash gap. Both raster points turn white. In the current
   [SVG sink](../../../src/svgrender.ts) an empty polygon list returns
   without installing a clip, leaving a page-covering tiled rectangle.
   Replacing the path with `0 50 m 0 50 l S` gives the same result.

### Dashes and the closing join

In `strokePatternPdf()` keep `/Pattern CS /P0 SCN`. Replace the remaining
operators with `20 w [20 20] 0 d 0 70 m 100 70 l S`. At scale 1 the
[SVG clip](../../../src/svgrender.ts) contains three closed rectangles
spanning x = 0–20, 40–60 and 80–100. Each spans y = 20–40 from the top.
The off-centre line tests the page flip as well as the gaps. In
`ToPixels()`, (10, 30) and (50, 30) are blue. Both (30, 30) in the gap
and (50, 70) on the opposite side of the page are white.

For a closed path, use `12 w 0 J 0 j` after the pattern selection.
Compare two pixels near the bottom corners with the polygons in
`sclip0`. The perimeter is 240 units, so a 300-unit dash covers it all.

| Remaining operators | (16, 83) | (83, 83) |
|---|---|---|
| `20 20 60 60 re S` | Blue | Blue |
| `[300 10] 0 d 20 20 60 60 re S` | White | Blue |
| `[300 10] 0 d 80 20 m 80 80 l 20 80 l 20 20 l h S` | Blue | White |

The missing miter moves with the start of the path (`fjy7`).
[Shared stroke geometry](../../../src/strokegeom.ts) treats each dashed
run as open. Both raster coverage and SVG clip polygons lose that
corner. The [browser fixture](../../../test/fixtures/svg/PROVENANCE.md#stroke-shaped-clips-are-ignored--fixed)
uses an open, continuous line and cannot detect this case.

### Soft mask transfer and backdrop checks

Start each comparison with a fresh `luminositySoftMaskPdf()` from the
[transparency fixtures](../../../test/helpers/build-transparency-fixtures.ts).
Change the dictionary inside `/SMask`. Compare the output of `ToSvg()`
and sample `ToImage()` at (50, 100) and (150, 100).

| Bead | Change from the control | Observed on `d41be34a` |
|---|---|---|
| `i20c` | Keep the white and black halves. Add `/TR << /FunctionType 2 /Domain [0 1] /C0 [1] /C1 [0] /N 1 >>` to invert coverage. | The samples stay red and white instead of swapping. Both inputs produce identical SVG. |
| `lm3r` | Omit `0 g 100 0 100 200 re f` so the right half is unpainted. Compare `/BC [0]` with `/BC [1]` and leave out `/TR`. | The left sample stays red. The right changes from white to red in raster output. Both inputs produce identical SVG. |

An opaque black rectangle hides the backdrop. Leaving the right half
unpainted is what makes the second comparison sensitive to `/BC`.

## Group opacity with omitted isolation

For `bbu`, use [the two red squares](../../../README.md#check-group-opacity)
from [the fixture builder](../../../test/helpers/build-transparency-fixtures.ts).
Run `nonIsolatedGroupPdf()`, `nonIsolatedGroupPdf('false')` and
`nonIsolatedGroupPdf('true')`. All three give (255, 128, 128) at
(30, 170) and (80, 120). A regression that requires `/I true` to
buffer the group darkens only the first two overlaps to (255, 64, 64).

This tests whether [the renderer](../../../src/pagerender.ts) applies
opacity once. Normal painting inside these groups gives the same answer
with a transparent buffer. Use the [fractional case](#fractional-opacity-and-backdrop-removal)
to exercise backdrop removal. The [SVG reference](../../../test/fixtures/svg/non-isolated-group.png)
checks the simpler case with no inner blend.

```sh
npm test -- test/raster-transparency.test.ts test/svg-transparency.test.ts test/svg-golden.test.ts
```

## Fractional opacity and backdrop removal

For `bbu` and `9yk`, sample (100, 100) using [the RGB helper](../../../README.md#check-knockout-transparency).
Both non-isolated groups paint cyan with Multiply over opaque yellow,
then apply group opacity 0.5. The difference is the **inner** opacity.

| Builder | Inner opacity | Group-only alpha αgn | Removal factor k for `false` | Non-isolated (`false`) RGB | Isolated (`true`) RGB |
|---|---|---|---|---|---|
| `nonIsolatedBlendGroupPdf` | 1 | 1 | 0 | (128, 255, 0) | (128, 255, 128) |
| `fractionalAlphaRemovalGroupPdf` | 0.5 | 0.5 | 1 | (191, 255, 0) | (191, 255, 64) |

Call each builder once with `false` and once with `true`. The outside pixel
(20, 20) stays yellow (255, 255, 0) in all four renders. The isolated
square contributes cyan, so its blue channel measures the effective
opacity. With the yellow backdrop in the blend, blue stays zero. The
[raster test](../../../test/raster-transparency.test.ts) checks both
opaque variants and the non-isolated fractional case. The isolated
fractional result is a manual control using `ToPixels({ scale: 1 })`.

In the non-isolated fractional case the buffer starts yellow. After the
inner blend its red channel is 0.5. With backdrop alpha α0 = 1, the removal factor
`k = α0 / αgn − α0` is 1. Removing the backdrop gives
`0.5 + (0.5 − 1) × 1 = 0` red. Compositing at `0.5 × 0.5 = 0.25`
over yellow leaves 0.75 red, which rounds to 191.

Forcing `k = 0` leaves the first sample unchanged but raises the second
to 223 red. See the [recorded mutation](../../../test/fixtures/svg/PROVENANCE.md#fractional-group-alpha).
The fractional case checks the rasterizer. SVG group opacity can isolate
the inner blend, so the [full-opacity pair](#group-isolation) checks a
different property.

### Blend against a supplied background

To vary the backdrop without changing either opacity, copy
[`fractionalAlphaRemovalGroupPdf`](../../../test/helpers/build-transparency-fixtures.ts)
and replace the page's `content` with `'q /GS0 gs /Fm0 Do Q'`. This removes
the opaque yellow rectangle that would hide the caller's background.
Render each isolation setting with `page.ToPixels({ scale: 1, background })`.
Read **four** bytes at `100 * stride + 4 * 100` for straight RGBA.

| `background` | Non-isolated | Isolated |
|---|---|---|
| `'transparent'` | (0, 255, 255, 64) | (0, 255, 255, 64) |
| `[1, 1, 0, 0.5]` | (153, 255, 51, 159) | (153, 255, 102, 159) |
| `[1, 1, 0, 1]` | (191, 255, 0, 255) | (191, 255, 64, 255) |

In the middle row the non-isolated group has α0 = αgn = 0.5, so
`k = 0.5`. The square contributes 0.25 alpha and the background
contributes `0.75 × 0.5`. Their sum is 0.625. Multiply leaves half the
square's blue, so straight blue is `0.25 × 0.5 / 0.625 = 0.2`, or 51.
Compositing a transparent render onto yellow afterward retains the
full blue contribution, as in the isolated column. At (20, 20) both
renders leave the background unchanged, (255, 255, 0, 128).

## Knockout groups

Issue `076` added isolated knockout in `d48afaf7` and non-isolated
coverage in `59bc0c58`. The [overlap example](../../../README.md#check-knockout-transparency)
uses a one-pixel-per-point render on white. Pass each of the
[fixture builders](../../../test/helpers/build-transparency-fixtures.ts)
both `true` and `false`. Read the RGB channels at `(100, 100)`.

| Builder | With `/K true` | With `/K false` |
|---|---|---|
| `knockoutIsolatedPdf` | 128, 128, 255 | 128, 64, 191 |
| `knockoutNonIsolatedPdf` | 128, 128, 128 | 128, 64, 128 |

The [interpreter](../../../src/pagerender.ts) brackets each top-level
paint operation. The [raster sink](../../../src/raster.ts) starts each
element from a frozen initial backdrop. It is transparent for an isolated
group and includes the parent pixels for a non-isolated group. Use shape
coverage to weight replacement independently of paint opacity. Two opaque
squares would hide the difference. Also check non-overlapping samples and
the [recorded mutation results](../../../test/fixtures/svg/PROVENANCE.md#mutation-checks).

Compare the overlap with two points outside it. Toggling `/K` must leave
both controls unchanged. With knockout enabled the overlap should match
the blue-only sample.

| Backdrop | Red only (60, 140) | Blue only (140, 60) |
|---|---|---|
| White, isolated | 255, 128, 128 | 128, 128, 255 |
| Yellow, non-isolated | 255, 128, 0 | 128, 128, 128 |

### Knockout limits

The following manual checks on 25 December 2026 exposed gaps outside
the [automated overlap cases](../../../test/raster-transparency.test.ts).
Use [`buildSvgPdf`](../../../test/helpers/build-svg-fixtures.ts) with a
200 × 200 page and one Form covering the page. Give the Form a
`/Group << /S /Transparency /I true /K true /CS /DeviceRGB >>`.
Sample the white-backed output at (100, 100) with `ToPixels({ scale: 1 })`.
Repeat with `/K false` on a fresh copy.

| Form contents | Observed with knockout | Ordinary group | Control |
|---|---|---|---|
| One opaque red fill at `100.5 40 80 80 re f` (`tqlx`) | 255, 191, 191 | 255, 128, 128 | With one element the half-covered edge should be identical. |
| Opaque red, then a blue fill at `/ca 0` (`0kky`) | 255, 0, 0 | 255, 0, 0 | Changing the blue opacity to 0.001 gives white with knockout and red without it. |
| Opaque red, then a blue image at `/ca 0.5` (`e9ec`) | 191, 64, 128 | 128, 0, 128 | An equivalent blue fill gives 128, 128, 255 with knockout and 128, 0, 128 without it. |

For the last two rows, fill red at `40 40 80 80 re f` and blue at
`80 80 80 80 re f`. For the image variant draw a 1 × 1 DeviceRGB image
with bytes `00 00 FF` using `80 0 0 80 80 80 cm /Im Do` in place of
the blue fill. Only the second paint receives the stated opacity.
Inspect shape and alpha separately at `Canvas.blend` and
`endKnockoutElement`. The image path passes combined coverage. The fill
path skips zero coverage before recording shape.

## SVG transparency checks

Issue `0k7` added a second way to check the output. The [markup tests](../../../test/svg-transparency.test.ts)
call the current SVG writer. The [offline pixel tests](../../../test/svg-golden.test.ts)
compare current PDF rasterization with recorded Chrome images. Follow
[the generator procedure](../../../test/fixtures/svg/PROVENANCE.md#verify-current-output)
to exercise current SVG under Chrome and resvg. A change to SVG alone
can leave the offline pixel tests green. The [fixture inventory check](../../../test/fixtures/svg/PROVENANCE.md#check-the-accepted-images)
covers missing images and skipped regeneration (`zz03`).

The 17 accepted files have 33 interior probes. Three pairs of blend
modes give identical PNGs on these inputs (`kl1x`). See the
[coverage limits](../../../test/fixtures/svg/PROVENANCE.md#what-the-probes-distinguish)
before using a match as evidence for a particular blend or mask.
Neither knockout builder belongs to the SVG reference set. With `/K true`
the current markup wraps the two paths in a group at opacity 1. The
isolated variant also has `isolation:isolate`. Both paths still have
`fill-opacity="0.5"` and the group has no per-element backdrop reset.

Toggle `/K` off in each builder and run `ToSvg()` again. Both wrappers
disappear while the path colours and opacities stay the same. A markup
difference here only establishes grouping. Check `(100, 100)` against
the [raster controls](#knockout-groups) to distinguish the two composites.

### Check the stroke and blend references after saving

`otk` added the first two [reference PNGs](../../../test/fixtures/svg/PROVENANCE.md#goldens)
below. `7wg` supplied the third as a control. Open each PDF from
[the fixture list](../../../test/helpers/svg-golden-fixtures.ts). Use
`Save()` and then each of the [five full-save filters](../../../README.md#choose-a-stream-filter)
on the original document. Reopen every result.

| File stem | Interior and exterior RGB | Check in `ToSvg()` |
|---|---|---|
| `stroke-pattern` | Blue (50, 50), white (50, 10) | The tiled rectangle references a closed path from y = 40 to 60. The tile itself has no stroke clip. |
| `isolated-blend-group` | Cyan (100, 100), yellow (20, 20) | An opacity-1 group specifies `isolation:isolate`. The cyan path carries Multiply and the clip. |
| `non-isolated-blend-group` | Green (100, 100), yellow (20, 20) | The same path blends directly against the yellow page. |

On 29 December 2026 all 18 reopened pages had `maxDelta` 0 against
their committed PNGs using [`diffImages`](../../../test/helpers/compare-image.ts)
on decoded `ToImage()` output. Each SVG string matched its own pre-save
output. This checks the PDF save and rendering paths. The original
[Chrome and resvg comparison](../../../test/fixtures/svg/PROVENANCE.md#verify-current-output)
measured a different pair of images.

### Check nested clips after page extraction

Open `nestedClipPdf()` from [the transparency builders](../../../test/helpers/build-transparency-fixtures.ts).
Extract `[1, 1]`, set `copies.Pages[1].Rotate = 90` and reopen
`copies.Save({ compressed: true })`. Compare both `ToSvg()` strings
and sample the decoded `ToImage()` PNGs at scale 1. Pixel coordinates
start at the top left. The two clips intersect in a 60 × 60 square.

| Page | (30, 70) | (85, 70) | (30, 15) | (85, 15) | Transform on each clip path's geometry |
|---|---|---|---|---|---|
| Original orientation | Red | White | White | White | `matrix(1 0 0 -1 0 100)` |
| Rotated clockwise 90° | White | White | Red | White | `matrix(0 1 1 0 0 0)` |

For `sel` follow the references from the red path to the inner
`clipPath` and from there to the enclosing one. The red path already
has device-space coordinates. On the first page, (85, 70) would
turn red if the inner clip lost its parent. The point (30, 15)
detects the old vertical reflection (`cul`). Merely checking the red
area would miss that reflection.

Repeat with `isolatedBlendGroupPdf(true)` and `isolatedBlendGroupPdf(false)`
for `vp8`. The 200 × 200 renders keep the centre cyan and green
respectively after rotation. The point (20, 20) remains yellow.
Both SVGs place the clip and Multiply style on the cyan path. Only
the isolated case wraps it in a group with `isolation:isolate`.

On 2026-12-29 all three unrotated first pages matched their
[committed PNGs](../../../test/fixtures/svg/PROVENANCE.md#goldens)
with maximum channel difference zero. The rotated results above are
local PDF raster and SVG markup checks. The [browser comparison](../../../test/fixtures/svg/PROVENANCE.md#verify-current-output)
uses the original unrotated pages.

### Group isolation

Use [the full-opacity pair](../../../README.md#check-group-isolation)
for `vp8`. In `isolatedBlendGroupPdf(true)` the outer blend is Normal.
Only the group's contents request Multiply. At (100, 100) expect cyan
for `true` and green for `false`. Both pages must stay yellow at (20, 20).
The half-opacity `isolatedGroupPdf` tests group opacity separately.

Check the SVG string for `style="isolation:isolate"` on the isolated
group at opacity 1 and `mix-blend-mode:multiply` on the path. For
`false` the path must reach the page. A clip wrapper can isolate it
by accident, so check the clip on the path itself. Also test the
asymmetric nested clip. The [mutation record](../../../test/fixtures/svg/PROVENANCE.md#group-isolation-at-full-opacity)
distinguishes removing the group buffer from removing a CSS declaration.

### Move the blend state to the page

For `ptj3`, start with each `isolatedBlendGroupPdf` variant. Move
the Form's sole `/ExtGState` dictionary to the page's `/Resources`
and remove the entire `/Resources` key from `Fm0`. Keep `/GSM gs` in
the Form. An explicit empty dictionary would prevent the fallback.
Reopen a full save and repeat with compressed output.

| Multiply resource | `/I` | Centre RGB on `58f1da63` | SVG `isolation:isolate` |
|---|---|---|---|
| Form | true | `[0, 255, 255]` | Present |
| Form | false | `[0, 255, 0]` | Absent |
| Page only | true | `[0, 255, 0]` (expected cyan) | Absent |
| Page only | false | `[0, 255, 0]` | Absent |

All four exteriors stay yellow and all four SVG paths still use
Multiply. [`groupContentBlends`](../../../src/pagerender.ts) scans
the Form's own resources while the drawing code can fall back to
the caller's. The two stored [browser references](../../../test/fixtures/svg/PROVENANCE.md#group-isolation-at-full-opacity)
cover only the first two rows. The last two compare current PDF
pixels and SVG strings without running a browser.

## Run locally

```sh
npm test -- test/text-render-mode test/text-clip-mode.test.ts test/svg-text-render.test.ts test/svgrender.test.ts
npm test -- test/raster-shading.test.ts test/mesh-shading.test.ts test/meshpatch.test.ts test/export-bundle.test.ts
npm test -- test/raster-mode.test.ts test/raster-overprint.test.ts test/raster-transparency.test.ts test/svg-transparency.test.ts
npm test -- test/svg-golden.test.ts test/svgrender.test.ts test/svg-mask-render.test.ts
```
