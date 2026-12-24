# Verify authored tags and PDF/UA findings

Use [the packing list](../../../README.md#create-a-tagged-pdf) for the five
parts of `pjx`. Reopen the output after each edit. For inferred tags
and logical XML, use the [separate checks](2026-12-18-accessible-structure.md).

```sh
npm test -- test/struct.test.ts test/struct-write.test.ts test/struct-mark-content.test.ts test/structpreserve.test.ts test/struct-attr.test.ts
npm test -- test/structvalidate.test.ts test/pdfua1-identification.test.ts test/pdfua2-validate.test.ts test/pdfua-part1-identity.test.ts
```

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

Compare marked content with the page visually and review meaning and
order. A structural check alone cannot determine whether a description
is useful. For Fast Web View, [check the layout](2026-12-24-fast-web-view.md)
as a separate step.
