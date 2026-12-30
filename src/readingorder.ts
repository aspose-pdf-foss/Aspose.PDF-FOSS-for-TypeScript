import type { Document } from './document.js';
import type { Page } from './page.js';
import { buildDocModelSteps, type DocNode, type ModelOrigins } from './docmodel.js';
import { FigureContent } from './figurecontent.js';
import { encodeImage, imageKey, type EncodedImage } from './imagehref.js';
import { runOperation } from './operation.js';
import { pageRegionRenderer } from './raster.js';
import type { StructElement } from './struct.js';
import type { Table, TableCell, TableRow } from './tablemodel.js';
import type { Rect } from './text.js';
import type { PdfStream } from './types.js';

export interface ReadingOrderOptions {
  /** Include base64 figure files. With no encodable image, a figure with
   * known bounds can use a PNG crop. Default false leaves assets and
   * each figure's assetIds empty. */
  includeAssets?: boolean;
}

export interface ReadingOrderLocation {
  /** One-based source page number. */
  page: number;
  /** Bounds in PDF page coordinates [x0, y0, x1, y1], or null when unavailable. */
  bbox: Rect | null;
}

export interface ReadingOrderAsset {
  /** Stable identifier referenced from figure records. */
  id: string;
  mediaType: string;
  /** Base64-encoded image file. */
  data: string;
}

interface BlockSource {
  /** Tagged blocks follow the structure tree, which can differ from page order. */
  source: 'tagged' | 'inferred';
  /** A separate location for each contributing page. */
  locations: ReadingOrderLocation[];
}

type FigureBlock = BlockSource & { kind: 'figure'; alt: string; caption?: string; assetIds: string[] };

interface TableData {
  rowCount: number;
  colCount: number;
  summary?: string;
  rows: {
    section?: TableRow['section'];
    cells: (Pick<TableCell, 'row' | 'col' | 'rowSpan' | 'colSpan' | 'text' | 'isHeader' | 'scope' | 'id' | 'headers'>
      & { tables?: TableData[]; figures?: FigureBlock[] })[];
  }[];
}

export type ReadingOrderBlock = FigureBlock | (BlockSource & (
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; start?: number; items: { checked?: boolean; blocks: ReadingOrderBlock[] }[] }
  | ({ kind: 'table' } & TableData)
));

/** JSON-serializable content and optional, deduplicated figure files. */
export interface ReadingOrderExport {
  version: 1;
  blocks: ReadingOrderBlock[];
  assets: ReadingOrderAsset[];
}

class ReadingOrderProjection {
  readonly assets = new Map<string, ReadingOrderAsset>();
  private readonly encoded = new Map<PdfStream, string | undefined>();
  private readonly figured: FigureContent;
  private readonly extents = new WeakMap<StructElement, Map<Page, Rect | undefined>>();
  private cropPage?: number;
  private crop?: ReturnType<typeof pageRegionRenderer>;

  constructor(
    private readonly doc: Document, private readonly origins: ModelOrigins,
    private readonly includeAssets: boolean,
  ) {
    this.figured = new FigureContent(doc);
  }

  private taggedSource(tag: StructElement): BlockSource {
    let extents = this.extents.get(tag);
    if (!extents) {
      extents = this.figured.extentsOf(tag);
      this.extents.set(tag, extents);
    }
    const locations = Array.from(extents, ([page, bbox]) => ({ page: page.Number, bbox: bbox ? [...bbox] as Rect : null }));
    locations.sort((a, b) => a.page - b.page);
    return { source: 'tagged', locations };
  }

  private sourceOf(node: DocNode, fallback?: BlockSource): BlockSource {
    const tag = this.origins.elements.get(node);
    if (tag) return this.taggedSource(tag);
    const pos = this.origins.positions.get(node);
    return pos ? { source: 'inferred', locations: [{ page: pos.page.Number, bbox: [...pos.bbox] }] }
      : fallback ?? { source: 'inferred', locations: [] };
  }

  private addAsset(image: EncodedImage): string {
    const { bytes, mediaType } = image;
    const id = imageKey(bytes, mediaType);
    if (!this.assets.has(id)) this.assets.set(id, { id, mediaType, data: Buffer.from(bytes).toString('base64') });
    return id;
  }

  private imageAssets(images: PdfStream[], locations: ReadingOrderLocation[]): string[] {
    if (!this.includeAssets) return [];
    const ids = new Set<string>();
    for (const stream of images) {
      if (!this.encoded.has(stream)) {
        const image = encodeImage(this.doc, stream, [0, 0, 0]);
        this.encoded.set(stream, image && this.addAsset(image));
      }
      const id = this.encoded.get(stream);
      if (id) ids.add(id);
    }
    if (ids.size) return Array.from(ids);
    for (const { page, bbox } of locations) {
      if (!bbox || bbox[0] >= bbox[2] || bbox[1] >= bbox[3]) continue;
      if (page !== this.cropPage) {
        this.cropPage = page;
        this.crop = pageRegionRenderer(this.doc, this.doc.Pages[page - 1], 1);
      }
      const bytes = this.crop?.(bbox);
      if (bytes) ids.add(this.addAsset({ bytes, mediaType: 'image/png' }));
    }
    return Array.from(ids);
  }

  private figure(source: BlockSource, alt: string, images: PdfStream[], tag?: StructElement): FigureBlock {
    const caption = tag?.Children.filter(child => child.StandardType === 'Caption')
      .map(child => (child.ActualText ?? child.GetText()).trim()).filter(Boolean).join('\n');
    return {
      ...source, kind: 'figure', alt, ...(caption ? { caption } : {}),
      assetIds: this.imageAssets(images, source.locations),
    };
  }

  private cellFigures(cell: TableCell): FigureBlock[] | undefined {
    const element = this.origins.tableCells.get(cell);
    if (!element) return undefined;
    const figures: FigureBlock[] = [];
    const visit = (parent: StructElement): void => {
      for (const child of parent.Children) {
        const type = child.StandardType;
        if (type === 'Table') continue;
        if (type === 'Figure') {
          const source = this.taggedSource(child);
          const images = this.includeAssets ? this.figured.imagesOf(child).map(p => p.stream) : [];
          figures.push(this.figure(source, child.Alt ?? child.ActualText ?? '', images, child));
        } else visit(child);
      }
    };
    visit(element);
    return figures.length ? figures : undefined;
  }

  private tableData(table: Table): TableData {
    return {
      rowCount: table.rowCount, colCount: table.colCount, summary: table.summary,
      rows: table.rows.map(row => ({
        section: row.section,
        cells: row.cells.map(cell => ({
          row: cell.row, col: cell.col, rowSpan: cell.rowSpan, colSpan: cell.colSpan, text: cell.text,
          isHeader: cell.isHeader, scope: cell.scope, id: cell.id, headers: cell.headers?.slice(),
          figures: this.cellFigures(cell), tables: cell.tables?.map(nested => this.tableData(nested)),
        })),
      })),
    };
  }

  /** A figure, list or table interrupts the surrounding text at its position in the tree. */
  blocks(nodes: DocNode[], parent?: BlockSource, level?: number): ReadingOrderBlock[] {
    const out: ReadingOrderBlock[] = [];
    let runs: string[] = [];
    let textSource = parent;
    const textBounds = new Map<number, Rect>();
    let allRunsLocated = true;
    const flush = (): void => {
      const text = runs.join('').trim();
      const source: BlockSource = allRunsLocated && textBounds.size
        ? { source: 'tagged', locations: Array.from(textBounds, ([page, bbox]) => ({ page, bbox })) }
        : textSource ?? { source: 'inferred', locations: [] };
      runs = [];
      textSource = parent;
      textBounds.clear();
      allRunsLocated = true;
      if (!text) return;
      out.push(level ? { ...source, kind: 'heading', level, text }
        : { ...source, kind: 'paragraph', text });
    };
    const visit = (node: DocNode): void => {
      if (node.kind === 'text') {
        runs.push(node.text);
        const located = this.origins.taggedText.get(node);
        if (located) {
          const number = located.page.Number;
          const [x0, y0, x1, y1] = located.bbox;
          const previous = textBounds.get(number);
          textBounds.set(number, previous
            ? [Math.min(previous[0], x0), Math.min(previous[1], y0),
              Math.max(previous[2], x1), Math.max(previous[3], y1)]
            : [...located.bbox]);
        } else if (node.text.trim()) allRunsLocated = false;
        return;
      }
      if (node.kind === 'container' && INLINE.has(node.type)) {
        textSource ??= this.sourceOf(node, parent);
        for (const child of node.children) visit(child);
        return;
      }
      flush();
      const source = this.sourceOf(node, parent);
      switch (node.kind) {
        case 'container': {
          const heading = node.type === 'H' ? 1 : /^H[1-6]$/.test(node.type) ? Number(node.type[1]) : undefined;
          for (const block of this.blocks(node.children, source, heading)) out.push(block);
          break;
        }
        case 'code':
          out.push({ ...source, kind: 'paragraph', text: node.text });
          break;
        case 'figure':
          out.push(this.figure(source, node.alt, node.images, this.origins.elements.get(node)));
          break;
        case 'table':
          out.push({ ...source, kind: 'table', ...this.tableData(node.table) });
          break;
        case 'list':
          out.push({
            ...source, kind: 'list', ordered: node.ordered, start: node.start,
            items: node.items.map(item => ({ checked: item.checked, blocks: this.blocks(item.blocks, source) })),
          });
          break;
        case 'listItem':
          for (const block of this.blocks(node.blocks, source)) out.push(block);
          break;
      }
    };
    for (const node of nodes) visit(node);
    flush();
    return out;
  }
}

const INLINE = new Set(['Span', 'Link', 'Reference', 'Quote', 'Annot', 'Em', 'Strong']);

export function exportReadingOrder(doc: Document, options: ReadingOrderOptions): ReadingOrderExport {
  const includeAssets = options.includeAssets === true;
  return runOperation('ExportReadingOrder', undefined, function* (context) {
    const origins: ModelOrigins = {
      elements: new WeakMap(), positions: new WeakMap(), taggedText: new WeakMap(), tableCells: new WeakMap(),
    };
    const nodes = yield* buildDocModelSteps(doc, doc.Pages, context, origins);
    const projection = new ReadingOrderProjection(doc, origins, includeAssets);
    return { version: 1, blocks: projection.blocks(nodes), assets: Array.from(projection.assets.values()) };
  });
}
