# Verify structure edits and PDF/UA conversion

For `q7hc`, save and reopen each example before comparing results. Keep
the original bytes for a second run. [Author the packing list](../../../README.md#create-a-tagged-pdf)
once and use a fresh copy for each edit. The [original tag checks](2026-12-24-tagged-pdf.md)
cover the initial tree, page copies and the approval form.

## Compare logical and page text

| Edit | Expected result after reopening | Regression tests |
|---|---|---|
| `q7hc.1` • [Change the role](../../../README.md#correct-roles-and-reading-order) from `Lead` to `P` | Check `/S` and the actual `BDC` operand. Both roles resolve to `P`, so `StandardType` alone cannot detect a stale wrapper. Expect one retagged sequence and zero unreachable. | [Role edits](../../../test/struct-retype.test.ts) |
| `q7hc.3` • Move the instruction into a new section and reorder the three children | `GetStructTree()!.GetText()` reads the heading, instruction and quantity. `Pages[0].GetStructuredText()` still follows geometry. The instruction stays on page 2. | [Move and reorder](../../../test/struct-move.test.ts) |
| `q7hc.2` • [Remove the quantity](../../../README.md#remove-a-tag-without-deleting-the-drawing) | The heading and instruction remain in logical text. Page 1 still paints `Two boxes`. Check one released MCID, the unchanged indexes of later slots and an `UntaggedContent` warning. | [Subtree removal](../../../test/struct-element-remove.test.ts) |

[MoveTo](../../../src/structmove.ts) counts element children after
excluding the moving child. A fractional index throws `TypeError`.
Test out-of-range positions, cycles, direct dictionaries without the
required indirect references and transfers to another tree for `RangeError`.
Check that moving a child with an inherited `/Pg` preserves the page.
For `ReorderChildren`, interleave element children with MCIDs and object
references. Check that the latter retain their positions. Try a duplicate,
an omission and a foreign child separately.

## Check form-scoped identifiers

Use `taggedPage()` from the [Form stream fixture](../../../test/struct-form-stream.test.ts).
The page and Forms A and B all use MCID 0. Call `root.ElementFor(key, 0)`
with keys 0, 1 and 2, respectively. Their text initially reads `abc`,
`old` and `b`. The first top-level `Span` refers to Form A via `/Stm`.
Inspect the stream path, tag and MCID with `visitContent` and compare
the parent tree after a full save. Start each operation on a fresh fixture.

| Operation | Observed result | Beads |
|---|---|---|
| `root.Children[0].SetType('H1')` | The report counts three retags and zero unreachable. All three MCID 0 wrappers change. The edited element's text becomes empty. | `6lm2` |
| `root.Children[0].Remove()` | The report counts one element, one MCID, zero annotations and zero unreachable. Only Form B's MCID 1 wrapper remains. Key 0 loses its slot, key 1 still resolves and both remaining top-level elements read empty. | `kx1i` |

The [retagging](../../../src/structwrite.ts) and [removal](../../../src/structremove.ts)
paths need the stream owner as well as the MCID. Compare the same input
[after merging](2026-12-19-whole-document-merge.md#check-merged-structure).

Two other edits need independent checks.

- Create a tree and call `root.Append('Aside', { ns: PDF20_NS })`.
  Calling `SetType('Aside')` on that element throws `RangeError` (`0gy6`).
  Compare the namespace used in [role validation](../../../src/structtype.ts)
  for creation and reassignment.
- Run `AutoTag()` on the [two wrapped footnotes](../../../test/autotag-roles.test.ts)
  and reopen. Check `fn-1` and `fn-2` with [lookupNameTree](../../../src/nametree.ts)
  on `root.Dict.get('IDTree')`. On separate copies rename the first note
  with `ID = 'renamed'` or remove it. In both outputs the old key still
  resolves. The renamed key has no entry (`o7hd`).

## Compare PDF/UA checks

The [validator](../../../src/structvalidate.ts) defaults to part 1.
Compare `ValidatePdfUa()` and `ValidatePdfUa(1)` before testing part 2.
Without a tree both return immediately with `Tagged`. With a tree and
a false marked flag, other rules still run. Inspect warnings separately
from `Passed`. See the [README comparison](../../../README.md#compare-pdfua-checks).

The repository counts 91 PDF/UA-2 profile files in its transcription.
Several share a check or a rule name. The counts below describe that
inventory. The tests exercise local fixtures without an external validator.

| Beads | Scope | Tests and boundaries |
|---|---|---|
| `q7hc.4` | 18 core files | [Part selection and namespace checks](../../../test/pdfua2-validate.test.ts). An absent namespace defaults to PDF 1.7. The single `Document` child needs the PDF 2.0 namespace. Check the parent entry, role chains and metadata separately. |
| `q7hc.4.1` | 21 structure files | [Shape cases](../../../test/pdfua2-structure.test.ts) and [coverage](../../../test/pdfua2-structure-coverage.test.ts). `IllustrationAlt` already covers the figure case. Include disconnected headers, uneven tables, lists, note references, links and MathML. |
| `q7hc.4.2` and `q7hc.4.6` | 26 annotation and form files | [Annotation cases](../../../test/pdfua2-annot.test.ts) and [coverage](../../../test/pdfua2-annot-coverage.test.ts) cover the first 25. [Signature graphics](../../../test/pdfua2-signature-alt.test.ts) approximate grouping once per widget, including inherited alternative text. Vary `Contents` and `Alt` independently. |
| `q7hc.4.3` | 15 font and CMap files | [Font cases](../../../test/pdfua2-font.test.ts) and [coverage](../../../test/pdfua2-font-coverage.test.ts). Compare an embedded font and Standard 14, declared widths, Unicode mappings and invisible text in rendering mode 3. |
| `q7hc.4.4` | 11 text and document files | [Text](../../../test/pdfua2-text.test.ts), [document](../../../test/pdfua2-doc.test.ts) and [coverage](../../../test/pdfua2-misc-coverage.test.ts). Check private-use glyphs and selected text strings, language on sequences with glyphs, layer configuration names and `/AS`, structure destinations and attachment descriptions. |

For `q7hc.4.5`, [identification](../../../test/pdfua1-identification.test.ts)
is a warning for both parts. Part 1 expects `pdfuaid:part` equal to 1
with no revision check. Part 2 expects 2 and revision 2024. Missing
catalog `/Metadata` also produces an error in part 2. Compare the
[part 1 snapshots](../../../test/pdfua-part1-identity.test.ts) and
[shared checks](../../../test/structvalidate.test.ts) for ordering.

### Diagnose a part 2 finding

Vary one property at a time and inspect the issue's `rule`, `clause`,
`page` and `element` where available.

**Structure.** Test an empty `TOCI` reference, a generic `H`, a `Note`
and a `FENote` without reciprocal references. Check list numbering
when labels are present and move direct `LI` content into `LBody`.
Inspect the order of ruby and warichu children, caption placement and
MathML ancestry. For a table, vary `/Scope` and position independently.
For links, try a link outside `Link` or `Reference` and two targets
sharing one owner.

**[Annotations and fields](../../../src/uaannot.ts).** Check the artifact
status of invisible or no-view annotations, printer's marks and zero-size
widgets. Check `Annot` ownership for markup and watermarks. Compare
rich text `/RC` with `/Contents` and the latter with enclosing `/Alt`.
For ink, screen, 3D and rich media, check `/Contents`. For stamps, check
`/Name` or `/Contents`. Try a tagged popup, a file attachment missing
`/AFRelationship` and the prohibited sound, movie and trap network
subtypes. Inspect the tab-order warning on pages with annotations.

For fields, check one widget per `Form`, a filled `Lbl` or `/Contents`,
and matching `/RV` and `/V` text. Check the signature appearance
independently. A successfully [merged XFA form](2026-12-19-whole-document-merge.md#xfa-bindings-and-page-masters)
can still trigger a finding for the presence of `/XFA`.

**[Fonts and CMaps](../../../src/uafont.ts).** For rendered text, compare
glyph availability and widths in the dictionary and font program. The
width tolerance is one thousandth of an em. Glyph checks group repeated
uses by font, code and rendering mode. Include a reference to `.notdef`
in invisible OCR text because that check still runs in mode 3.

| Font or mapping | Inspect |
|---|---|
| Non-symbolic TrueType | A `(3,1)` or `(1,0)` cmap, MacRoman or WinAnsi base and Unicode-resolvable `/Differences`. |
| Symbolic TrueType | A `(3,0)` or `(1,0)` cmap and no `/Encoding` entry. |
| Composite font | Matching `/CIDSystemInfo` and encoding CMap, plus `/CIDToGIDMap` for an embedded `CIDFontType2`. |
| CMap and Unicode | Embedding of non-predefined CMaps and their dependencies, matching explicit `/WMode` values and Unicode mappings without U+0000, U+FEFF or U+FFFE. |

**[Text](../../../src/uatext.ts) and [document settings](../../../src/uadoc.ts).**
Check whether a private-use glyph has meaningful `/ActualText` or `/Alt`.
Check those strings themselves, metadata, bookmarks, field and annotation
text, structure titles and expansions, and attachment descriptions.
Check missing catalog language separately from malformed language
identifiers. When `/Configs` is present, test an empty layer configuration
name. Also test `/AS`, a local destination lacking a structure target
and a file specification under `/EmbeddedFiles` lacking `/Desc`.

## Recheck converted bytes

Follow [the conversion example](../../../README.md#convert-and-recheck-a-pdfua-copy).
Check `applied`, `unresolved` and `passed` against the saved document's
errors. Validate again with the same part to see warnings. For part 2,
also verify `Version` and XMP part and revision. The [converter](../../../src/pdfuaconvert.ts)
sets version 2.0 independently of validation.

| Input | Requested part | Errors after conversion and reopening |
|---|---|---|
| Packing list | 1 | None |
| Packing list | 2 | Two `FontNotEmbedded` findings |
| `buildTaggedPdf()` | 2 | `HeadingNesting`, `LinkEnclosure`, `FontNotEmbedded` |
| `buildMultiRootPdf()` | 2 | `FontNotEmbedded`. Check that the new `Document` wraps the original elements in order. |
| Untagged Letter page | 2 | Only `Tagged`, despite XMP part 2 and revision 2024 |

For the last three rows use `{ part: 2, title: 'T', lang: 'en-US' }`.
See the [tagged fixtures](../../../test/helpers/build-tagged-pdf.ts),
[part 1 conversion](../../../test/pdfuaconvert.test.ts) and
[part 2 conversion](../../../test/pdfua2-convert.test.ts).

## Focused tests

```sh
npm test -- test/struct-retype.test.ts test/struct-move.test.ts test/struct-element-remove.test.ts test/struct-form-stream.test.ts test/autotag-roles.test.ts
npm test -- test/structvalidate.test.ts test/pdfua test/readme-api.test.ts
```
