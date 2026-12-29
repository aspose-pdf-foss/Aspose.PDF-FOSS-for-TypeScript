# Search-driven Redaction: `RedactText`

> [Text redaction](../../../README.md#redact-matching-text) searches
> hidden layers and applies the same path and accessibility edits as a
> rectangle. A match can intersect unsupported artwork.
> See the [cid0 regression checks](../notes/2026-12-16-redaction-coverage.md).

**Issue:** aspose-pdf-foss-for-ts-vcc
**Date:** 2026-07-03

## Context

[Phase 4](2026-06-19-redaction-editing-design.md) introduced rectangle
redaction and positioned text search. `RedactText` connects them. Each
`TextMatch` supplies a rectangle in `quads` per line with matched glyphs. A
rectangle can touch a neighboring glyph outside the matched text.

## Scope

The page and document methods count matches with glyph rectangles. They
search text encoded in the page content, including hidden layers.
For words stored only as pixels, supply explicit rectangles to `Redact`.
FreeText comments outside the removal boxes can retain a match in
both their dictionary and their appearance. [Check each separately](../notes/2026-12-16-redaction-coverage.md#password-protected-pages-with-a-freetext-comment)
after a full save. If only a comment matches, the count is zero.
[Flattening the drawing](../notes/2026-12-16-redaction-coverage.md#compare-redaction-and-flattening-order)
can subsequently make the words searchable on the page.
[Partial image handling](../../../README.md#images-under-a-redaction)
applies to either entry point.

## Behavior

1. `redactionMatches` in [redact.ts](../../../src/redact.ts) calls
   `searchText` with `includeHidden: true` and the caller's `region`,
   `ignoreCase` and `wholeWord` options. The region filters glyph centers
   before layout. It does not clip the final removal rectangles.
2. Skip matches with empty `quads` (`g0rl`). This includes zero-width
   positions and matches made entirely of inferred separators. If none
   remain, return zero without editing content, clearing Info or XMP,
   or requiring a standalone save.
3. `textRedactionRegions` collects the remaining line rectangles. Call
   `redactPage` once per matching page so all removals share a single
   set of original operator addresses.
4. Count each retained match once, even across lines. An explicitly
   drawn space with a glyph box counts. [Review marks](2026-08-05-redact-annotation-design.md#api)
   use the same filter and preserve the line rectangles as separate
   quads on one annotation.

To reproduce the earlier search count, use `page.Search` with
`includeHidden: true` and the same region, case and whole-word settings.
For the [redaction count](../../../README.md#redact-matching-text), count
only results with `quads.length > 0`.

Nonempty `quads` does not guarantee that the rectangles cover all the
matched letters. [`unionQuad`](../../../src/textedit.ts) combines
stored glyph boxes. At 90° this can give a zero-width result. At 180°
the pen moves towards decreasing x, and the coverage test can miss the
first and last glyphs. [Check both immediate and reviewed edits](../notes/2026-12-16-redaction-coverage.md#check-rotated-text-after-saving)
against individual fragments as well as a repeat search (`i2b5`).

[Document.RedactText](../../../src/document.ts) finds all targets first.
When several pages supply rectangles, it checks affected Form placements and tagged
bindings on each before applying the edits in order. Other errors, such
as an image decode failure on a later page, can still interrupt the operation.

## API

```ts
// Page
RedactText(find: string | RegExp, opts?: RedactOptions): number

// Document
RedactText(find: string | RegExp, opts?: RedactOptions): number
```

The package also exports `redactText(doc, page, find, opts?)`, the
single-page helper used by `Page.RedactText`. Match a literal as given
or scan a regular expression globally. Page boundaries end the search.

`RedactOptions` also controls the RGB marker `color` (default black),
`scrubMetadata` and `keepAnnotations` (both default false). Pending
redaction marks are left for `ApplyRedactions`.

## Errors

Use a string or `RegExp` query and give the search region as
`[x0, y0, x1, y1]` with the smaller coordinates first.
Unsupported paths or partial image edits can throw
`UnsupportedFeatureError`. See [redaction coverage](../notes/2026-12-16-redaction-coverage.md).

## Testing ([search cases](../../../test/redact-search.test.ts))

- Reopen the result of a literal or regex redaction. Check the marker
  colour, extracted text and surviving search hits independently.
- With `scrubMetadata: true`, compare `GetMetadata()` and `GetXmp()`
  after a real edit, an absent literal and a lookahead.
- Check [mixed matches on two pages](../notes/2026-12-16-redaction-coverage.md#search-matches-and-removal-boxes).
  Count the multiline match once. The page with only a lookahead
  should have neither a new marker nor a review annotation.

## Verification

Trace [a match back to its stream](../notes/2026-12-19-content-editing.md#trace-a-match-back-to-the-stream)
and [inspect the saved redaction](../../../README.md#check-the-saved-redaction).
Check adjoining glyphs as well as the matched text.
