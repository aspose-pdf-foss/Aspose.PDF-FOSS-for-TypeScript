# Opt-in XFA event evaluation during conversion

> **Current behaviour (1ygw.1, 1ygw.5).** Projection skips events. Compare its saved barcode value with a fresh conversion using event evaluation.
> [Barcode inputs](../../../README.md#render-linear-xfa-barcodes) · [Check labels and bars before and after calculation](../notes/2026-12-19-interactive-forms-and-xfa.md#d5--compare-the-barcode-pixels)

> **Current behaviour (vdp9.3, vdp9.4).** Conversion recovers saved scalars by default. With events enabled, a form-ready row count change triggers a further calculation pass.
> [README](../../../README.md#evaluate-xfa-events-during-conversion) · [Verification](../notes/2026-12-18-xfa-data-and-events.md#saved-values-and-conversion-events)

## Conversion contract

Callers enable evaluation with `ConvertXfaToAcroForm({ evaluateEvents: true })`.
The synchronous and asynchronous conversion paths share the same planner.
Omitting the option keeps the existing output and report. The evaluation
operates on conversion state in memory. Native dataset reads and writes keep
their existing semantics.

The regression corpus contains 13 XFA PDFs with scripts. Across their
templates, 15 calculate scripts were found. In DoD DD 1155, field
`twenty3A` uses
`this.rawValue = twentyA.rawValue*twenty2A.rawValue` without a content type.
This is a concrete starting point for the expression grammar. Interactive
events such as clicks, keystrokes, and printing are outside the conversion
lifecycle.

## Approaches

The selected opt-in approach lets callers choose recalculation when they want
to convert a form after changing its data. Enabling evaluation by default
would change values or geometry for existing calls. A general scripting
runtime would add substantially more behavior than the requested expressions
need. Use a small parser and interpreter over explicit XFA operations.

## Values and layout

Read current values using the converter's existing binding and saved-field
rules. A dataset value on the target, including an explicit blank or zero,
remains authoritative. Preserve an existing hybrid AcroForm value as well.
For other calculated fields, a successful calculation supplies the current
value in place of its saved copy. On failure retain the saved value, or the
existing empty display if none exists. The template supplies the reset
default. Pass the selected value to field creation, measurement, and
appearance generation.

Support direct field calculations expressed as a scalar expression or a
single assignment to the current field's raw value. The grammar covers
decimal numbers, strings, parentheses, arithmetic, comparisons, named
sibling and indexed field references, and the aggregates `Sum` and `Count`.
Allow a wildcard occurrence for an aggregate over repeated rows. Resolve
relative paths from the event owner's instance. Accept the defined subset
according to the script's declared JavaScript or FormCalc language and the
simple assignment shape observed in unlabelled scripts.

For layout, recognize a single supported operation in an initialize or
form-ready event. It can set a named body field or subform's presence to
`visible` or `hidden`, including a conditional choice, or call a named
repeating body subform's instance manager to set its count. The count must
be a finite nonnegative integer within the template's occurrence bounds and
the conversion budget. A shrink that would discard an existing hybrid
AcroForm field or widget preserves the previous row count and reports the
event and the conflicting field. This avoids silently deleting filled rows
or leaving orphaned fields after saving. Apply the existing pagination and geometry rules.
Hidden fields follow the converter's existing handling for static hidden
fields. Individual controls, interactive events, or library functions beyond
this grammar do not acquire a general JavaScript runtime.

Run initialize events against imported values first, in template order.
Apply instance changes before collecting calculations, then evaluate
calculations by dependency, with cycle detection. Run form-ready events
against the resulting values. Commit a supported operation only after its
whole expression and target validate. Finalize changed instances and their
calculated values before pagination. Each event phase takes one snapshot of
its owners. Rows it creates do not recursively schedule that phase again.
This follows the load-event order in the [Java lifecycle reference](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Java/blob/5a4ae8799fc54ff904429d01aa0f923c940f55ac/src/main/java/org/aspose/pdf/engine/xfa/script/XfaScripting.java#L158).

## Failure behavior and verification

Use finite operation and depth limits with conversion options to lower
them for callers and tests. Charge parsing, dependency traversal, aggregate
visits, and instance expansion before doing the work. Bound the total across
the conversion. On exhaustion retain the results of completed operations and
use prior values, presence and counts for uncompleted operations. A cycle,
unresolved reference, invalid operation or unsupported expression preserves
the affected result. Report its indexed owner, event and reason through the
conversion report. Leave unrelated user-interaction events alone.

Verify through the public converter that a changed input recalculates a
stored total, an explicit blank on the target survives, a hidden field
loses its widget, and a requested count changes the number of row fields
after saving and reopening. Exercise a cycle, an unsupported statement, and
budget and depth exhaustion alongside independent valid fields. Compare
omitted and disabled evaluation, verify that a refused hybrid shrink keeps
its row and value after reopening, and check synchronous/asynchronous parity.
Use a vendored calculation as a regression case where its references and
operators fit the supported grammar. Internal module boundaries, numeric
budget defaults, and fixture construction are implementation choices.
