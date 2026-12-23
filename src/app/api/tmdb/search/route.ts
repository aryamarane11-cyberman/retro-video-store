import { NextRequest, NextResponse } from "next/server";

interface TmdbSearchApiRow {
  id: number;
  title?: string;
  release_date?: string;
  poster_path?: string | null;
  overview?: string;
  popularity?: number;
}

export interface TmdbSearchResultItem {
  tmdbId: string;
  title: string;
  year: number | null;
  posterPath: string | null;
  posterUrl: string | null;
  synopsis: string | null;
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const searchCache = new Map<
  string,
  { expiresAt: number; items: TmdbSearchResultItem[] }
>();

function resolveEffectiveTmdbKey(request: NextRequest): string {
  const serverKey = process.env.TMDB_API_KEY?.trim() ?? "";
  if (serverKey) return serverKey;
  return request.headers.get("x-tmdb-key")?.trim() ?? "";
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (!q || q.length > 120) {
    return NextResponse.json(
      { error: "Provide a movie search query (1–120 characters).", items: [] },
      { status: 400 }
    );
  }

  const apiKey = resolveEffectiveTmdbKey(request);
  if (!apiKey) {
    return NextResponse.json(
      {
        configured: false,
        error: "TMDB key is not configured on the server or in-app.",
        items: [] as TmdbSearchResultItem[],
      },
      { status: 200 }
    );
  }

  const cacheKey = q.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return NextResponse.json(
      { configured: true, items: cached.items },
      { status: 200, headers: { "Cache-Control": "public, max-age=300" } }
    );
  }

  const isBearer = apiKey.startsWith("eyJ") || apiKey.length > 48;
  const endpoint = `/search/movie?query=${encodeURIComponent(q)}&include_adult=false&language=en-US&page=1`;
  const url = isBearer
    ? `https://api.themoviedb.org/3${endpoint}`
    : `https://api.themoviedb.org/3${endpoint}&api_key=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetch(url, {
      cache: "no-store",
      headers: isBearer
        ? { Authorization: `Bearer ${apiKey}`, Accept: "application/json" }
        : { Accept: "application/json" },
      signal: AbortSignal.timeout(7000),
    });

    if (res.status === 401) {
      return NextResponse.json(
        { configured: true, error: "TMDB returned HTTP 401 Unauthorized.", items: [] },
        { status: 401 }
      );
    }
    if (res.status === 429) {
      const retryAfter = res.headers.get("retry-after");
      return NextResponse.json(
        { configured: true, error: "TMDB rate limited (429). Please retry.", items: [] },
        { status: 429, headers: retryAfter ? { "Retry-After": retryAfter } : {} }
      );
    }
    if (!res.ok) {
      return NextResponse.json(
        { configured: true, error: `TMDB search error (${res.status}).`, items: [] },
        { status: 502 }
      );
    }

    const data = (await res.json()) as { results?: TmdbSearchApiRow[] };
    const items: TmdbSearchResultItem[] = (data.results ?? [])
      .slice(0, 8)
      .map((row) => {
        const yearStr = row.release_date?.slice(0, 4);
        const yearNum = yearStr && /^\d{4}$/.test(yearStr) ? Number(yearStr) : null;
        const posterPath = row.poster_path ?? null;
        return {
          tmdbId: String(row.id),
          title: row.title?.trim() || "Untitled",
          year: yearNum,
          posterPath,
          posterUrl: posterPath
            ? `/api/tmdb/poster?path=${encodeURIComponent(posterPath)}&size=w500`
            : null,
          synopsis: row.overview?.trim() || null,
        };
      });

    searchCache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      items,
    });

    return NextResponse.json(
      { configured: true, items },
      { status: 200, headers: { "Cache-Control": "public, max-age=300" } }
    );
  } catch {
    return NextResponse.json(
      { configured: true, error: "Network error reaching TMDB search.", items: [] },
      { status: 502 }
    );
  }
}
