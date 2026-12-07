# Implement live worksheet formulas

1. Test and implement the formula grammar in `xlsxformula.ts`. Check precedence, absolute and quoted sheet references, ranges, bounded parsing and rejected syntax.
2. Generate self-contained PDF calculation actions from compiled expressions. Test the viewer operations and field-name rebinding in `formcopyactions.ts` when copying a workbook into a populated form.
3. Use the existing worksheet layout to locate fields. Plan formulas on the private workbook draft, resolve dependencies, report skipped cells, and write field calculate actions and the form calculation order. Verify unsupported formulas, cycles, and independent chains after save and reopen.
4. Verify an input edit and cross-sheet result in a supporting viewer. Update the import documentation and changelog, run both quality gates on main, push and close the issue.
