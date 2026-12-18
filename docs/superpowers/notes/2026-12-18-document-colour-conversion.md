# Document colour conversion verification

Epic `85l8` extends the [grayscale walk](2026-12-17-colour-and-raster.md)
to three device targets. Start with [`colourCopy`](../../../README.md#review-a-converted-copy).
Use separate opens for different targets. Inspect the report, reopen the
saved file and compare both the content operators and the rendered page.
An unused colour space can remain in the resource dictionary.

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

## Run the checks

```sh
npm test -- test/convert-colors.test.ts test/color-target.test.ts test/color-target-convert.test.ts test/color-target-image.test.ts test/color-target-ops.test.ts test/color-target-shading.test.ts test/grayscale-identity.test.ts
npm test -- test/color-skips.test.ts test/color-resources.test.ts test/colorsep.test.ts test/color-cmyk-transform.test.ts
npm test -- test/icc.test.ts test/icclut.test.ts test/icctransform.test.ts test/icc-goldens.test.ts
```

These tests consume the recorded reference data. Generating new Windows
Color System results is a separate step described in the
[fixture instructions](../../../test/fixtures/icc/PROVENANCE.md#reproducing).
