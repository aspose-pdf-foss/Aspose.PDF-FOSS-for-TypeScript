# Chrome print-media flex geometry

`goldens.json` contains CSS examples and their direct children's border-box
rectangles in CSS pixels. The recorded browser version ran headless with
print media emulation, a 320 × 260 viewport, device scale 1, and zero body
margins. The generator reads `getBoundingClientRect()` from each item in DOM
order. The examples use empty items so font substitution cannot affect the
comparison.

Regenerate with `node scripts/gen-flex-goldens.mjs <path-to-chrome>`. Ordinary
tests use the recorded measurements. They read the colored background
rectangles from the generated PDF, convert points to CSS pixels, and compare
all four coordinates within 0.025 px for browser subpixel rounding.

The separate integration cases exercise pagination and content placement.
