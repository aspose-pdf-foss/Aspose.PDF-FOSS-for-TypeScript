# Layer removal and membership cleanup

Issue `10p` shipped in `fdd4de9c`. Start with [removing one layer](../../../README.md#remove-a-layer-and-its-content).
The example reopens with only `Final` in the layer list and one path even
when the path reader includes hidden content. For a visibility-only
change, keep the layer and set `Visible` instead.

## Run locally

```sh
npm test -- test/ocg.test.ts test/actions.test.ts test/outline-actions.test.ts
```

## Inspect a shared membership dictionary

The [pruning fixture](../../../test/helpers/build-ocmd-prune-pdf.ts)
has two optional-content groups, A and B. Page properties `P1` and
`P2` point to indirect optional-content membership dictionaries.
Remove A, inspect the live dictionaries, then save and reopen.

| Page property | Starting membership | Expected result |
|---|---|---|
| `P1` | `/OCGs [A B]` and `/VE [/And A B]` | Keep the mapping and dictionary. The member list and expression each reference only B. |
| `P2` | `/VE [/Not A]` | Drop the empty expression, the now-empty dictionary and its mapping. The old dictionary reference resolves to null before saving. |

The [round-trip tests](../../../test/ocg.test.ts) reacquire B after
opening the result. Compare surviving references with the reopened
layer's reference because the writer can renumber objects. Count both
the members and expression leaves. A visible page alone cannot tell
whether a stale reference has been left in the resource dictionary.

## Membership and visibility

[Layer removal](../../../src/ocg.ts) tests membership in either `/OCGs`
or a nested `/VE`, regardless of current visibility. It removes matching
marked sections and annotations before pruning the membership dictionaries.
The cleanup walks indirect dictionaries referenced from page
`/Resources /Properties`. It removes empty subexpressions, keys left
without members and mappings pointing straight to the deleted group.
An unrelated dictionary that was already empty is left alone.

Visibility evaluation has a different rule. `LayerConfig.ResolveVisibility`
uses `/VE` when present and falls back to the `/P` policy over `/OCGs`
when absent. The public API can create layers and read existing expressions.
It has no builder for new membership expressions.

For a Form or image XObject, check its own binding and remaining
invocations. A direct binding to the deleted layer removes the object.
A matching membership-dictionary binding clears its `/OC`. Surviving
draws can still use the resource. Check [viewer actions](2026-12-19-interactive-actions-and-stamps.md#viewer-commands-and-visibility)
separately for retained operands and successor actions.
