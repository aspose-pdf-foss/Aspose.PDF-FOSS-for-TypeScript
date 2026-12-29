# PDF/X validation + conversion — design

> [Compare the X-3 selectors](../../../README.md#compare-the-pdfx-3-family-and-edition-checks)
> on the original fixtures. [Vary the registry URL and profile filter](../notes/2026-12-18-standards-and-document-properties.md#isolate-registry-metadata-and-profile-decoding)
> independently to distinguish a name error from an ICC decode failure.

> `zud` · [Choose an output condition](../../../README.md#choose-a-pdfx-output-condition).
> The [profile-free X-3 fixtures](../../../test/fixtures/pdfx/PROVENANCE.md#check-the-output-condition)
> test the space in `CGATS TR 001`. [Compare both selectors](../notes/2026-12-18-standards-and-document-properties.md#compare-x-3-selectors-on-the-same-inputs)
> on the original files before conversion.

Issue: `aspose-pdf-foss-for-ts-i9n`. Date: 2026-07-21.

Print-production conformance (ISO 15930) built on the PDF/A validator/converter
architecture: a `Rule[]` list over a read-only context, a `Pass[]` list that
mutates the live model, and the shared `ValidationReport` / `ConversionReport`.

The [print-copy workflow](../../../README.md#validate-and-convert-a-pdfx-print-copy)
checks the input, makes repairs on a separate copy and reopens the
result. `passed` means the converter found no remaining errors in the
implemented subset. Inspect `Warnings` separately after saving.

## Scope

Levels: **X-1a** (ISO 15930-4, CMYK/spot only, no transparency), **X-3**
(ISO 15930-6, device-independent color allowed), **X-4** (ISO 15930-7,
transparency and optional content allowed), **X-4p** (X-4 with the output-intent
profile referenced externally rather than embedded).

Out of scope: X-5 (partial exchange), color-managed rendering, transparency
flattening, raster image color conversion.

## API surface

```ts
export type PdfXLevel = '1a' | '3' | '4' | '4p' | '1a:2001' | '3:2002';

doc.ValidatePdfX(level: PdfXLevel, options?: OperationControlOptions): ValidationReport
doc.ConvertToPdfX(level: PdfXLevel, opts?: PdfXConvertOptions): ConversionReport
doc.ValidatePdfXAsync(level: PdfXLevel, options?: OperationControlOptions): Promise<ValidationReport>
doc.ConvertToPdfXAsync(level: PdfXLevel, opts?: PdfXConvertOptions): Promise<ConversionReport>

interface PdfXConvertOptions extends OperationControlOptions {
  /** Embed this profile as /DestOutputProfile when creating a new intent. */
  iccProfile?: { bytes: Uint8Array; n: 1 | 3 | 4; identifier?: string };
  /** Registered characterization name when no profile is embedded. Default 'CGATS TR 001'. */
  outputCondition?: string;
  /** External profile URL/filename — required for '4p' when no profile is embedded. */
  outputProfileRef?: string;
  /** /Info /Trapped value to write when absent. Default 'False'. */
  trapped?: 'True' | 'False';
  /** Opt-in naive DeviceRGB → DeviceCMYK content rewrite. Default false. */
  convertColor?: boolean;
  /** Destructive-removal categories to skip (then reported unresolved). */
  preserve?: ConvertCategory[];
}
```

No new report types: `ValidationReport` and `ConversionReport` are reused as-is,
so the PDF/X APIs mirror `ValidatePdfA` / `ConvertToPdfA` exactly. `PdfXLevel`
and `PdfXConvertOptions` are exported from `index.ts` beside `PdfALevel`.

For a new name-based intent the converter defaults to `CGATS TR 001`.
Supply `iccProfile` for an embedded press profile. The [registered names](../../../test/fixtures/pdfx/PROVENANCE.md#check-registered-names)
and three compatibility spellings satisfy the family name check for
`'1a'`, `'3'` and `'4'`. X-4p requires an embedded profile or an external
reference. [Historic selectors](../../../README.md#choose-a-pdfx-output-condition)
also check intent metadata and can require a profile even for a registered
condition. [Verify the identifier after conversion](../notes/2026-12-18-standards-and-document-properties.md#preserve-the-requested-printing-condition).

## Module layout

The shared scan machinery is hoisted out of `pdfavalidate.ts` into a neutral
module, following the codebase's format-neutral-middle pattern (`formdata.ts`,
`annotdata.ts`):

- **`validatectx.ts`** (new): `Ctx`, `memo`, `filterNames`, `allObjects`,
  `nameOf`, `pageScans` / `PageScan`, `extGStates`, `eachAnnotation`,
  `blendModeName`, `xmpText`, `enumerateFonts`, `hasFontProgram`, plus the rule
  bodies both standards share (encryption, external streams, PostScript and
  reference XObjects, font embedding) as parameterized predicates. `Ctx` becomes
  generic — `part`/`level` move to a PDF/A-specific `ACtx extends Ctx`.
- **`pdfavalidate.ts`**: keeps its `Rule[]` and entry point only (~550 lines
  after the move), re-exporting the moved helpers so downstream imports keep
  working.
- **`pdfxvalidate.ts`** (new): `PdfXLevel`, `XCtx extends Ctx { level }`, the
  PDF/X `Rule[]`, and `validatePdfX(doc, catalog, level)`.
- **`pdfxconvert.ts`** (new): the `Pass[]` and
  `convertToPdfX(doc, catalog, level, opts)`, mirroring `pdfaconvert.ts`.
- **`pdfxcolor.ts`** (new): the opt-in `DeviceRGB → DeviceCMYK` content rewrite
  over `editcontent.ts`, isolated so the default path never loads it.

`document.ts` gains `ValidatePdfX` / `ConvertToPdfX` next to the PDF/A pair,
passing the catalog the same way.

### PageScan extension

`PageScan.usesDeviceColor: boolean` becomes `colorSpaces: Set<string>` holding
the space names actually seen (`DeviceRGB`, `DeviceCMYK`, `DeviceGray`,
`ICCBased`, `CalRGB`, `Lab`, `Separation`, `DeviceN`, `Indexed`). X-1a's rule is
per-space, not "device or not". PDF/A's two existing callers reduce over the set
(`DeviceGray|DeviceRGB|DeviceCMYK` present ⇒ the old boolean), so their behavior
is unchanged.

## Rule table

| Rule | 1a | 3 | 4 / 4p |
|---|---|---|---|
| `PdfxIdentification` | `/Info`, including the [single-key 2001 spelling](../../../test/fixtures/pdfx/PROVENANCE.md#check-the-x-1a-declaration) | `/Info` | XMP `pdfxid:GTS_PDFXVersion` |
| `OutputIntent` — exactly one `/S /GTS_PDFX` | Profile or recognized name | Profile or recognized name | Profile or recognized name for `'4'`. Without a profile, `'4p'` requires `/DestOutputProfileRef` with `/F`. |
| `OutputIntentColor` — profile `/N` is 4 or 1 | ✓ | – | – |
| `Trapped` — `/Info /Trapped` is `True` or `False`, never `Unknown` or absent | ✓ | ✓ | ✓ |
| `PageGeometry` — every page has `/TrimBox` or `/ArtBox` (not both); `/BleedBox` ⊆ `/MediaBox` | ✓ | ✓ | ✓ |
| `FontEmbedded` — PDF/A's logic unchanged | ✓ | ✓ | ✓ |
| `Encryption`, `ExternalStream`, `PostScriptXObject`, `ReferenceXObject` — reused | ✓ | ✓ | ✓ |
| `ProhibitedColor` — no `DeviceRGB` / `CalRGB` / `Lab` / `ICCBased` | ✓ | – | – |
| `ColorWithoutIntent` — a device space whose component count disagrees with the output-intent profile's `/N` (e.g. `DeviceRGB` under an `N=4` CMYK intent) | – | ✓ | ✓ |
| `Transparency` — groups, `/SMask`, non-`Normal` `/BM`, `CA`/`ca` < 1 | ✓ | ✓ | – |
| `OptionalContent` — `/OCProperties` present | ✓ | ✓ | – |
| `Annotations` — ordinary annotations outside the bleed box, falling back to trim or art. Printer marks may occupy the bleed margin. Links and popups skip the rectangle check. | ✓ | ✓ | ✓ |
| `Actions` — no JavaScript / Launch / embedded-file / URI actions | ✓ | ✓ | ✓ |
| `EmbeddedFiles` — catalog `/Names /EmbeddedFiles` | Prohibited | Prohibited | Check each file specification for an embedded stream |
| `Annotations` — `/FileAttachment` | Prohibited | Prohibited | Check placement separately from the `EmbeddedFiles` check on `/FS` |
| `TransferHalftone` — no `/TR`, `/TR2`, `/HTP`; halftone types 1 and 5 only | ✓ | ✓ | ✓ |
| `Filters` — reject `LZWDecode` and `BrotliDecode` | ✓ | ✓ | ✓ |
| `Filters` — reject `Crypt` | – | – | ✓ |
| `Filters` — reject `JPXDecode` | ✓ | ✓ | – |
| `JPEG2000` — check the container of a `JPXDecode` image XObject | – | – | ✓ |
| `Version` — header/catalog ceiling 1.4 for 1a/3, 1.6 for 4 | ✓ | ✓ | ✓ |

The table covers family selectors. See [historic editions](../../../README.md#save-for-a-historic-pdfx-workflow)
for the stricter dated targets.

### X-4 and X-4p checks added in `q7v`

The [ISO 15930-7:2010 review](../../../test/fixtures/pdfx/PROVENANCE.md#x-4-embedded-files-and-jpeg-2000)
covers §§6.7, 6.8, 6.17 and 6.27. The [validator](../../../src/pdfxvalidate.ts)
checks name-tree entries and annotation `/FS` even without `/Type`,
then other reachable `/Type /Filespec` dictionaries. Check each shared
dictionary once. Require an `/EF` entry resolving to a stream in a file
slot. Exempt the X-4p external output profile reference.

Check prohibited filters first. For JPEG 2000, inspect the signature,
image header, codestream start, colour descriptions and mapped colour
channel count excluding opacity. Reject multiple descriptions, CIEJab
and counts outside 1, 3 or 4. Pixel decoding is a separate operation.

Continue checking file specifications and image headers when the PDF/X
declarations are missing. The [six probes after clearing metadata](../notes/2026-12-18-standards-and-document-properties.md#clear-metadata-on-a-print-copy)
show which independent errors should remain.

## Converter passes

The [converter](../../../src/pdfxconvert.ts) applies these passes in order.

1. `identificationPass`, `historicInfoPass` and `pdfaExtensionPass` handle XMP and Info declarations for the selected target.
   When retargeting the 2001 output, [compare exact and padded conformance values](../../../test/fixtures/pdfx/PROVENANCE.md#check-a-previous-conformance-value).
   The family converters can leave the padded value behind (`yw4x`).
2. `versionPass` and `fileIdPass` handle the PDF version and file identifiers.
3. `outputIntentPass` uses an embedded profile, an external reference for X-4p or a condition name when creating an intent. A name alone leaves X-4p unresolved.
4. `trappedPass` writes `/Info /Trapped` when absent or unknown.
5. `pageGeometryPass` keeps trim over art if both exist. When neither exists, it copies the first available box from bleed, crop and media to trim.
6. `annotationPass` removes prohibited subtypes. Only legacy targets remove file attachments. Revalidation reports misplaced annotations without moving them.
7. `actionsPass`, `optionalContentPass` and `embeddedFilesPass` handle actions, layers and the embedded-file name tree. X-4 and X-4p retain the tree.
   The legacy layer pass deletes only `/OCProperties`. Hidden drawings
   can become visible while validation passes (`y9pg`). [Compare hidden artwork](../notes/2026-12-18-standards-and-document-properties.md#compare-hidden-artwork)
   with `preserve: ['optionalContent']` and a separate flattened copy.
8. `transferHalftonePass` — strip `/TR`, `/TR2`, `/HTP`; strip non-conformant halftones.
9. `colorPass` — **only when `opts.convertColor`**.

`colorPass` uses [maximum-black conversion](../../../src/colorrule.ts)
on top-level page operators. It rewrites `rg` and `RG` to `k` and `K`
and changes explicit RGB selectors to `DeviceCMYK`. For `sc`, `scn`,
`SC` and `SCN` it infers RGB from three numeric operands. [Named RGB
and Lab selectors](../notes/2026-12-18-standards-and-document-properties.md#check-the-active-colour-space)
can then receive four components (`y0m4`). The approximation does
not use the press profile. Image samples and Form streams stay unchanged.

### Not attempted

Reported as unresolved errors naming the offending page or object, never
silently fixed:

- Live transparency for X-1a/X-3. The PDF/X converter does not flatten it.
- Missing X-4 or X-4p embedded data and JPEG 2000 container defects.
- Fonts with no embeddable program.
- RGB raster images under X-1a.
- Misplaced annotations, including X-4 file attachments inside the bleed area.

The converter revalidates the live document. A result with `passed: false`
lists the remaining errors in `unresolved`. Validate the saved bytes again.

## Testing

`test/helpers/build-pdfx-pdf.ts` builds a minimal conformant X-1a / X-3 / X-4
document with knobs to violate exactly one rule at a time.
`test/pdfxvalidate.test.ts` and `test/pdfxconvert.test.ts` mirror the existing
PDF/A tests in structure and style.

Every rule must be proven load-bearing: break the code path it covers and confirm
the suite goes red. A rule that passes on the first run is not yet evidence of
anything.

The [five Ghostscript fixtures](../../../test/fixtures/pdfx/PROVENANCE.md)
exercise X-1a, X-3 and X-4. Four pass family validation. The X-3 input
with neither an embedded profile nor a recognized condition fails.
For `ww8`, assert the raw X-1a version string independently of the
validator's verdict.

For [X-3 and X-4 identification](../../../test/fixtures/pdfx/PROVENANCE.md#compare-x-3-and-x-4-identification),
pair the X-3:2002 file with no XMP (`34f`) and the X-4 file with both
declarations (`34i`). The X-3 family accepts either 2002 or 2003 in Info.
For X-4, vary XMP and Info separately in the builder tests to establish
which entry is required.

The [producer-file controls](../../../test/fixtures/pdfx/PROVENANCE.md#change-one-declaration-at-a-time)
keep the other declaration intact. Compare both errors and warnings.
For X-3, the optional XMP value is compared with the accepted editions
of the selected target. A 2003 XMP value with 2002 Info warns under
`'3:2002'` only. For X-4, [vary the XMP binding](../../../test/fixtures/pdfx/PROVENANCE.md#check-the-xmp-namespace)
without changing the value. Literal prefix matching can give a false
pass or failure (`r1ey`).

[Change one box at a time](../notes/2026-12-18-standards-and-document-properties.md#page-geometry-on-the-ghostscript-files)
to check `PageGeometry` on these same originals. Shrinking `MediaBox`
leaves the explicit bleed unchanged. An absent `ArtBox` can resolve
to the crop through the getter while remaining absent from the page.

## Documentation

`README.md` gains PDF/X to its Features and API overview sections, and the
decidable-subset caveat to Limitations. `CLAUDE.md`'s architecture list gains
`pdfxvalidate.ts` / `pdfxconvert.ts` / `pdfxcolor.ts` / `validatectx.ts`.

## Evidence and limits

The original design preceded the ISO review of the X-4 rules above.
Independent profiles cover different subsets of the checks.

- The original name-only allowance now has [positive and negative fixtures](../../../test/fixtures/pdfx/PROVENANCE.md#check-the-output-condition)
  for `'3'`. The historic selectors have [additional requirements](../../../README.md#choose-a-pdfx-output-condition).
  [Qoppa and callas](../../../test/fixtures/pdfx/HISTORIC-OUTPUT.md#profile-free-x-3-inputs)
  each treated the two spellings alike. Qoppa flagged colour issues on
  both, while callas reported no findings.
- The [six X-4 probes](../../../test/pdfx4-preflight.test.ts) add attachments
  and images to the Ghostscript source. The [callas run](../../../test/fixtures/pdfx/PROVENANCE.md#callas-preflight)
  (`dstx`) gave zero findings even without `/EF` or a JPX container.
  The library reports `EmbeddedFiles` and `JPEG2000` respectively. Full
  JPX baseline conformance remains outside these checks.
- The [Ghostscript X-1a input](../../../README.md#check-a-pdfx-1a-declaration)
  passes the family selector without XMP. It fails the specific 2001
  target on both identification keys. The saved converter output has
  separate [preflight evidence](../../../test/fixtures/pdfx/HISTORIC-OUTPUT.md).

The fixtures demonstrate producer behavior. Compare independent preflight
results for the same edition and the same bytes before changing a rule.
