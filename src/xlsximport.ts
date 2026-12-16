import type { Document } from './document.js';
import type { Page } from './page.js';
import { PageFormat } from './pageformat.js';
import { LoadLimits } from './loadlimits.js';
import { PdfParseError, rethrowLimit, UnsupportedFeatureError } from './errors.js';
import { buildImageXObject, drawBuiltImage, type BuiltImage } from './imageembed.js';
import { clipPageContent, transformContent } from './pagecontent.js';
import { serializeValue } from './serialize.js';
import { paintRowSlice } from './tablerender.js';
import { ensureAcroForm, writeTerminalField } from './formcreate.js';
import { FF_MULTILINE } from './fieldflags.js';
import { encodePdfText } from './metadata.js';
import { readXlsx, type XlsxImportIssue } from './xlsxread.js';
import { layoutSheet, type PictureRect, type WorksheetField } from './xlsxlayout.js';
import { installWorksheetCalculations, type WorkbookField } from './xlsxcalculations.js';

/** Worksheet layout and input limits for {@link Document.AddXlsx}. */
export interface XlsxImportOptions {
  /** Page size, default A4. Each visible sheet starts on a fresh page.
   *  Width and the tallest indivisible row group determine its scale. */
  format?: PageFormat;
  /** Uniform margin in PDF points, default 36. Must be finite, nonnegative
   *  and leave a positive drawing area on both axes. */
  margin?: number;
  /** Create editable numeric inputs and read-only formula fields. Default false.
   *  Initial appearances use workbook display values. Supported calculations
   *  run in a PDF viewer that handles field JavaScript. An input name such as
   *  S0_B2 uses the zero-based sheet index and original address. Collisions
   *  can add a suffix such as _2. */
  interactiveForms?: boolean;
  /** Defaults to the destination document's limits. `maxContainerItems`
   *  bounds the layout grid across sheets, including sparse gaps. */
  limits?: LoadLimits;
}

/** Result of one workbook import. */
export interface XlsxImportResult {
  /** Newly appended pages in workbook and pagination order. */
  pages: Page[];
  /** Cell, drawing and formula diagnostics. A formula can retain a cached
   *  appearance without a calculation action, or start blank with an action. */
  skipped: XlsxImportIssue[];
}

interface Band {
  first: number; last: number;
  /** Top-down worksheet coordinates covered by this page. */
  top: number; end: number;
  pictures: PictureRect[];
}

function drawField(doc: Document, page: Page, name: string, field: WorksheetField,
  rect: [number, number, number, number], scale: number): WorkbookField {
  const { font, fontSize, color, align } = field.style;
  const quadding = align === 'center' ? 1 : align === 'right' ? 2 : 0;
  const created = writeTerminalField(doc, page, ensureAcroForm(doc), {
    name, page: page.Number, rect, readOnly: field.readOnly,
    font: typeof font === 'string' ? font : 'Helvetica',
    fontSize: (fontSize ?? 10) * scale, textColor: color,
  }, {
    ft: 'Tx', ff: field.wrapText ? FF_MULTILINE : 0,
    entries: [['V', { kind: 'string', bytes: encodePdfText(field.value) }], ['Q', quadding]],
  });
  return { ref: created.ref, dict: created.dict, display: field.value };
}

/** Split at row boundaries that do not cut a vertical merge. The same scale
 * applies to every page, including picture offsets and text metrics. */
function paginate(sheet: ReturnType<typeof layoutSheet>, width: number, height: number, limits: LoadLimits) {
  const { y, pictures, grid } = sheet;
  let right = sheet.x[sheet.x.length - 1], bottom = y[y.length - 1];
  for (const p of pictures) {
    right = Math.max(right, p.x + p.w);
    bottom = Math.max(bottom, p.y + p.h);
  }
  const cuts = [0];
  let tallest = 0;
  for (let i = 1; i < y.length; i++) if (grid.safeBreak[i]) {
    tallest = Math.max(tallest, y[i] - y[cuts[cuts.length - 1]]);
    cuts.push(i);
  }
  // A single row or merge group taller than a page must also fit intact.
  const scale = Math.min(1, width / (right || 1), height / (tallest || 1));
  const capacity = height / scale;
  const bands: Band[] = [];
  function add(first: number, last: number, top: number, end: number) {
    limits.enforce('maxContainerItems', bands.length + 1, 'XLSX layout pages');
    bands.push({ first, last, top, end, pictures: [] });
  }
  let first = 0, last = 0;
  for (const cut of cuts.slice(1)) {
    if (last > first && (y[cut] - y[first]) * scale > height + 1e-8) {
      add(first, last, y[first], y[last]);
      first = last;
    }
    last = cut;
  }
  let end = Math.min(bottom, y[first] + capacity);
  add(first, last, y[first], end); // even an empty visible sheet has a page
  limits.enforce('maxContainerItems', bands.length + Math.ceil((bottom - end) / capacity), 'XLSX layout pages');
  while (end < bottom) {
    const next = Math.min(bottom, end + capacity);
    if (!(next > end)) throw new RangeError('XLSX: page dimensions are too small for this drawing');
    add(last, last, end, next);
    end = next;
  }
  // Preserve z-order, including a picture crossing a page break. Start at its
  // first intersecting band rather than testing every picture against every page.
  let count = 0;
  for (const p of pictures) {
    let lo = 0, hi = bands.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (bands[mid].end <= p.y) lo = mid + 1;
      else hi = mid;
    }
    for (let i = lo; i < bands.length && bands[i].top < p.y + p.h; i++) {
      limits.enforce('maxContainerItems', ++count, 'XLSX picture placements');
      bands[i].pictures.push(p);
    }
  }
  return { bands, scale };
}

/** Render into a fresh private document; the caller appends only after every
 * sheet has parsed and painted successfully. */
export function drawWorkbook(draft: Document, bytes: Uint8Array, options: XlsxImportOptions): XlsxImportIssue[] {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('AddXlsx: source must be a Uint8Array');
  const format = options.format ?? PageFormat.A4, margin = options.margin ?? 36;
  if (!(format instanceof PageFormat)) throw new TypeError('AddXlsx: format must be a PageFormat');
  const width = format.width - 2 * margin, height = format.height - 2 * margin;
  if (!Number.isFinite(margin) || margin < 0 || width <= 0 || height <= 0)
    throw new RangeError('AddXlsx: margin must leave positive page width and height');
  const limits = draft.loadLimits;
  if (!(limits instanceof LoadLimits)) throw new TypeError('AddXlsx: limits must be LoadLimits');
  const book = readXlsx(bytes, limits, options.interactiveForms === true);
  const cache = new Map<Uint8Array, BuiltImage>();
  const unreadable = new Map<Uint8Array, string>();
  const layoutBudget = { slots: 0 };
  const fields = new Map<string, WorkbookField>();
  for (const [sheetIndex, src] of book.sheets.entries()) {
    if (src.hidden) continue;
    // Validate each unique image before its anchor contributes to page geometry.
    const pictures = src.pictures.filter(({ bytes }) => {
      if (cache.has(bytes)) return true;
      let reason = unreadable.get(bytes);
      if (reason === undefined) {
        try {
          cache.set(bytes, buildImageXObject(bytes, undefined, 0, limits));
          return true;
        } catch (error) {
          rethrowLimit(error);
          if (!(error instanceof PdfParseError || error instanceof UnsupportedFeatureError)) throw error;
          reason = error.message;
          unreadable.set(bytes, reason);
        }
      }
      book.issues.push({ sheet: src.name, reason });
      return false;
    });
    const sheet = layoutSheet(book, { ...src, pictures }, limits, layoutBudget, options.interactiveForms === true);
    const { bands, scale } = paginate(sheet, width, height, limits);
    limits.enforce('maxContainerItems', draft.Pages.length + bands.length, 'XLSX workbook pages');
    let fieldIndex = 0;
    for (const band of bands) {
      const { page } = draft.AddPage(format);
      const rows = Array.from({ length: band.last - band.first }, (_, i) => band.first + i);
      paintRowSlice(draft, page, sheet.table, rows, sheet.rowHeights, sheet.grid,
        sheet.x, sheet.widths, 0, 0, undefined, undefined, false, undefined, sheet.wrappedCells);
      for (const p of band.pictures) {
        drawBuiltImage(draft, page, cache.get(p.bytes)!, [p.x, band.top - p.y - p.h, p.w, p.h]);
      }
      const top = format.height - margin;
      const clipBottom = top - (band.end - band.top) * scale;
      if (rows.length || band.pictures.length) {
        transformContent(draft, page, [scale, 0, 0, scale, margin, top], serializeValue);
        clipPageContent(draft, page, [margin, clipBottom, format.width - margin, top]);
      }
      // Layout emits fields in visible row order. A band boundary never cuts a merge.
      while (fieldIndex < sheet.fields.length && sheet.fields[fieldIndex].row < band.last) {
        const field = sheet.fields[fieldIndex++];
        const { row, column, rowSpan, colSpan } = field;
        const name = `S${sheetIndex}_${field.address}`;
        fields.set(name, drawField(draft, page, name, field, [
          margin + sheet.x[column] * scale,
          Math.max(margin, clipBottom, top - (sheet.y[row + rowSpan] - band.top) * scale),
          Math.min(format.width - margin, margin + sheet.x[column + colSpan] * scale),
          top - (sheet.y[row] - band.top) * scale,
        ], scale));
      }
    }
  }
  installWorksheetCalculations(draft, book, fields);
  return book.issues;
}
