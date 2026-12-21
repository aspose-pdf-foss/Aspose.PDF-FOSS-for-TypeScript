# Copy review graphs and apply bulk edits (r9r0.2)

`Document.ImportAnnotations` recomputes the read-only preview. It returns
the imported items, skips and omitted links, all identified by the original
source, page and annotation slot. The destination keeps its existing pages,
content streams, resources and fields. Coordinates remain in page space.

Use separate identity scopes for relationships and resources. Relationships
belong to one source page, so two reviews of the same original cannot
cross-link even when object numbers and names match. Validate popup ownership
before allocating. Allocate all selected annotations on a source page before
connecting either direction of a popup or resolving a reply or group.
Report incompatible or unavailable targets, omit invalid links and skip
orphan popup windows. Navigation and actions are outside review import.

Resources can be shared across pages in one source document. Preserve
indirect sharing, detach stream and string bytes and reserve references
before descending into cycles. Block back references into pages, content
streams and other annotations. Publish new annotation arrays only after
the full batch succeeds.

`Document.UpdateAnnotations` uses exact author and subtype filters and a
one-based page selection. Collect matching markup dictionaries before
writing metadata or visibility and print flags. Reject ambiguous edits to
dictionaries also present on unselected pages. Leave appearance streams,
form widgets and popup windows alone.
