# Implement opt-in XFA conversion events

> **Current behaviour (1ygw.1, 1ygw.5).** Projection skips events. Compare its saved barcode value with a fresh conversion using event evaluation.
> [Barcode inputs](../../../README.md#render-linear-xfa-barcodes) · [Check labels and bars before and after calculation](../notes/2026-12-19-interactive-forms-and-xfa.md#d5--compare-the-barcode-pixels)

> **Current behaviour (vdp9.3, vdp9.4).** Conversion recovers saved scalars by default. With events enabled, a form-ready row count change triggers a further calculation pass.
> [README](../../../README.md#evaluate-xfa-events-during-conversion) · [Verification](../notes/2026-12-18-xfa-data-and-events.md#saved-values-and-conversion-events)

Follow the [approved design](../specs/2026-12-03-xfa-conversion-events-design.md). Implement and verify on the vdp9.4 branch. Use the existing packet decoder, binding rules, template walker and conversion planner.

1. **Expression language.** In `src/xfaexpression.ts`, parse one complete calculation, presence assignment or instance-count operation. Evaluate its expression with a caller-provided SOM lookup. Meter tokens, nodes, expression evaluation and depth. Test precedence, aggregates, wildcard paths, language handling, conditional selection and invalid or partially supported scripts in `test/xfaexpression.test.ts`.
2. **Template instances.** Extend `src/xfatemplate.ts` with an optional event context that indexes body owners and repeating families during the existing walk, including families with zero initial instances. Apply validated count and presence overrides by indexed instance. Meter rebuilt instance expansion before allocating. Test the new path alongside existing template tests.
3. **Event lifecycle.** In `src/xfaevents.ts`, resolve field references in instance scope, read authoritative and saved values, evaluate dependencies, then apply bounded layout changes in lifecycle order. Report event failures by indexed owner. Verify cycle fallback, scoped wildcards, protected hybrid rows, valid independent calculations and exhaustion.
4. **Public conversion.** Connect the event lifecycle to `buildXfaPlan`, keeping the default path intact and feeding calculated values into measurement and appearance generation. Add the option and limits to `XfaConvertOptions`, plus README, changelog and module inventory entries. Verify public sync/async calls, saved PDFs, the DD 1155 calculation, an explicit blank, hidden fields and row counts. Run typecheck and the full suite on main before closing and syncing Beads.
