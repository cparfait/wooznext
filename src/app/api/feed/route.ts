import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { safeFetch } from '@/lib/safe-fetch';
import { feedImagePath } from '@/lib/feed-image';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const serviceId = req.nextUrl.searchParams.get('serviceId');
  if (!serviceId) {
    return NextResponse.json({ items: null });
  }

  const service = await prisma.service.findUnique({
    where: { id: serviceId },
    select: { feedUrl: true, feedActive: true },
  });

  if (!service?.feedUrl || !service.feedActive) {
    return NextResponse.json({ items: null });
  }

  try {
    const res = await safeFetch(service.feedUrl, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return NextResponse.json({ items: null });
    }

    // Cap the response at 1 MB to avoid memory exhaustion on a malicious or
    // misconfigured upstream feed.
    const MAX_FEED_SIZE = 1024 * 1024;
    const declared = Number(res.headers.get('content-length') ?? '0');
    if (declared > MAX_FEED_SIZE) {
      return NextResponse.json({ items: null });
    }
    const buffer = await res.arrayBuffer();
    if (buffer.byteLength > MAX_FEED_SIZE) {
      return NextResponse.json({ items: null });
    }
    const json = JSON.parse(new TextDecoder().decode(buffer));

    // Support array or object with common keys
    const rawItems = Array.isArray(json)
      ? json
      : json.items ?? json.data ?? json.results ?? json.articles ?? [];

    // Filter active items and normalize
    const items = rawItems
      .filter((item: Record<string, unknown>) => item.etat === undefined || item.etat === 1)
      .slice(0, 5)
      .map((item: Record<string, unknown>) => ({
        title: item.title ?? item.titre ?? item.name ?? item.nom ?? '',
        date: item.date ?? item.publicationDebut ?? item.published ?? item.pubDate ?? item.created ?? null,
        image: (() => {
          const raw = (item.image ?? item.imageUrl ?? item.thumbnail ?? item.photo ?? item.visuel ?? null) as unknown;
          if (typeof raw !== 'string' || !raw) return null;
          return feedImagePath(raw);
        })(),
        url: item.url ?? item.link ?? item.href ?? null,
        content: item.contenu ?? item.content ?? item.description ?? item.summary ?? null,
        category: item.codeActualite ?? item.category ?? item.categorie ?? null,
      }));

    return NextResponse.json({ items });
  } catch {
    return NextResponse.json({ items: null });
  }
}
