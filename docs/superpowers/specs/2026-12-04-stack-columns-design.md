# Stack simple columns on one page

> `y8zk.3` reached main at `e8bcb42e`. See [column checks](../notes/2026-12-19-page-layout-and-output.md#column-stacking)
> for reading order, highlights and mixed layouts.

Offer a page-level preview and an explicit apply operation for clean two- and three-column text pages. Keep the first column in place, then place the remaining columns below it in left-to-right order, retaining the original lines and their spacing. Both the extracted text and the visible page should read down the first column before continuing into the next.

Move each supported highlight with the lines it marks. Recheck the live page on apply. Skip the entire edit if the column boundaries are ambiguous, if text or highlights would leave the body, or if page content or navigation cannot be preserved. The chosen design keeps line breaks intact. Full-width rewrapping would require new line breaks and different rules for highlights spanning them.
