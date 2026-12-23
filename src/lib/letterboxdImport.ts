"use client";

import JSZip from "jszip";
import type {
  CollectionStats,
  ImportAuditCounts,
  LetterboxdList,
  MovieItem,
  WatchEvent,
} from "@/types/movie";

/**
 * RFC-4180 compliant CSV parser handling quoted commas, newlines, UTF-8 accents, and CRLF/LF.
 */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r") {
      if (clean[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

function rowsToObjects(rows: string[][]): Record<string, string>[] {
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const result: Record<string, string>[] = [];
  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? "";
    });
    result.push(obj);
  }
  return result;
}

/**
 * Only returns a canonical slug when the URL is a /film/<slug> link.
 * Intentionally ignores boxd.it shortlinks for cross-file dedupe because watched.csv
 * carries film shortlinks while diary.csv/reviews.csv carry entry shortlinks.
 */
function normalizeFilmSlug(uri?: string): string | null {
  if (!uri) return null;
  const trimmed = uri.trim().toLowerCase().replace(/\/+$/, "");
  if (!trimmed) return null;
  const filmSlug = trimmed.match(/\/film\/([^/?#]+)/);
  if (filmSlug) return `film:${filmSlug[1]}`;
  return null;
}

export function normalizeCanonicalTitle(title: string, stripLeadingArticle = false): string {
  let normalized = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (stripLeadingArticle) {
    normalized = normalized.replace(/^(the|a|an)\s+/i, "").trim();
  }
  return normalized;
}

export function normalizeTitleYearKey(title: string, year: number | null): string {
  return `${normalizeCanonicalTitle(title, false)}|${year ?? ""}`;
}

function normalizeArticleFreeKey(title: string, year: number | null): string {
  return `${normalizeCanonicalTitle(title, true)}|${year ?? ""}`;
}

function parseYear(raw?: string): number | null {
  if (!raw) return null;
  const n = Number(raw.trim());
  return Number.isFinite(n) && n >= 1880 && n <= 2100 ? n : null;
}

function parseRating(raw?: string): number | null {
  if (!raw || !raw.trim()) return null;
  const n = Number(raw.trim());
  return Number.isFinite(n) && n > 0 && n <= 5 ? n : null;
}

function mergeWatchEvents(
  existing: WatchEvent[] | undefined,
  incoming: WatchEvent | undefined
): WatchEvent[] | undefined {
  if (!incoming || !incoming.date) return existing;
  const list = existing ? [...existing] : [];
  const dupIdx = list.findIndex(
    (w) => w.date === incoming.date && Boolean(w.isRewatch) === Boolean(incoming.isRewatch)
  );
  if (dupIdx === -1) {
    list.push(incoming);
  } else {
    list[dupIdx] = {
      date: incoming.date,
      rating: incoming.rating ?? list[dupIdx].rating,
      isRewatch: list[dupIdx].isRewatch || incoming.isRewatch,
      review: incoming.review ?? list[dupIdx].review,
    };
  }
  list.sort((a, b) => b.date.localeCompare(a.date));
  return list;
}

function parseListCsv(
  fileName: string,
  csvText: string
): LetterboxdList | null {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return null;

  let listTitle = fileName
    .replace(/^lists\//i, "")
    .replace(/\.csv$/i, "")
    .replace(/[-_]+/g, " ");
  let listUrl = "https://letterboxd.com/";
  let listDescription: string | null = null;

  let tableStartIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const lower = rows[i].map((c) => c.toLowerCase());
    if (lower.includes("position") && lower.includes("name")) {
      tableStartIdx = i;
      break;
    }
    if (lower.includes("name") && lower.includes("url") && i + 1 < rows.length) {
      const metaRow = rows[i + 1];
      const nameIdx = lower.indexOf("name");
      const urlIdx = lower.indexOf("url");
      const descIdx = lower.indexOf("description");
      if (metaRow[nameIdx]) listTitle = metaRow[nameIdx];
      if (urlIdx >= 0 && metaRow[urlIdx]) listUrl = metaRow[urlIdx];
      if (descIdx >= 0 && metaRow[descIdx]) listDescription = metaRow[descIdx];
    }
  }

  if (tableStartIdx === -1) return null;

  const listObjs = rowsToObjects(rows.slice(tableStartIdx));
  const listFilms: MovieItem[] = [];
  for (const row of listObjs) {
    const title = row["Name"]?.trim();
    if (!title) continue;
    const year = parseYear(row["Year"]);
    const url = row["URL"]?.trim() || "https://letterboxd.com/";
    listFilms.push({
      id: `list-${fileName}-${normalizeTitleYearKey(title, year)}`,
      title,
      year,
      memberRating: null,
      watchedDate: null,
      tmdbId: null,
      posterUrl: null,
      reviewSnippet: row["Description"]?.trim() || null,
      letterboxdUrl: url,
    });
  }

  if (listFilms.length === 0) return null;

  return {
    id: `export-list-${fileName}`,
    title: listTitle,
    description: listDescription,
    url: listUrl,
    filmCount: listFilms.length,
    films: listFilms,
  };
}

export interface ImportedLetterboxdData {
  username: string;
  films: MovieItem[];
  lists: LetterboxdList[];
  stats: CollectionStats;
  audit: ImportAuditCounts;
}

export async function parseLetterboxdImportFiles(
  fileList: FileList | File[]
): Promise<ImportedLetterboxdData> {
  const files = Array.from(fileList);
  const csvMap = new Map<string, string>();
  let detectedUsername = "letterboxd-export";

  for (const file of files) {
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith(".zip")) {
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      const entries = Object.entries(zip.files);
      for (const [entryPath, zipEntry] of entries) {
        if (zipEntry.dir) continue;
        const normalizedPath = entryPath
          .replace(/\\/g, "/")
          .replace(/^[^/]*letterboxd[^/]*\//i, "")
          .toLowerCase();
        if (normalizedPath.endsWith(".csv")) {
          csvMap.set(normalizedPath, await zipEntry.async("string"));
        }
      }
    } else if (lowerName.endsWith(".csv")) {
      csvMap.set(lowerName, await file.text());
    }
  }

  if (csvMap.size === 0) {
    throw new Error(
      "No Letterboxd CSV files found. Choose a Letterboxd export .zip or .csv files (watched.csv, diary.csv, ratings.csv, watchlist.csv)."
    );
  }

  const findCsv = (suffix: string): string | undefined => {
    if (csvMap.has(suffix)) return csvMap.get(suffix);
    for (const [k, v] of csvMap.entries()) {
      if (k.endsWith(`/${suffix}`) || k === suffix) return v;
    }
    return undefined;
  };

  const profileCsv = findCsv("profile.csv");
  if (profileCsv) {
    const profileObjs = rowsToObjects(parseCsvRows(profileCsv));
    const userField = profileObjs[0]?.["Username"]?.trim();
    if (userField) detectedUsername = userField;
  }

  const filmMap = new Map<string, MovieItem>();
  const slugToKey = new Map<string, string>();
  const titleYearToKey = new Map<string, string>();
  const articleFreeToKey = new Map<string, string>();
  let diaryCount = 0;

  const audit: ImportAuditCounts = {
    watchedCsvRows: 0,
    diaryCsvRows: 0,
    ratingsCsvRows: 0,
    reviewsCsvRows: 0,
    likesCsvRows: 0,
    watchlistCsvRows: 0,
    uniqueTotal: 0,
    watchedTotal: 0,
    ratedTotal: 0,
    unratedTotal: 0,
  };

  const upsertFilm = (
    title: string,
    year: number | null,
    uri: string,
    patch: Partial<MovieItem> & { watchEvent?: WatchEvent }
  ) => {
    const filmSlug = normalizeFilmSlug(uri);
    const tyKey = normalizeTitleYearKey(title, year);
    const afKey = normalizeArticleFreeKey(title, year);

    let canonicalKey =
      (filmSlug ? slugToKey.get(filmSlug) : undefined) ??
      titleYearToKey.get(tyKey) ??
      (year !== null ? articleFreeToKey.get(afKey) : undefined);

    if (!canonicalKey) {
      canonicalKey = tyKey || filmSlug || title.toLowerCase();
    }

    if (filmSlug) slugToKey.set(filmSlug, canonicalKey);
    titleYearToKey.set(tyKey, canonicalKey);
    if (year !== null) articleFreeToKey.set(afKey, canonicalKey);

    const existing = filmMap.get(canonicalKey);
    if (!existing) {
      const watchHistory = mergeWatchEvents(undefined, patch.watchEvent);
      const latestDate =
        patch.watchedDate ?? watchHistory?.[0]?.date ?? null;
      const earliestDate =
        patch.earliestWatchedDate ??
        (watchHistory && watchHistory.length > 0
          ? watchHistory[watchHistory.length - 1].date
          : latestDate);

      filmMap.set(canonicalKey, {
        id: `export-${canonicalKey}`,
        title,
        year,
        memberRating: patch.memberRating ?? null,
        watchedDate: latestDate,
        earliestWatchedDate: earliestDate,
        watchHistory,
        tmdbId: null,
        posterUrl: null,
        reviewSnippet: patch.reviewSnippet ?? null,
        letterboxdUrl: uri || "https://letterboxd.com/",
        isWatched: patch.isWatched ?? false,
        inWatchlist: patch.inWatchlist ?? false,
        isLiked: patch.isLiked ?? false,
        isRewatch: patch.isRewatch ?? false,
        tags: patch.tags,
      });
      return;
    }

    const mergedRating =
      patch.memberRating !== undefined && patch.memberRating !== null
        ? patch.memberRating
        : existing.memberRating;

    const mergedHistory = mergeWatchEvents(
      existing.watchHistory,
      patch.watchEvent
    );

    const nextDate = patch.watchedDate ?? null;
    const latestWatchedDate =
      nextDate && (!existing.watchedDate || nextDate >= existing.watchedDate)
        ? nextDate
        : existing.watchedDate;

    const earliestCandidates = [
      existing.earliestWatchedDate,
      existing.watchedDate,
      patch.earliestWatchedDate,
      nextDate,
      ...(mergedHistory?.map((w) => w.date) ?? []),
    ].filter((d): d is string => Boolean(d));
    earliestCandidates.sort();
    const earliestWatchedDate = earliestCandidates[0] ?? null;

    filmMap.set(canonicalKey, {
      ...existing,
      letterboxdUrl:
        uri && (uri.includes("letterboxd.com") || uri.includes("boxd.it"))
          ? uri.includes("/film/") || !existing.letterboxdUrl.includes("/film/")
            ? uri
            : existing.letterboxdUrl
          : existing.letterboxdUrl,
      memberRating: mergedRating,
      watchedDate: latestWatchedDate,
      earliestWatchedDate,
      watchHistory: mergedHistory,
      reviewSnippet: patch.reviewSnippet ?? existing.reviewSnippet,
      isWatched: existing.isWatched || patch.isWatched,
      inWatchlist: existing.inWatchlist || patch.inWatchlist,
      isLiked: existing.isLiked || patch.isLiked,
      isRewatch:
        existing.isRewatch ||
        patch.isRewatch ||
        (mergedHistory ? mergedHistory.length > 1 : false),
      tags: patch.tags?.length
        ? Array.from(new Set([...(existing.tags ?? []), ...patch.tags]))
        : existing.tags,
    });
  };

  // 1. watched.csv (master source of truth for ALL watched films — rated or unrated)
  const watchedCsv = findCsv("watched.csv");
  if (watchedCsv) {
    for (const row of rowsToObjects(parseCsvRows(watchedCsv))) {
      const title = row["Name"]?.trim();
      if (!title) continue;
      audit.watchedCsvRows++;
      const loggedDate = row["Date"]?.trim() || null;
      upsertFilm(
        title,
        parseYear(row["Year"]),
        row["Letterboxd URI"]?.trim() || "",
        {
          isWatched: true,
          memberRating: null,
          watchedDate: loggedDate,
          earliestWatchedDate: loggedDate,
        }
      );
    }
  }

  // 2. diary.csv (merges watches, rewatches, tags, and ratings while keeping unrated rows)
  const diaryCsv = findCsv("diary.csv");
  if (diaryCsv) {
    for (const row of rowsToObjects(parseCsvRows(diaryCsv))) {
      const title = row["Name"]?.trim();
      if (!title) continue;
      audit.diaryCsvRows++;
      diaryCount++;
      const tags = row["Tags"]
        ? row["Tags"]
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        : undefined;
      const rating = parseRating(row["Rating"]);
      const wDate = row["Watched Date"]?.trim() || row["Date"]?.trim() || null;
      const isRewatch = row["Rewatch"]?.toLowerCase() === "yes";
      upsertFilm(
        title,
        parseYear(row["Year"]),
        row["Letterboxd URI"]?.trim() || "",
        {
          isWatched: true,
          ...(rating !== null ? { memberRating: rating } : {}),
          watchedDate: wDate,
          isRewatch,
          tags,
          watchEvent: wDate ? { date: wDate, rating, isRewatch } : undefined,
        }
      );
    }
  }

  // 3. ratings.csv (merges ratings onto master map; never overwrites a rating with blank)
  const ratingsCsv = findCsv("ratings.csv");
  if (ratingsCsv) {
    for (const row of rowsToObjects(parseCsvRows(ratingsCsv))) {
      const title = row["Name"]?.trim();
      if (!title) continue;
      audit.ratingsCsvRows++;
      const rating = parseRating(row["Rating"]);
      upsertFilm(
        title,
        parseYear(row["Year"]),
        row["Letterboxd URI"]?.trim() || "",
        {
          isWatched: true,
          ...(rating !== null ? { memberRating: rating } : {}),
        }
      );
    }
  }

  // 4. reviews.csv
  const reviewsCsv = findCsv("reviews.csv");
  if (reviewsCsv) {
    for (const row of rowsToObjects(parseCsvRows(reviewsCsv))) {
      const title = row["Name"]?.trim();
      if (!title) continue;
      audit.reviewsCsvRows++;
      const rating = parseRating(row["Rating"]);
      const wDate = row["Watched Date"]?.trim() || row["Date"]?.trim() || null;
      const review = row["Review"]?.trim().slice(0, 500) || null;
      const isRewatch = row["Rewatch"]?.toLowerCase() === "yes";
      upsertFilm(
        title,
        parseYear(row["Year"]),
        row["Letterboxd URI"]?.trim() || "",
        {
          isWatched: true,
          ...(rating !== null ? { memberRating: rating } : {}),
          watchedDate: wDate,
          reviewSnippet: review,
          isRewatch,
          watchEvent: wDate
            ? { date: wDate, rating, isRewatch, review }
            : undefined,
        }
      );
    }
  }

  // 5. watchlist.csv
  const watchlistCsv = findCsv("watchlist.csv");
  if (watchlistCsv) {
    for (const row of rowsToObjects(parseCsvRows(watchlistCsv))) {
      const title = row["Name"]?.trim();
      if (!title) continue;
      audit.watchlistCsvRows++;
      upsertFilm(
        title,
        parseYear(row["Year"]),
        row["Letterboxd URI"]?.trim() || "",
        { inWatchlist: true }
      );
    }
  }

  // 6. likes/films.csv (or loose likes.csv / films.csv inside likes/)
  const likesCsv =
    findCsv("likes/films.csv") ??
    findCsv("likes.csv") ??
    findCsv("liked.csv");
  if (likesCsv) {
    for (const row of rowsToObjects(parseCsvRows(likesCsv))) {
      const title = row["Name"]?.trim();
      if (!title) continue;
      audit.likesCsvRows++;
      upsertFilm(
        title,
        parseYear(row["Year"]),
        row["Letterboxd URI"]?.trim() || "",
        { isLiked: true, isWatched: true }
      );
    }
  }

  // 7. lists/*.csv
  const lists: LetterboxdList[] = [];
  for (const [pathKey, csvText] of csvMap.entries()) {
    if (
      (pathKey.startsWith("lists/") || pathKey.includes("/lists/")) &&
      pathKey.endsWith(".csv")
    ) {
      const parsedList = parseListCsv(pathKey, csvText);
      if (parsedList) {
        lists.push(parsedList);
      }
    }
  }

  const films = Array.from(filmMap.values());
  if (films.length === 0 && lists.length === 0) {
    throw new Error(
      "Could not find any film rows in those CSV files. Please select your Letterboxd export ZIP or CSVs."
    );
  }

  const watchedFilms = films.filter((f) => f.isWatched !== false || !f.inWatchlist);
  const ratedTotal = watchedFilms.filter(
    (f) => f.memberRating !== null && f.memberRating > 0
  ).length;
  audit.uniqueTotal = films.length;
  audit.watchedTotal = watchedFilms.length;
  audit.ratedTotal = ratedTotal;
  audit.unratedTotal = watchedFilms.length - ratedTotal;

  const watchlistCount = films.filter((f) => f.inWatchlist).length;
  const likesCount = films.filter((f) => f.isLiked).length;

  return {
    username: detectedUsername,
    films,
    lists,
    stats: {
      watchedCount: watchedFilms.length,
      diaryCount:
        diaryCount || films.filter((f) => Boolean(f.watchedDate)).length,
      watchlistCount,
      likesCount,
      listsCount: lists.length,
    },
    audit,
  };
}
