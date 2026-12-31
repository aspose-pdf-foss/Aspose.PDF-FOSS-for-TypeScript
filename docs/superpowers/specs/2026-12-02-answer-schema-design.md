# AcroForm answer schema

> `iq3v.2` · [Validate and save an order](../../../README.md#validate-acroform-answers-with-json-schema).
> [Compare with assignments](../notes/2026-12-31-form-contracts.md#compare-the-schema-with-assignments)
> for duplicate keys, optional lists and inherited radio exports.

`Document.ExportAnswerSchema()` returns a detached Draft 2020-12 schema for
a JSON object keyed by fully qualified field names. Required editable fields
must be present. Unknown keys are rejected. Read-only fields, pushbuttons,
signature fields and unsupported kinds are excluded. The no-export flag
governs PDF submission and does not prevent editing.

## Approaches

Use the live field model for the same structural checks as `Field.Value`.
The inventory alone cannot distinguish an absent choice option list from an
explicitly empty list, or enumerate secondary radio appearance states.
Project the permitted assignments directly from the field handles. Each call
builds fresh JSON data without reading answers into the schema.

Text accepts strings, including those longer than a displayed length limit.
Checkboxes accept booleans. Radio groups accept exports and the explicit
clear value `Off`. Choice fields accept strings, plus arrays for multiselect,
using the setter's option checks. Script validation and barcode encoder
capacity are runtime checks outside this structural contract.
