# Ordered font fallback for authored text

> See the [fallback example](../../../README.md#choose-fallback-fonts-by-cluster)
> and [saved glyph checks](../notes/2026-12-30-multilingual-authoring.md#check-a-cluster-before-and-after-saving).
> Keep each grapheme in one styled run. Issue `astt` tracks selection across run boundaries.

Issue `hq72.1` covers text supplied to the page authoring API. A base letter and its combining marks must stay together. The font that supplies the glyphs also supplies their advances, positioning and Unicode mapping.

## Authoring contract

Add an optional ordered `fallbackFonts` list to the options for `Page.MeasureText`, `Page.AddText` and `Page.AddTextBlock`. The primary font of each styled run comes first. An explicit empty list requests strict coverage by the primary font alone. Omitting the option preserves the existing reporting and rendering behavior.

Choose the first candidate that covers the complete cluster. Distinguish missing input from input consumed by shaping, including ligatures. Treat the Unicode extended grapheme cluster as the minimum selection unit and respect larger clusters formed by shaping. Shape adjoining text assigned to one face together so kerning, joining and ligature substitution still see their context. Keep original source offsets for line breaking, rich-text remainders and extraction.

If every candidate fails, raise `UnsupportedFeatureError` identifying the uncovered cluster before the call records any glyph, registers a resource, appends content or creates an annotation. Measurement and wrapping report the same failure. Layout controls consumed by the operation retain their existing meaning.

## Approaches

Resolve the text before layout and reuse the selected spans when calculating widths and writing PDF show operators. Trying other fonts while emitting operators would leave line breaks and alignment based on the wrong advances. Looking up each character independently can separate a mark from the glyph it modifies.

The change uses the existing font programs, OpenType shaper, bidi implementation and PDF font registration. Additional script-shaping support belongs to the separate roadmap item `hq72.2`.
