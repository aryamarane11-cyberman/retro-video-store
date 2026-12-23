"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Environment, Html, Text } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { ExteriorLightboxes } from "@/components/three/ExteriorLightboxes";
import { FirstPersonRig } from "@/components/three/FirstPersonRig";
import { HeldMovieInspector } from "@/components/three/HeldMovieInspector";
import { LotFoliage } from "@/components/three/LotFoliage";
import { OptionalGltf } from "@/components/three/OptionalGltf";
import {
  DEFAULT_TAXI_COLLIDER,
  TaxiModel,
} from "@/components/three/TaxiModel";
import type { AABB } from "@/lib/collision";
import { getSpineCanvasTexture } from "@/lib/caseCoverTextures";
import {
  createExteriorTextureBundle,
  type ExteriorTextureBundle,
} from "@/lib/exteriorPbrTextures";
import {
  createBotanicalTextureBundle,
  createTaperedBranchGeometry,
} from "@/lib/foliageBotanical";
import { createInteriorTextureBundle } from "@/lib/interiorPbrTextures";
import { useDeviceCapabilities } from "@/lib/deviceProfile";
import {
  getCachedPosterTexture,
  setPosterProgressListener,
  subscribePosterTexture,
  type FilmEnrichmentPatch,
} from "@/lib/posterTextures";
import {
  getFallbackCoverTexture,
  getListBinderTexture,
  getRetroPosterTexture,
} from "@/lib/proceduralTextures";
import {
  buildBaseRackPlans,
  buildShelfPageLayout,
  type CubbyUnitPlan,
  type GondolaPlan,
  type SlotItem,
} from "@/lib/shelfPlacement";
import {
  APRON_FRONT_Z,
  CEILING_Y,
  DOOR_CENTER_X,
  DOOR_HALF_W,
  DOOR_HEIGHT,
  EAST_APRON_MAX_X,
  EAST_BARRIER_X,
  EAST_ROAD_CENTER_X,
  EAST_ROAD_MAX_X,
  EAST_SIDEWALK_MAX_X,
  EAST_SIDEWALK_MIN_X,
  FACADE_TOP_Y,
  FASCIA_BOTTOM_Y,
  FLOOR_Y,
  FRONT_ADA_AISLE_X,
  FRONT_ADA_LINE_XS,
  FRONT_ADA_STALL_XS,
  FRONT_STD_LINE_XS,
  FRONT_STD_STALL_XS,
  FRONT_WALK_HALF_W,
  GLASS_TOP_Y,
  HORIZ_LANE_MAX_Z,
  HORIZ_LANE_MIN_Z,
  INITIAL_PLAYER_SPAWN,
  INNER_EAST_ADA_AISLE_Z,
  INNER_EAST_ADA_ZS,
  INNER_EAST_LINE_ZS,
  INNER_EAST_STD_BOT_ZS,
  INNER_EAST_STD_TOP_ZS,
  INTERIOR_CEILING_HEIGHT,
  LOT_MAX_X,
  LOT_MIN_X,
  LOT_MIN_Z,
  LOT_STREETLAMP_SPECS,
  OUTER_EAST_LINE_ZS,
  OUTER_EAST_STALL_ZS,
  PLAYER_EYE_HEIGHT,
  ROOF_BOTTOM_Y,
  ROOF_TOP_Y,
  SE_ISLAND_BOUNDS,
  SOUTH_BARRIER_Z,
  SOUTH_LINE_XS,
  SOUTH_ROAD_CENTER_Z,
  SOUTH_ROAD_MAX_Z,
  SOUTH_ROAD_MIN_Z,
  SOUTH_SIDEWALK_MAX_Z,
  SOUTH_SIDEWALK_MIN_Z,
  SOUTH_STALL_XS,
  STORE_BASE_DEPTH,
  STORE_BASE_WIDTH,
  STORE_FRONT_Z,
  SW_DRIVEWAY_CENTER_X,
  ZONE_A_BOARDS,
  ZONE_C_MONOLITH_POS,
} from "@/lib/siteLayout";
import { useVideoStore } from "@/store/useVideoStore";
import type { LetterboxdList, MovieItem, ShelfSection } from "@/types/movie";

const DUSK_FOG_COLOR = "#31303b";
const HDRI_ROT_Y = 0.85;

interface BrowsingTablePlan {
  id: string;
  x: number;
  z: number;
}

interface RoomStructurePlan {
  roomWidth: number;
  roomDepth: number;
  backZ: number;
  backOfHouseZ: number;
  gondolas: GondolaPlan[];
  cubbyUnits: CubbyUnitPlan[];
  browsingTables: BrowsingTablePlan[];
  pinboardPos: [number, number, number];
  staticColliders: AABB[];
  bounds: AABB;
  counterX: number;
  counterZ: number;
}

function buildRoomStructure(
  films: MovieItem[],
  lists: LetterboxdList[]
): RoomStructurePlan {
  const hasWatched = films.some((f) => f.isWatched !== false || !f.inWatchlist);
  const hasDiary = films.some((f) => Boolean(f.watchedDate));
  const hasWatchlist = films.some((f) => Boolean(f.inWatchlist));
  const hasTop = films.some((f) => (f.memberRating ?? 0) >= 4 || Boolean(f.isLiked));

  const activeSections: ShelfSection[] = [];
  if (hasDiary) activeSections.push("Diary / Recently Logged");
  if (hasWatched) activeSections.push("Watched — All Films");
  if (hasWatchlist) activeSections.push("Watchlist");
  if (hasTop) activeSections.push("Top Rated & Likes");
  if (lists.length > 0) activeSections.push("Lists");

  const roomWidth = STORE_BASE_WIDTH;
  const halfW = roomWidth / 2; // 9.25m
  const roomDepth = STORE_BASE_DEPTH;
  const backZ = STORE_FRONT_Z - roomDepth;
  const backOfHouseZ = backZ + 3.2;

  const { gondolas, cubbyUnits } = buildBaseRackPlans(
    backOfHouseZ,
    activeSections
  );

  const browsingTables: BrowsingTablePlan[] = [
    { id: "table-east-1", x: 7.95, z: -11.4 },
    { id: "table-east-2", x: 7.95, z: -14.4 },
    { id: "table-east-3", x: 7.95, z: -17.4 },
  ];
  const pinboardPos: [number, number, number] = [7.15, FLOOR_Y, -8.65];

  const counterX = -6.75;
  const counterZ = -14.0;

  const staticColliders: AABB[] = [
    { label: "wall-left", minX: -halfW - 0.35, maxX: -halfW + 0.04, minZ: backZ - 0.35, maxZ: STORE_FRONT_Z + 0.2 },
    { label: "wall-right", minX: halfW - 0.04, maxX: halfW + 0.35, minZ: backZ - 0.35, maxZ: STORE_FRONT_Z + 0.2 },
    { label: "wall-back", minX: -halfW - 0.35, maxX: halfW + 0.35, minZ: backZ - 0.35, maxZ: backZ + 0.04 },
    { label: "wall-back-partition", minX: -halfW, maxX: halfW, minZ: backOfHouseZ - 0.22, maxZ: backOfHouseZ + 0.08 },

    { label: "front-wall-left", minX: -halfW - 0.35, maxX: DOOR_CENTER_X - DOOR_HALF_W, minZ: STORE_FRONT_Z - 0.16, maxZ: STORE_FRONT_Z + 0.16 },
    { label: "front-wall-right", minX: DOOR_CENTER_X + DOOR_HALF_W, maxX: halfW + 0.35, minZ: STORE_FRONT_Z - 0.16, maxZ: STORE_FRONT_Z + 0.16 },

    { label: "checkout-counter", minX: counterX - 0.85, maxX: counterX + 0.82, minZ: counterZ - 3.15, maxZ: counterZ + 3.15 },

    { label: "front-credenza", minX: 1.9, maxX: 3.7, minZ: -8.8, maxZ: -8.1 },
    { label: "indoor-ficus", minX: -2.95, maxX: -2.15, minZ: -8.25, maxZ: -7.45 },

    ...browsingTables.map((t) => ({
      label: t.id,
      minX: t.x - 0.88,
      maxX: t.x + 0.88,
      minZ: t.z - 0.88,
      maxZ: t.z + 0.88,
    })),

    {
      label: "letterboxd-pinboard",
      minX: pinboardPos[0] - 0.98,
      maxX: pinboardPos[0] + 0.98,
      minZ: pinboardPos[2] - 0.38,
      maxZ: pinboardPos[2] + 0.38,
    },

    ...gondolas.map((g) => {
      const spanX = g.axis === "z" ? g.width : g.length;
      const spanZ = g.axis === "z" ? g.length : g.width;
      return {
        label: g.id,
        minX: g.x - spanX / 2 - 0.04,
        maxX: g.x + spanX / 2 + 0.04,
        minZ: g.z - spanZ / 2 - 0.04,
        maxZ: g.z + spanZ / 2 + 0.04,
      };
    }),

    ...cubbyUnits.map((cu) => ({
      label: cu.id,
      minX: cu.position[0] - cu.length / 2,
      maxX: cu.position[0] + cu.length / 2,
      minZ: cu.position[2] - 0.25,
      maxZ: cu.position[2] + 0.25,
    })),

    ...LOT_STREETLAMP_SPECS.map((l) => ({
      label: l.id,
      minX: l.position[0] - 0.32,
      maxX: l.position[0] + 0.32,
      minZ: l.position[2] - 0.32,
      maxZ: l.position[2] + 0.32,
    })),

    { label: "ext-trash-bin", minX: 1.55, maxX: 2.15, minZ: -6.45, maxZ: -5.85 },
    { label: "ext-front-pot", minX: -2.15, maxX: -1.55, minZ: -6.45, maxZ: -5.85 },
    { label: "ext-bike-rack", minX: -6.2, maxX: -4.7, minZ: -5.8, maxZ: -5.2 },

    {
      label: "se-landscaped-island",
      minX: SE_ISLAND_BOUNDS.minX,
      maxX: SE_ISLAND_BOUNDS.maxX,
      minZ: SE_ISLAND_BOUNDS.minZ,
      maxZ: SE_ISLAND_BOUNDS.maxZ,
    },
    { label: "front-left-cap", minX: -15.6, maxX: -13.15, minZ: -2.4, maxZ: 2.5 },
    { label: "front-right-cap", minX: 9.65, maxX: 11.85, minZ: -2.4, maxZ: 2.5 },
    { label: "front-left-mulch", minX: -10.6, maxX: -6.5, minZ: -6.72, maxZ: -5.68 },
    { label: "front-right-mulch", minX: 2.6, maxX: 9.1, minZ: -6.72, maxZ: -5.68 },
    { label: "east-planting-strip", minX: 11.25, maxX: 12.15, minZ: -20.6, maxZ: -4.2 },

    ...[
      [-19.4, -24.2],
      [-18.8, -14.2],
      [-20.4, 3.8],
      [-20.2, 11.6],
      [-7.5, -27.8],
      [4.2, -27.6],
      [17.8, -25.4],
      [1.5, 15.1],
      [21.8, 15.1],
      [30.1, -19.5],
      [30.1, -0.5],
    ].map(([tx, tz], i) => ({
      label: `tree-trunk-${i}`,
      minX: tx - 0.45,
      maxX: tx + 0.45,
      minZ: tz - 0.45,
      maxZ: tz + 0.45,
    })),

    ...ZONE_A_BOARDS.map((b) => ({
      label: b.id,
      minX: b.pos[0] - (Math.abs(Math.sin(b.rotY)) > 0.7 ? 0.45 : b.w / 2 + 0.15),
      maxX: b.pos[0] + (Math.abs(Math.sin(b.rotY)) > 0.7 ? 0.45 : b.w / 2 + 0.15),
      minZ: b.pos[2] - (Math.abs(Math.sin(b.rotY)) > 0.7 ? b.w / 2 + 0.15 : 0.45),
      maxZ: b.pos[2] + (Math.abs(Math.sin(b.rotY)) > 0.7 ? b.w / 2 + 0.15 : 0.45),
    })),
    {
      label: "showcase-monolith",
      minX: ZONE_C_MONOLITH_POS[0] - 2.65,
      maxX: ZONE_C_MONOLITH_POS[0] + 2.65,
      minZ: ZONE_C_MONOLITH_POS[2] - 1.55,
      maxZ: ZONE_C_MONOLITH_POS[2] + 1.55,
    },

    { label: "road-south-barrier", minX: LOT_MIN_X - 0.4, maxX: LOT_MAX_X + 0.4, minZ: SOUTH_BARRIER_Z - 0.35, maxZ: SOUTH_BARRIER_Z + 0.35 },
    { label: "road-east-barrier", minX: EAST_BARRIER_X - 0.35, maxX: EAST_BARRIER_X + 0.35, minZ: LOT_MIN_Z - 0.4, maxZ: SOUTH_BARRIER_Z + 0.4 },
    { label: "lot-west-fence", minX: LOT_MIN_X - 0.4, maxX: LOT_MIN_X + 0.45, minZ: LOT_MIN_Z, maxZ: SOUTH_BARRIER_Z },
    { label: "lot-north-fence", minX: LOT_MIN_X, maxX: LOT_MAX_X, minZ: LOT_MIN_Z - 0.4, maxZ: LOT_MIN_Z + 0.45 },
  ];

  const bounds: AABB = {
    minX: LOT_MIN_X + 0.85,
    maxX: EAST_BARRIER_X - 0.45,
    minZ: LOT_MIN_Z + 0.85,
    maxZ: SOUTH_BARRIER_Z - 0.45,
  };

  return {
    roomWidth,
    roomDepth,
    backZ,
    backOfHouseZ,
    gondolas,
    cubbyUnits,
    browsingTables,
    pinboardPos,
    staticColliders,
    bounds,
    counterX,
    counterZ,
  };
}

function StreetLamp({
  position,
  rotationY = 0,
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.22, 0.28, 0.32, 8]} />
        <meshStandardMaterial color="#525a67" roughness={0.78} metalness={0.18} />
      </mesh>
      <mesh position={[0, 2.25, 0]} castShadow>
        <cylinderGeometry args={[0.055, 0.085, 4.1, 10]} />
        <meshStandardMaterial color="#1f2937" metalness={0.72} roughness={0.34} />
      </mesh>
      <mesh position={[0.45, 4.28, 0]} rotation={[0, 0, -0.14]} castShadow>
        <boxGeometry args={[1.0, 0.065, 0.065]} />
        <meshStandardMaterial color="#1f2937" metalness={0.72} roughness={0.34} />
      </mesh>
      <mesh position={[0.92, 4.34, 0]} castShadow>
        <boxGeometry args={[0.42, 0.09, 0.22]} />
        <meshStandardMaterial color="#1f2937" metalness={0.68} roughness={0.38} />
      </mesh>
      <mesh position={[0.92, 4.28, 0]}>
        <boxGeometry args={[0.32, 0.03, 0.16]} />
        <meshStandardMaterial
          color="#fffbeb"
          emissive="#ffba63"
          emissiveIntensity={2.1}
        />
      </mesh>
      <mesh position={[0.92, 2.35, 0]}>
        <coneGeometry args={[2.1, 4.2, 20, 1, true]} />
        <meshBasicMaterial
          color="#ffca85"
          transparent
          opacity={0.045}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

function ClosedBarrierGate({
  position,
  rotationY = 0,
  armWidth = 5.4,
}: {
  position: [number, number, number];
  rotationY?: number;
  armWidth?: number;
}) {
  const halfArm = armWidth / 2;
  const stripePositions = useMemo(() => {
    const arr: number[] = [];
    for (let x = -halfArm + 0.6; x < halfArm - 0.3; x += 1.0) {
      arr.push(x);
    }
    return arr;
  }, [halfArm]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[-halfArm - 0.1, 0.56, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.36, 1.12, 0.34]} />
        <meshStandardMaterial color="#d99a16" roughness={0.42} metalness={0.35} />
      </mesh>
      <mesh position={[-halfArm - 0.1, 1.15, 0]}>
        <sphereGeometry args={[0.06, 10, 10]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.9} />
      </mesh>
      <mesh position={[halfArm + 0.1, 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.08, 1.0, 10]} />
        <meshStandardMaterial color="#334155" metalness={0.68} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.92, 0]} castShadow>
        <boxGeometry args={[armWidth, 0.09, 0.05]} />
        <meshStandardMaterial color="#eab308" roughness={0.42} metalness={0.25} />
      </mesh>
      {stripePositions.map((sx, idx) => (
        <mesh key={idx} position={[sx, 0.92, 0]}>
          <boxGeometry args={[0.42, 0.094, 0.054]} />
          <meshStandardMaterial color="#18181b" roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * 2-Sided Infinite Horizon Corner Roads (South Avenue + East Avenue meeting at SE 90° intersection).
 */
function TwoSidedCornerRoads({ extPbr }: { extPbr: ExteriorTextureBundle }) {
  const southRoadMat = useMemo(() => extPbr.createRoadVariant(24.0), [extPbr]);
  const eastNorthMat = useMemo(() => extPbr.createRoadVariant(12.2), [extPbr]);
  const eastSouthMat = useMemo(() => extPbr.createRoadVariant(10.0), [extPbr]);

  const southLampXs = useMemo(
    () => [-175, -125, -75, -35, -8.5, 5.2, 22, 62, 112, 162],
    []
  );
  const eastLampZs = useMemo(
    () => [-165, -115, -65, -28, 38, 78, 128, 178],
    []
  );
  const farBlocks = useMemo(
    () =>
      [
        { pos: [-110, 4.5, 48], size: [26, 9, 14] },
        { pos: [-64, 5.2, 46], size: [22, 10.4, 14] },
        { pos: [-12, 3.8, 50], size: [20, 7.6, 12] },
        { pos: [34, 4.8, 48], size: [22, 9.6, 14] },
        { pos: [88, 5.4, 50], size: [24, 10.8, 15] },
        { pos: [62, 4.6, 12], size: [16, 9.2, 22] },
        { pos: [64, 4.8, -28], size: [18, 9.6, 20] },
        { pos: [60, 4.4, -72], size: [20, 8.8, 16] },
        { pos: [-58, 4.2, -16], size: [18, 8.4, 24] },
        { pos: [-54, 4.0, -68], size: [20, 8.0, 14] },
      ] as { pos: [number, number, number]; size: [number, number, number] }[],
    []
  );

  return (
    <group>
      {/* 1. SOUTH INFINITE AVENUE (E-W: X = -270..+290, Z = 17.8..30.4) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[10, -0.006, SOUTH_ROAD_CENTER_Z]} receiveShadow>
        <planeGeometry args={[560, 12.6]} />
        <meshStandardMaterial
          map={southRoadMat.map}
          roughnessMap={southRoadMat.roughnessMap}
          normalMap={southRoadMat.normalMap}
          normalScale={new THREE.Vector2(0.85, 0.85)}
          roughness={1.0}
          metalness={0.08}
          envMapIntensity={1.25}
        />
      </mesh>

      {/* 2. EAST INFINITE AVENUE (N-S at X = 39.5, split cleanly around SE intersection Z=17.8..30.4) */}
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]} position={[EAST_ROAD_CENTER_X, -0.006, -131.1]} receiveShadow>
        <planeGeometry args={[297.8, 12.6]} />
        <meshStandardMaterial
          map={eastNorthMat.map}
          roughnessMap={eastNorthMat.roughnessMap}
          normalMap={eastNorthMat.normalMap}
          normalScale={new THREE.Vector2(0.85, 0.85)}
          roughness={1.0}
          metalness={0.08}
          envMapIntensity={1.25}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]} position={[EAST_ROAD_CENTER_X, -0.006, 155.2]} receiveShadow>
        <planeGeometry args={[249.6, 12.6]} />
        <meshStandardMaterial
          map={eastSouthMat.map}
          roughnessMap={eastSouthMat.roughnessMap}
          normalMap={eastSouthMat.normalMap}
          normalScale={new THREE.Vector2(0.85, 0.85)}
          roughness={1.0}
          metalness={0.08}
          envMapIntensity={1.25}
        />
      </mesh>

      {/* SE 90° Corner Intersection Pad + Directional Turn Arrows */}
      <group position={[EAST_ROAD_CENTER_X, 0, SOUTH_ROAD_CENTER_Z]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.003, 0]} receiveShadow>
          <planeGeometry args={[12.8, 12.8]} />
          <meshStandardMaterial
            map={extPbr.asphaltMap}
            roughnessMap={extPbr.asphaltRoughnessMap}
            normalMap={extPbr.asphaltNormalMap}
            roughness={1.0}
            metalness={0.08}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-3.2, 0.003, 3.0]}>
          <planeGeometry args={[2.0, 2.0]} />
          <meshStandardMaterial map={extPbr.turnArrowMap} transparent opacity={0.82} depthWrite={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, Math.PI]} position={[3.2, 0.003, -3.0]}>
          <planeGeometry args={[2.0, 2.0]} />
          <meshStandardMaterial map={extPbr.turnArrowMap} transparent opacity={0.82} depthWrite={false} />
        </mesh>
      </group>

      {/* Far-Side Concrete Sidewalks & Curbs across South & East Avenues */}
      <mesh position={[10, 0.05, SOUTH_ROAD_MAX_Z + 1.3]} receiveShadow>
        <boxGeometry args={[560, 0.12, 2.6]} />
        <meshStandardMaterial map={extPbr.concreteMap} normalMap={extPbr.concreteNormalMap} roughness={0.9} />
      </mesh>
      <mesh position={[EAST_ROAD_MAX_X + 1.3, 0.05, 0]} receiveShadow>
        <boxGeometry args={[2.6, 0.12, 560]} />
        <meshStandardMaterial map={extPbr.concreteMap} normalMap={extPbr.concreteNormalMap} roughness={0.9} />
      </mesh>

      {/* Closed South Perimeter Curbs, Dark Steel Pipe Guardrails & SW Driveway Barrier Gate */}
      <mesh position={[-20.2, 0.1, SOUTH_BARRIER_Z]} receiveShadow>
        <boxGeometry args={[6.8, 0.22, 0.34]} />
        <meshStandardMaterial color="#4b515e" roughness={0.88} />
      </mesh>
      <mesh position={[11.2, 0.1, SOUTH_BARRIER_Z]} receiveShadow>
        <boxGeometry args={[44.0, 0.22, 0.34]} />
        <meshStandardMaterial color="#4b515e" roughness={0.88} />
      </mesh>
      <mesh position={[-20.2, 0.68, SOUTH_BARRIER_Z]} castShadow>
        <boxGeometry args={[6.6, 0.06, 0.06]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.38} />
      </mesh>
      <mesh position={[11.2, 0.68, SOUTH_BARRIER_Z]} castShadow>
        <boxGeometry args={[43.6, 0.06, 0.06]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.38} />
      </mesh>
      <ClosedBarrierGate position={[SW_DRIVEWAY_CENTER_X, 0, SOUTH_BARRIER_Z]} armWidth={5.7} />

      {/* Closed East Perimeter Curb & Pipe Guardrail */}
      <mesh position={[EAST_BARRIER_X, 0.1, -6.7]} receiveShadow>
        <boxGeometry args={[0.34, 0.22, 48.8]} />
        <meshStandardMaterial color="#4b515e" roughness={0.88} />
      </mesh>
      <mesh position={[EAST_BARRIER_X, 0.68, -6.7]} castShadow>
        <boxGeometry args={[0.06, 0.06, 48.6]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.38} />
      </mesh>

      {/* North & West Outer Lawn Perimeter Fences */}
      <mesh position={[LOT_MIN_X + 0.1, 0.45, -6.7]} castShadow>
        <boxGeometry args={[0.14, 0.9, 48.8]} />
        <meshStandardMaterial color="#1f2937" roughness={0.75} metalness={0.35} />
      </mesh>
      <mesh position={[4.75, 0.45, LOT_MIN_Z + 0.1]} castShadow>
        <boxGeometry args={[56.5, 0.9, 0.14]} />
        <meshStandardMaterial color="#1f2937" roughness={0.75} metalness={0.35} />
      </mesh>

      {/* Marching Cobra-Head Streetlights along South & East Infinite Avenues */}
      {southLampXs.map((lx) => (
        <group key={`sl-${lx}`}>
          {lx < -24 || lx > 34 ? (
            <StreetLamp position={[lx, 0, SOUTH_ROAD_MIN_Z - 0.35]} rotationY={-Math.PI / 2} />
          ) : null}
          <StreetLamp position={[lx, 0, SOUTH_ROAD_MAX_Z + 0.45]} rotationY={Math.PI / 2} />
        </group>
      ))}
      {eastLampZs.map((lz) => (
        <group key={`el-${lz}`}>
          <StreetLamp position={[EAST_ROAD_MAX_X + 0.45, 0, lz]} rotationY={Math.PI} />
        </group>
      ))}

      {/* Utility Poles + Overhead Wires along South Sidewalk */}
      {[-150, -100, -50, 0, 50, 100, 150].map((ux, idx) => (
        <group key={ux} position={[ux, 0, SOUTH_ROAD_MAX_Z + 2.2]}>
          <mesh position={[0, 3.6, 0]}>
            <cylinderGeometry args={[0.09, 0.13, 7.2, 8]} />
            <meshStandardMaterial color="#271e1a" roughness={0.92} />
          </mesh>
          <mesh position={[0, 6.7, 0]}>
            <boxGeometry args={[0.12, 0.12, 1.5]} />
            <meshStandardMaterial color="#2d231e" roughness={0.9} />
          </mesh>
          {idx < 6 && (
            <>
              <mesh position={[25, 6.62, -0.58]}>
                <boxGeometry args={[50, 0.018, 0.018]} />
                <meshBasicMaterial color="#0f1218" />
              </mesh>
              <mesh position={[25, 6.62, 0.58]}>
                <boxGeometry args={[50, 0.018, 0.018]} />
                <meshBasicMaterial color="#0f1218" />
              </mesh>
            </>
          )}
        </group>
      ))}

      {/* Distant neighborhood silhouettes across horizons */}
      {farBlocks.map((b, i) => (
        <mesh key={i} position={b.pos}>
          <boxGeometry args={b.size} />
          <meshStandardMaterial color="#181a24" roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

function DustMotes({
  roomWidth,
  roomDepth,
  spriteMap,
  count = 110,
}: {
  roomWidth: number;
  roomDepth: number;
  spriteMap: THREE.Texture;
  count?: number;
}) {
  const { geometry, basePositions, phases } = useMemo(() => {
    let seed = 4219;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const pos = new Float32Array(count * 3);
    const bases: [number, number, number][] = [];
    const ph: number[] = [];
    for (let i = 0; i < count; i++) {
      const x = (nextRand() - 0.5) * (roomWidth - 1.4);
      const y = FLOOR_Y + 0.55 + nextRand() * 2.9;
      const z = STORE_FRONT_Z - 1.2 - nextRand() * (roomDepth - 4.4);
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      bases.push([x, y, z]);
      ph.push(nextRand() * Math.PI * 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return { geometry: geo, basePositions: bases, phases: ph };
  }, [count, roomDepth, roomWidth]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const elapsedRef = useRef(0);
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    elapsedRef.current += delta;
    const t = elapsedRef.current;
    const attr = geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      const [bx, by, bz] = basePositions[i];
      const p = phases[i];
      attr.setXYZ(
        i,
        bx + Math.sin(t * 0.25 + p) * 0.14,
        by + Math.cos(t * 0.35 + p) * 0.09,
        bz + Math.sin(t * 0.22 + p * 1.4) * 0.14
      );
    }
    attr.needsUpdate = true;
  });

  return (
    <points geometry={geometry}>
      <pointsMaterial
        map={spriteMap}
        color="#ffedd5"
        size={0.08}
        transparent
        opacity={0.22}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

/**
 * Botanical Indoor Potted Fiddle-Leaf Ficus Plant (Zero sphere blobs: tapered stems + alpha-cutout leaf cards).
 */
function PottedFicusPlant({
  position,
  shadowMap,
}: {
  position: [number, number, number];
  shadowMap: THREE.Texture;
}) {
  const bot = useMemo(() => createBotanicalTextureBundle(), []);
  useEffect(() => () => bot.dispose(), [bot]);

  const stemGeos = useMemo(() => {
    return [
      createTaperedBranchGeometry(
        [new THREE.Vector3(0, 0.38, 0), new THREE.Vector3(-0.04, 0.82, 0.02), new THREE.Vector3(-0.1, 1.24, 0.06)],
        6,
        0.028,
        0.014,
        6,
        0
      ),
      createTaperedBranchGeometry(
        [new THREE.Vector3(0, 0.44, 0), new THREE.Vector3(0.06, 0.88, -0.04), new THREE.Vector3(0.14, 1.32, -0.08)],
        6,
        0.024,
        0.012,
        6,
        0
      ),
      createTaperedBranchGeometry(
        [new THREE.Vector3(0, 0.6, 0), new THREE.Vector3(0.02, 1.05, 0.06), new THREE.Vector3(0.04, 1.45, 0.04)],
        6,
        0.02,
        0.01,
        6,
        0
      ),
    ];
  }, []);

  useEffect(() => () => stemGeos.forEach((g) => g.dispose()), [stemGeos]);

  const leafClusters = useMemo(
    () => [
      { pos: [-0.12, 1.18, 0.08] as [number, number, number], rot: [0.22, 0.4, -0.15] as [number, number, number], s: 0.56 },
      { pos: [-0.1, 1.22, 0.05] as [number, number, number], rot: [-0.18, 1.9, 0.12] as [number, number, number], s: 0.52 },
      { pos: [0.14, 1.28, -0.08] as [number, number, number], rot: [0.15, 0.9, 0.2] as [number, number, number], s: 0.58 },
      { pos: [0.16, 1.32, -0.06] as [number, number, number], rot: [-0.2, 2.4, -0.1] as [number, number, number], s: 0.52 },
      { pos: [0.03, 1.42, 0.03] as [number, number, number], rot: [0.12, 0.2, 0.08] as [number, number, number], s: 0.62 },
      { pos: [0.05, 1.46, 0.05] as [number, number, number], rot: [-0.16, 1.6, -0.14] as [number, number, number], s: 0.54 },
      { pos: [0.02, 0.95, 0.1] as [number, number, number], rot: [0.28, 0.7, 0.1] as [number, number, number], s: 0.48 },
      { pos: [-0.08, 0.98, -0.08] as [number, number, number], rot: [-0.24, 2.1, -0.12] as [number, number, number], s: 0.48 },
    ],
    []
  );

  return (
    <group position={position}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
        <planeGeometry args={[0.92, 0.92]} />
        <meshBasicMaterial
          map={shadowMap}
          transparent
          opacity={0.44}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0.23, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.24, 0.18, 0.46, 16]} />
        <meshStandardMaterial color="#272b33" roughness={0.68} />
      </mesh>
      <mesh position={[0, 0.44, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.22, 14]} />
        <meshStandardMaterial color="#241a13" roughness={0.95} />
      </mesh>
      {stemGeos.map((g, idx) => (
        <mesh key={idx} geometry={g} castShadow>
          <meshStandardMaterial
            map={bot.barkMap}
            normalMap={bot.barkNormalMap}
            roughness={0.86}
          />
        </mesh>
      ))}
      {leafClusters.map((lc, idx) => (
        <mesh
          key={idx}
          position={lc.pos}
          rotation={lc.rot}
          scale={[lc.s, lc.s, lc.s]}
          castShadow={false}
        >
          <planeGeometry args={[0.9, 0.9]} />
          <meshStandardMaterial
            map={bot.ficusLeafMap}
            transparent={false}
            alphaTest={0.48}
            depthWrite={true}
            vertexColors={false}
            side={THREE.DoubleSide}
            roughness={0.58}
          />
        </mesh>
      ))}
    </group>
  );
}

function MovieCaseMesh({
  slot,
  sharedGeos,
  playerPosRef,
  onHover,
  onPickUpMovie,
  onSelectList,
  onUrlResolved,
  castShadow = true,
}: {
  slot: SlotItem;
  sharedGeos: {
    caseGeo: THREE.BoxGeometry;
    highlightGeo: THREE.BoxGeometry;
    posterGeo: THREE.PlaneGeometry;
    spineGeo: THREE.PlaneGeometry;
    spineCaseGeo: THREE.BoxGeometry;
    spineLabelGeo: THREE.PlaneGeometry;
    spineHighlightGeo: THREE.BoxGeometry;
  };
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  onHover: (id: string | null) => void;
  onPickUpMovie: (movie: MovieItem) => void;
  onSelectList: (list: LetterboxdList) => void;
  onUrlResolved: (movieId: string, patch: FilmEnrichmentPatch) => void;
  castShadow?: boolean;
}) {
  const movie = slot.movie;
  const list = slot.list;
  const isHovered = useVideoStore((s) => s.hoveredMovieId === slot.id);
  const isHighlighted = useVideoStore(
    (s) => Boolean(movie && s.highlightedMovieId === movie.id)
  );

  const [texture, setTexture] = useState<THREE.Texture>(() => {
    if (slot.kind === "list" && list) {
      return getListBinderTexture(list);
    }
    if (movie) {
      return getCachedPosterTexture(movie) ?? getFallbackCoverTexture(movie);
    }
    return getRetroPosterTexture(0);
  });

  const spineTexture = useMemo(() => {
    if (slot.kind === "movie" && movie) {
      return getSpineCanvasTexture(movie);
    }
    return null;
  }, [movie, slot.kind]);

  const materialRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const subscribedRef = useRef(false);
  const unsubRef = useRef<(() => void) | null>(null);

  const ensureSubscribed = useCallback(
    (priorityDistance: number) => {
      if (subscribedRef.current || slot.kind !== "movie" || !movie) return;
      subscribedRef.current = true;
      const { unsubscribe } = subscribePosterTexture(
        movie,
        priorityDistance,
        (realTex) => {
          setTexture(realTex);
          if (materialRef.current) {
            materialRef.current.map = realTex;
            materialRef.current.emissiveMap = realTex;
            materialRef.current.needsUpdate = true;
          }
        },
        onUrlResolved
      );
      unsubRef.current = unsubscribe;
    },
    [movie, onUrlResolved, slot.kind]
  );

  useEffect(() => {
    if (slot.kind !== "movie" || !movie) return;
    const dx = slot.position[0] - playerPosRef.current.x;
    const dz = slot.position[2] - playerPosRef.current.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 26 || movie.posterUrl) {
      ensureSubscribed(dist);
    }
    return () => {
      unsubRef.current?.();
      unsubRef.current = null;
      subscribedRef.current = false;
    };
  }, [ensureSubscribed, movie, playerPosRef, slot.kind, slot.position]);

  useFrame(() => {
    if (subscribedRef.current || slot.kind !== "movie") return;
    const dx = slot.position[0] - playerPosRef.current.x;
    const dz = slot.position[2] - playerPosRef.current.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 22) {
      ensureSubscribed(dist);
    }
  });

  const popDist = isHovered || isHighlighted ? 0.07 : 0;
  const px = slot.position[0] + slot.outwardX * popDist;
  const pz = slot.position[2] + slot.outwardZ * popDist;

  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = "pointer";
    onHover(slot.id);
  };

  const handleOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = "auto";
    onHover(null);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (slot.kind === "list" && list) {
      onSelectList(list);
    } else if (movie) {
      onPickUpMovie(movie);
    }
  };

  const labelTitle = slot.kind === "list" ? list?.title : movie?.title;

  return (
    <group position={[px, slot.position[1], pz]} rotation={[0, slot.rotationY, 0]}>
      <group rotation={[slot.tiltX, 0, 0]}>
        {(isHovered || isHighlighted) && (
          <mesh position={[0, 0, -0.004]} geometry={sharedGeos.highlightGeo}>
            <meshStandardMaterial
              color="#fbbf24"
              emissive="#f59e0b"
              emissiveIntensity={1.6}
              roughness={0.3}
            />
          </mesh>
        )}

        <mesh
          geometry={sharedGeos.caseGeo}
          castShadow={castShadow}
          receiveShadow
          onPointerOver={handleOver}
          onPointerOut={handleOut}
          onClick={handleClick}
        >
          <meshStandardMaterial
            color={slot.kind === "list" ? "#2e1065" : "#16161b"}
            roughness={0.32}
            metalness={0.08}
            envMapIntensity={1.2}
          />
        </mesh>

        {spineTexture && (
          <mesh
            position={[-0.1205, 0, 0]}
            rotation={[0, -Math.PI / 2, 0]}
            geometry={sharedGeos.spineGeo}
          >
            <meshStandardMaterial
              color="#ffffff"
              map={spineTexture}
              roughness={0.38}
              envMapIntensity={1.0}
            />
          </mesh>
        )}

        <mesh
          position={[0, 0, 0.022]}
          geometry={sharedGeos.posterGeo}
          onPointerOver={handleOver}
          onPointerOut={handleOut}
          onClick={handleClick}
        >
          <meshStandardMaterial
            ref={materialRef}
            color="#ffffff"
            map={texture}
            emissive="#ffffff"
            emissiveMap={texture}
            emissiveIntensity={0.16}
            roughness={0.32}
            metalness={0.05}
            envMapIntensity={1.15}
          />
        </mesh>
      </group>

      {isHovered && labelTitle && (
        <Html position={[0, 0.27, 0.05]} center distanceFactor={5}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-amber-400/70 bg-slate-950/90 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-200 shadow-lg">
            {slot.kind === "list"
              ? `Open List [Click / E] · ${labelTitle}`
              : `Pick Up [Click / E] · ${labelTitle} · ${
                  movie && movie.memberRating !== null && movie.memberRating > 0
                    ? `${movie.memberRating.toFixed(1)}★`
                    : "Not rated"
                }`}
          </div>
        </Html>
      )}
    </group>
  );
}

/**
 * Dense spine-out VHS/Blu-ray case for lower island rows and North wall shelving.
 * Uses cached <canvas> spine texture + shared geometry with zero per-frame useFrame overhead.
 */
function SpineCaseMesh({
  slot,
  sharedGeos,
  onHover,
  onPickUpMovie,
  onSelectList,
}: {
  slot: SlotItem;
  sharedGeos: {
    spineCaseGeo: THREE.BoxGeometry;
    spineLabelGeo: THREE.PlaneGeometry;
    spineHighlightGeo: THREE.BoxGeometry;
  };
  onHover: (id: string | null) => void;
  onPickUpMovie: (movie: MovieItem) => void;
  onSelectList: (list: LetterboxdList) => void;
}) {
  const movie = slot.movie;
  const list = slot.list;
  const isHovered = useVideoStore((s) => s.hoveredMovieId === slot.id);
  const isHighlighted = useVideoStore(
    (s) => Boolean(movie && s.highlightedMovieId === movie.id)
  );

  const spineTex = useMemo(() => {
    if (slot.kind === "movie" && movie) {
      return getSpineCanvasTexture(movie);
    }
    return list ? getListBinderTexture(list) : getRetroPosterTexture(0);
  }, [list, movie, slot.kind]);

  const popDist = isHovered || isHighlighted ? 0.06 : 0;
  const px = slot.position[0] + slot.outwardX * popDist;
  const pz = slot.position[2] + slot.outwardZ * popDist;

  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = "pointer";
    onHover(slot.id);
  };

  const handleOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = "auto";
    onHover(null);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (slot.kind === "list" && list) {
      onSelectList(list);
    } else if (movie) {
      onPickUpMovie(movie);
    }
  };

  const labelTitle = slot.kind === "list" ? list?.title : movie?.title;

  return (
    <group position={[px, slot.position[1], pz]} rotation={[0, slot.rotationY, 0]}>
      {(isHovered || isHighlighted) && (
        <mesh geometry={sharedGeos.spineHighlightGeo}>
          <meshStandardMaterial
            color="#fbbf24"
            emissive="#f59e0b"
            emissiveIntensity={1.6}
            roughness={0.3}
          />
        </mesh>
      )}
      <mesh
        geometry={sharedGeos.spineCaseGeo}
        castShadow={false}
        receiveShadow
        onPointerOver={handleOver}
        onPointerOut={handleOut}
        onClick={handleClick}
      >
        <meshStandardMaterial
          color={slot.kind === "list" ? "#2e1065" : "#18181f"}
          roughness={0.42}
          metalness={0.08}
        />
      </mesh>
      <mesh
        position={[0, 0, 0.107]}
        geometry={sharedGeos.spineLabelGeo}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
        onClick={handleClick}
      >
        <meshStandardMaterial
          color="#ffffff"
          map={spineTex}
          roughness={0.42}
          metalness={0.04}
        />
      </mesh>
      {isHovered && labelTitle && (
        <Html position={[0, 0.25, 0.14]} center distanceFactor={5}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-amber-400/70 bg-slate-950/90 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-200 shadow-lg">
            {slot.kind === "list"
              ? `Open List [Click / E] · ${labelTitle}`
              : `Pull Spine [Click / E] · ${labelTitle} · ${
                  movie && movie.memberRating !== null && movie.memberRating > 0
                    ? `${movie.memberRating.toFixed(1)}★`
                    : "Not rated"
                }`}
          </div>
        </Html>
      )}
    </group>
  );
}

function PinnedMiniPoster({
  movie,
  position,
  onPickUp,
}: {
  movie: MovieItem;
  position: [number, number, number];
  onPickUp: (movie: MovieItem) => void;
}) {
  const [tex, setTex] = useState<THREE.Texture | null>(
    () => getCachedPosterTexture(movie) ?? null
  );
  const fallbackTex = useMemo(() => getFallbackCoverTexture(movie), [movie]);

  useEffect(() => {
    const { unsubscribe } = subscribePosterTexture(movie, 0, (loaded) =>
      setTex(loaded)
    );
    return () => unsubscribe();
  }, [movie]);

  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        onPickUp(movie);
      }}
      onPointerOver={() => {
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "auto";
      }}
    >
      <mesh position={[0, 0, -0.004]}>
        <boxGeometry args={[0.37, 0.54, 0.01]} />
        <meshStandardMaterial color="#f5f5f4" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0, 0.004]}>
        <planeGeometry args={[0.34, 0.5]} />
        <meshStandardMaterial
          color="#ffffff"
          map={tex ?? fallbackTex}
          roughness={0.55}
        />
      </mesh>
      <mesh position={[0, 0.23, 0.01]}>
        <sphereGeometry args={[0.014, 8, 8]} />
        <meshStandardMaterial color="#dc2626" roughness={0.35} />
      </mesh>
    </group>
  );
}

function LetterboxdMoviePinboard({
  position,
  films,
  woodMap,
  woodRoughnessMap,
  corkMap,
  shadowMap,
  onPickUp,
}: {
  position: [number, number, number];
  films: MovieItem[];
  woodMap: THREE.Texture;
  woodRoughnessMap: THREE.Texture;
  corkMap: THREE.Texture;
  shadowMap: THREE.Texture;
  onPickUp: (movie: MovieItem) => void;
}) {
  return (
    <group position={position} rotation={[0, -0.36, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
        <planeGeometry args={[2.35, 0.78]} />
        <meshBasicMaterial map={shadowMap} transparent opacity={0.44} depthWrite={false} />
      </mesh>
      {[-0.95, 0.95].map((lx, i) => (
        <group key={i} position={[lx, 0, 0]}>
          <mesh position={[0, 0.03, 0]} castShadow>
            <boxGeometry args={[0.09, 0.06, 0.54]} />
            <meshStandardMaterial map={woodMap} roughnessMap={woodRoughnessMap} roughness={1.0} />
          </mesh>
          <mesh position={[0, 0.84, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.075, 1.66, 0.075]} />
            <meshStandardMaterial map={woodMap} roughnessMap={woodRoughnessMap} roughness={1.0} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.96, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.92, 1.38, 0.055]} />
        <meshStandardMaterial map={woodMap} roughnessMap={woodRoughnessMap} roughness={1.0} />
      </mesh>
      {[0.03, -0.03].map((zSide, sIdx) => (
        <mesh key={sIdx} position={[0, 0.96, zSide]} rotation={[0, zSide > 0 ? 0 : Math.PI, 0]}>
          <planeGeometry args={[1.78, 1.24]} />
          <meshStandardMaterial map={corkMap} roughness={0.9} />
        </mesh>
      ))}
      <Text
        position={[0, 1.54, 0.036]}
        fontSize={0.078}
        color="#fef3c7"
        outlineColor="#451a03"
        outlineWidth={0.006}
        anchorX="center"
        anchorY="middle"
      >
        MY LETTERBOXD PINBOARD
      </Text>
      {films.slice(0, 8).map((movie, idx) => {
        const col = idx % 4;
        const row = Math.floor(idx / 4);
        const px = -0.63 + col * 0.42;
        const py = 1.2 - row * 0.54;
        return (
          <PinnedMiniPoster
            key={movie.id}
            movie={movie}
            position={[px, py, 0.038]}
            onPickUp={onPickUp}
          />
        );
      })}
    </group>
  );
}

function InteriorKeySpot({
  position,
  target,
  shadowSize = 2048,
}: {
  position: [number, number, number];
  target: [number, number, number];
  shadowSize?: number;
}) {
  const targetObj = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    targetObj.position.set(target[0], target[1], target[2]);
    targetObj.updateMatrixWorld();
  }, [target, targetObj]);

  return (
    <>
      <primitive object={targetObj} />
      <spotLight
        position={position}
        target={targetObj}
        angle={1.22}
        penumbra={0.58}
        intensity={54}
        distance={30}
        decay={1.45}
        color="#ffedd5"
        castShadow
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
    </>
  );
}

export function VideoStoreWorld() {
  const { isMobilePerf } = useDeviceCapabilities();
  const maxTextureSize = isMobilePerf ? 512 : 1024;
  const shadowMapSize = isMobilePerf ? 1024 : 2048;

  const username = useVideoStore((s) => s.username);
  const libraryVersion = useVideoStore((s) => s.libraryVersion);
  const films = useVideoStore((s) => s.films);
  const lists = useVideoStore((s) => s.lists);
  const shelfTab = useVideoStore((s) => s.shelfTab);
  const shelfPage = useVideoStore((s) => s.shelfPage);
  const heldMovie = useVideoStore((s) => s.heldMovie);
  const setActiveScene = useVideoStore((s) => s.setActiveScene);
  const setHoveredMovieId = useVideoStore((s) => s.setHoveredMovieId);
  const pickUpMovie = useVideoStore((s) => s.pickUpMovie);
  const setSelectedList = useVideoStore((s) => s.setSelectedList);
  const setInteractionPrompt = useVideoStore((s) => s.setInteractionPrompt);
  const setSearchOpen = useVideoStore((s) => s.setSearchOpen);
  const updateMovieEnrichment = useVideoStore((s) => s.updateMovieEnrichment);
  const setPosterProgress = useVideoStore((s) => s.setPosterProgress);
  const setShelfCounts = useVideoStore((s) => s.setShelfCounts);

  const [taxiCollider, setTaxiCollider] = useState<AABB>(DEFAULT_TAXI_COLLIDER);

  const roomStructure = useMemo(() => {
    const state = useVideoStore.getState();
    return buildRoomStructure(state.films, state.lists);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libraryVersion]);

  const shelfLayout = useMemo(
    () =>
      buildShelfPageLayout(
        films,
        lists,
        shelfTab,
        shelfPage,
        roomStructure.gondolas,
        roomStructure.cubbyUnits
      ),
    [films, lists, roomStructure.cubbyUnits, roomStructure.gondolas, shelfPage, shelfTab]
  );

  useEffect(() => {
    setShelfCounts(shelfLayout.placedItems.length, shelfLayout.totalPages);
  }, [setShelfCounts, shelfLayout.placedItems.length, shelfLayout.totalPages]);

  const layout = useMemo(
    () => ({
      ...roomStructure,
      ...shelfLayout,
    }),
    [roomStructure, shelfLayout]
  );

  const colliders = useMemo(
    () => [...layout.staticColliders, taxiCollider],
    [layout.staticColliders, taxiCollider]
  );

  // Hero spawn on central front concrete apron facing straight North (-Z) toward entrance canopy & doors
  const initialSpawn = useMemo<[number, number, number]>(
    () => INITIAL_PLAYER_SPAWN,
    []
  );
  const playerPosRef = useRef(new THREE.Vector3(...INITIAL_PLAYER_SPAWN));

  const leftDoorRef = useRef<THREE.Group | null>(null);
  const rightDoorRef = useRef<THREE.Group | null>(null);
  const doorOpenProgressRef = useRef(0);
  const doorSensorActiveRef = useRef(false);
  const manualDoorClosedRef = useRef(false);
  const telemetryLastWriteRef = useRef(0);
  const dynamicDoorColliderRef = useRef<AABB | null>({
    label: "sliding-door-leaf",
    minX: DOOR_CENTER_X - DOOR_HALF_W,
    maxX: DOOR_CENTER_X + DOOR_HALF_W,
    minZ: STORE_FRONT_Z - 0.16,
    maxZ: STORE_FRONT_Z + 0.16,
  });

  const nearTargetRef = useRef<"door" | "counter" | null>(null);
  const lastPromptRef = useRef<string | null>(null);
  const lastZoneRef = useRef<"exterior" | "interior">("exterior");
  const hoveredSlotRef = useRef<SlotItem | null>(null);

  const extPbr = useMemo(
    () => createExteriorTextureBundle({ maxTextureSize }),
    [maxTextureSize]
  );
  const pbr = useMemo(
    () => createInteriorTextureBundle(layout.roomWidth, layout.roomDepth, { maxTextureSize }),
    [layout.roomDepth, layout.roomWidth, maxTextureSize]
  );

  useEffect(() => {
    return () => {
      extPbr.dispose();
      pbr.dispose();
    };
  }, [extPbr, pbr]);

  const sharedGeos = useMemo(() => {
    const caseGeo = new THREE.BoxGeometry(0.24, 0.36, 0.038);
    const highlightGeo = new THREE.BoxGeometry(0.27, 0.39, 0.04);
    const posterGeo = new THREE.PlaneGeometry(0.228, 0.342);
    const spineGeo = new THREE.PlaneGeometry(0.036, 0.348);
    const spineCaseGeo = new THREE.BoxGeometry(0.05, 0.34, 0.21);
    const spineLabelGeo = new THREE.PlaneGeometry(0.046, 0.328);
    const spineHighlightGeo = new THREE.BoxGeometry(0.062, 0.36, 0.225);
    const bookendGeo = new THREE.BoxGeometry(0.14, 0.28, 0.05);
    return {
      caseGeo,
      highlightGeo,
      posterGeo,
      spineGeo,
      spineCaseGeo,
      spineLabelGeo,
      spineHighlightGeo,
      bookendGeo,
    };
  }, []);

  useEffect(() => {
    return () => {
      sharedGeos.caseGeo.dispose();
      sharedGeos.highlightGeo.dispose();
      sharedGeos.posterGeo.dispose();
      sharedGeos.spineGeo.dispose();
      sharedGeos.spineCaseGeo.dispose();
      sharedGeos.spineLabelGeo.dispose();
      sharedGeos.spineHighlightGeo.dispose();
      sharedGeos.bookendGeo.dispose();
    };
  }, [sharedGeos]);

  useEffect(() => {
    setPosterProgressListener((loaded, total) => {
      setPosterProgress(loaded, total);
    });
    return () => {
      setPosterProgressListener(null);
    };
  }, [setPosterProgress]);

  const getGroundHeight = useCallback((x: number, z: number) => {
    // Interior concrete-terrazzo floor + front/East/West concrete aprons + central front walkway
    if (z <= STORE_FRONT_Z && x >= -9.4 && x <= 9.4) {
      return FLOOR_Y;
    }
    if (z >= -6.8 && z <= APRON_FRONT_Z + 0.1 && x >= -11.3 && x <= EAST_APRON_MAX_X) {
      return z <= APRON_FRONT_Z - 0.1 ? FLOOR_Y : FLOOR_Y * 0.55;
    }
    if (z >= -22.5 && z <= APRON_FRONT_Z && x >= 9.25 && x <= EAST_APRON_MAX_X) {
      return FLOOR_Y;
    }
    if (z >= -20.5 && z <= -4.2 && x >= -11.2 && x <= -9.25) {
      return FLOOR_Y;
    }
    if (Math.abs(x) <= FRONT_WALK_HALF_W && z >= APRON_FRONT_Z && z <= HORIZ_LANE_MIN_Z + 0.1) {
      return FLOOR_Y;
    }
    // South & East Perimeter Concrete Sidewalks
    if (z >= SOUTH_SIDEWALK_MIN_Z - 0.1 && z <= SOUTH_SIDEWALK_MAX_Z + 0.1) {
      return FLOOR_Y;
    }
    if (x >= EAST_SIDEWALK_MIN_X - 0.1 && x <= EAST_SIDEWALK_MAX_X + 0.1) {
      return FLOOR_Y;
    }
    // Zone C West/SW Paved Concrete Terrace
    if (x >= -18.4 && x <= -11.2 && z >= -7.4 && z <= -2.2) {
      return FLOOR_Y;
    }
    return 0;
  }, []);

  const slotLookup = useMemo(() => {
    const map = new Map<string, SlotItem>();
    for (const s of layout.placedItems) {
      map.set(s.id, s);
    }
    return map;
  }, [layout.placedItems]);

  const handleHover = useCallback(
    (slotId: string | null) => {
      setHoveredMovieId(slotId);
      hoveredSlotRef.current = slotId ? slotLookup.get(slotId) ?? null : null;
    },
    [setHoveredMovieId, slotLookup]
  );

  // Smoothly animate automatic sliding double glass doors & doorway AABB in useFrame
  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const pos = playerPosRef.current;
    const distToDoor = Math.hypot(pos.x - DOOR_CENTER_X, pos.z - STORE_FRONT_Z);

    if (distToDoor > 4.0) {
      manualDoorClosedRef.current = false;
    }

    if (manualDoorClosedRef.current) {
      doorSensorActiveRef.current = false;
    } else if (distToDoor < 3.2) {
      doorSensorActiveRef.current = true;
    } else if (distToDoor > 3.8) {
      doorSensorActiveRef.current = false;
    }

    const targetOpen = doorSensorActiveRef.current ? 1 : 0;
    const blend = 1 - Math.exp(-11 * delta);
    doorOpenProgressRef.current +=
      (targetOpen - doorOpenProgressRef.current) * blend;

    const slideOffset = doorOpenProgressRef.current * (DOOR_HALF_W + 0.08);
    if (leftDoorRef.current) {
      leftDoorRef.current.position.x = DOOR_CENTER_X - DOOR_HALF_W / 2 - slideOffset;
    }
    if (rightDoorRef.current) {
      rightDoorRef.current.position.x = DOOR_CENTER_X + DOOR_HALF_W / 2 + slideOffset;
    }

    if (doorOpenProgressRef.current > 0.35) {
      dynamicDoorColliderRef.current = null;
    } else {
      dynamicDoorColliderRef.current = {
        label: "sliding-door-leaf",
        minX: DOOR_CENTER_X - DOOR_HALF_W,
        maxX: DOOR_CENTER_X + DOOR_HALF_W,
        minZ: STORE_FRONT_Z - 0.16,
        maxZ: STORE_FRONT_Z + 0.16,
      };
    }

    if (typeof window !== "undefined") {
      const dbg = ((window as unknown as { __VSW_DEBUG__?: Record<string, unknown> })
        .__VSW_DEBUG__ ??= {});
      dbg.doorOpenProgress = Number(doorOpenProgressRef.current.toFixed(3));
      dbg.distToDoor = Number(distToDoor.toFixed(3));
      dbg.isInside = pos.z < STORE_FRONT_Z;
      dbg.storeFrontZ = STORE_FRONT_Z;

      const elapsed = state.clock.elapsedTime;
      if (elapsed - telemetryLastWriteRef.current > 0.08) {
        telemetryLastWriteRef.current = elapsed;
        const el = document.getElementById("vsw-debug-telemetry");
        if (el) {
          el.textContent = JSON.stringify({
            playerPos: dbg.playerPos ?? {
              x: Number(pos.x.toFixed(3)),
              y: Number(pos.y.toFixed(3)),
              z: Number(pos.z.toFixed(3)),
            },
            doorOpenProgress: dbg.doorOpenProgress,
            distToDoor: dbg.distToDoor,
            isInside: dbg.isInside,
            blockedBy: dbg.blockedBy ?? null,
          });
        }
      }
    }
  });

  const handleFramePosition = useCallback(
    (pos: THREE.Vector3) => {
      playerPosRef.current.copy(pos);

      const zone: "exterior" | "interior" =
        pos.z < STORE_FRONT_Z ? "interior" : "exterior";
      if (zone !== lastZoneRef.current) {
        lastZoneRef.current = zone;
        setActiveScene(zone);
      }

      const distToDoor = Math.hypot(pos.x - DOOR_CENTER_X, pos.z - STORE_FRONT_Z);
      const nearCounter =
        pos.x > layout.counterX - 2.6 &&
        pos.x < layout.counterX + 2.8 &&
        pos.z > layout.counterZ - 3.4 &&
        pos.z < layout.counterZ + 3.4;

      if (nearCounter) {
        nearTargetRef.current = "counter";
      } else if (distToDoor < 3.3) {
        nearTargetRef.current = "door";
      } else {
        nearTargetRef.current = null;
      }

      const nextPrompt =
        nearTargetRef.current === "counter"
          ? "Open Collection Search / Import ZIP [E]"
          : nearTargetRef.current === "door"
            ? manualDoorClosedRef.current
              ? "Open Sliding Doors [E]"
              : null
            : null;

      if (nextPrompt !== lastPromptRef.current) {
        lastPromptRef.current = nextPrompt;
        setInteractionPrompt(nextPrompt);
      }
    },
    [layout.counterX, layout.counterZ, setActiveScene, setInteractionPrompt]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (useVideoStore.getState().heldMovie) return;

      if (e.key === "/" || e.code === "KeyL") {
        e.preventDefault();
        const curr = useVideoStore.getState().isSearchOpen;
        setSearchOpen(!curr);
        return;
      }

      if (e.code !== "KeyE") return;

      const hovered = hoveredSlotRef.current;
      if (hovered) {
        if (hovered.kind === "list" && hovered.list) {
          setSelectedList(hovered.list);
        } else if (hovered.movie) {
          pickUpMovie(hovered.movie);
        }
        return;
      }

      if (nearTargetRef.current === "counter") {
        setSearchOpen(true);
      } else if (nearTargetRef.current === "door") {
        manualDoorClosedRef.current = !manualDoorClosedRef.current;
        if (!manualDoorClosedRef.current) {
          doorSensorActiveRef.current = true;
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pickUpMovie, setSearchOpen, setSelectedList]);

  const halfW = layout.roomWidth / 2; // 9.25m
  const halfD = layout.roomDepth / 2; // 8.75m
  const centerStoreZ = STORE_FRONT_Z - halfD;
  const showroomDepth = Math.abs(layout.backOfHouseZ - STORE_FRONT_Z);
  const showroomCenterZ = (STORE_FRONT_Z + layout.backOfHouseZ) / 2;
  const marqueeText = `${(username || "VIDEO").toUpperCase()}'S VIDEO STORE`;

  const doorLeftX = DOOR_CENTER_X - DOOR_HALF_W; // -1.3
  const doorRightX = DOOR_CENTER_X + DOOR_HALF_W; // +1.3
  const winLeftMinX = -6.75;
  const winLeftMaxX = doorLeftX - 0.35; // -1.65
  const winLeftW = winLeftMaxX - winLeftMinX; // 5.1m
  const winLeftCenterX = (winLeftMinX + winLeftMaxX) / 2;

  const winRightMinX = doorRightX + 0.35; // +1.65
  const winRightMaxX = 6.75;
  const winRightW = winRightMaxX - winRightMinX; // 5.1m
  const winRightCenterX = (winRightMinX + winRightMaxX) / 2;

  const precastVariants = useMemo(
    () => ({
      frontHeader: extPbr.createPrecastConcreteVariant(6.0, 0.8),
      sideWall: extPbr.createPrecastConcreteVariant(5.5, 1.5),
      backWall: extPbr.createPrecastConcreteVariant(6.0, 1.5),
    }),
    [extPbr]
  );

  const fasciaVariants = useMemo(
    () => ({
      frontBack: extPbr.createFasciaCompositeVariant(6.0, 1.0),
      side: extPbr.createFasciaCompositeVariant(5.5, 1.0),
    }),
    [extPbr]
  );

  const cedarVariants = useMemo(
    () => ({
      frontBay: extPbr.createCedarSlatVariant(1.6, 1.0),
      eastWrap: extPbr.createCedarSlatVariant(1.8, 1.0),
    }),
    [extPbr]
  );

  const creamWallVariants = useMemo(
    () => ({
      sideWall: pbr.createCreamWallVariant(showroomDepth / 2.6, INTERIOR_CEILING_HEIGHT / 2.4),
      backWall: pbr.createCreamWallVariant(layout.roomWidth / 2.6, INTERIOR_CEILING_HEIGHT / 2.4),
    }),
    [pbr, layout.roomWidth, showroomDepth]
  );

  // Suspended matte-black linear track lights offset cleanly at y = 4.28m (>= 12cm clear below 4.40m ceiling!)
  const linearTrackXs = useMemo(() => [-6.6, -2.35, 2.15, 6.95], []);

  return (
    <>
      <color attach="background" args={[DUSK_FOG_COLOR]} />
      <fog attach="fog" args={[DUSK_FOG_COLOR, 68, 205]} />

      {/* Single global 360° dusk HDRI environment (sealed out by thick solid concrete walls/roof) */}
      <Suspense fallback={null}>
        <Environment
          files="/hdri/exterior_dusk.hdr"
          background
          backgroundIntensity={0.62}
          environmentIntensity={0.56}
          backgroundRotation={[0, HDRI_ROT_Y, 0]}
          environmentRotation={[0, HDRI_ROT_Y, 0]}
        />
      </Suspense>

      {/* Balanced cool twilight fill + key shadow + 4 hero warm amber streetlamp pools */}
      <ambientLight intensity={0.18} color="#e6ecff" />
      <hemisphereLight args={["#7c94cc", "#22202d", 0.44]} />

      <directionalLight
        position={[-18, 28, 22]}
        intensity={0.82}
        color="#bcd0f6"
        castShadow
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-left={-38}
        shadow-camera-right={38}
        shadow-camera-top={38}
        shadow-camera-bottom={-38}
        shadow-camera-near={2}
        shadow-camera-far={84}
        shadow-bias={-0.0005}
        shadow-normalBias={0.035}
      />

      {/* 4 Hero Exterior Warm Amber Pools (Apron, SE Island, East Taxi & Zone C Monolith) */}
      <pointLight position={[-10.4, 4.5, -3.2]} color="#ffb96e" intensity={22} distance={24} decay={2} />
      <pointLight position={[10.4, 4.5, -3.2]} color="#ffb96e" intensity={22} distance={24} decay={2} />
      <pointLight position={[13.1, 4.6, 10.1]} color="#ffb96e" intensity={22} distance={24} decay={2} />
      <pointLight position={[26.5, 4.6, -2.0]} color="#ffb96e" intensity={24} distance={24} decay={2} />
      <pointLight position={[DOOR_CENTER_X, 3.05, -5.6]} color="#ffd5a0" intensity={14} distance={10} decay={2} />

      {/* Crisp Interior Overhead Key Light & Warm Linear Track Pools */}
      <InteriorKeySpot
        position={[0, CEILING_Y - 0.35, showroomCenterZ]}
        target={[0, FLOOR_Y, showroomCenterZ]}
        shadowSize={shadowMapSize}
      />
      {[
        [-6.6, -11.4],
        [-6.6, -16.8],
        [-2.35, -11.4],
        [-2.35, -16.8],
        [2.15, -11.4],
        [2.15, -16.8],
        [6.95, -11.4],
        [6.95, -16.8],
      ].map(([lx, lz], i) => (
        <pointLight
          key={i}
          position={[lx, 4.05, lz]}
          color="#fff1dc"
          intensity={13.5}
          distance={12.5}
          decay={2}
        />
      ))}

      <FirstPersonRig
        initialPosition={initialSpawn}
        initialYaw={0}
        colliders={colliders}
        bounds={layout.bounds}
        eyeHeight={PLAYER_EYE_HEIGHT}
        getGroundHeight={getGroundHeight}
        dynamicDoorColliderRef={dynamicDoorColliderRef}
        onFramePosition={handleFramePosition}
      />

      {heldMovie && <HeldMovieInspector key={heldMovie.id} movie={heldMovie} />}

      {/* ==================== L-SHAPED CORNER LOT, 2-SIDED HORIZON ROADS & TAXI ==================== */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.025, 0]} receiveShadow>
        <planeGeometry args={[780, 780]} />
        <meshStandardMaterial color="#1f212b" roughness={0.95} metalness={0.04} />
      </mesh>

      <TwoSidedCornerRoads extPbr={extPbr} />

      <OptionalGltf
        modelName="parking.glb"
        fallback={
          <group>
            {/* Main Corner-Lot Asphalt Deck covering Front, SW Driveway, Bottom Stalls & East Bays */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.0, 0, -3.4]} receiveShadow>
              <planeGeometry args={[52.0, 42.0]} />
              <meshStandardMaterial
                map={extPbr.asphaltMap}
                roughnessMap={extPbr.asphaltRoughnessMap}
                normalMap={extPbr.asphaltNormalMap}
                normalScale={new THREE.Vector2(0.85, 0.85)}
                roughness={1.0}
                metalness={0.08}
                envMapIntensity={1.25}
              />
            </mesh>

            {/* Front Concrete Storefront Apron + Central Walkway + East Window Concrete Apron + West Walkway */}
            <mesh position={[0.4, FLOOR_Y / 2, -4.65]} receiveShadow>
              <boxGeometry args={[23.6, FLOOR_Y, 4.3]} />
              <meshStandardMaterial
                map={extPbr.concreteMap}
                roughnessMap={extPbr.concreteRoughnessMap}
                normalMap={extPbr.concreteNormalMap}
                roughness={1.0}
              />
            </mesh>
            {/* Central Pedestrian Walkway leading straight to horizontal lane */}
            <mesh position={[0, FLOOR_Y / 2, 0.1]} receiveShadow>
              <boxGeometry args={[FRONT_WALK_HALF_W * 2, FLOOR_Y, 5.4]} />
              <meshStandardMaterial
                map={extPbr.concreteMap}
                roughnessMap={extPbr.concreteRoughnessMap}
                normalMap={extPbr.concreteNormalMap}
                roughness={1.0}
              />
            </mesh>
            {/* East Concrete Apron wrapping along East panoramic window */}
            <mesh position={[10.72, FLOOR_Y / 2, -14.6]} receiveShadow>
              <boxGeometry args={[2.95, FLOOR_Y, 16.0]} />
              <meshStandardMaterial
                map={extPbr.concreteMap}
                roughnessMap={extPbr.concreteRoughnessMap}
                normalMap={extPbr.concreteNormalMap}
                roughness={1.0}
              />
            </mesh>
            {/* West Service Walkway connecting to West service door */}
            <mesh position={[-10.22, FLOOR_Y / 2, -12.35]} receiveShadow>
              <boxGeometry args={[1.95, FLOOR_Y, 16.3]} />
              <meshStandardMaterial
                map={extPbr.concreteMap}
                roughnessMap={extPbr.concreteRoughnessMap}
                normalMap={extPbr.concreteNormalMap}
                roughness={1.0}
              />
            </mesh>

            {/* South & East Perimeter Brushed Concrete Sidewalks */}
            <mesh position={[3.25, FLOOR_Y / 2, (SOUTH_SIDEWALK_MIN_Z + SOUTH_SIDEWALK_MAX_Z) / 2]} receiveShadow>
              <boxGeometry args={[56.5, FLOOR_Y, SOUTH_SIDEWALK_MAX_Z - SOUTH_SIDEWALK_MIN_Z]} />
              <meshStandardMaterial
                map={extPbr.concreteMap}
                roughnessMap={extPbr.concreteRoughnessMap}
                normalMap={extPbr.concreteNormalMap}
                roughness={1.0}
              />
            </mesh>
            <mesh position={[(EAST_SIDEWALK_MIN_X + EAST_SIDEWALK_MAX_X) / 2, FLOOR_Y / 2, -6.7]} receiveShadow>
              <boxGeometry args={[EAST_SIDEWALK_MAX_X - EAST_SIDEWALK_MIN_X, FLOOR_Y, 48.8]} />
              <meshStandardMaterial
                map={extPbr.concreteMap}
                roughnessMap={extPbr.concreteRoughnessMap}
                normalMap={extPbr.concreteNormalMap}
                roughness={1.0}
              />
            </mesh>

            {/* Ribbed Exterior Scraper Mat at Entrance */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y + 0.008, STORE_FRONT_Z + 0.72]} receiveShadow>
              <planeGeometry args={[2.3, 1.0]} />
              <meshStandardMaterial
                map={extPbr.exteriorMatMap}
                normalMap={extPbr.exteriorMatNormalMap}
                roughness={0.88}
              />
            </mesh>

            {/* Subtle Front Props: Trash Receptacle, Minimalist Planter Pot & U-Loop Bike Rack */}
            <group position={[1.85, FLOOR_Y, -6.15]}>
              <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.22, 0.2, 0.84, 12]} />
                <meshStandardMaterial color="#1f2937" roughness={0.5} metalness={0.55} />
              </mesh>
              <mesh position={[0, 0.86, 0]} castShadow>
                <cylinderGeometry args={[0.24, 0.24, 0.07, 12]} />
                <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.65} />
              </mesh>
            </group>
            <group position={[-1.85, FLOOR_Y, -6.15]}>
              <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.26, 0.21, 0.56, 12]} />
                <meshStandardMaterial color="#272b33" roughness={0.65} />
              </mesh>
            </group>
            {/* Slim Steel U-Loop Bike Rack on Concrete Pad near Front-Left Window */}
            <group position={[-5.45, FLOOR_Y, -5.5]}>
              {[-0.45, 0, 0.45].map((bx, i) => (
                <mesh key={i} position={[bx, 0.42, 0]} castShadow>
                  <torusGeometry args={[0.22, 0.024, 8, 16, Math.PI]} />
                  <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.32} />
                </mesh>
              ))}
            </group>

            {/* 1. FRONT STALL ROW (4 Standard Left + 2 Blue ADA Right with Striped Access Aisle) */}
            {FRONT_STD_LINE_XS.map((lx, i) => (
              <mesh key={`fsl-${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[lx, 0.008, 0.1]} receiveShadow>
                <planeGeometry args={[0.12, 5.1]} />
                <meshStandardMaterial map={extPbr.stallLineMap} transparent opacity={0.92} depthWrite={false} />
              </mesh>
            ))}
            {FRONT_STD_STALL_XS.map((sx, i) => (
              <mesh key={`fss-${i}`} position={[sx, 0.06, -1.95]} castShadow receiveShadow>
                <boxGeometry args={[1.72, 0.12, 0.22]} />
                <meshStandardMaterial color="#8b92a1" roughness={0.84} />
              </mesh>
            ))}
            {FRONT_ADA_LINE_XS.map((lx, i) => (
              <mesh key={`fal-${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[lx, 0.008, 0.1]} receiveShadow>
                <planeGeometry args={[0.12, 5.1]} />
                <meshStandardMaterial map={extPbr.stallLineMap} transparent opacity={0.92} depthWrite={false} />
              </mesh>
            ))}
            {FRONT_ADA_STALL_XS.map((ax, i) => (
              <group key={`fas-${i}`}>
                <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]} position={[ax, 0.009, 0.1]} receiveShadow>
                  <planeGeometry args={[4.8, 2.5]} />
                  <meshStandardMaterial map={extPbr.adaStallMap} roughness={0.82} />
                </mesh>
                <mesh position={[ax, 0.06, -1.95]} castShadow receiveShadow>
                  <boxGeometry args={[1.72, 0.12, 0.22]} />
                  <meshStandardMaterial color="#3b82f6" roughness={0.82} />
                </mesh>
              </group>
            ))}
            <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]} position={[FRONT_ADA_AISLE_X, 0.009, 0.1]}>
              <planeGeometry args={[4.8, 1.42]} />
              <meshStandardMaterial map={extPbr.adaAccessAisleMap} transparent opacity={0.94} depthWrite={false} />
            </mesh>

            {/* 2. BOTTOM PERIMETER STALL ROW (7 Standard Stalls East of SW Driveway) */}
            {SOUTH_LINE_XS.map((lx, i) => (
              <mesh key={`bsl-${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[lx, 0.008, 11.3]} receiveShadow>
                <planeGeometry args={[0.12, 5.1]} />
                <meshStandardMaterial map={extPbr.stallLineMap} transparent opacity={0.92} depthWrite={false} />
              </mesh>
            ))}
            {SOUTH_STALL_XS.map((sx, i) => (
              <mesh key={`bss-${i}`} position={[sx, 0.06, 13.35]} castShadow receiveShadow>
                <boxGeometry args={[1.72, 0.12, 0.22]} />
                <meshStandardMaterial color="#8b92a1" roughness={0.84} />
              </mesh>
            ))}

            {/* 3. HORIZONTAL LANE ARROWS + SW TWO-WAY DRIVEWAY ENTRANCE ARROWS */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-6.5, 0.009, (HORIZ_LANE_MIN_Z + HORIZ_LANE_MAX_Z) / 2]}>
              <planeGeometry args={[2.0, 1.4]} />
              <meshStandardMaterial map={extPbr.driveArrowMap} transparent opacity={0.82} depthWrite={false} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, Math.PI]} position={[7.5, 0.009, (HORIZ_LANE_MIN_Z + HORIZ_LANE_MAX_Z) / 2]}>
              <planeGeometry args={[2.0, 1.4]} />
              <meshStandardMaterial map={extPbr.driveArrowMap} transparent opacity={0.82} depthWrite={false} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, -Math.PI / 2]} position={[SW_DRIVEWAY_CENTER_X + 1.3, 0.009, 12.8]}>
              <planeGeometry args={[1.9, 1.3]} />
              <meshStandardMaterial map={extPbr.driveArrowMap} transparent opacity={0.84} depthWrite={false} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]} position={[SW_DRIVEWAY_CENTER_X - 1.3, 0.009, 12.8]}>
              <planeGeometry args={[1.9, 1.3]} />
              <meshStandardMaterial map={extPbr.driveArrowMap} transparent opacity={0.84} depthWrite={false} />
            </mesh>

            {/* 4. INNER EAST BAY (4 Standard + 2 Centered Blue ADA Stalls + Striped Aisle) */}
            {INNER_EAST_LINE_ZS.map((lz, i) => (
              <mesh key={`iel-${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[14.85, 0.008, lz]} receiveShadow>
                <planeGeometry args={[5.2, 0.12]} />
                <meshStandardMaterial map={extPbr.stallLineMap} transparent opacity={0.92} depthWrite={false} />
              </mesh>
            ))}
            {[...INNER_EAST_STD_TOP_ZS, ...INNER_EAST_STD_BOT_ZS].map((sz, i) => (
              <mesh key={`ies-${i}`} position={[12.72, 0.06, sz]} castShadow receiveShadow>
                <boxGeometry args={[0.22, 0.12, 1.72]} />
                <meshStandardMaterial color="#8b92a1" roughness={0.84} />
              </mesh>
            ))}
            {INNER_EAST_ADA_ZS.map((az, i) => (
              <group key={`iea-${i}`}>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[14.85, 0.009, az]} receiveShadow>
                  <planeGeometry args={[4.8, 2.5]} />
                  <meshStandardMaterial map={extPbr.adaStallMap} roughness={0.82} />
                </mesh>
                <mesh position={[12.72, 0.06, az]} castShadow receiveShadow>
                  <boxGeometry args={[0.22, 0.12, 1.72]} />
                  <meshStandardMaterial color="#3b82f6" roughness={0.82} />
                </mesh>
              </group>
            ))}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[14.85, 0.009, INNER_EAST_ADA_AISLE_Z]}>
              <planeGeometry args={[4.8, 1.4]} />
              <meshStandardMaterial map={extPbr.adaAccessAisleMap} transparent opacity={0.94} depthWrite={false} />
            </mesh>

            {/* 5. OUTER EAST BAY (6 Stalls facing West; Stall #5 hosts parked TaxiModel) */}
            {OUTER_EAST_LINE_ZS.map((lz, i) => (
              <mesh key={`oel-${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[26.15, 0.008, lz]} receiveShadow>
                <planeGeometry args={[5.2, 0.12]} />
                <meshStandardMaterial map={extPbr.stallLineMap} transparent opacity={0.92} depthWrite={false} />
              </mesh>
            ))}
            {OUTER_EAST_STALL_ZS.map((sz, i) => (
              <mesh key={`oes-${i}`} position={[28.32, 0.06, sz]} castShadow receiveShadow>
                <boxGeometry args={[0.22, 0.12, 1.72]} />
                <meshStandardMaterial color="#8b92a1" roughness={0.84} />
              </mesh>
            ))}

            {/* 6. EXPANSIVE NORTH/WEST TURF LAWNS, SE ROUNDED ISLAND, SHRUBS & ORNAMENTAL GRASSES */}
            <LotFoliage
              concreteMap={extPbr.concreteMap}
              concreteNormalMap={extPbr.concreteNormalMap}
              mulchMap={extPbr.mulchMap}
              mulchRoughnessMap={extPbr.mulchRoughnessMap}
              mulchNormalMap={extPbr.mulchNormalMap}
              mobilePerf={isMobilePerf}
            />

            {/* 7. MINIMALIST DARK-STEEL STREETLAMPS */}
            {LOT_STREETLAMP_SPECS.map((l) => (
              <StreetLamp key={l.id} position={l.position} rotationY={l.rotationY} />
            ))}
          </group>
        }
      />

      <TaxiModel onColliderReady={setTaxiCollider} />

      {/* ==================== MODERN CONCRETE & TIMBER STORE SHELL (18.5m x 17.5m, 4.40m CEILING) ==================== */}
      {/* Concrete subfloor slab */}
      <mesh position={[0, FLOOR_Y / 2 - 0.005, centerStoreZ]}>
        <boxGeometry args={[layout.roomWidth + 0.6, FLOOR_Y, layout.roomDepth + 0.3]} />
        <meshStandardMaterial color="#252830" roughness={0.94} />
      </mesh>

      {/* Solid Thick Precast Architectural Concrete Side & Rear Walls (y = 0..FASCIA_BOTTOM_Y = 4.45m) */}
      {/* West Wall (-X) solid concrete */}
      <mesh position={[-halfW - 0.16, FASCIA_BOTTOM_Y / 2, centerStoreZ - 0.1]} castShadow receiveShadow>
        <boxGeometry args={[0.32, FASCIA_BOTTOM_Y, layout.roomDepth + 0.25]} />
        <meshStandardMaterial
          map={precastVariants.sideWall.map}
          roughnessMap={precastVariants.sideWall.roughnessMap}
          normalMap={precastVariants.sideWall.normalMap}
          normalScale={new THREE.Vector2(0.8, 0.8)}
          roughness={1.0}
        />
      </mesh>
      {/* West Side Service Door + Concrete Threshold Step */}
      <group position={[-halfW - 0.32, FLOOR_Y, -19.5]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh position={[0, 1.06, 0]} castShadow>
          <boxGeometry args={[1.05, 2.12, 0.06]} />
          <meshStandardMaterial color="#252a33" metalness={0.55} roughness={0.42} />
        </mesh>
        <mesh position={[0.36, 0, 0.05]}>
          <boxGeometry args={[0.14, 0.04, 0.05]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.3} />
        </mesh>
      </group>

      {/* North Rear Wall (-Z) solid concrete */}
      <mesh position={[0, FASCIA_BOTTOM_Y / 2, layout.backZ - 0.16]} castShadow receiveShadow>
        <boxGeometry args={[layout.roomWidth + 0.64, FASCIA_BOTTOM_Y, 0.32]} />
        <meshStandardMaterial
          map={precastVariants.backWall.map}
          roughnessMap={precastVariants.backWall.roughnessMap}
          normalMap={precastVariants.backWall.normalMap}
          normalScale={new THREE.Vector2(0.8, 0.8)}
          roughness={1.0}
        />
      </mesh>

      {/* East (+X) Architectural Side Wall framing Large East Panoramic Window Bay (-10.2..-18.8) */}
      {/* East Front Corner Concrete + Cedar Wrap (-6.8..-10.2) */}
      <mesh position={[halfW + 0.16, FASCIA_BOTTOM_Y / 2, -8.5]} castShadow receiveShadow>
        <boxGeometry args={[0.32, FASCIA_BOTTOM_Y, 3.4]} />
        <meshStandardMaterial
          map={cedarVariants.eastWrap.map}
          roughnessMap={cedarVariants.eastWrap.roughnessMap}
          normalMap={cedarVariants.eastWrap.normalMap}
          roughness={1.0}
        />
      </mesh>
      {/* East 3D Vertical Cedar Wood Slats wrapping Front-Right SE corner */}
      {Array.from({ length: 14 }, (_, i) => -9.9 + i * 0.22).map((sz, i) => (
        <mesh key={`ec-slat-${i}`} position={[halfW + 0.34, (FLOOR_Y + GLASS_TOP_Y + 0.15) / 2, sz]} castShadow>
          <boxGeometry args={[0.04, GLASS_TOP_Y + 0.1, 0.08]} />
          <meshStandardMaterial map={pbr.cedarWallMap} roughness={0.62} />
        </mesh>
      ))}
      {/* East Header Band over Panoramic Window (z = -10.2..-18.8, y = GLASS_TOP_Y..FASCIA_BOTTOM_Y) */}
      <mesh position={[halfW + 0.16, (GLASS_TOP_Y + FASCIA_BOTTOM_Y) / 2, -14.5]} castShadow receiveShadow>
        <boxGeometry args={[0.32, FASCIA_BOTTOM_Y - GLASS_TOP_Y, 8.6]} />
        <meshStandardMaterial
          map={precastVariants.sideWall.map}
          roughnessMap={precastVariants.sideWall.roughnessMap}
          normalMap={precastVariants.sideWall.normalMap}
          roughness={1.0}
        />
      </mesh>
      {/* East Panoramic Mullioned Clear Plate-Glass Window Bay */}
      <group position={[halfW + 0.02, 0, -14.5]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh position={[0, (FLOOR_Y + GLASS_TOP_Y) / 2, 0]} renderOrder={3}>
          <planeGeometry args={[8.6, GLASS_TOP_Y - FLOOR_Y]} />
          <meshPhysicalMaterial
            color="#dce8f5"
            transparent
            opacity={0.16}
            depthWrite={false}
            roughness={0.08}
            metalness={0.1}
            side={THREE.DoubleSide}
            envMapIntensity={1.25}
          />
        </mesh>
        <mesh position={[0, GLASS_TOP_Y - 0.04, 0]}>
          <boxGeometry args={[8.6, 0.08, 0.14]} />
          <meshStandardMaterial color="#1f2329" metalness={0.72} roughness={0.35} />
        </mesh>
        <mesh position={[0, FLOOR_Y + 0.04, 0]}>
          <boxGeometry args={[8.6, 0.08, 0.14]} />
          <meshStandardMaterial color="#1f2329" metalness={0.72} roughness={0.35} />
        </mesh>
        {[-2.85, 0, 2.85].map((mx, i) => (
          <mesh key={i} position={[mx, (FLOOR_Y + GLASS_TOP_Y) / 2, 0]}>
            <boxGeometry args={[0.06, GLASS_TOP_Y - FLOOR_Y, 0.12]} />
            <meshStandardMaterial color="#1f2329" metalness={0.72} roughness={0.35} />
          </mesh>
        ))}
      </group>
      {/* East Rear Concrete Pier + Staff Service Door (-18.8..backZ) */}
      <mesh position={[halfW + 0.16, FASCIA_BOTTOM_Y / 2, (layout.backZ - 18.8) / 2]} castShadow receiveShadow>
        <boxGeometry args={[0.32, FASCIA_BOTTOM_Y, Math.abs(layout.backZ - (-18.8)) + 0.2]} />
        <meshStandardMaterial
          map={precastVariants.sideWall.map}
          roughnessMap={precastVariants.sideWall.roughnessMap}
          normalMap={precastVariants.sideWall.normalMap}
          roughness={1.0}
        />
      </mesh>
      <group position={[halfW + 0.33, FLOOR_Y, -21.2]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 1.06, 0]} castShadow>
          <boxGeometry args={[1.02, 2.12, 0.05]} />
          <meshStandardMaterial color="#252a33" metalness={0.55} roughness={0.42} />
        </mesh>
      </group>

      {/* Tall Dark Charcoal Architectural Fascia Band wrapping All 4 Sides (y = FASCIA_BOTTOM_Y..FACADE_TOP_Y = 4.45..5.95m) */}
      <mesh position={[0, (FASCIA_BOTTOM_Y + FACADE_TOP_Y) / 2, STORE_FRONT_Z]} castShadow receiveShadow>
        <boxGeometry args={[layout.roomWidth + 0.68, FACADE_TOP_Y - FASCIA_BOTTOM_Y, 0.36]} />
        <meshStandardMaterial
          map={fasciaVariants.frontBack.map}
          roughnessMap={fasciaVariants.frontBack.roughnessMap}
          normalMap={fasciaVariants.frontBack.normalMap}
          metalness={0.36}
          roughness={0.95}
        />
      </mesh>
      <mesh position={[0, (FASCIA_BOTTOM_Y + FACADE_TOP_Y) / 2, layout.backZ - 0.16]} castShadow receiveShadow>
        <boxGeometry args={[layout.roomWidth + 0.68, FACADE_TOP_Y - FASCIA_BOTTOM_Y, 0.34]} />
        <meshStandardMaterial
          map={fasciaVariants.frontBack.map}
          roughnessMap={fasciaVariants.frontBack.roughnessMap}
          normalMap={fasciaVariants.frontBack.normalMap}
          metalness={0.36}
          roughness={0.95}
        />
      </mesh>
      <mesh position={[-halfW - 0.16, (FASCIA_BOTTOM_Y + FACADE_TOP_Y) / 2, centerStoreZ - 0.08]} castShadow receiveShadow>
        <boxGeometry args={[0.34, FACADE_TOP_Y - FASCIA_BOTTOM_Y, layout.roomDepth + 0.38]} />
        <meshStandardMaterial
          map={fasciaVariants.side.map}
          roughnessMap={fasciaVariants.side.roughnessMap}
          normalMap={fasciaVariants.side.normalMap}
          metalness={0.36}
          roughness={0.95}
        />
      </mesh>
      <mesh position={[halfW + 0.16, (FASCIA_BOTTOM_Y + FACADE_TOP_Y) / 2, centerStoreZ - 0.08]} castShadow receiveShadow>
        <boxGeometry args={[0.34, FACADE_TOP_Y - FASCIA_BOTTOM_Y, layout.roomDepth + 0.38]} />
        <meshStandardMaterial
          map={fasciaVariants.side.map}
          roughnessMap={fasciaVariants.side.roughnessMap}
          normalMap={fasciaVariants.side.normalMap}
          metalness={0.36}
          roughness={0.95}
        />
      </mesh>

      {/* Solid Built-Up Dark Flat Roof Slab (strict y = 4.46m..4.85m, 6cm gap above CEILING_Y = 4.40m!) */}
      <mesh position={[0, (ROOF_BOTTOM_Y + ROOF_TOP_Y) / 2, centerStoreZ - 0.08]} castShadow receiveShadow>
        <boxGeometry args={[layout.roomWidth + 0.64, ROOF_TOP_Y - ROOF_BOTTOM_Y, layout.roomDepth + 0.34]} />
        <meshStandardMaterial
          map={extPbr.roofMembraneMap}
          roughnessMap={extPbr.roofMembraneRoughnessMap}
          normalMap={extPbr.roofMembraneNormalMap}
          roughness={1.0}
        />
      </mesh>
      {/* Low-profile Rooftop HVAC Condensers + Galvanized Ducts seated on flat roof y = 4.85m */}
      {[-3.2, 3.0].map((hx, idx) => (
        <group key={`hvac-${idx}`} position={[hx, ROOF_TOP_Y, centerStoreZ + (idx === 0 ? -1.8 : 1.6)]}>
          <mesh position={[0, 0.32, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.45, 0.64, 1.1]} />
            <meshStandardMaterial color="#64748b" metalness={0.55} roughness={0.48} />
          </mesh>
          <mesh position={[0, 0.66, 0]}>
            <cylinderGeometry args={[0.36, 0.36, 0.05, 14]} />
            <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[0.95, 0.16, 0]} castShadow>
            <boxGeometry args={[0.6, 0.28, 0.32]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.62} roughness={0.38} />
          </mesh>
        </group>
      ))}
      {/* Crisp Metal Coping Trim around Top Parapet Rim */}
      <mesh position={[0, FACADE_TOP_Y + 0.05, STORE_FRONT_Z]}>
        <boxGeometry args={[layout.roomWidth + 0.82, 0.1, 0.44]} />
        <meshStandardMaterial color="#1b1f26" roughness={0.4} metalness={0.58} />
      </mesh>
      <mesh position={[0, FACADE_TOP_Y + 0.05, layout.backZ - 0.16]}>
        <boxGeometry args={[layout.roomWidth + 0.82, 0.1, 0.44]} />
        <meshStandardMaterial color="#1b1f26" roughness={0.4} metalness={0.58} />
      </mesh>
      <mesh position={[-halfW - 0.16, FACADE_TOP_Y + 0.05, centerStoreZ - 0.08]}>
        <boxGeometry args={[0.44, 0.1, layout.roomDepth + 0.44]} />
        <meshStandardMaterial color="#1b1f26" roughness={0.4} metalness={0.58} />
      </mesh>
      <mesh position={[halfW + 0.16, FACADE_TOP_Y + 0.05, centerStoreZ - 0.08]}>
        <boxGeometry args={[0.44, 0.1, layout.roomDepth + 0.44]} />
        <meshStandardMaterial color="#1b1f26" roughness={0.4} metalness={0.58} />
      </mesh>

      {/* ==================== FRONT ELEVATION: CONCRETE HEADER, CEDAR SLAT BAYS, BLACK CANOPY & SIGN ==================== */}
      {/* Smooth Light Cool-Grey Concrete Front Header Band directly above canopy (y = 3.25..4.45m) */}
      <mesh position={[0, (GLASS_TOP_Y + FASCIA_BOTTOM_Y) / 2, STORE_FRONT_Z]} castShadow receiveShadow>
        <boxGeometry args={[layout.roomWidth + 0.68, FASCIA_BOTTOM_Y - GLASS_TOP_Y, 0.34]} />
        <meshStandardMaterial
          map={precastVariants.frontHeader.map}
          roughnessMap={precastVariants.frontHeader.roughnessMap}
          normalMap={precastVariants.frontHeader.normalMap}
          normalScale={new THREE.Vector2(0.8, 0.8)}
          roughness={1.0}
        />
      </mesh>

      {/* Concrete Door Framing Pilasters */}
      {[doorLeftX - 0.175, doorRightX + 0.175].map((px, i) => (
        <mesh key={`dp-${i}`} position={[px, (FLOOR_Y + GLASS_TOP_Y) / 2, STORE_FRONT_Z]} castShadow receiveShadow>
          <boxGeometry args={[0.35, GLASS_TOP_Y - FLOOR_Y, 0.34]} />
          <meshStandardMaterial
            map={precastVariants.frontHeader.map}
            roughnessMap={precastVariants.frontHeader.roughnessMap}
            normalMap={precastVariants.frontHeader.normalMap}
            roughness={1.0}
          />
        </mesh>
      ))}

      {/* Symmetric Left & Right Warm Cedar Wood-Slat Accent Front Bays (x = -9.25..-6.75 & +6.75..+9.25) */}
      {[-8.08, 8.08].map((bx, bayIdx) => (
        <group key={`cedar-front-${bayIdx}`} position={[bx, (FLOOR_Y + GLASS_TOP_Y) / 2, STORE_FRONT_Z]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[2.68, GLASS_TOP_Y - FLOOR_Y, 0.34]} />
            <meshStandardMaterial
              map={cedarVariants.frontBay.map}
              roughnessMap={cedarVariants.frontBay.roughnessMap}
              normalMap={cedarVariants.frontBay.normalMap}
              roughness={1.0}
            />
          </mesh>
          {/* Real 3D vertical timber battens */}
          {Array.from({ length: 11 }, (_, sIdx) => -1.1 + sIdx * 0.22).map((sx, sIdx) => (
            <mesh key={sIdx} position={[sx, 0, 0.19]} castShadow>
              <boxGeometry args={[0.075, GLASS_TOP_Y - FLOOR_Y - 0.08, 0.04]} />
              <meshStandardMaterial map={pbr.cedarWallMap} roughness={0.62} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Sleek Matte-Black Flat Cantilevered Entrance Canopy (y = 3.25m, 1.4m deep) + 3 Recessed Downlights */}
      <group position={[DOOR_CENTER_X, GLASS_TOP_Y + 0.06, STORE_FRONT_Z + 0.7]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[5.4, 0.14, 1.42]} />
          <meshStandardMaterial
            map={fasciaVariants.frontBack.map}
            roughnessMap={fasciaVariants.frontBack.roughnessMap}
            metalness={0.42}
            roughness={0.55}
          />
        </mesh>
        {[-1.5, 0, 1.5].map((lx, i) => (
          <mesh key={i} position={[lx, -0.074, 0.1]}>
            <cylinderGeometry args={[0.09, 0.09, 0.014, 12]} />
            <meshStandardMaterial color="#fff8e1" emissive="#ffd499" emissiveIntensity={1.9} />
          </mesh>
        ))}
      </group>

      {/* Sleek Dimensional Dark Channel Letter Sign ({USERNAME}'S VIDEO STORE) centered on concrete header */}
      <group position={[0, 3.88, STORE_FRONT_Z + 0.2]}>
        <mesh position={[0, 0, -0.01]}>
          <planeGeometry args={[8.4, 0.85]} />
          <meshBasicMaterial
            map={pbr.neonHaloMap}
            color="#ffe4b5"
            transparent
            opacity={0.28}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
        <Text
          position={[0, 0, 0.02]}
          fontSize={0.54}
          maxWidth={11.5}
          color="#1e2229"
          outlineColor="#ffedd5"
          outlineWidth={0.012}
          anchorX="center"
          anchorY="middle"
        >
          {marqueeText}
        </Text>
      </group>

      {/* Curated Upright Exterior Upcoming Banners across Zones A, B, and C (Walls remain completely bare!) */}
      <ExteriorLightboxes extPbr={extPbr} floorY={FLOOR_Y} />

      {/* 2 Wide Floor-to-Ceiling Matte-Black Mullioned Front Clear Plate-Glass Windows */}
      {[
        { cx: winLeftCenterX, w: winLeftW },
        { cx: winRightCenterX, w: winRightW },
      ].map((win, idx) => (
        <group key={idx} position={[win.cx, 0, STORE_FRONT_Z]}>
          <mesh position={[0, (FLOOR_Y + GLASS_TOP_Y) / 2, 0]} renderOrder={3}>
            <planeGeometry args={[win.w, GLASS_TOP_Y - FLOOR_Y]} />
            <meshPhysicalMaterial
              color="#dce8f5"
              transparent
              opacity={0.16}
              depthWrite={false}
              roughness={0.08}
              metalness={0.1}
              side={THREE.DoubleSide}
              envMapIntensity={1.25}
            />
          </mesh>
          <mesh position={[0, GLASS_TOP_Y - 0.04, 0]}>
            <boxGeometry args={[win.w, 0.08, 0.14]} />
            <meshStandardMaterial color="#1f2329" metalness={0.72} roughness={0.35} />
          </mesh>
          <mesh position={[0, FLOOR_Y + 0.04, 0]}>
            <boxGeometry args={[win.w, 0.08, 0.14]} />
            <meshStandardMaterial color="#1f2329" metalness={0.72} roughness={0.35} />
          </mesh>
          {[-win.w * 0.17, win.w * 0.17].map((mx, mIdx) => (
            <mesh key={mIdx} position={[mx, (FLOOR_Y + GLASS_TOP_Y) / 2, 0]}>
              <boxGeometry args={[0.06, GLASS_TOP_Y - FLOOR_Y, 0.12]} />
              <meshStandardMaterial color="#1f2329" metalness={0.72} roughness={0.35} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Centered Doorway Matte-Black Aluminum Frame & Clear Transom */}
      <group position={[DOOR_CENTER_X, 0, STORE_FRONT_Z]}>
        <mesh position={[0, (FLOOR_Y + DOOR_HEIGHT + GLASS_TOP_Y) / 2, 0]} renderOrder={3}>
          <planeGeometry args={[DOOR_HALF_W * 2, GLASS_TOP_Y - (FLOOR_Y + DOOR_HEIGHT)]} />
          <meshPhysicalMaterial
            color="#dce8f5"
            transparent
            opacity={0.16}
            depthWrite={false}
            roughness={0.08}
            metalness={0.1}
            side={THREE.DoubleSide}
          />
        </mesh>
        {[-DOOR_HALF_W - 0.03, DOOR_HALF_W + 0.03].map((dx, i) => (
          <mesh key={i} position={[dx, (FLOOR_Y + GLASS_TOP_Y) / 2, 0]}>
            <boxGeometry args={[0.065, GLASS_TOP_Y - FLOOR_Y, 0.14]} />
            <meshStandardMaterial color="#1f2329" metalness={0.76} roughness={0.32} />
          </mesh>
        ))}
        <mesh position={[0, FLOOR_Y + DOOR_HEIGHT, 0]}>
          <boxGeometry args={[DOOR_HALF_W * 2 + 0.06, 0.065, 0.14]} />
          <meshStandardMaterial color="#1f2329" metalness={0.76} roughness={0.32} />
        </mesh>
        <mesh position={[0, FLOOR_Y + 0.006, 0]}>
          <boxGeometry args={[DOOR_HALF_W * 2, 0.014, 0.24]} />
          <meshStandardMaterial color="#64748b" metalness={0.82} roughness={0.32} />
        </mesh>
      </group>

      {/* Smooth Sliding Matte-Black Aluminum Double Glass Doors */}
      <group
        ref={leftDoorRef}
        position={[DOOR_CENTER_X - DOOR_HALF_W / 2, FLOOR_Y + DOOR_HEIGHT / 2, STORE_FRONT_Z - 0.06]}
        onClick={() => {
          manualDoorClosedRef.current = !manualDoorClosedRef.current;
        }}
      >
        <mesh renderOrder={4}>
          <planeGeometry args={[DOOR_HALF_W - 0.12, DOOR_HEIGHT - 0.22]} />
          <meshPhysicalMaterial
            color="#dce8f5"
            transparent
            opacity={0.16}
            depthWrite={false}
            roughness={0.08}
            metalness={0.1}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh position={[-(DOOR_HALF_W / 2 - 0.035), 0, 0]}>
          <boxGeometry args={[0.07, DOOR_HEIGHT - 0.02, 0.055]} />
          <meshStandardMaterial color="#1f2329" roughness={0.32} metalness={0.76} />
        </mesh>
        <mesh position={[DOOR_HALF_W / 2 - 0.035, 0, 0]}>
          <boxGeometry args={[0.07, DOOR_HEIGHT - 0.02, 0.055]} />
          <meshStandardMaterial color="#1f2329" roughness={0.32} metalness={0.76} />
        </mesh>
        <mesh position={[0, DOOR_HEIGHT / 2 - 0.045, 0]}>
          <boxGeometry args={[DOOR_HALF_W - 0.02, 0.09, 0.055]} />
          <meshStandardMaterial color="#1f2329" roughness={0.32} metalness={0.76} />
        </mesh>
        <mesh position={[0, -DOOR_HEIGHT / 2 + 0.09, 0]}>
          <boxGeometry args={[DOOR_HALF_W - 0.02, 0.18, 0.055]} />
          <meshStandardMaterial color="#1f2329" roughness={0.32} metalness={0.76} />
        </mesh>
        <mesh position={[DOOR_HALF_W / 2 - 0.14, -0.1, 0.042]}>
          <cylinderGeometry args={[0.015, 0.015, 0.62, 8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.28} />
        </mesh>
      </group>

      <group
        ref={rightDoorRef}
        position={[DOOR_CENTER_X + DOOR_HALF_W / 2, FLOOR_Y + DOOR_HEIGHT / 2, STORE_FRONT_Z - 0.06]}
        onClick={() => {
          manualDoorClosedRef.current = !manualDoorClosedRef.current;
        }}
      >
        <mesh renderOrder={4}>
          <planeGeometry args={[DOOR_HALF_W - 0.12, DOOR_HEIGHT - 0.22]} />
          <meshPhysicalMaterial
            color="#dce8f5"
            transparent
            opacity={0.16}
            depthWrite={false}
            roughness={0.08}
            metalness={0.1}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh position={[-(DOOR_HALF_W / 2 - 0.035), 0, 0]}>
          <boxGeometry args={[0.07, DOOR_HEIGHT - 0.02, 0.055]} />
          <meshStandardMaterial color="#1f2329" roughness={0.32} metalness={0.76} />
        </mesh>
        <mesh position={[DOOR_HALF_W / 2 - 0.035, 0, 0]}>
          <boxGeometry args={[0.07, DOOR_HEIGHT - 0.02, 0.055]} />
          <meshStandardMaterial color="#1f2329" roughness={0.32} metalness={0.76} />
        </mesh>
        <mesh position={[0, DOOR_HEIGHT / 2 - 0.045, 0]}>
          <boxGeometry args={[DOOR_HALF_W - 0.02, 0.09, 0.055]} />
          <meshStandardMaterial color="#1f2329" roughness={0.32} metalness={0.76} />
        </mesh>
        <mesh position={[0, -DOOR_HEIGHT / 2 + 0.09, 0]}>
          <boxGeometry args={[DOOR_HALF_W - 0.02, 0.18, 0.055]} />
          <meshStandardMaterial color="#1f2329" roughness={0.32} metalness={0.76} />
        </mesh>
        <mesh position={[-(DOOR_HALF_W / 2 - 0.14), -0.1, 0.042]}>
          <cylinderGeometry args={[0.015, 0.015, 0.62, 8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.28} />
        </mesh>
      </group>

      {/* ==================== MODERN INTERIOR SHOWROOM (4.40m CEILING, TERRAZZO, 5 N-S RACKS) ==================== */}
      <DustMotes
        roomWidth={layout.roomWidth}
        roomDepth={showroomDepth}
        spriteMap={pbr.dustSpriteMap}
        count={isMobilePerf ? 36 : 110}
      />

      {/* Large-Format Pale Concrete-Terrazzo Interior Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y, centerStoreZ]} receiveShadow>
        <planeGeometry args={[layout.roomWidth, layout.roomDepth]} />
        <meshStandardMaterial
          map={pbr.tileFloorMap}
          roughnessMap={pbr.tileFloorRoughnessMap}
          normalMap={pbr.tileFloorNormalMap}
          normalScale={new THREE.Vector2(0.75, 0.75)}
          roughness={1.0}
          metalness={0.04}
          envMapIntensity={1.15}
        />
      </mesh>

      {/* EXACT ONE Smooth Matte Off-White Interior Ceiling Plane at CEILING_Y = 4.40m (6cm gap below roof!) */}
      <mesh
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, CEILING_Y, centerStoreZ]}
        receiveShadow={false}
      >
        <planeGeometry args={[layout.roomWidth, layout.roomDepth]} />
        <meshStandardMaterial
          map={pbr.ceilingMap}
          roughnessMap={pbr.ceilingRoughnessMap}
          bumpMap={pbr.ceilingBumpMap}
          bumpScale={0.008}
          roughness={1.0}
          metalness={0.04}
        />
      </mesh>

      {/* Suspended Matte-Black Linear LED / Track Lighting Rails at y = 4.28m (>= 12cm below 4.40m ceiling!) */}
      {linearTrackXs.map((lx, idx) => (
        <group key={`track-${idx}`} position={[lx, 4.28, showroomCenterZ]}>
          {[-4.2, 0, 4.2].map((rz, rIdx) => (
            <mesh key={rIdx} position={[0, (CEILING_Y - 4.28) / 2, rz]}>
              <cylinderGeometry args={[0.01, 0.01, CEILING_Y - 4.28, 6]} />
              <meshStandardMaterial color="#1e222a" metalness={0.78} roughness={0.32} />
            </mesh>
          ))}
          <mesh castShadow={false}>
            <boxGeometry args={[0.14, 0.055, showroomDepth - 2.4]} />
            <meshStandardMaterial color="#1f232b" metalness={0.68} roughness={0.36} />
          </mesh>
          <mesh position={[0, -0.032, 0]} castShadow={false}>
            <boxGeometry args={[0.1, 0.014, showroomDepth - 2.6]} />
            <meshStandardMaterial
              color="#fffdf8"
              emissive="#fff1dc"
              emissiveIntensity={1.65}
              roughness={0.22}
            />
          </mesh>
        </group>
      ))}

      {/* Interior Matte Off-White Plaster Walls + Dark Charcoal Baseboards + East Window Frame */}
      {/* West Interior Wall */}
      <group position={[-halfW + 0.015, FLOOR_Y + INTERIOR_CEILING_HEIGHT / 2, showroomCenterZ]} rotation={[0, Math.PI / 2, 0]}>
        <mesh receiveShadow>
          <planeGeometry args={[showroomDepth, INTERIOR_CEILING_HEIGHT]} />
          <meshStandardMaterial
            map={creamWallVariants.sideWall.map}
            roughnessMap={creamWallVariants.sideWall.roughnessMap}
            normalMap={creamWallVariants.sideWall.normalMap}
            normalScale={new THREE.Vector2(0.5, 0.5)}
            roughness={1.0}
          />
        </mesh>
        <mesh position={[0, -INTERIOR_CEILING_HEIGHT / 2 + 0.06, 0.02]}>
          <boxGeometry args={[showroomDepth, 0.12, 0.03]} />
          <meshStandardMaterial color="#232730" roughness={0.62} />
        </mesh>
        {/* Floor-to-Ceiling Vertical Cedar/Oak Wood-Slat Feature Backdrop behind Curved Counter */}
        <mesh position={[layout.counterZ - showroomCenterZ, 0, 0.03]} receiveShadow>
          <boxGeometry args={[6.8, INTERIOR_CEILING_HEIGHT - 0.16, 0.04]} />
          <meshStandardMaterial
            map={pbr.cedarWallMap}
            roughnessMap={pbr.cedarWallRoughnessMap}
            normalMap={pbr.cedarWallNormalMap}
            roughness={1.0}
          />
        </mesh>
      </group>

      {/* East Interior Wall Segments framing the East Panoramic Window Bay (-10.2..-18.8) */}
      <group position={[halfW - 0.015, FLOOR_Y + INTERIOR_CEILING_HEIGHT / 2, -8.5]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh receiveShadow>
          <planeGeometry args={[3.4, INTERIOR_CEILING_HEIGHT]} />
          <meshStandardMaterial
            map={creamWallVariants.sideWall.map}
            roughnessMap={creamWallVariants.sideWall.roughnessMap}
            normalMap={creamWallVariants.sideWall.normalMap}
            roughness={1.0}
          />
        </mesh>
      </group>
      <group position={[halfW - 0.015, FLOOR_Y + INTERIOR_CEILING_HEIGHT / 2, -19.95]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh receiveShadow>
          <planeGeometry args={[2.3, INTERIOR_CEILING_HEIGHT]} />
          <meshStandardMaterial
            map={creamWallVariants.sideWall.map}
            roughnessMap={creamWallVariants.sideWall.roughnessMap}
            normalMap={creamWallVariants.sideWall.normalMap}
            roughness={1.0}
          />
        </mesh>
      </group>

      {/* North Back-of-House Drywall Partition Wall separating Showroom from Rear Office/Storage Rooms */}
      <group position={[0, FLOOR_Y + INTERIOR_CEILING_HEIGHT / 2, layout.backOfHouseZ]}>
        <mesh receiveShadow>
          <boxGeometry args={[layout.roomWidth, INTERIOR_CEILING_HEIGHT, 0.18]} />
          <meshStandardMaterial
            map={creamWallVariants.backWall.map}
            roughnessMap={creamWallVariants.backWall.roughnessMap}
            normalMap={creamWallVariants.backWall.normalMap}
            roughness={1.0}
          />
        </mesh>
        <mesh position={[0, -INTERIOR_CEILING_HEIGHT / 2 + 0.06, 0.1]}>
          <boxGeometry args={[layout.roomWidth, 0.12, 0.03]} />
          <meshStandardMaterial color="#232730" roughness={0.62} />
        </mesh>
        {/* 2 Closed Pale-Grey Staff Doors with Small Vision-Lite Glass Peeking into Rear Office/Storage */}
        {[-6.2, 1.9].map((dx, dIdx) => (
          <group key={`staff-door-${dIdx}`} position={[dx, -INTERIOR_CEILING_HEIGHT / 2 + 1.06, 0.1]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.98, 2.12, 0.05]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.58} />
            </mesh>
            <mesh position={[0, 0.42, 0.03]}>
              <planeGeometry args={[0.34, 0.48]} />
              <meshStandardMaterial color="#cbd5e1" emissive="#93c5fd" emissiveIntensity={0.14} roughness={0.25} />
            </mesh>
            <mesh position={[0.36, -0.04, 0.045]}>
              <boxGeometry args={[0.14, 0.035, 0.04]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.3} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Rear Office / Storage Silhouette Props behind the Partition (seen subtly if peeking through vision lites) */}
      <group position={[0, FLOOR_Y, layout.backZ + 1.4]}>
        <mesh position={[-5.2, 0.4, 0]}>
          <boxGeometry args={[1.6, 0.78, 0.75]} />
          <meshStandardMaterial map={pbr.honeyWoodMap} roughness={0.7} />
        </mesh>
        <mesh position={[3.2, 0.9, 0]}>
          <boxGeometry args={[2.2, 1.8, 0.6]} />
          <meshStandardMaterial color="#64748b" roughness={0.7} />
        </mesh>
      </group>

      {/* Indoor Botanical Potted Fiddle-Leaf Ficus Plant (Alpha-Cutout Cards, Zero Glitches!) */}
      <PottedFicusPlant position={[-2.55, FLOOR_Y, -7.85]} shadowMap={pbr.rectShadowMap} />

      {/* Sleek Low Wooden Featured Credenza inside Front-Right Landing */}
      <group position={[2.8, FLOOR_Y, -8.45]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
          <planeGeometry args={[2.1, 0.85]} />
          <meshBasicMaterial map={pbr.rectShadowMap} transparent opacity={0.38} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.76, 0.68, 0.48]} />
          <meshStandardMaterial
            map={pbr.honeyWoodMap}
            roughnessMap={pbr.honeyWoodRoughnessMap}
            normalMap={pbr.honeyWoodNormalMap}
            roughness={1.0}
          />
        </mesh>
        {[-0.74, 0.74].map((lx, i) => (
          <mesh key={i} position={[lx, 0.08, 0]} castShadow>
            <boxGeometry args={[0.06, 0.16, 0.42]} />
            <meshStandardMaterial color="#1f232b" roughness={0.5} />
          </mesh>
        ))}
      </group>

      {/* Front-Right Upright Letterboxd Movie Pinboard (Strictly user's real Letterboxd films!) */}
      <LetterboxdMoviePinboard
        position={layout.pinboardPos}
        films={layout.pinboardFilms}
        woodMap={pbr.honeyWoodMap}
        woodRoughnessMap={pbr.honeyWoodRoughnessMap}
        corkMap={pbr.corkMap}
        shadowMap={pbr.rectShadowMap}
        onPickUp={pickUpMovie}
      />

      {/* 3 Warm-Oak Browsing Tables & Chairs beside East Panoramic Window Bay */}
      {layout.browsingTables.map((tb) => (
        <group key={tb.id} position={[tb.x, FLOOR_Y, tb.z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
            <planeGeometry args={[2.0, 1.4]} />
            <meshBasicMaterial map={pbr.rectShadowMap} transparent opacity={0.38} depthWrite={false} />
          </mesh>
          <mesh position={[0, 0.76, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.55, 0.055, 0.88]} />
            <meshStandardMaterial
              map={pbr.honeyWoodMap}
              roughnessMap={pbr.honeyWoodRoughnessMap}
              normalMap={pbr.honeyWoodNormalMap}
              roughness={1.0}
            />
          </mesh>
          {[
            [-0.68, -0.34],
            [0.68, -0.34],
            [-0.68, 0.34],
            [0.68, 0.34],
          ].map(([lx, lz], lIdx) => (
            <mesh key={lIdx} position={[lx, 0.37, lz]} castShadow>
              <boxGeometry args={[0.06, 0.74, 0.06]} />
              <meshStandardMaterial map={pbr.honeyWoodMap} roughnessMap={pbr.honeyWoodRoughnessMap} roughness={1.0} />
            </mesh>
          ))}
          {[-0.6, 0.6].map((cz, cIdx) =>
            [-0.38, 0.38].map((cxOffset, sIdx) => (
              <group key={`${cIdx}-${sIdx}`} position={[cxOffset, 0, cz]} rotation={[0, cIdx === 0 ? 0 : Math.PI, 0]}>
                <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
                  <boxGeometry args={[0.38, 0.04, 0.36]} />
                  <meshStandardMaterial map={pbr.honeyWoodMap} roughnessMap={pbr.honeyWoodRoughnessMap} roughness={1.0} />
                </mesh>
                <mesh position={[0, 0.68, -0.16]} castShadow>
                  <boxGeometry args={[0.36, 0.44, 0.04]} />
                  <meshStandardMaterial map={pbr.honeyWoodMap} roughnessMap={pbr.honeyWoodRoughnessMap} roughness={1.0} />
                </mesh>
                {[
                  [-0.15, -0.14],
                  [0.15, -0.14],
                  [-0.15, 0.14],
                  [0.15, 0.14],
                ].map(([cx, clz], clIdx) => (
                  <mesh key={clIdx} position={[cx, 0.22, clz]}>
                    <boxGeometry args={[0.034, 0.44, 0.034]} />
                    <meshStandardMaterial map={pbr.honeyWoodMap} roughness={0.75} />
                  </mesh>
                ))}
              </group>
            ))
          )}
        </group>
      ))}

      {/* 5 Parallel North-South Warm Honey-Oak Double-Sided Movie Racks (<= 1.52m max height) */}
      {layout.gondolas.map((g) => (
        <group
          key={g.id}
          position={[g.x, FLOOR_Y, g.z]}
          rotation={[0, g.axis === "z" ? 0 : Math.PI / 2, 0]}
        >
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
            <planeGeometry args={[g.width + 0.36, g.length + 0.36]} />
            <meshBasicMaterial map={pbr.rectShadowMap} transparent opacity={0.38} depthWrite={false} />
          </mesh>
          <mesh position={[0, 0.055, 0]} castShadow receiveShadow>
            <boxGeometry args={[g.width - 0.12, 0.11, g.length - 0.08]} />
            <meshStandardMaterial color="#2b211a" roughness={0.78} />
          </mesh>
          <mesh position={[0, g.height / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.055, g.height - 0.04, g.length]} />
            <meshStandardMaterial
              map={pbr.honeyWoodMap}
              roughnessMap={pbr.honeyWoodRoughnessMap}
              normalMap={pbr.honeyWoodNormalMap}
              normalScale={new THREE.Vector2(0.75, 0.75)}
              roughness={1.0}
            />
          </mesh>
          {[...g.frontTiers.map((t) => Math.max(0.14, t - 0.21)), ...g.spineTiers.map((t) => Math.max(0.14, t - 0.21)), g.height - 0.025].map((sy, sIdx) => (
            <group key={sIdx} position={[0, sy, 0]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[g.width, 0.038, g.length]} />
                <meshStandardMaterial
                  map={pbr.honeyWoodMap}
                  roughnessMap={pbr.honeyWoodRoughnessMap}
                  normalMap={pbr.honeyWoodNormalMap}
                  roughness={1.0}
                />
              </mesh>
              {sIdx < g.frontTiers.length + g.spineTiers.length && (
                <>
                  <mesh position={[g.width / 2 - 0.012, 0.024, 0]}>
                    <boxGeometry args={[0.016, 0.016, g.length - 0.04]} />
                    <meshStandardMaterial color="#94a3b8" metalness={0.78} roughness={0.3} />
                  </mesh>
                  <mesh position={[-g.width / 2 + 0.012, 0.024, 0]}>
                    <boxGeometry args={[0.016, 0.016, g.length - 0.04]} />
                    <meshStandardMaterial color="#94a3b8" metalness={0.78} roughness={0.3} />
                  </mesh>
                </>
              )}
            </group>
          ))}
          {[-g.length / 2, g.length / 2].map((ez, eIdx) => (
            <mesh key={eIdx} position={[0, (g.height + 0.06) / 2, ez]} castShadow receiveShadow>
              <boxGeometry args={[g.width + 0.025, g.height + 0.06, 0.055]} />
              <meshStandardMaterial
                map={pbr.honeyWoodMap}
                roughnessMap={pbr.honeyWoodRoughnessMap}
                normalMap={pbr.honeyWoodNormalMap}
                roughness={1.0}
              />
            </mesh>
          ))}
          {[1, -1].map((zDir) => (
            <group
              key={zDir}
              position={[0, g.height + 0.08, zDir * (g.length / 2 - 0.14)]}
              rotation={[zDir === 1 ? -0.55 : 0.55, zDir === 1 ? 0 : Math.PI, 0]}
            >
              <mesh castShadow>
                <boxGeometry args={[0.72, 0.16, 0.032]} />
                <meshStandardMaterial color="#181c24" roughness={0.4} metalness={0.22} />
              </mesh>
              <Text
                position={[0, 0, 0.02]}
                fontSize={0.062}
                maxWidth={0.68}
                color={g.accent}
                anchorX="center"
                anchorY="middle"
              >
                {g.label}
              </Text>
            </group>
          ))}
        </group>
      ))}

      {/* Warm Honey-Oak Wall Shelving against North Back-of-House Partition Wall */}
      {layout.cubbyUnits.map((cu) => {
        const bays = Math.max(2, Math.round(cu.length / 1.4));
        const dividers = Array.from({ length: bays + 1 }, (_, i) => -cu.length / 2 + (i / bays) * cu.length);
        return (
          <group key={cu.id} position={cu.position} rotation={[0, cu.rotationY, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0.18]}>
              <planeGeometry args={[cu.length + 0.25, 0.65]} />
              <meshBasicMaterial map={pbr.rectShadowMap} transparent opacity={0.36} depthWrite={false} />
            </mesh>
            <mesh position={[0, cu.height / 2, -0.08]} castShadow receiveShadow>
              <boxGeometry args={[cu.length, cu.height, 0.06]} />
              <meshStandardMaterial
                map={pbr.honeyWoodMap}
                roughnessMap={pbr.honeyWoodRoughnessMap}
                normalMap={pbr.honeyWoodNormalMap}
                roughness={1.0}
              />
            </mesh>
            {[0.24, 0.7, 1.16, 1.62, 2.08, cu.height - 0.03].map((sy, idx) => (
              <mesh key={idx} position={[0, sy, 0.1]} castShadow receiveShadow>
                <boxGeometry args={[cu.length, 0.04, 0.38]} />
                <meshStandardMaterial
                  map={pbr.honeyWoodMap}
                  roughnessMap={pbr.honeyWoodRoughnessMap}
                  normalMap={pbr.honeyWoodNormalMap}
                  roughness={1.0}
                />
              </mesh>
            ))}
            {dividers.map((dx, dIdx) => (
              <mesh key={dIdx} position={[dx, cu.height / 2, 0.1]} castShadow receiveShadow>
                <boxGeometry args={[0.045, cu.height, 0.38]} />
                <meshStandardMaterial
                  map={pbr.honeyWoodMap}
                  roughnessMap={pbr.honeyWoodRoughnessMap}
                  normalMap={pbr.honeyWoodNormalMap}
                  roughness={1.0}
                />
              </mesh>
            ))}
          </group>
        );
      })}

      {/* 1:1 Real Letterboxd Movie Cases (Front-Facing Prime Rows + Spine-Out Dense Rows) */}
      {layout.placedItems.map((slot) =>
        slot.orientation === "spine" ? (
          <SpineCaseMesh
            key={slot.id}
            slot={slot}
            sharedGeos={sharedGeos}
            onHover={handleHover}
            onPickUpMovie={pickUpMovie}
            onSelectList={setSelectedList}
          />
        ) : (
          <MovieCaseMesh
            key={slot.id}
            slot={slot}
            sharedGeos={sharedGeos}
            playerPosRef={playerPosRef}
            onHover={handleHover}
            onPickUpMovie={pickUpMovie}
            onSelectList={setSelectedList}
            onUrlResolved={updateMovieEnrichment}
            castShadow={!isMobilePerf}
          />
        )
      )}

      {/* Slim Honey-Wood Bookends */}
      {layout.bookends.map((be) => (
        <mesh
          key={be.id}
          position={be.position}
          rotation={[0, be.rotationY, 0]}
          geometry={sharedGeos.bookendGeo}
          castShadow
        >
          <meshStandardMaterial
            map={pbr.honeyWoodMap}
            roughnessMap={pbr.honeyWoodRoughnessMap}
            normalMap={pbr.honeyWoodNormalMap}
            roughness={1.0}
          />
        </mesh>
      ))}

      {/* West (-X) Curved Minimalist Matte Off-White Corian Reception Counter facing East (+X) */}
      <group position={[layout.counterX, FLOOR_Y, layout.counterZ]} rotation={[0, Math.PI / 2, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
          <planeGeometry args={[6.4, 1.8]} />
          <meshBasicMaterial map={pbr.rectShadowMap} transparent opacity={0.4} depthWrite={false} />
        </mesh>
        {/* Main curved Corian reception front body */}
        <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
          <boxGeometry args={[4.4, 0.96, 0.86]} />
          <meshStandardMaterial color="#eceae4" roughness={0.36} metalness={0.04} />
        </mesh>
        {/* Rounded Corian drum ends */}
        {[-2.2, 2.2].map((cx, i) => (
          <group key={i} position={[cx, 0, -0.35]}>
            <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.52, 0.52, 0.96, 20]} />
              <meshStandardMaterial color="#eceae4" roughness={0.36} metalness={0.04} />
            </mesh>
            <mesh position={[0, 0.99, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.56, 0.56, 0.06, 20]} />
              <meshStandardMaterial color="#f5f4f0" roughness={0.32} metalness={0.04} />
            </mesh>
          </group>
        ))}
        {/* Smooth Satin Corian Countertop + Subtle Warm Under-Lip LED Strip */}
        <mesh position={[0, 0.99, 0]} castShadow receiveShadow>
          <boxGeometry args={[4.5, 0.06, 0.96]} />
          <meshStandardMaterial color="#f5f4f0" roughness={0.32} metalness={0.04} />
        </mesh>
        <mesh position={[0, 0.92, 0.44]}>
          <boxGeometry args={[4.2, 0.025, 0.02]} />
          <meshStandardMaterial color="#fff8e1" emissive="#ffd8a8" emissiveIntensity={1.45} />
        </mesh>

        {/* Retro CRT Library Terminal (clickable / [E]) */}
        <group
          position={[0.75, 1.24, 0.02]}
          rotation={[0, -0.18, 0]}
          onClick={() => setSearchOpen(true)}
          onPointerOver={() => {
            document.body.style.cursor = "pointer";
            useVideoStore.getState().setHoveringInteractable(true);
          }}
          onPointerOut={() => {
            document.body.style.cursor = "auto";
            useVideoStore.getState().setHoveringInteractable(false);
          }}
        >
          <mesh position={[0, -0.18, 0]} castShadow>
            <cylinderGeometry args={[0.16, 0.2, 0.06, 14]} />
            <meshStandardMaterial color="#a8a29e" roughness={0.55} />
          </mesh>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.56, 0.44, 0.46]} />
            <meshStandardMaterial color="#d6d3d1" roughness={0.48} />
          </mesh>
          <mesh position={[0, 0.02, 0.236]}>
            <planeGeometry args={[0.45, 0.34]} />
            <meshStandardMaterial
              map={pbr.crtScreenMap}
              emissive="#ffffff"
              emissiveMap={pbr.crtScreenMap}
              emissiveIntensity={0.95}
              roughness={0.14}
              metalness={0.1}
            />
          </mesh>
        </group>

        {/* Minimalist Brass & Matte-Black Desk Lamp */}
        <group position={[-1.15, 1.02, 0.08]}>
          <mesh position={[0, 0.02, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.11, 0.04, 12]} />
            <meshStandardMaterial color="#272b33" metalness={0.68} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.2, 0]} castShadow>
            <cylinderGeometry args={[0.014, 0.014, 0.34, 8]} />
            <meshStandardMaterial color="#272b33" metalness={0.68} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.36, 0.04]} rotation={[-0.35, 0, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.12, 0.1, 12, 1, false, 0, Math.PI]} />
            <meshStandardMaterial color="#272b33" roughness={0.36} metalness={0.5} />
          </mesh>
          <mesh position={[0, 0.34, 0.06]}>
            <sphereGeometry args={[0.036, 8, 8]} />
            <meshStandardMaterial color="#fef3c7" emissive="#fde68a" emissiveIntensity={1.9} />
          </mesh>
        </group>

        {/* Compact Register Silhouette */}
        <group position={[-0.25, 1.12, -0.02]}>
          <mesh castShadow>
            <boxGeometry args={[0.42, 0.18, 0.36]} />
            <meshStandardMaterial color="#334155" roughness={0.48} metalness={0.35} />
          </mesh>
        </group>

        {/* Clerk Ergonomic Swivel Chair behind Counter */}
        <group position={[0.1, 0, -1.05]}>
          <mesh position={[0, 0.24, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 0.44, 8]} />
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.48, 0]} castShadow>
            <boxGeometry args={[0.46, 0.06, 0.44]} />
            <meshStandardMaterial color="#1f2937" roughness={0.72} />
          </mesh>
          <mesh position={[0, 0.78, -0.18]} castShadow>
            <boxGeometry args={[0.42, 0.5, 0.06]} />
            <meshStandardMaterial color="#1f2937" roughness={0.72} />
          </mesh>
        </group>
      </group>
    </>
  );
}
