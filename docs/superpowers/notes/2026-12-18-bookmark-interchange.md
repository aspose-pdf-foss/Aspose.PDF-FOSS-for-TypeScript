# Bookmark interchange verification

Epic `eti2` covers two XML readers that accept the same encoding label,
a C++ writer and an HTML index. [Choose a format](../../../README.md#choose-a-bookmark-format)
by the intended reader. The XML methods exchange PDF navigation. The
[logical XML exporter](2026-12-18-accessible-structure.md) follows tags.

| Issue | Implementation | Regression checks |
|---|---|---|
| `n4mi.4` · `cea1d5d2` | [Java projection](../../../src/bookmarkxml.ts) and [staged append](../../../src/bookmarkxmlimport.ts) | [Java checks](2026-12-19-interactive-actions-and-stamps.md#java-bookmark-xml) cover page numbers, heading preservation and atomic append on conversion loss. |
| `eti2.1` · `4f7e878b` | [Byte decoding and staged append](../../../src/bookmarkxmlimport.ts) | [C# tests](../../../test/csharp-bookmark-xml.test.ts) compare original bytes with decoded text, declared Latin-1, UTF-8 and invalid input. |
| `eti2.2` · `7f32c235` | [Outline projection](../../../src/bookmarkxml.ts) and [nested titles](../../../src/titlebookmarkxml.ts) | [C++ tests](../../../test/cpp-bookmark-xml.test.ts) check reopened targets and styles, all eight views, Unicode, conflicting attributes and loss paths. |
| `eti2.3` · `8bc4ae33` | [HTML output](../../../src/bookmarkhtml.ts) | [Index tests](../../../test/bookmark-html.test.ts) parse nested lists, compare link targets and check warnings in outline order. |

## Native PDF bookmark trees

Start with the [outline example](../../../README.md#read-and-write-outlines-bookmarks)
for `5oh`. This path replaces the PDF tree. The XML imports append
roots. Compare the reopened results separately.

1. With the new cover inserted, the renamed `Annual report` stays bold
   and collapsed. The outline root has `/Count 1` and the chapter has
   `/Count -2`. Repeat with `Open: true` and expect 3 and 2 respectively.
   The first child points to page 3 with `FitH` and `top: 720`.
   The second still returns `{ name: 'results' }`. Resolve it through
   `GetNamedDestinations()` and check page 3 there as well.
2. Before another write, read a fresh tree. A snapshot from before
   insertion still contains page number 2. Passing that old number back
   would select the page now in position 2.
3. Try a child with page 0. Expect `RangeError` and verify the previous
   outline remains. Finally `SetOutlines([])` removes the entire tree.
   Save again and reopen. `GetOutlines()` is empty while the named
   destination `results` still resolves to page 3.
4. For a bookmark with a producer-specific action, change only its
   title using a shallow copy. Check that the action and its `/Next`
   chain survive a same-document write.

For imported bookmark data, check the following cases separately. On
2026-12-25 a `FitH` view with `top: Infinity` and a `FitR` view with
`top: NaN` both replaced the old outline. The saved files failed to
reopen. An incomplete `FitR` failed during save and an unknown view type
became `Fit` (`j2vf`). A parent with the string `'false'` as its `Open`
value reopened expanded (`5tpf`). Use booleans and finite coordinates
for the round-trip checks above.

[Outline tests](../../../test/outline.test.ts) cover page references,
style flags, unresolved names and validation. [Action tests](../../../test/outline-actions.test.ts)
check typed targets, chains and unknown actions from a different document.

```sh
npm test -- test/outline.test.ts test/outline-actions.test.ts
```

### Check bookmark links in HTML

In the [native example](../../../README.md#read-and-write-outlines-bookmarks),
call `saved.ToHtmlBundle({ outlineNav: true })` before clearing the tree.
Read `<nav aria-label="Bookmarks">` in each entry point. Repeat with
`mode: 'fixed'`. The parent stays a heading and both children are present
even though `Open` is false in the PDF.

| Selection | Findings (explicit `FitH`) | Results (named) |
|---|---|---|
| All pages, one HTML file | `#page-3` | `#page-3` |
| All pages, `split: true` | `page-3.html#page-3` | `page-3.html#page-3` |
| `pages: [1, 2]` | Text only | Text only |

The HTML target identifies a page. Reopen the PDF to check the view,
destination key and expansion state. [Bundle tests](../../../test/export-bundle.test.ts)
also cover a legacy destination colliding with a name-tree entry.

## Run locally

```sh
npm test -- test/cpp-bookmark-xml.test.ts test/csharp-bookmark-xml.test.ts test/java-bookmark test/bookmark-html.test.ts
```

These tests use committed inputs. The [Java](../../../test/fixtures/java-bookmarks/PROVENANCE.md),
[.NET](../../../test/fixtures/csharp-bookmarks/PROVENANCE.md) and
[C++](../../../test/fixtures/cpp-bookmarks/PROVENANCE.md) records give
the producer revisions and separate reverse checks. In particular, .NET
can re-export matching XML after changing a view. Inspect the PDF too.

## Compare the two readers

1. Pass the original [actions.xml](../../../test/fixtures/cpp-bookmarks/actions.xml)
   bytes to each reader on a fresh PDF with a page and an `intro` destination.
   C# returns `imported: 0`. Expect `Style` and `Named` at `[1]` and the URI
   attribute and action label at `[2]`. Accepting losses appends two plain
   titles. C++ imports both with no losses. Save, reopen and inspect both
   flags on `Styled` and the full URI action on `Link`.
2. Repeat with [unicode.xml](../../../test/fixtures/cpp-bookmarks/unicode.xml)
   and the name `café`. The title uses decimal references. The attributes
   contain `C3 A9` under `ISO8859-1`. Only the C++ profile prefers valid
   UTF-8 under that spelling. Check the name and child URI after reopening.
   The return XML uses `&#233;` in both attributes.
3. Remove the named destination or specify both `Page` and `Named`.
   Compare saved bytes before and after the default C++ import. A rejected
   child prevents the parent from being appended too. In a separate call
   with `allowLoss: true` the title survives without a target. Invalid
   `&#0;` still raises `PdfParseError`. A load limit still raises `ResourceLimitError`.

## Reproduce the README examples

For three children with identical titles, [compare Java loss paths](2026-12-19-interactive-actions-and-stamps.md#check-a-review-menu-after-stamp-removal)
before and after removing a draft. Paths refer to the exchanged tree.
Appending after an existing root moves `Menu` to the second root in the
receiving PDF. Its first child then sits at `[2, 1]` in the PDF, while
the export report still identifies that action by `[1, 1]`.

Before exporting Java XML, [resolve a numeric target and a named attachment](2026-12-19-interactive-actions-and-stamps.md#compare-attachment-names-and-positions)
after editing `/Annots`. Both bookmarks export as headings when loss
is accepted, even when they now open different PDFs.

For Java export, [compare a named action and an embedded target](2026-12-19-interactive-actions-and-stamps.md#follow-actions-through-a-redaction).
With `allowLoss` the exporter writes two headings. Import can succeed
without further losses even though neither action survived the conversion.

On Node.js 24.16.0 the [C++ example](../../../README.md#exchange-bookmarks-with-cpp)
produced the exact `actions.xml` text. The receiving PDF reopened with
`intro` on page 2 and a bookmark still targeting the name. The
[Java example](../../../README.md#exchange-bookmarks-with-java) creates
two one-page documents, imports a heading and a child with the default
XYZ view and reopens the existing root before the new one. For the C#
snippet use two open one-page documents and a heading with one child
targeting page 1 with Fit. Each import returns two titles and no losses.

Save the C++ example's target as `manual.pdf` before closing it. The
[index example](../../../README.md#export-a-bookmark-index) produced
`manual.pdf#nameddest=intro` and `https://example.org/`. With the default
policy only the named link remains and the second item has a warning.
Also check the test with reserved characters in the PDF query and the
destination name. Compare parsed URLs so HTML escaping and fragment
encoding are tested separately.
