# XFA page-master merge implementation plan

> [Inspect the reopened answer paths and bound
> widgets](../../../README.md#merge-compatible-xfa-forms) before comparing page geometry and
> repeated header values.

> `qgqh.7` · [XFA compatibility and layout](../../../README.md#merge-compatible-xfa-forms)
> · [Current verification checks](../notes/2026-12-19-whole-document-merge.md#xfa-bindings-and-page-masters)

1. Extend the packet composition in `src/xfamerge.ts` so eligible source masters are declared on the merged root. Direct each source body to its own page area at a fresh page boundary, preserving meaningful breaks, target identity, namespaces and data bindings.
2. Verify layout and field identity across the public merge, including hybrid widgets. Check the source and merged page plans and reject ambiguous or lossy configurations before returning a document.
3. Exercise different page dimensions, positioned and flowed content, master-bound fields, repeated names and conflicts in save-and-reopen tests. Update the published compatibility rules. Run typecheck and the complete test suite on main.
