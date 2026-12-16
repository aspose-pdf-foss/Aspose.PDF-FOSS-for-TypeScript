/** Bind the page-oriented subset of Aspose.Pdf generator XML. Each Page
 *  starts its own Flow so that overflow has the same geometry as its source.
 *  Resource caches stay in the draft. Only normalized generator pages are
 *  retained by the destination after the PDF pages have been appended. */
import type { Document } from './document.js';
import { PdfParseError, UnsupportedFeatureError } from './errors.js';
import { ImageElement, PageFormat, type Flow, type FlowTextRun } from './flow.js';
import type { FlowElement } from './flowelement.js';
import { std14Substitute } from './fontsubstrules.js';
import type { PageGraphics } from './graphics.js';
import { buildImageXObject, type BuiltImage } from './imageembed.js';
import { LoadLimits } from './loadlimits.js';
import type { AuthoringFont } from './stamp.js';
import { parseColor, type Rgb } from './svgstyle.js';
import { createTable, type BorderInfo } from './tableauthor.js';
import { buildSpanGrid } from './tablespan.js';
import { parseXml, writeXml, type XmlNode } from './xml.js';

/** Synchronous callbacks and load limits for a single Document.BindXml call. */
export interface BindXmlOptions {
  /** Synchronously transform a checked XML document into generator XML.
   *  The same XML limits apply before and after this callback. The caller
   *  controls the processor, stylesheet and any external access. */
  transform?: (xml: string) => string | Uint8Array;
  /** Resolve Image File against the caller's template location or asset map.
   *  The attribute is untrusted and passed verbatim. */
  resolveImage?: (file: string) => Uint8Array | undefined;
  /** Supply a font program for a face outside the built-in Standard 14. */
  resolveFont?: (name: string, style: { bold: boolean; italic: boolean }) => Uint8Array | undefined;
  /** Defaults to the destination document's load policy. */
  limits?: LoadLimits;
}

function invalid(message: string): never { throw new PdfParseError('BindXml: ' + message); }
function unsupported(message: string): never { throw new UnsupportedFeatureError('BindXml: ' + message); }

// Reject unknown layout instead of silently publishing a page with holes.
function check(n: XmlNode, attributes = '', children = '', text = false): void {
  const keys = attributes.split(' '), tags = children.split(' ');
  for (const key of n.attrs.keys()) {
    if (key === 'id' || key === 'Id' || key.startsWith('xmlns:')) continue;
    if (key === 'xmlns' && n.attrs.get(key) === 'Aspose.Pdf') continue;
    if (!keys.includes(key)) unsupported(n.name + ' attribute ' + key);
  }
  for (const child of n.children) if (!tags.includes(child.name)) unsupported(child.name + ' in ' + n.name);
  if (!text && n.text.trim()) invalid('unexpected text in ' + n.name);
}

function child(n: XmlNode, name: string): XmlNode | undefined {
  const matches = n.children.filter(c => c.name === name);
  if (matches.length > 1) invalid('duplicate ' + name);
  return matches[0];
}

function flag(n: XmlNode, key: string, fallback = false): boolean {
  const s = n.attrs.get(key)?.toLowerCase();
  if (s === undefined) return fallback;
  if (s === 'true' || s === 'false') return s === 'true';
  return invalid(key + ' must be true or false');
}

function count(n: XmlNode, key: string, fallback: number): number {
  const value = n.attrs.get(key)?.trim();
  if (value === undefined) return fallback;
  if (!/^\+?\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < fallback)
    invalid('invalid ' + key);
  return Number(value);
}

// The generator uses its own centimetre conversion, and treats px as pt.
const factors = new Map([['pt', 1], ['px', 1], ['in', 72], ['inch', 72], ['cm', 28.7], ['mm', 2.87]]);
function length(value: string, key: string, sign: 'positive' | 'nonnegative' | 'any' = 'positive'): number {
  const m = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*([a-z]*)$/i.exec(value.trim());
  const v = m ? Number(m[1]) * (factors.get(m[2].toLowerCase() || 'pt') ?? NaN) : NaN;
  if (!Number.isFinite(v) || sign === 'positive' && v <= 0 || sign === 'nonnegative' && v < 0)
    invalid('invalid ' + key + ' length');
  return v;
}

function size(n: XmlNode, key: string, fallback?: number): number {
  const v = n.attrs.get(key);
  return v === undefined && fallback !== undefined ? fallback : length(v ?? '', key);
}

function insets(n: XmlNode, name = 'Margin') {
  const m = child(n, name);
  if (m) check(m, 'Left Top Right Bottom');
  const side = (key: string) => m?.attrs.has(key) ? length(m.attrs.get(key)!, key, 'nonnegative') : undefined;
  return { left: side('Left'), top: side('Top'), right: side('Right'), bottom: side('Bottom') };
}

function color(n: XmlNode, key: string): Rgb | undefined {
  const v = n.attrs.get(key);
  if (v === undefined) return undefined;
  return parseColor(v) ?? invalid('invalid ' + key);
}

function alignment(n: XmlNode, key = 'HorizontalAlignment'): 'left' | 'center' | 'right' {
  switch (n.attrs.get(key)) {
    case undefined: case 'Left': case '1': return 'left';
    case 'Center': case '2': return 'center';
    case 'Right': case '3': return 'right';
    default: return unsupported(key + '=' + n.attrs.get(key));
  }
}

interface Style {
  name: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color?: Rgb;
  spacing?: number;
}

const initial: Style = { name: 'Helvetica', fontSize: 10, bold: false, italic: false, underline: false };

function style(n: XmlNode | undefined, base: Style): Style {
  if (!n) return base;
  check(n, 'Font FontSize ForegroundColor FontStyle Underline LineSpacing', n.name === 'TextState' ? 'TextSegment' : '');
  const bits = count(n, 'FontStyle', 0);
  if (bits > 3) unsupported('FontStyle ' + bits);
  return {
    name: n.attrs.get('Font') ?? base.name, fontSize: size(n, 'FontSize', base.fontSize),
    bold: base.bold || !!(bits & 1), italic: base.italic || !!(bits & 2),
    underline: flag(n, 'Underline', base.underline), color: color(n, 'ForegroundColor') ?? base.color,
    spacing: n.attrs.has('LineSpacing') ? length(n.attrs.get('LineSpacing')!, 'LineSpacing', 'nonnegative') : base.spacing,
  };
}

function element(name: string, attrs: Record<string, string> = {}, children: XmlNode[] = [], text = ''): XmlNode {
  return { name, attrs: new Map(Object.entries(attrs)), children, text, nodes: [] };
}

function hex(rgb: Rgb): string {
  return '#' + rgb.map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('');
}

// The .NET RoundTrip reader takes exactly one segment per wrapping state.
// Make the effective style explicit since the document defaults of different
// bindings can differ and the reader ignores page-level DefaultTextState.
function styleAttributes(s: Style): Record<string, string> {
  const attrs: Record<string, string> = { Font: s.name, FontSize: String(s.fontSize) };
  if (s.bold || s.italic) attrs.FontStyle = String(Number(s.bold) + 2 * Number(s.italic));
  if (s.underline) attrs.Underline = 'true';
  if (s.color) attrs.ForegroundColor = hex(s.color);
  if (s.spacing !== undefined) attrs.LineSpacing = String(s.spacing);
  return attrs;
}

// Drop parser-only state, including raw markup (which writeXml would replay
// ahead of the normalized children), comments and unused namespace bindings.
function retain(n: XmlNode): void {
  delete n.raw;
  n.nodes = [];
  for (const key of n.attrs.keys()) {
    if (key === 'xmlns' || key.startsWith('xmlns:')) n.attrs.delete(key);
    else if (key.endsWith('Color')) n.attrs.set(key, hex(color(n, key)!));
  }
  if (n.name !== 'TextSegment' && n.name !== 'Data') n.text = '';
  for (const c of n.children) retain(c);
}

class Binding {
  private readonly images = new Map<string, BuiltImage>();
  private readonly fonts = new Map<string, AuthoringFont>();
  private readonly headings: number[] = [];
  private bytes = 0;
  private slots = 0;

  constructor(
    private readonly doc: Document, private readonly options: BindXmlOptions,
    private readonly roundTrip: boolean,
  ) {}

  private resource(size: number): void {
    this.doc.loadLimits.enforce('maxDecodedStreamBytes', size, 'BindXml resource');
    this.doc.loadLimits.enforce('maxTotalDecodedBytes', this.bytes += size, 'BindXml resources');
  }

  private face(s: Style): AuthoringFont {
    const { name, bold, italic } = s;
    const standard = std14Substitute(name, s);
    if (standard) {
      // Preserve explicit face suffixes when an inner span adds another flag.
      return std14Substitute(standard.split('-')[0], {
        bold: bold || standard.includes('Bold'), italic: italic || /Italic|Oblique/.test(standard),
      }) ?? standard;
    }
    const key = JSON.stringify([name, bold, italic]);
    const cached = this.fonts.get(key);
    if (cached) return cached;
    const bytes = this.options.resolveFont?.(name, { bold, italic });
    if (!bytes) unsupported('unresolved font ' + name);
    this.resource(bytes.length);
    const font = this.doc.AddFont(bytes);
    this.fonts.set(key, font);
    return font;
  }

  private fragment(n: XmlNode, base: Style) {
    check(n, 'Text HorizontalAlignment VerticalAlignment' + (n.name === 'Heading' ? ' Level IsAutoSequence' : ''),
      'TextState TextSegment Margin', true);
    if ((n.attrs.get('VerticalAlignment') ?? 'Top') !== 'Top') unsupported('fragment VerticalAlignment');
    let block = base;
    for (const c of n.children) if (c.name === 'TextState' && !c.children.length) block = style(c, block);
    const runs: FlowTextRun[] = [];
    const states = [element('TextState', styleAttributes(block))];
    const level = n.name === 'Heading' ? count(n, 'Level', 1) : undefined;
    if (level && level > 6) unsupported('heading levels above 6');
    let prefix = '';
    if (level && flag(n, 'IsAutoSequence')) {
      // Counters restart per bind. Freeze the number so combining templates
      // does not continue an earlier binding's sequence or number it twice.
      this.headings.length = level;
      this.headings[level - 1] = (this.headings[level - 1] ?? 0) + 1;
      prefix = this.headings.filter(Boolean).join('.') + '   ';
      n.attrs.delete('IsAutoSequence');
    }
    const add = (value: string, s: Style) => {
      const text = prefix + (this.roundTrip ? value : value.replaceAll('#$NL', '\n'));
      prefix = '';
      runs.push({ text, font: this.face(s), fontSize: s.fontSize, color: s.color, underline: s.underline });
      states.push(element('TextState', styleAttributes(s), [element('TextSegment', {}, [], text)]));
    };
    const segment = (c: XmlNode, parent: Style) => {
      check(c, '', 'TextState', true);
      const state = child(c, 'TextState');
      if (state?.children.length) invalid('nested TextSegment');
      add(c.text, style(state, parent));
    };
    for (const c of n.children) {
      if (c.name === 'TextSegment') segment(c, block);
      if (c.name === 'TextState' && c.children.length) {
        const wrapped = style(c, block);
        for (const inner of c.children) segment(inner, wrapped);
      }
    }
    // SaveXml records the original constructor argument alongside its segments.
    if (!runs.length) add(n.attrs.get('Text') ?? n.text.trim(), block);
    else if (n.text.trim()) invalid('mixed fragment text and segments');
    const margin = insets(n);
    n.attrs.delete('Text');
    n.children = [...n.children.filter(c => c.name === 'Margin'), ...states];
    return { runs, block, margin, level };
  }

  private text(flow: Flow, n: XmlNode, base: Style): void {
    const { runs, block, margin, level } = this.fragment(n, base);
    const opts = {
      fontSize: block.fontSize, align: alignment(n), indent: { left: margin.left, right: margin.right },
      leading: block.spacing === undefined ? undefined : block.fontSize + block.spacing,
      spaceBefore: margin.top, spaceAfter: margin.bottom,
    };
    if (level) flow.AddHeading(level, runs, opts);
    else flow.AddParagraph(runs, opts);
  }

  private image(n: XmlNode): FlowElement {
    check(n, 'File FixWidth FixHeight HorizontalAlignment', 'Data Margin');
    const file = n.attrs.get('File'), data = child(n, 'Data');
    if (file !== undefined && data || !file && !data) invalid('Image requires either File or Data');
    let built = file ? this.images.get(file) : undefined;
    if (!built) {
      let bytes: Uint8Array;
      if (data) {
        check(data, '', '', true);
        const b64 = data.text.replace(/\s/g, '');
        if (!b64 || b64.length % 4 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(b64)) invalid('invalid image Data');
        this.resource(Buffer.byteLength(b64, 'base64'));
        bytes = Buffer.from(b64, 'base64');
      } else {
        bytes = this.options.resolveImage?.(file!) ?? unsupported('unresolved image ' + file);
        this.resource(bytes.length);
      }
      built = buildImageXObject(bytes, undefined, 0, this.doc.loadLimits);
      if (file) this.images.set(file, built);
    }
    const iw = built.stream.dict.get('Width') as number, ih = built.stream.dict.get('Height') as number;
    this.doc.loadLimits.enforce('maxImagePixels', iw * ih, 'BindXml image');
    const height = n.attrs.has('FixHeight') ? size(n, 'FixHeight') : undefined;
    const width = size(n, 'FixWidth', height === undefined ? iw : height * iw / ih);
    const m = insets(n);
    if (m.left || m.right) unsupported('horizontal Image margins');
    return new ImageElement(built, width, height, alignment(n), undefined, m.top ?? 0, m.bottom ?? 0);
  }

  private table(flow: Flow, n: XmlNode, base: Style): void {
    check(n, 'ColumnWidths RepeatingRowsCount Alignment BackgroundColor',
      'DefaultCellPadding DefaultCellTextState Border DefaultCellBorder Row');
    if (alignment(n, 'Alignment') !== 'left') unsupported('non-left table alignment');
    const defaults = style(child(n, 'DefaultCellTextState'), base);
    const table = createTable({
      fontSize: defaults.fontSize, padding: insets(n, 'DefaultCellPadding'),
      outerBorder: border(n, 'Border'), border: border(n, 'DefaultCellBorder'), background: color(n, 'BackgroundColor'),
    });
    const rows = n.children.filter(c => c.name === 'Row');
    const repeat = count(n, 'RepeatingRowsCount', 0);
    if (!rows.length || repeat > rows.length) invalid('invalid table row count');
    table.setRepeatingRowsCount(repeat);
    for (const [r, row] of rows.entries()) {
      check(row, 'BackgroundColor MinRowHeight', 'Cell DefaultCellTextState');
      const rowStyle = style(child(row, 'DefaultCellTextState'), defaults);
      const target = table.addRow([], { background: color(row, 'BackgroundColor'), minHeight: size(row, 'MinRowHeight', 0) });
      for (const c of row.children) {
        if (c.name !== 'Cell') continue;
        check(c, 'RowSpan ColSpan Alignment VerticalAlignment BackgroundColor', 'TextFragment Margin Border DefaultCellTextState');
        const colSpan = count(c, 'ColSpan', 1), rowSpan = count(c, 'RowSpan', 1);
        // Charge the expanded grid BEFORE the builder walks each covered slot.
        this.doc.loadLimits.enforce('maxContainerItems', this.slots += rowSpan * colSpan, 'BindXml table slots');
        if (r + rowSpan > (r < repeat ? repeat : rows.length)) invalid('RowSpan crosses a table or header boundary');
        const cellStyle = style(child(c, 'DefaultCellTextState'), rowStyle);
        const runs: FlowTextRun[] = [];
        for (const f of c.children) if (f.name === 'TextFragment') {
          if (runs.length) runs.push({ text: '\n' });
          for (const run of this.fragment(f, cellStyle).runs) runs.push(run);
        }
        const valign = (c.attrs.get('VerticalAlignment') ?? 'Top').toLowerCase();
        if (valign !== 'top' && valign !== 'center' && valign !== 'bottom') invalid('invalid cell VerticalAlignment');
        target.addCell(runs.length ? runs : '', {
          colSpan, rowSpan, align: alignment(c, 'Alignment'), valign, fontSize: cellStyle.fontSize,
          padding: insets(c), border: border(c, 'Border'), background: color(c, 'BackgroundColor'),
        });
      }
    }
    const grid = buildSpanGrid(table.rows.map(row => row.cells), repeat);
    if (!grid.columnCount) invalid('empty table');
    const widths = n.attrs.get('ColumnWidths');
    if (widths !== undefined) {
      const parts = widths.trim().split(/\s+/);
      if (parts.length !== grid.columnCount) invalid('ColumnWidths does not match the table grid');
      const points = parts.map(v => length(v, 'ColumnWidths'));
      table.setColumnWidths(points.map(fixed => ({ fixed })));
      n.attrs.set('ColumnWidths', points.join(' '));
    }
    // Cell leading, even in an empty cell, depends on the inherited size.
    // The exported pages have no shared document-wide text defaults.
    const state = element('DefaultCellTextState', styleAttributes(defaults));
    n.children = [state, ...n.children.filter(c => c.name !== 'DefaultCellTextState')];
    flow.AddTable(table);
  }

  page(page: XmlNode, defaults: PageSettings): void {
    check(page, '', 'PageInfo Heading TextFragment Image Table Graph');
    const s = settings(child(page, 'PageInfo'), defaults);
    const format = PageFormat.custom(s.width, s.height);
    const sheet = s.landscape ? format.landscape() : format;
    if (s.left + s.right >= sheet.width || s.top + s.bottom >= sheet.height) invalid('page margins leave no content area');
    const flow = this.doc.NewFlow({
      format: sheet, marginTop: s.top, marginBottom: s.bottom, marginLeft: s.left, marginRight: s.right,
      onPage: p => this.doc.loadLimits.enforce('maxContainerItems', p.Number, 'BindXml output pages'),
    });
    for (const n of page.children) {
      switch (n.name) {
        case 'Heading': case 'TextFragment': this.text(flow, n, s.text); break;
        case 'Table': this.table(flow, n, s.text); break;
        case 'Graph': flow.AddElements([graph(n)]); break;
        case 'Image': flow.AddElements([this.image(n)]); break;
      }
    }
    flow.Render();
    const margin = element('Margin', {
      Left: String(s.left), Right: String(s.right), Top: String(s.top), Bottom: String(s.bottom),
    });
    const info = element('PageInfo', { Width: String(sheet.width), Height: String(sheet.height) }, [margin]);
    page.children = [info, ...page.children.filter(c => c.name !== 'PageInfo')];
    retain(page);
  }
}

function border(n: XmlNode, key: string): BorderInfo | undefined {
  const b = child(n, key);
  if (!b) return undefined;
  check(b, '', 'All');
  const all = child(b, 'All');
  if (!all) return undefined;
  check(all, 'LineWidth Color');
  return { width: size(all, 'LineWidth', 1), color: color(all, 'Color') ?? [0, 0, 0] };
}

type Paint = (graphics: PageGraphics) => void;

function shape(n: XmlNode): Paint {
  const at = (key: string) => length(n.attrs.get(key) ?? '0', key, 'any');
  let path: Paint;
  if (n.name === 'Line') {
    check(n, 'PositionArray', 'GraphInfo');
    const coords = (n.attrs.get('PositionArray') ?? '').trim().split(/[\s,]+/);
    if (coords.length < 4 || coords.length % 2) invalid('Line needs at least two coordinate pairs');
    const points: [number, number][] = [];
    for (let i = 0; i < coords.length; i += 2)
      points.push([length(coords[i], 'x', 'any'), length(coords[i + 1], 'y', 'any')]);
    n.attrs.set('PositionArray', points.flat().join(' '));
    path = g => g.polyline(points);
  } else if (n.name === 'Circle') {
    check(n, 'PosX PosY Radius', 'GraphInfo');
    const x = at('PosX'), y = at('PosY'), radius = size(n, 'Radius');
    path = g => g.circle(x, y, radius);
  } else {
    check(n, 'Left Bottom Width Height', 'GraphInfo');
    const x = at('Left'), y = at('Bottom'), w = size(n, 'Width'), h = size(n, 'Height');
    path = n.name === 'Rectangle' ? g => g.rect(x, y, w, h) : g => g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2);
  }
  const info = child(n, 'GraphInfo');
  if (info) check(info, 'LineWidth Color FillColor');
  const stroke = info && color(info, 'Color'), fill = info && color(info, 'FillColor');
  const width = info ? size(info, 'LineWidth', 1) : 1;
  return g => {
    g.setLineWidth(width).setStrokeColor(stroke ?? [0, 0, 0]);
    if (fill) g.setFillColor(fill);
    path(g);
    if (!fill) g.stroke();
    else if (stroke) g.fillStroke();
    else g.fill();
  };
}

function graph(n: XmlNode): FlowElement {
  check(n, 'Width Height HorizontalAlignment', 'Margin Line Rectangle Circle Ellipse');
  const height = size(n, 'Height', 10), width = size(n, 'Width', 100), align = alignment(n);
  const shapes = n.children.filter(c => c.name !== 'Margin').map(shape);
  const m = insets(n);
  return {
    spaceBefore: m.top, spaceAfter: m.bottom,
    measure: ctx => height <= ctx.availHeight ? { fits: true, usedHeight: height } : { fits: false, usedHeight: 0 },
    place(ctx) {
      if (height > ctx.availHeight) return { usedHeight: 0, drew: false, remainder: this };
      const spare = ctx.width - width - (m.left ?? 0) - (m.right ?? 0);
      const x = ctx.x + (m.left ?? 0) + (align === 'right' ? spare : align === 'center' ? spare / 2 : 0);
      const g = ctx.page.Graphics().save().transform(1, 0, 0, 1, x, ctx.top - height);
      for (const paint of shapes) paint(g);
      g.restore().apply();
      return { usedHeight: height, drew: true, remainder: null };
    },
  };
}

interface PageSettings {
  width: number; height: number; landscape: boolean;
  left: number; right: number; top: number; bottom: number;
  text: Style;
}

function settings(n: XmlNode | undefined, base: PageSettings): PageSettings {
  if (!n) return base;
  check(n, 'Width Height IsLandscape', 'Margin DefaultTextState');
  const m = insets(n);
  return {
    width: size(n, 'Width', base.width), height: size(n, 'Height', base.height),
    landscape: flag(n, 'IsLandscape', base.landscape),
    left: m.left ?? base.left, right: m.right ?? base.right,
    top: m.top ?? base.top, bottom: m.bottom ?? base.bottom,
    text: style(child(n, 'DefaultTextState'), base.text),
  };
}

function xmlBytes(xml: string | Uint8Array, limits: LoadLimits): Uint8Array {
  if (xml instanceof Uint8Array) return xml;
  if (typeof xml !== 'string') throw new TypeError('BindXml: expected a string or UTF-8 bytes');
  limits.enforce('maxDecodedStreamBytes', Buffer.byteLength(xml), 'BindXml XML');
  return new TextEncoder().encode(xml);
}

export function drawLayoutXml(doc: Document, xml: string | Uint8Array, options: BindXmlOptions): XmlNode[] {
  const limits = doc.loadLimits;
  if (!(limits instanceof LoadLimits)) throw new TypeError('BindXml: limits must be LoadLimits');
  let bytes = xmlBytes(xml, limits);
  if (options.transform) {
    // Check source size, UTF-8, declarations and structure before caller code.
    parseXml(bytes, limits, { completeDocument: true });
    bytes = xmlBytes(options.transform(new TextDecoder().decode(bytes)), limits);
  }
  const root = parseXml(bytes, limits, { completeDocument: true, normalize: true, qnames: true });
  if (root.name !== 'Document') invalid('expected Document root');
  check(root, 'RoundTrip', 'PageInfo DocumentPageInfo Page');
  const info = child(root, 'PageInfo'), documentInfo = child(root, 'DocumentPageInfo');
  if (info && documentInfo) invalid('conflicting document page settings');
  const defaults = settings(documentInfo ?? info, {
    width: PageFormat.A4.width, height: PageFormat.A4.height, landscape: false,
    left: 90, right: 90, top: 72, bottom: 72, text: initial,
  });
  const binding = new Binding(doc, options, flag(root, 'RoundTrip'));
  const pages = root.children.filter(c => c.name === 'Page');
  if (!pages.length) invalid('expected at least one Page');
  for (const page of pages) binding.page(page, defaults);
  return pages;
}

export function saveLayoutXml(bindings: XmlNode[][]): Uint8Array {
  if (!bindings.length) throw new UnsupportedFeatureError('SaveXml: no retained BindXml template');
  const root = element('Document', { RoundTrip: 'true' }, bindings.flat());
  return new TextEncoder().encode(writeXml(root, { preserveWhitespace: true }));
}
