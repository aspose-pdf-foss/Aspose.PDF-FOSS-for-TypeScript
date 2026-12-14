import { UnsupportedFeatureError } from './errors.js';
import { buildEmbeddedFont } from './fontembed.js';
import { guarded, readSfnts, sfntGlyph, trueType } from './psfontprogram.js';
import type { PsFontDefinition } from './psfonttypes.js';
import { name, PsFault, type PsDictionary, type PsValue } from './psvalue.js';
import type { PsInterpreter } from './psvm.js';
import { assembleSfnt } from './sfntwrite.js';
import type { SfntFont } from './sfnt.js';
import { isStream, type PdfDict } from './types.js';

const invalid = (): never => { throw new PsFault('invalidfont'); };
const padded = (length: number): number => Math.ceil(length / 4) * 4;
const placeholders = new Set(['glyf', 'loca', 'glyx', 'locx', 'gdir']);

// A numeric array slot overrides the packed mapping. String boundaries need
// not coincide with entry boundaries, even within a single big-endian GID.
function glyphId(vm: PsInterpreter, map: PsValue | undefined, width: number, cid: number): number {
  if (!map) return cid;
  if (map.kind === 'integer') return cid + map.value;
  if (map.kind !== 'array' && map.kind !== 'string') return invalid();
  if (!map.body.valid) throw new PsFault('invalidrestore');
  if (map.kind === 'array' && cid < map.length) {
    const direct = map.body.values[map.offset + cid]!;
    if (direct.kind === 'integer') return direct.value;
  }
  let skip = cid * width, remaining = width, gid = 0;
  const count = map.kind === 'array' ? map.length : 1;
  for (let i = 0; i < count; i++) {
    vm.budget.work(1, 'CIDMap lookup');
    const part = map.kind === 'array' ? map.body.values[map.offset + i]! : map;
    if (part.kind === 'integer' || part.kind === 'null') continue;
    if (part.kind !== 'string') return invalid();
    if (!part.body.valid) throw new PsFault('invalidrestore');
    if (skip >= part.length) { skip -= part.length; continue; }
    for (let j = skip; j < part.length; j++) {
      gid = gid * 256 + part.body.bytes[part.offset + j]!;
      if (--remaining === 0) return gid;
    }
    skip = 0;
  }
  return invalid();
}

/** Rebuild only the outline tables. Drivers can leave out-of-file offsets in
 * the original or renamed placeholders. All retained ranges must be real. */
function rebuild(vm: PsInterpreter, bytes: Uint8Array, directory: PsDictionary): Uint8Array {
  const budget = vm.budget, view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  if (bytes.length < 12 || ![0x10000, 0x74727565].includes(view.getUint32(0))) return invalid();
  const n = view.getUint16(4);
  if (12 + n * 16 > bytes.length || n > 4095) return invalid();
  budget.items(n, 'CID sfnt tables'); budget.allocate(256 + n * 256, 'CID sfnt directory');
  budget.work(n * 16, 'CID sfnt directory');
  const tables = new Map<string, Uint8Array>();
  let size = 12 + 32;
  for (let i = 0; i < n; i++) {
    const p = 12 + i * 16, tag = String.fromCharCode(...bytes.subarray(p, p + 4));
    if (placeholders.has(tag)) continue;
    const offset = view.getUint32(p + 8), length = view.getUint32(p + 12);
    if (tables.has(tag) || offset + length > bytes.length) return invalid();
    size += 16 + padded(length);
    tables.set(tag, bytes.subarray(offset, offset + length));
  }
  const head = tables.get('head'), maxp = tables.get('maxp');
  if (!head || head.length < 54 || !maxp || maxp.length < 6 || tables.size > 4093) return invalid();
  const count = new DataView(maxp.buffer, maxp.byteOffset, maxp.length).getUint16(4);
  budget.items(count, 'CID glyphs'); budget.work(count + directory.body.entries.length, 'CID directory');
  budget.allocate(128 + count * 16 + directory.body.entries.length * 64, 'CID glyph slots');
  const glyphs: (Uint8Array | undefined)[] = new Array(count);
  let length = 0;
  for (const [k, value] of directory.body.entries) {
    if (k.kind !== 'integer' || k.value < 0 || k.value >= count || value.kind !== 'string') return invalid();
    if (!value.body.valid) throw new PsFault('invalidrestore');
    glyphs[k.value] = value.body.bytes.subarray(value.offset, value.offset + value.length);
    length += padded(value.length);
  }
  size += length + (count + 1) * 4;
  budget.limits.enforce('maxObjectBytes', size, 'downloaded TrueType font');
  if (size > 0xffffffff) return invalid();
  budget.allocate(size * 2, 'CID sfnt assembly'); budget.work(size * 2, 'CID sfnt assembly');
  const glyf = new Uint8Array(length), loca = new Uint8Array((count + 1) * 4), offsets = new DataView(loca.buffer);
  let at = 0;
  for (let i = 0; i < count; i++) {
    const glyph = glyphs[i];
    if (glyph) { glyf.set(glyph, at); at += padded(glyph.length); }
    offsets.setUint32((i + 1) * 4, at);
  }
  const copy = head.slice(), header = new DataView(copy.buffer);
  header.setUint32(8, 0); header.setInt16(50, 1);
  tables.set('head', copy); tables.set('glyf', glyf); tables.set('loca', loca);
  return assembleSfnt(view.getUint32(0), Array.from(tables, ([tag, data]) => ({ tag, data })));
}

// The job owns direct objects. preparePsPages makes streams indirect only
// after the interpreter succeeds. Each directory revision keeps its own PDF
// resource so a later download cannot change already painted text.
function embed(vm: PsInterpreter, font: SfntFont, gids: Set<number>): PdfDict {
  const budget = vm.budget, bytes = font.raw.length, count = font.numGlyphs;
  budget.allocate(4096 + bytes * 8 + count * 768 + font.cmap.size * 64, 'CID font embedding');
  budget.work(bytes * 2 + count * 16 + font.cmap.size, 'CID font embedding');
  return buildEmbeddedFont(font, gids, object => {
    if (isStream(object)) {
      budget.limits.enforce('maxObjectBytes', object.raw.length, 'CID font stream');
      const length = object.dict.get('Length1');
      if (typeof length === 'number') budget.limits.enforce('maxObjectBytes', length, 'CID font subset');
    }
    return object;
  });
}

export function composeCidFont(vm: PsInterpreter, source: PsDictionary): NonNullable<PsFontDefinition['cid']> {
  const field = (key: string) => vm.memory.lookup(source, name(key));
  const type = field('CIDFontType'), wmode = field('WMode'), width = field('GDBytes');
  if (type?.kind !== 'integer' || type.value !== 2 || field('CDevProc') || field('BuildGlyph') || field('BuildChar') ||
      wmode && (wmode.kind !== 'integer' || wmode.value !== 0))
    throw new UnsupportedFeatureError('PostScript requires a horizontal TrueType CIDFontType 2');
  const gdBytes = width === undefined ? 2 : width.kind === 'integer' ? width.value : 0;
  if (gdBytes < 1 || gdBytes > 4) return invalid();
  const directory = field('GlyphDirectory'), map = field('CIDMap');
  if (directory && directory.kind !== 'dictionary') return invalid();
  if (directory) directory.body.revision ??= 0;
  const bytes = readSfnts(vm, source);
  if (bytes.length < 12) return invalid();
  let snapshot: { revision?: number; font: SfntFont; gids: Set<number>; pdf?: PdfDict } | undefined;
  return { glyph: code => guarded(() => {
    if (!source.body.valid || directory && !directory.body.valid) throw new PsFault('invalidrestore');
    const revision = directory?.body.revision;
    if (!snapshot || snapshot.revision !== revision) {
      const font = trueType(vm, directory ? rebuild(vm, bytes, directory) : bytes);
      vm.budget.allocate(128 + font.numGlyphs * 64, 'CID glyph IDs');
      vm.budget.work(font.numGlyphs, 'CID glyph IDs');
      const gids = new Set<number>([0]);
      for (let i = 1; i < font.numGlyphs; i++) if (!directory || font.glyphData(i).length) gids.add(i);
      snapshot = { revision, font, gids };
    }
    const current = snapshot, gid = glyphId(vm, map, gdBytes, code);
    const glyph = sfntGlyph(vm, current.font, gid, '.notdef', 1 / current.font.unitsPerEm);
    glyph.cid = { gid, embed: () => guarded(() => {
      if (!current.gids.has(gid)) { current.gids.add(gid); current.pdf = undefined; }
      return current.pdf ??= embed(vm, current.font, current.gids);
    }) };
    return glyph;
  }) };
}
