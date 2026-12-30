# HTML stylesheet font faces implementation plan

> **Current behaviour (f2jz.1).** A synchronous resolver supplies external font bytes. An explicit family resolver bypasses stylesheet lookup.
> [README](../../../README.md#use-stylesheet-fonts-in-html-import) · [Verification](../notes/2026-12-12-html-print-fidelity.md)
> [Compare a missing URL with a rejected weight range](../notes/2026-12-12-html-print-fidelity.md#check-font-fallback) before diagnosing line breaks.

[Design](../specs/2026-12-08-html-stylesheet-font-faces-design.md)

1. Add parser and cascade tests for active `@font-face` rules, source lists, default descriptors and unsupported values. Implement the parser over existing CSS tokens.
2. Select faces by computed weight and slant before measuring text. Reuse font matching, embedding and load limits. Resolve ordered sources lazily and scope cached results to the import.
3. Wire the HTML options through the shared import entry points. Test a distinguishing glyph after reopen, callback ordering, per-import scope, fallback and file helper behavior. Document supported descriptors and run both main-branch quality gates.
