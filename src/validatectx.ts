import type { Document } from './document.js';
import {
  PdfObject, PdfDict, PdfRef, PdfStream, isDict, isName, isArray, isStream, isRef, name,
} from './types.js';
import { inflateStream } from './flate.js';
import { parseContentStream, type ContentTokenBudget } from './content.js';
import type { Page } from './page.js';
import { rethrowLimit } from './errors.js';

/** Per-run context shared (read-only) across the rules of any validator.
 *  PDF/A and PDF/X each extend this with their conformance target. */
export interface Ctx {
  doc: Document;
  catalog: PdfDict;
  /** Bound `doc.resolve`. */
  R(o: PdfObject | undefined): PdfObject;
  /** Memo store for shared scans (fonts, content scan, …). */
  cache: Map<string, unknown>;
}

/** Memoize an expensive per-run computation under `key`. */
export function memo<T>(ctx: Ctx, key: string, fn: () => T): T {
  if (!ctx.cache.has(key)) ctx.cache.set(key, fn());
  return ctx.cache.get(key) as T;
}

/** Every stream a dictionary REACHABLE from the catalog names by `/Metadata`
 *  — how veraPDF finds its XMP packages. Not the object map: every metadata
 *  write leaves the replaced stream there until `Save()` sweeps it, so an
 *  object-map scan validates packets the document no longer holds and
 *  `ConvertToPdfA` reported failures in streams it had itself superseded. Nor
 *  `/Type /Metadata`, which is optional (a final-review finding, both). Shared by the PDF/A rules and the
 *  converter (`o6uu.10`). */
export function metadataStreams(ctx: Pick<Ctx, 'catalog' | 'R'>): [PdfRef, PdfStream][] {
  const out = new Map<number, [PdfRef, PdfStream]>();
  const seen = new Set<number>();
  const stack: PdfObject[] = [ctx.catalog];
  while (stack.length > 0) {
    const o = stack.pop()!;
    if (isRef(o)) {
      if (seen.has(o.num)) continue;
      seen.add(o.num);
      stack.push(ctx.R(o));
      continue;
    }
    if (isArray(o)) { for (const v of o) stack.push(v); continue; }
    const dict = isStream(o) ? o.dict : isDict(o) ? o : undefined;
    if (dict === undefined) continue;
    const md = dict.get('Metadata');
    if (isRef(md)) {
      const s = ctx.R(md);
      if (isStream(s)) out.set(md.num, [md, s]);
    }
    for (const v of dict.values()) stack.push(v);
  }
  return [...out.values()];
}

/** The name value of `dict.get(key)`, resolved, or undefined. */
export function nameOf(ctx: Ctx, dict: PdfDict, key: string): string | undefined {
  const v = ctx.R(dict.get(key));
  return isName(v) ? v.name : undefined;
}

/** All `/Filter` names on a stream (or other) dict, normalized to bare names. */
export function filterNames(dict: PdfDict, R: Ctx['R']): string[] {
  const f = R(dict.get('Filter'));
  if (isName(f)) return [f.name];
  if (isArray(f)) return f.map(R).filter(isName).map((n) => (n as { name: string }).name);
  return [];
}

/** Every indirect object with its ref, memoized for the run. */
export function allObjects(ctx: Ctx): [PdfRef, PdfObject][] {
  return memo(ctx, 'allObjects', () => [...ctx.doc.objectEntries()]);
}

/** Decoded XMP packet text from /Root /Metadata, or undefined when absent. */
export function xmpText(ctx: Ctx): string | undefined {
  return memo(ctx, 'xmpText', () => {
    const md = ctx.R(ctx.catalog.get('Metadata'));
    if (!isStream(md)) return undefined;
    return new TextDecoder('latin1').decode(inflateStream(md));
  });
}

// ---- fonts -----------------------------------------------------------------

/** Every distinct font dict referenced by any page (recursing Form XObject
 *  resources), deduped by dict, in the order first met.
 *
 *  `pages` (g0ky.1) is the 1-based pages whose resource tree DECLARES the
 *  font -- not whether any glyph is drawn in it. A resources dict shared by
 *  several pages is therefore walked once per page rather than once per
 *  document; the record order and every other field are what they were. */
export function enumerateFonts(ctx: Ctx): { ref?: PdfRef; dict: PdfDict; pages: number[] }[] {
  return memo(ctx, 'fonts', () => {
    const out: { ref?: PdfRef; dict: PdfDict; pages: number[] }[] = [];
    const byDict = new Map<PdfDict, { pages: number[] }>();
    ctx.doc.Pages.forEach((page, i) => {
      const n = i + 1;
      const seenRes = new Set<PdfDict>();
      const visitRes = (resObj: PdfObject | undefined, depth: number): void => {
        const res = ctx.R(resObj);
        if (!isDict(res) || seenRes.has(res)) return;
        seenRes.add(res);
        ctx.doc.loadLimits.enforce('maxNestingDepth', depth, 'Form XObject resources');
        const add = (v: PdfObject | undefined): void => {
          const d = ctx.R(v);
          if (!isDict(d)) return;
          let rec = byDict.get(d);
          if (!rec) {
            const fresh = { ref: isRef(v) ? v : undefined, dict: d, pages: [] as number[] };
            out.push(fresh);
            byDict.set(d, fresh);
            rec = fresh;
          }
          if (rec.pages[rec.pages.length - 1] !== n) rec.pages.push(n);
        };
        const fonts = ctx.R(res.get('Font'));
        if (isDict(fonts)) for (const v of fonts.values()) add(v);
        // (g0ky.5) An ExtGState's /Font [font size] selects a font no /Font
        // entry names (32000-1 Table 58); it is drawn, so it is listed.
        const egs = ctx.R(res.get('ExtGState'));
        if (isDict(egs)) {
          for (const v of egs.values()) {
            const g = ctx.R(v);
            const spec = isDict(g) ? ctx.R(g.get('Font')) : undefined;
            if (isArray(spec)) add(spec[0]);
          }
        }
        const xobjs = ctx.R(res.get('XObject'));
        if (isDict(xobjs)) {
          for (const v of xobjs.values()) {
            const x = ctx.R(v);
            if (isStream(x)) visitRes(x.dict.get('Resources'), depth + 1);
          }
        }
      };
      visitRes(page.Resources, 1);
    });
    return out;
  });
}

/** The descendant CIDFont dict of a Type0 font, or undefined. */
export function descendantFont(ctx: Ctx, font: PdfDict): PdfDict | undefined {
  const arr = ctx.R(font.get('DescendantFonts'));
  if (!isArray(arr) || arr.length === 0) return undefined;
  const d = ctx.R(arr[0]);
  return isDict(d) ? d : undefined;
}

/** True when a font descriptor embeds a font program. */
export function hasFontProgram(ctx: Ctx, descriptor: PdfObject | undefined): boolean {
  const fd = ctx.R(descriptor);
  if (!isDict(fd)) return false;
  return ['FontFile', 'FontFile2', 'FontFile3'].some((k) => isStream(ctx.R(fd.get(k))));
}

// ---- content scan ----------------------------------------------------------

export interface PageScan {
  page: Page;
  /** Every color space named by the page's content, e.g. 'DeviceRGB', 'ICCBased'.
   *  PDF/X's rules are per-space, so this records the space rather than a
   *  device-or-not flag. */
  colorSpaces: Set<string>;
  inlineImageFilters: string[];
  renderingIntents: string[];
}

/** Operators that set color in a device space, mapped to that space. */
const DEVICE_COLOR_OPS: Record<string, string> = {
  g: 'DeviceGray', G: 'DeviceGray',
  rg: 'DeviceRGB', RG: 'DeviceRGB',
  k: 'DeviceCMYK', K: 'DeviceCMYK',
};

/** Abbreviated (inline-image) and full names of the device spaces. */
const DEVICE_CS: Record<string, string> = {
  DeviceGray: 'DeviceGray', G: 'DeviceGray',
  DeviceRGB: 'DeviceRGB', RGB: 'DeviceRGB',
  DeviceCMYK: 'DeviceCMYK', CMYK: 'DeviceCMYK',
};

const INLINE_FILTER_ABBREV: Record<string, string> = {
  AHx: 'ASCIIHexDecode', A85: 'ASCII85Decode', LZW: 'LZWDecode', Fl: 'FlateDecode',
  RL: 'RunLengthDecode', CCF: 'CCITTFaxDecode', DCT: 'DCTDecode',
};

/** True when the scan saw any device-dependent color space. */
export function usesDeviceColor(scan: PageScan): boolean {
  return scan.colorSpaces.has('DeviceGray')
    || scan.colorSpaces.has('DeviceRGB')
    || scan.colorSpaces.has('DeviceCMYK');
}

/** Filter names of an inline image dict (abbreviated /F or full /Filter). */
function inlineFilterNames(ctx: Ctx, idict: PdfDict): string[] {
  const raw = ctx.R(idict.get('F')) ?? ctx.R(idict.get('Filter'));
  if (isName(raw)) return [raw.name];
  if (isArray(raw)) return raw.map(ctx.R).filter(isName).map((n) => (n as { name: string }).name);
  return [];
}

/** The family of a named color space from /Resources /ColorSpace, e.g. an
 *  /ICCBased or /Separation array's first element. Falls back to the name. */
function resolveSpaceFamily(ctx: Ctx, resDict: PdfDict | undefined, csName: string): string {
  if (!resDict) return csName;
  const csDict = ctx.R(resDict.get('ColorSpace'));
  if (!isDict(csDict)) return csName;
  const entry = ctx.R(csDict.get(csName));
  if (isName(entry)) return DEVICE_CS[entry.name] ?? entry.name;
  if (isArray(entry) && entry.length > 0) {
    const family = ctx.R(entry[0]);
    if (isName(family)) return family.name;
  }
  return csName;
}

/**
 * The DEVICE space an image XObject's `/ColorSpace` amounts to, or undefined.
 *
 * An image is device colour exactly as a `k`/`rg`/`g` operator is — ISO 19005-1
 * 6.2.3.3 constrains the colour space, not the route by which content selects
 * it — so a page whose only colour is a picture still needs a matching output
 * intent. Until `ixxw.3` the scan looked at operators and inline images alone,
 * and such a page reported no device colour at all.
 *
 * Three shapes reach here. A direct device name; a NAME into the page's
 * `/Resources /ColorSpace`, which is the route the `cs` operator already
 * takes; and an inline array, where only `/Indexed` delegates — its BASE is
 * what is actually painted, while every other family (`/ICCBased`,
 * `/Separation`, the CIE spaces) is device-INDEPENDENT and permitted under
 * any intent, so reporting one would fail a conformant document.
 *
 * `depth` bounds the Indexed recursion. A base may not itself be Indexed, so
 * a file that nests them is malformed and this must not follow it forever.
 */
function imageDeviceSpace(
  ctx: Ctx, resDict: PdfDict | undefined, cs: PdfObject, depth = 0,
): string | undefined {
  if (depth > 4) return undefined;
  if (isName(cs)) {
    return DEVICE_CS[cs.name] ?? DEVICE_CS[resolveSpaceFamily(ctx, resDict, cs.name)];
  }
  if (isArray(cs) && cs.length > 0) {
    const family = ctx.R(cs[0]);
    if (!isName(family)) return undefined;
    if (family.name === 'Indexed' && cs.length > 1) {
      return imageDeviceSpace(ctx, resDict, ctx.R(cs[1]), depth + 1);
    }
    return DEVICE_CS[family.name];
  }
  return undefined;
}

/** Follow names through the current resources. Indexed bases, spot alternates
 *  and uncolored pattern bases must also satisfy the historic print condition.
 *  Device colors with a DefaultRGB/Gray/CMYK mapping paint in that space. */
function recordPrintSpace(
  ctx: Ctx, colors: Set<string>, resources: PdfDict | undefined, space: PdfObject, inline = false, depth = 0,
): void {
  if (depth > 8) return;
  const cs = ctx.R(space);
  if (isName(cs)) {
    const color = inline && Object.hasOwn(DEVICE_CS, cs.name) ? DEVICE_CS[cs.name] : cs.name;
    const device = color === 'DeviceGray' || color === 'DeviceRGB' || color === 'DeviceCMYK';
    const key = device ? color.replace('Device', 'Default') : color;
    const declaration = resources?.get(key);
    if (declaration !== undefined) recordPrintSpace(ctx, colors, resources, declaration, false, depth + 1);
    else colors.add(color);
  } else if (isArray(cs)) {
    const family = ctx.R(cs[0]);
    if (!isName(family)) return;
    colors.add(family.name);
    const base = family.name === 'Indexed' || (inline && family.name === 'I') || family.name === 'Pattern' ? cs[1]
      : family.name === 'DeviceN' || family.name === 'Separation' ? cs[2] : undefined;
    if (base !== undefined) recordPrintSpace(ctx, colors, resources, base, inline, depth + 1);
  }
}

/** Walk a page's content (recursing Form XObjects) once, recording the usage
 *  the conformance validators care about. */
export function pageScans(ctx: Ctx, printColors = false): PageScan[] {
  return memo(ctx, printColors ? 'printScans' : 'scans', () => ctx.doc.Pages.map((page) => {
    const scan: PageScan = {
      page, colorSpaces: new Set<string>(), inlineImageFilters: [], renderingIntents: [],
    };
    const seen = new Set<PdfDict>();
    // One `maxContentTokens` count for the page and every form it reaches
    // (`ibzo.9`), not one per stream.
    const tokens: ContentTokenBudget = { tokens: 0 };
    const walk = (resObj: PdfObject | undefined, contentBytes: Uint8Array, depth: number): void => {
      if (depth > 8) return;
      const res = ctx.R(resObj);
      const resDict = isDict(res) ? res : undefined;
      const spaces = printColors ? ctx.R(resDict?.get('ColorSpace')) : undefined;
      const record = (cs: PdfObject, inline = false) =>
        recordPrintSpace(ctx, scan.colorSpaces, isDict(spaces) ? spaces : undefined, cs, inline);
      let ops;
      try { ops = parseContentStream(contentBytes, ctx.doc.loadLimits, tokens); } catch (caught) { rethrowLimit(caught); return; }
      for (const op of ops) {
        const deviceOp = DEVICE_COLOR_OPS[op.operator];
        if (deviceOp !== undefined) {
          if (printColors) record(name(deviceOp));
          else scan.colorSpaces.add(deviceOp);
        }
        if (op.operator === 'cs' || op.operator === 'CS') {
          const a = op.operands[0];
          if (isName(a)) {
            const dev = DEVICE_CS[a.name];
            if (printColors) record(a);
            else if (dev !== undefined) scan.colorSpaces.add(dev);
            else scan.colorSpaces.add(resolveSpaceFamily(ctx, resDict, a.name));
          }
        }
        if (op.operator === 'ri') {
          const a = op.operands[0];
          if (isName(a)) scan.renderingIntents.push(a.name);
        }
        if (op.operator === 'BI' && op.inlineImage) {
          // Inline images use abbreviated keys: /F (Filter), /CS (ColorSpace).
          const idict = op.inlineImage.dict;
          for (const f of inlineFilterNames(ctx, idict)) {
            scan.inlineImageFilters.push(INLINE_FILTER_ABBREV[f] ?? f);
          }
          const cs = ctx.R(idict.get('CS')) ?? ctx.R(idict.get('ColorSpace'));
          if (printColors) record(cs, true);
          else if (isName(cs)) {
            const dev = DEVICE_CS[cs.name];
            if (dev !== undefined) scan.colorSpaces.add(dev);
          }
        }
        if (op.operator === 'Do' && resDict) {
          const a = op.operands[0];
          if (isName(a)) {
            const xobjs = ctx.R(resDict.get('XObject'));
            const xo = isDict(xobjs) ? ctx.R(xobjs.get(a.name)) : undefined;
            if (isStream(xo) && nameOf(ctx, xo.dict, 'Subtype') === 'Image') {
              // An /ImageMask carries no /ColorSpace: it paints with the fill
              // colour, whose own operator the scan has already recorded.
              const cs = ctx.R(xo.dict.get('ColorSpace'));
              if (printColors) record(cs);
              else {
                const dev = imageDeviceSpace(ctx, resDict, cs);
                if (dev !== undefined) scan.colorSpaces.add(dev);
              }
            }
            if (isStream(xo) && nameOf(ctx, xo.dict, 'Subtype') === 'Form' && !seen.has(xo.dict)) {
              seen.add(xo.dict);
              try { walk(xo.dict.get('Resources'), inflateStream(xo), depth + 1); } catch (caught) { rethrowLimit(caught); /* skip */ }
            }
          }
        }
      }
    };
    const contentObj = ctx.R(page.Dict.get('Contents'));
    const bytes = concatContents(ctx, contentObj);
    walk(page.Resources, bytes, 0);
    return scan;
  }));
}

/** Concatenate a page's content stream(s) into one decoded buffer. */
function concatContents(ctx: Ctx, contents: PdfObject): Uint8Array {
  const parts: Uint8Array[] = [];
  const push = (o: PdfObject): void => { if (isStream(o)) { try { parts.push(inflateStream(o)); } catch (caught) { rethrowLimit(caught); /* skip */ } } };
  if (isStream(contents)) push(contents);
  else if (isArray(contents)) for (const e of contents) { const s = ctx.R(e); if (isStream(s)) { push(s); parts.push(new TextEncoder().encode('\n')); } }
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

// ---- graphics state and annotations ----------------------------------------

/** Every distinct ExtGState dict from page + Form XObject resources. */
export function extGStates(ctx: Ctx): { ref?: PdfRef; dict: PdfDict }[] {
  return memo(ctx, 'egs', () => {
    const out: { ref?: PdfRef; dict: PdfDict }[] = [];
    const seen = new Set<PdfDict>();
    const seenRes = new Set<PdfDict>();
    const visit = (resObj: PdfObject | undefined): void => {
      const res = ctx.R(resObj);
      if (!isDict(res) || seenRes.has(res)) return;
      seenRes.add(res);
      const egs = ctx.R(res.get('ExtGState'));
      if (isDict(egs)) for (const v of egs.values()) {
        const d = ctx.R(v);
        if (isDict(d) && !seen.has(d)) { seen.add(d); out.push({ ref: isRef(v) ? v : undefined, dict: d }); }
      }
      const xobjs = ctx.R(res.get('XObject'));
      if (isDict(xobjs)) for (const v of xobjs.values()) {
        const x = ctx.R(v);
        if (isStream(x)) visit(x.dict.get('Resources'));
      }
    };
    for (const page of ctx.doc.Pages) visit(page.Resources);
    return out;
  });
}

/** The blend-mode name of an ExtGState /BM (name or first array element). */
export function blendModeName(ctx: Ctx, dict: PdfDict): string | undefined {
  const bm = ctx.R(dict.get('BM'));
  if (isName(bm)) return bm.name;
  if (isArray(bm)) { const first = ctx.R(bm[0]); if (isName(first)) return first.name; }
  return undefined;
}

/** Every annotation dict across all pages. */
export function eachAnnotation(ctx: Ctx): { ref?: PdfRef; dict: PdfDict; page: Page }[] {
  return memo(ctx, 'annots', () => {
    const out: { ref?: PdfRef; dict: PdfDict; page: Page }[] = [];
    for (const page of ctx.doc.Pages) {
      const arr = ctx.R(page.Dict.get('Annots'));
      if (!isArray(arr)) continue;
      for (const a of arr) {
        const d = ctx.R(a);
        if (isDict(d)) out.push({ ref: isRef(a) ? a : undefined, dict: d, page });
      }
    }
    return out;
  });
}
