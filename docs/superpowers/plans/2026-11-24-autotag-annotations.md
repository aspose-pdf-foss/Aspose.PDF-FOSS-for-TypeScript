# AutoTag annotation implementation plan

> `4qhc.3` · [Inspect object references and tab order](../notes/2026-11-24-autotag-inference-verification.md#check-annotation-ownership).
> [Inspect a linked list item](../notes/2026-11-24-autotag-inference-verification.md#compare-the-order-book) and [check a printer mark on a tagged page](../notes/2026-11-24-review-prepress-verification.md#inspect-a-resized-proof).

> `blmd.2` retains a repeated header if an annotation overlaps it.
> See the [linked header check](../notes/2026-12-18-accessible-structure.md).

1. Exercise mixed link, note and widget annotations on a text page. Assert structure reading order, OBJR page and target, reverse parent-tree lookup, page tab order and preservation of text and rendering after reopening.
2. Exercise repeated references, previously tagged annotations, missing page pointers and forced re-tagging. Verify table-cell placement and annotation-only pages.
3. Extend the shared annotation writer and the layout pass in AutoTag. Document the report count, eligible annotations and reading-order rules.
4. Run the targeted structure and AutoTag suites, typecheck and the full test suite before integration.
