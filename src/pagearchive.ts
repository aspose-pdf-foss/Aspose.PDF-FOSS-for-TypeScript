import type { Document, ExtractPagesOptions } from './document.js';
import { sha256 } from './crypto.js';
import { PdfParseError, UnsupportedFeatureError, rethrowLimit } from './errors.js';
import { LoadLimits } from './loadlimits.js';
import { splitPageGroups, type SplitByOptions } from './pagesegments.js';
import { IMAGE_FORMATS, renderPageToPng, type ImageFormat, type ImageOptions } from './raster.js';
import { MAX_ZIP_BYTES, MAX_ZIP_ENTRIES, ZIP_END_RECORD_BYTES, storedZipEntryBytes, writeZip, type ZipEntry } from './zip.js';
import { openZip } from './zipread.js';

type ArchiveMode = 'pdf' | 'split' | 'render';

export interface PageArchiveReadOptions {
  /** ZIP input and decoding limits. Default: LoadLimits.defaults. */
  limits?: LoadLimits;
}

export type PageArchiveOptions = {
  /** Archive and raster output limits. Default: the source document's LoadLimits. */
  limits?: LoadLimits;
} & (
  | {
      kind?: 'pdf';
      /** 1-based selection in output order. Repeats are allowed. Default: every page. */
      pages?: readonly number[];
      /** One PDF per page (default) or one PDF for the entire selection. */
      group?: 'page' | 'selection';
      /** Forwarded to ExtractPages per member. Only the first occurrence
       * of a repeated tagged page in a single PDF retains its structure. */
      extract?: ExtractPagesOptions;
    }
  /** One PDF per segment using SplitBy boundaries and blank-page rules. */
  | { kind: 'split'; split: SplitByOptions }
  /** One image per requested occurrence. Defaults to PNG for every page. */
  | { kind: 'render'; pages?: readonly number[]; image?: ImageOptions }
);

/** A member's archive path, source selection, encoding, and integrity fields. */
export interface PageArchiveEntry {
  path: string;
  /** 1-based source page numbers, in order within this file. */
  sourcePages: number[];
  format: 'pdf' | ImageFormat;
  size: number;
  sha256: string;
}

/** Wire format for manifest.json. Files are listed in output order. */
export interface PageArchiveManifest {
  kind: 'pages';
  version: 1;
  mode: ArchiveMode;
  files: PageArchiveEntry[];
}

export interface PageArchive {
  manifest: PageArchiveManifest;
  /** Verified member bytes, keyed by ZIP path in manifest order. */
  files: ReadonlyMap<string, Uint8Array>;
}

const manifestPath = 'manifest.json';
const hash = (bytes: Uint8Array) => Buffer.from(sha256(bytes)).toString('hex');
const directories: Record<ArchiveMode, string> = { pdf: 'pages', split: 'segments', render: 'renders' };

function memberPath(mode: ArchiveMode, index: number, format: PageArchiveEntry['format']): string {
  return `${directories[mode]}/${String(index + 1).padStart(5, '0')}.${format === 'jpeg' ? 'jpg' : format}`;
}

function selectPages(doc: Document, pages: readonly number[] | undefined): number[] {
  if (pages === undefined) return doc.Pages.map(page => page.Number);
  const selected: number[] = [];
  for (const number of pages) {
    if (!Number.isSafeInteger(number) || number < 1 || number > doc.Pages.length)
      throw new RangeError(`ExportPageArchive: page ${number} out of range (1..${doc.Pages.length})`);
    selected.push(number);
  }
  return selected;
}

function imageFormat(value: unknown): value is ImageFormat {
  return IMAGE_FORMATS.some(format => format === value);
}

function checkEntryCount(limits: LoadLimits, fileCount: number): void {
  limits.enforce('maxContainerItems', fileCount + 1, 'page archive ZIP entries');
  if (fileCount >= MAX_ZIP_ENTRIES)
    throw new RangeError(`page archive holds at most ${MAX_ZIP_ENTRIES - 1} files without ZIP64`);
}

export function writePageArchive(
  doc: Document, options: PageArchiveOptions,
  savePdf: (copy: Document, checkBytes: (length: number) => void) => Uint8Array,
): Uint8Array {
  const mode = options.kind ?? 'pdf';
  if (mode !== 'pdf' && mode !== 'split' && mode !== 'render')
    throw new RangeError('ExportPageArchive: kind must be pdf, split, or render');
  const limits = options.limits ?? doc.loadLimits;
  const image = options.kind === 'render' ? { ...options.image } : undefined;
  const format: PageArchiveEntry['format'] = image ? image.format ?? 'png' : 'pdf';
  if (image && !imageFormat(format))
    throw new UnsupportedFeatureError(`unsupported image format ${JSON.stringify(format)}`);

  let groups: number[][];
  let extract: ExtractPagesOptions | undefined;
  if (options.kind === 'split') {
    groups = splitPageGroups(doc, options.split);
    checkEntryCount(limits, groups.length);
  } else {
    const group = options.kind === 'render' ? 'page' : options.group ?? 'page';
    if (group !== 'page' && group !== 'selection')
      throw new RangeError('ExportPageArchive: group must be page or selection');
    if (options.pages !== undefined && !Array.isArray(options.pages))
      throw new TypeError('ExportPageArchive: pages must be an array');
    const count = options.pages?.length ?? doc.Pages.length;
    checkEntryCount(limits, group === 'selection' ? Math.min(count, 1) : count);
    if (group === 'selection') limits.enforce('maxContainerItems', count, 'page archive source pages');
    const selected = selectPages(doc, options.pages);
    groups = group === 'selection' && selected.length ? [selected] : selected.map(number => [number]);
    if (options.kind !== 'render') extract = options.extract;
  }
  const files = groups.map((sourcePages, index): PageArchiveEntry => {
    limits.enforce('maxContainerItems', sourcePages.length, 'page archive source pages');
    return { path: memberPath(mode, index, format), sourcePages, format, size: 0, sha256: '0'.repeat(64) };
  });
  const manifest: PageArchiveManifest = { kind: 'pages', version: 1, mode, files };
  const zipOverhead = files.reduce((total, { path }) => total + storedZipEntryBytes(path, 0),
    ZIP_END_RECORD_BYTES + storedZipEntryBytes(manifestPath, 0));
  const checkArchiveBytes = (manifestBytes: number, memberBytes: number) => {
    limits.enforce('maxDecodedStreamBytes', manifestBytes, 'page archive manifest.json');
    const decoded = manifestBytes + memberBytes;
    limits.enforce('maxTotalDecodedBytes', decoded, 'page archive members');
    const zipBytes = zipOverhead + decoded;
    limits.enforce('maxFileBytes', zipBytes, 'page archive ZIP');
    if (zipBytes > MAX_ZIP_BYTES) throw new RangeError('a ZIP archive cannot exceed 4 GB without ZIP64');
  };

  // Paths and hashes have fixed lengths. Replacing a size of 0 with the
  // measured byte count grows the manifest only by the additional digits.
  let manifestBytes = Buffer.byteLength(JSON.stringify(manifest), 'utf8');
  let memberBytes = 0;
  checkArchiveBytes(manifestBytes, memberBytes);
  const batch = image?.backend && files.length ? doc.rasterSnapshot() : undefined;
  const source = batch?.source ?? doc;
  const renderPages = image && files.map(file => source.Pages[file.sourcePages[0] - 1]);

  const parts: ZipEntry[] = [];
  for (const [index, member] of files.entries()) {
    const checkBytes = (length: number) => {
      limits.enforce('maxDecodedStreamBytes', length, `page archive ${member.path}`);
      checkArchiveBytes(manifestBytes + String(length).length - 1, memberBytes + length);
    };
    const page = renderPages?.[index];
    const bytes = page ? renderPageToPng(source, page, image, { limits, checkBytes }, batch?.pdf)
      : savePdf(doc.ExtractPages(member.sourcePages, extract), checkBytes);
    checkBytes(bytes.length);
    memberBytes += bytes.length;
    manifestBytes += String(bytes.length).length - 1;
    member.size = bytes.length;
    member.sha256 = hash(bytes);
    parts.push({ path: member.path, bytes, method: 'store' });
  }
  parts.unshift({ path: manifestPath, bytes: new TextEncoder().encode(JSON.stringify(manifest)), method: 'store' });
  return writeZip(parts);
}

function invalid(reason: string): never {
  throw new PdfParseError(`page archive: ${reason}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isArchiveEntry(file: unknown, mode: ArchiveMode, index: number, limits: LoadLimits): file is PageArchiveEntry {
  if (!isRecord(file)) return false;
  const { path, format, size, sha256, sourcePages } = file;
  if (!Array.isArray(sourcePages) || sourcePages.length === 0) return false;
  limits.enforce('maxContainerItems', sourcePages.length, 'page archive source pages');
  if (mode === 'render' ? !imageFormat(format) || sourcePages.length !== 1 : format !== 'pdf') return false;
  return (format === 'pdf' || imageFormat(format)) && path === memberPath(mode, index, format)
    && typeof size === 'number' && Number.isSafeInteger(size) && size >= 0
    && typeof sha256 === 'string' && /^[0-9a-f]{64}$/.test(sha256)
    && sourcePages.every(number => Number.isSafeInteger(number) && number >= 1);
}

export function readPageArchive(bytes: Uint8Array, { limits = LoadLimits.defaults }: PageArchiveReadOptions): PageArchive {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('page archive bytes must be a Uint8Array');
  limits.enforce('maxFileBytes', bytes.length, 'page archive ZIP');
  const zip = openZip(bytes, limits);
  if (!zip.has(manifestPath)) invalid('missing manifest.json');
  const json = zip.read(manifestPath);
  let parsed: unknown;
  try { parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(json)); }
  catch (error) { rethrowLimit(error); invalid('manifest.json must contain UTF-8 JSON'); }
  if (!isRecord(parsed) || parsed.kind !== 'pages' || parsed.version !== 1)
    invalid('expected a pages manifest at version 1');
  const { mode, files } = parsed;
  if ((mode !== 'pdf' && mode !== 'split' && mode !== 'render') || !Array.isArray(files))
    invalid('invalid mode or files array');
  if (zip.entries.length !== files.length + 1) invalid('ZIP entries do not match the manifest');

  const sizes = new Map(zip.entries.map(entry => [entry.path, entry.size]));
  const entries = files.map((file, index) => {
    if (!isArchiveEntry(file, mode, index, limits)) invalid(`invalid file descriptor at position ${index + 1}`);
    const size = sizes.get(file.path);
    if (size === undefined) invalid(`missing member ${file.path}`);
    if (size !== file.size) invalid(`size mismatch for ${file.path}`);
    return file;
  });
  const members = new Map<string, Uint8Array>();
  for (const file of entries) {
    const payload = zip.read(file.path);
    if (hash(payload) !== file.sha256) invalid(`SHA-256 mismatch for ${file.path}`);
    members.set(file.path, payload);
  }
  return { manifest: { kind: 'pages', version: 1, mode, files: entries }, files: members };
}
