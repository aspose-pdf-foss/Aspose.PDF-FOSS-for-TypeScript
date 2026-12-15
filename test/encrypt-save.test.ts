import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { Document } from '../src/document.js';
import { InvalidPasswordError } from '../src/errors.js';
import { permissionsToP } from '../src/encrypt.js';
import { isDict, name } from '../src/types.js';
import { buildStampTarget } from './helpers/build-stamp-target.js';

const ALGOS = ['aes256', 'aes128', 'rc4'] as const;

function encryptionDict(bytes: Uint8Array, password: string) {
  const doc = Document.Open(bytes, { password });
  const dict = doc.resolve(doc.trailer.get('Encrypt'));
  if (!isDict(dict)) throw new Error('Missing encryption dictionary');
  expect(dict.get('Filter')).toEqual(name('Standard'));
  return dict;
}

describe('encryption policy for new and existing files', () => {
  it('uses AES-256 by default and 128 bits for explicit RC4', () => {
    const doc = Document.Open(buildStampTarget());
    const aes = encryptionDict(doc.Save({ encrypt: { userPassword: 'u' } }), 'u');
    expect([aes.get('V'), aes.get('R'), aes.get('Length')]).toEqual([5, 6, 256]);
    const rc4 = encryptionDict(doc.Save({ encrypt: { userPassword: 'u', algorithm: 'rc4' } }), 'u');
    expect([rc4.get('V'), rc4.get('R'), rc4.get('Length')]).toEqual([2, 3, 128]);
  });

  it('preserves an existing RC4-40 file but defaults to AES-256 when rekeying it', () => {
    const bytes = readFileSync(new URL('./fixtures/qpdf-legacy-passwords/r2-rc4.pdf', import.meta.url));
    const doc = Document.Open(bytes, { password: 'fixture-owner' });
    doc.SetMetadata({ title: 'Edited' });
    const preserved = encryptionDict(doc.Save(), 'fixture-user');
    expect([preserved.get('V'), preserved.get('R')]).toEqual([1, 2]);
    const rekeyed = encryptionDict(doc.Save({ encrypt: { userPassword: 'new' } }), 'new');
    expect([rekeyed.get('V'), rekeyed.get('R'), rekeyed.get('Length')]).toEqual([5, 6, 256]);
  });
});

describe('encrypted Save — classic', () => {
  for (const algorithm of ALGOS) {
    it(`${algorithm}: user password round-trips text`, () => {
      const doc = Document.Open(buildStampTarget());
      const bytes = doc.Save({ encrypt: { userPassword: 'u', ownerPassword: 'o', algorithm } });
      const reopened = Document.Open(bytes, { password: 'u' });
      expect(reopened.Pages[0].GetText()).toContain('Original');
    });

    it(`${algorithm}: wrong password throws InvalidPasswordError`, () => {
      const doc = Document.Open(buildStampTarget());
      const bytes = doc.Save({ encrypt: { userPassword: 'u', algorithm } });
      expect(() => Document.Open(bytes, { password: 'x' })).toThrow(InvalidPasswordError);
    });
  }

  it('aes256: owner password also opens', () => {
    const doc = Document.Open(buildStampTarget());
    const bytes = doc.Save({ encrypt: { userPassword: 'u', ownerPassword: 'o', algorithm: 'aes256' } });
    expect(() => Document.Open(bytes, { password: 'o' })).not.toThrow();
  });

  it('no encrypt option leaves output unencrypted', () => {
    const doc = Document.Open(buildStampTarget());
    const bytes = doc.Save();
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text).not.toContain('/Encrypt');
    expect(Document.Open(bytes).Pages[0].GetText()).toContain('Original');
  });
});

describe('encrypted Save — compressed', () => {
  for (const algorithm of ALGOS) {
    it(`${algorithm}: user password round-trips text (compressed)`, () => {
      const doc = Document.Open(buildStampTarget());
      const bytes = doc.Save({ compressed: true, encrypt: { userPassword: 'u', algorithm } });
      const reopened = Document.Open(bytes, { password: 'u' });
      expect(reopened.Pages[0].GetText()).toContain('Original');
    });
  }

  it('compressed + no encrypt stays unencrypted', () => {
    const doc = Document.Open(buildStampTarget());
    const bytes = doc.Save({ compressed: true });
    expect(new TextDecoder('latin1').decode(bytes)).not.toContain('/Encrypt');
  });
});

describe('encrypted Save — options', () => {
  it('writes the computed /P for restricted permissions', () => {
    const perms = { copying: false, printing: false };
    const doc = Document.Open(buildStampTarget());
    const bytes = doc.Save({ encrypt: { userPassword: 'u', permissions: perms } });
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text).toContain(`/P ${permissionsToP(perms)}`);
  });

  it('encryptMetadata:false emits /EncryptMetadata false and still opens', () => {
    const doc = Document.Open(buildStampTarget());
    const bytes = doc.Save({ encrypt: { userPassword: 'u', encryptMetadata: false } });
    expect(new TextDecoder('latin1').decode(bytes)).toContain('/EncryptMetadata false');
    expect(Document.Open(bytes, { password: 'u' }).Pages[0].GetText()).toContain('Original');
  });

  it('unknown algorithm throws TypeError', () => {
    const doc = Document.Open(buildStampTarget());
    // @ts-expect-error invalid algorithm on purpose
    expect(() => doc.Save({ encrypt: { algorithm: 'des' } })).toThrow(TypeError);
  });
});
