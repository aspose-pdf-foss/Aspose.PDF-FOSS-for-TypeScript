# Image placement edits implementation plan

> `8v1q.1` binds each measured occurrence to its own edit methods.
> See the [page reorder check](../notes/2026-12-17-image-placement-and-raster-tools.md#reorder-before-selecting-a-draw).

**Goal** — Implement the approved placement methods for Beads `8v1q.1`.

**Architecture** — Bind a draw to the content walk and edit through
`EditableContent`. Stage new resources in the same scope as the draw.

**Tech stack** — TypeScript, Node.js 22+, ESM with NodeNext, Vitest.

**Spec** — [Edit one image placement](../specs/2026-12-14-image-placement-edits-design.md).

## Global constraints

Use the executing-plans skill inline. Track status in Beads. Keep zero
runtime dependencies, the current DPI report and page-wide resource APIs.

## Review focus

Repeated Form calls need distinct addresses. Shared content arrays need
private writes. Inherited resources must resolve after a copy. Identical
operators can shift under an old handle. Failed replacements must publish
neither an image nor a mask.

## Implement and verify the two operations together

1. Extend `test/helpers/build-image-placement-pdf.ts` with two pages sharing
   an indirect contents array, repeated draws and inline images. In
   `test/image-placement-edit.test.ts` exercise direct and nested draws with
   inherited and local resources. Compare rendered pixels after reopening.

   ```ts
   const [first, second] = page.GetImagePlacements()
   second.Hide()
   expect(() => first.Hide()).toThrow(RangeError)
   expect(page.GetImagePlacements()).toHaveLength(1)
   ```

2. Run `npm test -- test/image-placement-edit.test.ts`. Confirm missing
   methods. Cover invalid bytes, stale resources, alpha and rejected Forms.
3. Use `src/text.ts` and `src/imageplacement.ts` to capture stream identity,
   bytes, and Form invocations. In `src/image.ts`, `src/page.ts` and
   `src/index.ts`, expose `EditableImagePlacement extends ImagePlacement`
   with `Hide(): void` and `Replace(data: Uint8Array, options?: ReplaceImageOptions): void`.
4. Extend `src/formedit.ts` and `src/editcontent.ts` so a selected Form
   edit can register an image in its effective scope before publication.
   Use byte splices for both top-level and nested edits.
5. Update README examples and export counts, CLAUDE module notes and
   CHANGELOG. Run the new tests alongside DPI, image editing, path editing
   and README tests. Commit the feature, merge to main, then run
   `npm run typecheck` and `npm test`. Require both to pass before closing.
