# RichMedia previews and file references (r9r0.6)

A static viewer needs an appearance even when it cannot play the clip.
Use a normal Form XObject with a local box sized to the annotation.
An explicit poster fills the box using an image XObject with its own
resources. Without a poster, draw a frame and a centered play triangle.
Leave image files in the asset list passive. Rendering and flattening
must work even with unreadable embedded files.

For Video or Sound with a custom player, keep the configuration subtype
and point its Flash instance at the player's file specification. Store
the primary file separately in the annotation's name tree and identify
it by the encoded source key in the player parameters. A missing source
leaves the content unresolved. Preserve direct playback metadata for
configurations without a separate player, including native Flash.

Reject duplicate file names, conflicting sources and invalid poster
data before attachment. Keep the existing activation defaults. No
operation in the library activates the player or accesses external files.
