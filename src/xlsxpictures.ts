import { PdfParseError, rethrowLimit, UnsupportedFeatureError } from './errors.js';
import { sniffImageFormat } from './imageembed.js';
import type { LoadLimits } from './loadlimits.js';
import type { OpcPackage } from './opcread.js';
import { OFFICE_REL } from './xlsxdrawing.js';
import { DRAWING, heldPart, isRole, MAIN, parsePart, XDR } from './xlsxparts.js';
import { nsAttr, nsChild, nsChildren, type NsElement } from './xmlns.js';

/** Cell indices are zero-based. Offsets and extents are in PDF points. */
export interface SheetPoint { row: number; column: number; dx: number; dy: number }
export interface SheetPicture { from: SheetPoint; to?: SheetPoint; width?: number; height?: number; bytes: Uint8Array }

const EMU_PER_POINT = 12700;
const mediaByPackage = new WeakMap<OpcPackage, Map<string, Uint8Array>>();

function relatedPart(pkg: OpcPackage, source: string, id: string | undefined, role: string): string {
  const rel = id ? pkg.relationship(source, id) : undefined;
  if (rel?.external) throw new UnsupportedFeatureError(`external ${role} relationship ${id}`);
  if (rel && !isRole(rel, role)) throw new PdfParseError(`expected ${role} relationship for ${id}`);
  return heldPart(pkg, rel, `${role} ${id ?? '(no ID)'}`);
}

function mediaBytes(pkg: OpcPackage, part: string): Uint8Array {
  let cache = mediaByPackage.get(pkg);
  if (!cache) { cache = new Map(); mediaByPackage.set(pkg, cache); }
  // OPC names compare case-insensitively on ASCII alone.
  const key = part.replace(/[A-Z]/g, c => c.toLowerCase());
  const prior = cache.get(key);
  if (prior) return prior;
  const type = pkg.contentType(part)?.toLowerCase();
  if (type !== 'image/png' && type !== 'image/jpeg')
    throw new UnsupportedFeatureError(`unsupported picture content type ${type ?? '(missing)'} in ${part}`);
  const bytes = pkg.read(part);
  if ('image/' + sniffImageFormat(bytes) !== type)
    throw new PdfParseError(`picture data does not match ${type} in ${part}`);
  cache.set(key, bytes);
  return bytes;
}

function integer(text: string | undefined): number {
  const value = text?.trim();
  if (!value || !/^[+-]?\d+$/.test(value) || !Number.isSafeInteger(Number(value)))
    throw new PdfParseError('invalid drawing anchor coordinate');
  return Number(value);
}

function marker(anchor: NsElement, local: string): SheetPoint {
  const el = nsChild(anchor, XDR, local);
  const value = (name: string) => integer(nsChild(el, XDR, name)?.text);
  const row = value('row'), column = value('col');
  if (row < 0 || column < 0 || row >= 1048576 || column >= 16384)
    throw new PdfParseError('drawing anchor outside worksheet');
  return { row, column, dx: value('colOff') / EMU_PER_POINT, dy: value('rowOff') / EMU_PER_POINT };
}

function placement(anchor: NsElement): Omit<SheetPicture, 'bytes'> {
  if (anchor.local === 'twoCellAnchor') return { from: marker(anchor, 'from'), to: marker(anchor, 'to') };
  const pos = nsChild(anchor, XDR, 'pos');
  const coordinate = (el: NsElement | undefined, key: string) => integer(nsAttr(el, '', key)) / EMU_PER_POINT;
  const from = anchor.local === 'oneCellAnchor' ? marker(anchor, 'from')
    : { row: 0, column: 0, dx: coordinate(pos, 'x'), dy: coordinate(pos, 'y') };
  const ext = nsChild(anchor, XDR, 'ext');
  const width = coordinate(ext, 'cx'), height = coordinate(ext, 'cy');
  if (width <= 0 || height <= 0) throw new PdfParseError('empty drawing anchor extent');
  return { from, width, height };
}

function cropped(rect: NsElement | undefined): boolean {
  return ['l', 'r', 't', 'b'].some(edge => Number((nsAttr(rect, '', edge) ?? '0').replace(/%$/, '')) !== 0);
}

function readAnchor(pkg: OpcPackage, part: string, anchor: NsElement): SheetPicture {
  if (anchor.ns !== XDR || !['absoluteAnchor', 'oneCellAnchor', 'twoCellAnchor'].includes(anchor.local))
    throw new UnsupportedFeatureError(`unsupported drawing element ${anchor.local}`);
  const pic = nsChild(anchor, XDR, 'pic');
  if (!pic) {
    const object = anchor.children.find(c => !['from', 'to', 'ext', 'pos', 'clientData'].includes(c.local));
    throw new UnsupportedFeatureError(`unsupported drawing object ${object?.local ?? '(missing)'}`);
  }
  const bounds = placement(anchor);
  const props = nsChild(pic, XDR, 'spPr');
  const transform = nsChild(props, DRAWING, 'xfrm');
  if (Number(nsAttr(transform, '', 'rot') ?? 0) !== 0) throw new UnsupportedFeatureError('rotated picture');
  if (['flipH', 'flipV'].some(key => ['1', 'true'].includes(nsAttr(transform, '', key) ?? '')))
    throw new UnsupportedFeatureError('flipped picture');
  if ((nsAttr(nsChild(props, DRAWING, 'prstGeom'), '', 'prst') ?? 'rect') !== 'rect' || nsChild(props, DRAWING, 'custGeom'))
    throw new UnsupportedFeatureError('nonrectangular picture');
  const fill = nsChild(pic, XDR, 'blipFill');
  if (cropped(nsChild(fill, DRAWING, 'srcRect')) || cropped(nsChild(nsChild(fill, DRAWING, 'stretch'), DRAWING, 'fillRect')))
    throw new UnsupportedFeatureError('cropped picture');
  if (nsChild(fill, DRAWING, 'tile')) throw new UnsupportedFeatureError('tiled picture');
  const blip = nsChild(fill, DRAWING, 'blip');
  const effect = blip?.children.find(c => c.ns === DRAWING && c.local !== 'extLst');
  if (effect) throw new UnsupportedFeatureError(`picture effect ${effect.local}`);
  const embed = nsAttr(blip, OFFICE_REL, 'embed');
  if (!embed && nsAttr(blip, OFFICE_REL, 'link')) throw new UnsupportedFeatureError('external linked picture');
  return { ...bounds, bytes: mediaBytes(pkg, relatedPart(pkg, part, embed, 'image')) };
}

function skip(error: unknown, skipped: string[]): void {
  if (!(error instanceof PdfParseError || error instanceof UnsupportedFeatureError)) throw error;
  skipped.push(error.message);
}

/** Preserve drawing order. A dangling part or an unsupported picture costs its
 * own placement. The package and XML readers enforce the caller's load limits. */
export function readXlsxPictures(pkg: OpcPackage, sheetPart: string, sheetRoot: NsElement, limits: LoadLimits):
    { pictures: SheetPicture[]; skipped: string[] } {
  const pictures: SheetPicture[] = [], skipped: string[] = [];
  for (const drawing of nsChildren(sheetRoot, MAIN, 'drawing')) {
    try {
      const part = relatedPart(pkg, sheetPart, nsAttr(drawing, OFFICE_REL, 'id'), 'drawing');
      const root = parsePart(pkg, part, limits);
      if (root.ns !== XDR || root.local !== 'wsDr') throw new PdfParseError(`expected worksheet drawing in ${part}`);
      for (const anchor of root.children) {
        if (anchor.ns === XDR && anchor.local === 'extLst') continue;
        limits.enforce('maxContainerItems', pictures.length + skipped.length + 1, 'worksheet drawing objects');
        try { pictures.push(readAnchor(pkg, part, anchor)); }
        catch (caught) { rethrowLimit(caught); skip(caught, skipped); }
      }
    } catch (caught) { rethrowLimit(caught); skip(caught, skipped); }
  }
  return { pictures, skipped };
}
