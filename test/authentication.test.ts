import { createHash, createPrivateKey } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document, InvalidPasswordError, PageFormat, type DocumentAuthentication } from '../src/index.js';
import { aesCbcEncryptNoPad } from '../src/crypto.js';
import { BASE_OBJECTS, buildObjectsPdf, xrefRows } from './helpers/build-hostile-pdf.js';
import { buildClassicPdf } from './helpers/build-pdf.js';
import { buildSigner } from './helpers/build-signer.js';

const fixture = (file: string) => readFileSync(new URL(`./fixtures/${file}`, import.meta.url));
const plain = buildClassicPdf(1);

function check(doc: Document, expected: DocumentAuthentication) {
  const result = doc.Authentication;
  expect(result).toStrictEqual(expected);
  expect(Reflect.ownKeys(result).sort()).toEqual(Object.keys(expected).sort());
  expect(Object.isFrozen(result)).toBe(true);
}

function protectedPdf(settings: string) {
  return buildObjectsPdf([...BASE_OBJECTS, `<< /Filter /Standard /P -4 ${settings} >>`],
    offsets => `xref\n0 5\n${xrefRows(offsets)}trailer\n<< /Size 5 /Root 1 0 R /Encrypt 4 0 R >>\n`);
}

// The writer emits R6. Build a minimal R5 dictionary with SHA-256 validation
// and key salts, independent of the R6 hardened hash.
function revision5(user: string, owner: string) {
  const fileKey = Buffer.alloc(32, 7);
  function credential(password: string, extra = Buffer.alloc(0)) {
    const salt = Buffer.alloc(8, 1), keySalt = Buffer.alloc(8, 2);
    const hash = (s: Buffer) => createHash('sha256').update(password).update(s).update(extra).digest();
    const value = Buffer.concat([hash(salt), salt, keySalt]);
    const encrypted = aesCbcEncryptNoPad(hash(keySalt), Buffer.alloc(16), fileKey);
    return { value, key: Buffer.from(encrypted).toString('hex') };
  }
  const u = credential(user), o = credential(owner, u.value);
  return protectedPdf(`/V 5 /R 5 /Length 256 /U <${u.value.toString('hex')}> /UE <${u.key}>`
    + ` /O <${o.value.toString('hex')}> /OE <${o.key}> /CF << /StdCF << /CFM /AESV3 >> >> /StmF /StdCF /StrF /StdCF`);
}

describe('Authentication at open (lpfg.7)', () => {
  it('reports no authentication for new, plaintext and identity-only input', () => {
    check(Document.New(), { role: 'none' });
    check(Document.Open(plain, { password: 'ignored' }), { role: 'none' });
    const identity = protectedPdf('/V 4 /R 4 /O <> /U <> /StmF /Identity /StrF /Identity');
    check(Document.Open(identity, { password: 'ignored' }), { role: 'none' });
  });

  it.each([
    ['R2', 'qpdf-legacy-passwords/r2-rc4.pdf', 'fixture-user', 'fixture-owner'],
    ['R3', 'qpdf-legacy-passwords/r3-rc4.pdf', 'fixture-user', 'fixture-owner'],
    ['R4', 'qpdf-legacy-passwords/r4-aes128.pdf', 'fixture-user-π', 'fixture-owner-🔒'],
    ['R7', 'itext-aesv4/encrypted-xmp.pdf', 'reader', 'owner'],
    ['R7 blank', 'itext-aesv4/clear-xmp.pdf', '', 'owner'],
  ])('reports the authenticated branch independently of permissions for %s', (_, file, user, owner) => {
    const bytes = fixture(file);
    const reader = Document.Open(bytes, { password: user });
    const manager = Document.Open(bytes, { password: owner });
    check(reader, { role: 'user', emptyUserPassword: user === '' });
    check(manager, { role: 'owner', emptyUserPassword: user === '' });
    expect(manager.Permissions).toEqual(reader.Permissions);
  });

  it.each(['rc4', 'aes128', 'R5', 'aes256'] as const)('handles empty, equal and distinct credentials for %s', async algorithm => {
    const make = (userPassword: string, ownerPassword: string) => algorithm === 'R5'
      ? revision5(userPassword, ownerPassword)
      : Document.Open(plain).Save({ encrypt: { algorithm, userPassword, ownerPassword } });
    const blank = make('', 'admin');
    check(Document.Open(blank), { role: 'user', emptyUserPassword: true });
    check(Document.Open(blank, { password: 'admin' }), { role: 'owner', emptyUserPassword: true });
    const equal = make('same', 'same');
    check(Document.Open(equal, { password: 'same' }), { role: 'user', emptyUserPassword: false });
    const distinct = make('open', 'manage');
    check(Document.Open(distinct, { password: 'open' }), { role: 'user', emptyUserPassword: false });
    check(await Document.OpenAsync(distinct, { password: 'manage' }), { role: 'owner', emptyUserPassword: false });
    expect(() => Document.Open(distinct, { password: 'wrong' })).toThrow(InvalidPasswordError);
  });

  it('distinguishes an empty owner credential from an empty user credential', () => {
    check(Document.Open(revision5('reader', '')), { role: 'owner', emptyUserPassword: false });
  });

  it('reports only recipient for public-key authentication', async () => {
    const recipient = { certificate: fixture('pubsec-go/recipient-cert.pem').toString('ascii'),
      privateKey: createPrivateKey(fixture('pubsec-go/recipient-key.pem')) };
    const bytes = fixture('pubsec-go/aes256.pdf');
    check(Document.Open(bytes, { recipient, password: 'ignored' }), { role: 'recipient' });
    check(await Document.OpenAsync(bytes, { recipient }), { role: 'recipient' });
  });

  it('retains the role after xref recovery and leaves it unchanged on an ordinary save', () => {
    const bytes = fixture('qpdf-legacy-passwords/r3-rc4.pdf');
    const doc = Document.Open(bytes.subarray(0, bytes.lastIndexOf('startxref')), { password: 'fixture-owner' });
    expect(doc.recovery).toBeDefined();
    const output = doc.Save({ encrypt: false });
    check(doc, { role: 'owner', emptyUserPassword: false });
    check(Document.Open(output), { role: 'none' });
  });

  it('adopts the authenticated reopened document on first-write encrypted signing', async () => {
    const doc = Document.New(PageFormat.A4);
    await doc.Sign(buildSigner({ type: 'ec' }), { encrypt: { ownerPassword: 'admin' } });
    check(doc, { role: 'user', emptyUserPassword: true });
  });
});
