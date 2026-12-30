# Edit one image placement

> `8v1q.1` binds each measured occurrence to its own edit methods.
> See the [page reorder check](../notes/2026-12-17-image-placement-and-raster-tools.md#reorder-before-selecting-a-draw).

For `8v1q.1`, a caller inspecting DPI can hide or replace the specific
occurrence that needs attention. Other uses of the same pixels, including
other calls to a shared Form and other pages, must keep their appearance.

## Approaches

The approved API puts `Hide()` and `Replace(data, options?)` on each result
of `page.GetImagePlacements()`. Page methods taking a placement would
require the caller to supply its owner again. The existing `page.Images`
methods remain useful for changing every use of a resource on the page.

Return `EditableImagePlacement[]` extending the existing `ImagePlacement`
data type. Keep methods non-enumerable so the serialized DPI report stays
the same. Use `ReplaceImageOptions` and the existing JPEG, PNG, BMP and TIFF
builder. A fresh XObject replaces one draw, including an inline image.
Keep the original transform, surrounding graphics state and layer membership.
Hiding cuts the draw operator. Unused resources may remain, so this is
unsuitable for confidential redaction.

## Source and isolation

Keep the page, stream snapshots, image binding and chain of Form draw
addresses private. The content walker supplies the operator and its enclosing
calls. Follow the live page dictionary across wrapper changes. Reject stale
or copied handles with `RangeError` before publishing changes. Enumerate
again after editing.

Splice the selected operator in its own stream. Use the existing Form
occurrence editor to isolate nested calls, adding any new image under a
fresh name in the effective resource scope. Preserve the editor's limits
and refusals for structure-linked Forms. Stage image construction, resource
copies and byte edits before attaching them. Verify the selected and
neighboring pixels after save and reopen, including another page sharing
the original streams.
