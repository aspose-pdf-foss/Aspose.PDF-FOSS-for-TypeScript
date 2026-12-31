# Historical Adobe signature test files

These are synthetic one-page PDF 1.6 documents assembled in Node.js with a
classic cross-reference table, one signature widget and the visible text
`Archive fixture page`. OpenSSL 3.5.9 produced and verified the signatures.
The producer used no code from this library. These fixtures exercise the Adobe
subfilters with an independent cryptographic implementation. They do not
establish compatibility with any particular Acrobat release or archive.

OpenSSL issued all the test certificates on 2026-12-07 using RSA-2048 keys
and SHA-256 certificate signatures. Only the public root certificate is
provided separately. The other public certificates are inside the PDFs.
Verification uses **2027-01-01 00:00:00 UTC** (Unix time `1798761600`),
within all certificates' validity periods. The temporary keys were discarded.
See the [verification guide](../../../docs/superpowers/notes/2026-12-19-historical-adobe-signatures.md)
for the expected report fields and the effect of a later revision.
The [host trust comparison](../../../docs/superpowers/notes/2026-12-17-secure-input-trust-and-output.md#h3-trust-and-discovery)
uses `cms-attributes.pdf` and `root.der` at the same evaluation time.

| File | Signature material | SHA-1 of concatenated PDF byte ranges |
| --- | --- | --- |
| `rsa-cert-string.pdf` | `adbe.x509.rsa_sha1` with a single DER signer certificate in a PDF hex string, issued directly by the root | `817ebd3f79f2e2c9bba361099902790046830ed3` |
| `rsa-cert-array.pdf` | `adbe.x509.rsa_sha1` with a two-element `/Cert` array, signer followed by issuing intermediate | `9d4cccbc1edf436c0e1d2b09405db673f9b77f71` |
| `cms-attributes.pdf` | `adbe.pkcs7.sha1` with signed attributes and a SHA-256 SignerInfo digest | `9ef6bd513ae5098bda421296df463fed60b05f7d` |
| `cms-no-attributes.pdf` | `adbe.pkcs7.sha1` with no signed attributes and a SHA-1 SignerInfo digest | `9ef6bd513ae5098bda421296df463fed60b05f7d` |

The two CMS files share identical signed bytes. Their SignerInfos both
authenticate the same 20-byte encapsulated content. The attributed form
hashes that content again with SHA-256 for its signed `messageDigest`.
Both CMS certificate sets contain the signer and intermediate.

Use copies in memory for [the two review appends](../../../docs/superpowers/notes/2026-12-19-historical-adobe-signatures.md#follow-a-review-across-two-appends).
The hashes below identify the original files before either edit.

[Compare field and report evidence](../../../docs/superpowers/notes/2026-12-19-historical-adobe-signatures.md#compare-the-field-and-the-report)
before making any edits. For the [metadata and rotation check](../../../docs/superpowers/notes/2026-12-19-historical-adobe-signatures.md#track-metadata-and-rotation),
use in-memory copies and reopen between appends. The resulting byte
counts describe the current library's output. Only the original files
are independent OpenSSL fixtures.

## Production and independent checks

The PDF producer reserved a fixed-size hex string for `/Contents`, filled in
the four `/ByteRange` integers, and concatenated the two covered spans into
`ranges.bin`. It generated the signature before filling the reserved string
with its DER encoding and zero padding. The RSA signatures use PKCS#1 v1.5.
Their 256-byte values are wrapped in a DER OCTET STRING (`04 82 01 00`).
The CMS files contain DER ContentInfo with encapsulated id-data.

The signing commands below show the inputs to OpenSSL. For the direct-content
CMS file, the generator used `-noattr -md sha1` in place of
`-nosmimecap -md sha256`.

```sh
openssl dgst -sha1 -sign signer.key -out rsa.bin ranges.bin
openssl dgst -sha1 -binary -out pdf-digest.bin ranges.bin
openssl cms -sign -binary -nodetach -nosmimecap -md sha256 \
  -signer signer.pem -inkey signer.key -certfile intermediate.pem \
  -in pdf-digest.bin -outform DER -out cms.der
```

Verification read each completed PDF from disk, extracted the two spans by
their stored offsets, decoded the hex string between them, and read the outer
DER length to exclude PDF padding. For each RSA file, the public key came from
the first `/Cert` entry. OpenSSL reported `Verified OK` for both extracted
signatures. The CMS check verified the signer path and signature, then compared
its output byte-for-byte with OpenSSL's SHA-1 over the extracted spans.

```sh
openssl x509 -in root.der -inform DER -out root.pem
openssl x509 -in signer.der -inform DER -pubkey -noout > signer.pub
openssl dgst -sha1 -verify signer.pub -signature rsa.bin ranges.bin
openssl cms -verify -binary -inform DER -in cms.der -CAfile root.pem \
  -attime 1798761600 -purpose any -out recovered-content.bin
openssl dgst -sha1 -binary -out pdf-digest.bin ranges.bin
cmp recovered-content.bin pdf-digest.bin
```

## SHA-256 file hashes

```text
3f5cc3c3d7a470ebdc1e6a033d1e4ec7b13a2f3d18fcef6069af3c05efea0fea  rsa-cert-string.pdf
812bd1129171ffc108f7c897fa619207ac1eec11579438c3301e7b60b7d3de93  rsa-cert-array.pdf
ab4ac62f04ebdd9fe9900f159478d97f980a3b605194768d2dde3c41f3766ef5  cms-attributes.pdf
3a672e3b5bac2c1fd5e4d5e274a527afbfa9b7f82914788651d3f18491722854  cms-no-attributes.pdf
a2d2d4d0165cabf5b31fc55840345854b559d443c916bf0e4e7d4dc84d4ae159  root.der
```
