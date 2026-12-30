# Caller-supplied shaping for embedded fonts

> See the [callback example](../../../README.md#supply-a-shaping-engine).
> [Compare tab handling](../notes/2026-12-30-multilingual-authoring.md#compare-layout-controls)
> with and without strict fallback. Issue `srnm` tracks the difference in single-line width.

Beads issue `hq72.2` adds an optional synchronous shaper for horizontal page authoring. The first verified scripts are Devanagari and Khmer. The public package retains zero required runtime dependencies.

## Registration and dispatch

An application registers a font with `doc.AddFont(bytes, { shaper })`. Its callback receives a logical substring of one script and embedding level, the resolved direction, OpenType script and language tags, feature overrides, and the embedded face's units per em. The application binds its engine to the same font program and collection face when constructing the callback. The callback must be deterministic and support repeated speculative calls during layout.

Supplying a shaper enables shaping by default for that handle. Explicit `shape: false` at registration or on a draw still selects the existing unshaped path. The callback can return `undefined` for a run to use the built-in shaper. Keep the option on explicit font registration and its file overload. Keep font-folder discovery and its shared path cache independent of callback identity.

## Glyphs and source text

[Automatic normalization was deferred](2026-07-10-unicode-normalization-assessment.md)
in `5pz`. If a custom shaper normalizes a run internally, map output
clusters back to indices in the supplied run. Normalizing before
calling the library instead changes the source text used for extraction.

The callback returns horizontal glyphs in visual order. Each glyph supplies a glyph ID, a zero-based Unicode code-point cluster offset relative to the supplied substring, an x advance, and x and y offsets in font design units. Positive y points up. Several glyphs may share a cluster. The library validates glyph IDs against the registered face, integer cluster offsets against the substring, and all three coordinates for finiteness. It copies the result before assigning PDF character codes. An invalid callback result raises a descriptive type or range error. Exceptions thrown by application code retain their identity.

For a nonempty handled run, the distinct source offsets must start at zero. Their sorted values partition the entire logical input, even when the glyphs arrive out of logical order. A callback must use glyph zero for an uncovered cluster. An empty array, a promise, a sparse array or a malformed glyph record is invalid. A callback that cannot handle the run returns `undefined`. The script defaults for the two reference cases are `deva` and `khmr`. An absent language uses the default language system.

For a handled run, use the callback's output to determine coverage, including when it composes or decomposes text whose nominal input code points are missing in the face. Use the existing nominal coverage rule when the callback declines. Preserve the returned cluster boundaries during wrapping with or without an explicit fallback list.

Measurement, wrapping, fallback probing and PDF emission use the same dispatch boundary. Measurement records no subset glyphs. Glyph zero signals missing coverage to strict fallback and allows it to try the next face. The existing bidi code orders runs, and the callback owns visual order within a run. Emit the logical source through PDF marked content when reordered or multi-glyph clusters require it, including for `AddText` and styled or wrapped `AddTextBlock` without a fallback list. Reading a saved PDF with `GetText({ actualText: true })` must reproduce the logical text exactly once.

## Verification

Pin the font inputs, engine version, Unicode inputs and reference output. Use independently generated HarfBuzz output for Devanagari and Khmer samples that exercise visual reordering and nonzero mark offsets. Drive the public callback with a fixture adapter and inspect the actual PDF glyph order, offsets and advances against that output. Verify widths, line breaks, font fallback and extraction after reopening. Include a shared-cluster case, a callback that declines a script, and malformed results. Run the existing Arabic joining and Latin ligature tests as regressions.

HarfBuzz 10.4.0 supplies both cases at commit `3ef8709829a5884517ad91a97b32b9435b2f20d1`.

Record the redistributable font's license, hash and face index, and the reference generation command including its cluster units. The fixture adapter and the PDF font must use the same glyph numbering. Exercise both original glyph positioning and logical extraction after a narrow-column wrap.

- The Devanagari sample `दिसंबर` moves the i-vowel sign before the first consonant and gives the anusvara a y offset of −1 font unit. [HarfBuzz Indic syllable fixtures](https://github.com/harfbuzz/harfbuzz/blob/3ef8709829a5884517ad91a97b32b9435b2f20d1/test/shape/data/in-house/tests/indic-syllable.tests)
- The Khmer sequence U+1781 U+17D2 U+1798 U+17C2 puts the vowel glyph first and places the subscript glyph at (+22, −26) with zero advance. [HarfBuzz Khmer fixtures](https://github.com/harfbuzz/harfbuzz/blob/3ef8709829a5884517ad91a97b32b9435b2f20d1/test/shape/data/in-house/tests/khmer-misc.tests)

## Approaches

The project selected a caller-supplied shaper. Applications can use an engine they already deploy, and the library owns PDF encoding, subsetting and extraction. A native implementation would give every application built-in support and would require implementing and maintaining the syllable reordering and feature schedules for both scripts.
