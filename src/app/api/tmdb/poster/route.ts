import { NextRequest, NextResponse } from "next/server";

const SAFE_TMDB_PATH = /^\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i;

interface TmdbDetails {
  overview?: string;
  runtime?: number;
  poster_path?: string | null;
  genres?: { id: number; name: string }[];
  credits?: {
    crew?: { job?: string; name?: string }[];
  };
}

function resolveEffectiveTmdbKey(request: NextRequest): {
  apiKey: string;
  source: "server" | "client" | "none";
} {
  const serverKey = process.env.TMDB_API_KEY?.trim() ?? "";
  if (serverKey) {
    return { apiKey: serverKey, source: "server" };
  }
  const clientKey = request.headers.get("x-tmdb-key")?.trim() ?? "";
  if (clientKey) {
    return { apiKey: clientKey, source: "client" };
  }
  return { apiKey: "", source: "none" };
}

interface TmdbSearchRow {
  id: number;
  title?: string;
  release_date?: string;
  popularity?: number;
  poster_path?: string | null;
}

async function fetchTmdbJson<T>(
  pathWithQuery: string,
  apiKey: string
): Promise<{ data: T | null; status: number; retryAfterSec?: number; errMsg?: string }> {
  const isBearer = apiKey.startsWith("eyJ") || apiKey.length > 48;
  const separator = pathWithQuery.includes("?") ? "&" : "?";
  const url = isBearer
    ? `https://api.themoviedb.org/3${pathWithQuery}`
    : `https://api.themoviedb.org/3${pathWithQuery}${separator}api_key=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetch(url, {
      cache: "no-store",
      headers: isBearer
        ? { Authorization: `Bearer ${apiKey}`, Accept: "application/json" }
        : { Accept: "application/json" },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) {
      const retryRaw = res.headers.get("retry-after");
      const retryAfterSec = retryRaw ? Number(retryRaw) : undefined;
      return {
        data: null,
        status: res.status,
        retryAfterSec: Number.isFinite(retryAfterSec) ? retryAfterSec : undefined,
      };
    }
    return { data: (await res.json()) as T, status: res.status };
  } catch (err) {
    const msg =
      err instanceof Error
        ? `${err.message}${err.cause ? ` (${String(err.cause)})` : ""}`
        : String(err);
    return { data: null, status: 502, errMsg: msg };
  }
}

function pickBestSearchMatch(
  results: TmdbSearchRow[],
  targetYear: number | null
): number | null {
  if (!results.length) return null;
  if (targetYear === null) {
    const withPoster = results.find((r) => Boolean(r.poster_path));
    return (withPoster ?? results[0]).id;
  }
  let best = results[0];
  let bestScore = Infinity;
  for (const r of results.slice(0, 8)) {
    const rYear = r.release_date ? Number(r.release_date.slice(0, 4)) : NaN;
    const yearDiff = Number.isFinite(rYear) ? Math.abs(rYear - targetYear) : 6;
    const posterPenalty = r.poster_path ? 0 : 1.5;
    const popBonus = Math.min(0.8, (r.popularity ?? 0) / 100);
    const score = yearDiff + posterPenalty - popBonus;
    if (score < bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return best.id;
}

export async function GET(request: NextRequest) {
  const { apiKey, source } = resolveEffectiveTmdbKey(request);

  // 1. Lightweight status probe (server env preferred)
  if (request.nextUrl.searchParams.get("status") === "1") {
    return NextResponse.json(
      {
        configured: source === "server" || source === "client",
        serverConfigured: source === "server",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  // 2. Validate key endpoint (returns HTTP 401 cleanly when key is invalid)
  if (request.nextUrl.searchParams.get("validate") === "1") {
    if (!apiKey) {
      return NextResponse.json(
        { valid: false, error: "No TMDB key provided." },
        { status: 400 }
      );
    }
    const probe = await fetchTmdbJson<{ images?: unknown }>(
      "/configuration",
      apiKey
    );
    if (probe.status === 401) {
      return NextResponse.json(
        {
          valid: false,
          error:
            "TMDB rejected this key (HTTP 401 Unauthorized). Check your v3 API key or v4 Read Access Token.",
        },
        { status: 401 }
      );
    }
    if (!probe.data) {
      return NextResponse.json(
        {
          valid: false,
          error: `TMDB validation failed (HTTP ${probe.status})${probe.errMsg ? `: ${probe.errMsg}` : ". Please retry."}`,
        },
        { status: 502 }
      );
    }
    return NextResponse.json({ valid: true, source }, { status: 200 });
  }

  // 3. Direct image proxy mode: /api/tmdb/poster?path=/abc.jpg&size=w500|w780|w1280
  const rawPath = request.nextUrl.searchParams.get("path")?.trim();
  if (rawPath) {
    if (!SAFE_TMDB_PATH.test(rawPath)) {
      return NextResponse.json(
        { error: "Invalid TMDB poster path" },
        { status: 400 }
      );
    }

    const rawSize = request.nextUrl.searchParams.get("size")?.trim() ?? "w500";
    const safeSize =
      rawSize === "w342" || rawSize === "w780" || rawSize === "w1280"
        ? rawSize
        : "w500";

    try {
      const upstream = await fetch(
        `https://image.tmdb.org/t/p/${safeSize}${rawPath}`,
        {
          redirect: "follow",
          headers: {
            Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
          },
          signal: AbortSignal.timeout(9000),
        }
      );

      if (!upstream.ok) {
        return NextResponse.json(
          { error: `TMDB image returned ${upstream.status}` },
          { status: upstream.status >= 400 ? upstream.status : 502 }
        );
      }

      const contentType = upstream.headers.get("content-type") ?? "image/jpeg";
      if (!contentType.startsWith("image/")) {
        return NextResponse.json(
          { error: "Upstream response was not an image" },
          { status: 502 }
        );
      }

      const buffer = await upstream.arrayBuffer();
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
          "Access-Control-Allow-Origin": "*",
        },
      });
    } catch {
      return NextResponse.json(
        { error: "Failed to fetch TMDB poster image" },
        { status: 502 }
      );
    }
  }

  // 4. Metadata + poster path resolution mode
  if (!apiKey) {
    return NextResponse.json(
      {
        configured: false,
        tmdbId: null,
        posterPath: null,
        posterUrl: null,
        director: null,
        runtime: null,
        genres: [],
        synopsis: null,
      },
      { status: 200 }
    );
  }

  let tmdbId = request.nextUrl.searchParams.get("tmdbId")?.trim() || null;
  const title = request.nextUrl.searchParams.get("title")?.trim();
  const yearRaw = request.nextUrl.searchParams.get("year")?.trim();
  const targetYear =
    yearRaw && /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : null;

  if (!tmdbId && title) {
    const queries: string[] = [];
    if (targetYear !== null) {
      queries.push(`/search/movie?query=${encodeURIComponent(title)}&year=${targetYear}`);
      queries.push(`/search/movie?query=${encodeURIComponent(title)}&year=${targetYear - 1}`);
      queries.push(`/search/movie?query=${encodeURIComponent(title)}&year=${targetYear + 1}`);
    }
    queries.push(`/search/movie?query=${encodeURIComponent(title)}`);

    for (const qPath of queries) {
      const search = await fetchTmdbJson<{ results?: TmdbSearchRow[] }>(
        qPath,
        apiKey
      );
      if (search.status === 401) {
        return NextResponse.json(
          { error: "TMDB returned HTTP 401 Unauthorized" },
          { status: 401 }
        );
      }
      if (search.status === 429) {
        const headers: Record<string, string> = {};
        if (search.retryAfterSec) {
          headers["Retry-After"] = String(search.retryAfterSec);
        }
        return NextResponse.json(
          { error: "TMDB rate limited (429)" },
          { status: 429, headers }
        );
      }
      if (search.status >= 500) {
        return NextResponse.json(
          { error: `TMDB upstream error (${search.status})` },
          { status: 502 }
        );
      }
      const picked = pickBestSearchMatch(
        search.data?.results ?? [],
        targetYear
      );
      if (picked) {
        tmdbId = String(picked);
        break;
      }
    }
  }

  if (!tmdbId) {
    return NextResponse.json(
      {
        configured: true,
        tmdbId: null,
        posterPath: null,
        posterUrl: null,
        director: null,
        runtime: null,
        genres: [],
        synopsis: null,
      },
      { status: 200 }
    );
  }

  const detailsRes = await fetchTmdbJson<TmdbDetails>(
    `/movie/${encodeURIComponent(tmdbId)}?append_to_response=credits`,
    apiKey
  );
  if (detailsRes.status === 401) {
    return NextResponse.json(
      { error: "TMDB returned HTTP 401 Unauthorized" },
      { status: 401 }
    );
  }
  if (detailsRes.status === 429) {
    const headers: Record<string, string> = {};
    if (detailsRes.retryAfterSec) {
      headers["Retry-After"] = String(detailsRes.retryAfterSec);
    }
    return NextResponse.json(
      { error: "TMDB rate limited (429)" },
      { status: 429, headers }
    );
  }
  if (detailsRes.status >= 500) {
    return NextResponse.json(
      { error: `TMDB upstream error (${detailsRes.status})` },
      { status: 502 }
    );
  }

  const details = detailsRes.data;
  const posterPath = details?.poster_path ?? null;
  const reqSize = request.nextUrl.searchParams.get("size")?.trim();
  const imgSizeSuffix = reqSize === "w342" ? "&size=w342" : "";
  const posterUrl = posterPath
    ? `/api/tmdb/poster?path=${encodeURIComponent(posterPath)}${imgSizeSuffix}`
    : null;
  const director =
    details?.credits?.crew?.find((c) => c.job === "Director")?.name ?? null;
  const runtime =
    typeof details?.runtime === "number" && details.runtime > 0
      ? details.runtime
      : null;
  const genres = details?.genres?.map((g) => g.name).slice(0, 4) ?? [];
  const synopsis = details?.overview?.trim() || null;

  return NextResponse.json(
    {
      configured: true,
      tmdbId,
      posterPath,
      posterUrl,
      director,
      runtime,
      genres,
      synopsis,
    },
    {
      status: 200,
      headers: { "Cache-Control": "public, max-age=86400" },
    }
  );
}
