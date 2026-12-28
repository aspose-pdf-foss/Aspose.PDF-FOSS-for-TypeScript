# Historic PDF/X output editions

> [Repeat the embedded profile check](../notes/2026-12-18-standards-and-document-properties.md#isolate-registry-metadata-and-profile-decoding)
> with identical ICC bytes and an indirect Flate name (`hlv6`).

> `34f` · [Compare the X-3 family and 2002 selectors](../../../test/fixtures/pdfx/PROVENANCE.md#change-one-declaration-at-a-time)
> with 2002 Info and a 2003 XMP declaration. Check warnings as well as errors.

> `ww8` · [Check the X-1a declaration](../../../test/fixtures/pdfx/PROVENANCE.md#check-the-x-1a-declaration).
> Ghostscript's single key passes `'1a'`. The `'1a:2001'` target requires separate version and conformance entries.

> `zud` · [Choose an output condition](../../../README.md#choose-a-pdfx-output-condition).
> The [profile-free X-3 fixtures](../../../test/fixtures/pdfx/PROVENANCE.md#check-the-output-condition)
> test the space in `CGATS TR 001`. [Compare both selectors](../notes/2026-12-18-standards-and-document-properties.md#compare-x-3-selectors-on-the-same-inputs)
> on the original files before conversion.
> The [comparison with Qoppa and callas](../../../test/fixtures/pdfx/HISTORIC-OUTPUT.md#profile-free-x-3-inputs)
> (`dstx`) covers the unconverted pair. The edition-specific checks below
> use saved output with embedded profiles.

Expose `'1a:2001'` and `'3:2002'` in the existing validation and conversion APIs. Keep the existing level selectors and their output defaults.

1. Exercise historic identification, PDF 1.3, legacy restrictions and the X-4p path with focused validation tests. Centralize the mapping from target to edition and family.
2. Convert representative documents with the two explicit selectors. Verify ordinary save/reopen, identification, version, output intent, required metadata and conversion reports for both editions.
3. Run independent, edition-specific preflight on the saved bytes, record reproducible evidence, and exercise a negative control. Document only the editions with passing evidence.
4. Run typecheck and the full suite, merge, close the issue and sync.
