// JP2 box framing and enumerated colour space (ISO/IEC 15444-1 Annex I).
import { PdfParseError } from './errors.js';

const JP2H = 0x6a703268, JP2C = 0x6a703263, COLR = 0x636f6c72;

/** A child box can never borrow bytes from its parent's next sibling.
 * Only the outer codestream can be cut short during packet recovery. */
function* boxes(bytes: Uint8Array, recover = false) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  for (let p = 0; p < bytes.length;) {
    const remaining = bytes.length - p;
    if (remaining < 8) throw new PdfParseError('JPX: short JP2 box header', p);
    const type = view.getUint32(p + 4);
    let length = view.getUint32(p) || remaining;
    let header = 8;
    if (length === 1) {
      if (remaining < 16) throw new PdfParseError('JPX: short extended JP2 box header', p);
      length = view.getUint32(p + 8) * 2 ** 32 + view.getUint32(p + 12);
      header = 16;
    }
    if (recover && type === JP2C) length = Math.min(remaining, length);
    if (length < header || length > remaining) throw new PdfParseError('JPX: invalid JP2 box length', p);
    yield { type, data: bytes.subarray(p + header, p + length) };
    p += length;
  }
}

export function readJp2(bytes: Uint8Array, recover = false): { codestream: Uint8Array; sycc: boolean } {
  if (bytes[0] === 0xff && bytes[1] === 0x4f) return { codestream: bytes, sycc: false };
  let sycc = false;
  for (const box of boxes(bytes, recover)) {
    if (box.type === JP2C) return { codestream: box.data, sycc };
    if (box.type !== JP2H) continue;
    for (const { type, data } of boxes(box.data)) {
      if (type !== COLR) continue;
      if (data.length < 3 || (data[0] === 1 && data.length < 7))
        throw new PdfParseError('JPX: short colr box');
      // Method 1 carries a four-byte EnumCS. Sampling alone does not
      // imply sYCC: bare codestreams can also contain subsampled RGB.
      sycc = data[0] === 1 && new DataView(data.buffer, data.byteOffset + 3, 4).getUint32(0) === 18;
      break;
    }
  }
  throw new PdfParseError('JPX: no jp2c codestream box found');
}
