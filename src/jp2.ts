// JP2 box framing and channel descriptions (ISO/IEC 15444-1 Annex I).
import { PdfParseError, UnsupportedFeatureError } from './errors.js';
import type { ComponentSpec } from './jpx.js';

const JP2H = 0x6a703268, JP2C = 0x6a703263, COLR = 0x636f6c72, IHDR = 0x69686472;
const PCLR = 0x70636c72, CMAP = 0x636d6170, CDEF = 0x63646566;

interface Header {
  ihdr?: Uint8Array;
  multipleColors?: boolean;
  colr?: Uint8Array;
  pclr?: Uint8Array;
  cmap?: Uint8Array;
  cdef?: Uint8Array;
}

interface PaletteColumn { precision: number; values: Uint16Array }
export interface Channel {
  component: number;
  precision: number;
  palette?: Uint16Array;
}
export interface ChannelLayout {
  color: Channel[];
  sycc: boolean;
  alpha?: Channel;
  premultiplied?: boolean;
}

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

export function readJp2(bytes: Uint8Array, recover = false): { codestream: Uint8Array; header: Header } {
  const header: Header = {};
  if (bytes[0] === 0xff && bytes[1] === 0x4f) return { codestream: bytes, header };
  for (const box of boxes(bytes, recover)) {
    if (box.type === JP2C) return { codestream: box.data, header };
    if (box.type !== JP2H) continue;
    for (const { type, data } of boxes(box.data)) {
      // Subsequent colr boxes are alternatives. Other mappings are unique.
      if (type === IHDR) header.ihdr = data;
      if (type === COLR) {
        if (header.colr) header.multipleColors = true;
        else header.colr = data;
      }
      const key = type === PCLR ? 'pclr' : type === CMAP ? 'cmap' : type === CDEF ? 'cdef' : undefined;
      if (!key) continue;
      if (header[key]) throw new PdfParseError(`JPX: duplicate ${key} box`);
      header[key] = data;
    }
  }
  throw new PdfParseError('JPX: no jp2c codestream box found');
}

const u16 = (b: Uint8Array, i: number) => b[i] * 256 + b[i + 1];

function colorModel(data: Uint8Array): 'gray' | 'rgb' | 'sycc' | 'cmyk' {
  if (data.length < 3 || (data[0] === 1 && data.length < 7)) throw new PdfParseError('JPX: short colr box');
  if (data[0] === 1) {
    const space = new DataView(data.buffer, data.byteOffset + 3, 4).getUint32(0);
    if (space === 16) return 'rgb';
    if (space === 17) return 'gray';
    if (space === 18) return 'sycc';
    if (space === 12) return 'cmyk';
    throw new UnsupportedFeatureError(`JPX: colr space ${space} unsupported`);
  }
  if (data[0] === 2 || data[0] === 3) {
    // The ICC header identifies the sample model. No profile transform here.
    if (data.length < 3 + 20) throw new PdfParseError('JPX: short ICC header in colr');
    const signature = String.fromCharCode(...data.subarray(3 + 16, 3 + 20));
    if (signature === 'GRAY') return 'gray';
    if (signature === 'RGB ') return 'rgb';
    if (signature === 'CMYK') return 'cmyk';
    throw new UnsupportedFeatureError('JPX: unsupported ICC colour space in colr');
  }
  throw new UnsupportedFeatureError(`JPX: colr method ${data[0]} unsupported`);
}

function paletteColumns(data: Uint8Array): PaletteColumn[] {
  const entries = u16(data, 0), count = data[2];
  if (!entries || entries > 1024 || !count || data.length < 3 + count)
    throw new PdfParseError('JPX: invalid pclr dimensions');
  const formats = data.subarray(3, 3 + count);
  let stride = 0;
  for (const format of formats) {
    const bits = (format & 127) + 1;
    if (bits > 16) throw new UnsupportedFeatureError(`JPX: ${bits}-bit pclr column unsupported`);
    stride += Math.ceil(bits / 8);
  }
  let pos = 3 + count;
  if (pos + entries * stride !== data.length) throw new PdfParseError('JPX: invalid pclr table length');
  const columns = Array.from(formats, f => ({ precision: (f & 127) + 1, values: new Uint16Array(entries) }));
  for (let row = 0; row < entries; row++) for (let i = 0; i < count; i++) {
    const { precision, values } = columns[i];
    const value = precision > 8 ? u16(data, pos) : data[pos];
    pos += precision > 8 ? 2 : 1;
    // Flip the sign bit to bias a two's-complement column for output.
    const bias = formats[i] & 128 ? 1 << (precision - 1) : 0;
    values[row] = (value & ((1 << precision) - 1)) ^ bias;
  }
  return columns;
}

function mapComponents({ pclr, cmap }: Header, comps: ComponentSpec[]): Channel[] {
  if (!cmap) {
    if (pclr) throw new PdfParseError('JPX: pclr without cmap');
    return comps.map((c, component) => ({ component, precision: c.precision }));
  }
  if (!cmap.length || cmap.length % 4) throw new PdfParseError('JPX: invalid cmap length');
  if (cmap.length > 4 * 5) throw new UnsupportedFeatureError('JPX: more than five mapped channels unsupported');
  const columns = pclr ? paletteColumns(pclr) : [];
  const channels: Channel[] = [];
  for (let i = 0; i < cmap.length; i += 4) {
    const component = u16(cmap, i), type = cmap[i + 2], col = cmap[i + 3];
    if (component >= comps.length) throw new PdfParseError('JPX: invalid cmap component');
    if (type === 0 && col === 0) channels.push({ component, precision: comps[component].precision });
    else if (type === 1 && columns[col]) {
      const { precision, values } = columns[col];
      channels.push({ component, precision, palette: values });
    } else throw new PdfParseError('JPX: invalid cmap type or palette column');
  }
  return channels;
}

/** cdef indexes the channels produced by cmap. Associations are one-based
 * colour positions. An untagged fourth component can be black. */
export function resolveChannels(header: Header, comps: ComponentSpec[]): ChannelLayout {
  const model = header.colr && colorModel(header.colr);
  const channels = mapComponents(header, comps);
  const { cdef } = header;
  const color: Channel[] = [];
  const used = new Set<number>();
  let alpha: Channel | undefined, premultiplied: boolean | undefined;
  if (cdef) {
    const count = u16(cdef, 0);
    if (!count || count > channels.length || 2 + count * 6 !== cdef.length)
      throw new PdfParseError('JPX: invalid cdef length');
    for (let i = 2; i < cdef.length; i += 6) {
      const index = u16(cdef, i), type = u16(cdef, i + 2), association = u16(cdef, i + 4);
      if (!channels[index] || used.has(index)) throw new PdfParseError('JPX: invalid or duplicate cdef channel');
      used.add(index);
      if (type === 0) {
        if (!association || association > channels.length || color[association - 1])
          throw new PdfParseError('JPX: invalid or duplicate cdef colour association');
        color[association - 1] = channels[index];
      } else if (type === 1 || type === 2) {
        if (alpha || association >= channels.length) throw new PdfParseError('JPX: invalid cdef opacity');
        if (association && channels.length !== 2)
          throw new UnsupportedFeatureError('JPX: per-colour cdef opacity unsupported');
        alpha = channels[index];
        premultiplied = type === 2;
      } else throw new UnsupportedFeatureError(`JPX: cdef type ${type} unsupported`);
    }
  }
  const count = channels.length - (alpha ? 1 : 0);
  if (count > 4) throw new UnsupportedFeatureError('JPX: more than four colour channels unsupported');
  const expected = model === 'gray' ? 1 : model === 'cmyk' ? 4 : model ? 3 : count;
  if (count !== expected || color.length > count || !count)
    throw new PdfParseError('JPX: cdef channels disagree with colour space');
  let next = 0;
  for (let i = 0; i < count; i++) {
    if (color[i]) continue;
    while (used.has(next)) next++;
    color[i] = channels[next++];
  }
  return { color, sycc: model === 'sycc', alpha, premultiplied };
}
