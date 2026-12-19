import { readColumnContent } from './columncontent.js';
import { planColumnHighlights } from './columnhighlights.js';
import { planColumnLayout } from './columnlayout.js';
import type { Document } from './document.js';
import type { Page } from './page.js';
import { streamOf } from './pagecontent.js';
import { checkSerializedObject } from './serialize.js';
import { isDict } from './types.js';

export type ColumnStackSkipReason = 'ambiguous-columns' | 'insufficient-space' | 'complex-content'
  | 'complex-layout' | 'page-chrome' | 'tagged-geometry' | 'page-features' | 'annotations' | 'destination';

export interface ColumnStackReport {
  /** 1-based source page number. */
  page: number;
  /** One entry per original column in reading order, or none on a skip.
   *  Translations are in PDF user units. The first column stays in place. */
  columns: { lines: number; dx: number; dy: number }[];
  /** A reason for declining the whole page, absent for an eligible stack. */
  skipped?: ColumnStackSkipReason;
}

export function stackColumns(doc: Document, page: Page, apply: boolean): ColumnStackReport {
  const owners = doc.Pages.filter(p => p.Dict === page.Dict);
  const number = owners[0]?.Number ?? page.Number;
  const skip = (skipped: ColumnStackSkipReason): ColumnStackReport => ({ page: number, columns: [], skipped });
  const catalog = doc.catalog(), marks = doc.resolve(catalog.get('MarkInfo'));
  if (page.Dict.has('StructParents') || catalog.has('StructTreeRoot')
    || (isDict(marks) && doc.resolve(marks.get('Marked')) === true)) return skip('tagged-geometry');
  // These features attach behavior or independent geometry to coordinates on
  // the old layout (article beads, viewports, thumbnails and presentation steps).
  if (owners.length !== 1 || catalog.has('Threads') || doc.Pages.some(p => p.Dict.has('PresSteps'))
    || ['B', 'VP', 'Thumb', 'PieceInfo', 'AA', 'SeparationInfo'].some(key => page.Dict.has(key)))
    return skip('page-features');
  const crop = page.CropBox, media = page.MediaBox;
  if (doc.GetViewerPreferences().direction === 'R2L' || page.Rotate || !media.every(Number.isFinite)
    || crop[0] < media[0] || crop[1] < media[1]
    || crop[2] > media[2] || crop[3] > media[3]
    || (['ArtBox', 'BleedBox', 'TrimBox'] as const).some(key => page[key].some((v, i) => v !== crop[i])))
    return skip('complex-layout');
  const content = readColumnContent(doc, page);
  if (typeof content === 'string') return skip(content);
  const bands = planColumnLayout(content.runs, content.body);
  if (typeof bands === 'string') return skip(bands);
  const moveHighlights = planColumnHighlights(doc, page, bands, content.body, content.runs);
  if (typeof moveHighlights === 'string') return skip(moveHighlights);
  const stream = streamOf(content.stack(bands));
  doc.loadLimits.enforce('maxDecodedStreamBytes', stream.raw.length, 'stacked columns');
  checkSerializedObject(stream, doc.loadLimits, 'stacked columns');
  if (apply) {
    page.Dict.set('Contents', doc.allocObject(stream));
    moveHighlights();
  }
  return { page: number, columns: bands.map(b => ({ lines: b.lines.length, dx: b.dx, dy: b.dy })) };
}
