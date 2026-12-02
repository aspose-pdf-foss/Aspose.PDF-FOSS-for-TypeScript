# Historic PDF/X output editions

Expose `'1a:2001'` and `'3:2002'` in the existing validation and conversion APIs. Keep the existing level selectors and their output defaults.

1. Exercise historic identification, PDF 1.3, legacy restrictions and the X-4p path with focused validation tests. Centralize the mapping from target to edition and family.
2. Convert representative documents with the two explicit selectors. Verify ordinary save/reopen, identification, version, output intent, required metadata and conversion reports for both editions.
3. Run independent, edition-specific preflight on the saved bytes, record reproducible evidence, and exercise a negative control. Document only the editions with passing evidence.
4. Run typecheck and the full suite, merge, close the issue and sync.
