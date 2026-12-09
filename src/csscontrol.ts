/** Opt-in AcroForm controls for the HTML flow importer. */
import type { HtmlControl } from './cssbox.js';
import type { FlowElement, PlaceContext } from './flowelement.js';
import { Annotation } from './annotation.js';
import type { FieldStyle } from './fieldstyle.js';

type Doc = PlaceContext['doc'];

/** Separate import calls and repeated HTML names must not replace a field. */
export function htmlFieldNames(): (doc: Doc, base: string) => string {
  const byDoc = new WeakMap<Doc, Set<string>>();
  return (doc, base) => {
    let names = byDoc.get(doc);
    if (names === undefined) {
      names = new Set(doc.Form.Fields.map((field) => field.FullName.split('.')[0]));
      byDoc.set(doc, names);
    }
    let name = base;
    for (let i = 2; names.has(name); i++) name = `${base}_${i}`;
    names.add(name);
    return name;
  };
}

export function widgetElement(
  control: HtmlControl, height: number, style: FieldStyle, nextName: ReturnType<typeof htmlFieldNames>,
): FlowElement {
  const element: FlowElement = {
    measure: (ctx) => ({ usedHeight: ctx.width > 0 ? height : 0, fits: height <= ctx.availHeight + 1e-8 }),
    place(ctx) {
      if (ctx.width <= 0 || height > ctx.availHeight + 1e-8)
        return { usedHeight: 0, drew: false, remainder: element };
      if (height <= 0) return { usedHeight: 0, drew: false, remainder: null };
      const rect: [number, number, number, number] = [ctx.x, ctx.top - height, ctx.x + ctx.width, ctx.top];
      const init = { ...style, rect, name: nextName(ctx.doc, control.name),
        readOnly: control.readOnly, required: control.required };
      const field = control.kind === 'checkbox'
        ? ctx.page.AddCheckbox({ ...init, checked: control.checked })
        : ctx.page.AddTextField({ ...init, value: control.value, multiline: control.kind === 'textarea' });
      if (ctx.structParent) {
        const tag = ctx.structParent.Append('Form', { alt: control.label });
        tag.AddAnnotation(new Annotation(ctx.doc, field.Widgets[0]));
      }
      return { usedHeight: height, drew: true, remainder: null };
    },
  };
  return element;
}
