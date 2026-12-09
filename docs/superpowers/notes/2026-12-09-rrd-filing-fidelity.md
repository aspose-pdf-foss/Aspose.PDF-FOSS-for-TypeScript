# RRD filing fidelity

The full filing aborts TypeScript `Document.AddHtml` in a table on its fourth
source section. A six-section excerpt renders and exposes three gaps in the
general importer. Extend that importer first, then remeasure before deciding
whether to add a specialized RRD renderer. The work is tracked in `f2jz.10`.

## Filing and setup

The source is R.R. Donnelley & Sons Company's December 2013 S-4/A, accession
`0001193125-13-480090`, sequence 1. Its HTML has no stylesheet. It includes 242
explicit `page-break-before:always` paragraphs with a size-3 rule and contents
backlink, 112 named anchors, and legacy tables with percentage-width cells.
The filing uses Times New Roman for most content and Arial Narrow in a notice.
The case-sensitive .NET detector only accepts the break markers after changing
their `Style` attribute name to `style`. [SEC filing](https://www.sec.gov/Archives/edgar/data/29669/000119312513480090/d633964ds4a.htm) ·
[Original HTML mirror](https://edgar-mirror.sec-api.io/29669/000119312513480090/d633964ds4a.htm) ·
[Pinned .NET detector](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-.NET/blob/f2031d86385754816d35804717d2e02a6e1ecbd6/src/Converters/EdgarHtmlRenderer.cs#L29-L42)

- Source SHA-256, including the EDGAR document wrapper, is
  `17674874655f383d2c07d79caa3fe2262689dde15c6b930e99b539b48e9a1633`.
- The excerpt keeps source sections 1, 2, 3, 7, 11, and 19, counted from the
  first cover section and split at the explicit break paragraphs. It retains
  the registration table, contents table, and two linked headings. Its HTML
  SHA-256 is `c5fac8aae05dbefaa28103919de300443cf014baca0534b96dc17f9b578b5ce6`.
- TypeScript at `9a4ce064` and Chrome 152.0.7977.54 used a 658 × 842 pt page with
  90 pt side margins and 72 pt top and bottom margins. TypeScript registered
  the Windows system fonts. The .NET run used default `HtmlLoadOptions` on
  `f2031d86385754816d35804717d2e02a6e1ecbd6` with external resources disabled.
  Its output width was 648.92 pt for the original filing, 657.97 pt for the
  case-normalized filing, and 595 pt for the case-normalized excerpt. All runs
  omitted external images. Chrome's measured media box was 658.08 × 841.92 pt.

## Page breaks and link targets

Count the printed contents backlinks on distinct pages and record how many
baselines fall within the top 120 pt. The source has one cover backlink in
addition to those following explicit breaks. Count PDF link annotations with
positive area and a resolvable local destination. A wrapped HTML link can
produce several PDF annotations. The excerpt omits the targets of some
contents entries, so the two sampled entries both point to retained sections.

| Input and renderer | PDF pages | Backlinks in top 120 pt | Clickable local destinations | Contents page | Two sampled entry destinations |
| --- | ---: | ---: | ---: | ---: | --- |
| Full, Chrome | 340 | 243 / 243 | 359 | 10 | 14, 28 |
| Full, .NET original markup | 418 | 243 / 243 | 243 | 11 | None |
| Full, .NET RRD renderer | 254 | 243 / 243 | 359 | 9 | 13, 21 |
| Excerpt, Chrome | 9 | 6 / 6 | 9 | 6 | 7, 8 |
| Excerpt, .NET RRD renderer | 9 | 6 / 6 | 9 | 6 | 7, 8 |
| Excerpt, TypeScript | 7 | 1 / 6 | 0 | 4 | None |

Chrome and the .NET RRD renderer link the excerpt's cover backlink to page 6
and its Q&A and Summary entries to their headings on pages 7 and 8. Chrome's
`/XYZ` top coordinates are 81.00 and 81.75 pt above those heading baselines,
respectively. The .NET top coordinates match the baselines. Both offsets also
hold in the full filing. TypeScript reports all five excerpt break declarations
as unsupported. Its five post-break backlinks land 354.79 to 625.99 pt below
their page tops. It reports all 37 fragment links as degraded, including the
six backlinks and both sampled entries.

## Table geometry

The registration table declares `width="100%"`, zero cell padding and spacing,
and uses an empty first row to declare percentage-width columns. The
measurements below use the left text-fragment position of each of the five data
cells in the cover registration row. The source row is identical in the full
filing and the excerpt.

| Renderer | PDF page | Text-fragment positions from page left, pt |
| --- | ---: | --- |
| Chrome, full and excerpt | 1 | 96.00, 260.41, 361.82, 421.01, 507.50 |
| .NET RRD renderer, full | 1 | 96.00, 260.38, 361.70, 420.81, 507.02 |
| TypeScript, excerpt | 2 | 96.75, 270.64, 348.46, 411.52, 484.69 |

At the same requested page width, TypeScript shifts the second cell 10.23 pt
right and the last cell 22.81 pt left of Chrome. The .NET RRD renderer's full
filing keeps all five edges within 0.48 pt of Chrome. The narrower .NET excerpt
is used for the break and link comparison only.

The full TypeScript import throws `TypeError: each cell span width must exceed
the cell's horizontal padding` after allocating four pages. Rendering the
first agenda table from source section 4 on its own reproduces the exception.
The table starts with a nonbreaking-space cell and a numbered cell, both
declared at 4%, followed by a wide text cell. The HTML table adapter calls
`autoFitColumns()` without passing the declared cell widths. The renderer also
uses the default 1 px cell padding despite the table's `CELLPADDING="0"`.
The error occurs when the resolved width of a cell leaves zero or negative
space after horizontal padding.

The same defects can affect other HTML with forced breaks, fragment links, and
percent-width tables. The current evidence supports fixing those generic
behaviors first. The comparison covers one filing and one table row, with the
case normalization required to run the .NET RRD renderer.

## Reproduce

Save the original HTML from the SEC or its mirror, then run the following in
the TypeScript repository with Node 24, dependencies installed, and a Chrome
executable. Use a fresh output directory for each run. Each run writes the
HTML input, PDFs that finished rendering, and `metrics.json`. The filing
text and generated PDFs are kept outside the repository.

```powershell
npx tsx scripts/measure-rrd-filing.ts $filing $chrome $fullOutput
npx tsx scripts/measure-rrd-filing.ts $filing $chrome $sampleOutput --sample
```

For the .NET comparison, build the pinned checkout for `net9.0`. Use a console
project that references that build and runs the following code with input and
output paths. Run it on the full `filing.html` unchanged, then on copies of
the full and excerpt HTML in which only the break paragraph's `Style`
attribute name is lowercased. This is equivalent to replacing
`(?i)<p(\s+)style(?==.page-break-before:always)` with `<p$1style`.

```csharp
using Aspose.Pdf;

using var doc = new Document(args[0],
    new HtmlLoadOptions { WithoutExternalResources = true });
doc.Save(args[1]);
```

Append the .NET PDF paths to the corresponding measurement commands to
include their metrics. The six measured PDFs passed `qpdf --check`.
