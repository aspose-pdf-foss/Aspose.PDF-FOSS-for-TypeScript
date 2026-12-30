# Caller-supplied shaping implementation plan

> See the [callback example](../../../README.md#supply-a-shaping-engine).
> [Compare tab handling](../notes/2026-12-30-multilingual-authoring.md#compare-layout-controls)
> with and without strict fallback. Issue `srnm` tracks the difference in single-line width.

Implement the [approved shaping contract](../specs/2026-11-30-caller-shaper-design.md) for Beads issue `hq72.2`. All runtime code uses the existing TypeScript modules and Node built-ins.

## Register and dispatch the callback

Exercise `doc.AddFont(bytes, { shaper })` through `Page.MeasureText` and `AddText`. Establish failures for callback defaults, explicit disabling, script and direction, decline, invalid glyph results and caller exceptions. Add the public `FontShaper`, `FontShapingRequest` and `FontShapingGlyph` types. Dispatch once per logical script and embedding-level run in the existing shaper. Copy positioned glyphs and translate their local source offsets to code-point offsets in the containing text. Route each embedded-font probe and measuring driver through the same boundary.

## Coverage, line breaks and extraction

Test clusters spanning multiple nominal characters, including a cluster with missing nominal coverage and a glyph-zero cluster passed on to another face. Make handled clusters authoritative in strict selection. Use the returned cluster boundaries for the line-break and hyphenation decisions on the ordinary shaped path. Preserve the source text exactly once for reordered or shared clusters in stamps, string blocks and styled runs. Verify measurement leaves font subsets untouched.

## Independent reference and publication checks

Use the pinned Devanagari and Khmer samples in the design to check PDF drawing operators and reopened logical text. Record font provenance, glyph numbering and font design units. Regress built-in Arabic and Latin paths, update the README and changelog, and verify the README export counts against the compiler. Run the focused tests, typecheck and full Vitest suite, integrate into main, run both gates there, then publish and sync the closure in Beads.
