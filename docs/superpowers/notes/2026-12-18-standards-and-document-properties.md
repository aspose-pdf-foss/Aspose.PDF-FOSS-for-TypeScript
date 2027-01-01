# Standards and document property verification

Epic `72nc` covers PDF/A-4 validation and conversion, viewer and page
settings, declared artifacts and extracting embedded pictures. Test the
stored PDF separately from the mutable document. Viewer settings express
requests, so an unchanged viewer window alone says little about the bytes.
For PDF/A-3 file repair, invoices and raw XMP, see the
[archival repair checks](2026-12-30-archival-repair-and-invoices.md).

## Compare summary and namespace reads

For `rwn`, use [`readDocumentProperties`](../../../README.md#compare-xmp-and-info-without-editing)
on a PDF without catalog metadata first. Expect `hasPacket: false`.
Next, call `SetMetadata({ title: 'Info' })` and then use `SetXmpRaw`
with the UTF-8 bytes of this packet. Save and reopen before comparing.

```xml
<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"
        xmlns:xmp="http://ns.adobe.com/xap/1.0/"
        xmlns:pdf="http://ns.adobe.com/pdf/1.3/"
        pdf:Keywords="quarterly" xmp:CreatorTool="Recorder">
      <dc:title><rdf:Alt>
        <rdf:li xml:lang="fr">Budget FR</rdf:li>
        <rdf:li xml:lang="x-default">Budget</rdf:li>
      </rdf:Alt></dc:title>
      <dc:creator><rdf:Seq>
        <rdf:li>Doe, Jo</rdf:li><rdf:li>Li &amp; Co</rdf:li>
      </rdf:Seq></dc:creator>
      <dc:subject><rdf:Bag><rdf:li>proof</rdf:li></rdf:Bag></dc:subject>
      <xmp:CreateDate>2026-03-01T10:00:00+05:00</xmp:CreateDate>
      <xmp:ModifyDate>pending</xmp:ModifyDate>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
```

The Info title remains `Info`. `GetXmp().title` is the first item,
`Budget FR`. The URI lookup returns `Budget` with `asText()` and
`Budget FR` with `asText('fr')`. On a separate copy,
`SyncMetadata('xmpToInfo')` chooses `Budget`. A raw write lets the
test control item order. Structured title writes place `x-default` first.

The summary keeps `['Doe, Jo', 'Li & Co']`, `['proof']`, keywords
`quarterly` and creator tool `Recorder`. The creation date represents
`2026-03-01T05:00:00.000Z`. The modification date stays `'pending'`.
Use [the typed reader](../../../src/xmpvalue.ts) for the original ISO
spelling and [the byte API](../../../README.md#copy-the-original-xmp-packet)
to retain the packet encoding.

For each row replace the title element above and reopen fresh bytes.
The URI lookup uses `http://purl.org/dc/elements/1.1/` and `title`.

| Change | `GetXmp().title` | `GetXmpValue(…).asText()` |
|---|---|---|
| Bind `d` to the Dublin Core URI and use `d:title` around the same Alt. | `undefined` (`p86s`) | `Budget` |
| `<dc:title xmlns:dc="urn:example:other">Other</dc:title><dc:title>Current</dc:title>` | `Other` (`p86s`) | `Current` |
| `<!-- <dc:title>Obsolete</dc:title> --><dc:title>Current</dc:title>` | `Obsolete` (`rk8e`) | `Current` |
| `<dc:title><![CDATA[North & West]]></dc:title>` | `undefined` (`a2h1`) | `North & West` |
| `<dc:title>North &amp; West</dc:title>` | `North & West` | `North & West` |
| `<dc:title></dc:title>` | `undefined` | Empty string |

Also try `<dc:creator><rdf:Seq/></dc:creator>`. The summary omits
`authors`, while `asArray()` returns `[]`. An empty `pdf:Keywords`
element yields an empty string in the summary. Check the packet
before interpreting a missing summary property as a request to delete it.

## Shared document properties

Run [the two-store example](../../../README.md#mirror-document-properties)
for `82q`. Open the saved bytes and check `GetMetadata()` and `GetXmp()`
independently. The title changes in both, the author list stays ordered,
and deleting `description` removes `/Subject`. The `dc:subject` bag
and the custom Info key `Dept` remain. Confirm the catalog's `/Metadata`
stream has `/Type /Metadata` and `/Subtype /XML`.

For `tum`, [edit a reviewer's name](2026-12-19-interactive-actions-and-stamps.md#edit-and-exchange-a-saved-review)
and verify that both document author fields retain their original values.
Repeat in reverse with `ClearMetadata()`. The sticky note keeps its author.

For `q8t`, check [both stores on a merged PDF](2026-12-19-whole-document-merge.md#compare-merged-metadata)
and [each store on a PDF/X-4 copy](#clear-metadata-on-a-print-copy).
The [raw packet tests](../../../test/xmp-raw.test.ts) also cover a stream
shared with a page and the effect of an incremental save.

- Set only an Info custom key in a fresh document. `GetXmpRaw()` should
  still return `undefined`. Set a shared title to create a packet.
- Mirror `D:20240603123045+02'00'` to `2024-06-03T12:30:45+02:00`.
  Compare the stored strings for the offset. A JavaScript `Date` alone
  only establishes the instant.
- Start with a multilingual packet. A title edit changes `x-default`
  and preserves the other translations. Check [RDF preservation](../../../test/xmp-preserve.test.ts)
  independently of formatting or prefix changes.
- Replace only the raw packet. Verify that Info retains its old title
  until `SyncMetadata('xmpToInfo')`. Compare `changed` and `skipped`,
  including the [missing-field and bad-date cases](../../../test/metadata-sync.test.ts).

Check author boundaries with `SetXmp({ authors: ['Doe, Jane', 'John Roe'] })`.
The reopened list still has two items. Writing the Info string back
with `SetMetadata({ author: doc.GetMetadata().author })` splits it into
`Doe`, `Jane` and `John Roe`. An explicit sync on the original pair
reports no changes because it compares the joined names.

For `7mrf`, start a fresh document and apply
`SetMetadata({ title: 'Sales', custom: { Title: 'Draft' } })`.
After saving, Info reads `Draft`, XMP reads `Sales`, and the custom
map is empty. The [Info writer](../../../src/metadata.ts) applies
custom keys last. On this fixture `SyncMetadata('xmpToInfo')` reports
`changed: ['title']` and restores `Sales` to Info.

[Compare sync with PDF/A conversion](2026-12-31-xmp-data-model.md#compare-synchronization-directions)
for two additional cases. Without the space in `Doe,Jane`, sync can
report a change on every call (`egqs`). Even with the space, the
identification pass can turn both creators into one entry (`3wmn`).
Compare the typed sequence after reopening.

### XMP-only edits on PDF/A-4

Open [`buildPdfaPdf({}, 4)`](../../../test/helpers/build-pdfa-pdf.ts)
anew for each row. Save in full, reopen and compare the title, subject
bag, trailer and `ValidatePdfA('4').Errors`. The original XMP title
is `Clean`. The trailer has no `/Info` and the catalog has no `/PieceInfo`.

| Operation | XMP title | XMP subjects | Info entry | Validation errors |
|---|---|---|---|---|
| Save only | Clean | Absent | Absent | None |
| `SetXmp({})` | Clean | Absent | Empty dictionary | `InfoRestriction` |
| `SetXmp({ subjects: ['Sales'] })` | Clean | Sales | Empty dictionary | `InfoRestriction` |
| [`setReportTopics(doc)`](../../../README.md#mirror-document-properties) | Clean | Sales | Absent | None |

All four return an empty `GetMetadata().custom` map. That alone cannot
distinguish an absent dictionary from an empty one (`c2pf`). See the
[part 4 validation tests](../../../test/pdfa4-validate.test.ts).

On a fresh copy, `SyncMetadata('infoToXmp')` reports `changed: ['title']`
and removes `Clean`. To test translations, set `dc:title` with
`SetXmpValue` to `{ lang: { 'x-default': 'Title', fr: 'Titre' } }`,
call `ClearInfo()`, then sync from Info. The whole property disappears,
including `fr`. Updating the default text of an existing property
preserves the other languages.

## Check the saved PDF/A version

Check [colour repairs](2026-12-31-pdfa-colour.md) on the same saved copy. An RGB intent
can leave a CMYK image unresolved even when the version is correct.

Issue `5rx` surfaced after an in-memory PDF/A-1 conversion passed.
The saved file started with `%PDF-1.7`. Keep the matching-header case
in [the conversion tests](../../../test/pdfaconvert.test.ts). Open
`buildPdfaPdf({ headerVersion: '1.4' }, 1)` from the
[PDF/A fixture](../../../test/helpers/build-pdfa-pdf.ts), convert to
`'1b'` and check `passed`. The catalog should now specify `/Version /1.4`.
Save in full, check the first eight bytes and reopen. No `Version` error
should appear in `ValidatePdfA('1b').Errors`.

Repeat with a 1.7 header and an existing catalog `/Version /1.4`, then
with a 2.0 header and no catalog version. Both full saves should start
with `%PDF-1.4`. Check the `Version` action in `conversion.applied` too.
An exact catalog match skips the write, even if the input header differs.

On the matching-header fixture, try `Save({ compressed: true })` as a
negative control. The header and reopened catalog both say 1.5 and
`ValidatePdfA('1b')` reports `Version`. The live document stays at 1.4.
Save it again with ordinary settings and then with `linearized: true`.
Both outputs reopen at 1.4 and pass. This isolates the writer's
minimum version from the converter's target.

The [README helper](../../../README.md#check-the-saved-pdfa-version) returned
`%PDF-1.4` for `'1b'`, `%PDF-1.7` for `'2b'` and `'3b'`, and `%PDF-2.0`
for `'4'` with the corresponding part fixtures. Each reopened `Version`
agreed with its header and each report passed the library's checks.
[Save option tests](../../../test/save-version.test.ts) cover features
that raise the minimum output version.

```sh
npm test -- test/pdfaconvert.test.ts test/save-version.test.ts
```

## PDF/A-4

Run [`archiveCopy`](../../../README.md#validate-and-convert-pdfa-4) on an
unsigned, unencrypted two-page document. Check the original findings,
the actions and remaining errors after conversion, and the warnings on
the reopened bytes. Keep the tests for [earlier parts](../../../test/pdfa-backport.test.ts)
alongside the part 4 cases because the levels share some rules.

| Issue | What to check | Source and tests |
|---|---|---|
| `72nc.1` | Compare the same input at `'2u'`, `'4'`, `'4e'` and `'4f'`. Check PDF version, identification XMP, file specifications, actions, annotations and graphics. Keep warnings separate from errors. | [Validator](../../../src/pdfavalidate.ts), [level comparisons](../../../test/pdfa4-validate.test.ts), [validation design](../specs/2026-09-04-pdfa4-validation-design.md) |
| `72nc.2` | Inspect the serialized header and XMP packet, reopen and run validation again. Check the repair list even when the file still fails. | [Converter](../../../src/pdfaconvert.ts), [conversion tests](../../../test/pdfaconvert.test.ts), [conversion design](../specs/2026-09-04-pdfa4-conversion-design.md) |

- **Identification** — Expect `%PDF-2.0`, part 4 and revision 2020.
  Base conformance omits the property. An empty value is a
  `PdfaIdentification` error. Expect `E` or `F` for the two specializations.
  Check accessibility separately. The part 4 validator has no level A.
- **Metadata** — Set a title and a custom information entry. Check the
  mirrored title in XMP after conversion. Custom fields may be lost.
  Without catalog `/PieceInfo`, remove even an empty `/Info`. With it,
  keep at most `/ModDate`. Repeat with `preserve: ['info']` and check for
  `InfoRestriction` on an incompatible dictionary.
- **Embedded files** — With no catalog `/Names /EmbeddedFiles` entry,
  expect `EmbeddedFilesRequired` at `'4f'`. Add a [document attachment](../../../README.md#embed-files-and-attachments),
  repeat, and compare the payload and filename after saving. Check missing
  `/UF`, `/AFRelationship` and stream `/Subtype` repairs. The fallback MIME
  type is `application/octet-stream`. At base `'4'` the validator warns
  that it did not verify conformance of the embedded file.
- **Actions and annotations** — Compare JavaScript with Launch actions.
  Part 4 keeps the JavaScript opening action and named scripts by default.
  It removes Launch actions and [catalog event bindings](2026-12-18-authoring.md#catalog-actions).
  Check 3D, RichMedia and SetOCGState at `'4e'` and at the base level. Check the
  ToggleNoView flag, widget `/A` and appearance entries outside `/N`.
- **Catalog and graphics** — Check removal of `/NeedsRendering`,
  `/Requirements`, `/AlternatePresentations`, page `/PresSteps` and
  non-DocMDP permissions. Exercise unnamed optional-content configurations,
  ExtGState `/TR`, `/HTO`, non-default `/TR2`, halftone names, image
  alternates and OPI entries. Check surplus PDF/A intents and external
  profile references separately from [device colour repair](../../../test/pdfa-convert-color.test.ts).

### Compare file registrations

Start each run with a fresh Letter page. Use a one-byte payload and
compare `GetAssociatedFiles()`, `GetAttachments()` and `page.Annotations`
on the reopened output. Save even the failed conversions for this diagnostic
because a failed report can accompany a changed document.

| Input | Target | Reopened result |
|---|---|---|
| No file | `'4f'` | `EmbeddedFilesRequired`. Both file collections are empty. |
| Icon created with `relationship: 'Source'` alone | `'4f'` | The icon is gone. One catalog association remains and the empty name tree lookup still gives `EmbeddedFilesRequired`. |
| `AddAttachment` | `'4f'` | One named file and one association. The payload survives and validation passes. |
| `AddAttachment` | `'4'`, `'4e'` | Both passed with the same payload. Only the base level reported `EmbeddedFileConformance` on this fixture. |

The three named-file runs wrote a `%PDF-2.0` header. Compare the
[PDF/A-3 cases](2026-12-30-archival-repair-and-invoices.md#associated-files)
before changing how a name-tree entry or an annotation contributes to `/AF`.

The validation and conversion tests share the library validator. Agreement
within this suite covers the implemented rules. An independent conformance
assessment requires a separate validator.

## Compare PDF/X repairs

For `i9n`, use [the print-copy example](../../../README.md#validate-and-convert-a-pdfx-print-copy).
Compare `ValidatePdfX(level).Errors` on an unmodified input with
`ConvertToPdfX(level).unresolved` on a separate copy. For diagnostics,
save even a failed conversion to memory with `incremental: false` and
`compressed: false`, reopen and inspect both errors and warnings.
The conversion already changed the document. Discard failed copies.

On a 120×60 page, draw a red rectangle over the left half, repeat
with `setOpacity(0.5)` before painting, then make a third input with
only `AddText('Sample', 10, 20)`. For each file start from saved bytes.
With the default conversion options the following rules remained
both in memory and after reopening. None of these inputs produced warnings.

| Input | `'1a'` | `'3'` | `'4'` |
|---|---|---|---|
| Red rectangle | `ProhibitedColor` | None | None |
| Red rectangle at 50% opacity | `ProhibitedColor` and two `Transparency` errors | Two `Transparency` errors | None |
| Default text | `FontEmbedded` and `ProhibitedColor` | `FontEmbedded` | `FontEmbedded` |

### Check the active colour space

Use [`buildSvgPdf`](../../../test/helpers/build-svg-fixtures.ts) with
`/SpotRGB cs 1 0 0 sc 0 0 60 60 re f` and page resources
`<< /ColorSpace << /SpotRGB /DeviceRGB >> >>`. With `convertColor: true`,
read `Pages[0].Contents` after reopening. A direct `/DeviceRGB cs`
becomes `/DeviceCMYK cs` with `0 1 1 0 sc`. The named selector remains
`/SpotRGB cs` but receives the same four operands. Repeat with `/Lab1`
mapped to `[/Lab << /WhitePoint [0.9505 1 1.089] >>]` for the same
mismatch. The [operator rewrite](../../../src/pdfxcolor.ts) uses the
operand count alone for `sc`. Both named cases pass `'3'` and retain
`ProhibitedColor` under `'1a'` (`y0m4`).

### Compare hidden artwork

Start each run with the same [red and blue rectangles](2026-12-19-layer-removal.md#check-authored-layers).
Compare the right-hand pixel after a full save. It starts white.

| Target and operation | Remaining errors | Right side |
|---|---|---|
| `'3'` with defaults | None | Blue (`y9pg`) |
| `'1a'` with `convertColor: true` | None | Blue (`y9pg`) |
| `'3'` with `preserve: ['optionalContent']` | `OptionalContent` | White |
| `FlattenLayers()` first, then `'3'` | None | White |
| `'4'` with defaults | None | White |

This example checks a single hidden drawing. For mixed visible and hidden
content [compare text advances and clipping](2027-01-01-optional-content.md#compare-the-flattened-page)
after flattening and before conversion.

On the first two runs, [conversion](../../../src/pdfxconvert.ts)
deletes `/OCProperties`, the only entry inspected by the
[optional content rule](../../../src/pdfxvalidate.ts). The original
`BDC` blocks and page property references survive. The flattening
control reports one hidden section, one unwrapped section and zero
unresolved items. Compare [conversion tests](../../../test/pdfxconvert.test.ts)
with [validation tests](../../../test/pdfxvalidate.test.ts) and run
independent production preflight on the intended output.

## PDF/X identification

Run the [family checks](../../../README.md#check-pdfx-3-and-pdfx-4-identification)
before testing output conditions. In `34f`, the X-3:2002 file passes
`ValidatePdfX('3')` with `GetXmp().raw === undefined`. In `34i`, the X-4
file passes `ValidatePdfX('4')` with `GetXmp().pdfxVersion === 'PDF/X-4'`.
Check the [negative controls and evidence limits](../../../test/fixtures/pdfx/PROVENANCE.md#compare-x-3-and-x-4-identification)
as well. Both PDFs carry profiles. [Qoppa](../../../test/fixtures/pdfx/HISTORIC-OUTPUT.md)
accepted the original X-3 file and [callas](../../../test/fixtures/pdfx/PROVENANCE.md#callas-preflight)
reported no findings on the original X-4 file.

Use [the declaration controls](../../../test/fixtures/pdfx/PROVENANCE.md#change-one-declaration-at-a-time)
to separate errors from warnings. Setting the X-3 file's XMP to
`PDF/X-3:2003` gives a warning only under the dated `'3:2002'` selector.
On the X-4 file, deleting the Info version alone leaves the result
unchanged. Check [the XMP namespace](../../../test/fixtures/pdfx/PROVENANCE.md#check-the-xmp-namespace)
if the URI lookup and the validation result disagree (`r1ey`).

### Page geometry on the Ghostscript files

Both [originals](../../../test/fixtures/pdfx/PROVENANCE.md#compare-x-3-and-x-4-identification)
declare `MediaBox`, `TrimBox` and `BleedBox` as `[0, 0, 595, 842]`.
There is no explicit crop. Starting from a fresh file for each row,
assign `[18, 24, 577, 818]` to the indicated property. Reopen a
full save and run the original family check, `'3'` or `'4'`.

| Property changed | Result on both files |
|---|---|
| `MediaBox` | One `PageGeometry` error. The original bleed extends beyond the sheet. |
| `CropBox` | No findings. Only the visible area changes. |
| `TrimBox` | No findings. The new trim fits inside the bleed. |
| `ArtBox` | One `PageGeometry` error. The page now declares both trim and art. |

The [saved-file example](../../../README.md#check-pdfx-after-changing-page-boundaries)
uses the first row. The [validator](../../../src/pdfxvalidate.ts)
checks actual print entries. An effective `ArtBox` from the getter's
crop fallback does not count as a declaration. These checks cover
the library's rules and leave the underlying content unchanged.

## PDF/X-4 attachments and JPEG 2000

Run `npm test -- test/pdfx` and compare the [six generated inputs](../../../test/fixtures/pdfx/PROVENANCE.md#x-4-embedded-files-and-jpeg-2000)
with [`checkPressJob`](../../../README.md#check-pdfx-4-files-with-attachments-or-jpeg-2000).
The [preflight tests](../../../test/pdfx4-preflight.test.ts) exercise the
ISO 15930-7:2010 checks from `q7v`.

- Start with `control.pdf`. Check the catalog entry and the file annotation
  on separate copies. After conversion and reopening, each attachment
  still contains the byte `0x40`. Moving the annotation into the print
  area adds `Annotations`. Removing the catalog file's `/EF` instead
  gives `EmbeddedFiles` and the file specification survives conversion.
- Compare the 16 × 16 samples in `jp2.pdf` and `bare.pdf`. Both decode
  identically. Only the bare stream gives `JPEG2000`. Check that both
  this error and the missing-data error remain in `unresolved` on their
  respective inputs. A prohibited `/Crypt` filter gives `Filters` before
  the validator reads the image header.
- For `dstx`, [repeat the callas checks](../../../test/fixtures/pdfx/PROVENANCE.md#reproduce-the-callas-checks)
  on the same hashes. The X-4 profile gave zero findings on all six.
  Removing the output intent on a separate control produced one error.
  The X-4p external profile exception has separate builder tests.

### Clear metadata on a print copy

For `q8t` and `q7v`, build each [X-4 probe](../../../test/helpers/pdfx4-probes.ts)
with `pdfx4Probe(kind)` and save it. Open the original bytes afresh for
each row. Apply the indicated edit, save with `{ incremental: false }`,
reopen and collect `ValidatePdfX('4').Errors.map(e => e.rule)` before
any conversion. This keeps the original attachment and image checks
independent of repairs to the PDF/X declarations.

| Edit | `control`, `catalog`, `annotation`, `jp2` | `external` | `bare` |
|---|---|---|---|
| None | No errors | `EmbeddedFiles` | `JPEG2000` |
| `ClearInfo()` | `Trapped` | `Trapped`, `EmbeddedFiles` | `Trapped`, `JPEG2000` |
| `ClearXmp()` | `PdfxIdentification` | `PdfxIdentification`, `EmbeddedFiles` | `PdfxIdentification`, `JPEG2000` |
| `ClearMetadata()` | `PdfxIdentification`, `Trapped` | `PdfxIdentification`, `Trapped`, `EmbeddedFiles` | `PdfxIdentification`, `Trapped`, `JPEG2000` |

The control isolates the two missing declarations. The external file
still lacks an embedded stream and the bare image still lacks a JPX
container. All 18 edited files passed `qpdf --check`. That check covers
PDF structure. The rule names above come from the library's PDF/X validator.

## PDF/X output conditions

For `ww8`, run the [X-1a declaration comparison](../../../test/fixtures/pdfx/PROVENANCE.md#check-the-x-1a-declaration)
before conversion. Expect a family pass and two identification errors
for `'1a:2001'`. Reopen the converted sample and inspect both `/Info`
entries. The independent pass belongs to the saved output.
For a marked proof, [compare validation before and after flattening](../../../test/fixtures/pdfx/PROVENANCE.md#check-a-flattened-review-mark)
on a fresh copy. Use the family selector to isolate the new findings.

Run the [family and edition conversions](../../../README.md#compare-the-two-x-1a-conversion-targets)
on separate copies. The family target writes 2003. The dated target
keeps the PDF 1.3 header and writes both keys. When switching away
from the dated target, [check for leftover conformance text](../../../test/fixtures/pdfx/PROVENANCE.md#check-a-previous-conformance-value)
even if both conversion and validation succeed (`yw4x`).

For `zud`, compare [the two profile-free X-3 files](../../../test/fixtures/pdfx/PROVENANCE.md#check-the-output-condition)
with the embedded-profile control. Use `ValidatePdfX('3')` to isolate the
name check. Keep the [edition-specific checks](../../../test/fixtures/pdfx/HISTORIC-OUTPUT.md)
separate. Qoppa's X-3:2002 profile flagged CMYK and gray on both files.
The [callas X-3 run](../../../test/fixtures/pdfx/PROVENANCE.md#callas-preflight)
reported no findings on either, even though its XML preserved both
spellings. Both library selectors distinguished the two files.
When [choosing a condition](../../../README.md#choose-a-pdfx-output-condition),
check the printed job's profile requirements and the saved output.

### Compare X-3 selectors on the same inputs

Run `checkPrintCondition(pdf)` and `checkPrintCondition(pdf, '3:2002')`
on each original Ghostscript X-3 fixture. Filter by `OutputIntent`
before comparing counts. On `ghostscript-x3-noicc.pdf` the family rule
rejects the unregistered name and the edition rule asks for an embedded
profile. With the registered spelling or the embedded profile, both
counts drop from one to zero. The [real-file regression](../../../test/pdfx-real.test.ts)
checks the family selector for the two spellings. Keep this additional
edition comparison separate from independent preflight reports.

### Isolate registry metadata and profile decoding

Run the [two-selector check](../../../README.md#compare-the-pdfx-3-family-and-edition-checks)
on the original files first. For each change below start from a fresh
copy. Inspect only the `/S /GTS_PDFX` intent and count `OutputIntent`
errors. Other rules can also affect the overall result.

| X-3 control | Single change | `'3'` | `'3:2002'` |
|---|---|---:|---:|
| `ghostscript-x3-registered.pdf` | Remove `/RegistryName` | 0 | 1 |
| Same registered sample | Replace `/RegistryName` with `not-a-registry` | 0 | 1 |
| Same registered sample | Restore `http://www.color.org` | 0 | 0 |
| `ghostscript-x3.pdf` | Store the embedded profile with a direct Flate name | 0 | 0 |
| Same embedded profile | Make only the Flate name indirect | 0 | 1 |

For the last two rows, decode the original profile with document
resolution. Compress those bytes with `encodeFilter('FlateDecode', data)`
from [filters.ts](../../../src/filters.ts). Preserve the profile dictionary,
set `/Filter` to `name('FlateDecode')` or `doc.allocObject(name('FlateDecode'))`
and replace the intent's `/DestOutputProfile` with the new stream reference.
Save with `{ incremental: false, compressed: false }` and reopen. Both
profiles decode to the same 187,484 bytes using `decodeStream` with
`resolve: v => saved.resolve(v)`. The historic validator reports the
indirect variant as unreadable (`hlv6`). The same difference occurs on
`ghostscript-x1a.pdf` with `'1a:2001'`. Count identification errors separately.

Finally run [convertForPress](../../../README.md#keep-a-registered-printing-condition)
on the three original X-3 files. Both profile-free files reopen with
`FOGRA54`. The embedded control keeps its profile and `CGATS TR001`.
All three pass `'3'`. A passing conversion alone cannot identify the
press condition that was written.

### Preserve the requested printing condition

For `h1h`, pass each [registered name](../../../test/fixtures/pdfx/PROVENANCE.md#check-registered-names)
to [`buildPdfxPdf({ registeredNameOnly: true, conditionName })`](../../../test/helpers/build-pdfx-pdf.ts).
Keep the default DeviceCMYK artwork and `/RegistryName (http://www.color.org)`.
For each target count inputs with **zero `OutputIntent` errors**.
Other rules can reject the fixture's declaration for a different edition.

| Target | Accepted out of 56 | Control |
|---|---:|---|
| `'1a'`, `'3'`, `'4'` | 56 each | Surrounding spaces on `FOGRA54` pass. Lowercase `fogra54` fails. |
| `'1a:2001'`, `'3:2002'` | 56 each | Surrounding spaces fail the exact match. |
| `'4p'` | 0 | A registered name alone cannot supply the profile reference. |

The first row also accepts `IFRA30`, `CGATS TR 001 SWOP` and
`PSO_Coated_300_NPscreen_ISO12647_eci` for compatibility. Keep these out
of the registry count. Check historic intent metadata independently.

Start each conversion with a fresh `FOGRA54` input. Save with
`incremental: false` and read `/OutputConditionIdentifier` in the reopened
`/GTS_PDFX` intent. With no options, all three family conversions in
the first row passed but wrote `CGATS TR 001` (`04pv`). The `'3:2002'`
conversion kept `FOGRA54`. [Passing the name explicitly](../../../README.md#keep-a-registered-printing-condition)
kept it for `'3'` too. On a fresh Letter document, `outputCondition: 'bogus'`
produced a “registered condition” action and an unresolved `OutputIntent`
error (`50k8`). Check both the report and the actual identifier.

## Presentation and page content

For a combined check, start with two Letter pages. On the first page,
use `page.Graphics().BeginArtifact().rect(72, 700, 16, 16).fill().EndMarkedContent().apply()`.
Place the same PNG on both pages using separate `AddImage` calls. Pass
the saved bytes through the README examples in order,
`presentSlides(printPreferences(input).pdf)`, then reopen.

- The catalog requested `FullScreen` and `SinglePage`. The exit panel was
  `UseThumbs`. Print settings still included two copies and `[[1, 2]]`.
- Replacing only the first page's transition with `{ style: 'Fade' }` left
  both display times at four seconds. Only the second page retained the
  half-second Glitter effect and direction 315.
- `listArtifacts` found a scope on page 1 with no declared type and a
  measured box of `[72, 700, 88, 716]`. Check `bboxSource` before using a
  box to compare artwork in another coordinate system.

Check imported ranges against the current page count before writing them
back. The reader accepts a well-formed range extending beyond the last
page. The writer rejects it. For deletion use `null`. An empty list
currently writes an array which reads back as absent (`zaoa`).

| Issue | Reopen and compare | Implementation and tests |
|---|---|---|
| `72nc.3` | Run [`printPreferences`](../../../README.md#set-viewer-preferences). Check that deleting the toolbar flag leaves the other entries intact. Contrast a stated false with an absent value. Submit a valid key followed by an invalid range and verify neither change was written. | [Preferences](../../../src/viewerprefs.ts), [merge tests](../../../test/viewer-prefs.test.ts) |
| `72nc.7` | Set the initial mode and layout independently. Check the full-screen exit panel in the preferences dictionary. Remove both catalog keys with `null` and expect `undefined` on read. | [Catalog fields](../../../src/pagemode.ts), [mode and layout tests](../../../test/page-mode.test.ts) |
| `72nc.4` | Run [`presentSlides`](../../../README.md#add-page-transitions). Replace Glitter with Fade. Verify that direction 315 disappears while `/Dur` stays at four seconds. Check that clearing `/Dur` keeps `/Trans`. | [Transitions](../../../src/pagetransition.ts), [duration and style tests](../../../test/page-transition.test.ts) |
| `72nc.6` | Run [`listArtifacts`](../../../README.md#inspect-page-artifacts) on the [artifact fixtures](../../../test/helpers/build-artifacts-pdf.ts). Check declared versus measured bounds, reversed corners, empty scopes, nested forms and parent addresses. | [Enumerator](../../../src/artifact.ts), [scope tests](../../../test/page-artifacts.test.ts), [removal tests](../../../test/artifact-remove.test.ts) |

## Embedded images

In the two-page example above, a 2 × 1 RGB PNG with red and blue pixels
produced one `img-1.png` and no skips in a fresh directory. Its bytes
matched `firstPicture(input).bytes`. Compare against `image.Save().bytes`
because the PDF writer and image encoder can change the original PNG
container. The artifact example reports page 1 for the first page.
A skipped image on that page reports index 0.

Start with [the image resource fixture](2026-12-17-image-placement-and-raster-tools.md#enumerate-image-resources)
to check names, masks and codec bytes before exporting files.
For [packed JBIG2 scans](2026-12-18-jbig2-decoding.md#export-the-decoded-image),
compare the default result with explicit PNG export. Only the latter
produces an image for the three `8t9` fixtures (`sd53`).

| Issue | Reopen and compare | Implementation and tests |
|---|---|---|
| `72nc.5` | Compare an unmasked JPEG byte for byte with [`firstPicture`](../../../README.md#export-embedded-images-to-files). Check alpha in a masked PNG and white compositing when forcing JPEG. Match bytes, media type and suffix. | [Image handle](../../../src/image.ts), [encoder](../../../src/imagehref.ts), [encoding tests](../../../test/image-save.test.ts) |
| `72nc.8` | Embed identical pictures as distinct XObjects on two pages. Expect one written path. Mix one failing image with valid neighbours and check the zero-based page, name and reason. A write failure rejects the batch and leaves earlier files in place. | [Node helper](../../../src/node.ts), [file tests](../../../test/node-images.test.ts) |

Use the [raster output checks](2026-12-18-raster-output.md) for whole-page
rendering and the [placement checks](2026-12-17-image-placement-and-raster-tools.md)
for individual draws. Resource enumeration excludes inline operators.

## Run the checks

```sh
npm test -- test/xmp.test.ts test/xmp-mirror-dates.test.ts test/xmp-preserve.test.ts test/xmp-raw.test.ts test/metadata-sync.test.ts test/node-metadata.test.ts
npm test -- test/pdfa4-validate.test.ts test/pdfaconvert.test.ts test/pdfavalidate.test.ts test/pdfa-backport.test.ts test/pdfa-convert-color.test.ts
npm test -- test/document-viewerprefs.test.ts test/viewer-prefs.test.ts test/page-mode.test.ts test/page-transition.test.ts test/page-artifacts.test.ts test/artifact-remove.test.ts test/image-save.test.ts test/node-images.test.ts
```
