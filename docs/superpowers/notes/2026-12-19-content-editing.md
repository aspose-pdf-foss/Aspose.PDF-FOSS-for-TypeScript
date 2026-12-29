# Verify redaction, flattening and text edits

The [Phase 4 design](../specs/2026-06-19-redaction-editing-design.md)
(`638.1`) introduced the shared editor. The checks below cover all three
tracks of `638` and the later changes that affect their public behavior.
Start each destructive comparison from the same input bytes. Reopen
the result before checking what survived.

## Compare edits on the same input

Create one Letter page and save it after these calls.

```ts
page.AddText('Draft report', 72, 700, { fontSize: 12 });
page.AddTextField({ name: 'status', rect: [72, 610, 200, 640], value: 'Draft' });
page.AddFreeText({ rect: [72, 520, 200, 550], contents: 'Draft', fontSize: 12 });
```

Open the original bytes for each row. Record each method's return value,
then save and reopen. Count `page.Search('Draft')` hits, entries in
`page.Annotations` and fields in `doc.Form.Fields`.

| Document operation | Returned | Page hits | Annotations | Fields |
|---|---|---:|---:|---:|
| Original | — | 1 | 2 | 1 |
| `ReplaceText('Draft', 'Final')` | 1 | 0 | 2 | 1 |
| `RedactText('Draft')` | 1 | 0 | 2 | 1 |
| `FlattenAnnotations()` | 2 | 3 | 0 | 1 |
| `FlattenForm()` then `FlattenAnnotations()` | 1 then 1 | 3 | 0 | 0 |

The two zero-hit rows still have a widget and a FreeText note outside
the edited area. `SearchAnnotations('Draft')` finds two entries and
`SearchAnnotationText('Draft')` finds one. Compare `GetText()` as well.
Replacement yields `Final report` and redaction leaves `report`.
The [static copy](../../../README.md#flatten-annotations-and-forms)
contains the original line followed by two more lines reading `Draft`.

For a comment with its own popup, [compare both operation orders](2026-12-16-redaction-coverage.md#compare-redaction-and-flattening-order).
The page search can miss text that becomes page content after flattening.
For [rotated page text](2026-12-16-redaction-coverage.md#check-rotated-text-after-saving),
check the remaining fragments even when the complete word is absent.

Before copying that page to another PDF, [compare each edit on a proof sheet](2026-12-19-composition-and-navigation.md#compare-edited-pages-with-their-proof-sheets)
(`64rc`). Test the widget's visible value separately from its field name.
An unflattened widget stays on the source. A painted value can travel
with the page even when the new document has no fields.

## Check the operator stream

Start with the [public parser](../../../README.md#parse-and-serialize-content-streams)
from `6lc`. Use the same input for parsing and for the comparison after
serialization. Compare `ContentOp[]` values, including the bytes of strings
and inline images. Comments and the source formatting are lost.

```sh
npm test -- test/content.test.ts test/limits-content.test.ts
```

- Parse `BT /F1 12 Tf 20 700 Td [(A) -250 <42>] TJ ET` with a fresh
  counter. Expect five operators and 14 tokens. The array brackets,
  two strings, adjustment and `TJ` account for six. After serialization
  the last string reads `(B)`. Reparse and check that its byte is 66.
  [Change only the adjustment](2026-12-18-extraction-fidelity.md#check-a-tj-adjustment)
  to distinguish a change in extracted text from a change in string bytes.
- Try `q BI /W 4 /H 1 /BPC 8 /CS /G ID  EI  EI Q` with **two spaces**
  on each side of the first `EI`. Expect `q`, `BI`, `Q` and a four-byte
  payload `[32, 69, 73, 32]`. The sample count protects the embedded
  delimiter. The [parser](../../../src/content.ts) checks for a terminator
  at the predicted end before accepting a supplied or computed length.
- With a fresh `{ tokens: 0 }` budget the same input costs 12 tokens,
  including dictionary keys and values. The payload and terminating `EI`
  are read directly. Reusing the counter with `maxContentTokens: 12`
  makes the next nonempty parse of `q` raise `ResourceLimitError`.

### Read indirect page filters

The [page filter tests](../../../test/page-content-filters.test.ts) use
`BT /F1 12 Tf 72 700 Td (Test) Tj ET` with Helvetica. Compare a direct
`/FlateDecode` name with a reference to the same name after saving and
reopening. Both must give those operator bytes through `page.Contents`,
`Test` through `GetText()` and one search match. Replace it with `Done`
and check the next saved revision. Before `y9p7`, the indirect case
returned compressed bytes beginning with `78 9c` and empty text.

For a chain, encode a row with a leading PNG filter byte of zero using
Flate and then ASCIIHex. Make the filter and parameter arrays indirect,
including references to the Flate name, predictor dictionary, predictor
value and column count. The decoded page starts with `BT`. Setting
`maxFilterChain` to 1 must reject this two-filter chain.

Check the page budget separately with two streams of 200 decoded bytes.
Both text extraction and `Contents` must reject a limit of 399 and accept
400. The joined result contains 401 bytes because the reader inserts
one newline. Inside a Form, check the painted rectangle and text on the
page, then edit the extracted fragment and reopen. The page's own
`Contents` contains the Form invocation, so inspecting it alone misses
the Form's operators.

Run [inspectPageText](../../../README.md#check-decoded-content-and-searchable-text)
on both versions with `find = 'Test'`. Expect `BT Tf Td Tj ET` on the
page or just `Do` when the text is inside the Form. Each should return
one match and the same text. [Repeat with all five output filters](2026-12-17-codecs-standards-and-loaders.md#compare-the-reader-and-writer-on-one-input)
to separate input decoding from full-save changes. The test with the
painted Form adds `0 0 20 20 re f` inside the Form as a rendering check.

```sh
npm test -- test/page-content-filters.test.ts test/limits-content.test.ts test/identified-text-edits.test.ts
```

### Split an operator across streams

Use the Helvetica resource in [buildTextStatePdf](../../../test/helpers/build-text-state-pdf.ts).
Give the page two indirect streams in its `/Contents` array. Save and
reopen each variant. In all three, parsing `page.Contents` gives
`BT Tf Td Tj ET` with operand counts 0, 2, 2, 1 and 0.

| First stream | Second stream | `GetText()` | `Search('AB').length` |
|---|---|---|---:|
| `BT /F1 12 Tf` | `20 700 Td (AB) Tj ET` | `AB` | 1 |
| `BT /F1 12` | `Tf 20 700 Td (AB) Tj ET` | Empty | 0 |
| `BT /F1 12 Tf 20 700 Td (AB)` | `Tj ET` | Empty | 0 |

The [text walker](../../../src/text.ts) keeps text state across streams
but calls the parser separately for each. The last two cases lose pending
operands and return no fragments (`0eez`). A shared token counter only
accumulates the count. Keep the original stream and operator indices for
edits, since a joined list has its own numbering.

## Trace a match back to the stream

For `638.2` and `638.3`, run [the inspection example](../../../README.md#inspect-the-content-behind-a-match)
on one page containing `page.AddText('Review code', 72, 700)`. With the
default font and size, the match for `Review` has six glyph hits. The
region also touches the following space, so `mapRegions` returns seven
glyphs. Repeating the rectangle must not double that count.

| What to inspect | Expected behavior |
|---|---|
| Multi-stream `/Contents` | The same operator index in two streams has different `streamIndex` values. Changing one list with `setTopOps` and `commit` leaves the other stream untouched. |
| Shared Form XObject | `addr.path` contains the resource names. The Form has stream index zero. Check the original page and its sibling after editing. |
| `TJ` strings | `elementIndex` selects the array element. `byteStart` and `byteLen` refer to the encoded string, including multibyte codes. |
| Hidden layer | `Search` skips it by default. `visitContent` and `mapRegions` include it by default. `ReplaceText`, `RedactText` and `MarkRedactText` include it even when a normal search finds nothing. |

[EditableContent](../../../src/editcontent.ts) serializes dirty streams.
Compare unmodified stream bytes separately from the operators in a
rewritten stream. Calling `xobjectOps` can create a private resource
path. For read-only checks use [the visitor](../../../src/text.ts).

```sh
npm test -- test/editcontent.test.ts test/editcontent-own-resources.test.ts test/content-map.test.ts test/font-glyphs.test.ts test/optional-content-extract.test.ts
```

## Inspect removal before trusting the marker

1. **Glyphs and images (`638.4`, `638.5`).** Use text and an image in the
   same stream. Check the surviving glyph positions after the `TJ` rewrite.
   For a fully covered image, check that the draw is gone. For partial
   coverage, compare edited pixels with untouched samples and with other
   placements. Include an undecodable image that must refuse the edit.
2. **Resources and metadata (`638.6`).** Inspect the page and edited Form
   resources. An unused image can disappear after a full rewrite. A font
   named by a surviving `Tf` can remain even if the show was removed.
   Check `/Info` and catalog XMP with and without `scrubMetadata`.
   With the option enabled, an absent query and a [match with no glyphs](2026-12-16-redaction-coverage.md#search-matches-and-removal-boxes)
   both leave metadata intact (`g0rl`). An explicit call to
   `page.Redact([], { scrubMetadata: true })` clears both.
3. **Marker and public API (`638.7`, `638.8`).** Check black and custom RGB
   fills. Verify the rectangle against its two corners. `doc.Redact(1, ...)`
   targets `doc.Pages[0]`. An incremental save must fail after a redaction
   edit. Verify it still succeeds on an otherwise untouched file after a
   search with no removal boxes.
   Reopen the standalone output, compare visible and hidden text and inspect
   the decoded streams. The [original byte check](../../../test/redact.test.ts)
   reads page streams and one level of Forms for its fixtures. Nested Forms,
   alternate encodings and other copies need separate inspection.

The [current coverage guide](2026-12-16-redaction-coverage.md) covers
annotation removal, marked content, repeated tagged Forms and 12-bit
JPEGs. Check [the saved document](../../../README.md#check-the-saved-redaction)
for accessible text, annotations, field values and other copies of the
material. A marker alone proves only that the box was painted.

```sh
npm test -- test/redact.test.ts test/redact-text.test.ts test/redact-image.test.ts test/redact-sanitize.test.ts test/redact-box.test.ts test/redact-search.test.ts test/redact-paths.test.ts
```

## Compare the two flattening passes

For `638.9` through `638.11`, run the [static copy example](../../../README.md#flatten-annotations-and-forms)
on a page with one visible text widget and no other annotations. Expect
`widgets === 1`, `others === 0`, the value in page text and no form fields.
Compare a fresh copy using just `FlattenAnnotations`. The widget can be
baked while the field remains in `/AcroForm`.

Check the state named by `/AS` and the placement of a transformed `/BBox`.
Test a missing `/AP` separately from a present appearance with no matching
state. Compare [standalone and attached popups](2026-12-19-form-removal-and-flattening.md#text-markup-and-popup-windows).
A popup never contributes to the count, even when it leaves the page.
For [RichMedia and Watermark annotations](2026-12-21-review-consolidation.md#compare-static-appearances),
compare the painted pixels and the remaining annotation list after reopen.
Keep an original copy for interactive assets and text markup queries.
The [tag and hybrid checks](2026-12-19-form-removal-and-flattening.md)
cover the structure tree and XFA. [Apply redaction marks](2026-12-16-redaction-coverage.md#pending-marks-and-flattening)
before either operation if removal is intended. [Check hidden and transparent marks](2026-12-16-redaction-coverage.md#marks-without-a-visible-outline)
on separate copies. Both can leave identical pixels after annotation
flattening, but only the hidden mark remains available for application.

```sh
npm test -- test/flatten-annotations.test.ts test/flatten-form.test.ts test/flatten-api.test.ts test/flatten-per-object.test.ts test/annot-noap-shapes.test.ts test/redact-mark-preview.test.ts
```

## Verify replacement and layout

For `638.12` through `638.14`, compare [positioned search](../../../README.md#search-text)
with [replacement](../../../README.md#replace-text). A regular expression
without `g` still finds all matches. Check a word split across operators,
part of a ligature and an inferred gap with no glyph. Only matches backed
by glyphs contribute to the replacement count.

Use an Identity-H subset with the needed glyphs, then request a glyph it
lacks. Check the refusal before supplying a fallback. With a document-wide
edit, place the failing match on the last page and compare every page
after a planning refusal. For `shiftRest` and `spaceWidth`, measure the
following word. For `reflow`, check line breaks and moved links as well
as extraction. Search again after editing to obtain fresh addresses.

For a placement check, draw `Draft` at (12, 12) in a 120 × 32 template.
Place it on one page at `[72, 690, 120, 32]` and `[72, 590, 120, 32]`.
Save and reopen, then use `region: [60, 675, 220, 740]`. Search finds
only the upper word. `ReplaceText('Draft', 'Final', { region })` returns
one, but both lines currently reopen as `Final` (`eyrd`). On a fresh
copy, `RedactText('Draft', { region })` leaves the lower `Draft` intact.

```sh
npm test -- test/text-search.test.ts test/search-region.test.ts test/text-replace.test.ts test/text-replace-ligature.test.ts test/replace-api.test.ts test/replace-fallback.test.ts test/replace-options.test.ts test/replace-adjust.test.ts test/reflow.test.ts test/reflow-annots.test.ts
```
