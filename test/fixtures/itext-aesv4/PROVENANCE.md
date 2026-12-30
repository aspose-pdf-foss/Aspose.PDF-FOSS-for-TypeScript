# AESV4 input fixtures (9w91.2)

`scripts/GenerateAesV4.java` created both PDF 2.0 files with iText Core
9.3.0 on JDK 26. The generator reopens each output in iText under both
credentials and checks the title, a custom page string and extracted text.
It uses no code from the TypeScript reader. Both documents use the Standard
handler with V6/R7 and AESV4. The separate document MAC extension is disabled
to isolate per-object authentication. The [TypeScript rewrite checks](../../../docs/superpowers/notes/2026-12-17-secure-input-trust-and-output.md#reopen-a-plaintext-web-copy)
compare the two Fast Web View layouts and a separate password change.
Those checks read the committed files without regenerating them.

| File | User | Owner | Layout | SHA-256 |
| --- | --- | --- | --- | --- |
| encrypted-xmp.pdf | reader | owner | Classic xref, encrypted XMP and hex string | `dab679f8da5c484dc9125704a7bf2278c69e30a8a6c8905591271f33458f0fc9` |
| clear-xmp.pdf | empty | owner | Xref stream, encrypted object stream, Identity Crypt on XMP | `8663bc4f7fde65b3cca2167991a8a2733f83474155d8729f1075f3caebac6443` |

For optional regeneration, put the following Maven Central jars in one directory.

- com.itextpdf 9.3.0 — kernel, io, commons, bouncy-castle-adapter, bouncy-castle-connector
- org.bouncycastle 1.81 — bcprov-jdk18on, bcpkix-jdk18on, bcutil-jdk18on
- org.slf4j 2.0.16 — slf4j-api

Run from the repository root with the directory on the classpath.

```sh
java -cp "path/to/jars/*" scripts/GenerateAesV4.java
```

Salts, keys, IVs and creation dates vary between runs. The hashes identify
the checked-in copies. Vitest reads these directly and mutates copies in
memory for failure cases.
