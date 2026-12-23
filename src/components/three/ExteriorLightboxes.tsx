"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Html, Text } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type { ExteriorTextureBundle } from "@/lib/exteriorPbrTextures";
import {
  LOT_STREETLAMP_SPECS,
  ZONE_A_BOARDS,
  ZONE_C_MONOLITH_POS,
  ZONE_C_MONOLITH_ROT_Y,
} from "@/lib/siteLayout";
import { getStoredTmdbKey } from "@/lib/tmdbClientKey";
import { useVideoStore } from "@/store/useVideoStore";

export interface UpcomingBannerMovie {
  id: string;
  title: string;
  releaseDate: string;
  posterPath: string | null;
  backdropPath: string | null;
  posterUrl: string | null;
  backdropUrl: string | null;
  popularity: number;
}

function formatReleaseTooltip(releaseDate: string): string {
  if (!releaseDate) return "Upcoming";
  const parsed = new Date(`${releaseDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return `Upcoming • ${releaseDate}`;
  const formatted = parsed.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
  return `Upcoming • ${formatted}`;
}

function useUpcomingArtworkTexture(
  imageUrl: string | null,
  fallbackTex: THREE.Texture
): THREE.Texture {
  const [loadedEntry, setLoadedEntry] = useState<{
    url: string;
    tex: THREE.Texture;
  } | null>(null);

  const activeTex =
    loadedEntry && imageUrl && loadedEntry.url === imageUrl
      ? loadedEntry.tex
      : fallbackTex;

  useEffect(() => {
    if (!imageUrl) return;

    let cancelled = false;
    let loadedTex: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");

    loader.load(
      imageUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
        loadedTex = tex;
        setLoadedEntry({ url: imageUrl, tex });
      },
      undefined,
      () => {
        if (!cancelled) {
          setLoadedEntry(null);
        }
      }
    );

    return () => {
      cancelled = true;
      loadedTex?.dispose();
    };
  }, [imageUrl]);

  return activeTex;
}

function UpcomingPanelSurface({
  entry,
  width,
  height,
  landscape,
  heroBacklit,
  slotIndex,
  extPbr,
  isLiveTmdb,
}: {
  entry: UpcomingBannerMovie | null;
  width: number;
  height: number;
  landscape: boolean;
  heroBacklit?: boolean;
  slotIndex: number;
  extPbr: ExteriorTextureBundle;
  isLiveTmdb: boolean;
}) {
  const fallbackTex = landscape
    ? extPbr.landscapeFallbacks[slotIndex % extPbr.landscapeFallbacks.length]
    : extPbr.lightboxFallbacks[slotIndex % extPbr.lightboxFallbacks.length];

  const targetUrl = entry
    ? landscape
      ? entry.backdropUrl ?? entry.posterUrl
      : entry.posterUrl ?? entry.backdropUrl
    : null;

  const tex = useUpcomingArtworkTexture(targetUrl, fallbackTex);
  const [hovered, setHovered] = useState(false);

  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = "pointer";
    useVideoStore.getState().setHoveringInteractable(true);
    setHovered(true);
  };
  const handleOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = "auto";
    useVideoStore.getState().setHoveringInteractable(false);
    setHovered(false);
  };
  const handleTap = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    setHovered((prev) => !prev);
  };

  if (heroBacklit) {
    return (
      <group>
        {/* Brushed dark-aluminum bezel */}
        <mesh castShadow receiveShadow onPointerOver={handleOver} onPointerOut={handleOut} onClick={handleTap}>
          <boxGeometry args={[width + 0.14, height + 0.14, 0.11]} />
          <meshStandardMaterial color="#18202c" metalness={0.78} roughness={0.32} />
        </mesh>
        <mesh position={[0, 0, 0.032]}>
          <boxGeometry args={[width + 0.06, height + 0.06, 0.06]} />
          <meshStandardMaterial color="#64748b" metalness={0.82} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, 0.065]} onPointerOver={handleOver} onPointerOut={handleOut} onClick={handleTap}>
          <planeGeometry args={[width, height]} />
          <meshStandardMaterial
            color="#ffffff"
            map={tex}
            emissive="#ffffff"
            emissiveMap={tex}
            emissiveIntensity={1.15}
            roughness={0.25}
            metalness={0.03}
          />
        </mesh>
        <mesh position={[0, 0, 0.073]}>
          <planeGeometry args={[width + 0.03, height + 0.03]} />
          <meshPhysicalMaterial
            color="#f8fafc"
            transparent
            opacity={0.05}
            depthWrite={false}
            roughness={0.06}
            metalness={0.08}
            envMapIntensity={1.1}
          />
        </mesh>
        {hovered && (
          <Html position={[0, -height / 2 - 0.18, 0.1]} center distanceFactor={8}>
            <div className="vsw-panel-elevated pointer-events-none w-max max-w-[240px] rounded-xl px-3 py-2 text-left shadow-xl">
              {isLiveTmdb && entry ? (
                <>
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {entry.title}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[var(--accent)]">
                    {formatReleaseTooltip(entry.releaseDate)}
                  </p>
                  <p className="mt-1 text-[11px] leading-snug text-[var(--text-muted)]">
                    Upcoming theatrical showcase
                  </p>
                </>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  Coming Soon · Upcoming showcase
                </p>
              )}
            </div>
          </Html>
        )}
      </group>
    );
  }

  return (
    <group>
      {/* Clean dark steel trim frame + vividly lit dusk vinyl panel */}
      <mesh castShadow receiveShadow onPointerOver={handleOver} onPointerOut={handleOut} onClick={handleTap}>
        <boxGeometry args={[width + 0.09, height + 0.09, 0.07]} />
        <meshStandardMaterial color="#1b2230" metalness={0.55} roughness={0.46} />
      </mesh>
      <mesh position={[0, 0, 0.038]} onPointerOver={handleOver} onPointerOut={handleOut} onClick={handleTap}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial
          color="#ffffff"
          map={tex}
          normalMap={extPbr.vinylNormalMap}
          normalScale={new THREE.Vector2(0.32, 0.32)}
          roughnessMap={extPbr.vinylRoughnessMap}
          roughness={0.65}
          metalness={0.02}
          emissive="#fff6e8"
          emissiveMap={tex}
          emissiveIntensity={0.62}
        />
      </mesh>
      {hovered && (
        <Html position={[0, -height / 2 - 0.16, 0.1]} center distanceFactor={8}>
          <div className="vsw-panel-elevated pointer-events-none w-max max-w-[240px] rounded-xl px-3 py-2 text-left shadow-xl">
            {isLiveTmdb && entry ? (
              <>
                <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {entry.title}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[var(--accent)]">
                  {formatReleaseTooltip(entry.releaseDate)}
                </p>
                <p className="mt-1 text-[11px] leading-snug text-[var(--text-muted)]">
                  Upcoming theatrical showcase
                </p>
              </>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">
                Coming Soon · Upcoming showcase
              </p>
            )}
          </div>
        </Html>
      )}
    </group>
  );
}

function StreetPoleFlag({
  entry,
  position,
  rotationY,
  sideSign,
  width,
  height,
  slotIndex,
  phaseOffset,
  extPbr,
  isLiveTmdb,
  registerSwayRef,
}: {
  entry: UpcomingBannerMovie | null;
  position: [number, number, number];
  rotationY: number;
  sideSign: 1 | -1;
  width: number;
  height: number;
  slotIndex: number;
  phaseOffset: number;
  extPbr: ExteriorTextureBundle;
  isLiveTmdb: boolean;
  registerSwayRef: (
    idx: number,
    el: THREE.Group | null,
    phase: number
  ) => void;
}) {
  const fallbackTex =
    extPbr.lightboxFallbacks[slotIndex % extPbr.lightboxFallbacks.length];
  const targetUrl = entry ? entry.posterUrl ?? entry.backdropUrl : null;
  const tex = useUpcomingArtworkTexture(targetUrl, fallbackTex);
  const [hovered, setHovered] = useState(false);

  const bracketLen = width + 0.14;
  const centerOffsetX = sideSign * (width / 2 + 0.11);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Top & bottom slim dark-metal horizontal mounting brackets */}
      <mesh position={[sideSign * (bracketLen / 2 + 0.04), height / 2 + 0.03, 0]} castShadow>
        <boxGeometry args={[bracketLen, 0.036, 0.036]} />
        <meshStandardMaterial color="#1e293b" metalness={0.78} roughness={0.34} />
      </mesh>
      <mesh position={[sideSign * (bracketLen / 2 + 0.04), -height / 2 - 0.03, 0]} castShadow>
        <boxGeometry args={[bracketLen, 0.036, 0.036]} />
        <meshStandardMaterial color="#1e293b" metalness={0.78} roughness={0.34} />
      </mesh>

      {/* Swinging vertical double-sided matte woven cloth banner */}
      <group
        position={[centerOffsetX, 0, 0]}
        ref={(el) => registerSwayRef(slotIndex, el, phaseOffset)}
      >
        {/* Top & bottom brass grommets */}
        {[-width * 0.36, width * 0.36].map((gx, gIdx) => (
          <group key={gIdx}>
            <mesh position={[gx, height / 2 - 0.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.016, 0.016, 0.022, 8]} />
              <meshStandardMaterial color="#d4a354" metalness={0.85} roughness={0.25} />
            </mesh>
            <mesh position={[gx, -height / 2 + 0.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.016, 0.016, 0.022, 8]} />
              <meshStandardMaterial color="#d4a354" metalness={0.85} roughness={0.25} />
            </mesh>
          </group>
        ))}

        {/* Double-sided lit dusk woven cloth banner mesh */}
        <mesh
          castShadow
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            setHovered(false);
          }}
        >
          <boxGeometry args={[width, height, 0.012]} />
          <meshStandardMaterial
            color="#ffffff"
            map={tex}
            normalMap={extPbr.vinylNormalMap}
            normalScale={new THREE.Vector2(0.38, 0.38)}
            roughnessMap={extPbr.vinylRoughnessMap}
            roughness={0.68}
            metalness={0.02}
            emissive="#fff3e0"
            emissiveMap={tex}
            emissiveIntensity={0.55}
            side={THREE.DoubleSide}
          />
        </mesh>

        {hovered && (
          <Html position={[0, -height / 2 - 0.16, 0.08]} center distanceFactor={8}>
            <div className="pointer-events-none whitespace-nowrap rounded-lg border border-amber-400/50 bg-slate-950/90 px-2.5 py-1 font-mono text-[11px] text-amber-100 shadow-lg">
              {isLiveTmdb && entry ? (
                <>
                  <span className="font-bold text-amber-300">
                    {formatReleaseTooltip(entry.releaseDate)}
                  </span>
                  {" · "}
                  {entry.title}
                </>
              ) : (
                "Coming Soon · Connect TMDB Key for live posters"
              )}
            </div>
          </Html>
        )}
      </group>
    </group>
  );
}

/**
 * Curated Upcoming-Only Exterior Showcase across 3 strictly upright zones:
 *   Zone A: 5 freestanding staggered pole-mounted billboards along the road/lot edge
 *   Zone B: Double-sided vertical matte fabric flags on parking & road streetlights
 *   Zone C: ONE single architectural stepped showcase monolith on the right outer flank
 *
 * Brick storefront & side walls remain completely bare/clean.
 * Zero Letterboxd watched/diary fallback—strictly global TMDB upcoming releases
 * or clean typographic placeholders when TMDB_API_KEY is missing.
 */
export function ExteriorLightboxes({
  extPbr,
  onTmdbDetected,
}: {
  extPbr: ExteriorTextureBundle;
  floorY?: number;
  onTmdbDetected?: (configured: boolean) => void;
}) {
  const tmdbConfigured = useVideoStore((s) => s.tmdbConfigured);
  const [sourceState, setSourceState] = useState<
    "loading" | "tmdb" | "missing_key" | "error"
  >("loading");
  const [items, setItems] = useState<UpcomingBannerMovie[]>([]);

  useEffect(() => {
    let active = true;
    const key = getStoredTmdbKey();
    fetch("/api/tmdb/upcoming-banners", {
      headers: key ? { "x-tmdb-key": key } : undefined,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            source?: "tmdb" | "missing_key" | "error";
            items?: UpcomingBannerMovie[];
          } | null
        ) => {
          if (!active || !data) return;
          const isTmdb =
            data.source === "tmdb" &&
            Array.isArray(data.items) &&
            data.items.length > 0;
          setSourceState(data.source ?? "error");
          onTmdbDetected?.(isTmdb);
          if (isTmdb && data.items) {
            setItems(data.items);
          } else {
            setItems([]);
          }
        }
      )
      .catch(() => {
        if (!active) return;
        setSourceState("error");
      });
    return () => {
      active = false;
    };
  }, [onTmdbDetected, tmdbConfigured]);

  const isLiveTmdb = sourceState === "tmdb" && items.length > 0;
  const pickMovie = (idx: number): UpcomingBannerMovie | null =>
    isLiveTmdb ? items[idx % items.length] : null;

  // Damped breeze sway refs for Zone B hanging pole flags
  const swayNodesRef = useRef<
    Map<number, { el: THREE.Group; phase: number }>
  >(new Map());
  const swayClockRef = useRef(0);

  const registerSwayRef = (
    idx: number,
    el: THREE.Group | null,
    phase: number
  ) => {
    if (el) {
      swayNodesRef.current.set(idx, { el, phase });
    } else {
      swayNodesRef.current.delete(idx);
    }
  };

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    swayClockRef.current += delta;
    const t = swayClockRef.current;
    swayNodesRef.current.forEach(({ el, phase }) => {
      el.rotation.z = Math.sin(t * 1.45 + phase) * 0.025;
      el.rotation.x = Math.cos(t * 1.15 + phase * 1.3) * 0.035;
    });
  });

  // Zone A: 4 upright freestanding H-post billboards along South Parkway grass verge
  const zoneABoards = ZONE_A_BOARDS;

  // Zone B: Hanging vertical streetlamp flags synced directly to LOT_STREETLAMP_SPECS
  const zoneBFlags = useMemo(
    () =>
      LOT_STREETLAMP_SPECS.filter((l) => l.hasFlag).map((l, idx) => ({
        id: `flag-${l.id}`,
        pos: [l.position[0], l.position[1] + 2.88, l.position[2]] as [number, number, number],
        rotY: l.rotationY,
        sideSign: l.flagSide ?? (-1 as const),
        w: 0.74,
        h: 1.11,
        phase: 0.3 + idx * 0.9,
      })),
    []
  );

  // Zone C: Dedicated 5.65m Architectural Staggered Movie Collage Board (8 upright panels front + 5 reverse)
  const zoneCFrontFrames = useMemo(
    () => [
      {
        id: "collage-center-hero",
        pos: [0.0, 2.16, 0.19] as [number, number, number],
        w: 1.24,
        h: 1.86,
        landscape: false,
        heroBacklit: true,
      },
      {
        id: "collage-left-top",
        pos: [-1.74, 2.52, 0.15] as [number, number, number],
        w: 1.76,
        h: 0.99,
        landscape: true,
        heroBacklit: false,
      },
      {
        id: "collage-left-bot-a",
        pos: [-2.24, 1.15, 0.24] as [number, number, number],
        w: 0.8,
        h: 1.2,
        landscape: false,
        heroBacklit: false,
      },
      {
        id: "collage-left-bot-b",
        pos: [-1.26, 1.18, 0.12] as [number, number, number],
        w: 0.8,
        h: 1.2,
        landscape: false,
        heroBacklit: false,
      },
      {
        id: "collage-right-top-a",
        pos: [1.22, 2.42, 0.13] as [number, number, number],
        w: 0.8,
        h: 1.2,
        landscape: false,
        heroBacklit: false,
      },
      {
        id: "collage-right-top-b",
        pos: [2.22, 2.42, 0.23] as [number, number, number],
        w: 0.8,
        h: 1.2,
        landscape: false,
        heroBacklit: true,
      },
      {
        id: "collage-right-bot",
        pos: [1.74, 1.02, 0.17] as [number, number, number],
        w: 1.76,
        h: 0.99,
        landscape: true,
        heroBacklit: false,
      },
      {
        id: "collage-center-bot",
        pos: [0.0, 0.68, 0.14] as [number, number, number],
        w: 1.18,
        h: 0.66,
        landscape: true,
        heroBacklit: false,
      },
    ],
    []
  );

  const zoneCBackFrames = useMemo(
    () => [
      {
        id: "collage-back-hero",
        pos: [0, 1.96, -0.18] as [number, number, number],
        w: 1.24,
        h: 1.86,
        landscape: false,
        heroBacklit: true,
      },
      {
        id: "collage-back-l1",
        pos: [-1.68, 2.28, -0.15] as [number, number, number],
        w: 1.84,
        h: 1.04,
        landscape: true,
        heroBacklit: false,
      },
      {
        id: "collage-back-l2",
        pos: [-1.68, 1.08, -0.22] as [number, number, number],
        w: 0.84,
        h: 1.26,
        landscape: false,
        heroBacklit: false,
      },
      {
        id: "collage-back-r1",
        pos: [1.68, 2.22, -0.22] as [number, number, number],
        w: 0.88,
        h: 1.32,
        landscape: false,
        heroBacklit: false,
      },
      {
        id: "collage-back-r2",
        pos: [1.68, 1.0, -0.15] as [number, number, number],
        w: 1.84,
        h: 1.04,
        landscape: true,
        heroBacklit: false,
      },
    ],
    []
  );

  return (
    <group>
      {/* ==================== ZONE A: FREESTANDING LOT-EDGE MINI-BILLBOARDS ==================== */}
      {zoneABoards.map((b, idx) => {
        const panelCenterY = b.poleH + b.h / 2;
        const postSpanX = Math.max(0.45, b.w * 0.36);
        return (
          <group key={b.id} position={b.pos} rotation={[0, b.rotY, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
              <planeGeometry args={[b.w + 0.5, 0.9]} />
              <meshBasicMaterial
                map={extPbr.rectShadowMap}
                transparent
                opacity={0.55}
                depthWrite={false}
              />
            </mesh>
            {[-postSpanX, postSpanX].map((px, pIdx) => (
              <group key={pIdx} position={[px, 0, 0]}>
                <mesh position={[0, 0.09, 0]} castShadow receiveShadow>
                  <cylinderGeometry args={[0.14, 0.17, 0.18, 10]} />
                  <meshStandardMaterial color="#475569" roughness={0.86} />
                </mesh>
                <mesh position={[0, panelCenterY / 2, -0.02]} castShadow>
                  <boxGeometry args={[0.09, panelCenterY, 0.09]} />
                  <meshStandardMaterial color="#1e293b" metalness={0.72} roughness={0.38} />
                </mesh>
              </group>
            ))}
            <group position={[0, panelCenterY, 0.04]}>
              {/* Top-mounted slim LED billboard flood hood */}
              <group position={[0, b.h / 2 + 0.09, 0.14]}>
                <mesh castShadow>
                  <boxGeometry args={[Math.min(b.w * 0.72, 1.9), 0.045, 0.24]} />
                  <meshStandardMaterial color="#18202c" metalness={0.72} roughness={0.35} />
                </mesh>
                <mesh position={[0, -0.024, 0.04]}>
                  <boxGeometry args={[Math.min(b.w * 0.65, 1.7), 0.012, 0.08]} />
                  <meshStandardMaterial color="#fffbeb" emissive="#ffe5ba" emissiveIntensity={1.5} />
                </mesh>
              </group>
              <UpcomingPanelSurface
                entry={pickMovie(idx)}
                width={b.w}
                height={b.h}
                landscape={b.landscape}
                heroBacklit={b.heroBacklit}
                slotIndex={idx}
                extPbr={extPbr}
                isLiveTmdb={isLiveTmdb}
              />
            </group>
          </group>
        );
      })}

      {/* ==================== ZONE B: HANGING VERTICAL STREETLAMP POLE FLAGS ==================== */}
      {zoneBFlags.map((fl, idx) => (
        <StreetPoleFlag
          key={fl.id}
          entry={pickMovie(idx + 4)}
          position={fl.pos}
          rotationY={fl.rotY}
          sideSign={fl.sideSign}
          width={fl.w}
          height={fl.h}
          slotIndex={idx + 4}
          phaseOffset={fl.phase}
          extPbr={extPbr}
          isLiveTmdb={isLiveTmdb}
          registerSwayRef={registerSwayRef}
        />
      ))}

      {/* ==================== ZONE C: DEDICATED 5.65m MOVIE COLLAGE MONOLITH (West/SW Lawn Terrace) ==================== */}
      <group position={ZONE_C_MONOLITH_POS} rotation={[0, ZONE_C_MONOLITH_ROT_Y, 0]}>
        {/* Paved concrete terrace pad integrated cleanly into West/SW turf */}
        <mesh position={[0, -0.02, 0]} receiveShadow>
          <boxGeometry args={[6.6, 0.08, 2.6]} />
          <meshStandardMaterial
            map={extPbr.concreteMap}
            normalMap={extPbr.concreteNormalMap}
            color="#949aa6"
            roughness={0.86}
          />
        </mesh>
        {/* Ground contact shadow */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
          <planeGeometry args={[6.25, 1.75]} />
          <meshBasicMaterial
            map={extPbr.rectShadowMap}
            transparent
            opacity={0.62}
            depthWrite={false}
          />
        </mesh>

        {/* Concrete architectural footings + twin raised dark-steel piers */}
        {[-2.2, 2.2].map((px, pIdx) => (
          <group key={pIdx} position={[px, 0, 0]}>
            <mesh position={[0, 0.1, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.72, 0.2, 0.72]} />
              <meshStandardMaterial
                map={extPbr.concreteMap}
                normalMap={extPbr.concreteNormalMap}
                color="#606776"
                roughness={0.86}
              />
            </mesh>
            <mesh position={[0, 1.75, 0]} castShadow>
              <boxGeometry args={[0.2, 3.3, 0.24]} />
              <meshStandardMaterial color="#181f2c" metalness={0.76} roughness={0.35} />
            </mesh>
          </group>
        ))}

        {/* Solid dark charcoal architectural backing gallery panel (5.65m x 3.05m) */}
        <mesh position={[0, 1.78, 0]} castShadow receiveShadow>
          <boxGeometry args={[5.65, 3.05, 0.16]} />
          <meshStandardMaterial color="#171b24" metalness={0.55} roughness={0.44} />
        </mesh>
        {[-2.8, -0.92, 0.92, 2.8].map((sx, sIdx) => (
          <mesh key={sIdx} position={[sx, 1.78, 0]} castShadow>
            <boxGeometry args={[0.08, 3.1, 0.2]} />
            <meshStandardMaterial color="#273244" metalness={0.75} roughness={0.34} />
          </mesh>
        ))}

        {/* Top gallery canopy hood + warm architectural wash both sides */}
        <mesh position={[0, 3.35, 0]} castShadow>
          <boxGeometry args={[5.82, 0.12, 0.92]} />
          <meshStandardMaterial color="#18202c" metalness={0.72} roughness={0.35} />
        </mesh>
        <mesh position={[0, 3.285, 0.32]}>
          <boxGeometry args={[5.35, 0.022, 0.1]} />
          <meshStandardMaterial color="#fffbeb" emissive="#ffd29a" emissiveIntensity={1.65} />
        </mesh>
        <mesh position={[0, 3.285, -0.32]}>
          <boxGeometry args={[5.35, 0.022, 0.1]} />
          <meshStandardMaterial color="#fffbeb" emissive="#ffd29a" emissiveIntensity={1.65} />
        </mesh>

        {/* Front & Reverse Metal Header Plaques */}
        {[
          { z: 0.47, rotY: 0 },
          { z: -0.47, rotY: Math.PI },
        ].map((hdr, hIdx) => (
          <group key={hIdx} position={[0, 3.35, hdr.z]} rotation={[0, hdr.rotY, 0]}>
            <mesh>
              <boxGeometry args={[3.35, 0.24, 0.03]} />
              <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.5} />
            </mesh>
            <Text
              position={[0, 0, 0.02]}
              fontSize={0.105}
              color="#fde68a"
              anchorX="center"
              anchorY="middle"
            >
              COMING SOON • FEATURED RELEASES
            </Text>
          </group>
        ))}

        {/* Front 8-Frame Staggered Upright Masonry Collage (SE South Driveway side) */}
        {zoneCFrontFrames.map((fr, idx) => (
          <group key={fr.id} position={fr.pos}>
            <UpcomingPanelSurface
              entry={pickMovie(idx)}
              width={fr.w}
              height={fr.h}
              landscape={fr.landscape}
              heroBacklit={fr.heroBacklit}
              slotIndex={idx}
              extPbr={extPbr}
              isLiveTmdb={isLiveTmdb}
            />
          </group>
        ))}

        {/* Reverse 5-Frame Staggered Gallery Collage (NW Spawn / Storefront side) */}
        {zoneCBackFrames.map((fr, idx) => (
          <group key={fr.id} position={fr.pos} rotation={[0, Math.PI, 0]}>
            <UpcomingPanelSurface
              entry={pickMovie(idx + 8)}
              width={fr.w}
              height={fr.h}
              landscape={fr.landscape}
              heroBacklit={fr.heroBacklit}
              slotIndex={idx + 8}
              extPbr={extPbr}
              isLiveTmdb={isLiveTmdb}
            />
          </group>
        ))}
      </group>
    </group>
  );
}
