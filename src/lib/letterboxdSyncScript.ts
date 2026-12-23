"use client";

import { normalizeCanonicalTitle } from "@/lib/letterboxdImport";
import type { MovieItem } from "@/types/movie";

/**
 * Self-contained Chrome DevTools Console script to run on letterboxd.com/<username>/films/.
 * Paginates cleanly across every /films/ page with polite delays, handles multiple DOM
 * variations defensively, deduplicates, and copies JSON via copy() without hitting localhost.
 */
export const LETTERBOXD_CONSOLE_SYNC_SCRIPT = `(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const pathMatch = location.pathname.match(/^\\/([^/]+)\\/(films|watchlist)\\/?/i);
  if (!/letterboxd\\.com$/i.test(location.hostname) || !pathMatch) {
    console.warn("[VideoStoreSync] Open https://letterboxd.com/<username>/films/ first, then paste this script.");
    return;
  }
  const basePath = "/" + pathMatch[1] + "/" + pathMatch[2].toLowerCase() + "/";
  const seen = new Map();
  let pageUrl = location.origin + basePath;
  let pageCount = 0;

  const parseRating = (el) => {
    if (!el) return null;
    const ratedCls = el.className?.match?.(/rated-(\\d+)/);
    if (ratedCls) return Number(ratedCls[1]) / 2;
    const attrVal = el.getAttribute?.("data-rating");
    if (attrVal && Number(attrVal) > 0) return Number(attrVal);
    const txt = (el.textContent || "").trim();
    if (txt) {
      const stars = (txt.match(/★/g) || []).length;
      const half = txt.includes("½") ? 0.5 : 0;
      if (stars + half > 0) return stars + half;
    }
    return null;
  };

  while (pageUrl && pageCount < 200) {
    pageCount++;
    const res = await fetch(pageUrl, { credentials: "same-origin" });
    if (!res.ok) {
      console.warn("[VideoStoreSync] Stopped on HTTP " + res.status + " at " + pageUrl);
      break;
    }
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    const cards = doc.querySelectorAll(
      "li.poster-container, li.griditem, div.film-poster, div[data-film-slug], div[data-item-slug], div.react-component[data-item-name]"
    );

    cards.forEach((node) => {
      const comp = node.matches("[data-film-name],[data-item-name],[data-film-slug],[data-item-slug]")
        ? node
        : node.querySelector("[data-film-name],[data-item-name],[data-film-slug],[data-item-slug]");
      const img = node.querySelector("img");
      const link = node.querySelector('a[href*="/film/"]');

      const rawName =
        comp?.getAttribute("data-film-name") ||
        comp?.getAttribute("data-item-name") ||
        img?.getAttribute("alt") ||
        node.querySelector(".frame-title")?.textContent ||
        "";
      let title = rawName.trim();
      if (!title) return;

      let year = null;
      const rawYear =
        comp?.getAttribute("data-film-release-year") ||
        comp?.getAttribute("data-item-release-year") ||
        "";
      if (/^\\d{4}$/.test(rawYear.trim())) {
        year = Number(rawYear.trim());
      } else {
        const yMatch = title.match(/^(.*)\\s+\\((\\d{4})\\)$/);
        if (yMatch) {
          title = yMatch[1].trim();
          year = Number(yMatch[2]);
        }
      }

      const rawTarget =
        comp?.getAttribute("data-target-link") ||
        comp?.getAttribute("data-item-link") ||
        link?.getAttribute("href") ||
        "";
      const slugMatch = rawTarget.match(/\\/film\\/([^/?#]+)/i);
      const slug =
        comp?.getAttribute("data-film-slug") ||
        comp?.getAttribute("data-item-slug") ||
        (slugMatch ? slugMatch[1] : "");
      const url = slug
        ? "https://letterboxd.com/film/" + slug + "/"
        : rawTarget.startsWith("http")
          ? rawTarget
          : rawTarget
            ? "https://letterboxd.com" + rawTarget
            : "https://letterboxd.com/";

      const ratingEl =
        node.querySelector(".rating, span[class*='rated-'], [data-rating]") ||
        node.parentElement?.querySelector?.(".rating, span[class*='rated-']");
      const rating = parseRating(ratingEl);

      const key = slug ? "slug:" + slug.toLowerCase() : title.toLowerCase() + "|" + (year ?? "");
      if (!seen.has(key)) {
        seen.set(key, { title, year, rating, slug, url });
      } else if (rating !== null && seen.get(key).rating === null) {
        seen.get(key).rating = rating;
      }
    });

    const nextHref =
      doc.querySelector(".paginate-nextprev a.next, a.next, link[rel='next']")?.getAttribute("href") || "";
    const nextUrl = nextHref ? new URL(nextHref, pageUrl).toString() : "";
    if (!nextUrl || nextUrl === pageUrl) break;
    pageUrl = nextUrl;
    await sleep(360);
  }

  const items = Array.from(seen.values());
  window.__LBXD_SYNC_JSON__ = JSON.stringify(items);
  try {
    if (typeof copy === "function") {
      copy(window.__LBXD_SYNC_JSON__);
    } else if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(window.__LBXD_SYNC_JSON__);
    }
  } catch {}
  console.log("[VideoStoreSync] Collected " + items.length + " unique films across " + pageCount + " pages and copied JSON to clipboard!");
  return items.length + " films copied";
})();`;

export interface PastedJsonFilmRow {
  title?: unknown;
  name?: unknown;
  year?: unknown;
  rating?: unknown;
  memberRating?: unknown;
  slug?: unknown;
  url?: unknown;
  letterboxdUrl?: unknown;
  watchedDate?: unknown;
}

function normalizeFilmSlug(uri?: string, slug?: string): string | null {
  if (slug && slug.trim()) {
    return `film:${slug.trim().toLowerCase()}`;
  }
  if (!uri) return null;
  const match = uri.trim().toLowerCase().match(/\/film\/([^/?#]+)/);
  return match ? `film:${match[1]}` : null;
}

export function parsePastedFilmsJson(rawText: string): MovieItem[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error("Paste the JSON array copied from your Letterboxd console first.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error(
      "Could not parse JSON. Make sure you copied the full [...] array from Chrome DevTools Console."
    );
  }

  const rows: PastedJsonFilmRow[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { items?: unknown[] }).items)
      ? ((parsed as { items: PastedJsonFilmRow[] }).items)
      : [];

  if (rows.length === 0) {
    throw new Error("No movie objects found inside the pasted JSON array.");
  }

  const out: MovieItem[] = [];
  const seenKeys = new Set<string>();

  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const rawTitle = String(row.title ?? row.name ?? "").trim();
    if (!rawTitle) continue;

    const yearNum =
      row.year !== null && row.year !== undefined && String(row.year).trim() !== ""
        ? Number(row.year)
        : NaN;
    const year =
      Number.isFinite(yearNum) && yearNum >= 1880 && yearNum <= 2100 ? yearNum : null;

    const rawRating = row.rating ?? row.memberRating;
    const ratingNum =
      rawRating !== null && rawRating !== undefined && String(rawRating).trim() !== ""
        ? Number(rawRating)
        : NaN;
    const memberRating =
      Number.isFinite(ratingNum) && ratingNum > 0 && ratingNum <= 5 ? ratingNum : null;

    const slug = typeof row.slug === "string" ? row.slug.trim() : "";
    const rawUrl =
      typeof row.url === "string"
        ? row.url.trim()
        : typeof row.letterboxdUrl === "string"
          ? row.letterboxdUrl.trim()
          : "";
    const letterboxdUrl =
      rawUrl ||
      (slug ? `https://letterboxd.com/film/${slug}/` : "https://letterboxd.com/");

    const watchedDate =
      typeof row.watchedDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.watchedDate.trim())
        ? row.watchedDate.trim()
        : null;

    const slugKey = normalizeFilmSlug(letterboxdUrl, slug);
    const titleKey = `${normalizeCanonicalTitle(rawTitle, false)}|${year ?? ""}`;
    const dedupeKey = slugKey ?? titleKey;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    out.push({
      id: `sync-${dedupeKey}`,
      title: rawTitle,
      year,
      memberRating,
      watchedDate,
      tmdbId: null,
      posterUrl: null,
      reviewSnippet: null,
      letterboxdUrl,
      isWatched: true,
    });
  }

  if (out.length === 0) {
    throw new Error("Parsed JSON contained zero valid movie titles.");
  }
  return out;
}

/**
 * Merges newly imported/added watched films into an existing collection without losing
 * existing posters, ratings, reviews, or rewatch history.
 */
export function mergeImportedMoviesIntoLibrary(
  existingFilms: MovieItem[],
  incomingFilms: MovieItem[]
): { films: MovieItem[]; added: number; updated: number } {
  const merged = [...existingFilms];
  const bySlug = new Map<string, number>();
  const byTitleYear = new Map<string, number>();
  const byArticleFree = new Map<string, number>();

  merged.forEach((f, idx) => {
    const sk = normalizeFilmSlug(f.letterboxdUrl);
    if (sk) bySlug.set(sk, idx);
    byTitleYear.set(`${normalizeCanonicalTitle(f.title, false)}|${f.year ?? ""}`, idx);
    if (f.year !== null) {
      byArticleFree.set(`${normalizeCanonicalTitle(f.title, true)}|${f.year}`, idx);
    }
  });

  let added = 0;
  let updated = 0;

  for (const inc of incomingFilms) {
    const sk = normalizeFilmSlug(inc.letterboxdUrl);
    const ty = `${normalizeCanonicalTitle(inc.title, false)}|${inc.year ?? ""}`;
    const af = `${normalizeCanonicalTitle(inc.title, true)}|${inc.year ?? ""}`;

    const existingIdx =
      (sk ? bySlug.get(sk) : undefined) ??
      byTitleYear.get(ty) ??
      (inc.year !== null ? byArticleFree.get(af) : undefined);

    if (existingIdx === undefined) {
      const idx = merged.length;
      merged.push({ ...inc, isWatched: true });
      if (sk) bySlug.set(sk, idx);
      byTitleYear.set(ty, idx);
      if (inc.year !== null) byArticleFree.set(af, idx);
      added++;
    } else {
      const prev = merged[existingIdx];
      const mergedRating =
        inc.memberRating !== null && inc.memberRating > 0
          ? inc.memberRating
          : prev.memberRating;
      merged[existingIdx] = {
        ...prev,
        year: prev.year ?? inc.year,
        tmdbId: prev.tmdbId ?? inc.tmdbId,
        posterUrl: prev.posterUrl ?? inc.posterUrl,
        synopsis: prev.synopsis ?? inc.synopsis,
        memberRating: mergedRating,
        watchedDate: prev.watchedDate ?? inc.watchedDate,
        letterboxdUrl:
          inc.letterboxdUrl.includes("/film/") && !prev.letterboxdUrl.includes("/film/")
            ? inc.letterboxdUrl
            : prev.letterboxdUrl,
        isWatched: true,
      };
      updated++;
    }
  }

  return { films: merged, added, updated };
}
