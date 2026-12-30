# Unicode Normalization for Shaping — Assessment

**Issue:** aspose-pdf-foss-for-ts-5pz (follow-up to complex-text shaping 8u0.2/8u0.3)
**Date:** 2026-07-10
**Outcome:** Deferred — no code shipped. Documented limitation; revisit on a concrete failing case.

For current authoring behaviour, [choose a normalization form](../../../README.md#choose-a-normalization-form-for-shaping)
and [check glyph coverage separately from extraction](../notes/2026-12-23-text-authoring-and-font-subsets.md#check-logical-text-and-coverage).
An unmapped character can appear in the preceding glyph's Unicode mapping.

## Question

Does the Phase-3 shaping pipeline (`src/shape.ts`) require a Unicode
normalization pass (NFC/NFD + Canonical_Combining_Class reordering) for correct
mark placement and ligature matching?

## Findings

[The built-in shaper](../../../src/shape.ts) starts with the supplied
code points. After bidi resolution and script itemization, `shapeSegment`
looks up each code point in the font cmap. Missing mappings are skipped.
A retained glyph carries its source code-point index as its cluster.
The shaper then applies enabled substitutions and positioning.

- `ccmp` can substitute glyphs that reached GSUB. It cannot supply an
  omitted input character. If only `U+00E9` is mapped, a decomposed
  `U+0065 U+0301` can yield no glyphs. If the base is also mapped,
  the result can instead be an unaccented e.
- Conversely, a font mapping only the base and combining mark cannot
  draw an unmapped `U+00E9` through this lookup.
- `mark` and `mkmk` can position retained marks when the font provides
  anchors. There is no automatic sort by canonical combining class.
  Generating `combiningClass` for Unicode data does not enable that step.

[Compare the observed glyphs and clusters](../notes/2026-12-17-codecs-standards-and-loaders.md#normalization-and-font-coverage)
using three minimal cmaps. These cases isolate character coverage from
layout-table effects. The reordered-mark example also shows why equal
measured widths cannot establish equivalent glyph order.

For saved output, [`recordShaped`](../../../src/embeddedfont.ts) uses
the interval from each surviving cluster start to the next start or
the end of the run's source range. A trailing unmapped accent can thus
survive in the base glyph's Unicode mapping. Compare the selected glyphs,
the painted label and the text extracted after reopening independently.

## Decision

`5pz` closed as an assessment. It introduced no normalization API or
automatic conversion. Font coverage can favour either spelling, and
changing the string can change the cluster indices used for extraction.
[Normalize before measuring and drawing](../../../README.md#choose-a-normalization-form-for-shaping)
when the application has chosen an appropriate form. Keep the original
string if its exact spelling must survive elsewhere. Apply the same
normalization to literal search queries for that label. In the
[full-coverage example](../notes/2026-12-17-codecs-standards-and-loaders.md#normalization-and-font-coverage)
each spelling finds only its own saved sequence.

## If revisited (recommended approach)

The following is a possible future implementation. None of these steps runs in the current pipeline.

1. **Data** — extend `scripts/gen-ucd.mjs` to emit canonical decompositions
   (field 5 of `UnicodeData.txt`, excluding the `<...>` compatibility mappings)
   and the composition-exclusion set (`CompositionExclusions.txt`), plus the
   already-generated `combiningClass`.
2. **Pure module** `src/normalize.ts` — `toNFD`/`toNFC` (recursive canonical
   decomposition → stable CCC sort → canonical composition honoring exclusions),
   verified against `NormalizationTest.txt` (mirrors the bidi/line-break
   conformance-fixture pattern).
3. **Shaping integration** — in `shapeText`, run a *font-aware* pass:
   decompose → CCC-reorder → recompose only where `sfnt.cmapLookup` has the
   precomposed glyph. Keep the cluster map keyed to the **original** input code
   points so `GetText`/`/ToUnicode` still round-trips to what the caller passed.

**Trigger to reopen:** a concrete font+string case where shaped output places or
drops marks incorrectly that NFC/NFD would fix.
