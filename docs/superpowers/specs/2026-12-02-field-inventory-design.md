# Version 1 AcroForm field inventory

> `iq3v.1` · [Describe the order form](../../../README.md#export-an-acroform-field-inventory)
> and [check inherited settings](../notes/2026-12-31-form-contracts.md#check-the-inventory-walk).
> Version 1 includes `doNotSpellCheck` and `doNotScroll`.

> **Current behaviour (upwl.6).** The inventory includes every terminal and its effective noExport flag. Field.Exportable writes the inverse. Filtering applies only to requested data exports.
> [README](../../../README.md#exclude-fields-from-form-data-exports) · [Verification](../notes/2026-12-18-form-template-editing.md#appearances-exports-and-saving)

A service collecting answers needs the names and options from a template even
when the PDF already contains personal answers. `doc.ExportFieldInventory()`
returns a fresh JSON-compatible object with a numeric `version: 1` and an
ordered `fields` array. The document method follows the other form exports.

Each terminal field has its local name, full name, classified type, effective
numeric flags, and common flag booleans. Text entries describe text input
settings and the effective length limit. Choice entries describe the choice
mode and carry ordered export/display pairs. Checkboxes and radio groups
carry the exports their live field offers. Signature, pushbutton and unknown
fields still appear. An empty form produces an empty array.

## Approaches

Project the existing field handles into plain data. The form walker already
defines terminal fields, order, inheritance and widget grouping. Starting
from an answer export would depend on its empty-value filtering and touch
private values. A second walker would duplicate field classification and
its cycle and depth protections. Answer-schema generation belongs to iq3v.2.
