import type { ContentOpSource, ContentSplice } from './content.js';
import type { Document } from './document.js';
import type { Page } from './page.js';
import { freshKey, normalizeContents, streamOf } from './pagecontent.js';
import { measurePairPage } from './pagegaps.js';
import { planPairNavigation } from './pagepairnavigation.js';
import { enc, serializeValue } from './serialize.js';
import { isDict, isName, isRef, name, type PdfDict } from './types.js';

export type PagePairSkipReason = 'insufficient-space' | 'complex-content' | 'complex-layout'
  | 'page-chrome' | 'tagged-geometry' | 'page-features' | 'annotations' | 'destination';

/** The two 1-based page numbers before the edit. An eligible pair supplies
 *  a signed vertical translation in PDF user units. Check `skipped` for a
 *  refusal, since a translation of zero is a valid result. */
export type PagePairReport = { firstPage: number; secondPage: number } & (
  { shiftY: number; skipped?: undefined } | { skipped: PagePairSkipReason; shiftY?: undefined }
);

const pageKeys = new Set(('Type Parent MediaBox CropBox BleedBox TrimBox ArtBox Rotate UserUnit '
  + 'Resources Contents Annots').split(' '));

function hasDefaultColors(doc: Document, page: Page): boolean {
  const raw = page.Resources?.get('ColorSpace');
  if (raw === undefined) return false;
  const colors = doc.resolve(raw);
  return !isDict(colors) || ['DefaultGray', 'DefaultRGB', 'DefaultCMYK'].some(key => colors.has(key));
}

/** Copy only fonts selected by a source Tf. A changed resource name requires
 * replacing just that operator. All other bytes, including text strings, survive. */
function planFonts(doc: Document, first: Page, second: Page, sources: ContentOpSource[]) {
  const original = doc.resolve(first.Resources?.get('Font'));
  const incoming = doc.resolve(second.Resources?.get('Font'));
  if (!isDict(original) || !isDict(incoming)) return;
  const fonts: PdfDict = new Map(original);
  const names = new Map<string, string>();
  const rewrites = new Map<number, Uint8Array>();
  for (const [stream, source] of sources.entries()) {
    const splices: ContentSplice[] = [];
    for (const [i, op] of source.ops.entries()) {
      if (op.operator !== 'Tf') continue;
      const [font, size] = op.operands;
      if (!isName(font) || typeof size !== 'number') return;
      let key = names.get(font.name);
      if (key === undefined) {
        const resource = incoming.get(font.name);
        if (!resource) return;
        key = font.name;
        if (fonts.has(key) && doc.resolve(fonts.get(key)) !== doc.resolve(resource))
          key = freshKey(fonts, 'PairFont');
        fonts.set(key, resource);
        names.set(font.name, key);
      }
      if (key !== font.name) splices.push({ first: i, end: i + 1,
        ops: [{ operator: 'Tf', operands: [name(key), size] }] });
    }
    if (splices.length) rewrites.set(stream, source.replaceAll(splices));
  }
  return { resources: new Map(first.Resources).set('Font', fonts), rewrites };
}

export function pagePair(doc: Document, firstPage: number, pageNumbers: readonly number[], apply: boolean): PagePairReport {
  if (!Number.isInteger(firstPage) || firstPage < 1 || firstPage >= doc.Pages.length)
    throw new RangeError('Page pair: select a one-based page number with a following page');
  const first = doc.Pages[firstPage - 1], second = doc.Pages[firstPage];
  const pair = { firstPage, secondPage: firstPage + 1 };
  const skip = (skipped: PagePairSkipReason): PagePairReport => ({ ...pair, skipped });
  const catalog = doc.catalog();
  const preferences = doc.resolve(catalog.get('ViewerPreferences'));
  const nameTrees = doc.resolve(catalog.get('Names'));
  if (catalog.has('StructTreeRoot') || [first, second].some(p => p.Dict.has('StructParents')))
    return skip('tagged-geometry');
  // RemovePage rebuilds every leaf reference. Inline leaves cannot be relisted,
  // and a repeated leaf would also change another occurrence of this page.
  const sharedLeaf = [first, second].some(p => doc.Pages.some(other => other !== p && other.Dict === p.Dict));
  if (sharedLeaf || pageNumbers.includes(0) || !isRef(catalog.get('Pages'))
    || (isDict(preferences) && preferences.has('PrintPageRange'))
    || (isDict(nameTrees) && ['Pages', 'IDS', 'URLS', 'AlternatePresentations'].some(k => nameTrees.has(k)))
    || ['PageLabels', 'Threads', 'AcroForm', 'AA', 'SpiderInfo'].some(k => catalog.has(k))
    || doc.Pages.some(p => p.Dict.has('PresSteps'))
    || [first, second].some(p => Array.from(p.Dict.keys()).some(k => !pageKeys.has(k)) || hasDefaultColors(doc, p)))
    return skip('page-features');
  const unit = (p: Page) => doc.resolve(p.Dict.get('UserUnit')) ?? 1;
  const media = first.MediaBox, crop = first.CropBox;
  if (unit(first) !== 1 || unit(second) !== 1 || first.Rotate || second.Rotate
    || crop[0] < media[0] || crop[1] < media[1] || crop[2] > media[2] || crop[3] > media[3]
    || (['CropBox', 'MediaBox', 'ArtBox', 'BleedBox', 'TrimBox'] as const)
      .some(key => !first[key].every((v, i) => v === second[key][i])))
    return skip('complex-layout');
  if ((['ArtBox', 'BleedBox', 'TrimBox'] as const).some(key => !first[key].every((v, i) => v === crop[i])))
    return skip('page-features');
  const receiver = measurePairPage(doc, first);
  if (typeof receiver === 'string') return skip(receiver);
  const donor = measurePairPage(doc, second);
  if (typeof donor === 'string') return skip(donor);
  const last = receiver.rows.at(-1)!, top = donor.rows[0];
  if (Math.abs(receiver.rows[0][0] - top[0]) > Math.min(last[3] - last[1], top[3] - top[1]))
    return skip('complex-layout');
  const firstBottom = Math.min(last[1], receiver.ink[1]);
  const shiftY = Math.min(last[1] - 6 - top[3], firstBottom - 6 - donor.ink[3]);
  if (Math.min(donor.rows.at(-1)![1], donor.ink[1]) + shiftY < receiver.body[1]) return skip('insufficient-space');
  const navigation = planPairNavigation(doc, first, second, shiftY, receiver.body, firstBottom);
  if (typeof navigation === 'string') return skip(navigation);
  const fonts = planFonts(doc, first, second, donor.sources);
  if (!fonts) return skip('complex-content');
  const transition = `Q\nq\n1 0 0 1 0 ${serializeValue(shiftY)} cm`;
  // Four q/Q operators and a six-operand cm. Renaming a Tf preserves its token count.
  doc.loadLimits.enforce('maxContentTokens', receiver.tokens + donor.tokens + 11, 'compacted page');
  const sourceBytes = donor.byteLengths.reduce((n, size, i) => n + (fonts.rewrites.get(i)?.length ?? size), 0);
  doc.loadLimits.enforce('maxContentBytes', receiver.byteLengths.reduce((n, size) => n + size, 0)
    + sourceBytes + transition.length + 2, 'compacted page');
  if (apply) {
    // RemovePage validates the page tree and materializes inherited attributes
    // before editing the live page list. Both Page handles keep their dictionaries.
    doc.RemovePage(second);
    const before = normalizeContents(doc, first.Dict.get('Contents'));
    const after = normalizeContents(doc, second.Dict.get('Contents'));
    for (const [i, bytes] of fonts.rewrites) after[i] = doc.allocObject(streamOf(bytes));
    const operators = (s: string) => doc.allocObject(streamOf(enc(s)));
    first.Dict.set('Contents', [operators('q'), ...before, operators(transition), ...after, operators('Q')]);
    first.Dict.set('Resources', fonts.resources);
    navigation();
  }
  return { ...pair, shiftY };
}
