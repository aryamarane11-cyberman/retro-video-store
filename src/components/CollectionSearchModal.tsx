"use client";

import {
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  ExternalLink,
  Eye,
  Film,
  FolderArchive,
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  Star,
  UploadCloud,
} from "lucide-react";
import { PasteJsonImportPanel } from "@/components/PasteJsonImportPanel";
import { TmdbAddMovieBar } from "@/components/TmdbAddMovieBar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { buildBaseRackPlans, buildShelfPageLayout } from "@/lib/shelfPlacement";
import { STORE_BASE_DEPTH, STORE_FRONT_Z } from "@/lib/siteLayout";
import { useVideoStore } from "@/store/useVideoStore";

type FilterMode = "all" | "rated" | "unrated" | "liked";
type SortMode = "az" | "recent" | "rating" | "year";

export function CollectionSearchModal() {
  const isSearchOpen = useVideoStore((s) => s.isSearchOpen);
  const activeCatalogTab = useVideoStore((s) => s.activeCatalogTab);
  const films = useVideoStore((s) => s.films);
  const lists = useVideoStore((s) => s.lists);
  const username = useVideoStore((s) => s.username);
  const source = useVideoStore((s) => s.source);
  const tmdbServerConfigured = useVideoStore((s) => s.tmdbServerConfigured);
  const hasClientTmdbKey = useVideoStore((s) => s.hasClientTmdbKey);
  const tmdbKeySaving = useVideoStore((s) => s.tmdbKeySaving);
  const tmdbKeyError = useVideoStore((s) => s.tmdbKeyError);
  const onShelvesCount = useVideoStore((s) => s.onShelvesCount);
  const enrichmentProgress = useVideoStore((s) => s.enrichmentProgress);
  const postersLoadedCount = useVideoStore((s) => s.postersLoadedCount);
  const postersTotalCount = useVideoStore((s) => s.postersTotalCount);
  const error = useVideoStore((s) => s.error);

  const setSearchOpen = useVideoStore((s) => s.setSearchOpen);
  const setCatalogTab = useVideoStore((s) => s.setCatalogTab);
  const pickUpMovie = useVideoStore((s) => s.pickUpMovie);
  const importExportFiles = useVideoStore((s) => s.importExportFiles);
  const saveClientTmdbKey = useVideoStore((s) => s.saveClientTmdbKey);
  const clearClientTmdbKey = useVideoStore((s) => s.clearClientTmdbKey);
  const retryUnmatched = useVideoStore((s) => s.retryUnmatched);
  const setShelfTab = useVideoStore((s) => s.setShelfTab);
  const setShelfPage = useVideoStore((s) => s.setShelfPage);
  const setHighlightedMovieId = useVideoStore((s) => s.setHighlightedMovieId);
  const switchId = useVideoStore((s) => s.switchId);

  const [query, setQuery] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [sortMode, setSortMode] = useState<SortMode>("az");
  const [renderLimit, setRenderLimit] = useState(120);
  const [isDraggingZip, setIsDraggingZip] = useState(false);
  const [showOtherImport, setShowOtherImport] = useState(false);
  const [tmdbInput, setTmdbInput] = useState("");
  const [tmdbSavedFlash, setTmdbSavedFlash] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const counts = useMemo(() => {
    const watched = films.filter((f) => f.isWatched !== false || !f.inWatchlist);
    const rated = watched.filter(
      (f) => f.memberRating !== null && f.memberRating > 0
    ).length;
    const liked = watched.filter((f) => Boolean(f.isLiked)).length;
    const missingPoster = films.filter((f) => !f.posterUrl).length;
    return {
      watchedTotal: watched.length,
      ratedCount: rated,
      unratedCount: watched.length - rated,
      likedCount: liked,
      missingPosterCount: missingPoster,
    };
  }, [films]);

  const shelfLookup = useMemo(() => {
    const backOfHouseZ = STORE_FRONT_Z - STORE_BASE_DEPTH + 3.2;
    const { gondolas, cubbyUnits } = buildBaseRackPlans(backOfHouseZ, [
      "Diary / Recently Logged",
      "Watched — All Films",
      "Watchlist",
      "Top Rated & Likes",
      "Lists",
    ]);
    return buildShelfPageLayout(films, lists, "ALL", 1, gondolas, cubbyUnits)
      .locationByMovieId;
  }, [films, lists]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = films.filter((film) => {
      if (
        filterMode === "rated" &&
        (film.memberRating === null || film.memberRating <= 0)
      ) {
        return false;
      }
      if (
        filterMode === "unrated" &&
        film.memberRating !== null &&
        film.memberRating > 0
      ) {
        return false;
      }
      if (filterMode === "liked" && !film.isLiked) return false;

      if (!q) return true;
      return (
        film.title.toLowerCase().includes(q) ||
        (film.director?.toLowerCase().includes(q) ?? false) ||
        (film.year ? String(film.year).includes(q) : false) ||
        (film.genres?.some((g) => g.toLowerCase().includes(q)) ?? false)
      );
    });

    const sorted = [...list];
    if (sortMode === "az") {
      sorted.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortMode === "recent") {
      sorted.sort((a, b) =>
        (b.watchedDate ?? "").localeCompare(a.watchedDate ?? "")
      );
    } else if (sortMode === "rating") {
      sorted.sort((a, b) => {
        const diff = (b.memberRating ?? -1) - (a.memberRating ?? -1);
        return diff !== 0 ? diff : a.title.localeCompare(b.title);
      });
    } else if (sortMode === "year") {
      sorted.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
    }
    return sorted;
  }, [films, filterMode, query, sortMode]);

  const handleImportChange = async (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await importExportFiles(e.target.files);
      e.target.value = "";
    }
  };

  const handleDropZip = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingZip(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await importExportFiles(e.dataTransfer.files);
    }
  };

  const handleSaveTmdbKey = async () => {
    const ok = await saveClientTmdbKey(tmdbInput);
    if (ok) {
      setTmdbInput("");
      setTmdbSavedFlash(true);
      setTimeout(() => setTmdbSavedFlash(false), 2500);
    }
  };

  const enrichPct =
    enrichmentProgress.total > 0
      ? Math.min(
          100,
          Math.round(
            (enrichmentProgress.completed / enrichmentProgress.total) * 100
          )
        )
      : 0;

  const accountLabel =
    username && username !== "letterboxd-export" ? `@${username}` : "Personal Library";

  return (
    <Modal
      open={isSearchOpen}
      onClose={() => setSearchOpen(false)}
      title="Store Library"
      subtitle={accountLabel}
      headerExtra={
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "films" as const, label: `My Films (${counts.watchedTotal})` },
            { id: "import" as const, label: "Import & Sync" },
            { id: "about" as const, label: "About & Credits" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCatalogTab(tab.id)}
              className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-sm font-medium transition cursor-pointer ${
                activeCatalogTab === tab.id
                  ? "bg-[var(--accent)] text-[#14161b] font-semibold"
                  : "border border-[var(--surface-border)] bg-white/5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      }
    >
      {error && (
        <div className="mx-5 mt-4 rounded-xl border border-rose-400/35 bg-rose-950/55 px-4 py-2.5 text-sm text-rose-200 sm:mx-6">
          {error}
        </div>
      )}

      {/* TAB 1: MY FILMS */}
      {activeCatalogTab === "films" && (
        <div className="flex flex-col sm:flex-1 sm:overflow-hidden">
          <div className="space-y-3 border-b border-[var(--surface-border)] px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setRenderLimit(120);
                  }}
                  placeholder="Search title, year, director, or genre..."
                  className="min-h-[44px] w-full rounded-xl border border-[var(--surface-border)] bg-[#0f1116]/80 py-2 pl-10 pr-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <select
                aria-label="Sort films"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="min-h-[44px] rounded-xl border border-[var(--surface-border)] bg-[#0f1116]/80 px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="az">Sort: Title A–Z</option>
                <option value="recent">Sort: Recent</option>
                <option value="rating">Sort: Highest Rated</option>
                <option value="year">Sort: Release Year</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all" as const, label: `All (${films.length})` },
                  { id: "rated" as const, label: `Rated (${counts.ratedCount})` },
                  { id: "unrated" as const, label: `Unrated (${counts.unratedCount})` },
                  { id: "liked" as const, label: `Liked (${counts.likedCount})` },
                ].map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => {
                      setFilterMode(chip.id);
                      setRenderLimit(120);
                    }}
                    className={`min-h-[36px] rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                      filterMode === chip.id
                        ? "bg-[var(--accent)] text-[#14161b] font-semibold"
                        : "border border-[var(--surface-border)] bg-white/5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 font-mono text-xs text-[var(--text-muted)]">
                <span>
                  Showing {filtered.length} of {films.length} films
                </span>
                <Badge tone="neutral" mono>
                  {onShelvesCount || films.length} on shelves
                </Badge>
              </div>
            </div>
          </div>

          <div className="p-5 sm:flex-1 sm:overflow-y-auto sm:px-6">
            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-[var(--surface-border)] bg-[#0f1116]/50 px-6 py-12 text-center">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  No films match your current search or filter.
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Try clearing the search box or import your full Letterboxd library.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {filtered.slice(0, renderLimit).map((film) => {
                  const shelfLoc = shelfLookup.get(film.id);
                  const posterSrc = film.posterUrl
                    ? film.posterUrl.startsWith("/api/")
                      ? film.posterUrl
                      : `/api/image-proxy?url=${encodeURIComponent(film.posterUrl)}`
                    : null;
                  const isRated =
                    film.memberRating !== null && film.memberRating > 0;

                  return (
                    <div
                      key={film.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--surface-border)] bg-[#0f1116]/60 p-3 transition hover:border-[var(--accent)]/50"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="relative flex h-16 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--surface-border)] bg-[#14161b]">
                          {posterSrc ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={posterSrc}
                              alt={`${film.title} poster`}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Film className="h-4 w-4 text-[var(--accent)]" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {film.title}
                          </h3>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {film.year && (
                              <span className="font-mono text-xs text-[var(--text-muted)]">
                                {film.year}
                              </span>
                            )}
                            <Badge tone={isRated ? "accent" : "neutral"} mono>
                              <Star className="h-3 w-3" />
                              {isRated
                                ? film.memberRating!.toFixed(1)
                                : "Not rated"}
                            </Badge>
                          </div>
                          {shelfLoc && (
                            <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-muted)]">
                              {shelfLoc.locationLabel}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {shelfLoc && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Locate on shelf"
                            aria-label={`Locate ${film.title} on shelf`}
                            onClick={() => {
                              setShelfTab("ALL");
                              setShelfPage(shelfLoc.page);
                              setHighlightedMovieId(film.id);
                              setSearchOpen(false);
                            }}
                          >
                            <Compass className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setHighlightedMovieId(film.id);
                            setSearchOpen(false);
                            pickUpMovie(film);
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect Case
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {filtered.length > renderLimit && (
              <div className="mt-5 flex justify-center">
                <Button
                  variant="secondary"
                  onClick={() => setRenderLimit((prev) => prev + 120)}
                >
                  Show More ({filtered.length - renderLimit} remaining)
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: IMPORT & SYNC */}
      {activeCatalogTab === "import" && (
        <div className="space-y-5 p-5 sm:flex-1 sm:overflow-y-auto sm:p-6">
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip,.csv"
            multiple
            className="hidden"
            onChange={handleImportChange}
          />

          {/* Drag-and-Drop Letterboxd .zip Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingZip(true);
            }}
            onDragLeave={() => setIsDraggingZip(false)}
            onDrop={(e) => void handleDropZip(e)}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
              isDraggingZip
                ? "border-[var(--accent)] bg-[var(--accent)]/10"
                : "border-[var(--surface-border)] bg-[#0f1116]/55"
            }`}
          >
            <UploadCloud className="mx-auto mb-3 h-8 w-8 text-[var(--accent)]" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Import Your Full Letterboxd Library
            </h3>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Shows every film you&apos;ve watched—not just your newest ~50 diary logs.
            </p>

            <ol className="mx-auto mt-4 max-w-md space-y-1.5 text-left text-sm text-[var(--text-muted)]">
              <li>
                <span className="font-mono text-xs text-[var(--accent)]">1.</span>{" "}
                Open{" "}
                <span className="font-mono text-xs text-[var(--text-primary)]">
                  letterboxd.com/settings/data/
                </span>{" "}
                on desktop
              </li>
              <li>
                <span className="font-mono text-xs text-[var(--accent)]">2.</span>{" "}
                Click <strong className="text-[var(--text-primary)]">Export your data</strong>
              </li>
              <li>
                <span className="font-mono text-xs text-[var(--accent)]">3.</span>{" "}
                Drop the <span className="font-mono text-xs text-[var(--text-primary)]">.zip</span>{" "}
                file here
              </li>
            </ol>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <Button
                variant="primary"
                onClick={() => fileInputRef.current?.click()}
              >
                <FolderArchive className="h-4 w-4" />
                Choose .zip or .csv File
              </Button>
              <Button variant="secondary" onClick={switchId}>
                <ArrowLeftRight className="h-4 w-4" />
                Switch Letterboxd Account
              </Button>
            </div>
          </div>

          {/* Poster Artwork Progress + Retry Missing */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--surface-border)] bg-[#0f1116]/55 p-4">
            <div className="min-w-[200px] flex-1">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-[var(--text-primary)]">
                  Poster Artwork
                </span>
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  {postersLoadedCount} / {postersTotalCount || films.length} ready
                  {enrichmentProgress.running ? ` (${enrichPct}%)` : ""}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-300"
                  style={{
                    width: `${
                      enrichmentProgress.running
                        ? enrichPct
                        : postersTotalCount > 0
                          ? Math.round((postersLoadedCount / postersTotalCount) * 100)
                          : 0
                    }%`,
                  }}
                />
              </div>
              {source === "export" && (
                <p className="mt-2 text-xs text-[var(--text-muted)]">
                  Saved permanently on this device and synced with recent watches.
                </p>
              )}
            </div>

            <Button variant="secondary" onClick={retryUnmatched}>
              <RefreshCw
                className={`h-4 w-4 ${enrichmentProgress.running ? "animate-spin" : ""}`}
              />
              Retry Missing Posters ({counts.missingPosterCount})
            </Button>
          </div>

          {/* Collapsible Other Import Options */}
          <div className="rounded-2xl border border-[var(--surface-border)] bg-[#0f1116]/45 p-4">
            <button
              type="button"
              onClick={() => setShowOtherImport((prev) => !prev)}
              className="flex min-h-[36px] w-full items-center justify-between text-sm font-medium text-[var(--text-primary)] cursor-pointer"
            >
              <span>Other import options</span>
              {showOtherImport ? (
                <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
              )}
            </button>

            {showOtherImport && (
              <div className="mt-4 space-y-4">
                <PasteJsonImportPanel compact />
                <TmdbAddMovieBar />

                {!tmdbServerConfigured && (
                  <div className="space-y-2 rounded-xl border border-[var(--surface-border)] bg-[#0f1116]/70 p-3.5">
                    <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
                      <KeyRound className="h-3.5 w-3.5 text-[var(--accent)]" />
                      <span>
                        {hasClientTmdbKey
                          ? "TMDB API key saved in browser"
                          : "Optional: Add your TMDB API key"}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="password"
                        value={tmdbInput}
                        onChange={(e) => setTmdbInput(e.target.value)}
                        placeholder="TMDB v3 API key or v4 token"
                        className="min-h-[40px] min-w-[180px] flex-1 rounded-xl border border-[var(--surface-border)] bg-[#0f1116] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:outline-none"
                      />
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={tmdbKeySaving || !tmdbInput.trim()}
                        onClick={() => void handleSaveTmdbKey()}
                      >
                        {tmdbKeySaving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : tmdbSavedFlash ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : null}
                        {tmdbSavedFlash ? "Saved" : "Save Key"}
                      </Button>
                      {hasClientTmdbKey && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={clearClientTmdbKey}
                        >
                          Clear
                        </Button>
                      )}
                    </div>
                    {tmdbKeyError && (
                      <p className="text-xs text-rose-300">{tmdbKeyError}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ABOUT & CREDITS */}
      {activeCatalogTab === "about" && (
        <div className="space-y-5 p-5 text-sm sm:flex-1 sm:overflow-y-auto sm:p-6">
          <div className="rounded-2xl border border-[var(--surface-border)] bg-[#0f1116]/55 p-5">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              How to Explore
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 text-sm text-[var(--text-muted)] sm:grid-cols-2">
              <div className="space-y-1.5">
                <p className="font-medium text-[var(--text-primary)]">Desktop</p>
                <p>
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-[var(--text-primary)]">
                    WASD
                  </kbd>{" "}
                  to walk ·{" "}
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-[var(--text-primary)]">
                    Mouse
                  </kbd>{" "}
                  to look
                </p>
                <p>
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-[var(--text-primary)]">
                    Click
                  </kbd>{" "}
                  cases, checkout screen, or outdoor posters
                </p>
                <p>
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-[var(--text-primary)]">
                    /
                  </kbd>{" "}
                  opens Library ·{" "}
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-[var(--text-primary)]">
                    Esc
                  </kbd>{" "}
                  closes panels
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="font-medium text-[var(--text-primary)]">
                  Phone &amp; Tablet
                </p>
                <p>Use the bottom-left thumbstick to walk.</p>
                <p>Drag the right half of the screen to look around.</p>
                <p>Drag to spin held cases and pinch to zoom.</p>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[var(--surface-border)]">
              <Button variant="secondary" size="sm" onClick={switchId}>
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Switch Letterboxd Account
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--surface-border)] bg-[#0f1116]/55 p-5">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Credits &amp; Attribution
            </h3>
            <p className="mt-2 leading-relaxed text-[var(--text-muted)]">
              This website uses TMDB and the TMDB APIs but is not endorsed,
              certified, or otherwise approved by TMDB.
            </p>
            <a
              href="https://www.themoviedb.org"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 font-medium text-[var(--accent)] hover:text-[var(--accent-hover)]"
            >
              Visit The Movie Database (TMDB)
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      )}
    </Modal>
  );
}
