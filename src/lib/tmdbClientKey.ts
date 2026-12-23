"use client";

const TMDB_KEY_STORAGE = "video-store-tmdb-key";

export function getStoredTmdbKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(TMDB_KEY_STORAGE)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function setStoredTmdbKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = key.trim();
    if (trimmed) {
      window.localStorage.setItem(TMDB_KEY_STORAGE, trimmed);
    } else {
      window.localStorage.removeItem(TMDB_KEY_STORAGE);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
