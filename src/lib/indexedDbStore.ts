"use client";

import type {
  CollectionStats,
  ImportAuditCounts,
  LetterboxdList,
  MovieItem,
} from "@/types/movie";

const DB_NAME = "video-store-web-db";
const DB_VERSION = 1;
const STORE_COLLECTIONS = "collections";
const STORE_POSTERS = "posters";

export interface PersistedCollection {
  hasEntered: boolean;
  username: string;
  films: MovieItem[];
  lists: LetterboxdList[];
  source: "letterboxd" | "export";
  enrichedWithTmdb: boolean;
  stats?: CollectionStats;
  audit?: ImportAuditCounts | null;
}

export interface CachedFilmEnrichment {
  key: string;
  posterUrl: string | null;
  tmdbId?: string | null;
  director?: string | null;
  runtime?: number | null;
  genres?: string[];
  synopsis?: string | null;
  resolvedAt: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;
let storagePersistRequested = false;

function requestPersistentStorageOnce(): void {
  if (storagePersistRequested || typeof navigator === "undefined") return;
  storagePersistRequested = true;
  try {
    void navigator.storage?.persist?.().catch(() => {});
  } catch {
    // Fail silently if unsupported or denied
  }
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  requestPersistentStorageOnce();
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_COLLECTIONS)) {
          db.createObjectStore(STORE_COLLECTIONS);
        }
        if (!db.objectStoreNames.contains(STORE_POSTERS)) {
          db.createObjectStore(STORE_POSTERS, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function saveCollectionToIdb(
  collection: PersistedCollection
): Promise<void> {
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_COLLECTIONS, "readwrite");
      tx.objectStore(STORE_COLLECTIONS).put(collection, "current");
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadCollectionFromIdb(): Promise<PersistedCollection | null> {
  const db = await openDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_COLLECTIONS, "readonly");
      const req = tx.objectStore(STORE_COLLECTIONS).get("current");
      req.onsuccess = () =>
        resolve((req.result as PersistedCollection | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function getPosterCacheKey(movie: MovieItem): string {
  const slugMatch = movie.letterboxdUrl?.match(/\/film\/([^/?#]+)/i);
  if (slugMatch) {
    return `film:${slugMatch[1].toLowerCase()}`;
  }
  const normTitle = movie.title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${normTitle}::${movie.year ?? ""}`;
}

export async function getCachedFilmEnrichment(
  key: string
): Promise<CachedFilmEnrichment | null> {
  const db = await openDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_POSTERS, "readonly");
      const req = tx.objectStore(STORE_POSTERS).get(key);
      req.onsuccess = () => {
        const rec = req.result as CachedFilmEnrichment | undefined;
        resolve(rec ?? null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setCachedFilmEnrichment(
  key: string,
  patch: Omit<CachedFilmEnrichment, "key" | "resolvedAt">
): Promise<void> {
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_POSTERS, "readwrite");
      const rec: CachedFilmEnrichment = {
        key,
        ...patch,
        resolvedAt: Date.now(),
      };
      tx.objectStore(STORE_POSTERS).put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
