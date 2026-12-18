# Editable AcroForms during page copying

> **Current behaviour (upwl.3, upwl.4).** CloneField copies one widget to an existing page. Field cloning and renaming share action remapping with page copying.
> [README](../../../README.md#clone-a-field-within-or-between-pdfs) · [Verification](../notes/2026-12-18-form-template-editing.md#field-identity-and-page-ownership)

Implement the [approved field identity and merge policy](../specs/2026-11-30-editable-form-page-copy-design.md) for `wfgf.2` using TypeScript and Vitest. Keep the existing public entry points and zero runtime dependencies.

## Restore field and widget identity

Add save-and-reopen tests in `test/form-copy.test.ts`. Author a hierarchical text field on page 2, extract `[2, 2]`, and assert one field with two distinct widgets. Assert each widget is the same dictionary reached from its output page. Set the field value, save and reopen again, and verify both widgets have the new appearance. Assert the source retains its original value. Add a field confined to an omitted page and a radio group spanning selected and omitted pages. Check the retained radio choices, including producer-supplied export strings indexed by widget position.

Use the existing page-copy callback in `src/extractor.ts` to associate each copied widget with the output page and its source field. Detach structural links before generic reference rewriting. Rebuild the selected field hierarchy from the source AcroForm and these output widget references. Preserve inherited values, flags, options, default appearance and alignment. Handle fields merged into a widget dictionary and fields with separate widget children. Bound tree traversal with the source document's load limits. Connect the result to the shared page importer in `src/document.ts`.

## Resolve names and resources during merge

Merge two PDFs containing differently valued `customer.email` fields. Assert independently editable `customer.email` and `customer.email_2` after a second save and reopen. Reserve other source names before assigning suffixes. Cover an occupied suffix, a terminal name blocking an ancestor, insertion into an existing form, and appending a document to itself. Existing destination fields must remain reachable and retain their values.

Use the field tree's decoded partial names to select output paths. Reconcile default form resources as part of import, assigning unused names to colliding resources and updating the corresponding default-appearance operands. Exercise two distinct fonts under the same source resource name, regenerate appearances after editing, then inspect the fonts used by the reopened appearances. Existing appearance streams keep their own resource dictionaries.

## Verify and integrate

Run the focused tests against the original implementation and observe the missing catalog fields. After implementation, run `npm test -- test/form-copy.test.ts test/form-create.test.ts test/extract-pages.test.ts test/merge.test.ts`. Update the README and unreleased changelog. Review the implementation against edited values and widget references on reopened documents. Run `npm run typecheck` and `npm test` on main before closing the issue and syncing Git and Beads.
