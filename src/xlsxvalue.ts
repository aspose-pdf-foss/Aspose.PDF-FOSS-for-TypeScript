import type { XlsxCell } from './xlsxpackage.js';

/** Serial for the workbook's date system. Handle timezone-free Excel civil
 * dates and UTC timestamps without consulting the host's local timezone. */
export function xlsxDateSerial(text: string, date1904: boolean): number | undefined {
  const iso = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(\.\d+)?Z?)?$/.exec(text);
  if (!iso || iso[1] < '1900-01-01') return undefined;
  const day = Date.parse(iso[1] + 'T00:00:00Z');
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== iso[1]) return undefined;
  const hour = Number(iso[2] ?? 0), minute = Number(iso[3] ?? 0), second = Number(iso[4] ?? 0);
  if (hour >= 24 || minute >= 60 || second >= 60) return undefined;
  const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 31);
  const days = (day - epoch) / 86400000 + Number(!date1904 && iso[1] >= '1900-03-01');
  return days + (hour * 3600 + minute * 60 + second + Number(iso[5] ?? 0)) / 86400;
}

/** Match complete, locale-independent literals. Unrecognized text goes to
 * the inline-string writer unchanged, including formula-like prefixes. */
export function inferXlsxValue(text: string): Exclude<XlsxCell, null> {
  if (/^true$/i.test(text)) return true;
  if (/^false$/i.test(text)) return false;

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const serial = xlsxDateSerial(text, false);
    return serial === undefined ? text : { value: serial, numberFormat: 'yyyy-mm-dd' };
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
