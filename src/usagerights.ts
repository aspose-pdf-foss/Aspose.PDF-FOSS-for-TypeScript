import type { Document } from './document.js';
import { isDict, isRef, type PdfDict } from './types.js';

export type UsageRight = 'UR' | 'UR3';

/** Plan the catalog edge only. Aliases of /Perms must retain the original
 * dictionary, including when a migration walks the rest of the graph. */
export function planUsageRights(doc: Document) {
  const permissions = doc.resolve(doc.catalog().get('Perms'));
  const keys: UsageRight[] = [];
  if (!isDict(permissions)) return { keys, remaining: undefined };
  const remaining = new Map(permissions);
  for (const key of ['UR', 'UR3'] as const) {
    if (remaining.delete(key)) keys.push(key);
  }
  return { keys, remaining };
}

export function applyUsageRights(doc: Document, plan = planUsageRights(doc)): void {
  const { keys, remaining } = plan;
  if (!keys.length || !remaining) return;
  const catalog = doc.catalog();
  if (!remaining.size) catalog.delete('Perms');
  else if (isRef(catalog.get('Perms'))) {
    catalog.set('Perms', doc.allocObject(remaining));
    return; // allocObject already marked the document modified.
  } else catalog.set('Perms', remaining);
  doc.markModified();
}
