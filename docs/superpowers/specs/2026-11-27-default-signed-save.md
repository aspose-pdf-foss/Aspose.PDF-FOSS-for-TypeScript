# Default saves of reopened signed PDFs

> Implemented in `23166d68` and `7ea2de1d` for `cqzf.2`. [Ordinary saves and form edits](../../../README.md#check-a-form-edit-after-saving)
> · [Regression tests](../notes/2026-12-16-signed-saves-and-file-output.md)
>
> The default applies to `Save`, `SaveAsync` and `WriteTo`. Read the output again to check the latest revision. Authorization and digest coverage are separate results.
>
> The later [signed edit workflow](../../../README.md#review-signature-evidence-before-editing)
> previews approval clearing and reader rights removal on a private append.
> Applying either edit changes the current document. Save and reopen to
> check the actual revision. Appended output retains the earlier bytes.

For cqzf.2, ordinary synchronous and asynchronous saves preserve the signed
source revision. Use the source AcroForm, including the AppendOnly flag and
bound nested fields, to select the writer even if a caller edits the live form.
Return an untouched input byte-for-byte. Append edits and keep certification
permission reporting separate from digest verification.

For an incompatible output option, require an explicit full rewrite with
`incremental: false`. Applying redactions or sanitization that removes history
requires a standalone rewrite. Caller-requested incremental output must then
fail. Keep the existing signed-input restrictions on sanitization.
