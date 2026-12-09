# Rotated HTML print geometry

`goldens.json` records a computed two-dimensional CSS matrix and
`getBoundingClientRect()` for an input nested under the transformed box.
The recorded Chrome version ran headless in print media on a 320 × 260
CSS-pixel viewport with zero body margins.

Regenerate with `node scripts/gen-flex-goldens.mjs <path-to-chrome> transform`.
The PDF test applies the measured Chrome matrix to glyph baselines and link
corners from an untransformed PDF made with the same fonts. It checks the
widget against Chrome's rectangle after a PDF save and reopen and inspects
the transformed appearance stream.
