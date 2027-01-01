import { createOperationControl, type OperationControlOptions } from './checkpoint.js';
import { runOperation, runOperationAsync, type OperationContext, type OperationSteps } from './operation.js';
import { Lexer } from './lexer.js';
import { pagePair, type PagePairReport } from './pagepair.js';
import { preparePsPages, type PsPageOutput } from './pspdf.js';
import type { PsBudget } from './psbudget.js';
import { runPostScriptImport, type PostScriptOptions, type PostScriptResult } from './psimport.js';
import { appendPsPages } from './pspdf.js';
import { needsBarcodeRefresh, refreshBarcodeFields } from './paperbarcode.js';
import { recalculate } from './afform.js';
import type { SaveCalculationOptions } from './afrules.js';
import type { Field, FieldAppearanceOptions } from './formfield.js';
import { ObjectParser } from './object-parser.js';
import { FileByteSource, type ByteInput } from './bytesource.js';
import { inspectSource, sourceHeader, type SourcePreflightReport } from './preflight.js';
import { hasLinearizationHeader, readXref, XrefEntry, PdfRevision, type XrefResult } from './xref.js';
import { sweepObjects, ObjCandidate, SweepResult } from './recover.js';
import {
  expandObjectStreams, findEncryptDict, reachableFrom, rebuildTrailer, TrailerChoice,
} from './rebuild.js';
import { decodeObjStm, ObjStmDamage } from './objstm.js';
import { PdfObject, PdfDict, PdfRef, PdfStream, isRef, isDict, isStream, isName, isArray, isString, ref, name } from './types.js';
import { PdfParseError, UnsupportedFeatureError, InvalidPasswordError, ResourceLimitError, rethrowLimit, markCallerError } from './errors.js';
import type { FontSubstitutionHandler, FontSubstitutionRequest, FontSubstitutionRule } from './fontsubstrules.js';
import { Type1Font } from './type1.js';
import { isType1 } from './type1header.js';
import { makeSearchable, type MakeSearchableOptions, type MakeSearchableReport } from './makesearchable.js';
import { recognizeText, type RecognizeTextOptions, type RecognizeTextReport } from './recognizetext.js';
import { summarize, type SummarizeOptions, type SummarizeResult } from './aisummarize.js';
import { ask, type AskOptions, type AskResult } from './aiask.js';
import { generateAltText, type AltTextOptions, type AltTextReport } from './aialttext.js';
import type { AiModel } from './aimodel.js';
import type { OcrEngine } from './ocr.js';
import { Metadata, MetadataUpdate, readMetadata, applyUpdate, decodePdfText, encodePdfText } from './metadata.js';
import { StructTreeRoot } from './struct.js';
import { taggedXml } from './taggedxml.js';
import { renderDocumentToHtml, renderDocumentToHtmlAsync, HtmlOptions } from './html.js';
import { htmlBundle, svgBundle, type ExportBundle, type HtmlBundleOptions, type SvgBundleOptions } from './exportbundle.js';
import { renderDocumentToDocx, renderDocumentToDocxAsync, type DocxOptions } from './docxexport.js';
import { renderEpub, renderEpubAsync, type EpubOptions } from './epubexport.js';
import { xlsxSteps, type XlsxExportOptions } from './xlsxexport.js';
import {
  renderDocumentToTiff, renderDocumentToTiffAsync, type TiffExportOptions,
  renderDocumentToThumbnails, renderDocumentToThumbnailsAsync, type ThumbnailOptions,
} from './raster.js';
import { renderContactSheet, type ContactSheetOptions } from './contactsheet.js';
import { exportReadingOrder, type ReadingOrderExport, type ReadingOrderOptions } from './readingorder.js';
import { exportTextRecords, exportTextRecordsCsv, type TextRecordOptions, type TextRecordsExport } from './textrecords.js';
import { addImagePages, addImagePagesAsync, type AddImagePagesOptions, type AddImagePagesResult } from './imagepages.js';
import { addPlainText, addPlainTextAsync, type PlainTextOptions } from './plaintext.js';
import {
  renderDocumentToMarkdown, renderDocumentToMarkdownAsync, renderDocumentToMarkdownAssets, renderDocumentToMarkdownAssetsAsync,
  type MarkdownExportOptions, type MarkdownExportResult,
} from './mdexport.js';
import { validatePdfUaSteps, ValidationReport, type PdfUaPart } from './structvalidate.js';
import { validatePdfASteps, type PdfALevel } from './pdfavalidate.js';
import { convertToPdfASteps, type ConvertOptions, type ConversionReport } from './pdfaconvert.js';
import { flattenSelectedTransparency, type FlattenTransparencyOptions, type FlattenTransparencyReport } from './pdfaflatten.js';
import { migratePdf20, type DocumentId, type Pdf20MigrationReport } from './pdf20.js';
import { convertToPdfUaSteps, type PdfUaConvertOptions } from './pdfuaconvert.js';
import { validatePdfXSteps, type PdfXLevel } from './pdfxvalidate.js';
import { convertToPdfXSteps, type PdfXConvertOptions } from './pdfxconvert.js';
import { ensureStructTree } from './structwrite.js';
import { autoTag, type AutoTagOptions, type AutoTagReport } from './autotag.js';
import { inflateStream } from './flate.js';
import { readXmp, editXmpPacket, editXmpPacketWith, claimPrefix, mirrorMetaToXmp, mirrorXmpToMeta, XmpMetadata, XmpUpdate } from './xmp.js';
import { checkXmpWrite, toRdfValue, type XmpValueInput, type XmpWriteOptions } from './xmpwrite.js';
import { parseRdfPacket } from './xmprdf.js';
import { installHybridInvoice, readHybridInvoice, type HybridInvoice, type HybridInvoiceOptions } from './hybridinvoice.js';
import { XmpValue, findXmpValue } from './xmpvalue.js';
import { planSync, infoSide, xmpSide, mirroredField, type MetadataSyncReport, type SyncDirection } from './metasync.js';
import { Page } from './page.js';
import { addPrinterMarks, type PrinterMarkAnnotation } from './annotation.js';
import type { DocumentPrinterMarksOptions } from './printermarks.js';
import { resolvePages } from './pagerange.js';
import { planReplace } from './textedit.js';
import { checkReplaceOptions, type ReplaceTextOptions } from './replacefont.js';
import { restyleDocument, type TextRestyle, type RestyleTextOptions } from './textrestyle.js';
import { emitChain, groupTables, type TableStitchOptions } from './tablestitch.js';
import { tableFromStruct, tablesByPage } from './tablestruct.js';
import type { Table, TableExtractOptions } from './tablemodel.js';
import { readParagraphs, type ParagraphReadOptions } from './paragraphread.js';
import type { EditableParagraph } from './texttarget.js';
import type { Rect } from './text.js';
import { textRedactionRegions, type RedactOptions } from './redact.js';
import { preflightRedactionPlacements } from './redactformstructure.js';
import { compareText, type CompareTextOptions, type TextComparison } from './compare.js';
import { markComparison, type ComparisonMarkupOptions, type ComparisonMarkupResult } from './comparemarkup.js';
import { planSideBySide, renderSideBySide, type SideBySideOptions, type SideBySideResult } from './comparesidebyside.js';
import { compareRendering, type RenderingCompareOptions, type RenderingComparison } from './comparerendering.js';
import { inspectScans, type ScanInspectionOptions, type ScanInspection } from './scaninspect.js';
import { applyPageSlices, applyScanPages, previewScanCleanup, type ScanCleanupOptions, type ScanCleanupPage } from './scancleanup.js';
import { previewPageSlices, type PageSlice, type PageSliceCut, type PageSliceOptions } from './pageslices.js';
import { splitBy, type SplitByOptions, type DocumentSegment } from './pagesegments.js';
import { readPageArchive, writePageArchive, type PageArchive, type PageArchiveOptions, type PageArchiveReadOptions } from './pagearchive.js';
import { applyRedactions, pageRedactionMarks, type ApplyRedactionsOptions, type MarkRedactTextOptions } from './redactapply.js';
import { flattenForm } from './flatten.js';
import { optimizeDocument, optimizeDocumentAsync, OptimizeOptions, OptimizeReport } from './optimize.js';
import {
  convertColors, convertToGrayscale, convertColorsAsync, convertToGrayscaleAsync,
  ColorConvertOptions, ColorConvertReport, ConvertColorsOptions,
} from './colorconvert.js';
import { flattenLayers, type FlattenLayersReport } from './ocflatten.js';
import { layerPage } from './ocexport.js';
import { sanitizeDocument, type SanitizeOptions, type SanitizeReport } from './sanitize.js';
import {
  convertXfaToAcroForm, convertXfaToAcroFormAsync, projectXfa,
  type XfaConvertOptions, type XfaConvertReport,
} from './xfaconvert.js';
import { Form } from './form.js';
import { readXfaDatasetFields, writeXfaDatasetField, type XfaDatasetField } from './xfadatasetfields.js';
import { composeXfa } from './xfamerge.js';
import { verifyMergedXfaLayout } from './xfamergelayout.js';
import { collectFieldInventory, type FieldInventory } from './fieldinventory.js';
import { collectAnswerSchema, type AnswerSchema } from './answerschema.js';
import { fillFormRecords, type FillFormOptions, type FormRecord } from './formrecords.js';
import { appendField, attachWidget, ensureAcroForm } from './formcreate.js';
import {
  collectFormData, applyFormData,
  type ExportFormDataOptions, type ExportJsonOptions, type ExportXmlOptions, type ImportOptions, type ImportReport,
} from './formdata.js';
import { readFdf, writeFdf } from './fdf.js';
import { readXfdf, writeXfdf } from './xfdf.js';
import { readFormJson, writeFormJson } from './formjson.js';
import { readFormXml, writeFormXml } from './formxml.js';
import { drawLayoutXml, saveLayoutXml, type BindXmlOptions } from './layoutxml.js';
import type { XmlNode } from './xml.js';
import { OptionalContent, registerCopiedLayers, type Layer } from './ocg.js';
import { navigationAuditSteps } from './navigationaudit.js';
import { textLinks, type TextLinkOptions, type TextLinkReport } from './textlinks.js';
import { previewAnnotationImport, type AnnotationImportSource, type AnnotationImportOptions, type AnnotationImportPlan } from './annotimport.js';
import { importAnnotations, updateAnnotations, type AnnotationImportReport, type AnnotationSelection, type AnnotationUpdate } from './annotreview.js';
import { buildPages, PageTree } from './pagetree.js';
import { checkPageTree, checkPageTreeSteps } from './pagecheck.js';
import type { ValidationIssue } from './validation.js';
import {
  OutlineItem, PageDest, readOutlineTree, buildOutlineObjects, prepareOutlineTargets,
  NamedDestination, readNamedDestinations, encodeDest,
} from './outline.js';
import { removeNameTreeEntries, upsertNameTreeEntry } from './nametree.js';
import { exportJavaBookmarkXml, type JavaBookmarkXmlOptions, type JavaBookmarkXmlExportResult, type JavaBookmarkXmlImportResult } from './bookmarkxml.js';
import { importJavaBookmarkXml } from './bookmarkxmlimport.js';
import type { CSharpBookmarkXmlOptions, CSharpBookmarkXmlExportResult, CSharpBookmarkXmlImportResult } from './bookmarkxml.js';
import type { CppBookmarkXmlOptions, CppBookmarkXmlExportResult, CppBookmarkXmlImportResult } from './bookmarkxml.js';
import { exportCSharpBookmarkXml, exportCppBookmarkXml, importTitleBookmarkXml } from './titlebookmarkxml.js';
import { exportBookmarkHtml, type BookmarkHtmlOptions, type BookmarkHtmlResult } from './bookmarkhtml.js';
import { encodeAction, parseStandaloneAction, recordActionVersion, type PdfAction } from './actions.js';
import { resolveEmbeddedDestination, type EmbeddedDestinationResult, type GoToEmbeddedAction } from './embeddedgoto.js';
import {
  OpenAction, readOpenAction, removeOpenAction, setOpenAction, setOpenDestination,
  DocumentActions, DocumentActionsUpdate, readDocumentActions, setDocumentActions,
  DocumentJavaScript, readDocumentJavaScripts, removeDocumentJavaScript,
  setDocumentJavaScript,
} from './docaction.js';
import {
  ViewerPreferences, ViewerPreferencesUpdate, readDisplayDocTitle,
  readViewerPreferences, setViewerPreferences,
} from './viewerprefs.js';
import {
  PageMode, PageLayout, readPageMode, setPageMode, readPageLayout, setPageLayout,
} from './pagemode.js';
import {
  AttachmentOptions, Attachment, MergeAttachments, buildFilespec, readAttachments, readAssociatedFiles,
  upsertEmbeddedFile, removeEmbeddedFile,
} from './embeddedfile.js';
import {
  prepareAttachmentArchive, writeAttachmentArchive,
  type AttachmentArchiveImportOptions, type AttachmentArchiveImportResult,
} from './attachmentarchive.js';
import { checkSerializedObject } from './serialize.js';
import {
  CollectionSettings, buildCollection, readCollection,
} from './collection.js';
import { PageLabel, parsePageLabels, buildPageLabels, copiedPageLabels, resolvePageLabel } from './pagelabels.js';
import { NavigationCatalog, SelectedNavigation } from './selectednavigation.js';
import { CopiedForm } from './formcopy.js';
import type { XfaMasterNames } from './xfamergemasters.js';
import {
  extractPage, defaultPrunePolicy, PrunePolicy, cloneShallow, rewriteRefs, rewritePageRefs, duplicatePageAnnots,
  INHERITABLE_PAGE_KEYS, clonePageDict, copyDetachedValue,
} from './extractor.js';
import { preserveStructure, PageOrigin } from './structpreserve.js';
import { planComposedPages, placeComposedPages, type ComposePagesOptions } from './composepages.js';
import { overlay, OverlayOptions, placeFitted, resolveNUpBorder, NUpOptions } from './compose.js';
import { resizePages } from './resizepages.js';
import { resizeByRules, type PageMargins, type PageResizeRules } from './resizerules.js';
import { PageGraphics, buildTilingPattern, type VectorGraphics } from './graphics.js';
import { Template } from './template.js';
import type {
  TilingPattern, TilingPatternOptions,
  ColoredTilingPattern, UncoloredTilingPattern,
} from './tiling.js';
import { bookletSides, bookletCells, type BookletOptions, type BookletMetrics } from './booklet.js';
import {
  addWatermark, addHeaderFooter, addBatesNumbering,
  type WatermarkOptions, type HeaderFooterOptions, type BatesOptions,
} from './decorate.js';
import { findWatermarks, type FindWatermarksOptions, type WatermarkCandidate } from './watermarkdetect.js';
import { documentFonts, type DocumentFont } from './fontinventory.js';
import { embedFonts, type EmbedFontsOptions, type EmbedFontsReport } from './embedfonts.js';
import { replaceFont, type ReplaceFontOptions, type ReplaceFontReport } from './fontreplace.js';
import type { AuthoringFont } from './stamp.js';
import {
  checkLinearizationOptions, DEFAULT_PDF_VERSION, laterPdfVersion, serializeDocumentSteps, serializeSignedDocument,
  SerializeOptions, type PdfOutputSink,
} from './serializer.js';
import { appendSignatureUpdate, appendIncrementalUpdate, appendIncrementalUpdateSteps, type AppendBase } from './incremental.js';
import { diffObjects, diffObjectsSteps } from './incrementaldelta.js';
import { detachSignature, previewSignatureEdit, type SignatureEditOptions, type SignatureEditReport, type UsageRightsReport } from './sigedit.js';
import { applyUsageRights, planUsageRights } from './usagerights.js';
import { readSeedValue, planSeedValue, type SeedValue } from './sigseed.js';
import { httpTimestampProvider } from './tsahttp.js';
import {
  readFieldLock, readFieldMdpLock, fieldMdpReference, isLocked, lockLevelP, encodeFieldLock, readLockLevel,
  type FieldLock,
} from './siglock.js';
import { DEFAULT_PLACEHOLDER_BYTES, fillSignature } from './sigplaceholder.js';
import { buildTimeStampRequest, extractTimeStampToken, type TimestampProvider } from './rfc3161.js';
import { Flow, normalizeFlowOptions, type FlowOptions } from './flow.js';
import { checkOnSkipped, type MarkdownFlowOptions } from './mdflow.js';
import { documentTitle, type HtmlFlowOptions } from './htmlflow.js';
import { openDocxSource, checkDocxOptions, type DocxFlowOptions, type DocxSkipped } from './wmlimport.js';
import { drawWorkbook, type XlsxImportOptions, type XlsxImportResult } from './xlsximport.js';
import { SkipLog, mergeSkipped, docxNoteOptions } from './wmlflow.js';
import { parseHtml } from './htmltree.js';
import type { HtmlDocument } from './htmldom.js';
import type { UnsupportedDeclaration } from './cssprop.js';
import type { NotRendered } from './htmlreport.js';
import type { MdDocument } from './mdast.js';
import { FloatingBox, type FloatBoxOptions } from './floatbox.js';
import { PageFormat } from './pageformat.js';
import { LoadLimits } from './loadlimits.js';
import { DecodeBudget, registerStream } from './decodebudget.js';
import type { DigestAlgorithm } from './sigalg.js';
import { buildSignedData, CmsSigner, commitmentTypeOid } from './cms.js';
import { Signer, resolveSigner } from './signer.js';
import {
  SignOptions, CertifyOptions, DocMdpPermission, SignatureField,
  buildSigValueDict, buildDocMdpReference, subFilterName,
  digestByteRange, digestName, derTotalLength, hasSignatureField, pdfString, readSignatureCertificates, signatureRevisionEnd,
  buildDocTimeStampDict, DocumentTimestampOptions,
} from './signature.js';
import {
  buildSignatureAppearance, defaultAppearanceText, signerDisplayName,
} from './sigappearance.js';
import {
  SignatureReport, VerifyOptions, RevocationFetcher,
  verifySignature, checkSignatureRevocation, isLegacyAdobeSignature,
  resolveRevocationPolicy, evaluateRevocationPolicy,
  DocumentTimestampReport, verifyDocumentTimestamp,
} from './sigverify.js';
import { attachUnsignedContentSummary } from './unsignedcontent.js';
import { compareShadowPages, findSignedRevision } from './shadowanalysis.js';
import { hasSignatureData, signatureStructureCheck } from './sigstructure.js';
import { parseSignedData } from './cms.js';
import { findIssuer, type RevocationEvidence } from './revocation.js';
import { discoverRevocations } from './revocation-discovery.js';
import {
  docMdpVerdict, equalPdfObjects, readDocMdpLevel, type DocMdpDoc, type DocMdpEnv,
} from './docmdp.js';
import {
  buildDss, readDssMaterial, readDssEvidence, readDssCerts, vriKey, dedupBlobs,
  type DssEntry, type ValidationDataOptions,
} from './dss.js';
import { buildDecryptor, Decryptor, CryptKeys, isEncryptDict, type DocumentAuthentication } from './crypto.js';
import {
  buildPubSecDecryptor, buildPubSecDecryptorAsync, type NormalizedRecipient, type NormalizedAsyncRecipient,
} from './pubsec.js';
import { parsePkcs12 } from './pkcs12.js';
import { Permissions, permissionsFromP, Encryptor, buildEncryptorFromKeys, type EncryptOptions } from './encrypt.js';
import { X509Certificate } from 'node:crypto';
import { parseSfnt, type SfntFont } from './sfnt.js';
import { EmbeddedFont } from './embeddedfont.js';
import type { FontShaper } from './shape.js';
import { buildEmbeddedFont, buildFontEncoding, flateStream } from './fontembed.js';
import { closeSync, openSync, readFileSync, readSync, statSync } from 'node:fs';
import { writeFileAtomically } from './fileoutput.js';
import { systemFontFolders, indexFolder, peekCmap, type FaceRecord } from './fontsource.js';
import { readFontNames } from './fontnames.js';
import {
  matchChain, deriveStyle, clampWeight,
  type LoadFontOptions, type FontMatch, type FontFamily,
} from './fontmatch.js';

/** One read-only sheet of a dynamic XFA layout. Number is one-based
 *  within this snapshot. Use the sheet directly for text or pixels.
 *  Its number need not identify a page in the source document. */
export type XfaProjectedPage = Readonly<Pick<Page, 'Number' | 'GetText' | 'ToImage' | 'ToPixels'>>;

export interface SplitOptions {
  /** Pruning policy applied while extracting each page's object graph. */
  prunePolicy?: PrunePolicy;
  /** Preserve the source's tagged structure tree (default true). */
  preserveStructure?: boolean;
}

export interface ExtractPagesOptions {
  /** Copy surviving tags in source reading order (default true).
   *  Only the first occurrence of each selected page gets a mapping.
   *  Skipped annotations can retain stale /StructParent keys (dhvu). */
  preserveStructure?: boolean;
}

export interface InsertPagesOptions {
  /** Import the source's tagged structure (default true). Setting false
   *  leaves existing destination tags in place. A copied annotation can
   *  retain a key belonging to an unrelated destination element (dhvu). */
  preserveStructure?: boolean;
}

interface MergeInput {
  borrowStreams: boolean;
  navigation: NavigationCatalog;
  attachments: MergeAttachments;
  first: boolean;
  single: boolean;
  xfaNames?: ReadonlyMap<string, string>;
  xfaMaster?: XfaMasterNames;
  input: number;
}

export interface AddFontOptions {
  /** Shape complex text (bidi/RTL, Arabic joining, GSUB/GPOS) by default when
   *  drawing or measuring with this font. Defaults to false unless a shaper
   *  is registered. The built-in shaper uses the supplied code points.
   *  If normalizing to NFC or NFD, measure and draw the same string.
   *  Use that spelling for literal searches of the saved label too.
   *  Override with `shape` on {@link Page.AddText},
   *  {@link Page.AddTextBlock} or {@link Page.MeasureText}. */
  shape?: boolean;
  /** Synchronous visual-order shaping for this font program and collection
   *  face. Each request contains logical text for one script and bidi level.
   *  Return undefined to delegate a run. Handled text gets /ActualText. */
  shaper?: FontShaper;
  /** Zero-based face in a `.ttc`, `.otc` or `.dfont`. Defaults to 0.
   *  Ignored for a single font. Name-based loading selects its own index. */
  faceIndex?: number;
}

/** A PKCS#12 bundle or a certificate with a local key or synchronous RSA
 *  transport. For a promise-based transport use {@link Document.OpenAsync}. */
export type PubSecRecipient =
  | { pkcs12: Uint8Array; passphrase?: string }
  | NormalizedRecipient;

export interface OpenOptions {
  /** Standard handler password (R2–R7). Omission tries the empty password.
   *  User authentication takes precedence when both credentials match.
   *  Read {@link Document.Authentication} for the successful role.
   *  Standard V6/R7 authenticates individual AESV4 strings and streams on
   *  open. This leaves clear metadata outside those checks. Saving requires
   *  an explicit full rewrite with new encryption or plaintext. */
  password?: string;
  /** Credential for a public-key (PubSec) document. An external provider
   *  may be called again when reading stored revisions. */
  recipient?: PubSecRecipient;
  /** Bounds for opening and subsequent work, including stream decoding,
   *  text extraction and rendering. Defaults to {@link LoadLimits.defaults}.
   *  Read the policy back through {@link Document.loadLimits}.
   *
   *  A `LoadLimits` and never a bare patch: one shape at the boundary, so every
   *  value reaching a document has been through that class's own validation.
   *  `LoadLimits.defaults.with({ ... })` is how a caller tweaks one field. */
  limits?: LoadLimits;
}

export interface OpenAsyncOptions extends Omit<OpenOptions, 'recipient'> {
  /** Recipient credential, including a certificate and promise-based key transport. */
  recipient?: PubSecRecipient | NormalizedAsyncRecipient;
}

type OpenCredentials = Pick<OpenAsyncOptions, 'password' | 'recipient'>;
const NO_AUTHENTICATION: DocumentAuthentication = Object.freeze({ role: 'none' });
type PubSecDecryption = ReturnType<typeof buildPubSecDecryptor>;
type OpenSteps<T> = Generator<() => Promise<PubSecDecryption>, T, PubSecDecryption>;
/** Layout already parsed under the policy used for this authenticated reopen. */
interface OpenLayout { xref: XrefResult; budget: DecodeBudget }
type AppendOperation = 'save' | 'sign' | 'timestamp' | 'add validation data';
interface CheckedAppendBase extends AppendBase { stored: Document }

/** @internal Regular-file size at which file helpers use positional reads. */
export const SEEKABLE_FILE_THRESHOLD = 64 * 1024 * 1024;
/** Recovery and revision writers operate on a complete image. Keep the same
 * whole-file ceiling as Node's readFileSync while accepting larger clean
 * files through positional reads under the caller's LoadLimits. */
function sourceImage(source: ByteInput): Uint8Array {
  if (!(source instanceof FileByteSource)) return source;
  if (source.length > 0x7fff_ffff)
    throw new UnsupportedFeatureError('This operation requires a complete file image and the source exceeds 2 GiB - 1 byte');
  return source.subarray();
}

/** True when the file ends with a startxref whose value is a plausible offset
 *  into it. Used only to classify *why* readXref failed — a pointer that is
 *  absent, malformed or out of range is a different fault from one that pointed
 *  somewhere real at an xref that would not parse. */
function startxrefIsUsable(buf: ByteInput): boolean {
  const tail = new TextDecoder('latin1').decode(buf.subarray(Math.max(0, buf.length - 2048)));
  const i = tail.lastIndexOf('startxref');
  if (i < 0) return false;
  const m = /startxref\s+(\d+)/.exec(tail.slice(i));
  if (!m) return false;
  const at = parseInt(m[1], 10);
  return at > 0 && at < buf.length;
}

/** What trailer synthesis chose, when {@link Document.Open} had to rebuild a
 *  trailer that no longer existed anywhere in the file. */
export type { TrailerChoice } from './rebuild.js';

/** Recovery performed while opening a PDF. Check {@link Document.Validate}
 *  separately for page-tree issues. Neither check guarantees intact content. */
export interface RecoveryReport {
  /** Trigger selected by the reader. A broken xref takes priority over
   *  individual objects. With a readable xref the order is failed offsets,
   *  catalog lookup, then partial object streams. Only the last skips a scan. */
  reason: 'startxref-unreadable' | 'xref-unparsable'
        | 'object-parse-failure' | 'root-not-catalog'
        | 'objstm-undecodable';
  /** Diagnostic for the trigger. Use `reason` for programmatic decisions. */
  detail: string;
  /** Object numbers in a rebuilt cross-reference map, or repairs to a
   *  readable map including alternate offsets and lenient retries. An entry
   *  in a rebuilt map can also appear in `lost` if its body failed to parse. */
  repaired: number[];
  /** Known failed objects and missing members identified by stream headers.
   *  A damaged header may leave further losses unidentifiable. */
  lost: number[];
  /** Present only when no trailer survived and one was rebuilt from the
   *  objects; describes what synthesis chose. */
  trailer?: TrailerChoice;
  /** One record per object stream decoded with damage, even if the primary
   *  `reason` concerns the cross-reference structure. */
  objectStreams?: ObjStmDamage[];
}

/** One object-building pass over an entry map, from {@link Document.build}. */
interface BuildResult {
  objects: Map<number, PdfObject>;
  /** Credentials that authenticated this build, if it decrypted the file. */
  credentials?: OpenCredentials;
  authentication: DocumentAuthentication;
  /** The key and `/Encrypt` dict this document was decrypted with, so a save
   *  can write it encrypted again. Absent for a plaintext document. */
  preserved?: { keys: CryptKeys; encryptDict: PdfDict };
  /** Object numbers whose parse threw, after any fallback candidates. Still
   *  fatal on a structurally sound file — see the rethrow in Open. */
  failed: Set<number>;
  /** Object numbers a damaged /ObjStm declared but did not produce. Reported,
   *  never fatal: an object inside a container has no `N G obj` header, so the
   *  sweep can never find it and there is no repair that failed. */
  lostInObjStm: Set<number>;
  /** Per-container damage records, in container order. */
  objStmDamage: ObjStmDamage[];
  /** Object numbers whose offset came from the sweep rather than the xref. */
  repaired: number[];
  permissions: Permissions | undefined;
}

/** Resolve and retain the recipient credential with an owned DER certificate. */
function normalizeRecipient(recipient: NonNullable<OpenAsyncOptions['recipient']>): NormalizedRecipient | NormalizedAsyncRecipient {
  if ('pkcs12' in recipient) {
    const { privateKey, certificates } = parsePkcs12(recipient.pkcs12, recipient.passphrase ?? '');
    return { privateKey, certificate: new Uint8Array(certificates[0]) };
  }
  const parsed = new X509Certificate(
    typeof recipient.certificate === 'string'
      ? recipient.certificate : Buffer.from(recipient.certificate));
  const certificate = new Uint8Array(parsed.raw);
  if ('keyTransportAsync' in recipient)
    return { certificate, keyTransportAsync: normalizeRecipientTransport(recipient.keyTransportAsync) };
  if ('keyTransport' in recipient)
    return { certificate, keyTransport: normalizeRecipientTransport(recipient.keyTransport) };
  return { privateKey: recipient.privateKey, certificate };
}

function normalizeRecipientTransport<T extends NormalizedAsyncRecipient['keyTransportAsync']
  | Extract<NormalizedRecipient, { keyTransport: unknown }>['keyTransport']>(provider: T): T {
  if ((provider?.algorithm !== 'rsa-pkcs1-v1_5' && provider?.algorithm !== 'rsa-oaep')
    || typeof provider.unwrapKey !== 'function')
    throw new UnsupportedFeatureError('PubSec: external key transport requires an RSAES-PKCS1-v1_5 or RSAES-OAEP provider');
  return { algorithm: provider.algorithm, unwrapKey: provider.unwrapKey.bind(provider) } as T;
}

/** Options for Save, SaveAsync and WriteTo. Omit `encrypt` to retain
 *  supported input encryption. Use a full rewrite to change it.
 *  The `incremental` option selects PDF revisions. Node helper destination
 *  options such as `overwrite` are separate. */
export type SaveOptions = SerializeOptions & {
  /** Recalculate AcroForm values and appearances before barcode refresh.
   *  True visits /CO once. Options enable custom expressions, limits and a
   *  synchronous report callback. Throwing stops the write and leaves completed
   *  edits in memory. Disabled by default. Signed, AppendOnly and encrypted
   *  inputs reject this option. For XFA events use ConvertXfaToAcroForm. */
  recalculate?: boolean | SaveCalculationOptions;
};

/** Wrap a renumbered single-page object set in a /Pages node + /Catalog.
 *  Returns the full object set and the catalog's object number (the /Root). */
function assembleSinglePageDoc(
  objects: Map<number, PdfObject>, pageObjNum: number,
): { objects: Map<number, PdfObject>; rootNum: number } {
  let maxExisting = 0;
  for (const num of objects.keys()) if (num > maxExisting) maxExisting = num;
  const pagesNum = maxExisting + 1;
  const catalogNum = maxExisting + 2;
  const page = objects.get(pageObjNum);
  if (isDict(page)) page.set('Parent', ref(pagesNum));
  const pagesNode: PdfDict = new Map<string, PdfObject>([
    ['Type', name('Pages')],
    ['Count', 1],
    ['Kids', [ref(pageObjNum)]],
  ]);
  const catalog: PdfDict = new Map<string, PdfObject>([
    ['Type', name('Catalog')],
    ['Pages', ref(pagesNum)],
  ]);
  const all = new Map(objects);
  all.set(pagesNum, pagesNode);
  all.set(catalogNum, catalog);
  return { objects: all, rootNum: catalogNum };
}

/** Add `offset` to every PdfRef nested in container `o` (mutates `o` in place). */
function offsetRefs(o: PdfObject, offset: number): void {
  if (isArray(o)) {
    for (let i = 0; i < o.length; i++) {
      const v = o[i];
      if (isRef(v)) o[i] = ref(v.num + offset, v.gen);
      else offsetRefs(v, offset);
    }
  } else if (isDict(o)) {
    for (const [k, v] of o) {
      if (isRef(v)) o.set(k, ref(v.num + offset, v.gen));
      else offsetRefs(v, offset);
    }
  } else if (isStream(o)) {
    for (const [k, v] of o.dict) {
      if (isRef(v)) o.dict.set(k, ref(v.num + offset, v.gen));
      else offsetRefs(v, offset);
    }
  }
}

/** A prepared signature field Sign fills instead of creating a new one. */
interface SignTarget {
  /** The terminal field dict (/FT /Sig), which receives /V. */
  field: PdfDict;
  /** Its one widget — the field itself when the two are merged. */
  widget: PdfDict;
  /** 0-based page carrying the widget. */
  pageIndex: number;
  /** The field's seed value (`/SV`), when it states one. */
  seed?: SeedValue;
  /** The field's lock (`/Lock`), when it states one. */
  lock?: FieldLock;
}

/** Whether `Flow` would accept this geometry: the probe `doc.AddDocx` asks before
 *  letting a document's own page margins reach the constructor. */
function flowGeometryFits(options: FlowOptions): boolean {
  try {
    normalizeFlowOptions(options);
    return true;
  } catch (caught) { rethrowLimit(caught);
    if (caught instanceof TypeError) return false;
    throw caught;
  }
}

export class Document {
  /** One Page per page, in document order. Populated by the constructor. */
  readonly Pages: Page[];
  /** Object number backing each Pages slot (parallel to Pages). */
  private pageObjNums: number[];
  /** Nonzero generations from the page tree, needed for incremental edits. */
  private pageGenerations = new Map<number, number>();
  /** Object number of the root /Pages node, or undefined when /Pages is inline. */
  private rootPagesNum: number | undefined;
  /** Source pages from successful bindings, independent of the live PDF page tree. */
  private readonly layoutBindings: XmlNode[][] = [];
  /** Fonts registered via AddFont, subset and embedded by the Save finalize pass. */
  private readonly embeddedFonts: EmbeddedFont[] = [];
  /** Folders to search for LoadFontByName, in registration order. */
  private readonly fontFolders: { dir: string; sniff: boolean }[] = [];
  /** Folders to search when RENDERING a non-embedded font, in registration
   *  order. Separate from {@link fontFolders} on purpose: reusing that list
   *  would change what an existing caller's pages look like merely because
   *  they registered a folder for `AddText`. */
  private readonly renderFontFolders: { dir: string; sniff: boolean }[] = [];
  /** Parsed render substitute faces, keyed `path#faceIndex`. `null` marks one
   *  that would not parse, so it is not retried. */
  private readonly renderFaces = new Map<string, SfntFont | null>();
  /** Faces parsed for XFA measurement, keyed `path#faceIndex`; `null` marks
   *  one that would not parse. */
  private readonly measureFaces = new Map<string, SfntFont | null>();
  /** Faces supplied as BYTES, in registration order. Their records are stored
   *  rather than rebuilt, so {@link renderFontFaces} hands back the SAME
   *  objects every call and {@link byteFaces} can key on their identity. */
  private readonly renderByteFaces: FaceRecord[] = [];
  /** The parsed face behind each byte-supplied record, keyed by the record
   *  ITSELF. Identity rather than `path`, because a byte face's `path` is a
   *  cosmetic label and a real file could in principle bear the same name. */
  private readonly byteFaces = new Map<FaceRecord, SfntFont>();
  /** Font substitution rules, in order (g0ky.6). */
  private readonly fontSubstRules: FontSubstitutionRule[] = [];
  private fontSubstHandler: FontSubstitutionHandler | undefined;
  /** The handler's raw answer per font dict; `null` = asked, nothing usable. */
  private fontSubstMemo = new WeakMap<PdfDict, string | SfntFont | null>();
  /** Fonts already loaded by name, keyed by `path#faceIndex` so that one family
   *  drawn twice is embedded once -- and so that two faces of one collection,
   *  which share a path, do not collide. */
  private readonly fontsByPath = new Map<string, EmbeddedFont>();
  /** The source this document was opened from (absent when authored in memory).
   *  Supplies the original prefix and pristine baseline for incremental saves and signing. */
  private originalSource?: ByteInput;
  /** Captured before callers can change the live AcroForm. */
  private sourceBindsSignature = false;
  /** The input header or the effective version inherited from copied pages. */
  private sourceVersion?: string;
  /** Retain the effective password or resolved recipient for fresh byte views.
   *  Keep it out of ordinary object inspection. */
  #openCredentials?: OpenCredentials;
  /** Tracked edits and sealed writes invalidate a write preflight that is awaiting a credential. */
  #writeVersion = 0;
  #xfaPages?: readonly XfaProjectedPage[];
  /** An Encryptor over the key and `/Encrypt` dict this document was opened
   *  with, so `Save` writes it encrypted again rather than silently in the
   *  clear. Absent for a plaintext document, which is what keeps an
   *  unencrypted save byte-identical. */
  private preservedEncryptor?: Encryptor;
  /** Set once the in-memory model diverges from `originalSource` (any mutation
   *  through a tracked entry point), forcing sign-on-save instead of append. */
  private modified = false;
  /** @internal `Form.EnforceRules` (jzn8). Lives on the Document because
   *  `doc.Form` is rebuilt per access. */
  formEnforceRules = false;
  /** The finished signed byte image cached by {@link Sign}; returned verbatim by
   *  {@link Save}/{@link WriteTo} so the signed bytes are never re-serialized. */
  private pendingSignedBytes?: Uint8Array;
  /** A full signing rewrite can assign different object numbers to the live graph. */
  private pendingLayoutNeedsReopen = false;
  /** Set once this session produced signed bytes, and NEVER cleared -- unlike
   *  `pendingSignedBytes`, which `markModified` clears. Incremental saving
   *  requires reopening the signed bytes before editing because the signing
   *  writer can leave a placeholder in the live model. */
  private signedInSession = false;
  /** An appended revision would retain the input that this operation removed. */
  private historyRemoval?: 'Sanitize' | 'redaction';
  /** An explicit PDF 2.0 migration must be written as a standalone file. */
  private migratedToPdf20 = false;
  /** Revisions the `/Prev` chain named on open, oldest first — exactly what
   *  `readXref` could read, and empty when it could not read anything.
   *
   *  So it is empty for a document authored in memory and for one whose
   *  cross-reference structure had to be rebuilt, where the chain IS the
   *  structure that could not be read: an empty list says "we do not know"
   *  rather than "exactly one". A document recovered only at the OBJECT level
   *  keeps its revisions, because there the xref chain was read fine and it is
   *  individual objects that were damaged. */
  private revisions: PdfRevision[] = [];
  private permissions?: Permissions;
  /** Stored access flags, undefined for plaintext. For PubSec these are the
   *  flags for the recipient who opened the document. The library reports
   *  them without enforcing them. See {@link Document.Authentication} for the role. */
  get Permissions(): Permissions | undefined { return this.permissions; }

  #authentication: DocumentAuthentication = NO_AUTHENTICATION;
  /** Frozen result of the successful open, independent of {@link Document.Permissions}.
   *  Password roles include `emptyUserPassword` even for an owner login.
   *  PubSec reports `recipient`. New or unauthenticated documents report
   *  `none`. An ordinary save leaves this record unchanged. */
  get Authentication(): DocumentAuthentication { return this.#authentication; }

  /** Primary cross-reference sections found by following /Prev at open,
   *  oldest first. An ordinary PDF with one xref has one entry. A linearized
   *  PDF can have multiple sections for one logical document state.
   *
   *  On a regular append chain, bytes.subarray(0, revision.length) recovers
   *  the corresponding prefix. Check that the prefix opens without recovery
   *  and ends at the expected xref offset. A comment containing %%EOF can
   *  shorten the reported prefix (jm0o). Retain the source for exact sizes.
   *  New documents and files with rebuilt cross-references have an empty
   *  list. Object-level recovery can retain a readable chain.
   *
   *  Ordinary saves leave this list unchanged. Reopen the result to inspect
   *  the output or use it as the base of another incremental save. */
  get Revisions(): readonly PdfRevision[] { return this.revisions; }

  /** True when Revisions has more than one entry. A linearized layout
   *  can also satisfy this test. An unknown chain returns false. */
  get hasIncrementalUpdates(): boolean { return this.revisions.length > 1; }
  /** Repairs and known losses from opening this file, including partial
   *  object streams. Undefined if the reader used no recovery path. Use
   *  {@link Document.Preflight} to check the original object headers and
   *  offsets even when this property is absent. For incremental edits
   *  or signing, first save a full rewrite and reopen the new bytes. */
  recovery?: RecoveryReport;

  /** The resource policy this document was opened under (`ibzo`) — what the
   *  caller passed as {@link OpenOptions.limits}, else {@link
   *  LoadLimits.defaults}. Always a complete policy, never the patch a caller
   *  wrote, so reading a field here always answers.
   *
   *  **Invariant (`ibzo.2`):** it is set in the CONSTRUCTOR, before the page
   *  tree is walked, because that walk is bounded by it. Assigned after
   *  construction, as it was until `ibzo.2`, the page tree ran under the
   *  defaults whatever the caller asked for — a lower limit silently had no
   *  effect on the one graph `Open` itself walks.
   *
   *  Stream decoding uses the budget established at opening. Reopen the
   *  original bytes with a new policy to change all checks consistently.
   *  Reassignment alone leaves registered streams on the old budget (v89q). */
  loadLimits: LoadLimits;

  /** @internal What this document's streams have cost to decode (`ibzo.3`),
   *  shared by every stream registered to it. See `decodebudget.ts`. */
  #decodeBudget: DecodeBudget;
  get decodeBudget(): DecodeBudget { return this.#decodeBudget; }

  private constructor(
    /** Every indirect object, eagerly parsed and live-mutable. */
    private readonly objects: Map<number, PdfObject>,
    readonly trailer: PdfDict,
    limits: LoadLimits = LoadLimits.defaults,
    budget?: DecodeBudget,
  ) {
    this.loadLimits = limits;
    this.#decodeBudget = budget ?? new DecodeBudget(limits);
    // Every stream the document holds decodes under its policy, whether it was
    // parsed, merged in or built by `New` — the constructor is the one place
    // all three pass through. Re-registering a parsed stream is a no-op.
    for (const obj of objects.values()) if (isStream(obj)) registerStream(obj, this.decodeBudget);
    const tree = this.readPageIndex();
    this.Pages = tree.pages;
    this.pageObjNums = tree.pageObjNums;
    this.rootPagesNum = tree.rootPagesNum;
  }

  /** Read paragraphs in column order across pages. With joinContinuations,
   *  a joined result keeps the first page number and quad. Inspect
   *  continuations for later geometry. Read separate segments to align. */
  GetParagraphs(options?: ParagraphReadOptions): EditableParagraph[] {
    return readParagraphs(this.Pages, options);
  }

  /** Read tables without changing the PDF. On adjacent pages, join slices
   *  of the same tagged table or match untagged grids by column position.
   *  A complete tagged grid retains its repeated header rows. Geometry
   *  compares boundaries with the previous page within three points and
   *  drops a first row matching the original heading. Joined tables keep
   *  the first slice's quad and zero-based page indexes in `pageSpans`. Pass
   *  `{ stitch: false }` for per-page slices. To include hidden glyphs,
   *  use `{ structure: 'off', includeHidden: true }`. Tagged slices use
   *  visible glyphs for cell text. To change how tables are
   *  tagged in the PDF, set `stitch` on {@link AutoTag} instead. */
  GetTables(options?: TableExtractOptions & TableStitchOptions): Table[] {
    const { tagged, onPage } = tablesByPage(this, options);
    const perPage = this.Pages.map(onPage);
    return groupTables(perPage, options, t => tagged?.identities.get(t)).map(parts => {
      const owner = tagged?.identities.get(parts[0].table);
      // Reconstruct a complete tagged grid once, including cells that span
      // pages. Partial selections must retain only their projected rows.
      if (owner && parts.length > 1 && parts.length === tagged?.pagesOf(owner).size) {
        const table = tableFromStruct(owner);
        if (table) {
          table.quad = parts[0].table.quad;
          table.pageSpans = parts.map(p => ({ page: p.page, quad: p.table.quad }));
          return table;
        }
      }
      return emitChain(parts);
    });
  }

  /** @internal Revision captured by tagged table handles, including structure-only edits. */
  get tableEditRevision(): number { return this.#writeVersion; }

  /** @internal Stage page content and any affected structure dictionaries. The
   * planner replaces shared children before writing to them. Publish into the
   * original dictionaries so existing page and structure handles see the edit. */
  editTablePage(page: Page, prepare: (page: Page) => void,
    structure?: { dictionaries: PdfRef[]; detached: Set<number> }): void {
    const version = this.#writeVersion;
    const last = this.maxObjNum();
    const dict = new Map(page.Dict);
    dict.set('Resources', new Map(page.Resources));
    const annots = this.resolve(dict.get('Annots'));
    if (isArray(annots)) dict.set('Annots', annots.slice());
    const objects = new Map(this.objects);
    const number = this.pageObjNums[page.Number - 1];
    if (!number || this.pageObjNums.indexOf(number) !== this.pageObjNums.lastIndexOf(number))
      throw new UnsupportedFeatureError('table edit requires a uniquely owned page');
    objects.set(number, dict);
    const staged = new Map<PdfDict, PdfDict>();
    for (const r of structure?.dictionaries ?? []) {
      const original = this.resolve(r);
      if (!isDict(original)) throw new RangeError('Missing table structure dictionary');
      if (staged.has(original)) continue;
      const copy = new Map(original);
      staged.set(original, copy);
      objects.set(r.num, copy);
    }
    const draft = new Document(objects, this.trailer, this.loadLimits, this.decodeBudget);
    prepare(draft.Pages[page.Number - 1]);
    if (this.#writeVersion !== version) throw new RangeError('Page changed during table edit');
    const root = this.trailer.get('Root');
    if (structure && isRef(root)) {
      const reachable = reachableFrom(objects, root.num);
      for (const id of structure.detached) if (reachable.has(id))
        throw new UnsupportedFeatureError('An external reference points to a removed table element');
    }
    for (const [id, obj] of objects) if (id > last) this.install(id, obj);
    for (const [original, copy] of staged) {
      original.clear();
      for (const [key, value] of copy) original.set(key, value);
    }
    for (const font of draft.embeddedFonts) this.embeddedFonts.push(font);
    for (const key of ['Contents', 'Resources', 'Annots', 'StructParents']) {
      const value = dict.get(key);
      if (value !== undefined) page.Dict.set(key, value);
    }
    this.markModified();
  }

  /** Build an in-memory document from a complete object set rooted at `rootNum`. */
  private static fromObjects(objects: Map<number, PdfObject>, rootNum: number, version?: string, limits?: LoadLimits): Document {
    const trailer: PdfDict = new Map<string, PdfObject>([['Root', ref(rootNum)]]);
    const doc = new Document(objects, trailer, limits);
    doc.sourceVersion = version;
    return doc;
  }

  /** Create a new document from scratch: zero pages when `format` is omitted, or
   *  one blank page of that size when given. The counterpart to
   *  {@link Document.Open} for callers that generate a PDF rather than edit one
   *  — add pages with {@link Document.AddPage} and write to them with the
   *  `Page.Add*` authoring API, then {@link Document.Save}. */
  static New(format?: PageFormat): Document {
    if (format !== undefined && !(format instanceof PageFormat))
      throw new TypeError('Document.New: format must be a PageFormat');
    const doc = Document.createEmptyDocument();
    if (format !== undefined) doc.AddPage(format);
    return doc;
  }

  /** Build an empty document: a /Catalog (obj 1) plus an empty indirect /Pages
   *  root (obj 2). Shared by {@link Document.New} and Merge's accumulator. */
  private static createEmptyDocument(version?: string, limits?: LoadLimits): Document {
    const objects = new Map<number, PdfObject>();
    const pagesRoot: PdfDict = new Map<string, PdfObject>([
      ['Type', name('Pages')],
      ['Kids', []],
      ['Count', 0],
    ]);
    const catalog: PdfDict = new Map<string, PdfObject>([
      ['Type', name('Catalog')],
      ['Pages', ref(2)],
    ]);
    objects.set(1, catalog);
    objects.set(2, pagesRoot);
    return Document.fromObjects(objects, 1, version, limits);
  }

  /** Split into editable documents with 1-based physical source page numbers.
   *  Bookmark and text matches start sections. A preamble forms its own
   *  segment. Blank runs are omitted by default. See {@link SplitByOptions}
   *  for retention rules. The source stays unchanged. */
  SplitBy(options: SplitByOptions): DocumentSegment[] {
    return splitBy(this, options);
  }

  /** Write editable page PDFs (default), split segments or renders to a ZIP.
   *  PDF and render selections keep order and repeats. An empty selection
   *  writes only the manifest. Use group: 'selection' for a single PDF
   *  with shared fields and links between retained pages. */
  ExportPageArchive(options: PageArchiveOptions = {}): Uint8Array {
    return writePageArchive(this, options, (copy, checkBytes) =>
      runOperation('Save', undefined, context => copy.saveSteps({ incremental: false }, context, checkBytes)));
  }

  /** Check the version 1 page manifest, paths, sizes and digests. The files
   *  map contains the payloads in manifest order. Open PDF members separately
   *  to inspect their pages. For attachment ZIPs use ImportAttachmentArchive. */
  static ReadPageArchive(bytes: Uint8Array, options: PageArchiveReadOptions = {}): PageArchive {
    return readPageArchive(bytes, options);
  }

  /** Split into one new single-page Document per page, in page order.
   *  A split page can retain a widget and its tag while losing the form
   *  field (0gdj). Use {@link ExtractPages} with one page number for a
   *  prepared field and check Form.Get before signing. */
  Split(options: SplitOptions = {}): Document[] {
    const policy = options.prunePolicy ?? defaultPrunePolicy();
    const preserve = options.preserveStructure ?? true;
    const version = this.headerVersion();
    return this.Pages.map((page, i) => {
      const { objects, pageNum } = extractPage(this, page.Dict, policy);
      const { objects: full, rootNum } = assembleSinglePageDoc(objects, pageNum);
      const out = Document.fromObjects(full, rootNum, version);
      if (preserve) preserveStructure(out, [{ srcDoc: this, srcPageNum: this.pageObjNums[i], newPageNum: pageNum }]);
      return out;
    });
  }

  /** Copy one-based pages into one new Document in the requested order.
   *  For example, `ExtractPages([3, 1, 3])` creates distinct page dictionaries
   *  for both copies of page 3. They can share streams, fields and layers.
   *  Explicit labels follow each occurrence even with preserveStructure
   *  disabled. Without a label scheme, PageLabelFor uses the new position.
   *  Inherited boxes, rotation and resources are copied onto each page.
   *  Pages using one indirect font can share the imported font. The
   *  result copies trailer Info and omits the catalog XMP packet.
   *  Explicit self-links follow their own copy. Other local links use
   *  the first selected copy.
   *  By default the first copy of each page retains its tags in source
   *  reading order. Check the result's language and class-based attributes.
   *  The source stays unchanged.
   *  @throws RangeError for an empty list, a non-integer or a number outside
   *  the source page range. */
  ExtractPages(numbers: number[], options: ExtractPagesOptions = {}): Document {
    const n = this.Pages.length;
    if (numbers.length === 0) throw new RangeError('ExtractPages: numbers must not be empty');
    for (const o of numbers)
      if (!Number.isInteger(o) || o < 1 || o > n)
        throw new RangeError(`ExtractPages: page number ${o} out of range 1..${n}`);
    const out = Document.createEmptyDocument(this.headerVersion());
    const selected = numbers.map((num) => this.Pages[num - 1]);
    const newNums = out.importPages(this, out.requireIndirectPagesRoot(), selected);
    out.syncPages(newNums.map((num) => ref(num)));
    const labels = parsePageLabels(this, true);
    if (labels.length)
      out.SetPageLabels(copiedPageLabels(numbers.length, i => [labels, numbers[i] - 1]));
    if (options.preserveStructure ?? true) {
      const origins: PageOrigin[] = newNums.map((newNum, i) => ({
        srcDoc: this, srcPageNum: this.pageObjNums[selected[i].Number - 1], newPageNum: newNum,
      }));
      preserveStructure(out, origins);
    }
    return out;
  }

  /** Rearrange pages: new page i = old page order[i-1] (1-based). Repeats and
   *  omissions are allowed (omitted pages are dropped, not appended). Throws
   *  RangeError on empty, non-integer, or out-of-range input. Takes effect in
   *  Pages immediately and in Save() output. */
  Reorder(order: number[]): void {
    const n = this.Pages.length;
    if (order.length === 0) throw new RangeError('Reorder: order must not be empty');
    for (const o of order)
      if (!Number.isInteger(o) || o < 1 || o > n)
        throw new RangeError(`Reorder: page number ${o} out of range 1..${n}`);

    if (this.rootPagesNum === undefined)
      throw new UnsupportedFeatureError('cannot reorder: /Pages is not an indirect reference');
    const rootNum = this.rootPagesNum;
    for (const num of this.pageObjNums)
      if (num === 0) throw new UnsupportedFeatureError('cannot reorder: a page is not an indirect object');

    this.flattenToRoot();
    const srcNums = this.pageObjNums.slice();
    const kids: PdfObject[] = [];
    const used = new Set<number>();
    let maxObjNum = this.maxObjNum();

    for (const o of order) {
      let num = srcNums[o - 1];
      if (used.has(num)) {
        // Repeated page: clone the live dict into a fresh object.
        const src = this.objects.get(num);
        const clone: PdfDict = isDict(src) ? new Map(src) : new Map<string, PdfObject>();
        num = ++maxObjNum;
        this.install(num, clone);
        duplicatePageAnnots(this, clone, ref(num), (annotation) => {
          const annotNum = ++maxObjNum;
          this.install(annotNum, annotation);
          return ref(annotNum);
        });
      }
      used.add(num);
      const pageDict = this.objects.get(num);
      if (isDict(pageDict)) {
        pageDict.set('Parent', ref(rootNum));
        if (!pageDict.has('Type')) pageDict.set('Type', name('Page'));
      }
      kids.push(ref(num, this.pageGenerations.get(num)));
    }

    this.syncPages(kids);
  }

  /** Inspect the supplied byte view without recovery. Findings identify
   *  malformed structure, unsupported checks and the first enforced limit.
   *  An empty list covers structural checks only. Compare {@link recovery}
   *  separately after opening the same bytes. */
  static Preflight(buf: Uint8Array, options: { limits?: LoadLimits } = {}): SourcePreflightReport {
    return inspectSource(buf, options.limits ?? LoadLimits.defaults);
  }

  /** Parse PDF bytes under the supplied load limits. Recovery is automatic.
   *  Opening builds the object model and page index and retains the input.
   *  For deferred stream reads from a large file use {@link Document.OpenFile}.
   *  For Standard encryption, pass a user or owner password (default empty).
   *  A rejected password raises InvalidPasswordError. Read decrypted content
   *  normally. Save preserves supported encryption unless explicitly changed.
   *  Inspect {@link recovery} on success and use {@link Document.Preflight}
   *  to examine the original structure. Unrecoverable damage can still
   *  raise `PdfParseError`. Exceeding a limit raises `ResourceLimitError`. */
  static Open(buf: Uint8Array, opts: OpenOptions = {}): Document {
    return Document.openBytes(buf, opts);
  }

  /** Open bytes with the same password option as {@link Open} or a
   *  promise-based PubSec key provider. A rejected password rejects the
   *  promise with InvalidPasswordError. Read Authentication on the returned
   *  document. Keep the provider available for authenticated revision reads.
   *  Use {@link SaveAsync} for incremental writes with `keyTransportAsync`. */
  static async OpenAsync(buf: Uint8Array, opts: OpenAsyncOptions = {}): Promise<Document> {
    if (!opts.recipient || !('keyTransportAsync' in opts.recipient)) return Document.openBytes(buf, opts);
    const limits = opts.limits ?? LoadLimits.defaults;
    limits.enforce('maxFileBytes', buf.length, 'input');
    return Document.openBytesAsync(Uint8Array.from(buf), { ...opts, limits });
  }

  private static openBytes(buf: ByteInput, opts: OpenAsyncOptions, layout?: Partial<OpenLayout>): Document {
    const steps = Document.openSteps(buf, opts, layout);
    const next = steps.next();
    if (next.done) return next.value;
    steps.return(undefined as unknown as Document);
    throw new UnsupportedFeatureError('PubSec: use Document.OpenAsync with an asynchronous key transport');
  }

  private static async openBytesAsync(buf: Uint8Array, opts: OpenAsyncOptions, layout?: OpenLayout): Promise<Document> {
    const steps = Document.openSteps(buf, opts, layout);
    try {
      let next = steps.next();
      while (!next.done) next = steps.next(await next.value());
      return next.value;
    } finally { steps.return(undefined as unknown as Document); }
  }

  private static *openSteps(buf: ByteInput, opts: OpenAsyncOptions, layout?: Partial<OpenLayout>): OpenSteps<Document> {
    const limits = opts.limits ?? LoadLimits.defaults;
    // Before anything is read. The bound is on what a caller handed us, so it is
    // checked once against the whole input rather than per structure.
    limits.enforce('maxFileBytes', buf.length, 'input');
    const sourceVersion = sourceHeader(buf)?.[1];
    // One decode budget for the whole Open, shared by every build pass and then
    // by the document, so object streams decoded while parsing count against
    // the same running total as everything decoded afterwards.
    const budget = layout?.budget ?? new DecodeBudget(limits);
    let entries = new Map<number, XrefEntry>();
    let trailer: PdfDict | undefined;
    let xrefFailure: RecoveryReport | undefined;
    let revisions: PdfRevision[] = [];
    try {
      const r = layout?.xref ?? readXref(buf, limits, budget);
      entries = r.entries;
      trailer = r.trailer;
      revisions = r.revisions;
    } catch (e) { rethrowLimit(e);
      // A bound reached is not damage: sweeping here is exactly the brute-force
      // scan over a hostile file the bound just refused.
      if (e instanceof ResourceLimitError) throw e;
      const detail = e instanceof Error ? e.message : String(e);
      // Classify by what is actually wrong, not by the message text: if the
      // startxref pointer is missing, malformed or out of range, the pointer is
      // the fault; otherwise it pointed somewhere real and the xref there broke.
      xrefFailure = {
        reason: startxrefIsUsable(buf) ? 'xref-unparsable' : 'startxref-unreadable',
        detail, repaired: [], lost: [],
      };
    }

    // The sweep finds containers. The build pass registers their readable
    // members after decryption, before any missing trailer is synthesized.
    if (xrefFailure) {
      buf = sourceImage(buf);
      const sweep = sweepObjects(buf, limits);
      // dxfk.1's first message, preserved: "nothing in the file" and "objects
      // but no catalog" mean very different things to a caller.
      if (sweep.candidates.size === 0) throw new PdfParseError('no indirect objects found');
      const merged = new Map<number, XrefEntry>();
      for (const [num, list] of sweep.candidates) {
        const c = list[list.length - 1];
        merged.set(num, { type: 'offset', offset: c.offset, gen: c.gen });
      }
      // A surviving trailer always wins; synthesis runs only when there is none.
      const existing = Document.recoverTrailer(buf, sweep, merged, limits);
      // With no trailer there is no /Encrypt reference and no /ID. The dict is
      // findable by shape; /ID is not findable at all, and whether that is fatal
      // depends on the handler: R>=5 (AES-256) and PubSec derive their key
      // without it, R<=4 hashes it into the key and cannot.
      let encrypt: { num: number; dict: PdfDict } | undefined;
      if (!existing) {
        encrypt = findEncryptDict(merged, (n) => {
          const e = merged.get(n);
          if (!e || e.type !== 'offset') return null;
          return new ObjectParser(new Lexer(buf, e.offset), undefined, limits).parseIndirectObject().value;
        });
        const filter = encrypt?.dict.get('Filter');
        const R = encrypt?.dict.get('R');
        if (isName(filter) && filter.name === 'Standard' && typeof R === 'number' && R <= 4) {
          throw new PdfParseError(
            `cannot recover an encrypted document (revision ${R}): /ID was lost with `
            + 'the trailer and is required to derive the file key',
          );
        }
      }
      // The trailer's only role inside build() is /Encrypt and /ID, so a
      // provisional carrying just /Encrypt is enough to parse the whole document
      // and assemble the real trailer afterwards from what that one pass produced.
      const provisional: PdfDict = existing ?? new Map<string, PdfObject>();
      if (encrypt) provisional.set('Encrypt', ref(encrypt.num));
      const pass = yield* Document.build(buf, merged, provisional, opts, sweep.candidates, budget);
      let recovered = existing;
      if (!recovered) {
        const rebuilt = rebuildTrailer(pass.objects, merged, encrypt);
        recovered = rebuilt.trailer;
        xrefFailure.trailer = rebuilt.chosen;
      }
      xrefFailure.repaired = [...merged.keys()];
      xrefFailure.lost = [...pass.failed, ...pass.lostInObjStm];
      if (pass.objStmDamage.length > 0) xrefFailure.objectStreams = pass.objStmDamage;
      const doc = new Document(pass.objects, recovered, limits, budget);
      doc.rememberSaveSource(buf);
      doc.sourceVersion = sourceVersion;
      doc.#openCredentials = pass.credentials;
      doc.#authentication = pass.authentication;
      doc.revisions = revisions;
      if (pass.preserved)
        doc.preservedEncryptor = buildEncryptorFromKeys(pass.preserved.keys, pass.preserved.encryptDict);
      doc.permissions = pass.permissions;
      doc.recovery = xrefFailure;
      return doc;
    }
    // Unreachable: readXref either threw (handled above) or produced a trailer.
    if (!trailer) throw new PdfParseError('no trailer found');

    let pass = yield* Document.build(buf, entries, trailer, opts, undefined, budget);

    // Three damage signals reachable from here: an object that would not parse
    // at the offset the xref gave, a /Root that is not a catalog (a byte shift
    // that happened to land on a valid but wrong object), or an /ObjStm that
    // decoded only partially.
    let report: RecoveryReport | undefined;
    if (pass.failed.size > 0) {
      report = {
        reason: 'object-parse-failure',
        detail: `object ${[...pass.failed][0]} could not be parsed at its xref offset`,
        repaired: [], lost: [],
      };
    } else if (!Document.rootIsCatalog(pass.objects, trailer)) {
      report = {
        reason: 'root-not-catalog',
        detail: 'the trailer /Root did not resolve to a /Type /Catalog',
        repaired: [], lost: [],
      };
    } else if (pass.objStmDamage.length > 0) {
      const d = pass.objStmDamage[0];
      report = {
        reason: 'objstm-undecodable',
        detail: `object stream ${d.container} decoded ${d.recovered.length} of `
          + `${d.recovered.length + d.lost.length} objects`,
        repaired: [], lost: [],
      };
    }

    // A damaged container is the one signal the sweep cannot answer: an object
    // inside an /ObjStm has no `N G obj` header, so there is nothing to find.
    // Sweeping anyway would be pure cost on a file whose xref read cleanly.
    if (report && report.reason !== 'objstm-undecodable') {
      buf = sourceImage(buf);
      const sweep = sweepObjects(buf, limits);
      // Merge, never replace: entries the xref already had — including every
      // `compressed` one, which a sweep can never find — are kept, and swept
      // offsets fill only the gaps.
      const merged = new Map(entries);
      for (const [num, list] of sweep.candidates) {
        if (!merged.has(num)) {
          const c = list[list.length - 1];
          merged.set(num, { type: 'offset', offset: c.offset, gen: c.gen });
        }
      }
      pass = yield* Document.build(buf, merged, trailer, { ...opts, ...pass.credentials }, sweep.candidates, budget);
      report.repaired = pass.repaired;
      // Object failures take priority over the catalog check above. With a
      // readable xref, a persistent failure on that path remains fatal.
      //
      // `lostInObjStm` is deliberately not consulted here: an object inside a
      // container never had a repair to fail, so the rule this guard states does
      // not reach it. That is the whole of dxfk.3's exemption.
      //
      // Testing `rootIsCatalog` again here would be dead code: a document whose
      // /Root is not a catalog fails in the Document constructor regardless, so
      // the condition can never change the outcome. Verified by mutation.
      //
      // **Invariant (lj8t):** before refusing, each object still failing is
      // parsed ONCE MORE in the object parser's LENIENT mode, which skips a
      // stray delimiter where a dictionary key or array element belongs. It is
      // the last rung, never an earlier one: lenient parsing anywhere the sweep
      // runs would let a byte-shifted offset produce a plausible object. What
      // parses that way is REPAIRED and reported; what does not is refused
      // exactly as before. Acrobat PDFWriter 3.02's `/Title (pages))` in OPM
      // SF 50's /Info is the shape -- the strictness tests' `###` body sits in a
      // value position and is still refused.
      if (pass.failed.size > 0 && report.reason === 'object-parse-failure') {
        const retry = new Set(pass.failed);
        pass = yield* Document.build(buf, merged, trailer, { ...opts, ...pass.credentials }, sweep.candidates, budget, retry);
        if (pass.failed.size > 0) throw new PdfParseError(report.detail);
        report.repaired = [...new Set([...pass.repaired, ...retry])];
      }
    }

    if (report) {
      report.lost = [...pass.failed, ...pass.lostInObjStm];
      if (pass.objStmDamage.length > 0) report.objectStreams = pass.objStmDamage;
    }

    const doc = new Document(pass.objects, trailer, limits, budget);
    doc.rememberSaveSource(buf);
    doc.sourceVersion = sourceVersion;
    doc.#openCredentials = pass.credentials;
    doc.#authentication = pass.authentication;
    doc.revisions = revisions;
    if (pass.preserved)
      doc.preservedEncryptor = buildEncryptorFromKeys(pass.preserved.keys, pass.preserved.encryptDict);
    doc.permissions = pass.permissions;
    doc.recovery = report;
    return doc;
  }

  /** Find a trailer that still exists in the file: a `trailer` keyword first,
   *  then the dict of a /Type /XRef stream — the only route for an xref-stream
   *  file, which has no `trailer` keyword anywhere. Returns undefined when
   *  neither survives, which is the case trailer synthesis handles. */
  private static recoverTrailer(
    buf: Uint8Array, sweep: SweepResult, entries: Map<number, XrefEntry>, limits: LoadLimits,
  ): PdfDict | undefined {
    for (const at of sweep.trailerOffsets) {
      try {
        const d = new ObjectParser(new Lexer(buf, at), undefined, limits).parseObject();
        if (isDict(d) && d.get('Root') !== undefined) return d;
      } catch (e) { rethrowLimit(e); /* try the next one */ }
    }
    for (const e of entries.values()) {
      if (e.type !== 'offset') continue;
      try {
        const v = new ObjectParser(new Lexer(buf, e.offset), undefined, limits).parseIndirectObject().value;
        if (!isStream(v)) continue;
        const t = v.dict.get('Type');
        if (isName(t) && t.name === 'XRef' && v.dict.get('Root') !== undefined) return v.dict;
      } catch (err) { rethrowLimit(err); /* try the next one */ }
    }
    return undefined;
  }

  /** True when the trailer's /Root resolves to a /Type /Catalog in `objects`. */
  private static rootIsCatalog(objects: Map<number, PdfObject>, trailer: PdfDict): boolean {
    const r = trailer.get('Root');
    const root = isRef(r) ? objects.get(r.num) : r;
    if (!isDict(root)) return false;
    const t = root.get('Type');
    return isName(t) && t.name === 'Catalog';
  }

  /** Parse every entry in `entries` into a live object map, collecting the
   *  object numbers whose parse threw rather than throwing on the first one.
   *  `alternates` supplies fallback offsets for an object whose entry does not
   *  parse; it is only ever set on the recovery path. */
  private static *build(
    buf: ByteInput,
    entries: Map<number, XrefEntry>,
    trailer: PdfDict,
    opts: OpenAsyncOptions,
    alternates: Map<number, ObjCandidate[]> | undefined,
    budget: DecodeBudget,
    lenient?: ReadonlySet<number>,
  ): OpenSteps<BuildResult> {
    const limits = opts.limits ?? LoadLimits.defaults;
    // Raw (un-decrypted) resolver for the /Encrypt dict and /ID — these are never
    // encrypted, and must be read before a Decryptor exists.
    const rawObject = (num: number): PdfObject => {
      const e = entries.get(num);
      if (!e || e.type !== 'offset') return null;
      const p = new ObjectParser(new Lexer(buf, e.offset), (lenObj) => {
        const r = isRef(lenObj) ? rawObject(lenObj.num) : lenObj;
        return typeof r === 'number' ? r : undefined;
      }, limits);
      return p.parseIndirectObject().value;
    };
    const resolveRaw = (o: PdfObject | undefined): PdfObject =>
      o === undefined ? null : isRef(o) ? rawObject(o.num) : o;

    let decryptor: Decryptor | undefined;
    let credentials: OpenCredentials | undefined;
    let preserved: { keys: CryptKeys; encryptDict: PdfDict } | undefined;
    let permissions: Permissions | undefined;
    let encObjNum = -1;
    const encRef = trailer.get('Encrypt');
    if (encRef !== undefined) {
      if (isRef(encRef)) encObjNum = encRef.num;
      const encDict = resolveRaw(encRef);
      if (!isDict(encDict)) throw new PdfParseError('/Encrypt is not a dict');
      const filter = resolveRaw(encDict.get('Filter'));
      if (isName(filter) && filter.name === 'Adobe.PubSec') {
        const supplied = opts.recipient;
        if (!supplied) throw new InvalidPasswordError();
        const recipient = normalizeRecipient(supplied);
        const result = 'keyTransportAsync' in recipient
          ? yield () => buildPubSecDecryptorAsync(encDict, recipient, resolveRaw)
          : buildPubSecDecryptor(encDict, recipient, resolveRaw);
        decryptor = { decryptObject: result.decryptObject, keys: result.keys, authentication: { role: 'recipient' } };
        credentials = { recipient };
        permissions = result.permissions;
        preserved = { keys: result.keys, encryptDict: encDict };
      } else {
        const idArr = trailer.get('ID');
        const id0 = isArray(idArr) && isString(idArr[0]) ? idArr[0].bytes : undefined;
        const password = opts.password ?? '';
        decryptor = buildDecryptor(encDict, id0, password, resolveRaw);
        if (decryptor) {
          credentials = { password };
          preserved = { keys: decryptor.keys, encryptDict: encDict };
        }
        const P = resolveRaw(encDict.get('P'));
        if (typeof P === 'number') permissions = permissionsFromP(P);
      }
    }

    const objects = new Map<number, PdfObject>();
    const objStmCache = new Map<number, Map<number, PdfObject>>();
    // Keyed by container so the two decode sites — expandObjectStreams below and
    // parseEntry's compressed branch — cannot record the same container twice.
    const damagedStreams = new Map<number, ObjStmDamage>();
    // Objects currently being parsed. A recovered offset map can produce a
    // self-referential indirect /Length, which would otherwise recurse forever:
    // parseEntry memoizes only after parsing returns, so nothing breaks the loop.
    const inProgress = new Set<number>();

    // Parse one xref entry into `objects`, memoizing; recurses for forward refs
    // (e.g. an indirect stream /Length) and for object-stream containers.
    const parseEntry = (num: number): PdfObject => {
      const existing = objects.get(num);
      if (existing !== undefined) return existing;
      if (inProgress.has(num)) return null;
      const entry = entries.get(num);
      if (!entry) return null;
      inProgress.add(num);
      try {
        let value: PdfObject;
        // A free entry is a tombstone: the number is not in use in this
        // revision, so it produces no object at all. It must be tested BEFORE
        // the offset/compressed split, which is a two-way branch that would
        // otherwise read it as compressed and dereference a missing
        // `streamObj`. Skipping it is what stops a superseded object being
        // resurrected into the live map, where the all-objects scans behind
        // PDF/A and PDF/X validation would still see it.
        if (entry.type === 'free') { inProgress.delete(num); return null; }
        if (entry.type === 'offset') {
          const parser = new ObjectParser(new Lexer(buf, entry.offset), (lenObj) => {
            const r = isRef(lenObj) ? parseEntry(lenObj.num) : lenObj;
            return typeof r === 'number' ? r : undefined;
          }, limits, lenient?.has(num) === true, true);
          value = parser.parseIndirectObject().value;
          // Decrypt top-level offset objects, except the /Encrypt dict and any
          // cross-reference stream (/Type /XRef is never encrypted). An
          // encryption dictionary the trailer does NOT name is exempt too, by
          // shape (e8y8): it is plaintext like any other, and decrypting it
          // threw on AES unpadding and refused the whole document.
          const xt = isStream(value) ? value.dict.get('Type') : undefined;
          const isXRefStream = isName(xt) && xt.name === 'XRef';
          const isEncrypt = num === encObjNum || (isDict(value) && isEncryptDict(value));
          if (decryptor && !isEncrypt && !isXRefStream)
            value = decryptor.decryptObject(value, num, entry.gen);
        } else {
          let map = objStmCache.get(entry.streamObj);
          if (!map) {
            const s = parseEntry(entry.streamObj);
            if (!isStream(s)) throw new PdfParseError(`object stream ${entry.streamObj} is not a stream`);
            const r = decodeObjStm(s, entry.streamObj, limits);
            if (r.damage) damagedStreams.set(entry.streamObj, r.damage);
            map = r.objects;
            objStmCache.set(entry.streamObj, map);
          }
          // A number the container declared but did not produce resolves to
          // null, per the spec rule for a reference to a non-existent object.
          value = map.get(num) ?? null;
          // Objects from an object stream are already plaintext — do not decrypt.
        }
        if (isStream(value)) registerStream(value, budget);
        objects.set(num, value);
        return value;
      } finally {
        inProgress.delete(num);
      }
    };

    const failed = new Set<number>();
    const repaired: number[] = [];

    // Recovery path only (`alternates` is set nowhere else): an /ObjStm
    // container has its own `N G obj` header so the sweep finds it, but the
    // objects inside carry none. Register them before the build loop, or /Root
    // is unreachable in every compressed file. This must come *after* the
    // decryptor exists — an /ObjStm payload is encrypted — and parseEntry is
    // the loader that decrypts, which is why it is called here and not earlier.
    if (alternates) {
      const ex = expandObjectStreams(entries, parseEntry, limits);
      // Decoded members fill gaps in the entry map. Count them too.
      limits.enforce('maxObjects', entries.size, 'recovered objects');
      repaired.push(...ex.added);
      for (const d of ex.damaged) damagedStreams.set(d.container, d);
    }

    for (const num of entries.keys()) {
      try {
        parseEntry(num);
      } catch (e) {
        rethrowLimit(e);
        objects.delete(num);
        // Last occurrence wins, but only if it parses: on a tail-truncated file
        // the newest copy of an object is precisely the broken one, so walk the
        // candidate list downward to the previous good copy.
        const list = alternates?.get(num);
        let ok = false;
        for (let i = (list?.length ?? 0) - 1; i >= 0 && !ok; i--) {
          const c = list![i];
          if (entries.get(num)?.type === 'offset'
            && (entries.get(num) as { offset: number }).offset === c.offset) continue;
          entries.set(num, { type: 'offset', offset: c.offset, gen: c.gen });
          objects.delete(num);
          try {
            parseEntry(num);
            ok = true;
            repaired.push(num);
          } catch (e) {
            rethrowLimit(e);
            objects.delete(num);
          }
        }
        if (!ok) failed.add(num);
      }
    }

    // A `compressed` object carries no offset of its own, so it cannot be
    // repaired from a candidate list — it fails only because its /ObjStm
    // container did. If the container was repaired later in the loop above, that
    // reason no longer holds, so retry until nothing more improves. Without this
    // every compressed object visited before its container stays lost, which on
    // a compressed file means /Root itself.
    for (let progress = true; progress && failed.size > 0;) {
      progress = false;
      for (const num of [...failed]) {
        objects.delete(num);
        try {
          parseEntry(num);
          failed.delete(num);
          progress = true;
        } catch (e) {
          rethrowLimit(e);
          objects.delete(num);
        }
      }
    }

    // Object-stream containers were only holders; their contents now live
    // top-level, so drop the containers themselves.
    for (const [num, obj] of [...objects]) {
      if (isStream(obj)) {
        const t = obj.dict.get('Type');
        if (isName(t) && t.name === 'ObjStm') objects.delete(num);
      }
    }

    // Every number a damaged container declared but did not produce. Derived
    // from the damage records rather than from a throw, because a missing entry
    // resolves to null quietly — which is exactly why it must be reported.
    const lostInObjStm = new Set<number>();
    for (const d of damagedStreams.values()) for (const n of d.lost) lostInObjStm.add(n);

    return {
      objects, failed, lostInObjStm, preserved, credentials,
      authentication: decryptor ? Object.freeze(decryptor.authentication) : NO_AUTHENTICATION,
      objStmDamage: [...damagedStreams.values()],
      repaired, permissions,
    };
  }

  /** Open a PDF synchronously. Regular files of at least 64 MiB use
   *  positional reads with deferred stream payloads. Object dictionaries
   *  and the page index are still built during open. The same file and
   *  object limits apply as for Open. Keep the input unchanged and call
   *  Close in a finally block after the last operation that reads it.
   *  A whole-file recovery can instead load a snapshot and close the file. */
  static OpenFile(fileName: string, opts: OpenOptions = {}): Document {
    return Document.openFile(fileName, opts, SEEKABLE_FILE_THRESHOLD);
  }

  /** @internal A merge keeps all regular inputs open until it has written their ranges. */
  static openMergeInput(fileName: string, opts: OpenOptions): Document {
    return Document.openFile(fileName, opts, 0);
  }

  private static openFile(fileName: string, opts: OpenOptions, seekableThreshold: number): Document {
    const stat = statSync(fileName);
    (opts.limits ?? LoadLimits.defaults).enforce('maxFileBytes', stat.size, fileName);
    if (seekableThreshold === 0 && !stat.isFile()) throw new TypeError(`Expected a regular file: ${fileName}`);
    if (!stat.isFile() || stat.size < seekableThreshold)
      return Document.Open(new Uint8Array(readFileSync(fileName)), opts);
    const source = FileByteSource.open(fileName);
    let doc: Document | undefined;
    try {
      doc = Document.openBytes(source, opts);
      return doc;
    } finally {
      // Failed opens and whole-file recoveries have no further file reads.
      if (doc?.originalSource !== source) source.close();
    }
  }

  /** Release the input file. Repeated calls are safe. Further reads of
   * unloaded file ranges fail. Small files and byte-backed documents own no descriptor. */
  Close(): void {
    if (this.originalSource instanceof FileByteSource) this.originalSource.close();
  }

  /** Resolve a value: if it's a ref, fetch the object; otherwise return as-is. */
  resolve(o: PdfObject | undefined): PdfObject {
    if (o === undefined) return null;
    if (isRef(o)) return this.getObject(o.num);
    return o;
  }

  catalog(): PdfDict {
    const root = this.resolve(this.trailer.get('Root'));
    if (!isDict(root)) throw new PdfParseError('catalog (Root) is not a dict');
    return root;
  }

  /** Largest object number currently in the live map (0 when empty). */
  private maxObjNum(): number {
    let m = 0;
    for (const n of this.objects.keys()) if (n > m) m = n;
    return m;
  }

  /** @internal Allocate a fresh indirect object, returning its ref. */
  /** The ONE place an object enters the live map (`ibzo.7`): a stream is tied
   *  to this document's decode budget on the way in, so it decodes under the
   *  caller's policy and is charged to the running total however it arrived —
   *  allocated, replaced, imported from another document or merged. Every other
   *  insertion site called `objects.set` directly, and a page brought in with
   *  `AddPage` decoded under the defaults. `test/limits-acquired.test.ts`
   *  fails the build naming any direct `this.objects.set` outside this method. */
  private install(num: number, obj: PdfObject): void {
    if (isStream(obj)) registerStream(obj, this.decodeBudget);
    this.objects.set(num, obj);
  }

  allocObject(obj: PdfObject): PdfRef {
    const n = this.maxObjNum() + 1;
    this.install(n, obj);
    this.markModified();
    return ref(n);
  }

  /** @internal Build widget appearances against the existing resources. Only
   *  new objects and detached dictionaries may be written by the builder.
   *  Failed generation must leave even the next object number unchanged. */
  prepareWidgetObjects<T>(build: (draft: Document) => T): T {
    const last = this.maxObjNum();
    const objects = new Map(this.objects);
    const draft = new Document(objects, this.trailer, this.loadLimits, this.decodeBudget);
    const result = build(draft);
    for (const [id, obj] of objects) if (id > last) this.install(id, obj);
    this.markModified();
    return result;
  }

  /** Synchronously append a bounded PostScript or EPS job from its original
   * bytes. Returns only newly appended live pages. Plain PS may emit zero
   * or more pages. EPS yields one page sized from the outer bounding box.
   * Each call has a fresh interpreter and explicit font registry under
   * this document's loadLimits. Horizontal `Identity-H` jobs with one
   * `CIDFontType 2` descendant may download glyphs via `GlyphDirectory`.
   * Show strings use two bytes per CID. `GDBytes` describes the packed
   * glyph IDs in `CIDMap` and does not change the show string width.
   * A failed job leaves the destination unchanged. */
  AddPostScript(bytes: Uint8Array, options: PostScriptOptions = {}): PostScriptResult {
    const job = runPostScriptImport(bytes, options, this.loadLimits);
    return { pages: appendPsPages(this, job.pages, job.budget) };
  }

  /** @internal Prepare an entire PostScript job before publishing any objects.
   * Existing page dictionaries, branches and live handles retain their identity. */
  appendPsPagesInternal(pages: readonly PsPageOutput[], budget: PsBudget): Page[] {
    if (!pages.length) return [];
    const rootNum = this.requireIndirectPagesRoot();
    const root = this.objects.get(rootNum);
    if (!isDict(root)) throw new PdfParseError('PostScript append requires a /Pages dictionary');
    const kids = this.resolve(root.get('Kids'));
    if (!isArray(kids)) throw new PdfParseError('PostScript append requires a /Kids array');
    budget.items(kids.length + pages.length, 'PDF root Kids');
    budget.items(this.Pages.length + pages.length, 'PDF page handles');
    budget.work(this.objects.size + this.Pages.length + kids.length, 'PDF append staging');
    budget.allocate(128 + (kids.length + pages.length) * 16
      + (this.Pages.length + pages.length) * 32, 'PDF append lists');
    let next = this.maxObjNum();
    if (!Number.isSafeInteger(next) || next < 0) throw new PdfParseError('Unsafe PDF object numbering');
    const staged = new Map<number, PdfObject>();
    const allocate = (object: PdfObject): PdfRef => {
      if (!Number.isSafeInteger(next + 1)) throw new PdfParseError('Unsafe PDF object numbering');
      this.loadLimits.enforce('maxObjects', this.objects.size + staged.size + 1, 'PostScript append');
      budget.work(); budget.allocate(128, 'staged PDF object and ref');
      staged.set(++next, object);
      return ref(next);
    };
    const prepared = preparePsPages(pages, allocate, budget);
    const newKids = kids.slice(), numbers = this.pageObjNums.slice(), result: Page[] = [];
    for (const dict of prepared) {
      budget.work(); budget.allocate(128, 'PDF page handle and parent');
      dict.set('Parent', ref(rootNum));
      const pageRef = allocate(dict);
      newKids.push(pageRef); numbers.push(pageRef.num);
      result.push(new Page(this, dict, this.Pages.length + result.length + 1));
    }
    // No decoding, caller callbacks, traversal or policy checks after this point.
    for (const [num, object] of staged) this.install(num, object);
    root.set('Kids', newKids); root.set('Count', this.Pages.length + result.length);
    for (const page of result) this.Pages.push(page);
    this.pageObjNums = numbers;
    this.markModified();
    return result;
  }

  /** @internal Replace the object stored at `num` in place, so every existing
   *  indirect reference to it sees the new value (used to rewrite a shared
   *  stream — whose `raw` is immutable — without repointing each referrer). */
  replaceObject(num: number, obj: PdfObject): void {
    this.install(num, obj);
    this.markModified();
  }

  /** @internal Delete an indirect object from the live map. Callers must also
   *  remove any references to it. Used by PDF/A conversion to drop orphaned
   *  prohibited objects so re-validation (which scans all objects) agrees. */
  deleteObject(num: number): void {
    this.objects.delete(num);
    this.markModified();
  }

  /** @internal Record that the in-memory model has diverged from `originalSource`,
   *  so the next signature must be a full rewrite, and invalidate any cached
   *  signed output. Called from every tracked mutation entry point — including
   *  the in-place handle setters in `page.ts`/`annotation.ts`/`form.ts`, which
   *  edit live dicts/arrays without allocating a new object. */
  markModified(): void {
    this.#writeVersion++;
    this.#xfaPages = undefined;
    this.modified = true;
    this.pendingSignedBytes = undefined;
    this.pendingLayoutNeedsReopen = false;
  }

  /** @internal Whether {@link markModified} has been called. */
  isModifiedInternal(): boolean {
    return this.modified;
  }

  /** @internal Undo {@link markModified} after an operation that put every
   *  object back exactly as it found it (`simpleembed.ts` declining every
   *  font). Only the caller that saw the flag clear beforehand may call it. */
  clearModifiedInternal(): void {
    this.modified = false;
  }

  /** Parse the stored bytes with the opening credentials and current load limits. */
  private reopen(bytes: Uint8Array, layout?: OpenLayout): Document {
    return Document.openBytes(bytes, { ...this.#openCredentials, limits: this.loadLimits }, layout);
  }

  private hasAsyncRecipient(): boolean {
    const recipient = this.#openCredentials?.recipient;
    return recipient !== undefined && 'keyTransportAsync' in recipient;
  }

  private reopenForOperation(bytes: Uint8Array, layout?: OpenLayout): Document | Promise<Document> {
    if (!this.hasAsyncRecipient()) return this.reopen(bytes, layout);
    return Document.openBytesAsync(bytes, { ...this.#openCredentials, limits: this.loadLimits }, layout);
  }

  /** A byte image may be exposed by Save. Keep the image being authenticated
   *  and the image being read or appended identical across an async callback. */
  private snapshotForAuthentication(bytes: Uint8Array): Uint8Array {
    if (!this.hasAsyncRecipient()) return bytes;
    this.loadLimits.enforce('maxFileBytes', bytes.length, 'input');
    return Uint8Array.from(bytes);
  }

  private requireCurrentWrite(version: number): void {
    if (this.#writeVersion !== version)
      throw new UnsupportedFeatureError('the document changed during authentication: retry with the current document');
  }

  /** The live /Info dict, or undefined when there is none. */
  private currentInfo(): PdfDict | undefined {
    const info = this.resolve(this.trailer.get('Info'));
    return isDict(info) ? info : undefined;
  }

  private copyInfoTo(out: Document, info: PdfDict, resources: ReadonlyMap<number, number>,
    selected: ReadonlyMap<PdfDict, PdfRef>): void {
    const copied = new Map<number, PdfRef>();
    let next = out.maxObjNum();
    const pending: Array<[PdfRef, PdfObject]> = [];
    const reserve = (value: PdfObject, target = ref(++next)) => {
      pending.push([target, value]);
      return target;
    };
    const root = reserve(info);
    out.trailer.set('Info', root);
    const sourceRoot = this.trailer.get('Info');
    if (isRef(sourceRoot)) copied.set(sourceRoot.num, root);
    const remap = (r: PdfRef): PdfRef => {
      const known = copied.get(r.num);
      if (known) return known;
      const value = this.resolve(r);
      const occurrence = isDict(value) ? selected.get(value) : undefined;
      if (occurrence) return occurrence;
      const shared = resources.get(r.num);
      // Private metadata may refer back to document structure. Terminate
      // those edges here so they cannot import an omitted page tree.
      const type = isDict(value) ? this.resolve(value.get('Type')) : null;
      const kind = isName(type) ? type.name : undefined;
      let mapped: PdfRef;
      if (kind === 'Catalog') mapped = out.trailer.get('Root') as PdfRef;
      else if (kind === 'Pages') mapped = ref(out.requireIndirectPagesRoot());
      else if (kind === 'Page') mapped = reserve(null);
      // Keep the existing resource identity while detaching mutable string
      // and stream bytes reachable from this private Info value.
      else mapped = reserve(value, shared === undefined ? undefined : ref(shared));
      copied.set(r.num, mapped);
      return mapped;
    };
    for (const [target, value] of pending) {
      const object = isRef(value) ? remap(value) : structuredClone(value);
      rewriteRefs(object, remap);
      out.install(target.num, object);
    }
  }

  /** The interactive form (AcroForm) fields, rebuilt from the live catalog on
   *  each access. A document without /AcroForm yields a Form with no Fields.
   *  Look up terminal fields by exact full name. Reacquire the form after
   *  a different handle changes password masking. */
  get Form(): Form {
    return new Form(this);
  }

  /** Describe every terminal AcroForm field in tree order, including read-only
   *  fields and buttons. Version 1 includes effective flags, text limits and
   *  choice labels and exports. The snapshot omits answers and stays usable
   *  after Close(). Export again after template edits.
   *  See {@link ExportAnswerSchema} for accepted answer types. */
  ExportFieldInventory(): FieldInventory {
    return collectFieldInventory(this);
  }

  /** Export a detached JSON Schema Draft 2020-12 for editable AcroForm answers.
   *  Keys are literal full names. The first matching field controls eligibility.
   *  Required keys must be present. Editable no-export fields are included.
   *  Check text length, validation actions and barcode capacity separately.
   *  See {@link ExportFieldInventory} for labels and text settings. */
  ExportAnswerSchema(): AnswerSchema {
    return collectAnswerSchema(this.Form.Fields);
  }

  /** Snapshot an unsigned AcroForm before reading the first record.
   *  Any remaining XFA packet or duplicate full name prevents filling.
   *  Missing or undefined values keep the original, null clears it.
   *  Each copy starts from the snapshot. Only keepFields stay interactive.
   *  Separate output yields lazily and stops at the first invalid row.
   *  To calculate a total, keep it and its input fields, call
   *  Form.Recalculate on each copy and check the report before flattening. */
  FillFormRecords(records: Iterable<FormRecord>, options?: FillFormOptions & { output?: 'separate' }): IterableIterator<Document>;
  /** Collect all filled copies and merge in input order. Conflicting
   *  field names follow Document.Merge. Each retained field needs a
   *  page widget. Custom field scripts retain literal names and the merge
   *  omits document helpers. For calculated invoices, recalculate and
   *  flatten separate copies before merging them. An empty input produces
   *  a document with no pages. */
  FillFormRecords(records: Iterable<FormRecord>, options: FillFormOptions & { output: 'combined' }): Document;
  FillFormRecords(records: Iterable<FormRecord>, options: FillFormOptions): IterableIterator<Document> | Document;
  FillFormRecords(records: Iterable<FormRecord>, options: FillFormOptions = {}): IterableIterator<Document> | Document {
    if (this.signedInSession || this.signatureFields().some(t => t.isSigned))
      throw new UnsupportedFeatureError('FillFormRecords: a filled copy would invalidate the template signature');
    const snapshot = this.copyForExport();
    const rows = fillFormRecords(snapshot, records, options, () => snapshot.copyForExport());
    return options.output === 'combined' ? Document.mergeFileInputs([...rows], snapshot.loadLimits, false) : rows;
  }

  /** Export current AcroForm values as FDF. XFA datasets are separate. Pass
   *  `includeEmpty: true` to send unchecked boxes as /Off. Otherwise
   *  their current state on the receiving form survives import. Pass
   *  `{ annotations: true }` to include supported annotations, assigning
   *  missing /NM names in the source. Assign distinct names on each page
   *  before export because generated names can collide with existing ones.
   *  FDF carries the full /AP dictionary, group relationships and review states.
   *  All four form data exports ignore NoExport unless respectNoExport is true. */
  ExportFdf(opts: ExportFormDataOptions = {}): Uint8Array {
    return writeFdf(collectFormData(this, opts));
  }

  /** Export AcroForm values as XFDF. XFA dataset values and document
   *  metadata stay with the source. Set `includeEmpty: true` to send
   *  unchecked boxes as Off. With `annotations: true`, include
   *  supported annotations and assign missing /NM names in the source.
   *  Assign unique names per page before export. XFDF carries reply targets
   *  but omits /RT, /State and /StateModel. Use {@link ExportFdf} for groups
   *  and review states. Set respectNoExport to skip flagged fields without
   *  suppressing annotations. A normal appearance
   *  travels as a base64 PDF fragment, or as base64 COS XML when it contains
   *  nested streams such as a stamp's image and soft mask. Only stream-valued
   *  /AP /N entries travel this way. For the whole /AP dictionary use
   *  {@link ExportFdf} with `annotations: true`. */
  ExportXfdf(opts: ExportFormDataOptions = {}): Uint8Array {
    return writeXfdf(collectFormData(this, opts));
  }

  /** Apply FDF values by full field name. Check skipped for unknown
   *  names and rejected values. Other accepted changes stay in place.
   *  Fields omitted from the data keep their values and appear in
   *  neither report list. A checkbox reads any nonempty state except
   *  Off as checked.
   *  FDF reads string-valued /RV. For rich text, check RichTextValue and
   *  call Form.GenerateAppearances() after import to refresh the display.
   *  On a hybrid form, use {@link SetXfaDatasetValue} separately for XFA.
   *
   *  Pass `{ annotations: true }` to apply supported annotations as well.
   *  Each entry targets a zero-based page and replaces a matching /NM
   *  there. Two entries with the same page and name count as two imports
   *  but occupy one slot. Unnamed entries can append again on repeated import.
   *  Inspect importedAnnots and skippedAnnots separately from field results.
   *  Importing a reviewer's note leaves the document authors in Info and
   *  XMP unchanged. */
  ImportFdf(bytes: Uint8Array, opts: ImportOptions = {}): ImportReport {
    return applyFormData(this, readFdf(bytes), opts);
  }

  /** Import AcroForm values from XFDF, leaving XFA packets unchanged.
   *  Omitted fields keep their values. Use the checkbox state Off to
   *  clear a check mark. The string "false" checks the box.
   *  For rich text, check RichTextValue and call Form.GenerateAppearances()
   *  after import to refresh the display before saving.
   *  With `annotations: true`, reads normal appearances encoded as PDF fragments
   *  or Acrobat COS XML. An unreadable payload alone causes no skip. Import
   *  regenerates artwork where possible. A stamp can arrive without artwork.
   *  Note authors remain annotation properties. See {@link ImportFdf} for
   *  annotation handling and the import report. */
  ImportXfdf(bytes: Uint8Array, opts: ImportOptions = {}): ImportReport {
    return applyFormData(this, readXfdf(bytes), opts);
  }

  /** Export AcroForm values and options as JSON. Checkbox values are
   *  booleans, radio groups use export values and multi-select choices
   *  use arrays. Set respectNoExport to omit flagged fields and their
   *  options. Use includeEmpty to keep unchecked boxes and empty lists.
   *  Export reads stored values. Call Form.RefreshBarcodes first to
   *  include recalculated paper barcodes. Use XFDF for annotations. */
  ExportJson(opts: ExportJsonOptions = {}): string {
    if ((opts as { annotations?: unknown }).annotations)
      throw new UnsupportedFeatureError('ExportJson does not carry annotations; use ExportXfdf');
    const { indent, includeEmpty, respectNoExport, file } = opts;
    if (indent !== undefined && (!Number.isInteger(indent) || indent < 0 || indent > 10))
      throw new RangeError('indent must be an integer from 0 to 10');
    return writeFormJson(collectFormData(this, { includeEmpty, respectNoExport, file }, true), indent);
  }

  /** Import a JSON string or UTF-8 bytes. The destination supplies the
   *  field options. An empty array clears a multi-select list. A malformed file
   *  is refused whole with `PdfParseError`; a field with no match, a value
   *  the field rejects and an entry whose stated type differs from the field's
   *  are reported in `skipped` rather than thrown. */
  ImportJson(src: string | Uint8Array): ImportReport {
    return applyFormData(this, readFormJson(src));
  }

  /** Export AcroForm values as UTF-8 XML under a fields root, with one
   *  element per name segment. Use respectNoExport to skip flagged fields.
   *  For native XFA answers use GetXfaDatasetFields. A radio group writes
   *  its export, a checkbox its on-state name or `Off`, a multi-select list
   *  one element per value. A name segment XML cannot spell as an element is
   *  written with a safe name and the real name in `xfdf:original`.
   *  Characters forbidden in XML 1.0 are removed from values. */
  ExportXml(opts: ExportXmlOptions = {}): Uint8Array {
    const o = opts as { annotations?: unknown; file?: unknown };
    if (o.annotations) throw new UnsupportedFeatureError('ExportXml does not carry annotations; use ExportXfdf');
    if (o.file !== undefined) throw new UnsupportedFeatureError('ExportXml does not carry a source file; use ExportXfdf or ExportJson');
    const { includeEmpty, respectNoExport } = opts;
    return writeFormXml(collectFormData(this, { includeEmpty, respectNoExport }, true));
  }

  /** Import UTF-8 AcroForm XML. Sibling leaves for the same field supply
   *  successive values. An empty leaf can be rejected as an unknown choice
   *  (mqha). Check skipped and use JSON [] to clear a multi-select list.
   *  Unparseable XML throws PdfParseError. */
  ImportXml(bytes: Uint8Array): ImportReport {
    return applyFormData(this, readFormXml(bytes, this.loadLimits));
  }

  /** The document's optional-content model, rebuilt from the live catalog
   *  on each access. Reading Layers and Configs leaves the document intact.
   *  Accessing Default creates a missing configuration. Rendering and page
   *  text extraction follow the default without creating one. */
  get OptionalContent(): OptionalContent {
    return new OptionalContent(this);
  }

  GetMetadata(): Metadata {
    return readMetadata(this.currentInfo(), (o) => this.resolve(o));
  }

  private xmpPacketBytes(): Uint8Array | undefined {
    const md = this.resolve(this.catalog().get('Metadata'));
    return isStream(md) ? inflateStream(md, { resolve: value => this.resolve(value) }) : undefined;
  }

  /** A copy of the decoded catalog XMP packet, including any BOM and padding.
   *  An absent packet returns undefined. An empty stream returns zero bytes. */
  GetXmpRaw(): Uint8Array | undefined {
    const bytes = this.xmpPacketBytes();
    return bytes === undefined ? undefined : new Uint8Array(bytes);
  }

  /** Store an exact copy of the packet bytes. Synchronize /Info explicitly with SyncMetadata. */
  SetXmpRaw(bytes: Uint8Array): void {
    if (!(bytes instanceof Uint8Array)) throw new TypeError('SetXmpRaw expects a Uint8Array');
    this.installXmpBytes(new Uint8Array(bytes));
  }

  /** Read the document-level XMP packet at /Root /Metadata as structured
   *  data. Returns an empty object when there is no metadata stream.
   *  Read Info separately with {@link GetMetadata}. The summary takes
   *  the first listed title or description. Use {@link GetXmpValue}
   *  for a language choice or a lookup by namespace URI, including
   *  PDF/X identification under an alternate prefix. */
  GetXmp(): XmpMetadata {
    const bytes = this.xmpPacketBytes();
    return bytes === undefined ? {} : readXmp(bytes, this.loadLimits);
  }

  /** One XMP property as a typed value (`o6uu.4`), found by namespace URI and
   *  local name among the packet's top-level properties; `undefined` when
   *  there is no packet, the property is absent, or the packet will not parse.
   *  Resource-limit errors propagate. Inspect an array's `raw.items`
   *  for language tags and item qualifiers. `asArray()` returns the
   *  values alone. */
  GetXmpValue(namespaceUri: string, propName: string): XmpValue | undefined {
    try {
      const bytes = this.xmpPacketBytes();
      return bytes === undefined ? undefined : findXmpValue(parseRdfPacket(bytes, this.loadLimits), namespaceUri, propName);
    } catch (e) {
      rethrowLimit(e);
      return undefined;
    }
  }

  /** Write one top-level XMP property (`o6uu.8`). A null value deletes
   *  the property. A language map replaces all alternatives. Use SetXmp
   *  to edit only the default title or description. Unrelated properties
   *  survive in a parseable packet. For a shared field the writer mirrors
   *  the new value to /Info or removes the key if /Info cannot represent it.
   *  Validation and serialization precede any /Info edit. A rejected
   *  input (TypeError or RangeError) leaves both stores unchanged. */
  SetXmpValue(namespaceUri: string, propName: string, value: XmpValueInput | null, opts: XmpWriteOptions = {}): void {
    checkXmpWrite(namespaceUri, propName, value, opts);
    const existing = this.xmpPacketBytes();
    const text = editXmpPacketWith(existing, (p) => {
      const i = p.properties.findIndex((q) => q.ns === namespaceUri && q.name === propName);
      if (value === null) {
        if (i < 0) return false;
        p.properties.splice(i, 1);
        return true;
      }
      const prop = { ns: namespaceUri, name: propName, value: toRdfValue(value) };
      if (i < 0) p.properties.push(prop); else p.properties[i] = prop;
      if (opts.prefix !== undefined) claimPrefix(p, namespaceUri, opts.prefix);
      return true;
    }, this.loadLimits);
    // The mirror runs even when the packet did not change (`o6uu.12`): deleting
    // a property XMP never held must still delete the /Info key describing it,
    // and an /Info that disagrees with an unchanged packet is brought in line.
    // `planSync` writes only what differs, so agreement touches nothing.
    const field = mirroredField(namespaceUri, propName);
    if (field !== undefined) {
      const plan = planSync(infoSide(this.currentInfo(), (o) => this.resolve(o)),
        xmpSide(text !== undefined ? new TextEncoder().encode(text) : existing, this.loadLimits), 'xmpToInfo');
      const info: MetadataUpdate = {};
      // Unreadable for /Info (a struct title, a date that will not convert):
      // delete rather than keep /Info describing the value just replaced.
      if (plan.skipped.includes(field)) (info as Record<string, unknown>)[field] = null;
      else if (plan.changed.includes(field)) (info as Record<string, unknown>)[field] = plan.info[field];
      if (Object.keys(info).length > 0) applyUpdate(this.ensureInfo(), info);
    }
    if (text !== undefined) this.installXmpText(text);
  }

  /** Reconstruct all pages as one GFM string without page separators.
   *  Export page content only. Read catalog metadata separately with
   *  {@link GetXmpValue}. Use tags to retain drawn bullets and task states.
   *  Detected vector plots become PNG crops with their labels. Captions
   *  and surrounding prose outside successful crops remain editable.
   *  For figures without a crop, put caption text in a sibling paragraph
   *  to keep it in the export.
   *  Images use data URIs. For external files use {@link ToMarkdownAssets}.
   *  Damage can leave the result partial or empty. Resource limits,
   *  cancellation and caller errors propagate. */
  ToMarkdown(options?: MarkdownExportOptions): string {
    return renderDocumentToMarkdown(this, options);
  }

  /** Export Markdown asynchronously with cooperative progress and cancellation. */
  ToMarkdownAsync(options?: MarkdownExportOptions): Promise<string> {
    return renderDocumentToMarkdownAsync(this, options);
  }

  /** Render every page to Markdown plus the image files it references.
   *
   *  With the default `images: 'inline'` this is `ToMarkdown` with an empty
   *  `images` list. With `images: 'external'` each distinct encoded image,
   *  including a detected plot crop, becomes one asset to write at
   *  `asset.path` relative to the Markdown. Each call starts a new
   *  asset list. Use separate directories for independent exports. See
   *  `saveMarkdownFile` in the Node helpers for the file-writing form. */
  ToMarkdownAssets(options?: MarkdownExportOptions): MarkdownExportResult {
    return renderDocumentToMarkdownAssets(this, options);
  }

  /** Export Markdown and its image assets asynchronously with cooperative progress and cancellation. */
  ToMarkdownAssetsAsync(options?: MarkdownExportOptions): Promise<MarkdownExportResult> {
    return renderDocumentToMarkdownAssetsAsync(this, options);
  }

  /** Export PDF pages with shared assets. Omit pages or pass [] for all.
   *  Distinct one-based numbers keep first request order. Preserve relative
   *  paths in files, including assets outside entryPoints.
   *  Each entry point is a complete HTML document. With `split: true` each
   *  page has its own entry point and any HTML form is local to that file.
   *  In semantic mode a figure spanning pages contributes only the crop
   *  for the selected page to each separate entry. */
  ToHtmlBundle(options: HtmlBundleOptions = {}): ExportBundle {
    return htmlBundle(this, options);
  }

  /** Export one SVG per selected PDF page in first request order, keeping
   *  the original page numbers. Omit pages or pass [] for all pages.
   *  Types 2 and 3 use native gradients.
   *  Function and mesh shadings use PNG patches at patchDpi (default 144).
   *  Keep the relative asset paths when writing the returned files. */
  ToSvgBundle(options: SvgBundleOptions = {}): ExportBundle {
    return svgBundle(this, options);
  }

  /** Serialize the existing structure as XML rooted at `StructTreeRoot`.
   *  Keep authored roles, direct `/A` attributes and marked text from pages
   *  and Form XObjects in reading order. Link labels stay inline. Annotation
   *  targets, `/Alt` and `/ActualText` are omitted. For a Formula, read
   *  the element's ActualText for the transcription with script markers.
   *  An empty tree produces an empty root. The catalog flag alone does
   *  not establish whether there is a tree.
   *  @throws UnsupportedFeatureError if {@link GetStructTree} returns null.
   *  @see {@link AutoTag} for inferring structure, {@link ExportXml} for form data. */
  ToXml(): string {
    return taggedXml(this);
  }

  /** Export all pages as reflowable HTML by default. A partial structure
   *  tree can omit untagged text-only pages. Compare their text with fixed
   *  output. Inferred headings can include decorative watermarks.
   *  Detected vector plots become PNG crops in display orientation.
   *  Path grouping runs only on unstructured pages. An inferred plot
   *  selects page-by-page processing. A tagged figure can also use
   *  its marked images and describes the first exportable part. If none
   *  can be encoded, an img with alt alone can remain. Check nested captions
   *  on bitmap or text-only figures. A separate paragraph keeps them in
   *  reading order when there is no crop. A tagged table can
   *  identify its page through its cells. If only a paragraph or span
   *  inside a cell identifies the page, the table can be omitted.
   *  A border alone supplies no table structure on an untagged page.
   *  Fixed mode positions spans in drawing order over each page's
   *  backdrop and supports fillable controls. Use `fragment: true` for
   *  body markup without positioning CSS or {@link ToHtmlBundle} for separate assets.
   *  See {@link HtmlOptions} for backdrop and form behaviour. */
  ToHtml(options?: HtmlOptions): string {
    return renderDocumentToHtml(this, options);
  }

  /** Export HTML asynchronously with cooperative progress and cancellation. */
  ToHtmlAsync(options?: HtmlOptions): Promise<string> {
    return renderDocumentToHtmlAsync(this, options);
  }

  /** Render every page to a `.docx` (Office Open XML).
   *
   *  `mode: 'flow'` (the default) reconstructs the document from the tagged
   *  structure tree when there is one and from font-size heuristics when there
   *  is not — the same model `ToHtml` and `ToMarkdown` read — and reflows it,
   *  with pages concatenated and no page break between them. Detected plots
   *  travel as PNGs at the displayed size after page rotation. Labels
   *  inside the image become pixels. Surrounding text stays editable.
   *  Emphasis is
   *  *inferred* from the producing font rather than declared by the PDF.
   *
   *  `mode: 'textbox'` reproduces each page's own geometry instead: every run
   *  of text becomes a page-anchored frame at its PDF position, with one
   *  section per page carrying that page's size. Word re-measures the text with
   *  a substituted face, so intra-frame spacing is Word's rather than the
   *  PDF's. Rotated and vertical runs are placed unrotated, `/Link`
   *  hyperlinks are not recovered, and vector ink reaches the output only under
   *  `backdrop: 'raster'`.
   *
   *  Images travel inside the package either way, so there is no assets variant
   *  to call. Recovers damaged content; caller cancellation/errors propagate. */
  ToDocx(options?: DocxOptions): Uint8Array {
    return renderDocumentToDocx(this, options);
  }

  /** Export DOCX asynchronously with cooperative progress and cancellation. */
  ToDocxAsync(options?: DocxOptions): Promise<Uint8Array> {
    return renderDocumentToDocxAsync(this, options);
  }

  /** Return XLSX bytes in document order. By default, select pages, join
   *  adjacent continuations and write each logical table with literal text
   *  and merged spans. Nested tables follow their parent in depth-first
   *  order. Set `inferTypes`, `presentation` and `stackTables` independently.
   *  Use `mode: 'pages'` for positioned text and pictures, including a
   *  worksheet for each selected blank page. See {@link XlsxExportOptions}. */
  ToXlsx(options: XlsxExportOptions = {}): Uint8Array {
    return runOperation('ToXlsx', options, context => xlsxSteps(this, options, context));
  }

  /** Export the same workbook as {@link ToXlsx} with cooperative progress
   *  and cancellation. Reports `pages` for source pages, then `sheets`
   *  for table sheets or `tables` for stacked tables. Yields between work
   *  units. ZIP packaging is synchronous and the result is held in memory. */
  ToXlsxAsync(options: XlsxExportOptions = {}): Promise<Uint8Array> {
    return runOperationAsync('ToXlsx', options, context => xlsxSteps(this, options, context));
  }

  /** Render all pages to an EPUB 3 archive with embedded images and a chapter
   *  navigation document. Chapters start at the shallowest heading level in
   *  the reflowed content. Text before the first heading gets a leading chapter.
   *  A document without headings produces one chapter. */
  ToEpub(options?: EpubOptions): Uint8Array {
    return renderEpub(this, this.Pages, options ?? {});
  }

  /** Export EPUB asynchronously with cooperative progress and cancellation. */
  ToEpubAsync(options?: EpubOptions): Promise<Uint8Array> {
    return renderEpubAsync(this, this.Pages, options ?? {});
  }

  /** Rasterize the selected pages into one multi-page TIFF.
   *
   *  `pages` accepts a 1-based list or a range such as `"1-5,8,12-"` and
   *  defaults to all pages. Selections are sorted and deduplicated.
   *  An empty selection throws TypeError. Out-of-range pages normally
   *  throw RangeError. A zero range endpoint such as '1-0' currently
   *  throws TypeError. Each selected page contributes one frame at its rendered
   *  pixel dimensions. All frames are held until the file is encoded.
   *
   *  One compression applies to every frame. Deflate is the default.
   *  `'none'`, `'lzw'` and `'packbits'` also support every colour mode.
   *  `'g3'` (one-dimensional T.4) and `'g4'` (T.6) require
   *  `mode: 'bilevel'` or throw TypeError. Check this pairing before
   *  calling with a custom backend. For RGB and gray the backend can
   *  receive every selected page before the encoder rejects the request.
   *  Choose a global `threshold`
   *  with optional `dither`, or supply `bradley` for local thresholds.
   *  RGB mode supports a transparent background.
   *  Use `indexed4` or `indexed8` with an opaque background for up to 16 or 256
   *  colors per page. Supply `paletteMapper` to choose the colors and indices. */
  ToTiff(options?: TiffExportOptions): Uint8Array {
    return renderDocumentToTiff(this, options ?? {});
  }

  /** Use the same selection and compression as {@link ToTiff}. Yield between
   *  page renders and final encoding. The rendered frames remain in memory. */
  ToTiffAsync(options?: TiffExportOptions): Promise<Uint8Array> {
    return renderDocumentToTiffAsync(this, options ?? {});
  }

  /** Render every page in order to an encoded image (PNG by default).
   *  Fits the rotated CropBox (or MediaBox with `box: 'media'`) inside `maxSize` pixels,
   *  preserving aspect ratio subject to pixel rounding. The longest edge
   *  equals the bound, including enlargement. An empty document returns [].
   *  Includes blank pages. After AddPlainText this covers the whole
   *  document, including any pages present before the import. Other
   *  image options follow `Page.ToImage`. This does not edit the PDF. */
  ToThumbnails(options: ThumbnailOptions): Uint8Array[] {
    return renderDocumentToThumbnails(this, options);
  }

  /** Yield between the `render` and `encode` stages of each thumbnail.
   *  Use `pageNumber` to track pages. Cancellation rejects without returning
   *  the images accumulated so far. */
  ToThumbnailsAsync(options: ThumbnailOptions): Promise<Uint8Array[]> {
    return renderDocumentToThumbnailsAsync(this, options);
  }

  /** Render a nonempty selection as one RGB PNG in the requested order,
   *  including repeats. Captions use the source page label or number.
   *  maxCanvasPixels covers the whole grid, including margins. */
  ToContactSheet(options: ContactSheetOptions = {}): Uint8Array {
    return renderContactSheet(this, options, Document.New);
  }

  /** Export mixed content in tag order or infer blocks from page layout.
   *  Lists and table cells can contain nested content. With includeAssets
   *  enabled, resolve figure assetIds against the returned assets array.
   *  For offsets into physical page text use {@link ExportTextRecords}. */
  ExportReadingOrder(options: ReadingOrderOptions = {}): ReadingOrderExport {
    return exportReadingOrder(this, options);
  }

  /** Export selected pages once in ascending order, including pages without
   *  matches. Omit find for words. Slice the returned page text using the
   *  record's UTF-16 offsets. Context lengths count Unicode code points. */
  ExportTextRecords(options: TextRecordOptions = {}): TextRecordsExport {
    return exportTextRecords(this, options);
  }

  /** Serialize the records from {@link ExportTextRecords} as CSV with a
   *  header and CRLF endings. Quoted fields can contain line breaks.
   *  Parse quads as JSON after decoding the CSV field. */
  ExportTextRecordsCsv(options: TextRecordOptions = {}): string {
    return exportTextRecordsCsv(this, options);
  }

  /** Append one page per frame of an image file, sized to each frame.
   *
   *  A multi-frame TIFF, GIF or WebP becomes one page per displayed frame.
   *  WebP requires an ImageMagick 7 executable via `webpExecutable`. JPEG,
   *  PNG and BMP yield single pages. `frames` selects a subset (0-based,
   *  normalized ascending and deduped) and `dpi` sizes the pages, defaulting to
   *  72 so one pixel is one point. Use `dpi: 'metadata'` for per-axis density
   *  or `honorExifOrientation: true` to apply JPEG rotation and mirroring.
   *
   *  A local decode failure appears in skipped with the zero-based frame
   *  index and reason. Invalid selections, unreadable sources, missing
   *  codecs, resource limits and a selection with no decodable frame throw.
   *  Completed pages remain if an operation is interrupted. */
  AddImagePages(data: Uint8Array, options?: AddImagePagesOptions): AddImagePagesResult {
    return addImagePages(this, data, options ?? {});
  }

  /** Yield between cooperative work units; cancellation leaves completed edits. */
  AddImagePagesAsync(data: Uint8Array, options?: AddImagePagesOptions): Promise<AddImagePagesResult> {
    return addImagePagesAsync(this, data, options ?? {});
  }

  /** Return the logical structure root, or null if no dictionary resolves.
   *  This lookup is independent of the catalog flag reported by {@link IsTagged}. */
  GetStructTree(): StructTreeRoot | null {
    const stRef = this.catalog().get('StructTreeRoot');
    const st = this.resolve(stRef);
    if (!isDict(st)) return null;
    return new StructTreeRoot(this, st, isRef(stRef) ? stRef : undefined);
  }

  /** Return recognized text, pixel boxes and PDF-space corners without editing
   *  the PDF. Accepts documents with signature fields. Pages with extractable
   *  text are skipped unless `force` is set. Reports and onPage callbacks
   *  follow PDF page order. Check status even for empty text. An engine
   *  can succeed with zero spans. */
  RecognizeText(engine: OcrEngine, opts?: RecognizeTextOptions): Promise<RecognizeTextReport> {
    return recognizeText(this, engine, opts);
  }

  /** Add invisible, searchable text at the boxes supplied by the OCR engine
   *  (`3ywf.3`). Pages with extractable text are skipped unless `force` is set.
   *  Forcing a new layer preserves existing text. Check the per-page report
   *  for failures and dropped spans. Cancellation leaves completed layers in
   *  place. For documents with signature fields use {@link RecognizeText}. */
  MakeSearchable(engine: OcrEngine, opts?: MakeSearchableOptions): Promise<MakeSearchableReport> {
    return makeSearchable(this, engine, opts);
  }

  /** Summarize selected page text, combining partial summaries for long
   *  selections. Only the final call receives `instructions`. Throws
   *  `RangeError` if the selection has no extractable text. */
  Summarize(model: AiModel, opts?: SummarizeOptions): Promise<SummarizeResult> {
    return summarize(this, model, opts);
  }

  /** Ask the model about locally ranked passages in one call. Review the
   *  returned excerpts alongside the answer. Citations are restricted to
   *  pages sent and cleared when the model reports `found: false`. Throws
   *  `RangeError` before the call if the selection has no extractable text
   *  or the question leaves no room for an excerpt. */
  Ask(model: AiModel, question: string, opts?: AskOptions): Promise<AskResult> {
    return ask(this, model, question, opts);
  }

  /** Write model descriptions to figure `/Alt`. By default, omit figures
   *  with nonblank `/Alt` or `/ActualText`. An untagged document with eligible
   *  images is auto-tagged in full unless `autoTag: false` refuses the run.
   *  Inspect the figure report before saving. Documents with signature
   *  fields are refused. */
  GenerateAltText(model: AiModel, opts?: AltTextOptions): Promise<AltTextReport> {
    return generateAltText(this, model, opts);
  }

  /** Validate the document against a curated, machine-checkable subset of
   *  PDF/UA (ISO 14289). `part` selects the standard: 1 (the default, ISO
   *  14289-1) or 2 (ISO 14289-2, the PDF 2.0 sibling). Both report
   *  UntaggedContent once per affected page for unmarked text, images,
   *  fills or strokes. A hidden layer can contribute a path. A clip alone
   *  and direct shading paint (sh) do not trigger this check.
   *  Inspect Warnings even when Passed is true. Missing or incorrect XMP
   *  identification is a warning for either part. Without a structure
   *  tree the check returns a Tagged error immediately. For part 2 review
   *  namespaces, table headers, annotations and embedded fonts separately.
   *  A passing report still requires human review of reading order and
   *  descriptions. */
  ValidatePdfUa(part: PdfUaPart = 1, options: OperationControlOptions = {}): ValidationReport {
    return runOperation('ValidatePdfUa', options, (context) => validatePdfUaSteps(this, this.catalog(), part, context));
  }

  /** Yield between validation rules; each rule remains atomic. */
  ValidatePdfUaAsync(part: PdfUaPart = 1, options: OperationControlOptions = {}): Promise<ValidationReport> {
    return runOperationAsync('ValidatePdfUa', options, (context) => validatePdfUaSteps(this, this.catalog(), part, context));
  }

  /** Check the supported PDF/A rules without editing the document.
   *  Device colour checks use the first readable PDF/A intent profile.
   *  An unreadable header can leave the colour space unverified.
   *  Part 4 targets are '4', '4e' and '4f'. Inspect Warnings even when
   *  Passed is true. At '4', embedded file conformance is unverified.
   *  At '4f', a missing /Names /EmbeddedFiles entry is an error. */
  ValidatePdfA(level: PdfALevel, options: OperationControlOptions = {}): ValidationReport {
    return runOperation('ValidatePdfA', options, (context) => validatePdfASteps(this, this.catalog(), level, context));
  }

  /** Yield between validation rules; each rule remains atomic. */
  ValidatePdfAAsync(level: PdfALevel, options: OperationControlOptions = {}): Promise<ValidationReport> {
    return runOperationAsync('ValidatePdfA', options, (context) => validatePdfASteps(this, this.catalog(), level, context));
  }

  /** Check the document's structural integrity (`dmin.4`): the catalog
   *  resolves to a `/Type /Catalog` whose `/Pages` is a `/Type /Pages` node,
   *  every page-tree node is reached once, every intermediate node's `/Count`
   *  agrees with the pages under it, every kid's `/Parent` is the node listing
   *  it when the parent is indirect, and every page has a `/MediaBox` key
   *  on itself or above it. A null or malformed entry can pass this last
   *  check (67xj). Verify the intended page dimensions separately.
   *
   *  Reads the raw object graph, so damage made through a live `Dict` after
   *  Open is visible. Two things are deliberately NOT failures: a
   *  back-reference (`/Parent`, `/P`, `/Prev` — the format requires them),
   *  and a reference to an object the file does not have, which 7.3.10 makes
   *  null. Structural damage is reported as issues. Cancellation and callback
   *  failures propagate. See {@link Repair} for in-place fixes. */
  Validate(options: OperationControlOptions = {}): ValidationReport {
    return runOperation('Validate', options, (context) => this.validateSteps(context));
  }

  /** Yield between page-tree nodes. */
  ValidateAsync(options: OperationControlOptions = {}): Promise<ValidationReport> {
    return runOperationAsync('Validate', options, (context) => this.validateSteps(context));
  }

  /** Audit local destinations and action chains without executing actions. */
  ValidateNavigation(options: OperationControlOptions = {}): ValidationReport {
    return runOperation('ValidateNavigation', options, context => navigationAuditSteps(this, context));
  }

  /** Cooperative counterpart of ValidateNavigation, with the same findings. */
  ValidateNavigationAsync(options: OperationControlOptions = {}): Promise<ValidationReport> {
    return runOperationAsync('ValidateNavigation', options, context => navigationAuditSteps(this, context));
  }

  /** Map review pages, filter annotations and reserve proposed names without
   *  changing any PDF. Page numbers start at one. Source and raw annotation
   *  indices start at zero. {@link ImportAnnotations} rechecks the selection
   *  and validates linked objects when copying. */
  PreviewAnnotationImport(sources: readonly AnnotationImportSource[], options: AnnotationImportOptions = {}): AnnotationImportPlan {
    return previewAnnotationImport(this, sources, options);
  }

  /** Copy reviews and appearances onto existing pages at the source coordinates.
   *  Replies, groups and popups can link to selected owners on the same source
   *  page. Check `skipped` for excluded entries and `unsupportedLinks` for
   *  omitted relationships. Page content and form fields stay in place. */
  ImportAnnotations(sources: readonly AnnotationImportSource[], options: AnnotationImportOptions = {}): AnnotationImportReport {
    const report = importAnnotations(this, sources, options);
    for (const index of new Set(report.imported.map(i => i.sourceIndex))) {
      this.inheritImportedVersion(sources[index].document, true);
    }
    return report;
  }

  /** Edit review author, subject, hidden and print flags across selected pages.
   *  Count distinct matching markup dictionaries even when values already match.
   *  A match shared with an unselected page raises UnsupportedFeatureError
   *  before any edits. Widgets and popup windows are excluded. */
  UpdateAnnotations(selection: AnnotationSelection, changes: AnnotationUpdate): number {
    return updateAnnotations(this, selection, changes);
  }

  /** Locate URLs, email addresses or a literal phrase and describe the proposed link edits. */
  PreviewTextLinks(options: TextLinkOptions = {}): TextLinkReport {
    return textLinks(this, options, false);
  }

  /** Recompute the text-link preview and apply its create and update decisions. */
  ApplyTextLinks(options: TextLinkOptions = {}): TextLinkReport {
    return textLinks(this, options, true);
  }

  private *validateSteps(context: OperationContext): OperationSteps<ValidationReport> {
    return new ValidationReport(yield* checkPageTreeSteps(this, false, context));
  }

  /** Fix, in place, what {@link Validate} reports about the page tree
   *  (`dmin.4`), keeping the file's tree shape: a shared node is copied, a
   *  `/Kids` cycle loses its back edge, a wrong `/Count` is recounted (and only
   *  there are `/Kids` entries naming nothing dropped), a stale `/Parent` is
   *  repointed, and a page with no `/MediaBox` key anywhere gets US Letter.
   *  Returns only the issues fixed. An invalid catalog can return an empty
   *  array. Run {@link Validate} again and read {@link Pages} again for
   *  current page handles after a repair.
   *
   *  On a sound document it returns `[]` and touches NOTHING, including the
   *  modified flag — a no-op that marked the document modified would turn a
   *  following sign into a full rewrite of bytes an earlier signature covered. */
  Repair(): ValidationIssue[] {
    const fixed = checkPageTree(this, true).filter((i) => i.rule !== 'CatalogInvalid');
    if (fixed.length === 0) return fixed;
    this.markModified();
    const tree = this.readPageIndex();
    this.Pages.length = 0;
    for (const page of tree.pages) this.Pages.push(page);
    this.pageObjNums = tree.pageObjNums;
    return fixed;
  }

  /** Validate the document against a curated, machine-decidable subset of
   *  PDF/X (ISO 15930), including explicit '1a:2001' and '3:2002' editions.
   *  The '1a' family accepts a single PDF/X-1a:2001 version entry. Use
   *  '1a:2001' to require the separate version and conformance entries.
   *  '3' accepts PDF/X-3:2002 or PDF/X-3:2003 in /Info without requiring
   *  XMP. A conflicting XMP version produces a warning. A 2003 XMP
   *  version with 2002 Info warns under '3:2002' but passes '3' silently.
   *  Without an embedded profile, '3' checks the condition name
   *  against a local list. The space in 'CGATS TR 001' matters.
   *  '4' and '4p' require PDF/X-4 in the catalog XMP pdfxid:GTS_PDFXVersion.
   *  Info alone is insufficient. The XMP check currently matches the
   *  literal pdfxid prefix. Compare {@link GetXmpValue} for other bindings.
   *  They check embedded file streams, annotation placement and selected
   *  JPEG 2000 container fields. A bare codestream can decode successfully
   *  and still produce a JPEG2000 error. These file and image checks
   *  still run when identification is missing. Inspect Errors and Warnings
   *  separately. A passing report covers only the implemented rules.
   *  The legacy optional-content check looks for catalog /OCProperties. */
  ValidatePdfX(level: PdfXLevel, options: OperationControlOptions = {}): ValidationReport {
    return runOperation('ValidatePdfX', options, (context) => validatePdfXSteps(this, this.catalog(), level, context));
  }

  /** Yield between validation rules; each rule remains atomic. */
  ValidatePdfXAsync(level: PdfXLevel, options: OperationControlOptions = {}): Promise<ValidationReport> {
    return runOperationAsync('ValidatePdfX', options, (context) => validatePdfXSteps(this, this.catalog(), level, context));
  }

  /** Rasterize eligible selected pages in place, retaining searchable text by default.
   *  A signature field anywhere skips the whole selection. Cancellation can
   *  leave earlier pages rasterized. Inspect affected and skipped before saving. */
  FlattenTransparency(options: FlattenTransparencyOptions = {}): FlattenTransparencyReport {
    // Authored fonts can still occupy placeholder slots until the first Save.
    // Finalize once, after the first selected page passes the skip checks.
    const prepareFonts = this.embeddedFonts.length ? () => this.finalizeEmbeddedFonts() : undefined;
    return runOperation('FlattenTransparency', options, context => flattenSelectedTransparency(this, options, context, prepareFonts));
  }

  /** Apply repairs in place and revalidate. Review applied and unresolved
   *  even after a failed conversion. Reopen a standalone save and call
   *  {@link ValidatePdfA} to check warnings and the serialized PDF.
   *  With an RGB intent, detected DeviceCMYK can trigger a document-wide
   *  RGB rewrite, including JPEG re-encoding. A signature field or
   *  `preserve: ['deviceColor']` skips that pass.
   *  For PDF/A-1 the default repairs can remove an inert page group.
   *
   *  The catalog version is 1.4 for part 1, 1.7 for parts 2 and 3, and
   *  2.0 for part 4. Even a matching input header needs the correct
   *  catalog version for a full save. For part 1, omit compressed object
   *  streams because they raise the saved version to at least 1.5.
   *  Part 4 writes PDF 2.0 identification and moves supported /Info values
   *  into XMP before restricting /Info. Add any required files before
   *  converting to '4f'. For PDF/A-1, flattenTransparency opts into
   *  rasterizing eligible pages with a searchable text layer. A signature
   *  field suppresses that transparency pass. */
  ConvertToPdfA(level: PdfALevel, opts?: ConvertOptions): ConversionReport {
    return runOperation('ConvertToPdfA', opts, (context) => convertToPdfASteps(this, this.catalog(), level, opts ?? {}, context));
  }

  /** Yield between remediation passes and re-validation rules. */
  ConvertToPdfAAsync(level: PdfALevel, opts?: ConvertOptions): Promise<ConversionReport> {
    return runOperationAsync('ConvertToPdfA', opts, (context) => convertToPdfASteps(this, this.catalog(), level, opts ?? {}, context));
  }

  /** Apply PDF/X repairs in place and revalidate before the next Save().
   *  Even a failed conversion can change the document. For X-1a or X-3,
   *  set `preserve: ['optionalContent']` to report remaining layers or flatten
   *  the intended view first. Dropping /OCProperties can expose hidden
   *  drawings (y9pg). Reopen and check the rendered output and warnings.
   *  Inspect `unresolved` for remaining errors, such as live transparency
   *  on legacy targets, missing fonts or incompatible raster colours.
   *  '4' and '4p' keep attachments and JPEG 2000 images. Missing embedded
   *  data, misplaced attachments and invalid image headers need separate
   *  repair. */
  ConvertToPdfX(level: PdfXLevel, opts?: PdfXConvertOptions): ConversionReport {
    return runOperation('ConvertToPdfX', opts, (context) => convertToPdfXSteps(this, this.catalog(), level, opts ?? {}, context));
  }

  /** Yield between remediation passes and re-validation rules. */
  ConvertToPdfXAsync(level: PdfXLevel, opts?: PdfXConvertOptions): Promise<ConversionReport> {
    return runOperationAsync('ConvertToPdfX', opts, (context) => convertToPdfXSteps(this, this.catalog(), level, opts ?? {}, context));
  }

  /** Apply repairs in place and revalidate for PDF/UA-1 (default) or PDF/UA-2.
   *  Part 2 can wrap existing top-level tags in a PDF 2.0 Document element.
   *  Neither part infers missing tags. Both write identification metadata
   *  even when errors remain. Inspect `unresolved` and call {@link ValidatePdfUa}
   *  on the saved result with the same part to see warnings as well. */
  ConvertToPdfUa(opts?: PdfUaConvertOptions): ConversionReport {
    return runOperation('ConvertToPdfUa', opts, (context) => convertToPdfUaSteps(this, this.catalog(), opts ?? {}, context));
  }

  /** Yield between remediation passes and re-validation rules. */
  ConvertToPdfUaAsync(opts?: PdfUaConvertOptions): Promise<ConversionReport> {
    return runOperationAsync('ConvertToPdfUa', opts, (context) => convertToPdfUaSteps(this, this.catalog(), opts ?? {}, context));
  }

  /** @internal Every indirect object with a gen-0 ref. For validators that must
   *  scan the whole object graph (e.g. prohibited filters anywhere). */
  *objectEntries(): Generator<[PdfRef, PdfObject]> {
    for (const [num, obj] of this.objects) yield [ref(num), obj];
  }

  /** @internal The effective PDF version: catalog `/Version` when present, else
   *  the source or inherited version, else undefined for a new document. */
  headerVersion(): string | undefined {
    const cv = this.resolve(this.catalog().get('Version'));
    return isName(cv) ? cv.name : this.sourceVersion;
  }

  /** @internal Set the header for a full rewrite, including PDF 1.3 where a
   *  catalog /Version override does not exist. */
  setHeaderVersion(version: string): void {
    this.sourceVersion = version;
    this.catalog().delete('Version');
    this.markModified();
  }

  /** Effective PDF version before save-time feature minimums. A catalog
   *  /Version takes precedence over the source or inherited version.
   *  A new document defaults to 1.7. */
  get Version(): string {
    return this.headerVersion() ?? DEFAULT_PDF_VERSION;
  }

  /** The trailer's two file identifier strings as uppercase hexadecimal.
   *  A missing or malformed pair gives undefined. Reopen saved bytes to
   *  inspect the identifiers emitted by the writer. */
  get ID(): DocumentId | undefined {
    const id = this.resolve(this.trailer.get('ID'));
    if (!isArray(id) || id.length !== 2) return undefined;
    const original = this.resolve(id[0]);
    const modified = this.resolve(id[1]);
    if (!isString(original) || !isString(modified)) return undefined;
    return {
      original: Buffer.from(original.bytes).toString('hex').toUpperCase(),
      modified: Buffer.from(modified.bytes).toString('hex').toUpperCase(),
    };
  }

  /** Migrate a document in place for a full PDF 2.0 save. Moves legacy Info
   *  into XMP and reports the deprecated entries removed. Refuses signed
   *  revisions, legacy encryption, and incompatible profile identification.
   *  Save the standalone output and reopen it before appending revisions. */
  ConvertToPdf20(): Pdf20MigrationReport {
    if (this.signedInSession || this.hasExistingSignature() || this.DocumentTimestamps.some((t) => t.isSigned))
      throw new UnsupportedFeatureError('ConvertToPdf20: rewriting a signed or timestamped document invalidates its signature');
    const previousVersion = this.Version;
    const changes = migratePdf20(this, this.preservedEncryptor?.encryptDict);
    if (previousVersion !== '2.0') changes.unshift({ kind: 'version', from: previousVersion, to: '2.0' });
    if (this.catalog().delete('Version')) changes.push({ kind: 'remove', key: 'Version', path: '/Root/Version' });
    this.sourceVersion = '2.0';
    this.migratedToPdf20 = true;
    this.markModified();
    return { previousVersion, version: '2.0', changes };
  }

  /** A composed document carries the latest version of its page sources. */
  private inheritImportedVersion(source: Document, hadPages: boolean): void {
    const incoming = source.headerVersion() ?? DEFAULT_PDF_VERSION;
    const current = this.headerVersion() ?? (hadPages ? DEFAULT_PDF_VERSION : undefined);
    if (current !== undefined && laterPdfVersion(current, incoming) === current) return;
    this.sourceVersion = incoming;
    const catalog = this.catalog();
    // From PDF 1.4 onward an incremental catalog can raise the version while
    // keeping the original header and signed bytes in the base revision.
    if (isName(this.resolve(catalog.get('Version')))
      || (this.originalSource && laterPdfVersion(incoming, '1.4') === incoming)) {
      catalog.set('Version', name(incoming));
    }
  }

  /** Create a structure tree or reuse its existing indirect root and set
   *  /MarkInfo /Marked. Pass an element as `tag` when drawing new content.
   *  Use `element.MarkContent` for existing operations, or call
   *  {@link AutoTag} before creating a tree to infer structure. */
  CreateStructTree(): StructTreeRoot {
    const { dict, ref: rootRef } = ensureStructTree(this);
    return new StructTreeRoot(this, dict, rootRef);
  }

  /** Infer a structure tree from layout across all pages, mark the document
   *  as tagged and return counts for this pass. Select the default layer
   *  view first. Text and image marking skips hidden draws and Form contents.
   *  Supply `alt` for meaningful images. Undescribed images become artifacts.
   *  Review inferred headings, paragraphs, lists, contents entries, footnotes,
   *  formulas and table headers. Eligible annotations get object references.
   *  Pages with annotations use structure-based tab order. Inspect
   *  report.annotations for newly attached annotations on a forced pass.
   *  Likely table continuations share one Table unless `stitch` is false.
   *  This decision persists when saved. {@link GetTables} can also
   *  return individual page slices without changing those tags.
   *  After saving, check {@link GetStructTree} and {@link ValidatePdfUa}.
   *  The counts alone cannot establish reading order or conformance.
   *  @throws UnsupportedFeatureError if {@link IsTagged} is true and
   *  `force` is off. A forced pass reuses the existing tree. */
  AutoTag(opts?: AutoTagOptions): AutoTagReport {
    return autoTag(this, opts);
  }

  /** Whether /MarkInfo /Marked is true. Check {@link GetStructTree} for
   *  the tree itself and {@link ValidatePdfUa} for accessibility findings. */
  get IsTagged(): boolean {
    const mi = this.resolve(this.catalog().get('MarkInfo'));
    return isDict(mi) && this.resolve(mi.get('Marked')) === true;
  }

  /** Look for the /Linearized marker in the first object within 1,024 bytes
   *  of the opened input. A string containing the marker can also match.
   *  Saving leaves this flag unchanged. Check the returned bytes with
   *  `verifyLinearization` and confirm the version and page count separately. */
  get IsLinearized(): boolean {
    return this.originalSource !== undefined && hasLinearizationHeader(this.originalSource);
  }

  /** The document default language (/Lang on the catalog), or undefined. */
  get Lang(): string | undefined {
    const l = this.resolve(this.catalog().get('Lang'));
    return isString(l) ? decodePdfText(l.bytes) : undefined;
  }

  /** Set the document default language (catalog /Lang), e.g. 'en-US'. */
  set Lang(v: string) {
    this.catalog().set('Lang', { kind: 'string', bytes: encodePdfText(v) });
    this.markModified();
  }

  /** Catalog /ViewerPreferences /DisplayDocTitle: whether a viewer shows the
   *  document's title rather than its file name. PDF/UA requires it true, and a
   *  /Info /Title without it satisfies neither — which is why the two are set
   *  together wherever this library sets either.
   *
   *  A named shorthand over {@link GetViewerPreferences}/{@link
   *  SetViewerPreferences}, which own the dictionary. It predates them and is
   *  kept because PDF/UA reaches for exactly this flag; note it reports `false`
   *  for a document that states nothing, where the accessor distinguishes that
   *  from a stated false. */
  get DisplayDocTitle(): boolean {
    return readDisplayDocTitle(this);
  }

  set DisplayDocTitle(v: boolean) {
    setViewerPreferences(this, { displayDocTitle: v });
  }

  /** Catalog /PageMode (32000-1 Table 28): which of a viewer's panels is open
   *  when the document opens — 'UseNone', 'UseOutlines', 'UseThumbs',
   *  'FullScreen', 'UseOC' or 'UseAttachments'.
   *
   *  Request 'FullScreen' for a presentation with {@link Page.Transition}
   *  and {@link Page.Duration}. Viewer support determines playback.
   *  Set nonFullScreenPageMode separately for the panel on exit.
   *
   *  Reports only what the document STATES: `undefined` when it carries no
   *  /PageMode, never the 'UseNone' default. Read leniently — a name outside
   *  the enumeration reads as `undefined` rather than throwing. Assign `null`
   *  to remove the entry. */
  get PageMode(): PageMode | undefined {
    return readPageMode(this);
  }

  set PageMode(v: PageMode | null) {
    setPageMode(this, v);
  }

  /** Catalog /PageLayout (32000-1 Table 28): how a viewer arranges pages when
   *  the document opens — 'SinglePage', 'OneColumn', 'TwoColumnLeft',
   *  'TwoColumnRight', 'TwoPageLeft' or 'TwoPageRight'.
   *
   *  The `...Left`/`...Right` pairs differ in which side the FIRST page falls
   *  on, which is what puts a cover opposite the right-hand first page of a
   *  book. Absent, lenient and `null`-deletable exactly as {@link PageMode} is;
   *  the default it does not state is 'SinglePage'. */
  get PageLayout(): PageLayout | undefined {
    return readPageLayout(this);
  }

  set PageLayout(v: PageLayout | null) {
    setPageLayout(this, v);
  }

  /** What the catalog /ViewerPreferences states about how this document should
   *  be opened and printed — 32000-1 Table 150 in full.
   *
   *  Only what the document STATES: an entry it does not carry is `undefined`
   *  rather than the spec default, so a stated `false` stays distinguishable
   *  from silence. Read leniently — a value of the wrong type or a name outside
   *  its enumeration reads as `undefined` rather than throwing. */
  GetViewerPreferences(): ViewerPreferences {
    return readViewerPreferences(this);
  }

  /** Merge `update` into the catalog /ViewerPreferences: `undefined` leaves an
   *  entry alone, `null` deletes it, a value sets it.
   *
   *  Set printPageRange against the final one-based output pages. Preferences
   *  are viewer hints. Printing requires a host application.
   *  Only the keys `update` states are touched, so an entry this library does
   *  not model survives a read-modify-write. The dictionary is created on the
   *  first write and removed when its last entry goes. Throws `TypeError` for a
   *  value of the wrong kind and `RangeError` for one outside the permitted
   *  set, in both cases before anything is written. */
  SetViewerPreferences(update: ViewerPreferencesUpdate): void {
    setViewerPreferences(this, update);
  }

  /** @internal Map a page object ref to its Page handle, or undefined. */
  pageForRef(r: PdfRef): Page | undefined {
    const i = this.pageObjNums.indexOf(r.num);
    return i >= 0 ? this.Pages[i] : undefined;
  }

  /** Apply `update` to the document's XMP packet and install the result as
   *  the catalog's /Metadata stream (uncompressed). The packet is EDITED, not
   *  rebuilt (`o6uu.3`), so everything the update does not name survives.
   *  Writes nothing when there was no packet and the update adds nothing. The
   *  old object is dropped by the next Save() mark-sweep. */
  private installXmp(update: XmpUpdate): void {
    const text = this.xmpTextFor(update);
    if (text !== undefined) this.installXmpText(text);
  }

  /** The catalog packet with `update` applied, WITHOUT installing it — the
   *  one step of a metadata write that can throw, so a setter that also edits
   *  /Info computes it first (`o6uu.7`). Parsed under this document's
   *  limits. `undefined` means write nothing. */
  private xmpTextFor(update: XmpUpdate): string | undefined {
    return editXmpPacket(this.xmpPacketBytes(), update, this.loadLimits);
  }

  /** @internal Encode a generated XML packet as UTF-8. Typed metadata setters
   *  and the PDF/A extension-schema pass share the byte-stream writer with SetXmpRaw. */
  installXmpText(text: string): void {
    this.installXmpBytes(new TextEncoder().encode(text));
  }

  private installXmpBytes(raw: Uint8Array): void {
    const dict: PdfDict = new Map<string, PdfObject>([
      ['Type', name('Metadata')], ['Subtype', name('XML')],
    ]);
    const stream: PdfStream = { kind: 'stream', dict, raw };
    this.catalog().set('Metadata', this.allocObject(stream));
  }

  /** @internal Resolve a destination's page object to its 1-based page number,
   *  or undefined. Consumed by GetOutlines and LinkAnnotation. */
  pageNumberOf(o: PdfObject): number | undefined {
    const d = this.resolve(o);
    if (!isDict(d)) return undefined;
    const i = this.Pages.findIndex((p) => p.Dict === d);
    return i === -1 ? undefined : i + 1;
  }

  /** Read a snapshot of the nested bookmark tree, or [] when absent.
   *  Read again after page edits to refresh numeric targets before
   *  writing back. Named targets remain names.
   *  A local GoTo can expose both Action and Dest. To retain an unchanged
   *  action and its chain, pass the item or a shallow copy to SetOutlines
   *  on this document. Choose one target for each newly authored item. */
  GetOutlines(): OutlineItem[] {
    const outlines = this.resolve(this.catalog().get('Outlines'));
    if (!isDict(outlines)) return [];
    return readOutlineTree(this, outlines, raw => parseStandaloneAction(this, raw));
  }

  /** Export titles, hierarchy and one-based page numbers in Java
   *  PdfBookmarkEditor XML. Headings use page zero. The result omits `xml`
   *  on conversion loss. Inspect `losses` before retrying with `allowLoss: true`.
   *  Use sibling paths to distinguish repeated titles. Importing the
   *  resulting XML cannot report actions already omitted on export. */
  ExportJavaBookmarkXml(options?: JavaBookmarkXmlOptions): JavaBookmarkXmlExportResult {
    return exportJavaBookmarkXml(this, options);
  }

  /** Append Java PdfBookmarkEditor XML text or UTF-8 bytes after existing
   *  bookmarks. Page numbers refer to this document. A loss blocks the
   *  entire append (`imported: 0`) unless `allowLoss: true` is set here.
   *  Malformed XML and resource limit failures still throw. */
  ImportJavaBookmarkXml(xml: string | Uint8Array, options?: JavaBookmarkXmlOptions): JavaBookmarkXmlImportResult {
    return importJavaBookmarkXml(this, xml, options);
  }

  /** Export nested C# PdfBookmarkEditor titles with local page views and
   *  parent expansion states. Inspect `losses` before using `xml`. Losses
   *  withhold the XML unless `allowLoss` is true. External action labels
   *  carry no payload. Use {@link ExportCppBookmarkXml} for URI targets. */
  ExportCSharpBookmarkXml(options?: CSharpBookmarkXmlOptions): CSharpBookmarkXmlExportResult {
    return exportCSharpBookmarkXml(this, options);
  }

  /** Append C# PdfBookmarkEditor XML from text, UTF-8 or declared Latin-1
   *  bytes (including `ISO8859-1`). A bare page selects XYZ 0 0 0.
   *  C++ Style, Named and URI attributes remain conversion losses.
   *  By default a loss leaves the outline unchanged and returns `imported: 0`.
   *  Malformed XML still fails with `allowLoss: true`. */
  ImportCSharpBookmarkXml(xml: string | Uint8Array, options?: CSharpBookmarkXmlOptions): CSharpBookmarkXmlImportResult {
    return importTitleBookmarkXml(this, xml, 'C#', options);
  }

  /** Export C++ PdfBookmarkEditor XML with bold and italic titles, parent
   *  expansion, page views, named destinations and URI actions. The ASCII
   *  text uses numeric references for Unicode. A loss withholds `xml`
   *  unless `allowLoss: true`. Destination definitions stay in the PDF. */
  ExportCppBookmarkXml(options?: CppBookmarkXmlOptions): CppBookmarkXmlExportResult {
    return exportCppBookmarkXml(this, options);
  }

  /** Append nested C++ titles. Resolve names and 1-based pages against
   *  this document. A bare page selects Fit. For bytes labelled `ISO8859-1`,
   *  prefer valid UTF-8 and fall back to Latin-1. Strings are already decoded.
   *  Losses return `imported: 0` unless `allowLoss: true`. Accepted unresolved
   *  or conflicting targets become headings. Malformed XML still throws. */
  ImportCppBookmarkXml(xml: string | Uint8Array, options?: CppBookmarkXmlOptions): CppBookmarkXmlImportResult {
    return importTitleBookmarkXml(this, xml, 'C++', options);
  }

  /** Return a standalone HTML outline linking to `pdfHref`. Pages and
   *  names use PDF fragments. URI actions require `externalUris` opt-in.
   *  Blocked or unresolved targets keep their labels and add warnings.
   *  @throws TypeError for an invalid PDF URL or URI policy. */
  ExportBookmarkHtml(options: BookmarkHtmlOptions): BookmarkHtmlResult {
    return exportBookmarkHtml(this, options);
  }

  /** Follow a GoToE action through in-memory attachments under this document's
   *  load limits. A resolved result carries the target document and page view.
   *  Read the one-based page number against that document. A parent hop
   *  can return an already open document.
   *  An unresolved result gives the zero-based step and reason, including
   *  `external-file` when the action names an external file. A missing final
   *  destination has step `action.target.length`. Invalid actions and load
   *  limit violations throw. */
  ResolveEmbeddedDestination(action: GoToEmbeddedAction): EmbeddedDestinationResult {
    const budget = new DecodeBudget(this.loadLimits);
    return resolveEmbeddedDestination(this, action, bytes =>
      Document.openBytes(bytes, { limits: this.loadLimits }, { budget }));
  }

  /** @internal The indirect ref for a 1-based page, if the leaf has one. */
  tryPageRef(page: number): PdfRef | undefined {
    const num = this.pageObjNums[page - 1];
    return num ? ref(num, this.pageGenerations.get(num)) : undefined;
  }

  /** @internal The indirect ref for a 1-based page number; throws on an inline leaf. */
  pageRef(page: number): PdfRef {
    const target = this.tryPageRef(page);
    if (!target) throw new UnsupportedFeatureError('page is not an indirect object');
    return target;
  }

  /** The page object ref for a 1-based page number; throws when that page is
   *  not an indirect object (consistent with Reorder). */
  private pageRefForNumber(page: number): PdfRef {
    const target = this.tryPageRef(page);
    if (!target)
      throw new UnsupportedFeatureError('cannot set outline destination: target page is not an indirect object');
    return target;
  }

  /** Delete the /Outlines root and every item object reachable via First/Next. */
  private deleteOutlineSubtree(): void {
    const rootRef = this.catalog().get('Outlines');
    if (!isRef(rootRef)) return;
    const seen = new Set<number>();
    const walk = (r: PdfObject, depth: number): void => {
      let cur = r;
      if (isRef(cur)) this.loadLimits.enforce('maxNestingDepth', depth, 'outline');
      while (isRef(cur) && !seen.has(cur.num)) {
        seen.add(cur.num);
        const d = this.objects.get(cur.num);
        const next = isDict(d) ? d.get('Next') ?? null : null;
        if (isDict(d)) walk(d.get('First') ?? null, depth + 1);
        this.objects.delete(cur.num);
        cur = next;
      }
    };
    const root = this.objects.get(rootRef.num);
    if (isDict(root)) walk(root.get('First') ?? null, 1);
    this.objects.delete(rootRef.num);
  }

  /** Replace the whole bookmark tree. An empty array removes it while
   *  preserving named destinations. Pages are one-based and default
   *  to a Fit view. Supply boolean Open flags and finite view parameters.
   *  Invalid page numbers are rejected before replacing the old tree.
   *  Reuse read items or shallow copies to preserve unchanged actions.
   *  After resizing pages, fetch fresh outlines before editing titles
   *  so direct destinations use the transformed coordinates. */
  SetOutlines(items: OutlineItem[]): void {
    const targets = prepareOutlineTargets(this, items, p => this.pageRefForNumber(p), a => encodeAction(this, a));
    const catalog = this.catalog();
    if (items.length === 0 && !catalog.has('Outlines')) return;
    this.deleteOutlineSubtree();
    this.markModified();
    if (items.length === 0) { catalog.delete('Outlines'); return; }
    const rootNum = buildOutlineObjects(items, {
      alloc: (obj) => { const n = this.maxObjNum() + 1; this.install(n, obj); return n; },
      targets,
    });
    catalog.set('Outlines', ref(rootNum));
    if (Number(this.Version) < 1.6)
      for (const [key, value] of targets.values()) if (key === 'A') recordActionVersion(this, value);
  }

  /** The logical page-label ranges from /Root /PageLabels, ascending; [] when
   *  there is no /PageLabels. Leniently read. */
  GetPageLabels(): PageLabel[] {
    return parsePageLabels(this);
  }

  /** Replace the logical labels without changing page content or numbering.
   *  Ranges are sorted by zero-based startIndex. Each index must be a
   *  nonnegative integer and the first must be zero, or RangeError is thrown.
   *  Supply distinct indices and positive integer starting numerals.
   *  An empty array restores decimal page numbers. */
  SetPageLabels(labels: PageLabel[]): void {
    const catalog = this.catalog();
    if (labels.length === 0) { catalog.delete('PageLabels'); return; }
    const root = buildPageLabels(labels, { alloc: (obj) => this.allocObject(obj) });
    catalog.set('PageLabels', root);
  }

  /** Resolve a 0-based page index to its rendered label (prefix + numeral).
   *  Falls back to the decimal page number when no range applies.
   *  Throws RangeError for an index outside the document. */
  PageLabelFor(pageIndex: number): string {
    if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= this.Pages.length)
      throw new RangeError(`page index ${pageIndex} out of range 0..${this.Pages.length - 1}`);
    return resolvePageLabel(this.GetPageLabels(), pageIndex);
  }

  /** All named destinations, merging the /Names /Dests name tree and the legacy
   *  /Dests dict (legacy wins on a clash), sorted by name. */
  GetNamedDestinations(): NamedDestination[] {
    return readNamedDestinations(this, (o) => this.pageNumberOf(o));
  }

  /** Upsert `name` → `dest` into the /Names /Dests name tree (creating the
   *  containers as needed), writing a single flat node — no balanced-tree
   *  rebalancing. Pass a one-based page number and an optional view (default
   *  Fit). A legacy /Dests entry of the same name stays in place and takes
   *  precedence in {@link GetNamedDestinations}. */
  SetNamedDestination(name: string, dest: PageDest): void {
    if (typeof name !== 'string' || name === '') throw new TypeError('named destination name must be a non-empty string');
    const p = dest.page;
    if (!Number.isInteger(p) || p < 1 || p > this.Pages.length)
      throw new RangeError(`named destination page ${p} out of range 1..${this.Pages.length}`);
    upsertNameTreeEntry(this, 'Dests', name, encodeDest(this.pageRef(p), dest.view));
  }

  /** Remove `name` from both the name tree and the legacy /Dests dict, pruning
   *  the now-empty containers. A no-op when the name is absent.
   *
   *  Stays void and ignores the tree removal's result: the name may live in the
   *  tree, in the legacy dict, or in both, so the legacy pass runs either way. */
  RemoveNamedDestination(name: string): void {
    removeNameTreeEntries(this, 'Dests', name);
    const catalog = this.catalog();
    const legacy = this.resolve(catalog.get('Dests'));
    if (isDict(legacy) && legacy.delete(name) && legacy.size === 0) catalog.delete('Dests');
  }

  /** Read the catalog opening entry without executing it. A page destination
   *  has `kind: 'dest'`. A GoTo or other supported action has `kind: 'action'`.
   *  Returns undefined for an absent or unsupported entry. */
  GetOpenAction(): OpenAction | undefined {
    return readOpenAction(this);
  }

  /** Replace the opening entry with a page destination (default Fit).
   *  Throws RangeError for a page outside 1..Pages.length. */
  SetOpenDestination(dest: PageDest): void {
    setOpenDestination(this, dest);
  }

  /** Replace the opening entry with a viewer action. A local `goto` here
   *  remains an action on readback. For a bare destination use
   *  {@link SetOpenDestination}. Named scripts are independent. */
  SetOpenAction(action: PdfAction): void {
    setOpenAction(this, action);
  }

  /** Remove the catalog /OpenAction. A no-op when there is none. */
  RemoveOpenAction(): void {
    removeOpenAction(this);
  }

  /** Return a snapshot of the catalog /AA JavaScript bindings without running
   *  them. Absent, unreadable and unsupported actions are omitted. Inspect
   *  {@link GetOpenAction} and {@link GetJavaScripts} separately. */
  GetDocumentActions(): DocumentActions {
    return readDocumentActions(this);
  }

  /** Merge viewer scripts for WC (before close), WS/DS (before/after save)
   *  and WP/DP (before/after print). Omitted and undefined keys keep their
   *  bindings. Use null to remove one. An empty script or a non-JavaScript
   *  action throws TypeError before any change. Adding a binding requires
   *  PDF 1.4 and raises older versions. The library never runs these scripts. */
  SetDocumentActions(update: DocumentActionsUpdate): void {
    setDocumentActions(this, update);
  }

  /** Read document scripts in name order from `/Names /JavaScript`.
   *  Accepts string and stream scripts. Skips other actions. Inspect the
   *  independent opening action with GetOpenAction. Reading scripts never
   *  evaluates them. Opt-in custom form calculations can use named helpers. */
  GetJavaScripts(): DocumentJavaScript[] {
    return readDocumentJavaScripts(this);
  }

  /** Insert or replace a named document script independently of the opening
   *  entry. An empty name or script throws TypeError. Opening a document in
   *  this library never runs its scripts. Removing this entry leaves
   *  the opening action and event bindings in place. */
  SetJavaScript(name: string, script: string): void {
    setDocumentJavaScript(this, name, script);
  }

  /** Remove a document-level script. False when the name was absent. */
  RemoveJavaScript(name: string): boolean {
    return removeDocumentJavaScript(this, name);
  }

  /** All document-level embedded files (the /Names /EmbeddedFiles tree), sorted
   *  by name. Each result's GetBytes() decodes the file on demand. */
  GetAttachments(): Attachment[] {
    return readAttachments(this);
  }

  /** Embedded files in catalog /AF order, once per file specification.
   *  Includes catalog-only files. See {@link GetAttachments} for the name tree. */
  GetAssociatedFiles(): Attachment[] {
    return readAssociatedFiles(this);
  }

  /** Archive the embedded files registered in the name tree or catalog /AF.
   *  Aliases share a payload. Page-only attachments and portfolio /CI
   *  values are outside the version 1 manifest. */
  ExportAttachmentArchive(): Uint8Array {
    return writeAttachmentArchive(this);
  }

  /** Validate all members before publishing document-level attachments.
   *  A key or display-name conflict fails the batch by default. Choose
   *  skip or replace per file specification, including its aliases.
   *  Replacement removes destination name-tree and catalog registrations
   *  and leaves existing page annotation references alone. */
  ImportAttachmentArchive(bytes: Uint8Array, options: AttachmentArchiveImportOptions = {}): AttachmentArchiveImportResult {
    if (!(bytes instanceof Uint8Array)) throw new TypeError('attachment archive bytes must be a Uint8Array');
    let next = this.maxObjNum();
    const staged = new Map<number, PdfObject>();
    const allocate = (object: PdfObject): PdfRef => {
      const num = next + 1;
      if (!Number.isSafeInteger(num) || num < 1) throw new PdfParseError('Unsafe PDF object numbering');
      // The new object and object zero's free xref row both count on reopen.
      this.loadLimits.enforce('maxObjects', this.objects.size + staged.size + 2, 'attachment archive import');
      const objectRef = ref(num);
      checkSerializedObject(object, this.loadLimits, 'attachment archive PDF object', objectRef);
      next = num;
      staged.set(num, object);
      return objectRef;
    };
    const { result, catalog, updatedCatalog } = prepareAttachmentArchive(this, bytes, options, allocate);
    if (!updatedCatalog) return result;
    const root = this.trailer.get('Root');
    checkSerializedObject(updatedCatalog, this.loadLimits, 'attachment archive PDF object', isRef(root) ? root : undefined);
    for (const [num, object] of staged) this.install(num, object);
    for (const key of ['Names', 'AF']) {
      const value = updatedCatalog.get(key);
      if (value === undefined) catalog.delete(key);
      else catalog.set(key, value);
    }
    this.markModified();
    return result;
  }

  /** Read a Factur-X or ZUGFeRD envelope, or undefined when none is identified.
   *  A shared file in /AF and the name tree counts once. Ambiguous candidates
   *  and conflicting metadata raise PdfParseError. The caller owns the XML bytes. */
  ReadHybridInvoice(): HybridInvoice | undefined {
    return readHybridInvoice(this);
  }

  /** Package caller-supplied invoice XML on a copy of an unencrypted document.
   *  Prepare the visual PDF with {@link ConvertToPdfA} first if needed.
   *  The declared PDF/A-3a or 3u level selects the validation target, otherwise
   *  it defaults to 3b. Check validation.Passed before using the returned bytes.
   *  XML schema and business rule checks are separate. */
  BuildHybridInvoice(xml: Uint8Array, options: HybridInvoiceOptions = {}): {
    bytes: Uint8Array; level: '3a' | '3b' | '3u'; validation: ValidationReport;
  } {
    if (this.preservedEncryptor || this.trailer.has('Encrypt'))
      throw new UnsupportedFeatureError('BuildHybridInvoice requires an unencrypted PDF/A source');
    const copy = this.copyForExport();
    installHybridInvoice(copy, xml, options);
    const bytes = copy.Save();
    const output = Document.Open(bytes, { limits: this.loadLimits });
    const metadata = output.GetXmp();
    const conformance = metadata.pdfaPart === 3 && metadata.pdfaConformance?.toUpperCase();
    const level = conformance === 'A' ? '3a' : conformance === 'U' ? '3u' : '3b';
    return { bytes, level, validation: output.ValidatePdfA(level) };
  }

  /** Embed `bytes` as an attachment named `name`, upserting it into the
   *  /Names /EmbeddedFiles name tree (overwriting a same-named entry). */
  AddAttachment(name: string, bytes: Uint8Array, opts: AttachmentOptions = {}): Attachment {
    if (!(bytes instanceof Uint8Array)) throw new TypeError('attachment bytes must be a Uint8Array');
    const fs = buildFilespec(bytes, name, opts, (o) => this.allocObject(o));
    upsertEmbeddedFile(this, name, this.allocObject(fs));
    return new Attachment(this, fs);
  }

  /** Remove the named attachment from the name tree (and /AF). Returns false
   *  when no such attachment exists. */
  RemoveAttachment(name: string): boolean {
    return removeEmbeddedFile(this, name);
  }

  /** The /Root /Collection portfolio presentation settings, or undefined. */
  GetCollection(): CollectionSettings | undefined {
    return readCollection(this);
  }

  /** Write (or replace) the /Root /Collection portfolio settings. Throws on an
   *  invalid schema before mutating the document. */
  SetCollection(settings: CollectionSettings): void {
    const col = buildCollection(this, settings); // validates first
    this.catalog().set('Collection', this.allocObject(col));
    this.markModified();
  }

  /** Remove /Root /Collection. Returns false when none was present. */
  RemoveCollection(): boolean {
    const catalog = this.catalog();
    if (catalog.get('Collection') === undefined) return false;
    catalog.delete('Collection');
    this.markModified();
    return true;
  }

  /** Resolve or lazily create the live /Info dict, ensuring it has an object number
   *  and a trailer reference. */
  /** @internal The /Info dictionary, created and linked from the trailer when
   *  absent. Used by the metadata setters and the PDF/X converter. */
  ensureInfo(): PdfDict {
    this.markModified();
    const existing = this.currentInfo();
    if (existing) return existing;
    const num = this.maxObjNum() + 1;
    const info: PdfDict = new Map<string, PdfObject>();
    this.install(num, info);
    this.trailer.set('Info', ref(num));
    return info;
  }

  /** Merge fields into /Info and mirror supplied shared fields into XMP.
   *  A null value deletes the field. Omitted fields keep their values.
   *  An update containing only custom Info keys leaves XMP untouched.
   *  Reserve custom for nonstandard names. For example, custom.Title
   *  can overwrite the Info title after the XMP projection. */
  SetMetadata(update: MetadataUpdate): void {
    // XMP FIRST: it is the only half that can throw (a packet past the
    // document's limits), and computing it before /Info is touched keeps a
    // refused write from leaving /Info half-updated (`o6uu.7`).
    const xmpUpdate = mirrorMetaToXmp(update);
    const text = Object.keys(xmpUpdate).length === 0 ? undefined : this.xmpTextFor(xmpUpdate);
    applyUpdate(this.ensureInfo(), update);
    if (text !== undefined) this.installXmpText(text);
  }

  /** Edit the XMP packet and mirror supplied shared fields to /Info.
   *  Use null to delete a property. Authors join into /Author with a comma
   *  and space. Description maps to /Subject, while subjects stay in XMP.
   *  Even an XMP-only update creates /Info if missing, which can trigger
   *  InfoRestriction on PDF/A-4. Use {@link SetXmpValue} for a single
   *  XMP-only property. To reconcile all eight fields, use {@link SyncMetadata}. */
  SetXmp(update: XmpUpdate): void {
    this.installXmp(update);
    applyUpdate(this.ensureInfo(), mirrorXmpToMeta(update));
  }

  /** Make /Info and the XMP packet agree on the eight fields they share
   *  (`o6uu.4`): `'infoToXmp'` rewrites XMP from /Info, `'xmpToInfo'` the
   *  reverse. An exact mirror — a field the source lacks is deleted on the
   *  target — with dates converted between `D:` and ISO 8601 text, offset
   *  intact. Only differing fields are written; when the sides already agree
   *  nothing is touched and the document is NOT marked modified, so a later
   *  `Sign()` keeps its incremental path. `'infoToXmp'` never creates /Info
   *  and preserves unrelated properties in a parseable packet. A present
   *  but unreadable field leaves its target alone and appears in `skipped`.
   *  Examples include invalid dates and empty creator arrays.
   *
   *  `'xmpToInfo'` can create /Info when a write is needed. ISO 19005-4
   *  permits /Info only beside a catalog `/PieceInfo`, and then holding
   *  `/ModDate` alone, so on a PDF/A-4 document it produces an
   *  `InfoRestriction` failure. Check the source before syncing. With no
   *  /Info, `'infoToXmp'` can remove shared XMP properties. */
  SyncMetadata(direction: SyncDirection): MetadataSyncReport {
    if (direction !== 'infoToXmp' && direction !== 'xmpToInfo') {
      throw new RangeError(`SyncMetadata: direction must be 'infoToXmp' or 'xmpToInfo', got ${String(direction)}`);
    }
    const plan = planSync(
      infoSide(this.currentInfo(), (o) => this.resolve(o)),
      xmpSide(this.xmpPacketBytes(), this.loadLimits),
      direction,
    );
    if (plan.changed.length > 0) {
      if (direction === 'infoToXmp') this.installXmp(plan.xmp);
      else applyUpdate(this.ensureInfo(), plan.info);
    }
    return { changed: plan.changed, skipped: plan.skipped };
  }

  /** Unlink the trailer's /Info dictionary independently of XMP. */
  ClearInfo(): void {
    if (this.trailer.delete('Info')) this.markModified();
  }

  /** Unlink the catalog XMP packet. Other owners of a shared stream retain it. */
  ClearXmp(): void {
    if (this.catalog().delete('Metadata')) this.markModified();
  }

  /** Unlink the trailer's /Info dictionary and the catalog's /Metadata XMP
   *  packet. Equivalent to calling {@link ClearInfo} and {@link ClearXmp}.
   *  Missing entries have no effect. Annotation authors and comments,
   *  page-level metadata and other references to shared streams survive.
   *  Bookmarks and attachment contents are unchanged. Revalidate a print
   *  copy after clearing PDF/X identification and the Info /Trapped entry.
   *  An incremental save retains earlier revisions and their metadata. */
  ClearMetadata(): void {
    this.ClearInfo();
    this.ClearXmp();
  }

  /** Optimize the live document before saving. Font subsetting, stream
   *  deduplication, recompression and form resource pruning default on.
   *  Simple TrueType and name-keyed CFF programs retain every glyph
   *  resolved by the usage scan. See report.fonts for program savings
   *  and report.skipped for incomplete mappings or larger rewrites.
   *  Resource pruning runs first. XFA or an incomplete scan sets
   *  `report.dr.skipped` and allows the other enabled passes to proceed.
   *  Opt into lossless `jbig2` for 1-bit scans or lossy `images` for JPEG.
   *  Opt into `unembedStandard14` only if font substitution is acceptable.
   *  Compare saved sizes separately from the reported stream savings.
   *  For repeated page artwork, optimize the assembled document so
   *  deduplication can merge streams copied into separate cells by {@link NUp}.
   *  Any signature field, even an empty one, raises {@link UnsupportedFeatureError}. */
  Optimize(opts: OptimizeOptions = {}): OptimizeReport {
    return optimizeDocument(this, opts);
  }

  /** Yield between cooperative work units; cancellation leaves completed edits. */
  OptimizeAsync(opts: OptimizeOptions = {}): Promise<OptimizeReport> {
    return optimizeDocumentAsync(this, opts);
  }

  /** Convert the document's colour to `opts.to` in place — `'gray'`, `'rgb'`
   *  or `'cmyk'` — across page content, form XObjects, tiling patterns, Type 3
   *  glyph procedures, image XObjects, inline images, shadings and
   *  annotations. Inspect `skipped` and check saved operands when source
   *  colours depend on earlier operators or other page streams. To keep
   *  named spot plates, set `preserveSpotColors` and check `spotSpaces`.
   *  Default RGB to CMYK conversion uses maximum black without a profile.
   *  Supply a CmykTransform for the RGB-to-CMYK step, for example the
   *  result of iccCmykTransform(profile). Existing DeviceCMYK values can
   *  pass through unchanged. Output intents are unchanged. Cancellation
   *  can leave completed edits in the live document.
   *
   *  An unknown target raises `RangeError`. Any signature field raises
   *  {@link UnsupportedFeatureError}. Both checks precede conversion. */
  ConvertColors(opts: ConvertColorsOptions): ColorConvertReport {
    const { to, ...rest } = opts ?? ({} as ConvertColorsOptions);
    return convertColors(this, to, rest);
  }

  /** Yield between cooperative work units; cancellation leaves completed edits. */
  ConvertColorsAsync(opts: ConvertColorsOptions): Promise<ColorConvertReport> {
    const { to, ...rest } = opts ?? ({} as ConvertColorsOptions);
    return convertColorsAsync(this, to, rest);
  }

  /** Convert supported content to DeviceGray in place, equivalent to
   *  `ConvertColors({ to: 'gray' })` with the same quality and controls.
   *  Check `skipped` for remaining colour. Compare transparency separately
   *  for images with an existing stencil /Mask. The change is irreversible
   *  even when `lossy` is false, which means no JPEG was re-encoded
   *  from samples. A signature field raises {@link UnsupportedFeatureError}. */
  ConvertToGrayscale(opts: ColorConvertOptions = {}): ColorConvertReport {
    return convertToGrayscale(this, opts);
  }

  /** Yield between cooperative work units; cancellation leaves completed edits. */
  ConvertToGrayscaleAsync(opts: ColorConvertOptions = {}): Promise<ColorConvertReport> {
    return convertToGrayscaleAsync(this, opts);
  }

  /** Flatten the default layer configuration in place. To choose a named
   *  preset first, call {@link OptionalContent.ApplyConfiguration}.
   *
   *  Removes resolved hidden spans, hidden XObject draws and hidden
   *  annotations. Unwraps visible sections and drops `/OCProperties`.
   *  The report counts inline dictionary operands and missing property
   *  names as `unresolved`. Those sections can survive the rewrite.
   *
   *  Use a working copy and compare the saved rendering. Removing hidden
   *  operations can change later text positions or clipping even when
   *  `unresolved` is zero. Use redaction for sensitive content.
   *  @throws UnsupportedFeatureError if a signature field exists, even
   *  when it has no signature value. */
  FlattenLayers(): FlattenLayersReport {
    return flattenLayers(this);
  }

  /** @internal Serialize Page.SaveLayer against a private object map. Source
   * references stay valid until the ordinary writer sweeps and renumbers. */
  savePageLayer(page: Page, layer: Layer): Uint8Array {
    if (this.Pages[page.Number - 1]?.Dict !== page.Dict)
      throw new TypeError('SaveLayer: page must belong to this document');
    const target = this.OptionalContent.Layers.find(l => l.Dict === layer?.Dict);
    if (!target) throw new TypeError('SaveLayer: layer must belong to this document');
    const objects = new Map(this.objects);
    let source: Document = this;
    if (this.embeddedFonts.length) {
      // Fill reserved font slots in the private map without saving the input.
      source = new Document(objects, this.trailer, this.loadLimits, this.decodeBudget);
      source.embeddedFonts.push(...this.embeddedFonts);
      source.finalizeEmbeddedFonts();
    }
    let next = source.maxObjNum();
    const allocate = (value: PdfObject): PdfRef => {
      objects.set(++next, value);
      return ref(next);
    };
    const leaf = layerPage(source, source.Pages[page.Number - 1], target.Ref, allocate);
    const { objects: full, rootNum } = assembleSinglePageDoc(objects, allocate(leaf).num);
    const trailer: PdfDict = new Map([['Root', ref(rootNum)]]);
    return runOperation('Save', undefined, context =>
      serializeDocumentSteps(full, trailer, {}, undefined, context, this.headerVersion()));
  }

  /** Edit in place and report the changes for each enabled category.
   *  See {@link SanitizeOptions} for coverage. Apply approved redactions
   *  first. The default annotation pass removes pending marks without
   *  redacting their contents. Removing XMP drops PDF/A and PDF/UA identification.
   *
   *  Save a standalone copy and inspect it for retained data. Hidden widgets
   *  and files associated through page /AF can survive even with the optional
   *  `pagesToImages` pass. Inspect `layers.unresolved` for retained content.
   *
   *  Throws TypeError for unknown keys or invalid toggle types, and
   *  {@link UnsupportedFeatureError} for any signature field, even an empty
   *  one, before changes. After success, ordinary saves discard prior
   *  revisions and an explicit incremental save throws. */
  Sanitize(opts: SanitizeOptions = {}): SanitizeReport {
    return sanitizeDocument(this, opts);
  }

  /** @internal Called after validation, before a removal can partially complete. */
  requireHistoryRemoval(operation: 'Sanitize' | 'redaction'): void {
    this.historyRemoval = operation;
    // A clean sanitize can leave the object graph unchanged. An old sealed
    // byte image, however, must never be returned after a removal begins.
    if (this.pendingSignedBytes) this.markModified();
    else this.#writeVersion++;
  }

  /** Read a cached snapshot of the dynamic XFA layout. Array indices start
   *  at zero and Number starts at one, independent of the original Pages.
   *  Returns an empty array without /NeedsRendering, with existing AcroForm
   *  fields or when the body cannot replace the placeholder. Local prototypes
   *  and linear barcodes participate in layout. Events stay disabled.
   *  The source pages and packets are unchanged. Document OCR and bundle
   *  exports still use Pages. Use a projected sheet's ToPixels or ToImage
   *  for a preview, or convert a copy for export. Call again after editing
   *  the dataset. Previously returned sheets keep their original contents.
   *  Document load limits still apply. */
  GetXfaPages(): readonly XfaProjectedPage[] {
    if (this.#xfaPages) return this.#xfaPages;
    const target = Document.createEmptyDocument(undefined, this.loadLimits);
    projectXfa(this, target);
    // Install the subset widths and ToUnicode maps before either reader runs.
    target.finalizeEmbeddedFonts();
    return this.#xfaPages = Object.freeze(target.Pages.map(page => Object.freeze({
      Number: page.Number,
      GetText: page.GetText.bind(page),
      ToImage: page.ToImage.bind(page),
      ToPixels: page.ToPixels.bind(page),
    })));
  }

  /** List saved XFA answers in dataset order, including unbound values.
   *  Each dataPath identifies an occurrence below xfa:data. Use it for writes.
   *  The indexed template names in boundNames may differ from that path.
   *  Returns [] without saved data. Unreadable required XML raises PdfParseError.
   *  Saved form-packet calculations are recovered during conversion only. */
  GetXfaDatasetFields(): XfaDatasetField[] {
    return readXfaDatasetFields(this);
  }

  /** Replace the text of one existing XFA datum, including a single value
   *  wrapper. Use a dataPath from GetXfaDatasetFields. A missing path raises
   *  RangeError and multiple selections raise UnsupportedFeatureError.
   *  Hybrid AcroForm values and appearances are unchanged. Read GetXfaPages
   *  again for a new dynamic layout snapshot. */
  SetXfaDatasetValue(dataPath: string, value: string): void {
    if (typeof value !== 'string') throw new TypeError('An XFA scalar value must be a string');
    writeXfaDatasetField(this, dataPath, value, this.objects.size, this.maxObjNum() + 1);
  }

  /** Embed raw bytes as base64 in an existing XFA leaf with an image MIME
   *  type such as image/png. Use a dataPath from GetXfaDatasetFields. Wrapped
   *  and multi-select values are unsupported. As with SetXfaDatasetValue,
   *  the edit affects only the native dataset and invalidates the preview. */
  SetXfaDatasetImage(dataPath: string, bytes: Uint8Array, contentType: string): void {
    writeXfaDatasetField(this, dataPath, { bytes, contentType }, this.objects.size, this.maxObjNum() + 1);
  }

  /** Convert this document's XFA form to a real `/AcroForm` field tree.
   *
   *  Fields placed by the layout engine get widgets with appearance streams.
   *  A field without geometry remains accessible through {@link Form}.
   *  Bound data takes precedence over existing AcroForm values. For a missing
   *  answer the indexed form packet can supply a saved scalar. A successful
   *  opt-in calculation replaces that fallback.
   *
   *  Check xfaRemoved after conversion. Reconciliation alone keeps the XFA
   *  packets. Pass { removeXfa: false } to retain them even when creating
   *  new fields or painting a dynamic body.
   *
   *  The returned {@link XfaConvertReport} names what did not convert, and is
   *  the first place to look when a converted document is missing a field or
   *  renders nothing. `report.pagesCreated` counts newly laid-out pages.
   *  Inspect each field's route. A dynamic layout can contain both
   *  positioned and bare fields. On a hybrid, existing widgets can be
   *  visible even when dataOnly is true and pagesCreated is zero.
   *
   *  The planner resolves local prototype references before binding data.
   *  Linear barcodes paint on new dynamic pages without creating widgets.
   *  Inspect report.skipped for unsupported symbols and invalid values.
   *
   *  Pass `{ evaluateEvents: true }` to evaluate supported calculations and
   *  load-time layout events during conversion. Rejected events are recorded
   *  in `report.skipped` with their indexed owner and reason.
   *
   *  Throws {@link UnsupportedFeatureError} if the AcroForm contains any
   *  signature field, including an unsigned placeholder. */
  ConvertXfaToAcroForm(opts: XfaConvertOptions = {}): XfaConvertReport {
    return convertXfaToAcroForm(this, opts);
  }

  /** Same value precedence, event options and report as ConvertXfaToAcroForm.
   *  Yields between work units. Cancellation leaves completed edits in place. */
  ConvertXfaToAcroFormAsync(opts: XfaConvertOptions = {}): Promise<XfaConvertReport> {
    return convertXfaToAcroFormAsync(this, opts);
  }

  /** Return the complete PDF. For an ordinary unsigned input, the default
   *  is a standalone rewrite. Pass `incremental: true` to append changes to
   *  the opened bytes. This includes edits through live dictionaries.
   *  Saving twice uses the same opened baseline. Reopen the first output
   *  before saving a second revision and inspecting {@link Revisions}.
   *  An explicit append with no edits to an ordinary unsigned input can
   *  add a cross-reference section without writing any objects.
   *
   *  Reopened signed and AppendOnly inputs normally preserve earlier bytes
   *  by default. An untouched input on this path retains its exact bytes.
   *  Use {@link VerifySignatures} on the output to check digest and
   *  permissions separately. After signing, save and reopen before editing.
   *  Set `incremental: false` for a standalone rewrite, which can invalidate
   *  signatures. Applied redactions and sanitization require this layout.
   *  AESV4 inputs require a full rewrite with new encryption or `encrypt: false`.
   *  Full saves default to a classic cross-reference table. Pass
   *  `{ compressed: true }` to pack non-stream objects (PDF 1.5 or later).
   *  With `linearized: true`, packing stays within Fast Web View sections
   *  and can increase file size. The writer chooses hint compression
   *  independently, even when `compressed` is false.
   *  Fast Web View requires at least one page and a plaintext full rewrite.
   *  Check the returned bytes with `verifyLinearization`. Saving does not
   *  change {@link IsLinearized} on the original document.
   *  When returning sealed signed bytes, an explicit `encrypt` option throws
   *  {@link UnsupportedFeatureError}. */
  Save(options: SaveOptions = {}): Uint8Array {
    return runOperation('Save', options, (context) => this.saveSteps(options, context));
  }

  /** Cooperatively yield between work units of {@link Save}. Use this
   *  method for incremental saves with a promise-based PubSec recipient,
   *  including default saves that preserve reopened signed revisions.
   *  Cancellation rejects without returning bytes. Completed calculation,
   *  font and barcode preparation can remain. Wait for settlement before editing or retrying. */
  async SaveAsync(options: SaveOptions = {}): Promise<Uint8Array> {
    if (this.hasAsyncRecipient() && this.useIncrementalSave(options)) return this.saveWithAsyncBaseline({ ...options });
    return runOperationAsync('Save', options, (context) => this.saveSteps(options, context));
  }

  /** @internal Drive a file merge's private document through the cooperative classic writer. */
  async writeMergeToSink(sink: PdfOutputSink, options: SaveOptions): Promise<void> {
    const bytes = await runOperationAsync('Save', options, context => this.saveSteps(options, context, undefined, sink));
    // Preparation callbacks can select a writer that returns its complete byte image.
    if (bytes) sink.write(bytes);
  }

  private async saveWithAsyncBaseline(options: SaveOptions): Promise<Uint8Array> {
    const control = createOperationControl(options);
    const version = this.#writeVersion;
    await control.checkpointAsync();
    this.requireCurrentWrite(version);
    const base = await this.preflightAppend(this.requireIncrementalBase(options), 'save');
    control.checkpoint();
    return runOperationAsync('Save', options, (context) => {
      this.requireCurrentWrite(version);
      this.requireIncrementalBase(options);
      this.checkAppendTrailer(base.xref, 'save');
      return this.saveIncrementalSteps(base, context, this.saveCalculation(options.recalculate));
    });
  }

  /** Reject protected inputs even when the caller requests a standalone
   *  rewrite. Calculating would invalidate a sealed byte image on first edit. */
  private saveCalculation(value: SaveOptions['recalculate']): SaveCalculationOptions | undefined {
    if (value === undefined || value === false) return undefined;
    if (value !== true && (!value || typeof value !== 'object' || Array.isArray(value)))
      throw new TypeError('recalculate must be a boolean or calculation options');
    const options = value === true ? {} : value;
    if (options.onReport !== undefined && typeof options.onReport !== 'function')
      throw new TypeError('recalculate.onReport must be a function');
    const catalog = this.catalog();
    const acro = this.resolve(catalog.get('AcroForm'));
    const flags = isDict(acro) && this.resolve(acro.get('SigFlags'));
    // A certification or usage rights signature can outlive its field.
    const perms = this.resolve(catalog.get('Perms'));
    const signed = (v: PdfObject) => isDict(v) && (v.has('Contents') || v.has('ByteRange'));
    if (this.signedInSession || this.sourceBindsSignature || (typeof flags === 'number' && (flags & 2))
      || this.preservedEncryptor || this.trailer.has('Encrypt') || hasSignatureField(this, signed)
      || (isDict(perms) && ['DocMDP', 'UR', 'UR3'].some(key => signed(this.resolve(perms.get(key))))))
      throw new UnsupportedFeatureError('cannot recalculate on save for signed, AppendOnly or encrypted inputs');
    return options;
  }

  /** Both writers finish their preflight before entering this mutating step.
   *  Barcodes read calculated values and generate appearances that may use fonts. */
  private *prepareSaveSteps(context: OperationContext, calculation?: SaveCalculationOptions): OperationSteps<void> {
    if (calculation) {
      const report = recalculate(this, this.Form.Fields, calculation, true);
      calculation.onReport?.(report);
    }
    refreshBarcodeFields(this);
    yield context.progress('prepare', 1, 2);
    yield* this.finalizeEmbeddedFontsSteps(context);
    yield context.progress('prepare', 2, 2);
  }

  private saveSteps(
    options: SaveOptions, context: OperationContext, checkClassicBytes?: (length: number) => void,
  ): OperationSteps<Uint8Array>;
  private saveSteps(
    options: SaveOptions, context: OperationContext, checkClassicBytes: undefined, sink: PdfOutputSink,
  ): OperationSteps<Uint8Array | void>;
  private *saveSteps(
    options: SaveOptions, context: OperationContext, checkClassicBytes?: (length: number) => void, sink?: PdfOutputSink,
  ): OperationSteps<Uint8Array | void> {
    // Incremental goes first so it can REFUSE a document signed in this
    // session, which the verbatim return below would otherwise hide.
    const calculation = this.saveCalculation(options.recalculate);
    if (this.useIncrementalSave(options))
      return yield* this.saveIncrementalSteps(this.preflightIncrementalSave(options), context, calculation);
    // A completed signature fixes the exact bytes; return them verbatim so the
    // signed byte image is never re-serialized (which would break the digest).
    if (this.pendingSignedBytes) {
      if (options.encrypt !== undefined)
        throw new UnsupportedFeatureError('cannot change encryption on sealed signed bytes');
      if (options.balancePageTree)
        throw new UnsupportedFeatureError('cannot apply balancePageTree to sealed signed bytes');
      const signed = this.pendingSignedBytes;
      yield context.progress('prepare', 1, 1);
      return signed;
    }
    if (this.migratedToPdf20 && this.Version === '2.0' && options.encrypt
      && options.encrypt.algorithm !== undefined && options.encrypt.algorithm !== 'aes256')
      throw new UnsupportedFeatureError('Save: PDF 2.0 migration requires AES-256 when encrypting the output');
    if (options.linearized && options.compressed &&
        (this.GetXmpValue('http://www.aiim.org/pdfa/ns/id/', 'part')?.asInt() === 1 || this.GetXmp().pdfaPart === 1))
      throw new UnsupportedFeatureError('Save: PDF/A-1 does not permit compressed linearization');
    if (options.encrypt === undefined) this.preservedEncryptor?.assertWritable?.();
    if (calculation) checkLinearizationOptions(options, this.preservedEncryptor);
    yield* this.prepareSaveSteps(context, calculation);
    // A retained key for R<=4 hashes /ID[0], so it is valid only against the
    // SAME /ID -- and resolveIds invents a fresh random one when the trailer
    // names none, which would yield a file nothing can decrypt, us included.
    if (this.preservedEncryptor && options.encrypt === undefined && !isArray(this.trailer.get('ID')))
      throw new UnsupportedFeatureError(
        'cannot preserve encryption: the trailer names no /ID, which the file key '
        + 'is derived from. Pass `encrypt` to re-encrypt with stated credentials, '
        + 'or `encrypt: false` to write plaintext.');
    return yield* serializeDocumentSteps(
      this.objects, this.trailer, options, this.preservedEncryptor, context, this.headerVersion(), checkClassicBytes, sink,
    );
  }

  private useIncrementalSave(options: SaveOptions): boolean {
    return options.incremental ?? (!this.pendingSignedBytes && !this.historyRemoval && this.sourceBindsSignature);
  }

  private requireIncrementalBase(options: SaveOptions): Uint8Array {
    if (this.migratedToPdf20)
      throw new UnsupportedFeatureError('cannot save incrementally after ConvertToPdf20: write a standalone file with Save({ incremental: false })');
    // Signing can leave a placeholder in the object graph. Reopen the signed
    // output to make the complete signature revision the incremental baseline.
    if (this.signedInSession)
      throw new UnsupportedFeatureError(
        'cannot save incrementally after signing in this session: Save() first, '
        + 'reopen the result, then edit.');
    if (this.historyRemoval)
      throw new UnsupportedFeatureError(
        `cannot save incrementally after ${this.historyRemoval}: earlier revisions retain removed content. Save() writes a fresh file.`);
    if (!this.originalSource)
      throw new UnsupportedFeatureError(
        'cannot save incrementally: this document was authored in memory, '
        + 'so there is no base byte image to append to');
    if (this.recovery)
      throw new UnsupportedFeatureError(
        'cannot save incrementally: this document was opened by recovery, so the '
        + 'cross-reference an update would chain /Prev onto could not be read. Use { incremental: false } for a full rewrite.');
    for (const k of ['encrypt', 'compressed', 'linearized', 'streamFilter', 'balancePageTree'] as const)
      if (options[k] || (k === 'encrypt' && options.encrypt === false && this.preservedEncryptor))
        throw new UnsupportedFeatureError(`cannot save incrementally with \`${k}\`. Use { incremental: false } for a full rewrite, which can invalidate existing signatures.`);
    return sourceImage(this.originalSource);
  }

  /** Reopen the pristine baseline before anything can change the live graph. */
  private preflightIncrementalSave(options: SaveOptions): CheckedAppendBase {
    const bytes = this.requireIncrementalBase(options);
    if (this.hasAsyncRecipient())
      throw new UnsupportedFeatureError('PubSec: use SaveAsync for an incremental save with an asynchronous key transport');
    const layout = this.readAppendLayout(bytes, 'save');
    return this.checkedAppendBase(layout, this.reopen(layout.bytes, layout), 'save');
  }

  /** Keep changed objects even when they are unreachable from `/Root` in the
   *  current graph. Earlier revisions still need their own definitions. */
  private *saveIncrementalSteps(base: CheckedAppendBase, context: OperationContext,
    calculation?: SaveCalculationOptions): OperationSteps<Uint8Array> {
    // Check before save-time appearance generation can dirty an untouched input.
    // Live dict handles bypass markModified, and a trailer-only edit has no object delta.
    if (!this.modified && equalPdfObjects(this.trailer, base.stored.trailer)
      && base.stored.sourceBindsSignature) {
      const before = yield* diffObjectsSteps(base.stored.objects, this.objects, context.scope('preservation'));
      if (!before.added.size && !before.replaced.size && !before.freed.size) return base.bytes;
    }
    // After the refusals, so a rejected call leaves the document untouched —
    // and before the diff, because font embedding allocates objects: taken
    // first, every font added since Open is missing from the revision. The
    // calculation and paper-barcode refresh go first for the same reason.
    yield* this.prepareSaveSteps(context, calculation);

    const delta = yield* diffObjectsSteps(base.stored.objects, this.objects, context);
    const objects = new Map<number, PdfObject>();
    for (const n of delta.replaced) objects.set(n, this.objects.get(n)!);
    for (const n of delta.added) objects.set(n, this.objects.get(n)!);

    const rootRef = this.trailer.get('Root');
    const infoRef = this.trailer.get('Info');
    return yield* appendIncrementalUpdateSteps(base, {
      objects,
      freed: delta.freed,
      encryptor: base.stored.preservedEncryptor,
      rootRef: isRef(rootRef) ? rootRef : undefined,
      infoRef: isRef(infoRef) ? infoRef : null,
    }, context);
  }

  /** Register a TrueType, OpenType, WOFF, WOFF2 or Type 1 program, or a
   *  face from a TTC, OTC or Macintosh dfont collection. WOFF and WOFF2
   *  expand in memory under {@link Document.loadLimits} before embedding.
   *  For transformed WOFF2 TrueType outlines, reconstruction packs short
   *  coordinate deltas and repeated flags before subsetting.
   *  A configured bound can raise {@link ResourceLimitError}. PFA and PFB convert
   *  to OpenType-CFF without hints. Keep the bytes unchanged through saving.
   *  Reuse the handle across pages of this document. Register a separate
   *  handle for each destination, even when reusing a parsed Markdown tree.
   *  Registration and measurement alone do not embed a font. Saving subsets
   *  TrueType outlines into FontFile2 with the drawn glyphs, .notdef and
   *  all their components.
   *  For transformed WOFF2 outlines the subset keeps the reconstructed
   *  coordinate and flag encodings and remaps composite glyph references.
   *  CFF outlines become a CIDFontType0C subset with the used glyphs and
   *  .notdef. If that fails, the writer can embed the whole OpenType face.
   *  A face with only CFF2 outlines raises {@link UnsupportedFeatureError}.
   *  Supply a static face for a specific variable-font instance.
   *  Throws {@link UnsupportedFeatureError}/{@link PdfParseError} for an
   *  unsupported container or malformed font. A truncated required table
   *  in a WOFF file can also surface a native RangeError (4p5q). */
  AddFont(bytes: Uint8Array, opts: AddFontOptions = {}): EmbeddedFont {
    if (opts.shaper !== undefined && typeof opts.shaper !== 'function')
      throw new TypeError('shaper must be a function');
    const font = new EmbeddedFont(parseSfnt(bytes, opts.faceIndex ?? 0, this.loadLimits), opts.shaper);
    font.shape = opts.shape ?? (opts.shaper !== undefined);
    this.embeddedFonts.push(font);
    return font;
  }

  /** Read a font file synchronously and register it with {@link AddFont}.
   *  Check file size separately before calling. The PDF input byte limit
   *  does not cap this file read. Bind a shaper to the selected face.
   *  Load single-face .woff and .woff2 files directly here. Folder scans
   *  skip web fonts. The file signature selects the decoder. Saving uses
   *  the reconstructed TrueType or CFF program. */
  AddFontFile(fileName: string, opts: AddFontOptions = {}): EmbeddedFont {
    return this.AddFont(new Uint8Array(readFileSync(fileName)), opts);
  }

  /** @internal Only this document's finalizer can embed one of its handles. */
  ownsEmbeddedFont(font: EmbeddedFont): boolean {
    return this.embeddedFonts.includes(font);
  }

  /**
   * Register a recursive search folder for name-based loading and embedding.
   * The first lookup indexes names and styles using partial reads. The
   * process caches each (path, sniff) index, including empty results.
   * Use absolute paths if the working directory can change. Relative
   * paths can reuse another directory's metadata at load time.
   *
   * Candidates include `.ttf`, `.otf`, `.ttc`, `.otc`, `.pfb`, `.pfa`,
   * `.dfont` and filenames without a dot. The walk skips symlinks.
   * `sniff: true` opens other regular files too. It widens an existing
   * registration without changing its position. Use {@link AddFontFile}
   * for WOFF or WOFF2, which the folder index does not decode. For a
   * collection above 1,021 faces, load the desired index directly too.
   *
   * For rendering substitutions use {@link RegisterRenderFontFolder}.
   */
  RegisterFontFolder(dir: string, opts: { sniff?: boolean } = {}): void {
    this.#xfaPages = undefined;
    const sniff = opts.sniff ?? false;
    const already = this.fontFolders.find((f) => f.dir === dir);
    if (already) { already.sniff ||= sniff; return; }
    this.fontFolders.push({ dir, sniff });
  }

  /** Add the platform's font folders to this document's search list.
   *  System discovery is opt-in. The available families vary by host. */
  RegisterSystemFonts(): void {
    for (const dir of systemFontFolders()) this.RegisterFontFolder(dir);
  }

  /**
   * Search `dir` recursively for substitutes when rendering a non-embedded font.
   * After any handler and rules, matching tries the PostScript name, then
   * family and style, then sampled Unicode coverage. A matching name can
   * win even when some glyphs are missing. Composite substitutes need a
   * Unicode mapping for each character.
   *
   * For reproducible previews, register known files or use {@link AddRenderFont}.
   * Compare raster output with and without the source. SVG text uses the
   * viewer's fonts.
   *
   * This list is separate from {@link RegisterFontFolder}. Registering
   * fonts for authoring or embedding leaves render substitutions unchanged.
   *
   * The scanning rules are {@link RegisterFontFolder}'s exactly: no I/O here,
   * the folder is scanned on the first render that needs it; re-registering a
   * held path neither moves it nor grows the list; `sniff` is sticky-on and
   * upgrades a held path in place.
   *
   * Rendering only. Extraction, editing and PDF/A font embedding are unchanged,
   * and no substituted program is ever written into the document.
   */
  RegisterRenderFontFolder(dir: string, opts: { sniff?: boolean } = {}): void {
    const sniff = opts.sniff ?? false;
    const already = this.renderFontFolders.find((f) => f.dir === dir);
    if (already) { already.sniff ||= sniff; return; }
    this.renderFontFolders.push({ dir, sniff });
  }

  /**
   * Also search the platform's own font directories when rendering.
   *
   * Opt-in for {@link RegisterSystemFonts}'s reason, and one more: a render
   * that silently depends on what is installed makes the same code produce
   * different pixels on different machines.
   */
  RegisterRenderSystemFonts(): void {
    for (const dir of systemFontFolders()) this.RegisterRenderFontFolder(dir);
  }

  /**
   * Every face the registered render folders hold.
   *
   * @internal — `raster.ts` reaches this through the `Document` it is handed.
   * Empty with nothing registered, which is the line that makes opt-in
   * structural rather than tested for.
   */
  renderFontFaces(): FaceRecord[] {
    // Byte faces FIRST: a caller who handed the bytes over stated a preference
    // more specific than "search this folder", and ties in `resolveSubstitute`
    // fall to index order.
    const out: FaceRecord[] = [...this.renderByteFaces];
    for (const f of this.renderFontFolders) out.push(...indexFolder(f.dir, f.sniff));
    return out;
  }
  /** @internal The faces of the folders `LoadFontByName` searches, in
   *  registration order. `xfafont.ts` measures XFA text with them (164g.7)
   *  without going through `LoadFontFamily`, which would create an embeddable
   *  font and change the document. */
  registeredFontFaces(): FaceRecord[] {
    const out: FaceRecord[] = [];
    for (const f of this.fontFolders) out.push(...indexFolder(f.dir, f.sniff));
    return out;
  }

  /** A registered face's ORIGINAL Type 1 program (`.pfb`/`.pfa`), parsed and
   *  memoized, or undefined when the file is not Type 1 or will not parse.
   *  {@link registeredFaceSfnt} converts a Type 1 to a CID-keyed CFF, which a
   *  simple font cannot select glyphs from by name; embedding wants the
   *  program itself (g0ky.7). Only a prefix is read to decide, so a large
   *  sfnt or collection is not read whole just to be told it is not Type 1.
   *  @internal */
  registeredFaceType1(rec: FaceRecord): Type1Font | undefined {
    if (this.measureType1.has(rec.path)) return this.measureType1.get(rec.path) ?? undefined;
    let t1: Type1Font | null = null;
    try {
      const head = new Uint8Array(64);
      const fd = openSync(rec.path, 'r');
      let n: number;
      try { n = readSync(fd, head, 0, head.length, 0); } finally { closeSync(fd); }
      if (isType1(head.subarray(0, n))) t1 = new Type1Font(new Uint8Array(readFileSync(rec.path)), this.loadLimits);
    } catch (caught) { rethrowLimit(caught); t1 = null; }
    this.measureType1.set(rec.path, t1);
    return t1 ?? undefined;
  }
  private readonly measureType1 = new Map<string, Type1Font | null>();

  /** @internal One registered face parsed for measurement only, memoized per
   *  path and face; `undefined` when it will not parse. */
  registeredFaceSfnt(rec: FaceRecord): SfntFont | undefined {
    const key = `${rec.path}#${String(rec.faceIndex)}`;
    if (this.measureFaces.has(key)) return this.measureFaces.get(key) ?? undefined;
    let sfnt: SfntFont | null = null;
    try {
      sfnt = parseSfnt(new Uint8Array(readFileSync(rec.path)), rec.faceIndex, this.loadLimits);
    } catch (caught) { rethrowLimit(caught);
      sfnt = null;
    }
    this.measureFaces.set(key, sfnt);
    return sfnt ?? undefined;
  }


  /**
   * Supply one font program as BYTES for use when RENDERING a font the document
   * did not embed — for a face that ships as a bundled asset, or comes out of an
   * archive, with no path to point {@link RegisterRenderFontFolder} at.
   *
   * Accepts TrueType, OpenType, WOFF, WOFF2, TTC, OTC, Macintosh dfont
   * and Type 1 programs. `faceIndex` is zero-based and defaults to 0.
   * Call once per desired collection face. Parsing happens immediately,
   * so unreadable bytes or invalid indexes can throw PdfParseError.
   *
   * Byte faces precede folder faces in a tie. Registration adds a candidate.
   * Use a substitution rule to request a specific name. For Type 1 bytes,
   * prefer the PostScript name because family and coverage metadata can
   * be incomplete (bovn).
   *
   * Rendering only, exactly as {@link RegisterRenderFontFolder} is: this face is
   * never reachable from `LoadFontByName`, is never embedded in the document,
   * and changes nothing about extraction or editing.
   */
  AddRenderFont(bytes: Uint8Array, opts: { faceIndex?: number } = {}): void {
    const faceIndex = opts.faceIndex ?? 0;
    // Parsed HERE rather than on first use, which is what makes the throw
    // land at the call that supplied the bytes — and it populates the load
    // memo, so the face is parsed exactly once however often it is drawn.
    const sfnt = parseSfnt(bytes, faceIndex, this.loadLimits);
    // Names come off the EXTRACTED face (`sfnt.raw`), not the buffer handed
    // in: a collection's own bytes carry a `ttcf` header that states no names
    // at all, so reading them from the input would answer nothing for every
    // `.ttc`. Unlike `indexFolder`, a face stating no family is KEPT — the
    // caller supplied it deliberately, and it stays reachable by coverage even
    // when it can never be reached by name.
    const names = readFontNames(sfnt.raw) ?? {
      family: '', subfamily: 'Regular', bold: false, italic: false, weight: 400,
    };
    const record: FaceRecord = {
      // A cosmetic LABEL, never opened: nothing resolves a byte face through
      // the filesystem, which is why the maps below key on the record itself.
      path: `<bytes:${this.renderByteFaces.length}>`,
      faceIndex,
      names,
    };
    this.renderByteFaces.push(record);
    this.byteFaces.set(record, sfnt);
  }

  /**
   * One render substitute face, parsed and memoized.
   *
   * Keyed by path AND face index: the faces of a collection share one path, so
   * a path-only key hands back face 0's font for every face of the file and
   * every glyph is drawn from the wrong one, silently — the bug
   * {@link LoadFontByName}'s own key records.
   *
   * This is where the cost is: indexing is partial reads, but a chosen face is
   * read whole, and a CJK font runs to tens of megabytes. Two font dicts
   * resolving to one file share one parse. Recovers damaged content; caller cancellation/errors propagate.
   *
   * @internal
   */
  loadRenderFace(face: FaceRecord): SfntFont | undefined {
    // A byte face is already parsed, and is keyed by the RECORD rather than by
    // its `path`, which is a label.
    const bytes = this.byteFaces.get(face);
    if (bytes) return bytes;

    const key = `${face.path}#${face.faceIndex}`;
    const hit = this.renderFaces.get(key);
    if (hit !== undefined) return hit ?? undefined;
    let font: SfntFont | null = null;
    try {
      font = parseSfnt(new Uint8Array(readFileSync(face.path)), face.faceIndex, this.loadLimits);
    } catch (caught) { rethrowLimit(caught);
      font = null;   // indexable, not parseable
    }
    this.renderFaces.set(key, font);
    return font ?? undefined;
  }

  /**
   * The code points one render face covers, for `fontsubst.ts`'s coverage rung.
   *
   * Three sources in cost order: a byte face's already-parsed `cmap`; a file
   * face this document has already loaded whole, whose `cmap` is then free; and
   * otherwise `peekCmap`'s second PARTIAL read, which is what keeps confirming
   * a candidate as cheap as indexing it was.
   *
   * A byte face must never reach `peekCmap` — its `path` names no file, so the
   * open fails, the face scores nothing and it is silently skipped.
   *
   * @internal
   */
  renderFaceCoverage(face: FaceRecord): ReadonlySet<number> | undefined {
    const known = this.byteFaces.get(face) ?? this.renderFaces.get(`${face.path}#${face.faceIndex}`);
    if (known) return new Set(known.cmap.keys());
    return peekCmap(face.path, face.faceIndex);
  }

  /**
   * Render a font named `original` with the face named `substitute`, when the
   * document does not embed it (g0ky.6, .NET's `SimpleFontSubstitution`).
   *
   * Rendering only: saved files, {@link EmbedFonts} and {@link ReplaceFont}
   * are unaffected, and so is `ToSvg`, which draws text through CSS. Rules are
   * tried in the order added, after the {@link SetFontSubstitutionHandler |
   * handler} and before the built-in choice. `original` matches the font's
   * name or its family part (`Arial` catches `Arial-BoldMT` and `Arial,Bold`,
   * not `ArialNarrow`), ignoring case, spaces and hyphens. `substitute` is
   * looked up among the faces registered for rendering, keeping the font's
   * bold and italic, else names a bundled Standard-14 face (`Times-Roman`, or
   * the family words `Helvetica`, `Times`, `Courier`). A rule whose substitute
   * is not available is skipped.
   */
  AddFontSubstitution(original: string, substitute: string): void {
    for (const [what, v] of [['original', original], ['substitute', substitute]] as const) {
      if (typeof v !== 'string' || v.trim() === '') throw new TypeError(`AddFontSubstitution: ${what} must be a non-empty font name`);
    }
    this.fontSubstRules.push(Object.freeze({ original, substitute }));
    this.fontSubstMemo = new WeakMap();
  }

  /** The substitution rules, in the order they are tried. A frozen copy. */
  get FontSubstitutions(): readonly FontSubstitutionRule[] {
    return Object.freeze([...this.fontSubstRules]);
  }

  /** Remove every substitution rule. The handler, if set, stays. */
  ClearFontSubstitutions(): void {
    this.fontSubstRules.length = 0;
    this.fontSubstMemo = new WeakMap();
  }

  /**
   * Decide the substitute face per font yourself (g0ky.6, .NET's
   * `CustomFontSubstitutionBase`). Asked before the rules, at most once per
   * font per document until a rule or the handler changes. Return a face name
   * (resolved as a rule's substitute is), font bytes, or `undefined` to leave
   * the font to the rules. An answer that resolves to nothing falls through.
   * An error the handler throws reaches the caller of the render. Pass
   * `undefined` to remove the handler. Rendering only, like the rules.
   */
  SetFontSubstitutionHandler(handler: FontSubstitutionHandler | undefined): void {
    if (handler !== undefined && typeof handler !== 'function') {
      throw new TypeError('SetFontSubstitutionHandler: handler must be a function or undefined');
    }
    this.fontSubstHandler = handler;
    this.fontSubstMemo = new WeakMap();
  }

  /** Whether any rule or a handler is set. @internal */
  hasFontSubstitutions(): boolean {
    return this.fontSubstRules.length > 0 || this.fontSubstHandler !== undefined;
  }

  /**
   * The handler's RAW answer for one font dict -- a name, a parsed face, or
   * undefined -- asked at most once per dict until rules or the handler
   * change. Raw, so a name resolves against faces registered later. A handler
   * error is marked as the caller's so no `catch` swallows it. @internal
   */
  fontSubstitutionAnswer(fontDict: PdfDict, req: FontSubstitutionRequest): string | SfntFont | undefined {
    const handler = this.fontSubstHandler;
    if (!handler) return undefined;
    if (this.fontSubstMemo.has(fontDict)) return this.fontSubstMemo.get(fontDict) ?? undefined;
    let raw: string | Uint8Array | undefined;
    try { raw = handler(req); } catch (caught) { rethrowLimit(caught); throw markCallerError(caught); }
    let answer: string | SfntFont | null = null;
    if (typeof raw === 'string') answer = raw;
    else if (raw instanceof Uint8Array) {
      try { answer = parseSfnt(raw, 0, this.loadLimits); } catch (caught) { rethrowLimit(caught); answer = null; }
    }
    this.fontSubstMemo.set(fontDict, answer);
    return answer ?? undefined;
  }

  /**
   * Inspect the indexed face before loading it. Returns undefined if no
   * family matches. Search in preference order, ignoring case and surrounding
   * whitespace. Both family (ID 1) and typographic family (ID 16) can match.
   *
   * Within the first matching family, prefer the requested slant and then
   * rank weights in CSS order. Equal matches use index order. For example,
   * asking for bold italic where only Regular, Bold and Italic exist selects
   * Italic. {@link FontMatch.exact} compares weight and slant only.
   * CFF2-only faces are skipped during indexing. A variable TrueType face
   * uses its default outlines. Named instances have no separate entries.
   */
  ResolveFontByName(
    family: string | string[], opts: LoadFontOptions = {},
  ): FontMatch | undefined {
    const chain = typeof family === 'string' ? [family] : family;
    const req = { weight: clampWeight(opts.weight), italic: opts.italic ?? false };

    const faces: FaceRecord[] = [];
    for (const f of this.fontFolders) faces.push(...indexFolder(f.dir, f.sniff));

    const hit = matchChain(faces, chain, req);
    if (!hit) return undefined;

    const style = deriveStyle(hit.names);
    return {
      family: hit.names.typographicFamily ?? hit.names.family,
      subfamily: hit.names.typographicSubfamily ?? hit.names.subfamily,
      weight: style.weight,
      italic: style.italic,
      exact: style.weight === req.weight && style.italic === req.italic,
      path: hit.path,
      faceIndex: hit.faceIndex,
    };
  }

  /**
   * Load the face selected by {@link ResolveFontByName}. Returns undefined
   * for a miss or if the selected file cannot be read or parsed. A failed
   * load does not restart the family search. Resource limit errors propagate.
   *
   * The same path and face index share a handle within this document.
   * Set `shape` on first load or override shaping on the drawing call.
   * For an explicit face index or a custom shaper use {@link AddFontFile}.
   */
  LoadFontByName(
    family: string | string[], opts: LoadFontOptions = {},
  ): EmbeddedFont | undefined {
    const hit = this.ResolveFontByName(family, opts);
    if (!hit) return undefined;
    return this.loadFaceFile(hit.path, hit.faceIndex, opts.shape);
  }

  /** @internal The registered face whose PostScript name (`name` ID 6) is
   *  EXACTLY `postScriptName`, through `LoadFontByName`'s memo, or `undefined`.
   *  `ReplaceText({ matchRegisteredFonts })` uses it to find the face a subset
   *  font was cut from (u3l5.2); a family match is a different face. */
  fontByPostScriptName(postScriptName: string): EmbeddedFont | undefined {
    for (const f of this.fontFolders) {
      for (const face of indexFolder(f.dir, f.sniff)) {
        if (face.names.postScriptName === postScriptName) return this.loadFaceFile(face.path, face.faceIndex, undefined);
      }
    }
    return undefined;
  }

  /** Load one face of a font file once per document. Keyed by path AND face:
   *  the faces of a collection share one path, so a path-only key hands back
   *  face 0's font for every face of the file and every glyph is then drawn
   *  from the wrong one, silently. */
  private loadFaceFile(path: string, faceIndex: number, shape: boolean | undefined): EmbeddedFont | undefined {
    const key = `${path}#${faceIndex}`;
    const already = this.fontsByPath.get(key);
    if (already) return already;
    let font: EmbeddedFont;
    try {
      font = this.AddFont(new Uint8Array(readFileSync(path)), { shape, faceIndex });
    } catch (caught) { rethrowLimit(caught);
      return undefined;   // readable enough to index, not enough to parse
    }
    this.fontsByPath.set(key, font);
    return font;
  }

  /**
   * Load a family for `AddMarkdown(text, { style: { font: family } })`.
   * Returns undefined if the upright 400 request cannot load a face.
   * That request supplies `regular` even when its match is inexact.
   *
   * Optional faces must match their slot's slant and weight range. Bold
   * starts at 600, so Semibold can fill `bold` even if a request for 700
   * would report `exact: false`. Unavailable slots are omitted. Handles
   * are shared with {@link LoadFontByName}. The matcher selects each index.
   * Use {@link AddFontFile} to load a specific faceIndex.
   */
  LoadFontFamily(
    family: string | string[], opts: Omit<AddFontOptions, 'shaper'> = {},
  ): FontFamily | undefined {
    const regular = this.LoadFontByName(family, { ...opts, weight: 400, italic: false });
    if (!regular) return undefined;

    /** The face for a slot, or undefined when nothing plays that role. */
    const slot = (weight: number, italic: boolean): EmbeddedFont | undefined => {
      const hit = this.ResolveFontByName(family, { weight, italic });
      if (!hit) return undefined;
      if (hit.italic !== italic || (hit.weight >= 600) !== (weight >= 600)) return undefined;
      return this.LoadFontByName(family, { ...opts, weight, italic });
    };

    const out: FontFamily = { regular };
    const bold = slot(700, false);
    if (bold) out.bold = bold;
    const italic = slot(400, true);
    if (italic) out.italic = italic;
    const boldItalic = slot(700, true);
    if (boldItalic) out.boldItalic = boldItalic;
    return out;
  }

  /** Build and install the Type0 font object graph for every embedded font that
   *  was actually drawn, into the object slot reserved at draw time. Idempotent:
   *  re-running on a later Save rebuilds cleanly (old graphs become unreachable
   *  and are swept by the renumbering serializer). */
  private finalizeEmbeddedFonts(): void {
    return runOperation('Save', undefined, (context) => this.finalizeEmbeddedFontsSteps(context));
  }

  private *finalizeEmbeddedFontsSteps(context: OperationContext): OperationSteps<void> {
    let completedfonts = 0;
  for (const font of this.embeddedFonts) {
    operationUnit: {
      if (font.objNum === undefined && font.verticalObjNum === undefined) break operationUnit;
      // A slot is reserved only when the font is NAMED in some /Resources, so
      // one that drew nothing -- `ReplaceFont`'s `to` around nothing but
      // fallback runs -- still needs a real font there, not an empty dict
      // (g0ky.11): it gets one holding .notdef alone.
      const gids = font.usedGids.size > 0 ? font.usedGids : new Set([0]);
      const type0 = buildEmbeddedFont(font.sfnt, gids, (obj) => this.allocObject(obj), font.toUnicode, font.codeToGid);
      if (font.objNum !== undefined) this.install(font.objNum, type0);
      if (font.verticalObjNum !== undefined) {
        // The vertical dict shares the descendant: /DW2 and /W2 are read only
        // under /WMode 1, so stating them there changes nothing horizontal
        // (g0ky.8). /W2 is the face's own vmtx, per glyph used (g0ky.10).
        const d0 = this.resolve((type0.get('DescendantFonts') as PdfObject[])[0]);
        if (isDict(d0)) {
          d0.set('DW2', [880, -1000]);
          const w2: PdfObject[] = [];
          for (const gid of [...font.usedGids].sort((a, b) => a - b)) {
            const m = font.verticalMetricsOf(gid);
            if (m) w2.push(gid, m);
          }
          if (w2.length > 0) d0.set('W2', w2);
        }
        const vertical: PdfDict = new Map(type0);
        vertical.set('Encoding', [...font.codeToGid].some(([code, gid]) => code !== gid)
          ? this.allocObject(flateStream(buildFontEncoding(font.codeToGid, true)))
          : name('Identity-V'));
        this.install(font.verticalObjNum, vertical);
      }

    }
    yield context.progress('fonts', ++completedfonts, this.embeddedFonts.length, undefined);
  }
  }

  // --- Digital signatures (sign side) ------------------------------------

  /** Add an approval signature. Signing can append to a clean opened file
   *  or an existing signed revision. New or edited unsigned plaintext files
   *  can use a full rewrite. The next {@link Save} or {@link WriteTo}
   *  returns the finished bytes. Leave `encrypt` unset on that save.
   *  After a full signing rewrite, save and reopen before appending
   *  another signature, validation data or a document timestamp.
   *  Use the full `fieldName` of an unsigned, single-widget signature
   *  field. An unknown name creates a new field, invisible by default.
   *  A supplied appearance must match the prepared widget's zero-based
   *  page index and rectangle (opposite corners). Inspect its seed and
   *  lock via Signatures. Check certificate constraints yourself.
   *  An unmet binding seed condition can raise `SeedValueError`.
   *
   *  Protected PDFs require an encrypted incremental append. If signing would
   *  require a rewrite, save and reopen the PDF with its credential first.
   *  For a new unsigned document, `opts.encrypt` creates a password-encrypted
   *  base and appends the signature before the first write. For certificate
   *  encryption, save with recipients and reopen before signing.
   *
   *  `subFilter` selects `adbe.pkcs7.detached` (CMS, default) or
   *  `ETSI.CAdES.detached` (PAdES — adds the ESS signing-certificate-v2 attr).
   *  With PAdES, Sign and Certify can include a commitment type and structured
   *  signer location via `opts.cades`. Read both with {@link VerifySignatures}.
   *  Reopen and require a report for the expected field. A direct AcroForm
   *  with direct Fields can lose a new field while retaining its page widget
   *  in the incremental revision (d2ez). */
  async Sign(signer: Signer, opts: SignOptions = {}): Promise<void> {
    await this.signWithOptions(signer, opts, undefined);
  }

  /** Add a *certification* (author) signature with a DocMDP transform: the
   *  signature carries a `/Reference` DocMDP entry and the catalog gains
   *  `/Perms /DocMDP` pointing at it, declaring which later changes are
   *  permitted. A prepared field's seed can supply omitted permissions
   *  or require a particular certification level. A stricter field lock
   *  takes precedence. The fallback is `no-changes`. A document may be
   *  certified only once and only before any approval signature; otherwise
   *  throws {@link UnsupportedFeatureError}. Otherwise identical to
   *  {@link Sign} (same credentials, write paths, optional visible appearance). */
  async Certify(signer: Signer, opts: CertifyOptions = {}): Promise<void> {
    // Probe the authoritative byte image (a pending in-session signature fills
    // /Contents only there, not the live model), else the live/opened state.
    const version = this.#writeVersion;
    const probe = this.pendingSignedBytes
      ? await this.reopenForOperation(this.snapshotForAuthentication(this.pendingSignedBytes)) : this;
    this.requireCurrentWrite(version);
    if (probe.Signatures.some((s) => s.isSigned))
      throw new UnsupportedFeatureError('cannot certify: the document is already signed (certification must be the first signature)');
    if (Document.permsHasDocMdp(probe))
      throw new UnsupportedFeatureError('cannot certify: the document is already certified (DocMDP allows one certification)');
    // The level is passed as STATED, not defaulted: a prepared field's seed
    // value may supply it, and only an unstated level can take one.
    await this.signWithOptions(signer, opts, { permissions: opts.permissions });
  }

  /** Shared signing pipeline for {@link Sign} and {@link Certify}: validate,
   *  build the `/Sig` field, optionally attach a DocMDP transform + catalog
   *  `/Perms`, serialize with a `/Contents` placeholder, then digest and embed
   *  the detached CMS. */
  /** Refuse every incremental-append entry point on a recovered document.
   *  Appending exists to preserve the earlier signed bytes byte-for-byte; on a
   *  recovered document those bytes are by definition damaged, so the append
   *  would carry the damage forward and cover it with a signature. */
  private assertNotRecovered(what: string): void {
    if (!this.recovery) return;
    throw new PdfParseError(
      `cannot ${what} a recovered document: incremental signing appends to the `
      + 'original bytes, which are damaged. Save() first, then sign the result.',
    );
  }


  private signWithOptions(
    signer: Signer, opts: SignOptions, certify: { permissions?: DocMdpPermission } | undefined,
  ): Promise<void> {
    const encrypt = opts.encrypt;
    return encrypt === undefined ? this.signCore(signer, opts, certify)
      : this.signFirstEncrypted(signer, encrypt, opts, certify);
  }

  /** `certify` is undefined for an approval signature ({@link Sign}); for
   *  {@link Certify} it carries the DocMDP level the caller STATED, if any. */
  private async signCore(
    signer: Signer, stated: SignOptions, certify: { permissions?: DocMdpPermission } | undefined,
  ): Promise<void> {
    this.assertNotRecovered('sign');
    if (this.preservedEncryptor || this.signedInSession) this.requireSavedPdf20Migration('Sign');
    if (this.Pages.length === 0)
      throw new UnsupportedFeatureError('cannot sign a document with no pages');
    subFilterName(stated); // validate subfilter early

    // Resolve credentials up front so a bad key/passphrase fails before the
    // document object map is mutated below.
    const resolved = await resolveSigner(signer);
    if (this.preservedEncryptor || this.signedInSession) this.requireSavedPdf20Migration('Sign');

    // Validate any visible-appearance request before mutating the object map.
    if (stated.appearance) {
      const { page, rect } = stated.appearance;
      if (!Number.isInteger(page) || page < 0 || page >= this.Pages.length)
        throw new UnsupportedFeatureError(`signature appearance: page ${page} is out of range`);
      const w = Math.abs(rect[2] - rect[0]), h = Math.abs(rect[3] - rect[1]);
      if (!(w > 1e-3) || !(h > 1e-3))
        throw new TypeError('signature appearance: rect must have a positive area');
    }

    // A fieldName naming an existing, unsigned signature field is FILLED rather
    // than duplicated. Decided here, before anything is allocated, so each
    // refusal leaves the document byte-identical.
    const target = this.signTarget(stated);

    // A prepared field's seed value is honoured here — every refusal is a
    // SeedValueError thrown before anything is allocated. The plan supplies
    // only what the caller left open; `opts` is what signing actually uses.
    const plan = target?.seed === undefined ? {} : planSeedValue(target.seed, {
      certify: certify !== undefined,
      permissions: certify?.permissions,
      subFilter: stated.subFilter,
      digest: resolved.digestAlgorithm,
      reason: stated.reason,
      hasTimestamp: stated.timestamp !== undefined,
      lockPermissions: target.lock?.permissions,
    });
    const opts: SignOptions = {
      ...stated,
      ...(plan.subFilter !== undefined ? { subFilter: plan.subFilter } : {}),
      ...(plan.timestampUrl !== undefined ? { timestamp: httpTimestampProvider(plan.timestampUrl) } : {}),
    };
    // A field whose /Lock sets a level binds a certification to the STRICTER
    // of that level and its own (pyHanko: "choose the stricter option").
    const lockLevel = target?.lock?.permissions;
    const wanted = plan.permissions ?? certify?.permissions ?? 'no-changes';
    const docMdp = certify === undefined ? undefined
      : lockLevel !== undefined && lockLevelP(lockLevel) < lockLevelP(wanted) ? lockLevel : wanted;
    if (opts.cades) {
      const c = opts.cades;
      const emitsLocation = !!c.signerLocation && (
        c.signerLocation.country !== undefined || c.signerLocation.locality !== undefined
        || (c.signerLocation.postalAddress !== undefined && c.signerLocation.postalAddress.length > 0));
      const emits = c.commitmentType !== undefined || emitsLocation;
      if (emits && opts.subFilter !== 'PAdES')
        throw new UnsupportedFeatureError('CAdES signed attributes require subFilter: "PAdES"');
      if (c.commitmentType !== undefined) commitmentTypeOid(c.commitmentType); // validate early (throws)
    }

    // The full signing writer emits plaintext. For protected input, check the
    // append path before a barcode refresh or signature setup can mutate it.
    const encryptRef = this.trailer.get('Encrypt');
    const protectedInput = this.preservedEncryptor !== undefined || encryptRef !== undefined;
    const hasSignature = this.pendingSignedBytes !== undefined || this.hasExistingSignature();
    const canAppend = this.choosePath(hasSignature);
    if (protectedInput) {
      if (!isRef(encryptRef) || !this.preservedEncryptor)
        throw new UnsupportedFeatureError('cannot sign this protected PDF: an incremental update cannot preserve its encryption');
      if (!canAppend || needsBarcodeRefresh(this))
        throw new UnsupportedFeatureError('cannot sign a protected PDF that needs a rewrite: save and reopen it before signing');
    }
    // An unsigned plaintext PDF can still take the full rewrite when its
    // barcodes need refreshing. A signed base has to keep its earlier bytes.
    const version = this.#writeVersion;
    const base = canAppend && (protectedInput || hasSignature || !needsBarcodeRefresh(this))
      ? await this.preflightSignatureAppend('sign') : undefined;
    this.requireCurrentWrite(version);
    if (!protectedInput) refreshBarcodeFields(this);
    this.finalizeEmbeddedFonts();

    const placeholderBytes = opts.placeholderBytes ?? DEFAULT_PLACEHOLDER_BYTES;
    const signingTime = opts.signingTime ?? new Date();

    // Build the signature object graph: value dict + invisible widget/field,
    // wired into the AcroForm and the first page's /Annots.
    const sigValueDict = buildSigValueDict(opts, signingTime);
    const sigRef = this.allocObject(sigValueDict);
    const touched = target
      ? this.fillSignatureField(target, sigRef, opts, resolved.certificate, signingTime)
      : this.installSignatureField(sigRef, opts, resolved.certificate, signingTime);

    // Certification: attach the DocMDP transform to the value dict and point the
    // catalog's /Perms /DocMDP at this signature (the catalog joins the delta).
    const references: PdfObject[] = [];
    if (docMdp) {
      references.push(buildDocMdpReference(docMdp));
      const catalog = this.catalog();
      catalog.set('Perms', new Map<string, PdfObject>([['DocMDP', sigRef]]));
      const catRef = this.trailer.get('Root');
      if (isRef(catRef)) touched.add(catRef.num);
    }
    // A prepared field's /Lock is carried INTO the signature as a FieldMDP
    // transform (puep.4): the signature is what the signer's digest covers, so
    // that is where the lock binds. /Data names the catalog, as pyHanko writes.
    // An APPROVAL signature locks the document through the field's /Lock /P
    // (puep.7). When a required /LockDocument asks for a level the field does
    // not set, it is written into the field now — onto its /Lock when it has
    // one, else a new one listing no fields, pyHanko's shape — so the level is
    // part of the revision this signature covers.
    let lock = target?.lock;
    if (target !== undefined && certify === undefined && plan.lockPermissions !== undefined) {
      const raw = target.field.get('Lock');
      const existing = this.resolve(raw ?? null);
      const p = lockLevelP(plan.lockPermissions);
      if (isDict(existing)) {
        existing.set('P', p);
        if (isRef(raw)) touched.add(raw.num);
        lock = { ...(lock ?? { action: 'include', fields: [] }), permissions: plan.lockPermissions };
      } else {
        lock = { action: 'include', fields: [], permissions: plan.lockPermissions };
        const lockRef = this.allocObject(encodeFieldLock(lock));
        target.field.set('Lock', lockRef);
        touched.add(lockRef.num);
      }
    }
    const root = this.trailer.get('Root');
    // A certification's FieldMDP carries its FINAL level, as pyHanko writes it.
    if (lock !== undefined && isRef(root))
      references.push(fieldMdpReference(docMdp !== undefined ? { ...lock, permissions: docMdp } : lock, root));
    if (references.length > 0) sigValueDict.set('Reference', references);

    // Produce the placeholder byte image via the chosen writer.
    const layout = base
      ? appendSignatureUpdate(base, {
        sigObjNum: sigRef.num,
        sigDict: sigValueDict,
        objects: this.collectObjects(touched),
        placeholderBytes,
        encryptor: base.encryptor,
      })
      : serializeSignedDocument(
        this.objects, this.trailer, { signatureObj: sigRef.num, placeholderBytes }, this.headerVersion(),
      );

    // Digest the /ByteRange, build the detached CMS, drop it into /Contents.
    const cmsSigner: CmsSigner = {
      ...resolved,
      digestAlgorithm: plan.digest ?? resolved.digestAlgorithm,
      signingTime: resolved.signingTime ?? signingTime,
      timestamp: opts.timestamp,
      timestampDigest: opts.timestampDigest,
    };
    const digest = digestByteRange(layout.bytes, layout.byteRange, digestName(cmsSigner));
    // PAdES (ETSI.CAdES.detached) requires the ESS signing-certificate-v2 attr.
    const cms = await buildSignedData(digest, cmsSigner, {
      signingCertificateV2: opts.subFilter === 'PAdES',
      cades: opts.cades,
    });
    fillSignature(layout.bytes, layout, cms);

    this.storeSignedBytes(layout.bytes, base === undefined);
  }

  private async signFirstEncrypted(
    signer: Signer, encrypt: EncryptOptions, opts: SignOptions,
    certify: { permissions?: DocMdpPermission } | undefined,
  ): Promise<void> {
    if (!encrypt || typeof encrypt !== 'object' || Array.isArray(encrypt) || 'recipients' in encrypt)
      throw new UnsupportedFeatureError('first-write signing requires password encryption options');
    if (this.signBaseAvailable() || this.signedInSession || this.preservedEncryptor
      || this.trailer.has('Encrypt') || this.hasExistingSignature())
      throw new UnsupportedFeatureError('first-write encryption requires an unsigned authored document');

    // Save refreshes barcodes and installs font subsets, so even the unsigned
    // base must be prepared on a copy. Keep a snapshot to detect edits through
    // live dictionaries as well as tracked setters while the signer runs.
    const before = structuredClone({ objects: this.objects, trailer: this.trailer });
    const sourceVersion = this.sourceVersion;
    const migratedToPdf20 = this.migratedToPdf20;
    const limits = this.loadLimits;
    const encryption: EncryptOptions = {
      userPassword: encrypt.userPassword,
      ownerPassword: encrypt.ownerPassword,
      algorithm: encrypt.algorithm,
      permissions: encrypt.permissions,
      encryptMetadata: encrypt.encryptMetadata,
    };
    let base: Uint8Array;
    {
      const { objects, trailer } = structuredClone(before);
      const draft = new Document(objects, trailer, limits);
      draft.sourceVersion = sourceVersion;
      draft.migratedToPdf20 = migratedToPdf20;
      draft.formEnforceRules = this.formEnforceRules;
      for (const font of this.embeddedFonts) draft.embeddedFonts.push(font);
      base = draft.Save({ encrypt: encryption });
    }
    const staged = Document.Open(base, { password: encryption.userPassword ?? '', limits });
    staged.formEnforceRules = this.formEnforceRules;
    await staged.signCore(signer, opts, certify);

    if (this.signBaseAvailable() || this.signedInSession || this.loadLimits !== limits
      || this.sourceVersion !== sourceVersion || this.migratedToPdf20 !== migratedToPdf20
      || !equalPdfObjects(this.trailer, before.trailer) || this.objects.size !== before.objects.size
      || [...before.objects].some(([num, value]) => !equalPdfObjects(value, this.objects.get(num))))
      throw new UnsupportedFeatureError('the document changed during signing: retry with the current document');

    // Install only the exact authenticated, filled byte image. The base writer
    // compacts object numbers, so the live model must adopt the reopened graph.
    const signed = staged.signBase();
    const sealed = staged.reopen(signed);
    this.#decodeBudget = sealed.decodeBudget;
    this.objects.clear();
    for (const [num, value] of sealed.objects) this.install(num, value);
    this.trailer.clear();
    for (const [key, value] of sealed.trailer) this.trailer.set(key, value);
    this.Pages.length = 0;
    for (const page of sealed.Pages) this.Pages.push(new Page(this, page.Dict, page.Number));
    this.pageObjNums = sealed.pageObjNums;
    this.pageGenerations = sealed.pageGenerations;
    this.rootPagesNum = sealed.rootPagesNum;
    for (const font of this.embeddedFonts) {
      font.objNum = undefined;
      font.verticalObjNum = undefined;
    }
    this.#openCredentials = sealed.#openCredentials;
    this.#authentication = sealed.#authentication;
    this.preservedEncryptor = sealed.preservedEncryptor;
    this.sourceVersion = sealed.sourceVersion;
    this.permissions = sealed.permissions;
    this.revisions = sealed.revisions;
    this.originalSource = signed;
    this.storeSignedBytes(signed);
    this.migratedToPdf20 = false;
    this.modified = false;
  }

  /** Embed long-term-validation (LTV) data in a `/DSS` (PAdES-B-LT): for each
   *  existing signature, store its certificate chain plus the OCSP/CRL bytes
   *  returned by the `opts.getOCSP`/`opts.getCRL` callbacks, indexed by a `/VRI`
   *  entry, and append the store as an incremental update (existing signatures
   *  and document encryption preserved). The result is returned by the next
   *  {@link Save}.
   *
   *  The document must already be signed. The stored layout is checked under
   *  the document's load limits before appending. After a full signing rewrite,
   *  save and reopen first. {@link VerifySignatures} uses embedded revocation
   *  data by default. An explicit `offline` map replaces that source. */
  async AddValidationData(opts: ValidationDataOptions = {}): Promise<void> {
    this.assertNotRecovered('add validation data to');
    this.requireSavedPdf20Migration('AddValidationData');
    const stored = this.storedByteImage();
    if (!stored)
      throw new UnsupportedFeatureError('AddValidationData requires a signed document');
    const version = this.#writeVersion;
    const base = await this.preflightAppend(stored, 'add validation data');
    const src = base.stored;
    const sigs = src.Signatures.filter((s) => s.isSigned);
    if (sigs.length === 0)
      throw new UnsupportedFeatureError('AddValidationData: the document has no signatures');

    // Gather per-signature validation data (chain + fetched OCSP/CRL).
    const entries: DssEntry[] = [];
    for (const sig of sigs) {
      if (!sig.contents) continue;
      const cms = sig.cmsLength !== undefined ? sig.contents.subarray(0, sig.cmsLength) : sig.contents;
      const parsed = parseSignedData(cms);
      const signer = parsed.signerCertificate;
      if (!signer) throw new PdfParseError('AddValidationData: CMS SignerIdentifier has no unique certificate match');
      const issuer = findIssuer(signer, parsed.certificates);
      const certs = dedupBlobs([signer, ...parsed.certificates, ...(opts.extraCerts ?? [])]);
      const ocsps: Uint8Array[] = [];
      const crls: Uint8Array[] = [];
      if (opts.getOCSP) { const o = await opts.getOCSP(signer, issuer); if (o) ocsps.push(o); }
      if (opts.getCRL) { const c = await opts.getCRL(signer, issuer); if (c) crls.push(c); }
      entries.push({ vriKey: vriKey(sig.contents), certs, ocsps, crls });
    }

    // Build the /DSS object graph, point the catalog at it, and append.
    this.requireCurrentWrite(version);
    this.checkAppendTrailer(base.xref, 'add validation data');
    const catalog = this.catalog();
    const catRef = this.trailer.get('Root');
    const before = new Set(this.objects.keys());
    const dssRef = buildDss(this, entries);
    catalog.set('DSS', dssRef);
    const collected = new Map<number, PdfObject>();
    for (const k of this.objects.keys()) if (!before.has(k)) collected.set(k, this.objects.get(k) ?? null);
    if (isRef(catRef)) collected.set(catRef.num, catalog);

    this.storeSignedBytes(appendIncrementalUpdate(base, {
      objects: collected,
      encryptor: src.preservedEncryptor,
    }));
  }

  /** Append an RFC 3161 document timestamp to an existing PDF with pages.
   *  A matching `fieldName` fills an eligible empty signature field in place.
   *  An ineligible match throws. An unmatched name creates an invisible
   *  widget on page one. Verify the prepared widget is in the page's
   *  /Annots, since a surviving /P alone can pass lookup. The provider
   *  receives a DER request for the digest of the covered byte ranges.
   *  Obtain the result with {@link Save} or {@link WriteTo}. Reopen and
   *  confirm the named field owns the saved page widget. A direct AcroForm
   *  with direct Fields can lose a new field (d2ez). Check the token
   *  with {@link VerifyDocumentTimestamps} and the structural PAdES level
   *  of approval or certification signatures with {@link VerifySignatures}.
   *  Keep the last successful bytes. If the provider throws or the token
   *  exceeds the reservation, reopen those bytes before retrying. Saving
   *  the failed instance can lose an earlier signed revision (milo). */
  async AddDocumentTimestamp(tsa: TimestampProvider, opts: DocumentTimestampOptions = {}): Promise<void> {
    this.assertNotRecovered('timestamp');
    this.requireSavedPdf20Migration('AddDocumentTimestamp');
    if (!this.signBaseAvailable())
      throw new UnsupportedFeatureError('AddDocumentTimestamp requires an existing document to append to');
    if (this.Pages.length === 0)
      throw new UnsupportedFeatureError('cannot timestamp a document with no pages');

    const hashAlg: DigestAlgorithm = opts.digest ?? 'sha256';
    const placeholderBytes = opts.placeholderBytes ?? 16384;

    // A fieldName naming a prepared, unsigned signature field is FILLED rather
    // than duplicated (puep.5) — the same lookup and refusals Sign applies,
    // decided before anything is allocated. A field prepared with a seed value
    // or a lock was prepared for a SIGNATURE: a document timestamp has no
    // signer, no /Reference and always the ETSI.RFC3161 subfilter, so it can
    // honour neither, and filling it anyway would ignore constraints the
    // document states.
    const target = this.signTarget({ fieldName: opts.fieldName });
    if (target !== undefined && (target.field.has('SV') || target.field.has('Lock')))
      throw new UnsupportedFeatureError(
        `signature field '${opts.fieldName}' is prepared for a signature with constraints `
        + '(/SV or /Lock); a document timestamp cannot honour them');

    const version = this.#writeVersion;
    const base = await this.preflightSignatureAppend('timestamp');
    this.requireCurrentWrite(version);
    this.finalizeEmbeddedFonts();

    // Build the /DocTimeStamp value dict, then fill the prepared field or wire
    // a new invisible widget into the AcroForm and the first page's /Annots.
    const dtsDict = buildDocTimeStampDict();
    const dtsRef = this.allocObject(dtsDict);
    let touched: Set<number>;
    if (target !== undefined) {
      touched = this.fillFieldValue(target, dtsRef);
    } else {
      touched = new Set<number>();
      const fieldName = opts.fieldName ?? `Timestamp${this.nextDocTimestampIndex()}`;
      const widget: PdfDict = new Map<string, PdfObject>([
        ['Type', name('Annot')],
        ['Subtype', name('Widget')],
        ['FT', name('Sig')],
        ['T', pdfString(fieldName)],
        ['Rect', [0, 0, 0, 0]],
        ['F', 132],
        ['V', dtsRef],
        ['P', ref(this.pageObjNums[0])],
      ]);
      this.attachSigWidget(widget, 0, touched);
    }

    // Serialize with a /Contents placeholder + /ByteRange, then digest the range,
    // request a token, and drop the token in.
    const layout = appendSignatureUpdate(base, {
      sigObjNum: dtsRef.num,
      sigDict: dtsDict,
      objects: this.collectObjects(touched),
      placeholderBytes,
      encryptor: base.encryptor,
    });
    const imprint = digestByteRange(layout.bytes, layout.byteRange, hashAlg);
    const request = buildTimeStampRequest(imprint, hashAlg);
    const token = extractTimeStampToken(await tsa(request));
    fillSignature(layout.bytes, layout, token);
    this.storeSignedBytes(layout.bytes);
  }

  /** Whether `doc`'s catalog carries a DocMDP certification (`/Perms /DocMDP`). */
  private static permsHasDocMdp(doc: Document): boolean {
    const perms = doc.resolve(doc.catalog().get('Perms'));
    return isDict(perms) && (perms as PdfDict).has('DocMDP');
  }

  /** Inspect catalog /Perms without changing it. For signed input, open
   *  the saved bytes first. Review both `allowed` and `requiresApproval`
   *  before calling {@link RemoveUsageRights}. */
  async PreviewUsageRightsRemoval(): Promise<UsageRightsReport> {
    return this.usageRightsRemoval(false, false);
  }

  /** Remove only /UR and /UR3. Preserve other entries and aliases of /Perms.
   *  No matching keys gives `removed: false`. Signed edits require
   *  `allowSignedChanges: true` and a successful preflight, otherwise
   *  {@link UnsupportedFeatureError} is thrown. Save incrementally and
   *  reopen to verify the result. Earlier revisions retain the old rights. */
  async RemoveUsageRights(options: { allowSignedChanges?: boolean } = {}): Promise<UsageRightsReport> {
    return this.usageRightsRemoval(true, options.allowSignedChanges === true);
  }

  private async usageRightsRemoval(apply: boolean, approved: boolean): Promise<UsageRightsReport> {
    const plan = planUsageRights(this);
    const report: UsageRightsReport = {
      keys: plan.keys, removed: false, requiresApproval: false, allowed: true,
      revisions: this.Revisions.map(r => ({ ...r })), before: [], timestampsBefore: [], invalidatedSignatures: [],
    };
    if (!plan.keys.length) return report;
    if (this.signedInSession || this.sourceBindsSignature || this.signatureFields().some(hasSignatureData)) {
      report.requiresApproval = true;
      report.allowed = false;
      return this.checkedSignatureEdit(report, apply, approved);
    }
    // A certification may still be reachable after its field was removed.
    const mdp = this.resolve(plan.remaining?.get('DocMDP'));
    if (isDict(mdp) && (mdp.has('ByteRange') || mdp.has('Contents'))) {
      report.allowed = false;
      report.reason = 'DocMDP certification prevents usage rights removal';
      if (apply) throw new UnsupportedFeatureError(report.reason);
    } else if (apply) {
      applyUsageRights(this, plan);
      report.removed = true;
    }
    return report;
  }

  /** Simulate {@link ClearSignature} on a private incremental revision of
   *  a freshly opened PDF. A policy refusal returns `allowed: false` and
   *  a reason. The preview uses default signature and timestamp checks. */
  async PreviewSignatureEdit(options: SignatureEditOptions): Promise<SignatureEditReport> {
    return this.signatureEdit(options, false);
  }

  /** Recheck and clear a signed approval in the current form. Set `keepField`
   *  explicitly to retain a reusable widget or remove the field and widgets.
   *  A refused edit throws {@link UnsupportedFeatureError}. Save incrementally
   *  and reopen before signing again. Earlier revisions retain the signature. */
  async ClearSignature(options: SignatureEditOptions): Promise<SignatureEditReport> {
    return this.signatureEdit(options, true);
  }

  private async signatureEdit(options: SignatureEditOptions, apply: boolean): Promise<SignatureEditReport> {
    const { fieldName, keepField } = options;
    if (typeof fieldName !== 'string' || !fieldName.length || typeof keepField !== 'boolean')
      throw new TypeError('Signature edits require a fieldName and an explicit keepField boolean');
    const report: SignatureEditReport = {
      fieldName, keepField, allowed: false, historyRetained: true, revisions: this.Revisions.map(r => ({ ...r })),
      before: [], timestampsBefore: [], invalidatedSignatures: [],
    };
    return this.checkedSignatureEdit(report, apply, true);
  }

  private async checkedSignatureEdit<T extends SignatureEditReport | UsageRightsReport>(
    report: T, apply: boolean, approved: boolean,
  ): Promise<T> {
    const version = this.#writeVersion;
    const source = this.storedByteImage();
    if (!source || this.signedInSession || this.modified || this.recovery || this.historyRemoval) {
      report.reason = 'Save and reopen a signed PDF without unsaved changes before editing signatures';
    } else {
      const bytes = Uint8Array.from(source);
      const baseline = await this.reopenForOperation(bytes);
      const unchanged = () => {
        if (version !== this.#writeVersion || !equalPdfObjects(this.trailer, baseline.trailer)
          || Buffer.compare(source, bytes) !== 0) return false;
        const delta = diffObjects(baseline.objects, this.objects);
        return !delta.added.size && !delta.replaced.size && !delta.freed.size;
      };
      if (!unchanged()) report.reason = 'Cannot edit signatures with unsaved changes';
      else {
        const draft = await this.reopenForOperation(bytes);
        await previewSignatureEdit(draft, bytes, report, data => this.reopenForOperation(data));
        if (!unchanged()) {
          report.allowed = false;
          report.reason = 'Document changed during signature edit preview';
        }
      }
    }
    if (apply) {
      if (!report.allowed) throw new UnsupportedFeatureError(report.reason!);
      if ('fieldName' in report) detachSignature(this, report);
      else {
        if (!approved) throw new UnsupportedFeatureError('Removing usage rights on signed input requires allowSignedChanges: true');
        applyUsageRights(this);
        report.removed = true;
      }
    }
    return report;
  }

  /** Verify approval and certification signatures in the opened or newly signed
   *  bytes. Returns one {@link SignatureReport} per field with signature data.
   *  The historical `adbe.x509.rsa_sha1` and `adbe.pkcs7.sha1` formats are
   *  verification-only. Both report the PDF digest as sha1 and omit
   *  padesLevel. Check integrity alongside signature for encapsulated
   *  digests. Evidence comes from the confirmed signed revision, even when
   *  a later update replaces a field. Each report identifies byte-range
   *  integrity, signature validity, certificate trust and revocation separately.
   *  Encrypted revision reads reuse the opening credential and load limits.
   *  Unsaved edits are outside the stored bytes checked here. Reopen saved
   *  output to check coverage of the latest revision. An append can preserve
   *  a valid historical signature while coversWholeFile becomes false.
   *  Reports include structural findings and later revisions. Supply
   *  `trustAnchors` or `hostTrust` for path validation. A trusted path
   *  identifies the anchor source in `trustSource`. Configured anchors
   *  take precedence over host roots. Neither option enables
   *  network discovery. `revocation` describes the signer even
   *  when `revocationChecks` includes intermediates. Use `revocationPolicy`
   *  for a separate coverage verdict and `mergeRevocationEvidence` to
   *  evaluate CMS archives alongside DSS, offline and callback evidence.
   *  Endpoint discovery requires explicit opt-in and covers only signers.
   *  Each report includes structural checks. Only the greatest usable signed
   *  extent can receive `unsignedContent`, and both signature and integrity
   *  must verify. Enable `shadowAnalysis` for a separate appearance comparison
   *  per eligible signature. Use VerifyDocumentTimestamps for standalone tokens. */
  async VerifySignatures(opts: VerifyOptions = {}): Promise<SignatureReport[]> {
    const stored = this.storedByteImage();
    if (!stored) return [];
    // Capture authorization before any asynchronous work or provider callback.
    const { hostTrust, revocationDiscovery: policy, checkIntermediates } = opts;
    const revocationPolicy = resolveRevocationPolicy(opts.revocationPolicy);
    const mergeEvidence = opts.mergeRevocationEvidence === true;
    const trustAnchors = opts.trustAnchors?.map(cert => Uint8Array.from(cert));
    const discovery = policy && { ...policy, allowedOrigins: [...policy.allowedOrigins] };
    const evaluationTime = opts.at ? new Date(opts.at) : undefined;
    const bytes = this.snapshotForAuthentication(stored);
    // Re-parse the stored bytes for the /ByteRange and /Contents as written.
    const src = await this.reopenForOperation(bytes);
    const signed = src.Signatures.filter(hasSignatureData);
    // Keep host material separate from embedded evidence when determining
    // whether the document contains long-term validation data.
    const dssCerts = readDssCerts(src);
    const host = signed.length && hostTrust ? await hostTrust() : undefined;
    const hostRoots = host?.roots.map(cert => Uint8Array.from(cert));
    const extraCerts = [...dssCerts, ...(host?.intermediates ?? []).map(cert => Uint8Array.from(cert))];
    const chain = { trustAnchors, hostRoots, at: evaluationTime, extraCerts };
    const checkStructure = src.signatureStructure(bytes);
    const verified: ReturnType<typeof verifySignature>[] = [];
    for (const field of signed) {
      const { findings, signedField } = await checkStructure(field);
      let evidenceField = field;
      if (isLegacyAdobeSignature(signedField?.subFilter) || isLegacyAdobeSignature(field.subFilter)) {
        // Resolve indirect /Cert and /SubFilter in the revision the signer
        // covered. Coverage and later changes still describe the file open now.
        evidenceField = signedField
          ? { ...signedField, coversWholeFile: field.coversWholeFile }
          : { ...field, contents: undefined, certificates: undefined };
      }
      const result = verifySignature(bytes, evidenceField, chain, src.loadLimits);
      result.report.structureFindings = findings;
      verified.push(result);
    }
    const reports = verified.map(v => v.report);
    const openSignedRevision = (end: number) => src.reopenForOperation(bytes.subarray(0, end));
    await attachUnsignedContentSummary(src, signed, reports, bytes.length, openSignedRevision);
    if (opts.shadowAnalysis) {
      for (let i = 0; i < reports.length; i++) {
        const report = reports[i];
        const end = signatureRevisionEnd(signed[i].byteRange, bytes.length);
        if (report.integrity !== 'valid' || report.signature !== 'valid' || end === undefined) continue;
        const boundary = findSignedRevision(src.Revisions, bytes, end);
        if (!boundary) continue;
        if (boundary === src.Revisions.at(-1)) {
          report.shadowAnalysis = { findings: [], skippedPages: [] };
          continue;
        }
        let revision: Document;
        try { revision = await openSignedRevision(end); }
        catch (caught) {
          rethrowLimit(caught);
          continue;
        }
        if (revision.Revisions.at(-1)?.xrefOffset === boundary.xrefOffset)
          report.shadowAnalysis = compareShadowPages(revision, src);
      }
    }
    // Fetchers receive revOpts as their receiver. Keep the captured policy
    // and method order private across callbacks and concurrent signatures.
    const methods: RevocationEvidence['method'][] = revocationPolicy && revocationPolicy.method !== 'either'
      ? [revocationPolicy.method] : ['ocsp', 'crl'];
    // The default field map keeps its original VRI precedence. Merged mode
    // collects all streams before starting asynchronous evidence callbacks.
    const dssMaterial = mergeEvidence ? undefined : readDssMaterial(src);
    const mergedDss = mergeEvidence ? readDssEvidence(src, signed, methods) : undefined;
    const offline = opts.offline ?? dssMaterial;
    const revOpts: VerifyOptions = {
      ...opts, trustAnchors, offline, revocationPolicy: revocationPolicy && { ...revocationPolicy },
      checkIntermediates: revocationPolicy?.coverage === 'complete' || checkIntermediates,
    };
    const issuers = [...extraCerts, ...(hostRoots ?? [])];
    const checks = await Promise.all(verified.map(({ report, evidence }, i) =>
      checkSignatureRevocation(report, evidence, { ...revOpts }, issuers, evaluationTime,
        opts.offline ? 'offline' : 'dss', methods, mergedDss?.[i].inputs)));
    if (discovery) {
      const eligible = checks.flatMap((check, i) => {
        const report = reports[i];
        if (!check?.issuer || report.integrity !== 'valid' || report.signature !== 'valid'
          || check.status === 'good' || check.status === 'revoked') return [];
        return [{ report, check }];
      });
      await discoverRevocations(eligible.map(({ check }) => check), discovery, evaluationTime, methods, mergeEvidence);
      for (const { report, check } of eligible) report.revocation = check.status;
    }
    if (revocationPolicy) {
      for (const report of reports) report.revocationPolicy = evaluateRevocationPolicy(report, revocationPolicy);
    }
    // PAdES baseline level (structural presence): B-B → B-T → B-LT → B-LTA.
    const docTsValid = src.DocumentTimestamps
      .filter((t) => t.isSigned)
      .some((t) => verifyDocumentTimestamp(bytes, t, src.loadLimits).timestamp.valid);
    reports.forEach((report, i) => {
      if (isLegacyAdobeSignature(report.subFilter)) return;
      const hasT = report.timestamp?.valid === true || docTsValid;
      const hasLT = mergedDss?.[i].present || dssMaterial?.has(report.name) || dssCerts.length > 0;
      const hasA = docTsValid;
      report.padesLevel = hasLT && hasA ? 'B-LTA' : hasLT ? 'B-LT' : hasT ? 'B-T' : 'B-B';
    });
    // DocMDP enforcement (V4): when the document is certified, evaluate the
    // changes appended after the certification signature against its level.
    await Document.applyDocMdp(src, bytes, signed, reports);
    // An APPROVAL signature whose lock sets a level (/Lock /P, PDF 2.0) is
    // judged against that level exactly as a certification is (puep.7).
    await Document.applyApprovalLockLevel(src, bytes, signed, reports);
    // Field locks (puep.4): a signature carrying a FieldMDP transform freezes
    // the fields its lock names; report a later change to any of them.
    await Document.applyFieldMdp(src, bytes, signed, reports);
    return reports;
  }

  private signatureStructure(bytes: Uint8Array) {
    return signatureStructureCheck(bytes, this.revisions, async (end, name, xrefOffset) => {
      const prior = await this.reopenForOperation(bytes.subarray(0, end));
      if (prior.recovery || prior.Revisions.at(-1)?.xrefOffset !== xrefOffset)
        throw new PdfParseError('could not open the signed revision at its cross-reference section');
      const field = prior.Form.Get(name);
      return field?.Type === 'signature' ? prior.readSignatureField(field) : undefined;
    });
  }

  private async verificationRevision(bytes: Uint8Array, end: number): Promise<Document | undefined> {
    if (end === bytes.length) return this;
    try {
      return await this.reopenForOperation(bytes.subarray(0, end));
    } catch (caught) { rethrowLimit(caught);
      return undefined;
    }
  }

  /** Set the `docMDP` verdict of each APPROVAL signature whose lock sets a
   *  level (`/Lock /P`, `puep.7`), through the same classifier a certification
   *  uses. The level comes from what the SIGNER signed — the FieldMDP
   *  `/TransformParams /P` — else from the field's `/Lock /P` AS IT WAS in the
   *  signed revision, never the current field: a lock rewritten afterwards must
   *  not loosen anything, the rule `applyFieldMdp` already follows. pyHanko reads
   *  the current field here; this is the one place the two differ. */
  private static async applyApprovalLockLevel(
    src: Document, bytes: Uint8Array, signed: SignatureField[], reports: SignatureReport[],
  ): Promise<void> {
    for (let i = 0; i < signed.length; i++) {
      const sig = signed[i];
      const report = reports[i];
      const signedEnd = signatureRevisionEnd(sig.byteRange, bytes.length);
      if (report.docMDP !== 'n/a' || signedEnd === undefined) continue;
      const prevDoc = await src.verificationRevision(bytes, signedEnd);
      if (!prevDoc) continue;
      const carried = readFieldMdpLock(sig.valueDict, (o) => src.resolve(o ?? null))?.permissions;
      const fieldThen = prevDoc.Form.Get(sig.name);
      const level = carried
        ?? (fieldThen === undefined ? undefined
          : readLockLevel((o) => prevDoc.resolve(o ?? null), fieldThen.Dict.get('Lock')));
      if (level === undefined) continue;
      if (signedEnd === bytes.length) { report.docMDP = 'ok'; continue; }
      const view = (d: Document): DocMdpDoc => ({ getObject: (n) => d.getObject(n), resolve: (o) => d.resolve(o ?? null) });
      const rootRef = src.trailer.get('Root');
      const acroRef = src.catalog().get('AcroForm');
      const env: DocMdpEnv = {
        prev: view(prevDoc), cur: view(src),
        catalogNum: isRef(rootRef) ? rootRef.num : -1,
        acroFormNum: isRef(acroRef) ? acroRef.num : undefined,
      };
      report.docMDP = docMdpVerdict(lockLevelP(level), report.modifications, env);
    }
  }

  /** Set each FieldMDP-carrying signature's `fieldMDP` verdict. A locked field
   *  counts as changed when, after that signature's revision, its field dict or
   *  one of its widgets was modified, it was newly added, or it disappeared from
   *  the field tree. Filling an UNSIGNED signature field — or adding a new one —
   *  is exempt: a lock must not forbid the signatures that follow it.
   *
   *  Field identity comes from {@link Form}, the one owner of the tree walk; an
   *  identity map from dict to object number joins it to the change list. */
  private static async applyFieldMdp(
    src: Document, bytes: Uint8Array, signed: SignatureField[], reports: SignatureReport[],
  ): Promise<void> {
    let numOf: Map<PdfObject, number> | undefined;
    for (let i = 0; i < signed.length; i++) {
      const sig = signed[i];
      const lock = readFieldMdpLock(sig.valueDict, (o) => src.resolve(o ?? null));
      if (lock === undefined) continue;
      const report = reports[i];
      const signedEnd = signatureRevisionEnd(sig.byteRange, bytes.length);
      if (signedEnd === undefined) continue;
      if (signedEnd === bytes.length) {
        report.fieldMDP = 'ok'; report.lockedFieldsChanged = []; continue;
      }
      const prior = await src.verificationRevision(bytes, signedEnd);
      if (!prior) continue;

      numOf ??= new Map([...src.objects].map(([n, o]) => [o, n] as [PdfObject, number]));
      const prev = prior.Form;
      const touched = new Set(report.modifications.map((m) => m.object));
      const changed = new Set<string>();
      const curNames = new Set<string>();
      for (const f of src.Form.Fields) {
        curNames.add(f.FullName);
        const before = prev.Get(f.FullName);
        // Signing an unsigned (or brand-new) signature field is the next
        // signature, not an edit to a frozen one.
        if (f.Type === 'signature' && (before === undefined || !before.Dict.has('V'))) continue;
        const nums = [f.Dict, ...f.Widgets].map((d) => numOf!.get(d));
        if (before === undefined || nums.some((n) => n !== undefined && touched.has(n))) changed.add(f.FullName);
      }
      for (const f of prev.Fields) if (!curNames.has(f.FullName)) changed.add(f.FullName);
      const locked = [...changed].filter((n) => isLocked(lock, n)).sort();
      report.fieldMDP = locked.length > 0 ? 'violated' : 'ok';
      report.lockedFieldsChanged = locked;
    }
  }

  /** Verify every document timestamp (`/DocTimeStamp`) in the document: check
   *  each token's message-imprint binding to the `/ByteRange` and the TSA's CMS
   *  signature. Returns one {@link DocumentTimestampReport} per timestamp
   *  carrying signature data. Inspect coverage, later changes and structural
   *  findings separately from the token verdict. */
  async VerifyDocumentTimestamps(): Promise<DocumentTimestampReport[]> {
    const stored = this.storedByteImage();
    if (!stored) return [];
    const bytes = this.snapshotForAuthentication(stored);
    const src = await this.reopenForOperation(bytes);
    const checkStructure = src.signatureStructure(bytes);
    const reports: DocumentTimestampReport[] = [];
    for (const t of src.DocumentTimestamps.filter(hasSignatureData)) {
      const report = verifyDocumentTimestamp(bytes, t, src.loadLimits);
      report.structureFindings = (await checkStructure(t)).findings;
      reports.push(report);
    }
    return reports;
  }

  /** Set the certification signature's `docMDP` verdict (V4). Finds the field
   *  pointed at by catalog `/Perms /DocMDP`, reads its permitted level, and
   *  classifies the objects changed after the certified revision; non-cert
   *  signatures keep `n/a`. */
  private static async applyDocMdp(
    src: Document, bytes: Uint8Array, signed: SignatureField[], reports: SignatureReport[],
  ): Promise<void> {
    const perms = src.resolve(src.catalog().get('Perms'));
    if (!isDict(perms)) return;
    const certDict = src.resolve(perms.get('DocMDP'));
    if (!isDict(certDict)) return;
    const idx = signed.findIndex((s) => s.valueDict === certDict);
    if (idx < 0) return;
    const level = readDocMdpLevel(certDict, (o) => src.resolve(o));
    if (level === undefined) return;

    const sig = signed[idx];
    // Nothing appended after the certified revision → trivially within the level.
    const signedEnd = signatureRevisionEnd(sig.byteRange, bytes.length);
    if (signedEnd === undefined) return;
    if (signedEnd === bytes.length) { reports[idx].docMDP = 'ok'; return; }

    const prevDoc = await src.verificationRevision(bytes, signedEnd);
    if (!prevDoc) return;
    const view = (d: Document): DocMdpDoc => ({ getObject: (n) => d.getObject(n), resolve: (o) => d.resolve(o ?? null) });
    const rootRef = src.trailer.get('Root');
    const acroRef = src.catalog().get('AcroForm');
    const env: DocMdpEnv = {
      prev: view(prevDoc), cur: view(src),
      catalogNum: isRef(rootRef) ? rootRef.num : -1,
      acroFormNum: isRef(acroRef) ? acroRef.num : undefined,
    };
    reports[idx].docMDP = docMdpVerdict(level, reports[idx].modifications, env);
  }

  /** Choose the write path: incremental append when an opened, unmodified (or
   *  already-signed) base byte image exists; full rewrite otherwise. */
  private choosePath(hasSignature: boolean): boolean {
    if (hasSignature) {
      if (!this.signBaseAvailable())
        throw new UnsupportedFeatureError('cannot add a signature: no base byte image to append to');
      return true;
    }
    return this.signBaseAvailable() && !this.modified && !this.historyRemoval;
  }

  /** Incremental signature writers need the standalone layout and object numbers. */
  private requireSavedPdf20Migration(operation: string): void {
    if (this.migratedToPdf20)
      throw new UnsupportedFeatureError(`${operation}: save and reopen the converted PDF before signing or appending validation data`);
  }

  private signBaseAvailable(): boolean {
    return this.pendingSignedBytes !== undefined || this.originalSource !== undefined;
  }

  private storedByteImage(): Uint8Array | undefined {
    return this.pendingSignedBytes ?? (this.originalSource && sourceImage(this.originalSource));
  }

  /** The byte image an incremental update appends to (a prior signature's output,
   *  else the opened bytes). */
  private signBase(): Uint8Array {
    const base = this.storedByteImage();
    if (!base) throw new UnsupportedFeatureError('cannot append: no base byte image');
    return base;
  }

  private storeSignedBytes(bytes: Uint8Array, needsReopen = false): void {
    this.#writeVersion++;
    this.pendingSignedBytes = bytes;
    this.pendingLayoutNeedsReopen = needsReopen;
    this.signedInSession = true;
  }

  /** Validate and authenticate the exact byte image the writer will append to.
   *  Capture it before allocating fields, which invalidates pending bytes. */
  private async preflightSignatureAppend(operation: 'sign' | 'timestamp'): Promise<AppendBase & { encryptor?: Encryptor }> {
    const { bytes, xref, stored } = await this.preflightAppend(this.signBase(), operation);
    return { bytes, xref, encryptor: stored.preservedEncryptor };
  }

  private async preflightAppend(source: Uint8Array, operation: AppendOperation): Promise<CheckedAppendBase> {
    const layout = this.readAppendLayout(source, operation);
    const stored = await this.reopenForOperation(layout.bytes, layout);
    return this.checkedAppendBase(layout, stored, operation);
  }

  /** Read the layout once. Its xref stream decode shares the baseline's budget. */
  private readAppendLayout(source: Uint8Array, operation: AppendOperation): AppendBase & OpenLayout {
    if (this.historyRemoval && !this.pendingSignedBytes)
      throw new UnsupportedFeatureError(`cannot ${operation} incrementally after ${this.historyRemoval}: save and reopen the standalone PDF first`);
    if (operation !== 'save' && this.pendingLayoutNeedsReopen)
      throw new UnsupportedFeatureError(`cannot ${operation} incrementally after a signing rewrite: save and reopen the signed PDF first`);
    const bytes = this.snapshotForAuthentication(source);
    const limits = this.loadLimits;
    limits.enforce('maxFileBytes', bytes.length, 'incremental append base');
    const budget = new DecodeBudget(limits);
    const xref = readXref(bytes, limits, budget);
    this.checkAppendTrailer(xref, operation);
    return { bytes, xref, budget };
  }

  private checkAppendTrailer(xref: XrefResult, operation: AppendOperation): void {
    const root = xref.trailer.get('Root');
    const liveRoot = this.trailer.get('Root');
    if (operation === 'save') {
      if (!isRef(liveRoot) && !isRef(root))
        throw new PdfParseError('cannot append: original /Root is not an indirect reference');
    } else {
      if (!isRef(root) || !equalPdfObjects(root, liveRoot))
        throw new UnsupportedFeatureError(`cannot ${operation} incrementally: stored /Root must match the live indirect catalog`);
      const entry = xref.entries.get(root.num);
      if (!entry || entry.type === 'free' || (entry.type === 'offset' ? entry.gen : 0) !== root.gen)
        throw new UnsupportedFeatureError(`cannot ${operation} incrementally: stored /Root has no matching cross-reference entry`);
    }
    const encryption = xref.trailer.get('Encrypt');
    if (!equalPdfObjects(encryption, this.trailer.get('Encrypt'))
      || (encryption !== undefined && !isRef(encryption)))
      throw new UnsupportedFeatureError(`cannot ${operation} incrementally: stored encryption layout disagrees with the live trailer`);
  }

  private checkedAppendBase({ bytes, xref }: AppendBase, stored: Document, operation: AppendOperation): CheckedAppendBase {
    stored.assertNotRecovered(operation === 'add validation data' ? 'add validation data to' : operation);
    stored.preservedEncryptor?.assertWritable?.();
    if (xref.trailer.has('Encrypt') !== (stored.preservedEncryptor !== undefined))
      throw new UnsupportedFeatureError(`cannot ${operation} incrementally: unable to preserve the stored encryption`);
    return { bytes, xref, stored };
  }

  /** Snapshot the live values of `nums` for an incremental update's delta. */
  private collectObjects(nums: Set<number>): Map<number, PdfObject> {
    const out = new Map<number, PdfObject>();
    for (const n of nums) out.set(n, this.objects.get(n) ?? null);
    return out;
  }

  /** Allocate `widget`, attach it to page `pageIndex`'s `/Annots`, and ensure an
   *  `/AcroForm` carrying it as a field with the signature flags. Records every
   *  touched object number in `touched`; returns the widget's ref. Shared by
   *  {@link installSignatureField} and {@link AddDocumentTimestamp}.
   *
   *  This appends a root field. Filling an existing field bypasses this
   *  allocation and preserves its page and rectangle.
   *  The bootstrap itself is the same one field creation uses. What is signing-
   *  specific is only the delta bookkeeping — which the shared helpers take as
   *  an optional `touched` set — and `/SigFlags`. */
  private attachSigWidget(widget: PdfDict, pageIndex: number, touched: Set<number>): PdfRef {
    const page = this.Pages[pageIndex];
    if (!page) throw new UnsupportedFeatureError(`cannot attach signature widget: no page ${pageIndex}`);

    const widgetRef = this.allocObject(widget);
    touched.add(widgetRef.num);
    attachWidget(this, page, widgetRef, touched);

    const acro = ensureAcroForm(this, touched);
    appendField(this, acro, widgetRef, touched);
    // Signature fields exist (bit 1) and are append-only (bit 2).
    const flags = acro.get('SigFlags');
    acro.set('SigFlags', (typeof flags === 'number' ? flags : 0) | 3);

    return widgetRef;
  }

  private installSignatureField(
    sigRef: PdfRef, opts: SignOptions, certificate: Uint8Array, signingTime: Date,
  ): Set<number> {
    const touched = new Set<number>();
    const pageIndex = opts.appearance ? opts.appearance.page : 0;
    const pageNum = this.pageObjNums[pageIndex];

    const fieldName = opts.fieldName ?? `Signature${this.nextSignatureIndex()}`;
    const widget: PdfDict = new Map<string, PdfObject>([
      ['Type', name('Annot')],
      ['Subtype', name('Widget')],
      ['FT', name('Sig')],
      ['T', pdfString(fieldName)],
      ['Rect', opts.appearance ? [...opts.appearance.rect] : [0, 0, 0, 0]],
      ['F', 132], // Print + LockedContents
      ['V', sigRef],
      ['P', ref(pageNum)],
    ]);

    // Generate the visible appearance (/AP /N), tracking every object it allocates
    // (form stream, font, image) so the incremental-update delta includes them.
    if (opts.appearance) {
      const displayName = signerDisplayName(opts, certificate);
      const text = opts.appearance.text ?? defaultAppearanceText(opts, signingTime, displayName);
      const before = new Set(this.objects.keys());
      const stream = buildSignatureAppearance(this, opts.appearance, text);
      const apRef = this.allocObject(stream);
      widget.set('AP', new Map<string, PdfObject>([['N', apRef]]));
      for (const k of this.objects.keys()) if (!before.has(k)) touched.add(k);
    }

    this.attachSigWidget(widget, pageIndex, touched);
    return touched;
  }

  /** The prepared signature field `opts.fieldName` names, when there is one.
   *
   *  Undefined means "create a new field" — no fieldName, or one no field in the
   *  document carries. A name that IS taken must be an unsigned signature field
   *  with exactly one widget on a page of this document; anything else throws,
   *  since creating a second field under a taken name is the defect this path
   *  exists to prevent. A visible appearance must sit where the prepared widget
   *  already is — moving it silently would redraw a box the preparer placed. */
  private signTarget(opts: SignOptions): SignTarget | undefined {
    if (opts.fieldName === undefined) return undefined;
    const field = this.Form.Get(opts.fieldName);
    if (field === undefined) return undefined;
    if (field.Type !== 'signature')
      throw new TypeError(`field '${opts.fieldName}' is not a signature field (it is ${field.Type})`);
    if (field.Dict.has('V'))
      throw new UnsupportedFeatureError(`signature field '${opts.fieldName}' is already signed`);
    const widgets = field.Widgets;
    if (widgets.length !== 1)
      throw new UnsupportedFeatureError(
        `signature field '${opts.fieldName}' has ${widgets.length} widgets; exactly one is supported`);
    const widget = widgets[0];
    const pageIndex = this.annotationPageIndex(widget);
    if (pageIndex === undefined)
      throw new UnsupportedFeatureError(`signature field '${opts.fieldName}' has no widget on any page`);
    const r = this.resolve(widget.get('Rect'));
    const rect = isArray(r) && r.length === 4 && r.every((x) => typeof x === 'number')
      ? r as number[] : undefined;
    if (opts.appearance) {
      const a = opts.appearance;
      // Compare normalized boxes: a /Rect may name its corners in either order.
      const norm = (q: readonly number[]) => [
        Math.min(q[0], q[2]), Math.min(q[1], q[3]), Math.max(q[0], q[2]), Math.max(q[1], q[3]),
      ];
      const want = rect && norm(rect), got = norm(a.rect);
      const same = want !== undefined && a.page === pageIndex
        && got.every((v, i) => Math.abs(v - want[i]) < 1e-3);
      if (!same)
        throw new RangeError(
          `signature appearance: field '${opts.fieldName}' is prepared at page ${pageIndex} `
          + `[${rect?.join(' ') ?? ''}]; the appearance must match it`);
    }
    const seed = field.Dict.has('SV')
      ? readSeedValue((o) => this.resolve(o), field.Dict.get('SV')!) : undefined;
    const lock = readFieldLock((o) => this.resolve(o ?? null), field.Dict.get('Lock'));
    return {
      field: field.Dict, widget, pageIndex,
      ...(seed === undefined ? {} : { seed }), ...(lock === undefined ? {} : { lock }),
    };
  }

  /** @internal Zero-based page index. A resolved /P takes precedence and
   *  can survive detachment (p8jj). Only the fallback checks /Annots. */
  annotationPageIndex(annotation: PdfDict): number | undefined {
    const p = annotation.get('P');
    if (isRef(p)) {
      const i = this.pageObjNums.indexOf(p.num);
      if (i >= 0) return i;
    }
    for (let i = 0; i < this.Pages.length; i++) {
      const annots = this.resolve(this.Pages[i].Dict.get('Annots'));
      if (isArray(annots) && annots.some((a) => this.resolve(a) === annotation)) return i;
    }
    return undefined;
  }

  /** The object number holding `dict` as a top-level object, by identity. */
  private objNumOf(dict: PdfDict): number | undefined {
    for (const [n, o] of this.objects) if (o === dict) return n;
    return undefined;
  }

  /** Fill a prepared signature field: point its /V at the value dict, draw a
   *  visible appearance into its widget when asked, and raise /SigFlags to
   *  SignaturesExist | AppendOnly. The delta tracks the field, separate
   *  widget, indirect /AcroForm and objects allocated for the appearance.
   *  A direct form can retain stale flags after reopening (d2ez). */
  private fillSignatureField(
    target: SignTarget, sigRef: PdfRef, opts: SignOptions, certificate: Uint8Array, signingTime: Date,
  ): Set<number> {
    const touched = this.fillFieldValue(target, sigRef);
    const { widget } = target;
    if (opts.appearance) {
      const displayName = signerDisplayName(opts, certificate);
      const text = opts.appearance.text ?? defaultAppearanceText(opts, signingTime, displayName);
      const before = new Set(this.objects.keys());
      const stream = buildSignatureAppearance(this, opts.appearance, text);
      const apRef = this.allocObject(stream);
      widget.set('AP', new Map<string, PdfObject>([['N', apRef]]));
      for (const k of this.objects.keys()) if (!before.has(k)) touched.add(k);
    }
    return touched;
  }

  /** The half of filling a prepared field that a signature and a document
   *  timestamp share (`puep.5`): point `/V` at the value dict and raise
   *  `/SigFlags` to SignaturesExist | AppendOnly, recording the field, its
   *  widget (when separate) and indirect `/AcroForm` for the incremental delta. One
   *  helper, so the two fill paths cannot come to disagree about either. */
  private fillFieldValue(target: SignTarget, valueRef: PdfRef): Set<number> {
    const touched = new Set<number>();
    target.field.set('V', valueRef);
    for (const d of [target.field, target.widget]) {
      const n = this.objNumOf(d);
      if (n !== undefined) touched.add(n);
    }
    const acro = ensureAcroForm(this, touched);
    const flags = acro.get('SigFlags');
    acro.set('SigFlags', (typeof flags === 'number' ? flags : 0) | 3);
    return touched;
  }

  /** 1-based index for the next auto-named signature field. */
  private nextSignatureIndex(): number {
    return this.Signatures.length + 1;
  }

  /** Whether the document already carries a signed signature field. */
  private hasExistingSignature(): boolean {
    return this.Signatures.some((s) => s.isSigned);
  }

  private rememberSaveSource(bytes: ByteInput): void {
    this.originalSource = bytes;
    const acro = this.resolve(this.catalog().get('AcroForm'));
    if (!isDict(acro)) return;
    const flags = this.resolve(acro.get('SigFlags'));
    this.sourceBindsSignature = (typeof flags === 'number' && (flags & 2) !== 0)
      || hasSignatureField(this, value => signatureRevisionEnd(this.signatureByteRange(value), bytes.length) !== undefined);
  }

  private signatureByteRange(value: PdfObject): SignatureField['byteRange'] {
    const br = isDict(value) ? this.resolve(value.get('ByteRange')) : undefined;
    return isArray(br) && br.length === 4 && br.every((x) => typeof x === 'number')
      ? br as [number, number, number, number] : undefined;
  }

  /** Approval and certification fields, including empty signature fields.
   *  A historical RSA field can supply signer-first certificates from /Cert.
   *  This inventory describes the live model. After an append reopen the
   *  saved PDF to inspect the populated field and its byte range.
   *  Use {@link VerifySignatures} for verdicts on the stored bytes and
   *  {@link DocumentTimestamps} for standalone timestamps. */
  get Signatures(): SignatureField[] {
    return this.signatureFields().filter((s) => !s.isDocTimeStamp);
  }

  /** Standalone timestamp fields. After appending, reopen the saved bytes
   *  to read the populated byte range and contents (ro2y). For the token
   *  verdict on stored bytes use {@link VerifyDocumentTimestamps}. */
  get DocumentTimestamps(): SignatureField[] {
    return this.signatureFields().filter((s) => s.isDocTimeStamp);
  }

  /** 1-based index for the next auto-named document-timestamp field. */
  private nextDocTimestampIndex(): number {
    return this.DocumentTimestamps.length + 1;
  }

  /** Every signature field in the /AcroForm tree, nested ones included, named
   *  by FULL name. Walks through {@link Form}, the one owner of the tree walk —
   *  a top-level-only loop here missed every field under a dotted name. */
  private signatureFields(): SignatureField[] {
    return this.Form.Fields
      .filter((f) => f.Type === 'signature')
      .map((f) => this.readSignatureField(f));
  }

  private readSignatureField(handle: Field): SignatureField {
    const field = handle.Dict;
    const fieldName = handle.FullName;
    const seedValue = field.has('SV') ? readSeedValue((o) => this.resolve(o), field.get('SV')!) : undefined;
    const lock = readFieldLock((o) => this.resolve(o ?? null), field.get('Lock'));
    const seed = { ...(seedValue === undefined ? {} : { seedValue }), ...(lock === undefined ? {} : { lock }) };
    const value = handle.signatureValue();
    if (!isDict(value)) {
      return { name: fieldName, subFilter: '', isSigned: false, valueDict: new Map(), coversWholeFile: false, isDocTimeStamp: false, ...seed };
    }
    const sf = value.get('SubFilter');
    const legacy = isRef(sf) ? this.resolve(sf) : undefined;
    const subFilter = isName(sf) ? sf.name : isName(legacy) && isLegacyAdobeSignature(legacy.name) ? legacy.name : '';
    const typeObj = value.get('Type');
    const isDocTimeStamp = (isName(typeObj) && typeObj.name === 'DocTimeStamp') || subFilter === 'ETSI.RFC3161';
    const byteRange = this.signatureByteRange(value);
    const contentsObj = value.get('Contents');
    const contents = isString(contentsObj) ? contentsObj.bytes : undefined;
    const rawRsa = subFilter === 'adbe.x509.rsa_sha1';
    const cmsLength = contents && !rawRsa ? derTotalLength(contents) : undefined;
    const coversWholeFile = byteRange !== undefined && byteRange[0] === 0 &&
      this.originalSource !== undefined && byteRange[2] + byteRange[3] === this.originalSource.length;
    return {
      name: fieldName, subFilter, isSigned: contents !== undefined, valueDict: value,
      byteRange, contents, cmsLength, coversWholeFile, isDocTimeStamp, ...seed,
      ...(rawRsa ? { certificates: readSignatureCertificates(this, value) } : {}),
    };
  }

  /** Synchronously publish a PDF using the revision policy of {@link Save}.
   *  An ordinary unencrypted classic full write copies unchanged file ranges
   *  in chunks. Incremental, compressed, linearized, encrypted, stream-filtered
   *  and sealed-signature saves buffer the complete output.
   *  Even an incremental save writes the complete PDF to the destination.
   *  Its prefix comes from the opened input, regardless of the output path.
   *  Flush and close a temporary sibling before renaming it over the resolved
   *  destination. Write, flush and rename failures leave existing bytes intact.
   *  The directory and any existing regular file must be writable. A symbolic
   *  link keeps pointing to the updated target. Other hard links retain the
   *  previous bytes. Use Node file helpers for exclusive creation. */
  WriteTo(fileName: string, options: SaveOptions = {}): void {
    if (this.useIncrementalSave(options) || this.pendingSignedBytes || options.compressed || options.linearized
      || options.streamFilter || options.encrypt || (this.preservedEncryptor && options.encrypt !== false)) {
      writeFileAtomically(fileName, this.Save(options));
      return;
    }
    // A pre-aborted save reports the caller's reason before file access.
    createOperationControl({ signal: options.signal }).checkpoint();
    writeFileAtomically(fileName, sink => {
      const bytes = runOperation('Save', options, context => this.saveSteps(options, context, undefined, sink));
      // Progress callbacks can change the requested output mode during preparation.
      if (bytes) sink.write(bytes);
    });
  }

  getObject(num: number): PdfObject {
    return this.objects.get(num) ?? null;
  }

  /** The root /Pages object number, or throw when /Pages is inline (not indirect). */
  private requireIndirectPagesRoot(): number {
    if (this.rootPagesNum === undefined)
      throw new UnsupportedFeatureError('cannot modify pages: /Pages is not an indirect reference');
    return this.rootPagesNum;
  }

  /** Refs for the current pages in order; throws if any page is an inline leaf. */
  private currentKids(): PdfObject[] {
    const kids = this.pageObjNums.map((num) => {
      if (num === 0)
        throw new UnsupportedFeatureError('cannot modify pages: a page is not an indirect object');
      return ref(num, this.pageGenerations.get(num));
    });
    this.flattenToRoot();
    return kids;
  }

  /** Before an edit re-lists this document's existing pages directly under the
   *  root, copy each page's inherited attributes from the intermediate nodes
   *  between it and the root onto its own dict, and point its `/Parent` at the
   *  root (`dmin.4`). Without it the pages kept `/Parent` naming an
   *  intermediate node that still listed them with its old `/Count` — a tree
   *  `Validate()` fails — and `Reorder`, which repoints `/Parent` itself, lost
   *  the intermediate node's `/MediaBox` outright. The ROOT's own values are
   *  not copied: the page still inherits them from the root. A value the page
   *  states itself is never overwritten. */
  private flattenToRoot(): void {
    const rootNum = this.requireIndirectPagesRoot();
    const root = this.objects.get(rootNum);
    for (const page of this.Pages) {
      const dict = page.Dict;
      let node = this.resolve(dict.get('Parent'));
      const seen = new Set<PdfDict>();
      while (isDict(node) && node !== root && !seen.has(node)) {
        seen.add(node);
        for (const key of INHERITABLE_PAGE_KEYS)
          if (!dict.has(key) && node.has(key)) dict.set(key, node.get(key)!);
        node = this.resolve(node.get('Parent'));
      }
      dict.set('Parent', ref(rootNum));
    }
  }

  private readPageIndex(): PageTree {
    const generations = new Map<number, number>();
    const tree = buildPages(this, r => { if (r.gen) generations.set(r.num, r.gen); });
    this.pageGenerations = generations;
    return tree;
  }

  /** Write Kids/Count into the root /Pages node and rebuild Pages + pageObjNums. */
  private syncPages(kids: PdfObject[]): void {
    this.markModified();
    const rootNum = this.requireIndirectPagesRoot();
    const rootNode = this.objects.get(rootNum);
    const pagesNode: PdfDict = isDict(rootNode) ? rootNode : new Map<string, PdfObject>();
    pagesNode.set('Type', name('Pages'));
    pagesNode.set('Kids', kids);
    pagesNode.set('Count', kids.length);
    this.install(rootNum, pagesNode);
    const tree = this.readPageIndex();
    this.Pages.length = 0;
    for (const page of tree.pages) this.Pages.push(page);
    this.pageObjNums = tree.pageObjNums;
  }

  /** Create a blank page object of `format` (default {@link PageFormat.A4})
   *  parented to rootNum; return its object number. */
  private createBlankPage(rootNum: number, format: PageFormat = PageFormat.A4): number {
    const num = this.maxObjNum() + 1;
    const page: PdfDict = new Map<string, PdfObject>([
      ['Type', name('Page')],
      ['Parent', ref(rootNum)],
      ['MediaBox', format.mediaBox()],
      ['Resources', new Map<string, PdfObject>()],
    ]);
    this.install(num, page);
    return num;
  }

  /** Deep-copy `srcPage` (from `srcDoc`) into this document with fresh object
   *  numbers; return the new page object's number, parented to `rootNum`. */
  private importPage(srcDoc: Document, srcPage: PdfDict, rootNum: number): number {
    if (!isDict(srcPage)) throw new Error('AddPage/InsertPage: source is not a page dict');
    // extractPage yields a self-contained graph numbered 1..k with /Parent
    // dropped and annotations sanitized; offset those numbers past our max.
    const { objects: sub, pageNum } = extractPage(srcDoc, srcPage, defaultPrunePolicy());
    const offset = this.maxObjNum();
    for (const [num, obj] of sub) {
      offsetRefs(obj, offset);
      this.install(num + offset, obj);
    }
    const newNum = pageNum + offset;
    const page = this.objects.get(newNum);
    if (isDict(page)) {
      page.set('Parent', ref(rootNum));
      if (!page.has('Type')) page.set('Type', name('Page'));
    }
    return newNum;
  }

  /** Insert a page so it becomes 1-based page `at` (1..Pages.length+1): a blank
   *  page (of `source` when it is a {@link PageFormat}, else {@link PageFormat.A4}),
   *  or a deep copy of `source` when it is a {@link Page} (from this or another
   *  Document, keeping that page's own size). Returns the new live Page and its
   *  number. Throws RangeError when `at` is out of range. */
  InsertPage(at: number, source?: Page | PageFormat): { page: Page; number: number } {
    const rootNum = this.requireIndirectPagesRoot();
    const n = this.Pages.length;
    if (!Number.isInteger(at) || at < 1 || at > n + 1)
      throw new RangeError(`InsertPage: position ${at} out of range 1..${n + 1}`);
    const copyFrom = source instanceof Page ? source : undefined;
    const format = source instanceof PageFormat ? source : undefined;
    const kids = this.currentKids();
    const newNum = copyFrom === undefined
      ? this.createBlankPage(rootNum, format)
      : this.importPage(copyFrom.Document, copyFrom.Dict, rootNum);
    kids.splice(at - 1, 0, ref(newNum));
    this.syncPages(kids);
    if (copyFrom !== undefined) {
      const srcDoc = copyFrom.Document;
      if (srcDoc !== this) this.inheritImportedVersion(srcDoc, n > 0);
      preserveStructure(this, [{ srcDoc, srcPageNum: srcDoc.pageObjNums[copyFrom.Number - 1], newPageNum: newNum }]);
    }
    return { page: this.Pages[at - 1], number: at };
  }

  /** Append a page: a blank page (of `source` when it is a {@link PageFormat},
   *  else {@link PageFormat.A4}), or a deep copy of `source` when it is a
   *  {@link Page}. Returns the new Page and its 1-based number. */
  AddPage(source?: Page | PageFormat): { page: Page; number: number } {
    return this.InsertPage(this.Pages.length + 1, source);
  }

  /** Queue content for new pages in this document. Defaults to one A4 column
   *  with 72-point margins. Call {@link Flow.Render} or {@link Flow.RenderAsync}
   *  once to append and return the new pages. An empty flow adds a blank page. */
  NewFlow(options?: FlowOptions): Flow {
    return new Flow(this, options);
  }

  /** Append an Aspose.Pdf generator layout from text or UTF-8 bytes.
   *  Returns every appended page, including overflow pages. The optional
   *  transform and asset resolvers run synchronously. The library never
   *  opens paths in the XML. A failed binding appends no pages.
   *  Use {@link SaveXml} to retrieve successful templates and
   *  {@link ImportXml} to fill form fields. */
  BindXml(xml: string | Uint8Array, options: BindXmlOptions = {}): Page[] {
    const draft = Document.New();
    draft.loadLimits = options.limits ?? this.loadLimits;
    const template = drawLayoutXml(draft, xml, options);
    draft.finalizeEmbeddedFonts();
    const added = this.Append(draft, { preserveStructure: false });
    this.layoutBindings.push(template);
    return added.map(n => this.Pages[n - 1]);
  }

  /** Serialize successful {@link BindXml} templates in binding order as UTF-8
   *  generator XML. Retains the transformed source pages, excluding overflow
   *  sheets and later PDF edits, including redactions. Save the XML separately.
   *  Opening a saved PDF does not restore templates. Throws
   *  UnsupportedFeatureError if this document has no retained template. */
  SaveXml(): Uint8Array {
    return saveLayoutXml(this.layoutBindings);
  }

  /** Append visible XLSX worksheets in workbook order. Static pages use
   *  cached formula values and create no fields. An empty visible sheet
   *  adds one blank page. Parsing and layout finish before pages are appended.
   *  Inspect the returned `skipped` diagnostics for missing results and
   *  unsupported content. With `interactiveForms: true`, visible numeric
   *  constants become editable text fields and formula results use read-only
   *  fields. A supporting PDF viewer recalculates translated formulas after
   *  edits. Assigning Field.Value leaves the saved totals unchanged.
   *  Check Form.Fields for final names after repeated imports. */
  AddXlsx(bytes: Uint8Array, options: XlsxImportOptions = {}): XlsxImportResult {
    const draft = Document.New();
    draft.loadLimits = options.limits ?? this.loadLimits;
    const skipped = drawWorkbook(draft, bytes, options);
    const added = this.Append(draft, { preserveStructure: false });
    return { pages: added.map(n => this.Pages[n - 1]), skipped };
  }

  /** Append literal text on fresh pages. Defaults to Courier 10pt on A4 with
   *  72pt margins. CR/LF is normalized, tabs expand to stops, and every form
   *  feed starts a page (including empty segments). Missing glyphs are refused
   *  before page allocation. Use a font registered with this document for
   *  Unicode coverage. Returns only the appended pages. */
  AddPlainText(text: string, options: PlainTextOptions = {}): Page[] {
    return addPlainText(this, text, options);
  }

  /** Cooperative counterpart of AddPlainText. Cancellation leaves completed
   *  edits; do not mutate this document while the operation is pending. */
  AddPlainTextAsync(text: string, options: PlainTextOptions = {}): Promise<Page[]> {
    return addPlainTextAsync(this, text, options);
  }

  /** Render a whole Markdown document, appending freshly sized pages to the end
   *  of this document. The one-call form of `NewFlow` + `AddMarkdown` +
   *  `Render`; `options` carries both the Markdown options (`gfm`, `style`,
   *  `resolveImage`) and the flow's page geometry (`format`, `columns`,
   *  `margin*`, `tagged`, `lang`).
   *
   *  Pass source text or a parsed tree. `gfm` applies only to text. The
   *  result includes newly appended pages and `skipped` messages from both
   *  mapping and placement. For tagged output, `lang` sets the flow section's
   *  language. Only this entry point accepts `title`, which sets `/Info /Title`,
   *  XMP `dc:title` and `/ViewerPreferences /DisplayDocTitle` together.
   *  Check `skipped` and the saved text for missing characters as well as
   *  checking the finished document with {@link ValidatePdfUa}. */
  AddMarkdown(src: string | MdDocument, options: MarkdownFlowOptions & FlowOptions & {
      /** Document title. Non-empty. Default: the document's title is untouched. */
      title?: string;
    } = {}): { pages: Page[]; skipped: string[] } {
    return runOperation('AddMarkdown', options, (context) => this.addMarkdownSteps(src, options, context));
  }

  /** Cooperatively yield between work units of {@link AddMarkdown}.
   *  Cancellation leaves completed edits; do not mutate the document while pending. */
  AddMarkdownAsync(src: string | MdDocument, options: MarkdownFlowOptions & FlowOptions & {
      /** Document title. Non-empty. Default: the document's title is untouched. */
      title?: string;
    } = {}): Promise<{ pages: Page[]; skipped: string[] }> {
    return runOperationAsync('AddMarkdown', options, (context) => this.addMarkdownSteps(src, options, context));
  }

  private *addMarkdownSteps(src: string | MdDocument, options: MarkdownFlowOptions & FlowOptions & {
      /** Document title. Non-empty. Default: the document's title is untouched. */
      title?: string;
    }, context: OperationContext): OperationSteps<{ pages: Page[]; skipped: string[] }> {
    // Validated before anything is allocated, so a rejected call leaves the
    // document byte-identical — the rule every authoring entry point follows.
    const title = options.title;
    if (title !== undefined && (typeof title !== 'string' || title === ''))
      throw new TypeError('title must be a non-empty string');
    checkOnSkipped(options);
    // A GFM note's body is mapped at `style.footnoteSize`; the engine's own
    // note size sets the gutter mark, so forward it, a caller's explicit
    // `footnotes`/`endnotes` options winning (v9j3.3.1).
    // Always forwarded — its default is 8 where the engine's endnote default
    // is 10, and the two must agree (v9j3.3.1 review). A value that is not an
    // object is passed through untouched so the Flow still refuses it.
    const size = options.style?.footnoteSize ?? 8;
    const withSize = (o: unknown): unknown =>
      o === undefined ? { fontSize: size }
        : typeof o === 'object' && o !== null && !Array.isArray(o) ? { fontSize: size, ...o } : o;
    const flow = new Flow(this, {
      ...options,
      footnotes: withSize(options.footnotes) as FlowOptions['footnotes'],
      endnotes: withSize(options.endnotes) as FlowOptions['endnotes'],
    });
    // Placement-time reports (kk3q), collected and concatenated on the way out
    // as Document.AddHtml does — never appended to the array flow.AddMarkdown
    // handed back. A caller's own sink still fires.
    const late: string[] = [];
    const onSkipped = (s: string): void => { late.push(s); options.onSkipped?.(s); };
    const { skipped } = (yield* flow.addMarkdownSteps(src, { ...options, onSkipped }, context));
    const pages = (yield* flow.renderSteps(context));
    if (title !== undefined) {
      this.SetMetadata({ title });   // mirrors to XMP dc:title on its own
      this.DisplayDocTitle = true;
    }
    yield context.progress('metadata', 1, 1);
    return { pages, skipped: [...skipped, ...late] };
  }

  /** Append pages by rendering an HTML string or parsed document. For
   *  encoded input, pass the result of `parseHtmlBytes`. Use `FlowOptions`
   *  for page geometry and tagging, and `HtmlFlowOptions` for fonts, images
   *  and interactive controls. Returns the new pages, `skipped` rendering
   *  reports including placement decisions and `unsupported` CSS declarations.
   *  Keep fragment links and their targets in one import. Even with empty
   *  reports, check line breaks, link rectangles and destination coordinates
   *  on the saved pages when matching a particular print layout.
   *
   *  An explicit title takes precedence over the HTML `<title>`. When a
   *  title is available, set PDF /Info /Title, XMP dc:title and the viewer's
   *  /DisplayDocTitle flag together. Page and Flow imports leave document
   *  metadata alone. */
  AddHtml(src: string | HtmlDocument, options: HtmlFlowOptions & FlowOptions & {
      /** Document title. Non-empty. Default: the source's `<title>`, else the
       *  document's title is untouched. */
      title?: string;
    } = {}): { pages: Page[]; skipped: NotRendered[]; unsupported: UnsupportedDeclaration[] } {
    return runOperation('AddHtml', options, (context) => this.addHtmlSteps(src, options, context));
  }

  /** Cooperatively yield between work units of {@link AddHtml}.
   *  Cancellation leaves completed edits; do not mutate the document while pending. */
  AddHtmlAsync(src: string | HtmlDocument, options: HtmlFlowOptions & FlowOptions & {
      /** Document title. Non-empty. Default: the source's `<title>`, else the
       *  document's title is untouched. */
      title?: string;
    } = {}): Promise<{ pages: Page[]; skipped: NotRendered[]; unsupported: UnsupportedDeclaration[] }> {
    return runOperationAsync('AddHtml', options, (context) => this.addHtmlSteps(src, options, context));
  }

  private *addHtmlSteps(src: string | HtmlDocument, options: HtmlFlowOptions & FlowOptions & {
      /** Document title. Non-empty. Default: the source's `<title>`, else the
       *  document's title is untouched. */
      title?: string;
    }, context: OperationContext): OperationSteps<{ pages: Page[]; skipped: NotRendered[]; unsupported: UnsupportedDeclaration[] }> {
    // Validated before anything is allocated, so a rejected call leaves the
    // document byte-identical — the rule every authoring entry point follows.
    const explicit = options.title;
    if (explicit !== undefined && (typeof explicit !== 'string' || explicit === ''))
      throw new TypeError('title must be a non-empty string');
    // Parsed ONCE: the title is read from the tree the flow then lowers.
    const root = typeof src === 'string' ? parseHtml(src) : src;
    const flow = new Flow(this, options);
    // Placement-time reports (zch2.16). Collected into a LOCAL array and
    // concatenated on the way out, never appended to the array flow.AddHtml
    // already handed back — nothing may mutate under a caller. A caller's own
    // sink still fires.
    const late: NotRendered[] = [];
    const sink = (r: NotRendered): void => {
      late.push(r);
      options.onNotRendered?.(r);
    };
    const { skipped, unsupported } =
      (yield* flow.addHtmlSteps(root, { ...options, onNotRendered: sink }, context));
    const pages = (yield* flow.renderSteps(context));
    const title = explicit ?? documentTitle(root);
    if (title !== undefined) {
      this.SetMetadata({ title });   // mirrors to XMP dc:title on its own
      this.DisplayDocTitle = true;
    }
    yield context.progress('metadata', 1, 1);
    return { pages, skipped: [...skipped, ...late], unsupported };
  }

  /** Reflow a WordprocessingML package (.docx) onto new pages. Binary .doc
   *  input is unsupported. The last section supplies page size and margins.
   *  Explicit geometry and title override file values. Check skipped for
   *  dropped content, substitutions and compromises during placement.
   *  A chart exported as a PNG remains a picture. The page size and
   *  available margins can cause it to be scaled during import.
   *  Use Flow.AddDocx for an existing flow or Page.AddDocx for one box. */
  AddDocx(bytes: Uint8Array, options: DocxFlowOptions & FlowOptions & { title?: string } = {}): { pages: Page[]; skipped: DocxSkipped[] } {
    return runOperation('AddDocx', options, (context) => this.addDocxSteps(bytes, options, context));
  }

  /** Cooperatively yield between work units of {@link AddDocx}.
   *  Cancellation leaves completed edits; do not mutate the document while pending. */
  AddDocxAsync(bytes: Uint8Array, options: DocxFlowOptions & FlowOptions & { title?: string } = {}): Promise<{ pages: Page[]; skipped: DocxSkipped[] }> {
    return runOperationAsync('AddDocx', options, (context) => this.addDocxSteps(bytes, options, context));
  }

  private *addDocxSteps(bytes: Uint8Array, options: DocxFlowOptions & FlowOptions & { title?: string }, context: OperationContext): OperationSteps<{ pages: Page[]; skipped: DocxSkipped[] }> {
    const explicit = options.title;
    if (explicit !== undefined && (typeof explicit !== 'string' || explicit === ''))
      throw new TypeError('title must be a non-empty string');
    checkDocxOptions(options);
    const src = openDocxSource(this, bytes);
    const pg = src.opened.doc.page;
    // Word's note numbering (v9j3.3.2), the caller's explicit options winning;
    // a value that is not an object passes through so the Flow still refuses it.
    const word = docxNoteOptions(src.opened.doc);
    const noteOptions = (w: object, mine: unknown): unknown =>
      mine === undefined ? w : typeof mine === 'object' && mine !== null && !Array.isArray(mine) ? { ...w, ...mine } : mine;
    const notes: FlowOptions = {
      footnotes: noteOptions(word.footnotes, options.footnotes) as FlowOptions['footnotes'],
      endnotes: noteOptions(word.endnotes, options.endnotes) as FlowOptions['endnotes'],
    };
    // Placement-time reports: a LOCAL log merged on the way out, never an
    // append to the array flow.AddDocx handed back (AddHtml's rule).
    const late = new SkipLog();
    // The geometry is the FILE's, so it must never become a caller's TypeError.
    // Word writes w:pgMar top/bottom SIGNED (ST_SignedTwipsMeasure) and places
    // the text by the magnitude; margins that leave no column — on the
    // document's own page or on a format the caller stated — are dropped and
    // reported, falling back to the flow's defaults. Margins the CALLER states
    // are theirs to get wrong and still throw.
    const format = pg === undefined ? undefined : PageFormat.custom(pg.widthPt, pg.heightPt);
    const margins: FlowOptions = pg === undefined ? {} : {
      marginLeft: Math.abs(pg.margins.left), marginRight: Math.abs(pg.margins.right),
      marginTop: Math.abs(pg.margins.top), marginBottom: Math.abs(pg.margins.bottom),
    };
    let flowOptions: FlowOptions = { ...(format ? { format } : {}), ...margins, ...options, ...notes, paragraphSpacing: 0 };
    if (pg !== undefined && !flowGeometryFits(flowOptions)) {
      flowOptions = { ...(format ? { format } : {}), ...options, ...notes, paragraphSpacing: 0 };
      if (flowGeometryFits(flowOptions)) late.add('w:pgMar', 'degraded');
    }
    const flow = new Flow(this, flowOptions);
    const onSkipped = (s: DocxSkipped): void => { late.add(s.name, s.kind, s.count); options.onSkipped?.(s); };
    const { skipped } = (yield* flow.addDocxSteps(src, { ...options, onSkipped }, context));
    const pages = (yield* flow.renderSteps(context));
    const title = explicit ?? src.opened.title;
    if (title !== undefined) {
      this.SetMetadata({ title });
      this.DisplayDocTitle = true;
    }
    yield context.progress('metadata', 1, 1);
    return { pages, skipped: mergeSkipped(skipped, late.list()) };
  }

  /** Create a fixed-width {@link FloatingBox} for this document. Populate it
   *  with `AddParagraph` and `AddImage`. Use `flow.AddFloatingBox(box, options)`
   *  for a block or `flow.AddFloatBox(box, side)` for a sidebar with text wrap. */
  NewFloatingBox(options: FloatBoxOptions): FloatingBox {
    return new FloatingBox(this, options);
  }

  /** Build one repeating tile for fills and strokes in this document.
   *  The callback receives a tile-local {@link VectorGraphics} and must
   *  emit drawing operations. The tile box clips the result. Positive
   *  step sizes default to the tile dimensions. Rotation is in degrees
   *  counterclockwise, followed by the x and y offsets in default user space.
   *
   *  By default the tile supplies its own colours. With `uncolored: true`
   *  avoid colour, gradient and pattern selections in the callback and supply
   *  a complete RGB triple at each use. Keep the handle in its creating
   *  document. A foreign reference can select an unrelated object (zxqd). */
  NewTilingPattern(
    width: number, height: number, draw: (g: VectorGraphics) => void,
    opts?: TilingPatternOptions & { uncolored?: false },
  ): ColoredTilingPattern;
  NewTilingPattern(
    width: number, height: number, draw: (g: VectorGraphics) => void,
    opts: TilingPatternOptions & { uncolored: true },
  ): UncoloredTilingPattern;
  NewTilingPattern(
    width: number, height: number, draw: (g: VectorGraphics) => void,
    opts: TilingPatternOptions = {},
  ): TilingPattern {
    return buildTilingPattern(this, width, height, draw, opts);
  }

  /** Draw once and reuse the resulting Form XObject on pages in this
   *  document. Dimensions must be positive finite numbers. Draw on the
   *  template's local page before the first {@link Template.PlaceOn}.
   *  Apply structure tags on each placement. */
  NewTemplate(width: number, height: number): Template {
    return new Template(this, width, height);
  }

  /** Import `selected` pages of `other`, or all pages when omitted. Each
   *  occurrence gets its own leaf under `rootNum`, with inherited MediaBox,
   *  CropBox, Resources and Rotate made explicit. One reference map preserves
   *  shared resources. Remap surviving local actions after copying annotations.
   *  Return new leaf numbers in selection order without mutating `other`. */
  private importPages(other: Document, rootNum: number, selected?: Page[], merge?: MergeInput): number[] {
    const policy = defaultPrunePolicy();
    let next = this.maxObjNum();
    const map = new Map<number, number>(); // other old-num -> this new-num (dedup)
    const queue: PdfObject[] = [];
    const allocate = (object: PdfObject): PdfRef => {
      this.install(++next, object);
      return ref(next);
    };
    const pages = selected ?? other.Pages;
    const copies = pages.map(page => ({ source: page.Dict, output: ref(++next) }));
    const info = selected && other.currentInfo();
    const copiedTargets = new Map<PdfDict, PdfRef>();
    const acro = other.resolve(other.catalog().get('AcroForm'));
    const catalog = merge?.navigation ?? (selected ? new NavigationCatalog() : undefined);
    const navigation = catalog || isDict(acro)
      ? new SelectedNavigation(other, copies, allocate, merge?.navigation, merge?.borrowStreams) : undefined;
    const xfa = merge && isDict(acro) && other.resolve(acro.get('XFA')) !== null
      ? { rootNames: merge.xfaNames, master: merge.xfaMaster, input: merge.input } : undefined;
    const form = isDict(acro) && navigation && (pages.length || xfa) ? new CopiedForm(other, acro, navigation) : undefined;
    const pendingActions: (() => void)[] = [];
    if (merge) {
      const sourceRoot = other.trailer.get('Root'), targetRoot = this.trailer.get('Root');
      if (isRef(sourceRoot) && isRef(targetRoot)) map.set(sourceRoot.num, targetRoot.num);
      if (other.rootPagesNum !== undefined) map.set(other.rootPagesNum, rootNum);
      for (const [i, copy] of copies.entries()) {
        const num = other.pageObjNums[i];
        if (num && !map.has(num)) map.set(num, copy.output.num);
      }
    }

    // The catalog, page tree and copied pages already have output identities.
    // Other references can first be reached by a page and later by an attachment
    // or opening action. Detach their mutable bytes under the same object number.
    const detached = new Set(map.keys());
    const catalogQueue: [number, PdfObject][] = [];
    // Clone an other-object on first sight, renumber, install, enqueue for rewrite.
    const remap = (r: PdfRef, catalogValue = false): PdfRef => {
      const source = other.getObject(r.num);
      if (merge && isDict(source)) {
        const target = copiedTargets.get(source);
        if (target) return target;
      }
      let nn = map.get(r.num);
      if (nn === undefined) {
        nn = ++next;
        map.set(r.num, nn);
        if (!catalogValue) {
          const cloned = cloneShallow(source, merge?.borrowStreams);
          this.install(nn, cloned);
          queue.push(cloned);
        }
      }
      if (catalogValue && !detached.has(r.num)) {
        detached.add(r.num);
        catalogQueue.push([nn, source]);
      }
      return ref(nn);
    };
    const catalogRef = (r: PdfRef) => remap(r, true);
    const copyCatalogValue = (value: PdfObject) => copyDetachedValue(value, catalogRef, merge?.borrowStreams);
    const installCatalogValues = () => {
      for (const [num, value] of catalogQueue) this.install(num, copyCatalogValue(value));
      catalogQueue.length = 0;
    };

    // Prepare each leaf: flatten inheritance (from the live source chain), drop
    // page keys, and copy each page's annotations independently. Defer /Parent
    // until after rewriting the source refs.
    // Index named destinations before an annotation can refer to them.
    if (catalog) navigation!.copyDestinations(catalog);
    if (merge && navigation) {
      // Import catalog graphs first so page annotations and associated-file
      // arrays can reuse the same filespec and embedded stream references.
      navigation.attachmentAliases = merge.attachments.collect(other, copyCatalogValue);
      navigation.pageOffset = this.Pages.length;
      if (merge.first) {
        for (const key of ['Metadata', 'Lang', 'ViewerPreferences', 'PageMode', 'PageLayout']) {
          const value = other.catalog().get(key);
          if (value !== undefined) this.catalog().set(key, copyCatalogValue(value));
        }
      }
      installCatalogValues();
    }
    for (const copy of copies) {
      if (info && !copiedTargets.has(copy.source)) copiedTargets.set(copy.source, copy.output);
      const leaf = clonePageDict(other, copy.source);
      for (const k of policy.dropPageKeys) leaf.delete(k);
      if (catalog) leaf.delete('AA');
      this.install(copy.output.num, leaf);
      rewritePageRefs(other, leaf, policy, allocate, remap,
        catalog && navigation && ((original, annotation, localRemap) => {
          if (form?.owns(original)) return;
          if (original.has('Dest') || original.has('A') || original.has('AA')) pendingActions.push(() => {
            navigation.copyTarget(original, localRemap, target => annotation.set(...target), copy);
            navigation.copyAdditionalActions(original, annotation, localRemap, copy);
          });
        }),
        (form || info || merge) ? (original, widget, ref) => {
          form?.register(original, widget, ref, copy);
          if ((merge || info) && !copiedTargets.has(original)) copiedTargets.set(original, ref);
          if (merge && original.has('FS')) {
            const subtype = other.resolve(original.get('Subtype'));
            if (isName(subtype) && subtype.name === 'FileAttachment')
              pendingActions.push(() => widget.set('FS', copyCatalogValue(original.get('FS')!)));
          }
        } : undefined);
      if (catalog && navigation && copy.source.has('AA'))
        pendingActions.push(() => navigation.copyAdditionalActions(copy.source, leaf, remap, copy));
    }

    const publishForm = form?.prepare(this, allocate, remap, xfa);
    if (catalog && navigation) {
      if (merge) navigation.fieldBindings = form?.bindings;
      // Action operands can refer to an annotation on a later page.
      for (const apply of pendingActions) apply();
      navigation.copyOutlines(catalog, remap);
      if (merge?.first) {
        const opening = navigation.copyOpenAction(catalogRef);
        if (opening !== undefined) this.catalog().set('OpenAction', opening);
      }
      if (!merge) catalog.publish(this, allocate);
    }
    for (let i = 0; i < queue.length; i++) rewriteRefs(queue[i], remap);
    installCatalogValues();
    publishForm?.();
    if (merge?.single && xfa && isDict(acro)) {
      const packets = copyCatalogValue(acro.get('XFA')!);
      installCatalogValues();
      ensureAcroForm(this).set('XFA', packets);
      if (other.resolve(other.catalog().get('NeedsRendering')) === true) this.catalog().set('NeedsRendering', true);
    }
    registerCopiedLayers(other, this, map);
    if (info) other.copyInfoTo(this, info, map, copiedTargets);

    const leafNums = copies.map(copy => copy.output.num);
    for (const num of leafNums) {
      const leaf = this.objects.get(num);
      if (isDict(leaf)) {
        leaf.set('Parent', ref(rootNum));
        if (!leaf.has('Type')) leaf.set('Type', name('Page'));
      }
    }
    return leafNums;
  }

  /** Insert every page of `other` so the first becomes 1-based page `at`
   *  (1..Pages.length+1), shifting existing pages down. Returns the new pages'
   *  1-based numbers in `other`'s order. Throws RangeError when `at` is out of
   *  range. `other` is not modified. */
  InsertPages(at: number, other: Document, options: InsertPagesOptions = {}): number[] {
    return this.insertDocumentPages(at, other, options);
  }

  private insertDocumentPages(at: number, other: Document, options: InsertPagesOptions, merge?: MergeInput): number[] {
    const rootNum = this.requireIndirectPagesRoot();
    const n = this.Pages.length;
    if (!Number.isInteger(at) || at < 1 || at > n + 1)
      throw new RangeError(`InsertPages: position ${at} out of range 1..${n + 1}`);
    const count = other.Pages.length;
    if (!count) {
      if (merge) {
        this.importPages(other, rootNum, undefined, merge);
        this.inheritImportedVersion(other, !merge.first);
      }
      return [];
    }
    // syncPages walks the flat root and every leaf. Check its budget before
    // importPages installs the copied pages and registers their form fields.
    this.loadLimits.enforce('maxObjects', 1 + n + count, 'page tree');
    this.loadLimits.enforce('maxNestingDepth', 1, 'page tree');
    const existing = parsePageLabels(this, true), incoming = parsePageLabels(other, true);
    const labels = existing.length || incoming.length ? copiedPageLabels(n + count, i => {
      if (i < at - 1) return [existing, i];
      if (i < at - 1 + count) return [incoming, i - (at - 1)];
      return [existing, i - count];
    }) : undefined;
    const kids = this.currentKids();
    const newNums = this.importPages(other, rootNum, undefined, merge);
    this.syncPages(kids.slice(0, at - 1).concat(newNums.map((num) => ref(num)), kids.slice(at - 1)));
    if (labels) this.SetPageLabels(labels);
    if (other !== this) this.inheritImportedVersion(other, n > 0);
    if (options.preserveStructure ?? true) {
      const origins: PageOrigin[] = newNums.map((newNum, i) => ({
        srcDoc: other, srcPageNum: other.pageObjNums[other.Pages[i].Number - 1], newPageNum: newNum,
      }));
      preserveStructure(this, origins, merge?.navigation.structureTargets, merge?.borrowStreams);
    }
    return newNums.map((_, i) => at + i);
  }

  /** Append every page of `other` to the end of this document. Returns the new
   *  pages' 1-based numbers. `other` is not modified; a 0-page `other` is a no-op
   *  returning []. */
  Append(other: Document, options: InsertPagesOptions = {}): number[] {
    return this.InsertPages(this.Pages.length + 1, other, options);
  }

  /** Copy whole documents in order into a new independent Document. Inputs
   *  stay unchanged and can be closed after the call. Local references follow
   *  renamed destinations, attachment keys and fields. The first input supplies
   *  XMP, language and opening settings, even if it has no pages. The new
   *  document starts without trailer Info. If the first input lacks XMP,
   *  later inputs cannot supply it. Merge preserves page breaks.
   *  For tagged inputs check the reopened tree independently of page text.
   *  Form-owned text and root namespace declarations can be lost (jwcv, x802).
   *  Repeated inputs can duplicate note IDs without an IDTree (24me).
   *  After any column or gap edits, preview the current pair with
   *  AnalyzePagePair before deciding whether to remove a page.
   *
   *  Compatible XFA inputs share a composed template and datasets. Mixed
   *  XFA and plain inputs or incompatible page masters throw
   *  UnsupportedFeatureError. For direct file output see mergePdfFiles. */
  static Merge(...docs: Document[]): Document {
    return Document.mergeFileInputs(docs, LoadLimits.defaults, false);
  }

  /** @internal Only a private file merge may borrow streams while it owns all source handles. */
  static mergeFileInputs(docs: readonly Document[], limits: LoadLimits, borrowStreams: boolean): Document {
    const out = Document.createEmptyDocument(undefined, limits);
    const navigation = new NavigationCatalog();
    const attachments = new MergeAttachments(out.loadLimits);
    const xfa = composeXfa(docs, out.loadLimits);
    for (const [i, d] of docs.entries())
      out.insertDocumentPages(out.Pages.length + 1, d, {}, {
        navigation, attachments, borrowStreams, first: i === 0, single: docs.length === 1, xfaNames: xfa?.formNames[i],
        xfaMaster: xfa?.masterNames[i], input: i + 1,
      });
    let next = out.maxObjNum();
    const allocate = (obj: PdfObject) => {
      out.install(++next, obj);
      return ref(next);
    };
    navigation.publish(out, allocate);
    attachments.publish(out, allocate);
    if (xfa) {
      const packets: PdfObject[] = [];
      for (const [name, raw] of xfa.packets) {
        const stream: PdfStream = { kind: 'stream', raw, dict: new Map([['Length', raw.length]]) };
        checkSerializedObject(stream, out.loadLimits, 'merged XFA ' + name, ref(next + 1));
        packets.push({ kind: 'string', bytes: Buffer.from(name) }, allocate(stream));
      }
      ensureAcroForm(out).set('XFA', packets);
      if (xfa.rendering) out.catalog().set('NeedsRendering', true);
      if (xfa.masterNames.some(Boolean)) verifyMergedXfaLayout(docs, out, xfa.formNames, xfa.masterNames);
    }
    return out;
  }

  /** Immediately redact page-space rectangles on a one-based page number.
   *  Use a rectangle to target one placement of repeated artwork. By default
   *  a covered widget removes its field even across pages. See
   *  {@link Page.Redact} for content, accessibility and save behavior. */
  Redact(page: number, rects: Rect[], opts?: RedactOptions): void {
    const n = this.Pages.length;
    if (!Number.isInteger(page) || page < 1 || page > n)
      throw new RangeError(`Redact: page number ${page} out of range 1..${n}`);
    this.Pages[page - 1].Redact(rects, opts);
  }

  /** Redact matching page text, including hidden optional content, and
   *  count matches with at least one glyph rectangle across all pages.
   *  A match can span lines within one page and counts once. A zero count
   *  leaves metadata unchanged. Search covers page text. Check comments
   *  separately and inspect rotated text for surviving letters (i2b5).
   *  Multiple target pages are checked for unsupported paths and conflicting
   *  tagged Form bindings before edits begin. See {@link Page.RedactText}. */
  RedactText(find: string | RegExp, opts?: RedactOptions): number {
    const targets = this.Pages.map(page => ({ page, ...textRedactionRegions(this, page, find, opts) }))
      .filter(target => target.count > 0);
    if (targets.length > 1)
      for (const target of targets) preflightRedactionPlacements(this, target.page, target.rects);
    for (const target of targets) target.page.Redact(target.rects, opts);
    return targets.reduce((total, target) => total + target.count, 0);
  }

  /** Add one review annotation per match with glyph rectangles across
   *  all pages and return the number of annotations added.
   *  Content remains extractable until {@link ApplyRedactions} runs. */
  MarkRedactText(find: string | RegExp, opts?: MarkRedactTextOptions): number {
    let total = 0;
    for (const page of this.Pages) total += page.MarkRedactText(find, opts);
    return total;
  }

  /** Apply all /Redact marks with usable geometry and return the count.
   *  This includes input marks even when Hidden or NoView suppresses
   *  the preview. Check each page's Annotations before applying.
   *  By default a mark over one widget removes the entire field.
   *  Read doc.Form again afterwards. An earlier Form handle can still
   *  list a removed field (vh22).
   *  With multiple target pages, check for unsupported paths and
   *  conflicting Form bindings before editing any page.
   *  Applied redactions force standalone output. An incremental save would
   *  retain the earlier content and is refused. See {@link Page.ApplyRedactions}
   *  for annotation removal and overlay tagging. */
  ApplyRedactions(opts?: ApplyRedactionsOptions): number {
    const targets = this.Pages.map(page => ({ page, marks: pageRedactionMarks(page) }))
      .filter(target => target.marks.length > 0);
    if (targets.length > 1)
      for (const { page, marks } of targets) preflightRedactionPlacements(this, page, marks.flatMap(m => m.rects));
    let total = 0;
    for (const { page, marks } of targets) total += applyRedactions(this, page, opts, marks);
    return total;
  }

  /** Apply {@link Page.ReplaceText} across all pages, including hidden layers.
   *  Plan every page before applying edits so a planning refusal leaves the
   *  document unchanged. Return the total number of glyph-backed matches. */
  ReplaceText(find: string | RegExp, replacement: string, options?: ReplaceTextOptions): number {
    const o = checkReplaceOptions(options);
    // A dry plan of every page refuses before anything changes. Each page is
    // then RE-planned just before it is applied: pages may reach one form
    // through a shared /Resources dict, and applying page 1 repoints that form
    // for page 2, so a plan made against the original would splice its stale
    // byte offsets into the edited copy (u3l5.2 review).
    this.Pages.forEach((p, i) => planReplace(this, p, i + 1, find, replacement, o));
    let total = 0;
    this.Pages.forEach((p, i) => {
      const plan = planReplace(this, p, i + 1, find, replacement, o);
      plan.apply();
      total += plan.count;
    });
    return total;
  }

  /** Restyle every match across all pages; see `Page.RestyleText`. Every page
   *  is PLANNED before any is changed, so a refusal leaves the whole document
   *  untouched. Returns the total number of matches. */
  RestyleText(find: string | RegExp, style: TextRestyle, options?: RestyleTextOptions): number {
    return restyleDocument(this, find, style, options);
  }

  /** Compare words across page breaks by default. Each run includes its
   *  original page spans. Use `mode: 'pages'` for independent comparisons
   *  by page number. A replacement has two edit runs and counts as one
   *  change region. For the shortest edit sequence, set `cleanup: 'none'`
   *  and check that `minimal` is true.
   *  @see {@link CompareRendering} for changes to colour, images and layout. */
  CompareText(other: Document, options?: CompareTextOptions): TextComparison {
    return compareText(this, other, options);
  }

  /** Mark changes on an independent copy of the destination by default.
   *  Set `side: 'source'` to mark the original layout. Pass the same
   *  `compare` filters as {@link CompareText} to align marks and reports.
   *  The returned comparison includes edits without an unchanged span
   *  for a caret. Pass it to comparisonToPdf for the complete report. */
  CompareMarkup(other: Document, options: ComparisonMarkupOptions = {}): ComparisonMarkupResult {
    const side = options.side === undefined ? 'destination' : options.side;
    if (side !== 'source' && side !== 'destination')
      throw new RangeError("CompareMarkup: side must be 'source' or 'destination'");
    if (!(other instanceof Document)) throw new TypeError('CompareMarkup: other must be a Document');
    // Text extraction charges decoded streams to the document it reads.
    const source = this.copyForExport();
    const destination = this === other ? source : other.copyForExport();
    const comparison = compareText(source, destination, options.compare);
    const document = side === 'source' ? source : destination;
    markComparison(document, comparison, side);
    return { document, comparison };
  }

  /** @internal A trusted raster backend needs a standalone, readable PDF of
   *  the current pages. Keep save-time font and appearance edits private. */
  rasterSnapshot(): { source: Document; pdf: Uint8Array } {
    const source = this.copyForExport();
    return { source, pdf: source.Save({ incremental: false, encrypt: false }) };
  }

  private copyForExport(): Document {
    const { objects, trailer } = structuredClone({ objects: this.objects, trailer: this.trailer });
    const copy = new Document(objects, trailer, this.loadLimits);
    copy.sourceVersion = this.sourceVersion;
    copy.migratedToPdf20 = this.migratedToPdf20;
    copy.formEnforceRules = this.formEnforceRules;
    copy.permissions = this.permissions && { ...this.permissions };
    copy.#authentication = this.#authentication;
    if (this.preservedEncryptor) copy.preservedEncryptor = {
      ...this.preservedEncryptor, encryptDict: structuredClone(this.preservedEncryptor.encryptDict),
    };
    // An authored page can use a reserved Type0 slot before its first save.
    // Finalize into the cloned graph. The editable copy owns no input font handles.
    for (const font of this.embeddedFonts) copy.embeddedFonts.push(font);
    copy.finalizeEmbeddedFonts();
    copy.embeddedFonts.length = 0;
    return copy;
  }

  /** Compare rendered pages by position or by explicit 1-based pairs.
   *  Regions and exclusions use the second page's coordinates, falling
   *  back to the first for a trailing deletion. Set `image: true` for
   *  PNG differences. Each pair must pass its own changed-area allowance.
   *  Ignored pixels can remain visible in the faded PNG. Check totalPixels
   *  for coverage even if identical is true.
   *  @see {@link CompareText} for the words that changed. */
  CompareRendering(other: Document, options?: RenderingCompareOptions): RenderingComparison {
    return compareRendering(this, other, options);
  }

  /** Finalize newly authored fonts privately. Grid output also needs a private
   *  field tree so it can bake appearances before extracting selected pages. */
  private scanSource(privateCopy = false): Document {
    if (!privateCopy && !this.embeddedFonts.length) return this;
    const copy = this.copyForExport();
    copy.renderFontFolders.push(...this.renderFontFolders);
    copy.renderByteFaces.push(...this.renderByteFaces);
    for (const [rec, font] of this.byteFaces) copy.byteFaces.set(rec, font);
    copy.fontSubstRules.push(...this.fontSubstRules);
    copy.fontSubstHandler = this.fontSubstHandler;
    return copy;
  }

  /** Inspect displayed CropBoxes without editing the document. Bounds are
   *  in PDF coordinates. Duplicate groups compare exact RGB pixels at the
   *  requested resolution and may contain different hidden text. Rendering
   *  limits and image decoding errors propagate to the caller. */
  InspectScans(options?: ScanInspectionOptions): ScanInspection {
    return inspectScans(this.scanSource(), options);
  }

  /** Preview one entry per output page in order. Each box uses the source
   *  PDF coordinates, even when grid cells follow the rotated display.
   *  Every requested duplicate removal needs a retained visual match. */
  PreviewScanCleanup(options: ScanCleanupOptions = {}): ScanCleanupPage[] {
    return previewScanCleanup(this.scanSource(), options);
  }

  /** Recompute the {@link PreviewScanCleanup} plan and return a new document.
   *  Ordinary cleanup keeps fields editable. Even a single grid cell flattens
   *  visible appearances and has no live annotations or fields. Clipped
   *  content can still be present outside the visible box. */
  ApplyScanCleanup(options: ScanCleanupOptions = {}): Document {
    const source = this.scanSource(options.grid !== undefined);
    const plan = previewScanCleanup(source, options);
    if (!plan.length) return Document.createEmptyDocument(this.headerVersion());
    return applyScanPages(source, plan);
  }

  /** Preview one entry per output page in source order without editing the PDF.
   *  Each selected page takes increasing distances down from its displayed
   *  CropBox top. The source clip is always in `box`. With `mode: 'fullSheet'`,
   *  each band also reports its original CropBox and translation in `sheet`.
   *  Both use unrotated PDF coordinates.
   *  Repeated pages and out-of-range or unordered cuts throw RangeError. */
  PreviewPageSlices(cuts: readonly PageSliceCut[], options: PageSliceOptions = {}): PageSlice[] {
    return previewPageSlices(this, cuts, options);
  }

  /** Recompute the cuts and return an independent document. An empty list
   *  copies the whole PDF. By default each band is cropped. In fullSheet mode
   *  each band moves to the top of an original-size sheet without scaling.
   *  Cut bands flatten supported visible appearances and omit live annotations,
   *  fields and structure tags. Incoming links and bookmarks target the first
   *  band. Whole pages retain supported controls. Clipping leaves
   *  off-band content in the copied streams. Use redaction for erasure.
   *  Export semantic HTML, Markdown or flow DOCX from the source before
   *  slicing to avoid repeated text from outside the visible bands. */
  SlicePages(cuts: readonly PageSliceCut[], options: PageSliceOptions = {}): Document {
    const plan = this.PreviewPageSlices(cuts, options);
    const copy = this.scanSource(true);
    return plan.some(p => p.slice !== undefined) ? applyPageSlices(copy, plan) : copy;
  }

  /** Compose matching page numbers from one or more sources into a new
   *  document at their displayed CropBox sizes. By default the longest input
   *  sets the sheet count and shorter inputs reserve their own first page's
   *  displayed size. Empty inputs occupy no space. At least one page is required.
   *  Use `missing: 'error'` to reject unequal counts. Horizontal rows align
   *  at the top and vertical columns at the left.
   *  Imports page content only. Annotations, widget appearances, form fields,
   *  document actions and structure trees are omitted. Sources are unchanged. */
  static ComposePages(sources: readonly Document[], options: ComposePagesOptions = {}): Document {
    if (!Array.isArray(sources)) throw new TypeError('ComposePages: expected an array of Documents');
    for (const source of sources) {
      if (!(source instanceof Document)) throw new TypeError('ComposePages: each source must be a Document');
    }
    const sheets = planComposedPages(sources, options);
    const out = Document.createEmptyDocument();
    let hadPages = false;
    for (const source of sources) {
      if (!source.Pages.length) continue;
      out.inheritImportedVersion(source, hadPages);
      hadPages = true;
    }
    out.initSheets(sheets);
    placeComposedPages(out, sheets);
    return out;
  }

  /** Allocate the entire page tree once, before placing content on the sheets. */
  private initSheets(sheets: readonly { width: number; height: number }[]): void {
    const rootNum = this.requireIndirectPagesRoot();
    const refs = sheets.map(s => this.allocObject(new Map<string, PdfObject>([
      ['Type', name('Page')],
      ['Parent', ref(rootNum)],
      ['MediaBox', [0, 0, s.width, s.height]],
      ['Resources', new Map<string, PdfObject>()],
    ])));
    this.syncPages(refs);
  }

  /** Compare this document with `other` and set the two side by side in a
   *  **new** Document: one sheet per page pair, this document's page on the
   *  left and `other`'s on the right, deletions marked on the left and
   *  insertions on the right. Pages align at their displayed tops at full
   *  size. Marks follow each page's crop, clockwise rotation and sheet
   *  offset. Neither input is changed. Set `tagged: true` to preserve
   *  existing structure and label highlight annotations. Drawn boxes
   *  become artifacts. Untagged source content stays untagged.
   *  @see {@link CompareMarkup} to annotate a copy of one input. */
  CompareSideBySide(other: Document, options: SideBySideOptions = {}): SideBySideResult {
    const plan = planSideBySide(this, other, options); // validates and compares; allocates nothing
    const out = Document.createEmptyDocument();
    if (this.Pages.length > 0) out.inheritImportedVersion(this, true);
    if (other.Pages.length > 0) out.inheritImportedVersion(other, true);
    out.initSheets(plan.sheets);
    renderSideBySide(out, plan);
    return { document: out, comparison: plan.comparison };
  }

  /** Stamp a single source page onto many pages of this document as one shared
   *  Form XObject — letterheads, watermarks, backgrounds. `src` may be a `Page`
   *  or a `Document` (its first page is used); a cross-document source is left
   *  untouched. The source rotation and any extra clockwise `rotate` are
   *  applied before the artwork fills each target CropBox or supplied `rect`.
   *  Use one-based `pages` to select targets (default all) and `underlay: true`
   *  to draw behind existing content. Use {@link Page.StampWith} for a
   *  removable stamp ID. Neither method imports source annotations.
   *  Hidden artwork can become visible. To preserve the default view,
   *  run {@link FlattenLayers} on a source copy and check unresolved
   *  references before placement. */
  Overlay(src: Page | Document, opts?: OverlayOptions): void {
    overlay(this, src, opts ?? {});
  }

  /** Map each selected CropBox to the target in unrotated page space.
   *  Set MediaBox and CropBox, retaining page rotation and print boxes.
   *  Annotations follow the owning page. Local destinations follow the
   *  target even from unselected pages. One-based duplicates count once.
   *  XYZ keeps its zoom. FitR transforms all four corners of the view.
   *  Named links keep the name while the local destination moves.
   *  Validate the selection and geometry before applying changes. */
  ResizePages(pages: readonly number[], box: readonly [number, number, number, number]): void {
    resizePages(this, pages, box);
  }

  /** Fit each selected page's content, annotations and local destinations
   *  using displayed dimensions and margins. Preserves rotation. Page numbers
   *  are one-based. Automatic margins share space left by a fixed dimension.
   *  Independent axis scales can change proportions. The new page boxes
   *  start at (0, 0). Inconsistent dimensions reject the entire selection. */
  ResizePageContents(pages: readonly number[], rules: PageResizeRules): void {
    resizeByRules(this, pages, rules, 'resize');
  }

  /** Grow selected pages around their displayed CropBoxes without scaling
   *  content. Percentages use the original displayed size. Automatic margins
   *  are zero. Page numbers are one-based. The new page boxes start at (0, 0).
   *  Links, widgets and incoming local destinations move with the content.
   *  The old crop clips the artwork without deleting hidden content. */
  AddPageMargins(pages: readonly number[], margins: PageMargins): void {
    resizeByRules(this, pages, margins, 'expand');
  }

  /** Check all selected layouts, then place marks in ascending page order.
   *  Return annotation handles or an empty array in content mode. */
  AddPrinterMarks(options: DocumentPrinterMarksOptions = {}): PrinterMarkAnnotation[] {
    const pages = this.Pages;
    const selected = resolvePages(options.pages, pages.length).map((n) => pages[n - 1]);
    return addPrinterMarks(selected, options);
  }

  /** Stamp a repeating text or image watermark across a page range. Provide
   *  exactly one of `text` or `image`. Text may carry `{page}`/`{total}`/
   *  `{label}`/`{date}`/`{time}` tokens. The local date and time are captured
   *  once per call. Repeated pages receive one stamp. Positioning presets
   *  anchor to the page as displayed, so a stamp lands correctly (and upright)
   *  regardless of /Rotate. Defaults to a 30%-opacity diagonal underlay.
   *  Use mode: 'overlay' over opaque artwork and artifact: true for decoration. */
  AddWatermark(opts: WatermarkOptions): void {
    addWatermark(this, opts);
  }

  /** Stamp header and/or footer text across a page range. Each band has up to
   *  three cells (`left`/`center`/`right`), and each cell may carry
   *  `{page}`/`{total}`/`{label}`/`{date}`/`{time}` tokens, resolved per page —
   *  e.g. `{ footer: { center: 'Page {page} of {total}' } }`. Cells anchor to the
   *  page as displayed, so they stay upright regardless of /Rotate.
   *  Each nonempty cell draws independently. Use {@link AddBatesNumbering}
   *  for the `{bates}` token. */
  AddHeaderFooter(opts: HeaderFooterOptions): void {
    addHeaderFooter(this, opts);
  }

  /** Stamp a Bates sequence across a page range (bottom-right, `{bates}`, 10pt
   *  by default). Each distinct selected page consumes one counter in ascending
   *  page order. `digits` is a minimum width. Returns `start + step * count`
   *  for chaining. Keep this value within the safe integer range to avoid
   *  duplicate numbers. For example,
   *  `let n = 1; for (const d of docs) n = d.AddBatesNumbering({ start: n });` */
  AddBatesNumbering(opts: BatesOptions = {}): number {
    return addBatesNumbering(this, opts);
  }

  /** Find repeated top-level Form or image draws and text lines outside
   *  artifacts and sequences with an MCID. Digit runs can vary between
   *  lines. The default threshold is half the selected pages rounded up,
   *  with a minimum of two distinct pages.
   *
   *  Review each group before removing artwork. Ordinary letterheads can
   *  qualify. Only XObject candidates support Remove(), which returns the
   *  number of draws removed. Search again after changing pages or content.
   *  Use `page.RemoveArtifacts` for explicitly marked decorations. */
  FindWatermarks(opts: FindWatermarksOptions = {}): WatermarkCandidate[] {
    return findWatermarks(this, opts);
  }

  /** Every font a page's resources reach (forms included), once each, with
   *  its name and subset tag, subtype, whether and how it is embedded, its
   *  encoding, the pages that DECLARE it and the pages that actually DRAW a
   *  glyph in it -- so a font declared and never used reads `usedOn: []`.
   *  Check `program` to distinguish Type 1 /FontFile and Type1C /FontFile3.
   *  Type 3 glyph procedures count as embedded even without a /BaseFont name.
   *  Fonts used only by annotation appearances or the AcroForm /DR are not
   *  listed. Each access returns a fresh inventory. Distinct dictionaries
   *  can share a name. Save and reopen newly authored embedded text to
   *  inspect the final subset, then use an entry from that same document
   *  with {@link ReplaceFont}. */
  get Fonts(): DocumentFont[] {
    return documentFonts(this);
  }

  /** Supply missing programs in place using {@link RegisterFontFolder}
   *  or {@link RegisterSystemFonts}. Match PostScript name first, then family
   *  and style. Simple fonts can use TrueType, name-keyed CFF or Type 1
   *  programs. Identity-H composites require TrueType outlines.
   *  The scan includes appearance and form resources outside {@link Fonts}.
   *  Check `embedded` and `skipped` for each candidate. Shown codes must
   *  map to glyphs with compatible advances. Subsetting defaults to true.
   *  Enable `bundledStandard14` for the bundled Latin substitutes. */
  EmbedFonts(opts: EmbedFontsOptions = {}): EmbedFontsReport {
    return embedFonts(this, opts);
  }

  /** Rewrite shown text selected by /BaseFont name or by one dictionary
   *  from this document's {@link Fonts}. A bare name can match several subsets.
   *  Use a Latin Standard-14 face or a font from {@link AddFont} or
   *  {@link LoadFontByName}. Vertical text needs an embedded target.
   *  Glyph origins stay fixed unless `positions: 'natural'`. Uncovered
   *  glyphs try `fallbackFonts` in order, then stay in the original font
   *  and appear in `undrawable`. Check `refused` for skipped targets.
   *  Rewrites can include forms, annotation appearances, tiling patterns
   *  and Type 3 glyph procedures. Field /DA follows a Standard-14 target
   *  only. Save and reopen to check text, search and appearance geometry. */
  ReplaceFont(from: string | DocumentFont, to: AuthoringFont, opts: ReplaceFontOptions = {}): ReplaceFontReport {
    return replaceFont(this, from, to, opts);
  }

  /** Impose this document's pages `cols`×`rows` per sheet into a **new**
   *  Document (this one is unmodified, like Split/ExtractPages). Each source page
   *  contributes its content and resources as a Form XObject. Annotations,
   *  widgets, logical labels and navigation are omitted. Check layer
   *  visibility before import and set new destinations in sheet coordinates.
   *  Each page is rotated clockwise as displayed, scaled proportionally
   *  and centered in its cell.
   *  Fill rows by default or use `order: 'column'` to fill down columns.
   *  The last sheet may be partly empty. By default, each cell has the
   *  dimensions of the first page's unrotated CropBox. For an explicit
   *  `pageSize`, check that both dimensions remain positive after subtracting
   *  margins and gutters. Set `drawBorder: true` to frame occupied cells in black
   *  (0.5 pt) or pass a width and/or RGB color. Frames leave the fit unchanged.
   *  Save and reopen the source after drawing with a newly embedded font.
   *  Otherwise the copied resources can lack its program and character map.
   *  Invalid frame styles throw TypeError. Grid dimensions must be positive
   *  integers or the method throws RangeError. */
  NUp(cols: number, rows: number, opts: NUpOptions = {}): Document {
    if (!Number.isInteger(cols) || cols < 1) throw new RangeError(`NUp: cols ${cols} must be an integer >= 1`);
    if (!Number.isInteger(rows) || rows < 1) throw new RangeError(`NUp: rows ${rows} must be an integer >= 1`);
    const margin = opts.margin ?? 0, gutter = opts.gutter ?? 0;
    if (!Number.isFinite(margin) || margin < 0) throw new TypeError('NUp: margin must be a finite number >= 0');
    if (!Number.isFinite(gutter) || gutter < 0) throw new TypeError('NUp: gutter must be a finite number >= 0');
    const order = opts.order ?? 'row';
    if (order !== 'row' && order !== 'column') throw new TypeError("NUp: order must be 'row' or 'column'");
    if (opts.pageSize !== undefined &&
        (!Array.isArray(opts.pageSize) || opts.pageSize.length !== 2 ||
         !opts.pageSize.every((n) => Number.isFinite(n) && n > 0)))
      throw new TypeError('NUp: pageSize must be [w, h] (two positive numbers)');
    const border = resolveNUpBorder(opts.drawBorder); // validated before any allocation

    const src = this.Pages;
    if (src.length === 0) throw new RangeError('NUp: document has no pages');

    // Cell base size from the first page's CropBox (falls back to MediaBox).
    const [bx0, by0, bx1, by1] = src[0].CropBox;
    const baseW = Math.abs(bx1 - bx0), baseH = Math.abs(by1 - by0);
    const [sheetW, sheetH] = opts.pageSize ?? [
      cols * baseW + 2 * margin + (cols - 1) * gutter,
      rows * baseH + 2 * margin + (rows - 1) * gutter,
    ];
    const cellW = (sheetW - 2 * margin - (cols - 1) * gutter) / cols;
    const cellH = (sheetH - 2 * margin - (rows - 1) * gutter) / rows;

    // Cell rect for the k-th cell of a sheet (row 0 = top), honoring fill order.
    const cellRect = (k: number): [number, number, number, number] => {
      const col = order === 'row' ? k % cols : Math.floor(k / rows);
      const row = order === 'row' ? Math.floor(k / cols) : k % rows;
      const x0 = margin + col * (cellW + gutter);
      const y1 = sheetH - margin - row * (cellH + gutter); // cell top
      return [x0, y1 - cellH, x0 + cellW, y1];
    };

    const perSheet = cols * rows;
    const out = Document.createEmptyDocument(this.headerVersion());
    const rootNum = out.requireIndirectPagesRoot();
    const numSheets = Math.ceil(src.length / perSheet);
    const sheetNums: number[] = [];
    for (let s = 0; s < numSheets; s++) {
      const sheet: PdfDict = new Map<string, PdfObject>([
        ['Type', name('Page')],
        ['Parent', ref(rootNum)],
        ['MediaBox', [0, 0, sheetW, sheetH]],
        ['CropBox', [0, 0, sheetW, sheetH]],
        ['Resources', new Map<string, PdfObject>()],
      ]);
      sheetNums.push(out.allocObject(sheet).num);
    }
    out.syncPages(sheetNums.map((n) => ref(n)));

    for (let s = 0; s < numSheets; s++) {
      const sheet = out.Pages[s];
      // Frames are collected per sheet and stroked in one pass after the pages
      // are placed, so a frame sits on top of its cell's content rather than
      // under it, and one PageGraphics carries the whole grid.
      const framed: Array<[number, number, number, number]> = [];
      for (let k = 0; k < perSheet; k++) {
        const srcIdx = s * perSheet + k;
        if (srcIdx >= src.length) break;
        const cell = cellRect(k);
        placeFitted(out, sheet, src[srcIdx], cell);
        if (border) framed.push(cell);
      }
      if (border && framed.length > 0) {
        // One stroke per cell rather than one path of four subpaths: the frames
        // are independent rectangles, and this is how tablerender.ts draws cell
        // borders. The stroke state is set once for the whole grid.
        const g = new PageGraphics(out, sheet);
        g.setLineWidth(border.width).setStrokeColor(border.color);
        for (const [x0, y0, x1, y1] of framed) g.drawRect(x0, y0, x1 - x0, y1 - y0).stroke();
        g.apply();
      }
    }
    return out;
  }

  /** Impose this document's pages as a saddle-stitch booklet into a **new**
   *  Document (this one is unmodified, like NUp/Split/ExtractPages). Pages are
   *  padded to a multiple of 4 and reordered so that printing the result duplex
   *  and folding the stack down the middle reads in sequence: two source pages
   *  per printed side, each imported as a Form XObject and placed
   *  in its displayed orientation, scaled to fit its cell. As with NUp, the
   *  first unrotated CropBox determines the default cell size. For an RTL
   *  book, `binding: 'right'` swaps the cells without reflecting the artwork.
   *  `creep` compensates for the fore-edge push-out of nested sheets by
   *  shifting inner sheets' content toward the spine. Each signature restarts
   *  creep at zero. Annotations, widgets and reading structure stay on the
   *  source. For newly embedded fonts, save and reopen the source first.
   *  Throws RangeError when the document has no pages. */
  Booklet(opts: BookletOptions = {}): Document {
    const binding = opts.binding ?? 'left';
    if (binding !== 'left' && binding !== 'right')
      throw new TypeError("Booklet: binding must be 'left' or 'right'");
    const margin = opts.margin ?? 0, gutter = opts.gutter ?? 0, creep = opts.creep ?? 0;
    if (!Number.isFinite(margin) || margin < 0)
      throw new TypeError('Booklet: margin must be a finite number >= 0');
    if (!Number.isFinite(gutter) || gutter < 0)
      throw new TypeError('Booklet: gutter must be a finite number >= 0');
    if (!Number.isFinite(creep) || creep < 0)
      throw new TypeError('Booklet: creep must be a finite number >= 0');
    if (opts.pageSize !== undefined &&
        (!Array.isArray(opts.pageSize) || opts.pageSize.length !== 2 ||
         !opts.pageSize.every((n) => Number.isFinite(n) && n > 0)))
      throw new TypeError('Booklet: pageSize must be [w, h] (two positive numbers)');
    const sheetsPerSignature = opts.sheetsPerSignature;
    if (sheetsPerSignature !== undefined &&
        (!Number.isInteger(sheetsPerSignature) || sheetsPerSignature < 1))
      throw new TypeError('Booklet: sheetsPerSignature must be an integer >= 1');
    if (opts.padSignatures !== undefined && typeof opts.padSignatures !== 'boolean')
      throw new TypeError('Booklet: padSignatures must be a boolean');
    // An option that cannot do anything is rejected, not ignored: padding to
    // full signatures is meaningless without a signature size.
    if (opts.padSignatures !== undefined && sheetsPerSignature === undefined)
      throw new TypeError('Booklet: padSignatures requires sheetsPerSignature');
    const padSignatures = opts.padSignatures ?? false;

    const src = this.Pages;
    if (src.length === 0) throw new RangeError('Booklet: document has no pages');

    // Cell base size from the first page's CropBox (falls back to MediaBox),
    // through NUp(2, 1)'s formula so the two features stay dimensionally
    // consistent: a booklet cell is exactly an N-up cell.
    const [bx0, by0, bx1, by1] = src[0].CropBox;
    const baseW = Math.abs(bx1 - bx0), baseH = Math.abs(by1 - by0);
    const [sheetW, sheetH] = opts.pageSize ?? [
      2 * baseW + 2 * margin + gutter,
      baseH + 2 * margin,
    ];
    const metrics: BookletMetrics = {
      sheetW, sheetH,
      cellW: (sheetW - 2 * margin - gutter) / 2,
      cellH: sheetH - 2 * margin,
      margin, gutter, creep,
    };

    const sides = bookletSides(src.length, { binding, sheetsPerSignature, padSignatures });
    const out = Document.createEmptyDocument(this.headerVersion());
    const rootNum = out.requireIndirectPagesRoot();
    const sheetNums: number[] = [];
    for (let i = 0; i < sides.length; i++) {
      const page: PdfDict = new Map<string, PdfObject>([
        ['Type', name('Page')],
        ['Parent', ref(rootNum)],
        ['MediaBox', [0, 0, sheetW, sheetH]],
        ['CropBox', [0, 0, sheetW, sheetH]],
        ['Resources', new Map<string, PdfObject>()],
      ]);
      sheetNums.push(out.allocObject(page).num);
    }
    out.syncPages(sheetNums.map((n) => ref(n)));

    for (let i = 0; i < sides.length; i++) {
      const side = sides[i];
      const sheet = out.Pages[i];
      const cells = bookletCells(metrics, side.sheet);
      // A null cell is a pad blank: place nothing, as NUp does for the unused
      // cells of a partial last sheet.
      if (side.left !== null) placeFitted(out, sheet, src[side.left - 1], cells.left);
      if (side.right !== null) placeFitted(out, sheet, src[side.right - 1], cells.right);
    }
    return out;
  }

  /** Flatten annotations on every page and return the total number baked.
   *  A popup is never painted or counted. Its /Parent must point to a
   *  baked annotation on that page for the popup to leave the list.
   *  Regenerate edited FreeText appearances first. Baking a tagged widget can leave
   *  its field and XFA data intact while the tag becomes a Figure.
   *  Use {@link FlattenForm} to remove the entire form.
   *  See {@link Page.FlattenAnnotations}. A flattened redaction preview
   *  leaves the underlying content in place and consumes the mark. */
  FlattenAnnotations(): number {
    let total = 0;
    for (const page of this.Pages) total += page.FlattenAnnotations();
    return total;
  }

  /** Generate AcroForm appearances and bake visible widgets into page content.
   *  Where the tag can be resolved, the appearance takes the widget's place in
   *  reading order. A Form tag becomes a Figure with the same alternate text.
   *  Drops the entire /AcroForm, including /XFA. Convert any required XFA
   *  content with {@link ConvertXfaToAcroForm} before flattening.
   *  Returns the number of widgets baked. A converted field on the bare
   *  route has no widget, so its value is lost unless saved separately.
   *  `{ format: true }` bakes each
   *  field's `FormattedValue` where it has one. Pass valign here to align
   *  single-line appearances during regeneration. */
  FlattenForm(opts: FieldAppearanceOptions = {}): number {
    return flattenForm(this, opts);
  }

  /** Preview fitting the whole next page below the selected page's text.
   *  Pass a 1-based page number with a following page or get a RangeError.
   *  Check `skipped` for a refusal or `shiftY` for the translation. */
  AnalyzePagePair(firstPage: number): PagePairReport {
    return pagePair(this, firstPage, this.pageObjNums, false);
  }

  /** Recheck the live pair. On success move the entire second page's text
   *  and supported notes and links, retarget local navigation and remove
   *  the second page. The report uses the original page numbers. A skipped
   *  pair leaves both pages unchanged. */
  CompactPagePair(firstPage: number): PagePairReport {
    return pagePair(this, firstPage, this.pageObjNums, true);
  }

  /** Remove a page by 1-based number or by Page handle. Throws RangeError when
   *  the number is out of range or the page does not belong to this document. */
  RemovePage(target: number | Page): void {
    this.requireIndirectPagesRoot();
    const n = this.Pages.length;
    let index: number;
    if (typeof target === 'number') {
      if (!Number.isInteger(target) || target < 1 || target > n)
        throw new RangeError(`RemovePage: page number ${target} out of range 1..${n}`);
      index = target - 1;
    } else {
      index = this.Pages.findIndex((p) => p.Dict === target.Dict);
      if (index === -1) throw new RangeError('RemovePage: page does not belong to this document');
    }
    const kids = this.currentKids();
    kids.splice(index, 1);
    this.syncPages(kids);
  }
}
