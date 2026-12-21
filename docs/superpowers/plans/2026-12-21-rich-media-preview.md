# RichMedia preview implementation plan (r9r0.6)

Exercise saved annotations with a two-color poster and with a fallback
symbol. Sample pixels inside and outside an offset rectangle. Compare
the rendering after flattening and reopening. Check that unreachable
media files disappear on full save.

Prepare the media options and poster before allocating PDF objects.
Share the image stamp's Form construction and use local vector paths
for the fallback. Bind the player before the name tree is sorted and
resolve its source through the selected configuration and local assets.

Check native Flash compatibility, player and clip identity, activation
edits, unreadable payloads, resource limits and validation atomicity.
Run annotation, media, flattening and README regressions, then verify
typechecking and the full suite on merged main.
