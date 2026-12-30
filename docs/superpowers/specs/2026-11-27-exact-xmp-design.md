# Exact XMP packets and independent metadata clearing

> **Shipped in `6x6h.6`.** See [packet copying](../../../README.md#copy-the-original-xmp-packet)
> and [verification across saves](../notes/2026-12-30-archival-repair-and-invoices.md#exact-packets).
> Check independent clearing on a file that shares metadata with a page.

`Document.GetXmpRaw()` returns a detached copy of the decoded catalog metadata stream, or `undefined` when absent. `SetXmpRaw(bytes)` copies the supplied bytes verbatim into an uncompressed XML metadata stream. An empty packet remains distinguishable from an absent packet. Neither operation needs an XML parser.

`ClearInfo()` and `ClearXmp()` unlink their respective metadata stores. The caller can reconcile shared fields with `SyncMetadata(direction)`. Typed setters keep their existing mirroring behavior and `ClearMetadata()` clears both stores.

Preserve page-level metadata when it shares an object with the catalog packet. Round trips through full and incremental saves must reflect the live catalog and trailer.

The [combined clear](../../../README.md#clear-document-metadata) from `q8t`
now calls both independent methods. [Round-trip tests](../../../test/xmp-raw.test.ts)
check the latest revision. An incremental save retains the original byte
prefix, which can include earlier Info values and XMP packets.
