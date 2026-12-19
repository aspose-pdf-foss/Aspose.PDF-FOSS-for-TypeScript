# Aspose.PDF FOSS for TypeScript

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-blue.svg?logo=node.js)](package.json) [![Contributors](https://img.shields.io/github/contributors/aspose-pdf-foss/Aspose.PDF-FOSS-for-TypeScript.svg)](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-TypeScript/graphs/contributors)

[![Aspose.PDF FOSS for TypeScript](https://products.aspose.org/media/pdf/typescript/banner-readme.png)](https://products.aspose.org/pdf/typescript/)

Aspose.PDF FOSS for TypeScript is a free, open-source, zero-dependency TypeScript library for
reading, manipulating, and writing PDF files in Node.js.

The library parses an entire PDF into an in-memory object model on `Open`. All mutations (page
edits, metadata changes, reordering) act directly on that live model, and `Save()` serializes a
fresh, renumbered document by default for unsigned input. Use [`Save({ incremental: true })`](#save-an-incremental-revision)
to append edits to an opened PDF. Reopened signed and AppendOnly PDFs preserve their earlier
revisions by default. See [saving signed files](#save-a-reopened-signed-pdf)
and [writing files safely](#write-a-pdf-to-disk).

Full saves use the catalog's `/Version` when present, then the input header.
Split, extraction, and imposition retain the source version. Merging pages
carries the highest source version. Newly authored documents default to PDF
1.7. Compressed output, linearization, encryption, Brotli, and full-rewrite
signing can require a higher version.

Read `doc.Version` and `doc.ID` to inspect the effective version and saved file
identifiers. Use [`doc.ConvertToPdf20()`](#migrate-a-pdf-to-20) for a standalone
PDF 2.0 migration.

## Navigation

- [At a Glance](#at-a-glance)
- [Key Capabilities](#key-capabilities)
- [Installation](#installation)
- [Dependencies](#dependencies)
- [Quick Start](#quick-start)
- [Additional Examples](#additional-examples)
  - [Cancel operations and report progress](#cancel-operations-and-report-progress)
  - [Connect an AI model and choose a workflow](#connect-an-ai-model)
  - [Read scanned pages or add searchable text](#recognize-text-on-scanned-pages)
  - [Summarize, ask and describe images](#summarize-ask-and-describe-images)
  - [XML and workflow interoperability](#xml-and-workflow-interoperability)
  - [Save an incremental revision](#save-an-incremental-revision)
  - [Read and write large PDFs](#read-and-write-large-pdfs)
  - [Choose a merge method](#split-and-merge-documents)
  - [Merge PDF files on disk](#merge-pdf-files-on-disk)
  - [Check bookmarks and attachments after merging](#check-bookmarks-and-attachments-after-merging)
  - [Merge compatible XFA forms](#merge-compatible-xfa-forms)
  - [Inspect earlier revisions](#inspect-earlier-revisions)
  - [Protected PDFs and version handling](#protected-pdfs-and-version-handling)
  - [Read a Factur-X or ZUGFeRD invoice](#read-a-factur-x-or-zugferd-invoice)
  - [Assemble or replace a hybrid invoice](#assemble-or-replace-a-hybrid-invoice)
  - [Read and write XMP metadata](#read-and-write-xmp-metadata)
  - [Validate and convert PDF/A-4](#validate-and-convert-pdfa-4)
  - [Set viewer preferences](#set-viewer-preferences)
  - [Set page mode and page layout](#set-page-mode-and-page-layout)
  - [Add page transitions](#add-page-transitions)
  - [Inspect page artifacts](#inspect-page-artifacts)
  - [Export embedded images to files](#export-embedded-images-to-files)
  - [Convert colours to gray, RGB or CMYK](#convert-colours-to-gray-rgb-or-cmyk)
  - [Use an ICC destination profile for CMYK](#use-an-icc-destination-profile-for-cmyk)
  - [Embed registered fonts during standards conversion](#embed-registered-fonts-during-standards-conversion)
  - [Read CJK text and vertical columns](#read-cjk-text-and-vertical-columns)
  - [Inspect legacy fonts and calculator functions](#inspect-legacy-fonts-and-calculator-functions)
  - [Rotate a wrapped text block](#rotate-a-wrapped-text-block)
  - [Check Standard-14 text widths](#check-standard-14-text-widths)
  - [Choose OpenType features](#choose-opentype-features)
  - [Tag drawings and mark decoration](#tag-drawings-and-mark-decoration)
  - [Update a FreeText appearance](#update-a-freetext-appearance)
  - [Render plain text](#render-plain-text)
  - [Render a Word document](#render-a-word-document)
  - [Search page and annotation text](#search-text)
  - [Choose a form editing workflow](#choose-a-form-editing-workflow)
  - [Review a redaction outline](#review-a-redaction-outline)
  - [Check annotations and fields after redaction](#overlapping-annotations-and-fields)
  - [Share a form field across pages](#share-a-form-field-across-pages)
  - [Remove a field](#remove-a-field)
  - [Split shared widgets into independent fields](#split-shared-widgets-into-independent-fields)
  - [Rename fields and place widgets](#rename-fields-and-place-widgets)
  - [Clone a field within or between PDFs](#clone-a-field-within-or-between-pdfs)
  - [Align field text vertically](#align-field-text-vertically)
  - [Exclude fields from form data exports](#exclude-fields-from-form-data-exports)
  - [Recalculate form fields on save](#recalculate-form-fields-on-save)
  - [Enable custom calculations and formats](#enable-custom-calculations-and-formats)
  - [Fill a PDF template from records](#fill-a-pdf-template-from-records)
  - [Read saved XFA dataset fields](#read-saved-xfa-dataset-fields)
  - [Write saved XFA dataset fields](#write-saved-xfa-dataset-fields)
  - [Read dynamic XFA pages](#read-dynamic-xfa-pages)
  - [Resolve local XFA prototypes](#resolve-local-xfa-prototypes)
  - [Convert an XFA form to an AcroForm](#convert-an-xfa-form-to-an-acroform)
  - [Evaluate XFA events during conversion](#evaluate-xfa-events-during-conversion)
  - [Render linear XFA barcodes](#render-linear-xfa-barcodes)
  - [Read emphasis and script position](#read-emphasis-and-script-position)
  - [Distinguish ruled tables from cards](#distinguish-ruled-tables-from-cards)
  - [Detect a borderless table](#detect-a-borderless-table)
  - [Frame pages on a proof sheet](#frame-pages-on-a-proof-sheet)
  - [Render HTML to PDF](#render-html-to-pdf)
  - [Use stylesheet fonts in HTML import](#use-stylesheet-fonts-in-html-import)
  - [Lay out an invoice with flex and grid](#lay-out-an-invoice-with-flex-and-grid)
  - [Print HTML with page breaks and local links](#print-html-with-page-breaks-and-local-links)
  - [Export PDF to HTML](#export-pdf-to-html)
  - [Keep one tagged table across pages](#tagged-tables)
  - [Export a tagged table to HTML](#export-a-tagged-table-to-html)
  - [Keep figures and descriptions together in HTML](#keep-figures-and-descriptions-together-in-html)
  - [Reuse an SVG on several pages](#reuse-an-svg-on-several-pages)
  - [Size filtered SVG artwork](#size-filtered-svg-artwork)
  - [Check pattern fills on text](#check-pattern-fills-on-text)
  - [Check text, shading and overprint](#check-text-shading-and-overprint)
  - [Choose a raster output format](#choose-a-raster-output-format)
  - [Export selected pages to one TIFF](#export-selected-pages-to-one-tiff)
  - [Choose TIFF compression](#choose-tiff-compression)
  - [Import scans at their recorded size](#import-scans-at-their-recorded-size)
  - [Encode raw raster samples](#encode-raw-raster-samples)
  - [Decode JBIG2 scans](#jbig2-decoding)
  - [Compress bilevel scans with JBIG2](#compress-bilevel-scans-with-jbig2)
  - [Save streams with Brotli](#save-streams-with-brotli)
  - [Flatten transparency on selected pages](#flatten-transparency-on-selected-pages)
  - [Flatten transparency for PDF/A-1](#flatten-transparency-for-pdfa-1)
  - [Render page thumbnails](#render-page-thumbnails)
- [API Reference](#api-reference)
- [Documentation & Resources](#documentation--resources)
- [Scope and Limitations](#scope-and-limitations)
  - [Map facade operations to Document and Page](#map-facade-operations-to-document-and-page)
  - [Choose how to handle document scripts](#choose-how-to-handle-document-scripts)
- [Development and Testing](#development-and-testing)
- [License](#license)

## At a Glance

```mermaid
flowchart TD
  subgraph StartingPoints["Starting Points"]
    direction LR
    i1["An existing PDF file"]
    i2["An HTML document"]
    i3["Markdown text (CommonMark/GFM)"]
    i4["PostScript or EPS"]
    i5["A Word document (.docx)"]
    i6["An Excel workbook (.xlsx)"]
    i7["Scans and image frames"]
  end
  PRODUCT["Aspose.PDF FOSS for TypeScript"]
  subgraph Capabilities["Core Capabilities"]
    direction LR
    subgraph capl[" "]
      direction TB
      c1["Parse and repair PDF documents"]
      c2["Edit pages, metadata and content streams"]
      c3["Author text, vector graphics and images"]
      c4["Build tables, flow layouts and multi-page documents"]
      c5["Create, fill and flatten AcroForm fields"]
    end
    subgraph capr[" "]
      direction TB
      c6["Manage annotations, outlines, layers and attachments"]
      c7["Encrypt, sign and validate PDF/A, PDF/X and PDF/UA"]
      c8["Extract and search text, tables and vector paths"]
      c9["Render images and export HTML, Markdown, DOCX, XLSX and EPUB"]
    end
  end
  subgraph Outputs["Outputs"]
    direction TB
    o1["A PDF file"]
    o2["SVG, PNG, JPEG, TIFF, BMP, GIF or WebP images"]
    o3["HTML, Markdown, DOCX, XLSX or EPUB files"]
  end
  StartingPoints --> PRODUCT --> Capabilities --> Outputs
```

## Key Capabilities

- **Generator XML** — [bind and save Aspose.Pdf templates](#bind-an-asposepdf-xml-template) with styled paragraphs, spanning table cells, vector shapes and images. Supply a transform to generate a layout from your own XML.
- **Text-page layout** — preview and [close excess vertical gaps](#preview-and-close-gaps-on-a-page), [compact two adjacent pages](#compact-two-adjacent-pages) when the second page’s text fits, or [stack two or three columns](#stack-columns-on-a-page) with highlights following the marked lines.
- **hOCR import** — [make scanned pages searchable](#import-hocr-words) with word boxes from an hOCR provider, or read the words and their PDF coordinates without editing the document.
- **AI copilots** — [connect a model you choose](#connect-an-ai-model) to summarize selected pages, answer questions with excerpts, recognize scanned text or generate alternative text for figures. You can also supply a dedicated OCR engine.
- **[Scan inspection](#inspect-scanned-pages)** — find ink bounds, blank candidates and pixel-identical pages, including copies with different hidden text.
- **[Scan cleanup and cell extraction](#clean-scans-and-extract-grid-cells)** — preview crops, select duplicates to drop or divide a spread into clipped pages.
- **[Unequal horizontal slices](#slice-pages-at-unequal-heights)** — cut selected pages at distances measured from the displayed top edge, with the other pages kept in source order.
- **[Document segmentation](#split-documents-into-segments)** — split at bookmark destinations, text matches or blank sheets. Each segment carries its source page numbers and an editable document.

- **PostScript/EPS import** — `doc.AddPostScript(bytes, options?)` appends vector, image and extractable-text pages synchronously. Plain PS may emit multiple pages. EPS always emits one cropped page using outer DSC BoundingBox/HiResBoundingBox, including deferred trailer bounds and DOS TIFF/WMF preview wrappers. Jobs can [download horizontal CID-keyed TrueType fonts](#import-downloaded-truetype-fonts), including outlines supplied incrementally through `GlyphDirectory`. Supply additional fonts explicitly with `fonts: [{ name, bytes }]`. Definitions and resource budgets are job-local. Failed jobs leave existing pages and objects unchanged. The interpreter supports a bounded language subset.

- [Render a page](#choose-a-raster-output-format) as PNG, JPEG, TIFF, BMP, GIF or WebP.
  [Export selected pages to one TIFF](#export-selected-pages-to-one-tiff) or
  [import frames as PDF pages](#import-scans-at-their-recorded-size).
- Render [page thumbnails](#render-page-thumbnails) with `doc.ToThumbnails({ maxSize: 256 })`: one image
  per page, fitted to a pixel bound with rotation and aspect ratio preserved.
- Parse both classic cross-reference tables and cross-reference streams, including object
  streams (`/ObjStm`); every filter (`FlateDecode` with PNG/TIFF predictors, `LZWDecode`,
  `ASCII85Decode`, `ASCIIHexDecode`, `RunLengthDecode` and
  [`BrotliDecode`](#save-streams-with-brotli)) has a matching encoder.
  [Open a damaged PDF](#check-and-repair-a-salvaged-document) and inspect
  `doc.recovery` for rebuilt references and known losses. Check the surviving
  page tree with `doc.Validate()` and fix repairable issues with `doc.Repair()`.
- Open files you did not write under a resource policy with bounded defaults: `LoadLimits` caps
  input size, object counts, nesting, decoded stream size, filter expansion, image and canvas
  pixels and content tokens, and a file past a bound raises `ResourceLimitError` naming the limit
  instead of exhausting memory. It reduces known amplification; it is not a sandbox — see
  *Scope and Limitations*.
- Remove hidden data in one call: `doc.Sanitize()` strips metadata (`/Info` and every XMP
  packet), every action and script, attachments and annotations, private application data and
  thumbnails, and flattens the form and the optional content, then reports what each category
  removed. Opt in to `pagesToImages` to replace every page with its rendering, which also removes
  what a page hides in its own content. Any category can be kept.
- Open password-protected PDFs with RC4, AES-CBC or AES-256-GCM. Write RC4 or AES-CBC
  encrypted output, or use an `/Adobe.PubSec` certificate envelope for RSA/EC
  recipients. Digital signatures (`await doc.Sign(signer, opts?)`/`doc.Certify`) support the
  `adbe.pkcs7.detached` (CMS) and `ETSI.CAdES.detached` (PAdES) subfilters from a `.p12`/`.pfx`
  keystore, DocMDP certification, RFC 3161 timestamps (`AddDocumentTimestamp`), LTV validation
  data (`AddValidationData`, `/DSS`), and [signature and timestamp verification](#security).
  Verification also reads [historical Adobe SHA-1 signatures](#verify-historical-adobe-signatures).
  If `Sign` or `Certify` reports that an encrypted PDF needs a rewrite, save it with
  its encryption and reopen it with its credential before signing. An explicit `encrypt`
  option on sealed signed bytes raises `UnsupportedFeatureError`.
  For signed encrypted PDFs, `AddValidationData` encrypts the appended data with the
  existing file key and preserves the signed byte prefix.
  Signature verification uses configured trust anchors. You can also opt into
  [host CA certificates](#use-host-trust) and [revocation discovery](#discover-revocation-endpoints).
  Revocation verification authenticates the issuer and OCSP responder and requires
  current evidence. A conclusive CRL must cover the full direct issuer scope.
  `VerifySignatures({ at })` sets the evidence evaluation time. OCSP responses without
  `nextUpdate` are accepted for up to 24 hours after `thisUpdate`.
  The DER size limits are 512 KiB for OCSP and 4 MiB for CRLs.
  [Review signature evidence](#review-signature-evidence-before-editing) by certificate
  and issuer. You can [combine CMS, DSS and caller evidence](#combine-revocation-evidence)
  and [require complete path coverage](#require-complete-revocation-coverage).
  Preview the effects of [clearing an approval](#clear-an-approval-signature)
  or [removing reader usage rights](#remove-reader-usage-rights) before editing.
  Reports include signed byte coverage and structural findings. Signature reports can
  also attribute later changes to content and compare signed and current page appearances.
- Access and edit every page through `doc.Pages` — all five boundary boxes, rotation, resources,
  decoded content — and manipulate the page set with `AddPage`, `InsertPage`, `RemovePage`,
  `Reorder`, `Split`, `ExtractPages`, `Append` and `Document.Merge`.
- Give a text, image, or page stamp a `stampId` to [find and remove it after saving](#remove-content-stamps-by-id).
- Stamp and flow text with `AddText`, `AddTextBlock` and `doc.NewFlow`.
  Use the 12 Latin Standard-14 faces, [load a font file](#embedding-a-font-arbitrary-unicode)
  or [select a family by name](#find-a-font-by-family-name). Embedded fonts
  support optional bidi, Arabic and OpenType GSUB/GPOS shaping.
- Import [literal plain text](#render-plain-text) with `doc.AddPlainText` or `textFileToPdf`: Courier layout,
  indentation and tab stops, wrapped lines, automatic pagination and form-feed page breaks.
  Missing glyphs are rejected; supply an embedded font for Unicode text.
- [Span table rows and columns](#span-table-rows-and-columns), repeat a design
  with [tiling patterns](#fill-and-stroke-with-tiling-patterns) or place
  a [reusable template](#place-a-reusable-template) across pages.
- Draw vector graphics with `page.Graphics()` (lines, shapes, [gradient strokes](#draw-a-gradient-stroke)) and
  embed raster images (JPEG, PNG, BMP, TIFF) or vector SVG assets with `page.AddSVGObject(data,
  [x, y, w, h], opts?)` — the SVG importer covers gradients, `/SMask`/`/S /Alpha` masks, markers,
  patterns, filters (`opts.filterScale`), `<textPath>`, a real CSS cascade, and an `opts.font`/
  `opts.resolveImage` hook for fonts and non-`data:` image references; anything it cannot draw is
  named in `result.skipped`. [Reuse one SVG drawing](#reuse-an-svg-on-several-pages) for repeated artwork.
- Stamp a repeating text or image watermark (`doc.AddWatermark(opts)`), fill header/footer bands
  with page/date/Bates tokens (`doc.AddHeaderFooter(opts)`), and stamp a chained Bates sequence
  (`doc.AddBatesNumbering(opts?)`) across a 1-based page range or range string (e.g.
  `'1-5,8,12-'`).
- Build tables (`createTable`, spans, pagination, auto-fit columns) and multi-column flow
  documents (`doc.NewFlow`) with headings, lists, images and floats, including a table of
  Flavored Markdown (GFM). [Render HTML to PDF](#render-html-to-pdf) with
  HTML5 parsing and CSS layout. Both can place content in a flow, in a
  rectangle or across a document.
  Flavored Markdown (GFM). Use `AddMarkdown` or `AddHtml` in a flow, in a page
  rectangle or across a document. `AddHtml` uses an HTML5 parser and CSS layout.
- Generate Code 128, Code 39, EAN-13, UPC-A, EAN-8, QR, PDF417, and Data Matrix barcodes as vector shapes
  or a 1-bit image mask. Impose pages into N-up sheets or a saddle-stitch booklet with
  `doc.NUp` or `doc.Booklet`.
- Read [CJK text and vertical columns](#read-cjk-text-and-vertical-columns)
  using built-in Adobe mappings. Extract text with `GetText`,
  `GetTextFragments` or `GetStructuredText`, tables (`GetTables`, including
  cross-page stitching and a `{ region }` option to constrain extraction to a page-space
  rectangle), and vector paths (`GetPaths`) from any page. Edit individual paths or
  export a selection to SVG. Search or replace text with `Search`/`ReplaceText`,
  including annotation-carried and annotation-drawn text.
- [Import a Word document](#render-a-word-document) as reflowable content,
  with a report of omitted content and layout changes.
- [Combine encoded images](#combine-image-files) at their original pixel sizes with `composeImages` to make a PNG strip or a multipage TIFF.
- Audit print resolution with `page.GetImagePlacements({ minDpi })`. Each draw reports its bounds and effective DPI along both axes. Call `Hide()` or `Replace(data)` on a placement to change that draw alone.
- [Replace or remove a page image](#replace-or-remove-an-image-resource) with
  `page.Images`. Use `page.InlineImages` for inline operators and
  [image placements](#edit-one-image-placement) for a single draw.
- [Convert a PDF to grayscale](#convert-a-pdf-to-grayscale) and inspect
  converted images, JPEG re-encoding and skipped objects.
- [Redact content](#redact-content) by rectangle or text search. Apply edits immediately
  or [review the outlines](#review-a-redaction-outline) before applying them. Redaction removes affected glyphs, image pixels,
  supported vector artwork and associated accessibility text.
- Create, fill and style AcroForm fields, regenerate their appearance streams so values render
  without `/NeedAppearances`, and round-trip field data through FDF/XFDF import and export.
  [Share one field across pages](#share-a-form-field-across-pages), remove a widget
  or [split widgets into independent fields](#split-shared-widgets-into-independent-fields).
  [Remove a field](#remove-a-field) to delete all its widgets.
  [Rename a field or move its widget](#rename-fields-and-place-widgets) on a rotated page.
  [Clone a field](#clone-a-field-within-or-between-pdfs) to reuse its settings in another PDF.
  [Align text vertically](#align-field-text-vertically) in tall boxes before printing.
  [Exclude selected fields](#exclude-fields-from-form-data-exports) from FDF, XFDF, JSON and XML exports.
  [Recalculate totals on save](#recalculate-form-fields-on-save) and inspect failures before writing.
- [Edit saved XFA data](#write-saved-xfa-dataset-fields) in place or
  [convert the template to an AcroForm](#convert-an-xfa-form-to-an-acroform).
  Recover stored calculations or [evaluate supported events](#evaluate-xfa-events-during-conversion).
- Read, write and search annotations, including reply threads, state, measurements and
  printer marks. Links can navigate within a PDF, target embedded PDFs, invoke viewer commands,
  or [change layer and annotation visibility](#control-layer-and-annotation-visibility). [Resolve an attachment destination](#inspect-an-embedded-pdf-destination)
  on demand or [choose a bookmark format](#choose-a-bookmark-format) for
  Java, C# or C++. [Export a standalone HTML index](#export-a-bookmark-index)
  with links back to the PDF and optional external web links.
  Manage page labels, named destinations, document-level JavaScript, embedded-file attachments and
  portfolios (`SetCollection`/`GetCollection`, with per-file custom values via
  `Attachment.SetField(name, value)`), and manage optional-content (OCG) layers including
  authoring, visibility resolution, layer deletion and flattening to one configuration.
- Export the structure of a tagged PDF as [logical XML](#export-tagged-pdf-structure-as-xml) with `doc.ToXml()`. Nested tables and inline links keep their place in reading order.
- [Recover unmapped text from glyph outlines](#recover-unmapped-text-from-glyph-outlines) in `GetText()` and `Search()` using reference fonts and candidate characters you supply.
- Read and author tagged-PDF structure — `doc.GetStructTree()`/`doc.IsTagged`/`doc.Lang` read it
  [`AutoTag` infers structure from layout](#infer-and-review-reading-order) for an untagged document, and
  `doc.CreateStructTree()`/`element.Append(...)`/`element.NextMcid(page)`/
  `PageGraphics.BeginMarkedContent` let you author your own and mark content into it — page
  operations that copy structure (`Split`, `ExtractPages`, `Append`, `Document.Merge`) carry a
  tagged source's tree along automatically unless `{ preserveStructure: false }` opts out — then
  validate against PDF/UA, and validate or convert to PDF/A and PDF/X with a detailed, honest
  report of what was and wasn't fixed.
- [Render a page](#check-text-shading-and-overprint) to SVG or a raster image
  (PNG/JPEG/TIFF/BMP/GIF or optional WebP). Check invisible OCR text,
  clipped artwork, gradients, meshes and overlapping inks.
  Choose [RGB, grayscale or bilevel output](#choose-a-raster-output-format).
  Supply a [trusted raster backend](#use-a-custom-raster-backend) per call to use your own renderer with the same image encoders.
  Save multiple pages in one TIFF. [Choose LZW or PackBits](#choose-tiff-compression)
  for any colour mode, or Group 3 (1D) or Group 4 for bilevel pages.
  Export a document to [HTML](#export-pdf-to-html), [Markdown](#export-pdf-to-markdown), DOCX or EPUB. Semantic HTML, Markdown and flow DOCX
  can [keep vector plots as cropped images](#keep-plots-in-editable-exports). HTML and DOCX also offer positioned layouts.
- [Convert spreadsheets](#choose-a-spreadsheet-workflow) in either direction.
  Append visible Excel worksheets as static PDF pages or opt into
  [editable worksheet fields and viewer calculations](#import-worksheets-as-interactive-forms).
  Export detected tables with optional native values, styles and pictures, or
  turn each PDF page into a positioned worksheet.
- Optimize fonts, duplicate streams, compression and form resources in place.
  Opt into [lossless JBIG2](#compress-bilevel-scans-with-jbig2) for 1-bit scans
  or lossy JPEG downsampling for photographs. Inspect `OptimizeReport` for
  savings and skipped objects. Colour conversion is a separate operation.

<details>
<summary>View Full Capability Details</summary>

#### Detailed Capability Reference

- **Parsing** — classic cross-reference tables and cross-reference streams, object streams (`/ObjStm`); stream decoding for `FlateDecode` (with PNG/TIFF predictors), `LZWDecode`, `ASCII85Decode`, `ASCIIHexDecode`, `RunLengthDecode`, and `BrotliDecode`, including multi-filter chains. Matching stream **encoders** — `ascii85Encode`, `asciiHexEncode`, `lzwEncode`, `runLengthEncode`, plus `encodeStream(bytes, filter)` — build streams in any of these filters (`FlateDecode` too).
- **Encrypted documents** — `Document.Open(buf, { password })` accepts a user or owner password for RC4 (R2–R4), AES-128 (R4 `AESV2`), AES-256-CBC (R5–R6 `AESV3`) and AES-256-GCM (V6/R7 `AESV4`). Invalid credentials throw `InvalidPasswordError`. [`doc.Authentication`](#open-encrypted-pdfs) identifies the successful role and whether the user password is empty. `doc.Permissions` reports the stored flags for either credential. AESV4 is [read-only](#rewrite-an-aesv4-input).
- **Page access** — `doc.Pages` exposes one `Page` per page with all five boundary boxes (`MediaBox`, `CropBox`, `BleedBox`, `TrimBox`, `ArtBox` — read/write), `Rect`, `Rotate` (read/write), `Resources`, `Contents` (decoded), and `Annotations`.
- **Page manipulation** — `AddPage`, `InsertPage`, `RemovePage`, `Reorder`. A blank page defaults to A4; pass a `PageFormat` (`.A4`/`.Letter`/`.Legal`, `PageFormat.custom(w, h)`, `.landscape()`/`.portrait()`) to size it. Pages can be copied between documents: pass a `Page` from any document as the argument instead (the copy keeps that page's own size).
- **[Split and merge](#split-and-merge-documents)** — copy selected pages
  or merge whole documents with bookmarks, named destinations, attachments
  and compatible XFA forms. [Merge files on disk](#merge-pdf-files-on-disk)
  to copy eligible large stream payloads directly to the output.
- **Content streams** — `parseContentStream` tokenizes a page's content into operators and operands (including inline images); `serializeContentStream` writes them back.
- **[HTML parsing](#html)** — `parseHtml` reads a string. `parseHtmlBytes` detects the encoding of a byte array. Both return an `HtmlDocument` with HTML, SVG and MathML namespaces, template contents and processing instructions. Pass the tree directly to [`AddHtml`](#render-html-to-pdf).
- **Text stamping** — `page.AddText(text, x, y, options)` stamps text (watermarks, page numbers) using any of the 12 Latin Standard-14 fonts (Helvetica/Times/Courier × regular/bold/italic) or an embedded font loaded [by name](#find-a-font-by-family-name), file or bytes, preserving existing content; supports font selection, font size, RGB color, rotation, opacity, and left/center/right alignment. `page.AddTextBlock(text, [x, y, w, h], options)` flows multi-line text into a rectangle with word-wrap, `align`/`valign`, custom `leading`, [`rotate`](#rotate-a-wrapped-text-block), and overflow remainder. Both accept **text decoration** — `underline`, `strikethrough` and a text-tight `background` fill (metrics-driven by default, or overridden per call), plus `behind` to sink the stamp beneath existing page content — forwarded through flow paragraphs, table cells, TOC rows and watermarks/headers/footers. [`page.MeasureText(text, fontSize?, font?, opts?)`](#check-standard-14-text-widths) returns the advance in points.
- **Hyphenation** — opt-in `hyphenate: { lang }` on `AddTextBlock`, Flow paragraphs and lists (or once on the flow), table cells and `AddMarkdown`: a word that does not fit breaks at the rightmost Liang-pattern point that fits, with a drawn hyphen, and a word wider than the whole column hyphenates before falling back to the plain split. Patterns for en-US, en-GB, de, fr, es, it, nl, pt and pl come from TeX's hyph-utf8 (`hyphenationLanguages()` lists them); a tag matches by RFC 4647, so `en` and `de-AT` work, and an unlisted region falls back to its language (`en-AU` → en-US). French and Italian elisions (`l’organisation`) hyphenate too. `mode: 'manual'` uses only the soft hyphens (U+00AD) already in the text, which are then invisible except at a break. In a Standard-14 face the hyphen drawn at a break is written as WinAnsi code `0xAD` — the same glyph at the same width as `-` — so it extracts as a soft hyphen (U+00AD) rather than `-`, a later `ReplaceText({ adjust: 'reflow' })` knows it for a break and rejoins the word, and the Markdown, HTML, DOCX and EPUB exports join the two halves into one word; an embedded font draws `-`, since one of its glyphs has one Unicode meaning. Off by default, and then output is unchanged.
- **Tab stops** — `tabStops` on `AddTextBlock`, Flow paragraphs, headings and list items (or once on the flow) moves the text after a tab to a stop: left, right, centre or decimal-aligned, with an optional leader — dots, middle dots, hyphens, underscores or a solid line. Past the last stop come default stops every `defaultTabInterval` (36pt). Stops are measured from the left text edge, before any indent, as Word measures them; a tab that finds no stop on its line ends the line. Leaders are artifacts in tagged output. `AddDocx` renders Word's own tab stops, resolved down the style chain. Off by default, and then a tab draws nothing, as before.
- **Complex-text shaping (i18n)** — with an embedded OpenType font, `AddText` and `AddTextBlock` support Unicode bidi ordering, Arabic joining, GSUB substitution, and GPOS kerning and mark placement. [Choose OpenType features](#choose-opentype-features) for individual runs. Enable built-in shaping with `{ shape: true }`, or register a per-font callback with `doc.AddFont(bytes, { shaper })` for scripts such as Devanagari and Khmer. Use `GetText({ actualText: true })` to read caller-shaped text in logical order.
- **Vector drawing** — `page.Graphics()` returns a buffered `PageGraphics` builder for lines, rectangles (square or rounded), circles/ellipses, arcs, polylines/polygons, and arbitrary paths with stroke/fill state (color, axial and radial gradient fills, [pattern fills and strokes](#fill-and-stroke-with-tiling-patterns), line width/cap/join/miter-limit/dash, constant opacity); `apply()` splices the drawing into the page, preserving existing content. [Tag meaningful drawings and mark decoration](#tag-drawings-and-mark-decoration) to avoid `UntaggedContent` warnings for bare fills and strokes.
- **[Reusable templates](#place-a-reusable-template)** — Draw text, images, tables and vectors into `tpl.page`. The first `PlaceOn` freezes the drawing as a Form XObject. Reuse it across pages with placement-specific sizing, opacity, rotation and tagging.
- **[Image insertion](#insert-images)** accepts JPEG, PNG, BMP and TIFF.
  Select a TIFF frame with `page`, keep indexed palettes and use supported
  alpha channels as soft masks. JPEGs retain their compressed bytes.
- **[SVG embedding](#reuse-an-svg-on-several-pages)** — `page.AddSVGObject(data, [x, y, w, h], opts?)` parses an SVG asset and draws it as a Form XObject fitted to the rectangle, honouring the file's own `viewBox`/`preserveAspectRatio` (override with `opts.fit`: `'meet'`/`'slice'`/`'fill'`) and always clipping to the rect. Covers paths (all commands including arcs), `rect`/`circle`/`ellipse`/`line`/`polyline`/`polygon`, `g`/`defs`/`use`, `clipPath`, `transform` lists, and solid paint (`fill`, `stroke`, widths, caps, joins, dashes, `fill-rule`, opacities) from presentation attributes and inline `style=`. **Gradients** — `linearGradient` and `radialGradient` on a fill or a stroke — become PDF shading patterns: stops (`offset`, `stop-color`, `stop-opacity`, including hard colour edges), `gradientUnits` (`objectBoundingBox` and `userSpaceOnUse`), `gradientTransform`, `spreadMethod` (`pad`, `reflect` and `repeat`, on linear and radial gradients alike), and `href`/`xlink:href` reuse between gradient elements. A **per-stop varying `stop-opacity`** is exact too, rendered through a luminosity `/SMask` — a grayscale twin of the shading inside a transparency group — while a uniform one folds into the constant alpha. Where a shape's fill and stroke need *different* masks the two are painted as separate operations, which is exact; inside a `<text>` element, where that split is not available, the mask is dropped and the gradient named in `result.skipped`. **Text** — `text` and `tspan`, including mixed content and `<text>` reached through `<use>` — renders too: `font-family` (a CSS list, generics included), `font-weight`/`font-style`/`font-size`, per-character `x`/`y`/`dx`/`dy`/`rotate` lists, `text-anchor` (per anchored chunk), `dominant-baseline`, `letter-spacing`/`word-spacing`, `textLength` with both `lengthAdjust` modes, `text-decoration`, gradient fills, and SVG's whitespace collapsing (`xml:space="preserve"` opts out). Two text limitations, both about fonts an SVG cannot carry: a **`font-family` outside the 12 Latin Standard-14 faces is silently substituted** with the nearest of them (serif → Times, monospace → Courier, otherwise Helvetica) and is *not* named in `skipped` — pass `opts.font` with a `doc.AddFont()` handle to supply the real face — while characters the resolved face cannot encode (anything outside WinAnsi, absent such a handle) are dropped and *do* name `text` in `skipped`, since ink that should exist does not. **Masks** — `<mask>` on a shape or a group, through a PDF soft mask, and exact: SVG's mask value is luminance × alpha, and a luminosity group composited over black scales colour by alpha, so the two definitions coincide. `maskUnits` and `maskContentUnits` (both unit systems), the `-10%`/`120%` default region, nested masks, and `mask-type: alpha` (a `/S /Alpha` soft mask) are all handled. A mask whose region has no area, or whose target is missing, draws the element unmasked and names it in `result.skipped`. **Markers** — `marker-start`, `marker-mid`, `marker-end` and the `marker` shorthand on `path`, `line`, `polyline` and `polygon`, drawn as a shared Form XObject placed at each vertex. `markerWidth`/`markerHeight`, `refX`/`refY` (in viewBox coordinates), `markerUnits` (`strokeWidth` and `userSpaceOnUse`), the marker's own `viewBox`/`preserveAspectRatio`, `overflow`, and `orient` (`auto`, `auto-start-reverse`, or a fixed angle) are all handled; mid-vertex angles bisect the adjoining tangents. **CSS** — a `<style>` element anywhere in the document (including inside `<defs>`, and including one that appears *after* the elements it styles) is honoured: type, class, id, universal and grouped selectors plus descendant (`g .a`) and child (`g > rect`) combinators, cascaded by specificity, source order and `!important`. Presentation attributes sit at the bottom of that cascade, where CSS places them, so any matching rule outranks them; inline `style=` still beats a normal rule. Rules reach paint, text, gradient `<stop>` and the reference properties — `clip-path`, `clip-rule`, `mask` and `filter` — alike, so a stylesheet can both apply a clip and switch one off with `clip-path: none`. At-rules (`@media`, `@import`, `@font-face`), attribute and pseudo-class selectors, and sibling combinators are **not** supported and name `style` in `result.skipped` — `@font-face` in particular can never be honoured, since an SVG cannot carry a font program; use `opts.font` instead. **Patterns** — `<pattern>` becomes a PDF tiling pattern: `x`/`y`/`width`/`height` under `patternUnits` (`objectBoundingBox` default or `userSpaceOnUse`), `patternContentUnits`, `patternTransform`, `viewBox` + `preserveAspectRatio`, and `href`/`xlink:href` reuse between pattern elements. Tile content is anything the walker can draw — shapes, groups, `use`, clip paths, gradients, text, and nested patterns behind a cycle guard — emitted as the pattern's own content stream with its own resources. `overflow="visible"` is honoured by growing the pattern's `/BBox` past its step so cells overlap and content spills; where spilled content overlaps a neighbouring cell, PDF leaves the paint order between cells implementation-dependent, so stacking may differ from a browser's. A pattern with no children, or with a zero-area tile, paints nothing and is *not* reported — SVG mandates that outcome, as it does for a stopless gradient. **Images** — `<image>` embeds a `data:` URI carrying a PNG or JPEG as an Image XObject: `x`/`y`/`width`/`height` (an absent dimension takes the image's intrinsic pixel size, or is derived from the other through its aspect ratio) and `preserveAspectRatio` (all nine align keywords with `meet`/`slice`/`none`, the `slice` overflow clipped to the element rect). The declared media type is ignored in favour of the bytes' own magic numbers, since data URIs in the wild carry wrong ones. Two elements sharing an href embed one XObject. An href that is **not** a `data:` URI — a relative path, `http:` — embeds nothing and names `image` in `result.skipped` unless you pass `opts.resolveImage`, a synchronous `(href) => Uint8Array | undefined` the library calls for any href it cannot decode itself (including a `data:` payload whose bytes are not PNG or JPEG). Returning `undefined` declines and reports as before; a throw propagates, since that is a bug in the caller rather than a missing image. The library never fetches an href itself, so fetch the bytes first and resolve out of a map. A payload that is **`image/svg+xml`** is parsed and drawn as a nested Form XObject rather than a raster: the `<image>` rect becomes a new viewport, the payload's own `viewBox` and `preserveAspectRatio` fit its content into it (the `<image>`'s own `preserveAspectRatio` is not consulted), and the result is clipped to the rect. The payload is a separate document — its ids, stylesheet and markers do not see the enclosing file's, and vice versa — while anything it could not render is still reported in the outer `skipped`. Nesting is capped at 4 levels, past which the element reports `image`; so do a malformed payload and one whose root is not `<svg>`. A payload that is neither a raster nor SVG is reported the same way; a zero or negative `width`/`height` draws nothing and is *not* reported, as SVG mandates. `fill-opacity` is correctly ignored for an `<image>`, which SVG does not apply it to; only group `opacity` reaches the image's constant alpha. **Filters** — `filter="url(#…)"` covers **all of SVG 1.1's filter primitives** plus `feDropShadow`: `feBlend`, `feColorMatrix` (`matrix`/`saturate`/`hueRotate`/`luminanceToAlpha`), `feComponentTransfer` (`identity`/`table`/`discrete`/`linear`/`gamma`), `feComposite` (Porter-Duff and `arithmetic`), `feConvolveMatrix`, `feDiffuseLighting`, `feDisplacementMap`, `feDropShadow`, `feFlood`, `feGaussianBlur`, `feImage`, `feMerge`, `feMorphology`, `feOffset`, `feSpecularLighting`, `feTile` and `feTurbulence` (`fractalNoise` and `turbulence`, with `stitchTiles`), together with `feDistantLight`/`fePointLight`/`feSpotLight`, `filterUnits`/`primitiveUnits`, per-primitive subregions, `in`/`result` wiring, and `color-interpolation-filters` (linearRGB by default, `sRGB` opt-in). `feImage` resolves a same-document element reference or a `data:` URI raster; an external href is refused unless `opts.resolveImage` supplies its bytes, since the library never fetches one itself (with a resolver present such an href reaches rasterization, so one that then declines reports `filter` rather than `feImage`). PDF has no filter model, so a filtered subtree is generally **rasterized**: it renders correctly but is resolution-bound, and its text stops being extractable or searchable. Four chain shapes escape that, because PDF expresses them exactly — a lone `feOffset` (and the one-node `feMerge` that means the same thing), a lone `feFlood`, and `feFlood` + `feComposite operator="in"`, the recolour-an-icon recipe, which becomes an `/S /Alpha` soft mask. These stay vector, keep their text extractable, ignore `filterScale`, and are **not** named in `rasterized`. `opts.filterScale` (default 2, max 8) sets that resolution as a multiple of the placed size, and every element flattened this way is named in the result's **`rasterized`** array — distinct from `skipped`, which still means a fidelity loss. `FillPaint` and `StrokePaint` are supported for solid paint — infinite planes of the element’s own `fill`/`stroke`, with `none` giving a transparent plane; per SVG 1.1 §15.7.3 these are the *paint*, so `fill-opacity`/`stroke-opacity` are deliberately not folded in, and a plane is the filter region rather than truly infinite. An unresolvable `in`, a malformed `feConvolveMatrix` kernel, a lighting primitive with no light source, a `FillPaint`/`StrokePaint` naming a gradient or pattern, or the `BackgroundImage`/`BackgroundAlpha` pseudo-inputs make the element draw **unfiltered** and report — visible ink beats silently dropped content. A filter region with no area renders the element as nothing and is *not* reported, as SVG mandates. `feTurbulence` and the lighting primitives are ports of the spec's published reference implementations, so they are verified against browser-rendered goldens in `test/fixtures/svg-filter/` rather than against themselves. **`<textPath>`** lays text along a path: `href`/`xlink:href` to a `<path>` or SVG 2's inline `path=`, with `startOffset` (a length or a percentage of path length), `side` and `spacing`. Glyphs are placed by the midpoint of their advance and rotated to the path's tangent, so they stay real text — extractable and searchable — and an underline turns with them. Absolute `x`/`y` do not apply to text on a path (only `dx`/`dy` do), and a glyph whose midpoint falls beyond either end is not rendered, as SVG mandates; neither is text on a path with no extent. `method="stretch"` warps the glyph outlines along the curve instead of placing upright glyphs: the run is painted as vector contours — gradients, patterns and strokes all still apply — with an invisible text layer behind it, so it stays extractable and searchable. Standard-14 outlines come from the bundled metric-compatible substitutes, so their shapes are approximate in the same way `ToImage` is; pass `opts.font` for the real face. A face with no outline source falls back to `align` and names `textPath` in `result.skipped`, as does a `href` that resolves to nothing, which draws the text on the baseline rather than dropping it. Group **`opacity`** composites the subtree as a unit through a PDF transparency group, so overlapping children no longer darken where they cross. Where the element paints exactly once — a shape with only a fill or only a stroke, or an `<image>` — the alpha folds into the graphics state instead, which is exact and avoids a Form XObject per faded shape.
- **Table authoring** — `createTable()` builds rows/cells with fixed/fractional column widths, [column and row spans](#span-table-rows-and-columns) that stay together across page and column breaks, plus a table→row→cell style cascade (borders, background fills, H/V alignment, padding); `page.AddTable(table, x, top, { width })` lays it out and draws it, continuing a too-tall table onto further pages (manual remainder or `autoPaginate`), with optional repeating header rows (`setRepeatingRowsCount`) and `table.autoFitColumns()` to size columns from their content instead of splitting the width equally (proportional to each column's widest unwrapped line, floored at its widest single word, falling back to equal shares when even the floors do not fit; Markdown tables use it by default, hand-built ones opt in) and per-cell images (`cell.setImage`). [Tagged tables](#tagged-tables) keep cell text and header scopes in reading order across pages. Borders and backgrounds are artifacts.
- **Table of contents** — `page.AddTOC(entries, [x, y, w, h], opts?)` renders a TOC: titles wrapped to a title column and indented by `level`, dot leaders, right-aligned page labels (defaulting to each target page's logical `/PageLabels` label), and one borderless GoTo link per row. Rows are atomic; a too-long TOC returns a re-drawable `remainder` or appends pages with `autoPaginate`.
- **Flow layout** — `doc.NewFlow({ format, columns, columnGap, margin*, paragraphSpacing, tagged })` builds a multi-column document flow. `flow.AddParagraph(text, options)` adds word-wrapped body text, `flow.AddHeading(level, text, options)` adds a heading (level 1–6 → a default size ramp and Helvetica-Bold, both overridable, kept with the element after it by default), `flow.AddList(items, options)` adds a bullet or numbered list (nestable, per-item style overrides), `flow.AddImage(data, options)` places a JPEG/PNG as its own atomic block, and `flow.AddColumnBreak()` forces the next column; every element accepts `spaceBefore`/`spaceAfter` and `clear`. `doc.NewFloatingBox({ width, padding, border, background, radius, backgroundImage })` builds a box of paragraphs and images (its `border` takes the table `sides` vocabulary, so a left-rule pull-quote is `sides: { left: true }`; `radius` rounds its corners, `background` may be a linear or radial gradient, and `backgroundImage` stretches, covers, contains or tiles a picture behind its content) that either `flow.AddFloatBox(box, 'left' | 'right')` floats so surrounding text wraps in the narrowed channel beside it, or `flow.AddFloatingBox(box)` places in the flow itself as an atomic block with nothing beside it. `flow.Render()` appends freshly sized pages (`PageFormat.A4`/`Letter`/`Legal`/`custom`, `.landscape()`/`.portrait()`) and auto-paginates across columns and pages; with `tagged: true` it also emits logical structure (`/H1`–`/H6`, `/P`, `/L`/`/LI`/`/Lbl`/`/LBody`, `/Figure`). `headingNumbering` numbers every heading in the flow — 1., 1.1. by default, or Word-style per-level templates such as `Chapter %1`, `A.` or `i.`. Two callbacks draw running heads and footers: `onPage(page, index)` as each page is created, underneath the content, and `onRendered(pages)` once afterwards, knowing the page count — and in a tagged flow what they draw is a pagination artifact automatically.
- **[Markdown to PDF](#render-markdown-to-pdf)** accepts text or a parsed tree.
  Mix headings, styled paragraphs, lists, quotes, code, rules and images with
  other Flow content. Enable `gfm` for task items, tables with repeating headers,
  strikethrough, extended autolinks and [footnotes](#add-footnotes-and-endnotes).
  Links get a clickable area on each line. For accessible output, supply
  tags, language and title, then check the saved PDF with `ValidatePdfUa()`.
- **[HTML to PDF](#render-html-to-pdf)** — `flow.AddHtml` appends to a flow, `page.AddHtml` places into a page rectangle, and `doc.AddHtml` appends and paginates a whole document. HTML5 tree construction and the CSS cascade resolve author and default styles before layout. Blocks and inline content share the paginated, taggable Flow engine with hand-built content. Block frames preserve backgrounds, borders, and corner geometry across fragments. A clearing descendant can move below a float while its wrapper paints continuously at full width. Static stylesheet fonts and registered fonts participate in line fitting before PDF embedding. The default HTML serif uses the Standard-14 Times face when no matching face is registered. `doc.AddHtml` adopts the source's `<title>` unless you supply one. Author page breaks with `break-before: page` or `page-break-before: always`. Local links resolve to an `id` or `a[name]` in the same import. Tables support spans, repeating headers, styled inline content, and legacy widths, padding and spacing. Images can be block figures or inline content. Inspect `unsupported` for declarations the cascade could not use and `skipped` for dropped or degraded constructs. [Print example](#print-html-with-page-breaks-and-local-links) · [Import diagnostics](#convert-html-bytes-and-inspect-diagnostics)
- **[Flex layouts in HTML to PDF](#lay-out-an-invoice-with-flex-and-grid)** — Lay out rows or columns, wrap items, distribute space within min/max bounds and align first or last baselines in horizontal writing mode. Tall rows can continue across pages.
- **[Grid layouts in HTML to PDF](#lay-out-an-invoice-with-flex-and-grid)** — Use numbered or named lines, template areas, spans, automatic placement, gaps and alignment in horizontal writing mode. Size tracks with `minmax()` and `repeat()` including `auto-fill` and `auto-fit`. A `subgrid` can share row or column tracks and their names.
- **[Positioned and transformed HTML](#lay-out-an-invoice-with-flex-and-grid)** — Apply relative offsets to blocks and inline text. Absolute boxes with automatic insets use the source position, flex alignment or grid placement. Fixed and absolute descendants retain their stacking context. `z-index` orders sibling layers. Sticky boxes can shift within the print area. Page content and links follow the same two-dimensional transforms across page breaks.
- **Footnotes and endnotes** — a Flow run cites a note with `{ text, footnote: { content } }` or `endnote`; the note body is text, runs, or any flow elements (a list or an image in a note). Marks are numbered across the flow — footnotes arabic, endnotes lower roman, or roman, alpha or `* † ‡` symbols, with an explicit `mark` taking no number — and drawn raised after the run. A footnote goes at the foot of the column holding its reference, under a separator rule: a line whose note cannot fit below it moves to the next column with its note, and a note too long for a column continues at the foot of the next. Endnotes follow the flow's content, or start a new page. A tagged flow writes each note as a `/Note` with an `/ID` (registered in the structure tree's `/IDTree`) placed right after the reference it belongs to. `TextRun.rise`, the baseline shift that raises the mark, is available on any run.
- **Flow blocks** — `AddCodeBlock`, `AddQuote`, `AddRule` and `AddTable` beside the existing `AddParagraph`/`AddHeading`/`AddList`/`AddImage`, with public element builders (`paragraph`, `heading`, `list`, `image`, `codeBlock`, `quote`, `rule`, `table`) for composing nested content.
- **Barcodes** — `page.AddBarcode(spec, [x, y, w, h], opts?)` generates and places 1D (Code128, Code 39, EAN-13, UPC-A, EAN-8) and 2D (QR, PDF417, Data Matrix) barcodes as vector rectangles or a 1-bit `/ImageMask` stencil (`render: 'raster'`), with `color`, `quietZone`, human-readable `text` for 1D codes, `layer`, and [symbol marking](#tag-drawings-and-mark-decoration) (`tag`/`alt`/`artifact`). QR auto-selects mode (numeric/alphanumeric/byte), version (1–40), and mask, at any of the four ECC levels; PDF417 takes an error-correction level and a column count, and Data Matrix ECC 200 a square or rectangular shape, both encoding non-Latin-1 text as UTF-8 under ECI 26. The pure generators (`makeCode128`/`makeCode39`/`makeEan13`/`makeUpcA`/`makeEan8`/`makeQr`/`makePdf417`/`makeDataMatrix`) return a module model for custom placement. Generation only — decoding is out of scope.
- **Page composition** — `page.StampWith(src, opts?)` places another page's content (from this or another document) onto the page as a shared Form XObject — letterheads, watermarks, backgrounds. The source is imported once and left untouched; by default it is fitted to the page's CropBox and drawn on top (`mode: 'underlay'` draws behind), with `rect`, `opacity`, and an extra clockwise `rotate` (0/90/180/270) options. `doc.Overlay(src, opts?)` is the multi-page convenience: `src` may be a `Page` or a `Document` (first page used), imported **once** and placed on every page (or just `pages: [...]`) — the same `underlay` / `rect` / `opacity` / `rotate` options apply. `doc.NUp(cols, rows, opts?)` imposes the document's pages `cols`×`rows` per sheet into a **new** `Document` (this one untouched), each page scaled-to-fit and centered in its grid cell (`pageSize`, `margin`, `gutter`, row/column `order`, and [`drawBorder`](#frame-pages-on-a-proof-sheet) to frame occupied cells). `doc.Booklet(opts?)` imposes the pages as a saddle-stitch booklet into a **new** `Document` — padded to a multiple of 4 and reordered so printing duplex and folding down the middle reads in sequence, two pages per printed side (`binding` for an RTL book, `pageSize`, `margin`, `gutter`, and `creep` to compensate for the fore-edge push-out of nested sheets). By default the whole book is one signature; `sheetsPerSignature` splits it into several separately-folded signatures (40 nested sheets is not physically foldable), the last one short unless `padSignatures` pads every signature full. `page.Resize(box, opts?)` sets the MediaBox/CropBox (optionally scaling content to fill it) and `page.Scale(factor)` uniformly scales a page's content and boundary boxes.
- **Page decoration** — `doc.AddWatermark(opts)` stamps a repeating text or image watermark across a page range (exactly one of `text`/`image`), `doc.AddHeaderFooter(opts)` fills up to three cells per band (`header`/`footer` × `left`/`center`/`right`), and `doc.AddBatesNumbering(opts?)` stamps a Bates sequence, returning the next unused number so a run chains across a document set. Text carries `{page}`/`{total}`/`{label}`/`{date}`/`{time}` tokens (and `{bates}`), resolved per page; an unknown token throws rather than stamping literal text. Pages are selected with a 1-based array or a range string (`'1-5,8,12-'`). Positioning presets (`diagonal`, `center`, the four corners and edge centers) anchor to the page **as displayed**, so stamps land correctly and upright regardless of `/Rotate` or a non-zero CropBox origin, with `opacity`, `rotate`, `margin`, and overlay/underlay options. A diagonal watermark auto-fits to the page diagonal; an image watermark is embedded once and shared across every stamped page. Pass `artifact: true` to any of the three to write each stamp as a typed pagination artifact — `/Artifact <</Type /Pagination /Subtype /Watermark>>`, or `/Header` or `/Footer` with its `/Attached` edge — which `page.Artifacts` then reports and which a tagged document does not count as untagged content. A Bates number takes Header or Footer from its band, and no subtype at `center` or `diagonal`. Off by default, so existing output is unchanged.
- **[Text extraction](#extract-text)** — `page.GetText()` reads text in
  reading order, including Form XObjects and invisible OCR text. Use
  `GetTextFragments()` for [styled runs](#read-emphasis-and-script-position)
  in content order and `GetStructuredText()` for a tree
  of blocks, lines and fragments. All three exclude switched-off layers by
  default. Pass `{ includeHidden: true }` to include them. Hidden glyphs
  still advance the pen. Text replacement and redaction also inspect hidden
  occurrences.
- **[Composite fonts and vertical writing](#read-cjk-text-and-vertical-columns)** —
  The library resolves embedded encoding maps and 195 predefined Adobe
  CMaps. Five character collections supply Unicode when `/ToUnicode` is
  missing or incomplete. Search, raster rendering, SVG and fixed-layout
  HTML use the writing direction and metrics in the PDF.
- **Table extraction** — `page.GetTables()` reads tagged tables or reconstructs
  grids from [ruling lines](#distinguish-ruled-tables-from-cards) and
  [aligned text](#detect-a-borderless-table). [Read merged cells and nested tables](#read-merged-cells-and-nested-tables).
  Use `table.toHtml()` to preserve spans or `table.toMarkdown()` for a pipe
  table. `doc.GetTables()` joins adjacent slices of the same tagged table.
  For untagged grids, it compares columns and removes repeated headers.
  See [how page breaks affect table tags](#check-tables-across-page-breaks).
- **Vector path extraction** — `page.GetPaths()` returns the page's painted vector graphics as positioned `PagePath[]`: each carries its subpaths (lines + cubic beziers, `re` normalized to a closed rectangle, `v`/`y` normalized to full cubics) in the drawing stream's user space, the CTM in effect at paint time, a device-space bounding box (including bezier control points), resolved fill/stroke color (sRGB `[r,g,b]` 0–255) with its colorspace family (`DeviceRGB`/`DeviceCMYK`/`ICCBased`/`Separation`/`Indexed`/`Pattern`/…), the fill rule (`nonzero`/`evenodd`), stroke line width (device units), clip usage (`W`/`W*`), and marked-content `mcid`/`artifact`. One `PagePath` is emitted per paint op (`S`/`f`/`B`/…; a clip-only `W n` too). Descends into nested Form XObjects. Shadings/gradients are reported as `space:'Pattern'` (not evaluated); dash arrays, line caps, and joins are out of scope. A path painted inside a hidden optional-content section — or by a form XObject the configuration hides — is absent, `{ includeHidden: true }` reports it, and the same applies to the ruling lines `GetTables` detects from.
- **[Embedded images](#export-embedded-images-to-files)** — `image.Save()` returns
  file bytes and a media type. In Node.js, `saveImagesFile` writes distinct
  pictures, chooses extensions from the output encoding and reports skips.
- **[Page artifacts](#inspect-page-artifacts)** — `page.Artifacts` lists marked
  scopes, including nested forms, with addresses and declared or measured bounds.
  `page.RemoveArtifacts(filter)` can remove a whole span across content streams.
  It prunes resources used only by the removed content and preserves shared uses.
  For unmarked repeated content, `doc.FindWatermarks(opts?)` looks for the same Form or image XObject drawn at the same place, or the same text at the same place, with digit runs matching any digits so `Page 3 of 10` and `Page 4 of 10` are one candidate. By default something must appear on at least half the pages in scope, and never fewer than two. It is a heuristic and reports candidates, not verdicts — a letterhead logo or a repeated table header qualifies too. An XObject candidate's `Remove()` deletes every occurrence (its `q … cm … Q` wrapper included) and prunes what only it used; a text candidate is reported only.
- [Inspect legacy fonts and calculator functions](#inspect-legacy-fonts-and-calculator-functions) in an existing PDF.
  Render Type 3 glyph procedures, embedded Type 1 outlines and Type 4
  gradients and tints. Compare `doc.Fonts` with text positions and pixels.
- **[Font sourcing by name](#find-a-font-by-family-name)** — Register folders on a document, check the selected family, weight and slant with `ResolveFontByName`, then load one face or a family for Markdown. System font lookup is opt-in.
- **Font inventory** — `doc.Fonts` lists every font the pages' resources reach (forms included), once each, as `DocumentFont[]`: the `/BaseFont` name with its subset tag split off, the subtype (and a composite font's descendant subtype), whether it is `embedded` and which `program` kind (`Type1`, `TrueType`, `Type1C`, `CIDFontType0C`, `OpenType`, or `Type3`), the encoding as named and whether it is customised, and the live font dictionary. Two page lists are kept apart: `declaredOn`, the pages whose resources name the font, and `usedOn`, the pages that actually draw a glyph in it — so a font every page declares through one shared resource dictionary but only one page uses says so, and a font declared and never drawn reads `usedOn: []`. Fonts used only by annotation appearances or the form's default resources are not listed.
- **Font embedding** — `doc.EmbedFonts()` embeds the fonts a document names and does not embed — simple (`/Type1`, `/MMType1`, `/TrueType`) and composite (`/Type0`), written as indirect objects or directly in a page's resources, an annotation appearance, a tiling pattern, a Type 3 font's resources or `/AcroForm /DR` — from a face in a folder registered with `RegisterFontFolder` or `RegisterSystemFonts` — a TrueType face, or an OpenType-CFF (`.otf`) face whose CFF is name-keyed, embedded as `/FontFile3 /Type1C` under a `/Type1` font. A symbolic font (Wingdings, Symbol) that states no encoding is embedded from a face with a (3,0) symbol cmap and stays a symbolic `/TrueType`, its codes reaching glyphs through that cmap. The face is found by **name** — its PostScript name, or its family in the font's own weight and slant, so Word's `TimesNewRoman,Bold` finds Times New Roman Bold — never by which characters it covers, since embedding a face states that it *is* the font named. Each font is kept only when every code the document shows in it has a glyph in the face and a `/Widths` entry within 1/1000 em of the face's advance, so no text moves; otherwise it is put back exactly as it was and reported with the reason and the code that disagreed. The program is shrunk to the glyphs shown (`subset: false` keeps it whole), and `bundledStandard14: true` gives a Standard-14 font with no registered face the bundled metric-compatible Liberation substitute. A Type 1 (`.pfb`/`.pfa`) face is embedded as itself in `/FontFile`, re-emitted with binary eexec and its three lengths, checked against each shown code's glyph name and charstring width, and subset by erasing the glyphs not shown while every name stays defined. A composite font whose encoding is `Identity-H` gets a TrueType face as a `CIDFontType2` with a `/CIDToGIDMap` built from what each CID means — the font's `/ToUnicode`, else Adobe's published table for its character collection — and is kept only when every shown CID has a glyph and a `/W` width matching the face; another encoding is reported. A font written directly in a resource dictionary has no object number, so its report record names the pages that declare it. A run that embeds nothing leaves the document unmodified.
- **Font replacement** — `doc.ReplaceFont(from, to)` draws every glyph a document shows in one font in another: a Standard-14 face, or a font from `AddFont` or `LoadFontByName`. Every `Tf` that selects the old font — in page content, in each Form XObject on the way to its text (including forms that inherit the font from the content drawing them), and in every annotation appearance stream — selects the new one, an ExtGState whose `/Font` selects it is repointed, and every show string is re-encoded from its Unicode text. A form drawn once under the old font and once under another is given its own copy for the old-font drawing, and so is one drawn twice under word spacings that need different corrections. Glyphs stay exactly where they were, a kern after each one making up the difference in width (`Tc`, `Tw` and `Tz` included, with word spacing carried across when a space moves between a one-byte and a two-byte encoding); `positions: 'natural'` lets the new font's advances stand instead. No character is ever dropped: a glyph the new font cannot draw is written in the first of `fallbackFonts` that can, else in the old font again, and reported in `undrawable` by code. Form fields' `/DA` strings are pointed at the new font in `/AcroForm /DR` when it is a Standard-14 face — an embedded font is a subset that would lack whatever is typed into the field later, so `/DA` keeps the old font then. Once nothing on a page, in an appearance or in a `/DA` names the old font, it leaves those resources and `/DR`, so a fully replaced font leaves the file. Vertical text is written in a vertical form of the new font — the same embedded program under `Identity-V`, each glyph the face's own vertical form (`vrt2`, else `vert`) placed by its own `vmtx` metrics, with the kern keeping every glyph where it was — so an embedded `to` (or fallback) is needed: a Standard-14 face has no vertical form, and vertical text given one is left untouched and reported in `refused` as `vertical`. Text a tiling pattern's cell or a Type 3 font's glyph procedure draws is rewritten the same way, counted in `patterns` and `glyphProcedures`; a Type 3 font that states no `/Resources` of its own reads those of whatever shows it, so there is no one place to name the new font and it is reported in `refused` with reason `type3-glyph`, and a pattern with none is reported as `pattern` when it is painted under several resource dictionaries. Where no glyph of a page can be drawn in the new font or a fallback, the page is left as it was.
- **[Text search](#search-text)** — Find words in page content, painted
  annotation appearances or stored annotation entries. Restrict positioned
  searches to a [page rectangle](#scope-a-search-to-a-rectangle). Use
  [stored text search](#search-stored-annotation-text) for note bodies,
  authors, subjects and rich text, including hidden annotations.
- **Text replace** — `page.ReplaceText(find, replacement)` (or `doc.ReplaceText(...)` across all pages) substitutes matched text in place, re-encoding the replacement in the matched glyphs' own font and editing the content stream directly. A match may start or end inside a glyph that draws several characters — a `fi` ligature — and only the matched characters change: the rest of that glyph is re-encoded beside the replacement. A match spanning several show operators puts its replacement where it starts; the others lose only the matched text, with a `Tj` left empty removed and the kerning between replaced glyphs dropped. By default there is **no layout reflow** (positioning is preserved, so a wider replacement may overlap and a narrower one may leave a gap; see `adjust` below), and it writes each character in the first font that can draw it — the matched glyph's own (verified against its embedded program, and through `/ToUnicode` for an `/Identity-H` or `/Identity-V` Type0 font), then with `matchRegisteredFonts` the same face from registered folders, then `options.fallbackFonts` — switching font with `Tf` around each foreign run and back straight after; where word spacing (`Tw`) is in force, a fallback written as two-byte codes gets a kern after each space so it is spaced like the text it replaced. A character no font can draw throws `UnsupportedFeatureError`, or with `options.onUndrawable` is left out and reported. `options.adjust` keeps the rest of the line in step when the replacement's width differs: `'shiftRest'` moves everything after it on its line, and `'spaceWidth'` takes the difference out of the word gaps after it (each giving at most half its width) so the line keeps its end; both insert `TJ` kerns, measured with the matched text's own `Tc`, `Tw` and `Tz`. `adjust: 'reflow'` re-wraps every paragraph a match touches — words move between lines through the same engine `AddTextBlock` uses, each replacement staying one unbreakable unit, the paragraph's alignment (left, right, centred or justified) and first-line indent are kept, and it may grow only into free space below it. The glyphs themselves are not re-encoded: each moved word gets a `Tm` or a `TJ` kern, so fonts, colours and marked content survive, and links and text-markup annotations over the paragraph move with their words. With `hyphenate` (the same options `AddTextBlock` takes), a word that no longer fits breaks at the rightmost hyphenation point that fits and a hyphen is drawn — in the word's own font, else the registered same face or `fallbackFonts`; a point no face can draw is skipped. A replacement hyphenates like any word. Without `lang`, each paragraph uses its own language — its structure element's `/Lang`, then the document's — and a paragraph whose language has no bundled patterns reflows whole words. A soft hyphen (U+00AD) ending a line is removed when the reflow joins its halves; a drawn `-` is always kept, since it may be a compound's own hyphen (`well-known`) and the patterns cannot tell the two apart. The drawn hyphen is written as the font's own soft-hyphen code where it has one drawing the same glyph at the same width — WinAnsi `0xAD`, or an `/Identity-H` font's code that `/ToUnicode` maps to U+00AD — and so extracts as U+00AD, as `AddTextBlock`'s do; elsewhere it is `-`. A link, a highlight or a `RestyleText` decoration over a split word covers each line it sits on, the head through its hyphen. `hyphenate` requires `adjust: 'reflow'`. A paragraph is the block-level structure element in a tagged document and the extracted text block otherwise. Where reflow could overprint — rotated or vertical text, a paragraph spanning a form, other ink inside it, an annotation it cannot move, uneven line spacing, or no room below (other text, graphics or an annotation in the way) — the call throws `UnsupportedFeatureError`, or with `onUnreflowable` replaces that paragraph without reflow and reports it. `options.font`, `options.fontSize` (points as rendered) and `options.color` style the replacement alone: the font and size switch with `Tf` and back, and the colour is set with `rg` and the previous fill put back afterwards in its own colour space — and for text whose render mode strokes, with `RG` and the previous stroke too. A fill or stroke set through a named colour space or pattern on the page, outside the Form XObject the text is in, is put back by copying that entry into the form's own `/Resources` (under the key that already names it there, else a fresh one). A font or size change where no font can be named, or a colour to restore in a form with no `/Resources` of its own where the name would mean something else, is refused before anything changes. `doc.ReplaceText` takes the same options and changes nothing unless every page succeeds. Returns the number of occurrences replaced — a match made only of the spaces line assembly inserts between words draws nothing, edits nothing and is not counted. Removing a `Tj` the edit emptied shifts every later operator in that content stream, so a `ContentAddr`, a `TextMatch.hits` entry or an `InlineImageInfo` taken before the call may be stale afterwards — `InlineImageInfo.Remove` detects that and throws `RangeError`; search again after editing.
- **Text restyle** — `page.RestyleText(find, style)` (or `doc.RestyleText(...)` across all pages) changes how matched text looks without changing what it says: `style.color`, `fontSize` and `font` rewrite each match where its glyphs are — colour alone keeps the original glyph bytes, a font change re-encodes with `ReplaceText`'s fallbacks — and `underline`, `strikethrough` and `background` decorate it with exactly the geometry `AddText` uses, painted in the text's own content stream: the background under the glyphs, the rules over them. A size or font change can keep the line or paragraph in step through `adjust`, and a decoration follows a reflowed word. In a tagged document decorations are artifacts, placed outside the structure content they decorate. Returns the number of matches.
- **Text comparison** — `doc.CompareText(other, options?)` reports what changed between two documents as a list of equal, deleted and inserted runs, in reading order, with statistics and a `similarity` score. Each run is placed on its pages the way `Search` places a match — a deleted word in the first document and an inserted one in the second carry the same page-space quads `Search` would report for them — so a caller can highlight them. By default each document is read as one text, so a paragraph that reflows onto the next page is no change; `mode: 'pages'` compares page with page instead and reports a page only one document has as wholly inserted or deleted. Words are compared by default; `granularity: 'character'` finds the letters that changed inside a word, with whitespace collapsed (a moved line break is no change) or ignored. Use `ignoreCase` to ignore case. Regions and exclusions can be shared or set separately for each document. They use `Search`'s glyph centroid rule. Set `excludeTables: true` to skip detected tables while comparing nearby prose. The search finds the fewest words deleted and inserted, and then — by default — folds a word two rewritten passages merely happen to share into the change around it, so a replaced sentence reads as one deletion and one insertion rather than being split around a lone `of`; `cleanup: 'none'` keeps the smallest diff. Past a search budget a stretch is reported as one deletion plus one insertion and `minimal` is false.
- **Image extraction** — `page.Images` enumerates embedded image XObjects (descending into Form XObjects), exposing `Width`, `Height`, `Bits`, `ColorSpace`, and `Filter`. `img.Save()` hands the picture back as a file — bytes plus a media type, faithfully by default, so an unmasked JPEG is returned verbatim rather than re-encoded — and `{ format: 'png' | 'jpeg' }` forces an encoding. `RawData` returns the encoded stream bytes; `Decode()` returns decoded samples for `FlateDecode`/`LZWDecode`/ASCII-filter images (with predictors and filter chains), packed [1-bit rows](#inspect-a-scanned-page) for `CCITTFaxDecode` and `JBIG2Decode`, 8-bit colour samples for `JPXDecode` ([JPEG 2000](#jpeg-2000-decoding)), and passes JPEG (`DCTDecode`) bytes through. `img.DecodeJpx()` also exposes the decoded dimensions, source precision and separate opacity plane. [Truncated image recovery](#recover-a-truncated-jpeg-2000-image) is opt-in. See [page-wide changes](#replace-or-remove-an-image-resource), [inline removal](#remove-an-inline-image) and [single-draw edits](#edit-one-image-placement) for the different editing scopes.
- **[Redaction](#redact-content)** — `Redact` and `RedactText` edit the page
  immediately. [Mark, then apply](#mark-then-apply) lets you review regions
  first. [Flattening a review mark](#review-a-redaction-outline) keeps the underlying
  content. Both immediate and applied redaction cover [painted paths](#vector-artwork),
  [accessibility text](#accessibility-text-and-repeated-forms) and, by default,
  [overlapping annotations and fields](#overlapping-annotations-and-fields). A repeated
  Form XObject can keep its other placements intact. Check the
  [saved output](#check-the-saved-redaction) before sharing it.
- **[Flatten annotations and forms](#flatten-annotations-and-forms)** into
  static page content. Use `annotation.Flatten()` or `field.Flatten()` for a
  single object. [Resolvable tags](#remove-or-flatten-a-tagged-widget) keep
  their reading order and alternate text. `doc.FlattenForm()` drops the
  entire AcroForm, including any XFA packets.
- **Form fields (AcroForm)** — `doc.Form` enumerates fields (name, type, value) and fills text fields, checkboxes, radio groups, and choice fields, regenerating each field's appearance stream (`/AP`) so values render without `/NeedAppearances`; values survive `Save()`. Fields can also be **created**: `form.AddTextField({ page, rect, name, … })` (or `page.AddTextField`) bootstraps `/AcroForm` and its `/DR` font, wires the field into the tree — a dotted `name` builds the intermediate nodes — and generates the widget's `/AP`. Fields can be **styled** — background, border
(five `/BS /S` styles) and text colour — at creation or afterwards with
`field.SetStyle({ … })`. Set [text editing flags](#set-text-editing-flags),
[edit choice options](#edit-combo-box-and-list-box-options) or
[position a button icon](#position-a-push-button-icon).
- **AcroForm templates** — [Edit a template](#choose-a-form-editing-workflow)
  to share, split, rename, move or copy fields. `doc.ExportFieldInventory()`
  lists terminal fields, effective settings and selectable options.
  `doc.ExportAnswerSchema()` produces a JSON Schema for checking answers.
  [Fill one copy per record](#fill-a-pdf-template-from-records) or combine
  the copies and keep selected fields editable.
  [Evaluate custom expressions](#enable-custom-calculations-and-formats)
  to follow dependencies and format display values.
  [Calculate before saving](#recalculate-form-fields-on-save) to update
  totals and their appearances before refreshing barcodes.
- **AcroForm data** — Round-trip field values as
  [FDF or XFDF](#import-and-export-form-data-fdf--xfdf),
  [JSON](#import-and-export-form-data-as-json) or
  [XML](#import-and-export-form-data-as-xml). Imports refresh appearances
  and report accepted and skipped entries. FDF and XFDF also support
  annotations with `annotations: true`. [Filter all four exports](#exclude-fields-from-form-data-exports)
  with `respectNoExport: true`. The AcroForm XML file is separate from the
  [native XFA dataset](#read-saved-xfa-dataset-fields).
- **Paper forms barcodes** — `form.AddBarcodeField({ page, rect, name, symbology?, encoding? })` creates Acrobat's kind of barcode field: a text field with a `/PMD` dictionary that draws as a PDF417, Data Matrix or QR symbol of the form's data, carrying Acrobat's own tab-delimited calculation script by default so Acrobat Pro recomputes it too. When writing new objects, `Save`, `Sign` and flattening recompute every barcode field, including one in a form made in Acrobat, as Acrobat's script would compute it, without running the script, and redraw only what changed; rendering draws the recomputed symbol without writing it. `form.RefreshBarcodes()` returns what was recomputed and what was left as it was, and why.
- **Native XFA data** — [Find the indexed path](#read-saved-xfa-dataset-fields)
  of a repeated answer, then update its text or embed an image. The packet
  structure survives the edit. [Preview dynamic pages](#read-dynamic-xfa-pages)
  without replacing the source PDF's placeholder. The preview and conversion
  both resolve [local prototypes](#resolve-local-xfa-prototypes) and draw
  [linear barcodes](#render-linear-xfa-barcodes) on dynamic pages.
- **XFA conversion** — [Create AcroForm fields](#convert-an-xfa-form-to-an-acroform)
  from a template and its saved values. Conversion can lay out dynamic pages,
  reuse existing hybrid widgets and retain data for fields it cannot place.
  [Opt into calculations and layout events](#evaluate-xfa-events-during-conversion)
  to recompute totals, change visibility or adjust repeated rows.
- **[Optional content and layers](#manage-optional-content-layers)** — `doc.OptionalContent` lists layers and controls their visibility in the default and named configurations. You can add, rename or remove configurations, lock individual layers and [apply usage rules](#configure-layer-usage) for viewing, printing and export.
  - Create a layer with `AddLayer`, optionally nested under a parent. Assign drawings with `BeginLayer` and `EndLayer`, images with the `layer` option and annotations with `Annotation.Layer`.
  - `doc.OptionalContent.Default.ResolveVisibility(oc)` evaluates a group or an optional-content membership dictionary. A `/VE` expression takes priority over the `/P` policy. `SaveConfiguration` snapshots the default state before you adopt a preset with `ApplyConfiguration`.
  - [Remove one layer](#remove-a-layer-and-its-content) to excise matching marked content on pages and in referenced Forms, remove bound annotations and prune page membership dictionaries. Directly bound XObjects and those used only by deleted content are removed. A matching membership binding on an XObject is cleared, so surviving draws can still use it.
  - `doc.FlattenLayers()` keeps the default configuration's visible content and removes the layer controls. [Export a single layer](#export-one-page-layer) to retain its drawing on one page, even when hidden.
- **Outlines (bookmarks)** — `GetOutlines` reads titles, styles, children, destinations and typed actions. `SetOutlines` writes the tree and preserves existing action dictionaries, including unknown actions and chains, when you edit bookmark titles or structure in the same document.
- **Page labels** — `GetPageLabels` reads the `/PageLabels` number tree into ascending ranges; `SetPageLabels` writes or replaces it; `PageLabelFor` resolves a 0-based page index to its rendered label (`prefix + numeral`) across `decimal` / `roman` / `Roman` / `alpha` / `Alpha` / `none` styles.
- **Named destinations** — `GetNamedDestinations` merges the `/Names /Dests` name tree and the legacy `/Dests` dict; `SetNamedDestination` / `RemoveNamedDestination` upsert and delete entries (writing a flat name tree, pruning empty containers).
- **[Open behaviour and document JavaScript](#set-document-open-behaviour-and-document-level-javascript)** — Set one initial destination or action. Manage named scripts separately. Opening a PDF in the library does not run them.
- **[Viewer preferences](#set-viewer-preferences)** — Read or merge the 17 window,
  reading and printing preferences. Choose the [initial panel and layout](#set-page-mode-and-page-layout)
  separately on the catalog.
- **[Page transitions](#add-page-transitions)** — Request a full-screen presentation
  with `doc.PageMode`. Set the effect and auto-advance time independently on each page.
- **[Media annotations](#store-and-inspect-media)** store sound samples, movie references, screen renditions and named rich-media assets. Inspect their settings and extract the embedded bytes on demand.
- **Embedded files / attachments** — embed files at the document level (`AddAttachment` / `GetAttachments` / `RemoveAttachment`, surfaced in a viewer's attachments panel via the `/Names /EmbeddedFiles` tree) or as on-page `FileAttachment` annotations (`page.AddFileAttachment`). Bytes are `FlateDecode`-compressed by default (`compress: false` to store raw); `/Params` carries `/Size`, an MD5 `/CheckSum`, and creation/modification dates.
- **Portfolios (collections)** — `SetCollection` / `GetCollection` / `RemoveCollection` author the `/Root /Collection` presentation layer over the attachments: a column schema (built-in `filename` / `size` / dates plus custom `string` / `date` / `number` fields), view mode (`details` / `tile` / `hidden`), sort field, and initial document. Per-file custom values are set on the attachment handle via `Attachment.SetField(name, value)`.
- **Annotations** — `page.Annotations` returns a typed `Annotation` model (subclasses chosen by `/Subtype`, with a `.Dict` raw escape hatch) and live accessors. Create and edit with `AddTextNote` (sticky notes), `AddStamp` (standard-name, custom-text, or image rubber stamps), the text-markup family `AddHighlight`/`AddUnderline`/`AddStrikeOut`/`AddSquiggly` (over `/QuadPoints`), and `AddLink` (a typed `PdfAction`, including local, remote PDF, embedded PDF, URI and file launch actions); `RemoveAnnotation` deletes. Stamp and markup annotations get generated `/AP` appearance streams. A sticky note (`/Text`) or file attachment that carries **no** `/AP` — a producer may leave that appearance to the viewer, and many do — is drawn with the icon its `/Name` asks for (Comment, Key, Note, Help, NewParagraph, Paragraph, Insert; PushPin, Graph, Paperclip, Tag) by `ToImage`, `ToSvg` and `FlattenAnnotations`, filled with its `/C` colour, squared and centred in its `/Rect`; an unknown name draws the default, Note or PushPin, as a viewer does. The artwork is the library's own, recognisable rather than a copy of any viewer's, and it is drawn on the fly rather than written into the file — so `AddTextNote` still writes no `/AP`, and a viewer that draws its own icons keeps doing so. A rubber stamp (`/Stamp`) with no `/AP` is drawn the same way, as a caption box in its `/C` colour (red by default): its `/Name` — the 14 standard names spelled as a stamp reads, so `NotApproved` shows NOT APPROVED — else the first line of its `/Contents`, else DRAFT, the specification's default name. It is a legible caption, not the standard rubber-stamp artwork, which is not the library's to bundle; `AddStamp({ name })` draws the same caption. A FreeText comment's rich text (`/RC`) is drawn with its styling — `<b>`, `<i>`, `<span style="…">` and `<br>` over the `/DS` default style and the `/DA` font: size, weight, style, family (Helvetica, Times or Courier — the first name in a list it recognises; an unrecognised list keeps the inherited family), colour, per-paragraph alignment including justify, underline and line-through — both when XFDF/FDF import regenerates its appearance and when a FreeText has no `/AP` at all; markup that will not parse falls back to plain `/Contents`. Backgrounds, margins, super/subscript and nested block layout are not rendered; rich-text form fields (`/RV`) are drawn too — see [Forms](#forms). A `/Square` or `/Polygon` carrying a **cloudy border** (`/BE /S /C`) — what Acrobat's cloud tool writes, and what review markup looks like — draws its edges as outward scallops sized by the intensity `/I` rather than as a plain rectangle or straight-sided polygon: a square's scallops reach exactly where its straight border would have been, and a polygon's bulge outward from its own `/Vertices`. An absent `/BE`, a solid `/BE /S /S` and `/I 0` each draw the straight border exactly as before. A /Square, /Circle, /Line, /Polygon, /PolyLine, /Ink, /Caret and the four text-markup subtypes with no /AP are drawn the same way, from their own dictionaries — the same builder the FDF/XFDF import path uses, so a document that arrives with appearances and one that does not are drawn identically. Cloud borders come with them. An `/AP` that is present, even an unusable one, is always respected.
- **Metadata** — Read and edit `/Info` and structured XMP with shared-field mirroring. `GetXmpRaw` and `SetXmpRaw` copy exact XMP packet bytes. Clear either store with `ClearInfo` or `ClearXmp`, or both with `ClearMetadata`.
- **Hybrid e-invoices** — Extract the original XML and declared profile from a Factur-X or ZUGFeRD PDF. To assemble or replace an invoice, supply its XML and inspect the PDF/A-3 validation report for the exported bytes. [Invoice examples](#read-a-factur-x-or-zugferd-invoice)
- **Tagged-PDF structure reading** — `doc.GetStructTree()` returns a navigable logical structure tree (`StructTreeRoot` → `StructElement`): structure types resolved through `/RoleMap` (`StandardType` / `IsStandardType`), `/Lang` (own + inherited `EffectiveLang`), `/Alt`, `/ActualText`, `/T`, marked-content items, `/ParentTree` lookups (`ElementFor` / `ElementForObject`), and per-element reading-order text (`GetText()`) via MCID→content correlation. `doc.IsTagged` / `doc.Lang` report document-level accessibility flags.
- **Tagged-PDF structure preservation** — `Split`, `ExtractPages`, `Append`, `InsertPages`, `Document.Merge`, and `AddPage`/`InsertPage` carry a tagged source's `/StructTreeRoot` into the output automatically: surviving structure elements (and their ancestors) are cloned, dead branches pruned, `/ParentTree` and `/StructParents` keys rebuilt, `/RoleMap` unioned (conflicting custom roles auto-renamed), and `OBJR` annotation links re-keyed — so output stays tagged. Pass `{ preserveStructure: false }` to opt out.
- **Tagged-PDF structure authoring** — `doc.CreateStructTree()` builds (idempotently) a `/StructTreeRoot` and marks the document Tagged; `root.Append(type, opts?)` / `element.Append(...)` grow the tree, with live setters for `Alt` / `ActualText` / `Lang` / `Title` / `Expansion` / `ID`, `SetType(type)` / `Type =` for the structure type itself (validated against the standard types and the `/RoleMap`, and rewriting the marked-content tag behind the element), `element.Remove()` detaches an element and its subtree, releasing its `/ParentTree` slots and untagging the content it marked without deleting any of it, `element.MoveTo(parent, index?)` re-parents an element and its subtree (materializing an inherited `/Pg` first, so its marked content keeps its page), `element.ReorderChildren(order)` permutes an element's children while leaving its own text where it was, `element.References` reads the element's `/Ref` entry — the structure elements it points at, which is how a `TOCI` names its target and how a footnote and its citations reference one another (note this is **not** `element.Ref`, which is the element's own object reference), `element.Namespace` reads and writes the standard structure namespace an element's type is drawn from, `root.Namespaces` lists those the tree declares, `root.DeclareNamespace(uri)` adds one, `Append(type, { ns })` authors in one — which is required for the PDF 2.0 types (`Aside`, `Title`, `Sub`, `Em`, `Strong`, `FENote`, `DocumentFragment`, `Artifact`), since those are not PDF 1.7 types and are rejected without it — and `RegisterRole(custom, standard)` for the `/RoleMap`. A type that is neither standard nor mapped is rejected with a `RangeError` rather than written — an arbitrary `/S` is how a tree comes to fail `ValidatePdfUa` in a way the author cannot see, and the check runs before anything is allocated, so a rejected call leaves the document byte-identical. Tag authored content by passing a `tag: StructElement` to `AddText` / `AddTextBlock` / `AddImage` — they emit `/<type> <</MCID n>> BDC … EMC` and wire the `/ParentTree` and element `/K` so the read model (`GetText`, `ElementFor`) reads it back. Tag annotations with `element.AddAnnotation(annot)` (`/StructParent` + `OBJR`), and mark hand-built vector content with `element.NextMcid(page)` + `PageGraphics.BeginMarkedContent` / `EndMarkedContent`. `doc.Lang = 'en-US'` sets the document default language. For `AddBarcode` and `AddSVGObject`, [choose a marking option](#tag-drawings-and-mark-decoration) for each placement.
- **[Accessibility auto-tagging](#infer-and-review-reading-order)** — `doc.AutoTag(opts?)` marks existing page content in reading order. Set `lang` for the document language and `title` for the title shown by the viewer. Review the inferred contents entries, footnotes and display formulas alongside ordinary headings and paragraphs.
  - Headings use document-wide font-size ranking by default. With `headingStrategy: 'outline'`, a unique bookmark title on its destination page supplies the heading level from its outline depth. With `headingStrategy: 'thresholds', headingThresholds: [24, 18, 14]`, the inclusive minimum sizes for H1, H2 and H3 are 24, 18 and 14 points. Both size strategies consider blocks of up to two lines.
  - Corroborated bullet and numbered items form `L > LI > Lbl / LBody` trees, with wrapped lines and nested lists under the item body. Use `lists: false` to keep list text as prose. Detected tables carry header scope and span attributes. Use `tables: false` to turn off table detection. Images with an `alt` description become figures. Undescribed images become artifacts.
  - [Continued tables](#check-tables-across-page-breaks) can share one `Table` across adjacent upright pages. Use `stitch: false` to tag them independently.
  - Set `furniture: true` to mark recurring headers and footers, including matching page numbers. Use a predicate such as `watermark: text => text === 'DRAFT'` for recurring text watermarks. These options keep the marks visible and exclude their text from the logical structure. Matching requires consistent text and placement on at least half the pages, with a minimum of two pages.
  - Links attach to the text they cover, including list items and table cells. Annotated pages use structure-based tab order.
- **Tagged-PDF attribute semantics** — `StructElement.TableAttributes` / `ListAttributes` / `LayoutAttributes` interpret the `/A` + `/C` attribute dictionaries (resolving `/ClassMap` classes, `/A`-over-`/C` precedence) into typed views: table (`rowSpan`/`colSpan`/`headers`/`scope`/`summary`), list (`listNumbering`), and the full Layout owner (placement, writing mode, colors, borders, padding, indents, alignment, BBox, columns, ruby, …). `SetTableAttributes` / `SetListAttributes` / `SetLayoutAttributes` author them with typed partials (merged into `/A`; a field set to `undefined` deletes it).
- **PDF/UA validation** — `doc.ValidatePdfUa(part?)` checks a curated, machine-checkable subset of PDF/UA-1 (ISO 14289-1): tagging present, document title and `/ViewerPreferences /DisplayDocTitle`, illustration alt text (`Figure`/`Formula`/`Form`), standard or `/RoleMap`-mapped structure types, heading-level nesting, table/list structure nesting, natural-language specification, and [untagged text, images and painted paths](#tag-drawings-and-mark-decoration). It also reports missing or wrong PDF/UA identification (`pdfuaid:part`) at BOTH parts, as a WARNING rather than an error — the reference profile tags every identification rule `minor`, so a document whose only defect is a missing claim still reports `Passed`. Note part 1 wants `pdfuaid:part 1` and states no `rev` requirement, unlike part 2. Authoring writes no `pdfuaid`: making a conformance claim on your behalf is not the library's business, so call `ConvertToPdfUa()` or `SetXmp({ pdfuaPart: 1 })` when you want one. Returns a `ValidationReport` with `Issues` / `Errors` / `Warnings` (each a `ValidationIssue` carrying a stable `rule` id, `severity`, ISO/Matterhorn `clause`, and the offending `element`/`page`) and a `Passed` flag (true when there are no errors). Pass `2` for ISO 14289-2:2024, which adds `pdfuaid:part`/`pdfuaid:rev` identification, `/P` on every structure element, a catalog `/Metadata` stream, the structure-namespace rules, a single `Document` element in the PDF 2.0 standard structure namespace as the tree root’s only child, and the whole of clause 8.2.5 — the per-type structure requirements: a `TOCI` that identifies no target, the prohibited `H` and `Note` types, a footnote whose `/Ref` graph does not close in both directions, a link annotation outside a `Link`/`Reference` element or sharing one with a link that targets elsewhere, malformed `Ruby`/`Warichu` sequences, a labelled list with no numbering, an `LI` owning content directly, a misplaced `Caption`, MathML outside a `Formula`, and table regularity plus header connectivity (ISO 32000-2 14.8.5.7, an absent `/Scope` being filled in from the cell's position). It also answers clauses 8.9 and 8.10 — annotations and forms: an Invisible or NoView annotation that is not an artifact, a markup annotation not enclosed by an `Annot` element or whose `/RC` disagrees with its `/Contents`, `/Ink`, `/Screen`, `/3D` and `/RichMedia` annotations with no `/Contents` and a rubber stamp with neither `/Name` nor `/Contents`, a `/Popup` that is tagged, a file attachment whose `/FS` states no `/AFRelationship`, the prohibited `/Sound`, `/Movie` and `/TrapNet` subtypes, a zero-size widget or a printer's mark that is not an artifact, a watermark outside an `Annot`, a page carrying annotations with no `/Tabs` (a warning), an annotation whose `/Contents` and enclosing `/Alt` differ, a field widget outside a `Form` element or sharing one with another widget, an `/XFA` packet, a widget with neither a label nor `/Contents`, a text field whose `/RV` has no matching `/V`, and a signature whose appearance paints a graphic with no `/Alt` to describe it (asked per annotation rather than per content item, which the source records as an approximation). And it answers clause 8.4.5 — fonts and CMaps: every rendered font embedded and defining every glyph it shows, glyph widths that agree between the font dictionary and the font program (within one unit of 1/1000 em), the four TrueType encoding rules (a non-symbolic face needs a `(3,1)` or `(1,0)` cmap subtable and a `MacRomanEncoding` or `WinAnsiEncoding` base with Unicode-resolvable `/Differences`; a symbolic one needs a `(3,0)` or `(1,0)` subtable and must state no `/Encoding`), a composite font whose `/CIDSystemInfo` disagrees with its encoding CMap, an embedded `CIDFontType2` with no `/CIDToGIDMap`, a CMap outside ISO 32000-2 Table 116 that is not embedded or that references one, an embedded CMap whose `/WMode` disagrees with its stream dictionary, a code that maps to no Unicode value or to one containing U+0000/U+FEFF/U+FFFE, and any `.notdef` a text-showing operator references. Note **PDF 2.0 grants the Standard 14 no embedding exemption**, so a document drawing unembedded Helvetica reports at part 2; that the glyph rules report once per distinct (font, code, render mode) rather than once per character drawn; and that all but the `.notdef` rule exempt render mode 3, the invisible OCR layer of a scanned page. It also answers clauses 8.4.3, 8.4.4, 8.6, 8.7, 8.8 and 8.14.1: real content mapping to a Unicode private-use code point with no `/ActualText` or `/Alt` to say what it means, and those strings themselves containing one; a catalog that states no `/Lang`, and any `/Lang` — catalog, structure element or marked-content property list — that is not a valid language identifier; a human-readable text string using the private-use area; an optional-content configuration dictionary with a missing or empty `/Name` (only when a `/Configs` array is present) or carrying the prohibited `/AS`; a destination inside this document that is not a structure destination, both standalone and inside a GoTo action; and a file specification in `/EmbeddedFiles` with no `/Desc`. Part 1 is the default and is unchanged. Note an element that states no `/NS` is in the PDF 1.7 namespace by default and conformant at part 2, so a PDF/UA-1 tree needs no per-element change.
- **PDF/A validation** — `doc.ValidatePdfA(level)` checks supported rules for parts 1–4.
  See [PDF/A-4](#validate-and-convert-pdfa-4) for the base, engineering and embedded-file targets.
  For parts 1–3, the checks depend on conformance level (`'1b'`/`'1a'`/`'2b'`/`'2u'`/`'2a'`/`'3b'`/`'3u'`/`'3a'`): no encryption, file `/ID` present, version ceiling, no external streams or prohibited filters (LZW everywhere; JPX/JBIG2 in part 1), no PostScript/reference XObjects, conformant identification XMP (`pdfaid:part`/`conformance`) and `/Info`↔XMP consistency, a PDF/A `/OutputIntent` whose ICC `/DestOutputProfile` is a profile of the device space the content actually uses (DeviceCMYK only under a CMYK profile, DeviceRGB only under an RGB one, DeviceGray under either), all fonts embedded with valid encodings (and `/ToUnicode` at level `u`/`a`), part-1 transparency limits (`/Group`, `/SMask`, blend modes, `/CA`/`/ca`), annotation appearance/flag/subtype constraints, no JavaScript/prohibited actions, `/NeedAppearances`/XFA form constraints, and (content-scan) device-color-without-intent, inline-image filters, and rendering intents. Device colour is detected from colour operators, inline images and image XObjects alike — an image's `/ColorSpace` counts whether it is a direct device name, a name into `/Resources /ColorSpace`, or an `/Indexed` array over a device base; `/ICCBased` and the other device-independent families do not. The structural checks shared with PDF/A-4 — ExtGState `/TR`/`/TR2`, image `/Alternates`/`/OPI`/`BitsPerComponent`, Form XObject `/OPI`, `/N`-only appearance dictionaries, Widget actions, halftones, `/NeedsRendering`, transparency blending spaces and `/DestOutputProfileRef` — apply at exactly the parts the standards carry them, each citing its own part's clause. Three differ by part rather than uniformly: a 16-bit image is legal at parts 2/3/4 and illegal at part 1, `/DestOutputProfileRef` is exempt on a `GTS_PDFX` output intent at parts 2/3 only, and a Widget's `/AA` is prohibited at parts 1–3 while PDF/A-4 exempts it. Level `a` additionally folds in the PDF/UA tagging checks (prefixed `UA:`). Returns the same `ValidationReport` (`Issues` / `Errors` / `Warnings` / `Passed`) as `ValidatePdfUa`, each `ValidationIssue` carrying a stable `rule` id, `severity`, ISO `clause`, and the offending `object`/`page`/`element`. At parts 1–3 it also checks the XMP packets — the catalog's and every object-level one — for properties that are neither predefined by the XMP 2004 (part 1) or 2005 (parts 2–3) schemas nor described in `pdfaExtension:schemas`, and checks each description's structure (`XmpPropertyNotDescribed`, `XmpExtensionContainer`, `XmpExtensionUndefinedField`, `XmpExtensionField`, `XmpExtensionValueType`). The predefined tables are generated from veraPDF's. Property VALUES are type-checked too (`XmpValueType`): each top-level property must match its type — from the packet's own extension schemas, then (parts 2–3) the catalog packet's, then the predefined XMP 2004/2005 set — covering the simple types (Integer, Real, Boolean, MIMEType, Date, GPSCoordinate, …), Bag/Seq/Alt arrays of any type, Lang Alt, and the structured types (Dimensions, Thumbnail, ResourceEvent, …) as well as a schema's own `pdfaSchema:valueType`s. A property with no known type is reported once, as undescribed, not again here. PDF/A-4 has no such rule.
- **[PDF/A conversion](#validate-and-convert-pdfa-4)** — `doc.ConvertToPdfA(level, opts?)`
  applies repairs in place and runs validation again. The returned
  `ConversionReport` lists `applied` actions, `unresolved` errors and `passed`.
  - **Metadata and output intent** — Conversion writes identification XMP,
    mirrors supported information fields and supplies a bundled sRGB intent
    by default. Use `iccProfile` for another output profile.
  - **Fonts** — Conversion removes `/Encoding` from symbolic TrueType fonts
    and can synthesize `/ToUnicode` for simple fonts at level `u`.
    It tries subsetted Liberation substitutes for the twelve Latin Standard-14
    faces when glyphs and advances match. Symbol and ZapfDingbats lack that
    fallback. [Registered fonts](#embed-registered-fonts-during-standards-conversion)
    are opt-in. `preserve: ['fontEmbedding']` skips both sources.
  - **Device colour** — Under an RGB output intent, detected DeviceCMYK
    triggers a [document-wide RGB conversion](#convert-colours-to-gray-rgb-or-cmyk).
    This can also rewrite gray content. An ICCBased image alone does not
    trigger the pass. CMYK and YCCK JPEGs can be decoded and re-encoded as
    DeviceRGB with a stale `/Decode` removed. The action records the image
    routes. Separation and DeviceN retain their names and use resampled
    tint functions. Compare rendered pages, especially after JPEG encoding.
    A signature field, `preserve: ['deviceColor']` or a gray or CMYK intent
    skips the pass. Check for remaining device-colour errors.
  - **Appearance** — Repairs include annotation flags, opacity, field
    appearances, `/NeedAppearances`, blend modes, image interpolation and
    rendering intents. PDF/A-1 removes inert transparency groups. To rasterize
    eligible pages with active transparency, opt into
    [PDF/A-1 flattening](#flatten-transparency-for-pdfa-1).
  - **Removal** — The target determines which actions, multimedia annotations,
    XFA and PostScript XObjects are prohibited. Part 1 also removes optional
    content and embedded files. Parts 2 and 3 can add `/AFRelationship`.
    Use `preserve` to skip selected repairs, for example `'formActions'` for
    widget actions. Check [part 4 differences](#validate-and-convert-pdfa-4)
    before choosing a level.
  - **XMP extensions** — At parts 1–3 it writes, in every metadata packet the document reaches (the catalog’s and any page- or object-level one), the missing `pdfaExtension:schemas` descriptions it can state truthfully — `pdfuaid` and `pdfxid` with their standard types, and any other simple text property as `Text` — and leaves an array, struct or URI in an unknown namespace unresolved; `preserve: ['extensionSchemas']` declines. It also repairs XMP values whose shape is wrong for their type — plain text where a Lang Alt or an array is expected (a plain `dc:title` or `dc:rights` becomes its `x-default` item, or an item in its own `xml:lang` when it states one, and a qualified value keeps its qualifiers on the item), a Bag where a Seq is expected and vice versa, a one-item Bag or Seq where an Alt is expected — keeping every value; anything wrong in content is left as written and reported unresolved, and `preserve: ['xmpValueTypes']` declines. `ConvertToPdfUa` and `ConvertToPdfX` do the same when the document already claims PDF/A part 1–3, so a PDF/A + PDF/UA or PDF/A + PDF/X document stays PDF/A. They write the `pdfuaid` or `pdfxid` description they need, and like `ConvertToPdfA` they also describe every other property still undescribed, not only their own.
- **PDF/X validation** — `doc.ValidatePdfX(level)` checks a curated subset of ISO 15930. Use `'1a:2001'` or `'3:2002'` for edition-specific checks. The family targets `'1a'` and `'3'` accept historic and 2003 identification. `'4'` and `'4p'` use XMP identification. Checks cover output intents, print boxes, trapping, embedded fonts, color, transparency, filters, annotations and actions. The method returns a `ValidationReport`.
- **PDF/X conversion** — `doc.ConvertToPdfX(level, opts?)` repairs the document in place. Select `'1a:2001'` or `'3:2002'` for historic output, or `'1a'` or `'3'` for the 2003 editions. The converter sets identification, trapping and page boxes, and repairs the output intent. Supply a press ICC profile through `opts.iccProfile`, a registered print condition through `opts.outputCondition` (default `'CGATS TR 001'`), or an external profile reference through `opts.outputProfileRef` for X-4p. `opts.convertColor` enables approximate RGB-to-CMYK conversion. Inspect `unresolved` on the returned `ConversionReport` before saving.
- **Structural integrity** — `doc.Validate()` checks the page tree a document actually carries and returns the same `ValidationReport` as `ValidatePdfA`: `CatalogInvalid` (`/Root` is not a `/Type /Catalog`, or its `/Pages` is not a `/Type /Pages` dictionary), `PageTreeShared` (a node reached twice through `/Kids`, including a genuine `/Kids` cycle, which the walk survives), `PageCountMismatch` (an intermediate node whose `/Count` disagrees with the pages under it), `PageParentMismatch` (a kid whose `/Parent` is not the node listing it) and `PageMediaBoxMissing` (a page with no `/MediaBox` on itself or above it). It reads the raw object graph rather than `doc.Pages`, so damage made through a page's live `Dict` is visible, and it recovers from broken structures; cancellation and caller errors propagate. Two things are deliberately not failures: back-references (`/Parent`, an annotation's `/P`, an outline's `/Prev`) are required by the format, not cycles; and a reference to an object the file does not have is null (ISO 32000-1 7.3.10) — a `/Kids` entry naming nothing contributes no page, and only a `/Count` that then disagrees is reported. `doc.Repair()` fixes what `Validate()` reports in place and keeps the tree's shape: a shared node is copied, a cycle loses its back edge, a wrong `/Count` is recounted (and only on that node are dead `/Kids` entries dropped), a stale `/Parent` is repointed, and a page with no `/MediaBox` anywhere gets US Letter, the size the library already reported for it. It returns the issues it fixed; `CatalogInvalid` is not repairable. On a sound document it returns `[]` and touches nothing — not even the modified flag, so a following signature still appends to the original bytes. A page tree `Open` can build around is opened rather than refused: a page listed twice becomes two entries in `doc.Pages` over the same dictionary (editing one edits both, as the file says) until `Repair()` splits them, and a `/Kids` entry naming one of its own ancestors is skipped. Because a shared node is walked again, every node visited counts against `LoadLimits.maxObjects`, so a tree that fans out to billions of pages from a handful of objects raises `ResourceLimitError` instead. Page edits keep the tree sound themselves: `RemovePage`, `InsertPage`, `InsertPages` and `Reorder` re-list the document's pages directly under the root, and now first copy any `/MediaBox`, `/CropBox`, `/Resources` or `/Rotate` a page inherited from an intermediate node onto the page itself.
- **PDF/UA remediation** — `doc.ConvertToPdfUa(opts?)` mechanically fixes the deterministic PDF/UA-1 defects and returns a `ConversionReport` (`applied` / `unresolved` / `passed`). It sets `/MarkInfo /Marked` on a tagged document, `/ViewerPreferences /DisplayDocTitle`, a document title (from `opts.title` when none is present), the catalog `/Lang` (from `opts.lang`), `/RoleMap` entries for used custom roles (from `opts.roleMap`, only when the target is a standard type), clears `/MarkInfo /Suspects`, and writes `pdfuaid` identification XMP. Defects that require human authoring — alt text, reading order, heading/table/list structure, and tagging of untagged content — are never fabricated; they surface in `unresolved`. After the passes, conversion re-runs `ValidatePdfUa()`, so `unresolved`/`passed` exactly mirror the validator. `opts.part: 2` targets PDF/UA-2 instead, additionally setting catalog `/Version 2.0`, writing `pdfuaid:rev 2024`, filling in any missing `/P`, and ensuring the single `Document` element in the PDF 2.0 namespace — wrapping existing top-level elements in one where the tree has several, which preserves their order; the re-validation then runs at that same part.
- **[Render a page as SVG](#check-text-shading-and-overprint)** — `page.ToSvg()` returns
  a standalone string with paths, positioned text, embedded images, clipping
  and axial or radial gradients, including [pattern fills on text](#check-pattern-fills-on-text).
  Use [an SVG bundle](#export-selected-pages-and-assets)
  for function and mesh shadings. It keeps the surrounding artwork as vectors.
  For [knockout overlaps](#check-knockout-transparency), use the built-in raster renderer.
- **[Render a page as pixels](#choose-a-raster-output-format)** — `page.ToImage()`
  defaults to PNG. WebP requires a caller-supplied ImageMagick executable.
  [`doc.ToTiff()`](#export-selected-pages-to-one-tiff) combines rendered pages into one file.
  The built-in renderer handles [text paint and clipping, all seven shading
  types, overprint preview and knockout groups](#check-text-shading-and-overprint).

<details>
<summary>How the built-in renderer handles paths, images, fonts and transparency</summary>

**Paths and clipping.** The software rasterizer composites antialiased
fills and strokes on an RGBA canvas. It respects page rotation and the
crop or media box. Set `scale` (1 gives 72 DPI), `width` or `height`.
Supplying one dimension preserves the aspect ratio. Path strokes use
user-space outlines for caps, joins, dashes and skewed transforms.
A zero-width hairline occupies about one device pixel. Clips from `W`,
`W*` and Form XObject bounds intersect the active coverage mask.

**Images.** The renderer maps device pixels back into the image and
samples bilinearly. It handles Flate, LZW and CCITT samples, packed
DeviceGray scans, `/Decode` polarity, stencils painted in the fill
colour and soft masks. It decodes baseline, progressive and extended
JPEG, [JPEG 2000](#jpeg-2000-decoding) with embedded
opacity and the [first page of a JBIG2 stream](#jbig2-decoding).

**Glyphs.** The renderer uses embedded TrueType, CFF, OpenType-CFF and
Type 1 outlines. Composite fonts use the encoding CMap's CID, then
`/CIDToGIDMap` or the CFF charset. Simple fonts can use their program's
character map or glyph names from `/Differences` and the encoding.
If a simple font lacks usable PDF widths, the program can supply advances
from TrueType `hmtx`, Type 1 `hsbw` or CFF charstring widths.

**Missing fonts.** Bundled substitutes cover the Standard 14 faces,
including Symbol and ZapfDingbats. Advances still follow the PDF widths.
Unknown symbolic fonts and missing glyphs can show placeholder boxes.
For [CJK text](#read-cjk-text-and-vertical-columns), a substitute uses
Unicode from `/ToUnicode` or the Adobe collection table to select glyphs.

- Use `doc.RegisterRenderFontFolder(dir)` or `doc.RegisterRenderSystemFonts()`
  to search installed faces by name and glyph coverage. Authoring
  folders are separate.
- `doc.AddFontSubstitution('Arial', 'Liberation Sans')` adds a rule.
  Rules run in order, matching the name or family and preserving bold
  and italic. A replacement can also name Helvetica, Times or Courier.
- `doc.SetFontSubstitutionHandler(fn)` runs first, once per font, with its
  name, style and up to 256 sample characters. Return a face name, font
  bytes or `undefined` to use the rules. Handler errors reach the caller.
  A non-Error value becomes the `cause` of an Error.

These choices affect rasterized text in images, TIFFs, whole-page HTML
backdrops, `MakeSearchable` and `CompareRendering`. They leave the saved
fonts, `EmbedFonts`, `ReplaceFont`, SVG and embedded-font HTML unchanged.

**Type 3 fonts.** The renderer interprets each `/CharProcs` procedure
using the font's `/FontMatrix` and resources. A glyph can paint an
image, invoke a Form XObject or show text in another font. The matrix
also scales widths. Recursive calls to the same font are skipped.

**Optional content.** The default layer configuration controls visible
paint. Hidden content can still change transforms and path clips.
An inline `/OC` dictionary without a named property stays visible.

**Patterns.** The renderer repeats a buffered tiling cell using `/XStep`
and `/YStep` for coloured and uncoloured patterns. A path stroke clips
the pattern to its outline. Degenerate steps use the `/BBox` extent.
Beyond 65,536 tiles a fill falls back to the cell's mean colour.

**Transparency.** Constant fill and stroke alpha scale coverage. The
renderer supports all sixteen blend modes, including the array form of
`/BM`. Alpha and luminosity soft masks honour `/BC` and `/TR`. Clearing
a soft mask preserves the clip. Groups with alpha, blending or an active
mask composite as a unit. A non-isolated group can use the page backdrop
for internal blends. See [group limits](#check-overlapping-inks).

**Annotations.** Visible annotations, widgets and signatures use their
normal `/AP /N` appearances. `/AS` selects a checkbox or radio state.
The renderer skips Hidden, NoView and Popup annotations and unusable
appearances. Set `annotations: false` for page content alone.

</details>

- **[Render Word documents](#render-a-word-document)** — Add a `.docx` to
  a flow, a rectangle or a whole PDF. Review `skipped` for missing or
  simplified content. The importer reflows the document and accepts
  WordprocessingML packages only. Legacy binary `.doc` is outside its scope.
- **Export HTML and SVG bundles** — Select pages in reading order and distribute the entry points alongside their shared images, fonts and shading patches. Split HTML rewrites local links and can include the document bookmarks.
- **[Export PDF to HTML](#export-pdf-to-html)** as reflowable content or
  positioned pages. [Keep the description with its figure](#keep-figures-and-descriptions-together-in-html)
  in semantic mode. In fixed mode, choose an [SVG or PNG backdrop](#choose-an-html-backdrop),
  keep vertical glyphs in their columns and optionally
  [convert AcroForm widgets to controls](#export-fillable-html-forms).
- **[Export PDF to Markdown](#export-pdf-to-markdown)** for one page or the
  whole document. Recover headings, emphasis, lists, code blocks, quotes,
  tables, URI links and figures. Choose self-contained text or collect
  separate image files with `ToMarkdownAssets`.
- **Export (PDF → DOCX)** — `doc.ToDocx(options?)` and `page.ToDocx(options?)` write a `.docx` (Office Open XML) as `Uint8Array`, through a zero-dependency ZIP and OOXML package writer. `mode: 'flow'` (default) reflows over that same model — `Heading1`–`Heading6`, styled runs, nested/ordered/task lists, hyperlinks, images and tables with their recovered per-cell borders and shading. `mode: 'textbox'` keeps each page's own geometry instead: every run becomes a page-anchored `w:framePr` text frame at its PDF position, one section per page carrying that page's size, optionally over a `backdrop: 'raster'` — a render of the page's graphics with every glyph suppressed, so the frames stay the only drawing of the text. Images travel inside the package either way, so there is no assets variant. Output is byte-reproducible — entry timestamps are a fixed constant, never the clock.

- **Export PDF content to Excel** — export detected tables with merged cells and stitched continuations, or choose page worksheets with editable positioned text and embedded pictures.
- **Export (PDF → EPUB)** — `doc.ToEpub(options?)` writes a valid EPUB 3 archive as `Uint8Array`, over the same neutral model the HTML, Markdown and DOCX exports read. The archive carries an OCF container (a stored, first-entry `mimetype`, so a reader can identify the file at a fixed byte offset without inflating it), an OPF package document with metadata, manifest and spine, a navigation document, one XHTML content document per chapter, and each distinct image as its own part. The document is split into chapters at its **shallowest heading level present** — an H1-structured book splits at H1, and a document whose top heading is H2 still splits — with content before the first heading kept as a leading chapter and a headingless document staying a single one. The navigation document lists every chapter in spine order. `dc:identifier` comes from an option, else the PDF's own trailer `/ID`, else a hash of the content — every branch deterministic, so two exports of one input are byte-identical. `dc:language` defaults to `und` rather than `en`: something must be written or the file is invalid, but claiming English would state a fact the PDF never did. Sub-headings stay inside their chapter rather than earning their own nav entries.

```typescript
import { Document } from '@asposefoss/pdf';
const doc = Document.OpenFile('in.pdf');
const svg = doc.Pages[0].ToSvg();          // standalone <svg> string
// fs.writeFileSync('page1.svg', svg);
const png = doc.Pages[0].ToImage({ scale: 2 }); // Uint8Array of PNG bytes @144 DPI
// fs.writeFileSync('page1.png', png);
const pixels = doc.Pages[0].ToPixels({ scale: 2, background: [0.2, 0.4, 0.6, 0.5] });
const firstPixel = pixels.data.subarray(0, 4); // red, green, blue, alpha
const thumbnails = doc.ToThumbnails({ maxSize: 256 }); // one PNG per page
// fs.writeFileSync('thumb1.png', thumbnails[0]);
const html = doc.ToHtml();                 // standalone semantic HTML, all pages
// fs.writeFileSync('out.html', html);
const md = doc.ToMarkdown();               // GFM Markdown, all pages
// fs.writeFileSync('out.md', md);
const docx = doc.ToDocx();                 // .docx bytes, reflowed, images in the package
// fs.writeFileSync('out.docx', docx);
const fixed = doc.ToDocx({ mode: 'textbox' });  // .docx keeping each page's own geometry
// fs.writeFileSync('fixed.docx', fixed);
```

- **[Progress and cancellation](#cancel-operations-and-report-progress)** — Track
  pages, placements and other completed work with `onProgress`. Pass an
  `AbortSignal` to stop at a checkpoint. Choose a [yielding method](#cooperative-async-methods)
  when a timer or I/O needs to interrupt the operation.
- **Saving** — `Save()` returns bytes and `SaveAsync()` returns a promise of bytes.
  [`WriteTo(path)`](#write-a-pdf-to-disk) publishes a complete PDF on disk.
  All three [preserve reopened signed and AppendOnly inputs](#save-a-reopened-signed-pdf)
  by default. An [incremental update](#save-an-incremental-revision) keeps
  the original bytes and object numbers. Reopen the result to
  [inspect earlier revisions](#inspect-earlier-revisions).
  A full rewrite keeps reachable objects, renumbers them and uses a classic
  cross-reference table by default. Set `compressed: true` for a cross-reference
  stream and compressed object streams.
- **[Balanced page trees](#balance-the-page-tree-on-save)** — Group pages under intermediate nodes on a standalone save. Readers can use subtree counts to skip groups when locating a page. Page order, effective page attributes and links are preserved.
- **[Linearization (Fast Web View)](#save-a-compressed-pdf-for-fast-web-view)** — `doc.Save({ linearized: true })` puts the first page and its resources near the front so a viewer can display it before the download finishes. Add `compressed: true` to pack eligible objects within each section. `doc.IsLinearized` reports the layout of an opened file. `verifyLinearization(bytes)` checks the offsets and hint tables.
- **Encrypted output** — `Save({ encrypt })` writes a PDF protected with the standard security handler using [AES-256-CBC (default), AES-128-CBC or RC4-128](#write-encrypted-output). Set user/owner passwords, restrict permissions with named flags, and toggle metadata encryption. Works with classic and compressed output.
- **Public-key encryption (PubSec)** — encrypt for one or more RSA or EC recipients with shared or individual permissions. Open with a private key and certificate, a PKCS#12 bundle, or a certificate and an [external RSA provider](#open-a-pubsec-pdf-with-an-external-key). Use `Document.OpenAsync` for promise-based providers. Read the stored permission flags from `doc.Permissions`.
- **Stream re-filtering** — `Save({ streamFilter })` re-encodes eligible data streams with a chosen byte-filter (`'ASCII85Decode' | 'ASCIIHexDecode' | 'LZWDecode' | 'RunLengthDecode' | 'BrotliDecode'`). ASCII targets *armor* over any existing compression (e.g. `FlateDecode` becomes `[/ASCII85Decode /FlateDecode]`), producing 7-bit-clean stream contents while keeping compression; `LZWDecode`/`RunLengthDecode`/`BrotliDecode` fully re-encode. [Brotli output](#save-streams-with-brotli) is opt-in. `Save({ streamFilter: 'BrotliDecode' })` emits PDF 2.0 with the PDF Association Brotli extension declaration, preserving other extensions; readers must support that extension. Decoding uses the document's `LoadLimits`, including in chained filters. PDF/A and PDF/X validation reports Brotli streams as unsupported; conversion leaves them unresolved. Image-codec streams (`DCTDecode`/`CCITTFaxDecode`/`JPXDecode`/`JBIG2Decode`), XMP `/Metadata`, and structural streams are left untouched. Full 7-bit output is a classic (non-`compressed`) property, since compressed output keeps a binary XRef stream. Not supported with `linearized`. Runs before the encrypt pass, so armored bytes are then encrypted.
- **Digital signatures** — `await doc.Sign(signer, opts?)` adds a signature: it builds a `/Sig` AcroForm field — or, when `opts.fieldName` names an empty signature field prepared earlier with `doc.Form.AddSignatureField` / `page.AddSignatureField`, fills that one instead, so one party can lay out where a document is to be signed and another sign it later; a `seedValue` states what that signature should look like — filter, subfilters, digest methods, reasons, legal attestations, a named appearance, `/AddRevInfo`, `/LockDocument`, the signature type (`mdp: 'approval'` or a certification level) and a timestamp authority — with `required` naming the entries that bind, and `doc.Signatures[i].seedValue` reads it back typed. Filling such a field HONOURS its seed value: a required entry the call cannot meet raises `SeedValueError` (naming the entry) before anything is written — a digest, subfilter or reason outside the required list, a named appearance, Adobe-style revocation info, a `Sign` on a field meant for a certification or the reverse, or a required `/LockDocument` the field's own `/Lock /P` contradicts — while the seed value supplies the digest, subfilter and DocMDP level the caller left unstated. SHA-1 is never substituted. A timestamp the field REQUIRES is fetched from its `/TimeStamp` URL with `httpTimestampProvider` when the caller brought no TSA (http(s) only, never for a merely suggested URL, with a timeout and a response-size cap, since the URL comes from the document). The certificate seed value (`seedValue.cert`, `/Cert`) — allowed signer and issuer certificates, subject DN attributes, key-usage profiles and an enrolment URL, with its own `required` set — is written and read back typed but **not** evaluated: the caller supplies the credentials, so a certificate the field would reject is theirs to notice. Its `/OID` entry is not modelled. A `lock` — `{ action: 'all' }`, or `'include'`/`'exclude'` with a list of field names, where a name also covers its subtree — names the fields a signature in the field FREEZES: signing carries it into the signature as a FieldMDP transform, and `VerifySignatures` reports `fieldMDP: 'violated'` with `lockedFieldsChanged` when a locked field was changed, added or removed after that signature, beside the existing `docMDP` verdict. Signing a still-unsigned signature field is exempt, so a lock never forbids the signatures that follow it. A lock may also carry `permissions` (PDF 2.0's `/Lock /P`): an APPROVAL signature in that field then locks the whole document at that DocMDP level, and `VerifySignatures` gives it a real `docMDP` verdict — read from the level the signature carries, else from the field's `/Lock /P` as it was when signed. A seed value that REQUIRES `/LockDocument true` is honoured on `Sign` this way, writing `/Lock /P 1` into the field when it has none, and `Certify` on a field whose lock sets a level takes the stricter of the two (a field that is already signed, or is not a signature field, is refused, as is an `opts.appearance` placed anywhere but the prepared widget) — chooses the write path from document state (an append for a clean opened file or existing signed revision, a possible full rewrite for a new or edited unsigned plaintext file, and an [encrypted append for protected inputs](#sign-an-existing-protected-pdf)), reserves a fixed-size `/Contents` placeholder with a computed `/ByteRange`, and embeds a detached PKCS#7/CMS signature (`adbe.pkcs7.detached`, or PAdES `ETSI.CAdES.detached` with the ESS `signing-certificate-v2` attribute via `opts.subFilter: 'PAdES'`) built from `node:crypto` primitives — RSA PKCS#1 v1.5 / RSA-PSS, ECDSA (P-256/384/521), or Ed25519, with SHA-256/384/512. Signatures are invisible by default; pass `opts.appearance = { page, rect, text?, image? }` for a **visible** widget — a generated Form XObject with a name/date/reason/location text block (auto-built from `opts`, or your own `text`) and an optional JPEG/PNG `image` drawn beside it. The `signer` is a credential source — a PEM key + certificate chain (`{ pem: { key, certificates } }`), a PKCS#12 `.pfx`/`.p12` blob (`{ pkcs12, passphrase }`, parsed natively: PKCS#12 KDF + PBES1/PBES2), an external callback that signs without exposing the key (`{ certificates, sign(data, alg) }` for HSM/KMS/smartcard), or a pre-resolved certificate + `KeyObject`. `await doc.Certify(signer, opts?)` instead adds a **certification** (author) signature: the same machinery plus a DocMDP transform (`/Reference`) and a catalog `/Perms /DocMDP` entry declaring which later changes are permitted — `opts.permissions` of `'no-changes'` (default), `'form-fill'`, or `'form-fill-and-annotate'` (`/P` 1/2/3). A document can be certified only once and only before any approval signature. Pass `opts.timestamp` — a callback receiving a DER `TimeStampReq` and returning the TSA's token/response — to embed an **RFC 3161 signature timestamp** as an unsigned `id-aa-timeStampToken` attribute (PAdES-B-T); the `rfc3161` helpers (`buildTimeStampRequest`, `extractTimeStampToken`, `buildTimeStampToken`, `parseTstInfo`, `verifyTimestampToken`) build/parse those tokens and can even stand up a TSA. Pass `opts.cades` (requires `subFilter: 'PAdES'`) to embed CAdES signed attributes — a `commitmentType` (one of `'proof-of-origin' | 'proof-of-receipt' | 'proof-of-delivery' | 'proof-of-sender' | 'proof-of-approval' | 'proof-of-creation'`, or a custom OID string) and a structured `signerLocation` (`country` / `locality` / `postalAddress`), both covered by the signature; `VerifySignatures` reads them back on each `SignatureReport` (`commitmentType`, `signerLocation`). The signed bytes are returned by the following `Save()`/`WriteTo()`.
- **Signature verification** — `doc.Signatures` lists approval and certification fields.
  [`VerifySignatures`](#read-a-signature-report) checks the stored signed bytes, reports
  later revisions and distinguishes digest integrity, signature validity, chain trust
  and signer revocation. A signer can be `good` while an intermediate is `revoked`.
  [Inspect the path and its evidence](#review-signature-evidence-before-editing)
  to see which certificates were checked and whether a policy was satisfied.
- **Editing a signed PDF** — [clear one approval](#clear-an-approval-signature)
  or [remove reader usage rights](#remove-reader-usage-rights). Preview the changes
  first, then [save and reopen](#save-a-reopened-signed-pdf) to verify the new revision.
- **Validation data and document timestamps** — `await doc.AddValidationData({ getOCSP?, getCRL?, extraCerts? })` embeds **LTV** validation data (PAdES-B-LT): for every signature it stores the certificate chain plus the fetched OCSP/CRL bytes as a catalog `/DSS` with a per-signature `/VRI` entry, appended as an incremental update so existing signatures stay valid; `VerifySignatures` then reads it back with no callbacks needed. `await doc.AddDocumentTimestamp(tsa, opts?)` appends a standalone **document timestamp** (`/DocTimeStamp`, `ETSI.RFC3161`) as an incremental update — into a prepared empty signature field when `opts.fieldName` names one (refusing a field prepared with a seed value or a lock, which constrain a signature a timestamp cannot be), else into a new invisible field — an RFC 3161 token (from the `tsa` callback) over the whole document image — enabling **PAdES-B-LTA** archival on top of B-LT; `doc.DocumentTimestamps` enumerates them and `await doc.VerifyDocumentTimestamps()` returns a `DocumentTimestampReport` per timestamp (imprint binding + TSA signature, asserted `time`, TSA `signerCert`, and post-timestamp modifications). `VerifySignatures` now also reports each signature's `padesLevel` (`'B-B' | 'B-T' | 'B-LT' | 'B-LTA'`), climbing the ladder from verified timestamp tokens and embedded `/DSS` validation data. This classification reflects structural presence independently of certificate trust.

- **[Optimization](#optimize-fonts-images-and-structure)** — `doc.Optimize()`
  subsets embedded fonts, merges duplicate streams, recompresses data and
  [prunes unused form resources](#prune-unused-form-resources). `jbig2: true` losslessly replaces eligible
  1-bit images when smaller. `images: { dpi, quality }` enables lossy JPEG
  downsampling. Compare saved file sizes separately from estimated stream savings.

- **[Colour conversion](#convert-colours-to-gray-rgb-or-cmyk)** rewrites
  supported content, images, shadings and annotation colours in place.
  `ConvertToGrayscale` uses Rec. 601 luma. `ConvertColors` also offers RGB,
  CMYK, an [ICC or custom CMYK transform](#use-an-icc-destination-profile-for-cmyk) and optional spot-colour preservation.
  The report identifies image conversion routes and skipped constructs.

- **[Markdown parsing](#markdown)** produces a typed `MdDocument` without
  creating a PDF. Tests compare all 652 CommonMark 0.31.2 examples with their
  expected HTML. Separate suites cover the 24 GFM extension examples and
  10 footnote examples from `cmark-gfm`.

The package has no npm runtime dependencies. WebP import and export use an optional external codec.

</details>

## Installation

Use **Node.js 22 or later** to build and run `@asposefoss/pdf`. Check with
`node --version` before installing. If you are upgrading from Node.js 18
or 20, update the runtime in development, CI and production.

Build the package from a local clone.

```bash
git clone https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-TypeScript.git
cd Aspose.PDF-FOSS-for-TypeScript
npm ci
npm run build
```

From your application's directory, install the built clone as a dependency.

```bash
npm install /path/to/Aspose.PDF-FOSS-for-TypeScript
```

Use an ES module in your application to import from `@asposefoss/pdf`.

## Dependencies

### Required Package Dependencies

No required third-party package dependencies.

### Native and System Requirements

- [`package.json`](package.json) declares `engines.node` as `>=22`. When installing
  the library as a dependency, [npm warns by default](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#engines)
  on older runtimes. With [`engine-strict`](https://docs.npmjs.com/cli/v11/using-npm/config/#engine-strict)
  enabled, npm can reject the installation.
- The optional [system CA provider](#use-host-trust) needs
  `tls.getCACertificates`. On Node.js 22, use 22.15.0 or later for this feature.
- For WebP import or export, supply an ImageMagick 7 executable with the WebP delegate through
  `webpExecutable`. See [the WebP example](#import-animation-frames-and-export-webp).

### Development Dependencies

- `@types/node` `^20.0.0` supplies TypeScript declarations during development.
  The [runtime requirement](#installation) comes from `engines.node`.
- `ajv` `^8.20.0` — validates exported JSON Schema in the test suite.
- `tsx` `^4.23.1` — run TypeScript sources directly (used by the example scripts).
- `typescript` `^5.5.0` — compiler (`npm run build` / `npm run typecheck`).
- `vitest` `^2.0.0` — test runner (`npm test`).

## Quick Start

Open an unsigned four-page PDF, edit its pages and metadata, and save.
For a signed input, [check which edits are permitted](#save-a-reopened-signed-pdf)
before changing the pages.

```ts
import { Document } from '@asposefoss/pdf';

// Open from disk (or Document.Open(uint8array) for in-memory data)
const doc = Document.OpenFile('input.pdf');

try {
  console.log(doc.Pages.length);
  doc.Pages[0].Rotate = 90;
  doc.RemovePage(2);                 // 1-based page number
  doc.Reorder([3, 1, 2]);
  doc.SetMetadata({ title: 'Report', author: 'Jane', custom: { Dept: 'R&D' } });
  doc.WriteTo('output.pdf');         // or: const bytes = doc.Save();
  doc.WriteTo('small.pdf', { compressed: true }); // xref stream + object streams
} finally {
  doc.Close();
}
```

To keep the input as a prefix, use the [incremental writer](#save-an-incremental-revision)
with `doc.WriteTo('updated.pdf', { incremental: true })`. Keep `compressed`
for a [standalone copy](#choose-a-standalone-rewrite).

To generate a PDF, start from `Document.New` — the counterpart to
`Document.Open`. With no argument it is a zero-page document; pass a `PageFormat` for one blank
page of that size.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.A4);          // one blank A4 page
doc.Pages[0].AddText('Hello', 72, 720, { fontSize: 14 });
doc.AddPage(PageFormat.A4.landscape());           // append more as you go
doc.WriteTo('scratch.pdf');
```

For a tagged PDF, `doc.ToXml()` returns the [logical structure as an XML string](#export-tagged-pdf-structure-as-xml).
Use `doc.ExportXml()` for AcroForm field values.
[Choose a form editing workflow](#choose-a-form-editing-workflow) before
changing a template. A hybrid PDF can store two different answers for
the same question. `field.Value` changes the AcroForm and its appearances.
`doc.SetXfaDatasetValue()` changes the native XFA data.

Use [`doc.AddXlsx(bytes)`](#import-excel-worksheets-as-pdf-pages) to append
Excel worksheets to a PDF. In the other direction, `doc.ToXlsx()` returns
workbook bytes. [Choose a spreadsheet workflow](#choose-a-spreadsheet-workflow)
based on whether you need sortable cells or page layout.

For a batch of scans, [inspect the pages](#inspect-scanned-pages) before
choosing [separator sheets](#split-documents-into-segments) or
[removing duplicates](#clean-scans-and-extract-grid-cells). To extract
two facing pages, preview a grid with `{ columns: 2, rows: 1 }`.

## Additional Examples

### XML and Workflow Interoperability

Choose the API by the data you have. A generator template describes pages,
bookmark XML describes navigation, and hOCR describes words in an image.
For form field values use `doc.ImportXml(bytes)`. To read an existing
structure tree from a tagged PDF use `doc.ToXml()`.

| Task | Start with | What to keep in mind |
|---|---|---|
| [Build pages from Aspose.Pdf XML](#bind-an-asposepdf-xml-template) | `doc.BindXml(xml, options)` | Supply image and font bytes. One source page can produce several PDF pages. |
| [Reuse a template or transform input XML](#reuse-a-generator-template) | `doc.SaveXml()` and `options.transform` | Save the layout separately while the binding document is open. The caller runs any XSLT. |
| [Import hOCR words](#import-hocr-words) | `parseHocr` or `hocrEngine` | Choose read-only recognition or add searchable text to a PDF. |
| [Compare different page areas](#compare-documents) | `doc.CompareText(other, options)` | Reuse the filters in review documents. Each side can have its own margins and tables. |
| [Preserve plots in editable exports](#keep-plots-in-editable-exports) | `ToHtml`, `ToMarkdownAssets` or `ToDocx` | Detected plots travel as PNGs. Nearby prose and captions remain editable. |
| [Control layers and annotations](#control-layer-and-annotation-visibility) | `page.AddLink` and `field.SetActions` | Supply layer handles, annotation handles or field names for the viewer to act on. |
| [Resolve an embedded destination](#inspect-an-embedded-pdf-destination) | `doc.ResolveEmbeddedDestination(action)` | Follow an attachment path in memory or identify the step that failed. |
| [Link to an external file](#link-to-an-external-file) | `gotoRemote` or `launch` | The viewer decides whether to follow the request. |
| [Remove content stamps by ID](#remove-content-stamps-by-id) | `page.GetContentStamps()` and `page.RemoveContentStamps(id)` | Reuse an ID across text, image and page placements to remove them together. |
| [Store or inspect media](#store-and-inspect-media) | `page.AddSound`, `AddMovie`, `AddScreen`, `AddRichMedia` | Embedded bytes stay with the annotation. Playback belongs to a viewer. |
| [Export one layer](#export-one-page-layer) | `page.SaveLayer(layer)` | Returns a one-page PDF without annotations, even for a hidden layer. |
| [Remove one layer](#remove-a-layer-and-its-content) | `doc.OptionalContent.RemoveLayer(layer)` | Deletes matching content and cleans up page membership references. |
| [Infer reading order](#infer-and-review-reading-order) | `doc.AutoTag(options)` | Edits an untagged PDF. Check the roles and counts before saving. |
| [Export logical XML](#export-tagged-pdf-structure-as-xml) | `doc.ToXml()` | Requires a structure tree. Returns marked text in tree order. |
| [Exchange Java bookmarks](#exchange-bookmarks-with-java) | `doc.ExportJavaBookmarkXml()` and `doc.ImportJavaBookmarkXml(xml)` | Use the plural `<Bookmarks>` root for titles and page numbers. |
| [Exchange C# bookmarks](#exchange-bookmarks-with-csharp) | `doc.ExportCSharpBookmarkXml()` and `doc.ImportCSharpBookmarkXml(xml)` | Check conversion losses before accepting a partial exchange. |
| [Exchange C++ bookmarks](#exchange-bookmarks-with-cpp) | `doc.ExportCppBookmarkXml()` and `doc.ImportCppBookmarkXml(xml)` | Keep title styles, named destinations and URI actions. |
| [Export a bookmark index](#export-a-bookmark-index) | `doc.ExportBookmarkHtml({ pdfHref })` | Link a standalone HTML outline to PDF pages and named destinations. |
| [Prepare a PDF for printing](#prepare-a-pdf-for-printing) | `ExtractPages`, `NUp`, `SetViewerPreferences` and `Save` | The host selects the printer and submits the job. |

### Import PostScript or EPS

```typescript
import { Document, PageFormat } from '@asposefoss/pdf';
import { readFileSync, writeFileSync } from 'node:fs';

const doc = Document.New();
doc.AddPostScript(readFileSync('artwork.eps'));
doc.AddPostScript(readFileSync('job.ps'), { format: 'ps', pageSize: PageFormat.Letter });
writeFileSync('combined.pdf', doc.Save());
```

`format` defaults to `'auto'`; EPS requires an EPSF first-line header and valid
outer DSC bounds. `pageSize` sets only the initial plain-PS device and is refused
for EPS. EPS translates its lower-left origin to zero without scaling or
margins, clips to its bounds, and neutralizes `showpage`. Page-device changes
and `copypage` in EPS are unsupported. Empty PS adds no pages; empty EPS adds one.
The returned `{ pages }` contains only the newly appended live page handles.
The synchronous call uses `doc.loadLimits`; no progress/cancellation interface
or font-folder/system-font lookup is performed. Macintosh envelopes must first
be extracted to their data fork.

#### Import Downloaded TrueType Fonts

A printer job can define a `CIDFontType 2` resource and use `composefont`
with `Identity-H` and a single descendant. `AddPostScript` handles this
automatically. The `fonts` option supplies separate job-local aliases.

Each pair of bytes in a text string gives one big-endian CID. With
`/GDBytes 1` and `/CIDMap <000201>`, the string `<00010002>` selects
glyphs 2 then 1. Without `CIDMap`, each CID is its own glyph ID. The
importer uses the selected glyph for both spacing and painting. A job
can supply a complete `sfnts` program or add outlines through
`GlyphDirectory`. Later updates leave earlier draws intact.

The saved PDF embeds a TrueType subset. A Unicode cmap in the font can
supply text for extraction. If a job looks right but copies incorrectly,
check the font's Unicode mapping separately from `CIDMap`. Vertical
writing and other CMaps are unsupported in this import path. For an
existing PDF, see [CJK text and vertical columns](#read-cjk-text-and-vertical-columns).

More real, verified snippets are collected below, each demonstrating one operation without
obscuring the primary installation and quick-start path.

<details>
<summary>View Additional Examples</summary>

### Protected PDFs and Version Handling

Start with the operation you need. Opening an encrypted file, verifying a
signature and trusting the signer answer different questions.

| Task | API | What to check |
|---|---|---|
| [Open a password-protected PDF](#open-encrypted-pdfs) | `Document.Open(bytes, { password })` | Read `doc.Authentication.role` to see which credential succeeded. |
| [Open with a recipient key](#open-a-pubsec-pdf-with-an-external-key) | `Document.Open` or `Document.OpenAsync` | Match the provider to the recipient's key transport. Later reads can call it again. |
| [Verify protected revisions](#verify-a-protected-pdf) | `await doc.VerifySignatures()` | Inspect integrity, signature, chain, revocation and later changes separately. |
| [Verify historical Adobe signatures](#verify-historical-adobe-signatures) | `await doc.VerifySignatures({ trustAnchors, at })` | Check the signed revision and read the PDF digest and signature verdicts separately. |
| [Review a certificate path](#review-signature-evidence-before-editing) | `await doc.VerifySignatures(options)` | Compare the signer's status with the policy result and trace each accepted proof. |
| [Clear an approval](#clear-an-approval-signature) | `PreviewSignatureEdit` and `ClearSignature` | Select one signed field by full name. Choose whether to keep its widget for reuse. |
| [Remove reader rights](#remove-reader-usage-rights) | `PreviewUsageRightsRemoval` and `RemoveUsageRights` | Review the affected keys and any change to signature coverage. Other permissions stay in place. |
| [Sign a new document](#sign-a-newly-authored-pdf-with-password-encryption) | `Sign` or `Certify` with `encrypt` | Supply password encryption at signing time. Save the finished bytes without new encryption options. |
| [Sign an existing protected file](#sign-an-existing-protected-pdf) | `await doc.Sign(signer)` | An encrypted incremental append must be possible. Save and reopen pending edits first if a rewrite is required. |
| [Preserve earlier signatures](#save-a-reopened-signed-pdf) | `Save` or `SaveAsync` | A reopened signed file normally keeps prior revisions. A full rewrite can invalidate them. |
| [Inspect or migrate the PDF version](#migrate-a-pdf-to-20) | `doc.Version`, `doc.ID`, `doc.ConvertToPdf20()` | An ordinary save preserves the effective version subject to feature minimums. Migration changes metadata and requires a full save. |

### Open Encrypted PDFs

Pass the document's user or owner password in the same `password` option.
This includes legacy RC4 revisions 2–4 and AES-128 revision 4. Omitting
the option tries an empty password. A failed authentication raises
`InvalidPasswordError`. Both credentials expose the permissions stored
in the file through `doc.Permissions`. The library reports these flags
without enforcing them.

`doc.Authentication` is a frozen record of how the document opened.
It contains no credentials or file keys. An ordinary save leaves this
record unchanged. Reopen the output to inspect its authentication.

| `role` | What succeeded | `emptyUserPassword` |
|---|---|---|
| `user` | The user password matched. The opener checks it first, so equal user and owner passwords give this role. | `true` for an empty user password |
| `owner` | The owner password matched after the user check failed. | `true` if an empty user password also opens the file |
| `recipient` | A [PubSec recipient](#open-a-pubsec-pdf-with-an-external-key) authenticated. | Absent |
| `none` | No authentication took place, as with a new document, plaintext or an identity-only open that skipped password validation. | Absent |

The flag describes the **user** password even when you opened the document
as owner. An empty owner password alone leaves the flag `false`.

For AES-256-GCM (Standard V6/R7), opening verifies the authentication tag
on each AESV4 string and stream, including streams read from disk. A missing
or incorrect tag throws `PdfParseError` even during damaged-file recovery.
These checks cover individual encrypted values. They do not verify a
document-wide MAC or authenticate clear metadata.

A PDF with an unknown security handler raises `UnsupportedFeatureError`.
The [PubSec key provider](#open-a-pubsec-pdf-with-an-external-key)
can unwrap a recipient key for a supported handler. It cannot register
a new handler.

```ts
import { Document, InvalidPasswordError } from '@asposefoss/pdf';

try {
  const doc = Document.OpenFile('secret.pdf', { password });
  try {
    const auth = doc.Authentication;
    console.log(auth.role);
    if (auth.emptyUserPassword === true) console.log('An empty user password opens this PDF.');
    console.log(doc.Permissions);
  } finally {
    doc.Close();
  }
} catch (e) {
  if (e instanceof InvalidPasswordError) console.error('wrong password');
  else throw e;
}
```

#### Verify a Protected PDF

Pass the credential when opening the PDF. Verification reuses it to read
the stored file and earlier signed revisions. It checks each digest against
the original covered bytes. Unsaved edits are outside that check.

```ts
import { Document } from '@asposefoss/pdf';

async function inspectSignatures(bytes: Uint8Array, password: string) {
  const doc = Document.Open(bytes, { password });
  const signatures = await doc.VerifySignatures();
  const timestamps = await doc.VerifyDocumentTimestamps();
  for (const report of signatures) {
    const { name, integrity, signature, chain, revocation, coversWholeFile } = report;
    console.log(name, integrity, signature, chain, revocation, coversWholeFile);
    console.log(report.docMDP, report.modifications, report.structureFindings);
  }
  return { authentication: doc.Authentication, signatures, timestamps };
}
```

In this example, `chain` stays `'unchecked'` because no trust source was
supplied. An earlier signature can have valid integrity while
`coversWholeFile` is false after an append. See [the report fields](#security),
[trust sources](#use-host-trust) and [revocation evidence](#evaluate-revocation-evidence).

#### Review Signature Evidence Before Editing

Suppose an approval still verifies after another revision was appended.
The password that opened the PDF, the signer's certificate status and the
changes permitted by the signature answer three separate questions.

| Question | Where to look |
|---|---|
| How did I open this PDF? | [`Authentication.role`](#open-encrypted-pdfs) records the successful credential. `Permissions` contains the PDF's stored access flags. Neither identifies the signer. |
| What did the signer cover? | Check [`integrity`, `signature`, `coversWholeFile` and `modifications`](#read-a-signature-report). Review `structureFindings`, `docMDP` and `fieldMDP` for problems with the revision or its changes. |
| Which certificates did verification check? | Inspect `chain`, `trustSource` and `certificatePath`. Compare the signer's `revocation` with [each issuer pair](#evaluate-revocation-evidence) and the [requested policy](#require-complete-revocation-coverage). |
| What would the edit change? | Compare the preview's signature and timestamp reports. An allowed edit can leave a valid signature covering only an earlier revision. |

This example checks local evidence against a root certificate your application
already trusts. Supply the certificate in DER form and choose the evaluation
time. It makes no network requests. A missing proof leaves complete coverage
unsatisfied even when the signer has a good result.

```ts
import { Document } from '@asposefoss/pdf';

async function reviewSignedPdf(input: Uint8Array, rootDer: Uint8Array, at: Date, password?: string) {
  const doc = Document.Open(input, { password });
  const signatures = await doc.VerifySignatures({
    trustAnchors: [rootDer],
    at,
    mergeRevocationEvidence: true,
    revocationPolicy: { coverage: 'complete' },
  });
  for (const report of signatures) {
    console.log(report.name, report.integrity, report.signature, report.chain);
    console.log(report.revocation, report.revocationPolicy?.status, report.revocationPolicy?.satisfied);
    for (const [index, pair] of (report.revocationChecks ?? []).entries()) {
      const proof = pair.evidence.find(entry => entry.accepted);
      console.log(index, pair.status, pair.at, proof?.source, proof?.method, proof?.sha256, proof?.alsoFrom);
    }
  }
  const timestamps = await doc.VerifyDocumentTimestamps();
  return { authentication: doc.Authentication, signatures, timestamps };
}
```

In the example, index zero is the signer when a row exists. A
[CMS archive](#inspect-revocation-material-inside-cms) can contain several
candidates. Only a conclusive [merged proof](#combine-revocation-evidence)
gets `accepted: true`. Review the other entries for conflicts or stale data.

After review, preview [approval clearing](#clear-an-approval-signature) or
[rights removal](#remove-reader-usage-rights) on a freshly opened copy.
The preview uses default verification settings. It does not inherit your
trust anchors, evaluation time or policy. After applying the edit, save
incrementally and run `reviewSignedPdf` on the output with the same inputs
to compare results. An [incremental save](#save-a-reopened-signed-pdf)
retains the original bytes, including the removed value.

### Inspect PDF Structure Before Recovery

`Document.Preflight` inspects the original byte view. It checks the header, cross-references,
revision footers, catalog reference, live object headers and stream boundaries. It decodes
structural streams to check compressed objects. Page content, image data, and archival
conformance require their respective document APIs.

```ts
import { readFileSync } from 'node:fs';
import { Document, LoadLimits } from '@asposefoss/pdf';

const bytes = readFileSync('input.pdf');
const limits = LoadLimits.defaults.with({ maxFileBytes: 50 * 1024 * 1024 });
const { findings } = Document.Preflight(bytes, { limits });
for (const finding of findings) console.log(finding.stage, finding.category, finding.message);

// For a recoverable input, compare the source findings with the repair Open performed.
if (findings.length > 0 && findings.every(f => f.category === 'malformed')) {
  const doc = Document.Open(bytes, { limits });
  console.log(doc.recovery);
}
```

An empty array means the covered checks passed. An unsupported finding identifies a check
that could not finish, such as inspecting an encrypted object stream. A limit finding ends
inspection immediately and includes the limit name, allowed value and reached value.

### Read and write large PDFs

Choose the entry point based on where the bytes live and what you need
to do with the result.

| Operation | What stays in memory |
|---|---|
| `Document.Open(bytes)` and `doc.Save()` | The complete input or output buffer. |
| `Document.OpenFile(path)` | Small files are buffered. For a regular file of at least 64 MiB, the library can defer stream payloads. |
| [`doc.WriteTo(path)`](#write-a-pdf-to-disk) | An ordinary classic full write tracks object offsets and copies unchanged ranges in chunks. |
| [`mergePdfFiles(paths, output)`](#merge-pdf-files-on-disk) | Eligible merges keep input readers open until the last borrowed range is copied. The 64 MiB threshold applies to the **sum** of input sizes. |

`Document.OpenFile(path)` reads regular files of **64 MiB or more** through a
64 KiB window. It reads object dictionaries during open and loads opaque stream
payloads when an operation needs their bytes. Keep the input file unmodified
until you call `doc.Close()`. Each document owns its descriptor. Closing is
idempotent and subsequent reads of unloaded ranges fail. Small files and
documents opened from bytes remain usable after `Close()`.

You can save over the input path with `doc.WriteTo(path)`. On Windows this
uses temporary disk space up to the input file size per open reader to keep
the original revision available until you close each document.

The default 1 GiB input limit also applies to seekable files. For an ordinary
unencrypted full save, `doc.WriteTo(path)` writes directly to a temporary file
and copies unchanged file-backed streams in chunks of up to 1 MiB. It records
the byte position of each object for the classic cross-reference table.
Classic entries support object offsets through 9,999,999,999 bytes.
An error or cancellation discards the temporary file and preserves the destination.

`Save()` returns the complete output in memory. Compressed, encrypted,
linearized, incremental, sealed-signature and stream-filtered file saves also
use a complete output buffer. Writing an encrypted input as plaintext can
require an entire stream in memory for decryption. A recovery sweep, incremental save
or signature operation that needs the complete source image can read up to
2 GiB minus one byte into memory. A successful whole-file recovery releases
the descriptor before returning.

For a known large file, size the limits independently. This example
allows a file up to 3 GiB with individual encoded objects up to 512 MiB.
Other limits keep their defaults. Use numeric multiplication for byte
counts above 2 GiB because JavaScript bit shifts use 32-bit integers.

```ts
import { Document, LoadLimits } from '@asposefoss/pdf';

export function copyLargePdf(input: string, output: string) {
  const MiB = 1024 * 1024;
  const limits = LoadLimits.defaults.with({
    maxFileBytes: 3 * 1024 * MiB,
    maxObjectBytes: 512 * MiB,
  });
  const doc = Document.OpenFile(input, { limits });
  try {
    doc.WriteTo(output);
    return doc.Pages.length;
  } finally {
    doc.Close();
  }
}
```

Budget separately for decoded data and the document's object graph.
The [large-file checks](docs/superpowers/notes/2026-12-19-whole-document-merge.md#large-file-checks)
include a merge whose final cross-reference table starts beyond 2 GiB.

### Open Untrusted PDFs Under Resource Limits

The [large file reader](#read-and-write-large-pdfs) enforces the same
limits even when a stream payload has yet to be loaded.

`Document.Open` and `Document.OpenFile` apply `LoadLimits.defaults` when you pass nothing.
A file that reaches a bound raises `ResourceLimitError`, which is deliberately **not** a
`PdfParseError`: "this file is too big" and "this file is broken" call for different handling.
The error names the bound in `limit`, beside the `allowed` and `reached` values.

```ts
import { Document, LoadLimits, ResourceLimitError, PdfParseError } from '@asposefoss/pdf';

// Tighter than the defaults for an upload endpoint; null disables one field alone.
const limits = LoadLimits.defaults.with({ maxFileBytes: 50 * 1024 * 1024, maxImagePixels: 1 << 26 });

try {
  const doc = Document.OpenFile('upload.pdf', { limits });
  try {
    console.log(doc.Pages[0]?.GetText());
  } finally {
    doc.Close();
  }
} catch (e) {
  if (e instanceof ResourceLimitError) console.error(`refused: ${e.limit} (allowed ${e.allowed}, reached ${e.reached})`);
  else if (e instanceof PdfParseError) console.error('not a readable PDF');
  else throw e;
}

// Input you produced yourself can opt out explicitly.
const trusted = Document.OpenFile('our-own-report.pdf', { limits: LoadLimits.unlimited() });
try {
  console.log(trusted.Pages.length);
} finally {
  trusted.Close();
}
```

The bounds are enforced when the document is opened and again as it is used: `GetText`,
`ToImage`, exports and conversions decode streams and images under the same policy, so a
file that opens cleanly can still raise `ResourceLimitError` later.

`Save({ streamFilter })` and `SaveAsync({ streamFilter })` also use that policy
when decoding streams for re-encoding. Their write-plan copies share the source
stream's accounting identity: reads and repeated saves charge a logical stream
once toward `maxTotalDecodedBytes`, while distinct streams share the document's
total. Explicitly relaxed limits, including `LoadLimits.unlimited()`, carry
through to saving.

| Limit | Default | Bounds |
|---|---|---|
| `maxFileBytes` | 1 GiB | Input bytes; `OpenFile` checks the file size before reading it |
| `maxObjects` | 2,000,000 | Cross-reference rows, object-stream entries and objects found by recovery |
| `maxXrefSections` | 1,000 | Cross-reference sections followed through `/Prev` and `/XRefStm` |
| `maxObjectBytes` | 256 MiB | One object's encoded size, including one string or name |
| `maxNestingDepth` | 256 | Arrays and dictionaries in objects and content, and the page, outline, form-field, structure, name and number trees, Form XObject resources, visibility expressions, annotations, functions and object graphs copied between documents; the element nesting of HTML, SVG and XML input and the block nesting of CSS |
| `maxContainerItems` | 1,000,000 | Items in one array or dictionary; entries a font's `cmap` or a `/ToUnicode` CMap maps |
| `maxDecodedStreamBytes` | 512 MiB | Decoded bytes from one stream, a GIF or WebP animation canvas, or one block of a PNG, TIFF, WOFF or WOFF2 file |
| `maxTotalDecodedBytes` | 2 GiB | Decoded bytes across one document, each stream counted once, or across an input image or font. GIF and WebP account for selected canvases and prerequisite frame data. |
| `maxExpansionRatio` | 2,000 | Decoded size over the encoded input of a whole filter chain, above 1 MiB of output |
| `maxFilterChain` | 8 | Filters in one chain |
| `maxImagePixels` | 2^27 | Pixels an image, JPEG frame, JPX image, CCITT image or JBIG2 page, region, grid or symbol declares, and a PNG, BMP, TIFF, GIF or WebP file added to a document |
| `maxFunctionSamples` | 2^24 | Entries a sampled function declares |
| `maxSalvageProbes` | 64 | Attempts to salvage a damaged Flate stream |
| `maxContentBytes` | 256 MiB | A page's decoded content, `/Contents` arrays combined |
| `maxContentTokens` | 10,000,000 | Tokens in one page walk: the page and every form, pattern and appearance it draws; one stream in the document-wide rewrites; the content one `AddSVGObject` emits |
| `maxCanvasPixels` | 2^26 | A render canvas sized from the page box. Explicit width and height are exempt for built-in page rendering. The limit always applies to custom backends and render archives. [Image composition](#combine-image-files) counts the padded strip or the sum of TIFF frame areas. |
| `maxGlyphOperations` | 100,000 | Work per glyph, including CFF and Type 1 charstring operators and calls, TrueType composite components, and instruction, operand and point processing during outline assembly |
| `maxPostScriptOperations` | 10,000,000 | Cumulative framing, DSC, execution and PDF installation work in one `AddPostScript` job |
| `maxPostScriptVmBytes` | 128 MiB | Cumulative accounted allocation in one `AddPostScript` job, including stacks, frames, metadata, fonts and installation scratch |

#### TrueType Outline Assembly

Some TrueType fonts use instructions to place strokes. For fonts with a
`fpgm` table, the renderer can assemble simple glyphs and composites made
of translated simple glyphs. It uses the result only when a visible point
moves by more than 5% of the em along either axis. Ordinary grid fitting,
malformed programs and unsupported instructions keep the stored outline.
The interpreter supports a subset of axis-aligned point operations.
Exceeding `maxGlyphOperations` raises `ResourceLimitError`.

#### PostScript Job Limits

The PostScript fields bound each synchronous `doc.AddPostScript(bytes, options?)`
job, using the destination's current `loadLimits`. Each call has a fresh
interpreter and font registry; a failure leaves pages and objects unchanged. The
graphics installer supports vector paths/clipping, device/Indexed/tint colors,
sampled images, forms and tiling patterns. The text interpreter
supports Standard-14, supplied/source Type 1 and Type 42, procedure-built Type 3,
horizontal FMapType 2/3 composites, positioned shows, callbacks and character
paths. Ordinary program glyphs use Type 3 outlines and lose original hinting.
[Downloaded CID-keyed TrueType fonts](#import-downloaded-truetype-fonts)
use a separate embedding path. CIE color spaces, shading and arbitrary
printer policies fail explicitly. One interpreter shares its
work and allocation totals across repeated runs. Discarding objects or restoring
VM does not refund them. Accounted bytes use a deterministic conservative charge
schedule rather than measuring the JavaScript heap. Source and token spans also
use `maxFileBytes` and `maxObjectBytes`; containers and operand stacks use
`maxContainerItems`; procedures, execution and dictionary stacks, and open saves
use `maxNestingDepth`. Graphics captures and reader chains share that depth
bound; reader chains also use `maxFilterChain`. Images use `maxImagePixels`.
One graphics job shares decoding totals and reserves VM bytes/work before native
decoding. PDF output shares content byte/token limits across pages and captures.
Callback escape abandons unfinished captures while retaining earlier completed
output. Exhaustion raises `ResourceLimitError` through language
error handlers and `stopped`. Each field accepts `null` under the same policy
rules as the other limits.

Each limit is checked on its own, so the memory the defaults admit is their sum rather than the
largest of them. Measured costs, on Node 24:

| Resource | Cost | At the default |
|---|---|---|
| Parsed objects | ~670 bytes an object | ~1.3 GiB at `maxObjects` |
| Content tokens | ~97 bytes a token | ~0.9 GiB at `maxContentTokens` |
| Rendering one image | 8–10 bytes a pixel | ~1.2 GiB at `maxImagePixels` |
| A page canvas, encoded to PNG | ~25 bytes a pixel | ~1.6 GiB at `maxCanvasPixels` |
| The input file | 1 byte a byte | 1 GiB at `maxFileBytes` |

A single hostile page render can therefore reach about 6 GiB. Most of it is typed arrays outside
the JavaScript heap, which `--max-old-space-size` does not limit, so on a smaller machine lower
the fields that dominate — usually `maxCanvasPixels` and `maxImagePixels`. There is no single
combined bound: memory in a garbage-collected runtime is never reported as released, so any
running total would be a lifetime total that refuses long-lived documents.

### Check and Repair a Salvaged Document

Keep the original bytes. [Preflight](#inspect-pdf-structure-before-recovery)
checks those bytes, `Open` attempts recovery automatically, and `Validate`
checks the resulting page tree. A page can pass that check even if it lost
the resources needed to extract its text.

```ts
import { Document } from '@asposefoss/pdf';
import { readFileSync, writeFileSync } from 'node:fs';

const bytes = readFileSync('damaged.pdf');
const doc = Document.Open(bytes);
const recovery = doc.recovery;
if (recovery) {
  console.log(recovery.reason, recovery.detail, recovery.repaired, recovery.lost);
  if (recovery.trailer) console.log(recovery.trailer);
  for (const stream of recovery.objectStreams ?? []) {
    console.log(stream.container, stream.recovered, stream.lost, stream.detail);
  }
}

const report = doc.Validate();
for (const issue of report.Issues) console.log(issue.rule, issue.message);
if (!report.Passed) console.log('Fixed', doc.Repair().length);

if (recovery || !report.Passed) {
  if (!doc.Validate().Passed) throw new Error('Unresolved page tree damage');
  const copy = doc.Save({ incremental: false });
  const reopened = Document.Open(copy);
  if (reopened.recovery || !reopened.Validate().Passed) throw new Error('Check rewrite');
  console.log(reopened.Pages.length, reopened.Pages[0]?.GetText());
  writeFileSync('recovered-copy.pdf', copy);
}
```

This example assumes an unencrypted PDF. Compare the page count, extracted
text and rendered pages with a known good copy if available. `Repair()` can
correct page counts, parent links and shared or cyclic branches. It cannot
replace missing content or fix `CatalogInvalid`. A full rewrite can invalidate
signatures. Reopen the new bytes before signing or saving incrementally.

#### Read the recovery report

`doc.recovery` is `undefined` when opening needed no recovery. Otherwise
`reason` identifies the first trigger and `detail` gives context. Check
`objectStreams` even when a different reason appears first.

| `reason` | What happened |
|---|---|
| `startxref-unreadable` | The final pointer was missing, malformed or out of range. The reader scanned for indirect objects. |
| `xref-unparsable` | The pointer was in range but the cross-reference structure failed to parse. The same scan runs. |
| `object-parse-failure` | An object failed at its recorded offset. The reader retries alternate copies, newest first, then tolerates stray delimiters in limited positions. A persistent failure on this path throws `PdfParseError`. |
| `root-not-catalog` | The initial `/Root` failed the catalog check. The reader retries with scanned entries while retaining the readable cross-reference data. |
| `objstm-undecodable` | An object stream decoded with damage. This alone needs no file scan. Inspect each container's `recovered`, `lost` and `detail`. |

**Read `repaired` and `lost` together.** With an unreadable cross-reference
structure, `repaired` lists the rebuilt entries, including ones whose bodies
could still fail. A number can therefore appear in both arrays. With a
readable structure, `repaired` records successful repairs such as an alternate
offset or a lenient retry. `lost` lists known failures. An incomplete stream
header can hide member numbers entirely. References to missing objects
resolve to `null`.

**Check the chosen trailer.** A surviving trailer or cross-reference stream
dictionary takes precedence. Only synthesis adds `recovery.trailer`.
`rootCandidates` lists catalog object numbers in file order. `root` prefers
the latest catalog whose `/Pages` resolves to a `/Type /Pages` dictionary,
falling back to the latest candidate. For `info`, the reader ranks untyped
dictionaries outside the catalog graph by standard metadata keys, then
offset. `infoSource` is `'info-dict'` for that choice or `'xmp'` for metadata
copied from the catalog's XMP packet. Both fields can be absent.

### Rewrite an AESV4 Input

Standard V6/R7 (`AESV4`) is [read-only](#open-encrypted-pdfs). Saving
with the original encryption or appending a revision raises
`UnsupportedFeatureError`. This example replaces the password on an
unsigned PDF and writes AES-256-CBC (R6).

```ts
import { Document } from '@asposefoss/pdf';

export function changePassword(bytes: Uint8Array, current: string, next: string) {
  const doc = Document.Open(bytes, { password: current });
  return doc.Save({
    incremental: false,
    encrypt: { userPassword: next, algorithm: 'aes256' },
  });
}
```

This creates new encryption settings. Supply `ownerPassword` and
`permissions` in `encrypt` if needed. For a plaintext copy, use
`{ incremental: false, encrypt: false }`. Only the plaintext option
can be combined with [Fast Web View](#save-a-compressed-pdf-for-fast-web-view).
A full rewrite can invalidate existing signatures.

### Save a Compressed PDF for Fast Web View

Use an unsigned plaintext PDF here. A signed input would require an explicit
[standalone rewrite](#choose-a-standalone-rewrite).

```ts
import { readFileSync, writeFileSync } from 'node:fs';
import { Document, verifyLinearization } from '@asposefoss/pdf';

const doc = Document.Open(readFileSync('report.pdf'));
const bytes = doc.Save({ linearized: true, compressed: true });
const check = verifyLinearization(bytes);
if (!check.linearized || check.errors.length) throw new Error(check.errors.join('\n'));
writeFileSync('report-web.pdf', bytes);
```

The writer keeps page dictionaries directly accessible and packs small objects
with the page or shared section that uses them. This can save space when many
objects share a section. For pages with very few objects, the extra stream
headers can increase file size. Omit `compressed` to use classic cross-reference
tables. Both layouts require a plaintext full rewrite.

`SaveAsync` accepts the same options. Compressed linearization raises the
output version to at least PDF 1.5 and rejects a PDF/A-1 declaration.
Both layouts reject `incremental: true` and `streamFilter`. For an
encrypted source, include `encrypt: false` to authorize plaintext output.

`doc.IsLinearized` detects a header in the opened file. To check the
saved bytes, look for `linearized: true` **and** an empty `errors` array
from `verifyLinearization`. A damaged reference to an object inside a
compressed stream can leave the header intact.

### Write Encrypted Output

```ts
const doc = Document.OpenFile('in.pdf');
try {
  doc.WriteTo('locked.pdf', {
    encrypt: {
      userPassword,                // supplied by the application
      ownerPassword,
      algorithm: 'aes256',         // 'aes256' (default) | 'aes128' | 'rc4'
      permissions: { copying: false, modifying: false },
      encryptMetadata: true,
    },
  });
} finally {
  doc.Close();
}
```

The output re-opens with either password via `Document.Open(bytes, { password })`.
Permission flags (`printing`, `modifying`, `copying`, `annotating`,
`fillingForms`, `accessibility`, `assembling`, `highQualityPrinting`) each
default to allowed. An `algorithm` other than the three names throws `TypeError`.

For new password encryption, `'aes256'` selects AES-256-CBC (R6),
`'aes128'` selects AES-128-CBC (R4) and `'rc4'` selects RC4-128 (R3).
Omitting `encrypt` can preserve an existing RC4-40 (R2) file's encryption.
There is no RC4-40 option for new encryption.

To intentionally produce an unencrypted copy, use
`doc.WriteTo('decrypted.pdf', { incremental: false, encrypt: false })` on
the opened input. A full rewrite can invalidate existing signatures.

### Sign a Newly Authored PDF With Password Encryption

Supply a `Signer` and the two passwords from your application. Pass
`encrypt` to the signing method. A later `Save({ encrypt: ... })` would
change the bytes covered by the signature and is rejected.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.A4);
await doc.Sign(signer, {
  fieldName: 'Approval',
  encrypt: { userPassword, ownerPassword, algorithm: 'aes256' },
});
const bytes = doc.Save();
console.log(await doc.VerifySignatures());
```

`Sign` and `Certify` accept the password-based `EncryptOptions` for an unsigned
document authored in memory. The default is AES-256. The operation creates an
encrypted base in memory and appends the signature before `Save()` or
`WriteTo()` publishes the resulting bytes. Both passwords can open the
output. A failed signature leaves the draft available to retry. Save and
reopen with a password before making further edits that must preserve the
signature. Acquire page and form handles from the reopened document.

#### Sign an Existing Protected PDF

Open the file with its password or recipient credential. On an unchanged,
appendable file, call `await doc.Sign(signer)` and then `doc.Save()`.
The signature extends the encrypted file. The signing credential and the
credential that opened the PDF have separate roles.

For an **unsigned** password-protected document that needs editing, save
the edits with the existing encryption first. This example assumes a
writable encryption method such as AES-128 or AES-256-CBC.

```ts
import { Document, type Signer } from '@asposefoss/pdf';

async function signEditedPdf(input: Uint8Array, password: string, signer: Signer) {
  const draft = Document.Open(input, { password });
  draft.SetMetadata({ title: 'Reviewed agreement' });
  const edited = draft.Save();
  const ready = Document.Open(edited, { password });
  await ready.Sign(signer, { fieldName: 'Approval' });
  return ready.Save();
}
```

`Sign` and `Certify` raise `UnsupportedFeatureError` when an append cannot
preserve the existing encryption. First-write signing accepts password
encryption only. For a new certificate-encrypted PDF, save with recipient
certificates, reopen with the recipient credential, then sign. For a file
that already contains signatures, see [saving a reopened signed PDF](#save-a-reopened-signed-pdf).

### Encrypt With Certificate-Based (Public-Key) Encryption

```ts
import { Document } from '@asposefoss/pdf';

// Encrypt to one or more recipient certificates (PEM string or DER bytes):
const bytes = doc.Save({
  encrypt: {
    recipients: [{ certificate: recipientCertPem }],
    algorithm: 'aes256',                 // 'aes256' (default) | 'aes128' | 'rc4'
    permissions: { copying: false },     // shared across all recipients
  },
});

// Open with the recipient's private key + certificate, or a PKCS#12 bundle:
const opened = Document.Open(bytes, {
  recipient: { privateKey, certificate: recipientCertPem },
  // or: recipient: { pkcs12: p12Bytes, passphrase: '…' },
});
console.log(opened.Authentication.role); // 'recipient'
console.log(opened.Permissions);         // recovered permission flags (not enforced)
```

Opening a PubSec document without a matching `recipient` throws
`InvalidPasswordError`.

The PDF object cipher, CMS envelope cipher and RSA key wrapping have
separate settings. On write, `algorithm` selects the PDF cipher. The
TypeScript writer uses AES-128-CBC for the CMS envelope even when the PDF
uses AES-256. For RSA recipients, `keyWrap` defaults to `'pkcs1'`. Set
`keyWrap: 'oaep'` to select OAEP and `oaepHash` to choose `'sha256'`
(default) or `'sha1'`. EC recipients use ECDH key agreement.

#### Open a PubSec PDF With an External Key

| Recipient credential | Open bytes with | Incremental save |
|---|---|---|
| Local private key and certificate, or PKCS#12 | `Document.Open` or `Document.OpenAsync` | `Save` or `SaveAsync` |
| Certificate and synchronous RSA `keyTransport` | `Document.Open` or `Document.OpenAsync` | `Save` or `SaveAsync` |
| Certificate and promise-based RSA `keyTransportAsync` | `await Document.OpenAsync(...)` | `await doc.SaveAsync(...)` |

To use an external RSA key, pass the recipient certificate and a synchronous
`keyTransport` provider with the recipient's key transport algorithm.

```ts
const opened = Document.Open(bytes, {
  recipient: {
    certificate: recipientCertPem,
    keyTransport: {
      algorithm: 'rsa-pkcs1-v1_5',
      unwrapKey: (wrappedKey, algorithm) => provider.unwrapKey(wrappedKey, algorithm),
    },
  },
});
```

The callback receives a copy of the wrapped key after the certificate's issuer
and serial match the CMS recipient. It returns the CMS content key as a
`Uint8Array`. The envelope specifies AES-128-CBC with a 16-byte key or
AES-256-CBC with a 32-byte key. For example, the
[Go AES-256 fixture](test/fixtures/pubsec-go/PROVENANCE.md#aes-256)
uses a 32-byte CMS content key. The provider must implement PKCS#1 v1.5 failure
handling that avoids exposing a padding oracle. Provider errors and unusable keys cause
`InvalidPasswordError`. Unsupported algorithms or parameters cause
`UnsupportedFeatureError`. Keep the provider available for operations such as
incremental saving and signature verification, which can reopen encrypted bytes.

For RSAES-OAEP, set `algorithm: 'rsa-oaep'`. The callback receives
`unwrapKey(wrappedKey, algorithm, parameters)`, with `parameters.hash`,
`parameters.mgf1Hash`, and `parameters.label` validated from the envelope. Use
SHA-1 or SHA-256 with MGF1 using the same digest and an empty label. An empty
OAEP parameter sequence selects the CMS defaults. Unsupported parameters or a
different transport algorithm cause `UnsupportedFeatureError` before the key
provider is called. The hash names passed to the provider are `'sha1'`
or `'sha256'`. For example, an application can supply a typed async
callback that accepts all three arguments.

```ts
import { Document, type AsyncPubSecOaepKeyTransport } from '@asposefoss/pdf';

function openWithOaep(
  bytes: Uint8Array,
  certificate: string | Uint8Array,
  unwrapKey: AsyncPubSecOaepKeyTransport['unwrapKey'],
) {
  return Document.OpenAsync(bytes, {
    recipient: { certificate, keyTransportAsync: { algorithm: 'rsa-oaep', unwrapKey } },
  });
}
```

For a promise-based PKCS#1 v1.5 provider, use the same async entry point
with the matching algorithm.

```ts
const opened = await Document.OpenAsync(bytes, {
  recipient: {
    certificate: recipientCertPem,
    keyTransportAsync: {
      algorithm: 'rsa-pkcs1-v1_5',
      unwrapKey: (wrappedKey, algorithm) => asyncProvider.unwrapKey(wrappedKey, algorithm),
    },
  },
});
```

Use `await opened.SaveAsync({ incremental: true })` to append changes. The
library authenticates the stored baseline before writing. Signing, timestamps,
validation-data collection, and signature verification can also await the
provider to open stored bytes and earlier revisions. Each reopen applies the
document's original `LoadLimits`. Keep the provider available for these operations.
On a reopened signed file, even a default save can select the incremental
path. Use `await opened.SaveAsync()` for that case. A synchronous save
cannot await the provider to authenticate the stored baseline.

### Verify historical Adobe signatures

For an archived PDF, check the signed bytes, the signature and the signer's
certificate path separately. Supply a trusted DER root and an evaluation
date to check the path at that date. This example selects the two
historical Adobe formats by `subFilter`. Replace the sample date with
the evaluation time for your archive.

```ts
import { readFileSync } from 'node:fs';
import { Document } from '@asposefoss/pdf';

const doc = Document.OpenFile('archive.pdf');
const reports = await doc.VerifySignatures({
  trustAnchors: [readFileSync('root.der')],
  at: new Date('2027-01-01T00:00:00Z'),
});
for (const report of reports) {
  const { name, subFilter, digestAlgorithm, integrity, signature, chain } = report;
  if (subFilter !== 'adbe.x509.rsa_sha1' && subFilter !== 'adbe.pkcs7.sha1') continue;
  console.log(name, subFilter, digestAlgorithm, integrity, signature, chain, report.revocation);
  if (!report.coversWholeFile) console.log(report.modifications);
  console.log(report.structureFindings);
}
doc.Close();
```

Both formats report `digestAlgorithm: 'sha1'` for the PDF byte ranges.
The digest algorithm inside a CMS signer record can differ. Here is how
an edit to previously signed page text affects an otherwise valid file.

| `subFilter` | What the signer signed | `integrity` after the edit | `signature` after the edit |
|---|---|---|---|
| `adbe.x509.rsa_sha1` | The PDF byte ranges directly. The first certificate in `/Cert` identifies the RSA signer. | `'tampered'` | `'invalid'` |
| `adbe.pkcs7.sha1` | An embedded 20-byte digest in PKCS#7, with or without signed attributes. | `'tampered'` | `'valid'` if the signature over the embedded digest still verifies |

A later incremental save can leave both verdicts valid for the signed
revision. Check `coversWholeFile`, `modifications` and `structureFindings`
before relying on the current document. Without anchors or a
[host trust provider](#use-host-trust), `chain` stays `'unchecked'`.
Review [revocation evidence](#evaluate-revocation-evidence) separately.

Historical reports omit `padesLevel`. SHA-1 support here is for verification
only. Optional legacy seed hints leave `Sign` and `Certify` on the default
`adbe.pkcs7.detached` with SHA-256. A field that requires only SHA-1 or
one of these historical subfilters causes `Sign` to throw `SeedValueError`.

### Save an incremental revision

For an ordinary unsigned PDF, `Save()` writes a standalone copy. Choose
`incremental: true` to keep the input byte for byte and append changes.
The result includes the **whole PDF**. Write it once, without concatenating
it to the input. [Writing to disk](#write-a-pdf-to-disk) works the same way.

This example turns the first page of an unsigned PDF clockwise. It also
works when the original file uses a cross-reference stream.

```ts
import { Document } from '@asposefoss/pdf';

export function turnFirstPage(input: Uint8Array) {
  const doc = Document.Open(input);
  try {
    const page = doc.Pages[0];
    if (!page) throw new RangeError('Expected at least one page');
    page.Rotate += 90;
    return doc.Save({ incremental: true });
  } finally {
    doc.Close();
  }
}
```

A save compares the live objects with the opened input, including direct
edits to `page.Dict`. It keeps existing object numbers and appends a classic
cross-reference table linked to the previous section by `/Prev`. Even a
small edit requires reading the base again. An explicit append to an
unchanged ordinary unsigned PDF can still add a cross-reference section.

**Reopen the output to chain edits.** Two saves on one open document use
the same base. Calling `turnFirstPage(turnFirstPage(input))` instead keeps
both quarter turns as separate revisions.

#### Inspect earlier revisions

On a regular append chain, each entry in `doc.Revisions` gives the byte
offset of its cross-reference section and the length through that revision's
`%%EOF` and line ending. For example, pass the result of `turnFirstPage`
on a single-revision, non-linearized PDF to recover the original rotation.

```ts
import { Document } from '@asposefoss/pdf';

export function compareRotations(bytes: Uint8Array) {
  const current = Document.Open(bytes);
  try {
    const revisions = current.Revisions;
    if (current.IsLinearized || !current.hasIncrementalUpdates) {
      throw new Error('Expected an ordinary append chain');
    }
    const previous = revisions[revisions.length - 2];
    const earlier = Document.Open(bytes.subarray(0, previous.length));
    try {
      return { before: earlier.Pages[0].Rotate, after: current.Pages[0].Rotate };
    } finally {
      earlier.Close();
    }
  } finally {
    current.Close();
  }
}
```

`hasIncrementalUpdates` means the reader found more than one primary
cross-reference section. A linearized PDF can meet that condition on its
first write. Its sections can share one logical state, so their lengths
are unsuitable for splitting the file into edits. Damaged files can have
estimated lengths. New documents and files with rebuilt cross-references
have an empty list. Save and reopen a standalone copy before appending
to new or recovered input.

An append retains deleted content in earlier bytes. For redaction,
sanitization, [PDF 2.0 migration](#migrate-a-pdf-to-20), a change of
encryption or a different output layout,
[choose a standalone rewrite](#choose-a-standalone-rewrite).
An append to a supported encrypted file reuses its encryption. See the
[AESV4 rewrite requirements](#rewrite-an-aesv4-input) and the
[asynchronous key example](#open-a-pubsec-pdf-with-an-external-key).
For a signed input, [check the signature and permissions](#check-a-form-edit-after-saving)
after reopening the result.

### Save a reopened signed PDF

`Save()`, `await SaveAsync()` and `WriteTo(path)` select the same PDF
revision policy. They use the form as it was **when the file opened**.
Either the AcroForm `AppendOnly` bit (`/SigFlags & 2`) or a signature field
with a structurally valid `/ByteRange` triggers preservation. The field
can be nested and inherit its value, even without `/SigFlags`. An empty
signature field, a zero placeholder or the `SignaturesExist` bit alone
does not trigger preservation. Use `VerifySignatures()` for verification.

| Input or operation | Default save | Explicit choice |
|---|---|---|
| Untouched signed or AppendOnly PDF | Return the original bytes, with no extra revision. | `incremental: true` also keeps the exact bytes. |
| Edited signed or AppendOnly PDF | Append changes after the original bytes. | `incremental: false` rewrites the PDF and can invalidate signatures. |
| Ordinary unsigned PDF opened from bytes or a file | Write a standalone PDF. | `incremental: true` keeps the original as a prefix. |
| New document or recovered input | New documents need a full save. Recovered files cannot append. | Use `incremental: false` for a recovered file that would otherwise append. |
| Just signed in this session | `Save()` returns the finished signed bytes. | Save and reopen before editing or requesting an incremental save. |
| Cleared approval or reader rights removed on a signed source | An append keeps earlier signatures and rights in the file history. | Use `await doc.SaveAsync({ incremental: true })` and [review the reopened result](#review-signature-evidence-before-editing). |
| Applied redactions or successful `Sanitize()` | Write a standalone file to remove prior revisions. | `incremental: true` throws `UnsupportedFeatureError`. |

#### Check a form edit after saving

This example assumes an unencrypted certified form with an editable text
field named `Invoice`. Reopen the output to inspect the revision you wrote.

```ts
import { Document } from '@asposefoss/pdf';

async function fillInvoice(signed: Uint8Array, value: string) {
  const doc = Document.Open(signed);
  const field = doc.Form.Get('Invoice');
  if (!field) throw new Error('Missing Invoice field');
  field.Value = value;
  const bytes = await doc.SaveAsync();
  const saved = Document.Open(bytes);
  const reports = await saved.VerifySignatures();
  for (const r of reports) {
    console.log(r.name, r.integrity, r.signature, r.coversWholeFile, r.docMDP, r.fieldMDP);
  }
  return { bytes, reports };
}
```

An earlier signature can have `integrity: 'valid'` and `coversWholeFile: false`
because the new revision follows the covered bytes. The same field edit can
give `docMDP: 'ok'` under `'form-fill'` or `'violated'` under `'no-changes'`.
Check field locks separately. See [signature reports](#read-a-signature-report).
Reopen the saved bytes to use that revision as the base for the next edit.

#### Choose a standalone rewrite

When an append would be selected, changing or removing encryption, enabling
`compressed`, `linearized` or `balancePageTree`, or setting `streamFilter`
raises `UnsupportedFeatureError`. If invalidating prior signatures is
acceptable, request the rewrite explicitly for that save.

```ts
const compactCopy = doc.Save({ incremental: false, compressed: true });
```

An append retains earlier content, including metadata removed from the live
document. Applying redactions or [sanitizing](#remove-hidden-data) requires
a standalone output. `Sanitize()` refuses any signature field, even an empty
one. Marking text for redaction alone leaves the text in place.

For a promise-based recipient key, use [`SaveAsync()`](#open-a-pubsec-pdf-with-an-external-key)
for incremental output. Synchronous `WriteTo` cannot await the provider.

Before appending a signature, document timestamp, validation data or an
incremental save, the library checks the stored layout under the document's
load limits. A limit failure raises `ResourceLimitError`. After a signing
rewrite, save and reopen the signed bytes before another append. On an
encrypted file, a successful `AddValidationData()` preserves the signed
prefix and encrypts the appended validation store with the existing file key.

### Balance the page tree on save

For a large merged or newly authored PDF, set `balancePageTree: true`
on `Save`, `SaveAsync` or `WriteTo`. The standalone writer groups pages
under nodes with at most 32 children. A reader can skip a whole group
using its page count. The writer preserves logical order, inherited
page boxes, resources, rotation and destinations.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New();
for (let i = 1; i <= 65; i++) {
  doc.AddPage(PageFormat.A4).page.AddText('Sheet ' + i, 72, 720);
}
doc.SetOutlines([{ Title: 'Last sheet', Dest: { page: 65 } }]);
const bytes = doc.Save({ balancePageTree: true, compressed: true });
const saved = Document.Open(bytes);
console.log(saved.Pages.length, saved.Pages[64].GetText()); // 65 Sheet 65
console.log(saved.GetOutlines()[0].Dest); // targets page 65
```

Balancing affects this output only. It leaves the open document's tree
alone and can be combined with compression or linearization. It is
opt-in because the extra nodes can increase file size and reader lookup
times vary. See the [page-tree measurements](docs/superpowers/notes/2026-12-04-balanced-page-tree-verification.md).
The TypeScript reader already indexes pages when it opens a file.

An incremental append or sealed signing result cannot be balanced.
For a reopened signed PDF, review the [standalone rewrite rules](#choose-a-standalone-rewrite)
before choosing `incremental: false`. A rewrite invalidates existing signatures.

### Write a PDF to disk

`doc.WriteTo(path, options?)` is synchronous. It chooses the PDF revisions
[as `Save` does](#save-a-reopened-signed-pdf), then publishes the complete
file. This example replaces a writable destination if present.

```ts
import { Document } from '@asposefoss/pdf';

function saveReviewedCopy(input: string, output: string) {
  const doc = Document.OpenFile(input);
  try {
    doc.SetMetadata({ title: 'Reviewed copy' });
    doc.WriteTo(output);
  } finally {
    doc.Close();
  }
}
```

Only make this metadata edit when the document permits it. The writer
creates a temporary file beside the resolved destination, flushes
and closes it, then renames it into place. A failed write, flush or rename
leaves the previous file intact. If the destination was absent, a failed
first write leaves it absent. The writer attempts to remove the temporary
file on failure.

- The destination directory must be writable. An existing target must be
  a writable regular file. A symbolic link stays in place and its target
  receives the output. Other hard links retain the old contents.
- Replacement preserves POSIX read, write and execute bits. Ownership and
  ACLs follow the filesystem's rules for new files. New permissions are
  subject to the process umask.
- Writing over the input path is supported. See [large file handling](#read-and-write-large-pdfs)
  for descriptor lifetime and temporary space on Windows.

`WriteTo` accepts `SaveOptions`. To reject an occupied name, use a
[Node file helper](#use-file-based-helper-methods) that supports `overwrite: false`.
The overwrite choice controls the destination name. The `incremental` choice
controls the revisions **inside** a PDF.

### Split and Merge Documents

| Goal | Use | Result |
|---|---|---|
| Combine entire PDFs for further editing | [`Document.Merge(...docs)`](#check-bookmarks-and-attachments-after-merging) | A new, independent `Document`. You can close the inputs after the call. |
| Write a combined PDF directly to disk | [`mergePdfFiles`](#merge-pdf-files-on-disk) | An asynchronous full write with the same merge rules. The helper manages the input files. |
| Keep an existing document's catalog settings | `Append` or `InsertPages` | Adds pages to that document and returns their one-based numbers. |
| Copy a subset or repeat a page | `ExtractPages` | A new document with links retargeted to the selected pages. |
| Reduce whitespace on existing text pages | [Preview layout edits](#choose-a-page-layout-edit) | Separate edits to the open document. A merge itself keeps the original pagination. |
| Split a sheet into unequal bands | [`SlicePages`](#slice-pages-at-unequal-heights) | A new document in displayed top-to-bottom order for each selected page. |
| Group pages in a large output file | [`balancePageTree`](#balance-the-page-tree-on-save) | A standalone save with the same page count and order. |

```ts
const parts = doc.Split();                       // one Document per page
const chapter = doc.ExtractPages([3, 4, 5]);     // subset (1-based, repeats allowed) as a new Document
const merged = Document.Merge(docA, docB, docC); // new combined Document

docA.Append(docB);                               // copy all of docB's pages onto docA
docA.InsertPage(1, docB.Pages[0]);               // copy a single page across documents
```

#### Merge PDF files on disk

Pass at least one regular file in page order. Use a fresh output name
and `overwrite: false` to avoid replacing an existing PDF. The promise
resolves after publication. Keep the inputs unchanged until it settles.

```ts
import { Document, LoadLimits, mergePdfFiles } from '@asposefoss/pdf';

export async function combineChapters(
  paths: readonly string[], output: string, limits = LoadLimits.defaults,
) {
  await mergePdfFiles(paths, output, { overwrite: false, limits });
  const result = Document.OpenFile(output, { limits });
  try {
    return {
      pages: result.Pages.length,
      bookmarks: result.GetOutlines().map(item => item.Title),
      navigation: result.ValidateNavigation().Issues,
    };
  } finally {
    result.Close();
  }
}
```

| Input and options | File handling |
|---|---|
| At least two regular files totalling **64 MiB or more**, distinct output, ordinary full write | Copies unchanged stream ranges directly to a temporary output. Two 32 MiB inputs qualify. |
| One file, a smaller total, or a destination that aliases an input through its path, symbolic link or hard link | Buffers the inputs and output. The overwrite policy still applies. |
| Input `password` or `recipient`, or output compression, stream filtering, encryption or linearization | Buffers the merge regardless of file size. |

Both paths close their inputs and stage the result before publication.
An empty list raises `RangeError`. Unknown options, including `incremental`,
raise `TypeError`. Use `encrypt.ownerPassword` for the output owner password.
The optional [recalculation](#recalculate-form-fields-on-save) runs once on
the merged form. Optimization, signature removal and conversion are
separate operations.

The same credentials and [limits](#read-and-write-large-pdfs) apply to
each input. When reopening the output, allow for the **combined** file
size. A merge of two inputs below the default 1 GiB limit can produce a
file above it. Set appropriate limits on `Document.OpenFile` before
inspecting that output. Object graphs, decoded packets and damaged-file
recovery can still require substantial memory.

#### Check bookmarks and attachments after merging

Here both chapters use the destination `intro` and the attachment name
`notes.txt`. Reopen the result to check the targets and payloads.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

function chapter(title: string, lang: string) {
  const doc = Document.New(PageFormat.Letter);
  doc.Lang = lang;
  doc.SetNamedDestination('intro', { page: 1 });
  doc.SetOutlines([{ Title: title, Dest: { name: 'intro' } }]);
  doc.AddAttachment('notes.txt', new TextEncoder().encode(title));
  return doc;
}

const first = chapter('Opening', 'en');
const second = chapter('Suite', 'fr');
const merged = Document.Merge(first, second);
first.Close();
second.Close();
const saved = Document.Open(merged.Save());
merged.Close();
console.log(saved.Lang, saved.ValidateNavigation().Passed); // en true
console.log(saved.GetNamedDestinations().map(d => [d.name, d.dest.page]));
// [['intro', 1], ['intro_2', 2]]
console.log(saved.GetAttachments().map(a => [a.Name, new TextDecoder().decode(a.GetBytes())]));
// [['notes.txt', 'Opening'], ['notes.txt', 'Suite']]
saved.Close();
```

`Document.Merge` keeps each input's bookmark hierarchy and named destinations.
If two inputs both name a destination `intro`, the first keeps `intro` and the
second gets `intro_2`. If that suffix is already in use or belongs to another
destination in the incoming document, the merge tries `intro_3` and so on.
Bookmarks and local links follow the renamed destination to its new page
and retain its view. Tagged bookmarks and links follow the copied structure
element. Remote destinations keep their original names.

`Document.Merge` also copies every input's embedded-file name tree and catalog
associated files (`/AF`). If two inputs use the attachment key `report.pdf`,
the first keeps it and the second gets `report.pdf_2`, skipping occupied
suffixes and keys already present in the incoming document. Both files keep
their original filenames, payloads and descriptions. Links into an embedded
PDF follow the corresponding attachment in the merged document.

The first input supplies the catalog XMP, language, supported opening
action, page mode, page layout and viewer preferences, even when it has
zero pages. Missing settings stay absent. A new merge starts without a
trailer Info dictionary. `ExtractPages` copies the source Info dictionary,
including custom entries. Append and insert keep the destination's Info
and catalog settings.

#### Merge compatible XFA forms

When every input carries a compatible XFA template, `Document.Merge` composes
the templates and saved datasets under a common `root` subform. For example,
two hybrid forms with a `form1[0].Page1[0].name[0]` widget become
`root[0].form1[0].Page1[0].name[0]` and `root[0].form1_2[0].Page1[0].name[0]`.
`GetXfaDatasetFields()` reports the corresponding indexed paths and bindings.
A merge of a single XFA input keeps its original packets and names.

For composition, inputs can use named packet arrays or single XDP streams.
They must agree on `/NeedsRendering` and template and dataset namespaces.
Templates need named top-level subforms or exclusion groups. Datasets are
optional. Implicit bindings and named absolute `dataRef` paths rooted at
`$record`, `$data` or `$` are supported. A `$record` binding requires a
record name that fits in one path step. Mixed XFA/plain inputs, extra packets
such as `config`, and unsupported bindings, scripts
or template references raise `UnsupportedFeatureError` before a result is returned.

Forms with compatible page masters can have different paper sizes, content
areas and footer fields. Each source starts on a fresh page. The merge gives
colliding page-area names distinct names under one root `pageSet` and keeps
master fields bound to their source records. The same rules apply to
`mergePdfFiles`. Before returning the result, the library checks the combined
layout against each source, including page order, field positions and values.

For these merges, every source needs a renderable form with a flat, ordered
page set. Its final page area must have a content area and allow unlimited
repeats (omit `occur.max` or set it to `-1`), so additional content stays
on that source’s master. A mixture of forms with and without page masters,
ambiguous targets, or a layout the library cannot reproduce raises
`UnsupportedFeatureError`. Layout verification applies each document’s
`maxContainerItems` limit to expanded subforms, pages and master-field instances.

After merging, use [the saved dataset](#read-saved-xfa-dataset-fields)
to find each new `dataPath` and its `boundNames`. For hybrid forms,
check both the native answer and its AcroForm widget. An [AcroForm edit](#edit-a-hybrid-form)
leaves the saved XFA answer unchanged. See the [page master checks](docs/superpowers/notes/2026-12-19-whole-document-merge.md#xfa-bindings-and-page-masters)
for examples of bindings, geometry and page breaks.

#### Check copied fields and navigation

`ExtractPages` retargets links to selected pages. When a page occurs twice,
a self-link points to its own copy and links from other pages use the first copy.
A link to an omitted page loses its local target. URI links keep their addresses.

`ExtractPages` keeps fields with widgets on the selected pages. For example,
extracting `[2, 2]` gives a text field on page 2 two widgets sharing one
editable value. `Merge`, `Append` and `InsertPages` keep fields from different
inputs independent. A copied signature field is unsigned because a signature
authenticates the bytes of its source PDF. Field lists, recognized
`AFSimple_Calculate` operands and intact [worksheet calculations](#worksheet-calculations-in-a-viewer)
follow renamed fields. If a copied total loses an input, its saved display
remains. A field with the same name in the destination cannot replace the
missing input. Custom JavaScript is copied verbatim and may need updating
when it refers to a renamed field.

`ExtractPages`, `Merge`, `Append` and `InsertPages` keep the layers used by
copied pages and preserve their default visibility. Repeated pages in an
extraction share their layer controls. Two merged inputs can have layers with
the same display name and toggle them independently.

Explicit page labels follow their pages, including repeated labels and Roman
numerals. Pages without a label scheme use their position in the output.

After assembly, `doc.ValidateNavigation()` checks where local links lead.
For example, `NavigationMissingName` at `Pages[2]/Annots[0]/Dest` identifies
the first annotation on page 2. Pages are numbered from 1 and array indices
from 0. Name-tree paths identify a key by its exact bytes in hexadecimal.

| Navigation rule | Meaning |
| --- | --- |
| `NavigationMissingName` | A named local target has no definition. |
| `NavigationDeadPage` | A destination's page operand does not reference a current page. |
| `NavigationInvalidView` | A local destination has an invalid shape, view name, operand count or operand value. |
| `NavigationActionCycle` | A chained action returns to an action already on the current path. |
| `NavigationInvalidAction` | An action entry requires a dictionary with a subtype name. |

The audit reads catalog, outline, page, annotation and form-field actions.
For a URI, remote-file or script action, it checks any local successors
without opening the target or running the script.

To add links to text already on the page, preview the matches and then apply
the same options. The default detects HTTP(S), FTP and `www.` URLs and email
addresses. An email gets a `mailto:` target.

```ts
const preview = doc.PreviewTextLinks();
if (preview.counts.create) doc.ApplyTextLinks();

const options = {
  phrase: 'Contact us',
  target: { type: 'uri', uri: 'https://example.org/contact' },
  occurrence: 2,
} as const;
const report = doc.ApplyTextLinks(options);
```

Phrase matching is literal and case-sensitive. Occurrences are numbered from
1 in document reading order, including overlapping occurrences such as
`ana` in `banana`. A repeated phrase needs an occurrence number or
`occurrence: 'all'`. A local target can use `{ type: 'goto', page: 3 }` with
an optional destination view. Preview and apply return the same decision
counts and per-match details. Apply recomputes them against the live document.

An existing link over the same text and destination counts as `alreadyLinked`.
A different destination counts as a `conflict` by default. Set
`existing: 'replace'` to update one link covering exactly the matched text.
Partial overlaps and competing links remain conflicts. Rotated and multiline
text use quadrilaterals to define the clickable parts of each annotation.

### Parse and Serialize Content Streams

```ts
import { parseContentStream, serializeContentStream } from '@asposefoss/pdf';

const ops = parseContentStream(doc.Pages[0].Contents);
// ops: { operator: string, operands: PdfObject[], inlineImage?: {...} }[]
for (const op of ops) {
  if (op.operator === 'Tj') console.log('text op:', op.operands);
}
const bytes = serializeContentStream(ops);       // round-trips operators + operands
```

### Remove content stamps by ID

Give `AddText`, `AddImage` or `StampWith` a nonempty string or safe integer
as `stampId`. Each call identifies one placement. Reuse an ID across kinds
to remove a group on one page. Numeric `7` and string `'7'` are distinct.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.A4);
const page = doc.Pages[0];
const background = Document.New(PageFormat.A4);
background.Pages[0].AddText('Review copy', 36, 36);
page.AddText('Final heading', 36, 780, { stampId: '7' });
page.StampWith(background.Pages[0], { mode: 'underlay', stampId: 7 });
page.AddText('DRAFT', 36, 720, { stampId: 7 });

const saved = Document.Open(doc.Save({ compressed: true }));
const first = saved.Pages[0];
console.log(first.GetContentStamps()); // page 7, text '7', text 7 in paint order
console.log(first.RemoveContentStamps(7)); // 2
console.log(first.RemoveContentStamps(7)); // 0
const final = Document.Open(saved.Save({ incremental: true }));
console.log(final.Pages[0].GetContentStamps()); // [{ id: '7', kind: 'text' }]
```

An underlay paints first even when added later. Removal leaves anonymous
content and other pages alone. For a rubber stamp created by `AddStamp`,
use [annotation removal](#create-and-search-annotations). For marked
watermarks, [inspect page artifacts](#inspect-page-artifacts). An incremental
save retains earlier revisions, so removing a placement does not erase its
bytes from the file history.

### Stamp Text on a Page

```ts
const doc = Document.OpenFile('in.pdf');
const page = doc.Pages[0];

// Page number, right-aligned near the bottom-right corner.
const w = page.Rect[2] - page.Rect[0];
page.AddText(`Page ${page.Number}`, w - 40, 20, { fontSize: 10, align: 'right' });

// Semi-transparent diagonal watermark, centered on the page.
page.AddText('DRAFT', page.Rect[2] / 2, page.Rect[3] / 2, {
  stampId: 'draft',
  font: 'Times-Bold', fontSize: 64, color: [0.7, 0.7, 0.7], opacity: 0.4, rotate: 45, align: 'center',
});

doc.WriteTo('out.pdf');
```

Reopen the file to [remove the identified watermark](#remove-content-stamps-by-id).
The page number stays on the page because it has no `stampId`.

```ts
const saved = Document.OpenFile('out.pdf');
const first = saved.Pages[0];
first.GetContentStamps();           // [{ id: 'draft', kind: 'text' }]
first.RemoveContentStamps('draft'); // 1
saved.WriteTo('final.pdf');
```

Picks any of the 12 Latin Standard-14 fonts via `font` (default `'Helvetica'`):
`Helvetica`, `Times-Roman`, `Courier` and their `-Bold`/`-Italic`/`-Oblique`/
`-BoldItalic`/`-BoldOblique` variants. Each distinct font is registered into the
page resources (with `WinAnsiEncoding`) at most once. `Symbol`/`ZapfDingbats` are
not available for authoring (no WinAnsi encoder). `MeasureText(text, fontSize?,
font?)` returns the rendered width in points using that font's metrics (handy for
your own layout math). Coordinates are PDF user space (origin bottom-left,
points). By default, a Standard-14 face drops characters outside WinAnsiEncoding.

Pass `fallbackFonts` to choose one face for a whole text cluster, including
its combining marks. The primary font comes first, followed by the supplied
alternatives in order. Use the same options when measuring and drawing.

```ts
const greek = doc.AddFont(fontBytes, { shape: true });
const options = { fallbackFonts: [greek] };
const text = 'Area Δ';
const width = page.MeasureText(text, 12, 'Helvetica', options);
page.AddTextBlock(text, [40, 100, width + 1, 24], options);
```

`AddText`, `AddTextBlock` and `MeasureText` throw `UnsupportedFeatureError`
if a cluster has no complete face. A draw checks the full input, including
overflow text, before modifying the page. An empty list requires the primary
font to cover every cluster. For the logical source order of bidirectional
text after reopening, use `page.GetText({ actualText: true })`.

For multi-line, wrapped text, `page.AddTextBlock(text, [x, y, w, h], options)`
flows `text` into the rectangle, greedily word-wrapping to the box width and
honoring explicit newlines. Space-delimited (Latin) wrapping is unchanged, but a
token too wide for the box is now broken at its **Unicode UAX #14** line-break
opportunities, so space-less scripts (CJK) and complex scripts wrap correctly
instead of overflowing. It clips to the box height and returns the unconsumed
remainder (or `null` when everything fit, or when the text was empty / all
characters were unencodable):

```ts
const rest = page.AddTextBlock(longText, [72, 600, 200, 150], {
  font: 'Times-Roman', fontSize: 11, align: 'justify', valign: 'top', leading: 14,
});
if (rest) page.AddTextBlock(rest, [300, 600, 200, 150]); // continue into a 2nd column
```

`TextBlockOptions` adds `align` (`'left'` | `'center'` | `'right'` | `'justify'`,
default `'left'`), `valign` (`'top'` | `'center'` | `'bottom'`, default `'top'`)
and `leading` (baseline-to-baseline points, default `1.2 * fontSize`) on top of
the shared `font`, `fontSize`, `color` and `opacity` options. Use
[`rotate`](#rotate-a-wrapped-text-block) to turn the block after layout.

`AddTextBlock` also takes a **run list** instead of a string, to mix styles
within one wrapped block:

```ts
const rest = page.AddTextBlock([
  { text: 'Regular, ' },
  { text: 'bold', font: 'Helvetica-Bold' },
  { text: ', and ' },
  { text: 'code', font: 'Courier', background: [0.95, 0.95, 0.95] },
], [50, 700, 400, 60]);
// rest is a TextRun[] (or null), so it continues into another box with its
// styles intact: if (rest) page.AddTextBlock(rest, [50, 600, 400, 60]);
```

A `TextRun` may override `font`, `fontSize`, `color`, `underline`,
`strikethrough`, `background`, `shape`, `dir`, `script`, `language` and
`features`; anything it leaves unset comes from the block. Feature maps merge
by tag: `{ liga: false }` overrides just that feature, and `{}` inherits all
block selections. Shaping requires an embedded font. Registering a `shaper`
enables it by default, and `shape` on the run, block, or font can override that default.
`align`, `valign`, `leading`, `rotate` and `opacity` describe the whole block and
stay there. A word is never broken at a style boundary — `**bold**text` wraps as
one word. `Flow.AddParagraph`, `Flow.AddHeading` and a list item's `text` take
the same run list.

`align: 'justify'` falls back to left if any run uses an embedded
font, because justification rides on `Tw`, which only moves single-byte spaces.
Each styled span on a line shapes independently: ligatures, joining and
contextual substitutions do not cross run boundaries. Bidi reorders glyphs
inside a span; rich spans retain their source order, without paragraph-wide
bidi reordering across styles. Tab stops cannot be combined with shaping.

#### Rotate a wrapped text block

Use `rotate` for a spine label or a diagonal note. The angle is in degrees
about the lower-left corner `[x, y]` of the rectangle. Positive values turn
counter-clockwise, negative values clockwise. The default is zero.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const page = doc.Pages[0];
const rest = page.AddTextBlock('North wing\nLevel two\nArchive', [120, 300, 120, 32], {
  fontSize: 12, leading: 14, rotate: 90,
});
console.log(rest); // 'Archive'
const labelPdf = doc.Save();
doc.Close();
```

The first two lines fit. Changing the angle to zero leaves the same
remainder. Wrapping, alignment and the height limit all use the original
box. The lines and their decorations then turn together. At 90° this box
extends 32 points to the left of the anchor and 120 points up. Leave that
space clear on the page.

Use the same option with `TextRun[]` to rotate styled text. The remainder
then contains runs with their styles. Pass the angle again when placing the
remainder in another rotated box. A non-finite angle throws `TypeError`.

#### Text decoration

Both `AddText` and `AddTextBlock` accept `underline`, `strikethrough`,
`background` and `behind`. `underline: true` and `strikethrough: true` take
their thickness and offset from the font's own metrics (the Adobe AFM values for
a Standard-14 face, the `post`/OS/2 tables of an embedded one) and the text's own
colour; pass an object to override any of `color`, `thickness` (points) or
`offset` (points from the baseline, positive up). `background` is a bare RGB
tuple, or `{ color, padding }` to inset it — the fill is text-tight (one rect per
laid line, ascender to descender) rather than box-filling. `behind: true` sinks
the whole stamp — fill, glyphs and rules — beneath the existing page content.

```ts
page.AddText('Reviewed', 72, 700, { underline: true, background: [1, 1, 0.6] });
page.AddTextBlock('Struck through', [72, 600, 200, 50], {
  strikethrough: { color: [1, 0, 0], thickness: 1.5 },
});
page.AddText('WATERMARK', 200, 400, { behind: true, opacity: 0.2 });
```

Decoration rotates and aligns with the text, and is carried through the
higher-level authoring layers: flow paragraphs and headings
(`FlowParagraphOptions`), TOC rows (`TOCOptions`, including the per-entry
`style`), and watermarks / headers / footers / Bates numbers. Table cells take
`underline` and `strikethrough` under those names but spell the text fill
**`textBackground`**, because a cell's `background` already means the fill of the
whole cell box — so a cell can carry both.

`behind` is offered on `AddText` / `AddTextBlock` only. Watermarks control
z-order with their own `mode: 'underlay' | 'overlay'`, and flow, table and TOC
content is laid into a container where sinking one element beneath the page has
no coherent meaning.

#### Embedding a font (arbitrary Unicode)

Use `AddFont` when you have bytes and `AddFontFile` for a local path.
Choose a face covering the characters you need. The returned `EmbeddedFont`
belongs to that document and can be reused across pages.

```ts
import { Document } from '@asposefoss/pdf';

export function labelPage(fontBytes: Uint8Array, faceIndex = 0) {
  const doc = Document.New();
  try {
    const font = doc.AddFont(fontBytes, { faceIndex });
    const { page } = doc.AddPage();
    page.AddText('Café prices', 72, 700, { font, fontSize: 18 });
    return doc.Save();
  } finally {
    doc.Close();
  }
}
```

Keep the input bytes unchanged until saving. You can pass the same bytes
to another document to create its own handle. For a known collection face,
`doc.AddFontFile('family.ttc', { faceIndex: 1 })` selects the second face.
The zero-based index defaults to 0 and is ignored for a single font.
An invalid index into a collection raises `PdfParseError`.

| Input | Direct loading | Discovery in a registered folder |
|---|---|---|
| TrueType and OpenType (`.ttf`, `.otf`) | Read the font program. | Read family and style fields. Faces with only CFF2 outlines are skipped. |
| TrueType and OpenType collections (`.ttc`, `.otc`) | Extract the selected face as a standalone font. | Index each face with its own `faceIndex`. |
| Macintosh `.dfont` | Select an `sfnt` resource in resource-map order. | Index each face. An extensionless suitcase can also be recognised by its structure. |
| Type 1 (`.pfb`, `.pfa`) | Convert to OpenType-CFF without the original hints. | Read `/FamilyName`, `/Weight` and `/ItalicAngle` from the header. A missing family name prevents lookup. |
| WOFF and WOFF2 | Reconstruct the font in memory. | Use direct loading. Folder scanning does not decode web fonts, even with `sniff: true`. |

Saving embeds the glyphs used across the document with a `/ToUnicode` map.
TrueType outlines use `/FontFile2`. CFF uses `/FontFile3` with subtype
`/CIDFontType0C` and can fall back to whole-font embedding if subsetting
fails. For Type 1 programs already in a PDF see [legacy font rendering](#inspect-legacy-fonts-and-calculator-functions).
`MeasureText` accepts the same handle. In `AddTextBlock`, justified text
with an embedded font falls back to left alignment.

#### Find a font by family name

Register folders on the document before the first lookup. To reproduce
this example in the repository, pass `'test/fixtures/fonts'` as `dir`.
Its [Liberation Sans suitcase](test/fixtures/fonts/PROVENANCE.md#liberationsansdfont--a-macintosh-suitcase)
contains four styles.

```ts
import { Document } from '@asposefoss/pdf';

export function makeHeading(dir: string) {
  const doc = Document.New();
  try {
    doc.RegisterFontFolder(dir);
    const names = ['Report Sans', 'Liberation Sans'];
    const style = { weight: 700, italic: true };
    const match = doc.ResolveFontByName(names, style);
    if (!match?.exact) return undefined;
    const font = doc.LoadFontByName(names, style);
    if (!font) return undefined;

    const { page } = doc.AddPage();
    page.AddText('Quarterly results', 72, 700, { font, fontSize: 20 });
    return { match, pdf: doc.Save() };
  } finally {
    doc.Close();
  }
}
```

The fixture selects Liberation Sans Bold Italic at `faceIndex: 3`.
`exact` describes weight and slant, so it can be true even when the
second family wins. Check `match.family` too if the family matters.

1. **Choose a family.** Pass a name or an ordered array of names.
   Matching trims whitespace, ignores case and accepts both the family
   and typographic family names. The first family present wins, even if a
   later family has a closer style. The list does not supply missing glyphs
   one character at a time.
2. **Choose a face.** The default is upright at weight 400. Prefer the
   requested slant, then compare weights using the [CSS weight order](https://www.w3.org/TR/css-fonts-4/#font-style-matching).
   For example, a family with Regular, Bold and Italic gives Italic for a
   bold italic request. Equal matches use folder registration order, then
   index order. Finite weights are rounded and clamped to 1–1000.
3. **Check the result.** `ResolveFontByName` inspects the index. It returns
   `undefined` for a miss. `LoadFontByName` can also return `undefined`
   if the selected file cannot be read or parsed. It does not retry the
   next family after a load failure. Resource limits still apply. The
   document reuses a handle for the same path and face index, so set
   `shape` on first load or override it when drawing.

#### Load a font family for Markdown

```ts
import { Document } from '@asposefoss/pdf';

export function makeSummary(dir: string) {
  const doc = Document.New();
  try {
    doc.RegisterFontFolder(dir);
    const family = doc.LoadFontFamily('Liberation Sans');
    if (!family) return undefined;
    doc.AddMarkdown('Plain, **bold**, *italic* and ***both***.', {
      style: { font: family },
    });
    return doc.Save();
  } finally {
    doc.Close();
  }
}
```

`regular` is the result of asking for upright 400. A family needs a
loadable result for that request. The optional `bold`, `italic` and
`boldItalic` slots require the appropriate slant and weight range.
Semibold (600) can fill a bold slot even though it is an inexact match
for 700. For a missing bold or italic face Markdown uses `regular`.
For missing bold italic it tries `bold`, then `italic`, then `regular`.

#### Control which font files are searched

`RegisterFontFolder(dir)` records the folder without reading it. The first
lookup scans recursively, up to eight levels below the root, skipping
symlinks and unreadable entries. It opens files with the extensions in
the first four rows above, case-insensitively, and files without a dot.
A dotfile such as `.DS_Store` does not count as extensionless.

- For an unusual suffix, such as a Type 1 file named `face.t1`, use
  `doc.RegisterFontFolder(dir, { sniff: true })`. This opens every regular
  file in the scan. Re-registering the same path with `sniff: true`
  widens the scan in place. A later default registration keeps it enabled.
- The process caches the index by folder path and scan mode. Adding files
  after the first scan does not refresh that index, even for a new document.
  Use direct loading for a newly added file.
- `doc.RegisterSystemFonts()` adds platform font directories without
  enabling `sniff`. Leave it out for reproducible output with bundled
  assets. Use `RegisterRenderFontFolder` or `RegisterRenderSystemFonts`
  separately for substitutions when rendering an existing PDF.

#### Complex-text shaping (embedded OpenType fonts)

To use your application's shaping engine, pass a synchronous `shaper` bound
to the same font bytes and collection face. For example, this function uses
the supplied engine for Devanagari and Khmer and the built-in shaper for
other scripts.

```ts
import { Document, type FontShaper } from '@asposefoss/pdf';

function writeMultilingualLine(fontBytes: Uint8Array, shapeRun: FontShaper) {
  const doc = Document.New();
  const { page } = doc.AddPage();
  const font = doc.AddFont(fontBytes, {
    shaper: run => run.script === 'deva' || run.script === 'khmr' ? shapeRun(run) : undefined,
  });
  page.AddText('दिसंबर', 72, 700, { font, fontSize: 18 });
  return doc.Save();
}
```

The callback receives one logical run with its resolved direction, OpenType
script and language tags, feature overrides, and units per em. Return glyphs
in visual order with `gid`, `cluster`, `xAdvance`, `xOffset` and `yOffset`.
Coordinates use font design units with positive y upward. Each cluster offset
counts Unicode code points from the start of this run. The smallest offset
must be zero, and several glyphs may share an offset. Use glyph zero for an
uncovered cluster so `fallbackFonts` can try another face. Return `undefined`
to delegate a run to the built-in shaper.

Measurement and wrapping may call the shaper repeatedly, so it must give
consistent results for the same input. Supplying it enables shaping for that
font by default. Explicit `shape: false` disables it. After saving and
reopening, use `GetText({ actualText: true })` for logical text order across
reordered or shared clusters.

`AddText` / `AddTextBlock` can shape complex scripts when drawing with an
embedded font (`doc.AddFont(bytes, { shape: true })`, or per call `{ shape: true }`):

```ts
const font = doc.AddFont(arabicTtf, { shape: true });
doc.Pages[0].AddText('السلام عليكم', 72, 700, { font, fontSize: 18, dir: 'rtl' });
```

- Unicode **bidi/RTL** reordering (UAX #9) with `dir: 'auto' | 'ltr' | 'rtl'`.
- **Arabic** cursive joining (init/medi/fina/isol) and ligatures.
- **GSUB** substitution (ligatures, contextual alternates).
- **GPOS** kerning and mark positioning.
- Optional `script` (OpenType tag) and `language` (OpenType language-system tag)
  overrides.

#### Choose OpenType Features

Enable shaping for an embedded font, then use the same `features` map to
measure and draw. This example requests old-style digits and disables
standard ligatures. The second line adds small capitals to one span.

```ts
import { Document } from '@asposefoss/pdf';

function typesetInvoice(doc: Document, fontBytes: Uint8Array) {
  const font = doc.AddFont(fontBytes, { shape: true });
  const { page } = doc.AddPage();
  const features = { onum: true, liga: false };
  const width = page.MeasureText('Invoice 123', 12, font, { features });
  page.AddText('Invoice 123', 72, 720, { font, fontSize: 12, features });
  page.AddTextBlock([
    { text: 'Invoice ', features: { smcp: true } },
    { text: '123', features: { ss01: true } },
  ], [72, 600, 400, 80], { font, fontSize: 12, features });
  return width;
}
```

- A tag is exactly four printable ASCII characters. A boolean enables or
  disables it. For example, `kern: false` disables kerning and `ss01`
  through `ss20` request stylistic sets. Invalid maps raise `TypeError`.
  The built-in shaper ignores unavailable features and applies lookups in
  font order. The map alone leaves shaping disabled on an unshaped font.
- A `TextRun` inherits the block map by tag. An empty map inherits every
  selection. Use an explicit `false` to turn one off. Each span shapes
  independently, including bidirectional reordering. A ligature cannot
  cross the span boundary. Blocks using `tabStops` require shaping off
  for every run.
- Flow continuations keep the run settings. Wrapping, links, decorations,
  table row heights and auto-fit use the selected advances. Measuring
  alone records no glyph usage.
- When different strings select one outline, separate character codes in a
  custom font CMap preserve the original strings. `ReplaceText` can re-encode
  Type 0 text only with `Identity-H` or `Identity-V`.

Text shaped by the built-in engine round-trips via `/ToUnicode` with `GetText()`.
For caller-shaped text, use `GetText({ actualText: true })` to recover the logical
source when the callback reorders glyphs or returns several for one cluster. Standard-14 fonts do not shape
(`shape` is ignored); an embedded font with shaping off stays byte-identical to
the 1:1 path.

### Build and Style Tables

Build a table from rows and cells, then draw it onto a page. Column widths are
fixed points or fractions of the available width, and cells can span columns and
rows.

```ts
import { Document, createTable } from '@asposefoss/pdf';

const doc = Document.Open(bytes);
const table = createTable({ font: 'Helvetica', fontSize: 10 });
table.setColumnWidths([{ fixed: 120 }, { fraction: 1 }, { fraction: 1 }]);
table.addRow(['Item', 'Qty', 'Price']);            // string[] shorthand
const row = table.addRow();
row.addCell('Widget', { font: 'Helvetica-Bold' });
row.addCell('3');
row.addCell('$4.00');

doc.Pages[0].AddTable(table, 72, 720, { width: 400 }); // top-left at (72, 720)
```

#### Span table rows and columns

Use positive integers for `rowSpan` and `colSpan`. Both default to 1.
Omit covered cells in later rows. Even an empty string would start another
cell. If every column is covered, still call `addRow()` for that row.

```ts
import { Document, createTable } from '@asposefoss/pdf';

const doc = Document.New();
const { page } = doc.AddPage();
const sales = createTable({ border: { width: 0.5, color: [0, 0, 0] } });
const heading = sales.addRow();
heading.addCell('Region', { rowSpan: 2 });
heading.addCell('Sales', { colSpan: 2 });
sales.addRow(['Q1', 'Q2']); // Region already occupies the first column
sales.setRepeatingRowsCount(2);
sales.addRow(['North', '12', '15']);
sales.addRow(['South', '10', '13']);

const { struct } = page.AddTable(sales, 72, 720, { width: 360, tagged: true });
const headers = struct!.Children[0].Children;
console.log(headers[0].TableAttributes?.rowSpan); // 2
console.log(headers[1].TableAttributes?.colSpan); // 2
const bytes = doc.Save();
doc.Close();
```

The cell occupies the full rectangle for its text, fill and borders. If
its content needs more height, the last covered row absorbs the difference.
A row span stops at the last row or, for a repeating header, the end of
the header block. In this example even `rowSpan: 4` on Region would cover
only the two header rows. The builder retains the requested value. The
tagged `TH` or `TD` records the effective span when it exceeds one.

`page.AddTable` and `flow.AddTable` keep rows connected by a span
together. For example, if only the first row of a two-row group fits
after earlier rows, the break moves before that group. See [pagination](#multi-page-tables)
and [tagged output](#tagged-tables).

#### Style rows and cells

Style the table, a row, or a cell (cell overrides row overrides table): `border`
and `outerBorder` (a `BorderInfo` `{ width, color, dash?, sides? }`), `background`
fill, `align`/`valign`, `color`, and `padding`.

`padding` cascades with everything else, as a scalar or an object of sides — a
roomier `TOTAL` row or a tight-set numeric column. Each *side* resolves through
the cascade on its own, so a cell's `{ top: 10 }` over a table's `padding: 6`
gives `{ 10, 6, 6, 6 }`; an omitted side inherits rather than collapsing to zero.
`AddTable({ cellPadding })` stands in for the table level, so a row or cell
padding still beats it.

```ts
const t = createTable({ padding: 4 });
t.addRow(['Item', 'Qty']);
t.addRow(['TOTAL', '12'], { padding: { top: 12, bottom: 12, left: 4, right: 4 } });
```

`sides` chooses which edges a border paints — `'all'` (the default), `'none'`, or
an object naming exactly the edges, so `{ bottom: true }` is a header rule and
`{ left: true }` a leading rule. Omitting it emits the same bytes as before the
option existed. Borders are stroked per cell and are not de-duplicated, so two
stacked rows with `{ top: true, bottom: true }` put two coincident rules on their
shared edge.

```ts
const t = createTable({
  border: { width: 0.5, color: [0.6, 0.6, 0.6] },   // grid line on every cell
  outerBorder: { width: 1, color: [0, 0, 0] },       // frame
  padding: 4,
});
t.addRow(['Name', 'Total'], {
  background: [0.9, 0.9, 0.9], align: 'center',
  border: { width: 1, color: [0, 0, 0], sides: { bottom: true } },  // header rule only
});
t.addRow(['Widget', '$4.00']);
doc.Pages[0].AddTable(t, 72, 720, { width: 300 });
```

A row's height is derived from its content. Pass `minHeight` to `addRow` for a
floor — a banner row or a fixed-height header band — and content that needs more
still wins. `valign` then positions each cell's content within the enlarged box,
and the taller row paginates like any other.

```ts
t.addRow(['Quarterly report'], { minHeight: 54, valign: 'center', align: 'center' });

const r = t.addRow();                 // or set it on a row built cell by cell
r.setMinHeight(54).addCell('Quarterly report', { valign: 'center' });
```

A cell can hold an image via `cell.setImage(bytes, opts?)`. The image
is embedded (see `AddImage`) and drawn aspect-fit to the cell box; it sizes the
row by default (`imgH * innerWidth / imgW`) unless you pass an explicit `height`.
`align`/`valign` position it in the box (defaulting to the cell's), `opacity`
fades it, and it may sit under cell text. In a [tagged table](#tagged-tables)
the image becomes a `Figure` before the text in the cell's reading order.
Supply `alt` to describe it. For decoration, use `artifact: true` alone
to omit the figure. Untagged output ignores the marking, but `setImage`
always rejects `artifact: true` together with `alt`.

```ts
const t = createTable();
const row = t.addRow();
row.addCell('').setImage(logoPng, { height: 32, align: 'center' });
row.addCell('Acme Corp.', { valign: 'center' });
doc.Pages[0].AddTable(t, 72, 720, { width: 400 });
```

#### Distinguish ruled tables from cards

A border around a heading or callout can look like a one-cell table.
When inferring a top-level grid from lines, `page.GetTables()` requires
at least one interior divider. A full horizontal divider can give two rows
in one column. A vertical divider can give two columns in one row. The
amount of text in the box does not decide which shape it is.

This example draws a card above a schedule. Inspect the untagged HTML
before calling `AutoTag()`, which changes the document.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const page = doc.Pages[0];
const pen = page.Graphics();
pen.rect(36, 660, 200, 60).stroke();
pen.rect(36, 500, 200, 100).stroke();
pen.moveTo(36, 550).lineTo(236, 550).stroke();
pen.apply();
page.AddText('Delivery instructions', 46, 685);
page.AddText('Monday', 46, 570);
page.AddText('Tuesday', 46, 520);

const saved = Document.Open(doc.Save());
const first = saved.Pages[0];
const grids = first.GetTables({ structure: 'off' });
console.log(grids.map(t => [t.rowCount, t.colCount])); // [[2, 1]]
console.log(first.ToHtml({ fragment: true }));
console.log(saved.AutoTag().tables); // 1
saved.Close();
doc.Close();
```

Look for **Delivery instructions** outside the single `<table>`. The
table contains **Monday** and **Tuesday**. The detector also feeds
[`AutoTag()`](#infer-and-review-reading-order), so the card border adds
no table to the reading order. A blank rectangle receives the same treatment.

For an existing tagged PDF, compare `page.GetTables()` with
`page.GetTables({ structure: 'off' })`. An authored `/Table` can describe a
single cell even when geometry alone finds no grid. The separate
[borderless detector](#detect-a-borderless-table) can still find columns
from aligned text inside a frame.

#### Read merged cells and nested tables

`page.GetTables()` returns one `Table` per top-level grid. A merged cell
appears once, in the row where it starts. Use its zero-based `row` and
`col` to place it. Its index in `row.cells` can differ from its column.

In this example, the header spans both columns. The horizontal line
between **Right** and **Below** stops at the vertical divider, so **Tall**
occupies both body rows.

```text
+---------------+
|     Wide      |
+-------+-------+
|       | Right |
| Tall  +-------+
|       | Below |
+-------+-------+
```

The example uses a small [generator template](#bind-an-asposepdf-xml-template)
to draw the grid, then reads the saved PDF.

```ts
import { Document } from '@asposefoss/pdf';

const doc = Document.New();
doc.BindXml(`<Document xmlns="Aspose.Pdf"><Page>
  <Table ColumnWidths="120 150">
    <DefaultCellBorder><All LineWidth="1" Color="#000000"/></DefaultCellBorder>
    <Row><Cell ColSpan="2"><TextFragment Text="Wide"/></Cell></Row>
    <Row>
      <Cell RowSpan="2"><TextFragment Text="Tall"/></Cell>
      <Cell><TextFragment Text="Right"/></Cell>
    </Row>
    <Row><Cell><TextFragment Text="Below"/></Cell></Row>
  </Table>
</Page></Document>`);

const [page] = Document.Open(doc.Save()).Pages;
const [table] = page.GetTables();
console.log(table.rowCount, table.colCount); // 3 2
for (const row of table.rows) {
  for (const cell of row.cells) {
    console.log(cell.text, cell.row, cell.col, cell.rowSpan, cell.colSpan);
  }
}
```

| Text | `row` | `col` | `rowSpan` | `colSpan` |
|---|---:|---:|---:|---:|
| Wide | 0 | 0 | 1 | 2 |
| Tall | 1 | 0 | 2 | 1 |
| Right | 1 | 1 | 1 | 1 |
| Below | 2 | 1 | 1 | 1 |

The last row contains only `Below`, at column 1. All four cells belong to
the same table, so each cell's `tables` property is absent. `table.toHtml()`
preserves both spans. `table.toMarkdown()` repeats `Wide` across the header
and leaves the position below `Tall` empty.

For a grid nested inside a cell, read `cell.tables` recursively. An inset
grid can have its own outline. A child can also share its parent's borders
when another outer column helps identify the containing cell. Child text
stays in the child cells and `toHtml()` embeds the child table.

If the PDF supplies table tags, `toHtml()` can also emit a `<caption>`,
row groups such as `<thead>` and `<tbody>`, and scoped `<th>` cells.
See [extraction limits](#scope-and-limitations) for borderless grids
and rotated pages.

#### Detect a borderless table

`GetTables()` can infer a grid from aligned text without ruling lines.
The detector groups rows by baseline and looks for persistent gaps
between columns. Here the two narrow body rows establish a boundary
that the wider heading crosses.

```ts
import { Document } from '@asposefoss/pdf';

export function readBorderlessHeader() {
  const doc = Document.New();
  try {
    const { page } = doc.AddPage();
    const cells = [
      ['Quarterly results', 20, 260],
      ['Q1', 20, 245], ['Q2', 120, 245],
      ['10', 20, 230], ['20', 120, 230],
    ] as const;
    for (const [label, x, y] of cells) {
      page.AddText(label, x, y, { fontSize: 10 });
    }
    const [table] = page.GetTables({ structure: 'off' });
    return table?.rows[0].cells[0].colSpan; // 2
  } finally {
    doc.Close();
  }
}
```

A single fragment extending across a boundary can yield a `colSpan`.
The whitespace detector flattens subgrids and leaves `rowSpan` at 1.
For nested grids or vertical spans, inspect [ruling lines and table tags](#read-merged-cells-and-nested-tables).
A page containing only an image needs a text layer for this detector.

#### Edit a detected table

Call `Remove()` on a result from `page.GetTables()` to remove its cell text,
grid rules and cell backgrounds. Pass a `createTable()` builder to `Replace()`
to redraw at the same top-left corner and width.

```ts
const [prices] = page.GetTables();
const updated = createTable();
updated.addRow(['Item', 'Price']);
updated.addRow(['Paper', '$4']);
prices.Replace(updated);
```

The entire replacement must fit the original rectangle. An oversized table
raises `RangeError`. Read the tables again after a successful edit. Edits
support untagged, single-page tables drawn in page content or in one Form
occurrence. For a rotated table the replacement follows its original angle.
Width and height are measured along the table axes, and ownership checks
use the rotated footprint. Nested tables and ambiguous overlaps with neighboring
text, graphics, images or annotations raise `UnsupportedFeatureError`.
Ownership and redraw failures leave the page intact.

For a tagged single-page table in page content, the same methods edit the PDF
structure tree and the page's marked content together. A replacement keeps the
table's position in reading order and gets its rows, cells, spans, and header
scopes from the builder. Removing a table releases its marked-content IDs.
The fit check uses cell layout bounds, a matching ruled grid, or the extracted
text bounds when the file provides neither.
References from surviving structure elements to a disappearing cell, including
header associations, raise `UnsupportedFeatureError`. Tagged edits also reject
nested or multi-page tables, cells drawn in Forms, rotated or clipping text,
and cells with annotation object references. Read a tagged table again after
editing the document.

#### Multi-page tables

A table taller than the space on the page paginates. `AddTable` returns an
`AddTableResult` (`{ pages, endY, remainder?, struct? }`). By default it draws the rows
that fit above `bottomMargin` (points from the page bottom, default 0) and
returns the rest as a re-drawable `remainder`. Here, `salesTable` is a
`TableBuilder` created with `createTable()`.

```ts
let page = doc.Pages[0];
let remainder: ReturnType<typeof createTable> | undefined = salesTable;
let y = 720;
while (remainder) {
  const res = page.AddTable(remainder, 72, y, { width: 468, bottomMargin: 72 });
  remainder = res.remainder;
  if (remainder) { page = doc.AddPage().page; y = 720; }
}
```

Or let `AddTable` append pages for you with `autoPaginate: true`. Appended pages
copy the anchor page's size; `topMargin` sets where each continuation starts:

```ts
const { pages, endY } = doc.Pages[0].AddTable(salesTable, 72, 720, {
  width: 468, autoPaginate: true, bottomMargin: 72, topMargin: 72,
});
// `pages` lists every page drawn onto; `endY` is the bottom of the last row.
```

A [row span](#span-table-rows-and-columns) can move the break back by
several rows. If the first group on a page exceeds the available height,
`page.AddTable` draws it anyway, so it can extend below `bottomMargin`.
In a flow, a group that cannot fit in the remaining space moves to a
fresh column. A group taller than an empty column can overflow it.
Each page gets its own outer border.

Call `table.setRepeatingRowsCount(n)` to print the first `n` rows again on
each continuation page. In manual mode the returned `remainder` already
contains those rows. This works with or without tagging.

#### Tagged tables

Set `tagged: true` in the fourth argument to `page.AddTable`. The default
is false, even in a tagged PDF. The writer attaches cell text to its
header or data cell and marks backgrounds, cell borders and the outer
border as artifacts. Each printed row gets a `TR` under the same `Table`,
including each reprinted header.

This example reserves most of each page for other content. Three
24-point rows fit on page one. Page two gets a copy of the header
followed by the last item.

```ts
import { Document, PageFormat, createTable } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
doc.Lang = 'en-US';
const body = doc.CreateStructTree().Append('Document');
const grid = createTable({ fontSize: 10, border: { width: 0.5, color: [0, 0, 0] } });
grid.addRow(['Item', 'Units'], { minHeight: 24 });
grid.setRepeatingRowsCount(1);
for (const [name, qty] of [['Maps', '12'], ['Pens', '4'], ['Pads', '3']]) {
  const row = grid.addRow([], { minHeight: 24 });
  row.addCell(name, { header: 'row' });
  row.addCell(qty);
}

const options = { width: 240, bottomMargin: 642, tagged: true };
const first = doc.Pages[0].AddTable(grid, 72, 720, { ...options, structParent: body });
if (first.remainder) {
  doc.AddPage(PageFormat.Letter).page.AddTable(first.remainder, 72, 720, {
    ...options, structParent: first.struct,
  });
}

const saved = Document.Open(doc.Save());
const tables = saved.GetStructTree()!.Children[0].Children;
const rows = tables[0].Children;
console.log(tables.length, rows.length); // 1 5
console.log(rows[0].Children[0].TableAttributes?.scope); // Column
console.log(rows[1].Children[0].TableAttributes?.scope); // Row
console.log(rows[3].Children[0].Page?.Number); // 2
const warnings = saved.ValidatePdfUa().Warnings;
console.log(warnings.filter(w => w.rule === 'UntaggedContent').length); // 0
```

For longer tables, pass each `remainder` and `struct` to the next call
until the remainder is absent. With `autoPaginate: true`, one call handles
all pages and keeps the same table automatically.

| `addCell` option | Cell in the saved tree |
|---|---|
| Omit `header` | `TH` with column scope in a repeating row, otherwise `TD` |
| `header: true` or `header: 'column'` | `TH` with column scope, even outside the repeating rows |
| `header: 'row'` | `TH` with row scope, such as **Maps** above |
| `header: false` | `TD` even in a repeating row, useful for a blank corner |

Use `structParent` to control reading order. An existing `Table` receives
more rows. Another element receives a new table as a child. Without a
parent the writer adds the table directly under the structure tree root,
creating the tree if needed. An empty table returns no `struct` and creates
no tree. Supplying a parent without `tagged: true`, without an indirect
reference or from another document throws `TypeError` before drawing.

Check [merged cells](#span-table-rows-and-columns) and
[exported header scopes](#export-a-tagged-table-to-html) separately.
The [page warning](#tag-drawings-and-mark-decoration) can also come from
unrelated text, images or drawings. A zero count alone cannot confirm
that a header describes the correct cells.

### Generate a Table of Contents

`page.AddTOC(entries, [x, y, w, h], opts?)` renders a table of contents: wrapped
titles (indented by `level`), a leader rule, right-aligned page labels (defaulting
to each target page's logical `/PageLabels` label), and a borderless GoTo link
per row. Entries that do not fit come back as `result.remainder` for a follow-on
call, or pass `{ autoPaginate: true }` to append pages automatically.

```ts
const { remainder } = page.AddTOC([
  { title: 'Introduction', page: 3 },
  { title: 'Scope', page: 4, level: 2 },
  { title: 'Results', page: 12, style: { fontSize: 14 } },
], [72, 100, 450, 600], { fontSize: 12, rowGap: 4 });
```

Options: `rowGap`, `indent` (default 18), `leader` (`'dots'` | `'none'`),
`leaderGap` (default 4), `links` (default true), `view` (default `{ type:
'Fit' }`), `autoPaginate`, `tagged`, `structParent`, plus the typography of
`AddTextBlock` — everything but `align`/`valign` (a TOC row owns its own column
alignment), including `behind` to sink the whole TOC beneath the page's existing
content. Rows are atomic — a wrapped title never splits across pages, so
each entry keeps exactly one link rect. The call validates every entry before
painting anything, so a rejected `AddTOC` leaves the document byte-identical.

Pass `{ tagged: true }` to emit logical structure alongside the drawing: one
`/TOC` element with a `/TOCI` per entry (`TOCI > Reference > Link`, holding the
title and page-label marked content plus the link annotation as an OBJR),
`level` mapped onto nested `/TOC` elements, and the leader rule marked as an
`/Artifact` so a screen reader does not read it aloud. `structParent` places the
`/TOC` under an existing element; `result.struct` is that `/TOC`, and passing it
back as the next call's `structParent` keeps a manually paginated TOC a single
table of contents — the continuation also resumes the nesting depth the previous
page left open, so a subtree broken across pages stays one subtree.

### Bind an Aspose.Pdf XML Template

Use `BindXml` for generator layouts. Each `Page` starts a new flow, so a long
table can continue onto another sheet of the same size. Supply the assets
you trust by name. The library never opens the file named in the XML.

```ts
import { Document } from '@asposefoss/pdf';
import { readFileSync, writeFileSync } from 'node:fs';

const doc = Document.New();
const logo = readFileSync('images/logo.png');
const pages = doc.BindXml(`<Document xmlns="Aspose.Pdf">
  <PageInfo Width="612" Height="792"><Margin Left="36" Right="36"/></PageInfo>
  <Page>
    <TextFragment><TextState FontSize="16" FontStyle="1"/>
      <TextSegment>Quarterly report</TextSegment>
    </TextFragment>
    <Image File="images/logo.png" FixWidth="80"/>
  </Page>
</Document>`, {
  resolveImage: file => file === 'images/logo.png' ? logo : undefined,
});
console.log(pages.length);
writeFileSync('report.xml', doc.SaveXml());
writeFileSync('report.pdf', doc.Save());
```

The input can also be UTF-8 bytes from a template file. `resolveImage` receives
the original `File` value. Treat it as untrusted input. A base64 `Data` child
embeds the image directly. Use `resolveFont(name, { bold, italic })` to supply
font bytes for a named face outside the Standard 14. The root must be
`Document` with at least one `Page`. Missing assets or unsupported layout
on a later page leave the entire binding unapplied. The returned array
includes any overflow pages.

To check a template's merged cells after saving, reopen the PDF and
[read the table spans](#read-merged-cells-and-nested-tables). The
[.NET fixture](test/fixtures/layout-xml/PROVENANCE.md#check-the-reopened-table)
shows the expected result for a two-column header above a two-row cell.

#### Reuse a Generator Template

For an application stylesheet, pass a synchronous `transform` callback. The
library checks the source XML and calls the callback once with its decoded
text. Return generator XML as a string or UTF-8 bytes. The same XML limits
apply to both documents. Your application chooses the XSLT processor,
stylesheet and rules for external access.

```ts
import { Document } from '@asposefoss/pdf';

function makeReport(source: Uint8Array, applyStylesheet: (xml: string) => string) {
  const report = Document.New();
  report.BindXml(source, { transform: applyStylesheet });
  return { pdf: report.Save(), layout: report.SaveXml() };
}
```

`SaveXml()` combines successful bindings in call order. It retains the
transformed layout, with one `Page` per source page even if the PDF spans
more sheets. Each page carries its dimensions and margins. Automatic
heading numbers become text so a second binding can restart at 1.
Inline images stay inline. File references and font names still need
their resources when you bind the saved layout again.

Keep the XML alongside the PDF. Opening the PDF again does not restore the
templates. Without a successful binding on the current document, `SaveXml()`
throws `UnsupportedFeatureError`. A later redaction changes the PDF only,
so review the saved XML separately before sharing it.

### Build Multi-Column Flow Layouts

Flow content into multi-column pages that the library appends and paginates
automatically:

```ts
import { PageFormat } from '@asposefoss/pdf';

const flow = doc.NewFlow({
  format: PageFormat.A4.landscape(),
  columns: 2,
  columnGap: 34,
  marginLeft: 48, marginRight: 48, marginTop: 128, marginBottom: 52,
  paragraphSpacing: 7,
});

flow.AddHeading(2, 'Section title');            // 18pt Helvetica-Bold by default
flow.AddParagraph('Body text that word-wraps to the column width…',
                  { font: 'Helvetica', fontSize: 11, leading: 14, spaceAfter: 6 });
flow.AddColumnBreak();
flow.AddParagraph('This starts in the next column.');
flow.AddList(['First point', 'Second point', 'Third point']);          // bullets
flow.AddList(['Step one', 'Step two'], { ordered: true, itemSpacing: 4 }); // 1. 2.

const sidebar = doc.NewFloatingBox({
  width: 120, spacing: 6, padding: 6,
  border: { width: 1, color: [0.2, 0.2, 0.6] }, background: [0.95, 0.95, 1],
});
sidebar.AddImage(pngBytes);                       // auto aspect at content width
sidebar.AddParagraph('Figure 1. Caption.', { fontSize: 9 });
flow.AddFloatBox(sidebar, 'left');                // text wraps to its right

const quote = doc.NewFloatingBox({
  width: 340, padding: 10, spacing: 8,
  border: { width: 3, color: [0.8, 0.2, 0.2], sides: { left: true } },  // rule only
});
quote.AddParagraph('Not everything that counts can be counted.', { fontSize: 13 });
flow.AddFloatingBox(quote);                       // in the flow; nothing beside it

const card = doc.NewFloatingBox({
  width: 220, padding: 10, radius: 12,             // rounded corners
  border: { width: 1, color: [0.7, 0.7, 0.8] },
  background: { kind: 'linear', angle: 180, stops: [  // top to bottom
    { offset: 0, color: [1, 1, 1] }, { offset: 1, color: [0.9, 0.92, 1] }] },
});
card.AddParagraph('A rounded card on a gradient.');
flow.AddFloatingBox(card);

const pages = flow.Render(); // fresh pages appended to the document
```

`Render()` returns the pages it created. It is single-shot — call it once per
flow. Page size comes from `PageFormat` (`.A4`/`.Letter`/`.Legal`,
`PageFormat.custom(w, h)`, `.landscape()`/`.portrait()`). `AddHeading(level, …)`
takes a level 1–6 that sets a default font size (24/18/14/12/10/8) and a
Helvetica-Bold default, both overridable via the options. `AddParagraph` and
`AddHeading` accept per-element `spaceBefore`/`spaceAfter` (points, additive with
the flow's `paragraphSpacing`, dropped at a column top). By default a heading is
kept with the element after it: if the heading fits at a column bottom but the
next element cannot place even one line beneath it, the heading moves to the next
column. Set `keepHeadingsWithNext: false` on `NewFlow` to disable this flow-wide,
or `keepWithNext: false` (or `true`) on an individual `AddHeading` to override the
flow default. Passing
`tagged: true` to `NewFlow` emits logical structure (`/H1`–`/H6` for headings,
`/P` for paragraphs, `/L`/`/LI`/`/Lbl`/`/LBody` for lists, `/Figure`+`/P` for
float boxes) into the document structure tree; the default is untagged.
`AddList(items, options)` takes a string per item and draws a bullet (`bullet`,
default "•") or numbered (`ordered: true`, `start`) marker, with an auto or
explicit `indent`, `itemSpacing` between items, and list-level `spaceBefore`/
`spaceAfter`. List items may nest: pass `{ text, items: [...] }` for a sub-list —
sub-lists indent per depth, ordered numbering restarts per level, and unordered
markers cycle • ◦ ▪ by depth (drawn as vector shapes). An item's
`ordered`/`bullet`/`start` override its own sub-list. An object item may also
carry per-item style overrides — `font`, `fontSize`, `color`, `align`,
`leading`, `spaceBefore`, `spaceAfter`, `indent` — each overriding the
list-level value for that item only (its marker inherits the item's
font/size/colour). `underline`, `strikethrough` and `background` decorate the
list too, at either level (an item's `underline: false` switches the list-level
rule off). The marker and the item body are decorated as **two separate runs**,
so a rule covers the bullet or ordinal and then the body text, leaving the
gutter between them blank; a background behind a vector bullet is as tall as the
font, so it lines up with the body's. `AddImage(data, options)` places a JPEG/PNG image as its own flow
block: `width` defaults to the column width (clamped down if larger, aspect
preserved), `height` auto-derives from the aspect ratio, `align` is `'left'`
(default)/`'center'`/`'right'`, and `alt` tags the image as `/Figure` when the
flow is tagged. An image paginates atomically (it never splits; one taller than a
full column is **scaled down** to fit, aspect preserved — it used to throw).
Content that cannot be scaled and cannot fit an empty column, such as a line
of text larger than the column, is drawn past the column bottom rather than
refusing the render. Both are last resorts: an image arriving near the foot of
a column still moves to the next column at full size, so a picture's size never
depends on what precedes it. `doc.NewFloatingBox({ width, padding, border, background, spacing,
alt })` builds a box (`AddParagraph`/`AddImage`), which goes into a flow one of
two ways. `flow.AddFloatBox(box, 'left' | 'right')` floats it so surrounding text
wraps in the narrowed channel beside it and resumes full width below.
`flow.AddFloatingBox(box)` instead places it **in** the flow — a pull-quote,
callout or formula card: it consumes the vertical space it needs, excludes no
band, and nothing wraps beside it. An in-flow box keeps its own `width` (it is
neither stretched nor clamped to the column) and paginates atomically — one that
does not fit in what is left of the column moves whole to the next, since a
callout split across a column boundary reads as a fault and its border and
background have no defined way to continue. Its `spacing` applies above and
below, on top of the flow's `paragraphSpacing`, as it does for a side float.

A box `border` takes the same `sides` vocabulary as the table `BorderInfo` —
`'all'` (default), `'none'`, or an object naming the edges — so a left-rule
pull-quote is `sides: { left: true }`. The border width is reserved on every side
whichever edges are drawn, so toggling `sides` changes only the ink and never
reflows the text inside the box. A left and a right box can float at once (text
flows in the middle channel), and several boxes on the same side stack
vertically — a box never shares a side, and only sits beside an opposing box
when it still fits the remaining channel. A float never pushes the text pen
past itself, so text fills the channel beside the upper box first and widens as
each box is passed. Floats are per-column: `AddColumnBreak` (and automatic
pagination) clears them. Any element takes `clear: 'left' | 'right' | 'both'`,
which drops it below the floats on those sides before it places — clearing one
side leaves a deeper float on the other still narrowing the region. A float that
does not fit the remaining column height is carried to the top of the next
column, and the content after it keeps filling the current one.

### Render Markdown to PDF

Use `doc.AddMarkdown` to append pages, `flow.AddMarkdown` to mix Markdown
with other blocks, or `page.AddMarkdown` to fill one rectangle. All three
accept a string or the tree returned by [`parseMarkdown`](#markdown).
Enable `gfm` when **parsing**. Passing it later cannot reinterpret a tree.

```ts
import { Document, PageFormat, parseMarkdown } from '@asposefoss/pdf';

const tree = parseMarkdown(`
# Stock report

See [inventory](https://example.com/stock) for the full list.

| Item | Count |
| :--- | ----: |
| Apples | 12 |
| Pears | 8 |
`, { gfm: true });

const doc = Document.New();
const { pages, skipped } = doc.AddMarkdown(tree, {
  format: PageFormat.A4, style: { fontSize: 10 },
  tagged: true, lang: 'en-US', title: 'Stock report',
});
const pdf = doc.Save();
const check = Document.Open(pdf).ValidatePdfUa();
console.log(pages.length, skipped, check.Passed, check.Errors.map(e => e.rule));
```

**Tag the content.** `lang` requires `tagged: true` and applies to this
flow's `/Sect`, so successive flows can use different languages. Only
`doc.AddMarkdown` accepts `title`. It writes `/Info /Title`, XMP `dc:title`
and `DisplayDocTitle` together. The validator checks the whole document.
Review the reading order and image descriptions as well.

**Use an existing flow.** `flow.AddMarkdown` returns a report immediately.
Keep its `skipped` array and collect layout warnings separately during
`Render()`. A table breaks between rows and repeats its header. Each line
of a wrapped link gets its own URI annotation.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New();
const flow = doc.NewFlow({ format: PageFormat.A4, columns: 2 });
flow.AddHeading(1, 'Packing list');
const layout: string[] = [];
const { skipped } = flow.AddMarkdown('- [x] Packed **12** apples\n- [ ] Ship order', {
  gfm: true, onSkipped: message => layout.push(message),
});
flow.Render();
console.log(skipped, layout);
```

**Fill a rectangle.** The coordinates are `[x, y, width, height]` in PDF
user space, with `y` at the bottom. Pass the remaining elements directly
to `placeElements`. Keep its new remainder if another rectangle is needed.

```ts
import { Document, PageFormat, placeElements } from '@asposefoss/pdf';

const doc = Document.New();
const { page } = doc.AddPage(PageFormat.A4);
const first = page.AddMarkdown('First paragraph.\n\nSecond paragraph.', [72, 700, 451, 24]);
let rest = first.remainder;
if (rest.length) {
  rest = placeElements(doc, page, rest, [72, 72, 451, 600]).remainder;
}
console.log(first.usedHeight, first.skipped, rest.length);
```

For tagged placement, create a section with
`const sect = doc.CreateStructTree().Append('Sect')`, set `sect.Lang` and
pass `{ structParent: sect }` to both calls. Set `doc.SetMetadata({ title })`
and `doc.DisplayDocTitle = true` separately.

#### Interpret Markdown rendering reports

| Report | Meaning |
|---|---|
| `html_block`, `html_inline` | The renderer omits raw HTML nodes. Text between inline tags remains ordinary Markdown. |
| `image:<destination>` | The image was unavailable or unreadable. Its description supplies fallback text. |
| `link` | An empty destination leaves styled text without an annotation. |
| `text`, `text:partial` | The selected fonts could draw none or only part of the text. |
| `footnote (nested)` | A citation inside a note stays literal. |
| `squeezed`, `overflow`, `image:scaled-to-fit` | Placement reduced indentation, drew past the column bottom or shrank a tall image. |

`doc.AddMarkdown` and `page.AddMarkdown` include placement messages in
`skipped`. `onSkipped` receives placement messages only. A nonempty
`remainder` means content still awaits placement.

**Supply images.** The renderer decodes `data:` URIs directly. For other
destinations, pass `resolveImage: (destination, title) => images.get(destination)`
with a `Map<string, Uint8Array>` of approved images. The library does no
file or network lookup. A standalone image normally fills the available
width. Inline images use 0.75 pt per pixel. A PNG with physical resolution
can specify its own size in either position.

**Place notes.** With `gfm: true`, use `[^survey]` in a paragraph or table
cell and `[^survey]: Field notes` on a separate line after a blank line.
Repeated citations share one note. Set `footnotePlacement: 'end'` to move
notes from the column foot to the end or `style: { footnoteSize: 8 }` to
size the body. A page rectangle always places notes after its content.
[Footnotes and endnotes](#add-footnotes-and-endnotes) explains numbering,
links and what happens when a note continues in a later rectangle.

### Render HTML to PDF

Each `AddHtml` entry point accepts a string or a parsed `HtmlDocument`.
The importer applies the CSS cascade, builds boxes and converts them into
the same flow elements used for paragraphs, lists and tables. Choose the
entry point by who should create pages.

| Call | Placement | Result in addition to `skipped` and `unsupported` |
|---|---|---|
| `doc.AddHtml(src, opts?)` | Append and paginate new pages using `FlowOptions`. | `pages` contains the newly added pages. |
| `flow.AddHtml(src, opts?)` | Append to an existing flow. Call `flow.Render()` when all content is ready. | Placement happens later. `Render()` returns the pages. |
| `page.AddHtml(src, [x, y, width, height], opts?)` | Fill one rectangle on an existing page. | `usedHeight` in points and a `remainder` array of unplaced elements. |

Each has an `AddHtmlAsync` variant with the same result and
[operation controls](#cancel-operations-and-report-progress). For the
reverse conversion see [export PDF to HTML](#export-pdf-to-html).

#### Convert HTML bytes and inspect diagnostics

```ts
import { Document, describeNotRendered, parseHtmlBytes } from '@asposefoss/pdf';

export function convertHtml(bytes: Uint8Array) {
  const tree = parseHtmlBytes(bytes);
  const doc = Document.New();
  try {
    const { pages, skipped, unsupported } = doc.AddHtml(tree, { tagged: true });
    return {
      pdf: doc.Save(),
      pageCount: pages.length,
      rendering: skipped.map(r => ({
        element: r.el?.name, kind: r.kind, issue: describeNotRendered(r),
      })),
      css: unsupported.map(({ property, value, reason }) => ({ property, value, reason })),
    };
  } finally {
    doc.Close();
  }
}
```

`parseHtmlBytes` checks a byte order mark first, then a recognised
`encoding` option, then the document's charset declaration. UTF-8 is
the fallback. For a JavaScript string, pass it directly or inspect it
with [`parseHtml`](#html). Document import adopts the source `<title>`
unless you pass a non-empty `title` option. Page and Flow imports leave
the document title alone.

Check both arrays even when the PDF opens successfully. For example,
pass the following input to `convertHtml` with `new TextEncoder().encode(html)`.

```html
<title>Report</title>
<p style="unknown-flag: 3">alpha При omega</p>
<iframe></iframe>
<p>tail</p>
```

| Report | What to expect |
|---|---|
| `css` | `unknown-property` for `unknown-flag`. The paragraph still renders. |
| `rendering` | A dropped `iframe`. With the default Standard-14 font, also a degraded `text:При` because the face cannot draw those letters. |
| PDF | The title is Report. The supported words and the final paragraph remain. |

`skipped` contains `NotRendered` objects. `dropped` means the construct
was omitted. `degraded` means it rendered with a compromise. A record's
`el` can be `null` for an anonymous box. Reports follow processing phases,
so their order can differ from source order. A `text` detail can contain
source text. Use a [font covering the missing characters](#use-stylesheet-fonts-in-html-import)
and check the saved PDF again.

#### Mix HTML with flow content

```ts
import { Document, describeNotRendered, type NotRendered } from '@asposefoss/pdf';

export function renderReport(html: string) {
  const doc = Document.New();
  try {
    const flow = doc.NewFlow({ columns: 2, columnGap: 18, tagged: true });
    flow.AddParagraph('Report');
    const placement: NotRendered[] = [];
    const { skipped, unsupported } = flow.AddHtml(html, {
      onNotRendered: r => placement.push(r),
    });
    flow.Render();
    return {
      pdf: doc.Save(),
      issues: [...skipped, ...placement].map(describeNotRendered),
      css: unsupported.map(r => r.reason),
    };
  } finally {
    doc.Close();
  }
}
```

`flow.AddHtml` reports import issues immediately. Use `onNotRendered` for
later placement decisions, such as `image:scaled-to-fit`, `overflow` or
`squeezed`. `doc.AddHtml` and `page.AddHtml` already include their placement
reports in `skipped`. Adding callback results to those arrays would count
the same events twice.

CSS percentages resolve against the column or rectangle width at import.
Leave `paragraphSpacing` at 0 to use CSS margins alone. Flow can defer a
float to a fresh column or split a tall float across columns. A tall image
can scale to fit. An indivisible block taller than a fresh column can
extend past its bottom and produce an `overflow` report.

#### Continue HTML in another rectangle

```ts
import { Document, placeElements, type Rect } from '@asposefoss/pdf';

export function placeReport() {
  const doc = Document.New();
  try {
    const rect: Rect = [40, 400, 200, 200]; // x, y, width, height in points
    const { page } = doc.AddPage();
    const first = page.AddHtml('<p>First</p><p style="break-before:page">Second</p>', rect);
    if (first.remainder.length) {
      const next = doc.AddPage().page;
      const rest = placeElements(doc, next, first.remainder, rect);
      if (rest.remainder.length) throw new Error('Second rectangle is too small');
    }
    return doc.Save();
  } finally {
    doc.Close();
  }
}
```

The origin is the lower left. Placement starts at the top. A forced break
can leave space unused. Keep the continuation width unchanged for consistent
percentage sizes. A rectangle can return an element that will never fit at
that height. Use a larger rectangle or automatic pagination if no content
fits. For custom placement, `htmlElements(doc, src, width, opts?)` returns
the prepared `elements` and both diagnostic arrays without drawing them.

#### Supply HTML resources and controls

- `htmlFileToPdf(inputPath, outPath, opts?)` reads bytes, writes the PDF
  and resolves to `{ skipped, unsupported }`. It resolves relative image
  paths under the input directory by default. A caller's `resolveImage`
  replaces that file lookup. In-memory imports need `resolveImage(src, alt)`
  for external images. Return bytes or `undefined`. Data URLs decode
  directly. The library does not fetch remote images.
- Use `resolveFont(src)` for external stylesheet font URLs, including
  relative paths in a file import. `resolveFamily` overrides the stylesheet
  and registered-family selection. See [stylesheet fonts](#use-stylesheet-fonts-in-html-import).
- Images can sit alongside text. Inline SVG uses the SVG importer.
  Tables support spans and repeating headers. Check `skipped` for image,
  SVG and table compromises. Use [local links and page breaks](#print-html-with-page-breaks-and-local-links)
  to control navigation.
- Form controls normally render static values or captions.
  `interactiveForms: true` creates supported named or ID-based text fields,
  textareas and checkboxes as AcroForm widgets. Hidden and password inputs
  are omitted. A select shows the first selected option or the first option
  if none is marked. Its text is flattened. The parser does not run scripts
  or clone the chosen option into `<selectedcontent>`.

### Lay Out an Invoice with Flex and Grid

Use flex to put the invoice number and date at opposite ends of one row.
Use grid to align amounts across rows. The link below the grid moves
4 pt to the right with its container, including its clickable area.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New();
const { skipped, unsupported } = doc.AddHtml(`
  <style>
    header { display: flex; justify-content: space-between; align-items: baseline; }
    .lines { display: grid; grid-template-columns: 2fr 1fr; gap: 6pt; }
    .ref { position: relative; transform: translateX(4pt); }
    #terms { break-before: page; }
  </style>
  <header><strong>Invoice 42</strong><span>June</span></header>
  <div class="lines">
    <div>Design</div><div>$300</div>
    <div>Printing</div><div>$120</div>
  </div>
  <div class="ref"><a href="#terms">Payment terms</a></div>
  <h2 id="terms">Terms</h2>
  <p>Payment is due in 30 days.</p>
`, { format: PageFormat.A4 });
const invoice = Document.Open(doc.Save());
console.log(skipped, unsupported, invoice.Pages.map(page => page.GetText()));
invoice.Close();
doc.Close();
```

The first page contains both charges and a link to the terms on page two.
If the layout changes with longer descriptions, check these constraints.

| What moved | What to check |
|---|---|
| Header | Flex distributes space per line. Use `order` for visual placement, `gap` for spacing and `flex-wrap: wrap` to allow another line. A flex row taller than a page can continue. Beside a float, a block that cannot fit the available width can move below it. |
| Charges | Grid sizes rows after resolving column widths. A row can split at the page edge or move when an item cannot start there. Use `break-inside: avoid` on an item to prefer keeping it together. Paragraphs and lists can also specify `orphans` and `widows`. |
| Following content | A fixed height reserves that much space even when visible content continues onto another page. Leave the height automatic to let later blocks follow the content. A transform moves the paint and links while flow uses the original box. |
| Terms | Use an `id` or `<a name="…">` in the same import. A wrapped link can produce multiple PDF annotations. Check the destination as well as the visible text. |

For a label within a line or a table cell, use `inline-flex` or
`inline-grid`. For a positioned child, use a positioned parent and set
the desired insets. Percentage insets on a fragmented containing block
use its full span. A fixed box can repeat on later pages. With
`interactiveForms: true`, a rotated widget still has a rectangular hit area.

### Print HTML with Page Breaks and Local Links

Use `doc.AddHtml` to paginate a document. In this example text starts beside a
float, then a later paragraph clears it while the section's background stays
continuous. The appendix starts on a new page and the link jumps to it.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New();
const { pages, skipped, unsupported } = doc.AddHtml(`
  <title>Quarterly report</title>
  <style>
    p { margin: 0; }
    .note { float: left; width: 65pt; height: 40pt; margin-right: 8pt; }
    .summary { padding: 6pt; border-top: 1pt solid navy; background: #e8eff8; }
    .details { clear: left; }
    #appendix { break-before: page; }
  </style>
  <aside class="note">Q4 notes</aside>
  <section class="summary">
    <p>See the <a href="#appendix">appendix</a> for totals.</p>
    <p class="details">Figures include all departments.</p>
  </section>
  <h2 id="appendix">Appendix</h2>
  <p>Net revenue increased 8%.</p>
`, { format: PageFormat.A4 });
const pdf = doc.Save();
doc.Close();
```

See [rectangle placement](#continue-html-in-another-rectangle) to handle
a forced break manually. When comparing with browser print output, match
the body width and [fonts](#use-stylesheet-fonts-in-html-import) first.
The [R.R. Donnelley filing comparison](docs/superpowers/notes/2026-12-09-rrd-filing-fidelity.md)
recorded 352 pages with the original settings. With a 466.50 pt body and
Times New Roman for generic serif, all 243 section spans matched Chrome
across 340 pages. These measurements apply to that filing and setup.

### Use Stylesheet Fonts in HTML Import

`AddHtml`, its asynchronous variants, and `htmlFileToPdf` can use static
`@font-face` rules from embedded stylesheets. Declare a family, weight, and
style for each face. HTML text selects the face before line breaking and
embeds the same font in the PDF.

```ts
import { Document } from '@asposefoss/pdf';
import { readFileSync } from 'node:fs';

const doc = Document.New();
const reportFontBytes = readFileSync('report-semibold.woff2');
const html = `
  <style>
    @font-face {
      font-family: Report;
      font-weight: 600;
      src: url("report-semibold.woff2") format("woff2");
    }
    h1 { font-family: Report, sans-serif; font-weight: 600; }
  </style>
  <h1>Quarterly report</h1>
`;
const { skipped, unsupported } = doc.AddHtml(html, {
  resolveFont: src => src === 'report-semibold.woff2' ? reportFontBytes : undefined,
});
const pdf = doc.Save();
doc.Close();
```

Embedded `data:` URLs are decoded directly. For other font URLs, including
relative paths passed to `htmlFileToPdf`, supply bytes with `resolveFont`.
The font loader accepts TrueType, OpenType, WOFF and WOFF2. A `local()` entry
looks for the exact PostScript name in the document's registered font folders.
Sources are tried in order. When no face can be loaded, the importer proceeds
through the font-family list. Return `undefined` to try the next source.
An exception from the resolver stops the import. Supply bytes synchronously,
even for `AddHtmlAsync`. Each import has its own face declarations and URL
cache. An explicit `resolveFamily` bypasses stylesheet selection entirely,
so `resolveFont` will receive no calls.

Use a named CSS family, a single numeric weight or `normal` or `bold`, and one
of the styles `normal`, `italic` and `oblique`. The importer reports unsupported descriptors
such as `unicode-range` in the import result.

### Round and Decorate HTML Boxes

`border-radius` and `background-image` render on any block box `AddHtml` draws.
A `url()` image goes through your `resolveImage` (a `data:` URI needs none); a
gradient needs nothing at all.

```ts
import { readFileSync } from 'node:fs';

doc.AddHtml(`
  <div style="border-radius: 8px; border: 1px solid #ccd; padding: 12px;
              background: #fff url(logo.png) right 8px top 8px / 48px no-repeat">
    <p>A card with its logo in the corner.</p>
  </div>
  <div style="border-radius: 50% / 20px; padding: 12px;
              background: linear-gradient(to right, #fde, #def)">
    <p>An elliptical-cornered banner.</p>
  </div>`,
  { resolveImage: (src) => readFileSync(src) });
```

A box split across a column or page rounds only its true top and bottom
corners and continues its gradient on the next slice. One background layer
is drawn; see [Limitations](#scope-and-limitations) for what is not.

### Hyphenate Narrow Columns

```ts
doc.NewFlow({ columns: 3, hyphenate: { lang: 'en' } })
  .AddParagraph(longText)
  .AddParagraph(note, { hyphenate: false })        // this one never hyphenates
  .Render();

page.AddTextBlock('hy\u00ADphen\u00ADated by hand', [72, 500, 120, 200], {
  hyphenate: { mode: 'manual' },                   // only the soft hyphens
});
```

A word that does not fit breaks at the rightmost point that leaves its head, hyphen
included, on the line; `minLeft`, `minRight` and `minWord` bound where that may be.
Tables take it through their own cascade (`createTable({ hyphenate })`, a row or a
cell), so a flow's default does not reach them.

### Number Headings

`headingNumbering` numbers every heading the flow holds, once at `Render`, in
order — `AddHeading`, and the headings `flow.AddMarkdown` and `flow.AddHtml` add,
count as one sequence. Each level is a Word-style template: `%n` is level n's
counter, written in level n's own format.

```ts
const flow = doc.NewFlow({
  headingNumbering: { levels: [
    { text: 'Chapter %1' },                    // Chapter 1
    { text: '%1.%2' },                        // 1.1
    { format: 'alpha', text: '%3)' },         // a)
  ] },
});
flow.AddHeading(1, 'Introduction').AddHeading(2, 'Scope');
flow.AddHeading(1, 'Appendix', { numbered: false });   // no label, not counted
```

`{}` gives 1., 1.1., 1.1.1. A level advancing restarts every deeper one, and a
level never reached shows its start value, as Word does: an H3 straight after an
H1 reads 1.1.1. Formats are `arabic`, `roman`, `Roman`, `alpha`, `Alpha` and
`symbols`. Headings from `AddDocx` keep the labels Word gave them and are not
numbered again.

### Draw Running Heads and Page Numbers

`onPage` runs as each page is created, before the flow puts anything on it, so
what it draws sits underneath; `onRendered` runs once at the end with every page,
so it knows the total. Both also work through `doc.AddMarkdown`, `doc.AddHtml`
and `doc.AddDocx`.

```ts
const flow = doc.NewFlow({
  tagged: true, lang: 'en',
  onPage: (page, i) => page.AddText('Annual Report', 72, 806, { fontSize: 9 }),
  onRendered: (pages) => pages.forEach((p, i) =>
    p.AddText(`Page ${i + 1} of ${pages.length}`, 500, 30, { fontSize: 9 })),
});
```

In a tagged flow, everything the callbacks draw through the authoring APIs
becomes an `/Artifact /Pagination` sequence, so a running head never reads as
untagged content; a drawing you tagged or artifacted yourself is left as is.
Direct content edits (`ReplaceText` and friends) and annotations such as links
are not artifacted.

### Set Tab Stops

```ts
doc.NewFlow({ tabStops: [{ position: 300, align: 'right', leader: 'dot' }] })
  .AddParagraph('Introduction\t1\nMethods\t4\nResults\t9') // a dotted, right-aligned page column
  .Render();

page.AddTextBlock('Total	1,234.50', [72, 500, 300, 40], {
  tabStops: [{ position: 200, align: 'decimal' }],             // the '.' sits on the stop
});
```

A stop is chosen strictly past the pen, so a tab always moves forward; past the last
stop, a tab goes to the next multiple of `defaultTabInterval`. Text after a right,
centre or decimal stop that is wider than the room before it starts at the pen and
pushes right. In justified text, word spacing stretches only after a line's last tab.
An element's own `tabStops` wins over the flow's, and `false` turns them off for it.

### Add Footnotes and Endnotes

```ts
const flow = doc.NewFlow({ tagged: true, footnotes: { fontSize: 8 }, endnotes: { newPage: true } });
flow.AddParagraph([
  { text: 'The survey covered 412 sites' },
  { text: '', footnote: { content: 'Field notes, 2024, vol. 2.' } },
  { text: ' across three regions.' },
  { text: '', endnote: { content: [...paragraph('Method:'), ...list(['sampling', 'coding'])] } },
]);
flow.Render();
```

The mark is drawn after the run that carries the note — an empty `text` puts it
right after the preceding word. Footnotes number `1, 2, 3…` and endnotes
`i, ii, iii…` across the whole flow; a `mark` such as `'*'` overrides one and
takes no number. A footnote reference only ever shares a column with its note:
when the note will not fit below the line, the line moves on. Note references
are accepted in paragraphs, headings, list items and table cells — a cited
table row moves with its note, and a note cited from a repeating header row
is placed once while its mark repeats on every page; a floating box or a
single-rect placement (`placeElements`) refuses one rather than drawing it
without its note. `page.AddTable` refuses a cited cell: it has no foot to put
the note at. One `FlowNote` may be cited several times: every
citation draws the same mark and the note is placed, and tagged, once, with its
first citation.

Every citation mark is a clickable link to its note, and the note's own mark
links back to its first citation — GoTo annotations, written once the whole
flow is placed, so a link may cross pages (an endnote on its own page links
back to the page that cites it). Turn them off per kind with
`footnotes: { links: false }` or `endnotes: { links: false }`, which reproduces
the output of a version without links byte for byte. A cited run that is
itself a URI link keeps its URI on its words; its mark goes to the note. Under
a tagged flow each link is a `/Link` structure element holding the mark and
its annotation, and each GoTo action also carries a structure destination
(`/SD`) naming the `/Note` it opens or, going back, the element that holds
the citation. In a single rect (`page.AddMarkdown`, `page.AddDocx`) a note
that does not fit is not placed, so its citation gets no link. The links are
written when that call returns, so a `remainder` you place later in another
rect draws its marks and notes WITHOUT links, tagged as `/Span` rather than
`/Link`. To keep every link, place the whole document in one call, for
example through a Flow (`doc.AddMarkdown`, `doc.AddDocx`).

Numbering can restart — at a point you choose, or on every page:

```ts
const flow = doc.NewFlow({ footnotes: { restart: 'page' } });   // 1, 2, … on every page
flow.AddParagraph([{ text: 'Chapter one' }, { text: '', footnote: { content: 'A note.' } }]);
flow.RestartNotes('footnote');                                  // the next footnote is 1 again
```

`RestartNotes(kind?)` restarts footnotes, endnotes, or both, and draws nothing.
Under `restart: 'page'` a footnote's number depends on the page its line lands
on, so it is assigned when the line is placed rather than up front. Endnotes do
not sit on the page that cites them and refuse `'page'`. A footnote cited from a
repeating table header row is the one exception: its note sits on the page
where the header first appears, and the header repeats that page's mark on
every later page. So on page 2 the header's `1` can stand beside a body
footnote that is also `1`, each pointing at a different note. No per-page
number would be right for the repeated mark, because its note is not on that
page. To avoid the clash, cite the note from the body instead of the header,
or give it an explicit `mark` such as `'*'`.

### Render Plain Text

Use `AddPlainText` to append to an open document or `textFileToPdf` to
create a new PDF from an encoded file. Both treat markup as literal text.
The string below produces two pages. With `'first\f\flast'` the middle
page would be blank.

```ts
import { Document, textFileToPdf } from '@asposefoss/pdf';

const doc = Document.New();
const pages = doc.AddPlainText('  indented\ttext\nnext line\fsecond page');
doc.WriteTo('notes.pdf');

// File import creates its own document and output directories.
await textFileToPdf('notes.txt', 'output/notes.pdf', { title: 'Notes' });
```

Defaults are A4, 72 pt margins, Courier 10 pt, black text and tab stops
every four characters. `leading` defaults to 1.2 times `fontSize`, or 12 pt
at the default size. The body must fit at least one line. Set `format`,
`marginLeft`, `marginRight`, `marginTop`, `marginBottom`, `color` and
`tabWidth` to change layout. A nonempty `title` updates Info, XMP and the
viewer title preference after layout.

`AddPlainText` returns only the newly appended pages. `AddPlainTextAsync`
resolves to the same `Page[]`. Both accept [operation controls](#cancel-operations-and-report-progress).
The `prepare` events cover all sections before layout begins. Cancellation
during `section1.layout` or later can leave completed edits.

CRLF and CR become LF. Markup stays literal, blank lines and indentation are
preserved, and wide tokens wrap at character boundaries when needed. Each form
feed starts a fresh page; empty input produces one blank page, and leading,
trailing or repeated form feeds preserve their blank pages. Indentation and
repeated spaces are drawn using non-breaking spaces (U+00A0), which also appear
in extracted PDF text.

Every section is checked before pages are allocated. A character the selected
font cannot draw raises `UnsupportedFeatureError`; use a font returned by
`doc.AddFont(bytes)` for broader coverage. The file helper instead accepts
`fontData: Uint8Array`, exclusive with `font`, and registers it in its own
document. Font overrides may be proportional; use a monospace face to retain
fixed character widths.

For example, to read a Unicode file using a supplied monospace font and
protect an existing destination, pass the font bytes to the file helper.

```ts
import { textFileToPdf } from '@asposefoss/pdf';

async function convertNotes(input: string, output: string, fontData: Uint8Array) {
  await textFileToPdf(input, output, {
    fontData, tabWidth: 8, encoding: 'utf-8', overwrite: false,
  });
}
```

File input defaults to strict UTF-8. UTF-8, UTF-16LE and UTF-16BE byte order
marks override an explicit `encoding` (a `TextDecoder` label). Invalid bytes
raise `PdfParseError`, and an unsupported encoding raises `TypeError`.
The default `LoadLimits.maxFileBytes` bounds input size. Decoding, rendering
and saving finish before the helper creates output directories or writes the
PDF, so an import refusal keeps an existing output file intact.

### Render a Word Document

Use `AddDocx` for a `.docx` whose contents can reflow. The importer shares
the layout engine used by HTML and Markdown. Fonts, line wrapping and page
breaks can differ from Word. For a fixed layout, start with a PDF exported
by the original application. Convert binary `.doc` files before importing.

| Target | Call | What to check |
|---|---|---|
| New pages in a PDF | `doc.AddDocx(bytes, options)` | Returns the appended `pages` and `skipped`, including placement issues. The last section supplies page size and margins. Override with `format` and individual margins. |
| Part of an existing flow | `flow.AddDocx(bytes, options)` | Read `skipped` now and use `onSkipped` for later placement issues during `flow.Render()`. Page and column breaks advance to the next column or page. |
| One rectangle | `page.AddDocx(bytes, [x, y, width, height], options)` | Check `usedHeight`, `remainder` and `skipped`. Content continues across explicit breaks and the report counts them as degraded. |
| File to file | `await docxFileToPdf(inputPath, outPath, options)` | Writes the PDF and returns `{ skipped }`. |

Each in-memory method also has an [`AddDocxAsync` variant](#cooperative-async-methods).
Pass a `Uint8Array` of file bytes. The document method uses the Word title
when present unless you supply `title`.

```ts
import { readFileSync } from 'node:fs';
import { Document, docxFileToPdf } from '@asposefoss/pdf';

const doc = Document.New();
doc.RegisterFontFolder('fonts/');
const report = doc.AddDocx(readFileSync('report.docx'), { tagged: true });
console.log(report.pages.length, report.skipped);

const flow = doc.NewFlow({ columns: 2, paragraphSpacing: 0 });
flow.AddHeading(1, 'Appendix');
const appendix = flow.AddDocx(readFileSync('appendix.docx'), {
  onSkipped: issue => console.warn('Placement', issue),
});
console.log(appendix.skipped);
flow.Render();
doc.WriteTo('combined.pdf');

const { skipped } = await docxFileToPdf('report.docx', 'report.pdf');
for (const { kind, name, count } of skipped) console.log(kind, name, count);
```

#### Review the Word import report

A `dropped` entry identifies omitted content, such as a header or footer
reference, comment reference, deleted text or unreadable image. A `degraded`
entry identifies a compromise. For example, `font:Calibri` means the face
was substituted. Register fonts on the target document before import or
provide `resolveFamily`. The file helper creates its own document.

| Word content | PDF result and limits |
|---|---|
| Paragraphs and runs | Resolved styles, alignment, indents, line spacing, bold, italic, underline, strike, size, colour and highlighting. Adjacent paragraph spacing uses the larger value. Use `paragraphSpacing: 0` in an existing flow to avoid extra space. |
| Headings, lists and tabs | Outline levels 1–6 become headings. Lists keep Word's labels and continued numbering. Paragraphs support [tab stops and leaders](#set-tab-stops). Bar and list-number stops are reported. A tab in a table cell becomes a reported space. |
| Tables | Grid columns, spans, vertical merges, shading and repeated headers. A uniform grid replaces custom borders. Nested tables flatten into the cell. |
| Pictures and links | Inline and block images and clickable external links. Floating pictures move inline. Internal links retain their text. Fields can keep their stored result. |
| Notes | [Footnotes and endnotes](#add-footnotes-and-endnotes) use the document's numbering settings with `doc.AddDocx`. An existing flow keeps its own settings and reports differences. A rectangle places notes after the body. |

### Draw Vector Graphics

```ts
const g = doc.Pages[0].Graphics();
g.setStrokeColor([0, 0, 1]).setLineWidth(2).rect(50, 50, 200, 100).stroke();
g.setFillColor([1, 0, 0]).circle(300, 400, 40).fill();
g.apply();                       // nothing is written until apply()
```

Operators buffer in memory and are spliced into `/Contents` on `apply()` (a
no-op if nothing was drawn, and idempotent). Coordinates are PDF user space
(origin bottom-left, points). `save()`/`restore()` map to `q`/`Q` and
`transform(a,b,c,d,e,f)` to `cm`.

Beyond `rect`/`circle`/`ellipse` and the raw `moveTo`/`lineTo`/`curveTo`/`close`,
there are `polyline(points)` and `polygon(points)` (at least two `[x, y]` pairs;
`polygon` closes the path), `roundedRect(x, y, w, h, r)` with `r` clamped to half
the shorter side, and `arc(cx, cy, r, startAngle, endAngle)`. Arc angles are in
**radians**, counter-clockwise from the +x axis as in Canvas 2D; a lower
`endAngle` sweeps clockwise, and sweeps wider than 90° are split into several
cubics. An arc joins the path already under construction with a line to its start
point, or opens a new subpath when none is open — so a corner-by-corner outline
composes without hand-rolled Béziers.

```ts
g.setLineJoin(0).setMiterLimit(2)         // clamp sharp miters (default is 10)
 .polygon([[100, 100], [160, 100], [130, 160]]).stroke();
g.roundedRect(50, 200, 200, 80, 12).fill();
g.moveTo(300, 200).arc(320, 200, 20, Math.PI, 0).close().stroke();
```

#### Fill a path with a gradient

`setFillGradient` and [`setStrokeGradient`](#draw-a-gradient-stroke) accept
the same linear (`ShadingType 2`) and radial (`ShadingType 3`) gradients.

```ts
const g = doc.Pages[0].Graphics();
g.setFillGradient({
  kind: 'linear',
  x1: 50, y1: 0, x2: 250, y2: 0,          // page user space
  stops: [
    { offset: 0, color: [1, 0, 0] },
    { offset: 1, color: [0, 0, 1] },
  ],
});
g.rect(50, 500, 200, 100).fill();

g.setFillGradient({
  kind: 'radial',
  cx: 150, cy: 400, r: 80,                // the ramp ends on this circle
  fx: 120, fy: 430,                       // optional focus; defaults to the centre
  stops: [
    { offset: 0, color: [1, 1, 1] },
    { offset: 1, color: [0, 0.3, 0.8] },
  ],
});
g.circle(150, 400, 80).fill();
g.apply();
```

#### Draw a gradient stroke

Use `setStrokeGradient` before `stroke()` or `fillStroke()`. A gradient
uses the page's default coordinates. Transforming a path moves it across
the gradient. On a linear ramp, points at the same position on its axis have
the same colour even if they are far apart along the outline.

Here the fill fades from left to right and the outline fades in the
opposite direction. Each paint consumes the path, so draw it again for
the stroke. Restore the graphics state after each paint to isolate its mask.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const g = doc.Pages[0].Graphics();
const axis = { kind: 'linear', x1: 72, y1: 0, x2: 312, y2: 0 } as const;
g.save().setFillGradient({
  ...axis,
  stops: [
    { offset: 0, color: [0, 0.6, 0.7] },
    { offset: 1, color: [0, 0.6, 0.7], opacity: 0.1 },
  ],
}).rect(72, 600, 240, 80).fill().restore();
g.save().setStrokeGradient({
  ...axis,
  stops: [
    { offset: 0, color: [0, 0.2, 0.5], opacity: 0.1 },
    { offset: 1, color: [0, 0.2, 0.5] },
  ],
}).setLineWidth(8).rect(72, 600, 240, 80).stroke().restore();
g.apply();
const bytes = doc.Save();
doc.Close();
```

| Stop opacity | Effect on the next paint |
|---|---|
| All opaque or omitted | Keeps any previously set opacity. |
| Same value below one | Replaces the stroke alpha (`CA`) or fill alpha (`ca`) for that channel only. Use `fillStroke()` for a translucent outline and a solid fill. |
| Varies between stops | Sets both alpha constants to one and installs a luminosity mask that affects **both** paints. Selecting a varying fill and varying stroke before painting throws `UnsupportedFeatureError`. |

A radial ramp runs from its focus to the circle `(cx, cy, r)`. An outside
focus is pulled onto the circle. `extend` defaults to `[true, true]`,
extending the endpoint colours. Supply at least one stop. A single stop,
a zero-length axis or a zero radius paints the last stop as a solid.
Inside an [uncoloured tiling pattern](#fill-and-stroke-with-tiling-patterns),
either gradient setter throws `TypeError`. Supply the colour when placing
the pattern.

#### Tag drawings and mark decoration

Give a meaningful drawing a place in the reading order. Here the filled
square reports a status and the line below it is decorative. Allocate
the marked-content ID (MCID) on the page where the figure will appear.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
doc.Lang = 'en-US';
const page = doc.Pages[0];
const body = doc.CreateStructTree().Append('Document');
const status = body.Append('Figure', { alt: 'Order approved' });
const g = page.Graphics();
g.BeginMarkedContent(status.Type, status.NextMcid(page))
 .setFillColor([0, 0.6, 0]).rect(72, 700, 16, 16).fill()
 .EndMarkedContent();
g.BeginArtifact().drawLine(72, 690, 300, 690).stroke().EndMarkedContent();
g.apply();
page.AddBarcode({ type: 'code128', data: 'A123' }, [72, 600, 180, 60],
  { alt: 'Order number A123' });

const saved = Document.Open(doc.Save());
const warnings = saved.ValidatePdfUa().Warnings;
console.log(warnings.filter(w => w.rule === 'UntaggedContent').length); // 0
```

Use these options for the symbol drawn by `AddBarcode` or the Form placed
by `AddSVGObject`. Paths inside the Form inherit the placement's marking.

| Option | Effect |
|---|---|
| `alt` | Adds a `Figure` with that description under the tree's first child, or at the root if empty. Without a structure tree the hint is ignored. |
| `tag` | Uses an existing element. If both are supplied, `tag` wins and the element keeps its own alternate text. |
| `artifact: true` | Marks decoration even without a tree. Combining it with `tag` or `alt` throws `TypeError`. |
| None | Leaves the drawing unmarked. |

Try omitting `BeginArtifact()` and its matching `EndMarkedContent()` around
the stroke. After saving and reopening, the count rises to one. For either
PDF/UA part, the validator checks glyphs, images, fills and strokes outside
artifacts. A missing MCID or one that fails to resolve through the parent
tree triggers one `UntaggedContent` warning per affected page. A clipping
path alone paints nothing.
The warning identifies the page and leaves `Passed` unchanged. Check
`Errors` separately. Without a structure tree, validation stops at the
`Tagged` error.

#### Fill and stroke with tiling patterns

Use a pattern to repeat a small drawing inside a path. The tile callback
runs once and receives a `VectorGraphics` builder. On the page, select
the pattern, paint the path and call `apply()` once after all drawing.
Start a new `page.Graphics()` builder for later edits.

```ts
import { Document } from '@asposefoss/pdf';

const doc = Document.New();
const { page } = doc.AddPage();
const hatch = doc.NewTilingPattern(12, 12, tile => {
  tile.setStrokeColor([0.2, 0.2, 0.6]).setLineWidth(1)
      .drawLine(0, 0, 12, 12).stroke();
});
const dots = doc.NewTilingPattern(8, 8, tile => {
  tile.circle(4, 4, 2).fill();
}, { uncolored: true });

const g = page.Graphics();
g.setFillPattern(hatch).drawRect(72, 600, 200, 80).fill();
g.setFillPattern(dots, [0.8, 0.1, 0.1]).drawRect(72, 500, 200, 60).fill();
g.setStrokePattern(dots, [0.1, 0.4, 0.2]).setLineWidth(8)
 .drawLine(72, 450, 272, 450).stroke();
g.apply();
const bytes = doc.Save();
doc.Close();
```

- A coloured tile (`paintType: 1`) supplies its own colours. Omit the
  second argument to `setFillPattern` and `setStrokePattern`.
- With `uncolored: true` (`paintType: 2`), draw only the shape in the
  callback. Colour and gradient setters there throw `TypeError`. Supply
  an RGB triple in the range 0–1 each time you use the pattern.
- Width, height, `xStep` and `yStep` must be positive finite numbers.
  Steps default to the tile dimensions. Larger steps leave gaps and
  smaller steps overlap. The tile box clips the drawing. An empty
  callback is rejected. The callback has no `apply()` method.
- The pattern rotates counterclockwise in degrees, then shifts by `x`
  and `y` in default user space. A page `transform()` moves the path
  independently of the tile grid. Reuse the handle within its document.

#### Place a reusable template

Draw a complete block once, then place it on pages of the same document.
The template page uses local coordinates from `[0, 0]` to `[width, height]`
and stays outside `doc.Pages`. Only its drawing and resources go into
the shared Form XObject.

```ts
import { Document } from '@asposefoss/pdf';

const doc = Document.New();
doc.AddPage();
doc.AddPage();
doc.CreateStructTree().Append('Document');
const badge = doc.NewTemplate(160, 40);
badge.page.AddText('Review copy', 8, 16, { fontSize: 16 });
badge.page.Graphics().drawLine(8, 6, 152, 6).stroke().apply();

badge.PlaceOn(doc.Pages[0], [40, 700, 200, 80], {
  fit: 'contain', alt: 'Review copy',
});
badge.PlaceOn(doc.Pages[1], [40, 700, 160, 40], {
  opacity: 0.5, artifact: true,
});
const bytes = doc.Save();
doc.Close();
```

`PlaceOn` takes `[x, y, width, height]` with positive dimensions.
The default `'stretch'` fills the box. Here `'contain'` scales the
160 × 40 drawing to 200 × 50 and centres it vertically with 15 points
above and below. `rotation` turns the result counterclockwise in degrees
about `[x, y]`. `opacity` ranges from 0 to 1 and defaults to 1.

Finish drawing before the first placement. That call freezes the form.
Reading `badge.page` again or placing an empty template throws `TypeError`.
Create a new template for a variant. An unplaced template contributes no
form to the saved PDF.

Mark the placement on the destination page. `alt` creates a `Figure`
when a structure tree exists. Without one it has no effect. An existing
`tag` takes precedence over `alt`. Use `artifact: true` alone for
decoration. Keep tags and page annotations off the template page.

#### Reuse an SVG on several pages

For one placement, call `page.AddSVGObject(bytes, rect, options)`.
For a repeated logo, call it once on a [template page](#place-a-reusable-template).
Then place the template wherever the same drawing is needed. If the logo
uses filters, [check the raster size](#size-filtered-svg-artwork) before
enlarging it.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
doc.AddPage(PageFormat.Letter);
const logo = doc.NewTemplate(96, 32);
const bytes = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 32">' +
  '<circle cx="16" cy="16" r="14" fill="#28588c"/>' +
  '<path d="M36 8H94V24H36Z" fill="#219879"/></svg>',
);
const report = logo.page.AddSVGObject(bytes, [0, 0, 96, 32], { fit: 'meet' });
console.log(report.skipped, report.rasterized); // [] []
for (const page of doc.Pages) {
  logo.PlaceOn(page, [460, 720, 96, 32], { artifact: true });
}
const branded = doc.Save();
doc.Close();
```

Each direct `AddSVGObject` call parses its input. Its return value reports
which elements were skipped or only partly drawn (`skipped`) and which
subtrees became bitmaps (`rasterized`). Keep the template for reuse.
`Optimize({ dedup: true })` can merge identical streams later, but the
parsing work has already happened.

The first `PlaceOn` freezes the drawing. Use `fit: 'meet'` when importing
the SVG and `fit: 'contain'` when placing the template to preserve proportions
at both steps. Build a new template for a different drawing or document.
Tag each meaningful placement on its destination page. Here the repeated
logo is decorative. For a direct SVG draw, see the
[marking options](#tag-drawings-and-mark-decoration).

#### Size filtered SVG artwork

Check `report.rasterized` after import. If it contains `'filter'`, the
importer rendered a filtered subtree to pixels at the size requested by
`AddSVGObject`. A later `PlaceOn` scales those pixels. Enlarging a small
logo can therefore soften details even when its vector outlines stay sharp.

| Placement | How to preserve detail |
|---|---|
| Same artwork and size on many pages | Import once into a template at that size. |
| Several sizes with rasterized filters | Import directly at each target size or keep a separate template for each size. |
| Same size with finer filter detail | Increase `filterScale` at import. It defaults to 2 and accepts finite values greater than 0 and at most 8. |

For example, a filter covering a 100-point square produced a 200 × 200
bitmap at the default setting. Stretching that template to 200 points
kept the same bitmap. Importing directly at 200 points produced 400 × 400
pixels. [The comparison](docs/superpowers/notes/2026-12-18-authoring.md#svg-filter-resolution)
also checks the saved resources after deduplication.

### Combine Image Files

Pass `composeImages` a nonempty array of encoded PNG, JPEG, BMP, GIF
or TIFF files. GIF and TIFF contribute only their first frame. The
function uses the stored pixel axes, ignoring EXIF orientation and DPI.
It preserves order and repeats. Give it complete files, such as PNGs
from `page.ToImage()`. A raw `ToPixels().data` buffer lacks the image
header the decoder needs.

For a 600 × 400 image followed by a 200 × 800 image, the layout
determines how many pixels count against `maxCanvasPixels`.

| `mode` | Output | Pixels charged |
| --- | --- | ---: |
| `'horizontal'` | 800 × 800 PNG, top aligned, transparent below the first image | 640,000 |
| `'vertical'` | 600 × 1,200 PNG, left aligned, transparent to the right of the second image | 720,000 |
| `'tiff'` | Two RGBA frames at their original dimensions | 400,000 |

```ts
import { readFileSync, writeFileSync } from 'node:fs';
import { composeImages, LoadLimits } from '@asposefoss/pdf';

const scans = [readFileSync('front.jpg'), readFileSync('back.png')];
const limits = LoadLimits.defaults.with({ maxCanvasPixels: 20_000_000 });
writeFileSync('strip.png', composeImages(scans, { mode: 'vertical', limits }));
writeFileSync('scans.tif', composeImages(scans, { mode: 'tiff', limits }));
```

`maxFileBytes` bounds each encoded file and `maxImagePixels` bounds each
input frame. The library checks those limits and the combined canvas
before decoding pixels. An excessive pixel count raises `ResourceLimitError`.
An empty array raises `RangeError`.

To render PDF pages directly into one TIFF, use [`doc.ToTiff()`](#export-selected-pages-to-one-tiff).
For an example combining rendered pages into a PNG, see
[Edit one image placement](#edit-one-image-placement).

### Insert Images

Place one image with `AddImage`. The rectangle is `[x, y, width, height]`
in PDF user space, measured from its lower left. This example places a BMP
and the second frame of a TIFF on the same page.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

export function makeProof(bmp: Uint8Array, tiff: Uint8Array) {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.A4);
  page.AddImage(bmp, [40, 700, 120, 60], { opacity: 0.5 });
  page.AddImage(tiff, [40, 360, 480, 300], { page: 1 });
  return doc.Save();
}
```

Format detection uses the file signature. Override it with `format` when
needed. The zero-based `page` option defaults to 0. An out-of-range TIFF
frame or a nonzero index for another format raises `UnsupportedFeatureError`.
For one PDF page per frame, use [`AddImagePages`](#import-scans-at-their-recorded-size).

| Input | What the PDF stores |
|---|---|
| JPEG | The original DCT stream, including supported gray, RGB and CMYK files. Adobe-tagged CMYK uses `/Decode` for inversion. |
| PNG | Flate samples, indexed palettes and a soft mask for supported alpha or palette transparency. Includes 8-bit Adam7. |
| BMP | Packed 1/2/4/8-bit palettes stay indexed. RGB555, 16/32-bit bitfields, 24-bit BGR and 32-bit BGRX become RGB. Declared alpha becomes `/SMask`. Embedded JPEG and PNG payloads use their own paths. |
| TIFF | Classic TIFF in either byte order, strips or tiles. Supports 1/2/4/8-bit grayscale and palette, 8-bit RGB and CMYK, and 8-bit gray or RGB with alpha. Associated alpha is separated before writing `/SMask`. |

BMP accepts top-down and bottom-up uncompressed rows and bottom-up
RLE4 and RLE8. TIFF supports uncompressed blocks, PackBits, LZW, Deflate,
horizontal differencing, CCITT RLE, Group 3 and Group 4. For TIFF JPEG
compression 7, a single self-contained block without shared tables passes
through as JPEG. Supported multi-block or shared-table JPEG data is decoded
before embedding. Ordinary decoded BMP and TIFF samples use Flate.

### Generate Barcodes and QR Codes

Generate 1D (Code128, Code 39, EAN-13, UPC-A, EAN-8) and 2D (QR, PDF417, Data Matrix) barcodes and place them
on a page as crisp vector graphics (default) or a 1-bit `/ImageMask` stencil:

```ts
page.AddBarcode({ type: 'qr', data: 'https://example.com', ecc: 'M' }, [x, y, 120, 120]);
page.AddBarcode({ type: 'ean13', data: '5901234123457' }, [x, y, 160, 70]);   // check digit auto
page.AddBarcode({ type: 'code128', data: 'ABC-123' }, [x, y, 200, 60], { render: 'raster' });
page.AddBarcode({ type: 'code39', data: 'LOT-42' }, [x, y, 200, 60], { text: true });
page.AddBarcode({ type: 'pdf417', data: 'ID 1234567890123', ecLevel: 3 }, [x, y, 240, 80]);
page.AddBarcode({ type: 'datamatrix', data: 'LOT-42', shape: 'rectangle' }, [x, y, 120, 40]);
```

Use `render: 'vector' | 'raster'`, `color`, `quietZone`, `text` (human-readable
digits under 1D codes, on by default for EAN/UPC) and `layer` to control placement.
Both render modes accept [`tag`, `alt` or `artifact`](#tag-drawings-and-mark-decoration).
The built-in label is separate, unmarked page text. For a tagged label,
set `text: false` and draw the value with `page.AddText` and its own `tag`.

QR supports
all four ECC levels (`L`/`M`/`Q`/`H`) with automatic mode selection and version
sizing (1–40). PDF417 takes `ecLevel` (0–8, default by data length per ISO/IEC 15438
Annex E) and `columns` (1–30), and draws each row three modules tall; Data Matrix
takes `shape` (`square`, `rectangle`, `any`) and picks the smallest of its 30 ECC 200
sizes. Both are checked against ZXing, a decoder this library did not write. The
low-level generators (`makeCode128`, `makeCode39`, `makeEan13`, `makeUpcA`, `makeEan8`, `makeQr`,
`makePdf417`, `makeDataMatrix`) return a module model for custom placement.

Basic Code 39 accepts uppercase A–Z, digits, space and `- . $ / + %`.
It adds the start and stop characters and uses a 3:1 wide-to-narrow ratio.
[XFA Code 39](#render-linear-xfa-barcodes) also converts lowercase letters
to uppercase for encoding. For page placement, supply uppercase directly.
Code128 auto-selects code sets A/B/C, so the full ASCII range (0x00–0x7F),
including control characters used by GS1-128, encodes. Generation only — barcode
**recognition/decoding** is out of scope.

### Manage Optional-Content Layers

`doc.OptionalContent` enumerates and toggles existing layers; it also creates new
ones and tags authored content into them:

```ts
const oc = doc.OptionalContent;
const group = oc.AddLayer('Annotations');               // group heading
const notes = oc.AddLayer('Notes', { parent: group });  // nested, shows in the panel tree
const draft = oc.AddLayer('Draft', { visible: false }); // hidden in the default config

// Tag vector content into a layer
const g = doc.Pages[0].Graphics();
g.BeginLayer(notes).setFillColor([1, 0, 0]).rect(72, 72, 100, 40).fill().EndLayer();
g.apply();

// Tag a whole image or annotation into a layer
doc.Pages[0].AddImage(pngBytes, [0, 0, 200, 120], { layer: draft });
const stamp = doc.Pages[0].AddStamp({ rect: [10, 10, 60, 40], name: 'Approved' });
stamp.Layer = notes;
```

`AddLayer` appends the new group to `/OCProperties /OCGs` and the default config's
`/D /Order` (nested under `parent` when given); `visible: false` adds it to the
config's `/OFF`. `BeginLayer`/`EndLayer` emit `/OC /… BDC … EMC` and register the
group in the page's `/Resources /Properties`. Image and annotation membership is
set on the object's `/OC`. All of it round-trips through `Save()`.

#### Remove a layer and its content

Set `layer.Visible = false` to hide a layer in the default configuration
and keep its content available. To delete it, pass its handle from the
same document to `RemoveLayer`. If names repeat, select the intended
handle from `Layers`. `GetLayer(name)` returns the first exact match.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.A4);
const page = doc.Pages[0];
const layers = doc.OptionalContent;
const draft = layers.AddLayer('Draft');
const final = layers.AddLayer('Final');
const g = page.Graphics();
g.BeginLayer(draft).rect(72, 620, 120, 40).fill().EndLayer();
g.BeginLayer(final).rect(72, 700, 120, 40).fill().EndLayer();
g.apply();

layers.RemoveLayer(draft);
const saved = Document.Open(doc.Save({ compressed: true }));
console.log(saved.OptionalContent.Layers.map(layer => layer.Name)); // ['Final']
console.log(saved.Pages[0].GetPaths({ includeHidden: true }).length); // 1
```

In an imported PDF, an optional-content membership dictionary (`/OCMD`)
can refer to several layers. A reference in either the `/OCGs` member
list or a nested `/VE` visibility expression counts when removing matching
marked content and annotations. **A surviving membership dictionary does
not keep the deleted drawing.**

For example, deleting A from an indirect page property with
`/OCGs [A B]` and `/VE [/And A B]` leaves B in both places. An expression
like `[/Not A]` loses its only operand. When no membership remains, the
dictionary and its page `/Properties` mapping are removed. A direct page
property pointing to A is removed too. Reopen the result and check the
remaining artwork before distributing the file.

#### Export One Page Layer

Use `SaveLayer` to export the Notes drawing from that page, even when the
layer is hidden. The original document and its visibility settings stay intact.

```ts
const layerBytes = doc.Pages[0].SaveLayer(notes);
const singlePage = Document.Open(layerBytes);
```

The result is an unencrypted one-page PDF with the same page boxes and
rotation. In this example it contains the rectangle and omits the stamp
because annotations are separate from page content. Selection follows marked
content and image or Form XObject membership, including groups nested inside
the selection. A parent in the layer panel alone does not select its children.
An unused layer produces a blank page. Selection uses the layer object,
so two layers with the same name remain distinct. A removed layer or a
layer from a different document raises `TypeError`. The output can retain
shared rendering resources. Use redaction to remove sensitive information.

#### Configure Layer Usage

A layer can also state what it is *for* — and have that applied:

```ts
// Say it, and write the /AS entry that makes the statement bite
draft.SetUsage({ print: false, printSubtype: 'Watermark' });

// What would a print see? (reports; changes nothing)
for (const { layer, visible } of oc.Default.ResolveForEvent('Print')) {
  console.log(layer.Name, visible);   // 'Draft' false
}

// Make those states the configuration's own, then save a print copy
oc.Default.ApplyUsage('Print');       // -> [Layer 'Draft']
```

`ResolveForEvent('View' | 'Print' | 'Export', ctx?)` starts from the
configuration's `/ON`/`/OFF`/`BaseState` and lets each `/AS` usage application
dictionary whose `/Event` matches move the groups it names; a group no matching
entry names keeps its configured state, whatever its `/Usage` says — `/Usage`
alone is inert, which is why `SetUsage` writes both halves. Several categories,
and several entries, combine so that **any one saying OFF wins**. `/Zoom` and
`/Language` describe a viewer, so they stay silent unless `ctx` supplies a
magnification (`{ zoom: 2 }`) or a BCP 47 tag (`{ language: 'de-AT' }`);
language matching is RFC 4647 whole-subtag, so `de` covers `de-AT` and not
`den`. `/User` is read and written but never evaluated — it names a person or
organisation, and there is no viewer identity here. `ApplyUsage` returns only
the layers that moved and leaves the `/AS` entries in place; because it changes
the configuration's own state, every renderer, extractor and export honours the
result with no further call.

Once the right configuration is in `/D`, `FlattenLayers` collapses the document
to that one rendering and takes the vocabulary away:

```ts
oc.ApplyConfiguration(oc.GetConfig('Print')!);   // choose what to keep
const report = doc.FlattenLayers();
// { pagesChanged: 3, hiddenSections: 7, unwrappedSections: 12,
//   hiddenDraws: 1, removedXObjects: 1, hiddenAnnotations: 2, unresolved: 0 }
```

Every marked-content span the configuration hides is **deleted** from the
content stream it sits in — page content, form XObjects, tiling patterns, Type 3
glyph procedures, soft-mask groups and annotation appearance streams alike —
hidden XObject draws and hidden annotations go with them (a hidden XObject loses
its `/Resources` entry too, or its bytes would survive the save), every
surviving `/OC` wrapper and `/OC` key is removed, and `/OCProperties` is
deleted. What is left is an ordinary PDF with no layers to toggle that renders
exactly as the configuration rendered, and from which the hidden content cannot
be recovered — the difference from merely dropping `/OCProperties`, which leaves
every hidden group unconditionally *visible*. That is what makes
`ConvertToPdfA('1b')` honest, since ISO 19005-1 prohibits optional content and
the converter deletes `/OCProperties` on its own:

```ts
doc.FlattenLayers();          // keep only what was shown…
doc.ConvertToPdfA('1b');      // …then satisfy the part that bans layers
```

An `/OC` operand that is an inline dictionary — or a name no `/Properties` entry
claims — is left exactly as written rather than guessed at, so its content
survives and `report.unresolved` counts it. The flatten is one-way, and throws
`UnsupportedFeatureError` for a signed document.

### Extract Text

```ts
const doc = Document.Open(bytes);
console.log(doc.Pages[0].GetText());   // includes invisible OCR text on active layers
```

Use raw order to follow the sequence in which the PDF draws text. Use grid
output for fixed-format reports whose columns you want to read in a monospace font.
Grid spacing uses the median character advance across fragments. A large baseline
gap leaves a blank line. Grid positioning caps a fragment's target column at
4,096 to bound padding for text drawn far off the page.

```ts
const page = doc.Pages[0];
const raw = page.GetText({ mode: 'raw' });
const report = page.GetText({ mode: 'grid', limitToPageBounds: true });
const excerpt = page.GetText({ rectangle: [72, 100, 450, 200] });
```

The rectangle uses PDF page coordinates before the viewer applies page rotation.
A glyph is included when both ends
of its baseline advance lie inside. Set `limitToPageBounds` to clip to the
CropBox as well. With `actualText: true`, clipping away any glyph in a
replacement span omits the whole replacement.

To read paragraphs down each column, call `page.GetParagraphs()`. To join
paragraphs that appear to continue in the next column or on the next page,
use the document method. The paragraph's page number and box locate its first
segment. Its text and lines include all joined segments. Each continuation
identifies its own source page and box. Joining is heuristic and considers
font size, line width, indentation and sentence endings.

```ts
for (const paragraph of doc.GetParagraphs({ joinContinuations: true })) {
  console.log(paragraph.pageNumber, paragraph.text);
  for (const part of paragraph.continuations ?? []) {
    console.log(part.pageNumber, part.quad);
  }
}
```

Simple fonts use `/ToUnicode` and font encodings such as WinAnsi,
MacRoman, Standard and PDFDoc with `/Differences`. Composite fonts use
[encoding CMaps and character collections](#read-cjk-text-and-vertical-columns).
Spacing and line breaks are inferred from glyph positions and advances.
A page containing only a scanned image returns `""` without a text layer.

`GetTextFragments()` returns `EditableTextFragment[]` in content order.
Each fragment groups consecutive glyphs sharing a font, size and baseline
or vertical column. Its `quad` is a page-space box `[x0, y0, x1, y1]`.
`fontName` comes from `/BaseFont` when present.

```ts
for (const f of doc.Pages[0].GetTextFragments()) {
  console.log(f.text, f.fontSize, f.fontName, f.quad);
}
```

For a horizontal label, [compare the saved width with `MeasureText`](#check-standard-14-text-widths).

To edit one occurrence, keep the fragment returned for that occurrence. For
example, this moves the second label 12 points to the right, even when the
first label has identical text.

```ts
const labels = page.GetTextFragments().filter(f => f.text === 'Total');
labels[1]?.MoveBy(12, 0);
const amount = page.GetTextFragments().find(f => f.text === '19.50');
amount?.ReplaceText('21.00');
page.GetParagraphs()[0]?.Align('center');
```

`Restyle(style)` accepts the same style fields as `page.RestyleText()`.
Each edit takes effect immediately. Read again after editing to get current
positions and handles. A stale handle throws `RangeError`. A fragment edit
requires a contiguous range in one text-show string. An edit involving
vertical, unmapped or clipping glyphs, or a Form occurrence requiring new
font or paint resources, throws `UnsupportedFeatureError`.

`Align` keeps the original paragraph bounds and line breaks. It accepts
`left`, `center`, `right`, `justify` (keeps the last line left aligned), and
`fullJustify` (also spreads the last line's word gaps). Alignment requires
horizontal lines from one content stream and drawing. A paragraph joined
across columns or pages has several bounds and cannot be aligned as a unit.

Fragments are emitted in content order; a new fragment begins when the font,
size, or baseline changes, or a wide horizontal gap opens. Image-only pages
return `[]`.

`GetStructuredText()` goes one step further, assembling those fragments into a
`TextBlock[]` tree — fragments grouped into lines by baseline, lines grouped into
paragraph-like blocks by vertical gap and left-edge alignment, ordered
top-to-bottom. Each block and line carries its joined `text` and page-space
`quad`:

```ts
for (const block of doc.Pages[0].GetStructuredText()) {
  console.log(block.quad, block.text);
  for (const line of block.lines) console.log(' ', line.text);
}
```

#### Check Standard-14 text widths

To check how much space a horizontal label needs, compare the advance
returned by `MeasureText` with the width of the same fragment after saving.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const page = doc.Pages[0];
const label = 'Also available';
const width = page.MeasureText(label, 9, 'Helvetica');
page.AddText(label, 50, 500, { font: 'Helvetica', fontSize: 9 });

const saved = Document.Open(doc.Save());
const [run] = saved.Pages[0].GetTextFragments();
const [x0, , x1] = run.quad;
console.log(width.toFixed(3), (x1 - x0).toFixed(3)); // 55.521 55.521
saved.Close();
doc.Close();
```

A simple Standard-14 font can omit its PDF `/Widths` array. In that case
the reader tries an embedded font program first, then the Adobe Font
Metrics (AFM) for the face. The interpreter uses these advances for
fragment positions, raster rendering and SVG. Explicit PDF widths take
precedence. This example uses one horizontal run at normal scale with
no extra spacing. For rotated text, the width of its page-space box also
depends on the angle.

#### Read emphasis and script position

`GetTextFragments()` reports optional `bold` and `italic` flags from
the font. A smaller run raised or lowered relative to the surrounding
line can also have `script: 'super'` or `script: 'sub'`. Ordinary text
omits the corresponding properties. For a line from `GetStructuredText()`,
use `line.text.slice(style.start, style.end)` with each entry in
`line.styles ?? []`. Styled lines include plain ranges too. Spaces added
during assembly count towards offsets and belong to no range.

```ts
import { Document } from '@asposefoss/pdf';

export function extractFormula() {
  const doc = Document.New();
  try {
    const { page } = doc.AddPage();
    page.AddText('H', 50, 200, { fontSize: 10 });
    page.AddText('2', 57, 197, { fontSize: 6 });
    page.AddText('O', 61, 200, { fontSize: 10 });
    const runs = page.GetTextFragments().map(f => [f.text, f.script]);
    doc.AutoTag();
    return { runs, html: doc.ToHtml({ fragment: true }), markdown: doc.ToMarkdown() };
  } finally {
    doc.Close();
  }
}
```

Only `2` has `script: 'sub'`. Each `AddText` writes a separate stream.
`AutoTag` accounts for all three when marking the page. The shared export
model derives script position across the page, so a marker in its own
tag still has neighbouring text for comparison.

| Output | Bold and italic | Lowered and raised text |
|---|---|---|
| [Semantic HTML](#export-pdf-to-html) | `<b>` and `<i>` | `<sub>` and `<sup>` |
| [Markdown](#export-pdf-to-markdown) | `**bold**`, `*italic*` or `***both***` | Raw `<sub>` and `<sup>` tags |
| Flow DOCX | `w:b` and `w:i` | `w:vertAlign` with `subscript` or `superscript` |

Both text exports in the example contain `H<sub>2</sub>O`. Headings
that are uniformly bold need no extra bold markup. A Markdown
reader that ignores raw HTML can lose the formatting. For fill colour,
inspect `GlyphEvent.color` with `visitContent` or a [search hit](#search-text).
Values are RGB bytes. An absent value means black. One fragment can span
a colour change.

### Read CJK Text and Vertical Columns

Open a Chinese, Japanese or Korean PDF with `Document.Open`. The encoding
tables ship with the library. You can read and search a page without
installing fonts or specifying its source encoding.

```ts
import { Document } from '@asposefoss/pdf';

function inspectCjk(input: Uint8Array, query: string) {
  const page = Document.Open(input).Pages[0];
  if (!page) return undefined;
  return {
    reading: page.GetText(),
    raw: page.GetText({ mode: 'raw' }),
    verticalRuns: page.GetTextFragments().filter(f => f.vertical).map(f => ({
      text: f.text, box: f.quad, font: f.fontName,
    })),
    matches: page.Search(query).map(match => ({
      text: match.text, boxes: match.quads,
      glyphs: match.hits.map(g => ({
        code: g.code, bytes: g.byteLen, cid: g.cid, writingMode: g.font.wmode,
      })),
    })),
  };
}
```

For example, the Japanese encoding `90ms-RKSJ-H` can store `あ` as
the two bytes `82 A0`. The search hit reports `code: 0x82a0` and `cid: 843`.
Another PDF using `UniJIS-UCS2-H` can store `30 42` for the same character
and select the same CID. A CID identifies a glyph within a particular
collection. Its numeric value alone has no universal Unicode meaning.

#### Follow a character from bytes to text

1. The Type 0 font's `/Encoding` CMap divides the string into codes and
   maps each code to a character identifier (CID). One string can mix
   one- through four-byte codes. The library follows `usecmap` parents for
   code lengths and mappings. An embedded stream's `/UseCMap` entry takes
   precedence over a parent named inside the program.
2. For extraction, a `/ToUnicode` entry for the original code wins. If that
   entry is missing, the descendant font's `/CIDSystemInfo` identifies the
   collection. When the descendant supplies no usable ordering, the CMap's
   ordering can supply it. Built-in Unicode tables cover Adobe-Japan1,
   Adobe-GB1, Adobe-CNS1, Adobe-Korea1 and Adobe-KR.
3. For drawing, the CID selects the glyph through the font's `/CIDToGIDMap`,
   a CID-keyed CFF charset or an identity mapping. A horizontal advance
   comes from `/W`, then an explicit `/DW`. With neither, a usable embedded
   advance takes precedence over the default of 1000 glyph units.

The library also bundles Identity and legacy Japan2 CMaps. These two
orderings have no Unicode fallback table. `Identity-H` and `Identity-V`
equate codes with CIDs. An Identity encoding can still yield text through
`/ToUnicode` or a descendant that names a supported collection. An unknown
encoding name falls back to Identity, using the vertical form for a `-V`
suffix. A glyph without a Unicode mapping can still draw and advance while
contributing no characters to the extracted string.

#### Compare reading order and appearance

Vertical fonts (`/WMode 1`) use `/W2` and `/DW2` for glyph placement and
advance. In reading mode, `GetText()` reads down each column, starting with
the rightmost column. On mixed pages it lays out vertical text before
horizontal text. For example, if the PDF draws `ああ` on the left before
`いい` on the right, reading order is `いい\nああ`. Use `mode: 'raw'` to
follow the drawing sequence. A fragment's `vertical: true` describes the
font's writing mode. Rotating a horizontal page does not set this flag.

| What you see | What to check |
| --- | --- |
| Correct text but boxes in `ToImage()` | The CMaps supply character mappings. For missing outlines, register a directory containing a suitable face with `doc.RegisterRenderFontFolder(dir)` before rendering. |
| Visible glyphs but missing characters in `GetText()` | Check `/ToUnicode` and the collection. Try `actualText: true` if the PDF supplies marked-content replacements. For an image-only page, use [OCR](#recognize-text-on-scanned-pages). |
| Vertical columns need to keep their positions | `page.ToSvg()` positions each vertical glyph in a `tspan`. [`page.ToHtml({ mode: 'fixed' })`](#choose-an-html-backdrop) uses a positioned span per glyph. Both outputs depend on the displayed face. |
| A search succeeds but replacement fails | [Text replacement](#replace-text) can re-encode composite text in its original font only under `Identity-H` or `Identity-V` and with suitable character mappings. |

### Inspect Legacy Fonts and Calculator Functions

If an older PDF shows blank letters, overlapping text or a solid colour
where you expect a gradient, compare the font inventory, text positions
and a PNG of the same page. This example inspects the first page.
`usedOn` contains one-based page numbers.

```ts
import { Document } from '@asposefoss/pdf';

function inspectLegacy(input: Uint8Array) {
  const doc = Document.Open(input);
  const page = doc.Pages[0];
  if (!page) return undefined;
  return {
    fonts: doc.Fonts.filter(f => f.usedOn.includes(1)).map(f => ({
      name: f.name, subtype: f.subtype, embedded: f.embedded, program: f.program,
    })),
    runs: page.GetTextFragments().map(f => ({ text: f.text, box: f.quad })),
    png: page.ToImage(),
  };
}
```

**Blank or unexpected glyphs.** Check `program` alongside `subtype`.
A PDF can declare a `Type1` font without embedding its outlines.

| `program` | Where the page gets its glyphs |
| --- | --- |
| `Type3` | The font carries PDF drawing instructions in `/CharProcs`. It counts as embedded even if it has no name. |
| `Type1` | The descriptor carries a Type 1 program in `/FontFile`. The reader decrypts `eexec` and interprets the named charstrings and subroutines. |
| `Type1C` | The descriptor carries compact CFF data in `/FontFile3`. |

For Type 3, the encoded byte selects a glyph name through the font's
encoding, including `/Differences`. The renderer runs the matching
procedure under `/FontMatrix`. It uses the font's `/Resources` when
present and otherwise uses the resources of the stream showing the text.
A missing procedure leaves a blank even if the character has a width.
A glyph can also paint correctly without a usable Unicode mapping.

**Overlapping characters.** The renderer and text extractor use the
same horizontal advances. For a Type 3 glyph with width 100, a horizontal
matrix scale of 0.01 and font size 50, the next origin is 50 units away
at normal spacing and scale. The full matrix transforms the drawing.

For a simple font with a `/Widths` array, each numeric entry wins.
For a gap, the reader uses an explicit `/MissingWidth` (including zero),
then the embedded program's advance, then zero. Without the array, it
tries the program first, then Standard-14 metrics or an estimate.
Program advances can come from Type 1 or CFF charstrings or an sfnt
`hmtx` table. [Composite fonts](#read-cjk-text-and-vertical-columns)
use CID widths.

For a simple font with an embedded `/Type1C` program, the reader
resolves glyph names against the CFF charset, including ISOAdobe,
Expert and ExpertSubset. For example, `/Differences [65 /dollaroldstyle]`
selects glyph 4 in Expert and glyph 2 in ExpertSubset. The PDF encoding
selects the name, and the charset determines which outline to draw.
The predefined `/charset` values are 0 (ISOAdobe, also the default),
1 (Expert) and 2 (ExpertSubset). When a character draws the wrong
shape, check the PDF encoding and the embedded charset separately.
For a subset, compare the rendered glyph before and after saving.
CID-keyed CFF fonts use their CID mapping.

**Flat gradients or wrong spot colours.** A shading or a `Separation`
or `DeviceN` tint transform can use a `/FunctionType 4` calculator.
For example, `{ dup 0 exch 1 exch sub }` maps a single input `t` to
RGB `(t, 0, 1 − t)`. With unit ranges, compare blue at 0, purple at
0.5 and red at 1. The evaluator clips inputs to `/Domain` and each
output to its `/Range` pair. An unreadable program uses the midpoint
of each output range. An evaluation fault uses those midpoints for
that input. A PDF calculator is separate from `/ShadingType 4` mesh
geometry and from opening a PostScript file.

### Recover Unmapped Text from Glyph Outlines

Some symbolic TrueType subsets display legible text but use arbitrary byte
codes. If you have the original face, supply its bytes and the characters
that might occur in the document. Include spaces, punctuation and digits
when relevant.

```ts
import { readFileSync } from 'node:fs';
import { Document, type GlyphRecoveryOptions } from '@asposefoss/pdf';

const doc = Document.OpenFile('unmapped.pdf');
const glyphRecovery: GlyphRecoveryOptions = {
  references: [{
    bytes: readFileSync('reference.ttf'),
    characters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzé0123456789 .,',
  }],
  onDecision({ fontName, code, status, candidates }) {
    console.log(fontName, code, status, candidates);
  },
};
const page = doc.Pages[0];
const text = page.GetText({ glyphRecovery });
for (const match of page.Search('Café', { glyphRecovery })) {
  console.log(match.quads, match.hits.some(g => g.inferred));
}
doc.Close();
```

Use the expected alphabet for each face. For example, Hebrew and Russian
letters can be supplied in `characters`. If both Latin A and Cyrillic А match
the same outline, the result is `ambiguous` and contributes no character.
A unique match is still an inference. Omitting a plausible candidate can
make an ambiguous glyph look unique.

**When recovery runs.** The selected text must include a mapped code
below 32 for that font. Printable-only selections keep their normal
decoding. The source must be a simple symbolic TrueType font with an
embedded `/FontFile2`, symbol or Macintosh byte mappings and no glyph
names. Conflicting glyph IDs, a Unicode cmap, an explicit `/Encoding`
or even a partial `/ToUnicode` exclude the font. With `actualText: true`,
marked replacement spans take precedence.

| `onDecision` status | Result for that code |
| --- | --- |
| `inferred` | One distinct candidate contributes text. Search hits keep their original code and position and carry `inferred: true`. |
| `ambiguous` | Several characters match. Inspect `candidates` for lookalikes. |
| `unmatched` | No reference outline matches. Check the face and alphabet. |
| `limit` | The remaining comparison budget cannot cover the full candidate set. Partial matches are discarded. |

Only `inferred` contributes a character. The callback runs once per
distinct mapped code in each eligible font per read. `GetText` and
`Search` each start a new budget of `maxComparisons` (default 65,536).
Repeated glyph IDs in the same font reuse their result. Recovery leaves
the PDF unchanged. Text replacement and redaction do not use these guesses.

If the shape itself is wrong, check [TrueType outline assembly](#truetype-outline-assembly)
before changing the reference alphabet.

### Export Word and Search Records

```ts
const words = doc.ExportTextRecords();
const matches = doc.ExportTextRecords({ find: /revenue/iu, pages: '2-5', contextChars: 24 });
const csv = doc.ExportTextRecordsCsv({ find: /revenue/iu, pages: '2-5', contextChars: 24 });
const json = JSON.stringify(matches);
```

Omit `find` to enumerate Unicode word segments. A string or RegExp returns
matches in reading order on each selected page. The JSON-ready version 1
result includes the assembled text of each selected page. Record offsets
`[start, end)` are UTF-16 indices into that page's text, so
`text.slice(start, end)` returns the matched word or phrase. Page numbers
are 1-based physical source numbers. Selection preserves those numbers.

`before` and `after` contain up to `contextChars` Unicode code points each
(32 by default). Set `actualText: true` to index the PDF's marked-content
replacements. The `quads` field has one rectangle per contributing line
in the PDF's original page coordinates, including on rotated pages.
An optional `region` includes glyphs by the centroids of those page-space bounds.
Use the `u` or `v` flag when a regex should match complete Unicode code points.

The CSV method writes the same records with CRLF row endings, quoted text
fields, and `quads` as a JSON array inside one CSV field.

### Export Content in Reading Order

```ts
const records = doc.ExportReadingOrder({ includeAssets: true });
const json = JSON.stringify(records);
```

The version 1 result has a `blocks` array of heading, paragraph, list, table,
and figure records. The `source` field identifies tagged or inferred structure.
Tagged blocks follow the document's structure tree. Inferred blocks follow
displayed page positions, top to bottom and then left to right. Lists preserve
nested blocks, tables preserve cells and spans, and figures carry alt text
and tagged captions. Tagged figures within a table are attached to their cells.

Each `locations` entry contains a 1-based page number and a `bbox` in original
PDF page coordinates `[x0, y0, x1, y1]`. A single tagged block can have locations
on several pages. A known page with unavailable bounds has a null box.

`includeAssets: true` adds deduplicated base64 image files to `assets`. Figures
reference them by `assetIds`. The exporter uses embedded images when available
and can crop the rendered page for image-less figures with a visible extent.

### Infer and review reading order

Use `AutoTag` on an untagged PDF when you want to add structure to the
file. To inspect an existing tree, start with `GetStructTree()` or
[export logical XML](#export-tagged-pdf-structure-as-xml) directly.

```ts
import { Document } from '@asposefoss/pdf';

export function tagReport(bytes: Uint8Array) {
  const doc = Document.Open(bytes);
  try {
    const report = doc.AutoTag({ lang: 'en', title: 'Survey results' });
    const tree = doc.GetStructTree()!;
    const roles = tree.Children.map(element => element.Type);
    return { report, roles, text: tree.GetText(), pdf: doc.Save() };
  } finally {
    doc.Close();
  }
}
```

Compare `roles` and `text` with the pages before publishing `pdf`. For
example, four entries together count as `report.tocs === 1`. Inspect
the `TOC` element's `Children` to see the four `TOCI` items.

| What to check | How `AutoTag` decides |
|---|---|
| Figures (`figures`) | Supply `alt(image)` for meaningful images. If you omit the callback or it returns `undefined`, the image becomes an artifact. [Check the result in HTML](#keep-figures-and-descriptions-together-in-html). |
| Tables (`tables`) | The [ruled grid detector](#distinguish-ruled-tables-from-cards) leaves an undivided card out of the table count. Aligned text can also form a table. Set `tables: false` to skip detection. |
| Contents (`tocs`) | At least two nearby titles have dot leaders or an ellipsis and aligned decimal or Roman page numbers. In PDF 2.0, `TOCI.References` can point to a unique matching heading on the physical page given by a decimal number. Roman numerals and ambiguous matches stay unlinked. |
| Footnotes (`notes`) | Look for smaller, labelled text below the body in the bottom quarter of an upright page. Wrapped lines can share one `Note`. In PDF 2.0 look for `FENote` with `NoteType=Footnote`. Recurring footers can be excluded from note detection even with `furniture` off. |
| Display formulas (`formulas`) | A centred equation, a line using a math font or a stacked calculation with a short rule can form a `Formula`. Check its `LayoutAttributes.bbox` and `ActualText` transcription, especially raised and lowered indices. A math symbol in prose alone is insufficient. |

If `doc.IsTagged` is true, `AutoTag` throws `UnsupportedFeatureError` unless you pass `force: true`. A forced
pass reuses the tree and can add tags for uncovered content. The counts
describe that pass. They do not measure accessibility conformance.

### Check tables across page breaks

By default `AutoTag` considers the last layout item on one upright page
and the first on the next. The first table must reach the bottom third
and the next must start in the top third. Matching needs aligned columns
and either a repeated header or consistent numeric columns under text
labels. For a borderless table with repeated headings, the printed label
positions can establish alignment. Intervening prose or a blank page
breaks the chain.

A match adds rows to the same `Table`. Each cell still refers to content
on its own page. A repeated header stays visible and counts as one
artifact. If an annotation overlaps it, the header stays in the tree so
its text remains available, for example as a link label. A continuation
starting with data keeps the first row as data.

| Goal | Call | Result |
|---|---|---|
| Tag each detected table separately | `doc.AutoTag({ stitch: false })` | Separate `Table` elements in the saved PDF. `tables: false` disables detection altogether. |
| Read logical tables | `doc.GetTables()` | Adjacent slices with the same structure owner can join even when text widths differ. Different tagged tables remain separate. For a joined result, `pageSpans` lists zero-based page indexes and page-local rectangles. |
| Inspect per-page rows | `doc.GetTables({ stitch: false })` | The tree stays intact. A header already tagged as an artifact stays out. Add `structure: 'off'` to compare the printed grids. |

For a header and two rows on page 1 followed by the same header and one
more row on page 2, expect `report.tables === 1` and four logical rows.
[Excel table export](#select-pages-and-logical-tables) also uses the
structure owner when joining tagged rows.

### Export Tagged PDF Structure as XML

`ToXml()` reads the existing structure without editing the PDF. Check
`doc.GetStructTree()` for the tree itself. `doc.IsTagged` reports the
catalog flag separately. A missing tree raises `UnsupportedFeatureError`.
An empty tree produces an empty `<StructTreeRoot>`.

```ts
import { writeFileSync } from 'node:fs';
import { Document } from '@asposefoss/pdf';

const doc = Document.OpenFile('tagged.pdf');
try {
  writeFileSync('structure.xml', doc.ToXml(), 'utf8');
} finally {
  doc.Close();
}
```

Under `<StructTreeRoot>` each tag uses the authored PDF role, including
custom roles. Nested tables stay inside their cells. For example, the
joined table above has one `<Table>` with four `<TR>` elements and a
header cell such as `<TH O="Table" Scope="Column">Item</TH>`.

Text comes from marked page and Form XObject content in structure order.
Adjacent marks concatenate without added spaces. A `<Link>` stays between
the surrounding text runs even if the page painted them in another order.
The XML includes the link label but omits the annotation target. For a
formula, read `element.ActualText` separately to get the transcription.

Use `doc.ExportXml()` for form values, `doc.SaveXml()` for a retained
generator layout and [bookmark XML](#choose-a-bookmark-format) for
navigation. These formats have different readers.

### Extract Vector Paths

```ts
const doc = Document.Open(bytes);
for (const p of doc.Pages[0].GetPaths()) {
  console.log(p.fill?.rgb, p.fill?.space, p.fillRule, p.bbox);
  for (const sp of p.subpaths)
    for (const seg of sp.segments) console.log(seg.op, seg);
}
```

Each `PagePath` describes one paint operation. Geometry is kept **raw**, in the
local user space of the content stream that drew it, alongside the `ctm` that
maps that space to device (page) coordinates — multiply a point by `ctm` (or read
the precomputed device-space `bbox`) to place it on the page. Segments are
uniform: `{op:'move'|'line', pt}` or `{op:'cubic', c1, c2, pt}` (a `re` rectangle
becomes a closed move+3×line subpath; `v`/`y` become full cubics). `fill` and
`stroke` are each `{rgb, space}` or `null` — `rgb` is resolved sRGB (0–255)
through the page's colorspaces (Device\*, ICCBased, Indexed, Separation, DeviceN,
Lab), and `space` names the family. `fillRule` is `'nonzero'`/`'evenodd'`,
`lineWidth` is in device units (0 when not stroked), and `clip` flags a path used
as a clip (`W`/`W*`). `mcid` and `artifact` reflect the marked-content scope.

`PagePath.Addr` gives the inclusive `start` and `end` operator addresses,
which can span multiple page content streams. `addr` is the paint or end-path
address, also available as `Addr.end`. For a path inside a Form XObject, the
end address names its resource chain and `Addr.invocations` lists the enclosing
`Do` operators in page-to-form order. Repeated draws of the same form have
distinct invocation addresses. Call `GetPaths()` again after editing the
source content to get current addresses.

### Edit Vector Paths

```ts
const page = doc.Pages[0];
const filled = page.GetPaths().find((path) => path.fill);
filled?.Recolor({ fill: [0.2, 0.4, 0.8] });
```

`path.Recolor({ fill, stroke })` accepts one or both painted channels as
DeviceRGB components from 0 to 1. `path.Transform([a, b, c, d, e, f])` changes
the geometry in its drawing stream's local coordinates, keeping the stroke
width. For a clipping path it changes the clip geometry too. `path.Remove()`
removes the paint and keeps a clip that shares the painted path. For a path
that only clips, it removes the clip.

`GetPaths()` returns `EditablePagePath` handles with these methods and the
`PagePath` snapshot fields. The methods edit the page while the fields describe
the original draw. Call `GetPaths()` again before another edit. A stale handle
throws `RangeError`. After recoloring a path that also clips, the returned
painted path is followed by a clip-only path. Edit that clip-only path to change
the clipping applied to subsequent artwork.
Repeated Form draws are edited individually. A malformed path or an edit
requiring a Form copy with structure-parent entries throws `UnsupportedFeatureError`.

Shadings/gradients are not evaluated (reported as `space:'Pattern'`); dash, cap,
and join are out of scope.

### Export Selected Paths to SVG

```ts
const page = doc.Pages[0];
const selected = page.GetPaths().filter((path) => path.stroke);
const svg = page.PathsToSvg(selected);
```

`PathsToSvg()` returns one standalone SVG with the page's rotated CropBox
viewport. It draws the supplied snapshots in array order, using their geometry,
RGB colors, fill rule, and page-space stroke width. A snapshot can still be
exported after editing its source. An empty selection produces an empty SVG
with the same viewport.

The export skips clip-only paths. For full-page clipping, patterns,
transparency, and stroke styles such as dashes, use `page.ToSvg()`.

### Choose a page layout edit

After a [merge](#split-and-merge-documents), preview the operation that
matches the layout. The three compaction methods recheck the current
content when called. Run the next preview after applying each edit.

| Goal | Preview | Apply | What changes |
|---|---|---|---|
| [Close gaps](#preview-and-close-gaps-on-a-page) | `page.AnalyzeGaps(options)` | `page.CompactGaps(options)` | Selected body blocks move up on the same page. |
| [Join two pages](#compact-two-adjacent-pages) | `doc.AnalyzePagePair(n)` | `doc.CompactPagePair(n)` | Page `n + 1` disappears only if it fits in full. |
| [Stack columns](#stack-columns-on-a-page) | `page.AnalyzeColumns()` | `page.StackColumns()` | Intact lines and supported highlights move on the same page. |
| [Cut horizontal bands](#slice-pages-at-unequal-heights) | `doc.PreviewPageSlices(cuts)` | `doc.SlicePages(cuts)` | The result is a separate document. |

For two sparse pages with simple columns, stack each eligible page first,
then preview the pair using its new geometry. A successful stack can still
leave a pair ineligible, for example when it has highlight annotations.
To keep pagination intact and change only how pages are indexed in the
file, [balance the output tree](#balance-the-page-tree-on-save).

### Preview and Close Gaps on a Page

`AnalyzeGaps()` previews changes to a simple single-column text page. Each move
gives the block's original and proposed bounds in PDF coordinates, the gap
above it, the whitespace removed there, and the block's cumulative upward shift.
Bounds use nonblank glyph advances and font heights. Blank rows do not count
as evidence of normal spacing.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const page = doc.Pages[0];
page.AddText('Header', 70, 755);
const baselines = [650, 632, 614, 520, 502, 484, 390, 372];
baselines.forEach((y, i) => page.AddText('Line ' + (i + 1), 70, y, { fontSize: 12 }));
page.AddText('Footer', 70, 32);

const preview = page.AnalyzeGaps();
console.log(preview.moves.map(m => [m.removed, m.shift])); // [[76, 76], [76, 152]]
if (preview.moves.length) page.CompactGaps();
const saved = Document.Open(doc.Save());
console.log(saved.Pages[0].AnalyzeGaps().moves.length); // 0
```

Here each excess gap contributes 76 units. The last block moves up by
152 because the first gap also closed. A `fixed-content` entry in
`skipped` identifies stationary content such as the header or footer.
Check `moves.length` for eligibility. A `fixed-obstacle` in the path of a
moving block clears the proposed moves for the whole page.

The target is the median of a recurring set of vertical gaps between body
lines. At least two gaps must agree within one point and form a strict
majority. A gap closes only when its excess is greater than both the normal
gap and the following line's height. Applying the change measures the live
page again. The top and bottom tenth of the CropBox and marked artifacts stay
fixed. Pass `{ body: [left, bottom, right, top] }` to both calls to set different
body margins. A page with ambiguous spacing, complex drawing operations,
columns, annotations, or a destination tied to a vertical position is skipped.

### Compact Two Adjacent Pages

After merging documents, select the first page of a pair by its one-based
number. The preview measures whether the entire next page's text fits below
the first page's last line with six points of separation. Both pages must
have matching unrotated page boxes and a single column of horizontal text
inside the middle 80% of the CropBox height.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const first = Document.New(PageFormat.Letter);
const second = Document.New(PageFormat.Letter);
first.Pages[0].AddText('First', 70, 650, { fontSize: 12 });
second.Pages[0].AddText('Second', 70, 550, { fontSize: 12 });
const doc = Document.Merge(first, second);
doc.Pages[1].AddLink({
  rect: [70, 550, 108, 562], action: { type: 'uri', uri: 'https://example.org/' },
});
const preview = doc.AnalyzePagePair(1);
if (preview.skipped) {
  console.log(preview.skipped);
} else {
  const report = doc.CompactPagePair(1);
  console.log(report.firstPage, report.secondPage, report.shiftY); // 1 2 82
  const saved = Document.Open(doc.Save());
  console.log(saved.Pages.length, saved.Pages[0].Annotations[0].Rect); // 1 [70, 632, 108, 644]
}
```

Both reports use the original 1-based page numbers. Selecting a page
without a successor throws `RangeError`. Test `skipped` for a refusal.
The signed translation `shiftY` can be positive, negative or zero.

Applying measures the live pair again. On success, the second page is removed
and later page numbers shift down by one. Text retains its fonts and reading
order. Text notes and URI or local links can move when their hit areas fit.
Notes or links with custom appearance streams, popups, or unsupported actions
cause a skip. Local link, bookmark and named-destination views follow the
moved text. A skip leaves both pages intact.

| Skip reason | Meaning |
|---|---|
| `insufficient-space` | Only part of the second page would fit. |
| `page-chrome` | A page has a marked artifact or text outside the body. |
| `complex-layout` | Page geometry, text direction, or columns prevent a single vertical translation. |
| `complex-content` | The content includes unsupported drawing, fonts, or unreadable text. |
| `tagged-geometry` | The document or page has a structure tree or structure parent. |
| `page-features` | Page labels, forms, print ranges, distinct print boxes, or other page features prevent safe removal. |
| `annotations` | An annotation, its action, ownership, or hit area cannot be preserved. |
| `destination` | A local target or view is unusable, or an opaque action may depend on page numbers. |

### Stack Columns on a Page

`page.AnalyzeColumns()` previews a stack of two or three left-to-right columns.
Each entry reports the line count and horizontal and vertical translations in
PDF user units. The first column stays in place. Subsequent columns align to
its left edge, in reading order, with their original line breaks.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const page = doc.Pages[0];
for (let row = 0; row < 4; row++) {
  const y = 660 - 18 * row;
  page.AddText('Alpha line ' + (row + 1), 60, y, { fontSize: 12 });
  page.AddText('Bravo line ' + (row + 1), 240, y, { fontSize: 12 });
}
const preview = page.AnalyzeColumns();
if (preview.skipped) {
  console.log(preview.skipped);
} else {
  console.log(preview.columns.map(c => [c.lines, c.dx, c.dy])); // [[4, 0, 0], [4, -180, -72]]
  page.StackColumns();
  const saved = Document.Open(doc.Save());
  console.log(saved.Pages[0].GetTextFragments()[4].text); // Bravo line 1
}
```

The page body uses the full CropBox width and its middle 80% by height.
Applying rechecks the live page. A highlight that belongs to a single column
moves with its marked lines. The saved PDF stores the text in column order
even when the source drew one line from each column in turn.

Use this operation on pages intended to read down each column. An unruled
text table can have the same geometry as prose columns. Repeated numeric
values aligned with row labels are a reason to skip.
A refusal returns an empty `columns` array and a `skipped` reason.
Examples include `ambiguous-columns` for uncertain grouping,
`insufficient-space` when the stack would overflow and `annotations` when
a highlight cannot move with one column. Rotated pages, tagged geometry
and content with operands split across stream boundaries are also skipped.

### Search Text

Choose a search method by where the PDF stores the words. A free-text
annotation can contain the same words in its appearance and its stored
body, so the two annotation searches can return overlapping results.

| Method | Text searched | Result per match |
|---|---|---|
| `page.Search(find, opts?)` | Page content, including Form XObjects | `text`, one `quads` entry per line and the contributing glyph `hits` |
| `page.SearchAnnotations(find, opts?)` | Each visible annotation's normal appearance (`/AP`), including painted field values | `annot`, `text` and per-line `quads` |
| `page.SearchAnnotationText(find)` | Stored entries on every annotation, including hidden ones | `annot`, `key`, the full searched `value` and matched `text` |

All three accept a literal string or a regular expression. A regular
expression finds every occurrence even without the `g` flag.

#### Scope a search to a rectangle

```ts
import { Document, type Rect } from '@asposefoss/pdf';

export function findReviews(bytes: Uint8Array) {
  const doc = Document.Open(bytes);
  try {
    const page = doc.Pages[0];
    if (!page) return undefined;
    const region: Rect = [40, 650, 400, 760];
    const opts = { region, ignoreCase: true, wholeWord: true };
    return {
      pageBoxes: page.Search('review', opts).flatMap(m => m.quads),
      appearanceBoxes: page.SearchAnnotations('review', opts).flatMap(m => m.quads),
      entries: page.SearchAnnotationText(/review/i).map(m => ({
        subtype: m.annot.Subtype, key: m.key, value: m.value, match: m.text,
      })),
    };
  } finally {
    doc.Close();
  }
}
```

`region` and the returned boxes use `[x0, y0, x1, y1]` in PDF page space.
Both positioned searches keep glyphs whose box centres lie inside or on
the edges. Filtering happens **before** word and line assembly. A word
cut by the boundary may no longer match. [`GetText({ rectangle })`](#extract-text)
uses the two ends of the baseline advance instead.

- A page match can span inferred spaces and line breaks. `includeHidden: true`
  includes switched-off layers. `ReplaceText`, `RedactText` and `MarkRedactText`
  use the same region rule and include hidden layers by default.
- `ignoreCase` and `wholeWord` apply to both positioned searches. Letters,
  digits, combining marks and underscores count as word characters.
  [`actualText`](#accessibility-text-and-repeated-forms) and
  [`glyphRecovery`](#recover-unmapped-text-from-glyph-outlines) apply to
  page content only.
- Appearance search reads each annotation separately in `/Annots` order.
  It skips Hidden, NoView, popup and switched-off annotations. A query
  cannot cross between two appearances. Appearance matches have no editable
  glyph hits. Passing their boxes to [`Redact`](#redact-content) can remove
  whole intersecting annotations and other content underneath.

#### Search stored annotation text

`SearchAnnotationText` takes no options or region. It searches each
annotation's body (`/Contents`), author (`/T`), subject (`/Subj`) and rich
content (`/RC`) in that order. The results have no geometry. The example
above searches the whole page for stored entries even though the other
two searches use a rectangle.

For `/RC` the library searches plain text from the XHTML string or stream.
Block boundaries add line breaks, so `<p>a</p><p>b</p>` does not match
`ab`. Unreadable rich text contributes no match. The match's `value` is
the reduced text. A push button's `/MK/RC` rollover caption is separate.
Use `richTextToPlain` for your own XHTML fragments or `RichTextPlain`
on a text field. `RichTextValue` retains the markup for interchange.

### Replace Text

```ts
const doc = Document.Open(bytes);
const n = doc.Pages[0].ReplaceText('Draft', 'Final');   // one page -> count replaced
doc.ReplaceText(/\bv1\b/, 'v2');                         // every page, RegExp ok

// Characters the matched font cannot draw go to fallback fonts, in order.
const lib = doc.AddFont(readFileSync('LiberationSans-Regular.ttf'));
doc.ReplaceText('Draft', 'Ωmega', { fallbackFonts: [lib, 'Helvetica'] });

// Or to the very face a subset was cut from, found in a registered folder.
doc.RegisterFontFolder('./fonts');
doc.ReplaceText('Draft', 'Final', { matchRegisteredFonts: true });

// Whole words in any case, written in red bold at 14pt.
doc.ReplaceText('draft', 'FINAL', {
  ignoreCase: true, wholeWord: true,
  font: 'Helvetica-Bold', fontSize: 14, color: [1, 0, 0],
});

// Keep the line from overlapping: move what follows, or let the word gaps take it.
doc.ReplaceText('Draft', 'Final version', { adjust: 'shiftRest' });
doc.ReplaceText('Draft', 'Final version', { adjust: 'spaceWidth' });

// Re-wrap the paragraph instead of letting a longer word run on.
doc.ReplaceText('Draft', 'Final reviewed version', { adjust: 'reflow' });

// Change how text looks, not what it says.
doc.RestyleText('Total', { color: [0.8, 0, 0], underline: true });
doc.Pages[0].RestyleText(/v\d+/, { font: 'Helvetica-Bold', background: [1, 1, 0.6] });
```

`ReplaceText` substitutes matched text in place, writing each character in the
matched glyphs' **own font** wherever that font really draws it, and rewriting the
content stream.
By default there is **no layout reflow**: positioning operators are preserved, so a wider
replacement may overlap following text and a narrower one may leave a gap. A character
the matched font cannot draw — its code would not decode back to it, or a subset
never embedded its glyph — is written in `fallbackFonts` (or, with
`matchRegisteredFonts`, first the same face from a registered folder), with a `Tf`
switch around it and back. A character nothing can draw throws
`UnsupportedFeatureError` and changes nothing; pass `onUndrawable` to leave it
out and be told instead. `font`, `fontSize` and `color` restyle the replacement
only; the text around it keeps its own font, size and colour.

By default text after the match in the same show operator moves with it while
text positioned on its own does not, so a wider replacement can run into the next
word. `adjust: 'shiftRest'` moves everything after the replacement on its line by
the difference. `adjust: 'spaceWidth'` takes the difference out of the word gaps
after it, so the line keeps its end; a gap gives up at most half its width, and
what the gaps cannot absorb shifts the rest of the line. Both write `TJ` kerns
and never re-lay-out the paragraph; `adjust: 'reflow'` re-wraps it.

### Inspect Scanned Pages

Use `InspectScans` to review the visible pages without changing the source.
It renders the displayed CropBox of every page. The report uses **1-based
physical page numbers** throughout, even if the PDF has printed page labels.

```ts
import { Document, type ScanInspectionOptions } from '@asposefoss/pdf';

function inspectBatch(doc: Document) {
  const settings: ScanInspectionOptions = { dpi: 144, inkTolerance: 8 };
  const report = doc.InspectScans(settings);
  const copies = report.duplicateGroups.map(group =>
    group.map(page => ({ page, text: doc.Pages[page - 1].GetText() })),
  );
  return { settings, report, copies };
}
```

| Report property | How to read it |
|---|---|
| `pages` | One entry per page. `width` and `height` are rendered pixels after rotation. `inkBounds` is `[left, bottom, right, top]` in the original PDF coordinates, clipped to the CropBox. |
| `blankPages` | Pages with `inkBounds: null` at the chosen resolution and tolerance. Review faint marks before using these pages as separators. |
| `duplicateGroups` | Groups of at least two pages with equal rendered dimensions and identical RGB bytes, in order of first occurrence. Blank pages can also form a group. |

**Review the text before dropping a copy.** The example returns extracted
text alongside each group because two sheets may look alike yet carry
different invisible OCR text or form data. Check field values separately.

- `dpi` defaults to 72. A higher resolution can reveal fine marks and uses
  more canvas pixels. Use a finite positive value with a representable scale.
- `inkTolerance` is an integer from 0 to 255. At the default 8, a pixel
  counts as ink if any RGB channel is below 247. Zero detects every
  nonwhite sample. The tolerance never relaxes duplicate matching.
- Visible annotation and widget appearances count as ink by default.
  Pass `annotations: false` to inspect just the page content. Blank-page
  splitting accepts this switch too. Cleanup always includes appearances.
  For example, a highlight alone can keep a sheet out of `blankPages`.

Invalid scan settings raise `RangeError`. The renderer can raise
`ResourceLimitError` for a canvas over `maxCanvasPixels` or
`UnsupportedFeatureError` for an undecodable image. A failed render
does not qualify a page as blank.

### Split Documents into Segments

Pass the `settings` returned by `inspectBatch(doc)` to `splitBatch`.
`SplitBy` tests the pages again. Editing the report's `blankPages`
array has no effect on the split.

```ts
import { Document, type ScanInspectionOptions } from '@asposefoss/pdf';

function splitBatch(doc: Document, settings: ScanInspectionOptions) {
  return doc.SplitBy({ ...settings, by: 'blank', keepSeparators: 'next' })
    .map(({ sourcePages, document }) => ({
      sourcePages,
      bytes: document.Save(),
    }));
}
```

| Rule | Where a segment starts |
|---|---|
| `doc.SplitBy({ by: 'bookmarks', depth: 1 })` | A local destination at exactly that depth. Top-level bookmarks have depth 1 by default. Named destinations and local GoTo actions count. Shared targets give one boundary in physical page order. |
| `doc.SplitBy({ by: 'text', match: 'Invoice' })` | A page whose `GetText()` contains the nonempty, case-sensitive string. A JavaScript RegExp such as `/^Invoice\s+\d+/im` starts fresh on each page. For image-only text, [add a searchable layer](#make-scanned-pages-searchable) first. |
| `doc.SplitBy({ by: 'blank' })` | The first nonblank page after a run of blank sheets, subject to the separator policy below. |

Bookmark and text splits include the matching page in the new segment.
A preamble before the first match forms its own segment. With no matches
a nonempty input produces one copy of the entire document. An invalid
bookmark depth (anything other than a positive safe integer) or an empty
literal raises `RangeError`.

For the seven sheets `[blank, A, blank, blank, B, C, blank]` the blank
split produces these `sourcePages` lists.

| `keepSeparators` | First segment | Second segment |
|---|---|---|
| `'omit'` (default) | `[2]` | `[5, 6]` |
| `'previous'` | `[1, 2, 3, 4]` | `[5, 6, 7]` |
| `'next'` | `[1, 2]` | `[3, 4, 5, 6, 7]` |

When retained, leading and trailing blanks stay with their only neighbor.
An all-blank input gives no segments by default or one segment with
either retention policy. Empty input always gives an empty list for a
valid rule.

Each `DocumentSegment` pairs `sourcePages` with an editable `document`.
Output pages start at 1. `ExtractPages` preserves explicit labels, fields,
layers and document Info. Local links follow their targets within a
segment. A link to an omitted page loses its local action. For one ZIP
containing the parts, use [split archive mode](#archive-pages-segments-and-renders).

### Archive Pages, Segments, and Renders

```ts
const pages = doc.ExportPageArchive({ pages: [3, 1, 3] });
const combined = doc.ExportPageArchive({ pages: [3, 1], group: 'selection' });
const segments = doc.ExportPageArchive({ kind: 'split', split: { by: 'bookmarks' } });
const renders = doc.ExportPageArchive({ kind: 'render', pages: [3, 1], image: { width: 800 } });

const { manifest, files } = Document.ReadPageArchive(pages);
const first = Document.Open(files.get(manifest.files[0].path)!);
```

PDF mode uses `ExtractPages` for each output, including editable form fields,
layers, labels, Info and local navigation to surviving pages in that file.
By default it writes one PDF per page. `group: 'selection'` keeps the whole
selection together. Split mode uses the same [boundary rules](#split-documents-into-segments) as `SplitBy`. Render
mode accepts `Page.ToImage` options and defaults to PNG. PDF and render mode
select all pages by default. An empty selection or a split with no segments
produces a ZIP containing only its manifest.

Ordinal paths such as `pages/00001.pdf` and `renders/00001.png` preserve order
even when a page is selected more than once. The UTF-8 `manifest.json` has
`kind: 'pages'`, `version: 1`, a `mode`, and the ordered `files` array. Each
file records its `path`, 1-based `sourcePages`, `format`, byte `size`, and
lowercase `sha256`. `ReadPageArchive` verifies every referenced payload and
returns the bytes in manifest order.

Export uses the source `LoadLimits` by default. Pass `limits` to bound ZIP
bytes, entry count, per-member bytes, cumulative member bytes and raster
canvas pixels. The byte and entry limits include the manifest. Raster export
also applies the source canvas limit to explicit dimensions. PDF serialization
and fixed-size BMP output check the remaining byte budget before buffering large
payloads. For other raster encodings, the exact size is checked after encoding
each member. Reading uses `LoadLimits.defaults` unless `limits` is supplied.

### Clean Scans and Extract Grid Cells

`PreviewScanCleanup` returns one entry per output page. Its position gives
the output order, `sourcePage` identifies the original sheet, and `box`
uses the original PDF coordinates. `ApplyScanCleanup` recomputes that plan
from the current source and returns a new document. Use the same options
and unchanged input when applying a reviewed preview.

#### Keep editable pages

Suppose inspection at 144 dpi grouped pages 2 and 5 together. After
checking their text and fields, keep page 2 and drop page 5.

```ts
import { Document, type ScanCleanupOptions } from '@asposefoss/pdf';

function previewBatch(doc: Document) {
  const options: ScanCleanupOptions = {
    pages: '1-5',
    dpi: 144,
    dropDuplicates: [5],
    cropMargin: 6,
  };
  return { options, preview: doc.PreviewScanCleanup(options) };
}

function applyBatch(doc: Document, options: ScanCleanupOptions) {
  return doc.ApplyScanCleanup(options).Save();
}
```

1. `pages` defaults to all sheets. A range string or 1-based list selects
   unique pages in ascending order. For example, `[5, 2, 5]` selects 2
   then 5. An empty list gives an empty preview and an empty document.
2. `dropDuplicates` lists source numbers explicitly. Each must have an
   exact visual match **kept in the selection** or the call raises
   `RangeError`. The comparison uses the selected `dpi` and includes
   visible appearances. No pages are dropped automatically.
3. `cropMargin` adds nonnegative padding in page units around the ink,
   clamped to the original CropBox. Zero trims to the ink. Omit it to
   keep the box. Blank sheets keep their box. Ink detection uses the
   [inspection defaults](#inspect-scanned-pages) unless overridden.

Without a grid, cleanup changes the copied CropBox and keeps fields
editable. Selection alone needs no scan rendering.

#### Extract a spread or grid

```ts
import { Document, type ScanCleanupOptions } from '@asposefoss/pdf';

function previewSpread(doc: Document) {
  const options: ScanCleanupOptions = {
    pages: [1],
    grid: { columns: 2, rows: 1, gutter: 4, order: 'row' },
  };
  return { options, cells: doc.PreviewScanCleanup(options) };
}
```

Review `cells` before calling `doc.ApplyScanCleanup(options)` with the
returned settings.
The grid divides the box **after** any margin crop, starting at the displayed
top left. Each cell has a 1-based `row` and `column`. The default `'row'`
order runs across then down. Use `'column'` to go down then across.
`gutter` is the full gap between neighbors in page units, with zero as
the default and no outer gap. Use positive integer dimensions and a finite
nonnegative gap that leaves positive cell sizes. The output count is
subject to `maxObjects`.

For a CropBox of `[10, 20, 110, 80]`, the example gives these source boxes.

| Page rotation | Displayed left | Displayed right |
|---|---|---|
| 0° | `[10, 20, 58, 80]` | `[62, 20, 110, 80]` |
| 90° | `[10, 20, 110, 48]` | `[10, 52, 110, 80]` |

Grid output retains page rotation and sets both MediaBox and CropBox to
the preview box. It flattens visible annotation and widget appearances,
clips the content to the cell and drops live fields, annotations and
the source structure tree. This also applies to a 1 × 1 grid. Use
[page slices](#slice-pages-at-unequal-heights) for unequal horizontal bands.

**Cropping and clipping can leave content outside the box in the file.**
Use [redaction](#redact-content) to remove sensitive content. See the
[saved PDF checks](docs/superpowers/notes/2026-12-16-scan-workflows.md) for examples of
checking cell placement, clipping and field behavior.

### Slice Pages at Unequal Heights

Measure each cut down from the top of the **displayed CropBox**, in PDF page
units. For example, on a page 200 units tall, cuts at 30 and 110 produce
bands 30, 80 and 90 units tall. Rotation is applied before measuring.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const sheet = doc.AddPage(PageFormat.custom(200, 300)).page;
sheet.Rotate = 90; // displayed height is 200
sheet.AddText('Top band', 10, 50);
const cuts = [{ page: 2, heights: [30, 110] }];
const plan = doc.PreviewPageSlices(cuts);
console.log(plan.map(p => [p.sourcePage, p.slice])); // [[1, undefined], [2, 1], [2, 2], [2, 3]]
const saved = Document.Open(doc.SlicePages(cuts).Save());
console.log(doc.Pages.length, saved.Pages.length); // 2 4
console.log(saved.Pages[1].CropBox); // [0, 0, 30, 300]
```

Specify each 1-based source page at most once. Its cut distances must be
finite, strictly increasing and inside the displayed height. An empty list
of heights keeps that page whole. Output follows source order, with the
bands of each selected page in top-to-bottom order. The preview gives their
1-based slice numbers and boxes in the original PDF coordinates. A whole
page has no `slice` value. In this example rotation makes the cut positions
fall along the original x axis. Repeated pages or invalid distances raise
`RangeError` before the copy is made.

On sliced pages, supported visible annotation and widget appearances become
clipped page content. A mark crossing a cut can be visible on both sides.
Whole pages retain the annotations and fields supported by page extraction.
Links and bookmarks targeting a split page point to its first band. Structure
tags are preserved for whole pages and omitted from the bands.
The source stays editable. **Content outside a slice can still be extracted
from its copied streams.** Use redaction when content must be erased.

### Compare Documents

The example below compares the body of two US Letter documents. The header
moved down on the new pages. One set of filters drives the report and both
review PDFs, so they all show the same text changes.

```ts
import { writeFileSync } from 'node:fs';
import {
  Document, comparisonToHtml, comparisonToJson, comparisonToMarkdown,
  comparisonToPdf, type CompareTextOptions,
} from '@asposefoss/pdf';

const before = Document.Open(oldBytes), after = Document.Open(newBytes);
const compare: CompareTextOptions = {
  oldRegion: [36, 0, 576, 792],
  newRegion: [48, 0, 564, 792],
  exclude: [[0, 0, 612, 50]],          // Both footers
  oldExclude: [[0, 740, 612, 792]],    // Original header
  newExclude: [[0, 680, 612, 732]],    // Moved header
  excludeTables: true,
};
const result = before.CompareText(after, compare);
for (const c of result.changes) {
  if (c.op === 'delete') console.log('removed', c.oldText, 'on page', c.old[0]?.page);
  if (c.op === 'insert') console.log('added', c.newText, 'on page', c.new[0]?.page);
}
console.log(result.stats.similarity);                    // 1 means identical text

const html = comparisonToHtml(result, { title: 'Contract v1 → v2', context: 10 });
const md = comparisonToMarkdown(result);
const json = comparisonToJson(result, { spans: false });
writeFileSync('changes.pdf', comparisonToPdf(result, { title: 'Contract changes', context: 10 }));

const { document: marked } = before.CompareMarkup(after, { side: 'destination', compare });
marked.WriteTo('marked-contract.pdf');

const { document: review } = before.CompareSideBySide(after, { compare });
// Pixel comparisons use the rendered pages independently of the text filters.
const pixels = before.CompareRendering(after, { image: true });  // what changed in appearance
for (const p of pixels.pages) if (p.changedPixels) writeFileSync(`diff-${p.newPage}.png`, p.image!);
writeFileSync('review.pdf', review.Save());
```

Use `mode: 'pages'` to compare matching page numbers or
`granularity: 'character'` to identify individual letter changes.
Rectangles use PDF page coordinates `[x0, y0, x1, y1]` and apply on every page.
The centre of each glyph's quadrilateral determines whether it falls inside.
`oldRegion` overrides `region` for `before`, and `newRegion` overrides it for `after`.
`oldExclude` and `newExclude` add to the shared `exclude` list on their respective sides.
With `excludeTables: true`, each document uses its own full-page table detection
even if the comparison region covers just one cell. Detection follows
`includeHidden`, which defaults to false. Pass these options under
`compare` in `CompareMarkup` and `CompareSideBySide` to apply the same filters to review marks.

`CompareMarkup` returns an editable copy of the destination by default. Insertions are
highlighted there. Choose `side: 'source'` to strike out deletions on the original layout.
A caret note carries text from the opposite side when unchanged text provides an anchor.
In page-by-page mode, an absent page appears in the comparison and standalone report.
The marked copy preserves existing annotations and encryption. Saving it makes a new PDF.
Signatures on the input authenticate the original bytes.

`comparisonToPdf` writes searchable, paginated text with underlined insertions and struck-out
deletions. Pass `fontBytes` containing a font with the required glyphs for text outside
WinAnsi. A missing glyph raises `UnsupportedFeatureError` with the characters to cover.

Each change carries `TextSpan`s — page number, text and one quad per line — on the
side it belongs to, so deletions can be marked on the first document and insertions
on the second. `comparisonToHtml`, `comparisonToMarkdown` and `comparisonToJson` write a
comparison out for reading or for another program; unchanged text is shown in the second
document's spelling, and `context` cuts long unchanged stretches to a few words either side
of each change. `CompareSideBySide` builds a new PDF for a reader: each page pair on one
sheet, the first document's page on the left and the second's on the right, each deletion
highlighted on the left and each insertion on the right with a note saying what changed
(`marks: 'content'` draws translucent boxes instead, for viewers and printers that hide
annotations). With `tagged: true` the result carries both documents' structure — each half of
every sheet resolving to its own document's elements — with every mark an `/Annot` element
whose alternate text says what changed, so a tagged pair compares into a tagged result. The
comparison is of text only: a recoloured heading or a moved image
with unchanged text is no change. `CompareRendering` covers that: it renders both documents and
reports which pixels changed, as page-space regions and an optional difference image (the
second document faded, changes in red) — where something changed, though not what.

After a cover page is inserted, compare corresponding pages explicitly. This example
skips the new cover, ignores a repeating header, and allows up to 0.1% of the
unmasked pixels to change on each pair.

```ts
const proof = before.CompareRendering(after, {
  pagePairs: [{ oldPage: 1, newPage: 2 }, { oldPage: 2, newPage: 3 }],
  ignoreRegions: [[0, 740, 612, 792]],
  allowedRatio: 0.001,
  image: true,
});
const failedPairs = proof.pages.filter(pair => !pair.withinAllowance);
```

Page numbers are 1-based. The same exclusion rectangles apply to every pair, in
the second page's PDF coordinates (the first page's for a trailing deletion).
Pixels are excluded when their centers satisfy `x0 <= x < x1` and `y0 <= y < y1`
in PDF coordinates. Overlapping masks count once. A fully masked pair has zero
compared pixels and a zero ratio. The raw `changedPixels`, `ratio`, regions and red highlights include
all unmasked changes, even when the pair passes. `proof.withinAllowance` requires
every pair to pass. `proof.identical` requires zero unmasked differences.

### Remove page text

```ts
const doc = Document.Open(bytes);
doc.Pages[0].RemoveAllText();
const cleaned = doc.Save();
```

`RemoveAllText()` removes the four PDF text-show operators from one page and
the Form XObjects it draws, including text on hidden layers and text whose font
cannot be decoded. It preserves the spacing and line moves in the two quote
operators. Marked-content sequences that contained removed text lose their
`/ActualText`. A sequence describing only an image keeps its label. The edit
copies shared Forms and property lists so their other uses retain the original.

Text drawn in clipping modes 4–7 can shape later artwork. The method raises
`UnsupportedFeatureError` before editing if it encounters such a glyph show,
a recursive or excessively deep Form chain, or a Form that needs cloning
and carries a structure-parent key. Ordinary vector clips remain active.
Document load limits also apply.

This is page-content cleanup. Annotation appearances, tiling patterns, soft
masks, Type 3 glyph programs, and the document structure tree are outside its
scope. Original strings can remain in shared resources, tags, or metadata.
Use the redaction APIs below for sensitive content.

### Redact Content

| Goal | API | Effect |
|---|---|---|
| Remove content at known coordinates | `page.Redact(rects, opts)` or `doc.Redact(pageNumber, rects, opts)` | Edit immediately and paint an opaque marker. Document page numbers start at 1. |
| Remove matching page text | `page.RedactText(find, opts)` or `doc.RedactText(find, opts)` | Edit immediately and return the number of matches. |
| Review proposed regions | `page.AddRedact(opts)`, `page.MarkRedactText(find, opts)` or `doc.MarkRedactText(find, opts)` | Add annotations. The original content remains extractable. |
| Commit reviewed marks | `page.ApplyRedactions(opts)` or `doc.ApplyRedactions(opts)` | Apply marks with usable geometry, paint overlays and remove the applied marks. Return the number applied. |

#### Redact by rectangle or text

Use PDF page coordinates `[x0, y0, x1, y1]` with four finite numbers.
A malformed rectangle throws `TypeError`. The marker defaults to black.

```ts
import { Document, type Rect } from '@asposefoss/pdf';

function redactFirstPage(input: Uint8Array, regions: Rect[]) {
  const doc = Document.Open(input);
  doc.Redact(1, regions, { color: [0, 0, 0], scrubMetadata: true });
  return doc.Save({ incremental: false });
}
```

For example, pass `[[72, 700, 300, 720], [72, 640, 300, 660]]` as `regions`.
Every glyph whose box touches a region is removed in full. Surviving glyphs
keep their positions. The region can also affect images, paths and annotations.

For a string or regular expression, the search produces a rectangle for
each line of a match. `region` limits the search by glyph center. The
resulting rectangles can still touch neighboring glyphs. Both `RedactText`
and `MarkRedactText` include hidden optional content. They search page
text. Use explicit rectangles for text painted into an image and
[search annotation appearances separately](#search-text).

```ts
import { Document } from '@asposefoss/pdf';

function redactReference(input: Uint8Array, reference: string) {
  const doc = Document.Open(input);
  const matches = doc.RedactText(reference, {
    wholeWord: true,
    ignoreCase: true,
    scrubMetadata: true,
  });
  if (matches === 0) throw new Error('Reference not found in page text');
  return doc.Save();
}
```

A search with no matches returns `0` and leaves metadata untouched.
`scrubMetadata: true` clears the document Info dictionary and catalog XMP.
The [accessibility cleanup](#accessibility-text-and-repeated-forms) happens
automatically, even when `scrubMetadata` is omitted.

#### Accessibility text and repeated Forms

When a glyph, image or painted path is edited, the enclosing marked
content can still describe the original. Redaction clears replacement text
(`/ActualText`), alternate descriptions (`/Alt`) and abbreviation expansions
(`/E`) from affected marks, their structure owners and the owners' ancestors.
Removing one glyph can therefore clear a description for a longer passage.
Review the surviving accessible text. Unaffected uses of a shared named
property list keep their descriptions and other attributes such as `/Lang`.

A Form XObject is reusable page artwork. For example, the same tagged
address block can appear twice on one page or on different pages.
To remove one occurrence, target its rectangle. A document-wide text search
could select both. The edited draw gets a private stream and structure
parent key. The other draw retains its text, appearance and accessibility
information. The same marked-content ID can occur in both streams because
each marked-content reference identifies the stream and page it describes.
The structure entries follow draw order within a page and page order across pages.

If ownership is ambiguous, the edit can throw `UnsupportedFeatureError`.
Examples include a repeated Form tagged as a whole object with `/StructParent`,
conflicting page or stream bindings, and replacement text on a shared
document root that also describes unrelated content.

#### Vector artwork

The following rules apply to painted paths on pages and inside Form
XObjects. The writer accounts for placement transforms when cutting in
page space. It rewrites the surviving geometry before painting the marker.

| Geometry | What a rectangle can remove |
|---|---|
| Fully covered path | One rectangle enclosing the conservative ink bounds can remove the whole paint, including a curve. Paths that also establish clipping are refused. |
| Partial fill | Straight-edged convex contours with up to 64 vertices each, including rotated and sheared fills. |
| Partial stroke | A single solid, positive-width line with butt caps and no stroke adjustment. A cut can cross the width or trim one edge. The surviving outline is filled using the stroke's device color, with compatible opacity, overprint and color space. |

Partial curves, nonconvex fills and dashed or complex partial strokes can
raise `UnsupportedFeatureError`. A zero-width hairline can stop the edit
even outside the rectangle because its width depends on the output device.
Shadings and artwork inside pattern resources fall outside this path rewrite.
An unsupported intersection can stop a text redaction too, because the
matched rectangles affect all covered content.

#### Images under a redaction

An image fully contained in a rectangle is removed. For partial coverage
the writer decodes the image, blanks covered pixels and re-encodes a private
copy. Other placements can still display the original. A rotated or skewed
placement is supported (the covered device region is mapped into the image and its
pixel polygon filled). Images whose samples decode in their own colorspace
(`FlateDecode`/`LZWDecode`/`CCITTFaxDecode` — DeviceGray/RGB/CMYK, ICC, Indexed,
or DeviceN, at 1/2/4/8/16 bpc) are blanked at sample level and keep their original
colorspace and bit-depth, leaving uncovered pixels byte-identical.

JPEG (`DCTDecode`) images and images carrying an `/SMask` or `/Mask` are
decoded to RGBA, blanked, and re-encoded as DeviceRGB. JPEG support
includes standalone Huffman lossless (SOF3) at 2–16 bits. Huffman DCT
(SOF0/1/2), QM arithmetic DCT (SOF9/10), arithmetic lossless (SOF11)
and hierarchical JPEG (SOF5–7/13–15 with DHP/EXP) support 8 or 12 bits.
A DCT-encoded `/SMask` soft mask is decoded so its alpha is preserved.
For [12-bit DCT input](#redact-part-of-a-12-bit-jpeg), the replacement
uses 8-bit RGB samples, including in the uncovered area.
A JPEG 2000 (`JPXDecode`) or JBIG2 (`JBIG2Decode`) image can't be
re-encoded by this operation. Partial coverage raises `UnsupportedFeatureError`.
Inline images (`BI…ID…EI`) are redacted the same way, re-encoded in place within
the content stream with the same codec and colorspace support as image XObjects.
An inline `/ImageMask` stencil is handled directly: its covered stencil bits are
blanked to the non-marking value (honoring `/Decode`) and it is re-emitted as an
inline image mask, so only the covered pixels are cleared. A non-mask inline image
that decodes with an alpha channel still throws `UnsupportedFeatureError`, since
transparency cannot be represented inline.

##### Redact part of a 12-bit JPEG

This example places a 12-bit grayscale JPEG once, redacts the left
half and inspects the replacement after a full save. The image placement
uses `[x, y, width, height]`. The redaction takes two opposite corners
in page coordinates.

```ts
import { readFileSync } from 'node:fs';
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const page = doc.Pages[0];
page.AddImage(readFileSync('scan-12bit.jpg'), [40, 100, 370, 290]);
const source = page.Images[0];
console.log(source.Filter, source.Bits); // DCTDecode 12
page.Redact([[40, 100, 225, 390]]);
const saved = Document.Open(doc.Save({ incremental: false }));
const image = saved.Pages[0].Images[0];
console.log(image.Filter, image.Bits, image.ColorSpace); // FlateDecode 8 DeviceRGB
console.log([...image.Decode().subarray(0, 3)]); // [0, 0, 0]
```

For the original JPEG, [`Decode()`](#jpeg-decoding) returns encoded
bytes. For this Flate-compressed replacement it returns RGB samples, so
the first three bytes describe one covered pixel. Also inspect the
uncovered side and any other placements of the same source. A painted
rectangle by itself cannot establish that the pixels were removed.

#### Mark, then apply

A mark records a proposed region. **An unapplied mark leaves the underlying
content in the PDF.** The library draws an outline for review. Save that
review copy separately if needed. Flattening the mark does not apply it.

```ts
import { Document } from '@asposefoss/pdf';

function markReference(input: Uint8Array, reference: string) {
  const doc = Document.Open(input);
  const count = doc.MarkRedactText(reference, { overlayText: 'REDACTED' });
  if (!count) throw new Error('No matches to review');
  return doc.Save();
}

function applyReviewedMarks(reviewCopy: Uint8Array) {
  const doc = Document.Open(reviewCopy);
  const applied = doc.ApplyRedactions({ scrubMetadata: true });
  if (!applied) throw new Error('No usable redaction marks');
  return doc.Save();
}
```

`applyReviewedMarks` consumes **all** usable marks in the review copy,
including marks already present before `markReference` ran. For one page,
call `page.ApplyRedactions()`. To mark a rectangle manually, use
`page.AddRedact({ rect: [72, 700, 300, 720], overlayText: 'REDACTED' })`.
`color` controls the pending outline, while `fill` controls the final box.

`AddRedact` takes either `rect` or `quads` (exactly one), plus `fill` (`/IC`, the
colour painted on apply, default black), `overlayText`, `repeat` (tile the text),
`align` (`/Q`), `fontSize` and `textColor` (`/DA`), and the usual `contents`,
`author`, `opacity` and `popup`. `MarkRedactText(find, opts?)` takes the same
options minus the geometry and adds one mark per search hit, returning the count.

Each quad contributes its bounding rectangle. For imported marks without
a complete quad, the writer falls back to `/Rect`. A mark with no usable
geometry is skipped. A page with no usable marks returns `0` without
editing. A supplied `/RO` overlay Form takes precedence over fill and
overlay text. The library reads these Forms and does not author them.

#### Review a redaction outline

A mark created by `AddRedact` or `MarkRedactText` outlines each proposed
region. **Anyone with the review copy can still read and extract the original
content.** The preview stays hollow even with an opaque black `fill`.

| Option | Pending mark | After `ApplyRedactions()` |
|---|---|---|
| `color` and `opacity` | Set the outline colour (default red) and opacity | The outline disappears. Its opacity has no effect on the replacement. |
| `fill` | Stored on the annotation | Paints an opaque rectangle, black by default |
| `overlayText`, `textColor`, `fontSize`, `align`, `repeat` | Stored for later use | Draw the caption over the fill, optionally tiled |

The table describes marks created here. An imported mark can have its
own preview and [replacement Form](#check-the-replacement-in-the-structure-tree).

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const page = doc.Pages[0];
page.AddText('Sample code 4821', 72, 700, { fontSize: 12 });
page.AddRedact({
  rect: [68, 692, 200, 718],
  color: [1, 0.5, 0], fill: [0, 0, 0], overlayText: 'REMOVED',
});
const review = doc.Save();
doc.Close();

const flattened = Document.Open(review);
flattened.FlattenAnnotations();
console.log(flattened.Pages[0].GetText().includes('4821')); // true
console.log(flattened.ApplyRedactions()); // 0
flattened.Close();

const approved = Document.Open(review);
console.log(approved.Pages[0].GetText().includes('4821')); // true
console.log(approved.ApplyRedactions()); // 1
const output = approved.Save();
approved.Close();

const saved = Document.Open(output);
console.log(saved.Pages[0].GetText().includes('4821')); // false
saved.Close();
```

The rectangle uses two opposite corners, `[x0, y0, x1, y1]`. In this example
the review copy shows an orange outline. After application the black box
and **REMOVED** replace the original label.

If a review copy needs a visible caption, put a label beside the outline
with `AddText`, as in the [showcase](examples/feature-showcase/redaction.ts).
That label is ordinary page content and can survive application. Keep
private values out of the label and the replacement text.

| Operation on the review copy | What happens to the mark | Original label |
|---|---|---|
| Render with `ToImage()` or `ToSvg()` | Shows the outline and keeps the annotation | Still readable |
| `FlattenAnnotations()` | Bakes the outline and removes the annotation | Still readable |
| `ApplyRedactions()` | Removes the marked content, paints the replacement and consumes the mark | Removed in this example |

**Apply approved marks before flattening.** If the mark has already been
flattened, reopen the review copy or mark the region again. Imported PDFs
can supply different annotation appearances. An opaque box alone proves
nothing about the text beneath it. [Inspect the saved PDF](#check-the-saved-redaction)
and keep the review copy separate.

#### Overlapping annotations and fields

`Redact`, `RedactText` and `ApplyRedactions` remove **the whole annotation**
when its `/Rect` even touches the edge of a redaction region. For text
matches this applies to each matched line. A note can disappear even
when the search string occurs only in the page text below it.

- A popup on the same page follows its removed parent even outside the
  region. An annotation without a readable rectangle is skipped by the
  geometry check.
- A covered widget removes its field, the stored value and all sibling
  widgets, including radio buttons on other pages. Check the whole form
  before redacting a single page.
- Immediate edits leave pending `/Redact` marks alone. `ApplyRedactions`
  consumes the marks it applies. Its count covers only those marks.

**`keepAnnotations: true` can leave sensitive text in the saved file.**
It skips the overlap check. Retained appearances can draw over the marker.
`ApplyRedactions` still consumes the applied marks.

#### Check the replacement in the structure tree

In a document with a structure tree, the opaque marker is an `/Artifact`.
Each mark with overlay text adds a paragraph (`/P`) for the replacement,
shared by all its lines and repetitions. A usable imported `/RO` Form
replaces both the fill and caption. Its placement gets a paragraph too.
The writer adds no description of the artwork. Untagged PDFs stay untagged.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
doc.Lang = 'en-US';
const page = doc.Pages[0];
const body = doc.CreateStructTree().Append('Document');
page.AddText('A123', 72, 700, { tag: body.Append('P') });
page.AddFreeText({ rect: [160, 690, 260, 730], contents: 'Private note' });
page.AddRedact({ rect: [68, 690, 160, 720], overlayText: 'REMOVED',
  textColor: [1, 1, 1] });
console.log(doc.ApplyRedactions()); // 1

const saved = Document.Open(doc.Save());
console.log(saved.Pages[0].Annotations.length); // 0, the note touched the right edge
console.log(saved.GetStructTree()?.GetText().includes('REMOVED')); // true
```

With `doc.ApplyRedactions({ keepAnnotations: true })` the same example
returns one applied mark and leaves the note on the page.

Check the replacement's reading order and [page warnings](#tag-drawings-and-mark-decoration).
A paragraph goes under the root's first child (usually `Document`), or
directly under an empty root. It can appear after later content.

`UntaggedContent` checks the applied marker fill as well as the caption.
It reports at most one warning per page, so the warning cannot tell you
which part lacks marking. To verify both, [inspect the marker and overlay
separately](docs/superpowers/notes/2026-12-16-redaction-coverage.md#marker-and-overlay-tagging).
Checking this warning alone cannot establish that the source text is gone.

#### Check the saved redaction

After an edit, `Save()` and `WriteTo()` write a standalone PDF to discard
earlier revisions. An explicit incremental save throws `UnsupportedFeatureError`.
A full rewrite can invalidate existing signatures. See [save selection](#save-a-reopened-signed-pdf).

Reopen the output and check the affected page, extracted text and accessible
representations. For an unencrypted input, this example returns material for
review without changing the saved bytes.

```ts
import { Document } from '@asposefoss/pdf';

function inspectRedaction(bytes: Uint8Array, pageNumber: number) {
  const saved = Document.Open(bytes);
  const page = saved.Pages[pageNumber - 1];
  if (!page) throw new RangeError('Missing page');
  return {
    text: page.GetText({ includeHidden: true }),
    replacementText: page.GetText({ actualText: true, includeHidden: true }),
    structureText: saved.GetStructTree()?.GetText(),
    annotations: page.Annotations.map(a => [a.Subtype, a.Rect, a.Contents]),
    fields: saved.Form.Fields.map(f => f.FullName),
    markdown: saved.ToMarkdown(),
    preview: page.ToImage({ scale: 1 }),
  };
}
```

A black box or a missing text match alone cannot establish what remains in
the PDF. Check other placements, annotations, attachments and metadata
separately. The [coverage checks](docs/superpowers/notes/2026-12-16-redaction-coverage.md)
also inspect decoded objects, compare pixels with independent artwork and
verify the stream references in the structure tree.

Unsupported geometry or conflicting tagged Form ownership can prevent an
edit. Document-wide `RedactText` and `ApplyRedactions` preflight vector paths
and Form bindings on the target pages. Other errors can occur during later
page edits. If an operation throws, discard that working copy and inspect
the original before retrying.

### Flatten Annotations and Forms

[Apply approved redaction marks](#review-a-redaction-outline) first. Flattening
bakes their preview into the page and removes the baked annotations. The
underlying content stays in the PDF.

```ts
const doc = Document.Open(bytes);
const widgets = doc.FlattenForm();        // regenerate and bake the form first
const others = doc.FlattenAnnotations();  // bake remaining eligible annotations
fs.writeFileSync('flat.pdf', doc.Save());
```

To bake *some* of a document rather than all of it, flatten the object itself.
`field.Flatten()` bakes one field's widgets and unwires the field from
`/AcroForm /Fields`, leaving every sibling field interactive;
`annotation.Flatten()` bakes a single annotation. Both return whether (or how
much) they baked.

```ts
doc.Form.Get('signature')!.Flatten();   // this field only; the rest stay fillable
doc.Pages[0].Annotations[0].Flatten();  // one annotation
```

Use `page.FlattenAnnotations()` for a single page. Both page and document
annotation passes can bake widgets without removing their fields. Use
`field.Flatten()` for all widgets of one field. It removes the field even
when no widget could be painted. `annotation.Flatten()` returns a boolean
and unwires a baked widget from the field tree when present.

**Hybrid forms** need an extra check. `doc.FlattenForm()` drops the entire
`/AcroForm`, including `/XFA`. It paints AcroForm widgets. To preserve
answers or layout supplied only by XFA, [convert and review the result](#convert-an-xfa-form-to-an-acroform)
before flattening. See [editing hybrid forms](#edit-a-hybrid-form).

Flattening bakes each annotation's `/AP /N` appearance into the page content as a
Form XObject draw placed onto its `/Rect` (the standard BBox→Matrix→Rect mapping),
then removes the now-static object. `FlattenAnnotations` drops the baked entries
from `/Annots`; `FlattenForm` first generates every field's appearance, bakes the
widget annotations, and removes the document `/AcroForm`, so the form is no longer
interactive. Hidden / NoView annotations and any without a usable appearance are
left untouched, matching what a viewer would paint. `/Popup` note windows are
never baked either — a viewer only draws one while its note is open — and a popup
whose parent markup *was* baked is dropped from `/Annots`, since the note it
belonged to is now static content. State-bearing appearances (checkbox/radio) bake
the widget's current `/AS` state. Transparency/blend-mode fidelity is best-effort.

#### Remove or flatten a tagged widget

Remove a field to discard its appearance. Flatten it to keep a static
copy at the same point in the reading order. Here both operations start
from the same tagged PDF.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const source = Document.New(PageFormat.Letter);
const page = source.Pages[0];
const body = source.CreateStructTree().Append('Document');
page.AddText('Applicant', 72, 720, { tag: body.Append('P') });
const name = source.Form.AddTextField({
  name: 'name', page: 1, rect: [72, 670, 240, 694],
});
name.Value = 'Ada';
body.Append('Form', { alt: 'Applicant name' }).AddAnnotation(page.Annotations[0]);
const bytes = source.Save();
source.Close();

for (const action of ['remove', 'flatten']) {
  const doc = Document.Open(bytes);
  if (action === 'remove') doc.Form.RemoveField('name');
  else doc.FlattenForm();
  const saved = Document.Open(doc.Save());
  const children = saved.GetStructTree()!.Children[0].Children;
  console.log(action, children.map(child => child.Type), children[1]?.Alt);
  // remove  ['P']           undefined
  // flatten ['P', 'Figure'] 'Applicant name'
  saved.Close();
  doc.Close();
}
```

`page.RemoveAnnotation(a)` and `doc.Form.RemoveField(field)` delete matching
object references (`/OBJR`) and prune only the structure elements this
empties. Other children and previously empty elements stay in place.
Use the field operation to remove all its widgets across pages.

Flattening replaces a resolvable `/OBJR` with marked page content in the
same child slot. It preserves alternate text and changes literal `Form`
tags to `Figure` and `Link` to `Span`. Custom role names stay unchanged.
Check that the old alternate text still describes the static result.

Both operations clear obsolete annotation keys in a flat `/ParentTree /Nums`.
A parent tree split into `/Kids` stays unchanged. On that tree, or when
the mapping or matching `/OBJR` is missing, flattening paints the
appearance untagged and removes any remaining object references to the
baked annotation. Review the saved tags before distributing an accessible PDF.

### Choose a Form Editing Workflow

Check `doc.Form.Fields` for AcroForm fields and
[`doc.GetXfaDatasetFields()`](#read-saved-xfa-dataset-fields) for stored XFA
answers. A hybrid PDF can have both. An empty dataset alone cannot tell
you whether the PDF has an XFA template.

| Goal | Operation | What changes |
|---|---|---|
| Control spelling checks or scrolling | [Text editing flags](#set-text-editing-flags) | The viewer receives editing instructions. Existing text stays intact. |
| Change a dropdown or list | [`AddOption` or `RemoveOption`](#edit-combo-box-and-list-box-options) | The widget redraws and removal clears any matching selection. |
| Place an icon beside a caption | [`AddPushButton`](#position-a-push-button-icon) | The same layout applies to normal, hover and pressed states. |
| Repeat one answer on several pages | [`field.AttachWidget` or `DetachWidget`](#share-a-form-field-across-pages) | The same field owns every remaining appearance. |
| Delete one answer and all its boxes | [`form.RemoveField`](#remove-a-field) | Removes the terminal field and every widget it owns, including those on other pages. |
| Give existing boxes separate answers | [`form.SplitWidgets`](#split-shared-widgets-into-independent-fields) | Each separated widget gains its own field name and value. |
| Change a name or the location of a box | [`RenameField`, `FindWidgets` and `PlaceWidget`](#rename-fields-and-place-widgets) | A rename affects the whole field. Placement affects one widget. |
| Reuse one box in this PDF or another | [`target.Form.CloneField`](#clone-a-field-within-or-between-pdfs) | One new field and widget start with a copy of the source settings. |
| Fill one template for many customers | [`doc.FillFormRecords`](#fill-a-pdf-template-from-records) | Each row starts from the same snapshot. Only the fields in `keepFields` remain interactive. |
| Read or render a dynamic form | [`doc.GetXfaPages()`](#read-dynamic-xfa-pages) | The read-only layout leaves the PDF pages and packets in place. |
| Keep the XFA form for a downstream reader | [`SetXfaDatasetValue` or `SetXfaDatasetImage`](#write-saved-xfa-dataset-fields) | One existing data occurrence changes. Hybrid widgets keep their previous values. |
| Deliver editable AcroForm fields from XFA | [`ConvertXfaToAcroForm`](#convert-an-xfa-form-to-an-acroform) | Conversion uses the current dataset and can remove the XFA source. Review the report before saving. |

For a calculated template, choose when the total should change.
[Evaluate XFA events](#evaluate-xfa-events-during-conversion) while the
template is available. [Recalculate AcroForm fields](#recalculate-form-fields-on-save)
when saving a PDF with AcroForm calculation actions. Conversion does
not translate XFA events into ongoing AcroForm rules.

### Create and Fill AcroForm Fields

```ts
const form = doc.Form;                  // rebuilt from the live catalog on each access — cache it
for (const f of form.Fields) console.log(f.FullName, f.Type, f.Value);

form.Get('user.name')!.Value = 'Oleg';  // text — regenerates the /AP appearance
form.Get('agree')!.Value = true;        // checkbox — flips /V + /AS
form.Get('color')!.Value = 'Red';       // radio group (validated against widget states)
form.Get('size')!.Value = 'L';          // choice (validated against /Opt)
form.GenerateAppearances();             // (re)build every field's /AP, drop /NeedAppearances
doc.WriteTo('filled.pdf');
```

Setting a field value regenerates that field's **appearance stream** (`/AP /N`),
so the filled value renders in every viewer without relying on
`/NeedAppearances`. Text fields honor `/DA` (font, size, color), `/Q` alignment,
multi-line wrapping, comb cells, and `/MK` border/background; choice fields draw
the selected option(s); checkbox/radio reuse the widgets' existing appearance
states (and synthesize a ZapfDingbats mark when none exist). `Form.GenerateAppearances()`
rebuilds all fields and clears the global flag; `Field.GenerateAppearance()`
rebuilds one. Layout uses Standard-14 (AFM) metrics; non-standard or embedded
`/DA` fonts are measured with Helvetica as an approximation.

Fields can also be **created**. The widget lands on the named page, and a dotted
name creates (or reuses) the intermediate field nodes:

```ts
const field = doc.Form.AddTextField({
  page: 1,
  rect: [72, 700, 272, 722],
  name: 'address.city',   // FullName; '.' separates hierarchy levels
  value: 'Prague',
  font: 'Helvetica',      // Standard-14 face for /DA; default Helvetica
  fontSize: 0,            // 0 (default) auto-sizes to the box
  textColor: [0, 0, 0],
  required: true,         // /Ff bits; readOnly likewise
  multiline: true,        // wrap across lines
  maxLen: 200,            // /MaxLen; 0 or absent means unlimited
});

// Use a separate single-line field for a comb.
doc.Pages[0].AddTextField({
  rect: [72, 660, 272, 682], name: 'address.zip', maxLen: 9, comb: true,
});
field.RichText = true;
field.RichTextValue = '<body><p><b>Prague</b></p></body>';
```

`/AcroForm`, its `/DR` font resource and any missing field nodes are created on
demand. The appearance stream is generated at creation, so the field renders
without relying on `/NeedAppearances`, which is never set. A rejected call — a
malformed name, an out-of-range page, a duplicate name, or a name routed through
an existing terminal field — throws and leaves the document unmodified.

A **password** field's appearance shows one bullet per character — the value
never reaches the content stream, including when `GenerateAppearances()` or
`FlattenForm()` regenerates it. **Comb** requires `MaxLen > 0` and cannot be
combined with `multiline`, `password` or `fileSelect`; each forbidden pairing
throws rather than silently rendering as something else.

A **rich text** field carries its markup in `/RV` and its plain-text equivalent
in `/V`. `RichTextValue` reads either shape a producer may have written (a
string or a stream) and writes the string form; it requires the `RichText` flag,
since `/RV` without it is a payload every viewer ignores. The generated
appearance **draws that markup** — `<b>`, `<i>`, `<span style="…">` and `<br>`
over the field's `/DA`: size, weight, style, family (Helvetica, Times or
Courier), colour, per-paragraph alignment including justify, underline and
line-through — through the same engine a FreeText's `/RC` goes through, so a
larger run makes its line taller. The `/DA` seeds the base style, so the base
face and colour are the ones the plain value would have drawn in; emphasis
picks the bold/italic sibling of that family. `/DA` size 0 (auto-size) draws
at 12pt, since shrink-to-fit has no meaning once runs carry their own sizes.
A **password** or **comb** field never draws rich text — a password's value
must never reach a content stream, and a comb's per-character cells cannot
express styled runs — and markup that will not parse, or holds no text, falls
back to the plain `/V`, so a field is never drawn emptier than its value.
Fonts are the Standard 14, as for every other field appearance: an embedded
`/DR` face is not referenced.

#### Set text editing flags

For a product code, ask the viewer to skip spelling checks and limit typed
input to the visible area. Both flags default to `false`. You can change
them independently after opening a PDF.

```ts
import { Document, PageFormat, TextField } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const code = doc.Pages[0].AddTextField({
  name: 'code', rect: [72, 700, 200, 724], value: 'AB-123',
  doNotSpellCheck: true, doNotScroll: true,
});
code.DoNotScroll = false; // allow scrolling again
const saved = Document.Open(doc.Save());
const field = saved.Form.Get('code');
if (field instanceof TextField) {
  console.log(field.DoNotSpellCheck, field.DoNotScroll, field.Value); // true false AB-123
}
saved.Close();
doc.Close();
```

`DoNotSpellCheck` and `DoNotScroll` set PDF field flag bits 23 and 24.
The setters regenerate the appearance with the same layout rules. These
flags leave `Value` and `MaxLen` unchanged. Validate programmatically
supplied text separately if it must fit the box.

#### Set field actions

Every field type takes **additional actions** (`/AA`), the form-scripting
triggers, at creation or afterwards:

```ts
const amount = doc.Form.AddTextField({
  page: 1, rect: [72, 600, 272, 622], name: 'amount',
  actions: { format: { type: 'javascript', script: 'AFNumber_Format(2,0,0,0,"$",true);' } },
});

amount.SetActions({
  validate: { type: 'javascript', script: 'AFRange_Validate(true,0,true,1e6);' },
  format: null,                    // remove that trigger; absent keys are kept
});
amount.Actions.validate;           // read them back
```

The four triggers are `keystroke` (`/K`), `format` (`/F`), `validate` (`/V`) and
`calculate` (`/C`). `SetActions` merges, like `SetStyle`: an absent key is left
alone and `null` removes that trigger. Only those four keys are touched — a
created field is a merged field/widget dictionary, so its `/AA` also holds the
annotation's own triggers, and `/AA` is removed only once nothing is left in it.
This is distinct from `ButtonField.Action` (`/A`), which is what *activating* a
push button does; a button has both.

#### Create checkboxes and radio groups

Checkboxes and radio groups are created the same way. A radio group's buttons
each carry their own page, so one group may span pages:

```ts
const agree = doc.Form.AddCheckbox({
  page: 1, rect: [72, 700, 88, 716], name: 'agree',
  exportValue: 'On',   // the /AP on-state name and the export value; default 'Yes'
  checked: true,
});

const color = doc.Form.AddRadioGroup({
  name: 'color',
  selected: 'green',
  options: [
    { page: 1, rect: [72, 660, 88, 676], export: 'red' },
    { page: 1, rect: [72, 640, 88, 656], export: 'green' },
    { page: 2, rect: [72, 660, 88, 676], export: 'blue' },
  ],
});
color.Options;   // ['red', 'green', 'blue']
color.Value;     // 'green'
color.Value = 'red';
```

Both get real `/AP` appearance states at creation — a ZapfDingbats check or
filled circle — keyed by the export value you chose. `'Off'` is reserved for
the unselected state and is rejected as an export value. There is no
`page.AddRadioGroup`, since a group is not bound to a single page.

#### Edit combo box and list box options

Use an export value to select or remove an option. A string supplies both
the export and its label. Use `{ export, display }` to show a different
label. The stored value and `Options` use the export strings.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const size = doc.Form.AddComboBox({
  page: 1, rect: [72, 600, 272, 620], name: 'size',
  options: ['Small', 'Medium', 'Large'],
  value: 'Custom',
  editable: true,          // the user may type a value outside the list
});

const country = doc.Form.AddListBox({
  page: 1, rect: [72, 500, 272, 580], name: 'country',
  options: [
    { export: 'us', display: 'United States' },
    { export: 'gb', display: 'United Kingdom' },
  ],
  multiSelect: true,
  value: ['us', 'gb'],
});
size.RemoveOption('Medium'); // 'Custom' survives
country.AddOption({ export: 'fr', display: 'France' });
country.RemoveOption('us');

const saved = Document.Open(doc.Save());
const list = saved.Form.Get('country')!;
console.log(list.Options, list.Value); // ['gb', 'fr'] ['gb']
console.log(saved.Form.Get('size')!.Value); // Custom
saved.Close();
doc.Close();
```

Both methods return `void` and redraw the field. `AddOption` appends an
entry without changing the selection. `RemoveOption` drops the matching
selection from `/V`, rebuilds the selected indices (`/I`) and brings an
out-of-range first visible row (`/TI`) back inside the list. Removing
the last selected export clears the value, which reads back as `''`.
Unrelated text typed into an editable combo survives.

A duplicate or unknown export raises `RangeError`. For example,
`RemoveOption('United Kingdom')` fails because the export is `'gb'`.
An empty export on addition, a malformed option or a non-string removal
key raises `TypeError`. Enable `Editable` only on combos and `MultiSelect`
only on list boxes. For an existing field, narrow the result of
`doc.Form.Get(name)` with `instanceof ChoiceField` before editing options.
To read both labels and exports, get a fresh [field inventory](#export-an-acroform-field-inventory)
after the edit.

#### Position a push button icon

A push button carries an appearance and an optional activation action.
Supply PNG or JPEG bytes and choose the icon's position relative to the
caption. This example places the icon to the left of the text.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

export function makeResetButton(icon: Uint8Array) {
  const doc = Document.New(PageFormat.Letter);
  try {
    const page = doc.Pages[0];
    page.AddTextField({ name: 'name', rect: [72, 700, 272, 724] });
    page.AddPushButton({
      rect: [72, 640, 212, 680], name: 'reset',
      caption: 'Reset', rolloverCaption: 'Clear form', downCaption: 'Clearing',
      icon, iconPosition: 'icon-left-of-caption', action: { type: 'reset' },
    });
    return doc.Save();
  } finally {
    doc.Close();
  }
}
```

`iconPosition` defaults to `'caption-only'` or, for an icon without a
normal caption, `'icon-only'`. With both an icon and a nonempty caption,
choose an explicit layout. An icon with `'caption-only'` or any other
layout without an icon raises `RangeError`. An unknown layout raises `TypeError`.

| `iconPosition` | `/MK /TP` | Layout |
|---|---|---|
| `'caption-only'` | 0 | caption fills the box; no icon |
| `'icon-only'` | 1 | icon fills the box; no caption |
| `'icon-above-caption'` | 2 | caption in a strip along the bottom |
| `'icon-below-caption'` | 3 | caption in a strip along the top |
| `'icon-left-of-caption'` | 4 | icon in a column on the left |
| `'icon-right-of-caption'` | 5 | icon in a column on the right |
| `'caption-over-icon'` | 6 | icon fills the box, caption centred over it |

Layouts 2 and 3 reserve up to 30% of the inner height for the caption,
capped at 14 points. Layouts 4 and 5 give the icon at most half the
inner width and no more than the inner height. The icon is centred and
scaled proportionally. [Widget rotation](#field-styling) turns the whole
layout counter-clockwise inside the same rectangle.

The normal, hover and pressed appearances (`/AP /N`, `/R`, `/D`) share
one icon form, also published under `/MK /I` with fit settings in `/MK /IF`.
Omitted hover and pressed captions default to the normal caption.
Change `button.Action` to replace the activation action or assign
`undefined` to clear it.

#### Choose an activation action

Links, push buttons, field triggers, bookmarks and the document open action share
`PdfAction`. Destinations include local pages (`goto`), external URIs (`uri`),
remote PDFs (`gotoRemote`) and [embedded PDF destinations](#inspect-an-embedded-pdf-destination) (`gotoEmbedded`).
A `launch` action asks the viewer to open a file.
Other actions submit or reset forms, carry JavaScript, invoke a named viewer
command, or [control visibility](#control-layer-and-annotation-visibility).
A `named` action preserves the viewer command name, including vendor-specific
names. For a bookmark that points to a named location, use
[`Dest: { name }`](#read-and-write-outlines-bookmarks).

For a submit button, set `action` to
`{ type: 'submit', url: 'https://example.com/post', format: 'fdf', fields: ['name', 'email'] }`.
Omit `fields` to submit the whole form. Other formats are `'html'`, `'xfdf'` and `'pdf'`.

```ts
page.AddLink({ rect: [10, 10, 110, 30], action: { type: 'javascript', script: 'app.alert(1)' } });
const notes = doc.OptionalContent.AddLayer('Review notes');
page.AddLink({ rect: [10, 40, 110, 60], action: {
  type: 'setOCGState', state: [{ operation: 'toggle', layers: [notes] }], preserveRB: true,
} });
page.AddLink({ rect: [10, 70, 110, 90], action: { type: 'named', name: 'NextPage' } });
page.AddLink({ rect: [10, 100, 110, 120], action: { type: 'hide', targets: ['address.city'], hide: false } });
```

#### Link to an External File

Use `gotoRemote` for a destination in another PDF. Use `launch` for a
file-opening request without a PDF destination. For a file attached to
the current PDF, see [embedded destinations](#inspect-an-embedded-pdf-destination).

```ts
const file = { F: 'report.pdf', UF: '報告 №2.pdf' };
page.AddLink({ rect: [10, 130, 110, 150], action: {
  type: 'gotoRemote', file, dest: { page: 42, view: { type: 'Fit' } }, newWindow: true,
} });
page.AddLink({ rect: [10, 160, 110, 180], action: {
  type: 'gotoRemote', file, dest: { key: '資料' },
} });
page.AddLink({ rect: [10, 190, 110, 210], action: { type: 'launch', file: 'notes.pdf', newWindow: false } });
```

Remote page numbers start at 1 in the target PDF. Page 42 is stored as index 41
even when this document has only one page. A destination can instead use
`{ key: '資料' }` for a PDF string or `{ name: 'Chapter' }` for a PDF name.
The viewer resolves both in the other document. Omit `view` for `Fit`.

Both `gotoRemote` and `launch` accept a path string, exact bytes (`Uint8Array`)
or an `EmbeddedFileSpecification`. Use `UF` for the Unicode path and `F` for a fallback.
Set `newWindow` to `true` for a new window, `false` for the current one, or omit
it for the viewer's preference. This library never opens the file or executes
the action. Viewers may ignore the request. Read a supported request from
`link.Action`. A Windows launch dictionary with just a file path is readable.
Extra platform instructions can leave the action available only through
`link.Dict`.

#### Control Layer and Annotation Visibility

Use `setOCGState` to ask the viewer to switch layers in order. Each
`on`, `off` or `toggle` step needs at least one layer from this document.
Layer handles distinguish layers with identical names. Repeated operands
survive saving. The default `preserveRB: true` respects layer radio groups.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.A4);
const page = doc.Pages[0];
doc.AddPage();
const notes = doc.OptionalContent.AddLayer('Notes');
const artwork = doc.OptionalContent.AddLayer('Artwork');
page.AddLink({ rect: [36, 650, 144, 670], action: {
  type: 'setOCGState', state: [
    { operation: 'off', layers: [notes, artwork] },
    { operation: 'on', layers: [artwork] },
  ],
} });
const next = page.AddLink({
  rect: [36, 610, 144, 630], action: { type: 'named', name: 'NextPage' },
});
const city = doc.Form.AddTextField({ name: 'city', page: 1, rect: [36, 570, 144, 590] });
city.SetActions({ validate: { type: 'hide', targets: ['city', next], hide: false } });

const saved = Document.Open(doc.Save());
const action = saved.Form.Get('city')?.Actions.validate;
if (action?.type === 'hide') console.log(action.hide, action.targets.length); // false 2
```

A `hide` action hides by default. Set `hide: false` to show the targets.
Mix fully qualified field names with indirect annotations attached to
pages of this document. Read `link.Action` or `field.Actions` to inspect
the request without running it. An unsupported action can have an
undefined typed value. See [preserving bookmark actions](#read-and-write-outlines-bookmarks)
when editing a title or a hierarchy.

#### Share a form field across pages

A field owns the value. Each widget draws it at one location. Use one
field for a client name repeated on several pages. Use separate fields
when the answers can differ.

```ts
import { Document } from '@asposefoss/pdf';

export function clientTemplate() {
  const doc = Document.New();
  try {
    doc.AddPage();
    doc.AddPage();
    const field = doc.Form.AddTextField({
      name: 'client.name', page: 1, rect: [72, 700, 300, 728],
    });
    const copy = field.AttachWidget({ page: 2, rect: [72, 600, 300, 628] });
    field.Value = 'Ada Lovelace';
    const both = doc.Save();

    // Remove just the second appearance. Page one still shows the name.
    field.DetachWidget(copy);
    return { both, firstOnly: doc.Save() };
  } finally {
    doc.Close();
  }
}
```

Open `both` and check `doc.Form.Get('client.name')!.Widgets.length`.
It should be 2, and `page.SearchAnnotations('Ada Lovelace')` should find
one match on each page. In `firstOnly` the field still holds that value
and only the first page has a widget.

Pages are 1-based. Use `[left, bottom, right, top]` in PDF points.
The new widget takes its style and actions from the first widget.
Attaching to a merged field separates its original widget into a child
dictionary. Read `field.Widgets` again after that edit or after reopening
the PDF. Pass a dictionary from the current document to `DetachWidget`.

Detaching a nonmember returns `false`. Detaching the last widget throws
`RangeError`. Use [`doc.Form.RemoveField(field)`](#remove-a-field) to delete the entire field.
The original widget retains its accessibility tag. Tag a new widget
separately if the document needs one.

#### Rename fields and place widgets

Use `RenameField` to change a terminal field's full name. Use `PlaceWidget`
to move or resize one of its appearances. This example moves a name box
from the first page to a rotated second page.

```ts
import { Document } from '@asposefoss/pdf';

export function moveNameBox() {
  const doc = Document.New();
  try {
    doc.AddPage();
    doc.AddPage();
    doc.Pages[1].Rotate = 90;
    const form = doc.Form;
    form.AddTextField({ name: 'draft.name', page: 1, rect: [72, 600, 300, 628], value: 'Ada' });
    const { field, opaqueScripts } = form.RenameField('draft.name', 'client.name');
    const hit = form.FindWidgets(1, [60, 590, 310, 640]).find(m => m.field.Dict === field.Dict);
    if (!hit) throw new Error('Name box missing');
    field.PlaceWidget(hit.widget, { page: 2, rect: [72, 400, 300, 428], space: 'visual' });
    return { pdf: doc.Save(), opaqueScripts };
  } finally {
    doc.Close();
  }
}
```

Reopen `pdf` and look up `doc.Form.Get('client.name')`. Its value is still
`'Ada'`. A query on page 2 with the same visual rectangle now finds the box.

- Page numbers start at 1. Rectangles use `[left, bottom, right, top]`
  in PDF user space by default. With `space: 'visual'`, measure from the
  bottom left of the displayed CropBox after page rotation. This changes
  the coordinates only. The widget keeps its own appearance rotation.
- `FindWidgets` returns matches in page annotation order. A widget must
  fit entirely inside the query, including the boundary. Use
  `{ match: 'intersects' }` for any overlap with positive area.
  Moving within a page keeps the annotation slot. Moving across pages
  appends the widget to the destination.
- A dotted name can move a field between groups. Empty components,
  ambiguous source names and collisions with fields or groups fail before
  any edit. Empty groups left behind are removed. A move raises
  `UnsupportedFeatureError` if the destination supplies an inherited
  setting that would change the field and cannot be overridden safely.
- Renaming updates exact targets in reset, submit and visibility actions,
  unsigned signature locks, and recognized calculation and barcode rules.
  `opaqueScripts` counts unrecognized JavaScript actions left unchanged.
  Renaming leaves those scripts unevaluated. Review old names before
  [enabling custom calculations](#enable-custom-calculations-and-formats).

#### Clone a field within or between PDFs

Call `CloneField` on the destination form. Pass a live text field,
checkbox, choice field (combo or list box), or push button. The copy
has its own widget. Value-bearing fields start with the source answer
and can be edited independently. A push button carries its caption and action.

This example takes `client.name` from a template and puts a separate
name box on a blank page. You can close the template before saving.

```ts
import { Document } from '@asposefoss/pdf';

export function copyNameBox(template: Uint8Array) {
  const target = Document.New();
  try {
    target.AddPage();
    const source = Document.Open(template);
    try {
      const field = source.Form.Get('client.name');
      if (!field) throw new Error('Missing client.name');
      const copy = target.Form.CloneField(field, {
        name: 'billing.name', page: 1, rect: [72, 600, 300, 628],
      });
      copy.Value = 'Grace Hopper';
    } finally {
      source.Close();
    }
    return target.Save();
  } finally {
    target.Close();
  }
}
```

Pass `clientTemplate().both` from [the shared field example](#share-a-form-field-across-pages).
Reopen the result and check that `billing.name` has one widget and the value
`'Grace Hopper'`. The source still shows Ada Lovelace on both pages.

To copy within a PDF, pass a field from the destination document itself.
Choose an unused full name and an existing 1-based page. The rectangle
uses the same [PDF or visual coordinates](#rename-fields-and-place-widgets)
as `PlaceWidget`. By default the first widget supplies the style. For a
shared field, use `widget: field.Widgets[1]` to choose its second widget.
Use [`AttachWidget`](#share-a-form-field-across-pages) for a shared answer.

The copy includes inherited settings, options and appearance resources.
When font names collide, the importer assigns a free name to the incoming
font. Recognized field references in copied actions follow the clone.
References to other fields in the same document can stay local. Across
PDFs only the selected field and its page are mapped. Review custom
JavaScript and calculations that depend on other fields before use.
The destination receives no source pages or accessibility tags.

#### Split shared widgets into independent fields

Use `form.SplitWidgets(fieldOrName, page)` when the same field needs
different answers on different pages. Pass `clientTemplate().both` from
[the shared field example](#share-a-form-field-across-pages) to this function.

```ts
import { Document } from '@asposefoss/pdf';

export function separateClients(bytes: Uint8Array) {
  const doc = Document.Open(bytes);
  try {
    const form = doc.Form;
    const original = form.Get('client.name');
    if (!original) throw new Error('Missing client.name');
    const [second] = form.SplitWidgets(original, 2);
    if (!second) throw new Error('No shared widget to split on page 2');

    original.Value = 'Grace Hopper';
    second.Value = 'Katherine Johnson';
    return { pdf: doc.Save(), secondName: second.FullName };
  } finally {
    doc.Close();
  }
}
```

Reopen `pdf`. Page one shows Grace Hopper under `client.name`. Page two
shows Katherine Johnson under `client.name_p2`. Use `form.Get(secondName)`
to retrieve the new field even if the template already used that name.

- The page number is 1-based. Each selected widget becomes a sibling
  field under the same parent. The returned array follows `field.Widgets`
  order. Existing field and group names are reserved, so collisions use
  `client.name_p2_2`, `client.name_p2_3` and so on.
- Widgets on other pages keep sharing the original field. If every widget
  is on the selected page, the first keeps the original name. A field
  with one widget or none on that page returns `[]`.
- The widgets keep their page positions, tab order and structure links.
  Text and choice appearances are regenerated from the current value.
  Checkbox export values follow their widgets. A failure during preparation
  leaves the original field tree unchanged.

#### Remove a field

Use `form.RemoveField(field)` or pass an exact full name such as
`'client.phone'`. A terminal field owns one answer and can have widgets
on several pages. Removing the field deletes all those widgets.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
doc.AddPage(PageFormat.Letter);
const form = doc.Form;
const phone = form.AddTextField({
  name: 'client.phone', page: 1, rect: [72, 650, 252, 674],
});
phone.AttachWidget({ page: 2, rect: [72, 650, 252, 674] });
form.AddTextField({ name: 'client.city', page: 1, rect: [72, 600, 252, 624] });

console.log(form.RemoveField(phone)); // true
console.log(form.RemoveField('client.phone')); // false
const saved = Document.Open(doc.Save());
console.log(saved.Form.Fields.map(f => f.FullName)); // ['client.city']
saved.Close();
doc.Close();
```

The first call removes both phone boxes without painting their values on
the pages. The `client` branch remains because it still contains `city`.
Removing that last child also prunes the empty branch. The operation
removes the field and pruned parents from the calculation order and clears
structure references to the deleted widgets. Read `form.Fields` again to see the updated list.

An unknown name, a parent group name, a previously removed handle or a
handle from another document returns `false` without changes. A stale
handle cannot remove a new field that reuses the same name.

- To keep the answer and remove just one of several boxes, use
  [`field.DetachWidget(widget)`](#share-a-form-field-across-pages).
- To keep a static appearance, use [`field.Flatten()`](#flatten-annotations-and-forms).
- A standalone save omits unreachable objects. An incremental save retains
  earlier revisions. Review calculations and scripts that refer to the old name.

For a signed approval, use [`PreviewSignatureEdit` and `ClearSignature`](#clear-an-approval-signature)
to check locks and the effect on other signatures and timestamps. The
general `RemoveField` operation skips that signature preflight.

See [how removal affects tags](#remove-or-flatten-a-tagged-widget) and
[how to prune unused form resources](#prune-unused-form-resources).

#### Edit a hybrid form

In a hybrid PDF, adding, filling or removing AcroForm fields and importing
FDF or XFDF leave the XFA packets unchanged. A successful import can
therefore leave an XFA viewer showing the old answer. Removing the last
AcroForm field can still leave the XFA field and its data in the file.

After saving, reopen the PDF and compare `doc.Form.Get(name)?.Value` with
the corresponding entry in `doc.GetXfaDatasetFields()`. Match by the
template's binding. An AcroForm name need not equal an XFA data path.
Use [native writes](#write-saved-xfa-dataset-fields) to update saved XFA
answers. If you plan to [convert the form](#convert-an-xfa-form-to-an-acroform),
convert **before** editing the AcroForm. A bound dataset value can
overwrite the matching AcroForm answer. Check `report.xfaRemoved`
before relying on the AcroForm as the only remaining representation.

#### Field styling

Every creation entry point takes the same styling keys, and `Field.SetStyle`
applies them to a field that is already in the document:

```ts
// Style at creation.
doc.Pages[0].AddTextField({
  rect: [72, 700, 300, 722], name: 'email',
  backgroundColor: [0.97, 0.97, 1],                    // /MK /BG
  borderColor: [0.2, 0.2, 0.6],                        // /MK /BC
  borderWidth: 1, borderStyle: 'beveled',              // /BS /W, /BS /S
  font: 'Helvetica', fontSize: 11, textColor: [0, 0, 0], // /DA
});

// Restyle a field that was already there.
doc.Form.Get('signature.name')!.SetStyle({
  borderColor: [1, 0, 0], borderStyle: 'dashed', dashPattern: [4, 2],
});

// Turn a field's contents inside its unchanged rectangle (/MK /R).
doc.Form.Get('spine.label')!.SetStyle({ rotate: 90 });
```

`borderStyle` is one of `'solid'`, `'dashed'`, `'beveled'`, `'inset'` or
`'underline'`, and all five are drawn into the generated `/AP` rather than left
for a viewer to interpret. Colours are RGB triples in 0..1; `null` paints
nothing (the specification's empty colour array), which is how a push button's
default grey face is suppressed. An absent key is left unchanged — `SetStyle`
with only `textColor` keeps the existing face, size, border and background.

`textColor` also colours a checkbox's check and a radio button's fill mark, which are
drawn in the `/DA` colour.

`rotate` is a counter-clockwise quarter turn — `0`, `90`, `180` or `270` — of
the field's contents inside its unchanged `/Rect`. The appearance is composed in
the turned box, so a 200×50 field rotated 90° wraps and aligns its text against
the 50×200 edges a reader actually sees. It applies to every field type.

#### Align field text vertically

Pass `valign` when you generate an appearance or flatten a field. This
example places the same value at three heights in editable text boxes.

```ts
import { Document } from '@asposefoss/pdf';

export function compareFieldAlignment() {
  const doc = Document.New();
  try {
    doc.AddPage();
    const form = doc.Form;
    const positions = ['top', 'center', 'bottom'] as const;
    positions.forEach((valign, i) => {
      const x = 60 + 160 * i;
      const field = form.AddTextField({
        name: valign, page: 1, rect: [x, 600, x + 140, 680],
        value: 'High jump', fontSize: 16, borderColor: [0, 0, 0],
      });
      field.GenerateAppearance({ valign });
    });
    return doc.Save();
  } finally {
    doc.Close();
  }
}
```

`'top'` and `'bottom'` leave room for ascenders and descenders inside
the padded border. `'center'` centers that font metric box. Omit `valign`
to keep the original optical centering. Short boxes give up padding
first, then clip oversized text. Alignment follows the widget's rotation.

The option applies to single-line text, comb rows and combo box labels.
Multiline text starts at the top. Rich text and lists keep their own layout.

The saved PDF retains the generated appearance. Editing a value or style
regenerates it, so apply `valign` after the last edit. For a calculated
field, call `doc.Form.Recalculate()` first, generate the appearance and
save without another calculation pass. For a common setting,
use `doc.Form.GenerateAppearances({ valign: 'top' })`. Flattening also
regenerates appearances. Pass the option directly to
`field.Flatten({ valign: 'bottom' })` or combine it with formatting in
`doc.FlattenForm({ format: true, valign: 'center' })`.

### Recalculate and Format a Filled Form

A form's totals, number formats and input rules are field scripts, and the
library never runs a JavaScript engine. By default it recognises Acrobat's
17 standard AForm functions (`AFSimple_Calculate`, `AFNumber_Format`,
`AFPercent_Format`, `AFDate_FormatEx`, `AFSpecial_Format`, `AFRange_Validate`
and their keystroke checks) when a script is exactly one such call with literal
arguments, and implements them natively. Every piece is opt-in:

```ts
const doc = Document.Open(bytes);
doc.Form.Get('qty')!.Value = '3';
const calc = doc.Form.Recalculate();        // AFSimple_Calculate fields, in /CO order
const problems = doc.Form.CheckValues();    // values the form's own rules reject
doc.Form.EnforceRules = true;               // from now on, Value refuses them (RangeError)
doc.FlattenForm({ format: true });          // draw "$1,234.50", not "1234.5"
```

`Recalculate` runs `/AcroForm /CO` once, in order, as Acrobat does, and reports
what it changed, any calculate script it could not recognise, and any
calculated field `/CO` does not list. `field.FormattedValue` reads a formatted
value without drawing anything. The stored `/V` stays raw.

[Imported worksheet calculations](#worksheet-calculations-in-a-viewer) run in
a supporting PDF viewer. `Form.Recalculate()` reports these generated scripts
in `unrecognised`, including with `customScripts: true`. Setting a field's
`Value` in TypeScript leaves dependent worksheet totals unchanged.

#### Recalculate form fields on save

Pass `doc.Save({ recalculate: true })` to update calculated values and their
appearances before refreshing barcodes. The same option works with `SaveAsync`
and `WriteTo`, including incremental saves. `mergePdfFiles` applies it to the
merged output. Omit the option or set it to `false` to skip calculation.

For example, suppose an invoice lists `total` in `/CO` with the calculation
`AFSimple_Calculate("SUM", "subtotal, tax")`. This function updates the
subtotal and stops the save if a calculation fails or is missing from `/CO`.

```ts
import { Document } from '@asposefoss/pdf';

export function saveInvoice(template: Uint8Array) {
  const doc = Document.Open(template);
  try {
    const subtotal = doc.Form.Get('subtotal');
    if (!subtotal) throw new Error('Missing subtotal');
    subtotal.Value = '125';
    return doc.Save({
      recalculate: {
        onReport(report) {
          if (report.unrecognised.length || report.notInOrder.length)
            throw new Error('Review invoice calculations');
        },
      },
    });
  } finally {
    doc.Close();
  }
}
```

With a tax value of `'5'`, reopen the result and check that `total` holds
`'130'`. Calculation changes the live AcroForm as well as the saved PDF.
For a total defined in XFA, use [conversion events](#evaluate-xfa-events-during-conversion).

The standard pass visits each listed field once in `/CO` order. Even in a
cycle, a formula reads the values available at its turn. Unlisted calculations
stay unchanged. Standard arithmetic counts nonnumeric inputs as zero.
Set `recalculate: { customScripts: true }` to
[follow dependencies and evaluate supported custom expressions](#enable-custom-calculations-and-formats).
That mode also visits unlisted fields and reports cycles. Both modes accept
`maxOperations` and `maxDepth` with the limits described below.

A failed formula keeps its previous value. Other changes still save unless
you throw from `onReport`. This synchronous callback receives one
`RecalculateReport` before barcode refresh. Throwing stops publication.
Completed changes remain in the open document.

Signed, AppendOnly and encrypted inputs reject automatic calculation with
`UnsupportedFeatureError` before any edits, even with `incremental: false`.
To calculate before signing, call `Form.Recalculate()` and review its report
before calling `Sign`. Signing itself skips automatic calculation.

#### Enable custom calculations and formats

Enable `customScripts` separately for calculation and display. This invoice
applies a 10% discount for more than ten units. Setting the actions alone
leaves the total unchanged.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const form = doc.Form;
form.AddTextField({ name: 'Qty', value: '12', page: 1, rect: [36, 720, 140, 744] });
form.AddTextField({ name: 'Price', value: '10', page: 1, rect: [36, 680, 140, 704] });
const total = form.AddTextField({ name: 'Total', page: 1, rect: [36, 640, 140, 664] });
doc.SetJavaScript('pricing', 'function price(q, p) { return q > 10 ? q * p * 0.9 : q * p; }');
total.SetActions({
  calculate: { type: 'javascript', script: "event.value = price(getField('Qty').value, getField('Price').value);" },
  format: { type: 'javascript', script: "event.value = '$' + Number(event.value).toFixed(2);" },
});
const options = { customScripts: true };
const report = form.Recalculate(options);
for (const failure of report.unrecognised) {
  console.warn(failure.field, failure.reason);
}
console.log(total.Value, total.GetFormattedValue(options));
form.GenerateAppearances({ format: true, ...options });
const pdf = doc.Save();
doc.Close();
```

The stored value is `"108"` and the display value is `"$108.00"`.
This new form has no calculation order, so `report.notInOrder` includes
`Total` even though custom mode computed it. With default options,
`Recalculate()` leaves the unlisted total alone and `FormattedValue`
does not interpret the custom format.

During custom recalculation, each field first computes the dependencies it reads,
including native `AFSimple_Calculate` calls. Each field is attempted once.
Independent calculations start in `/CO` order, followed by unlisted fields
in form order. `notInOrder` still identifies those fields. A failed
calculation keeps its old value and appears in `unrecognised` with its script
and reason. A cycle marks its members with `cycle`. A total that needs a
failed result gets `dependency` and keeps its previous value too.
Independent successes are retained. Formatting reads stored values without
recalculating. A failed format returns `undefined` and appearance generation
falls back to the stored value. Validation and keystroke checks continue to
use the standard AForm rules.

Pass `{ format: true, customScripts: true }` to `FlattenForm`, `Field.Flatten`
or `Field.GenerateAppearance` to include custom formatting there too.

The interpreter accepts the following syntax.

- Use `var x = expression`, assignments (`=`, `+=`, `-=`), `if` and `else`,
  blocks, and `event.value` for the action's input and output. Separate
  statements with semicolons. Only the final assignment to the event is
  published. Scripts cannot write other fields.
- Expressions support finite numbers, booleans, quoted strings, parentheses,
  arithmetic (`+ - * / %`), comparisons, equality, `!`, `&&`, `||` and
  `condition ? yes : no`. The `+` operator joins strings if either operand
  is a string. `getField(name)` and `this.getField(name)` require an exact,
  unique field name. Use `.value` for a scalar (numeric text becomes a number)
  or `.valueAsString` to preserve text such as `"007"`.
- Use `Number`, `String`, `AFMakeNumber` (zero on invalid input),
  `toUpperCase()`, `toLowerCase()`, first literal `replace(old, replacement)`
  without dollar substitutions, and numeric `toFixed(digits)`. A single
  fixed-point conversion such as `util.printf('%,0.2f kg', event.value)`
  supports separator styles 0–4 and 0–100 decimal places.
- A document script can supply named `function` declarations with parameters,
  local variables and a scalar `return`. An entry containing other top-level
  statements supplies no helpers. Duplicate helper names are ambiguous.
  String arrays support indexing and the specific loop
  `for (var i = 0; i < names.length; i++)`. General loops, recursion, dynamic
  property access and host APIs are unavailable.

The default and maximum `maxOperations` is 100,000 per call, shared by all
fields. Source length, syntax, evaluation steps and string processing count
toward that limit. The default and maximum `maxDepth` is 64 for nesting,
including helper calls and field dependencies. Both accept smaller positive
integers. PDF load limits still apply separately.

### Read Saved XFA Dataset Fields

Use `doc.GetXfaDatasetFields()` to list saved answers in dataset order.
It reads a single XDP stream or a PDF array of packet names and streams.
Every `dataPath` starts below `xfa:data`. Count same-named siblings from
zero at **each** step, even when two rows have identical text.

```ts
import { Document } from '@asposefoss/pdf';

export function readOrder(bytes: Uint8Array) {
  const doc = Document.Open(bytes);
  try {
    return doc.GetXfaDatasetFields().find(
      field => field.dataPath === 'order[0].row[1].part[0]',
    );
  } finally {
    doc.Close();
  }
}
```

For two rows containing `R&D`, this selects the second row. The result
includes `value` (a string, possibly empty, or an ordered string array for
multiple selections) and `boundNames` (zero or more indexed template names
in template order). Use the **data path** for writes. The template's
Scripting Object Model (SOM) name can include extra containers or a
different occurrence index. For example, in the [W-9 fixture](test/fixtures/xfa/PROVENANCE.md)
the datum `topmostSubform[0].f1_01[0]` binds to
`topmostSubform[0].Page1[0].f1_01[0]`.

Bindings include implicit names, global bindings and indexed data
references, including a final `[*]` on a repeating subform. A dataset
without a template still supplies values with empty `boundNames` arrays.
If there are no saved values, the method returns `[]`. Malformed XML needed for the read raises
`PdfParseError`. Template defaults and [saved calculations](#recover-saved-xfa-values)
from the separate `form` packet are outside this list.

### Write Saved XFA Dataset Fields

This order already has a second row and a `photo` element. Supply the
original PNG bytes. The image setter encodes them as base64 and stores
the MIME type on the element.

```ts
import { Document } from '@asposefoss/pdf';

export function updateOrder(bytes: Uint8Array, png: Uint8Array) {
  const doc = Document.Open(bytes);
  try {
    const fields = doc.GetXfaDatasetFields();
    const part = fields.find(f => f.dataPath === 'order[0].row[1].part[0]');
    const photo = fields.find(f => f.dataPath === 'order[0].photo[0]');
    if (!part || !photo) throw new Error('Order template is missing a field');
    doc.SetXfaDatasetValue(part.dataPath, 'Green < A&B');
    doc.SetXfaDatasetImage(photo.dataPath, png, 'image/png');
    return doc.Save();
  } finally {
    doc.Close();
  }
}
```

Call `readOrder` on the returned bytes. The second part now reads
`'Green < A&B'`, with the first row unchanged. Reading the photo returns
the base64 text. Both setters preserve the other packets and support
incremental saves with `doc.Save({ incremental: true })`.

| Input | Result |
|---|---|
| Existing leaf | Write scalar text or an inline image. A single plain `<value>` wrapper also accepts text. |
| Missing path or group | `RangeError`. The setters only replace existing values. |
| Multiple selections, structured content or an image inside a value wrapper | `UnsupportedFeatureError`. |
| Invalid XML characters in text or invalid image MIME type | `TypeError`. Supply a type such as `image/png`. |
| Malformed XML or duplicate datasets packets on write | `PdfParseError`. |
| Document limit exceeded | `ResourceLimitError`. The failed write leaves the previous data intact. |

Each setter changes only the native dataset. Earlier successful calls
remain in the open document if a later call fails. In a hybrid PDF the
matching AcroForm value and its widget appearance stay unchanged. Request
[a fresh dynamic preview](#read-dynamic-xfa-pages) after an edit, or
[convert the updated data](#convert-an-xfa-form-to-an-acroform) to make
AcroForm fields.

### Read Dynamic XFA Pages

When a PDF shows a single “Please wait…” page, `doc.GetXfaPages()` can
lay out the dynamic form for text extraction and rendering. The source
packets, `doc.Pages` and the saved PDF keep their original contents.

```ts
import { Document } from '@asposefoss/pdf';
import { readFileSync, writeFileSync } from 'node:fs';

const doc = Document.Open(readFileSync('dynamic.pdf'));
const projected = doc.GetXfaPages();
for (const page of projected.length ? projected : doc.Pages) {
  console.log(page.Number, page.GetText());
  writeFileSync(`page-${page.Number}.png`, page.ToImage());
}
```

The array starts at index `0`. Each sheet's `Number` starts at `1` in layout
order, independently of the source PDF page numbers. The read-only sheets
also support `ToPixels()`. Visible field appearances are part of the projected
page content, including each part of a field split across pages.

The result is a cached snapshot. Call `GetXfaPages()` again after
`SetXfaDatasetValue()` or `SetXfaDatasetImage()` to see the updated layout.
Previously returned sheets keep their old contents. Projection uses the
converter's default layout rules without running form events. Look for
`/NeedsRendering` set to true and an empty AcroForm field list. Ordinary
PDFs, hybrids with fields and layouts with no placeable body return an
empty array. A master background alone cannot replace the placeholder.
A [barcode](#render-linear-xfa-barcodes) can qualify even with no visible text.
Load limits still apply and can raise `ResourceLimitError`.

Projection can omit unsupported fields. To investigate missing content,
[convert a fresh copy](#convert-an-xfa-form-to-an-acroform) and inspect
`skipped`. Saving the original document preserves its PDF pages.

#### Resolve local XFA prototypes

Projection, conversion and dataset binding resolve local `use` and
`usehref` references before expanding repeated rows. In this template
fragment, both fields inherit the text control and height. Only the second
overrides the width.

```xml
<proto>
  <field id="priceStyle" w="90pt" h="20pt"><ui><textEdit/></ui></field>
</proto>
<field name="UnitPrice" use="#priceStyle"/>
<field name="Total" usehref=".#priceStyle" w="120pt"/>
```

A nonempty `use` takes precedence. Paths can select children by name or
tag and zero-based index, as in `usehref=".#som($template.#subform.styles.price[1])"`.
The target must have the same element type. The referring field keeps its
own name and ID. A local list replaces the corresponding inherited list.
Declaring child boxes in a subform replaces its inherited boxes. Missing
targets, external references and cycles stop inheritance at that link.
No external document is fetched.

### Convert an XFA Form to an AcroForm

Use `doc.ConvertXfaToAcroForm()` to create editable fields from a template
and reconcile matching fields in a hybrid PDF. Conversion edits the open
document. Keep the input bytes if you need to try another set of options.

#### Recover saved XFA values

For a text or numeric field, the converter looks for the current answer
in this order. The first available value wins.

| Source | When it applies |
|---|---|
| Bound `datasets` value | Even an explicit blank or `'0'` counts. |
| Existing hybrid AcroForm `/V` | Includes an inherited value when the dataset has no answer. |
| Successful calculation | Only with [event evaluation](#evaluate-xfa-events-during-conversion) enabled. |
| Saved scalar in the XFA `form` packet | Match the exact indexed field instance, including placeholders in the count. |

For a newly created field the template value supplies the reset default
(`/DV`). A saved total belongs in `/V`. An empty choice or checkbox datum
supplies no selection and leaves an existing hybrid selection alone.
For a nonempty checkbox answer, the converter compares it with the on-state.

#### Evaluate XFA events during conversion

An invoice contains quantity `3`, price `11` and an old total of `22` in
its `form` packet. Its total field has the calculation
`this.rawValue = quantity.rawValue * price.rawValue`. Run this function
twice on the **original** bytes. With no explicit answer for the total,
the default call recovers `'22'` and `convertInvoice(bytes, true)` produces
`'33'`. Both calls preserve an explicit dataset total of `'0'`.

```ts
import { Document } from '@asposefoss/pdf';

export function convertInvoice(bytes: Uint8Array, evaluateEvents = false) {
  const doc = Document.Open(bytes);
  try {
    const report = doc.ConvertXfaToAcroForm({ evaluateEvents });
    for (const item of report.skipped) {
      if (item.what === 'event') console.warn(item.name, item.event, item.reason);
    }
    const total = doc.Form.Get('form[0].Page[0].total[0]')?.Value;
    return { total, report, pdf: doc.Save() };
  } finally {
    doc.Close();
  }
}
```

`await doc.ConvertXfaToAcroFormAsync(options)` accepts the same options.
Evaluation affects the conversion only. It leaves native packets unchanged
when retained. The interpreter supports a subset of JavaScript and FormCalc
expressions on body fields and subforms.

1. **Initialize** can change visibility or a repeated row count, for
   example `_Row.setInstances(3)` within the template's occurrence limits.
2. **Calculate** resolves field dependencies, arithmetic and comparisons.
   FormCalc supports `If`, `Sum` and `Count`. Use a wildcard directly in an
   aggregate, as in `Sum(Row[*].amount)`.
3. **Form ready** can use a result in a layout decision such as
   `this.presence = total.rawValue > 0 ? "visible" : "hidden"`. If the
   row count changes, calculations run again before pagination.

Each layout phase visits its starting set of owners once. A change that
would remove a hybrid field or shift a surviving owner's indexed name
keeps the previous rows. Interactive events such as clicks are outside
conversion. A rejected operation, unsupported script or dependency cycle
leaves the prior result available. Check `report.skipped` for the indexed
owner, phase and reason.

`maxEventOperations` (100,000) limits work across the conversion's events.
`maxEventDepth` (64) bounds expression and dependency nesting. These
defaults are also ceilings. A depth failure can leave independent
calculations running. Exhausting the work budget stops further evaluation.
Document load limits still raise `ResourceLimitError`.

#### Review the converted fields and pages

Inspect `report.fields` and `report.skipped` together before distributing
the result. Check `warnings` for template corrections and page replacement.

| Field route | What to expect after reopening |
|---|---|
| `positioned` | A new field with a widget and appearance. `page` is 1-based. A split text field can have several widgets. |
| `bare` | A new field without a widget. Read or fill it with `doc.Form` and export its data. |
| `reconciled` | An existing field matched by indexed name. Its widget geometry stays in place. Check for a refused value in `skipped`. |

`dataOnly` flags a result with fields but no newly positioned field or
painted body. Existing hybrid pages and widgets can still be visible.
An empty field list can also describe a dynamic page containing only
text or [linear barcodes](#render-linear-xfa-barcodes).

For a dynamic form, `pagesCreated` counts the pages that replace the
placeholder and `chromePages` counts pages painted with template content.
This includes supported text, lines, rectangles, barcodes, captions, borders,
fills and master content. Check `what: 'chrome'` for missing or approximate
drawing, such as unsupported fills or images. Paintable body text can
qualify without widgets. Master labels alone leave the placeholder in place.

Check **`report.xfaRemoved`** before assuming the PDF contains only an
AcroForm. By default conversion drops `/XFA` and `/NeedsRendering` when
it creates a field or successfully paints a qualifying dynamic body.
Reconciling existing widgets alone leaves the packets in place.
Pass `{ removeXfa: false }` to retain them. Subsequent AcroForm edits
do not update those packets.

Conversion keeps fields editable. For a static copy, review the widgets
and [flatten their appearances](#flatten-annotations-and-forms) separately.
Bare fields have no widget to paint.

A signature field, including an unsigned placeholder, causes
`UnsupportedFeatureError` before conversion. For PDF/A output, convert
XFA first and review the fields before calling `ConvertToPdfA`, which
can discard the packets.

### Render Linear XFA Barcodes

Dynamic [projection](#read-dynamic-xfa-pages) and conversion paint vector
bars in the field's edit region. A barcode can be the only content on a
new page. In that case `pagesCreated` can be positive with an empty
`fields` array. The bars are page content. They create no editable widget
and conversion leaves existing hybrid pages in place.

| XFA `<barcode>` type | Encoding |
|---|---|
| `code128`, `code128A`, `code128B`, `code128C` | Automatic Code 128 or a fixed character set. |
| `code3Of9`, `code39` | Code 39 uppercases ASCII letters for encoding. `wideNarrowRatio` accepts 2 through 3 and defaults to 3. |
| `ean13`, `ean8`, `upcA` | EAN-13, EAN-8 or UPC-A. |

Use an existing dataset path to [change the value](#write-saved-xfa-dataset-fields)
before requesting a new snapshot. The current scalar wins over the template
default. An explicitly empty value stays empty. For a calculated symbol,
request [conversion events](#evaluate-xfa-events-during-conversion).
Check `report.skipped` for `what: 'field'` and the reason when a barcode
has invalid data, an unsupported type or a sizing error.

The bars start at the left edge. Set a positive `moduleWidth` for the
narrowest unit, for example `moduleWidth="0.3mm"`. The symbol shrinks
if its requested width exceeds the edit region.
Leave clear space on both sides for scanning. The readable line normally
appears below the bars. Set `textLocation="above"` to move it or
`"none"` to hide it. With the line hidden, check the rendered pixels
because `GetText()` cannot read the bars.

### Import and Export Form Data (FDF / XFDF)

Export current AcroForm values and import them into matching fields.
On a [hybrid form](#edit-a-hybrid-form), both formats leave the XFA
packets alone. `report.imported` confirms only the AcroForm updates.

```ts
const doc = Document.OpenFile('form.pdf');
doc.Form.Get('name')!.Value = 'Ada';

const xfdf = doc.ExportXfdf({ file: 'form.pdf' });   // or ExportFdf()

const other = Document.OpenFile('form.pdf');
const report = other.ImportXfdf(xfdf);               // or ImportFdf()
report.imported;  // ['name']
report.skipped;   // [{ name, reason }] — unknown fields and rejected values
```

Annotations travel through the same pair of files, opt-in on both sides:

```ts
const xfdf = doc.ExportXfdf({ annotations: true });

const report = other.ImportXfdf(xfdf, { annotations: true });
report.importedAnnots;  // [{ page, subtype, name }] — page is 0-based
report.skippedAnnots;   // [{ page?, subtype?, reason }]
```

Each annotation is added to the page index it carries, replacing any annotation
already on that page with the same `/NM` — so importing the same file twice
leaves one copy, not two. Widget annotations are never carried this way; they
are form fields and travel as `/Fields`. Popup and reply (`/IRT`) links resolve
on the annotation's page. Updating a named annotation keeps its existing
replies attached, and a reply can be imported separately from its parent.

By default, exports skip empty fields and ignore the PDF's `NoExport` flag.
Use `includeEmpty: true` to include empty values or [`respectNoExport: true`](#exclude-fields-from-form-data-exports)
to exclude flagged fields. Signature and push button fields are always omitted. Import sets values
through the same path as `Field.Value`, so appearance streams are regenerated and
invalid values are rejected — a rejected field is reported in `skipped` and left
untouched rather than throwing. Only a container that cannot be read at all (a
bad `%FDF-` header, malformed XML, a missing `/Root`) raises `PdfParseError`.
The data file's `/F` source reference and `/ID` are surfaced on the report as
`sourceFile` / `sourceId`, but are not enforced — comparing them is the caller's
policy.

#### Exclude fields from form data exports

Set `exportable: false` when creating a field, or set `field.Exportable = false`
on an existing field. This sets the PDF's `NoExport` flag. Pass
`respectNoExport: true` to each export that should honor it.

```ts
import { Document } from '@asposefoss/pdf';

export function exportAnswers() {
  const doc = Document.New();
  try {
    doc.AddPage();
    const form = doc.Form;
    form.AddTextField({ name: 'name', page: 1, rect: [72, 700, 300, 722], value: 'Ada' });
    form.AddTextField({
      name: 'review', page: 1, rect: [72, 660, 300, 682],
      value: 'Check spelling', exportable: false,
    });
    const options = { respectNoExport: true };
    return {
      pdf: doc.Save(),
      json: doc.ExportJson(options),
      xml: doc.ExportXml(options),
      fdf: doc.ExportFdf(options),
      xfdf: doc.ExportXfdf(options),
    };
  } finally {
    doc.Close();
  }
}
```

All four data files contain only `name`. The PDF still contains both fields
and their values. **Filtering does not redact the PDF.** The Node.js file
helpers accept the same option. Omitting `respectNoExport` or passing `false`
keeps the previous behavior, including flagged fields that have values.
`includeEmpty: true` only adds empty fields allowed by the selected policy.

`field.Exportable` reads the inverse of the effective `NoExport` bit,
including inherited flags. Set it to `true` to clear the bit for that field
alone. The [field inventory](#export-an-acroform-field-inventory) always
lists every field and reports the bit as `noExport`. Filtering applies to
field data only. It leaves imports and optional annotation exports unchanged.

### Export an AcroForm Field Inventory

Use `doc.ExportFieldInventory()` to describe a template before collecting
answers. The result is a plain object with `version: 1` and one entry per
terminal field in form-tree order. Each entry includes its local `name`,
qualified `fullName`, `type`, numeric `flags`, and the effective `readOnly`,
`required` and `noExport` flags. A PDF without a form returns an empty list.

```ts
const inventory = doc.ExportFieldInventory();
for (const field of inventory.fields) {
  if (field.type === 'choice') {
    for (const option of field.options)
      console.log(field.fullName, option.display, option.export);
  }
}
```

Text entries include the effective `maxLen` (0 means unlimited), `multiline`,
`password`, `comb`, `fileSelect`, `richText` and the [editing flags](#set-text-editing-flags)
`doNotSpellCheck` and `doNotScroll`. Choice entries carry `combo`, `editable`,
`multiSelect` and [ordered options](#edit-combo-box-and-list-box-options). A choice labelled “California” can export
“CA”. Checkbox and radio entries list their export strings. Pushbuttons,
signatures and unknown field kinds also appear. The snapshot contains no
current answers, and changes to it and the PDF are independent.

### Validate AcroForm Answers with JSON Schema

`doc.ExportAnswerSchema()` returns a Draft 2020-12 schema. Answer keys are
literal fully qualified field names, including any dots. For a form with a
required text field named `person.name`, a checkbox named `agree`, and a
multiselect named `tags` with exports `a` and `c`, a service can do this:

```ts
const schema = doc.ExportAnswerSchema();
const answers = { 'person.name': 'Ada', agree: false, tags: ['a', 'c'] };
// validator is the application's Draft 2020-12 JSON Schema validator.
if (validator.validate(schema, answers)) {
  const form = doc.Form;
  for (const [key, value] of Object.entries(answers)) form.Get(key)!.Value = value;
}
```

The schema rejects unknown keys and requires each editable required key to
be present. Read-only fields, pushbuttons, signatures and unknown field
types are excluded. Editable no-export fields can receive answers. Choices
use export strings. Editable combos accept free text, multiselects accept
a single string or an array, and radio groups accept `"Off"` to clear them.
Text length hints remain available through `ExportFieldInventory()`.
The schema checks structural assignments. Enabled AForm validation rules
and paper barcode capacity are checked when the PDF is filled.

### Fill a PDF Template from Records

`doc.FillFormRecords(records, options?)` snapshots an unsigned AcroForm
template once. Each record starts from that snapshot, including the
template's current values and `Form.EnforceRules` setting. The default
output is a lazy iterator of independent documents. A generator can feed
one row at a time. This example uses a reusable array to demonstrate
both output modes. Supply a fresh generator for each pass over a one-shot
source.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';
import { writeFileSync } from 'node:fs';

const template = Document.New(PageFormat.Letter);
const form = template.Form;
form.AddTextField({ name: 'client.name', page: 1, rect: [36, 720, 300, 744] });
form.AddCheckbox({ name: 'paid', page: 1, rect: [36, 680, 56, 700] });
form.AddTextField({ name: 'client.note', page: 1, rect: [36, 640, 300, 664] });
const rows = [
  { 'client.name': 'Ada', paid: true, 'client.note': 'Pickup' },
  { 'client.name': 'Ben', paid: false, 'client.note': null },
];
let n = 0;
for (const receipt of template.FillFormRecords(rows)) {
  writeFileSync(`receipt-${++n}.pdf`, receipt.Save());
  receipt.Close();
}

const combined = template.FillFormRecords(rows, {
  output: 'combined',
  keepFields: ['client.note'],
});
writeFileSync('receipts.pdf', combined.Save());
combined.Close();
template.Close();
```

By default all fields are flattened. `keepFields` retains only the listed
terminal fields with their original flags. Use exact full names, including
dots. An unknown keep name raises `RangeError`. In the combined example
the two notes are independent fields named `client.note` and
`client.note_2`. The usual `Document.Merge` rules apply, including skipping
occupied suffixes and preserving custom scripts verbatim. Check references
in those scripts if fields are renamed. A retained field needs a widget on
a template page for the merge to copy. Combined output consumes the whole
iterable in order and creates a new document with the usual merge defaults,
including no inherited encryption. An empty input yields no separate
documents or a combined document with zero pages.

| Record value | Effect on a matching field |
| --- | --- |
| Missing property or `undefined` | Keep the value from the template. |
| `null` | Clear text or choice selection, uncheck a checkbox, or turn a radio group off. |
| String | Set text or select a choice or radio export. |
| Finite number | Write its decimal string to a text field. |
| Boolean | Set a checkbox. |
| Array of strings | Select exports in a multi-select list. |

Only own properties matching a field are read. Extra columns are ignored.
Replacing text also removes old rich text. If a field rejects a value,
processing stops with the one-based record number and field name.
Previously yielded documents remain usable. Duplicate full field names,
signed templates and templates without AcroForm fields are unsupported.

**Check the template before streaming records.** The method validates
`keepFields` and template eligibility before requesting the first row.
Any remaining XFA packet blocks filling. After [conversion](#convert-an-xfa-form-to-an-acroform),
check `report.xfaRemoved` and the inventory of editable fields. Reconciling
a hybrid's existing fields alone can leave XFA in place.

**Calculate before flattening.** Filling records does not run the form's
calculation actions. To compute each row's totals, use separate output
and keep the inputs and calculated fields. Call
[`receipt.Form.Recalculate(options)`](#enable-custom-calculations-and-formats)
on each copy, inspect the report and then flatten or save it.

### Import and Export Form Data as JSON

Use [`respectNoExport: true`](#exclude-fields-from-form-data-exports) to skip flagged fields and their options.

JSON has types, so each field travels with its type and its value as
`Field.Value` reads it — a checkbox as a boolean, a radio group as its export, a
multi-select list as an array — plus the options it offers:

```ts
const json = doc.ExportJson({ indent: 2 });
// {
//   "fields": [
//     { "name": "name",  "type": "text",     "value": "Ada" },
//     { "name": "agree", "type": "checkbox", "value": true, "options": ["Yes"] },
//     { "name": "tags",  "type": "choice",   "value": ["a", "b"],
//       "options": [{ "export": "a", "display": "Alpha" }, "b", "c"] }
//   ]
// }

const report = other.ImportJson(json);   // a string or UTF-8 bytes
```

`type` is optional on import. When it is stated and differs from the target
field's type, the entry is reported in `skipped` rather than coerced, and
`options` is ignored: the target form's own options decide what is accepted. A
file whose structure is wrong — not JSON, no `fields` array, an entry with no
`name` or `value`, a value that is not a string, boolean or string array — is
refused whole with `PdfParseError`, before any field is set. Annotations are not
carried; `ExportJson({ annotations: true })` throws, so use XFDF for those.

### Add a Paper Forms Barcode

A barcode field is a text field that draws as a PDF417, Data Matrix or QR symbol
of the form's data, so a printed form can be scanned back without retyping. It
is Acrobat's own kind of field (a `/PMD` dictionary on a text field):

```ts
doc.Form.AddTextField({ name: 'name', page: 1, rect: [72, 700, 300, 720], value: 'Ada' });
doc.Form.AddTextField({ name: 'zip', page: 1, rect: [72, 670, 300, 690], value: '007' });
doc.Form.AddBarcodeField({ name: 'bc', page: 1, rect: [320, 600, 540, 720] });

doc.Form.Get('name')!.Value = 'Bob';
doc.Save();                              // the barcode now holds "Bob\t7"
const report = doc.Form.RefreshBarcodes(); // or ask for the report yourself
```

[Fillable HTML export](#export-fillable-html-forms) preserves the barcode
appearance. The exported controls cannot recalculate the symbol.

By default the field carries **Acrobat's own tab-delimited calculation script**,
so Acrobat Pro keeps it current too, and back-office scanners read the format
they expect. This library never runs that script. It reproduces what the script
computes, by rules read from Adobe Reader's own script engine:

- fields in code-unit order of their full names;
- push buttons skipped;
- a value that looks decimal printed as a JavaScript number (`007` becomes `7`);
- a multi-select list joined with commas;
- a checkbox or radio group as its export or `Off`;
- line breaks folded to a space, or to CR in a multiline barcode field.

A password field contributes its plaintext, as in Acrobat. `fields` limits what
is carried (default: every field that exists when the barcode is created, except
signature fields, push buttons and other barcode fields), and
`fieldNames: true` adds a header row.

`encoding: 'json'` holds `ExportJson` of the carried fields instead, so a scan
goes straight into `ImportJson`. Acrobat has no such encoding, so only this
library keeps it current. `encoding: 'value'` shows the field's own value.

When serializing changes, `Save` refreshes barcode fields and redraws only
those whose content changed. Signing and flattening also refresh them.
An [untouched signed or AppendOnly input](#save-a-reopened-signed-pdf) keeps
its original bytes before any refresh. Rendering computes the symbol without
changing the document. A barcode locked by a signature is never rewritten.
A barcode that cannot be
recomputed faithfully keeps its content and is listed in
`report.notRecomputed`, with one of these reasons:

- `'xml-encoding'` — Acrobat's XML encoding;
- `'unrecognised-script'` — a script that is not Acrobat's;
- `'too-large'` — content too large for the symbol;
- `'locked'` — a signature locks the field;
- `'unprobed-value'` — a carried field whose value shape no probe settled.

Adobe Reader neither recomputes nor draws these barcodes, so in Reader the field
shows its last saved appearance.

### Import and Export Form Data as XML

Use [`respectNoExport: true`](#exclude-fields-from-form-data-exports) to skip flagged fields.

AcroForm XML has a `<fields>` root and one element per segment of a
field's name. Each terminal element contains the answer. In a hybrid PDF,
`ExportXml` reads the AcroForm and `ImportXml` updates that same field tree.
Use the [native dataset methods](#read-saved-xfa-dataset-fields) to read
or change the XFA packet itself.

```ts
const xml = doc.ExportXml();   // UTF-8 bytes
// <?xml version="1.0" encoding="UTF-8"?>
// <fields xmlns:xfdf="http://ns.adobe.com/xfdf-transition/">
//   <name>Ada</name>
//   <agree>Yes</agree>
//   <tags>a</tags>
//   <tags>b</tags>
//   <parent>
//     <child>kid</child>
//   </parent>
//   <RadioButtonList_1_ xfdf:original="RadioButtonList[1]">No</RadioButtonList_1_>
// </fields>

const report = other.ImportXml(xml);
```

A checkbox is written as its on-state name or `Off`, a radio group as its
**export** (`Off` when nothing is selected), and a multi-select list as one
element per selected value. A name segment that is not a valid XML element name
is written with `_` in place of each character XML does not allow, and the
real name in `xfdf:original`, which import reads back. On import the root
element's name is not checked, and a value's whitespace is kept as written.
Text that is not XML throws `PdfParseError`. Unknown fields and rejected values
are reported in `skipped`, as for FDF and XFDF. No source-file reference, no
document ID, no rich text and no annotations are carried, and
`ExportXml({ file })` / `ExportXml({ annotations })` throw rather than
ignoring them.

### Resize Pages with Interactive Geometry

```ts
// Fit pages 1 and 3 to US Letter in PDF points.
doc.ResizePages([1, 3], [0, 0, 612, 792]);
```

Each page uses its own CropBox and retains its rotation. A highlight follows
its text, and a bookmark or a link from page 2 follows its target on page 3.
Explicit BleedBox, TrimBox and ArtBox values retain their original coordinates.

### Read and Write Outlines (Bookmarks)

```ts
const outline = doc.GetOutlines();   // OutlineItem[] (nested tree)
for (const item of outline) console.log(item.Title, item.Dest);

doc.SetOutlines([                     // replaces the whole tree
  { Title: 'Cover', Dest: { page: 1 } },
  {
    Title: 'Chapter 1',
    Dest: { page: 2, view: { type: 'XYZ', left: 0, top: 792, zoom: null } },
    Open: true,
    Color: [0.8, 0, 0],               // bookmark-panel colour (/C)
    Bold: true,                       // /F bit 2; Italic is bit 1
    Children: [{ Title: 'Section 1.1', Dest: { page: 3 } }],
  },
  { Title: 'Appendix', Dest: { name: 'appendix' } },   // named destination
  { Title: 'Publisher', Action: { type: 'uri', uri: 'https://example.org/' } },
]);
doc.SetOutlines([]);                  // removes the outline entirely
```

A destination is either `{ page, view? }` or `{ name }`. Destination pages are
1-based and validated against the document; the optional `view` mirrors the PDF
destination types (`XYZ`, `Fit`, `FitH`, `FitR`, ...), where `null` means
"retain the current value".

Prefer `{ name }` (paired with `SetNamedDestination`) for anything that must
outlive an edit: a page destination is resolved when it is written, so inserting
a page ahead of it silently retargets the bookmark, while a named one resolves at
view time and follows its page. The name is not required to exist yet — a forward
reference is legitimate — and `GetOutlines` reports a named target back as
`{ name }` rather than resolving it, so re-writing what you read preserves the
indirection. Use `GetNamedDestinations()` when you want the page number.

For a new bookmark, supply either `Action` (a `PdfAction`) or `Dest`. A local
GoTo read from a file also exposes its target through `Dest`. Edit either field
to replace the target. To remove an existing action, use `delete item.Action`
on the item returned by `GetOutlines()`.

To retain producer-specific action data, pass the returned items or shallow
copies such as `{ ...item, Title: 'Introduction' }` back to the same document.
This preserves shared references, named targets and chained actions. Unknown
actions have an undefined typed value. JSON serialization omits the original
PDF action data. When moving bookmarks between documents, use typed actions
or destinations to describe the targets in the receiving document.

`Color` is RGB 0..1 and `Bold`/`Italic` map to the `/F` flag bits. All three are
omitted from the output when unset.

### Choose a bookmark format

Select the XML methods for the application that produced or will read
the bookmarks. C# and C++ share a root element, so the root alone cannot
identify the format.

| Format | How to recognise it | What happens to the target |
|---|---|---|
| [Java](#exchange-bookmarks-with-java) | `<Bookmarks>` with `<PageNumber>` and optional `<Children>` | Local pages use the default XYZ view. Page zero means no target. |
| [C#](#exchange-bookmarks-with-csharp) | `<Bookmark>` with nested `<Title>` elements | A bare `Page="1"` means `1 XYZ 0 0 0`. External action labels carry no payload. |
| [C++](#exchange-bookmarks-with-cpp) | The same title tree can include `Style`, `Named` and `URI` | A bare `Page="1"` means `1 Fit`. Named destinations and URI actions can survive a round trip. |
| [HTML index](#export-a-bookmark-index) | Standalone navigation for a PDF you publish separately | Page and named links point to that PDF. URI actions require explicit opt-in. |

All three XML imports append the incoming roots after existing bookmarks.
`imported` counts all appended titles, including descendants. The page
numbers refer to **existing pages in the receiving PDF**, starting at 1.

Check `losses` on both export and import. Each entry gives the `title`,
`reason` and a path of 1-based sibling indexes in the exchanged tree.
`[2, 1]` means the first child of the second root. An empty path refers
to the document root. By default any loss withholds `xml` on export or
returns `imported: 0` without changing the outline on import. To accept
the reported conversions, repeat that call with `{ allowLoss: true }`.
The report remains available. Malformed XML and a wrong root still raise
`PdfParseError`. Document load limits still apply.

### Exchange bookmarks with Java

Java's `PdfBookmarkEditor` uses a plural `<Bookmarks>` root. A
`<Bookmark>` carries a `<Title>`, a `<PageNumber>` and optional nested
`<Children>`. Page zero denotes a heading. Other page numbers start at
one and refer to pages already in the receiving PDF.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const source = Document.New(PageFormat.A4);
source.SetOutlines([{ Title: 'Manual', Children: [
  { Title: 'Start', Dest: { page: 1, view: { type: 'XYZ', zoom: 0 } } },
] }]);
const target = Document.New(PageFormat.A4);
target.SetOutlines([{ Title: 'Existing' }]);
const result = source.ExportJavaBookmarkXml();
if (result.xml !== undefined) {
  const bytes = new TextEncoder().encode(result.xml);
  const { imported, losses } = target.ImportJavaBookmarkXml(bytes);
  console.log(imported, losses); // 2 []
  const saved = Document.Open(target.Save());
  console.log(saved.GetOutlines().map(item => item.Title)); // ['Existing', 'Manual']
} else {
  for (const { path, title, reason } of result.losses) {
    console.log(path.join('.'), title, reason);
  }
}
```

The count includes descendants. Import accepts XML text or UTF-8 bytes
and appends in sibling order. Export reports when a named destination
becomes a page number, a specific view becomes the default XYZ view, or
styling, collapsed state or actions would be lost. If the receiver lacks
page 1 in this example, the import reports path `[1, 1]` and appends
nothing. Retrying that import with `{ allowLoss: true }` keeps the child
as a heading. Accepting export losses leaves the import check in place.

<a id="exchange-bookmarks-with-csharp"></a>
### Exchange bookmarks with C#

Use the C# methods for `PdfBookmarkEditor` files with a singular `<Bookmark>`
root and nested `<Title>` elements. Import accepts a string, UTF-8 bytes, or
Latin-1 bytes declared as `ISO-8859-1`, `ISO8859-1` or `latin1`. Export
returns XML text for UTF-8 output. Here `source` and `target` are open
`Document` instances.

```ts
const result = source.ExportCSharpBookmarkXml();
if (result.xml !== undefined) {
  const { imported, losses } = target.ImportCSharpBookmarkXml(result.xml);
  console.log(imported, losses);
} else {
  console.log(result.losses);
}
```

Import appends the incoming roots. The TypeScript methods preserve hierarchy,
titles, parent expansion states and all eight local page views. A direct PDF
destination and a local GoTo action both become `Action="GoTo"` with a
1-based `Page`. Import restores the destination. A heading has no `Page`.

The target PDF must already contain the referenced pages. The eight views
are `XYZ`, `Fit`, `FitH`, `FitV`, `FitR`, `FitB`, `FitBH` and `FitBV`.
The [pinned .NET reader](test/fixtures/csharp-bookmarks/PROVENANCE.md#reverse-check)
ignores `Open` on import and can shift view coordinates. Check the destination
in the receiving application if exact framing matters.

With `allowLoss: true`, export reduces named destinations to page numbers
and fills unspecified coordinates with zero. Import skips unrecognised
subtrees and keeps a URI action's title without its target.

For example, the C# importer reads the `ISO8859-1` declaration in the
[two-bookmark C++ sample](test/fixtures/cpp-bookmarks/actions.xml) and
reports **four losses**. The first title has `Style` and `Named`. The
second has a `URI` attribute and an `Action="URI"` label. To keep both
targets and the styling, use the C++ methods below.

<a id="exchange-bookmarks-with-cpp"></a>
### Exchange bookmarks with C++

Use the C++ methods for `PdfBookmarkEditor` XML with `Style`, `Named` or `URI`
attributes. Import appends the tree to the receiving document. Create its
pages and named destinations first. The XML carries the name of a
destination, so the receiving PDF controls where that bookmark goes.

```ts
import { Document } from '@asposefoss/pdf';

const source = Document.New();
source.AddPage();
source.SetNamedDestination('intro', { page: 1 });
source.SetOutlines([
  { Title: 'Styled', Italic: true, Bold: true, Dest: { name: 'intro' } },
  { Title: 'Link', Action: { type: 'uri', uri: 'https://example.org/' } },
]);

const target = Document.New();
target.AddPage();
target.AddPage();
target.SetNamedDestination('intro', { page: 2 });
const result = source.ExportCppBookmarkXml();
if (result.xml !== undefined) {
  const bytes = new TextEncoder().encode(result.xml);
  const { imported, losses } = target.ImportCppBookmarkXml(bytes);
  console.log(imported, losses); // 2, []
  console.log(target.GetOutlines()[0]?.Dest); // { name: 'intro' }
} else {
  console.log(result.losses);
}
source.Close();
target.Close();
```

Here `Styled` opens page 2 in the target because `intro` resolves there.
A local page target instead keeps its page number and view. Both profiles
with a `<Bookmark>` root support the eight views listed above. C++ also
preserves `Style="italic bold"`, nested titles, parent expansion states and
URI actions. Export writes ASCII XML declared as
`ISO8859-1` with numeric references for Unicode in titles and attributes.
Import accepts strings and UTF-8 or declared Latin-1 bytes. For the
`ISO8859-1` spelling only, the C++ importer prefers UTF-8 if the entire
input is valid UTF-8. Otherwise it reads Latin-1. The
[tested C++ exporter](test/fixtures/cpp-bookmarks/PROVENANCE.md) writes
literal UTF-8 in attributes under that label. Pass decoded text to choose
the interpretation yourself.

Use a single target per title, either `Page` or `Named` for `GoTo`, or
`URI` with `Action="URI"`. On an approved partial import, unresolved or
conflicting targets become headings. Export reports title trimming,
nonblack colours, chained actions and structure references. Trailing
unspecified coordinates can be omitted. An interior gap, such as a
missing left coordinate before a specified top, requires a reported
conversion to zero. XML exchange preserves URI text without applying
the HTML link policy.

<a id="export-a-bookmark-index"></a>
### Export a bookmark index

Use `ExportBookmarkHtml` to publish a small HTML file alongside a PDF.
The index contains the nested outline with bold and italic titles. It
doesn't render the pages or embed the PDF. For an HTML version of the
pages with bookmark navigation, use `ToHtmlBundle({ outlineNav: true })`.

```ts
import { writeFileSync } from 'node:fs';
import { Document } from '@asposefoss/pdf';

const doc = Document.OpenFile('manual.pdf');
try {
  const { html, warnings } = doc.ExportBookmarkHtml({
    pdfHref: 'manual.pdf',
    title: 'Manual contents',
    externalUris: 'https',
  });
  writeFileSync('contents.html', html, 'utf8');
  for (const { path, title, reason } of warnings) {
    console.warn(path.join('.'), title, reason);
  }
} finally {
  doc.Close();
}
```

Set `pdfHref` to a relative URL or an absolute HTTP or HTTPS URL without
a fragment or credentials. A page link uses `manual.pdf#page=2` and a
named destination uses a percent-encoded name such as
`manual.pdf#nameddest=Part%20A`. Page links select the page only. The PDF
viewer controls zoom and positioning. Relative paths start at the HTML
file. Existing query parameters stay before the fragment. An invalid
base such as `//host/manual.pdf` or `manual.pdf#page=1`, or an unknown
`externalUris` value, raises `TypeError`.

`externalUris` applies to URI actions in the PDF. The default `'none'`
leaves them as text. Choose `'https'` for absolute HTTPS links or
`'http-https'` to include HTTP. The exporter never fetches these URLs.
Blocked links, unresolved destinations and unsupported or chained actions
keep their labels and children. Each warning identifies the item by its
title and 1-based sibling indexes. Headings without a target need no warning.
A document without bookmarks produces an empty-index message and no
warnings. The default title and heading are both `Bookmarks`.

### Inspect an Embedded PDF Destination

Read a link’s `Action` or a bookmark’s `Action` to inspect its attachment path
and requested destination. Call `ResolveEmbeddedDestination` to follow that
path through embedded PDF bytes in memory.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.A4);
const appendix = Document.New(PageFormat.A4);
appendix.AddPage();
doc.AddAttachment('appendix.pdf', appendix.Save());
const link = doc.Pages[0].AddLink({
  rect: [36, 36, 180, 56],
  action: {
    type: 'gotoEmbedded',
    target: [{ kind: 'attachment', key: 'appendix.pdf' }],
    dest: { page: 2, view: { type: 'Fit' } },
    newWindow: true,
  },
});
const action = link.Action;
if (action?.type === 'gotoEmbedded') {
  doc.SetOutlines([{ Title: 'Appendix', Action: action }]);
  const result = doc.ResolveEmbeddedDestination(action);
  if (result.status === 'resolved') console.log(result.destination.page); // 2 in appendix.pdf
  else console.log(result.step, result.reason);
}
```

Each path step selects an embedded-files key, a file-attachment annotation, or
a known parent. Numeric page and annotation positions start at **1**. A page
selector can also be a named-destination byte key, and an annotation selector
can be its `/NM` text. For the final destination use `{ page, view? }`,
`{ key }` for a PDF byte string, or `{ name }` for a PDF name object. Byte keys
accept `Uint8Array` when their exact spelling matters.

The resolved `document` owns the returned page and view. A parent hop
can return to a parent known from an earlier resolution. `newWindow`
records a viewer preference. Reading an action leaves the attachment
unopened, even if its path would fail. For `status: 'unresolved'`, check
the zero-based `step` and `reason`.

| Reason | Where resolution stopped |
|---|---|
| `external-file` | Step 0. The action specifies an external file, which the resolver never opens. |
| `attachment-not-found` | The key or annotation at this step did not select a file. |
| `unreadable-attachment` | The selected file could not be read as a PDF. |
| `parent-unavailable` | The current document has no known parent. |
| `destination-not-found` | Step `action.target.length`. The path succeeded but the final page or named target was missing. |

Malformed caller-supplied actions can throw during validation. Child
documents share the traversal's decode budget and load limits still
raise `ResourceLimitError`. Resolution never runs document actions.

### Read and Write Page Labels

```ts
const labels = doc.GetPageLabels();   // PageLabel[] (ascending ranges)

doc.SetPageLabels([                   // replaces /Root /PageLabels
  { startIndex: 0, style: 'roman' },               // i, ii, iii, ...
  { startIndex: 3, style: 'decimal', start: 1 },   // 1, 2, 3, ...
  { startIndex: 9, style: 'decimal', prefix: 'A-' }, // A-1, A-2, ...
]);

doc.PageLabelFor(0);                  // "i"   (0-based page index -> label)
doc.PageLabelFor(3);                  // "1"
doc.SetPageLabels([]);                // removes the labels entirely
```

Ranges are sorted by `startIndex` and the first must start at `0` (else a
`RangeError`). Styles are `decimal` / `roman` / `Roman` / `alpha` / `Alpha` /
`none`; `PageLabelFor` renders `prefix + numeral(style, start + offset)` and
falls back to the decimal page number where no range applies.

### Manage Named Destinations

```ts
const dests = doc.GetNamedDestinations();   // NamedDestination[] (sorted by name)
for (const { name, dest } of dests) console.log(name, dest.page);

doc.SetNamedDestination('intro', { page: 1, view: { type: 'XYZ', left: 0, top: 792, zoom: null } });
doc.SetNamedDestination('appendix', { page: 9 });   // defaults to /Fit
doc.RemoveNamedDestination('intro');
```

`GetNamedDestinations` merges the modern `/Root /Names /Dests` name tree with the
legacy `/Root /Dests` dict (legacy wins on a name clash). `SetNamedDestination`
upserts into the name tree, writing a single flat node (no balanced-tree
rebalancing); `RemoveNamedDestination` deletes from both sources and prunes the
empty containers.

### Set Document Open Behaviour and Document-Level JavaScript

The catalog has **one** `/OpenAction`. Use `SetOpenDestination` to open
at a page view, or `SetOpenAction` for a typed `PdfAction`. Either setter
replaces the previous value. Named document scripts live separately under
`/Names /JavaScript`.

```ts
import { Document } from '@asposefoss/pdf';

const doc = Document.New();
doc.AddPage();
doc.AddPage();
doc.SetOpenDestination({ page: 2 }); // Fit is the default view
console.log(doc.GetOpenAction()?.kind); // 'dest'

doc.SetOpenAction({ type: 'goto', page: 2 });
doc.SetJavaScript('init', 'var total = 0;');
doc.SetJavaScript('init', 'var total = 10;'); // replace by name
const reopened = Document.Open(doc.Save());
console.log(reopened.GetOpenAction()?.kind); // 'action'
console.log(reopened.GetJavaScripts()); // [{ name: 'init', script: 'var total = 10;' }]

reopened.RemoveOpenAction();
console.log(reopened.RemoveJavaScript('init')); // true
console.log(reopened.RemoveJavaScript('init')); // false
reopened.Close();
doc.Close();
```

`GetOpenAction()` returns `{ kind: 'dest', dest }` for a destination and
`{ kind: 'action', action }` for an action, including a local GoTo aimed
at the same page. It returns `undefined` for an absent or unrecognised
entry. Page numbers start at 1. An out-of-range destination raises
`RangeError`. `RemoveOpenAction()` is harmless when the entry is absent.

`GetJavaScripts()` returns recognised JavaScript actions sorted by name.
It reads scripts stored as strings or streams and skips unrelated actions.
An empty name or script passed to `SetJavaScript` raises `TypeError`.
Removing the last script preserves other name trees such as destinations.

Opening a PDF in the library never runs its scripts. A viewer can choose
whether to execute them. The [opt-in form interpreter](#enable-custom-calculations-and-formats)
can use helper declarations.

Check both entries after conversion. By default PDF/A parts 1–3 remove
JavaScript opening actions and the named script tree. PDF/A-4 keeps both.
PDF/X conversion removes a JavaScript opening action but leaves the named
script tree. To remove scripts explicitly, use `RemoveJavaScript` for each
name or review the broader [sanitisation options](#remove-hidden-data).

### Set Viewer Preferences

Use `doc.SetViewerPreferences(update)` to merge the catalog's opening and
printing preferences. The following example sets the print range from the
actual page count, then removes only the toolbar preference.

```ts
import { Document } from '@asposefoss/pdf';

export function printPreferences(input: Uint8Array) {
  const doc = Document.Open(input);
  try {
    const last = doc.Pages.length;
    if (!last) throw new RangeError('Expected at least one page');
    doc.SetViewerPreferences({
      hideToolbar: true, fitWindow: true, direction: 'R2L',
      printScaling: 'None', duplex: 'DuplexFlipLongEdge',
      numCopies: 2, printPageRange: [[1, last]],
    });
    doc.SetViewerPreferences({ hideToolbar: null });
    return { preferences: doc.GetViewerPreferences(), pdf: doc.Save() };
  } finally {
    doc.Close();
  }
}
```

| Purpose | Table 150 properties | Values |
|---|---|---|
| Window and title | `hideToolbar`, `hideMenubar`, `hideWindowUI`, `fitWindow`, `centerWindow`, `displayDocTitle` | Booleans. `doc.DisplayDocTitle` accesses the same title flag. |
| Reading and leaving full screen | `direction`, `nonFullScreenPageMode` | `L2R` or `R2L` for reading. Choose `UseNone`, `UseOutlines`, `UseThumbs` or `UseOC` for the panel on exit. |
| Page boundaries | `viewArea`, `viewClip`, `printArea`, `printClip` | `MediaBox`, `CropBox`, `BleedBox`, `TrimBox` or `ArtBox`. |
| Printer defaults | `printScaling`, `duplex`, `pickTrayByPDFSize` | `None` or `AppDefault` for scaling, `Simplex`, `DuplexFlipShortEdge` or `DuplexFlipLongEdge` for duplex, and a boolean for tray selection. |
| Copies and pages | `numCopies`, `printPageRange` | A positive integer and an array of inclusive, one-based `[first, last]` pairs within the document. |

The getter reports only stated values. An absent or malformed entry reads
as `undefined`, so an explicit `false` remains distinguishable. The shorthand
`doc.DisplayDocTitle` returns `false` for either case. In an update,
`undefined` leaves a key alone and `null` deletes it. Unmodelled entries
such as `/Enforce` survive. The setter validates the entire update first.
A wrong type throws `TypeError` and an invalid choice or range throws
`RangeError`. These are viewer requests. The host controls printing.

#### Prepare a PDF for Printing

Select pages first and set preferences on the resulting sheets. In a
document with at least three pages, source pages 2 and 3 become output
pages 1 and 2. The margin is in PDF points.

```ts
const sheets = doc.ExtractPages([2, 3]).NUp(1, 1, {
  pageSize: [612, 792], margin: 36,
});
sheets.SetViewerPreferences({ numCopies: 2, printPageRange: [[1, 2]] });
const printPdf = sheets.Save();
```

Pass `printPdf` to a viewer or your host application's print path.
Preferences are hints. Saving creates two pages and submits no jobs.
The host handles printer selection, copies, submission and cancellation.
The [Windows virtual-printer proof](docs/superpowers/specs/2026-12-16-host-print-adapter-design.md)
runs outside the package. A native adapter remains deferred.

#### Frame pages on a proof sheet

Use `doc.NUp(cols, rows, options)` to fit pages into a grid in a new
document. Each page keeps its proportions and sits in the centre of its
cell. Set `drawBorder` to make the cell boundaries visible on the printout.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const source = Document.New(PageFormat.Letter);
source.AddPage();
source.AddPage();
source.Pages.forEach((page, i) => page.AddText('Proof ' + (i + 1), 54, 700));

const sheets = source.NUp(2, 2, {
  pageSize: [612, 792], margin: 18, gutter: 12,
  drawBorder: { width: 0.75, color: [0.2, 0.3, 0.6] },
});
const proofPdf = sheets.Save();
sheets.Close();
source.Close();
```

The three pages fill the top row and the bottom-left cell. The bottom-right
cell stays blank and unframed. Set `order: 'column'` to fill down each column
first. The frame follows the whole cell, including any space around the
fitted page. It is drawn over the page and leaves the scale unchanged.

| `drawBorder` | Printed result |
|---|---|
| Omitted or `false` | No frame |
| `true` or `{}` | Black line, 0.5 pt wide |
| `{ width: 1 }` | Black line, 1 pt wide |
| `{ color: [0.5, 0.5, 0.5] }` | Grey line, 0.5 pt wide |

Supply a positive finite width in points and an RGB triple with each
component from 0 to 1. Invalid widths or colours throw `TypeError`.
Without `pageSize`, the first page's crop box sets the cell size. The
sheet includes the margins and gutters in addition to those cells.

### Set Page Mode and Page Layout

Set these properties directly on the document. They are separate from
[`ViewerPreferences`](#set-viewer-preferences).

| Property | Choices | Purpose |
|---|---|---|
| `doc.PageMode` | `UseNone`, `UseOutlines`, `UseThumbs`, `FullScreen`, `UseOC`, `UseAttachments` | Request the initial panel or full-screen presentation. |
| `doc.PageLayout` | `SinglePage`, `OneColumn`, `TwoColumnLeft`, `TwoColumnRight`, `TwoPageLeft`, `TwoPageRight` | Request the initial arrangement. Left and right refer to the first page in a spread. |

Both getters return `undefined` for missing or unrecognised values.
Assign `null` to remove either entry. Invalid types and unknown names
throw `TypeError` and `RangeError` respectively before changing the catalog.

### Add Page Transitions

Request full screen with `doc.PageMode = 'FullScreen'`. A supporting viewer
can play an effect on arrival and advance automatically. The example
requests a half-second transition and a four-second display time for each
page, with thumbnails available on leaving full screen.

```ts
import { Document } from '@asposefoss/pdf';

export function presentSlides(input: Uint8Array) {
  const doc = Document.Open(input);
  try {
    doc.PageMode = 'FullScreen';
    doc.PageLayout = 'SinglePage';
    doc.SetViewerPreferences({ nonFullScreenPageMode: 'UseThumbs' });
    for (const page of doc.Pages) {
      page.Transition = { style: 'Glitter', duration: 0.5, direction: 315 };
      page.Duration = 4;
    }
    return doc.Save();
  } finally {
    doc.Close();
  }
}
```

`page.Transition.duration` is the effect time in `/Trans /D`.
`page.Duration` is the independent page display time in `/Dur`.
Both accept finite, nonnegative seconds. Neither setting is inherited.
Assign `null` or `undefined` to clear either one independently.

| Styles | Additional options |
|---|---|
| `Split`, `Blinds` | `dimension` is `H` or `V`. Split also supports `motion` of `I` (inward) or `O` (outward). |
| `Box` | `motion` of `I` or `O`. |
| `Wipe`, `Glitter`, `Push`, `Cover`, `Uncover` | `direction` of 0, 90, 180 or 270 degrees. Only Glitter accepts 315. |
| `Fly` | `motion`, `direction` (including `'None'`), nonnegative `scale` and boolean `opaque`. |
| `Dissolve`, `Fade`, `R` | Choose the effect and duration. `R` replaces the page without an effect. |

Assigning a transition replaces the whole dictionary. A present, empty
dictionary reads as `{}`. Missing or unrecognised fields read as absent.
Writes validate before replacement, including the two special direction
values. Other inapplicable keys such as `scale` on a Wipe can be stored.
Viewer support determines which settings take effect.

### Inspect Page Artifacts

`page.Artifacts` lists marked `/Artifact` scopes in opening order, including
those inside Form XObjects. Use the opening operator's `addr` to distinguish
scopes with the same label. The optional `parent` points to the enclosing
artifact. This example returns plain data you can inspect after closing the PDF.

```ts
import { Document } from '@asposefoss/pdf';

export function listArtifacts(input: Uint8Array) {
  const doc = Document.Open(input);
  try {
    return doc.Pages.flatMap(page => page.Artifacts.map(item => ({
      page: page.Number, addr: item.addr, parent: item.parent,
      type: item.type, subtype: item.subtype, attached: item.attached,
      bounds: item.bbox, source: item.bboxSource,
    })));
  } finally {
    doc.Close();
  }
}
```

A content decode failure can yield an empty list. Resource-limit errors
propagate. A bare `/Artifact BMC` carries no properties. A property list can supply
`type`, `subtype`, `attached` edges and additional entries in `properties`.
For example, a marked running head can have type `Pagination` and subtype
`Header`. Interpret `bbox` together with `bboxSource`.

| Source | Meaning |
|---|---|
| `'declared'` | The property list supplies a usable `/BBox`. The reader orders the corners and leaves the coordinates in the declared space, including inside a form. |
| `'content'` | The reader measures glyphs, images and paths, including nested content. Clipping and invisible text can make this larger than the visible marks. |
| `undefined` | No usable box and no measured content. `bbox` is also absent. |

To remove one scope, call `item.Remove()` while the document is open.
For several, use `page.RemoveArtifacts({ subtype: 'Watermark' })` or a
predicate. Removal deletes the marked content along with its delimiters.
Enumerate again after editing because operator positions can shift and a
stale handle can throw `RangeError`. For unmarked repeated content,
`doc.FindWatermarks()` reports candidates that need review.

### Create and Search Annotations

```ts
const page = doc.Pages[0];

// Read: typed handles, chosen by /Subtype (.Dict is the raw escape hatch).
for (const a of page.Annotations) console.log(a.Subtype, a.Rect, a.Contents);

// Sticky note and reply.
const review = page.AddTextNote({ rect: [72, 700, 96, 724], contents: 'Please review', icon: 'Comment', author: 'QA' });
const reply = review.AddReply({ contents: 'Reviewed', author: 'Ada' });
console.log(reply.InReplyTo?.Contents, reply.ReplyType); // Please review, R
const accepted = review.AddStateReply({ state: 'Accepted', author: 'Ada' });
accepted.AddStateReply({ state: 'Completed', author: 'Ada' });

// Rubber stamps: standard name, custom text, or an image.
page.AddStamp({ rect: [400, 700, 540, 740], name: 'Approved' });
page.AddStamp({ rect: [400, 660, 540, 690], text: 'DRAFT', color: [1, 0, 0] });
page.AddStamp({ rect: [40, 40, 140, 100], image: new Uint8Array(readFileSync('seal.png')) });

// Text markup over /QuadPoints (four corner points per marked quad).
const quads = [72, 540, 240, 540, 72, 528, 240, 528];
page.AddHighlight({ quads, color: [1, 1, 0] }); // translucent by default (/CA 0.4) so text shows through; pass opacity to override
page.AddUnderline({ quads });

// Geometric shapes: rectangle, ellipse, and line (with optional arrowheads).
page.AddSquare({ rect: [72, 440, 240, 500], color: [0, 0, 1], fill: [0.9, 0.9, 1], width: 1.5 });
page.AddCircle({ rect: [260, 440, 380, 500], color: [1, 0, 0] });
page.AddLine({ line: [72, 420, 380, 420], color: [0, 0, 0], endEnding: 'ClosedArrow' });

// Path shapes: closed polygon, open polyline (with arrowheads), and freehand ink.
page.AddPolygon({ vertices: [72, 200, 200, 200, 136, 300], fill: [0.9, 0.9, 1] });
page.AddPolyline({ vertices: [220, 200, 300, 260, 380, 200], endEnding: 'OpenArrow' });
page.AddInk({ paths: [[72, 160, 120, 190, 170, 150], [180, 150, 220, 180]] });

// Free text, optionally with a callout leader pointing at something.
page.AddFreeText({ rect: [72, 360, 240, 410], contents: 'A typed note', fontSize: 11, align: 'left', fill: [1, 1, 0.8] });
page.AddFreeText({ rect: [260, 360, 380, 410], contents: 'See here', callout: [200, 300, 240, 340, 260, 380] });

// Popups: bind one to an existing markup, or pass `popup: {}` to any Add* call.
const note = page.AddSquare({ rect: [72, 300, 200, 340] });
page.AddPopup({ parent: note, open: false });

// A caret marking where text should be inserted, with a paragraph sign.
page.AddCaret({ rect: [72, 340, 84, 356], symbol: 'paragraph', contents: 'insert a clause here' });
page.AddHighlight({ quads, popup: { open: true } }); // one-call companion popup

// Links: jump to a page, or open a URL.
page.AddLink({ rect: [72, 500, 200, 514], action: { type: 'goto', page: 3 } });
page.AddLink({ rect: [72, 480, 200, 494], action: { type: 'uri', uri: 'https://aspose.com' },
  highlight: 'outline', border: 1 });

// Delete.
page.RemoveAnnotation(page.Annotations[0]);
```

`page.Annotations` returns `Annotation` handles whose subclass follows
`/Subtype`: `TextAnnotation` (`Icon`/`Open`/`Author`/`State`/`StateModel`), `StampAnnotation`
(`StampName`), `MarkupAnnotation` (`MarkupType`/`QuadPoints`), `LinkAnnotation`
(`Action`/`Dest`/`Highlight`/`BorderWidth`), `FileAttachmentAnnotation` (`Icon`/`FileName`/`GetBytes()`),
`SquareCircleAnnotation` (`ShapeType`/`InteriorColor`/`BorderWidth`),
`LineAnnotation` (`Line`/`LineEndings`/`BorderWidth`/`Measure`),
`PolyAnnotation` (`PolyType`/`Vertices`/`InteriorColor`/`BorderWidth`/`LineEndings`/`Measure`),
`InkAnnotation` (`InkList`/`BorderWidth`),
`FreeTextAnnotation`
(`Alignment`/`FontSize`/`TextColor`/`BorderWidth`/`InteriorColor`/`Intent`/`CalloutLine`/`CalloutEnding`),
`PopupAnnotation` (`Open`/`Parent`), and `PrinterMarkAnnotation` (`MarkName`).
Any markup-family `Add*` method accepts
a `popup` option to attach a companion popup in one call.
For a dashed square, circle, line, polygon, polyline or ink stroke, set
`borderStyle: 'dashed'` and optionally `dashPattern: [6, 3]` (points).
`leaderLineLength` on a line is a signed distance in points. Reversing its
sign puts the leaders on the opposite side of the endpoints.

For a FreeText box, supply `innerRect` in page coordinates and use
`borderEffect: 'cloudy'` with `borderEffectIntensity` from 0 to 2 to control
the outline.

Every handle shares the base accessors
(`Rect`, `Color`, `Contents`, `Name`, `ModDate`, `Flags`, `Print`, `Hidden`,
`Opacity`) and a `.Dict` escape hatch. Created annotations default to printable
(`/F` = 4); stamp and markup annotations get a generated `/AP` appearance, while
text notes and zero-border links render natively. Coordinates are PDF user space
(origin bottom-left, points).

#### Update a FreeText appearance

`AddFreeText` generates a normal appearance (`/AP /N`) for a box or
callout. After changing plain `Contents`, alignment, size or text colour,
call `RegenerateAppearance()` to redraw the saved appearance. Check the
[painted and stored text](#search-text) separately.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const note = doc.Pages[0].AddFreeText({
  rect: [72, 640, 250, 700], contents: 'Draft', font: 'Courier-Bold',
  callout: [40, 610, 56, 660, 72, 660],
});
note.Contents = 'Approved';
if (!note.RegenerateAppearance()) throw new Error('Cannot redraw the note');
const page = Document.Open(doc.Save()).Pages[0];
console.log(page.SearchAnnotationText('Approved').length); // 1
console.log(page.SearchAnnotations('Approved').length); // 1
```

The generated appearance registers the font names it uses in its own
`/Resources /Font` dictionary. A name such as `/F0` is local to that
appearance. Read `note.FontName` for the resolved face. The default is
Helvetica. To change it, `note.SetFont(font)` also redraws the appearance.
Use a Latin Standard-14 name or a font registered with `doc.AddFont` on this
document. After reopening, register a fresh font if the saved subset lacks
the new glyphs. For rich text, usable `/RC` takes precedence over `/Contents`.

### Store and Inspect Media

```ts
import { Document, RichMediaAnnotation } from '@asposefoss/pdf';

const doc = Document.New();
const { page } = doc.AddPage();
const rect: [number, number, number, number] = [72, 400, 392, 580];
// clipBytes and posterBytes are caller-supplied Uint8Arrays.
page.AddRichMedia({
  rect, name: 'tour.mp4', bytes: clipBytes, mimeType: 'video/mp4',
  type: 'Video', contents: 'Museum tour', activateOn: 'XA',
  assets: [{ name: 'poster.png', bytes: posterBytes, mimeType: 'image/png' }],
});

for (const item of Document.Open(doc.Save()).Pages[0].Annotations) {
  if (item instanceof RichMediaAnnotation) {
    console.log(item.Assets.map(file => file.Key));
    const file = item.Content;
    if (file?.Embedded) console.log(file.FileName, file.GetBytes().length);
  }
}
```

| Method | Input in addition to `rect` | Read back |
|---|---|---|
| `AddSound` | Sample `bytes` and `rate` in Hz | `sound.GetBytes()`, `Rate`, `Channels`, `Bits`, `Encoding` |
| `AddMovie` | `name` and optional `bytes`. Omitting bytes stores an external path. | `movie.File` |
| `AddScreen` | `name`, `bytes` and `mimeType` for a rendition action | `screen.Rendition?.asset` |
| `AddRichMedia` | `name`, `bytes`, `type` and optional additional `assets` | `rich.Content` for the primary file and `rich.Assets` for all named files |

These files belong to the annotation. The library never follows paths,
plays media or executes actions. Check `asset.Embedded` before calling
`asset.GetBytes()`. It decodes PDF filters on demand under the document's
limits and throws `PdfParseError` for external files.

Rich media uses PDF 2.0. Its primary asset comes from the selected configuration's
first instance, falling back to the first named asset. The activation codes
`XA`, `PO` and `PV` mean explicit activation, page open and page visible.
Deactivation uses `XD`, `PC` and `PI` for explicit deactivation, page close and
page invisible. Defaults are `XA` and `XD`. Settings describe viewer behavior.
No media appearance is generated.

`Sanitize()` counts these four types under `annotations`. With
`annotations: false`, the default action sweep still removes a screen's
rendition action, including its link to the clip. Set `actions: false` too
to retain the action. Movie activation settings stay with the movie.
Validate the resulting PDF against the intended profile. For example,
`ValidatePdfA('2b')` reports all four annotation subtypes.

### Set Annotation Measurements

```ts
const measured = doc.Pages[0].AddLine({
  line: [72, 200, 144, 200],
  measure: {
    scaleRatio: '1 in = 1 ft',
    xAxis: [{ unit: 'ft', conversionFactor: 1 / 72 }],
    distance: [{ unit: 'ft', conversionFactor: 1 }, { unit: 'in', conversionFactor: 12 }],
    area: [{ unit: 'sq ft', conversionFactor: 1 }],
  },
});
console.log(measured.Measure?.scaleRatio);
```

`AddPolyline` and `AddPolygon` accept the same option. `scaleRatio` is display
text. The first `xAxis` factor converts default user space to the largest X
unit. The first `distance` and `area` factors convert from that unit and its
square, respectively. Each later format converts the fractional remainder from
the previous unit. Use `yAxis` and `yToX` for separate Y calibration and
conversion. `Measure` reads a snapshot and assigning `undefined` removes the
metadata. Writing a measurement declares PDF 1.7 in an older document's
catalog, including when saving incrementally. Fractional display options apply
to the final format in each array.

### Add Printer Marks

```ts
import { PrinterMarkCornerPosition, TrimMarkAnnotation } from '@asposefoss/pdf';

const page = doc.Pages[0];
page.AddPrinterMarks({
  kinds: ['bleed', 'registration', 'colorBar'],
  mode: 'content',
});

// Place a single trim mark when the job calls for an individual annotation.
const mark = new TrimMarkAnnotation(page, PrinterMarkCornerPosition.TopLeft);

// Use a fixed job timestamp on selected sheets.
doc.AddPrinterMarks({
  pages: '1,3',
  kinds: ['pageInformation'],
  pageInformation: { label: 'Proof A', timestamp: new Date('2026-11-24T12:00:00Z') },
});
```

`AddPrinterMarks()` defaults to trim, bleed, registration and color-bar marks and returns printable
`PrinterMarkAnnotation` handles. Content mode writes the same vector marks as
page artifacts and returns an empty array. Registration targets use the PDF
`/Separation /All` colorant and color bars show 0% through 100% process tints.

Choose `pageInformation` to print the job label, 1-based page number, and optional
UTC timestamp. The label uses Helvetica's printable WinAnsi characters. Omit
`timestamp` for a caption containing just the label and page number. The document
method checks the geometry on every selected page before writing marks.

Coordinates are in default PDF user space. The media and crop grow to fit the
marks while preserving the original artwork, trim, and bleed. Pass
`expandCropBox: false` to keep the original crop when preparing a separate
print view. Marks outside that crop may be clipped by a viewer.
An explicit `ArtBox` supplies the finished boundary when the page omits `TrimBox`.
Without an explicit `BleedBox`, bleed marks align with the finished boundary.

`BleedMarkAnnotation(page, corner)`, `RegistrationMarkAnnotation(page, side)`,
and `ColorBarAnnotation(page, rect, colorOfCMYK?)` attach one mark each. A bar
defaults to black. If its rectangle overlaps the protected print area, it moves
outward along its short axis. After reopening a PDF, `page.Annotations` exposes
its printer marks as `PrinterMarkAnnotation` handles, with the optional PDF
`/MN` identifier available through `MarkName`.

### Embed Files and Attachments

```ts
// Document-level attachment (shows in a viewer's attachments panel).
doc.AddAttachment('report.csv', bytes, { relationship: 'Data', mimeType: 'text/csv', description: 'Q2 figures' });
for (const a of doc.GetAttachments()) console.log(a.Name, a.Size, a.GetBytes().length);
doc.RemoveAttachment('report.csv');

// On-page attachment icon (FileAttachment annotation).
doc.Pages[0].AddFileAttachment({ rect: [72, 700, 92, 720], name: 'note.txt', bytes, icon: 'PushPin' });
```

`doc.GetAssociatedFiles()` reads each embedded file specification once in catalog `/AF` order.
An annotation with a `relationship` also registers its file in that array.
The same file specification can be shared by an annotation, the name tree
and the catalog. Read the filename through `attachment.Name`. Read the association through `attachment.Relationship` or assign
a predefined relationship, such as `'Source'` or `'Alternative'`.

Use an attachment archive to copy embedded files between PDFs.

```ts
const archive = source.ExportAttachmentArchive();
const { imported, skipped, replaced } = destination.ImportAttachmentArchive(archive, {
  onConflict: 'skip',
});
```

The ZIP contains a UTF-8 `manifest.json` with `kind: 'attachments'` and `version: 1`.
Each `files` entry records its display `name`, name-tree `keys`, payload `path`,
byte `size`, and lowercase `sha256`. Optional `mimeType`, `description`,
`creationDate`, `modDate`, and `relationship` preserve the filespec metadata,
including the original PDF date strings. An empty `name` preserves the filename
fallback to each name-tree key. The `associated` array lists payload
paths in catalog `/AF` order. Files can be listed by name, associated in the
catalog, or both. The archive covers the document's `/Names /EmbeddedFiles` and
catalog `/AF` registrations.

Import validates all entries and applies `limits` from the options or the
destination's `LoadLimits`. A matching name-tree key or display name is a
collision. The default `error` policy aborts the import. `skip` omits each
conflicting filespec. `replace` removes the conflicting destination filespec's
name-tree and catalog registrations before importing the archive's version.
The counts are per filespec, so aliases count as one file. An invalid archive,
rejected collision, or limit failure leaves the destination unchanged.
Restored payloads are stored uncompressed in the PDF and must fit the
destination's PDF object limits.

PDF/A-3 conversion links embedded files that lack an association, promotes
direct file specifications to shared references, and fills missing relationship
and MIME entries with `Unspecified` and `application/octet-stream`. It derives a
missing filename from its companion `/F` or `/UF`. Malformed supplied values and
a missing modification date in an existing `/Params` dictionary appear in
`unresolved` as `EmbeddedFileSpec` findings. The embedded bytes are preserved.

Bytes are `FlateDecode`-compressed by default; pass `compress: false` to store
them raw. `AddFileAttachment` is annotation-only by default — pass
`addToCatalog: true` to also list the file in the document attachments panel
(one shared filespec). Each `GetAttachments()` entry decodes lazily via
`GetBytes()`.

`AddAttachment` (and `GetAttachments()`) return an `Attachment` handle. Promote
the attachments into a **portfolio** by giving each file custom field values and
declaring a `/Collection` schema:

```ts
// Turn attachments into a portfolio with custom columns.
const a = doc.AddAttachment('q2.csv', bytes, { mimeType: 'text/csv' });
a.SetField('reviewer', 'Alice');
a.SetField('approved', new Date());
doc.SetCollection({
  fields: [
    { name: 'name', type: 'filename', displayName: 'File', order: 0 },
    { name: 'reviewer', type: 'string', displayName: 'Reviewer', order: 1 },
    { name: 'approved', type: 'date', displayName: 'Approved', order: 2 },
  ],
  view: 'details',
  sortBy: 'approved',
});
```

Built-in field types (`filename`, `description`, `size`, `compressedSize`,
`creationDate`, `modDate`) are derived from the file itself; custom types
(`string` / `date` / `number`) read their value from each file's `/CI`, set via
`Attachment.SetField`. `GetCollection()` reads the settings back;
`RemoveCollection()` drops the portfolio.

### Read a Factur-X or ZUGFeRD Invoice

```ts
import { writeFile } from 'node:fs/promises';

const invoice = doc.ReadHybridInvoice();
if (invoice) {
  console.log(invoice.filename, invoice.profile, invoice.guidelineId);
  await writeFile('invoice.xml', invoice.xml);
}
```

`ReadHybridInvoice()` searches catalog associations and named attachments for
`factur-x.xml`, `zugferd-invoice.xml` (including the legacy capitalization),
`xrechnung.xml`, or the filename declared by invoice XMP. It returns
`undefined` when it finds no envelope. The profile comes from the namespaced
CII guideline ID. Supplied invoice XMP must agree with the attachment.
The returned `Uint8Array` is an independent copy of the original XML bytes.

Ambiguous candidates, malformed invoice XML, and contradictory metadata raise
`PdfParseError`. An unknown guideline raises `UnsupportedFeatureError`.
Configured stream, XML depth, and XML item limits raise `ResourceLimitError`.
Extraction reads the envelope and its profile. Business-rule and schema
validation are separate operations.

### Assemble or Replace a Hybrid Invoice

```ts
import { readFile, writeFile } from 'node:fs/promises';

// Prepare a plain source for PDF/A-3. Skip conversion for an existing PDF/A-3 invoice.
const conversion = doc.ConvertToPdfA('3b');
if (!conversion.passed) console.warn(conversion.unresolved);
const xml = await readFile('invoice.xml');
const { bytes, level, validation } = doc.BuildHybridInvoice(xml);
if (validation.Passed) await writeFile('invoice.pdf', bytes);
else console.error(level, validation.Errors);
```

`BuildHybridInvoice` works on a copy of an unencrypted document. It uses the
CII guideline to choose the XML filename, invoice XMP fields and extension
schema. It attaches the original bytes in both the catalog and the embedded
files name tree. Replacing an invoice preserves its annotation links, other
attachments and unrelated XMP properties. A conflicting or unreadable
existing envelope raises an error.

The default XML relationship is `Data` for Factur-X MINIMUM and BASIC WL and
`Alternative` otherwise. The writer accepts `Data`, `Alternative` and `Source`.
Supply `{ relationship: 'Source' }` when the XML
served as the source for the visual invoice and the applicable profile calls
for that relationship. The returned report checks the saved PDF against its
declared PDF/A-3 level, defaulting to `3b`. Invoice XSD and business-rule
validation are separate.

### Read and Write XMP Metadata

```ts
const xmp = doc.GetXmp();                 // XmpMetadata: dc/xmp/pdf fields + raw packet
console.log(xmp.title, xmp.authors, xmp.createDate);

doc.SetXmp({                              // merged over the current packet
  title: 'Annual Report',
  authors: ['Jane Doe', 'John Roe'],      // ordered dc:creator
  subjects: ['finance', '2024'],          // dc:subject bag (XMP-only)
  producer: null,                         // null deletes a field
  custom: [{                              // your own namespaced property
    namespace: 'http://acme.example/ns/1.0/', prefix: 'acme',
    name: 'BatchId', value: 'B-4711',
  }],
});
doc.WriteTo('out.pdf');
```

`GetXmp()` parses the `/Root /Metadata` packet (Dublin Core, XMP basic, and PDF
schemas) leniently, preserving the original text in `raw`. PDF/A identification
uses namespace URIs, so alternate prefixes and XML entity forms work in both
`GetXmp()` and PDF/A validation. Empty values remain distinct from absent ones;
malformed packets retain a lenient fallback. Decode and XML resource-limit
refusals still propagate under the document's `LoadLimits`.
`SetXmp(update)` merges the update over the current packet
(`null` deletes), rebuilds a well-formed packet, and installs it as an
uncompressed metadata stream picked up by `Save()`. Shared fields auto-mirror
with `/Info` in both directions (`SetMetadata` → XMP, `SetXmp` → `/Info`):
`title`↔`dc:title`, `author`↔`dc:creator`, `subject`↔`dc:description`, plus
`keywords`, `producer`, `creator`(tool), and the create/modify dates. XMP-only
fields (`subjects`, `rights`) and `/Info` custom keys stay on their own side.

To copy a catalog packet with its encoding, byte-order mark, padding and
processing instructions intact, use the byte API:

```ts
const packet = source.GetXmpRaw();
if (packet !== undefined) destination.SetXmpRaw(packet);
```

`GetXmpRaw()` returns a detached `Uint8Array` after PDF stream decoding.
An absent stream returns `undefined`, and an empty stream returns a zero-length
array. `SetXmpRaw(bytes)` copies the supplied bytes into an uncompressed
metadata stream. It accepts opaque packet content without parsing XML.
Call `SyncMetadata('xmpToInfo')` to mirror shared fields after a raw write.

`ClearInfo()` removes the trailer's Info entry. `ClearXmp()` removes the
catalog's metadata entry. Each acts independently, and `ClearMetadata()`
removes both. A page that shares the catalog's XMP stream keeps its own
reference after either XMP clear. Incremental saves retain earlier revisions
and their metadata. This also applies to `clearMetadataFile` when the input
[selects an append by default](#save-a-reopened-signed-pdf). To discard
prior revisions, use `doc.ClearMetadata()` and a standalone save. Check for
metadata referenced elsewhere, including page-level XMP.

`custom` carries properties outside those schemas — a private provenance
namespace, or a PDF/A custom schema. Each entry is emitted as an
`rdf:Description` with its `xmlns:` declaration (entries sharing a prefix are
grouped into one), and `GetXmp` reads them back using the packet's own prefix
bindings. Simple literal values only: containers (`rdf:Alt`/`Seq`/`Bag`),
structs and language alternatives are not modelled and are skipped on read. A
prefix already bound by a built-in schema (`dc`, `xmp`, `pdf`, `pdfaid`,
`pdfuaid`, `pdfxid`, `rdf`, `x`, `xml`) is rejected.

`GetXmpValue(namespaceUri, name)` reads any top-level property through the XMP
value types, including arrays, language alternatives and URIs that `GetXmp`
does not model:

```ts
const XMP = 'http://ns.adobe.com/xap/1.0/';
const rating = doc.GetXmpValue(XMP, 'Rating')?.asInt();
const title = doc.GetXmpValue('http://purl.org/dc/elements/1.1/', 'title')?.asText('de');
const created = doc.GetXmpValue(XMP, 'CreateDate')?.asDate(); // { iso, date }
```

Every converter returns `undefined` rather than throwing when the value does
not read as that type. `asText(lang)` picks from a language alternative by
exact tag, then RFC 4647 range, then `x-default`.

`SetXmpValue(namespaceUri, name, value, opts?)` is the write half:

```ts
const ACME = 'http://acme.example/ns/1.0/';
doc.SetXmpValue(ACME, 'Rating', 4, { prefix: 'acme' });
doc.SetXmpValue(ACME, 'Tags', { bag: ['draft', 'q3'] });
doc.SetXmpValue('http://purl.org/dc/elements/1.1/', 'title', { lang: { 'x-default': 'Report', de: 'Bericht' } });
doc.SetXmpValue(ACME, 'Rating', null);   // delete
```

Scalars are plain values; arrays, language alternatives, URIs and structs are
tagged, since XMP distinguishes what plain JavaScript does not. The eight
properties `/Info` shares are mirrored, and a value `/Info` cannot hold deletes
its `/Info` key. The whole call is validated first and is all-or-nothing. A
language map's tags must be letters and digits joined by hyphens, with no two
equal ignoring case, and a namespace may not hold a character XML cannot
carry. Deleting a shared property XMP does not hold still deletes its `/Info`
key, and a write that changes nothing marks nothing modified, so a later
`Sign()` still appends incrementally. A property whose name is an XML name only
by its non-ASCII letters reads back through `GetXmpValue` but not through
`GetXmp().custom`, which matches ASCII names.

`/Info` and XMP drift apart when one is edited without the other — by another
tool, or through `ensureInfo()`. `SyncMetadata` makes them agree again:

```ts
const report = doc.SyncMetadata('infoToXmp'); // or 'xmpToInfo'
console.log(report.changed, report.skipped);
```

It is an exact mirror over title, author, subject, keywords, creator (tool),
producer and the two dates: a field the source lacks is deleted on the target.
Dates are converted text to text (`D:20240603123045+02'00'` ↔
`2024-06-03T12:30:45+02:00`), keeping precision and offset, and one instant
spelled two ways counts as agreement. Only the `x-default` title and
description are written, so translations survive. A source date that does not
read is left alone and reported in `skipped`. When nothing differs the
document is left untouched, so a later `Sign()` still appends incrementally.
An XMP date with no zone designator is read as UTC, so beside an `/Info` date
carrying an offset it names a different instant, and either direction
rewrites the other side. `'xmpToInfo'` creates `/Info` when the document has
none, which PDF/A-4 forbids without a catalog `/PieceInfo` — on a PDF/A-4
document sync `'infoToXmp'`, or run `ConvertToPdfA('4')` afterwards.

### Save for a Historic PDF/X Workflow

When a printer specifies PDF/X-1a:2001 or PDF/X-3:2002, pass the edition to
both conversion and validation. Supply the press ICC profile that describes
the intended print condition. For a CMYK press:

```ts
const report = doc.ConvertToPdfX('1a:2001', {
  iccProfile: { bytes: pressProfile, n: 4, identifier: 'Custom CMYK' },
});
if (!report.passed) throw new Error(JSON.stringify(report.unresolved));
const bytes = doc.Save({ incremental: false, compressed: false });
const checks = Document.Open(bytes).ValidatePdfX('1a:2001');
```

Write a separate press copy when working from a signed source. A full rewrite
changes the signed bytes. The 2001 edition uses separate version
and conformance entries in the document information dictionary. The 2002
edition can carry color-managed artwork such as Lab. Independent preflight
passed two saved samples per edition with embedded press profiles. On the
profile-free X-3 sample, Qoppa flagged its CMYK and gray artwork even with
a registered condition name. [Preflight evidence](test/fixtures/pdfx/HISTORIC-OUTPUT.md)

### Import Scans at Their Recorded Size

`AddImagePages` appends pages immediately. TIFF, GIF and WebP can supply
multiple frames. JPEG, PNG and BMP each supply one. WebP requires
[`webpExecutable`](#import-animation-frames-and-export-webp).

```ts
import { Document } from '@asposefoss/pdf';

export function importScans(scanBytes: Uint8Array, frames?: number[]) {
  const doc = Document.New();
  try {
    const { pages, skipped } = doc.AddImagePages(scanBytes, {
      frames, dpi: 'metadata', honorExifOrientation: true,
    });
    return { pdf: doc.Save(), count: pages.length, skipped };
  } finally {
    doc.Close();
  }
}
```

Omit `frames` to import every frame. Frame indexes start at **zero**.
For example, `importScans(scanBytes, [2, 0, 2])` selects the first and
third frames once each, in source order. An empty list throws `TypeError`
and an out-of-range index throws `RangeError`. [TIFF export](#export-selected-pages-to-one-tiff)
takes **one-based** PDF page numbers.

Check `skipped` for the source `frame` and `reason` when a frame fails
to decode. The operation throws if no selected frame decodes. An unreadable
container, a missing codec or a resource limit can also stop the import.
Cancellation leaves completed pages in the document.

`dpi: 'metadata'` reads each TIFF frame's resolution, JPEG EXIF or JFIF density,
PNG pHYs, or BMP pixels per metre. For a JPEG, a usable EXIF value takes precedence
over JFIF on each axis. A missing, invalid, or unitless density falls back to
72 DPI on that axis when no other source supplies it.

`honorExifOrientation: true` applies JPEG rotation and mirroring to the PDF
placement and preserves the original JPEG bytes. A quarter turn exchanges the
physical page dimensions after DPI conversion. Missing or invalid orientation
uses the stored image orientation. Both options work independently, including
on `AddImagePagesAsync`. A numeric `dpi` sets both axes. With neither option,
one pixel occupies one point and the image is placed as stored.

### Import Animation Frames and Export WebP

`AddImagePages` reads animated GIFs directly. Each PDF page shows the whole
canvas as it appeared at that frame, including pixels retained from earlier
frames. Frame numbers start at zero. Selecting a subset preserves source order.

```ts
const doc = Document.New();
doc.AddImagePages(gifBytes, { frames: [0, 3] });
```

For WebP, install ImageMagick 7 with its WebP delegate and pass the path to
its executable (or `'magick'` if it is on your PATH). The same option works
with `AddImagePagesAsync` and `ToImageAsync`.

```ts
const webpExecutable = 'magick';
const { pages } = doc.AddImagePages(animatedWebpBytes, { webpExecutable });
const firstFrame = pages[0].ToImage({
  format: 'webp', webpExecutable, background: 'transparent',
});
```

Each export is one lossless WebP image. A missing codec raises
`UnsupportedFeatureError`. GIF and WebP frames use 72 DPI by default.

### Check Image Resolution for Print

For a print job requiring 300 DPI, list the placements that fall below the requirement on either image axis.

```ts
for (const page of doc.Pages) {
  for (const p of page.GetImagePlacements({ minDpi: 300 })) {
    if (p.belowMinDpi) console.log(p.page, p.bounds, p.dpiX, p.dpiY);
  }
}
```

`minDpi` must be positive and finite. A measured axis exactly at the minimum
passes. Omitting `minDpi` returns the same draws in content order with
`belowMinDpi` set to `false`.
Bounds use unrotated PDF page coordinates before clipping. DPI accounts for nested form transforms and the page's `/UserUnit`.
A collapsed image axis or invalid pixel dimension gives `null` for that axis. The threshold applies to each measurable axis.
Forms deeper than the document's `maxNestingDepth` raise `ResourceLimitError`.

### Edit One Image Placement

Use `page.Images` when you want to change all uses of an image resource
on that page. Use `page.GetImagePlacements()` to select one draw, including
an inline image or a single invocation of a shared Form. Two draws can
have identical bounds, so use content order to distinguish them.

This example replaces the first draw below 300 DPI on page one. It
returns the saved PDF and a PNG showing the original page on the left
and the edited page on the right. If no draw qualifies, it returns
`undefined`.

```ts
import { composeImages, Document } from '@asposefoss/pdf';

export function replaceFirstLowDpi(pdf: Uint8Array, replacement: Uint8Array) {
  const doc = Document.Open(pdf);
  const page = doc.Pages[0];
  const draw = page?.GetImagePlacements({ minDpi: 300 }).find(p => p.belowMinDpi);
  if (!draw) return undefined;

  const before = page.ToImage();
  draw.Replace(replacement);
  const after = page.ToImage();
  const preview = composeImages([before, after], { mode: 'horizontal' });
  return { output: doc.Save(), preview };
}
```

`draw.Hide()` omits only that draw. It can leave the original bytes in
the PDF, so it is unsuitable for redaction. `draw.Replace` accepts JPEG,
PNG, BMP or TIFF bytes. Use `{ page: 1 }` for the second TIFF frame.
Replacement keeps the original transform and optional layer membership,
promotes inline data to an image XObject and preserves an enclosing
stamp's `stampId`. Check the [new DPI](#check-image-resolution-for-print)
after replacing an image.

Keep the original handle to call its methods. A copy made with object
spread contains only the measurements. The handle follows its page
through reordering, while the reported `page` number reflects the time
of enumeration.

Call `GetImagePlacements()` again after editing. A stale handle throws
`RangeError`. The placement audit can see deeper than the editor supports.
Editing through more than eight nested Forms or copying a Form with a
structure-parent entry throws `UnsupportedFeatureError`.

### Extract and Replace Embedded Images

```ts
for (const img of doc.Pages[0].Images) {
  console.log(img.Name, img.Width, img.Height, img.ColorSpace, img.Bits, img.Filter);
  const raw = img.RawData;     // Original bytes, including any outer filters
  const data = img.Decode();   // Decoded samples, or JPEG bytes for DCTDecode
}
```

#### Export embedded images to files

Use `image.Save()` for an image XObject at its own pixel dimensions.
[`page.ToImage()`](#choose-a-raster-output-format) renders a whole page,
including placement and surrounding content. For a single image, use the
returned media type to name its file.

```ts
import { Document, imageExtension } from '@asposefoss/pdf';

export function firstPicture(input: Uint8Array) {
  const doc = Document.Open(input);
  try {
    for (const page of doc.Pages) {
      const image = page.Images[0];
      if (!image) continue;
      const { bytes, mediaType } = image.Save();
      return { bytes, mediaType, filename: 'picture.' + imageExtension(mediaType) };
    }
    return undefined;
  } finally {
    doc.Close();
  }
}
```

| Request | Output |
|---|---|
| `image.Save()` | An unmasked JPEG passes through unchanged. Other supported pictures become PNGs. A PNG can carry transparency from a PDF mask or enabled JPX opacity. |
| `image.Save({ format: 'png' })` | PNG, including when a JPEG needs decoding. |
| `image.Save({ format: 'jpeg', quality: 85 })` | JPEG with transparency composited onto white. Quality (1–100, default 75) applies only to newly encoded JPEGs. An unmasked JPEG still passes through. |

An unsupported format or an image that cannot be encoded raises
`UnsupportedFeatureError`. For a whole PDF in Node.js, use the batch helper.

```ts
import { saveImagesFile } from '@asposefoss/pdf';

export async function extractPictures(inputPath: string, outDir: string) {
  const { written, skipped } = await saveImagesFile(inputPath, outDir, {
    overwrite: false,
  });
  for (const { page, name, reason } of skipped) {
    console.warn('Page', page + 1, name, reason);
  }
  return { written, skipped };
}
```

The helper scans `page.Images` in document order, including nested form
resources. It creates the directory and writes each distinct sequence of
encoded bytes once. Names start at `img-1.jpg` or `img-1.png`. With no
images, both result arrays are empty. Inline `BI … EI` operators are
available through [`page.InlineImages`](#remove-an-inline-image) separately.

`written` contains paths. Ordinary encoding failures go into `skipped` with
a **zero-based** page index, resource name and reason. A resource limit or
file write failure rejects the call and leaves earlier files in place.
`overwrite` defaults to true. This example uses a fresh directory or unused
names to [avoid replacing existing files](#handle-partial-batches).

#### Replace or remove an image resource

Choose the scope before editing. A resource can be drawn several times
on one page or shared across pages.

| Goal | API | Scope |
|---|---|---|
| Replace an embedded picture | `page.Images[i].Replace(data, options)` | All uses of that image on this page, including nested forms. |
| Remove an embedded picture | `page.Images[i].Remove(options)` | All those draws and the image's resource entries on this page. |
| Remove an inline picture | `page.InlineImages[i].Remove()` | The addressed `BI … EI` operator and its placement group when present. |
| Edit just one occurrence | [`page.GetImagePlacements()`](#edit-one-image-placement) | One draw, including one invocation of a reused form. Use `Replace` or `Hide`. |

```ts
import { Document } from '@asposefoss/pdf';

export function editPicture(pdf: Uint8Array, replacement?: Uint8Array) {
  const doc = Document.Open(pdf);
  const image = doc.Pages[0]?.Images[0];
  if (!image) throw new Error('No image resource on page one');
  if (replacement) image.Replace(replacement);
  else image.Remove({ sanitize: true });
  return doc.Save();
}
```

`Replace` accepts the same [formats and TIFF frame selection](#insert-images)
as `AddImage`. It validates the replacement before changing the page.
Each draw keeps its original transform, which can stretch a picture with
different proportions. Layer membership (`/OC`) carries over. The new
picture supplies its own mask. Shared resources are copied as needed to
leave other pages unchanged.

`Remove()` leaves unrelated resource names alone. `sanitize: true` also
prunes unused font, XObject and graphics-state names from the page and
edited forms. A full save discards unreachable objects. An image still
referenced elsewhere survives. For sensitive content, see
[redaction](#redact-content).

#### Remove an inline image

`page.InlineImages` follows content order into forms. Each handle exposes
`Addr`, `Width`, `Height`, `Bits`, `ColorSpace`, `Filter`, `RawData` and
`Decode()`. There is no image resource to prune or standalone `Save()` method.

```ts
import { Document } from '@asposefoss/pdf';

export function removeFirstInline(pdf: Uint8Array) {
  const doc = Document.Open(pdf);
  const page = doc.Pages[0];
  const image = page?.InlineImages[0];
  if (!image) return undefined;
  console.log(image.Addr, image.Width, image.Height);
  image.Remove();
  return doc.Save();
}
```

Read the collection again after editing. Removing an operator can shift
later addresses. If the stored address no longer matches the original
inline dictionary and bytes, `Remove()` throws `RangeError`. Refresh
`page.Images` after replacement or removal as well.

#### Inspect a Scanned Page

Use `image.RawData` to inspect the stored stream, including any outer
filters. Use `image.Decode()` to remove those filters and get the data
listed below. Use `image.Save()` for a standalone image file or
`page.ToPixels()` to see the image as placed on the page.

```ts
import { Document } from '@asposefoss/pdf';

export function inspectScan(bytes: Uint8Array) {
  const doc = Document.Open(bytes);
  try {
    const page = doc.Pages[0];
    const image = page?.Images[0];
    if (!image) return undefined;
    const data = image.Decode();
    const rendered = page.ToPixels({ scale: 1 });
    return { filter: image.Filter, data, rendered };
  } finally {
    doc.Close();
  }
}
```

| Last filter | What `image.Decode()` returns |
| --- | --- |
| [CCITTFaxDecode](#ccitt-fax-decoding) | Packed rows of `Math.ceil(columns / 8)` bytes. With default parameters a set bit means black. |
| [JBIG2Decode](#jbig2-decoding) | Packed rows of `Math.ceil(width / 8)` bytes. With default DeviceGray mapping a set bit means white. |
| [DCTDecode](#jpeg-decoding) | Encoded JPEG bytes, even for lossless JPEG. |
| [JPXDecode](#jpeg-2000-decoding) | Interleaved 8-bit colour samples. `DecodeJpx()` also exposes opacity and dimensions. |
| Byte filters only | Decoded bytes after the filter chain and any predictors. |

Read packed rows most significant bit first and skip padding at the end
of each row. A 53-column fax row occupies seven bytes, with three unused
bits in the last byte. The rendered page applies image masks, `/Decode`
and placement transforms. At scale 1, each page point spans one pixel.
An image scaled on the page can therefore have different dimensions in
the render. For inline images, use `page.InlineImages`.

#### CCITT Fax Decoding

For `CCITTFaxDecode` images, `image.Decode()` returns packed 1-bit rows,
most significant bit first. Rows start on byte boundaries. A set bit
represents black by default. `/BlackIs1 true` inverts the returned bytes.
`page.ToPixels()` and `page.ToImage()` apply the PDF sample polarity and
the image's `/Decode` mapping when rendering.

Group 3 (one-dimensional or mixed) and Group 4 rows can switch to
uncompressed pixels and resume ordinary coding within the same row.
The decoder recognises the extension directly in the stream. Reserved
selectors, truncated literal codes and uncompressed runs that cross the
declared `/Columns` boundary raise `PdfParseError` in `image.Decode()`.

#### JPEG Decoding

For a `DCTDecode` image, `image.Decode()` returns the encoded JPEG bytes.
When rendering with `page.ToPixels()` or `page.ToImage()`, the decoder
uses centred bilinear interpolation to reconstruct subsampled colour
components before converting to RGB. It extends the outermost samples
at image edges, including when the width or height is odd.

For 12-bit DCT input the decoder reconstructs samples in the range
0–4095 and discards the low four bits before colour conversion. A flat
grayscale sample of 3600 becomes 225. This also applies when
[partially redacting a JPEG](#redact-part-of-a-12-bit-jpeg). The original
JPEG bytes remain available through `image.Decode()` before editing.

Standalone Huffman lossless JPEGs (SOF3) support 2–16 bits per sample
and all seven predictors. Rendering restores the point transform, then
scales the declared sample range to 0–255 with rounding. For example,
a 16-bit sample of 32768 renders as 128. Each restart resets prediction
for every component, including when the interval ends partway through
a row. An explicit Adobe transform takes precedence over RGB channel IDs.

#### JBIG2 Decoding

Use `image.Decode()` for the first page of a JBIG2 stream embedded in a PDF.
The PDF image supplies the output width and height. `RawData` holds the
original stream bytes, which may have other filters and depend on a
separate `/JBIG2Globals` stream. Pass the PDF to `Document.Open`. A standalone
JBIG2 file uses a different container.

This example counts zero samples in the first JBIG2 image on the first PDF
page. With the default DeviceGray mapping those samples are black. For a
stencil, an inverted `/Decode` array or a scaled image, use `page.ToPixels()`
to inspect the rendered result.

```ts
import { Document } from '@asposefoss/pdf';

export function inspectJbig2(bytes: Uint8Array) {
  const doc = Document.Open(bytes);
  try {
    const image = doc.Pages[0]?.Images.find(i => i.Filter === 'JBIG2Decode');
    if (!image) return undefined;
    const width = image.Width;
    const height = image.Height;
    const data = image.Decode();
    const stride = Math.ceil(width / 8);
    let zeroSamples = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const byte = data[y * stride + Math.floor(x / 8)];
        if ((byte & (0x80 >> (x % 8))) === 0) zeroSamples++;
      }
    }
    return { width, height, stride, zeroSamples };
  } finally {
    doc.Close();
  }
}
```

Rows start on byte boundaries, most significant bit first. For example,
an 83-pixel row occupies 11 bytes. Ignore its last five bits. The decoder
reads shared dictionaries and selects the first embedded page before
resolving references. A later page can reuse segment numbers without
changing the result.

| Region | How the decoder builds the image |
|---|---|
| Generic | Arithmetic templates 0–3 with adaptive pixels and typical row prediction, or MMR (Group 4) coding. |
| Text | Symbol dictionaries supply glyph bitmaps. Arithmetic or Huffman data selects and positions them. A dictionary can refine one symbol or combine several. Individual placements can also refine a symbol. |
| Halftone | A pattern dictionary supplies the tiles. Arithmetic or MMR bit planes select a pattern at each grid position. Arithmetic coding can skip cells outside the region. |
| Refinement | Templates 0 and 1 support typical prediction. An intermediate region can supply the reference bitmap. Without one, an immediate refinement reads the underlying page and replaces that rectangle. |

Intermediate regions stay off the page until used. Immediate regions
paint over the declared page background, clipped to the page. The five
combination operators are OR, AND, XOR, XNOR and REPLACE. Huffman data
can use standard tables B.1–B.15 or custom tables from segment 53.
Refinement bitmaps use arithmetic coding even in Huffman text.

**Limits and errors.** A striped page can have unknown height. Only
immediate generic regions (types 38 and 39) accept `0xffffffff` as their
data length, with an arithmetic or MMR end marker and a four-byte row
count. Missing terminators, invalid stripes, excessive symbol counts and
invalid export runs raise `PdfParseError`. An unassigned segment type
reaching the decoder raises `UnsupportedFeatureError`. The
[image pixel limit](#open-untrusted-pdfs-under-resource-limits) applies
to pages, regions, halftone grids and individual symbols. Exceeding it raises
`ResourceLimitError`.

For an HTML copy of a scan, choose a [PNG backdrop](#choose-an-html-backdrop).
To reduce PDF size, see [lossless JBIG2 compression](#compress-bilevel-scans-with-jbig2).
That optional encoder writes generic regions only.

#### JPEG 2000 Decoding

For an image from `page.Images` with `image.Filter === 'JPXDecode'`, choose
the operation that returns the data you need.

| Goal | Operation | Result |
|---|---|---|
| Read the original image bytes | `image.RawData` | Encoded stream data. A preceding filter such as Flate can still wrap the JP2 or J2K bytes. |
| Read colour samples | `image.Decode()` | Interleaved 8-bit colour bytes, with no alpha or PDF masks applied. |
| Inspect channels and precision | `image.DecodeJpx()` | A `JpxImage` with the same colour bytes, decoded dimensions and any declared JP2 opacity plane. |
| Export a picture | `image.Save()` | A PNG with PDF transparency applied. Request `{ format: 'jpeg' }` to flatten onto white. |
| See the picture in place | `page.ToImage()` or `page.ToSvg()` | A rendered page including placement, transforms and masking. |

`image.Width`, `Height`, `Bits` and `ColorSpace` describe the PDF dictionary.
For example, if the PDF omits `/BitsPerComponent` on a 12-bit grayscale
image, `image.Bits` defaults to 8 while `image.DecodeJpx().bitDepth` is 12.
Use the decoded dimensions and channel count to index samples. This
example reads the centre pixel of each JPEG 2000 image on `page`.

```ts
for (const image of page.Images) {
  if (image.Filter !== 'JPXDecode') continue;
  const { width, height, comps, bitDepth, data, alpha, premultiplied } = image.DecodeJpx();
  const x = Math.floor(width / 2);
  const y = Math.floor(height / 2);
  const pixel = y * width + x;
  const colour = data.subarray(pixel * comps, (pixel + 1) * comps);
  console.log(image.Name, bitDepth, colour, alpha?.[pixel], premultiplied);
}
```

**Supported streams.** The TypeScript decoder reads JP2 containers and bare
J2K codestreams without a runtime dependency. It handles multiple tiles and
tile-parts, nonzero image and tile origins, custom precincts, multiple quality
layers and all five progression orders (LRCP, RLCP, RPCL, PCRL and CPRL).
It supports the reversible 5/3 and irreversible 9/7 wavelet transforms,
MQ arithmetic coding, both EBCOT tiers and the RCT and ICT transforms.
Colour output includes grayscale, RGB and CMYK.

Signed and unsigned components from 1 to 16 bits are scaled over their
full range to 8 bits, rounding to the nearest value. `DecodeJpx().bitDepth`
reports the first component's original precision. The decoder expands
subsampled components on the image grid, including at odd tile edges.
For JP2 images tagged as sYCC (`colr` value 18), it converts to RGB at
source precision before scaling. Bare J2K streams with three components
are treated as RGB after any codestream transform.

For JP2 files, the decoder expands palette entries (`pclr`) through the
component map (`cmap`) and orders the resulting channels by their definitions
(`cdef`). `Decode()` returns the colour samples. `DecodeJpx()` also exposes
declared opacity as a separate `alpha` array with one byte per pixel
(0 transparent, 255 opaque). When present, `premultiplied` is `true` for
associated colour samples and `false` for straight alpha. The decoder leaves
associated samples premultiplied. Four CMYK channels remain four colour
samples per pixel. An embedded ICC header identifies gray, RGB or CMYK
samples without applying a profile transform.

**Rendering and export.** The PDF can omit `/ColorSpace` and
`/BitsPerComponent`. Rendering and `Save()` use the decoded grid and
interpret a declared JP2 opacity channel according to the PDF dictionary.

| `/SMaskInData` | How the image is painted |
|---|---|
| Absent or 0 | Ignore embedded opacity and use the stored colour samples. |
| 1 | Use embedded opacity. A JP2 `cdef` type 2 marks the colour as premultiplied. |
| 2 | Use embedded opacity and treat colour as premultiplied. |

For premultiplied colour the renderer divides by the original alpha once
before colour conversion. A usable PDF `/SMask` takes precedence over a
stencil or colour-key `/Mask`. Either replaces embedded opacity for painting.
These settings leave `Decode()` and `DecodeJpx()` unchanged.

**Packet and component support.** Code-blocks can combine selective arithmetic coding
bypass (`BYPASS`), context reset (`RESET`), termination after each pass
(`TERMALL`), vertical stripe causality (`VSC`), predictable termination
(`PTERM`) and segmentation symbols (`SEGSYM`). An invalid cleanup symbol
raises `PdfParseError`.

The decoder follows progression changes (`POC`) and reads packet headers
inline or from the main header (`PPM`) or tile-part header (`PPT`). It checks
packet sequence numbers (`SOP`) and header boundaries (`EPH`) when signalled.
Missing or duplicate packed header fragments raise `PdfParseError`, even
when recovery is enabled.

Coding and quantization settings are resolved separately for each component.
The decoder checks the tile's component settings (`COC`/`QCC`) first, then
its defaults (`COD`/`QCD`), then the main header's component settings and
defaults. A tile's Maxshift region of interest (`RGN`) replaces the main
header's shift for that component. A shift of zero clears it.

**Limits.** The library decodes JPEG 2000 and exports PNG or JPEG files.
It has no JPEG 2000 encoder. The `maxImagePixels` limit applies both to
the dimensions in the PDF and to the decoded image grid.

`Decode()` and `DecodeJpx()` throw `UnsupportedFeatureError` for derived
quantization, ROI styles other than Maxshift, components above 16 bits and
more than four codestream components. Unsupported JP2 colour models and
per-colour opacity also raise `UnsupportedFeatureError`. A multiple-component
transform requires matching sample grids and wavelet transforms for its
first three components. Recovery leaves those checks in place.

#### Recover a Truncated JPEG 2000 Image

Use `DecodeJpx({ recover: true })` on an image XObject to extract samples
from complete packets when the input ends inside a tile. Check `recovery`
before treating the image as complete. Missing detail or colour can affect
the whole image even though the dimensions are unchanged.

```ts
for (const image of page.Images) {
  if (image.Filter !== 'JPXDecode') continue;
  const { width, height, comps, data, recovery } = image.DecodeJpx({ recover: true });
  if (recovery) {
    const { reason, completePackets, totalPackets, packetOffset } = recovery;
    console.warn(image.Name, reason, completePackets, 'of', totalPackets, 'at byte', packetOffset);
  }
  console.log(width, height, comps, data.length);
}
```

Complete images have no `recovery` field. On a recoverable cut, the decoder
discards the entire unfinished packet. The reason is `truncated-header` or
`truncated-body`. Packet counts refer to the affected tile and include empty
packets. `packetOffset` counts bytes before that packet in the tile's data
across tile-parts, excluding tile-part headers and separately packed headers.

Recovery requires a short final tile-part, valid tile-part indices, space
for at least one header byte per declared packet and at least one complete
packet with coded data in the affected tile. Malformed lengths can still
raise `PdfParseError`. Unsupported features and resource limits still raise
`UnsupportedFeatureError` and `ResourceLimitError`, respectively.

On a truncated packet, strict `Decode()` and `DecodeJpx()` raise
`PdfParseError`. The recovery option applies to one call. It leaves the
PDF stream unchanged, so a later `Save()` or page render still uses strict
decoding. Use the returned samples directly if you need the partial image.

### Use File-Based Helper Methods

Every Node helper that writes files accepts `overwrite` in its final options
object. The default follows [the replacement rules of `WriteTo`](#write-a-pdf-to-disk).
This includes both buffered and streamed calls to `mergePdfFiles`.

#### Create a file only if the name is free

Pass `{ overwrite: false }` to publish the flushed temporary file with a
hard link. If two writers compete for the same name, at most one succeeds.
An occupied name, including a dangling symbolic link, rejects with `EEXIST`.
If hard links are unavailable, the helper propagates the filesystem error.
For a form import, supply a fresh third argument because the default output
path is the input PDF.

```ts
import { importJsonFile } from '@asposefoss/pdf';

async function publishFilledForm(input: string, data: string, output: string) {
  try {
    await importJsonFile(input, data, output, { overwrite: false });
    return 'created';
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EEXIST') {
      return 'occupied';
    }
    throw error;
  }
}
```

If the link succeeds but removing the temporary sibling fails, the error
identifies both paths and reports that the destination was published.
The complete file is already visible. Check the destination before retrying.

#### Handle partial batches

Each file is published independently. A later write failure stops the batch
and leaves earlier files in place.

| Helper | What can remain after an error |
|---|---|
| `splitPdfFile` | With `overwrite: false`, an occupied `page-3.pdf` leaves the first two pages published, page 3 intact and later pages untouched. |
| `saveImagesFile` | Ordinary encoding failures go into `skipped`. A resource limit or write failure rejects the call and leaves earlier files in place. |
| `saveMarkdownFile` | The Markdown file is published first. A failed image write can leave a reference to a missing or pre-existing image. |

#### File helper examples

```ts
import {
  PageFormat, splitPdfFile, readMetadataFile, updateMetadataFile, clearMetadataFile, savePageImageFile,
  saveImagesFile,
  exportFdfFile, exportXfdfFile, importFdfFile, importXfdfFile, exportJsonFile, importJsonFile,
  exportXmlFile, importXmlFile, htmlFileToPdf, docxFileToPdf,
} from '@asposefoss/pdf';

await splitPdfFile('input.pdf', 'out/');             // writes out/page-1.pdf, page-2.pdf, ...
await splitPdfFile('input.pdf', 'archive/', { overwrite: false });
const meta = await readMetadataFile('input.pdf');
await updateMetadataFile('in.pdf', 'out.pdf', { title: 'New', author: null }); // null deletes a field
await clearMetadataFile('in.pdf', 'out.pdf');
await savePageImageFile('in.pdf', 0, 'page1.png', { scale: 2 }); // first page, default PNG
await savePageImageFile('in.pdf', 0, 'page1.jpg', { format: 'jpeg', quality: 85 });

// Every embedded image, one file per distinct picture: out/img-1.jpg, img-2.png, ...
// The extension comes from the encoder's media type, never from the source image.
const { written, skipped } = await saveImagesFile('in.pdf', 'out/images');
await exportXfdfFile('form.pdf', 'data.xfdf');                   // or exportFdfFile
await exportXfdfFile('doc.pdf', 'notes.xfdf', { annotations: true });
const report = await importXfdfFile('form.pdf', 'data.xfdf', 'filled.pdf'); // outPath defaults to in-place
await importXfdfFile('doc.pdf', 'notes.xfdf', 'out.pdf', { annotations: true });
await exportJsonFile('form.pdf', 'data.json', { indent: 2, respectNoExport: true });
await importJsonFile('form.pdf', 'data.json', 'filled.pdf');
await exportXmlFile('form.pdf', 'data.xml');
await importXmlFile('form.pdf', 'data.xml', 'filled.pdf');

// HTML in, PDF out. The encoding comes from the bytes (BOM, then the
// document's own <meta charset>), and a relative <img src> is read from beside
// the HTML file — confined to its directory, so a URL, an absolute path or a
// `..` climb is refused and reported instead of fetched or followed.
const { skipped: skippedHtml } = await htmlFileToPdf('page.html', 'out.pdf', { format: PageFormat.A4 });

// Word in, PDF out, with the same kind of report.
const docx = await docxFileToPdf('report.docx', 'report.pdf');
```

### Remove Hidden Data

`Sanitize` removes what a document carries beyond what it shows, in place. Every category is on
by default; pass `false` for one to keep it.

```typescript
import { Document } from '@asposefoss/pdf';

const doc = Document.OpenFile('contract.pdf');
const report = doc.Sanitize({ annotations: false }); // keep comments, remove the rest
console.log(report.metadata);  // { info: true, xmp: 1 }
console.log(report.actions);   // { openAction: true, documentJavaScripts: 2, … }
console.log(report.forms);     // { widgets: 14 } — field values baked into the page
doc.WriteTo('contract-clean.pdf');
```

`privateData` covers what no viewer shows at all: `/PieceInfo` application data on the
catalog, pages and form XObjects, page thumbnails, web-capture data and the `/Perms` dictionary
that grants Reader usage rights. Acrobat's embedded search index, a word index of the document's
text, lives in the catalog's `/PieceInfo` as `/SearchIndex`, so it goes too, and the report's
`privateData.searchIndex` says when one was there. To retain other permissions,
use [selective usage rights removal](#remove-reader-usage-rights).

`pagesToImages` is the one category off by default, because it is lossy. It replaces every
page's content with its rendering, which removes what a page hides in its own content: white text
on white, text under an image, glyphs clipped away. Each page keeps its size, rotation and every
link or bookmark that points at it; kept annotations stay annotations and are not baked in. No
text layer is kept, since one built from the page's own text would carry exactly the hidden text
being removed — run `MakeSearchable` afterwards to OCR the rendering instead:

```typescript
doc.Sanitize({ pagesToImages: { dpi: 200, format: 'jpeg', quality: 80 } });
await doc.MakeSearchable(engine); // every page is now image-only, so it reads them all
```

Save the result with a plain `Save()` or `WriteTo()`. That writes a fresh file holding only
what the document still reaches, so earlier revisions and removed objects are gone. After
`Sanitize`, `Save({ incremental: true })` is refused: an incremental update appends to the
bytes the document was opened from, and those still hold everything that was removed.

A GoTo action on a link or bookmark becomes a plain destination, so navigation survives while
the action does not; every other action and every `/AA` goes. A section of the report is
`undefined` when its category was kept. Removing XMP also removes any PDF/A or PDF/UA
identification. An unknown option or any signature field, even an empty one,
causes rejection before changes. A file with only the AppendOnly flag and
no signature field can be sanitized. Its next save drops earlier revisions.

### Optimize Fonts, Images and Structure

`doc.Optimize(opts?)` edits the live document. Save the result to measure
the actual size change. Run this before adding signature fields. Even a
blank signature field causes `UnsupportedFeatureError`.

| Option | Effect |
|---|---|
| `fonts` | Subset already-embedded fonts to the glyphs actually shown |
| `dedup` | Merge duplicate streams: byte-identical ones (font programs, JPEGs), and images whose decoded samples match even when one is stored raw and another Flate/LZW/RunLength/ASCII-coded |
| `compress` | Flate unfiltered streams; re-deflate Flate streams at max level |
| `dr` | [Prune unused form resources](#prune-unused-form-resources) first by default. Check `report.dr.skipped` for XFA or an incomplete scan. |
| `unembedStandard14` | **Off by default.** Remove the font program from eligible simple Type 1 fonts naming a Latin Standard-14 face. Viewers supply the outlines, so visible text can shift even with identical PDF widths. The optimizer keeps fonts embedded when XMP declares PDF/A, PDF/X or PDF/UA, or when `/Info` declares PDF/X. It reports the declaration or any encoding risk in `unembedSkipped`. A declaration alone does not establish conformance. [Viewer measurements](docs/superpowers/notes/2026-12-14-font-unembedding.md) |
| `jbig2` | **[Lossless, off by default](#compress-bilevel-scans-with-jbig2).** Encode eligible 1-bit DeviceGray image XObjects and stencils as JBIG2 generic regions, only when the complete payload is smaller; report rewrites and declines in `report.jbig2` |
| `images` | **Lossy.** Downsample images to `dpi` and recompress them as JPEG at `quality`; `progressive: true` writes spectral-selection progressive JPEG (no successive approximation) — the same pixels as baseline, measured 1.5–2.2% smaller for a photograph at the default 4:2:0 |

`fonts`, `dedup`, `compress`, and `dr` are lossless and default **on**. `images` is
lossy and is **off unless supplied** — there is no `images: true` shorthand, so
the pass cannot run at settings you did not choose. `report.lossy` records
whether it ran.

```ts
const report = doc.Optimize({ compress: false });
console.log(report.bytesSaved, report.skipped);
doc.WriteTo('optimized.pdf');

// Opt in to the lossy image pass.
const r = doc.Optimize({ images: { dpi: 150, quality: 75 } });
console.log(r.lossy, r.images, r.skippedImages);
```

Returns an `OptimizeReport`: per-font glyph counts (one entry per font *program*
— a program two font dicts share is shrunk once, against the union of what both
show), a `skipped` list explaining any font left untouched, per-image dimensions
and savings, a `skippedImages` list, and an **estimated** `bytesSaved` (a
raw-delta sum, not a file-size delta — only `Save()` produces bytes).

#### Check Standard-14 Font Removal

To measure font removal alone, disable the four default optimization
passes. This example operates on a copy opened from the supplied bytes.

```ts
import { Document } from '@asposefoss/pdf';

export function checkFontRemoval(bytes: Uint8Array) {
  const doc = Document.Open(bytes);
  const { unembedded, unembedSkipped } = doc.Optimize({
    unembedStandard14: true,
    fonts: false, dr: false, dedup: false, compress: false,
  });
  return { unembedded, unembedSkipped, output: doc.Save() };
}
```

Check `unembedded` for each `baseFont` and the estimated `bytesSaved`.
A shared program can save zero bytes if another descriptor still uses it.
`unembedSkipped` gives a `reason` for declined Standard-14 fonts. Custom
faces fall outside this pass. A shared descriptor stays intact unless
every font using it qualifies.

Compare the saved output with the original in your target viewers.
Unchanged text and advance widths can hide changes in ink placement.
The [eight-case comparison](docs/superpowers/notes/2026-12-14-font-unembedding.md)
found visible differences beyond the study thresholds in at least one
viewer for every case. The option remains limited to eligible simple
Latin Standard-14 Type 1 fonts.

#### Compress Bilevel Scans with JBIG2

To change only eligible 1-bit images, turn off the four default optimization
passes. This example leaves photographic images alone and returns both the
saved file and the statistics for the bilevel pass.

```ts
import { Document } from '@asposefoss/pdf';

async function compressScans(input: Uint8Array) {
  const doc = Document.Open(input);
  const { jbig2 } = await doc.OptimizeAsync({
    jbig2: true, fonts: false, dedup: false, compress: false, dr: false,
  });
  for (const { objNum, reason } of jbig2.skippedImages) console.log(objNum, reason);
  return { bytes: doc.Save(), jbig2 };
}
```

The encoder preserves sample values and dimensions. It uses a generic
region without symbol substitution, so a repeated letter cannot be replaced
by a similar one. A replacement must beat the original stream's byte length
including the JBIG2 headers. It keeps `/Decode`, masks, metadata and shared
references. The PDF version rises to at least 1.4 when needed.

| Input | Result of the JBIG2 pass |
| --- | --- |
| Indirect 1-bit DeviceGray image or stencil | Try raw samples or a chain of Flate, LZW, ASCII85, ASCIIHex and RunLength filters. Reconstruct predictors before encoding. |
| Existing image codecs, Brotli, external streams, unsupported colour spaces or invalid sample lengths on candidates | Keep the image and record a reason. A resource limit still throws `ResourceLimitError`. |
| Document declaring PDF/A-1 | Skip candidates because the target prohibits JBIG2. For a planned [PDF/A-1 conversion](#flatten-transparency-for-pdfa-1), leave `jbig2` off from the start. |
| Inline image | Outside this pass. It has no separate image object to replace. |

`report.jbig2.images` records each rewritten object's number, dimensions and
savings. `report.jbig2.bytesSaved` contributes to `report.bytesSaved`.
The top-level `images` and `skippedImages` arrays belong to the separate
JPEG pass. Only that pass sets `lossy`. Both optimization methods report
`jbig2` after each candidate, including skips. Cancellation can leave earlier
replacements in place.

#### Prune Unused Form Resources

[Removing a field](#remove-a-field) can leave a font in the form's default
resources (`/AcroForm /DR`). `doc.Optimize()` prunes unused entries first.
Pass `{ dr: false }` to disable this step. This example runs it in isolation.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const form = doc.Form;
form.AddTextField({ name: 'keep', page: 1, rect: [72, 700, 240, 724] });
form.AddTextField({
  name: 'draft', page: 1, rect: [72, 650, 240, 674], font: 'Times-Bold',
});
form.RemoveField('draft');
const { dr } = doc.Optimize({ fonts: false, dedup: false, compress: false });
console.log(dr.removed, dr.bytesSaved, dr.skipped); // ['Font/TiBo'] 0 undefined
const saved = Document.Open(doc.Save());
console.log(saved.Form.Fields.map(f => f.FullName)); // ['keep']
saved.Close();
doc.Close();
```

The form's default appearance (`/DA`) still needs Helvetica. Times Bold
has no embedded program here, so removing its name frees zero stream
bytes. `dr.bytesSaved` counts only raw stream payloads made unreachable
by pruning. A shared stream still used by a page contributes zero.
Compare actual saved files to measure the size change.

The scan follows reachable `/DA` strings, including those on widgets and
FreeText annotations. It checks every normal, rollover and down appearance
state against its own resources first, then follows dependencies of retained
default resource streams. It prunes unused names in `Font`, `XObject`,
`ExtGState`, `ColorSpace`, `Pattern`, `Shading` and `Properties`, removing
category dictionaries and `/DR` when pruning empties them.

If `/AcroForm` contains `/XFA`, the pass skips pruning because XFA packets
can name additional resources. An unreadable default appearance, appearance
stream or required resource stream also stops this pass before deletion.
`dr.skipped` gives the reason, `dr.removed` is empty and `dr.bytesSaved`
is zero. Other enabled passes can still run. An opt-out or a scan that
finds nothing to remove leaves `dr.skipped` undefined.

#### Downsample Photographs

The lossy `images` pass measures effective DPI at every placement and uses
the largest required dimensions. It never upsamples. It replaces a stream
only when the new JPEG is strictly smaller. Images are skipped — and reported in `skippedImages` with a reason —
when they are image masks, non-8-bit, indexed, bilevel (JBIG2/CCITT), carry a
`/Mask` or `/Decode`, use a colorspace with no JPEG equivalent, or are never
drawn by the content scan (which is what leaves an `/SMask` untouched).

### Save Streams with Brotli

Choose `streamFilter: 'BrotliDecode'` for a **full save** when every reader
supports the PDF Association's Brotli extension. Opening a file with Brotli
streams needs no special option. Use an unsigned input for this example.

```ts
import { Document } from '@asposefoss/pdf';

async function saveWithBrotli(input: Uint8Array) {
  const doc = Document.Open(input);
  const bytes = await doc.SaveAsync({ streamFilter: 'BrotliDecode' });
  const reopened = Document.Open(bytes);
  console.log(reopened.Version, reopened.Pages.length);
  return bytes;
}
```

`Save` accepts the same option. The writer sets the output version to at
least 2.0 and adds or updates level 1 under `/Extensions /PDFa` on the
output catalog. It preserves unrelated extensions. The live document and
the default filter choice for subsequent saves stay unchanged.

- The writer replaces eligible byte-filter chains, even if the new payload
  is larger. It skips image codecs such as JBIG2 and JPEG, unknown filters,
  XMP metadata, object streams and cross-reference streams. The `filter`
  progress count includes objects examined and skipped.
- `compressed: true` controls object packing separately. Brotli can be
  combined with that option and with encryption. Re-filtering runs before
  encryption. It is incompatible with incremental and linearized output.
  Review [signed-save rules](#save-a-reopened-signed-pdf) before rewriting
  a signed document.
- Reading uses Node's Brotli decoder with [document limits](#open-untrusted-pdfs-under-resource-limits)
  on decoded data, expansion and page content. Chained byte filters and
  TIFF and PNG predictors are supported. `encodeStream` creates one stream.
  Only the document writer can add the catalog declaration.
- The `/PDFa` extension key identifies the PDF Association. PDF/A and PDF/X
  validators report Brotli streams as unsupported. The corresponding
  conversions leave those findings unresolved. Omit the option when
  creating a file for those standards.

### Migrate a PDF to 2.0

`doc.Version` reports the catalog's `/Version` when present, otherwise the
source or inherited version. A new document defaults to `'1.7'`. An ordinary
full save preserves a PDF 2.0 input. Features such as compressed output can
raise an older version at save time. Page extraction preserves the source
version and merging carries the highest version among the sources.
`doc.ID` returns `{ original, modified }` as upper-case hexadecimal, or
`undefined` when a valid pair of trailer identifiers is absent. Open the saved
bytes to inspect the identifiers the writer emitted.

```ts
import { Document } from '@asposefoss/pdf';

function migrate(input: Uint8Array) {
  const doc = Document.Open(input);
  const before = { version: doc.Version, id: doc.ID };
  const report = doc.ConvertToPdf20();
  const bytes = doc.Save({ incremental: false });
  const saved = Document.Open(bytes);
  console.log(before, report.changes, saved.Version, saved.ID);
  return bytes;
}
```

Use this example for an unsigned, unencrypted input. `ConvertToPdf20()`
updates the document in place. Its report contains `previousVersion`,
`version` and `changes`. Entries have kind `version`, `metadata` or `remove`.
Run it after editing and write the result with a full save.
The migration moves legacy `/Info` fields into XMP, prefers existing XMP
properties, and retains `/CreationDate` and `/ModDate` in `/Info` where the
document's profile permits them. Custom text fields use Adobe's `pdfx`
namespace. The report identifies each metadata decision, version change, and
removed dictionary entry, including obsolete resource, font, and usage-rights
entries. Read the migrated metadata with `GetXmp()` or `GetXmpValue()`.
To remove only reader rights while keeping the PDF version and metadata,
use [RemoveUsageRights](#remove-reader-usage-rights).

The migration refuses signed or timestamped documents, incompatible PDF/A,
PDF/UA, and PDF/X identification, and retained legacy encryption. With a
legacy encrypted source, re-encrypt with AES-256 and reopen before
migrating. An explicit plaintext rewrite is also possible when intended.
Retained encryption must use a supported AESV3 configuration. Save and
reopen the migrated file before signing it with retained encryption or
appending signatures, timestamps, or
long-term validation data. PDF/A and accessibility conformance have their own
validation and conversion APIs.

### Validate and convert PDF/A-4

Pass the same target to `ValidatePdfA` and `ConvertToPdfA`. These APIs
check a subset of the rules for each level. A passing report covers those
checks only. Use a separate conformance validator when you need independent
verification.

| Target | Identification written in XMP | What to check |
|---|---|---|
| `'4'` | Part 4, revision 2020, no conformance property | An empty conformance value is invalid. An embedded file produces an `EmbeddedFileConformance` warning because the validator does not inspect its contents recursively. |
| `'4e'` | Part 4, revision 2020, conformance `E` | The engineering target permits 3D and RichMedia annotations and `SetOCGState` actions that the base target rejects. |
| `'4f'` | Part 4, revision 2020, conformance `F` | The validator checks for `/Names /EmbeddedFiles`. A missing entry yields `EmbeddedFilesRequired`. Conversion cannot supply the attachment for you. |

Use an unsigned, unencrypted input for this example. It validates the
source, repairs a private copy and reopens the saved PDF. It returns
output bytes only when both the conversion and the final check pass.

```ts
import { Document } from '@asposefoss/pdf';

export function archiveCopy(input: Uint8Array, level: '4' | '4e' | '4f' = '4') {
  const doc = Document.Open(input);
  try {
    const before = doc.ValidatePdfA(level);
    const conversion = doc.ConvertToPdfA(level);
    if (!conversion.passed) return { before, conversion };

    const bytes = doc.Save({ incremental: false });
    const saved = Document.Open(bytes);
    try {
      const after = saved.ValidatePdfA(level);
      return { before, conversion, after, pdf: after.Passed ? bytes : undefined };
    } finally {
      saved.Close();
    }
  } finally {
    doc.Close();
  }
}
```

- **Validation** reads the document without editing it. `ValidationReport.Issues`
  includes both `Errors` and `Warnings`. Only errors make `Passed` false.
  Inspect each issue's `rule`, `clause`, `message` and available location.
- **Conversion** edits in place. `ConversionReport.applied` describes repairs,
  `unresolved` contains remaining errors and `passed` reflects those errors.
  A failed report can still mean the document changed. Review warnings on
  the reopened file. The async counterparts return the same reports.
- **Attachments** belong in the document's [embedded file list](#embed-files-and-attachments).
  Add the intended file before conversion to `'4f'`. Check its name and
  bytes after reopening. Part 4 can remove an on-page attachment icon
  while retaining a document attachment. Conversion fills missing file
  relationships, Unicode filenames from `/F` and stream MIME types where possible.

Part 4 sets the catalog version to 2.0. A standalone save writes the new
header. Conversion copies the title, author, subject, keywords and
modification date from `/Info` into XMP when present. It removes `/Info`
unless the catalog carries `/PieceInfo`, in which case it keeps at most
`/ModDate`. Preserve any custom metadata separately. With
`preserve: ['info']`, an incompatible dictionary can leave
`InfoRestriction` unresolved.

The part 4 checks differ from parts 1–3. For example, the converter keeps
JavaScript actions at part 4. Check accessibility separately with
`ValidatePdfUa`. For colour, the default output intent uses sRGB.
Automatic device-colour repair targets RGB and preserves named spot colours.
Supplying `iccProfile` for a CMYK output intent does not convert RGB artwork
to CMYK. Use [document colour conversion](#convert-colours-to-gray-rgb-or-cmyk)
before the standards pass if you need that transform.

### Embed Registered Fonts During Standards Conversion

Register a directory containing the fonts used in the PDF, then enable the
embedding pass on the conversion that needs them:

```ts
doc.RegisterFontFolder('./fonts');
const report = doc.ConvertToPdfA('3b', { embedFonts: true });
for (const font of report.fontEmbedding?.skipped ?? []) {
  console.log(font.name, font.reason);
}
if (!report.passed) console.log(report.unresolved);
```

`ConvertToPdfUa({ embedFonts: true })` also uses registered faces. The
converters check character coverage, advances and embedding permissions.
Use `fontEmbedding` to inspect individual font decisions and `unresolved` for
the findings from final document validation. On PDF/A conversion,
`preserve: ['fontEmbedding']` skips both registered fonts and bundled substitutes.

### Flatten Transparency on Selected Pages

```ts
const { affected, skipped } = doc.FlattenTransparency({ pages: '2-4,7', dpi: 150 });
for (const { page, reason } of skipped) console.log(page, reason);
```

`pages` accepts a one-based list or range string and defaults to all pages.
Each affected page becomes an opaque raster of its visible content at the
requested DPI (default 150, maximum 1200). This fixes the resolution of vector
art and the visible configuration of layers. Annotations remain interactive.
Searchable text is retained by default. Set `retainText: false` for image-only
page content. Call `Save()` to write the result.

`affected` lists the flattened page numbers. Each skipped selection has a
reason: `no-transparency`, `tagged-page`, or `annotation-resources` when an
annotation appearance depends on page resources. A signature field anywhere
in the document gives every selected page the reason `signature-field`, even
when the field is empty. Both lists use ascending page order.

### Flatten Transparency for PDF/A-1

Use [`FlattenTransparency`](#flatten-transparency-on-selected-pages) for
specific pages or image-only output. For PDF/A-1 conversion, the default
pass removes inert transparency groups. It leaves real transparency
unresolved. Opt in to rasterizing eligible pages if the loss of scalable
artwork is acceptable.

```ts
import { Document } from '@asposefoss/pdf';

async function prepareArchiveCopy(input: Uint8Array) {
  const doc = Document.Open(input);
  const report = await doc.ConvertToPdfAAsync('1b', {
    flattenTransparency: { dpi: 150 },
  });
  for (const change of report.applied) {
    if (change.rule === 'Transparency') console.log(change.page?.Number, change.action);
  }
  if (!report.passed) return { issues: report.unresolved };
  const bytes = doc.Save();
  return { bytes, validation: Document.Open(bytes).ValidatePdfA('1b') };
}
```

`ConvertToPdfA` uses the same options. `true` selects 150 DPI. A custom
`dpi` must be finite, positive and at most 1200. Both `'1a'` and `'1b'`
support this pass. Other PDF/A parts skip it. The pass renders the entire
affected page against its backdrop so overlapping shapes, blend modes and
soft masks composite together. It preserves page references, rotation and
crop boxes. Annotations stay interactive and separate from the page image.

An invisible embedded layer keeps decoded text searchable, including
vertical writing, mixed directions and Unicode sequences. This depends on
the existing text mappings. To recognize text in a scan, use [OCR](#recognize-text-on-scanned-pages).

| Condition | Effect on PDF/A-1 rasterization |
| --- | --- |
| `preserve: ['transparency']` or any signature field, even empty | Skip this pass for the document. Other conversion passes can still edit it. |
| Preserved `optionalContent` with catalog layers or preserved `postScript` with page resources using it | Keep the content that rasterization would discard. |
| Page structure associations or an annotation appearance relying on page resources | Leave that page intact during this pass. |

The `transparency-pages` progress phase counts examined pages. Inspect
`applied` for actual repairs. Cancellation can leave earlier pages converted.
The final validation errors determine `unresolved` and `passed`. Check the
saved file against the intended profile before distributing it. Avoid adding
[JBIG2](#compress-bilevel-scans-with-jbig2) or [Brotli](#save-streams-with-brotli)
when producing PDF/A-1.

### Convert a PDF to Grayscale

`ConvertToGrayscale` edits the document in place. Keep the original PDF
if you need the colour version. Check `skipped` before publishing a copy.
This example declines to save a partially converted document.

```ts
import { Document } from '@asposefoss/pdf';

export function grayscaleCopy(pdf: Uint8Array) {
  const doc = Document.Open(pdf);
  const report = doc.ConvertToGrayscale({ quality: 90 });
  for (const { objNum, from, route, bytesDelta } of report.images) {
    console.log(objNum, from, route, bytesDelta);
  }
  for (const issue of report.skipped) {
    console.warn(issue.what, issue.objNum, issue.opIndex, issue.reason);
  }
  if (report.skipped.length) return { report };
  return { report, pdf: doc.Save() };
}
```

The conversion covers page streams, forms, tiling patterns, Type 3 glyph
procedures, image XObjects, inline images, shadings and annotations.
A signature field, even an empty one, prevents conversion and raises
`UnsupportedFeatureError`. Cancellation can leave completed edits in place.

#### Interpret the colour conversion report

`streams`, `operators`, `shadings` and `annotations` are counts.
`images` lists converted image XObjects once per object, even when drawn
on several pages. Stencils and images already in the target device family
can require no change. `bytesDelta` measures the
change in tracked stream bytes. A negative value means fewer bytes.
The final PDF size also depends on serialization and other objects.

| Image `route` | What changed |
|---|---|
| `palette` | The indexed palette changes while the packed indices and index-based colour key stay intact. |
| `jpeg-exact` | For eligible YCbCr JPEGs, grayscale conversion keeps the quantized Y coefficients and quantization table, drops chroma and writes baseline JPEG. Progressive and arithmetic-coded inputs can qualify. |
| `jpeg` | The converter decoded and re-encoded samples. Only this route sets `lossy`. `quality` ranges from 1 to 100 and defaults to 90. |
| `flate` | Supported decoded samples, including eligible JPX images, become Flate-compressed target samples. This can increase size. |

Even with `lossy: false`, grayscale conversion discards colour.
A JPEG with RGB component IDs or CMYK samples cannot use its first
component as luma. It can take the `jpeg` route if its samples are
supported. An explicit `/Decode` array or non-indexed sample depth
other than 8 bits can instead cause a skip.

Each `skipped` entry names `what` (`image`, `shading`, `content`,
`inline-image` or `annotation`), a `reason` and an object number when
available. For an inline image, `objNum` identifies the containing stream
and `opIndex` locates its `BI` operator. Only unfiltered 8-bit device
samples without a decode array are eligible for inline conversion.
Unresolved colour resources, malformed meshes and unsupported annotation
colour arrays can also leave colour behind.

### Convert Colours to Gray, RGB or CMYK

Use `doc.ConvertColors({ to })` to edit the document in place. The same
conversion is available through `await doc.ConvertColorsAsync(options)`.
Keep the source bytes if you may need to discard a partial result. A
signature field, even an empty one, raises `UnsupportedFeatureError` before
conversion. A missing or unknown target raises `RangeError`.

| `to` | Result |
|---|---|
| `'gray'` | DeviceGray using Rec. 601 luma, `0.299R + 0.587G + 0.114B`. With default spot handling this is [`ConvertToGrayscale()`](#convert-a-pdf-to-grayscale). |
| `'rgb'` | DeviceRGB. A gray input expands to three equal channels. |
| `'cmyk'` | DeviceCMYK. The default uses maximum black removal. Neutral grays use black ink alone. Use a destination profile when the ink values must reflect a particular printing condition. |

The converter visits page streams, forms, tiling patterns, Type 3 glyphs,
images, shadings and annotation colours. It follows inherited page
resources. A source already in the target device space can pass through
unchanged. In particular, supplying a transform does not reprofile existing
DeviceCMYK colours.

#### Review a converted copy

```ts
import { Document, type ConvertColorsOptions } from '@asposefoss/pdf';

export function colourCopy(pdf: Uint8Array, options: ConvertColorsOptions) {
  const doc = Document.Open(pdf);
  try {
    const report = doc.ConvertColors(options);
    if (report.skipped.length) return { report };
    return { report, pdf: doc.Save() };
  } finally {
    doc.Close();
  }
}
```

For example, `colourCopy(input, { to: 'rgb', preserveSpotColors: true })`
keeps named Separation and DeviceN plates and converts their alternates.
Inspect `report.spotSpaces` for the resource key (`colorant`), `family`
and samples per axis (`grid`) of each rebuilt tint transform. A resampled
curve can differ between grid points. Named plates can still print in colour
even with a gray alternate. By default the converter flattens spot colours.

Review [image routes and skips](#interpret-the-colour-conversion-report).
An unresolved `cs` or `CS` resource leaves the affected operators in place
and produces a `content` skip. A skipped inline image identifies its
containing stream by `objNum` and its zero-based `BI` operator by `opIndex`.
Inside a form, that number identifies the form stream. Inspect these
addresses on the original input because a full save can renumber objects.
The example withholds output on any skip. Cancellation can also leave
completed edits in memory.

#### Use an ICC destination profile for CMYK

Build the transform once and pass it to the conversion. This example
requests media-relative colorimetric rendering.

```ts
import { Document, iccCmykTransform } from '@asposefoss/pdf';

export function cmykCopy(pdf: Uint8Array, profile: Uint8Array) {
  const transform = iccCmykTransform(profile, { intent: 1 });
  const doc = Document.Open(pdf);
  try {
    const report = doc.ConvertColors({ to: 'cmyk', transform });
    if (report.skipped.length) return { report };
    return { report, pdf: doc.Save() };
  } finally {
    doc.Close();
  }
}
```

`iccCmykTransform` takes ICC v2 CMYK profile bytes with a Lab connection
space. It treats the incoming RGB triple as sRGB, converts through D50 Lab
and evaluates a three-input, four-output `mft1` or `mft2` lookup table.
It uses tetrahedral interpolation for that three-dimensional grid.

| `intent` | Requested table | Fallback if absent |
|---|---|---|
| `0` (default, perceptual) | `B2A0` | None |
| `1` (media-relative colorimetric) | `B2A1` | `B2A0` |
| `2` (saturation) | `B2A2` | `B2A0` |

A v4 profile, an unsupported colour space, absolute colorimetric intent
or no applicable table raises `UnsupportedFeatureError`. Malformed profile
or table data can raise `PdfParseError`. Build the transform before editing
to catch these failures early.

A custom `CmykTransform` accepts three RGB numbers and returns four CMYK
numbers in the range 0–1. Use it only with `to: 'cmyk'`. Other targets
reject a supplied function with `RangeError`. The converter probes black,
white, red and mid-gray before editing. A non-function or an invalid
four-number result at a probe raises `TypeError`. Later components are
clamped to 0–1 and non-finite components become zero.

`report.cmykTransform` records `'naive'` or `'supplied'` for CMYK and is
absent for gray and RGB. The transform controls the RGB-to-CMYK step only.
It leaves the document's output intents unchanged. Set the intended output
profile separately during [PDF/A](#validate-and-convert-pdfa-4) or
[PDF/X](#save-for-a-historic-pdfx-workflow) conversion.

#### Check shadings and transparency

The converter rewrites colour-setting operators with target components.
Unused named colour spaces can remain in resources. Inspect the
[conversion report](#interpret-the-colour-conversion-report) for skips
and render the saved pages to check the result.

Type 2 shading functions convert through `/C0` and `/C1`. Type 3
functions convert recursively. Other functions, including
[Type 4 calculators](#inspect-legacy-fonts-and-calculator-functions), are resampled
with one output per target component. A mesh shading (types 4–7)
with no `/Function` states its colour per
vertex in its own stream data rather than in a function, so it is converted by
re-splicing that data: each colour tuple is replaced by the target's components,
the coordinates are copied bit for bit so the geometry cannot drift, and
`/Decode` keeps its coordinate ranges and gains one [0 1] per target component.

Two source colours can share a gray value. For example, red `(255, 0, 0)`
and green `(0, 130, 0)` both round to 76. When converting non-indexed
samples with a colour-key `/Mask`, the converter records the pixels
matched by the original key in a 1-bit stencil. This preserves holes
even where the gray values coincide. Indexed keys still address the
original indices.

The renderer respects colour keys, stencils and inverted stencil
`/Decode` values. A usable `/SMask` takes precedence when rendering.
A colour key alongside a soft mask blocks conversion of that image.
Inspect the saved result against a contrasting background. Conversion
leaves `/OutputIntents` untouched.

### Choose a spreadsheet workflow

| Goal | Call | Result |
|---|---|---|
| [Append workbook pages to a PDF](#import-excel-worksheets-as-pdf-pages) | `doc.AddXlsx(bytes)` | Static pages in workbook order using saved values. |
| [Create an interactive worksheet](#import-worksheets-as-interactive-forms) | `doc.AddXlsx(bytes, { interactiveForms: true })` | Editable numeric inputs, read-only results and supported viewer calculations. |
| [Extract tables as text](#export-pdf-tables-to-excel) | `doc.ToXlsx()` | A sheet per logical table, including nested tables. Strings stay literal and spans become merged ranges. |
| [Calculate with exported values](#infer-native-excel-values) | `doc.ToXlsx({ inferTypes: true })` | Recognized numbers, percentages, Booleans and dates become native cells. |
| [Combine styled tables](#style-and-stack-tables) | `doc.ToXlsx({ presentation: true, stackTables: true })` | One `Tables` sheet with recovered styles and pictures. Values stay literal unless you also enable `inferTypes`. |
| [Keep page positions](#export-pdf-pages-to-excel) | `doc.ToXlsx({ mode: 'pages' })` | One sheet per selected page, including blank pages. Editable text and floating pictures follow the displayed CropBox. |

`await doc.ToXlsxAsync(options)` takes the same options and returns the same
workbook content. Import and export are separate conversions. A PDF made from
a spreadsheet carries the displayed content. Exporting it again cannot
reconstruct the source workbook's formulas or hidden sheets.

### Import Excel Worksheets as PDF Pages

```ts
import { readFileSync } from 'node:fs';
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New();
const { pages, skipped } = doc.AddXlsx(readFileSync('budget.xlsx'), {
  format: PageFormat.A4,
  margin: 36,
});
for (const { sheet, address, reason } of skipped) {
  console.warn(address ? sheet + '!' + address : sheet, reason);
}
console.log('Appended PDF pages', pages.map(page => page.Number));
doc.WriteTo('budget.pdf');
```

`AddXlsx` appends after any existing pages and returns only the new `Page`
objects in `pages`. Static import creates no form fields. The reader follows
worksheet relationships in workbook order, preserves gaps between populated
cells and reads shared strings, inline strings and saved formula results.
It skips hidden sheets, rows and columns during layout. Each visible sheet
starts a new page. An empty visible sheet produces one blank page.

#### Layout and pagination

- The defaults are A4 and a uniform 36-point margin. Use `PageFormat.custom(width, height)`
  for a different size in points. The margin must be finite and nonnegative
  and leave a positive drawing area.
- One scale applies across the sheet. Wide sheets shrink to fit the available
  width. An unusually tall row or vertical merge can also reduce the scale.
  Longer sheets break between rows without splitting a vertical merge.
- Column widths, row heights and merges determine cell rectangles. The importer
  handles basic borders, solid RGB fills, alignment and font emphasis using
  standard PDF fonts. Text wraps when requested and clips to the cell.
  Common decimal, percentage and date formats use the workbook's saved values
  and date system. Other number formats display the underlying value.
- Embedded PNG and JPEG pictures follow absolute, one-cell or two-cell
  anchors. A picture crossing a page break is clipped to each page it spans.

#### Review import diagnostics

A static import uses the last result saved with a formula. It never evaluates
the expression. Recalculate and save the workbook before import if its
cached results are stale or absent.

| Example `skipped` reason | What to check |
|---|---|
| `uncached-formula` | The formula has no saved result. Its cell displays blank. |
| `unsupported-cell-type` or `invalid-cell-value` | Inspect the cell type, value or shared-string index at the reported address. |
| `unknown-cell-style` or `undrawable-text` | Inspect the style reference or the text's coverage in the PDF font. |
| Drawing or picture diagnostic | Check the image format, drawing relationship and anchor. A sheet-level issue can omit `address`. |

`skipped` contains diagnostics, so its length can differ from the number of
empty cells. Invalid worksheet relationships can throw `PdfParseError`.
A non-worksheet sheet type can throw `UnsupportedFeatureError`.
The importer lays out a private document first. If parsing or layout fails
on a later sheet, earlier sheets from that call are never appended.

`limits` defaults to the destination document's `LoadLimits`. A small XLSX
file can still describe a huge rectangle if a single cell lies far from A1.
`maxContainerItems` bounds the cumulative layout grid, including gaps.
This example sets an application-specific budget and lets `ResourceLimitError`
propagate to the caller.

```ts
import { Document } from '@asposefoss/pdf';

function appendBudget(doc: Document, bytes: Uint8Array) {
  const limits = doc.loadLimits.with({ maxContainerItems: 250_000 });
  return doc.AddXlsx(bytes, { limits });
}
```

#### Import worksheets as interactive forms

Set `interactiveForms: true` on `AddXlsx` to create AcroForm text fields
on the [paginated worksheets](#layout-and-pagination). The same option
adds PDF calculation actions to supported formulas. Static import remains
the default.

```ts
import { Document, type XlsxImportOptions } from '@asposefoss/pdf';

function importWorksheetForm(workbook: Uint8Array) {
  const doc = Document.New();
  const options: XlsxImportOptions = { interactiveForms: true, margin: 36 };
  const { pages, skipped } = doc.AddXlsx(workbook, options);
  return { pdf: doc.Save(), pageCount: pages.length, skipped };
}
```

| Visible worksheet cell | What appears in the PDF |
|---|---|
| Numeric constant, including zero | Editable text field. A value of `0.25` formatted as a whole percentage starts as `25%`. |
| Formula with a valid saved result | Read-only text field with the cached display, including text and Boolean results. |
| Formula with no saved result | Blank read-only field and an `uncached-formula` diagnostic. A supported formula can still recalculate in a viewer. |
| Text label, numeric-looking string such as `001` or Boolean constant | Static page content. |

The widget draws the field value, so an edit replaces the old display.
A merged cell uses one widget covering the visible span on one page.
Hidden sheets, rows and columns contribute no widgets. A hidden merge
anchor stays ineligible even if part of the merge is visible. A malformed
numeric cache can prevent field creation. Review `skipped` after import.

##### Find the fields after saving

Names start with `S`, the **zero-based workbook sheet index**, an underscore
and the original cell address. For example, `S2_A2` identifies A2 on the
third sheet. Hidden sheets count toward the index. Pagination leaves the
address unchanged. When a name is taken, the importer adds a suffix such
as `_2` and adjusts the generated calculations to use that copy's fields.

```ts
import { Document } from '@asposefoss/pdf';

function inspectWorksheetForm(pdf: Uint8Array) {
  const saved = Document.Open(pdf);
  return saved.Form.Fields.map(field => ({
    name: field.FullName,
    value: field.Value,
    readOnly: field.ReadOnly,
    widgets: field.Widgets.length,
    hasCalculation: field.Actions.calculate?.type === 'javascript',
  }));
}
```

Use `saved.Form.Get('S2_A2')` when you know the final name. On a populated
form, inspect `FullName` before choosing a field. `page.GetText()` reads
static labels. To check a field's visible appearance on its page, use
`page.SearchAnnotations('25%')`. A read-only field can have a saved value
even when it has no calculation action.

##### Worksheet calculations in a viewer

The PDF stores each field's initial appearance, so a viewer with scripting
disabled can still display the workbook's saved values. Recalculate and
save the **source workbook** before importing if those values are stale.
In a viewer that runs PDF field calculation actions, committing an edit
updates supported results in dependency order across sheets and pages.

For example, `Sales!A3` supplies 42. On the sheet `End`, C2 contains
`SUM($A$2,'Sales'!$A$3)` and B2 contains `IF(C2>43,C2*2,0)`. The viewer
calculates C2 before B2 even though B2 appears earlier in the row.

| Edit to End!A2 | End!C2 | End!B2 |
|---|---:|---:|
| Initial value 2 | 44 | 88 |
| Enter 8 and commit | 50 | 100 |
| Enter 0 and commit | 42 | 0 |

These values come from the [recorded PDF.js session](docs/superpowers/notes/2026-12-04-live-worksheet-formulas-verification.md).
Assigning `field.Value` or calling [`Form.Recalculate`](#recalculate-and-format-a-filled-form)
in TypeScript leaves the generated worksheet calculations unevaluated.
If your application needs updated totals before opening the PDF in a
viewer, update the workbook's results before conversion.

| Supported expression | Example or rule |
|---|---|
| Arithmetic | Parentheses, unary signs, `+`, `-`, `*`, `/`, `^` and postfix `%`. |
| Comparisons and conditions | `=`, `<>`, `<`, `<=`, `>`, `>=` and `IF`. Only the selected branch is evaluated at calculation time. |
| References | Relative, absolute and mixed A1 addresses, including quoted names such as `'Sales Data'!$B2`. |
| `SUM` | `SUM(A2:A5,B2,10)` accepts rectangular ranges, individual cells and scalar expressions. Referenced text, Booleans and blanks do not contribute to the sum. |

An untouched value displayed as `1.20` can still contribute its original
`1.204` to a calculation. Changed numeric results use general number
display. Returning to the original result restores its saved formatting.
If a calculation fails, for example on division by zero, the affected
result and its dependents can keep their last valid displays until a
valid edit restores the calculation.

##### Review worksheet formula diagnostics

`skipped` reports issues by `sheet`, `address` when available and `reason`.
A cell can have a visible result and a diagnostic. Check the
[general import diagnostics](#review-import-diagnostics) as well.

| Reason | Effect |
|---|---|
| `uncached-formula` | No initial result was saved. Check separately for a calculation action. |
| `unsupported-formula` | The formula cannot be translated. Examples include `VLOOKUP`, external workbooks, shared or array formulas, data tables and unresolved references. |
| `unsupported-formula-dependency` | A required calculation is unsupported. The dependent result also keeps its cache. |
| `cyclic-formula-dependency` | The result belongs to a cycle or depends on one. Its cached display is retained. |

Independent supported formulas still receive calculation actions. A
`ResourceLimitError` during range expansion or script generation stops
the import before appending the workbook. See the [interactive worksheet
checks](docs/superpowers/notes/2026-12-16-interactive-worksheet-forms.md) for saved field ownership,
repeated imports and calculation order.

### Export PDF Tables to Excel

`doc.ToXlsx()` returns XLSX bytes. The default `mode: 'tables'` uses
detected tables, joins continuations on adjacent pages and preserves
row and column spans as merged ranges. The top-left cell holds the value.
For a page with text and pictures outside tables, use [page mode](#export-pdf-pages-to-excel).

The following example exports the first logical table from the first two
pages of a report. It also collects information about anything omitted.

```ts
import { Document, type XlsxSkipped } from '@asposefoss/pdf';

function exportFirstTable(pdf: Uint8Array) {
  const doc = Document.Open(pdf);
  const omissions: XlsxSkipped[] = [];
  const workbook = doc.ToXlsx({
    pages: '1-2',
    tables: [1],
    onSkipped: item => omissions.push(item),
  });
  return { workbook, omissions };
}
```

Write the returned `workbook` bytes directly to an `.xlsx` file. Omit
`tables` if a report might contain no tables. An explicit `tables: [1]`
requires at least one match.

#### Select pages and logical tables

1. **Select pages.** `pages` accepts a 1-based list or range string. Both
   modes use unique pages in document order. For example, `[2, 1, 2]`
   selects pages 1 and 2. Omit `pages` for the whole document.
2. **Detect and join tables.** The default `structure: 'auto'` uses tagged
   table slices when available and falls back to page geometry. Use
   `structure: 'off'` to rely on geometry, or `region` to restrict detection.
   `includeHidden: true` includes switched-off layers. An unselected page
   breaks a continuation. Adjacent slices of the same tagged table can join
   even when their text bounds differ. Untagged tables need equal column
   counts and column boundaries aligned within 3 points. Use `stitch: false`
   for independent tables with similar layouts.
3. **Select logical tables.** `tables` addresses the resulting top-level
   groups, starting at 1. Repeated numbers are ignored and output follows
   document order. A selected parent brings its nested tables with it.
   An out-of-range table number raises `RangeError`.
4. **Name the output sheets.** The first exported table is `T1` even if
   you selected only the second group. Nested sheets follow the parent in
   depth-first cell order. In `T1`, `T2 (T1!B2)`, `T3 (T2!A2)`, the third
   sheet comes from cell A2 of the second. These are destination addresses
   after stitching. The parent cell retains its own text.

For example, the [two-page register](test/helpers/build-xlsx-table-pdf.ts)
repeats the heading `Register` over two columns. With the default options
the result is one sheet, `T1`, with the heading merged across `A1:B1`.

| Row | Column A | Column B |
|---|---|---|
| 1 | `Register` | Covered by the merge |
| 2 | `00123` | `=1+2` |
| 3 | `00456` | `Final` |

Both identifiers and `=1+2` are literal strings. The workbook contains
no formula in B2. With `stitch: false, tables: [2]`, `T1` contains the
second header and just the `00456` row. See the [saved workbook checks](docs/superpowers/notes/2026-12-16-pdf-to-xlsx.md).

#### Infer native Excel values

Set `inferTypes: true` in table mode to recognize complete, unambiguous cell
values. It works independently of styling and stacking.

| Extracted text | Excel value with inference | Display format or reason |
|---|---|---|
| `-42`, `12.30` | Numbers `-42` and `12.3` | Decimal places are retained with `0.00` for `12.30`. |
| `12.50%` | Number `0.125` | `0.00%` |
| `TRUE`, `false` | Boolean values | Matching ignores case. |
| `2024-02-29` | Date serial `45351` | `yyyy-mm-dd` in the 1900 date system |
| `00123`, `-0.00`, `1e6`, `1,234`, `$25` | Text | The original spelling is preserved. |
| `1/2/24`, `1900-02-29` | Text | Ambiguous or invalid calendar date |
| `=1+2`, `+123`, `@SUM(A1)` | Text | The writer emits inline strings, never executable formulas. |

Integers and dot-decimal values can have a leading minus sign and a trailing
percent sign. Values with more than 15 significant digits or more than 15
decimal places stay literal. Dates must be real `YYYY-MM-DD` dates from
1900 onward. Leave inference off for identifiers that look like numbers.

#### Style and stack tables

Use `presentation: true` to carry recovered solid fills, header emphasis,
horizontal alignment, and cell pictures into Excel. It uses tagged alignment
when available and estimates alignment from positioned horizontal text in measured
cells. Bold and italic apply to the whole cell. The exporter sizes rows and
columns from the detected bounds. Pictures use cell-relative anchors. It uses
tagged ownership or, for untagged pictures, the cell that fully contains the image.
The [image budgets](#xlsx-picture-limits) also apply to these pictures.
Set `maxImageBytes: 0` to keep cell styling while omitting pictures.
When a tagged table continues across pages, `pages` selects the rows and pictures
from those pages in presentation mode.

Use `stackTables: true` to place the selected logical tables on one worksheet
named `Tables`. A blank row separates each table, including nested tables in
depth-first order. Merged ranges and pictures move with their table. With
presentation enabled, each shared column uses the widest recovered width.

The following export disables stitching before stacking. This is
useful when adjacent pages contain independent tables with matching columns.

```ts
import { Document, type XlsxSkipped } from '@asposefoss/pdf';

function exportRegister(pdf: Uint8Array) {
  const doc = Document.Open(pdf);
  const omissions: XlsxSkipped[] = [];
  const workbook = doc.ToXlsx({
    stitch: false,
    stackTables: true,
    presentation: true,
    inferTypes: true,
    onSkipped: item => omissions.push(item),
  });
  return { workbook, omissions };
}
```

For example, if the first table fills rows 1–3, row 4 is blank and the
second table starts at row 5. A second-table merge at `B1:C1` moves to
`B5:C5` and a picture anchored at `A2` moves to `A6`. The
[verification fixture](docs/superpowers/notes/2026-12-16-static-spreadsheet-conversion.md#inspect-exported-workbooks-with-openpyxl) checks both offsets.

#### Interpret export diagnostics

The optional `onSkipped` callback receives one `XlsxSkipped` per reported
omission. A cell can retain its value and fill even when its border or
header associations are lost.

| `kind` | What happened |
|---|---|
| `repeated-header` | A continuation's first row matched the leader's first row by trimmed text in column order. The exporter wrote the heading once. |
| `summary`, `row-section`, `header-metadata` | The worksheet omits PDF table summaries, row sections or header semantics. |
| `cell-style` | Some shading or border information could not be represented with the selected options. |
| `unsupported-image`, `image-limit` | A picture could not be placed or exceeded a [picture limit](#xlsx-picture-limits). |
| `no-tables` | No tables were detected or selected. The workbook contains a single blank `Tables` sheet. |

The exporter retains a matching header when it contains a nested table,
anchors a vertical span or carries a picture in presentation mode.

`sheetName` identifies the destination. The other positions are **1-based
source coordinates**. `tableNumber` counts tables on `pageNumber`, while
`tables` selects logical groups across pages. `row` and `column` refer to
the original table before stitching or stacking. A nested cell uses its
own grid. In the register example, the removed heading reports
`{ kind: 'repeated-header', sheetName: 'T1', pageNumber: 2, tableNumber: 1, row: 1 }`.

### Export PDF Pages to Excel

Choose `mode: 'pages'` to keep text and pictures in their approximate page
positions. This example exports all pages and collects picture omissions.
The optional signal lets a caller cancel a long export.

```ts
import { Document, type XlsxSkipped } from '@asposefoss/pdf';

async function exportPageSheets(doc: Document, signal?: AbortSignal) {
  const omissions: XlsxSkipped[] = [];
  const workbook = await doc.ToXlsxAsync({
    mode: 'pages',
    signal,
    onSkipped: item => omissions.push(item),
  });
  return { workbook, omissions };
}
```

Each sheet name uses the original page number. With `pages: [3, 2, 2]`
the result is `Page 2` followed by `Page 3`, even when page 3 is blank.
With `pages: []` the result is one empty `Pages` sheet, without a
`no-tables` diagnostic.

The grid follows the displayed CropBox, rotation and UserUnit. The writer
rounds positions to 96-dpi pixels and stores explicit column widths and
row heights. Nearby runs on a horizontal baseline can share one cell.
A wide gap starts another. For example, the [report fixture](test/helpers/build-xlsx-page-pdf.ts)
places `Revenue` and `1200` in separate cells on one row. The amount
stays editable text, as do `00123` and `=1+2`. A picture is a separate
floating object. Repeated placements can share one encoded media part.

Page mode supports `includeHidden`. Supplying `tables`, `stitch`,
`structure` or `region` raises `TypeError`, even for `stitch: false`.
Enabling `inferTypes`, `presentation` or `stackTables` also raises
`TypeError`. Use [table mode](#export-pdf-tables-to-excel) for merged
cells, numeric inference and cross-page stitching.

#### XLSX picture limits

Page worksheets and tables with `presentation: true` can include supported
JPEG and sample-based pictures. Page mode also handles inline images.
Use nonnegative safe integers for both configurable limits. Set either to
zero to omit pictures while retaining text.

| Limit | Scope |
|---|---|
| `maxImagePixels` | Defaults to 8,388,608 pixels per image or mask. |
| `maxImageBytes` | Defaults to 32 MiB of distinct encoded media across the workbook. |
| Input stream size | At most 32 MiB per image or mask stream. |
| Candidate pixels | At most 64 MiPixels of image and mask data across the workbook. Distinct streams can count separately even if their encoded media later match. |
| Picture placements | At most 4,096 per workbook, including repeated uses of one picture. |

An export budget can omit a picture and report `image-limit`. The
document's own load limits still apply and can raise `ResourceLimitError`.
In page mode an image entirely outside the CropBox is ignored. A picture
crossing its edge, a sheared placement or a stencil mask can produce
`unsupported-image`. Diagnostics include the page number and sheet name.

#### XLSX progress and cancellation

Both `ToXlsx` and `ToXlsxAsync` accept [operation controls](#cancel-operations-and-report-progress).
The `pages` phase reports each selected source page. Table mode then
reports `sheets` for individual worksheets or `tables` for stacked output,
including nested tables. Page mode finishes its work in the `pages` phase.
The async method yields between work units. Final ZIP packaging runs
synchronously. Both methods return the complete workbook in memory.

### Export PDF to Markdown

Use `doc.ToMarkdown()` for one GitHub Flavored Markdown (GFM) document
or `page.ToMarkdown()` for one page. Both embed images as `data:` URIs.
To keep images in a separate folder, request external assets explicitly.

```ts
import { Document } from '@asposefoss/pdf';

export function exportReport(pdf: Uint8Array) {
  const doc = Document.Open(pdf);
  const firstPage = doc.Pages[0]?.ToMarkdown() ?? '';
  const { markdown, images } = doc.ToMarkdownAssets({
    images: 'external', imageDir: 'figures',
  });
  for (const asset of images) {
    console.log(asset.path, asset.mediaType, asset.bytes.length);
  }
  return { firstPage, markdown, images };
}
```

Write each `asset.bytes` at `asset.path` relative to the Markdown file.
For example, two references to the same encoded PNG can both point to
`figures/img-1.png` while `images` contains one file. Deduplication uses the
encoded bytes within one export. Separate page calls each start at `img-1`.
Give them separate directories if you publish them together.

| Desired result | Call | Images |
|---|---|---|
| A string | `doc.ToMarkdown()` | Inline. Requesting `'external'` throws `TypeError`. |
| Text and an array | `doc.ToMarkdownAssets()` | Inline by default, with an empty `images` array. |
| Text and separate image bytes | `doc.ToMarkdownAssets({ images: 'external' })` | Relative references and one asset per distinct image. `imageDir` defaults to `'images'`. An empty string puts files alongside the Markdown. |

The same options work on a page. All four methods have
[async equivalents](#cooperative-async-methods). For local files,
`saveMarkdownFile` creates the directories and writes the files for you.

```ts
import { saveMarkdownFile } from '@asposefoss/pdf';

const paths = await saveMarkdownFile('report.pdf', 'export/report.md', {
  images: 'external', imageDir: 'figures', overwrite: false,
});
console.log(paths);
```

The returned paths start with the Markdown file. The helper publishes
each file separately. If a later write fails, earlier files remain.
See [file output options](#use-file-based-helper-methods).

#### Check the reconstructed content

The exporter uses the same document model as semantic HTML. Page breaks
do not become Markdown separators. Call the page method to keep page
boundaries. Check the result against the PDF when reading order matters.

| Content | What to expect |
|---|---|
| Headings and paragraphs | Structure tags supply heading levels. Without tags, the exporter uses font-size ranks and can promote short body-size headings using spacing, style and the following line. Font faces supply emphasis. |
| Lists and quotes | Tagged lists retain nesting, starting numbers and task states. Untagged lists need visible text markers and supporting lines. Block quotes need structure tags. |
| Code | Tagged code blocks and inferred monospaced blocks use fences longer than any internal backtick run. Indentation survives. The exporter supplies no language label. |
| Links | A tagged link can recover a URI from its annotation. Without tags, the annotation rectangle identifies the linked words. Internal page jumps and ambiguous matches can remain plain text. |
| Figures | Tagged figures use their alternate text. A tagged figure without encodable bytes can become `![description]()`. An untagged image may be omitted. [Detected vector plots](#keep-plots-in-editable-exports) become cropped PNGs, with surrounding captions left editable. |

**Check tables separately.** A GFM pipe table has one header row. The
first declared header wins and additional header rows become body rows.
A first row of header cells also qualifies. With no header information the
first row becomes the header. If structure identifies a body but no header,
the exporter inserts an empty header to keep the first data row intact.

Text repeats across a column span and leaves blank cells below a row span.
A cell image appears only at the span's origin. Literal pipes and inline
markup are escaped. A line break becomes `<br/>`. A summary precedes its
table and nested tables follow it as separate blocks. Column alignment
is omitted. Use `table.toMarkdown()` for just the extracted table text.

### Export PDF to HTML

`doc.ToHtml()` returns one HTML string for the document. Use
`page.ToHtml()` for a single page. Both default to reflowable semantic
markup. Choose `mode: 'fixed'` to preserve page positions, vertical text
or interactive fields.

```ts
import { Document } from '@asposefoss/pdf';

export function exportReadingCopy(bytes: Uint8Array) {
  const doc = Document.Open(bytes);
  try {
    return doc.ToHtml({ title: 'Reading copy' });
  } finally {
    doc.Close();
  }
}
```

A tagged document uses the structure tree for headings, lists,
[tables](#export-a-tagged-table-to-html), language and replacement text.
A multi-page element stays together in document export.
Single-page export keeps its ancestors. For [figures](#keep-figures-and-descriptions-together-in-html),
the markup can carry both image bytes and a description. For untagged
pages the exporter infers headings from relative font sizes and recovers
paragraphs, lists and tables from layout. Check the reading order on complex
pages. Damaged content can produce partial output. Resource limit errors
and [cancellation](#cancel-operations-and-report-progress) propagate.

Use `fragment: true` for body markup only. This omits the title, shell,
styles and generated font rules. Fixed pages depend on those styles for
positioning and transparent text. Keep the complete document for a
standalone view. For selected pages, shared assets and local navigation,
use [`ToHtmlBundle`](#export-selected-pages-and-assets).

#### Export a tagged table to HTML

A table can identify its page through its cells. This is common after
[`AutoTag()`](#infer-and-review-reading-order). Semantic export can build the
whole table even when its `StructElement.Page` is `undefined`.

```ts
import { Document, PageFormat, createTable } from '@asposefoss/pdf';

const source = Document.New(PageFormat.Letter);
const grid = createTable({ fontSize: 10 });
grid.addRow(['Item', 'Units']);
grid.addRow(['Maps', '12']);
grid.setRepeatingRowsCount(1);
source.Pages[0].AddTable(grid, 72, 720, { width: 240 });

const doc = Document.Open(source.Save());
source.Close();
console.log(doc.AutoTag().tables); // 1
const tagged = Document.Open(doc.Save());
doc.Close();
console.log(tagged.ToHtml({ fragment: true }));
tagged.Close();
```

Look for one `<table>` with two rows. **Item** and **Units** are column
headers (`<th scope="col">`). **Maps** and **12** are data cells (`<td>`).
Semantic export builds the table directly from its structure element.
A missing `/Pg` on that element is no reason to add a page reference by
hand or tag the document again.

For an already tagged PDF, go straight to `ToHtml()`. For a table that
continues across pages, use the document export to read the whole table.
See [how to inspect individual pages](#check-tables-across-page-breaks)
and how to [author table tags](#tagged-tables).

#### Keep figures and descriptions together in HTML

For an existing tagged PDF, call `doc.ToHtml()` directly. Semantic export
uses the page and marked-content ID (MCID) to find the image draws owned by
a `/Figure` or its descendants. The order of `page.Images` reflects the
resource dictionary and can differ from the reading order.

When authoring a composite illustration, tag its parts with the same
figure. Pass two PNG or JPEG files as byte arrays to this example.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

export function exportPair(before: Uint8Array, after: Uint8Array) {
  const doc = Document.New(PageFormat.Letter);
  const page = doc.Pages[0];
  const pair = doc.CreateStructTree().Append('Figure', {
    alt: 'The courtyard before and after planting',
  });
  page.AddImage(before, [36, 500, 240, 160], { tag: pair });
  page.AddImage(after, [300, 500, 240, 160], { tag: pair });

  const saved = Document.Open(doc.Save());
  try {
    return saved.Pages[0].ToHtml({ fragment: true });
  } finally {
    saved.Close();
    doc.Close();
  }
}
```

With two encodable images, expect two `<img>` elements. The first carries
the courtyard description. The second has `alt=""` so a screen reader
announces the description once. Give each picture its own `Figure` and
description when the pictures convey separate information.

| What you see | How to interpret it |
|---|---|
| `src="data:image/…;base64,…"` | Standalone HTML includes the encoded bytes, even with `fragment: true`. [Export a bundle](#export-selected-pages-and-assets) to reference separate assets. |
| A description on just one part | The first successfully exported image gets `/Alt`, falling back to `/ActualText` when `/Alt` is absent. Later parts have empty alt text. A page export uses only draws on that page. |
| `<img alt="…"/>` without `src` | A tagged figure has no usable image source. For example, an inline PDF `BI` image has no separate image object to encode. An untagged image that cannot be encoded is omitted. |
| A PNG of a chart | A [detected vector plot](#keep-plots-in-editable-exports) can become a cropped image. Labels inside the crop remain in the picture. Captions outside it remain editable. |

For an untagged PDF, [supply descriptions to `AutoTag`](#infer-and-review-reading-order)
before exporting if you want to add them to the PDF. If the goal is to
preserve the appearance of an entire page, choose a [fixed backdrop](#choose-an-html-backdrop).

#### Choose an HTML backdrop

In fixed mode each page has a graphics layer and selectable text spans.
`backdrop` controls both. It has no effect on semantic output.

| `backdrop` | Graphics layer | Text spans | When to use it |
|---|---|---|---|
| `'vector'` (default) | One inline SVG per page, including paths, strokes, clips and supported images | Visible | Zoomable line art and diagrams |
| `'raster'` | PNG with text glyphs omitted | Visible | Complex graphics or scanned pages with browser-rendered text |
| `'page'` | PNG including the rendered glyphs | Transparent, selectable and searchable | Preserve the renderer's text appearance when browser fonts differ |

```ts
import { Document } from '@asposefoss/pdf';

export async function exportScan(bytes: Uint8Array) {
  const doc = Document.Open(bytes);
  try {
    const page = doc.Pages[0];
    if (!page) return undefined;
    return await page.ToHtmlAsync({
      mode: 'fixed', backdrop: 'page', backdropScale: 2,
    });
  } finally {
    doc.Close();
  }
}
```

Ordinary 1-bit [JBIG2 scans](#jbig2-decoding) can appear as grey
placeholders in SVG. Both PNG options render those samples. Fixed HTML
creates spans for painted text and skips invisible text (`3 Tr`), including
many OCR layers. For searchable words from a scan, check `page.GetText()`
and the semantic export. Use [OCR](#recognize-text-on-scanned-pages)
if the PDF contains only pixels.

- `box` selects `'crop'` (default) or `'media'`. A PNG adds a raster pass.
  `backdropScale` defaults to 2, or 144 DPI. Doubling it quadruples the
  pixel count without changing the displayed page size. On a recoverable
  raster failure the exporter falls back to SVG with visible text.
- Horizontal spans follow PDF baselines, including rotation and skew.
  For [vertical writing](#read-cjk-text-and-vertical-columns), the exporter
  positions each glyph individually using the PDF's vertical metrics.
- `fonts: 'map'` uses CSS stacks. With `'embed'`, eligible embedded font
  programs become WOFF `@font-face` rules. `'embed-all'` also includes
  restricted programs. Check redistribution rights before choosing it.
  These options affect fixed output. The exporter provides no EOT sidecar.
  See the [EOT review](docs/superpowers/notes/2026-12-09-eot-demand.md)
  for the legacy browser case and [stylesheet fonts](#use-stylesheet-fonts-in-html-import)
  for the reverse direction.

#### Export fillable HTML forms

Use `forms: true` with `mode: 'fixed'` and any backdrop. Semantic mode
raises `TypeError` with this option. By default the exporter paints
available widget appearances and creates no controls.

**Review field data and the submission URL before sharing.** Password
inputs still contain their values in the markup. Changing an HTML control
does not update the PDF.

```ts
import { Document } from '@asposefoss/pdf';

export function exportForm(bytes: Uint8Array) {
  const doc = Document.Open(bytes);
  try {
    return doc.ToHtml({ mode: 'fixed', backdrop: 'vector', forms: true });
  } finally {
    doc.Close();
  }
}
```

| PDF field | HTML output |
|---|---|
| Text | Text or password input, or a `textarea` for multiline text |
| Checkbox or radio button | Input with the widget's export value and checked state |
| Choice | `select` with separate option values and visible labels. Multiple selected values can be marked, but the control lacks the `multiple` attribute. |
| Push button | Submit or reset button for the corresponding PDF action. Other buttons retain their appearance. |
| Signature | Disabled input displaying the claimed signer and date when available. Export neither verifies nor creates signatures. |
| [Paper forms barcode](#add-a-paper-forms-barcode) | A recognised barcode keeps its drawn symbol. Editing HTML fields does not regenerate it. |

Each converted widget replaces its appearance in the backdrop. The exporter
uses the widget rectangle, border and appearance settings for placement
and styling. A widget without a usable rectangle cannot become a control.
`annotations: false`
hides remaining appearances while leaving converted controls in place.
Field scripts, calculations and validation actions do not transfer.

When the exported pages include a converted submit or reset button and
the document has a SubmitForm action on a push button, one `form` wraps
the exported pages. It posts to the first such URL in the document.
Without that action the controls have no enclosing form.

### Render and Export a Page or Document to Other Formats

```ts
import { Document } from '@asposefoss/pdf';

const doc = Document.OpenFile('in.pdf');
const svg = doc.Pages[0].ToSvg();          // standalone <svg> string
// fs.writeFileSync('page1.svg', svg);
const png = doc.Pages[0].ToImage({ scale: 2 }); // Uint8Array of PNG bytes @144 DPI
// fs.writeFileSync('page1.png', png);
const html = doc.ToHtml();                 // standalone semantic HTML, all pages
// fs.writeFileSync('out.html', html);
const md = doc.ToMarkdown();               // GFM Markdown, all pages
// fs.writeFileSync('out.md', md);
const docx = doc.ToDocx();                 // .docx bytes, reflowed, images in the package
// fs.writeFileSync('out.docx', docx);
const fixed = doc.ToDocx({ mode: 'textbox' });  // .docx keeping each page's own geometry
// fs.writeFileSync('fixed.docx', fixed);
```

#### Keep plots in editable exports

A plot drawn with PDF paths can appear on a page with no embedded images.
Semantic HTML, Markdown and flow DOCX detect such plots automatically and
render them as cropped PNGs in display orientation. Labels inside the crop
stay in the picture. Text outside it, including a caption or prose on the
same line as a label, stays editable.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const page = doc.Pages[0];
page.Graphics().setFillColor([0.3, 0.6, 0.9])
  .rect(72, 600, 25, 40).fill()
  .rect(99, 600, 25, 55).fill().apply();
page.AddText('Peak', 101, 615, { fontSize: 8 });
page.AddText('Sales by region', 72, 575);

const source = Document.Open(doc.Save());
const html = source.ToHtml();
const { markdown, images } = source.ToMarkdownAssets({ images: 'external' });
const word = Document.New();
word.AddDocx(source.ToDocx());
const saved = Document.Open(word.Save());
console.log(html.includes('data:image/png'), images.length); // true 1
console.log(markdown.includes('Sales by region'), markdown.includes('Peak')); // true false
console.log(saved.Pages.flatMap(p => p.Images).length); // 1
```

| Output | Where to find the plot |
|---|---|
| [Semantic HTML](#export-pdf-to-html) | `ToHtml()` embeds the PNG. `ToHtmlBundle({ split: true })` links the crop for each page from that page's entry. |
| [Markdown](#export-pdf-to-markdown) | `ToMarkdown()` embeds the image. External mode on `ToMarkdownAssets` returns the bytes and relative path. `AddMarkdown` reads the PNG resolution to restore its physical size. Other readers choose their own display size. |
| Flow DOCX | `ToDocx()` embeds the PNG at the displayed dimensions. The chart is a picture, so its underlying data series cannot be edited in Word. |

For a tagged `Figure`, the exporter prefers its usable layout bounds
and otherwise measures marked content on each page. A bounding box alone
does not make text a plot. On pages without structure, nearby painted
paths can form a plot. Plain frames and decorative rules alone are
insufficient. Dense or unusual drawings can exceed the detector's work
budget or go unrecognized.

When page geometry matters, choose [fixed HTML](#choose-an-html-backdrop)
or `ToDocx({ mode: 'textbox', backdrop: 'raster' })`. These modes keep
text positioned over page graphics.

#### Export selected pages and assets

To distribute selected pages, write each bundle file under its returned relative
path. Page numbers are one-based. Omit `pages` or pass an empty array for all
pages. Repeated numbers appear once, at their first requested position.

```ts
import { Document } from '@asposefoss/pdf';

export function exportSelectedPages(bytes: Uint8Array) {
  const doc = Document.Open(bytes);
  try {
    const html = doc.ToHtmlBundle({ pages: [3, 1], split: true, outlineNav: true });
    const svg = doc.ToSvgBundle({ pages: [1], patchDpi: 288 });
    return { html, svg };
  } finally {
    doc.Close();
  }
}
```

For a document with at least three pages, `html.entryPoints` contains
`page-3.html` then `page-1.html`. Write each `[path, bytes]` in `html.files`
under its returned path, preserving the `assets/` directory.

SVG page dimensions stay in points as patch resolution changes. For
`ToHtmlBundle({ mode: 'fixed', backdrop: 'vector' })`, `patchDpi` sets the
resolution of raster shading patches. Use `backdropScale` for whole-page
PNGs. Bookmarks and links to omitted pages retain their text in semantic
HTML. URI actions with script, data or blob schemes also render as plain text.

#### Check text, shading and overprint

Start with the built-in renderer if a scan shows double text, an image
should appear inside letters, or a chart loses its gradient during export.
Compare the same page at the same crop and keep the original bytes for
text extraction.

```ts
import { Document } from '@asposefoss/pdf';

export function previewFirstPage(bytes: Uint8Array) {
  const doc = Document.Open(bytes);
  try {
    const page = doc.Pages[0];
    if (!page) throw new RangeError('Expected at least one page');
    return {
      text: page.GetText(),
      colour: page.ToImage({ scale: 2 }),
      gray: page.ToImage({ scale: 2, mode: 'gray' }),
      fax: page.ToImage({
        scale: 2, format: 'tiff', mode: 'bilevel', threshold: 128, compression: 'g4',
      }),
      svg: doc.ToSvgBundle({ pages: [1], patchDpi: 144 }),
    };
  } finally {
    doc.Close();
  }
}
```

At `scale: 2` the raster resolution is 144 DPI. Compare `colour` with
[raw RGBA samples](#read-pixels-from-a-rendered-page) if you suspect an
encoding problem. `mode` affects the [encoded image](#choose-a-raster-output-format)
only. To change the PDF itself, use [document colour conversion](#convert-a-pdf-to-grayscale).

##### Read the text rendering mode

The PDF's `Tr` operator controls two things independently. It chooses the
paint for the current text and can restrict later artwork to the letters.

| Paint for outline text | Without clipping | Also clip later artwork |
|---|---|---|
| Fill | `0 Tr` (default) | `4 Tr` |
| Stroke | `1 Tr` | `5 Tr` |
| Fill then stroke | `2 Tr` | `6 Tr` |
| No paint | `3 Tr`, common in OCR layers | `7 Tr`, clip only |

Invisible text still advances the text position and can appear in
`GetText()` and searches. At `ET`, the renderer combines the glyphs from
all clipping runs in that text object and intersects their union with the
current clip. Two separate words can therefore reveal two parts of the
same image. `Q` restores the saved clip and mode. Starting another text
object with `BT` keeps the mode.

Type 3 glyphs draw through their own procedures and contribute no outline
to the text clip. If the rasterizer finds no usable outlines, the existing
clip stays in force. A following image can then cover more than intended.
SVG uses the viewer's fonts for glyph shapes and clipping. Fixed HTML
uses filled text for stroked runs. For a visual check, compare the PDF
render with the [fixed HTML backdrop](#export-pdf-to-html).

##### Check pattern fills on text

A PDF can use a gradient or a repeating tile as the fill for lettering.
The built-in raster and SVG renderers clip the pattern to the glyphs.
This example creates a PDF from an SVG with gradient text, then previews
the saved page in both formats.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const artwork = new TextEncoder().encode(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">
    <defs>
      <linearGradient id="ink">
        <stop offset="0" stop-color="#f00"/>
        <stop offset="1" stop-color="#00f"/>
      </linearGradient>
    </defs>
    <text x="8" y="82" font-size="80" fill="url(#ink)">HHH</text>
  </svg>`);
const result = doc.Pages[0].AddSVGObject(artwork, [72, 560, 400, 200]);
console.log(result.skipped); // []
const saved = Document.Open(doc.Save());
doc.Close();
const page = saved.Pages[0];
const png = page.ToImage();
const svg = page.ToSvg();
saved.Close();
```

Check for red ink on the left, blue ink on the right and clear space
between letters. In the exported SVG, look for a gradient painted through
a `clipPath` containing text. The SVG viewer supplies the font outlines.

This fill clip lasts for the current run. [Text clipping modes](#read-the-text-rendering-mode)
can also restrict later artwork. Patterned text strokes are unsupported.
If the renderer cannot construct the glyph clip it can draw a solid
fallback. Type 3 glyphs use their own drawing procedures. See also
[shading support by output format](#choose-an-output-for-shaded-artwork).

##### Choose an output for shaded artwork

| PDF shading | Built-in raster output | Standalone `page.ToSvg()` | `doc.ToSvgBundle()` |
|---|---|---|---|
| 1, function-based | Evaluates the function at each pixel in its two-dimensional domain | Flat gray | PNG patch |
| 2 and 3, axial and radial | Samples the gradient along its axis or between circles | SVG gradient | SVG gradient |
| 4 and 5, free-form and lattice Gouraud | Interpolates values across triangles | Flat gray | PNG patch |
| 6 and 7, Coons and tensor patches | Subdivides curved surfaces at the output scale | Flat gray | PNG patch |

Distribute the [bundle assets](#export-selected-pages-and-assets) with the
SVG files. Increasing `patchDpi` above 144 improves patch resolution while
keeping page dimensions in points. A gray area that also appears in raster
output can indicate a missing type 1 function, a singular shading matrix
or unreadable mesh records.

For types 1–3, the rasterizer checks `/BBox` in shading coordinates.
A pattern can paint `/Background` where the function or gradient has no
colour. Direct `sh` painting ignores that background. Meshes paint only
their triangles, leaving gaps uncovered. A rotated or skewed mesh uses
the enclosing device rectangle of its transformed `/BBox`.

##### Check overlapping inks

The renderer reads overprint from the PDF. `/OP` sets the stroke flag
and supplies the fill default. `/op` can override the fill flag.
With overprint enabled, DeviceCMYK and DeviceGray use the preview in
`/OPM 1`. Separation and DeviceN use it in either mode. DeviceRGB and
CIE-based colours are unaffected. A non-Normal blend mode takes precedence.

The RGB preview keeps the darker value of each channel. For example,
magenta over half-strength cyan can appear purple where ordinary paint
would replace the cyan. This approximation cannot lighten an already
inked plate or provide plate separations. It applies to solid fills,
strokes, text and image masks. Check colour images and final inks with
a production preflight tool.

##### Check knockout transparency

In a PDF transparency group with `/K true`, each element composites
against the group's **initial** backdrop. An isolated group starts
transparent. A non-isolated group starts with the page or parent group's
backdrop. At a fully covered overlap, the new element can replace the
previous element even when the new paint is only half opaque.

The built-in raster renderer handles both cases. To check a known
overlap in a PDF, use `ToPixels()` for RGB measurements or `ToImage()`
for a PNG. Pixel coordinates start at the top left of the rendered page.

```ts
import { Document } from '@asposefoss/pdf';

export function sampleOverlap(pdf: Uint8Array, x: number, y: number) {
  const doc = Document.Open(pdf);
  const { data, width, height, stride } = doc.Pages[0].ToPixels({ scale: 1 });
  if (!Number.isInteger(x) || !Number.isInteger(y) ||
      x < 0 || y < 0 || x >= width || y >= height) throw new RangeError('Outside page');
  const start = y * stride + 4 * x;
  return [...data.subarray(start, start + 3)];
}
```

These [200 × 200 test pages](test/helpers/build-transparency-fixtures.ts)
paint half-opacity red and then blue. At pixel `(100, 100)` both shapes
fully cover the sample.

| Group and page | Knockout enabled | Ordinary overlap |
|---|---|---|
| Isolated over white | `[128, 128, 255]` | `[128, 64, 191]` |
| Non-isolated over yellow | `[128, 128, 128]` | `[128, 64, 128]` |

##### Check SVG transparency

`ToSvg()` and the vector backdrop of fixed HTML treat knockout groups
as ordinary groups. In fixed HTML, use
[`backdrop: 'page'`](#choose-an-html-backdrop) to include both text and
graphics in the raster composition. SVG group opacity can also isolate
an inner blend that should see the page.

The [SVG reference images](test/fixtures/svg/PROVENANCE.md) cover selected
vector fills and strokes, tiling patterns, a luminosity mask, blending,
group opacity and nested clips. Chrome rendered the recorded images and
resvg provided an independent comparison. The normal test suite checks
current SVG markup separately and compares raster output to those saved
images. See [how to check fresh SVG output](test/fixtures/svg/PROVENANCE.md#verify-current-output)
when the emitter changes.

#### Choose a raster output format

`page.ToImage()` and `await page.ToImageAsync()` each return a `Uint8Array`
containing one PNG by default. Set `format`
to change the encoding. The file helper `savePageImageFile` also uses this
option, even when the destination name ends in a different extension.

```ts
import { Document } from '@asposefoss/pdf';

export function renderFirstPage(pdf: Uint8Array) {
  const doc = Document.Open(pdf);
  try {
    const page = doc.Pages[0];
    if (!page) throw new RangeError('Expected at least one page');
    return {
      png: page.ToImage({ background: 'transparent' }),
      jpeg: page.ToImage({ format: 'jpeg', width: 640, quality: 85 }),
      tiff: page.ToImage({ format: 'tiff', mode: 'gray', compression: 'lzw' }),
      bmp: page.ToImage({ format: 'bmp' }),
      gif: page.ToImage({ format: 'gif' }),
    };
  } finally {
    doc.Close();
  }
}
```

| `format` | Colour and transparency | Encoding options |
|---|---|---|
| `'png'` (default) | RGB, RGBA, grayscale or 1-bit black and white | Lossless. Use a transparent background for RGBA. |
| `'jpeg'` | Opaque RGB or grayscale | Baseline JPEG. Only JPEG uses `quality` (1–100, default 75). |
| `'tiff'` | RGB, RGBA, grayscale or 1-bit black and white | One frame per page. See [TIFF compression](#choose-tiff-compression). |
| `'bmp'` | Opaque 24-bit colour. Gray and bilevel pixels use equal channels. | Uncompressed, bottom-up BGR rows with padding. |
| `'gif'` | One opaque frame with up to 256 colours | GIF89a. Palette conversion preserves up to 256 distinct RGB colours exactly. Antialiasing can push the count higher and trigger median-cut reduction. |
| `'webp'` | RGB or RGBA. Gray and bilevel pixels use equal colour channels. | Lossless. Supply an [ImageMagick 7 executable](#import-animation-frames-and-export-webp) in `webpExecutable`. |

- **Geometry** — The default scale is one pixel per point (72 DPI).
  `scale: 2` doubles both dimensions. A target `width` or `height` overrides
  scale and preserves aspect ratio. Setting both fixes both dimensions.
  Rendering respects rotation and uses the crop box unless you set
  `box: 'media'`. Set `annotations: false` to omit annotation and widget appearances.
- **Colour** — The default is `mode: 'rgb'` on opaque white. Use `'gray'`
  for Rec. 601 luminance or `'bilevel'` for black below `threshold` and
  white otherwise. The threshold defaults to 128. A value outside the integer
  range 0–255 throws `TypeError` in any mode.
- **Compatibility** — Unknown formats or modes, bilevel JPEG and unsupported
  transparency raise `UnsupportedFeatureError`. A transparent or translucent
  background requires RGB mode and PNG, TIFF or WebP. [Floyd–Steinberg
  dithering](#dither-bilevel-images) requires bilevel PNG or TIFF.

#### Export selected pages to one TIFF

Use `doc.ToTiff()` for all pages or supply **one-based** page numbers.
Lists and ranges select unique pages in document order. For example,
`'1-5,8,12-'` selects pages 1 through 5, page 8 and every page from 12 on.
For a PDF of at least three pages, the example below produces two frames.

```ts
import { Document } from '@asposefoss/pdf';

export function faxPages(pdf: Uint8Array) {
  const doc = Document.Open(pdf);
  try {
    return doc.ToTiff({
      pages: [3, 1, 3], // PDF pages 1 and 3 become TIFF frames 0 and 1
      scale: 2,
      mode: 'bilevel',
      compression: 'g4',
    });
  } finally {
    doc.Close();
  }
}
```

`doc.ToTiff()` and `await doc.ToTiffAsync()` apply the same options to each page.
Frame dimensions can differ. The writer holds the rendered samples until
it encodes all frames into one file. An empty selection or malformed range
throws `TypeError`. An out-of-bounds page number throws `RangeError`.

Use the [compression table](#choose-tiff-compression) to match the
requirements of the receiving application. All frames use the same setting.

The writer stores pixel dimensions without resolution tags. To reimport
the second frame at the scale above, use
[`AddImagePages`](#import-scans-at-their-recorded-size) with
`{ frames: [1], dpi: 144 }`. The resulting page shows the original
third page as a raster image.

#### Choose TIFF compression

Select the encoding requested by the receiving application. The number in
the second column is the value of the TIFF Compression tag (259) in every
frame. Pass the string in the first column to the TypeScript API.

| `compression` | Tag value | Accepted input | Encoding |
|---|---|---|---|
| `'deflate'` (default) | 8 | All modes | Deflate per strip |
| `'none'` | 1 | All modes | Uncompressed samples |
| `'lzw'` | 5 | All modes | LZW with a fresh dictionary per strip |
| `'packbits'` | 32773 | All modes | Run-length packets restart at each row |
| `'g3'` | 3 | Bilevel only | One-dimensional CCITT T.4, with T4Options (292) set to 0 |
| `'g4'` | 4 | Bilevel only | CCITT T.6 |

Use `page.ToImage` for one frame or `doc.ToTiff` for a single file
containing the selected pages. Here a two-page order produces a colour
preview, a grayscale copy and a fax copy.

```ts
import { Document, tiffPageCount } from '@asposefoss/pdf';

export function exportOrder(pdf: Uint8Array) {
  const doc = Document.Open(pdf);
  try {
    const preview = doc.Pages[0].ToImage({ format: 'tiff', compression: 'lzw' });
    const gray = doc.ToTiff({ pages: [1, 2], mode: 'gray', compression: 'packbits' });
    const fax = doc.ToTiff({
      pages: [1, 2], mode: 'bilevel', threshold: 128, compression: 'g3',
    });
    console.log(tiffPageCount(preview), tiffPageCount(gray), tiffPageCount(fax)); // 1 2 2
    return { preview, gray, fax };
  } finally {
    doc.Close();
  }
}
```

Compression preserves the rendered samples. Choosing `mode: 'bilevel'`
converts the page to black and white **before** compression. Use
`threshold` or [dithering](#dither-bilevel-images) to control that step.
Requesting `'g3'` or `'g4'` with RGB or grayscale raises `TypeError`.
Group 3 output is one-dimensional, even though the reader can also
decode mixed Group 3 input.

For [raw frames](#encode-raw-raster-samples), pass the same `compression`
option to `encodeTiff`. Fax output requires `kind: 'bilevel'` on every
frame. The encoder reports the first incompatible frame by zero-based
index. It expects packed pixels and performs the fax encoding itself.

#### Encode raw raster samples

`encodeTiff` accepts a nonempty array of frames in the supplied order.
Each frame has positive pixel dimensions and top-down rows. For `'gray'`,
`'rgb'` and `'rgba'`, supply 1, 3 or 4 bytes per pixel respectively, with
straight alpha for RGBA. [`ToPixels()`](#read-pixels-from-a-rendered-page)
returns RGBA samples in `data`. For `'bilevel'`, start each row on a byte
boundary and pack the leftmost pixel into the high bit. **One means black**
in these samples. A 1-bit grayscale PNG uses the opposite polarity.

```ts
import { encodeG4, encodeTiff } from '@asposefoss/pdf';

export function stripedRow() {
  const samples = Uint8Array.of(0xaa, 0x80); // 9 alternating pixels, then 7 padding bits
  const strip = encodeG4(samples, 9, 1);
  const tiff = encodeTiff([{ width: 9, height: 1, kind: 'bilevel', samples }],
                          { compression: 'g4' });
  return { strip, tiff };
}
```

`strip` contains raw T.6 data. Set `{ eofb: false }` to omit its end marker.
Pass the original packed samples to `encodeTiff`, which compresses each
strip itself. For `encodeBmp`, `encodeGif` and `quantize`, supply tightly
packed top-down **RGB** triples. Remove or composite alpha first if the
source is RGBA.

#### Read pixels from a rendered page

`ToPixels()` and `await ToPixelsAsync()` each return a fresh buffer. Pixel
`(x, y)` starts at `y * stride + 4 * x`, with the origin at the top left
and `stride = 4 * width`. Channels are bytes with straight alpha. A
half-transparent red pixel is `[255, 0, 0, 128]`. You can change the bytes
without affecting the page or another render.

For raw pixels, encoded images, thumbnails and document TIFFs, `background`
accepts `'white'` (default), `'transparent'`, or an RGB or RGBA tuple with
finite components from 0 to 1. The renderer paints and blends against this
color. PNG, TIFF, and lossless WebP in RGB mode can preserve backdrop alpha below 1.
JPEG, BMP, GIF and reduced-color modes require an opaque backdrop.

#### Use a Custom Raster Backend

Pass a synchronous `backend` to `ToPixels`, `ToImage`, `ToThumbnails`,
`ToTiff`, their async variants, or the `image` options of a render archive.
Only that operation uses the callback. **Use a trusted renderer.** It receives
an unencrypted PDF of the entire document, including unsaved edits, even
when you request one page of a password-protected file. Multi-page exports
take one snapshot and give each call its own copy of the bytes.

This example shows the adapter contract by reopening the snapshot with the
built-in renderer. Replace the callback body with your renderer's page call.

```ts
import { Document, type RasterBackend } from '@asposefoss/pdf';

const backend: RasterBackend = ({ pdf, pageNumber, width, height, box, background, annotations }) => {
  const copy = Document.Open(pdf);
  return copy.Pages[pageNumber - 1].ToPixels({ width, height, box, background, annotations });
};

export function renderWithBackend(pdf: Uint8Array) {
  const doc = Document.Open(pdf);
  return doc.Pages[0].ToImage({ backend, scale: 2 });
}
```

`pageNumber` starts at 1. `dpiX` and `dpiY` give the physical resolution
along the displayed axes before rounding, accounting for `/UserUnit`.
Use the requested integer `width` and `height` for the rotated box. Paint
against the supplied RGBA backdrop (components 0 to 1) and honor `annotations`.
Return `RasterPixels` with `stride: width * 4` and `data` containing
exactly `stride * height` bytes of top-down, straight-alpha RGBA in a
`Uint8Array`. The renderer copies the result before returning it or
encoding it. The library handles output formats and colour reduction.
Even an async export calls the backend synchronously.

| Situation | Result |
| --- | --- |
| The canvas exceeds `maxCanvasPixels`, even with explicit width and height | `ResourceLimitError` before the callback runs |
| The result is a promise or has a wrong size, padded rows or invalid data | `TypeError` |
| A pixel has alpha below 255 on an opaque backdrop | `RangeError` |
| The callback throws | The error reaches the caller. There is no automatic retry with the built-in renderer. |

#### Dither Bilevel Images

Set `dither: 'floyd-steinberg'` with `mode: 'bilevel'` to represent gray
tones with a deterministic pattern of black and white pixels. PNG and TIFF
keep their native 1-bit encoding, including TIFF with Group 3 or Group 4 compression. Error
diffusion starts at the top left of each page and compares error-adjusted
luminance against `threshold` (default 128). With `dither: 'none'` or no
`dither` option, each pixel is thresholded independently.

```ts
const png = doc.Pages[0].ToImage({ mode: 'bilevel', dither: 'floyd-steinberg' });
const tiff = doc.ToTiff({ mode: 'bilevel', dither: 'floyd-steinberg', compression: 'g4' });
const group3 = doc.ToTiff({ mode: 'bilevel', compression: 'g3' }); // One-dimensional T.4
```

#### Render Page Thumbnails

`ToThumbnails` returns one encoded image per page in document order.
It leaves the PDF unchanged. The default format is PNG. Use `ToImage` for
one page or [a contact sheet](#make-a-contact-sheet) for a single labelled grid.

```ts
import { Document } from '@asposefoss/pdf';

async function renderPreviews(doc: Document, signal?: AbortSignal) {
  return doc.ToThumbnailsAsync({
    maxSize: 256, format: 'png', annotations: false, signal,
    onProgress({ phase, pageNumber }) {
      if (phase === 'encode') console.log('Finished page', pageNumber);
    },
  });
}
```

`maxSize` is a required positive safe integer in pixels. The longest edge
equals that size, even on a small page. The other edge rounds to the nearest
pixel with a minimum of one. A displayed viewport measuring 400 by 600 points
produces a 171 by 256 image at the size above. The default viewport is the
displayed CropBox. Use `box: 'media'` to fit the MediaBox. There is no padding.
`maxSize` replaces `scale`, `width` and `height`. Other options follow `ToImage`.

Both forms check the viewports before rendering. Zero or non-finite sizes
and infinite render scales raise `TypeError`. A valid request on an empty
document returns `[]`. Progress repeats `render` and `encode` for each page.
The async method yields between stages. Cancelling rejects the promise
without returning a partial array.

Choose a bound appropriate for your memory budget. The built-in renderer
uses explicit canvas dimensions, so `maxCanvasPixels` does not cap that
canvas. Image and content limits still apply. A [custom backend](#use-a-custom-raster-backend)
also checks `maxCanvasPixels`. The result holds all encoded images in memory.

#### Make a Contact Sheet

```ts
const sheet = doc.ToContactSheet({ pages: [3, 1, 3], columns: 2, maxSize: 160, margin: 8 });
```

`ToContactSheet` composes one RGB PNG in the requested 1-based page order and
preserves repeated selections. Each thumbnail fits its rotated CropBox.
Captions use the source PDF's page labels and shorten to fit. Empty labels
and labels outside Helvetica's WinAnsi repertoire use the physical page number.
Margins surround the sheet and separate its cells. The complete grid, including
these spaces and captions, counts toward `maxCanvasPixels` before rendering.

</details>

### Connect an AI Model

Choose a model or OCR engine for the operation you need. Opening a PDF
does not contact an AI service. When you select a remote model, the
following content leaves your application.

| Task | What the model receives | Effect on the PDF |
|---|---|---|
| [Summarize pages](#summarize-selected-pages) | Extracted text, then partial summaries for long inputs | Read-only |
| [Ask a question](#check-an-answer-against-the-excerpts) | The question and locally selected passages with page numbers | Read-only |
| [Recognize a scan](#recognize-text-on-scanned-pages) | A rendered PNG per processed page when using `aiOcrEngine` | Read-only, including signed documents |
| [Make a scan searchable](#make-scanned-pages-searchable) | The same OCR input | Adds invisible text |
| [Describe figures](#write-and-review-alternative-text) | Figure images or a crop, up to 2,000 characters of page text and a language hint when available | Writes `/Alt` and can tag the whole document |

Use an endpoint approved for this content. Supply its base URL and model
name explicitly. The example reads your application's configuration.
`openAiModel` has no default service and sends no request until
`complete` runs.

```ts
import { Document, openAiModel, type AiModel } from '@asposefoss/pdf';

const { AI_BASE_URL, AI_MODEL, AI_API_KEY } = process.env;
if (!AI_BASE_URL || !AI_MODEL) throw new Error('Set AI_BASE_URL and AI_MODEL');

const model: AiModel = openAiModel(AI_BASE_URL, {
  model: AI_MODEL,
  apiKey: AI_API_KEY,
  timeoutMs: 30_000,
  maxRetries: 1,
});
```

For example, set `AI_BASE_URL` to `http://localhost:11434/v1` for a compatible
local server. The client appends `/chat/completions` and POSTs JSON using
Node's built-in `fetch`. Use HTTP or HTTPS without URL credentials, a query
or a fragment. A supplied `apiKey` sets the bearer token and overrides any
`Authorization` header. The client redacts that key from service errors.
Other header values and document content can appear in provider messages.

#### Check model compatibility

```ts
const reply = await model.complete({
  messages: [{ role: 'user', content: 'Summarize PDF/A in one sentence.' }],
  maxTokens: 200,
});
console.log(reply.text, reply.usage);
```

For another provider, implement `AiModel.complete(request)` and return a
promise for `{ text, usage? }`. Check the features your provider supports.

- Summaries use text. OCR and alternative text need image input. The built-in
  client embeds PNG or JPEG bytes as data URLs.
- `Ask`, `aiOcrEngine` and `GenerateAltText` request JSON using
  `response_format` with `type: 'json_schema'` and `strict: true`. Each
  feature checks the fields it consumes and accepts one Markdown code
  fence around the entire reply. For direct calls to `complete`, validate
  the returned text yourself.
- `maxTokens` becomes `max_tokens`. Confirm that the endpoint accepts this
  field when using it, including with `aiOcrEngine`.

By default each HTTP attempt has a 120-second timeout and a 4 MiB response
limit. The client retries network failures, timeouts and HTTP 429, 500,
502, 503 or 504 twice. It waits one second then two seconds unless
`Retry-After` specifies a delay. A requested wait over 30 seconds fails
immediately. Set `maxRetries: 0` to disable retries. Pass an `AbortSignal`
as `signal` to cancel a call or a retry wait.

Service failures, refusals, malformed responses, oversized bodies and
`finish_reason: 'length'` raise `AiServiceError`. Its optional `status`
identifies an HTTP error response. Invalid options can throw `TypeError`
or `RangeError` before any request.

### Recognize Text on Scanned Pages

Use `RecognizeText` to inspect the words and their positions without editing
the PDF. This works even when the document contains signature fields.
The following examples use the [configured model](#connect-an-ai-model)
and a scanned PDF supplied as `scanBytes`.

```ts
import { aiOcrEngine } from '@asposefoss/pdf';

const scan = Document.Open(scanBytes);
const engine = aiOcrEngine(model, { language: 'English', maxTokens: 4096 });
const recognition = await scan.RecognizeText(engine, { pages: [1], dpi: 200 });
for (const page of recognition.pages) {
  if (page.status === 'ocr') console.log(page.page, page.text, page.spans);
  else console.log(page.page, page.status, page.reason);
}
```

Each accepted span has a clipped pixel `box` measured from the image's top
left and a PDF-space `quad` in image top-left, top-right, bottom-right,
bottom-left order. The report joins NFC-normalized spans with newlines in
engine order. The text is available in the report only.

### Make Scanned Pages Searchable

To search a scan or use its words with `Summarize` and `Ask`, run
`MakeSearchable` on a document without signature fields. Use the same
engine as above. Each call performs its own recognition, so choose one OCR
workflow unless you need both results.

```ts
const searchable = await scan.MakeSearchable(engine, { dpi: 200 });
for (const page of searchable.pages) {
  console.log(page.page, page.status, page.spans, page.dropped, page.reason);
}
const searchableBytes = scan.Save();
```

Both workflows accept one-based `pages`, `dpi` (default 200, maximum 1200),
`signal` and `onPage`. They skip pages with extractable text unless
`force: true`. Forcing a new layer can duplicate existing text.
`aiOcrEngine` makes one model call per processed page and scales line boxes
from a 0–1000 grid. For word-level placement, supply an `OcrEngine` returning
pixel boxes or [import hOCR](#import-hocr-words).

`MakeSearchable` fits text to the reported boxes using an embedded glyphless
font and invisible rendering mode. It marks the layer as an artifact in a
tagged PDF. Position accuracy depends on the engine. Check the saved file
with `GetText()` and `Search()` on a representative page.

In the write report, `spans` counts spans written. A page can have status
`ocr` with zero spans. Check `dropped` for blank text or unusable boxes and
`reason` on skipped or failed pages. Both workflows continue after ordinary
engine failures. Cancellation and resource-limit errors stop the operation.
Previously written pages keep their layers.

To adapt a recognizer that returns word rectangles, convert its output to
`[left, top, right, bottom]` in pixels from the image's top left. For example,
this adapter accepts a function that returns positions and dimensions.

```ts
import type { OcrEngine } from '@asposefoss/pdf';

type Word = { text: string, x: number, y: number, width: number, height: number };
function wordEngine(read: (png: Uint8Array, signal?: AbortSignal) => Promise<Word[]>): OcrEngine {
  return {
    async recognize(image, { signal }) {
      const words = await read(image.bytes, signal);
      return words.map(({ text, x, y, width, height }) => ({
        text, box: [x, y, x + width, y + height] as [number, number, number, number],
      }));
    },
  };
}
```

### Import hOCR Words

Use `hocrEngine` when your OCR service returns hOCR markup for each image.
The callback receives the rendered page and an optional abort signal. It can
return a string or UTF-8 bytes directly or through a promise.

```ts
import { Document, hocrEngine, parseHocr } from '@asposefoss/pdf';

async function addSearchLayer(
  pdf: Uint8Array,
  recognize: (png: Uint8Array, signal?: AbortSignal) => Promise<string>,
) {
  const doc = Document.Open(pdf);
  const engine = hocrEngine((image, { signal }) => recognize(image.bytes, signal));
  const report = await doc.MakeSearchable(engine, { dpi: 200 });
  return { pdf: doc.Save(), report };
}

const words = parseHocr('<span class="ocrx_word" title="bbox 10 5 35 25">Scan</span>');
// [{ text: 'Scan', box: [10, 5, 35, 25] }]
```

Word boxes use `[left, top, right, bottom]` in pixels from the top left.
For example, doubling a 120 × 90 provider image to 240 × 180 pixels maps
`[10, 5, 35, 25]` to `[20, 10, 70, 50]`.

```ts
const spans = parseHocr(
  '<div class="ocr_page" title="bbox 0 0 120 90">' +
  '<span class="ocr_word" title="bbox 10 5 35 25">Scan</span></div>',
  { width: 240, height: 180 },
);
```

For read-only PDF results, use `const report = await doc.RecognizeText(engine)`.
Each entry of `report.pages` includes a status and positioned spans.
In a `MakeSearchable` report, `spans` is the number of spans written.
Both OCR workflows skip pages with extractable text unless `force: true`.
The adapter scales the full `ocr_page` box to the rendered image, including any
blank margins. Without a page box it assumes the provider used the input
pixels. The OCR pipeline clips the words and maps them through the page's
crop and rotation. An empty result leaves the page unchanged.

### Summarize, Ask and Describe Images

#### Summarize selected pages

The examples use the [configured model](#connect-an-ai-model) and PDF
`bytes`. Both text methods accept one-based page lists or ranges, default
to all pages and skip blank text. A selection with no extractable text
raises `RangeError` before any model call. For image-only input,
[add a search layer](#make-scanned-pages-searchable) first.

```ts
const doc = Document.Open(bytes);
const summary = await doc.Summarize(model, {
  pages: [1],
  instructions: 'List the warranty terms in three bullets.',
  maxInputChars: 12_000,
});
console.log(summary.text, summary.requests, summary.usage);
```

`Summarize` and `Ask` budget characters with `maxInputChars` (default
48,000, minimum 4,000). Allow room for the model's response when choosing
a budget. Token counts vary with the text and provider.

`Summarize` sends short selections once. For longer selections it summarizes
chunks and combines the results, applying `instructions` only to the final
call. If a round fails to shorten the summaries or the process reaches
six combination levels, the last request can exceed the character budget.
Choose a smaller page range if the provider refuses it. `requests` counts
model calls, excluding HTTP retries. Optional `usage` sums reported tokens.

#### Check an answer against the excerpts

```ts
const result = await doc.Ask(model, 'How long is the warranty?', { maxChunks: 4 });
if (result.found) {
  console.log(result.answer, result.pages);
  for (const excerpt of result.excerpts) console.log(excerpt.page, excerpt.text);
} else {
  console.log('The model found no answer in the supplied excerpts.');
}
```

`Ask` ranks overlapping passages locally using BM25. It sends up to
`maxChunks` (default 8) in document order in one model call and returns
`excerpts` in relevance order. If no terms match, it starts at the beginning
of the selection. A question that leaves no room for the first passage
raises `RangeError` before the call.

The model supplies `found`. A false result leaves `pages` empty and can
mean that retrieval missed a passage. For a positive answer the library
keeps only cited pages that were sent, removes duplicates and sorts the
numbers. The list can still be empty. Review the excerpts to check that
they support the answer.

#### Write and review alternative text

Use a vision model on a PDF without signature fields. Inspect the report
before saving. To require an existing structure tree, set `autoTag: false`.

```ts
const descriptions = await doc.GenerateAltText(model, { language: 'English' });
for (const figure of descriptions.figures) {
  console.log(figure.page, figure.status, figure.alt ?? figure.reason);
}
console.log(descriptions.requests, descriptions.usage);
const describedBytes = doc.Save();
```

- **Tagged PDF.** Use `pages` to narrow the selection. Figures with nonblank
  `/Alt` or `/ActualText` are omitted unless `overwrite: true`. The library
  sends the figure's images or a rendered crop when possible. A description
  updates `/Alt`. A decorative verdict leaves the tag intact. A figure
  without an available image or crop is reported as `skipped`.
- **Untagged PDF.** The default workflow describes top-level images and
  calls `AutoTag` across the document. Decorative and failed images become
  artifacts. A document with no eligible images stays untagged. Passing
  `pages` raises `RangeError`, and `autoTag: false` raises
  `UnsupportedFeatureError`.

Without a language override, descriptions use the figure's effective
language when available, then the document language. Within a run, the
same encoded images and language reuse a successful or decorative reply.
A failed model call is recorded and processing continues. Use `onFigure`
to see each outcome as it arrives. Cancellation can leave earlier edits
in a tagged PDF. An untagged run checks for cancellation before `AutoTag`.

### Cancel Operations and Report Progress

Pass `signal` and `onProgress` in the options of any
[method pair below](#cooperative-async-methods). Use the synchronous method
when the callback itself can decide to stop. Use the `Async` method for a
timeout or a Cancel button. It gives Node.js an event-loop turn before work
and between units, even without a progress listener. The work still runs on
the calling thread. A timeout can expire during a page render and take effect
only when the renderer gives control back.

#### Stop an export after a timeout

```ts
import { Document, type OperationProgress } from '@asposefoss/pdf';

async function exportTiff(doc: Document, timeoutMs = 5_000) {
  const controller = new AbortController();
  const timeout = new Error('TIFF export timed out');
  const timer = setTimeout(() => controller.abort(timeout), timeoutMs);
  try {
    return await doc.ToTiffAsync({
      signal: controller.signal,
      onProgress({ phase, completed, total, pageNumber }: OperationProgress) {
        if (phase === 'render') console.log('Page', pageNumber, completed, 'of', total);
      },
    });
  } catch (error) {
    if (error === timeout) return undefined;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
```

Await the export inside `try` so the timer stays armed until the promise
settles. The example returns `undefined` only for its own timeout. Other
failures reach the caller. A cancelled export delivers no partial TIFF.

#### Read a progress snapshot

| Field | How to use it |
| --- | --- |
| `operation` | Identify the outer method. For example, `ConvertToPdfAAsync` reports `ConvertToPdfA` even during validation. |
| `phase?` | Identify the current stage. Nested steps can add prefixes such as `validate.rules`. A phase can recur. |
| `completed` | Count units processed in this phase, including candidates examined and skipped. |
| `total?` | Show a fraction only when the phase has a known total. Use a count alone for open-ended work such as pagination. |
| `pageNumber?` | Identify the one-based document page when the unit belongs to a page. |

For a TIFF selection of `[1, 3]`, the second `render` event has
`completed: 2`, `total: 2` and `pageNumber: 3`. Encoding then reports
`1` of `1` with no page number. Thumbnails repeat `render` and `encode`
for each page. Use the returned value or settled promise to detect completion.
A phase reaching its total can still be followed by more work or an error.

The operation captures the signal and callback at entry. Each callback gets
a fresh snapshot and runs synchronously. A returned promise is ignored.
Throw to report a callback failure or call `controller.abort(reason)` to
stop immediately after the callback returns. The synchronous method throws
and its async partner rejects. Error objects retain their identity. A
primitive reason or thrown value is wrapped in an `Error` with that `cause`.

#### Choose a checkpoint

Only the stages used by a particular call report progress. The examples below
show where a stop request can take effect.

| Operation | Progress phases and units | Work that finishes as a unit |
| --- | --- | --- |
| `ToImage`, `ToPixels`, `ToSvg`, `ToThumbnails`, `ToTiff` | `render` per page, then `encode`, `pixels` or `assemble` | A page render, pixel conversion or codec call |
| HTML, Markdown and assets, DOCX, EPUB | [Plot detection](#keep-plots-in-editable-exports) in semantic HTML, Markdown and flow DOCX reports `figureTags` by elements visited and `figures` by page. Other phases include `headings`, `model`, `blocks`, `chapters` and `assemble`. Fixed HTML and textbox DOCX use `render` by page. | A block, figure crop, page backdrop or final archive |
| [Excel](#xlsx-progress-and-cancellation) | `pages`, then `sheets` or `tables` in table mode | Final ZIP packaging |
| Validation | `nodes` for the page tree, `navigation` for local references, `rules` for conformance and `tagging.rules` for nested PDF/UA checks | One rule's scan |
| `Optimize` | Enabled `passes`, `glyph-pages`, `image-pages`, `images`, `jbig2`, `fonts`, `streams` and `dedup` | One image, font program, stream or deduplication iteration |
| Colour and standards conversion | `scopes`, `images`, `content`, `shadings`, `annotations` or remediation `passes`, `transparency-pages` and `validate.rules` | One conversion step or validation rule |
| HTML, Markdown and DOCX input, `Flow.Render` | `parse`, `lower` by block or group, `layout` by placement, `finalize` and document `metadata` | Parsing, CSS box construction or one placement decision |
| Image and plain-text input | `frames` for images. Text reports `prepare`, scoped layout such as `section1.layout`, `sections` and `metadata`. | One frame or placement |
| `ConvertXfaToAcroForm` | `plan`, `pages`, `reconcile`, `fields`, `groups`, `finalize` | Replacement of the placeholder pages together |
| `Save` | `prepare`, `fonts`, `plan`, `remap`, `filter`, `objects`, `groups`, `encrypt`, `linearize`, `diff`, `xref` and `assemble` depend on the output mode. [Tree balancing](#balance-the-page-tree-on-save) adds `balanceObjects`, `balanceWalk` and `balanceBranches`. | A codec call, key setup or linearization pass |

For example, to cancel a synchronous validation at a rule boundary, call
`abort` from `onProgress`. The first argument selects the PDF/UA part.
Passing `undefined` keeps the default part 1. Use a tagged PDF to see
rule progress. Without a structure tree the validator returns a `Tagged`
issue before the rule loop starts.

```ts
import { Document } from '@asposefoss/pdf';

function validateWhileAllowed(doc: Document, shouldStop: () => boolean) {
  const controller = new AbortController();
  return doc.ValidatePdfUa(undefined, {
    signal: controller.signal,
    onProgress({ phase }) {
      if (phase === 'rules' && shouldStop()) controller.abort();
    },
  });
}
```

#### Recover after cancellation

Wait for the operation to settle before editing the document or starting
another operation on it. A signal already aborted at entry prevents work.
Use a fresh signal for a retry.

- **Read-only operations** leave the input available for another export or
  validation. Validation reports keep their issue order on success.
- **In-place edits** can survive an abort, even one requested by the last
  progress event. Use a separate document opened from the original bytes
  if you need to discard every edit. XFA conversion can leave completed
  fields and values. It retains the XFA source until the removal step.
- **Layout** can leave pages or a partially filled rectangle. A pre-aborted
  `Flow.Render` leaves the flow reusable. Once rendering starts, create a
  new flow for a retry. Cleanup resolves note links and IDs for placed
  content. The `onRendered` hook runs only after successful layout.
- **Saving** returns no bytes on cancellation. Completed calculations, font
  preparation and barcode updates remain in the document. Retry with the usual
  [signed-save rules](#save-a-reopened-signed-pdf). With `balancePageTree: true`,
  follow `balanceObjects`, `balanceWalk` and `balanceBranches`. Shared or
  cyclic nodes and unsafe loss of intermediate data prevent balancing.
  See the [page-tree measurements](docs/superpowers/notes/2026-12-04-balanced-page-tree-verification.md).
- **File output** checks cancellation around conversion and publication.
  `savePageImageFile`, `saveMarkdownFile`, `saveDocxFile`, `htmlFileToPdf`,
  `docxFileToPdf` and `textFileToPdf` use yielding conversions. A read in
  progress or a synchronous `Document.Open` must finish first. Markdown and
  each image are [published separately](#write-a-pdf-to-disk). An abort
  can leave files already written.

## API Reference

The public entry points are organized around `Document` and `Page` (the core object model),
`StdFont`/`EmbeddedFont` (text authoring), `Annotation` and `Field` (interactive content), and
per-capability builders such as `PageGraphics`, `Flow` and `Table` — 683 public types plus 188
functions, classes and constants, grouped below by capability. Every name `index.ts` exports appears in one
of these tables.

### Cooperative Async Methods

Each method below has the same options and result content as its synchronous
partner. Both forms accept controls; synchronous calls keep their existing return
types. `ValidatePdfUa` defaults to part 1; pass `undefined` before options when
using only controls. See [cancellation and progress](#cancel-operations-and-report-progress)
for work-unit boundaries and mutation/lifetime rules.

| Async method | Result |
| --- | --- |
| `doc.ToHtmlAsync(options?)` | `Promise<string>` |
| `doc.ToMarkdownAsync(options?)` | `Promise<string>` |
| `doc.ToMarkdownAssetsAsync(options?)` | `Promise<MarkdownExportResult>` |
| `doc.ToDocxAsync(options?)` | `Promise<Uint8Array>` |
| `doc.ToXlsxAsync(options?)` | `Promise<Uint8Array>`. Same [workbook options](#choose-a-spreadsheet-workflow) as `ToXlsx` with [cooperative progress and cancellation](#xlsx-progress-and-cancellation). |
| `doc.ToEpubAsync(options?)` | `Promise<Uint8Array>` |
| `doc.ToTiffAsync(options?)` | `Promise<Uint8Array>` containing [one TIFF for the selected pages](#export-selected-pages-to-one-tiff). |
| `doc.ToThumbnailsAsync(options)` | `Promise<Uint8Array[]>` |
| `page.ToImageAsync(options?)` | `Promise<Uint8Array>` in the [requested format](#choose-a-raster-output-format). |
| `page.ToPixelsAsync(options?)` | `Promise<RasterPixels>` |
| `page.ToSvgAsync(options?)` | `Promise<string>` |
| `page.ToHtmlAsync(options?)` | `Promise<string>` |
| `page.ToMarkdownAsync(options?)` | `Promise<string>` |
| `page.ToMarkdownAssetsAsync(options?)` | `Promise<MarkdownExportResult>` |
| `page.ToDocxAsync(options?)` | `Promise<Uint8Array>` |
| `doc.OptimizeAsync(options?)` | `Promise<OptimizeReport>` |
| `doc.ConvertColorsAsync(options)` | `Promise<ColorConvertReport>`. [Review skips](#review-a-converted-copy) on the same in-place conversion as `ConvertColors`. |
| `doc.ConvertToGrayscaleAsync(options?)` | `Promise<ColorConvertReport>` |
| `doc.ConvertToPdfAAsync(level, options?)` | `Promise<ConversionReport>`. Applies [PDF/A repairs](#validate-and-convert-pdfa-4) in place. |
| `doc.ConvertToPdfXAsync(level, options?)` | `Promise<ConversionReport>` |
| `doc.ConvertToPdfUaAsync(options?)` | `Promise<ConversionReport>` |
| `doc.ConvertXfaToAcroFormAsync(options?)` | `Promise<XfaConvertReport>` |
| `doc.ValidateAsync(options?)` | `Promise<ValidationReport>` |
| `doc.ValidateNavigationAsync(options?)` | `Promise<ValidationReport>` for local navigation, with progress and cancellation. |
| `doc.ValidatePdfAAsync(level, options?)` | `Promise<ValidationReport>`. Read [PDF/A-4 errors and warnings](#validate-and-convert-pdfa-4) separately. |
| `doc.ValidatePdfXAsync(level, options?)` | `Promise<ValidationReport>` |
| `doc.ValidatePdfUaAsync(part?, options?)` | `Promise<ValidationReport>` |
| `doc.SaveAsync(options?)` | `Promise<Uint8Array>`. Required for incremental saves with a promise-based PubSec provider, including default appends to reopened signed files. |
| `doc.AddHtmlAsync(src, options?)` | `Promise<{ pages: Page[], skipped: NotRendered[], unsupported: UnsupportedDeclaration[] }>` |
| `doc.AddMarkdownAsync(src, options?)` | `Promise<{ pages: Page[], skipped: string[] }>` |
| `doc.AddDocxAsync(bytes, options?)` | `Promise<{ pages: Page[], skipped: DocxSkipped[] }>` |
| `page.AddHtmlAsync(src, rect, options?)` | `Promise<AddHtmlResult>` |
| `page.AddMarkdownAsync(src, rect, options?)` | `Promise<AddMarkdownResult>` |
| `page.AddDocxAsync(bytes, rect, options?)` | `Promise<AddDocxResult>` |
| `flow.AddHtmlAsync(src, options?)` | `Promise<HtmlFlowResult>` |
| `flow.AddMarkdownAsync(src, options?)` | `Promise<MarkdownResult>` |
| `flow.AddDocxAsync(src, options?)` | `Promise<DocxFlowResult>` |
| `doc.AddPlainTextAsync(text, options?)` | `Promise<Page[]>` |
| `doc.AddImagePagesAsync(data, options?)` | `Promise<AddImagePagesResult>` with [appended pages and skipped frames](#import-scans-at-their-recorded-size). |
| `flow.RenderAsync(options?)` | `Promise<Page[]>` |


<details>
<summary>View the Full API Surface</summary>

### Core API

| Class | Description |
|---|---|
| `Background` | A bare RGB tuple, or the object form when `padding` is wanted. |
| `BarcodeModel` | A linear or matrix barcode model for placement on a page. |
| `BarcodeSpec` | Select a [barcode](#generate-barcodes-and-qr-codes) by `type` and supply `data`. Basic `code39` accepts uppercase letters, digits, space and `- . $ / + %`. |
| `BorderSides` | Which edges of a border box are painted: every edge, no edge, or exactly the ones flagged true (an omitted flag is false, so `{ bottom: true }` is a bottom rule only). |
| `BorderStyle` | PDF structure-attribute border style, such as `Solid`, `Dotted`, or `None`. |
| `ButtonIconPosition` | [Seven icon and caption layouts](#position-a-push-button-icon), including the icon below, left or right of the caption. |
| `CellBuilder` | Cell text or runs, style, requested `colSpan` and `rowSpan`, header role and optional image. |
| `CellHeader` | [Header role](#tagged-tables) for `addCell`. Use `'row'`, `'column'` or `true` (column). Use `false` for a data cell in a header row. |
| `ChoiceOption` | A nonempty string or `{ export: string, display?: string }`. The [export identifies the option](#edit-combo-box-and-list-box-options). |
| `CollectionFieldType` | A schema column: built-in fields derive from the filespec; custom fields (string/date/number) read their value from each file's /CI. |
| `CollectionView` | How a viewer presents the portfolio. |
| `ColumnWidth` | A column-width spec: an absolute width in points (`fixed`), or a share of the leftover space after fixed columns are allotted (`fraction`). |
| `CommitmentType` | Standard CAdES commitment-type identifiers, or a custom dotted OID string. |
| `CompareTextOptions` | Options for `Document.CompareText`: `mode` (`document` or `pages`), `granularity` (`word` or `character`), `whitespace`, `ignoreCase`, `region`, `oldRegion`, `newRegion`, `exclude`, `oldExclude`, `newExclude`, `excludeTables`, `includeHidden`, `order`, `cleanup` (`semantic` or `none`), `maxCost`. |
| `ComparisonHtmlOptions` | Options for `comparisonToHtml`: `context`, `fragment`, `title`. |
| `ComparisonJsonOptions` | Options for `comparisonToJson`: `spans` (include page spans, default true), `indent`. |
| `ComparisonReportOptions` | Options shared by the comparison writers: `context`, the unchanged words kept either side of a change before a stretch is cut to `…`. |
| `ComparisonMarkupOptions` | Select `side` (`source` or `destination`, default `destination`). Supply `compare` to reuse `CompareTextOptions` in the marked copy. |
| `ComparisonMarkupResult` | An independently editable marked document and the text comparison used to annotate it. |
| `ComparisonPdfOptions` | Optional report title, unchanged context length, and font bytes for the PDF writer. |
| `ComposeImagesOptions` | Required `mode` (`'horizontal'`, `'vertical'` or `'tiff'`) and optional `limits` (defaults to `LoadLimits.defaults`). |
| `ContactSheetOptions` | Optional ordered 1-based `pages` (default all), maximum `columns` (3), thumbnail `maxSize` (160 px), `margin` (8 px) and `annotations` (true). |
| `ContentItem` | A marked-content reference owned by a structure element. |
| `ConvertCategory` | A category of document changes that a standards conversion can report or preserve. |
| `Decoration` | `true` uses the font's metrics and the text's own colour; `false` is off. |
| `DigestAlgorithm` | Digest used for signing or timestamping (`sha256`, `sha384`, or `sha512`). |
| `Document` | A live PDF document. See the [cooperative method pairs](#cooperative-async-methods). |
| `Edged` | A single value, or one-per-edge [top, right, bottom, left]. |
| `EditableContent` | Editable per-stream view of a page's content (Phase 4 foundation, F1). |
| `EmbeddedFont` | A document-owned font handle from `AddFont`, `AddFontFile`, `LoadFontByName` or a loaded `FontFamily`. |
| `FieldActionsUpdate` | A field-actions update: an action to set, `null` to remove that trigger, and an absent key to leave it as it is — the same shape `SetStyle` takes. |
| `FieldBorderStyle` | How a widget's border is drawn (/BS /S). |
| `FloatingBox` | A padded/bordered/filled box of paragraphs and/or an image, floated into a Flow column by `flow.AddFloatBox`. |
| `Flow` | A flow layout container. |
| `FlowClear` | Which side's floats an element must clear before it places. |
| `FlowListNode` | A list node: a bare string leaf or a FlowListItem that may nest. |
| `Form` | The document's interactive AcroForm. `Fields` lists the terminal fields. [Remove a field](#remove-a-field) by full name or handle. |
| `GoToAction` | A GoTo action: jump to a page in this document. |
| `GoToRemoteAction` | [`gotoRemote`](#link-to-an-external-file) targets a 1-based page, string key or PDF name in another PDF. Supply `file`, `dest` and optionally `newWindow`. |
| `LaunchAction` | `launch` asks the viewer to open `file`. Omit `newWindow` to leave the choice to the viewer. |
| `GoToEmbeddedAction` | [`gotoEmbedded`](#inspect-an-embedded-pdf-destination) with ordered `target` steps, `dest`, optional external `file` and optional `newWindow`. |
| `EmbeddedTargetStep` | A `parent` hop, `attachment` by key or `annotation` by page and file attachment. Numeric selectors are 1-based. |
| `EmbeddedFileSpecification` | File paths and PDF file system for remote, launch and embedded actions. Supports `F`, `UF`, `FS`, `DOS`, `Mac`, `Unix`, `Type` and `Desc`. Other file-specification dictionaries remain opaque. |
| `EmbeddedDestinationResult` | Narrow on `status` for `'resolved'` with `document` and `destination`, or `'unresolved'` with zero-based `step` and [`reason`](#inspect-an-embedded-pdf-destination). |
| `Gradient` | Linear or radial paint for [fills](#fill-a-path-with-a-gradient) and [strokes](#draw-a-gradient-stroke). |
| `ImageInfo` | Embedded image XObject with raw data, decoding and file export. Handles from `page.Images` allow page-wide replacement and removal. |
| `InlineImageInfo` | An [inline operator](#remove-an-inline-image) with `Addr`, a normalized `Dict`, dimensions, encoded `RawData`, `Decode()` and `Remove()`. |
| `InvalidPasswordError` | Class with 1 method. |
| `HideAction` | [`hide`](#control-layer-and-annotation-visibility) accepts annotation handles and field names in `targets`. Set `hide: false` to show them. |
| `JavaScriptAction` | A JavaScript action. |
| `JpxDecodeOptions` | Set `recover: true` to [recover complete packets](#recover-a-truncated-jpeg-2000-image) from a truncated tile. Defaults to strict decoding. |
| `JpxImage` | Codestream `width`, `height` and first component source `bitDepth`. `comps` counts the interleaved 8-bit colour channels in `data`. Declared opacity adds `alpha` (one byte per pixel) and `premultiplied` (boolean). A partial result includes `recovery`. |
| `JpxRecovery` | `reason` is `truncated-header` or `truncated-body`. `completePackets` includes empty packets. `totalPackets` is the expected count for that tile. `packetOffset` counts bytes before the discarded packet across that tile's payloads, excluding tile-part headers and packed headers. |
| `Layer` | A live optional-content group handle. Set `Visible` to change default visibility or pass the handle to [`RemoveLayer`](#remove-a-layer-and-its-content) to delete it. |
| `LayerConfig` | A viewing configuration (/D or a /Configs entry). |
| `LoadLimits` | An immutable resource policy for opening untrusted files: `LoadLimits.defaults`, `LoadLimits.unlimited()`, `.with(patch)`. |
| `MdAlign` | GFM table alignment, from the `:` markers on the delimiter row. |
| `MdBlock` | A block-level node in the Markdown syntax tree. |
| `MdInline` | An inline node in the Markdown syntax tree. |
| `MdNode` | A block-level or inline Markdown syntax-tree node. |
| `OpenAction` | [Opening destination or action](#set-document-open-behaviour-and-document-level-javascript). Narrow on `kind` to read `dest` (`'dest'`) or `action` (`'action'`). |
| `OptionalContent` | [Manage layers](#manage-optional-content-layers) through `doc.OptionalContent`, including configurations, visibility and removal. |
| `Padding` | Inner cell padding: one value for every side, or an object naming the sides that differ. |
| `Page` | A single PDF page: a live, mutable handle over its real page dict. |
| `PageFormat` | A page size in points (1/72"). |
| `PageGapOptions` | Optional `body: [left, bottom, right, top]` in unrotated PDF coordinates for [gap analysis](#preview-and-close-gaps-on-a-page). Defaults to full width and the middle 80% of CropBox height. |
| `PagePairReport` | Original 1-based `firstPage` and `secondPage` with either a signed vertical translation `shiftY` or a `skipped` reason. |
| `PagePairSkipReason` | [Why the pair stayed intact](#compact-two-adjacent-pages), including fit, layout, annotations and destinations. |
| `ColumnStackReport` | 1-based `page` and left-to-right `columns` with line counts and translations (`lines`, `dx`, `dy`). A skipped page has an empty column list and a `skipped` reason. |
| `ColumnStackSkipReason` | Reason [column stacking](#stack-columns-on-a-page) was declined, such as `ambiguous-columns`, `insufficient-space`, `annotations` or `destination`. |
| `PageGapMove` | Block bounds `from` and `to`, original `gapBefore`, amount `removed` at this gap and cumulative upward `shift`. |
| `PageGapReport` | 1-based `page`, optional `normalGap`, proposed or applied `moves` and a `skipped` array with a `reason` and optional `bounds` per entry. |
| `PageGapSkipReason` | [Reason for exclusion](#preview-and-close-gaps-on-a-page). A `fixed-content` entry can coexist with moves. A `fixed-obstacle` blocks the edit. |
| `PageGraphics` | A page-bound `VectorGraphics` builder. [Mark content or decoration](#tag-drawings-and-mark-decoration) before calling `apply()` once to append the drawing. |
| `PageRenderingComparison` | One rendering pair with `oldPage`/`newPage`, grid `width`/`height`, `changedPixels`, unmasked `totalPixels`, measured `ratio`, `withinAllowance`, `regions` in page space and the optional PNG `image`. |
| `PageTextComparison` | One page pair of a `pages`-mode comparison: `oldPage`/`newPage` (undefined where only one document has the page), `changes`, `stats`, `minimal`. |
| `PathSegment` | Class with 8 properties. |
| `PdfALevel` | PDF/A targets `'1a'`, `'1b'`, `'2a'`, `'2b'`, `'2u'`, `'3a'`, `'3b'`, `'3u'` and [part 4](#validate-and-convert-pdfa-4) (`'4'`, `'4e'`, `'4f'`). |
| `NamedAction` | [`named`](#choose-an-activation-action) records a viewer command such as `NextPage` in `name`. |
| `PdfAction` | A typed action for links, buttons, field triggers, bookmarks or the document open action. |
| `PdfParseError` | Class with 1 method. |
| `PdfUaPart` | Which part of ISO 14289 to validate or convert against: `1` or `2`. |
| `PdfXLevel` | PDF/X target. `'1a:2001'` and `'3:2002'` select historic editions. `'1a'` and `'3'` write the 2003 editions. `'4'` and `'4p'` select PDF/X-4 and PDF/X-4p. |
| `PubSecRecipient` | Recipient credential for a certificate-encrypted PDF. Accepts a PKCS#12 bundle or a certificate with a local private key or external key transport. |
| `QrEcc` | QR error-correction level (`L`, `M`, `Q`, or `H`). |
| `RenderingCompareOptions` | Ordered `pagePairs` of `{ oldPage, newPage }` (default pairs by position), shared page-space `ignoreRegions`, per-pair `allowedRatio` (0..1, default 0), `dpi` (default 72), `tolerance` (per channel, 0..255, default 0), `mergeDistance` (points, default 6), `image`, `annotations`. |
| `RenderingComparison` | Selected `pages`, unmasked totals `changedPixels`/`totalPixels`/`ratio`, the configured `allowedRatio`, `withinAllowance` across all pairs, and exact `identical`. |
| `PageScanInspection` | Physical `page` number, rendered `width` and `height` in pixels, and `inkBounds` in PDF coordinates or `null` for a blank candidate. |
| `ScanInspection` | Ordered `pages`, 1-based `blankPages` and pixel-identical `duplicateGroups` in first-occurrence order. |
| `ScanInspectionOptions` | [Scan settings](#inspect-scanned-pages) default to `dpi: 72`, `annotations: true` and `inkTolerance: 8`. Tolerance affects ink detection only. |
| `ScanCleanupOptions` | `pages`, `dropDuplicates`, `cropMargin`, `dpi`, `inkTolerance` and an optional [grid](#extract-a-spread-or-grid). Cleanup includes visible appearances. |
| `ScanCleanupPage` | Preview entry with `sourcePage`, `box` in source PDF coordinates and, for cells, displayed `row` and `column`. All indices start at 1. |
| `PageSliceCut` | One entry per selected 1-based `page`. Supply cumulative [cut positions](#slice-pages-at-unequal-heights) in `heights`, strictly increasing down from the displayed CropBox top. |
| `PageSlice` | A 1-based `sourcePage` and `box` in original PDF coordinates. Cut bands have a 1-based `slice` in displayed order. Whole pages omit it. |
| `RGB` | An RGB colour in a structure attribute (`/BackgroundColor`, `/Color`, …): three components in 0..1. |
| `Rect` | A page-space rectangle [x0,y0,x1,y1] (corners in any order). |
| `ResetAction` | A ResetForm action: clear the named fields, or every field. |
| `ResourceLimitError` | A document exceeded a `LoadLimits` bound; `limit`, `allowed` and `reached` say which and by how much. Not a `PdfParseError`. |
| `RevocationFetcher` | Receives the certificate and matched issuer in DER. Return OCSP or CRL bytes, or `undefined`, directly or through a promise. [Merged mode](#combine-revocation-evidence) can call it even when local evidence exists. |
| `RevocationDiscoveryOptions` | Exact allowed origins, transport, cancellation signal, and discovery limits. |
| `RevocationEvidence` | One OCSP or CRL input or discovery attempt with its source and status. [Merged evidence](#combine-revocation-evidence) can also include `sha256`, `alsoFrom` and `accepted`. |
| `RevocationStatus` | [Evidence result](#evaluate-revocation-evidence) for one certificate. Values are `good`, `revoked`, `unknown` and `unchecked`. |
| `RevocationTransport` | Caller adapter that enforces destination policy and streams an OCSP or CRL response. |
| `RevocationTransportRequest` | Authorized URL, method, headers, optional DER request, redirect policy, signal, and decoded response cap. |
| `RevocationTransportResponse` | HTTP status, effective URL, redirect flag, and streamed decoded body. |
| `RowBuilder` | One row: an ordered list of cells plus an optional row-level style. |
| `SaveCalculationOptions` | [Calculate before saving](#recalculate-form-fields-on-save) with `FormScriptOptions` and an optional synchronous `onReport(report: RecalculateReport)` callback. |
| `SaveOptions` | Options for `Save`, `SaveAsync` and `WriteTo`. Choose an [incremental append](#save-an-incremental-revision) or a [standalone rewrite](#choose-a-standalone-rewrite) with optional [`balancePageTree`](#balance-the-page-tree-on-save). Set `recalculate?: boolean \| SaveCalculationOptions` to [update form fields](#recalculate-form-fields-on-save). |
| `Severity` | Severity of a validation finding (`error` or `warning`). |
| `SideBySideOptions` | Options for `Document.CompareSideBySide`: `compare` (the `CompareTextOptions`), `gap`, `marks` (`annotations` or `content`), `deleteColor`, `insertColor`, `tagged` (carry both documents' structure and tag the marks). |
| `SideBySideResult` | The result of `Document.CompareSideBySide`: the new side-by-side `document` and the `comparison` its marks came from. |
| `Signer` | Any accepted signer: a credential source, or a pre-resolved CmsSigner (certificate DER + `KeyObject`) for callers that already hold a key. |
| `StdFont` | Name of a PDF Standard-14 font, including `Symbol` and `ZapfDingbats`. |
| `StreamFilterName` | `ASCII85Decode`, `ASCIIHexDecode`, `LZWDecode`, `RunLengthDecode` or [`BrotliDecode`](#save-streams-with-brotli) for a full save. |
| `StructElement` | Live handle to a `/StructElem` dictionary. `Page` follows `/Pg` here and on ancestors. A [tagged table](#export-a-tagged-table-to-html) can have page references only on its cells. |
| `StructContainer` | Anything that can hold structure elements: an element, or the tree root. |
| `StructRemoveResult` | What removing a structure element released: elements, marked-content slots, annotations, and what could not be reached. |
| `StructRetagResult` | What a structure-type change reached: the marked-content tags it rewrote, and those it could not address. |
| `StructTreeRoot` | The document's logical structure tree: a live handle over /StructTreeRoot. |
| `SetOCGStateAction` | [`setOCGState`](#control-layer-and-annotation-visibility) records ordered `on`, `off` or `toggle` steps in `state`. Each step takes layers from this document. `preserveRB` defaults to true. |
| `SubmitAction` | A SubmitForm action: send the form's field values to `url`. |
| `Table` | Reconstructed rows and cells with quads, text, HTML and Markdown export. Single-page tables from `page.GetTables()` support `Remove()` and `Replace(builder)`. Tagged tables update the structure tree. Untagged tables retain their detected angle. |
| `TableBuilder` | Ordered rows over shared defaults. `setRepeatingRowsCount(n)` controls reprinting and [column header inference](#tagged-tables). |
| `Template` | A [reusable drawing](#place-a-reusable-template) with `width`, `height` and a drawing `page` available until first placement. |
| `TextChange` | One run of a text comparison: `op` (`equal`, `delete`, `insert`), `oldText`/`newText`, and `old`/`new` `TextSpan`s placing it on each document's pages. |
| `TextComparison` | The result of `Document.CompareText`: its `granularity`, every run in reading order, `stats`, `minimal`, and `pages` in page-by-page mode. |
| `TextComparisonStats` | Token totals of a comparison: `equal`, `deleted`, `inserted`, `changes` (change regions), `oldTokens`, `newTokens`, `similarity` (0..1). |
| `TextFont` | Font on a `GlyphEvent`. `wmode` is 0 for horizontal or 1 for vertical text. `codeWidth` gives the narrowest code size. Use the event’s `byteLen` for the actual length. |
| `TextSpan` | Where a compared run lies on one page: 1-based `page`, its `text`, and one page-space quad per line, as `Search` reports the same text. |
| `TilingPattern` | A [pattern handle](#fill-and-stroke-with-tiling-patterns) with `paintType` 1 (coloured) or 2 (uncoloured). |
| `TimestampProvider` | A timestamp provider: given a DER `TimeStampReq`, return either the bare `TimeStampToken` (a CMS ContentInfo) or a full `TimeStampResp`. |
| `UnsupportedFeatureError` | Class with 1 method. |
| `UriAction` | A URI action: open an external URL. |
| `ValidationReport` | Read `Issues`, `Errors` and `Warnings`. `Passed` is true when there are no errors. See [PDF/A-4 checks](#validate-and-convert-pdfa-4). |
| `VectorGraphics` | Buffered vector operations shared by pages and pattern tiles. A tile callback finishes when it returns. Only page builders expose `apply()`. |
| `XmpUpdate` | A partial XMP update: each known field may be set, or `null` to delete. |
| `AddBarcodeOptions` | Render mode, color, quiet zone, label text, layer and [symbol marking](#tag-drawings-and-mark-decoration). The optional label is unmarked. |
| `makeCode128(data)` | A Code 128 model with automatic A/B/C code-set selection and the modulo-103 check |
| `makeCode39(data)` | A basic Code 39 model with start and stop bars and no optional check character |
| `makeEan13(digits)` | An EAN-13 model: 12 digits (check computed) or 13 (check validated) |
| `makeEan8(digits)` | An EAN-8 model: 7 digits (check computed) or 8 (check validated) |
| `makeUpcA(digits)` | A UPC-A model: 11 digits (check computed) or 12 (check validated) |
| `makeQr(data, opts?)` | A QR model: `ecc` defaults to `'M'`, and the smallest fitting version is chosen unless `version` forces one |
| `makePdf417(data, opts?)` | A PDF417 model: text, byte and numeric compaction, `ecLevel` 0..8 (default per ISO/IEC 15438 Annex E) and `columns` 1..30 (default about 3:1 wide); rows are three modules tall |
| `makeDataMatrix(data, opts?)` | A Data Matrix ECC 200 model: ASCII or Base256 encodation in the smallest `shape` (`'square'`, `'rectangle'` or `'any'`) that holds the data |
| `AddImageOptions` | `format`, zero-based TIFF `page`, `opacity`, `layer`, structure `tag` and `stampId` for [image insertion](#insert-images). |
| `AddImagePagesOptions` | Select zero-based `frames`, a format override, `dpi` (positive number or `'metadata'`), `honorExifOrientation`, `webpExecutable` and operation controls. See [scan import](#import-scans-at-their-recorded-size). |
| `AddImagePagesResult` | `pages` holds newly appended pages in source order. `skipped` holds `SkippedFrame` records for local decode failures. |
| `AddLayerOptions` | Options for AddLayer. |
| `AddSVGOptions` | Control import with `fit`, `font`, [`filterScale`](#size-filtered-svg-artwork) and `resolveImage`. For direct placement use [`tag`, `alt` or `artifact`](#tag-drawings-and-mark-decoration). |
| `AddSVGResult` | [Import report](#reuse-an-svg-on-several-pages) with sorted, distinct element names in `skipped` and `rasterized`. Check for `'filter'` before scaling a template. |
| `AddTableOptions` | Required `width`, optional padding, pagination, margins and `onUndrawable`. [`tagged`](#tagged-tables) defaults to false. `structParent` requires tagging and an indirect element from the same document. |
| `AddTableResult` | Drawn `pages`, final `endY`, optional `remainder` for manual pagination and `struct` when tagged rows were drawn. Pass `struct` back as [`structParent`](#tagged-tables) to continue the table. |
| `AutoTagOptions` | [Infer reading order](#infer-and-review-reading-order) with optional `lang`, `title`, `alt`, `headingStrategy`, `headingThresholds` and `watermark`. `lists`, `tables` and `stitch` default to true. `force` and `furniture` default to false. |
| `AutoTagReport` | Counts for this pass in `headings`, `paragraphs`, `lists` (including nested lists), `figures`, `artifacts`, `tables` (logical tables), `tocs` (contents lists), `notes`, `formulas` and `annotations` (newly tagged). |
| `BackgroundStyle` | A fill painted behind the glyphs. |
| `BarcodeFieldInit` | Options for Form.AddBarcodeField / Page.AddBarcodeField: `symbology`, `ecLevel`/`columns` (PDF417), `ecc` (QR), `encoding` (`tab`, `json`, `value`), `fields`, `fieldNames`, `compress`, `value`. |
| `BarcodeRefreshReport` | What `Form.RefreshBarcodes` did: `updated` field names, and `notRecomputed` entries naming a field, a `reason` and, for `unprobed-value`, the carried field it stopped at. |
| `BarcodeSkipReason` | Why a barcode was left as it was: `'xml-encoding'`, `'unrecognised-script'`, `'locked'`, `'unprobed-value'` or `'too-large'`. |
| `BatesOptions` | Options for AddBatesNumbering. |
| `BookletOptions` | Options for Booklet. |
| `BorderEdges` | The four edge flags, resolved from a BorderSides. |
| `BorderInfo` | A cell/table border: stroke width (pt), RGB colour (0..1), optional dash, and which edges to paint. |
| `BoxGradient` | A box-relative gradient for a FloatingBox background: `linear` with a CSS `angle` (180, top to bottom, by default), or `radial` with `shape`, a CSS size keyword and `at`, over `GradientStop`s. |
| `CadesAttributes` | Optional CAdES signed attributes for a PAdES signature. |
| `CellOptions` | Per-cell style, [`colSpan` and `rowSpan`](#span-table-rows-and-columns) (default 1), `header` and inline `atomics`. Footnotes and endnotes in cell runs require `flow.AddTable`. |
| `CellTextOptions` | [Text and visual styles](#style-rows-and-cells) resolve from the cell, then the row, then the table defaults. |
| `CertInfo` | Summary of the signer's X.509 certificate. |
| `CertificateRevocation` | [One path row](#evaluate-revocation-evidence) with DER `certificate`, optional matched `issuer`, evaluation time `at`, `status` and ordered `evidence`. |
| `ChainOptions` | Trust anchors and evaluation time for certificate path validation. |
| `ChainResult` | Certificate path validation status, path, and optional failure reason. |
| `Change` | One object that changed in a revision added after a signature. |
| `CheckboxInit` | Options for Form.AddCheckbox / Page.AddCheckbox. |
| `ChoiceInit` | Options common to both choice field types. |
| `CmsRevocationMaterial` | One [unverified CMS input](#inspect-revocation-material-inside-cms) for `checkRevocation`. Contains `source` and either `crl` or `ocsp` DER bytes. |
| `CmykTransform` | Function `(r, g, b) => [c, m, y, k]` with normalized channels. Used only when converting to CMYK. |
| `iccCmykTransform(profile, opts?)` | Build a [CMYK transform](#use-an-icc-destination-profile-for-cmyk) from ICC v2 CMYK profile bytes with a Lab connection space. Supply the returned function as `transform`. |
| `CollectionFieldDef` | A portfolio field's key, display name, type, order, visibility, and editability. |
| `CollectionSettings` | Portfolio field definitions, view, sort order, and initially selected file. |
| `ColorConvertOptions` | JPEG re-encoding `quality` (1–100, default 90) and operation controls. |
| `ColorConvertReport` | [Conversion counts and image routes](#interpret-the-colour-conversion-report), `skipped`, `lossy`, `bytesDelta`, `spotSpaces` and optional `cmykTransform`. |
| `ColoredTilingPattern` | A tiling pattern that carries its own colours. |
| `ColorImageResult` | Converted XObject number `objNum`, source space `from`, `route` and signed `bytesDelta`. |
| `ColorSkipped` | `what`, `reason` and optional `objNum`. For an inline image, the pair `objNum` and zero-based `opIndex` identifies the `BI` inside its containing stream. |
| `CloneFieldInit` | New full `name`, `page`, `rect`, optional coordinate `space` and optional source `widget`. |
| `ComboBoxInit` | Options for Form.AddComboBox / Page.AddComboBox. |
| `ContentAddr` | Address of an operator within a page's content. |
| `ContentOp` | A content-stream operator and its operands, with the dictionary and bytes for inline images. |
| `ContentVisitor` | Optional callbacks for glyphs, images, paths, artifacts, and marked content encountered during a content walk. |
| `ConvertColorsOptions` | Extends `ColorConvertOptions` with required `to`, [CMYK-only `transform`](#use-an-icc-destination-profile-for-cmyk) and `preserveSpotColors` (default false). |
| `ConvertOptions` | [PDF/A conversion](#validate-and-convert-pdfa-4) options, including output-intent `iccProfile`, preserved categories, [PDF/A-1 `flattenTransparency`](#flatten-transparency-for-pdfa-1) and `embedFonts`. Set `embedFonts: true` to embed compatible faces from registered folders. The pass supplies missing PDF/A-1 subset CIDSets when it can verify usage and omits optional CIDSets for PDF/A-2 and PDF/A-3. `preserve: ['fontEmbedding']` skips the pass and bundled substitutes. |
| `Crl` | Parsed certificate revocation list with issuer, validity times, revoked entries, and signature data. |
| `CrlEntry` | Serial number and revocation time of a certificate listed in a CRL. |
| `DataMatrixOptions` | What `makeDataMatrix` takes: `{ shape }`, `'square'` by default. |
| `DecorationOptions` | The decoration options shared by every text-authoring options type. |
| `DecorationStyle` | A rule drawn beneath (underline) or through (strikethrough) the text. |
| `DocumentFont` | One font of `doc.Fonts`: `name`, `subsetTag`, `subtype`, `descendantSubtype`, `embedded`, `program`, `encoding`, `customEncoding`, `declaredOn` and `usedOn` pages, and the live `dict`. |
| `DocumentJavaScript` | One named script with string fields `name` and `script`. Independent of `OpenAction`. |
| `DocumentTimestampReport` | RFC 3161 time, imprint, TSA signature, byte coverage, and structural findings for a document timestamp. |
| `DrPruneResult` | Removed AcroForm resource keys, bytes saved, and the reason if the pass was skipped. |
| `DssEntry` | Per-signature validation data to embed under one `/VRI` entry. |
| `ElemOpts` | Options for creating a structure element. |
| `EmbedFontSkip` | A non-embedded font `doc.EmbedFonts` left as it was: `name`, `object` (or, for a font dict written directly in a resource dictionary, the `pages` that declare it), `reason`, and for a glyph or width disagreement a `detail` naming the code or CID. |
| `EmbedFontSkipReason` | Why `doc.EmbedFonts` left a font alone: `'no-face'`, `'license'`, or a `SimpleEmbedDecline`. |
| `EmbedFontsOptions` | What `doc.EmbedFonts` takes: `{ subset, bundledStandard14 }`. |
| `EmbedFontsReport` | What `doc.EmbedFonts` did: `embedded` and `skipped`. |
| `EmbeddedFontRecord` | A font `doc.EmbedFonts` embedded: `name`, `object` (or `pages` for a direct font dict), `source` (`'registered'` or `'bundled'`), the face's `postScriptName`, and a registered face's `path` and `faceIndex`. |
| `ExportFormDataOptions` | FDF/XFDF export options include `includeEmpty`, [`respectNoExport`](#exclude-fields-from-form-data-exports), `file` and `annotations`. |
| `ExportJsonOptions` | `includeEmpty`, `respectNoExport`, `file` and `indent` for JSON. |
| `ExportXmlOptions` | `includeEmpty` and `respectNoExport` for XML. |
| `ExternalSigner` | Sign via an external callback (HSM/KMS/smartcard) — the key never leaves the device. |
| `ExtractPagesOptions` | Set `preserveStructure` to false to omit source structure tags from extracted pages. |
| `DocumentSegment` | A new editable `document` and its 1-based physical `sourcePages` in output order. |
| `SplitByOptions` | Choose [section starts or separators](#split-documents-into-segments) with `by: 'bookmarks'` and optional `depth`, `by: 'text'` and `match`, or `by: 'blank'` with scan settings and optional `keepSeparators`. |
| `PageArchiveOptions` | Choose editable PDF, split or raster output and set selection and archive limits. Render archives accept `image.backend`. |
| `PageArchiveReadOptions` | ZIP load limits for page archive verification. |
| `PageArchiveManifest` | Version 1 manifest with ordered page archive entries. |
| `PageArchiveEntry` | A member's path, format, source pages, size and digest. |
| `PageArchive` | Verified manifest and member bytes keyed by path in manifest order. |
| `FieldActions` | [Additional field actions](#set-field-actions) (`/AA`) keyed by `keystroke`, `format`, `validate` and `calculate`. Each trigger carries a `PdfAction`. |
| `FieldAppearanceOptions` | [`valign`](#align-field-text-vertically) selects `'top'`, `'center'` or `'bottom'`. `format: true` draws formatted values without changing `/V`. Accepts `FormScriptOptions` for custom formats. |
| `FieldInit` | Common creation options, including `exportable` to set field export eligibility. |
| `FieldLock` | The fields a signature in a field freezes (`/Lock`): `{ action: 'all' }` or `{ action: 'include' \| 'exclude', fields }`, plus an optional `permissions` level (`/Lock /P`, PDF 2.0) an approval signature imposes on the whole document. |
| `FieldStyle` | WidgetStyle plus the /DA text half. |
| `FindWatermarksOptions` | Options for `doc.FindWatermarks`: `pages`, `minPages` (default half the pages in scope, at least 2), `tolerance` in points (default 2). |
| `FloatBoxBackgroundImage` | A FloatingBox background image: the bytes, an optional `format`, and `fit` — `stretch` (default), `cover`, `contain`, `tile` or `none`. |
| `FloatBoxCorner` | One corner radius in points: a number, or `[rx, ry]` for an elliptical corner. |
| `FloatBoxImageOptions` | Options for AddImage. |
| `FloatBoxOptions` | Options for NewFloatingBox. |
| `FloatBoxRadius` | A FloatingBox's corner radii: one `FloatBoxCorner` for all four, or `{ topLeft, topRight, bottomRight, bottomLeft }`. |
| `FlowCodeOptions` | Options for codeBlock / `Flow.AddCodeBlock`. |
| `FlowElement` | A unit of flow content. |
| `FlowEndnoteOptions` | Endnote look (`FlowOptions.endnotes`): the `FlowNoteOptions` fields plus `newPage`. |
| `FlowHeadingOptions` | Options for AddHeading. |
| `FlowImageOptions` | Options for AddImage. |
| `FlowListItem` | One nested-list item. |
| `FlowListOptions` | Options for AddList. |
| `FlowNote` | A footnote or endnote: `content` (text, runs, or flow elements) and an optional explicit `mark`. |
| `FlowNoteOptions` | Footnote look (`FlowOptions.footnotes`): `format`, `start`, `markScale`, `fontSize`, `separator`, `spacing`, `restart` (`'page'` restarts footnotes on every page), `links` (mark ↔ note GoTo links, default true). |
| `FlowOptions` | Options for NewFlow, including `footnotes` and `endnotes`. |
| `FlowParagraphOptions` | Typographic options for AddParagraph (a subset of the text-block options; flow content is always laid top-down, so `valign` is not offered). |
| `FlowQuoteBar` | The bar drawn down a quote's gutter. |
| `FlowQuoteOptions` | Options for quote / `Flow.AddQuote`. |
| `MarkFormat` | How note marks are numbered: `'arabic'`, `'roman'`, `'Roman'`, `'alpha'`, `'Alpha'` or `'symbols'`. |
| `FlowTextRun` | A `TextRun` that may cite a `footnote` or an `endnote` (Flow paragraphs, headings and list items only). |
| `FlowRuleOptions` | Options for rule / `Flow.AddRule`. |
| `FlowTableOptions` | Options for table / `Flow.AddTable`. |
| `FlattenLayersReport` | What `FlattenLayers` deleted, unwrapped and left alone. |
| `FlattenTransparencyOptions` | Page selection, raster DPI, text retention and operation controls for `doc.FlattenTransparency(options?)`. |
| `FlattenTransparencyReport` | Affected page numbers and a reason for each skipped page. |
| `FontFamily` | [Loaded family](#load-a-font-family-for-markdown) with a required `regular` handle and optional `bold`, `italic` and `boldItalic`. |
| `FontMatch` | Indexed `family`, `subfamily`, `weight`, `italic`, `path` and zero-based `faceIndex`. `exact` checks the requested weight and slant. |
| `FontOptimization` | Font name, retained and dropped glyph counts, and bytes saved by subsetting. |
| `FontProgramKind` | The [embedded format](#inspect-legacy-fonts-and-calculator-functions) can be `Type1` (`/FontFile`), `TrueType`, `Type1C`, `CIDFontType0C`, `OpenType` or `Type3` (`/CharProcs`). |
| `FontSubstitutionHandler` | What `doc.SetFontSubstitutionHandler` takes: `(request) => string \| Uint8Array \| undefined` — a face name, font bytes, or nothing. |
| `FontShaper` | Synchronous per-font callback. Return positioned glyphs in visual order or `undefined` to use built-in shaping for this run. |
| `FontShapingRequest` | Logical run text, resolved direction, script, language, feature overrides and units per em. |
| `FontShapingGlyph` | A glyph ID, source code-point cluster offset, horizontal advance, and x/y position offsets in font design units. |
| `FontSubstitutionRequest` | What a substitution handler is asked: `name` (the font's `/BaseFont`, subset tag removed), `bold`, `italic`, and `characters`, a sample of up to 256 code points it needs. |
| `FontSubstitutionRule` | One rule of `doc.AddFontSubstitution`: `{ original, substitute }`. |
| `FormData` | Field values and optional source identifiers, annotations, and format-specific import details. |
| `FormDataField` | One field's data, format-neutral. |
| `FillFormOptions` | [Choose output](#fill-a-pdf-template-from-records) with `output?: 'separate' \| 'combined'` and retain selected terminal fields with `keepFields?: readonly string[]`. All fields flatten by default. |
| `FormRecord` | [One input row](#fill-a-pdf-template-from-records) keyed by full field name. Values can be strings, finite numbers, booleans, readonly string arrays, `null` to clear or `undefined` to keep the original. |
| `FormScriptOptions` | Set [`customScripts: true`](#enable-custom-calculations-and-formats) per call. Lower the shared work and nesting limits with `maxOperations` (100,000) and `maxDepth` (64). |
| `FieldInventory` | Version 1 AcroForm template containing detached terminal fields in tree order. |
| `AnswerSchema` | Draft 2020-12 schema for an object of editable AcroForm answers. |
| `FieldInventoryEntry` | One field's local and full names, effective flags, and settings by field type. |
| `G4EncodeOptions` | Set `eofb` to false to omit the Group 4 end-of-facsimile-block code. The default includes it. |
| `GradientStop` | An `offset`, RGB `color` and optional `opacity` (defaults to 1). Use values from 0 to 1. |
| `HeaderFooterBand` | One band of a header/footer: up to three independently-positioned cells. |
| `HeaderFooterOptions` | Options for AddHeaderFooter. |
| `HeadingLevelFormat` | One heading level's label for `headingNumbering`: a `text` template whose `%n` is level n's counter (`'%1.%2.'`, `'Chapter %1'`), its `format` and its `start`. |
| `HeadingNumbering` | `FlowOptions.headingNumbering`: up to six `HeadingLevelFormat`s, level 1 first. |
| `ExportBundle` | In-memory file bytes by relative path, with ordered HTML or SVG entry points. |
| `HtmlBundleOptions` | [HTML export](#export-selected-pages-and-assets) with `pages`, `split`, `outlineNav` and `patchDpi`. Each entry point is a complete document. `fragment` is unavailable. |
| `SvgBundleOptions` | `SvgOptions` plus one-based `pages` and positive finite `patchDpi` (default 144) for [function and mesh patches](#choose-an-output-for-shaded-artwork). |
| `HtmlOptions` | [Semantic or fixed HTML](#export-pdf-to-html) with `title`, `fragment` and operation controls. Semantic mode includes [plot crops](#keep-plots-in-editable-exports). Fixed mode also uses `box`, `annotations`, `fonts`, `backdrop`, `backdropScale` and `forms`. |
| `HttpTimestampOptions` | Options for `httpTimestampProvider`: extra `headers`, `timeoutMs`, `maxResponseBytes`. |
| `ImageEvent` | One draw with `addr`, `quad`, `ctm` and `kind`. Optional `mcid` and `stream` identify [marked images](#keep-figures-and-descriptions-together-in-html) on the page. Inline images have no stream. `artifact` and `artifactScope` describe enclosing artifact markup. |
| `ImageOptimization` | An optimized image's identity, dimensions before and after processing, and bytes saved. |
| `ImportOptions` | Options for the four import methods. |
| `ImportReport` | Imported and skipped fields and annotations, with source file and document identifiers when present. |
| `InsertPagesOptions` | Set `preserveStructure` to false to omit source structure tags when copying pages into a document. |
| `KeyUsageName` | An RFC 5280 key usage, in the bit order a `/KeyUsage` seed-value string follows. |
| `LayerState` | One layer's resolved state, as LayerConfig.ResolveForEvent reports it. |
| `LayerUsage` | A group's /Usage dictionary, as a typed view: what it says about viewing, printing, exporting, zoom, language and who the content is for. |
| `LayoutAttributes` | Tagged PDF layout attributes for placement, writing mode, borders, text, alignment, and columns. |
| `LimitField` | One `LoadLimits` field name. |
| `LinearBarcode` | 1D barcode geometry: alternating bar/space run widths in unit modules. |
| `LinearGradient` | An axial (linear) gradient: a colour ramp along the axis from (x1, y1) to (x2, y2), in the **default** user space of the content stream it paints into — see the /Matrix note on PageGraphics.setFillGradient. |
| `LinearizationCheck` | Whether the byte offsets and hints support the file's linearized layout, with any errors found. |
| `ListAttributes` | Tagged-list numbering style (`listNumbering`), including bullets, decimal, alphabetic, and Roman labels. |
| `ListBoxInit` | Options for Form.AddListBox / Page.AddListBox. |
| `LoadFontOptions` | `weight` (default 400), `italic` (default false) and optional `shape` for loading. Name matching ignores `faceIndex`. To choose an index directly, use `AddFont` or `AddFontFile`. |
| `LoadLimitPatch` | A partial policy for `LoadLimits.with`: `undefined` leaves a field, `null` disables it. |
| `LoadLimitValues` | The nineteen `LoadLimits` fields, each a positive integer or `null`. |
| `MatrixBarcode` | 2D barcode geometry: a matrix of dark/light modules, row-major, with optional `width`, `height`, `rowHeight` and `quiet` for non-square symbols. |
| `MdBlockQuote` | A block quote with child Markdown blocks. |
| `MdCode` | An inline code span with its literal text. |
| `MdCodeBlock` | `info` is the raw info string of a fenced block, entity-decoded and backslash-unescaped but not split on whitespace; '' for an indented block. |
| `MdDocument` | Root of the parsed tree. `children` holds blocks and optional `footnotes` holds cited definitions in index order. |
| `MdEmph` | An emphasis span with child inline nodes. |
| `MdFootnoteDefinition` | A GFM footnote definition: `label`, `index` (its number), `references` (how many citations) and its block `children`. Found on `MdDocument.footnotes`, never among the tree's blocks. |
| `MdFootnoteReference` | A GFM footnote citation, `[^label]`: the definition's `label`, its `index`, and `occurrence` (1 for the first citation of that definition, 2, 3…). |
| `MdHardBreak` | Markdown inline node for an explicit line break (`type: 'linebreak'`). |
| `MdHeading` | Level 1..6, identical for the ATX (`# x`) and setext (`x\n=`) spellings. |
| `MdHtmlBlock` | Raw HTML, verbatim. |
| `MdHtmlInline` | An inline HTML node with its literal markup. |
| `MdImage` | A Markdown image with destination, optional title, and inline description. |
| `MdItem` | A list item's child blocks and optional task checkbox state. |
| `MdLink` | Inline and reference links share `destination`, `title` and inline `children`. Destinations are stored without URL encoding. |
| `MdList` | `tight` decides whether an item's paragraphs render as paragraphs (loose) or as bare content (tight). |
| `MdParagraph` | A paragraph with child inline nodes. |
| `MdSoftBreak` | Markdown inline node for an ordinary line ending within a paragraph (`type: 'softbreak'`). |
| `MdStrikethrough` | GFM strikethrough. |
| `MdStrong` | A strong emphasis span with child inline nodes. |
| `MdTable` | `align` carries one entry per column, null where the delimiter row gave none — which is not the same as 'left', since a renderer may have its own default. |
| `MdTableCell` | Holds inlines, like a paragraph does. |
| `MdTableRow` | A Markdown table row with its children and header flag. |
| `MdText` | A plain-text Markdown inline node. |
| `MdThematicBreak` | Markdown block node for a horizontal rule (`type: 'thematic_break'`). |
| `Metadata` | Document information fields, including dates and custom entries. |
| `MetadataField` | One of the eight fields `/Info` and XMP share: `'title' \| 'author' \| 'subject' \| 'keywords' \| 'creator' \| 'producer' \| 'creationDate' \| 'modDate'`. |
| `MetadataSyncReport` | What `SyncMetadata` did: `changed` (fields written or deleted on the target) and `skipped` (source dates that did not read), both in field order. |
| `MetadataUpdate` | Partial document information update. Use `null` to delete a field. |
| `NUpOptions` | Sheet size, margin, gutter and fill order. [`drawBorder`](#frame-pages-on-a-proof-sheet) accepts a boolean or an object with optional `width` (points) and `color` (RGB). |
| `ObjStmDamage` | One damaged object stream. `container` is its object number, `recovered` and `lost` list identifiable members, and `detail` describes decoding or header damage. |
| `OcspResponse` | Parsed OCSP status, production time, certificate responses, and signature material. |
| `OcspSingleResponse` | Reported status and update times for one certificate, with its OCSP certificate identifier. |
| `OoxmlPart` | One part of an OPC package. |
| `OoxmlRelationship` | One entry of a `.rels` file. |
| `OpenOptions` | Supply a user or owner `password` for standard encryption or a `recipient` for PubSec. Optional `limits` takes a `LoadLimits` instance. Read the [authenticated role](#open-encrypted-pdfs) on the returned document. |
| `OpenAsyncOptions` | Accepts the usual open options and also a certificate with [`keyTransportAsync`](#open-a-pubsec-pdf-with-an-external-key). |
| `OptimizeImageOptions` | Target for the lossy image pass. |
| `OperationControlOptions` | Optional `signal` and synchronous `onProgress` captured at entry. See [cancellation and retries](#cancel-operations-and-report-progress). |
| `OperationProgress` | [Snapshot](#read-a-progress-snapshot) with `operation`, `completed` and optional `phase`, `total` and one-based `pageNumber`. |
| `OptimizeOptions` | Four default lossless passes plus opt-in [`jbig2`](#compress-bilevel-scans-with-jbig2), lossy `images` and `unembedStandard14`. |
| `OptimizeReport` | Per-concern savings and skips, including lossless `jbig2` results and the JPEG pass's `lossy` flag. |
| `OverlayOptions` | Target pages, placement, opacity, rotation, and whether to draw beneath the existing page. |
| `PageLabel` | A logical page-label range in the /Root /PageLabels number tree. |
| `PagePath` | Snapshot of a drawn or clipping path with geometry, paint state, and its `Addr` operator span. |
| `EditablePagePath` | A `PagePath` returned by `GetPaths()` that can edit its source draw with `Remove()`, `Recolor(options)`, and `Transform(matrix)`. |
| `EditableParagraph` | An extracted paragraph with `Align(alignment)` for positioning its lines inside the original bounds. |
| `EditableTextFragment` | A positioned fragment with `ReplaceText(text)`, `Restyle(style)`, and `MoveBy(dx, dy)` for its source occurrence. |
| `PagePathAddr` | Inclusive path construction-to-paint span and enclosing Form draw addresses. |
| `PathRecolorOptions` | Fill and/or stroke as DeviceRGB components from 0 to 1. |
| `PathEvent` | A painted vector path, its subpaths flattened to page-space segments. |
| `PathPaint` | A path's RGB paint color and source color space. |
| `PathSubpath` | A path's segments and whether the subpath is closed. |
| `Pdf417Options` | What `makePdf417` takes: `{ ecLevel, columns }`. |
| `PdfUaConvertOptions` | PDF/UA conversion settings for part, language, title, role mappings, and operation controls. Set `embedFonts: true` to embed compatible faces from registered folders. Both converters also correct a conflicting CMap dictionary writing mode when the program explicitly defines it. |
| `PdfXConvertOptions` | PDF/X conversion settings for output intent, trapping, color conversion, preservation, and operation controls. |
| `PemSigner` | Sign from a PEM private key plus its PEM/DER certificate chain (leaf first). |
| `Pkcs12Signer` | Sign from a PKCS#12 (`.pfx`/`.p12`) blob; the key and chain are extracted. |
| `PlaceContext` | Where an element is being placed. |
| `PlaceElementsOptions` | Options for placeElements. |
| `PlaceElementsResult` | Result of placeElements. |
| `PlaceOptions` | Template `fit` (`'stretch'` or `'contain'`), `opacity`, `rotation` in degrees and placement marking via `tag`, `alt` or `artifact`. |
| `PlaceResult` | Outcome of place. |
| `PrunePolicy` | Page-copy rules for dropping dictionary keys (`dropPageKeys`) and transforming annotations (`sanitizeAnnots`). |
| `defaultPrunePolicy()` | The `PrunePolicy` `ExtractPages` and `Split` apply when given none |
| `PushButtonInit` | Captions, optional icon bytes, [`iconPosition`](#position-a-push-button-icon), style and activation action. |
| `QrOptions` | QR error-correction level and optional fixed symbol version. |
| `Quantized` | Packed RGB `palette`, one byte in `indices` per pixel and `exact` indicating lossless colour mapping. |
| `RadialGradient` | A radial gradient: the ramp runs from the focal point out to the circle (cx, cy, r). |
| `RadioGroupInit` | Options for `Form.AddRadioGroup`, including `exportable` for the group. |
| `RadioOption` | One button of a radio group. |
| `RecalculateReport` | Lists `changed` values, failed calculations (`unrecognised`) and calculated fields outside `/CO` (`notInOrder`). Only custom mode visits unlisted fields. |
| `RecalculatedValue` | One value changed during manual or save-time calculation, `{ field, from, to }`. |
| `RecoveryReport` | [Recovery trigger and known losses](#read-the-recovery-report). Includes `reason`, `detail`, `repaired`, `lost` and optional `trailer` and `objectStreams`. |
| `SourcePreflightFinding` | Source inspection stage, category, message and available byte offset or object number. A limit finding includes the enforced bound and measurements. |
| `SourcePreflightReport` | Ordered findings from checking the original PDF structure. |
| `RegionHits` | Glyph and image events intersecting a set of regions. |
| `RemoveImageOptions` | `sanitize` defaults to false. Enable it to prune unused fonts, XObjects and graphics states on the page and in edited forms. |
| `ReplaceImageOptions` | Format override and zero-based TIFF page for `ImageInfo.Replace` and `EditableImagePlacement.Replace`. |
| `ResizeOptions` | Set `scaleContent` to true to scale a page’s existing content into its new box. |
| `ResolvedFamily` | A family with all four faces filled. |
| `ResolvedPadding` | Padding with every side settled to a number. |
| `RevocationMaterial` | Raw revocation material for one certificate (DER bytes, as fetched). |
| `RevocationPolicy` | Select [signer or complete coverage](#require-complete-revocation-coverage) and allow OCSP, CRLs or either method. |
| `RevocationPolicyResult` | Requested coverage, resolved method, aggregate `status` and whether the revocation requirement was `satisfied`. |
| `ReplaceAdjust` | What the rest of a line does when a replacement changes its width: `'none'`, `'shiftRest'`, `'spaceWidth'` or `'reflow'` (re-wrap the paragraph). |
| `ReplaceFontOptions` | What `doc.ReplaceFont` takes: `{ positions, fallbackFonts }` — `positions` `'keep'` (the default) or `'natural'`, `fallbackFonts` tried in order for a glyph the new font cannot draw. |
| `ReplaceFontRefusal` | Why `doc.ReplaceFont` left a page, an appearance, a pattern or a Type 3 font untouched: `'vertical'` (vertical text and a Standard-14 `to`), `'shared-form'` when a form's drawings could not be told apart, `'type3-glyph'` for a Type 3 font with no `/Resources` of its own, or `'pattern'` for a pattern with none painted under several resource dictionaries. |
| `ReplaceFontReport` | What `doc.ReplaceFont` did: how many `fonts` the name matched, the `pages` rewritten, the `glyphs` now in the new font or a fallback, the annotation `appearances`, tiling `patterns`, Type 3 `glyphProcedures` and `defaultAppearances` (`/DA`) rewritten, the `undrawable` codes kept in the old one, and what was `refused`. |
| `ReplaceFontUndrawable` | A code `doc.ReplaceFont` kept in the old font: `page`, `code`, its `text`, and how many glyphs drew it. |
| `ReplaceTextOptions` | `ReplaceText` options: `region`, `ignoreCase`, `wholeWord`, `fallbackFonts`, `matchRegisteredFonts`, `onUndrawable`, the replacement's `font`, `fontSize` and `color`, `adjust`, `onUnreflowable`, and `hyphenate` (with `adjust: 'reflow'`). |
| `RestyleTextOptions` | `RestyleText` options: `region`, `ignoreCase`, `wholeWord`, `fallbackFonts`, `matchRegisteredFonts`, `onUndrawable`, `adjust`, `onUnreflowable` and `hyphenate` (with `adjust: 'reflow'`). |
| `RevocationResult` | Result of `checkRevocation`. Its optional `source` names the method (`ocsp` or `crl`). See `RevocationEvidence.source` for where the bytes came from. |
| `RowOptions` | `addRow` options: the row-level text style plus row-only geometry. |
| `PagesToImagesOptions` | How `Sanitize({ pagesToImages })` renders: `dpi` (default 150), `format` (`'flate'` or `'jpeg'`), `quality`. |
| `SanitizeOptions` | Which categories `Sanitize` removes; each defaults to `true` except the lossy `pagesToImages`. |
| `SanitizeReport` | What each `Sanitize` category removed; `undefined` for a category that was kept. |
| `SearchOptions` | [Page search](#scope-a-search-to-a-rectangle) options include `region`, `includeHidden`, `ignoreCase`, `wholeWord`, and opt-in `actualText` and `glyphRecovery` for page content. A region must contain the centroids of all visible glyphs in a replacement span for that span to match. |
| `TextReadOptions` | Select `mode` (`reading`, `raw`, or `grid`) and clip to a page-space `rectangle`, the CropBox (`limitToPageBounds`), or their intersection. `actualText` reads the outermost replacement once, including empty replacements. `includeHidden` includes glyphs on hidden layers. `glyphRecovery` enables outline matching. |
| `GlyphRecoveryOptions` | Supply 1–16 `references`, each with `bytes`, `characters` and optional zero-based `faceIndex`. The combined alphabet can contain up to 4,096 UTF-16 units. `maxComparisons` defaults to 65,536 per call. Optional `onDecision` receives one result per distinct mapped code per eligible font. |
| `GlyphRecoveryDecision` | Source `fontName` when available, `code`, `glyphId`, matching `candidates` and `status` (`inferred`, `ambiguous`, `unmatched` or `limit`). Only an inferred match supplies text. |
| `SeedCertRequirement` | A certificate seed-value entry that has a `/Cert /Ff` bit: `subject`, `issuer`, `subjectDN`, `keyUsage`, `url`. |
| `SeedCertValue` | A certificate seed value (`/Cert`): allowed signer and issuer certificates, subject DN attributes, key-usage profiles and an enrolment URL. |
| `SeedDigestMethod` | A `/DigestMethod` a seed value may name: `SHA1`, `SHA256`, `SHA384`, `SHA512`, `RIPEMD160`. |
| `SeedLockDocument` | A seed value's `/LockDocument`: `'true'`, `'false'` or `'auto'`. |
| `SeedRequirement` | A seed-value entry that has an `/Ff` bit and so can be made binding. |
| `SeedValue` | A signature field seed value (`/SV`): what a signature in the field should, or for `required` entries must, look like. |
| `SeedValueError` | Signing refused because a prepared field's seed value demands something the call cannot meet; `entry` names the seed-value entry. |
| `SimpleEmbedDecline` | Why a face was not embedded or was put back: `'outlines'` (a CID-keyed or unreadable CFF), `'encoding'`, `'cmap'` (no (3,1) cmap for a text font, no (3,0) for a symbolic one), `'widths'`, `'usage'`, `'glyph'`, `'width-mismatch'` or `'shared'` (a composite font's descendant is shared with another `Type0` font). |
| `SigAlg` | Signature algorithm passed to an external signer callback: the public-key scheme plus the message-digest algorithm to hash the data with. |
| `SignerLocation` | CAdES `signer-location` signed attribute (all fields optional). |
| `SignerOptions` | Options common to the credential-source signer variants. |
| `SkippedFont` | Name of a font the optimizer skipped, with the reason. |
| `SkippedFrame` | Zero-based source frame index and the reason image-page import skipped it. |
| `SkippedImage` | Object number, name, and reason an image was skipped during optimization. |
| `SplitOptions` | Controls for pruning copied page objects and preserving tagged structure. |
| `SvgOptions` | Page box and annotation visibility settings for SVG rendering. See [transparency limits](#check-svg-transparency). |
| `SyncDirection` | `'infoToXmp' \| 'xmpToInfo'` — which side `SyncMetadata` treats as the source. |
| `TableAttributes` | Tagged PDF table attributes for spans, associated headers, scope, and summary. |
| `TableCell` | Zero-based `row` and `col`, `rowSpan`, `colSpan`, `quad` and `text`. Optional fields include tags, borders, shading and [nested tables](#read-merged-cells-and-nested-tables) in `tables`. |
| `TableDefaults` | Table-level defaults; the cascade root, plus table-only fields. |
| `TableExtractOptions` | Set `region` or `includeHidden` to control which content is examined. `structure` defaults to `'auto'`. Use `'off'` to [compare geometry with table tags](#distinguish-ruled-tables-from-cards). |
| `TableMetrics` | Measurement result for a table at given resolved column widths. |
| `TableRow` | Row bounds, optional section and the `cells` starting in this row. A span from an earlier row can leave fewer cells than `table.colCount`. |
| `TableStitchOptions` | Set `stitch: false` to read per-page tables without changing the PDF. For tagging, use [`AutoTagOptions.stitch`](#check-tables-across-page-breaks). |
| `TargetSpace` | The device space a conversion targets: `gray`, `rgb` or `cmyk`. |
| `TextBlock` | A paragraph-like cluster of consecutive lines, ordered top-to-bottom. |
| `ExtractedParagraph` | A paragraph with its text, lines, source page number, bounds, and any joined continuations. |
| `ParagraphContinuation` | A joined paragraph segment with its 1-based page number, page-space bounds (`quad`), and lines. |
| `ParagraphReadOptions` | Set `joinContinuations` to follow prose across column or page breaks. Set `includeHidden` to include switched-off layers. |
| `TextFieldInit` | Text field creation options include [`doNotSpellCheck` and `doNotScroll`](#set-text-editing-flags). Both default to false. |
| `TextFragment` | Positioned run with `text`, `quad`, font information, optional [`bold`, `italic` and `script`](#read-emphasis-and-script-position) and optional `vertical: true` for a [vertical column](#read-cjk-text-and-vertical-columns). |
| `TextLine` | Joined text, fragments, bounds and optional `styles` with half-open ranges in `text`. |
| `TextMatch` | Matched `text`, per-line `quads` and contributing glyph `hits` in reading order. |
| `TextRecord` | A word or match with a source page, UTF-16 range, surrounding context and page-space line rectangles. |
| `TextRecordOptions` | Optional `find`, 1-based `pages`, `contextChars`, and the applicable page search settings. |
| `TextRecordPage` | A source page number and the assembled text indexed by that page's records. |
| `TextRecordsExport` | Version 1 JSON-ready result with source `pages` and positioned `records`. |
| `TextLinkOptions` | Choose automatic detection or a literal phrase and URI or GoTo target. Select an occurrence and an existing-link policy. |
| `TextLinkMatch` | One matched substring, its page, target, bounds, decision and any diagnostic reason. |
| `TextLinkReport` | Per-match details and counts for create, update, alreadyLinked, ambiguous, conflict and skipped decisions. |
| `TextRestyle` | What `RestyleText` changes: `font`, `fontSize`, `color`, `underline`, `strikethrough` and `background`. |
| `TextRun` | One styled span of a rich text block; optional shaping and [OpenType `features`](#choose-opentype-features) override the block by tag. `rise` shifts its baseline (a superscript) without changing the line height. |
| `TextWatermark` | A `FindWatermarks` candidate: the same text at the same place on several pages, digit runs matching any digits; reported only. |
| `TilingPatternOptions` | Positive `xStep` and `yStep` (default tile dimensions), `x` and `y` offsets, `rotation` in degrees and `uncolored` (default false). |
| `TimestampInfo` | Verdict on a signature timestamp: the asserted time plus whether the token binds to the signature (imprint) and whether the TSA's signature is valid. |
| `TrailerChoice` | Synthesized trailer's `root`, ordered `rootCandidates` and optional `info` object number and `infoSource` (`'info-dict'` or `'xmp'`). |
| `TstInfo` | Parsed RFC 3161 token details including imprint, generation time, serial number, policy, and optional nonce. |
| `UncoloredTilingPattern` | A tiling pattern whose colour is supplied at use time. |
| `UndrawableText` | A match `ReplaceText` could not fully draw: `page` (1-based), `match`, and the `missing` characters. |
| `UnembeddedFont` | A [removed Standard-14 program](#check-standard-14-font-removal) with `baseFont` and `bytesSaved`. A stream still in use saves zero bytes. |
| `UnembedSkip` | A Standard-14 font `Optimize({ unembedStandard14 })` declined to unembed, and why. |
| `UnreflowableReason` | Why `ReplaceText({ adjust: 'reflow' })` declined a paragraph: `'vertical'`, `'rotated'`, `'scopes'`, `'interleaved'`, `'foreign-ink'`, `'annotation'`, `'pitch'`, `'no-room'` or `'not-found'`. |
| `UnreflowableText` | A paragraph reflow declined: `page` (1-based), the first `match`, and the `reason`. |
| `UnrecognisedScript` | Field, trigger and script text. Custom calculations and save-time calculations also report a `reason` of `unsupported`, `cycle`, `dependency`, `work-limit` or `depth-limit`. |
| `UsageContext` | What a caller knows about the viewer — a magnification and a BCP 47 language tag — for the two /Usage categories that describe one. |
| `UsageEvent` | The event an /AS usage application dictionary fires on: View, Print or Export. |
| `ValidationDataOptions` | Options for AddValidationData: callbacks that fetch the OCSP response / CRL for each signer, plus any extra certificates to embed (e.g. a trust-anchor root not carried in the CMS). |
| `ValidationIssue` | A single validation finding. |
| `ValueCheckReport` | What `Form.CheckValues()` found: the `rejected` values and the `unrecognised` scripts. |
| `ValueRejection` | A field value its own recognised keystroke or validate rule rejects: `{ field, trigger, rule, value, message }`. |
| `VerifyOptions` | Configure `trustAnchors`, `hostTrust`, `at`, `shadowAnalysis`, `offline`, `getOCSP`, `getCRL`, `checkIntermediates`, [`mergeRevocationEvidence`](#combine-revocation-evidence), [`revocationPolicy`](#require-complete-revocation-coverage) or opt-in [`revocationDiscovery`](#discover-revocation-endpoints). |
| `WatermarkCandidate` | What `doc.FindWatermarks` returns: an `XObjectWatermark` or a `TextWatermark`, each with `pages`, `bbox` and `occurrences`. |
| `WatermarkOccurrence` | One place a watermark candidate was found: `page`, `bbox`, and its own `text` or its `Do`'s `addr`. |
| `WatermarkOptions` | Options for AddWatermark. |
| `WidgetMatch` | Owning `field`, live `widget` dictionary and a snapshot of its `rect` in the query's coordinates. |
| `WidgetPlacement` | 1-based `page`, positive-area `rect` and optional `space` for `AttachWidget` and `PlaceWidget`. |
| `WidgetQueryOptions` | Optional `match` (`'contained'` or `'intersects'`) and `space` (`'pdf'` or `'visual'`). |
| `WidgetStyle` | /MK + /BS: what a widget's box looks like. |
| `XObjectWatermark` | A `FindWatermarks` candidate: the same Form or image XObject drawn at the same place on several pages; `Remove()` deletes every occurrence. |
| `XmpMetadata` | Parsed XMP fields and decoded packet text in `raw`. Use `doc.GetXmpRaw()` for the exact packet bytes. |
| `XmpValue` | A read-only XMP property value: `asText(lang?)`, `asDate()`, `asBool()`, `asInt()`, `asReal()`, `asUri()`, `asArray()`, each `undefined` when the value does not read as that type; `raw` is the underlying model. |
| `XmpValueInput` | A typed XMP value to write: `string`, `number`, `boolean`, `Date`, or `{ seq \| bag \| alt: [...] }`, `{ lang: { tag: text } }`, `{ uri }`, `{ struct: [{ namespace, name, value }] }`. |
| `XmpWriteOptions` | Options for `SetXmpValue`: `prefix`, the prefix to write the namespace under (it wins over a foreign namespace holding it). |
| `ZipEntry` | One file in an archive. |
| `PdfRevision` | `xrefOffset` locates a primary cross-reference section. On an [ordinary append chain](#inspect-earlier-revisions), `length` gives the PDF prefix length in bytes through that revision. |
| `PageBoundary` | The page boundary a /ViewArea, /ViewClip, /PrintArea or /PrintClip names. |
| `ReadingDirection` | /Direction — the predominant reading order. |
| `ReadingOrderAsset` | A deduplicated figure file with an `id`, `mediaType`, and base64 `data`. |
| `ReadingOrderBlock` | A heading, paragraph, list, table, or figure with tagged or inferred provenance and source locations. |
| `ReadingOrderExport` | JSON-serializable version 1 result with `blocks` and optional figure files in `assets`. |
| `ReadingOrderLocation` | A 1-based source page and a PDF page-space `bbox`, or null bounds if unavailable. |
| `ReadingOrderOptions` | Set `includeAssets: true` to include encoded figure files. |
| `ViewerPreferencesUpdate` | A partial update. `undefined` keeps a property, `null` deletes it and a value sets it. |
| `ViewerPreferences` | The [17 viewer preferences](#set-viewer-preferences) stated in the catalog. Missing entries read as `undefined`. |
| `NonFullScreenPageMode` | Panel on leaving full screen. Accepts `UseNone`, `UseOutlines`, `UseThumbs` or `UseOC`. |
| `PrintScaling` | `/PrintScaling`: `'None'` or `'AppDefault'` |
| `Duplex` | `/Duplex`: `'Simplex'`, `'DuplexFlipShortEdge'` or `'DuplexFlipLongEdge'` |
| `PrintPageRange` | One inclusive, one-based `[first, last]` pair. `printPageRange` accepts an array of pairs within the page count. |
| `PageMode` | Requested initial panel or `FullScreen` for a [presentation](#add-page-transitions). |
| `PageLayout` | The [opening arrangement](#set-page-mode-and-page-layout) of pages, including which side displays the first page. |
| `PageTransition` | Optional `style`, `duration`, `direction`, `dimension`, `motion`, `scale` and `opaque`. See [styles and options](#add-page-transitions). |
| `TransitionStyle` | /S — the transition style. |
| `TransitionDimension` | /Dm — the axis a Split or Blinds runs along. |
| `TransitionDirection` | 0, 90, 180 or 270 degrees. Only `Glitter` accepts 315 and only `Fly` accepts `'None'`. |
| `TransitionMotion` | /M — inward toward the centre or outward from it, for Split, Box and Fly. |
| `ArtifactBBoxSource` | `'declared'` for a normalized property-list box or `'content'` for measured marks. Absent when there is no box. |
| `ArtifactEdge` | Which edges of the page a pagination artifact is attached to (Table 331). |
| `ArtifactFilter` | What `page.RemoveArtifacts` removes: a predicate over `PageArtifact`, or the `type` and/or `subtype` an artifact must declare. |
| `ArtifactEvent` | An /Artifact marked-content scope opening: `/Artifact BMC` or `/Artifact <<props>> BDC`. |
| `extractArtifacts(doc, page)` | Return `PageArtifact[]` in opening order. The function behind [`page.Artifacts`](#inspect-page-artifacts). |
| `PageArtifact` | Opening `addr`, optional `parent`, `type`, `subtype`, `attached`, `properties`, `bbox` and `bboxSource`. Call `Remove()` to delete the marked span. |
| `EncodedImage` | `bytes` (`Uint8Array`) and `mediaType` (`image/png` or `image/jpeg`) from `image.Save()`. |
| `SaveImageFormat` | `'png'` or `'jpeg'` for [embedded pictures](#export-embedded-images-to-files). Use `ImageFormat` for whole pages. |
| `SaveImageOptions` | Optional `format` and JPEG `quality` (1–100, default 75). Quality has no effect on a JPEG passed through unchanged. |
| `imageKey(bytes, context?)` | Return a hexadecimal SHA-256 digest. If supplied, hash the context and a NUL separator before the bytes. |
| `encodeBmp(width, height, samples)` | Encode `width * height * 3` top-down RGB bytes as an uncompressed 24-bit BMP. Returns `Uint8Array`. |
| `encodeGif(width, height, samples)` | Encode top-down RGB triples as one opaque GIF89a frame. Each dimension must be 1–65535. Returns `Uint8Array`. |
| `encodeTiff(frames, opts?)` | Encode a nonempty array of [raw frames](#encode-raw-raster-samples) in supplied order as one `Uint8Array`. Frame sizes can vary. One [compression](#choose-tiff-compression) applies to all frames. |
| `composeImages(inputs, options)` | Combine a nonempty `readonly Uint8Array[]` of PNG, JPEG, BMP, GIF or TIFF files. Returns [PNG strip or multipage TIFF bytes](#combine-image-files) as a `Uint8Array`. See `ComposeImagesOptions`. |
| `encodeStream(bytes, filter, extraDict?)` | Build a `PdfStream` whose payload is `bytes` encoded with `filter`; `decodeStream` returns the input exactly |
| `ascii85Encode(input)` | ASCII85 encode, terminated by `~>` |
| `asciiHexEncode(input)` | ASCIIHex encode, terminated by `>` |
| `lzwEncode(input, earlyChange?)` | Variable-width (9..12-bit) LZW encode, the inverse of `LZWDecode` |
| `runLengthEncode(input)` | RunLength (PackBits) encode, terminated by the EOD byte 128 |
| `encodeG4(bits, columns, rows, opts?)` | Return a raw T.6 strip as a `Uint8Array`. Supply `ceil(columns / 8) * rows` packed bytes, high bit first, 1 for black. See [raw samples](#encode-raw-raster-samples). |
| `encodeFilter` | Encode bytes into one of the PDF byte filters. |
| `quantize(samples, pixels, max?)` | Map `pixels` RGB triples to a `Quantized` palette with at most `max` entries (2–256, default 256). |
| `STANDARD_STRUCTURE_TYPES` | The PDF 1.7 standard structure types (grouping, block-level, inline-level, and illustration). |
| `LIMIT_FIELDS` | The nineteen `LoadLimits` field names, in boundary order. |
| `XfaConvertOptions` | `removeXfa` defaults to true. [`evaluateEvents`](#evaluate-xfa-events-during-conversion) defaults to false. Lower its limits with `maxEventOperations` (100,000) and `maxEventDepth` (64). Supports operation control. |
| `XfaConvertReport` | [Review](#review-the-converted-fields-and-pages) `packets`, `fields`, `skipped`, `warnings`, `xfaRemoved`, `dataOnly`, `pagesCreated` and `chromePages`. |
| `XfaDatasetField` | [Saved answer](#read-saved-xfa-dataset-fields) with indexed `dataPath`, `value: string \| string[]` and template `boundNames: string[]`. |
| `XfaProjectedPage` | [Read-only dynamic sheet](#read-dynamic-xfa-pages) with one-based `Number` and the `Page` methods `GetText`, `ToImage` and `ToPixels`. No field or page editing methods. |
| `XfaFieldResult` | Indexed `name`, field `type`, `route` (`positioned`, `bare` or `reconciled`) and optional 1-based `page` for positioned fields. |
| `XfaSkipped` | `what` and `reason` for each diagnostic. For `what: 'event'`, inspect the owner's indexed `name` and `event` (`initialize`, `calculate` or `ready`). |

### Annotations

| Class | Description |
|---|---|
| `Annotation` | A live, mutable handle over an annotation dictionary. |
| `AnnotationReplyOptions` | Required `contents` and optional `author` and `rect` for `annotation.AddReply`. |
| `AnnotationState` | `Marked` or `Unmarked`, or one of `Accepted`, `Rejected`, `Cancelled`, `Completed`, and `None`. |
| `AnnotationStateModel` | `Marked` or `Review`. |
| `AnnotationStateReplyOptions` | Required `state` and `author` with optional `contents` and `rect` for `annotation.AddStateReply`. |
| `AnnotationTextKey` | Stored annotation entry `Contents`, `T`, `Subj` or `RC`. |
| `AuthoringFont` | A font for the text-authoring API: one of the 12 Latin Standard-14 faces (by name) or an embedded font handle from AddFont. |
| `BleedMarkAnnotation(page, corner)` | Attach one bleed mark aligned to the requested corner of the bleed or finished boundary. |
| `CaretAnnotation` | A /Caret annotation (PDF 32000-1 §12.5.6.11): a text-insertion mark, drawn as a wedge at the point where text should be added, optionally with a paragraph sign. |
| `ColorBarAnnotation(page, rect, colorOfCMYK?)` | Attach a CMYK tint bar outside the protected print area. |
| `ColorsOfCMYK` | The `Cyan`, `Magenta`, `Yellow`, and `Black` process channels. |
| `FileAttachmentAnnotation` | A /FileAttachment annotation: an icon on the page whose /FS embeds a file. |
| `SoundAnnotation` | Read `Rate`, `Channels`, `Bits`, `Encoding` and `GetBytes()`. Set `Icon` to `Speaker` or `Mic`. |
| `MovieAnnotation` | Inspect `File` and edit `Title`, `Aspect`, `Rotate` and `Poster`. A saved poster can also be an image stream. |
| `ScreenAnnotation` | Edit `Title` and inspect the `Rendition` of a screen's primary action. |
| `RichMediaAnnotation` | Read `Assets`, `Content`, `Type` and `FlashVars`. Edit `ActivateOn` and `DeactivateOn`. |
| `MediaAsset` | A [media file](#store-and-inspect-media) with optional asset-tree `Key`, `FileName`, `MimeType`, `Embedded` and `Dict`. `GetBytes()` decodes embedded data and rejects external files. |
| `MediaFile` | A caller-supplied `name`, `bytes` and optional `mimeType`. |
| `MediaRendition` | A media rendition with a data clip. Includes the live `dict` and optional `name`, `operation`, `contentType` and `asset`. |
| `LineAnnotation` | A `/Line` annotation with endpoints, endings, and optional measurement metadata. |
| `LinkAction` | @deprecated Use PdfAction. |
| `LinkAnnotation` | A `/Link` annotation. Read `Action` to inspect a [viewer request](#choose-an-activation-action) without running it. |
| `MarkupAnnotation` | A text-markup annotation (/Highlight, /Underline, /StrikeOut, /Squiggly) positioned by /QuadPoints (8 numbers per marked quad). |
| `MarkupType` | The four text-markup subtypes, lower-cased. |
| `MeasureNumberFormat` | Unit label, conversion factor, and optional display formatting for one entry in a number-format array. |
| `PolyAnnotation` | A `/Polygon` or `/PolyLine` annotation with vertices and optional measurement metadata. |
| `PrinterMarkAnnotation` | A `/PrinterMark` annotation with an optional `MarkName` read from `/MN`. |
| `PrinterMarkCornerPosition` | The four corners available to trim and bleed mark constructors. |
| `PrinterMarkKind` | A trim, bleed, registration, color-bar or page-information mark. |
| `PageInformationAnnotation` | Printable page information with an editable caption and normal appearance stream. |
| `PageInformationOptions` | Optional job label and timestamp for a page-information mark. |
| `DocumentPrinterMarksOptions` | Printer mark settings and a 1-based page selection. |
| `PrinterMarkSidePosition` | The four sides available to registration mark constructors. |
| `PrinterMarksOptions` | Select mark families, annotation or page content output, and whether to expand the crop. |
| `RectilinearMeasure` | Scale ratio, axis calibrations, and ordered number formats for a rectilinear `/Measure` dictionary. |
| `RedactAnnotation` | A [pending review mark](#review-a-redaction-outline). The library draws an unfilled outline until application. |
| `RegistrationMarkAnnotation(page, side)` | Attach one all-colorant registration target beside the requested side. |
| `ReplyType` | `'R'` for a reply or `'Group'` for a group member. |
| `StampAnnotation` | A `/Stamp` rubber-stamp annotation created with `AddStamp`. For identified page content see [content stamps](#remove-content-stamps-by-id). |
| `StampPosition` | Where a stamp anchors in the page's visual frame. |
| `TextAnnotation` | A /Text (sticky-note) annotation: an icon-and-popup markup with no appearance stream. |
| `TrimMarkAnnotation(page, corner)` | Attach one trim mark aligned to the requested finished-page corner. |
| `AnnotData` | An annotation for form-data exchange with a zero-based page index, dictionary, and optional popup or reply links. |
| `AnnotationMatch` | An appearance match with `annot`, `text` and per-line `quads`. |
| `AnnotationTextMatch` | A [stored text match](#search-stored-annotation-text) with `annot`, `key`, `value` and `text`. The value for `RC` is plain text. |
| `CaretOptions` | Options for Page.AddCaret. |
| `FileAttachmentOptions` | Options for AddFileAttachment. |
| `SoundOptions` | `rect`, `bytes`, `rate` and optional `contents`, `channels` (1), `bits` (8), `encoding` (Raw) and `icon` (Speaker). |
| `MovieOptions` | `rect`, `name` and optional `bytes`, `mimeType`, `title`, `contents`, `aspect`, `rotate` (multiples of 90) and `poster`. |
| `ScreenOptions` | `rect`, `name`, `bytes`, `mimeType` and optional `title`, `contents`, `renditionName` and `operation` (0–4). |
| `RichMediaOptions` | A `MediaFile` with `rect`, `type` (Video, Sound, Flash or 3D) and optional `contents`, `assets`, `activateOn`, `deactivateOn` and `flashVars`. |
| `ImportedAnnot` | An annotation that was applied to the document. |
| `LinkOptions` | Link rectangle and `PdfAction`, with optional border width and activation highlight. |
| `LinkHighlightMode` | Link activation feedback. Choose `invert` (default), `none`, `outline` or `push`. |
| `FreeTextAnnotation` | Read `FontName`, change the face with `SetFont(font)` or [redraw edited text](#update-a-freetext-appearance) with `RegenerateAppearance()`. |
| `InkAnnotation` | Editable freehand annotation with stroke and border settings. |
| `SquareCircleAnnotation` | Editable square or circle annotation. |
| `FreeTextOptions` | Box, contents, optional callout and styling. `font` accepts a Latin Standard-14 name or an embedded font from this document. Defaults to Helvetica. |
| `InkOptions` | Strokes and appearance for `page.AddInk`. |
| `LineOptions` | Endpoints, line endings, leaders and styling for `page.AddLine`. |
| `PolygonOptions` | Vertices, fill and border for `page.AddPolygon`. |
| `PolylineOptions` | Vertices, endings and border for `page.AddPolyline`. |
| `SquareCircleOptions` | Bounds, fill and border for `page.AddSquare` and `page.AddCircle`. |
| `MarkupOptions` | Options for the Page.Add{Highlight,Underline,StrikeOut,Squiggly} methods. |
| `RedactAnnotationOptions` | Supply exactly one of `rect` or `quads` to `page.AddRedact`. `color` and `opacity` control the [preview outline](#review-a-redaction-outline). `fill` and `overlayText` take effect on application. |
| `SkippedAnnot` | An annotation that was present in the data file but not applied. |
| `StampAnnotationOptions` | Options for Page.AddStamp. |
| `StampOptions` | Stamp text with optional [`stampId`](#remove-content-stamps-by-id), [shaping and features](#choose-opentype-features) and ordered, strict cluster coverage with `fallbackFonts`. |
| `ContentStamp` | One [placement](#remove-content-stamps-by-id) with a string or numeric `id` and its `kind` (`'text'`, `'image'` or `'page'`). IDs can repeat. |
| `StampWithOptions` | Page placement, opacity, rotation, overlay or underlay mode and optional [`stampId`](#remove-content-stamps-by-id). |
| `TextBlockOptions` | Wrap and align lines, then [rotate the block](#rotate-a-wrapped-text-block) about its lower-left corner. With `fallbackFonts`, each run tries its own primary face first. |
| `HyphenationOptions` | Opt-in hyphenation: `lang`, `mode` (`'auto'` or `'manual'`), `minLeft`, `minRight`, `minWord`. |
| `TabStop` | One tab stop: `position` (points from the left text edge, before any indent), `align`, `leader`, `decimalChar`. Taken by `tabStops` on `TextBlockOptions`, `FlowParagraphOptions`, `FlowListOptions`, `FlowListItem` and `FlowOptions`, beside `defaultTabInterval`. |
| `TabAlign` | A tab stop's alignment: `'left'`, `'right'`, `'center'` or `'decimal'`. |
| `TabLeader` | What fills a tab's gap: `'none'`, `'dot'`, `'middleDot'`, `'hyphen'`, `'underscore'` or `'line'`. |
| `TextNoteOptions` | Options for Page.AddTextNote. |
| `TimeStampRequestInfo` | Digest algorithm, message imprint, and optional nonce parsed from an RFC 3161 request. |
| `TimeStampRequestOptions` | Optional nonce, certificate request flag, and requested TSA policy. |
| `TimeStampTokenOptions` | Generation time, serial number, and policy for an RFC 3161 token. |

### Attachments

| Class | Description |
|---|---|
| `Attachment` | A live handle over one embedded file's /Filespec. |
| `AFRelationship` | Predefined associated-file relationship names accepted by attachment writers and the `Relationship` setter. Imported custom names can be read through the getter. |
| `HybridInvoice` | Embedded invoice filename, profile, guideline ID, and original CII XML bytes. |
| `HybridInvoiceOptions` | Optional `relationship` for the invoice XML, one of `'Data'`, `'Alternative'` or `'Source'`. The default follows the invoice profile. |
| `AttachmentOptions` | Options shared by document-level attachments and FileAttachment annotations. |
| `AttachmentArchiveFile` | Manifest metadata, aliases, and payload information for one embedded file. |
| `AttachmentArchiveManifest` | Version 1 manifest with embedded files and ordered catalog associations. |
| `AttachmentArchiveImportOptions` | Collision policy and ZIP load limits for attachment archive import. |
| `AttachmentArchiveImportResult` | Counts of imported, skipped, and replaced file specifications. |

### Conversion

| Class | Description |
|---|---|
| `ImageFormat` | Selects `png`, `jpeg`, `tiff`, `bmp`, `gif`, or `webp` for `ToImage`. |
| `IMAGE_FORMATS` | Runtime list of supported `ImageFormat` values. [Compare formats and options](#choose-a-raster-output-format). |
| `IMAGE_MODES` | Runtime list of `ImageMode` values. JPEG rejects `'bilevel'`. |
| `MarkdownFontSpec` | A single face (whose family is derived when it is Standard-14) or an explicit family. |
| `AddMarkdownResult` | Page placement returns `usedHeight`, `skipped` and a `FlowElement[]` remainder for `placeElements`. |
| `ConversionReport` | `applied` actions, `unresolved` errors and `passed`. When the registered-font pass runs, `fontEmbedding` lists each embedded face and each refusal. Conversion checks shown glyphs and widths. Registered fonts need readable OpenType permissions allowing editable outline subsetting. Raw Type 1 programs are reported as license refusals. |
| `DocumentId` | Original and modified trailer identifiers as upper-case hexadecimal. |
| `Pdf20MigrationChange` | A version change, metadata decision, or removed PDF dictionary entry. |
| `Pdf20MigrationReport` | `previousVersion`, `version` (`'2.0'`) and `changes` from [standalone migration](#migrate-a-pdf-to-20). |
| `ConvertAction` | One repair reported by a PDF/A, PDF/X or PDF/UA converter. |
| `DocxExtras` | Parts and relationships a caller adds beside the minimal set — styles, numbering, images. |
| `DocxOptions` | Default `mode: 'flow'` includes [detected plots](#keep-plots-in-editable-exports) as PNGs. Use `mode: 'textbox'` for positioned text with optional page box and raster backdrop. |
| `XlsxExportOptions` | [Table mode](#select-pages-and-logical-tables) defaults to `stitch: true` with `inferTypes`, `presentation` and `stackTables` off. [Page mode](#export-pdf-pages-to-excel) keeps text literal. Both accept `pages`, `includeHidden`, [picture limits](#xlsx-picture-limits), `onSkipped` and operation controls. |
| `BindXmlOptions` | Optional `transform(xml)` receives a string and returns generator XML as a string or UTF-8 bytes. `resolveImage(file)` and `resolveFont(name, style)` callbacks return bytes or `undefined`. `limits` defaults to the document's `LoadLimits`. |
| `XlsxImportOptions` | [Worksheet layout](#layout-and-pagination) defaults to `format: PageFormat.A4` and `margin: 36` points. `limits` defaults to `doc.loadLimits`. Set `interactiveForms: true` for [inputs and viewer calculations](#import-worksheets-as-interactive-forms). |
| `XlsxImportResult` | `pages: Page[]` contains only appended pages. `skipped: XlsxImportIssue[]` can include cells that still show cached results. |
| `XlsxImportIssue` | `sheet`, optional A1-style `address` and `reason` for [import](#review-import-diagnostics) or [formula diagnostics](#review-worksheet-formula-diagnostics). |
| `XlsxSkipped` | [Export omission](#interpret-export-diagnostics) with `kind`, optional destination `sheetName` and source `pageNumber`, `tableNumber`, `row` and `column` when available. Source positions start at 1. |
| `EpubOptions` | Override the EPUB identifier, title, language, or author. |
| `ImageMode` | [Encoded output](#choose-a-raster-output-format) in `'rgb'` (default), `'gray'` (Rec. 601) or `'bilevel'` (threshold or dithering). |
| `ImageOptions` | Extends `PixelOptions` with `format`, `mode`, `threshold`, `dither`, JPEG `quality`, TIFF `compression` and `webpExecutable`. See [format compatibility](#choose-a-raster-output-format). |
| `ImagePlacement` | One draw's one-based `page`, `kind` (`'inline'` or `'xobject'`), page-space `bounds`, effective `dpiX` and `dpiY` (`null` for unmeasurable axes), and `belowMinDpi` flag. |
| `EditableImagePlacement` | A [single draw](#edit-one-image-placement) with `Hide()` and `Replace(data, options?)`. Enumerate again after edits. |
| `PixelOptions` | Page dimensions, scale, box, backdrop, annotations, optional backend, progress and cancellation for pixel rendering. |
| `RasterBackend` | [Synchronous renderer](#use-a-custom-raster-backend) that takes a `RasterRequest` and returns packed `RasterPixels` at the requested size. |
| `RasterRequest` | Private unencrypted PDF bytes, one-based page number, pixel dimensions, DPI on each axis, page box, RGBA backdrop and annotation switch. |
| `RasterBackground` | White, transparent, or an RGB or straight RGBA tuple with components in 0..1. |
| `RasterPixels` | `width`, `height`, `stride` (four bytes per pixel) and `data` (caller-owned top-down straight RGBA). |
| `MarkdownAsset` | One external file with a relative `path`, `bytes: Uint8Array` and `mediaType` such as `image/png` or `image/jpeg`. |
| `MarkdownElements` | `markdownElements` returns mapped `elements` and `skipped` before placement. |
| `MarkdownExportOptions` | [PDF export](#export-pdf-to-markdown) accepts `images` (`'inline'` by default), an external `imageDir` prefix (default `'images'`) and operation controls. The image policy also applies to [plot crops](#keep-plots-in-editable-exports). |
| `MarkdownExportResult` | `{ markdown: string, images: MarkdownAsset[] }`. Inline output has an empty asset list. |
| `MarkdownFlowOptions` | Parsing, `style`, `resolveImage`, `hyphenate`, `footnotePlacement`, `onSkipped` and operation controls shared by the Markdown rendering methods. |
| `MarkdownFontFamily` | Required `regular` and optional `bold`, `italic` and `boldItalic`. See [fallback order](#load-a-font-family-for-markdown). |
| `MarkdownOptions` | Set `gfm: true` to enable GitHub extensions when parsing a string. Defaults to CommonMark 0.31.2. |
| `MarkdownResult` | `skipped` lists [omissions and fallbacks](#interpret-markdown-rendering-reports). Flow placement happens later, during `Render()`. |
| `MarkdownStyle` | Optional text, heading, code, quote, list, table and note styling. Body text defaults to 11 pt. |
| `TiffEncodeOptions` | [`compression` and TIFF tag values](#choose-tiff-compression). Use `deflate` (default), `none`, `lzw` or `packbits` for any frame kind. Use `g3` (1D) or `g4` for bilevel frames. |
| `TiffExportOptions` | [TIFF render options](#export-selected-pages-to-one-tiff) for `ToTiff` and `ToTiffAsync`. Adds one-based `pages` to `ImageOptions` and excludes `format`, `quality` and `webpExecutable`. |
| `ThumbnailOptions` | [Preview settings](#render-page-thumbnails) require a positive safe-integer `maxSize` in pixels. Accepts `ImageOptions` except `scale`, `width` and `height`. |
| `TiffFrame` | `width`, `height`, `kind` and top-down `samples` for [raw TIFF encoding](#encode-raw-raster-samples). Use gray, RGB, straight RGBA or packed bilevel rows. |
| `IccTransformOptions` | `intent` selects 0 (perceptual, default), 1 (media-relative) or 2 (saturation). Missing `B2A1` or `B2A2` falls back to `B2A0`. |

### Forms

| Class | Description |
|---|---|
| `ButtonField` | A [push button](#position-a-push-button-icon) with an appearance and optional activation action. |
| `CheckboxField` | A checkbox (`/FT /Btn`, neither Pushbutton nor Radio). |
| `ChoiceField` | A combo box or list box with [editable options](#edit-combo-box-and-list-box-options). |
| `Field` | Live terminal AcroForm field with a full name, value, export policy and [widget operations](#choose-a-form-editing-workflow). |
| `FieldType` | AcroForm field kind, such as `text`, `radio`, `choice`, or `signature`. |
| `RadioField` | A radio group (`/FT /Btn` with the Radio flag). |
| `TextField` | A text field (`/FT /Tx`) with [viewer editing flags](#set-text-editing-flags). |

### Redaction

| Class | Description |
|---|---|
| `MarkRedactTextOptions` | Annotation options without geometry, plus search controls such as `region`, `ignoreCase` and `wholeWord`. The search always includes hidden content. |
| `ApplyRedactionsOptions` | `scrubMetadata` clears document Info and catalog XMP. `keepAnnotations` retains [overlapping annotations and fields](#overlapping-annotations-and-fields) except applied marks. Both default to false. |
| `RedactOptions` | Marker `color` (RGB, default black), `scrubMetadata` and [`keepAnnotations`](#overlapping-annotations-and-fields) (both false by default). For text matches, also use `region`, `ignoreCase` and `wholeWord`. [Accessibility cleanup](#accessibility-text-and-repeated-forms) is automatic. |

### Security

#### Read a Signature Report

| Field | What it tells you |
|---|---|
| `subFilter` and `digestAlgorithm` | PDF signature format and digest over the signed byte ranges, when identified. Both [historical Adobe formats](#verify-historical-adobe-signatures) report `'sha1'`. |
| `integrity` | Whether the digest matches the PDF byte ranges covered by the signature. |
| `signature` | Whether the selected signer certificate verifies the signature for this format. |
| `chain` and `trustSource` | Whether a path reached a configured or host trust anchor, and which source supplied it. |
| `revocation` | The signer certificate's status from the available evidence. |
| `certificatePath` | DER certificates in signer-first order when path validation ran. A trusted path ends at the selected anchor. An untrusted path can be incomplete. |
| `revocationChecks` | [Results by issuer pair](#evaluate-revocation-evidence) for the signer and intermediates. A trust anchor has no row. |
| `revocationPolicy` | [Policy result](#require-complete-revocation-coverage) when requested. A good signer can still fail complete coverage. |
| `cmsRevocation` | Optional [archived CRLs and OCSP responses](#inspect-revocation-material-inside-cms) with their CMS source. Extraction alone establishes no certificate status. |
| `coversWholeFile` and `modifications` | Whether later revisions exist and which objects changed. |
| `docMDP`, `fieldMDP` and `structureFindings` | Permission checks and structural findings to review alongside the cryptographic results. |

Use `VerifySignatures()` to inspect approval and certification signatures in
the opened file or in the bytes created by signing in the current session.
`integrity` checks the PDF byte-range digest. `signature` checks the digital
signature using the algorithm for the field’s `subFilter`, including the two
[historical Adobe formats](#verify-historical-adobe-signatures). `chain`
reports trust against configured DER `trustAnchors` or optional host roots. The report
also includes byte coverage, revocation status, and any applicable DocMDP and
FieldMDP verdicts. The signature with the latest usable signed byte range
carries `unsignedContent` when both its digest and signature verify.

CMS signature verification requires one distinct embedded certificate matching
the signer's issuer and serial number or subject key identifier. A missing or
ambiguous match yields `signature: 'invalid'`. The `integrity` verdict still
reports whether the byte-range digest matches, and chain and revocation remain
`unchecked`. Path building skips malformed embedded certificate candidates
so that a usable intermediate can still be considered. It cannot substitute
an unrelated certificate for a missing signer.

For encrypted PDFs, supply the password or recipient credential when you open
the document. Signature and document timestamp verification reuse it when
reading the current file and earlier signed revisions.

```ts
import { Document } from '@asposefoss/pdf';

const doc = Document.OpenFile('signed.pdf');
const reports = await doc.VerifySignatures();
const latest = reports.find((report) => report.unsignedContent !== undefined);
console.log(latest?.unsignedContent);
for (const { name, structureFindings } of reports) {
  console.log(name, structureFindings);
}
```

The summary attributes the added and modified objects in `modifications` to
current pages, annotations, widgets, and terminal form fields. Page numbers
start at 1. Field names are fully qualified. Resources shared by multiple pages
can affect each of those pages.

Pass `{ shadowAnalysis: true }` to compare the rendered pages of each verified
signed revision with the current file. A finding can identify hidden marks,
replaced marks, or both when an overlay corroborates the change. The
`overlay` flag indicates that some changed signed marks reappeared when a
layer was omitted. The result lists signed page numbers in reading order and
records pages it could not compare in `skippedPages`.

```ts
import { Document } from '@asposefoss/pdf';

const reports = await Document.OpenFile('signed.pdf').VerifySignatures({ shadowAnalysis: true });
for (const report of reports) {
  console.log(report.name, report.shadowAnalysis?.findings, report.shadowAnalysis?.skippedPages);
}
```

The comparison samples the signed and current endpoints with the built-in
renderer, including annotation appearances. The renderer may simplify
unsupported graphics. These findings are signals for review and the reported
signature, trust, and DocMDP verdicts are independent.

Every `VerifySignatures()` and `VerifyDocumentTimestamps()` report includes
`structureFindings`. Check this array alongside the cryptographic and permission
verdicts. Findings cover malformed byte ranges, duplicate keys in a signature
dictionary, a gap that extends outside or misses `/Contents`, and a dictionary
that cannot be tied to the signed revision. `appended-data` gives the zero-based
offset of the first unsigned non-whitespace byte after the last verified PDF
footer. Ordinary incremental revisions remain visible in `modifications`.
The report also identifies when the source dictionary, signed revision, or
final footer cannot be verified.

`VerifyDocumentTimestamps()` checks standalone RFC 3161 timestamps. Each
report includes the asserted time, message-imprint and TSA-signature checks,
byte coverage, later object modifications, and structural findings.

After signing with a full rewrite, save and reopen the signed PDF before
appending validation data or a document timestamp. Incremental saves and DSS
appends apply the document's `LoadLimits` when reading the stored layout.

| Class | Description |
|---|---|
| `doc.Sign(signer, opts?)` / `doc.Certify(signer, opts?)` | Await an approval or DocMDP certification signature. [Protected files](#sign-an-existing-protected-pdf) require an encrypted append. Read the signed bytes with `Save()` or `WriteTo()`. |
| `doc.VerifySignatures(opts?)` | Returns `Promise<SignatureReport[]>` for approval and certification signatures, including [historical Adobe signatures](#verify-historical-adobe-signatures). Reuses the opening credential for [protected revisions](#verify-a-protected-pdf). See [evidence and policy options](#review-signature-evidence-before-editing). |
| `doc.PreviewSignatureEdit(options)` | [Preview an approval signature edit](#clear-an-approval-signature) on a private copy. Returns `Promise<SignatureEditReport>`. |
| `doc.ClearSignature(options)` | Repeat the checks, clear the selected approval in the live form and return `Promise<SignatureEditReport>`. Save incrementally to retain earlier revisions. |
| `doc.PreviewUsageRightsRemoval()` | [Inspect reader rights](#remove-reader-usage-rights) and preview the signature impact. Returns `Promise<UsageRightsReport>`. |
| `doc.RemoveUsageRights(options?)` | Recheck and remove only `/UR` and `/UR3` from catalog permissions. Signed edits require `allowSignedChanges: true`. Returns `Promise<UsageRightsReport>`. |
| `doc.AddValidationData(opts?)` / `doc.AddDocumentTimestamp(tsa, opts?)` | Await an incremental append of validation data or a standalone RFC 3161 timestamp. The stored layout must pass the document's load limits. |
| `doc.VerifyDocumentTimestamps()` | Verify standalone document timestamp imprints and TSA signatures, and report byte coverage and structure. |
| `doc.Signatures` / `doc.DocumentTimestamps` | Read signature fields and standalone document timestamps. |
| `DocMdpPermission` | DocMDP permitted-changes level for a certification signature (PDF 32000-1 §12.8.2.2): the `/P` value in the DocMDP `/TransformParams`. |
| `SignatureScheme` | Signing algorithm (`rsa`, `rsa-pss`, `ecdsa`, or `ed25519`). |
| `CertifyOptions` | Options for Certify: a SignOptions plus the DocMDP permitted-changes level (default `no-changes`). |
| `DocumentTimestampOptions` | Options for AddDocumentTimestamp. |
| `EncryptOptions` | Password encryption options for credentials, algorithm, permissions, and metadata encryption. |
| `doc.Authentication` | Read the [authentication result](#open-encrypted-pdfs) for the opened document. Returns a frozen `DocumentAuthentication`. |
| `DocumentAuthentication` | Read-only `role` of `user`, `owner`, `recipient` or `none`. Only password roles include the boolean `emptyUserPassword`. |
| `Permissions` | PDF permission flags for printing, editing, copying, annotation, forms, accessibility, and assembly. |
| `PubSecEncryptOptions` | Certificate encryption options for recipients, algorithm, permissions, key wrapping, and metadata encryption. |
| `PubSecKeyTransport` | Synchronous RSAES-PKCS1-v1_5 provider that unwraps an AES-128-CBC or AES-256-CBC CMS content key for an addressed recipient. |
| `AsyncPubSecKeyTransport` | Promise-based RSAES-PKCS1-v1_5 provider for `Document.OpenAsync`. |
| `PubSecOaepKeyTransport` | Synchronous RSAES-OAEP provider receiving the validated hash, MGF1 hash, and label. |
| `AsyncPubSecOaepKeyTransport` | Promise-based RSAES-OAEP provider for `Document.OpenAsync`. |
| `PubSecOaepParameters` | Validated SHA-1 or SHA-256 OAEP hash, matching MGF1 hash, and empty label. |
| `PubSecRecipientCert` | Recipient certificate and optional recipient-specific permission flags. |
| `SignOptions` | Signature metadata, subfilter, target field, appearance, timestamp provider, CAdES attributes, placeholder size, and first-write password encryption. |
| `SignatureAppearance` | A visible signature appearance request. |
| `SignatureEditOptions` | Exact full `fieldName` and required `keepField` boolean. Set it to `true` for a reusable blank field or `false` to remove the field and widgets. |
| `SignatureEditReport` | Selected field and retention choice, `allowed`, optional `reason` and `signedRevision`, `historyRetained`, `revisions`, signature and timestamp comparisons and `invalidatedSignatures`. |
| `UsageRightsReport` | Present `keys`, whether the call `removed` them, `requiresApproval`, `allowed`, any refusal `reason`, `revisions`, signature and timestamp comparisons and `invalidatedSignatures`. |
| `SignatureField` | Signature field name, format, byte range and contents. A historical `adbe.x509.rsa_sha1` field can include its signer-first DER `certificates` from `/Cert`. |
| `SignatureFieldInit` | Options for Form.AddSignatureField / Page.AddSignatureField, including an optional `seedValue`. |
| `SignatureReport` | [Separate verdicts](#read-a-signature-report) for integrity, signature validity, chain trust and signer revocation. Includes coverage, changes, permissions and structural findings. Optional evidence fields include `certificatePath`, `revocationChecks`, `cmsRevocation` and `revocationPolicy`. |
| `HostTrustStore` | DER `roots` and optional DER `intermediates` returned by a synchronous or asynchronous `hostTrust` provider. |
| `nodeSystemTrust()` | Read system CA certificates into a `HostTrustStore`. Throws `UnsupportedFeatureError` if [the required Node.js TLS API](#use-host-trust) is unavailable. |
| `nodeRevocationDiscovery(options)` | Build `RevocationDiscoveryOptions` with the Node HTTP(S) transport. Supply `allowedOrigins` and optional discovery limits. |
| `SignatureStructureFinding` | Finding kind, with a zero-based byte offset for unsigned data after the last verified PDF footer. |
| `ShadowAnalysis` | Signed-to-current page appearance findings and signed page numbers that could not be compared. |
| `ShadowFinding` | Signed page number, appearance change kind, and overlay evidence for one finding. |
| `UnsignedAnnotationChange` | A changed annotation or widget's current page, object number, subtype and owning field name when available. |
| `UnsignedContentSummary` | Affected 1-based pages, changed annotations and widgets, and full form field names attributed from `modifications`. |
| `checkRevocation(cert, issuer, material, at?)` | Authenticate the issuer and evaluate evidence at `at`, which defaults to now. Prefer conclusive OCSP, then a fresh, applicable full CRL. |
| `crlStatus` | Look up a serial number in the raw CRL. Use `checkRevocation` for a verified verdict. |
| `ocspStatus` | Look up the raw OCSP status by CertID. Use `checkRevocation` for a verified verdict. |
| `parseCrl` | Parse a bounded DER `CertificateList` (CRL, RFC 5280). |
| `parseOcspResponse` | Parse a bounded DER `OCSPResponse` (RFC 6960). |
| `parseTimeStampRequest` | Parse the message imprint and nonce out of a DER `TimeStampReq`. |
| `buildTimeStampRequest(imprint, hashAlg, opts?)` | A DER RFC 3161 `TimeStampReq` over an already-hashed imprint |
| `buildTimeStampToken(request, signer, opts?)` | Answer a `TimeStampReq` as a TSA would: a signed `TimeStampToken` |
| `extractTimeStampToken(respOrToken)` | A bare `TimeStampToken` from a TSA reply, unwrapping a `TimeStampResp` |
| `parseTstInfo(token)` | The `TSTInfo` a `TimeStampToken` carries |
| `verifyTimestampToken(token, signedValue)` | Check a token's imprint binding and the TSA's own signature |
| `httpTimestampProvider(url, opts?)` | A `TimestampProvider` that POSTs to an RFC 3161 authority over HTTP(S), bounded by a timeout and a response size |
| `readDssCerts` | All certificates embedded in the document's `/DSS` (top-level `/Certs`), DER. |
| `readDssMaterial` | Read the default `/DSS` map by full signature field name, with at most one OCSP response and one CRL per field. For all eligible streams use [merged verification](#combine-revocation-evidence). |
| `verifyCertChain` | Build and validate a path from `leaf` to a trust anchor through `pool` (intermediates from the CMS / `/DSS`). |
| `verifyCrlSignature` | Authenticate the CRL signature, issuer name, and the issuer's CRL signing usage. |
| `verifyOcspSignature` | Verify the signature and ResponderID for the issuer or an OCSP responder it directly authorized. |
| `findIssuer` | Match an issuer cryptographically. This helper returns the target itself when no match is available. |
| `vriKey` | The `/VRI` key for a signature: the uppercase base-16 SHA-1 of its `/Contents` value (the whole signature byte string, padding included). |

#### Remove Reader Usage Rights

Use `RemoveUsageRights` to remove the catalog's `/Perms/UR` and `/Perms/UR3`
without migrating the file or sanitizing other data. Other permission entries,
including `/DocMDP` and private keys, stay intact. If another object shares
the dictionary, it keeps its original entries. Removing the last key drops
`/Perms`. A second call returns `keys: []` and `removed: false`.

For signed input, open the saved bytes and review the projected changes
before approving an incremental update. The caller supplies `approve`.
Declining the change or finding no rights returns the original input.

```ts
import { Document, type UsageRightsReport } from '@asposefoss/pdf';

async function removeReaderRights(
  input: Uint8Array,
  approve: (preview: UsageRightsReport) => Promise<boolean>,
  password?: string,
) {
  const doc = Document.Open(input, { password });
  const preview = await doc.PreviewUsageRightsRemoval();
  if (!preview.allowed) throw new Error(preview.reason);
  if (!preview.keys.length) return input;
  if (preview.requiresApproval && !(await approve(preview))) return input;

  await doc.RemoveUsageRights({ allowSignedChanges: preview.requiresApproval });
  return doc.SaveAsync({ incremental: preview.requiresApproval });
}
```

`keys` lists `UR` and `UR3` when present. Preview leaves `removed` false.
An unsigned edit needs no approval. For a signed or append-only source
with rights, `allowed` describes the preflight and `requiresApproval`
describes the separate consent step. Passing `allowSignedChanges: true`
permits the append only after the method repeats the checks.
For a signed edit, compare `before` with `after` and `timestampsBefore`
with `timestampsAfter`. An early refusal can omit the projected reports.
An incremental save keeps the earlier bytes, including the old rights.
A valid signature can stop covering the whole file. Approval cannot
override certification, a document lock or a failed verification of the
edit. Applying a refused edit throws `UnsupportedFeatureError`.

#### Clear an Approval Signature

Open the saved PDF and select the field by its exact full name. The
example uses an unencrypted input with a signed `Order.Approval` field
and a `signer` credential for the replacement approval. Preview
performs an incremental save on a private copy and reopens it to check
the other signatures and document timestamps. An approval can remain
valid while its `coversWholeFile` changes to `false` because the new
revision follows the signed bytes.

```ts
import { Document } from '@asposefoss/pdf';

const doc = Document.Open(signedBytes);
const edit = { fieldName: 'Order.Approval', keepField: true };
const preview = await doc.PreviewSignatureEdit(edit);
if (!preview.allowed) throw new Error(preview.reason);

console.log(preview.signedRevision, preview.revisions, preview.invalidatedSignatures);
for (const other of preview.after ?? []) {
  console.log(other.name, other.integrity, other.signature, other.coversWholeFile);
}

await doc.ClearSignature(edit);
const clearedBytes = await doc.SaveAsync({ incremental: true });
const reusable = Document.Open(clearedBytes);
console.log(reusable.Signatures.find(s => s.name === edit.fieldName)?.isSigned); // false
await reusable.Sign(signer, { fieldName: edit.fieldName });
const signedAgain = reusable.Save();
```

With `keepField: true`, the edit removes the signature value, default
value, appearance and appearance state from the field and widget. It
keeps the name, page, rectangle and seed constraints. To place a new
visible appearance, use the same zero-based page and rectangle in
`Sign`. With `keepField: false`, the edit removes the field and its
widgets from the current form.

**Earlier revisions still contain the original signature.** The report's
`revisions` lists the original revision boundaries, oldest first.
`signedRevision` is the selected signature's zero-based revision index
when known. `historyRetained` describes the incremental save shown above.
Clearing a signature does not erase historical bytes. A standalone rewrite
can invalidate other signatures.

`before` and `after` contain [signature reports](#read-a-signature-report)
with the default verification settings. `timestampsBefore` and
`timestampsAfter` cover document timestamps. `invalidatedSignatures`
names other signatures or timestamps lost or invalidated by the simulated
edit. The selected approval disappears from the current verification
results. Save and reopen before verifying or signing the edited document.

Start with a freshly opened PDF without unsaved changes. Preview returns
`allowed: false` and a `reason` on a policy refusal. Early refusals can
omit the projected reports. `ClearSignature` reruns the checks and throws
`UnsupportedFeatureError` on refusal. The edit refuses certification,
document locks, locks covering the target and removal of an approval that
would release its own field lock. It also refuses timestamps, ambiguous
or read-only fields, shared or inherited signature values and uncertain
signed revisions. Retention requires one widget on a page. An omitted
`keepField` throws `TypeError`.

#### Use host trust

By default, verification leaves `chain` unchecked and reads no host store.
Pass `trustAnchors` for configured DER certificates, `hostTrust` for host
certificates, or both. A trusted report identifies the successful anchor
in `trustSource`. A `'configured'` path takes precedence over a `'host'` path.
An empty host store without a matching configured anchor gives an
`'untrusted'` verdict for a resolved signer.

```ts
import { Document, nodeSystemTrust } from '@asposefoss/pdf';

const doc = Document.OpenFile('signed.pdf');
try {
  const reports = await doc.VerifySignatures({ hostTrust: nodeSystemTrust });
  for (const report of reports) console.log(report.chain, report.trustSource);
} finally {
  doc.Close();
}
```

`nodeSystemTrust` reads CA certificates through
[`tls.getCACertificates('system')`](https://nodejs.org/api/tls.html#tlsgetcacertificatestype).
Node.js introduced this API in 22.15.0 and 23.10.0. It is also available
in Node.js 24 and later. On earlier releases within the supported range,
`nodeSystemTrust` throws `UnsupportedFeatureError`. You can still supply
`trustAnchors` or a custom `hostTrust` provider.

`nodeSystemTrust` leaves TLS defaults unchanged. System CA selection
varies by platform. Choose this provider only if those CAs are
appropriate for PDF signing in your application.

A custom `hostTrust` function may return `{ roots, intermediates }`
synchronously or as a promise. Supply DER certificates. Only `roots`
are trust anchors. Optional `intermediates` help build paths and identify
revocation issuers. Host certificates never count as embedded validation
evidence. Verification reads the provider once per call with signed
fields and propagates provider errors.

`trustSource` is absent unless the path is trusted. A successful path
can still have `revocation: 'unchecked'`. Selecting a host store leaves
[endpoint discovery](#discover-revocation-endpoints) disabled by default.

#### Evaluate Revocation Evidence

Choose which certificates to check independently of where the evidence
comes from. These options can be combined.

| Goal | Option | Effect |
|---|---|---|
| Inspect signer status | Default | `revocation` describes the signer. Intermediate rows stay `unchecked`. |
| Inspect intermediate results too | `checkIntermediates: true` | Evaluate intermediates on a trusted path without requesting an aggregate verdict. |
| Require every non-anchor certificate to pass | [`revocationPolicy: { coverage: 'complete' }`](#require-complete-revocation-coverage) | Enable intermediate checks and read `revocationPolicy.satisfied`. |
| Evaluate several sources for each checked pair | [`mergeRevocationEvidence: true`](#combine-revocation-evidence) | Include CMS archives and all eligible DSS streams. This option alone keeps signer-only checks. |

By default the verifier uses the first OCSP response and first CRL from
the signature's `/DSS/VRI` entry. If the entry is absent, it uses the
document-wide arrays. Supplying `offline`, even an empty map, replaces
that selection unless you enable merging. The keys are full field names.
Values contain DER `ocsp` or `crl` bytes, or both. DSS certificates remain
available for path building.

With a matched issuer, `getOCSP` and `getCRL` can supply missing methods.
Both callbacks can run before the first verdict is known. To keep the
operation offline, use local callbacks or omit them and leave
[`revocationDiscovery`](#discover-revocation-endpoints) unset.

```ts
const reports = await doc.VerifySignatures({
  trustAnchors: [issuerDer],
  at: evaluationDate,
  offline: new Map([['Approval', { ocsp: responseDer }]]),
});
for (const report of reports) console.log(report.name, report.chain, report.revocation);
```

In this example, the application has selected `issuerDer` as a trust anchor.
The evaluation date applies to revocation evidence. A verified timestamp can
provide a separate time for certificate validity checks.

To check intermediates on a trusted path, pass `checkIntermediates: true`
and supply a callback that can return evidence for each certificate and
issuer. By default, the field-name map and embedded `/DSS` material only
apply to the signer. Endpoint discovery is always signer-only.

```ts
const reports = await doc.VerifySignatures({
  trustAnchors: [rootDer],
  checkIntermediates: true,
  getCRL: (certificate, issuer) => lookupCrl(certificate, issuer),
});
for (const report of reports) {
  for (const check of report.revocationChecks ?? []) {
    console.log(report.name, check.certificate, check.issuer, check.at, check.status, check.evidence);
  }
}
```

`revocation` always describes the signer. It can be `good` while an
intermediate is `revoked` or `unchecked`. By default, intermediate rows
remain `unchecked`. Without path validation, only the signer has a row.
A directly trusted signer has an empty list and keeps its signer verdict.
An unresolved issuer is `undefined`. Each evidence entry records the method
(`ocsp` or `crl`), source (`offline`, `dss`, `callback`, `discovery` or
a [CMS location](#inspect-revocation-material-inside-cms)) and status.
An empty evidence list means no material or discovery attempt was
evaluated for that certificate.

An authenticated, applicable response can establish `'good'` or `'revoked'`.
Individual inputs are limited to 512 KiB per OCSP response and 4 MiB per CRL.
Stale, damaged or inapplicable evidence can leave the result `'unknown'`.
`'unchecked'` means no status check was established. Neither inconclusive
value establishes a good status. By default a conclusive OCSP response takes priority
over a CRL. The raw `ocspStatus` and `crlStatus` helpers look up entries.
Use `checkRevocation` to authenticate evidence for a specific certificate
and issuer.

#### Combine Revocation Evidence

Set `mergeRevocationEvidence: true` to check the signature's CMS archives,
its DSS validation entry, document-wide DSS streams and the caller's
`offline` entry together. The [local review example](#review-signature-evidence-before-editing)
shows how to find the accepted proof for each pair.

Each checked certificate uses its own issuer and evaluation time. A
claimed signing time cannot establish freshness. The verifier checks
each distinct DER input once per method and pair. `sha256` identifies
the bytes in lowercase hex. Identical copies share one entry, with
additional sources listed in `alsoFrom`.

An authenticated `revoked` result wins over `good`, including across
methods. Stale, forged or unrelated inputs cannot override a conclusive
proof. For equal results, the first proof wins. The verifier considers
OCSP before CRLs, then within each method checks `offline`, `dss`,
`signedData`, `adobe` and `callback` in order. Only the winning proof
has `accepted: true`. Inconclusive checks have no accepted proof.

Merged mode calls each supplied, allowed fetcher for each checked pair
with a matched issuer, even if embedded evidence exists. Omit network
callbacks and `revocationDiscovery` for offline verification. Opt-in
discovery runs only for eligible signers still missing a conclusive result.
Method restrictions apply throughout. A merged DSS collection exceeding
64 streams or 8 MiB of decoded evidence per signature raises `PdfParseError`.

#### Require Complete Revocation Coverage

Set `revocationPolicy.coverage` to `'complete'` to require a good result
for every certificate below the selected trust anchor. This enables
intermediate checks even if `checkIntermediates` is false. Use callbacks
that can supply evidence for each issuer pair. They can read a local cache.
With [merged evidence](#combine-revocation-evidence), intermediates can
also use CMS, DSS and field-keyed inputs. Discovery remains signer-only.

```ts
const reports = await doc.VerifySignatures({
  trustAnchors: [rootDer],
  at: evaluationDate,
  revocationPolicy: { coverage: 'complete', method: 'crl' },
  getCRL: (certificate, issuer) => lookupCrl(certificate, issuer),
});

for (const report of reports) {
  const policy = report.revocationPolicy;
  console.log(report.name, report.revocation, policy?.status);
  if (!policy?.satisfied) {
    for (const check of report.revocationChecks ?? []) {
      if (check.status !== 'good') console.log(check.certificate, check.status, check.at);
    }
  }
}
```

For a trusted path with one intermediate, the signer and policy can give
different answers.

| Signer | Intermediate | Complete status | `satisfied` |
|---|---|---|---|
| Good | Good | `good` | `true` |
| Good | Revoked | `revoked` | `false` |
| Good | Unknown (stale or wrong issuer) | `unknown` | `false` |
| Good | Unchecked (missing) | `unchecked` | `false` |

A revoked certificate takes priority, followed by an unknown result
and then a missing check. Complete coverage requires a trusted path
with at least one non-anchor certificate. A good signer on an untrusted
or unchecked path, or a signer trusted directly as an anchor, cannot
establish that coverage. Its good signer result gives an `unknown`
complete status.

Choose `method: 'ocsp'` or `'crl'` to restrict the evidence evaluated,
the callbacks invoked and the endpoints contacted. The default `'either'`
allows both methods. Ordinary verification stops on a conclusive OCSP
result. Merged verification compares both methods, so an authenticated
CRL reporting revocation can outweigh a good OCSP response. The policy
alone never enables network discovery.

Use `coverage: 'signer'` to apply the policy only to the signer. Omitting
`revocationPolicy` leaves the policy result absent. In every mode,
`report.revocation` describes the signer. Check integrity, signature
validity and chain trust separately from the policy result.

#### Inspect Revocation Material Inside CMS

A PDF can carry revocation material inside a signature even when it has
no `/DSS`. `VerifySignatures` exposes the supported inputs in
`report.cmsRevocation`. Each entry contains a copy of the original DER
and identifies where the parser found it.

| `source` | Location | Bytes |
|---|---|---|
| `signedData` | [CMS SignedData](https://www.rfc-editor.org/rfc/rfc5652.html#section-10.2.1) revocation choices | `crl` |
| `adobe` | [RevocationInfoArchival](https://opensource.adobe.com/dc-acrobat-sdk-docs/standards/pdfstandards/pdf/PDF32000_2008.pdf#page=484) signed attribute, OID `1.2.840.113583.1.1.8` | `crl` or a complete `ocsp` response |

These are unverified inputs. By default, extraction leaves `revocation`
and `revocationChecks` unchanged. [Merge them](#combine-revocation-evidence)
to include them in verification. CMS evidence alone never establishes
the presence of a DSS for PAdES classification. To check a
candidate against a certificate and issuer, pass it to `checkRevocation`
at the intended evaluation time. For example, to inspect a trusted path
on a signature with valid integrity and signature bytes, use the following.

```ts
import { checkRevocation } from '@asposefoss/pdf';

const reports = await doc.VerifySignatures({ trustAnchors: [rootDer], at: evaluationDate });
for (const report of reports) {
  if (report.integrity !== 'valid' || report.signature !== 'valid' || report.chain !== 'trusted') continue;
  for (const pair of report.revocationChecks ?? []) {
    if (!pair.issuer) continue;
    for (const input of report.cmsRevocation ?? []) {
      const result = checkRevocation(pair.certificate, pair.issuer, input, pair.at);
      console.log(report.name, input.source, input.crl ? 'crl' : 'ocsp', result.status);
    }
  }
}
```

Different inputs can concern different certificates. Stale, forged or
unrelated evidence can return `unknown`. The example prints individual
results and leaves conflict resolution to the caller.

The parser ignores unsupported choices and unsigned copies of the Adobe
attribute. It omits ambiguous groups and returns no collection if the
signature exceeds 64 archival items or 8 MiB of archival data. Individual
CRLs and OCSP responses also have the [revocation limits](#evaluate-revocation-evidence).

#### Discover revocation endpoints

`VerifySignatures` makes zero discovery requests by default. Set
`revocationDiscovery` with exact allowed origins and a Node or custom
`RevocationTransport` to enable discovery for signers with valid signatures,
intact PDF digests, and cryptographically matched issuers. Discovery starts
only when [the selected evidence](#evaluate-revocation-evidence) leaves
revocation unknown or unchecked. Discovery skips methods excluded by the
[revocation policy](#require-complete-revocation-coverage). By default it
tries allowed OCSP endpoints with a DER POST, followed by CRL GET
requests for direct, unrestricted distribution points. [OCSP HTTP profile](https://www.rfc-editor.org/rfc/rfc6960.html#appendix-A) · [CRL distribution points](https://www.rfc-editor.org/rfc/rfc5280.html#section-4.2.1.13)

```ts
import { nodeRevocationDiscovery } from '@asposefoss/pdf';

const reports = await doc.VerifySignatures({
  trustAnchors,
  revocationDiscovery: nodeRevocationDiscovery({
    allowedOrigins: ['https://status.example.test'],
    timeoutMs: 3000,
  }),
});
```

Each entry in `allowedOrigins` specifies a scheme, host and optional port.
A subdomain or a different port needs its own entry. This list controls
where requests can go. Configure [certificate trust](#use-host-trust)
separately.

The Node adapter requires public DNS answers and connects directly to the
first approved address, retaining the hostname for TLS and HTTP. It rejects
redirects and compressed responses. Requests can disclose certificate
identifiers to allowed responders. List only origins you intend to contact.

For a custom connection policy, pass `{ allowedOrigins, transport }` directly
as `revocationDiscovery`. Your transport must enforce public
destinations on the actual connection after DNS resolution, disable redirects,
honor the supplied `AbortSignal`, and stream decoded bytes in bounded chunks.
Return the HTTP `status`, effective response `url`, and a decoded
`AsyncIterable<Uint8Array>` as `body`. Set `redirected` when applicable.
Discovery rejects URL credentials, IP
literals, local hostnames, and origin changes. Set `allowHttp: true` to enable
HTTP for an explicitly listed origin.

`RevocationDiscoveryOptions` defaults to 10 seconds, eight attempts, two
concurrent attempts, 512 KiB per OCSP response and 4 MiB per CRL. Lower these
limits with `timeoutMs`, `maxRequests`, `maxConcurrency`, `maxOcspBytes`, and
`maxCrlBytes`. The library authenticates every returned response before using
it. An unsuccessful attempt with no other conclusive evidence yields
`unknown`. The download changes only the revocation verdict.

### AI

| Method | Result |
|---|---|
| `doc.RecognizeText(engine, opts?)` | `Promise<RecognizeTextReport>` with [positioned text](#recognize-text-on-scanned-pages). Accepts an `OcrEngine` and `RecognizeTextOptions`. |
| `doc.MakeSearchable(engine, opts?)` | `Promise<MakeSearchableReport>`. Adds [invisible text](#make-scanned-pages-searchable) using an `OcrEngine` and `MakeSearchableOptions`. |
| `doc.Summarize(model, opts?)` | `Promise<SummarizeResult>` for [selected pages](#summarize-selected-pages). Accepts an `AiModel` and `SummarizeOptions`. |
| `doc.Ask(model, question, opts?)` | `Promise<AskResult>` with [the answer and excerpts](#check-an-answer-against-the-excerpts). Accepts an `AiModel`, a nonblank string and `AskOptions`. |
| `doc.GenerateAltText(model, opts?)` | `Promise<AltTextReport>`. Writes [figure descriptions](#write-and-review-alternative-text) using an `AiModel` and `AltTextOptions`. |

| Function or type | Description |
|---|---|
| `openAiModel(baseUrl, opts)` | Returns an [`AiModel`](#connect-an-ai-model) that posts to `<baseUrl>/chat/completions` using built-in `fetch`. |
| `OpenAiModelOptions` | Required `model`. Optional `apiKey`, `headers`, `temperature`, `timeoutMs` (120,000), `maxResponseBytes` (4 MiB) and `maxRetries` (2). |
| `OcrEngine` | Implement `recognize(image, { signal })` returning `Promise<OcrSpan[]>`. The document methods pass a PNG image. |
| `OcrImage` | A rendered page handed to an `OcrEngine`: PNG or JPEG `bytes`, `mediaType`, and its `width` and `height` in pixels. |
| `OcrSpan` | One recognized run of text — a word or a line — with its `box` `[x0, y0, x1, y1]` in image pixels, origin top-left. |
| `PositionedOcrSpan` | Recognized text with its clipped pixel box and its four corners in PDF user space. |
| `RecognizeTextOptions` | Page selection, force, DPI, abort signal and per-page callback for read-only OCR. |
| `RecognizeTextPage` | Page number, status, optional reason, joined text, positioned spans and discarded span count. |
| `RecognizeTextReport` | Result of `doc.RecognizeText(engine, options?)`, with one record per selected page in page order. |
| `MakeSearchableOptions` | Options for `MakeSearchable`: `pages`, `force` (OCR pages that already have text), `dpi` (default 200), `signal`, `onPage`. |
| `MakeSearchablePage` | One page's outcome: `status` `ocr`, `skipped` (`reason: 'has-text'`) or `failed` (`reason` the error), with `spans` written and `dropped`. |
| `MakeSearchableReport` | What `MakeSearchable` did: one `MakeSearchablePage` per selected page. |
| `parseHocr(source, image?, limits?)` | Read one hOCR string or UTF-8 byte array into `OcrSpan[]` in document order. Supply `{ width, height }` to scale the page box to image pixels. Defaults to source coordinates and `LoadLimits.defaults`. |
| `hocrEngine(recognize, limits?)` | Adapt a synchronous or asynchronous `recognize(image, { signal })` callback returning one page of hOCR to an `OcrEngine`. Optional `LoadLimits` apply to each result. |
| `aiOcrEngine(model, opts?)` | Returns an `OcrEngine` that asks a vision model for lines on a 0–1000 grid and scales boxes to pixels. Both document workflows report malformed replies as failed pages. |
| `AiOcrOptions` | Options for `aiOcrEngine`: a `language` hint for the prompt, and `maxTokens` (default 4096). |
| `AiUsage` | `inputTokens` and `outputTokens` summed across replies that report usage. |
| `SummarizeOptions` | `pages`, final-call `instructions`, `maxInputChars` (packing budget, default 48,000, minimum 4,000) and `signal`. |
| `SummarizeResult` | Summary `text`, number of model `requests` and optional `usage`. |
| `AskOptions` | `pages`, `maxInputChars` (default 48,000, minimum 4,000), `maxChunks` (default 8, minimum 1) and `signal`. |
| `AskExcerpt` | One passage sent to the model, with its one-based `page` and `text`. |
| `AskResult` | Model `answer` and `found` flag, filtered `pages` (empty if `found` is false), ranked `excerpts` and optional `usage`. |
| `AltTextOptions` | `pages` (tagged documents only), `overwrite` (default false), `language`, `autoTag` (default true), `signal` and `onFigure`. |
| `AltTextFigure` | One-based `page` and `status` of `described` (with `alt`), `decorative`, `skipped` or `failed` (with `reason` for the last two). |
| `AltTextReport` | Recorded `figures`, number of model `requests` and optional `usage`. A shared untagged image stream gets one record. |
| `AiModel` | Implement `complete(req: AiRequest): Promise<AiResponse>` to supply a provider. |
| `AiRequest` | `messages` and optional `schema: { name, schema }`, `maxTokens` and `signal`. The built-in client accepts schema names of 1–64 ASCII letters, digits, underscores or hyphens. |
| `AiResponse` | Reply `text` and optional `usage` with input and output token counts. |
| `AiMessage` | One chat message: a `role` (`system`, `user`, `assistant`) and string or part-list `content`. |
| `AiContentPart` | One part of a message: `{ type: 'text', text }`, or `{ type: 'image', bytes, mediaType }` with PNG or JPEG bytes — never a URL. |
| `AiServiceError` | The service failed or returned an unusable reply. Optional `status` gives the HTTP error code when available. |

### Structure

| Class | Description |
|---|---|
| `OutlineDest` | An outline or link target: an explicit page, or a named destination. |
| `OutlineView` | A PDF 32000-1 §12.3.2.2 destination view. |
| `AddTOCResult` | The outcome of drawTOC / `page.AddTOC`. |
| `NamedDest` | A destination given by name, resolved by the viewer through the document's named-destination tables rather than at write time. |
| `NamedDestination` | A named destination: a name plus its resolved target. |
| `OutlineItem` | A [bookmark](#read-and-write-outlines-bookmarks) with a title, optional children and an optional target. Choose `Action` or `Dest` for a new target. |
| `JavaBookmarkXmlOptions` | Set `allowLoss: true` to accept [Java bookmark conversions](#exchange-bookmarks-with-java) for one call. |
| `JavaBookmarkXmlLoss` | `title`, `reason` and 1-based sibling `path` relative to the exchanged tree. An empty path denotes the root. |
| `JavaBookmarkXmlExportResult` | `losses` and optional `xml`. By default a loss withholds the XML string. |
| `JavaBookmarkXmlImportResult` | `losses` and `imported`, the number appended including descendants. By default any loss blocks the whole append. |
| `CSharpBookmarkXmlOptions` | Defaults to withholding XML or appending nothing on conversion loss. Set `allowLoss: true` to accept the [reported losses](#exchange-bookmarks-with-csharp). |
| `CSharpBookmarkXmlLoss` | Title, 1-based sibling path and reason for a conversion loss. |
| `CSharpBookmarkXmlExportResult` | Loss report and XML text when export proceeds. |
| `CSharpBookmarkXmlImportResult` | Loss report and number of appended bookmarks, including descendants. |
| `CppBookmarkXmlOptions` | Set `allowLoss: true` to accept [C++ bookmark conversion losses](#exchange-bookmarks-with-cpp) for one call. |
| `CppBookmarkXmlLoss` | Title, 1-based sibling path and reason for a loss. An empty path refers to the document root. |
| `CppBookmarkXmlExportResult` | `losses` and optional ASCII `xml` with numeric Unicode references in titles and attributes. |
| `CppBookmarkXmlImportResult` | Loss report and number of appended bookmarks, including descendants. |
| `BookmarkHtmlOptions` | Required `pdfHref`, `title` (default `'Bookmarks'`) and [`externalUris`](#export-a-bookmark-index) (`'none'` by default, `'https'` or `'http-https'`). |
| `BookmarkHtmlWarning` | Bookmark `title`, 1-based sibling `path` and `reason` the target was left unlinked. |
| `BookmarkHtmlResult` | Standalone `html` string and `warnings` in outline order. |
| `PageDest` | A page destination: 1-based page number plus an optional view. |
| `TOCEntry` | One row of a table of contents. |
| `TOCOptions` | Options for AddTOC. |
| `PDF17_NS` | The PDF 1.7 standard structure namespace URI (ISO 32000-2 14.8.6) — the one an element stating no `/NS` is in |
| `PDF20_NS` | The PDF 2.0 standard structure namespace URI |
| `MATHML_NS` | The MathML namespace URI |

### Text

| Class | Description |
|---|---|
| `GlyphEvent` | Positioned glyph with source operator, original `code`, `byteStart`, `byteLen`, composite `cid` (0 for simple fonts), `advance` and optional `vertical` and fill `color` (RGB bytes, absent for black). Search hits carry `inferred: true` when the character came from outline matching. |

#### Detailed Member Reference

The tables below are the library's own, more granular member-by-member reference — every public
method and property grouped by the object it belongs to, each with a one-line description.

| Member | Description |
|---|---|
| `Document.New(format?)` | Create a document from scratch: zero pages, or one page of `format` |
| `Document.Open(buf, opts?)` | Parse a `Uint8Array` with automatic [damaged-file recovery](#check-and-repair-a-salvaged-document) under the supplied load limits. |
| `doc.recovery` | `RecoveryReport` when the reader needed recovery, including partial object streams. Otherwise `undefined`. |
| `Document.Preflight(buf, opts?)` | Inspect the original PDF structure under optional load limits before recovery. |
| `Document.OpenAsync(buf, opts?)` | Parse PDF bytes and await a PubSec recipient key provider when supplied. |
| `Document.OpenFile(name, opts?)` | Parse a PDF from disk. Regular files of 64 MiB or more use [seekable reads](#read-and-write-large-pdfs). `OpenOptions.limits` still applies. |
| `doc.Close()` | Release the input descriptor after the last operation. Safe to repeat. Unloaded file ranges become unavailable. |
| `splitPdfFile(inputPath, outDir, opts?)` | Write `page-N.pdf` files in order and return `Promise<string[]>`. See [partial batches](#handle-partial-batches). |
| `mergePdfFiles(inputPaths, outputPath, opts?)` | [Merge regular files](#merge-pdf-files-on-disk) in order and atomically publish the output. Eligible merges copy file ranges directly. Returns `Promise<void>`. |
| `MergePdfFileOptions` | Shared input credentials and limits, full-save options, cancellation, progress and overwrite policy. [`recalculate`](#recalculate-form-fields-on-save) runs once on the merged output. `incremental` is unsupported. |
| `readMetadataFile(inputPath)` | A PDF's `/Info` metadata, read from disk |
| `updateMetadataFile(inputPath, outputPath, update, opts?)` | Merge metadata. An undefined field keeps its value and a null field deletes it. |
| `clearMetadataFile(inputPath, outputPath, opts?)` | Clear the current Info dictionary and catalog XMP. [Earlier revisions](#save-a-reopened-signed-pdf) can still contain both. |
| `FileOutputOptions` | [Node helper destination policy](#use-file-based-helper-methods). `overwrite` defaults to `true`. Use `false` for exclusive creation with hard links. |
| `savePageImageFile(inputPath, pageIndex, outPath, opts?)` | Render a zero-based page index to a file. Set `opts.format` explicitly for [formats other than PNG](#choose-a-raster-output-format). |
| `saveImagesFile(inputPath, outDir, opts?)` | [Write distinct encoded pictures](#export-embedded-images-to-files). Resolves to `{ written, skipped }`. [Write failures](#handle-partial-batches) and resource limits reject the call. |
| `saveMarkdownFile(inputPath, outPath, options?)` | Returns `Promise<string[]>` with the Markdown path first. Set `images: 'external'` to [write image files](#export-pdf-to-markdown) too. Accepts `overwrite`. |
| `saveDocxFile(inputPath, outPath, opts?)` | Export to a `.docx` |
| `exportFdfFile(pdfPath, fdfPath, opts?)` / `exportXfdfFile(pdfPath, xfdfPath, opts?)` | Write FDF or XFDF. Pass [`respectNoExport: true`](#exclude-fields-from-form-data-exports) to skip flagged fields. |
| `importFdfFile(pdfPath, fdfPath, outPath?, opts?)` / `importXfdfFile(pdfPath, xfdfPath, outPath?, opts?)` | Import FDF or XFDF values. The default destination is `pdfPath`. Use a fresh path for [exclusive creation](#create-a-file-only-if-the-name-is-free). |
| `exportXmlFile(pdfPath, xmlPath, opts?)` / `importXmlFile(pdfPath, xmlPath, outPath?, opts?)` | Export AcroForm XML with optional `respectNoExport`. Import defaults to updating `pdfPath`. |
| `exportJsonFile(pdfPath, jsonPath, opts?)` / `importJsonFile(pdfPath, jsonPath, outPath?, opts?)` | Export JSON with optional `respectNoExport`. Import defaults to updating `pdfPath`. |
| `htmlFileToPdf(inputPath, outPath, opts?)` | [Decode an HTML file](#supply-html-resources-and-controls) and write the paginated PDF. By default, resolves relative `<img src>` paths within the input directory. Returns `{ skipped, unsupported }` asynchronously. |
| `textFileToPdf(inputPath, outPath, opts?)` | [Import literal text](#render-plain-text) into a new PDF. Returns `Promise<void>`. Rejects malformed bytes and missing glyphs. |
| `docxFileToPdf(inputPath, outPath, opts?)` | [Import a WordprocessingML package](#render-a-word-document) and write a PDF. Returns `Promise<{ skipped: DocxSkipped[] }>`. |
| `SaveImagesOptions` | `SaveImageOptions` with `overwrite` (default true). Set it to false to reject occupied names. |
| `SaveImagesSkipped` | Zero-based `page`, resource `name` and `reason` for an encoding failure. |
| `HtmlFileOptions` | HTML and Flow options, file output options, a title override and an input encoding override. |
| `DocxFileOptions` | `DocxFlowOptions`, `FlowOptions`, file output controls and optional nonempty `title`. |
| `PlainTextOptions` | Page format/margins, font, size, leading, RGB color, tab width, title and operation controls for `doc.AddPlainText` |
| `TextFileOptions` | Plain-text layout, `encoding` and `overwrite`. Supply a Standard-14 `font` or embedded `fontData` bytes, never both. |
| `Document.Merge(...docs)` | Create an independent `Document` with [bookmarks, destinations, attachments](#check-bookmarks-and-attachments-after-merging), editable fields and [compatible XFA packets and page masters](#merge-compatible-xfa-forms). The first input supplies XMP and opening settings. |
| `doc.loadLimits` | The `LoadLimits` the document was opened under — the caller's, else `LoadLimits.defaults` |
| `doc.Pages` | `Page[]` in document order |
| `doc.GetStructTree()` / `doc.CreateStructTree()` / `doc.IsTagged` | Read the structure root (or `null`), create or reuse it and mark the document tagged, or inspect the catalog's tagged flag. |
| `doc.ToXml()` | Return [logical XML](#export-tagged-pdf-structure-as-xml) as a string with authored roles, direct attributes and marked text in reading order. Throws `UnsupportedFeatureError` when the structure tree is absent. |
| `doc.ValidatePdfA(level, options?)` / `doc.ValidatePdfX(level, options?)` / `doc.ValidatePdfUa(part?, options?)` | Read-only checks for the requested standard, including [PDF/A-4](#validate-and-convert-pdfa-4). Inspect `Errors`, `Warnings` and `Passed` on the returned `ValidationReport`. PDF/UA defaults to part 1. |
| `doc.ConvertToPdfA(level, options?)` / `doc.ConvertToPdfX(level, options?)` / `doc.ConvertToPdfUa(options?)` | Apply repairs in place and revalidate. The `ConversionReport` lists applied repairs and unresolved errors. [Save and validate the output](#validate-and-convert-pdfa-4). |
| `doc.FlattenTransparency(options?)` | Rasterize eligible selected pages at the requested DPI and return affected page numbers and skip reasons. Searchable text is retained by default. |
| `doc.Validate(options?)` / `doc.Repair()` | Check the page tree's structural integrity → `ValidationReport`; fix what it reports in place → the `ValidationIssue[]` it fixed (`[]`, touching nothing, on a sound document) |
| `doc.ValidateNavigation(options?)` | Audit local links, bookmarks, named destinations and action chains. Returns a `ValidationReport` with a stable `rule` and source `path` for each finding. |
| `doc.PreviewTextLinks(options?)` / `doc.ApplyTextLinks(options?)` | Preview or apply link annotations over existing text. Both return a `TextLinkReport`. |
| `doc.AddPage(source?)` / `doc.InsertPage(at, source?)` | Append/insert a blank page (A4, or a `PageFormat` size), or a copy of a `Page` source |
| `doc.RemovePage(numberOrPage)` | Remove a page |
| `doc.Reorder(order)` | Permute pages (1-based) |
| `doc.Split(options?)` | One single-page `Document` per page |
| `doc.ExtractPages(numbers, options?)` | Copy 1-based pages in the given order, including repeats. Explicit self-links stay on their copy. Other primary local links, named destinations and bookmarks target the first copy of their page. Omitted targets are removed. A bookmark with surviving children stays as a heading. Nonlocal bookmark actions can carry scalar operands and flat arrays of scalars. |
| `doc.Append(other, options?)` / `doc.InsertPages(at, other, options?)` | Copy pages and their editable AcroForm fields, using the same field naming policy as `Document.Merge`. |
| `doc.GetOutlines()` / `doc.SetOutlines(items)` | Read / replace the bookmark tree (`OutlineItem[]`) |
| `doc.ExportJavaBookmarkXml(options?)` | Return `JavaBookmarkXmlExportResult` for a [Java bookmark tree](#exchange-bookmarks-with-java) with titles, hierarchy and page numbers. |
| `doc.ImportJavaBookmarkXml(xml, options?)` | Append [Java XML](#exchange-bookmarks-with-java) text or UTF-8 bytes after existing bookmarks. Returns `JavaBookmarkXmlImportResult`. |
| `doc.ExportCSharpBookmarkXml(options?)` | Return `CSharpBookmarkXmlExportResult` with `losses` and optional UTF-8 XML text for C# `PdfBookmarkEditor`. |
| `doc.ImportCSharpBookmarkXml(xml, options?)` | Append nested C# bookmarks from text, UTF-8 bytes or declared Latin-1 bytes. Returns `CSharpBookmarkXmlImportResult` with `imported` and `losses`. |
| `doc.ExportCppBookmarkXml(options?)` | Return `CppBookmarkXmlExportResult` with `losses` and optional XML preserving styles, named destinations and URI actions. |
| `doc.ImportCppBookmarkXml(xml, options?)` | Append [C++ bookmarks](#exchange-bookmarks-with-cpp) from a string or `Uint8Array`. Resolve pages and names in this PDF. Returns `CppBookmarkXmlImportResult` with `imported` and `losses`. |
| `doc.ExportBookmarkHtml(options)` | Return a standalone [HTML index](#export-a-bookmark-index) and warnings as `BookmarkHtmlResult`. Pass `BookmarkHtmlOptions` with the PDF URL. |
| `doc.ResolveEmbeddedDestination(action)` | Follow a [`GoToEmbeddedAction`](#inspect-an-embedded-pdf-destination) through in-memory attachments under the document's load limits. Returns `EmbeddedDestinationResult`. |
| `doc.GetPageLabels()` / `doc.SetPageLabels(labels)` / `doc.PageLabelFor(i)` | Read / replace `/PageLabels` (`PageLabel[]`); resolve a 0-based page index to its label |
| `doc.GetNamedDestinations()` / `doc.SetNamedDestination(name, dest)` / `doc.RemoveNamedDestination(name)` | Read / upsert / delete named destinations (`NamedDestination[]`) |
| `doc.GetOpenAction()` | Read the [catalog opening behaviour](#set-document-open-behaviour-and-document-level-javascript) as `OpenAction`. Absent and unsupported entries return `undefined`. |
| `doc.SetOpenDestination(dest)` / `doc.SetOpenAction(action)` / `doc.RemoveOpenAction()` | Replace the single opening entry with a 1-based page destination (default Fit) or a `PdfAction`, or remove it. |
| `doc.GetJavaScripts()` | Return `DocumentJavaScript[]` sorted by name. Skips entries that cannot be read as JavaScript actions. |
| `doc.SetJavaScript(name, script)` / `doc.RemoveJavaScript(name)` | Insert or replace a named script. Removal returns true if the name existed. |
| `doc.GetViewerPreferences()` / `doc.SetViewerPreferences(update)` | Read stated `ViewerPreferences` or merge a validated `ViewerPreferencesUpdate`. See [window and print settings](#set-viewer-preferences). |
| `doc.PageMode` / `doc.PageLayout` | [Initial mode and layout](#set-page-mode-and-page-layout). Read missing entries as `undefined` and assign `null` to delete. |
| `doc.GetAttachments()` / `doc.AddAttachment(name, bytes, opts?)` / `doc.RemoveAttachment(name)` | Read / upsert / delete document-level embedded files (`Attachment[]`, lazy `GetBytes()`) |
| `doc.GetAssociatedFiles()` | Embedded files in catalog `/AF` order, once per file specification. |
| `doc.ExportAttachmentArchive()` / `doc.ImportAttachmentArchive(bytes, options?)` | Write a versioned attachment ZIP or import it and return filespec counts. |
| `doc.ReadHybridInvoice()` | Read a Factur-X or ZUGFeRD envelope as a `HybridInvoice`, or `undefined` when absent. |
| `doc.BuildHybridInvoice(xml, options?)` | Assemble or replace the embedded invoice and return the saved bytes, PDF/A-3 level and validation report. |
| `doc.GetCollection()` / `doc.SetCollection(settings)` / `doc.RemoveCollection()` | Read / write / remove the `/Collection` portfolio (schema, view, sort, initial file) |
| `attachment.GetField(name)` / `attachment.SetField(name, value)` / `attachment.RemoveField(name)` | Per-file portfolio custom field values (`/CI`); value is `string \| number \| Date` |
| `doc.GetMetadata()` / `doc.SetMetadata(update)` / `doc.ClearMetadata()` | `/Info` metadata (`ClearMetadata` also drops the XMP packet) |
| `doc.GetXmp()` | Read the XMP metadata packet (`/Root /Metadata`) as `XmpMetadata` |
| `doc.GetXmpRaw()` / `doc.SetXmpRaw(bytes)` | Read a copy of the decoded packet bytes or replace them verbatim. An absent packet reads as `undefined`. |
| `doc.ClearInfo()` / `doc.ClearXmp()` | Remove the trailer Info dictionary or the catalog XMP packet independently. |
| `doc.SetXmp(update)` | Write/merge the XMP packet (`null` deletes); mirrors shared fields to `/Info` |
| `doc.GetXmpValue(namespaceUri, name)` | One top-level XMP property as a typed `XmpValue` (`undefined` when absent or no packet) |
| `doc.SetXmpValue(namespaceUri, name, value, opts?)` | Write one top-level XMP property from a typed `XmpValueInput` (`null` deletes); mirrors the eight `/Info`-shared properties |
| `doc.SyncMetadata(direction)` | Make `/Info` and XMP agree on the eight shared fields (`'infoToXmp'` / `'xmpToInfo'`), converting dates; returns `MetadataSyncReport` |
| `doc.Version` / `doc.ID` | Effective PDF version before save-time minimums and a `DocumentId` containing uppercase hex strings, or `undefined` for a missing or invalid ID pair. |
| `doc.ConvertToPdf20()` | [Migrate in place](#migrate-a-pdf-to-20) and return `Pdf20MigrationReport`. Requires a full save. Signed and timestamped inputs are refused. |
| `doc.Save(opts?)` | Return the complete PDF as a `Uint8Array`. [Append to the opened bytes](#save-an-incremental-revision) with `incremental: true`. [Signed and AppendOnly inputs](#save-a-reopened-signed-pdf) normally preserve prior revisions by default. |
| `doc.Save({ recalculate })` | [Recalculate form fields on save](#recalculate-form-fields-on-save). Pass `true` for one standard pass or `SaveCalculationOptions` for limits, custom scripts and a report. |
| `doc.Save({ balancePageTree: true })` | [Group output pages](#balance-the-page-tree-on-save) under nodes with at most 32 children. Standalone output only. The open tree stays unchanged. |
| `doc.WriteTo(fileName, opts?)` | Synchronously [publish a PDF](#write-a-pdf-to-disk) with the revision policy of `Save`. Ordinary classic full writes [copy unchanged file ranges in chunks](#read-and-write-large-pdfs). Takes `SaveOptions` and returns `void`. |
| `doc.Revisions` / `doc.hasIncrementalUpdates` | The primary cross-reference sections, oldest first, and a flag for more than one section. [Inspect earlier revisions](#inspect-earlier-revisions) on reopened bytes. Linearized files can have multiple sections on first write. |
| `doc.Save({ encrypt })` / `doc.WriteTo(name, { encrypt })` | Choose password or certificate encryption for a full write, or `false` for plaintext. [AESV4 input](#rewrite-an-aesv4-input) requires an explicit choice. Sealed signed bytes reject an explicit `encrypt` option. |
| `doc.Save({ streamFilter })` | Re-encode eligible data streams during a full save. [Brotli](#save-streams-with-brotli) requires an extension-aware reader. |
| `doc.Save({ linearized: true })` | Write a plaintext Fast Web View PDF. Add `compressed: true` to pack objects within sections and raise the output version to at least 1.5. `doc.IsLinearized` detects the header in the opened file. |
| `verifyLinearization(bytes)` | [Check offsets, compressed references and hints](#save-a-compressed-pdf-for-fast-web-view). Returns `{ linearized, errors }`. |
| `doc.Form` | [AcroForm](#choose-a-form-editing-workflow) with terminal `Fields` and `Get(fullName)`. Structural edits refresh the field list on subsequent access. |
| `doc.Form.CloneField(source, init)` | [Copy one field](#clone-a-field-within-or-between-pdfs) from a live `Field` using `CloneFieldInit`. Returns an independent `Field`. |
| `field.Document` | Document that owns the field. |
| `field.Widgets` | Live widget dictionaries in field order. A merged widget initially shares `field.Dict`. |
| `doc.Form.RenameField(fieldOrName, fullName)` | [Rename a terminal field](#rename-fields-and-place-widgets) and return `{ field, opaqueScripts }`. |
| `doc.Form.FindWidgets(page, rect, options?)` | Search one page with `WidgetQueryOptions` and return `WidgetMatch[]`. |
| `field.PlaceWidget(widget, placement)` | Move or resize one live widget using `WidgetPlacement`. Returns `void`. |
| `field.AttachWidget(init)` | Add a [shared widget](#share-a-form-field-across-pages) with `WidgetPlacement` and return its live dictionary. |
| `field.DetachWidget(widget)` | Remove one widget by identity. Returns `true` on removal and `false` for a nonmember. The last widget is protected. |
| `doc.Form.SplitWidgets(fieldOrName, page)` | [Split a shared field](#split-shared-widgets-into-independent-fields) on a 1-based page. Returns the new `Field[]` in widget order. |
| `doc.Form.RemoveField(fieldOrName)` | [Remove a terminal field](#remove-a-field) by exact full name or `Field`, including all widgets and their structure references. Returns `false` for an unknown name or stale or foreign handle, otherwise `true`. [XFA packets remain](#edit-a-hybrid-form). |
| `doc.GetXfaDatasetFields()` | [List native answers](#read-saved-xfa-dataset-fields) in dataset order → `XfaDatasetField[]`. |
| `doc.GetXfaPages()` | [Preview dynamic pages](#read-dynamic-xfa-pages) → `readonly XfaProjectedPage[]`. Request a new snapshot after a dataset edit. |
| `doc.SetXfaDatasetValue(dataPath, value)` | [Replace text](#write-saved-xfa-dataset-fields) at an existing indexed data path with a string. Returns `void`. |
| `doc.SetXfaDatasetImage(dataPath, bytes, contentType)` | [Embed a `Uint8Array`](#write-saved-xfa-dataset-fields) and its image MIME type in an existing leaf. Returns `void`. |
| `doc.Form.AddTextField(init)` / `page.AddTextField(init)` | Create a `TextField` with optional [editing flags](#set-text-editing-flags). Omit `page` on the page method. |
| `TextField` | `Multiline`, `Password`, `Comb`, `MaxLen`, `FileSelect` and `RichText`. The base `Field` provides `ReadOnly` and `Required`. |
| `text.DoNotSpellCheck` / `text.DoNotScroll` | Read or set independent [boolean editing flags](#set-text-editing-flags). Both preserve the stored value. |
| `doc.Form.AddCheckbox(init)` / `page.AddCheckbox(init)` | Create a checkbox → `CheckboxField` |
| `doc.Form.AddRadioGroup(init)` | Create a radio group, one option per page/rect/export → `RadioField` |
| `doc.Form.AddComboBox(init)` / `page.AddComboBox(init)` | Create a dropdown → `ChoiceField` |
| `doc.Form.AddListBox(init)` / `page.AddListBox(init)` | Create a list box → `ChoiceField` |
| `choice.AddOption(option)` | Append a [`ChoiceOption`](#edit-combo-box-and-list-box-options) and redraw. Returns `void`. |
| `choice.RemoveOption(exportValue)` | Remove by export string, update the selection and redraw. Returns `void`. |
| `doc.Form.AddPushButton(init)` / `page.AddPushButton(init)` | Create a `ButtonField`. Choose an [icon layout](#position-a-push-button-icon) when supplying a caption and icon. |
| `doc.Form.AddSignatureField(init)` / `page.AddSignatureField(init)` | Create an empty signature field (`/FT /Sig`, no `/V`) for `doc.Sign({ fieldName })` to fill later, optionally with a `seedValue` (`/SV`) and a `lock` (`/Lock`), read back on `doc.Signatures[i]` → `Field` |
| `doc.Form.AddBarcodeField(init)` / `page.AddBarcodeField(init)` | Create a paper forms barcode: a text field with a `/PMD` dictionary that draws as a PDF417, Data Matrix or QR symbol of the form's data, by default with Acrobat's tab-delimited script → `TextField` |
| `doc.Form.RefreshBarcodes()` | Recompute every barcode field's content and redraw what changed (`Save`, `Sign` and flattening do this too) → `BarcodeRefreshReport` |
| `ButtonField.Action` | Read or replace the [activation action](#choose-an-activation-action) (`PdfAction`). Set `undefined` to clear it. |
| `field.SetStyle(style)` | Restyle an existing field: `/MK` background, `/BS` border, `/DA` text; regenerates the `/AP` |
| `FieldStyle` on every `Add*` | `backgroundColor`, `borderColor`, `borderWidth`, `borderStyle`, `dashPattern`, `rotate`, `font`, `fontSize`, `textColor` |
| `field.Name` / `field.FullName` / `field.Type` | Field identity (`text`, `checkbox`, `radio`, `choice`, ...) |
| `field.Value` | Typed value; settable for text/checkbox/radio/choice (regenerates `/AP`) |
| `field.Exportable` | Read or set the inverse of the effective [`NoExport` flag](#exclude-fields-from-form-data-exports). |
| `field.GenerateAppearance(opts?)` | Rebuild one field's appearance using `FieldAppearanceOptions` for formatting and [vertical alignment](#align-field-text-vertically). |
| `doc.Form.GenerateAppearances(opts?)` | Rebuild all field appearances with the same options and clear `/NeedAppearances`. |
| `field.FormattedValue` | The value as the field's recognised AForm format script displays it (`AFNumber_Format`, `AFDate_FormatEx`, …), or `undefined`; `/V` is unchanged |
| `field.GetFormattedValue(options?)` | Read a text field's display string or `undefined` without recalculating. Pass `FormScriptOptions` for [custom formatting](#enable-custom-calculations-and-formats). |
| `doc.Form.Recalculate(options?)` | Recompute recognised `AFSimple_Calculate` fields in `/CO` order. Use `{ customScripts: true }` for supported custom calculations. [Generated worksheet scripts](#worksheet-calculations-in-a-viewer) appear in `RecalculateReport.unrecognised`. |
| `doc.Form.CheckValues()` | Report values the fields' own recognised keystroke and validate rules reject → `ValueCheckReport` |
| `doc.Form.EnforceRules` | When `true`, setting a text field's `Value` throws `RangeError` for a value its rules reject (default `false`) |
| `field.Options` | Read [choice export strings](#edit-combo-box-and-list-box-options) in option order or checkbox and radio exports. Returns `string[]`. |
| `page.MediaBox`, `page.CropBox` | Page geometry (inherited values resolved; settable) |
| `page.SaveLayer(layer)` | [Export a layer](#export-one-page-layer) from the same document as an unencrypted one-page PDF (`Uint8Array`). Includes hidden content in the selection and omits annotations. |
| `page.Rect` | Effective visible rectangle (= `CropBox`) |
| `page.BleedBox` / `page.TrimBox` / `page.ArtBox` | Print boxes (own key only, fall back to `CropBox`; settable) |
| `page.Rotate` | Rotation in degrees (settable) |
| `page.Transition` / `page.Duration` | [Replace the effect dictionary or set the display time](#add-page-transitions) in seconds. Clear either with `null` or `undefined`. |
| `page.AddBarcode(spec, rect, opts?)` | Draw the chosen barcode inside `[x, y, width, height]` as vectors or a 1-bit image mask. See [label options](#generate-barcodes-and-qr-codes). |
| `page.RemoveAllText()` | Remove text-show operations and associated `ActualText` from the page and its drawn Forms. Text used for clipping prevents the edit. |
| `page.Resize(box, opts?)` | Set MediaBox+CropBox to `box`; `scaleContent` scales content to fill it (Bleed/Trim/Art untouched) |
| `doc.ResizePages(pages, box)` | Fit each selected page's CropBox and content to `[left, bottom, right, top]` in unrotated page coordinates. Updates MediaBox, CropBox, annotation geometry and incoming local destinations together. Page numbers are one-based, duplicates count once, and an empty selection is valid. The batch is validated before edits. |
| `page.AnalyzeGaps(options?)` | Preview [vertical moves](#preview-and-close-gaps-on-a-page) on a single-column page. Returns a `PageGapReport`. |
| `page.CompactGaps(options?)` | Recheck the page with the supplied `PageGapOptions` and close eligible gaps. Returns a `PageGapReport` for the edit. |
| `page.AnalyzeColumns()` | Preview the reading order and placement of [two or three columns](#stack-columns-on-a-page). Returns a `ColumnStackReport`. |
| `page.StackColumns()` | Remeasure and stack eligible columns and their supported highlights on the same page. Returns a `ColumnStackReport`. |
| `doc.AnalyzePagePair(firstPage)` | Preview [compaction of two adjacent pages](#compact-two-adjacent-pages). Pass a 1-based page number with a successor. Returns a `PagePairReport`. |
| `doc.CompactPagePair(firstPage)` | Recheck the pair and remove the second page only if it fits in full. Returns a `PagePairReport` with the original page numbers. |
| `page.Scale(factor)` | Uniformly scale content and every present boundary box by `factor > 0` |
| `page.Contents` | Decoded content stream bytes |
| `page.Annotations` | Typed `Annotation[]` handles (`.Dict` for the raw dict) |
| `page.RemoveAnnotation(a)` | Remove an `Annotation` or `PdfDict` from this page, detach surviving replies and [clean up structure references](#remove-or-flatten-a-tagged-widget). Returns `void`. |
| `page.AddTextNote(opts)` | Add a `/Text` sticky-note annotation (icon/open/color/author) |
| `annotation.AddReply(opts)` | Create a text reply on the annotation's page. Its rectangle defaults to the parent's rectangle or `[0, 0, 0, 0]` |
| `annotation.AddStateReply(opts)` | Create a same-page state reply for an author. Call on the previous state reply to extend that author's history |
| `annotation.InReplyTo` | Read or set a markup annotation's parent on the same page. Set `undefined` to clear both the parent and reply type |
| `annotation.ReplyType` | Read or set the relationship. A linked annotation defaults to `'R'` when `/RT` is absent. `'Group'` requires a parent with no `/IRT` |
| `textAnnotation.State` | Read or set a state record's value. Setting a value infers its model. Setting `undefined` restores the model's default |
| `textAnnotation.StateModel` | Read or set a state record's model. Switching models clears an incompatible state. Setting `undefined` clears both entries |
| `page.AddStamp(opts)` | Add a `/Stamp` annotation (standard name, custom text, or image) with a generated appearance |
| `page.AddPrinterMarks(opts?)` | Add prepress marks as separate annotations or artifact-marked page content and grow the page around them |
| `doc.AddPrinterMarks(opts?)` | Place printer marks on selected pages after checking their geometry. Omit `pages` for the whole document. |
| `page.AddHighlight(opts)` | Add a `/Highlight` markup over `/QuadPoints` with a fill appearance (translucent by default; pass `opacity` to override) |
| `page.AddUnderline(opts)` | Add an `/Underline` markup over `/QuadPoints` |
| `page.AddStrikeOut(opts)` | Add a `/StrikeOut` markup over `/QuadPoints` |
| `page.AddSquiggly(opts)` | Add a `/Squiggly` (wavy underline) markup over `/QuadPoints` |
| `page.AddSquare(opts)` | Add a `/Square` rectangle annotation with a stroked/filled appearance |
| `page.AddCircle(opts)` | Add a `/Circle` ellipse annotation with a stroked/filled appearance |
| `page.AddLine(opts)` | Add a `/Line` annotation between two points, with optional end arrowheads |
| `page.AddPolygon(opts)` | Add a closed `/Polygon` annotation with a stroked/filled appearance |
| `page.AddPolyline(opts)` | Add an open `/PolyLine` annotation, with optional end arrowheads |
| `lineAnnotation.Measure` / `polyAnnotation.Measure` | Read or set rectilinear calibration metadata for lines, polylines, and polygons |
| `page.AddInk(opts)` | Add an `/Ink` annotation of one or more freehand strokes |
| `page.AddFreeText(opts)` | Return a `FreeTextAnnotation` with a [generated appearance](#update-a-freetext-appearance) and optional callout leader. |
| `page.AddCaret(opts)` | Add a `/Caret` text-insertion mark, optionally with a paragraph sign (`/Sy`) |
| `page.AddPopup(opts)` | Add a `/Popup` window bound to an existing markup annotation on the page |
| `page.AddLink(opts)` | Return a `LinkAnnotation` carrying a [`PdfAction`](#choose-an-activation-action), including viewer commands, visibility controls and embedded destinations. |
| `page.AddFileAttachment(opts)` | Embed a file and place a `/FileAttachment` icon annotation (`addToCatalog` to also list it) |
| `page.AddSound(opts)` | Store samples with `SoundOptions` and return a `SoundAnnotation`. |
| `page.AddMovie(opts)` | Store a file or path with `MovieOptions` and return a `MovieAnnotation`. |
| `page.AddScreen(opts)` | Embed a clip with `ScreenOptions` and return a `ScreenAnnotation`. |
| `page.AddRichMedia(opts)` | Store named assets with `RichMediaOptions` and return a `RichMediaAnnotation`. |
| `page.Graphics()` | Buffered `PageGraphics` builder for vector drawing. Call `g.apply()` to write the operators. |
| `g.setFillGradient(gradient)` / `g.setStrokeGradient(gradient)` | Select a linear or radial `Gradient` for subsequent fills or strokes. Returns `this`. Use [separate paints](#draw-a-gradient-stroke) for independent opacity masks. |
| `g.BeginMarkedContent(tag, mcid)` / `g.BeginArtifact()` / `g.EndMarkedContent()` | On a `PageGraphics` builder, pair each opening call with an end. Use [`element.NextMcid(page)`](#tag-drawings-and-mark-decoration) for meaningful content. |
| `doc.NewTilingPattern(width, height, draw, opts?)` | Paint one [reusable tile](#fill-and-stroke-with-tiling-patterns) with `VectorGraphics`. Returns `ColoredTilingPattern` by default, `UncoloredTilingPattern` with `uncolored: true`. |
| `doc.NewTemplate(width, height)` | Create a [template](#place-a-reusable-template) for drawing in local coordinates. |
| `tpl.PlaceOn(page, rect, opts?)` | Place the shared form at `[x, y, width, height]` in the same document. Accepts `PlaceOptions` and freezes the drawing on first use. |
| `g.setFillPattern(pattern[, color])` / `g.setStrokePattern(pattern[, color])` | Select a tile for fills or strokes. Supply RGB only for an uncoloured tile, where it is required. |
| `page.AddImage(data, rect, opts?)` | [Paint JPEG, PNG, BMP or TIFF bytes](#insert-images) at `[x, y, width, height]`. `opts.page` selects a zero-based TIFF frame. [`opts.stampId`](#remove-content-stamps-by-id) identifies this placement. |
| `tiffPageCount(bytes)` | How many images a multi-image TIFF holds, for `AddImage`'s `page` option |
| `page.AddSVGObject(data, rect, opts?)` | Parse SVG bytes on each call. [Use a template for repeat placements](#reuse-an-svg-on-several-pages). Draw into `[x, y, w, h]` as a Form XObject (`fit` overrides `preserveAspectRatio`); shapes, `clipPath`, `use`, solid paint, `linearGradient`/`radialGradient` (→ PDF shading patterns) , `text`/`tspan` (`opts.font` supplies a face for families the Standard-14 set lacks) , `<pattern>` (→ PDF tiling patterns, including nested tiles and `overflow="visible"`), `<image>` (`data:` URI PNG/JPEG → Image XObjects and `image/svg+xml` → nested Form XObjects capped at 4 levels, with `opts.resolveImage` supplying bytes for any other href) and `<style>` rules (type/class/id/universal/grouped selectors plus descendant and child combinators, cascaded by specificity), `<mask>`/markers, and `<filter>` (all of SVG 1.1's primitives, rasterized at `opts.filterScale` except four chains PDF expresses exactly, which stay vector); returns `{ skipped, rasterized }` naming anything it could not render and anything it flattened to a bitmap |
| `page.AddText(text, x, y, options?)` | [Stamp text](#stamp-text-on-a-page) at `(x, y)` with font, size, color, rotation, opacity, alignment and optional [`stampId`](#remove-content-stamps-by-id). Embedded fonts support `shape`, `dir`, `script` and `language`. |
| `page.GetContentStamps()` | Return `ContentStamp[]` in paint order. Supply a nonempty string or safe integer as [`stampId`](#remove-content-stamps-by-id) to `AddText`, `AddImage` or `StampWith` to identify a placement across saves. |
| `page.RemoveContentStamps(id)` | Remove all matching placements from this page across all three kinds. Returns the count, including zero for no match. Numeric and string IDs are distinct. |
| `page.AddTextBlock(text, rect, opts?)` | Pass a string or `TextRun[]` and `[x, y, w, h]`. Returns the remaining string or runs, or `null`. [`rotate`](#rotate-a-wrapped-text-block) preserves wrapping and overflow. Shaping options follow `AddText`. |
| `page.AddTable(table, x, top, opts)` | Draw from the top left with `width` and optional `cellPadding`. Return an `AddTableResult` with a [manual remainder or automatically appended pages](#multi-page-tables). Use [`tagged: true`](#tagged-tables) for logical rows, cells and header scopes. |
| `table.setRepeatingRowsCount(n)` | Repeat the first `n` rows on continuations. Zero disables repetition. Returns the builder. In tagged tables explicit cell roles override inferred column headers. |
| `cell.setImage(bytes, opts?)` | Add a picture to a cell. In [tagged output](#tagged-tables), describe the figure with `alt` or use `artifact: true` for decoration. |
| `createTable(opts?)` | Start a `TableBuilder` with optional shared defaults — style, alignment, borders, background, padding — each overridable per row and cell |
| `page.AddTOC(entries, rect, opts?)` | Render a table of contents into `[x, y, w, h]`: wrapped titles indented by `level`, dot leaders, right-aligned page labels (default: the target page's `/PageLabels` label), one borderless GoTo link per row; returns `remainder` or, with `autoPaginate`, appends `pages`; `{ tagged: true }` also emits `/TOC` + `/TOCI` logical structure |
| `doc.NewFlow(opts?)` | Start a multi-column document flow (`format`, `columns`, `columnGap`, `margin*`, `paragraphSpacing`, `keepHeadingsWithNext`, `tagged`, `onPage`, `onRendered`, `headingNumbering`) → `Flow` |
| `flow.AddParagraph(text, opts?)` / `AddHeading(level, text, opts?)` / `AddList(items, opts?)` / `AddImage(data, opts?)` | Append a flow element — body text, a level 1–6 heading, a nestable bullet/`ordered` list, or an atomic JPEG/PNG/BMP/TIFF block; all take `spaceBefore`/`spaceAfter`/`clear` |
| `flow.AddCodeBlock(text, opts?)` / `AddQuote(blocks, opts?)` / `AddRule(opts?)` | Append a preformatted code block, a block quote (built with the `paragraph`/`list`/`codeBlock`/`quote` builders, nestable) or a thematic break |
| `paragraph(text, opts?)` | The builder behind `flow.AddParagraph`: a word-wrapped paragraph element, for a list item's `blocks` or a quote |
| `heading(level, text, opts?)` | The builder behind `flow.AddHeading`: levels 1..6, `/H1`..`/H6` when tagged |
| `list(items, opts?)` | The builder behind `flow.AddList`: the elements of a bullet or numbered list |
| `image(data, opts?)` | The builder behind `flow.AddImage`: a JPEG or PNG element |
| `rule(opts?)` | The builder behind `flow.AddRule`: a horizontal rule |
| `codeBlock(text, opts?)` | The builder behind `flow.AddCodeBlock`: monospaced and indentation-preserving |
| `quote(blocks, opts?)` | The builder behind `flow.AddQuote`: indents already-built elements and gives them a gutter bar; nests |
| `table(t, opts?)` | Return the flow elements for a `TableBuilder`. Breaks respect [row spans](#span-table-rows-and-columns). |
| `flow.AddTable(t, opts?)` | Append a table to a flow with optional `width`, `cellPadding`, `spaceBefore`, `spaceAfter` and `clear`. Repeat headers with `setRepeatingRowsCount`. A tagged flow keeps one `Table` across columns and pages. |
| `flow.AddMarkdown(src, opts?)` / `page.AddMarkdown(src, rect, opts?)` / `doc.AddMarkdown(src, opts?)` | Render CommonMark (GFM with `{ gfm: true }`) — see [Markdown](#markdown) |
| `doc.AddPlainText(text, opts?)` / `doc.AddPlainTextAsync(text, opts?)` | Append literal text with tab stops, wrapping and form-feed page breaks → `Page[]` / `Promise<Page[]>`; strict font coverage before page allocation |
| `flow.AddDocx(bytes, opts?)` | Append a [Word document](#render-a-word-document) to the current flow. Returns `DocxFlowResult` before placement. |
| `page.AddDocx(bytes, rect, opts?)` | Place content in `[x, y, width, height]` with `DocxFlowOptions` and optional `structParent`. Returns `AddDocxResult`. |
| `doc.AddDocx(bytes, opts?)` | Append pages using `DocxFlowOptions`, `FlowOptions` and optional `title`. Returns `{ pages: Page[], skipped: DocxSkipped[] }`. |
| `flow.AddHtml(src, opts?)` | [Append HTML](#mix-html-with-flow-content) to a flow. Returns `HtmlFlowResult`. Call `Render()` to place the content. |
| `page.AddHtml(src, rect, opts?)` | [Place HTML](#continue-html-in-another-rectangle) in `[x, y, width, height]` with optional `paragraphSpacing` and `structParent`. Returns `AddHtmlResult`. |
| `doc.AddHtml(src, opts?)` | [Paginate HTML](#render-html-to-pdf) and return `{ pages, skipped, unsupported }`. Accepts `HtmlFlowOptions`, `FlowOptions` and an optional title. |
| `doc.AddPostScript(bytes, options?)` | Append bounded PS/EPS output synchronously, including [downloaded CID fonts](#import-downloaded-truetype-fonts). Returns `{ pages }` with newly appended live pages. |
| `PostScriptFont` | Explicit job-local font alias `{ name, bytes }`; accepts Type 1 and TrueType programs. |
| `PostScriptOptions` | Format (`'auto'` \| `'ps'` \| `'eps'`), initial PS `pageSize`, and explicit `fonts`. |
| `PostScriptResult` | `{ pages: Page[] }` containing only newly appended pages in order. |
| `flow.AddColumnBreak()` / `flow.AddFloatBox(box, side)` | Force the next column, or float a `FloatingBox` left/right so text wraps beside it |
| `flow.RestartNotes(kind?)` | Restart footnote and/or endnote numbering at this point (Word's "restart each section"); `FlowNoteOptions.restart: 'page'` restarts footnotes on every page |
| `flow.AddFloatingBox(box, opts?)` | Place a `FloatingBox` in the flow itself (pull-quote/callout); atomic, nothing wraps beside it |
| `flow.Render(options?)` | Lay out queued content once and return the appended `Page[]`. Accepts [progress and cancellation](#recover-after-cancellation). |
| `doc.NewFloatingBox(opts)` | Build a box (`width`, `padding`, `border` incl. per-side `sides`, `background` — a colour or a `BoxGradient` —, `radius`, `backgroundImage`, `spacing`, `alt`) to fill with `AddParagraph`/`AddImage` → `FloatingBox` |
| `page.MeasureText(text, fontSize?, font?, opts?)` | Advance in points with the same shaping, `features` and ordered `fallbackFonts` choices as drawing. [Compare Standard-14 widths after saving](#check-standard-14-text-widths). |
| `doc.AddFont(bytes, opts?)` / `doc.AddFontFile(fileName, opts?)` | Register a [font program or collection face](#embedding-a-font-arbitrary-unicode) for authoring. Options include `faceIndex`, `shape` and a per-font `shaper` callback. Returns `EmbeddedFont`. |
| `doc.RegisterFontFolder(dir, opts?)` | Register a [lazy recursive search](#control-which-font-files-are-searched). `sniff: true` includes unusual extensions. |
| `doc.RegisterSystemFonts()` | Add the platform's font directories to the document's authoring search list. |
| `doc.LoadFontByName(family, opts?)` | Load a face for a family name or ordered array of names. Returns `EmbeddedFont` or `undefined` on a miss or unreadable face. |
| `doc.ResolveFontByName(family, opts?)` | Inspect the [selected face](#find-a-font-by-family-name) as `FontMatch` before loading it. Returns `undefined` when no family matches. |
| `doc.LoadFontFamily(family, opts?)` | Load a [`FontFamily` for Markdown](#load-a-font-family-for-markdown) with optional `shape`. Returns `undefined` if the regular selection cannot load. |
| `doc.RegisterRenderFontFolder(dir, opts?)` | Search `dir` recursively when **rendering** a font the document did not embed, so it draws from an installed face instead of a Standard-14 substitute. A separate list from `RegisterFontFolder`; same lazy scan and `{ sniff }` rules |
| `doc.AddFontSubstitution(original, substitute)` | Render a non-embedded font named `original` (or of that family) with the face named `substitute`; rules are tried in order, before the built-in choice. Rendering only |
| `doc.SetFontSubstitutionHandler(fn)` | Decide the substitute per font: `fn(request)` returns a face name, font bytes or `undefined`; asked before the rules, once per font. `undefined` removes it |
| `doc.FontSubstitutions` | The substitution rules, in order (a frozen copy) |
| `doc.ClearFontSubstitutions()` | Remove every substitution rule; the handler stays |
| `doc.RegisterRenderSystemFonts()` | Also search the platform's font directories when rendering (opt-in) |
| `doc.AddRenderFont(bytes, opts?)` | Supply one substitution face as **bytes**, for a font with no path to point at (a bundled asset, an archive entry). `{ faceIndex }` picks a face of a collection; throws on bytes it cannot read |
| `page.StampWith(src, opts?)` | Stamp another page's content as a shared Form XObject with overlay or underlay mode, rect, opacity, rotation and optional [`stampId`](#remove-content-stamps-by-id). |
| `doc.Overlay(src, opts?)` | Stamp one source page (or a `Document`'s first page) onto many pages — imported once, shared (`pages`, `underlay`, rect, opacity, rotate) |
| `doc.NUp(cols, rows, opts?)` | Return a new `Document` with pages fitted and centred in a grid. Set `pageSize`, `margin`, `gutter`, `order` and optional [cell borders](#frame-pages-on-a-proof-sheet). |
| `doc.Booklet(opts?)` | Impose pages as a saddle-stitch booklet into a new `Document` — padded to a multiple of 4, 2-up per printed side in fold order (`binding`, `pageSize`, `margin`, `gutter`, `creep`, `sheetsPerSignature`, `padSignatures`) |
| `doc.AddWatermark(opts)` | Stamp a text or image watermark across a page range — tokens, presets, `opacity`, `rotate`, overlay/underlay; the image is embedded once and shared; `artifact: true` marks it `/Pagination /Watermark` |
| `doc.AddHeaderFooter(opts)` | Stamp `header`/`footer` cells (`left`/`center`/`right`) with `{page}`/`{total}` tokens (`pages`, `margin`, `font`, `fontSize`, `color`, `opacity`); `artifact: true` marks cells `/Pagination /Header` or `/Footer` |
| `doc.AddBatesNumbering(opts?)` | Stamp a Bates sequence (`start`, `step`, `digits`, `prefix`, `suffix`), counting stamped pages; returns the next unused number; `artifact: true` marks each a `/Pagination` artifact |
| `doc.FindWatermarks(opts?)` | Find untagged content repeated across pages — the same Form/image XObject or the same text (digit runs matching any digits) at the same place — as `WatermarkCandidate[]`; an XObject candidate's `Remove()` deletes every occurrence |
| `doc.Fonts` | Every font the pages' resources reach, once each, as `DocumentFont[]`: name and subset tag, subtype, `embedded` and `program` kind, encoding, and the pages that declare it (`declaredOn`) beside the pages that draw a glyph in it (`usedOn`) |
| `doc.EmbedFonts(opts?)` | Embed the fonts the document names and does not embed — simple or `Identity-H` composite, indirect or direct — from a TrueType, OpenType-CFF or Type 1 face in a registered font folder found by name and style (a symbolic font through the face's symbol cmap), keeping each only when every shown code has a glyph and a matching width; returns `EmbedFontsReport` (`subset`, `bundledStandard14`) |
| `doc.ReplaceFont(from, to, opts?)` | Draw every glyph shown in `from` (a font name, with or without its subset tag, or an entry of `doc.Fonts`) in `to` (a Standard-14 face or a font from `AddFont`/`LoadFontByName`): each `Tf` and ExtGState selecting `from` selects `to` in page content, forms, annotation appearances, tiling patterns and Type 3 glyph procedures, each show string is re-encoded from its Unicode text, and form `/DA` strings follow for a Standard-14 `to`; glyphs keep their positions unless `positions: 'natural'`; a glyph `to` cannot draw goes to the first of `fallbackFonts` that can, else stays in `from` and is reported; returns `ReplaceFontReport` |
| `page.GetText(options?)` | Extract visible text, including [CJK and vertical columns](#read-cjk-text-and-vertical-columns), in reading order (default), raw drawing order, or a fixed-pitch grid. Use `rectangle` and `limitToPageBounds` for glyph clipping, `actualText` for marked-content replacements, `includeHidden` for switched-off layers and [`glyphRecovery`](#recover-unmapped-text-from-glyph-outlines) for eligible symbolic fonts. |
| `page.GetParagraphs(options?)` / `doc.GetParagraphs(options?)` | Read `EditableParagraph[]` in column order. Call `Align` on a single-part paragraph. Joining is opt-in with `{ joinContinuations: true }`. The page method joins within one page and the document method also follows continuations onto later pages. |
| `page.GetTextFragments(options?)` | Return `EditableTextFragment[]` in content order with optional `vertical`, `text`, [page-space `quad`](#check-standard-14-text-widths), `fontSize`, `fontName`, `bold`/`italic`, and optional [`script`](#read-emphasis-and-script-position) (`sub` or `super`). Call `ReplaceText`, `Restyle`, or `MoveBy` on a selected fragment. Pass `{ includeHidden: true }` to include switched-off optional-content layers. Returns `[]` on an empty page. |
| `page.GetStructuredText(options?)` | Extract text as a `TextBlock[]` tree (blocks → lines → fragments, each with `text` + page-space `quad`; `[]` if none). Pass `{ includeHidden: true }` to read what the file **contains** rather than what it shows — content on a switched-off optional-content layer is otherwise absent, as it is from a render. |
| `page.GetPaths(options?)` | Extract painted vector paths as `EditablePagePath[]` (user-space `subpaths` of line/cubic segments + `ctm`, device `bbox`, resolved `fill`/`stroke` `{rgb, space}`, `fillRule`, `lineWidth`, `clip`, `mcid`/`artifact`; descends into Form XObjects; `[]` if none). Pass `{ includeHidden: true }` to include paths on switched-off optional-content layers. |
| `page.Artifacts` | Return [marked artifact scopes](#inspect-page-artifacts) as `PageArtifact[]`, including nested forms. A decode failure can yield an empty array. Resource-limit errors propagate. |
| `page.RemoveArtifacts(filter)` | [Remove marked spans](#inspect-page-artifacts) using a required predicate or `{ type, subtype }` match. Returns the number selected. |
| `page.GetTables(options?)` | Return `Table[]` with [cell spans and nested tables](#read-merged-cells-and-nested-tables), or `[]` when none are found. Pass `region` to restrict the page rectangle, `structure: 'off'` to force geometry or `includeHidden: true` to include content on hidden layers. Tagged tables can supply `summary`, row `section` and cell `isHeader`, `scope`, `id` and `headers`. `Table.angle` records rotation in radians. |
| `doc.ToXlsx(options?)` | Return a `Uint8Array` containing an XLSX workbook. Export [detected tables](#export-pdf-tables-to-excel) by default or [positioned pages](#export-pdf-pages-to-excel) with `mode: 'pages'`. |
| `doc.BindXml(xml, options?)` | Append an [Aspose.Pdf generator template](#bind-an-asposepdf-xml-template) from a string or UTF-8 bytes. Accepts `BindXmlOptions` and returns the appended `Page[]` including overflow pages. |
| `doc.SaveXml()` | Return [retained generator templates](#reuse-a-generator-template) as a UTF-8 `Uint8Array` in binding order. Throws `UnsupportedFeatureError` without a successful `BindXml` call on this document. |
| `doc.AddXlsx(bytes, options?)` | Append visible worksheets from a `Uint8Array` as [static pages](#import-excel-worksheets-as-pdf-pages) by default or [interactive forms](#import-worksheets-as-interactive-forms) on request. Returns `XlsxImportResult`. |
| `doc.GetTables(options?)` | Return `Table[]` grouped by structure owner or column alignment. Joined tables have `pageSpans`. Use [`stitch: false`](#check-tables-across-page-breaks) to read per-page slices without editing tags. |
| `page.Search(find, options?)` | Find a string or regular expression and return its text, per-line quads, and glyph hits. With `{ actualText: true }`, a match on any part of a replacement returns every glyph it covers. [Outline recovery](#recover-unmapped-text-from-glyph-outlines) marks inferred hits. See `SearchOptions` for region, case, word and visibility options. |
| `page.SearchAnnotations(find, options?)` | Search each visible appearance in annotation order. Returns `AnnotationMatch[]`. Supports [`region`](#scope-a-search-to-a-rectangle), `ignoreCase` and `wholeWord`. Visibility filtering still applies with `includeHidden`. |
| `page.SearchAnnotationText(find)` | Search [stored text](#search-stored-annotation-text) in `/Contents`, `/T`, `/Subj` and `/RC` on every annotation. Returns `AnnotationTextMatch[]` without geometry. |
| `richTextToPlain(markup, opts?)` | The plain text of an XHTML rich-text fragment (`/RC`, `/RV`), or `undefined` when it will not parse. Never throws |
| `page.ReplaceText(find, replacement, options?)` | Replace matches in place (no reflow) → count replaced. `options` is `ReplaceTextOptions`: `region`, `ignoreCase`, `wholeWord`, `fallbackFonts`, `matchRegisteredFonts`, `onUndrawable`, `font`, `fontSize`, `color`, `adjust`, `onUnreflowable`, `hyphenate` |
| `page.RestyleText(find, style, options?)` | Restyle matches in place without changing the text → count. `style` is `TextRestyle`, `options` is `RestyleTextOptions` |
| `doc.CompareText(other, options?)` | Compare two documents' text → `TextComparison`: equal/delete/insert runs placed on each document's pages, `stats` with a `similarity`, `minimal`. `mode: 'pages'` compares page with page; `granularity: 'character'`, `ignoreCase`, shared or per-document regions and exclusions, and `excludeTables` control what is compared |
| `doc.CompareMarkup(other, options?)` | Return `{ document, comparison }` with change annotations on an independent copy. Use `options.compare` for [text and table filters](#compare-documents). |
| `doc.CompareSideBySide(other, options?)` | A **new** Document setting each page pair side by side — this document left, `other` right — with deletions marked on the left and insertions on the right, as highlight annotations (default) or drawn boxes. Returns `{ document, comparison }`; neither input changes |
| `doc.InspectScans(options?)` | Return a [`ScanInspection`](#inspect-scanned-pages) with ink bounds, blank candidates and visual duplicate groups. The source stays unchanged. |
| `doc.PreviewScanCleanup(options?)` | Return `ScanCleanupPage[]` in [output order](#clean-scans-and-extract-grid-cells) with the source number and box of each page. |
| `doc.ApplyScanCleanup(options?)` | Return a new `Document` with the requested [removals and crops](#keep-editable-pages) or [flattened, clipped grid cells](#extract-a-spread-or-grid). |
| `doc.PreviewPageSlices(cuts)` | Validate [`PageSliceCut` entries](#slice-pages-at-unequal-heights) and return the ordered `PageSlice[]` for the whole output document. |
| `doc.SlicePages(cuts)` | Return an independent `Document` with [clipped bands](#slice-pages-at-unequal-heights) replacing the selected pages. Passing an empty list returns a whole-document copy. |
| `doc.SplitBy(options)` | Return `DocumentSegment[]` in source order using [bookmark, text or blank-page boundaries](#split-documents-into-segments). |
| `doc.ExportPageArchive(options?)` / `Document.ReadPageArchive(bytes, options?)` | Write selected page PDFs, split outputs or renders to a deterministic ZIP and read back verified members. |
| `doc.CompareRendering(other, options?)` | Compare rendered page pairs → `RenderingComparison`. Select corresponding pages, mask rectangles and set a per-pair changed-area allowance. Reports changed pixels, ratios, regions in page space and an optional PNG difference image per pair. |
| `doc.ReplaceText(find, replacement, options?)` | `ReplaceText` across every page, same options; every page is planned before any changes → total count |
| `doc.RestyleText(find, style, options?)` | Restyle matches on every page; nothing changes unless every page succeeds → count |
| `page.Redact(rects, opts?)` | Immediately edit glyphs, [image pixels](#images-under-a-redaction) including [12-bit JPEGs](#redact-part-of-a-12-bit-jpeg), [supported paths](#vector-artwork) and [associated accessibility text](#accessibility-text-and-repeated-forms). Removes [overlapping annotations](#overlapping-annotations-and-fields) by default. Returns `void`. |
| `doc.Redact(page, rects, opts?)` | Apply [rectangle redaction](#redact-by-rectangle-or-text) to a one-based page number. Returns `void`. |
| `page.RedactText(find, opts?)` | Redact a string or `RegExp` using one rectangle per matched line. Return the number of matches. |
| `doc.RedactText(find, opts?)` | Redact matching text across pages and return the total match count. A zero count leaves the document unchanged. |
| `page.AddRedact(opts)` | Add a [review mark](#mark-then-apply) and return a `RedactAnnotation`. The content is still present. |
| `page.MarkRedactText(find, opts?)` | Add one mark per string or `RegExp` match on the page and return the count. |
| `doc.MarkRedactText(find, opts?)` | Mark matches across all pages and return the total count. |
| `page.ApplyRedactions(opts?)` | Remove marked content, paint [replacement overlays](#check-the-replacement-in-the-structure-tree) and remove applied marks. Return the number of marks applied on this page. |
| `doc.ApplyRedactions(opts?)` | Apply marks across all pages and return the count. Applied redactions require [standalone output](#choose-a-standalone-rewrite). |
| `page.FlattenAnnotations()` | Bake eligible appearances and return the count. A [redaction outline](#review-a-redaction-outline) becomes static and the original content remains. |
| `doc.FlattenAnnotations()` | Flatten eligible annotations across every page and return the total. [Apply approved marks](#mark-then-apply) first. |
| `doc.FlattenForm(opts?)` | Generate appearances with `FieldAppearanceOptions`, [bake visible widgets](#remove-or-flatten-a-tagged-widget) and drop `/AcroForm` including `/XFA`. Returns the count baked. |
| `field.Flatten(opts?)` | Bake eligible widgets with `FieldAppearanceOptions` and remove this field even if none were drawn. Returns the count baked. |
| `annotation.Flatten()` | Bake one eligible annotation and [transfer its tag when possible](#remove-or-flatten-a-tagged-widget). Returns `true` if baked. |
| `doc.ExportFdf(opts?)` / `doc.ExportXfdf(opts?)` | Return FDF or XFDF bytes using `ExportFormDataOptions`. [Filter fields](#exclude-fields-from-form-data-exports) independently of annotations. |
| `doc.ExportXml(opts?)` / `doc.ImportXml(bytes)` | Export AcroForm XML as UTF-8 bytes with `ExportXmlOptions`. Import returns `ImportReport`. Native XFA packets stay unchanged. |
| `doc.ExportJson(opts?)` / `doc.ImportJson(src)` | Export typed values and options as a string with `ExportJsonOptions`. Import a string or UTF-8 bytes to get an `ImportReport`. |
| `doc.ExportFieldInventory()` | Snapshot all terminal fields, effective settings including `noExport`, and selectable options as a `FieldInventory`. |
| `doc.ExportAnswerSchema()` | Return an `AnswerSchema` for validating an object keyed by fully qualified field names. |
| `doc.FillFormRecords(records, options?)` | [Fill a template](#fill-a-pdf-template-from-records) from `Iterable<FormRecord>`. Omit `output` or use `'separate'` for `IterableIterator<Document>`. Use `'combined'` for one `Document`. A general `FillFormOptions` argument gives the union of both return types. |
| `doc.ImportFdf(bytes, opts?)` / `doc.ImportXfdf(bytes, opts?)` | Import [AcroForm values](#edit-a-hybrid-form) and regenerate appearances. Pass `{ annotations: true }` to import annotations too. Returns `ImportReport` (`imported`, `skipped`, `importedAnnots`, `skippedAnnots`). |
| `doc.Optimize(opts?)` | Optimize in place and return `OptimizeReport`. Runs [form resource pruning](#prune-unused-form-resources), font subsetting, deduplication and compression by default. `jbig2`, `unembedStandard14` and lossy `images` are opt-in. |
| `doc.ConvertToGrayscale(opts?)` | [Convert in place to DeviceGray](#convert-a-pdf-to-grayscale). Accepts `ColorConvertOptions` and returns `ColorConvertReport`. |
| `doc.ConvertColors(opts)` | [Convert in place](#convert-colours-to-gray-rgb-or-cmyk) using `ConvertColorsOptions`. Check the returned `ColorConvertReport` before saving. Any signature field blocks conversion. |
| `doc.OptionalContent.GetLayer(name)` | Return the first `Layer` with that exact name, or `undefined`. Use `Layers` to inspect duplicate names. |
| `doc.OptionalContent.RemoveLayer(layer)` | [Delete one layer](#remove-a-layer-and-its-content), its matching content and annotations, and prune page membership dictionaries. Returns `void`. |
| `doc.FlattenLayers()` | Keep only what the default optional-content configuration shows, then delete the hidden spans, the surviving `/OC` wrappers and keys, and `/OCProperties` → `FlattenLayersReport` (`pagesChanged`, `hiddenSections`, `unwrappedSections`, `hiddenDraws`, `removedXObjects`, `hiddenAnnotations`, `unresolved`). One-way; throws `UnsupportedFeatureError` on a signed document |
| `doc.Sanitize(opts?)` | Remove hidden data in place — `metadata`, `actions`, `attachments`, `annotations`, `forms` (flattened), `layers` (flattened), `privateData` (`/PieceInfo`, `/Thumb`, `/SpiderInfo`, page `/ID`, `/Perms`), each on by default, plus opt-in `pagesToImages` (`{ dpi?, format?, quality? }`), which replaces every page with its rendering and drops the structure tree → `SanitizeReport`, a section per category, `undefined` when kept. Throws `TypeError` for an unknown option and `UnsupportedFeatureError` for any signature field, including an empty field. After success, `Save({ incremental: true })` is refused |
| `doc.ConvertXfaToAcroForm(opts?)` | [Convert saved XFA state](#convert-an-xfa-form-to-an-acroform) using `XfaConvertOptions` → `XfaConvertReport`. Pass `evaluateEvents: true` for supported calculations and layout events. Check `xfaRemoved` after conversion. |
| `doc.AutoTag(opts?)` | [Infer structure](#infer-and-review-reading-order) and tag eligible annotations. Returns `AutoTagReport`. Joins likely table continuations unless `stitch: false`. Throws `UnsupportedFeatureError` on a tagged PDF unless `force: true`. |
| `element.MarkContent(page, region)` | Mark top-level content under this element with a separate MCID per affected stream. Returns the first MCID or `-1` if nothing qualified. |
| `page.ToSvg(options?)` | Return a standalone SVG string with positioned text, [glyph clips for pattern fills](#check-pattern-fills-on-text), and axial and radial gradients. Use [an SVG bundle](#choose-an-output-for-shaded-artwork) for other shadings. See [transparency limits](#check-svg-transparency). |
| `page.PathsToSvg(paths)` | Export selected `PagePath` snapshots as one standalone SVG in the page's rotated CropBox viewport. |
| `page.ToImage(options?)` | Return one encoded page as a `Uint8Array`. The built-in renderer supports [pattern fills on text](#check-pattern-fills-on-text) and [knockout groups](#check-knockout-transparency). [Choose PNG (default), JPEG, TIFF, BMP, GIF or WebP](#choose-a-raster-output-format). Use [`ToPixels`](#read-pixels-from-a-rendered-page) for raw RGBA. |
| `doc.ToHtml(options?)` | Return one [HTML string](#export-pdf-to-html) for all pages. Semantic output preserves [tagged tables](#export-a-tagged-table-to-html) and inlines [figure images](#keep-figures-and-descriptions-together-in-html) by default. Use `mode: 'fixed'` for positioned pages, [backdrops](#choose-an-html-backdrop) and [fillable fields](#export-fillable-html-forms). Use `fragment: true` for body markup without CSS. |
| `doc.ToHtmlBundle(options?)` | Return [files and entry points](#export-selected-pages-and-assets) for `index.html` or one `page-N.html` per selected page with `split: true`. Local links follow exported pages. Set `outlineNav: true` to include bookmarks. |
| `page.ToPixels(options?)`, `page.ToPixelsAsync(options?)` | Render the selected page box to an owned RGBA buffer at the requested size. The asynchronous version yields between rendering and sample conversion. |
| `doc.ToSvgBundle(options?)` | Produce a `page-N.svg` entry point for each selected page. Function and mesh shadings use transparent PNG patches at `patchDpi` (default 144). |
| `page.ToHtml(options?)` | Return [HTML](#export-pdf-to-html) for one page. Semantic output keeps the ancestors of this page’s tagged content, including [tables identified by their cells](#export-a-tagged-table-to-html), and only this page’s [figure images](#keep-figures-and-descriptions-together-in-html). |
| `doc.ToMarkdown(options?)` | [Reconstruct all pages](#export-pdf-to-markdown) as one GFM string with inline images. External mode throws `TypeError`. |
| `page.ToMarkdown(options?)` | Export one page as a GFM string. Uses the same `MarkdownExportOptions` and inline-only restriction. |
| `doc.ToMarkdownAssets(options?)` / `page.ToMarkdownAssets(options?)` | Return `MarkdownExportResult`. Set `images: 'external'` for separate image bytes and relative paths. |
| `doc.ToDocx(options?)` / `page.ToDocx(options?)` | Export to a `.docx` (Office Open XML) as `Uint8Array`. `mode: 'flow'` (default) reflows over the same model `ToHtml` and `ToMarkdown` read: `Heading1`–`Heading6`, styled runs, lists (nested, ordered, task), hyperlinks, images and tables. `mode: 'textbox'` keeps each page's own geometry instead — every run of text becomes a page-anchored `w:framePr` frame at its PDF position, with one section per page carrying that page's size, plus `backdrop: 'raster'` for a glyph-less render of the page's graphics behind the frames and `box: 'crop' \| 'media'`. Images travel inside the package either way, so there is no assets variant |
| `doc.ToTiff(options?)` | Return [one TIFF](#export-selected-pages-to-one-tiff) as a `Uint8Array`. Supply one-based `pages` as a list or range, defaulting to all pages. Frames follow document order. Group 3 and Group 4 require bilevel mode. |
| `doc.ToThumbnails(options)` | Render every page to an encoded image in document order (`Uint8Array[]`), or `[]` for an empty document. Required `{ maxSize }` bounds both pixel dimensions; the longest edge equals it, including enlargement, and aspect ratio is preserved subject to rounding with a one-pixel minimum. Crop box and rotation apply; `{ box: 'media' }` selects the media box. Other image options follow `ToImage`, including format (PNG by default), background and annotations. Invalid sizing or zero/non-finite viewports throw `TypeError` before rendering. |
| `doc.ToContactSheet(options?)` | Render selected pages as one labeled RGB PNG (`Uint8Array`). Preserves page order and repeats. Requires at least one valid page and checks the entire grid against `maxCanvasPixels`. |
| `doc.ExportReadingOrder(options?)` | Export versioned mixed-content blocks in reading order with locations and optional figure assets → `ReadingOrderExport`. |
| `doc.ExportTextRecords(options?)` / `doc.ExportTextRecordsCsv(options?)` | Export positioned words or query matches with source page numbers, offsets and surrounding context. Returns `TextRecordsExport` or a CSV string. |
| `doc.AddImagePages(data, options?)` | [Append PDF pages](#import-scans-at-their-recorded-size) from TIFF, GIF or WebP frames or a single JPEG, PNG or BMP. Zero-based `frames` are sorted and deduplicated. Returns `AddImagePagesResult` and throws if no selected frame decodes. |
| `page.Images` | `ImageInfo[]` of embedded images (recurses into Form XObjects) |
| `page.GetImagePlacements(options?)` | Returns `EditableImagePlacement[]` for inline and XObject draws, including repeated uses and draws in nested forms. Supply a positive finite `minDpi` to flag placements below it on either measured axis. |
| `placement.Hide()` | Omit just this image draw. Enumerate placements again after editing. |
| `placement.Replace(data, options?)` | Replace one draw with JPEG, PNG, BMP or TIFF bytes using `ReplaceImageOptions`. Keeps the original transform and promotes inline images to XObjects. |
| `image.Width` / `image.Height` / `image.Bits` / `image.ColorSpace` / `image.Filter` | PDF image properties and final filter name. Use `DecodeJpx()` for decoded JPEG 2000 dimensions and source precision. |
| `image.RawData` / `image.Decode()` | Read stored bytes or [decode the filter chain](#inspect-a-scanned-page). [JPEG](#jpeg-decoding) passes through as encoded bytes even at 12 bits. [JBIG2](#jbig2-decoding) returns packed 1-bit rows from the first embedded page. JPX samples exclude opacity. |
| `image.DecodeJpx(options?)` | Decode a [JPEG 2000](#jpeg-2000-decoding) XObject to a `JpxImage` using `JpxDecodeOptions`. Other terminal codecs raise `UnsupportedFeatureError`. |
| `image.Save(options?)` | Return an [`EncodedImage`](#export-embedded-images-to-files). Unmasked JPEGs pass through by default. PNG supports alpha and newly encoded JPEG flattens transparency onto white. Unsupported formats raise `UnsupportedFeatureError`. |
| `imageExtension(mediaType)` | Return `'jpg'` for `image/jpeg` and `'png'` for `image/png`, without a leading dot. |
| `image.Replace(data, options?)` | [Replace every use](#replace-or-remove-an-image-resource) of this image on the current page. Keeps transforms and layer membership. |
| `page.InlineImages` | `InlineImageInfo[]` in content order, including forms. Inline operators are absent from `page.Images`. |
| `inlineImage.Remove()` | [Remove the inline operator](#remove-an-inline-image) and any dedicated placement group. Re-enumerate after edits. An address mismatch throws `RangeError`. |
| `image.Remove(options?)` | Remove this page's draws and resource entries for the XObject. `sanitize: true` also prunes unused font, XObject and graphics-state names. |
| `parseContentStream(bytes)` | Tokenize a content stream into `ContentOp[]` |
| `serializeContentStream(ops)` | Serialize `ContentOp[]` back to bytes |
| `new EditableContent(doc, page)` | Low-level editable per-stream op model with Form-XObject copy-on-write (the foundation `Redact`/`ReplaceText` build on) |
| `mapRegions(doc, page, rects)` / `visitContent(doc, page, visitor)` | Map page-space rectangles to the glyphs/images that occupy them; walk content emitting positioned glyph/image/path events. An `ImageEvent` carries the image XObject as `stream` (undefined for an inline image) and the enclosing `mcid`, so marked content can be tied back to the bytes it draws |
| `ContentWalkOptions` | How `visitContent` treats optional content. `skipHidden` defaults to **false**, so a walker sees everything the file holds unless it asks otherwise |
| `ExtractOptions` | What a read API reports about optional content. `includeHidden` defaults to false: `GetText` and friends answer what the page SHOWS |
| `searchText(doc, page, find, opts?)` | Search assembled page text. Returns `TextMatch[]` as for `page.Search`. |
| `redactText(doc, page, find, opts?)` | Redact matching page text using a `Page` handle and return the match count. |
| `replaceText` | Replace every match on a page, re-encoding in the run's own font without reflow. |
| `comparisonToHtml` | Write a `TextComparison` as HTML: deletions in `<del>`, insertions in `<ins>`; a complete document with a summary line, or `{ fragment: true }` for the markup alone. |
| `comparisonToMarkdown` | Write a `TextComparison` as GitHub-flavored Markdown: `~~deleted~~` and `**inserted**` words, or `<del>`/`<ins>` tags at character granularity. |
| `comparisonToJson` | Write a `TextComparison` as JSON, with or without each change's page spans. |
| `comparisonToPdf` | Write a searchable PDF report from a `TextComparison` and return its bytes. |
| `searchAnnotations(doc, page, find, opts?)` | Search each visible appearance independently. Returns `AnnotationMatch[]`. |
| `searchAnnotationText(doc, page, find)` | Search stored annotation entries, including reduced rich text. Returns `AnnotationTextMatch[]`. |
| `extractTables` | Reconstruct a page's tables — the free function behind `page.GetTables`. |
| `extractTaggedTables` | Reconstruct tables from the `/Table` structure tree alone, ignoring geometry. |
| `stitchTables(perPage, options?)` | Join grids by column alignment across adjacent pages. Supply one `Table[]` per page, including blank pages. Use `doc.GetTables()` for grouping by tagged table identity. |
| `extractPaths` | Positioned vector paths for a page — the free function behind `page.GetPaths`. |

> **Breaking change:** `page.Annotations` now returns typed `Annotation` handles
> instead of raw dictionaries. Use `page.Annotations.map(a => a.Dict)` for the
> previous behaviour. Each handle exposes typed, mutable accessors (`Rect`,
> `Color`, `Contents`, `Name`, `ModDate`, `Flags`, `Print`, `Hidden`, `Opacity`).

Errors: `PdfParseError`, `UnsupportedFeatureError`, `InvalidPasswordError`, `ResourceLimitError`, `SeedValueError`, `AiServiceError`.

### HTML

`parseHtml(src)` parses a string as a complete, non-scripted HTML document.
The tokenizer and tree builder recover from malformed markup. For PDF
output pass the tree or the original string to [`AddHtml`](#render-html-to-pdf).

```ts
import { parseHtml } from '@asposefoss/pdf';

const doc = parseHtml('<p>Hello<p>World');
// doc.children[0]            -> <html> element
// html.children              -> [<head>, <body>]
// body.children              -> [<p>Hello</p>, <p>World</p>]
```

Use `parseHtmlBytes(bytes, options?)` when the input is still encoded.
A byte order mark wins over an external `encoding` label. Without either,
the parser starts in UTF-8 and can restart once for a recognised
`<meta charset>`. Reading a legacy file as UTF-8 before parsing can
irreversibly replace characters.

```ts
import { parseHtmlBytes } from '@asposefoss/pdf';
import { readFile } from 'node:fs/promises';

const doc = parseHtmlBytes(new Uint8Array(await readFile('legacy.html')));
// A <meta charset="windows-1251"> is honoured, and so is one sitting past the
// 1024-byte window a browser's prescan gives up on.
```

The parser reads the whole buffer, so it can honour a declaration past
the first 1,024 bytes. Available legacy encodings depend on the Node
build's `TextDecoder`. Unrecognised labels are ignored. For UTF-16
without a BOM, supply the known encoding explicitly.

| Member | Description |
|---|---|
| `parseHtml(src)` | HTML text → `HtmlDocument`. Never throws |
| `parseHtmlBytes(bytes, opts?)` | HTML **bytes** → `HtmlDocument`, sniffing the encoding. Never throws |
| `ParseHtmlBytesOptions.encoding` | An encoding label from outside the document. Beaten only by a BOM; an unknown label is ignored |
| `ParseHtmlBytesOptions` | How `parseHtmlBytes` decodes: `encoding` is the only option |
| `HtmlNode` | Any node of a parsed tree: one of the six kinds below or an `HtmlProcessingInstruction` |
| `HtmlDocument` | The root `parseHtml` returns: its `children` (a doctype among them, if any) and `quirks`. Mutable, with parent pointers |
| `HtmlDoctype` | A `<!DOCTYPE>`: its `name`, `publicId` and `systemId` |
| `HtmlElement` | An element: `ns`, `name`, `attrs` (a `Map`), `children` and `parent` |
| `HtmlText` | A run of character data |
| `HtmlComment` | A comment, and what a bogus `<!…>` or `<?xml …>` parses into |
| `HtmlFragment` | A `<template>`'s content: a real node whose children are not part of the document |
| `HtmlProcessingInstruction` | `<?target data?>`, per whatwg/html#12118. `xml` and `xml-stylesheet` targets stay bogus comments |
| `HtmlElement.ns` | `'html'`, `'svg'` or `'math'` — an inline `<svg>` parses into its own namespace |
| `HtmlElement.content` | A `<template>`'s content fragment. Absent on every other element |
| `AddDocxResult` | What `Page.AddDocx` reports: `skipped`, `usedHeight` and the `remainder` that did not fit. |
| `DocxFlowOptions` | Font lookup via `resolveFamily`, placement feedback via `onSkipped` and operation controls. |
| `DocxFlowResult` | `skipped: DocxSkipped[]` for the import. In a Flow, capture later [placement issues](#review-the-word-import-report) with `onSkipped`. |
| `DocxSkipped` | One construct `AddDocx` did not render as written: `name`, `count`, and `kind` — `'dropped'` or `'degraded'`. |
| `AddHtmlResult` | The two HTML diagnostic arrays, `usedHeight` in PDF points, and the unplaced `remainder` for another rectangle. |
| `HtmlFlowOptions` | Shared HTML input options include [font selection](#use-stylesheet-fonts-in-html-import) via `resolveFamily` or synchronous `resolveFont(src)`, `resolveImage(src, alt)`, `interactiveForms` and `onNotRendered` for placement reports. |
| `HtmlFlowResult` | `skipped` contains rendering diagnostics. `unsupported` contains CSS declarations the cascade could not use. |
| `HtmlElements` | The two HTML diagnostic arrays and the lowered `elements` ready for Flow or `placeElements`. |
| `htmlElements(doc, src, width, options?)` | Prepare an `HtmlElements` result for a containing width in points. Accepts a string or `HtmlDocument`. |
| `HtmlNamespace` | The three namespaces tree construction can produce. |
| `NotRendered` | [Import diagnostic](#convert-html-bytes-and-inspect-diagnostics) with `el` (element or `null`), `construct`, `kind` (`dropped` or `degraded`) and optional `detail`. |
| `describeNotRendered(r)` | One `NotRendered` as the flat string a logger wants — `construct` or `construct:detail` |
| `Construct` | Every construct this stack can report. |
| `ElementPolicy` | What happens to an element's children, and how the element is reported. |
| `CONSTRUCTS` | Every construct name a `NotRendered` record can carry. |
| `title` (document or file import) | A non-empty override for the source `<title>`. Updates `/Info /Title`, XMP `dc:title` and `/ViewerPreferences /DisplayDocTitle`. Without either title, existing metadata remains unchanged. |

The tree has parent pointers. Mutation helpers and context-specific
fragment parsing stay internal. A template's children live under its
`content` fragment. Scripts are inert. See the [parser and rendering checks](docs/superpowers/notes/2026-12-18-html-import.md)
for corpus coverage and the handling of `<selectedcontent>`.

### Markdown

```ts
import { parseMarkdown } from '@asposefoss/pdf';

const doc = parseMarkdown('# Title\n\nSome *emphasis* and a [link](/u).\n');
// doc.children[0] -> { type: 'heading', level: 1, children: [{ type: 'text', value: 'Title' }] }
// doc.children[1] -> { type: 'paragraph', children: [ ... 'text', 'emph', 'text', 'link' ] }

// GitHub Flavored Markdown is opt-in:
const gfm = parseMarkdown('| a | b |\n| :- | -: |\n| 1 | 2 |\n', { gfm: true });
// gfm.children[0] -> { type: 'table', align: ['left', 'right'], children: [ ...rows ] }
```

| Member | Description |
|---|---|
| `parseMarkdown(src, options?)` | CommonMark 0.31.2 text → `MdDocument`. Unrecognized syntax stays literal. Nodes have no source positions. |
| `{ gfm: true }` | Adds pipe tables, task markers, strikethrough, extended autolinks and footnotes. Off by default. |
| `filterDisallowedHtml(html)` | GFM tag filter for HTML output. The parser preserves raw HTML in the tree. |
| `isMdBlock(n)` / `isMdInline(n)` | Distinguish block and inline nodes by `type`. |
| `isMdContainer(n)` | True for blocks containing blocks, including table rows and footnote definitions. Table cells contain inlines. |

`MdItem.checked` distinguishes an ordinary item (absent), an unchecked
task (`false`) and a checked task (`true`). `MdTable.align` holds one value
per column, with `null` for unspecified alignment. Bare URLs and email
addresses recognized by GFM become `MdLink` nodes.

See [Render Markdown to PDF](#render-markdown-to-pdf) for complete examples,
including tagged output, image resolution and overflow. The three
`AddMarkdown` methods also have [async versions](#cooperative-async-methods).

**Footnote numbering.** `MdFootnoteDefinition.index` follows GitHub's
first-citation order, including citations inside definitions. Flow numbers
notes by citations in the document body and applies its `format` and `restart`
options. An early definition that cites another note can therefore change
the order. In the PDF a nested citation stays literal, and a note cited
only that way has no body on the page.

| Member | Description |
|---|---|
| `doc.AddMarkdown(src, opts?)` | Append pages using `MarkdownFlowOptions`, `FlowOptions` and an optional nonempty `title`. Returns `{ pages, skipped }`. |
| `flow.AddMarkdown(src, opts?)` | Append blocks and return `{ skipped }`. Use `onSkipped` to collect subsequent placement messages. |
| `page.AddMarkdown(src, rect, opts?)` | Place into `[x, y, width, height]` with optional `paragraphSpacing` and `structParent`. Returns `AddMarkdownResult`. |
| `markdownElements(src, opts?)` | The mapping on its own → `{ elements, skipped }`, for composing with the flow builders |
| `placeElements(doc, page, els, rect, opts?)` | Place a `FlowElement[]` into one rect → `{ usedHeight, remainder }` |
| `hyphenationLanguages()` | The language tags with bundled hyphenation patterns |
| `TextRun.link` | Make any rich-text run a hyperlink; a `/Link` annotation is placed over its laid-out glyphs. Works in `page.AddTextBlock`, flow paragraphs and table cells, not only in Markdown |
| `flow.AddTable(t, opts?)` / `table(t, opts?)` | Paginate a table across columns and pages, keeping [spanning cells](#span-table-rows-and-columns) together. |
| `lang` (flow option) | Natural language of the flow's content, written to its `/Sect`. Requires `tagged: true` |
| `title` (on `doc.AddMarkdown`) | Sets the document title in Info and XMP and enables `DisplayDocTitle`. Omit to keep existing metadata. |
| `doc.DisplayDocTitle` | Catalog title flag. Defaults to `false`. [Read the full preferences](#set-viewer-preferences) to distinguish omission from an explicit `false`. |
| `faceFor(family, bold, italic)` | Select an authoring font from a resolved family. |
| `resolveFamily(spec)` | Resolve a font or family to four faces. |
| `resolveMarkdownStyle(style?)` | Validate style settings and fill in defaults. |

</details>

## Documentation & Resources

- **[HTML print checks](docs/superpowers/notes/2026-12-12-html-print-fidelity.md)** cover fonts, flex, grid, transformed links, page breaks and the filing comparison.
- **[Interactive form checks](docs/superpowers/notes/2026-12-19-interactive-forms-and-xfa.md)** cover custom calculations, batch filling, dynamic pages, local prototypes and barcode scanlines.
- **[Migration and scope checks](docs/superpowers/notes/2026-12-18-migration-and-scope.md)** cover facade equivalents, document scripts, XFA, Word input, printing and media.
- **[Page rendering checks](docs/superpowers/notes/2026-12-18-page-rendering.md)** cover text modes, pattern fills, clipping, shading, colour modes, overprint, [knockout groups](docs/superpowers/notes/2026-12-18-page-rendering.md#knockout-groups) and [SVG reference images](test/fixtures/svg/PROVENANCE.md#verify-current-output).
- **[Layer removal checks](docs/superpowers/notes/2026-12-19-layer-removal.md)** follow member lists, visibility expressions and page properties through save and reopen.

- **[Standards and document property checks](docs/superpowers/notes/2026-12-18-standards-and-document-properties.md)** cover PDF/A-4, viewer settings, transitions, artifact bounds and image export.
- **[Document colour checks](docs/superpowers/notes/2026-12-18-document-colour-conversion.md)** cover target spaces, inherited resources, skipped content and ICC output compared with Windows Color System.

- **[Raster output checks](docs/superpowers/notes/2026-12-18-raster-output.md)** cover page formats, packed samples, fax compression and multi-frame TIFF import.
- **[Incremental save checks](docs/superpowers/notes/2026-12-18-incremental-save.md)** cover object changes, revision boundaries, external fixtures and earlier signatures.

- **[Form template checks](docs/superpowers/notes/2026-12-18-form-template-editing.md)** cover field ownership, names, placement, removal, appearances, export policy and calculation before saving.
- **[XFA data and event checks](docs/superpowers/notes/2026-12-18-xfa-data-and-events.md)** cover indexed bindings, packet preservation, saved values and conversion diagnostics.
- **[Extraction checks](docs/superpowers/notes/2026-12-18-extraction-fidelity.md)** cover styled text, borderless tables, annotation searches and multi-stream tagging.
- **[HTML import checks](docs/superpowers/notes/2026-12-18-html-import.md)** cover parsing, CSS, flow layout, diagnostics and saved PDFs.
- **[HTML export checks](docs/superpowers/notes/2026-12-18-html-export.md)** cover [figure sources and ruled cards](docs/superpowers/notes/2026-12-19-semantic-figures-and-tables.md), selectable text, widget appearances and vertical glyph positions.
- **[JBIG2 decoder checks](docs/superpowers/notes/2026-12-18-jbig2-decoding.md)** cover region assembly, Huffman tables and bit-level comparisons with reference images.
- **[Authoring checks](docs/superpowers/notes/2026-12-18-authoring.md)** cover FreeText fonts, drawing tags, table spans, tiling patterns, SVG reuse, template placement and catalog actions. See also [proof sheets, block rotation and Standard-14 widths](docs/superpowers/notes/2026-12-19-proof-sheets-and-text.md).
- **[Font sourcing checks](docs/superpowers/notes/2026-12-18-font-sourcing.md)** cover folder discovery, face selection, Type 1 conversion, collections and the four-face Macintosh fixture.
- **[Bookmark interchange checks](docs/superpowers/notes/2026-12-18-bookmark-interchange.md)** cover C++ round trips, Java and C# compatibility, and the HTML link policy.
- **[Accessible structure checks](docs/superpowers/notes/2026-12-18-accessible-structure.md)** cover inferred roles, continued tables and logical XML after reopening.
- **[AI copilot checks](docs/superpowers/notes/2026-12-17-ai-copilots.md)** cover client requests, searchable scans, summary budgets, answer citations and saved figure descriptions.
- **[PDF-to-XLSX checks](docs/superpowers/notes/2026-12-16-pdf-to-xlsx.md)** cover SpreadsheetML, stitched and nested tables, literal text and picture placement.
- **[Interactive worksheet checks](docs/superpowers/notes/2026-12-16-interactive-worksheet-forms.md)** cover field placement, calculations across sheets, cached displays and repeated imports.
- **[Scan workflow checks](docs/superpowers/notes/2026-12-16-scan-workflows.md)** cover visual duplicates, blank separators, editable segments and clipped grid cells.
- **[Redaction coverage checks](docs/superpowers/notes/2026-12-16-redaction-coverage.md)** cover review outlines, overlapping annotations, fields, tagged overlays, saved objects, accessibility text, vector geometry and repeated tagged Forms.
- **[Static spreadsheet conversion checks](docs/superpowers/notes/2026-12-16-static-spreadsheet-conversion.md)** cover workbook import, PDF pagination, typed cells, stacked tables and independent reader checks.
- **[Signed saves and file output checks](docs/superpowers/notes/2026-12-16-signed-saves-and-file-output.md)** cover revision selection, certification, replacement failures and competing writers.
- **[Protected-document interoperability checks](docs/superpowers/notes/2026-12-16-protected-document-interoperability.md)** cover version handling, encrypted revisions, recipient keys and signature verification.
- **[XML and workflow interoperability checks](docs/superpowers/notes/2026-12-16-xml-workflow-interoperability.md)** cover the .NET fixtures, local tests and host printing decision.
- **[Feature showcase](examples/feature-showcase/)** — a worked example covering text and image authoring, every AcroForm field type, sixteen
  annotation subtypes, tables, vector graphics, flow layout, tagged PDF, standards validation,
  and digital signatures.
- **[CHANGELOG.md](CHANGELOG.md)** — release history.
- **[Third-party notices](THIRD-PARTY-NOTICES.md)** and **[font sources](fonts/SOURCES.md)** — attribution, licenses, and bundled font provenance.
- **[AGENTS.md](AGENTS.md)** and **[CLAUDE.md](CLAUDE.md)** — the agent-facing development
  workflow for this repository.
- **[Design and implementation records](docs/superpowers/)** — dated specs, plans, and verification notes.
- **[docs/epub-calibre-verification.md](docs/epub-calibre-verification.md)** — how EPUB export
  was hand-verified in a real reader (Calibre 7.26.0) beyond the suite's own structural
  conformance checks.
- Found a bug or have a feature request? [Open an issue](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-TypeScript/issues) on GitHub.

## Scope and Limitations

- **[Brotli output](#save-streams-with-brotli)** requires an extension-aware
  reader. Avoid this filter for PDF/A or PDF/X. [PDF/A-1 flattening](#flatten-transparency-for-pdfa-1)
  fixes the visible resolution of affected pages. Retained text depends on
  what the existing font mappings can decode.
- **[Plain-text import](#render-plain-text)** refuses missing glyphs.
  [Feature selection](#choose-opentype-features) depends on the embedded
  face and the shaping engine. Supplying a feature tag cannot add a missing glyph.
- **[Thumbnails](#render-page-thumbnails)** retain every encoded result.
  For large documents, use `page.ToImage` in a loop to consume one page at a time.
- **[Cancellation](#cancel-operations-and-report-progress)** takes effect at
  checkpoints. Allow time for the current unit to finish and keep the original
  bytes if you need to discard partial edits. A synchronous method blocks
  timers until it returns or throws.
- **[AI and OCR](#connect-an-ai-model)** use a model or engine you supply.
  Review answers against the returned excerpts, compare OCR boxes with the
  page and check figure descriptions for meaning. Generated descriptions
  alone cannot establish PDF/UA conformance. `MakeSearchable` and
  `GenerateAltText` reject documents with signature fields, including blank
  ones, with `UnsupportedFeatureError`. Work on a copy if you need to
  discard partial edits after cancellation.
- **hOCR import** reads `ocrx_word` and `ocr_word` elements with integer
  `bbox` coordinates. It skips blank words and invalid word boxes before
  the OCR pipeline counts dropped spans. Multiple `ocr_page` elements or
  an invalid page box raise `PdfParseError`, reported as a failed page
  through the engine. Supply your own recognizer. The importer does not
  run scripts, load referenced images or infer words from line boxes.
- **Generator XML** supports document and page sizes, landscape orientation,
  margins, text states, numbered headings (levels 1–6), text cells with row
  and column spans, fixed or equal column widths, repeated header rows,
  uniform borders, raster images and in-flow graphs containing lines,
  rectangles, circles and ellipses. Lengths default to points. Generator
  units use 28.7 points per cm and one point per px. Layout uses the
  TypeScript Flow engine, so line and page breaks can differ from .NET.
  Unsupported elements such as floating boxes, missing resources and
  invalid layouts fail before pages are appended. XSLT execution belongs to
  the caller. `SaveXml` exports the templates held in memory. It excludes
  existing PDF graphics, independently authored content and later PDF edits,
  including page removal and redaction. Saving and reopening a PDF does
  not restore these templates.
- **Glyph recovery** is off by default. It requires an embedded symbolic
  TrueType font with only Windows Symbol or Macintosh byte maps, no glyph
  names, no `/Encoding` or `/ToUnicode`, and a mapped code below 32 in the
  selection. With `actualText: true`, replacement spans take precedence.
  Recovery compares normalized outline points against the supplied faces.
  Different designs or curve representations can remain unmatched. A blank
  glyph can match an explicitly supplied space by advance width. Ambiguous
  or unmatched shapes and incomplete comparisons contribute no text.
  Recovery affects only the current page read or search. It leaves the PDF,
  rendering, replacement and redaction unchanged.

- **Logical XML** — `ToXml()` exports authored roles and merges the direct
  `/A` dictionaries in order. Later entries win. Attribute names are sorted,
  arrays are comma-separated and numbers use up to four decimal places.
  XML names use `_xHHHH_` escapes for unsupported characters. Invalid XML
  text characters become U+FFFD. The export omits unmarked text, annotation
  targets, class-map expansion and separate metadata such as `/Alt` and
  `/ActualText`. Use `GetStructTree()` to inspect those properties.

- **Column stacking** requires horizontal text, clear gutters, aligned line starts, and room for every column inside the page body. Spanning headings, unsupported drawing or tagging, and highlights that cannot be assigned to a column cause the entire edit to skip. The report explains the skip and the page retains its original layout.

- Blank-page segmentation inherits the renderer's limits and resolution. Text boundaries use each page’s extracted text. Image-only lettering needs a searchable text layer to match.

- Scan inspection describes this renderer’s output at the selected resolution. Visually identical pages can carry different hidden OCR, metadata or interactive behavior. Rendering limits apply during inspection and duplicate confirmation. An undecodable painted image raises `UnsupportedFeatureError`, including unsupported image bit depths.

- **Plain-text import requires font coverage for every character.** Courier is
  the default; Unicode needs a covering embedded font. This strict check also
  applies when the font enables shaping, including joiners without their own
  glyph. Layout uses non-breaking spaces to preserve indentation and repeated
  spaces, so extracted PDF text contains U+00A0 at those positions.
- **`ReplaceFont` draws vertical text as the new face designs it** — each glyph is the face's own vertical form (its `vrt2`, else `vert`, feature) and is placed by the face's own vertical metrics (`vhea`/`vmtx`, written as `/W2`), so the pen positions are kept while the ink follows the new face rather than the old font's glyph offsets. A face with no vertical feature draws its horizontal forms, and one with no `vmtx` gets the standard default of a 1 em advance with the origin 880 units up. A vertical form that is also the face's glyph for another character (a presentation form such as U+FE11) extracts as the character it stood in for.
- **Resource limits reduce known amplification; they do not make a hostile file safe** —
  `LoadLimits` bounds the paths listed under *Open Untrusted PDFs Under Resource Limits*, but it
  bounds each structure separately, not the process: the defaults together admit several
  gigabytes (a 2^28-pixel render canvas alone is about 4 GB of `Float32Array`), and nothing
  bounds CPU time. Process documents you did not write in a separate process with an operating
  system memory and time limit — `worker_threads` `resourceLimits` cap the V8 heap, not the
  `ArrayBuffer` memory where decoded streams and canvases live. See the detailed reference for the
  paths that are not covered.
- **Password encoding** — encrypted input and output use UTF-8 for supplied passwords. Revision 6 uses the supplied UTF-8 bytes without SASLprep normalization.
- **Cross-reference layout** — A standalone save normally writes a classic
  table. `compressed: true` selects a stream and compressed object streams.
  An [incremental save](#save-an-incremental-revision) always appends a
  classic table, even on a stream base. Removed content remains in earlier
  bytes. Reopen the result to see the new [revision list](#inspect-earlier-revisions).
- **Page-copy navigation** — `ExtractPages` keeps local links between selected pages. `Split`
  uses a separate pruning policy that drops local annotation targets by default. Supply
  `Split({ prunePolicy })` to customize that policy. See [page extraction](#split-and-merge-documents).
- **[Shared widgets](#share-a-form-field-across-pages)** work with text,
  checkbox, choice and push button fields. Radio, signature and unknown
  field types raise `UnsupportedFeatureError`. Each existing widget must
  belong to one field and occur once in page annotation arrays. Edits
  affect the AcroForm. A hybrid form's XFA packet stays unchanged.
  A failed widget edit, rename, split or clone leaves the original field
  tree intact. This guarantee applies to each call. Successful earlier
  edits remain in the document.
  [Cloning](#clone-a-field-within-or-between-pdfs) supports the same four
  types. It rejects all signature fields, including unsigned placeholders.
  Name collisions and invalid placements fail before any fields are added.
  [Moving a widget](#rename-fields-and-place-widgets) has the same field
  type restrictions. Renaming a signed signature field is unsupported.
  `SplitWidgets` accepts a terminal field or its full name. A named group
  raises `UnsupportedFeatureError`. An unknown or ambiguous name, a stale
  or foreign field handle, or an invalid page raises `RangeError`.
- **[Form appearances](#align-field-text-vertically)** use Standard-14
  metrics and approximate non-standard appearance fonts with Helvetica.
  Explicit `valign` applies to one generation or flattening call. A
  [save-time calculation](#recalculate-form-fields-on-save) can regenerate
  changed fields. A report callback can stop the write, but earlier
  calculated values remain in memory. Signature and push button fields
  have no writable `Value`.
- **FDF/XFDF scope** — [XFA data stays separate](#edit-a-hybrid-form). `ExportFdf`/`ExportXfdf`/`ImportFdf`/`ImportXfdf` round-trip text, checkbox, radio, and choice values, plus (with `{ annotations: true }`) the 18 XFDF annotation types. Field reconfiguration entries (`/SetFf`, `/ClrFf`, `/SetF`, `/ClrF`), embedded FDF JavaScript, and page-level FDF data (`/Pages`, `/Differences`) are **not** carried. An annotation whose type is outside the XFDF vocabulary is reported in `skippedAnnots` rather than guessed at.
- **DOCX flow mode reflows** — `ToDocx()` concatenates pages with **no page break** between them, exactly as `ToHtml` and `ToMarkdown` do. Headers, footers, footnotes and revision tracking are not exported, because the document model records none of them.
- **Emphasis is inferred, not read** (in all three exports) — a PDF records a *font*, not an emphasis. Bold and italic are derived from the producing font's descriptor and `/BaseFont` name, so a document that sets bold by using a bold face is recovered and one that fakes it with a stroke width is not.
- **The package writer has no ZIP64**, so it refuses an archive above 4 GB or 65535 entries, and **Word compatibility is unverified in CI**: the tests prove the package is structurally conformant to ECMA-376, not that any particular consumer opens it.
- **XMP schema checks run during PDF/A validation.** `SetXmpValue` accepts any
  supported XMP value for a property. `ValidatePdfA` checks predefined and
  declared extension-schema types for PDF/A parts 1–3. `ConvertToPdfA` can
  repair some value shapes, such as a Bag written where the schema requires
  a Seq, and reports unresolved values.
- **No CFF2 and no variable-font instancing, by decision** — the two halves are separate. *An embedded CFF2 program* (PDF 2.0's `/FontFile3 /Subtype /OpenType` carrying a `CFF2` table) is not read: there is no CFF2 charstring interpreter and no subsetting of an `ItemVariationStore`. Such a document still opens, and its text still extracts through `/Widths` and `/ToUnicode`, but its glyphs are not drawn from the program. `AddFont` does not accept a CFF2 font either; it throws `UnsupportedFeatureError` naming CFF2. *A variable font found on the system*, as a render substitute (`RegisterRenderFontFolder`) or through `LoadFontByName`, is used at its **default instance**. `fvar`, `gvar` and `avar` are not applied, and its named instances are not indexed as separate faces, so asking for Bold from a variable family gets the default face. A system face whose only outlines are CFF2 is left out of the index altogether, so a lookup falls through to the next usable face rather than choosing one it cannot draw. Few PDFs embed a CFF2 font today. Rendering through a Bahnschrift- or SF-style system face is the case that shows the limit: it draws in the family's default weight.
- **Network access** — ordinary PDF opening and rendering run offline. `httpTimestampProvider(url)`
  and `openAiModel(baseUrl, opts)` use the endpoint you provide. Check
  [what each AI operation sends](#connect-an-ai-model) before using a remote provider.
  Signing a prepared field can also
  contact its HTTP(S) timestamp URL when the field requires a timestamp and you supply no TSA.
  Signature verification uses offline evidence by default. To query certificate endpoints,
  configure exact allowed origins and a transport as shown in [revocation discovery](#discover-revocation-endpoints).
  HTML, Markdown, and SVG imports delegate external image references to your
  `resolveImage` callback. `htmlFileToPdf` can also read relative image paths
  confined to the input directory. Stylesheet font URLs can be supplied through
  `resolveFont`.
- **[DOCX input](#render-a-word-document)** reflows a WordprocessingML
  package. Legacy binary `.doc` is unsupported. Section layouts, floating
  objects, tracked changes, fields, fonts and notes can change appearance.
  Review [dropped and degraded content](#review-the-word-import-report)
  and compare important pages with the original. The [Word and LibreOffice
  corpus](test/fixtures/docx/PROVENANCE.md) checks the source model. It
  cannot establish identical pagination.
- **Paper forms barcodes are reproduced, checked against Reader, and partly unverifiable**
  - **The content.** Acrobat's tab-delimited content is reproduced from rules read off Adobe Reader 26.1's own script engine, so it is evidence from one producer and one version. Acrobat's XML encoding is recognised but not recomputed, and is reported.
  - **Not checked against Acrobat Pro.** None of it could be checked against Acrobat Pro, which was not available. That covers how Acrobat turns the content into symbol bytes (character encoding, ECI, `/DataPrep` compression) and which `/PMD` keys it needs, so an Acrobat Pro that redraws a field we created may size its symbol differently.
  - **Reader.** Reader neither recomputes nor draws these barcodes: Acrobat's script needs an object Reader lacks, so the value becomes a single space there. A paper barcode therefore stays current only in Acrobat Pro or through this library.
  - **`json` encoding.** It has no script, so only this library keeps it current.
- **No lazy or streaming open, by decision** — `Document.Open` parses every object in the file (about 670 bytes each) and keeps the input bytes alive, because an encoded stream payload is a view into them rather than a copy. Stream payloads are *not* decoded on open: page content, images and fonts are decompressed only when something reads them, and the decoded bytes are not retained by the object model. So what separates this from a streaming opener (such as Aspose.PDF for Python's `open_streaming`) is the number of objects, not the size of the content. Lazy object parsing is declined because the whole-document operations depend on a fully materialized model: `Save()`'s mark-sweep and compact renumbering, the incremental-update delta that compares every object against the document as opened, and the all-objects validation scans. A partly parsed model would have to report objects nobody had looked at as unchanged, and that is exactly the assumption the incremental writer refuses to make for the objects it can see. To bound memory on large or untrusted input, lower `LoadLimits`' `maxObjects` and `maxFileBytes` (see *Open Untrusted PDFs Under Resource Limits*).

### Map facade operations to Document and Page

Use the document and page methods directly. The package has no Java-style
facade classes or Python-style plugin layer. Open a `Document` with
`Document.Open(bytes)` or `Document.OpenFile(path)`. Use `doc.Save()`
to obtain bytes or `doc.WriteTo(path)` to write a file. The file helpers
below are asynchronous.

| Facade or plugin operation | TypeScript equivalent |
|---|---|
| `PdfFileEditor.Concatenate`, Python `Merger` | [`Document.Merge(...docs)`](#split-and-merge-documents) or [`await mergePdfFiles(paths, outPath)`](#merge-pdf-files-on-disk) |
| `PdfFileEditor.SplitToPages`, Python `Splitter` | `doc.Split()` or `await splitPdfFile(inPath, outDir)` |
| `PdfFileEditor.Extract` | `doc.ExtractPages(numbers)` with one-based page numbers |
| `PdfExtractor.ExtractText`, Python `TextExtractor` | `page.GetText()` |
| `PdfExtractor.ExtractImage` | `page.Images` or `await saveImagesFile(inPath, outDir)` for embedded images |
| Python `Optimizer` | `doc.Optimize(opts?)` |
| `PdfFileStamp` | `doc.AddWatermark(opts)`, `page.StampWith(src, opts?)`, `doc.Overlay(src, opts?)` and [page-local removal by ID](#remove-content-stamps-by-id) |
| `PdfPageEditor` | `page.Rotate`, `page.Resize(box, opts?)`, `doc.NUp(cols, rows, opts?)` |
| `FormEditor` | [`doc.Form` for AcroForm fields, separate methods for XFA](#choose-a-form-editing-workflow) |
| `PdfFileInfo` password role | [`doc.Authentication.role` and `doc.Authentication.emptyUserPassword`](#open-encrypted-pdfs) |
| `PdfFileSignature` | `await doc.Sign(signer, opts)`, `await doc.Certify(signer, opts)` or [`await doc.VerifySignatures(opts)`](#review-signature-evidence-before-editing) |
| `PdfFileSignature` approval removal | [`await doc.PreviewSignatureEdit(options)` and `await doc.ClearSignature(options)`](#clear-an-approval-signature) |
| `PdfFileSignature` reader rights removal | [`await doc.PreviewUsageRightsRemoval()` and `await doc.RemoveUsageRights(options)`](#remove-reader-usage-rights) |
| `PdfConverter` | [`page.ToImage()` or `doc.ToTiff()`](#choose-a-raster-output-format) for rendered pages |
| Print preparation | [Set viewer preferences and save the sheets](#prepare-a-pdf-for-printing). The host submits the job. |
| Multimedia annotations | [Store and inspect](#store-and-inspect-media) sound, movie, screen and rich media annotations. A viewer handles playback. |

For a hybrid PDF, decide which representation must change. [Native XFA
edits](#write-saved-xfa-dataset-fields) preserve the template and leave
AcroForm widgets alone. [Conversion](#convert-an-xfa-form-to-an-acroform)
produces editable fields and can replace dynamic pages. Review `fields`,
`skipped` and `xfaRemoved` before saving. [Flattening](#flatten-annotations-and-forms)
is a separate step that paints widget appearances and removes the form.
A field without a widget has no appearance to flatten.

### Choose how to handle document scripts

Opening a PDF never runs its scripts. The library stores actions and
interprets only supported form expressions through dedicated parsers.
It does not provide a general JavaScript runtime.

| Goal | Request | Result or limit |
|---|---|---|
| Inspect scripts a viewer might run | [`doc.GetOpenAction()` and `doc.GetJavaScripts()`](#set-document-open-behaviour-and-document-level-javascript) | The opening action and named scripts are independent. Check field actions separately. Removing one named script leaves other actions in place. |
| Apply standard AcroForm rules | [`form.Recalculate()`, `form.CheckValues()` or `form.EnforceRules = true`](#recalculate-and-format-a-filled-form) | Native AForm recognition accepts one supported call with literal arguments. Checking reports rejections. Enforcement can refuse a value without rewriting it. |
| Calculate or format custom expressions | [`customScripts: true`](#enable-custom-calculations-and-formats) on the relevant call | A limited interpreter can use named helpers. Check `unrecognised` after calculation. Failed calculations retain the old value. |
| Update totals while saving | [`doc.Save({ recalculate: true })`](#recalculate-form-fields-on-save) | Opt in at save time. Calculations can change values in memory, including in signed documents. |
| Apply XFA load events | [`doc.ConvertXfaToAcroForm({ evaluateEvents: true })`](#evaluate-xfa-events-during-conversion) | A separate JavaScript and FormCalc subset runs during conversion. Inspect `skipped` for unsupported events. |

AForm date recognition requires an exact picture match. Negative styles
1 and 3 omit red colouring. A downstream viewer can run stored scripts
under its own policy. Review [sanitisation](#remove-hidden-data) before
distributing a file that must omit active content.

<details>
<summary>View Full Limitations Reference</summary>

#### Detailed Limitations Reference

- **What `LoadLimits` does not cover** — the policy governs `Document.Open`, `OpenFile` and the work
  done on the resulting document; it is a reduction of known memory and CPU amplification, not a
  proof that every denial-of-service technique is bounded. Not covered today: **CPU time** (there
  is no timeout, and an algorithm that is expensive within every bound — a large shading, a
  deeply nested `:has()` selector in `AddHtml`, a JBIG2 or JPX image just under the pixel bound —
  simply runs); **combined memory**, since each bound is separate — the defaults together admit
  about 6 GiB for one page render (see *Open Untrusted PDFs Under Resource Limits*);
  **recursive walks nobody has probed** — every public operation was run over files 200,000
  levels deep and each walk that overflowed is now bounded, but a walk that fixture did not
  reach could still end in a `RangeError` rather than a `ResourceLimitError`;
  **the content token budget is per page, never per document** — every walk that follows a
  page's content (`GetText`, `GetPaths`, `ToImage`, `ToSvg`, the exports, `Optimize`'s
  scans, redaction, the validators) counts that page and every form it draws against one
  budget, while `ConvertColors`, `FlattenLayers` and `RemoveLayer` parse each distinct
  stream once and count it on its own; **CPU time on inputs other than a PDF** — image files and
  web fonts decode under the document's pixel and decode-size limits, HTML, CSS, SVG and XML nesting
  under `maxNestingDepth`, and the content an SVG import emits under `maxContentTokens`, but
  `AddHtml` and `AddMarkdown` are not bounded in TIME: deeply nested HTML blocks, a very long
  paragraph and long runs of Markdown delimiters are known to be slow, and Markdown nesting relies
  on its parser's own 1,000-level cap; and **font parsing beyond one glyph** — each glyph's
  charstring, composite expansion or outline program is bounded by `maxGlyphOperations` and each character map by
  `maxContainerItems`, but a font with tens of thousands of glyphs each just under the bound is
  bounded only per glyph, so drawing all of them multiplies. `mergePdfFiles` accepts
  caller-supplied `limits`. File helpers such as `splitPdfFile` and `savePageImageFile` apply the
  defaults. A `/Prev` cycle is damage rather than a limit: the file opens through recovery and
  `doc.recovery` names the cycle.
- **[Damaged-file recovery](#read-the-recovery-report) is partial.** A scan
  finds `N G obj` headers and can revive deleted objects if the free entries
  are gone. Compressed objects have no individual headers. A surviving
  `/ObjStm` may yield only some members, and even a parseable member can
  contain altered data. Missing catalog or page-tree data can prevent opening.
  [Load limits](#open-untrusted-pdfs-under-resource-limits) still apply.
  If the trailer and `/ID` are lost, Standard revisions 2–4 (RC4 and AES-128)
  cannot derive the key. AES-256 and PubSec can derive keys without that ID.
  Recovered inputs require a full rewrite before incremental edits or signing.
  A rewrite drops unreachable objects and can invalidate existing signatures.
  then reopen the result before signing. A rewrite can invalidate signatures.
- **Saving an encrypted document** — `Save()` reuses the original `/Encrypt` dictionary and file key for supported output ciphers. This preserves the distinct owner and user credentials. Preservation requires the trailer's `/ID` and throws `UnsupportedFeatureError` for AESV4 or a missing ID. For a full rewrite, pass `Save({ incremental: false, encrypt: false })` to write plaintext or supply new `encrypt` options to re-encrypt.
- **Public-key (PubSec) encryption** supports RSA recipients (RSAES-PKCS1-v1_5 or RSAES-OAEP key transport), EC recipients (ECDH-ES via `KeyAgreeRecipientInfo`, `dhSinglePass-stdDH-*kdf` + AES key wrap), and per-recipient permission groups (recipients sharing a permission set are grouped into one CMS envelope over a shared seed). Not supported: cofactor-DH KDF schemes, the `RecipientKeyIdentifier` rid form (only `issuerAndSerialNumber` is emitted/matched), and mixing password and certificate recipients in one document. Permissions are surfaced via `doc.Permissions` but not enforced.
- **Linearization requires plaintext** — `linearized: true` rejects encryption, incremental saves and `streamFilter`. For an encrypted input, explicitly request `encrypt: false` to write plaintext. Compressed linearization rejects documents declaring PDF/A-1. The writer emits the page-offset and shared-object hint tables. Optional thumbnail, outline, thread, named-destination and form hints are omitted. Use `qpdf --check-linearization` for an independent check.
- **Text decoration is per-call, not per-run** — `underline` / `strikethrough` / `background` apply to a whole `AddText` / `AddTextBlock` call; there is no per-character or per-span decoration, and no double / wavy / dotted rule styles. Each stamp is decorated independently, which shows in a TOC row: it is three stamps (title, dot leader, page number), so its underline breaks at the `leaderGap` blanks either side of the leader rather than running unbroken across the row. `flow.AddList` decorates the item marker and the item body the same way — two runs with a blank gutter between them, not one rule spanning both. Standard-14 vertical metrics are per family (Helvetica / Times / Courier), not per face — bold and italic differ from their family's roman by under 2% of an em.
- **Auto-tagging is heuristic** — `doc.AutoTag` uses page layout and top-level page content. It can miss reading order across columns, contents entries without dot leaders, footnotes outside the bottom quarter of an upright page and complex math. It does not infer MathML, resolve printed page labels to physical pages, or tag text nested inside Form XObjects. Table tags use `Table > TR > TH/TD` with a first-row header heuristic. Section grouping, nested tables and exact rotated cell regions remain outside auto-tagging. Review roles, reading order and alternative text before claiming accessibility conformance.
- **Tagged-PDF authoring tags what you author** — `CreateStructTree` and the `tag` / `AddAnnotation` / `NextMcid` APIs build a structure tree and tag content you add; `AutoTag` (above) infers structure for pre-existing untagged content heuristically. Typed attribute interpretation covers the Table, List, and Layout owners; other owners (`/PrintField`, `/Artifact`, `/XML`/`/HTML`/`/CSS`, …) remain available only through the raw `Attributes` passthrough. Authoring into a `/ParentTree` that uses an intermediate `/Kids` number tree (some large imported tagged PDFs) throws `UnsupportedFeatureError` — trees built by `CreateStructTree` use a flat `/Nums`. A page copied multiple times in a single `ExtractPages` call carries structure only on its first occurrence.
- **Optional content** — a hidden layer is honoured everywhere it is asked about. It does not paint in `ToImage`/`ToSvg`/`ToHtml`, and `GetText`, `GetTextFragments`, `GetStructuredText`, `GetPaths`, `GetTables` and `Search` all leave it out — pass `includeHidden` to read what the file *contains* instead, which is what a forensic read or a redaction audit wants. That covers a marked-content section, an `/OC` on an image or form XObject, and an `/OC` on an annotation alike; `FlattenAnnotations` and `SearchAnnotations` follow the same rule, since both are defined by what a static render draws, while `ReplaceText`/`RedactText`/`MarkRedactText` always act on everything the file holds. A group's `/Usage` is read, written and applied through a configuration's `/AS` for the View, Print and Export events. A named configuration can be adopted — `oc.ApplyConfiguration(preset)` copies its state into `/D`, the one state everything above reads, and `oc.SaveConfiguration(name)` snapshots `/D` first, since applying overwrites it. A document can also be flattened down to what one configuration shows — `doc.FlattenLayers()` deletes the hidden marked-content spans from the streams they sit in (page content, form XObjects, tiling patterns, Type 3 glyph procedures, soft-mask groups and annotation appearances alike), drops hidden XObject draws and hidden annotations with their resource entries, removes every surviving `/OC` wrapper and key, and deletes `/OCProperties` — so the hidden content is gone rather than left unreferenced, and a PDF/A-1 conversion after it keeps only what was shown rather than revealing everything. An `/OC` operand that is an inline dictionary, or a name no `/Properties` entry claims, is left exactly as written rather than guessed at and counted as `unresolved`; the flatten is one-way and is refused for a signed document. What is **not** implemented: `/User` is never evaluated, since it names a person or organisation to match against whoever is viewing and this library has no viewer identity, and a configuration's `/Intent` does not filter which groups are considered. Authoring covers new OCGs, `/Order` nesting under a parent layer (an existing label-only string heading is preserved, but none can be created) and `/OC` tagging of graphics, images and annotations; [layer removal](#remove-a-layer-and-its-content) updates existing membership dictionaries and their `/VE` expressions, while authoring new membership expressions is unsupported, `/RBGroups` is pruned by `RemoveLayer` but never authored, and `BeginLayer`/`EndLayer` are not auto-balanced.
- **C# bookmark XML** — the [tested .NET reader](test/fixtures/csharp-bookmarks/PROVENANCE.md) ignores `Open` on import and misreads view coordinates even in its own exports. Check page views and expansion states after importing into that version of .NET.
- **C++ bookmark XML** — the [tested C++ exporter](test/fixtures/cpp-bookmarks/PROVENANCE.md) can emit invalid `&#0;` references when reading Unicode strings from a PDF. Import rejects these files. The C++ exporter trims title whitespace and prints view coordinates with six significant digits.
- **[HTML bookmark indexes](#export-a-bookmark-index)** show all levels of the outline. They preserve bold and italic text but omit colour, expansion state and explicit page view coordinates. The URL policy filters schemes. It does not check whether a permitted destination is trustworthy or available.
- **Layer export** — `Page.SaveLayer` follows page content and nested Form XObjects. Patterns, soft masks and Type 3 glyphs are copied as rendering resources. Layer tags inside those resources are not selected independently. Use redaction for sensitive content.
- **[Text rendering](#read-the-text-rendering-mode)** depends on the output.
  Fixed HTML draws stroked text as fills. Missing outlines can leave later
  content unclipped. Invisible text can still be extracted.
  Use [redaction](#redact-content) to remove sensitive content.
- **PDF/UA validation is a curated subset** — `doc.ValidatePdfUa()` checks machine-verifiable rules for PDF/UA-1 by default. Pass `2` to select PDF/UA-2. It does not validate reading-order correctness, table header / `/Headers` association, or link-text adequacy, and performs no rendering-based checks. [`UntaggedContent`](#tag-drawings-and-mark-decoration) is a heuristic warning for text, images, fills and strokes. Check the reading order and meaning of each figure separately. A passing report is necessary but not sufficient for full PDF/UA conformance. At part 2, two scopes are deliberately narrower than the standard: the private-use check on human-readable strings covers a curated set of entries this library models as text (document metadata, outline titles, annotation and field text, structure `/Alt`, `/ActualText`, `/E` and `/T`, and attachment descriptions) rather than every string in the file, which would report on binary values such as `/ID` and encryption or signature data; and a `/Lang` on a marked-content sequence is examined only when that sequence encloses at least one glyph.
- **PDF/A validation is a curated, decidable subset** — `doc.ValidatePdfA(level)` checks supported ISO 19005 rules for parts 1–4 against the catalog, metadata, resources and content streams. Parts 1–3 include XMP extension-schema and property-value checks. It reads an output-intent profile’s ICC header far enough to learn the data colour space it declares, but does **not** otherwise parse ICC profiles for validity, verify glyph presence inside embedded font programs, perform any rendering-based or visual-fidelity check, or recursively validate *embedded* PDFs as PDF/A. Some checks are heuristic (device-color detection from content operators; standalone ICC-stream `/N`). A passing report is therefore **necessary but not sufficient** for certified PDF/A conformance.
- **PDF/A conversion is best-effort** — `doc.ConvertToPdfA` fixes what is deterministically fixable and reports the rest as `unresolved`. By default it tries bundled substitutes for the twelve Latin Standard-14 faces. With `embedFonts: true` it also tries compatible registered fonts and records refusals in `fontEmbedding.skipped`. A missing face, incompatible advance or restricted embedding permission can leave a `FontEmbedded` finding. [PDF/A-1 flattening](#flatten-transparency-for-pdfa-1) can resolve transparency on eligible pages. It cannot transcode LZW/JPX/JBIG2 streams, resolve external streams or reference XObjects, or rewrite a non-standard rendering-intent `ri` operator inside a content stream. Level `a` (auto-tagging) is out of scope. Because conversion re-validates, `passed` is true only when the validator agrees. At [part 4](#validate-and-convert-pdfa-4), check the following unresolved cases.
  - An unsupported image bit depth (`ImageKeys`) or halftone type (`Halftone`)
    requires a separate change to the image or print settings.
  - The converter keeps `/ToUnicode` maps with prohibited code points
    (`ToUnicodeContent`) and unsupported `/Named` navigation actions.
  - A missing embedded file (`EmbeddedFilesRequired`) requires a real
    attachment for PDF/A-4f. The library's own revalidation covers its
    implemented rules only.
- **PDF/X validation covers a curated subset of ISO 15930.** The historic targets check the embedded output profile’s ICC header, device class and component count. Spot-color matching, ink coverage, overprint appearance and rendering-based checks require a production preflight workflow. The library recognizes a subset of the ICC characterization registry and can report an unlisted condition. For edition-specific evidence, see the [saved-output preflight checks](test/fixtures/pdfx/HISTORIC-OUTPUT.md).
- **PDF/X conversion never silently changes printed appearance** — `doc.ConvertToPdfX` fixes structural defects and reports the rest as `unresolved`: it cannot flatten live transparency for X-1a/X-3 (target X-4 instead), embed a font whose program is absent, re-encode RGB raster images, or move an annotation that overlaps the trim area (moving it would change the printed page). `passed: false` with a populated `unresolved` list is an expected outcome, not a failed call. The opt-in `convertColor` RGB → CMYK rewrite is a naive maximum-black-removal formula applied to content-stream operators only (not images, not Form XObjects); without the destination profile the resulting ink values are **not** colorimetrically correct, so it is unsuitable for colour-critical work.
- **PDF/UA conversion is mechanical only** — `doc.ConvertToPdfUa` fixes the deterministic catalog/metadata defects (`/Lang`, `DisplayDocTitle`, `/Marked`, document title, `/RoleMap`, `/Suspects`, `pdfuaid`) and reports the rest. It never synthesizes accessibility content: alt text, reading order, heading/table/list structure, and the tagging of untagged content require human authoring and surface in `ConversionReport.unresolved`. It does not fabricate a structure tree for an untagged document. Because conversion re-validates, `passed` is true only when the validator agrees — necessary but not sufficient for full PDF/UA conformance.
- **Optimize subsets embedded TrueType, CFF and Type 1 fonts** — `doc.Optimize({ fonts: true })` shrinks Type0 programs (CIDFontType2 via `FontFile2`, CIDFontType0 via `CIDFontType0C`), simple TrueType (`FontFile2`), simple CFF (`FontFile3` `/Subtype /Type1C`, including `Type1`/`MMType1` dicts pointing at one), OpenType whole-embeds (`FontFile3` `/Subtype /OpenType`, TrueType- or CFF-outlined — the CFF table is shrunk by the CID-keyed or name-keyed rule that matches its keying, every other table copied through), and simple Type 1 (`FontFile`, PFA or PFB). A Type 1 program is subset by glyph *erasure*: each unused glyph's charstring becomes an empty `0 0 hsbw endchar` while its name stays defined, and `/Subrs` is kept whole. A code that resolves to no glyph name, or to a name the program does not define, leaves the font untouched with that reason. Type3 fonts are skipped and listed in `report.skipped`, along with any font whose usage the scan cannot prove complete (an unparseable content stream in scope, a font no scan reached, a CFF with a predefined charset). Where a simple font admits several defensible code→GID chains — a symbolic cmap alongside `/Differences`, or a CFF with both a PDF `/Encoding` and a built-in one — the scan keeps the **union** of what every chain resolves rather than picking one: a wrong guess silently blanks a glyph that is actually shown, so Optimize never guesses. The same rule governs a font program shared by several font dicts (a `FontFile2`/`FontFile3` two dicts both point at): the program is shrunk **once**, against the union of the glyphs every dict reaching it shows, and an incomplete scan on any one of those dicts vetoes the whole program — so `report.fonts` carries one entry per *program*, not per font dict. Shrinking preserves GID numbering, `cmap`, `/Widths`/`/W`, and `CIDToGIDMap` — nothing is renumbered — so a font program is left alone when the rewrite would not be strictly smaller. A `post` v2.0 glyph-name table is rewritten to v3.0 (names dropped) only for programs reachable exclusively from Type0 dicts, which resolve code→CID→GID and never consult a name; a program any simple font dict can reach keeps its names, since a nonsymbolic simple TrueType resolves `/Differences` names outside the Adobe Glyph List through `post`. `Optimize` throws `UnsupportedFeatureError` when any signature field is present, even a blank one.
- **[Form resource pruning](#prune-unused-form-resources)** leaves `/ProcSet`
  and the form's default appearance intact. A font used by the default can
  survive removal of every field. An XFA entry skips only this pass. Other
  enabled optimizations may still modify a [hybrid PDF](#edit-a-hybrid-form).
- **[Lossless JBIG2](#compress-bilevel-scans-with-jbig2)** targets indirect
  1-bit DeviceGray images and stencils. It leaves inline images and existing
  image codecs alone. Declaring PDF/A-1 disables these replacements.
- **Optimize's `images` pass recompresses photographic XObjects only** — `doc.Optimize({ images })` re-encodes 8-bit Gray/RGB/CMYK images (already-JPEG, or Flate/LZW-coded) as JPEG. It skips image masks, indexed palettes, bilevel (JBIG2/CCITT), anything carrying a `/Mask` or `/Decode`, colorspaces with no JPEG equivalent, and any image the content scan never saw drawn — including `/SMask` soft masks, which are referenced rather than drawn and so are left at full resolution. Inline images (`BI`) are not recompressed: replacing one means rewriting its content stream. Images drawn from a Type3 glyph procedure are skipped, since their effective DPI depends on text state the scan does not model.
- **[Batch filling](#fill-a-pdf-template-from-records)** accepts a synchronous
  iterable and an unsigned AcroForm with unique terminal names and no XFA.
  Combined output collects the filled copies before merging them. Choose
  separate output to process one row at a time.
- **[Native XFA edits](#write-saved-xfa-dataset-fields)** require existing
  data in an editable XML stream. External dataset streams, new rows and
  multi-select writes are unsupported. Embedding an image stores its
  bytes. It does not create an AcroForm image control. The AcroForm
  `Exportable` flag and export filters apply only to AcroForm data exports.
- **[XFA conversion](#convert-an-xfa-form-to-an-acroform)** supports
  positioned, top-to-bottom, left-to-right and table layouts. Repeats
  follow bound data groups and occurrence limits. A master field gets
  an indexed instance per page using that page area. Global bindings can
  supply a common value across body and master instances. Without a binding,
  saved master values can vary by page. Master radio groups are unsupported.
  Template `<signature>` and `<imageEdit>` controls have no editable
  conversion. [Linear barcodes](#render-linear-xfa-barcodes) paint on new
  dynamic pages. An existing AcroForm signature
  field blocks conversion, even if unsigned.
- **XFA geometry** depends on the available page area and fonts. Text can
  use an embedded face, a registered font folder or the bundled Liberation
  substitutes for Arial, Times New Roman and Courier New. An unresolved
  face, unsupported unit, rotated field or page mismatch can leave fields
  without widgets. Check the [reported routes](#review-the-converted-fields-and-pages).
  A hidden field may also have no widget. Top-to-bottom flows can split
  between children, horizontal flows between items, tables between rows
  and eligible positioned subforms with `keep intact="none"` across pages.
  A split text field shares a value across widgets. Regeneration after
  editing can repeat the entire answer in each widget. See the [Adobe
  fixture comparisons](test/fixtures/xfa/PROVENANCE.md) for measured coverage.
- **[XFA events](#evaluate-xfa-events-during-conversion)** run only on
  request during conversion. The interpreter supports individual expressions
  and layout operations. Server-only handlers and general scripting are
  unsupported. [Save-time calculation](#recalculate-form-fields-on-save)
  processes AcroForm actions separately.
- **Annotation appearances across XFDF** — FDF carries `/AP` as a real stream, so it is exact. XFDF has no normative encoding for its `<appearance>` element, so producers disagree. Two are **read**: this library's own (base64 of the `/AP` `/N` form XObject as a one-object PDF fragment), which is also the only one **written**; and Acrobat's, which is base64 of an XML serialization of the COS objects rooted at `<DICT KEY="AP">` (`STREAM`/`DICT`/`ARRAY`/`INT`/`FIXED`/`NAME`/`BOOL` elements keyed by `KEY`, stream bytes in a `DATA` child with `ENCODING="HEX"` or `"ASCII"`). An `<appearance>` this library cannot read — a third producer's encoding, or a corrupt payload — is treated as absent and the appearance is **regenerated from the annotation's properties** instead, which is lower fidelity but never fails the import. Subtypes with no generator (`Sound`, `Text`, `Stamp`, `Link`, `FileAttachment`, `Popup`) import without an appearance in that case.
- **Annotation coordinates are untransformed** — `rect`, `coords`, `vertices`, `inklist`, `start`/`end` are exchanged in unrotated PDF user space, exactly as the annotation dictionary holds them. `/Rotate` and `/UserUnit` are not applied in either direction. Rich text (`/RV`) is transported verbatim, and is also **rendered** into the generated appearance when the field sets the RichText flag; a field without it, or whose markup will not parse, has its appearance built from the plain `/V`. The FDF writer emits no cross-reference table (permitted for FDF); the reader scans objects sequentially and ignores an xref if one is present. Imported values are validated exactly as `Field.Value` validates them, so a value the field rejects is reported in `skipped`, not applied.
- **[Table spans](#span-table-rows-and-columns)** move a break before a connected group. Leave enough vertical space for the group and any repeated header. A group taller than the available page or column can overflow.
- **[Reusable drawings](#place-a-reusable-template)** share resources within one document. Finish a template before placing it and tag individual placements. [Rasterized SVG filters](#size-filtered-svg-artwork) keep their original pixel dimensions. A tiling pattern clips to its tile box.
- **[Font discovery](#control-which-font-files-are-searched)** uses a process-wide index. Results depend on the files available at first lookup. Matching a style does not establish glyph coverage or guarantee the file can be embedded.
- **Text authoring: Standard-14 or embedded sfnt fonts** — `AddText`/`AddTextBlock` accept the 12 Latin Standard-14 fonts (Helvetica/Times/Courier families, WinAnsiEncoding) or an embedded handle loaded by name, path or bytes. Embedding supports TrueType (`glyf`, subset as `FontFile2`) and CFF OpenType (`.otf`, subset as `FontFile3` `/CIDFontType0C`, whole-embed fallback for malformed CFF), from raw sfnt, `.ttc`/`.otc` collections, `.dfont` suitcases or directly loaded WOFF/WOFF2 web fonts. `AddFont` also converts Type 1 (`.pfa` or `.pfb`) to OpenType-CFF. Bare CFF, bitmap fonts, hint preservation and vertical writing in these two methods remain unsupported. Complex-text shaping is **opt-in** for embedded fonts (`{ shape: true }`); with shaping off, text maps one code point → one glyph via the font cmap. `'justify'` spreads each line's slack across its inter-word gaps for Standard-14 text (the final line and single-word lines stay left-aligned), and falls back to left alignment for embedded fonts. `Symbol`/`ZapfDingbats` remain unavailable for authoring.
- **[Markdown rendering](#render-markdown-to-pdf)** skips raw HTML nodes.
  Fenced code renders as plain code without syntax highlighting. Use
  a four-face family for bold and italic. Missing embedded variants fall
  back to the regular face. GFM tables use content-based widths. For fixed
  widths, use `setColumnWidths` and `flow.AddTable`. Very deep lists and
  quotes can reduce the text column to 12 pt or put the quote bar over
  text. Check the [rendering reports](#interpret-markdown-rendering-reports).
- **Complex-text shaping caveats** — the built-in engine applies generic OpenType GSUB/GPOS and Arabic joining. Indic and Southeast Asian reordering require a caller-supplied `shaper`. Built-in GPOS cursive and mark-to-ligature attachment are best-effort. `justify` alignment falls back to left for shaped/embedded text. Standard-14 fonts use WinAnsi encoding. The library passes text to the shaper as supplied. NFC input helps the built-in engine position decomposed marks.
- **Raster output** — [Choose a format](#choose-a-raster-output-format) that
  supports the intended colour mode and background. GIF can reduce the
  palette. JPEG is lossy. [Multi-page TIFF](#export-selected-pages-to-one-tiff)
  retains each frame's samples in memory until encoding. Use smaller page
  selections or a lower scale to reduce peak memory.
- **Image composition** — `composeImages` takes the first frame of each GIF or TIFF and uses stored pixel axes regardless of EXIF orientation or DPI. It writes 8-bit straight RGBA. PNG inputs support 8-bit channels and non-interlaced 1-, 2- or 4-bit grayscale and palette samples.
- **[Raster insertion](#insert-images)** accepts JPEG, PNG, BMP and TIFF.
  PNG excludes 16-bit alpha, gray/RGB colour-key `tRNS`, interlacing below
  8 bits and palette `tRNS` below 8 bits. BMP ignores embedded V5 profiles.
  The fourth byte of plain 32-bit `BI_RGB` is padding. A declared alpha
  mask with all samples zero makes the image transparent. TIFF excludes
  BigTIFF, separate sample planes, old-style JPEG (compression 6), 16/32-bit
  samples, floating-point Predictor 3 and raw YCbCr, CIELab or mask images.
- **[Grayscale conversion](#convert-a-pdf-to-grayscale)** is irreversible.
  Review skipped objects for remaining colour. The `lossy` flag reports
  JPEG re-encoding only. A signature field prevents conversion.
- **[Scan inspection](#inspect-scanned-pages) measures visible pixels.**
  Faint marks can fall below the chosen threshold and invisible text can
  differ on visually identical sheets. Review candidate pages before
  omitting them. [Grid cells](#extract-a-spread-or-grid) lose interactive
  fields and can retain clipped content in their streams.
- **[Redaction](#redact-content) uses rectangles.** Text search can remove
  adjacent glyphs that touch the same box. The search does not perform OCR.
  [Partial image edits](#images-under-a-redaction) require a supported decoder
  and output representation. [Vector cutting](#vector-artwork) covers a subset
  of painted paths. An unsupported intersection or ambiguous tagged Form
  can stop an edit. Other placements of the same content may remain by design.
  Review [overlapping annotations](#overlapping-annotations-and-fields)
  separately, especially retained notes and entries with unreadable rectangles.
  [Inspect the standalone output](#check-the-saved-redaction) and review any
  separate copies, including saved mark previews.
- **[CJK and vertical text](#read-cjk-text-and-vertical-columns)** can be
  read from existing PDFs. The bundled tables supply mappings. Rendering
  still needs a suitable face. Extraction can have gaps when both `/ToUnicode`
  and the collection lack an answer. Fixed-layout HTML uses a span for each
  vertical glyph, which can increase file size. `AddText` and `AddTextBlock`
  create horizontal text.
- **Table extraction** — `GetTables()` uses the tagged `/Table` structure
  when it finds tables there. Pass `{ structure: 'off' }` to force geometry.
  Tags can describe a single cell, identify headers and specify spans
  directly. A wide cell inferred from lines alone has no `isHeader` flag.
  - **[Ruled tables](#distinguish-ruled-tables-from-cards)** need at least
    one interior divider. A bare rectangle stays out of the results and
    out of the tables created by `AutoTag()`, even when it contains a label.
    Separate grids appear in reading order, top to bottom then left to right.
    For [spans and nesting](#read-merged-cells-and-nested-tables), lines
    covering at least 90% of the grid's width or height define the initial
    rows or columns. The detector first checks whether shorter lines form
    an inset grid of at least two rows and two columns.
    Before using a containing cell's borders to complete a grid, it checks
    for a full-width band above the body. If a body divider runs from top
    to bottom and a row separator ends on it, the undivided side can span
    rows in the outer table. The tall cell can be on either side. An
    adjacent outer column still allows a nested table with shared borders.
  - **Borderless tables** use text positions. The detector splits the page
    along whitespace bands and finds columns by gaps, so right-aligned
    numbers can work even with different left edges. It requires text in
    most rows of each column and can miss loose alignments. It flattens
    subgrids into the outer grid and never infers `rowSpan` from baselines.
    It infers `colSpan` only when a single fragment extends well past the
    column boundary estimated from rows with the most common fragment
    count. This conservative test reduces confusion with wrapped text.
  - **Page breaks and rotation** — `doc.GetTables()` groups tagged rows by
    their owning `/Table`. Geometry matches column counts and positions on
    consecutive pages and drops repeated headers. Changes in column count
    and spans that reflow across a break can defeat stitching. The detector
    uses one upright frame per page for rotated or skewed tables, based on
    the dominant glyph baseline or, without text, rule direction modulo 90°.
    It can miss tables at other angles on the same page. `AutoTag()` does
    not compute exact rotated cell regions.
- **Signing and verification work on stored byte images.** An initial signature can append to a clean
  opened file. A new or edited unsigned plaintext document can use a full signing rewrite.
  Protected inputs require an encrypted append. For new documents,
  [first-write password encryption](#sign-a-newly-authored-pdf-with-password-encryption)
  creates an encrypted base before signing. Signing an already signed file
  appends to preserve the earlier signatures. After a full signing
  rewrite, save and reopen the signed bytes before adding another signature or document timestamp.
  For recovered PDFs, save a fresh file and reopen it before signing. To append edits after signing
  in the same session, save and reopen before calling `Save({ incremental: true })`.
  [Historical Adobe SHA-1 signatures](#verify-historical-adobe-signatures)
  support verification only. Certificate trust uses configured anchors or
  opt-in host roots. See [Security](#security)
  for permission verdicts, structural findings and the limits of rendered appearance comparison.
- **Revocation defaults to the signer.** [Complete coverage](#require-complete-revocation-coverage)
  requires a trusted path with at least one certificate below the anchor.
  Discovery checks only the signer. Use callbacks or [merged evidence](#combine-revocation-evidence)
  for intermediates. An extracted CMS response alone proves no certificate status.
- **Signed edits retain history.** [Approval clearing](#clear-an-approval-signature)
  and [reader rights removal](#remove-reader-usage-rights) change the current revision.
  Their previews use default verification options. Reopen the output to
  apply your own policy. A signed edit needs a clean source that supports
  an incremental save. An owner password cannot override a blocked edit.
- **Annotation subtypes are a curated set** — create/edit covers `/Text`, `/Stamp`, the text-markup family (`/Highlight`, `/Underline`, `/StrikeOut`, `/Squiggly`), `/Link` (any `PdfAction`), the geometric shapes (`/Line`, `/Square`, `/Circle`), the path shapes (`/Polygon`, `/PolyLine`, `/Ink`), `/FreeText` (with callout leaders), `/Popup`, `/Redact` (see [Redaction](#redaction) — `/RO` is read but never authored), and `/Caret` (`/Sy` symbol; `/RD` is read but never authored). Media annotations support [storage and inspection](#store-and-inspect-media). Playback, external file access, and authoring selector renditions or clip sections are outside this API. Other subtypes such as `/Widget` still use the base `Annotation` handle. Path shapes stroke straight segments through their points (no Bézier smoothing). [Annotation styling](#create-and-search-annotations) includes dashed borders on selected shapes and cloudy FreeText borders. Regeneration honours a cloudy `/BE /S /C` on `/Square` or `/Polygon`. It is a uniform scallop approximation rather than a viewer-exact screen, since 32000-1 12.5.4 names the effect and prescribes no drawing; `/Circle` keeps its straight ellipse, and a polygon whose `/Rect` was not padded for the effect has its outermost scallops clipped. Highlights use a plain fill at `/CA` opacity (no blend modes), `/QuadPoints` are supplied by the caller (not derived from a text search), and `/D` (down) appearances are not rendered (`page.ToImage`/`ToSvg` composite `/N` only, as a static render has no mouse state).
- **SVG previews** rely on the viewer's fonts for positioned `<text>` and
  [text clips for pattern fills](#check-pattern-fills-on-text). The default includes normal annotation and widget appearances.
  Use `annotations: false` to omit them or `box: 'media'` to render the
  MediaBox. SVG converts JPX images to PNG with [the raster opacity
  rules](#jpeg-2000-decoding). Unsupported sample layouts, including
  ordinary 1-bit JBIG2 scans, can appear as gray placeholders. Use
  `page.ToImage()` for these scans. SVG maps tiling, soft masks, alpha
  and blends to SVG or CSS and outlines strokes to clip stroke patterns.
  See the [browser-rendered fixtures](test/fixtures/svg/PROVENANCE.md)
  for the transparency cases checked.
- **[Shadings and overprint](#choose-an-output-for-shaded-artwork)** have
  output-specific limits. Standalone SVG uses gray for function and mesh
  shadings. The RGB overprint preview cannot predict individual plate values.
- **[Transparency groups](#check-knockout-transparency)** can composite as a unit
  with group alpha, blending or a soft mask. Raster output supports knockout
  groups. SVG lacks per-element backdrop reset, and group opacity can isolate
  blends that should see the page. The built-in renderer limits offscreen
  nesting to eight levels and a buffer to 4096 × 4096 pixels in area.
  Beyond the limits, artwork can draw directly on the page.
- **SVG `<image>` needs the bytes handed to it** — `page.AddSVGObject` decodes an `<image>` (or an `feImage`) href itself only when it is a `data:` URI. A relative path or an `http:` href is never fetched: the library never fetches an href itself and takes no dependency. Supply those bytes synchronously through `opts.resolveImage` — `(href) => Uint8Array | undefined`, called for any href the library cannot decode itself, with `undefined` declining — or the element is skipped and named in `result.skipped`. Resolved bytes may be a PNG, a JPEG, or an `image/svg+xml` payload, which is drawn as a nested Form XObject (a separate document: its ids, stylesheet and markers are not shared with the enclosing file) up to 4 levels of nesting.
- **DOCX textbox mode is positional, not a renderer** — `ToDocx({ mode: 'textbox' })` places each run of text as a `w:framePr` text frame anchored to the page at its PDF position, one section per page carrying that page's own size, so a mixed-size document survives. It is a *reconstruction*, not a rasterization, and the differences are deliberate. Word re-measures the text with a substituted face, so a frame errs wide by design and the spacing **inside** a frame is Word's rather than the PDF's; the adaptive merge decides where one frame ends and the next begins, splitting at a gap wide enough to be a layout decision (a leader row, a two-column gutter) and joining everything closer, so a run of prose stays one editable box. Rotated and vertical runs are placed **unrotated** at their top-left, since a `w:framePr` frame has no rotation. `/Link` hyperlinks are not recovered. Vector ink — rules, fills, shadings — reaches the output only through `backdrop: 'raster'`, so a ruled table exports as positioned text with no rules by default. That backdrop is deliberately glyph-less: the frames are visible, so a full-page raster under them would draw every glyph twice, once baked in and once re-rendered by Word. HTML offers a second value, `'page'`, that rasterizes everything and makes the text transparent; WordprocessingML has no transparent run colour, so DOCX offers only the glyph-less backdrop. Annotation and form-field text is therefore absent, since it is drawn from `/AP` streams rather than as page text. Text drawn in a stroke-only render mode (`Tr 1`/`5`) reports its fill colour. The construct is `w:framePr` rather than a VML or DrawingML shape because it is ECMA-376 Part 1 and needs no extension namespace.
- **[Subscript and superscript](#read-emphasis-and-script-position)** are
  inferred on horizontal lines. A fragment must be at most 85% of the
  dominant size and its baseline must shift by at least 10% of that size.
  A same-size raised mark or an isolated small run does not qualify.
  A large shift can put the run on another line. Tagged extraction uses
  page-wide context so a tag around just the marker can still carry the
  inferred style.
- **DOCX and HTML tables recover their ruling** — per-cell borders and shading are read from the page's vector ink, so a table ruled only between rows exports that way rather than as a full grid, and a shaded header row survives. Three limits: a **dashed** rule becomes solid, since the path model records no dash array; a **rotated** table is skipped and falls back to a uniform frame; and a **tagged** table has no geometry at all, so `AddTable({ tagged: true })` output round-trips less faithfully here than an untagged one — the structure tree records what a cell *is*, never what it looked like.
- **Stream decoding covers the byte filters; `Save({ streamFilter })` re-filters** — decoding supports `FlateDecode`, `LZWDecode`, `ASCII85Decode`, `ASCIIHexDecode`, `RunLengthDecode`, and `BrotliDecode` (with predictors and multi-filter chains), plus `DCTDecode` (baseline/progressive/arithmetic/lossless/hierarchical JPEG), `CCITTFaxDecode` (Group 3 1D/2D and Group 4), `JPXDecode` (JPEG 2000, to 8-bit samples), and `JBIG2Decode` ([first embedded page](#jbig2-decoding), including arithmetic, Huffman and MMR data, to 1-bit samples) at the image layer. Matching **encoders** (`ascii85Encode`, `asciiHexEncode`, `lzwEncode`, `runLengthEncode`) and an `encodeStream(bytes, filter)` helper build streams in those filters. `Save({ streamFilter })` now applies a document-wide re-encode pass over eligible data streams (ASCII targets armor over existing compression; `LZWDecode`/`RunLengthDecode`/`BrotliDecode` replace it); image-codec streams (`DCTDecode`/`CCITTFaxDecode`/`JPXDecode`/`JBIG2Decode`), XMP `/Metadata`, and structural streams are left as-is.
- **[Semantic HTML](#export-pdf-to-html)** uses the document's structure
  or infers headings from relative text sizes. A heading the same size
  as body text can become a paragraph. Tagged lists preserve list items.
  [Table cells](#export-a-tagged-table-to-html) can identify a table's page
  even when the table carries no page reference of its own.
  Unmapped structure types can become `div` elements. A [tagged figure](#keep-figures-and-descriptions-together-in-html)
  can retain its description without a source if no image can be encoded.
  Untagged [card borders](#distinguish-ruled-tables-from-cards) do not by
  themselves create tables. Inline data URIs can make a standalone file large. Use
  [a bundle](#export-selected-pages-and-assets) for separate assets.
- **[Fixed HTML](#choose-an-html-backdrop)** uses the browser's fonts by
  default. Substitution can shift baselines. Non-embedded fonts still use
  CSS stacks with `fonts: 'embed'`. Type 1 programs convert to OpenType-CFF
  without hints. The exporter rebuilds the Unicode map without subsetting
  each program to the page. Ligatures and encoding collisions can produce
  private-use characters that affect copy and search. Text spans display
  stroke-only glyphs as filled text. Raster backdrops add
  a rendering pass and their size depends on `backdropScale`.
- **[HTML form controls](#export-fillable-html-forms)** expose field
  values including passwords. Inspect the POST destination. Widget
  coordinates use the CropBox and CSS points, while the page uses CSS
  pixels. Check alignment, especially on rotated pages or when exporting
  the MediaBox. PDF field scripts do not run in the exported form.
- **[PDF to Markdown](#check-the-reconstructed-content)** reconstructs
  semantics. Original Markdown syntax, exact page layout and page breaks
  can be lost. In untagged text, a marker needs a neighbouring item or an
  indented continuation. A lone `1990. It was a good year` can stay prose.
  This library draws bullets and task boxes as shapes, so use
  [tagged authoring](#render-markdown-to-pdf) to retain those lists.
  A page with an inferred plot can use geometry even in a tagged file.
  Damaged content can yield partial or empty output. Resource-limit errors,
  cancellation and callback failures propagate.
- **[Static worksheet import](#import-excel-worksheets-as-pdf-pages)** relies on cached
  formula results. Excel-specific layouts and unsupported number formats can
  display differently. Review the returned diagnostics for missing content.
- **[Interactive worksheets](#import-worksheets-as-interactive-forms)** need a
  viewer that runs PDF field calculations to update totals. Review
  [formula diagnostics](#review-worksheet-formula-diagnostics) for cached
  results that cannot update. A saved value alone cannot show whether
  recalculation succeeded.
- **[Table export](#export-pdf-tables-to-excel)** carries detected spans.
  Recovered styling is optional. PDF header associations and some border
  details are [reported as omissions](#interpret-export-diagnostics).
  Use literal export for numeric-looking identifiers. The writer rejects
  sheets exceeding 1,048,576 rows or 16,384 columns and cell text longer
  than 32,767 UTF-16 code units with `RangeError`.
- **[XLSX page worksheets](#export-pdf-pages-to-excel)** approximate page
  layout using positioned text and supported pictures. Vector paths,
  annotation appearances, graphics-state clipping and paint order are
  outside this mode. See [picture limits](#xlsx-picture-limits) for
  unsupported placements and resource limits.
  the CropBox boundary produce omission diagnostics.
- **EPUB navigation is chapter-level** — `ToEpub` splits at the shallowest heading level the document actually contains, so the navigation lists chapters but not the sub-headings inside them; a nested TOC would need an `id` anchor on every heading, which the shared HTML serializer does not emit. A document with no headings at all is one chapter, and inference quality is inherited from the document model: a tagged PDF splits off its `/StructTree`, while an untagged one splits off font-size ranking and yields one chapter when its headings are not larger than its body text. There is no `Page.ToEpub`: a book is a document. Structural conformance to EPUB 3 is tested — the stored first-entry `mimetype`, a container resolving to the OPF, every manifest href resolving to a part, every spine idref to a manifest item, and well-formed XML throughout — The suite stays hermetic, so no test opens a reader — but opening in **Calibre 7.26.0** was verified by hand and recorded in [docs/epub-calibre-verification.md](docs/epub-calibre-verification.md), including which evidence does and does not prove the navigation document is read. Other readers, `epubcheck`, and fixtures carrying images, tables or CJK text remain unverified.
- **Bundled fonts add ~3.1 MB to the library** — `Page.ToImage()` embeds deflate-compressed TrueType outline data for the 14 Standard-14 substitute faces so non-embedded text rasterizes as real glyphs. Sources: Liberation (SIL OFL 1.1) for the 12 Latin faces, and URW Standard Symbols PS / Dingbats (AGPLv3 + font exception) for Symbol/ZapfDingbats; license texts and provenance live under `fonts/`. Only the generated data ships in the package (the raw font files are excluded); regenerate it with `npm run gen:fonts`. Symbol/ZapfDingbats coverage is best-effort (glyphs the substitute cmap cannot resolve fall back to a placeholder box), and subsetting the bundled faces to shrink this footprint is future work.
- **HTML rendering covers a subset of CSS.** The parser and cascade are checked
  against vendored standards corpora and browser comparisons. Chrome print
  fixtures check selected flex, grid, positioning, paint and pagination cases.
  `unsupported` lists declarations the cascade could not use. `skipped` reports
  dropped or degraded constructs. For placement decisions made during
  `flow.Render()`, use `onNotRendered` on `flow.AddHtml`. Document and page
  imports place immediately and include their placement records in `skipped`.
  See [flex and grid pagination](#lay-out-an-invoice-with-flex-and-grid) and the [print comparisons](docs/superpowers/notes/2026-12-12-html-print-fidelity.md).
- **HTML floats and page fit.** A CSS float at the channel edge narrows nearby
  lines, and `clear` moves the affected child below the requested side.
  A float that fits in a fresh column can defer whole. When a CSS float is
  taller than a column, Flow can continue its frame and exclusion band in later
  fragments. Two same-side floats stack and are reported as degraded.
  `page.AddHtml` uses one rectangle and can place an oversized float in flow
  with a degradation report. An image taller than an empty column can scale
  to fit. Flow can report and place an unscalable element past the column
  bottom. A page rectangle returns unplaced elements in `remainder`. When a
  framed box's horizontal insets exhaust its width, the importer scales
  those insets together at placement and reports `squeezed` against the
  innermost affected element. CSS still resolves the authored widths during
  layout.
- **HTML table cells, inline boxes and forms.** Inline flex and grid share the
  line layout with adjacent text, including inside table cells. Nested block
  structures in a cell can flatten to text. Declared column widths and the
  content determine the remaining column widths. Four differing border edges
  on a cell use the first painted edge's width and colour. Inline images
  support baseline, top, and bottom alignment. Generic inline-block
  formatting, general inline padding and some `vertical-align` values
  remain limited. Inline SVG uses the page's SVG importer. `<iframe>` and
  MathML are omitted, and media elements can expose their fallback children.
  Form controls render their values or captions as static content by default.
  Set `interactiveForms: true` to create supported AcroForm widgets for text
  inputs, textareas and checkboxes with a name or ID. Hidden and password
  inputs are omitted.
- **HTML CSS declarations and backgrounds.** Media types such as `print` are
  supported. Media feature queries, `@property`, `env()` and viewport units
  remain outside the supported subset. Selectors include `:has()`, `:lang()`
  and `:dir()`. Undefined or cyclic `var()` substitutions fall back to the
  inherited or initial value and are reported as `undefined-var` or
  `var-cycle`. Expansion is capped at 65,536 tokens. Supported math functions include
  `calc()`, `min()`, `max()` and `clamp()`, with type checks and division by
  zero rejected. Boxes support one background image or gradient layer and
  per-corner radii. Repeating and conic gradients, `space` and `round` repeat
  modes, and `background-clip`, `background-origin` and
  `background-attachment` are outside the subset. Partly transparent
  gradient stops interpolate colour and alpha separately. Block borders
  paint as solid edges.
- **HTML font coverage.** Static stylesheet faces, a caller's
  `resolveFamily`, and registered font folders can supply faces. The
  Standard-14 fallback uses WinAnsi. If the chosen face has no glyph for
  part of the text, the importer reports the loss in `skipped`. Supply a
  face covering the relevant script. [Use stylesheet fonts](#use-stylesheet-fonts-in-html-import)
- **[Artifact limits](#inspect-page-artifacts)** — The API enumerates and removes marked
  scopes. It has no property setter. Bare `/Artifact BMC` markers have no property list.
  `AddWatermark`, `AddHeaderFooter` and `AddBatesNumbering` can write typed artifacts
  with `artifact: true`. `FindWatermarks` examines repeated top-level content.
  It can remove repeated XObject draws and reports repeated text for review.
- **[PDF/A-4 coverage](#validate-and-convert-pdfa-4)** — The validator checks selected
  rules for `'4'`, `'4e'` and `'4f'` using published veraPDF profiles as a reference.
  Limits include byte-level PDF syntax, embedded CMaps, ICC profile internals,
  glyph coverage, JPEG 2000 internals, DeviceN and Separation consistency,
  CMYK overprint and recursive validation of attachments. The checks for
  `/ToUnicode` presence, `/CIDSet` and agreement between `/Info` and XMP in
  earlier parts do not carry over to part 4.
- **[Colour conversion limits](#review-a-converted-copy)** — Check skipped
  content, named plates and JPEG re-encoding before relying on the result.
  The [ICC transform](#use-an-icc-destination-profile-for-cmyk) controls only
  conversion from RGB into CMYK. Existing CMYK and output intents can remain unchanged.
- **Image extraction sees XObjects, not inline images** — `saveImagesFile` and `page.Images` enumerate image XObjects, descending into Form XObjects. An inline `BI … EI` image occupies no `/XObject` entry and has no stream object, so neither ever sees one and `InlineImageInfo` (which `page.InlineImages` returns) has no `Save`; extracting one means re-encoding samples that live in the content operator itself. The extension of every file written comes from the encoder's media type, so a document whose images cannot be encoded yields an empty directory and a populated `skipped` rather than files of the wrong kind.
- **Text comparison compares text, not appearance** — `CompareText` diffs the words (or characters) each page shows, so a recoloured heading, a changed font or a moved image with unchanged text is no change, and text drawn as vector outlines or as an image is invisible to it. Reading order is `GetText`'s, so a document whose layout reorders the same words reports them as moved. `excludeTables` uses `GetTables` geometry. A missed table stays in the comparison, and any text inside a detected table's bounds is skipped. Past the search budget (`maxCost`, 50 million steps by default) a stretch is reported as one deletion plus one insertion rather than the smallest edit, and `minimal` is false.
- **Rendering comparison is pixel-exact by default** — `CompareRendering` compares this library's own renders of both documents, so it reports what changed in how the pages draw here; a font substituted the same way on both sides cancels out, and a difference only another viewer would show is invisible. Pages are aligned at the top left, so a page whose size changed differs wherever its content moved. Anti-aliased edges from documents written by different tools can differ by a few levels with nothing visibly changed; `tolerance` absorbs that.
- **[Footnotes and endnotes](#add-footnotes-and-endnotes)** work in Flow
  table cells. Floating boxes and CSS floats cannot contain citations.
  `page.AddMarkdown` and `page.AddDocx` put notes after the content.
  A note placed later from a remainder loses its automatic links.
  Markdown leaves nested citations and an escaped caret (`[\^x]`) literal.
  `cmark-gfm` reads the escaped form as a citation.
- **Hyphenation** — nine bundled languages (no Russian: its patterns are LPPL-only); a drawn hyphen is page content, so extracted text reads `hy\u00AD\nphen` (a soft hyphen, from a Standard-14 face) or `hy-\nphen` (an embedded font, which has no second code for the glyph), and it is not marked as an artifact or given `/ActualText`; HTML `hyphens`, headings and code blocks do not hyphenate, and `ReplaceText({ adjust: 'reflow' })` hyphenates only when asked (`hyphenate`); a table column's auto-fit width still assumes whole words; soft hyphens in text that does NOT ask for hyphenation still draw as WinAnsi's visible hyphen.
- **Tab stops** — no bar tabs and no list-number tabs (DOCX import reports both); table cells take no tab stops — a tab in an authored cell draws nothing, and one in a DOCX cell is drawn as a space and reported; a stop is measured from the block's left edge, so a stop past the right edge is never reached and the tab ends its line; tabs cannot be combined with `shape: true`; Markdown and HTML carry no tab stops.
- **Text replace reflows within a paragraph only, and does not re-subset** — `ReplaceText` edits the content stream in place: by default positioning operators are preserved, so a replacement of a different width may overlap following text or leave a gap. `adjust: 'reflow'` re-wraps one paragraph by moving its glyphs; it never moves content below the paragraph, breaks inside a word or a replacement only with `hyphenate` (and then only at a hyphenation point), removes only a SOFT hyphen when it rejoins a word — so re-wrapping text hyphenated with drawn `-` hyphens (another producer's, or this library's in an embedded font, which has no soft-hyphen code to write) can bring a `docu- mentation` mid-line, while a Standard-14 break this library wrote rejoins — and declines a paragraph split across a column or a page. A ragged paragraph is wrapped to the width of its widest line, since a producer's wider box is not on the page — so a one-line heading or label that grows wraps at its own width rather than widening; two columns whose lines share baselines, and text scaled unequally along its axes, are refused; in justified text a replacement's own spaces keep the word spacing (`Tw`) in force where it was written. A match running from one paragraph into the next reflows both — the replacement goes where the match starts, and the other paragraph closes up — and an annotation over several paragraphs keeps its quads over those the call did not reflow. `'shiftRest'` and `'spaceWidth'` fix the width within the line only, and are refused for vertical text; the rest of the line is the whole page's text layout — `region` limits which matches are found, not which text moves, so a follower beyond the region edge moves too. A Form XObject drawn more than once is one stream, so a kern written in it moves every drawing: each drawing's line is adjusted for its own replacement, and where two drawings would need different spacing inside the form — both on one line, say — the call is refused. It writes in the matched font where that font can draw, and otherwise switches to a fallback or registered font for those characters; it never adds glyphs to the document's own embedded subset. A Type0 font is re-encoded only under `/Identity-H` or `/Identity-V`. A Form XObject without its own `/Resources`, or one whose font was set outside it, cannot take a font switch, so characters there must be drawable in the original font, and its replacement cannot change font or size. A replacement `color` puts the previous fill (and, for stroked text, stroke) back by re-emitting the operators that set it, copying a named colour space or pattern into the Form XObject the text is in when it was named outside it; a form with no `/Resources` of its own cannot take that copy, so there it is refused. `RestyleText` does not read a style back or remove an existing decoration; a second call with `underline` draws a second rule; a decoration is refused on vertical text, where the text object's `BT` and `ET` lie in different content streams, and in a Form XObject drawn more than once when the match covers that text in only some of the drawings (a decoration there shows in every drawing); invisible (`Tr 3`) text still gets the visible decoration asked for; and in a text object that clips (`Tr` 4-7) the rules are drawn under the glyphs rather than over them, since the clip its `ET` sets would otherwise cut them away. A rule in the text's own colour is drawn in the text's fill colour space — a CMYK, spot or pattern fill stays one.
- **[Printing](#prepare-a-pdf-for-printing)** stops at prepared PDF or raster
  output. `SetViewerPreferences` records print area, clipping, scaling,
  duplex, tray selection by page size, copies and ranges. A viewer can
  ignore these hints. The host chooses a printer and manages the queue.

</details>

These limitations apply only to Aspose.PDF FOSS for TypeScript — they don't carry over to
[Aspose.PDF — Enterprise Edition](https://products.aspose.com/pdf/), which adds broader
proprietary-format support, rendering, and advanced document-processing capabilities this FOSS
build leaves unimplemented.

## Development and Testing

Use the [same Node.js requirement](#installation) for local builds and CI.

```bash
npm ci             # install locked development dependencies
npm test           # vitest run
npm run test:watch
npm run typecheck
npm run build      # clean and compile src/ to dist/ (ESM + .d.ts)
```

The bundled data tables are committed, so a normal build never regenerates
them. Each generator is pinned to the upstream version its module documents;
re-run one only when that pin moves:

```bash
npm run gen:fonts      # Standard-14 substitute font outlines
npm run gen:ucd        # Unicode character data (UAX #9 / #14, case folding)
npm run gen:entities   # HTML character references for HTML and Markdown
npm run gen:cmaps      # the 195 predefined Adobe CMaps
npm run gen:cidunicode # CID -> Unicode tables for the CJK collections
npm run gen:xmpschemas # predefined XMP schema tables
npm run gen:hyph       # Liang hyphenation patterns
npm run gen:barcodes   # PDF417 and Data Matrix tables from pinned ZXing sources
```

The [CMap verification record](docs/superpowers/notes/2026-12-17-cjk-text.md)
lists the source versions, collection counts and checks for decoding,
search and rendered glyphs. [Third-party notices](THIRD-PARTY-NOTICES.md)
cover both Adobe data sets.

The suite reads the committed fixture data. See [Build & Test](CLAUDE.md#build--test)
for regeneration commands that need an external program.

### Feature Showcase

[`examples/feature-showcase/`](examples/feature-showcase/) builds a single
document demonstrating Standard-14
and embedded-font text (including Unicode, BiDi and Arabic shaping), image
embedding, every AcroForm field type, sixteen annotation subtypes, marked vs
applied redaction, single- and multi-page tables, vector graphics with gradient
fills, multi-column flow layout with floats, selective flattening, a clickable
TOC over `/PageLabels`, a nested outline, [framed N-up sheets](#frame-pages-on-a-proof-sheet)
and booklet spreads rasterized by the renderer.

Six further sections cover capabilities with no counterpart in the Go original:

- **Barcodes & QR codes** — Code 128, EAN-13, UPC-A, EAN-8 and QR at two
  error-correction levels, as vector modules or a 1-bit `/ImageMask` stencil.
- **Optional-content layers** — a floor plan across six OCGs, one nested and one
  default-off, with an image and a barcode bound to layers of their own.
- **Tagged PDF** — one `AutoTag` pass over the whole document, plus
  hand-authored elements via `StructTreeRoot.Append` and
  `StructElement.MarkContent`.
- **HTML export** — compare [tagged figures](#keep-figures-and-descriptions-together-in-html)
  and [ruled tables](#distinguish-ruled-tables-from-cards) in the reflowable copy
  with the fixed export, which embeds fonts as WOFF.
- **Standards validation** — this document's own PDF/A-2b, PDF/X-4 and PDF/UA-1
  findings, and what `ConvertToPdfA` could and could not fix.
- **Digital signatures** — a certification signature with a DocMDP transform
  plus an appended approval signature, written to a signed sibling and verified.

Build it with:

```bash
npm run example:showcase   # examples/feature-showcase -> docs/feature-showcase.pdf
```

The PDF is not checked in — it is regenerated on every run with fresh `/Info`
dates, so tracking it would add a new 2.8 MB blob per commit for a document
nobody edited. Run the command above to produce it, along with four siblings.
All five are gitignored:

| File | What it is |
|---|---|
| `docs/feature-showcase.pdf` | the 21-page showcase document |
| `docs/feature-showcase.html` | reflowable semantic export with inline images, figure descriptions and tagged tables |
| `docs/feature-showcase-fixed.html` | positioned export, fonts embedded as WOFF |
| `docs/feature-showcase-pdfa.pdf` | `ConvertToPdfA('2b')` applied to a copy |
| `docs/feature-showcase-signed.pdf` | certified + approval-signed copy |

The showcase does **not** pass PDF/A-2b, and its validation section says so
rather than validating a doctored copy: it stamps with Standard-14 faces that
are not embedded and carries no `/OutputIntent`. The honest report is the more
useful one — it is what a first run over your own files looks like.

The script re-opens what it wrote and asserts the claims the document makes
about itself — that the flattened page is inert while the AcroForm page stays
interactive, that applied redactions removed the sample values while the
[review outlines](#review-a-redaction-outline) left theirs readable, that every navigation target resolves, that the layer
nesting and default-off state survive the save, that the late-filled pages are
hand-tagged, and that both signatures on the sibling verify with the
certification *not* covering the appended revision — so a regression fails the
run instead of producing a quietly wrong PDF.

The repository tracks issues in Beads. See the [issue-tracking quick start](.beads/README.md).

## License

This project is licensed under the [MIT License](LICENSE). The MIT License permits use, copying,
modification, distribution, sublicensing, and commercial use, provided its copyright and
permission notice are retained. The software is provided without warranty.
