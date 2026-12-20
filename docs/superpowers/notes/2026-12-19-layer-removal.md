# Layer removal and membership cleanup

Issues `10p` and `lzf` cover membership dictionaries and direct layer
references. Start with [removing one layer](../../../README.md#remove-a-layer-and-its-content).
The example reopens with only `Final` in the layer list and one path even
when the path reader includes hidden content. For a visibility-only
change, keep the layer and set `Visible` instead.

## Run locally

```sh
npm test -- test/ocg.test.ts test/limits-graphs.test.ts test/actions.test.ts test/outline-actions.test.ts
```

## Check a direct layer reference

Issue `lzf` shipped in `b66f8736`. In [the two-layer fixture](../../../test/helpers/build-ocg-pdf.ts)
the page's `/Resources /Properties` maps `/MC0` straight to Layer A and
`/MC1` straight to Layer B. Neither value needs an `/OCMD`.

1. Save Layer B's reference and pass its handle to `RemoveLayer`.
2. Before saving, check that `/MC1` is absent, `/MC0` remains and the
   old B reference resolves to null. Removing the `/OC /MC1 BDC` block
   alone would leave a dangling resource.
3. Save and reopen. Check that `/MC1` is still absent and `/MC0` resolves
   to Layer A. A stale object number might now resolve to an unrelated
   object, so checking only for a non-null result misses the defect.

The [regression cases](../../../test/ocg.test.ts) remove B here and
remove A in the following membership test.

## Inspect a shared membership dictionary

Issue `10p` shipped in `fdd4de9c`. The [pruning fixture](../../../test/helpers/build-ocmd-prune-pdf.ts)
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

## Evaluate an imported expression

Pass [`buildOcmdVePdf()`](../../../test/helpers/build-ocmd-ve-pdf.ts)
to [`checkMembership`](../../../README.md#check-a-visibility-expression)
for `3sn`. The first annotation, Form and `/MC0` all refer to a single
`/OCMD`. It has `/VE [/And A [/Not B]]` and no `/OCGs` key.

| A | B | Expression |
|---|---|---|
| On | Off | True |
| On | On | False |
| Off | Either | False |

With B on, [remove A](../../../README.md#remove-a-layer-and-its-content)
on a copy. The false visibility result still leaves a reference to A.
Check the marked block, annotation and Form binding independently.
For precedence, use `/VE [/Not A]` together with `/P /AnyOn` and
`/OCGs [A]`. When A is on the expression returns false. Removing
`/VE` makes the policy return true.

[Layer tests](../../../test/ocg.test.ts) check both decisions.
[Graph limits](../../../test/limits-graphs.test.ts) cover cycles and
deep expressions during extraction, rendering and removal.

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
