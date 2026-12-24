# Findings from documentation checks

This review (`d2s7`) covers 27 November through 24 December 2026.
It compares documentation commits, fixture records and verification notes
with Beads, including issues closed during the period. The checks below
use `d41be34a` as the baseline. Run `bd show <id>` for current status.

## Open findings on 24 December

| Bead | How to see the issue | What to check in the meantime |
|---|---|---|
| `jax5` | [Append validation data after approval](2026-12-23-signing-and-verification.md#check-validation-data-and-permissions). The author's level 2 verdict changes from `ok` to `violated`. | Inspect `docMDP` separately. Both signatures and both digests still verify. |
| `mlnw` | [Copy a paragraph with class attributes](2026-12-24-tagged-pdf.md#class-attributes-after-copying). Extraction, split and merge keep `/C` but lose the class definition. | Compare resolved spacing after reopening. Direct alignment survives and can hide the loss. |
| `l2x9` | [Remove an EAN-13 layer](2026-12-18-authoring.md#barcode-layer-removal). Both render modes leave the digits on the page. | Use `text: false` to omit the label. Inspect the saved text as well as paths and images. |
| `i20c` | [Invert a soft mask](2026-12-18-page-rendering.md#soft-mask-transfer-and-backdrop-checks). Neither raster nor SVG applies `/TR`. | Use known sample colours. Both previews agree even when the inversion is missing. |
| `lm3r` | [Change the mask backdrop](2026-12-18-page-rendering.md#soft-mask-transfer-and-backdrop-checks). SVG ignores `/BC`. | Compare the raster samples under an unpainted area of the mask. |
| `zz03` | [Compare accepted SVG fixtures](../../../test/fixtures/svg/PROVENANCE.md#check-the-accepted-images). A missing or skipped case can escape detection. | Match the accepted names against the files on disk and the cases written during regeneration. |

## Resolved findings and controls

These are regression checks for earlier findings. The commit column
identifies the fix or the verification record.

| Bead | Commit | Check |
|---|---|---|
| `f2jz.10`, `f2jz.16`, `f2jz.25` | `345ba2a9`, `5fb3b0f6`, `16912a88` | [Print the filing](2026-12-09-rrd-filing-fidelity.md#reproducing-the-original-settings-differences-in-chrome) with matching fonts and print area. Compare section spans, links and line baselines. |
| `nv44` | `0fe07a3a` | [Subset a TrueType font](2026-12-23-text-authoring-and-font-subsets.md#follow-a-glyph-through-the-truetype-subset) and compare the caller's original Buffer before and after saving. |
| `ktka` | `dd91b661` | [Check Standard-14 unembedding](2026-12-14-font-unembedding.md). PDF/X and PDF/UA declarations protect the embedded font program. |
| `3b8f` | `3bf880d6` | [Reopen the XML layout](../../../test/fixtures/layout-xml/PROVENANCE.md#check-the-reopened-table). The spanning header and tall cell belong to one grid. |
| `bir1` | `77361a51` | [Probe mesh gaps and transformed bounds](2026-12-18-page-rendering.md#mesh-pattern-coverage). Only uncovered samples inside the pattern receive its background. |
| `zdae` | `31e4319a` | [Read the tagged barcode](2026-12-18-authoring.md#barcode-structure-marking). The symbol and label share structure marking. Layer membership is a separate check under `l2x9`. |
| `v0nv` | `7cb267ad` | [Round-trip the Acrobat stamp](../../../test/fixtures/xfdf/README.md#verify-the-stamp). Verify nested appearance streams in the exported XFDF. |
| `6c88` | `4539aca5` | [Check the embedded WOFF map](2026-12-18-html-export.md#verify-the-character-map) from each span character to its glyph. |
| `g0rl` | `5f17bb7b` | [Try a match with no glyphs](2026-12-16-redaction-coverage.md#search-matches-and-removal-boxes). Both redaction methods count zero and leave metadata intact. |
| `ickw` | `0f4ba259` | [Decode the independent Group 3 strip](2026-12-17-scanned-images-and-embedded-fonts.md#fax-row-decoding) to cover three-pixel shifts and long runs. |
| `q7v`, `dstx` | `4b6afca2`, `48370d82` | [Compare PDF/X preflight reports](../../../test/fixtures/pdfx/PROVENANCE.md#callas-preflight). A clean callas report alone cannot verify the embedded data or JPEG 2000 container checks. |
| `eibe` | `0f8d932a` | [Compare quarter turns on proof sheets](2026-12-19-proof-sheets-and-text.md#quarter-turns-on-printed-sheets) with the source page, including a nonzero crop origin. |

The `drky` documentation corrections in `8f363014` cover
[group opacity](2026-12-18-page-rendering.md#group-opacity-with-omitted-isolation),
[the 0.4 highlight default](2026-12-19-form-removal-and-flattening.md#highlight-opacity),
[partial image redaction](2026-12-16-redaction-coverage.md#baseline-jpeg-redaction)
and [stamps on cropped pages](2026-12-23-text-authoring-and-font-subsets.md#stamp-an-existing-page).
The `itn7` checks in `d41be34a` distinguish a [Fast Web View header from a valid layout](2026-12-24-fast-web-view.md#check-the-input-and-the-saved-bytes)
and [repeated selections](2026-12-24-tagged-pdf.md#page-copies) from the
loss of class definitions on a single copy.
