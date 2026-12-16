# Tagged Form redaction implementation plan

> Completed in `fb319911` for `cid0.3`. The [redaction guide](../../../README.md#redact-content)
> describes the public API. The [verification note](../notes/2026-12-16-redaction-coverage.md#repeated-tagged-forms)
> links the tests for draw order, ownership, refusal and surviving pixels.

## Original plan

The [approved design](../specs/2026-12-08-tagged-form-redaction-design.md) applies to Beads issue `cid0.3`. Use the existing TypeScript content editor and Vitest suite.

1. Reproduce the refusal or incorrect rebinding for first and second draws on one page and across pages. Inspect both streams, both structure-parent arrays, reading order, marked-content references and rendered pixels after reopening.
2. Track the correspondence between original and edited Form draws. Use stream identity across resource aliases and pages. Stage private structure entries and route semantic scrubbing to the edited draw.
3. Retain the existing unique-Form rebind and the atomic refusal for contradictory structure. Check sparse MCID arrays, nested parent trees, the middle of three draws and consecutive edits. Verify that structure text and bounds resolve the intended stream and that overlapping page and Form marks preserve reading order.
4. Update the public redaction documentation and changelog. Run the focused tests, typecheck and full suite, then verify the merged revision on main.
