import type { Document } from './document.js';
import type { GlyphEvent } from './text.js';
import { isDict, isName, isStream, type PdfDict } from './types.js';
import { parseSfnt, type SfntFont } from './sfnt.js';
import { inflateStream } from './flate.js';
import { rethrowLimit, UnsupportedFeatureError } from './errors.js';

/** One result per distinct mapped code per eligible font, in first-use order
 *  within that font. A limit result discards partial comparisons. */
export interface GlyphRecoveryDecision {
  fontName?: string;
  code: number;
  glyphId: number;
  status: 'inferred' | 'ambiguous' | 'unmatched' | 'limit';
  /** All distinct matching characters. Only a singleton contributes text. */
  candidates: readonly string[];
}

/** Read-local outline matching for embedded symbolic TrueType fonts without
 *  explicit mappings. A mapped code below 32 must occur in the selection.
 *  Only a unique character contributes text. Search marks these hits as inferred. */
export interface GlyphRecoveryOptions {
  /** Unicode TrueType faces and the candidate characters to consider in each.
   * Supply 1–16 faces with up to 4,096 UTF-16 units of candidate text in
   * total. Collection indices are zero-based. Include space if needed.
   * Recovery does not consult the host's fonts. */
  references: readonly { bytes: Uint8Array; characters: string; faceIndex?: number }[];
  /** Nonnegative safe integer per page read or search. Default 65,536.
   *  Each new glyph ID in a font needs enough comparisons for all usable
   *  reference shapes. Repeated IDs reuse the result within that font. */
  maxComparisons?: number;
  /** Receives decisions for this read only. Callback errors propagate. */
  onDecision?: (decision: GlyphRecoveryDecision) => void;
}

/** Restrict inference to simple symbolic TrueType fonts with no semantic
 * mapping. Even a partial ToUnicode or a named post table takes precedence. */
function source(doc: Document, dict: PdfDict) {
  const subtype = doc.resolve(dict.get('Subtype'));
  if (!isName(subtype) || subtype.name !== 'TrueType' || dict.has('ToUnicode') || dict.has('Encoding')) return;
  const fd = doc.resolve(dict.get('FontDescriptor'));
  if (!isDict(fd)) return;
  const flags = doc.resolve(fd.get('Flags'));
  const file = doc.resolve(fd.get('FontFile2'));
  const symbolic = 4, nonsymbolic = 32;
  if (typeof flags !== 'number' || (flags & (symbolic | nonsymbolic)) !== symbolic || !isStream(file)) return;
  try {
    const font = parseSfnt(inflateStream(file), 0, doc.loadLimits, { strict: true });
    if (font.outlines !== 'glyf') return;
    const post = font.table('post', false);
    if (post && new DataView(post.buffer, post.byteOffset, post.length).getUint32(0) !== 0x00030000) return;
    const cmap = font.table('cmap')!;
    const dir = new DataView(cmap.buffer, cmap.byteOffset, cmap.length);
    for (let i = 0; i < dir.getUint16(2); i++) {
      const pair = dir.getUint32(4 + 8 * i);
      if (pair !== 0x00030000 && pair !== 0x00010000) return;
    }
    const win = font.cmapSubtable(3, 0), mac = font.cmapSubtable(1, 0);
    // Both symbol conventions must agree where they overlap. A mismatched
    // selection would compare an outline the viewer might never draw.
    const gids = new Uint16Array(256);
    for (let code = 0; code < gids.length; code++) {
      for (const gid of [win?.get(code), win?.get(0xf000 + code), mac?.get(code)]) {
        if (!gid) continue;
        if (gid >= font.numGlyphs || (gids[code] && gids[code] !== gid)) return;
        gids[code] = gid;
      }
    }
    return { font, gids };
  } catch (caught) { rethrowLimit(caught); return; }
}

/** Compare decoded contours, independent of subset GIDs, hinting bytes and
 * contour order. Keep the baseline and scale in em units so punctuation and
 * differently sized letters do not collapse into the same shape. */
function outline(font: SfntFont, gid: number): string | undefined {
  try {
    const contours = font.glyphOutline(gid);
    const scale = 512 / font.unitsPerEm;
    if (!contours.length) {
      const width = Math.round(font.advanceWidth(gid) * scale);
      return !font.glyphData(gid).length && width > 0 ? 'space:' + width : undefined;
    }
    let left = Infinity, count = 0;
    for (const contour of contours) {
      count += contour.length;
      if (count > 2048) return;
      for (const p of contour) left = Math.min(left, p.x);
    }
    if (count < 3) return;
    return contours.map(points => {
      const keys = points.map(p =>
        Math.round((p.x - left) * scale) + ',' + Math.round(p.y * scale) + (p.on ? '+' : '-'));
      // Closed contours can start anywhere. Rotate without changing winding.
      let first = 0;
      for (let i = 1; i < keys.length; i++) if (keys[i] < keys[first]) first = i;
      return keys.slice(first).concat(keys.slice(0, first)).join(';');
    }).sort().join('|');
  } catch (caught) { rethrowLimit(caught); return; }
}

function referenceShapes(doc: Document, options: GlyphRecoveryOptions) {
  const shapes: { text: string; shape: string }[] = [];
  for (const ref of options.references) {
    const font = parseSfnt(ref.bytes, ref.faceIndex ?? 0, doc.loadLimits, { strict: true });
    if (font.outlines !== 'glyf') throw new UnsupportedFeatureError('Glyph recovery requires TrueType outlines');
    for (const text of new Set(ref.characters)) {
      const gid = font.cmapLookup(text.codePointAt(0)!);
      if (!gid) continue;
      const shape = outline(font, gid);
      if (shape && (!shape.startsWith('space:') || text === ' ')) shapes.push({ text, shape });
    }
  }
  return shapes;
}

function validate(options: GlyphRecoveryOptions): void {
  const max = options.maxComparisons;
  if (max !== undefined && (!Number.isSafeInteger(max) || max < 0))
    throw new RangeError('maxComparisons must be a nonnegative safe integer');
  if (options.onDecision !== undefined && typeof options.onDecision !== 'function')
    throw new TypeError('onDecision must be a function');
  if (!Array.isArray(options.references) || !options.references.length || options.references.length > 16)
    throw new RangeError('glyphRecovery requires 1 to 16 reference faces');
  let length = 0;
  for (const ref of options.references) {
    if (!(ref?.bytes instanceof Uint8Array) || typeof ref.characters !== 'string' || !ref.characters)
      throw new TypeError('Each glyph recovery reference requires font bytes and candidate characters');
    if (ref.faceIndex !== undefined && (!Number.isSafeInteger(ref.faceIndex) || ref.faceIndex < 0))
      throw new RangeError('faceIndex must be a nonnegative safe integer');
    length += ref.characters.length;
  }
  if (length > 4096) throw new RangeError('Glyph recovery allows up to 4096 UTF-16 units of candidate text');
}

type Match = Pick<GlyphRecoveryDecision, 'status' | 'candidates'>;

/** Only this read's events are changed. Decide eligibility over the whole
 * selection so splitting a show into Tj/TJ operands cannot change the gate. */
export function recoverGlyphs(doc: Document, glyphs: GlyphEvent[], options: GlyphRecoveryOptions, semantic: boolean): void {
  validate(options);
  let remaining = options.maxComparisons ?? 65536;
  let refs: ReturnType<typeof referenceShapes> | undefined;
  function match(font: SfntFont, gid: number): Match {
    // A partial scan could miss an equally good candidate in a later face.
    if (remaining === 0) return { status: 'limit', candidates: [] };
    refs ??= referenceShapes(doc, options);
    if (remaining < refs.length) return { status: 'limit', candidates: [] };
    remaining -= refs.length;
    const candidates = new Set<string>();
    const shape = refs.length && outline(font, gid);
    if (shape) for (const ref of refs) if (shape === ref.shape) candidates.add(ref.text);
    const status = candidates.size === 1 ? 'inferred' : candidates.size ? 'ambiguous' : 'unmatched';
    return { status, candidates: [...candidates] };
  }

  const groups = new Map<PdfDict, GlyphEvent[]>();
  for (const g of glyphs) {
    if (semantic && g.actualTextSpan) continue;
    const group = groups.get(g.font.dict);
    if (group) group.push(g);
    else groups.set(g.font.dict, [g]);
  }
  for (const [dict, group] of groups) {
    // A mapped control byte is evidence of sequential, non-character codes.
    // Printable-only runs retain the existing default decoding.
    if (!group.some(g => g.code < 32)) continue;
    const src = source(doc, dict);
    if (!src || !group.some(g => g.code < 32 && src.gids[g.code])) continue;
    const cache = new Map<number, Match>();
    const reported = new Set<number>();
    for (const g of group) {
      const gid = src.gids[g.code];
      if (!gid) continue;
      let result = cache.get(gid);
      if (!result) {
        result = match(src.font, gid);
        cache.set(gid, result);
      }
      g.text = result.status === 'inferred' ? result.candidates[0] : '';
      if (g.text) g.inferred = true;
      if (options.onDecision && !reported.has(g.code)) {
        reported.add(g.code);
        options.onDecision({ fontName: g.font.name, code: g.code, glyphId: gid,
          status: result.status, candidates: [...result.candidates] });
      }
    }
  }
}
