# Document colour conversion verification

Epic `85l8` extends the [grayscale walk](2026-12-17-colour-and-raster.md)
to three device targets. Start with [`colourCopy`](../../../README.md#review-a-converted-copy).
Use separate opens for different targets. Inspect the report, reopen the
saved file and compare both the content operators and the rendered page.
An unused colour space can remain in the resource dictionary.

For a PDF/A conversion, [check which page triggered the RGB pass](2026-12-31-pdfa-colour.md#compare-the-intent-and-its-profile).
It can affect other pages too. Compare [JPEG samples](2026-12-31-pdfa-colour.md#compare-cmyk-images)
and [spot colourants](2026-12-31-pdfa-colour.md#check-the-spot-plates) after reopening.

## Targets and diagnostics

| Issue | What to verify | Source and tests |
|---|---|---|
| `85l8.1` | Compare the gray path byte for byte with the original fixtures. Test each target with content, images, shadings and per-vertex mesh colours. Keep coordinates unchanged. Only gray can retain quantized JPEG luma. | [Rules](../../../src/colorrule.ts), [gray identity](../../../test/grayscale-identity.test.ts), [operators](../../../test/color-target-ops.test.ts), [images](../../../test/color-target-image.test.ts), [shadings](../../../test/color-target-shading.test.ts) |
| `85l8.2` | Compare `ConvertColors({ to: 'gray' })` with `ConvertToGrayscale()`. Check all three outputs after reopening. Missing or unknown targets and signature fields must fail before editing. | [Document entry points](../../../src/document.ts), [public tests](../../../test/convert-colors.test.ts), [walk](../../../test/color-target-convert.test.ts) |
| `85l8.3` | Supply a distinctive transform and look for its four components in operators, images, shading functions, mesh vertices and annotations. Check the probe failures, later clamping and `cmykTransform` report field. Existing DeviceCMYK operands bypass conversion. | [Transform checks](../../../src/colorconvert.ts), [callback tests](../../../test/color-cmyk-transform.test.ts) |
| `85l8.4` | Account for content, image, inline-image, shading and annotation skips. Already-target samples and stencils can need no edits. A skipped inline image must still be reported in a stream with no other changes. | [Report guide](../../../README.md#interpret-the-colour-conversion-report), [skip cases](../../../test/color-skips.test.ts) |
| `85l8.5` | Move page resources to the parent page tree. Check nested forms, patterns, Type 3 glyphs and named shadings. Then select a missing colour-space name. Keep the original operators and report the name in a content skip. | [Operator state](../../../src/colorops.ts), [inherited resources](../../../test/color-resources.test.ts) |
| `85l8.6` | Put two inline images in the same stream and one in a form. For each skip, match `objNum` and zero-based `opIndex` to the input stream and its `BI` operator. A shared stream may have several placements. | [Input builders](../../../test/helpers/build-inline-image-pdf.ts), [address checks](../../../test/color-skips.test.ts) |

The conversion rewrites operators using resolved source spaces. Ordinary
named resources can remain. Uncoloured pattern bases and preserved
Separation or DeviceN alternates need their own updates. With
`preserveSpotColors: true`, compare colourant names, component count and
the grid in `spotSpaces`. Use the [spot tests](../../../test/colorsep.test.ts)
for curved tint functions. A gray alternate can still leave a named plate.

## Check source colour state

Use the [pageColours example](../../../README.md#check-colour-operands-after-saving)
to compare settings before and after each conversion. For a control,
put these three drawings in one page stream.

```text
1 0 0 rg 0 0 20 20 re f
0.5 G 1 1 20 20 re S
0 0 1 0 k 0 20 20 20 re f
```

Convert independent copies to gray, RGB and CMYK. In each run expect
one rewritten stream, two changed operators and an empty skip list.
One of the three original settings already matches each target.
Inspect the operands in the reopened document. For image-only input,
[compare conversion before and after rasterization](2026-12-30-hidden-data.md#rasterization-and-colour-conversion).

Now put each of the following sequences before `0 0 20 20 re f` on a
fresh page. The final fill is red in every input. Both target runs
reported an empty skip list for all three cases on 2026-12-30.

| Source | Gray output | CMYK output |
|---|---|---|
| `/DeviceRGB cs 1 0 0 sc` in one stream | `/DeviceGray cs 0.299 g` | `/DeviceCMYK cs 0 1 1 0 k` |
| Same operators split into two streams immediately after `cs` (`twlo`) | `/DeviceGray cs 1 0 0 sc` | `/DeviceCMYK cs 0 0 0 0 k` |
| `0 0 1 rg 1 0 0 sc` in one stream (`c3oq`) | `0.114 g 1 0 0 sc` | `1 1 0 0 k 1 0 0 sc` |

The split input loses the source selection when [the walk](../../../src/colorconvert.ts)
starts another stream. The CMYK result uses no ink. In the last case
[the operator pass](../../../src/colorops.ts) records the rewritten space
after `rg` and leaves three RGB operands in a one- or four-component
space. Inspect the joined page and the individual streams. For an
inline-image skip, count operators from zero in its own input stream.

## Destination ICC profiles

Run [`cmykCopy`](../../../README.md#use-an-icc-destination-profile-for-cmyk)
with each synthetic profile. The public transform interprets normalized
RGB as sRGB. It converts through D50 Lab and evaluates the destination
table. Selecting a CMYK profile here changes ink values. The separate
[PDF/A conversion](2026-12-18-standards-and-document-properties.md#pdfa-4)
manages output intents.

| Issue | What to verify | Source and tests |
|---|---|---|
| `85l8.7.1` | Check the profile header, device space, four-byte PCS signature and tag offsets. Reject invalid sizes and truncated tables. | [Container](../../../src/icc.ts), [reader tests](../../../test/icc.test.ts), [plan](../plans/2026-09-04-icc-profile-container.md) |
| `85l8.7.2` | Check the selected B2A tag, input and output channel counts, table sizes and Lab normalization. Compare three-input tetrahedral interpolation with the recorded values. | [Factory](../../../src/icctransform.ts), [LUT](../../../src/icclut.ts), [factory tests](../../../test/icctransform.test.ts), [LUT tests](../../../test/icclut.test.ts) |
| `85l8.7` | Compare all channels against the committed Windows Color System results. Run both shapes to distinguish normalization from interpolation errors. | [Fixture provenance](../../../test/fixtures/icc/PROVENANCE.md), [reference comparisons](../../../test/icc-goldens.test.ts), [original design](../specs/2026-09-04-icc-cmyk-transform-design.md) |

- **Affine profile** — The 29 reference samples check input encoding and
  channel order. The two interpolation methods agree on this grid.
- **Curved profile** — The 49 samples include cross terms. The regression
  requires the maximum absolute channel difference to stay below `0.006`.
  These authored profiles exercise the tested paths. They cannot establish
  a tolerance for unrelated press profiles.
- **Fallback** — Both fixtures have all three B2A tags. To check a missing
  intent, use an in-memory copy and rename only the tag-table signature
  for `B2A1` or `B2A2`. Compare that intent with `B2A0` on the original.
  Remove access to `B2A0` as well and expect `UnsupportedFeatureError`.
  A malformed selected table must fail parsing.

### Compare the saved ink values

Use the three-drawing control above and the [two synthetic profiles](../../../test/fixtures/icc/PROVENANCE.md).
The README helper requests intent 1. Compare the four operands of
each saved `k` or `K` operator in C, M, Y, K order.

| Conversion | Red fill | Gray stroke |
|---|---|---|
| Default CMYK | 0, 1, 1, 0 | 0, 0, 0, 0.5 |
| `synthetic-cmyk.icc` | 0.3172, 0.4447, 0.4546, 0.1043 | 0.3136, 0.35, 0.4, 0.1034 |
| `synthetic-curved-cmyk.icc` | 0.3172, 0.5132, 0.5319, 0.2117 | 0.3057, 0.3566, 0.2625, 0.0867 |

The existing yellow fill stays `0 0 1 0 k` in all three outputs.
Expect `cmykTransform` to read `naive` on the first run and `supplied`
on the other two. Inspect the document's output intents independently.

## Run the checks

```sh
npm test -- test/convert-colors.test.ts test/color-target.test.ts test/color-target-convert.test.ts test/color-target-image.test.ts test/color-target-ops.test.ts test/color-target-shading.test.ts test/grayscale-identity.test.ts
npm test -- test/color-skips.test.ts test/color-resources.test.ts test/colorsep.test.ts test/color-cmyk-transform.test.ts
npm test -- test/icc.test.ts test/icclut.test.ts test/icctransform.test.ts test/icc-goldens.test.ts
```

These tests consume the recorded reference data. Generating new Windows
Color System results is a separate step described in the
[fixture instructions](../../../test/fixtures/icc/PROVENANCE.md#reproducing).
