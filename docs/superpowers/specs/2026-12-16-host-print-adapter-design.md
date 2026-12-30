# Windows host printing decision and proof

> **Printing (6t2v.5).** [Prepare the output PDF](../../../README.md#prepare-a-pdf-for-printing) in the library. Queue access stays in the host. [Check all seven preferences after page selection](../notes/2026-12-18-migration-and-scope.md#check-a-review-copy)

**Status on 16 December 2026.** The [portable PDF workflow](../../../README.md#prepare-a-pdf-for-printing)
is available in the library. Native queue submission remains deferred.
The [interoperability checks](../notes/2026-12-16-xml-workflow-interoperability.md)
cover the portable API separately from the manual Windows experiment.

## Decision for sxh9.9

Keep native printing in the host application. Defer a separately shipped
adapter until a consumer identifies a Windows workflow that needs direct
queue submission, explains why PDF handoff is insufficient, and the project
explicitly accepts that scope. This decision adds no package API, native
dependency, driver installation or background service.

The TypeScript decision in `6t2v.5` (commit `50791b82`) assigns print intent
to the document and device access to the host. On 2026-12-16, searches of
Beads for `printer` and `printing` found prepress marks and that scope decision.
Issue searches for `printer`, `printing` and `spooler` in the
[public TypeScript repository](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-TypeScript/issues)
returned no matching issues. These checks cover those trackers only. The
parity request identifies a capability in another implementation without
naming a consumer who needs it.

The pinned C# implementation has separate paths for a
[Windows print job](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-.NET/blob/f2031d86385754816d35804717d2e02a6e1ecbd6/src/Printing/PdfPrintJob.cs#L78-L134)
and [PDF output](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-.NET/blob/f2031d86385754816d35804717d2e02a6e1ecbd6/src/Printing/PdfPrintJobPdfFile.cs#L24-L50).
The Windows path expands the range and copies before drawing. The proof
below checks the same ordering with TypeScript rasters and a Windows virtual
queue.

## Portable workflow

Use `ExtractPages` for the selection, `NUp` for optional sheet placement and
`Save` to produce the PDF. For example, on a document with at least three
pages, keep two pages and request two copies from the viewer.

```ts
const sheets = doc.ExtractPages([2, 3]).NUp(1, 1, {
  pageSize: [612, 792], margin: 36,
});
sheets.SetViewerPreferences({ numCopies: 2, printPageRange: [[1, 2]] });
const pdf = sheets.Save();
```

The range addresses the two resulting sheets. Reopen `pdf` and inspect
`GetViewerPreferences()` to verify `numCopies: 2` and `printPageRange: [[1, 2]]`.
[Viewer preferences](../../../README.md#set-viewer-preferences) are hints.
Neither saving nor rendering submits a job. Pass the PDF to a
viewer or the host's existing print path. This preserves PDF drawing commands
and avoids a Windows dependency.

## Contract for a future external adapter

The host owns selection, rendering policy, user confirmation, credentials,
job lifetime and driver errors. It may read pages through the public
`Document` API. No queue calls belong in `src/`.

| Input or event | Host behavior |
| --- | --- |
| Printer | Require an explicitly selected installed queue. Recheck availability before submission. Fail if missing or invalid, with no silent fallback to the default. |
| Pages | Accept inclusive 1-based pairs in caller order. Omission selects all pages. Reject empty, inverted, fractional and out-of-document ranges before opening a job. Preserve explicit repeats. |
| Copies | Validate a positive integer and the total sheet budget before submission. Iterate the selected sequence once per copy and set the driver to one copy. Never multiply by embedded viewer hints. |
| Layout | Use the selected paper and orientation. Accept nonnegative left, top, right and bottom margins in PDF points. Convert each to the nearest hundredth of an inch with `round(points * 100 / 72)`. Intersect the inset sheet with the printable area, reject an empty result, account for the driver origin and center the displayed page at uniform scale. |
| Rendering | Render one sheet at a time with `page.ToImage()` at a bounded resolution. Dispose the host bitmap after drawing and keep the original document unchanged. |
| Cancellation | Check before opening the job and before each draw. Signal cancellation to the controller, stop producing pages and release the job in a finally block. Report how many sheets were drawn. Sheets already delivered to a physical device may be irreversible. |
| Completion | Distinguish cancellation, driver failure and successful submission. Submission acknowledges handoff only. Never retry a partially submitted job automatically. |

## Windows proof

Run from the repository root with Windows PowerShell 5.1, the project build
dependencies and an installed local Microsoft Print to PDF queue. The manual
probe is outside the npm package and the default test suite.

```powershell
npm run build
.\scripts\probe-windows-print.ps1
```

The [host probe](../../../scripts/probe-windows-print.ps1) checks the queue
name, driver and prompt port, uses a noninteractive controller and supplies
unique output paths. It prints only synthetic pages. The [fixture and
verifier](../../../scripts/probe-windows-print.mjs) use the built package to
generate the pages and inspect the resulting PDFs. The probe prints its
temporary directory so the results can be inspected.

Measured on Windows build 26300.10251 with Windows PowerShell 5.1 on
2026-12-16. The four source pages were green, red, blue and black. Each was
504 × 648 points, sized to fill the test inset exactly.

| Check | Observed result |
| --- | --- |
| Selection | An unrecognized queue was refused. The local Microsoft Print to PDF driver wrote a portrait Letter PDF. |
| Range and copies | Pages 2–3 twice produced four sheets. Their center pixels were red, blue, red, blue. |
| Margins | Left, top, right and bottom were 50, 75, 100 and 125 hundredths of an inch. All four 72 dpi renders measured 36, 54, 72 and 90 points respectively, within the one-point tolerance. |
| Cancellation | The second job cancelled on callback two after one draw. No third callback occurred. The final cancellation flag was true and the driver left a zero-byte file. |
| Portable PDF | The reopened PDF contained two Letter sheets, red then blue, with two copies requested and a range of 1–2. The centered images measured 36-point side margins and 49-point top and bottom margins. |

The cancellation flag was still false inside the `EndPrint` handler on this
system. The probe retains the event object, reads it after `Print()` returns
and checks the output separately. The experiment covers the virtual driver
and controlled page geometry only. Physical printer accuracy, paper handling,
network queues and cancellation after handoff remain untested.
