/** Preserve an authored widget's affine placement when its /AP is rebuilt. */
import type { Document } from './document.js';
import { IDENTITY, placementMatrix, type Matrix, type Rect } from './text.js';
import { streamOf } from './pagecontent.js';
import { enc, serializeValue } from './serialize.js';
import { isArray, isDict, isStream, name, type PdfDict, type PdfObject } from './types.js';

const WIDGET_SOURCE = 'HtmlWidget';
export interface WidgetTransform { box: Rect; matrix: Matrix }

export function finiteArray(doc: Document, object: PdfObject | undefined, length: number): number[] | undefined {
  const resolved = doc.resolve(object);
  if (!isArray(resolved) || resolved.length !== length) return undefined;
  const values = resolved.map((n) => doc.resolve(n));
  return values.every((n) => typeof n === 'number' && Number.isFinite(n)) ? values as number[] : undefined;
}

/** An authored wrapper carries its original layout dimensions in /BBox and
 *  its affine placement in /Matrix. Its distinctive resource identifies it
 *  without page-local metadata or changes to the field's public dictionary. */
export function widgetTransform(doc: Document, widget: PdfDict): WidgetTransform | undefined {
  const ap = doc.resolve(widget.get('AP'));
  if (!isDict(ap)) return undefined;
  const normal = doc.resolve(ap.get('N'));
  const form = isDict(normal) ? doc.resolve(normal.values().next().value) : normal;
  if (!isStream(form)) return undefined;
  const resources = doc.resolve(form.dict.get('Resources'));
  const xobjects = isDict(resources) ? doc.resolve(resources.get('XObject')) : undefined;
  if (!isDict(xobjects) || xobjects.size !== 1 || !isStream(doc.resolve(xobjects.get(WIDGET_SOURCE)))) return undefined;
  const box = finiteArray(doc, form.dict.get('BBox'), 4) as Rect | undefined;
  const matrix = finiteArray(doc, form.dict.get('Matrix'), 6) as Matrix | undefined;
  return box && matrix && box[0] === 0 && box[1] === 0 && box[2] > 0 && box[3] > 0
    ? { box, matrix } : undefined;
}

export function wrapWidgetAppearance(doc: Document, object: PdfObject, transform: WidgetTransform): PdfObject {
  const form = doc.resolve(object);
  if (!isStream(form)) return object;
  const bbox = finiteArray(doc, form.dict.get('BBox'), 4);
  const fm = (finiteArray(doc, form.dict.get('Matrix'), 6) as Matrix | undefined) ?? IDENTITY;
  const place = bbox === undefined ? undefined : placementMatrix(bbox, fm, transform.box);
  if (place === undefined) return object;
  const wrapper = streamOf(enc(`q\n${place.map(serializeValue).join(' ')} cm\n/${WIDGET_SOURCE} Do\nQ\n`));
  wrapper.dict.set('Type', name('XObject'));
  wrapper.dict.set('Subtype', name('Form'));
  wrapper.dict.set('BBox', transform.box);
  wrapper.dict.set('Matrix', transform.matrix);
  wrapper.dict.set('Resources', new Map([['XObject', new Map([[WIDGET_SOURCE, object]])]]));
  return doc.allocObject(wrapper);
}
