"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { mergeRssIntoLibrary } from "@/lib/hybridMerge";
import {
  loadCollectionFromIdb,
  saveCollectionToIdb,
} from "@/lib/indexedDbStore";
import { parseLetterboxdImportFiles } from "@/lib/letterboxdImport";
import {
  mergeImportedMoviesIntoLibrary,
  parsePastedFilmsJson,
} from "@/lib/letterboxdSyncScript";
import type { TmdbSearchResultItem } from "@/app/api/tmdb/search/route";
import {
  requeueMissingEnrichments,
  resetPosterTracking,
  setEnrichmentProgressListener,
  startBackgroundLibraryEnrichment,
  type EnrichmentProgressState,
  type FilmEnrichmentPatch,
} from "@/lib/posterTextures";
import { getStoredTmdbKey, setStoredTmdbKey } from "@/lib/tmdbClientKey";
import type {
  CollectionStats,
  ImportAuditCounts,
  LetterboxdList,
  LetterboxdResponse,
  MovieItem,
  SceneType,
  ShelfTab,
} from "@/types/movie";

interface VideoStoreState {
  idbHydrated: boolean;
  hasEntered: boolean;
  username: string;
  films: MovieItem[];
  lists: LetterboxdList[];
  source: "letterboxd" | "export";
  enrichedWithTmdb: boolean;
  tmdbConfigured: boolean | null;
  tmdbServerConfigured: boolean | null;
  hasClientTmdbKey: boolean;
  tmdbKeySaving: boolean;
  tmdbKeyError: string | null;
  rssSyncStatus: "idle" | "syncing" | "synced" | "rss-only";
  stats: CollectionStats;
  audit: ImportAuditCounts | null;
  shelfTab: ShelfTab;
  shelfPage: number;
  totalShelfPages: number;
  onShelvesCount: number;
  idbSavedCount: number;
  highlightedMovieId: string | null;
  enrichmentProgress: EnrichmentProgressState;
  libraryVersion: number;
  isLoading: boolean;
  error: string | null;
  activeScene: SceneType;
  isTransitioning: boolean;
  spawnFromInterior: boolean;

  heldMovie: MovieItem | null;
  isInfoDrawerOpen: boolean;
  flipCounter: number;

  selectedList: LetterboxdList | null;
  hoveredMovieId: string | null;
  isHoveringInteractable: boolean;
  hasPlayerMoved: boolean;
  interactionPrompt: string | null;
  isSearchOpen: boolean;
  activeCatalogTab: "films" | "import" | "about";
  isPointerLockWanted: boolean;
  postersLoadedCount: number;
  postersTotalCount: number;

  hydrateFromIndexedDb: () => Promise<void>;
  checkTmdbStatus: () => Promise<void>;
  saveClientTmdbKey: (rawKey: string) => Promise<boolean>;
  clearClientTmdbKey: () => void;
  syncRssInBackground: () => Promise<void>;
  submitUsername: (rawUsername: string) => Promise<boolean>;
  importExportFiles: (files: FileList | File[]) => Promise<boolean>;
  switchId: () => void;
  clearError: () => void;
  setActiveScene: (zone: SceneType) => void;
  transitionToScene: (target: SceneType) => void;

  pickUpMovie: (movie: MovieItem) => void;
  putBackMovie: () => void;
  setInfoDrawerOpen: (open: boolean) => void;
  triggerFlip: () => void;

  setSelectedList: (list: LetterboxdList | null) => void;
  setHoveredMovieId: (id: string | null) => void;
  setHoveringInteractable: (hover: boolean) => void;
  setHasPlayerMoved: () => void;
  setInteractionPrompt: (prompt: string | null) => void;
  setSearchOpen: (open: boolean) => void;
  setCatalogTab: (tab: "films" | "import" | "about") => void;
  openCatalogTab: (tab: "films" | "import" | "about") => void;
  setPointerLockWanted: (wanted: boolean) => void;
  updateMovieEnrichment: (movieId: string, patch: FilmEnrichmentPatch) => void;
  setPosterProgress: (loaded: number, total: number) => void;
  retryUnmatched: () => void;
  setShelfTab: (tab: ShelfTab) => void;
  setShelfPage: (page: number) => void;
  setShelfCounts: (onShelvesCount: number, totalShelfPages: number) => void;
  setHighlightedMovieId: (movieId: string | null) => void;
  importJsonMovies: (
    rawJson: string
  ) => Promise<{ added: number; updated: number; total: number }>;
  addTmdbMovieToShelf: (
    item: TmdbSearchResultItem,
    memberRating?: number | null
  ) => Promise<MovieItem>;
}

const EMPTY_STATS: CollectionStats = {
  watchedCount: 0,
  diaryCount: 0,
  watchlistCount: 0,
  likesCount: 0,
  listsCount: 0,
};

function computeStats(
  films: MovieItem[],
  lists: LetterboxdList[]
): CollectionStats {
  return {
    watchedCount: films.filter((f) => f.isWatched !== false || !f.inWatchlist).length,
    diaryCount: films.filter((f) => Boolean(f.watchedDate)).length,
    watchlistCount: films.filter((f) => f.inWatchlist).length,
    likesCount: films.filter((f) => f.isLiked).length,
    listsCount: lists.length,
  };
}

let idbPersistTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleIdbCollectionSave(state: VideoStoreState) {
  if (idbPersistTimer) clearTimeout(idbPersistTimer);
  idbPersistTimer = setTimeout(() => {
    idbPersistTimer = null;
    void saveCollectionToIdb({
      hasEntered: state.hasEntered,
      username: state.username,
      films: state.films,
      lists: state.lists,
      source: state.source,
      enrichedWithTmdb: state.enrichedWithTmdb,
      stats: state.stats,
      audit: state.audit,
    });
  }, 1500);
}

export const useVideoStore = create<VideoStoreState>()((set, get) => ({
  idbHydrated: false,
  hasEntered: false,
  username: "",
  films: [],
  lists: [],
  source: "letterboxd",
  enrichedWithTmdb: false,
  tmdbConfigured: null,
  tmdbServerConfigured: null,
  hasClientTmdbKey: false,
  tmdbKeySaving: false,
  tmdbKeyError: null,
  rssSyncStatus: "idle",
  stats: EMPTY_STATS,
  audit: null,
  shelfTab: "ALL",
  shelfPage: 1,
  totalShelfPages: 1,
  onShelvesCount: 0,
  idbSavedCount: 0,
  highlightedMovieId: null,
  enrichmentProgress: { running: false, completed: 0, total: 0, unmatched: 0 },
  libraryVersion: 0,
  isLoading: false,
  error: null,
  activeScene: "exterior",
  isTransitioning: false,
  spawnFromInterior: false,
  heldMovie: null,
  isInfoDrawerOpen: false,
  flipCounter: 0,
  selectedList: null,
  hoveredMovieId: null,
  isHoveringInteractable: false,
  hasPlayerMoved: false,
  interactionPrompt: null,
  isSearchOpen: false,
  activeCatalogTab: "films",
  isPointerLockWanted: false,
  postersLoadedCount: 0,
  postersTotalCount: 0,

  hydrateFromIndexedDb: async () => {
    if (get().idbHydrated) return;
    setEnrichmentProgressListener((progress) => {
      set({ enrichmentProgress: progress });
    });
    const saved = await loadCollectionFromIdb();
    const hasClientKey = Boolean(getStoredTmdbKey());

    if (
      saved &&
      saved.films.length > 0 &&
      (saved.source === "letterboxd" || saved.source === "export")
    ) {
      resetPosterTracking(saved.films.length);
      set((s) => ({
        idbHydrated: true,
        hasEntered: saved.hasEntered,
        username: saved.username,
        films: saved.films,
        lists: saved.lists ?? [],
        source: saved.source,
        enrichedWithTmdb: saved.enrichedWithTmdb,
        hasClientTmdbKey: hasClientKey,
        rssSyncStatus: saved.source === "export" ? "idle" : "rss-only",
        stats: saved.stats ?? computeStats(saved.films, saved.lists ?? []),
        audit: saved.audit ?? null,
        idbSavedCount: saved.films.length,
        libraryVersion: s.libraryVersion + 1,
        postersTotalCount: saved.films.length,
      }));

      startBackgroundLibraryEnrichment(saved.films, get().updateMovieEnrichment);

      if (
        saved.hasEntered &&
        saved.username &&
        saved.username !== "letterboxd-export"
      ) {
        void get().syncRssInBackground();
      }
    } else {
      set({ idbHydrated: true, hasClientTmdbKey: hasClientKey });
    }
  },

  checkTmdbStatus: async () => {
    try {
      const clientKey = getStoredTmdbKey();
      const headers: Record<string, string> = {};
      if (clientKey) headers["x-tmdb-key"] = clientKey;

      const res = await fetch("/api/tmdb/poster?status=1", { headers });
      if (res.ok) {
        const data = (await res.json()) as {
          configured?: boolean;
          serverConfigured?: boolean;
        };
        set({
          tmdbConfigured: Boolean(data.configured),
          tmdbServerConfigured: Boolean(data.serverConfigured),
          hasClientTmdbKey: Boolean(clientKey),
        });
      }
    } catch {
      const hasClientKey = Boolean(getStoredTmdbKey());
      set({
        tmdbConfigured: hasClientKey,
        tmdbServerConfigured: false,
        hasClientTmdbKey: hasClientKey,
      });
    }
  },

  saveClientTmdbKey: async (rawKey: string) => {
    const trimmed = rawKey.trim();
    if (!trimmed) {
      set({ tmdbKeyError: "Paste a valid TMDB v3 API key or v4 Read Access Token." });
      return false;
    }

    set({ tmdbKeySaving: true, tmdbKeyError: null });
    try {
      const res = await fetch("/api/tmdb/poster?validate=1", {
        headers: { "x-tmdb-key": trimmed },
      });
      const data = (await res.json()) as { valid?: boolean; error?: string };

      if (res.status === 401 || !res.ok || !data.valid) {
        set({
          tmdbKeySaving: false,
          tmdbKeyError:
            data.error ??
            `TMDB rejected this key (HTTP ${res.status}). Check your v3 key or v4 token.`,
        });
        return false;
      }

      setStoredTmdbKey(trimmed);
      set({
        tmdbKeySaving: false,
        tmdbKeyError: null,
        hasClientTmdbKey: true,
        tmdbConfigured: true,
      });

      // Immediately kick off background poster & metadata enrichment for all films missing them
      requeueMissingEnrichments(get().films, get().updateMovieEnrichment);
      return true;
    } catch {
      set({
        tmdbKeySaving: false,
        tmdbKeyError: "Network error validating TMDB key. Please retry.",
      });
      return false;
    }
  },

  clearClientTmdbKey: () => {
    setStoredTmdbKey("");
    const serverConfigured = Boolean(get().tmdbServerConfigured);
    set({
      hasClientTmdbKey: false,
      tmdbConfigured: serverConfigured,
      tmdbKeyError: null,
    });
  },

  syncRssInBackground: async () => {
    const state = get();
    const username = state.username.trim();
    if (!username || username === "letterboxd-export") return;
    if (state.rssSyncStatus === "syncing") return;

    set({ rssSyncStatus: "syncing" });
    try {
      const headers: Record<string, string> = {};
      const clientKey = getStoredTmdbKey();
      if (clientKey) headers["x-tmdb-key"] = clientKey;

      const res = await fetch(
        `/api/letterboxd?username=${encodeURIComponent(username)}`,
        { headers }
      );
      if (!res.ok) {
        set({
          rssSyncStatus: state.source === "export" ? "idle" : "rss-only",
        });
        return;
      }

      const data = (await res.json()) as Partial<LetterboxdResponse>;
      if (!Array.isArray(data.films)) {
        set({
          rssSyncStatus: state.source === "export" ? "idle" : "rss-only",
        });
        return;
      }

      const current = get();
      // Make sure user didn't switch IDs while request was in flight
      if (current.username.toLowerCase() !== username.toLowerCase()) return;

      const { films, lists, addedFilmsCount } = mergeRssIntoLibrary(
        current.films,
        current.lists,
        data.films,
        Array.isArray(data.lists) ? data.lists : []
      );
      const stats = computeStats(films, lists);

      set((s) => ({
        films,
        lists,
        stats,
        rssSyncStatus: "synced",
        idbSavedCount: films.length,
        libraryVersion:
          addedFilmsCount > 0 ? s.libraryVersion + 1 : s.libraryVersion,
        postersTotalCount: films.length,
      }));

      void saveCollectionToIdb({
        hasEntered: current.hasEntered,
        username: current.username,
        films,
        lists,
        source: current.source,
        enrichedWithTmdb: current.enrichedWithTmdb,
        stats,
        audit: current.audit,
      });

      if (addedFilmsCount > 0) {
        startBackgroundLibraryEnrichment(films, get().updateMovieEnrichment);
      }
    } catch {
      set({
        rssSyncStatus: get().source === "export" ? "idle" : "rss-only",
      });
    }
  },

  submitUsername: async (rawUsername: string) => {
    const cleaned = rawUsername.trim().replace(/^@/, "");
    if (!cleaned) {
      set({
        error: "Enter a Letterboxd username or import your Letterboxd ZIP / CSV export.",
      });
      return false;
    }

    set({ isLoading: true, error: null });
    try {
      const headers: Record<string, string> = {};
      const clientKey = getStoredTmdbKey();
      if (clientKey) headers["x-tmdb-key"] = clientKey;

      const response = await fetch(
        `/api/letterboxd?username=${encodeURIComponent(cleaned)}`,
        { headers }
      );
      const data = (await response.json()) as Partial<LetterboxdResponse> & {
        error?: string;
      };

      if (
        !response.ok ||
        !Array.isArray(data.films) ||
        (data.films.length === 0 && (!data.lists || data.lists.length === 0))
      ) {
        set({
          isLoading: false,
          error:
            data.error ??
            `No films found for "@${cleaned}". Try again or import your Letterboxd ZIP / CSV.`,
        });
        return false;
      }

      const current = get();
      const username = data.username ?? cleaned;
      const rssFilms = data.films;
      const rssLists = Array.isArray(data.lists) ? data.lists : [];

      // Hybrid preservation: if re-entering the same username over a saved ZIP export,
      // preserve the permanent ZIP base library and merge newly logged RSS items!
      const keepZipBase =
        current.source === "export" &&
        current.films.length > 0 &&
        (current.username.toLowerCase() === username.toLowerCase() ||
          current.username === "letterboxd-export");

      const finalFilms = keepZipBase
        ? mergeRssIntoLibrary(current.films, current.lists, rssFilms, rssLists)
            .films
        : rssFilms;
      const finalLists = keepZipBase
        ? mergeRssIntoLibrary(current.films, current.lists, rssFilms, rssLists)
            .lists
        : rssLists;
      const finalSource: "letterboxd" | "export" = keepZipBase
        ? "export"
        : "letterboxd";
      const stats = computeStats(finalFilms, finalLists);
      const enrichedWithTmdb = Boolean(data.enrichedWithTmdb);

      resetPosterTracking(finalFilms.length);
      set((s) => ({
        hasEntered: true,
        username,
        films: finalFilms,
        lists: finalLists,
        source: finalSource,
        enrichedWithTmdb,
        tmdbConfigured:
          typeof data.tmdbConfigured === "boolean"
            ? data.tmdbConfigured || Boolean(clientKey)
            : s.tmdbConfigured,
        rssSyncStatus: "synced",
        stats,
        shelfTab: "ALL",
        shelfPage: 1,
        idbSavedCount: finalFilms.length,
        libraryVersion: s.libraryVersion + 1,
        isLoading: false,
        error: null,
        activeScene: "exterior",
        spawnFromInterior: false,
        heldMovie: null,
        isInfoDrawerOpen: false,
        selectedList: null,
        hoveredMovieId: null,
        interactionPrompt: null,
        isSearchOpen: false,
        postersLoadedCount: 0,
        postersTotalCount: finalFilms.length,
      }));

      void saveCollectionToIdb({
        hasEntered: true,
        username,
        films: finalFilms,
        lists: finalLists,
        source: finalSource,
        enrichedWithTmdb,
        stats,
        audit: keepZipBase ? current.audit : null,
      });

      startBackgroundLibraryEnrichment(finalFilms, get().updateMovieEnrichment);
      return true;
    } catch {
      set({
        isLoading: false,
        error:
          "Network error reaching Letterboxd. Please retry or import your Letterboxd ZIP / CSV.",
      });
      return false;
    }
  },

  importExportFiles: async (fileList: FileList | File[]) => {
    set({ isLoading: true, error: null });
    try {
      const imported = await parseLetterboxdImportFiles(fileList);
      const currentUsername = get().username;
      const finalUsername =
        imported.username !== "letterboxd-export"
          ? imported.username
          : currentUsername && currentUsername !== "letterboxd-export"
            ? currentUsername
            : imported.username;

      resetPosterTracking(imported.films.length);

      set((s) => ({
        hasEntered: true,
        username: finalUsername,
        films: imported.films,
        lists: imported.lists,
        source: "export",
        enrichedWithTmdb: false,
        rssSyncStatus: "idle",
        stats: imported.stats,
        audit: imported.audit,
        shelfTab: "ALL",
        shelfPage: 1,
        idbSavedCount: imported.films.length,
        libraryVersion: s.libraryVersion + 1,
        isLoading: false,
        error: null,
        heldMovie: null,
        isInfoDrawerOpen: false,
        selectedList: null,
        hoveredMovieId: null,
        interactionPrompt: null,
        isSearchOpen: false,
        postersLoadedCount: 0,
        postersTotalCount: imported.films.length,
      }));

      void saveCollectionToIdb({
        hasEntered: true,
        username: finalUsername,
        films: imported.films,
        lists: imported.lists,
        source: "export",
        enrichedWithTmdb: false,
        stats: imported.stats,
        audit: imported.audit,
      });

      startBackgroundLibraryEnrichment(imported.films, get().updateMovieEnrichment);

      if (finalUsername && finalUsername !== "letterboxd-export") {
        void get().syncRssInBackground();
      }
      return true;
    } catch (err) {
      set({
        isLoading: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to parse Letterboxd export ZIP/CSV.",
      });
      return false;
    }
  },

  switchId: () => {
    if (typeof document !== "undefined" && document.pointerLockElement) {
      document.exitPointerLock();
    }
    set({
      hasEntered: false,
      error: null,
      heldMovie: null,
      isInfoDrawerOpen: false,
      selectedList: null,
      hoveredMovieId: null,
      interactionPrompt: null,
      isSearchOpen: false,
      isPointerLockWanted: false,
    });
  },

  clearError: () => set({ error: null }),

  setActiveScene: (zone: SceneType) => {
    if (get().activeScene !== zone) {
      set({ activeScene: zone });
    }
  },

  transitionToScene: (target: SceneType) => {
    set({ activeScene: target });
  },

  pickUpMovie: (movie) => {
    if (typeof document !== "undefined" && document.pointerLockElement) {
      document.exitPointerLock();
    }
    set({
      heldMovie: movie,
      isInfoDrawerOpen: false,
      selectedList: null,
      isSearchOpen: false,
      isPointerLockWanted: false,
    });
  },

  putBackMovie: () => {
    set({ heldMovie: null, isInfoDrawerOpen: false });
  },

  setInfoDrawerOpen: (open) => set({ isInfoDrawerOpen: open }),

  triggerFlip: () => set((s) => ({ flipCounter: s.flipCounter + 1 })),

  setSelectedList: (list) => {
    if (list && typeof document !== "undefined" && document.pointerLockElement) {
      document.exitPointerLock();
    }
    set({
      selectedList: list,
      heldMovie: list ? null : get().heldMovie,
      isInfoDrawerOpen: false,
    });
  },

  setHoveredMovieId: (id) => set({ hoveredMovieId: id }),

  setHoveringInteractable: (hover) => set({ isHoveringInteractable: hover }),

  setHasPlayerMoved: () => {
    if (!get().hasPlayerMoved) {
      set({ hasPlayerMoved: true });
    }
  },

  setInteractionPrompt: (prompt) => set({ interactionPrompt: prompt }),

  setCatalogTab: (tab) => set({ activeCatalogTab: tab }),

  openCatalogTab: (tab) => {
    if (typeof document !== "undefined" && document.pointerLockElement) {
      document.exitPointerLock();
    }
    set({
      isSearchOpen: true,
      activeCatalogTab: tab,
      isPointerLockWanted: false,
    });
  },

  setSearchOpen: (open) => {
    if (open && typeof document !== "undefined" && document.pointerLockElement) {
      document.exitPointerLock();
    }
    set({ isSearchOpen: open });
  },

  setPointerLockWanted: (wanted) => set({ isPointerLockWanted: wanted }),

  updateMovieEnrichment: (movieId, patch) => {
    const state = get();
    const applyPatch = (f: MovieItem): MovieItem => ({
      ...f,
      posterUrl: f.posterUrl || patch.posterUrl || null,
      tmdbId: f.tmdbId || patch.tmdbId || null,
      director: f.director || patch.director || null,
      runtime: f.runtime || patch.runtime || null,
      genres: f.genres?.length ? f.genres : patch.genres,
      synopsis: f.synopsis || patch.synopsis || null,
    });
    const updatedFilms = state.films.map((f) =>
      f.id === movieId ? applyPatch(f) : f
    );
    const updatedHeld =
      state.heldMovie && state.heldMovie.id === movieId
        ? applyPatch(state.heldMovie)
        : state.heldMovie;
    set({ films: updatedFilms, heldMovie: updatedHeld });
    scheduleIdbCollectionSave(get());
  },

  setPosterProgress: (loaded, total) =>
    set({ postersLoadedCount: loaded, postersTotalCount: total }),

  retryUnmatched: () => {
    requeueMissingEnrichments(get().films, get().updateMovieEnrichment);
  },

  setShelfTab: (tab) => set({ shelfTab: tab, shelfPage: 1 }),

  setShelfPage: (page) => set({ shelfPage: Math.max(1, page) }),

  setShelfCounts: (onShelvesCount, totalShelfPages) =>
    set({ onShelvesCount, totalShelfPages }),

  setHighlightedMovieId: (movieId) => set({ highlightedMovieId: movieId }),

  importJsonMovies: async (rawJson: string) => {
    const parsed = parsePastedFilmsJson(rawJson);
    const current = get();
    const merged = mergeImportedMoviesIntoLibrary(current.films, parsed);
    const stats = computeStats(merged.films, current.lists);
    const finalUsername = current.username?.trim() || "letterboxd-export";

    resetPosterTracking(merged.films.length);

    set((s) => ({
      hasEntered: true,
      username: finalUsername,
      films: merged.films,
      source: "export",
      rssSyncStatus: "idle",
      stats,
      shelfTab: "ALL",
      shelfPage: 1,
      idbSavedCount: merged.films.length,
      libraryVersion: s.libraryVersion + 1,
      isLoading: false,
      error: null,
      postersLoadedCount: 0,
      postersTotalCount: merged.films.length,
    }));

    await saveCollectionToIdb({
      hasEntered: true,
      username: finalUsername,
      films: merged.films,
      lists: current.lists,
      source: "export",
      enrichedWithTmdb: current.enrichedWithTmdb,
      stats,
      audit: current.audit,
    });

    startBackgroundLibraryEnrichment(merged.films, get().updateMovieEnrichment);

    return {
      added: merged.added,
      updated: merged.updated,
      total: merged.films.length,
    };
  },

  addTmdbMovieToShelf: async (
    item: TmdbSearchResultItem,
    memberRating: number | null = null
  ) => {
    const current = get();
    const incoming: MovieItem = {
      id: `tmdb-${item.tmdbId}`,
      title: item.title,
      year: item.year,
      memberRating: memberRating ?? null,
      watchedDate: null,
      tmdbId: item.tmdbId,
      posterUrl: item.posterUrl,
      reviewSnippet: null,
      letterboxdUrl: `https://letterboxd.com/tmdb/${item.tmdbId}/`,
      synopsis: item.synopsis ?? null,
      isWatched: true,
      section: "Watched — All Films",
    };

    const merged = mergeImportedMoviesIntoLibrary(current.films, [incoming]);
    const targetMovieIdx = merged.films.findIndex(
      (f) =>
        f.tmdbId === item.tmdbId ||
        (f.title.toLowerCase() === item.title.toLowerCase() &&
          (f.year ?? null) === (item.year ?? null))
    );
    const updatedFilms = [...merged.films];
    let savedFilm = incoming;
    if (targetMovieIdx >= 0) {
      const existing = updatedFilms[targetMovieIdx];
      savedFilm = {
        ...existing,
        tmdbId: existing.tmdbId ?? item.tmdbId,
        posterUrl: existing.posterUrl ?? item.posterUrl,
        synopsis: existing.synopsis ?? item.synopsis ?? null,
        memberRating:
          memberRating !== null && memberRating !== undefined
            ? memberRating
            : existing.memberRating,
        isWatched: true,
      };
      updatedFilms[targetMovieIdx] = savedFilm;
    }

    const stats = computeStats(updatedFilms, current.lists);
    const finalUsername = current.username?.trim() || "letterboxd-export";

    set((s) => ({
      hasEntered: true,
      username: finalUsername,
      films: updatedFilms,
      source: "export",
      stats,
      idbSavedCount: updatedFilms.length,
      libraryVersion: s.libraryVersion + 1,
      postersTotalCount: updatedFilms.length,
    }));

    await saveCollectionToIdb({
      hasEntered: true,
      username: finalUsername,
      films: updatedFilms,
      lists: current.lists,
      source: "export",
      enrichedWithTmdb: current.enrichedWithTmdb,
      stats,
      audit: current.audit,
    });

    startBackgroundLibraryEnrichment(updatedFilms, get().updateMovieEnrichment);
    return savedFilm;
  },
}));

const emptySubscribe = () => () => {};

/**
 * Safe React 19 client hydration guard to prevent SSR/IndexedDB mismatches.
 */
export function useHasHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}
