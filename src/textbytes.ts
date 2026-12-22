import { windows1252Byte } from './encoding.js';
import { UnsupportedFeatureError } from './errors.js';

export interface TextByteOptions {
  /** Default UTF-8. Latin-1 maps U+0000 through U+00FF directly. */
  encoding?: 'utf-8' | 'utf-16le' | 'utf-16be' | 'latin1' | 'windows-1252';
  /** Prepend a Unicode byte order mark, even for empty input. Default false.
   *  Latin-1 and Windows-1252 reject true. A leading U+FEFF is preserved. */
  bom?: boolean;
  /** How to write CRLF, CR and LF sequences. Default preserve. */
  lineEndings?: 'preserve' | 'lf' | 'crlf' | 'cr';
  /** Default replace uses '?' in legacy encodings and U+FFFD for lone
   *  surrogates in Unicode. 'error' throws UnsupportedFeatureError. */
  unmappable?: 'replace' | 'error';
}

function unencodable(cp: number, encoding: string): never {
  const label = cp.toString(16).toUpperCase().padStart(4, '0');
  throw new UnsupportedFeatureError('Cannot encode U+' + label + ' in ' + encoding);
}

/** Encode a string such as a page's GetText() result. Defaults to UTF-8
 *  without a BOM and preserves line endings. Join page strings before
 *  encoding to add just one BOM. Replacement is per Unicode code point.
 *  With `unmappable: 'error'`, the first unsupported character or lone
 *  surrogate throws UnsupportedFeatureError. Invalid options throw TypeError. */
export function encodeTextBytes(text: string, options: TextByteOptions = {}): Uint8Array {
  if (typeof text !== 'string') throw new TypeError('text must be a string');
  if (!options || typeof options !== 'object' || Array.isArray(options))
    throw new TypeError('options must be an object');
  const { encoding = 'utf-8', bom = false, lineEndings = 'preserve', unmappable = 'replace' } = options;
  if (typeof bom !== 'boolean') throw new TypeError('bom must be a boolean');
  if (unmappable !== 'replace' && unmappable !== 'error')
    throw new TypeError('unmappable must be replace or error');
  if (lineEndings !== 'preserve') {
    if (lineEndings !== 'lf' && lineEndings !== 'crlf' && lineEndings !== 'cr')
      throw new TypeError('lineEndings must be preserve, lf, crlf or cr');
    text = text.replace(/\r\n?|\n/g, lineEndings === 'lf' ? '\n' : lineEndings === 'cr' ? '\r' : '\r\n');
  }

  if (encoding === 'latin1' || encoding === 'windows-1252') {
    if (bom) throw new TypeError('bom requires a Unicode encoding');
    const bytes = new Uint8Array(text.length);
    let used = 0;
    for (const ch of text) {
      const cp = ch.codePointAt(0)!;
      const byte = encoding === 'windows-1252' ? windows1252Byte(cp) : cp <= 0xff ? cp : undefined;
      if (byte === undefined && unmappable === 'error') unencodable(cp, encoding);
      bytes[used++] = byte ?? 0x3f;
    }
    return used === bytes.length ? bytes : bytes.slice(0, used);
  }

  if (encoding !== 'utf-8' && encoding !== 'utf-16le' && encoding !== 'utf-16be')
    throw new TypeError('Unsupported text encoding');
  // Unicode mode skips valid pairs. Buffer's UTF-16 writer would otherwise
  // preserve isolated surrogate code units while UTF-8 replaces them.
  text = text.replace(/[\ud800-\udfff]/gu, ch => {
    if (unmappable === 'error') unencodable(ch.charCodeAt(0), encoding);
    return '\ufffd';
  });
  if (bom) text = '\ufeff' + text;
  if (encoding === 'utf-8') return new TextEncoder().encode(text);
  const bytes = new Uint8Array(text.length * 2);
  const buffer = Buffer.from(bytes.buffer);
  buffer.write(text, 'utf16le');
  if (encoding === 'utf-16be') buffer.swap16();
  return bytes;
}
