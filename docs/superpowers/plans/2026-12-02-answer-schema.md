# AcroForm answer schema implementation plan

Implement [the approved design](../specs/2026-12-02-answer-schema-design.md)
under Beads issue `iq3v.2`.

1. In `test/answer-schema.test.ts`, compile the exported object with Ajv's
   Draft 2020-12 validator and compare representative answers against real
   field setters. Cover inherited required/read-only flags, scalar and array
   choices, absent and empty option lists, radio states, duplicate names,
   literal property names and a PDF without fields.
2. Share accepted choice values and radio state mappings with the field
   setters. Implement a typed `AnswerSchema` and the document method.
3. Update README examples and API rows, the module inventory and changelog.
   Run focused schema and form tests, then typecheck and the full repository
   test suite on main before closing and syncing the issue.
