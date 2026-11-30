# Selected-page navigation implementation plan

Implement the [approved destination policy](../specs/2026-11-30-selected-page-navigation-design.md) for Beads `wfgf.1`. Use TypeScript, the existing PDF object model and Vitest, with zero runtime dependencies. Track implementation status in Beads.

## Remap links by occurrence

Extend `test/extract-pages.test.ts` using the existing three-page fixture. Put a FitH GoTo on pages 2 and 3 targeting page 2, extract `[2, 3, 2]`, save and reopen. Assert target pages `[1, 1, 3]` and the original FitH top coordinate. Add a forward direct destination, an omitted target and an external URI. Assert the URI, annotation geometry and source targets after extraction. Exercise `preserveStructure: false`.

Run the focused test and observe the missing targets. In `src/document.ts`, reserve the selected output leaves before copying annotations. Use the current output leaf for an explicit self-link and the first selected occurrence for other targets. In `src/extractor.ts`, apply this mapping at the annotation-copy boundary, where the source annotation and its copy are both identifiable. Keep destination references out of the generic resource-copy traversal. Reopen the result and check that every reachable local target is an output leaf.

## Preserve names and bookmarks

Exercise legacy catalog destinations and name-tree destinations, including an unreferenced name, a named link on a repeated page, and an omitted target. Include differently encoded keys that decode to the same text. Confirm name lookup preserves the original byte key and lookup semantics after reopen. Filter destinations while copying the catalog, using `nameTreeEntries` and `flatNameNode` from `src/nametree.ts`.

Use the existing outline traversal and writer in `src/outline.ts` to rebuild the selected hierarchy. Filter children before deciding whether to keep a heading. Cover a removed leaf, an omitted parent with a surviving child, a named bookmark, an explicit GoTo bookmark and a closed, styled branch. Check the destination, title, order, styling and expanded state after reopen. Keep source object references out of the rebuilt tree.

## Verify and ship

Run `npm test -- test/extract-pages.test.ts test/outline-actions.test.ts test/named-destinations.test.ts`. Update the extraction API row in `README.md` and the unreleased changelog. Run `npm run typecheck` and the full `npm test` suite. Integrate the verified change, confirm both gates on main, then close and sync the issue.
