# Review import implementation plan (r9r0.2)

Drive the public methods from `test/annotreview.test.ts`. Merge independently
saved copies of a common baseline, reverse the incoming annotation order
and compare the reopened page content, rendering and relationships against
the originals. Cover mismatched links, omitted authors, resource sharing,
direct streams and rollback when the second source exceeds its limits.

Reuse preview selection and the existing PDF markup subtype set.
Keep resource copying in `src/annotresources.ts`. Stage new objects in
`src/annotreview.ts` before replacing destination annotation arrays. Bind
the public methods in `src/document.ts` and export the report and update
types in `src/index.ts`.

Verify bulk selection across pages, repeated page numbers, shared
dictionaries and form widgets. Run the annotation and README checks, the
source inventory, TypeScript and the full suite on the merged revision.
