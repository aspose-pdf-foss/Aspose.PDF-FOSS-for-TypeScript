# XFDF / FDF annotation round-trip

Issue: `aspose-pdf-foss-for-ts-73p`
Builds on: `aspose-pdf-foss-for-ts-e1p` (FDF/XFDF form-data container)

Carry annotations through the two standard data-exchange formats, alongside the
field values that already travel there: the FDF `/Annots` array (PDF object
syntax, PDF 32000-1 §12.7.7) and the XFDF `<annots>` element vocabulary (ISO
19444-1). Self-contained and zero-dependency, layered on the existing
`Annotation` model in `src/annotation.ts` and the container from e1p.

## Scope

Review authorship travels with the annotation. The target's document
authors and saved XFA data stay intact. [Compare the two reports](../notes/2026-12-19-form-removal-and-flattening.md#import-a-review-with-a-hybrid-field)
when the source contains both annotations and form values.

In scope: the 18 XFDF annotation types — `text`, `highlight`, `underline`,
`squiggly`, `strikeout`, `square`, `circle`, `line`, `polygon`, `polyline`,
`ink`, `freetext`, `stamp`, `caret`, `sound`, `link`, `fileattachment`,
`popup` — plus the FDF `/Annots` array of annotation dictionaries.

Out of scope, deliberately:

- **Widget annotations.** They are form fields; they travel through the
  `<fields>` / `/Fields` path built in e1p and are excluded from this one
  unconditionally. Exporting a widget twice, in two vocabularies, could only
  produce conflicts on import.
- **Vendor-extension elements.** An element outside the 18 is reported, not
  guessed at. See "Unknown types" below.
- **Page geometry transforms.** `/Rotate` and `/UserUnit` are not applied; see
  "Coordinates".
- **Rendering rich text.** The exchange layer transports string-valued
  `/RC` as markup. Appearance generation handles supported FreeText styles.

## The neutral model

`formdata.ts` reduces fields to *strings* because XFDF has no type system and a
field value is a scalar. Annotations are structural, not scalar, so reducing
them to strings would mean inventing a third vocabulary that both formats
translate through — and losing whatever neither vocabulary anticipated.

Instead the neutral model **is the PDF annotation dictionary**. XFDF becomes one
more serialization of it; FDF is already that serialization.

```ts
interface AnnotData {
  /** 0-based page index — XFDF's own convention for the page attribute. */
  page: number;
  /** References are inlined, including streams in the /AP dictionary. */
  dict: PdfDict;
  popupName?: string;
  inReplyTo?: string;
  anonymousPopup?: AnnotData;
}
```

`FormData.annots` holds the optional annotation list alongside the fields.
Readers record rejected entries in `annotSkips` so that a malformed
annotation need not prevent field import.

## Architecture

The document adapter supplies self-contained values to the format writers.

| Module | Responsibility | Depends on |
|---|---|---|
| `src/annotdata.ts` | Format-neutral middle. The only module here that touches pages or `/Annots`. | `document.ts`, `page.ts`, `annotation.ts` |
| `src/xfdfannot.ts` | Read and write `<annots>`, map attributes and select the appearance encoding. | `xml.ts`, `cosxml.ts`, `serialize.ts`, `object-parser.ts` |
| `src/cosxml.ts` | Read and write the normal appearance and nested resources as COS XML. | `xml.ts`, `types.ts` |
| `src/fdfannot.ts` | Allocate indirect streams on export and inline references on import. | `types.ts`, `metadata.ts` |

`fdf.ts` and `xfdf.ts` stay container-only — they gain a call to read/write the
annotation section and nothing else. That is the split that let e1p be tested
on its own, and it holds here.

### Data flow

```
Export:  collectFormData → collectAnnots → writeFdf / writeXfdf
Import:  readFdf / readXfdf → applyFormData → applyAnnots
```

## FDF: deep copy

FDF `/Annots` is an array of annotation dictionaries in PDF syntax, so export is
a subgraph copy rather than a translation.

[`writeFdfAnnots`](../../../src/fdfannot.ts) reserves an object number for
each annotation. It then copies arrays and dictionaries, promoting each
stream to its own indirect object. This preserves the full `/AP` dictionary.

**As built:** `writeFdf` assembles its output as bytes rather than as a string.
An appearance stream's payload is arbitrary binary, and the previous
string-concatenation path would have latin1-decoded it and then UTF-8 re-encoded
every byte above `0x7F` on the way out — silently corrupting any compressed or
image-bearing appearance. Field values were never exposed to this, because
`serializeString` octal-escapes everything outside printable ASCII.

Consequences, all intended:

- `/AP` and its resource subtree travel as real streams. Fidelity is exact.
- `/Popup` uses an object reference and `/IRT` carries the parent's name.
- The FDF is self-contained; import is a graft, needing nothing from the
  originating document.

`collectAnnots` inlines references and then removes the top-level
`/P`, `/Parent`, `/StructParent`, `/Popup` and `/IRT` keys from the copy.
`AnnotData.page` identifies the destination page. The writer reconstructs
sibling links separately. Import assigns no structure tree entry.

## XFDF: the vocabulary table

One declarative table drives both read and write, so the two directions cannot
drift apart:

```ts
type AttrKind = 'text' | 'name' | 'num' | 'nums' | 'color' | 'date' | 'flags' | 'inklist';
interface AttrSpec { attr: string; key: string; kind: AttrKind }
```

**Common to all types:**

| XFDF attribute | Dict key | Kind |
|---|---|---|
| `page` | — (`AnnotData.page`) | num |
| `rect` | `/Rect` | nums |
| `color` | `/C` | color |
| `interior-color` | `/IC` | color |
| `opacity` | `/CA` | num |
| `flags` | `/F` | flags |
| `date` | `/M` | date |
| `creationdate` | `/CreationDate` | date |
| `title` | `/T` | text |
| `subject` | `/Subj` | text |
| `name` | `/NM` | text |
| `intent` | `/IT` | name |
| `inreplyto` | `/IRT` via `AnnotData.inReplyTo` | parent name on the same page |

**Per-type:**

| XFDF attribute | Dict key | Types |
|---|---|---|
| `coords` | `/QuadPoints` | highlight, underline, squiggly, strikeout, link |
| `inklist` | `/InkList` | ink |
| `vertices` | `/Vertices` | polygon, polyline |
| `start`, `end` | `/L` | line |
| `head`, `tail` | `/LE` | line |
| `icon` | `/Name` | text, stamp, fileattachment, sound |
| `symbol` | `/Sy` | caret |
| `fringe` | `/RD` | square, circle, caret, freetext |
| `rotation` | `/Rotate` | freetext |
| `width` | `/BS /W` | all with a border |

**Child elements:**

| Element | Dict key |
|---|---|
| `<contents>` | `/Contents` (text) |
| `<contents-richtext>` | `/RC` (verbatim markup) |
| `<defaultappearance>` | `/DA` |
| `<defaultstyle>` | `/DS` |
| `<appearance>` | `/AP /N` stream (see below) |
| `<popup>` | nested popup annotation |

Formats: colors are `#RRGGBB`; `flags` is a comma-separated name list
(`print`, `hidden`, `invisible`, `nozoom`, `norotate`, `noview`, `readonly`,
`locked`, `togglenoview`); number lists are comma-separated, and `inklist`
separates subpaths with `;`. Dates are PDF date strings (`D:20260720120000Z`)
in *both* formats, so they pass through verbatim with no conversion.

### Coordinates

Every coordinate — `rect`, `coords`, `vertices`, `inklist`, `start`, `end` — is
in PDF default user space with a bottom-left origin, identical to the dict entry
it maps to. No flipping, scaling, or translation happens in either direction.

`/Rotate` and `/UserUnit` are deliberately not applied. A rotated page's
annotations round-trip in unrotated user space, which is self-consistent and
matches what the dict already holds. Applying the page transform would make
export depend on page state that import cannot verify still holds.

### Unknown types

An element outside the 18 is reported in `skippedAnnots` with
`"unsupported annotation type"`. It is not passed through as a synthesized
`/Subtype`: we would be writing dicts the library cannot render, flatten, or
validate, and a misspelled element name would silently become a bogus
annotation rather than a visible skip.

The [attribute table](../../../src/xfdfannot.ts) works directly on
dictionaries, including for `Sound` and `Caret`. A typed annotation
class does not extend the XML vocabulary. For example, `sound` can
carry its icon and contents but the table has no mapping for the
`/Sound` stream. Likewise `/FS` on a file attachment and `/A` on
a link require the FDF dictionary path for preservation.

### Review metadata

The XFDF map carries the parent name in `inreplyto`. It omits `/RT`,
so group members read back as ordinary replies (`4uf3`). It also omits
`/State` and `/StateModel`, losing the review decision (`nz08`).
FDF copies all three entries. [Verify the reopened reply](../notes/2026-12-21-review-consolidation.md#check-names-and-review-history)
in addition to inspecting the report.

## Appearance transport

With `annotations: true`, [XFDF](../../../README.md#preserve-annotation-artwork-in-xfdf)
exports a base64 `<appearance>` for each stream-valued `/AP /N`. Named
state dictionaries, rollover and down appearances stay outside this path.
[`encodeAppearance`](../../../src/xfdfannot.ts) checks dictionaries and
arrays recursively and chooses the payload separately for each annotation.

| Normal appearance | Decoded payload | Import |
|---|---|---|
| No nested streams | Single PDF fragment beginning with `1 0 obj` | `ObjectParser` reads the stream. |
| Contains another stream | COS XML with `<DICT KEY="AP">` enclosing `<STREAM KEY="N">` | [`cosxml.ts`](../../../src/cosxml.ts) reads the normal stream and its resources. |

After base64 decoding, a leading `<` after whitespace selects the XML
reader (`yuk`). The writer (`v0nv`) emits each stream's filtered or
unfiltered bytes in `<DATA ENCODING="HEX" MODE="RAW">`, preserves filters
and sets `Length` from the byte count. The reader also accepts decoded
`ASCII` data and drops `Filter` for that stream. On import, `allocStreams`
allocates PDF objects for the nested streams and the normal appearance.

The [Acrobat stamp](../../../test/fixtures/xfdf/README.md#verify-the-stamp)
exercises the resource tree, image and soft mask. The library also
supports `NULL` and `STRING` with `ENCODING="HEX"` and a hex `VAL`
attribute for byte strings. These extensions have only been tested
between this library's writer and reader.

### Fallback regeneration

See [the two import failures](../../../test/fixtures/xfdf/README.md#diagnose-missing-artwork).
A UTF-8 BOM prevents XML dispatch (`ic7t`). An absent `DATA` element
can instead produce a present but empty stream (`y9zb`), bypassing
regeneration. Both can leave `skippedAnnots` empty.

When the incoming dictionary lacks `/AP`, `annotdata.ts` calls the drawing
routine in [annotdraw.ts](../../../src/annotdraw.ts) on the imported dictionary.

```ts
regenerateAppearance(doc: Document, dict: PdfDict): boolean  // false: no generator for this subtype
```

An unreadable payload alone causes no skip. A square or caret can acquire a
new drawing. A stamp or sound annotation can import without `/AP`.

## Cross-references between annotations

[`collectAnnots`](../../../src/annotdata.ts) assigns missing `/NM` values
on the live source. Its counter restarts on every export and does not
reserve existing names (`0ixk`). Set distinct names within each page
before exchange, including on newly added replies and popups.
It lifts `/Popup` and `/IRT` into `popupName` and `inReplyTo`. XFDF nests
`<popup>` and writes `inreplyto`. FDF writes an indirect popup reference
and a reply target name. The FDF reader also accepts an older indirect
reply target on the same page.

`applyAnnots` first records replacements and appends by target page.
`restorePageLinks` then reconnects siblings to their final objects,
including existing replies and popups whose parent alone was replaced.
An unresolved or cyclic incoming reply loses its link. The dictionary
still imports. A nested unnamed XFDF popup can reuse the existing
popup of its named owner. If that popup is malformed, the reader keeps
the parent.

## Public API

```ts
// document.ts
ExportFdf(opts?: ExportFormDataOptions): Uint8Array
ExportXfdf(opts?: ExportFormDataOptions): Uint8Array
ImportFdf(bytes: Uint8Array, opts?: ImportOptions): ImportReport
ImportXfdf(bytes: Uint8Array, opts?: ImportOptions): ImportReport

interface ExportFormDataOptions {
  includeEmpty?: boolean;
  respectNoExport?: boolean;
  file?: string;
  /** Include annotations. Default false. */
  annotations?: boolean;
}

interface ImportOptions {
  /** Apply annotations from the data file. Default false. */
  annotations?: boolean;
}

interface ImportReport {
  imported: string[];
  skipped: { name: string; reason: string }[];
  sourceFile?: string;
  sourceId?: [string, string];
  /** Annotations applied. Empty unless opts.annotations. */
  importedAnnots: { page: number; subtype: string; name?: string }[];
  /** Annotations present in the data file that were not applied. */
  skippedAnnots: { page?: number; subtype?: string; reason: string }[];
}
```

By default both operations exchange only fields. Enable `annotations`
on both calls to transfer comments and artwork as well.

### Import semantics

Match `/NM` within the target page. A named match replaces the entry
in its existing slot. An unmatched name or ordinary unnamed annotation
appends. Repeating an unnamed import can create duplicates. The special
case for nested popups is described above. `importedAnnots` counts
applied entries, including replacements.

An annotation whose `page` is out of range is skipped with `"no such page"`.

The [file wrappers](2026-07-20-fdf-xfdf-form-data-design.md#node-convenience-wrappers)
also take `annotations`. Format-level skips can appear in `skippedAnnots`
even when annotation application is disabled.

## Error handling

An unreadable container raises `PdfParseError`. A malformed appearance
can leave an imported annotation without a drawing. COS XML export raises
`UnsupportedFeatureError` beyond 64 levels below the normal stream, for
an unresolved reference or for a PDF name containing an invalid XML character.

| Situation | Result |
|---|---|
| Element outside the 18 types | `skippedAnnots`, `"unsupported annotation type"` |
| `page` out of range | `skippedAnnots`, `"no such page"` |
| `page` missing or non-numeric | `skippedAnnots`, `"missing page index"` |
| Malformed coordinate list | `skippedAnnots`, `"malformed <attr>"` |
| Unparseable `<appearance>` | Import continues and attempts regeneration where supported. |
| No generator for the subtype | Applied with no `/AP`. Not reported as a skip. |
| Dangling `/Popup` or `inreplyto` | Key dropped. Not reported. |

Export from a document with no annotations returns a well-formed data file with
an empty (or absent) annotation section, never an error.

## Testing

Use [the two-page fixture](../../../test/helpers/build-annot-roundtrip.ts)
and [both format suites](../notes/2026-12-21-review-consolidation.md#exchange-annotations-in-data-files).

Round-trip, per format:

- Verify a note, popup, highlight and Sound entry on the expected pages.
  The Sound fixture contains no sample stream.
- Check the simple XFDF fragment and the [nested stream round trip](../../../test/xfdfannot.test.ts)
  separately. Compare the raw bytes, filters and reconstructed resource
  links after saving and reopening. Render the complete PNG stamp to
  check alpha independently of the shortened Acrobat sample.
- `/AP` byte-identical across an FDF round trip (deep copy)
- `/Popup` and `/IRT` relinked to the right sibling
- Compare rich text (`/RC`) as markup after decoding.
- Import named entries twice and check replacement with no count increase.
- widget annotations absent from the export
- `annotations` unset → export contains no annotation section, import applies none

Degradation and skips:

- Corrupt base64 in `<appearance>` allows import. Check regeneration for a supported subtype.
- subtype with no generator and no appearance → imports without `/AP`
- element outside the 18 → skipped with reason, other annotations still applied
- `page` out of range / missing → skipped with reason
- dangling `inreplyto` → key dropped, annotation still applied

Format-level:

- XFDF attribute formats: `#RRGGBB` color, comma flags, `;` inklist subpaths
- XFDF namespace present and absent (as e1p established)
- FDF subgraph inline: refs rewritten, `/P` and `/StructParent` dropped
- a literal Acrobat-shaped XFDF fixture parses and applies

## Documentation

See the [named reply example](../../../README.md#exchange-annotations-through-fdf-or-xfdf)
and [XFDF appearance formats](../../../README.md#preserve-annotation-artwork-in-xfdf).
