"use client";

import { normalizeCanonicalTitle } from "@/lib/letterboxdImport";
import type { LetterboxdList, MovieItem } from "@/types/movie";

function normalizeFilmSlug(uri?: string): string | null {
  if (!uri) return null;
  const trimmed = uri.trim().toLowerCase().replace(/\/+$/, "");
  if (!trimmed) return null;
  const match = trimmed.match(/\/film\/([^/?#]+)/);
  if (match) return `film:${match[1]}`;
  return null;
}

function normalizeTitleYear(title: string, year: number | null): string {
  return `${normalizeCanonicalTitle(title, false)}|${year ?? ""}`;
}

function normalizeArticleFreeYear(title: string, year: number | null): string {
  return `${normalizeCanonicalTitle(title, true)}|${year ?? ""}`;
}

/**
 * Merges newly logged RSS watches/reviews into an existing base library
 * (e.g. a permanent IndexedDB ZIP export), preserving all older watched films,
 * never overwriting real ratings with blank, and keeping lists strictly separate.
 */
export function mergeRssIntoLibrary(
  baseFilms: MovieItem[],
  baseLists: LetterboxdList[],
  rssFilms: MovieItem[],
  rssLists: LetterboxdList[]
): {
  films: MovieItem[];
  lists: LetterboxdList[];
  addedFilmsCount: number;
} {
  const merged = [...baseFilms];
  const bySlug = new Map<string, number>();
  const byTitleYear = new Map<string, number>();
  const byArticleFree = new Map<string, number>();

  merged.forEach((film, idx) => {
    const slugKey = normalizeFilmSlug(film.letterboxdUrl);
    if (slugKey) bySlug.set(slugKey, idx);
    byTitleYear.set(normalizeTitleYear(film.title, film.year), idx);
    if (film.year !== null) {
      byArticleFree.set(normalizeArticleFreeYear(film.title, film.year), idx);
    }
  });

  let addedFilmsCount = 0;

  for (const rssFilm of rssFilms) {
    const slugKey = normalizeFilmSlug(rssFilm.letterboxdUrl);
    const tyKey = normalizeTitleYear(rssFilm.title, rssFilm.year);
    const afKey = normalizeArticleFreeYear(rssFilm.title, rssFilm.year);

    const existingIdx =
      (slugKey ? bySlug.get(slugKey) : undefined) ??
      byTitleYear.get(tyKey) ??
      (rssFilm.year !== null ? byArticleFree.get(afKey) : undefined);

    if (existingIdx === undefined) {
      const nextIdx = merged.length;
      merged.push({
        ...rssFilm,
        isWatched: true,
        earliestWatchedDate: rssFilm.watchedDate ?? null,
        watchHistory: rssFilm.watchedDate
          ? [
              {
                date: rssFilm.watchedDate,
                rating: rssFilm.memberRating,
                isRewatch: rssFilm.isRewatch,
                review: rssFilm.reviewSnippet,
              },
            ]
          : undefined,
      });
      if (slugKey) bySlug.set(slugKey, nextIdx);
      byTitleYear.set(tyKey, nextIdx);
      if (rssFilm.year !== null) byArticleFree.set(afKey, nextIdx);
      addedFilmsCount++;
      continue;
    }

    const existing = merged[existingIdx];
    const nextDate = rssFilm.watchedDate ?? "";
    const prevDate = existing.watchedDate ?? "";
    const mergedRating =
      rssFilm.memberRating !== null && rssFilm.memberRating > 0
        ? rssFilm.memberRating
        : existing.memberRating;

    const history = existing.watchHistory ? [...existing.watchHistory] : [];
    if (
      rssFilm.watchedDate &&
      !history.some(
        (w) =>
          w.date === rssFilm.watchedDate &&
          Boolean(w.isRewatch) === Boolean(rssFilm.isRewatch)
      )
    ) {
      history.push({
        date: rssFilm.watchedDate,
        rating: rssFilm.memberRating,
        isRewatch: rssFilm.isRewatch,
        review: rssFilm.reviewSnippet,
      });
      history.sort((a, b) => b.date.localeCompare(a.date));
    }

    merged[existingIdx] = {
      ...existing,
      tmdbId: existing.tmdbId ?? rssFilm.tmdbId,
      posterUrl: existing.posterUrl ?? rssFilm.posterUrl,
      memberRating: mergedRating,
      watchedDate:
        nextDate && (!prevDate || nextDate >= prevDate)
          ? rssFilm.watchedDate
          : existing.watchedDate,
      earliestWatchedDate:
        existing.earliestWatchedDate ??
        existing.watchedDate ??
        rssFilm.watchedDate,
      watchHistory: history.length > 0 ? history : existing.watchHistory,
      reviewSnippet: rssFilm.reviewSnippet ?? existing.reviewSnippet,
      isWatched: existing.isWatched || rssFilm.isWatched !== false,
      isRewatch: existing.isRewatch || rssFilm.isRewatch || history.length > 1,
      director: existing.director ?? rssFilm.director,
      runtime: existing.runtime ?? rssFilm.runtime,
      genres: existing.genres?.length ? existing.genres : rssFilm.genres,
      synopsis: existing.synopsis ?? rssFilm.synopsis,
    };
  }

  // Merge unique lists by URL or title
  const mergedLists = [...baseLists];
  const seenListKeys = new Set(
    mergedLists.map((l) => `${l.title.toLowerCase()}::${l.url.toLowerCase()}`)
  );
  for (const l of rssLists) {
    const key = `${l.title.toLowerCase()}::${l.url.toLowerCase()}`;
    if (!seenListKeys.has(key)) {
      seenListKeys.add(key);
      mergedLists.push(l);
    }
  }

  return { films: merged, lists: mergedLists, addedFilmsCount };
}
