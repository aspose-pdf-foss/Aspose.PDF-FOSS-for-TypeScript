# Archival repair and hybrid invoices

Epic `6x6h` covers associated files, CII invoice envelopes, font repair,
selected-page rasterization and exact XMP packets. For PDF/A-4 targets,
see [the part 4 comparison](2026-12-18-standards-and-document-properties.md#pdfa-4).
The checks below exercise this library's validator. They do not establish
external PDF/A conformance or validate the invoice amounts, schema or tax rules.

If the invoice still reports `DeviceColorWithoutIntent`, compare its
[page colours and output profile](2026-12-31-pdfa-colour.md#compare-the-intent-and-its-profile).
For PDF/A-1 input, [check the page group](2026-12-31-pdfa-colour.md#compare-page-groups)
before replacing vector content with a raster image.

## Associated files

For `6x6h.1`, start with the [imported file fixtures](../../../test/pdfa3-associated-files.test.ts).
Compare [both attachment collections](../../../README.md#embed-files-and-attachments)
and the page annotation before conversion and after a standalone save and reopen.

| Origin | Where to look |
|---|---|
| `AddAttachment` | Name tree and catalog `/AF`. Both entries refer to one file specification. |
| `AddFileAttachment` with defaults | Annotation `/FS` only. |
| Icon with `relationship: 'Source'` | Annotation and catalog `/AF`. The catalog entry alone does not populate the attachments panel. |
| Icon with `addToCatalog: true` | Annotation, name tree and catalog share the same file. |

[PDF/A-3 repair](../../../src/associatedfile.ts) follows reachable references.
Compare identities **within** the reopened document. Verify that a direct
specification becomes an indirect reference at each use, that a page-local
association stays local and that a second conversion adds no duplicate
catalog entry. Replacing a named attachment can leave the old file in use by
an annotation. Check the annotation's own bytes before calling that a leak.

Compare `ConvertToPdfA('3b')` with `preserve: ['embeddedFiles']` on separate
copies. The repair can fill a missing companion filename, relationship or
MIME type. Inspect `EmbeddedFileSpec` in `unresolved` for malformed supplied
values and for an existing `/Params` missing its modification date. A conversion
timestamp would misrepresent the file's history.

## Invoice round trip

Use the [invoice tests](../../../test/hybrid-invoice.test.ts) for the namespace
and guideline fixtures (`6x6h.2`, `6x6h.3`). The small XML documents exercise
envelope detection. For an application, supply the original CII bytes and the
corresponding visual invoice to [`packageInvoice`](../../../README.md#assemble-or-replace-a-hybrid-invoice).

1. Add an unrelated receipt and a custom XMP literal. Convert the visual PDF to
   `'3b'` on a working copy. Stop on unresolved errors. For an established
   PDF/A-3 invoice, keep its existing identification.
2. Call `BuildHybridInvoice(xml)`. Check `validation.Passed`, inspect warnings
   and confirm the source still has its original attachments. A plain, unprepared
   one-page PDF returned bytes with a failing report at `'3b'`.
3. Reopen **the returned bytes**. Compare the XML with the input including BOM
   and CRLF, and compare the other attachment and custom literal separately.
   Confirm that the named and associated invoice handles share one dictionary
   and that the MIME type is `text/xml`. Altering the extracted XML must leave
   the file in the PDF unchanged.
4. Replace on each successive output. The [writer](../../../src/hybridinvoice.ts)
   chooses the convention from the guideline and, for the shared ID, the
   existing XMP namespace. Check the new name, profile, relationship and
   extension schema. An icon sharing the original file should follow the change.

The following sequence used a new Letter page, a one-byte receipt and a
PDF/A-3b conversion. Every exported PDF passed the built-in checks. Each
extracted XML matched the supplied bytes.

| Guideline ID in order | Filename | Profile | Relationship |
|---|---|---|---|
| `urn:cen.eu:en16931:2017` | `factur-x.xml` | EN 16931 | Alternative |
| `urn:zugferd.de:2p0:basicwl` | `zugferd-invoice.xml` | BASIC WL | Alternative |
| `urn:cen.eu:en16931:2017` | `zugferd-invoice.xml` | EN 16931 | Alternative |
| `urn:factur-x.eu:1p0:minimum` | `factur-x.xml` | MINIMUM | Data |

For a negative check, use two distinct candidates or an XMP conformance
level that disagrees with the XML. Expect `PdfParseError`. Test an unknown
guideline separately for `UnsupportedFeatureError`. Keep the XML depth and
item limits active. With an indirect `/FlateDecode` filter on catalog XMP,
the raw reader decodes the packet but invoice reading and replacement can
raise a parse error (`44te`). Repeat with a direct filter as the control.

## Registered fonts

For `6x6h.4`, run the [conversion font fixtures](../../../test/conversion-fonts.test.ts)
with and without [`embedFonts: true`](../../../README.md#embed-registered-fonts-during-standards-conversion).
Test both PDF/A and PDF/UA. Registration supplies candidates. On a match,
check `fontEmbedding.embedded`, then compare extracted text, glyph advances
and fragment quads after saving. For the composite case, also compare
`/W` and the CID-to-glyph mapping. For a width mismatch, restricted or
bitmap-only outlines, or unverifiable Type 1 permissions, inspect
`fontEmbedding.skipped` separately from the validator's `unresolved` errors.
The `license` skip belongs to standards conversion. Compare the same
face with the [standalone embedding checks](2026-12-30-font-management.md#embedding-checks).

Exercise the PDF/A-1 Identity-H subset missing its CIDSet, the stale optional
CIDSet cases at parts 2 and 3, and a conflicting embedded CMap writing mode.
Repeat with PDF/A `preserve: ['fontEmbedding']` to check the opt-out.

## Selected pages

For `6x6h.5`, open `constantAlphaPdf()` from the
[transparency fixtures](../../../test/helpers/build-transparency-fixtures.ts)
and append a blank Letter page. Calling
`FlattenTransparency({ pages: '2,1-2', dpi: 72 })` returned `affected: [1]`
and a single skip for page 2 with reason `no-transparency`. After reopening,
page 1 had one image and page 2 had none.

Use the [mixed selection tests](../../../test/pdfa-flatten-transparency.test.ts)
to compare rotated pixels, text positions, live annotations and skipped
page streams. Repeat with `retainText: false`. Tagged pages still skip and
a signature field anywhere still skips every selected page. On interruption
check the pages already processed. The [PDF/A-1 conversion option](../../../README.md#flatten-transparency-for-pdfa-1)
uses the same renderer with text retention and reports conversion actions.

## Exact packets

For `6x6h.6`, run the [raw packet tests](../../../test/xmp-raw.test.ts) on
both full and incremental saves. Modify the input buffer after `SetXmpRaw`
and a returned buffer after `GetXmpRaw`. Compare the next read with the
original decoded bytes. Include a filtered stream, a BOM, padding, a
zero-length packet and an absent packet. Typed edits and invoice assembly
can serialize the RDF again.

Check [independent clearing](../../../README.md#clear-document-metadata)
with a shared title and a custom Info field. Verify the untouched store
and page metadata after reopening. Test each `SyncMetadata` direction on
a fresh copy. Unlinking a store leaves earlier incremental revisions in the file.

For a property edit, [compare two existing packets](2026-12-31-xmp-data-model.md#edit-a-report-with-an-existing-packet)
by their retained values. For archival conversion, [check the schema and
value repairs separately](2026-12-31-xmp-data-model.md#check-schema-and-value-repairs).

## Run the checks

```sh
npm test -- test/pdfa3-associated-files.test.ts test/hybrid-invoice.test.ts test/conversion-fonts.test.ts
npm test -- test/pdfa-flatten-transparency.test.ts test/xmp-raw.test.ts test/metadata-sync.test.ts
```
