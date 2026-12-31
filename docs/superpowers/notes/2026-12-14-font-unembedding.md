# Font substitution after unembedding

**Defer broader font removal.** In this 2026-12-14 study for `jlcc.4`, all
seven TrueType cases preserved the PDF widths and extracted text, yet each
exceeded the visual tolerance in at least one renderer. The Helvetica control
also exceeded it. The largest displacement of a glyph edge was 10 pt on
24 pt Consolas. The largest line-end shift was 1.6 pt on 18 pt Segoe UI
Bold Italic. The study left the public optimizer unchanged.

The [.NET reference](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-.NET/blob/f2031d86385754816d35804717d2e02a6e1ecbd6/src/Optimization/FontSubsetter.cs#L594-L625)
can use an installed family to decide whether to detach a program.
Availability on the optimizing machine gives no guarantee about the
reader's machine. In the Arial CID case, removing 15,034 bytes changed
82.62% of the combined ink mask in PDF.js. Supplying the original TrueType
bytes explicitly to the TypeScript substitution handler reproduced each
of the seven embedded baselines exactly.

For the shipped option see [Check Standard-14 Font Removal](../../../README.md#check-standard-14-font-removal).
The [font regression guide](2026-12-17-font-recovery-and-postscript.md) covers the related reader and optimizer checks.

## Decision criteria

These are proposed screening thresholds for this study. No caller has
approved a destructive operation. Require unchanged text and advance widths,
zero newly blank cells, at most **0.5 pt** movement of any sampled glyph
edge or the line's right edge, and at most **5%** changed ink in **each**
target renderer. At this resolution one pixel is 0.2 pt. The geometry
tolerance allows two pixels of variation. The ink check catches shape
changes even when outer edges stay fixed. A missing line fails the check.

Reconsider a wider opt-in only for an identified set of viewers, available
faces and scripts with an explicitly accepted tolerance. Exclude profiles
requiring embedding regardless of visual results. Keep unknown mappings
and unavailable substitutes embedded. A pass on these short samples would
still require checks for glyph identity, clipping and collisions on real
documents.

## Visible differences

Each result gives **maximum glyph edge displacement in pt / signed line-end
shift in pt / changed ink**. Positive shifts move right. Each comparison
uses the same renderer for both PDFs. Bytes saved are file-size differences
after save and reopen. None of the 192 before/after cell comparisons lost
all ink. A nonempty rectangle can still contain the wrong glyph.

| Face | Bytes saved | TypeScript default | PDF.js | Windows.Data.Pdf |
| --- | ---: | ---: | ---: | ---: |
| Helvetica (Type 1 control) | 103,355 | 1.0 / +0.2 / 23.51% | 1.0 / +0.2 / 23.80% | 1.6 / +0.2 / 20.59% |
| Arial | 566,517 | 1.6 / 0.0 / 24.62% | 1.6 / 0.0 / 24.90% | 0.0 / 0.0 / 0.13% |
| Times New Roman | 663,375 | 1.2 / +0.6 / 33.11% | 4.8 / +0.2 / 22.04% | 0.2 / 0.0 / 0.05% |
| Consolas | 252,403 | 10.0 / +0.6 / 69.09% | 0.4 / 0.0 / 7.72% | 0.0 / 0.0 / 0.07% |
| Segoe UI Bold Italic | 324,458 | 3.6 / -1.0 / 55.40% | 5.0 / +1.6 / 60.21% | 0.2 / 0.0 / 0.20% |
| Liberation Serif Italic | 212,741 | 2.2 / +0.8 / 68.73% | 4.8 / -0.2 / 70.25% | 2.0 / +0.8 / 58.09% |
| Arial CID | 15,034 | 0.8 / 0.0 / 21.73% | 8.6 / -0.2 / 82.62% | 1.2 / +0.8 / 38.73% |
| Liberation Sans CID | 6,487 | 0.0 / 0.0 / 0.00% | 8.4 / -0.2 / 82.41% | 6.4 / +0.8 / 76.59% |

The four simple Windows faces passed the proposed visual screen in the
Windows renderer. Even on that machine the Arial CID subset exceeded the
thresholds. Segoe UI Bold Italic moved the end of the line in opposite
directions in TypeScript and PDF.js. These results measure ink placement on
fixed PDF pages. They do not measure paragraph reflow.

## Fixtures and controls

- The [probe](../../../scripts/measure-unembedding.ts) writes fresh one-page
  PDFs. The control names Helvetica and embeds the repository's Nimbus Sans
  Type 1 program with WinAnsi and explicit widths. It uses the actual
  [Standard-14 option](../../../src/unembed.ts). The option left every
  other program intact. On disposable copies only, the probe then removed
  `FontFile2` from the simple or descendant descriptor. It disabled all other
  optimization passes.
- Five simple TrueType fonts have WinAnsi, explicit widths and complete font
  programs. The two Type 0 fonts have Identity-H, subset CIDFontType2 programs,
  CIDToGIDMap and ToUnicode. The script compares `Widths` or `W` and the
  library's extracted text before and after reopening. The exact-face control
  supplies original bytes with `SetFontSubstitutionHandler` for TrueType.
- The upper half of a 384 × 96 pt page contains eight independent 48 pt
  cells, with fixed origins at 24 pt type. The lower half has one continuous
  18 pt run. Simple samples use `AWim0g@7` and `AVATAR Wi1 minimum 012345`.
  CID samples use `AéΩЖЯДπg` and `AV café Ωμέγα Привет 123`.
- At 1,920 × 480 pixels (360 dpi), the [comparison](../../../scripts/unembed-drift.ts)
  classifies black-on-white pixels below 128 as ink. It measures the largest
  absolute change of the four bounding edges across the eight cells, the
  change in the rightmost ink pixel of the line, and the count of pixels
  present in just one mask divided by the union for the whole page.
  [Unit checks](../../../test/unembed-drift.test.ts) cover known shifts,
  missing ink, empty baselines and size mismatch. A repeat run produced
  identical measurements for all eight pairs.

## Standards impact

The probe creates a structure tree to let the PDF/UA rules run. It counts
only embedding errors. These samples are not certified profile documents.
No embedded baseline triggered the selected embedding checks.

| Family | Selectors tested | Result after removal |
| --- | --- | --- |
| [PDF/A](https://wwws.loc.gov/preservation/digital/formats/fdd/fdd000318.shtml) | 1a, 1b, 2a, 2b, 2u, 3a, 3b, 3u, 4, 4e, 4f | All eight cases triggered `FontEmbedded` at each of the 11 levels. |
| [PDF/X](https://pdfa.org/pdfx-the-key-facts/) | 1a:2001, 1a, 3:2002, 3, 4, 4p | All eight triggered `FontEmbedded` at each of the six selectors. |
| [PDF/UA-1](https://pdfa.org/wp-content/uploads/2021/04/Matterhorn-Protocol-1-1.pdf#page=18) | 1 | Matterhorn failure 31-009 applies to visible text. The library's curated part 1 rules do not emit `FontNotEmbedded`. |
| [PDF/UA-2](../../../src/uafont.ts) | 2 | The visible-font rule for 8.4.5.5.1 emitted `FontNotEmbedded` for six simple fonts. Its Type 0 exemption left the two CID cases without this finding. |

Silence from a curated validator does not establish conformance. A separate
test set XMP identification on four fresh control copies and verified the
declarations after reopening. The Standard-14 option retained the program
for PDF/A-2 and removed it for PDF/X-4, PDF/UA-1 and PDF/UA-2. The test
only changed identification metadata and made no claim that those four
PDFs passed full validation.

**2026-12-14 follow-up (`ktka`).** The optimizer now keeps the program for
all four declarations. The [save and reopen tests](../../../test/optimize-unembed.test.ts)
also cover PDF/X-1a and PDF/X-3 files with identification only in `/Info`.

## Convert after removing the program

Before converting, [check for incomplete widths](2026-12-17-font-recovery-and-postscript.md#check-widths-before-removal).
A glyph that relies on the embedded program for its advance can lose
that spacing when the program is removed (`vw4u`).

This follow-up checks the built-in renderer and PDF/A-2b validator
for `29z6.4` and `29z6.6`. The viewer measurements above use different
inputs. Use the [unembedding fixture](../../../test/optimize-unembed.test.ts)
with Nimbus Sans, `ABCDEF+Helvetica`, WinAnsi, `AVA` at 20 pt and
`omitWidths: true`. Run [checkFontRemoval](../../../README.md#check-standard-14-font-removal)
and reopen the saved bytes before calling [checkArchivalFonts](../../../README.md#check-bundled-substitutes-in-pdfa).

On `b3f15146` the first save reduced the PDF from 104,966 to 834 bytes.
The removed program accounted for 104,001 bytes. Its removal changed the
rendering. The next comparison uses the unembedded preview as the baseline.

| Input to conversion | Options | Result after saving and reopening |
|---|---|---|
| Without stated widths | Default | `applied` names Liberation Sans. No PDF/A-2b errors. All pixels match the preview. |
| Without stated widths | `preserve: ['fontEmbedding']` | No embedding action. `FontEmbedded` remains. |
| With the builder's flat widths of 1000 | Default | The advances disagree. `FontEmbedded` remains. |

In the default run `report.fontEmbedding` is absent. Check the
`FontEmbedded` action in `applied`. Inspect the new `/FontFile2` and
compare used and unused outlines in the [substitute tests](../../../test/pdfa-std14.test.ts).
Repeat removal on the converted PDF. Its PDF/A declaration now prevents
removal. Check the reason in `unembedSkipped`.

```sh
npm test -- test/optimize-unembed.test.ts test/pdfa-std14.test.ts test/unembed-drift.test.ts
```

## Reproduce

To isolate the effect of an external substitute after unembedding,
[compare render font sources](2026-12-30-font-management.md#compare-render-font-sources)
on the saved PDF. Keep one render without registered sources as the control.

Run from the checkout with project dev dependencies installed on Windows.
This run used source `8ece2cfc`, Node v24.16.0, Windows build 26300,
[Windows.Data.Pdf](../../../scripts/unembed-windows.ps1) 10.0.26100.1 (WinBuild.160101.0800),
PDF.js 6.4.299 in Node with `disableFontFace: true`, `useSystemFonts: false`
and its standard font data, and @napi-rs/canvas 1.0.10. PDF.js in a
browser and interactive reader applications can choose other substitutes.
Windows supplied Arial, Times New Roman, Consolas and Segoe UI Bold Italic.
The PDFs stay local because the probe uses installed font programs.

```powershell
npm install --prefix .tmp/jlcc4-viewer --ignore-scripts --no-save --no-audit --no-fund pdfjs-dist@6.4.299 @napi-rs/canvas@1.0.10
node --import tsx scripts/measure-unembedding.ts
```

The script prints the new run directory under ignored `.tmp/jlcc4-viewer`.
It writes the PDF pairs, native PNGs and `results.json` there. It matches
the actual Windows pixel scale in the other engines, so check the recorded
scale before comparing machines. No viewer package is a project dependency.

| Input face | Program SHA-256 |
| --- | --- |
| NimbusSans-Regular | `779a9c820bbe8b470d36e77bcf949eef7bf1b889184274ba0f51da4c8c883cfa` |
| ArialMT | `edfbd22a3d088fc2f5d7c79b8c9c732df6dc878a60f0a80be0f92a3c7a634404` |
| TimesNewRomanPSMT | `0bf1b21b27b370039b60eca23d532c3fe3fb308750d8f13816db70a6cb666804` |
| Consolas | `cf00b507b3286870cc5064ebd0633c303f70b491a4af25eec2d32df413db0179` |
| SegoeUI-BoldItalic | `f2ecff1a943929f07a7b872c948b1de57fe688ac7d0bab6fc9f624c95a97dbfe` |
| LiberationSerif-Italic | `0e3dea9f8d613e006ccfa62201f33e265d19167bd0907725c3e145368b04fc2e` |
| LiberationSans | `76d04c18ea243f426b7de1f3ad208e927008f961dc5945e5aad352d0dfde8ee8` |
