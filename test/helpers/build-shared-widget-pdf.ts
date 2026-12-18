import { Document } from '../../src/document.js';
import { name, ref, type PdfDict, type PdfObject } from '../../src/types.js';
import { buildFormPdf } from './build-form-pdf.js';

/** Replace object 6's merged widget by two indirect kids without /P or
 *  appearances, as in a template relying on viewer regeneration. */
export function buildSharedWidgetPdf(): Uint8Array {
  const doc = Document.Open(buildFormPdf());
  const field = doc.getObject(6) as PdfDict;
  for (const key of ['Type', 'Subtype', 'Rect']) field.delete(key);
  const pages = [doc.Pages[0], doc.AddPage().page];
  const kids = pages.map((page, i) => {
    const widget = doc.allocObject(new Map<string, PdfObject>([
      ['Subtype', name('Widget')], ['Parent', ref(6)], ['Rect', [20, 200, 190, 230]],
    ]));
    const annots = i === 0 ? page.Dict.get('Annots') as PdfObject[] : [];
    annots[0] = widget;
    page.Dict.set('Annots', doc.allocObject(annots));
    return widget;
  });
  field.set('Kids', doc.allocObject(kids));
  return doc.Save();
}
