import { lookup } from 'node:dns/promises';
import { request as http, type IncomingMessage } from 'node:http';
import { request as https } from 'node:https';
import { BlockList, isIP } from 'node:net';
import {
  revocationUrlPolicy, type RevocationDiscoveryOptions, type RevocationTransportRequest,
  type RevocationTransportResponse,
} from './revocation-discovery.js';

// Conservative exclusions from the IANA special-purpose registries, including
// multicast, documentation, transition and translation ranges. Only consider
// IPv6 global unicast, which also excludes IPv4-mapped and scoped addresses.
const excluded = new BlockList();
for (const subnet of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16',
  '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24', '192.168.0.0/16',
  '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/3',
  '2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20',
]) {
  const [address, bits] = subnet.split('/');
  excluded.addSubnet(address, Number(bits), address.includes(':') ? 'ipv6' : 'ipv4');
}
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

function publicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !excluded.check(address, 'ipv4');
  return family === 6 && !address.includes('%') && globalV6.check(address, 'ipv6') && !excluded.check(address, 'ipv6');
}

async function download(url: URL, request: RevocationTransportRequest): Promise<RevocationTransportResponse> {
  const { signal, method, body, maxResponseBytes } = request;
  signal.throwIfAborted();
  const answers = await lookup(url.hostname, { all: true });
  signal.throwIfAborted();
  if (!answers.length || !answers.every(({ address }) => publicAddress(address)))
    throw new Error('Revocation endpoint requires public DNS addresses');

  // Use the vetted literal on a fresh socket. Keep the requested host for
  // HTTP routing, SNI and TLS certificate verification. No second lookup.
  const secure = url.protocol === 'https:';
  const options = {
    hostname: answers[0].address, port: url.port ? Number(url.port) : secure ? 443 : 80,
    path: url.pathname + url.search, method, agent: false as const, signal,
    headers: { ...request.headers, Host: url.host, 'Accept-Encoding': 'identity' },
  };
  return new Promise((resolve, reject) => {
    const receive = (response: IncomingMessage): void => {
      const encoding = response.headers['content-encoding'];
      if (response.statusCode !== 200 || (encoding && encoding !== 'identity') ||
          Number(response.headers['content-length']) > maxResponseBytes || signal.aborted) {
        response.destroy();
        reject(new Error('Unusable revocation response'));
        return;
      }
      // Discovery bounds the actual streamed bytes even without Content-Length.
      resolve({ status: response.statusCode, url: url.href, body: response });
    };
    const client = secure
      ? https({ ...options, servername: url.hostname, rejectUnauthorized: true }, receive)
      : http(options, receive);
    client.on('error', reject);
    client.end(body);
  });
}

/** Opt in to direct, origin-restricted OCSP and CRL requests in Node.
 * List exact origins. The transport checks DNS answers, connects to a checked
 * address and rejects redirects. Discovery supplies the shared deadline,
 * concurrency and response limits. Configure trust anchors separately. */
export function nodeRevocationDiscovery(
  options: Omit<RevocationDiscoveryOptions, 'transport'>,
): RevocationDiscoveryOptions {
  const allowedOrigins = [...options.allowedOrigins];
  const approve = revocationUrlPolicy(allowedOrigins, options.allowHttp);
  return {
    ...options, allowedOrigins,
    async transport(request) {
      const url = approve(request.url);
      if (!url) throw new Error('Revocation endpoint is outside the configured origins');
      return download(url, request);
    },
  };
}
