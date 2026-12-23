import { NextRequest, NextResponse } from "next/server";
import type { CollectionStats, LetterboxdList, MovieItem } from "@/types/movie";

const USERNAME_PATTERN = /^[a-zA-Z0-9_-]{1,40}$/;

function decodeEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function unwrapCdata(raw: string): string {
  return raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim();
}

function extractRawTag(block: string, tagName: string): string | null {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = block.match(
    new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i")
  );
  if (!match) return null;
  return unwrapCdata(match[1]);
}

function extractTag(block: string, tagName: string): string | null {
  const raw = extractRawTag(block, tagName);
  return raw ? decodeEntities(raw).trim() : null;
}

/**
 * Unescapes HTML entities inside <description> and extracts the exact <img src="...">
 * verbatim (including ?v=... query parameters) without ever guessing CDN URLs.
 */
function extractPosterFromDescription(rawDesc: string): string | null {
  const html = decodeEntities(unwrapCdata(rawDesc));
  const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (!match) return null;
  return decodeEntities(match[1]).trim();
}

function extractReviewSnippet(rawDesc: string): string | null {
  const html = decodeEntities(unwrapCdata(rawDesc));
  const withoutImgs = html.replace(/<p>\s*<img[^>]*>\s*<\/p>/gi, "");
  const text = decodeEntities(
    withoutImgs
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n")
      .replace(/<[^>]+>/g, "")
  )
    .replace(/\s+/g, " ")
    .trim();

  if (!text) return null;
  if (/^Watched on [A-Za-z]+ \d{1,2}, \d{4}\.?$/i.test(text)) {
    return null;
  }
  return text.slice(0, 420);
}

function extractListMoviesFromDescription(
  rawDesc: string,
  listId: string
): MovieItem[] {
  const html = decodeEntities(unwrapCdata(rawDesc));
  const links = [
    ...html.matchAll(
      /<a[^>]+href=["'](https?:\/\/letterboxd\.com\/[^"']*\/film\/[^"']+)["'][^>]*>([^<]+)<\/a>/gi
    ),
  ];
  const items: MovieItem[] = [];
  const seen = new Set<string>();
  for (const m of links) {
    const url = m[1].trim();
    const title = decodeEntities(m[2]).trim();
    if (!title || seen.has(url)) continue;
    seen.add(url);
    items.push({
      id: `${listId}-${items.length}`,
      title,
      year: null,
      memberRating: null,
      watchedDate: null,
      tmdbId: null,
      posterUrl: null,
      reviewSnippet: null,
      letterboxdUrl: url,
    });
  }
  return items;
}

function normalizeDate(raw: string | null): string | null {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    return raw.slice(0, 10);
  }
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString().slice(0, 10);
}

function parseTitleFallback(rawTitle: string): {
  title: string;
  year: number | null;
} {
  const strippedRating = rawTitle.replace(/\s+-\s+[★½]+$/, "").trim();
  const yearMatch = strippedRating.match(/^(.*?),\s*((?:19|20)\d{2})$/);
  if (yearMatch) {
    return {
      title: yearMatch[1].trim(),
      year: Number(yearMatch[2]),
    };
  }
  return { title: strippedRating, year: null };
}

function parseRssFeed(xml: string): {
  films: MovieItem[];
  lists: LetterboxdList[];
} {
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  const dedupedFilms = new Map<string, MovieItem>();
  const lists: LetterboxdList[] = [];

  for (const itemXml of itemMatches) {
    const guid = extractTag(itemXml, "guid") ?? "";

    // Separate letterboxd-list- items into Lists bucket instead of movies
    if (guid.includes("letterboxd-list-")) {
      const listTitle = extractTag(itemXml, "title") ?? "Letterboxd List";
      const listUrl = extractTag(itemXml, "link") ?? "https://letterboxd.com/";
      const rawDesc = extractRawTag(itemXml, "description") ?? "";
      const listFilms = extractListMoviesFromDescription(rawDesc, guid);
      const cleanDesc = extractReviewSnippet(rawDesc);

      lists.push({
        id: guid,
        title: listTitle,
        description: cleanDesc,
        url: listUrl,
        filmCount: listFilms.length || undefined,
        films: listFilms,
      });
      continue;
    }

    const rawFilmTitle = extractTag(itemXml, "letterboxd:filmTitle");
    const isMovieEntry =
      guid.includes("letterboxd-review-") ||
      guid.includes("letterboxd-watch-") ||
      Boolean(rawFilmTitle);
    if (!isMovieEntry) {
      continue;
    }

    const rawFilmYear = extractTag(itemXml, "letterboxd:filmYear");
    const fallbackTitle = parseTitleFallback(
      extractTag(itemXml, "title") ?? "Untitled"
    );

    const title = rawFilmTitle || fallbackTitle.title;
    const yearNum = rawFilmYear ? Number(rawFilmYear) : fallbackTitle.year;
    const year = Number.isFinite(yearNum) ? yearNum : null;

    const ratingRaw = extractTag(itemXml, "letterboxd:memberRating");
    const parsedRating = ratingRaw ? Number(ratingRaw) : null;
    const memberRating =
      parsedRating !== null && Number.isFinite(parsedRating) && parsedRating > 0
        ? parsedRating
        : null;

    const watchedDate = normalizeDate(
      extractTag(itemXml, "letterboxd:watchedDate") ??
        extractTag(itemXml, "pubDate")
    );
    const rewatchRaw = extractTag(itemXml, "letterboxd:rewatch");
    const tmdbId = extractTag(itemXml, "tmdb:movieId");
    const letterboxdUrl =
      extractTag(itemXml, "link") ?? "https://letterboxd.com/";

    const rawDesc = extractRawTag(itemXml, "description") ?? "";
    const posterUrl = extractPosterFromDescription(rawDesc);
    const reviewSnippet = extractReviewSnippet(rawDesc);

    const dedupeKey = tmdbId
      ? `tmdb:${tmdbId}`
      : `${title.toLowerCase()}::${year ?? ""}`;

    const entry: MovieItem = {
      id: guid || dedupeKey,
      title,
      year,
      memberRating,
      watchedDate,
      tmdbId: tmdbId || null,
      posterUrl,
      reviewSnippet,
      letterboxdUrl,
      isWatched: true,
      isRewatch: rewatchRaw?.toLowerCase() === "yes",
    };

    const existing = dedupedFilms.get(dedupeKey);
    if (!existing) {
      dedupedFilms.set(dedupeKey, entry);
      continue;
    }

    const existingDate = existing.watchedDate ?? "";
    const nextDate = entry.watchedDate ?? "";
    if (nextDate >= existingDate) {
      dedupedFilms.set(dedupeKey, {
        ...existing,
        ...entry,
        memberRating: entry.memberRating ?? existing.memberRating,
        reviewSnippet: entry.reviewSnippet ?? existing.reviewSnippet,
        posterUrl: entry.posterUrl ?? existing.posterUrl,
      });
    }
  }

  return {
    films: Array.from(dedupedFilms.values()),
    lists,
  };
}

/**
 * Safely checks public /films/ and /watchlist/ HTML pages without hanging or crashing
 * if Cloudflare returns 403 or omits film cards.
 */
async function tryFetchPublicPageSlugs(
  username: string,
  subpath: "films" | "watchlist"
): Promise<MovieItem[]> {
  try {
    const res = await fetch(
      `https://letterboxd.com/${encodeURIComponent(username)}/${subpath}/`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml",
        },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!res.ok) {
      return [];
    }
    const html = await res.text();
    const matches = [
      ...html.matchAll(
        /data-film-name="([^"]+)"[^>]*?(?:data-film-release-year="(\d{4})")?[^>]*?data-target-link="([^"]+)"/gi
      ),
    ];
    return matches.map((m, idx) => {
      const title = decodeEntities(m[1]).trim();
      const year = m[2] ? Number(m[2]) : null;
      const path = m[3].trim();
      return {
        id: `public-${subpath}-${idx}-${path}`,
        title,
        year,
        memberRating: null,
        watchedDate: null,
        tmdbId: null,
        posterUrl: null,
        reviewSnippet: null,
        letterboxdUrl: path.startsWith("http")
          ? path
          : `https://letterboxd.com${path}`,
        isWatched: subpath === "films",
        inWatchlist: subpath === "watchlist",
      };
    });
  } catch {
    return [];
  }
}

interface TmdbMovieDetails {
  overview?: string;
  runtime?: number;
  poster_path?: string | null;
  genres?: { id: number; name: string }[];
  credits?: {
    crew?: { job?: string; name?: string }[];
  };
}

async function fetchTmdbJson<T>(
  pathWithQuery: string,
  apiKey: string
): Promise<T | null> {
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
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function enrichWithTmdb(
  films: MovieItem[],
  apiKey: string
): Promise<{ films: MovieItem[]; enriched: boolean }> {
  if (!apiKey.trim() || films.length === 0) {
    return { films, enriched: false };
  }

  let anyEnriched = false;
  const limit = Math.min(films.length, 28);
  const head = await Promise.all(
    films.slice(0, limit).map(async (film) => {
      let tmdbId = film.tmdbId;

      if (!tmdbId) {
        const yearParam = film.year ? `&year=${film.year}` : "";
        const searchData = await fetchTmdbJson<{
          results?: { id: number }[];
        }>(
          `/search/movie?query=${encodeURIComponent(film.title)}${yearParam}`,
          apiKey
        );
        const firstId = searchData?.results?.[0]?.id;
        if (firstId) {
          tmdbId = String(firstId);
        }
      }

      if (!tmdbId) return film;

      const details = await fetchTmdbJson<TmdbMovieDetails>(
        `/movie/${encodeURIComponent(tmdbId)}?append_to_response=credits`,
        apiKey
      );
      if (!details) return film;

      anyEnriched = true;
      const director =
        details.credits?.crew?.find((c) => c.job === "Director")?.name ??
        film.director ??
        null;
      const highResPoster = details.poster_path
        ? `/api/tmdb/poster?path=${encodeURIComponent(details.poster_path)}`
        : film.posterUrl;

      return {
        ...film,
        tmdbId,
        posterUrl: highResPoster,
        synopsis: details.overview || film.synopsis || null,
        runtime:
          typeof details.runtime === "number" && details.runtime > 0
            ? details.runtime
            : film.runtime ?? null,
        director,
        genres:
          details.genres?.map((g) => g.name).slice(0, 4) ?? film.genres ?? [],
      };
    })
  );

  return {
    films: [...head, ...films.slice(limit)],
    enriched: anyEnriched,
  };
}

export async function GET(request: NextRequest) {
  const rawUsername = request.nextUrl.searchParams.get("username")?.trim() ?? "";
  const username = rawUsername.replace(/^@/, "");

  if (!username || !USERNAME_PATTERN.test(username)) {
    return NextResponse.json(
      {
        error:
          "Please enter a valid Letterboxd username (letters, numbers, hyphens, or underscores).",
      },
      { status: 400 }
    );
  }

  const rssUrl = `https://letterboxd.com/${encodeURIComponent(username)}/rss/`;

  try {
    const [rssResponse, publicFilms, publicWatchlist] = await Promise.all([
      fetch(rssUrl, {
        headers: {
          "User-Agent": "VideoStoreWeb/1.0 (+https://letterboxd.com)",
          Accept: "application/rss+xml, application/xml, text/xml;q=0.9",
        },
        signal: AbortSignal.timeout(10000),
      }),
      tryFetchPublicPageSlugs(username, "films"),
      tryFetchPublicPageSlugs(username, "watchlist"),
    ]);

    if (rssResponse.status === 404) {
      return NextResponse.json(
        {
          error: `No public Letterboxd profile found for "@${username}". Check the spelling or import your Letterboxd ZIP / CSV.`,
        },
        { status: 404 }
      );
    }

    if (rssResponse.status === 429) {
      return NextResponse.json(
        {
          error:
            "Letterboxd is temporarily rate-limiting requests. Please wait a moment and retry, or import your Letterboxd ZIP / CSV.",
        },
        { status: 429 }
      );
    }

    if (!rssResponse.ok) {
      return NextResponse.json(
        {
          error: `Letterboxd returned status ${rssResponse.status} for "@${username}".`,
        },
        { status: 502 }
      );
    }

    const xml = await rssResponse.text();
    const { films: rssFilms, lists } = parseRssFeed(xml);

    // Merge optional public /films/ and /watchlist/ entries if available
    const mergedMap = new Map<string, MovieItem>();
    const keyOf = (f: MovieItem) =>
      f.tmdbId ? `tmdb:${f.tmdbId}` : `${f.title.toLowerCase()}::${f.year ?? ""}`;

    for (const f of rssFilms) {
      mergedMap.set(keyOf(f), f);
    }
    for (const f of [...publicFilms, ...publicWatchlist]) {
      const k = keyOf(f);
      const existing = mergedMap.get(k);
      if (!existing) {
        mergedMap.set(k, f);
      } else {
        mergedMap.set(k, {
          ...existing,
          isWatched: existing.isWatched || f.isWatched,
          inWatchlist: existing.inWatchlist || f.inWatchlist,
        });
      }
    }

    const combinedFilms = Array.from(mergedMap.values());
    if (combinedFilms.length === 0 && lists.length === 0) {
      return NextResponse.json(
        {
          error: `"@${username}" has no public diary watches or film reviews in their RSS feed yet.`,
        },
        { status: 422 }
      );
    }

    const tmdbKey =
      process.env.TMDB_API_KEY?.trim() ||
      request.headers.get("x-tmdb-key")?.trim() ||
      "";
    const { films, enriched } = await enrichWithTmdb(combinedFilms, tmdbKey);

    const stats: CollectionStats = {
      watchedCount: films.filter((f) => f.isWatched !== false).length,
      diaryCount: films.filter((f) => Boolean(f.watchedDate)).length,
      watchlistCount: films.filter((f) => f.inWatchlist).length,
      likesCount: films.filter((f) => f.isLiked).length,
      listsCount: lists.length,
    };

    return NextResponse.json(
      {
        username,
        films,
        lists,
        source: "letterboxd",
        enrichedWithTmdb: enriched,
        tmdbConfigured: Boolean(tmdbKey),
        stats,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, max-age=120",
        },
      }
    );
  } catch (err) {
    const message =
      err instanceof Error && err.name === "TimeoutError"
        ? "Timed out connecting to Letterboxd. Please retry or import your Letterboxd ZIP / CSV."
        : "Could not reach Letterboxd right now. Please retry or import your Letterboxd ZIP / CSV.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
