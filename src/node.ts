import { createOperationControl, type OperationControlOptions } from './checkpoint.js';
import { readFile, mkdir, open, stat } from 'node:fs/promises';
import { constants, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { Document, SEEKABLE_FILE_THRESHOLD, type OpenOptions, type SaveOptions, type SplitOptions } from './document.js';
import { LoadLimits } from './loadlimits.js';
import { Metadata, MetadataUpdate } from './metadata.js';
import { ImageOptions } from './raster.js';
import { imageExtension, imageKey, type SaveImageOptions } from './imagehref.js';
import type { ExportFormDataOptions, ExportJsonOptions, ExportXmlOptions, ImportOptions, ImportReport } from './formdata.js';
import type { MarkdownExportOptions } from './mdexport.js';
import type { DocxOptions } from './docxexport.js';
import { parseHtmlBytes } from './htmltree.js';
import type { HtmlFlowOptions } from './htmlflow.js';
import type { DocxFlowOptions, DocxSkipped } from './wmlimport.js';
import type { FlowOptions } from './flow.js';
import type { NotRendered } from './htmlreport.js';
import type { UnsupportedDeclaration } from './cssprop.js';
import { rethrowLimit } from './errors.js';
import { decodePlainText, type PlainTextOptions } from './plaintext.js';
import type { StdFont } from './metrics.js';
import { writeFileAtomicallyAsync } from './fileoutput.js';

/** Destination policy for Node file helpers. Each output is flushed and
 *  published independently. Earlier files remain if a later write fails. */
export interface FileOutputOptions {
  /** Default true replaces the resolved destination by rename. False uses
   *  a hard link to publish only at an unused name. An occupied name, even
   *  a dangling symbolic link, rejects with EEXIST. Requires hard-link
   *  support for exclusive creation. */
  overwrite?: boolean;
}

function captureFileControl<T extends OperationControlOptions & FileOutputOptions>(options: T) {
  const captured = { signal: options.signal, onProgress: options.onProgress };
  const control = createOperationControl(captured);
  control.checkpoint();
  const { overwrite, ...rest } = options;
  return { captured, control, overwrite, operationOptions: { ...rest, ...captured } };
}

/** Plain-text file import. An embedded font is supplied as bytes, because the
 *  wrapper owns the newly created document. font and fontData are exclusive. */
export interface TextFileOptions extends Omit<PlainTextOptions, 'font'>, FileOutputOptions {
  font?: StdFont;
  fontData?: Uint8Array;
  /** TextDecoder label. Default UTF-8; Unicode BOMs override this label. */
  encoding?: string;
}

/** Decode literal text into a new document and publish it after rendering
 *  and saving succeed. A Unicode BOM overrides `encoding`. Malformed input
 *  and missing glyphs fail before publication. Use `overwrite: false` for
 *  exclusive creation. Progress covers AddPlainText and Save. */
export async function textFileToPdf(inputPath: string, outPath: string,
  options: TextFileOptions = {}): Promise<void> {
  const { captured, control, overwrite, operationOptions } = captureFileControl(options);
  const { font, fontData, encoding, ...layout } = operationOptions;
  if (font !== undefined && fontData !== undefined)
    throw new TypeError('font and fontData are mutually exclusive');
  if (fontData !== undefined && !(fontData instanceof Uint8Array))
    throw new TypeError('fontData must be a Uint8Array');
  LoadLimits.defaults.enforce('maxFileBytes', (await stat(inputPath)).size, inputPath);
  control.checkpoint();
  const bytes = new Uint8Array(await readFile(inputPath));
  control.checkpoint();
  LoadLimits.defaults.enforce('maxFileBytes', bytes.length, inputPath);
  const text = decodePlainText(bytes, encoding);
  const doc = Document.New();
  await doc.AddPlainTextAsync(text, { ...layout, font: fontData === undefined ? font : doc.AddFont(fontData) });
  const output = await doc.SaveAsync(captured);
  control.checkpoint();
  await mkdir(dirname(resolve(outPath)), { recursive: true });
  control.checkpoint();
  await writeFileAtomicallyAsync(outPath, output, overwrite, control.checkpoint);
}

/** Check the size before allocating the input image. Document.Open checks
 * the bytes again, including if the file grew during the read. */
async function readPdfFile(path: string): Promise<Uint8Array> {
  LoadLimits.defaults.enforce('maxFileBytes', (await stat(path)).size, path);
  return new Uint8Array(await readFile(path));
}

/** Apply one set of credentials and limits to each input. Limits also
 *  govern the merged document. Allow for the combined file size when
 *  reopening the output. Use `overwrite: false` for exclusive publication.
 *  Save options describe a full write. Incremental output is unsupported. */
export interface MergePdfFileOptions extends OpenOptions, Omit<SaveOptions, 'incremental'>, FileOutputOptions {}

const mergeOptionNames = {
  password: true, recipient: true, limits: true, compressed: true, linearized: true,
  encrypt: true, streamFilter: true, balancePageTree: true, recalculate: true, overwrite: true,
  signal: true, onProgress: true,
} satisfies Record<keyof MergePdfFileOptions, true>;

async function readMergeInput(path: string, limits: LoadLimits, checkpoint: () => void): Promise<Uint8Array> {
  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const info = await file.stat({ bigint: true });
    if (!info.isFile()) throw new TypeError(`Expected a regular file: ${path}`);
    const size = Number(info.size);
    limits.enforce('maxFileBytes', size, path);
    const bytes = new Uint8Array(size);
    for (let offset = 0; offset < size;) {
      checkpoint();
      const { bytesRead } = await file.read(bytes, offset, Math.min(1024 * 1024, size - offset), offset);
      if (!bytesRead) throw new Error(`Unexpected EOF reading PDF input file: ${path}`);
      offset += bytesRead;
    }
    const current = await file.stat({ bigint: true });
    if (current.size !== info.size || current.mtimeNs !== info.mtimeNs) throw new Error(`PDF input file changed: ${path}`);
    return bytes;
  } finally { await file.close(); }
}

async function eligibleMergePaths(inputs: readonly string[], output: string): Promise<boolean> {
  if (inputs.length < 2) return false;
  const dest = await stat(output, { bigint: true }).catch((error: NodeJS.ErrnoException) => {
    rethrowLimit(error);
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  });
  let total = 0n;
  for (const input of inputs) {
    const file = await stat(input, { bigint: true });
    if (!file.isFile() || (dest && file.dev === dest.dev && file.ino === dest.ino)) return false;
    total += file.size;
  }
  return total >= BigInt(SEEKABLE_FILE_THRESHOLD);
}

/** Merge one or more regular files in order, with Document.Merge semantics.
 *  Buffered and streaming merges take catalog XMP from the first input only
 *  and start without trailer Info. Bookmarks and attachments come from all inputs.
 *  Repeated paths contribute pages and input size once per occurrence.
 *  With at least two inputs totalling 64 MiB or more and a distinct output,
 *  ordinary full writes copy unchanged streams directly from open files.
 *  An output alias, a supplied password (even an empty string), recipient
 *  credentials, compression, linearization, output encryption or stream
 *  filtering selects the buffered path. Keep inputs unchanged until
 *  the promise settles. The helper owns and closes its readers.
 *
 *  Optional recalculation runs once on the combined form. Publication is
 *  staged on both paths. An empty input list raises RangeError. Unknown
 *  options raise TypeError. */
export async function mergePdfFiles(inputPaths: readonly string[], outputPath: string,
  options: MergePdfFileOptions = {}): Promise<void> {
  const { control, overwrite, operationOptions } = captureFileControl(options);
  const { password, recipient, limits = LoadLimits.defaults, ...save } = operationOptions;
  for (const key of Object.keys(options)) {
    if (!Object.hasOwn(mergeOptionNames, key)) throw new TypeError(`mergePdfFiles: unsupported option ${key}`);
  }
  const paths = [...inputPaths];
  if (!paths.length) throw new RangeError('mergePdfFiles requires at least one input');
  const stream = password === undefined && !recipient && !save.compressed && !save.linearized && !save.encrypt
    && !save.streamFilter && await eligibleMergePaths(paths, outputPath);
  const docs: Document[] = [];
  function closeInputs(): void {
    let failure: unknown;
    while (docs.length) {
      try { docs.pop()!.Close(); }
      catch (error) { rethrowLimit(error); failure ??= error; }
    }
    if (failure !== undefined) throw failure;
  }
  try {
    await writeFileAtomicallyAsync(outputPath, async sink => {
      const openOptions = { limits, password, recipient };
      for (const path of paths) {
        control.checkpoint();
        docs.push(stream ? Document.openMergeInput(path, openOptions)
          : Document.Open(await readMergeInput(path, limits, control.checkpoint), openOptions));
        await control.checkpointAsync({ operation: 'mergePdfFiles', phase: 'open', completed: docs.length, total: paths.length });
      }
      const merged = Document.mergeFileInputs(docs, limits, stream);
      control.checkpoint();
      if (stream) {
        await merged.writeMergeToSink(sink, save);
        closeInputs();
        return;
      }
      closeInputs();
      const bytes = await merged.SaveAsync(save);
      control.checkpoint();
      return bytes;
    }, overwrite, control.checkpoint);
  } finally { closeInputs(); }
}

/** Write `page-N.pdf` files into `outDir` in order. A publication failure
 *  stops the split and leaves completed pages in place. */
export async function splitPdfFile(inputPath: string, outDir: string,
  options?: SplitOptions & FileOutputOptions): Promise<string[]> {
  const overwrite = options?.overwrite;
  const input = await readPdfFile(inputPath);
  const docs = Document.Open(input).Split(options);
  await mkdir(outDir, { recursive: true });
  const paths: string[] = [];
  for (let i = 0; i < docs.length; i++) {
    const p = join(outDir, `page-${i + 1}.pdf`);
    await writeFileAtomicallyAsync(p, docs[i].Save(), overwrite);
    paths.push(p);
  }
  return paths;
}

/** Render page `pageIndex` (0-based) using the explicit format or PNG by
 *  default. The destination filename does not select the encoder. */
export async function savePageImageFile(
  inputPath: string,
  pageIndex: number,
  outPath: string,
  options: ImageOptions & FileOutputOptions = {},
): Promise<void> {
  const { operationOptions, control, overwrite } = captureFileControl(options);

  const input = await readPdfFile(inputPath);
  control.checkpoint();
  const doc = Document.Open(input);
  const image = await doc.Pages[pageIndex].ToImageAsync(operationOptions);
  control.checkpoint();
  await writeFileAtomicallyAsync(outPath, image, overwrite, control.checkpoint);
}

/** Image encoding and destination policy for {@link saveImagesFile}. */
export type SaveImagesOptions = SaveImageOptions & FileOutputOptions;

/** An encoding failure, exported as SaveImagesSkipped. File write and
 *  resource-limit failures reject the operation. */
export interface SkippedImage {
  /** 0-based index of the page whose resources reached it. */
  page: number;
  /** Its resource key on that page, e.g. `Im0`. Unique within one resource
   *  dictionary, which is why it names an image here rather than a file. */
  name: string;
  /** What went wrong, from the encoder. */
  reason: string;
}

/** Read a PDF from disk and write every image it embeds into `outDir` as a
 *  file, returning the paths written and the images that could not be.
 *
 *  Names are `img-1`, `img-2`, … in document order, and **the extension always
 *  comes from the media type the encoder reports, never from the source image**
 *  — that one step is what the wrapper exists to get right, since JPEG bytes
 *  written under `.png` give a file no viewer opens. Encoding is
 *  {@link ImageInfo.Save}'s: faithful by default, so an unmasked `DCTDecode`
 *  is extracted byte for byte with no generation loss; pass `format` to force
 *  one. For one-bit DeviceGray scans such as JBIG2, request `format: 'png'`
 *  explicitly to avoid a default encoding failure in `skipped` (sd53).
 *
 *  **One file per DISTINCT picture.** Identity is a hash of the encoded bytes
 *  ({@link imageKey}), not the stream object, so a logo drawn on forty pages —
 *  or a merged document holding forty copies of it — is written once. This is
 *  the rule the Markdown and `.docx` exports already use for the same reason.
 *
 *  A file write failure rejects the call and leaves earlier outputs in place.
 *  Ordinary encoding failures go into `skipped` with a zero-based page
 *  index and resource name. Extraction continues without using a file number.
 *  Resource-limit errors propagate.
 *  The helper creates outDir if necessary. With no images, both result
 *  arrays are empty. Existing unrelated files are left in place.
 *  Set overwrite to false to reject a collision with an existing name.
 *
 *  Only image XObjects are eligible, including nested form resources.
 *  Inline BI … EI operators are enumerated by page.InlineImages. */
export async function saveImagesFile(
  inputPath: string,
  outDir: string,
  options?: SaveImagesOptions,
): Promise<{ written: string[]; skipped: SkippedImage[] }> {
  const overwrite = options?.overwrite;
  const input = await readPdfFile(inputPath);
  const doc = Document.Open(input);
  await mkdir(outDir, { recursive: true });

  const seen = new Set<string>();
  const written: string[] = [];
  const skipped: SkippedImage[] = [];

  const pages = doc.Pages;
  for (let i = 0; i < pages.length; i++) {
    for (const image of pages[i].Images) {
      let enc;
      try {
        enc = image.Save(options);
      } catch (e) { rethrowLimit(e);
        skipped.push({ page: i, name: image.Name, reason: (e as Error).message });
        continue;
      }
      const key = imageKey(enc.bytes);
      if (seen.has(key)) continue;
      seen.add(key);
      const p = join(outDir, `img-${written.length + 1}.${imageExtension(enc.mediaType)}`);
      await writeFileAtomicallyAsync(p, enc.bytes, overwrite);
      written.push(p);
    }
  }
  return { written, skipped };
}

/** Read a PDF from disk, export it to Markdown, and write it to `outPath`.
 *
 *  The default writes one file with inline images. With `images: 'external'`
 *  each distinct encoded image is written relative to the Markdown file,
 *  for example `images/img-1.png`. Returns all paths, Markdown first.
 *  `overwrite` defaults to true for each destination. A failed image write
 *  leaves the published Markdown and any earlier images in place. */
export async function saveMarkdownFile(
  inputPath: string,
  outPath: string,
  options: MarkdownExportOptions & FileOutputOptions = {},
): Promise<string[]> {
  const { operationOptions, control, overwrite } = captureFileControl(options);

  const input = await readPdfFile(inputPath);
  control.checkpoint();
  const { markdown, images } = await Document.Open(input).ToMarkdownAssetsAsync(operationOptions);
  const base = dirname(outPath);
  await mkdir(base, { recursive: true });
  control.checkpoint();
  await writeFileAtomicallyAsync(outPath, markdown, overwrite, control.checkpoint);
  const written = [outPath];
  for (const img of images) {
    const p = join(base, img.path);
    await mkdir(dirname(p), { recursive: true });
    control.checkpoint();
    await writeFileAtomicallyAsync(p, img.bytes, overwrite, control.checkpoint);
    written.push(p);
  }
  return written;
}

/** Read a PDF from disk, export it to a `.docx`, and write it to `outPath`.
 *
 *  Unlike `saveMarkdownFile` there are no sidecar files to write: a `.docx`
 *  carries its own images inside the package. */
export async function saveDocxFile(
  inputPath: string, outPath: string, options: DocxOptions & FileOutputOptions = {},
): Promise<void> {
  const { operationOptions, control, overwrite } = captureFileControl(options);

  const input = await readPdfFile(inputPath);
  control.checkpoint();
  const output = await Document.Open(input).ToDocxAsync(operationOptions);
  control.checkpoint();
  await mkdir(dirname(outPath), { recursive: true });
  control.checkpoint();
  await writeFileAtomicallyAsync(outPath, output, overwrite, control.checkpoint);
}

/** Read a PDF from disk and return its document metadata (/Info). */
export async function readMetadataFile(inputPath: string): Promise<Metadata> {
  const input = await readPdfFile(inputPath);
  return Document.Open(input).GetMetadata();
}

/**
 * Apply Document.SetMetadata and write the result to `outputPath`. Shared
 * Info fields also update XMP. Undefined leaves a field unchanged and
 * null deletes it.
 */
export async function updateMetadataFile(
  inputPath: string,
  outputPath: string,
  update: MetadataUpdate,
  { overwrite }: FileOutputOptions = {},
): Promise<void> {
  const input = await readPdfFile(inputPath);
  const doc = Document.Open(input);
  doc.SetMetadata(update);
  await writeFileAtomicallyAsync(outputPath, doc.Save(), overwrite);
}

/** Clear the current Info dictionary and catalog XMP, then save to `outputPath`.
 *  An automatic append preserves earlier revisions and their metadata. */
export async function clearMetadataFile(
  inputPath: string,
  outputPath: string,
  { overwrite }: FileOutputOptions = {},
): Promise<void> {
  const input = await readPdfFile(inputPath);
  const doc = Document.Open(input);
  doc.ClearMetadata();
  await writeFileAtomicallyAsync(outputPath, doc.Save(), overwrite);
}

/** Write AcroForm values as FDF. Set respectNoExport to skip flagged
 *  fields. Optional annotation export is independent. */
export async function exportFdfFile(
  pdfPath: string,
  fdfPath: string,
  options?: ExportFormDataOptions & FileOutputOptions,
): Promise<void> {
  const overwrite = options?.overwrite;
  const doc = Document.Open(await readPdfFile(pdfPath));
  await writeFileAtomicallyAsync(fdfPath, doc.ExportFdf(options), overwrite);
}

/** Write AcroForm values as XFDF. Set respectNoExport to skip flagged
 *  fields. Optional annotation export is independent. */
export async function exportXfdfFile(
  pdfPath: string,
  xfdfPath: string,
  options?: ExportFormDataOptions & FileOutputOptions,
): Promise<void> {
  const overwrite = options?.overwrite;
  const doc = Document.Open(await readPdfFile(pdfPath));
  await writeFileAtomicallyAsync(xfdfPath, doc.ExportXfdf(options), overwrite);
}

/** Write AcroForm values as UTF-8 JSON. Set respectNoExport to omit
 *  flagged fields and their options. See Document.ExportJson. */
export async function exportJsonFile(
  pdfPath: string,
  jsonPath: string,
  options: ExportJsonOptions & FileOutputOptions = {},
): Promise<void> {
  const overwrite = options.overwrite;
  const doc = Document.Open(await readPdfFile(pdfPath));
  await writeFileAtomicallyAsync(jsonPath, doc.ExportJson(options), overwrite);
}

/** Import JSON field values into a PDF on disk. Writes to `outPath`, which
 *  defaults to `pdfPath`. For `overwrite: false` supply an unused output path.
 *  The PDF follows the revision policy of `Document.Save`. See `Document.ImportJson`. */
export async function importJsonFile(
  pdfPath: string,
  jsonPath: string,
  outPath = pdfPath,
  { overwrite }: FileOutputOptions = {},
): Promise<ImportReport> {
  const doc = Document.Open(await readPdfFile(pdfPath));
  const report = doc.ImportJson(new Uint8Array(await readFile(jsonPath)));
  await writeFileAtomicallyAsync(outPath, doc.Save(), overwrite);
  return report;
}

/** Write AcroForm XML. Set respectNoExport to skip flagged fields.
 *  Native XFA data is available through Document.GetXfaDatasetFields. */
export async function exportXmlFile(
  pdfPath: string,
  xmlPath: string,
  options?: ExportXmlOptions & FileOutputOptions,
): Promise<void> {
  const overwrite = options?.overwrite;
  const doc = Document.Open(await readPdfFile(pdfPath));
  await writeFileAtomicallyAsync(xmlPath, doc.ExportXml(options), overwrite);
}

/** Import XML field values into a PDF on disk. Writes to `outPath`, which
 *  defaults to `pdfPath`. For `overwrite: false` supply an unused output path.
 *  The PDF follows the revision policy of `Document.Save`. See `Document.ImportXml`. */
export async function importXmlFile(
  pdfPath: string,
  xmlPath: string,
  outPath = pdfPath,
  { overwrite }: FileOutputOptions = {},
): Promise<ImportReport> {
  const doc = Document.Open(await readPdfFile(pdfPath));
  const report = doc.ImportXml(new Uint8Array(await readFile(xmlPath)));
  await writeFileAtomicallyAsync(outPath, doc.Save(), overwrite);
  return report;
}

/** Import FDF fields and, with `annotations: true`, supported annotations.
 *  Return separate field and annotation results. Writes to `outPath`, which
 *  defaults to `pdfPath`. For `overwrite: false` supply an unused output path.
 *  The PDF follows the revision policy of `Document.Save`. See `Document.ImportFdf`. */
export async function importFdfFile(
  pdfPath: string,
  fdfPath: string,
  outPath = pdfPath,
  options?: ImportOptions & FileOutputOptions,
): Promise<ImportReport> {
  const overwrite = options?.overwrite;
  const doc = Document.Open(await readPdfFile(pdfPath));
  const report = doc.ImportFdf(new Uint8Array(await readFile(fdfPath)), options);
  await writeFileAtomicallyAsync(outPath, doc.Save(), overwrite);
  return report;
}

/** Import XFDF fields and, with `annotations: true`, supported annotations.
 *  Return separate field and annotation results. The destination defaults
 *  to `pdfPath`. See {@link importFdfFile} for exclusive creation. */
export async function importXfdfFile(
  pdfPath: string,
  xfdfPath: string,
  outPath = pdfPath,
  options?: ImportOptions & FileOutputOptions,
): Promise<ImportReport> {
  const overwrite = options?.overwrite;
  const doc = Document.Open(await readPdfFile(pdfPath));
  const report = doc.ImportXfdf(new Uint8Array(await readFile(xfdfPath)), options);
  await writeFileAtomicallyAsync(outPath, doc.Save(), overwrite);
  return report;
}

/** How {@link htmlFileToPdf} reads, renders and resolves. Everything
 *  `doc.AddHtml` takes — the HTML options plus the flow's page geometry — and
 *  two things only a FILE has: the bytes' encoding, and a directory to resolve
 *  a relative `<img src>` against. */
export interface HtmlFileOptions extends HtmlFlowOptions, FlowOptions, FileOutputOptions {
  /** Document title. Non-empty. Default: the source's own `<title>`. */
  title?: string;
  /** The encoding to decode the file with — from an HTTP header, say, or a
   *  caller who simply knows. Outranks the document's own `<meta>`; only a
   *  byte order mark beats it. A label no encoding claims is ignored. */
  encoding?: string;
}

/** Read an HTML file from disk, render it, and write the PDF to `outPath`.
 *  The one-call form of `parseHtmlBytes` + `Document.New` + `AddHtml` + `Save`
 *  — and the only entry point in this library that reads HTML from a file.
 *
 *  The encoding is worked out from the bytes the way HTML Standard §13.2.3
 *  says to: a byte order mark, else `options.encoding`, else UTF-8 corrected
 *  by the document's own `<meta charset>`. That is the whole reason a file
 *  entry point is worth having — a caller doing `readFile(p, 'utf8')` on a
 *  legacy page gets silent mojibake all the way into the PDF, and the caller
 *  is precisely the party who does not know the encoding.
 *
 *  A relative `<img src>` is read from beside the HTML file unless the caller
 *  supplies its own `resolveImage`, which always wins. That resolution is
 *  CONFINED to the input's own directory: a URL scheme, an absolute path, and
 *  anything that climbs out with `..` are all refused, and refused images are
 *  reported in `skipped` like any other construct that did not render. The
 *  library still touches no network — `https:` is declined, not fetched.
 *
 *  Supply non-data stylesheet fonts through `resolveFont`. The result
 *  contains `skipped` for dropped or degraded constructs and `unsupported`
 *  for CSS declarations the importer could not use. */
export async function htmlFileToPdf(
  inputPath: string,
  outPath: string,
  options: HtmlFileOptions = {},
): Promise<{ skipped: NotRendered[]; unsupported: UnsupportedDeclaration[] }> {
  const { captured, control, overwrite, operationOptions } = captureFileControl(options);

  // `encoding` is ours and `resolveImage` gets a default, so both are taken
  // out before the rest is forwarded — the destructure-it-out rule textedit.ts
  // already follows for `region`, so a key we own cannot reach a consumer that
  // would silently accept it.
  const { encoding, resolveImage, ...flow } = operationOptions;
  const bytes = new Uint8Array(await readFile(inputPath));
  control.checkpoint();
  const tree = parseHtmlBytes(bytes, { encoding });
  const doc = Document.New();
  const { skipped, unsupported } = await doc.AddHtmlAsync(tree, {
    ...flow,
    resolveImage: resolveImage ?? siblingImages(dirname(resolve(inputPath))),
  });
  const output = await doc.SaveAsync(captured);
  control.checkpoint();
  await mkdir(dirname(resolve(outPath)), { recursive: true });
  control.checkpoint();
  await writeFileAtomicallyAsync(outPath, output, overwrite, control.checkpoint);
  return { skipped, unsupported };
}

/** Read an image from beside the HTML file, for a src that stays inside it. */
function siblingImages(base: string): (src: string, alt: string) => Uint8Array | undefined {
  return (src) => {
    const path = confinedPath(base, src);
    if (path === undefined) return undefined;
    try {
      return new Uint8Array(readFileSync(path));
    } catch (caught) { rethrowLimit(caught);
      // A src naming nothing readable is an image we could not resolve, which
      // `skipped` already has a vocabulary for. It is never an exception.
      return undefined;
    }
  };
}

/** `src` resolved against `base`, or `undefined` if it does not stay there.
 *
 *  Three refusals, and each is a different mistake. A URL SCHEME is not a path
 *  at all — `https:` must be declined rather than fetched, and on Windows a
 *  drive letter matches this too, which is the answer we want. An ABSOLUTE
 *  path ignores `base` outright. And a path that climbs out with `..` is the
 *  one that looks relative and is not: it is checked AFTER resolution, since
 *  `a/../../b` escapes while starting with neither `/` nor `..`.
 *
 *  Note, measured, and it covers NOTHING: deleting the SCHEME test reddens no
 *  case at all. `resolve(base, 'https://example.com/logo.png')` yields a path
 *  INSIDE `base` (a directory literally named `https:`), so the confinement
 *  admits it and the read then fails because no such file exists — the same
 *  `undefined`, by luck rather than by rule. It is retained because "no file
 *  is there" is not a safety property and because declining a scheme outright
 *  is the honest statement of "this library fetches nothing"; a colon is
 *  illegal in a Windows filename, so no portable fixture can separate the two.
 *  Do not read the green suite as covering that line. */
function confinedPath(base: string, src: string): string | undefined {
  if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(src)) return undefined;
  if (src.startsWith('/') || src.startsWith('\\') || isAbsolute(src)) return undefined;
  const target = resolve(base, src);
  const rel = relative(base, target);
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) return undefined;
  return target;
}

/** Word import, flow layout and output file options for {@link docxFileToPdf}. */
export interface DocxFileOptions extends DocxFlowOptions, FlowOptions, FileOutputOptions {
  /** Document title. Non-empty. Default: the document's own core-properties title. */
  title?: string;
}

/** Reflow a .docx file into a new PDF. The returned skipped array includes
 *  omitted and simplified constructs and placement issues. To register
 *  fonts on the target document before import, use Document.AddDocx. */
export async function docxFileToPdf(
  inputPath: string, outPath: string, options: DocxFileOptions = {},
): Promise<{ skipped: DocxSkipped[] }> {
  const { captured, control, overwrite, operationOptions } = captureFileControl(options);

  const bytes = new Uint8Array(await readFile(inputPath));
  control.checkpoint();
  const doc = Document.New();
  const { skipped } = await doc.AddDocxAsync(bytes, operationOptions);
  const output = await doc.SaveAsync(captured);
  control.checkpoint();
  await mkdir(dirname(resolve(outPath)), { recursive: true });
  control.checkpoint();
  await writeFileAtomicallyAsync(outPath, output, overwrite, control.checkpoint);
  return { skipped };
}
