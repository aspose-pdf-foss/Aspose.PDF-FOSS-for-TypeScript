# Place worksheet fields on paginated PDF pages

> Completed in `ca8694a5` (`bd9s.1`). The [field checks](../notes/2026-12-16-interactive-worksheet-forms.md#field-placement-and-ownership)
> cover the widget, page, appearance and collision assertions below.
> The [calculation plan](2026-12-04-live-worksheet-formulas.md) builds on these field identities.

1. Extend the worksheet layout to identify numeric and formula cells, preserve their display values and omit the static text underneath each widget. Test hidden tracks, merges and caches.
2. Create text fields on the correct page using the worksheet band, margins and scale. Preserve form-tree and page references, initial appearances and read-only flags. Keep the existing private draft and append workflow.
3. Allocate deterministic field names across sheets, repeated imports and existing destination form fields. Test via the public import API after saving and reopening.
4. Update the public documentation and changelog, review the feature, run both quality gates on main, push and close the issue.
