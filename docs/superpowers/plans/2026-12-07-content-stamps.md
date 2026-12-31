# Content stamp implementation (n4mi.3)

> [Remove a numeric draft ID](../notes/2026-12-19-interactive-actions-and-stamps.md#check-a-review-menu-after-stamp-removal)
> while keeping the string ID and the links referenced by a field trigger.

> `n4mi.3` shipped in `af1c5cd1`. See [content stamp checks](../notes/2026-12-19-interactive-actions-and-stamps.md#content-stamps) for paint order, tagged removal and pixel comparisons.

1. Exercise text, image and page placements through public APIs. Save, reopen, remove one stamp, then compare the reopened page with a separately authored control.
2. Record identity on dedicated placement streams. Implement page-local enumeration and removal, including marked-content ownership. Keep anonymous draws on their existing paths.
3. Document the API, verify the focused regressions, and run the repository quality gates on main.
