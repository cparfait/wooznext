import { lookup } from 'dns/promises';
import { isIP } from 'net';

const MAX_REDIRECTS = 3;

/** Loopback, private, link-local and otherwise non-public addresses. */
export function isPrivateAddress(address: string): boolean {
  const ip = address.toLowerCase();

  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }

  // "::" covers ::1, :: and IPv4-mapped addresses (::ffff:127.0.0.1)
  return /^(::|f[cd]|fe[89ab]|ff)/.test(ip);
}

async function assertPublicHttps(url: URL): Promise<void> {
  if (url.protocol !== 'https:') throw new Error('Only HTTPS is allowed');

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const addresses = isIP(host)
    ? [host]
    : (await lookup(host, { all: true })).map((a) => a.address);

  if (addresses.length === 0 || addresses.some(isPrivateAddress)) {
    throw new Error('Address not allowed');
  }
}

/**
 * Fetches a public HTTPS URL. Redirects are followed one by one, and each target
 * is checked, so a public site cannot send the server to the internal network.
 * Throws if any address is not allowed.
 */
export async function safeFetch(raw: string, init: RequestInit = {}): Promise<Response> {
  let url = new URL(raw);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHttps(url);
    const res = await fetch(url, { ...init, redirect: 'manual' });

    const location = res.headers.get('location');
    if (res.status < 300 || res.status >= 400 || !location) return res;
    url = new URL(location, url);
  }

  throw new Error('Too many redirects');
}
