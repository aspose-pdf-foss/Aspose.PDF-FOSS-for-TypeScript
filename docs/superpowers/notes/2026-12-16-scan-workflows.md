# Scan inspection, document segments and cleanup

Epic `q13b` covers finding candidate sheets, copying sections and applying
reviewed changes. The [README examples](../../../README.md#inspect-scanned-pages)
use 1-based physical page numbers throughout. The checks below distinguish
rendered pixels, extracted text and the document objects that remain editable.

## Inspection

[Inspection tests](../../../test/inspect-scans.test.ts) for `q13b.1`
(`e2506c40`) cover the following cases.

- With the default tolerance, a sample of 247 against otherwise white
  channels counts as background. A sample of 246 counts as ink. Two
  blank candidates can therefore have different RGB bytes.
- The rotated CropBox `[30, 40, 100, 90]` renders at 100 × 140 pixels at
  144 dpi and 90°. The reported ink rectangle `[40, 50, 60, 60]` remains
  in source page coordinates. A fractional box clips the last pixel.
- Hidden OCR can differ between matching sheets. A forced SHA-256 collision
  still gives separate groups for distinct images. Even equal pixel counts
  require matching dimensions.
- A visible highlight alone prevents blank classification unless
  `annotations: false` is supplied. Canvas limits and image decoding errors
  propagate. The fixtures include packed 1-bit DeviceGray and invalid JPEG data.

## Segmentation

[Split tests](../../../test/split-by.test.ts) for `q13b.2` (`d0726429`)
check exact bookmark depth, repeated targets, per-page regex evaluation,
preambles and no-match input. The [separator table](../../../README.md#split-documents-into-segments)
uses the same seven sheets as the blank-run test, including both edge runs.

For a text split into `[1]`, `[2, 3]` and `[4]`, reopen the middle segment.
Its first page retains label `S-2`. A link to source page 3 now points to
output page 2. A link to source page 4 loses its local action. The title
and layer survive. Edit the field and reopen once more to check the value.
The source still saves to the original bytes. [Page archive tests](../../../test/page-archive.test.ts)
also exercise split boundaries and manifest page numbers.

## Cleanup and grid extraction

[Cleanup tests](../../../test/scan-cleanup.test.ts) for `q13b.3`
(`136fc008`) cover explicit duplicate choices and a surviving match within
the selection. With a margin of 3, a rotated sheet cropped to
`[14, 20, 100, 80]` yields `[14, 27, 48, 53]` in both the preview and the
reopened copy. A blank sheet keeps its original box. A retained text
field accepts edits after ordinary cleanup.

For grid output, compare both saved boxes with the preview at 0°, 90°,
180° and 270°. The appearance test compares each row of cell pixels with
the source, including a stamp and field crossing the gutter. It checks
that no live annotations or fields remain in the cells and that the source
field still works. A separate barcode fixture needs data from an omitted
page, so the appearance must be generated before copying the selection.

## Reproduce the checks

Run from the repository root with development dependencies installed.
The focused run on 2026-12-16 passed 141 tests in 10 files.

```sh
npm test -- test/inspect-scans.test.ts test/split-by.test.ts test/scan-cleanup.test.ts test/compare-rendering.test.ts test/page-archive.test.ts test/pagerange.test.ts test/page-slice test/readme-api.test.ts
```

All four README examples compiled against the local API and ran on
in-memory PDFs. The cleanup example kept the selected OCR copy on page 2,
dropped page 5 and produced the previewed boxes. The blank split with
`'next'` saved two segments that reopened with two and five pages.
The spread preview matched both saved page boxes at 0° and 90°.

### Independent clipping check

This optional script uses pypdf 6.21.4, pypdfium2 5.13.0 and Pillow.
Run it from the repository root. The input has a red half, a green gutter
and a blue half after rotation. pypdf checks both saved boxes, then widens
them to the whole sheet. PDFium samples the left half, gutter and right
half of each expanded page. The first page rendered red, white, white.
The second rendered white, white, blue. This verifies clipping on the
fixture. The PDF content streams can still contain the other half.

```python
from io import BytesIO
from subprocess import check_output
from pypdf import PdfReader, PdfWriter
import pypdfium2 as pdfium

source = """
import { Document } from './src/index.ts';
import { buildMultiPageTextPdf } from './test/helpers/build-text-pdf.ts';
const doc = Document.Open(buildMultiPageTextPdf([
  '1 0 0 rg 10 20 100 28 re f 0 1 0 rg 10 48 100 4 re f 0 0 1 rg 10 52 100 28 re f',
]));
doc.Pages[0].CropBox = [10, 20, 110, 80];
doc.Pages[0].Rotate = 90;
const result = doc.ApplyScanCleanup({ grid: { columns: 2, rows: 1, gutter: 4 } });
process.stdout.write(result.Save());
"""
data = check_output(["node", "--import", "tsx", "--input-type=module", "-e", source])
reader = PdfReader(BytesIO(data))
assert len(reader.pages) == 2
boxes = [[10, 20, 110, 48], [10, 52, 110, 80]]
writer = PdfWriter()
for page, box in zip(reader.pages, boxes):
    assert page.rotation == 90
    assert list(page.mediabox) == list(page.cropbox) == box
    for rect in (page.mediabox, page.cropbox):
        rect.lower_left = (10, 20)
        rect.upper_right = (110, 80)
    writer.add_page(page)
expanded = BytesIO()
writer.write(expanded)

red, blue, white = (255, 0, 0), (0, 0, 255), (255, 255, 255)
pdf = pdfium.PdfDocument(expanded.getvalue())
for i, colors in enumerate(([red, white, white], [white, white, blue])):
    image = pdf[i].render(scale=1).to_pil().convert("RGB")
    assert image.size == (60, 100)
    samples = [image.getpixel((x, 50)) for x in (14, 30, 46)]
    assert samples == colors
    print(i + 1, samples)
pdf.close()
```
