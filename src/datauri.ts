import { rethrowLimit } from './errors.js';
/** Decoding a `data:` URI's payload.
 *
 *  HTML images, Markdown images and stylesheet fonts use the same decoder.
 *  A malformed payload is an unresolved destination. A consumer can check the
 *  size before allocation and any exception from that check propagates. */

export function isDataUri(dest: string): boolean { return /^data:/i.test(dest); }

/** Count or write percent-encoded bytes. The escape `%FF` is a byte in a font
 *  program, even though it would be invalid in a UTF-8 string. */
function percentBytes(payload: string, out?: Buffer): number | undefined {
  let size = 0;
  for (let pos = 0; pos < payload.length;) {
    const escape = payload.indexOf('%', pos);
    const literal = payload.slice(pos, escape < 0 ? undefined : escape);
    size += out === undefined ? Buffer.byteLength(literal) : out.write(literal, size);
    if (escape < 0) break;
    const hex = payload.slice(escape + 1, escape + 3);
    if (!/^[\da-f]{2}$/i.test(hex)) return undefined;
    if (out !== undefined) out[size] = Number.parseInt(hex, 16);
    size++;
    pos = escape + 3;
  }
  return size;
}

/** The bytes of a `data:` URI, or undefined for anything else. */
export function decodeDataUri(dest: string, checkSize?: (size: number) => void): Uint8Array | undefined {
  const comma = dest.indexOf(',');
  if (!isDataUri(dest) || comma < 0) return undefined;
  const meta = dest.slice(5, comma);
  let payload = dest.slice(comma + 1);
  const base64 = /;base64$/i.test(meta);
  if (base64 && payload.includes('%')) {
    try { payload = decodeURIComponent(payload); }
    catch (caught) { rethrowLimit(caught); return undefined; }
  }
  if (base64) payload = payload.replace(/[\t\n\f\r ]/g, '');
  // Count percent payloads without allocating their decoded bytes.
  const size = base64 ? Buffer.byteLength(payload, 'base64') : percentBytes(payload);
  if (size === undefined) return undefined;
  checkSize?.(size);
  try {
    const decoded = base64 ? Buffer.from(payload, 'base64') : Buffer.allocUnsafe(size);
    if (!base64) percentBytes(payload, decoded);
    return new Uint8Array(decoded.buffer, decoded.byteOffset, decoded.byteLength);
  } catch (caught) { rethrowLimit(caught);
    return undefined;
  }
}
