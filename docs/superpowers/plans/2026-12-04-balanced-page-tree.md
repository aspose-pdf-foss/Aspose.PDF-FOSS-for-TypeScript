# Balanced page tree implementation

> `y8zk.5` reached main at `2cf535de`. See [balanced output checks](../notes/2026-12-19-page-layout-and-output.md#balanced-page-trees)
> for tree invariants, save modes and reader measurements.

1. Implement a private output object map for the serializer in `src/balancedpagetree.ts`. Test a flat tree larger than two levels, mixed inheritance, page references, counts, parent links, and source isolation after reopening. Handle or explicitly refuse ambiguous damaged trees before saving.
2. Wire `balancePageTree` through standalone save paths and document the incompatible incremental and sealed-signature cases. Verify classic, compressed, linearized, asynchronous and file output against reopened files.
3. Compare a flat tree and several candidate branching factors on large synthetic pages and real document content. Record output bytes, reader and measurement method, random access results, and the rationale for the chosen factor.
4. Update README, changelog and module inventory. Review the change, run typecheck and all tests on main, push the commit, and close and sync `y8zk.5`.
