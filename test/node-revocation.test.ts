import { createPrivateKey } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Document, nodeRevocationDiscovery, type RevocationTransportRequest } from '../src/index.js';
import { buildClassicPdf } from './helpers/build-pdf.js';

// Mock only the Node I/O boundary. No DNS, sockets or local trust changes.
const io = vi.hoisted(() => ({ lookup: vi.fn(), https: vi.fn(), http: vi.fn() }));
vi.mock('node:dns/promises', () => ({ lookup: io.lookup }));
vi.mock('node:https', () => ({ request: io.https }));
vi.mock('node:http', () => ({ request: io.http }));

const vectors: Record<string, string> = JSON.parse(
  readFileSync(new URL('./fixtures/revocation-discovery/evidence.json', import.meta.url), 'utf8'),
);
const der = (key: string) => Buffer.from(vectors[key], 'base64');
const origin = 'https://revocation.test';
const at = new Date(vectors.at);
const hostTrust = () => ({ roots: [der('issuer')] });
const address = '93.184.216.34';
const request = (url: string): RevocationTransportRequest => ({
  url, method: 'GET', headers: { Accept: 'application/pkix-crl' }, redirect: 'error',
  signal: new AbortController().signal, maxResponseBytes: 4096,
});

function response(payload: Buffer, statusCode = 200, headers = {}) {
  const stream = Object.assign(Readable.from([payload.subarray(0, 7), payload.subarray(7)]), { statusCode, headers });
  const end = vi.fn((_body?: Uint8Array) => {});
  const client = Object.assign(new EventEmitter(), { end });
  return { stream, end, send: (_options: unknown, accept: (body: Readable) => void) => {
    end.mockImplementation(() => accept(stream));
    return client;
  } };
}

describe('Node revocation transport (9w91.3)', () => {
  let signed: Uint8Array;
  beforeAll(async () => {
    const doc = Document.Open(buildClassicPdf(1));
    await doc.Sign({
      certificate: der('leaf'),
      privateKey: createPrivateKey({ key: der('fixtureKey'), format: 'der', type: 'pkcs8' }),
    }, { fieldName: 'Signer' });
    signed = doc.Save();
  });
  beforeEach(() => {
    vi.resetAllMocks();
    io.lookup.mockResolvedValue([{ address, family: 4 }]);
  });

  it('does no DNS by default, for an unlisted origin or after decisive offline evidence', async () => {
    const doc = Document.Open(signed);
    const options = { at, hostTrust };
    const [offline] = await doc.VerifySignatures(options);
    expect(offline).toMatchObject({ chain: 'trusted', trustSource: 'host', revocation: 'unchecked' });
    await doc.VerifySignatures({ ...options, revocationDiscovery: nodeRevocationDiscovery({
      allowedOrigins: [origin + ':8443', 'http://legacy.test'],
    }) });
    const [report] = await doc.VerifySignatures({ ...options,
      offline: new Map([['Signer', { ocsp: der('goodOcsp') }]]),
      revocationDiscovery: nodeRevocationDiscovery({ allowedOrigins: [origin] }),
    });
    expect(report.revocation).toBe('good');
    expect(io.lookup).not.toHaveBeenCalled();
    expect(io.https).not.toHaveBeenCalled();
    expect(io.http).not.toHaveBeenCalled();
  });

  it('pins the public address, preserves TLS identity and posts the Go OCSP request', async () => {
    const reply = response(der('goodOcsp'));
    io.https.mockImplementation(reply.send);
    const allowedOrigins = ['https://REVOCATION.test:443'];
    const revocationDiscovery = nodeRevocationDiscovery({ allowedOrigins });
    allowedOrigins.push('https://denied.test');
    const [report] = await Document.Open(signed).VerifySignatures({ at, hostTrust, revocationDiscovery });
    expect(report).toMatchObject({ chain: 'trusted', trustSource: 'host', revocation: 'good' });
    expect(io.lookup.mock.calls).toEqual([['revocation.test', { all: true }]]);
    expect(io.https).toHaveBeenCalledTimes(1);
    expect(io.https.mock.calls[0][0]).toMatchObject({
      hostname: address, servername: 'revocation.test', rejectUnauthorized: true, agent: false,
      method: 'POST', path: '/ocsp', signal: expect.any(AbortSignal),
      headers: { Host: 'revocation.test', 'Content-Type': 'application/ocsp-request', Accept: 'application/ocsp-response' },
    });
    expect(reply.end).toHaveBeenCalledWith(Uint8Array.from(der('request')));
  });

  it('never follows redirects, refuses encoded bodies and falls back to an authenticated CRL', async () => {
    const moved = response(der('goodOcsp'), 302, { location: origin + '/other' });
    const encoded = response(der('goodOcsp'), 200, { 'content-encoding': 'gzip' });
    io.https.mockImplementationOnce(moved.send).mockImplementationOnce(encoded.send)
      .mockImplementationOnce(response(der('crl')).send);
    const [report] = await Document.Open(signed).VerifySignatures({
      at, hostTrust, revocationDiscovery: nodeRevocationDiscovery({ allowedOrigins: [origin] }),
    });
    expect(report.revocation).toBe('revoked');
    expect(io.https.mock.calls.map(([o]) => [o.method, o.path])).toEqual([
      ['POST', '/ocsp'], ['POST', '/ocsp2'], ['GET', '/crl'],
    ]);
    expect(moved.stream.destroyed && encoded.stream.destroyed).toBe(true);
  });

  it('requires both explicit HTTP permission and the exact port, even on direct transport calls', async () => {
    const url = 'http://legacy.test:8123';
    const allowedOrigins = [url];
    const blocked = nodeRevocationDiscovery({ allowedOrigins });
    await expect(blocked.transport(request(url + '/crl'))).rejects.toThrow();
    const policy = nodeRevocationDiscovery({ allowedOrigins, allowHttp: true });
    await expect(policy.transport(request('http://legacy.test/crl'))).rejects.toThrow();
    expect(io.lookup).not.toHaveBeenCalled();
    io.http.mockImplementation(response(der('crl')).send);
    await policy.transport(request(url + '/crl?scope=1'));
    expect(io.http.mock.calls[0][0]).toMatchObject({
      hostname: address, port: 8123, headers: { Host: 'legacy.test:8123' }, path: '/crl?scope=1',
    });
  });

  it('refuses port zero before a client can substitute the protocol default', () => {
    expect(() => nodeRevocationDiscovery({ allowedOrigins: [origin + ':0'] })).toThrow(RangeError);
  });

  it.each(['127.0.0.1', '10.0.0.1', '172.16.0.1', '100.64.1.1', '169.254.169.254', '192.0.2.1',
    '224.0.0.1', '::', '::1', 'fc00::1', 'fe80::1', '::ffff:127.0.0.1', '2001:db8::1', '2002:7f00:1::1',
  ])('refuses non-public DNS result %s even alongside a public answer', async bad => {
    io.lookup.mockResolvedValue([{ address, family: 4 }, { address: bad, family: bad.includes(':') ? 6 : 4 }]);
    const policy = nodeRevocationDiscovery({ allowedOrigins: [origin] });
    await expect(policy.transport(request(origin + '/crl'))).rejects.toThrow();
    expect(io.https).not.toHaveBeenCalled();
  });

  it('stops after cancellation during DNS and never opens a socket', async () => {
    const controller = new AbortController();
    const policy = nodeRevocationDiscovery({ allowedOrigins: [origin] });
    const result = policy.transport({ ...request(origin + '/crl'), signal: controller.signal });
    controller.abort();
    await expect(result).rejects.toThrow();
    expect(io.https).not.toHaveBeenCalled();
  });

  it('pins a global IPv6 answer and rejects an excessive declared length immediately', async () => {
    const ipv6 = '2606:4700:4700::1111';
    io.lookup.mockResolvedValue([{ address: ipv6, family: 6 }]);
    const reply = response(der('crl'), 200, { 'content-length': '4097' });
    io.https.mockImplementation(reply.send);
    const policy = nodeRevocationDiscovery({ allowedOrigins: [origin] });
    await expect(policy.transport(request(origin + '/crl'))).rejects.toThrow();
    expect(io.https.mock.calls[0][0].hostname).toBe(ipv6);
    expect(reply.stream.destroyed).toBe(true);
  });

  it('constrains the streamed response before using its evidence', async () => {
    const reply = response(der('goodOcsp'));
    io.https.mockImplementation(reply.send);
    const [report] = await Document.Open(signed).VerifySignatures({
      at, hostTrust, revocationDiscovery: nodeRevocationDiscovery({
        allowedOrigins: [origin], maxOcspBytes: 8, maxRequests: 1,
      }),
    });
    expect(report.revocation).toBe('unknown');
    expect(reply.stream.destroyed).toBe(true);
  });
});
