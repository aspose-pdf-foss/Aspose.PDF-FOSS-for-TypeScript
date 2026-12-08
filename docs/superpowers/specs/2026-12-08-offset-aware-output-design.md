# Stream ordinary full saves to disk

For an ordinary, unencrypted full save, `Document.WriteTo(path)` writes classic PDF objects and records their byte positions in the staging file. Copy an unchanged file-backed stream in bounded chunks. A caller's edits to a materialized stream take precedence. Flush the complete file before renaming it over the destination and remove the staging file on failure.

The public byte-returning save API and specialized save modes continue to use their existing paths. Extending compressed and encrypted output would also require testing object-stream offsets and cipher behavior. The ordinary full-save writer supplies the output path needed for the planned large-file merge.
