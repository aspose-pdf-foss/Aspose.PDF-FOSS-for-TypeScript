import type { OperationControlOptions } from './checkpoint.js';
import { runOperation, runOperationAsync, type OperationContext, type OperationSteps } from './operation.js';
import type { Document } from './document.js';
import { PdfObject, PdfDict, PdfStream, isDict, isName, isArray, isStream, isString, isRef } from './types.js';
import { hasEmbeddedStream, reachableContainers } from './associatedfile.js';
import { nameTreeEntries } from './nametree.js';
import { imagePayload } from './imagedecode.js';
import { readJp2 } from './jp2.js';
import { inflateStream } from './flate.js';
import { parseIccProfile } from './icc.js';
import { rethrowLimit } from './errors.js';
import { pdfDateToIso } from './pdfdate.js';
import { hasPrimaryXrefStream } from './xref.js';
import { ValidationReport, type ValidationIssue } from './validation.js';
import { decodePdfText } from './metadata.js';
import {
  type Ctx, memo, nameOf, xmpText, allObjects, filterNames, pageScans,
  enumerateFonts, descendantFont, hasFontProgram, extGStates, blendModeName, eachAnnotation,
} from './validatectx.js';

const PDF_X_LEVELS = ['1a', '3', '4', '4p', '1a:2001', '3:2002'] as const;
/** The '1a' and '3' families accept older declarations and write 2003 output.
 *  A dated selector requests that edition for both validation and conversion.
 *  '4' and '4p' share attachment and JPEG 2000 checks. Without an embedded
 *  output profile, '4p' requires an external profile reference. */
export type PdfXLevel = typeof PDF_X_LEVELS[number];
type HistoricPdfX = '1a:2001' | '3:2002';
type PdfXFamily = Exclude<PdfXLevel, HistoricPdfX>;

export function checkPdfXLevel(level: PdfXLevel): void {
  if (!PDF_X_LEVELS.includes(level)) throw new TypeError(`Unsupported PDF/X target: ${String(level)}`);
}

export function pdfXFamily(level: PdfXLevel): PdfXFamily {
  if (level === '1a:2001') return '1a';
  if (level === '3:2002') return '3';
  return level;
}

export function isHistoric(level: PdfXLevel): level is HistoricPdfX {
  return level === '1a:2001' || level === '3:2002';
}

/** PDF/X run context: the shared scan context plus the conformance target. */
export interface XCtx extends Ctx { level: PdfXLevel }

type Rule = (ctx: XCtx) => ValidationIssue[];

/** The conformance name. X-1a:2001 uses two Info keys to declare it. */
export function xVersionString(level: PdfXLevel): string {
  if (isHistoric(level)) return `PDF/X-${level}`;
  if (level === '1a') return 'PDF/X-1a:2003';
  if (level === '3') return 'PDF/X-3:2003';
  return 'PDF/X-4';
}

/** Names accepted for identification. The '1a' family includes Ghostscript's
 *  single-key PDF/X-1a:2001 declaration (ww8). identificationRule checks the
 *  two-key declaration separately and requires it for '1a:2001'. */
export function xVersionStrings(level: PdfXLevel): string[] {
  if (isHistoric(level)) return [xVersionString(level)];
  if (level === '1a') return ['PDF/X-1a:2001', 'PDF/X-1a:2003'];
  if (level === '3') return ['PDF/X-3:2002', 'PDF/X-3:2003'];
  return ['PDF/X-4'];
}

/** Editions predating PDF/X-4 identify in Info and prohibit live transparency. */
export function isLegacy(level: PdfXLevel): boolean {
  const family = pdfXFamily(level);
  return family === '1a' || family === '3';
}

/** Entry point. The facade supplies the catalog (mirrors validatePdfA). */
export function validatePdfX(doc: Document, catalog: PdfDict, level: PdfXLevel, options: OperationControlOptions = {}): ValidationReport {
  return runOperation('ValidatePdfX', options, (context) => validatePdfXSteps(doc, catalog, level, context));
}

export function validatePdfXAsync(doc: Document, catalog: PdfDict, level: PdfXLevel, options: OperationControlOptions = {}): Promise<ValidationReport> {
  return runOperationAsync('ValidatePdfX', options, (context) => validatePdfXSteps(doc, catalog, level, context));
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* validatePdfXSteps(doc: Document, catalog: PdfDict, level: PdfXLevel, context: OperationContext): OperationSteps<ValidationReport> {
  checkPdfXLevel(level);
  const ctx: XCtx = { doc, catalog, level, R: (o) => doc.resolve(o), cache: new Map() };
  const issues: ValidationIssue[] = [];
  let completed = 0;
  for (const rule of RULES) {
    issues.push(...rule(ctx));
    yield context.progress('rules', ++completed, RULES.length);
  }
  return new ValidationReport(issues);
}

/** The document's /Info dictionary, or undefined. */
export function infoDict(ctx: XCtx): PdfDict | undefined {
  const info = ctx.R(ctx.doc.trailer.get('Info'));
  return isDict(info) ? info : undefined;
}

/** A /Info string entry's text, or undefined. */
export function infoString(ctx: XCtx, key: string): string | undefined {
  const info = infoDict(ctx);
  const v = info ? ctx.R(info.get(key)) : undefined;
  return isString(v) ? new TextDecoder('latin1').decode(v.bytes) : undefined;
}

// ---- identification --------------------------------------------------------

/** Match the literal pdfxid:GTS_PDFXVersion spelling. An alias can be
 *  missed and an unrelated binding accepted (r1ey). Use the Ghostscript
 *  X-4 namespace controls in test/fixtures/pdfx/PROVENANCE.md. */
function xmpVersion(xmp: string): string | undefined {
  // `*` rather than `+` (ugxr): an empty declaration is a present property with
  // an invalid value, so it is reported as the wrong version rather than read
  // as no identification at all.
  const m = /pdfxid:GTS_PDFXVersion\s*=\s*["']([^"']*)["']/.exec(xmp)
    ?? /<pdfxid:GTS_PDFXVersion>\s*([^<]*?)\s*<\/pdfxid:GTS_PDFXVersion>/.exec(xmp);
  return m?.[1].trim();
}

/** Where a level's identification lives differs, and conflating the two
 *  over-enforces: X-1a and X-3 identify through the /Info key (ISO 15930-1/-4
 *  and -3/-6), while the XMP pdfxid packet is X-4's mechanism (ISO 15930-7).
 *  Requiring XMP at the legacy levels rejects conformant files — Ghostscript's
 *  own -dPDFX output for X-3 has no XMP at all. */
const identificationRule: Rule = (ctx) => {
  const accepted = xVersionStrings(ctx.level);
  const expected = accepted.map((s) => `'${s}'`).join(' or ');
  const issues: ValidationIssue[] = [];
  const xmp = xmpText(ctx);
  const inXmp = xmp === undefined ? undefined : xmpVersion(xmp);

  if (isLegacy(ctx.level)) {
    const raw = infoString(ctx, 'GTS_PDFXVersion');
    const got = isHistoric(ctx.level) ? raw : raw?.trim();
    // In ISO 15930-1 the Version key identifies X-1 and Conformance
    // distinguishes X-1a. The family selector also accepts the historical
    // single-key form written by Ghostscript for backwards compatibility.
    const split = ctx.level === '1a:2001' || (ctx.level === '1a' && got === 'PDF/X-1:2001');
    const versionKeys = split ? ['PDF/X-1:2001'] : accepted;
    const clause = split ? 'ISO 15930-1:2001'
      : ctx.level === '3:2002' ? 'ISO 15930-3:2002' : 'ISO 15930-4 §6.2';
    if (got === undefined) {
      issues.push({ rule: 'PdfxIdentification', severity: 'error', clause,
        message: '/Info carries no /GTS_PDFXVersion key, required for PDF/X-1a and X-3.' });
    } else if (!versionKeys.includes(got)) {
      issues.push({ rule: 'PdfxIdentification', severity: 'error', clause,
        message: `/Info declares GTS_PDFXVersion '${got}'; expected ${split ? "'PDF/X-1:2001'" : expected}.` });
    }
    if (split && infoString(ctx, 'GTS_PDFXConformance') !== 'PDF/X-1a:2001') {
      issues.push({ rule: 'PdfxIdentification', severity: 'error', clause,
        message: "/Info must declare /GTS_PDFXConformance (PDF/X-1a:2001)." });
    }
    // Compare optional XMP against the selected editions. For X-3 the
    // family accepts either vintage, even when Info uses the other one.
    if (inXmp !== undefined && !accepted.includes(inXmp) && !(split && inXmp === 'PDF/X-1:2001')) {
      issues.push({ rule: 'PdfxIdentification', severity: 'warning', clause,
        message: `XMP declares pdfxid:GTS_PDFXVersion '${inXmp}', which disagrees with ${expected}.` });
    }
    return issues;
  }

  if (xmp === undefined) {
    return [{ rule: 'PdfxIdentification', severity: 'error', clause: 'ISO 15930-7 §6.2',
      message: 'No /Root /Metadata XMP packet; PDF/X-4 requires pdfxid identification.' }];
  }
  if (inXmp === undefined) {
    issues.push({ rule: 'PdfxIdentification', severity: 'error', clause: 'ISO 15930-7 §6.2',
      message: 'XMP carries no pdfxid:GTS_PDFXVersion.' });
  } else if (!accepted.includes(inXmp)) {
    issues.push({ rule: 'PdfxIdentification', severity: 'error', clause: 'ISO 15930-7 §6.2',
      message: `XMP declares pdfxid:GTS_PDFXVersion '${inXmp}'; expected ${expected}.` });
  }
  return issues;
};

// ---- output intent ---------------------------------------------------------

/** Standard characterization names that may stand in for an embedded profile.
 *  Transcribed from the ICC characterization data registry at
 *  https://registry.color.org/cmyk-registry/ on 2026-07-21. All 56 names
 *  matched on 2026-12-28 (h1h). See test/fixtures/pdfx/PROVENANCE.md for
 *  refresh checks. test/pdfxvalidate.test.ts covers the 22 additions.
 *  A stale snapshot can reject conformant files. Historic targets
 *  also use membership to check /RegistryName or /Info with a profile.
 *  test/pdfx-real.test.ts compares two profile-free X-3 files. Only
 *  'CGATS TR 001' matches. The embedded-profile fixture bypasses the name
 *  check for the '3' family selector. Vary /RegistryName separately on
 *  the registered input. Historic checks also read the embedded ICC
 *  stream and can reject an indirect filter name (hlv6). */
const REGISTERED_CONDITIONS = new Set([
  'CGATS TR 001', 'CGATS TR 002', 'CGATS TR 003', 'CGATS TR 005', 'CGATS TR 006',
  'CGATS21-2-CRPC1', 'CGATS21-2-CRPC2', 'CGATS21-2-CRPC3', 'CGATS21-2-CRPC4',
  'CGATS21-2-CRPC5', 'CGATS21-2-CRPC6', 'CGATS21-2-CRPC7',
  'FOGRA27', 'FOGRA28', 'FOGRA29', 'FOGRA30', 'FOGRA31', 'FOGRA32', 'FOGRA33',
  'FOGRA34', 'FOGRA35', 'FOGRA36', 'FOGRA37', 'FOGRA38', 'FOGRA39', 'FOGRA40',
  'FOGRA41', 'FOGRA42', 'FOGRA43', 'FOGRA44', 'FOGRA45', 'FOGRA46', 'FOGRA47',
  'FOGRA48', 'FOGRA49', 'FOGRA50', 'FOGRA51', 'FOGRA52', 'FOGRA53', 'FOGRA54',
  'APTEC_CTV_3', 'APTEC_CTV_4', 'APTEC_CTV_5', 'APTEC_CTV_6', 'APTEC_CTV_7', 'APTEC_CTV_8',
  'APTEC Coated CardBoard', 'APTEC CCNB',
  'IFRA26', 'JC200103', 'JC200104', 'JCN2002', 'JCW2003', 'JCS2011',
  'EUROSB104', 'EUROSB204',
]);
// Family selectors also accept these producer spellings for compatibility.
const COMPATIBILITY_CONDITIONS = new Set([
  'CGATS TR 001 SWOP', 'IFRA30', 'PSO_Coated_300_NPscreen_ISO12647_eci',
]);

/** Exact registry membership. Only the family name check trims its input
 *  and separately accepts producer spellings for compatibility. */
export function isRegisteredCondition(id: string): boolean {
  return REGISTERED_CONDITIONS.has(id);
}

/** Every PDF/X output intent dict in the catalog. */
export function pdfxIntents(ctx: XCtx): PdfDict[] {
  return memo(ctx, 'xoi', () => {
    const ois = ctx.R(ctx.catalog.get('OutputIntents'));
    if (!isArray(ois)) return [];
    return ois.map(ctx.R).filter(isDict).filter((oi) => nameOf(ctx, oi, 'S') === 'GTS_PDFX');
  });
}

/** The single PDF/X output intent, or undefined when absent or ambiguous. */
export function pdfxOutputIntent(ctx: XCtx): PdfDict | undefined {
  const all = pdfxIntents(ctx);
  return all.length === 1 ? all[0] : undefined;
}

function historicIntentIssues(ctx: XCtx, oi: PdfDict): ValidationIssue[] {
  const clause = ctx.level === '1a:2001' ? 'ISO 15930-1:2001 §6.3' : 'ISO 15930-3:2002 §6.2';
  const issues: ValidationIssue[] = [];
  const error = (message: string) => issues.push({ rule: 'OutputIntent', severity: 'error', clause, message });
  const text = (key: string) => {
    const value = ctx.R(oi.get(key));
    return isString(value) ? decodePdfText(value.bytes) : undefined;
  };
  const id = text('OutputConditionIdentifier');
  if (!id?.trim()) error('The output intent requires an /OutputConditionIdentifier.');
  const registered = id !== undefined && isRegisteredCondition(id);
  if (registered && text('RegistryName') !== 'http://www.color.org') {
    error('An ICC-registered printing condition requires /RegistryName (http://www.color.org).');
  }
  if (oi.has('DestOutputProfileRef')) error('/DestOutputProfileRef is permitted only in PDF/X-4p.');
  const profile = ctx.R(oi.get('DestOutputProfile'));
  if (!isStream(profile)) {
    if (!registered) error('A printing condition outside the ICC registry requires an embedded /DestOutputProfile.');
    else if (ctx.level === '3:2002' && pageScans(ctx, true).some(s =>
      [...s.colorSpaces].some(c => c === 'CalRGB' || c === 'CalGray' || c === 'Lab' || c === 'ICCBased'))) {
      error('Color-managed PDF/X-3 content requires an embedded /DestOutputProfile.');
    }
    return issues;
  }
  if (!registered && !text('Info')?.trim()) {
    error('A custom output condition requires a human-readable description in the output intent /Info.');
  }
  try {
    const { header } = parseIccProfile(inflateStream(profile));
    const channels: Record<string, number> = { 'RGB ': 3, GRAY: 1, CMYK: 4 };
    const n = channels[header.dataColorSpace];
    if (header.deviceClass !== 'prtr') error('The embedded /DestOutputProfile must be an ICC output device profile (prtr).');
    if (n === undefined || n !== ctx.R(profile.dict.get('N'))) {
      error('The embedded /DestOutputProfile must declare /N matching its Gray, RGB or CMYK color space.');
    }
  } catch (caught) {
    rethrowLimit(caught);
    error('The embedded /DestOutputProfile is not a readable ICC profile.');
  }
  return issues;
}

const outputIntentRule: Rule = (ctx) => {
  const all = pdfxIntents(ctx);
  if (all.length === 0) {
    return [{ rule: 'OutputIntent', severity: 'error', clause: 'ISO 15930-7 §6.3',
      message: 'No /OutputIntents entry with /S /GTS_PDFX; PDF/X requires exactly one.' }];
  }
  if (all.length > 1) {
    return [{ rule: 'OutputIntent', severity: 'error', clause: 'ISO 15930-7 §6.3',
      message: `Found ${all.length} PDF/X output intents; exactly one is permitted.` }];
  }
  const oi = all[0];
  if (isHistoric(ctx.level)) return historicIntentIssues(ctx, oi);
  const profile = ctx.R(oi.get('DestOutputProfile'));
  const external = ctx.R(oi.get('DestOutputProfileRef'));
  const idValue = ctx.R(oi.get('OutputConditionIdentifier'));
  const id = isString(idValue) ? decodePdfText(idValue.bytes).trim() : undefined;

  if (isStream(profile)) return [];
  if (ctx.level === '4p') {
    if (isDict(external) && external.get('F') !== undefined) return [];
    return [{ rule: 'OutputIntent', severity: 'error', clause: 'ISO 15930-7 §6.3',
      message: 'PDF/X-4p requires /DestOutputProfileRef with a file specification when no profile is embedded.' }];
  }
  if (isDict(external)) {
    return [{ rule: 'OutputIntent', severity: 'error', clause: 'ISO 15930-7 §6.3',
      message: '/DestOutputProfileRef is permitted only in PDF/X-4p.' }];
  }
  if (id !== undefined && (isRegisteredCondition(id) || COMPATIBILITY_CONDITIONS.has(id))) return [];
  return [{ rule: 'OutputIntent', severity: 'error', clause: 'ISO 15930-4 §6.3',
    message: id === undefined
      ? 'Output intent has neither /DestOutputProfile nor /OutputConditionIdentifier.'
      : `Output intent has no /DestOutputProfile and '${id}' is not a registered characterization name.` }];
};

// ---- structure -------------------------------------------------------------

const historicInfoRule: Rule = (ctx) => {
  if (!isHistoric(ctx.level)) return [];
  const clause = ctx.level === '1a:2001' ? 'ISO 15930-1:2001' : 'ISO 15930-3:2002';
  return ['Title', 'CreationDate', 'ModDate'].flatMap(key => {
    const value = infoString(ctx, key);
    if (key === 'Title' ? value?.trim() : value && pdfDateToIso(value)) return [];
    return [{ rule: 'DocumentInfo', severity: 'error' as const, clause,
      message: `/Info requires a valid /${key} ${key === 'Title' ? 'text string' : 'PDF date'}.` }];
  });
};

const trappedRule: Rule = (ctx) => {
  const info = infoDict(ctx);
  const v = info ? ctx.R(info.get('Trapped')) : undefined;
  const val = isName(v) ? v.name : undefined;
  if (val === 'True' || val === 'False') return [];
  return [{ rule: 'Trapped', severity: 'error', clause: 'ISO 15930-4 §6.2',
    message: val === undefined
      ? '/Info has no /Trapped key; PDF/X requires /True or /False.'
      : `/Info /Trapped is /${val}; PDF/X requires /True or /False.` }];
};

/** A rectangle normalized to [llx, lly, urx, ury], or undefined. */
function rect(ctx: XCtx, v: PdfObject | undefined): [number, number, number, number] | undefined {
  const a = ctx.R(v);
  if (!isArray(a) || a.length !== 4) return undefined;
  const n = a.map((e) => ctx.R(e)).filter((e): e is number => typeof e === 'number');
  if (n.length !== 4) return undefined;
  return [Math.min(n[0], n[2]), Math.min(n[1], n[3]), Math.max(n[0], n[2]), Math.max(n[1], n[3])];
}

/** Normalize a number[] box (from the inheriting Page accessors). */
function norm(b: number[]): [number, number, number, number] | undefined {
  if (b.length !== 4) return undefined;
  return [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])];
}

/** True when `inner` lies within `outer` (a half-point tolerance absorbs rounding). */
function within(inner: [number, number, number, number], outer: [number, number, number, number]): boolean {
  const t = 0.5;
  return inner[0] >= outer[0] - t && inner[1] >= outer[1] - t
    && inner[2] <= outer[2] + t && inner[3] <= outer[3] + t;
}

const pageGeometryRule: Rule = (ctx) => {
  const issues: ValidationIssue[] = [];
  for (const page of ctx.doc.Pages) {
    // Presence must come from the page's own dict: the Page accessors fall back
    // to CropBox, so they can never report a box as absent.
    const trim = page.Dict.get('TrimBox');
    const art = page.Dict.get('ArtBox');
    if (trim === undefined && art === undefined) {
      issues.push({ rule: 'PageGeometry', severity: 'error', clause: 'ISO 15930-7 §6.4', page,
        message: 'Page has neither /TrimBox nor /ArtBox; PDF/X requires one.' });
      continue;
    }
    if (trim !== undefined && art !== undefined) {
      issues.push({ rule: 'PageGeometry', severity: 'error', clause: 'ISO 15930-7 §6.4', page,
        message: 'Page has both /TrimBox and /ArtBox; PDF/X permits only one.' });
    }
    const media = norm(page.MediaBox);
    const bleed = rect(ctx, page.Dict.get('BleedBox'));
    if (media && bleed && !within(bleed, media)) {
      issues.push({ rule: 'PageGeometry', severity: 'error', clause: 'ISO 15930-7 §6.4', page,
        message: 'Page /BleedBox extends outside the /MediaBox.' });
    }
    const t = rect(ctx, trim) ?? rect(ctx, art);
    const outer = bleed ?? media;
    if (t && outer && !within(t, outer)) {
      issues.push({ rule: 'PageGeometry', severity: 'error', clause: 'ISO 15930-7 §6.4', page,
        message: 'Page /TrimBox (or /ArtBox) extends outside the /BleedBox or /MediaBox.' });
    }
  }
  return issues;
};

const versionRule: Rule = (ctx) => {
  // Both historic editions use PDF 1.3 features for print reproduction.
  // The number in the header or catalog does not establish conformance
  // (ISO 15930-3:2002 §5). Check the actual features in the relevant rules.
  if (isHistoric(ctx.level)) {
    // An opened source may require a PDF 1.5 reader to find its objects.
    // The full writer serializes an edited graph with classic xrefs by default.
    if (!ctx.doc.isModifiedInternal() && hasPrimaryXrefStream(ctx.doc.Revisions)) {
      return [{ rule: 'Version', severity: 'error',
        message: 'A primary cross-reference stream requires PDF 1.5. Use a standalone save with a classic table.' }];
    }
    return [];
  }
  const ceiling = isLegacy(ctx.level) ? 1.4 : 1.6;
  const over = (v: string | undefined): boolean => v !== undefined && Number(v) > ceiling + 1e-9;
  if (over(ctx.doc.headerVersion()) || over(nameOf(ctx, ctx.catalog, 'Version'))) {
    return [{ rule: 'Version', severity: 'error', clause: 'ISO 15930-4 §6.1',
      message: `PDF version exceeds the ${xVersionString(ctx.level)} ceiling (${ceiling}).` }];
  }
  return [];
};

const JP2_SIGNATURE = [0, 0, 0, 12, 0x6a, 0x50, 0x20, 0x20, 13, 10, 0x87, 10];

/** ISO 15930-7:2010 §6.27. Inspect the container without decoding pixels or
 * treating the decoder's own precision and coding limits as PDF/X rules. */
function jpeg2000Problem(ctx: XCtx, stream: PdfStream): string | undefined {
  try {
    const { bytes, terminal } = imagePayload(ctx.doc, stream);
    if (terminal?.name !== 'JPXDecode') return 'Another image codec precedes /JPXDecode.';
    if (!JP2_SIGNATURE.every((byte, i) => bytes[i] === byte))
      return 'JPEG 2000 requires a file signature box. A bare codestream is insufficient.';
    const { header, codestream } = readJp2(bytes);
    const { ihdr, colr, cmap, cdef } = header;
    if (!ihdr || ihdr.length !== 14 || codestream[0] !== 0xff || codestream[1] !== 0x4f)
      return 'JPEG 2000 requires a boxed image header and codestream.';
    if (header.multipleColors) return 'JPEG 2000 declares more than one colour space.';
    if (colr?.[0] === 1) {
      if (colr.length < 7) return 'Incomplete JPEG 2000 enumerated colour space.';
      if (new DataView(colr.buffer, colr.byteOffset + 3, 4).getUint32(0) === 19)
        return 'JPEG 2000 enumerated colour space 19 (CIEJab) is prohibited.';
    }
    // Count mapped channels, excluding opacity. A palette may expand one
    // codestream component into three colours and alpha is not a colour.
    let colors = cmap ? cmap.length / 4 : ihdr[8] * 256 + ihdr[9];
    if (cdef) {
      for (let i = 2; i + 6 <= cdef.length; i += 6) {
        const type = cdef[i + 2] * 256 + cdef[i + 3];
        if (type === 1 || type === 2) colors--;
      }
    }
    if (![1, 3, 4].includes(colors)) return 'JPEG 2000 requires one, three or four colour channels.';
  } catch (e) {
    rethrowLimit(e);
    return 'Cannot read the JPEG 2000 container or its preceding filters.';
  }
}

const filtersRule: Rule = (ctx) => {
  const banned = new Set(['BrotliDecode', 'LZWDecode', ...(isLegacy(ctx.level) ? ['JPXDecode'] : [])]);
  if (!isLegacy(ctx.level)) banned.add('Crypt');
  if (isHistoric(ctx.level)) banned.add('JBIG2Decode');
  const issues: ValidationIssue[] = [];
  for (const [object, obj] of allObjects(ctx)) {
    if (!isStream(obj)) continue;
    const filters = filterNames(obj.dict, ctx.R);
    const hit = filters.find(f => banned.has(f));
    if (hit) {
      issues.push({ rule: 'Filters', severity: 'error', object,
        clause: isLegacy(ctx.level) ? 'ISO 15930-4 §6.1' : 'ISO 15930-7:2010 §6.8',
        message: `Stream uses the prohibited /${hit} filter.` });
    } else if (filters.includes('JPXDecode') && nameOf(ctx, obj.dict, 'Subtype') === 'Image') {
      const message = jpeg2000Problem(ctx, obj);
      if (message) issues.push({ rule: 'JPEG2000', severity: 'error', object, clause: 'ISO 15930-7:2010 §6.27', message });
    }
  }
  if (isHistoric(ctx.level)) {
    for (const { page, inlineImageFilters } of pageScans(ctx, true)) {
      for (const filter of inlineImageFilters.filter(f => banned.has(f))) {
        issues.push({ rule: 'Filters', severity: 'error', page,
          message: `Inline image uses the prohibited /${filter} filter.` });
      }
    }
  }
  return issues;
};

const encryptionRule: Rule = (ctx) =>
  ctx.doc.trailer.get('Encrypt') === undefined ? [] : [{
    rule: 'Encryption', severity: 'error', clause: 'ISO 15930-4 §6.1',
    message: 'Document is encrypted; PDF/X forbids encryption.',
  }];

const fileIdRule: Rule = (ctx) => {
  const id = ctx.doc.trailer.get('ID');
  const valid = isArray(id) && id.length === 2
    && (!isHistoric(ctx.level) || id.every(s => isString(s) && s.bytes.length > 0));
  return valid ? [] : [{
    rule: 'FileID', severity: 'error', clause: 'ISO 15930-4 §6.1',
    message: 'Trailer requires an /ID array containing two file identifiers.',
  }];
};

const externalStreamRule: Rule = (ctx) =>
  allObjects(ctx).flatMap(([object, obj]) =>
    isStream(obj) && obj.dict.get('F') !== undefined
      ? [{ rule: 'ExternalStream', severity: 'error' as const, clause: 'ISO 15930-4 §6.1', object,
          message: 'Stream references external file data (/F); PDF/X requires embedded data.' }]
      : []);

const xobjectRule: Rule = (ctx) =>
  allObjects(ctx).flatMap(([object, obj]) => {
    if (!isStream(obj)) return [];
    const sub = nameOf(ctx, obj.dict, 'Subtype');
    if (sub === 'PS' || obj.dict.get('PS') !== undefined) {
      return [{ rule: 'PostScriptXObject', severity: 'error' as const, clause: 'ISO 15930-4 §6.2', object,
        message: 'PostScript XObjects are prohibited in PDF/X.' }];
    }
    if (sub === 'Form' && obj.dict.get('Ref') !== undefined) {
      return [{ rule: 'ReferenceXObject', severity: 'error' as const, clause: 'ISO 15930-4 §6.2', object,
        message: 'Reference XObjects (/Ref) are prohibited in PDF/X.' }];
    }
    return [];
  });

const fontEmbeddedRule: Rule = (ctx) =>
  enumerateFonts(ctx).flatMap(({ ref: object, dict }) => {
    const sub = nameOf(ctx, dict, 'Subtype');
    if (sub === 'Type0') {
      const desc = descendantFont(ctx, dict);
      const ok = desc && hasFontProgram(ctx, desc.get('FontDescriptor'));
      return ok ? [] : [{
        rule: 'FontEmbedded', severity: 'error' as const, clause: 'ISO 15930-4 §6.2', object,
        message: `Type0 font '${nameOf(ctx, dict, 'BaseFont') ?? '?'}' has no embedded descendant font program.` }];
    }
    if (sub === 'Type3') return []; // Type3 glyphs are content streams; no font program.
    return hasFontProgram(ctx, dict.get('FontDescriptor')) ? [] : [{
      rule: 'FontEmbedded', severity: 'error' as const, clause: 'ISO 15930-4 §6.2', object,
      message: `Font '${nameOf(ctx, dict, 'BaseFont') ?? '?'}' is not embedded; PDF/X requires every font embedded.` }];
  });

// ---- color -----------------------------------------------------------------

/** The component count of the output-intent profile, or undefined when the
 *  profile is not embedded (the registered-name and 4p forms). */
export function intentComponents(ctx: XCtx): number | undefined {
  const oi = pdfxOutputIntent(ctx);
  if (!oi) return undefined;
  const profile = ctx.R(oi.get('DestOutputProfile'));
  if (!isStream(profile)) return undefined;
  const n = ctx.R(profile.dict.get('N'));
  return typeof n === 'number' ? n : undefined;
}

/** Spaces X-1a forbids outright: everything but CMYK, Gray, and spot color. */
const X1A_PROHIBITED = new Set(['DeviceRGB', 'CalRGB', 'Lab', 'ICCBased']);

const prohibitedColorRule: Rule = (ctx) => {
  if (pdfXFamily(ctx.level) !== '1a') return [];
  return pageScans(ctx, isHistoric(ctx.level)).flatMap((s) => {
    const hits = [...s.colorSpaces].filter((c) => X1A_PROHIBITED.has(c) || (ctx.level === '1a:2001' && c === 'CalGray'));
    return hits.length === 0 ? [] : [{
      rule: 'ProhibitedColor', severity: 'error' as const, clause: 'ISO 15930-4 §6.3', page: s.page,
      message: `Page uses ${hits.join(', ')}; PDF/X-1a permits only DeviceGray, DeviceCMYK, Separation and DeviceN.`,
    }];
  });
};

const colorWithoutIntentRule: Rule = (ctx) => {
  // Our ICC registry table contains CMYK conditions only. DeviceGray
  // refers to their black separation (ISO 15930-3:2002 §6.2.4).
  let n = intentComponents(ctx);
  if (ctx.level === '3:2002' && n === undefined) {
    const oi = pdfxOutputIntent(ctx);
    const id = ctx.R(oi?.get('OutputConditionIdentifier'));
    if (isString(id) && isRegisteredCondition(decodePdfText(id.bytes))) n = 4;
  }
  if (n === undefined) return []; // no embedded profile ⇒ nothing to disagree with
  const wanted = n === 4 ? 'DeviceCMYK' : n === 3 ? 'DeviceRGB'
    : ctx.level === '3:2002' && n === 1 ? 'DeviceGray' : undefined;
  if (wanted === undefined) return [];
  const other = ctx.level === '3:2002'
    ? ['DeviceGray', 'DeviceCMYK', 'DeviceRGB'].filter(c => c !== wanted && !(c === 'DeviceGray' && n === 4))
    : [wanted === 'DeviceCMYK' ? 'DeviceRGB' : 'DeviceCMYK'];
  return pageScans(ctx, isHistoric(ctx.level)).flatMap((s) =>
    other.filter(color => s.colorSpaces.has(color)).map(color => ({
      rule: 'ColorWithoutIntent', severity: 'error' as const,
      clause: ctx.level === '3:2002' ? 'ISO 15930-3:2002 §6.2' : 'ISO 15930-6 §6.3', page: s.page,
      message: `Page uses ${color} but the output intent describes a ${wanted} condition.`,
    })));
};

const outputIntentColorRule: Rule = (ctx) => {
  if (pdfXFamily(ctx.level) !== '1a') return [];
  const n = intentComponents(ctx);
  if (ctx.level === '1a:2001' && n !== undefined && n !== 4) {
    return [{ rule: 'OutputIntentColor', severity: 'error', clause: 'ISO 15930-1:2001 §6.3',
      message: 'PDF/X-1a:2001 requires a CMYK output condition.' }];
  }
  if (n === undefined || n === 4 || n === 1) return [];
  return [{ rule: 'OutputIntentColor', severity: 'error', clause: 'ISO 15930-4 §6.3',
    message: `Output-intent profile has /N ${n}; PDF/X-1a requires a CMYK (4) or Gray (1) condition.` }];
};

// ---- transparency, layers, embedded files ----------------------------------

const transparencyRule: Rule = (ctx) => {
  if (!isLegacy(ctx.level)) return []; // X-4 permits live transparency
  const issues: ValidationIssue[] = [];
  for (const [object, obj] of allObjects(ctx)) {
    const dict = isStream(obj) ? obj.dict : isDict(obj) ? obj : undefined;
    if (!dict) continue;
    if (isHistoric(ctx.level) && nameOf(ctx, dict, 'Subtype') === 'Image'
      && isStream(ctx.R(dict.get('SMask')))) {
      issues.push({ rule: 'Transparency', severity: 'error', object,
        message: 'An image /SMask uses PDF 1.4 transparency.' });
    }
    const grp = ctx.R(dict.get('Group'));
    if (isDict(grp) && nameOf(ctx, grp, 'S') === 'Transparency') {
      issues.push({ rule: 'Transparency', severity: 'error', clause: 'ISO 15930-4 §6.4', object,
        message: `Transparency group is prohibited in ${xVersionString(ctx.level)}.` });
    }
  }
  for (const { ref: object, dict } of extGStates(ctx)) {
    // Presence must be checked on the raw dict: doc.resolve(undefined) returns
    // null, so resolving first would make every absent key look present.
    const sm = dict.get('SMask') === undefined ? undefined : ctx.R(dict.get('SMask'));
    if (sm !== undefined && !(isName(sm) && sm.name === 'None')) {
      issues.push({ rule: 'Transparency', severity: 'error', clause: 'ISO 15930-4 §6.4', object,
        message: 'ExtGState /SMask other than /None implies transparency.' });
    }
    const bm = blendModeName(ctx, dict);
    if (bm && bm !== 'Normal' && bm !== 'Compatible') {
      issues.push({ rule: 'Transparency', severity: 'error', clause: 'ISO 15930-4 §6.4', object,
        message: `ExtGState blend mode '${bm}' implies transparency.` });
    }
    for (const k of ['CA', 'ca']) {
      const v = ctx.R(dict.get(k));
      if (typeof v === 'number' && v < 1) {
        issues.push({ rule: 'Transparency', severity: 'error', clause: 'ISO 15930-4 §6.4', object,
          message: `ExtGState /${k} ${v} (< 1) implies transparency.` });
      }
    }
  }
  return issues;
};

const optionalContentRule: Rule = (ctx) => {
  // This checks the catalog only. Marked blocks can survive the
  // removal of /OCProperties during legacy conversion (y9pg).
  if (!isLegacy(ctx.level)) return [];
  if (ctx.catalog.get('OCProperties') === undefined) return [];
  return [{ rule: 'OptionalContent', severity: 'error', clause: 'ISO 15930-4 §6.1',
    message: `Optional content (/OCProperties) is prohibited in ${xVersionString(ctx.level)}.` }];
};

function checkEmbeddedSpecs(ctx: XCtx): ValidationIssue[] {
  const seen = new Set<PdfDict>();
  const issues: ValidationIssue[] = [];
  const check = (raw: PdfObject | undefined) => {
    const spec = ctx.R(raw);
    if (isDict(spec)) {
      if (seen.has(spec)) return;
      seen.add(spec);
      if (hasEmbeddedStream(ctx.doc, spec)) return;
    }
    issues.push({ rule: 'EmbeddedFiles', severity: 'error', clause: 'ISO 15930-7:2010 §6.7',
      object: isRef(raw) ? raw : undefined, message: 'File specification requires an /EF dictionary referencing embedded file data.' });
  };
  // /Type is optional. Check the two attachment locations explicitly before
  // looking for other typed specifications in the live graph.
  const names = ctx.R(ctx.catalog.get('Names'));
  if (isDict(names)) for (const [, value] of nameTreeEntries(ctx.doc, names.get('EmbeddedFiles'))) check(value);
  for (const { dict } of eachAnnotation(ctx)) {
    if (nameOf(ctx, dict, 'Subtype') === 'FileAttachment') check(dict.get('FS'));
  }
  const profile = ctx.level === '4p' ? ctx.R(pdfxOutputIntent(ctx)?.get('DestOutputProfileRef')) : undefined;
  for (const dict of reachableContainers(ctx.doc)) {
    if (isDict(dict) && dict !== profile && nameOf(ctx, dict, 'Type') === 'Filespec') check(dict);
  }
  return issues;
}

const embeddedFilesRule: Rule = (ctx) => {
  if (!isLegacy(ctx.level)) return checkEmbeddedSpecs(ctx);
  // /FileAttachment annotations are the annotationsRule's business; reporting
  // them here too would surface one defect under two rule ids.
  const names = ctx.R(ctx.catalog.get('Names'));
  if (!isDict(names) || names.get('EmbeddedFiles') === undefined) return [];
  return [{ rule: 'EmbeddedFiles', severity: 'error', clause: 'ISO 15930-4 §6.1',
    message: `Embedded files are prohibited in ${xVersionString(ctx.level)}.` }];
};

/** Halftone dictionary types PDF/X permits. */
const ALLOWED_HALFTONE_TYPES = new Set([1, 5]);

const transferHalftoneRule: Rule = (ctx) => {
  const issues: ValidationIssue[] = [];
  for (const { ref: object, dict } of extGStates(ctx)) {
    for (const k of ['TR', 'TR2']) {
      if (dict.get(k) === undefined) continue; // see the /SMask note above
      const v = ctx.R(dict.get(k));
      if (!(isName(v) && v.name === 'Default')) {
        issues.push({ rule: 'TransferHalftone', severity: 'error', clause: 'ISO 15930-4 §6.2', object,
          message: `ExtGState /${k} transfer function is prohibited in PDF/X.` });
      }
    }
    if (dict.get('HTP') !== undefined) {
      issues.push({ rule: 'TransferHalftone', severity: 'error', clause: 'ISO 15930-4 §6.2', object,
        message: 'ExtGState /HTP is prohibited in PDF/X.' });
    }
    const ht = ctx.R(dict.get('HT'));
    const htDict = isStream(ht) ? ht.dict : isDict(ht) ? ht : undefined;
    if (htDict) {
      const t = ctx.R(htDict.get('HalftoneType'));
      if (typeof t === 'number' && !ALLOWED_HALFTONE_TYPES.has(t)) {
        issues.push({ rule: 'TransferHalftone', severity: 'error', clause: 'ISO 15930-4 §6.2', object,
          message: `Halftone type ${t} is prohibited; PDF/X permits types 1 and 5.` });
      }
    }
  }
  return issues;
};

// ---- annotations and actions -----------------------------------------------

const PROHIBITED_ANNOTS = new Set(['Movie', 'Sound', 'Screen', '3D', 'RichMedia']);

/** X-4 checks the embedded payload and placement separately (§6.7, §6.17). */
function annotProhibited(ctx: XCtx, subtype: string): boolean {
  if (PROHIBITED_ANNOTS.has(subtype)) return true;
  return subtype === 'FileAttachment' && isLegacy(ctx.level);
}

/** True when the two rectangles share any area. */
function overlaps(a: [number, number, number, number], b: [number, number, number, number]): boolean {
  return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
}

const annotationsRule: Rule = (ctx) => {
  const issues: ValidationIssue[] = [];
  for (const { ref: object, dict, page } of eachAnnotation(ctx)) {
    const sub = nameOf(ctx, dict, 'Subtype');
    if (sub !== undefined && annotProhibited(ctx, sub)) {
      issues.push({ rule: 'Annotations', severity: 'error', clause: 'ISO 15930-4 §6.5', object, page,
        message: `Annotation subtype /${sub} is prohibited in ${xVersionString(ctx.level)}.` });
      continue;
    }
    if (sub === 'Popup' || sub === 'Link') continue; // no printed mark of their own
    const r = rect(ctx, dict.get('Rect'));
    const finished = rect(ctx, page.Dict.get('TrimBox')) ?? rect(ctx, page.Dict.get('ArtBox'));
    // ISO 15930-7 §6.17 allows a printer's mark in the bleed margin.
    const zone = sub === 'PrinterMark' ? finished : rect(ctx, page.Dict.get('BleedBox')) ?? finished;
    if (r && zone && overlaps(r, zone)) {
      issues.push({ rule: 'Annotations', severity: 'error', object, page,
        clause: isLegacy(ctx.level) ? 'ISO 15930-4 §6.5' : 'ISO 15930-7:2010 §6.17',
        message: sub === 'PrinterMark' ? 'Printer mark /Rect overlaps the finished page area.'
          : 'Annotation /Rect overlaps the trim/bleed area; PDF/X requires annotations outside it.' });
    }
  }
  return issues;
};

const PROHIBITED_ACTIONS = new Set([
  'JavaScript', 'Launch', 'Movie', 'Sound', 'ImportData', 'ResetForm', 'URI',
]);

/** Every /S action type reachable from `actionObj` through /Next chains. */
function collectActionTypes(ctx: XCtx, actionObj: PdfObject | undefined, seen = new Set<PdfDict>()): string[] {
  const a = ctx.R(actionObj);
  if (!isDict(a) || seen.has(a)) return [];
  seen.add(a);
  const out: string[] = [];
  const s = nameOf(ctx, a, 'S');
  if (s !== undefined) out.push(s);
  const next = ctx.R(a.get('Next'));
  if (isArray(next)) for (const n of next) out.push(...collectActionTypes(ctx, n, seen));
  else if (isDict(next)) out.push(...collectActionTypes(ctx, a.get('Next'), seen));
  return out;
}

const actionsRule: Rule = (ctx) => {
  const issues: ValidationIssue[] = [];
  const check = (obj: PdfObject | undefined, where: string): void => {
    for (const t of collectActionTypes(ctx, obj)) {
      if (PROHIBITED_ACTIONS.has(t)) {
        issues.push({ rule: 'Actions', severity: 'error', clause: 'ISO 15930-4 §6.5',
          message: `${where} uses the prohibited /${t} action.` });
      }
    }
  };
  check(ctx.catalog.get('OpenAction'), 'Catalog /OpenAction');
  const aa = ctx.R(ctx.catalog.get('AA'));
  if (isDict(aa)) for (const v of aa.values()) check(v, 'Catalog /AA');
  for (const { dict } of eachAnnotation(ctx)) {
    check(dict.get('A'), 'Annotation /A');
    const annotAa = ctx.R(dict.get('AA'));
    if (isDict(annotAa)) for (const v of annotAa.values()) check(v, 'Annotation /AA');
  }
  return issues;
};

const RULES: Rule[] = [
  identificationRule, outputIntentRule, historicInfoRule,
  trappedRule, pageGeometryRule, versionRule, filtersRule,
  encryptionRule, fileIdRule, externalStreamRule, xobjectRule, fontEmbeddedRule,
  prohibitedColorRule, colorWithoutIntentRule, outputIntentColorRule,
  transparencyRule, optionalContentRule, embeddedFilesRule, transferHalftoneRule,
  annotationsRule, actionsRule,
];
