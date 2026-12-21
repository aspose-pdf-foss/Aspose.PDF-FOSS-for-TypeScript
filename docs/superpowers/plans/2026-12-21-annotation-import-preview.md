# Annotation import preview implementation plan (r9r0.1)

Start with public API tests in `test/annotimport.test.ts`. Build two
independent reviews from the same blank PDF, then exercise identity and
explicit page maps, conflicting names and exact filters. Check the original
annotation indices after malformed entries and repeated references.

Keep page selection, per-page candidate discovery and destination name
reservation in `src/annotimport.ts`. Reuse annotation dictionary validation
and PDF text decoding. Add the destination method in `src/document.ts` and
export only its public input and result types from `src/index.ts`.

Verify isolation by comparing saved bytes before and after preview and
checking that neither page dictionary is asked for contents or resources.
Check the README example and export inventory, then run TypeScript and the
full Vitest suite on the merged revision.
