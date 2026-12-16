// A layer export asks which group owns a mark, independently of /D. Replay
// the source with visibility disabled so omitted text still moves the pen and
// an unmarked Form can contribute a selected group several levels down.
import { createHash } from 'node:crypto';
import type { Document } from './document.js';
import type { Page } from './page.js';
import { visitPageBytes } from './text.js';
import { serializeContentStream, type ContentOp } from './content.js';
import { refMatchesLayer, resolveDict } from './ocg.js';
import { referencedNames } from './resprune.js';
import { copyForSerialization } from './bytesource.js';
import { streamOf } from './pagecontent.js';
import { serializeValue } from './serialize.js';
import { isArray, isName, isStream, name, type PdfDict, type PdfObject, type PdfRef, type PdfStream } from './types.js';

type Allocate = (obj: PdfObject) => PdfRef;

const state = new Set([
  'cm', 'gs', 'w', 'J', 'j', 'M', 'd', 'ri', 'i',
  'rg', 'RG', 'g', 'G', 'k', 'K', 'cs', 'CS', 'sc', 'scn', 'SC', 'SCN',
  'BT', 'ET', 'Tc', 'Tw', 'Tz', 'TL', 'Tf', 'Tr', 'Ts', 'Tm', 'Td', 'TD', 'T*', 'BX', 'EX',
]);
const construction = new Set(['m', 'l', 'c', 'v', 'y', 're', 'h']);
const paint = new Set(['S', 's', 'f', 'F', 'f*', 'B', 'B*', 'b', 'b*', 'n']);
const show = new Set(['Tj', 'TJ', "'", '"']);

/** One page or one invocation of a Form. A shared Form may need both a full
 * and a filtered copy, depending on the marked content around each Do. */
class LayerScope {
  private readonly ops: ContentOp[] = [];
  private readonly xobjects: PdfDict = new Map();
  private readonly bindings = new Map<PdfObject, string>();
  private readonly frames: { selected: boolean; emitted: boolean }[] = [];
  private readonly path: ContentOp[] = [];
  private clip = false;
  private shift?: number[];
  private lastMark = 0;
  private readonly saves: number[] = [];

  constructor(
    private readonly doc: Document,
    readonly resources: PdfDict | undefined,
    private readonly target: PdfRef,
    private selected: boolean,
  ) {}

  includes(stream: PdfStream): boolean {
    return this.selected || refMatchesLayer(this.doc, stream.dict.get('OC'), this.target);
  }

  private mark(op: ContentOp): void {
    this.ops.push(op);
    this.lastMark = this.ops.length;
  }

  draw(key: string, value: PdfObject): void {
    // All Do operands are bound here. No names from discarded invocations
    // survive, even when the source resource dictionary was inherited.
    let bound = this.bindings.get(value);
    if (bound === undefined) {
      bound = key;
      let i = this.xobjects.size;
      while (this.xobjects.has(bound)) bound = 'LayerForm' + i++;
      this.xobjects.set(bound, value);
      this.bindings.set(value, bound);
    }
    this.mark({ operator: 'Do', operands: [name(bound)] });
  }

  /** The walk reports advances after observing the show operator. Its metrics
   * include spacing and vertical writing. A numeric TJ exposes no source text. */
  advance(em: number): void {
    if (this.shift) this.shift[0] -= em * 1000;
  }

  private omitText(op: ContentOp): void {
    if (op.operator === '"') {
      this.ops.push({ operator: 'Tw', operands: [op.operands[0]] }, { operator: 'Tc', operands: [op.operands[1]] });
    }
    if (op.operator === '"' || op.operator === "'") this.ops.push({ operator: 'T*', operands: [] });
    const array = op.operands[0];
    this.shift = [0];
    if (op.operator === 'TJ' && isArray(array))
      for (const item of array) if (typeof item === 'number') this.shift[0] += item;
    this.ops.push({ operator: 'TJ', operands: [this.shift] });
  }

  operator(op: ContentOp, imageRef: (stream: PdfStream) => PdfRef): void {
    this.shift = undefined;
    const { operator: code, operands: [tag, property] } = op;
    if (code === 'BMC' || code === 'BDC') {
      const oc = isName(tag) && tag.name === 'OC';
      const emitted = this.selected && !oc;
      this.frames.push({ selected: this.selected, emitted });
      if (emitted) this.ops.push(op);
      if (oc && code === 'BDC' && isName(property)) {
        const props = resolveDict(this.doc, this.resources?.get('Properties'));
        if (refMatchesLayer(this.doc, props?.get(property.name), this.target)) this.selected = true;
      }
    } else if (code === 'EMC') {
      const frame = this.frames.pop();
      if (frame) this.selected = frame.selected;
      if (frame?.emitted) this.ops.push(op);
    } else if (code === 'Do' && isName(tag)) {
      const ref = resolveDict(this.doc, this.resources?.get('XObject'))?.get(tag.name);
      const xo = this.doc.resolve(ref);
      if (!isStream(xo)) return;
      const subtype = this.doc.resolve(xo.dict.get('Subtype'));
      // The visitor enters Forms next, even outside the selected layer.
      if (!isName(subtype) || subtype.name !== 'Image' || !this.includes(xo)) return;
      this.draw(tag.name, xo.dict.has('OC') ? imageRef(xo) : ref!);
    } else if (code === 'q') {
      this.saves.push(this.ops.length);
      this.ops.push(op);
    } else if (code === 'Q') {
      // The restored state cannot affect later marks. Discard its resources
      // along with it when nothing in this group was selected.
      const start = this.saves.pop();
      if (start !== undefined && start >= this.lastMark) this.ops.length = start;
      else this.ops.push(op);
    } else if (construction.has(code) || code === 'W' || code === 'W*') {
      this.path.push(op);
      if (code === 'W' || code === 'W*') this.clip = true;
    } else if (paint.has(code)) {
      // W takes effect at the path end, even when its paint is excluded.
      const draw = this.selected && code !== 'n';
      if (draw || this.clip) {
        for (const part of this.path) this.ops.push(part);
        if (draw) this.mark(op);
        else this.ops.push({ operator: 'n', operands: [] });
      }
      this.clip = false;
      this.path.length = 0;
    } else if (show.has(code)) {
      if (this.selected) this.mark(op);
      else this.omitText(op);
    } else if (code === 'BI' || code === 'sh') {
      if (this.selected) this.mark(op);
    } else if (state.has(code) || this.selected) this.ops.push(op);
  }

  finish(): { raw: Uint8Array; resources: PdfDict } | undefined {
    if (!this.lastMark) return undefined;
    const resources: PdfDict = new Map();
    if (this.xobjects.size) resources.set('XObject', this.xobjects);
    const used = referencedNames(this.ops);
    // Images and shading dictionaries can name colour spaces indirectly.
    // DefaultRGB, DefaultGray and DefaultCMYK are implicit dependencies too.
    const spaces = this.resources?.get('ColorSpace');
    if (spaces !== undefined) resources.set('ColorSpace', spaces);
    for (const [category, names] of used) {
      if (category === 'XObject' || category === 'ColorSpace') continue;
      const source = resolveDict(this.doc, this.resources?.get(category));
      if (!source) continue;
      const kept: PdfDict = new Map();
      for (const key of names) if (source.has(key)) kept.set(key, source.get(key)!);
      if (kept.size) resources.set(category, kept);
    }
    return { raw: serializeContentStream(this.ops), resources };
  }
}

/** Build only the selected page content and its rendering dependencies. The
 * caller owns a private allocation space with the source numbers still valid. */
export function layerPage(doc: Document, page: Page, target: PdfRef, alloc: Allocate): PdfDict {
  const images = new Map<PdfStream, PdfRef>();
  const imageRef = (stream: PdfStream): PdfRef => {
    let ref = images.get(stream);
    if (!ref) {
      const dict = new Map(stream.dict);
      dict.delete('OC');
      ref = alloc(copyForSerialization(stream, dict));
      images.set(stream, ref);
    }
    return ref;
  };
  const forms = new Map<string, PdfRef>();
  let scope = new LayerScope(doc, page.Resources, target, false);
  visitPageBytes(doc, page, {
    glyph: g => scope.advance(g.advance),
    enterForm(key, form) {
      const parent = scope;
      const resources = resolveDict(doc, form.dict.get('Resources')) ?? parent.resources;
      scope = new LayerScope(doc, resources, target, parent.includes(form));
      return () => {
        const child = scope.finish();
        scope = parent;
        if (!child) return;
        const dict = new Map(form.dict);
        for (const k of ['OC', 'Filter', 'DecodeParms', 'Length', 'DL', 'StructParents']) dict.delete(k);
        dict.set('Resources', child.resources);
        // Inherited resources and text advances can vary by invocation.
        // Share only after both the dictionary and the operators are known.
        const digest = createHash('sha256').update(serializeValue(dict)).update(child.raw).digest('hex');
        let ref = forms.get(digest);
        if (!ref) {
          ref = alloc({ kind: 'stream', dict, raw: child.raw });
          forms.set(digest, ref);
        }
        parent.draw(key, ref);
      };
    },
  }, { auditFormDepth: true, observeOperator: op => scope.operator(op, imageRef) }, [page.Contents]);

  const result = scope.finish();
  const leaf = new Map<string, PdfObject>([
    ['Type', name('Page')], ['MediaBox', page.MediaBox], ['CropBox', page.CropBox],
    ['Rotate', page.Rotate], ['Resources', result?.resources ?? new Map()],
  ]);
  for (const key of ['BleedBox', 'TrimBox', 'ArtBox', 'UserUnit', 'Group']) {
    const value = page.Dict.get(key);
    if (value !== undefined) leaf.set(key, value);
  }
  if (result) leaf.set('Contents', alloc(streamOf(result.raw)));
  return leaf;
}
