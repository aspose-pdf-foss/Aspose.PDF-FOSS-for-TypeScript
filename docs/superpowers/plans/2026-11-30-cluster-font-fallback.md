# Cluster font fallback implementation plan

> See the [fallback example](../../../README.md#choose-fallback-fonts-by-cluster)
> and [saved glyph checks](../notes/2026-12-30-multilingual-authoring.md#check-a-cluster-before-and-after-saving).
> Keep each grapheme in one styled run. Issue `astt` tracks selection across run boundaries.

Implement the [approved authoring contract](../specs/2026-11-30-cluster-font-fallback-design.md) for Beads issue `hq72.1`. Use the existing TypeScript shaping, layout and PDF-writing code, with zero runtime dependencies. Track progress in Beads.

## Font selection and measurement

Use the synthetic font builder in `test/helpers/build-sfnt.ts` to give the primary font a base letter, a second face just its mark and a third face both. Give the fonts different advances and verify `Page.MeasureText` uses the third face for the complete cluster and the primary for the surrounding Latin text. Exercise ordered overlap, an empty fallback list, a missing supplementary character and a ligature with a measured advance distinct from its components. Run the cases against the original implementation to establish the failing assertions.

Implement a pure font selector beside the existing shaping drivers. Keep the logical source range, face and resolved shaping options together. Distinguish a missing cmap entry or glyph zero from a valid many-to-one substitution. Share the selector with `Page.MeasureText` and leave measurement free of subset or PDF mutations.

## Drawing and wrapping

Exercise `AddText` and the string and styled-run forms of `AddTextBlock`. Assert the selected glyph IDs and font switches, measured line widths, source-text remainders, and text extracted after saving and reopening. Include an RTL example that crosses a face boundary and a narrow box that would separate a base from its mark. Verify a missing cluster late in the text leaves page content, resources and the embedded font subset as they were.

Use the selected faces for positioned emission and the shared block layout. Preserve stamp alignment and rotation, per-run options, atomic insertion positions and rich-text remainder indices. Respect whole-cluster boundaries on a line break. Keep strict validation ahead of coverage callbacks and any draw-time side effects.

## Verification and release

Document the opt-in behavior, strict empty-list behavior and error type in `README.md`; add the user-visible change to `CHANGELOG.md`. Run the focused regressions, `npm run typecheck` and `npm test`. Integrate the verified change, run both repository gates on `main`, close the issue and sync Git and Beads.
