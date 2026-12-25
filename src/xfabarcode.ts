import { fixedCode128, makeCode128, makeCode39, makeEan13, makeEan8, makeUpcA, type LinearBarcode } from './barcode.js';
import { linearRects } from './barcodemodel.js';
import { PdfParseError, rethrowLimit } from './errors.js';
import type { ChromeOp } from './xfachrome.js';
import { measureToPt, type XfaBox } from './xfageom.js';
import type { FaceLookup } from './xfatext.js';

export interface XfaBarcode {
  attrs: ReadonlyMap<string, string>;
  fontSize?: string;
  defaultValue?: string;
}

function encode(type: string, data: string): LinearBarcode | undefined {
  switch (type) {
    case 'code128': return makeCode128(data);
    case 'code128A': return fixedCode128(data, 'A');
    case 'code128B': return fixedCode128(data, 'B');
    case 'code128C': return fixedCode128(data, 'C');
    case 'code3Of9': case 'code39': return makeCode39(data.replace(/[a-z]/g, c => c.toUpperCase()));
    case 'ean13': return makeEan13(data);
    case 'ean8': return makeEan8(data);
    case 'upcA': return makeUpcA(data);
  }
}

/** XFA fits bars from the edit region's left edge. A visible label uses
 * the trimmed input, so it can retain lowercase Code 39 letters or omit
 * a check digit that the EAN or UPC encoder supplies. Unlike AddBarcode, the
 * surrounding whitespace belongs to the form. Sizing and text bands follow
 * Aspose.PDF-FOSS-for-.NET's XfaRenderer/BarcodePainting.cs (f2031d86). */
export function barcodeOps(spec: XfaBarcode, value: string | string[] | undefined, box: XfaBox,
  faces: FaceLookup, charge: (n: number) => void): ChromeOp[] | { reason: string } {
  const { attrs } = spec;
  const type = attrs.get('type') ?? '';
  if (Array.isArray(value)) return { reason: 'a <barcode> needs one scalar value' };
  const data = (value ?? spec.defaultValue ?? '').trim();
  if (!data) return { reason: `empty <barcode> value for "${type}"` };
  // Bound run arrays before encoding, including repeated uses of one datum.
  charge((data.length + 3) * 12);
  let model: LinearBarcode | undefined;
  try {
    model = encode(type, data);
  } catch (e) { rethrowLimit(e);
    if (!(e instanceof PdfParseError || e instanceof TypeError)) throw e;
    return { reason: `<barcode> ${e.message}` };
  }
  if (!model) return { reason: `unsupported <barcode> type "${type}"` };

  const code39 = type === 'code3Of9' || type === 'code39';
  let unit = measureToPt(attrs.get('moduleWidth') ?? '0.25mm');
  if (code39) {
    const ratio = Number(attrs.get('wideNarrowRatio') ?? 3);
    if (!(ratio >= 2 && ratio <= 3)) return { reason: 'Code 39 wideNarrowRatio must be between 2 and 3' };
    if (ratio !== 3) model.modules = model.modules.map(n => n === 3 ? ratio : n);
    if (!attrs.has('moduleWidth')) {
      const length = Number(attrs.get('dataLength'));
      const reserved = Number.isSafeInteger(length) ? Math.max(data.length, length) : data.length;
      const units = (reserved + 2) * (7 + 3 * ratio);
      unit = Math.min(1.25 * 72 / 25.4, Math.max(0.191 * 72 / 25.4, box.w / units));
    }
  }
  if (!unit || !Number.isFinite(unit) || unit <= 0) return { reason: 'invalid <barcode> moduleWidth' };
  const width = Math.min(box.w, unit * model.modules.reduce((sum, n) => sum + n, 0));
  const location = attrs.get('textLocation') ?? 'below';
  const above = location.startsWith('above');
  const size = Math.max(0, measureToPt(spec.fontSize) ?? 10);
  const band = location === 'none' ? 0 : code39 ? box.h * 0.36 : Math.min(size * 1.15, box.h * 0.3);
  const bars = linearRects(model, box.x, box.y + (above ? band : 0), width, box.h - band, false);
  const ops: ChromeOp[] = [{ kind: 'barcode', bars }];
  if (band > 0 && !/[\x00-\x1f\x7f]/.test(data)) {
    const room = code39 ? box.w : width;
    const style = { family: ['Arial'], size: code39 ? band * 0.67 : band / 1.15, bold: false, italic: false };
    const metrics = faces(style, data);
    if ('reason' in metrics) return { reason: metrics.reason };
    let advance = 0;
    for (const c of data) advance += metrics.advance(c.charCodeAt(0)) ?? 0;
    const em = advance / metrics.unitsPerEm;
    if (em > 0) style.size = Math.min(style.size, room / em);
    const x = box.x + (room - em * style.size) / 2;
    const y = box.y + (above ? 0 : box.h - band) + style.size;
    ops.push({ kind: 'text', x, y, style, text: data, color: [0, 0, 0], underline: false, lineThrough: false });
  }
  return ops;
}
