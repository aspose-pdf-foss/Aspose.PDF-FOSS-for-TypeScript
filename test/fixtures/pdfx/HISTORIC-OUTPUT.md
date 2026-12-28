# Independent preflight of historic PDF/X output

On 2026-12-02, Qoppa jPDFPreflight v2022R1.34 returned a successful result
with zero findings for each of the following files saved by this library.
The [SHA-256 digests](historic-output.json) identify the exact bytes. CI
regenerates all four files and compares their digests.

| Qoppa profile | Source converted by this library | Result |
|---|---|---|
| PDFX_1a_2001 | Ghostscript X-1a with two embedded subset fonts, CMYK vector art and a gray wedge | Pass |
| PDFX_1a_2001 | New two-page job with RGB fills explicitly converted to CMYK and an embedded CMYK press profile | Pass |
| PDFX_3_2002 | Ghostscript X-3 with the same text and artwork | Pass |
| PDFX_3_2002 | New two-page job with Lab fills and an embedded CMYK press profile | Pass |

The original Ghostscript X-1a file **failed** the 2001 profile. Its version
entry contains `PDF/X-1a:2001`, while the profile expects `PDF/X-1:2001`.
The [family check on this input](PROVENANCE.md#check-the-x-1a-declaration)
accepts Ghostscript's spelling. The converted file passes the 2001 profile
with `/GTS_PDFXConformance (PDF/X-1a:2001)` beside the corrected version.
The original Ghostscript X-3 with an embedded ICC profile **passed** the
2002 profile. The [local declaration checks](PROVENANCE.md#change-one-declaration-at-a-time)
also compare `'3'` and `'3:2002'` on edited copies. The Qoppa result
above applies to the original input.
Running the X-3:2002 profile on the converted X-1a job **failed** on the
edition declaration.

## Profile-free X-3 inputs

All four saved outputs above embed an ICC profile. The following
[Ghostscript inputs](PROVENANCE.md#check-the-output-condition) omit it.
These results compare the original files before conversion.

| Check | `CGATS TR 001` | `CGATS TR001` |
|---|---|---|
| Library `ValidatePdfX('3')` | No `OutputIntent` error | One `OutputIntent` error |
| Library `ValidatePdfX('3:2002')` | No `OutputIntent` error | One `OutputIntent` error requiring an embedded profile |
| Qoppa `PDFX_3_2002` | Incompatible CMYK and gray | Incompatible CMYK and gray |
| [callas Verify compliance with PDF/X-3](PROVENANCE.md#callas-preflight) (`dstx`) | No findings | No findings |

Both library selectors distinguished the internal space. The callas
profile accepts several PDF/X editions, including X-3:2002. Its result
on these inputs does not verify the four saved outputs above.

## Reproduce the checks

Use Java 17 or newer and the official jPDFPreflight v2022R1.34 JAR, SHA-256
`bb7fe2b104647c5101b9b11fefa688b4aa01d9383693cf0631dbeb06332c27c7`.
The checker runs locally as a development tool. [Qoppa download](https://www.qoppa.com/pdfpreflight/download/) · [Edition-specific profile API](https://kbdeveloper.qoppa.com/validate-pdf-compliance-with-sub-formats-pdfx-1a-2001-pdfx-1a-2003-pdfx-3-2002-pdfx-3-2003/)

From the repository root, set `QOPPA_JAR` to the JAR path. In PowerShell:

```powershell
$out = Join-Path $env:TEMP 'historic-pdfx'
node --import tsx scripts/gen-historic-pdfx.ts $out
foreach ($target in '1a:2001','3:2002') {
  foreach ($source in 'ghostscript','authored') {
    $pdf = Join-Path $out ($target.Replace(':','-') + '-' + $source + '.pdf')
    java '-Djava.awt.headless=true' -cp $env:QOPPA_JAR scripts/CheckHistoricPdfX.java $target $pdf
    if ($LASTEXITCODE -ne 0) { throw "Preflight failed for $pdf" }
  }
}
```

When serialized bytes change, rerun these profiles before updating the digests.
