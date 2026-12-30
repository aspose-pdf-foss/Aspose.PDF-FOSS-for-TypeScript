# Preserving a document's encryption on save — design

> `9w91.2` requires an explicit rewrite for AESV4. `9w91.5` records legacy writer limits.
> See the [plaintext rewrite comparison](../notes/2026-12-17-secure-input-trust-and-output.md#reopen-a-plaintext-web-copy) and [current incremental save checks](../notes/2026-12-18-incremental-save.md#check-the-selected-save-path).

**Issue:** `0cr3`, which absorbed `61z2`. The two were halves of one missing
concept, failing in opposite directions.

**Current behaviour.** `Save()` preserves supported input encryption
on a full rewrite or incremental append. For an unsigned input use
`Save({ incremental: false, encrypt: false })` to write a plaintext copy.
[Reopen both outputs](../notes/2026-12-16-protected-document-interoperability.md#reopen-an-edited-comment)
to check the role and permissions. AESV4 requires an explicit full rewrite
with changed protection or plaintext.

## Behaviour before preservation

| path | behaviour |
|---|---|
| `Save()` | Wrote plaintext without `/Encrypt`. The Info title `SecretTitle` was visible in the saved bytes. |
| `Save({ incremental: true })`, `Sign`, `Certify` | Refused encrypted input (`x8kx`, `msdn.3`). Appending plaintext objects and omitting `/Encrypt` from the new trailer would have made existing strings unreadable. |

The original rewrite traced objects from `/Root` and `/Info` and lost
the trailer's `/Encrypt` entry. The original append built a trailer
with only `/Size /Root /Prev /Info /ID`.

## The trap this design exists to avoid

A caller can open a document with just the user password. When creating
new encryption, [`buildEncryptor`](../../../src/encrypt.ts) defaults the
owner password to `ownerPassword ?? userPassword ?? ''`. Rebuilding the
settings from the user password alone would silently make both credentials
the same. Preserving the original settings keeps distinct credentials
working across saves.

## Mechanism

**Invariant: the `/Encrypt` dict is COPIED VERBATIM, never rebuilt.** It
carries `/O /U /P /V /R` — or `/Recipients` and `/CF` for `Adobe.PubSec` —
which are statements about credentials we do not hold and cannot reconstruct.

On successful Standard or PubSec authentication, the
[open path](../../../src/document.ts) passes the original encryption
dictionary and recovered settings to
[`buildEncryptorFromKeys`](../../../src/encrypt.ts). The document keeps
this encryptor for supported saves. The public `Authentication` record
reports the role separately and exposes no file key.

The [serializer](../../../src/serializer.ts) writes the encryption
dictionary explicitly. A full rewrite can renumber objects because
the writer encrypts each object using its output number and generation
when the cipher requires them.

## The rewrite path

`serializeDocumentSteps` receives the retained encryptor separately
from the public save options. Explicit `encrypt` settings select new
protection. `encrypt: false` requests plaintext. When omitted, the
writer uses the retained encryptor if available.

Preservation requires the trailer's original `/ID` array. For R2–R4
the file key depends on its first entry. [The document writer](../../../src/document.ts)
checks for the array before serialization and raises `UnsupportedFeatureError`
if it is missing when preserving encryption. The same check applies
to R5 and R6.

## The append path

`saveIncremental` drops its encrypted-document refusal. Appended objects are
encrypted with the retained encryptor under their own number and generation,
and `layout` carries `/Encrypt N 0 R` into the appended trailer — the missing
entry that made `x8kx` garble every pre-existing encrypted string.

The `/Encrypt` object itself is never encrypted, and it already lives in the
original bytes, so the appended revision **references** it rather than
rewriting it: the object number comes from the previous trailer's own
`/Encrypt` entry, which `layout` already reads via `readXref(original)` for
`/Root` and `/Info`. Nothing new has to be resolved.

## Signing

Objects in `opts.objects` pass through `serializeObject` and encrypt for free.
The **signature dictionary does not**: `buildSigDictPlaceholder` hand-builds it
as text, bypassing that path.

**Invariant: its string values are encrypted like any others, EXCEPT
`/Contents`** (32000-1 §7.6.2), which is exempt. `/ByteRange` is not a string
and is unaffected. So the placeholder builder takes the encryptor and encrypts
`/Name`, `/Reason`, `/Location`, `/ContactInfo` and `/M`, leaving `/Contents`
alone.

Getting either half wrong is silent in opposite directions: encrypting
`/Contents` breaks signature verification, and failing to encrypt `/Name` leaks
the signer's name in cleartext from a document whose point is encryption.

## Refusals that remain unchanged

`Save({ incremental: true })` refuses compression, linearization, stream
filter changes and changes to encryption. Linearized output requires
plaintext. On an encrypted input request a full rewrite with `encrypt: false`.

## Original refusal paths replaced by this change

The original signing (`x8kx`) and append (`msdn.3`) refusals preceded
support for preserving encryption. See [encrypted signing](../../../test/sign-encrypted.test.ts)
and [encrypted save tests](../../../test/preserve-encryption.test.ts)
for the current round trips.

## Testing

**The primary fence: an unencrypted document's output must be BYTE-IDENTICAL
to before.** Every behaviour here is gated on retained key material a plaintext
document does not have, so `test/serializer-signed.test.ts`,
`test/docx-flow-identity.test.ts`, `test/html-identity.test.ts` and
`test/rich-runs-identity.test.ts` must not move. One of them moving means the
routing is wrong, not that a golden needs refreshing.

**Round trip per cipher family** — RC4, AES-128 and AES-256 through
`buildEncryptedPdf`, plus PubSec through the existing recipient fixtures: open,
`Save()`, reopen with the same password, compare content.

**The sharp assertion is the negative one.** A round trip alone is weaker than
it looks, so every case also asserts the secret string is **absent from the
output bytes** — that is what separates "actually encrypted" from "carries an
`/Encrypt` dict". Conversely `encrypt: false` must write it **visibly**, which
pins the opt-out.

**Rules:** an explicit `encrypt` wins, so the new password opens the result and
the old one does not; `/ID` is byte-identical across the save; a trailer with
no `/ID` refuses.

**The `x8kx` regressions:** an encrypted incremental save reopens with *both*
old and new content decrypting — the exact case that garbled `Title`. And
signing an encrypted document produces a signature that **verifies** while
`/Name` is **not** visible in cleartext; that one pair catches both signing
mistakes from opposite sides.

**External anchor:** extend `scripts/gen-qpdf-goldens.ts` with encrypted
shapes. qpdf reads an encrypted file given a password, so this is the only
check in the feature that is not our reader agreeing with our writer — the
arrangement `rxzx` landed, and `test/fixtures/qpdf/PROVENANCE.md` records the
same ceiling.

**Mutations, each expected to redden a different case:** drop `/Encrypt` from
the appended trailer; encrypt `/Contents`; skip encrypting `/Name`; write a
fresh `/ID`.

## Out of scope

- Changing what `Save({ encrypt })` does with stated credentials.
- Encrypted linearization, which is refused outright and stays so.
- A compressed appended section, refused by `msdn.3` and unrelated.
