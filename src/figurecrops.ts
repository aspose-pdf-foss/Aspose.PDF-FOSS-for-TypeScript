import type { Document } from './document.js';
import type { Page } from './page.js';
import type { PdfDict } from './types.js';
import type { StructElement } from './struct.js';
import type { OperationContext, OperationSteps } from './operation.js';
import { figureRegionSteps, type FigureRegion } from './figureregions.js';
import { pageRegionRenderer } from './raster.js';
import { baseMatrix } from './pagerender.js';
import { bounds, boxCorners } from './tableorient.js';
import { visitContent, type Rect } from './text.js';

export interface FigureCrop extends FigureRegion {
  png: Uint8Array;
  width: number;
  height: number;
}

export interface FigureCrops {
  byPage: Map<Page, FigureCrop[]>;
  byTag: Map<PdfDict, FigureCrop[]>;
  byCell: Map<PdfDict, FigureCrop[]>;
}

/** A box alone can describe text or an OBJR. Look for marked path
 *  segments or an unmarked path inside a declared box. The visitor also
 *  reports paths ended by n, including clip-only paths. These can currently
 *  trigger a crop without painted ink (zglu). */
function taggedPlotTest(doc: Document, page: Page) {
  const marked = new Set<number>();
  const unmarked: Rect[] = [];
  visitContent(doc, page, {
    path: path => {
      if (path.artifact || !path.segments.length) return;
      if (path.mcid !== undefined) { marked.add(path.mcid); return; }
      const box: Rect = [Infinity, Infinity, -Infinity, -Infinity];
      for (const [x, y, u, v] of path.segments) {
        box[0] = Math.min(box[0], x, u); box[1] = Math.min(box[1], y, v);
        box[2] = Math.max(box[2], x, u); box[3] = Math.max(box[3], y, v);
      }
      unmarked.push(box);
    },
  }, { skipHidden: true });
  const markedPlot = (tag: StructElement): boolean => tag.ContentItems.some(
    item => item.kind === 'mcid' && item.page === page && marked.has(item.mcid),
  ) || tag.Children.some(markedPlot);
  return (tag: StructElement, box: Rect) => markedPlot(tag)
    || (!!tag.LayoutAttributes?.bbox && unmarked.some(path => containsBox(box, path)));
}

function containsBox(outer: Rect, inner: Rect): boolean {
  return inner[0] >= outer[0] && inner[1] >= outer[1] && inner[2] <= outer[2] && inner[3] <= outer[3];
}

/** Keep the unrotated PDF box for label filtering. Use the displayed width
 *  and height for PNG resolution and document layout. Retain encoded crops
 *  across pages and render only the current page's regions. The renderer
 *  shares one scale-2 canvas per page. Outward pixel rounding can make the
 *  encoded dimensions slightly larger than twice the size in points. */
export function* figureCropSteps(doc: Document, pages: Page[], context: OperationContext): OperationSteps<FigureCrops> {
  const byPage = new Map<Page, FigureCrop[]>();
  const byTag = new Map<PdfDict, FigureCrop[]>();
  const byCell = new Map<PdfDict, FigureCrop[]>();
  let completed = 0;
  for (const step of figureRegionSteps(doc, pages)) {
    if ('elementsVisited' in step) {
      yield context.progress('figureTags', step.elementsVisited);
      continue;
    }
    const { page, regions } = step;
    if (regions.length) {
      const render = pageRegionRenderer(doc, page, 2);
      const isPlot = regions[0].tag ? taggedPlotTest(doc, page) : undefined;
      const matrix = baseMatrix(page, 'crop').matrix;
      const rendered: FigureCrop[] = [];
      for (const region of regions) {
        const { tag, bbox } = region;
        if (tag && isPlot && !isPlot(tag, bbox)) continue;
        const [x0, y0, x1, y1] = bounds(boxCorners(bbox, matrix));
        const size = { width: x1 - x0, height: y1 - y0 };
        const png = render(bbox, size);
        if (!png) continue;
        const crop = { ...region, png, ...size };
        rendered.push(crop);
        if (tag) {
          appendCrop(byTag, tag.Dict, crop);
          const seen = new Set<PdfDict>();
          for (let owner = tag.Parent; owner && !seen.has(owner.Dict); owner = owner.Parent) {
            if (owner.StandardType === 'TD' || owner.StandardType === 'TH') {
              appendCrop(byCell, owner.Dict, crop);
              break;
            }
            seen.add(owner.Dict);
          }
        }
      }
      if (rendered.length) byPage.set(page, rendered);
    }
    yield context.progress('figures', ++completed, pages.length, page.Number);
  }
  return { byPage, byTag, byCell };
}

function appendCrop(map: Map<PdfDict, FigureCrop[]>, key: PdfDict, crop: FigureCrop): void {
  const list = map.get(key);
  if (list) list.push(crop); else map.set(key, [crop]);
}

/** A cropped label can share a line or an MCID with prose outside its plot.
 * Test individual glyphs before grouping them into editable runs. */
export function insideFigure(box: Rect, crops: readonly FigureCrop[]): boolean {
  return crops.some(({ bbox }) => containsBox(bbox, box));
}
