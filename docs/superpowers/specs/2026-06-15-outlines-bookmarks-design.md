# Outlines and bookmarks — Design

**Issue:** `aspose-pdf-foss-for-ts-5oh`

**Status:** Implemented. [Read and write outlines](../../../README.md#read-and-write-outlines-bookmarks)
shows a collapsed chapter with two target forms.

## Public model

[Document](../../../src/document.ts) exposes `GetOutlines(): OutlineItem[]`
and `SetOutlines(items: OutlineItem[]): void`. Each read returns a nested
model. A write replaces all roots. Pass an empty array to remove the
catalog entry. A missing outline reads as an empty list.

| [OutlineItem](../../../src/outline.ts) field | Meaning |
|---|---|
| `Title` | Required string, written as PDF text |
| `Children` | Ordered child items, omitted on a leaf |
| `Open` | Expansion state for parents, default true when writing |
| `Dest` | A one-based `PageDest` or a `NamedDest` |
| `Action` | A typed `PdfAction` when available |
| `Color` | Optional RGB triple with each component in 0–1 |
| `Italic`, `Bold` | Optional booleans corresponding to `/F` values 1 and 2 |

A heading may omit both targets. A newly authored item can specify
one of `Dest` and `Action`. The [action extension](2026-11-24-bookmark-actions-design.md)
explains why a local GoTo read from `/A` can expose both.

## Read flow

1. Resolve the catalog's `/Outlines`. Follow `/First` into each list
   and `/Next` between siblings. Track visited dictionaries to stop
   cycles. Nonempty levels count against `maxNestingDepth`.
2. Decode `/Title`, using an empty string for a missing or invalid
   title. Read `/C` and the two `/F` flags. Attach `Children` only for
   nonempty lists. A negative `/Count` marks a collapsed parent.
3. Prefer `/Dest`. Otherwise read the `/D` of a local `/A /GoTo`
   action. An explicit array becomes a current page number and view.
   An unresolvable explicit page yields no `Dest`. A string or name
   remains `{ name }` even when its destination does not exist.
4. For a resolved list, `GetNamedDestinations()` combines the
   `/Names /Dests` name tree and legacy `/Dests` dictionary. The
   legacy entry takes precedence in this list. See the [named
   destination API](../../../README.md#manage-named-destinations).

## Write flow

`prepareOutlineTargets` visits the entire input before the old outline
is removed. Reject a non-string title, invalid colour or invalid `Bold` or `Italic` flag,
empty destination name, or conflicting new targets with `TypeError`.
A noninteger or out-of-range destination page raises `RangeError`.
An inline page without an indirect reference raises `UnsupportedFeatureError`.

`encodeDest` stores the selected page reference followed by the view.
The default is `Fit`. `XYZ`, `FitH`, `FitV`, `FitBH` and `FitBV` accept
nullable coordinates or zoom where applicable. `FitR` needs all four
edges. `FitB` takes no parameters. A named destination writes the key
without requiring immediate resolution.

These are the expected inputs. Validation currently misses non-boolean
`Open` values (`5tpf`) and invalid views (`j2vf`). A nonfinite coordinate
can survive the setter and prevent the saved PDF from reopening. See
the [validation cases](../notes/2026-12-18-bookmark-interchange.md#native-pdf-bookmark-trees).

`buildOutlineList` allocates a sibling list before wiring `/Parent`,
`/Prev` and `/Next`. Parents receive `/First` and `/Last`. Their
`/Count` magnitude is the number of descendants that would be visible
when expanded, respecting the state of nested parents. Only expanded
branches contribute descendants to the root's visible count. Thus
one collapsed root item with two leaves has count −2 and the outline
root has count 1. Expanding it changes the two counts to 2 and 3.
Clearing the outline removes the catalog's `/Outlines` entry and leaves
the separately maintained named destinations intact.

## Editing and verification

Inserting a page before an existing destination changes the page
number on the next read. An old JavaScript snapshot still contains its
previous number. Re-read before writing edits to page-number targets.
A named destination can be redirected at its definition.

To preserve an unmodified action's original PDF dictionary and chain,
use the read item or a shallow copy in the same document and object
graph. Replacing just `Action` or `Dest` selects the edited projection.
Deleting `Action` removes an existing action. JSON serialization loses
the original action metadata. An unknown foreign action must be
replaced with a portable target.

Check [native bookmarks after a save](../notes/2026-12-18-bookmark-interchange.md#native-pdf-bookmark-trees).
For whole-document copying, see [merge behaviour](../../../README.md#check-bookmarks-and-attachments-after-merging).
The [XML exchange methods](../../../README.md#choose-a-bookmark-format)
append converted roots, while `SetOutlines` replaces the tree.
For [HTML bundle navigation](../notes/2026-12-18-bookmark-interchange.md#check-bookmark-links-in-html),
the exporter resolves explicit and named targets to page anchors.
It preserves the hierarchy and displays all levels regardless of `Open`.
Omitting a target page leaves the title in the list without a link.
