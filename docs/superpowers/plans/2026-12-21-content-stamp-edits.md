# Content stamp edits implementation plan (r9r0.5)

Exercise both formats through page methods on saved PDFs. Compare rendered
pixels to fresh placements after two moves and a hide, save, reopen and
show sequence. Include repeated IDs, shared page content, mixed formats,
legacy transforms, split operators and tagged placements.

Expose token start offsets internally. Have the inventory supply the
same parsed operators and byte offsets to the editor. Stage wrapper edits
and block splices in `stampedit.ts`. Preserve origin, translation, hidden
state and structure identity during stream rewrites. Keep validation ahead
of allocations and page edits.

Check isolation by comparing unaffected stream references, bytes and
structure items. Run the existing placement, inventory, content, limit
and README tests. Verify the source inventory and both quality gates on
the merged main revision.
