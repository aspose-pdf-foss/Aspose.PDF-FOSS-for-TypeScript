# Migration and scope checks

Epic `6t2v` recorded five decisions from the Java comparison. The table
distinguishes those decisions from capabilities added since September.
Use [the migration table](../../../README.md#map-facade-operations-to-document-and-page)
for the current TypeScript calls.

| Decision | Current boundary | Evidence |
|---|---|---|
| `6t2v.1` Facades | Operations live on documents, pages and forms. File helpers cover common disk workflows. There is no separate facade or plugin API. | [Exports](../../../src/index.ts), [file helpers](../../../src/node.ts), [README checks](../../../test/readme-api.test.ts) |
| `6t2v.2` Document scripts | Opening and reading actions never dispatch scripts. Explicit form operations can recognise standard calls or interpret a restricted language. | [Stored scripts](../../../test/docjs.test.ts), [native recognition](../../../src/afcall.ts), [custom calculations](../../../test/aform-custom.test.ts) |
| `6t2v.3` XFA | Conversion creates or reconciles editable fields. Native dataset edits and flattening are separate operations. | [Conversion](../../../test/xfaconvert.test.ts), [Adobe hybrids](../../../test/xfa-real.test.ts), [dynamic forms](../../../test/xfa-dynamic-oracle.test.ts) |
| `6t2v.4` Word input | A WordprocessingML package reflows through the layout engine. Binary `.doc` is outside this reader. | [Word and LibreOffice inputs](../../../test/fixtures/docx/PROVENANCE.md), [placement](../../../test/docx-import.test.ts) |
| `6t2v.5` Printing and media | The host owns the queue. Later work (`sxh9.6`) added passive media annotations. Playback remains with the viewer. | [Viewer preferences](../../../test/document-viewerprefs.test.ts), [media tests](../../../test/media.test.ts), [host decision](../specs/2026-12-16-host-print-adapter-design.md) |

## Check the migrated result

| Issue | TypeScript operation | Verify |
|---|---|---|
| `w7ma.1` | [Document events](2026-12-18-authoring.md#catalog-actions) | Reopen all five bindings separately from the opening action and named scripts. |
| `w7ma.2` | [Action formatting](2026-12-19-interactive-actions-and-stamps.md#viewer-commands-and-visibility) | Compare text, warnings and refusal reasons without running scripts. |
| `w7ma.3` | [Text encoding](../../../README.md#encode-extracted-text-as-bytes) | Compare bytes after extraction, including line endings and the optional BOM. |
| `o2vl.1` | [Matching pages](2026-12-19-composition-and-navigation.md#match-pages-by-index-across-documents) | Check alignment, missing slots and the saved PDF version. |
| `o2vl.2` | [Mixed margins](2026-12-19-composition-and-navigation.md#check-margins-in-displayed-coordinates) | Check rotated widgets and incoming destinations after resizing. |
| `o2vl.3` | [Continuation sheets](2026-12-19-page-layout-and-output.md#horizontal-cuts) | Compare each band at original scale and inspect the blank area below it. |

For concatenation, [compare saved catalogs and file output](2026-12-19-whole-document-merge.md).
To bring comments onto existing pages, [check review import](2026-12-21-review-consolidation.md)
and verify the destination content streams after reopening. For marks
stored in page content, [inspect placement IDs](2026-12-19-interactive-actions-and-stamps.md#content-stamps).
For TIFF delivery, [choose a color mode](../../../README.md#choose-a-tiff-color-mode)
and check [compression tags and pixels](2026-12-18-raster-output.md#verify-tiff-compression)
on every frame, including indexed palettes and adaptive bilevel output.

Merge two documents carrying distinct page labels or text. Extract pages
`[2, 1, 2]` from the result and check the reopened order. `doc.Pages[0]`
selects the first handle, while `ExtractPages` takes one-based numbers.
`Split()` returns documents. Await the file helpers before reading their
output. Check a page containing text and an image to distinguish extracting
an embedded asset from [rendering the whole page](2026-12-18-page-rendering.md).

When migrating [C++ TextDevice](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/src/public/text_device.cpp#L37),
check the extracted string first, then [encode it](../../../README.md#encode-extracted-text-as-bytes)
and compare [exact bytes](../../../test/textbytes.test.ts). For example,
`“€”` yields `93 80 94` in Windows-1252 and `3F 3F 3F` in Latin-1 with
replacement. For U+1F600 expect one `3F` in either legacy encoding,
`3D D8 00 DE` in UTF-16LE and `D8 3D DE 00` in UTF-16BE without a BOM.
The default UTF-8 output is `F0 9F 98 80`. Set `unmappable: 'error'`
to detect loss before writing a file.

## Separate storage, calculation and conversion

1. Save a named script and a different opening action. Reopen, remove
   the named script, save again and verify the opening action survives.
   Inspect field actions independently. The [source scan](../../../test/aform-noexec.test.ts)
   guards against general evaluator entry points. It cannot verify the
   semantics of either form interpreter.
2. Compare a recognised single AForm call with a custom expression.
   Include a calculated field outside `/CO`. Check `changed`, `notInOrder`
   and `unrecognised` before and after enabling `customScripts`. Check
   the value and the formatted appearance separately using the
   [invoice example](2026-12-19-interactive-forms-and-xfa.md). Repeat with
   [save-time calculation](2026-12-18-form-template-editing.md#appearances-exports-and-saving).
3. Compare [native and converted XFA](2026-12-18-xfa-data-and-events.md)
   on fresh copies. Include a hybrid and a dynamic form. Compare stored
   dataset, saved form instance and AcroForm values. Inspect `fields`,
   `dataOnly`, `pagesCreated`, `skipped` and `xfaRemoved`. Repeat with
   `evaluateEvents` and check the reopened widgets. An unsigned signature
   field also prevents conversion. Only try flattening on a separate copy
   after checking the editable result.

Compare the [formatter tests](../../../test/actionscript.test.ts) with
[`GetECMAScriptString`](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/src/public/pdf_action.cpp#L68)
as text only. Check that page 1 becomes page 0 and that the same name
produces distinct destination and menu calls. The [TypeScript formatter](../../../README.md#format-a-viewer-action-as-javascript)
reports omitted views and refuses field selection and raw scripts.

## Check layout and host boundaries

- Run [the same DOCX](../../../README.md#render-a-word-document) through
  the document, flow and rectangle methods. Include a header, an
  unavailable font, a paragraph tab, a table-cell tab and a page break.
  Compare `dropped` with `degraded` by name and count. Capture late
  placement through `onSkipped` for a flow. Check the original report
  stays unchanged. Inspect `remainder` on the rectangle. Check note
  positions and numbering using the [note tests](../../../test/docx-notes.test.ts).
- Set the print range after selecting pages. Reopen the output and check
  preferences on the resulting sheets. These tests require no print queue.
- Reopen one embedded and one external media reference. Read bytes only
  from the embedded asset. Check the screen rendition before and after
  sanitisation. Check [static RichMedia artwork](../../../README.md#preview-and-flatten-richmedia)
  separately from the clip and player. No installed player or external file is required.

## Run locally

```sh
npm test -- test/document-actions.test.ts test/actionscript.test.ts test/aform-noexec.test.ts test/textbytes.test.ts
npm test -- test/compose-pages.test.ts test/save-version.test.ts test/resize-rules.test.ts test/page-slice-full-sheet.test.ts
npm test -- test/readme-api.test.ts test/merge.test.ts test/split.test.ts test/node.test.ts
npm test -- test/docaction.test.ts test/docjs.test.ts test/aform- test/xfaconvert.test.ts test/xfaconvert-events.test.ts test/xfa-real.test.ts test/xfa-dynamic-oracle.test.ts
npm test -- test/docx-import test/docx-file.test.ts test/docx-notes.test.ts test/wml-tabs.test.ts test/tab-oracle.test.ts test/spacing-oracle.test.ts
npm test -- test/document-viewerprefs.test.ts test/media.test.ts
```
