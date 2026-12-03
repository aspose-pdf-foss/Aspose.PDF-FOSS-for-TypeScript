import type { LoadLimits } from './loadlimits.js';
import type { OpcPackage } from './opcread.js';
import type { BorderInfo, CellTextOptions } from './tableauthor.js';
import { std14Substitute } from './fontsubstrules.js';
import { nsAttr, nsChild, nsChildren, type NsElement } from './xmlns.js';
import { MAIN, heldPart, isRole, readRoot } from './xlsxparts.js';

type NumberFormat = (value: number, date1904: boolean) => string;

export interface XlsxCellStyle {
  text: CellTextOptions;
  wrapText?: boolean;
  formatNumber?: NumberFormat;
}

const attr = (node: NsElement | undefined, key: string) => nsAttr(node, '', key);
const child = (node: NsElement | undefined, key: string) => nsChild(node, MAIN, key);
const disabled = (value: string | undefined) => value === '0' || value === 'false';

function rgb(node: NsElement | undefined): CellTextOptions['color'] {
  const hex = attr(node, 'rgb');
  if (!hex || !/^(?:[\da-f]{2})?[\da-f]{6}$/i.test(hex)) return undefined;
  const n = parseInt(hex.slice(-6), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function fontStyle(node: NsElement): CellTextOptions {
  const value = (key: string) => attr(child(node, key), 'val');
  const enabled = (key: string) => !!child(node, key) && !disabled(value(key));
  const name = value('name') ?? '';
  let family = 'Helvetica';
  if (/times|cambria|georgia|garamond/i.test(name) || value('family') === '1') family = 'Times';
  else if (/courier|consolas|mono/i.test(name) || value('family') === '3') family = 'Courier';
  const text: CellTextOptions = { font: std14Substitute(family, { bold: enabled('b'), italic: enabled('i') }) };
  const size = Number(value('sz'));
  if (size > 0 && size <= 409) text.fontSize = size;
  const color = rgb(child(node, 'color'));
  if (color) text.color = color;
  if (enabled('u') && value('u') !== 'none') text.underline = true;
  if (enabled('strike')) text.strikethrough = true;
  return text;
}

function fillColor(node: NsElement): CellTextOptions['background'] {
  const pattern = child(node, 'patternFill');
  return attr(pattern, 'patternType') === 'solid' ? rgb(child(pattern, 'fgColor')) : undefined;
}

/** Table cells have one stroke for their selected sides. Use the first
 * supported edge's weight and colour if a workbook mixes strokes. */
function cellBorder(node: NsElement): BorderInfo | undefined {
  const sides: Partial<Record<'top' | 'right' | 'bottom' | 'left', boolean>> = {};
  let border: BorderInfo | undefined;
  const widths: Record<string, number> = { hair: 0.25, thin: 0.75, medium: 1.5, thick: 2.25 };
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    const edge = child(node, side);
    const style = attr(edge, 'style') ?? '';
    if (!Object.hasOwn(widths, style)) continue;
    sides[side] = true;
    border ??= { width: widths[style], color: rgb(child(edge, 'color')) ?? [0, 0, 0], sides };
  }
  return border;
}

const builtIn: Readonly<Record<number, string>> = {
  1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%',
  14: 'm/d/yy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM',
  19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'm/d/yy h:mm',
  45: 'mm:ss',
};
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];

/** Excel's 1900 calendar includes the fictitious 29 February at serial 60.
 * The 1904 calendar starts at serial 0. UTC arithmetic avoids local DST. */
function dateFormat(code: string): NumberFormat | undefined {
  const pattern = code.toLowerCase();
  const tokens = pattern.match(/am\/pm|y+|m+|d+|h+|s+|[-/ :.,]+/g) ?? [];
  if (tokens.join('') !== pattern || !tokens.some(t => /^[ymdhs]/.test(t))) return;
  if (tokens.some(t => /^[a-z]/.test(t) && !/^(?:yyyy|yy|m{1,4}|d{1,2}|h{1,2}|s{1,2}|am\/pm)$/.test(t))) return;
  // An m after an hour or before seconds is a minute. Mark it once per
  // format, so the two occurrences in yyyy-mm-dd hh:mm remain distinct.
  const fields = tokens.map((t, i) => {
    if (!/^m{1,2}$/.test(t)) return t;
    const previous = tokens[i - 1] === ':' ? tokens[i - 2] : tokens[i - 1];
    const next = tokens[i + 1] === ':' ? tokens[i + 2] : tokens[i + 1];
    return previous?.startsWith('h') || next?.startsWith('s') ? t.toUpperCase() : t;
  });
  const twelveHour = fields.includes('am/pm');
  const hasClock = fields.some(t => /^[hMs]/.test(t));
  return (value, date1904) => {
    if (value < 0 || value > 2958466) return String(value);
    const seconds = hasClock ? Math.round(value * 86400) : Math.floor(value) * 86400;
    const serial = Math.floor(seconds / 86400);
    const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 31);
    const date = new Date(epoch + (serial - Number(!date1904 && serial >= 60)) * 86400000);
    const year = date.getUTCFullYear();
    if (year > 9999) return String(value);
    const month = !date1904 && serial === 0 ? 1 : date.getUTCMonth() + 1;
    let day = date.getUTCDate();
    if (!date1904 && serial === 0) day = 0;
    if (!date1904 && serial === 60) day = 29;
    const hour = Math.floor(seconds / 3600) % 24;
    const part = (n: number, t: string) => String(n).padStart(t.length, '0');
    return fields.map(t => {
      switch (t) {
        case 'yyyy': return String(year);
        case 'yy': return part(year % 100, t);
        case 'mmmm': return months[month - 1];
        case 'mmm': return months[month - 1].slice(0, 3);
        case 'm': case 'mm': return part(month, t);
        case 'd': case 'dd': return part(day, t);
        case 'h': case 'hh': return part(twelveHour ? hour % 12 || 12 : hour, t);
        case 'M': case 'MM': return part(Math.floor(seconds / 60) % 60, t);
        case 's': case 'ss': return part(seconds % 60, t);
        case 'am/pm': return hour < 12 ? 'AM' : 'PM';
        default: return t;
      }
    }).join('');
  };
}

/** Single-section decimal, grouped and percent formats, plus common date
 * patterns. Unrecognized codes use General. Keep native formatters local to
 * one workbook and share them between cells with the same format id. */
function numberFormat(code: string | undefined): NumberFormat | undefined {
  if (!code || code.length > 128) return;
  const numeric = /^(#,##)?(0{1,21})(?:\.(0{0,20})(#{0,20}))?(%)?$/.exec(code);
  if (!numeric) return dateFormat(code);
  const required = numeric[3]?.length ?? 0;
  const decimals = required + (numeric[4]?.length ?? 0);
  if (decimals > 20) return;
  const formatter = new Intl.NumberFormat('en-US', {
    style: numeric[5] ? 'percent' : 'decimal', useGrouping: !!numeric[1],
    minimumIntegerDigits: numeric[2].length, minimumFractionDigits: required, maximumFractionDigits: decimals,
  });
  return value => formatter.format(value);
}

export function readXlsxStyles(pkg: OpcPackage, workbookPart: string, limits: LoadLimits): XlsxCellStyle[] {
  const rel = pkg.relationships(workbookPart).find(r => isRole(r, 'styles'));
  if (!rel) return [];
  const root = readRoot(pkg, heldPart(pkg, rel, 'styles'), 'styleSheet', limits);
  const records = (group: string, item: string) => nsChildren(child(root, group), MAIN, item);
  const fonts = records('fonts', 'font').map(fontStyle);
  const fills = records('fills', 'fill').map(fillColor);
  const borders = records('borders', 'border').map(cellBorder);
  const formats = new Map<number, string>();
  const compiled = new Map<number, NumberFormat | undefined>();
  for (const fmt of records('numFmts', 'numFmt')) {
    const code = attr(fmt, 'formatCode');
    if (code !== undefined) formats.set(Number(attr(fmt, 'numFmtId')), code);
  }
  const parents = records('cellStyleXfs', 'xf');
  return records('cellXfs', 'xf').map(xf => {
    const parent = parents[Number(attr(xf, 'xfId'))];
    const index = (key: string, apply: string) => {
      const local = disabled(attr(xf, apply)) ? undefined : attr(xf, key);
      return Number(local ?? attr(parent, key) ?? 0);
    };
    const text: CellTextOptions = { ...fonts[index('fontId', 'applyFont')] };
    const background = fills[index('fillId', 'applyFill')];
    if (background) text.background = background;
    const border = borders[index('borderId', 'applyBorder')];
    if (border) text.border = border;
    const alignment = (disabled(attr(xf, 'applyAlignment')) ? undefined : child(xf, 'alignment')) ?? child(parent, 'alignment');
    const align = attr(alignment, 'horizontal');
    if (align === 'left' || align === 'center' || align === 'right') text.align = align;
    const valign = attr(alignment, 'vertical');
    if (valign === 'top' || valign === 'center' || valign === 'bottom') text.valign = valign;
    const id = index('numFmtId', 'applyNumberFormat');
    if (!compiled.has(id)) compiled.set(id, numberFormat(formats.get(id) ?? builtIn[id]));
    const wrapText = attr(alignment, 'wrapText');
    return { text, formatNumber: compiled.get(id), wrapText: wrapText === '1' || wrapText === 'true' };
  });
}

export function formatXlsxValue(value: string | number | boolean | null, style: XlsxCellStyle | undefined, date1904: boolean): string {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'string') return value;
  return style?.formatNumber?.(value, date1904) ?? String(value);
}
