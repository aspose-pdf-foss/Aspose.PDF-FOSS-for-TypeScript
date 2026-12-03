import { rgbHex } from './colorspace.js';
import type { ContentOp } from './content.js';
import type { Document } from './document.js';
import type { Page } from './page.js';
import { elementContentItems, type StructElement } from './struct.js';
import type { LayoutAttributes } from './structattr.js';
import { MAX_RULE_THICK, MIN_RULE_LEN, SNAP } from './table.js';
import { centroid, contains } from './tablegrid.js';
import { collectPageInk, fillUnder } from './tableink.js';
import type { Table, TableCell } from './tablemodel.js';
import { bounds, boxCorners, glyphCorners, rot } from './tableorient.js';
import { contentStreamBytes, mul, visitPageBytes, walkOpts, type ImageEvent, type Matrix, type Rect } from './text.js';
import type { XlsxPicture } from './xlsxdrawing.js';
import type { XlsxExportOptions } from './xlsxexport.js';
import { workbookImages, workbookPicture } from './xlsxmedia.js';
import type { XlsxPresentation } from './xlsxpackage.js';
import { ruledTableMatcher } from './xlsxtablematch.js';

type Paint = { kind: 'text'; bold: boolean; italic: boolean; horizontal: boolean }
  | { kind: 'image'; event: ImageEvent; inline?: ContentOp['inlineImage']; matrix: Matrix };
interface Mark { paint: Paint; quad: Rect; x: number; y: number; mcid?: number; order: number }
interface CellContent {
  presentation?: XlsxPresentation;
  omittedBorders?: boolean;
  pictures?: XlsxPicture[];
  skipped?: ('unsupported-image' | 'image-limit')[];
  /** Visible ink bounds when a tagged cell has no declared layout box. */
  bounds?: Rect;
  /** Points per PDF user-space unit, when different from one. */
  unit?: number;
}

/** Group page-level MCIDs by ownership. For unmarked content, sort once by
 * height so a cell searches only its own band of text and pictures. */
function inspectPage(doc: Document, page: Page, angle: number, opts: XlsxExportOptions) {
  const frame = rot(-angle);
  const marks: Mark[] = [], marked = new Map<number, Mark[]>();
  const unit = doc.resolve(page.Dict.get('UserUnit')) ?? 1;
  if (typeof unit !== 'number' || !Number.isFinite(unit) || unit <= 0) throw new RangeError('Invalid page UserUnit');
  function add(paint: Paint, quad: Rect, mcid: number | undefined) {
    const [x, y] = centroid(quad);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const mark = { paint, quad, mcid, x, y, order: marks.length };
    marks.push(mark);
    if (mcid !== undefined) {
      const list = marked.get(mcid);
      if (list) list.push(mark); else marked.set(mcid, [mark]);
    }
  }
  visitPageBytes(doc, page, {
    glyph(g) {
      if (!g.text.trim()) return;
      add({ kind: 'text', bold: g.font.bold, italic: g.font.italic,
        horizontal: !g.vertical && Math.cos(g.angle - angle) > 0.99999 },
      bounds(glyphCorners(g, frame)), g.mcid);
    },
    image(event, inline) {
      const matrix = mul(event.ctm, frame);
      add({ kind: 'image', event, inline, matrix }, bounds(boxCorners([0, 0, 1, 1], matrix)),
        event.mcid);
    },
  }, { ...walkOpts(opts), pageMcidsOnly: true }, contentStreamBytes(doc, page));
  marks.sort((a, b) => a.y - b.y);
  let ink: ReturnType<typeof collectPageInk> | undefined;
  return {
    unit, marked,
    fill(quad: Rect) {
      ink ??= collectPageInk(page.GetPaths(opts), MIN_RULE_LEN, MAX_RULE_THICK);
      return fillUnder(ink, quad, SNAP)?.color;
    },
    inside(cell: TableCell, tagged: boolean): Mark[] {
      const [x, y, right, top] = cell.quad;
      let lo = 0, hi = marks.length;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (marks[mid].y < y) lo = mid + 1; else hi = mid;
      }
      const found: Mark[] = [];
      for (let i = lo; i < marks.length && marks[i].y <= top; i++) {
        const mark = marks[i];
        if (mark.x < x || mark.x > right || (tagged && mark.mcid !== undefined)) continue;
        if (cell.tables?.some(t => contains(t.quad, mark.x, mark.y))) continue;
        if (mark.paint.kind === 'image' && (mark.quad[0] < x || mark.quad[2] > right ||
            mark.quad[1] < y || mark.quad[3] > top)) continue;
        found.push(mark);
      }
      return found;
    },
  };
}

/** Collect the cell and its spans/figures, stopping at a nested table since
 * its figures and text belong to that table's own worksheet coordinates. */
function cellMcids(source: StructElement, page: Page): Set<number> {
  const ids = new Set<number>();
  function visit(elem: StructElement) {
    for (const item of elementContentItems(page.Document, elem, true))
      if (item.kind === 'mcid' && (!item.page || item.page.Dict === page.Dict)) ids.add(item.mcid);
    for (const child of elem.Children) if (child.StandardType !== 'Table') visit(child);
  }
  visit(source);
  return ids;
}

function alignment(layout: LayoutAttributes | undefined, quad: Rect, text: Mark[], measured: boolean): XlsxPresentation['align'] {
  if (layout?.writingMode === 'TbRl') return;
  const align = layout?.textAlign ?? layout?.inlineAlign;
  if (align === 'Center') return 'center';
  if (align === 'Justify') return 'justify';
  if (align === 'Start' || align === 'End') return (align === 'Start') === (layout?.writingMode !== 'RlTb') ? 'left' : 'right';
  if (align || !measured || !text.length) return;
  let left = Infinity, right = Infinity;
  for (const mark of text) {
    if (mark.paint.kind !== 'text' || !mark.paint.horizontal) return;
    left = Math.min(left, mark.quad[0] - quad[0]);
    right = Math.min(right, quad[2] - mark.quad[2]);
  }
  // A text-tight bbox supplies no alignment evidence. Otherwise compare
  // the whitespace on either side of the widest extent in the cell.
  if (Math.max(left, right) <= SNAP || Math.min(left, right) < -SNAP) return;
  if (Math.abs(left - right) <= SNAP) return 'center';
  return left < right ? 'left' : 'right';
}

export function tablePresentation(doc: Document, opts: XlsxExportOptions, cellElements?: WeakMap<TableCell, StructElement>) {
  const images = workbookImages(doc, opts.maxImagePixels, opts.maxImageBytes);
  const matchGrid = ruledTableMatcher(opts);
  const cache = new Map<Page, Map<number, ReturnType<typeof inspectPage>>>();
  const angles = new WeakMap<Table, number>();
  const pages = doc.Pages;
  return (pageIndex: number, table: Table): Map<TableCell, CellContent> => {
    const result = new Map<TableCell, CellContent>();
    let matched: Map<TableCell, TableCell> | undefined;
    const angle = angles.get(table) ?? table.angle;
    const page = pages[pageIndex];
    let frames = cache.get(page);
    if (!frames) { frames = new Map(); cache.set(page, frames); }
    let index = frames.get(angle);
    if (!index) { index = inspectPage(doc, page, angle, opts); frames.set(angle, index); }
    for (const row of table.rows) for (const cell of row.cells) {
      for (const child of cell.tables ?? []) angles.set(child, angle);
      const source = cellElements?.get(cell), layout = source?.LayoutAttributes;
      if (source && !layout?.bbox) matched ??= matchGrid(page, table);
      const ruled = !layout?.bbox ? matched?.get(cell) : undefined;
      const measured = ruled ?? cell;
      const marks = index.inside(measured, !!source);
      if (source) for (const id of cellMcids(source, page))
        for (const mark of index.marked.get(id) ?? []) marks.push(mark);
      const style: XlsxPresentation = {};
      const fill = measured.shading ?? (layout?.bbox && index.fill(layout.bbox));
      if (fill) style.fill = rgbHex(fill).slice(1);
      else if (layout?.backgroundColor) style.fill = rgbHex([
        Math.round(layout.backgroundColor[0] * 255), Math.round(layout.backgroundColor[1] * 255),
        Math.round(layout.backgroundColor[2] * 255)]).slice(1);
      const text = marks.filter(m => m.paint.kind === 'text');
      if (cell.isHeader || row.section === 'head' || (text.length && text.every(m => m.paint.kind === 'text' && m.paint.bold))) style.bold = true;
      if (text.length && text.every(m => m.paint.kind === 'text' && m.paint.italic)) style.italic = true;
      const align = alignment(layout, measured.quad, text, !source || !!ruled || !!layout?.bbox);
      if (align) style.align = align;

      const content: CellContent = {};
      if (ruled?.borders && Object.keys(ruled.borders).length) content.omittedBorders = true;
      if (index.unit !== 1) content.unit = index.unit;
      if (Object.keys(style).length) content.presentation = style;
      let box = measured.quad;
      if (ruled) content.bounds = box;
      else if (source && !layout?.bbox && marks.length) {
        // The extracted bbox is text-only, or zero for an image-only cell.
        // Use the visible owned content as the best available cell origin.
        box = [Infinity, Infinity, -Infinity, -Infinity];
        for (const mark of marks) {
          box[0] = Math.min(box[0], mark.quad[0]); box[1] = Math.min(box[1], mark.quad[1]);
          box[2] = Math.max(box[2], mark.quad[2]); box[3] = Math.max(box[3], mark.quad[3]);
        }
        content.bounds = box;
      }
      for (const { paint, quad } of marks.filter(m => m.paint.kind === 'image').sort((a, b) => a.order - b.order)) {
        if (paint.kind !== 'image') continue;
        const u = index.unit;
        const matrix = mul(paint.matrix, [u, 0, 0, -u, 0, 0]);
        const picture = workbookPicture(doc, images, paint.event, paint.inline, matrix,
          [(quad[0] - box[0]) * u, (box[3] - quad[3]) * u, (quad[2] - box[0]) * u, (box[3] - quad[1]) * u]);
        if (typeof picture === 'string') (content.skipped ??= []).push(picture);
        else (content.pictures ??= []).push(picture);
      }
      if (Object.keys(content).length) result.set(cell, content);
    }
    return result;
  };
}
