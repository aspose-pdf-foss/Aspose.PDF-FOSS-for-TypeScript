/** What a structure element's marked content draws (`3ywf.4`): its image
 *  XObjects, and the page-space extent of everything it paints.
 *
 *  Extracted from `docmodel.ts`, whose HTML/Markdown/DOCX/EPUB exports and
 *  `aialttext.ts` both need "which images does this /Figure show" — one owner,
 *  so an export and alt-text generation cannot disagree about a figure.
 *
 *  **Invariant:** both maps are memoized per page and built LAZILY, each in one
 *  content walk — a page with N figures is walked once per map, not N times.
 *  The image map and the extent map are separate because the exports need only
 *  the first, and the extent walk subscribes to glyphs and paths as well.
 *
 *  **Invariant:** keyed by MCID, never by page position or resource order;
 *  `page.Images` is `/Resources` order and says nothing about which figure
 *  draws what. Inline images are absent: they live in no object.
 *
 *  **Invariant:** the walk recurses into child elements — a Figure's content is
 *  normally its own MCIDs, but nothing forbids nesting it deeper. */
import type { Document } from './document.js';
import type { Page } from './page.js';
import type { StructElement } from './struct.js';
import { isArray, isDict, type PdfStream } from './types.js';
import { contentStreamBytes, visitContent, visitPageBytes, type Rect } from './text.js';
import { isAnnotVisible } from './annotappearance.js';
import { glyphBounds } from './tableorient.js';

export interface PlacedImage { page: Page; quad: Rect; stream: PdfStream; width: number; height: number }

const SHOWN = { skipHidden: true } as const;

/** The page an element's first content item sits on, else its own `/Pg`. */
export function figurePage(el: StructElement): Page | undefined {
  for (const item of el.ContentItems) if (item.page) return item.page;
  for (const child of el.Children) {
    const p = figurePage(child);
    if (p) return p;
  }
  return el.Page;
}

export class FigureContent {
  private readonly images = new Map<Page, Map<number, PlacedImage[]>>();
  private readonly extents = new Map<Page, Map<number, Rect>>();
  private readonly transformedExtents = new Map<Page, Map<number, Rect>>();

  /** `only`: ignore content on any other page (a page-filtered export). */
  constructor(private readonly doc: Document, private readonly only?: Page, private readonly cropBounds = false) {}

  /** Collect direct image draws first, then recurse through child elements.
   *  This can reorder images when /K interleaves children and direct
   *  marked content (5stj). Page filtering applies to each content item. */
  imagesOf(el: StructElement): PlacedImage[] {
    const out: PlacedImage[] = [];
    this.collectImages(el, out);
    return out;
  }

  /** The page-space union of every glyph, image and path this element's marked
   *  content paints on `page`, or undefined when it paints nothing there. */
  bboxOf(el: StructElement, page: Page): Rect | undefined {
    let box: Rect | undefined;
    this.collectExtent(el, page, (r) => {
      box = box ? [Math.min(box[0], r[0]), Math.min(box[1], r[1]), Math.max(box[2], r[2]), Math.max(box[3], r[3])] : [...r];
    });
    return box;
  }

  /** Bounds on each referenced page in encounter order. A caller with an
   *  authored box can keep the page entry and skip measuring its content. */
  extentsOf(el: StructElement, measure?: (page: Page) => boolean): Map<Page, Rect | undefined> {
    const extents = new Map<Page, Rect | undefined>();
    const add = (page: Page, rect?: Rect): void => {
      if (this.only && page !== this.only) return;
      const current = extents.get(page);
      if (!rect || !rect.every(Number.isFinite)) {
        if (!extents.has(page)) extents.set(page, undefined);
        return;
      }
      const [x0, y0, x1, y1] = rect;
      const box: Rect = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
      extents.set(page, current
        ? [Math.min(current[0], box[0]), Math.min(current[1], box[1]),
          Math.max(current[2], box[2]), Math.max(current[3], box[3])]
        : box);
    };
    const walk = (element: StructElement): void => {
      for (const item of element.ContentItems) {
        if (!item.page || (this.only && item.page !== this.only)) continue;
        if (measure && !measure(item.page)) { add(item.page); continue; }
        if (item.kind === 'mcid') {
          add(item.page, this.pageExtents(item.page, true).get(item.mcid));
        } else {
          const obj = this.doc.resolve(item.ref);
          const rect = isDict(obj) && isAnnotVisible(this.doc, obj)
            ? this.doc.resolve(obj.get('Rect')) : undefined;
          add(item.page, isArray(rect) && rect.length === 4 && rect.every(v => typeof v === 'number')
            ? rect as Rect : undefined);
        }
      }
      const page = element.Page;
      const bbox = element.LayoutAttributes?.bbox;
      if (page && bbox) add(page, bbox);
      for (const child of element.Children) {
        if (this.cropBounds && child.StandardType === 'Caption') continue;
        walk(child);
      }
    };
    walk(el);
    if (!extents.size && el.Page) add(el.Page);
    return extents;
  }

  private collectImages(el: StructElement, out: PlacedImage[]): void {
    for (const item of el.ContentItems) {
      if (item.kind !== 'mcid' || !item.page) continue;
      if (this.only && item.page !== this.only) continue; // another page's half of a split figure
      for (const s of this.pageImages(item.page).get(item.mcid) ?? []) out.push(s);
    }
    for (const child of el.Children) this.collectImages(child, out);
  }

  private collectExtent(el: StructElement, page: Page, add: (r: Rect) => void): void {
    for (const item of el.ContentItems) {
      if (item.kind !== 'mcid' || item.page !== page) continue;
      const r = this.pageExtents(page).get(item.mcid);
      if (r) add(r);
    }
    for (const child of el.Children) this.collectExtent(child, page, add);
  }

  private pageImages(page: Page): Map<number, PlacedImage[]> {
    let map = this.images.get(page);
    if (map) return map;
    const m = new Map<number, PlacedImage[]>();
    visitContent(this.doc, page, {
      image: (e) => {
        if (e.mcid === undefined || !e.stream) return;
        const placed: PlacedImage = {
          page, quad: e.quad, stream: e.stream, width: Math.abs(e.quad[2] - e.quad[0]), height: Math.abs(e.quad[3] - e.quad[1]),
        };
        const list = m.get(e.mcid);
        if (list) list.push(placed); else m.set(e.mcid, [placed]);
      },
    }, SHOWN);
    this.images.set(page, m);
    map = m;
    return map;
  }

  private pageExtents(page: Page, transformed = false): Map<number, Rect> {
    const cache = transformed ? this.transformedExtents : this.extents;
    const map = cache.get(page);
    if (map) return map;
    const m = new Map<number, Rect>();
    const grow = (mcid: number | undefined, x0: number, y0: number, x1: number, y1: number): void => {
      if (mcid === undefined) return;
      const lo: Rect = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
      const cur = m.get(mcid);
      m.set(mcid, cur
        ? [Math.min(cur[0], lo[0]), Math.min(cur[1], lo[1]), Math.max(cur[2], lo[2]), Math.max(cur[3], lo[3])]
        : lo);
    };
    visitPageBytes(this.doc, page, {
      glyph: (e) => grow(e.mcid, ...(transformed ? glyphBounds(e) : e.quad)),
      image: (e) => grow(e.mcid, e.quad[0], e.quad[1], e.quad[2], e.quad[3]),
      path: (e) => {
        const pad = this.cropBounds && e.stroke ? Math.max(0.25, e.lineWidth / 2) : 0;
        for (const [x, y, u, v] of e.segments)
          grow(e.mcid, Math.min(x, u) - pad, Math.min(y, v) - pad, Math.max(x, u) + pad, Math.max(y, v) + pad);
      },
    }, { ...SHOWN, pathControlHull: this.cropBounds }, contentStreamBytes(this.doc, page));
    cache.set(page, m);
    return m;
  }
}
