import { NextRequest, NextResponse } from 'next/server';
import { safeFetch } from '@/lib/safe-fetch';
import { isSignedFeedImage } from '@/lib/feed-image';

export const dynamic = 'force-dynamic';

const ALLOWED_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get('url');
  const signature = req.nextUrl.searchParams.get('sig');

  // Only images listed by a configured feed: otherwise anyone could use this
  // server as a relay.
  if (!url || !signature || !isSignedFeedImage(url, signature)) {
    return new NextResponse(null, { status: 400 });
  }

  try {
    const res = await safeFetch(url, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'image/*' },
    });

    if (!res.ok) {
      return new NextResponse(null, { status: 502 });
    }

    const contentType = res.headers.get('content-type')?.split(';')[0].trim() ?? '';
    if (!ALLOWED_CONTENT_TYPES.includes(contentType)) {
      return new NextResponse(null, { status: 415 });
    }

    const buffer = await res.arrayBuffer();
    if (buffer.byteLength > MAX_SIZE) {
      return new NextResponse(null, { status: 413 });
    }

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
