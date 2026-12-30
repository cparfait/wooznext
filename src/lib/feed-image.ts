import { createHmac, timingSafeEqual } from 'crypto';

function sign(url: string): string {
  return createHmac('sha256', process.env.NEXTAUTH_SECRET!)
    .update(`feed-image:${url}`)
    .digest('hex');
}

/** Proxy address for an image found in a feed. */
export function feedImagePath(url: string): string {
  return `/api/feed/image?url=${encodeURIComponent(url)}&sig=${sign(url)}`;
}

/** True only for addresses this server produced itself with `feedImagePath`. */
export function isSignedFeedImage(url: string, signature: string): boolean {
  const expected = Buffer.from(sign(url));
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
