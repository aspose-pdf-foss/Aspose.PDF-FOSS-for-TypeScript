# Page MediaBox / CropBox setters

**Issue:** aspose-pdf-foss-for-ts-31b
**Date:** 2026-06-11
**Status:** Implemented. [Set the page boundaries](../../../README.md#set-the-page-boundaries)
shows how to edit an existing page.

## Reading page boundaries

`MediaBox` and `CropBox` look first on the page and then up the
`/Parent` chain. The walk guards against cycles. The default media
rectangle is `[0, 0, 612, 792]`. Without a local or inherited crop,
`CropBox` follows `MediaBox`. An inherited crop continues to apply
after a local media change. `Rect` exposes the effective crop in
unrotated coordinates. Assign a whole array to a writable property
to change it. Editing an array returned by a getter has no effect.

The walk stops at the nearest dictionary with the key. If that entry
resolves to null, the getter currently uses the fallback even when a
valid rectangle exists higher in the tree. [Compare null and absent
entries](../notes/2026-12-19-page-layout-and-output.md#null-page-boundaries)
before changing inheritance or page copying (`lj73`).

[The print boxes](2026-06-11-bleed-trim-art-box-design.md) read only
their own page's entries and fall back to the effective crop. None of
these setters scales content, moves annotations or removes hidden data.
On a [rotated page](../notes/2026-12-19-page-layout-and-output.md#overrides-on-a-rotated-page)
check the unrotated crop and the displayed dimensions separately after
both full and incremental saves.
For [bounded text, fax rows and stencil edits](../notes/2026-12-19-page-layout-and-output.md#check-what-a-crop-changes),
retain the original glyph advances, image width and page origin.

## Design

In `src/page.ts`, next to the existing `Rotate` setter:

```ts
set MediaBox(box: number[]) {
  this.Dict.set('MediaBox', checkBox('MediaBox', box));
  this.doc.markModified();
}

set CropBox(box: number[]) {
  this.Dict.set('CropBox', checkBox('CropBox', box));
  this.doc.markModified();
}
```

A small private helper validates and copies:

- The value must be an array of **exactly 4 finite numbers**
  (`Number.isFinite` on each element); otherwise throw
  `TypeError("<key> must be [llx, lly, urx, ury] (4 finite numbers)")`.
- On success it returns a **copy** (`[...box]`) so later mutation of the
  caller's array cannot silently alter the live dict.

Writing into the page's own dict naturally overrides inheritance — the
existing `inherited()` walk finds the own key first. Sibling pages that
inherit the same ancestor value are unaffected.

No type changes: the getters already return `number[]`, so the
getter/setter pair stays type-compatible.

## Error handling

- A wrong length or invalid entry raises `TypeError` before mutation.
  A [sparse array](../notes/2026-12-19-composition-and-navigation.md#print-boundary-checks)
  can bypass this check (`5q9q`). The five page boxes share this validator.
- No normalization or reordering of coordinates: stored as given.

## Testing

Run [the page tests](../../../test/page.test.ts). For a two-page
save and reopen check with an inherited crop, see the
[verification notes](../notes/2026-12-19-page-layout-and-output.md#page-boundaries).

1. Set `MediaBox` / `CropBox` → corresponding getter reflects the new value.
2. On a page that **inherits** the box from its `/Pages` ancestor: setting
   overrides for that page only; a sibling page still reads the inherited
   value.
3. The new value survives `Save` + reopen.
4. Throws `TypeError` on: wrong length, non-number entries, non-finite
   numbers (`NaN`, `Infinity`), and non-array input.
5. Setting `CropBox` does not affect `MediaBox` and vice versa
   (independent keys; `CropBox` getter fallback only applies when the key
   is absent).
6. The stored array is a copy: mutating the caller's array after the set
   does not change what the getter returns.
