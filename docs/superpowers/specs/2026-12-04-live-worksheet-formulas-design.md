# Live worksheet formulas

> Implemented in `205d052e` (`bd9s.2`). See the [supported expressions](../../../README.md#worksheet-calculations-in-a-viewer)
> and [formula checks](../notes/2026-12-16-interactive-worksheet-forms.md#calculation-order-and-fallbacks).

## Dependency handling

Map field references after every visible sheet has been laid out. Bind
valid static operands as typed literals. Name resolution can cross pages,
use absolute addresses or refer to a cell later in the workbook. Preserve
the cached appearance when a required formula is unsupported or cyclic.
A supported formula with no cache can still receive an action.

When copying fields, rebind only the canonical names in an intact generated
action. If a dependency is missing, preserve the current display and
propagate the unresolved state. See the [field copy design](2026-11-30-editable-form-page-copy-design.md).

## Original scope

The approved API uses `AddXlsx(bytes, { interactiveForms: true })` for editable inputs and live results. A separate calculation switch would preserve cache-only interactive imports at the cost of a second mode. The shared switch matches the Java API. Static import remains the default.

Parse a bounded subset of Excel formulas, including arithmetic, comparisons, SUM, IF, rectangular ranges and local or cross-sheet A1 references. Generate calculation actions from the parsed operations and resolved field names. Keep the saved cache as the initial appearance. A supporting viewer recalculates in dependency order after an edit. Report unsupported and circular calculations by worksheet and address. Bind repeated imports to their own fields, including when a name collides with an existing form.
