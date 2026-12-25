# OCMD `/VE` interpretation (3sn) — Design

**Status:** Implemented. [Check a visibility expression](../../../README.md#check-a-visibility-expression)
demonstrates the public API on an imported annotation.

## Visibility resolution

[LayerConfig.ResolveVisibility](../../../src/ocg.ts) accepts
`oc: PdfObject | undefined` and returns a boolean. Pass the original
`/OC` value to preserve indirect reference identity.

- A missing or non-dictionary value resolves as visible.
- A group reference uses `/ON` first, then `/OFF`, then `BaseState`.
  Only an explicit `/OFF` base state defaults to hidden. A direct
  group dictionary has no reference to match and uses the base state.
- For `/Type /OCMD`, a present `/VE` takes priority. Only when
  `/VE` is absent does the configuration evaluate `/P` over `/OCGs`.

### Expressions

The first array entry is the operator. Operands can be group
references or nested expressions, including indirect arrays. `/And`
requires every operand, `/Or` requires at least one, and `/Not`
negates a single operand. Both multi-operand operators short-circuit.

For `[/And A [/Not B]]`, A must be on and B must be off. With
`/VE [/Not A]` and `/P /AnyOn /OCGs [A]`, switching A on makes
the membership invisible because the expression governs.

A missing operator, unknown operator, wrong arity for `/Not`, or
cycle evaluates to true at the affected node. An enclosing `/Not` can
negate this result. An operator with no operands follows the array
test, so `[/And]` is true and `[/Or]` is false. Depth starts at one
and is bounded by `maxNestingDepth`. Each traversal tracks arrays on
the active path so sibling branches can reuse a subexpression.

### Policy fallback

Only references in a resolved `/OCGs` array participate. A missing
array or empty array supplies no members. The current reader also
treats a lone group reference as empty (`h21v`). [Compare the two
single-member forms](../notes/2026-12-19-layer-removal.md#evaluate-an-imported-expression)
with the group on. An unknown or missing policy defaults to `AnyOn`.

| Policy | A on, B off | Both on | Both off | No members |
|---|---|---|---|---|
| `AnyOn` | true | true | false | false |
| `AllOn` | false | true | false | true |
| `AnyOff` | true | false | true | false |
| `AllOff` | false | false | true | true |

## Removal and cleanup

`RemoveLayer` tests references, independent of the current boolean
result. `refMatchesLayer` accepts a direct match, a single `/OCGs`
reference, an array member or a leaf in a nested `/VE`. It checks both
keys even when the policy would be ignored for visibility. Evaluation
can short-circuit before reaching the target, so it cannot substitute
for this membership check.

Remove matching marked content and annotations before pruning. Clear
a matching membership binding on an XObject. For indirect membership
dictionaries referenced by page properties, `10p` also removes deleted
members and drops empty subexpressions, keys and dictionaries. `lzf`
removes properties pointing straight to the deleted group. A surviving
dictionary does not restore content already removed.

For `[/Or [/Not A] B]`, deleting A empties the inner expression.
The result is `[/Or B]`. When both membership keys disappear, cleanup
removes every page property pointing to the emptied dictionary.
[Direct dictionary values and Form properties](../notes/2026-12-19-layer-removal.md#check-properties-outside-the-page-cleanup)
can retain null operands after a full rewrite (`okk9`).

## Verification

Run the [layer checks](../notes/2026-12-19-layer-removal.md#evaluate-an-imported-expression)
for nested operands, precedence and a reference found only through
`/VE`. [Depth and cycle tests](../../../test/limits-graphs.test.ts)
exercise extraction, rendering and removal. The public API evaluates
existing expressions and provides no membership-expression builder.
