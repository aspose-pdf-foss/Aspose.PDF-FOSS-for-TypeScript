# Verify multilingual authoring

Run these checks against the registered faces and the saved PDF.
`hq72.1` covers [cluster selection](../specs/2026-11-30-cluster-font-fallback-design.md)
and its [implementation plan](../plans/2026-11-30-cluster-font-fallback.md).
`hq72.2` covers the [shaper contract](../specs/2026-11-30-caller-shaper-design.md)
and [reference checks](../plans/2026-11-30-caller-shaper.md).

```sh
npm test -- test/cluster-font-fallback.test.ts test/caller-shaper.test.ts test/caller-shaper-reference.test.ts test/caller-shaper-layout.test.ts test/caller-shaper-controls.test.ts test/caller-shaper-flow.test.ts test/caller-shaper-marked-content.test.ts test/shape.test.ts test/bidi.test.ts
```

## Check a cluster before and after saving

Run [writeLabel](../../../README.md#choose-fallback-fonts-by-cluster)
with `fonts/LiberationSans-Regular.ttf`. Keep the input decomposed.
At 12 pt `Cafe\u0301 Δ` measured 36.697453125 pt. The fallback recorded
glyphs 72, 707 and 839 for the base e, its acute accent and Δ. The saved
file listed Helvetica and Liberation Sans. Logical extraction retained
U+0065 followed by U+0301. Compare [normalization](2026-12-17-codecs-standards-and-loaders.md#normalization-and-font-coverage)
before changing the input spelling.

| Variation | Check |
|---|---|
| Measure without drawing | The [driver](../../../src/clusterfont.ts) can inspect candidates without recording subset glyphs. |
| Use `[36, 700, 26, 15]` with 14 pt leading | The first line holds `Cafe\u0301`. The string remainder is Δ. The equivalent run array returns a run containing Δ. |
| Try an uncovered character beyond the first line | [The fallback tests](../../../test/cluster-font-fallback.test.ts) check that measurement and drawing fail before any content or subset glyphs are recorded. |
| Use `fallbackFonts: []` | Require the primary to cover the full cluster. Omitting the list restores ordinary loss reporting. |

For `astt`, compare `'a\u0301'` with `[{ text: 'a' }, { text: '\u0301' }]`.
The first records glyphs 68 and 707 in Liberation Sans. In the second,
Helvetica supplies the base and only 707 is recorded in the fallback.
Both extract the same text. Keep each grapheme in one styled run.

## Compare callback output with the saved page

Use [writeMultilingualLine](../../../README.md#supply-a-shaping-engine)
with the exact [font files and reference output](../../../test/fixtures/caller-shaper/PROVENANCE.md).
The [adapter](../../../test/caller-shaper-reference.test.ts) replays
HarfBuzz 10.4.0 results for the samples. No live engine is needed for this
test. Check the glyph order and positions separately from logical extraction.

| Sample | Sum of advances | Units per em | Width at 20 pt | Mark placement |
|---|---:|---:|---:|---|
| Devanagari `दिसंबर` | 2,489 | 1,024 | 48.61328125 pt | Glyph 1 moves down 1 design unit. It shares cluster 2 with glyph 5. |
| Khmer `\u1781\u17d2\u1798\u17c2` | 923 | 1,000 | 18.46 pt | Glyph 98 moves right 22 units and down 26 with zero advance. All three glyphs share cluster zero. |

Repeat each sample twice to check that the final offset leaves the next
pen position intact. Run with the face as primary and as a fallback to
Helvetica. Check the [marked text](../../../test/caller-shaper-marked-content.test.ts)
with `GetText({ actualText: true })` after reopening. [Layout tests](../../../test/caller-shaper-layout.test.ts)
cover a declined run, an uncovered cluster and a changed shaping context.
Return `undefined` to delegate a run. Return glyph zero to mark missing
coverage. A callback can be invoked during speculative measurement, so
account for that work separately from [font limits](2026-12-30-resource-limits.md).

## Compare layout controls

For `srnm`, use the [control fixture](../../../test/caller-shaper-controls.test.ts)
with a 1,000-unit face. Return a covered glyph with advance 500 for every
code point, including a tab. At 10 pt the single-line `a\tb` measures
15 pt without fallback and 10 pt with `fallbackFonts: []`. The first
callback receives all three characters. Strict selection sends only
`a` and `b`. Both saved lines extract the tab.

For blocks, tabs and CRLF are layout controls. Use explicit tab stops for
alignment. Keep the [flow tests](../../../test/caller-shaper-flow.test.ts)
for soft hyphens and the [built-in shaping checks](2026-12-17-codecs-standards-and-loaders.md#built-in-shaping-and-cursive-attachment)
for runs the callback delegates.
