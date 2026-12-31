# Verify document comparison

For `aq4a`, open the [Word 2010 revisions](../../../test/fixtures/compare/PROVENANCE.md)
in order. Use the committed PDFs. Only regeneration requires Word.
The [README examples](../../../README.md#compare-documents) take the
original as `before` and the revision as `after`. For the counts below,
compare the entire documents without region or table filters.

```sh
npm test -- test/textdiff.test.ts test/compare- test/pixeldiff.test.ts
```

## Count the edits

The [sequence tests](../../../test/textdiff.test.ts) check the shortest
edit count against an independent longest common subsequence calculation
(`aq4a.1`). The [document tests](../../../test/compare-text.test.ts)
also check the text and locations on each side (`aq4a.2`). In the
[Word case](../../../test/compare-real.test.ts) (`aq4a.6`), compare
`before.CompareText(after, options)` with these measured results.

| Options | Equal tokens | Deleted | Inserted | Change regions | Runs including equal text |
|---|---:|---:|---:|---:|---:|
| Defaults | 853 | 13 | 78 | 4 | 12 |
| `{ cleanup: 'none' }` | 854 | 12 | 77 | 5 | 15 |
| `{ mode: 'pages' }` | 825 | 41 | 106 | 6 | 16 |
| `{ granularity: 'character' }` | 5,132 | 50 | 409 | 13 | 35 |

All four searches finished with `minimal: true`. The two default word
totals are 866 and 931, giving a similarity of 1,706 / 1,797. Turning
cleanup off keeps the shared word “of” inside the rewrite. Pairing pages
adds the removal and return of Clause 17. In character mode look for
the single deleted “u” on page 1. Check the word “November.” against
`after.Pages[1].Search('November.')` on page 2.

## Check the report formats

Pass one result to all [three writers](../../../test/compare-report.test.ts)
(`aq4a.3`). HTML and Markdown show equal runs using the second spelling.
Compare their character-level markup with a JSON parse. With
`{ spans: false, indent: 0 }`, JSON still has both text fields and the
same counts. In pages mode inspect both the combined runs and each
page's runs. A finite `context` shortens the formatted reports only.
For a marked copy and searchable report, [reopen both PDFs](2026-12-30-inspection-and-output.md#reopen-both-comparison-outputs).

For `80cv`, use [the page builder](../../../test/helpers/build-table-pdf.ts)
to compare `text(20, 200, 'database')` with
`text(20, 200, 'data') + text(20, 180, 'base')` in character mode.
The inserted space covers a newline with empty `quads`. In either
direction default side-by-side highlights throw `TypeError`. Drawn
marks save, with no box for the separator. Keep the edit in the report.

## Reopen the tagged sheets

Use [the tagged review example](../../../README.md#review-two-tagged-revisions)
and reopen its bytes. The [placement suite](../../../test/compare-side-by-side.test.ts)
checks each sheet's offset, rotation and crop (`aq4a.4`). The
[tagging suite](../../../test/compare-side-by-side-tagged.test.ts)
checks that the two halves can both start at marked-content ID 0
without borrowing one another's text (`aq4a.7`).

| Word pair | Highlights per sheet | Top-level roles after reopening |
|---|---|---|
| `tagged: true` | 6, 2 | `Part`, `Part`, `Sect` |
| Add `marks: 'content'` | 0, 0 | `Part`, `Part` |

Check each highlight's contents against its `Annot` element's `Alt`.
The final section is titled `Changes`. [Logical XML](2026-12-18-accessible-structure.md#compare-the-transcription-with-the-xml)
preserves the two revisions' marked text and emits eight empty
`<Annot></Annot>` elements. The descriptions live outside that text.
Both saved variants report `DocumentTitle`, `DisplayDocTitle` and
`PdfuaIdentification` under `ValidatePdfUa()`. Neither reports
`UntaggedContent`. Repeat with untagged sources to check that difference.

## Compare the pixels

In the Word pair, check that a changed region overlaps “Service Agreement”
on the second document's first page. Its text is unchanged. For exact
counts, use the [rendering cases](../../../test/compare-rendering.test.ts)
(`aq4a.5`). A 20 pt square changes 400 pixels at 72 dpi and 1,600 at
144 dpi. Its rectangle stays in page coordinates.

In the [scoped comparison](../specs/2026-12-01-scoped-rendering-comparison-design.md),
pair 2 with 3, then 1 with 2. The overlapping header masks leave 75,000
pixels per pair. The first pair changes 400 pixels and the second zero.
An allowance of 0.004 fails the first pair even though 400 / 150,000
passes overall. At 400 / 75,000 both pass, `identical` stays false and
the PNG still shows the changed square in red.

### Check a masked proof

For `kcap.1` make two blank 300 × 300 pages in the old PDF. In the
new PDF insert a blank cover and add a black 20-point square at
(20, 270) to both remaining pages. Add another at (80, 120) to page 3.
Use [`CompareRendering`](../../../README.md#interpret-the-changed-area)
with pairs 2 → 3 and 1 → 2, `image: true` and `allowedRatio: 0.004`.
Mask `[-5, 250, 200, 310]` and `[100, 250, 300, 300]` on each pair.
The overlap counts once. The combined figures are as follows.

| DPI | Changed | Compared | First pair's region | Overall decision |
|---|---:|---:|---|---|
| 72 | 400 | 150,000 | `[80, 120, 100, 140]` | Fails |
| 144 | 1,600 | 600,000 | `[80, 120, 100, 140]` | Fails |

At 72 dpi [decode the PNG](../../../test/helpers/decode-png.ts) for
the first pair. Pixel (30, 20) is gray (191 on each channel). The
ignored header is visible. Pixel (90, 170) is red (255, 0, 0).
Double the sample coordinates at 144 dpi. Repeat the first pair at
the end of the 72 dpi list and check for 800 changes in 225,000 pixels.
The [pixel tests](../../../test/pixeldiff.test.ts) separate tolerance
and region grouping from the page transform.

**Check the comparison grid.** Use two blank pages measuring 100 × 2
and 2 × 100 points at 72 dpi. Open both with `maxCanvasPixels: 200`.
Each page fits. The combined grid and optional PNG reach 100 × 100
pixels (`dogh`). At 199 the first render raises `ResourceLimitError`.
Compare this with [the aggregate contact sheet limit](2026-12-18-page-rendering.md#measure-a-contact-sheet).
