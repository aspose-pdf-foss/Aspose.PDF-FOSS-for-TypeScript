# Audit local navigation

Beads `wfgf.4` adds a dedicated read-only audit for assembled PDFs. A saved and reopened document with an unresolved named link and a malformed `FitR` destination passed the existing page-tree validator with zero findings. The chosen API is `Document.ValidateNavigation(options?)` and `Document.ValidateNavigationAsync(options?)`. A separate call lets an application choose when local navigation errors should fail its workflow.

Both methods return the existing `ValidationReport`. Each navigation finding has a stable `rule`, an error message and a `path` identifying the source in the PDF. For example, a missing destination name on the first annotation on page 2 can be reported at `Pages[2]/Annots[0]/Dest`. Pages use the library's one-based numbering. PDF arrays use zero-based indices.

Check named destination definitions, link and bookmark destinations, the document open action and local GoTo targets along action chains. Include actions reached through additional-action dictionaries. Follow the local `Next` edge of an external action without executing the action or opening its target. Distinguish an action on the active traversal path from a shared action reached through two branches.

Use raw operands to detect missing names, page references outside the document's page tree, invalid destination views or operands, and cyclic action chains. Public readers may normalize incomplete views. The audit needs the original operands to explain what failed. Sync and async share traversal and issue ordering, with the existing progress and cancellation controls.
