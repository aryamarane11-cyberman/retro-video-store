"use client";

import { Info, RotateCw, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useDeviceCapabilities } from "@/lib/deviceProfile";
import { useVideoStore } from "@/store/useVideoStore";

export function HeldMovieControlsOverlay() {
  const { isTouchPrimary, viewportWidth } = useDeviceCapabilities();
  const heldMovie = useVideoStore((s) => s.heldMovie);
  const isInfoDrawerOpen = useVideoStore((s) => s.isInfoDrawerOpen);
  const triggerFlip = useVideoStore((s) => s.triggerFlip);
  const setInfoDrawerOpen = useVideoStore((s) => s.setInfoDrawerOpen);
  const putBackMovie = useVideoStore((s) => s.putBackMovie);

  if (!heldMovie) return null;

  const isDesktopLayout = !isTouchPrimary && viewportWidth >= 768;

  // On desktop, the side panel handles actions; keep only a clean bottom hint so the 3D case stays the star.
  if (isDesktopLayout) {
    return (
      <div
        style={{
          zIndex: "var(--z-hud)",
          bottom: "max(1rem, env(safe-area-inset-bottom))",
        }}
        className="pointer-events-none fixed inset-x-0 flex justify-center px-4"
      >
        <div className="vsw-panel flex items-center gap-3 rounded-full px-4 py-1.5 text-xs text-[var(--text-muted)]">
          <span>Drag to rotate · Scroll to zoom · Double-click to flip</span>
        </div>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={putBackMovie}
        aria-label="Close held case"
        style={{
          zIndex: "var(--z-tooltip)",
          top: "max(1rem, calc(env(safe-area-inset-top) + 0.5rem))",
          right: "max(1rem, calc(env(safe-area-inset-right) + 0.5rem))",
        }}
        className="vsw-panel-elevated pointer-events-auto fixed flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-primary)] shadow-lg transition hover:border-[var(--accent)]"
      >
        <X className="h-5 w-5" />
      </button>

      <div
        style={{
          zIndex: "var(--z-hud)",
          bottom: "max(1rem, calc(env(safe-area-inset-bottom) + 0.5rem))",
        }}
        className="pointer-events-none fixed inset-x-0 flex flex-col items-center gap-2 px-4"
      >
        <div className="vsw-panel pointer-events-auto flex max-w-[96vw] flex-wrap items-center justify-center gap-2 rounded-2xl px-3.5 py-2 text-xs">
          <span className="text-[11px] text-[var(--text-muted)]">
            Drag to rotate · Pinch to zoom · Tap X to close
          </span>

          <Button variant="secondary" size="sm" onClick={triggerFlip}>
            <RotateCw className="h-3.5 w-3.5 text-[var(--accent)]" />
            Flip
          </Button>

          <Button
            variant={isInfoDrawerOpen ? "primary" : "secondary"}
            size="sm"
            onClick={() => setInfoDrawerOpen(!isInfoDrawerOpen)}
          >
            <Info className="h-3.5 w-3.5" />
            Details
          </Button>

          <Button variant="primary" size="sm" onClick={putBackMovie}>
            <X className="h-3.5 w-3.5" />
            Close
          </Button>
        </div>
      </div>
    </>
  );
}
