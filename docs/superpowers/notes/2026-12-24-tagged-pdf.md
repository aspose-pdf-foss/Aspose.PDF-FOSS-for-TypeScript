# Verify authored tags and PDF/UA findings

Use [the packing list](../../../README.md#create-a-tagged-pdf) for the five
parts of `pjx`. Reopen the output after each edit. For inferred tags
and logical XML, use the [separate checks](2026-12-18-accessible-structure.md).

```sh
npm test -- test/struct.test.ts test/struct-write.test.ts test/struct-mark-content.test.ts test/structpreserve.test.ts test/struct-attr.test.ts
npm test -- test/structvalidate.test.ts test/pdfua1-identification.test.ts test/pdfua2-validate.test.ts test/pdfua-part1-identity.test.ts
npm test -- test/pdfua2-signature-alt.test.ts test/signature-field-create.test.ts
```

For existing tags, [compare edits before and after saving](2027-01-01-structure-edits-and-pdfua.md#compare-logical-and-page-text).
Check [Form-owned content and indexed IDs](2027-01-01-structure-edits-and-pdfua.md#check-form-scoped-identifiers)
on a fresh copy. [Whole-document merging](2026-12-19-whole-document-merge.md#check-merged-structure)
can retain page text while dropping logical content.

## Reading and writing tags

For `pjx.1` and `pjx.3`, inspect [the tree](../../../README.md#read-the-structure-tree)
and the content streams. [The writer](../../../src/structwrite.ts) assigns
the following keys on a fresh two-page document.

| Page | `/StructParents` | MCID | Authored role | Resolved role | Marked text |
|---|---:|---:|---|---|---|
| 1 | 0 | 0 | H1 | H1 | Packing list |
| 1 | 0 | 1 | Lead | P | Two boxes |
| 2 | 1 | 0 | P | P | Handle with care |

Use `ElementFor(key, mcid)` for each pair. The two MCID zeros have
different owners. Read each paragraph's `Lang` and `EffectiveLang`.
Only the latter returns `en-US`. Check role chains, unmapped names
and cycles in the [read tests](../../../test/struct.test.ts).

For [vector content](../../../test/struct-write.test.ts), verify the
`BDC` and `EMC` operators as well as the slot allocated by `NextMcid`.
For [existing content across streams](../../../test/struct-mark-content.test.ts),
check every new slot even though `MarkContent` returns only the first.
The [manual selection example](2027-01-01-tag-existing-content.md#check-a-manual-selection)
checks two slots on a single heading and a separate paragraph.
For an annotation, follow `/StructParent` through `ElementForObject`
and inspect the element's `objr` item. [Flattening and removal](2026-12-19-form-removal-and-flattening.md#tagged-annotations-and-fields)
change that relationship in different ways.

## Page copies

For `pjx.2`, compare [physical pages and logical text](../../../README.md#keep-tags-when-copying-pages)
after reopening the output of [the copier](../../../src/structpreserve.ts).

| Operation | Expected result |
|---|---|
| `ExtractPages([2])` | Only `Handle with care` survives under `Document`. Its page key changes from 1 to 0. Check language and title display separately. |
| `ExtractPages([2, 1, 2])` | Physical pages start with `Handle with care`. The tree still starts with `Packing list`. The page keys are 0, 1 and absent. The duplicate triggers `UntaggedContent`. |
| `ExtractPages([2], { preserveStructure: false })` | The text remains on the page. `GetStructTree()` returns `null` and validation reports only `Tagged`. |

Run [the preservation tests](../../../test/structpreserve.test.ts) for
split output, spanning sections, fresh keys on append, role conflicts
and surviving annotation links. Check the original document too.

## Signature widgets on copied pages

Start with [the unsigned approval](../../../README.md#prepare-a-tagged-approval-form).
Reopen each output. Look up `Review.Approval` through `Form.Get` and
[follow the object reference](../../../README.md#check-a-tagged-widget)
through both the page and the parent tree. Compare the resolved
dictionary with the widget in that same document.

| Operation | Saved result |
|---|---|
| Original or signed form | Page 2 has page key 1. The approval uses object key 4 and its `Form` element has one `objr` on page 2. |
| `ExtractPages([2])` on the unsigned form | Page key 0 and object key 3. All three fields survive. The approval retains its seed and lock. The `Lead` role still resolves to `P` with direct spacing 6. The inherited language is absent. |
| `ExtractPages([2, 2])` | One approval field has two widgets. Signing it raises `UnsupportedFeatureError`. The second page lacks a page key, yet some widgets still carry keys that resolve to the wrong owners (`dhvu`). |
| `Split()[1]` | Three tagged widgets remain on the page. Both `Form.Fields` and `Signatures` are empty (`0gdj`). |

To isolate `dhvu`, make two single-page documents. Give each a single
signature widget with a `Form` owner and use distinct names and alternative
text. Save and reopen both. Append the second to the first with
`{ preserveStructure: false }`. Both widgets now have key 0. Only
the first is the target of the owner's `objr`. On a standalone extraction
with the same option, the widget keeps key 0 with no tree at all.

For `0gdj`, split one of those documents and reopen the saved part.
Signing by the former name creates a second widget at `[0, 0, 0, 0]`.
The visible box remains separate from the signed field. Use one
`ExtractPages([n])` per output and [inspect the field](2026-12-31-prepared-signature-fields.md#check-the-unsigned-field)
before signing.

## Class attributes after copying

For `pjx.4`, use [the typed attribute tests](../../../test/struct-attr.test.ts)
to compare direct entries with classes. A table owner with `colSpan: 2`
and no row span reads as 2 columns and 1 row. With no Table owner the
whole view is undefined. Check the List and Layout owners independently.

To reproduce `mlnw`, add a class to the packing list before saving.
In a repository test import `name` and the type `PdfDict` from [types.ts](../../../src/types.ts).

```ts
const layout: PdfDict = new Map();
layout.set('O', name('Layout'));
layout.set('SpaceBefore', 15);
layout.set('SpaceAfter', 12);
tree.Dict.set('ClassMap', new Map([['intro', layout]]));
lead.Dict.set('C', name('intro'));
lead.SetLayoutAttributes({ spaceBefore: undefined });
```

Before removing the direct value, spacing was 6 before and 12 after.
After removal and a normal save, the class supplied 15 and 12.
On reopening `ExtractPages([1])`, `Split()[0]` and `Document.Merge(source)`,
the direct `textAlign: 'Start'` and `/C /intro` survived, but the new
root lacked the class definition. Both spacing values disappeared.
Check the [resolved fields](../../../src/structattr.ts) on each output.

## PDF/UA reports

Compare [the rules for each part](2027-01-01-structure-edits-and-pdfua.md#compare-pdfua-checks)
before conversion and [validate the saved result](2027-01-01-structure-edits-and-pdfua.md#recheck-converted-bytes)
afterward. The identification claim alone cannot tell you whether the
conversion succeeded.

For `pjx.5`, compare [the report](../../../README.md#check-pdfua-findings)
with the [part 1 rules](../../../test/structvalidate.test.ts) and
[part 2 rules](../../../test/pdfua2-validate.test.ts).

- Part 1 passed the original packing list with one `PdfuaIdentification`
  warning. Part 2 also reported `DocumentElement` and two `FontNotEmbedded`
  findings. The example uses a default-namespace root and Helvetica.
- Before resetting the language and display flag, the single-page excerpt
  reported `NaturalLanguage` and `DisplayDocTitle`. After those edits,
  only the identification warning remained.
- Test missing structure separately from a missing marked flag.
  The former ends validation immediately. The latter allows other rules
  to run. Inspect warnings even when there are no errors.

For the approval form, compare the saved draft and signed bytes.
Part 1 reports `PdfuaIdentification`. Part 2 also reports `DocumentElement`,
`TabOrder` and `FontNotEmbedded`. Vary one description at a time
in the draft and repeat the [signature graphics check](../../../test/pdfua2-signature-alt.test.ts).

- Omit `annotation.Contents` for just the approval. There is no filled
  `Lbl` child, so part 2 reports `WidgetDescription` despite the owner's `Alt`.
- Restore `Contents` and omit the approval owner's `alt`. Part 1 and
  part 2 report `IllustrationAlt`. Part 2 also reports `SignatureGraphicAlt`
  because the blank border paints a path. This rule checks the enclosing
  chain once per widget.

Compare marked content with the page visually and review meaning and
order. A structural check alone cannot determine whether a description
is useful. For Fast Web View, [check the layout](2026-12-24-fast-web-view.md)
as a separate step.
