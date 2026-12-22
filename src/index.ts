export { defaultPrunePolicy } from './extractor.js';
export type { PrunePolicy } from './extractor.js';
export { PdfParseError, UnsupportedFeatureError, InvalidPasswordError, ResourceLimitError, SeedValueError, AiServiceError } from './errors.js';
export {
  splitPdfFile, mergePdfFiles, readMetadataFile, updateMetadataFile, clearMetadataFile, savePageImageFile,
  saveImagesFile, saveMarkdownFile, saveDocxFile, textFileToPdf,
  exportFdfFile, exportXfdfFile, importFdfFile, importXfdfFile, exportJsonFile, importJsonFile, exportXmlFile, importXmlFile, htmlFileToPdf, docxFileToPdf,
} from './node.js';
export type { FileOutputOptions, MergePdfFileOptions, SaveImagesOptions, SkippedImage as SaveImagesSkipped, HtmlFileOptions, DocxFileOptions, TextFileOptions } from './node.js';
export type { PlainTextOptions } from './plaintext.js';
export { Document } from './document.js';
export type { SourcePreflightFinding, SourcePreflightReport } from './preflight.js';
export type { PageGapMove, PageGapOptions, PageGapReport, PageGapSkipReason } from './pagegaps.js';
export type { ColumnStackReport, ColumnStackSkipReason } from './stackcolumns.js';
export type { PagePairReport, PagePairSkipReason } from './pagepair.js';
export type { DocumentId, Pdf20MigrationChange, Pdf20MigrationReport } from './pdf20.js';
export type { OperationProgress, OperationControlOptions } from './checkpoint.js';
export type {
  SplitOptions, ExtractPagesOptions, InsertPagesOptions, OpenOptions, OpenAsyncOptions, SaveOptions,
  PubSecRecipient, RecoveryReport, TrailerChoice, XfaProjectedPage,
} from './document.js';
export type { LoadFontOptions, FontMatch, FontFamily } from './fontmatch.js';
export type { FontShaper, FontShapingRequest, FontShapingGlyph } from './shape.js';
export type { ObjStmDamage } from './objstm.js';
export type { PdfRevision } from './xref.js';
export { Page } from './page.js';
export type { PostScriptFont, PostScriptOptions, PostScriptResult } from './psimport.js';
export { ImageInfo } from './image.js';
export type { JpxDecodeOptions, JpxImage, JpxRecovery } from './jpx.js';
export type { ImagePlacement, EditableImagePlacement } from './image.js';
export { imageExtension } from './imagehref.js';
export type { EncodedImage, SaveImageOptions, SaveImageFormat } from './imagehref.js';
export { InlineImageInfo } from './inlineimage.js';
export { tiffPageCount } from './tiff.js';
export { Form } from './form.js';
export {
  Field, TextField, CheckboxField, RadioField, ChoiceField, ButtonField,
} from './formfield.js';
export type { FieldType } from './formfield.js';
export type { WidgetPlacement, WidgetQueryOptions, WidgetMatch } from './formwidgets.js';
export type { CloneFieldInit } from './formclone.js';
export type { FieldInventory, FieldInventoryEntry } from './fieldinventory.js';
export type { AnswerSchema } from './answerschema.js';
export type { FillFormOptions, FormRecord } from './formrecords.js';
export type { FieldAppearanceOptions } from './formfield.js';
export type {
  FormScriptOptions, SaveCalculationOptions, RecalculateReport, RecalculatedValue, UnrecognisedScript, ValueCheckReport, ValueRejection,
} from './afrules.js';
export type {
  FieldInit, TextFieldInit, CheckboxInit, RadioOption, RadioGroupInit,
  ChoiceOption, ChoiceInit, ComboBoxInit, ListBoxInit, PushButtonInit, SignatureFieldInit,
} from './formcreate.js';
export type { BarcodeFieldInit, BarcodeRefreshReport, BarcodeSkipReason } from './paperbarcode.js';
export type { FieldStyle, WidgetStyle, FieldBorderStyle } from './fieldstyle.js';
export type { ButtonIconPosition } from './buttonap.js';
export type {
  FormData, FormDataField, ExportFormDataOptions, ExportJsonOptions, ExportXmlOptions, ImportOptions, ImportReport,
  ImportedAnnot, SkippedAnnot,
} from './formdata.js';
export type {
  PdfAction, GoToAction, GoToRemoteAction, LaunchAction, UriAction, SubmitAction, ResetAction, JavaScriptAction,
  NamedAction, HideAction, SetOCGStateAction,
  FieldActions, FieldActionsUpdate,
} from './actions.js';
export { formatActionScript, type ActionScriptResult } from './actionscript.js';
export type { AnnotData } from './annotdata.js';
export type { MarkedTextResult, MarkedTextSpan } from './markedtext.js';
export type {
  AnnotationImportSource, AnnotationImportOptions, AnnotationImportItem, AnnotationImportSkip, AnnotationImportPlan,
} from './annotimport.js';
export type {
  AnnotationImportReport, AnnotationImportLinkIssue, AnnotationSelection, AnnotationUpdate,
} from './annotreview.js';
export type { GoToEmbeddedAction, EmbeddedTargetStep, EmbeddedFileSpecification, EmbeddedDestinationResult } from './embeddedgoto.js';
export { OptionalContent, Layer, LayerConfig } from './ocg.js';
export type { AddLayerOptions, LayerState, LayerUsage, UsageContext, UsageEvent } from './ocg.js';
export type { FlattenLayersReport } from './ocflatten.js';
export type { PagesToImagesOptions, SanitizeOptions, SanitizeReport } from './sanitize.js';
export {
  Annotation, TextAnnotation, StampAnnotation, WatermarkAnnotation, MarkupAnnotation, LinkAnnotation, FileAttachmentAnnotation,
  SoundAnnotation, MovieAnnotation, ScreenAnnotation, RichMediaAnnotation,
  RedactAnnotation, CaretAnnotation, LineAnnotation, PolyAnnotation, SquareCircleAnnotation, InkAnnotation, FreeTextAnnotation,
  PrinterMarkAnnotation, TrimMarkAnnotation, BleedMarkAnnotation, RegistrationMarkAnnotation, ColorBarAnnotation, PageInformationAnnotation,
} from './annotation.js';
export { MediaAsset } from './media.js';
export type { MediaFile, MediaRendition, SoundOptions, MovieOptions, ScreenOptions, RichMediaOptions } from './media.js';
export type {
  TextNoteOptions, AnnotationReplyOptions, ReplyType, StampAnnotationOptions, WatermarkAnnotationOptions, MarkupOptions, MarkupType,
  AnnotationState, AnnotationStateModel, AnnotationStateReplyOptions,
  LinkOptions, LinkAction, LinkHighlightMode, FileAttachmentOptions, RedactAnnotationOptions, CaretOptions,
  FreeTextOptions, InkOptions, LineOptions, PolygonOptions, PolylineOptions, SquareCircleOptions,
} from './annotation.js';
export type { RectilinearMeasure, MeasureNumberFormat } from './measure.js';
export { PrinterMarkCornerPosition, PrinterMarkSidePosition, ColorsOfCMYK } from './printermarks.js';
export type { PrinterMarkKind, PrinterMarksOptions, DocumentPrinterMarksOptions, PageInformationOptions } from './printermarks.js';
export { Attachment } from './embeddedfile.js';
export type { AFRelationship, AttachmentOptions } from './embeddedfile.js';
export type {
  AttachmentArchiveFile, AttachmentArchiveManifest, AttachmentArchiveImportOptions, AttachmentArchiveImportResult,
} from './attachmentarchive.js';
export type { HybridInvoice, HybridInvoiceOptions } from './hybridinvoice.js';
export type { CollectionSettings, CollectionFieldDef, CollectionFieldType, CollectionView } from './collection.js';
export type {
  OutlineItem, OutlineDest, PageDest, NamedDest, OutlineView, NamedDestination,
} from './outline.js';
export type {
  JavaBookmarkXmlOptions, JavaBookmarkXmlLoss, JavaBookmarkXmlExportResult, JavaBookmarkXmlImportResult,
  CSharpBookmarkXmlOptions, CSharpBookmarkXmlLoss, CSharpBookmarkXmlExportResult, CSharpBookmarkXmlImportResult,
  CppBookmarkXmlOptions, CppBookmarkXmlLoss, CppBookmarkXmlExportResult, CppBookmarkXmlImportResult,
} from './bookmarkxml.js';
export type { BookmarkHtmlOptions, BookmarkHtmlWarning, BookmarkHtmlResult } from './bookmarkhtml.js';
export type { PageLabel } from './pagelabels.js';
export { parseContentStream, serializeContentStream } from './content.js';
export type { ContentOp } from './content.js';
export { EditableContent } from './editcontent.js';
export type { ContentAddr } from './editcontent.js';
export { visitContent, mapRegions } from './text.js';
export type { GlyphEvent, ImageEvent, PathEvent, ArtifactEvent, ContentVisitor, ContentWalkOptions, ExtractOptions, TextReadOptions, Rect, RegionHits, TextFragment, TextLine, TextBlock } from './text.js';
export type { GlyphRecoveryOptions, GlyphRecoveryDecision } from './glyphrecovery.js';
export type { ExtractedParagraph, ParagraphContinuation, ParagraphReadOptions } from './paragraphread.js';
export type { EditableTextFragment, EditableParagraph } from './texttarget.js';
export { extractTables, Table } from './table.js';
export { extractTaggedTables } from './tablestruct.js';
export { stitchTables } from './tablestitch.js';
export type { TableCell, TableRow, TableExtractOptions } from './table.js';
export { extractPaths } from './paths.js';
export type { EditablePagePath, PagePath, PagePathAddr, PathSubpath, PathSegment, PathPaint } from './paths.js';
export type { PathRecolorOptions } from './pathedit.js';
export type { PageMode, PageLayout } from './pagemode.js';
export { extractArtifacts } from './artifact.js';
export { imageKey } from './imagehref.js';
export type { PageArtifact, ArtifactEdge, ArtifactBBoxSource, ArtifactFilter } from './artifact.js';
export type {
  FindWatermarksOptions, WatermarkCandidate, XObjectWatermark, TextWatermark, WatermarkOccurrence,
} from './watermarkdetect.js';
export type { DocumentFont, FontProgramKind } from './fontinventory.js';
export type { EmbedFontsOptions, EmbedFontsReport, EmbeddedFontRecord, EmbedFontSkip, EmbedFontSkipReason } from './embedfonts.js';
export type { SimpleEmbedDecline } from './simpleembed.js';
export type { ReplaceFontOptions, ReplaceFontReport, ReplaceFontRefusal, ReplaceFontUndrawable } from './fontreplace.js';
export type { FontSubstitutionRule, FontSubstitutionRequest, FontSubstitutionHandler } from './fontsubstrules.js';
export type { TableStitchOptions } from './tablestitch.js';
export { StructTreeRoot, StructElement, STANDARD_STRUCTURE_TYPES } from './struct.js';
export type {
  ContentItem, StructContainer, StructRemoveResult, StructRetagResult,
} from './struct.js';
export type { AutoTagOptions, AutoTagReport } from './autotag.js';
export { ValidationReport } from './structvalidate.js';
export type { ValidationIssue, Severity, PdfUaPart } from './structvalidate.js';
export type { PdfALevel } from './pdfavalidate.js';
export type { PdfXLevel } from './pdfxvalidate.js';
export type { PdfXConvertOptions } from './pdfxconvert.js';
export type { ConvertOptions, ConvertCategory } from './pdfaconvert.js';
export type { FlattenTransparencyOptions, FlattenTransparencyReport } from './pdfaflatten.js';
export type { ConvertAction, ConversionReport } from './conversion.js';
export type { PdfUaConvertOptions } from './pdfuaconvert.js';
export type { ElemOpts } from './structwrite.js';
export { PDF17_NS, PDF20_NS, MATHML_NS } from './structns.js';
export type {
  RGB, Edged, TableAttributes, ListAttributes, LayoutAttributes, BorderStyle,
} from './structattr.js';
export { redactText } from './redact.js';
export type { RedactOptions } from './redact.js';
export type { ApplyRedactionsOptions, MarkRedactTextOptions } from './redactapply.js';
export { searchText, replaceText } from './textedit.js';
export type { TextMatch, SearchOptions } from './textedit.js';
export type { TextLinkOptions, TextLinkMatch, TextLinkReport } from './textlinks.js';
export type { ReplaceTextOptions, ReplaceAdjust, UndrawableText, UnreflowableText, UnreflowableReason } from './replacefont.js';
export type { TextRestyle, RestyleTextOptions } from './textrestyle.js';
export type {
  CompareTextOptions, TextComparison, TextChange, TextSpan, TextComparisonStats, PageTextComparison,
} from './compare.js';
export { comparisonToHtml, comparisonToMarkdown, comparisonToJson } from './comparereport.js';
export { comparisonToPdf, type ComparisonPdfOptions } from './comparepdf.js';
export type { ComparisonMarkupOptions, ComparisonMarkupResult } from './comparemarkup.js';
export type { SideBySideOptions, SideBySideResult } from './comparesidebyside.js';
export type { RenderingCompareOptions, RenderingComparison, PageRenderingComparison } from './comparerendering.js';
export type { ScanInspection, ScanInspectionOptions, PageScanInspection } from './scaninspect.js';
export type { ScanCleanupOptions, ScanCleanupPage } from './scancleanup.js';
export type { PageSlice, PageSliceCut, PageSliceOptions } from './pageslices.js';
export type { SplitByOptions, DocumentSegment } from './pagesegments.js';
export type {
  PageArchive, PageArchiveEntry, PageArchiveManifest, PageArchiveOptions, PageArchiveReadOptions,
} from './pagearchive.js';
export type { ComparisonReportOptions, ComparisonHtmlOptions, ComparisonJsonOptions } from './comparereport.js';
export { searchAnnotations, searchAnnotationText } from './annotsearch.js';
export type { AnnotationMatch, AnnotationTextMatch, AnnotationTextKey } from './annotsearch.js';
export { richTextToPlain } from './richtext.js';
export type { TextFont } from './font.js';
export type { StampOptions, TextBlockOptions, AuthoringFont } from './stamp.js';
export type { ContentStamp } from './contentstamps.js';
export type { ContentStampInventory, ContentStampPlacement, ContentStampIssue } from './stampinventory.js';
export type { HyphenationOptions } from './hyphenate.js';
export type { TabStop, TabAlign, TabLeader } from './tabstops.js';
export { hyphenationLanguages } from './hyphenate.js';
export type { TextRun } from './textdecor.js';
export type {
  Decoration, DecorationStyle, Background, BackgroundStyle, DecorationOptions,
} from './textdecor.js';
export { createTable, TableBuilder, RowBuilder, CellBuilder } from './tableauthor.js';
export type {
  TableDefaults, CellTextOptions, TableMetrics, ColumnWidth, CellOptions, RowOptions,
  CellHeader, BorderInfo, BorderSides, BorderEdges, Padding, ResolvedPadding,
} from './tableauthor.js';
export type { AddTableOptions, AddTableResult } from './tablerender.js';
export type { TOCEntry, TOCOptions } from './toc.js';
export type { AddTOCResult } from './tocrender.js';
export { PageFormat } from './pageformat.js';
export { LoadLimits, LIMIT_FIELDS } from './loadlimits.js';
export type { LoadLimitValues, LoadLimitPatch, LimitField } from './loadlimits.js';
export { Flow, paragraph, heading, list, image } from './flow.js';
export type {
  FlowOptions, FlowParagraphOptions, FlowHeadingOptions, HeadingLevelFormat, HeadingNumbering, FlowListOptions, FlowImageOptions,
  FlowListItem, FlowListNode, FlowElement, FlowClear, PlaceContext, PlaceResult,
  FlowNote, FlowTextRun, FlowNoteOptions, FlowEndnoteOptions, MarkFormat,
} from './flow.js';

// --- Flow block vocabulary (gl6o.3.2) ---
export { rule, codeBlock, quote } from './flowblock.js';
export type {
  FlowRuleOptions, FlowCodeOptions, FlowQuoteOptions, FlowQuoteBar,
} from './flowblock.js';
export { placeElements } from './flowplace.js';
export type { PlaceElementsOptions, PlaceElementsResult } from './flowplace.js';

// --- Markdown tables and links (gl6o.3.3) ---
export { table } from './flowtable.js';
export type { FlowTableOptions } from './flowtable.js';

// --- Markdown rendering (gl6o.3.2) ---
export { markdownElements } from './mdflow.js';
export type {
  MarkdownFlowOptions, MarkdownElements, MarkdownResult, AddMarkdownResult,
} from './mdflow.js';
// --- HTML rendering (zch2.5) ---
export { htmlElements } from './htmlflow.js';
export type {
  HtmlFlowOptions, HtmlFlowResult, HtmlElements, AddHtmlResult,
} from './htmlflow.js';
// --- DOCX rendering (m2fp.5) ---
export type { DocxFlowOptions, DocxFlowResult, AddDocxResult, DocxSkipped } from './wmlimport.js';
// The unrenderable-construct report (zch2.7). `describe` is renamed on
// export because the bare name collides with vitest's and with any caller's
// own; describeNotRendered says what it describes.
export { describe as describeNotRendered, CONSTRUCTS } from './htmlreport.js';
export type { NotRendered, Construct, ElementPolicy } from './htmlreport.js';

export { resolveMarkdownStyle, resolveFamily, faceFor } from './mdstyle.js';
export type {
  MarkdownStyle, MarkdownFontFamily, MarkdownFontSpec, ResolvedFamily,
} from './mdstyle.js';
export { FloatingBox } from './floatbox.js';
export type {
  FloatBoxOptions, FloatBoxImageOptions, FloatBoxRadius, FloatBoxCorner, FloatBoxBackgroundImage, BoxGradient,
} from './floatbox.js';
export { EmbeddedFont } from './embeddedfont.js';
export type { StdFont } from './metrics.js';
export { PageGraphics, VectorGraphics } from './graphics.js';
export { Template } from './template.js';
export type { PlaceOptions } from './template.js';
export type { OpenAction, DocumentActions, DocumentActionsUpdate, DocumentJavaScript } from './docaction.js';
export type {
  ViewerPreferences, ViewerPreferencesUpdate, NonFullScreenPageMode,
  ReadingDirection, PageBoundary, PrintScaling, Duplex, PrintPageRange,
} from './viewerprefs.js';
export type {
  PageTransition, TransitionStyle, TransitionDimension, TransitionMotion,
  TransitionDirection,
} from './pagetransition.js';
export type { GradientStop, LinearGradient, RadialGradient, Gradient } from './gradient.js';
export type {
  TilingPattern, ColoredTilingPattern, UncoloredTilingPattern, TilingPatternOptions,
} from './tiling.js';
export type { SvgOptions } from './svgrender.js';
export type { HtmlOptions } from './html.js';
export type { ExportBundle, HtmlBundleOptions, SvgBundleOptions } from './exportbundle.js';
export type { DocxOptions } from './docxexport.js';
export type { EpubOptions } from './epubexport.js';
export type { XlsxExportOptions, XlsxSkipped } from './xlsxexport.js';
export type { XlsxImportOptions, XlsxImportResult } from './xlsximport.js';
export type { BindXmlOptions } from './layoutxml.js';
export type { XlsxImportIssue } from './xlsxread.js';
export type {
  ImageOptions, ImageFormat, ImageMode, PixelOptions, RasterBackground, RasterPixels, RasterBackend, RasterRequest,
} from './raster.js';
export type { TiffFrame, TiffEncodeOptions } from './tiffencode.js';
export { binarizeBradley, type BradleyOptions, type BradleyTiffOptions } from './bradley.js';
export { encodeTiff } from './tiffencode.js';
export { composeImages, type ComposeImagesOptions } from './composeimages.js';
export { encodeG4 } from './ccittencode.js';
export type { G4EncodeOptions } from './ccittencode.js';
export type { TiffExportOptions, TiffPaletteMapper, TiffPaletteRequest, TiffPaletteResult, ThumbnailOptions } from './raster.js';
export type { ContactSheetOptions } from './contactsheet.js';
export type { ReadingOrderOptions, ReadingOrderExport, ReadingOrderBlock, ReadingOrderLocation, ReadingOrderAsset } from './readingorder.js';
export { encodeTextBytes, type TextByteOptions } from './textbytes.js';
export type { TextRecordOptions, TextRecordPage, TextRecord, TextRecordsExport } from './textrecords.js';
export { encodeBmp } from './bmpencode.js';
export { encodeGif } from './gifencode.js';
export { quantize } from './quantize.js';
export type { AddImagePagesOptions, AddImagePagesResult, SkippedFrame } from './imagepages.js';
export type { Quantized } from './quantize.js';
export { IMAGE_FORMATS, IMAGE_MODES } from './raster.js';
export type { AddImageOptions } from './imageembed.js';
export type { ReplaceImageOptions, RemoveImageOptions } from './imageedit.js';
export { makeCode128, makeCode39, makeEan13, makeUpcA, makeEan8, makeQr } from './barcode.js';
export type { LinearBarcode, MatrixBarcode, BarcodeModel } from './barcode.js';
export type { QrEcc, QrOptions } from './qr.js';
export { makePdf417 } from './pdf417.js';
export type { Pdf417Options } from './pdf417.js';
export { makeDataMatrix } from './datamatrix.js';
export type { DataMatrixOptions } from './datamatrix.js';
export type { BarcodeSpec, AddBarcodeOptions } from './barcodeplace.js';
export type { StampWithOptions, OverlayOptions, NUpOptions, ResizeOptions } from './compose.js';
export type { PageDimension, PageMargins, PageResizeRules } from './resizerules.js';
export type { ComposePagesOptions } from './composepages.js';
export type { BookletOptions } from './booklet.js';
export type { AddSVGOptions, AddSVGResult } from './svgembed.js';
export type {
  StampPosition, WatermarkOptions, HeaderFooterOptions, HeaderFooterBand, BatesOptions,
} from './decorate.js';
export type { EncryptOptions, Permissions, PubSecEncryptOptions, PubSecRecipientCert } from './encrypt.js';
export type { DocumentAuthentication } from './crypto.js';
export type {
  PubSecKeyTransport, AsyncPubSecKeyTransport, PubSecOaepKeyTransport, AsyncPubSecOaepKeyTransport, PubSecOaepParameters,
} from './cms.js';
export { verifyLinearization } from './linearize.js';
export type { LinearizationCheck } from './linearize.js';
export type { Metadata, MetadataUpdate } from './metadata.js';
export type { XmpMetadata, XmpUpdate } from './xmp.js';
export type { XmpValue } from './xmpvalue.js';
export type { XmpValueInput, XmpWriteOptions } from './xmpwrite.js';
export type { MetadataField, MetadataSyncReport, SyncDirection } from './metasync.js';
export type {
  SignOptions, SignatureAppearance, SignatureField, CertifyOptions, DocMdpPermission,
  DocumentTimestampOptions,
  CadesAttributes, CommitmentType, SignerLocation,
} from './signature.js';
export type {
  SeedValue, SeedRequirement, SeedDigestMethod, SeedLockDocument,
  SeedCertValue, SeedCertRequirement, KeyUsageName,
} from './sigseed.js';
export type { FieldLock } from './siglock.js';
export type { SignatureEditOptions, SignatureEditReport, UsageRightsReport } from './sigedit.js';
export { httpTimestampProvider } from './tsahttp.js';
export type { HttpTimestampOptions } from './tsahttp.js';
export type { AiContentPart, AiMessage, AiRequest, AiResponse, AiModel } from './aimodel.js';
export { openAiModel } from './aiopenai.js';
export type { OpenAiModelOptions } from './aiopenai.js';
export type { OcrEngine, OcrImage, OcrSpan } from './ocr.js';
export type { PositionedOcrSpan } from './ocrlayer.js';
export type { RecognizeTextOptions, RecognizeTextPage, RecognizeTextReport } from './recognizetext.js';
export type { MakeSearchableOptions, MakeSearchablePage, MakeSearchableReport } from './makesearchable.js';
export { hocrEngine, parseHocr } from './hocr.js';
export { aiOcrEngine } from './aiocr.js';
export type { AiOcrOptions } from './aiocr.js';
export type { AiUsage } from './aimodel.js';
export type { SummarizeOptions, SummarizeResult } from './aisummarize.js';
export type { AskOptions, AskExcerpt, AskResult } from './aiask.js';
export type { AltTextOptions, AltTextFigure, AltTextReport } from './aialttext.js';
export type { Signer, PemSigner, Pkcs12Signer, ExternalSigner, SignerOptions } from './signer.js';
export type { SigAlg, SignatureScheme, DigestAlgorithm } from './sigalg.js';
export type {
  SignatureReport, CertInfo, Change, VerifyOptions, RevocationFetcher,
  DocumentTimestampReport,
} from './sigverify.js';
export type { SignatureStructureFinding } from './sigstructure.js';
export { nodeRevocationDiscovery } from './node-revocation.js';
export type {
  RevocationDiscoveryOptions, RevocationTransport, RevocationTransportRequest, RevocationTransportResponse,
} from './revocation-discovery.js';
export type { UnsignedAnnotationChange, UnsignedContentSummary } from './unsignedcontent.js';
export type { ShadowAnalysis, ShadowFinding } from './shadowanalysis.js';
export {
  parseOcspResponse, ocspStatus, verifyOcspSignature,
  parseCrl, crlStatus, verifyCrlSignature, checkRevocation, findIssuer,
} from './revocation.js';
export type {
  RevocationStatus, RevocationResult, RevocationMaterial, CertificateRevocation, RevocationEvidence,
  RevocationPolicy, RevocationPolicyResult,
  OcspResponse, OcspSingleResponse, Crl, CrlEntry,
} from './revocation.js';
export { vriKey, readDssMaterial, readDssCerts } from './dss.js';
export type { ValidationDataOptions, DssEntry } from './dss.js';
export { verifyCertChain } from './chain.js';
export type { CmsRevocationMaterial } from './cmsrevocation.js';
export { nodeSystemTrust, type HostTrustStore } from './host-trust.js';
export type { ChainOptions, ChainResult } from './chain.js';
export {
  buildTimeStampRequest, buildTimeStampToken, extractTimeStampToken,
  parseTimeStampRequest, parseTstInfo, verifyTimestampToken,
} from './rfc3161.js';
export type {
  TimestampProvider, TimestampInfo, TstInfo, TimeStampRequestInfo,
  TimeStampRequestOptions, TimeStampTokenOptions,
} from './rfc3161.js';
export { encodeFilter, encodeStream } from './filters.js';
export type { StreamFilterName } from './streamfilter.js';
export type {
  OptimizeOptions, OptimizeReport, FontOptimization, SkippedFont,
  OptimizeImageOptions, ImageOptimization, SkippedImage, DrPruneResult,
  UnembeddedFont, UnembedSkip,
} from './optimize.js';
export type {
  ColorConvertOptions, ConvertColorsOptions, ColorConvertReport,
  ColorImageResult, ColorSkipped,
} from './colorconvert.js';
export type { TargetSpace, CmykTransform } from './colorrule.js';
// XFA dataset records and conversion options and results are public.
// Packet, template and binding models stay internal (test/xfa-public-api.test.ts).
export type {
  XfaConvertOptions, XfaConvertReport, XfaFieldResult, XfaSkipped,
} from './xfaconvert.js';
export type { XfaDatasetField } from './xfadatasetfields.js';
export { iccCmykTransform } from './icctransform.js';
export type { IccTransformOptions } from './icctransform.js';
export { ascii85Encode, asciiHexEncode, runLengthEncode } from './ascii.js';
export { lzwEncode } from './lzw.js';

// --- Markdown (CommonMark 0.31.2, optionally GFM) ---
export { parseMarkdown } from './markdown.js';
export type { MarkdownOptions } from './markdown.js';
export type { MarkdownExportOptions, MarkdownAsset, MarkdownExportResult } from './mdexport.js';
// The OOXML package vocabulary, but NOT writeZip/buildOoxmlPackage/writeDocx:
// the package writers stay internal now that `Document.ToDocx` is the way in,
// and an exported function is a promise we would have to keep.
export type { ZipEntry } from './zip.js';
export type { OoxmlPart, OoxmlRelationship } from './ooxml.js';
export type { DocxExtras } from './docxpackage.js';
export { filterDisallowedHtml } from './mdgfm.js';
export { isMdBlock, isMdInline, isMdContainer } from './mdast.js';
export type {
  MdNode, MdBlock, MdInline,
  MdDocument, MdBlockQuote, MdList, MdItem, MdParagraph, MdHeading,
  MdThematicBreak, MdCodeBlock, MdHtmlBlock,
  MdText, MdSoftBreak, MdHardBreak, MdEmph, MdStrong, MdCode, MdLink, MdImage, MdHtmlInline,
  MdAlign, MdTable, MdTableRow, MdTableCell, MdStrikethrough,
  MdFootnoteReference, MdFootnoteDefinition,
} from './mdast.js';

// ---- HTML parsing (zch2.1) ------------------------------------------------
// ---- HTML parsing (zch2.1, zch2.8) ----------------------------------------
//
// Strings and encoded bytes share the same public tree. Fragment parsing,
// tree mutation and encoding detection helpers stay internal.
export { parseHtml, parseHtmlBytes } from './htmltree.js';
export type { ParseHtmlBytesOptions } from './htmltree.js';
export type {
  HtmlNode, HtmlDocument, HtmlElement, HtmlFragment,
  HtmlText, HtmlComment, HtmlProcessingInstruction, HtmlDoctype, HtmlNamespace,
} from './htmldom.js';
