"use client";

import * as THREE from "three";
import { getDeviceCapabilities } from "@/lib/deviceProfile";
import {
  getCachedFilmEnrichment,
  getPosterCacheKey,
  setCachedFilmEnrichment,
} from "@/lib/indexedDbStore";
import { getFallbackCoverTexture } from "@/lib/proceduralTextures";
import { getStoredTmdbKey } from "@/lib/tmdbClientKey";
import type { MovieItem } from "@/types/movie";

function getConcurrencyLimit(): number {
  return getDeviceCapabilities().isMobilePerf ? 4 : 7;
}

function getMaxCachedTextures(): number {
  return getDeviceCapabilities().isMobilePerf ? 96 : 420;
}

function evictUnusedTexturesIfNeeded() {
  const cap = getMaxCachedTextures();
  if (textureCache.size <= cap) return;
  for (const [key, tex] of textureCache.entries()) {
    if (textureCache.size <= cap) break;
    if ((listenersMap.get(key)?.size ?? 0) === 0) {
      tex.dispose();
      textureCache.delete(key);
    }
  }
}

const textureCache = new Map<string, THREE.Texture>();
const listenersMap = new Map<string, Set<(tex: THREE.Texture) => void>>();
const queuedOrActive = new Set<string>();
const resolvedLoadedIds = new Set<string>();
const unmatchedKeys = new Set<string>();

export type FilmEnrichmentPatch = Partial<
  Pick<MovieItem, "posterUrl" | "tmdbId" | "director" | "runtime" | "genres" | "synopsis">
>;

export interface EnrichmentProgressState {
  running: boolean;
  completed: number;
  total: number;
  unmatched: number;
}

interface QueueTask {
  movie: MovieItem;
  priority: number;
  loadTexture: boolean;
  onEnriched?: (movieId: string, patch: FilmEnrichmentPatch) => void;
}

const taskQueue: QueueTask[] = [];
let activeCount = 0;
let totalTrackedFilms = 0;
let progressListener: ((loaded: number, total: number) => void) | null = null;
let enrichmentProgressListener: ((state: EnrichmentProgressState) => void) | null = null;
let tmdbAvailable: boolean | null = null;
let batchTotal = 0;
let batchDone = 0;

const textureLoader = new THREE.TextureLoader();
textureLoader.setCrossOrigin("anonymous");

export function setPosterProgressListener(
  cb: ((loaded: number, total: number) => void) | null
) {
  progressListener = cb;
}

export function setEnrichmentProgressListener(
  cb: ((state: EnrichmentProgressState) => void) | null
) {
  enrichmentProgressListener = cb;
}

function emitEnrichmentProgress() {
  const remaining = taskQueue.length + activeCount;
  enrichmentProgressListener?.({
    running: remaining > 0 && batchTotal > 0,
    completed: batchDone,
    total: batchTotal,
    unmatched: unmatchedKeys.size,
  });
}

export function resetPosterTracking(total: number) {
  totalTrackedFilms = total;
  resolvedLoadedIds.clear();
  queuedOrActive.clear();
  unmatchedKeys.clear();
  taskQueue.length = 0;
  batchTotal = 0;
  batchDone = 0;
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
  progressListener?.(0, total);
  emitEnrichmentProgress();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Queues ALL films missing posters/metadata across the full library (not only visible racks)
 * using resilient 429/5xx exponential backoff retries.
 */
export function startBackgroundLibraryEnrichment(
  films: MovieItem[],
  onEnriched?: (movieId: string, patch: FilmEnrichmentPatch) => void,
  onlyUnmatched = false
) {
  let enqueued = 0;
  if (onlyUnmatched) {
    unmatchedKeys.clear();
    batchTotal = 0;
    batchDone = 0;
  }

  for (let i = 0; i < films.length; i++) {
    const movie = films[i];
    const key = getPosterCacheKey(movie);
    const needsArt = !movie.posterUrl;
    const needsMeta = !movie.director || !movie.synopsis;
    if (!needsArt && !needsMeta) continue;
    if (onlyUnmatched && movie.posterUrl) continue;
    if (queuedOrActive.has(key)) continue;

    queuedOrActive.add(key);
    taskQueue.push({
      movie,
      priority: 100 + i,
      loadTexture: listenersMap.has(key),
      onEnriched,
    });
    enqueued++;
  }

  if (enqueued > 0) {
    batchTotal += enqueued;
    emitEnrichmentProgress();
    pumpQueue();
  }
}

export function requeueMissingEnrichments(
  films: MovieItem[],
  onEnriched?: (movieId: string, patch: FilmEnrichmentPatch) => void
) {
  tmdbAvailable = true;
  unmatchedKeys.clear();
  for (let i = 0; i < films.length; i++) {
    const movie = films[i];
    const key = getPosterCacheKey(movie);
    if (!movie.posterUrl || !movie.director || !movie.synopsis) {
      queuedOrActive.delete(key);
    }
  }
  startBackgroundLibraryEnrichment(films, onEnriched, true);
}

function notifyProgress() {
  progressListener?.(resolvedLoadedIds.size, totalTrackedFilms);
}

function toTextureSrc(rawPosterUrl: string): string {
  const isMobile = getDeviceCapabilities().isMobilePerf;
  if (rawPosterUrl.startsWith("/api/")) {
    if (isMobile && rawPosterUrl.startsWith("/api/tmdb/poster?")) {
      if (rawPosterUrl.includes("size=")) {
        return rawPosterUrl.replace(/size=w(?:500|780|1280)/, "size=w342");
      }
      return `${rawPosterUrl}&size=w342`;
    }
    return rawPosterUrl;
  }
  return `/api/image-proxy?url=${encodeURIComponent(rawPosterUrl)}`;
}

function loadTextureViaLoader(srcUrl: string): Promise<THREE.Texture> {
  const anisotropy = getDeviceCapabilities().isMobilePerf ? 2 : 4;
  return new Promise((resolve, reject) => {
    textureLoader.load(
      srcUrl,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = anisotropy;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      (err) => reject(err)
    );
  });
}

async function fetchWithBackoff(
  url: string,
  headers: Record<string, string>,
  maxAttempts = 3
): Promise<Response | null> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(url, { headers });
      if (res.status === 429) {
        const retryHeader = res.headers.get("retry-after");
        const waitSec = retryHeader ? Number(retryHeader) : NaN;
        const backoffMs =
          Number.isFinite(waitSec) && waitSec > 0
            ? Math.min(8000, waitSec * 1000)
            : 600 * Math.pow(2, attempt);
        await sleep(backoffMs);
        continue;
      }
      if (res.status >= 500 && attempt < maxAttempts - 1) {
        await sleep(450 * Math.pow(2, attempt));
        continue;
      }
      return res;
    } catch {
      if (attempt < maxAttempts - 1) {
        await sleep(450 * Math.pow(2, attempt));
      }
    }
  }
  return null;
}

async function resolveMissingPosterAndMetadata(
  movie: MovieItem
): Promise<FilmEnrichmentPatch | null> {
  const cacheKey = getPosterCacheKey(movie);
  const cached = await getCachedFilmEnrichment(cacheKey);
  if (cached && cached.posterUrl) {
    return {
      posterUrl: cached.posterUrl,
      tmdbId: cached.tmdbId ?? movie.tmdbId,
      director: cached.director ?? movie.director,
      runtime: cached.runtime ?? movie.runtime,
      genres: cached.genres?.length ? cached.genres : movie.genres,
      synopsis: cached.synopsis ?? movie.synopsis,
    };
  }

  const clientKey = getStoredTmdbKey();
  if (clientKey) {
    tmdbAvailable = true;
  }

  if (tmdbAvailable !== false) {
    const params = new URLSearchParams();
    if (movie.tmdbId) params.set("tmdbId", movie.tmdbId);
    params.set("title", movie.title);
    if (movie.year) params.set("year", String(movie.year));
    if (getDeviceCapabilities().isMobilePerf) params.set("size", "w342");

    const headers: Record<string, string> = {};
    if (clientKey) {
      headers["x-tmdb-key"] = clientKey;
    }

    const res = await fetchWithBackoff(`/api/tmdb/poster?${params.toString()}`, headers);
    if (res) {
      if (res.status === 401) {
        tmdbAvailable = false;
      } else if (res.ok) {
        const data = (await res.json()) as {
          configured?: boolean;
          tmdbId?: string | null;
          posterUrl?: string | null;
          director?: string | null;
          runtime?: number | null;
          genres?: string[];
          synopsis?: string | null;
        };
        if (data.configured === false) {
          tmdbAvailable = false;
        } else {
          tmdbAvailable = true;
          const patch: FilmEnrichmentPatch = {
            posterUrl: data.posterUrl ?? movie.posterUrl ?? null,
            tmdbId: data.tmdbId ?? movie.tmdbId,
            director: data.director ?? movie.director ?? null,
            runtime: data.runtime ?? movie.runtime ?? null,
            genres: data.genres?.length ? data.genres : movie.genres,
            synopsis: data.synopsis ?? movie.synopsis ?? null,
          };
          if (patch.posterUrl || patch.director || patch.synopsis) {
            await setCachedFilmEnrichment(cacheKey, {
              posterUrl: patch.posterUrl ?? null,
              tmdbId: patch.tmdbId,
              director: patch.director,
              runtime: patch.runtime,
              genres: patch.genres,
              synopsis: patch.synopsis,
            });
            return patch;
          }
        }
      }
    }
  }

  if (!movie.posterUrl && movie.letterboxdUrl && movie.letterboxdUrl.includes("/film/")) {
    const res = await fetchWithBackoff(
      `/api/letterboxd/poster?uri=${encodeURIComponent(movie.letterboxdUrl)}`,
      {},
      2
    );
    if (res && res.ok) {
      const data = (await res.json()) as { posterUrl: string | null };
      if (data.posterUrl) {
        await setCachedFilmEnrichment(cacheKey, { posterUrl: data.posterUrl });
        return { posterUrl: data.posterUrl };
      }
    }
  }

  return null;
}

function pumpQueue() {
  const maxConcurrent = getConcurrencyLimit();
  while (activeCount < maxConcurrent && taskQueue.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < taskQueue.length; i++) {
      if (taskQueue[i].priority < taskQueue[bestIdx].priority) {
        bestIdx = i;
      }
    }
    const [task] = taskQueue.splice(bestIdx, 1);
    activeCount++;

    void processTask(task).finally(() => {
      activeCount--;
      batchDone++;
      emitEnrichmentProgress();
      pumpQueue();
    });
  }
}

async function processTask(task: QueueTask) {
  const { movie, loadTexture, onEnriched } = task;
  const cacheKey = getPosterCacheKey(movie);

  try {
    let url = movie.posterUrl;
    const needsMetadata =
      tmdbAvailable !== false &&
      (!movie.director || !movie.synopsis || !movie.runtime);

    if (!url || needsMetadata) {
      const patch = await resolveMissingPosterAndMetadata(movie);
      if (patch) {
        onEnriched?.(movie.id, patch);
        if (!url && patch.posterUrl) {
          url = patch.posterUrl;
        }
      }
    }

    if (!url) {
      unmatchedKeys.add(cacheKey);
      return;
    }

    unmatchedKeys.delete(cacheKey);
    const hasSubscribers = loadTexture || (listenersMap.get(cacheKey)?.size ?? 0) > 0;
    if (!hasSubscribers) {
      return;
    }

    const existingTex = textureCache.get(cacheKey);
    if (existingTex) {
      resolvedLoadedIds.add(movie.id);
      notifyProgress();
      listenersMap.get(cacheKey)?.forEach((cb) => cb(existingTex));
      return;
    }

    const srcUrl = toTextureSrc(url);
    const tex = await loadTextureViaLoader(srcUrl);
    textureCache.set(cacheKey, tex);
    evictUnusedTexturesIfNeeded();
    resolvedLoadedIds.add(movie.id);
    notifyProgress();

    listenersMap.get(cacheKey)?.forEach((cb) => cb(tex));
  } catch {
    unmatchedKeys.add(cacheKey);
  }
}

export function getCachedPosterTexture(
  movie: MovieItem
): THREE.Texture | null {
  return textureCache.get(getPosterCacheKey(movie)) ?? null;
}

export function subscribePosterTexture(
  movie: MovieItem,
  priorityDistance: number,
  onLoaded: (tex: THREE.Texture) => void,
  onEnriched?: (movieId: string, patch: FilmEnrichmentPatch) => void
): { initialTexture: THREE.Texture; unsubscribe: () => void } {
  const cacheKey = getPosterCacheKey(movie);
  const cached = textureCache.get(cacheKey);
  if (cached) {
    if (!resolvedLoadedIds.has(movie.id)) {
      resolvedLoadedIds.add(movie.id);
      notifyProgress();
    }
    return { initialTexture: cached, unsubscribe: () => {} };
  }

  let setForKey = listenersMap.get(cacheKey);
  if (!setForKey) {
    setForKey = new Set();
    listenersMap.set(cacheKey, setForKey);
  }
  setForKey.add(onLoaded);

  if (!queuedOrActive.has(cacheKey)) {
    queuedOrActive.add(cacheKey);
    taskQueue.push({
      movie,
      priority: priorityDistance,
      loadTexture: true,
      onEnriched,
    });
    pumpQueue();
  } else {
    // Upgrade already queued background task so it loads the texture once resolved
    const queued = taskQueue.find((t) => getPosterCacheKey(t.movie) === cacheKey);
    if (queued) {
      queued.loadTexture = true;
      queued.priority = Math.min(queued.priority, priorityDistance);
    }
  }

  return {
    initialTexture: getFallbackCoverTexture(movie),
    unsubscribe: () => {
      listenersMap.get(cacheKey)?.delete(onLoaded);
    },
  };
}
