# HTML stylesheet font faces

> **Current behaviour (f2jz.1).** A synchronous resolver supplies external font bytes. An explicit family resolver bypasses stylesheet lookup.
> [README](../../../README.md#use-stylesheet-fonts-in-html-import) · [Verification](../notes/2026-12-12-html-print-fidelity.md)
> [Compare a missing URL with a rejected weight range](../notes/2026-12-12-html-print-fidelity.md#check-font-fallback) before diagnosing line breaks.
> The [two-page CFF check](../notes/2026-12-12-html-print-fidelity.md#compare-a-stylesheet-face-across-pages) compares stylesheet and direct font selection.

Resolve active stylesheet `@font-face` rules through the existing HTML text pipeline. Match the declared CSS family, weight and slant before layout so measuring and painting use the same embedded font.

Decode embedded data URIs with the font importer. Pass other `url()` strings to the optional synchronous `resolveFont(src)` callback. This is the same API for in-memory and file imports. Caller-resolved URLs work with custom asset stores and preserve the caller's control over access. Automatic file resolution would add implicit filesystem reads on the file helper's behalf.

Try a face's sources in declaration order. Ignore unusable sources and continue to the remaining faces or the existing family fallback. Preserve resource-limit and caller failures. Match static face descriptors and the existing print media subset. Record unsupported font face descriptors through the HTML report.

Verify font choice and the rendered glyph after saving and reopening, including a document with multiple weights and slants of one CSS family.
