# Redacting one draw of a tagged Form

> Implemented in `fb319911` for `cid0.3`. See the [public behavior](../../../README.md#accessibility-text-and-repeated-forms)
> and [saved PDF checks](../notes/2026-12-16-redaction-coverage.md#repeated-tagged-forms).

## Binding a copied draw

Resolve each invocation by its stream, including invocations through
different resource names. Preserve holes in sparse parent-tree arrays.
Bind `/Stm` and any `/StmOwn` on the marked-content reference to the correct
Form and resolve `/Pg` directly or through its structure ancestors. An
unaffected MCID in the edited stream keeps its accessible text.

Reject conflicting page or stream bindings and ambiguous ownership before
publishing the draft. A single object-level `/StructParent` on a repeated
Form cannot identify separate owners for the draws.

## Original design

Give the edited draw a private Form stream and structure-parent key. Its MCIDs can keep their numbers because the new key selects a distinct parent-tree array. Preserve the untouched draw's structure entries and place the edited entries beside them in draw order on one page or page order across pages. Bind each marked-content reference to the page and stream it describes.

The existing rectangle and search APIs perform the edit. The copy must preserve unaffected tags and appearance, even when only part of one marked sequence intersects the rectangle. Check the saved and reopened file. If the forward structure references contradict the parent tree, report the ambiguity before publishing changes.
