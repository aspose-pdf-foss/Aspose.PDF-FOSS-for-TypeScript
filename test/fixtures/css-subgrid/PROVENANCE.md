# Chrome print-media subgrid geometry

`goldens.json` records border boxes measured through `getBoundingClientRect()`
in the listed Chrome version. The browser uses print media at a 320 × 260
CSS-pixel viewport with zero body margins. The tests compare the measured
boxes with the colored rectangles in the generated PDF to within 0.025 px.

Regenerate with `node scripts/gen-flex-goldens.mjs <path-to-chrome> subgrid`.

The cases cover inherited and local line names, area names clipped to the
span, a zero gutter over a parent gutter, margins and insets, upward sizing
contributions on both axes including intrinsic float width, independent
axes, and fallback to ordinary auto tracks without a grid parent.

Chrome 152 places a subgrid with extra local line sets in one track when the
item's span is automatic, including when a single placement edge is specified.
An explicit span still controls its track count. The fixtures pin Chrome's
print geometry for this difference from [CSS Grid Level 2 §8](https://www.w3.org/TR/css-grid-2/#placement).
