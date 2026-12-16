/** Single-page hOCR interchange. Only the OCR raster and the engine input
 *  are related here. ocrlayer.ts owns clipping and the inverse PDF transform. */
import { PdfParseError } from './errors.js';
import type { HtmlNode } from './htmldom.js';
import { parseHtml } from './htmltree.js';
import { LoadLimits } from './loadlimits.js';
import type { OcrEngine, OcrImage, OcrSpan } from './ocr.js';

type HocrSource = string | Uint8Array;
type Box = OcrSpan['box'];

// A title is a list of properties. Distinguish an absent page bbox (the
// callback's pixels) from an unusable one (no reliable coordinate system).
function bbox(title: string): Box | null | undefined {
  // Quoted values such as image filenames can themselves contain semicolons.
  const properties = title.replace(/"[^"]*"|'[^']*'/g, '""');
  const prop = /(?:^|;)\s*bbox(?=\s|;|$)([^;]*)/i.exec(properties);
  if (!prop) return undefined;
  const fields = prop[1].trim().split(/\s+/);
  if (fields.length !== 4 || !fields.every(v => /^-?\d+$/.test(v))) return null;
  const [x0, y0, x1, y1] = fields.map(Number);
  if (![x0, y0, x1, y1].every(Number.isSafeInteger) || x1 <= x0 || y1 <= y0) return null;
  return [x0, y0, x1, y1];
}

interface Frame {
  node: HtmlNode;
  depth: number;
  words: OcrSpan[];
  word?: OcrSpan;
}

/** Read one hOCR page in document order. Word boxes are pixels measured
 *  from the top left. With image dimensions and an `ocr_page` box, scale
 *  that entire box to the image. Otherwise keep the original coordinates.
 *  Skip blank words and invalid word boxes. Multiple pages or a malformed
 *  page box raise PdfParseError. */
export function parseHocr(
  source: HocrSource, image?: Pick<OcrImage, 'width' | 'height'>, limits = LoadLimits.defaults,
): OcrSpan[] {
  if (typeof source !== 'string' && !(source instanceof Uint8Array))
    throw new TypeError('parseHocr: expected a string or UTF-8 bytes');
  if (image && (![image.width, image.height].every(Number.isSafeInteger) || image.width <= 0 || image.height <= 0))
    throw new RangeError('parseHocr: expected positive integer image dimensions');
  limits.enforce('maxDecodedStreamBytes', Buffer.byteLength(source), 'hOCR input');
  const root = parseHtml(typeof source === 'string' ? source : new TextDecoder().decode(source));
  const unscoped: OcrSpan[] = [];
  let page: OcrSpan[] | undefined;
  let bounds: Box | undefined;
  let elements = 0;
  // Pass the active word down through inline markup. The HTML parser already
  // decoded entities and separated comments and inert template contents.
  const stack: Frame[] = [{ node: root, depth: 0, words: unscoped }];
  while (stack.length) {
    let { node, depth, words, word } = stack.pop()!;
    if (node.kind === 'text' && word) word.text += node.data;
    if (node.kind !== 'element' && node.kind !== 'document') continue;
    if (node.kind === 'element') {
      limits.enforce('maxNestingDepth', depth, 'hOCR element');
      limits.enforce('maxContainerItems', ++elements, 'hOCR elements');
      if (node.ns !== 'html' || ['head', 'script', 'style', 'noscript', 'template'].includes(node.name)) continue;
      const classes = node.attrs.get('class')?.toLowerCase().split(/\s+/) ?? [];
      if (classes.includes('ocr_page')) {
        if (page) throw new PdfParseError('hOCR: expected a single page');
        const box = bbox(node.attrs.get('title') ?? '');
        if (box === null) throw new PdfParseError('hOCR: invalid page bbox');
        bounds = box;
        page = [];
        words = page;
        word = undefined;
      } else if (!word && (classes.includes('ocrx_word') || classes.includes('ocr_word'))) {
        const box = bbox(node.attrs.get('title') ?? '');
        if (box) {
          word = { text: '', box };
          words.push(word);
        }
      }
    }
    for (let i = node.children.length - 1; i >= 0; i--)
      stack.push({ node: node.children[i], depth: depth + 1, words, word });
  }

  const words = page ?? unscoped;
  for (const word of words) word.text = word.text.trim();
  const spans = words.filter(word => word.text !== '');
  if (image && bounds) {
    const [left, top, right, bottom] = bounds;
    const sx = image.width / (right - left), sy = image.height / (bottom - top);
    for (const span of spans) {
      const [x0, y0, x1, y1] = span.box;
      span.box = [(x0 - left) * sx, (y0 - top) * sy, (x1 - left) * sx, (y1 - top) * sy];
    }
  }
  return spans;
}

/** Adapt a synchronous or asynchronous provider returning hOCR text or UTF-8
 *  bytes per image. Document.RecognizeText returns positioned spans and
 *  Document.MakeSearchable writes invisible text. Parsing limits apply
 *  separately to each provider result. */
export function hocrEngine(
  recognize: (image: OcrImage, options: { signal?: AbortSignal }) => HocrSource | Promise<HocrSource>,
  limits = LoadLimits.defaults,
): OcrEngine {
  if (typeof recognize !== 'function') throw new TypeError('hocrEngine: expected a callback');
  return {
    async recognize(image, options = {}) {
      return parseHocr(await recognize(image, options), image, limits);
    },
  };
}
