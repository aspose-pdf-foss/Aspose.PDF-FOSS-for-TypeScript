# How a parse-whole, rewrite-on-save model tracks a delta — design

> **Current behaviour (msdn.1–msdn.5).** The comparison and append paths shipped.
> Supported encrypted files can now retain their encryption. Reopened signed and AppendOnly inputs normally preserve revisions by default.
> See the [save guide](../../../README.md#save-an-incremental-revision) and [verification checks](../notes/2026-12-18-incremental-save.md) for free entries, revision boundaries and earlier signatures.

## Decision and scope

The `msdn.1` decision on 2026-09-03 was to compute the delta when
saving. An incremental update keeps the original bytes and object
numbers. A standalone save normally traverses reachable objects and
renumbers them. The two writers need different object lists.

| Issue | Responsibility |
|---|---|
| `msdn.1` | Define equality and choose when to obtain a baseline. |
| `msdn.2` | Compare object maps and emit replacements, additions and free entries. |
| `msdn.3` | Expose `Save({ incremental: true })` and validate the append base. |
| `msdn.4` | Expose the opened cross-reference chain through `Revisions` and `hasIncrementalUpdates`. |
| `msdn.5` | Verify the signed prefix and the later edit independently after reopening. |

## Why compare objects at save time?

A dirty set collected from mutation sites would miss direct writes
through public `Page.Dict`, `Annotation.Dict` and `Field.Dict` maps.
For example, `page.Dict.set('Rotate', 90)` changes the page without
calling `markModified()`. Editing a nested array in a page dictionary
can also change the containing object without reporting its number.
An incomplete dirty set would silently omit an edit.

The original alternative was to fingerprint every object at open.
Reparsing on demand keeps that work off paths that never append. The
trade-off is another parse and a second object graph during the save.
For file-backed input this can require reading the complete source.
See [large-file output](../../../README.md#read-and-write-large-pdfs).

## The mechanism

1. [Document](../../../src/document.ts) selects the writer and checks
   the source and option combination. `readAppendLayout` reads the
   cross-reference chain under the active `loadLimits`. Reopening the
   baseline reuses the checked layout and decode budget, along with
   the original credentials. An asynchronous recipient provider
   requires `SaveAsync`.
2. On the preservation path, an untouched signed or AppendOnly base
   can be returned verbatim before appearance generation. The check
   includes the trailer and serialized objects because direct edits
   can bypass the modification flag.
3. For an update, prepare save-time changes before computing the
   final delta. Recalculation where supported, barcode updates and
   font finalization can change or allocate objects.
4. [`diffObjectsSteps`](../../../src/incrementaldelta.ts) compares both
   maps through [`serializeObject`](../../../src/serialize.ts). Raw input
   bytes can encode an equivalent number, string or dictionary with
   different spacing or spelling. The serializer preserves dictionary
   insertion order, so reordering keys can write an extra replacement.
   [Compare the saved objects](../notes/2026-12-18-incremental-save.md#compare-saved-objects).

| In the baseline | In the live map | Result |
|---|---|---|
| Yes | Yes, identical serialized bytes | Omit |
| Yes | Yes, different serialized bytes | `replaced` |
| No | Yes | `added` |
| Yes | No | `freed` |

The comparison includes changes to objects no longer reachable from
the catalog. Removing a reference alone need not remove its target
from the object map. An append preserves the earlier bytes, including
earlier versions of deleted content.

## Writing the revision

[The incremental writer](../../../src/incremental.ts) writes changed
objects and a classic cross-reference table. Replacements retain the
previous generation. Members of an object stream can be replaced as
ordinary generation-zero objects. A removed number receives an `f`
entry with its generation advanced. Newer free entries must shadow
older offsets. See the [free-entry tests](../../../test/xref-free-entries.test.ts).

The new trailer points `/Prev` at the preceding primary section,
including when that section is a cross-reference stream. The writer
uses the live indirect `/Root` and `/Info` references, including removal
of `/Info`, and carries the base `/ID` when present. A supported encrypted
append retains the existing `/Encrypt` reference and uses the stored
encryption for new objects. The [encryption preservation design](2026-09-03-preserve-encryption-on-save-design.md#the-append-path)
supersedes the original blanket refusal.

An explicit append on an unchanged ordinary unsigned base writes
an empty `0 0` subsection. A save returns the complete PDF and leaves
the opened baseline unchanged. [Reopen between edits](../notes/2026-12-18-incremental-save.md#compare-two-saves-with-two-appends)
to form a chain. Compressed or linearized output requires a standalone
write.

## Refusals

- New and recovered documents require a standalone save and reopen.
  Object-level recovery can retain visible revision entries while
  preventing an append.
- Immediately after signing, save the completed bytes and reopen
  before editing. The in-memory field can still contain a placeholder.
- After history removal or PDF 2.0 migration, write a standalone file.
  A change to encryption, stream filtering, compression, linearization
  or page-tree balancing also requires a [standalone rewrite](../../../README.md#choose-a-standalone-rewrite).
- Check the active limits, trailer and stored encryption before
  preparing objects. A refusal must leave the live graph intact.
  [Preflight tests](../../../test/append-load-limits.test.ts) exercise
  the synchronous and asynchronous paths.

## Reading revision boundaries

[`readXref`](../../../src/xref.ts) walks primary `/Prev` sections and
reverses the list. A hybrid `/XRefStm` supplements its table.
`hasIncrementalUpdates` counts primary sections, so a first-write
linearized file can already return true. A rebuilt cross-reference
chain yields an empty list.

Start the end-marker scan at the parsed end of the section to skip
binary stream contents. A later comment can still contain a misleading
marker (`jm0o`). [Check footer boundaries](../notes/2026-12-18-incremental-save.md#check-footer-boundaries)
before using an ordinary revision length to reopen a prefix.
Signature verification separately checks the footer and signed revision.

## Testing

- Compare input and output prefix bytes directly. Check that the edit
  survives reopening and that unchanged objects are absent from the
  append. Include a direct dictionary edit, one nonzero generation
  and a changed object that has become unreachable.
- Use the [qpdf fixture record](../../../test/fixtures/qpdf/PROVENANCE.md)
  for independent syntax checks. The [regression suite](../../../test/qpdf-goldens.test.ts)
  compares committed outputs without invoking qpdf.
- [Verify earlier signatures](../../../test/sign-incremental-survival.test.ts)
  after one and two edits. Compare the [historical Adobe fixtures](../notes/2026-12-19-historical-adobe-signatures.md#track-metadata-and-rotation)
  with the same anchor and evaluation time across revisions. Check the
  visible result, signature coverage and permission fields separately.
