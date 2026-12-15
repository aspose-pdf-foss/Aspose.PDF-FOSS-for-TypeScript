import { Document, PageFormat } from '../../src/index.js';

/** The text occupies only the upper-left part of a 1000 by 500 OCR region.
 *  Its offset and aspect ratio differ from those of the rendered crop. */
export const scanHocr = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml">
<head><meta name="ocr-capabilities" content="ocr_page ocr_line ocrx_word"/></head>
<body>
  <div class='ocr_page' title='image "page 1.png"; bbox 100 50 1100 550; ppageno 0'>
    <span class="ocr_line" title="bbox 200 100 700 150; baseline 0 0">
      <span title="bbox 200 100 400 150; x_wconf 94" class="first ocrx_word"><strong>Sc</strong>an</span>
      <span class="ocr_word" title="x_wconf 95; bbox 500 100 700 150">caf&#233;</span>
    </span>
  </div>
</body></html>`;

export function croppedScan(rotation: number): Document {
  const doc = Document.New(PageFormat.custom(300, 240));
  const page = doc.Pages[0];
  page.CropBox = [50, 60, 250, 160];
  page.Rotate = rotation;
  page.Graphics().setFillColor([0, 0, 1]).rect(65, 72, 54, 18).fill().apply();
  return doc;
}
