# Live worksheet formulas in PDF.js

> This is the viewer record for `bd9s.2`. The [worksheet guide](../../../README.md#worksheet-calculations-in-a-viewer)
> explains the supported formulas. The [later verification](2026-12-16-interactive-worksheet-forms.md)
> checks saved PDF objects and simulates calculation events separately.

On December 4, 2026, PDF.js 6.4.299 (build `d0991a0d5`) ran the saved worksheet's field calculation actions in its QuickJS engine. The viewer ran in Chrome 158.0.8127.108 on Windows, with a fresh browser profile.

The workbook came from `buildXlsxImport` in `test/helpers/build-xlsx-import.ts`, using the forward-reference row in `test/xlsx-live-formulas.test.ts`. After `Document.AddXlsx(bytes, { interactiveForms: true })` and `Save()`, the PDF.js viewer opened the PDF and displayed the End worksheet. The check focused the editable A2 widget, selected and replaced its text, and moved focus to commit each edit. The values below came from the rendered input and read-only result widgets.

| Committed edit | End!A2 | End!C2 (`SUM($A$2,'Sales'!$A$3)`) | End!B2 (`IF(C2>43,C2*2,0)`) |
|---|---:|---:|---:|
| Initial display | 2 | 44 | 88 |
| Enter 8 | 8 | 50 | 100 |
| Enter 0 | 0 | 42 | 0 |

PDF.js read the calculation order as Sales!A3, End!C2, End!B2. Sales!A3 supplied 42 from the first worksheet. End!C2 updated before End!B2 even though B2 appeared first in the source row.

A second workbook tested a numeric-looking text result. End!C2 held `IF(A2>0,"003",7)` and End!B2 held `SUM(C2)`. Entering 8 in A2 displayed `003` in C2 and `0` in B2. Entering 0 displayed `7` in both fields.

An untouched input with workbook value `1.204` displayed `1.20` using Excel's two-decimal format. After an edit to another cell, multiplying that input by 1,000 produced 1,204. Adding the edited input, first 8 and then 0, produced 1,212 and 1,204.

For `B2=10/A2` and `C2=B2+A2`, entering 2 produced 5 and 7. Entering 0 kept both results at their last valid values. Entering 4 produced 2.5 and 6.5.
