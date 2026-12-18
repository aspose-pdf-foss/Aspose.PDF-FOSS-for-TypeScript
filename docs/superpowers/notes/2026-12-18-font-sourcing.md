# Font sourcing verification

Epic `l1my` covers authoring with fonts supplied as files, bytes or family
names. Use `test/fixtures/fonts` as the folder in the README examples and
leave system folders unregistered for reproducible results. Rendering a
PDF that already contains a [legacy font](2026-12-17-legacy-fonts-and-functions.md)
uses a separate reader.

| Issue | Implementation | Regression tests |
|---|---|---|
| `l1my.1` | [Name tables](../../../src/fontnames.ts) and [folder index](../../../src/fontsource.ts) | [Family lookup](../../../test/font-byname.test.ts) checks registration order, misses and handle reuse. |
| `l1my.2` | [TrueType and OpenType collections](../../../src/ttc.ts) | [Collection tests](../../../test/ttc.test.ts) cover shared tables and absolute offsets when rebuilding one standalone face. |
| `l1my.3` | [Style selection](../../../src/fontmatch.ts) and [Markdown families](../../../src/mdstyle.ts) | [Matching](../../../test/font-match.test.ts) and [emphasis](../../../test/markdown-style.test.ts) exercise different fallback rules. |
| `l1my.4` | [File selection](../../../README.md#control-which-font-files-are-searched) | [Folder registration tests](../../../test/font-byname.test.ts) cover extensionless files and opt-in sniffing. |
| `l1my.5` | [Type 1 header](../../../src/type1header.ts) and [CFF conversion](../../../src/type1cff.ts) | [Metadata](../../../test/type1-header.test.ts), [outlines](../../../test/type1-cff.test.ts) and [embedding](../../../test/type1-embed.test.ts) |
| `l1my.6` | [Macintosh suitcase reader](../../../src/dfont.ts) | [Constructed files](../../../test/dfont.test.ts) exercise resource layouts. [Embedding tests](../../../test/dfont-embed.test.ts) check face selection. |
| `l1my.7` | [FontForge fixture](../../../test/fixtures/fonts/PROVENANCE.md#liberationsansdfont--a-macintosh-suitcase) | [Real suitcase tests](../../../test/dfont-real.test.ts) check the committed file's hash and faces. |

## Run locally

```sh
npm test -- test/font-byname.test.ts test/fontsource.test.ts test/fontnames.test.ts test/font-match.test.ts test/font-cff2-index.test.ts test/ttc.test.ts test/type1-header.test.ts test/type1-embed.test.ts test/type1-cff.test.ts test/dfont test/woff test/markdown-style.test.ts
```

## Check the selected and embedded faces

For HTML, inspect [glyph loss reports](2026-12-18-html-import.md#diagnostics)
before and after supplying a face that covers the missing characters.

1. Run [`labelPage`](../../../README.md#embedding-a-font-arbitrary-unicode)
   with `LiberationSans.dfont` bytes and index 1. Repeat with
   `LiberationSans-Regular.woff2` and `NimbusSans-Regular.t1` at index 0.
   Reopen each result with `Document.Open(bytes)`. Check `Fonts` for an
   embedded face and `Pages[0].GetText()` for “Café prices”.
2. Run [`makeHeading`](../../../README.md#find-a-font-by-family-name).
   The first available family is Liberation Sans. Weight 700 and italic
   select index 3 with `exact: true`. Reopen `pdf` and check for
   “Quarterly results”. Request a different face from the same suitcase
   in one document to catch a cache keyed only by path.
3. Run [`makeSummary`](../../../README.md#load-a-font-family-for-markdown).
   Reopen the result and count four distinct embedded names in `Fonts`.
   Check the returned `FontFamily` slots separately for a partial family.
   Markdown can display the same text even if a slot is missing.

## Isolate discovery from loading

Use a fresh folder path per file set. The process reuses a folder index
across documents. For an extensionless font, keep the filename free of
dots. To exercise Type 1 sniffing, put `NimbusSans-Regular.t1` alone in
the folder so that a same-family OTF cannot satisfy the lookup. Register
the folder normally, check for a miss, then register it with `sniff: true`
and resolve Nimbus Sans. Direct loading converts the Type 1 outlines to
OpenType-CFF. A WOFF2-only folder still yields no face with sniffing.

The matcher takes the first available family, prefers the requested slant,
then compares weights. `exact` describes style. It cannot certify glyph
coverage or a successful load. Indexing reads metadata, while loading reads
the selected program. Check for `undefined` at both steps.

## Verify the suitcase

The follow-up fixture landed in `2a9aa199`. FontForge wrapped the four
Liberation Sans faces in resource-map order, with Regular at 0, Bold at 1,
Italic at 2 and Bold Italic at 3. No system font or local FontForge install
is needed for the tests. Keep the constructed suitcases too. They vary
resource IDs and offsets that happen to be regular in the committed file.
A suitcase face has its own table offset base. Collection table offsets
are relative to the start of the collection.
