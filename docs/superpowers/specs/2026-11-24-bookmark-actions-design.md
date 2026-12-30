# Bookmark actions through outline editing

See [the native bookmark tree](2026-06-15-outlines-bookmarks-design.md) (`5oh`) for page references, named destinations and replacement semantics.

> `eti2` distinguishes actions preserved during PDF editing from those that
> [XML and HTML can represent](../notes/2026-12-18-bookmark-interchange.md).

Add `Action?: PdfAction` to `OutlineItem`. Keep the existing `Dest` projection of a local GoTo, including the name of a named destination. Author a bookmark with either an action or a destination.

An outline read and written to the same document should retain the original /A object when its target is untouched. The typed projection cannot represent producer keys, action chains, all field specifications, or an unknown action. Reusing the original object also keeps its destinations shared with links and catalog actions during page resizing.

Detect intentional edits to either target projection, including edits inside a view. Validate and prepare the chosen target for each item before removing the existing tree. Preserve opaque actions through ordinary item edits and object spread. Raw PDF references belong to their document.

## Verification for 4qhc.2

[Rename both kinds of local bookmark](../notes/2026-12-19-composition-and-navigation.md#rename-a-bookmark-after-resizing). A stale direct destination can restore the old rectangle.

The [public example](../../../README.md#preserve-bookmark-actions)
uses object spread to retain the original action metadata. An unknown
action can have no typed `Action` value. JSON cannot carry the raw
reference. A title change must retain its producer-specific keys and
`/Next`. Author a fresh target when moving to another document.

[Check action preservation across a resize](../notes/2026-12-19-composition-and-navigation.md#follow-a-link-across-a-resize).
