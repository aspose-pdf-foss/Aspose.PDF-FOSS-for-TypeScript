import { parseSfnt } from '../../src/sfnt.js';
import { assembleSfnt, subsetGlyf } from '../../src/subset.js';
import { buildCmapTable, buildPost, cmapFormat0, cmapFormat4 } from './build-sfnt.js';
import { buildFontPdf, type FontPdfSpec } from './build-font-pdf.js';

/** Re-encode real outlines as a symbolic subset. The text codes are assigned
 * in first-use order, while the subset GIDs are in the original font order. */
export function symbolicPdf(bytes: Uint8Array, text: string, opts: FontPdfSpec & {
  mac?: boolean; unicode?: boolean; named?: boolean; first?: number; alias?: number; conflictingMac?: boolean;
} = {}): Uint8Array {
  const original = parseSfnt(bytes);
  const chars = [...new Set(text)];
  const gids = chars.map(ch => {
    const gid = original.cmapLookup(ch.codePointAt(0)!);
    if (!gid) throw new Error('Missing fixture glyph ' + ch);
    return gid;
  });
  const { bytes: subset, gidMap } = subsetGlyf(original, gids);
  const sfnt = parseSfnt(subset);
  const tables = ['head', 'hhea', 'maxp', 'loca', 'glyf', 'hmtx'].map(tag => ({ tag, data: sfnt.table(tag)! }));
  const first = opts.first ?? 1;
  const pairs = gids.map((gid, i): [number, number] => [first + i, gidMap.get(gid)!]);
  if (opts.alias !== undefined) pairs.push([opts.alias, pairs[0][1]]);
  const subs = opts.mac
    ? [{ plat: 1, enc: 0, data: cmapFormat0(Object.fromEntries(pairs)) }]
    : [{ plat: 3, enc: 0, data: cmapFormat4(pairs.map(([code, gid]) => [0xf000 + code, gid])) }];
  if (opts.unicode) subs.push({ plat: 3, enc: 1, data: cmapFormat4(pairs) });
  if (opts.conflictingMac) subs.push({ plat: 1, enc: 0, data: cmapFormat0({ 1: pairs[1][1] }) });
  tables.push({ tag: 'cmap', data: buildCmapTable(subs) });
  tables.push({ tag: 'post', data: opts.named ? original.table('post')! : buildPost() });
  return buildFontPdf({
    embed: true, symbolic: true, noToUnicode: true, trueTypeProgram: assembleSfnt(tables),
    text: [...text].map(ch => String.fromCharCode(first + chars.indexOf(ch))).join(''), ...opts,
  });
}
