# PDF/A conversion / remediation — design

> The RGB repair (`ixxw.2`–`ixxw.4`) can rewrite images and spot alternates
> throughout the document. Check [JPEG samples](../notes/2026-12-31-pdfa-colour.md#compare-cmyk-images)
> and [spot plates](../notes/2026-12-31-pdfa-colour.md#check-the-spot-plates) after saving.

**Date:** 2026-06-29
**Status** — Implemented. The [original plan](../plans/2026-06-29-pdfa-conversion.md)
covers parts 1–3. See [current version handling](../../../README.md#check-the-saved-pdfa-version)
for the saved-output fix (`5rx`) and later part 4 support.
**Scope:** Second sub-project of the "PDF/A conformance" epic. Builds on the
PDF/A validator ([pdfavalidate.ts](../../../src/pdfavalidate.ts), shipped) to
remediate a document toward conformance, then re-validate.

## Context

The validator `doc.ValidatePdfA(level)` reports a curated, machine-decidable set
of PDF/A defects with stable rule ids. This sub-project adds the write
counterpart: `doc.ConvertToPdfA(level, opts)` mutates the live model to fix the
defects it can fix deterministically, then re-runs the validator so the returned
report is exactly as honest as the validator itself.

## Saved output

`versionPass` reads the catalog directly. On a PDF 1.4 input with no
catalog version, converting to `'1b'` records a `Version` action and writes
`/Version /1.4`. If that entry already exists, the pass leaves it alone.
The writer can raise the output version to support requested features.
For example, compressed object streams require at least PDF 1.5.

[Reopen the saved bytes](../notes/2026-12-18-standards-and-document-properties.md#check-the-saved-pdfa-version)
and compare the header, catalog and validation result. The conversion
report describes the live model before the writer selects its version.

## Original design and later extensions

The initial design covered parts 1–3. The current converter also supports
[part 4](../../../README.md#validate-and-convert-pdfa-4), optional font
embedding from registered folders and [PDF/A-1 transparency flattening](../../../README.md#flatten-transparency-for-pdfa-1).

Existing infrastructure this builds on:

- `validatePdfA(doc, catalog, level)` and the shared `ValidationIssue` /
  `ValidationReport` types ([validation.ts](../../../src/validation.ts)).
- XMP read/build ([xmp.ts](../../../src/xmp.ts)), including PDF/A identification.
- Form-field and annotation appearance generation
  ([appearance.ts](../../../src/appearance.ts), [form.ts](../../../src/form.ts),
  [annotation.ts](../../../src/annotation.ts)); `doc.FlattenForm` /
  field appearance regeneration already exist.
- Simple-font encodings and the Adobe-glyph-name→Unicode resolver
  ([encoding.ts](../../../src/encoding.ts)) for `/ToUnicode` synthesis.

## Goals

1. `doc.ConvertToPdfA(level, opts?)` accepts a [PDF/A target](../../../README.md#check-the-saved-pdfa-version)
   and returns a `ConversionReport` describing applied repairs and
   remaining errors.
2. The report's `unresolved` is **exactly** the set of `ValidatePdfA(level)`
   errors remaining after conversion — conversion never claims a fix the
   validator would not confirm.
3. Destructive removals are on by default (so output actually converges) and
   recorded; `opts.preserve` opts specific categories out (they then appear as
   `unresolved`).

## Limits

- A missing font program can still produce `FontEmbedded` when no
  compatible program is available for embedding.
- Eligible pages with transparency can be rasterized for part 1 with
  `flattenTransparency`. Any signature field suppresses that pass.
- The converter has no general transcoding pass for `LZW` or `ImageFilter`.
- External streams (`ExternalStream`), reference XObjects (`ReferenceXObject`),
  a malformed `/ICCBased` component count (`ICCBasedN`) and a missing
  `/CIDSet` (`FontCIDSet`) can require separate repairs.
- A level `a` target alone cannot supply the structure of an untagged document.
- The original conversion assumed plaintext output. [Current saves](../../../README.md#open-encrypted-pdfs)
  preserve supported encryption by default. For an unsigned encrypted input,
  explicitly save a plaintext copy with `incremental: false, encrypt: false`
  and revalidate the reopened bytes for the `Encryption` rule.

## Approach

New module `src/pdfaconvert.ts` exposes
`convertToPdfA(doc, catalog, level, opts): ConversionReport`. The facade
`Document.ConvertToPdfA(level, opts)` supplies the catalog (mirroring
`ValidatePdfA`).

The engine runs an ordered list of remediation passes. Each pass is a pure-ish
function `(ctx) => ConvertAction[]` that mutates the live model and returns the
actions it performed; the engine concatenates them into `applied`. Passes
self-gate by part/level and consult `opts.preserve`. After all passes:

```
applied = passes.flatMap(run)
unresolved = validatePdfA(doc, catalog, level).Errors
report = { applied, unresolved, passed: unresolved.length === 0 }
```

A per-run context carries the resolved catalog, parsed `{ part, level }`, the
resolved ICC profile (caller's or bundled sRGB), the `preserve` set, and a bound
`resolve`.

Rejected alternatives: a separate "what changed" diff mechanism (the validator
re-run is simpler and authoritative); producing a new `Document` rather than
mutating in place (inconsistent with the library's live-mutation model).

## Public API

```ts
ConvertToPdfA(level: PdfALevel, opts?: ConvertOptions): ConversionReport;
ConvertToPdfAAsync(level: PdfALevel, opts?: ConvertOptions): Promise<ConversionReport>;
```

[ConvertOptions](../../../src/pdfaconvert.ts) includes the output-intent
profile, categories to preserve, font embedding, transparency flattening
and operation controls. Both methods share the same sequence of passes.
[ConversionReport](../../../src/conversion.ts) records the actions in
`applied`, the remaining validation errors in `unresolved` and the optional
font report in `fontEmbedding`. A successful report has `passed === true`.
Check warnings separately with `ValidatePdfA`.

By default, the [bundled Standard-14 pass](../../../README.md#check-bundled-substitutes-in-pdfa)
records successful substitutions under `applied` with rule `FontEmbedded`.
The `fontEmbedding` report is present for the opt-in registered-font pass.
For `29z6.6`, [compare an absent width table with incompatible widths](../notes/2026-12-14-font-unembedding.md#convert-after-removing-the-program)
and exercise `preserve: ['fontEmbedding']` on a fresh copy.

## Remediation passes

The tables summarize the original passes. See [the implementation](../../../src/pdfaconvert.ts)
for the current ordering and part-specific conditions.

### Additive / clearing (no data loss)

| pass | rules | behavior |
|---|---|---|
| identification XMP | `Metadata`, `PdfaIdentification`, `XmpInfoConsistency` | merge XMP: set `pdfaid:part`/`conformance` for the target; copy `/Info` `Title`/`Author`/`Subject`/`Keywords` into the matching XMP fields so they agree |
| output intent | `OutputIntent`, `DeviceColorWithoutIntent` | if no PDF/A `/OutputIntents` entry, add one (`/S /GTS_PDFA1`, `/OutputConditionIdentifier`, `/DestOutputProfile` = the resolved ICC stream) |
| version | `Version` | Set catalog `/Version` to 1.4 for part 1, 1.7 for parts 2 and 3, or 2.0 for part 4. Skip only an exact catalog match. [Verify the saved header](../notes/2026-12-18-standards-and-document-properties.md#check-the-saved-pdfa-version) (`5rx`). |
| file id | `FileID` | if the trailer has no `/ID`, generate a 16-byte id pair |
| annotation flags | `AnnotationFlags`, `AnnotationOpacity` | set the Print bit, clear Hidden/NoView/Invisible on every annotation `/F`; set `/CA`→1 (part 1) |
| forms | `NeedAppearances` | regenerate field appearances, then set AcroForm `/NeedAppearances` false (delete the key) |
| annotation appearances | `AnnotationAppearance` | generate `/AP /N` for fields and stamp/markup annotations via the appearance layer; annotations it cannot build are left for the validator to report |
| cosmetic | `BlendMode`, `ImageInterpolate`, `RenderingIntent`, `FontEncoding` | reset non-standard ExtGState `/BM`→`/Normal`; image `/Interpolate`→false; non-standard rendering intents (image `/Intent` and content `ri` operands)→`/RelativeColorimetric`; drop `/Encoding` from symbolic TrueType fonts |
| toUnicode (level u) | `ToUnicode` | for each simple font lacking `/ToUnicode` that has a standard or `/Differences` encoding, synthesize and attach a `/ToUnicode` CMap from the encoding→Unicode tables; fonts that cannot be mapped are left to the validator |

### Removals (default on; `opts.preserve` opts out, then reported unresolved)

| pass | category | rules | behavior |
|---|---|---|---|
| javascript/actions | `javascript` | `Actions`, `AdditionalActions` | delete prohibited actions from `/OpenAction`, annotation/field `/A`, every `/AA` slot, and the `/Names /JavaScript` tree; part 1 deletes `/AA` entirely |
| multimedia annots | `multimedia` | `AnnotationSubtype` | remove `/Movie`/`/Sound`/`/Screen`/`/3D`/`/RichMedia` annotations from their pages' `/Annots` |
| xfa | `xfa` | `XFA` | delete `/AcroForm /XFA` |
| optional content | `optionalContent` | `OptionalContent` (part 1) | delete catalog `/OCProperties` and `/OCGs`/`/OCMD` `/OC` keys on XObjects/annotations (best-effort; marked-content `/OC … BDC` left in place, harmless once `/OCProperties` is gone) |
| embedded files | `embeddedFiles` | `EmbeddedFiles` | part 1: remove the `/Names /EmbeddedFiles` tree and `/FileAttachment` annots; parts 2/3: set `/AFRelationship` (default `/Unspecified`) on each spec lacking one |
| postscript xobjects | `postScript` | `PostScriptXObject` | remove `/Subtype /PS` XObjects from resources |

### Remaining errors

Inspect `unresolved` for problems such as external streams, invalid ICC
component counts and missing font programs. A preserved category can
leave an error in the report. Saving with an incompatible option can
also introduce a new error after a successful conversion.

## Enabling changes

- **`xmp.ts`** — add `pdfaPart?: number` and `pdfaConformance?: string` to
  `XmpMetadata`; `buildXmp` emits an `rdf:Description` carrying
  `xmlns:pdfaid` + `pdfaid:part`/`pdfaid:conformance` when set; `readXmp` parses
  them back (so round-trips and `XmpUpdate` work). Additive; existing callers
  unaffected.
- **`src/srgb.ts`** — a committed public-domain sRGB ICC profile as a base64
  constant plus a decoder to `Uint8Array` and its `n` (3). Data, not a runtime
  dependency. Used as the default `iccProfile`.
- **`src/pdfaconvert.ts`** — the engine, passes, and `ConvertToPdfA` types.
  Depends on `validation.ts`, `pdfavalidate.ts` (re-validate), `xmp.ts`
  (identification), `appearance.ts`/`form.ts` (appearances), `encoding.ts`
  (`/ToUnicode` synthesis), `srgb.ts` (default profile), `content.ts` (rewriting
  `ri` operands).

## Module boundaries

- `pdfaconvert.ts` owns the passes and report assembly; each pass is an
  independently-testable function with no shared mutable state beyond `ctx` and
  the document it mutates.
- `document.ts` gains only the thin `ConvertToPdfA` wrapper and the
  `ConvertOptions`/`ConversionReport` re-exports.
- `index.ts` exports `ConvertOptions`, `ConvertAction`, `ConversionReport`,
  `ConvertCategory`.
- `/ToUnicode` synthesis and the `ri`-operand content rewrite live in small
  helpers within `pdfaconvert.ts` (or `pdfaconvert-tounicode.ts` if the CMap
  builder grows past ~60 lines), keeping the main engine file focused.

## Testing (TDD)

Reuse `test/helpers/build-pdfa-pdf.ts`. New `test/pdfaconvert.test.ts`:

- **Per remediable rule:** build the violating fixture, `ConvertToPdfA`, assert
  (a) a `ConvertAction` with the expected `rule` is in `applied`, and (b) a
  fresh `ValidatePdfA(level)` no longer reports that rule.
- **Removals:** assert the prohibited construct is gone and recorded; with the
  matching `opts.preserve` entry, assert it is **kept** and instead appears in
  `unresolved`.
- **Report-only rules:** build a fixture (e.g. non-embedded font), convert,
  assert the rule is in `unresolved` and `passed === false`.
- **Identification round-trip:** convert a titled fixture; re-open the saved
  bytes; assert `GetXmp()` carries the pdfaid part/conformance and the title
  matches `/Info`.
- **Version round-trip (`5rx`).** Convert a PDF 1.4 fixture without a catalog
  version to `'1b'`. Verify `%PDF-1.4` and a passing report on reopen.
  Repeat with compressed object streams and expect the `Version` error.
- **Full round-trip:** take a messy-but-achievable fixture (device color, no
  output intent, JS action, `/NeedAppearances`, multimedia annot, missing
  `/ID`), `ConvertToPdfA('2b')`, then `Save()`→`Open()`→
  `ValidatePdfA('2b').Passed === true`.
- **Level u:** a simple font without `/ToUnicode` (standard encoding) converts so
  `ToUnicode` clears at `2u`.

`npm run typecheck` and `npm test` green before close.

## Documentation

The [archive copy example](../../../README.md#validate-and-convert-pdfa-4)
compares the input, conversion and reopened validation reports. The
[save comparison](../../../README.md#check-the-saved-pdfa-version) shows
how a writer option can change the final result.
