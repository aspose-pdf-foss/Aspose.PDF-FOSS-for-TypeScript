import type { Document } from './document.js';
import type { Page } from './page.js';
import { createAnnotation, LinkAnnotation } from './annotation.js';
import { encodeAction, type GoToAction, type UriAction } from './actions.js';
import { extendedAutolinks } from './mdgfm.js';
import { encodeDest, localDestArray } from './outline.js';
import { isDeepStrictEqual } from 'node:util';
import { existingLinkRegion, linkTextLayout, overlap, sameRegion, textLinkRegion, type LinkRegion } from './textlinkgeometry.js';
import { isArray, isDict, isName, name, type PdfDict } from './types.js';
import type { Rect } from './text.js';

type Target = UriAction | GoToAction;
export type TextLinkOptions = { existing?: 'preserve' | 'replace' } & (
  { phrase?: undefined; target?: never; occurrence?: never } |
  { phrase: string; target: Target; occurrence?: number | 'all' }
);
type Status = 'create' | 'update' | 'alreadyLinked' | 'conflict' | 'ambiguous' | 'skipped';
export interface TextLinkMatch {
  page: number;
  text: string;
  target: Target;
  rect?: Rect;
  status: Status;
  reason?: string;
}
export interface TextLinkReport {
  counts: Record<Status, number>;
  matches: TextLinkMatch[];
}
interface Range { start: number; end: number; target: Target }
interface Candidate {
  page: Page;
  match: TextLinkMatch;
  region?: LinkRegion;
  original?: LinkAnnotation;
}
interface Existing { link: LinkAnnotation; region: LinkRegion }

/** Sweep along the axis with more room between regions. A column of URLs
 *  then tests nearby lines, and a long line tests nearby words. */
function classifyPage(doc: Document, candidates: Candidate[], links: Existing[], owners: Map<PdfDict, number>,
  sharedPage: boolean, replace: boolean): void {
  type Entry = {region: LinkRegion; candidate: Candidate} | Existing;
  const entries: Entry[] = [];
  for (const candidate of candidates)
    if (candidate.region && candidate.match.status === 'create') entries.push({region: candidate.region, candidate});
  if (entries.length === 0) return;
  for (const link of links) entries.push(link);
  const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity], lengths = [0, 0];
  for (const {region: {rect}} of entries) for (let i = 0; i < 2; i++) {
    lo[i] = Math.min(lo[i], rect[i]); hi[i] = Math.max(hi[i], rect[i + 2]);
    lengths[i] += rect[i + 2] - rect[i];
  }
  const axis = (hi[0] - lo[0]) * lengths[1] > (hi[1] - lo[1]) * lengths[0] ? 0 : 1;
  entries.sort((a, b) => a.region.rect[axis] - b.region.rect[axis]);
  // null means multiple existing annotations cover part of this candidate.
  const hits = new Map<Candidate, Existing | null>();
  for (const [i, a] of entries.entries()) {
    for (let j = i + 1; j < entries.length; j++) {
      const b = entries[j];
      if (b.region.rect[axis] >= a.region.rect[axis + 2]) break;
      if (!('candidate' in a) && !('candidate' in b)) continue;
      if (!overlap(a.region, b.region)) continue;
      if ('candidate' in a && 'candidate' in b) {
        decide(a.candidate.match, 'conflict', 'Matched text regions overlap.');
        decide(b.candidate.match, 'conflict', 'Matched text regions overlap.');
      } else if ('candidate' in a && 'link' in b) hits.set(a.candidate, hits.has(a.candidate) ? null : b);
      else if ('link' in a && 'candidate' in b) hits.set(b.candidate, hits.has(b.candidate) ? null : a);
    }
  }
  for (const candidate of candidates) {
    const {match, region} = candidate;
    if (match.status !== 'create' || !region) continue;
    const hit = hits.get(candidate);
    if (hit === undefined) {
      if (sharedPage) decide(match, 'conflict', 'Multiple page entries share this page dictionary.');
    } else if (hit === null || !sameRegion(region, hit.region)) {
      decide(match, 'conflict', 'The match partially overlaps a link or covers multiple links.');
    } else if (sameTarget(doc, hit.link, match.target)) match.status = 'alreadyLinked';
    else if (replace && owners.get(hit.link.Dict) === 1) {
      candidate.original = hit.link;
      match.status = 'update';
    } else decide(match, 'conflict', 'An existing link at this position has a different destination or is shared.');
  }
}

function checkOptions(doc: Document, options: TextLinkOptions): PdfDict | undefined {
  if (options.existing !== undefined && options.existing !== 'replace' && options.existing !== 'preserve')
    throw new TypeError('existing must be preserve or replace');
  if (options.phrase === undefined) {
    if (options.target !== undefined || options.occurrence !== undefined) throw new TypeError('target and occurrence require a phrase');
    return;
  }
  if (typeof options.phrase !== 'string' || !options.phrase.trim()) throw new TypeError('phrase must contain text');
  const { occurrence, target } = options;
  if (occurrence !== undefined && occurrence !== 'all' && (!Number.isInteger(occurrence) || occurrence < 1))
    throw new RangeError('occurrence must be a positive integer or all');
  if (target?.type !== 'uri' && target?.type !== 'goto') throw new TypeError('target must be a URI or a local GoTo action');
  if (target.type === 'goto' && target.view !== undefined) {
    const view = target.view;
    if (!view || !['XYZ', 'Fit', 'FitH', 'FitV', 'FitR', 'FitB', 'FitBH', 'FitBV'].includes(view.type))
      throw new TypeError('Unrecognized destination view');
    for (const [key, value] of Object.entries(view)) {
      if (key !== 'type' && value != null && !Number.isFinite(value)) throw new TypeError('View coordinates must be finite numbers');
    }
    if (view.type === 'FitR' && ![view.left, view.bottom, view.right, view.top].every(Number.isFinite))
      throw new TypeError('FitR requires four finite coordinates');
    if (view.type === 'XYZ' && (view.zoom ?? 0) < 0) throw new RangeError('Zoom must be nonnegative');
  }
  return encodeAction(doc, target);
}

function ranges(text: string, options: TextLinkOptions): Range[] {
  const out: Range[] = [];
  if (options.phrase !== undefined) {
    const {phrase, target} = options;
    for (let start = text.indexOf(phrase); start >= 0; start = text.indexOf(phrase, start + 1))
      out.push({start, end: start + phrase.length, target});
    return out;
  }
  let start = 0;
  // A plain text node bypasses Markdown parsing. The autolink pass preserves
  // every input character, including delimiters outside each detected link.
  for (const piece of extendedAutolinks([{ type: 'text', value: text }])) {
    if (piece.type === 'text') start += piece.value.length;
    else if (piece.type === 'link') {
      const label = piece.children[0];
      if (label.type !== 'text') continue;
      const end = start + label.value.length;
      if (/^(?:https?:\/\/|ftp:\/\/|mailto:)/i.test(piece.destination))
        out.push({ start, end, target: { type: 'uri', uri: piece.destination } });
      start = end;
    }
  }
  return out;
}

function sameTarget(doc: Document, link: LinkAnnotation, target: Target): boolean {
  if (target.type === 'uri') {
    const raw = doc.resolve(link.Dict.get('A'));
    if (!isDict(raw)) return false;
    const kind = doc.resolve(raw.get('S'));
    if (!isName(kind) || kind.name !== 'URI' || doc.resolve(raw.get('IsMap')) === true) return false;
    const action = link.Action;
    return action?.type === 'uri' && action.uri === target.uri;
  }
  const raw = localDestArray(doc, link.Dict);
  if (!raw) return false;
  const actual = raw.map((v, i) => i === 0 ? v : doc.resolve(v));
  const expected = encodeDest(doc.pageRef(target.page), target.view);
  // In XYZ, zero zoom means retain the current zoom, just as null does.
  if (target.view?.type === 'XYZ') {
    if (actual[4] === 0) actual[4] = null;
    if (expected[4] === 0) expected[4] = null;
  }
  return isDeepStrictEqual(actual, expected);
}

function decide(match: TextLinkMatch, status: Status, reason: string): void {
  match.status = status;
  match.reason = reason;
}

export function textLinks(doc: Document, options: TextLinkOptions, apply: boolean): TextLinkReport {
  const phraseAction = checkOptions(doc, options);
  const candidates: Candidate[] = [];
  const byPage = new Map<Page, Candidate[]>();
  const owners = new Map<PdfDict, number>();
  const seenPages = new Set<PdfDict>(), sharedPages = new Set<PdfDict>();
  const existing = new Map<Page, Existing[]>();
  for (const page of doc.Pages) {
    if (seenPages.has(page.Dict)) sharedPages.add(page.Dict);
    seenPages.add(page.Dict);
    const links = [];
    for (const link of page.Annotations) {
      if (!(link instanceof LinkAnnotation)) continue;
      owners.set(link.Dict, (owners.get(link.Dict) ?? 0) + 1);
      const region = existingLinkRegion(doc, link);
      if (region) links.push({link, region});
    }
    existing.set(page, links);
    const { text, refs } = linkTextLayout(doc, page);
    const pageCandidates: Candidate[] = [];
    for (const {start, end, target} of ranges(text, options)) {
      const region = textLinkRegion(text, refs, start, end);
      const match: TextLinkMatch = {page: page.Number, text: text.slice(start, end), target, rect: region?.rect, status: 'create'};
      if (!region || (refs[start] && refs[start] === refs[start - 1]) || (refs[end] && refs[end] === refs[end - 1]))
        decide(match, 'ambiguous', 'The match has no independently clickable glyph region.');
      const candidate = {page, match, region};
      candidates.push(candidate);
      pageCandidates.push(candidate);
    }
    byPage.set(page, pageCandidates);
  }

  const occurrence = options.occurrence;
  if (typeof occurrence === 'number' && occurrence > candidates.length) throw new RangeError('occurrence exceeds the number of matches');
  for (const [i, {match}] of candidates.entries()) {
    if (options.phrase !== undefined && candidates.length > 1 && occurrence === undefined)
      decide(match, 'ambiguous', 'The phrase occurs more than once. Select an occurrence or all.');
    else if (typeof occurrence === 'number' && occurrence !== i + 1)
      decide(match, 'skipped', 'Another occurrence was selected.');
  }

  for (const [page, group] of byPage)
    classifyPage(doc, group, existing.get(page)!, owners, sharedPages.has(page.Dict), options.existing === 'replace');

  const counts: TextLinkReport['counts'] = {create: 0, update: 0, alreadyLinked: 0, ambiguous: 0, conflict: 0, skipped: 0};
  const writes = [];
  for (const c of candidates) {
    counts[c.match.status]++;
    if (c.match.status !== 'create' && c.match.status !== 'update') continue;
    if (c.match.status === 'create') doc.pageRef(c.page.Number);
    if (apply) {
      // Encode the shared phrase target once, but never share an annotation's
      // mutable action dictionary or its preserved /Next chain.
      const action = phraseAction ? new Map(phraseAction) : encodeAction(doc, c.match.target);
      writes.push({candidate: c, action});
    }
  }
  const detached = new Set<Page>();
  for (const {candidate: c, action} of writes) {
    if (c.original) {
      const dict = c.original.Dict;
      const old = doc.resolve(dict.get('A'));
      if (isDict(old) && old.has('Next')) action.set('Next', old.get('Next')!);
      dict.delete('Dest');
      dict.set('A', action);
      doc.markModified();
    } else {
      if (!detached.has(c.page)) {
        const annots = doc.resolve(c.page.Dict.get('Annots'));
        if (isArray(annots)) c.page.Dict.set('Annots', [...annots]);
        detached.add(c.page);
      }
      const region = c.region!;
      const link = createAnnotation(doc, c.page, {subtype: 'Link', rect: region.rect});
      link.set('A', action);
      link.set('Border', [0, 0, 0]);
      link.set('QuadPoints', region.quads.flat(2));
      if (Number(doc.Version) < 1.6) doc.catalog().set('Version', name('1.6'));
    }
  }
  return {counts, matches: candidates.map(c => c.match)};
}
