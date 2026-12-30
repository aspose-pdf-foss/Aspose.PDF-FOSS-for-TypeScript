# FDF / XFDF form-data import & export

> **Current behaviour (upwl.6).** FDF, XFDF, JSON and XML exports can honor NoExport on request. The default still includes eligible values from flagged fields.
> [Field exchange](../../../README.md#import-and-export-form-data-fdf--xfdf) · [Verification](../notes/2026-12-18-form-template-editing.md#fdf-and-xfdf-field-values)

Issue: `aspose-pdf-foss-for-ts-e1p`
Follow-up `73p` added [annotation exchange](2026-07-20-xfdf-annotation-roundtrip-design.md).

On [hybrid input](../../../README.md#check-a-review-imported-into-a-hybrid-form)
(`txgg`) full field names select AcroForm values. A matching XFA data
path does not change that selection. Updating the native dataset requires
a separate write. A missing target field can be skipped while supported
annotations on the same page still import.

Round-trip AcroForm field values through the two standard data-exchange
formats: FDF (PDF object syntax, PDF 32000-1 §12.7.7) and XFDF (XML, ISO
19444-1). Self-contained and zero-dependency, layered on the existing
`Form`/`Field` model in `src/form.ts`.

## Scope

In scope: field values for the four settable field types (text, checkbox,
radio, choice), the `/RV` rich-text companion to `/V`, the `/F` source-file
reference, and `/ID`.

Out of scope, deliberately:

- [Annotation exchange](../../../README.md#exchange-annotations-through-fdf-or-xfdf)
  shipped separately in `73p`. Both formats use the same options and
  report arrays. Widget values stay on the field path.
- **Field reconfiguration.** `/SetFf`, `/ClrFf`, `/SetF`, `/ClrF` — an FDF may
  carry these to change a form's shape rather than fill it. Not modelled.
- **Embedded JavaScript** (`/JavaScript` in the FDF dict) and page-level FDF
  data (`/Pages`, `/Differences`).
- **Rich-text rendering.** The field appearance generator handles rendering after import.

## Architecture

The four formats share field lookup and assignment in `formdata.ts`.

| Module | Responsibility | Depends on |
|---|---|---|
| `src/formdata.ts` | Format-neutral middle. Owns *all* interaction with the form. | `document.ts`, `form.ts` |
| `src/fdf.ts` | bytes ↔ `FormData` in FDF (PDF syntax) | `lexer.ts`, `object-parser.ts`, `serialize.ts` |
| `src/xfdf.ts` | bytes ↔ `FormData` in XFDF (XML) | `xml.ts` |
| `src/formjson.ts` | Typed JSON fields and source metadata | `formdata.ts` types, `errors.ts` |
| `src/formxml.ts` | Nested AcroForm elements and repeated leaf values | `xml.ts`, `loadlimits.ts` |
| `src/xml.ts` | Node tree, escaping and raw-content passthrough | `errors.ts`, `loadlimits.ts` |

XFDF and AcroForm XML share the reader in `src/xml.ts`. XFDF nests
`<field>` elements. AcroForm XML uses the name segments themselves
as element names. Test the format modules with literal files and
the field mapping with a saved PDF.

### Data flow

```
Export:  doc --collectFormData(opts)--> FormData --writeFdf/writeXfdf--> bytes
Import:  bytes --readFdf/readXfdf--> FormData --applyFormData--> ImportReport
```

## The intermediate model

```ts
interface FormDataField {
  /** Fully-qualified field name, segments joined with '.'. */
  name: string;
  /** Source type, or 'unknown' if the input omits it. */
  type: FieldType;
  /** Always strings; length > 1 only for multi-select choice. */
  values: string[];
  /** Verbatim XHTML from /RV, when present. */
  richText?: string;
  value?: string | string[] | boolean;
  options?: ChoiceOption[];
}

interface FormData {
  fields: FormDataField[];
  /** /F — the file the data was exported from. */
  file?: string;
  /** The originating document's trailer /ID pair, hex-encoded. */
  id?: [string, string];
  annots?: AnnotData[];
  annotSkips?: SkippedAnnot[];
  radioExports?: boolean;
}
```

The `values` array contains strings because XFDF has no boolean type. A checkbox
travels as its appearance-state name (`Off`, or the widget's on-state).
`values` is an array so that multi-select choice needs no special case.

`type` is populated on the **export** path, where `fdf.ts` needs it to decide
whether `/V` is written as a name (checkbox, radio) or a string (text,
choice). On import JSON may supply the type. The other formats use
`'unknown'` and `applyFormData` resolves the type from the live form.

### Import value mapping

`applyFormData` looks up each `FormDataField.name` with `Form.Get`, then maps
by the *live* field's `Type`:

| Field type | Value passed to the setter |
|---|---|
| `text` | `values[0] ?? ''` |
| `checkbox` | For a parsed entry, `values.length > 0 && values[0] !== 'Off' && values[0] !== ''`. The string `'false'` is an on-state. |
| `radio` | Resolve the widget state name through `radioValueOfState` to obtain the export value. |
| `choice` | Pass an array for two or more values and `values[0] ?? ''` otherwise. |

An omitted field never reaches the setter. It keeps its previous value
and appears in neither report list. [Compare two imports into a checked
target](../notes/2026-12-18-form-template-editing.md#update-a-checked-box).

`Field.Value` validates the selection and updates widget state or appearance.
A rejected value produces a skip. Other fields can still be applied.
A multi-select field with one answer can therefore read back as a string.
For an empty selection, FDF can produce an invalid empty option and XFDF
can omit the field during import (`mqha`).

The [JSON and XML paths](../notes/2026-12-30-form-data-and-barcodes.md#compare-import-results)
use the same field lookup. For `2srz.1`, JSON supplies a typed `value`
directly. A stated type must match and the destination owns the options.
For `2srz.2`, XML groups sibling leaves and sets `radioExports` so radio
answers bypass state lookup. An empty leaf can become an invalid choice
while a JSON empty array clears a multi-select field.

`signature` and `pushbutton` fields are never assigned; a data file naming one
produces a `skipped` entry.

### Rich text

Export carries XHTML as `<value-richtext>` in XFDF and a string in FDF.
The FDF reader accepts a string-valued `/RV`. A stream-valued `/RV` can
lose its markup (`txwq`). Import assigns `/RV` after the plain setter
succeeds. The appearance may already have been built from the previous
markup (`729j`). Check `RichTextValue` and run `Form.GenerateAppearances()`
before saving.

See [rich text fields](../../../README.md#create-file-selection-and-rich-text-fields)
for appearance generation and fallback to `/V`.

## Public API

```ts
// document.ts
ExportFdf(opts?: ExportFormDataOptions): Uint8Array
ExportXfdf(opts?: ExportFormDataOptions): Uint8Array
ImportFdf(bytes: Uint8Array, opts?: ImportOptions): ImportReport
ImportXfdf(bytes: Uint8Array, opts?: ImportOptions): ImportReport

interface ExportFormDataOptions {
  /** Emit fields whose value is empty or Off. Default false. */
  includeEmpty?: boolean;
  respectNoExport?: boolean;
  annotations?: boolean;
  /** Value for the /F source-file reference. Omitted when absent. */
  file?: string;
}

interface ImportOptions { annotations?: boolean }

interface ImportReport {
  /** Fully-qualified names of fields that were set. */
  imported: string[];
  /** Parsed field entries that could not be applied. */
  skipped: { name: string; reason: string }[];
  /** /F from the data file, when present. */
  sourceFile?: string;
  /** /ID from the data file, when present. */
  sourceId?: [string, string];
  importedAnnots: ImportedAnnot[];
  skippedAnnots: SkippedAnnot[];
}
```

Export always skips `signature`, `pushbutton` and `unknown` fields.
Unless `includeEmpty` is set, the shared filter excludes empty lists,
a single empty string and a single `Off` value. This also suppresses
literal `Off` answers in text and choice fields (`7q8y`).

Import **reports** `/F` and `/ID` rather than enforcing them. Whether a
mismatch matters is the caller's policy, not the library's.

### Node convenience wrappers

Added to `node.ts`, following the existing `splitPdfFile` / `updateMetadataFile`
pattern:

```ts
exportFdfFile(pdfPath: string, fdfPath: string, options?: ExportFormDataOptions & FileOutputOptions): Promise<void>
exportXfdfFile(pdfPath: string, xfdfPath: string, options?: ExportFormDataOptions & FileOutputOptions): Promise<void>
importFdfFile(pdfPath: string, fdfPath: string, outPath?: string, options?: ImportOptions & FileOutputOptions): Promise<ImportReport>
importXfdfFile(pdfPath: string, xfdfPath: string, outPath?: string, options?: ImportOptions & FileOutputOptions): Promise<ImportReport>
```

**As built:** these are async, matching every existing helper in `node.ts`.

`outPath` defaults to `pdfPath` (in-place rewrite).

## Format details

### FDF

Structure: `%FDF-1.2` header, body objects, `trailer << /Root n 0 R >>`,
`%%EOF`. The catalog is `<< /FDF << /Fields [...] /F (...) /ID [<..><..>] >> >>`.

- **Writer** emits no cross-reference table. The FDF spec permits its absence
  and Acrobat omits it.
- **Reader** verifies the `%FDF-` header, then scans `N G obj … endobj`
  sequentially into an object map rather than trusting an xref. An xref table,
  if present, is skipped. `/Root` comes from the trailer dictionary.
- `/Fields` is a tree: an entry may carry `/Kids` of child fields. The reader
  flattens it, joining `/T` segments with `.`. The writer emits a **flat** list
  where each entry's `/T` is the full dotted name — legal, and what most
  producers emit.
- `/V` holds a name for a checkbox or radio button. Text and choice fields
  use a string for a single answer and an array for multiple answers.

### XFDF

```xml
<?xml version="1.0" encoding="UTF-8"?>
<xfdf xmlns="http://ns.adobe.com/xfdf/">
  <f href="form.pdf"/>
  <ids original="A1B2…" modified="C3D4…"/>
  <fields>
    <field name="name">
      <field name="first"><value>Ada</value></field>
    </field>
    <field name="langs">
      <value>en</value><value>fr</value>
    </field>
  </fields>
</xfdf>
```

- Field names nest by `.` segment: `name.first` becomes a `<field name="name">`
  containing a `<field name="first">`. The reader rebuilds the dotted name by
  concatenating ancestor `name` attributes.
- Multi-select choice emits repeated `<value>` elements; the reader collects
  all of them in document order.
- Checkbox and radio values are state names, matching the FDF `/V` name.
- `<value-richtext>` carries `/RV`.
- The reader accepts the document with or without the XFDF namespace
  declaration and ignores any namespace prefix on element names.

## Error handling

`PdfParseError` is thrown only for a container that cannot be read at all:

- FDF: missing or malformed `%FDF-` header, unparseable object syntax, no
  `/Root`, or a `/Root` with no `/FDF` dictionary.
- XFDF: malformed XML (unbalanced or unterminated tags), or no `<xfdf>` root.

Import reports the following field-level outcomes. Resource limit errors
propagate to the caller.

| Situation | Result |
|---|---|
| Name matches no field in the form | `skipped`, `"no such field"` |
| Value rejected by the setter | `skipped`, the setter's message (e.g. `"no option 'mauve'"`) |
| Field is `signature` / `pushbutton` / `unknown` | `skipped`, `"field type is not settable"` |
| Document has no AcroForm | every field `skipped`, `"document has no form"` |

Export against a document with no AcroForm returns a well-formed, empty data
file rather than throwing.

## Testing

Vitest, building on the existing `test/helpers/build-form-pdf.ts` fixture.
Format-module tests use literal byte fixtures and need no PDF at all.

Round-trip and integration:

- fill → export → import → verify, for each of text, checkbox, radio,
  single-select choice, and multi-select choice, in **both** formats
- `includeEmpty` true and false, verifying the emitted field set each way
- check the regenerated appearance for a plain text change
- check rich markup and the displayed text separately using the
  [manual cases](../notes/2026-12-18-form-template-editing.md#cases-to-check-manually)
- `/F` and `/ID` surfaced on `ImportReport`

Graceful-skip behaviour:

- unknown field name is ignored *and* appears in `skipped`
- invalid choice option is rejected, appears in `skipped`, and the document is
  verified unmodified
- signature and pushbutton fields skipped with the right reason
- document with no AcroForm skips everything without throwing

Format-level:

- FDF writer output shape: header, trailer, `%%EOF`, no xref
- FDF reader tolerates an xref table when present
- FDF `/Fields` tree with `/Kids` flattens to dotted names
- XFDF nesting, attribute and text escaping, CDATA, repeated `<value>`,
  namespace present and absent
- malformed input of each kind raises `PdfParseError`

## Documentation

See [field import and export](../../../README.md#import-and-export-form-data-fdf--xfdf)
and [annotation checks](../notes/2026-12-21-review-consolidation.md#exchange-annotations-in-data-files).
The import can apply annotations even when the target has no form.
