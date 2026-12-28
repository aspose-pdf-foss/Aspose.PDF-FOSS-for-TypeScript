import type { OperationControlOptions } from './checkpoint.js';
import { runOperation, runOperationAsync, type OperationContext, type OperationSteps } from './operation.js';
import type { Document } from './document.js';
import { PdfObject, PdfDict, PdfRef, isName, isDict, isArray, isRef, isStream, isString, name } from './types.js';
import type { Page } from './page.js';
import { unlinkRemovedReplyParents } from './annotlinks.js';
import type { ConvertAction, ConversionReport } from './conversion.js';
export type { ConvertAction, ConversionReport } from './conversion.js';
import type { ConvertCategory } from './pdfaconvert.js';
import { checkPdfXLevel, validatePdfXSteps, xVersionString, isHistoric, isLegacy, isRegisteredCondition, type PdfXLevel } from './pdfxvalidate.js';
import { decodePdfText, encodePdfText, formatPdfDate } from './metadata.js';
import { pdfDateToIso, isoToPdfDate } from './pdfdate.js';
import { randomBytes } from './crypto.js';
import { rewriteRgbToCmyk } from './pdfxcolor.js';
import { describeXmpPackets } from './pdfaextfix.js';

export interface PdfXConvertOptions extends OperationControlOptions {
  /** ICC profile for an embedded output intent. For a new intent this takes
   *  precedence over an external reference or a registered name. */
  iccProfile?: { bytes: Uint8Array; n: 1 | 3 | 4; identifier?: string };
  /** Output condition identifier for a new name-based or external intent.
   *  For profile-free '1a', '3' or '4', pass the intended name explicitly.
   *  The default 'CGATS TR 001' can replace an existing registered name.
   *  An existing embedded profile can retain its original identifier even
   *  when this option is supplied. Check the saved identifier and unresolved
   *  findings. PDF/X-4p needs an embedded profile or an external reference. */
  outputCondition?: string;
  /** External profile URL/filename, required for '4p' without an embedded profile. */
  outputProfileRef?: string;
  /** /Info /Trapped value written when absent or /Unknown. Default 'False'. */
  trapped?: 'True' | 'False';
  /** Approximate RGB to CMYK rewrite for page operators. Default false.
   *  Leaves image samples and Form XObject content unchanged. Avoid on
   *  named RGB or Lab spaces where the selector can stay unchanged
   *  while sc or SC gains a fourth component (y0m4). */
  convertColor?: boolean;
  /** Skip selected removals. For X-1a and X-3, include 'optionalContent'
   *  to keep the catalog layer configuration and report the conflict. */
  preserve?: ConvertCategory[];
}

export interface XCctx {
  doc: Document;
  catalog: PdfDict;
  level: PdfXLevel;
  opts: PdfXConvertOptions;
  preserve: Set<ConvertCategory>;
  condition: string;
  R(o: PdfObject | undefined): PdfObject;
}

type Pass = (ctx: XCctx) => ConvertAction[];

/** The default registered characterization name: US commercial offset. */
const DEFAULT_CONDITION = 'CGATS TR 001';

/** Remediate `doc` toward PDF/X `level`, then re-validate. The facade supplies
 *  the catalog (mirrors convertToPdfA). Mutates the live model in place. */
export function convertToPdfX(doc: Document, catalog: PdfDict, level: PdfXLevel, opts: PdfXConvertOptions = {}): ConversionReport {
  return runOperation('ConvertToPdfX', opts, (context) => convertToPdfXSteps(doc, catalog, level, opts, context));
}

export function convertToPdfXAsync(doc: Document, catalog: PdfDict, level: PdfXLevel, opts: PdfXConvertOptions = {}): Promise<ConversionReport> {
  return runOperationAsync('ConvertToPdfX', opts, (context) => convertToPdfXSteps(doc, catalog, level, opts, context));
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* convertToPdfXSteps(doc: Document, catalog: PdfDict, level: PdfXLevel, opts: PdfXConvertOptions, context: OperationContext): OperationSteps<ConversionReport> {
  checkPdfXLevel(level);
  const ctx: XCctx = {
    doc, catalog, level, opts,
    preserve: new Set(opts.preserve ?? []),
    condition: opts.outputCondition ?? DEFAULT_CONDITION,
    R: (o) => doc.resolve(o),
  };
  doc.markModified();
  const applied: ConvertAction[] = [];
  let completed = 0;
  for (const pass of PASSES) {
    applied.push(...pass(ctx));
    yield context.progress('passes', ++completed, PASSES.length);
  }
  const unresolved = (yield* validatePdfXSteps(doc, catalog, level, context.scope('validate'))).Errors;
  return { applied, unresolved, passed: unresolved.length === 0 };
}

const nameOf = (ctx: XCctx, dict: PdfDict, key: string): string | undefined => {
  const v = ctx.R(dict.get(key));
  return isName(v) ? v.name : undefined;
};

const str = (s: string): PdfObject => ({ kind: 'string', bytes: encodePdfText(s) });

function textOf(ctx: XCctx, dict: PdfDict, key: string): string | undefined {
  const value = ctx.R(dict.get(key));
  return isString(value) ? decodePdfText(value.bytes) : undefined;
}

// ---- passes ----------------------------------------------------------------

/** The X-1a family target writes 2003 even for a single-key 2001 input.
 *  Only the dated target writes the two 2001 Info keys. Family targets
 *  currently remove the old conformance value by exact match, so trailing
 *  whitespace can leave a conflicting declaration (yw4x). */
const identificationPass: Pass = (ctx) => {
  const version = xVersionString(ctx.level);
  const actions: ConvertAction[] = [];
  const historic = isHistoric(ctx.level);
  if (!historic || (ctx.catalog.has('Metadata') && ctx.doc.GetXmp().pdfxVersion !== version)) {
    ctx.doc.SetXmp({ pdfxVersion: version });
    actions.push({ rule: 'PdfxIdentification', action: `Wrote pdfxid:GTS_PDFXVersion '${version}' to XMP.` });
  }
  const info = ctx.doc.ensureInfo();
  const baseVersion = ctx.level === '1a:2001' ? 'PDF/X-1:2001' : version;
  const priorVersion = textOf(ctx, info, 'GTS_PDFXVersion');
  if (isLegacy(ctx.level) && (!historic || priorVersion !== baseVersion)) {
    info.set('GTS_PDFXVersion', str(baseVersion));
    actions.push({ rule: 'PdfxIdentification', action: `Wrote /Info /GTS_PDFXVersion '${baseVersion}'.` });
  } else if (!isLegacy(ctx.level) && priorVersion !== version && info.delete('GTS_PDFXVersion')) {
    // X-4 and X-4p identify in XMP. A stale /Info claim names a second edition.
    actions.push({ rule: 'PdfxIdentification', action: 'Removed the previous /Info /GTS_PDFXVersion declaration.' });
  }
  if (ctx.level === '1a:2001') {
    if (textOf(ctx, info, 'GTS_PDFXConformance') !== version) {
      info.set('GTS_PDFXConformance', str(version));
      actions.push({ rule: 'PdfxIdentification', action: `Wrote /Info /GTS_PDFXConformance '${version}'.` });
    }
  } else if ((historic || textOf(ctx, info, 'GTS_PDFXConformance') === 'PDF/X-1a:2001') && info.delete('GTS_PDFXConformance')) {
    actions.push({ rule: 'PdfxIdentification', action: 'Removed the previous /Info /GTS_PDFXConformance declaration.' });
  }
  return actions;
};

/** ISO 15930-1 and -3 require a title and creation/modification dates in /Info.
 *  Prefer existing metadata, including an XMP-only source. Writing /Info
 *  directly avoids manufacturing an XMP packet on historical documents. */
const historicInfoPass: Pass = (ctx) => {
  if (!isHistoric(ctx.level)) return [];
  const info = ctx.doc.ensureInfo();
  const xmp = ctx.doc.GetXmp();
  const actions: ConvertAction[] = [];
  if (!textOf(ctx, info, 'Title')?.trim()) {
    info.set('Title', str(xmp.title?.trim() || 'Untitled'));
    actions.push({ rule: 'DocumentInfo', action: 'Supplied the required /Info /Title.' });
  }
  const now = new Date();
  for (const [key, candidate] of [['CreationDate', xmp.createDate], ['ModDate', xmp.modifyDate]] as const) {
    if (pdfDateToIso(textOf(ctx, info, key) ?? '') !== undefined) continue;
    const date = candidate instanceof Date ? formatPdfDate(candidate) : isoToPdfDate(candidate ?? '');
    info.set(key, str(date ?? formatPdfDate(now)));
    actions.push({ rule: 'DocumentInfo', action: `Supplied the required /Info /${key}.` });
  }
  return actions;
};

/** A PDF/A document stays PDF/A (`o6uu.11`): `pdfxid` is not a predefined
 *  schema for ISO 19005-1..3, so writing it obliges a description —
 *  `ConvertToPdfUa`'s `pdfaExtensionPass`, for the same reason. Only when
 *  the packet claims one of those parts; a plain document gets no extension
 *  schema it does not need. */
const pdfaExtensionPass: Pass = (ctx) => {
  const part = ctx.doc.GetXmp().pdfaPart;
  return part === 1 || part === 2 || part === 3 ? describeXmpPackets(ctx.doc, part) : [];
};

/** A full save honors the header on the document or a catalog /Version
 *  override. PDF 1.3 predates that catalog override. */
const versionPass: Pass = (ctx) => {
  if (isHistoric(ctx.level)) {
    if (ctx.doc.Version === '1.3' && !ctx.catalog.has('Version')) return [];
    ctx.doc.setHeaderVersion('1.3');
    return [{ rule: 'Version', action: 'Set the document header to PDF 1.3.' }];
  }
  const ceiling = isLegacy(ctx.level) ? '1.4' : '1.6';
  if (nameOf(ctx, ctx.catalog, 'Version') === ceiling) return [];
  ctx.catalog.set('Version', name(ceiling));
  return [{ rule: 'Version', action: `Set catalog /Version to ${ceiling}.` }];
};

const fileIdPass: Pass = (ctx) => {
  const id = ctx.doc.trailer.get('ID');
  const historic = isHistoric(ctx.level);
  if (isArray(id) && id.length === 2 && (!historic || id.every((v) => isString(v) && v.bytes.length > 0))) return [];
  const bytes = randomBytes(16);
  const s = { kind: 'string' as const, bytes };
  ctx.doc.trailer.set('ID', [s, s]);
  return [{ rule: 'FileID', action: 'Generated a trailer /ID.' }];
};

/** A registered condition can stand alone. An unregistered condition with an
 *  embedded profile needs a human-readable description in /Info. */
function completeHistoricIntent(ctx: XCctx, intent: PdfDict): ConvertAction[] {
  const identifier = textOf(ctx, intent, 'OutputConditionIdentifier')?.trim() || 'Custom';
  const required = new Map<string, string>([['OutputConditionIdentifier', identifier]]);
  if (isRegisteredCondition(identifier)) required.set('RegistryName', 'http://www.color.org');
  else if (!textOf(ctx, intent, 'Info')?.trim()) {
    required.set('Info', textOf(ctx, intent, 'OutputCondition')?.trim() || identifier);
  }
  const actions: ConvertAction[] = [];
  for (const [key, value] of required) {
    if (textOf(ctx, intent, key) === value) continue;
    intent.set(key, str(value));
    actions.push({ rule: 'OutputIntent', action: `Supplied /${key} for the PDF/X output intent.` });
  }
  return actions;
}

const outputIntentPass: Pass = (ctx) => {
  const existing = ctx.R(ctx.catalog.get('OutputIntents'));
  const intents = isArray(existing) ? existing : [];
  const conformant = intents.map(ctx.R).filter(isDict).find((oi) => {
    if (nameOf(ctx, oi, 'S') !== 'GTS_PDFX') return false;
    const profile = ctx.R(oi.get('DestOutputProfile'));
    if (isHistoric(ctx.level)) {
      const requested = ctx.opts.iccProfile;
      const identifier = textOf(ctx, oi, 'OutputConditionIdentifier')?.trim();
      if (requested) {
        return isStream(profile) && !profile.dict.has('Filter') && ctx.R(profile.dict.get('N')) === requested.n
          && identifier === (requested.identifier ?? 'Custom') && Buffer.compare(profile.raw, requested.bytes) === 0;
      }
      if (isStream(profile)) return true;
      return !oi.has('DestOutputProfileRef') && identifier !== undefined && isRegisteredCondition(identifier)
        && (ctx.opts.outputCondition === undefined || identifier === ctx.opts.outputCondition);
    }
    if (isStream(profile)) return true;
    return ctx.level === '4p' && isDict(ctx.R(oi.get('DestOutputProfileRef')));
  });
  if (conformant) return isHistoric(ctx.level) ? completeHistoricIntent(ctx, conformant) : [];

  const oi: PdfDict = new Map<string, PdfObject>([
    ['Type', name('OutputIntent')],
    ['S', name('GTS_PDFX')],
    ['OutputCondition', str('Commercial and specialty printing')],
    ['RegistryName', str('http://www.color.org')],
  ]);
  let object: PdfRef | undefined;
  let how: string;
  if (ctx.opts.iccProfile) {
    const { bytes, n, identifier } = ctx.opts.iccProfile;
    const profile: PdfDict = new Map<string, PdfObject>([['N', n], ['Length', bytes.length]]);
    object = ctx.doc.allocObject({ kind: 'stream', dict: profile, raw: bytes });
    oi.set('OutputConditionIdentifier', str(identifier ?? 'Custom'));
    oi.set('DestOutputProfile', object);
    how = `embedded ${identifier ?? 'custom'} profile`;
  } else if (ctx.level === '4p' && ctx.opts.outputProfileRef !== undefined) {
    const fs: PdfDict = new Map<string, PdfObject>([
      ['Type', name('Filespec')],
      ['FS', name('URL')],
      ['F', str(ctx.opts.outputProfileRef)],
    ]);
    oi.set('OutputConditionIdentifier', str(ctx.condition));
    oi.set('DestOutputProfileRef', fs);
    how = `external profile reference ${ctx.opts.outputProfileRef}`;
  } else {
    oi.set('OutputConditionIdentifier', str(ctx.condition));
    how = `registered condition '${ctx.condition}'`;
  }
  // Replace any non-conformant PDF/X intents; leave other subtypes (e.g. PDF/A) intact.
  const kept = intents.filter((e) => {
    const d = ctx.R(e);
    return !(isDict(d) && nameOf(ctx, d, 'S') === 'GTS_PDFX');
  });
  ctx.catalog.set('OutputIntents', [...kept, oi]);
  const applied = [{ rule: 'OutputIntent', action: `Added a PDF/X OutputIntent (${how}).`, object }];
  return isHistoric(ctx.level) ? [...applied, ...completeHistoricIntent(ctx, oi)] : applied;
};

const trappedPass: Pass = (ctx) => {
  const info = ctx.doc.ensureInfo();
  const cur = ctx.R(info.get('Trapped'));
  const val = isName(cur) ? cur.name : undefined;
  if (val === 'True' || val === 'False') return [];
  const want = ctx.opts.trapped ?? 'False';
  info.set('Trapped', name(want));
  return [{ rule: 'Trapped', action: `Set /Info /Trapped to /${want}.` }];
};

const pageGeometryPass: Pass = (ctx) => {
  const actions: ConvertAction[] = [];
  for (const page of ctx.doc.Pages) {
    if (page.Dict.get('TrimBox') !== undefined && page.Dict.get('ArtBox') !== undefined) {
      page.Dict.delete('ArtBox');
      actions.push({ rule: 'PageGeometry', action: 'Removed /ArtBox (page also has /TrimBox).', page });
      continue;
    }
    if (page.Dict.get('TrimBox') !== undefined || page.Dict.get('ArtBox') !== undefined) continue;
    // The trim box must lie within the bleed box, so prefer it as the source:
    // taking the MediaBox would manufacture the very defect the validator
    // reports. MediaBox comes via the Page accessor, which resolves inheritance.
    const bleed = ctx.R(page.Dict.get('BleedBox'));
    const crop = ctx.R(page.Dict.get('CropBox'));
    const src = isArray(bleed) ? bleed : isArray(crop) ? crop : undefined;
    const box = src !== undefined ? [...src] : [...page.MediaBox];
    page.Dict.set('TrimBox', box);
    const from = isArray(bleed) ? '/BleedBox' : isArray(crop) ? '/CropBox' : '/MediaBox';
    actions.push({ rule: 'PageGeometry', action: `Added /TrimBox from the ${from}.`, page });
  }
  return actions;
};

/** Every annotation dict across all pages. */
function eachAnnotation(ctx: XCctx): { ref?: PdfRef; dict: PdfDict; page: Page }[] {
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
}

/** Drop `target` from its page's /Annots array. */
function removeAnnot(ctx: XCctx, page: Page, target: PdfDict): void {
  const arr = ctx.R(page.Dict.get('Annots'));
  if (!isArray(arr)) return;
  const kept = arr.filter((e) => ctx.R(e) !== target);
  unlinkRemovedReplyParents(ctx.doc, kept, new Set([target]));
  page.Dict.set('Annots', kept);
}

const PROHIBITED_ANNOTS = new Set(['Movie', 'Sound', 'Screen', '3D', 'RichMedia']);

/** Preserve X-4 attachments. Validation reports missing data or bad placement. */
function annotProhibited(ctx: XCctx, subtype: string): boolean {
  if (PROHIBITED_ANNOTS.has(subtype)) return true;
  return subtype === 'FileAttachment' && isLegacy(ctx.level);
}

const annotationPass: Pass = (ctx) => {
  if (ctx.preserve.has('multimedia')) return [];
  const actions: ConvertAction[] = [];
  for (const { ref: object, dict, page } of eachAnnotation(ctx)) {
    const sub = nameOf(ctx, dict, 'Subtype');
    if (sub !== undefined && annotProhibited(ctx, sub)) {
      removeAnnot(ctx, page, dict);
      actions.push({ rule: 'Annotations', action: `Removed prohibited /${sub} annotation.`, object, page });
    }
  }
  return actions;
};

const PROHIBITED_ACTIONS = new Set([
  'JavaScript', 'Launch', 'Movie', 'Sound', 'ImportData', 'ResetForm', 'URI',
]);

/** True when the action (or anything in its /Next chain) is prohibited. */
function isProhibitedAction(ctx: XCctx, actionObj: PdfObject | undefined, seen = new Set<PdfDict>()): boolean {
  const a = ctx.R(actionObj);
  if (!isDict(a) || seen.has(a)) return false;
  seen.add(a);
  const s = nameOf(ctx, a, 'S');
  if (s !== undefined && PROHIBITED_ACTIONS.has(s)) return true;
  const next = ctx.R(a.get('Next'));
  if (isArray(next)) return next.some((n) => isProhibitedAction(ctx, n, seen));
  return isProhibitedAction(ctx, a.get('Next'), seen);
}

const actionsPass: Pass = (ctx) => {
  if (ctx.preserve.has('javascript')) return [];
  const actions: ConvertAction[] = [];
  if (isProhibitedAction(ctx, ctx.catalog.get('OpenAction'))) {
    ctx.catalog.delete('OpenAction');
    actions.push({ rule: 'Actions', action: 'Removed the prohibited catalog /OpenAction.' });
  }
  const aa = ctx.R(ctx.catalog.get('AA'));
  if (isDict(aa)) {
    let removed = 0;
    for (const k of [...aa.keys()]) {
      if (isProhibitedAction(ctx, aa.get(k))) { aa.delete(k); removed++; }
    }
    if (aa.size === 0) ctx.catalog.delete('AA');
    if (removed > 0) {
      actions.push({ rule: 'Actions', action: `Removed ${removed} prohibited catalog /AA entr${removed === 1 ? 'y' : 'ies'}.` });
    }
  }
  for (const { ref: object, dict, page } of eachAnnotation(ctx)) {
    if (isProhibitedAction(ctx, dict.get('A'))) {
      dict.delete('A');
      actions.push({ rule: 'Actions', action: 'Removed a prohibited annotation /A action.', object, page });
    }
    const annotAa = ctx.R(dict.get('AA'));
    if (isDict(annotAa)) {
      for (const k of [...annotAa.keys()]) {
        if (isProhibitedAction(ctx, annotAa.get(k))) annotAa.delete(k);
      }
      if (annotAa.size === 0) dict.delete('AA');
    }
  }
  return actions;
};

const optionalContentPass: Pass = (ctx) => {
  // Only the catalog entry is removed here. Hidden marked blocks
  // and property references can survive and become visible (y9pg).
  if (!isLegacy(ctx.level)) return []; // X-4 permits layers
  if (ctx.preserve.has('optionalContent')) return [];
  if (ctx.catalog.get('OCProperties') === undefined) return [];
  ctx.catalog.delete('OCProperties');
  return [{ rule: 'OptionalContent', action: 'Removed catalog /OCProperties.' }];
};

const embeddedFilesPass: Pass = (ctx) => {
  if (!isLegacy(ctx.level)) return []; // X-4 permits embedded files (§6.7).
  if (ctx.preserve.has('embeddedFiles')) return [];
  const names = ctx.R(ctx.catalog.get('Names'));
  if (!isDict(names) || names.get('EmbeddedFiles') === undefined) return [];
  names.delete('EmbeddedFiles');
  if (names.size === 0) ctx.catalog.delete('Names');
  return [{ rule: 'EmbeddedFiles', action: 'Removed the /Names /EmbeddedFiles tree.' }];
};

/** Every distinct ExtGState dict from page and Form XObject resources. */
function extGStates(ctx: XCctx): PdfDict[] {
  const out: PdfDict[] = [];
  const seen = new Set<PdfDict>();
  const seenRes = new Set<PdfDict>();
  const visit = (resObj: PdfObject | undefined): void => {
    const res = ctx.R(resObj);
    if (!isDict(res) || seenRes.has(res)) return;
    seenRes.add(res);
    const egs = ctx.R(res.get('ExtGState'));
    if (isDict(egs)) for (const v of egs.values()) {
      const d = ctx.R(v);
      if (isDict(d) && !seen.has(d)) { seen.add(d); out.push(d); }
    }
    const xobjs = ctx.R(res.get('XObject'));
    if (isDict(xobjs)) for (const v of xobjs.values()) {
      const x = ctx.R(v);
      if (isStream(x)) visit(x.dict.get('Resources'));
    }
  };
  for (const page of ctx.doc.Pages) visit(page.Resources);
  return out;
}

const ALLOWED_HALFTONE_TYPES = new Set([1, 5]);

const transferHalftonePass: Pass = (ctx) => {
  const actions: ConvertAction[] = [];
  for (const dict of extGStates(ctx)) {
    for (const k of ['TR', 'TR2', 'HTP']) {
      if (dict.get(k) !== undefined) {
        dict.delete(k);
        actions.push({ rule: 'TransferHalftone', action: `Removed ExtGState /${k}.` });
      }
    }
    const ht = ctx.R(dict.get('HT'));
    const htDict = isStream(ht) ? ht.dict : isDict(ht) ? ht : undefined;
    if (htDict) {
      const t = ctx.R(htDict.get('HalftoneType'));
      if (typeof t === 'number' && !ALLOWED_HALFTONE_TYPES.has(t)) {
        dict.delete('HT');
        actions.push({ rule: 'TransferHalftone', action: `Removed a type-${t} halftone.` });
      }
    }
  }
  return actions;
};

/** Opt-in and lossy: rewrite DeviceRGB color operators to DeviceCMYK. Without
 *  the destination profile the ink values are not colorimetrically correct, so
 *  this is unsuitable for color-critical work. Raster images are not touched
 *  and still report unresolved. */
const colorPass: Pass = (ctx) => {
  if (!ctx.opts.convertColor) return [];
  const actions: ConvertAction[] = [];
  for (const page of ctx.doc.Pages) {
    const changed = rewriteRgbToCmyk(ctx.doc, page);
    if (changed > 0) {
      actions.push({ rule: 'ProhibitedColor', page,
        action: `Rewrote ${changed} DeviceRGB colour operator(s) to DeviceCMYK (approximate).` });
    }
  }
  return actions;
};

const PASSES: Pass[] = [
  identificationPass, historicInfoPass, pdfaExtensionPass, versionPass, fileIdPass, outputIntentPass, trappedPass,
  pageGeometryPass, annotationPass, actionsPass, optionalContentPass,
  embeddedFilesPass, transferHalftonePass, colorPass,
];
