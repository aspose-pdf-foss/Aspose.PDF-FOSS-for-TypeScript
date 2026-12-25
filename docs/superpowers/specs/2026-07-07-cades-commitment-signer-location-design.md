# CAdES commitment-type + signer-location signed attributes — Design

**Issue:** aspose-pdf-foss-for-ts-38p
**Date:** 2026-07-07

## Goal

Add two optional CAdES signed attributes — **commitment-type-indication** and
**signer-location** — to the PAdES signature path, and surface them when reading
signatures back through `VerifySignatures`. Read-back is informational only (no
new trust semantics).

## Scope

- In: option plumbing, DER assembly of the two attributes in the CMS layer,
  parse-and-surface on verification, PAdES gating, input validation, tests,
  README.
- Out: commitment-type *qualifiers* (`CommitmentTypeQualifier`), signer-attributes
  (`id-aa-ets-signerAttr`), any trust/policy evaluation of the attribute values.

## Implementation

[SignOptions](../../../src/signature.ts) and its extension `CertifyOptions`
share the `cades` option. Both methods pass through `signWithOptions` in
[document.ts](../../../src/document.ts), which resolves the subfilter and
passes the attributes to `buildSignedData` in [cms.ts](../../../src/cms.ts).
On verification, `parseSignedData` supplies the two optional fields for
[SignatureReport](../../../src/sigverify.ts).

`SignOptions.location` writes the PDF `/Location` string. It can coexist
with the structured location in the signed attributes.

## API surface

The package exports these types alongside the other signing types.

```ts
export type CommitmentType =
  | 'proof-of-origin' | 'proof-of-receipt' | 'proof-of-delivery'
  | 'proof-of-sender'  | 'proof-of-approval' | 'proof-of-creation'
  | (string & {});                      // custom dotted OID

export interface SignerLocation {
  country?: string;                     // countryName   -> [0]
  locality?: string;                    // localityName  -> [1]
  postalAddress?: string[];             // postalAddress -> [2], 1..6 lines
}

export interface CadesAttributes {
  commitmentType?: CommitmentType;
  signerLocation?: SignerLocation;
}
```

The `CommitmentType` union uses `(string & {})` so the six friendly names appear
in editor autocomplete while still accepting an arbitrary dotted-OID string.

## DER encoding (`src/cms.ts`)

Both attributes are built and pushed onto `signedAttrElements` (after the
`signing-certificate-v2` push), then ordered by the existing `sortedSet` (DER
SET OF sort). They are covered by the signature because they are part of the
signed `SET OF` — exactly like the existing attributes.

### commitment-type-indication

- Attribute OID `id-aa-ets-commitmentType` = `1.2.840.113549.1.9.16.2.16`.
- Value:
  ```
  CommitmentTypeIndication ::= SEQUENCE { commitmentTypeId OBJECT IDENTIFIER }
  ```
  (the optional `commitmentTypeQualifier` is omitted — out of scope).
- Friendly-name → OID map (`id-cti-ets-*`, arc `1.2.840.113549.1.9.16.6`):
  | name | OID |
  |------|-----|
  | `proof-of-origin`   | `…16.6.1` |
  | `proof-of-receipt`  | `…16.6.2` |
  | `proof-of-delivery` | `…16.6.3` |
  | `proof-of-sender`   | `…16.6.4` |
  | `proof-of-approval` | `…16.6.5` |
  | `proof-of-creation` | `…16.6.6` |
- `commitmentTypeOid` looks up the name, then accepts custom identifiers
  made of at least two dot-separated groups of digits. This syntax check
  does not establish that the OID is registered.

### signer-location

- Attribute OID `id-aa-ets-signerLocation` = `1.2.840.113549.1.9.16.2.17`.
- Value:
  ```
  SignerLocation ::= SEQUENCE {
    countryName   [0] DirectoryString OPTIONAL,
    localityName  [1] DirectoryString OPTIONAL,
    postalAddress [2] PostalAddress   OPTIONAL }
  PostalAddress ::= SEQUENCE SIZE(1..6) OF DirectoryString
  ```
- Each `DirectoryString` is emitted as `UTF8String`. Context tags `[0] [1] [2]`
  are **explicit** (`der.explicit(n, …)`), because `DirectoryString` is a CHOICE
  and an implicit tag over a CHOICE is illegal.
- Only present sub-fields are emitted. If `signerLocation` has no present
  sub-field (all undefined / empty `postalAddress`), the whole attribute is
  omitted. `postalAddress` is emitted only when non-empty.

New OID constants are added to the `OID` table in `src/asn1.ts`
(`commitmentTypeIndication`, `signerLocation`, and the six `cti*` commitment
OIDs). Assembly reuses existing helpers (`attribute`, `der.sequence`,
`der.explicit`, `der.oid`, `der.utf8String`) — no new ASN.1 primitives.

## Reading the signed attributes

`parseSignedData` scans `signedAttrs` for the two attribute OIDs.

- `commitmentType?: string` — the inner `commitmentTypeId` OID resolved back to
  its friendly name when known, else the dotted OID string.
- `signerLocation?: SignerLocation` — decoded `[0]/[1]/[2]` fields.

[`SignatureReport`](../../../src/sigverify.ts) exposes these values
independently of the verification verdicts. When an attribute is absent,
the corresponding value is `undefined`.

For custom identifiers, [`readOid`](../../../src/asn1.ts) splits the
first octet into two arcs. This misreads the combined first subidentifier
for `2.40` and above, including multibyte values (`h8vu`).

## Gating and error handling

`Sign` and `Certify` require an effective subfilter of `'PAdES'` when
either attribute would be emitted. A request to emit one with CMS raises
`UnsupportedFeatureError`. An unrecognized commitment name that fails
the dotted numeric check normally raises `UnsupportedFeatureError`.
The lookup includes inherited object keys, so `constructor` reaches
the DER encoder and causes a `TypeError` (`9ou3`).

An empty `cades` object, an empty location or a location containing only
`postalAddress: []` contributes no attributes. A defined country or
locality counts as present even when it is an empty string. Callers
should supply one to six lines for a postal address. The encoder omits
an empty array and does not check the upper bound (`1eww`).

## Verification

Follow the [signing example](../../../README.md#sign-with-cades-attributes)
to sign, save and reopen the PDF. The [round-trip checks](../notes/2026-12-19-document-timestamps-and-fields.md#check-cades-attributes)
cover both the CMS and document APIs. They check the decoded values and
the signature result. Independent validation of the signer's claims is
outside the scope of these tests.
