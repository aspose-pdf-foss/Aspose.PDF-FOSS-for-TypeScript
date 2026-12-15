import { expect, it } from 'vitest';
import { Document, LoadLimits, PdfParseError, ResourceLimitError, hocrEngine, parseHocr } from '../src/index.js';
import { croppedScan, scanHocr } from './helpers/build-hocr.js';

it('reads both word classes, inline text and entities in document order', () => {
  expect(parseHocr(Buffer.from(scanHocr))).toEqual([
    { text: 'Scan', box: [200, 100, 400, 150] },
    { text: 'café', box: [500, 100, 700, 150] },
  ]);
  expect(parseHocr(`<div class="ocr_page">
    <span class='ocrx_word' title='bbox 210 100 320 130'>  <em>R&amp;</em><span>D</span>  </span>
    <span class=ocr_word title="bbox 100 100 200 130">漢&#x5B57;</span>
  </div>`, { width: 800, height: 900 })).toEqual([
    { text: 'R&D', box: [210, 100, 320, 130] },
    { text: '漢字', box: [100, 100, 200, 130] },
  ]);
});

it('uses only the declared page and ignores property-like text inside a quoted image name', () => {
  const source = `
    <span class="ocr_word" title="bbox 10 5 35 25">outside</span>
    <div class="ocr_page" title='image "draft; bbox 0 0 20 30; copy.png"; bbox 0 0 120 90'>
      <span class="ocrx_word" title="bbox 10 5 35 25">A<script>ignore</script>&amp;B</span>
    </div>`;
  expect(parseHocr(source, { width: 240, height: 270 })).toEqual([
    { text: 'A&B', box: [20, 15, 70, 75] },
  ]);
});

it('ignores metadata, non-words, blank text and malformed boxes without losing adjacent words', () => {
  expect(parseHocr(`
    <!-- <span class=ocr_word title="bbox 1 1 2 2">comment</span> -->
    <script>const s = '<span class=ocr_word title="bbox 1 1 2 2">script</span>'</script>
    <span class=ocr_line title="bbox 1 1 2 2">line</span>
    <span class=ocr_word_extra title="bbox 1 1 2 2">suffix</span>
    <span class=ocr_word title="bbox 1 1 2 2">&nbsp;</span>
    <span class=ocr_word>missing</span>
    <span class=ocr_word title="bbox 4 2 1 3">inverted</span>
    <span class=ocr_word title="bbox 1 2 3 2">flat</span>
    <span class=ocr_word title="bbox 1 2 3 4oops">bad</span>
    <span class=ocr_word title="x_bbox 1 2 3 4">wrong</span>
    <span class=ocr_word title="bbox 1 2 3 9007199254740992">unsafe</span>
    <span class=ocrx_word title="bbox 10 5 35 25">OK</span>
  `)).toEqual([{ text: 'OK', box: [10, 5, 35, 25] }]);
});

// The first word covers 10–30% of displayed width and 10–20% of height.
// Corners are derived from the crop [50,60,250,160] in PDF user space.
it.each([
  { rotation: 0, quad: [70, 150, 110, 150, 110, 140, 70, 140] },
  { rotation: 90, quad: [70, 70, 70, 90, 90, 90, 90, 70] },
  { rotation: 180, quad: [230, 70, 190, 70, 190, 80, 230, 80] },
  { rotation: 270, quad: [230, 150, 230, 130, 210, 130, 210, 150] },
])('maps the hOCR page through a rotated crop ($rotation degrees) and preserves its pixels', async ({ rotation, quad }) => {
  const doc = croppedScan(rotation);
  const before = doc.Pages[0].ToImage();
  const controller = new AbortController();
  const engine = hocrEngine(async (image, { signal }) => {
    expect(signal).toBe(controller.signal);
    expect(image.mediaType).toBe('image/png');
    expect([image.width, image.height]).toEqual(rotation % 180 ? [200, 400] : [400, 200]);
    return scanHocr;
  });
  const options = { dpi: 144, signal: controller.signal };
  const report = await doc.RecognizeText(engine, options);
  expect(report.pages[0].text).toBe('Scan\ncafé');
  expect(report.pages[0].spans[0].quad).toEqual(quad);
  expect((await doc.MakeSearchable(engine, options)).pages).toEqual([
    { page: 1, status: 'ocr', spans: 2, dropped: 0 },
  ]);
  const page = Document.Open(doc.Save()).Pages[0];
  expect(page.Search('café')).toHaveLength(1);
  const [word] = page.Search('Scan');
  expect(word.hits[0].quad.slice(0, 2)).toEqual(quad.slice(6));
  expect(word.hits.every(hit => hit.renderMode === 3)).toBe(true);
  expect(page.ToImage()).toEqual(before);
});

it('leaves empty pages byte-identical and clips partial words through the OCR pipeline', async () => {
  const doc = croppedScan(0);
  const before = doc.Save();
  for (const empty of ['', '<div class="ocr_page" title="bbox 0 0 800 600"></div>']) {
    const report = await doc.MakeSearchable(hocrEngine(() => empty), { dpi: 72 });
    expect(report.pages).toEqual([{ page: 1, status: 'ocr', spans: 0, dropped: 0 }]);
    expect(doc.Save()).toEqual(before);
  }
  const engine = hocrEngine(() => Buffer.from(`
    <div class="ocr_page" title="bbox 10 10 110 110">
      <span class="ocr_word" title="bbox 5 20 30 40">edge</span>
      <span class="ocr_word" title="bbox 150 20 180 40">outside</span>
    </div>`));
  const report = await doc.RecognizeText(engine, { dpi: 72 });
  expect(report.pages[0]).toMatchObject({ dropped: 1, spans: [{ text: 'edge', box: [0, 10, 40, 30] }] });
});

it('refuses ambiguous page geometry and reports a failed provider page without stopping the run', async () => {
  expect(() => parseHocr('<div class="ocr_page" title="bbox 1 1 1 3"></div>')).toThrow(PdfParseError);
  const doc = croppedScan(0);
  doc.AddPage();
  let calls = 0;
  const report = await doc.MakeSearchable(hocrEngine(() => ++calls === 1 ? scanHocr + scanHocr : scanHocr), { dpi: 72 });
  expect(report.pages.map(p => p.status)).toEqual(['failed', 'ocr']);
  expect(doc.Pages[0].GetText()).toBe('');
  expect(doc.Pages[1].Search('Scan')).toHaveLength(1);
});

it('bounds input bytes, nesting and elements and passes limit errors through the engine', async () => {
  const limits = LoadLimits.defaults.with({ maxDecodedStreamBytes: 10 });
  expect(() => parseHocr('é'.repeat(6), undefined, limits)).toThrow(ResourceLimitError);
  expect(() => parseHocr(scanHocr, undefined, LoadLimits.defaults.with({ maxNestingDepth: 4 }))).toThrow(ResourceLimitError);
  expect(() => parseHocr(scanHocr, undefined, LoadLimits.defaults.with({ maxContainerItems: 5 }))).toThrow(ResourceLimitError);
  await expect(croppedScan(0).RecognizeText(hocrEngine(() => Buffer.from(scanHocr), limits)))
    .rejects.toThrow(ResourceLimitError);
});
