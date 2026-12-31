# XMP data model verification

The public [metadata guide](../../../README.md#read-and-write-xmp-metadata)
covers the catalog packet. These checks for `o6uu` separate four
questions. Can the RDF reader recover the values? Does an edit preserve
other properties? Do the shared fields agree with Info? Does the target
profile accept the saved representation?

| Issues | Design | Regression coverage |
|---|---|---|
| `o6uu.1`, `.2`, `.5` | [RDF/XML, arrays, structs and qualifiers](../specs/2026-09-23-xmp-rdf-data-model-design.md) | [Real packets](../../../test/xmprdf-real.test.ts), [qualified values](../../../test/xmprdf-qualifiers.test.ts), [XML whitespace and language inheritance](../../../test/xmprdf-conformance.test.ts) |
| `o6uu.3`, `.7` | [Edit existing packets](../specs/2026-09-23-xmp-preserve-on-write-design.md) | [Preservation](../../../test/xmp-preserve.test.ts), [prefix collisions and limits](../../../test/xmp-edit-residue.test.ts) |
| `o6uu.4`, `.9` | [Info synchronization and typed reads](../specs/2026-09-24-xmp-info-sync-design.md) | [Field comparisons](../../../test/metasync.test.ts), [dates](../../../test/pdfdate.test.ts), [accessors](../../../test/xmpvalue.test.ts) |
| `o6uu.8`, `.12` | [Typed writes](../specs/2026-09-24-xmp-typed-writes-design.md) | [Mirrors and atomicity](../../../test/xmp-set-value.test.ts), [language maps and unchanged writes](../../../test/xmpwrite-residue.test.ts) |
| `o6uu.6`, `.11` | [Extension descriptions](../specs/2026-09-24-pdfa-extension-schema-design.md) | [Packet scope](../../../test/pdfa-extension-validate.test.ts), [declared types](../../../test/pdfaext-residue.test.ts) |
| `o6uu.10`, `.13` | [Value types](../specs/2026-09-24-xmp-value-types-design.md) | [Conversions](../../../test/pdfavaluetypes-convert.test.ts), [retained qualifiers](../../../test/pdfavaluetypes-residue.test.ts) |

## Run locally

```sh
npm test -- test/xmp test/metadata-sync.test.ts test/metasync.test.ts test/pdfdate.test.ts test/qpdf-xmp.test.ts
npm test -- test/pdfa-extension-validate.test.ts test/pdfaext test/pdfavaluetypes test/readme-api.test.ts
```

On 31 December 2026 these suites and the [Markdown regression tests](2026-12-17-pdf-to-markdown.md#run-the-regression-tests)
passed together on Node.js 24.16.0 (691 tests across 46 files).
The README examples ran separately against the local TypeScript entry point.

## Edit a report with an existing packet

Use the [two-page image fixture](2026-12-17-pdf-to-markdown.md#reproduce-the-readme-examples)
and the [committed XMP packets](../../../test/fixtures/xmp/PROVENANCE.md).
The PDF is generated locally. Only the metadata comes from each fixture.
Start with a fresh `duplicated()` document for each row.

1. Install the fixture bytes using `SetXmpRaw`. Save and reopen.
   Compare `GetXmpRaw()` byte for byte with the input and confirm
   the Info title is still absent. Capture the typed properties below.
2. Run `SyncMetadata('xmpToInfo')`. Check the first report against
   the table. Then set `dc:title` with `SetXmpValue` using
   `{ lang: { 'de-DE': 'Bericht', 'x-default': 'Report' } }`.
   Use `http://purl.org/dc/elements/1.1/` as the namespace. Save again.
3. Pass those bytes to [`reviseReport`](../../../README.md#preserve-translations-and-provenance)
   with `'de'`. Expect `Bericht`, Info title `Final` and a URI ending
   in `/reports/7`. Compare `original` with the packet from step 2.
   After editing, compare the retained RDF values instead of XML bytes.
4. Pass both the input and returned PDF to [`exportReport`](../../../README.md#export-pdf-to-markdown).
   Both runs gave the same first-page string, two `figures/img-1.png`
   references and one identical 69-byte PNG. The revised title stays
   in the metadata. It adds no heading to the exported Markdown.

| Packet | First sync to Info | Compare after the edit |
|---|---|---|
| `acrobat-tutorial-sample.xmp` | Changed `title`, `creator`, `producer`, `creationDate` and `modDate`. Skipped `author`. | `xmpMM:History` still contains three ordered structs. `xmpMM:DerivedFrom` retains its fields. |
| `calibre-identifiers.xmp` | Changed `title`, `author` and `subject`. No skips. | `xmp:Identifier` remains a Bag with three items qualified by `xmpidq:Scheme` as `isbn`, `doi` and `uri`. |

Read History and DerivedFrom under `http://ns.adobe.com/xap/1.0/mm/`.
Read Identifier under `http://ns.adobe.com/xap/1.0/`. Compare the entire
`raw` value of each property before and after the edit. For Identifier,
`asArray()` exposes the three values. Use `raw.items[i].qualifiers`
on the array to check the schemes. The identifier whose scheme is
`uri` holds text. The new `review:Source` uses `rdf:resource`.

Use [exact packet copying](2026-12-30-archival-repair-and-invoices.md#exact-packets)
for byte preservation. If RDF parsing fails, the writer can reconstruct
only the fields it recovers. [Compare summary and namespace reads](2026-12-18-standards-and-document-properties.md#compare-summary-and-namespace-reads)
before editing a packet from another producer.

## Compare synchronization directions

A second `'xmpToInfo'` sync on the edited Acrobat example still skips
`author`. Its `dc:creator` is an empty Bag. A present field with no
readable author leaves the target alone. An absent field deletes the
target. The calibre example reports two empty arrays on a second sync.
See the [shared field checks](2026-12-18-standards-and-document-properties.md#shared-document-properties)
for date offsets and the [PDF/A-4 case](2026-12-18-standards-and-document-properties.md#xmp-only-edits-on-pdfa-4)
before creating Info. Use separate input copies to test each direction.

For the next checks, create an A4 document with `SetXmp({ authors })`,
save and reopen. Read the ordered items with
`GetXmpValue(dc, 'creator')?.asArray()?.map(item => item.asText())`.

| Authors | Operation | Observed result |
|---|---|---|
| `['Doe, Jane', 'John Roe']` | Repeat `SyncMetadata('xmpToInfo')` | No changes. Both items survive. |
| `['Doe,Jane', 'John Roe']` | Same sync, saving and reopening between calls | Each of three runs reports `changed: ['author']`. Both items and the exact Info string stay the same (`egqs`). |
| `['Doe, Jane', 'John Roe']` | Convert fresh copies to `'1b'`, `'2b'`, `'3b'` and `'4'` | Each conversion reports success. Each reopened sequence contains just `'Doe, Jane, John Roe'` (`3wmn`). |

The [sync planner](../../../src/metasync.ts) splits and rejoins the
Info string for comparison. The [PDF/A identification pass](../../../src/pdfaconvert.ts)
writes that string as a single creator. Retain the source sequence
when individual names matter. Splitting on commas cannot reconstruct it.

## Check typed inputs and decimal reads

- For `dc:title`, supply `{ lang: { 'de-DE': 'Bericht', fr: 'Rapport' } }`.
  With no `x-default`, `asText('en')` returns the first item, `Bericht`.
  Add `x-default` and repeat with `de` and `de-AT`. The shorter range
  matches `de-DE`. The more specific unmatched tag falls back to the
  default. Reject duplicate tags differing only in case before writing.
- Use `https://example.org/review/` for a custom namespace and `Batch`
  for the property name. Check a top-level typed property, a struct
  member and a `SetXmp({ custom })` entry separately. Replacing the
  namespace with `http://www.w3.org/2000/xmlns/` produces a reserved
  binding (`ujoe`). The library reads the typed value back. On the
  top-level case, `System.Xml.XmlDocument.LoadXml` rejected the saved
  packet's `ns1` binding and accepted the ordinary namespace control.
- Set `Total` in the review namespace to the **string** `'9'.repeat(310)`.
  On reopening, `asInt()` returns `undefined` and `asReal()` returns
  `Infinity` (`xkgd`). Check `Number.isFinite`. The [decimal reader](../../../src/xmpvalue.ts)
  rejects exponent syntax, while the [writer](../../../src/xmpwrite.ts)
  rejects a nonfinite numeric input before serialization.

## Check schema and value repairs

Run [`checkReportMetadata`](../../../README.md#check-xmp-after-pdfa-conversion)
with the following `preserve` options on separate documents. Compare
`report.unresolved` and the saved `ValidatePdfA('2b').Errors`. The
rights statement isolates the value repair because the identification
pass can already convert a scalar title when mirroring Info.

| Preserved categories | Remaining findings | Saved `dc:rights` |
|---|---|---|
| None | None | Alt with `x-default` |
| `['extensionSchemas']` | `XmpPropertyNotDescribed` | Alt with `x-default` |
| `['xmpValueTypes']` | `XmpValueType` | Simple text |
| Both | Both findings | Simple text |

For the default conversion, replace `Batch` with a Bag, URI or struct.
Each remains undescribed. A simple text property can be described
automatically. For a described property, check the declared value
type independently. The [extension tests](../../../test/pdfa-extension-validate.test.ts)
also compare catalog and object-level metadata. Run the tests on
parts 1–3 separately from part 4, which skips these two passes.
The reported results use this library's validator.
