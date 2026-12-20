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
`TextMatch` supplies a page-space rectangle per line in `quads`. A
rectangle can touch a neighboring glyph outside the matched text.

## Scope

The page and document methods return a count of occurrences. They
search text encoded in the page content, including hidden layers.
For words stored only as pixels, supply explicit rectangles to `Redact`.
[Partial image handling](../../../README.md#images-under-a-redaction)
applies to either entry point.

## Behavior

1. `textRedactionRegions` in [redact.ts](../../../src/redact.ts) calls
   `searchText` with `includeHidden: true` and the caller's `region`,
   `ignoreCase` and `wholeWord` options. The region filters glyph centers
   before layout. It does not clip the final removal rectangles.
2. With no matches, return zero and leave metadata unchanged.
3. Collect the line rectangles for all matches on each page. Call
   `redactPage` once per matching page so all removals share a single
   set of original operator addresses.
4. Return the number of matches, even when one match covers several lines.
   A zero-width expression can match with no glyphs. In that case the
   count can be positive and metadata can be cleared without painting a box.
   Compare [the three outcomes](../notes/2026-12-16-redaction-coverage.md#search-matches-and-removal-boxes).

[Document.RedactText](../../../src/document.ts) finds all targets first.
When several pages match, it checks affected Form placements and tagged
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

Using the existing redaction/search fixtures (programmatic page builders):

- **Literal redaction**: `RedactText('secret')` on a page containing the word
  returns the occurrence count, removes the glyphs (`GetText()` / `Search` no
  longer finds it), and paints a marker (content grows a fill op over the quad).
- **RegExp across multiple occurrences**: a pattern matching several spots
  returns the right count and each region is cleared.
- [Multi-line example](../notes/2026-12-16-redaction-coverage.md#search-matches-and-removal-boxes) with two line quads and one occurrence.
- **Options honored**: `color` sets the marker fill; `scrubMetadata: true` clears
  `/Info` + XMP (assert via `GetMetadata`).
- **No match → 0, untouched**: `RedactText('absent')` returns `0`, leaves text and
  metadata intact.
- **Document level**: `doc.RedactText` sums across pages and redacts each.

## Verification

Trace [a match back to its stream](../notes/2026-12-19-content-editing.md#trace-a-match-back-to-the-stream)
and [inspect the saved redaction](../../../README.md#check-the-saved-redaction).
Check adjoining glyphs as well as the matched text.
