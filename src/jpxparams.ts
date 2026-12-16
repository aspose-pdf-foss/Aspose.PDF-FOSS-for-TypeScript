// JPEG 2000 coding, quantization and ROI markers (Annex A.6).
import { PdfParseError, UnsupportedFeatureError } from './errors.js';

const MAX_LEVELS = 32;

export interface ComponentCoding {
  levels: number;
  cbW: number;
  cbH: number;
  precincts: { width: number; height: number }[];
  codeBlockStyle: number;
  reversible: boolean;
}

// Only COD sets the tile-wide packet order, layers, markers and MCT.
export interface CodingStyle extends ComponentCoding {
  progression: 0 | 1 | 2 | 3 | 4; // LRCP, RLCP, RPCL, PCRL, CPRL
  layers: number;
  sop: boolean;
  eph: boolean;
  mct: boolean;
}

export interface QuantSpec {
  style: number;
  guardBits: number;
  steps: { mantissa: number; exponent: number }[];
}

export interface ComponentParams {
  coding: ComponentCoding;
  quant: QuantSpec;
  roiShift: number;
}

function coding(bytes: Uint8Array, custom: boolean, marker: string): ComponentCoding {
  const [levels, x, y, codeBlockStyle, transform] = bytes;
  if (bytes.length < 5 || levels > MAX_LEVELS || x + y > 8)
    throw new PdfParseError(`JPX: invalid ${marker} coding dimensions`);
  if (bytes.length !== 5 + (custom ? levels + 1 : 0))
    throw new PdfParseError(`JPX: invalid ${marker} precinct list`);
  const precincts: ComponentCoding['precincts'] = [];
  for (let r = 0; r <= levels; r++) {
    const pp = custom ? bytes[5 + r] : 0xff;
    const width = 1 << (pp & 15), height = 1 << (pp >> 4);
    if (r && (width < 2 || height < 2)) throw new PdfParseError('JPX: invalid detail precinct');
    precincts.push({ width, height });
  }
  if (codeBlockStyle & 0xc0)
    throw new UnsupportedFeatureError(`JPX: ${marker} code-block style 0x${codeBlockStyle.toString(16)} unsupported`);
  if (transform > 1) throw new UnsupportedFeatureError(`JPX: ${marker} wavelet transform ${transform} unsupported`);
  return { levels, cbW: 1 << (x + 2), cbH: 1 << (y + 2), codeBlockStyle, reversible: transform === 1, precincts };
}

function quantization(bytes: Uint8Array, marker: string): QuantSpec {
  if (bytes.length < 2) throw new PdfParseError(`JPX: short ${marker}`);
  const style = bytes[0] & 31, guardBits = bytes[0] >> 5;
  // Derived quantization (1) needs a separate step calculation per resolution.
  if (style !== 0 && style !== 2)
    throw new UnsupportedFeatureError(`JPX: ${marker} quantization style ${style} unsupported`);
  if (style === 2 && bytes.length % 2 === 0) throw new PdfParseError(`JPX: incomplete ${marker} step`);
  const stride = style === 0 ? 1 : 2;
  if (bytes.length - 1 > stride * (1 + 3 * MAX_LEVELS))
    throw new PdfParseError(`JPX: too many ${marker} steps`);
  const steps: QuantSpec['steps'] = [];
  for (let i = 1; i < bytes.length; i += stride) {
    const mantissa = style === 0 ? 0 : (bytes[i] & 7) * 256 + bytes[i + 1];
    steps.push({ exponent: bytes[i] >> 3, mantissa });
  }
  return { style, guardBits, steps };
}

/** Separate marker sets for the main header and each tile's first part.
 * Resolve only after indexing, since tile-parts can arrive out of order. */
export class HeaderParams {
  cod?: CodingStyle;
  qcd?: QuantSpec;
  private coc: ComponentCoding[] = [];
  private qcc: QuantSpec[] = [];
  private rgn: number[] = [];

  read(m: number, seg: Uint8Array, count: number, pos: number): void {
    if (m === 0xff52) {
      if (this.cod) throw new PdfParseError('JPX: duplicate COD', pos);
      if (seg.length < 10) throw new PdfParseError('JPX: short COD', pos);
      const [scod, progression, hi, lo, mct] = seg;
      const layers = hi * 256 + lo;
      if (!layers) throw new PdfParseError('JPX: invalid COD layer count', pos);
      if (scod & ~7) throw new UnsupportedFeatureError(`JPX: COD Scod flags 0x${scod.toString(16)} unsupported`);
      if (progression > 4) throw new UnsupportedFeatureError(`JPX: COD progression order ${progression} unsupported`);
      if (mct > 1) throw new UnsupportedFeatureError(`JPX: COD MCT ${mct} unsupported`);
      this.cod = { ...coding(seg.subarray(5), !!(scod & 1), 'COD'),
        progression: progression as CodingStyle['progression'], layers, mct: mct === 1,
        sop: !!(scod & 2), eph: !!(scod & 4) };
      return;
    }
    if (m === 0xff5c) {
      if (this.qcd) throw new PdfParseError('JPX: duplicate QCD', pos);
      this.qcd = quantization(seg, 'QCD');
      return;
    }
    // SIZ limits this decoder to one-byte component indices.
    const marker = m === 0xff53 ? 'COC' : m === 0xff5d ? 'QCC' : 'RGN';
    const c = seg[0];
    if (!seg.length || c >= count) throw new PdfParseError(`JPX: invalid ${marker} component`, pos);
    const prior = marker === 'COC' ? this.coc[c] : marker === 'QCC' ? this.qcc[c] : this.rgn[c];
    if (prior !== undefined) throw new PdfParseError(`JPX: duplicate ${marker} for component ${c}`, pos);
    if (marker === 'COC') {
      if (seg[1] & ~1) throw new UnsupportedFeatureError(`JPX: COC flags ${seg[1]} unsupported`);
      this.coc[c] = coding(seg.subarray(2), seg[1] === 1, marker);
    } else if (marker === 'QCC') {
      this.qcc[c] = quantization(seg.subarray(1), marker);
    } else {
      if (seg.length !== 3) throw new PdfParseError('JPX: invalid RGN length', pos);
      if (seg[1] !== 0) throw new UnsupportedFeatureError(`JPX: RGN style ${seg[1]} unsupported`);
      this.rgn[c] = seg[2];
    }
  }

  resolve(main: HeaderParams, count: number): { cod: CodingStyle; params: ComponentParams[] } {
    if (!main.cod || !main.qcd) throw new PdfParseError('JPX: missing main COD/QCD');
    const cod = this.cod ?? main.cod;
    const params: ComponentParams[] = [];
    for (let c = 0; c < count; c++) {
      // Tile defaults supersede even component-specific main markers.
      // RGN has no default marker and an explicit zero clears the shift.
      const coding = this.coc[c] ?? this.cod ?? main.coc[c] ?? main.cod;
      const quant = this.qcc[c] ?? this.qcd ?? main.qcc[c] ?? main.qcd;
      const roiShift = this.rgn[c] ?? main.rgn[c] ?? 0;
      if (quant.steps.length < 1 + 3 * coding.levels)
        throw new PdfParseError(`JPX: missing quantization steps for component ${c}`);
      if (cod.mct && c > 0 && c < 3 && coding.reversible !== params[0].coding.reversible)
        throw new UnsupportedFeatureError('JPX: mixed wavelet transforms with MCT unsupported');
      params.push({ coding, quant, roiShift });
    }
    return { cod, params };
  }
}
