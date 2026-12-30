# EOT demand for PDF-to-HTML export

Defer Embedded OpenType (EOT) sidecars. The C6 roadmap calls for an optional,
rights-aware export when a documented legacy consumer needs it. The sources
checked did not identify a consumer of TypeScript PDF-to-HTML output with an EOT
requirement. [Parity roadmap](https://chatgpt.com/space/page_4c5f78062b0481919e8111a6a72b7e8b)

`f2jz.6` is closed with that deferral decision. The fixed-layout HTML exporter
can inline WOFF with `fonts: 'embed'` and has no EOT sidecar option.
For separate files, [export a fixed bundle](../../../README.md#embed-fonts-in-fixed-html)
and keep each page's font rules with its WOFF assets. A WOFF2 input
can produce [two WOFF files for one PDF font](2026-12-12-html-print-fidelity.md#compare-imported-and-exported-fonts).
On import, a source with `format("embedded-opentype")` is skipped during
[source selection](2026-12-12-html-print-fidelity.md#check-font-fallback).

See [fixed-layout export](../../../README.md#export-pdf-to-html) for current
WOFF options and [print verification](2026-12-12-html-print-fidelity.md)
for the separate HTML import checks.

## Evidence

| Source | Finding |
| --- | --- |
| TypeScript export at `ed99728d` | Fixed-layout `ToHtml` can inline WOFF fonts with `fonts: 'embed'`. Its font gate checks the restricted-embedding bit in the embedded program. [Export options](../../../README.md#html) · [Font gate](../../../src/htmlfontembed.ts) |
| .NET reference at `f2031d86` | `AlwaysSaveAsEOT` and `SaveInAllFormats` can emit a sidecar or use a caller-supplied resource URL. The all-formats CSS includes an EOT source for old IE. The writer copies `fsType` from the program's OS/2 table when available. [Sidecar output](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-.NET/blob/f2031d86385754816d35804717d2e02a6e1ecbd6/src/Converters/PdfToHtml/FontExport.cs#L13-L101) · [EOT writer](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-.NET/blob/f2031d86385754816d35804717d2e02a6e1ecbd6/src/Text/EotWriter.cs) |
| Browser support | W3C testing documents EOT font downloads in IE8, where WOFF downloads are unavailable. Microsoft documents older document modes in Edge IE mode and support through at least 2029 on supported operating systems. A deployment's document mode and font loading still need verification. [W3C webfont tests](https://www.w3.org/International/tests/html-css/webfonts/results-webfonts) · [IE mode features](https://learn.microsoft.com/en-us/deployedge/edge-ie-mode) · [Lifecycle FAQ](https://learn.microsoft.com/en-us/lifecycle/faq/internet-explorer-microsoft-edge) |
| Reported workflow | A 2020 Aspose.PDF for Java user had legacy HTML exports with EOT and WOFF files. Their request was to consolidate the files for a platform migration. The thread gives no browser version or evidence that the new platform needed EOT. [Support thread](https://forum.aspose.com/t/convert-pdf-to-html-using-aspose-pdf-for-java-generate-a-single-html-file-with-all-resources/217808) |

Beads searches for `EOT`, `Internet Explorer`, `IE mode`, and `legacy consumer`
returned C6 alone. GitHub issue searches in `aspose-pdf-foss` for `EOT`,
`embedded opentype`, and `Internet Explorer` returned no matching consumer.
The authenticated GitLab CLI search timed out and the anonymous issues endpoint
returned 404, so private GitLab issues were outside this check.

## Evidence to reopen C6

Record a workflow that consumes exported HTML, its application and document
mode, and a font whose licence permits web redistribution. The fixture should
reproduce the font fallback with today's export and show that the target
consumer renders the intended font when it follows the emitted EOT URL. Cover
restricted embedding, bitmap-only embedding, and no-subsetting permissions
when implementing the sidecar. [EOT format submission](https://www.w3.org/submissions/EOT/) ·
[OpenType embedding permissions](https://learn.microsoft.com/en-us/typography/opentype/spec/os2#fstype)
