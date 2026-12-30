# SVG Transparency Goldens — Provenance

Browser-rendered rasterizations of `Page.ToSvg()` output for the transparency
constructs. They exist to answer a question the builders cannot: does a real SVG
engine paint our markup the way `Page.ToImage()` composites it? Our rasterizer
works from PDF semantics and the browser works from our emitted markup, so the
two are independent implementations and agreement is evidence.

## Verify current output

The [native gradient checks](../../../docs/superpowers/notes/2026-12-18-page-rendering.md#compare-native-gradients)
compare direct rendering with SVG reimport. Those measurements use the
library for both paths. Keep them separate from the browser captures here.

Issue `0k7` added the cross-engine check in `2d7de9a4`. The current
[fixture list](../../helpers/svg-golden-fixtures.ts) has 17 PNGs, including
later cases for group compositing and nested clipping. The checks run at
three different stages.

| Check | Input | Evidence |
|---|---|---|
| [Markup tests](../../svg-transparency.test.ts) | Current `ToSvg()` string | Check opacity, masks, patterns and the `isolation:isolate` style. |
| [Offline pixel tests](../../svg-golden.test.ts) | Current `ToImage()` and each available reference PNG | Compare dimensions, interior probes and whole-page RGB differences. This suite reads existing files and requires at least one. Check the full list separately. |
| [Generator](../../../scripts/gen-svg-goldens.ts) | Current `ToSvg()` rendered by Chrome and resvg | Compare the engines and require both to satisfy the probes. The accepted file contains Chrome's PNG bytes. |

Run the first two checks without a browser installation.

```sh
npm test -- test/svg-transparency.test.ts test/svgrender.test.ts test/svg-golden.test.ts test/raster-transparency.test.ts
```

For changes to the SVG emitter, run the generator below in a disposable
checkout. Review every `SKIP` and the final counts. A skipped case can
leave an older PNG on disk. A successful process exit by itself cannot
confirm that every case passed. Compare the printed hashes and dimensions
to [the reference table](#goldens) and inspect changes before accepting
new bytes. The browser packages are development tools only.

### Check the accepted images

On 28 December 2026 the fixture list, directory and [reference table](#goldens)
agreed on all 17 names. The PNG dimensions matched the builders and
the SHA-256 values matched the table. This was an offline check of
the existing files. Two gaps in automated verification remain (`zz03`).

1. Compare the file names in the table with the PNGs on disk. A missing
   file drops out of `present` in [the offline suite](../../svg-golden.test.ts).
   As long as one file remains, the count assertion passes.
2. Compare each accepted name with the **written** rows from a fresh
   [generator run](../../../scripts/gen-svg-goldens.ts). A `SKIP` for an
   accepted name needs investigation even if the old file still matches
   its recorded hash. Check the two engines and the PDF probes for that case.

The [comparison helper](../../helpers/compare-image.ts) allows an absolute
difference of 2 per RGB channel at a probe. Across the image, a pixel
counts as failing if any RGB channel differs by more than 12. The
allowed fraction is 2% by default, 5% for `nested-clip` and 25% for the
two dense tiling fixtures. The relaxed edge budgets leave the interior
probe tolerance unchanged.

### What the probes distinguish

The [17 cases](../../helpers/svg-golden-fixtures.ts) specify 33 interior
probes. Four pairs have identical PNG bytes. The reason matters when
choosing a regression test.

| Pair | Shared result | How to tell the cases apart |
|---|---|---|
| `isolated-group` and `non-isolated-group` | Pink overlap (255, 128, 128) | Use the full-opacity inner Multiply pair. Isolation gives cyan and ordinary blending gives green. |
| `blend-multiply` and `blend-darken` | (128, 0, 0) | Use a source channel between 0 and 1 over mid-gray. |
| `blend-screen` and `blend-lighten` | (255, 128, 128) | The same intermediate source channel separates these modes. |
| `blend-difference` and `blend-exclusion` | (128, 128, 128) | At half strength in both inputs, Difference gives 0 and Exclusion gives 0.5. |

For `kl1x`, hold the backdrop at 0.5 and try a source channel of 0.5.
Multiply gives 0.25 and Darken gives 0.5. Screen gives 0.75 and Lighten
gives 0.5. A coloured mask is a separate check. Pure red exercises the
red weight, while a midtone tests the working colour space too.
These are proposed controls. The recorded blend probes use saturated
red over gray and the luminosity mask uses black and white.

## Producer

| | |
|---|---|
| Generator | `scripts/gen-svg-goldens.ts` (not run by `npm test`) |
| Committed bytes from | headless Chrome 150.0.7871.24, via puppeteer 25.3.0 |
| Cross-checked against | `@resvg/resvg-js` 2.6.2 |
| Runner | tsx 4.23.1 |
| Node | v24.16.0 |
| OS | Windows 11 Pro, 10.0.26200 |
| Date | 2026-07-21 |

Command — the packages are installed **without** being recorded in
`package.json`, so the library's dependency tree is unchanged. A later
`npm install` / `npm ci` prunes them; re-run the first line to restore.

```bash
npm install --no-save --package-lock=false tsx@4.23.1 puppeteer@25.3.0 @resvg/resvg-js@2.6.2
node --import tsx scripts/gen-svg-goldens.ts
```

Chrome is pinned to sRGB with LCD text and subpixel positioning disabled
(`--force-color-profile=srgb --disable-lcd-text
--disable-font-subpixel-positioning`) so its output is reproducible.

A golden is written only if Chrome and resvg agree (whole-image failing-pixel
fraction within the fixture's budget) **and** both match the hand-computed
ISO 32000-1 §11.3.5.2 probe values. A fixture that fails either gate is listed
under Divergences below instead of being committed.

The budget defaults to 2% and is declared per fixture in
`test/helpers/svg-golden-fixtures.ts`. It is consumed by antialiasing along
colour boundaries, so it scales with a fixture's edge density rather than with
how correct the fixture is: the tiling fixtures cover a 100×100 page in 10×10
cells, putting ~1900 pixels on a boundary, and carry a 25% budget. The probes are
what actually verify those two — a mis-phased lattice would show a cross-engine
`maxDelta` near 255, against the 28 observed.

## Goldens

| File | Size | Cross-engine maxDelta | Fail fraction / budget | SHA-256 |
|---|---|---|---|---|
| `constant-alpha.png` | 200×200 | 1 | 0.0000 / 0.02 | `3dac38dadd70d9781aef1a03812e9f0908ce0b93562a08d88864c7e70a439300` |
| `soft-mask-luminosity.png` | 200×200 | 0 | 0.0000 / 0.02 | `a595cf8c24681b5a7796a42d3ed8f06d18bfc227c93a612c23fef2b816148bc2` |
| `tiling-pattern.png` | 100×100 | 28 | 0.1900 / 0.25 | `85e1925f3b8dbd8ced2d6e9e120de584071cc978c5d75e51445d702f7ba404a0` |
| `tiling-pattern-offset-clip.png` | 100×100 | 28 | 0.0304 / 0.25 | `f33805777e1c782b366666545b5ab29cf8bd4d35e9c7d05cc4453d6aee71fa20` |
| `stroke-pattern.png` | 100×100 | 0 | 0.0000 / 0.02 | `7a7c4da980a38d2109a8c84d5bc90572bc8caf411fb5c9fda62f68568845ea65` |
| `isolated-group.png` | 200×200 | 0 | 0.0000 / 0.02 | `55d091737eabee2f6e0c60d243c02fd44f91b7209980e59981bbada373444913` |
| `non-isolated-group.png` | 200×200 | 0 | 0.0000 / 0.02 | `55d091737eabee2f6e0c60d243c02fd44f91b7209980e59981bbada373444913` |
| `blend-multiply.png` | 100×100 | 0 | 0.0000 / 0.02 | `256a1fcae0010cc60a7355b218a5a1230b27ed975ef34650cfcd342e886e8bd1` |
| `blend-screen.png` | 100×100 | 0 | 0.0000 / 0.02 | `c244e782f09e8eedea47678ca450918da7477641744d389719f43ec68b2d1a7c` |
| `blend-darken.png` | 100×100 | 0 | 0.0000 / 0.02 | `256a1fcae0010cc60a7355b218a5a1230b27ed975ef34650cfcd342e886e8bd1` |
| `blend-lighten.png` | 100×100 | 0 | 0.0000 / 0.02 | `c244e782f09e8eedea47678ca450918da7477641744d389719f43ec68b2d1a7c` |
| `blend-difference.png` | 100×100 | 0 | 0.0000 / 0.02 | `2f1879d2acdea7b43b40f307143f062e5b0636de6d53b43bffa2cdab9b0788b0` |
| `blend-exclusion.png` | 100×100 | 0 | 0.0000 / 0.02 | `2f1879d2acdea7b43b40f307143f062e5b0636de6d53b43bffa2cdab9b0788b0` |
| `blend-luminosity.png` | 100×100 | 0 | 0.0000 / 0.02 | `ab3b1e49f67b26d7e6dea9466c98ff3cf6bf44c995fead9ded05403bdd0e0694` |
| `isolated-blend-group.png` | 200×200 | 0 | 0.0000 / 0.02 | `878cafad82a5ce20bd9a2f62af4f55dcdc1a607ba609e5136c88fd5f1fe3694d` |
| `non-isolated-blend-group.png` | 200×200 | 0 | 0.0000 / 0.02 | `d46f0b2ff7e76b74759cc0ac97ceec6a49139a897db168d1ee6c2d5b6e1cce7b` |
| `nested-clip.png` | 100×100 | 0 | 0.0000 / 0.05 | `cbf3b435050b41f0c0c0c12733522c22676c0165c8eaa23114a82f49134f3d65` |

The 2026-07-22 regeneration that added `non-isolated-group` (`bbu`) rewrote all
sixteen files; the fifteen pre-existing ones came back byte-identical, so their
SHAs are unchanged above. That is the only reproducibility evidence this table
carries — same machine, same pinned engines. `non-isolated-group` shares
`isolated-group`'s exact SHA: same geometry, `/I` absent versus `/I true`, and
the two must render identically because the group has no inner blend.

The later `nested-clip` (`sel`) addition surfaced `cul`: `ToSvg` mirrored every
clip vertically. The fix (device-space leaf geometry — see Covers) rewrote the
representation of every leaf, yet regenerating left all sixteen prior files
byte-identical, which is what shows the change altered how the clip is expressed,
not what any of them renders.

### Check the nested clip

The [four probes](../../helpers/svg-golden-fixtures.ts) distinguish
both single-band mistakes. At (85, 70) in the PNG, the bottom band
admits the paint and the left band excludes it. This point turns red
when the inner definition loses its reference to the outer one.
At (30, 15), only the left band admits the paint. This point catches
a vertical reflection. Use (30, 70) for the red intersection and
(85, 15) for the exterior.

The [rotated copy check](../../../docs/superpowers/notes/2026-12-18-page-rendering.md#check-nested-clips-after-page-extraction)
also exercises the isolated and non-isolated Multiply pair. Only the
unrotated originals have reference PNGs here.

## Divergences

The first generator run found the tiling and stroke-clip problems. A later
fixture exposed the non-isolated blend problem. All three have committed
reference images. Rendering the PDF with `ToImage` bypasses SVG markup,
so `test/raster-transparency.test.ts` stayed green throughout these failures.

### Tiling patterns rendered empty — FIXED

`aspose-pdf-foss-for-ts-85a`. Chrome and resvg agreed with each other and both
disagreed with PDF semantics: every in-cell probe read white, i.e. the pattern
painted nothing. The emitted markup for `tilingPatternPdf` (100-high page, 20×20
cell, 10×10 square at the cell origin) was:

```xml
<pattern id="tile1" patternUnits="userSpaceOnUse" x="0" y="0" width="20" height="20"
         patternTransform="matrix(1 0 0 -1 0 100)">
  <path d="M0 0L10 0L10 10L0 10Z" transform="matrix(1 0 0 -1 0 100)" .../>
</pattern>
```

`paintTiling` walks the cell with `initialState(cellCtm)`, so every captured path
carries the full device CTM; `use.matrix` was then re-applied as
`patternTransform`, landing it twice. The inner flip mapped the square to y
90..100, outside the 20×20 tile box, leaving the cell empty.

Fixed in `svgrender.ts` by wrapping the captured content in the inverse of
`use.matrix`, which returns it to pattern space — where `x`/`y`/`width`/`height`
are measured. The raster backend still needs the device-space CTM, so the
correction belongs in the emitter rather than in `paintTiling`.

### Stroke-shaped clips are ignored — FIXED

`aspose-pdf-foss-for-ts-csi`. Chrome and resvg both painted nothing where
`ToImage` paints blue. To paint a stroke through a pattern, `pagerender` clips to
the stroke outline and fills; `svgrender` emitted that clip as

```xml
<clipPath id="sclip0">
  <path d="M0 50L100 50" fill="none" stroke="#000" stroke-width="20"/>
</clipPath>
```

but per SVG 1.1 §14.3.5 the `stroke` property does not affect a clipping path —
only the child's fill geometry counts, so a zero-area line yields an empty clip.

The fix did not need new geometry after all: the rasterizer already outlined
strokes (joins, caps, dashes, flattened Béziers) to fill them and to build stroke
clip masks. That code moved from `raster.ts` to `src/strokegeom.ts` and both
backends now share it, so `svgrender` emits the outline as ordinary nonzero fill
geometry in device space:

```xml
<clipPath id="sclip0"><path d="M0 60L100 60L100 40L0 40Z"/></clipPath>
```

`otk` committed [the blue band](stroke-pattern.png) and the
[isolated Multiply example](#group-isolation-at-full-opacity) in `1af783b2`.
Chrome and resvg agreed at `maxDelta` 0 on both. Restoring the
stroked-line `clipPath` made both engines paint an empty band and
the generator skip the case. [The markup test](../../svgrender.test.ts)
checks the outline directly. The [saved-page comparison](../../../docs/superpowers/notes/2026-12-18-page-rendering.md#check-the-stroke-and-blend-references-after-saving)
checks `ToImage()` against the committed images after re-encoding.

The accepted fixture covers a stroke with a nonempty outline. For the
[dash-gap control](../../../docs/superpowers/notes/2026-12-18-page-rendering.md#patterned-stroke-clips)
(`kzcu`), the outline is empty. The rasterizer paints nothing, while the
SVG writer can emit the pattern rectangle without a clip. Keep that
case separate from the original missing blue band.

The line is centred vertically, so flipping the clip twice would leave
the band in place. The [off-centre dash check](../../../docs/superpowers/notes/2026-12-18-page-rendering.md#dashes-and-the-closing-join)
tests that transform. The same note checks a closed rectangle where
both backends can miss a miter (`fjy7`). Neither variant has a browser
PNG in this set.

### Non-isolated groups render isolated — FIXED

`aspose-pdf-foss-for-ts-7wg`. Chrome and resvg agree with each other and both
disagree with PDF semantics: `non-isolated-blend-group` probes green at the
group centre and both engines paint cyan, i.e. the group renders isolated.

```
SKIP non-isolated-blend-group: engines agree with each other but not with PDF semantics
    chrome (100,100) expected 0,255,0 (±2), got 0,255,255
    resvg  (100,100) expected 0,255,0 (±2), got 0,255,255
```

`drawFormBody` wraps every form XObject body in a clip for its `/BBox`, which
`SvgSink.addClip` emits as `<g clip-path="url(#id)">`. `clip-path` establishes a
CSS stacking context, and a stacking context isolates — so the group's inner
`mix-blend-mode` composites against the wrapper's transparent backdrop instead
of the page. The wrapper is emitted on the unbuffered path too, so this is wrong
even at group alpha 1 with a Normal group blend, which is the case
`aspose-pdf-foss-for-ts-bbu` describes as exact. `ToImage` is correct there.

Not detectable from `ToImage`, which composites directly and never goes through
this markup — the same blind spot the goldens exist to find.

Fixed in `svgrender.ts`: clips are now attributes on the leaves they clip rather
than wrapper elements. Each clip is defined as a `<clipPath>` chained onto the
enclosing one — SVG intersects a `<clipPath>` with its own `clip-path` — so
nesting composes without any element between a blending leaf and the page.
Regenerating after the fix left the other 14 goldens byte-identical, which is
what shows the change altered representation and not rendering.

## Covers

- The [transparency fixtures](../../../docs/superpowers/notes/2026-12-18-page-rendering.md#patterns-masks-and-blends)
  for `a6i` include a red fill at constant alpha (`/ca`). That sample
  sets `/CA` too, but paints no stroke. The blue stroke pattern is
  opaque. The [tile colour and opacity checks](../../../docs/superpowers/notes/2026-12-18-page-rendering.md#tile-colour-and-opacity)
  use separate PDF inputs. They have no browser goldens.
- A black-and-white `/SMask` luminosity mask. The [alpha mask check](../../svg-mask-render.test.ts)
  uses a separate SVG import and PDF rasterization test.
- Group offscreen compositing. The `isolated-group` overlap probe is the
  load-bearing one: drawn inline rather than through an offscreen, the two
  squares composite twice and the overlap reads `255,64,64`. Note this verifies
  that the group is composited once — **not** the `isolation` attribute; see
  Mutation checks.
- The six separable blend modes plus `Luminosity`.
- Tiling-pattern fills: lattice phase, `patternTransform` against the
  device-space covering rect, and clip interaction with a cell that lies outside
  the region it fills.
- **Stroke-shaped clips**, and therefore stroke patterns (`stroke-pattern`): that
  the outline emitted as nonzero fill geometry clips where the stroked band is,
  in an engine that follows SVG 1.1 §14.3.5.
- **Non-isolated groups** (`non-isolated-blend-group`): that a group without
  `/I true` lets its contents' blend reach the page backdrop, and that our clip
  markup puts no stacking context in the way. Paired with `isolated-blend-group`,
  which is the same fixture isolated — the two differ only in `/I`, so together
  they discriminate isolation rather than merely exercising it.
- **[Group opacity with omitted isolation](../../../docs/superpowers/notes/2026-12-18-page-rendering.md#group-opacity-with-omitted-isolation)**
  (`non-isolated-group`) checks that a group without `/I` applies opacity
  0.5 once. Before `bbu` the renderer required `/I true` to buffer the
  group. The overlap read (255, 64, 64). It now matches `isolated-group`
  at (255, 128, 128). Neither fixture contains an inner blend.
- **Offscreen buffering** (`vp8`). An isolated group can need its own
  backdrop at full opacity. The [paired checks](#group-isolation-at-full-opacity)
  compare the resulting pixels. Check the CSS property separately.
- **Nested-clip intersection** (`nested-clip`): that two clips compose by
  `<clipPath>` chaining and paint only their intersection in a real engine. The
  fixture clips an enclosing left band (user x 0..60) against an inner bottom band
  (user y 0..60); its load-bearing probe sits in the inner-minus-enclosing
  difference, which must be **unpainted** — a concentric inner⊂outer nesting
  could not test this, since dropping the chain would change no pixel. Adding it
  is what exposed `cul` (see below); with the fix in place both engines agree
  with `ToImage` at cross-engine `maxDelta` 0.
- **Device-space clip positioning** (all clip goldens, retroactively). Before
  `cul`, `ToSvg` emitted painted leaves with `transform=CTM` and a `clip-path`;
  because clip-path resolves in the referencing element's user space, the page
  flip was applied to the clip geometry twice, mirroring it vertically. Every
  existing clip golden was blind to it — their clips are flip-symmetric
  (`tiling-pattern-offset-clip`'s user (40..80)² through a period-20 lattice) or
  the leaf was already identity (the tiling covering rect, the outlined stroke
  clip). The fix bakes the CTM into each leaf's `d` (device coordinates, no
  transform) for fills, strokes and the shading covering rect, so their user
  space is the identity and the device-space clip lands where it should; images
  and glyph runs keep their transform and take the clip on an identity `<g>`
  wrapper instead. `nested-clip` is the golden that discriminates it.

## Does NOT cover

- **The effect of the CSS property alone.** The paired blend fixtures check
  the isolated and non-isolated results. The historical `k01` mutation
  removed `isolation:isolate` while a group clip wrapper still isolated the
  drawing. The later `7wg` fix moved path clips to leaves. The earlier
  result cannot establish what removing the property does with today's
  emitter. The markup test checks for the style explicitly.
- **Swaps within [three pairs of blend modes](#what-the-probes-distinguish).**
  Every source channel in the current fixture is either 0 or 1, so changing
  the backdrop alone cannot separate the paired modes.
- **The luminosity coefficients.** `soft-mask-luminosity` uses a pure black-and-
  white mask, where PDF's 0.3/0.59/0.11 and CSS `mask-type:luminance`'s Rec.709
  coefficients agree. It proves the mask is applied in roughly the right place;
  it cannot detect a wrong coefficient set or a linearRGB working space. That
  needs a non-neutral mask colour to distinguish the coefficients.
- **Clipped image/glyph-run blend reaching a non-isolated backdrop.** Because an
  image or glyph run keeps its own transform, its clip rides on an identity `<g>`
  wrapper (see Covers), and that wrapper is a stacking context. So a clipped
  image or text whose `mix-blend-mode` would need to reach a non-isolated group's
  page backdrop is isolated instead — the narrow residue of `cul`'s fix. Fills
  and strokes (the common blended leaves, and the ones `non-isolated-blend-group`
  exercises) stay wrapper-free and are unaffected. No golden covers this residue.
- **Knockout groups in SVG** (`/K true`) — SVG 1.1 has no expression for
  per-element backdrop reset (§11.4.6.2). `ToImage` implements knockout
  (`aspose-pdf-foss-for-ts-076`). `ToSvg` renders a knockout group as an
  ordinary group. See the [raster overlap samples](../../../docs/superpowers/notes/2026-12-18-page-rendering.md#knockout-groups).
- **Backdrop removal in SVG** for non-isolated groups (ISO 32000-1 §11.4.6).
  `ToImage` implements it (`bbu`); `ToSvg` cannot. Group `opacity` creates a
  stacking context and therefore forces isolation, so a non-isolated group that
  both composites as a unit *and* blends internally has no SVG expression. SVG
  matches the recorded `non-isolated-group` case without an inner blend.
  The combined opacity and inner-blend case has no accepted reference.
- **`Hue`, `Saturation`, `Color` blend modes.** Correct output for these is a
  range rather than a point, so there is no flat-interior probe value that is not
  itself an implementation detail.
- **Any renderer other than Chrome and resvg.** Firefox and Safari are unverified.
- **General PDF rendering fidelity.** The offline comparison covers the
  recorded pages and hand-computed samples. See the [raster tests](../../raster-transparency.test.ts)
  and [knockout limits](../../../docs/superpowers/notes/2026-12-18-page-rendering.md#knockout-limits)
  for cases outside the SVG set.
- **Text, shadings, and images** under transparency. Only vector fills and
  strokes appear in these fixtures.

## Mutation checks

A golden that passes on the first run is not evidence. Each construct was broken
in `svgrender.ts` and the generator re-run; a caught mutation shows up as the
fixture failing its probes under both engines. Every mutation was reverted.

| Mutation | Result |
|---|---|
| Pattern origin shifted by 7 (`x="bbox[0] + 7"`) | **caught** — `tiling-pattern` and `tiling-pattern-offset-clip` both went red, in-cell probes reading white |
| `blendCss` maps `Multiply` → `screen` | **caught** — `blend-multiply` went red |
| `clipToStroke` emits the source path with `stroke-width` again (the original bug) | **caught** — `stroke-pattern` skipped: "engines agree with each other but not with PDF semantics", both painting nothing |
| `groupContentBlends` dropped from `needsBuffer` in `pagerender.ts` (reverts the vp8 fix) | **caught** — `isolated-blend-group` alone went red in `test/svg-golden.test.ts`, both the probe and whole-page assertions; the other 13 fixtures stayed green |
| `isolation` removed from the group before `7wg` | **Not caught at the time.** The old `/BBox` clip wrapper isolated the group independently. |
| `pushClip` emits a `<g clip-path>` wrapper again | **caught** — `non-isolated-blend-group` skipped, both engines painting the isolated result, plus `tiling-pattern`, `tiling-pattern-offset-clip` and `stroke-pattern`. Broader than the original bug: leaves keep their own `clip-path`, so the content is clipped twice |
| `clipAttrs` returns nothing, so leaves are unclipped | **caught** — 5 hermetic tests red; `tiling-pattern-offset-clip` and `stroke-pattern` skipped |
| `beginOffscreen` lets a capture inherit the active clip | **caught** — the hermetic pattern-cell test red; `tiling-pattern-offset-clip` and `stroke-pattern` skipped, each cell clipped to a region it lies outside |
| `pushClip` stops chaining onto the enclosing clip | **caught** — `chains nested clipPaths` red in-tree, **and** `nested-clip` skipped: "engines agree with each other but not with PDF semantics". Before `sel` added that fixture this was caught only in-tree — the gap `sel` closed |
| `fill` keeps `transform=CTM` instead of baking `d` to device space (reverts the `cul` fix) | **caught** — `nested-clip` skipped under both engines; the leaf's CTM re-applies to the device-space clip and mirrors it. The other clip goldens stay green because their clips are flip-symmetric, which is why `cul` hid until `nested-clip` |

### Fractional group alpha

The [raster tests](../../raster-transparency.test.ts) cover group opacity
with omitted or false `/I`, inner Multiply and backdrop removal (`bbu`, `9yk`).
The [translucent background check](../../../docs/superpowers/notes/2026-12-18-page-rendering.md#blend-against-a-supplied-background)
is a manual variant. It omits the yellow page fill so the supplied
background reaches the group.
Neither isolation setting of `fractionalAlphaRemovalGroupPdf` has a browser golden.
The [isolated control](../../../README.md#check-group-isolation) gives (191, 255, 64)
in the built-in rasterizer. The mutation below uses the non-isolated case.
At (100, 100) its inner square and outer group each have opacity 0.5.
The backdrop is opaque yellow. The group-only alpha is 0.5, so
`k = α0 / αgn − α0 = 1`. With opaque inner paint the same factor is
zero, even if the group itself is translucent. See the [channel calculation](../../../docs/superpowers/notes/2026-12-18-page-rendering.md#fractional-opacity-and-backdrop-removal).

| Mutation | Result |
|---|---|
| Backdrop seeding loop dropped in `RasterSink.beginOffscreen` (keep the `groupAlpha` allocation) | **caught** — `§11.4.6` red, interior reads `128,255,128` (the isolated answer: with no seed the inner Multiply sees a transparent backdrop and is a no-op) |
| Removal term forced to `k = 0` in `composeGroup` | **Caught** by `9yk`. The centre changes from `191,255,0` to `223,255,0`. The opaque squares in `nonIsolatedBlendGroupPdf` still pass. |
| `groupAlpha` accumulation removed from `Canvas.blend` | **caught** — `§11.4.6` red, interior reads `255,255,0` (the yellow page): `αgn` stays 0, every pixel hits the `agn <= 0` continue and the group contributes nothing |
| `needsBuffer` first conjunct reverted from `isTransparencyGroup` to `isolated` | **caught** — the `absent` and `false` double-darken cases and `§11.4.6` all red, and the `non-isolated-group` golden red under both engines; the `/I true` case stayed green. Broader than predicted: with the blend group no longer buffered it draws inline, so `§11.4.6` catches it too |

### Knockout groups

The [paired SVG checks](../../../docs/superpowers/notes/2026-12-18-page-rendering.md#svg-transparency-checks)
explain why the presence of a group wrapper cannot establish knockout
support. Neither knockout PDF contributes a PNG to the accepted set.

The three rows below are `076` (knockout groups), and are likewise
raster-side: the mutation is in `raster.ts`/`pagerender.ts` and the catch is the
`knockout transparency groups` block in `test/raster-transparency.test.ts`. Only
semi-transparent overlaps discriminate knockout — opaque squares read the
topmost element either way — so the probes use `ca 0.5` elements and the merge
must weight by shape (`f_j`), not shape×`ca`.

| Mutation | Result |
|---|---|
| Per-op reset dropped in `RasterSink.beginKnockoutElement` (elements accumulate into the group buffer) | **caught** — isolated knockout overlap reads `128,64,191` (source-over: blue over red) instead of `128,128,255`; the non-isolated case reads `128,64,128` vs `128,128,128` (`076`) |
| Knockout merge weight collapsed from `E.shape` to `E.groupAlpha` (shape → shape×ca) in `endKnockoutElement` | **caught** — the semi-transparent element no longer fully knocks out; isolated overlap reads `191,159,223`, neither knockout (`128,128,255`) nor source-over (`128,64,191`). This is the shape-vs-opacity split of §11.4.8 (`076`) |
| `knockout` removed from `needsBuffer` in `drawForm` | **caught** — the group draws inline and does not knock out; isolated knockout overlap reads `128,64,191` (`076`) |

### Group isolation at full opacity

`isolated-group` uses opacity 0.5. That alone creates a stacking
context, so removing explicit isolation left its PNG unchanged.
`vp8` added a second case at opacity 1. The outer graphics state at
`Do` requests Normal blending. A cyan path inside the group requests
Multiply over a yellow page. Before the fix both settings of `/I`
produced green. `groupContentBlends` now scans the Form's resources
and nested Forms, allowing the isolated group to start transparent.

| Committed reference | `/I` | Centre (100, 100) | Exterior (20, 20) |
|---|---|---|---|
| [isolated-blend-group](isolated-blend-group.png) | true | Cyan (0, 255, 255) | Yellow |
| [non-isolated-blend-group](non-isolated-blend-group.png) | false | Green (0, 255, 0) | Yellow |

`otk` committed the isolated reference. Reverting the `vp8` buffering
change failed both the probe and whole-page comparison against it.
Removing the isolation declaration in the earlier SVG markup left the
PNG unchanged. The `k01` investigation explains why.

Both builders declare Multiply inside the Form. A separate
[page-resource control](../../../docs/superpowers/notes/2026-12-18-page-rendering.md#move-the-blend-state-to-the-page)
exposes a missed buffer when the Form relies on its caller (`ptj3`).
The table records the accepted PNGs only.

The first explanation offered here was that both engines isolate any `<g>`
unconditionally. That was also wrong, and a direct probe of the two engines
refuted it. Measured, ten markup variants, Chrome 150 and resvg 2.6.2 agreeing
on every row:

| Markup | Result |
|---|---|
| `style="isolation:isolate"` | isolated |
| `isolation="isolate"` *(presentation attribute)* | **not isolated** |
| bare `<g>`, `opacity="1"`, `isolation:auto`, no wrapper | not isolated |
| `opacity="0.999"` | isolated |
| `<g clip-path="…">` with no isolation at all | **isolated** |

The old `isolation="isolate"` presentation attribute had no effect in
either engine. `k01` switched to the CSS property. The SVG writer uses
one `style` attribute when a group also has a blend mode. At the time,
the Form's `/BBox` produced a `<g clip-path>` wrapper that established
its own stacking context.

The [subsequent clip fix](#non-isolated-groups-render-isolated--fixed)
moved path clips onto painted leaves. The earlier mutation cannot
establish whether today's SVG would still render correctly without the
CSS property. To test that change, [render both variants afresh](#verify-current-output)
and compare the centre and exterior samples.

In-tree, `test/raster-transparency.test.ts` covers the compositing (including a
non-isolated case proving the fixture discriminates) and
`test/svg-transparency.test.ts` asserts the CSS property is emitted at
`opacity="1"`. The two suites exercise different parts of the rendering path.
