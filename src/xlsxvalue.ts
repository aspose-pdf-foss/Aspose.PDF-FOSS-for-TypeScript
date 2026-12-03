import type { XlsxCell } from './xlsxpackage.js';

/** Match complete, locale-independent literals. Unrecognized text goes to
 * the inline-string writer unchanged, including formula-like prefixes. */
export function inferXlsxValue(text: string): Exclude<XlsxCell, null> {
  if (/^true$/i.test(text)) return true;
  if (/^false$/i.test(text)) return false;

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    if (text < '1900-01-01') return text;
    const time = Date.parse(text + 'T00:00:00Z');
    // Some engines normalize 30 February into March. Compare the civil date.
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== text) return text;
    const days = (time - Date.UTC(1899, 11, 31)) / 86400000;
    // Excel reserves serial 60 for its fictitious 1900-02-29.
    return { value: days + Number(text >= '1900-03-01'), numberFormat: 'yyyy-mm-dd' };
  }

  const match = /^-?(0|[1-9]\d*)(?:\.(\d+))?(%)?$/.exec(text);
  if (!match) return text;
  const [, whole, fraction = '', percent] = match;
  // Excel represents at most 15 significant decimal digits. Limit the
  // displayed scale as well so formats stay bounded across the workbook.
  if (fraction.length > 15 || (whole + fraction).replace(/^0+/, '').length > 15) return text;
  // Shift the decimal exponent before converting to binary, so percentages
  // get one rounding step (e.g. 12.34% is stored as 0.1234).
  const value = Number(percent ? text.slice(0, -1) + 'e-2' : text);
  if (Object.is(value, -0)) return text;
  if (!percent && !fraction) return value;
  const decimals = fraction ? '.' + '0'.repeat(fraction.length) : '';
  return { value, numberFormat: '0' + decimals + (percent ?? '') };
}
