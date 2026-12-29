# Balanced page trees on save

> `y8zk.5` reached main at `2cf535de`. See [balanced output checks](../notes/2026-12-19-page-layout-and-output.md#balanced-page-trees)
> for tree invariants, save modes and reader measurements.

On a reopened signed PDF the default save can be incremental. Enabling
balancing does not silently select a full rewrite. Compare [the three
save choices](../notes/2026-12-19-historical-adobe-signatures.md#compare-a-rotation-with-a-rewrite)
for a page rotation.

`Save({ balancePageTree: true })` writes a bounded page tree in a standalone PDF. The option belongs to the output, so another save of the same live document can keep the original layout. Use the same option through the other full-save entry points. Preserve the order and identity of pages, effective page attributes, parent references, and subtree counts. Rebuilding the tree requires a full write and cannot be applied to sealed signature bytes.

A boolean lets the writer choose its maximum children per node. A numeric option would expose a tuning decision to callers. Select the internal limit by measuring file size and page lookup on synthetic and representative inputs. Keep automatic balancing off.
