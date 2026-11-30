# Local navigation in extracted pages

Beads `wfgf.1` covers `Document.ExtractPages(numbers, options?)`. Callers can reorder, omit and repeat pages. The reopened document must take a reader to the corresponding output page and view. Links may use a direct destination or a local GoTo action. Bookmarks and named destinations are catalog entries and need to be copied even when no selected annotation references them.

## Destination policy

| Source target | Output |
|---|---|
| Explicit link back to the page carrying it | Each occurrence links to itself. |
| Explicit link to another selected page | The first output occurrence of the target. |
| Named destination or bookmark | The first output occurrence of the target. A reference by name retains its indirection. |
| Omitted target | Remove the local destination or GoTo action. Keep the annotation's geometry and appearance. |
| Bookmark with an omitted target | Keep its title as a heading if any descendants survive. Drop an empty branch. |

With selection `[2, 3, 2]`, explicit links on source pages 2 and 3 to page 2 resolve to output pages 1, 1 and 3. A standalone name for source page 2 resolves to output page 1. Retain destination view operands, bookmark order and display attributes. Extraction leaves the source available for subsequent use.

## Approaches

Reserve an output page identity for each selection before rewriting references. This handles forward links and distinguishes the two copies of a repeated page. The resource copier can continue sharing fonts and streams. Its one-to-one map alone cannot distinguish repeated self-links. A post-save repair would also have to recover links and catalog entries that pruning already discarded.

Apply the policy during selected-page extraction. Keep the existing public signature and apply navigation preservation independently of the tagged-structure option.
