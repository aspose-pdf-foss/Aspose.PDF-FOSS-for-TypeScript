# Minimal SpreadsheetML writer (cfgh.1)

> The table mapper gained [optional type inference](../../../README.md#infer-native-excel-values) in `zn6r.3`. The package writer still treats string input as literal text.
> See the [static conversion checks](../notes/2026-12-16-static-spreadsheet-conversion.md).
> SpreadsheetML package implementation `87dcb529`. See the [cfgh.1 checks](../notes/2026-12-16-pdf-to-xlsx.md#spreadsheetml-package).

The writer also serves page sheets. Callers supply the cell types, optional
display styles, grid sizes and picture anchors. The package shares styles
and media across sheets. It checks case-insensitive sheet names, bounds,
overlapping merges and populated cells beneath a merge before returning bytes.

The tables-first exporter needs a way to turn ordered sheets into workbook bytes. An internal `writeXlsx` takes named sheets, rows of strings, finite numbers, booleans or blanks, and rectangular merged ranges. Array positions and merge origins are zero-based. A merge retains its top-left value and may extend into blank space.

Use inline strings so the writer can emit each worksheet independently. Source types determine cell types. A leading zero, equals sign or other prefix in a string stays part of the text. The existing OPC package builder derives content types and relationship parts and delegates compression to the ZIP writer.

Shared strings require a workbook-wide index and a separate part. The initial table
writer uses inline strings. The public export API and table selection shipped
in `cfgh.2`. Type inference is a separate choice in the table mapper.

Verify both the OPC graph and the values seen by an independent XLSX reader. Keep the core and its runtime dependency-free.
