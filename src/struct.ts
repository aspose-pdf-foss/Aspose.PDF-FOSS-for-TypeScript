import type { Document } from './document.js';
import type { Page } from './page.js';
import {
  PdfObject, PdfDict, PdfRef, isDict, isRef, isName, isArray, isStream, isString, name,
} from './types.js';
import { decodePdfByteString, decodePdfText, encodePdfByteString, encodePdfText } from './metadata.js';
import { visitContent, assembleLines, runFromGlyph, scriptByGlyph, type GlyphEvent, type Run, type Rect } from './text.js';
import { glyphBounds } from './tableorient.js';
import type { Annotation } from './annotation.js';
import {
  ElemOpts, createElement, kArray, allocContentMcid, tagAnnotation, markContentRegion,
  retagContentItems, type StructRetagResult,
} from './structwrite.js';
import {
  TableAttributes, ListAttributes, LayoutAttributes,
  readTable, writeTable, readList, writeList, readLayout, writeLayout,
} from './structattr.js';
import { STANDARD_STRUCTURE_TYPES, resolveRole, checkStructType } from './structtype.js';
import { lookupNumberTree } from './numbertree.js';
import { removeElement, type StructRemoveResult } from './structremove.js';
import { moveElement, reorderChildren, type StructContainer } from './structmove.js';
import { ensureNamespace, namespaceUriOf, namespacesOf } from './structns.js';

export type { StructRemoveResult } from './structremove.js';
export type { StructContainer } from './structmove.js';

// Re-exported so `structpreserve.ts`'s import path stays put. The local import
// above is separate and required: `export … from` creates no local binding,
// and `ElementFor` / `ElementForObject` call it directly.
export { lookupNumberTree } from './numbertree.js';

// Re-exported so `index.ts` and every existing import path stay put. The local
// import above is separate and required: `export … from` creates no local
// binding, and `IsStandardType` reads the set directly.
export { STANDARD_STRUCTURE_TYPES } from './structtype.js';
export { PDF17_NS, PDF20_NS, MATHML_NS } from './structns.js';
export type { StructRetagResult } from './structwrite.js';

/** A marked-content reference owned by a structure element. */
export type ContentItem =
  | { kind: 'mcid'; page: Page | undefined; mcid: number }
  | { kind: 'objr'; page: Page | undefined; ref: PdfRef };

/** A run of text contributed directly by a structure element, with the page it sits on. */
export interface StructTextNode {
  kind: 'text'; text: string; page: Page;
  /** True when the run's font declares itself bold / italic (see `fontStyleOf`).
   *  Absent rather than false. One MCID may yield SEVERAL of these — see
   *  `styledRuns`. */
  bold?: boolean; italic?: boolean;
  /** Sub/superscript, absent rather than false. Unlike the emphasis flags this
   *  is NOT derivable from this run's own glyphs: it is measured against the
   *  LINE, so it comes from a per-page pass (`scriptByGlyph`) rather than from
   *  the font. `docmodel.ts` reads it without knowing the difference, since
   *  `docText` already spreads whatever style bag it is handed. */
  script?: 'sub' | 'super';
}

/** A structure element's direct kid: a child element or a run of its own text. */
export type StructNode = StructElement | StructTextNode;

/** Does this subtree contain content belonging to the requested page? */
export function structOnPage(el: StructElement, page: Page): boolean {
  // A path-only MCR has a page even though Nodes emits no text run for it.
  if (el.StandardType === 'Figure' && el.ContentItems.some(item => item.page === page)) return true;
  const nodes = el.Nodes;
  if (!nodes.length) return el.Page === page;
  return nodes.some(n => n instanceof StructElement ? structOnPage(n, page) : n.page === page);
}

/** A /K entry as `Nodes` sees it, before its text is resolved. */
interface TextItem { kind: 'text'; page: Page; glyphs: GlyphEvent[] }
interface ElemItem { kind: 'elem'; el: StructElement }
type NodeItem = TextItem | ElemItem;

/** Normalize a struct element's /K into an array of entries. /K may be a single
 *  item (int / dict / ref), an array, or absent. */
function kids(doc: Document, dict: PdfDict): PdfObject[] {
  const k = dict.get('K'); // keep refs un-resolved so we can build child elems
  if (k === undefined) return [];
  const resolved = doc.resolve(k);
  if (isArray(resolved)) return resolved;
  return [k];
}

/** @internal Page-content consumers cannot match a Form's /Stm reference
 * against a page MCID: each stream uses a separate integer namespace. */
export function elementContentItems(doc: Document, element: StructElement, pageMcidsOnly = false): ContentItem[] {
  const out: ContentItem[] = [];
  const ownPage = element.Page;
  for (const k of kids(doc, element.Dict)) {
    const r = doc.resolve(k);
    if (typeof r === 'number') {
      out.push({ kind: 'mcid', page: ownPage, mcid: r });
      continue;
    }
    if (!isDict(r)) continue;
    const type = doc.resolve(r.get('Type'));
    if (!isName(type) || (type.name !== 'MCR' && type.name !== 'OBJR')) continue;
    const pg = r.get('Pg');
    const page = isRef(pg) ? doc.pageForRef(pg) : ownPage;
    if (type.name === 'MCR') {
      if (pageMcidsOnly && r.get('Stm') != null) continue;
      const mcid = doc.resolve(r.get('MCID'));
      if (typeof mcid === 'number') out.push({ kind: 'mcid', page, mcid });
    } else if (type.name === 'OBJR') {
      const obj = r.get('Obj');
      if (isRef(obj)) out.push({ kind: 'objr', page, ref: obj });
    }
  }
  return out;
}

/** True when a resolved /K entry is itself a structure element (has /S). */
function isStructElem(doc: Document, o: PdfObject): boolean {
  const d = doc.resolve(o);
  return isDict(d) && d.has('S');
}

/** A node in the structure tree: a live handle over its real /StructElem dict. */
export class StructElement {
  /** How deep this handle was reached from where the walk started: 1 for an
   *  element obtained from the root, a lookup or `Parent`, one more for each
   *  descent through `Children`, `Nodes`, `GetText` or `GetBBox`. */
  readonly Depth: number;

  constructor(
    private readonly doc: Document,
    /** The live structure-element dict. */
    readonly Dict: PdfDict,
    /** This element's indirect ref, when it has one. */
    readonly Ref: PdfRef | undefined,
    /** The owning structure tree root (for RoleMap resolution). */
    readonly Root: StructTreeRoot,
    /** The handle this one was descended from, when it was. */
    private readonly lineage?: StructElement,
  ) {
    this.Depth = lineage ? lineage.Depth + 1 : 1;
  }

  /** A child handle for `d`, or undefined when `d` is this element or one of
   *  the elements it was descended through (`ibzo.6`).
   *
   *  **Invariant:** every descent in this class goes through here, which is what
   *  bounds EVERY structure walker at once — validation, table extraction, the
   *  Markdown/HTML/DOCX/EPUB model, `GetText` — rather than each keeping its own
   *  counter. Each element is its own flat object, so the COS grammar sees no
   *  depth; before this, a deep tree ended in a `RangeError`, and where a caller
   *  caught that, in an export that silently came back empty.
   *
   *  **Invariant:** a CYCLE is damage, not depth. A `/K` naming an ancestor is a
   *  broken file; the back edge is dropped and the walk goes on, where reading it
   *  as a depth limit would misdescribe the file. The lineage check is O(depth)
   *  per child, and depth is bounded by the same policy. */
  private child(d: PdfDict, k: PdfObject): StructElement | undefined {
    for (let e: StructElement | undefined = this; e; e = e.lineage) if (e.Dict === d) return undefined;
    this.doc.loadLimits.enforce('maxNestingDepth', this.Depth + 1, 'structure tree');
    return new StructElement(this.doc, d, isRef(k) ? k : undefined, this.Root, this);
  }

  /** The raw structure type (/S), e.g. 'P', 'H1', or a custom role name. */
  get Type(): string {
    const s = this.doc.resolve(this.Dict.get('S'));
    return isName(s) ? s.name : '';
  }

  /** The structure type resolved through the RoleMap chain to a standard type. */
  get StandardType(): string {
    return this.Root.ResolveRole(this.Type);
  }

  /** Whether StandardType is a known PDF 1.7 standard structure type.
   *
   *  **Note this stays the PDF 1.7 question** even for an element in the PDF
   *  2.0 namespace: it is what the accessor has always meant, and redefining it
   *  is how part-1 behaviour moves silently. The namespace-aware question is
   *  `isStandardTypeIn` (structtype.ts), which the PDF/UA-2 validator asks. */
  get IsStandardType(): boolean {
    return STANDARD_STRUCTURE_TYPES.has(this.StandardType);
  }

  /** The standard structure namespace this element's type is drawn from
   *  (ISO 32000-2 14.8.6), or undefined when it states none — which means the
   *  PDF 1.7 namespace.
   *
   *  Note `/NS` is a REF to a namespace dictionary here, while INSIDE that
   *  dictionary `/NS` is the URI string; `structns.ts` owns both readings. */
  get Namespace(): string | undefined {
    return namespaceUriOf(this.doc, this.Dict);
  }

  /** Put this element's type in `uri`, declaring the namespace on the tree root
   *  when it is not declared yet. `undefined` removes /NS. */
  set Namespace(uri: string | undefined) {
    if (uri === undefined) {
      if (this.Dict.delete('NS')) this.doc.markModified();
      return;
    }
    this.Dict.set('NS', ensureNamespace(this.doc, this.Root.Dict, uri));
    this.doc.markModified();
  }

  /** The parent element, or undefined when the parent is the tree root. */
  get Parent(): StructElement | undefined {
    const pRef = this.Dict.get('P');
    const p = this.doc.resolve(pRef);
    if (!isDict(p) || !p.has('S')) return undefined; // root or missing
    return new StructElement(this.doc, p, isRef(pRef) ? pRef : undefined, this.Root);
  }

  /** Child elements only (integers, MCR, and OBJR content items excluded). */
  get Children(): StructElement[] {
    const out: StructElement[] = [];
    for (const k of kids(this.doc, this.Dict)) {
      if (!isStructElem(this.doc, k)) continue;
      const d = this.doc.resolve(k) as PdfDict;
      const c = this.child(d, k);
      if (c) out.push(c);
    }
    return out;
  }

  /** Title (/T). */
  get Title(): string | undefined { return textValue(this.doc, this.Dict.get('T')); }
  /** Alternate description (/Alt). */
  get Alt(): string | undefined { return textValue(this.doc, this.Dict.get('Alt')); }
  /** Replacement text (/ActualText). */
  get ActualText(): string | undefined { return textValue(this.doc, this.Dict.get('ActualText')); }
  /** Abbreviation expansion (/E). */
  get Expansion(): string | undefined { return textValue(this.doc, this.Dict.get('E')); }
  /** Element identifier (/ID). Setting it changes this dictionary only.
   *  Check any existing /IDTree separately after renaming an element. */
  get ID(): string | undefined {
    const id = this.doc.resolve(this.Dict.get('ID'));
    return isString(id) ? decodePdfByteString(id.bytes) : undefined;
  }

  /** The structure elements this one REFERENCES — the `/Ref` key
   *  (ISO 32000-2 14.7.5.4), an array of references to other structure
   *  elements. Empty when the element states none.
   *
   *  **Note the collision this name avoids, and it is a real hazard:**
   *  `StructElement.Ref` is this element's OWN object reference and has nothing
   *  to do with `/Ref`. The two are unrelated, and under the obvious plural
   *  `Refs` they would be one letter apart — so a `/Ref` rule reaching for
   *  `el.Ref` would get a `PdfRef | undefined` that type-checks in some
   *  positions. Read by the TOCI and FENote rules in `structvalidate.ts`. */
  get References(): PdfRef[] {
    const v = this.doc.resolve(this.Dict.get('Ref'));
    return isArray(v) ? v.filter(isRef) : [];
  }
  /** This element's own language (/Lang), if set. */
  get Lang(): string | undefined { return textValue(this.doc, this.Dict.get('Lang')); }

  /** Language resolved up the ancestor chain, then the document default. */
  get EffectiveLang(): string | undefined {
    let node: StructElement | undefined = this;
    while (node) {
      const l = node.Lang;
      if (l !== undefined) return l;
      node = node.Parent;
    }
    return this.doc.Lang;
  }

  /** Page referenced by /Pg here or on an ancestor. Children can have
   *  their own references. For example, a Table can have an undefined
   *  Page even when every cell resolves to a page. */
  get Page(): Page | undefined {
    let node: StructElement | undefined = this;
    while (node) {
      const pg = node.Dict.get('Pg');
      if (isRef(pg)) return this.doc.pageForRef(pg);
      node = node.Parent;
    }
    return undefined;
  }

  /** Raw attribute objects: /A (attribute dicts/streams) and /C (class names). */
  get Attributes(): { A: PdfObject[]; C: PdfObject[] } {
    const toArr = (v: PdfObject | undefined): PdfObject[] => {
      if (v === undefined) return [];
      const r = this.doc.resolve(v);
      return isArray(r) ? r : [v];
    };
    return { A: toArr(this.Dict.get('A')), C: toArr(this.Dict.get('C')) };
  }

  /** Direct references from /K integers, MCR dictionaries and OBJR
   *  dictionaries. Use the owning page or Form's /StructParents key
   *  with an MCID. An OBJR target has a singular /StructParent key. */
  get ContentItems(): ContentItem[] {
    return elementContentItems(this.doc, this);
  }

  /** This element's direct kids in /K (reading) order: child elements and its
   *  own text runs, interleaved as authored. OBJR kids are skipped — they carry
   *  no text, matching `GetText`. Unlike `Children` + `ContentItems`, this
   *  preserves the order between the two, which a renderer needs. */
  get Nodes(): StructNode[] {
    return this.nodesWithBounds();
  }

  /** @internal Logical XML needs the marked characters, including whitespace-only
   * runs, without layout or styling. Keep explicit /K order unless a mark
   * actually wraps another mark and needs splitting around inline children. */
  markedNodes(): (StructElement | string)[] {
    return this.readingItems('nested').map(item =>
      item.kind === 'elem' ? item.el : item.glyphs.map(g => g.text).join(''));
  }

  /** Resolve each content reference in the page or Form that owns its MCID. */
  private *nodeItems(ownPage = this.Page, pages?: ReadonlySet<Page>): Generator<NodeItem> {
    for (const k of kids(this.doc, this.Dict)) {
      const r = this.doc.resolve(k);
      if (typeof r === 'number') {
        if (ownPage && (!pages || pages.has(ownPage))) yield textItem(this.doc, ownPage, ownPage.Dict, r);
      } else if (isStructElem(this.doc, k)) {
        const el = this.child(r as PdfDict, k);
        if (el) yield { kind: 'elem', el };
      } else if (isDict(r)) {
        const type = this.doc.resolve(r.get('Type'));
        if (isName(type) && type.name === 'MCR') {
          const mcid = this.doc.resolve(r.get('MCID'));
          const pg = r.get('Pg');
          const page = isRef(pg) ? this.doc.pageForRef(pg) : ownPage;
          if (!page || typeof mcid !== 'number' || (pages && !pages.has(page))) continue;
          const stm = r.get('Stm');
          const stream = this.doc.resolve(stm);
          if (stm != null && !isStream(stream)) continue;
          yield textItem(this.doc, page, isStream(stream) ? stream.dict : page.Dict, mcid);
        }
        // OBJR: no text contribution.
      }
    }
  }

  /** A page mark around Do and a mark in the Form can refer to the same ink.
   * When both occur in one subtree the child emits that ink. A standalone
   * wrapper still reads the complete draw. */
  private readingItems(interleave: boolean | 'nested', only?: Page): NodeItem[] {
    const items = [...this.nodeItems(this.Page, only ? new Set([only]) : undefined)];
    if (items.length < 2) return items;
    if (interleave === 'nested') interleave = items.some(item =>
      item.kind === 'text' && mcidIndex(this.doc, item.page).wrappers.has(item.glyphs));
    const shared = (item: NodeItem): item is TextItem =>
      item.kind === 'text' && mcidIndex(this.doc, item.page).sharedGroups.has(item.glyphs);
    const groups = items.filter(shared);
    if (groups.length) {
      const pages = new Set(groups.map(item => item.page));
      const claimed = new Set<GlyphEvent>();
      const claimChild = (child: StructElement): void => {
        for (const item of child.nodeItems(child.Page, pages)) {
          if (item.kind === 'elem') claimChild(item.el);
          else if (shared(item)) for (const g of item.glyphs) claimed.add(g);
        }
      };
      for (const item of items) if (item.kind === 'elem') claimChild(item.el);
      for (const item of groups) {
        const remaining = item.glyphs.filter(g => !claimed.has(g));
        if (remaining.length !== item.glyphs.length) interleave = true;
        item.glyphs = remaining;
        for (const g of remaining) claimed.add(g);
      }
    }
    return interleave ? this.interleave(items) ?? items : items;
  }

  /** @internal Same nodes with optional source bounds for each emitted run. */
  nodesWithBounds(bounds?: WeakMap<StructTextNode, Rect>, include?: (glyph: GlyphEvent, page: Page) => boolean): StructNode[] {
    const out: StructNode[] = [];
    for (const it of this.readingItems(true)) {
      if (it.kind === 'elem') { out.push(it.el); continue; }
      // spacedText, not glyphsToText: an inline element's own run carries the
      // space that separates it from its neighbour — `(the docs )` inside a
      // /Link — and dropping it joins the words either side of the link.
      // One MCID may yield several nodes, one per style run.
      // Memoized per page, so asking per item costs nothing after the first.
      const idx = mcidIndex(this.doc, it.page);
      const glyphs = it.glyphs;
      out.push(...styledRuns(include ? glyphs.filter(g => include(g, it.page)) : glyphs, it.page, idx.script, bounds));
    }
    return out;
  }

  /** `Nodes` with each own-text run SPLIT around the child sequences nested
   *  inside it, or undefined when that cannot be done safely.
   *
   *  **Invariant:** a child element's marked content is commonly nested inside
   *  its parent's, so the parent's glyphs sit on BOTH sides of it in the content
   *  stream — a `/Link` in the middle of a paragraph is the everyday case.
   *  Grouping by MCID alone loses where the child sat, which emitted the whole
   *  paragraph and then appended the link, relocating it to the end of the
   *  sentence. The per-glyph content order recovers the split point.
   *
   *  Returns undefined — falling back to /K order — when any element child
   *  contributes no glyphs at all (a `/Figure` whose `/K` is an `/OBJR`, say).
   *  Such a child has no content position to sort by, and guessing one could
   *  reorder content rather than merely failing to split it. */
  private interleave(items: NodeItem[]): NodeItem[] | undefined {
    const texts = items.filter((i): i is TextItem => i.kind === 'text');
    const elems = items.filter((i): i is ElemItem => i.kind === 'elem');
    if (!texts.length || !elems.length) return undefined;

    // Every own-text run must be on one page, and every child must sit on it.
    const page = texts[0].page;
    if (texts.some((t) => t.page !== page)) return undefined;
    const idx = mcidIndex(this.doc, page);

    const starts: number[] = [];
    for (const e of elems) {
      const at = e.el.firstGlyphOrder(page, idx);
      if (at === undefined) return undefined;
      starts.push(at);
    }

    const out: NodeItem[] = [];
    const emit = (glyphs: GlyphEvent[]): void => {
      if (glyphs.length) out.push({ kind: 'text', page, glyphs });
    };

    // Walk own glyphs and children together in content order. Children keep
    // their /K order among themselves, which is the reading order the producer
    // declared; only the text is cut around them.
    const own: { g: GlyphEvent; at: number }[] = [];
    for (const t of texts) {
      for (const g of t.glyphs) own.push({ g, at: idx.order.get(g)! });
    }
    own.sort((a, b) => a.at - b.at);

    let cursor = 0;
    elems.forEach((e, i) => {
      const at = starts[i];
      const before: GlyphEvent[] = [];
      while (cursor < own.length && own[cursor].at < at) before.push(own[cursor++].g);
      emit(before);
      out.push(e);
    });
    emit(own.slice(cursor).map((o) => o.g));
    return out;
  }

  /** Content position of the first glyph anywhere in this subtree on the page. */
  private firstGlyphOrder(page: Page, idx: McidIndex): number | undefined {
    let best: number | undefined;
    for (const item of this.nodeItems(this.Page, new Set([page]))) {
      const first = item.kind === 'elem' ? item.el.firstGlyphOrder(page, idx)
        : idx.order.get(item.glyphs[0]);
      if (first !== undefined && (best === undefined || first < best)) best = first;
    }
    return best;
  }

  /** This element's text and its descendants', in /K (reading) order. */
  GetText(skip?: (e: StructElement) => boolean): string {
    return this.textForPage(undefined, skip);
  }

  /** @internal Marked content from the requested page, retaining reading order. */
  textForPage(only?: Page, skip?: (e: StructElement) => boolean, include?: (glyph: GlyphEvent, page: Page) => boolean): string {
    const parts: string[] = [];
    for (const item of this.readingItems(false, only)) {
      if (item.kind === 'elem') {
        if (!skip?.(item.el)) parts.push(item.el.textForPage(only, skip, include));
      } else {
        const glyphs = item.glyphs;
        parts.push(glyphsToText(include ? glyphs.filter(g => include(g, item.page)) : glyphs));
      }
    }
    return parts.filter((s) => s.length > 0).join('\n');
  }

  /** Union of the page-space quads of every glyph behind this element's marked
   *  content (recursing into descendant elements), or undefined when it
   *  contributes no glyphs. `page` defaults to this element's own /Pg page. */
  GetBBox(page?: Page): [number, number, number, number] | undefined {
    const glyphs: GlyphEvent[] = [];
    this.collectGlyphs(page ?? this.Page, glyphs);
    if (!glyphs.length) return undefined;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const g of glyphs) {
      x0 = Math.min(x0, g.quad[0]); y0 = Math.min(y0, g.quad[1]);
      x1 = Math.max(x1, g.quad[2]); y1 = Math.max(y1, g.quad[3]);
    }
    return [x0, y0, x1, y1];
  }

  private collectGlyphs(ownPage: Page | undefined, out: GlyphEvent[]): void {
    for (const item of this.nodeItems(ownPage)) {
      if (item.kind === 'elem') item.el.collectGlyphs(item.el.Page ?? ownPage, out);
      else for (const glyph of item.glyphs) out.push(glyph);
    }
  }

  /** Create a child structure element of `type` under this one; returns its handle. */
  Append(type: string, opts?: ElemOpts): StructElement {
    if (this.Ref === undefined) throw new Error('cannot append to an element with no ref');
    const k = kArray(this.doc, this.Dict);
    const { dict, ref: r } = createElement(this.doc, type, this.Root.RoleMap, this.Ref, k, opts, this.Root.Dict);
    return new StructElement(this.doc, dict, r, this.Root);
  }

  private setText(key: string, v: string | undefined): void {
    if (v === undefined) this.Dict.delete(key);
    else this.Dict.set(key, { kind: 'string', bytes: key === 'ID' ? encodePdfByteString(v) : encodePdfText(v) });
    this.doc.markModified();
  }

  set Alt(v: string | undefined) { this.setText('Alt', v); }
  set ActualText(v: string | undefined) { this.setText('ActualText', v); }
  set Lang(v: string | undefined) { this.setText('Lang', v); }
  set Title(v: string | undefined) { this.setText('T', v); }
  set Expansion(v: string | undefined) { this.setText('E', v); }
  set ID(v: string | undefined) { this.setText('ID', v); }

  /** Change /S and retag reachable marked sequences for this element.
   *  Inspect `retagged` and `unreachable`. Assigning Type discards this
   *  report. An unreachable sequence can retain its original tag.
   *  Check for repeated MCIDs across the page and Form streams first.
   *  These can cause unrelated sequences to change as well (6lm2).
   *
   *  @throws TypeError for an empty or non-string name.
   *  @throws RangeError unless the role resolves to a PDF 1.7 standard
   *  type. Register custom roles first with {@link StructTreeRoot.RegisterRole}.
   *  Unlike Append with an explicit namespace, this check can reject
   *  PDF 2.0 roles such as Aside (0gy6). */
  SetType(type: string): StructRetagResult {
    checkStructType(type, this.Root.RoleMap);
    this.Dict.set('S', name(type));
    this.doc.markModified();
    return retagContentItems(this.doc, this, type);
  }

  set Type(v: string) { this.SetType(v); }

  /** Detach this subtree, release parent-tree entries and unwrap reachable
   *  marked sequences. Drawings and annotations remain on the page.
   *  Inspect the counts and check for UntaggedContent warnings after saving.
   *  If a Form and its page reuse an MCID, removal can release the wrong
   *  parent slot and unwrap unrelated content (kx1i).
   *  Removing the same element again returns zeroes. */
  Remove(): StructRemoveResult {
    return removeElement(this.doc, this);
  }

  /** Move this element under another element or the root of the same tree.
   *  The zero-based index counts element children after excluding this one.
   *  Omit it to append. Both handles need indirect references.
   *  Check logical order with GetText. The drawing positions and the
   *  geometric order returned by Page.GetStructuredText stay unchanged.
   *
   *  Throws `RangeError` for a move into this element's own subtree, into a
   *  different structure tree, or at an out-of-range index, and `TypeError` for
   *  a non-integer index. Nothing is written when it throws. */
  MoveTo(parent: StructContainer, index?: number): void {
    moveElement(this.doc, this, parent, index);
  }

  /** Supply all direct child elements in the desired order, each once.
   *
   *  Content-item kids (MCIDs and OBJRs) keep their positions: only the
   *  elements permute, in the slots they already occupy. Throws `RangeError`
   *  otherwise, writing nothing. */
  ReorderChildren(order: StructElement[]): void {
    reorderChildren(this.doc, this, order);
  }

  /** Allocate the next MCID for `page` against this element and wire the
   *  /ParentTree + /K. Returns the MCID — emit `/<Type> << /MCID n >> BDC … EMC`
   *  around the marked content yourself (escape hatch for hand-built content). */
  NextMcid(page: Page): number {
    return allocContentMcid(this.doc, this, page);
  }

  /** Mark existing top-level glyphs and images intersecting a page-space
   *  rectangle, including hidden layers. Skips content inside Form XObjects.
   *  Each affected stream gets one MCID covering the first through last
   *  matching operations, including intervening content. Keep the range
   *  within one marked-content scope to avoid changing layer visibility.
   *  Returns the first MCID in stream order, or -1 for no hits. Inspect
   *  {@link ContentItems} for all the IDs. */
  MarkContent(page: Page, region: Rect): number {
    return markContentRegion(this.doc, this, page, region);
  }

  /** Tag an annotation (e.g. a Link) under this element via /StructParent + OBJR.
   *  The annotation must already be on its page. Use one owner per
   *  annotation to avoid a stale object key. Removing it drops the OBJR
   *  and prunes elements emptied by the removal. Flattening replaces a
   *  resolvable OBJR with marked content in the same position, preserving
   *  alternate text. Literal Form and Link tags become Figure and Span. */
  AddAnnotation(annotation: Annotation): void {
    tagAnnotation(this.doc, this, annotation);
  }

  /** Table attributes, or undefined without a Table owner. Direct fields
   *  take precedence over classes. Missing spans in this view default to 1. */
  get TableAttributes(): TableAttributes | undefined {
    return readTable(this.doc, this.Root, this.Dict);
  }

  /** Merge table attributes into this element's /A (a field set to undefined
   *  deletes that key). */
  SetTableAttributes(attrs: Partial<TableAttributes>): void {
    writeTable(this.doc, this.Dict, attrs);
  }

  /** List attributes from this element and its classes, or undefined.
   *  The PDF/UA-2 check can also inherit numbering from ancestor lists. */
  get ListAttributes(): ListAttributes | undefined {
    return readList(this.doc, this.Root, this.Dict);
  }

  /** Merge list attributes into this element's /A. */
  SetListAttributes(attrs: Partial<ListAttributes>): void {
    writeList(this.doc, this.Dict, attrs);
  }

  /** Interpreted /Layout attributes, or undefined when none. */
  get LayoutAttributes(): LayoutAttributes | undefined {
    return readLayout(this.doc, this.Root, this.Dict);
  }

  /** Merge layout attributes into /A. Setting a field to undefined removes
   *  the direct key and can reveal a class value. Page artwork stays intact. */
  SetLayoutAttributes(attrs: Partial<LayoutAttributes>): void {
    writeLayout(this.doc, this.Dict, attrs);
  }
}

/** The document's logical structure tree: a live handle over /StructTreeRoot. */
export class StructTreeRoot {
  /** Custom role -> mapped role name, from /RoleMap (values are name strings). */
  readonly RoleMap: Map<string, string>;
  /** Class name -> attribute object, from /ClassMap (raw, unresolved values). */
  readonly ClassMap: Map<string, PdfObject>;

  constructor(
    private readonly doc: Document,
    readonly Dict: PdfDict,
    readonly Ref: PdfRef | undefined,
  ) {
    this.RoleMap = new Map();
    const rm = doc.resolve(Dict.get('RoleMap'));
    if (isDict(rm)) {
      for (const [k, v] of rm) {
        const mapped = doc.resolve(v);
        if (isName(mapped)) this.RoleMap.set(k, mapped.name);
      }
    }
    this.ClassMap = new Map();
    const cm = doc.resolve(Dict.get('ClassMap'));
    if (isDict(cm)) for (const [k, v] of cm) this.ClassMap.set(k, v);
  }

  /** Follow the RoleMap chain from `role` to a standard structure type.
   *  Stops at the first standard type, at an unmapped name, or on a cycle. */
  ResolveRole(role: string): string {
    return resolveRole(role, this.RoleMap);
  }

  /** Every standard structure namespace the tree declares, in /Namespaces
   *  order. */
  get Namespaces(): readonly string[] {
    return namespacesOf(this.doc, this.Dict);
  }

  /** Declare `uri` in /Namespaces. Idempotent: a URI already declared reuses
   *  its existing dictionary, so two elements in one namespace point at one
   *  object — which is what ISO 14289-2 8.2.5.2-2 compares. */
  DeclareNamespace(uri: string): void {
    ensureNamespace(this.doc, this.Dict, uri);
  }

  /** The element for a page's marked content: ParentTree[structParentsKey] is
   *  an array indexed by MCID. */
  ElementFor(structParentsKey: number, mcid: number): StructElement | undefined {
    const pt = this.doc.resolve(this.Dict.get('ParentTree'));
    if (!isDict(pt)) return undefined;
    const v = this.doc.resolve(lookupNumberTree(this.doc, pt, structParentsKey));
    if (!isArray(v)) return undefined;
    const entryRef = v[mcid];
    const d = this.doc.resolve(entryRef);
    if (!isDict(d) || !d.has('S')) return undefined;
    return new StructElement(this.doc, d, isRef(entryRef) ? entryRef : undefined, this);
  }

  /** The element for an object (annotation / XObject) via its /StructParent key:
   *  ParentTree[structParentKey] is the element directly. A stale mapping
   *  can return a detached element or the owner of another annotation
   *  after a page copy (dhvu). Check the OBJR page and resolve its ref
   *  to the expected annotation dictionary in the same document. */
  ElementForObject(structParentKey: number): StructElement | undefined {
    const pt = this.doc.resolve(this.Dict.get('ParentTree'));
    if (!isDict(pt)) return undefined;
    const entryRef = lookupNumberTree(this.doc, pt, structParentKey);
    const d = this.doc.resolve(entryRef);
    if (!isDict(d) || !d.has('S')) return undefined;
    return new StructElement(this.doc, d, isRef(entryRef) ? entryRef : undefined, this);
  }

  /** Top-level structure elements (the tree's /K). */
  get Children(): StructElement[] {
    const out: StructElement[] = [];
    for (const k of kids(this.doc, this.Dict)) {
      if (!isStructElem(this.doc, k)) continue;
      const d = this.doc.resolve(k) as PdfDict;
      out.push(new StructElement(this.doc, d, isRef(k) ? k : undefined, this));
    }
    return out;
  }

  /** The whole tree's text, in reading order. */
  GetText(): string {
    return this.Children.map((c) => c.GetText()).filter((s) => s.length > 0).join('\n');
  }

  /** Create a top-level structure element of `type` and return its handle. */
  Append(type: string, opts?: ElemOpts): StructElement {
    if (this.Ref === undefined) throw new Error('StructTreeRoot has no ref');
    const k = kArray(this.doc, this.Dict);
    const { dict, ref: r } = createElement(this.doc, type, this.RoleMap, this.Ref, k, opts, this.Dict);
    return new StructElement(this.doc, dict, r, this);
  }

  /** Map a custom structure type `custom` to a standard type `standard` in the
   *  /RoleMap (writes the dict and updates the in-memory map). */
  RegisterRole(custom: string, standard: string): void {
    let rm = this.doc.resolve(this.Dict.get('RoleMap'));
    if (!isDict(rm)) { rm = new Map<string, PdfObject>(); this.Dict.set('RoleMap', rm); }
    (rm as PdfDict).set(custom, name(standard));
    this.RoleMap.set(custom, standard);
    this.doc.markModified();
  }
}

/** Per page: each stream's MCID groups, and the content-order index of their
 *  glyphs. The indices are what let `Nodes` split a parent's run around a child
 *  sequence nested inside it — the MCID grouping alone cannot say where the
 *  child sat, only that both exist. Built in ONE walk, since a second
 *  `visitContent` per page would double the cost of every structure read. */
interface McidIndex {
  revision: number;
  byOwner: Map<PdfDict, Map<number, GlyphEvent[]>>;
  sharedGroups: Set<GlyphEvent[]>;
  /** Marks that enclosed a second MCID in the same stream. */
  wrappers: Set<GlyphEvent[]>;
  order: Map<GlyphEvent, number>;
  /** Each glyph's sub/superscript, for the glyphs that read as one.
   *
   *  Built from EVERY glyph the page draws, not just the MCID-bearing ones, and
   *  built here rather than in `styledRuns` because the classification needs the
   *  whole line and `styledRuns` sees one MCID. Free of an extra content walk:
   *  this index already makes one, and it is memoized per page. */
  script: Map<GlyphEvent, 'sub' | 'super'>;
}
const mcidCache = new WeakMap<Page, McidIndex>();

function mcidIndex(doc: Document, page: Page): McidIndex {
  const cached = mcidCache.get(page);
  const revision = doc.tableEditRevision;
  if (cached?.revision === revision) return cached;
  const byOwner: McidIndex['byOwner'] = new Map();
  const inherited: McidIndex['byOwner'] = new Map();
  const sharedGroups = new Set<GlyphEvent[]>();
  const wrappers = new Set<GlyphEvent[]>();
  const order = new Map<GlyphEvent, number>();
  const active = new Map<PdfDict, GlyphEvent[][]>();
  let namespace = page.Dict;
  const groupFor = (index: McidIndex['byOwner'], owner: PdfDict, mcid: number): GlyphEvent[] => {
    let groups = index.get(owner);
    if (!groups) index.set(owner, groups = new Map());
    let group = groups.get(mcid);
    if (!group) groups.set(mcid, group = []);
    return group;
  };
  // Every glyph in content order, MCID-bearing or not: the script rule measures
  // a run against its LINE, and a line is what a reader sees rather than what
  // the structure tree claims. Excluding untagged neighbours would give a
  // marker a different answer here than on an untagged page.
  const all: GlyphEvent[] = [];
  visitContent(doc, page, {
    enterForm(_name, stream) {
      const caller = namespace;
      if (stream.dict.has('StructParents')) namespace = stream.dict;
      return () => { namespace = caller; };
    },
    openProperties(_addr, properties, owner) {
      const mcid = doc.resolve(properties.get('MCID'));
      if (typeof mcid !== 'number') return () => {};
      const groups = [groupFor(byOwner, owner, mcid)];
      // Placed pages from CompareSideBySide carry page-owned MCIDs inside
      // Forms without /StructParents. Keep the explicit /Stm lookup too.
      if (owner !== namespace) groups.push(groupFor(inherited, namespace, mcid));
      // The innermost mark in each stream owns its ink. A mark around a Do
      // remains active in the caller while the Form establishes its own marks.
      const outer = active.get(owner);
      if (outer) for (const group of outer) wrappers.add(group);
      active.set(owner, groups);
      return () => {
        if (outer) active.set(owner, outer);
        else active.delete(owner);
      };
    },
    glyph: (e: GlyphEvent) => {
      all.push(e);
      if (!active.size || !e.text) return;
      order.set(e, all.length - 1);
      for (const groups of active.values()) {
        for (const glyphs of groups) {
          // Two nested Forms can both refer to the same inherited slot.
          if (glyphs.at(-1) !== e) glyphs.push(e);
          if (active.size > 1 || groups.length > 1) sharedGroups.add(glyphs);
        }
      }
    },
    // What the document SHOWS. `StructElement.Nodes` is the tagged half of
    // every export — HTML, Markdown, DOCX, EPUB — so without this a tagged
    // document keeps emitting text on a switched-off layer while an untagged one
    // does not. There is no opt-out here because `Nodes` is a GETTER and cannot
    // carry one; a caller wanting what the file CONTAINS reads `mapRegions` or
    // `searchText`, which can.
    //
    // The `scriptByGlyph` line rule below stays honest under it: the untagged
    // path now excludes the same glyphs, so a marker gets the same answer on
    // both — which is what that rule's "a line is a visual fact" means.
  }, { skipHidden: true });
  for (const [owner, groups] of inherited) {
    const direct = byOwner.get(owner);
    if (!direct) byOwner.set(owner, groups);
    else for (const [id, glyphs] of groups) if (!direct.has(id)) direct.set(id, glyphs);
  }
  const idx: McidIndex = { revision, byOwner, sharedGroups, wrappers, order, script: scriptByGlyph(all) };
  mcidCache.set(page, idx);
  return idx;
}

function textItem(doc: Document, page: Page, owner: PdfDict, mcid: number): TextItem {
  return { kind: 'text', page, glyphs: mcidIndex(doc, page).byOwner.get(owner)?.get(mcid) ?? [] };
}

/** A glyph run's text, keeping the leading and trailing spaces the run drew.
 *
 *  `assembleLines` lays glyphs out as lines and drops whitespace at a line's
 *  edges, which is right for a whole element and wrong for a FRAGMENT of one:
 *  the space before a nested link is the only thing separating it from the word
 *  before, so dropping it renders `See the docs here.` as `Seethe docshere.`.
 *  The raw glyph text is consulted only for those two edges — everything
 *  between still goes through the layout. */
function spacedText(glyphs: GlyphEvent[]): string {
  const text = glyphsToText(glyphs);
  if (!text) return text;
  const raw = glyphs.map((g) => g.text).join('');
  const lead = /^\s/.test(raw) && !/^\s/.test(text) ? ' ' : '';
  const tail = /\s$/.test(raw) && !/\s$/.test(text) ? ' ' : '';
  return `${lead}${text}${tail}`;
}

/** Split a glyph run into maximal pieces sharing a style, each still built by
 *  `spacedText`.
 *
 *  **Invariant:** the split is on the derived STYLE, not on the font object. A
 *  document that sets one face through two font objects, or alternates between
 *  two regular faces, must not fragment into a run per font — that multiplies
 *  runs downstream for no visible difference, and every new boundary is another
 *  edge whose separator space has to be got right.
 *
 *  **Invariant:** each piece goes through `spacedText`, so the leading and
 *  trailing spaces a run drew survive. `assembleLines` drops whitespace at a
 *  line's edges, which is right for a whole element and wrong for a fragment of
 *  one — the `(the docs )` case. Splitting a run in three is three more chances
 *  to lose those spaces.
 *
 *  **Invariant:** script joins the split key but does NOT come from the font.
 *  It is measured against the whole line, so it arrives already decided in
 *  `script` — this function only reads it. A footnote marker sharing its
 *  neighbours' face is the case that needs the extra key: nothing about the
 *  font changes across it, so on the emphasis key alone it would be swallowed
 *  into one run with the body text either side of it. */
function styledRuns(
  glyphs: GlyphEvent[], page: Page, script: Map<GlyphEvent, 'sub' | 'super'>,
  bounds?: WeakMap<StructTextNode, Rect>,
): StructTextNode[] {
  const out: StructTextNode[] = [];
  let start = 0;
  const emit = (from: number, to: number): void => {
    if (to <= from) return;
    const piece = glyphs.slice(from, to);
    const text = spacedText(piece);
    if (!text) return;
    const { bold, italic } = piece[0].font;
    const sc = script.get(piece[0]);
    const node: StructTextNode = {
      kind: 'text', text, page,
      ...(bold ? { bold: true } : {}), ...(italic ? { italic: true } : {}),
      ...(sc ? { script: sc } : {}),
    };
    if (bounds) {
      const box: Rect = [Infinity, Infinity, -Infinity, -Infinity];
      for (const glyph of piece) {
        const [x0, y0, x1, y1] = glyphBounds(glyph);
        box[0] = Math.min(box[0], x0);
        box[1] = Math.min(box[1], y0);
        box[2] = Math.max(box[2], x1);
        box[3] = Math.max(box[3], y1);
      }
      if (box.every(Number.isFinite)) bounds.set(node, box);
    }
    out.push(node);
  };
  for (let i = 1; i <= glyphs.length; i++) {
    const prev = glyphs[i - 1];
    const next = glyphs[i];
    if (next && next.font.bold === prev.font.bold && next.font.italic === prev.font.italic
      && script.get(next) === script.get(prev)) continue;
    emit(start, i);
    start = i;
  }
  return out;
}

/** Assemble a glyph list into text via the shared line layout. */
function glyphsToText(glyphs: GlyphEvent[]): string {
  const runs: Run[] = glyphs.map((e) => runFromGlyph(e));
  return assembleLines(runs);
}

/** Decode a PDF text-string value to JS text, or undefined when not a string. */
export function textValue(doc: Document, v: PdfObject | undefined): string | undefined {
  const s = doc.resolve(v);
  return isString(s) ? decodePdfText(s.bytes) : undefined;
}

