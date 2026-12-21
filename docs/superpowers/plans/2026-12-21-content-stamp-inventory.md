# Content stamp inventory implementation plan (r9r0.4)

The implementation sequence below predates `r9r0.5`.
[`stampedit.ts`](../../../src/stampedit.ts) now owns removal for both formats.
See the [mixed-format checks](../notes/2026-12-19-interactive-actions-and-stamps.md#content-stamps).

Exercise the public API on reopened, mixed-format pages. Combine actual
TypeScript placements with C++-format marked blocks built from the pinned
writer and editor layouts. Cover hidden and repeated placements, tagged
content, nested unrelated scopes, split strings, inline images and invalid
properties.

Reuse the content tokenizer and its operator offsets. Track duplicate
dictionary keys during inspection. Verify raw image sample lengths against
the terminating EI when an explicit length is absent. Read runs of page
streams with cumulative byte and token accounting. Keep stamp identity
writing and removal in `contentstamps.ts` and inventory in
`stampinventory.ts`.

Compare saved bytes, page content and tag text around inspection. Check
the existing stamp, content, image, placement, resource-limit and README
tests. Run the full TypeScript and Vitest gates on main.
