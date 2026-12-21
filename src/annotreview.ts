import type { Document } from './document.js';
import {
  Annotation, REPLY_MARKUP_SUBTYPES, readTextString, writeTextString,
} from './annotation.js';
import { hasReplyCycle, isAnnotationDict } from './annotlinks.js';
import {
  annotationFilter, previewAnnotationImport, type AnnotationImportSource, type AnnotationImportOptions,
  type AnnotationImportItem, type AnnotationImportSkip,
} from './annotimport.js';
import { ReviewResources } from './annotresources.js';
import { UnsupportedFeatureError } from './errors.js';
import { isArray, isDict, isName, name, type PdfArray, type PdfDict, type PdfRef } from './types.js';

export interface AnnotationImportLinkIssue {
  sourceIndex: number;
  sourcePage: number;
  annotationIndex: number;
  /** Source dictionary key without the leading slash. */
  key: string;
  reason: 'unsupportedLink' | 'unavailableTarget' | 'invalidRelationship' | 'unsafeResource';
}

export interface AnnotationImportReport {
  imported: AnnotationImportItem[];
  skipped: (AnnotationImportSkip | (AnnotationImportItem & { reason: 'unsupportedSubtype' | 'orphanPopup' }))[];
  unsupportedLinks: AnnotationImportLinkIssue[];
}

interface Review {
  item: AnnotationImportItem;
  original: PdfDict;
  copy: PdfDict;
  ref: PdfRef;
}

// Document-level relationships cannot be copied as ordinary resources.
// /P, /NM and the review relationships are reconstructed separately.
const rebuilt = new Set(['P', 'NM', 'Popup', 'Parent', 'IRT', 'RT']);
const unsupported = new Set(['A', 'AA', 'Dest', 'OC', 'StructParent', 'ExData', 'AF']);

function issue(report: AnnotationImportReport, item: AnnotationImportItem, key: string,
  reason: AnnotationImportLinkIssue['reason']): void {
  const { sourceIndex, sourcePage, annotationIndex } = item;
  report.unsupportedLinks.push({ sourceIndex, sourcePage, annotationIndex, key, reason });
}

interface ReviewPage {
  source: Document;
  targetPage: number;
  items: Map<PdfDict, AnnotationImportItem>;
  /** Popup to owner, after resolving both directions of the source relationship. */
  parents: Map<PdfDict, PdfDict>;
}

// Validate popup pairs before allocating. Some producers write only one
// direction. Never synthesize a parent or attach a popup to two owners.
function pairPopups({ source, items, parents }: ReviewPage, report: AnnotationImportReport): void {
  const claimed = new Set<PdfDict>();
  for (const [dict, item] of items) {
    if (item.subtype === 'Popup' || !dict.has('Popup')) continue;
    const popup = source.resolve(dict.get('Popup'));
    if (!isDict(popup) || !items.has(popup)) issue(report, item, 'Popup', 'unavailableTarget');
    else if (items.get(popup)!.subtype !== 'Popup' || parents.has(popup) ||
      (popup.has('Parent') && source.resolve(popup.get('Parent')) !== dict)) {
      issue(report, item, 'Popup', 'invalidRelationship');
    } else {
      parents.set(popup, dict);
      claimed.add(dict);
    }
  }
  for (const [popup, item] of items) {
    if (item.subtype !== 'Popup' || parents.has(popup)) continue;
    const parent = source.resolve(popup.get('Parent'));
    if (isDict(parent) && items.has(parent) && items.get(parent)!.subtype !== 'Popup' &&
      !parent.has('Popup') && !claimed.has(parent)) {
      parents.set(popup, parent);
      claimed.add(parent);
    } else {
      issue(report, item, 'Parent', isDict(parent) && items.has(parent) ? 'invalidRelationship' : 'unavailableTarget');
      report.skipped.push({ ...item, reason: 'orphanPopup' });
      items.delete(popup);
    }
  }
}

/** Resolve by source identity, never by /NM or a bare object number. */
function linkReviews({ source, parents }: ReviewPage, draft: Document, siblings: Map<PdfDict, Review>,
  report: AnnotationImportReport): void {
  for (const [popup, parent] of parents) {
    const child = siblings.get(popup)!, owner = siblings.get(parent)!;
    child.copy.set('Parent', owner.ref);
    owner.copy.set('Popup', child.ref);
  }
  for (const { original, copy, item } of siblings.values()) {
    if (!original.has('IRT')) continue;
    const target = source.resolve(original.get('IRT'));
    const parent = isDict(target) ? siblings.get(target) : undefined;
    const rt = source.resolve(original.get('RT'));
    if (!parent) issue(report, item, 'IRT', 'unavailableTarget');
    else if (item.subtype === 'Popup' || parent.item.subtype === 'Popup' || hasReplyCycle(draft, copy, parent.copy) ||
      (rt !== null && (!isName(rt) || (rt.name !== 'R' && rt.name !== 'Group') ||
        (rt.name === 'Group' && parent.original.has('IRT'))))) {
      issue(report, item, 'IRT', 'invalidRelationship');
    } else {
      copy.set('IRT', parent.ref);
      if (isName(rt)) copy.set('RT', name(rt.name));
    }
  }
}

function copyReview(original: PdfDict, item: AnnotationImportItem, graph: ReviewResources, page: PdfRef,
  report: AnnotationImportReport): PdfDict {
  const copy: PdfDict = new Map();
  for (const [key, value] of original) {
    if (rebuilt.has(key)) continue;
    if (unsupported.has(key)) {
      issue(report, item, key, 'unsupportedLink');
      continue;
    }
    let unsafe = false;
    const result = graph.copy(value, () => { unsafe = true; });
    if (unsafe) issue(report, item, key, 'unsafeResource');
    if (result !== undefined) copy.set(key, result);
  }
  copy.set('P', page);
  writeTextString(copy, 'NM', item.targetName, 'Name');
  return copy;
}

export function importAnnotations(target: Document, sources: readonly AnnotationImportSource[],
  options: AnnotationImportOptions): AnnotationImportReport {
  const plan = previewAnnotationImport(target, sources, options);
  const report: AnnotationImportReport = { imported: [], skipped: [...plan.skipped], unsupportedLinks: [] };
  const groups = new Map<string, ReviewPage>();
  for (const item of plan.items) {
    const { sourceIndex, sourcePage, targetPage } = item;
    const source = sources[sourceIndex].document;
    const entries = source.resolve(source.Pages[sourcePage - 1].Dict.get('Annots')) as PdfArray;
    const original = source.resolve(entries[item.annotationIndex]) as PdfDict;
    if (!REPLY_MARKUP_SUBTYPES.has(item.subtype) && item.subtype !== 'Popup') {
      report.skipped.push({ ...item, reason: 'unsupportedSubtype' });
      for (const key of unsupported) if (original.has(key)) issue(report, item, key, 'unsupportedLink');
      continue;
    }
    const key = sourceIndex + '/' + sourcePage;
    if (!groups.has(key)) groups.set(key, { source, targetPage, items: new Map(), parents: new Map() });
    groups.get(key)!.items.set(original, item);
  }

  // Copy on write because several destination pages may share an /Annots array.
  const pages = new Map<number, PdfArray>();
  for (const [key, group] of groups) {
    pairPopups(group, report);
    if (!group.items.size) { groups.delete(key); continue; }
    const { targetPage } = group;
    if (pages.has(targetPage)) continue;
    const page = target.Pages[targetPage - 1];
    const current = target.resolve(page.Dict.get('Annots'));
    if (current !== null && !isArray(current)) throw new UnsupportedFeatureError('invalid target annotation list');
    target.pageRef(targetPage);
    pages.set(targetPage, current ? [...current] : []);
  }

  if (groups.size) target.prepareWidgetObjects(draft => {
    const resources = new Map<Document, ReviewResources>();
    for (const group of groups.values()) {
      const { source, targetPage } = group;
      let graph = resources.get(source);
      if (!graph) {
        graph = new ReviewResources(source, draft);
        resources.set(source, graph);
      }
      const siblings = new Map<PdfDict, Review>();
      const page = target.pageRef(targetPage);
      for (const [original, item] of group.items) {
        const copy = copyReview(original, item, graph, page, report);
        const ref = draft.allocObject(copy);
        siblings.set(original, { item, original, copy, ref });
        pages.get(targetPage)!.push(ref);
        report.imported.push(item);
      }
      linkReviews(group, draft, siblings, report);
    }
  });
  for (const [page, entries] of pages) target.Pages[page - 1].Dict.set('Annots', entries);
  report.skipped.sort((a, b) => a.sourceIndex - b.sourceIndex || a.sourcePage - b.sourcePage ||
    ('annotationIndex' in a ? a.annotationIndex : -1) - ('annotationIndex' in b ? b.annotationIndex : -1));
  report.unsupportedLinks.sort((a, b) => a.sourceIndex - b.sourceIndex || a.sourcePage - b.sourcePage ||
    a.annotationIndex - b.annotationIndex);
  return report;
}

export interface AnnotationSelection {
  /** One-based page numbers. Omit for all pages. */
  pages?: readonly number[];
  subtypes?: readonly string[];
  authors?: readonly string[];
}

export interface AnnotationUpdate {
  /** A null value removes the corresponding metadata entry. */
  author?: string | null;
  subject?: string | null;
  hidden?: boolean;
  print?: boolean;
}

/** Match the original metadata once, then apply edits to each matching
 *  dictionary once. Do not edit fields, popup windows or navigation. */
export function updateAnnotations(doc: Document, selection: AnnotationSelection, changes: AnnotationUpdate): number {
  const { author, subject, hidden, print } = changes;
  for (const value of [author, subject]) if (value != null && typeof value !== 'string')
    throw new TypeError('author and subject must be strings or null');
  for (const value of [hidden, print]) if (value !== undefined && typeof value !== 'boolean')
    throw new TypeError('hidden and print must be booleans');
  const subtypes = annotationFilter(selection.subtypes, 'subtypes');
  const authors = annotationFilter(selection.authors, 'authors');
  if (selection.pages !== undefined && !Array.isArray(selection.pages)) throw new TypeError('pages must be an array');
  const pages = selection.pages === undefined ? undefined : new Set(selection.pages);
  if (pages) for (const n of pages) if (!Number.isInteger(n) || n < 1 || n > doc.Pages.length)
    throw new RangeError('annotation page out of range');
  const matches = new Map<PdfDict, Annotation>();
  const outside = new Set<PdfDict>();
  for (const page of doc.Pages) {
    const annots = doc.resolve(page.Dict.get('Annots'));
    if (!isArray(annots)) continue;
    for (const entry of annots) {
      const dict = doc.resolve(entry);
      if (!isAnnotationDict(doc, dict)) continue;
      if (pages && !pages.has(page.Number)) { outside.add(dict); continue; }
      const a = new Annotation(doc, dict);
      if (!REPLY_MARKUP_SUBTYPES.has(a.Subtype) || (subtypes && !subtypes.has(a.Subtype))) continue;
      const current = readTextString(doc, dict, 'T');
      if (authors && (current === undefined || !authors.has(current))) continue;
      matches.set(dict, a);
    }
  }
  for (const dict of matches.keys()) if (outside.has(dict))
    throw new UnsupportedFeatureError('annotation shared with an unselected page');
  for (const [dict, a] of matches) {
    if (author !== undefined) writeTextString(dict, 'T', author ?? undefined, 'author');
    if (subject !== undefined) writeTextString(dict, 'Subj', subject ?? undefined, 'subject');
    if (hidden !== undefined) a.Hidden = hidden;
    if (print !== undefined) a.Print = print;
  }
  if (matches.size) doc.markModified();
  return matches.size;
}
