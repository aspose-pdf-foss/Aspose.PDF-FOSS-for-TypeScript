# Verify PostScript and EPS import

Start with [the two-job example](../../../README.md#import-postscript-or-eps).
Use the original bytes from [the fixture directory](../../../test/fixtures/postscript-oracle/inputs).
These checks cover `lw8w`. The interpreter, font registry and work
counters belong to one `AddPostScript` call.

| Issue | What to check | Regression tests |
|---|---|---|
| `lw8w.1` | Operand, dictionary and execution stacks, procedures, strings and VM limits | [Language cases](../../../test/psoracle.test.ts), [VM scopes](../../../test/psvm-scopes.test.ts), [limits](../../../test/pslimits.test.ts) |
| `lw8w.2` | Paths, clipping, colour, images, forms, patterns and page boundaries | [Graphics](../../../test/psgraphics.test.ts), [pages](../../../test/pspages.test.ts), [images](../../../test/psimage.test.ts), [forms](../../../test/psform.test.ts), [patterns](../../../test/pspattern.test.ts) |
| `lw8w.3` | Font selection, glyph advances, callbacks and composite decoding | [Text](../../../test/pstext-integration.test.ts), [callbacks](../../../test/pstext-callbacks.test.ts), [composites](../../../test/pscomposite.test.ts) |
| `lw8w.4` | Public append, framing and EPS page geometry | [Import](../../../test/psimport.test.ts), [EPS device](../../../test/eps-device.test.ts), [publication](../../../test/psappend-atomic.test.ts) |
| `lw8w.5` | Saved page geometry, glyphs and colour against independent references | [PDF and PNG comparisons](../../../test/postscript-oracle.test.ts) |
| `lw8w.6` | Fractional limits with integer starts and steps | [Loop comparison](#compare-fractional-loop-limits) |
| `lw8w.7` | Host path delimiter in both Ghostscript commands | [Generator](../../../test/postscript-oracle-generator.test.ts) |
| `lw8w.8` | Exactly one permitted outer prolog closure | [DSC cases](../../../test/eps-dsc.test.ts) |

```sh
npm test -- test/ps test/eps- test/postscript-oracle
```

## Reopen two print jobs

Pass `ps-pages.ps` followed by `eps-hires.eps` to `combinePrintJobs`.
Expect `jobPages` to contain 1, 2 and 3. Reopen `pdf` and render each
page with `ToImage({ scale: 1 })`. Use [the PNG reader](../../../test/helpers/decode-png.ts)
with a top-left origin. These are local samples from the README example.

| Page | MediaBox width × height in points | Pixel (x, y) | RGB |
|---|---|---|---|
| 1 | 80 × 60 | (20, 40) | White, 255 255 255 |
| 2 | 80 × 60 | (20, 40) | Red, 255 0 0 |
| 3 | 100 × 80 | (40, 55) | Blue, 0 0 255 |
| 4 | 99.25 × 49.25 | (20, 29) | Red, 255 0 0 |

The first job overrides the initial Letter device, emits a blank
`showpage`, draws the red page and changes `/PageSize`. A marked
final page survives without a trailing `showpage`. In a separate
document compare empty input (zero new pages), `showpage showpage`
(two blank pages) and `1 2 3 4 rectfill` (one page). The default
plain-PS size is 595 × 842 even on a document with a Letter page.
A size change after painting publishes the marked page first.

## Check EPS bounds and previews

The fourth page uses the outer `%%HiResBoundingBox: -9.5 20.25 89.75 69.5`.
Its lower-left corner translates to (0, 0). Check the saved fractional
dimensions separately from the 99 × 49 raster. Removing the high-resolution
line leaves `%%BoundingBox: -10 20 90 70` and a 100 × 50 page.
A high-resolution box outside the integer box raises `PdfParseError`.

Use the [EPS helper](../../../test/helpers/build-eps.ts) with an empty
body and then with two `showpage` calls. Both produce a single page.
Compare `eps-deferred.eps` with the outer trailer declaration. Boxes
inside nested documents, previews or counted data cannot supply the
outer bounds. The [framing checks](../../../test/eps-framing.test.ts)
isolate the executable range of DOS wrappers. Keep the TIFF and WMF
previews intact when testing the file-size limit.

The Illustrator tiger fixture closes its outer prolog without an
explicit opener. One such `%%EndProlog` before the trailer is accepted.
An explicit `%%BeginProlog` and `%%EndProlog` pair also consumes that
closure. Append a second outer terminator in either case to reproduce
`PdfParseError`. Nested prologs still need matching openers.

## Check a job-local font

Pass `test/fixtures/fonts/NimbusSans-Regular.t1` to [`printLabel`](../../../README.md#supply-a-font-for-one-print-job).
Both the returned text and `GetText()` on the reopened page give
`Sample`. Repeat with a fresh alias omitted from `fonts` to check
`invalidfont`. A previously supplied alias is unavailable to the next
job. Use the [font program tests](../../../test/psfontprogram.test.ts)
for Type 1 and Type 42, then [compare the two CID maps](2026-12-17-font-recovery-and-postscript.md#compare-two-cid-maps)
for downloaded TrueType outlines. Check the glyph shape and its advance
as well as the extracted text.

## Check a failed job

Start each case with `Document.New(PageFormat.Letter)` and record the
saved bytes. After the exception, check the page count, original page
handle and saved bytes. The [append tests](../../../test/psappend-atomic.test.ts)
also compare object state for failures during PDF installation.

| Source or option | Expected result |
|---|---|
| `showpage missing` | `PdfParseError` for an undefined name. The blank page stays unpublished. |
| `<< /Duplex true >> setpagedevice` | `UnsupportedFeatureError`. |
| Valid EPS plus `pageSize: PageFormat.Letter` | `TypeError`. |
| `showpage` with `maxPostScriptOperations: 100` | `ResourceLimitError`, reached 102 in the measured run. |
| `showpage` with `maxPostScriptVmBytes: 100` | `ResourceLimitError`, reached 512 in the measured run. |

Set one limit at a time with `doc.loadLimits = LoadLimits.defaults.with({ maxPostScriptOperations: 100 })`
or its VM equivalent. The reported counts include initialization and
can change with implementation costs. [Job limit tests](../../../test/psimport-limits.test.ts)
cover framing, decoding and cumulative output. [General limit checks](2026-12-30-resource-limits.md)
explain how to identify the first refusal.

## Compare fractional loop limits

For each row, pass the operands followed by `{} for` to a fresh
[`PsInterpreter`](../../../src/psvm.ts) as ASCII bytes. Read
`vm.stack.map(v => v.value)` for these numeric results, bottom first.
The TypeScript column was rerun on 2026-12-31. The Ghostscript column
comes from the Windows run recorded in `lw8w.6` on 2026-11-19.

| Initial, increment, limit | TypeScript | Ghostscript 10.07.1 |
|---|---|---|
| `0 1 -0.5` | `[]` | `[0]` |
| `0 -1 0.5` | `[]` | `[0]` |
| `-2 1 -0.5` | `[-2, -1]` | `[-2, -1, 0]` |
| `2 -1 0.5` | `[2, 1]` | `[2, 1, 0]` |
| `0 1 1.5` | `[0, 1]` | `[0, 1]` |
| `0 -1 -1.5` | `[0, -1]` | `[0, -1]` |
| `0.0 1 -0.5` | `[]` | `[]` |
| `0 1.0 -0.5` | `[]` | `[]` |
| `0 1 0` | `[0]` | `[0]` |

The implementation compares the supplied numeric limit directly.
This follows the project's reading of the [language reference](../../../test/fixtures/postscript-core/PROVENANCE.md),
printed page 596. The recorded Ghostscript version truncates a real limit
when the initial value and increment are integers. The extra zero in the
first four rows is an accepted difference.

## Check the independent references

The [reference provenance](../../../test/fixtures/postscript-oracle/PROVENANCE.md)
records thirteen inputs, thirteen Ghostscript PDFs and fifteen PNGs
rendered directly from the source jobs. The automated comparison runs
at scale 2 and checks regions and blank pages separately. Keep the
[language examples](../../../test/fixtures/postscript-core/PROVENANCE.md),
[graphics program](../../../test/fixtures/postscript-graphics/PROVENANCE.md)
and [text program](../../../test/fixtures/postscript-text/PROVENANCE.md)
separate from this independent corpus.

Normal tests use committed bytes. The generator test uses a local
stand-in for Ghostscript. For regeneration, follow the version and
output-directory checks in the provenance file. The [runner](../../../scripts/postscript-oracle-runner.ts)
joins the read-permission paths with `node:path`'s `delimiter` for both
PDF and PNG commands. The recorded Windows regeneration matched all
28 outputs. The POSIX check simulated command arguments only.
