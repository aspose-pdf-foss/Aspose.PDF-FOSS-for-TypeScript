import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';
import type { Document } from './document.js';
import { UnsupportedFeatureError } from './errors.js';
import { mergedXfaFieldName } from './formcopy.js';
import type { XfaMasterNames } from './xfamergemasters.js';
import { buildXfaPlan, placesXfaBody } from './xfaconvert.js';
import { facePicker } from './xfafont.js';
import type { ChromeOp } from './xfachrome.js';

function conflict(input: string, reason: string): never {
  throw new UnsupportedFeatureError(`XFA merge ${input}: ${reason}`);
}

/** Reuse the converter's read-only pagination, including master instances,
 * text measurement and dataset-driven repetitions. Copying the XML alone
 * cannot tell whether moving a source body changed an automatic page break. */
function layout(doc: Document, label: string) {
  const areas: Array<{ index: number; name?: string }> = [];
  const plan = buildXfaPlan(doc, {}, (laid, masters) => {
    for (const page of laid.pages) areas.push({ index: page.pageArea, name: masters?.pageAreas[page.pageArea]?.name });
    const refusal = laid.refused.values().next();
    if (!refusal.done) conflict(label, refusal.value);
  });
  const skipped = plan.report.skipped[0];
  if (skipped) conflict(label, (skipped.name ? skipped.name + ': ' : '') + skipped.reason);
  if (!areas.length) conflict(label, 'the pageSet produced no independently renderable pages');
  if (plan.newPages && !placesXfaBody(plan)) conflict(label, 'the body cannot replace the dynamic placeholder pages');
  // An equal typeface name and advance can still select a different glyph
  // program in the merged document. Resolve the runs as the painter will.
  const pick = facePicker(doc);
  const digests = new Map<Uint8Array, string>();
  const renderedFonts = new Map<ChromeOp[], string[]>();
  function fonts(ops: ChromeOp[]) {
    const cached = renderedFonts.get(ops);
    if (cached) return cached;
    const ids: string[] = [];
    for (const op of ops) {
      if (op.kind !== 'text') continue;
      const font = pick(op.style, op.text);
      if ('reason' in font) conflict(label, font.reason);
      if ('std14' in font.source) { ids.push(font.source.std14); continue; }
      const bytes = font.source.sfnt.raw;
      let id = digests.get(bytes);
      if (!id) { id = createHash('sha256').update(bytes).digest('hex'); digests.set(bytes, id); }
      ids.push(id);
    }
    renderedFonts.set(ops, ids);
    return ids;
  }
  function paint(index: number) {
    if (!plan.chrome) return undefined;
    const page = plan.chrome.pages[index];
    if (!page) return undefined;
    const master = plan.chrome.masters.get(page.pageArea);
    return [page.ops, fonts(page.ops), master, master && fonts(master.ops)];
  }
  return { plan, areas, paint };
}

/** Check the private completed document before either merge entry point can
 * return it or publish its bytes. Offset each source's page numbers once. */
export function verifyMergedXfaLayout(docs: readonly Document[], merged: Document,
  roots: readonly ReadonlyMap<string, string>[], masters: readonly (XfaMasterNames | undefined)[]): void {
  const sources = docs.map((doc, i) => layout(doc, 'input ' + (i + 1)));
  const output = layout(merged, 'output pageSet');
  const fields = new Map(output.plan.entries.map(field => [field.name, field]));
  const groups = new Map(output.plan.groups.map(group => [group.name, group]));
  if (fields.size !== output.plan.entries.length || groups.size !== output.plan.groups.length)
    conflict('output pageSet', 'multiple XFA fields have the same instance name');
  let offset = 0;
  for (const [i, source] of sources.entries()) {
    const label = 'input ' + (i + 1);
    const master = masters[i];
    if (!master) conflict(label, 'missing pageSet');
    for (const [j, area] of source.areas.entries()) {
      if (output.areas[offset + j]?.name !== master.orderedAreas[area.index]
        || !isDeepStrictEqual(source.plan.newPages?.[j], output.plan.newPages?.[offset + j])
        || !isDeepStrictEqual(source.paint(j), output.paint(offset + j)))
        conflict(label, `page ${j + 1} changed master, dimensions or painted content`);
    }
    for (const field of source.plan.entries) {
      const name = mergedXfaFieldName(field.name, roots[i], master);
      const expected = { ...field, name };
      if (field.page !== undefined) expected.page = offset + field.page;
      if (field.pieces) expected.pieces = field.pieces.map(p => ({ ...p, page: offset + p.page }));
      if (!name || !isDeepStrictEqual(expected, fields.get(name))) conflict(label, `changed field ${field.name}`);
      fields.delete(name);
    }
    for (const group of source.plan.groups) {
      const name = mergedXfaFieldName(group.name, roots[i], master);
      const options = group.options.map(option => ({ ...option, page: offset + option.page }));
      if (!name || !isDeepStrictEqual({ ...group, name, options }, groups.get(name)))
        conflict(label, `changed radio group ${group.name}`);
      groups.delete(name);
    }
    offset += source.areas.length;
  }
  if (output.areas.length !== offset || fields.size || groups.size)
    conflict('output pageSet', 'composition introduced extra pages or fields');
}
