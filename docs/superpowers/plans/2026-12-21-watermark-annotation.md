# Watermark annotation implementation plan (r9r0.7)

Exercise the public API with text and image marks and with independent
PDF fixtures. Verify the live dictionary, preservation of unknown keys,
flattened pixels and text, mixed stamp and artifact cases, incremental
version upgrades and validation before allocation.

Register the handle in the annotation factory. Share label layout with
the stamp code and reuse image placement. Export the class and options,
add the page method and document both watermark workflows.

Check the TypeScript and C++ readers in both directions. Run the README,
stamp, annotation and flattening tests, then typechecking and the full
suite on merged main.
