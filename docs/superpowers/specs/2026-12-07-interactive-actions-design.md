# Interactive link and field actions

> [Compare same-named layers and a mixed show trigger](../notes/2026-12-19-interactive-actions-and-stamps.md#check-a-review-menu-after-stamp-removal).
> The second layer occurs in both steps with `preserveRB: false`.

> A Hide action can target a note that shares its name with a content stamp.
> [Check the action after removing the stamp](../notes/2026-12-19-historical-adobe-signatures.md#follow-a-review-across-two-appends).

> `w7ma.2` added [script formatting](../../../README.md#format-a-viewer-action-as-javascript)
> for selected actions and destinations. The formatter only produces text.

> `n4mi.1` shipped in `ac453f4d` and `f1d050d8`. See [viewer commands and visibility](../notes/2026-12-19-interactive-actions-and-stamps.md#viewer-commands-and-visibility) for reopened operands and action chains.
> [Follow the surviving targets](../notes/2026-12-19-interactive-actions-and-stamps.md#follow-actions-through-a-redaction)
> after removing a note. For widgets, check the raw target too. It can
> retain the deleted field's value (`iifw`).

Editors can author and inspect named viewer commands, annotation visibility changes and layer controls through the existing `PdfAction` union. Links, buttons and field triggers already use the same dictionary encoder and parser. Extending those functions keeps the same action usable at each entry point.

Use fully qualified field names and annotation handles for hide/show targets. Use ordered groups of `Layer` handles for on/off/toggle operations. Repeated operands and explicit false flags survive reopening. Foreign handles are rejected before an edit changes the document. An unknown or malformed action remains available in the raw dictionary.

Bookmark edits must retain original action dictionaries and their private entries when only the title changes. The bookmark comparison therefore needs to recognize the identity of live action targets.

Field updates copy shared additional-action dictionaries before changing a trigger. Removing an annotation or layer by handle prunes its operands from surviving controls and retains their successor actions. Creating a layer raises an older document’s effective PDF version to 1.5.
