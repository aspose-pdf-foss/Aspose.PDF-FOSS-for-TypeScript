# Local navigation audit implementation plan

Implement the [dedicated navigation audit](../specs/2026-11-30-navigation-audit-design.md) for Beads `wfgf.4` in TypeScript using the repository's existing validation and cooperative-operation APIs.

1. Add saved-document regression cases in `test/navigation-audit.test.ts`. Exercise broken and valid names, dead and detached page references, all supported view modes, external actions with local successors, action cycles and shared successors. Assert stable rule IDs and source paths.
2. Implement the read-only traversal in `src/navigationaudit.ts`. Use the existing name lookup precedence, raw PDF objects, active-path cycle detection and document load limits. Walk named destination definitions as well as their uses.
3. Add the two methods in `src/document.ts` and an optional source path to `ValidationIssue` in `src/validation.ts`. Verify matching sync and async results, cancellation, existing page-tree validation behavior and source immutability.
4. Document the rule IDs and path notation in README, update the changelog and module inventory, and run both repository quality gates on main before closing the issue.
