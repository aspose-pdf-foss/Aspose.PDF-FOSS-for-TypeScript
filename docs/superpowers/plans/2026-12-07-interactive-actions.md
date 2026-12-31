# Interactive action implementation plan

> [Compare same-named layers and a mixed show trigger](../notes/2026-12-19-interactive-actions-and-stamps.md#check-a-review-menu-after-stamp-removal).
> The second layer occurs in both steps with `preserveRB: false`.

> `w7ma.2` added [script formatting](../../../README.md#format-a-viewer-action-as-javascript)
> for selected actions and destinations. The formatter only produces text.

> `n4mi.1` shipped in `ac453f4d` and `f1d050d8`. See [viewer commands and visibility](../notes/2026-12-19-interactive-actions-and-stamps.md#viewer-commands-and-visibility) for reopened operands and action chains.

Implement [the approved design](../specs/2026-12-07-interactive-actions-design.md) in strict TypeScript with the existing PDF object model and zero runtime dependencies. Beads tracks the work under `n4mi.1`.

1. Exercise links and field triggers in `test/actions.test.ts`. Check the reopened PDF dictionaries independently of the typed reader, including repeated layer references, default flags, mixed hide targets, foreign handles and unknown sibling triggers. Run the tests and confirm that the new actions fail.
2. Extend `PdfAction`, `encodeAction` and the shared parser in `src/actions.ts`. Validate all operands before writing. Retain the order of field names, annotations and layer operations. Expose the three new action types from `src/index.ts`.
3. Exercise a title-only edit and an operand replacement in `test/outline-actions.test.ts`. Adapt the action snapshot in `src/outline.ts` to compare live targets by identity without cloning the document.
4. Update the README examples, API rows and unreleased changelog. Run the targeted tests, `npm run typecheck` and `npm test`. Publish the verified change and sync Beads.
