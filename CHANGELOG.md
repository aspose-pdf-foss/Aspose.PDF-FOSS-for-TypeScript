# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

> `package.json` is `0.1.0`, staged for the first public release to npm as
> `@asposefoss/pdf`. Nothing has been published or tagged yet, so everything
> below still sits under `[Unreleased]`; cut it to a `[0.1.0]` section at the
> moment of publishing, not before.
>
> Entries are newest first. Those covering work that predates 2026-08-18 were
> **reconstructed** from the git history and the issue tracker's close reasons
> rather than written as the work landed: they summarise a shipped capability
> rather than each commit that built it, and are grouped roughly one per feature
> epic. The issue id in parentheses is the entry point into the history for the
> detail. Work from 2026-08-18 onward is logged as it lands, at finer grain.

## [Unreleased]

### Added

- **[Slice pages onto full-size sheets](README.md#slice-pages-at-unequal-heights).**
  Pass `{ mode: 'fullSheet' }` to `SlicePages()` to place each band at the
  displayed top with its original scale, page boxes and rotation.
  `PreviewPageSlices()` reports the offsets. Cropped strips remain the
  default. (o2vl.3)

- **[Mix fixed and percentage page margins](README.md#mix-fixed-and-percentage-page-margins).**
  `ResizePageContents()` fits artwork to displayed dimensions with automatic
  margins or content sizes. `AddPageMargins()` grows the sheet at the original
  scale. Both move annotations, widgets and local destinations with the
  artwork and check every selected page before editing. (o2vl.2)

- **[Compose matching pages from multiple PDFs](README.md#place-matching-pages-from-multiple-pdfs-on-one-sheet).**
  `Document.ComposePages()` places pages at their displayed sizes in a row
  or column. Shorter inputs leave blank slots by default. Callers can
  require equal page counts. The new sheets omit annotations and form
  fields. (o2vl.1)

- **[Encode extracted text as bytes](README.md#encode-extracted-text-as-bytes).**
  `encodeTextBytes()` converts strings to UTF-8, UTF-16LE, UTF-16BE, Latin-1
  or Windows-1252. Choose line endings, a Unicode BOM and replacement or
  strict errors for unmappable characters. (w7ma.3)

- **[Format a viewer action as JavaScript](README.md#format-a-viewer-action-as-javascript).**
  `formatActionScript()` returns text for URLs, local pages, named destinations,
  menu commands and whole-form submissions. It reports omitted page views
  and unsupported inputs without executing scripts. (w7ma.2)

- **[Read and write document event actions](README.md#set-document-event-actions).**
  `GetDocumentActions()` reads viewer scripts for closing, saving and
  printing. `SetDocumentActions()` changes only the requested bindings,
  preserving opening actions, named scripts and private entries. The
  library never runs event scripts. Tests cover all five events in
  direct and indirect dictionaries and their removal by `Sanitize()`. (w7ma.1)

- **[Bradley thresholding for TIFF](README.md#apply-bradley-thresholding-to-tiff).**
  Use `binarizeBradley` on a multipage TIFF or set `bradley` when rendering
  a PDF to bilevel TIFF. Local thresholds follow changes in scan brightness.
  The global threshold and dithering defaults are unchanged. (beup.3)

- **[Render indexed TIFF pages](README.md#render-pages-with-an-indexed-tiff-palette).**
  `Page.ToImage` and `Document.ToTiff` now offer `indexed4` and `indexed8`
  modes with an opaque background. Use the built-in quantizer or supply
  a synchronous `paletteMapper` for each page. (beup.2)

- **[Write indexed TIFF frames](README.md#write-indexed-tiff-frames).**
  `encodeTiff` accepts a separate RGB palette and 4-bit or 8-bit output
  depth for each indexed frame. It packs odd-width rows and supports
  Deflate, LZW, PackBits and uncompressed strips. (beup.1)

- **[Read, create and flatten Watermark annotations](README.md#add-a-watermark-annotation).**
  `Page.AddWatermarkAnnotation` accepts text or image bytes. The mark
  stays independently addressable in `Page.Annotations` alongside rubber
  stamps. Imported artwork and custom dictionary entries survive edits.
  (r9r0.7)

- **[Preview and flatten RichMedia](README.md#preview-and-flatten-richmedia).**
  `Page.AddRichMedia` draws a supplied poster or a framed play symbol.
  Video and sound annotations can store a custom player separately from
  the clip. Rendering and flattening use only the static preview. (r9r0.6)

- **[Read the text selected by markup](README.md#read-the-text-selected-by-markup).**
  `MarkupAnnotation.GetMarkedText()` reads selected words in page order.
  `InspectMarkedText()` returns the comment separately and identifies
  inferred spacing, fragment bounds, uncertain mappings and malformed
  quadrilaterals. (r9r0.3)

- **[Move, hide and show content stamps](README.md#move-hide-and-show-content-stamps).**
  Set absolute positions and restore hidden stamps after saving and reopening
  the PDF. Edits apply to matching TypeScript placements and C++ `AspStamp`
  blocks on one page. `RemoveContentStamps` now removes either format and
  preserves unrelated content in the same stream. (r9r0.5)

- **[Inspect TypeScript and C++ content stamps](README.md#inspect-content-stamps).**
  `Page.GetContentStamps()` now includes C++ `AspStamp` text blocks.
  `Page.InspectContentStamps()` reports their positions, offsets and
  visibility along with repeated IDs, overlapping scopes and malformed
  markers. (r9r0.4)

- **[Merge and update PDF reviews](README.md#merge-review-annotations).**
  `Document.ImportAnnotations` copies selected markup, appearances, popups
  and replies onto existing pages and reports omitted links.
  `Document.UpdateAnnotations` edits author, subject and visibility or
  print flags by page, subtype and author. (r9r0.2)

- **[Preview annotation imports](README.md#preview-annotation-imports).**
  `Document.PreviewAnnotationImport` maps review pages from multiple PDFs,
  filters by subtype and author, and reports skipped entries and proposed
  name changes. The preview leaves every document unchanged. (r9r0.1)

- **[Recalculate form fields on save](README.md#recalculate-form-fields-on-save).**
  Pass `recalculate: true` to update values and appearances in calculation
  order before barcode refresh. Use `onReport` to review changes or stop
  the write. Signed, AppendOnly and encrypted inputs reject the option. (upwl.7)

- **[Control which form fields are exported](README.md#exclude-fields-from-form-data-exports).**
  Set `exportable: false` on creation or change `Field.Exportable` later.
  Pass `respectNoExport: true` to omit flagged fields from FDF, XFDF,
  JSON and XML. Existing exports keep their previous behavior. (upwl.6)

- **[Align text vertically in form fields](README.md#align-field-text-vertically).**
  Use `valign` when generating appearances or flattening to position
  single-line text, comb rows and combo box labels at the top, center
  or bottom of a rotated or upright widget. Omitting it keeps the original
  baseline. (upwl.5)

- **[Clone one form field](README.md#clone-a-field-within-or-between-pdfs).**
  `Form.CloneField` copies a text field, checkbox, choice field or push
  button to an existing page in the same or another PDF. The clone keeps
  its own value and appearance after the source closes, even when the
  forms use the same font name for different fonts. (upwl.4)

- **[Rename fields and position widgets](README.md#rename-fields-and-place-widgets).**
  `Form.RenameField` updates recognized references and reports scripts
  for review. `Form.FindWidgets` and `Field.PlaceWidget` support PDF
  coordinates and the rotated page view. (upwl.3)

- **Give repeated form fields independent answers.** [Form.SplitWidgets](README.md#split-shared-widgets-into-independent-fields)
  separates a shared field on one page. New fields keep the original
  settings and value, receive unique names and can be edited separately.
  Widgets on other pages keep sharing the original answer. (upwl.2)

- **Repeat a form field across pages.** [Field.AttachWidget](README.md#share-a-form-field-across-pages)
  adds another location for the same answer. Editing the field updates
  both appearances. `Field.DetachWidget` removes just one and protects
  the last widget from accidental removal. Use `Form.RemoveField` to
  delete the whole field. (upwl.1)

- **Publish an HTML bookmark index.** [Document.ExportBookmarkHtml](README.md#export-a-bookmark-index)
  links a nested outline to pages and named destinations in a separate
  PDF. URI actions stay unlinked by default. Callers can enable HTTPS
  or both HTTP and HTTPS and review warnings for skipped targets. (eti2.3)
- **Exchange bookmarks with C++ PdfBookmarkEditor.** [The C++ XML methods](README.md#exchange-bookmarks-with-cpp)
  preserve bold and italic titles, named destinations, URI actions and
  nested page views. The original C++ sample now imports both bookmarks
  without loss. A missing name or conflicting targets prevent the append
  until the caller accepts the loss report. (eti2.2)
- **Inspect how a PDF opened.** [Document.Authentication](README.md#open-encrypted-pdfs)
  reports the user, owner, recipient or unauthenticated role independently
  of permission flags. Equal passwords select the user role. Password
  opens report whether the user password is empty, even for an owner login.
  The frozen result contains no credentials or file keys. (lpfg.7)

- **Remove reader usage rights selectively.** [PreviewUsageRightsRemoval](README.md#remove-reader-usage-rights)
  reports the affected keys and the projected effects on signatures and
  timestamps. `RemoveUsageRights` preserves other permissions and shared
  dictionaries. Removing the last right drops an otherwise empty `/Perms`.
  Signed edits require `allowSignedChanges: true` and a successful preflight.
  Incremental output retains the original rights in earlier revisions. (lpfg.6)

- **Preview and clear an approval signature.** [PreviewSignatureEdit](README.md#clear-an-approval-signature)
  verifies a private incremental update and reports the effects on other
  signatures and timestamps. `ClearSignature` repeats the checks and
  either keeps a blank field at its signing location or removes the field
  and widgets. Certification and applicable locks block the edit.
  The original signature remains in earlier revisions.
  [Verify the saved output](README.md#review-signature-evidence-before-editing)
  with your own trust anchors and revocation policy. (lpfg.5)

- **Combine CMS, DSS and caller revocation evidence.** Opt into
  [merged verification](README.md#combine-revocation-evidence) with
  `mergeRevocationEvidence: true`. Each checked issuer pair reports
  any accepted proof, its SHA-256 digest and duplicate sources.
  Authenticated revocation takes priority over a conflicting good result.
  Existing source selection stays unchanged by default. (lpfg.4)

- **Require revocation checks across a trusted certificate path.**
  `VerifySignatures` accepts a [revocation policy](README.md#require-complete-revocation-coverage)
  for the signer or every certificate below the trust anchor. Select OCSP,
  CRLs or either method. A revoked intermediate fails complete coverage
  even when the signer is good. Missing, stale or unrelated evidence also
  leaves `revocationPolicy.satisfied` false. Complete coverage requires
  at least one certificate below a trusted anchor. The signer verdict
  and default callback scope stay unchanged. (lpfg.3)

- **Inspect revocation material embedded in CMS signatures.**
  `VerifySignatures` now returns [archival inputs](README.md#inspect-revocation-material-inside-cms)
  in `cmsRevocation`, including SignedData CRLs and Adobe signed-attribute
  CRLs and OCSP responses. Each input retains its source and can be passed
  to `checkRevocation` or evaluated in merged mode. Tests recover the
  original bytes from signed PDFs without a DSS and show that stale,
  forged and unrelated evidence stays inconclusive. The default signer
  verdict is unchanged. (lpfg.2)

- **Inspect signature revocation by issuer pair.** `VerifySignatures` reports
  the [selected path and checks](README.md#evaluate-revocation-evidence)
  in `certificatePath` and `revocationChecks`. Each non-anchor row records
  evaluation time, status and evidence sources. Set `checkIntermediates: true` to run
  the supplied callbacks for intermediates on a trusted path. A test with a
  good signer and a revoked intermediate verifies that both results remain
  visible and the existing `revocation` field still describes the signer.
  (lpfg.1)

- **Render and save JPEG 2000 images with embedded opacity.** Page images,
  SVG and image exports honour `/SMaskInData`, including premultiplied colour.
  Explicit PDF soft masks, stencils and colour keys take precedence over
  embedded opacity. JPX images can omit the PDF colour space and sample
  precision. See the [JPEG 2000 guide](README.md#jpeg-2000-decoding) and
  [results for all 28 reference images](docs/superpowers/notes/2026-12-16-jpx-acceptance.md).
  (u2lw.10)

- **Decode tiled JPEG 2000 images with custom precincts and nonzero origins.**
  Tiles are clipped to the image and placed by their index. Packet order
  follows precinct positions across resolutions and components. The nine-tile
  lossless image and all three position-based progression samples matched
  exactly. The lossy tiled image reached 75.72 dB against OpenJPEG. (u2lw.5)

- **Recover complete JPEG 2000 packets from a truncated image.**
  `image.DecodeJpx({ recover: true })` reports where decoding stopped and
  discards the entire unfinished packet. The 61×47 test image retained
  23 of 27 packets and reached 25.27 dB against the full OpenJPEG decode.
  Ordinary extraction and rendering remain strict. (u2lw.2)

- **Exchange bookmarks with C# PdfBookmarkEditor.** `ExportCSharpBookmarkXml`
  and `ImportCSharpBookmarkXml` preserve nested titles, expansion states and
  all eight page views in a ten-bookmark .NET fixture. Review conversion
  losses before accepting unsupported nodes or actions whose payloads the
  XML omits. See the [interoperability guide](README.md#xml-and-workflow-interoperability)
  and [cross-reader results](docs/superpowers/notes/2026-12-16-xml-workflow-interoperability.md).
  (sxh9.8)

- **Export a layer from one page.** `page.SaveLayer(layer)` returns a
  one-page PDF even for a hidden layer. It preserves nested drawings,
  clipping, text positions and shared resources while leaving the source
  unchanged. In a repeat-draw test, four draws shared one image and one
  Form. The export omits annotations. (sxh9.7)

- **Store and inspect media annotations.** `AddSound`, `AddMovie`, `AddScreen`
  and `AddRichMedia` keep media in the PDF without playing it or opening
  paths. The .NET reader recovered identical bytes for all four types,
  including a rich-media clip whose poster sorted before it. (sxh9.6)

- **Link to another PDF or request that a viewer open a file.** The new
  `gotoRemote` and `launch` actions preserve Unicode paths and the viewer
  window preference. The .NET reader reopened a TypeScript-authored PDF
  and verified remote page 42, both forms of named destination and all
  three window settings. The library never follows these paths. (sxh9.5)

- **Compare different areas of two documents.** `CompareText` accepts
  `oldRegion`, `newRegion`, `oldExclude` and `newExclude` to account for
  moved headers or margins. Set `excludeTables: true` to skip detected
  tables. In a test with a shifted grid, the report and review marks
  retained only the changed word beside it on each side. (sxh9.4)

- **Import hOCR words from a caller's OCR service.** `parseHocr` reads
  word text and pixel boxes. `hocrEngine` scales them to each rendered
  page for `RecognizeText` and `MakeSearchable`. Tests on an offset crop
  at 144 DPI found both words after saving and reopening at all four
  rotations, with byte-identical page renders. (sxh9.3)

- **Save and reuse generator templates.** `Document.SaveXml()` writes the
  source pages from successful `BindXml` calls, keeping overflow sheets
  and subsequent PDF edits out of the template. A synchronous `transform`
  callback lets applications use their own XSLT processor. The .NET reader
  verified two TypeScript-authored pages including a 432.5-point landscape
  sheet, merged cells, styled text and transformed order data. (sxh9.2)

- **Build PDF pages from Aspose.Pdf generator XML.** `Document.BindXml`
  appends styled text, tables, vector shapes and images. Callers supply
  external assets, so a template cannot open files on its own. A .NET
  `SaveXml` fixture checks two page sizes, merged cells and a relative
  logo drawn at 42 × 17 points. (sxh9.1)

- **Use host CA certificates and a Node transport for signature verification.**
  `VerifySignatures` accepts `hostTrust: nodeSystemTrust` or a custom store
  provider. Trusted reports identify the anchor source in `trustSource`.
  The same OpenSSL signature verifies as untrusted without its root and
  trusted when the provider supplies it. `nodeRevocationDiscovery` enables
  bounded OCSP and CRL requests to explicitly allowed origins. Both features
  are opt-in. (9w91.3)

- **Open password-protected AES-256-GCM PDFs.** The reader accepts Standard
  V6/R7 files with AESV4 strings and streams. Both iText fixtures open with
  either password and yield the expected page text and XMP title. Changing
  one tag byte stops the open operation, even during recovery. Saving requires
  a full rewrite with new encryption settings or `encrypt: false`. (9w91.2)

- **Combine Fast Web View with object compression.** Pass
  `{ linearized: true, compressed: true }` to `Save` or `SaveAsync`. Each
  page keeps its own resources available in the same byte range. On a
  three-page test with 1,005 extra font dictionaries, packing reduced the
  file from 112,721 to 32,475 bytes. Small sections can grow. This mode
  writes plaintext PDF 1.5 or later and rejects PDF/A-1. (9w91.1)

- **Combine encoded image files without creating PDF pages.** `composeImages`
  keeps each input at its original pixel size in a horizontal or vertical
  PNG strip or as a separate TIFF frame. Shorter and narrower images leave
  transparent margins. The pixel limit includes those margins or, for TIFF,
  the sum of the frame areas. (8v1q.3)

- **Choose a raster renderer per call.** Pass a trusted `backend` to pixel,
  image, thumbnail, TIFF or render archive exports. It receives a private
  unencrypted snapshot with unsaved edits and returns straight RGBA samples
  for the existing encoders. The library checks the pixel limit before calling
  the renderer and rejects mismatched sizes and padded rows. (8v1q.2)

- **Edit a single image placement.** Call `Hide()` or `Replace(data, options?)`
  on a result of `page.GetImagePlacements()` to change one draw, even when
  the page calls the same Form twice. Replacing an inline image creates an
  image XObject in its original footprint. Edits preserve the enclosing
  stamp ID and reject stale handles if a Form's decoded instructions change.
  Save and reopen tests verify that
  the neighboring draws and a second page sharing the content keep their
  pixels. Enumerate again after editing to avoid stale handles. (8v1q.1)

- **Render TrueType glyphs assembled by instructions.** Some fonts store
  strokes away from their final positions. The renderer now runs a bounded
  subset of their placement instructions and keeps the stored outline for
  ordinary hinting or unsupported programs. A test glyph previously painted
  40 pixels too far left now matches the direct reference pixel for pixel
  at 100 pixels per em. (jlcc.3)

- **Import downloaded CID-keyed TrueType fonts from PostScript.**
  `doc.AddPostScript()` now reads two-byte `Identity-H` jobs that previously
  failed at `/CIDFont`. It assembles the printer's downloaded outlines and
  embeds a TrueType subset. A two-glyph test at 20 points measures and
  advances 26 points, with the expected ink and text after reopening. (jlcc.2)

- **Recover unmapped text from symbolic TrueType fonts.** Pass
  `glyphRecovery` to `page.GetText()` or `page.Search()` with reference
  faces and candidate characters. Reopened Latin, Hebrew and Russian
  fixtures now yield searchable text. Search hits flag inferred characters,
  and a shared Latin and Cyrillic outline stays unresolved. (jlcc.1)

- **Export a tagged PDF as logical XML.** `doc.ToXml()` returns a string
  with the authored roles, direct attributes and marked text in reading
  order. Tests cover three levels of tables and a link whose Form XObject
  shares a marked-content ID with its page. A missing structure tree raises
  `UnsupportedFeatureError`. (blmd.3)

- **Auto-tag tables across page breaks.** A three-page table with a
  headerless middle page now reopens as one ordered table with one header
  and five data rows. Reprinted labels stay visible. A header with a link
  keeps its accessible text. `GetTables()` and XLSX export read the tagged
  rows once. Use `AutoTag({ stitch: false })` for separate tables. (blmd.2)

- **Auto-tag contents entries, footnotes and display formulas.** `AutoTag`
  now keeps a contents entry together across separate text draws and groups
  wrapped footnotes under `Note` or PDF 2.0 `FENote`. The report adds `tocs`,
  `notes` and `formulas`. A four-entry fixture previously read as one table
  now reopens with four `TOCI` elements and the same rendered page. (blmd.1)

- **Linear barcodes on dynamic XFA pages.** Projected and converted pages
  now paint Code 128, Code 39, EAN-13, EAN-8 and UPC-A fields as vector bars.
  A barcode can supply the entire body of a page. `makeCode39` and
  `page.AddBarcode({ type: 'code39', data }, rect)` also support basic Code 39.
  See the [interactive form checks](docs/superpowers/notes/2026-12-19-interactive-forms-and-xfa.md).
  ZXing decoded all [16 scanlines](test/fixtures/barcode-zxing/PROVENANCE.md#xfa-labels-and-scanlines) from projection and reopened PDFs. (1ygw.5)

- **Resolve local XFA prototypes.** Projection, AcroForm conversion and
  dataset inspection now read defaults from `use` and local `usehref`
  references. Repeated rows keep their own bindings and overrides. Dynamic
  text-only forms can replace the placeholder even without widgets. In a
  300 pt content area, three draws inheriting a height of 200 pt now produce
  three pages with their own text. (1ygw.4)

- **Fill one AcroForm template from an iterable.** `Document.FillFormRecords`
  yields independent documents or combines the rows into one PDF. A missing
  value keeps the template's original and an explicit null clears it.
  `keepFields` leaves only the named fields interactive. Combined copies use
  the merge naming rules so editing one row leaves the others alone. You can
  [calculate each invoice](README.md#calculate-each-invoice-before-flattening)
  before flattening it. (1ygw.3)

- **Opt-in custom AcroForm calculations and formats.** Pass
  `{ customScripts: true }` to `Form.Recalculate` to compute dependent totals
  before their readers, including fields missing from the PDF's calculation
  order. The bounded interpreter handles branches and document helpers.
  Failed calculations keep their values and report a reason. The same option
  enables custom display text through `Field.GetFormattedValue` and formatted
  appearances without changing raw values. (1ygw.2)

- **Read dynamic XFA pages without converting the PDF.** `doc.GetXfaPages()`
  shares the form converter's layout for text extraction and raster output.
  Dataset edits refresh the next snapshot. OPM Form 1644 yields two readable
  pages while its original placeholder and XFA packets stay intact. (1ygw.1)

- **Inline flex and grid in HTML table cells.** Inline boxes contribute to
  column fitting and use the resolved cell content width. The boxes retain
  their geometry, text, and links on continuation pages. See the
  [print layout checks](docs/superpowers/notes/2026-12-12-html-print-fidelity.md#reproduce-the-print-checks). (f2jz.11)

- **Filing page breaks, links, and legacy tables.** HTML import honors
  explicit page breaks before empty and populated blocks. Fragment links
  reach printed `id` and `a[name]` targets. Table sizing preserves declared
  percentage columns and legacy cell padding and spacing, including zero
  padding in narrow cells. The full R.R. Donnelley filing and an excerpt
  were remeasured against Chrome print. (f2jz.10)
  [HTML print checks](docs/superpowers/notes/2026-12-12-html-print-fidelity.md) ·
  [Filing measurements](docs/superpowers/notes/2026-12-09-rrd-filing-fidelity.md)

- **Positioned HTML print continuation.** Oversized transformed and absolute
  boxes can split across pages with their links and widgets. Inline text
  supports relative offsets, and an absolute box can use its source position
  when both insets on an axis are automatic. Fixed and sticky placement and
  `z-index` drawing order were checked against Chrome print output. (f2jz.9)

- **Extended grid layout in HTML-to-PDF.** Grids support named lines and
  template areas, inline placement, subgrid tracks, and `auto-fill` and
  `auto-fit` repetition. Oversized grid rows and bands crossed by spanning
  items can continue across pages. Chrome print fixtures cover the new
  placement and pagination cases. (f2jz.8)

- **Inline flex and flex fragmentation in HTML-to-PDF.** Inline flex
  containers participate in text lines. Flex rows can align their first or
  last baselines and continue over pages when an entire row is too tall.
  Blocks beside floats use the available width. Geometry and page breaks were
  checked against Chrome print output. (f2jz.7)

- **Positioned and transformed HTML boxes.** Printed text and link hit areas
  follow two-dimensional CSS transforms and relative or absolute placement.
  The opt-in `interactiveForms` option creates live text fields and checkboxes
  with transformed widget appearances. A rotated widget's rectangle was
  checked against Chrome print layout. (f2jz.4)

- **Grid layout for HTML-to-PDF.** Block grids support fixed and fractional
  tracks, gaps, automatic placement, and numeric lines and spans. Rows can
  move between pages, with rows crossed by a spanning item moving together.
  Item positions and sizes were checked against Chrome print layout. (f2jz.3)

- **Flex layout for HTML-to-PDF.** Block flex containers support rows and
  columns, wrapping, gaps, ordering, growth, shrinkage, and alignment.
  Wrapped rows can advance to another page. Item geometry was verified against
  measured Chrome print-media layout. (f2jz.2)

- **Stylesheet fonts for HTML import.** Static `@font-face` rules select
  embedded or caller-supplied font bytes by family, weight and slant. The
  chosen font supplies both the layout metrics and the glyphs saved in the
  PDF. (f2jz.1)

- **[Distinct XFA page masters in whole-document merges](README.md#merge-compatible-xfa-forms).** Compatible forms
  can keep their own page sizes, content areas and bound master fields.
  Each input starts on a fresh page. A conflict that would change pagination
  or field placement raises `UnsupportedFeatureError`. (qgqh.7)

- **[Streaming file merges](README.md#merge-pdf-files-on-disk).** `mergePdfFiles(inputPaths, outputPath, options?)` copies
  unchanged streams directly from disk for ordinary full saves with at least two
  regular inputs totaling at least 64 MiB and a distinct output.
  [Repeated input paths](docs/superpowers/notes/2026-12-19-whole-document-merge.md#merge-the-same-file-twice)
  count toward that total each time.
  [qpdf verified the page order and image contents](docs/superpowers/notes/2026-12-08-stream-file-merge.md)
  in a 2,147,484,831-byte output produced at 221 MiB peak
  process RSS on Windows x64. (qgqh.6)

- **[Streaming output for ordinary full saves](README.md#write-a-pdf-to-disk).** `Document.WriteTo(path)`
  copies unchanged file-backed streams in chunks of up to 1 MiB and records
  their objects' offsets as it writes. The destination is replaced after the
  staged PDF is flushed. On Windows x64, qpdf validated a 2,147,484,284-byte
  output produced at 227 MiB peak process RSS. (qgqh.5)

- **[Seekable input for large PDFs](README.md#read-and-write-large-pdfs).** `Document.OpenFile` reads regular files
  of 64 MiB or more in bounded windows. Call `doc.Close()` to release the file
  after reading or saving. With a 192 MiB unread stream on Windows x64, opening
  the file and inspecting metadata peaked at 106 MiB RSS, compared with
  301 MiB when opening the same PDF from bytes. (qgqh.4)

- **Placement-specific redaction for tagged Forms.** A repeated Form can now
  retain its accessible text on one draw while another draw is partially
  redacted. The edited draw gets its own structure-parent key. Marked-content
  references identify the correct page and stream after a full save.
  See [repeated Forms](README.md#accessibility-text-and-repeated-forms)
  and the [saved PDF checks](docs/superpowers/notes/2026-12-16-redaction-coverage.md). (cid0.3)

- **[Group 3 bilevel TIFF export](README.md#choose-tiff-compression).** Set `mode: 'bilevel'` and `compression: 'g3'`
  on page or document exports for importers that require one-dimensional CCITT
  T.4. Java ImageIO verified Compression 3, T4Options 0 and every scanline of two
  odd-width pages, including the transition between strips.
  [Compare the same packed rows](docs/superpowers/notes/2026-12-18-raster-output.md#compare-a-nine-pixel-frame)
  across Group 3, LZW and PackBits. [Check frame order](README.md#check-tiff-frame-order)
  when the selection contains duplicates. (cb4g.2)

- **[LZW and PackBits TIFF export](README.md#choose-tiff-compression).** Use `compression: 'lzw'` or
  `compression: 'packbits'` with `page.ToImage({ format: 'tiff', ... })` or
  `doc.ToTiff()` for importers that require those encodings. Java ImageIO
  verified [Compression values 5 and 32773 and every pixel](docs/superpowers/notes/2026-12-18-raster-output.md#verify-tiff-compression)
  on both pages of each export.
  (cb4g.1)

- **Verify historical Adobe PDF signatures.** `VerifySignatures()` recognizes
  `adbe.x509.rsa_sha1` and `adbe.pkcs7.sha1` and reports the SHA-1 byte-range
  digest algorithm separately from signature validity and certificate
  trust. Both [historical formats](README.md#verify-historical-adobe-signatures)
  are verification-only. Four independent OpenSSL fixtures cover both forms
  of `/Cert` and CMS signatures with and without signed attributes. (m8ye.1)

- **Exchange bookmark trees with Java's PdfBookmarkEditor.** Import appends
  bookmarks in their original order, and export preserves titles, hierarchy
  and local page numbers. By default a [conversion loss](README.md#exchange-bookmarks-with-java)
  withholds the XML or blocks the entire append. Review each path before
  retrying with `allowLoss: true`. Cross-library fixtures exercise
  both directions. (n4mi.4)

- **Identify and remove content stamps after reopening a PDF.** Assign a
  nonempty string or safe integer as `stampId` when placing text, an image, or
  a page stamp. `page.GetContentStamps()` lists identified placements in paint
  order. `page.RemoveContentStamps(id)` removes matches from that page and
  returns the number removed. [An ID can span several kinds](README.md#remove-content-stamps-by-id).
  String and numeric IDs remain distinct. (n4mi.3)

- **Inspect embedded PDF destinations in links and bookmarks.** Read and
  write nested attachment paths, page views and named destinations. An
  explicit [`ResolveEmbeddedDestination` call](README.md#inspect-an-embedded-pdf-destination)
  follows in-memory attachments and reports the zero-based step and reason
  for an unresolved target. External files stay unopened. (n4mi.2)

- **Author and inspect layer controls, hide/show actions and named viewer commands.**
  Links, bookmarks, buttons and field triggers can point to specific layers,
  annotations and fields. Reopening a [layer control](README.md#control-layer-and-annotation-visibility)
  preserves repeated operands, operation order and the viewer’s radio-group
  policy. (n4mi.1)

- **Recalculate imported worksheet totals after an input edit.** With
  `interactiveForms: true`, PDF viewers that support calculation actions
  update arithmetic, `SUM` and `IF` formulas in dependency order, including
  cross-sheet references. Unsupported and circular formulas keep their cached
  values and appear in the [import diagnostics](README.md#review-worksheet-formula-diagnostics).
  See the [PDF.js edit results](docs/superpowers/notes/2026-12-04-live-worksheet-formulas-verification.md). (bd9s.2)

- **Import worksheets as interactive PDF forms.** `AddXlsx(bytes, { interactiveForms: true })`
  places editable numeric inputs and read-only formula results on their worksheet
  pages. Saved appearances show the initial values with scripting disabled.
  Field names use the sheet index and cell address and remain unique across
  repeated imports. See the [worksheet guide](README.md#import-worksheets-as-interactive-forms)
  and [saved field checks](docs/superpowers/notes/2026-12-16-interactive-worksheet-forms.md). (bd9s.1)

- **Save large PDFs with a balanced page tree.** Pass `balancePageTree: true`
  to `Save`, `SaveAsync` or `WriteTo` to group pages by subtree. Readers can
  use page counts to skip groups during lookup. The option preserves page order,
  inherited attributes and destinations in the standalone output. The
  [opt-in tree](README.md#balance-the-page-tree-on-save) limits nodes to
  32 children and leaves the open document's tree intact. (y8zk.5)

- **Cut selected pages into unequal horizontal bands.** `doc.PreviewPageSlices(cuts)`
  reports each band before `doc.SlicePages(cuts)` creates a new document.
  Distances are measured down from the displayed top edge of the CropBox,
  including on rotated pages. Slices clip visible annotation appearances and
  retain the original page content in their streams. Links and bookmarks
  targeting a cut page point to its [first band](README.md#slice-pages-at-unequal-heights). (y8zk.4)

- **Stack two or three text columns on one page.** `page.AnalyzeColumns()`
  previews each column's translation. `page.StackColumns()` keeps lines intact
  and moves their highlights, so text extracts down each column in sequence
  after reopening. [Mixed layouts and overflowing stacks](README.md#stack-columns-on-a-page)
  return an empty column list and a skip reason. (y8zk.3)

- **Compact an adjacent pair of sparse text pages.** `doc.AnalyzePagePair(1)`
  previews a merge of pages one and two, and `doc.CompactPagePair(1)` removes the second
  page when its entire body fits. Text keeps its original fonts and order,
  and supported notes, links and navigation targets follow it. The
  [pair report](README.md#compact-two-adjacent-pages) gives the original
  page numbers and a translation or skip reason. (y8zk.2)

- **Preview and close gaps on simple text pages.** `page.AnalyzeGaps()` reports
  where each block would move and why content was skipped. `page.CompactGaps()`
  closes oversized gaps to the page's measured body spacing while preserving
  headers, footers and text order. The [gap report](README.md#preview-and-close-gaps-on-a-page)
  distinguishes the amount closed at one gap from the cumulative shift. (y8zk.1)

- **Keep path-drawn plots in editable exports.** The [shared detector](README.md#keep-plots-in-editable-exports)
  prefers tagged figure bounds and groups nearby painted paths on untagged
  pages within a bounded search. Semantic HTML, Markdown and flow DOCX
  include detected plots as cropped PNGs, including plots on rotated
  pages. [The two-bar example](docs/superpowers/notes/2026-12-19-reflow-figures.md#vary-the-gap-between-two-bars)
  shows how spacing affects recognition. Labels inside the crop travel
  with the artwork. Surrounding captions and body text stay editable.
  Markdown import honors a PNG's declared
  physical resolution so the plot round-trips at its original size. (6q7v.1, 6q7v.2)

- **Evaluate supported XFA events during conversion.** Pass
  `{ evaluateEvents: true }` to recalculate totals, change field visibility,
  and set repeated row counts. The conversion report identifies the affected
  event when a calculation or layout change cannot be applied. (vdp9.4)

- **Recover saved XFA totals during conversion.** When a field has no bound
  dataset value, conversion reads its saved scalar from the matching form
  instance. Explicit blanks and zeroes survive conversion, and the template
  still supplies the reset default. (vdp9.3)

- **Edit native XFA dataset values.** `SetXfaDatasetValue` and
  `SetXfaDatasetImage` use the reader's indexed paths to update one saved
  occurrence in a packet array or single XDP stream. Hybrid PDFs retain the
  AcroForm field's own value and appearance. (vdp9.2)

- **Read native XFA dataset fields.** `doc.GetXfaDatasetFields()` returns
  stored values and their bound template names in both XDP streams and packet
  arrays. Zero-based path indices distinguish repeated fields, including ones
  with identical text, across a save and reopen. (vdp9.1)

- **Export styled PDF tables to a single Excel worksheet.** `presentation: true`
  carries recovered fills, header emphasis, alignment, and cell pictures into
  table exports. `stackTables: true` stacks the selected tables with a blank
  row between them and shifts merged ranges and pictures to their destination
  cells. Both options work with native value inference. See the
  [stacked table example](README.md#style-and-stack-tables) and
  [independent workbook checks](docs/superpowers/notes/2026-12-16-static-spreadsheet-conversion.md) (`zn6r.4`).

- **Export native Excel values from PDF tables.** Pass `inferTypes: true` to
  `ToXlsx` or `ToXlsxAsync` to export plain numbers, Booleans, percentages and
  ISO dates for calculations and sorting. Decimal and percentage formats keep
  their displayed precision. Leading-zero IDs, ambiguous dates and formula-like
  strings stay literal. See the [value and format examples](README.md#infer-native-excel-values)
  (`zn6r.3`).

- **Import Excel worksheets as static PDF pages.** `Document.AddXlsx` appends
  visible sheets in workbook order, paginates rows and merged cells, and places
  supported PNG and JPEG pictures at their worksheet anchors. It preserves
  basic cell formatting and returns the new pages and [import diagnostics](README.md#review-import-diagnostics).
  The reader resolves worksheet relationships, shared and inline strings,
  sparse cells and cached formula results (`zn6r.1`, `zn6r.2`).

- **Target PDF/X-1a:2001 or PDF/X-3:2002 for press delivery.** Pass
  `'1a:2001'` or `'3:2002'` to `ConvertToPdfX` and `ValidatePdfX`.
  The unqualified conversion targets keep their 2003 defaults. Qoppa's
  edition-specific profiles passed four saved samples, including RGB artwork
  explicitly converted to CMYK and a color-managed Lab job. The original
  [Ghostscript X-1a sample](test/fixtures/pdfx/PROVENANCE.md#check-the-x-1a-declaration)
  passes the family check but lacks the two entries required together
  for 2001 output. [Compare the saved declarations](README.md#compare-the-two-x-1a-conversion-targets)
  for each target (`z9l5.4`, `ww8`).

- **Import animation frames as PDF pages and export lossless WebP.**
  `AddImagePages` composites GIF frames in the base package. Set
  `webpExecutable` to an ImageMagick 7 executable with WebP support to import
  animated WebP or render a page with `ToImage({ format: 'webp', webpExecutable })`.
  Frame selection preserves source order and transparency (`z9l5.3`).

- **Import scans at their recorded physical size.** `AddImagePages` and
  `AddImagePagesAsync` accept `dpi: 'metadata'` for per-axis density and
  `honorExifOrientation: true` for JPEG rotation and mirroring. Each TIFF
  frame uses its own resolution. Oriented JPEGs keep their original compressed
  bytes, and a quarter turn swaps the page dimensions. (z9l5.2)

- **Check image resolution at each printed size.** `page.GetImagePlacements({ minDpi })`
  reports both DPI axes and the page bounds for every image draw, including inline
  images and draws inside nested forms. A logo drawn twice can pass at one size
  and fall below the requested resolution at the other. (z9l5.1)

- **Validate answers before filling an AcroForm.** `Document.ExportAnswerSchema()`
  exports a Draft 2020-12 schema with required editable keys, checkbox booleans,
  radio exports and choice values. A multiselect accepts a single export or an
  array, and an editable combo accepts free text, matching the field setters.
  (iq3v.2)

- **Export an AcroForm template independently of its answers.**
  `Document.ExportFieldInventory()` returns a versioned snapshot of terminal
  field names, types, effective flags and input settings. Choice entries preserve
  both the label a user sees and the value a service submits. Text fields
  report length limits inherited from their ancestors. Field enumeration
  follows unnamed groups, and radio and checkbox fields resolve inherited
  button export strings. (iq3v.1)

- **Archive selected pages, segments and renders.** `ExportPageArchive` packs
  editable page PDFs, split results or raster images into a deterministic ZIP.
  `ReadPageArchive` checks the versioned manifest, member sizes and hashes.
  The manifest records source pages in output order, including repeats (2fen.4).

- **Round-trip attachment archives.** `ExportAttachmentArchive` and
  `ImportAttachmentArchive` preserve document-level embedded files, filenames,
  aliases, MIME types, descriptions, PDF dates and catalog associations in a
  versioned ZIP. Import validates all payloads and limits before applying its
  `error`, `skip`, or `replace` collision policy (2fen.3).

- **Export word and search records with context.** `ExportTextRecords` and
  `ExportTextRecordsCsv` include source page numbers, offsets into assembled
  page text, Unicode context and line bounds. Callers can enumerate words
  or pass a literal or regular-expression query. (2fen.2)

- **Export mixed content in reading order.** `ExportReadingOrder` returns
  versioned headings, paragraphs, lists, tables and figures with source-page
  bounds and tagged or inferred provenance. Figure alt text and optional
  deduplicated image files travel with the records. (2fen.1)

- **Dither bilevel PNG and TIFF output.** Opt into Floyd–Steinberg error
  diffusion to retain the appearance of gray tones in a 1-bit raster,
  including multi-page Group 4 TIFF. Plain thresholding remains the default.
  (kcap.3)

- **Render a labeled contact sheet from selected pages.** `ToContactSheet`
  composes one PNG, preserves selection order and repeats, and captions tiles
  with their source page labels or numbers. The complete grid is checked against
  the canvas pixel limit before rendering. (kcap.2)

- **Compare selected page pairs with masked regions.** `CompareRendering`
  can match pages across an insertion and ignore variable headers. The
  changed-area allowance applies to each pair's unmasked pixels. Counts,
  regions and PNG highlights still show body edits within the allowance. (kcap.1)

- **Clean scanned sheets and extract spreads or grid cells.** Preview the
  source-space box for each output page, remove explicitly selected visual
  duplicates, and trim to ink with padding. Grid extraction follows the
  displayed rotation and clips visible stamp and field appearances to each
  cell. Ordinary cleanup keeps fields editable. See the [preview and grid
  examples](README.md#clean-scans-and-extract-grid-cells) and the
  [saved PDF checks](docs/superpowers/notes/2026-12-16-scan-workflows.md). (q13b.3)

- **Split a document into chapters or batches.** `Document.SplitBy` accepts
  bookmark destinations at a chosen depth, literal or regex text matches and
  blank separator sheets. Blank sheets are omitted by default and can be
  retained with either neighbor. Each result includes its original page
  numbers and an editable document copied with `ExtractPages`. See the
  [separator policies](README.md#split-documents-into-segments). (q13b.2)

- **Inspect scanned pages before splitting or cropping.** `Document.InspectScans`
  reports ink bounds, blank-page candidates and groups of pages with identical
  rendered pixels. Near-white noise is ignored for blank detection by default.
  [Duplicate groups](README.md#inspect-scanned-pages) require equal pixel
  dimensions and identical RGB bytes at the chosen resolution. Hidden OCR
  text can differ between copies. (q13b.1)

- **Add links to existing PDF text.** Preview URL, email and phrase matches,
  then apply links over the matched glyphs, including rotated text. Exact
  destination matches are skipped on repeat runs. Retargeting an existing
  link requires an explicit replacement option. (wfgf.5)
- **Audit local PDF navigation after assembly.** `ValidateNavigation` and
  `ValidateNavigationAsync` identify broken named targets, dead page references,
  malformed destination views and action cycles by rule and source path.
  Both methods inspect the document without opening external targets. (wfgf.4)
- Page extraction, merge, append and insert preserve layer controls, default
  visibility and explicit page labels. Extraction also copies the source Info
  dictionary. New merges start without Info, and insertion into an existing
  document retains its Info. (wfgf.3)
- **Editable AcroForms survive page extraction and merge.** Editing a field
  after extracting a page updates its copied widgets, including repeated
  copies of the page. When merging forms, colliding names receive numeric
  suffixes so each input's value can be edited independently. (wfgf.2)

- **Local navigation survives page extraction.** `ExtractPages([2, 3, 2])`
  now keeps explicit self-links on each copy of page 2. Links from page 3,
  bookmarks and named destinations targeting page 2 lead to output page 1.
  Extraction also keeps unreferenced destination names and bookmark headings
  with surviving children when their own target was omitted. (wfgf.1)

- **Supply a shaping engine for an embedded font.** Pass a synchronous `shaper` to `AddFont` or `AddFontFile` to provide glyph positions for measurement and drawing. Returned clusters guide wrapping and font fallback, and PDF marked content preserves logical text for extraction. The callback can delegate individual scripts to the built-in engine. Devanagari and Khmer positioning is checked against pinned HarfBuzz fixtures (hq72.2).

- **Choose fallback fonts for complete text clusters.** Pass `fallbackFonts` when measuring, stamping or wrapping page text to keep a base letter and its marks in one face. If every face lacks part of a cluster, the call raises `UnsupportedFeatureError` before drawing (hq72.1).

- **Node file helpers can create outputs exclusively.** Pass
  `{ overwrite: false }` to reject an occupied name with `EEXIST`, even when
  writers race. The original 18 output helpers flush a temporary sibling
  before publishing each file. [Exclusive creation](README.md#create-a-file-only-if-the-name-is-free)
  requires hard links. [Earlier files in a batch](README.md#handle-partial-batches)
  remain available if a later output fails. (cqzf.4)

- **Copy exact XMP packets and clear metadata independently.** `GetXmpRaw()` and `SetXmpRaw(bytes)` preserve packet encoding and padding. `ClearInfo()` and `ClearXmp()` remove one metadata store at a time. Raw writes leave synchronization to `SyncMetadata`, and a cleared Info entry stays absent in the latest revision after an incremental save (6x6h.6).

- **Flatten transparency on selected pages.** `Document.FlattenTransparency` rasterizes the chosen pages at the requested DPI. It keeps searchable text by default and can produce image-only content. The report lists affected pages and explains skips, including any document with a filled or empty signature field (6x6h.5).

- **Opt in to font embedding during PDF/A and PDF/UA conversion.** Register a font folder and pass `embedFonts: true` to embed compatible simple and composite fonts. The conversion report lists embedded faces and explains refusals, including incompatible advances and restricted font permissions. PDF/A-1 can supply a missing subset CIDSet from verified usage. Both converters can reconcile a CMap writing-mode declaration while preserving its mappings (6x6h.4).

- **Assemble or replace a hybrid invoice.** `Document.BuildHybridInvoice(xml, options?)` packages caller-supplied Factur-X or ZUGFeRD XML on a copy of an unencrypted document. It preserves the XML bytes, writes the associated file and XMP extension schema, and returns the exported PDF with its PDF/A-3 validation report (6x6h.3).

- **Read Factur-X and ZUGFeRD invoice envelopes.** `Document.ReadHybridInvoice()` returns the embedded XML bytes and the invoice profile. It checks the CII guideline against invoice XMP and reports ambiguous or contradictory attachments. Extraction matched qpdf byte for byte on modern EN 16931 and legacy BASIC invoices (6x6h.2).

- **Associated files and PDF/A-3 repair.** Attachments accept typed relationships and catalog associations can be read through `GetAssociatedFiles()`. Conversion preserves file bytes and shared references across the name tree, annotations and catalog. It supplies missing MIME and relationship defaults and reports malformed metadata, including invalid file dates. Replacing a named attachment now releases its old catalog association when it has no other owner (6x6h.1).

- **Read-only OCR for scanned and signed PDFs.** `Document.RecognizeText` returns text, clipped image boxes and PDF coordinates for each selected page while preserving the document and its signatures. It accepts the same OCR engines, page selectors and resolution as `MakeSearchable` (1t5g.5).

- **Caller-owned page pixels and custom backdrops.** `Page.ToPixels()` and `Page.ToPixelsAsync()` expose packed 8-bit RGBA for direct compositing. Raw and encoded exports can start from a caller-supplied RGB or RGBA color, so PDF blend modes see that color during painting (1t5g.4).

- **HTML and SVG asset bundles.** Export selected pages in caller order with shared images and fonts under content-based filenames. Split HTML resolves page links and can include bookmark navigation. SVG and fixed HTML vector backdrops render function and mesh shadings as transparent patches at configurable DPI (1t5g.3).

- **Distribute a text comparison as a PDF.** `Document.CompareMarkup` marks
  changes on an independent source or destination copy, with one quad per
  changed line and caret notes where unchanged text provides an anchor.
  `comparisonToPdf` writes a searchable, paginated report from the same
  comparison, including changes on pages present in only one input. (1t5g.2)

- **Inspect the original PDF before recovery.** `Document.Preflight(bytes, { limits })`
  reports structural damage even when opening the same bytes can recover every page.
  Callers can distinguish malformed input, unsupported checks and the exact resource
  limit that stopped inspection. (1t5g.1)

- **Export PDF pages as editable Excel worksheets.** Pass `mode: 'pages'`
  to `ToXlsx` or `ToXlsxAsync` for positioned text and anchored pictures
  on one sheet per selected page, including blank pages. Numeric-looking
  text keeps its spelling. Repeated pictures share encoded media. See
  [page worksheets](README.md#export-pdf-pages-to-excel) and
  [picture limits](README.md#xlsx-picture-limits). (cfgh.3)

- **Export detected PDF tables to XLSX.** `ToXlsx` and `ToXlsxAsync`
  preserve literal text and merged cells by default, join continuations on
  adjacent selected pages and name nested sheets after the parent cell.
  [Omission reports](README.md#interpret-export-diagnostics) identify
  repeated headers and PDF-specific metadata at their source. See the
  [workbook checks](docs/superpowers/notes/2026-12-16-pdf-to-xlsx.md). (cfgh.2)

- **Edit tagged tables in reading order.** `Table.Remove()` releases the table's marked-content IDs, and `Table.Replace(builder)` writes the new cells and header scopes at the original structure-tree position. Both operations preserve unrelated tagged content and reject edits that would leave a surviving reference to a removed cell. Replacement cells record their layout bounds for subsequent edits. (kprh.7)

- **Edit rotated detected tables in place.** `table.Remove()` and
  `table.Replace(builder)` check ownership along the detected table axes.
  Replacement retains the table's angle, anchor, and width, including the
  placement of clickable links. (kprh.6)

- **Remove all text drawn on a selected page.** `page.RemoveAllText()` strips
  text-show operators and matching marked-content `/ActualText`, including
  inside shared Forms. Graphics and images retain their original operators.
  A clipping text show rejects the edit before the page changes. (kprh.5)

- **Remove or replace a detected table in place.** Single-page table results
  expose `Remove()` and `Replace(builder)`. Replacement reuses the original
  position and width. Ambiguous ownership and redraw failures leave the page
  intact. (kprh.4)

- **Edit a single text occurrence or align an extracted paragraph.**
  Fragments returned by `GetTextFragments()` can replace, restyle, or move
  their source text while preserving the following pen position. Paragraphs
  returned by `GetParagraphs()` can align their existing lines within their
  original bounds. Source checks catch stale handles before writing. (kprh.3)

- **Extract report columns and follow paragraphs across pages.** `page.GetText()`
  now offers raw drawing order, a fixed-pitch grid, and glyph clipping to a
  rectangle or the visible page. `GetParagraphs()` on a page or document can
  join prose across column and page breaks on request. Each continuation keeps
  its own page number, bounds, and lines. (kprh.2)

- **Read and search marked-content replacement text.** Pass `{ actualText: true }` to `page.GetText()` or `page.Search()` to read the text a PDF author supplied for a glyph or marked sequence. A match on part of a replacement returns the entire span’s painted glyphs and one box per physical line, including when a Form is drawn in several places. (kprh.1)

- **Style review annotations and label printed sheets.** Drawing annotations
  support dashed borders and signed line leaders. FreeText supports standard
  and embedded fonts, insets and cloudy borders. Links expose activation
  highlighting and border width. Page-information marks can label selected
  pages with a page number and an optional timestamp. (4qhc.5)

- **AutoTag recognizes lists, bookmark headings and repeated page furniture.**
  Use bookmark depth or explicit font-size thresholds for heading levels.
  Bullet and numbered items retain their labels, bodies and nested lists in
  reading order. Opt-in header, footer and text-watermark matching keeps the
  original ink visible while excluding decoration from the structure tree. (4qhc.4)

- **AutoTag links, form widgets and annotations in reading order.** AutoTag sets
  structure-based tab order on pages with annotations. A link appears under the
  paragraph, heading or table cell containing its anchor. Unmatched annotations
  follow in their original page order. Forced runs reuse existing annotation
  tags, and `report.annotations` counts newly attached annotations. (4qhc.3)

- **Edit bookmarks without losing their actions.** `OutlineItem.Action` accepts the
  same five action kinds as a link annotation. Renaming or restyling a bookmark
  in its source document preserves its original action, including unknown action
  kinds, named GoTo targets and chained actions. A bookmark and the catalog
  open action can still share a destination after resizing a page. Resizing
  also updates a catalog open destination stored as a dictionary. (4qhc.2)

- **Resize pages together with their links and annotations.** `doc.ResizePages([1, 3], box)`
  fits each selected page to the target rectangle using its own CropBox. A link on
  another page and a bookmark can share the same destination and still land at
  the correct coordinates after saving. The batch validates before editing. (4qhc.1)

- **Open PubSec PDFs with external RSAES-OAEP keys.** Synchronous and
  promise-based providers can opt into `rsa-oaep` and receive the validated
  hash, MGF1 hash, and label. OpenSSL envelopes cover SHA-1 and SHA-256 with
  matching MGF1 and an empty label. See the [provider options](README.md#open-a-pubsec-pdf-with-an-external-key)
  and [interoperability checks](docs/superpowers/notes/2026-12-16-protected-document-interoperability.md).
  (chp0.16)

- **Open PubSec PDFs with promise-based RSA key providers.** Supply
  `keyTransportAsync` to `Document.OpenAsync`. Incremental `SaveAsync`, signing,
  timestamping, DSS collection, and verification reauthenticate the relevant
  byte images with the retained provider and load limits. (chp0.15)

- **Open Go-produced AES-256 PubSec PDFs.** The recipient envelope can use
  AES-256-CBC with a 32-byte content key and a 16-byte IV. Both local RSA
  private keys and external RSA key transport providers can open these
  documents. The Go fixture verifies page text and recipient permissions.
  (chp0.17)

- **Sign a newly authored PDF with password encryption.** Pass `encrypt` to
  `Sign` or `Certify` to create an encrypted base in memory and append the
  signature in the same operation. `Save()` returns the sealed bytes and
  `VerifySignatures()` can reopen them with the retained credential. A failed
  signing attempt leaves the draft available to retry. (chp0.11)

- **Open PubSec PDFs with external RSA keys.** Supply a recipient certificate
  and a synchronous RSAES-PKCS1-v1_5 key transport provider. The provider
  unwraps the AES-128 CMS content key for a matched recipient. Incremental
  saves and signature verification reuse the credential when reopening
  encrypted revisions. Covered by a Go-produced AES-128 PDF. (chp0.10)

- **Discover revocation endpoints through an opt-in transport.**
  `VerifySignatures` can try OCSP and complete direct-issuer CRLs advertised
  by a verified signer. The caller supplies exact allowed origins and a
  streaming transport. Discovery uses HTTPS by default and shares deadline,
  attempt, and concurrency limits across signers. Existing evidence is
  evaluated first. (chp0.9)

- **Inspect PDF versions and migrate to PDF 2.0.** `doc.Version` reports the
  effective version and `doc.ID` reads the trailer identifier pair.
  `ConvertToPdf20()` moves legacy metadata to XMP, removes deprecated entries,
  and reports each change. It rejects incompatible profile claims, legacy
  encryption, and rewrites that would invalidate digital signatures. (chp0.4)

- **Open legacy encrypted PDFs with the owner password.** `Document.Open`
  accepts either credential for R2–R4 RC4 and AES-128 files. It reports the
  same stored permissions for both and preserves both credentials when
  saving with the original encryption. V4 uses a 128-bit file key when the
  top-level encryption dictionary omits `/Length`. (chp0.3)

- **Check signed PDF byte coverage and appended data.** Signature and document
  timestamp verification now report structural findings for malformed ranges,
  ambiguous signature dictionaries, and unsigned bytes after the last verified
  PDF footer. Cryptographic verification and permission checks retain their own
  verdicts. (eent.3)

- **Review changes to signed PDF page appearances.** Opt in with
  `VerifySignatures({ shadowAnalysis: true })` to get page-level hide,
  replace, and hide-and-replace findings for each verified signature.
  The analysis compares the signed and current renders, including annotation
  appearances, and reports evidence of overlays. (eent.2)

- **Summarize content changed after the latest PDF signature.** When that
  signature verifies, `VerifySignatures()` adds `unsignedContent` to its report,
  grouping recorded changes by affected page, annotation, widget, and field. (eent.1)

- **Export selected page paths to SVG.** `page.PathsToSvg(paths)` draws the
  supplied snapshots in one standalone SVG. It preserves their page positions
  in the rotated CropBox and uses their recorded geometry and paint. Path
  extraction also preserves the closing edge when a segment follows a closed
  subpath. (s2i2.3)

- **Edit individual page paths.** `GetPaths()` returns `EditablePagePath` handles
  with `Remove`, `Recolor`, and `Transform`. Recoloring preserves the surrounding
  graphics state and clipping. Transforms use the path's local coordinates.
  Editing a repeated Form draw copies only the selected invocation chain.
  (s2i2.2)

- **Addressable page paths.** `PagePath.Addr` gives the inclusive operator
  span, including paths built across content streams, and records which
  Form XObject draws led to the path. Repeated draws can be identified
  individually. The existing `addr` still identifies the terminal operator.
  TypeScript callers constructing `PagePath` objects supply `Addr` as well.
  (s2i2.1)

- **Prepress printer marks.** `Page.AddPrinterMarks` adds trim and bleed
  marks, all-colorant registration targets, and CMYK tint bars as printable
  annotations or page content. Individual constructors place marks by
  corner, side, or rectangle. The media grows around the original artwork
  and retains the trim and bleed boundaries. (k4h1.4)

- **Rectilinear annotation measurements.** Lines, polylines, and polygons accept
  a `measure` creation option and expose a writable `Measure` property. The
  PDF dictionary carries the scale ratio, separate axis calibrations, and
  ordered unit formats for distance and area. (k4h1.3)

- **Annotation review states.** `Annotation.AddStateReply` creates an authored
  state record on the same page. `TextAnnotation.State` and `StateModel`
  read and edit the record, including the defaults for the Marked and Review
  models. Each update can link to the preceding reply to retain the reviewer's
  history. (k4h1.2)

- **Annotation reply threads.** `Annotation.AddReply` creates a text reply on
  the parent annotation's page. `InReplyTo` and `ReplyType` read and edit reply
  and group relationships, including documents whose annotations omit `/P`.
  Links are checked against live page membership and survive saving or copying
  pages. Removing a parent detaches surviving replies. (k4h1.1)

- **PostScript and EPS page import.** `Document.AddPostScript(bytes, options?)`
  synchronously appends vector, image and extractable-text output from the
  bounded interpreter, with explicit supplied fonts and a fresh job budget on
  each call. EPS uses outer DSC integer/HiRes bounds, preserves its fractional
  origin at one point per point and skips DOS TIFF/WMF previews. A fixed EPS
  device neutralizes every `showpage` route. Resources and pages are staged so
  any parse, unsupported-feature or policy failure preserves existing live page
  handles and signed output. Imported pages override inherited crop and rotation,
  and EPS resets retain their host defaults even after restoring captured graphics
  state. Regression tests reproduce the former installer's
  leaked objects and dirty signature cache. (lw8w.4)

- **PostScript resource policy fields.** `LoadLimits` now accepts
  `maxPostScriptOperations` (10,000,000 by default) and
  `maxPostScriptVmBytes` (128 MiB by default) for the internal language core.
  Work includes scanning and bulk operations; accounted allocation includes
  stacks, frames and save journals, with no refund after discard or restore.
  Hostile-input tests check exact boundaries and propagation through language
  error handlers. Each field can be raised or disabled with the existing
  `.with(...)` policy. A public PostScript import API belongs to later work.
  (aspose-pdf-foss-for-ts-lw8w.1)

- **Vertical text survives transparency flattening.** Opt-in PDF/A-1
  transparency conversion now handles pages containing vertical writing. Its
  invisible text layer uses an embedded `Identity-V` glyphless font with
  per-glyph advances, preserving source font sizes, Unicode sequences,
  mixed-direction reading order and selection geometry. Tests cover varied
  metrics and spacing, transformed forms, rotated crop boxes, saved-file
  validation and cancellation after a complete page. (izia)

- **[Document thumbnails](README.md#render-page-thumbnails).** `doc.ToThumbnails({ maxSize })`
  and `ToThumbnailsAsync` return one encoded image per page in order.
  The longer side of the rotated viewport reaches the requested pixel size,
  even on small pages. The other side rounds to at least one pixel.
  Tests decode the images and check ink, crop boxes, rotation, invalid
  viewports, cancellation and resource limits. (nh1t.6)

- **[Plain-text import](README.md#render-plain-text).** `AddPlainText` and
  `AddPlainTextAsync` append pages using Courier by default. Indentation,
  tab stops, blank lines and empty form-feed sections survive pagination.
  Missing glyphs in a later section fail before any pages are allocated.
  `textFileToPdf` accepts embedded font bytes and decodes strict UTF-8 by
  default. A Unicode BOM takes precedence over a supplied encoding.
  File tests verify that rejected input leaves the destination intact. (nh1t.5)

- **[Brotli stream filters](README.md#save-streams-with-brotli).** The reader
  decodes `/BrotliDecode` chains and TIFF or PNG predictors under the
  document's resource limits. `Save({ streamFilter: 'BrotliDecode' })`
  re-encodes eligible streams and declares the PDF Association extension
  on the PDF 2.0 output catalog. Readers need extension support. PDF/A and
  PDF/X conversions leave unsupported Brotli streams unresolved. Tests
  check early refusal of an 8 MiB expansion and reopen classic, compressed
  and encrypted output with the other extension entries intact. (nh1t.4)

- **[Selectable OpenType features](README.md#choose-opentype-features).**
  Shaped embedded text accepts boolean feature tags for old-style figures,
  small capitals, stylistic sets, ligatures and kerning. Rich spans
  inherit block selections by tag and shape independently. Measurement,
  wrapping, table sizing, links and decorations follow the selected glyphs.
  Tests check glyph IDs and advances, then extract distinct source strings
  sharing one outline through separate character codes. (nh1t.3)

- **[PDF/A-1 transparency flattening](README.md#flatten-transparency-for-pdfa-1).**
  `ConvertToPdfA('1b', { flattenTransparency: true })` rasterizes eligible
  pages at 150 DPI. Supply `{ dpi }` to change resolution. Rendering a whole
  page preserves the backdrop for blending. An invisible embedded layer
  retains decoded text and annotations stay interactive. Signature fields,
  structure associations, conflicting preservation requests and annotation
  appearances relying on page resources can prevent rasterization. Tests
  compare alpha composites, rotated crop boxes and text after saving.
  The later `izia` change above adds vertical text retention. (nh1t.2)

- **[Lossless JBIG2 optimization](README.md#compress-bilevel-scans-with-jbig2).**
  `Optimize({ jbig2: true })` and `OptimizeAsync` encode eligible 1-bit
  DeviceGray images and stencils as generic regions without resizing or
  substituting symbols. Only smaller complete payloads replace the originals.
  Tests check shared references, masks, sample polarity and declared PDF/A-1
  skips. `report.jbig2` tracks the results independently of JPEG. (nh1t.1)

- **[Cancel long operations and track progress](README.md#cancel-operations-and-report-progress).**
  Pass `signal` and `onProgress` to synchronous operations or use their
  `Async` partners so timers and I/O can run between work units. The original
  35 pairs cover page and document exports, imports and Flow layout, validation,
  optimization, colour and standards conversion, XFA conversion and saving.
  The five original conversion file helpers also forward the controls.
  `OperationControlOptions` and `OperationProgress` describe the callback
  and its snapshots. Counts are local to a phase. A TIFF export of pages 1
  and 3 reports page 3 as the second render, then encodes the file in one step.
  Nested validation retains the outer operation name.
  A pre-aborted call leaves the document untouched. Later cancellation can
  leave edits, including placed content and completed font preparation.
  A started flow is consumed. Cancelled saves return no bytes and can be
  retried. (u34c.1, u34c.2)

- **`doc.ReplaceFont` draws vertical text in the new face's vertical forms and metrics.** Vertical text replaced into an embedded font was re-encoded through the face's ordinary character map, so the vertical alternates a `-V` CMap selects came out in their horizontal shapes — a long-vowel mark `ー` as a horizontal bar down a column, brackets and the ideographic comma unrotated — and every glyph was placed by a stated default rather than by the face. Each glyph now goes through the face's `vrt2` feature, or its `vert` feature when it has no `vrt2`, from whichever script lists it, since a CJK face commonly lists it under `hani` or `kana` and not under the default script; the substituted glyph keeps the character it stands for in the text layer. Where the face has vertical metrics (`vhea`/`vmtx`), the vertical font dictionary states them as `/W2` — each glyph's advance height and its vertical origin at the top of the glyph plus its top side bearing — and the kern keeping pen positions uses those advances, so the ink sits where the face designs it. A face without vertical metrics keeps the 1 em default. (aspose-pdf-foss-for-ts-g0ky.10)
- **`doc.ReplaceFont` replaces vertical text.** A font writing vertically (`/WMode 1`, the `-V` CMaps) was refused outright, page and all, because the new font had no vertical form. An embedded `to` — or fallback — now gets one: the same subset program under the `Identity-V` encoding, stating the standard default of a 1 em downward advance, so a document using one face both ways ends up with a horizontal and a vertical font dictionary over a single embedded program. Every `Tf`, ExtGState font and fallback run picks the form matching the text it replaces, and by default a kern after each glyph makes up the difference from the old font's vertical advance, so every glyph's pen position stays exactly where it was; `positions: 'natural'` lets the 1 em advances stand. A Standard-14 face has no vertical form, so vertical text given one is still left untouched and reported as `vertical`. (aspose-pdf-foss-for-ts-g0ky.8)
- **`doc.ReplaceFont` rewrites the text tiling patterns and Type 3 fonts draw.** A tiling pattern's cell and a Type 3 font's glyph procedures are content streams of their own, which the page walk never entered, so text drawn in the old font inside one was left behind — reported in `refused`, but the old font stayed in the file and a fully replaced font did not leave it. Each is now renamed exactly as page content and annotation appearances are, found through the resource graph wherever it hangs: on the page, inside a form, inside another pattern, or in a Type 3 font's own resources. A Type 3 font's glyph procedures are handled together, since they all read the font's one `/Resources` and pruning the old font there after one procedure would leave its sibling naming nothing; and a pattern or Type 3 font is rewritten before the content that paints with it, because a pattern often shares the page's own `/Resources`, and the page's clean-up would otherwise pull the old font's name out from under it. A pattern or Type 3 font shared by several pages is rewritten once. The report gains `patterns` and `glyphProcedures`. A Type 3 font that states no `/Resources` borrows those of whatever shows it, which may differ page to page, so there is no single place to name the new font: it is still reported, now as `type3-glyph` with `part: 'type3-glyph'`. (aspose-pdf-foss-for-ts-g0ky.8)
- **`doc.EmbedFonts` embeds Type 1 faces, composite fonts, and fonts written directly in a page's resources.** All three were left as they were. A registered `.pfb`/`.pfa` face was declined because it converts to a CID-keyed CFF that a simple font cannot select glyphs from by name; the original program is now written as `/FontFile` with binary eexec and its `/Length1`..`/Length3`, checked per shown code against its glyph names and charstring widths, and subset by erasing the glyphs not shown so every name, `/Differences` entry and `seac` reference still resolves. A non-embedded `Type0` font with the `Identity-H` encoding now gets a TrueType face as a `CIDFontType2`, with a `/CIDToGIDMap` built from what each CID means — its `/ToUnicode`, else Adobe's published table for its character collection — mapping every CID that resolves, not just the shown ones (with the default `subset: true` only the shown CIDs keep their outlines); it is kept only when every shown CID has a glyph and its `/W` width agrees with the face within 1/1000 em, and is otherwise put back exactly. Other encodings are reported rather than guessed at, and so is a descendant two `Type0` fonts share: one program would serve both, and embedding it for one font, subset to that font's glyphs, left the other's shown text drawing blank while the report called both embedded. And a font dictionary written inline in `/Resources`, which the embedder never looked for because it searched indirect objects only, is now found through the same page-resource walk `doc.Fonts` uses; a descriptor such a font shares is counted as shared, so it is copied before it is written instead of handing the other font a program. (aspose-pdf-foss-for-ts-g0ky.7)

- **Say which face renders a font the document did not embed.** `doc.AddFontSubstitution(original, substitute)` adds a rule — `Arial` → `Liberation Sans` — and `doc.SetFontSubstitutionHandler(fn)` decides per font, answering with a face name, font bytes, or nothing; `doc.FontSubstitutions` and `doc.ClearFontSubstitutions()` read and reset the rules. They are the counterparts of .NET's `SimpleFontSubstitution` and `CustomFontSubstitutionBase`, kept per document like the render font folders rather than process-wide. Until now the stand-in came only from a fixed order — exact PostScript name, family, then character coverage, then a bundled Standard-14 face — and a caller could neither override it nor decide per font. The handler is asked first, once per font, then the rules in order, then that same built-in order, unchanged. A rule matches the font's name or its family part (`Arial` catches `Arial-BoldMT` and `Arial,Bold`, not `ArialNarrow`), the family split `EmbedFonts` already used, and its substitute keeps the font's bold and italic within its family; a bundled `Helvetica`, `Times` or `Courier` works with no folder registered. An error the handler throws reaches the caller of the render, past the renderer's own damage handling. Rendering only, by decision: saved files, `EmbedFonts`, `ReplaceFont` and `ToSvg` never change because of a rule, since embedding a stand-in would write into the file that it is the missing font. With no rule and no handler every render is byte-identical to before. (aspose-pdf-foss-for-ts-g0ky.6)

- **`doc.ReplaceFont` now reaches forms, annotations and every page it used to refuse.** Annotation appearance streams (normal, rollover and down, every on/off state) are renamed exactly as page content is, so a filled field or a FreeText comment changes font with the page. Form fields' `/DA` strings are pointed at the new font, registered in `/AcroForm /DR`, and the old font leaves `/DR` once no `/DA` and no appearance reading `/DR` names it — so a font replaced throughout now actually leaves the file, which a form kept it in before. This happens only when the new font is a Standard-14 face: an embedded font is a subset holding only the glyphs drawn so far, and a field typed into later would be drawn missing characters, so `/DA` keeps the old font then and `report.defaultAppearances` is 0. Three page shapes that were refused now convert: a font set through an ExtGState `/Font` (the ExtGState is repointed), a glyph the new font cannot draw inside a form that inherits the old font (the old font is registered in that form for it), and a form drawn once under the old font and once under another — or twice under word spacings needing different corrections — whose old-font drawing is given its own copy, the page looking identical. `fallbackFonts` names fonts to try, in order, for a glyph the new font cannot draw before it is kept in the old one. Vertical text is still refused. Text drawn in the old font inside a tiling pattern or a Type 3 glyph procedure is not rewritten, so the old font stays in the file; rather than leaving that unsaid, the page gets a `refused` entry with reason `pattern` or `type3-glyph` while the rest of it is still converted. The report gains `appearances` and `defaultAppearances`, and `refused` entries for an appearance carry `annotation: true`. (aspose-pdf-foss-for-ts-g0ky.5)

- **`doc.EmbedFonts()` embeds from OpenType-CFF faces, and embeds symbol fonts.** An installed `.otf` face whose CFF table is name-keyed — the usual shape of an Adobe or URW OpenType font — is now embedded instead of being skipped as `'outlines'`: the bare CFF goes in as `/FontFile3 /Type1C` under a `/Type1` font, the form every PDF reader since 1.2 takes, each shown code is checked by its glyph name against the CFF charset and by its width against the charstring, and the program is shrunk to the glyphs shown. A symbolic font that states no `/Encoding` — Wingdings, Symbol, Webdings, as Word writes them — is embedded from a face carrying a (3,0) symbol cmap and stays a symbolic `/TrueType` with no encoding, each code reaching its glyph through that cmap as itself or at 0xF000 + code, exactly as 32000-1 9.6.6.4 and every viewer resolve it; it needs the document's own `/Widths`. A `Symbol` or `ZapfDingbats` font with no descriptor counts as symbolic. A Type 1 face (`.pfb`/`.pfa`) is still reported `'outlines'`, now with a reason: its converted program is CID-keyed, so a simple font cannot select its glyphs by name. A `'usage'` skip now carries the scan's own explanation, such as which code had no glyph. (aspose-pdf-foss-for-ts-g0ky.4)

- **`doc.ReplaceFont(from, to)` swaps one font for another throughout a document.** `from` is a font name (with or without its six-letter subset tag) or an entry of `doc.Fonts`; `to` is a Standard-14 face or a font from `AddFont`/`LoadFontByName`. It is a renaming rather than a search: every `Tf` selecting the old font — in page content and in every Form XObject on the way to its text, including a form that inherits the font from the content drawing it — selects the new one, and every show string drawn in the old font is re-encoded from its Unicode text, so text after a `q`/`Q` or inside a reused header form changes with it. Glyphs keep their positions by default: a kern after each one makes up the difference in width, counting `Tc`, `Tz` and `Tw` — word spacing reaches only a one-byte space, so a space moving into an embedded (two-byte) font, or out of one, carries its spacing explicitly. `positions: 'natural'` keeps only that word-spacing correction and lets the new advances stand. No character is lost: a glyph the new font cannot draw, or one with no Unicode text, is written in the old font again and reported in `undrawable` by code and count. Once nothing on a page names the old font it is removed from that page's resources, so a font replaced everywhere leaves the file — which is what makes this the way to get rid of a non-embedded or unlicensed font. A page that cannot be renamed consistently is refused whole and reported with the reason: vertical text, a font set through an ExtGState `/Font`, a form drawn once under the old font and once under another, or an undrawable glyph inside a form that inherits the old font. Annotation appearances and form-field `/DA` strings are not changed. (aspose-pdf-foss-for-ts-g0ky.3)

- **`doc.EmbedFonts()` embeds fonts a document names and does not carry.** A non-embedded `/Type1`, `/MMType1` or `/TrueType` font gets the TrueType face of the same name from a folder registered with `RegisterFontFolder` or `RegisterSystemFonts`, so the file renders the same on a machine without the font. The face is found by name only — its PostScript name, or its family in the font's own weight and slant (Word's `TimesNewRoman,Bold` finds Times New Roman Bold, and an italic font with only a regular face installed finds nothing) — because embedding a face states that it is the font the document named; a face that merely covers the characters is what `RegisterRenderFontFolder` is for, and that changes nothing in the file. A font is kept only when every code the document shows in it has a glyph in the face and a `/Widths` entry within 1/1000 em of the face's advance, so no line of text moves; otherwise it is put back exactly as it was and listed in `skipped` with the reason and, for a glyph or width disagreement, the code that disagreed. Each embedded font becomes a non-symbolic `/TrueType` with an explicit WinAnsi or MacRoman encoding, and its program is shrunk to the glyphs shown unless `subset: false`. `bundledStandard14: true` also gives a Standard-14 font with no registered face the metric-compatible Liberation substitute `ConvertToPdfA` embeds. Faces with CFF outlines and composite fonts are reported rather than embedded, and a call that embeds nothing leaves the document unmodified, so a later `Sign` still appends. The check is the one `ConvertToPdfA`'s Standard-14 pass already used, now one engine for both. (aspose-pdf-foss-for-ts-g0ky.2)

- **`doc.Fonts` lists the fonts a document uses.** Each `DocumentFont` gives the font's name with any subset tag split off (`ABCDEF+Arial` becomes `Arial` and `ABCDEF`), its subtype and, for a composite font, its descendant's, whether it is embedded and as which kind of program (`Type1`, `TrueType`, `Type1C`, `CIDFontType0C`, `OpenType`, or `Type3`), its encoding and whether that is customised, and the live font dictionary. It keeps two page lists apart because they answer different questions: `declaredOn` is the pages whose resources name the font, and `usedOn` is the pages that actually draw a glyph in it. Many producers give every page one shared resource dictionary, so every font is declared everywhere; `usedOn` is what says where a font really appears, and an empty `usedOn` marks a font nothing draws. The list comes from the same font walk the PDF/A, PDF/X and PDF/UA validators use, so an inventory and a validation report cannot disagree about which fonts a document has. Fonts reached only through annotation appearances or the form's default resources are not listed. (aspose-pdf-foss-for-ts-g0ky.1)

- **`doc.FindWatermarks()` finds likely watermarks that were never marked as such, and removes the repeated-image kind.** Many documents carry a logo, a "DRAFT" stamp or a "Page 3 of 10" footer as ordinary page content, with nothing saying it is decoration, so `page.RemoveArtifacts` cannot see it. This looks for untagged content repeated across pages: the same Form or image XObject drawn at the same place, or the same line of text at the same place, where runs of digits match any digits so a page-numbered footer is one candidate. Content inside an `/Artifact` or a tagged sequence is never reported — the first is already removable, the second is part of the document's structure. By default something must appear on at least half the pages in scope, and never fewer than two; `minPages`, `pages` and a position `tolerance` (2 points) adjust that. Each candidate lists its pages, its box and every occurrence with its own text. An XObject candidate's `Remove()` deletes every occurrence, including the `q … cm … Q` around it, and prunes the image or form and anything only it used, so `Save` leaves it out of the file; it checks every page first and throws `RangeError`, changing nothing, if the document changed since detection. Text candidates are reported only: cutting a line out of a text object it shares with body text is a redaction job. It is a heuristic and reports candidates, not verdicts — a letterhead or a repeated table header qualifies too. (aspose-pdf-foss-for-ts-krf2.3)

- **`page.RemoveArtifacts(filter)` and `PageArtifact.Remove()` delete page furniture: watermarks, running heads, footers, backgrounds, Bates numbers.** Until now `page.Artifacts` could only report them, and a watermark added by `AddWatermark` could not be taken back. The filter is a predicate or the `type` and/or `subtype` an artifact declares, so `page.RemoveArtifacts({ subtype: 'Watermark' })` undoes `AddWatermark({ artifact: true })`; it is required, so a missing argument cannot wipe every artifact on the page. The whole marked span goes, including when it opens in one content stream and closes in the next, and so does every resource only that span used — the watermark's image or form, a font, a transparency setting — so `Save` leaves it out of the file. A resource that other content still uses is kept, including a font used only by a form that borrows the page's resources. A page that shares its resource dictionary with other pages is given its own copy first, so removing a watermark from one page never changes another. An artifact inside a form is removed from this page's copy of the form only. Removing anything shifts the positions of what follows it, so a handle taken earlier is checked before it cuts and throws `RangeError` rather than remove the wrong artifact; an artifact that is never closed is refused the same way, with the page left unchanged. (aspose-pdf-foss-for-ts-krf2.2)

- **`artifact: true` on `AddWatermark`, `AddHeaderFooter` and `AddBatesNumbering` marks what they stamp as typed page furniture.** Each stamp is wrapped as `/Artifact <</Type /Pagination /Subtype ...>> BDC ... EMC`, the PDF way of saying "this is a watermark" or "this is a running footer" (ISO 32000-1 14.8.2.2). A watermark is `/Watermark`; a header cell is `/Header` attached to the top edge and a footer cell `/Footer` attached to the bottom. A Bates number takes Header or Footer from the band its position names, and states no subtype at `center` or `diagonal`, because the standard names none for a Bates number. `page.Artifacts` then reports each stamp with its type and subtype, which is what a later removal needs to find a watermark this library added, and a tagged document no longer counts the decoration as untagged content in `ValidatePdfUa`. The option is off by default, so existing callers' output is byte for byte unchanged; a value that is not a boolean throws `TypeError` before any page is touched. (aspose-pdf-foss-for-ts-krf2.1)

- **Paper forms barcodes: `form.AddBarcodeField()` and `form.RefreshBarcodes()`.** A barcode field is a text field that draws as a PDF417, Data Matrix or QR symbol of the form's data, so a filled and printed form can be scanned back without retyping. It is Acrobat's own kind of field: a `/PMD` dictionary on a text field, kept current by a calculation script. By default a new field carries Acrobat's tab-delimited script verbatim, so Acrobat Pro recomputes it too. `encoding: 'json'` holds `ExportJson` of the carried fields instead, which `ImportJson` reads back from a scan, and `'value'` shows the field's own value. `Save`, `Sign`, the incremental save and every flatten recompute every barcode field and redraw only those whose content changed, so an untouched document still saves byte-identical and signs incrementally, and a flattened barcode scans to what was entered. `ToImage`, `ToSvg` and `ToHtml` draw the barcode `Save` would write without writing it, since a render must not modify the document. By default a barcode carries every field that exists when it is created except signature fields, push buttons and other barcode fields, and never itself. Setting a barcode field's `Value` to content its symbol cannot hold throws `RangeError`. A barcode that a signature locks is never rewritten. For a form made in Acrobat, the tab-delimited content is reproduced as Acrobat's script would compute it, never by running the script. The rules come from Adobe Reader 26.1's own script engine, read from twelve probe forms: fields in code-unit order of their full names, decimal-looking values printed as JavaScript numbers (`007` becomes `7`), a multi-select list joined with commas, and line breaks folded to a space, or to CR in a multiline field. A password field contributes its plaintext, as in Acrobat. Content that cannot be reproduced faithfully is kept as it was and reported: Acrobat's XML encoding, a script that is not Acrobat's, content too large for the symbol, and value shapes no probe settled. Adobe Reader itself neither recomputes these barcodes (Acrobat's script needs an object Reader lacks, so in Reader the value becomes a single space) nor draws the symbol, so a paper barcode stays current only in Acrobat Pro or through this library. (aspose-pdf-foss-for-ts-2srz.4)
- **PDF417 and Data Matrix barcodes: `page.AddBarcode({ type: 'pdf417' | 'datamatrix' })`, `makePdf417` and `makeDataMatrix`.** PDF417 uses text, byte and numeric compaction, takes an error-correction level 0–8 (by default the one ISO/IEC 15438 Annex E recommends for the data length, lowered only as far as the data needs to fit) and 1–30 columns (by default about three times as wide as tall), and draws each row three modules tall. Data Matrix is ECC 200 with ASCII or Base256 encodation, in the smallest of its 24 square or 6 rectangular sizes that holds the data (`shape: 'square' | 'rectangle' | 'any'`). Text that is not all Latin-1 is encoded as UTF-8 under ECI 26. The 144x144 Data Matrix interleaves its error correction as ZXing and zint do rather than in ISO/IEC 16022's literal order, because ZXing rejects the literal order; libdmtx, which reads only that order, cannot read a 144x144 symbol from this library. Both encoders are checked against ZXing 3.5.3: every test case decodes back to its input with no errors corrected, across every PDF417 compaction path and error-correction level and all 30 Data Matrix sizes, and for short inputs ZXing's own Data Matrix writer draws exactly the same modules. `MatrixBarcode` gains optional `width`, `height`, `rowHeight` and `quiet`; QR symbols are drawn as before. (aspose-pdf-foss-for-ts-2srz.3)
- **Form-field values export to and import from XML: `doc.ExportXml()` and `doc.ImportXml()`.** The XML is the shape Acrobat writes when it exports an AcroForm's data: a `<fields>` root with one element per segment of a field's name and the value as text. That is also the shape of an XFA `datasets` packet, so tools built for XFA data can read it. A radio group is written as its export value, not the appearance state FDF and XFDF carry. That state can be an index such as `1`, and on Adobe's own forms an export can even match a different button's state name. Import reads the value as the export, so it selects the button that export names. A checkbox is written as its on-state name or `Off`, and a multi-select list as one element per selected value. A name segment XML cannot spell as an element name is written with `_` in its place and the real name in `xfdf:original`, which import reads back. Import sets values through `Field.Value`, regenerating appearances, and returns the same `ImportReport` as the other formats. `exportXmlFile` and `importXmlFile` do the same on disk. FDF, XFDF and JSON output is unchanged. (aspose-pdf-foss-for-ts-2srz.2)

- **Form-field values export to and import from JSON: `doc.ExportJson()` and `doc.ImportJson()`.** FDF and XFDF have no types, so a checkbox travels as an appearance-state name and a radio group as a state that can be an index such as `1`. Neither is what a web app or a script wants to read. The JSON form gives every field its `type` and its value as `Field.Value` reads it: a checkbox as `true`/`false`, a radio group as its export, a multi-select list as an array. It also lists the options the field offers, a choice option keeping its display text. Import sets every value through `Field.Value`, so appearances are regenerated, and returns the same `ImportReport` as FDF and XFDF. An entry whose stated type differs from the target field's is reported in `skipped` rather than coerced into it. A file with the wrong structure is refused whole with `PdfParseError` before any field is set. `exportJsonFile` and `importJsonFile` do the same on disk. Annotations are not carried; `ExportJson({ annotations: true })` throws, pointing at XFDF. FDF and XFDF output is unchanged. (aspose-pdf-foss-for-ts-2srz.1)

- **`ConvertXfaToAcroForm` converts the leader and trailer shapes it used to refuse, laying each down as Adobe Reader does.** A dynamic form's page breaks and overflowing subforms can carry leaders and trailers -- heading and "continued" subforms laid around the break. Several shapes were refused outright, and every field they touched lost its position: a break inside a subform that is split across pages, a break whose container states its own overflow leader or trailer, a break that does not actually move (an `auto` break, or one naming the current page), a break trailer that does not fit what is left of the page, a leader or trailer on the very first break of the document, and an overflow trailer on a positioned subform that splits. Now a non-moving break lays its trailer and then its leader in place; a trailer that does not fit goes to a page of its own before the break applies; inside a split subform the trailer closes the subform's piece and the leader opens the next, as children of the breaking subform's parent; a break never lays the container's overflow copies, since it is not an overflow; a split positioned subform reserves room for its trailer and places it right below the piece; and Reader ignores the first break's copies and a nested positioned subform's overflow, so this library does too, with a warning in `report.warnings` for the first. Every rule was measured in Adobe Reader 26.1 through 10 probe forms (`test/fixtures/xfa-adobe/`, t177-t186), all of which now land every draw and field on Reader's page and position. (aspose-pdf-foss-for-ts-164g.31)

- **`ConvertXfaToAcroForm` lays down `<bookend>` leaders and trailers, as Adobe Reader does.** A dynamic form can bracket a subform's content with a heading subform before it and a closing one after -- a title above a section, a source line under it. The `<bookend>` element, and the older `<break bookendLeader bookendTrailer>` spelling, were not read at all, so those subforms and their fields silently vanished from the converted document. Now the leader becomes the subform's first child and the trailer its last, so when the subform crosses a page break the leader stays at the top of the first page and the trailer lands at the end of the last, beside any overflow leaders and trailers. This works in top-to-bottom, wrapping and table subforms -- a table's bookend is a header row and a closing row -- and on the root subform, where it opens and closes the whole document. Each subform, and each instance of a repeating one, gets its own copy, a form instance whose fields convert like any other and are named as Reader names them (`S.H[1]` beside an in-flow `S.H`). A positioned subform ignores its bookend, as Reader does, with a warning in `report.warnings`. Every rule was measured in Adobe Reader 26.1 through 17 probe forms (`test/fixtures/xfa-adobe/`, t160-t176), all of which now land every draw and field on Reader's page and position. (aspose-pdf-foss-for-ts-164g.29)

- **`ConvertXfaToAcroForm` honours `<overflow target>`, continuing an overflowing subform in the content area or page area the form names, as Adobe Reader does.** A dynamic form can say where content goes when it runs off a content area -- for example, onto a continuation page laid out differently from the first. Until now a subform stating a target that crossed a page break was refused, and every field in it lost its geometry. Now each overflow of that subform, and of everything inside it, continues in the target: a content area later on the same page is reached on that page, the current or an earlier one on a new page, and a page area on a new page of it every time, at its first content area. A target on the root subform governs the whole document, including a page-level child that merely does not fit; a subform's own target holds only while that subform continues, its descendants inherit it, and a stated empty `target=""` turns an inherited one off. A positioned subform ignores its own target but follows the root's, and a leader opens the target area as it opens any other. A target that names nothing continues on the next page with a warning in `report.warnings`, which is what Reader does, rather than the next content area of the page. Every rule was measured in Adobe Reader 26.1 through 17 probe forms (`test/fixtures/xfa-adobe/`, t143-t159), all of which now land every draw and field on Reader's page and position. (aspose-pdf-foss-for-ts-164g.30)

- **`ConvertXfaToAcroForm` splits a text field that sits directly on the page, not inside a subform, when it crosses a page break, as Adobe Reader does.** A field split between its lines only when it was inside a flowed or positioned subform; one placed straight in the page's flow moved to the next page whole, leaving a gap at the foot of the page that Reader fills. Now it splits where a field inside a subform does -- at a line bottom of its value, with an empty field cut freely -- its head ending the page and the rest continuing on the next, again across several pages for a field taller than one. A draw there still moves whole, as Reader moves one, and so does a field whose piece would be smaller than its font size. A page-level field under a root subform that states an `<overflow>` leader, trailer or target keeps today's whole placement, since no probe shows what Reader lays down then. Measured in Adobe Reader 26.1 by probe t65, whose field now lands on Reader's two boxes (44pt and 16pt) where only the rest of the probe was compared before. (aspose-pdf-foss-for-ts-164g.27)

- **`ConvertXfaToAcroForm` splits more kinds of text field across a page break, as Adobe Reader does.** A field that crossed the bottom of a page was split between its lines only when it was plain: a caption, a top or bottom inset, vertical alignment, a stated line height, orphan or widow control, or mixed font sizes each made it move whole to the next page inside a flowed subform, and refused it with everything after it inside a positioned subform or a row of side-by-side items. Adobe Reader splits all of these, and we now cut each where Reader does. The break falls on a line boundary, counted from the top of the field: below a top caption and the top inset, lower still for bottom- or middle-aligned text, with each line as tall as its own largest font size, or as the stated line height, the first line taking 1.2 × its size when that is the smaller. When no line ends above the break, the field moves whole. Orphan and widow counts are honoured across the whole value. A check box, list box or other field that is not a text entry now moves whole as Reader moves it, instead of being refused. Measured against Adobe Reader 26.1 through sixteen probe forms (`test/fixtures/xfa-adobe/`, t127-t142), every one of which lands its field on Reader's page and box. (aspose-pdf-foss-for-ts-164g.26)

- **`ConvertXfaToAcroForm` splits a subform that sits in a row of side-by-side items when it crosses a page break, as Adobe Reader does.** In an `lr-tb` (left-to-right, wrapping) subform, an item that was itself a flowed subform -- a `tb`, another `lr-tb` or a table -- used to be refused whenever it straddled the bottom of the page, and every field in it and after it with it. Adobe Reader splits it between its own children: what fits below its top stays on the page, and the rest continues at the left edge of the next page, followed by the items after it -- even those that would have fit beside it on the first page. We now do the same. An item with a page or content-area break inside it is still refused, since no probe shows what Reader does there. Measured against Adobe Reader 26.1 through five probe forms (`test/fixtures/xfa-adobe/`, t122-t126), every draw of which lands on Reader's page and box. (aspose-pdf-foss-for-ts-164g.25)

- **`ConvertXfaToAcroForm` paginates nested page sets, and forms with more than one page set, as Adobe Reader does.** A dynamic XFA form whose `<pageSet>` held another `<pageSet>`, or whose root subform held two, was refused outright, every field with it. Now an ordered page set nested in another takes pages by the specification's occurrence rules: each page area and set is used up to its `max` before control returns to the one around it, and content past the outermost limit is discarded and reported. Nested qualified page sets are reached by a break, and leaving one ends it the way the end of a document does: its last page is laid out again on the page area marked `last`, or a blank `last` page is added when that page cannot be redone. Odd and even pages count physically across sets, so a page area marked `odd` is reached through a blank filler page from the set being entered. Of several sibling page sets Reader uses the first and ignores `relevant`, so we do too, naming the others in `report.warnings`. A field on a page area of a nested set is reported rather than created, since how Reader names it is unprobed; its drawn content is laid out. Measured against Adobe Reader 26.1 through ten probe forms (`test/fixtures/xfa-adobe/`, n1-n10), each of which lands every page on Reader's page area and every field on Reader's page. (aspose-pdf-foss-for-ts-164g.22)

- **`ConvertXfaToAcroForm` splits a positioned subform inside a flowed subform being split across pages, as Adobe Reader does.** A `layout="position"` subform stating `<keep intact="none"/>` was split across pages only when it sat directly in the page's flow; placed inside a `tb` subform that was itself being split, it moved whole to the next page, leaving a gap and drawing its fields on the wrong page. It now splits where the room inside the enclosing subform ends, by the same rule as at page level: anything that cannot split and would cross the break pushes the break up above it, and the enclosing subform's own bottom margin is kept clear. A positioned subform without `keep intact="none"` still moves whole, as in Reader, and one the splitting rules refuse moves whole as before rather than being dropped. Measured against Adobe Reader 26.1 through six probe forms (`test/fixtures/xfa-adobe/`, t105-t110), every field and draw of which lands on Reader's page and box. (aspose-pdf-foss-for-ts-164g.21)

- **`ConvertXfaToAcroForm` splits a positioned subform that states a top or bottom margin, as Adobe Reader does.** A `layout="position"` subform with `<keep intact="none"/>` and a top or bottom `<margin>` inset used to be refused, with every field in it and after it, whenever it had to continue onto another page. Adobe Reader splits it by a rule the margins do not enter: the break falls where the room on the page ends, measured from the top of the subform's content as if it had no insets, and every piece still starts below its top inset -- so content just above the break is drawn past the bottom of the content area, into the margin. We now split it the same way, so its fields convert onto Reader's pages at Reader's rects. A draw or unsplittable subform straddling the break still moves it up, and a nested splittable subform with margins of its own follows the same rule. Measured against Adobe Reader 26.1 through eight probe forms (`test/fixtures/xfa-adobe/`, t96-t104, two of them read from the screen to see where Reader draws), plus t14, which had recorded the shape as unexplained; every field and draw now lands on Reader's page and box. (aspose-pdf-foss-for-ts-164g.20)

- **`ConvertXfaToAcroForm` places a positioned subform taller than a whole page, overflowing it, as Adobe Reader does.** A `layout="position"` page-level subform that does not split (it states no `<keep intact="none"/>`) and is taller than an empty content area used to be refused, with every field below it, as needing splitting. Adobe Reader instead leaves it on the current page, under whatever is already there, and lets it run past the content area and the page; moving it to a fresh page would gain nothing, since no page holds it. We now do the same, so its fields convert, on Reader's page and at Reader's rect even where that rect lies past the page edge. One that the next page CAN hold still moves there whole, and a flowed subform that states its height is still refused when its content lies past the page. Measured against Adobe Reader 26.1 probe t4 (`test/fixtures/xfa-adobe/`), which every field now matches. (aspose-pdf-foss-for-ts-164g.19)

- **`ConvertXfaToAcroForm` lays down overflow and break leaders and trailers, repeating a table's header row on every page, as Adobe Reader does.** A subform that states an `<overflow>` leader or trailer used to refuse every field below it as soon as it had to continue onto another page. The deprecated `<break overflowLeader>` that Designer writes for "repeat header row" was not read at all, so such a table (OPM 1644 states one) split without its header and nothing said so. Now a continuation starts with the leader: the container's own header row or subform (DD 1494's `heading1`), or one in a `<proto>` named by `#id`. Every fragment but the last ends with the trailer, whose height is reserved in each fit, so a subform that would only just fit splits to make room for it (XFA 3.3 Example 8.40). A break's leader and trailer are laid down too, but Adobe reverses the spec's roles: the trailer closes the page the break leaves, and the leader opens the next. Each copy is a new form instance, as in Adobe's own layout (`Header[1]`, `S.L[1]`), and its fields become fillable fields under that name. An absent `<occur>` allows one copy, a list is counted entry by entry, a subform without its own leader inherits its ancestor's, and `leader=""` blocks that inheritance. Every rule was measured in Adobe Reader 26.1 through 18 probe forms (`test/fixtures/xfa-adobe/`, t73-t90), and every field and draw lands on Reader's page and box. Three of the probes show Adobe ignoring a target in a template-level `<proto>` or one that is not a subform; those are now ignored here too and named in `report.warnings`. Shapes no probe settled are refused by name: a break leader inside a subform being split, on the start break or on a break that does not move, a break trailer that does not fit, and an overflow trailer on a split positioned subform (164g.31). So are an `<overflow target>` (164g.30) and a SOM expression we do not resolve. (aspose-pdf-foss-for-ts-164g.15)
- **`ConvertXfaToAcroForm` keeps adhering subforms together, and splits a flowed `keep intact="pageArea"` subform, as Adobe Reader does.** `keep next`/`keep previous` was ignored between page-level subforms, and inside a subform being split it stopped the split, so the subform moved to the next page whole. Now an object whose adhering next sibling would put nothing into the room left waits for the next content area with it -- a chain of adhering siblings moves together, a splittable next sibling needs only its first piece to fit, and a splittable subform that fits whole but not with its next moves whole rather than splitting. A pair that cannot fit even an empty content area stays where the first would go and the second runs past the area's end, as Reader draws it; it is refused by name when it draws past. Adhesion holds between siblings inside a subform being split, table rows included, and only between siblings; a hidden sibling is skipped. `keep next="pageArea"` is no adhesion, and a flowed subform's `keep intact="pageArea"` splits like `none`, across pages included, which overrules XFA 3.3 p. 291; a positioned one still moves whole. Every rule was measured in Adobe Reader 26.1 through 18 probe forms (`test/fixtures/xfa-adobe/`, t55-t72), and every field and draw of all 18 lands on Reader's page and box but one field Reader splits directly under the content area (164g.27). Shapes no probe settled -- adhesion between the items of an `lr-tb` line, into a sibling with a `breakBefore`, into or out of a positioned subform that splits, from a subform with a `breakAfter`, a splittable or breaking member later in a chain that runs past -- keep today's layout and are named in `report.warnings`. (aspose-pdf-foss-for-ts-164g.14)

- **`ConvertXfaToAcroForm` splits a text field across a page break where Adobe Reader does, as one field with a widget per page.** A field that straddled a break in a positioned or `lr-tb` subform was refused, and one in a `tb` subform moved whole to the next page. Each now splits as Adobe Reader 26.1 splits it, measured through 15 new probe forms (`test/fixtures/xfa-adobe/`, t40-t54) beside nine that were refused until now. A field's text sits on a grid of 1.2 times its font size, whatever the face; inside the text the break falls between whole lines, keeping at least one line on top and with no orphan or widow control, and below the text, or in an empty field, it falls exactly where the room ends; a piece below the break smaller than the font size moves the break up by exactly one font size. The field is written as one AcroForm field holding the whole value, with a widget on each page at Adobe's box, each widget's appearance showing the lines of the value that fall in it (a template default alone is `/DV` and draws nothing, as for every converted field). An editor that regenerates appearances draws the whole value from the top of every widget, since AcroForm cannot flow text between widgets. Draws, table rows and fields directly under the content area are not split. A field that would split and is not a plain text field, or states a caption, a top or bottom inset, a vertical alignment, a line height, orphans or widows, or mixed font sizes, is refused by name in a positioned or `lr-tb` subform and moves whole in a `tb` subform, as before (164g.26). Every field of all 24 probes lands on Reader's pages and boxes. (aspose-pdf-foss-for-ts-164g.13)

- **`ConvertXfaToAcroForm` splits an `lr-tb` subform between its items and a table between its rows, as Adobe Reader does.** An `lr-tb` or `table` subform that did not fit the room left on a page moved to the next page whole, and was refused when it was taller than a page. It now splits there: the items or rows that fit stay, and the first one that does not ends the page's part -- it and everything after it continue on the next page, an `lr-tb` re-packing its items from the left, and nothing later returns to the earlier page. Rows always move whole, and a table keeps the column widths its whole set of rows decides, so a `-1` column is as wide on page 1 as a later row makes it. A field that straddles the break is moved when its piece above the break is smaller than its font size, as Adobe does; when Reader would split it between its lines instead, it is refused by name (164g.13), as is an `lr-tb` item that is itself a splittable subform (164g.25). An `lr-tb` or table nested in a `tb` being split splits too. Each rule was measured in Adobe Reader 26.1 through 13 probe forms (`test/fixtures/xfa-adobe/`, t27-t39); every field and draw of the 10 Reader laid out without splitting a field lands on Reader's page and box, and the other 3 are refused. Fit is decided by measuring each page's part with the same engine that lays it out, so pagination and layout cannot disagree about a break. (aspose-pdf-foss-for-ts-164g.12)

- **`ConvertXfaToAcroForm` paginates simplex and duplex XFA page sets.** A `<pageSet relation="simplexPaginated">` or `"duplexPaginated"` was refused outright, so such a form converted to data only. Each page now takes the first page area, in document order, whose `pagePosition`, `oddOrEven` and `blankOrNotBlank` fit it (XFA 3.3 p. 302-304). Under duplex, `pageEven` and `pageOdd` breaks, and a break to a page area of the other parity, insert blank filler pages to reach the right side of the sheet. At the end, the final page is laid out again on a page area marked `only` or `last` when it fits there, and a blank `last` page is appended when it does not. `occur` is ignored on such page sets, as the specification says. Where XFA 3.3 contradicts itself or says nothing, Adobe Acrobat Reader 26.1 decided, through 15 probe forms whose page areas Reader reported (`test/fixtures/xfa-adobe/`). Simplex never uses an even-only page area. A duplex document is not ended on a blank back page, although Example 8.27 shows one. Outside duplex every page is odd, the ordered relation included, so a `pageOdd` break simply takes the next page, and a `pageEven` break can never be met: Reader lays out nothing at all for one, and we refuse it by name rather than guess. Every page area and field of the 12 probes Reader laid out lands where Reader put it, and the 3 it could not are refused. Nested page sets, and sibling page sets chosen by printer type, are still refused by name (164g.22). (aspose-pdf-foss-for-ts-164g.9)

- **`ConvertXfaToAcroForm` splits a positioned subform across pages, as Adobe Reader does.** A `layout="position"` subform that states `<keep intact="none"/>` and does not fit the room left on a page is now split there, its top on this page and the rest on the next, again and again while the rest is taller than a page. It used to move to the next page whole, and was refused when it was taller than a page. Where the cut falls is Adobe's split consensus: the room left, moved up to the top of any child that straddles it and will not split -- a draw, a subform that does not split, or a field whose piece above the cut is smaller than its font size -- and a keep-none positioned child splits at the same cut. A subform with no such statement still moves whole: Adobe treats a positioned subform as unsplittable unless told, contrary to XFA 3.3's default, and Adobe is the oracle. Every rule was measured in Adobe Reader 26.1 itself, through 24 probe forms whose layout Reader reported through `xfa.layout` (`test/fixtures/xfa-adobe/`); every field of the 16 probes we lay out lands on Reader's page and box. What Reader does and we do not yet is refused and reported: a field Reader would split between its lines (164g.13), a splitting subform with a top or bottom margin (164g.20), a child anchored other than top-left or lying outside the subform's stated height, a nested subform whose `<overflow>` leader would be inserted (164g.15), and an over-tall subform that does not split, which Reader lets overflow the page (164g.19). Only a page-level subform splits this way; one inside a `tb` subform that is itself being split still moves whole (164g.21). (aspose-pdf-foss-for-ts-164g.11)

- **`ConvertXfaToAcroForm` paints rich text that holds a double space.** Designer writes an `xfa-spacerun:yes` span wherever an author typed two or more spaces, and each such span's spaces are kept rather than collapsed (XFA 3.3 p. 1220). The engine refused to measure one, so the whole draw or caption it sat in was left unpainted and reported in `skipped`: the largest class of missing chrome on the forms we test. Every space of such a run except the last is now kept as U+00A0, so the wrapping engine neither collapses it nor breaks inside it and the line still breaks after the run, as a browser does. It is measured at the face's space advance and painted as an ordinary space, so a subset font holding a space but no U+00A0 still draws it, and text copied out of the page reads as real spaces. Against pdf.js's rendering, the draw and caption texts landing in pdf.js's boxes rise from 49 to 52 of 55 on OPM 1644 and from 268 to 301 of 335 on DoD DD 1494, and no spacerun refusal remains on any of the three forms. (aspose-pdf-foss-for-ts-164g.17)

- **`ConvertXfaToAcroForm` binds `<bind match="global">` fields.** Designer marks a field global when one datum belongs in several places -- a name repeated on later pages of a USCIS form, a group of IRS check boxes that act as one choice, a CUI marking on every page of a DoD form -- and stores that datum once, directly under the outermost data group, whatever the field's own depth. Such a field was bound only at its own data path, found nothing there, and converted with no value; on a master page every instance was created empty with a warning saying so. A global field now takes a datum at its own path when there is one, and otherwise the first data value of its name anywhere in the data, which every global field of that name shares, master-page instances included (XFA 3.3 p. 246-247, 301). DoD DD 2875's four page-footer CUI markings now carry the form's own `UNCLASSIFIED` where they were blank. XFA 3.3 p. 247 says global binding has no effect without record mode, which none of the 175 global fields found in the vendored forms enables; we follow Designer's data layout and pdf.js's binder instead, and say so beside the code. A name that is global on some fields and ordinary on others, and an `<exclGroup>` stating global, are reported in `warnings`. (aspose-pdf-foss-for-ts-yy09)

- **`ConvertXfaToAcroForm` now paints a dynamic form's chrome.** A dynamic XFA form's PDF holds only Designer's "Please wait" placeholder, so the pages conversion created for it carried the widgets and nothing else -- no labels, rules, boxes or captions, which left a DD 1494 as 14 pages of floating input boxes. Those pages now carry the template's draws (text, rich text, lines and rectangles), the borders and fills of fields, draws, subforms and exclusion groups (per-edge thickness and colour, corner radii, dashes), and every field's caption, laid out by the same engine and measured with the same faces that placed the fields. Master-page chrome (headers, CUI markings) is one shared Form XObject per page area. Widget borders become `/MK` and `/BS`, with `lowered` and `raised` drawn as AcroForm Inset and Beveled, and a push button's caption becomes its `/MK /CA` face -- buttons used to be created with no label at all. Both mappings are checked against what Adobe wrote into IRS f1040 and DoD DD 1155. Against pdf.js's rendering of OPM 1644, DD 2875 and DD 1494, 391 of 468 draw and caption texts and 161 of 163 solid borders land in pdf.js's boxes; every text that does not is one the report names -- above all a rich-text span holding two or more spaces, which is not measured yet. Hybrid forms are untouched, since their pages already carry Designer's rendering. What is not painted -- gradient and pattern fills, arcs, images, text the engine refuses to measure -- is listed in `skipped` under the new `what: 'chrome'`, an etched or embossed edge is drawn solid and reported, and `report.chromePages` counts the pages painted. (aspose-pdf-foss-for-ts-164g.4)

- **`ConvertXfaToAcroForm` splits a flowed XFA subform across pages.** A `tb` subform too tall for the room left is split between its children, the top into the current content area and the rest onward (XFA 3.3 p. 290), recursively through nested `tb` subforms. A margin never splits and a fragment always holds a child. A `breakBefore` on a child inside the subform being split now takes effect there, and an `<overflow>` is refused only when its subform actually continues onto another page, where a leader or trailer would have to be inserted. Until now such a subform moved whole to the next page, and one too tall for a page was refused unless nothing it drew lay past the page's end. A subform this release cannot split -- one holding keep-with-next, a `breakAfter` or `keep intact="pageArea"` -- still moves whole as before. DoD DD 1494, whose whole body is one subform, now converts onto 14 pages: each page lands on the page area pdf.js uses, and all 301 body fields land on the page and box pdf.js gives them. What is still placed whole -- a positioned subform, an `lr-tb` line, a table row, a multi-line text field -- is refused when it does not fit an empty page, naming the issue that will split it (164g.11-164g.13). (aspose-pdf-foss-for-ts-164g.8)

- **`ConvertXfaToAcroForm` creates XFA master-page fields, one per page.** A field on a `<pageArea>` -- LiveCycle's master page, XFA's "page background" -- appears on every page that page area lays out, and Adobe writes one AcroForm field per page (`form1[0].#pageSet[0].Page1[n]...`). They were reported and never created. Each is now laid out from the PAGE origin by the same engine as body content (XFA 3.3 p. 271, 288) and created once per page, instance n on the n-th page of its page area. Data binds only through an explicit `<bind match="dataRef" ref>`, which XFA requires of a page-background field, every instance sharing the value; `match="global"` is reported in `warnings` and waits on its own issue. A hidden or inactive master field creates nothing, as Adobe writes none; a refused kind (a barcode) is reported once per instance under Adobe's name. Converted from the template alone, DoD DD 1391 and DD 1155 -- the only fillable master-page fields found in 92 federal forms -- land every master field on Adobe's name and rect, and DD 2875 and DD 1494's master pages lay out where pdf.js lays them, on 3 and 14 pages. A dynamic document's placeholder pages are not replaced on the strength of master fields alone, so a form whose body could not be laid out keeps its pages rather than shrinking to its page furniture. (aspose-pdf-foss-for-ts-d3mq)

- **`ConvertXfaToAcroForm` paginates XFA forms.** A `<pageArea>` is a template used for as many pages as layout needs, but conversion mapped page subform k to page area k and refused every field of a document whose page-area count differed from its page count -- which is how LiveCycle writes most multi-page forms. IRS fw9 (one page area, six pages), USCIS I-130 (twelve) and I-765 (seven) were refused outright, and a dynamic form's second page landed nowhere. The root subform's children are now poured into content areas and page-area instances as XFA 3.3 orders them (`orderedOccurrence`, p. 288-300 and 360-367): breaks to a page area or content area by `#id` or name, `startNew`, the deprecated `<break>`, page-area and page-set `occur max`, several content areas per page, and the p. 295 override that places a page subform 0.003pt taller than its content area, as fw9's are. A repeating page subform is instantiated, one page per data group. Converted from the template alone, fw9, I-130 and I-765 now put all of their 23, 438 and 154 body fields on the page and rect Adobe wrote. A **dynamic** document (`/NeedsRendering`, no AcroForm fields) has only Designer's placeholder page, so it is replaced by the pages the layout produced, each sized from its `<medium>`, and `report.pagesCreated` says how many -- only when something is placed, so a form that cannot be laid out is left as it was. OPM 1644 converts onto the pages pdf.js lays it out on, every field of its repeated-page variant with a widget. Content is never split across pages (`164g.8`), and `simplexPaginated`/`duplexPaginated` are refused (`164g.9`); both are named in the report. (aspose-pdf-foss-for-ts-164g.3)

- **`ConvertXfaToAcroForm` lays out repeating XFA subforms.** A subform carrying `<occur>` used to refuse, leaving every field under it, and in a flow every field after it, without geometry. It is now instantiated once per data group of its name in the form data, at least `min` and at most `max` times, or `initial` times when there is no data (XFA 3.3, p. 263 and 339–345). Each instance's fields bind to their own data group and are named the way an AcroForm names them (`Row[0]`, `Row[1]`, …). OPM Form 1644's tables, whose header rows repeat, now lay out, and their boxes agree with pdf.js's layout of the same form; with three header rows, everything below them in the table moves down exactly 36pt, as pdf.js draws it. Shapes this rule cannot answer are refused by name rather than guessed: a repeating subform bound by `ref` or `match="none"`, an unnamed one when there is data, more than one instance in a positioned container, and a repeating page subform, which needs page breaking. (164g.2)

- **`ConvertXfaToAcroForm` sizes growable XFA fields and draws from their text.** A field or draw that leaves its width or height to its content -- an absent `w`/`h`, or `minW`/`minH`/`maxW`/`maxH` -- used to convert without a widget, along with every field after it in its flow. It is now measured with the face its template names: one embedded in the document, else one in a registered font folder, else, for Arial, Times New Roman and Courier New only, the bundled Liberation face, which matches them in advance widths and line metrics exactly. Plain and rich (`exData`) text are both measured, a field with no value measures one line, and a password measures its mask, never its value. `min*` is a floor and `max*` a ceiling in every layout, as XFA 3.3 p. 276 says; a `min*` above its `max*` is swapped and reported in the new `XfaConvertReport.warnings`. Anything it cannot measure faithfully -- an unresolvable face, a missing glyph, letter spacing, a list, a display picture over a value -- is refused by name, never estimated. Checked against pdf.js's XFA layout of OPM Form 1644, table by table: every field agrees, and the one place they differ (pdf.js ignores a `minH` inside a flowed parent) is asserted as an exact difference. (164g.7)
- **XFA fields under flowed subforms now get widgets.** `ConvertXfaToAcroForm` used to place a field only when every container above it used `layout="position"`, so a field inside a `tb`, `lr-tb` or `table` subform converted as a fillable dict that nothing drew. It now lays those containers out from the sizes the template states — each field's `w`/`h`, a table's `columnWidths`, and the extent a container takes from its children — following the XFA 3.3 specification's flowing-layout and table rules, cited by page in the source. Checked against the rects Adobe's own layout engine wrote into IRS f1040: the 40 table cells of its dependents section, previously unplaced, now land exactly on Adobe's rects, so all 199 of that form's fields have widgets. Shapes the specification does not settle, and anything whose size depends on text measurement, repetition or page breaking, still convert without a widget and are reported with a reason; positioned layout is now the same engine, which also applies a container's margin and `anchorType` as the specification says. A field with `presence="hidden"` or `"inactive"` now converts without a widget even on a positioned page, since it takes no space in the layout. (164g.1)
- **Numbered headings in a Flow.** `FlowOptions.headingNumbering` numbers every heading the flow holds — `AddHeading` and the headings `flow.AddMarkdown` and `flow.AddHtml` add count as one sequence — once at `Render`, in order. Each level is a Word-style template whose `%n` is level n's counter written in that level's own format, so `1.`, `1.1.`, `Chapter 1`, `A.` and `i)` are all expressible, with a `start` per level; `{}` gives 1., 1.1., 1.1.1. A level advancing restarts every deeper one, and a level never reached shows its start value, which is Word's rule (an H3 straight after an H1 reads 1.1.1). `AddHeading(..., { numbered: false })` leaves one heading out, and DOCX headings keep the labels Word gave them. A flow without the option is byte-identical to before. (v9j3.6)

- **Running heads, footers and page numbers in a Flow.** Two `FlowOptions` callbacks: `onPage(page, index)` runs as `Render` creates each page, before any content lands on it, so what it draws sits underneath; `onRendered(pages)` runs once after layout with every page in order, so a footer can say "Page 3 of 10". Both reach `doc.AddMarkdown`, `doc.AddHtml` and `doc.AddDocx`, which build a Flow underneath. In a tagged flow everything a callback draws through the authoring APIs — text, graphics, images, barcodes, SVG, templates, tables — is wrapped as an `/Artifact /Pagination` sequence, so a running head passes `ValidatePdfUa` with no extra work; a drawing the caller tagged or artifacted itself is left alone. An untagged flow writes exactly what the same calls would write after `Render`. (v9j3.5)

- **Rounded corners and background images on boxes.** HTML boxes now honour `border-radius` — per corner, elliptical with `/`, and in percentages of the border box, scaled down together where corners would overlap so `9999px` makes a pill rather than a broken path — and `background-image` as a `url()`, a `linear-gradient()` (angles, `to` sides and corners, stops outside 0–100% extending the line rather than clamping the colours) or a `radial-gradient()` (circle or ellipse, the four size keywords, `at` a position), with `background-size` (`cover`, `contain`, lengths), `background-repeat` and `background-position` including the four-value edge-offset form. `doc.NewFloatingBox` takes the same through `radius`, a gradient `background` (`BoxGradient`) and `backgroundImage` with a `fit` of `stretch`, `cover`, `contain`, `tile` or `none`. One painter (`boxdraw.ts`) serves both, over one pure geometry module (`boxpaint.ts`), so an HTML box and a FloatingBox cannot round or ramp differently. A box split across columns or pages follows `box-decoration-break: slice`: only its true first and last corners round, and the background is laid out over the WHOLE box and clipped per slice, so a gradient continues across the break rather than restarting. Checked against headless Chrome on 18 text-free fixtures — the worst differs on 0.21% of pixels, all along antialiased curves. All ink is artifacted in a tagged flow. One layer, and no `repeating-*` or `conic` gradients, `space`/`round`, `background-clip`/`origin`/`attachment`; see Limitations. (v9j3.4)

- **Tab stops.** `tabStops` on `AddTextBlock`, Flow paragraphs, headings and list items, or once on a Flow, moves the text after a tab to a stop. A stop can be left, right, centre or decimal-aligned, and its gap can carry a leader: dots, middle dots, hyphens, underscores or a solid line. Past the last explicit stop come default stops every `defaultTabInterval` (36pt). Stops are measured from the left text edge, before any paragraph or list indent, as Word measures them, so a stop lands where it says however the paragraph is indented. A stop is chosen strictly past the pen, so a tab always moves forward. If no stop fits on the line, the tab ends it, and text after a right, centre or decimal stop that is wider than the room before it starts at the pen rather than overprinting what precedes it. In justified text, word spacing stretches only after the last tab. Leaders are artifacts in tagged output, and their glyphs are counted by the same function TOC rows use, so the two agree byte for byte. DOCX import now renders Word's tab stops: it resolves them down the style chain, where they accumulate and a `clear` removes an inherited one, and reads `w:defaultTabStop`; until now every `w:tab` became a reported space. The positions were checked against Word 2010 through COM for left, right, centre and decimal stops, default stops, a cleared style stop and a dot leader. All eight land exactly where Word puts them. A Word and a LibreOffice document carrying stops now join the corpus, read by both applications. A tab in a table cell is still reported. Without `tabStops`, a tab draws nothing and output is unchanged. (v9j3.1)
- **Note marks link to their notes and back.** Every footnote and endnote citation mark in a Flow — hand-built, Markdown or DOCX, in a paragraph, a list or a table cell — is now a GoTo link to its note, and the note's own mark links back to its first citation, as Word, LibreOffice and GitHub do. The links are written in one pass once everything is placed, so a link never names a note that has not been placed and may cross pages: an endnote on its own page links back to the page that cites it. A repeated citation links to the one note, whose back link goes to the first. Under a tagged flow each link is a `/Link` structure element holding the mark and its annotation, and `ValidatePdfUa` reports nothing new. On by default; `footnotes: { links: false }` and `endnotes: { links: false }` turn it off per kind and reproduce the earlier output byte for byte, which the identity fence asserts. In a single rect (`page.AddMarkdown`, `page.AddDocx`) a note that does not fit is not placed, and its citation gets no link. (v9j3.3.4)

- **Footnotes and endnotes in table cells.** A run in a Flow table cell may now cite a note — `addCell([{ text }, { text: '', footnote: { content } }])` — and Markdown and DOCX tables do the same. Until now a hand-built flow threw `TypeError`, and Markdown and DOCX reported the citation and drew nothing (Markdown as its literal `[^label]`). `table()` lowers the cited runs on a private copy of the builder, so the builder you passed is never changed and `page.AddTable`, which has no foot to put a note at, still refuses such a run. A table splits by row, so a row and its notes always share a page: a cited row that does not fit with its note moves on. A note cited from a repeating header row is placed once, with the first slice, while its mark repeats in the header on every page. Under a tagged flow the `/Note` sits under the cell's `/TD` or `/TH`. Numbering runs row-major, and `restart: 'page'` and `RestartNotes` apply as they do to paragraphs. `addCell` and `addRow` are typed to accept the note-carrying `FlowTextRun`. Checked against Word 2010: the footnote Word places in a table cell of the `notes` corpus file now draws as number 3 of its section, as Word numbers it. (v9j3.3.3)

- **Word footnotes and endnotes.** `flow.AddDocx`, `page.AddDocx` and `doc.AddDocx` used to report every footnote and endnote reference as dropped; now the notes render through the Flow footnote engine. The reader parses `footnotes.xml` and `endnotes.xml` with the same code as the body, so a note keeps its paragraphs, lists, tables, images and links. A note's links and images resolve against that part's own relationships, not the document's. Word's separator entries are skipped, and a custom mark (`w:customMarkFollows`) is drawn as the mark. Word's numbering is honoured: the format (decimal, lower/upper roman, lower/upper letter, chicago symbols), the start, and a restart each section or each page, read from `settings.xml` and the last section. A section with a different format, a note placement the engine cannot do, and a reference to a missing note are reported in `skipped`. `page.AddDocx` places the notes after the content inside its rect, tagged under a `structParent`. Checked against Word 2010 and LibreOffice 26.8 reading a new `notes` recipe in the DOCX corpus. That corpus found that Word writes a custom mark into the note body and that LibreOffice puts a tab after its own number; both would otherwise have been drawn. LibreOffice also ignores Word's per-section restart, so that rule is held to Word alone. (v9j3.3.2)

- **Note numbering that restarts.** `flow.RestartNotes(kind?)` restarts footnote or endnote numbering (or both) at a point in the flow and draws nothing. `footnotes: { restart: 'page' }` numbers footnotes from 1 on every page. A footnote's number then depends on where its line lands, so it is assigned each time its element is offered to a column, before anything is measured there. A line pushed to the next page is renumbered there, its gutter mark with it, and a mark never changes after its line is placed. Endnotes refuse `'page'`, since they do not sit on the page that cites them. A flow using neither is byte-identical, and a hash fence recorded before the change holds that. (v9j3.3.2)

- **Markdown footnotes.** With `{ gfm: true }`, `parseMarkdown` reads GitHub's footnotes — `[^label]` citations and `[^label]: …` definitions, which may hold several paragraphs, block quotes, lists and code indented under them — and `flow.AddMarkdown`, `page.AddMarkdown` and `doc.AddMarkdown` render them through the Flow footnote engine. The grammar is transcribed from `cmark-gfm`, GitHub's own implementation, function by function, and checked against the 10 footnote examples in its test data, vendored at pinned commits — the GFM spec document predates the extension and has none. In the tree a citation is an `MdFootnoteReference` numbered by first citation, labels match by Unicode case folding as link labels do, the first definition of a label wins, an uncited definition is dropped, and a citation with no definition stays as its literal text; the cited definitions sit on `MdDocument.footnotes` in number order. Rendered, the mark takes the style of the text it follows — a citation in bold text gets a bold mark — and the note goes at the foot of the column, or after the content with `footnotePlacement: 'end'`, as GitHub shows it. A definition cited three times is one note under one number with three marks. Note bodies are mapped by the same code as top-level blocks at `style.footnoteSize` (default 8pt), with their code and heading sizes scaled to match. `page.AddMarkdown` has one rect and no column foot, so it numbers the notes and places them after the content inside the rect, under the separator; what does not fit is in the returned `remainder`, and under a `structParent` each note is a `/Note` beside its citation, as in a tagged flow. Note bodies default to the flow's own note size under `flow.AddMarkdown`, so the gutter mark always matches the body it labels. A citation inside another note is drawn as its literal `[^label]` and reported in `skipped` as `footnote (nested)`, rather than refused; a citation in a table cell renders since v9j3.3.3. With `gfm` off nothing changes. (v9j3.3.1)

- **Footnotes and endnotes in Flow.** A run in `AddParagraph`, `AddHeading` or a list item cites a note with `{ text, footnote: { content } }` or `endnote`, where the body is text, runs, or any flow elements — a list or an image in a note. Marks are numbered across the flow before anything is laid out (footnotes `1, 2, 3`, endnotes `i, ii, iii` by default; `format` also offers upper roman, alpha and `* † ‡ § ¶ #`, every one drawable in a Standard-14 face), so a mark's width never changes after a line was measured; a `mark: '*'` overrides one and takes no number. A footnote is placed at the foot of the column holding its reference, under a separator rule. Before each element is placed, the engine asks which references the lines that would fit contain and finds the largest budget at which those lines and their whole notes share the column — so the lines above a reference still fill the page, a line whose note will not fit below it moves on with its note, and only a note too tall for an empty column is split, continuing at the foot of the next. A column filled by an earlier note's continuation holds later content back rather than separating another reference from its note; the footnote area never rises over a float; and a heading kept with its next paragraph counts that paragraph's own footnotes. Endnotes follow the flow's content, or start a new page with `endnotes.newPage`. In a tagged flow each note is a `/Note` holding its mark and its body, placed as a child of the element that cites it — so assistive technology reaches a note where it is referenced — with an `/ID` registered in the structure tree's `/IDTree`; the separator is an artifact. A flow citing no note takes exactly the path it took before, so its output is byte-identical. A note reference anywhere else — a table cell, a floating box, `AddTextBlock`, a single-rect placement such as `placeElements` — is refused with an error rather than drawn without its note. Markdown footnotes followed in v9j3.3.1, which also let one `FlowNote` be cited more than once; Word footnotes are a separate follow-up. (v9j3.3)

- **`TextRun.rise`.** A run may shift its baseline by `rise` points, emitted as `Ts`: the superscript behind a footnote mark, and available on any run. It moves the ink and not the layout — the line keeps the height its font size gives it — and the run's own underline, strikethrough, background and link rectangle follow the raised baseline, while a block-level decoration stays on the line. A run without `rise` emits nothing new. (v9j3.3)

- **Hyphenation in reflow.** `ReplaceText` and `RestyleText` with `adjust: 'reflow'` take `hyphenate` — the options `AddTextBlock` takes — and break a word that no longer fits at a Liang pattern point (or a soft hyphen with `mode: 'manual'`), drawing a hyphen in the word's own font, else the registered same face or a `fallbackFonts` face; a point no face can draw is skipped. Until now a word that no longer fit moved whole to the next line, leaving ragged gaps a fresh layout would have hyphenated. The wrap goes through the same engine as `AddTextBlock` — every drawn glyph or replacement character becomes one run measured at its exact advance — so a reflowed paragraph breaks exactly as a fresh hyphenated block of its new text would, which is what the tests compare against, glyph origin by glyph origin, in ragged and justified text. A replacement hyphenates too, split inside its own show operator with a `Tm`, keeping its style on both halves and on the hyphen. Without `lang` each paragraph uses its own `/Lang` (structure element, then document), and one with no bundled patterns reflows whole words. A soft hyphen (U+00AD) ending a line is removed when the reflow rejoins its halves. A drawn `-` is always kept: it may be an author's compound hyphen, and the patterns cannot tell — English breaks `wellknown`, `selfevident` and `cooperate` exactly where the compound's hyphen sits — so removing one would silently rewrite `well-known` as `wellknown`. The cost is that re-wrapping text hyphenated with drawn hyphens can bring one mid-line. Links, text-markup annotations and `RestyleText` decorations over a split word cover each line it lands on, the head through its hyphen. Off by default, and then output is byte-identical. (6y39)

- **Opt-in hyphenation.** `hyphenate: { lang }` on `AddTextBlock`, Flow paragraphs and lists (or once on the flow), table cells and `AddMarkdown` breaks a word that does not fit at a Liang pattern point and draws a hyphen, choosing the rightmost point that fits; a word wider than the whole column hyphenates before falling back to the plain split. Patterns for en-US, en-GB, de, fr, es, it, nl, pt and pl come from TeX's hyph-utf8 at a pinned commit, ship compressed, and are decoded only when a document first asks for that language; each carries its own licence. `mode: 'manual'` uses only the soft hyphens (U+00AD) already in the text, which are then invisible except at a break. A tag matches by RFC 4647 and an unlisted region falls back to its language (`en-AU` → en-US); French and Italian elisions hyphenate as the patterns intend. A word's later lines reuse the whole word's break points rather than treating each remainder as a new word, and the break is chosen in time linear in the word. The engine agrees with `hyphen`, an independent JavaScript implementation, on all 145 reference words across the nine languages. Off by default, and then every byte of output is what it was. (v9j3.2)

- **A replacement `color` reaches stroked text and colours named outside a form.** `ReplaceText` and `RestyleText` changed only the fill, so outlined text (render modes 1, 2, 5 and 6) kept its old stroke and a stroke-only replacement did not change colour at all; such text is now stroked in the new colour too, and the previous stroke put back after it. And where the colour in force had been set through a named colour space or pattern on the page while the text sits in a Form XObject — `/P0 scn` before a `Do` is the common shape — the call was refused, since the name does not resolve inside the form. That entry is now copied into the form's own `/Resources`, under the key that already names it there or a fresh one, so the restore draws the same colour. Fill-only text is written exactly as before. (u3l5.9)

- **`RestyleText` changes how found text looks without changing it.** `page.RestyleText(find, style)` and `doc.RestyleText(...)` take `color`, `fontSize`, `font`, `underline`, `strikethrough` and `background`. Colour, size and font go through `ReplaceText`'s own machinery with each match rewritten as its own text, cut at every show-string boundary so no part of a match moves to another operator; a colour alone keeps the original glyph bytes, and a font change re-encodes with `fallbackFonts` and `onUndrawable` as `ReplaceText` does. Decorations use the vocabulary and geometry of `AddText`'s `DecorationOptions`, so a restyled word and an authored one decorate alike — checked against `AddText` itself — and are painted in the text's own content stream, the background just before its text object and the rules just after, in a frame along the text's own baseline, so rotated, scaled and form-drawn text is decorated where it is. Metrics come from the restyled font, else the drawn font's embedded program, its Standard-14 family, or its descriptor. A size or font change can use `adjust`, and a decoration follows a word `'reflow'` moves. Decorations are artifacts in a tagged document, placed outside the structure content they decorate. A decoration starts where the text now starts — after an earlier resized match or an `adjust` kern on the same line — and a form several pages share through one `/Resources` dictionary is restyled once by `doc.RestyleText`. Vertical text, and a text object split across content streams, are refused before anything changes. (u3l5.6)

- **`ReplaceText` can re-wrap the paragraph around a replacement.** `adjust: 'reflow'` moves words between lines so a longer or shorter replacement reads like text that was always there. Words wrap through `layoutRuns`, the engine `AddTextBlock` uses, as unbreakable units — a replacement containing spaces is one unit, so it is never split across lines; the paragraph keeps its alignment — left, right, centred or justified, detected from its original line edges — and its first-line indent, and grows only into free space below it. A ragged paragraph wraps to the width of its widest line, the only width the page records. Lines before the edit keep their breaks, and once a new break lands on an original one the rest keep theirs too, moving by the lines added, since a producer's breaks need not be the ones a greedy wrap would choose. Nothing is re-encoded: each moved word gets a `Tm` or a `TJ` kern, so fonts, colours, the producer's own `TJ` kerning and marked content survive, a Form XObject drawn twice is rewritten once, and after the paragraph the line matrix is put back so a following paragraph positioned by `Td` does not move. Links and highlights, underlines, strike-outs and squiggles over the paragraph get new quads from their moved words, one per line, and a markup annotation's appearance is redrawn for its new rect. A tagged document's paragraph is its block-level structure element; otherwise it is the text block `GetStructuredText` reports, through one shared grouping. A paragraph that could be overprinted is refused rather than guessed at — vertical, rotated or unequally scaled text, two columns sharing baselines, glyphs in two scopes, another paragraph's text in the same pen chain, other ink inside it, an annotation that is not anchored to text, uneven line spacing, or no room below — with `UnsupportedFeatureError` naming the reason, or through `onUnreflowable`, which replaces that paragraph without reflow and reports `{ page, match, reason }`. Checked against `AddTextBlock` itself: reflowing a left or justified block to new text puts every glyph where a fresh block of that text, in the paragraph's measured box, does. `GlyphEvent` gains `tm`, `tlm` and `ctm`. (u3l5.5)

- **`ReplaceText` can keep the rest of the line in step with a replacement of a different width.** `adjust: 'shiftRest'` moves everything after the replacement on its line by the width difference, so a longer word no longer runs into the next one. `adjust: 'spaceWidth'` takes the difference out of the word gaps after the replacement instead, so the line keeps its end. A gap gives up at most half its width, so words never touch, and what the gaps cannot absorb shifts the rest of the line; a run of spaces counts as one gap. `adjust: 'none'`, the default, writes exactly what it wrote before. Before this, text after a match in the same show operator moved with it while text positioned by its own `Td` or `Tm` did not, so a wider replacement overlapped it. Both modes insert `TJ` kerns, and only where needed: the planner tracks the shift each glyph already gets from the pen and the shift it should get, and writes a kern only where they differ. The width difference is measured with the matched text's own `Tc`, `Tw`, `Tz`, size and scale. It includes the TJ kerns a match drops and any styled size. The suite checks it against the renderer's own pen: a follower in a separate operator lands exactly where one in the same operator does. "The rest of the line" is the page's reading order, so a word drawn earlier in the stream but later on the line moves too. Vertical text is refused. `GlyphEvent` gains `charSpacing`, `wordSpacing` and `hscale`, the `Tc`, `Tw` and `Tz` in force. (u3l5.4)

- **`ReplaceText` matches by case and whole word, and styles the replacement.** `ReplaceTextOptions` gains `ignoreCase`, `wholeWord`, `font`, `fontSize` and `color`, and `doc.ReplaceText` takes them like `page.ReplaceText`. `ignoreCase` and `wholeWord` are search options, so `Search`, `SearchAnnotations`, `RedactText` and `MarkRedactText` take them too. A string is matched under Unicode simple case folding and a `RegExp` gains the `i` flag. A whole word has no letter, digit, combining mark or `_` on either side; a rejected match resumes one character on rather than past its end, so in `ba a a` the whole-word `a a` that starts inside the rejected one is still found. `font`, `fontSize` and `color` restyle the replacement alone, never the text around it. The font and size switch with `Tf` and back. `fontSize` is in points as rendered, so text drawn under a 2x scale gets a `Tf` of half the number. The colour is set with `rg`, and the previous fill is put back by re-emitting the operators that set it, its `cs` included, so a CMYK or spot fill stays CMYK or spot rather than becoming its RGB approximation. To make that possible `GlyphEvent` gains `fillState`, the fill operators in force and the scope that named them. A size or font change where no font can be named — a Form XObject without its own `/Resources` — is refused, and so is a colour whose fill came from a named colour space set outside the form, which would not resolve inside it. Both refusals happen while planning, so the document is unchanged. `MarkRedactText` used to pass `includeHidden` on to the annotation options; it no longer does. (u3l5.3)

- **`ReplaceText` falls back to other fonts for characters the matched font cannot draw.** `page.ReplaceText(find, replacement, { fallbackFonts })` and now `doc.ReplaceText(..., options)` write each character in the first font that can draw it: the matched glyph's own font, then — with `matchRegisteredFonts: true` — the same face found by PostScript name in folders registered with `RegisterFontFolder`/`RegisterSystemFonts` (the subset tag stripped from `/BaseFont`), then each fallback in order, Standard-14 names or `AddFont`/`LoadFontByName` handles. The decision is per character, so only what the original cannot draw changes face. A foreign run is written by splitting the show operator and switching font with `Tf`, at the original size, spacing and colour, and the original font is restored straight after, so the rest of the line is drawn as before. A replacement the original font can fully draw is byte-identical to before. A character no font can draw throws `UnsupportedFeatureError` naming it and the page, or, with `onUndrawable`, is left out and reported as `{ page, match, missing }`. A scope that cannot take a switch — a Form XObject without its own `/Resources`, or one whose font was set on the page and inherited — gets no fallback. `GlyphEvent` (and so `TextMatch.hits`) gains `tfKey` and `tfSize`, the `Tf` in force. Re-subsetting the document's own embedded font to add glyphs is not done. (u3l5.2)

- **Sanitize reports an embedded search index.** An embedded search index, which Acrobat Pro adds through Manage Embedded Index, is a word index of the document's text. It holds every word, so it is the one piece of private data that can keep the content of text a sanitized page no longer shows. It lives in the catalog's `/PieceInfo` as `/SearchIndex`, holding a `%PDX-3.2` catalog stream and the `.idx` word data. `privateData` was already removing it with the rest of `/PieceInfo`. The report's `privateData.searchIndex` now says when one was there. The location comes from the strings of Acrobat DC 26.1's own `Search.api` plug-in: that release names `PieceInfo`, `SearchIndex`, `IsFreshIndex`, `PDXFile` and `IndexFile` in that order in the code that embeds the index. No file indexed by Acrobat itself is vendored yet. (74mf.5)

- **Sanitize's removals are checked in the saved file, and an incremental save after it is refused.** After `doc.Sanitize()`, `Save({ incremental: true })` now throws `UnsupportedFeatureError`. An incremental update appends to the bytes the document was opened from, and those still hold every removed script, attachment and comment, so a "sanitized" file saved that way carried all of it in its first revision. A plain `Save()` writes a fresh file and was always clean, and it also drops any earlier revisions the opened file carried. Every category is now checked against the SAVED bytes rather than the live model, plain and compressed. The search reads the raw file, every object as re-serialized, and every stream's DECODED payload, and checks hex and UTF-16 spellings of each marker. A raw byte search alone cannot see inside a deflated stream: an attachment's contents never appear in the file as written, so such a check passes whether the attachment leaked or not. Each check is therefore paired with a control that must find every marker in the unsanitized file. (74mf.4)

- **Sanitize can replace every page with its rendering.** `doc.Sanitize({ pagesToImages: true })` renders each page and replaces its content with that one image, which removes what a page hides in its own content — white text on white, text under a picture, glyphs clipped away or outside the crop box — that no key-level removal can reach. It is the one Sanitize category that is off by default, because it is lossy: the page stops having text, vectors and fonts. An object chooses `dpi` (default 150, at most 1200), `format` (`'flate'`, lossless, the default, or `'jpeg'`) and `quality` (JPEG only). The page dictionary is kept, so its size, `/Rotate`, crop box, labels and every link or bookmark pointing at it stay valid. The image is drawn through the inverse of the render's own page-to-pixel matrix, so a rotated page or one whose crop box is off the origin renders within two levels per channel of the original. Annotations are left out of the rendering; those that survived the other categories stay annotations rather than being drawn twice. The page tree's inherited `/Resources`, each page's `/Group` and the structure tree go too, since the marked content they described no longer exists. No text layer is kept: one built from the page's own text would carry exactly the hidden text this removes, so the README shows following it with `MakeSearchable`, which OCRs the rendering and finds every converted page image-only. A bad `dpi`, `format` or `quality`, or a `quality` without `'jpeg'`, is refused before anything changes. (74mf.3)

- **Sanitize removes private application data too.** `doc.Sanitize()` gained a seventh category, `privateData`, also on by default. It removes `/PieceInfo` page-piece dictionaries — where producers such as Illustrator keep private application data, sometimes a whole native copy of the artwork — together with the `/LastModified` stamp that dates each one. It covers the catalog, pages and form XObjects, the last reached only through `/Resources`, which is why every object is visited rather than only the catalog's tree. It also removes page `/Thumb` thumbnails, web-capture data (catalog `/SpiderInfo` and page `/ID`) and the catalog `/Perms` dictionary, which is how Reader usage rights are granted, so a file that enabled commenting in Reader stops doing so. Anything only these referenced is dropped by the next `Save()`. `/LastModified` on a dictionary with no `/PieceInfo` is left alone. The report's `privateData` section counts each. (74mf.2)

- **Remove hidden data in one call.** `doc.Sanitize(options?)` removes what a document carries beyond what it shows, in place, and returns a `SanitizeReport` saying what each category removed. The six categories are each on by default, and `false` keeps one. `metadata` removes `/Info` and every XMP packet, the catalog's and object-level ones alike. `actions` removes document-level JavaScript, `/OpenAction`, every `/AA` (catalog, page, annotation and field — including a non-terminal field node, which no annotation walk reaches) and every annotation and bookmark `/A`. A GoTo action on a link or bookmark becomes the plain `/Dest` it named, with its `/Next` chain dropped, so navigation survives and the script slot does not. `attachments` removes the `/EmbeddedFiles` tree, a catalog `/AF` (including a PDF/A-3 file the tree does not list), file-attachment annotations with their popups, and a portfolio `/Collection`. `annotations` removes every other annotation except form widgets; it removes them rather than flattening them. `forms` flattens the form, so values are baked in and `/AcroForm` goes. `layers` flattens optional content first, so hidden widgets and annotations are deleted before anything bakes them in. Before the same call existed, each of these was a separate call, and `/AA`, outline actions and object-level XMP had no call at all. A report section is `undefined` when its category was kept, so "kept" reads differently from "nothing found". An unknown or non-boolean option is a `TypeError`, so `{ metaData: false }` cannot silently strip what it meant to keep. A signed document is refused with `UnsupportedFeatureError`, because `Save()` would otherwise return the signed bytes and discard every change. Both refusals happen before anything changes, and a document with nothing to remove is not marked modified. Removing XMP also removes any PDF/A or PDF/UA identification. (74mf.1)

- **Graphical comparison.** `doc.CompareRendering(other, options?)` renders each page pair and reports which pixels changed: per page the changed and total pixel counts, their ratio, and the changed regions as page-space rectangles, plus document totals and an `identical` flag. It sees what text comparison cannot — a recoloured heading, a replaced image, a moved line — and says where, not what. `dpi` sets the resolution (default 72); `tolerance` lets each channel differ by up to n of 255 levels before a pixel counts, to absorb anti-aliasing noise between producers; `mergeDistance` (points, default 6) joins changes that close into one region; `annotations: false` leaves annotation appearances out. `image: true` adds a PNG per page: the second document's page faded, every changed pixel in red. Regions go back to page space through the inverse of the render's own page-to-pixel matrix, so rotated and cropped pages need no special handling, and grouping runs on a coarse grid so a noisy difference costs time linear in the page rather than quadratic in its specks. A page only one document has is compared against a blank page. Neither input is changed. (aq4a.5)

- **Side-by-side comparison PDFs.** `doc.CompareSideBySide(other, options?)` returns `{ document, comparison }`: a new document with one sheet per page pair — this document's page on the left, `other`'s on the right, tops aligned, separated by `gap` points (default 20) — with each deletion highlighted on the left and each insertion on the right. By default the marks are highlight annotations whose note says what changed (`Deleted: quick`), so a reader can step through them in a viewer's comment list; `marks: 'content'` draws translucent boxes into the page instead, for viewers and printers that hide annotations. A page only one document has gets its own sheet with the other half left empty. Pages are placed as Form XObjects at full size, honouring `/Rotate` and the CropBox, and each mark moves by exactly the transform its page did, so a mark lands where `Search` on the result sheet finds the same word. Neither input document is changed. The comparison options pass through as `compare`; colours as `deleteColor` and `insertColor`. With `tagged: true` the result is tagged: it carries both documents' structure trees, the first and then the second, each half of every sheet resolving to its own document's elements; every highlight is an `/Annot` element whose alternate text is its note, collected in a `Changes` section; drawn boxes are artifacts; and the first document's language is kept. The two pages on a sheet both number their marked content from 0, so the right page's are renumbered in its placed copy — inline, through named property lists and inside nested forms — and its structure is cloned with the same offset. Two Word 2010 revisions compared this way report exactly the PDF/UA issues the source files do, and no untagged content; a source that was never tagged contributes no structure, and its half stays untagged. (aq4a.4, aq4a.7)

- **Comparison reports in HTML, Markdown and JSON.** `comparisonToHtml(result, opts?)`, `comparisonToMarkdown(result, opts?)` and `comparisonToJson(result, opts?)` write out what `doc.CompareText` found. HTML marks deletions with `<del>` and insertions with `<ins>`, as a complete document with a style sheet and a summary line (deleted and inserted counts, similarity) or, with `fragment: true`, as markup to embed. Markdown uses GitHub's `~~deleted~~` and `**inserted**` around whole words; at character granularity it uses inline `<del>`/`<ins>` tags instead, because a mark inside a word next to punctuation would leave delimiters that do not close. Every Markdown output is checked by reading it back with this library's own GFM parser. Unchanged text is shown in the second document's spelling, so the report reads as the new version with deletions struck in place; `context: n` keeps n unchanged words either side of each change and cuts longer stretches to `…`. A change that is only whitespace is shown as `␣` rather than vanishing inside its mark. Pages mode gives each page pair its own section, headed by its page number and whether only one document has it. JSON carries the granularity, stats, `minimal` and every change, with page spans unless `spans: false`. `TextComparison` gained a `granularity` field, which says how runs join. (aq4a.3)

- **Compare the text of two documents.** `doc.CompareText(other, options?)` returns what was deleted, inserted and kept, as runs in reading order with token counts and a `similarity` score. Each run carries `TextSpan`s — page number, text and one page-space quad per line — computed by the same layout and placement `Search` uses, so a changed word has exactly the quads `Search` would report for it and can be highlighted on either document. By default each document is read as one text, so text that reflows across a page break is no change; `mode: 'pages'` pairs page with page and reports an unmatched page as wholly inserted or deleted. `granularity: 'character'` finds changes inside words, with whitespace collapsed (a moved line break is no change) or ignored; `ignoreCase`, `region` and `exclude` scope the comparison by `Search`'s centroid rule; hidden optional content is left out unless `includeHidden`. The diff is Myers' algorithm in linear memory and finds the smallest diff — checked against an independent longest-common-subsequence table — up to a search budget; past it a stretch is reported as a whole deletion plus insertion and `minimal` says so, so a refused search is never mistaken for a rewrite. By default a semantic cleanup then folds every unchanged stretch strictly shorter than the edits on both sides of it into one change, so a deleted sentence and the paragraph replacing it are not split around a word they happen to share; `cleanup: 'none'` returns the smallest diff. Two revisions of a document written by Microsoft Word 2010 are vendored with the list of edits made between them, and the comparison reports exactly those edits — that pair is what showed the cleanup was needed, and that diff-match-patch's `<=` rule merges independent one-word edits on words where strictly shorter does not. Comparison is of text: appearance-only changes do not register. (aq4a.2)

- **Summarize selected pages, ask questions and describe figures.**
  [`Summarize` and `Ask`](README.md#summarize-ask-and-describe-images)
  use extracted text. Long summaries combine shorter summaries in stages.
  Questions send locally ranked passages in one model call and return the
  excerpts alongside the answer. Only pages supplied to the model can
  appear in the citation list. `GenerateAltText` can write `/Alt` on tagged
  figures and tag an untagged document using generated descriptions.
  Review the answer against its excerpts and check the figure report
  for missing descriptions before saving. (3ywf.4)

- **Add a searchable text layer to scans.**
  [`MakeSearchable`](README.md#make-scanned-pages-searchable) accepts an OCR
  engine or a vision model through `aiOcrEngine`. It maps pixel boxes through
  the page crop and rotation, then writes invisible text with an embedded
  glyphless font. The report counts accepted and dropped spans per page.
  Existing text is skipped by default. Documents with signature fields are
  refused. The geometry tests check the saved layer, search and extraction,
  and compare the rendered page before and after the edit. (3ywf.3)

- **Choose the model and endpoint for AI features.**
  [`AiModel`](README.md#connect-an-ai-model) accepts a caller's `complete`
  implementation. The built-in `openAiModel` client uses Node's `fetch`
  for compatible chat completions and has no default endpoint. It sends
  images as encoded bytes, limits each attempt to 120 seconds and 4 MiB
  of response data by default, and retries selected transient failures
  twice. It reports refusals and truncated replies as `AiServiceError`
  and redacts the configured `apiKey` from service error messages.
  (3ywf.1, 3ywf.2)

- **Word documents render to PDF.** `doc.AddDocx(bytes)` renders a `.docx`
  as freshly sized pages, `flow.AddDocx` appends one to a flow beside other
  content, `page.AddDocx(bytes, rect)` lays one into a rectangle, and
  `docxFileToPdf(in, out)` does the whole trip from a file. It is a documented
  subset over the existing flow engine rather than a Word layout engine, so
  the result paginates, tags (`/H1`..`/H6`, `/P`, `/L`, `/Table`, `/Figure`)
  and mixes with Markdown, HTML and hand-built content — and it reflows rather
  than reproducing Word's line breaks. What renders: paragraphs with their
  resolved styles, alignment, spacing, line spacing and indents; headings by
  outline level; bold, italic, underline, strike, size, colour and highlight;
  lists; tables with column spans, vertical merges, shading and repeating
  header rows; images inline and as block figures; external hyperlinks; and
  the last section's page size and margins. Lists carry Word's OWN labels
  (`1.a)`, numbering that continues across an interrupting paragraph), which
  is why the flow engine gained `FlowListItem.label`, and Word's indents
  render because paragraphs and headings gained an `indent` option (`left`,
  `right`, `firstLine`, negative for a hanging indent) — both opt-in, with
  existing output byte-identical. A font that is not registered falls back to
  Times, Helvetica or Courier by the class the DOCX's own font table states
  for it, rather than by a guessed table of font names, and is reported.
  Adjacent paragraph spacing COLLAPSES to the larger of space-after and
  space-before: the design assumed Word adds them, and measuring Word 2010
  through COM over seven cases showed it does not. Everything outside the
  subset is counted in `skipped` as `{ name, count, kind }` — `dropped` for
  what drew nothing (headers, footers, footnote references, an unreadable
  image) and `degraded` for what drew differently (tab stops, internal links,
  fields, tracked changes, a nested table) — so a caller can tell a lost
  construct from an empty document. Legacy `.doc` is not read. (m2fp.5)

- **Acrobat's standard form scripts now take effect, without running any
  JavaScript.** A field's calculate, format, keystroke and validate scripts
  are recognised when they are exactly one call to one of Acrobat's 17
  standard AForm functions with literal arguments — `AFSimple_Calculate`,
  `AFNumber_Format`, `AFDate_FormatEx`, `AFRange_Validate` and the rest — and
  implemented natively. Everything is opt-in, so existing output is unchanged:
  `form.Recalculate()` recomputes totals once, in `/CO` order, as Acrobat
  does; `field.FormattedValue`, and `{ format: true }` on
  `GenerateAppearances` and `FlattenForm`, draw `$1,234.50` rather than
  `1234.5` while `/V` stays raw; `form.CheckValues()` reports values the
  form's own rules reject; and `form.EnforceRules = true` makes the `Value`
  setter refuse them. A script that is anything else is reported, never run.
  The semantics are transcribed from pdf.js's Apache-2.0 AForm and checked
  against 11,448 goldens generated from it, and the recogniser accepts 59 of
  the 63 AForm scripts in pdf.js's own Acrobat-authored test corpus — the
  other four are expressions or a mistyped argument, correctly refused. Three
  divergences are stated in the README: strict date matching, no red text for
  negative numbers, and no rewriting of a value under `EnforceRules`. (jzn8)

- **`Optimize({ images: { progressive: true } })` writes progressive JPEG.**
  The image pass wrote baseline (SOF0) only. With the flag it writes a
  spectral-selection progressive file (SOF2): one interleaved DC scan, then
  one AC scan per component, coding trailing zeros as EOB runs. Successive
  approximation is not written. The decoded pixels are the baseline
  encoding's exactly, checked through `jpeg.ts`'s own progressive decoder. A
  scan walks the component's own block grid rather than the MCU-padded one,
  which is what a 227x149 photograph with subsampled chroma exercises.
  Measured on libjpeg's `testorig` photograph at the default 4:2:0, the file
  is 1.5-2.2% smaller at quality 50-90. At 4:4:4 it is 0.8-1.6% LARGER, since a
  scan per full-resolution chroma plane does not repay itself on a small
  image. On a flat image the EOB runs halve the file (8,710 bytes to 4,451).
  `encodeJpeg` takes the same `progressive` option (29z6.5).
- **`ConvertToPdfA` embeds the bundled substitute for a non-embedded Latin
  Standard-14 font.** It used to report every such font as `FontEmbedded`
  unresolved, on a stated rule of never fabricating assets. A simple `/Type1`
  font naming one of the twelve Latin faces exactly (Helvetica, Times, Courier
  and their styles) now becomes a non-symbolic `/TrueType` with the bundled
  Liberation face as `/FontFile2`, shrunk to the glyphs the page shows. Its
  encoding is rewritten to express the same code -> glyph map over the WinAnsi
  or MacRoman base ISO 19005-2 6.2.11.6 requires. A font with no `/Encoding`
  keeps StandardEncoding's meaning through explicit `/Differences` (`'` stays
  quoteright). `/Widths` is kept, or written from the AFM metrics the text was
  laid out with. The page renders exactly as the non-embedded page did,
  because the renderer already drew these fonts from the same bundled faces.
  The font is declined and left unresolved when a shown code's width disagrees
  with the face's advance by more than 1/1000 em. It is also declined when a
  shown code has no glyph in the face, and for Symbol and ZapfDingbats. The
  width check applies to SHOWN codes only: measured, the Helvetica and Times
  AFMs disagree with the faces on five codes (¯ ± µ · ÷), and failing every
  Helvetica font over an unused `±` would make the pass useless.
  `preserve: ['fontEmbedding']` keeps the old behaviour (29z6.6).
- **`Optimize({ unembedStandard14: true })` removes Standard-14 font
  programs.** It is off by default. It deletes the `/FontFile*` key of a
  simple `/Type1` font whose `/BaseFont` names a Latin Standard-14 face
  exactly (a subset prefix aside; an alias such as `Arial` does not count),
  and nothing else: `/Widths`, `/Encoding` and the descriptor stay. It declines
  per font, reported in `report.unembedSkipped`, wherever a viewer's built-in
  face could draw a different glyph for a code: an encoding the embedded
  program defines, a `/Differences` with no `/BaseEncoding` (relative to that
  program) or naming a glyph outside the Latin sets, a descriptor shared with
  a non-Standard-14 font, and Symbol and ZapfDingbats. It also declines on a
  document that declares PDF/A, PDF/X or PDF/UA. Run before
  `ConvertToPdfA`, conversion embeds the bundled substitute again (29z6.6).
  Measured: unembedding NimbusSans-Regular under `/BaseFont /Helvetica` saves
  its 104 KB program (29z6.4).
- **`Optimize` merges duplicate images by their decoded pixels.** The dedup
  pass used to hash ENCODED payloads. So one picture stored twice, once raw and
  once Flate-compressed (what merging two differently produced documents
  routinely yields), survived as two copies. An image XObject coded only with
  cheap lossless filters (Flate, LZW, RunLength, ASCIIHex, ASCII85) is now
  keyed by its decoded samples plus its dict without the encoding entries. The
  same bytes read as 16x16 RGB and as 16x48 gray are therefore still two
  images, and a one-sample difference is never merged. DCT, JPX, CCITT and
  JBIG2 images keep the byte-identical rule, because decoding them to compare
  would cost more than it finds. The survivor of a group is its smallest
  payload, so the compressed copy is kept. The pass repeats until nothing
  merges, so two images become one once their raw and Flate soft masks have
  merged (29z6.3).
- **`Optimize` subsets OpenType-CFF whole-embeds.** A `/FontFile3` with
  `/Subtype /OpenType` and CFF outlines used to be skipped with "OpenType
  FontFile3 is CFF-outlined". That is the shape an `.otf` takes when its CFF
  will not rebuild. Such a font is now subset as the sfnt it is. The `CFF `
  table goes through the existing CFF shrink that matches its keying: CID-keyed
  stays CID-keyed, and name-keyed keeps its charset names and built-in
  encoding. Every other table is copied through, so `cmap`, `hmtx` and `post`
  still describe the same glyph ids. The keying decides the shrink, not the
  font dict: a CID re-assembly strips a name-keyed program of the names a
  simple dict resolves through. Measured on the bundled NimbusSans-Regular.otf
  (82 KB, 855 glyphs) under a simple `/TrueType` dict, a page showing `AVA`
  goes from 63,657 to 10,919 bytes and renders byte-identically (29z6.2).
- **`Optimize` subsets Type 1 (`/FontFile`) font programs.** They used to be
  skipped outright and listed in `report.skipped`. Now every glyph the
  document never shows has its charstring replaced by an empty
  `0 0 hsbw endchar`. The glyph's name stays defined, so `/Encoding`,
  `/Differences` and `seac` references resolve exactly as before, and the
  private portion is re-encrypted with true `/Length1`-`/Length3`. The glyphs
  a kept `seac` accent composes from are kept too. `/Subrs` is copied whole,
  because any kept glyph may call it.
  Used codes resolve through the renderer's own
  32000-1 9.6.6.2 name chain. A code that names nothing, or names a glyph the
  program does not define, leaves the font whole and reports that code. Measured
  on the bundled NimbusSans-Regular (104 KB, 855 glyphs), a page showing
  `AVA` saves from 104,312 to 24,803 bytes and renders byte-identically
  (29z6.1).

### Security

- **Authenticate certificate revocation evidence.** Verification uses a
  cryptographically matched issuer, checks OCSP responder identity and signing
  authorization, and enforces evidence freshness. CRLs must be complete and
  applicable to the issuer. Invalid or oversized evidence yields `unknown` when
  no other source establishes status. PDF integrity, signature, and chain
  verdicts are evaluated independently. (chp0.8)

- **Preserve protection when signing encrypted PDFs.** `Sign` and `Certify`
  reject an encrypted PDF that would require a rewrite and direct the caller
  to save and reopen it first. Unedited encrypted PDFs can still be signed by
  appending an encrypted revision. `Save`, `SaveAsync`, and `WriteTo` reject
  explicit `encrypt` options on sealed signed bytes. (chp0.7)

- **Font programs cannot exhaust memory or spin on one glyph.** A CFF or
  Type 1 font under a kilobyte, whose subroutines call each other ten times
  per level across the ten levels allowed, exhausted the heap and killed the
  process when a page using it was rendered; a TrueType composite glyph
  fanning out the same way ran for minutes. The new `maxGlyphOperations`
  field (default 100,000) bounds the operators or composite components one
  glyph may take — measured against every glyph of 283 real faces, whose
  maximum was 274 — and raises `ResourceLimitError`. Character maps now count
  the entries they write against `maxContainerItems`: a font `cmap` with
  overlapping segments no longer spins for a minute, one whose range reaches
  0xFFFFFFFF no longer dies on the map size, and a `/ToUnicode` range running
  past U+10FFFF stops there instead of throwing `RangeError`. Fonts embedded
  in a document follow that document's `LoadLimits`, as do `AddFont` and
  `Optimize`. (ibzo.12)

- **Image files and web fonts decompress under the document's limits.**
  `AddImage`, `AddImagePages`, an SVG `<image>` and every other way an image
  file enters a document, and `AddFont` for a WOFF or WOFF2, now decode under
  the same `LoadLimits` a PDF stream does. Before, a PNG whose image data
  inflated to 4.5 GB, or a WOFF table inflating to 2.3 GB, was decompressed in
  full before anything noticed; each now stops at `maxDecodedStreamBytes`,
  `maxExpansionRatio` or, across a file's strips or tables together,
  `maxTotalDecodedBytes`, and raises `ResourceLimitError`. A WOFF whose header
  declares a table larger than those limits is refused before inflating. A PNG
  now checks its declared size against `maxImagePixels` — one claiming
  2^31 × 2^31 used to be embedded unchecked — and an oversized BMP or TIFF raises
  `ResourceLimitError` naming `maxImagePixels` where it used to raise
  `PdfParseError`. Deeply nested input no longer crashes with a stack
  overflow: `AddHtml` refuses a document nested past `maxNestingDepth` in its
  elements or in its CSS (parentheses or `calc()` thousands deep), and
  `AddSVGObject` and every XML reader refuse element nesting past it, each as
  `ResourceLimitError` — 200,000 levels used to end in a `RangeError`. An SVG
  import now counts the content it emits against `maxContentTokens`, so
  `<use>` elements referencing ten copies of each other per level can no
  longer expand without end; a 10^9-element expansion is refused after about
  four seconds. (ibzo.11)

- **Lower default pixel limits, sized from measured memory.** A page canvas
  is 16 bytes a pixel as floating point and about 25 once encoded to PNG, so
  the shipped `maxCanvasPixels` of 2^28 let one hostile page box demand a
  ~6 GiB render — half of the ~12 GiB the defaults together admitted, and
  mostly outside the JavaScript heap where `--max-old-space-size` cannot
  stop it. `maxCanvasPixels` is now 2^26 (~1.6 GiB; A4 at 600 dpi still
  fits) and `maxImagePixels` is 2^27 (~1.2 GiB at the measured 8–10 bytes a
  rendered pixel; a 100-megapixel photograph still fits). BMP and TIFF files
  read the same pixel bound instead of their own copy of the old one. Raise
  either field with `LoadLimits.defaults.with(...)` for larger work. No
  combined memory limit was added: nothing reports memory released in a
  garbage-collected runtime, so a running total would refuse long-lived
  documents; the README now publishes the measured cost of each limit
  instead. (ibzo.10)

- **A page drawing many small forms is now bounded in total.**
  `maxContentTokens` was counted afresh for every content stream parsed, so a
  page reaching thousands of Form XObjects, tiling patterns or Type 3 glyph
  procedures — each comfortably under the limit — cost as much CPU as it liked
  in `GetText`, `ToImage`, `ToSvg`, `GetPaths`, `Optimize`, redaction, the
  validators and every export built on those walks. Each walk now shares one
  count across the page's content, every nested scope and its annotation
  appearances, and raises `ResourceLimitError` once the total passes the bound.
  The count is per page rather than per document, so a long document whose
  every page is fine still opens. `ConvertColors`, `FlattenLayers` and
  `RemoveLayer` keep a per-stream count, since they parse each distinct stream
  once. `Optimize`'s unused-`/DR` pass did not: it re-parsed an appearance
  shared by many widgets once per widget and every kept resource stream once per
  round, and now parses each stream once — on the test fixture, 4 parses where
  it took 9. (ibzo.8, ibzo.9)

- **Deeply nested structure no longer crashes or silently drops content.** A
  tagged PDF whose structure tree, parent tree or optional-content visibility
  expression nests thousands of levels deep — every level a separate object, so
  nothing looked deep to the parser — now raises `ResourceLimitError` naming
  `maxNestingDepth`. Before, thirteen operations ended in a raw `RangeError`
  (`ValidatePdfUa`, `ValidatePdfA`, `GetTables`, `Split`, `ExtractPages`,
  `Merge`, `StampWith`, `NUp`, `GetText`, `GetPaths`, `RemoveLayer`,
  `FlattenLayers`, removing a structure element), and two were worse: the
  Markdown, HTML and DOCX exports of a 200,000-deep structure tree returned an
  empty document where a shallow one gives its text, and `ToImage` left a deep
  optional-content section out with nothing said. The structure tree is bounded
  in one place every consumer descends through, so walkers added later are
  bounded too. A structure tree or visibility expression that refers back to
  itself used to recurse until the stack overflowed; it is now read as damage —
  the loop is skipped and the rest of the document works. (ibzo.6)

- **`GetText`, `ToImage` and every other content walker are now bounded**,
  which is what makes them safe on a file that parsed fine — the usual shape of
  a content-stream bomb. A page whose content expands to gigabytes is stopped at
  256 MiB of decoded content and refused with `ResourceLimitError` naming
  `maxContentBytes`, from extraction and rendering alike; the bound is on the
  page's content as a whole, so a `/Contents` array of many streams cannot pass
  stream by stream. Parsing counts content tokens (default 10 million, measured
  at ~97 heap bytes each — the 50 million the policy first shipped with was
  roughly 4.8 GB and bounded nothing) and operand nesting, whose reader used to
  recurse until the stack overflowed. The renderer refuses an image from its
  declared `/Width` x `/Height`, and a page canvas whose size the document's
  page box decided; a `width` and `height` you pass to `ToImage` yourself are
  exempt. Measured, a normal page pays nothing: parsing 2.1 MB of ordinary
  content stayed within ±3% of before. **Changed along the way:** a picture over
  64 megapixels used to be silently left out of a render; it now draws, up to
  the 268-megapixel image bound, and is refused past it rather than vanishing.
  (ibzo.4)

- **Decoding a stream or an image is now bounded too**, and refused with
  `ResourceLimitError` naming the limit rather than exhausting memory.
  Measured before this change: 64 MiB of zeros deflated twice is a few hundred
  bytes, and decoding it allocated the whole 64 MiB; a JBIG2 region declaring
  2^31 pixels, or a JPX image declaring a 100,000 x 100,000 tile grid, sized an
  allocation straight from the header. Now every stage of a filter chain stops
  at a cap — zlib's own `maxOutputLength`, and the LZW and RunLength loops —
  set by the decoded size per stream (512 MiB), the expansion ratio against the
  encoded input of the WHOLE chain (2,000:1, applied above 1 MiB of output so a
  tiny blank stream is never refused), a total of 2 GiB across the document
  (each stream counted once, so rendering a page twice costs nothing extra), and
  at most 8 filters. Image codecs refuse from DECLARED geometry before
  allocating: the JPEG frame, the JPX image area, CCITT columns x rows, the JBIG2
  page, regions, halftone grid and symbols, and a sampled function's table.
  **BREAKING** in one visible way: rendering, exporting and colour conversion
  used to skip an image they could not decode; an image refused for a limit now
  raises instead of silently vanishing, since a bomb rendered as a blank picture
  tells the caller nothing. Lift a bound with
  `LoadLimits.defaults.with({ maxImagePixels: null })`. (ibzo.3)

- **`Document.Open` now bounds what a hostile file can cost to parse**, and
  refuses past a bound with `ResourceLimitError` naming the limit, where it
  used to exhaust memory, overflow the stack or misreport the file as damaged.
  **BREAKING** for a caller opening very large trusted files: the defaults
  refuse input over 1 GiB, more than 2 million objects, more than 1,000
  cross-reference sections, an object over 256 MiB encoded, nesting deeper
  than 256, or a container of more than a million items — pass
  `{ limits: LoadLimits.unlimited() }`, or lift one field with
  `LoadLimits.defaults.with({ maxFileBytes: null })`. What each bound replaced,
  measured: a 10-million-row cross-reference table killed the process outright;
  a 10,000-deep array overflowed the stack and was reported as
  `object-parse-failure`; a 20,000-deep page tree threw a raw `RangeError` out
  of `Open`; a name tree naming itself, or a type 3 function stitching itself,
  recursed until the stack gave out. `OpenFile` and the `node.ts` file
  helpers refuse an oversized file from its size, before reading it. The bounds
  also govern the recovery sweep, and a bound reached there is never swallowed
  as damage — otherwise the brute-force scan over a hostile file is exactly what
  would run. Nesting is bounded in the object grammar and in the page, outline,
  form-field, name-tree, Form XObject resource, annotation and function graphs,
  where every node is a separate flat object. Decoded stream sizes, image
  pixels and content streams are not bounded yet. (ibzo.2)

### Fixed

- **[Page content and text extraction](README.md#parse-and-serialize-content-streams)
  resolve indirect filters.** A page could return compressed bytes from
  `Contents` and empty text from `GetText()` when the filter name lived
  in a separate object. Page and Form readers now resolve filter chains
  and predictor parameters before parsing. The page byte limit counts the
  decoded sizes of all content streams together. [Compare a direct text
  draw and a Form invocation](README.md#check-decoded-content-and-searchable-text). (y9p7)

- **[Full saves preserve indirect stream filters](README.md#choose-a-stream-filter).**
  When a PDF stored filter names or decode parameters in separate objects,
  `Save({ streamFilter })` could drop the JPEG codec or leave an extra
  predictor byte in each row. All five targets now resolve those references
  after renumbering. Reopened files retain the eight expected samples and
  the [original 6,890-byte JPEG with its `DCTDecode` filter](README.md#check-a-jpeg-after-re-filtering). (nvw9)

- **[N-up sheets preserve the displayed page orientation](README.md#size-a-sheet-for-rotated-pages).**
  Pages rotated 90° or 270° appeared upside down on the sheet because
  the importer turned them in the opposite direction. The correction also
  applies to booklets, stamps, overlays and side-by-side comparisons,
  including their change marks. Reopened one-cell sheets match the source
  pixel for pixel at all four rotations with an offset CropBox. (eibe)

- **[Barcode labels share the symbol's marking](README.md#tag-drawings-and-mark-decoration).**
  `Page.AddBarcode` left the human-readable label outside the tag or
  artifact, causing an `UntaggedContent` warning even when the bars were
  marked. In both vector and raster output, `tag`, `alt` and `artifact`
  now cover the whole barcode. Omitting all three leaves both parts
  unmarked. (zdae)

- **[PDF/X-4 validation checks attachment data and JPEG 2000 headers](README.md#check-pdfx-4-files-with-attachments-or-jpeg-2000).**
  A file specification without embedded data and a bare JPEG 2000
  codestream could both pass validation. The X-4 and X-4p checks now
  report these cases, selected colour header errors and prohibited
  `/Crypt` filters. Conversion keeps the files and images available
  for repair and reports outstanding errors in `unresolved`. The
  [callas comparison](test/fixtures/pdfx/PROVENANCE.md#callas-preflight)
  shows which cases the two validators handle differently. (q7v, dstx)

- **[Mesh shading patterns retain their background and bounds](README.md#choose-an-output-for-shaded-artwork).**
  Raster pages and SVG bundle patches could leave gaps in a mesh pattern
  unpainted or show triangles beyond a rotated or skewed shading box.
  Patterns now fill uncovered pixels with the specified background inside
  the box and active clip. Direct `sh` still ignores the background. (bir1)

- **[XFDF export preserves nested stamp artwork](README.md#preserve-annotation-artwork-in-xfdf).**
  Exporting an imported stamp could throw `cannot serialize object` when
  its drawing used an image or soft mask. The exporter now writes nested
  streams as COS XML. The Acrobat fixture retains its 68-byte drawing,
  both image resources and the soft mask through re-import and a PDF save.
  Simple appearances keep their single-object PDF encoding. (v0nv)

- **[Embedded fonts in fixed HTML](README.md#embed-fonts-in-fixed-html) now select the PDF glyphs.**
  TrueType, OpenType-CFF and bare CFF fonts could load with missing or
  incorrect letters because the WOFF character map was reversed. Inline
  and bundled fonts now map span characters to glyph IDs. A ligature and
  a separate glyph using U+E000 also get distinct characters in either
  order. (6c88)

- **Read bookmark XML bytes declared as `ISO8859-1`.** The C# importer now
  accepts the Latin-1 spelling written by C++ `PdfBookmarkEditor`. Its
  two-bookmark export reaches the same four loss reports as decoded text.
  The default import leaves the outline unchanged. (eti2.1)
- **Render named glyphs in embedded CFF Expert and ExpertSubset fonts.**
  A PDF that selected a glyph by name through `/Differences` could show
  a blank space. The reader now resolves both predefined charsets and
  preserves the charset and encoding when shrinking the font. (fdcy.7)
- **Decode uncompressed runs in Group 3 and Group 4 fax scans.**
  A valid `CCITTFaxDecode` image could fail with a bad run or mode
  code when a row switched to literal pixels. The decoder now resumes
  with the colour specified by the exit code and preserves the row for
  subsequent two-dimensional decoding. (fdcy.6)
- **Render lossless JPEGs with restart markers and 2–16-bit samples.**
  A restart could corrupt the rest of an RGB image because only the
  first pixel used the new prediction boundary. Standalone Huffman
  lossless JPEGs (SOF3) now render across the full precision range,
  including 16-bit scans with a point transform. The decoder rejects
  missing, early and out-of-order SOF3 restart markers. (fdcy.5)
- **Render smoother colour edges in subsampled JPEG images.** Repeating
  chroma samples across neighbouring pixels could leave blocks of colour
  around fine details. Centred bilinear interpolation raised RGB PSNR
  from 23.83 to 57.39 dB on both the progressive and extended sequential
  8-bit reference images. (fdcy.4)
- **Preserve refined pixels and combined symbols in JBIG2 scans.**
  Template 1 row prediction could corrupt parts of a scan. A strip
  terminator in an arithmetic symbol dictionary could also trigger a
  false “too many symbols” error. All 15 reference scans now match
  every visible pixel in both decoding and rendering. (fdcy.3)
- **Decode JBIG2 scans with moved adaptive pixels and clipped regions.**
  Sorting the pixels by position could change a template's arithmetic
  context and corrupt the rest of the scan. Negative origins could also
  hide a partly visible region. Both image decoding and page rendering
  now match every active pixel in the template 2 reference, which
  previously differed at 1,068 pixels. (fdcy.2)

- **Keep embedded JBIG2 scans on the first page.** Later pages could
  overwrite pixels or shared symbols, and striped scans with unknown
  segment lengths failed to decode. The decoder now uses the page's
  background, reads arithmetic and MMR row counts and checks stripe bounds.
  The two-page and striped samples match all 10,043 reference pixels in
  both `Decode()` and page rendering. (fdcy.1)

- **Decode JP2 palettes and channel definitions.** Palette images returned
  indices and four-component images failed to decode. `DecodeJpx()` now
  returns mapped colour samples with optional `alpha` and `premultiplied`
  fields. `Decode()` returns colour samples alone. Both RGB test images
  and the separate opacity plane match the references exactly. (u2lw.9)

- **Scale JPEG 2000 samples and decode subsampled colour.** Signed samples
  lost their negative range and 12-bit gray values were truncated. The
  decoder now rounds across the full sample range, expands subsampled
  channels and converts JP2 sYCC to RGB. The 12-bit gray, 4:2:2 RGB and
  4:2:0 sYCC images all match OpenJPEG exactly. (u2lw.8)

- **Apply JPEG 2000 coding, quantization and Maxshift settings to each
  tile component.** Tile defaults take precedence over main-header component
  settings. The tile override and both region-of-interest images match
  OpenJPEG exactly. The component override reached 77.06 dB. (u2lw.7)

- **Follow JPEG 2000 packet order across tile-parts.** The decoder now
  handles progression changes, packed packet headers and SOP/EPH markers.
  All five lossless samples match OpenJPEG exactly. Missing or duplicate
  packed header fragments raise `PdfParseError` even in recovery mode. (u2lw.6)

- **Decode JPEG 2000 code-block styles across quality layers.** Reading every
  block as one arithmetic-coded segment corrupted seven test images. The
  decoder now follows the declared segment boundaries and coding switches.
  All seven lossless images match exactly. With all six switches enabled,
  the three-layer 9/7 image improved from 5.90 to 81.46 dB against OpenJPEG.
  (u2lw.4)

- **Reject unsupported JPEG 2000 overrides before returning incorrect pixels.**
  Ignoring component overrides left 8,576 of 8,601 colour samples wrong in
  the test image. `Decode()` and `DecodeJpx()` now identify unsupported flags
  and overrides with `UnsupportedFeatureError`, even during recovery. (u2lw.3)

- **Stop a truncated JPEG 2000 image from stalling a PDF job.** A short
  packet body could move the decoder past the tile, where it kept reading
  one bits forever. The decoder now rejects incomplete headers and bodies
  with `PdfParseError`. All 1,042 prefixes of the 61×47 sample terminate
  within a single five-second test deadline. (u2lw.1)

- **Keep merged headers and tall cells in one table.** `GetTables()` used
  to turn the rows below a full-width header into a nested table when a
  divider stopped at a tall cell. The [layout XML example](README.md#read-merged-cells-and-nested-tables)
  now yields one three-row, two-column table with both spans preserved.
  A grid that shares a cell's borders beside another outer column can
  still appear in `cell.tables`. (3b8f)

- **Keep movie settings when sanitizing actions.** With `annotations: false`,
  `Sanitize()` used to delete a movie's activation settings and count them
  as an extra action. A movie and a screen with one rendition now report
  one removed action and retain the movie's repeat mode. (sxh9.6)

- **Linearized saves preserve the catalog and document information** even
  when the source uses high object numbers. A linearized save of an encrypted
  input now requires explicit `encrypt: false` to prevent an unintended
  plaintext copy. (9w91.1)

- **Standard-14 fonts in PDF/X and PDF/UA documents.**
  `Optimize({ unembedStandard14: true })` could remove the font program
  from visible text even when the document declared either profile. The
  optimizer now keeps the font embedded and names the declaration in
  `unembedSkipped`. This includes older PDF/X files that identify themselves
  only in `/Info`, including the two-key PDF/X-1a:2001 form. (ktka)

- **Reusing a TrueType font across documents.** Saving a PDF could overwrite
  parts of the Node `Buffer` passed to `AddFont()`, leaving text blank in a
  second document. The subsetter now copies glyphs and headers before editing
  them. The original font keeps its SHA-256 hash across both saves, and the
  second document renders identically to one made with a fresh font. (nv44)

- **PDF/UA-2 structure validation.** The PDF 1.7 role check incorrectly
  reported `StandardType` for standard PDF 2.0 roles such as `FENote` in
  their own namespace. PDF/UA-1 checks still use the older vocabulary. (blmd.1)

- **Unreadable EAN-13 barcodes.** A nonzero leading digit selects even-parity
  patterns on the left. The encoder reversed the wrong patterns, so scanners
  could reject a valid number even with a correct check digit. ZXing now
  reads `5901234123457` from the generated bars. (1ygw.5)

- **HTML wrapper backgrounds across float clearance.** When a later child
  clears a float, the enclosing wrapper keeps its full width and paints its
  background and side borders through the clearance. Text still follows
  the available float channel. (f2jz.70)

- **HTML wrappers around a clearing child at a page break.** When clearance
  leaves too little room for the first child, the wrapper still paints its
  first fragment. The child resumes at the top of the next page. (f2jz.69)

- **HTML grids beside leading floats.** A grid that fits is sized in the
  available float channel and can share its collapsed top margin with the
  float. A wider grid starts below the float. (f2jz.68)

- **Leading HTML floats inside padded wrappers.** A leading float starts
  at the wrapper's content edge. Text wraps and clears at the float's padded
  position, and the first in-flow block keeps its own top margin. (f2jz.67)

- **HTML wrapper margins after a forced page break.** When the first in-flow
  child moves a wrapper and its leading float to the next page, both start
  from the same collapsed top margin. The float retains its own offset. (f2jz.66)

- **Fixed-height HTML frames beside floats.** A frame with an inner page
  break keeps its full dimensions in flow. Its first lines wrap within the
  float channels, the following block starts at the frame's bottom edge,
  and the post-break content resumes separately. (f2jz.65)

- **HTML clearance beside leading floats.** The first in-flow block clears
  a matching float at its bottom edge even when the block's own top margin
  is larger than the float. If clearance names only the opposite side, the
  float and the block share the collapsed top margin. (f2jz.64)

- **HTML clearance inside padded wrappers.** A clearing first child moves
  below the matching float while the enclosing border and padding keep their
  established positions. The wrapper includes the clearance in its height,
  even when the child is empty. (f2jz.63)

- **Collapsed top margins beside initial HTML floats.** The first in-flow
  block and the leading floats share the collapsed top margin, including
  when the block's authored page break is suppressed. A float's own margin
  still offsets its box independently. (f2jz.62)

- **Forced breaks inside definite-height HTML blocks.** An ordinary frame
  keeps its stated height in normal flow. The post-break contents continue
  at the next print fragment while following blocks keep their normal positions.
  (f2jz.61)

- **CSS clearance on ordinary HTML blocks.** `clear: left`, `right`, and
  `both` survive the surrounding block wrappers and apply in document flow
  and caller-owned rectangles. Empty clearing blocks move the following
  content, and an opposing float can continue to narrow the channel. (f2jz.60)

- **HTML text at the bottom of a float.** A line that starts beside an
  active float keeps that width even when it extends below the float.
  Following lines use the wider channel without extra vertical space.
  This also works beside floats carried across a forced page break. (f2jz.59)

- **Negative HTML flex margins at forced page breaks.** A wrapped flex row
  resumes at its original layout edge. Text and frame ink that extends above
  that edge is clipped across the two print fragments, and the next row keeps
  its original spacing. (f2jz.58)

- **Authored HTML page breaks beside leading floats.** A first in-flow block
  can share the page with leading floats. A break that moves the enclosing
  block carries those floats with it. An intervening in-flow box still
  provides a break opportunity. (f2jz.57)

- **Ordinary HTML block frames across forced page breaks.** Auto-height
  frames paint their backgrounds and side borders to the print boundary,
  including on empty intermediate pages. Background layers span the painted
  fragments, and following content starts after the final fragment. (f2jz.56)

- **HTML paragraphs that start with zero-height lines.** When the first line
  with positive advance needs a fresh print fragment, the zero-height prefix
  follows it. Fully zero-height paragraphs still paint at their original
  position. (f2jz.55)

- **Fractional seams in HTML gradient backgrounds.** Adjacent slices with
  matching gradient geometry share one clip. Raster output keeps the ramp
  and its opacity continuous at subpixel boundaries. (f2jz.54)

- **Leading HTML float margins.** The top margin of an initial float shifts
  its paint and the bottom of its exclusion band. The first line beside it
  keeps its normal baseline. (f2jz.53)

- **Oversized padding on empty HTML blocks.** An empty block that moves to a
  fresh print page carries any padding that exceeds that page into the next
  fragment. Following content starts below the remaining padding. (f2jz.52)

- **Inner page breaks in fixed HTML grid tracks.** Later rows retain their
  grid positions while the breaking item's frame and content continue on
  the next page. The remaining track height determines where normal flow
  resumes on that page. (f2jz.51)

- **Short fixed HTML grid rows at print boundaries.** The row and its
  frames move together when a multiline or break-avoiding child cannot
  start in the available room. Independent single lines can still clip
  across the page edge. (f2jz.50)

- **HTML float frames across print pages.** Horizontal margins contribute
  to the excluded band while the frame paints at its resolved width. A tall
  float carries its remaining frame height and borders to the next page,
  where text still wraps beside it and retains any forced-break margin. (f2jz.49)

- **HTML flex line breaks beside leading floats.** A first flex line can
  use the available float channel when no earlier in-flow content starts the
  page. A later forced line retains its top margin and recalculates stretch
  before the next row or following block. (f2jz.48)

- **HTML frame decoration across forced page breaks.** Auto-height positioned
  frames paint their backgrounds and side borders to the print boundary on
  intermediate pages. Gradients continue across the combined frame, and the
  last fragment keeps its own height and ending border. (f2jz.47)

- **Absolute HTML insets across forced page breaks.** Block-axis insets,
  including percentages, use the full fragmented padding box. An absolute
  child can paint in an earlier fragment or keep its static horizontal
  position when it moves to a later page. (f2jz.46)

- **Affine transforms at HTML print page cuts.** Rotated, skewed, and scaled
  text can paint across a physical page boundary. Each page clips the paint
  and its link polygons to the print area and retains the laid-out size and
  position of the text. (f2jz.36)

- **Zero-height lines in HTML print.** Text with `line-height:0` paints with
  zero vertical advance. Paragraphs, lists, table cells, and CSS layout items
  can place that text, and pagination consumes the painted lines once. (f2jz.42)

- **Authored line heights in HTML list items.** Each inline list item's
  computed `line-height` determines its measured and painted line heights.
  The marker aligns with the first rendered text baseline and appears once
  when the item spans pages. (f2jz.41)

- **Mixed inline line heights in HTML print.** Paragraphs and table cells use
  the computed line heights of their inline text boxes. Fixed lengths and
  percentages inherit as lengths, unitless values scale with each inline font,
  and inline overrides contribute to the shared baseline and page fit. (f2jz.40)

- **Faster widow lookahead in printed grids.** Large CSS `widows` values
  repeatedly measured the same paragraph tail as it flowed onto new pages.
  Equal-width fragments now reuse verified line counts while keeping the
  original run remainders and page breaks. (f2jz.31)

- **Visible overflow from short HTML flex and grid containers.** Following
  content starts at the container's stated height. Items can paint beyond
  that edge and continue after a page break. (f2jz.45)

- **Author top margins at the start of HTML print layout.** The first block
  receives its collapsed author margin in a document, Flow, or caller-owned
  rectangle. Natural page breaks discard the margin, and forced breaks
  retain it. (f2jz.39)

- **Painted empty HTML boxes across print breaks.** A sized empty box can
  continue across columns and pages. Each fragment keeps its width, the
  containing frame keeps its declared extent, and end borders paint at the
  ends of the box. (f2jz.38)

- **Visible overflow from HTML blocks with a stated height.** Following
  content starts at the declared box edge. Text and links continue through
  print page breaks while the background and border stay within the box.
  This also works inside a transformed float. (f2jz.37)

- **Empty HTML spacers in print layout.** An empty block reserves its stated
  height and vertical padding without requiring a background or border.
  An unpainted spacer with a stated height can span page breaks. (f2jz.35)

- **Forced page breaks inside unstretched HTML grid items.** In an auto-height
  grid with one fixed row, a break inside an auto-height item consumes the row
  up to the page boundary. On the final page, only the remaining row height
  advances following content. The item's decoration follows its fragments.
  (f2jz.44)

- **Grid track breaks inside positioned HTML sections.** An auto-height
  positioned section now carries a forced break before a crossed grid track
  into the next page. The section keeps its drawing scope and positioned
  children, and following content resumes after the continued grid. (f2jz.43)

- **Clipped text at the end of a fixed HTML grid row.** When a short row
  fits at the page edge, a single-line block can paint on both sides of the
  break at its original position. Subsequent lines begin on the next page,
  and the tagged reading order includes the clipped line once. (f2jz.34)

- **Visible overflow over following HTML block backgrounds.** Text that
  extends below a fixed grid row paints over later in-flow block backgrounds,
  including on continuation pages. Row and text placement retain their original
  geometry. (f2jz.33)

- **List item line counts in fragmented HTML grid rows.** HTML import honors
  CSS `orphans` and `widows` for list item text, so a short row can move when
  too few lines fit. A split item keeps one marker and one tagged list body
  across pages. (f2jz.30)

- **Flex page breaks beside HTML floats.** The first flex fragment selects
  the available float channel before deciding which line breaks. Later
  fragments start on the next physical page with their retained margins and
  the chosen flex line layout. (f2jz.29)

- **Absolute children at the end of a forced print fragment.** A bottom
  inset that fits in the final fragment uses its padding box. An empty
  breaking block retains its margin before the ending padding and border,
  and that margin also determines the static position of following absolute
  children. (f2jz.28)

- **Forced page breaks inside fixed-height HTML layouts.** A nested break
  carries later content to the next page while following blocks continue at
  the box's resolved flow edge. Fixed grid tracks, flex and grid containers,
  and translated boxes keep their distinct frame and content geometry.
  (f2jz.27)

- **Forced page breaks before spanned grid tracks.** A break on a later
  grid track keeps earlier items in place and carries unfinished spanning
  content alongside the deferred track. The deferred item retains its top
  margin. (f2jz.26)

- **Baselines for explicit HTML line heights.** Paragraphs and table cells
  use the font's ascender and descender to split leading around the baseline
  within their existing line bands. HTML list markers align with the adjusted
  baseline of their first paragraph. (f2jz.25)

- **Stacking order across fragments of an HTML box.** Sticky slices and
  print-column fragments paint all their backgrounds before the context's
  negative layers. Detached content stays visible over those backgrounds,
  and each fragment keeps its own geometry and transform. (f2jz.23)

- **Transformed HTML overflow inside floats.** Text and links that extend past
  the print area continue on later pages in their stacking order. Text beside
  the float still wraps around its original layout dimensions. (f2jz.22)

- **Vertically translated text and links at HTML page cuts.** Short and tall
  boxes keep their existing line layout while translated ink and clickable
  regions are clipped to each printed page. Local links reach the page where
  the target lands, and split text keeps one logical tag. (f2jz.21)

- **Overflowing transformed blocks that cross a page break.** Their borders
  and backgrounds retain the declared height, while text and links can
  continue after the border box ends. Following content starts at the box
  edge, and each transformed fragment uses its own border-box height.
  (f2jz.20)

- **Visible overflow in printed grid rows.** Fixed-size rows retain their
  border-box height across pages while their text can continue past the row.
  Following content starts at the row's ending edge, including when a 5 px
  row continuation carries 40 px of text. (f2jz.19)

- **Break avoidance and paragraph line counts in printed grids.** Grid rows
  can move to a fresh page for `break-inside: avoid` or to keep the requested
  `orphans` and `widows`. The line limits apply to wrapped lines and explicit
  line breaks. Oversized content still continues when a fresh page cannot
  satisfy the limits. (f2jz.18)

- **HTML page breaks inside positioned blocks and layout items.** A nested
  `break-before: page` or `page-break-before: always` now starts a new physical
  page inside an in-flow positioned block, preserving its horizontal position,
  frame edges, and static anchors. Direct breaks also move flex lines and
  independent grid rows, and nested breaks can continue an individual item.
  (f2jz.17)

- **Fractional font widths in HTML print layout.** Embedded HTML text uses
  Blink's hundredth-pixel font size for measuring, wrapping, and
  drawing. This keeps words that fit by a fraction of a point on the
  current line. (f2jz.16.5)

- **Unavailable images in HTML table cells.** A nonblank `alt` label takes
  up space in its row and appears as selectable text. The import report
  identifies the unavailable image by its source. (f2jz.16.4)

- **Kerning in HTML print layout.** Paragraphs and table cells use horizontal
  OpenType pair adjustments from supported embedded Latin fonts when wrapping
  and drawing text. A word that fits with kerning stays on the line, which can
  keep following content on the same page. (f2jz.16)

- **HTML soft wrapping within words.** Paragraphs and table cells can wrap
  at existing hyphens and other Unicode break opportunities when the whole
  word would overflow the space left on the line. The continuation preserves
  the original text. CSS `white-space: nowrap` and `pre` suppress soft breaks
  while preserving explicit line breaks. (f2jz.16.2)

- **HTML table heights and first-line indents affect pagination.** Fixed row
  and cell heights reserve space even in empty spacer rows. Block text wraps
  with its CSS first-line indent and resumes at the normal edge on the next
  page. On the R.R. Donnelley filing, 225 of 243 section spans match Chrome.
  (f2jz.16)

- **HTML normal line spacing uses embedded font metrics.** Paragraphs and
  table cells use their resolved font and size when the font supplies usable
  metrics. Table cells also honor their own computed `line-height`. The R.R.
  Donnelley filing's registration row now prints on page 1. (f2jz.16.1)

- **HTML print pagination for small text and legacy spacers.** Small paragraphs
  use their computed font size for normal line spacing. Nonbreaking spaces and block
  content inside `<center>` retain their height. A forced page break preserves
  the margin on the new page. On the R.R. Donnelley filing, 221 of 243 section
  page spans now match Chrome, up from 143. (f2jz.16)

- **Absolute HTML boxes honor flex, grid, and fragmented inline geometry.**
  Automatic insets use flex alignment or the assigned grid area. Positioned
  inline containing blocks retain their first and last edges across pages.
  Chrome 152 print fixtures check the output page, rectangle, and links. (f2jz.15)

- **Detached HTML boxes keep their stacking ancestry in print.** A viewport-fixed
  child or an absolute child of a static grid or flex item paints within its
  source stacking context. Chrome 152 fixtures compare paint order and
  positioning, including repeated fixed boxes across page breaks. (f2jz.14)

- **Visible overflow from short transformed blocks continues across pages.**
  Text, links, and positioned descendants can carry to later pages while
  following blocks keep their original flow positions. Chrome 152 fixtures
  cover translated, scaled, padded, and zero-height blocks. (f2jz.13)

- **Short HTML grid rows use the space left on a page.** When each item can
  start its content, the row continues onto the next page with its backgrounds
  and remaining text. Chrome 152 print fixtures cover padded rows that move
  whole, retained alignment space, and the borders on each fragment. (f2jz.12)

- **[Whole-document merges retain compatible XFA forms](README.md#merge-compatible-xfa-forms).** Duplicate subforms
  receive independent names across the template, saved data and AcroForm
  widgets. Reopened forms retain their values and bindings. An incompatible
  packet set now raises an error before the merge can discard it. (qgqh.3)

- **[Whole-document merges retain attachments and opening settings](README.md#check-bookmarks-and-attachments-after-merging).**
  `Document.Merge` keeps the payload and original filename of each attachment,
  even when two inputs use the same attachment key. Embedded links follow the
  renamed key. The merged PDF opens with the first input's supported opening
  action, language, page layout, page mode, viewer preferences and XMP packet.
  (qgqh.2)

- **[Whole-document merges preserve bookmarks and named destinations](README.md#check-bookmarks-and-attachments-after-merging).**
  `Document.Merge` retains bookmark hierarchy, page targets and views from
  every input. When destination names collide, local links and bookmarks
  follow the renamed destination from their own input. (qgqh.1)

- **Vector artwork beneath redaction markers.** A full save could retain the
  original path beneath the marker. Redaction now cuts convex polygon fills
  and supported solid butt-capped strokes to the surviving geometry, including
  individual placements of a reused Form. Unsupported intersections raise
  `UnsupportedFeatureError` before the page changes. See the
  [supported path shapes](README.md#vector-artwork). (cid0.2)

- **Redaction removes accessibility text that restates edited content.** When
  redaction removes a glyph or edits an image or painted path, enclosing
  marks, their structure owners and the owners' ancestors lose their
  replacement text, descriptions and abbreviation expansions. Unaffected
  uses of a shared property list keep their text. See
  [accessibility cleanup](README.md#accessibility-text-and-repeated-forms). (cid0.1)

- Text fields on scaled-down pages keep their values visible. Multiline field
  appearances preserve explicit line breaks, repeated spaces and per-line
  alignment when the field is saved or edited. See the [paginated field
  checks](docs/superpowers/notes/2026-12-16-interactive-worksheet-forms.md#field-placement-and-ownership). (`bd9s.1`)
- Appending pages checks the combined page-tree limit before copying fields
  into the destination form. A failed workbook append leaves existing
  pages and fields intact when that limit is exceeded. (`bd9s.1`)

- **Preserve missing references during a full rewrite.** Renumbering could
  bind a missing reference to an unrelated output object. Linearized saves
  also retain inherited boxes, rotation and resources when a lower page-tree
  node supplies a null value. See the [page-tree checks](docs/superpowers/notes/2026-12-19-page-layout-and-output.md#balanced-page-trees). (y8zk.5)

- **Generate distinct file identifiers for independent PDF/X jobs.**
  When an input lacks a trailer ID, `ConvertToPdfX` now generates a random
  16-byte identifier for the `'1a'`, `'3'`, `'4'` and `'4p'` targets.
  Repeated conversion preserves both existing identifier values (`kl57`).

- **Write a complete GIF end code at LZW width transitions.** GIFs exported
  by `ToImage` can now be read by strict decoders when their final pixel
  increases the code width (`z9l5.3`).

- **Keep staggered two-column prose as text.** Borderless table detection
  now requires text from two columns in at least one baseline group. This keeps
  columns with alternating baselines out of `GetTables()` and preserves their
  text in `ExportReadingOrder()`. (z259)

- **Monochrome scans render and report ink bounds.** Page rendering previously
  skipped packed 1-bit DeviceGray images, and `InspectScans` refused pages
  containing them. Both now honor row padding and the image’s `/Decode`
  values, including scans with reversed black and white. (s7m7)

- **Page extraction remaps additional GoTo actions.** Page and annotation
  triggers now follow the selected pages, including self-links on repeated
  pages. Previously, a trigger targeting an omitted page could keep that
  page and its contents in the saved PDF. (8jau)

- **A failed `Document.WriteTo()` preserves the previous PDF.** The writer
  flushes a temporary file in the destination directory before replacing
  the requested file. Partial writes, flush errors and failed renames leave
  the previous bytes available. Saving through a symbolic link updates its
  target, and other hard links keep their previous contents. See the
  [file replacement rules](README.md#write-a-pdf-to-disk). (cqzf.3)

- **Ruled table extraction preserves cells when a candidate spans the whole
  table.** `GetTables()` and default `AutoTag()` could exhaust the call stack
  on these layouts. The extractor now keeps the rules and text in the current
  table and descends only into a smaller region. (scsg)

- **Materialize inherited page attributes in linearized PDFs.** The writer
  copies effective page boxes, rotation, and resources into page dictionaries
  before building the hint tables, while preserving the input graph. (u0af)

- **Honor load limits for incremental saves and DSS appends.** Both reuse the
  cross-reference layout read under the document's policy. Unsupported bases
  are rejected before save preparation or DSS allocation. Ordinary incremental
  saves preserve live `/Root` and `/Info` references and their generations. (chp0.18)

- **Require a unique CMS signer certificate match.** PDF signature
  verification supports issuer and serial and subject key identifier. Missing
  and ambiguous matches yield an invalid signature without changing the
  byte-range digest verdict. Verified against OpenSSL-signed PDFs. (chp0.14)

- **Skip malformed embedded certificates when verifying PDF signatures.**
  Certificate path building continues to later issuer candidates when a DSS
  certificate stream decodes but contains invalid certificate data. The PDF
  integrity and signature verdicts remain independent of chain trust. (chp0.13)

- **Preflight the stored PDF before appending a signature.** Approval,
  certification, and document timestamp appends use the stored revision and
  the document's load limits. A rejected layout leaves the fields and signed
  bytes intact. A subsequent signature preserves any pending signed revision
  it extends. (chp0.12)

- **Preserve encryption when appending signature validation data.**
  `AddValidationData` reuses the password or recipient credential supplied on
  open and encrypts the DSS update while preserving the signed byte prefix.
  `Certify` reports the normal ordering error after an existing encrypted
  signature. (chp0.6)

- **Preserve the PDF version on full save.** Classic, compressed, linearized,
  and full-rewrite signing output keep the input header version when the
  catalog supplies no override. Split, extraction, imposition, merging, and
  side-by-side comparison carry forward source versions. Each writer raises
  the output version as needed for the features it emits. (chp0.2)

- **Verify signatures and timestamps in encrypted PDFs.** Verification reuses
  the password or recipient credential supplied on open for the current file
  and earlier signed revisions. Digest and timestamp checks still use the
  original covered bytes. (chp0.1)

- **Keep recursive Form draws skipped inside Type 3 glyphs after a path edit.**
  The edited show uses private glyph procedures where needed, preserving text
  advance, inherited resources, and other uses of the font after saving. (gzwx)

- **Keep recursive Form draws skipped inside soft masks after a path edit.**
  The affected graphics-state operation keeps its mask placement and opacity,
  and other uses of the shared mask still draw as before after saving. (78um)

- **Keep recursive Form draws skipped inside tiling patterns after a path edit.**
  An affected fill or stroke uses its own copied pattern, preserving inherited
  paint, clipping, and the original pattern's other draws after saving. (4dk0)

- **Keep skipped Form draws from reappearing during a path edit.** Copying a
  Form occurrence keeps recursive calls along Form draw chains pointed at the
  active copy. New resource names also avoid existing drawing operands, so
  unresolved calls stay unresolved after saving. (ivik)

- **Render segments after a closed PDF subpath correctly.** Shorthand curves
  now use the closing point as their first control point. Lines and curves
  after a closed shape start a fresh subpath, preventing stray closing strokes
  in raster output. (r0z8)

- **Render the closing stroke for PDF close-and-paint operators.** SVG and
  raster output now show the closing edge when `s`, `b`, or `b*` paints an
  open subpath. (qcik)

- **Name-tree lookups use PDF byte order.** Named destinations now resolve
  when the raw key lies within a child node's `/Limits`, even if its decoded
  text sorts outside those bounds. GoTo actions distinguish keys whose bytes
  differ but whose decoded names match. (dh84)

- **Name-tree edits preserve existing key bytes.** Adding, updating, or
  removing entries keeps the byte spellings of surviving keys, so bookmarks
  and other byte-based references still resolve after saving. Rewritten
  trees sort keys by unsigned bytes. (loki)

- **Small PDF numbers retain their value when saved.** Tiny positive and
  negative values, such as measurement conversion factors, used to round to
  zero. Standard, compressed, and incremental saves now write these values
  in plain decimal with enough digits to read them back exactly. (kbm9)

- **PDFDocEncoding for PDF text strings.** Metadata, annotation text, labels,
  bookmarks, and form values now decode characters such as em dashes and
  euro symbols in existing single-byte strings. Named destination keys and
  structure identifiers retain their byte interpretation. New signatures
  write non-ASCII names and reasons as UTF-16BE PDF text. (hcb2)

- **PDF/X printer-mark validation uses the finished-page boundary.** A
  `/PrinterMark` may overlap the bleed margin when its rectangle stays outside
  the `TrimBox` or `ArtBox`. (k4h1.4)

- **FDF and XFDF annotation imports preserve page-local links.** Updating a
  named annotation keeps its replies and popup attached. A reply imported
  alone can attach to an existing parent on the same page, and reused names
  on other pages do not affect either link. (htvs)

- **PostScript `initgraphics` preserves graphics parameters.** Flatness,
  stroke adjustment, overprint, and saved clipping paths now survive the
  operator. It still resets the active clip to the device default, and
  `cliprestore` can restore each saved clip afterward. (k421)

- **Duplicate EPS prolog terminators.** Import now raises `PdfParseError`
  before appending any pages when the outer prolog closes twice. The first
  closure can be explicit or use the implicit boundary found in older
  Illustrator EPS files. Nested prolog pairs remain valid. (lw8w.8)

- **Older Illustrator EPS prologs.** Import accepts an outer `%%EndProlog`
  without `%%BeginProlog`, as Adobe Illustrator 1.2d4's tiger example emits.
  Nested DSC boundaries still require matching openers. (lw8w.5)

- **Private glyph names no longer crash Unicode lookup.** Font glyph names such
  as `constructor`, `toString`, and `__proto__` are treated as unknown names,
  rather than inheriting JavaScript object properties and throwing a host
  `RangeError` during text extraction or font conversion. The PostScript text
  review regression suite checks all three names. (aspose-pdf-foss-for-ts-lw8w.3)

- **Standard glyph names retain their text.** Glyph-name decoding now includes
  Adobe's mappings for the supported Latin, Symbol and Dingbats name vectors,
  including ligatures, Greek letters and mathematical symbols. Explicit glyph
  selection and PDF encoding differences preserve known Unicode instead of
  dropping those characters; unknown names still receive no invented text.
  (lw8w.3)

- **Hierarchical JPEG images compose differential frames correctly.**
  Sequential and progressive differential DCT frames previously accumulated
  DC values as predictions, shifting later blocks in Huffman and arithmetic
  streams. Reconstruction also clipped the base image too early, rounded away
  fractional EXP samples and interpolated against MCU padding at image edges;
  modular composition could turn a white sample black. Hierarchies now retain
  unclipped fractional samples through expansion, use actual image extents and
  signed residuals, and clamp only the final output. Ten independently encoded
  and decoded reference streams cover exact SOF3 gray/RGB samples, exact
  all-predictive EXP composition, and DCT hierarchies within one sample level
  of the external decoder. Seven mutation checks prove these assertions detect
  broken expansion, composition, geometry and DC handling. (ka3t, ka3t.1)

- **Custom XMP properties resolve namespaces where they are declared.**
  `GetXmp().custom` previously used the packet's last binding for each prefix,
  so sibling or nested rebindings could mislabel properties, hide foreign
  values or expose PDF/A identification as custom data. Writing that list back
  could then overwrite values in the wrong namespace. Reads now follow each
  element's XML scope, including attribute properties on aliased RDF
  descriptions, and exclude built-in namespaces under alternate prefixes.
  Nested literal fields retain their existing visibility without being hoisted
  by `SetXmp`. Truncated packets keep the legacy fallback, and resource-limit
  refusals propagate. Regressions pin reads and saved RDF values across sibling,
  nested and PDF/A-to-foreign rebindings. (5n57)

- **`GetXmp()` keeps oversized numeric character references literal.**
  Decimal or hexadecimal references above U+10FFFF, including values that
  overflow to Infinity, previously raised a raw `RangeError` while reading
  standard fields, custom values or namespace declarations. The legacy reader
  now preserves those references and the original packet, matching the shared
  XML decoder's leniency. Valid references and ampersand-escaped entities keep
  their existing behavior; regressions also cover document save/reopen. (vj04)

- **TIFF Predictor 2 reconstructs components at their declared bit depth.**
  Packed 1/2/4-bit streams previously received byte-wise additions, corrupting
  pixels without changing the decoded length; 16-bit PDF samples also lost
  carries between bytes. Reconstruction now uses the preceding pixel's same
  component modulo its width, preserving row padding, row resets and input
  bytes. Image decoding resolves indirect predictor scalars, and lossless
  JBIG2 optimization now accepts these corrected bilevel sources. Hand-derived
  sample vectors cover packed gray/RGB, 16-bit carries and filter chains;
  TIFF-container fixtures cover both byte orders, and optimization tests pin
  the all-white plane before and after save/reopen. Invalid predictor geometry
  raises `PdfParseError` instead of allowing an unbounded row loop. (83me)

- **PDF/A identification reads by namespace instead of the `pdfaid` prefix.**
  `GetXmp()` and PDF/A identification validation now recognize equivalent
  attribute and element properties under alternate prefixes, including XML
  entity forms and PDF/A-4 revision values. Parseable packets cannot claim
  PDF/A through a foreign namespace using that prefix, a comment or a nested
  property. Empty values remain distinct from absent ones, malformed legacy
  packets retain their lenient fallback, and resource-limit refusals propagate
  under the document's policy. Alternate-prefix PDF/A fields are also excluded
  from custom properties, preventing custom-list updates from erasing them.
  (mfan)

- **Save-time stream re-filtering honors the document's decode policy.**
  The copied streams used by `Save({ streamFilter })` had lost their budget
  registration, so LZW, RunLength and Brotli re-encoding silently used default
  limits: tighter limits could be bypassed and explicitly trusted input could
  be refused. Write-plan copies now share the source policy and accounting
  identity, enforcing the document's total across streams while charging each
  logical stream once across reads, repeated saves and async saves. Tests pin
  strict byte, ratio and filter-chain limits, exact totals and unlimited input.
  (vhks)

- **Page imports preserve source defaults instead of borrowing destination settings.** When a source omitted rotation, crop bounds or resources, re-parenting its copied page let it inherit the destination's values: a previously unrotated page could turn by 180 degrees or be cropped to a small destination viewport. Single-page and bulk copies now state the source's effective defaults, including the existing US Letter fallback for a missing or unusable media box. Null, malformed and dead-reference attributes follow the same fallback behavior as the source `Page` getters; valid inherited objects still use ordinary reference remapping, and explicit prune-policy exclusions still apply. Tests cover all four import entry points, save/reopen, source immutability and unchanged destination pages. (aspose-pdf-foss-for-ts-s4xe)

- **Large page graphs no longer hit JavaScript's function-argument limit during splitting, insertion or repair.** `Split()` spread every copied object number into `Math.max`, bulk insertion spread every page into `splice`, and page-list rebuilds and repair cleanup used spread-based `push`. A wide graph could therefore throw `RangeError: Maximum call stack size exceeded` despite being well inside the resource limits and having no deep nesting. These paths now use scans, array concatenation and loops; extraction and import queues also advance by a cursor rather than repeatedly shifting a large array. Regressions exercise 150,000 referenced objects, insertion of 150,000 distinct pages, and repair of equally wide trees, including null children. (aspose-pdf-foss-for-ts-daqd)

- **`Split`, `AddPage(existingPage)` and `InsertPage(existingPage)` preserve inherited page settings.** Copying only the page dictionary and then dropping its parent lost any page size, crop bounds, rotation or font/image resources inherited from the page tree. A split page could silently become US Letter, lose its rotation or stop drawing its content. Single-page and bulk copies now share the inheritance step before re-parenting; page-level overrides and the nearest ancestor take precedence, and inherited objects are copied without changing the source. Regression tests check all three inheritance levels before and after save/reopen, including indirect resources and source immutability. (aspose-pdf-foss-for-ts-ld4w)

- **Editing a page duplicated by `Reorder` no longer changes its sibling.** A repeated page shares its original content and resources until an edit copies them, but a direct `/Resources` dictionary was treated as private even though both page dictionaries held the same map. Redaction or image removal on one copy could erase text or images from the other, and image replacement could replace both pictures. Page-local edits now detach direct resource dictionaries as well as indirect ones. Regression tests cover redaction and image removal/replacement after duplication with direct, inherited and indirect resources, checking the saved sibling's text and image samples against the original fixture. (aspose-pdf-foss-for-ts-f6bm)

- **A font rendered through an installed OpenType-CFF face now draws.** When a document named a font it did not embed and `RegisterRenderFontFolder` (or `AddRenderFont`) supplied a matching `.otf` face with CFF outlines, the face was chosen and then no glyph was drawn: the outlines live in the face's CFF table, which the substitution path never read, so every glyph came back empty and the page rendered blank where the text was — worse than with no folder at all, where the bundled Helvetica draws it. A TrueType face was unaffected. The face is now drawn from its CFF table, for simple and composite fonts alike, and renders exactly as the same face embedded in the document does. (aspose-pdf-foss-for-ts-u5es)
- **Redaction, image replacement and image removal on one page no longer change other pages that share its resources.** Producers commonly point every page at one indirect `/Resources` dictionary, and `Redact`, `RedactText`, `ImageInfo.Replace` and `ImageInfo.Remove` wrote into it: redacting text inside a form on page 1 made every page draw the redacted form, replacing or removing an image did it on every page, and the clean-up of unused names deleted fonts and images the other pages still drew, leaving them blank there. The page being edited now gets its own copy of the dictionary first, so only it changes; adding content (stamps, images, text) still writes into the shared dictionary, which harms no other page. `doc.ReplaceText` over such pages now also counts the occurrences on every page, where the first page's edit used to hide the rest from the count. (aspose-pdf-foss-for-ts-v9fp)
- **`ReplaceText` and `RestyleText` with `adjust: 'reflow'` now reflow tagged text drawn through a Form XObject.** On a tagged page, reflow finds a paragraph by the structure element that marked its text, and it looked that element up only for text in the page's own content stream. Text a page draws through a form — a reused header, a template — under its own `/MCID` was therefore refused as `not-found`, and with `hyphenate` its element's `/Lang` was never consulted. The element is now found the way every other structure reader in the library finds it, through the page's `/StructParents`, so such a paragraph reflows exactly as the same text in the page would, hyphenating in its element's language. (aspose-pdf-foss-for-ts-g72b)
- **An encrypted PDF whose XMP metadata was left unencrypted without saying so now opens.** Under `/EncryptMetadata false` a producer may leave the metadata stream in clear text; Acrobat marks it with an Identity crypt filter, which this library honours, but qpdf (`--cleartext-metadata`) marks nothing. Such a file was decrypted anyway: under AES the clear text failed the padding check and `Open` refused the whole document, and under RC4 it opened with its XMP turned to garbage, so `GetXmp()` reported nothing. An unmarked `/Type /Metadata` stream under the flag is now kept as it is when its bytes already begin as an XMP packet, and decrypted otherwise — the flag alone cannot decide, because this library before `lj8t` wrote such streams encrypted and unmarked, and those files still open. Checked against qpdf 12.3.2's output for AES-128, AES-256 and RC4. A compressed clear-text packet is still decrypted; no producer was found that writes one. (aspose-pdf-foss-for-ts-hch6)
- **`ConvertXfaToAcroForm` could lose a datum behind an empty data group of the same name.** An element the data marks `xfa:dataNode="dataGroup"` is a group, but an EMPTY one was read as a blank value; a global field searching for a datum of that name then took the blank, shadowing the real value stored later, and a field bound at the group's path read a blank where there is no value at all. Such an element is now a group whether or not it holds anything. (aspose-pdf-foss-for-ts-b8h8)
- **`ConvertXfaToAcroForm` followed a `<bind ref>` on a field that does not bind by reference.** XFA 3.3 gives `ref` meaning only beside `match="dataRef"`; beside `match="global"` it was still followed, so the field never reached the global search and was left empty when the reference named nothing. A `ref` is now used only with `match="dataRef"`. A global `<exclGroup>` inside a repeating subform is also warned about once, not once per instance. (aspose-pdf-foss-for-ts-b8h8)
- **`doc.ReplaceFont` could leave a font dictionary that was empty.** When no glyph could be drawn in an embedded `to` — every glyph kept in the old font, or written in a fallback — the text state was still renamed to `to`, but nothing was ever drawn in it, so `Save` wrote no font for it and the file referenced an empty dictionary where a font belonged. A page or appearance where no glyph can be written in `to` or a fallback is now left as it was, its glyphs still reported as undrawable; and an embedded font named in some resources but drawing nothing is now written as a real font holding only its `.notdef` glyph. (aspose-pdf-foss-for-ts-g0ky.11)
- **`doc.ReplaceFont` rewrote a tiling pattern with no `/Resources` for the first page that painted it.** Such a pattern reads its names from whatever paints it; rewritten once, it took the first painter's resources as its own, so a second page or annotation lending it a different font under the same name drew that pattern in the wrong font. A pattern painted under several resource dictionaries is now left as it is and reported as `pattern`, and the clean-up after the rest of the page keeps every name such a pattern draws with. One painted under a single resource dictionary, however many pages share it, is still rewritten. (aspose-pdf-foss-for-ts-g0ky.11)
- **`doc.EmbedFonts` found no font written directly inside an annotation appearance, a tiling pattern, a Type 3 font's resources or `/AcroForm /DR`.** Its search covered page resources, the forms they draw and indirect font objects, so a font dictionary written inline in any of those four places was neither embedded nor reported, and a document with one stayed non-embedded with nothing saying why. Those scopes are searched now; a font one of them draws is embedded and checked like any other, and one only `/DR` holds, which draws nothing, is reported as `usage`. The search behind `doc.Fonts` and the validators is unchanged. (aspose-pdf-foss-for-ts-g0ky.9)
- **`doc.EmbedFonts` declined a composite font whose `/ToUnicode` was partial or unreadable.** When a `/ToUnicode` existed it was the only source of what a CID means, so a CMap stating some CIDs, or one that would not parse, declined the font even when Adobe's table for its character collection resolved every CID shown. The table now fills every CID the CMap leaves out. A shown CID that stands for several characters is reported as such, rather than as a CID with no glyph in the face. (aspose-pdf-foss-for-ts-g0ky.9)
- **`doc.EmbedFonts` left a stale `/CharSet` or `/CIDSet` in a descriptor it embedded into.** A glyph set the descriptor already carried described a program that was never there, and a subset makes it wrong outright, which is a PDF/A defect. Both are now removed when a program is written, and put back if the font is declined. A composite font with no descendant font, which used to be skipped silently, is now reported. (aspose-pdf-foss-for-ts-g0ky.9)
- **Text whose font is set by an ExtGState is extracted, rendered and validated.** An ExtGState's `/Font [font size]` sets the font exactly as `Tf` does (32000-1 Table 58), and the library ignored it everywhere: `GetText` and every text export returned nothing for such text, `ToImage` and `ToSvg` drew nothing, and `doc.Fonts` and the PDF/A, PDF/X and PDF/UA validators never saw the font — so a non-embedded font reached that way passed `ValidatePdfA`. All of them now apply it. (aspose-pdf-foss-for-ts-g0ky.5)

- **A font set inside `q … Q` no longer survives the `Q` in text extraction.** When no font was in force at the `q`, the saved text state held no font at all, and restoring it left the font set inside the `q … Q` in place, so text after the `Q` that should have had no font was extracted as though drawn in it. The renderer was not affected, which is how the two came to disagree about the same page. (aspose-pdf-foss-for-ts-g0ky.5)

- **`ConvertToPdfA` no longer breaks Standard-14 fonts that share a font descriptor.** When two non-embedded Helvetica (or other Latin Standard-14) fonts pointed at one `/FontDescriptor`, embedding the first wrote its TrueType program into that shared descriptor; the second then counted as already embedded and was left a `/Type1` font whose descriptor named a TrueType program — a font no viewer can draw correctly, written into a file that claimed PDF/A conformance. A descriptor shared between fonts is now copied before it is written, so each font gets its own and both are embedded. (aspose-pdf-foss-for-ts-g0ky.2)

- **`Document.Open` opens an encrypted file that carries a second, unreferenced copy of its encryption dictionary.** Adobe LiveCycle Designer 11.0 wrote such a copy into the March 2021 edition of DoD form DD 3019: the trailer names one encryption dictionary and an identical one sits elsewhere in the file, referenced by nothing. An encryption dictionary is never itself encrypted, but this library decrypted every object except the one the trailer named. Under AES, decrypting the copy's password hashes failed, the object counted as damaged, and `Open` refused the whole file with "object 5706 could not be parsed at its xref offset", although qpdf reports no errors. Under RC4 the copy was silently garbled instead. An encryption dictionary is now recognised by its shape (the security handler and its own keys), using the test the recovery path already used to find a lost one, and is left undecrypted wherever it appears. The file opens with no recovery report, with all 5 pages and 1,156 fields. (aspose-pdf-foss-for-ts-e8y8)

- **Rendering a form with a paper forms barcode no longer fails when the form's field tree is nested deeper than `LoadLimits.maxNestingDepth`.** Since paper barcodes were added, `ToImage`, `ToSvg` and `ToHtml` draw a barcode whose content is out of date as `Save` would redraw it, and working that out walks the whole field tree. On a document opened with a nesting limit its field tree exceeds, that walk threw `ResourceLimitError`, so a page that rendered before the feature existed was refused. The render now checks the depth first, without throwing, and when the tree is too deep it draws the barcode's stored appearance, as it did before. Operations that need the field tree itself, such as `doc.Form.Fields`, `Save` of a barcode document and `RefreshBarcodes`, still refuse the document as before. Rendering an out-of-date barcode is now also pinned as changing nothing: no field value, no appearance, no object added, and the document is not marked modified. (aspose-pdf-foss-for-ts-2srz.5)

- **`ToHtml({ mode: 'fixed', forms: true })` keeps a paper forms barcode as the drawn symbol instead of turning it into a text box.** A barcode field (a text field with `/PMD`, from `AddBarcodeField` or Acrobat) was converted like any other text field: its widget appearance was hidden and an `<input>` took its place, showing the field's tab-delimited content as plain text where the PDF shows a PDF417, QR or Data Matrix symbol. Such a field is now left unconverted, so the page render keeps drawing the symbol, as it does for any widget that has no HTML equivalent. A `/PMD` that names no symbology this library reads is still an ordinary text field and converts as before. This is the same test the appearance generator uses. (aspose-pdf-foss-for-ts-2srz.6)

- **Radio buttons and check boxes now read and accept their real export values when the field states `/Opt`, as in forms Adobe writes.** A button field may list each widget's export value in `/Opt` and name its on-states by position instead (`/0`, `/1`, ...); the PDF specification defines the export as the value. Every radio group on DoD DD 3183, which Adobe wrote, is built this way. This library read only the state names, so `field.Options` on a Yes/No/Partially group returned `['0', '1', '2']`, a selected "No" read back as `'1'`, and `field.Value = 'Yes'` threw "radio group has no option". Now `Options` and `Value` speak the export, and setting `'Yes'` selects the matching widget; when an export happens to look like another widget's state name -- DD 3183 has an export `'1'` on the widget whose state is `3` -- the export is what counts. FDF and XFDF still carry a button's value as its appearance state, because that is what those formats hold, so exported data is unchanged and imports map it back. **Note:** for an `/Opt` radio group, `Value` now returns the export (`'No'`) where it returned the state name (`'1'`); fields without `/Opt` behave exactly as before. (aspose-pdf-foss-for-ts-164g.39)

- **`ConvertXfaToAcroForm` keeps two adhering subforms together, or says why it cannot, in two cases where the pair was silently split; and a long chain of "keep with next" rows no longer crashes.** XFA lets one subform keep with the next, so the pair moves to a new page together rather than being separated. Two shapes broke that with nothing reported. When the root subform lays overflow leaders or trailers, a field directly on the page moves whole rather than splitting, but adhesion still counted on a piece of it fitting: the first subform stayed on page 1 and the field went to page 2. That pair now moves together. When the subform kept with starts with a break, its first piece goes to another page whatever room is left, so the pair separated silently. It still does, as no Adobe probe settles the shape, but a warning in `report.warnings` now names it. Separately, the walk that checks a chain of adhering rows inside a split subform recursed once per row and threw `RangeError: Maximum call stack size exceeded` somewhere between 5,000 and 6,000 rows, failing the whole conversion; it is now a loop. It also remembers its answer for the rest of a page, halving the height calls for a table whose every row keeps next (from 20,201 to 10,400 at 200 rows). (aspose-pdf-foss-for-ts-164g.28)

- **`ConvertXfaToAcroForm` no longer draws a field across a caption that states no reserve, and wraps a word too wide for its box, as Adobe Reader does.** A `<caption placement="top">` (or `bottom`) with no `reserve` took no room, so the field's widget was drawn over its own label and the box came out shorter than Reader's -- on DoD DD 3019, one row of seven fields sat 8pt too high. Such a caption is now measured from its text, at the field's width, with its own margins and font size, and the widget sits below it; a caption with no text still takes nothing. Where its face cannot be resolved, or it sits beside the field (whose width it would then set, which no probe has settled), the field is refused with that reason rather than placed wrongly: DD 3019's row is in Myriad Pro, so its seven fields are now refused by name and every one of the 952 it does place lands on Adobe's rect. Separately, a word with no break opportunity that is wider than its XFA box -- in a caption, a draw or a field value -- now wraps between characters, as Reader does, instead of running past the box on one line, which made everything below it sit too high. Measured against Adobe Reader 26.1 probe t121 (`test/fixtures/xfa-adobe/`). (aspose-pdf-foss-for-ts-164g.36)

- **`ConvertXfaToAcroForm` sizes text-holding XFA fields and draws as Adobe Reader does.** A field or draw that grows to fit its text was measured by its font's own metrics, the hhea ascender and descender. That is how pdf.js does it, and not how Adobe Reader does: Reader measures a line by its font SIZE, whatever the face. So every growable leaf came out too tall, and everything below it in a flow too low. One line of 10pt Arial was 11.17pt where Reader makes it 10pt, and a three-line paragraph 33.5pt where Reader makes it 34. Twenty probes run through Reader 26.1 settled the rule across Courier New, Arial, Times New Roman and Myriad Pro at 8 to 20pt. A box is 1.2 x size per line, less 0.2 x size on the last, and a stated `lineHeight` follows a two-branch rule measured on both sides of 1.2 x size. Paragraph spacing changed too. `<para spaceAbove/spaceBelow>` is now added once around the text and summed, where it was the larger of the two, taken only between newline-separated lines. Rich text's `space-before` and `space-after`, which made the whole leaf refuse, are now ignored, as Reader ignores them (164g.32).
- **A converted XFA check box with its label on the left now sits beside the label, as Adobe draws it.** A check button whose caption sits on its left and takes up space was placed at the far RIGHT of the room after the caption, the side Adobe uses only for a button with no caption at all. The box was drawn away from its own label: 3.9pt and 39.4pt off on DoD DD 3207's yes/no pair, and 7.9pt on a DD 3019 check box. It now goes flush left, beside the caption. Across every vendored form, every placed check button compared now matches Adobe's horizontal placement, the 301 without a caption and the 984 with a right-hand caption among them. All 605 non-signature fields of DD 3207 land on Adobe's rects (164g.34).
- **`ConvertXfaToAcroForm` places XFA fields where Adobe does, to the thousandth of a point, down long flowed pages.** Each measurement was converted to points exactly. Adobe rounds each one to a whole millipoint (1/1000 pt) before laying out, as Designer's own `renderCache` data in the template shows. On a page built from many rows of stated millimetre heights, the dropped fractions added up. DoD DD 3218's fields drifted below Adobe's rects, 0.0101pt at the first and 0.0145pt by the foot of the page, and 55 of them ended up off. Measurements are now rounded the way Adobe rounds them. All 331 DD 3218 fields land on Adobe's rects. On every vendored form, what remains is Adobe writing its rects to three decimals, where DD 2952 was off by up to 0.0024pt before. A page sized from an XFA medium follows suit, so an A4 page is 595.276 × 841.89, the MediaBox Adobe writes (164g.35).
- **`ConvertXfaToAcroForm` names XFA fields as Adobe does when a `<draw>` shares their name, and keeps radio groups whose buttons are unnamed.** A named `<draw>` took no occurrence index. So a field or subform after a draw of the same name was numbered one lower than Adobe numbers it: DoD DD 3183's `title[0]` where Adobe writes `title[1]`, and DD 3019's `Pulses[0]` where Adobe writes `Pulses[1]`. On a hybrid such a field did not reconcile, and the conversion added a second copy beside Adobe's own. Separately, an `<exclGroup>` whose member fields carry no name was dropped whole, with nothing reported, although Adobe writes it as an ordinary radio group whose widgets are unnamed. DD 3183 writes 14 of its 15 radio lists that way. A draw now counts like any same-named sibling, as SOM's occurrence index does. An unnamed member is kept and exports its item value. Converted from the template alone, every one of DD 3183's 69 non-signature names and DD 3019's 1,065 is Adobe's. Each radio widget lands on Adobe's rect and exports the value Adobe's `/Opt` names for it. Both forms are vendored, as the older revisions that showed the defect (164g.33).
- **An XFA `breakAfter` inside a subform that splits across pages now breaks there.** Such a subform used to be placed whole with the break ignored, so its content and everything after it sat a page early. When it did not fit one page, every field in it was refused. Now the break takes effect before the next piece of content, as Adobe Reader does, including when it sits on a nested subform. A break on the subform's last child sends the next page-level subform to a new page, and with nothing after it the break still makes a page of its own. A subform that would fit whole is split to honour it. Measured through four Adobe Reader probes (`test/fixtures/xfa-adobe/`, t92-t95), every field and draw of which lands on Reader's page and box. (aspose-pdf-foss-for-ts-164g.16)
- **XFA text holding a line separator (U+2028) is laid out and painted.** The character stayed inside the text, where no face has a glyph for it, so the whole draw or field was refused as "no face covers U+2028". On a dynamic form such a draw went unpainted, and every field after it in the flow lost its geometry. Now it breaks the line inside its paragraph, as `<br/>` does, in plain text, rich text and field values alike. XFA 3.3 p. 56 names only the newline and U+2029, but Adobe Reader breaks the line there: an Adobe probe (`test/fixtures/xfa-adobe/t91`) measures each such leaf exactly as tall as the same text with a newline. pdf.js does the same. (aspose-pdf-foss-for-ts-164g.23)
- **A split `tb` subform with margins placed its continued content too high, and could overfill the first page.** Since `ConvertXfaToAcroForm` began splitting a `tb` subform across pages, it gave the top margin to the first part only and the bottom margin to the last only. Adobe Reader puts both on every part (probes t35, t36, t39), so on each later page every child sat a top margin too high, and the first page was checked for room without the bottom margin and could take one child too many. Every part now carries both margins, and the room check counts them. No vendored form splits a subform with margins, which is why the earlier oracle could not see it. (aspose-pdf-foss-for-ts-164g.12)

- **XFA rich text holding a paragraph separator is painted.** U+2029, XFA's new-paragraph indicator, was split into paragraphs in a plain-text value but left inside a rich-text run, where no face has a glyph for it; the whole draw was then refused as "no face covers U+2029" and left unpainted. On DoD DD 1494 that cost the heading of three instruction pages. In rich text, too, it now ends the paragraph and starts another with the same paragraph box and the style in force (XFA 3.3 p. 56). All three headings now land in pdf.js's boxes, so the draw and caption texts matching pdf.js's rendering rise from 301 to 304 of 335. pdf.js breaks only the line there, which differs from us only for a paragraph that states its own spacing, and no vendored form has one. (aspose-pdf-foss-for-ts-164g.18)

- **An XFA hybrid's check boxes now take their data.** Converting a hybrid form handed each check box its datum as a string, which a check box refuses, so every one was reported "refused the data value" and kept whatever state it had -- 75 such reports on a blank USCIS I-130 and 16 on IRS f1040. A check box is now on exactly when its datum is its on-state, as a field the converter creates already was, and a blank datum sets nothing, leaving the box as the AcroForm half has it. (aspose-pdf-foss-for-ts-yy09)

- **A choice field `ConvertXfaToAcroForm` creates no longer takes a value its options lack.** On a dynamic form the datum was written straight into the new field's `/V`, so a list box or combo box could carry a value none of its items name, with nothing reported -- where the same datum on a hybrid was already refused and reported. It is now left unset and reported in `skipped`, the same way on both; an editable combo box still takes any text. Global binding hands one datum to many fields, which is what made the difference matter. No vendored form has such a datum. (aspose-pdf-foss-for-ts-yy09)

- **`ConvertXfaToAcroForm` bound the wrong datum, or none, for an XFA `<bind ref>` starting with `$record`.** It read `$record` as the data root, the same as `$data`. So the correct `ref="$record.hdr.code"` found no value and left the field empty, while the wrong `$record.form1.hdr.code` did bind. XFA 3.3 (p. 91-92) defines `$record` as the outer data element when record processing is off: "$record would be set to $data.Receipt". It is now read that way, as the first element inside `<xfa:data>`, and `$data.` and `$.` still name the root. This matters most for master-page fields, which bind only through an explicit reference. None of the vendored forms uses one, so the fix is pinned by hand-built cases. (aspose-pdf-foss-for-ts-c3jq)

- **`ConvertXfaToAcroForm` left nearly every body field of a DoD DD form without a widget.** These forms flow their bodies as `lr-tb` lines whose items differ in height, and the layout engine refused any line that wrapped after one, because XFA 3.3 says the next line goes "immediately below" without saying below what. DD 1391 lost 60 of its 62 fields and DD 1155 86 of 90. The next line now starts below the tallest item on the line, which is what Adobe's own rects show: converted from the template alone, all 62 and all 87 positioned fields land on Adobe's page and rect, where wrapping below the first, the last or the shortest item misses. The dynamic DD 2875, whose body was refused the same way, now converts end to end onto the 3 pages pdf.js lays it out on; its body positions have no oracle. (aspose-pdf-foss-for-ts-bkdi)

- **An XFA check button that states no `size` is now drawn 10pt square.** `ConvertXfaToAcroForm` gave such a button the whole edit region of its field, reading the absent attribute as "no size"; XFA 3.3 states the default is 10pt, and Adobe draws exactly that. Every IRS button states its size, so nothing showed it until the paginated USCIS forms: 98 of their check boxes came out up to half again too large. (aspose-pdf-foss-for-ts-164g.3)

- **`ConvertXfaToAcroForm` now reports fields on a master page instead of losing them silently.** Fields in an XFA `<pageSet>` › `<pageArea>`, such as a page header or a per-page barcode, were never read, so they appeared neither in `fields` nor in `skipped`. Each one is now listed in `skipped`, under the name LiveCycle gives its first instance (`form1[0].#pageSet[0].Page1[0].PDF417BarCode1[0]`). The reason is the field's own refusal where it has one, such as a `<barcode>`, and otherwise that master-page fields are not converted yet. None is created. Adobe writes one instance per page, and placing those needs page identity the converter does not have yet. (d3mq)

- **`Open` no longer refuses an encrypted PDF whose XMP is marked unencrypted.** A stream may name its own crypt filter in `/Filter` (`/Crypt`), and that filter, not the document's default, decides how the stream is encrypted. With no `/Name` it is the Identity filter, meaning plaintext. Adobe LiveCycle Designer writes an `/EncryptMetadata false` document's XMP exactly so. We decrypted it with the default cipher regardless, the AES unpadding failed, and `Open` threw `object N could not be parsed at its xref offset`. Two real OPM forms (SF 39-A, SF 1153) were refused this way. A stream's own crypt filter is now honoured when reading and when saving with the encryption preserved, and the `Crypt` filter decodes as a pass-through. (lj8t)

- **`Save({ encrypt: { encryptMetadata: false } })` now really leaves the XMP unencrypted.** It wrote `/EncryptMetadata false` and derived the key accordingly, but encrypted the metadata stream anyway with nothing to say so. Other readers then saw it as plaintext and decoded garbage, while this library read it back fine. The metadata stream is now written in the clear, marked with an Identity `/Crypt` filter, as Acrobat writes it. Files written before this fix still open. (lj8t)

- **`Open` salvages an object whose only damage is a stray `)` instead of refusing the file.** `Open` refuses a structurally sound file (the cross-reference table reads and `/Root` is a catalog) that holds an object it cannot parse even after recovery. OPM's SF 50, written by Acrobat PDFWriter 3.02, has `/Title (pages))` in its `/Info`: an unescaped `)` closes the string early. Before refusing, `Open` now parses each such object once more, skipping a stray `)`, `{`, `}` or `>` where a dictionary key or an array element is expected. If that succeeds, the file opens and `doc.recovery` reports the object as repaired. If it does not, `Open` refuses the file as before. A stray token where a dictionary value belongs is still refused, because skipping it would pair every later key with the wrong value. (lj8t)

- **`ConvertXfaToAcroForm` no longer adds a second copy of every field in a form whose subforms are unnamed.** In a hybrid XFA form the converter matches each template field to the existing AcroForm field of the same name. It left an unnamed subform or area out of that name, where LiveCycle writes it into the AcroForm as `#subform[n]` or `#area[n]`. So none of USCIS I-130's 438 fields matched (all twelve of its page subforms are unnamed), and conversion added 433 new fields beside them. Two fields of the same name in different unnamed subforms also read the same value from the form data. The converter now names an unnamed container the way LiveCycle does, and counts every index below it over the nearest named container. It still leaves the container out when reading the form data, where it has no element. The result reproduces every field name Adobe wrote in all four vendored forms (I-130, I-765, IRS 1040 and W-9), and both USCIS forms now match all of their fields. A field the converter creates under an unnamed container now has that name too: `form1[0].#subform[0].x[0]` rather than `form1[0].x[0]`. Fields on a master page are still not converted. (fdq3)

- **`ConvertXfaToAcroForm` no longer throws on a choice list that repeats an option, holds an empty one, or is bound to an empty value.** The converter's contract is to report what it cannot convert, yet two real USCIS forms (Designer 6.5) made it throw. On I-130 it failed with `option 56: duplicate export 'UT'`. The form's State lists list `UT` twice and one list has an empty item, in the XFA template and in Adobe's own `/Opt` alike, and the conversion checked them as if a caller had written them. They are now copied as written. On I-765 it failed with `choice field has no option ''`, because the form data leaves its State lists empty and that empty value was written into the existing field as a selection. An empty value on a choice list now means no selection. More generally, when an existing field refuses a value from the form data (one its `/Opt` does not offer, for instance), the field keeps its own value and the refusal is listed in `skipped`. Both forms are vendored as regression fixtures. (cb07)

- **An XFA field that omits its `x` or `y` is now placed instead of left without a widget.** `ConvertXfaToAcroForm` read an ancestor subform's absent `x`/`y` as XFA's default of 0, but refused a field whose own `x` or `y` was absent, reporting `x="" could not be read as a measurement`. The field then converted as a geometry-less dict that nothing draws. LiveCycle writes this shape routinely: IRS f1040 has eight such fields, including both direct-deposit numbers and the filing-status address block. All eight now get widgets, and each lands exactly on the rect Adobe wrote for it, so f1040's placed fields go from 151 to 159. An absent `w` or `h` is still refused, because it means the field grows to fit its content, which takes layout this conversion does not do. (b1xv)

- **A CSS box's background no longer has white gaps between its children.** A `<div>` with a background or side borders holding margined paragraphs painted only behind each paragraph, leaving a white stripe — and a gap in its left and right borders — at every margin between them, because each child painted only its own height. The box now paints across those gaps and across its padding as one surface. (v9j3.4)

- **An empty HTML box with a background or border now draws.** A `<div style="height:40px;background:red"></div>` had no content to frame and painted nothing at all; it now occupies its height and paints its decoration. A box with nothing to paint still takes no space, so other layouts did not move. (v9j3.4)

- **CSS `height` sizes the content box.** A box with padding or borders and a stated `height` came out short by exactly those insets, because `height` was compared against the whole border box; it now sizes the content box as CSS specifies. (v9j3.4)

- **A number near zero no longer makes a saved file unopenable.** `Save()` wrote every number in an object with JavaScript's `String`, which switches to exponent notation below 1e-6 and above 1e21 — and PDF number syntax has no exponent. A computed value that should be 0 routinely lands at about 1e-14, so a gradient whose line ran exactly to an edge was saved as `/Coords [219.5 14.4 219.5 -2.66e-14]`, and the file then refused to open in this library and in other readers alike. Such numbers are now spelled out in plain decimal; every number `String` writes without an exponent is written exactly as before, so no existing output moved (the byte-identity fences held). Found by the CSS gradient backgrounds below, which reached it on every `linear-gradient`. (v9j3.4)

- **A word hyphenated at a line end exports as one word.** `ToMarkdown`, `ToHtml`, `ToDocx` and `ToEpub` joined a paragraph's lines with a space. A word the PDF broke at the end of a line therefore came out as two, for example `documen tation` with an invisible soft hyphen after the first half, on both the untagged and the tagged path. When a line ends in a soft hyphen (U+00AD) and the next line starts with a lower-case letter, the halves are now joined with no space and the soft hyphen is dropped. This uses the same rule as reflow's rejoin, so it covers every break this library's hyphenation writes in a Standard-14 face, plus soft hyphens from other producers. A drawn `-` at a line end is still kept, since it may be an author's compound like `well-known`. A soft hyphen drawn mid-line, or before a capital, is also left as it is. A break that falls on a style change, such as a bold run starting the next line, joins too. (5cil)

- **A second `ReplaceText({ adjust: 'reflow' })` over an already reflowed paragraph no longer refuses.** The first reflow leaves a line ending in a show string's own trailing space, `(Documentation and analysis of ) Tj`. Text layout drops that space, so the paragraph finder gave it no paragraph, and because its pen was chained to the word before it the interleaving rule refused the whole edit as `interleaved`. Every second reflow over this library's own output failed that way, hyphenated or not, and so did a reflow over any producer's file that ends a line on `(word ) Tj`. Such a space now joins the paragraph through its pen chain, as a glyph drawing no text already did. A hyphen drawn by an earlier hyphenated reflow is still never rejoined and can be left mid-line, as documented for hyphenation. (8eew)

- **Markdown footnote reports cover what is drawn, and the definition grammar matches cmark-gfm on two edges.** A squeeze or an overflow INSIDE a footnote body never reached `skipped` or `onSkipped`, because only the main body's elements were wired to report; note bodies are now wired the same way. A definition cited only from inside another note (where the citation is drawn as its literal `[^label]`, notes not nesting) is never placed, yet its body's reports — an unresolvable image, an undrawable character — went into `skipped` as though they had been lost from the page; they are now reported only for a note the document body actually cites. In the parser, a line of one to three spaces now CLOSES a footnote definition rather than continuing it, as cmark-gfm's `parse_footnote_definition_block_prefix` does (only a literally empty line continues one), and at most 99 definitions open on one line, cmark-gfm's `MAX_LIST_DEPTH` — a per-line count, not a nesting bound. Both were transcribed from cmark-gfm `27d942c`'s `blocks.c`; with `gfm` off nothing moves, and the 652 CommonMark cases are the fence. The README now records that Markdown footnotes are numbered in body citation order, which differs from GitHub's tree order when an early definition cites another note. (v9j3.3.5)

- **A tagged note link's structure destination names the note.** In a tagged Flow, the `/SD` on a citation mark's GoTo action named whichever structure element came first on the note's page — usually the page's first paragraph — so an assistive technology following the link landed at the top of the page rather than on the footnote, and the note's back link likewise missed the citing paragraph. The citation now targets the `/Note` itself and the back link the element holding the first citation. A `/Note` holds no content of its own and inherits its page from the citing paragraph, so the target is accepted on the strength of where its CONTENT lies; otherwise an endnote on a later page would fall back to the page's first element. Untagged output is unchanged. The README now also says that a single-rect `remainder` placed later draws its notes without links. (mba3)

- **An inline image after a cited run is drawn after its note mark.** In a Flow paragraph, heading or list item, an image placed after a run that cites a footnote or endnote was drawn between the run and its mark, because inserting the mark shifted the runs while the image kept its old position. Measured: the mark landed 44pt from the start of a 24pt-wide word where it belongs right after it. Images are now moved past every mark inserted before them; Markdown and DOCX paragraphs, which place images among cited runs the same way, are fixed by the same rule. (v9j3.3.3)

- **Text fragments no longer run together words separated without a space character.** `GetTextFragments`, `GetStructuredText` and everything built on them (the untagged exports, `docmodel.ts`) merged glyphs across gaps up to half an em but never inserted the space `GetText` infers, so words a producer separated with a TJ kern or a positioning operator rather than a space glyph read as one — "thelazy" — and so did the lines `ReplaceText({ adjust: 'reflow' })` writes. A fragment now gains a space exactly where `GetText` does: across a gap over a quarter of the font size, unless a space is already there. No existing document changed, since none of the test corpus separates words that way. (567g)

- **`RestyleText` decorations survive clipping text and keep the text's colour space.** In a text object drawn in a clipping render mode (`Tr` 4-7) the underline or strikethrough was painted after the `ET` that commits the clip, so it was cut to the glyph outlines and all but vanished; the rules are now drawn before the text object, under the glyphs. A rule in the text's own colour was drawn in an RGB approximation of it, so CMYK, spot and pattern text got an RGB rule; it now re-emits the text's own fill operators, copying a colour space named outside a form into it. A show operator outside any text object, in a malformed stream, was decorated around the previous text object; and in a tagged document whose structure sequence opens in one content stream and closes in another, the decoration was nested inside it. A match covering text of a Form XObject drawn twice in only one of the drawings decorated both; that is now refused, since the drawings share one stream. (u3l5.12)

- **`adjust: 'reflow'` handles centred tails, matches across paragraphs, and annotations around it.** A centred or right-aligned paragraph whose short last line sat well in from the others was split in two by the left-edge grouping, so growing it was refused for want of room; that line is now kept with its paragraph when it shares the paragraph's centre or right edge at its line pitch. A match running from one paragraph into the next reflowed only the paragraph holding its start, leaving a hole where the matched text had been in the other, with nothing reported; both are reflowed now. A highlight or link spanning two paragraphs lost its quads over the paragraph that was not reflowed; those are kept. An annotation sitting just below a paragraph did not count as being in the way, so the paragraph could grow over it; it now counts, and growth is refused. (u3l5.11)

- **`adjust` moves the whole line, and is honest about a Form XObject drawn twice.** With `region` set, `adjust: 'shiftRest'` and `'spaceWidth'` worked on the region's layout only, so text after the replacement but outside the region was never moved and the line could overlap at the region's edge; `region` now limits which matches are found, and the rest of the line — inside the region or not — moves. For a Form XObject drawn twice on a page, the width a replacement removed was counted across both drawings, so even the first drawing's line moved by the wrong amount, and the second drawing's line did not move at all; each drawing is now measured and adjusted on its own. Because the two drawings share one stream, a kern written there moves both, so where they would need different spacing — two drawings on one line — the call is refused with `UnsupportedFeatureError` instead of silently letting the first decide. (u3l5.10)

- **A replacement written in an embedded fallback font keeps the word spacing of justified text.** Word spacing (`Tw`) applies only to the one-byte space code, and a fallback embedded with `AddFont` is written as two-byte codes, so in justified text a replacement written in one — through `fallbackFonts` or `font` — had spaces narrower than the words around it, by the full `Tw` each. Each such space is now followed by a `TJ` kern of exactly `Tw`, and `adjust` measures the run the same way, so the text after it moves by what was drawn. Errors about a template's page now say "a page outside the page tree" rather than "page 0", and README no longer says replacement is confined to the original font. (u3l5.8)

- **`ReplaceText` counts what it replaced, and drops the kerns around an ornament inside a replaced word.** The return value counted every match found, so a match made only of the spaces line assembly puts between words — `ReplaceText(' ', 'X')` on text drawn as separate words — reported replacements while editing nothing; it now counts matches that rewrote something, as the documentation always said, and `RestyleText` follows the same rule. Separately, a `TJ` string holding a glyph that draws no text (an ornament, a `/ToUnicode` gap) inside the replaced word was never treated as wholly matched, so the kerns between the replaced pieces were kept and the replacement was drawn with gaps the original word's kerning had made; the ornament is removed with the word, and now so are those kerns. An ornament at a string's edge, which the edit does not remove, still keeps its kerns. (u3l5.7)

- **`ReplaceText` wrote the replacement twice in a form drawn twice.** A Form XObject placed twice on a page is one content stream, but each drawing's match edited it, so `alpha beta` drawn twice became `alpha BETABETA` in both places. A glyph is now edited once however many drawings show it. (u3l5.6)

- **`ReplaceText` no longer writes a character a subset font cannot draw.** A subset font's encoding still maps characters whose glyphs were never embedded, so a replacement using one encoded happily and drew nothing, or `.notdef`, with no error. A character now counts as drawable in the original font only when its code decodes back to that character and, for an embedded font, selects a glyph the program defines (a glyph a subsetter emptied without renumbering — a zero-length TrueType slot, or a CFF or Type 1 charstring that draws nothing, the shape `Optimize` itself leaves — counts as missing, except for whitespace). Otherwise it falls back or is refused. (u3l5.2)

- **Replacing part of a ligature keeps the rest of it.** A glyph can draw several characters — a `fi` ligature is one glyph whose text is two letters — and `ReplaceText` treated each glyph as all-or-nothing, so replacing `ine` in `fine` produced `one`, replacing `f` produced `xne`, and two matches inside one `ffi` ligature lost its `i`. The replacement is now planned per character and written per glyph: a touched glyph becomes the characters no match covers, with each replacement where its match starts, re-encoded in that glyph's font. Glyphs no match touches keep their bytes exactly. A leftover character the font cannot encode is refused with `UnsupportedFeatureError` before anything changes, rather than silently dropped. (u3l5.1)

- **Search and replace hit the right glyphs after an emoji or other astral character.** The page text is indexed by UTF-16 code unit, but the list saying which glyph drew each character had one entry per code point, so every position after a character outside the Basic Multilingual Plane (an emoji, a mathematical alphanumeric) pointed at the next glyph. `Search` then reported the wrong glyphs and quads, `ReplaceText` rewrote the wrong bytes, and `SearchAnnotations` and `CompareText` placed their boxes one glyph late. Each code unit now has its own entry. (u3l5.1)

- **AI features no longer fail on a fenced reply, a split character or a transient error.** `Ask`, `GenerateAltText` and `aiOcrEngine` refused a reply wrapped in a markdown code fence (``````json … ``````), which models that ignore "reply with JSON only" nearly always produce, so a perfect answer failed the page or the figure; one fence spanning the whole reply is now stripped before parsing, while JSON with prose around it is still refused. In `GenerateAltText` a failed description was remembered for the rest of the run, so one transient error failed every figure that shared the picture; a failure is now retried by the next figure that shows it, while successes and decorative verdicts are still described once. `Ask`'s passage windows and `GenerateAltText`'s page-text context could be cut between the two halves of a surrogate pair, sending the model a lone half of an emoji or a rare CJK character; every hard cut now steps back off a pair. `Summarize` reduced up to six levels even when a level did not make the text shorter — a model answering at length repeated the same work five more times — and now sends the final request as soon as a level fails to shrink. (u0ec)

- **Text on a rotated baseline extracts as lines.** `GetText`, `Search`, `GetTextFragments`, structure-tree text and annotation search laid every run out by its page-space Y and X whatever the baseline's angle, so upright text on a `/Rotate 90` or `270` page, a rotated stamp or a 30° watermark came out one glyph per line (or, at 180°, backwards) and `Search` found none of it. Each run is now projected onto its own baseline, and each baseline angle is laid out separately — upright text first, then each other angle — so a rotated stamp no longer splits the body text it sits on. Runs within 0.01 rad of horizontal keep exactly the path they always took, which is why no existing extraction, HTML, Markdown or DOCX snapshot moved. Glyph events carry a new `penEnd`, the pen position after each glyph, since a run on a vertical baseline cannot otherwise know its own length. (w7jf)

- **`ToDocx` and `ToEpub` no longer throw on a large image.** The ZIP writer
  under both exports spread every byte of each entry into a function call's
  arguments, so a picture of a few hundred kilobytes — a media part is stored
  uncompressed — threw `RangeError: Maximum call stack size exceeded` and the
  whole export failed; a 40,000-relationship `.rels` of 220 KB did the same
  inside the test runner. The archive is now assembled from byte chunks and
  copied once, which also stops holding every payload byte in an array at
  eight bytes a slot. Measured: 4 MB stored and 4 MB deflated entries round
  trip through an independent reader, and a page with a 3 MB picture exports.
  Output is byte-identical for every archive that wrote before. An entry
  starting past 4 GB now throws as well, where its 32-bit offset used to wrap
  silently (h4z3).

- **A CFF2-outlined system font no longer hides a usable sibling from
  `LoadFontByName` and render substitution.** The font index reads only a
  face's `name`, `head` and `OS/2`, so a variable OpenType-CFF face (a `CFF2`
  table and neither `CFF ` nor `glyf`) was indexed like any other — and when
  style matching preferred it, typically as the family's Regular, the load
  failed and `LoadFontByName` returned `undefined` although a drawable face
  of the same family sat beside it. Such a face is now skipped at index time,
  decided from the table directory the partial read already holds, so
  selection falls through to the next candidate at no extra I/O. A face that
  carries CFF2 beside a `glyf` or `CFF ` table is still indexed and draws
  through that table. (dmin.6)

- **`AddFont` names CFF2 when it refuses a CFF2 font, instead of calling it
  broken.** A CFF2 font (an `OTTO` sfnt carrying a `CFF2` table rather than
  `CFF ` or `glyf`) threw `PdfParseError: font has neither a glyf nor a CFF
  table`, which reads as a damaged file when the font is well formed and
  simply one this library declines to read (see Scope and Limitations). It
  now throws `UnsupportedFeatureError` naming CFF2. A PDF embedding a CFF2
  program as `/FontFile3 /Subtype /OpenType` is unchanged in behaviour but
  now degrades by decision rather than by accident: it opens, its text
  extracts, and it renders pixel-identically to the same font with no
  embedded program at all (the Standard-14 substitute). (dmin.5)

- **`ConvertToPdfA` repairs and describes page-level XMP packets too, and a
  wrapped value keeps its language.** At PDF/A-1 a page's (or any object's)
  own metadata packet was never given the `pdfaExtension:schemas`
  descriptions it needed — only the catalog's was — so conversion left it
  reported as `XmpPropertyNotDescribed`; every reachable packet is now
  described, a page packet at parts 2–3 borrowing what the catalog already
  describes rather than repeating it. Repaired packets are written back into
  their own streams, so one stream shared by the catalog and a page is fixed
  for both instead of leaving the page on the old copy. And when a plain value
  is wrapped into a Lang Alt or an array, its `xml:lang` and qualifiers now
  move onto the item: a `dc:title` in German becomes a German item rather than
  an `x-default` one inside a German-tagged array (o6uu.13).

- **`SetXmpValue` refuses what it would silently corrupt, and a write that
  changes nothing no longer marks the document modified.** A `{ lang }` map
  could hold `x-default` and `X-Default` — writing an Alt that names one
  language twice — and took any string as a tag, `x y` included; tags must now
  be letters and digits joined by hyphens, distinct ignoring case, or the call
  throws `RangeError`. A namespace holding a character XML cannot carry was
  stripped on write, so the property landed under a different URI and
  `GetXmpValue` with the caller's URI missed it; it now throws `TypeError`.
  Deleting a shared property XMP did not hold (`/Info /Producer` alone) left
  the `/Info` key in place; it is now deleted. And setting a property to the
  value it already had rewrote the packet and marked the document modified,
  so a later `Sign()` rewrote the file instead of appending; now nothing is
  touched. A property named with non-ASCII letters reads back through
  `GetXmpValue` but not `GetXmp().custom`, which is now documented (o6uu.12).

- **PDF/A extension-schema checks and repairs no longer misfire in four
  cases.** An object-level metadata packet at parts 2–3 now knows the value
  types the catalog packet declares for the same namespace, as veraPDF's does,
  so a description using one is no longer reported as `XmpExtensionValueType`.
  `ConvertToPdfA` extending a description whose `pdfaSchema:property` list was
  a Bag or Alt reported the property described while the entry still failed
  the Seq rule; it now turns the list into a Seq. When the required PDF/A
  prefixes displaced a foreign namespace that had borrowed one of them, the
  namespace was written under a generated prefix while its description still
  named the old one; it is now re-bound explicitly and its
  `pdfaSchema:prefix` rewritten to match. And `ConvertToPdfX` on a PDF/A 1–3
  document wrote `pdfxid` without describing it, so the document stopped being
  PDF/A; it now writes the description, as `ConvertToPdfUa` already did for
  `pdfuaid` (o6uu.11).

- **Date conversion between `/Info` and XMP no longer skips or invents
  dates.** `SyncMetadata` (and the date conversion under `SetMetadata` and
  `SetXmp`) refused an offset written without apostrophes —
  `D:20240603123045+0200`, a spelling `GetMetadata` already read — so such a
  date was reported in `skipped` rather than converted; it now converts to
  `+02:00`. The day was checked only against 31, so `D:20240231` converted to
  a date that does not exist, and an ISO `2024-02-30` was rolled forward into
  March when compared; both grammars now check the day against its month and
  the leap year, and such a date is skipped. The docs now also state that an
  XMP date with no zone designator is read as UTC — beside an `/Info` date
  carrying an offset it differs, so either direction rewrites the other — and
  that `SyncMetadata('xmpToInfo')` creates `/Info`, which PDF/A-4 forbids
  without a `/PieceInfo` (o6uu.9).

- **Four XMP write edge cases now behave as documented.**
  - A document opened with looser `LoadLimits` could read a deeply nested
    XMP packet but not write it: `SetMetadata` and `SetXmp` parsed the packet
    under the default limits and threw `ResourceLimitError`. They now use the
    document's own limits.
  - When the XMP half of `SetMetadata` was refused, the `/Info` half had
    already been written, leaving the two out of step. The XMP half is now
    computed first, so a refused write changes nothing.
  - A `custom` property could come back from `GetXmp()` with a generated
    `nsN` prefix instead of the prefix the caller asked for. This happened
    when another namespace surviving in the packet already held that
    prefix. The caller's prefix now wins.
  - A custom property written as an attribute on `rdf:Description` was
    missing from `GetXmp().custom` until the first write moved it to
    element form, so the list changed after one `SetXmp`. It is now
    reported from the start (o6uu.7).

- **XMP packets are now read and written the way a conforming XML reader
  sees them.** A carriage return in a value was written raw, so any other
  XML reader returned it as a line feed. It is now written as a character
  reference, and tabs and line breaks in attribute values are written the
  same way. Reading now applies XML's own line-ending and attribute-whitespace
  normalization. An `xml:lang` on an `rdf:Alt`, `rdf:Bag`, `rdf:Seq` or
  `rdf:Description` used to be dropped silently. It is now inherited into the
  values below it, as RDF/XML defines, and `xml:lang=""` cancels it. A
  non-empty `rdf:about` (the resource the packet describes) was discarded on
  every write, and it now survives `SetXmp` and `SetMetadata`. Two
  `rdf:Description` elements that name different resources are refused, as
  Adobe's own XMP toolkit refuses them, rather than merged into one packet
  (o6uu.5).

- **A date passed as a string no longer lands in the wrong syntax on the other
  side.** `SetMetadata({ creationDate: "D:20240603123045+02'00'" })` copied
  that `D:` text verbatim into `xmp:CreateDate`, and `SetXmp` copied an
  ISO-8601 string verbatim into `/CreationDate` — each a value the other
  side's grammar does not accept, which PDF/A readers reject. A string date is
  now converted text to text, keeping its precision and its UTC offset. The
  side the string was handed to is fixed too: an ISO string passed to
  `SetMetadata` is written to `/Info` as a `D:` date, and a `D:` string passed
  to `SetXmp` is written to XMP as ISO 8601 — but only when it reads in the
  other syntax and not this one. A string that reads in neither passes through
  as before, and a `Date` object is written exactly as it always was (o6uu.4).

- **Writing metadata no longer discards XMP the library does not model.**
  `SetXmp`, `SetMetadata` and every conversion that stamps an identification
  (`ConvertToPdfA`, `ConvertToPdfUa`, `ConvertToPdfX`) rebuilt the whole XMP
  packet from its fifteen known fields, so one title edit silently dropped an
  `xmpMM:History`, a `DerivedFrom` reference, identifiers qualified by
  `xmpidq:Scheme`, every non-literal custom property, the translations of a
  title, and a PDF/A extension-schema description — leaving a PDF/A file that
  uses a custom namespace no longer describing it. The packet is now parsed
  into an RDF data model, edited field by field, and written back: a field you
  set replaces its property in place, `null` deletes it, a title replaces only
  its `x-default` language, and everything else survives. The packet is now
  written in one canonical layout (a single `rdf:Description`, properties as
  elements), so its bytes differ from before even where nothing was lost;
  every reader in this library accepts both forms. Characters XML cannot carry
  (such as a NUL in an `/Info` title) are dropped from values written into the
  packet. (o6uu.3)

- **A page tree listing a page twice could not be opened.** `/Kids [3 0 R
  3 0 R]` made `Document.Open` throw `cycle in page tree` with no recovery —
  the whole file was lost over a structure the page list can be built around. It opens now: the
  repeated page is two entries in `doc.Pages` over one dictionary, exactly as
  the file says, `Validate()` reports it as `PageTreeShared` and `Repair()`
  splits it. Only a node listing one of its own ancestors is a cycle, and its
  back edge is skipped. Because a shared node is walked again, a tree fanning
  out to 2^40 pages from 42 objects would now exhaust memory, so every node
  visited counts against `LoadLimits.maxObjects` and such a file raises
  `ResourceLimitError`. (1lr9)

- **Page edits on a nested page tree left the file inconsistent, and `Reorder`
  lost page sizes.** `RemovePage`, `InsertPage` and `InsertPages` re-list the
  document's pages directly under the root, but left each page's `/Parent`
  naming its old intermediate node — which survived the save still listing the
  page with its old `/Count`. The file rendered correctly and was structurally
  inconsistent. `Reorder` was worse: it repointed `/Parent` at the root before
  re-listing, so a page that inherited its `/MediaBox`, `/CropBox`,
  `/Resources` or `/Rotate` from an intermediate node silently lost it and came
  out US Letter. Each edit now copies those inherited values onto the page
  first (never the root's own, which the page still inherits, and never over a
  value the page states itself), so the old intermediate nodes become
  unreachable and are dropped on save. Found while building `Validate()`,
  which flagged documents this library had written. (dmin.4)

- **`saveImagesFile`, `htmlFileToPdf`, `saveMarkdownFile` and `saveDocxFile`
  are importable from the package.** All four were written, tested and
  announced, and README's own example imports the first two from
  `@asposefoss/pdf` — but `index.ts` exported none of them, so that example
  did not compile and the only way to reach them was a deep import. Their
  tests import `src/node.js` directly, which is why nothing noticed. Their
  option types are exported too: `SaveImagesOptions`, `HtmlFileOptions`, and
  `SaveImagesSkipped` for `saveImagesFile`'s skip record, renamed on the way
  out because `SkippedImage` already names `Optimize`'s. README's API
  Reference now gives every export a row — 69 were missing, including these,
  the three structure-namespace constants, the flow builders and the RFC 3161
  helpers — and its counts are corrected to 377 types and 143 values. A test
  now asks the TypeScript compiler what the package exports and fails when a
  name lacks a row, a count drifts, or a README example imports something the
  package does not export. (clik)
- **Markdown now reports what it could only place by compromising.** A quote,
  list or code block nested past what the column can indent renders squeezed
  to a 12pt content column, a block too tall for an empty column draws past its
  bottom, and an over-tall image is scaled to fit — and `AddMarkdown` said
  nothing about any of the three, so its `skipped` was empty for a page laid
  out as written and for one crushed into a sliver. They now arrive as
  `squeezed`, `overflow` and `image:scaled-to-fit`, the strings
  `describeNotRendered` gives for the matching HTML records, one per block
  however many levels of nesting did the squeezing. They are decided while
  placing, so `doc.AddMarkdown` and `page.AddMarkdown` fold them into the
  `skipped` they return, and a `Flow` — whose `AddMarkdown` returns before
  `Render` — receives them through a new `onSkipped: (s) => void` option. The
  squeeze reaches hand-built flows too: the quote, list and code-block
  elements report it through the same `onCompromise` channel HTML boxes use.
  (kk3q)
- **HTML nested past what the column can indent now says so.** Since the
  deep-nesting fix a box that cannot afford its own margins and padding scales
  them down to a 12pt content floor and renders, where it used to come out
  blank — but that removed the `overflow` record the blank page had carried and
  put nothing in its place, so `AddHtml` gave the same empty `skipped` for a
  page laid out as specified and one squeezed into a 12pt column. It now
  reports a new `squeezed` construct, `degraded`, against the innermost element
  it narrowed. Its own construct rather than `overflow`, which keeps meaning
  "drew past the column bottom". Twenty nested `<blockquote>`s around one
  paragraph are ONE record, not one per level, because every level reports
  through that paragraph's single one-shot callback; content that draws nothing
  reports no squeeze. (rfba)
- **Text inside a Form XObject is extracted with the text state it is drawn
  in.** A form started its content walk with every text state parameter reset,
  where ISO 32000-2 8.10.1 draws a form in the graphics state in force at its
  `Do`. So a form showing text in the font, horizontal scaling or rise the page
  had set before invoking it came back from `GetText`, `GetTextFragments`,
  table detection and every export with no font — and so no text at all — or
  with its glyphs misplaced, while the renderer drew it correctly. The form now
  starts from a copy of the caller's `Tc`, `Tw`, `Tz`, `TL`, `Ts`, `Tf` and
  `Tr`, and a setting it makes still cannot reach back out to the page.
  Annotation appearances are unchanged: they are not drawn inside the page's
  graphics state. (mih4)
- **Text extraction now honours `q`/`Q` around the text state.** The content
  walker behind `GetText`, `GetTextFragments`, `GetStructuredText`, `Search`,
  table detection and every export restored the CTM and fill colour at `Q` but
  not the text state, so a `Tc`, `Tw`, `Tz`, `TL`, `Ts` or `Tf` set inside a
  `q` … `Q` leaked into everything drawn after it — contrary to ISO 32000-2
  9.3.1, which makes all of them graphics state. A producer that scoped a
  superscript's rise or a condensed run's horizontal scaling that way got every
  later glyph on the page reported raised or misplaced, while the renderer drew
  it correctly. `q` now saves every text state parameter but the two text
  matrices, which `BT` resets instead. No existing test fixture moved: none sets
  text state inside a `q` and shows text after the `Q`. (g5x6)
- **Deeply nested Markdown and HTML now render instead of throwing or coming
  out blank.** Every decorator that indents — a block quote, a list item, a
  list item's further blocks, a code block's padding, a CSS box's margins and
  insets — subtracted its inset from the region width with no floor, so nesting
  drove the content width to zero. That failed two ways from one cause, and the
  second was the worse of them. `doc.AddMarkdown('>'.repeat(26) + ' x')` threw
  `TypeError: rect width and height must be positive` from inside the painter,
  a bare error naming nothing a caller could act on; a list nested 49 deep did
  the same. HTML did not throw — it rendered a BLANK PAGE and reported nothing,
  from depth 8, because a `<blockquote>` carries a 40px margin on both sides
  and `BoxElement` reads a non-positive width as "nothing to draw".
  An inset is now scaled to whatever room is left above a 12pt floor, about one
  em of body text, and every horizontal amount of one frame scales by the same
  factor — so the content BOX stays inside its column rather than sliding off
  the right edge, and a chain of decorators converges on a narrow column
  instead of reaching zero (a word wider than the floor still overflows its
  box, as an over-wide word does in any column). Deep content renders squeezed and tall, which is `zch2.16`'s
  decision in the horizontal direction: content that cannot fit renders rather
  than refusing the document. Nothing that fitted before moves, since the
  factor is 1 whenever there is room; the CSS used widths `cssresolve.ts`
  computes are untouched, the clamp being placement-only. Note a quote nested
  past the point its indent runs out draws its gutter bar over its own text,
  and a squeezed box is not reported — filed separately. (e1bp)

- **A word longer than a page no longer costs time quadratic in its length.**
  `layoutRuns` paginates an over-wide word by handing the tail back as a
  remainder and flowing it again, so everything that ran before the split ran
  again on every page the word spanned: the code point array, the character
  offset table and the UAX #14 line-break analysis, 64% of the profile between
  them. `lqs1` made the split and the over-wide test stop at the page and left
  all three. Measured on `'[a]('.repeat(n)` through `AddMarkdown`, the time per
  doubling was climbing to 4 — 0.29 s, 0.81, 2.4, 8.5, 32.1 at 50 K to 800 K
  characters, and 196 s at 2,000,000. All three are now grown ON DEMAND, so a
  page costs what it keeps: 0.24 s, 0.38, 0.82, 1.55, 3.21 and 8.8 s, a flat 2
  per doubling and 22x faster at two million.
  The analysis is the part that could not simply be chunked, which is why this
  was filed rather than done at the time. `lineBreakPrefix` states how far into
  a prefix its answers are FINAL, and the rest of the word is analysed only if
  the split reaches that far, over a prefix that doubles. The horizon is `n - 1`
  and the reasoning is worth recording, since the obvious reading is that a
  numeric run straddling the cut must cost much more: LB25's scan does run
  forward an unbounded distance, but its unguarded reads all sit within two
  characters of where it starts, so it can only notice the end of a prefix when
  it starts within two of that end — and the marks it would then differ on begin
  at `n - 1`, exactly where LB15b's and LB28a's one-character lookahead already
  put the answer at risk. No line break moves; that is asserted over every
  prefix of every row of the UAX #14 conformance corpus. (lt63)

- **A long run of Markdown delimiters no longer costs time quadratic in its
  length.** `AddMarkdown` took 3.7 s on `'*'.repeat(20000)`, 3.9 s on
  `'['.repeat(20000)` and 7.0 s on `'[a]('.repeat(20000)`, and none of the
  three finished at 500,000 characters in a minute. They are three separate
  defects, found by profiling rather than by reading. Two are in LAYOUT: an
  over-wide word was measured once per character to find its break points, and
  the answer was used only where a break opportunity had already been seen —
  so a word with none at all (a run of `*` or `[` is one, since UAX #14
  prohibits a break in both) computed and discarded every one of those
  measurements, each re-walking the prefix; and the split was materialized in
  full even though the page keeps only what fits, so a word longer than the
  page was re-split on every page as the remainder was re-flowed, which is the
  rule the previous entry fixed for ordinary words and did not reach here. The
  third is in PARSING: a bare link destination counted nesting parentheses
  with no bound, so every `]` scanned to the end of the document and then threw
  the work away, and a destination now stops being one past 32 levels of
  nesting — which is what cmark, the reference implementation, already does.
  Measured at 20,000: 22 ms, 9 ms and 292 ms, so 166x, 436x and 24x; the first
  two are linear to 500,000 characters and beyond. The three `subject.slice`
  calls behind every close bracket are gone too, though that one is an
  allocation saving rather than a quadratic — V8 answers such a slice in
  constant time. **A residual remains and is tracked separately:** a single
  word of millions of characters is still analysed in full on every page it
  spans, because UAX #14 line-break analysis has no incremental form, so
  `'[a]('.repeat(500000)` takes 41 s where it used to take longer than a
  minute. (lqs1)

- **A long paragraph no longer costs time quadratic in its length.**
  `AddHtml` took 26.4 s to lay out 100,000 words and did not finish 400,000 in
  two minutes; `AddMarkdown` took 6.2 s and 95.1 s. Each doubling of the text
  cost four times the work, because the engine paginates by handing the
  overflow back as a remainder and flowing it again — and wrapping was eager,
  so every page measured every word of the whole remaining text, twice over,
  and then handed it on to be measured again. Wrapping now stops at the height
  budget, the remainder is cut from the input rather than rebuilt line by
  line, and `drawsNothing` no longer encodes a whole block to learn that it is
  not empty. The cost is linear: 400,000 words take 0.9 s through
  `AddMarkdown` and 2.8 s through `AddHtml`, a 108x and 38x improvement, and
  every emitted page is byte-identical. **One behaviour changed as a
  consequence:** the remainder from `AddTextBlock` now preserves runs of
  spaces and blank lines. It used to collapse both, so an overflowing block
  containing `a\n\n\nb` came back as `a` and `b` with the blank lines gone,
  and a continuation the flow engine re-placed lost them from the page.
  (pl2h)

- **Nested HTML no longer costs exponential time to lay out.** `AddHtml` took
  2.6 s to build a document nesting 20 levels of blocks and 39 s at 25 levels,
  doubling with every further level — and generated markup nests 20 levels
  routinely, so ordinary documents hit it. Margin collapsing walks a box's
  first-child chain for the margin escaping its top edge and its last-child
  chain for the bottom (CSS 2.1 §8.3.1 rules 2 and 3); it computed both at
  every level, which in the common single-child chain, where the first and the
  last child are the same box, made two calls per level for one answer. The
  two edges now descend separately, one chain each, so the work is polynomial
  in nesting depth: the 20-level document builds in 11 ms and one nested to
  the 256-level `maxNestingDepth` in 36 ms. Collapsed margins are unchanged,
  which the browser-generated corpus in `test/fixtures/css-box/` fences.
  (bjov)

- **Resource limits now reach every stream a document holds, not only the ones
  it parsed.** A page brought in from another document with `AddPage` or
  `InsertPage`, and inline images, decoded under the default limits whatever
  policy the document was opened with — so opening a file with tighter limits
  and then importing pages into it quietly lifted them — and none of it, nor the
  streams of a `Merge` result, counted toward `maxTotalDecodedBytes`. Every object a document
  acquires now goes through one insertion point that ties its streams to the
  document's policy. (ibzo.7)

- **A `/Prev` cycle in the cross-reference chain is now reported.** It was
  skipped silently, so a document with one opened with nothing said. It is
  treated as damage rather than as a resource limit: the file still opens,
  through the recovery sweep, with `doc.recovery` naming the cycle. (ibzo.2)

### Added

- **PDF/A checks every XMP property's value against its type.**
  `ValidatePdfA` reports `XmpValueType` at parts 1–3 when a property's value
  does not match its type (ISO 19005-1 6.7.9, -2/-3 6.6.2.3.1): the type comes
  from the packet's own extension schemas, then the catalog packet's, then the
  predefined XMP 2004/2005 set, so a schema can redefine a predefined property.
  It is veraPDF's `isValueTypeCorrect` ported over the pinned sources the
  generator already reads — simple types by veraPDF's own patterns, dates by
  XMPCore's parser, arrays, Lang Alt and the structured types, with
  closed-choice checking off as veraPDF's validator runs it. Three stated
  divergences: a property with no known type is reported once (as
  undescribed), not twice; an XPath value is checked only for being simple;
  and a Lang Alt whose items take their `xml:lang` only by inheritance from an
  enclosing element passes here, where veraPDF, reading each element's own
  language, reports it. `ConvertToPdfA` repairs the shape mismatches it can without losing a
  value — the commonest being a plain `dc:title` or `dc:rights`, which veraPDF
  rejects because it does not normalize — under the new `'xmpValueTypes'`
  category. Measured on a real Acrobat packet, it reports exactly what
  veraPDF's tables imply: `xmpMM:History` events carrying `stEvt:changed` and
  a `xmpMM:DerivedFrom` carrying `stRef:originalDocumentID` (neither field is
  in veraPDF's structured types), and an empty `dc:creator` Bag where a Seq is
  required (o6uu.10).

- **Typed XMP writes.** `doc.SetXmpValue(namespaceUri, name, value, opts?)`
  writes any top-level XMP property from an `XmpValueInput`: plain strings,
  numbers, booleans and `Date`s, and tagged objects for what plain values
  cannot say — `{ seq }` and `{ bag }` for XMP's ordered and unordered arrays,
  `{ lang }` for a language alternative (the only way to write title and
  description translations, since `SetXmp` writes `x-default` alone), `{ uri }`
  and `{ struct }`. `null` deletes. Every value reads back through
  `GetXmpValue`, and everything the write does not name survives. The eight
  properties `/Info` shares are mirrored through `SyncMetadata`'s own rules, so
  the two cannot disagree; a value `/Info` cannot hold deletes its key. The
  call is validated first and computes the packet before touching `/Info`, so
  a refusal changes nothing; `opts.prefix` wins over a foreign namespace
  already using it. A prefix the library gives a well-known namespace
  (`dc`, `xmpMM`, `pdfaExtension`, …) is refused for any other namespace, and
  a `Date` outside years 0–9999 is refused, since its ISO text would not
  read back (o6uu.8).

- **PDF/A checks that every XMP property is predefined or described.**
  `ValidatePdfA` at parts 1–3 now reports an XMP property that is neither in
  the XMP 2004 (part 1) or 2005 (parts 2–3) predefined schemas nor described
  in the packet's `pdfaExtension:schemas`, and a description that is itself
  malformed — the rule veraPDF enforces and this library did not, so a file
  whose custom namespace lost its description validated here and failed
  there. It checks by property rather than namespace, covers object-level
  metadata streams too, and takes its predefined tables from veraPDF's own by
  a generator (`npm run gen:xmpschemas`), so hundreds of rows were not typed
  by hand. `ConvertToPdfA` writes the descriptions it can state truthfully —
  `pdfuaid`, `pdfxid`, and any other simple text value as `Text` — and
  `ConvertToPdfUa` does the same on a document already claiming PDF/A, which
  is what keeps a PDF/A + PDF/UA document conformant. Values are not
  type-checked yet; PDF/A-4 has no such rule (o6uu.6).

- **`doc.SyncMetadata(direction)` makes `/Info` and XMP agree.** The two
  drift whenever one is edited without the other, and PDF/A-1 reports the
  disagreement as an error. `'infoToXmp'` or `'xmpToInfo'` names the source;
  the sync is an exact mirror over the eight shared fields, deleting on the
  target what the source lacks. Both sides are read as raw text rather than
  through `GetMetadata()`, whose `Date` loses the offset, so dates convert
  `D:` ↔ ISO 8601 with precision and offset intact and a `D:…+00'00'` beside
  a `….000Z` of the same instant counts as agreement — which is what our own
  `SetMetadata(Date)` writes. Only differing fields are written and a no-op
  sync marks nothing modified, so a later `Sign()` stays an incremental
  append; `'infoToXmp'` edits the packet in place, keeping foreign schemas and
  title translations, and never creates `/Info` (o6uu.4).

- **Typed XMP reads.** `doc.GetXmpValue(namespaceUri, name)` returns any
  top-level XMP property as an `XmpValue` with `asText(lang?)`, `asDate()`,
  `asBool()`, `asInt()`, `asReal()`, `asUri()` and `asArray()`. It reaches
  what `GetXmp()`'s fifteen named fields never modelled — arrays, language
  alternatives chosen by RFC 4647 range, and `rdf:resource` URIs — over the
  data model `SetXmp` already edits. Every converter answers `undefined`
  rather than throwing, so a producer's malformed value costs that value and
  nothing else; `asDate()` keeps the ISO text beside the instant, since a JS
  `Date` drops the offset it was written in (o6uu.4).

- **Shapes and text markup with no appearance now draw.** A `/Square`,
  `/Circle`, `/Line`, `/Polygon`, `/PolyLine`, `/Ink`, `/Caret`, `/Highlight`,
  `/Underline`, `/StrikeOut` or `/Squiggly` whose producer left the appearance
  to the viewer — legal, and common — rendered blank in `ToImage` and `ToSvg`
  and vanished from `FlattenAnnotations`. Eleven subtypes the FDF/XFDF import
  path already knew how to draw were simply absent from the no-`/AP` fallback,
  which reached only sticky notes, file attachments, stamps and FreeText. They
  are now drawn from the **same builder** that path uses, so a document that
  arrives with appearances and one that does not provably cannot be drawn two
  ways; cloud borders (`/BE /S /C`) come with them, which closes the half of
  that feature a render could not previously reach. Nothing is written to the
  file: the appearance is built on the fly and the annotation still carries no
  `/AP` afterwards, so a document is byte-identical after a render and a later
  `Sign()` is still an incremental append. An `/AP` that is present but
  unusable is still respected rather than redrawn. **Note this changes what
  `FlattenAnnotations` bakes** — an annotation that had nothing to bake may now
  have something, and the returned count rises accordingly. (kapw)

- **Rich-text form fields draw their styling.** A text field with the RichText
  flag (`/Ff` bit 26) carries its markup in `/RV`, which was transported
  faithfully by the FDF/XFDF layer and then ignored: the generated appearance
  was built from the plain `/V`, so a styled field flattened unstyled. It now
  draws the markup — `<b>`, `<i>`, `<span style="…">` and `<br>` over the
  field's `/DA`: size, weight, style, family, colour, per-paragraph alignment
  including justify, underline and line-through — through the same engine a
  FreeText's `/RC` goes through, so the two cannot disagree about what `<b>`
  means. The `/DA` seeds the base style, so the base face and colour are the
  ones the plain value would have drawn in and emphasis picks that family's
  bold or italic sibling; `/DA` size 0 draws at 12pt, shrink-to-fit having no
  meaning once runs carry their own sizes. Fonts stay the Standard 14, as for
  every other field appearance — an embedded `/DR` face is not referenced,
  which keeps a field's base face the same whether or not rich text is on. A
  **password** field never draws rich text, because its value must never reach
  a content stream where flattening would bake it in permanently, and a
  **comb** field never does either, its per-character cells being unable to
  express styled runs; both draw exactly what they drew before. Markup that
  will not parse, or holds no text, falls back to the plain `/V`. (v0tz.5)

- **Cloud borders draw as clouds.** A `/Square` or `/Polygon` carrying
  `/BE /S /C` — what review markup looks like in Acrobat, and what the cloud
  tool writes — regenerated to a plain rectangle or a straight-sided polygon,
  so a document full of review clouds flattened to boxes. Its edges are now
  outward Bézier scallops sized by the intensity `/I`: one cubic per scallop,
  `round(len / 2h)` of them per edge at a bulge height of 4.5pt per unit of
  intensity, each at most a semicircle so a short edge gets a bulge rather
  than a spike. A square's boundary is derived from `/Rect`, so it is inset by
  the bulge and the scallops reach exactly where the straight border would
  have been; a polygon's is stated by `/Vertices`, so the scallops bulge out
  of where the document put them and the room comes from its own `/Rect`. The
  winding is measured from the signed area rather than assumed, since
  `/Vertices` may run either way and an inward bulge renders perfectly well as
  the wrong picture. A uniform approximation rather than a viewer-exact
  screen — 32000-1 12.5.4 names the effect and prescribes no drawing, the
  posture the `/LE` line endings already take. An absent `/BE`, a solid
  `/BE /S /S` and `/I 0` each draw the straight border byte for byte as
  before; `/Circle` is unchanged. (v0tz.4)

- **Styled FreeText comments keep their styling.** A FreeText's rich text
  (`/RC`) was never drawn: a styled comment imported from XFDF or FDF got an
  appearance of its plain `/Contents` and flattened unstyled, and one arriving
  with no appearance at all drew nothing. Both now draw the markup — `<b>`,
  `<i>`, `<span style="…">` and `<br>` over the `/DS` default style and the
  `/DA` font: size, weight, style, family (Helvetica, Times or Courier, the
  first name recognised in a list), colour, per-paragraph alignment including
  justify, underline and line-through — through the same line-breaking engine
  the rest of the library lays text out with, so a larger run makes its line
  taller. Markup that will not parse, or holds no text, falls back to plain
  `/Contents`, which is drawn byte for byte as before. Backgrounds, margins,
  super/subscript and nested block layout are not rendered; rich-text form
  fields are tracked separately. (v0tz.3)

- **Rubber stamps with no appearance now draw.** A `/Stamp` whose producer
  left the appearance to the viewer rendered blank in `ToImage` and `ToSvg`
  and vanished from `FlattenAnnotations`. It is now drawn as a caption box in
  its `/C` colour, red by default: its `/Name` — the 14 standard names
  spelled the way a stamp reads, `NotApproved` as NOT APPROVED — else the
  first line of its `/Contents`, else DRAFT, the default name the
  specification gives a stamp. It is a legible caption, not the standard
  rubber-stamp artwork, which is not ours to bundle. Like the sticky-note icons
  it is drawn when the page is rendered and never written into the file, and a
  present `/AP` is always respected. (v0tz.2)

- **Sticky notes and file attachments with no appearance now draw.** A
  `/Text` note or `/FileAttachment` whose producer left the appearance to the
  viewer — legal, and common in reviewed documents — rendered blank in
  `ToImage` and `ToSvg` and vanished from `FlattenAnnotations`, and that
  included notes made with [`AddTextNote`](README.md#choose-a-sticky-note-icon-and-window). They now get
  the icon their `/Name` asks for, in their `/C` colour (yellow for a note
  that states none), squared and centred in the `/Rect`; an unknown name
  draws the default, as a viewer does. The icon is built when the page is
  drawn and never written into the document, so an unflattened file is
  unchanged and a viewer with its own icons keeps showing them; flattening
  bakes it in, as it must. An `/AP` that is present is always respected, even
  an unusable one. The artwork is the library's own rather than any viewer's.
  (v0tz.1)

- **Structural validation and repair.** `doc.Validate()` checks the page tree
  a healthy or salvaged document carries — the catalog resolves, every node is
  reached once, `/Count` agrees with the pages under each node, every
  `/Parent` is the node listing it, every page has a `/MediaBox` somewhere
  above it — and returns the same `ValidationReport` as `ValidatePdfA`. It
  reads the raw object graph rather than `doc.Pages`, and never throws on a
  broken structure. Two things are deliberately not failures: back-references
  (`/Parent`, `/P`, `/Prev`) are required by the format rather than cycles,
  and a reference to a missing object is null by ISO 32000-1 7.3.10, so it
  surfaces only through a `/Count` that then disagrees. `doc.Repair()` fixes
  what `Validate()` reports in place, keeping the tree's shape, so a document
  salvaged from a truncated file writes the pages it has rather than the
  `/Count` it claimed. On a sound document it returns `[]` and touches
  nothing, not even the modified flag, so a following signature still appends
  to the original bytes. It passes every vendored real-world PDF and every
  clean fixture builder in the suite. (dmin.4)

- **Empty signature fields, so a document can be prepared to be signed.**
  `doc.Form.AddSignatureField(init)` and `page.AddSignatureField(init)` create
  a `/FT /Sig` field with a widget and no `/V`: a place for a signature that
  someone else fills later, which is how approval workflows hand a document
  round. `doc.Sign` and `doc.Certify` with `fieldName` set to that field's
  full name now FILL it instead of adding a second field under the same name —
  which is what they did before, leaving the prepared box empty beside an
  invisible signature. Filling works on both write paths, so a prepared file
  that has been saved and reopened, or already carries a signature, is signed
  as an incremental append that keeps earlier signatures valid. A name that
  belongs to a field that is already signed, or is not a signature field, is
  refused, and so is an `opts.appearance` placed anywhere but the prepared
  widget, rather than silently redrawing the box elsewhere. The field draws as
  an empty box — a thin grey border unless a border or background colour is
  given — and sets `/SigFlags` SignaturesExist without disturbing bits already
  there; AppendOnly is left to signing, since an empty field is not a
  signature. Every argument and the whole field path are validated before
  anything is allocated, so a rejected call leaves the document
  byte-identical. `Field.Value` on a signature field still throws: filling one
  IS signing it. `doc.Signatures` now also reports signature fields nested
  under a dotted name, by full name; it read top-level fields only, and that
  shape is now one call away. (puep.1)

- **Seed values on signature fields, written and read back typed.**
  `AddSignatureField({ seedValue })` records what a signature in the field
  should look like — `filter`, `subFilter`, `digestMethod`, `v`, `reasons`,
  `legalAttestation`, `appearanceFilter`, `addRevInfo`, `lockDocument`,
  `mdp` and `timestamp` — and `doc.Signatures[i].seedValue` reads a field's
  `/SV` back, from our own files or anyone else's. `required` names the entries
  that BIND rather than advise, written as the `/Ff` bits; the distinction is
  what the whole feature turns on, so it is part of the API rather than
  implied. `mdp` and `timestamp` have no place in it: `/MDP` has no `/Ff` bit
  and always binds, and a timestamp's requirement flag lives in its own
  dictionary. The signature type is spelled as a word — `'approval'` or a
  DocMDP level — because implementations disagree about `/MDP /P 0`: Adobe and
  pyHanko read it as an ordinary approval signature, PDFBox's documentation as
  an author signature, and we follow the two that agree. The flag bits are
  transcribed from PDFBox and pyHanko rather than recalled, and each is pinned
  to its value alone, since a transposed pair round-trips perfectly. Writing is
  strict — a `required` entry the seed value does not state, an unknown digest
  method or a malformed value is refused before anything is allocated —
  and reading is lenient: a wrong-typed entry reads as absent, and a
  `/DigestMethod` written as strings, as pyHanko writes it, is accepted. `/SV`
  is written as an indirect object, as the specification requires. Signing
  honours it, and the certificate seed value (`/Cert`) is modelled too — see
  the entries that follow. (puep.2)

- **Signing a prepared field honours its seed value.** `Sign` and `Certify`
  filling a field that carries `/SV` now check every REQUIRED entry and refuse
  with the new `SeedValueError`, whose `entry` names the one at fault, before
  anything is written — signing around a constraint the document states is
  worse than declining. A field requiring SHA-384 refuses a signer that states
  SHA-256 and signs with SHA-384 when the signer states nothing; SHA-1 is
  never substituted. A required subfilter must be the first one we support, a
  required reason must be one listed (and `[]` or `['.']` forbids giving one),
  and a required named appearance or Adobe-style revocation info — neither of
  which this library produces — is refused. `/MDP` always binds: `Sign` on a
  field meant for a certification is refused rather than silently turned into
  one, `Certify` on an approval field likewise, and `Certify` takes the
  field's DocMDP level when the caller states none. A required `/LockDocument`
  sets or checks a certification's level, and (since puep.7) an
  approval signature's `/Lock /P` too. Advisory
  entries never refuse, and supply the digest, subfilter and level the caller
  left open. A required timestamp with no caller TSA is fetched from the
  field's `/TimeStamp` URL through the new `httpTimestampProvider` — only over
  http(s), never for a merely suggested URL, and with a timeout and a response
  cap, because that URL is chosen by the document. `/LegalAttestation` is met
  vacuously, as this signer attests nothing, and `/Cert` is not evaluated: the
  caller supplies the credentials. The rules follow pyHanko's seed-value
  enforcement. Signing a field with no seed value, or a new field, is
  unchanged. (puep.3)

- **Field locks: a signature can freeze named form fields, and verification
  reports when one changes.** `AddSignatureField({ lock })` writes a `/Lock`
  — every field, the listed ones, or all but the listed ones, a listed name
  also covering the subtree beneath it — and signing that field carries it into
  the signature's `/Reference` as a FieldMDP transform, beside the DocMDP one
  a certification already writes; a `/Lock` written by another tool is honoured
  the same way. `VerifySignatures` then reports `fieldMDP` — `violated`, with
  the names in `lockedFieldsChanged`, when a locked field's dictionary or one
  of its widgets changed, or the field was added or removed, in a revision
  after that signature — the way it already reports a DocMDP violation. The
  verdict reads the lock the SIGNATURE carries, so a `/Lock` rewritten after
  signing cannot unfreeze anything. Filling a still-unsigned signature field is
  exempt, so locking every field does not turn the next signer's signature into
  a violation; changing a field that is already signed is not exempt. The
  shapes and the matching rule — a prefix such as `ab` is not covered by `a` —
  follow pyHanko. A lock's level, PDF 2.0's `/Lock /P`, is covered below. (puep.4)

- **`AddDocumentTimestamp` fills a [prepared signature field](README.md#prepare-a-timestamp-field).** Given a
  `fieldName` naming an empty signature field — one made with
  `AddSignatureField` or by another tool — the document timestamp now goes
  into that field instead of a new invisible `Timestamp<n>` beside it, which
  left the prepared box empty; like `Sign`, it refuses a field that is already
  signed or is not a signature field, before anything is written. A field
  prepared with a seed value or a lock is refused too: those constrain a
  SIGNATURE, and a document timestamp — with no signer, no `/Reference` and
  always the `ETSI.RFC3161` subfilter — can honour neither, so filling it
  would ignore what the document states. With no `fieldName`, or a new one,
  nothing changes. (puep.5)

- **The certificate seed value (`/Cert`) is written and read back typed.**
  `seedValue.cert` records which certificate a signer should use — the
  allowed certificates, the issuers it must chain to, subject DN attributes
  such as `{ CN, O }`, key-usage profiles, and a URL where one can be
  obtained — with its own `required` set, written as the `/Cert /Ff` bits
  transcribed from pyHanko and pinned one at a time. A key-usage profile is
  typed as the usages a certificate must have and must not have, and is
  written as Table 235's nine-character `1`/`0`/`X` string in RFC 5280 bit
  order, so no caller hand-builds `'1X0XXXXXX'`. Certificates stay raw DER
  byte strings. Writing is strict — a `required` entry that is not set, a
  usage both required and forbidden, an empty certificate — and refused before
  anything is allocated; a foreign `/Cert` reads leniently. `/OID` is not
  modelled, because the specification does not say how an OID is encoded in
  its byte string and pyHanko does not support it either. The certificate
  constraint is recorded, not enforced when signing: the caller supplies the
  credentials directly. (puep.6)

- **An approval signature can lock the document: PDF 2.0's `/Lock /P`.** A
  `lock` may now carry `permissions` — `'no-changes'`, `'form-fill'` or
  `'form-fill-and-annotate'` — and an APPROVAL signature in that field then
  imposes that DocMDP level on the whole document, as only a certification
  could before. A lock that exists only for its level lists no fields
  (`{ action: 'include', fields: [], permissions }`, pyHanko's shape). Signing
  carries the level into the FieldMDP transform as well, which pyHanko does to
  match Acrobat. `VerifySignatures` now gives such a signature a real `docMDP`
  verdict instead of `n/a`, through the same classifier a certification uses:
  a later form fill passes at level 2 and fails at level 1. The level is read
  from what the signature carries, else from the field's `/Lock /P` as it was
  when signed — never from the current field, so a lock added or loosened
  afterwards changes nothing; pyHanko reads the current field, and this is the
  one place the two differ. `Sign` on a field whose seed value REQUIRES
  `/LockDocument true` is now honoured rather than refused, writing `/Lock /P
  1` into the field if it has none; an advisory `/LockDocument` imposes
  nothing, where pyHanko would apply it. A required lock the field's own
  `/Lock /P` contradicts is refused, and `Certify` on a field whose lock sets a
  level takes the stricter of that level and its own. (puep.7)

- **`LoadLimits`, a resource policy for opening files you did not write, and
  `ResourceLimitError`** — the vocabulary only: **nothing is enforced yet**, so
  no existing call changes behaviour. `Document.Open(buf, { limits })` accepts
  an immutable policy of sixteen bounds (input bytes, object count, `/Prev`
  chain length, nesting depth, decoded stream size, expansion ratio, image and
  canvas pixels, content tokens, …) and reads it back as `doc.loadLimits`.
  Defaults are bounded, and opting out is explicit: `LoadLimits.unlimited()` for
  trusted input, or `LoadLimits.defaults.with({ maxFileBytes: null })` to
  disable one bound alone. `with` rejects an unknown field name rather than
  ignoring it, because a typo that silently fails to lift a limit is the failure
  this exists to prevent. `ResourceLimitError` is deliberately a sibling of
  `PdfParseError`, not a subclass, so "too big" never triggers the recovery
  ladder meant for "broken", and it names the field it refused. The default
  expansion ratio is 2,000:1, not 1,000:1 — measured, zlib reaches 1028:1 on a
  run of zeros, so the round number would refuse a legitimate stream. The parse,
  filter and render boundaries start enforcing in follow-up releases. (ibzo.1)

- **`ValidatePdfUa(2)` now answers ISO 14289-2 8.10.3.5-1** — a graphic forming
  part of a signature's appearance needs alternative text. A signature widget
  (`/FT /Sig`) whose `/AP /N` paints an image, a shading or a path, and whose
  enclosing structure element chain carries no `/Alt`, reports. The `/Alt` may
  be **inherited** from any ancestor, which is deliberately not the same lookup
  as the private-use rule's — that one reads the element directly. Text alone in
  an appearance is not a graphic, so an ordinary typed-name signature field does
  not report. This completes clauses 8.9 and 8.10 at 26 rules, and PDF/UA-2
  validation at all 91 rules of the reference profile.

  **Note this one rule is an APPROXIMATION rather than a transcription**, and
  the source says so. The reference validator states it over a grouped
  *content-item* model — each graphic item carrying its own structure parent and
  inherited attributes — which this library does not have; the question is
  therefore asked once per signature annotation rather than once per content
  item. The two differ only when a single signature appearance is internally
  tagged with marked content pointing at different structure elements carrying
  different `/Alt` values, which no real signature appearance does. Every other
  PDF/UA rule in this library is a faithful transcription. (`q7hc.4.6`)

### Changed

- **BREAKING — [Text redaction](README.md#redact-matching-text) counts only matches with glyph rectangles.**
  A lookahead or an inferred separator could make `RedactText` report
  success and clear metadata without covering any text. Both page and
  document methods now skip these matches. `MarkRedactText` skips them
  too, avoiding an empty-quad error. For the former count, sum
  `page.Search(find, { includeHidden: true }).length` across the target
  pages with the same region, case and word options. (g0rl)

- **BREAKING — Ordinary saves preserve reopened signed PDFs.** `Save()`,
  `SaveAsync()` and file output now retain the signed bytes and append edits.
  Choose `incremental: false` to rewrite a reopened signed file, including
  when changing its encryption or layout. Applied redactions require a
  standalone save so removed content stays out of the file’s history.
  See [save selection and certification checks](README.md#save-a-reopened-signed-pdf).
  (cqzf.2)

- **Explicit incremental saves preserve an untouched signed revision byte-for-byte.**
  Reopening and incrementally saving a signed or append-only PDF used to add an
  empty revision. A signature that covered the whole file now keeps that coverage,
  including when a nested signature field supplies the byte range without
  `/SigFlags`. See the [regression tests](docs/superpowers/notes/2026-12-16-signed-saves-and-file-output.md).
  (cqzf.1)

- **BREAKING: `ReplaceFontRefusal`'s `'pattern'` narrows, and a `refused` entry gains `part`.** A tiling pattern is now rewritten rather than reported, so `'pattern'` no longer means "a pattern draws in the old font": it now means only a pattern that states no `/Resources` and is painted under several resource dictionaries, which may give its font names different meanings, so no single rewrite is right for all of them. `'type3-glyph'` now means only a Type 3 font with no `/Resources` of its own. A refusal reached through a pattern or a Type 3 font carries `part: 'pattern'` or `part: 'type3-glyph'` beside its `reason`, which may be `'vertical'` or `'shared-form'` like any other. (aspose-pdf-foss-for-ts-g0ky.8)
- **BREAKING: `EmbedFontsReport` records: `object` is optional, `pages` is new, and the `'composite'` skip reason is gone.** A font dictionary written directly in a resource dictionary has no object number, so its `EmbeddedFontRecord`/`EmbedFontSkip` carries `pages` — the 1-based pages declaring it — and no `object`; TypeScript code reading `object` as a `number` must now allow `undefined`. A composite font is embedded or declined with the ordinary reasons, so `EmbedFontSkipReason` no longer includes `'composite'`, and an exhaustive `switch` over it must drop that case; it gains `'shared'`, for a composite font whose descendant another `Type0` font also names. (aspose-pdf-foss-for-ts-g0ky.7)

- **`ConvertXfaToAcroForm` writes each radio group the way Adobe does: the export values in `/Opt`, and the buttons' states named `0`, `1`, `2`.** An XFA `<exclGroup>` became a radio group whose button states were named after their export values (`Yes`, `No`). Adobe instead lists the exports in the field's `/Opt` and names the states by position -- on all 15 groups of DoD DD 3183, the one vendored form that has them, plain `Yes`/`No` groups included -- so converted groups now match that shape exactly, `/Opt` for `/Opt` and state for state. `field.Value` and `field.Options` still answer `Yes` and `No` (since 164g.39 they read `/Opt`), and FDF/XFDF exports carry the state name as the formats require; what changes is only the raw state names in the PDF, which matters to a tool reading them directly. (aspose-pdf-foss-for-ts-164g.37)

- **A qualified XFA form's final page is laid out on its `last` page area even when a break opened it.** `ConvertXfaToAcroForm` used to keep such a page on the page area the break named and add a blank `last` page after it, on the reasoning that a break-chosen page is the break's to name. Adobe Reader instead redoes it as the `last` page, with its content on it and no extra page (probe n8), so we now do the same; this also applies when the document's only page was chosen by the opening break. Documents with no `pagePosition="last"` page area are unaffected. (aspose-pdf-foss-for-ts-164g.22)

- **A text field straddling a page break inside a `tb` subform is split, not moved.** `ConvertXfaToAcroForm` moved such a field whole to the next page; Adobe Reader splits it between its lines (probe t47), so it now becomes one field with a widget on each page. A field the splitting rules decline still moves whole. (aspose-pdf-foss-for-ts-164g.13)

- **A flowed XFA subform that does not fit the rest of a page now starts on that page.** `ConvertXfaToAcroForm` used to move a `tb` subform with no stated height whole to the next page when it did not fit the room left. It now puts as many of its children as fit on the current page and continues on the next, which is what XFA 3.3 p. 290 describes ("putting the top of it into the current region"). Among the vendored forms only DoD DD 1494 has such a subform, so no other converted form moves. (aspose-pdf-foss-for-ts-164g.8)

- **An XFA container's `minW`/`minH` is no longer applied when its parent flows.** A subform, area or exclusion group inside a `tb` or `lr-tb` parent is laid out at its content size, its stated minimum ignored; `max*` still bounds it, and leaves and positioned parents keep the minimum as a floor. This reverses part of what 164g.7 shipped, which read XFA 3.3 p. 276 as "a floor everywhere". Adobe does otherwise: DoD DD 1155's `thirty` states `minH="8.89mm"` around 8.128mm of content inside an `lr-tb`, and Adobe starts the next line at 8.128mm. Applying the minimum puts four fields 2.16pt low and page 1 1.8pt past its content area. pdf.js agrees with Adobe. No other vendored oracle moved. In a `tb` parent the rule rests on pdf.js's reading and unit cases alone, since no vendored container's minimum binds there. (aspose-pdf-foss-for-ts-bkdi)

- **An XFA table cell wider than its column now takes the column's width.** XFA 3.3 p. 329 makes a stated column width the cell's box ("the visible representation of the object may extend beyond the allotted region"); the converter used to refuse such a cell and every field after it in the table, which left OPM Form 1644's provider table without widgets. A field, a positioned subform, a `tb` or a nested table is narrowed to the column; only a one-line `lr-tb`, whose layout would change with the width, is still refused. (164g.7)
- **A reflow no longer leaves dead text-positioning operators behind.** `ReplaceText({ adjust: 'reflow' })` and `RestyleText` with reflow position each moved word with a `Tm`, then restore the line matrix with another. They never removed what a `Tm` made pointless: a `Td`, an older `Tm` or a kern-only `TJ` with nothing drawn before it, or positioning just before `ET`. Every edit to the same paragraph therefore stacked another pair per moved line, measured at +11 `Tm` per reflow and 270 to 1,640 bytes over six edits. A content stream the reflow writes into now drops any contiguous run of such operators that a following `Tm` or `ET` overwrites. `TD`, which also sets the leading, is always kept. Six reflows in a row now stay at no more than two `Tm` per line, and every glyph lands exactly where the old output put it, checked by glyph position against output recorded before the change. The first reflow over a fresh paragraph is 40 to 56 bytes smaller as well. Streams a reflow does not write into, and `adjust: 'shiftRest'`/`'spaceWidth'`, are unchanged. (r9u0)

- **BREAKING: a hyphen inserted by hyphenation extracts as a soft hyphen (U+00AD) in a Standard-14 face.** `AddTextBlock`, Flow paragraphs, lists and table cells, `AddMarkdown` and `ReplaceText({ adjust: 'reflow', hyphenate })` used to draw a hyphenation break as `-`. A drawn `-` might be an author's compound hyphen, so a later reflow could never rejoin it, and even one reflow over hyphenated text stranded `extraor- dinary` mid-line. The break is now written as WinAnsi code `0xAD`, which Annex D defines as a second `/hyphen`, so the glyph and width are unchanged and the page renders pixel for pixel as before. It reads back as U+00AD, so `GetText`, `Search` and the exports return U+00AD at each break where they returned `-`, and a second reflow rejoins the word. A reflow in a document's own font writes its soft-hyphen code only where one decodes to U+00AD, has a defined glyph and has exactly the width of `-`; otherwise it keeps `-`. An embedded authoring font still draws `-`, since one of its glyphs has one Unicode meaning. Without `hyphenate` nothing changes. (rhud)

- **A cited link's mark goes to its note, and a tagged note's mark sits in a `/Link`.** A run that was both a URI link and a citation used to make its mark a second link to the same URI; the words keep the URI and the mark now links to the note. In a tagged flow the note's own mark is no longer the `/Note`'s direct content but a `/Link` child of it, and the citation mark gets its own `/Link` beside the citing text — so tagged output with notes changes even where nothing else did. `links: false` restores both. (v9j3.3.4)

- **`skipped` no longer names a note reference in a table cell.** Markdown's `footnote (table cell)` and DOCX's `w:footnoteReference (table cell)` and `w:endnoteReference (table cell)` are gone, because such a reference now renders. A caller filtering `skipped` on those names stops seeing them; `footnote (nested)` and `(in a note)` still report a reference inside a note. (v9j3.3.3)

- **A `FlowNote` may be cited more than once.** Citing the same note object from several runs used to throw `TypeError` ("may be referenced only once"). Now the first citation in reading order numbers the note and places it, and every later citation draws the same mark with no body of its own — so it reserves no room at the column foot, adds nothing to the endnotes and makes no second `/Note` in a tagged flow. This is GitHub's footnote model, which Markdown footnotes need, and code that never cited a note twice is unaffected. (v9j3.3.1)

- **`ReplaceText` re-encodes text in Type0 fonts where it can, and `doc.ReplaceText` is all-or-nothing.** Writing into a Type0 (composite) font always threw; a font under `/Identity-H` or `/Identity-V` now takes any character its `/ToUnicode` maps to a glyph the program holds, so a subset can be rewritten with the letters it already contains. `doc.ReplaceText` now plans every page before changing any, so an error on page 3 leaves pages 1 and 2 as they were, where before they were already rewritten. The count it returns is the number of occurrences found. (u3l5.2)

- **`ReplaceText` drops the kerning between glyphs it replaced.** When a match spans several elements of one `TJ` array, a kerning number between two of those elements adjusted the spacing of glyphs that no longer exist, and it stayed behind after the replacement: `[(Hel) -50 (lo)] TJ` became `[(World) -50 ()] TJ`. Such a number is now removed. It is removed only when every string between the match's first and last element is wholly part of the match, because layout orders text by position and a `TJ` can draw it out of order — a kerning number that positions text outside the match is always kept. Kerns before and after a match, and every line and text-matrix operator, are untouched. (u3l5.1)

- **`ReplaceText` removes a `Tj` it emptied.** When a match spans several show operators, the replacement goes into the operator where the match starts and the others only lose their matched text; one that lost everything used to stay behind as `() Tj`. A `Tj` emptied this way draws nothing and moves nothing, so it is now removed. A `TJ` is kept even when emptied, since its kerning numbers still move the pen, and so are `'` and `"`, which move to the next line. A `Tj` that was already empty before the replace is left alone. (u3l5.1)

- **`ReplaceText` can delete text set in a Type0 font.** An empty replacement used to throw `UnsupportedFeatureError` for a Type0 (composite) font, because the font cannot re-encode text and the empty string was encoded like any other. Deleting matched text writes no characters, so it now succeeds: the matched codes are cut whole, in any font. Writing text into a Type0 glyph still throws, before anything changes. (u3l5.1)

- **`Ask` and `GenerateAltText` tighten three edges.** `Ask` returning `found: false` now cites no pages, whatever the model listed — an answer that was not found has no source. A question so long that not even the best passage fits beside it within `maxInputChars` is now a `RangeError` before any request, where it used to send a request over the budget anyway. `GenerateAltText` on an untagged document with no picture to describe leaves the document untagged instead of auto-tagging every page for nothing; it also renders a page once for all of its picture-less figures (vector charts, barcodes), where a page holding several was rendered once per figure. A tagged figure judged decorative, or whose request failed, is still asked about on the next run, by design: nothing is written for it, so nothing records that it was asked. (u0ec)

- **A bad `pdfaProperty:category` is reported as `XmpExtensionField`.**
  `ValidatePdfA` reported a category other than `internal`/`external` under
  `XmpExtensionValueType`, the rule for a value type no schema declares. It is
  a malformed field, so it now reports under `XmpExtensionField`, beside the
  schema's other field-shape faults; a caller filtering on the old rule id
  for this case must switch (o6uu.11).

- **`AddStamp({ name })` captions a standard name the way a stamp reads.**
  `AddStamp({ name: 'NotApproved' })` drew the text `NotApproved`; it now
  draws NOT APPROVED, and each of the 14 standard names in ISO 32000-1
  12.5.6.12 is spelled out in capitals the same way. Any other name, and every
  `AddStamp({ text })`, is drawn exactly as given, as before. The change makes
  a stamp this library creates read the same as the one it now draws for a
  stamp that has no appearance. (v0tz.2)

- **`ValidatePdfUa()` now checks PDF/UA identification at part 1**, not only at
  part 2. `ConvertToPdfUa()` has written `pdfuaid:part 1` since it existed and
  nothing verified it; veraPDF's PDF/UA-1 profile carries clause 5 exactly as
  the PDF/UA-2 one does, so this was a gap rather than a difference between the
  parts. **A document that is otherwise UA-1 conformant but carries no
  `pdfuaid` will now report** — which is the point of the change. Note the two
  clauses are *not* the same rule: part 1 wants `pdfuaid:part 1` and states no
  `rev` requirement at all, since PDF/UA-1 carries `amd` and `corr` where
  PDF/UA-2 carries `rev`. Requiring a rev at part 1 would report on every
  conformant UA-1 file, including the ones this library writes. (`q7hc.4.5`)

- **BREAKING (report severity): PDF/UA identification is now a WARNING rather
  than an error**, at part 2 as well as part 1. Every rule of clause 5 is
  tagged `minor` in the reference profile at both parts, and this library maps
  that to a warning — the same treatment tab order already gets. The practical
  effect is that `ValidatePdfUa(2).Passed` can now be `true` for a document
  whose only defect is missing or wrong identification, where it was `false`
  before; the finding still appears in `Issues` and in `Warnings`. This is what
  keeps an authored tagged document passing `ValidatePdfUa` outright, since
  authoring deliberately writes no `pdfuaid` — making a conformance claim on
  the author's behalf is not the library's business. Callers who want
  identification treated as fatal should test for the `PdfuaIdentification`
  rule id directly rather than reading `Passed`. (`q7hc.4.5`)

- **PDF/A level `a` validation does not report missing PDF/UA
  identification.** ISO 19005 level `a` requires PDF/UA-1 *tagging*; it does
  not require the document to carry a PDF/UA *conformance claim*, which is what
  `pdfuaid:part` is. A PDF/A file identifies itself through `pdfaid:part`.
  Without this exclusion the previous entry would have reported on essentially
  every conformant level-`a` document. (`q7hc.4.5`)

### Added

- **A GoTo action now carries a structure destination (`/SD`) in a tagged
  document** — `page.AddLink({ action: { type: 'goto', … } })` and everything
  built on it, including a table of contents. `/SD` is written **beside** the
  existing `/D`, never in place of it: a PDF 1.7 viewer reads `/D` and navigates
  exactly as before, while a PDF 2.0 viewer reads `/SD`, so there is no
  compatibility cost. It is written only when the document is tagged and a
  structure element resolves for the target page — the first such element in
  tree order — so an **untagged document is byte-identical**. Note outline
  items, `/OpenAction` and named destinations are deliberately unchanged and
  still report under 8.8-1: their destination is tested directly, so satisfying
  the rule there would mean a destination older viewers cannot resolve, and
  trading navigation for a conformance line is the caller's decision rather
  than the library's default. (`q7hc.4.4`)

- **`ValidatePdfUa(2)` now answers ISO 14289-2 clauses 8.7, 8.8 and 8.14.1** —
  optional content, intra-document destinations and embedded files. Five rules:
  every optional-content configuration dictionary needs a non-empty `/Name`, and
  none may carry `/AS` (8.7-1,2); every destination whose target is inside the
  document must be a *structure* destination, both standalone and inside a GoTo
  action (8.8-1,2); and every file specification in the `/EmbeddedFiles` name
  tree needs a `/Desc` (8.14.1-1). **Note two asymmetries that are easy to get
  backwards.** The `/Name` rule fires only when the catalog's `/OCProperties`
  carries a `/Configs` array — a document with only a default configuration is
  exempt entirely — while the `/AS` prohibition is ungated and examines the
  default too. And a standalone destination qualifies as a structure
  destination when its first array element is a structure element, whereas a
  GoTo *action* qualifies only through `/SD`: a structure-destination array in
  its `/D` does **not** satisfy the rule. Note also that 8.7-2 prohibits
  automatic optional-content usage application outright, since `/AS` is what
  makes a `/Usage` entry do anything. Nothing here is converted; all five land
  in `unresolved`. (`q7hc.4.4`)

- **`ValidatePdfUa(2)` now answers ISO 14289-2 clauses 8.4.3, 8.4.4 and 8.6** —
  private-use characters and natural language. Six rules: real content mapping
  to a Unicode private-use code point needs an `/ActualText` or `/Alt` to say
  what it means, and neither of those strings may itself contain one
  (8.4.3-1..3); the catalog must state `/Lang`, and every `/Lang` — the
  catalog's, a structure element's, or a marked-content property list's — must
  be a valid language identifier (8.4.4-1,2); and no human-readable text string
  may use the private-use area (8.6-1). **Note three things a reader would
  otherwise get wrong.** The private-use area is *three* ranges
  (U+E000–F8FF, U+F0000–FFFFD, U+100000–10FFFD), both supplementary bounds
  ending at `FFFD` because the last two code points of each plane are
  noncharacters. 8.4.4-1 tests only that `/Lang` is *present*: an empty value is
  caught by the syntax rule instead, so the two together give the answer neither
  gives alone. And an `/Alt` excuses a private-use glyph only on that glyph's
  *own* structure element or an enclosing marked-content sequence — not on an
  ancestor element, which is the opposite of the intuitive reading. 8.6-1 checks
  a curated set of entries this library models as human-readable (document
  metadata, outline titles, annotation and field text, structure `/Alt`,
  `/ActualText`, `/E` and `/T`, and attachment descriptions) rather than every
  string in the file, which would report on binary values such as `/ID` and
  encryption or signature data. (`q7hc.4.4`)

- **`GlyphEvent.mcProps` reports the marked-content string attributes in scope**
  — the `/ActualText`, `/Alt` and `/Lang` inherited from the innermost `BDC`
  that states each, including one carried on a form the page draws. It is
  **absent unless some BDC in scope states one**, which is `GlyphEvent.color`'s
  rule and keeps every existing consumer byte-identical. It rides on the glyph
  rather than on the marked-content event because that event fires only when an
  `/MCID` resolves, while a `BDC` may carry `/ActualText` with no `/MCID` at
  all — and ISO 14289-2 8.4.3-1 reads exactly that case when deciding whether a
  private-use code point has been given a meaning. (`q7hc.4.4`)

- **`ValidatePdfUa(2)` now answers ISO 14289-2 clause 8.4.5** — the five glyph
  rules, which complete the clause at fifteen. An embedded font must define
  every glyph the document shows (8.4.5.5.1-2), the width in the font dictionary
  and the width in the font program must agree within one unit of 1/1000 em
  (8.4.5.6-1), every code shown must map to a Unicode value and that value must
  not contain U+0000, U+FEFF or U+FFFE (8.4.5.8-1,2), and no text-showing
  operator may reference `.notdef` (8.4.5.9-1). **Findings are deduplicated per
  (font, code, render mode)**, matching the reference validator's own glyph
  cache: a page with five thousand `e`s in one font yields at most one finding
  rather than five thousand. Four of the five exempt render mode 3, the
  invisible OCR layer of a scanned page; `.notdef` deliberately does not, since
  a `.notdef` there still stands for text that is lost. (`q7hc.4.3`)

- **`ValidatePdfUa(2)` now answers ISO 14289-2 clause 8.4.5** — fonts and CMaps.
  Five more rules over composite fonts: a CMap outside ISO 32000-2 Table 116
  must be embedded, an embedded CMap's `/WMode` must match the one its stream
  dictionary states, a CMap may not reference one outside Table 116
  (8.4.5.4-1..3), an embedded `CIDFontType2` must state `/CIDToGIDMap`
  (8.4.5.3.2-1), and a CIDFont's `/CIDSystemInfo` must agree with its CMap's
  registry and ordering with a supplement no higher (8.4.5.3.1-1). **Note
  Table 116 is sixty-one names where this library bundles 195 predefined Adobe
  CMaps** — "do we have this CMap" and "does PDF 2.0 sanction it" are different
  questions, and answering the first would pass 134 CMaps the rule exists to
  report. `Identity-H` and `Identity-V` are exempt from the `/CIDSystemInfo`
  rule by name: they belong to no character collection, so there is nothing to
  agree with. (`q7hc.4.3`)

- **`ValidatePdfUa(2)` now answers ISO 14289-2 clause 8.4.5** — fonts. The first
  five rules: every rendered font embedded (8.4.5.5.1-1), and the four TrueType
  encoding rules (8.4.5.7-1..4) — a non-symbolic face needs a `(3,1)` or `(1,0)`
  cmap subtable and a `MacRomanEncoding` or `WinAnsiEncoding` base with
  Unicode-resolvable `/Differences`, a symbolic one needs a `(3,0)` or `(1,0)`
  subtable and must state no `/Encoding` at all. The embedding rule exempts
  Type 3 (its glyphs are content streams, so there is no program to embed),
  Type 0 (the rule falls on its descendant) and render mode 3, the invisible OCR
  layer of a scanned page. **Note PDF 2.0 grants the Standard 14 no exemption**,
  so a document drawing unembedded Helvetica now reports — a true positive that
  `ConvertToPdfUa` deliberately does NOT fix, because embedding a face means
  choosing one and writing it into the file, which is authoring rather than
  remediation. Every rule here lands in `unresolved`. (`q7hc.4.3`)

- **`TextFont.dictWidth(key)` reports the width the font DICTIONARY states**, or
  `undefined` where it states none — a code for a simple font, a CID for a
  composite one. It is deliberately **not** `Glyph.width`, which falls through
  to the embedded font program when `/Widths` (or `/W`) has no entry for the
  key: that fallback is right for measuring text and fatal for asking whether
  the dictionary and the program AGREE, since comparing `Glyph.width` against
  the program compares the program's answer with itself. It mirrors the width
  lookup's first two branches and stops before the fallback, so the two cannot
  disagree about what the dictionary says. (`q7hc.4.3`)

- **`GlyphEvent.renderMode` reports the text rendering mode** (`/Tr`), the one
  text-state operator the content walk did not track. It is **absent for mode
  0**, the PDF initial value, which is `GlyphEvent.color`'s rule and keeps every
  existing consumer that compares an event byte-identical — read it as `?? 0`
  rather than testing presence. It exists because four of ISO 14289-2's five
  glyph rules exempt mode 3, invisible text, which is the OCR layer of every
  scanned PDF: without it those rules would fire on exactly the population they
  are written to excuse. Note the new field IS restored by `Q` while the five
  text-state values beside it (`Tc`, `Tw`, `Tz`, `TL`, `Ts`) are not, which is a
  pre-existing divergence from 32000-2 9.3.1 filed separately — scoping this one
  correctly matters because an OCR tool that wraps its invisible layer in
  `q` … `Q` would otherwise leave the mode stuck at 3 and silently exempt the
  visible text after it. (`q7hc.4.3`)

- **`ValidatePdfUa(2)` now answers ISO 14289-2 clauses 8.9 and 8.10** —
  annotations and forms. Twenty-five rules: the annotations that must be
  artifacts (Invisible, NoView without ToggleNoView, zero-size widgets,
  printer's marks), the ones that must describe themselves (`/Ink`, `/Screen`,
  `/3D`, `/RichMedia`, and a rubber stamp with neither `/Name` nor
  `/Contents`), enclosure (markup annotations in an `Annot`, field widgets in a
  `Form`, at most one widget per `Form`, a `/Popup` that must NOT be tagged),
  the subtypes PDF/UA-2 prohibits outright (`/Sound`, `/Movie`, `/TrapNet`),
  `/XFA`, tab order, and three textual-equivalence rules — `/Contents` against
  the enclosing element's `/Alt`, `/RC` against `/Contents`, and a text field's
  `/RV` against its `/V`. The last two reduce rich text the way the standard's
  reference validator does, by concatenating every text node, which is a new
  `{ verbatim: true }` mode on the existing reducer rather than a second one;
  the default is unchanged. Note what is NOT converted: every rule here lands in
  `unresolved`, because an absent `/Contents`, a missing label, a prohibited
  `/Sound` and an XFA packet are all authoring or destructive decisions — though
  `ConvertXfaToAcroForm()` converts the fields and removes `/XFA`, so running it
  first satisfies that rule for free. All part 2 only; part 1 is unchanged.
  (`q7hc.4.2`)

- **`ValidatePdfUa(2)` now answers ISO 14289-2 8.2.5**, the per-type structure
  requirements: a `TOCI` that identifies no target, the prohibited `H` and
  `Note` types, a footnote whose `/Ref` graph does not close in both
  directions, a link annotation outside a `Link`/`Reference` element or sharing
  one with a link that targets elsewhere, malformed `Ruby` and `Warichu`
  sequences, a labelled list with no numbering, an `LI` owning content
  directly, a misplaced `Caption`, MathML outside a `Formula`, and — the
  substantial half — table regularity and header connectivity. Tables are
  placed on a new occupancy grid that puts every cell where the document
  DECLARES it rather than where it fits, which is what makes an overlap or an
  overhanging span visible at all; header association follows ISO 32000-2
  14.8.5.7, including that an absent `/Scope` is filled in from the cell's
  position rather than treated as absent, and that a table whose every header
  states a scope is connected without a single cell being examined. Note two
  readings that are not the obvious ones: `ListNumbering` is INHERITED, so a
  nested list covered by an outer declaration does not report, while an absent
  `NoteType` reads as the default `None` and PASSES. Twenty rules, all part 2
  only — part 1 is unchanged. The twenty-first rule of the clause, a Figure's
  alternate text, was already reported at both parts and is not duplicated.
  (`q7hc.4.1`)

- **`StructElement.References`** reads an element's `/Ref` entry — the structure
  elements it points at, which is how a `TOCI` names its target and how a
  footnote and its citations reference one another. Deliberately not spelled
  `Refs`: `StructElement.Ref` already exists and is the element's own object
  reference, so the plural would be one letter from an unrelated thing.
  (`q7hc.4.1`)

- **PDF/UA-2 validation and remediation.** `doc.ValidatePdfUa(2)` and
  `doc.ConvertToPdfUa({ part: 2 })` target ISO 14289-2:2024, the PDF 2.0
  sibling of PDF/UA-1; both default to part 1, so every existing call is
  unchanged. Part 2 adds the `pdfuaid:part`/`pdfuaid:rev` identification, `/P`
  on every structure element, the catalog `/Metadata` stream, the namespace
  rules, and the requirement that the structure tree root hold a single
  `Document` element in the PDF 2.0 standard structure namespace — which
  conversion satisfies by wrapping existing top-level elements in one,
  preserving reading order. Note what part 2 does NOT require, because the
  obvious reading is wrong: an element that states no `/NS` is in the PDF 1.7
  namespace by default and is perfectly conformant, so a tree carried over from
  PDF/UA-1 needs no per-element change. Structure namespaces are also readable
  and writable directly — `element.Namespace`, `root.Namespaces`,
  `root.DeclareNamespace(uri)` and an `ns` option on `Append`, which is what
  lets a PDF 2.0 type such as `Aside` or `FENote` be authored at all
  (`q7hc.4`).

- **Structure elements can be moved and reordered.**
  `StructElement.MoveTo(parent, index?)` re-parents an element and its subtree
  — `parent` being another element or the tree root, `index` counting element
  children and defaulting to last — and `ReorderChildren(order)` permutes an
  element's children in place, leaving its own content items where they were.
  Reading order IS the tree's order, so this is what fixes a reading order
  `AutoTag` got wrong, which its geometric heuristic regularly does on a
  multi-column page with a full-width banner. Neither touches the
  `/ParentTree`: every MCID still resolves to the same element on the same page
  afterwards. Where an element relied on an inherited `/Pg`, the move
  materializes it first, so re-parenting across pages cannot silently re-point
  its marked content. A move into the element's own subtree, into a different
  structure tree, or at an out-of-range index is refused with a `RangeError`
  and writes nothing, as is a reorder whose argument is not exactly the
  element's children. Note the tree's order drives `GetText`,
  `StructElement.Nodes` and the `ToHtml('semantic')` / `ToMarkdown` / `ToDocx`
  / `ToEpub` exports; `GetStructuredText` is geometric and is unaffected by
  either (`q7hc.3`).

- **A structure element can be removed.** `StructElement.Remove()` detaches an
  element and its subtree, releases every `/ParentTree` slot its content items
  and `/OBJR` kids hold, and returns
  `{ elements, mcids, annotations, unreachable }`. **It does not delete ink:**
  the `BDC`/`EMC` pair around the content is removed while every operator
  between them survives, so the marked content stays on the page and becomes
  untagged — which `ValidatePdfUa` now reports as `UntaggedContent`, a true
  statement the caller can act on, where deleting the content would be a silent
  edit to the page. An annotation keeps its `/Annots` entry and loses only its
  `/StructParent`. Removing an already-detached element is a no-op returning
  zeroes (`q7hc.2`).

- **A structure element's type is writable.** `StructElement.SetType(type)`
  changes `/S` and rewrites the marked-content `BDC` tag behind that element's
  own content, returning `{ retagged, unreachable }`; `element.Type = 'H2'` is
  the same operation with the report discarded. Retyping is the commonest
  repair after supplying an `/Alt` — `AutoTag` is documented as a starting
  point a human refines, and until now an element it typed wrongly could not be
  corrected through the public API at all. The rewrite fails open: a `BDC` the
  content walk cannot address (inside a tiling pattern, a Type 3 `/CharProcs`
  or an annotation appearance) keeps its stale tag and is counted in
  `unreachable` rather than throwing, because the tag name is advisory — the
  `/MCID` is what binds content to the tree (`q7hc.1`).

- **`ConvertToPdfA('1b')` now drops a transparency group that provably does
  nothing.** ISO 19005-1 prohibits transparency and conversion cannot flatten
  it — correctly, since flattening means rasterizing the page and losing its
  text — so a page carrying `/Group /S /Transparency` was reported unresolved
  and left alone. But producers stamp that group on pages that use no
  transparency at all, where it cannot change the rendered result, so removing
  it costs nothing and is the difference between a document that converts and
  one that does not. The test is deliberately conservative and reads no
  content stream: every ExtGState in a resource dictionary counts whether or
  not any operator selects it, and a soft mask, a non-Normal blend mode, a
  constant alpha below 1, an image `/SMask` or `/Mask`, or a nested
  transparency group anywhere the page's resources reach — through form
  XObjects, patterns and Type 3 fonts alike — all keep the group. False means
  "transparency is ruled out", so the over-approximation is the safety
  property: a page that really uses transparency keeps its group and is still
  reported. Page groups only; `preserve: ['transparency']` declines the pass
  (`ixxw.5`).

- **A spot colour can now survive colour conversion instead of being
  flattened.** `ConvertColors` neutralises colour at the operator level, so
  `/Sep cs 1 scn` became `1 0 0 rg`: the page looked identical and the NAMED
  COLORANT was gone, which for a print workflow means the plate it would have
  been separated onto no longer exists. The new
  `preserveSpotColors` option rebuilds the SPACE instead — a Separation or
  DeviceN keeps its kind, its colorant names and its component count, and only
  the alternate space and tint transform move, so every content stream that
  selects it is untouched and a Separation image keeps its tint samples byte
  for byte. PDF has no way to compose a tint transform with an alternate-space
  conversion, so the composition is resampled into a type 0 sampled function:
  256 samples for one colorant, and one axis per colorant against a fixed
  total budget beyond that, so a four-colorant DeviceN samples coarsely rather
  than exploding. A linear tint lands on the sample points and round-trips
  exactly; a curved one is right to within a step or two per channel, and the
  report says which grid was used rather than implying exactness. The option
  is **off by default**, so every existing caller is byte-identical —
  `ConvertToGrayscale` means what it says, and a document asked to be grey
  should not still carry a spot colorant a RIP would ink. `ConvertToPdfA` sets
  it, where the point is conformance rather than colour reduction (`ixxw.4`).

### Changed

- **BREAKING: a structure type is now validated where it is written.**
  `StructTreeRoot.Append`, `StructElement.Append` and the new
  `StructElement.SetType` reject a type that is neither one of the 49 standard
  structure types nor mapped to one through the struct root's `/RoleMap`,
  throwing `RangeError`. Previously any name whatever was accepted and written
  to `/S`, and the document then failed `ValidatePdfUa`'s `StandardType` rule
  with nothing at the call site to say so — a tree that looks tagged and is not
  conformant. Map a deliberate custom type first with
  `RegisterRole(custom, standard)`, which is what it is for. The check runs
  before anything is allocated, so a rejected call leaves the document
  byte-identical (`q7hc.1`).

### Fixed

- **`ValidatePdfUa` called content tagged when its `/MCID` resolved to
  nothing.** `UntaggedContent` tested only whether a marked-content sequence
  carried an `/MCID`, so a `BDC` naming a `/ParentTree` slot that holds no
  element — a slot released by `StructElement.Remove`, or a mapping a
  third-party producer never wrote — read as perfectly tagged and no rule
  fired. It now requires the `/MCID` to resolve to a structure element, which
  is what "tagged" means. Measured: this moved no existing test, because every
  `/MCID` this library authors resolves; it is a fix for documents we did not
  write (`q7hc.2`).

- **An image's colour space did not count as device colour, so a CMYK picture
  passed PDF/A validation under an sRGB intent.** The page scan behind
  `ValidatePdfA` looked at colour OPERATORS and inline images only, so a page
  whose only colour is an image XObject reported no device colour at all —
  and ISO 19005-1 6.2.3.3 constrains the colour space, not the route by which
  content selects it. Two things followed, both silent: a DeviceCMYK payload
  validated clean under an RGB output intent, and a document whose only colour
  was a picture was never asked to carry an output intent in the first place.
  The scan now reads an image's `/ColorSpace` in all three shapes a document
  can write it — a direct device name, a name into the page's
  `/Resources /ColorSpace`, and an inline array, where only `/Indexed`
  delegates to its base since every other family is device-independent and
  permitted under any intent. Because `ConvertToPdfA`'s colour pass triggers
  on the same scan, a CMYK image is now converted as well as reported:
  DCTDecode payloads take the decode-and-re-encode route (both APP14
  transforms, plain CMYK and YCCK), coming out as 8-bit DeviceRGB with the
  stale `/Decode` gone, and the route each picture took is named in the
  conversion report. An `/ICCBased` image is deliberately left alone — it is
  device-independent and already conformant, so converting it would be a lossy
  re-encode buying nothing (`ixxw.3`).

### Added

- **`ConvertToPdfA` now normalises device colour to the output intent.** Since
  the validator started checking device colour against the intent's profile
  space, a combination the converter itself produces became non-conformant:
  it bolts an sRGB intent onto a document that has none, so a DeviceCMYK
  document came out of `ConvertToPdfA` failing its own post-conversion
  validation. A new pass runs the existing colour walk — page content, form
  XObjects, Type 3 glyph procedures, tiling patterns, inline images, image
  XObjects, shadings and annotation colour arrays — so the document's colour
  matches what its intent declares. It converts **only toward an RGB intent**,
  and that is a decision rather than a limitation: the rewrite there is the
  same pivot the renderer applies, so the rendered page is unchanged, which is
  what makes doing it automatically defensible. Under a caller-supplied CMYK
  or GRAY intent the content is left alone and reported unresolved, because
  converting would mean naive maximum-black ink with no destination profile —
  which `ConvertToPdfX` already refuses to do without an opt-in — or
  discarding colour outright. The trigger is DeviceCMYK in a page scan,
  matching exactly what the validator would report, so a document that needs
  nothing is not touched; `preserve: ['deviceColor']` declines the pass and
  takes the unresolved report instead, and a signed document is skipped rather
  than made to throw (`ixxw.2`).

### Fixed

- **An output intent whose ICC profile was written inline read as no output
  intent at all.** 32000-1 7.3.8 says every stream shall be indirect, so a
  `/DestOutputProfile` written directly into the intent dictionary is
  malformed — but this parser accepts it, as it accepts damage generally, and
  a document we did not write is exactly the population that leniency is for.
  The profile counter folded every inline profile onto a single sentinel and
  then reported the first indirect one it had seen, which was wrong in both
  directions: a lone inline profile set no such reference and fell through to
  "missing", so `ValidatePdfA` reported `OutputIntent` and
  `DeviceColorWithoutIntent` against a file whose intent is plainly there and
  skipped the transparency blending-space rule's precondition; and two
  DIFFERENT inline profiles shared the one sentinel, so a document naming two
  output conditions — which ISO 19005 prohibits — read as naming one and went
  unreported. Profiles are now counted by identity, an object number for a
  reference and the stream itself for an inline one, and the function answers
  with a marker rather than a reference, since no caller ever read it and
  answering with one for a reference and nothing for a stream is the asymmetry
  that produced the bug (`xu3j`).
- **`ValidatePdfA` passed DeviceCMYK content under an sRGB output intent.**
  ISO 19005-1 6.2.3.3 does not ask whether an output intent EXISTS, which is
  all the rule tested; it asks whether the intent's profile is a profile of the
  space the content uses. So a CMYK document carrying the sRGB intent almost
  every producer emits validated clean, and the conformance claim it then wrote
  into its own XMP was false — the single most likely way to ship a file a
  certified validator rejects. The intent's ICC profile is now parsed through
  `icc.ts` and its declared data colour space compared per device space:
  DeviceCMYK is permitted only under a CMYK profile, DeviceRGB only under an
  RGB one, and DeviceGray under either, which is what the standard says and
  what veraPDF enforces. Device colour is found by OPERATOR (`k`, `rg`, `g`)
  as well as by resource name, so a page that names no colour space at all is
  still checked. The space is read from the profile HEADER rather than from the
  stream dict's `/N`: both answer "how many components" and they agree in every
  real file, but `/N` is the producer's claim about the wrapper where the
  header is the profile's own statement, and `ICCBasedN` already reports the
  two disagreeing. A profile that will not parse is not checked at all and the
  rule falls back to its previous answer — the lenient-read posture this
  library takes for every embedded payload — so no document starts failing over
  damage the rule has no opinion about (`ixxw.1`).
- **A hidden run did not advance the pen when rendering, so the text after it
  overprinted.** Optional content is suppressed at one gate in the
  interpreter, and that gate skipped the whole show operator — while the text
  matrix is advanced *inside* the show. A text object mixing a hidden run with
  a visible one therefore drew the visible one where the hidden one began,
  piling the words on top of each other; a `TJ` array's kerning shifts were
  lost the same way. A show operator occupies its width whether or not anybody
  sees it (32000-1 9.4.4). The advance now sits outside the gate and only the
  ink, the paint-state sync and any text clip sit inside it — which is the
  shape the same function already used for the invisible render mode (`3 Tr`),
  and the rule extraction has held since `q1g2.3`, where the hidden flag
  suppresses the glyph event and never the advance. Bites any document that
  puts a watermark, a redaction overlay or a translation layer in the same
  text object as visible text (`q1g2.7`).
- **Text and vector extraction reported content no viewer shows.** The
  visibility resolver behind `doc.OptionalContent` was consumed only by the
  renderer (`q1g2.1`, `q1g2.2`), so `GetText`, `GetTextFragments`,
  `GetStructuredText`, `GetPaths`, `GetTables`, `Search` and every export
  built on them returned the words of a switched-off watermark, a "do not
  print" overlay or a disabled CAD layer — the same library's own `ToImage`
  having correctly left them out. All of those now answer "what does this page
  SHOW"; pass `{ includeHidden: true }` to ask what the file CONTAINS, which
  is what a forensic read or a redaction audit wants.

  The gate sits in the new `ocvisible.ts`, one owner for three walkers that
  must not disagree — the renderer's, `visitContent`'s and `GetPaths`'s own —
  because the nesting rule is exactly the sort that differs silently: a walker
  pushing only for `/OC` still hides the right ops on every single-level
  document. **The walker's default is to report EVERYTHING**, and that
  direction is the safety property rather than a conservative default:
  `RedactText`, `MarkRedactText`, `ReplaceText`, `page.InlineImages`,
  `MarkContent`, `page.Artifacts`, `AutoTag` and the structure validator go
  on acting on what the file holds, so redaction cannot quietly remove less
  than it was asked to, and the next consumer somebody adds inherits the safe
  default rather than the dangerous one. `Search` diverging from `RedactText`
  on one page is deliberate and asserted from both sides.

  Extraction also keeps the pen advancing across a hidden show operator, where
  the renderer skips it — a hidden run occupies its width, so suppressing the
  advance would misplace every visible glyph after it in the same text object,
  which is a wrong quad rather than an absent one. (`q1g2.3`)

- **A non-embedded symbol font drew Latin letters; it draws boxes now.**
  `normalizeFont` maps every unrecognised `/BaseFont` onto one of the
  Standard 14, defaulting to Helvetica, so a page whose font was
  `/Wingdings-Regular` rendered as ordinary text. The mechanism is worth
  stating because it is not obvious: a font with no `/Encoding` defaults to
  WinAnsi, so code 0x6C resolves to the text `l`, and the Helvetica substitute
  has an `l` to draw. The page looked fine and said something the document did
  not.

  Such a font now gets no substitute at all, so each glyph falls to the
  placeholder box the renderer already draws for anything unresolvable — a box
  says "this glyph is missing", which is the honest answer. The trigger is a
  conjunction, and deliberately narrow: the descriptor must set Symbolic and
  not Nonsymbolic, the name must not be a recognised Standard-14 one, no
  installed face may have matched, and the font must state neither `/Encoding`
  nor `/Differences`. That last clause is the load-bearing one — this library
  already records that the `/Flags` symbolic bit is widely wrong in the wild,
  so boxing on the flag alone would turn a mis-flagged *text* font into a page
  of boxes, which is worse than the defect. A producer that mis-sets the flag
  still says what its codes mean.

  `Symbol` and `ZapfDingbats` are untouched, being recognised names; so is a
  non-embedded `/Arial`. Registering a render folder that holds the real face
  (`RegisterRenderFontFolder`) resolves it properly and no box is drawn.
  (`lqcs.4`)

### Added

- **Flattening optional content down to one rendering.**
  `doc.FlattenLayers()` keeps only what the default configuration *shows* and
  then takes the vocabulary away: every marked-content span the configuration
  hides is deleted from the content stream it sits in, hidden XObject draws and
  hidden annotations go with them, every surviving `/OC` wrapper and `/OC` key
  is removed, and `/OCProperties` is deleted. The result is an ordinary PDF
  with no layers left to toggle that renders exactly as the configuration
  rendered. The deletion is the point: until now the only way to lose a layer
  was to *unreference* it, which leaves the ink in the file for anyone who
  looks — and which is what `ConvertToPdfA('1b')` did on its own, since
  ISO 19005-1 prohibits optional content and the converter simply dropped
  `/OCProperties`, making every hidden group unconditionally **visible**.
  Flattening first is what makes that conversion honest. It reaches all five
  nested content scopes as well as page content — form XObjects, tiling
  patterns, Type 3 glyph procedures, soft-mask groups and annotation appearance
  streams — because a section left standing in any one of them becomes visible
  the moment `/OCProperties` goes; each is pinned by its own fixture, and
  excluding any one of them was measured green until those existed. A page's
  `/Contents` array is treated as a single stream (32000-1 7.8.2), so a span
  opened in one member and closed in the next is handled whole. An `/OC`
  operand that is an inline dictionary — or a name no `/Properties` entry
  claims — is left exactly as written rather than guessed at, so its content
  survives and the returned report counts it as `unresolved`; the report also
  gives the pages changed, the spans deleted, the wrappers unwrapped and the
  XObjects and annotations removed. One-way, and refused for a signed document
  (`q1g2.6`).
- **Adopting a named optional-content configuration.**
  `/OCProperties /Configs` has always been readable — `GetConfig`, `AddConfig`,
  `RemoveConfig` — but nothing could *choose* one, so a document carrying a
  "Print" or "Review" preset rendered and extracted as `/D` said regardless.
  `oc.ApplyConfiguration(preset)` copies a preset's `/BaseState`, `/ON`,
  `/OFF`, `/Order`, `/Locked`, `/AS`, `/RBGroups`, `/Intent` and `/ListMode`
  into `/D` and leaves the preset in place to be chosen again;
  `oc.SaveConfiguration(name)` snapshots the current `/D` as a preset, which is
  how a caller keeps it, since applying overwrites `/D`. It is a write into
  `/D` rather than an in-memory selection on purpose: `/D` is this library's
  one notion of the current state — the one rendering, extraction, `ApplyUsage`
  and every export read — so a merely selected configuration would be a second
  answer to the same question. Applying **replaces** rather than merges, so a
  preset silent about a key leaves `/D` silent too; merged, the document would
  sit in a state that is neither configuration. A group's own `/Usage` is
  untouched, since that belongs to the group rather than to any configuration —
  applying a preset moves which statements are *applied*, never what a group
  *says* (`q1g2.5`).
- **Layer usage: what a group says about printing, and the `/AS` that makes it
  so.** A layer's `/Usage` dictionary records that it is a watermark not for
  print, or artwork for one zoom band, or a caption in German — and a
  configuration's `/AS` usage application dictionaries are what turn such a
  statement into a state. Neither was read, so "flatten a print copy and the
  do-not-print overlay goes away" could not be expressed at all.
  `config.ResolveForEvent('View' | 'Print' | 'Export', ctx?)` now reports every
  layer's state for an event without touching the document, and
  `config.ApplyUsage(...)` makes those states the configuration's own,
  returning just the layers that moved. `layer.Usage` reads the dictionary and
  `layer.SetUsage(...)` writes it **together with** the `/AS` entry that
  applies it — one without the other says nothing, which is why they are a
  single call. Several categories, and several entries, combine so that any one
  saying OFF wins; a group no matching `/AS` entry names keeps its configured
  state whatever its `/Usage` claims. `/Zoom` and `/Language` describe a viewer
  rather than a document, so they stay silent unless the caller supplies a
  magnification or a BCP 47 tag — being decided against an invented viewer is
  how a whole drawing comes to be switched off — and language matching is RFC
  4647, on whole subtags, so `de` covers `de-AT` and not `den`. `/User` is read
  and written but never evaluated: it names a person or organisation, and this
  library has no viewer identity to match one against. Since `ApplyUsage` moves
  the configuration's own state, every renderer, extractor and export honours
  the result with no further call (`q1g2.4`).
- **`AddRenderFont(bytes)` — a render substitution face supplied as bytes.**
  The companion to `RegisterRenderFontFolder` for a face that has no path to
  point at: one shipped as a bundled asset, unpacked from an archive, or
  fetched. WOFF, WOFF2, `.ttc`/`.otc`, `.dfont` and Type 1 are all accepted,
  and `{ faceIndex }` picks a face of a collection. It **throws** on bytes it
  cannot read, unlike `LoadFontByName`, which answers `undefined` — that one is
  a search, where a machine lacking a face is an ordinary outcome, while a
  caller handing explicit bytes named this font and wants to be told. Rendering
  only, on the same terms as the folder API: never reachable from
  `LoadFontByName`, never embedded in the document, and nothing about
  extraction or editing changes. (`lqcs.5`)

- **Render-time font substitution sources.** `RegisterRenderFontFolder(dir)`
  and `RegisterRenderSystemFonts()` hand the *renderer* font folders, so a font
  the document did not embed draws from an installed face instead of the
  bundled Standard-14 substitute — which for a non-embedded CJK font was a page
  of placeholder boxes, the commonest way an East Asian document reaches this
  library. `RegisterFontFolder` and `LoadFontByName` existed for *authoring*
  and stopped there; nothing reached the rasterizer.

  A face is chosen by `/BaseFont` first — the PostScript name (32000-1 9.6.2.1)
  ahead of the family, since MS Mincho states `MS-Mincho` — and then by how much
  of what the font can emit the face's `cmap` actually covers. `ulUnicodeRange`
  narrows the candidates for free, because `fontnames.ts` already read that
  `OS/2` slice for `usWeightClass`, and the real `cmap` decides: that field is
  the producer's claim about its own font and is routinely optimistic. No
  family-name table ships, so nothing unanchored does — for a composite font the
  wanted set is its own character collection's, already vendored and pinned, so
  a PDF naming SimSun finds PingFang SC without either name being written down.

  Opt-in: with no folder registered the face list is empty, the resolver returns
  on its first line and the bundled path runs as before, so a page looks the
  same on every machine. Rendering only — extraction, editing and PDF/A
  embedding are unchanged, and no substituted program is written into the
  document. `ToSvg` is unaffected by construction, since it emits text with a
  CSS family stack and resolves no glyph program at all. Font programs supplied
  as bytes are not a source yet, and a Type 1 face is reachable by name but
  never by coverage, having no `cmap`. (`lqcs.2`, `lqcs.3`)

- **Overprint preview: `/OP`, `/op` and `/OPM` are honoured when rendering.**
  A print-oriented document — the same kind PDF/X exists for, which this
  library already validates and converts — previewed wrongly: an overprinted
  spot or a magenta plate laid over cyan *replaced* what was under it instead
  of darkening, so a proof looked nothing like the press sheet.

  This is a **preview, not a separation model**, and it says so. A
  plate-accurate answer needs per-colorant buffers; the canvas is RGB, so an
  overprinting paint composites with per-channel minimum. A colorant the paint
  does not lay down has no ink, so its channel is 1 and the minimum preserves
  the backdrop by itself — which is what lets DeviceCMYK, Separation and
  DeviceN share one rule rather than each carrying a plate map. Measured
  against the exact CMYK answer it is right wherever the classic multiply
  approximation is and strictly better where they differ: 50% cyan overprinted
  by 50% cyan gives C=0.5, the correct plate replacement, where multiply
  compounds it to 0.75. Both are wrong only where a paint would *lighten* a
  plate already inked, which RGB cannot represent.

  `/OPM` matters only for DeviceCMYK and DeviceGray, and that asymmetry is the
  point: a Separation or DeviceN space names a subset of the device's
  colorants, so the rest are preserved whatever the mode says, while
  DeviceCMYK names every colorant and under mode 0 writes all of them —
  including the zeros — which is exactly normal painting. Only mode 1 leaves a
  zero-valued component's plate alone. `/OP` is the stroking flag and, for
  backward compatibility, sets the non-stroking one too unless `/op` overrides
  it. DeviceRGB and the CIE-based spaces are unaffected, per §11.7.4.2, and an
  explicit `/BM` wins over overprint rather than being silently replaced —
  a document that asked for Multiply gets Multiply.

  Fills, strokes, text and image masks overprint. A colour image in a
  subtractive space does not: its samples would need per-plate treatment the
  RGB canvas cannot carry.

  This change added overprint. The rasterizer already supported
  [knockout groups](README.md#check-knockout-transparency), where each
  element sees the group's initial backdrop. (`4gtd.7`)

- **Rendered pages can come out greyscale or bilevel: `ToImage({ mode })` and
  `ToTiff({ mode })`, with `threshold`.** A rendered page was always RGB, which
  also **stranded a feature already shipped** — `ccittencode.ts` refuses a
  non-bilevel frame rather than thresholding, so
  `ToImage({ format: 'tiff', compression: 'g4' })` could never succeed for a
  rendered page at all. It can now, single-page and multi-page alike, which is
  the CCITT Group 4 interchange archival and fax pipelines actually read.

  `'gray'` is Rec. 601 luminance through `colorrule.ts`'s `luma` — the one
  owner of that rule, already read by `ConvertColors` and by the JPEG
  coefficient-domain greying, so a rendered page and a converted document
  cannot disagree about a colour — and it is reduced from the float canvas
  rather than from its 8-bit form, which is the accurate answer. `'bilevel'` is
  a plain cut at `threshold` (an integer 0..255, default 128), never a dither.

  **What the mode states is the pixels**; how compactly a container encodes them
  is per-format and documented. PNG carries both natively and gained bit depth 1
  for the second; TIFF carries both natively, and only its bilevel form is what
  Group 4 accepts; JPEG carries grey natively as one component and **refuses**
  bilevel, since thresholded pixels through a DCT come back ringing round every
  edge — a plausible-looking file that is not what was asked for. GIF reaches
  both exactly through its palette, a page of flat fills being well under 256
  colours. BMP has no grey form here, so it writes 24-bit with equal channels:
  the right picture in a fatter file.

  Note the two bilevel polarities are **opposite** and that is not a bug: PNG
  greyscale means 0 is black, while a bilevel TIFF declares
  PhotometricInterpretation 0 and carries 1 = black, which is what `decodeCcitt`
  returns and `encodeG4` expects. Identical packing, inverted meaning, so one
  packer takes the polarity as an argument rather than each format keeping its
  own — get it backwards and the file is a perfect negative, which reads as a
  deliberate effect. A non-rgb mode with `background: 'transparent'` is refused
  rather than silently composited, the posture the opaque formats already take.
  An unset mode is `'rgb'` and takes exactly the path it always has. (4gtd.6)

- **Coons and tensor patch meshes render (`ShadingType` 6 and 7), the last
  shading types that painted a flat grey rectangle.** With 4gtd.3 and 4gtd.4
  before it, every shading type ISO 32000-1 defines now draws, and the opaque
  mid-grey degrade is left for a mesh that cannot be read rather than for one
  nobody implemented.

  A patch states its boundary as twelve control points walking a 4×4 tensor
  net's border once, and a flag of 1, 2 or 3 says the patch shares an edge with
  its predecessor — so four of those points and two of its four corner colours
  are absent from the record and come from the neighbour. New `src/meshpatch.ts`
  owns that topology, the conversion of a Coons patch's boundary into the four
  interior control points a tensor patch states outright (so **one** surface
  evaluator serves both types), and the tessellation into the triangles
  `meshtri.ts` already paints — which is what makes a patch mesh and a Gouraud
  mesh share the colour space, the `/Function` rule and the barycentric walk
  rather than each keeping its own.

  How finely a patch subdivides is decided from its control net **in device
  space**, by the standard cubic-Bézier chord bound and by the corner-colour
  spread, and never by evaluating the surface. A quadtree would be adaptive per
  region but leaves T-junctions between cells of different depth — a visible
  hairline crack — where one resolution per patch cannot; between neighbouring
  patches the shared edge lies on the same curve, so the gap is bounded by the
  coarser side's own tolerance and stays sub-pixel. The cell count is bounded by
  the patch's own device size, so a mesh of many small patches costs its pixels
  rather than its patch count.

  A continuation patch with nothing to continue is dropped rather than guessed
  at, and a record that ends early degrades the mesh alone. Note the anchor is
  weaker than this repo prefers and says so: no PDF rasterizer is available to
  check against, so these are a transcription — pushed back on by checking the
  point mapping structurally (the twelve must close the net's border) and the
  interior-point formula against a property it must have (on a regular affine
  lattice a Coons patch is that plane, so the formula must return the lattice's
  own interior points). `ToSvg` is unchanged and still degrades every mesh
  type. (4gtd.5)

- **Function-based shadings render (`ShadingType` 1), and `/BBox` and
  `/Background` are honoured for every shading type.** A type 1 shading
  degraded to a flat mid-grey fill of the clip region — worse than drawing
  nothing, since it is opaque and covers whatever sits behind it. Each device
  pixel now travels back through the CTM and the inverse of the shading's
  `/Matrix` into the function's own domain, and the function is evaluated
  there. Nothing new was needed to evaluate it: `parseFunction` already took
  two inputs, for both sampled (type 0) and PostScript calculator (type 4)
  functions, and already handled an array of *n* one-output functions.

  There is deliberately **no lookup table**. Types 2 and 3 index a 257-entry
  LUT because an axial or radial shading has one parameter; a two-dimensional
  domain has none, so the function runs per pixel. Measured at ~1.5 µs per
  pixel against a type 4 program — roughly 15× the LUT-indexed axial path — so
  a full-page type 1 at 150 dpi costs a few seconds. That is recorded rather
  than bought off with a 2-D table, which would blur exactly the field the
  shading exists to state.

  `/BBox` and `/Background` are **common** shading entries (ISO 32000-1
  Table 78) that no type honoured before, so both landed once in the shared
  per-pixel walk rather than as a rule belonging to type 1 — one owner, and
  a latent gap in the axial and radial paths closed with it. Outside the
  `/BBox` nothing paints at all; inside it, a point the shading does not cover
  takes the `/Background`, but **only** where the shading is a pattern fill,
  since §8.7.4.3 ignores that entry under the `sh` operator. A mesh gets the
  `/BBox` as a conservative device-space bound, being painted from its
  triangles rather than through that walk.

  A malformed type 1 — no `/Function`, which the type requires, or a singular
  `/Matrix` — still degrades to mid-grey. That matters beyond its own
  appearance: a singular matrix cannot be inverted, and letting the throw out
  would cost every operator drawn after it on the page. `ToSvg` is unchanged
  and still degrades a type 1, since no SVG gradient element can express a
  two-dimensional function field. (4gtd.3)

- **Text clipping modes 4-7 are honoured, so artwork clipped to display type
  no longer paints unclipped.** `4gtd.1` landed the text rendering mode's
  painting half and deliberately left the clipping half undone, so a `4 Tr`
  heading with an image or gradient drawn through it came out as a solid
  rectangle where the word should have been. The glyphs shown in a clipping
  mode now accumulate across **every** show operator in the text object, and
  their union becomes a clip at `ET`, restored by `Q` like any other. Mode 7
  clips without painting; 4-6 paint and clip. Where a sink cannot outline the
  glyphs — a font that will not parse, or one drawn as placeholder boxes — the
  clip is left **unchanged** rather than emptied: more shows than the document
  asked for, where the alternative makes the content that follows vanish. That
  is a deliberate divergence from a literal reading of ISO 32000-1, which would
  intersect an empty outline set and clip everything away. (4gtd.2)

- **Gouraud mesh shadings render (`ShadingType` 4 and 5).** Both degraded to a
  flat mid-grey fill of the clip region, which is worse than most rendering
  faults because it is opaque and covers what is behind it — a chart or a map
  export came out as a grey rectangle. `page.ToImage` now paints them: free-form
  triangles from the per-vertex edge flag, lattice-form from `/VerticesPerRow`,
  with the vertex colours interpolated barycentrically. A mesh carrying a
  `/Function` interpolates the parametric value across each triangle and
  evaluates **after**, through the same 257-entry LUT the axial and radial paths
  use — evaluating at the vertices and interpolating the resulting colours is a
  different answer for any non-linear function, and a plausible-looking one.
  Triangles are walked over their own bounding boxes rather than the whole clip
  region, so cost follows the mesh's area rather than the page's. A mesh that
  cannot be read still degrades to mid-grey, so damage costs its own appearance
  and never the page. `ToSvg` is unchanged and still degrades every mesh type;
  Coons and tensor patches (types 6 and 7) are unchanged in both. (4gtd.4)

- **XFA forms convert to real AcroForm fields.** `doc.ConvertXfaToAcroForm()`
  decodes `/AcroForm /XFA` — a single-stream XDP or the alternating name/stream
  array — models the `template` packet's field set, binds values out of
  `datasets`, and emits an `/AcroForm` field tree, so a form that only Acrobat
  could fill becomes one this library, and every other viewer, can read, fill,
  flatten, redact and export. `/XFA` and the catalog's `/NeedsRendering` are
  removed once something has converted, unless `{ removeXfa: false }`.

  The issue this closes was filed as decline-or-build, and its own framing —
  read plus flatten, minus the dynamic layout engine — is close to an empty set:
  a static or hybrid form already carries a complete AcroForm this library read
  before today, so there is nothing to flatten, while a dynamic form carries no
  field geometry anywhere, so there is nothing to flatten *to*. What makes the
  feature worth having is that **XFA geometry is not all-or-nothing**. A
  `<subform layout="position">` states absolute `x`/`y`/`w`/`h` on its children,
  so static and XFAF forms have their rects in the template: those fields become
  **real widgets with appearance streams**. Only the flow layouts need the engine
  that is out of scope, and a field under one becomes a **geometry-less field
  dict** — `doc.Form` finds it, fills it and `ExportFdf` exports it, and nothing
  draws it. No rect is ever approximated: a field drawn in the wrong place looks
  right and is wrong, so every geometry refusal is reported instead — a `px` or
  `pc` measurement (whose readings are not transcribed from the XFA
  specification here), a `rotate`, a `<pageArea>` whose declared `<medium>`
  disagrees with its page's CropBox by more than 1pt, a `pageArea` count that
  disagrees with the document's page count. `report.dataOnly` says the document
  converted to data and renders nothing at all, which is what a **dynamic** XFA
  form does: its fields become addressable, and the pages its layout engine
  would have built do not appear.

  A **hybrid** document reconciles rather than duplicating. The synthesized name
  is the SOM expression with occurrence indices, which is exactly what LiveCycle
  writes into the AcroForm half — so an existing field has its `/V` updated and
  its geometry left alone, and an FDF exported from a converted document stays
  interchangeable with Acrobat's. Values come from `datasets` and the template's
  own `<value>` becomes `/DV`, because conflating them destroys the difference
  between what a form was authored with and what someone entered, which for a
  filled archived form is the entire content.

  Conversion is **one-way** — nothing is written back into the XFA packets — and
  `<signature>`, `<imageEdit>` and `<barcode>` fields are refused and reported
  rather than synthesized. It throws `UnsupportedFeatureError` on a signed
  document, since `docmdp.ts` permits `/AcroForm /Fields` to change for *filling*
  and adding two hundred fields is not filling. `ConvertToPdfA` still drops
  `/XFA`, so the useful order is `ConvertXfaToAcroForm` **then** `ConvertToPdfA`:
  the fields survive as a real AcroForm and PDF/A's prohibition is satisfied for
  free, where the other order deletes them.

  **What was measured.** The oracle is the hybrid form itself: a static XFA
  document carries two independent descriptions of one field set — the template,
  and the `/AcroForm` LiveCycle generated from it — so the suite strips
  `/AcroForm /Fields` in a copy of IRS f1040, converts from the template alone,
  and compares against what Adobe wrote. All 199 names reproduce exactly, and so
  do **all 151 placed rects** — worst 0.0006pt, which is floating-point residue
  from the mm-to-pt conversions and nothing else.

  That comparison **found three rules the design had missed**, which is the whole
  reason to have one. First, an XFA field's box includes its label, and the
  widget covers only the edit region — the box minus the `<caption>` reserve;
  worst rect error across 151 fields was 229pt before that fix and 12pt after.
  Second, the point-or-two still left is the field's own `<margin>` insets, and
  a sweep of all 54 distinct text-field declaration shapes in that form shows
  the width error was exactly `leftInset + rightInset` and the height error
  exactly `topInset + bottomInset`, with no exception — worst error 12pt → 6.4pt
  and exact matches 53 → 105. The `<border>` turns out to contribute nothing at
  all, which reverses the guess that residue had been filed under. Third, a
  `<checkButton size>` states the button's own box rather than the field's, so
  the widget is the button: every one of Adobe's 54 button rects across both
  forms is exactly 8×8 where the reduced field box is commonly 12×12, and a
  converted checkbox had been drawn half again too large. Its placement default
  turned out to be two defaults — a caption on the right puts the button flush
  left, a caption on the left or none at all puts it flush right — and what
  settled that was fw9, a form the library declines to place at all but whose
  own `/AcroForm` still holds Adobe's rects. The oracle also confirmed the one
  judgement call the implementation adds, that a field's layout chain starts
  below the subform carrying the `<pageSet>`: f1040's root subform is
  `layout="tb"`, so the other reading would have placed nothing at all.

  The ceiling is worth stating: one producer's output is evidence for the forms
  it covers, not conformance. No second XFA implementation arbitrates any of
  this. (`6t2v.3`, `mw1m`, `17vo`)

- **An image among words in Markdown is now DRAWN, not described.**
  `AddMarkdown` rendered only a *lone* image — one alone in its paragraph, the
  figure shape — and flattened every other one to its alt text with an
  `image:<destination>` entry in `skipped`. So `see ![a cat](cat.png) here`
  came out as the words `see a cat here`: a page that looks deliberate and is
  quietly missing its picture. It now becomes a box on the line, placed by the
  same engine an inline `<img>` already used, in a paragraph and in a heading
  alike.

  **Sizing is 0.75pt per intrinsic pixel** — the 96-dpi convention a browser
  uses — so `![a](x)` and the `<img src=x>` that `AddHtml` renders come out the
  same size, and an image wider than the column is clamped to it with its
  aspect kept. The lone-image figure path is deliberately unchanged and still
  fills the column width, which is what every Markdown figure has always drawn
  at.

  **What still falls back to alt text, and still reports:** an image whose
  bytes cannot be had or decoded, which is the standing rule that visible
  content beats a silently dropped subtree. `data:` URIs are decoded without
  help and anything else comes through the existing `resolveImage` option,
  asked exactly once per image. (z77w)

- **…and inside a list item, so `- ![badge](x) text` draws too.** A list item
  is the one body that both paginates and carries a marker, so it took two
  rules a paragraph does not need. A continuation is handed the atomics
  *re-based* onto the sliced run list, never the originals — carry those
  forward and the picture vanishes at the column break rather than moving.
  And an item that is *nothing but* an image has an empty run list, so
  emptiness is "no text **and** no atomics": read it as "no text" alone and
  such an item gets no `/LI`, no `/LBody` and no bullet.

  Note a lone image in an item is **not** lifted to a block figure the way a
  top-level paragraph's is — a figure fills the column width, which inside a
  list item would tower over the marker beside it — so it draws at its natural
  size on the item's line. An image in one of the item's *further* blocks was
  already a figure and is unchanged.

  `FlowListItem.atomics` is public, so a hand-built flow can place one without
  going through Markdown. (092q)

- **…and inside a GFM table cell, which completes the set.** Every Markdown
  construct that can hold inline text can now hold an inline image. The row
  grows to fit the picture, because a cell's height has long been the sum of
  its line bands rather than a line count times a leading — the doc comment
  that said otherwise was stale, and correcting it turned a proposed rewrite
  of the table height model into plumbing. Column auto-fit sees the picture's
  width too, so a wide image widens its column instead of being silently
  scaled down to fit a column measured on text alone.

  `CellOptions.atomics` is public and is **distinct from `cell.setImage`**:
  that is one picture aspect-fit to the whole cell box and painted under the
  text, while these sit *in* the text, on its lines, and there may be several.
  A cell may carry both. (dsw8)

- **`saveImagesFile` — every embedded image, straight to disk.** `ImageInfo.Save`
  hands back `{ bytes, mediaType }`, and turning that into files was a loop the
  caller had to assemble — read the media type, map it through
  `imageExtension`, build the name, write the bytes — where getting the
  extension step wrong yields a `.png` holding JPEG bytes, a file no viewer
  opens. That is exactly the mistake the media type exists to prevent, so it is
  now prevented once: `saveImagesFile(inputPath, outDir, options?)` writes
  `img-1`, `img-2`, … in document order with the extension always taken from
  the encoder's media type and never from the source image. Encoding is
  `ImageInfo.Save`'s, so the default is faithful and an unmasked `DCTDecode`
  comes out byte for byte with no generation loss.
  **One file per distinct picture**, identity being a hash of the encoded bytes,
  so a logo drawn on forty pages — or a merged document carrying forty copies of
  it — is written once. A picture that will not encode costs itself and not the
  run: it lands in `skipped` with its page, resource key and reason while its
  neighbours are still written, which is why this returns
  `{ written, skipped }` rather than the bare `string[]` its neighbours in
  `node.ts` return — a plain path list would silently lose three pictures out of
  two hundred. A document with no images returns two empty arrays rather than
  throwing. Inline `BI … EI` images are out of reach and documented as such:
  they occupy no `/XObject` entry, so `page.Images` structurally never sees one.
  (72nc.8)

- **`doc.PageMode` and `doc.PageLayout` — how a document asks to be opened.**
  Both catalog entries (32000-1 Table 28) were absent: `/PageMode` says which
  of a viewer's panels is open — and its `FullScreen` value is what makes a
  viewer PRESENT a document rather than show it as a page in a window, without
  which the `page.Transition` and `page.Duration` shipped in 72nc.4 describe a
  slide deck nothing plays. `/PageLayout` says how pages are arranged, its
  `...Left`/`...Right` pairs differing in which side the first page falls on,
  which is what puts a cover opposite the right-hand first page of a book.
  Property pairs on `Document`, reporting only what the file STATES — absent
  reads `undefined` rather than the `UseNone`/`SinglePage` default, so a
  producer's silence stays distinguishable from its choice — read leniently, and
  validated before anything is written so a rejected assignment leaves the
  document byte-identical. Assign `null` to remove an entry; removing one the
  catalog has not got touches nothing, which matters because marking a document
  modified turns a later sign-on-save from an incremental append into a full
  rewrite. The page-mode vocabulary now has one owner: `NonFullScreenPageMode`
  is an `Exclude` over `PageMode` rather than the same four names written out
  twice. (72nc.7)

- **`page.Artifacts` — the read side of a vocabulary we only wrote.** An
  `/Artifact` marked-content scope is decoration a screen reader skips, and
  this library has always been able to *write* one — `PageGraphics.BeginArtifact`,
  the `artifact: true` option on every vector producer, `AutoTag`'s undescribed
  images — with no way to ask what a page declares. Each entry reports the
  property list (32000-1 14.8.2.2: `/Type`, `/Subtype`, `/Attached`, `/BBox`,
  plus the raw dict for keys the model does not name) and where the scope sits,
  as the `ContentAddr` the rest of the content API addresses ops by. Nested
  scopes are one entry each, the inner naming the outer as its `parent`, and the
  walk descends into Form XObjects.
  A declared `/BBox` is reported verbatim; absent one — which is the common
  case, since the whole property list is optional and a bare `/Artifact BMC` is
  what this library and most producers write — the entry carries the measured
  extent of the ink the scope encloses instead, with `bboxSource` saying which
  of the two it is. Measured through `visitContent`, so a glyph, image and path
  extent is text.ts's answer rather than a second one: `GetPaths`, `GetText` and
  this agree by construction. Read-only. (72nc.6)

- **`ImageInfo.Save` — an embedded image as a file, not just as samples.**
  `page.Images` exposed `Decode()` and `RawData`, so a caller could get pixels
  but not something writable to disk: turning either into a file meant knowing
  which codec the image used and re-implementing the PNG wrapping the exports
  already do. `img.Save()` returns `{ bytes, mediaType }`, and the media type is
  the point — it is what says whether to write `.jpg` or `.png`, and
  `imageExtension(mediaType)` is now exported for it. With no `format` the
  encoding is *faithful*: an unmasked `DCTDecode` hands back its embedded bytes
  verbatim, with no re-encode and no generation loss, and anything else becomes
  a PNG carrying alpha. `{ format: 'png' | 'jpeg' }` forces one — a forced
  format the faithful encoding already satisfies changes nothing — with
  `'jpeg'` compositing transparency onto white, since naming an opaque format is
  the request to flatten. It is the encoder five exports already share, so an
  extracted image is the same picture the HTML, Markdown and DOCX exports embed
  (`72nc.5`).

- **Page transitions and page duration — `/Trans` and `/Dur`.**
  `page.Transition` reads and writes 32000-1 Table 165 in full (the twelve
  styles, the effect `duration`, `dimension`, `motion`, `direction`, Fly's
  `scale` and `opaque`), and `page.Duration` the `/Dur` beside it — how long the
  page is shown before advancing. Neither key had an accessor, so a PDF meant to
  be presented could not be authored at all. Assigning replaces the dictionary
  wholly rather than merging, because a transition is a unit — a style plus that
  style's parameters — and merging would leave a stale `scale`, or a
  Glitter-only `315`, beside a newly-set style; `null` deletes. Reading is
  lenient (an entry of the wrong type or outside its enumeration reads as
  absent) while writing refuses a value the stated style does not admit, `315`
  off Glitter and `'None'` off Fly being values no viewer honours. Note the two
  durations are different clocks: `Transition.duration` is `/D`, how long the
  *effect* runs. Presenting still needs the catalog's `/PageMode /FullScreen`,
  which remains unmodelled (`72nc.4`).

- **The whole `/ViewerPreferences` dictionary, not just one flag of it.**
  `doc.GetViewerPreferences()` and `doc.SetViewerPreferences(update)` read and
  merge all 17 entries of 32000-1 Table 150 — the window and chrome flags,
  `NonFullScreenPageMode`, `Direction`, the view/print area and clip boxes,
  `PrintScaling`, `Duplex`, `PickTrayByPDFSize`, `NumCopies` and
  `PrintPageRange`. Only `/DisplayDocTitle` was reachable before, and only
  because PDF/UA needs it; everything a producer says about how a document
  should *open and print* had no accessor at all.

  The getter reports **only what the document states** — an entry it does not
  carry is `undefined` rather than the spec default — so a stated `false` stays
  distinguishable from silence, which is what lets a caller tell a producer's
  decision from its omission. Values are read leniently: one of the wrong type,
  or a name outside its enumeration, reads as `undefined` rather than throwing.
  The setter is the other half of that and merges narrowly, touching only the
  keys the update names, so an entry this library does not model — PDF 2.0's
  `/Enforce`, say — survives a read-modify-write instead of being silently
  stripped. `undefined` leaves an entry, `null` deletes it, a value sets it;
  the dictionary is created on the first write and removed when its last entry
  goes, since an empty `<< >>` gives a document that "has viewer preferences"
  and does not.

  `/PrintPageRange` is modelled as inclusive 1-based `[first, last]` pairs
  rather than the flat array on the wire, because an odd-length or descending
  flat array is exactly the mistake that produces a plausible wrong print job
  rather than an error. Writing range-checks each pair against the page count;
  reading reports whatever the producer wrote, since a document split out of a
  longer one legitimately carries a range past its own end. A bad value throws
  `TypeError` (wrong kind of thing) or `RangeError` (outside the permitted set)
  before anything is written, so a rejected call leaves the document
  byte-identical. `doc.DisplayDocTitle` keeps its signature and becomes a
  shorthand over the new writer, which is now the single owner of the
  dictionary — the ensure-the-dict dance had been hand-rolled in three places.
  (72nc.3)

- **PDF/A-4 conversion.** `doc.ConvertToPdfA('4' | '4e' | '4f')` remediates
  toward ISO 19005-4:2020 instead of throwing `UnsupportedFeatureError`. Part
  4's rules are not a superset of parts 1–3, so conversion runs in both
  directions: it *stops* removing JavaScript actions (and their `/Names`
  tree) and embedded files, and *starts* raising the catalog `/Version` to
  2.0 — an exact major there rather than a ceiling — writing
  `pdfaid:rev="2020"` with the conformance **absent** at the base level,
  clearing the ToggleNoView annotation flag, adding `/UF`,
  `/AFRelationship` and a `/Subtype` MIME type to embedded files, and
  removing `/NeedsRendering`, `/Requirements`, `/AlternatePresentations`,
  page `/PresSteps`, non-`/DocMDP` `/Perms` keys, ExtGState `/TR` and
  `/HTO` (forcing `/TR2` to `/Default`), `/HalftoneName`, image
  `/Alternates` and `/OPI`, Form XObject `/OPI`, `/DestOutputProfileRef`,
  surplus PDF/A output intents, appearance keys other than `/N`, and a
  Widget's `/A`. PDF/A-4e keeps 3D and RichMedia annotations and the
  SetOCGState and GoTo3DView actions, which is most of what makes it the
  engineering level.

  The casualty is the document information dictionary. PDF/A-4 permits
  `/Info` only alongside a catalog `/PieceInfo` and then only holding
  `/ModDate`, so essentially every real document loses it: conversion
  mirrors its title, author, subject, keywords **and** `/ModDate` into XMP
  first, then reduces the dictionary to `/ModDate` beside a `/PieceInfo` or
  removes it without one. The two branches are not a preference — a
  reduce-only pass can never pass validation for a document that has no
  `/PieceInfo`. `preserve: ['info']` keeps the dictionary and reports
  `InfoRestriction` unresolved instead. A PDF/A-4f file with no attachment
  reports `EmbeddedFilesRequired`, which conversion cannot synthesize, and a
  bad `/BitsPerComponent`, a prohibited halftone type and a `/ToUnicode`
  CMap with prohibited code points are reported rather than fixed —
  re-encoding an image, changing how a page prints, and destroying text
  extraction are all worse than saying so. `XmpMetadata.pdfaRev` is the one
  public type addition. Verified against this library's own PDF/A-4
  validator, itself a transcription of veraPDF's profiles: the two halves
  now agree by construction, which is not evidence that a certified
  validator would. (72nc.2)

- **PDF/A-4 validation.** `doc.ValidatePdfA('4' | '4e' | '4f')` checks the
  ISO 19005-4:2020 rule set. PDF/A-4 is a PDF 2.0-era standard whose rules are
  **not** a superset of parts 1–3: four checks this library makes at `'2u'` go
  *silent* at `'4'`, so a document can fail the older level and pass the newer
  one for the same reason. `/ToUnicode` is no longer required to be present
  (only constrained if it exists), `/CIDSet` has no rule at all, JavaScript
  actions are permitted, and `/Info` is near-banned — allowed only alongside a
  catalog `/PieceInfo` and then holding nothing but `/ModDate`, which supersedes
  the `/Info`-versus-XMP consistency check. New checks cover PDF 2.0 versioning,
  `pdfaid:rev`, the conformance-by-absence identification, `/Perms`,
  `/NeedsRendering`, `/Requirements`, alternate presentations, ExtGState `/TR`
  and `/HTO`, halftone types, image keys and bit depths, `/OPI`, output-intent
  keys, the transparency blending colour space, appearance keys, widget actions,
  optional-content configurations and embedded-file specifications. `'4e'`
  permits 3D and RichMedia annotations plus the `SetOCGState` and `GoTo3DView`
  actions; `'4f'` permits arbitrary embedded files and is the one conformance
  that *requires* the document to carry some. Clause 6.9-3 — embedded files must
  themselves be PDF/A — is reported as a warning rather than checked, since this
  validator does not recursively validate embedded documents. The rules are
  transcribed from veraPDF's published validation profiles and there is no
  runnable oracle here, so a passing report attests agreement with that
  transcription rather than certified ISO 19005-4 conformance. Conversion to
  part 4 is not yet supported: `ConvertToPdfA('4')` throws
  `UnsupportedFeatureError` rather than running part-2-shaped remediation, which
  would write a `pdfaid:conformance` PDF/A-4 forbids. (72nc.1)

- **`iccCmykTransform(profile)` converts RGB to CMYK through a real ICC
  destination profile.** `85l8.3` added the seam; this fills it. Pass it to
  `ConvertColors` and the conversion is genuinely colour managed:

  ```ts
  import { iccCmykTransform } from '@asposefoss/pdf';
  doc.ConvertColors({ to: 'cmyk', transform: iccCmykTransform(profileBytes) });
  ```

  The difference is not marginal. Through U.S. Web Coated (SWOP), a mid grey
  is C 24.8 M 20.9 Y 19.6 **K 35.8** — all four channels — where the bundled
  naive transform gives C 0 M 0 Y 0 K 21.6, and its idea of green sits 36
  points of cyan away from the profile's. It reaches image samples, shading
  functions and mesh vertices as well as content operators, so a converted
  document has no naive ink left anywhere.

  **Scope, and each limit is a decline rather than a guess.** ICC **v2 CMYK
  output profiles with a Lab connection space** — what press profiles are —
  reading the `B2A` tag for the intent you name: `B2A0` perceptual (default),
  `B2A1` media-relative, `B2A2` saturation. A **v4** profile is refused rather
  than mis-read, its `B2A` being an `mBA ` with a different element order;
  so are absolute colorimetric (which has no `B2A` of its own), a non-CMYK
  device space, and a profile carrying no `B2A`. Every refusal happens before
  any colour converts, so a rejected profile leaves the document
  byte-identical. Black point compensation is not applied.

  **CLUT interpolation is tetrahedral**, which is what a reference CMS does —
  measured against Windows Color System rather than assumed, and matching
  littlecms and Adobe's CMM. This started out trilinear, on the reasoning that
  its arithmetic reads straight off the spec; no spec text settles the method,
  and through a purpose-built curved profile the trilinear walk missed WCS by
  four percentage points of ink where tetrahedral tracks it to under one. The
  gap falls as the square of the CLUT cell size, so on a real profile — grid
  17, where ours is grid 3 — it is nearer a tenth of a percent; the reason to
  do it this way is agreement with the reference, not the magnitude. (85l8.7,
  m3gs)

  Without a `transform` the default is unchanged and still naive, byte for
  byte. (85l8.7)

### Added

- **A reported inline image now says which one it was.** `ColorSkipped` gains
  `opIndex`, the index of the `BI` operator within the stream `objNum` names,
  present for `what: 'inline-image'` and absent for every other kind — those
  address an object rather than an op inside one. A stream may draw several
  inline images, so the object number alone could not say which was left in
  colour; together the two are exact, and resolve with
  `parseContentStream(inflateStream(obj))[opIndex]`.

  An op index rather than the `ContentAddr` that `inlineimage.ts` already
  defines, and that is structural rather than a shortcut. A `ContentAddr` path
  is an **XObject** chain, but the colour walk also visits tiling patterns,
  Type 3 `/CharProcs` and ExtGState `/SMask /G` groups — any of which may hold
  a `BI`, none of which such a path can name. A `ContentAddr` is also
  page-relative, while the walk dedupes scopes by object number so that a form
  reached from two pages is rewritten once; that form has no single page to
  name. An object number plus an op index has neither problem and is uniform
  across all five scope kinds. (85l8.6)

### Added

- **`ConvertColors({ to: 'cmyk', transform })` takes the RGB→CMYK leg from the
  caller.** The bundled `rgbToCmyk` is naive maximum-black removal with no
  destination profile, so its numbers are structurally CMYK and not
  colorimetrically correct — which is why PDF/X remediation makes that rewrite
  opt-in, and why the CMYK target has carried a warning since it shipped. A
  caller who *is* colour managed, who has the profile and a CMS to apply it,
  can now hand the right numbers in:

  ```ts
  doc.ConvertColors({ to: 'cmyk', transform: (r, g, b) => cms(r, g, b) });
  ```

  It replaces that leg alone and never the pivot, so every source space still
  reaches RGB by the same route and a transform sees the same triple whatever
  the document declared. It reaches **image samples, shading functions and mesh
  vertices** as well as content operators and annotation colours — a transform
  that stopped at the operators would leave naive ink in every picture, which
  is the defect a colour-managed caller is trying to avoid. `report.cmykTransform`
  is `'naive'` or `'supplied'`, absent for a target with no cmyk leg, so an
  archived report answers "was this file colour managed?".

  The transform is validated **once, up front** — probed at four corners for a
  return of four finite numbers — so a rejected call leaves the document
  byte-identical, and every later result is clamped to 0..1 with a non-finite
  component becoming 0, because a `NaN` reaching a content stream is a corrupt
  file rather than a wrong colour. Passing it with `to: 'gray'` or `'rgb'`
  throws `RangeError` rather than being silently ignored.

  **This does not make the library colour managed.** With no `transform` the
  output is exactly as naive as before, byte for byte. Note also that declaring
  *which* output condition the numbers are for is a separate job: an
  `/OutputIntent` is a standards claim, and `ConvertToPdfX` already owns it.
  (85l8.3)

### Fixed

- **A non-embedded composite font draws real glyphs instead of empty boxes.**
  The substitute-face path was guarded by `!isType0`, so a Type0 font with no
  embedded program reached the outline stage with nothing to draw from and every
  glyph fell back to the placeholder box — a page of hairline rectangles where
  its text belonged, which is the everyday shape for Latin text a producer set
  in a composite font. Such a font now gets the same bundled Standard-14
  substitute a simple font gets, selected by the character the CID stands for:
  `/ToUnicode` first, then the bundled Adobe collection table, then the
  substitute's own cmap. **Advances are untouched** — they stay the document's
  `/W` and `/DW` — so this changes which glyph is drawn and never where it sits.
  A substituted composite font selects strictly by Unicode: falling back to the
  CID would draw a confident wrong glyph, since a CID is not a character code.
  With only the Standard-14 faces bundled the substitute covers Latin, so a
  non-embedded CJK font still shows boxes until real face substitution lands.
  (lqcs.1)

- **An `/OC` on an XObject or an annotation is honoured too — including the
  ones this library writes itself.** A layer marks content a page's own stream
  shows; an `/OC` on an image or form XObject, or on an annotation dictionary,
  is the other half of the vocabulary, and it is the half four public APIs
  already wrote: `Annotation.Layer`, `AddImage({ layer })`,
  `AddBarcode({ layer })` and `ImageInfo.Replace`'s `/OC` carry-over. So
  `page.AddImage({ layer })` followed by hiding that layer produced a document
  whose own renderer painted the image anyway. Both halves now resolve through
  the same configuration, and membership through an `/OCMD` counts as
  membership. **Two consequences worth knowing:** the annotation check lives in
  the predicate that decides what a static render draws, so
  `FlattenAnnotations` no longer bakes a hidden-layer annotation's ink into
  permanent page content, and `SearchAnnotations` no longer finds its drawn
  text — both were ways for hidden content to escape. `SearchAnnotationText`,
  which reports what the file *carries* rather than what it draws, still reads
  every annotation, as redaction depends on. (q1g2.2)

- **A hidden layer no longer renders.** The visibility resolver behind
  `doc.OptionalContent` was already written and already correct — OCMD
  policies, `/VE` expressions and all — and nothing consumed it: the
  content-stream interpreter had no `BDC`/`BMC`/`EMC` case whatever, so a
  switched-off watermark, a "do not print" overlay and a disabled CAD layer
  were all painted by `ToImage`, `ToSvg` and both fixed-layout backdrops. A
  marked-content stack now tracks optional content and suppresses the marks of
  a section the default configuration hides, so a rendered page shows what a
  viewer shows — pixel for pixel what the same page renders as after
  `RemoveLayer` excises the layer outright. **Content inside a hidden section
  still runs**: graphics state, transforms and clips apply exactly as in a
  viewer, and only the painting is suppressed, so a clip set inside a hidden
  section still clips what follows it. An `/OC` operand that is an inline
  dictionary rather than a name in `/Properties` is left visible rather than
  guessed at. Text and path EXTRACTION are unchanged and still report hidden
  content; that is tracked separately. (q1g2.1)

- **The text rendering mode (`Tr`) is honoured, so an OCR layer no longer
  prints over the scan it describes.** The content-stream interpreter had no
  `Tr` case at all and filled every run, and mode 3 — invisible — is what every
  OCR tool writes over a scanned page: `ToImage`, `ToSvg`, fixed-mode
  `ToHtml` and the DOCX textbox backdrop all painted a black transcription on
  top of the image, and the same defect hid any producer's deliberately
  invisible text. All of ISO 32000-1 Table 106's painting behaviour now
  applies: 0 fills, 1 strokes, 2 fills then strokes, 3 paints nothing, and
  4–6 paint as 0–2 do. Stroking is real geometry in `ToImage` (the glyph
  outlines are outlined through the same join and cap code a stroked path
  uses, at a half-width scaled by the CTM alone — a line width is user-space
  and must not scale with the font size) and native `fill`/`stroke` attributes
  in `ToSvg`; fixed-mode `ToHtml` suppresses a non-painting run like the
  others but still fills a stroking one, CSS having no portable glyph stroke.
  The mode is graphics state (9.3.1), so it follows `q`/`Q` and survives `BT`,
  which initialises the text matrices and nothing else. **Extraction is
  deliberately unchanged** — an invisible run is exactly what an OCR layer is
  for, and `GetText` still returns it. The clipping half of modes 4–7 remains
  unimplemented and is tracked separately. (4gtd.1)

- **Nine structural checks now report at PDF/A parts 1–3, not only part 4.**
  `72nc.1` landed them gated at part 4, so a document violating ExtGState
  `/TR`/`/TR2`, image `/Alternates`/`/OPI`/`BitsPerComponent`, Form XObject
  `/OPI`, an appearance dictionary holding more than `/N`, a Widget action, a
  halftone, `/NeedsRendering`, a transparency blending space or
  `/DestOutputProfileRef` was reported at `'4'` and passed at `'2b'` — the
  validator was quietly more lenient about the older, stricter parts. Each rule
  now applies at exactly the parts veraPDF's PDFA-1B/2B/3B profiles carry it,
  and cites that standard's own clause number rather than ISO 19005-4's. Three
  divergences are real and are not smoothed over: a 16-bit image is legal at
  parts 2/3/4 and **illegal at part 1** (PDF 1.4 had none), so a document that
  converts clean to `'2b'` can fail `'1b'`; `/DestOutputProfileRef` is exempt on
  a `GTS_PDFX` output intent at parts 2/3 but not at part 4; and a Widget's
  `/AA` is prohibited at parts 1–3 while ISO 19005-4 6.6.3-1 explicitly exempts
  it. `ConvertToPdfA` repairs the same set at the same parts, so conversions
  that reported clean keep doing so — except for a prohibited halftone type and
  a bad `BitsPerComponent`, which are reported rather than repaired because
  fixing them would change how a page prints or need the image re-encoded.
  Stripping a Widget's `/A` and `/AA` deletes real form behaviour (a push
  button's action, a field's keystroke and format scripts), so it is opt-out
  through the new `preserve: ['formActions']` category. (pjy7)

- **PDF/A-1 no longer reports transparency for an ExtGState that has no
  `/SMask`.** `ctx.R(dict.get('SMask'))` returns `null` for an absent key and
  `null !== undefined`, so every part-1 ExtGState was reported as carrying a
  soft mask — the exact trap this file already records for PDF/X. It had never
  fired because no part-1 test fixture carried an ExtGState at all until the
  backport above gave one to part 1, which is how a validator can hold a
  false positive nobody meets. A real `/ca` below 1 and a non-standard blend
  mode still report, since PDF/A-1 does prohibit those. (pjy7)

- **An empty XMP identification attribute no longer reads back as an absent
  one.** `pdfaid:part`, `pdfaid:conformance`, `pdfaid:rev`, `pdfuaid:part` and
  `pdfxid:GTS_PDFXVersion` each matched `["']([^"']+)["']` — one or more — so a
  packet declaring `pdfaid:conformance=""` was indistinguishable from one
  declaring nothing, in `GetXmp` and in both validators. That mattered most
  where absence is itself the declaration: ISO 19005-4 6.7.3-3 spells PDF/A-4's
  base conformance by genuine absence, so such a file passed `ValidatePdfA('4')`
  when it should have been reported. The general `scalar()` helper in the same
  module had always matched `([^"]*)`, so `pdf:Producer=""` already read back as
  `''` — the identification fields were the outliers, and they now follow one
  rule through a shared reader. A present-but-empty **string** field surfaces as
  `''`; a present-but-empty **numeric** field surfaces as `NaN` rather than
  `Number('')`'s `0`, which would read as a document claiming part 0 — junk like
  `part="x"` already yielded `NaN`, so empty and junk get one answer instead of
  two. Genuinely absent stays `undefined`. Found by a mutation during 72nc.2:
  a build writing `conformance=""` reddened nothing. (ugxr)

- **Signing no longer writes a `%PDF-1.7` header over the document's own
  version.** The sign-on-save (full-rewrite) writer hardcoded that header,
  where every other write path emits the catalog `/Version` through
  `headerVersion()`. Signing a document therefore silently overwrote its
  declared version — and the reachable case is the damaging one: `Sign` takes
  the full rewrite whenever the document is modified, and `ConvertToPdfA`
  marks it modified, so convert-then-sign breached the very version rule the
  conversion had just satisfied. A PDF/A-4 file requires PDF 2.n exactly
  (ISO 19005-4 6.1.2-1, not a ceiling) and a PDF/A-1 file forbids anything
  above 1.4, so both directions were wrong. The header sits inside the signed
  byte range, so it is chosen when the placeholder is laid out rather than
  patched afterwards; the incremental path is untouched and still preserves
  its base bytes verbatim, header included, which is asserted from the other
  side. (909q)

- **A colour conversion no longer skips a page whose `/Resources` is inherited
  from the page tree.** `/Resources` is an inheritable page attribute (32000-1
  7.7.3.4) and Ghostscript, Word and others put it on the `/Pages` node, but the
  colour walk read the page's own entry, which does not inherit. With no
  resources in hand the whole pass degraded at once, and the damage was much
  wider than a missed colour: every form XObject, tiling pattern, Type 3 glyph
  procedure and soft-mask group reachable through those resources was **never
  walked**, so a document converted with `ConvertToGrayscale` went on painting
  pure blue; named shadings were never converted; and every `cs` naming a
  resource fell back to DeviceGray. `report.skipped` was `[]` throughout. This
  predates the `{ to }` target — `ConvertToGrayscale` has always behaved this
  way on such a document. (85l8.5)

- **A `cs` naming a colour space that cannot be resolved no longer converts the
  colour from a space nobody established.** With the inheritance fixed this is
  a damaged file rather than an everyday one, but the old fallback to DeviceGray
  was wrong in two different ways at once. Converting to a non-gray target read
  the following `sc`'s operands as a single grey component, so **`1 0 0 sc` —
  red — came out `1 1 1 rg`, pure white**. Converting to gray retargeted the
  `cs` while leaving the `sc` alone, emitting `/DeviceGray cs 1 0 0 sc`: three
  operands in a one-component space, malformed rather than merely wrong. Both
  operators are now left exactly as the document wrote them and the resource
  name is reported in `skipped` under `what: 'content'`.

  This is the one `skipped` entry that means colour **survives** in the output,
  so the postcondition softens accordingly: after the call every colour is the
  target space *except what `skipped` names*. That is the honest trade — a
  reported refusal beats writing white where the document said red. (85l8.5)

### Fixed

- **A colour conversion no longer reports a clean run over content it left in
  colour.** Two constructs declined silently, so `skipped: []` — the field a
  caller reads to answer "did this document fully convert" — was reported for
  documents that provably had not.

  An **inline image** lives in the content stream and in no object, so
  `colorimage.ts` never sees one and every decline it made was invisible: a
  filtered `BI`, a `/Decode` array, a bit depth other than 8, a colour space
  outside the six device spellings, malformed geometry or a truncated payload
  all left the image drawing its original colour with nothing said. Each is now
  a `skipped` entry under the new `what: 'inline-image'`, whose `objNum` is the
  content stream that **drew** it — the only address an inline image has, and
  the form's stream rather than the page's when it is drawn inside one. The
  target check outranks every reason, so an image already in the target space
  still reports nothing however it is coded; without that, every filtered gray
  inline image would report a skip under `to: 'gray'` for work there was none
  of.

  An **annotation colour array** of an illegal width was worse than silent, it
  was wrong. 32000-1 12.5.2 gives `/C`, `/IC`, `/MK /BG` and `/MK /BC` their
  space by the array's length — 1 gray, 3 RGB, 4 CMYK — and any other width
  fell through to the RGB arm, so `/C [0.25 0.5]` was rewritten as RGB with
  blue 0, and an array holding no numbers at all was left in place unreported.
  Both are now reported under the `what: 'annotation'` kind, which was declared
  from the start and emitted by nothing, and the array is left exactly as the
  document wrote it rather than guessed at. An **empty** array is untouched and
  unreported, as before: it is legal and means *no colour*, so a record there
  would fire on every annotation that asked for no border. (85l8.4)

### Changed

- **`ColorSkipped.what` gains `'inline-image'`.** Additive at runtime and
  source-breaking for a caller doing an exhaustive `switch` on it. An inline
  image is not an image XObject — it has no object of its own, so a caller
  cannot address it the way `'image'` promises — and folding it into
  `'content'` would say the stream failed to parse when it parsed fine.
  (85l8.4)

### Added

- **`doc.ConvertColors({ to })` converts a document to one device space —
  `'gray'`, `'rgb'` or `'cmyk'`.** Until now the only document-wide colour
  operation was `ConvertToGrayscale`, and RGB→CMYK existed solely inside PDF/X
  remediation, where it is a side effect of a standards conversion rather than
  something a prepress caller can ask for on its own terms. The same walk now
  takes a target: page content, form XObjects, tiling patterns, Type 3 glyph
  procedures, image XObjects, inline images, shadings and annotations, with
  every existing image route preserved. `ConvertToGrayscale` remains as the
  named shorthand for `{ to: 'gray' }` and is byte-identical to it, which is
  asserted directly rather than assumed.

  Every colour ends up in the target space, DeviceGray content included — a
  grey becomes pure K under `'cmyk'`, which renders identically. That keeps the
  postcondition simple enough to check: after the call, every colour in the
  document *is* the target.

  Two limits worth stating before you reach for it. RGB→CMYK is the same naive
  maximum-black transform PDF/X remediation uses, with **no colour
  management**: without the destination profile there is no way to know what
  ink these values produce, so the output is structurally CMYK and not
  colorimetrically correct. And the coefficient-domain JPEG route is gray-only
  — it works because a YCbCr JPEG's Y channel *is* Rec. 601 luma, and no such
  identity exists for the other targets — so a photographic JPEG converted to
  CMYK re-encodes and sets `lossy` where the same image converted to gray would
  not. An unknown target throws `RangeError` before anything is converted, so a
  rejected call leaves the document byte-identical. (85l8.2)

### Changed

- **BREAKING: the colour-conversion report types are renamed.**
  `GrayscaleOptions` → `ColorConvertOptions`, `GrayscaleReport` →
  `ColorConvertReport`, `GrayImageResult` → `ColorImageResult`, `GraySkipped` →
  `ColorSkipped`, joined by the new `ConvertColorsOptions` and the re-exported
  `TargetSpace`. The old names are **not** kept as aliases: a method called
  `ConvertColors` returning a `GrayscaleReport` reads as a mistake, and
  carrying four deprecated aliases into the first published release to avoid
  that is worse than renaming now. Nothing has been published or tagged yet, so
  this breaks no released consumer — it is marked BREAKING because the names
  are exported from `index.ts` and anyone building against the repo will see
  it. Field names, shapes and values are unchanged; only the type names moved.
  (85l8.2)

### Changed

- **BREAKING: `Save()` now preserves a document's encryption instead of silently writing it in the clear.** Opening an encrypted PDF and saving it produced a **plaintext** file with no `/Encrypt` and no signal — measured, an `/Info /Title` of `SecretTitle` was visible in the output and read back fine, so a caller who opened a confidential document and saved it got an unprotected one. It is now written encrypted again, reusing the original `/Encrypt` dictionary and file key. Reusing them is not an optimization but the only faithful route: the owner password is hashed into `/O` and is unrecoverable, and re-deriving through `EncryptOptions` defaults `ownerPassword ?? userPassword`, which would silently equate them — a permissions downgrade shipped as a confidentiality fix. Pass `Save({ encrypt: false })` for the old behaviour, or `Save({ encrypt })` to re-encrypt with stated credentials. Preserving requires the trailer's `/ID`, which the file key is derived from, and throws `UnsupportedFeatureError` without it. Unencrypted documents are byte-identical. (`0cr3`)

- **BREAKING: `<?…>` is now a processing instruction, not a bogus comment**, and `HtmlNode` has a new `'pi'` member. The HTML Standard gained processing instructions in [whatwg/html#12118](https://github.com/whatwg/html/pull/12118), merged 2026-06-25: `<?target data?>` produces a real `HtmlProcessingInstruction` node, and the tag open state no longer reports `unexpected-question-mark-instead-of-tag-name` at all. `parseHtml` therefore returns a node kind it never produced before, which is additive at runtime and **source-breaking for a caller doing an exhaustive `switch` on `HtmlNode`**. A target must start with an ASCII letter or `_` and continue with alphanumerics, `-` and `_`; `xml` and `xml-stylesheet` are blocklisted so a page cannot smuggle in a stylesheet load, and every refused target still yields the bogus comment it always did — including the leading `?`, so `<?xml version="1.0">` is unchanged. Only `?>` closes, but a bare `>` closes too, matching the old behaviour. Rendering is unaffected: a PI draws nothing, exactly as a comment does, and it is not reported in `skipped` because drawing nothing is correct rather than a failure. (`zch2.9`)

- **BREAKING: `skipped` is now a structured report** on the three `AddHtml` entry points, where it was `string[]`. Each entry is a `NotRendered` record carrying the offending `HtmlElement`, a `construct` from a closed 19-name vocabulary, a `detail` (the src, the property, the declined value) and — the field that did not exist before — a **`kind`**: `dropped` means nothing was drawn, `degraded` means something was but not what the source said. A caller can act on that difference where it could not act on a string. `describeNotRendered(r)` recovers the exact strings the old field carried (`'image:pic.png'`, `'float:left'`), so a caller that only logs needs one function call and no other change. `AddMarkdown`'s `skipped` deliberately stays `string[]`: the useful field is a pointer to an `HtmlElement` and Markdown has `MdNode`, so a shared type would carry a field always `undefined` for half its callers. (`zch2.7`)

### Fixed

- **Signing an encrypted document works instead of being refused, and its /Contents survives a round trip.** Signing was refused because the append could not encrypt what it wrote; now it can. The signature value dictionary's `/Name`, `/Reason`, `/Location` and `/M` are encrypted like any other strings while `/Contents` is left in the clear, as 32000-1 §7.6.2 requires. The exemption is applied in BOTH directions, which uncovered a defect that predates this work: the reader had no exemption either, so it DECRYPTED a signature's `/Contents` and would have corrupted any encrypted signed document from any producer. Either half being wrong is silent and yields an unverifiable signature rather than an error. (`0cr3`)

- **An incremental save of an encrypted document no longer destroys it.** `Save({ incremental: true })` refused encrypted documents because the append had no encryption at all: appended objects were written in the clear, and the appended trailer carried no `/Encrypt`, so a reader took the newest trailer at its word, treated the whole file as unencrypted, and decoded every pre-existing encrypted string to garbage. Appended objects are now encrypted with the document own key under their own number and generation, and the new trailer references the `/Encrypt` object already present in the original bytes. (`0cr3`)

- **An object freed by an incremental update is no longer resurrected on open.** `readXref` recorded only in-use entries and dropped free ones, and its merge is newest-wins by "already present" — so a free entry in an appended revision left the slot empty and the *older* section's offset entry filled it. Any third-party PDF that deleted an object in an update, and every file our own `Save({ incremental: true })` produces that way, came back carrying the dead object in the live model. The symptom was not a corrupt file: `Save()`'s mark-sweep drops the object as unreachable, so what leaked was a false **report**. `objectEntries()` feeds the all-objects scan behind PDF/A and PDF/X validation, so a document whose author had correctly remediated it by deleting a prohibited stream still failed validation for that stream — measured, one `/LZWDecode` violation before freeing and one after, on a file qpdf agrees no longer contains it. Free entries are now recorded as a tombstone that occupies the slot, in both the classic-table and cross-reference-stream readers, and produce no object. One visible consequence: `readXref` now reports object 0, the free-list head every classic table opens with. (`2yvi`)

- **An incremental save after signing in the same session is refused, where it used to destroy the signature or lose the edit.** `Save({ incremental: true })` on a `Document` that had just been signed did one of two silently wrong things depending on how the edit was made: an untracked one (through a live `Dict` handle) returned the signed bytes verbatim and **dropped the edit**, while a tracked one cleared the cached signed bytes and appended onto the **unsigned** original, yielding a file whose signature read back `isSigned: false`. The cause is that `fillSignature` patches bytes and never the model, so the live `/Sig` carries a `/Contents` of length **0** while the signed bytes carry the real CMS — the model is permanently behind from the moment `Sign` returns, and an appended revision computed from it would overwrite the signature with an empty one. It refuses even with no edit at all, for that reason. The supported path is unchanged and now asserted directly: save the signed bytes, reopen them, then edit incrementally. (`msdn.5`)

- **Signing an encrypted document is refused rather than silently corrupting it.** `Sign`, `Certify`, `AddDocumentTimestamp` and `AddValidationData` produced an unreadable file for any document carrying `/Encrypt`, and said nothing. Signing appends an incremental update, and the appended trailer carried no `/Encrypt` at all — so a reader took the newest trailer at its word, treated the whole document as unencrypted, and decoded every pre-existing encrypted string to garbage: measured, an `/Info /Title` of `SecretTitle` read back as `CÞQjþ{}3`. The appended objects were written in the clear besides, so a signer's name and reason leaked from a document whose point was encryption. The two are one missing concept rather than two bugs, which is why the one-line trailer fix was **not** applied on its own: carrying `/Encrypt` forward would only invert the damage, decrypting the plaintext objects instead. A correct append must also encrypt what it writes under the original file key, with the signature `/Contents` exempt, and that is tracked separately. The refusal deliberately covers the full-rewrite path too, not just the append: that path silently drops encryption, so guarding only the append would leave a caller one `SetMetadata` away from a signed, silently unencrypted file. (`x8kx`)

- **An appended cross-reference section now carries each object's real generation, and can mark an object free.** Every appended object was written `N 0 obj` with a generation-0 xref row, though `xref.ts` had parsed the real generation all along — so replacing an object at generation 1 or above produced a revision whose header disagreed with the object it superseded. The generation is now read from the previous cross-reference, which also fixes it for signing, the only caller this path had. Deletions are expressible for the first time: a freed object gets an `f` row whose generation is the one it would take on reuse. An update that changes nothing emits the degenerate `0 0` subsection rather than an `xref` immediately followed by `trailer`, which is malformed. Note our own reader still cannot see a free entry — `readXref` drops them, so a freed object survives `Open` — which is tracked separately as its own defect. (`msdn.2`)

- **Content taller than a column no longer refuses the whole document.** `doc.AddHtml('<img src="…">')` threw `Flow: element does not fit in an empty column` for any image whose own aspect ratio exceeded the column's — measured at 1.548 on a default A4 flow, so a **9:16 phone photo held upright was enough**, with no float, no CSS and no file involved. The cause was one missing clamp: `ImageElement` fitted an image's WIDTH to the region and never its HEIGHT, so a portrait picture scaled to the column width ran past the column bottom and the engine gave up. An image now **scales to fit**, aspect preserved, and anything that cannot be scaled — a line of 900pt text, say — **draws past the column bottom** rather than taking the document with it. Both happen ONLY where the alternative was refusing the document: a tall image arriving near the foot of a column still moves to the next column at full size, so a picture's size never depends on what precedes it. `page.AddHtml` scales the same image where it previously drew nothing and handed the element back; it still returns anything it cannot scale in `remainder` rather than drawing outside the rect you gave it. Both compromises are now reported in `skipped` — a scaled image as `image:scaled-to-fit`, an overflowing block under the new `overflow` construct — as is a float that could only be laid out in flow, which was unreachable before because it threw. Each record names the **innermost** element responsible, the `<img>` or the `<p>` rather than the block that happens to wrap it. Because these are decided while PLACING, `doc.AddHtml` and `page.AddHtml` return a fresh `skipped` including them, while a `Flow` — whose `AddHtml` returns before `Render` runs — takes the new `onNotRendered` callback; the array `flow.AddHtml` hands back is never appended to afterwards. (`zch2.16`)

- **An HTML float taller than a whole column now splits across columns instead of silently laying out in flow.** `zch2.10` placed floats but deferred one that did not fit — it led the next column whole, and one taller than a whole column stopped being a float at all, so a tall sidebar in a two-column document simply became body text with nothing said. It now paints what fits, carries the rest, and leads the next column as a float again, with text wrapping beside both halves. **A float that fits a column on its own still defers whole**, which is what browsers do in paged media — push to the next fragmentainer, fragment only if it cannot — so nothing `zch2.10` shipped moves. Splitting is one optional member on `FloatContent`, `splitPaint`, which only the CSS float implements: a `FloatingBox` (`Flow.AddFloatBox`) is unaffected and still refuses, because its border and background have no defined way to continue across a column. `page.AddHtml` is unaffected too and deliberately so — it places into ONE rect, which has no next column, so a split head would paint and the tail would be lost; it keeps degrading to in-flow, which draws everything. **Still not reported:** content that cannot fragment at all — a lone image taller than the column — degrades in flow with nothing said, which is `zch2.16`, because it is a placement-time fact and `AddHtml` hands `skipped` back before anything is placed. (`zch2.15`)

- **Text the fallback face cannot draw no longer takes the whole document down.** `doc.AddHtml('<p>При</p>')` threw `Flow: element does not fit in an empty column` — no bytes and no file involved, a plain string was enough. The UA sheet declares `html { font-family: serif }`, which with no registered font folder resolves to Standard-14 Times with WinAnsi; a paragraph whose every character has no WinAnsi code encodes to nothing, measures 0 high, and the flow engine read that as "did not fit here, try the next column". At a column start there is no next column, so it threw — pointing the caller at page geometry when the cause was a missing glyph. **The defect was one word doing two jobs.** A flow element's `measure` reports `fits`, and every producer of it wrote `remainder === null && usedHeight > 0` — conflating *nothing was left over* with *something was drawn*. Only the first is what the engine needs: an element with nothing to draw must be discarded, not retried. `fits` now means nothing left over, and the one consumer that genuinely wanted "and drew something", the keep-with-next lookahead, tests `usedHeight` itself — without that an undrawable heading breaks the page under it, measured as a spurious second page. The fix had to hold for a **chain**: a `<div>` wrapping a `<p>` is a box wrapping a box, and the zero-height verdict propagates up through every one of them, which is why changing the paragraph alone left it still throwing. Affected shapes, all now rendering blank rather than refusing: a paragraph, a nested `div`, bare text, a list item, a block quote, a code block, and any of those followed by content that *is* drawable — which used to be lost with the document. **Not yet reported:** text dropped for want of a glyph is still absent from `skipped`, so a page can come out blank with nothing said. That is `zch2.14`, because the report vocabulary is HTML's while the loss reaches Markdown and hand-built flows equally. Unaffected throughout: a document with `RegisterFontFolder` and a face covering the script. (`zch2.13`)

### Added

- **`doc.Revisions` and `doc.hasIncrementalUpdates` report what an opened file already carries.** A PDF that has been signed, annotated or otherwise appended to holds several revisions, and until now nothing surfaced that. Each `PdfRevision` carries its cross-reference section's offset and, more usefully, the file's byte length as of that revision — so `bytes.subarray(0, rev.length)` IS that revision's complete document, which is how an earlier state is recovered and how a signature's `/ByteRange` is checked against the revision it covers. Oldest first, so the index is the revision number and `[0]` is the document as originally written; a clean, never-updated file reports exactly one. It is read from the `/Prev` walk `readXref` already makes rather than a second scan. The list is empty — deliberately distinguishable from a single entry — for a document authored in memory or one whose cross-reference structure had to be rebuilt, where the chain is precisely what could not be read. (`msdn.4`)

- **`Save({ incremental: true })` appends a revision rather than rewriting the file.** The bytes the document was opened from are preserved verbatim and only the objects that changed are appended, so a signature over the earlier revision stays valid — which is what makes review and annotation workflows on third-party files safe. What changed is decided by re-parsing the original bytes and comparing canonical serializations, so an edit made directly through a public `Dict` handle is caught like any other. The delta is deliberately reachability-blind, the inversion of `Save`'s mark-sweep: an earlier revision still points at the objects a new one supersedes, so nothing may be garbage-collected. Requires a document opened from bytes; refuses encrypted and recovery-opened documents, and refuses to combine with `compressed`, `encrypt`, `linearized` or `streamFilter`. (`msdn.3`)

- **Incremental-update delta computation.** `diffObjects` compares a pristine baseline against the live object map and reports which object numbers a cross-reference update must write, add or free. Equality is byte-equality of the canonical serialization rather than a dirty set maintained at mutation sites: the object model is publicly mutable through `Page.Dict` and its siblings, so a report-based delta cannot be complete, and its failure mode is the dangerous one — an appended revision that silently omits an edit. A serialization diff fails the other way, writing an unchanged-but-reordered object again rather than dropping a changed one. (`msdn.2`)

- **Inline `<svg>` renders.** An `<svg>` in an HTML document draws through the same importer `page.AddSVGObject` uses — paths, gradients, masks, markers, filters and text, all of it — instead of being suppressed and reported, which is what `zch2.7` had to do when its text was leaking into the paragraph flow while the graphic drew nothing. Works on all three `AddHtml` entry points. **"Through the existing importer" turned out not to be free**, and that is the interesting part: `AddSVGObject` takes SOURCE BYTES while the HTML parser produced a DOM, and this library had no DOM-to-markup serializer — the only tree serializer in the repo emits the html5lib debug format for the conformance corpus. So the subtree is serialized back to XML, which has to undo two things HTML tree construction did and which are both silent when missed: an adjusted foreign attribute is stored under a display key with a SPACE (`xlink href`, not `xlink:href`), and element names are already case-adjusted, so `linearGradient` and `viewBox` must be emitted as stored rather than lower-cased the way writing XML from an HTML DOM tempts you to. The output is validated by its consumer — the XML parser is strict — so a serializer bug surfaces as a parse error rather than as a silently wrong drawing. **`svgembed.ts` split** so the import runs from a `Document` alone, with no `Page`: that is what lets it happen while the boxes are being built, which is the only point at which the importer's findings can reach the `skipped` report — `AddHtml` hands that back before anything is drawn, the same timing limit `zch2.14` documented. `AddSVGObject`'s own output is byte-identical, because the builder returns the placement matrix as a closure over the rect rather than baking one in; its whole suite — 39 files, 1090 tests, browser-rendered goldens included — passes unedited. **What the importer could not draw is folded into the same report** as everything else: one `svg` record per finding, `dropped` when nothing rendered and `degraded` otherwise — including for a RASTERIZED subtree, which is a judgement rather than a mapping. The importer is explicit that rasterizing is not a fidelity loss, but it is resolution-bound and its text stops being extractable, so calling it a clean render would hide a real consequence from a caller about to extract text. The closed construct vocabulary does not grow. **An `<svg>` is an ATOMIC, not a block box**, which is the correction that mattered: it is `display: inline` by default, so it never reaches the block-box walk at all, and the first attempt produced no box whatsoever for a top-level graphic. It takes the lone-atomic path an `<img>` already takes, which also means an `<svg>` sharing a line with text stays out of scope for exactly the reason an image does. **Sizing is measured against Chrome rather than reasoned about**, and the headline row is the counter-intuitive one: `<svg viewBox="0 0 100 50">` with no width or height FILLS its container — 800x400 in an 800px container — rather than taking a small default box; the 300x150 default applies only when there is no viewBox to give an aspect ratio. CSS wins over the element's own attributes, and a percentage attribute resolves against the containing block. **Limits:** `<math>` is still suppressed and reported, since there is no MathML importer here; an `<svg>` sharing a line with text is not yet inline; and a filtered subtree still rasterizes, with everything that already implies. (`zch2.12`)

- **CSS floats place, and text wraps beside them.** `float: left` and `float: right` render through all three `AddHtml` entry points instead of being laid out in flow and reported: the box is painted at the channel edge, following content narrows around it and resumes at full width below it, and `clear` drops past it. **Shrink-to-fit is live at last** — `resolveBoxes` has taken a `MeasureFn` since `zch2.3` and *no caller ever passed one*, so an auto-width float came out full width, excluded the whole channel and was indistinguishable from ordinary flow; it now measures min-content and max-content through the same code a table column's auto-fit uses, extracted to a shared leaf rather than copied. `float` leaves the `skipped` report, as `table` did in `zch2.6`. **The engine change is one type, not new machinery.** The issue was filed expecting the latter, but `Render`'s float branch only ever touched four members of `FloatingBox` — `width`, `spacing`, `measure()`, `paintAt()` — so a CSS float joins the existing branch through a structural `FloatContent` that `FloatingBox` satisfies unedited, and there is no second copy of the top resolution, the deferral or the band bookkeeping. A float rides as an optional marker on an ordinary `FlowElement`, which makes **degrading free**: a float the engine declines to place is just an element with a marker it ignores, so it places in flow with its frame and content intact and no fallback rendering path exists to go wrong. `placeElements` gained the same band bookkeeping, so `page.AddHtml` is not the odd one out. **Two pre-existing defects surfaced on the way and are fixed.** A float with a stated width fell through CSS 2.1 §10.3.3's over-constrained rule — which governs normal flow, not floats — and absorbed the whole leftover column into `margin-right`: 326pt for a 150px float in a 601px container, which made its excluded band absurd and drove its own content width negative. And a container's per-child frame wrapper swallowed the float marker, so a float nested in anything (which is every float, since `body` is a container) laid out in flow silently. **Three limits, each deliberate.** A float that does not fit leads the next column WHOLE rather than splitting — correct for every float shorter than a column, and splitting is its own follow-up. Two same-side floats STACK rather than sitting side by side, and the pair is reported: `ActiveFloat.band` is one width from the channel edge and `insetsAt` takes the maximum per side, so side-by-side needs a sum — a change to the band model that `AddFloatBox` shares. And a float taller than a whole column lays out in flow silently, because that is a placement-time fact while `AddHtml` hands `skipped` back before anything is placed. (`zch2.10`)

- **Text a font cannot draw now says so.** With no registered font folder the fallback is Standard-14 with WinAnsi, which has no code for Cyrillic, Greek or CJK — so `AddHtml('<p>При</p>')` rendered a blank page, `skipped` came back empty, and nothing anywhere said why. It is reported now, on all three HTML entry points as a new **`text`** construct, on `AddMarkdown` as `text` or `text:partial`, and on hand-built flow and page text through a new opt-in **`onUndrawable`** option (`Flow.AddParagraph`/`AddHeading`/`AddList`/`AddCodeBlock`/`AddTable`, `page.AddText`/`AddTextBlock`/`AddTable`). Table cells report too, through their own walk — a cell's font comes from the cell→row→table cascade and never passes through the shared flow builders, so a table of Cyrillic would otherwise have stayed silent one construct away from the fix. **`dropped` versus `degraded` is the point of it**: nothing drew is one failure, a word vanishing out of a sentence is a worse one, because the page looks perfectly fine — `'alpha При omega'` drew as `'alpha  omega'` and no test, export or diff could tell you. **The reporting is opt-in for hand-built text and free for HTML and Markdown**, which already had a `skipped` channel promising exactly this; a callback rather than a changed return type, because `Flow.Add*` is chainable, `Render()` returns pages and `AddTextBlock` returns its remainder, and breaking three of the most-used methods in the library buys nothing a sink does not. **Two things were measured rather than reasoned about, and both would have shipped as bugs.** The obvious partial rule — encodable count against codepoint count — fires on `\n`, `\r` and `\t`, which encode to nothing because they are layout structure rather than ink: unfixed, every code block and every hard-broken paragraph in every document carries a report. And `FontDriver.probe` is the wrong primitive for the partial case at all, since the shaped driver counts GLYPHS and Arabic ligatures legitimately produce fewer glyphs than characters — so a shaped block gets the all-or-nothing answer only, and the per-character question goes through each font's own predicate. The construct is named `text` to match what the SVG importer has reported for the same failure since long before this, so the library states one rule across both importers rather than two. **Explicit non-goal:** no fallback face is substituted. We report that Times cannot draw `При`; we do not go looking for a face that can, which would change what documents render rather than only what they say about themselves. (`zch2.14`)

- **HTML that arrives as bytes, with the encoding worked out from the bytes** — `parseHtmlBytes(bytes, { encoding? })`, and `htmlFileToPdf(inputPath, outPath, options?)` in the Node wrappers, the first entry point in this library that reads HTML from a file. A byte order mark decides outright, else the caller's `encoding` (any Encoding Standard label — `windows-1251`, `cp1251`, `Shift_JIS`), else UTF-8 corrected by the document's own `<meta charset>`. The failure it closes is one a caller cannot detect: `readFile(p, 'utf8')` on a legacy page is silent mojibake that flows all the way into the PDF, and the caller is precisely the party who does not know the encoding. **`parseHtml(src)` is untouched** and still takes a string — the new entry is a sibling, because `parseHtml` is what 8,862 vendored cases anchor and it should not move. **There is deliberately no prescan, and that is the decision the whole thing turned on.** HTML's prescan is an optimization for a *streaming* parser: it exists so a browser can begin tokenizing a network response without waiting to see whether a `<meta>` is coming, and it gives up after 1024 bytes. We hold the whole buffer, so tree construction's own change-the-encoding rule reaches the same answer for every document — and reaches it for a `<meta>` past that window, which a browser misses and we get right. What lets the first pass find that `<meta>` at all is that tags are ASCII and UTF-8's decoder is non-fatal, so a windows-1251 body decodes to U+FFFD noise around perfectly intact tag structure. There is **at most one restart**, and that is a proof rather than a limit: the second pass runs with certain confidence, so the rule cannot fire again. **The Encoding Standard's label table is not transcribed** — `TextDecoder` already implements it, all ~230 labels over ~40 encodings, which is why this is ~100 lines and not a table-driven module; measured, `cp1251` and `x-cp1251` resolve to `windows-1251` and `iso-8859-1`/`us-ascii` to `windows-1252`, the standard's deliberate legacy aliases. That borrows one property: legacy decoders are **ICU-dependent**, so on a `small-icu` Node build an unresolvable label is treated as unknown and the current encoding stands — a degrade, never a throw. `htmlFileToPdf` resolves a relative `<img src>` from beside the HTML file, **confined to that directory**: a URL scheme, an absolute path, and anything climbing out with `..` are refused and reported in `skipped`, so the library still fetches nothing. A caller's own `resolveImage` always wins. **Not covered:** a UTF-16 document with no BOM, which §13.2.3.1 leaves implementation-defined and browsers answer with frequency heuristics we decline to guess at. Every rule here is held by hand-built fixtures, because both vendored corpora are string-level by construction and the one case that could discriminate — a comment pushing `<meta charset>` past 1024 bytes — is a *tree* test that asserts only where the element lands. 12 of 13 mutations redden; the thirteenth is recorded in the source as a redundant defence no portable fixture can reach. (`zch2.8`)

- **An image on a line of text.** `<img>` among words renders through `AddHtml` instead of being reported, and the wrapping engine every text producer shares can now place a non-text box in a line. Sized from `width`/`height` where stated, else the image's intrinsic pixels read as CSS px with the aspect preserved; an image wider than the column clamps to it, the rule block images already followed. `vertical-align: baseline`, `top` and `bottom` are honoured for one. **The engine change is the interesting half.** An atomic is a **U+FFFC OBJECT REPLACEMENT CHARACTER** in the concatenated run text — what Unicode defines that character for — so the whole index-based walk, the word units, the UAX #14 break search and the remainder reconstruction work unchanged, and `a<img>b` is one unbreakable word while `a <img> b` is three, which is CSS's own answer, for free. A new pure leaf `linebox.ts` owns the baseline and band arithmetic; **with no image present it collapses to exactly the arithmetic that came before**, which is why the byte-identity fence over eight existing call sites never moved. The subtlest part was the pen: the text emitter writes no per-segment `Td` and relies on `Tj` to advance, so an atomic — which emits no `Tj` — needs an explicit `TJ` kern or the following text overprints the picture. **The limits:** `vertical-align: middle` is *not* implemented and stays reported, because CSS defines it against half the x-height, which the AFM tables do not expose; a lone image in its own block is still a block figure rather than an inline box; and Markdown's `loneImage` restriction is unchanged, lifted in its own follow-up now that the engine exists. New `paragraph({ atomics })` authoring option, taking image bytes. All 18 mutations aimed at the new rules redden something — two only after their fixtures were rebuilt, one of which had been asserting a bound the bug also satisfied. (`zch2.11`)
- **Every construct that does not render now says so, and eight that were silent now report.** The rule `svgdraw.ts` set — an element we cannot render fully names itself and still contributes what it has — was true of tables, images and floats and quietly false of everything else. Probing a live build turned up eight silent cases and one outright loss. **A nested `<table>` inside a cell was losing its text entirely** — `<td>outer<table>…INNER…</table></td>` drew only `outer` — a regression shipped in `zch2.6` and now fixed by flattening the inner cells into the outer one. **`<iframe>` and inline `<svg>`/`<math>` content stops being drawn**, because no browser draws it: an `<iframe>`'s children are, in HTML's own words, "ignored by conforming user agents", and an SVG `<text>` was leaking into the paragraph flow as body text while the graphic drew nothing. **`<object>`, `<video>`, `<audio>` and `<canvas>` children keep rendering** — those genuinely are fallback content a browser shows when the thing cannot load, so the leak policy is per element by what the content *means* rather than one uniform rule that would be wrong in one direction or the other. **An `<input>`'s value is now drawn** where it used to vanish, and a `<select>` draws its selected option only — emitting every option turns a three-choice dropdown into three lines of body text. `type=hidden` and `type=password` draw nothing and report `dropped`: the password refusal follows the rule this library already applies to AcroForm fields, since flattening bakes plaintext into permanent page content where no viewer will ever mask it again. `display: inline-block`, `vertical-align` and padding on an inline box are reported rather than implemented — all three are computed and never read, so the cascade's unknown-property backstop never fired for them. A fragment-only `href` moved off `unsupported` onto the report, cashing in a note `zch2.6` left. **Rendering inline SVG through the existing importer is `zch2.12`.** All 21 mutations aimed at the new rules redden something except one, recorded as uncovered. (`zch2.7`)
- **CSS tables, images and links through `AddHtml`** — `<table>`, `<img>` and `<a>` now render, so two of the three constructs `zch2.5` could only report have left the `skipped` list. A table maps onto the **existing** `flowtable.ts` element rather than a second table implementation, which is what gets it pagination, repeating header rows, `colSpan`/`rowSpan`, per-cell borders and backgrounds, auto-fitted column widths and `/Table` > `/TR` > `/TD` tagging with no new code in the authoring layer — one builder per construct, since three definitions of a table is three chances for them to disagree. A cell's content is built by the **same** function a paragraph's is, so bold, code and links behave identically inside one. `<thead>` becomes the repeating header block and a `<caption>` is emitted as a paragraph above the table, since the authoring layer has no caption vocabulary and dropping it would lose its text. CSS 2.1 §17.2.1's anonymous-box fixup is implemented where it is actually needed — on a div tree given `display: table-*` by CSS, since the HTML5 tree constructor already produces well-formed `table > tbody > tr > td`. An `<img>` that is the only thing in its block renders as a figure: `data:` URIs decode with no setup, and anything else goes to a new **`resolveImage: (src, alt) => Uint8Array | undefined`** option, which is how the library renders pictures while touching neither `fs` nor the network. Links already worked and now have a test fence; what changed is that a **fragment-only `href` gets no link** and is reported instead, because a `/URI` action pointing at `#intro` is a link that looks clickable and does nothing in a viewer — resolving one needs an id-to-destination map built after placement. **The limits, each reported rather than silent:** a cell holding block content (a `<p>`, a nested list) flattens to its text and names itself `table-cell-blocks`, since the authoring layer's cells take runs rather than elements; CSS column widths are not read, so columns auto-fit; four differing cell border edges collapse to one width and colour; an image sharing its line with text is still reported (`zch2.11`); and float placement is still `zch2.10`'s. **Two rules were found unmeasured by the mutation sweep and are now pinned:** a `<td>` inside a `<thead>` is a header — every fixture had used `<th>`, leaving the section half of the rule unreachable — and a cell border's edge set, which the plan had predicted would be uncovered. (`zch2.6`)
- **CSS custom properties and `var()`** — `--brand: #336699; color: var(--brand)` now works through `AddHtml`, including inside a shorthand (`border: 1px solid var(--c)`) and inside `calc()`. Custom properties cascade through all six tiers, honour `!important`, inherit, and are case-sensitive — the one name in CSS that is, so `--Foo` and `--foo` are different properties. **Substitution is token-level and runs before any grammar sees the value,** which is forced rather than chosen: measured against Chrome, `--op: + 5px` with `calc(10px var(--op))` computes to 15px, so a variable is a *fragment* of a value, not a value — which is also why `calc()` and every other consumer needed no change at all. An unresolvable `var()` does not drop the declaration: the property falls back to inherited-or-initial exactly as CSS's invalid-at-computed-value-time rule says, and the failure is **reported** as `undefined-var` or `var-cycle` on the same `unsupported` list that already names unknown properties, so a caller can tell a typo'd variable from a malformed length. **Three rules the obvious implementation gets wrong, all measured rather than reasoned about:** a fallback fires only when the referenced property is *guaranteed-invalid*, never when the substituted result merely fails the property's grammar — so `--x: 10px; color: var(--x, red)` inherits rather than going red; a fallback inside a reference cycle does not rescue it; and a name declared on an element never sees its own inherited value, so `--a: var(--a)` is a self-cycle rather than a read-through to the parent. Cycles are detected on a dependency graph that includes fallback references, and a separate 65,536-token expansion budget catches the billion-laughs shape, which has no cycle at all — **a deliberate divergence**, since Chrome expanded 100,000 tokens and survived, but an unbounded expansion in a library that parses files it did not write is not something to ship. `@property`, `env()` and animation of custom properties remain out of scope. The Blink corpus grew from 18 cases to **22** and 271 comparisons to **320**, and all four new cases agreed on the first generated run. (`zch2.2.7`)
- **CSS `calc()`, `min()`, `max()` and `clamp()`** (CSS Values 4 §10), usable at every length, percentage and number site `AddHtml` understands — `margin-left: calc(25% + 4px)`, `font-size: calc(1em + 4px)`, `width: min(50%, 40em)`. The whole feature is one branch of the value parser, which is why it lands without touching the cascade: a math function is a single component value, so `lengthOf` and `numberOf` gained a branch each and all 43 longhands got it at once. **The model change underneath it is the part worth knowing about:** a length-percentage is now the single shape `A px + B %` rather than "either a px or a percentage", because `calc(100% - 20px)` is neither and CSS Values 4 §10.9 says every such function reduces to exactly that pair. A `calc()` is a sum of products and so always reduces; a `min()`/`max()`/`clamp()` reduces too *unless* a percentage reaches it, since which argument wins then depends on a containing block nobody knows until layout — those alone are carried unresolved and settled against the width, so `min(50%, 60px)` really does pick a different argument in a narrow column than in a wide one. Type checking is enforced rather than assumed: `px + %` is legal, `px * %` is not, division demands a number on the right, and a comparison demands one type across its arguments — which also makes `width: calc(5)` refuse itself, exactly as `width: 5` does, with no rule of its own. An expression we cannot read is reported as an unparsable value rather than dropped, so it stays visible to a caller. **One deliberate divergence from browsers, found by regenerating the Blink corpus rather than reasoned about:** `calc(10px / 0)` is refused here, where Chrome 152 follows Values 4's infinity-and-clamp rule and computes it to 33554432px. An infinite length reaches the stamping layer, which refuses a non-finite rect; a refused declaration falls back to the initial or inherited value, which renders. The cascade corpus grew from 14 cases to **18** and 203 comparisons to **271**, and all five mutations aimed at the new cases redden it. (`zch2.2.6`)
- **CSS `:lang()` and `:dir()`**, the two selectors `zch2.2.2` left out and the first that are user-visible through `AddHtml`. Both are answered from the **DOM** rather than the cascade, and that is the correction the issue turned on: it was filed on the belief that both "need the inherited lang, which is the cascade's rather than the selector engine's", but `lang` and `dir` are HTML *attributes* inherited through parent pointers, and `ComputedStyle` carries neither among its 43 longhands — so `matches()` gained no parameter and the work needed nothing from `zch2.2.3` at all. `:lang(en)` matches `en-US` and not `english`, by RFC 4647 §3.3.2 extended filtering: the match must fall on a subtag boundary, which `startsWith` gets backwards, and a singleton subtag may never be skipped because a one-character subtag begins an extension. `:dir()` honours an explicit `dir`, inherits it, and **resolves `dir=auto` by first strong character** through the existing UAX #9 implementation rather than defaulting it to `ltr` — which would answer wrongly for every Arabic or Hebrew document that uses it — with the scan skipping any descendant that states its own `dir`, and `<bdi>` defaulting to `auto`. An unknown `:dir(sideways)` is *valid and never matching* while an empty `:dir()` is *invalid*, a distinction that costs the whole selector list when reversed. **`:lang()` accepts one unquoted ident, which is narrower than Selectors 4 and was decided by measurement:** the spec allows a comma list of quoted, wildcard-bearing ranges, and regenerating the Blink corpus showed Chrome 152 refusing every one of those forms, `:lang("en")` included — so accepting them would style content no browser styles, since an unsupported selector invalidates its whole list. The corpus grew from 869 to **1,344 match cases** and 8 to 10 specificity contests, with all 238 `:lang()`/`:dir()` cases agreeing on the first run. (`zch2.2.5`)

- **HTML to PDF** — render an HTML document into a flow, into a rect on a page, or a whole document in one call: `flow.AddHtml`, `page.AddHtml`, `doc.AddHtml`. This is the first reachable end of the whole `zch2` stack: the source is parsed by the HTML5 tree constructor, styled through the CSS cascade (a UA sheet transcribed from HTML §15, author `<style>` elements and `style=` attributes, 43 longhands, selectors up to `:has()`), laid out as a CSS box tree with block and inline formatting contexts, used widths per CSS 2.1 §10.3.3 and full margin collapsing, and lowered onto the same flow elements Markdown uses — so it paginates, tags and mixes with hand-built content **with no second layout engine**. Block backgrounds, all four borders and padding are painted, and a box split across a column keeps its side borders while drawing its top and bottom exactly once. Headings become `/H1`..`/H6` under a tagged flow and take part in keep-with-next; a run of `display: list-item` siblings becomes one list, so ordinals run continuously and `/L` > `/LI` > `/LBody` follows. `font-family` resolves against the document's registered font folders first and falls back to the Standard-14 generics (`serif` → Times, `sans-serif` → Helvetica, `monospace` → Courier), so it renders with no setup and improves with `RegisterFontFolder` — note that means an unstyled paragraph is **Times**, because the UA sheet declares `html { font-family: serif }`. `doc.AddHtml` adopts the source's own `<title>` as the PDF title unless given one, which the Markdown entry point cannot do because Markdown has no title construct. **Tables, images and float *placement* do not render yet**: each names itself in the `skipped` report and still contributes its text, so a caller can tell a dropped table from an empty document. (`zch2.5`)

- **CSS `:has()`**, the one selector `zch2.2.2` left out — the relational pseudo-class, with all four relative-selector leads (`:has(p)`, `:has(> p)`, `:has(+ p)`, `:has(~ p)`), correct specificity, and the two refusals CSS requires. An argument is stored as an ordinary complex selector with the implicit anchor **prepended**, so `:has(> div p)` is held as `:scope > div p` and the existing right-to-left matcher does the anchoring, backtracking included; the module gained no second matching algorithm. That matters because the plausible alternative — "does some descendant match `div p`" — is wrong in a way that still renders: it styles every `div` with a `p` anywhere beneath it rather than one whose own **child** `div` holds the `p`. The anchor weighs `[0, 0, 0]`, since Selectors 4 counts a `:has()` as its most specific *argument* and the implicit `:scope` is not something the author wrote — left to the default branch it weighs a phantom class and reports `div:has(> p)` as `[0, 1, 2]`, a plausible number that loses the wrong contests. `:has()` is **non-forgiving** and refuses both a nested `:has()` and a pseudo-element inside one, which invalidates the whole selector list as every other refusal here does; that is the current reading of Selectors 4, after `:has()` was changed away from a forgiving argument list, and headless Chrome confirms it by refusing `div:has(p:has(span))` outright. The Blink corpus was regenerated for this and grew from 549 match cases and 6 specificity contests to **869 and 8, all green with no allowlist** — it corrected nothing this time, which is itself the point: the work is checked against a browser rather than against itself. **The cost was measured rather than reasoned about, and is worse than the quadratic the issue predicted.** The driver is nesting *depth*, not element count: the cascade asks every rule about every element, a `:has()` walks the anchor's subtree, and each candidate then walks back up the ancestor chain. At a fixed 4,000 elements that is roughly quadratic in depth — 31 ms at depth 10, 187 ms at 80, 2.7 s at 320 — and an all-nested chain, where depth *is* the element count, is cubic, at 7.4 s for 1,000 nested `div`s. It ships **unguarded**: real markup nests 10-20 deep, where 4,000 elements cost about 35 ms, nothing throws at any depth, and a visit budget would buy the bound by answering a selector *wrongly* on a large document. The numbers are recorded beside the code and fenced by a test rather than left to be discovered. Not reachable from public API — `cssselect.ts` is exported from no entry point; the box model (`zch2.3`) is its consumer. (`zch2.2.4`)

- **HTML5 fragment parsing, and `parseHtml` is now public API** — the first reachable piece of the HTML parser. `parseHtml(src)` takes a string and returns the node tree, following the WHATWG tokenizer and tree-construction stages; it never throws, because every string is a valid HTML document and the spec defines a recovery for every parse error. **1,830 of the 1,936 vendored web-platform-tests cases now run, all green**, up from 1,634 — the remainder are the scripting flag, processing instructions and `<selectedcontent>`, each excluded by a computed predicate and recorded with its reason. The fragment algorithm itself (§13.4) is implemented and fully tested but deliberately not exported: nothing can call it yet, because the entry points that will render HTML take a PDF target rather than an HTML element and so have no context element to pass. The return type is the tree alone rather than a result object carrying parse errors — those are never actionable for a caller rendering a PDF, and widening a return type later is additive where narrowing is not. Two failing cases on the first full run led to a sweep of the spec for every "fragment context element is" guard: there are exactly four that apply, and three were missing — in-body's `<input>` and `<select>` ignore the token when the context is a `select`, after-body's `</html>` ignores it rather than switching to "after after body" (which would send a following comment to the Document, where a fragment never serializes it), and in-frameset's `</frameset>` never leaves the mode. With this the HTML parser is complete for non-scripted content. (`zch2.1.3.3`)

- **HTML5 `<template>`**, the last insertion mode the parser was missing. The "in template" mode (HTML Standard §13.2.6.4.16) and the stack of template insertion modes beside it, plus a template's content fragment — a real node in the tree rather than an extra children array, because a template's content is deliberately not part of the document and nothing that walks the document should walk it. **1,634 of the 1,936 vendored web-platform-tests cases now run, all green**, up from 1,524, and `htmltree.ts` now implements every one of the 21 insertion modes the spec defines. It also fixes a defect shipped in `zch2.1.2` and invisible until now: foster parenting searched the stack for the last *table* where the spec says the last *template or table*, so stray content inside `<template><table>` fostered past the template entirely. **Three more rules the corpus caught that the design did not name** — in-body's end-of-file is the only place outside "in template" that consults the mode stack, and is the whole reason an unclosed `<template>` still gets a `<body>`; in-body's `<html>` and `<body>` start tags ignore the token outright when a template is open, rather than writing its attributes onto the real element; and foster parenting has to accept a content fragment as a table's parent. Two spec branches are deliberately absent and documented as decisions rather than gaps — declarative shadow DOM, which is gated on a parser flag no non-browser sets, and the insertion-target machinery behind a template's `for` attribute, which nothing reads; the corpus contains zero cases touching either. Still not reachable from public API — `parseHtml` ships with fragment parsing in `zch2.1.3.3`. (`zch2.1.3.2`)

- **HTML5 foreign content**, so an inline `<svg>` or `<math>` subtree parses into its own namespace instead of silently into the HTML one. The rules for parsing tokens in foreign content (HTML Standard §13.2.6.5), the four adjustment tables that fix the case of SVG element and attribute names and turn `xlink:href` into a namespaced attribute, the two integration-point predicates that decide when an HTML insertion mode resumes inside a foreign subtree, and the breakout list that pops out of one on an HTML block start tag. **1,524 of the 1,936 vendored web-platform-tests cases now run, all green**, up from 1,317. The self-closing flag is read for the first time in the parser's life: no HTML element's parsing depends on it, but `<svg/>` is an empty element while `<svg>` swallows the rest of the document — and a NUL is inserted as U+FFFD here where "in body" ignores it, one `case` label apart. **The corpus caught a rule the design and the plan both missed**, which is why such fixtures are vendored: every "pop until an element with this tag name" in the spec means an *HTML element* with that tag name, and `<td><svg><td>` puts an SVG `td` above the HTML one — so a name-only match stops at the wrong element and strands the entire SVG subtree on the stack. One vendored case (`namespace-sensitivity.dat`) failed on the first full run and nothing else did. Still not reachable from public API — `parseHtml` ships with fragment parsing in `zch2.1.3.3`. (`zch2.1.3.1`)

- **HTML5 tree construction**, the second piece of HTML→PDF conversion. The non-template insertion modes (HTML Standard §13.2.6), the stack of open elements with its distinct scope predicates, the active formatting elements with the Noah's Ark clause, the adoption agency algorithm that rescues misnested markup, and foster parenting — over the tokenizer that landed in `zch2.1.1`. Anchored by **1,317 web-platform-tests cases, all green**, with no allowlist: every in-scope case runs and the bucket counts are asserted separately, so a case cannot be reclassified to dodge a failure. The corpus is WPT's rather than html5lib's because html5lib-tests no longer carries tree-construction at all: its README records that the tests "are now solely maintained on web-platform-tests". **The corpus corrected the spec reading this work was designed against**, which is why such fixtures are vendored: the HTML Standard has *removed* the "in select" and "in select in table" insertion modes (the customizable-select change), so a `<select>`'s content is now parsed by "in body", and "select scope" is gone — `select` has moved into the *default* scope's terminator list, a reversal, since select scope used to be inverted. Seventeen vendored cases fail against the older reading. Two disagreements are recorded rather than papered over: processing instructions, where WPT and our pinned tokenizer oracle are on different sides of a spec change and we follow the tokenizer's (86 cases, `zch2.9`), and `<selectedcontent>`, whose expected tree holds text the *element* clones in from the selected `<option>` rather than anything a parser puts there (4 cases, `4h3p`). Still not reachable from public API — `parseHtml` ships with foreign content in `zch2.1.3`, because without it an inline `<svg>` parses into the HTML namespace and produces a tree that is wrong silently rather than loudly. (`zch2.1.2`)

- **A conformant HTML5 tokenizer**, the first piece of HTML→PDF conversion. A literal transcription of the WHATWG state machine (HTML Standard §13.2.5) — every state named as the spec names it, both character-reference forms, the alternate content models, and the full parse-error vocabulary with line and column — anchored by the official html5lib-tests tokenizer suite that browser engines share: **7,032 cases, all green**. It **never throws**: every string is a valid HTML document, since the spec mandates a recovery for every parse error by construction, so damage is reported as values on `errors` rather than by refusing the input. That is CommonMark's rule here and the exact opposite of `parseXml` one directory away, which is worth knowing before anyone "fixes" the difference. The bundled entity table gained the **106 names HTML5 matches without a trailing semicolon**, which turns out to be a spelling permission rather than a wider table — every one of them is already a semicolon key with an identical value — so `?a=1&copy=2` keeps its query string in an attribute while the same bytes in text give `©`; CommonMark reads the values and never the permission, and its 652 cases are the fence that its output did not move. **The suite corrected two rules this repo had asserted the wrong way round in its own tests**, which is the whole reason such fixtures are vendored: columns count UTF-16 code units rather than code points, so an astral character advances by two; and `cdata-in-html-content` is reported at the last character of the `[CDATA[` it consumed while `incorrectly-opened-comment` is reported at the one character it merely peeked. Both hand-written tests had passed, because both halves were ours. Not yet reachable from public API — tree construction is next, and `parseHtml` arrives with it. (`zch2.1.1`)

- **CCITT Group 4 encoding, for bilevel TIFF** — `encodeG4` (ITU-T T.6) and `encodeTiff(frames, { compression: 'g4' })` over a new `kind: 'bilevel'` frame, 1 bpp packed with 1 = black. This is the coding fax and document-archival toolchains expect to read, and it completes the symmetry with `ccitt.ts`, which has decoded G4 since the beginning. The code **tables are not transcribed twice**: `ccitt-tables.ts` already owned T.4's run-length codes and T.6's mode codes for the decoder, and the encoder imports them, as it imports `findB1Index` — "which changing element is opposite in colour to a0" is one question, and a second copy is how two halves come to disagree about a code no round trip through our own pair would ever reveal. G4 **refuses a frame that is not bilevel** rather than thresholding, because choosing a threshold is a decision about the image the caller did not ask us to make; that also means `ToImage({ format: 'tiff', compression: 'g4' })` refuses, a rendered page being 8-bit RGB. **Two things measured rather than claimed.** The original issue text said `ccitt.ts` already coded G4 — it decodes only, which is why this was split out of the TIFF encoder in the first place. And the claim that G4 beats Deflate did not survive measurement: on synthetic bilevel pages Deflate wins outright without vertical coherence and the two come within 2% with it, so the test asserts compression against the raw bitmap instead. Real scans favour G4 more than any fixture we can synthesize, but no real fax TIFF is vendored here, so the reason to write G4 is what other toolchains expect to read, not a size win we can demonstrate. (`vk5h.7`)

- **`doc.AddImagePages()` turns an image file into pages** — a multi-frame TIFF, which is how a scanned or faxed document arrives, becomes one page per frame; a single-frame JPEG, PNG or BMP becomes one page, which is the ordinary image-to-PDF operation and previously had no entry either. `frames` selects a subset (0-based, normalized ascending and deduped like every other page selection here) and `dpi` sizes the pages, defaulting to 72 so one pixel is one point — a 300-DPI scan passed `{ dpi: 300 }` gets pages in real inches. The expansion happens at **add** time rather than on save, which is where Java does it: this library's `Save()` is a pure function of the live model, so creating pages during serialization would make the page count depend on when you looked and would put a decoder inside the writer. A frame that will not decode costs **its own page and nothing else** — it is reported in `skipped` with the decoder's reason, so a partly-corrupt fax still yields the pages that survive; only a file where no frame at all decoded throws, there being nothing to hand back and silence looking like success. (`vk5h.6`)

- **`page.ToImage` can emit BMP and GIF** — the last two of Java's five raster devices, closing that gap. `{ format: 'bmp' }` writes an uncompressed 24-bit `BI_RGB` bitmap: the one encoding every reader in existence opens, chosen over a palette because a palette would mean quantization BMP does not need. `{ format: 'gif' }` writes a GIF89a, and the **quantizer is the interesting part** — an image with at most 256 distinct colours is passed through **exactly**, so a page of text and flat fills round-trips losslessly and only a photograph or a gradient reaches the median cut. That is why GIF is usable for rendered documents at all rather than being merely lossy, and it is stated in the option docs as the issue asked. Both are opaque-only and refuse `background: 'transparent'`, following JPEG rather than TIFF: 24-bit BMP has no alpha, and GIF has index transparency rather than an alpha channel, so honouring it would mean sacrificing a palette entry — a decision about the image nobody asked us to make. Two traps worth naming: GIF's LZW is **not** the LZW in `lzw.ts`, which is PDF's — the GIF coder is LSB-first with a palette-derived root size and length-prefixed sub-blocks, so reusing the existing encoder would have produced a structurally valid file that decodes to noise; and BMP stores rows **bottom-up**, the opposite of the samples this library holds, which when wrong yields a mirrored image that reads as a plausible picture rather than a fault. (`vk5h.5`)

- **`doc.ToTiff()` writes a page range as one multi-page TIFF** — the entry that actually closes the archival, fax-gateway and scanning-pipeline case, which the per-page encoder could not: encoded TIFFs cannot be concatenated, so a caller looping over `page.ToImage({ format: 'tiff' })` had no way to combine the results, and every frame has to reach a single `encodeTiff` call. `pages` takes an explicit 1-based list or a `"1-5,8,12-"` range string through the same `pagerange.ts` resolver `Overlay` and the decoration API use, so a list is normalized ascending and deduped; the remaining options are `ToImage`'s and apply to every frame, and `background: 'transparent'` is honoured, TIFF being able to carry alpha where JPEG cannot. An empty selection is refused **in `ToTiff`'s own terms** rather than by the encoder, which would otherwise report in terms of a function the caller never called — the real mistake is a page selection that matched nothing. (`vk5h.4`)

- **`page.ToImage` can emit TIFF, and `encodeTiff` writes multi-page TIFF** — `ToImage({ format: 'tiff' })` encodes the rendered page as a baseline strip TIFF, Deflate-compressed by default (`{ compression: 'none' }` writes the samples verbatim). The new `tiffencode.ts` is the writing counterpart to the `tiff.ts` reader and is pure — bytes in, bytes out, no `Document` — and it takes a LIST of frames rather than one, because a multi-page TIFF is not a different writer but the same IFDs with their `nextIFD` pointers chained; `encodeTiff` is exported so that contract is usable now, with the `doc.ToTiff()` entry to follow. Every choice is made from the set `tiff.ts` already decodes, so a file this library writes is one it can read back. Unlike JPEG, TIFF **can** carry alpha, so `background: 'transparent'` is honoured here through an unassociated `ExtraSamples` rather than refused — which is what makes the JPEG refusal a property of that format rather than a blanket rule. Rows are split into strips against a 64 KB budget instead of one image-sized block. **Not included:** CCITT G4, which the issue originally assumed was nearly free because `ccitt.ts` handles G4 — it decodes only, and a T.6 encoder is its own piece of work, now tracked separately. G4 is what makes a bilevel scan small, so a scanned-document TIFF written today is larger than a fax-toolchain one. (`vk5h.3`)

- **`page.ToImage` can emit JPEG** — `ToImage({ format: 'jpeg' })` encodes the rendered page through the library's own baseline JPEG encoder, with `quality` (1..100, IJG scale, default 75) selecting the trade. For a page of scanned or photographic content this is the format that belongs on the wire, and it was previously reachable only by rasterizing to PNG and re-encoding elsewhere. `quality` is read by lossy formats only and documented as ignored by PNG, so one options bag can be carried across formats without stripping keys. The **decision this raised**, recorded because both answers are defensible: JPEG has no alpha channel, so `{ format: 'jpeg', background: 'transparent' }` is a contradiction, and it now **throws** rather than quietly compositing onto white. Compositing would return a perfectly valid file, which is precisely what makes it the worse answer — the caller's transparency request would vanish with no signal, and `ToImage` returns bytes with no report channel to carry one, unlike `AddSVGObject`'s `skipped`. Refusing is also the reversible choice: relaxing it to composite later is additive, where tightening a silent composite into an error would break callers. The error names both options and says which to change. Internally the RGB conversion is now shared by both encoders rather than living inside the PNG path, so the two cannot disagree about it — the PNG byte-identity fence from `vk5h.1` is what proves that refactor moved nothing. (`vk5h.2`)

- **`page.ToImage` takes an explicit `format`, and refuses one it cannot encode** — the first step of widening raster output past PNG, which is today the only encoding `ToImage` can produce. `format` defaults to `'png'`, so nothing a caller wrote before changes and the emitted bytes are unmoved; what is new is that the option *exists*, that `ImageFormat` and `IMAGE_FORMATS` are exported so a caller can discover what is supported, and that an unrecognised value now throws `UnsupportedFeatureError` naming it. That refusal is the point of the change rather than a side effect: TypeScript already stops the mistake at the call site, but this ships as JavaScript too, and PNG bytes silently returned for `format: 'jpeg'` get written under an extension no viewer opens — a corrupt file, where an error is merely an inconvenience. The check runs before the render, so a refused call does no work. `ImageFormat` is a **closed union** rather than a wide `string` precisely so each encoder that follows widens it, which is additive; and the PNG path is fenced by a recorded hash of a known page's bytes, since a test that renders the same page twice through one encoder cannot notice that encoder changing. (`vk5h.1`)

- **The package is publishable to npm as public** — `@asposefoss/pdf` is scoped, and a scoped package publishes private by default, so `publishConfig.access` is now `public`. The manifest also gained the metadata a public package is read by: `license` (**MIT**, matching every sibling in the [aspose-pdf-foss](https://github.com/orgs/aspose-pdf-foss/repositories) org), `author`, `repository`, `homepage`, `bugs` and `keywords`, plus a `LICENSE` file. A `prepublishOnly` hook runs typecheck, the full suite and the build before anything leaves the machine — `dist/` is gitignored, so a publish without a build is the failure mode this guards. The tarball ships `dist/`, the README, both licence files and `THIRD-PARTY-NOTICES.md`, which is new: `dist/std14data.js` embeds the Standard-14 substitute outlines, and those fonts carry their own terms — Liberation under SIL OFL 1.1, and URW Standard Symbols PS / D050000L under AGPLv3 with the font exception that covers embedding them in a generated PDF. The library's own code is MIT; the notices say which parts are not, and how to rebuild the table without the URW faces. (`j2qu`)

- **Rich text (`/RC`, `/RV`) can be read and searched as text** — both entries hold an XHTML fragment rather than a string, and everything that read them got markup. Searching a note for the words a reader actually sees found nothing, while searching it for `p` or `body` matched a tag name; `RichTextValue` handed callers the same markup. `richTextToPlain` is the new reducer, `Page.SearchAnnotationText` now covers `/RC`, and a text field gains `RichTextPlain`. It is a **sibling** of the raw read rather than a change to it, and that was forced rather than chosen: FDF/XFDF round-trips both entries verbatim, so redefining `RichTextValue` would have silently corrupted every export. The block rule is stated because both ways of getting it wrong are silent and opposite — concatenating everything turns `<p>a</p><p>b</p>` into `ab` so a query for `ab` matches text that was never written, while separating every sibling turns `<p>a<b>x</b>y</p>` into `a x y` so a query for `axy` stops matching text that is there. Malformed markup yields nothing for that entry rather than throwing or falling back to the source, so one bad fragment cannot cost a page its search. Note `AnnotationTextKey` gained `RC`: additive at runtime, but source-breaking for a caller switching exhaustively on it. (`k2k5`)

- **A composite font measures a CID its `/W` omits from the embedded program** — `imxw.4` gave simple fonts their advances from the embedded program where `/Widths` could not answer, and composite fonts were left out on the grounds that `/DW` supplies a real default of 1000. That reasoning had a hole: `/DW` was read as `?? 1000`, which collapses *"the font says 1000"* into *"the font says nothing"* — the same distinction this library already draws for `/MissingWidth`, and for the same reason. The rule is now symmetric across both halves of the font model. A width stated in `/W` wins; an **explicit** `/DW` wins over the program, including a deliberate `/DW 1000`; and an **absent** `/DW` leaves 1000 as a spec default the producer never stated, so the program — which is embedded in the file and knows — answers first, with 1000 as the last resort. This reaches `GetText`, `GetTextFragments`, `ToImage` and `ToSvg` alike. The CID→glyph rule that makes it possible (`/CIDToGIDMap`, then a CID-keyed CFF charset, then identity) moved into the module that already owns "which glyph does this code select", so rendering and measurement can no longer disagree about which glyph a CID picks — they were separate copies before. (`e5j5`)

- **HTML export embeds Type 1 (`/FontFile`) programs as `@font-face`** — `ToHtml({ mode: 'fixed', fonts: 'embed' })` inlined `/FontFile2` and `/FontFile3` programs as WOFF but degraded a Type 1 to a mapped CSS family stack, so a document whose text was set in an embedded Type 1 rendered in a substituted face with different metrics. It is now converted to OpenType-CFF through the same path `AddFont` uses for a `.pfb`, so glyphs and advances match the PDF. Hinting is dropped, as it is there and for the same reason. Note what had to be got right and is invisible when wrong: the conversion **renumbers glyph ids** so `.notdef` is first, as CFF requires, while the cmap this export builds is keyed by ids from the Type 1 program's own numbering — a font listing `.notdef` last shifts every glyph by one, and since both numbers are valid glyph ids nothing errors, the page simply renders each character as its neighbour. `embed` and `embed-all` treat a Type 1 alike, there being no `OS/2` table and so no `fsType` bits to honour. (`m9on`)

- **A macOS `.dfont` suitcase can be embedded, and found by family name** — a `.dfont` holds ordinary sfnt faces inside a Macintosh resource-fork structure, so `parseSfnt` rejected one outright and `RegisterFontFolder` found nothing in a folder of them. Both work now, and a multi-face suitcase — the common Mac shape, with regular, bold and italic in one file — resolves each face separately through the same `{ weight, italic }` matching a folder of separate files gets. Two things made this smaller than it looked. A `.dfont` is a *data-fork* font: it keeps resource-fork-*format* bytes in the ordinary data fork, which is the whole reason the format exists, so there is no macOS-specific path handling anywhere. And a face needs no reassembly — each `sfnt` resource is a complete, self-consistent font whose table offsets are relative to its own start, so extraction is a view onto the bytes rather than a rebuild of the kind a `.ttc` needs. Detection is **structural**, because unlike every other container here a `.dfont` carries no signature at all: it opens with a raw offset, so the walk that finds the faces is the test that the file is one. That is what lets a classic suitcase which has lost its extension still be found, the same miss `l1my.4` closed for bare sfnt files. (`l1my.6`)

- **A Type 1 (`.pfb`/`.pfa`) font can be embedded, and found by family name** — `AddFont` was `parseSfnt`, which accepts sfnt, WOFF, WOFF2 and a `ttcf` collection and nothing else, so a Type 1 program could not be embedded at all; and because the folder index could not read one either, a `.pfb` in `/usr/share/fonts` — which several Linux distributions still ship — was invisible to `LoadFontByName`. Both work now. The conversion turned out to need no charstring transcoder: the interpreter this library already uses to render an *embedded* Type 1 produces outlines as M/L/C/Z cubics in glyph units, which is exactly the Type 2 charstring vocabulary, so the outlines are re-emitted as deltas and assembled into an OpenType-CFF font. That happens inside `parseSfnt`, before anything else sees the bytes — the same placement WOFF reconstruction and `.ttc` face extraction already use — which is why subsetting, `/FontFile3`, Identity-H emission, `/ToUnicode` and family-and-style matching all work with no special case anywhere. **Hinting is lost**, and deliberately: outlines carry none, and preserving them would mean implementing a second charstring grammar that differs from Type 2 in every stack-clearing operator. The cost is a little stem regularity at small sizes in some viewers; it is stated here because a caller comparing output against another producer would otherwise notice and wonder. Indexing stays cheap — a Type 1's cleartext header sits at the very start of the file, so finding one by name reads a prefix and touches no glyph data. (`l1my.5`)

- **A font folder scan no longer hides a font whose file name lacks an extension** — the walk filtered candidates by extension (`.ttf`, `.otf`, `.ttc`, `.otc`) before opening anything, so a font stored without one was invisible to the index even though the magic check would have accepted it: `LoadFontByName` reported the family absent, indistinguishable from "this machine has no such face". A font checked into a repo or unpacked from an archive routinely loses its extension, which made this a real miss rather than a theoretical one. Files with **no extension at all** are now opened and judged by their magic, at essentially no cost — a font directory holds essentially none of them, and one that is not a font costs a single partial read. A dotfile is deliberately *not* treated as extensionless (`.DS_Store` has its dot at index 0), so it stays skipped. For a font stored under some other extension entirely there is `RegisterFontFolder(dir, { sniff: true })`, which widens the scan to every file in the folder; it is opt-in because pointing that at a general asset folder opens every image and blob in it, which is exactly the cost the partial-read index exists to avoid, and `RegisterSystemFonts()` therefore never sniffs. `sniff` is sticky-on and does not move the folder: re-registering an already-held path with it upgrades that folder in place, keeping the documented guarantee that a helper registering on every call cannot perturb lookup order. (`l1my.4`)

- **A font can be asked for by weight and slant, with a family fallback chain** — `LoadFontByName` took a family name and nothing else, so a caller who wanted Roboto Bold had to know which file held it; the rule where a family had several faces was a tie-break preferring a plain one, which is a sensible default and no way to ask for anything else. It now takes `{ weight, italic }` and resolves them by the published [CSS Fonts 4 §5.2](https://www.w3.org/TR/css-fonts-4/#font-style-matching) rule — slant first, then the desired-weight walk — so a folder of nine Roboto weights is nine reachable faces rather than one. Citing §5.2 rather than inventing a rule matters here: the ordering it specifies is not the obvious one, and **slant outranks weight**, so asking for bold italic of a family holding Regular, Bold and Italic gives the **Italic** face, not the Bold one. `family` also accepts a list, which is a preference chain over **families**: the first name any indexed face belongs to wins outright and style matching then runs inside it, so `['Arial', 'Liberation Sans']` at weight 700 returns Arial Regular on a machine whose Arial ships upright only, and never consults Liberation Sans — a style detail must not silently override the order a caller stated. Degradation inside a family is silent, as it has to be, but `EmbeddedFont` exposes nothing about the face it holds, so **`ResolveFontByName`** is new beside it: the same selection, reporting the family, subfamily, derived weight and slant, path and face index it *would* load, plus whether the request was met exactly, without loading or embedding anything. Nothing new is read from disk for any of this — the folder index already recorded every field, so `l1my.1`'s partial-read cost model is untouched. The old prefer-a-plain-face tie-break is subsumed rather than replaced, being what resolving at weight 400 upright already does, and its tests carried over unedited as the fence for that claim. (`l1my.3`)

- **`LoadFontFamily` gives Markdown real emphasis from a system font** — `AddMarkdown` selects emphasis from a four-face family, and an embedded face derived nothing: bold and italic fell back to the regular face, so `**bold**` rendered identically to its surroundings and the document said something it did not mean. `doc.LoadFontFamily('Roboto')` returns the four faces in the shape `AddMarkdown({ style: { font } })` already takes. A slot is filled only when the chosen face actually plays that role and left absent otherwise, which is deliberate rather than incomplete: filling it with the regular face would give a one-weight family four faces that are one face, where an absent slot routes through the documented fallback and renders the same by a route a reader can follow. The bold slot is a bucket rather than an exact test, so a family shipping Semibold and no 700 has a bold face — it is the only heavier face there is — while resolving that family at 700 still reports `exact: false`, because the caller asked for 700 and did not get it. (`l1my.3`)

### Changed

- **BREAKING: the package is named `@asposefoss/pdf`** — it was `aspose-pdf-foss-for-typescript`, and every import specifier changes with it: `import { Document } from 'aspose-pdf-foss-for-typescript'` becomes `import { Document } from '@asposefoss/pdf'`. Nothing else moves. The public API, the entry point (`dist/index.js`), the type declarations and the module format are untouched, and no module under `src/` imports the library by its own name — the internal specifiers are all relative — so the rename reaches the manifest and the documentation and nothing else, which is why it lands with no code change and no test change. There has been no published release under either name, so nothing installed needs migrating; only checked-in source that spelled the old string does.

### Fixed

- **The built package resolved to a file that did not exist** — `package.json` declared `main: "dist/index.js"` and `types: "dist/index.d.ts"`, but `npm run build` compiled through `tsconfig.json`, whose `include` is `src`, `test` and `examples` with `rootDir: "."`. `tsc` therefore emitted `dist/src/index.js` and, alongside it, the whole compiled test suite and examples. Nothing in this repository noticed, because every test imports by relative path and never through the package entry — the defect was only ever reachable from an install. `npm run build` now goes through a new `src`-only `tsconfig.build.json` with `rootDir: "src"`, so the entry lands where `main` points, and a `clean` step precedes it so a stale `dist/src` cannot survive. `npm run typecheck` still uses the original config, which is what keeps the tests typechecked. Verified by packing the tarball, installing it into an empty project and round-tripping a document through the public entry point rather than by inspecting the output tree. (`j2qu`)

- **Removing an image now takes its whole placement group, not just the draw** — the cut walked back over `cm` and nothing else, so an image wrapped the way real producers actually write one — `q /GS0 gs 100 0 0 100 0 0 cm /Im0 Do Q`, or with a `re W n` clip — lost only its `Do`, leaving an inert `q /GS0 gs … cm Q` behind. Nothing rendered wrong, since the `Q` restores whatever the `q` set, but the leftover kept `/GS0` **referenced** — so `Remove({ sanitize: true })` could not prune an ExtGState that only the removed block had used, and the same residue accumulated through redaction. The walk now crosses any operator that marks nothing: graphics state, colour, and path construction and clipping. It is an allowlist, so an operator nobody has classified still stops the walk and degrades to the old behaviour, which is always safe; and every painting operator stays out, which is what makes the path ops safe to cross at all — `re W n` is taken with the group while `re f` is not, the terminator being the only difference. Marked content (`BDC`) also stops it, deliberately: cutting one changes what an optional-content group covers rather than leaving residue. (`5ttj`)

- **Inline (`BI…EI`) images render** — `page.ToImage` and `page.ToSvg` drew nothing at all for an inline image written with the abbreviated keys 32000-1 Table 93 mandates: `/W`, `/H`, `/CS`, `/BPC`. The interpreter wrapped the raw `BI` dict into a synthetic image stream and handed it to the backend, where every decoder reads full names — so the image decoded to nothing, drew nothing, and raised no error. Table 93 permits both spellings and the FULL one already worked, which is precisely why nothing caught it: two spellings of one construct behaved differently, and only the one real producers emit was broken. The normalizer that fixes it already existed for redaction (`inlineImageToStream`, expanding keys, colour-space names and filter abbreviations alike); it now lives in its own leaf so the renderer, the redactor and the inline-image editor share one reading of an inline dict rather than three. A side effect worth naming: `ConvertToGrayscale`'s pixel oracle documented that it could not see the inline-image pass, because no inline image rendered. It can now — measured by disabling that pass and watching the oracle redden — so the conversion gained end-to-end coverage it had been recorded as lacking. (`6dud`)

- **Exported images keep their transparency** — `ToSvg`, `Document.ToHtml`'s semantic mode, `ToMarkdown`, `ToDocx` and `ToEpub` all reach images through one encoder, and it had no alpha handling of any kind: not `/Mask` in either form, and not `/SMask` either. Every soft-masked or stencil-masked picture came out fully opaque — a cut-out logo arriving as a rectangle with its background filled in. `page.ToImage` has honoured `/SMask` all along, so the two renderers disagreed about the same document, silently and in opposite directions. The fix gives them one owner: `decodeImageRgba` moved out of the rasterizer into its own module, since three unrelated consumers want "image decoded to RGBA" and only one of them renders — reaching it through `raster.ts` would have made a Markdown export pull in the glyph outliner, the blend modes and a megabyte of bundled font outlines to produce a picture. A masked image is now encoded as an RGBA PNG. That means a **soft-masked JPEG changes media type**, because JPEG cannot carry alpha at all: it is re-encoded rather than passed through, and for a photograph the PNG is several times larger. Only images that were already wrong pay that — an unmasked JPEG still passes through as its original bytes, so no existing export's output moves by a single byte. (`2pgr`)

- **A masked image no longer renders opaque** — `page.ToImage` honoured `/SMask` and `/ImageMask` but ignored the `/Mask` entry in **both** of its legal forms, so every image masked by a colour key or by a stencil rendered with its masked-out pixels fully painted. Transparency is now a three-step fallback: `/SMask`, then a stencil `/Mask` stream, then a colour-key `/Mask` array. Only one form of `/Mask` can be present, since they are one entry, and `/SMask` outranks both — it is the richer mask and 32000-1 makes the two mutually exclusive anyway. A stencil is read with `/ImageMask`'s own polarity, sample 0 painting under the default `/Decode [0 1]`, and its `/Decode [1 0]` is honoured: ignoring that renders the precise negative of the intended transparency, which looks deliberate rather than broken. The colour-key rule moved to a leaf shared with the grayscale converter, so a greyed document cannot mask differently from the original — which is now asserted directly, by keying an image, converting it to grayscale, and checking the same pixels stay masked afterwards. That round trip is what `10u9.7`'s conversion could never show, since nothing rendered either form. It reaches `ToImage` and the raster backdrops behind `Document.ToHtml({ backdrop: 'raster' | 'page' })` and `ToDocx({ mode: 'textbox' })`. **`ToSvg` is unaffected and still drops the mask**, along with `/SMask`: its images go through a separate path that has no alpha handling at all, tracked as its own defect. (`10u9.12`)

- **A real progressive JPEG now opens at all** — `decodeScan` looked up both Huffman table classes for every scan component *before* reading the scan's `Ss`/`Se` spectral selection, so it could not yet know which class that scan referenced, and threw `JPEG: missing Huffman table` when either was absent. A progressive scan codes either the DC coefficient or a band of AC coefficients, never both, and T.81 G.1.1.1 lets it name a table it does not use — so a producer is free not to have sent that table yet. mozjpeg, libjpeg and every other real encoder open a progressive file with a DC-only scan and transmit the AC tables afterwards, which means **every** progressive JPEG was refused at its very first scan. It bit `page.ToImage`, `ToSvg`, image extraction, TIFF input and grayscale conversion alike, and the file simply failed to decode rather than decoding wrongly. Sequential frames still require both classes, which is what they always reference, so nothing else moves. Nothing caught it because the suite's only progressive coverage was a stream our own test helper built, and a helper declares every table up front — the shared-convention class that `test/fixtures/` exists for. Found on the first run of `test/fixtures/jpeg/testorig-prog.jpg`, added in the same change from libjpeg-turbo's own `testorig.ppm`. (`10u9.6`)

- **A JPEG whose components are already RGB is no longer colour-mangled** — a three-component JPEG carrying SOF component ids `'R'`, `'G'`, `'B'` (82/71/66) and no Adobe APP14 marker is already RGB, and `decodeJpeg` was applying the YCbCr inverse transform to it anyway. The result was not subtly off: red and blue decoded pinned near zero, so the picture arrived as a green wash. The test is libjpeg's own — `jpeg_default_colorspace` reads those ids the same way — and an Adobe marker still outranks them, since that states the producer's intent explicitly. It bites any `DCTDecode` image written that way, so it reached `page.ToImage`, `ToSvg` and image extraction as well as TIFF input. Found by the real-producer TIFF fixtures added in the same change, on their first run: libtiff writes exactly this shape for a JPEG-compressed TIFF whose photometric is RGB, and nothing built by our own test helpers ever does — which is the entire reason that fixture class exists. (`10u9.9`)

### Added

- **A face can be taken from a `.ttc`/`.otc` collection** — `AddFont`/`AddFontFile` accept a collection with `{ faceIndex }` (default 0), and `LoadFontByName` finds each of its families by name. Collections were skipped whole before, so a machine whose only copy of a family lived in one reported it absent — which on macOS is most of the system faces. The design decision that matters is invisible from outside: a face is **extracted into a standalone sfnt** rather than read where it lies. A collection's per-face table directories already hold absolute file offsets, and `SfntFont` resolves tables by absolute offset into its own bytes, so pointing a face at the collection decodes perfectly in about five lines — and would mean the CFF whole-embed fallback put *every face of a 40 MB system collection* into the PDF as one OpenType program. Extracting costs a copy of one face's tables and keeps collections invisible to subsetting, embedding, cmap and glyph access alike. Indexing still reads collections **in place**, face by face, so the partial-read cost model survives: extraction happens only when a face is actually loaded. (`l1my.2`)

- **A font can be loaded by family name** — `doc.RegisterFontFolder(dir)` and `doc.LoadFontByName('Liberation Sans')`, with `doc.RegisterSystemFonts()` adding the platform's own font directories. Until now `AddFont` took font **bytes** and nothing else, so a caller who wanted a named face had to locate and read the file themselves. Matching is exact, case-insensitive and whitespace-trimmed, against the typographic family (name ID 16) where a font states one and the family (ID 1) otherwise; where several faces share a family, one that is neither bold nor italic wins, then registration and directory order. That last rule is a **tie-break, not style selection** — choosing between weights on request is a separate piece of work — so `LoadFontByName('Arial')` will not hand back Arial Bold. Two decisions are worth knowing because a caller would otherwise meet them by surprise. The system directories are **opt-in**: searching them by default would let one program build different documents on different machines, and the failure would surface at `Save` as a missing face rather than at the call. And a miss returns **`undefined`** rather than throwing or quietly substituting a Standard-14 face, because "this machine has no Arial" is an ordinary outcome and a silent substitution renders the document in metrics and glyphs the caller never chose. Nothing here throws: an unreadable file, a malformed font, a `.ttc` collection and a registered folder that does not exist are all skipped. Underneath, folders are indexed lazily on first lookup and cached for the process, and each candidate is read **partially** — header, table directory, then only the `name`/`head`/`OS/2` byte ranges — because a system font folder holds thousands of faces and reading whole files would turn one lookup into hundreds of megabytes of I/O. Requesting one family twice returns the same handle, so the font is embedded once however often it is drawn. `.ttc` collections are not yet read. (`l1my.1`)

- **`ConvertToGrayscale` converts a colour-key `/Mask` instead of refusing the image** — the last construct the pass reported in `skipped`. The refusal was well-founded: a colour key states a range per colour component, two colours can share a luma, and (255,0,0) and (0,130,0) both grey to 76 — so any grey range covering the first also covers the second, and a re-derived mask hides pixels the original never touched. The way out is that the range never had to be re-derived. `/Mask` is defined as *either* a colour-key array *or* a stencil-mask image, so the conversion records **which pixels the key actually matched** as a 1-bit stencil, in the same entry: exact, one bit per pixel, and immune to the collision by construction. An **Indexed** image needs no conversion at all and is now simply passed through — 32000-1 8.9.6.4 keys raw pre-Decode samples, which for Indexed are index values, and the palette route leaves every index byte untouched, so the array stays correct as written. A masked JPEG keeps the exact coefficient route and pays one extra decode for the stencil, rather than being demoted to the re-encode. Still skipped, and now for the only reason left: an image carrying a colour-key `/Mask` *and* an `/SMask`, which 32000-1 makes mutually exclusive — converting one and leaving the other yields a file no two viewers agree about. Note our own renderer honours neither form of `/Mask` and never has, so `ToImage` and `ToSvg` show no change; that gap is tracked separately (`10u9.12`). (`10u9.7`)

- **`ConvertToGrayscale` greys a YCbCr JPEG exactly, in the coefficient domain** — a baseline JPEG's Y channel *is* Rec. 601 luma, so decoding one to RGB, computing luma per pixel and re-encoding was re-deriving, lossily, a number the file already held exactly. The new route keeps component 0's quantized coefficients and its quantization table verbatim, drops the two chroma components, and re-emits a one-component baseline JPEG: no IDCT, no FDCT, no requantization, no generation loss, and a smaller file. It reports as `route: 'jpeg-exact'` and does **not** set `report.lossy`, so a document whose images are ordinary photographs now converts losslessly where it previously could not. Progressive and arithmetic inputs take it too — they normalize into the same coefficient array — which turns the shapes that suffered most under the old route into the ones that gain most, and normalizes them to baseline on the way out. What it declines falls through to the unchanged sample route rather than being reported in `skipped`, because the image converts either way and `route` is what says how: CMYK and YCCK (component 0 is cyan, not luma), 12-bit precision, lossless and hierarchical JPEGs (no DCT coefficients at all), and — the sharp one — any three-component file whose colour transform is 0. That last case is a JPEG whose SOF component ids are `'R'`, `'G'`, `'B'`, which libtiff writes for a JPEG-compressed RGB TIFF: its component 0 is **red**, and greying by keeping it would emit the red channel as luma, a plausible-looking photograph that is entirely wrong with nothing anywhere to flag it. The rule deciding that has one owner, shared with the decoder, rather than a second copy that could drift. Underneath, `encodeJpeg`'s entropy coder and marker assembly moved into `jpegcoef.ts` so both producers share one, fenced by a sha256 identity test recorded before the extraction — measured necessary, since reordering the DHT writes leaves every existing pixel-asserting JPEG test green. `opts.quality` still governs the fallback and has no meaning on the exact route. Note the exact route's output is not byte-identical to the old one for the same image: `YCbCr → RGB → luma` round-trips through two clampings and lands within about ±1 of the Y plane, and the coefficient path is the more faithful of the two. (`10u9.6`)

- **`ConvertToGrayscale` now greys a function-less mesh shading instead of reporting it** — shading types 4 through 7 with no `/Function` were the one construct the pass named in `skipped` and left in colour, because a mesh states its colour nowhere a `/Function` can be substituted: it is bit-packed per vertex in the shading's own stream data, at `/BitsPerComponent` bits per component, with the ranges those integers decode against in `/Decode`. Greying one therefore means rewriting the stream. The splice re-emits every record with its colour tuple collapsed to a single component, and copies the coordinates as **raw bit patterns** rather than through a float, so the geometry of the output is bit-identical to the input's — a mesh that is re-spliced and re-spliced again cannot drift. The two encodings that are easy to conflate are handled apart, since each renders as a plausible mesh when read as the other: 32000-1 pads every type 4 vertex to a byte boundary while a type 5 lattice runs continuously, and a type 6/7 patch whose flag is non-zero shares an edge with its predecessor, so four of its control points and two of its four corner colours are simply absent from the record. Components are decoded through their own `/Decode` range before greying rather than passed on as raw integers, which is invisible for a DeviceRGB mesh and wrong for every Lab or Indexed one. Data that ends mid-record is refused and still reported in `skipped`, rather than emitting a short mesh whose last triangle is missing. `/Decode`'s coordinate half survives untouched and its colour half becomes the one grey range. (`10u9.5`)

- **Inline (`BI…EI`) images can be enumerated and removed** — `page.InlineImages` returns a handle per inline image in content order, descending into Form XObjects, and each can `Remove()` itself. An inline image lives in no object: no `/XObject` entry, no resource name, its samples in the content operator itself — which is why `page.Images` has never seen one and why `ImageInfo` cannot represent one. The handle is addressed by its position in the content stream instead. It reads through the same accessors an image XObject does (`Width`, `ColorSpace`, `Filter`, `Decode()`), over a dict whose abbreviated keys *and* filter names are expanded, so an inline image and an XObject no longer report `AHx` against `ASCIIHexDecode` for the same thing. `Remove()` takes exactly one draw — an inline image *is* one draw, so the XObject rule of removing every draw of a resource key has no counterpart here — together with its enclosing `q … cm … Q` group, and prunes nothing from `/Resources`, there being no entry to prune. The sharp edge is handled rather than documented away: removing one image shifts the operator indices of every later one, so a handle taken before a removal is verified against the image it was made from and throws `RangeError` if it no longer matches. Without that a `forEach` over the collection would quietly destroy the wrong pictures on a page that still looked plausible. Replacing an inline image is deliberately not offered — re-encoding one means choosing abbreviated filter and colour-space spellings, which is its own decision. (`10u9.10`)

- **An embedded image can be replaced or removed** — `ImageInfo.Replace(data)` swaps the picture for JPEG, PNG, BMP or TIFF bytes while keeping the placement, and `ImageInfo.Remove()` drops the image from the page: every draw of it in the page's content and in the Form XObjects the page descends into, plus its `/XObject` resource entry. Until now an image could be enumerated and read but the only way to get rid of one was to redact a rectangle over it, and there was no way at all to swap one picture for another. Both are **scoped to the page the handle came from**, which is what `page.Images` already means: an image shared with another page is copied rather than mutated on replace, and survives removal from one page while another still draws it — so a handle obtained from one page never silently edits a page the caller was not looking at. That is the one place this deliberately diverges from the Go implementation, which mutates the stream in place; the copy costs nothing that reaches disk, since an unshared old object is orphaned and swept by `Save()`. The new image is stretched into the existing footprint whatever its proportions, because the `cm` that sizes an image lives in the content stream — the caller asked to change the picture, not the layout. `Replace` builds and validates the new XObject **before** touching anything, so a rejected call leaves the document byte-identical, and it builds the image dict fresh rather than patching the old one: replacing an alpha PNG with an opaque JPEG must not leave the previous `/SMask` behind, which would show the new picture through a stencil cut for the old one. `/OC` is the one entry carried over, because optional-content membership describes the slot rather than the samples. Removal takes the enclosing `q … cm … Do … Q` group rather than the `Do` alone, through the same `imageCutSet` redaction uses — now in `content.ts` so there is one owner of that rule — and `Remove({ sanitize: true })` escalates to redaction's full prune of now-unreferenced `/Font`, `/XObject` and `/ExtGState` names. That flag changes which `/Resources` entries survive, never which objects reach the file, since `Save()` sweeps orphans either way. Inline `BI…EI` images carry no `/XObject` entry, so no handle for one exists and the refusal is structural rather than a check; redact their rectangle instead. (`10u9.4`)

- **`AddImage` accepts TIFF** — everywhere an image goes in, as BMP is. Nearly every codec TIFF needs was already here and separately tested — `decodeCcitt` for G3/G4, `lzwDecode`, `applyPredictor` (whose TIFF predictor 2 was already implemented), `runLengthDecode` (PDF's RunLengthDecode *is* PackBits), `decodeJpeg` and `node:zlib` — so what this adds is the container: byte order, the IFD chain, and strip/tile assembly. Covered: both byte orders, strips and tiles, compression 1/2/3/4/5/7/8/32946/32773, photometric WhiteIsZero, BlackIsZero, RGB, Palette and CMYK, `FillOrder` 1 and 2, predictor 1 and 2, associated and unassociated alpha, and multi-image files through `opts.page`, with `tiffPageCount` exported to give the bound — `page` throws rather than being silently ignored for a format that has no pages. A single-strip JPEG with no shared tables is passed through as `DCTDecode` with no re-encode, which is also why YCbCr works on that route while the raw-sample routes refuse it: a JPEG carries its own colour transform. This is also where `10u9.2`'s `BmpImage` became `RasterImage` in its own leaf — the generalization that issue deliberately deferred until a second caller existed — so `buildRasterXObject` is now the one owner of "which PDF colour space is this" for every image input format. Three rules are implemented against their failure modes, each of which decodes into something plausible rather than failing: `RowsPerStrip` defaults to 2³²−1, meaning the whole image is one strip; a partial edge *tile* still holds a full tile of data where a final *strip* is genuinely short; and associated alpha is premultiplied and must be divided out, or `/SMask` multiplies it in twice and the image renders darkest exactly where it is most transparent. Recorded honestly: unlike BMP, TIFF has no published hex dump to anchor against, so the container is builder-anchored, mitigated by an `II`-versus-`MM` differential that a shared builder bug cannot fake. (`10u9.3`)

- **`AddImage` accepts BMP** — Windows bitmaps alongside JPEG and PNG, everywhere an image goes in: `page.AddImage`, `flow.AddImage`, `cell.setImage`, a floating box, a signature appearance. BMP is not a PDF construct — there is no `BMPDecode` filter — so a bitmap is decoded to samples at embed time and stored as `FlateDecode`, and the saved file carries no trace of having been one. The decoder is a pure module whose only repo import is the error vocabulary, so every bit depth, mask rule and RLE escape is testable from raw bytes with no document in sight. A palette image keeps its indices as `/Indexed` rather than expanding to RGB: lossless, smaller by up to 24×, and the only route that works at 1, 2 and 4 bits per component, where the samples are still packed several pixels to a byte — the rule `10u9.1` established for greying an Indexed image by rewriting its palette alone. Covered: `BITMAPCOREHEADER` through `BITMAPV5HEADER` including OS/2 v2, 1/2/4/8-bit palettes, 16-bit RGB555 and `BI_BITFIELDS`, 24-bit, 32-bit BGRX and BGRA, RLE4 and RLE8, both row orders, and a `BI_JPEG`/`BI_PNG` payload sliced out and handed to the existing builders. The decision that will look like a bug and is not: the fourth byte of a 32-bpp pixel becomes an `/SMask` only when the header *declares* alpha, because that padding is very commonly zero across a whole image and honouring it unconditionally yields a picture that is drawn, structurally correct and completely invisible. Anchored on two published hex dumps transcribed as byte literals rather than on fixtures we generated, since for a format we only ever read our builder and our decoder could otherwise agree on a misreading with nothing to contradict them. (`10u9.2`)

- **A document can be converted to grayscale** — `doc.ConvertToGrayscale(opts?)`, across page content, form XObjects, tiling patterns, Type 3 glyph procedures, image XObjects, inline images, shadings and annotations. The design decision that shapes everything else is to *neutralize colour operators* rather than retarget colour spaces: every `rg`/`k`/`sc`/`scn` becomes `g`/`G` carrying the Rec. 601 luma of the colour it set, `cs` becomes `/DeviceGray`, and the named `/ColorSpace` resources are left unreferenced for `Optimize`'s `dr` pass to collect. Retargeting was rejected because it multiplies the ways to be half-wrong — a colour space shared between an image that converts and one that cannot (a colour-key `/Mask`, a JPX we will not re-encode) leaves the document self-inconsistent, and Indexed palettes would have to be rewritten in lockstep with every referencing image. Neutralization also buys the property the implementation rests on: the content pass **reads** colour-space resources that no pass **writes**, so the object-level and content-level passes run in either order. Everything non-device reaches the one greying rule through `resolveColorSpace`, the same owner `paths.ts` and glyph colour already use, which is why ICCBased, Indexed, Separation, DeviceN, CalRGB and Lab need no cases of their own. Rec. 601 rather than Rec. 709 because it is what Ghostscript and the rest of the PDF tooling emit — a document converted here matches the same document converted elsewhere — and because it is exactly JPEG's Y channel, which keeps a coefficient-domain route open later. Images take the cheapest faithful route: an **Indexed** image greys by rewriting its palette alone, leaving sample data byte-identical, which is lossless, smaller, and the only route that works at 1, 2 and 4 bits per component, where a decode hands samples back still packed; a **JPEG** re-encodes as a grey JPEG (`quality`, default 90) and sets `report.lossy`; other decodable samples become grey Flate, JPX included, which usually grows and says so through `bytesDelta`. Shading functions convert exactly where exactness is free — type 2 through `/C0`/`/C1`, type 3 by recursion — and are resampled into a one-output sampled function otherwise; a `/Function` that is an *array* of one-output functions is joined rather than recursed into, and a type 1 shading's two-input function is sampled on a grid, a distinction that otherwise yields a flat grey wash nobody inspects closely. What cannot convert is reported in `skipped` with a reason rather than silently left in colour: a colour-key `/Mask`, where two colours sharing a luma mean an RGB range is not a grey range; a `/Decode` array; a filtered inline image. An annotation's `/C`, `/IC`, `/MK` and `/DA` convert too, with `/DA` going through the *content* rewriter rather than `parseDA`, which would drop every operator it does not recognise; an empty `/C` stays empty, since it means "no colour" and collapsing it would paint a border the document never asked for. Throws `UnsupportedFeatureError` on a signed document, which converting would invalidate. (`10u9.1`)

- **The document's open behaviour and its JavaScript are authorable** — `doc.SetOpenDestination` / `doc.SetOpenAction` / `doc.GetOpenAction` / `doc.RemoveOpenAction` for the catalog `/OpenAction`, and `doc.SetJavaScript` / `doc.GetJavaScripts` / `doc.RemoveJavaScript` for the `/Names /JavaScript` tree. The gap ran one way through the whole stack, as this epic's three previous children did: `pdfavalidate.ts` reports both constructs, `pdfaconvert.ts` and `pdfxconvert.ts` *remove* both as prohibited, and `actions.ts` already modelled a JavaScript action with one encoder and one parser — so `ConvertToPdfA` could confidently report having removed a thing no caller could add. Two writers rather than one, because 32000-1 table 28 permits `/OpenAction` to be a destination **or** an action and the two are not interchangeable; a single sniffing entry point would have had to guess which a caller meant. Reading turns on one rule that is silently wrong when wrong: the discriminator is `/S` and nothing else, since `decodeDest` already accepts a `<< /D [...] >>` destination dict and a GoTo action carries `/D` too — mis-read, it still **decodes**, reporting the right page under the wrong `kind`, which is why the two dict shapes are asserted side by side on `kind` alone. Underneath, the name-tree upsert and its two-level prune became `nametree.ts` with one owner: the body existed verbatim twice already — `document.ts` for `/Dests`, `embeddedfile.ts` for `/EmbeddedFiles` — and `/JavaScript` would have been the third copy of a pruning rule whose failure mode is a stray `<< /Names << >> >>` in an unrelated feature's output. Only the tree half is shared; the legacy `/Dests` cleanup and the `/AF` registration stay with their callers, because they are not the same step. Document-level JavaScript is stored, never interpreted. (`lucg.4`)

- **Reusable templates** — `doc.NewTemplate(w, h)` plus `PlaceOn`, so a letterhead or [repeated SVG logo](README.md#reuse-an-svg-on-several-pages) is drawn once and stored once however many pages carry it. This library builds Form XObjects in eight places — `compose.ts` for `StampWith`/`Overlay`/`NUp`, seven in `svgdraw.ts`, plus field appearances and soft-mask groups — and exposed no way for a caller to author one. The shape that made it cheap: a template's `page` is a real `Page` over a dict that is **never allocated and never linked into the page tree**, so `AddText`, `AddImage`, `AddTable`, `Graphics()` and `AddSVGObject` all work on it unchanged and the feature needed no content-target refactor — the counterpart of the resource-target seam tiling patterns required. An unplaced template therefore costs nothing in the saved file, not because a sweep removes it but because there was never an object to sweep. The first `PlaceOn` converts contents plus resources into the form and **freezes** the template; drawing into it afterwards throws, because silently ignoring the edit reads as the drawing call being broken. A caller who stashed the page reference before placing defeats that getter, so the build records the content length and a later placement refuses a stale one — measured, the two guards redden disjoint cases. Placement takes `fit` (`'stretch'`/`'contain'`), `opacity`, `rotation` about the rect's origin as `AddText` takes, and [marking on each placement](docs/superpowers/notes/2026-12-18-authoring.md#check-two-placements-of-one-svg) with `tag`, `alt` or `artifact`. Underneath, the uniform-fit arithmetic that N-up had inlined became `containMatrix` in `text.ts` with one owner — and the case that pins it was written **first**, because the existing N-up suite could not: its scale-to-fit test puts a 200x100 source into a 200x100 cell, where the scale is 1 and the centring offset is 0, so a per-axis stretch produces identical numbers there and reddens the new case alone. Logical structure inside a template is not supported and is documented rather than detected. (`lucg.3`)

- **[Author a tiling pattern](README.md#fill-and-stroke-with-tiling-patterns)** —
  `doc.NewTilingPattern(w, h, draw, opts?)` gives the callback a
  `VectorGraphics` builder scoped to the tile. Select the result with
  `setFillPattern` or `setStrokePattern` and call `apply()` on the page
  builder. The steps default to the tile size. Place the grid with
  `x`, `y` and `rotation` independently of the path transform.
  Coloured tiles carry their own paint. With `uncolored: true`, the
  callback rejects colour setters and the pattern selection requires
  RGB. [Check colour-space selection](docs/superpowers/notes/2026-12-18-authoring.md#tiling-patterns)
  when sharing an uncoloured tile between paints. (`lucg.2`)

- **Authored tables span rows** — `addCell(text, { rowSpan })` beside the `colSpan` the table has had since it shipped, closing a gap that ran one way through the whole stack: `structattr.ts` already encoded `/RowSpan`, and `tablegrid.ts`, `tablestruct.ts`, `tablemodel.ts` and `docxtable.ts` already read it, so a tagged PDF carrying a vertical span extracted correctly and could not be re-authored. Rows below a spanning cell omit the covered cells, as HTML does. What made this one piece of work rather than three is that the horizontal cursor walk existed in **three copies** — `contentWidths`, `measure` and `placeRows` — each with its own idea of which column a cell landed in; they are now reads of one pure occupancy grid (`tablespan.ts`), which is also exactly what a disagreement between measuring and painting would have looked like. Four decisions here are ones a plausible-looking wrong implementation still satisfies, so each is fenced by a case that reddens alone. A spanning cell's height shortfall goes entirely to the **last** row it covers, never spread across them, or a plain cell ends up floated in a box taller than its own content asked for. Overlapping spans are visited in order of **last covered row**, because satisfying the earlier-ending one first lets the longer one measure against the already-enlarged rows — reversed, the two each allocate the same height, measured as 30pt of over-allocation on a three-row fixture. A `rowSpan` group is **atomic** across a page or column break: both pagination loops back off to the last cut that slices no span, and a group taller than the page falls through to the same draw-it-anyway path an oversized row already takes, introducing no new error. And both clamps — to the table's last row, and to the repeating-header block a continuation reprints — are silent but *observable*, because `/RowSpan` states the clamped value rather than the requested one. One thing found by mutation rather than reasoning, and recorded in the test: the column count moving from the widest row's `Σ colSpan` to the grid's `max(col + colSpan)` is **not** pinned by a row whose columns are all inherited, since the count is a max over rows and the row above already supplies it — what pins it is a cell *pushed right* by an inherited span. `AutoTag` still writes no `RowSpan`: inferring one from geometry is a question about the detectors, not about the authoring model. (`lucg.1`)

- **JBIG2 Huffman-coded text regions decode, completing T.88's coding features** — `SBHUFF` no longer throws, and with it a Huffman symbol dictionary's aggregate symbol, which §6.5.8.2.1 decodes *as* a Huffman text region. Every coding feature ITU-T T.88 defines now decodes: generic, symbol-dictionary, text, refinement and halftone regions, arithmetic and MMR and Huffman alike. What remains is a segment type T.88 does not assign (`UnsupportedFeatureError`) and the `0xffffffff` unknown segment data length (`PdfParseError`), which was always out of scope as a container-organization limit rather than a coding one — and the refusal fence now *asserts* that by sweeping every assigned type rather than restating it in prose. Two pieces made it work. The **symbol-ID code table** (§7.4.3.1.7) runs for every Huffman region and has no simpler fallback: 35 four-bit runcode lengths, a runcode table, one code length per symbol decoded through it, then an align — where runcode 32 repeats the *previous* symbol's length while 33 and 34 repeat zero, a distinction that shifts every later symbol ID by a code if confused. And **refinement alternates entropy coders within one stream** (§6.4.11): RSIZE is read with a Huffman table, the reader aligns, an MQ decoder runs over exactly those bytes, and Huffman reading resumes after them, because T.88 defines no MMR refinement. Throughout, there is still one strip walk and one height-class walk with the entropy source injected — CURT and RI, which have no table selectors and are read as raw bits, are absent from the table type entirely so the mistake cannot be made. (`utax.7`)

- **JBIG2 Huffman-coded symbol dictionaries decode** — `SDHUFF` no longer throws. A Huffman dictionary does not decode a bitmap per symbol: it decodes the widths of a whole height class, reads `BMSIZE`, aligns, takes **one** bitmap for the entire class — MMR-coded, or stored uncompressed with each row padded to a byte when `BMSIZE` is 0 — and slices it by the widths already read (T.88 §6.5.9). Getting there introduced the seam the rest of this work has been building toward: `IntSource`, so the symbol dictionary and the text region read *"decode DH using SDHUFFDH or IADH"* as one call. There is now **one** height-class walk and **one** strip walk with the entropy source injected, rather than a copy of each per stack — the duplication that, in the Go implementation this tracks, is what lets the two paths disagree about a document. The refactor is byte-identical on the arithmetic path, which every existing vector pins. It also settled a question left open earlier: an aggregate text region inside a dictionary now shares that dictionary's arithmetic statistics per §6.5.8.2.1, and a fixture mixing the two REFAGG paths exists for it — the only shape that can observe the difference. Huffman-coded **text regions** still throw, and with them a Huffman aggregate of more than one instance, which is decoded as one. (`utax.2`)

- **JBIG2 custom Huffman table segments no longer refuse** — a segment of type 53 (ITU-T T.88 §B.2.3) is parsed and stored instead of throwing, so a file carrying one alongside otherwise-arithmetic content decodes rather than failing outright. **Huffman-*coded* symbol dictionaries and text regions still throw**; this is the table machinery underneath them, not the feature. What landed with it is the rest of that machinery: the MSB-first bit reader, T.88 B.3's canonical code assignment, and the fifteen standard tables B.1–B.15. Those tables are ~150 rows of hand-copied numbers and nothing consumes them yet, which is a bad combination, so they carry three checks that provably do not overlap: Annex B prints the assigned prefix **codes** as well as their lengths, so the two are transcribed as separate columns and asserted against each other; every table must be a complete prefix code (Kraft equality); and its lines must tile the integers with no gap or overlap. Measured by mutating the data — a wrong prefix length reddens the first two, a wrong range low reddens only the third, and reordering two same-length lines reddens only the first. (`utax.6`)

- **JBIG2 halftone regions and pattern dictionaries decode** — segment types 16 and 20/22/23 (ITU-T T.88 §6.7, §6.6 and Annex C.5) no longer throw, arithmetic and MMR alike, including HENABLESKIP. This is the one JBIG2 construct that is not a bilevel decode: a halftone region decodes a *grayscale* image — `ceil(log2(HNUMPATS))` bitplanes, each an ordinary generic region, Gray-coded and most-significant plane first — and stamps the pattern each grid cell's value names. **Three rules here are invisible to a round trip through our own encoder, and two of them are published transforms, so for the first time in this epic there is outside evidence available and it costs no bitstream.** The Gray fold is anchored on the published sequence (`00 01 11 10` naming `0 1 2 3`), hand-computed with a three-plane case so it is a chain rather than one XOR. The grid geometry is anchored on arithmetic over known inputs with one vector zeroed at a time: transposing HRX and HRY renders the screen *rotated*, which reads as an unusual halftone rather than as a decode fault, and no single grid could pin both cross terms — the round-trip fixture deliberately uses an exactly-tiling grid and cannot see them at all. The third, HENABLESKIP, has no anchor and is proved only by mutation: a skipped pixel is set to 0 **without being decoded**, so implementing it as a post-filter over a finished plane desynchronises the bitstream from the first skipped pixel onward; measured, moving the test out of the decode loop reddens the skip vector and leaves the plain one green. Under HMMR the bitplanes are not separate streams but one MMR datastream with an EOFB between them, which is what `ccitt.ts`'s new `decodeCcittConsumed` reports the byte count for — the only change this work makes outside `src/jbig2*.ts`, and `decodeCcitt` is now a wrapper over it so the two cannot drift. Huffman coding is the last JBIG2 feature still refused. (`utax.1`)

- **JBIG2 refinement inside symbol dictionaries and text regions** — a text region with SBREFINE (T.88 §6.4.11) and a symbol dictionary with REFAGG (§6.5.8.2) both decode, the latter at `REFAGGNINST` of 1 *and* greater. That completes refinement: the one `decodeRefinement` procedure now serves all three callers T.88 gives it, which is why it was built taking its reference and offset as arguments. An aggregate of more than one instance is decoded as a text region over the dictionary's own symbols, sharing its arithmetic stream and its integer contexts. **The two offset rules are deliberately different** — a text region offsets by `(RDW >> 1) + RDX`, re-centring the grown bitmap, while a single-instance dictionary aggregate offsets by RDX/RDY plain, because there the refined symbol's size comes from the height class rather than from a decoded delta; using one rule for both is a small uniform misplacement that reads as bad rendering rather than as a decode fault. Only Huffman-coded JBIG2, the pattern dictionary and the halftone region still refuse. (`utax.5`)

- **JBIG2 generic refinement regions decode** — segment types 40, 42 and 43 (ITU-T T.88 §6.3) no longer throw. Both templates are supported, with their adaptive-template pixels and TPGRON typical prediction, in a new leaf module that is pure over a bitmap and the MQ decoder — it takes the reference and its offset as arguments, so the one procedure will also serve the symbol-dictionary and text-region callers when those land. A refinement whose referred-to set names an intermediate region refines that buffer and composites the result with the segment's combination operator; one that names none refines **the page itself** and *replaces* the pixels under its rectangle, per §7.4.7.2 — the combination operator does not apply there, and OR-ing instead would render as a slightly bold page rather than as a fault, so the fixture's target clears pixels the reference had set. Refinement *within* a symbol dictionary (REFAGG) or a text region (SBREFINE) still refuses by name; that is the next child. The context bit order is anchored on T.88's published SLTP constants rather than on our own encoder, because a round trip provably cannot see a bit-order error — a reordering is a bijective relabelling of context bins, so the MQ state machine is identical and the output byte-for-byte the same; measured, sorting the adaptive pixels the way the generic-region template does leaves every round-trip vector green. (`utax.3`)

- **EPUB chapter splitting and a navigation TOC** — `doc.ToEpub()` now emits one content document per chapter instead of one for the whole book, and a navigation document listing them in spine order. The split level is *derived* rather than fixed at `H1`: it is the shallowest heading level the document actually contains, because our own extraction routinely produces H2-rooted documents and a fixed rule would leave those as one long chapter — the very defect this fixes. Content before the first heading is kept as a leading chapter rather than dropped, and a document with no headings stays a single chapter, so the spine and the nav are never empty. The splitter descends through a lone `/Sect` or `/Document` wrapper before looking for headings and re-wraps each chapter in it, which is what makes this work at all on tagged PDFs: both tagged paths bury everything one level down, so a top-level-only split would have failed silently on exactly the documents with the best structure. Sub-headings stay inside their chapter — a nested TOC would need an `id` on every heading in the shared HTML serializer, moving that export's output for a second time. (`zwto.2`)

- **PDF to EPUB export** — `doc.ToEpub(options?)` writes a valid EPUB 3 archive over the same neutral model the HTML, Markdown and DOCX exports read: an OCF container, an OPF package document, a navigation document, one XHTML content document, and each distinct image as its own part. The `mimetype` entry is stored and first, which is what lets a reader identify the file at byte 38 without inflating anything — the one rule a "are all the parts present" test cannot see, so it is asserted on the raw archive bytes and both halves were confirmed by mutation. `dc:identifier` resolves from an option, then the PDF's own trailer `/ID`, then a hash of the content, every branch deterministic, so two exports of one input are byte-identical; `dc:language` defaults to `und` rather than `en`, because a missing language makes the file invalid but claiming English would state a fact the PDF never did. Getting there made the HTML serializer emit XHTML-compatible markup — self-closed `<img>`, `<br>` and `<input>`, and spelled-out boolean attributes — unconditionally rather than behind a flag, since that spelling is valid HTML5 too and one dialect cannot drift between the two exports. Structural conformance to EPUB 3 is tested; as with Word and the DOCX export, no CI here can open a reader. This shipped as a single content document; chapter splitting followed immediately in `zwto.2`, above. (`zwto.1`)

- **HTML fixed mode: raster backdrops** — `ToHtml({ mode: 'fixed' })` gains `backdrop: 'vector' | 'raster' | 'page'` (default `'vector'`, today's inline SVG) plus `backdropScale` (default 2, a multiplier on the 72-DPI point size). `'raster'` draws the page's graphics as a PNG with **no glyphs in it** and keeps real, styled, selectable text spans over it; `'page'` rasterizes the whole page — glyphs included — and turns the text layer transparent, so it stays selectable and findable over a page image. A raster can preserve effects that SVG omits, including inner blends in non-isolated groups and [knockout overlaps](README.md#check-knockout-transparency), and bounds output size for a graphics-heavy page. The text treatment follows from the value and is never a separate option: the two other combinations are an invisible page and a double-drawn one. A page that fails to rasterize falls back to the vector backdrop **with visible text** — dropping only the backdrop would leave `'page'`'s transparent text over nothing, i.e. a blank page. Together with the reflowable `mode: 'semantic'`, this covers every capability the Go implementation's four HTML modes provide. (`kf8h.2`)

- **HTML fixed mode: fillable AcroForm controls** — `ToHtml({ mode: 'fixed', forms: true })` turns form fields into real HTML controls positioned on their widgets: text fields as `<input type="text">`, `type="password"` or `<textarea>` with `maxlength` from `/MaxLen`; checkboxes and radios as `<input>` carrying the widget's own export name as `value` (read from its `/AP /N`, never guessed); choice fields as `<select>`, with an `[export, display]` `/Opt` entry keeping both halves; push buttons as `<button type="submit">` or `"reset"` **only** when `/A` parses as SubmitForm or ResetForm. Controls are styled from `/MK` (border and background colour) and `/DA` (font size and colour), carry `required`/`readonly`/`disabled` from `/Ff`, and take a `tabindex` running across the whole document. A document-level `<form>` wraps the pages when a submit button was converted, with `action` from the SubmitForm URL. Signature fields convert too — as **disabled** inputs carrying the signer and date the document claims (`/V /Name`, `/V /M`), never a verification result, which would make an HTML export depend on trust stores and network-fetched revocation data. Every converted widget's painted appearance is suppressed from whichever backdrop renders, so nothing is drawn twice; a field that does not convert keeps its ink. Works with all three backdrops including `'page'`, where the Go implementation declines. Requires `mode: 'fixed'` and throws otherwise rather than silently ignoring the option. (`kf8h.1`)

- **HTML fixed mode: vertical writing** — a `/WMode 1` run (the `-V` CMaps) now emits one absolutely positioned `<span>` **per glyph** instead of one span for the whole run, so a vertically-set Japanese page stops exporting as a stack of short horizontal blobs. Placement comes from the same `glyphOrigin`/`glyphDisplacement` helpers the SVG and raster backends use, so all three place glyphs by the font's own `/W2` and `/DW2` rather than by whatever advance a browser would choose — the reason per-glyph spans were chosen over CSS `writing-mode`. Reaches `fonts: 'embed'` as well. A horizontal run is still one span. (`kf8h.4`)

- **Emphasis in the HTML and Markdown exports** — `DocText.bold`, `.italic` and `.script` are read by all three serializers, not `docxflow.ts` alone: HTML emits `<b>`/`<i>`/`<sub>`/`<sup>` and Markdown `*`/`**`/`***` plus raw `<sub>`/`<sup>`, so a Markdown → PDF → Markdown round trip now reproduces its own source byte for byte. `<b>` and `<i>` rather than `<strong>` and `<em>`: emphasis here is *derived* from the producing face, and `<strong>` would assert an importance the PDF never stated. Adjacent same-style runs merge before emission (two bold runs emitted separately give `**a****b**`, which does not reparse as emphasis at all), and a heading whose every run is bold emits none — both formats render headings bold themselves. (`c3t7.8`)

- **Extraction fidelity: sub/superscript, scoped search, and borderless tables** — `TextFragment.script` reports `'sub'`/`'super'`, derived from two pieces of evidence that must both hold: the run is materially smaller than its line's *dominant* size, and its baseline is materially shifted from that size's baseline. Requiring both is what keeps OpenType mark positioning (a raised glyph at an unchanged size — our own shaper emits exactly that) and small caps from being labelled a script. It reads position and size rather than `Ts`, because many producers write a superscript by moving the text matrix with no rise at all, and it reaches the tagged path too, where a `/Span` around a footnote marker contains nothing but the marker and so cannot be classified against itself. `searchText` gains a `region`, using the same centroid containment rule table extraction uses, so the two features cannot disagree about one page. Borderless tables are found by a second, whitespace-alignment detector run over the fragments left outside every ruled table, with support for spanning cells — it infers a `colSpan` but never a `rowSpan`, since a cell covering two baseline bands is indistinguishable from ordinary wrapped text. [Nested grids](README.md#walk-nested-tables) require ruling lines or tags. Annotation text became searchable in both its meanings: what an annotation *draws* (`Page.SearchAnnotations`, the words inside its `/AP`) and what it *carries* (`Page.SearchAnnotationText` over `/Contents`, `/T` and `/Subj`). (`c3t7`)

- **PDF to DOCX export** — `Document.ToDocx()` / `Page.ToDocx()` write a `.docx` (Office Open XML) as `Uint8Array`, over a ZIP and OOXML package writer built on `node:zlib` with no new dependency. `mode: 'flow'` (default) reflows over the same neutral model `ToHtml` and `ToMarkdown` read — `Heading1`–`Heading6`, styled runs, nested/ordered/task lists, hyperlinks, images, and tables carrying their recovered per-cell borders and shading. `mode: 'textbox'` keeps each page's own geometry instead: every run becomes a page-anchored `w:framePr` text frame at its PDF position, one section per page carrying that page's size, so a mixed-size document survives. Frames err *wide* rather than narrow, because Word re-measures with a substituted face and an over-wide frame displaces nothing while a narrow one wraps to a second line. Output is byte-reproducible: entry timestamps are a fixed 1980-01-01 constant, never the clock, or nothing downstream could be snapshot-tested. The tests prove structural conformance to ECMA-376; no CI here can open Word. (`8yt9`)

- **PDF to Markdown export** — `Document.ToMarkdown()` / `Page.ToMarkdown()` serialize the same neutral model semantic `ToHtml` reads into one GFM document: ATX headings, paragraphs, pipe tables, nested lists (bullet, ordered with `start`, and task), fenced code blocks with their indentation intact, block quotes, links recovered from `/Link` annotations, and images inline as `data:` URIs or handed back as files. Every escaper is specified by this library's own CommonMark parser — `parseMarkdown(escape(s))` must yield back `s` — because a hand-written character list makes both under- and over-escaping invisible; there are two of them, since block text must escape the line-leading openers a table cell must not. A code fence is `max(3, longest backtick run inside + 1)` backticks, or a block containing a fenced example breaks out of itself into valid Markdown that says something else. `ToMarkdownAssets` returns the image files; `ToMarkdown` refuses `images: 'external'` rather than emitting links to files nobody wrote. (`no93`)

- **Markdown to PDF authoring** — `parseMarkdown(src)` implements CommonMark **0.31.2** by the spec's own two-phase algorithm, verified against all **652** cases of the official suite with no allowlist, and `{ gfm: true }` adds the five GitHub extensions (tables, strikethrough, task lists, extended autolinks, the tag filter). Rules the GFM prose does not settle are transcribed from `cmark-gfm`'s own sources rather than guessed, since its 24 published examples are far too thin to pin the grammar; `gfm` off leaves output byte-identical, which the conformance run pins. `flow.AddMarkdown` / `page.AddMarkdown` / `doc.AddMarkdown` then render it, lowering the AST to a flat list of flow elements through three pure layers that know nothing of columns, rects or pagination — which is what makes three entry points one implementation. Emphasis selects from a four-face family with no synthetic slant, and a construct that cannot render names itself in `skipped` while still contributing its text. `{ tagged: true }` emits `/H1`–`/H6`, `/P`, `/L`, `/Code` and `/BlockQuote` for PDF/UA. The parser never throws: every string is a valid CommonMark document, so damage shows up as literal text. (`gl6o`)

- **[Read CJK text and vertical columns](README.md#read-cjk-text-and-vertical-columns).**
  Composite fonts can use 195 bundled Adobe encoding CMaps. The reader
  loads each map and its parents on demand, splits mixed-width codes and
  uses the resulting CID for glyph selection and advances. A partial
  `/ToUnicode` map wins where it has an entry. Five Adobe collection tables
  supply missing characters. Vertical text uses `/W2` and `/DW2` for
  placement in raster and SVG output. Extraction reads down the rightmost
  column first. Six PDFs without `/ToUnicode` exercise both the recovered
  text and the rendered glyph, including Shift-JIS and Big5 inputs.
  (z6wd.1–z6wd.4)

- **[Legacy fonts and calculator functions](README.md#inspect-legacy-fonts-and-calculator-functions)** — Type 3 glyphs draw from `/CharProcs` under `/FontMatrix`, with the same horizontal scale applied to `/Widths`. Embedded Type 1 (`/FontFile`) programs supply outlines and advances. Text measurement can use Type 1, CFF and TrueType advances when simple font dictionaries omit widths. Type 4 calculators now evaluate shading colours and tint transforms for each input. (`imxw`)

- **Robust parsing of damaged files** — `Document.Open` falls back to scanning for `N G obj` headers when the cross-reference structure cannot be read, when an object will not parse at the offset the xref gave, or when `/Root` does not resolve to a `/Type /Catalog`; `doc.recovery` then reports what was `repaired` and what was `lost`, and is `undefined` after a clean parse. Objects inside an `/ObjStm` carry no header of their own, but the container does, so everything it declares is registered — without that step `/Root` is unreachable in every file `Save({ compressed: true })` ever produced. A container whose payload is damaged decodes as far as it goes rather than being dropped whole. When no trailer survives, one is rebuilt: `/Root` is the catalog with a walkable `/Pages` at the highest offset, and `/Info` is found by *reachability* — a valid document never reaches `/Info` from the catalog graph — which is what stops an outline item carrying `/Title` from winning. Real damaged files from Ghostscript and qpdf back the suite, with the damage recorded byte for byte. (`dxfk`)

- **Authoring lifecycle: create from scratch, and flatten one object** — `Document.New(format?)` builds an empty, valid document at a named page size without opening bytes first, so an authoring caller no longer has to keep a blank PDF around as a seed. `Field.Flatten()` and `Annotation.Flatten()` bake a single object's appearance into page content and unwire just that one, where `FlattenForm`/`FlattenAnnotations` take the whole document. The ordering is load-bearing and not obvious: per-object flatten bakes *before* it unwires, because the structure element is reached through the `/OBJR` naming the annotation and unwiring deletes exactly that — unwire first and nothing is baked at all, while the element loses its only kid and is pruned. (`x1xq`)

- **Navigation and metadata polish** — outline items carry `/C` colour and `/F` bold/italic flags; an outline destination may name a *named* destination rather than an explicit page target; and `SetXmp` accepts arbitrary namespaced custom properties instead of only the schemas it knows. (`qm5w`)

- **Flow layout: in-flow boxes and per-side box borders** — `Flow.AddFloatingBox` places a callout *in* the flow, consuming the band outright rather than narrowing the channel the way a side float does, and it never splits: a callout broken across a column reads as a fault, and a box's border and background have no defined way to continue. `FloatingBox` gains per-side borders over the same shared vocabulary table cells and the table frame use, so a float box no longer has to import the table-authoring module for a border type. (`blw2`)

- **PageGraphics shape and stroke-state primitives** — `roundedRect`, `arc`, `polyline` and `polygon` on the vector builder, plus `setMiterLimit`, so ordinary shapes stop being hand-rolled from Bézier segments at every call site. (`abhw`)

- **Table authoring: row geometry and border control** — explicit row height (`minHeight`, chainable as `RowBuilder.setMinHeight`) overriding the content-derived height; per-side borders on `BorderInfo`; and per-row and per-cell padding in the style cascade. All four edges keep the single `re` shorthand, which is what makes an unset `sides` byte-identical to a border written before the option existed. (`4nw7`)

- **Annotation coverage completion** — the `/Redact` annotation type (mark mode, with overlay text and style) and the `/Caret` type (`page.AddCaret`). An unapplied `/Redact` mark outlines each quad and fills nothing, deliberately: both renderers and `FlattenAnnotations` composite `/AP /N`, so a filled preview would render a page whose text is still fully extractable as though it were already redacted. (`0pvw`)

- **[Tagged table authoring](README.md#tagged-tables).** Calling
  `page.AddTable(table, x, top, { width, tagged: true })` gives cell text
  a place in the reading order. Repeating rows supply column headers by
  default. Cells can override the header scope. Borders and backgrounds
  are artifacts. Automatic pagination keeps one table across pages.
  For manual continuation, pass the returned `struct` as `structParent`.
  [Each printed header](docs/superpowers/notes/2026-12-18-authoring.md#read-back-the-repeated-header)
  has its own row in the saved table.
  [Spanning headings](README.md#read-back-authored-spans) retain their
  row and column scopes when read back.
  ([`7efj`](docs/superpowers/notes/2026-12-18-authoring.md#tagged-table-authoring))

- **[Gradient fills and strokes](README.md#draw-a-gradient-stroke)** —
  `PageGraphics.setFillGradient` and `setStrokeGradient` share linear and
  radial colour stops with SVG import. Uniform translucency affects the
  chosen channel. Varying opacity uses a luminosity mask covering both
  paints. Use separate passes for independent masks. (`lqp5`, `menf`)

- **Form editing** — [`AddOption` and `RemoveOption`](README.md#edit-combo-box-and-list-box-options)
  edit combo and list box options by export value and refresh the displayed
  labels and selection (`as76`). [Refresh a reopened dropdown](README.md#refresh-a-dropdown-after-removing-its-selection)
  if the removed selection still appears. [`Form.RemoveField`](README.md#remove-a-field)
  removes a terminal field, all its widgets and newly empty parent branches
  (`4nzl`). Text fields gained [file selection and rich text](README.md#create-file-selection-and-rich-text-fields)
  with separate plain and XHTML values. [Compare the flattened text](docs/superpowers/notes/2026-12-18-form-template-editing.md#compare-plain-and-rich-values-after-editing)
  after editing either value. All field types gained
  [additional actions](README.md#set-field-actions) for keystrokes, formatting,
  validation and calculation (`kjdx`). Text fields also gained
  [spelling and scrolling flags](README.md#set-text-editing-flags).
  `DoNotSpellCheck` and `DoNotScroll` guide viewer input without changing
  the stored value or length limit (`0sln`). [Push buttons](README.md#position-a-push-button-icon)
  gained icon positions below, left and right of the caption (`/TP` 3,
  4 and 5), widget rotation and a shared icon form (`26w0`). See the
  [caption checks after rotation](docs/superpowers/notes/2026-12-18-form-template-editing.md#compare-the-button-faces-after-rotation).

- **TOC, booklet imposition, SVG embedding, and text decoration** — `page.AddTOC` generates a paginated, clickable table of contents over `/PageLabels`, optionally tagged as `/TOC` + `/TOCI`. `doc.Booklet` does saddle-stitch imposition, including multi-sheet signatures and creep, over a pure arithmetic model that touches no PDF objects — so the geometry that is silently wrong when reversed is testable without building a file. `page.AddSVGObject` imports SVG as a Form XObject: the path grammar, transforms and viewBox placement, the CSS cascade (a whole-tree pre-pass, since a `<style>` may appear after what it styles), gradients, patterns, masks, markers, text and `textPath` including `method="stretch"`, `<image>`, and the filter primitives — with the lighting and turbulence kernels transcribed from SVG 1.1's published reference implementations and verified against browser-rendered goldens, which they cannot validate against themselves. An element the walker cannot render fully names itself in `skipped` and still draws, unfiltered and unmasked: visible ink beats silently dropped content. `AddText` gains underline, strikethrough and background decoration. (`1gg0`)

- **Interactive form-field creation** — `Form.AddTextField`, `AddCheckbox`, `AddRadioGroup`, `AddComboBox`, `AddListBox` and `AddPushButton` create fields from nothing: `/AcroForm` bootstrap, `/DR` + `/DA` defaults, hierarchical field-tree wiring, widget construction, and a style vocabulary for border, background and text. Creation validates every argument *and* the whole field path before allocating any object, so a rejected call leaves the document byte-identical — a radio group that rejected its third option after wiring the parent and two kids would otherwise strand all three, the parent in `/AcroForm /Fields` and the widgets in page `/Annots`. Creation never routes through the on-state *guess* that exists for documents we did not author: an unchecked checkbox with a custom export value is the case that exposes the difference, since every input the guess reads is `Off`. (`dbpr`)

- **Flow layout engine** — `doc.NewFlow()` lays a document out across columns and freshly sized pages: paragraphs, headings, bulleted and numbered lists (nested, with per-level numbering and per-item overrides), images, column breaks, keep-with-next and orphan control, side floats with per-side stacking, simultaneous left and right floats, CSS-style clearing, and cross-column float carry. The wrapping arithmetic lives in one engine, and the band bookkeeping behind float wrapping is a pure module that knows nothing about PDF or drawing. Optionally emits `/H1`–`/H6`, `/P`, `/L` and `/Figure` structure. (`db7v`)

- **Table authoring and rendering** — `createTable` builds a page-independent model of rows and cells over a table→row→cell style cascade (borders, background fills, alignment, padding) with fixed and fractional column widths and `colSpan`; `page.AddTable` lays it out and paints each page block through the stamping primitives. Multi-page overflow works either manually through a re-drawable remainder or by auto-pagination, with repeating header rows embedded in the continuation, and cells may hold images (aspect-fit). (`49l`)

- **[PDF/X validation and conversion](README.md#validate-and-convert-a-pdfx-print-copy)** — `doc.ValidatePdfX(level)` checks a
  subset of ISO 15930 for `'1a'`, `'3'`, `'4'` and `'4p'`. `doc.ConvertToPdfX`
  reports unresolved transparency, missing fonts, RGB raster images and
  annotations crossing the trim area. Approximate RGB-to-CMYK conversion
  requires explicit opt-in. The [Ghostscript X-3 comparisons](test/fixtures/pdfx/PROVENANCE.md#check-the-output-condition)
  exercise both spellings of the name without an embedded profile.
  `CGATS TR 001` passes and `CGATS TR001` fails for both
  [X-3 selectors](docs/superpowers/notes/2026-12-18-standards-and-document-properties.md#compare-x-3-selectors-on-the-same-inputs).
  [Compare the errors](README.md#compare-the-pdfx-3-family-and-edition-checks)
  before conversion because it can replace the original identifier.
  The [Ghostscript identification checks](test/fixtures/pdfx/PROVENANCE.md#compare-x-3-and-x-4-identification)
  accept X-3:2002 through the Info dictionary without XMP and read X-4
  from catalog XMP. The [declaration controls](test/fixtures/pdfx/PROVENANCE.md#change-one-declaration-at-a-time)
  distinguish warnings from errors. [Namespace aliases](test/fixtures/pdfx/PROVENANCE.md#check-the-xmp-namespace)
  can affect the result. The [derived X-4 probes](test/fixtures/pdfx/PROVENANCE.md#x-4-embedded-files-and-jpeg-2000)
  exercise embedded files and JPEG 2000 separately. (`i9n`, `zud`, `34f`, `34i`)

- **[Patterns, soft masks, blend modes and transparency groups](README.md#compare-patterns-and-soft-masks)** —
  Raster and SVG render tiling patterns, alpha and luminosity masks,
  separable and non-separable blends and group opacity. Raster output
  uses the luminosity mask's backdrop colour. Both ignore mask transfer functions.
  [Tile colour and opacity](docs/superpowers/notes/2026-12-18-page-rendering.md#tile-colour-and-opacity)
  can differ from solid path paint.
  [Group opacity](README.md#check-group-opacity) now applies once even
  when `/I` is absent or false. Two opaque red squares at group opacity
  0.5 over white used to darken to (255, 64, 64) in the overlap.
  Both regions now read (255, 128, 128). A group blend mode or a soft
  mask can also require a buffer. At full opacity, [isolated groups](README.md#check-group-isolation)
  now keep an inner blend off the page backdrop. A cyan Multiply fill
  over yellow used to turn green even inside an isolated group. For
  non-isolated groups with inner blends the rasterizer
  seeds the buffer from the backdrop and removes that contribution before
  applying group opacity. The [fractional-opacity check](docs/superpowers/notes/2026-12-18-page-rendering.md#fractional-opacity-and-backdrop-removal)
  measures red 191 for a translucent cyan square over yellow. Skipping
  removal raises it to 223. The renderer also accounts for the
  [alpha of the page background](docs/superpowers/notes/2026-12-18-page-rendering.md#blend-against-a-supplied-background).
  [Knockout groups](README.md#check-knockout-transparency) with `/K true`
  also require a buffer. The rasterizer handles isolated and non-isolated
  knockout with [limits at edges and on transparent paints](docs/superpowers/notes/2026-12-18-page-rendering.md#knockout-limits).
  SVG approximates both with ordinary groups and group opacity
  can isolate inner blends. [Page-level blend resources](docs/superpowers/notes/2026-12-18-page-rendering.md#move-the-blend-state-to-the-page)
  can also leave an isolated Form without its buffer. (`a6i`, `vp8`, `bbu`, `9yk`, `076`)

- **[FDF and XFDF data exchange](README.md#import-and-export-form-data-fdf--xfdf)** — Export and import field values and,
  with `annotations: true`, [18 annotation types](README.md#exchange-annotations-through-fdf-or-xfdf).
  Import updates matching fields by full name. [Send unchecked boxes](README.md#check-imported-field-values)
  with `includeEmpty: true` to clear previous checks.
  Export assigns missing names. [Use distinct names per page](docs/superpowers/notes/2026-12-21-review-consolidation.md#check-names-and-review-history)
  to avoid collisions on repeated export. Import replaces matching names
  on the same page and reconnects replies and popups. Use FDF to retain
  group membership and review states. FDF carries the full
  appearance dictionary. [XFDF](README.md#preserve-annotation-artwork-in-xfdf)
  reads and writes simple normal appearances as PDF fragments and nested
  artwork as COS XML. For incoming XML, [check the encoding and stream bodies](test/fixtures/xfdf/README.md#diagnose-missing-artwork)
  even on a successful import. On [hybrid forms](README.md#edit-a-hybrid-form), field
  exchange uses AcroForm values and leaves XFA packets unchanged.
  (`e1p`, `73p`, `yuk`, `v0nv`, `txgg`)

- **[Watermarks, headers and Bates numbering](README.md#add-watermarks-headers-and-bates-numbers)** —
  `AddWatermark` and `AddHeaderFooter` position stamps on the displayed page.
  `AddBatesNumbering` numbers each selected page once in document order
  and returns the next value for the following PDF. (`h8s`)

- **[PDF to HTML export](README.md#export-pdf-to-html)** — `doc.ToHtml()`
  and `page.ToHtml()` produce semantic HTML by default. A tagged
  paragraph can provide [replacement text and language](README.md#compare-semantic-html-with-page-text).
  Tagged figures
  use marked-content IDs to identify the image. Fixed mode [positions
  spans by baseline](README.md#check-fixed-html-text-positions) over a
  page backdrop and uses CSS font stacks by default.
  [Font embedding](README.md#embed-fonts-in-fixed-html) maps span characters
  to glyph IDs in inline and bundled WOFF fonts.
  `fonts: 'embed'` skips faces marked for restricted embedding.
  (`hdx`, `ec5`, `kkh`, `6c88`)

- **[Barcode generation](README.md#generate-barcodes-and-qr-codes)** — `page.AddBarcode`
  paints Code 128, EAN-13, EAN-8, UPC-A and QR as vector modules or a
  1-bit `/ImageMask` stencil with optional alternate text and layer.
  [Code 128](README.md#encode-control-characters-in-code-128) accepts all
  ASCII characters, using automatic A/B/C selection and single-character
  shifts. The geometry models work independently of PDF. [QR sizing](README.md#fit-a-qr-code-to-a-label)
  includes quiet zones inside the placement rectangle. (`66f`, `81g`)

- **[Annotation and form appearances in the renderers](README.md#preview-annotations-and-widgets)** — `ToImage` and `ToSvg` composite each visible annotation's `/AP /N` through the same Form-XObject path as page content, so both backends get it from one rule set (`{ annotations: false }` opts out). The visibility predicate and placement are shared with flatten, which is what makes rendering, search and flattening agree about which annotations draw. (`57b`)

- **Document optimization** — `doc.Optimize()` runs four passes by
  default. [Form resource pruning](README.md#prune-unused-form-resources)
  runs first, followed by font subsetting, stream deduplication and
  recompression. Disable pruning for [shared page and form font dictionaries](docs/superpowers/notes/2026-12-19-form-removal-and-flattening.md#compare-shared-font-dictionaries).
  Also disable it for [marked-content points](docs/superpowers/notes/2026-12-19-form-removal-and-flattening.md#measure-default-resource-pruning)
  that rely on default properties.
  The resource scan starts at the catalog so detached fields
  cannot retain fonts through their old default appearances. XFA or an
  incomplete scan sets `report.dr.skipped`. Subsetting preserves glyph IDs
  in TrueType and CFF programs and skips fonts with incomplete usage data.
  [Simple fonts](README.md#check-simple-font-subsetting) retain glyphs from
  all applicable mappings, including symbol tables and CFF glyph names.
  The optimizer [removes TrueType glyph names](README.md#when-optimization-removes-glyph-names)
  only when every user of the program can select glyphs by number.
  The optional [JPEG pass](README.md#downsample-photographs) recompresses
  eligible images and accepts only smaller streams. A DPI target scales
  a shared image once using its highest measured resolution. The report
  lists each replacement, its savings and the reasons for any skips.
  On [proof sheets with repeated labels](docs/superpowers/notes/2026-12-19-image-optimization.md#compare-framed-proof-sheets),
  deduplication can merge font programs even when further subsetting
  would increase their size.
  (`doo`, `kqy`, `4by`, `h7g5`, `gfs`)

- **Image codec breadth** — [JPEG 2000](README.md#jpeg-2000-decoding)
  decoding supports JP2 containers and bare J2K codestreams. `Decode()`
  returns interleaved 8-bit colour samples. `DecodeJpx()` also exposes
  dimensions, source precision and any declared opacity plane.
  [Compare the original grayscale and RGB streams](docs/superpowers/notes/2026-12-16-jpx-acceptance.md#compare-encoded-bytes-and-decoded-samples)
  (`kec`).
  [Three-layer fixtures](test/fixtures/jpx/PROVENANCE.md#three-quality-layers)
  verify the full lossless grayscale and RGB output (`pol`).
  [`JBIG2Decode`](README.md#jbig2-decoding) returns packed one-bit rows for
  generic regions and text regions with local or shared symbol dictionaries.
  The [PDF examples](docs/superpowers/notes/2026-12-18-jbig2-decoding.md#check-the-public-api)
  cover both dictionary locations. Other additions include the remaining JPEG modes (arithmetic SOF9/SOF10, lossless SOF3/SOF11, differential and hierarchical SOF5-7/SOF13-15), [12-bit DCT decoding](README.md#jpeg-decoding) and [CCITT fax decoding](README.md#ccitt-fax-decoding). [Partial redaction](README.md#redact-part-of-a-12-bit-jpeg) replaces the affected JPEG placement with Flate-compressed 8-bit RGB. Group 3 accepts one-dimensional and mixed rows. Use the actual height for [tagged Group 3 endings](test/fixtures/ccitt/PROVENANCE.md#tagged-end-of-data). Group 4 can stop at an end-of-block marker even when the declared row count is too high. A baseline JPEG *encoder* landed with them, for Optimize's image pass. The [JPEG comparisons](test/fixtures/jpeg/PROVENANCE.md) use libjpeg-turbo and mozjpeg for [RGB and grayscale](README.md#compare-grayscale-and-full-resolution-colour-jpegs), plus libvips and ImageMagick for [Adobe CMYK and YCCK](test/fixtures/jpeg/PROVENANCE.md#adobe-app14-sample-checks). (`kec`, `8t9`, `ac6`, `2qx`, `1hw`, `aw0`, `66o`)

- **[Web font input](README.md#embed-a-web-font) and CFF subsetting** —
  `AddFont` and `AddFontFile` reconstruct WOFF and WOFF2 in memory before
  embedding. Short deltas and repeated flags reduced the reconstructed
  Liberation Sans `glyf` table from 346,100 to 266,882 bytes (`8me`).
  The [WOFF2 fixtures](test/fixtures/fonts/PROVENANCE.md#woff2-fixtures)
  exercise transformed Liberation Sans outlines (`da9`), transformed
  Liberation Mono Italic metrics (`p6p`) and Nimbus Sans CFF input (`spv`).
  [Compare the saved fonts](docs/superpowers/notes/2026-12-18-font-sourcing.md#compare-input-fonts-with-the-pdf-and-html-output)
  before and after fixed HTML export. `Save` writes
  [CFF subsets](README.md#check-an-opentype-cff-subset) as `CIDFontType0C`.
  For the Nimbus Sans label “Café prices”, the CFF program shrinks from
  855 glyphs to 12 including `.notdef`. The [two-page example](README.md#check-a-stylesheet-font-across-a-page-break)
  also draws “Δοκιμή” and keeps 18 glyphs. If subsetting fails, the writer
  can embed the whole `OpenType` face. (`6al`, `y18`)

- **[Complex-text shaping](README.md#complex-text-shaping-embedded-opentype-fonts)** —
  Set `shape: true` on the embedded font or on `AddText`, `AddTextBlock`
  and `MeasureText` for bidi reordering, Arabic joining and OpenType layout.
  With or without shaping, [wrapped blocks](README.md#wrap-text-without-spaces)
  use UAX #14 opportunities inside words wider than the box. CJK text can
  continue in the next box without an inserted space. [Styled runs](README.md#continue-a-word-across-styled-runs)
  retain their colours across a break. An unbreakable sequence can still overflow.
  The built-in engine supports class-based contextual lookups, cursive
  attachment and mark-to-ligature positioning. It uses Unicode 16 data,
  with UAX #9 and #14 conformance tests.
  The [normalization assessment](docs/superpowers/specs/2026-07-10-unicode-normalization-assessment.md)
  deferred automatic NFC and NFD. Callers can [normalize before layout](README.md#choose-a-normalization-form-for-shaping).
  (`8u0`, `aq4`, `5pz`)

- **[Partial image redaction](README.md#images-under-a-redaction)** rewrites
  covered pixels. For [rotation and skew](README.md#redact-a-rotated-or-skewed-image),
  the writer tests pixel centers against the mapped rectangle. Check
  [centers on the boundary](docs/superpowers/notes/2026-12-16-redaction-coverage.md#check-a-cut-through-pixel-centres)
  in the saved image. Eligible
  images retain their colour space and bit depth. The RGB fallback
  handles [baseline](README.md#redact-part-of-a-baseline-jpeg) and
  [progressive JPEGs](README.md#redact-part-of-a-progressive-jpeg) and
  [grayscale JPEG soft masks](README.md#check-a-jpeg-soft-mask-after-redaction).
  It clears covered pixels to opaque black and
  uses Flate to avoid another lossy JPEG pass. An [untouched draw](docs/superpowers/notes/2026-12-16-redaction-coverage.md#two-draws-of-one-baseline-jpeg)
  can retain the complete original JPEG.
  [Inline images](README.md#redact-part-of-an-inline-image) stay inline after
  a partial edit. Check [other placements](README.md#check-two-placements-of-an-inline-image)
  and [named RGB spaces](docs/superpowers/notes/2026-12-16-redaction-coverage.md#named-inline-colour-spaces)
  in the saved file. [Inline stencils](README.md#redact-part-of-an-inline-stencil)
  keep their one-bit layout. Covered bits stop painting under either
  `/Decode` polarity. For [fax images](docs/superpowers/notes/2026-12-16-redaction-coverage.md#fax-images-after-partial-redaction),
  the change to Flate can invert uncovered pixels. [Check boundary samples and hidden images](README.md#check-the-pixels-under-a-redaction)
  because a replacement can expose pixels outside the marker.
  (`gq8`, `b3b`, `3ee`, `2zs`, `357`, `66r`, `njs`, `hu8`)

- **[Certificate-based (public-key) encryption](README.md#encrypt-with-certificate-based-public-key-encryption)** — the `/Adobe.PubSec` handler for both encrypt and decrypt, with RSA recipients (PKCS1-v1_5 or OAEP key transport), EC recipients (ECDH-ES key agreement with X9.63 KDF and AES key wrap), and per-recipient permission groups. (`5av`, `8kb`)

- **Rendering pages to SVG and PNG** — `page.ToSvg()` emits standalone SVG
  and `page.ToImage()` produces PNG with a TypeScript scanline rasterizer.
  They share a content-stream interpreter for nonzero and even-odd fills,
  strokes with dashes, joins and caps, clipping, affine image sampling,
  axial and radial shadings and glyphs from `glyf` and CFF outlines.
  Bundled substitutes cover non-embedded Standard-14 faces. SVG uses fill
  geometry for stroke-shaped clips because clipping paths ignore strokes.
  [SVG verification](test/fixtures/svg/PROVENANCE.md#verify-current-output)
  cross-checks Chrome rasterizations against resvg. The offline suite
  compares the PDF rasterizer with saved Chrome PNGs for [selected
  transparency cases](test/fixtures/svg/PROVENANCE.md#what-the-probes-distinguish). (`3sh`, `0k7`)

- **Accessibility auto-tagging** — `doc.AutoTag()` infers a `/StructTreeRoot` from layout: headings and paragraphs from document-wide font-size ranking, figures from drawn images, and tables through the same detector `GetTables` uses. `StructElement.MarkContent(page, region)` is the primitive underneath, marking every content stream the region covers with its own balanced `BDC … EMC`. (`pwi`)

- **[Optional content (layers / OCG)](README.md#change-layer-visibility)** —
  List layers and change their visibility in the default view or a named
  configuration. Editing a preset leaves the default view unchanged.
  Applying one also copies its [fallback for new layers](README.md#add-layers-and-assign-content).
  [Create layers and assign drawings](README.md#check-nested-layers-after-saving)
  independently of their panel order. [Evaluate nested visibility expressions](README.md#check-a-visibility-expression).
  In a membership dictionary, `/VE` takes precedence over `/P`.
  [Removing a layer](README.md#remove-a-layer-and-its-content)
  excises its marked content from pages and referenced Forms and cleans up
  XObject `/OC` bindings. Removing [a block inside a Form](README.md#remove-a-marked-block-inside-a-form)
  affects every draw of that Form. A [directly bound nested Form](README.md#check-a-layer-inside-a-nested-form)
  loses its resource entry and the call inside its parent. Objects drawn
  only in removed blocks are deleted. Check surviving draws in
  [Forms that use page resources](docs/superpowers/notes/2026-12-19-layer-removal.md#when-a-form-uses-page-resources).
  [Check shared annotation appearances](docs/superpowers/notes/2026-12-19-layer-removal.md#check-shared-xobjects)
  when the last page draw disappears.
  For indirect membership dictionaries in page
  `/Properties`, removal prunes both `/OCGs` and nested `/VE` expressions.
  It drops newly empty dictionaries and their mappings. [Form properties
  and direct dictionary values](docs/superpowers/notes/2026-12-19-layer-removal.md#check-properties-outside-the-page-cleanup)
  can retain null entries. A page property
  pointing straight to the deleted group is removed too, preventing a
  dangling reference when saving renumbers objects.
  (`ac0`, `hz2`, `3sn`, `647`, `gvu`, `10p`, `7kf`, `lzf`)

- **Table extraction** — `page.GetTables()` prefers tagged tables,
  then looks for ruling lines and aligned text. A top-level ruled grid
  needs an interior separator so a framed callout can remain ordinary
  content. [Stacked and side-by-side borderless tables](README.md#read-several-tables-on-one-page)
  can appear alongside [separate ruled grids](README.md#separate-ruled-grids-on-one-page).
  [Separate nearby grids by region](README.md#separate-nearby-tables-by-region)
  when a narrow gap looks like a column boundary.
  Tagged cells and [ruled cells with inset or shared borders](README.md#identify-a-nested-ruled-table)
  can contain [nested tables](README.md#walk-nested-tables). Geometry also supports
  [uniformly rotated layouts](README.md#map-a-rotated-table-to-the-page).
  Rotated grids report their angle in radians and keep their cell
  rectangles in upright coordinates. Axis-aligned geometry can also
  recover borders and shading. [Read cell text and bounds](README.md#extract-a-table-and-export-its-rows)
  from a selected region or the whole page. [`doc.GetTables()`](README.md#read-a-table-across-pages)
  joins adjacent slices by tagged owner or aligned columns and records
  their rectangles in `pageSpans`. Geometric joins omit matching first
  rows. Complete tagged grids retain repeated rows from the tree.
  [Tagged cells](README.md#read-a-tagged-table) can carry explicit header
  associations. `toHtml()` and `toMarkdown()` export the result.
  (`7y8`, `k33`, `5ct`, `7ac`, `84u`, `ajj`, `fwc`, `e2o`)

- **[Linearization (Fast Web View)](README.md#save-and-check-a-fast-web-view-pdf)** —
  `doc.Save({ linearized: true })` places the first page's objects and
  primary hint stream near the front, with two linked cross-reference
  sections. The writer uses Flate for hints when the estimated saving
  covers the filter overhead, even with classic tables. `doc.IsLinearized`
  describes the opened input. `verifyLinearization(bytes)` checks the
  saved layout and reads raw or compressed page-offset and shared-object
  hints. A damaged file can retain its header, so check the returned
  errors as well. (`cu8`, `9g8`)

- **PDF/A validation and conversion** — `doc.ValidatePdfA(level)` checks a curated, machine-decidable subset of ISO 19005 across parts 1–3 at levels b/u/a, and `doc.ConvertToPdfA` remediates toward b and u, returning a report of what was applied, what passed and what could not be resolved. Conversion is best-effort and never fabricates assets: it will not invent an ICC profile or an embedded font it does not have. A bundled sRGB profile backs the output intent. (`4wk`)

- **[PDF/UA validation and remediation](README.md#check-pdfua-findings).**
  `doc.ValidatePdfUa()` checks a subset of PDF/UA-1 by default. It
  reports a missing tree immediately. With a tree present, it checks
  language, title, role mappings, alternative text and content coverage.
  Warnings can remain on a passing report. `doc.ConvertToPdfUa()` can
  repair catalog and metadata entries. Reading order and descriptions
  still need review. (`hq6`, `pjx.5`)

- **[Tagged PDF](README.md#create-a-tagged-pdf).** `GetStructTree` exposes
  logical text, roles and parent links. `CreateStructTree`, `tag` and
  `MarkContent` connect elements to new or existing drawings.
  [Typed attributes](README.md#read-and-edit-structure-attributes) cover
  tables, lists and layout. [Page copies](README.md#keep-tags-when-copying-pages)
  retain surviving branches and rebuild parent mappings. Removing an
  annotation releases its structure reference so a full save can discard
  the removed object. (`pjx`, `pjx.1`, `pjx.2`, `pjx.3`, `pjx.4`)

- **[Structured and positioned text extraction](README.md#compare-positioned-fragments-and-text-blocks)** —
  `GetTextFragments` returns positioned runs in drawing order.
  `GetStructuredText` groups them into lines and blocks with page-space
  bounds and joined text. The gap check works in both directions so a
  list marker painted after its body can remain a separate run. (`cgs`)

- **[Digital signatures](README.md#certify-a-pdf-and-append-an-approval)** —
  `Sign` and `Certify` build CMS/PAdES signatures
  with RSA PKCS1-v1_5, RSA-PSS, ECDSA or Ed25519 using PEM, PKCS#12 or an
  external callback. Incremental signing preserves earlier signed bytes.
  Options include [visible signatures with images](README.md#sign-with-an-ec-or-ed25519-key-and-an-image),
  DocMDP certification, RFC 3161
  signature timestamps and [CAdES signed attributes](README.md#sign-with-cades-attributes)
  for PAdES. [`VerifySignatures`](README.md#read-a-signature-report) reports the optional commitment type and
  structured signer location. Verification covers integrity, signature validity, revision
  coverage, certificate paths, OCSP, CRLs and DocMDP permissions.
  (`stw`, `8kb`, `38p`)
- **[Document timestamps](README.md#append-and-verify-a-document-timestamp)**
  — Append validation data in `/DSS` and timestamp a revision with
  `AddDocumentTimestamp`. Inspect the token with `VerifyDocumentTimestamps`.
  `VerifySignatures` reports the structural PAdES level through `B-LTA`
  separately from certificate trust. [Check which revision each token
  covers](README.md#compare-timestamp-coverage-across-revisions) after later appends. (`zn6`)
- **[Signature field creation](docs/superpowers/notes/2026-12-19-document-timestamps-and-fields.md#follow-an-incremental-append)**
  — New signatures and timestamps share the AcroForm helpers used by
  field creation. The incremental update includes changes to indirect
  `/Fields` and `/Annots` arrays so both the field and the page widget
  survive reopening. [Prepared widgets](README.md#check-the-prepared-widget-before-appending)
  keep their original rectangle when filled by exact name. [Check the saved
  widget](README.md#check-a-saved-signature-widget) on imported forms (`jp31`).

- **[Font embedding and subsetting for authoring](README.md#embedding-a-font-arbitrary-unicode)** — `AddFont` and `AddFontFile` return a document-owned handle for measurement, stamps and wrapped blocks. Saving a [TrueType subset](README.md#check-a-truetype-subset) keeps the drawn glyphs and their components in `/FontFile2`. The Type0 font maps character codes back to text through `/ToUnicode`. (`gnr`)

- **[Font and text authoring](README.md#measure-text-and-choose-a-font)** — `page.MeasureText` and `page.AddText` support the 12 Latin Standard-14 faces with WinAnsi. [`page.AddTextBlock`](README.md#continue-justified-text-in-another-box) wraps lines with configurable leading and alignment, justifies eligible lines and returns overflow for the next box. [Block rotation](README.md#rotate-a-wrapped-text-block) turns the laid-out lines around the lower-left corner and preserves the remainder. [Link annotations and inline boxes](docs/superpowers/notes/2026-12-19-proof-sheets-and-text.md#check-rotated-links-and-inline-boxes) can stay in their unrotated positions. (`8u8`, `25u9`)

- **Page composition and navigation** — [Stamp](README.md#stamp-one-page-or-many)
  one page or share a single import across several targets. `NUp` creates
  [new sheets](README.md#frame-pages-on-a-proof-sheet) and can frame occupied
  cells. Frames follow the entire cell and leave unused positions on
  the last sheet blank. [Resize or scale](README.md#resize-or-scale-a-page) changes existing
  pages. Use zero-based indices for [logical labels](README.md#read-and-write-page-labels)
  and one-based page numbers for [named destinations](README.md#manage-named-destinations).
  [Check hidden layers](README.md#keep-hidden-layers-off-a-stamp-or-sheet)
  before copying artwork and [set destinations on the new sheets](README.md#point-a-destination-at-a-proof-cell).
  (`639`, `cyiw`)

- **Redaction and content editing** — [Search page text](README.md#search-text)
  and [replace matches](README.md#replace-text) in the original font when
  possible, with optional fallback fonts and paragraph reflow.
  [`RedactText`](README.md#redact-matching-text) accepts a literal or
  regular expression on a page or across the document. It counts a match
  once if it supplies one or more line boxes. Redaction removes covered content, prunes
  unused resources and normally removes touching annotations and fields.
  Metadata clearing is opt-in. Apply reviewed redaction marks before
  [flattening](README.md#flatten-annotations-and-forms). Baking the preview
  alone leaves the underlying content readable. (`638`, `vcc`, `g0rl`)

- **Annotations and XMP metadata** — [Typed handles](README.md#create-edit-and-remove-a-note) support creating, editing
  and deleting notes, stamps, links, FreeText, popups and [path annotations](README.md#edit-polygons-polylines-and-ink).
  [Local GoTo links](README.md#add-and-inspect-links) follow the target
  page after insertion. URI links keep the supplied address. (`c9p`)
  [Rubber stamps](README.md#add-a-rubber-stamp-annotation) can carry
  a named caption, custom text or an embedded image.
  [Rectangles, ellipses and lines](README.md#edit-rectangles-ellipses-and-lines)
  have typed handles and generated normal appearances. Line edits update
  the bounds to include the stroke, leaders and endings.
  [FreeText callouts](README.md#add-a-freetext-callout-and-popup) draw a
  leader from a text box. Attach a popup during creation or bind it to an
  existing annotation on the page. Only the parent supplies the artwork.
  [Text markup](README.md#mark-up-text-on-a-page) supports highlights,
  underlines, strikeouts and squiggly underlines. Several quadrilaterals
  can share one comment and one normal appearance. Highlights default
  to 0.4 opacity. [Overlapping quads](docs/superpowers/notes/2026-12-19-form-removal-and-flattening.md#overlapping-highlight-quads)
  receive multiple fills. Strokes remain opaque by default. All four
  accept an explicit opacity. After [XFDF import](README.md#exchange-a-mark-on-a-second-page),
  the receiving page supplies the selected text. `GetXmp` reads the
  catalog metadata packet. `SetXmp` and `SetMetadata` [mirror updates](README.md#mirror-document-properties)
  to eight shared fields between XMP and `/Info`. [ClearMetadata](README.md#clear-document-metadata)
  unlinks both document entries. [Note authors and comments](docs/superpowers/notes/2026-12-19-interactive-actions-and-stamps.md#phase-3-annotation-and-metadata-checks)
  remain on their annotations. (`tum`, `crz`, `pjo`, `82t`, `82q`, `q8t`, `vpm`, `byx`, `i1p`, `g6p`, `ur5`)

- **[Text stamping](README.md#stamp-text-on-a-page) and vector drawing.**
  `Page.AddText` places page numbers and rotated watermarks while keeping
  existing content. `Page.MeasureText` gives the advance in points.
  Repeated stamps on one page [reuse matching Helvetica and opacity resources](docs/superpowers/notes/2026-12-23-text-authoring-and-font-subsets.md#reopen-between-stamps).
  Existing opacity states can also [affect stamp color](docs/superpowers/notes/2026-12-23-text-authoring-and-font-subsets.md#check-the-stamp-color).
  `PageGraphics` uses the same helpers to register resources
  and add content streams. (`b3y`)

- **[Content streams](README.md#parse-and-serialize-content-streams) and extraction** —
  `parseContentStream` reads operators and operands from decoded page
  bytes, including inline image dictionaries and payloads.
  `serializeContentStream` writes a new byte array. [`Page.GetText()`](README.md#extract-text)
  groups positioned glyphs into words and lines. An invisible OCR
  layer can supply words on a scan. Pixels alone return an empty
  string. Extraction can miss
  [operands split from their operator](docs/superpowers/notes/2026-12-19-content-editing.md#split-an-operator-across-streams).
  It [infers spaces](README.md#check-inferred-spaces) from advances
  indexed by character code for simple fonts and CID for composite fonts.
  The StandardEncoding high range is complete.
  [`page.Images`](README.md#extract-and-replace-embedded-images) enumerates
  image XObjects through nested Forms. [`page.GetPaths()`](README.md#extract-vector-paths)
  reports painted and clipping paths with local geometry, transformed
  bounds and paint colors. (`6lc`, `5ua`, `e37`, `722`, `4m2`, `8i9`)

- **[Compressed output](README.md#compare-classic-and-compressed-saves) and save-time filters** —
  Full saves default to a classic table. `Save({ compressed: true })`
  packs non-stream objects together and writes a cross-reference stream
  (PDF 1.5 or later). This saves space on documents with many small
  dictionaries while leaving existing stream payloads separate.
  [`Save({ streamFilter })`](README.md#choose-a-stream-filter) wraps eligible
  streams in ASCII85 or ASCIIHex, or replaces their filters with LZW or
  RunLength before encryption. The encoder helpers are also available
  separately. (`9vv`, `ox6`, `3jf`)

- **[Outlines (bookmarks)](README.md#read-and-write-outlines-bookmarks)** —
  `GetOutlines()` reads a nested tree. `SetOutlines(items)` replaces it
  with titles, expansion states and destinations. Page targets use
  one-based numbers and default to a Fit view. An empty array removes
  the tree. (`5oh`)

- **[AcroForm field enumeration and filling](README.md#create-and-fill-acroform-fields)** —
  `doc.Form` lists terminal fields and finds them by full name. The tree
  walk carries inherited `/FT`, `/Ff` and `/V` to each field. Setters
  validate text, checkbox, radio and choice answers. Text and choice
  appearances use `/DA` and Standard-14 metrics and [clip overflow](README.md#check-for-clipped-field-text)
  inside the widget after painting the border. The field retains the full value.
  [Flattened text](README.md#fill-a-translated-html-control) can still
  expose the whole string through extraction.
  [Symbol and ZapfDingbats](README.md#check-symbol-and-zapfdingbats-advances)
  use per-code AFM advances, including distinct widths for the checkbox
  check and radio circle. [Missing button appearances](README.md#restore-missing-checkbox-and-radio-appearances)
  derive the marked state from `/AS`, the widget's `/Opt` entry or `/V`,
  falling back to `Yes`. (`jh9`, `xv8`, `5qz`, `7ur`)

- **Page operations and geometry** — Add or insert pages in named formats,
  remove and reorder pages, and combine documents with `Merge` or `Append`.
  `Split` creates one document per page. [`ExtractPages`](README.md#extract-selected-pages)
  copies a one-based selection into one document, preserving order and
  repeated pages. [Explicit labels](README.md#identify-repeated-pages-by-position)
  follow each copy. Unlabelled pages use their new positions.
  [Editing MediaBox or CropBox](README.md#set-the-page-boundaries)
  overrides an inherited value on one page without moving its content.
  [BleedBox, TrimBox and ArtBox](README.md#set-print-boundaries) are
  page-local and each defaults to the current crop.
  Explicit print boxes [keep their coordinates](README.md#check-pdfx-after-changing-page-boundaries)
  when the sheet changes.
  (`25c`, `5zi`, `k0c`, `b2p`, `8ol`, `31b`, `cjc`, `v54m`)

- **[Open password-protected PDFs](README.md#open-encrypted-pdfs).**
  `Document.Open` and `OpenFile` read RC4, AES-128 and AES-256-CBC text
  and metadata with the supplied password. Omitting it tries the empty
  password. A failed check throws `InvalidPasswordError`. See the
  [current save defaults](README.md#write-encrypted-output) before
  writing the result. (`u91`)

- **Live in-memory object model** — the library parses an entire PDF into an in-memory object model on `Open`, lets callers mutate that live model, and serializes a freshly renumbered document on `Save` (mark-sweep from `/Root` and `/Info`), replacing the earlier copy-through pipeline. No temp files, and `Save()` never mutates its inputs. (`j3y`)

- **Core parser and page extraction** — the foundation: PDF lexer and object grammar, classic cross-reference tables, cross-reference streams and hybrid `/XRefStm`, object streams, `FlateDecode` with PNG and TIFF predictors, a page-tree walker with attribute inheritance, a reachable-set extractor with a prune policy, and a serializer. `Document.Open`/`OpenFile`, `Document.Split()` and the Node file wrappers date from here. The lexer's central invariant was set here too: `Lexer.next()` never throws and always either consumes a byte or returns `eof`, and deciding that a token is a *syntax error* belongs to the caller — the only layer that knows which of the four grammars over this tokenizer is being read. (`x3n`)

### Changed

- **BREAKING — Node.js 22 or later is required.** The previous README
  listed Node.js 18 and the package omitted its runtime requirement.
  [`package.json`](package.json) now declares `engines.node` as `>=22`.
  If you use Node.js 18 or 20, upgrade your build and deployment environments
  before [installing the package](README.md#installation). (`ul19`)

- **BREAKING — `DocxOptions.backdrop`'s `'page'` value is now `'raster'`, and it renders a glyph-less backdrop.** The value is renamed because its meaning changed: it no longer rasterizes the whole page but only the page's *graphics*, which is exactly what `HtmlOptions.backdrop: 'raster'` has always meant. Keeping the old spelling would have left one word meaning glyph-less in HTML and full-page in DOCX — the cross-export collision the `background` → `backdrop` rename existed to prevent. DOCX deliberately does **not** gain HTML's other value, `'page'`: that pairing needs transparent text, and WordprocessingML has no transparent run colour to build it from (`w:color` carries no alpha, and `w14:textFill` would drag in an extension namespace this writer avoids), so the glyph-less backdrop is the only one DOCX can honestly offer — and the one that suits an editable format. See the Fixed entry below for what the behaviour change is. (`tvc4`)

- **BREAKING — `DocxOptions.background` is now `backdrop`, and its `'raster'` value is now `'page'`.** `ImageOptions.background` already meant `'white' | 'transparent'`, and the new `HtmlOptions` needed a third meaning for the same key; across option bags a caller mixes in one file, that has no compile-time guard. The value follows the key: leaving it as `'raster'` would make `backdrop: 'raster'` mean *glyph-less* in HTML and *full page* in DOCX. `ImageOptions.background` is unchanged — that one really is a background colour. Renders identically; the DOCX byte-identity fence is unmoved.

- **BREAKING — `splitPdf` was replaced by `Document.Split()`, and `Page.Save` removed.** The free function returned bytes and could only split; `Split()` returns `Document[]`, which composes with everything else the facade offers. `Page.Save` — added weeks earlier, with `splitPdf` delegating to it — went with it: a page is not independently serializable once the model is live and shared. (`k0c`)

- **BREAKING — the lowercase `open` entry point became `Open`.** Static entry points are PascalCase throughout the API and this was the only exception; the class itself was `PdfDocument` at the time and is now `Document`. (`efi`)

- **[Pending redaction marks](README.md#review-a-redaction-outline).**
  The normal appearance outlines each quad so reviewers can still see
  the original text. The fill and caption take effect on application.
  Flattening a visible mark with an appearance bakes the outline and
  consumes the mark while the text remains extractable. [Hidden marks](README.md#find-pending-redactions)
  can survive flattening and still apply. Review and apply approved
  marks before flattening. [Compare saved text and page warnings](docs/superpowers/notes/2026-12-16-redaction-coverage.md#compare-four-saved-copies)
  separately (`p7se`).
  ([`ar2o`](docs/superpowers/notes/2026-12-16-redaction-coverage.md#pending-marks-and-flattening))

### Fixed

- **A JavaScript action whose `/JS` is a stream is read** — 32000-1 table 217 makes `/JS` a text string **or** a text stream, and `parseActionDict` accepted only the string, so such an action read back as `undefined` **entirely** rather than merely without its script. Reachable from any annotation `/A` and any field `/AA`, not only from the document-level tree — that is simply where it bites hardest, since a large script is exactly what a producer stores as a stream. An undecodable stream still yields `undefined` rather than throwing: this grammar is one of the layers that ignores what it cannot read. (`lucg.4`)

- **JBIG2 intermediate region segments no longer draw on the page** — a type 36 (intermediate generic region) or type 4 (intermediate text region) is now decoded and held for a later segment to use as its reference, which is what ITU-T T.88 §7.4 defines it for; only the immediate forms (6/7, 38/39) composite. Both were drawn unconditionally before, which is wrong in the direction that looks right: in a conformant file the intermediate region is subsequently refined onto the same spot, so the page ended up with approximately the intended ink and no fixture could tell the difference. It bites once refinement regions decode, since the buffer this now keeps *is* the reference a refinement reads. A file carrying an intermediate region nothing consumes is not conformant and now contributes no ink for it. The profiles segment (type 52) is also skipped rather than refused — it carries no bitmap and belongs beside the page-information and end-of-* segments; it reached the `default:` refusal only because nobody had met one. Halftone, pattern dictionary, refinement, custom Huffman tables and Huffman-coded regions still refuse by name. (`utax.4`)

- **DOCX textbox mode drew every glyph twice** — `ToDocx({ mode: 'textbox' })` rendered its backdrop with `page.ToImage()`, the whole page including text, and then stacked *visible* text frames over it. Every glyph was therefore drawn twice: once baked into the raster, once re-rendered by Word from the frame with a substituted face, which does not land on the same pixels — so text came out doubled and slightly offset, worst wherever Word's substitute differed most from the embedded face. The backdrop now renders through `renderPageGraphicsToPng`, the same glyph-less export HTML's `backdrop: 'raster'` uses, so the frames are the only drawing of the text and it stays real, editable Word text — which is the whole reason textbox mode positions frames at all. Measured on a 36pt fixture: 690 dark pixels inside the first fragment's own quad before, 0 after, with the text still present in `document.xml`. The stacking order and the frame geometry are unchanged, and flow mode is untouched — its byte-identity fence did not move. No test caught this: the textbox suite asserted that a picture frame existed, never what was inside it. (`tvc4`)

- **`AutoTag` no longer drops every content stream but one** — a page whose `/Contents` is an array lost all but the busiest stream from the document model, and so from every export: `MarkContent` reduced a region to a single stream and left the rest unmarked, which is neither tagged nor artifacted. It fired `UntaggedContent` on a document we had just tagged. This is the everyday shape of an authored page, not a damaged one — `page.AddText` splices a new stream per call, so any page built from several stamps and then AutoTagged exported with all but the first stamp missing. Every covered stream now gets its own balanced `BDC … EMC` with its own MCID, all appended as kids of the one element. Found while building a fixture for `c3t7.8`. (`c3t7.10`)

- **Redaction left an orphaned widget in place entirely** — a covered form widget survived redaction whole and went on drawing its `/AP` over the marker box, whenever the field was not reachable from `/AcroForm /Fields`. Detaching just the widget is not enough either: `/AcroForm /CO` keeps the dead field and its value in the saved bytes, and for a radio group a sibling widget elsewhere keeps the shared field reachable, whose `/Kids` then keeps the "removed" widget reachable in turn — so detaching one of a group accomplishes nothing at all. The previous test for this shape asserted only that redaction did not throw, which the leak satisfies as readily as the fix does. (`vvft`)

- **[Standard-14 text widths](README.md#check-standard-14-text-widths)** — When a simple font omits `/Widths`, the interpreter uses an available program advance, then the face's AFM metrics. The previous flat 500-unit estimate could make `GetTextFragments`, `ToImage` and `ToSvg` disagree with the width used to place the text. [Compare Latin faces and encodings](README.md#compare-latin-faces-and-encodings). (`g6nt`)

- **A stray `>` aborted text extraction for the whole page** — an unmatched `>` is a delimiter no production claims, so it came back as a one-character keyword at an unchanged position; in a still-encrypted content stream that grew the operator list until the heap died. A damaged file must throw `PdfParseError`, never take the process down. (`0lns`)

- **Inflating an encrypted stream with no decryptor crashed the V8 worker.** (`oy0u`)

- **Arithmetic-coded JPEGs could turn into blocks of flat colour** after
  the first two minimum coded units. The decoder now reads the DC
  conditioning limits in the correct order. A [libjpeg-turbo image](test/fixtures/jpeg/PROVENANCE.md#comparing-the-libjpeg-images)
  exposed the reversal shared by the old decoder and test encoders.
  Its [rendered pixels](README.md#compare-arithmetic-and-baseline-jpegs)
  now match `testimgint.jpg` exactly. The [other baseline](test/fixtures/jpeg/PROVENANCE.md#compare-the-saved-page-with-the-source)
  uses different encoder settings.
  The [six-block check](docs/superpowers/notes/2026-12-17-scanned-images-and-embedded-fonts.md#separate-dc-and-ac-conditioning)
  detects a reversal in the writer alone. (`w6m`, `hof`, `ddl`)

- **Name `#XX` escapes in `0x80`–`0x9F` were decoded as windows-1252** rather than as the raw bytes a PDF name is made of. (`7kvh`)

- **[`Optimize` shrank a shared `/FontFile2` twice, blanking live glyphs](README.md#check-simple-font-subsetting)** — two font dicts pointing at one program had their usage sets applied independently, so the second pass blanked glyphs the first had proven live. (`4hf`)

- **[PDF/A conversion](README.md#check-the-saved-pdfa-version)** could save
  a PDF 1.4 input as PDF 1.7 after conversion to PDF/A-1. Conversion now
  sets the target catalog version even when the input header matches. (`5rx`)

- **Renderer defects found against goldens** — `ToSvg` mirrored clips vertically. The leaf element's transform applied the page flip a second time to clip coordinates already in device space. A vertically asymmetric fixture exposed the error in SVG while the raster output stayed correct. A [patterned line](test/fixtures/svg/PROVENANCE.md#stroke-shaped-clips-are-ignored--fixed) disappeared because its SVG clipping path had no fill area. The clip now uses the filled stroke outline. The renderer also applied the page flip twice to tiling patterns and rendered non-isolated groups as isolated. (`cul`, `csi`, `85a`, `7wg`)
- **[Pattern fills on text](README.md#check-pattern-fills-on-text)** — Raster and SVG output now clip the pattern to the glyphs. A selected fill pattern can still [hide a solid text stroke](docs/superpowers/notes/2026-12-18-page-rendering.md#pattern-fills-and-solid-strokes). (`1z2m`)

- **[Tagged annotation removal and flattening](README.md#remove-or-flatten-a-tagged-widget)**
  could leave detached annotations in saved files through stale `/OBJR`
  references. Removal now clears those references and prunes elements
  emptied by the edit. [Other tagged annotations](README.md#remove-one-of-two-tagged-annotations)
  keep their place under a shared owner. Flattening replaces a resolvable reference with
  marked content in the same position, preserving reading order and
  alternate text. [Compare the saved field and tag](docs/superpowers/notes/2026-12-19-form-removal-and-flattening.md#compare-a-tagged-hybrid-widget)
  when flattening a hybrid form. (`hob8`, `4dqa`)

- **PDF/UA validation missed untagged vector artwork.** Bare fills and
  strokes now contribute to the page's `UntaggedContent` warning, including
  artwork in Form XObjects. A Form drawn inside marked content inherits
  the placement's marking. [Check direct shading separately](docs/superpowers/notes/2026-12-18-authoring.md#compare-path-paints-with-direct-shading).
  ([`hdsx`](docs/superpowers/notes/2026-12-18-authoring.md#painted-paths-and-pdfua))

- **Redaction left unmarked content in tagged PDFs.** Marker fills are
  now artifacts. Replacement text or an imported overlay Form gets a
  paragraph so the replacement stays in the structure tree.
  ([`nmjf`](docs/superpowers/notes/2026-12-16-redaction-coverage.md#marker-and-overlay-tagging))

- **[Flattening](README.md#flatten-annotations-and-forms) could leave a
  permanent note window on the page.** Popup appearances are now skipped
  even for open windows. Baking a parent also removes its popup from the
  page without counting an extra draw. (`vdp`)

- **HTML export mishandled some tables and figures.** `Table.toHtml` emitted invalid `scope` and `headers` values, and semantic HTML skipped tagged tables when only their cells carried page references. The exporter now builds each table directly from its structure element. A rectangle alone no longer creates a table in extraction, AutoTag or semantic HTML. [Aligned rows inside a frame](docs/superpowers/notes/2026-12-19-semantic-figures-and-tables.md#aligned-text-inside-a-card) can still form a table. Tagged figures now include encodable image sources. [Mixed direct and child images](docs/superpowers/notes/2026-12-19-semantic-figures-and-tables.md#check-the-order-of-a-composite-figure) can appear out of order. (`tqw`, [`6g6o`](docs/superpowers/notes/2026-12-19-semantic-figures-and-tables.md#tagged-tables-without-a-page-reference), [`b96c`](docs/superpowers/notes/2026-12-19-semantic-figures-and-tables.md#ruled-cards-and-tables), [`btqp`](docs/superpowers/notes/2026-12-19-semantic-figures-and-tables.md#tagged-figure-sources))

- **Annotations could expose redacted text.** Notes retained their contents
  and could draw over the marker. `Redact`, `RedactText` and `ApplyRedactions`
  now remove overlapping annotations by default. A covered widget removes
  its whole field, even across pages. `keepAnnotations: true` retains those
  annotations and their data. Applied marks are still consumed.
  ([`mssf`](docs/superpowers/notes/2026-12-16-redaction-coverage.md#overlapping-annotations-and-fields))

- **FreeText boxes and callouts could display a substitute font.** The
  appearance selected `/Helv` while its own font dictionary registered
  `/F0`. Creation and regeneration now select the font registered
  in the appearance, even when the page uses the same key for another
  face. ([`cu3b`](docs/superpowers/notes/2026-12-18-authoring.md#compare-page-and-appearance-fonts))

- **[Contextual alternates](README.md#compare-contextual-alternates) could
  disappear** when a font used GSUB type 5 format 1. The parser now
  reads `seqLookupCount` before the remaining glyph IDs, so a matching
  sequence can invoke its substitution. See the [matching and nonmatching
  examples](docs/superpowers/notes/2026-12-17-codecs-standards-and-loaders.md#contextual-glyph-substitution)
  and the separate [format 3 limitation](docs/superpowers/notes/2026-12-17-codecs-standards-and-loaders.md#coverage-offsets-in-format-3). (`2wm`)

- **[Cursive attachment](docs/superpowers/notes/2026-12-17-codecs-standards-and-loaders.md#built-in-shaping-and-cursive-attachment)**
  now uses each run's bidi direction for horizontal spacing. The font's
  `RIGHT_TO_LEFT` flag selects the vertical attachment parent. (`97x`)

- **PDF/X registered ICC conditions** — Added 22 names after the [profile-free X-3 checks](test/fixtures/pdfx/PROVENANCE.md#check-the-output-condition).
  The [56 registered names](test/fixtures/pdfx/PROVENANCE.md#check-registered-names)
  exclude three compatibility spellings accepted by family selectors. (`h1h`)
