import type { Document } from './document.js';
import type { Page } from './page.js';
import type { StructElement } from './struct.js';
import { blockFromLines, extractStructured, visitContent, type ImageEvent, type Rect, type TextBlock } from './text.js';
import type { Table } from './tablemodel.js';
import { continuation, tableTail, type Continuation, type TableTail } from './autotagtable.js';
import type { TableAttributes } from './structattr.js';
import { prepareHeadings } from './autotagheading.js';
import { prepareFurniture } from './autotagfurniture.js';
import { listCandidateBlocks, tagListBlock } from './autotaglist.js';
import { isListTable } from './autotaglisttable.js';
import { calculationRule, ContentsTargets, formulaText, isContentsTable, roleBlocks } from './autotagroles.js';
import { stripOrphanPageMcids } from './autotagmcid.js';
import { centerInside, markPagePaint } from './autotagpaint.js';
import { existingAnnotationOwners, tagPageAnnotations, type TextRegion } from './autotagannot.js';
import { name, type PdfDict, type PdfRef } from './types.js';
import { nextNoteId, takenIds } from './flownotes.js';
import { registerStructIds } from './structwrite.js';
import { PDF20_NS } from './structns.js';
import { UnsupportedFeatureError } from './errors.js';

/** Options for {@link Document.AutoTag}. */
export interface AutoTagOptions {
  /** Allow another pass on a tagged PDF. Reuse its tree and skip text and
   *  images that already have marked-content IDs. Existing annotation
   *  owners are reused. Start from the original PDF to compare different
   *  heading or list strategies. Default false. */
  force?: boolean;
  /** Set the document default language (/Lang). */
  lang?: string;
  /** Set the document title and enable DisplayDocTitle. */
  title?: string;
  /** Describe a visible, unmarked top-level image placement. Omitting the
   *  callback or returning undefined marks it as an artifact. Return a
   *  meaningful description for each Figure. */
  alt?: (image: ImageEvent) => string | undefined;
  /** Detect and tag tables via GetTables. Default true. A rectangle
   *  alone leaves its text available for ordinary reading-order analysis.
   *  Review the inferred column headers. A multirow grid normally gets a
   *  header row even when all rows contain data.
   *  Set false to disable both ruled and borderless table detection. */
  tables?: boolean;
  /** Share one Table across likely continuations on adjacent upright pages.
   *  A repeated header stays visible as an artifact unless an annotation
   *  overlaps it. A continuation starting with data keeps its first row
   *  as data. Defaults to true when table detection is enabled. */
  stitch?: boolean;
  /** Heading source for blocks of up to two lines. Defaults to document-wide
   *  font size ranking. Outline mode matches unique titles on their target
   *  pages and uses bookmark depth, capped at H6. */
  headingStrategy?: 'fontSize' | 'outline' | 'thresholds';
  /** Required only for 'thresholds'. Supply one to six strictly descending
   *  positive sizes in points. Each cutoff includes equality. */
  headingThresholds?: readonly number[];
  /** Recognize corroborated list items. Default true. */
  lists?: boolean;
  /** Mark recurring headers and footers in the outer tenths of the displayed
   *  crop as pagination artifacts. Off by default. */
  furniture?: boolean;
  /** Confirm recurring text as a watermark, independently of furniture.
   *  Candidates need consistent placement on at least two pages and at
   *  least half the document. */
  watermark?: (text: string) => boolean;
}

/** Counts for this pass, including additions to an existing tree when forced.
 *  Check the saved tree for reading order and cell text. A role count alone
 *  cannot tell whether the right content belongs to each element. */
export interface AutoTagReport {
  headings: number;
  paragraphs: number;
  figures: number;
  /** Includes each suppressed header row once, regardless of column count. */
  artifacts: number;
  /** Logical tables, counting a continuation only once. */
  tables: number;
  /** List containers, including nested lists. */
  lists: number;
  /** Tables of contents. Count the TOCI children of each TOC for entries. */
  tocs: number;
  /** Footnotes with distinct IDs. PDF 2.0 uses FENote with NoteType
   *  Footnote. Earlier versions use Note. */
  notes: number;
  /** Display formulas. Inspect the Formula element's ActualText for its transcription. */
  formulas: number;
  /** Annotations newly attached to the structure tree. Pages containing
   *  only skipped annotations can still receive structure-based tab order. */
  annotations: number;
}

const SCOPES = new Set(['Row', 'Column', 'Both']);

/** A continuation can begin with data, even when it contains many rows. */
function tagRows(tEl: StructElement, table: Table, regions: TextRegion[], join?: Continuation): void {
  if (!join && table.summary) tEl.SetTableAttributes({ summary: table.summary });
  table.rows.forEach((row, ri) => {
    if (ri === 0 && join === 'repeat') return;
    const trEl = tEl.Append('TR');
    for (const cell of row.cells) {
      const heuristicHeader = join !== 'data' && table.rowCount >= 2 && ri === 0;
      const isHeader = cell.isHeader === true || heuristicHeader;
      const cellEl = trEl.Append(isHeader ? 'TH' : 'TD');
      const attrs: Partial<TableAttributes> = {};
      if (cell.rowSpan > 1) attrs.rowSpan = cell.rowSpan;
      if (cell.colSpan > 1) attrs.colSpan = cell.colSpan;
      const scope = cell.scope && SCOPES.has(cell.scope)
        ? (cell.scope as 'Row' | 'Column' | 'Both')
        : (heuristicHeader ? 'Column' : undefined);
      if (scope) attrs.scope = scope;
      if (Object.keys(attrs).length > 0) cellEl.SetTableAttributes(attrs);
      regions.push({ quad: cell.quad, owner: cellEl });
    }
  });
}

type LayoutItem = { kind: 'table'; value: Table; quad: Rect }
  | { kind: 'text' | 'toc' | 'note' | 'formula'; value: TextBlock; quad: Rect; rule?: number }
  | { kind: 'image'; value: ImageEvent; quad: Rect; index: number };

function pageLayout(doc: Document, page: Page, tables: Table[], blocks: TextBlock[], lists: boolean,
  footers?: Set<string>): LayoutItem[] {
  const items: LayoutItem[] = tables.map(value => ({ kind: 'table', value, quad: value.quad }));
  const rules: Rect[] = [];
  const images: ImageEvent[] = [];
  visitContent(doc, page, {
    path: p => {
      const rule = calculationRule(p);
      if (rule) rules.push(rule);
    },
    image: value => {
      if (!value.addr.path.length && !value.artifact && value.mcid === undefined) images.push(value);
    },
  }, { skipHidden: true });
  for (const item of roleBlocks(page, blocks, rules, footers)) items.push({ ...item, quad: item.value.quad });
  images.forEach((value, index) => items.push({ kind: 'image', value, quad: value.quad, index }));
  items.sort((a, b) => b.quad[3] - a.quad[3] || a.quad[0] - b.quad[0]);
  if (!lists) return items;
  const layout: LayoutItem[] = [];
  for (let i = 0; i < items.length;) {
    const item = items[i++];
    if (item.kind !== 'text') { layout.push(item); continue; }
    const run = [item.value];
    while (i < items.length) {
      const next = items[i];
      if (next.kind !== 'text') break;
      run.push(next.value);
      i++;
    }
    for (const value of listCandidateBlocks(run)) layout.push({ kind: 'text', value, quad: value.quad });
  }
  return layout;
}

/** Infer and author a /StructTreeRoot for `doc` from page layout. */
export function autoTag(doc: Document, opts: AutoTagOptions = {}): AutoTagReport {
  if (doc.IsTagged && !opts.force)
    throw new UnsupportedFeatureError('document is already tagged; pass { force: true } to re-tag');

  const headingLevel = prepareHeadings(doc, opts);
  if (opts.stitch !== undefined && typeof opts.stitch !== 'boolean') throw new TypeError('stitch must be a boolean');
  if (opts.lists !== undefined && typeof opts.lists !== 'boolean') throw new TypeError('lists must be a boolean');
  if (opts.furniture !== undefined && typeof opts.furniture !== 'boolean') throw new TypeError('furniture must be a boolean');
  if (opts.watermark !== undefined && typeof opts.watermark !== 'function') throw new TypeError('watermark must be a function');
  stripOrphanPageMcids(doc);
  const footers = new Map<number, Set<string>>();
  const markFurniture = prepareFurniture(doc, opts.furniture ?? false, opts.watermark, footers);
  const root = doc.CreateStructTree(); // marks the document Tagged
  if (opts.lang !== undefined) doc.Lang = opts.lang;
  if (opts.title !== undefined) {
    doc.SetMetadata({ title: opts.title });
    // A title only satisfies PDF/UA when the viewer is told to show it. Through
    // the property, which is viewerprefs.ts's one writer — this was a third
    // hand-rolled copy of the ensure-the-dict dance until 72nc.3.
    doc.DisplayDocTitle = true;
  }

  const report: AutoTagReport = { headings: 0, paragraphs: 0, figures: 0, artifacts: 0,
    tables: 0, lists: 0, tocs: 0, notes: 0, formulas: 0, annotations: 0 };
  const owners = doc.Pages.some(p => p.Dict.has('Annots'))
    ? existingAnnotationOwners(doc, root) : new Map<PdfDict, StructElement>();
  const seenAnnotations = new Set<PdfDict>();
  const targets = doc.Version === '2.0' ? new ContentsTargets() : undefined;
  const noteIds: [string, PdfRef][] = [];
  let usedIds: Set<string> | undefined;
  let tail: TableTail | undefined;

  for (const page of doc.Pages) {
    const annotations = page.Annotations;
    const detected = (opts.tables ?? true) ? page.GetTables() : [];
    const candidates = detected.filter(t => !isContentsTable(t) && (opts.lists === false || !isListTable(t)));
    report.artifacts += markFurniture(page, candidates.map(t => t.quad));
    // A forced pass must not append empty grids for already-owned text.
    const uncovered = opts.force ? new Set<Table>() : undefined;
    const blocks = extractStructured(doc, page, undefined, g => {
      if (g.addr.path.length || g.artifact || g.mcid !== undefined) return false;
      const table = candidates.find(t => centerInside(g.quad, t.quad));
      if (table) uncovered?.add(table);
      return !table;
    });
    const tables = uncovered ? candidates.filter(t => uncovered.has(t)) : candidates;
    const regions: TextRegion[] = [], images: (StructElement | 'artifact')[] = [];
    const rules = new Map<number, StructElement>();
    const tagProse = (block: TextBlock) => {
      if (!block.text.trim()) return;
      const level = headingLevel(page, block, blocks);
      const owner = root.Append(level === undefined ? 'P' : `H${level}`);
      if (level !== undefined) targets?.heading(page.Number, block.text, owner);
      for (const line of block.lines) regions.push({ owner, quad: line.quad });
      if (level === undefined) report.paragraphs++; else report.headings++;
    };
    const layout = pageLayout(doc, page, tables, blocks, opts.lists !== false, footers.get(page.Number));
    const previous = tail;
    tail = undefined;
    let repeatedHeader: Rect | undefined;
    for (const item of layout) {
      if (item.kind === 'table') {
        const table = item.value;
        const join = previous && item === layout[0] ? continuation(page, table, previous, annotations) : undefined;
        const owner = join && previous ? previous.owner : root.Append('Table');
        if (!join) report.tables++;
        if (join === 'repeat') {
          repeatedHeader = table.rows[0].quad;
          report.artifacts++;
        }
        tagRows(owner, table, regions, join);
        if (opts.stitch !== false && item === layout.at(-1))
          tail = tableTail(page, table, owner, join ? previous : undefined);
      } else if (item.kind === 'toc') {
        const toc = root.Append('TOC');
        for (const line of item.value.lines) {
          const owner = toc.Append('TOCI');
          targets?.entry(line.text, owner);
          const startIndent = line.quad[0] - item.quad[0];
          if (startIndent > 0) owner.SetLayoutAttributes({ startIndent });
          regions.push({ owner, quad: line.quad });
        }
        report.tocs++;
      } else if (item.kind === 'note') {
        const id = nextNoteId('footnote', usedIds ??= takenIds(doc, root.Dict));
        const owner = doc.Version === '2.0' ? root.Append('FENote', { ns: PDF20_NS, id }) : root.Append('Note', { id });
        noteIds.push([id, owner.Ref!]);
        if (owner.Type === 'FENote') owner.Dict.set('A', new Map([['O', name('FENote')], ['NoteType', name('Footnote')]]));
        for (const line of item.value.lines) regions.push({ owner, quad: line.quad });
        report.notes++;
      } else if (item.kind === 'formula') {
        const owner = root.Append('Formula', { actualText: formulaText(item.value) });
        owner.SetLayoutAttributes({ bbox: item.quad, placement: 'Block',
          ...(item.rule !== undefined ? { textAlign: 'Center' } : {}) });
        if (item.rule !== undefined) rules.set(item.rule, owner);
        for (const line of item.value.lines) regions.push({ owner, quad: line.quad });
        report.formulas++;
      } else if (item.kind === 'image') {
        const alt = opts.alt?.(item.value);
        images[item.index] = alt === undefined ? 'artifact' : root.Append('Figure', { alt });
        if (alt === undefined) report.artifacts++; else report.figures++;
      } else {
        const lists = opts.lists === false ? 0 : tagListBlock(doc, root, page, item.value, regions,
          lines => tagProse(blockFromLines(lines)));
        if (lists) report.lists += lists;
        else tagProse(item.value);
      }
    }
    markPagePaint(doc, page, regions, images, rules, repeatedHeader);
    report.annotations += tagPageAnnotations(doc, root, page, annotations, regions, owners, seenAnnotations);
  }
  registerStructIds(doc, root.Dict, noteIds);
  targets?.connect();
  return report;
}
