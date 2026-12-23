"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Info,
  Lock,
  Search,
  Sparkles,
  Unlock,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { useDeviceCapabilities } from "@/lib/deviceProfile";
import { useVideoStore } from "@/store/useVideoStore";
import type { ShelfTab } from "@/types/movie";

const SHELF_TABS: ShelfTab[] = [
  "ALL",
  "RECENT",
  "HIGHEST RATED",
  "LIKED",
  "UNRATED",
  "A-Z",
];

function formatStoreName(username: string): string {
  const cleaned = username.trim().replace(/^@/, "");
  if (!cleaned || cleaned === "letterboxd-export") {
    return "Arya's Video Store";
  }
  const label = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  return `${label}'s Video Store`;
}

export function HudOverlay() {
  const { isTouchPrimary } = useDeviceCapabilities();
  const username = useVideoStore((s) => s.username);
  const films = useVideoStore((s) => s.films);
  const onShelvesCount = useVideoStore((s) => s.onShelvesCount);
  const shelfTab = useVideoStore((s) => s.shelfTab);
  const shelfPage = useVideoStore((s) => s.shelfPage);
  const totalShelfPages = useVideoStore((s) => s.totalShelfPages);
  const highlightedMovieId = useVideoStore((s) => s.highlightedMovieId);
  const activeScene = useVideoStore((s) => s.activeScene);
  const interactionPrompt = useVideoStore((s) => s.interactionPrompt);
  const isPointerLockWanted = useVideoStore((s) => s.isPointerLockWanted);
  const hoveredMovieId = useVideoStore((s) => s.hoveredMovieId);
  const isHoveringInteractable = useVideoStore((s) => s.isHoveringInteractable);
  const hasPlayerMoved = useVideoStore((s) => s.hasPlayerMoved);
  const heldMovie = useVideoStore((s) => s.heldMovie);
  const selectedList = useVideoStore((s) => s.selectedList);
  const isSearchOpen = useVideoStore((s) => s.isSearchOpen);

  const openCatalogTab = useVideoStore((s) => s.openCatalogTab);
  const switchId = useVideoStore((s) => s.switchId);
  const setPointerLockWanted = useVideoStore((s) => s.setPointerLockWanted);
  const setShelfTab = useVideoStore((s) => s.setShelfTab);
  const setShelfPage = useVideoStore((s) => s.setShelfPage);
  const setHighlightedMovieId = useVideoStore((s) => s.setHighlightedMovieId);

  const [controlsOpen, setControlsOpen] = useState(false);

  const totalFilms = useMemo(
    () =>
      films.filter((f) => f.isWatched !== false || !f.inWatchlist).length ||
      onShelvesCount ||
      films.length,
    [films, onShelvesCount]
  );

  const isOverlayOpen =
    Boolean(heldMovie) || Boolean(selectedList) || isSearchOpen;
  const isAimingTarget = Boolean(hoveredMovieId) || isHoveringInteractable;
  const storeName = formatStoreName(username);

  const handlePromptTap = () => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }));
  };

  return (
    <div
      style={{ zIndex: "var(--z-hud)" }}
      className="safe-area-viewport pointer-events-none fixed inset-0 flex flex-col justify-between sm:p-5"
    >
      <div id="vsw-debug-telemetry" className="sr-only" aria-hidden="true" />

      {/* Top Row: Clean Store Pill (Left) + 3 Icon Actions (Right) */}
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => openCatalogTab("films")}
          className="vsw-panel pointer-events-auto flex min-h-[44px] items-center gap-2.5 rounded-full px-4 py-2 text-left text-sm transition hover:border-[var(--accent)]/60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          title="Open My Films directory (/)"
        >
          <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
          <span className="font-semibold text-[var(--text-primary)]">
            {storeName}
          </span>
          <span className="text-[var(--text-muted)]">·</span>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {totalFilms} films
          </span>
        </button>

        <div className="relative flex flex-col items-end gap-2">
          <Panel className="pointer-events-auto flex items-center gap-1 rounded-full px-1.5 py-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => openCatalogTab("films")}
              aria-label="Library and Search"
              title="Library / Search (/)"
              className="rounded-full"
            >
              <Search className="h-4 w-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setControlsOpen((prev) => !prev)}
              aria-label="Controls and Shelf View"
              title="Controls (?)"
              className={`rounded-full ${
                controlsOpen ? "bg-white/10 text-[var(--text-primary)]" : ""
              }`}
            >
              <HelpCircle className="h-4 w-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => openCatalogTab("about")}
              aria-label="About and Credits"
              title="About & Credits"
              className="rounded-full"
            >
              <Info className="h-4 w-4" />
            </Button>
          </Panel>

          {/* Compact Controls & Shelf Popover (keeps corners clean when closed) */}
          {controlsOpen && !isOverlayOpen && (
            <Panel
              elevated
              className="pointer-events-auto w-72 space-y-3 p-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-[var(--surface-border)] pb-2">
                <span className="font-semibold text-[var(--text-primary)]">
                  Controls &amp; Store Tools
                </span>
                <button
                  type="button"
                  onClick={() => setControlsOpen(false)}
                  className="font-mono text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Close
                </button>
              </div>

              {!isTouchPrimary ? (
                <div className="space-y-2 text-[var(--text-muted)]">
                  <div className="flex items-center justify-between">
                    <span>Move / Sprint</span>
                    <span className="font-mono text-[11px] text-[var(--text-primary)]">
                      WASD / Shift
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Look Around</span>
                    <span className="font-mono text-[11px] text-[var(--text-primary)]">
                      Mouse / Lock
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Pick Up / Interact</span>
                    <span className="font-mono text-[11px] text-[var(--text-primary)]">
                      Click / E
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Open Library</span>
                    <span className="font-mono text-[11px] text-[var(--text-primary)]">
                      / or L
                    </span>
                  </div>

                  <Button
                    variant={isPointerLockWanted ? "primary" : "secondary"}
                    size="sm"
                    onClick={() => setPointerLockWanted(!isPointerLockWanted)}
                    className="mt-1 w-full"
                  >
                    {isPointerLockWanted ? (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        Mouse Locked
                      </>
                    ) : (
                      <>
                        <Unlock className="h-3.5 w-3.5" />
                        Enable Mouse Lock
                      </>
                    )}
                  </Button>
                </div>
              ) : (
                <div className="space-y-1.5 text-[var(--text-muted)]">
                  <p>Left thumbstick: walk around the store.</p>
                  <p>Drag right side: look in 360°.</p>
                  <p>Tap any case, poster, or counter monitor to inspect.</p>
                </div>
              )}

              {activeScene === "interior" && (
                <div className="space-y-2 border-t border-[var(--surface-border)] pt-2.5">
                  <span className="block font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    Shelf Filter
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {SHELF_TABS.map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setShelfTab(tab)}
                        className={`rounded-lg px-2 py-1 font-mono text-[10px] transition cursor-pointer ${
                          shelfTab === tab
                            ? "bg-[var(--accent)] font-bold text-[#14161b]"
                            : "bg-white/5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                  {totalShelfPages > 1 && (
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[var(--text-muted)]">
                        Shelf Page
                      </span>
                      <div className="flex items-center gap-1.5 font-mono">
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={shelfPage <= 1}
                          onClick={() => setShelfPage(shelfPage - 1)}
                          aria-label="Previous shelf page"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </Button>
                        <span className="text-[var(--text-primary)]">
                          {shelfPage} / {totalShelfPages}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={shelfPage >= totalShelfPages}
                          onClick={() => setShelfPage(shelfPage + 1)}
                          aria-label="Next shelf page"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  )}
                  {highlightedMovieId && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setHighlightedMovieId(null)}
                      className="w-full"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                      Clear Highlighted Case
                    </Button>
                  )}
                </div>
              )}

              <div className="border-t border-[var(--surface-border)] pt-2.5">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setControlsOpen(false);
                    switchId();
                  }}
                  className="w-full justify-start"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Switch Letterboxd Account
                </Button>
              </div>
            </Panel>
          )}
        </div>
      </div>

      {/* Subtle Centered Aiming Dot (expands gently over pickable cases, counter CRT, or outdoor posters) */}
      {!isOverlayOpen && !isTouchPrimary && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        >
          <div
            className={`rounded-full border transition-all duration-150 ${
              isAimingTarget
                ? "h-3.5 w-3.5 border-[var(--accent)] bg-[var(--accent)]/35 shadow-[0_0_12px_rgba(217,139,78,0.5)]"
                : "h-1.5 w-1.5 border-black/40 bg-[#f4f1ea]/80"
            }`}
          />
        </div>
      )}

      {/* Bottom Center: Context Prompt + Quiet Keycap Hint Strip */}
      <div className="flex flex-col items-center gap-2.5 pb-1">
        {interactionPrompt && !isOverlayOpen && (
          <button
            type="button"
            onClick={handlePromptTap}
            className="vsw-panel-elevated pointer-events-auto min-h-[44px] rounded-full px-4 py-2 font-mono text-xs font-medium text-[var(--text-primary)] shadow-lg transition hover:border-[var(--accent)]/70 cursor-pointer"
          >
            {interactionPrompt}
          </button>
        )}

        {!isTouchPrimary && !isOverlayOpen && (
          <div
            className={`vsw-panel flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-full px-4 py-1.5 text-xs text-[var(--text-muted)] transition-opacity duration-500 ${
              hasPlayerMoved ? "opacity-35 hover:opacity-95" : "opacity-90"
            }`}
          >
            <span className="flex items-center gap-1.5">
              <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                WASD
              </kbd>
              Move
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                Mouse
              </kbd>
              Look
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                Click
              </kbd>
              Inspect
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                Esc
              </kbd>
              Pause / Close
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
