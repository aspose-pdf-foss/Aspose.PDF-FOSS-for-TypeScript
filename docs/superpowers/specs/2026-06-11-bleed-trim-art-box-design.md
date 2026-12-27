# Page BleedBox / TrimBox / ArtBox getters + setters

**Issue:** aspose-pdf-foss-for-ts-cjc
**Date:** 2026-06-11
**Status:** Implemented in `2a2026d7` and `26b4b058`. See the
[print boundary example](../../../README.md#set-print-boundaries) and
[saved-file checks](../notes/2026-12-19-composition-and-navigation.md#print-boundary-checks).

## Goal

`BleedBox`, `TrimBox` and `ArtBox` extend the
[media and crop setters](2026-06-11-page-box-setters-design.md) (`31b`).
These three print boxes are page-local (PDF 32000-1 Table 30) and
default to the effective crop.
An explicit entry keeps its coordinates when `MediaBox` changes.
The [Ghostscript examples](../notes/2026-12-18-standards-and-document-properties.md#page-geometry-on-the-ghostscript-files)
show how a smaller sheet can leave the declared bleed outside the media
and how PDF/X distinguishes an absent art box from a stored one.

## Scope

- `get`/`set BleedBox`, `TrimBox`, `ArtBox` on `Page` (`src/page.ts`).
- Out of scope: intersection/clamping with MediaBox (existing getters
  don't clamp either), coordinate normalization, clearing/removal
  semantics, inheritance (spec forbids it for these keys).

## Design

A private `ownBox(key)` helper reads the page's **own** dict only —
no `/Parent` walk — resolving the array and its elements, and returns
`this.CropBox` when the key is absent or malformed (wrong length,
non-numeric entries). So the effective default chain is
BleedBox → CropBox → MediaBox → US Letter.

```ts
private ownBox(key: string): number[] {
  const b = this.doc.resolve(this.Dict.get(key));
  if (isArray(b) && b.length === 4) {
    const nums = b.map((x) => this.doc.resolve(x)).filter((x): x is number => typeof x === 'number');
    if (nums.length === 4) return nums;
  }
  return this.CropBox;
}

get BleedBox(): number[] { return this.ownBox('BleedBox'); }
set BleedBox(box: number[]) {
  this.Dict.set('BleedBox', checkBox('BleedBox', box));
  this.doc.markModified();
}
// TrimBox and ArtBox identical, with their own keys
```

The setters share `checkBox` with `31b`. Supply a dense array of four
finite numbers. Each write stores a copy, leaves `Rect` unchanged and
marks the document modified. An explicit boundary keeps its coordinates
when the crop changes.

## Error handling

- A wrong length or invalid entry in a dense array raises `TypeError`
  before mutation. A missing slot can pass `every` and break serialization
  later (`5q9q`).
- Malformed stored values are not errors: the getter falls back to
  CropBox, consistent with the tolerant getters elsewhere in `Page`.

## Testing

Use the [page tests](../../../test/page.test.ts) for the three getters
and setters. Compare the dictionary with the returned value on each read.

1. Absent key → getter returns CropBox (and transitively MediaBox when
   CropBox is also absent).
2. Own value present → returned as numbers.
3. Setter → getter round-trip; value lands in the live dict.
4. NOT inherited: the key on the ancestor `/Pages` node is ignored by the
   page (contrast with MediaBox behavior).
5. Survives `Save()` + reopen.
6. `TypeError` on wrong length / non-number / non-finite / non-array;
   dict unchanged afterward.
7. Stored array is a copy: mutating the caller's array afterwards does
   not change the getter result.

For [printer marks](../notes/2026-12-19-composition-and-navigation.md#print-boundaries-after-adding-marks),
check the presence of the keys before expanding the crop. An art-only
page uses that art boundary for the finish, although `page.TrimBox`
returns the crop. If neither key exists, an expanding crop requires a
new `TrimBox` to preserve the original finish.
