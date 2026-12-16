# Interactive fields on imported worksheets

> The [static import](../../../README.md#import-excel-worksheets-as-pdf-pages) from `zn6r` supplies the sheet geometry and cached text. [Interactive fields](../../../README.md#import-worksheets-as-interactive-forms) are opt-in.
> Implemented in `ca8694a5` for `bd9s.1`. See the [field ownership checks](../notes/2026-12-16-interactive-worksheet-forms.md#field-placement-and-ownership)
> and [calculation design](2026-12-04-live-worksheet-formulas-design.md).

With `AddXlsx(bytes, { interactiveForms: true })`, visible numeric constants
become editable text fields. Formula cells with valid caches receive
read-only text fields. Missing caches start blank and are reported.
Malformed values can prevent field creation. Labels, Boolean constants
and numeric-looking strings stay static. Hidden tracks and hidden merge
anchors produce no fields. The default import remains static.

Use the existing worksheet layout for pagination, merged cells, scaling and margins. Each editable value is drawn by its widget, so editing it replaces the previous display. Give fields stable names derived from the source sheet index and cell address, disambiguating any existing form names. Widgets need saved normal appearances so their initial display works with scripting disabled.
