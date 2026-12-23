import { NextRequest, NextResponse } from "next/server";

export interface UpcomingBannerMovie {
  id: string;
  title: string;
  releaseDate: string;
  posterPath: string | null;
  backdropPath: string | null;
  posterUrl: string | null;
  backdropUrl: string | null;
  popularity: number;
}

interface TmdbMovieRow {
  id: number;
  title?: string;
  release_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  popularity?: number;
}

interface TmdbListResponse {
  results?: TmdbMovieRow[];
}

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
let serverCache: {
  expiresAt: number;
  items: UpcomingBannerMovie[];
  today: string;
} | null = null;

function resolveEffectiveTmdbKey(request: NextRequest): {
  apiKey: string;
  fromServerEnv: boolean;
} {
  const serverKey = process.env.TMDB_API_KEY?.trim() ?? "";
  if (serverKey) {
    return { apiKey: serverKey, fromServerEnv: true };
  }
  const clientKey = request.headers.get("x-tmdb-key")?.trim() ?? "";
  return { apiKey: clientKey, fromServerEnv: false };
}

async function fetchTmdbList(
  endpoint: string,
  apiKey: string
): Promise<{ data: TmdbListResponse | null; status: number; errorBody?: string }> {
  const isBearer = apiKey.startsWith("eyJ") || apiKey.length > 48;
  const separator = endpoint.includes("?") ? "&" : "?";
  const url = isBearer
    ? `https://api.themoviedb.org/3${endpoint}`
    : `https://api.themoviedb.org/3${endpoint}${separator}api_key=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetch(url, {
      cache: "no-store",
      headers: isBearer
        ? { Authorization: `Bearer ${apiKey}`, Accept: "application/json" }
        : { Accept: "application/json" },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) {
      const errorBody = await res.text().catch(() => "");
      return { data: null, status: res.status, errorBody: errorBody.slice(0, 300) };
    }
    return { data: (await res.json()) as TmdbListResponse, status: res.status };
  } catch (err) {
    return {
      data: null,
      status: 502,
      errorBody: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function GET(request: NextRequest) {
  const { apiKey, fromServerEnv } = resolveEffectiveTmdbKey(request);
  if (!apiKey) {
    return NextResponse.json(
      { source: "missing_key" as const, items: [] as UpcomingBannerMovie[] },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const futureLimit = new Date(Date.now() + 365 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  if (
    fromServerEnv &&
    serverCache &&
    serverCache.today === today &&
    Date.now() < serverCache.expiresAt
  ) {
    return NextResponse.json(
      { source: "tmdb" as const, items: serverCache.items },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, max-age=3600, s-maxage=21600",
        },
      }
    );
  }

  const discoverPath =
    `/discover/movie?include_adult=false&include_video=false&language=en-US` +
    `&sort_by=popularity.desc&with_release_type=2|3` +
    `&primary_release_date.gte=${today}&primary_release_date.lte=${futureLimit}&page=1`;

  const discoverRes = await fetchTmdbList(discoverPath, apiKey);
  if (discoverRes.status >= 400 && !discoverRes.data) {
    return NextResponse.json(
      {
        source: "error" as const,
        errorStatus: discoverRes.status,
        errorBody: discoverRes.errorBody ?? "",
        items: [] as UpcomingBannerMovie[],
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const seenIds = new Set<number>();
  const collected: UpcomingBannerMovie[] = [];

  const appendFutureRows = (rows: TmdbMovieRow[] | undefined) => {
    if (!rows) return;
    // Prefer popular entries that have BOTH poster and backdrop
    const sorted = [...rows].sort((a, b) => {
      const aBoth = a.poster_path && a.backdrop_path ? 1 : 0;
      const bBoth = b.poster_path && b.backdrop_path ? 1 : 0;
      if (aBoth !== bBoth) return bBoth - aBoth;
      return (b.popularity ?? 0) - (a.popularity ?? 0);
    });

    for (const row of sorted) {
      if (collected.length >= 14) break;
      if (!row.title || seenIds.has(row.id)) continue;
      if (!row.poster_path && !row.backdrop_path) continue;
      const rDate = row.release_date ?? "";
      if (!rDate || rDate < today) continue;

      seenIds.add(row.id);
      collected.push({
        id: `tmdb-upcoming-${row.id}`,
        title: row.title,
        releaseDate: rDate,
        posterPath: row.poster_path ?? null,
        backdropPath: row.backdrop_path ?? null,
        posterUrl: row.poster_path
          ? `/api/tmdb/poster?path=${encodeURIComponent(row.poster_path)}&size=w500`
          : null,
        backdropUrl: row.backdrop_path
          ? `/api/tmdb/poster?path=${encodeURIComponent(row.backdrop_path)}&size=w1280`
          : null,
        popularity: row.popularity ?? 0,
      });
    }
  };

  appendFutureRows(discoverRes.data?.results);

  // Merge strictly future-dated entries from /movie/upcoming if needed to reach 10–14
  if (collected.length < 12) {
    const [up1, up2] = await Promise.all([
      fetchTmdbList("/movie/upcoming?language=en-US&page=1", apiKey),
      fetchTmdbList("/movie/upcoming?language=en-US&page=2", apiKey),
    ]);
    appendFutureRows(up1.data?.results);
    appendFutureRows(up2.data?.results);
  }

  if (collected.length === 0) {
    return NextResponse.json(
      { source: "error" as const, items: [] as UpcomingBannerMovie[] },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (fromServerEnv) {
    serverCache = {
      expiresAt: Date.now() + SIX_HOURS_MS,
      items: collected,
      today,
    };
  }

  return NextResponse.json(
    { source: "tmdb" as const, items: collected },
    {
      status: 200,
      headers: {
        "Cache-Control": fromServerEnv
          ? "public, max-age=3600, s-maxage=21600"
          : "no-store",
      },
    }
  );
}
