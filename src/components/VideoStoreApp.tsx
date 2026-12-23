"use client";

import { useEffect } from "react";
import { CollectionSearchModal } from "@/components/CollectionSearchModal";
import { HeldMovieControlsOverlay } from "@/components/HeldMovieControlsOverlay";
import { HudOverlay } from "@/components/HudOverlay";
import { LandingGate } from "@/components/LandingGate";
import { ListDetailModal } from "@/components/ListDetailModal";
import { MovieInfoDrawer } from "@/components/MovieInfoDrawer";
import { TouchControlsOverlay } from "@/components/TouchControlsOverlay";
import { VideoStoreViewport } from "@/components/three/VideoStoreViewport";
import { useHasHydrated, useVideoStore } from "@/store/useVideoStore";

const FILM_GRAIN_SVG =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E\")";

export function VideoStoreApp() {
  const hydrated = useHasHydrated();
  const idbHydrated = useVideoStore((s) => s.idbHydrated);
  const hasEntered = useVideoStore((s) => s.hasEntered);
  const activeScene = useVideoStore((s) => s.activeScene);
  const hydrateFromIndexedDb = useVideoStore((s) => s.hydrateFromIndexedDb);
  const checkTmdbStatus = useVideoStore((s) => s.checkTmdbStatus);

  useEffect(() => {
    if (hydrated && !idbHydrated) {
      void hydrateFromIndexedDb();
      void checkTmdbStatus();
    }
  }, [hydrated, idbHydrated, hydrateFromIndexedDb, checkTmdbStatus]);

  if (!hydrated || !idbHydrated) {
    return (
      <main className="fixed inset-0 flex h-dvh items-center justify-center bg-[var(--surface-canvas)] font-mono text-sm text-[var(--accent)]">
        Loading Arya&apos;s Video Store...
      </main>
    );
  }

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[var(--surface-canvas)]">
      {/* Live 3D dusk storefront & store world (always visible behind LandingGate too) */}
      <VideoStoreViewport />

      {!hasEntered ? (
        <LandingGate />
      ) : (
        <>
          {/* Subtle CSS vignette + fine film grain inside the showroom */}
          <div
            aria-hidden="true"
            className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-500 ${
              activeScene === "interior" ? "opacity-100" : "opacity-0"
            }`}
          >
            <div
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 58%, rgba(8,10,14,0.36) 100%)",
              }}
            />
            <div
              className="absolute inset-0 opacity-[0.03] mix-blend-overlay"
              style={{ backgroundImage: FILM_GRAIN_SVG }}
            />
          </div>

          <HudOverlay />
          <TouchControlsOverlay />
          <HeldMovieControlsOverlay />
          <MovieInfoDrawer />
          <ListDetailModal />
          <CollectionSearchModal />
        </>
      )}
    </main>
  );
}
