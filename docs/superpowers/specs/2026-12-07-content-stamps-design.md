# Persistent content stamps (n4mi.3)

> [Remove a numeric draft ID](../notes/2026-12-19-interactive-actions-and-stamps.md#check-a-review-menu-after-stamp-removal)
> while keeping the string ID and the links referenced by a field trigger.

> `n4mi.3` shipped in `af1c5cd1`. See [content stamp checks](../notes/2026-12-19-interactive-actions-and-stamps.md#content-stamps) for paint order, tagged removal and pixel comparisons.
> [Check partially redacted images](../notes/2026-12-19-interactive-actions-and-stamps.md#compare-a-redacted-image-stamp-with-a-rubber-stamp)
> separately. Rewriting the draw can lose the placement ID while
> retaining visible artwork (`2hp6`).
> [Remove an identified placement on a signed page](../notes/2026-12-19-historical-adobe-signatures.md#follow-a-review-across-two-appends)
> and check the same-named annotation and its link independently.

The original design below describes TypeScript placement streams.
The [mixed inventory](2026-12-21-content-stamp-inventory-design.md)
also recognizes C++ blocks within streams. [Page-local edits](2026-12-21-content-stamp-edits-design.md)
support both formats, including removal inside a shared stream.

Callers can identify an individual text, image, or page placement with a nonempty string or safe integer. Each identified placement occupies its own page content stream. Its dictionary records the identifier and kind. Graphics-state isolation stays outside the removable stream.

`GetContentStamps()` reads identified placements in paint order. `RemoveContentStamps(id)` detaches every matching placement from that page and returns the count. The page keeps its other stream references and resources. Tagged placements release their own marked-content references.
