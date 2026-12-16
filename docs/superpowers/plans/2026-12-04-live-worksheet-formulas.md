# Implement live worksheet formulas

> Completed in `205d052e` (`bd9s.2`). See the [PDF.js session](../notes/2026-12-04-live-worksheet-formulas-verification.md)
> for committed edits and the [regression checks](../notes/2026-12-16-interactive-worksheet-forms.md#calculation-order-and-fallbacks)
> for the distinction between cached displays and calculation actions.

1. Test and implement the formula grammar in `xlsxformula.ts`. Check precedence, absolute and quoted sheet references, ranges, bounded parsing and rejected syntax.
2. Generate self-contained PDF calculation actions from compiled expressions. Test the viewer operations and field-name rebinding in `formcopyactions.ts` when copying a workbook into a populated form.
3. Use the existing worksheet layout to locate fields. Plan formulas on the private workbook draft, resolve dependencies, report skipped cells, and write field calculate actions and the form calculation order. Verify unsupported formulas, cycles, and independent chains after save and reopen.
4. Verify an input edit and cross-sheet result in a supporting viewer. Update the import documentation and changelog, run both quality gates on main, push and close the issue.
