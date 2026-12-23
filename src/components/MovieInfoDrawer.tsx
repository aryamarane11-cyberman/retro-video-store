"use client";

import { useEffect } from "react";
import { Calendar, Clock, ExternalLink, Film, RotateCw, Star, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { useDeviceCapabilities } from "@/lib/deviceProfile";
import { useVideoStore } from "@/store/useVideoStore";

function formatRating(rating: number | null): string {
  if (rating === null || rating <= 0) return "Not rated";
  const full = Math.floor(rating);
  const half = rating - full >= 0.5 ? "½" : "";
  return `${"★".repeat(full)}${half} (${rating.toFixed(1)}/5)`;
}

export function MovieInfoDrawer() {
  const { isTouchPrimary, viewportWidth } = useDeviceCapabilities();
  const heldMovie = useVideoStore((s) => s.heldMovie);
  const isInfoDrawerOpen = useVideoStore((s) => s.isInfoDrawerOpen);
  const setInfoDrawerOpen = useVideoStore((s) => s.setInfoDrawerOpen);
  const triggerFlip = useVideoStore((s) => s.triggerFlip);
  const putBackMovie = useVideoStore((s) => s.putBackMovie);

  const isDesktopLayout = !isTouchPrimary && viewportWidth >= 768;
  const showSideCard = Boolean(heldMovie) && (isDesktopLayout || isInfoDrawerOpen);

  useEffect(() => {
    if (!heldMovie) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isInfoDrawerOpen && !isDesktopLayout) {
          setInfoDrawerOpen(false);
        } else {
          putBackMovie();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [heldMovie, isDesktopLayout, isInfoDrawerOpen, putBackMovie, setInfoDrawerOpen]);

  if (!heldMovie || !showSideCard) return null;

  const posterSrc = heldMovie.posterUrl
    ? heldMovie.posterUrl.startsWith("/api/")
      ? heldMovie.posterUrl
      : `/api/image-proxy?url=${encodeURIComponent(heldMovie.posterUrl)}`
    : null;

  const isRated =
    heldMovie.memberRating !== null && heldMovie.memberRating > 0;

  return (
    <div
      style={{ zIndex: "var(--z-modal)" }}
      className="safe-area-viewport pointer-events-none fixed inset-0 flex justify-end p-3 sm:p-5"
    >
      <Panel
        elevated
        aria-label="Movie details"
        className="pointer-events-auto flex max-h-[calc(100dvh-2rem)] w-full max-w-sm flex-col overflow-hidden"
      >
        {/* Crisp Header + Unmistakable Close (Esc) */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--surface-border)] px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-snug text-[var(--text-primary)] sm:text-xl">
              {heldMovie.title}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-[var(--text-muted)]">
              {heldMovie.year && <span>{heldMovie.year}</span>}
              {heldMovie.runtime && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {heldMovie.runtime} min
                </span>
              )}
              {heldMovie.director && (
                <span className="truncate font-sans text-xs text-[var(--text-muted)]">
                  Dir. {heldMovie.director}
                </span>
              )}
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              if (!isDesktopLayout && isInfoDrawerOpen) {
                setInfoDrawerOpen(false);
              } else {
                putBackMovie();
              }
            }}
            aria-label="Close details"
            className="shrink-0"
          >
            <X className="h-4 w-4" />
            <span>Close</span>
            <span className="hidden font-mono text-[10px] text-[var(--text-muted)] sm:inline">
              (Esc)
            </span>
          </Button>
        </div>

        {/* Scrollable Details Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="flex gap-3.5">
            <div className="relative h-32 w-22 shrink-0 overflow-hidden rounded-xl border border-[var(--surface-border)] bg-[#0f1116]">
              {posterSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={posterSrc}
                  alt={`${heldMovie.title} poster`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center">
                  <Film className="mb-1 h-5 w-5 text-[var(--accent)]" />
                  <span className="line-clamp-2 text-[10px] font-semibold text-[var(--text-primary)]">
                    {heldMovie.title}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-1 flex-col justify-center gap-2">
              <div>
                <p className="mb-1 text-xs text-[var(--text-muted)]">
                  Your Rating
                </p>
                <Badge tone={isRated ? "accent" : "neutral"} mono>
                  <Star className="h-3 w-3" />
                  {formatRating(heldMovie.memberRating)}
                </Badge>
              </div>

              {heldMovie.watchedDate && (
                <div className="flex items-center gap-1.5 font-mono text-xs text-[var(--text-muted)]">
                  <Calendar className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>{heldMovie.watchedDate}</span>
                </div>
              )}
            </div>
          </div>

          {heldMovie.genres && heldMovie.genres.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {heldMovie.genres.map((genre) => (
                <Badge key={genre}>{genre}</Badge>
              ))}
            </div>
          )}

          {heldMovie.reviewSnippet && (
            <div className="rounded-xl border border-[var(--accent)]/25 bg-[var(--accent)]/10 p-3.5">
              <p className="mb-1 text-xs font-semibold text-[var(--accent)]">
                Your Review
              </p>
              <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                “{heldMovie.reviewSnippet}”
              </p>
            </div>
          )}

          {heldMovie.synopsis && (
            <div className="rounded-xl border border-[var(--surface-border)] bg-[#0f1116]/55 p-3.5">
              <p className="mb-1 text-xs font-semibold text-[var(--text-muted)]">
                Synopsis
              </p>
              <p className="text-sm leading-relaxed text-[var(--text-primary)]/90">
                {heldMovie.synopsis}
              </p>
            </div>
          )}
        </div>

        {/* Clean Action Footer */}
        <div className="flex items-center gap-2 border-t border-[var(--surface-border)] px-5 py-3.5">
          <Button variant="secondary" size="sm" onClick={triggerFlip}>
            <RotateCw className="h-3.5 w-3.5 text-[var(--accent)]" />
            Flip Case
          </Button>
          <a
            href={heldMovie.letterboxdUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[#14161b] transition hover:bg-[var(--accent-hover)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open on Letterboxd
          </a>
        </div>
      </Panel>
    </div>
  );
}
