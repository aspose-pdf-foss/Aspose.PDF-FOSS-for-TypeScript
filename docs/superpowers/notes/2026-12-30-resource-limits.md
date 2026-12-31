# Verify resource limits

Start with the [public policy and defaults](../../../README.md#open-untrusted-pdfs-under-resource-limits).
Epic `ibzo` introduced 17 fields. PostScript added two job counters
(`lw8w.1`). Compare all 19 names and values with [loadlimits.ts](../../../src/loadlimits.ts).
Use small inputs and lower one limit at a time to isolate the first refusal.

```sh
npm test -- test/loadlimits.test.ts test/limits-parse.test.ts test/limits-filters.test.ts test/limits-codecs.test.ts test/limits-catch.test.ts test/limits-content.test.ts test/limits-graphs.test.ts test/limits-acquired.test.ts test/limits-save.test.ts test/limits-inputs.test.ts test/limits-fonts.test.ts test/fontwork.test.ts test/psbudget.test.ts test/pslimits.test.ts test/readme-api.test.ts test/package-metadata.test.ts
```

## Check the first refusal

Use [buildClassicPdf(2)](../../../test/helpers/build-pdf.ts) with the
[readPages example](../../../README.md#check-when-a-limit-applies).
The fixture has 834 bytes and two plain content streams, each with
37 bytes and 10 tokens. Each exact bound admitted both pages and
returned `['Page 1', 'Page 2']`. Each lower value gave the following
`ResourceLimitError` on Node.js 24.16.0.

| Field | Allowed | Reached | Where |
|---|---:|---:|---|
| `maxFileBytes` | 833 | 834 | Open, before page selection |
| `maxContentBytes` | 36 | 37 | Page 1, reading content |
| `maxContentTokens` | 9 | 10 | Page 1, parsing content |

Use `limit`, `allowed` and `reached` in assertions. The [error's](../../../src/errors.ts)
optional `detail` can change with the decoder. A partial count may be all
the decoder needed to refuse an operation. Check [recovery](2026-12-17-damaged-pdf-recovery.md#keep-the-failure-paths-separate)
separately. A policy refusal must propagate through recovery and export.

## Compare decoding and page content

Call [buildSaveBudgetPdf](../../../test/helpers/build-save-budget-pdf.ts)
with `[40, 60].map(n => new Uint8Array(n).fill(32))`. The default helper
uses Flate. Open fresh bytes for each row and read `Pages[0].Contents`
twice. For admitted inputs, save with `{ streamFilter: 'LZWDecode' }`.

| Field | First refusing value below the boundary | Admitted value |
|---|---:|---:|
| `maxDecodedStreamBytes` | 59 | 60 |
| `maxTotalDecodedBytes` | 99 | 100 |
| `maxContentBytes` | 99 | 100 |

Each admitted run returned 101 bytes on both reads and completed the
save. [Page assembly](../../../src/page.ts) inserts one line feed.
[Stream accounting](../../../src/decodebudget.ts) charges each filtered
stream once and preserves its identity for a [save copy](../../../test/limits-save.test.ts).
Plain streams skip filter decoding while still contributing to page bytes.

To reproduce `v89q`, open with `maxDecodedStreamBytes: 39`. The first
stream stops at 40. On a fresh default open, assigning the same policy
to `doc.loadLimits` before the first read still returns 101 bytes.
Registered streams retain the opening budget, while a changed token
limit can affect a later page walk. Supply the intended policy to `Open`.

For `AddPostScript`, [compare the two job counters](2026-12-31-postscript-import.md#check-a-failed-job)
on a one-word program. The interpreter charges initialization as well
as execution. A fresh call gets a new budget.

## Match each boundary to a test

| Issue | What to check |
|---|---|
| `ibzo.1` | [Policy tests](../../../test/loadlimits.test.ts) cover immutable defaults, patch validation, equality and disabling individual limits. |
| `ibzo.2` | [Parse checks](../../../test/limits-parse.test.ts) cover source size, object spans, xref sections, rows, nesting, container sizes and recovery. |
| `ibzo.3` | [Filters](../../../test/limits-filters.test.ts) check each stage against the original input. Compare [codec geometry](../../../test/limits-codecs.test.ts) and [exception propagation](../../../test/limits-catch.test.ts). |
| `ibzo.4` | [Page content and canvas](../../../test/limits-content.test.ts) have different units. Built-in rendering with both dimensions supplied has an exception. See the [current table](../../../README.md#open-untrusted-pdfs-under-resource-limits) for other render paths. |
| `ibzo.5` | Keep the defaults and [scope](../../../README.md#scope-and-limitations) consistent. The fields provide no timeout or process memory ceiling. |
| `ibzo.6` | [Graph walks](../../../test/limits-graphs.test.ts) distinguish deep trees from cycles in structure, number trees and visibility expressions. |
| `ibzo.7` | [Imported pages and inline images](../../../test/limits-acquired.test.ts) use the destination's budget. |
| `ibzo.8` | [Text extraction and rendering](../../../test/limits-content.test.ts) count the page and visited forms in the same walk. A second walk starts over. |
| `ibzo.9` | Check path extraction, optimization scans and validation with the same [walk fixture](../../../test/limits-content.test.ts). Distinct-stream rewrites count per stream. |
| `ibzo.10` | [Combine memory costs](../../../README.md#estimate-memory-for-a-render) for simultaneous allocations. The historical measurements illustrate scale, without predicting a maximum. |
| `ibzo.11` | [Other inputs](../../../test/limits-inputs.test.ts) cover images, web fonts, markup depth and SVG output. [Markdown](../../../src/mdblock.ts) has its own block-depth cap. |
| `ibzo.12` | [Font tests](../../../test/limits-fonts.test.ts) separate per-glyph work from mapping entries. Compare [font parser work](../../../test/fontwork.test.ts) with [PostScript job accounting](../../../test/psbudget.test.ts). |

For a small font check, open the classic fixture with `maxContainerItems: 10`
and call `AddFont` with `fonts/LiberationSans-Regular.ttf`. The font's
`cmap` stops at entry 11. The PDF input size limit alone does not impose
a byte cap on `AddFontFile`. Check [shaping callbacks](2026-12-30-multilingual-authoring.md)
separately when accounting for application work.
