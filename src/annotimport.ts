import type { Document } from './document.js';
import { Annotation, readTextString } from './annotation.js';
import { isAnnotationDict } from './annotlinks.js';
import { isArray, type PdfDict } from './types.js';

export interface AnnotationImportSource {
  document: Document;
  /** One-based source to target pages. Omit for identity, supply a map to select pages. */
  pageMap?: ReadonlyMap<number, number>;
}

export interface AnnotationImportOptions {
  /** Exact PDF subtype names without a leading slash. Widgets are always excluded. */
  subtypes?: readonly string[];
  /** Exact /T values. An absent /T never matches an explicit author filter. */
  authors?: readonly string[];
  /** Skip (default) or suffix conflicting /NM values on each destination page. */
  onNameCollision?: 'skip' | 'rename';
}

interface Mapping {
  /** Zero-based index into the sources array. */
  sourceIndex: number;
  sourcePage: number;
  targetPage: number;
}
interface Candidate extends Mapping {
  /** Zero-based slot in the original /Annots array, including malformed entries. */
  annotationIndex: number;
  subtype: string;
  author?: string;
  name?: string;
}

export interface AnnotationImportItem extends Candidate {
  /** Proposed /NM. Unnamed annotations remain unnamed. */
  targetName?: string;
}

export type AnnotationImportSkip =
  | (Mapping & { reason: 'missingSourcePage' | 'missingTargetPage' | 'invalidAnnotations' })
  | (Mapping & { annotationIndex: number; reason: 'invalidAnnotation' | 'duplicateReference' })
  | (Candidate & { reason: 'widget' | 'subtype' | 'author' | 'duplicateName' });

export interface AnnotationImportPlan {
  items: AnnotationImportItem[];
  skipped: AnnotationImportSkip[];
}

export function annotationFilter(values: readonly string[] | undefined, key: string): Set<string> | undefined {
  if (values === undefined) return undefined;
  if (!Array.isArray(values) || values.some(v => typeof v !== 'string'))
    throw new TypeError(`${key} must be an array of strings`);
  return new Set(values);
}

function mappings({ document, pageMap }: AnnotationImportSource): [number, number][] {
  if (pageMap === undefined) return document.Pages.map((_, i) => [i + 1, i + 1]);
  if (typeof pageMap?.get !== 'function') throw new TypeError('PreviewAnnotationImport: expected a page map');
  const pages = [...pageMap];
  for (const [from, to] of pages) {
    if (!Number.isSafeInteger(from) || from < 1 || !Number.isSafeInteger(to) || to < 1)
      throw new RangeError('PreviewAnnotationImport: page numbers must be positive safe integers');
  }
  return pages.sort(([a], [b]) => a - b);
}

/** One namespace per target page. Cache the next suffix for large batches
 *  of reviews made from the same original. */
class PageNames {
  private used = new Set<string>();
  private next = new Map<string, number>();

  constructor(target: Document, page: number) {
    const entries = target.resolve(target.Pages[page - 1].Dict.get('Annots'));
    if (!isArray(entries)) return;
    for (const entry of entries) {
      const dict = target.resolve(entry);
      if (!isAnnotationDict(target, dict)) continue;
      const name = readTextString(target, dict, 'NM');
      if (name !== undefined) this.used.add(name);
    }
  }

  reserve(name: string, rename: boolean): string | undefined {
    let result = name;
    if (this.used.has(name)) {
      if (!rename) return undefined;
      let suffix = this.next.get(name) ?? 2;
      do { result = `${name}-${suffix++}`; } while (this.used.has(result));
      this.next.set(name, suffix);
    }
    this.used.add(result);
    return result;
  }
}

/** Read only shallow metadata. Never follow /P, /AP or /IRT into the source graph. */
function* candidates(doc: Document, mapping: Mapping): Generator<Candidate | AnnotationImportSkip> {
  const page = doc.Pages[mapping.sourcePage - 1];
  const entries = doc.resolve(page.Dict.get('Annots'));
  if (entries === null) return;
  if (!isArray(entries)) {
    yield { ...mapping, reason: 'invalidAnnotations' };
    return;
  }
  const seen = new Set<PdfDict>();
  for (const [annotationIndex, entry] of entries.entries()) {
    const dict = doc.resolve(entry);
    const position = { ...mapping, annotationIndex };
    if (!isAnnotationDict(doc, dict)) {
      yield { ...position, reason: 'invalidAnnotation' };
      continue;
    }
    if (seen.has(dict)) {
      yield { ...position, reason: 'duplicateReference' };
      continue;
    }
    seen.add(dict);
    const annotation = new Annotation(doc, dict);
    const candidate: Candidate = { ...position, subtype: annotation.Subtype };
    const author = readTextString(doc, dict, 'T'), name = annotation.Name;
    if (author !== undefined) candidate.author = author;
    if (name !== undefined) candidate.name = name;
    yield candidate;
  }
}

export function previewAnnotationImport(target: Document, sources: readonly AnnotationImportSource[],
  options: AnnotationImportOptions): AnnotationImportPlan {
  const subtypes = annotationFilter(options.subtypes, 'subtypes');
  const authors = annotationFilter(options.authors, 'authors');
  const { onNameCollision = 'skip' } = options;
  if (onNameCollision !== 'skip' && onNameCollision !== 'rename')
    throw new TypeError('PreviewAnnotationImport: expected skip or rename for onNameCollision');
  const items: AnnotationImportItem[] = [], skipped: AnnotationImportSkip[] = [];
  const names = new Map<number, PageNames>();
  for (const [sourceIndex, source] of sources.entries()) {
    for (const [sourcePage, targetPage] of mappings(source)) {
      const mapping = { sourceIndex, sourcePage, targetPage };
      if (!source.document.Pages[sourcePage - 1]) {
        skipped.push({ ...mapping, reason: 'missingSourcePage' });
        continue;
      }
      if (!target.Pages[targetPage - 1]) {
        skipped.push({ ...mapping, reason: 'missingTargetPage' });
        continue;
      }
      for (const entry of candidates(source.document, mapping)) {
        if ('reason' in entry) { skipped.push(entry); continue; }
        const { subtype, author, name } = entry;
        if (subtype === 'Widget') skipped.push({ ...entry, reason: 'widget' });
        else if (subtypes && !subtypes.has(subtype)) skipped.push({ ...entry, reason: 'subtype' });
        else if (authors && (author === undefined || !authors.has(author))) skipped.push({ ...entry, reason: 'author' });
        else if (name === undefined) items.push(entry);
        else {
          let pageNames = names.get(targetPage);
          if (!pageNames) {
            pageNames = new PageNames(target, targetPage);
            names.set(targetPage, pageNames);
          }
          const targetName = pageNames.reserve(name, onNameCollision === 'rename');
          if (targetName === undefined) skipped.push({ ...entry, reason: 'duplicateName' });
          else items.push({ ...entry, targetName });
        }
      }
    }
  }
  return { items, skipped };
}
