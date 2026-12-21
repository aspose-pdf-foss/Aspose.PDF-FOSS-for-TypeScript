# XML and workflow interoperability verification

Epic `sxh9` closed on 16 December 2026. I1–I8 shipped library features.
I9 recorded a decision to keep printer access in the host application.
The [workflow guide](../../../README.md#xml-and-workflow-interoperability)
shows which API to use for each task. See the [bookmark comparison](2026-12-18-bookmark-interchange.md)
for C++ byte handling in the C# reader and the [logical XML checks](2026-12-18-accessible-structure.md)
for structure export from an existing PDF.

## What the regression tests cover

| Item and commit | Local evidence | Expected result |
|---|---|---|
| I1 · `eb0509e2` | [Layout binding](../../../test/layout-xml.test.ts) | The .NET template appends two pages with the specified sizes, merged cells, graph and relative logo. A failure on a later page leaves the destination unchanged. |
| I1 follow-up · `3b8f` · `3bf880d6` | [Reopened layout](../../../test/fixtures/layout-xml/PROVENANCE.md#check-the-reopened-table) and [nesting controls](../../../test/table-nested.test.ts) | The four rectangles form one 3 × 2 table. `Wide` has `colSpan: 2` and `Tall` has `rowSpan: 2`. A separate case keeps a nested grid alongside another outer column. |
| I2 · `bdc82e62` | [Template retention](../../../test/layout-xml-save.test.ts) | Rebinding preserves the transformed source layout. Overflow pages and later PDF edits stay out of the XML. |
| I3 · `4791baf2` | [hOCR](../../../test/hocr.test.ts) | Word boxes map through an offset crop and all four rotations. Adding searchable text leaves rendered pixels unchanged. |
| I4 · `0da36cc2` | [Comparison filters](../../../test/compare-filters.test.ts) | Moved headers and detected tables can be excluded separately on each side. Adjacent changed prose remains in the comparison and review marks. |
| I5 · `fd707abd` | [Remote actions](../../../test/remote-actions.test.ts) | Remote page 42 uses index 41 in the file. Unicode paths, string keys, PDF names and window settings survive reopening. |
| I6 · `df60b9e2` | [Media](../../../test/media.test.ts) | Sound, Movie, Screen and RichMedia retain bytes and settings. Tests cover external references, sanitization and PDF/A, PDF/X and PDF/UA findings. |
| Later RichMedia work · `r9r0.6` | [Preview tests](../../../test/rich-media-preview.test.ts) | [Verify the poster and player separately](2026-12-21-review-consolidation.md#compare-static-appearances). Rendering the static artwork requires no clip decoding. |
| I7 · `793d2f72` | [Layer export](../../../test/save-layer.test.ts) | A hidden layer can be exported by identity. The PDF preserves page geometry, nested marks and required resources while omitting unrelated marks and annotations. |
| I8 · `bccdf621` | [C# bookmark XML](../../../test/csharp-bookmark-xml.test.ts) | Ten titles at three levels exercise expansion states and all eight local views. Conversion losses withhold output by default. |
| I9 · `16daf9d8` | [Extraction](../../../test/extract-pages.test.ts), [sheet layout](../../../test/nup.test.ts) and [viewer preferences](../../../test/viewer-prefs.test.ts) | Selecting source pages 2 and 3 produces two output sheets. The copy count and output range are viewer hints. |

## Run the local checks

With the project's development dependencies installed, run these commands
from the repository root. They require neither .NET nor a print queue.

```sh
npm test -- test/layout-xml.test.ts test/layout-xml-save.test.ts test/table-nested.test.ts test/hocr.test.ts test/compare-filters.test.ts
npm test -- test/remote-actions.test.ts test/media.test.ts test/save-layer.test.ts test/csharp-bookmark-xml.test.ts
npm test -- test/extract-pages.test.ts test/nup.test.ts test/viewer-prefs.test.ts test/readme-api.test.ts
npm run typecheck
npm test
```

During the documentation review, all nine README example groups compiled
against the public exports and ran with local inputs. The transform callback
returned the committed stylesheet output. The OCR callback returned sample
hOCR. The portable print example reopened with two sheets, two requested
copies and the inclusive range 1–2. No job was submitted.

## Separate interoperability checks

The following results come from the original implementation checks.
The local tests above do not invoke external readers or a printer.

- The [.NET layout cross-read](../../../test/fixtures/layout-xml/PROVENANCE.md)
  used Aspose.PDF FOSS 26.12.0 under `fr-FR` and inspected both bound pages
  before PDF output. The fixture instructions also cover running the stylesheet.
- The [bookmark cross-read](../../../test/fixtures/csharp-bookmarks/PROVENANCE.md#reverse-check)
  produced identical .NET re-exports for the original and TypeScript inputs.
  The pinned reader ignored parent expansion states and shifted some
  coordinates in both inputs. A matching re-export alone cannot establish
  that the reader preserved every view.
- The [Windows proof](../specs/2026-12-16-host-print-adapter-design.md)
  used Microsoft Print to PDF to check queue selection, copies, margins and
  cancellation. It covered a virtual driver only. A separate adapter remains
  deferred pending a concrete consumer need and an explicit scope decision.
