# Scan inspection implementation plan

> Completed in `e2506c40` for `q13b.1`. See the [current scan settings](../../../README.md#inspect-scanned-pages)
> and [regression checks](../notes/2026-12-16-scan-workflows.md#inspection)
> for the shared behavior used by blank splitting and margin crops.

Implement the [scan inspection design](../specs/2026-11-30-inspect-scans-design.md) as one read-only TypeScript API. Use the existing renderer, document limits, and Node built-ins.

1. In `test/inspect-scans.test.ts`, exercise the public method with the existing multi-page content-stream fixture. Cover the near-white cutoff, hidden text, visible annotations, rotated and offset crops at different resolutions, empty input, forced candidate hash collisions and canvas limits. Verify that saving before and after inspection yields identical bytes.
2. In `src/scaninspect.ts`, compute bounds and blank candidates from rendered RGB, then compare same-size hash matches byte for byte. Keep a single representative page number per distinct raster in each hash bucket. Reuse the inverse device transform from `src/comparerendering.ts`.
3. Add the method to `src/document.ts`, export the public types in `src/index.ts`, and document the defaults, result and limits in the README, changelog and source inventory.
4. Run the scan, rendering comparison and README export tests, typecheck and run the full test suite before closing the Beads issue.
