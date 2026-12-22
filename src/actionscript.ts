import type { PdfAction } from './actions.js';
import type { OutlineDest, PageDest } from './outline.js';

/** Inert viewer script text or a diagnostic with no partial script.
 *  A page assignment cannot represent the supplied destination view. */
export type ActionScriptResult =
  | { status: 'formatted'; script: string; warning?: 'view-omitted' }
  | { status: 'unsupported'; reason: 'invalid-input' | 'invalid-page' | 'field-selection' |
      'unsupported-format' | 'unsupported-action' };

function invalid(): ActionScriptResult {
  return { status: 'unsupported', reason: 'invalid-input' };
}

// JSON quotes string data, including control characters and lone surrogates.
// Older viewer engines also treat U+2028 and U+2029 as source line breaks.
function quote(text: string): string {
  return JSON.stringify(text).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function pageScript({ page, view }: PageDest): ActionScriptResult {
  if (!Number.isSafeInteger(page) || page < 1) return { status: 'unsupported', reason: 'invalid-page' };
  const script = `this.pageNum = ${page - 1};`;
  return view === undefined ? { status: 'formatted', script }
    : { status: 'formatted', script, warning: 'view-omitted' };
}

/** Format an action or local destination as Acrobat-style JavaScript text.
 *  No document is consulted, no action is installed and no text is executed.
 *  A bare `{ name }` targets a destination. A `'named'` action requests a
 *  viewer menu command. Page numbers start at 1 and become zero-based.
 *  Check `warning` for an omitted view and `reason` on unsupported input.
 *  Raw scripts and field-filtered submissions are unsupported. Quoting
 *  prevents string delimiters from breaking the output. It does not check URLs. */
export function formatActionScript(action: PdfAction | OutlineDest): ActionScriptResult {
  if (!action || typeof action !== 'object') return invalid();
  if (!('type' in action)) {
    if ('page' in action) return 'name' in action ? invalid() : pageScript(action);
    const { name } = action;
    if (typeof name !== 'string' || !name) return invalid();
    return { status: 'formatted', script: `this.gotoNamedDest(${quote(name)});` };
  }
  switch (action.type) {
    case 'goto': return pageScript(action);
    case 'uri': {
      const { uri } = action;
      if (typeof uri !== 'string' || !uri) return invalid();
      return { status: 'formatted', script: `app.launchURL(${quote(uri)}, true);` };
    }
    case 'named': {
      const { name } = action;
      if (typeof name !== 'string' || !name) return invalid();
      return { status: 'formatted', script: `app.execMenuItem(${quote(name)});` };
    }
    case 'submit': {
      const { url, fields, exclude, format = 'fdf' } = action;
      if (typeof url !== 'string' || !url) return invalid();
      // Dropping a filter could submit data the caller explicitly excluded.
      if (fields !== undefined || (exclude !== undefined && exclude !== false))
        return { status: 'unsupported', reason: 'field-selection' };
      if (format !== 'fdf' && format !== 'html' && format !== 'xfdf' && format !== 'pdf')
        return { status: 'unsupported', reason: 'unsupported-format' };
      return { status: 'formatted', script: `this.submitForm({cURL: ${quote(url)}, cSubmitAs: "${format.toUpperCase()}"});` };
    }
    default: return { status: 'unsupported', reason: 'unsupported-action' };
  }
}
