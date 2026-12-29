# Redaction overlay content is tagged

> `p7se` · [Inspect saved text alongside page warnings](../../../README.md#compare-review-and-release-copies).
> A flattened outline can add a warning while preserving the original text.
> [Compare a hidden mark, a fill without a caption and an extra unmarked path](../notes/2026-12-16-redaction-coverage.md#locate-a-warning-after-application)
> under both PDF/UA parts.

> `nmjf`, `hdsx` · [Check the marker and overlay](../notes/2026-12-16-redaction-coverage.md#marker-and-overlay-tagging) separately. The
> validator now sees filled paths, including those inside a marked `/RO`
> Form. One paragraph covers all text repetitions of a single mark.
> [The `p7se` comparison](../notes/2026-12-16-redaction-coverage.md#what-the-warning-can-establish)
> isolates the fill and caption because they share one page warning.

> The [accessibility cleanup](../../../README.md#accessibility-text-and-repeated-forms)
> removes descriptions of the edited source content before the writer tags
> any replacement overlay. A repeated Form can retain its other description.
> See the [cid0 regression checks](../notes/2026-12-16-redaction-coverage.md).

Before `nmjf` the marker box and overlay text were both untagged.
The [tagged link example](../../../README.md#check-links-and-bookmarks-after-applying-a-mark)
checks the artifact and replacement text independently of whether page
annotations are retained. The bookmark's attachment remains reachable
in either case.

## Original observations before path validation

The original tagged fixture produced these results before `nmjf` and `hdsx`.

| | Issues |
|---|---|
| Baseline (tagged, no redaction) | 3 errors — `DocumentTitle`, `DisplayDocTitle`, `NaturalLanguage`, all pre-existing fixture gaps |
| After `Redact` — marker box only | **identical 3.** No `UntaggedContent`. |
| After `ApplyRedactions` — overlay text | the same 3 **+ `[warning] UntaggedContent`** |

At the time, the rule inspected glyphs and images. It detected the caption
that `paintRedactOverlay` stamped without a tag and missed the bare fill.
The [current validator](../../../src/structvalidate.ts) checks both. The
[comparison for `p7se`](../notes/2026-12-16-redaction-coverage.md#what-the-warning-can-establish)
shows why the page warning alone cannot identify the affected operation.

## The decision

The overlay text is **tagged**, not artifacted.

`REDACTED` is information a reader needs. Marking it an `/Artifact` would silence
the warning by declaring the text decorative, so assistive technology skips it:
where a sighted reader sees `REDACTED`, a screen-reader user would hear nothing
and could not tell the region had been redacted at all. That trades a warning for
a real accessibility loss. The content is made correct instead of hidden.

The marker box **is** artifacted — a solid fill rectangle is decoration by
definition, which is exactly what `/Artifact` means.

Both apply only when the document is tagged. `doc.GetStructTree()` returns
`StructTreeRoot | null`, and null is the whole switch: an untagged document has
no tree to attach to, and emitting an `/MCID` with no `/StructTreeRoot` would be
worse than leaving the content plain. Untagged output stays byte-identical.

## The box, and a duplication this removes

`paintRedactOverlay` inlines its own `PageGraphics` fill whose geometry is
character-for-character what `paintRedactionBoxes` already does, and
`paintRedactionBoxes(doc, page, rects, color)` already takes a colour. So
`paintRedactOverlay` delegates its fill to it.

The artifact wrapping then lives in exactly one place and both redaction paths
get it. This is a simplification, not an addition: the alternative is teaching
two functions the same new rule.

One small addition is needed. `PageGraphics.BeginMarkedContent(tag, mcid)` emits
`/<tag> <</MCID n>> BDC`, and an artifact is `/Artifact BMC` — no dictionary, and
`BMC` rather than `BDC`. So:

```ts
/** Begin an artifact sequence: `/Artifact BMC`, marking following ops as
 *  content that belongs to no structure element. Pair with EndMarkedContent. */
BeginArtifact(): this
```

It pairs with the existing `EndMarkedContent()`, the same shape as
`BeginLayer`/`EndLayer`.

## The text

When the document is tagged, `paintRedactOverlay` appends a `/P` and passes it as
`stampText`'s existing `tag` option; `markContent` then emits
`/P <</MCID n>> BDC … EMC` and registers the MCID. One `/P` per region that
carries overlay text.

`/P` rather than the `/Span` the issue proposed: `/Span` is inline-level content
that PDF/UA expects inside a block-level parent, so a bare `/Span` at the top of
the tree would silence our warning while creating a subtler structural problem.
The overlay genuinely is a short standalone paragraph replacing removed content.

It attaches to `root.Children[0]` when the root has a child — typically the
`/Document` element `AutoTag` creates — and to the root itself otherwise, so the
result is `/Document > /P` rather than a `/P` sitting beside `/Document`.

## The /RO branch

`paintOverlayForm` short-circuits the whole overlay when a mark carries an `/RO`
form, appending `q <matrix> cm /Fm Do Q`. That is untagged content too, and if the
form draws text its glyphs trigger the same rule.

It is tagged as a `/P`, exactly like the overlay text it stands in for. `/RO` *is*
the overlay — §12.5.6.23 gives it precedence over `/IC` and `/OverlayText`
precisely because it plays that role — so it gets that role's treatment.

We did not author the form and cannot inspect what it means, which leaves three
imperfect options: leave it untagged (a guaranteed violation), artifact it (hides
whatever it says), or tag it `/P` (claims it is a paragraph, which may
over-describe a purely graphical overlay). Over-describing is the mildest of the
three, and it is the only one that keeps a screen-reader user informed that
something was redacted here.

## Errors

No new error paths, and no new throws. An untagged document takes the unchanged
path. A tagged document whose root has no children appends at the root. Nothing
here can fail in a way that should abort a redaction.

## Testing

The [tagging tests](../../../test/redact-tagging.test.ts) set a language
on the fixture and compare the rules before and after application.

1. Tagged document, `ApplyRedactions` with overlay text: `ValidatePdfUa` reports
   no `UntaggedContent`. Existing rule IDs stay unchanged.
2. The overlay is genuinely reachable: the structure tree contains a `/P` whose
   text is `REDACTED`, under the `/Document` element rather than beside it.
3. Check `/Artifact BMC` around the marker fill in the page stream.
   The [vector tests](../../../test/untagged-vector.test.ts) also check the
   fill event and the absence of a page warning.
4. A mark carrying an `/RO` form: the `Do` is wrapped in a `/P` marked-content
   sequence, and `ValidatePdfUa` reports no `UntaggedContent`.
5. Untagged document: neither `BDC` nor `BMC` is emitted, for both `Redact` and
   `ApplyRedactions`.
6. The whole existing redaction suite passes, which is what proves the
   `paintRedactionBoxes` delegation did not alter untagged output.

## Related changes

[`hdsx`](2026-08-05-untagged-vector-content-design.md) extended validation to
painted paths. [`7efj`](2026-08-05-tagged-table-authoring-design.md) applies
the same distinction to table decoration and meaningful cell content.
