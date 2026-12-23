"use client";

import { useState, type FormEvent } from "react";
import { Check, Eye, Film, Loader2, Plus, Search } from "lucide-react";
import type { TmdbSearchResultItem } from "@/app/api/tmdb/search/route";
import { Button } from "@/components/ui/Button";
import { getStoredTmdbKey } from "@/lib/tmdbClientKey";
import { useVideoStore } from "@/store/useVideoStore";
import type { MovieItem } from "@/types/movie";

const RATING_OPTIONS: { label: string; value: string }[] = [
  { label: "Not rated", value: "" },
  { label: "5.0 ★", value: "5" },
  { label: "4.5 ★", value: "4.5" },
  { label: "4.0 ★", value: "4" },
  { label: "3.5 ★", value: "3.5" },
  { label: "3.0 ★", value: "3" },
  { label: "2.5 ★", value: "2.5" },
  { label: "2.0 ★", value: "2" },
  { label: "1.5 ★", value: "1.5" },
  { label: "1.0 ★", value: "1" },
  { label: "0.5 ★", value: "0.5" },
];

export function TmdbAddMovieBar() {
  const addTmdbMovieToShelf = useVideoStore((s) => s.addTmdbMovieToShelf);
  const pickUpMovie = useVideoStore((s) => s.pickUpMovie);

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<TmdbSearchResultItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedRatings, setSelectedRatings] = useState<Record<string, string>>({});
  const [addedMovies, setAddedMovies] = useState<Record<string, MovieItem>>({});
  const [addingId, setAddingId] = useState<string | null>(null);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2) {
      setErrorMsg("Type at least 2 characters to search.");
      return;
    }

    setSearching(true);
    setErrorMsg(null);
    setHasSearched(true);
    try {
      const headers: Record<string, string> = {};
      const clientKey = getStoredTmdbKey();
      if (clientKey) headers["x-tmdb-key"] = clientKey;

      const res = await fetch(`/api/tmdb/search?q=${encodeURIComponent(q)}`, {
        headers,
      });
      const data = (await res.json()) as {
        configured?: boolean;
        items?: TmdbSearchResultItem[];
        error?: string;
      };

      if (!res.ok) {
        setErrorMsg(data.error ?? "Search failed.");
        setResults([]);
        return;
      }

      if (data.configured === false) {
        setErrorMsg("Add a TMDB API key first to search films.");
        setResults([]);
        return;
      }

      setResults(Array.isArray(data.items) ? data.items : []);
    } catch {
      setErrorMsg("Network error searching TMDB.");
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleAdd = async (item: TmdbSearchResultItem) => {
    setAddingId(item.tmdbId);
    try {
      const rawRating = selectedRatings[item.tmdbId] ?? "";
      const ratingNum = rawRating !== "" ? Number(rawRating) : null;
      const saved = await addTmdbMovieToShelf(item, ratingNum);
      setAddedMovies((prev) => ({ ...prev, [item.tmdbId]: saved }));
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--surface-border)] bg-[#0f1116]/70 p-3.5">
      <form onSubmit={handleSearch} className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          Add Single Film
        </span>
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title (e.g. Whiplash)..."
            className="min-h-[40px] w-full rounded-xl border border-[var(--surface-border)] bg-[#0f1116] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
        <Button type="submit" variant="primary" size="sm" disabled={searching}>
          {searching ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Search className="h-3.5 w-3.5" />
          )}
          Search
        </Button>
      </form>

      {errorMsg && <p className="mt-2 text-xs text-rose-300">{errorMsg}</p>}

      {hasSearched && !searching && !errorMsg && results.length === 0 && (
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          No matching films found for &ldquo;{query.trim()}&rdquo;.
        </p>
      )}

      {results.length > 0 && (
        <div className="mt-3 grid max-h-56 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
          {results.map((item) => {
            const addedFilm = addedMovies[item.tmdbId];
            const isAdding = addingId === item.tmdbId;
            return (
              <div
                key={item.tmdbId}
                className="flex items-center gap-2.5 rounded-xl border border-[var(--surface-border)] bg-[#14161b] p-2"
              >
                {item.posterUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.posterUrl}
                    alt={`${item.title} poster`}
                    className="h-14 w-10 shrink-0 rounded-lg bg-[#0f1116] object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--surface-border)] bg-[#0f1116] text-[var(--text-muted)]">
                    <Film className="h-4 w-4" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {item.title}
                  </p>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">
                    {item.year ?? "Year unknown"}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <select
                      aria-label={`Rating for ${item.title}`}
                      value={selectedRatings[item.tmdbId] ?? ""}
                      onChange={(e) =>
                        setSelectedRatings((prev) => ({
                          ...prev,
                          [item.tmdbId]: e.target.value,
                        }))
                      }
                      className="rounded-lg border border-[var(--surface-border)] bg-[#0f1116] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    >
                      {RATING_OPTIONS.map((opt) => (
                        <option key={opt.value || "none"} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    {addedFilm ? (
                      <>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                          <Check className="h-3 w-3" />
                          Added
                        </span>
                        <button
                          type="button"
                          onClick={() => pickUpMovie(addedFilm)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--surface-border)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-primary)] hover:border-[var(--accent)] cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          Inspect
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isAdding}
                        onClick={() => void handleAdd(item)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-0.5 text-[11px] font-semibold text-[#14161b] transition hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        {isAdding ? "Adding..." : "Add to Shelf"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
