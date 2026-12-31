# AcroForm field inventory implementation plan

> `iq3v.1` · [Describe the order form](../../../README.md#export-an-acroform-field-inventory)
> and [check inherited settings](../notes/2026-12-31-form-contracts.md#check-the-inventory-walk).
> Version 1 includes `doNotSpellCheck` and `doNotScroll`.

> **Current behaviour (upwl.6).** The inventory includes every terminal and its effective noExport flag. Field.Exportable writes the inverse. Filtering applies only to requested data exports.
> [README](../../../README.md#exclude-fields-from-form-data-exports) · [Verification](../notes/2026-12-18-form-template-editing.md#appearances-exports-and-saving)

Implement [the version 1 design](../specs/2026-12-02-field-inventory-design.md)
in TypeScript using the existing form model and Vitest. Track work in Beads
under `iq3v.1`.

1. Exercise `Document.ExportFieldInventory()` against `buildFormPdf()` in
   `test/field-inventory.test.ts`. Check tree order, inherited and overridden
   settings, option pairs, button exports, empty forms, and mutation in both
   directions. Run the tests and confirm the missing method fails.
2. Carry the inherited text length through the field walk. Project field
   handles to a discriminated entry type in `src/fieldinventory.ts`. Export
   the method from `Document` and the result types from `src/index.ts`.
3. Document the return shape and an example in README, record the change in
   the changelog and source inventory, then run the targeted tests,
   `npm run typecheck` and `npm test` before closing and syncing the issue.
