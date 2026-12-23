"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Environment, Text } from "@react-three/drei";
import * as THREE from "three";
import { FirstPersonRig } from "@/components/three/FirstPersonRig";
import { OptionalGltf } from "@/components/three/OptionalGltf";
import {
  DEFAULT_TAXI_COLLIDER,
  TaxiModel,
} from "@/components/three/TaxiModel";
import type { AABB } from "@/lib/collision";
import {
  getAsphaltTextures,
  getBrickTextures,
  getConcreteTexture,
  getRetroPosterTexture,
} from "@/lib/proceduralTextures";
import { useVideoStore } from "@/store/useVideoStore";

const EXTERIOR_BOUNDS: AABB = {
  minX: -14.5,
  maxX: 14.5,
  minZ: -6.7,
  maxZ: 12.5,
};

const BASE_EXTERIOR_COLLIDERS: AABB[] = [
  // Storefront north building footprint
  { minX: -9.5, maxX: 9.5, minZ: -15.0, maxZ: -6.95 },
  // Concrete wheel stops along stalls
  { minX: -7.0, maxX: 7.0, minZ: -4.1, maxZ: -3.65 },
  // Streetlamp posts
  { minX: -8.0, maxX: -7.3, minZ: -5.3, maxZ: -4.6 },
  { minX: 7.3, maxX: 8.0, minZ: -5.3, maxZ: -4.6 },
];

// Color-matched to public/hdri/exterior_dusk.hdr horizon dusk hue
const DUSK_FOG_COLOR = "#34323b";
const HDRI_ROT_Y = 0.85;

function StreetLamp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.16, 0]} castShadow>
        <cylinderGeometry args={[0.24, 0.3, 0.32, 12]} />
        <meshStandardMaterial color="#475569" roughness={0.6} metalness={0.5} />
      </mesh>
      <mesh position={[0, 2.5, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.1, 4.6, 12]} />
        <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.7} />
      </mesh>
      <mesh position={[0.45, 4.72, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.05, 0.05, 0.9, 10]} />
        <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.7} />
      </mesh>
      <mesh position={[0.82, 4.64, 0]}>
        <boxGeometry args={[0.42, 0.12, 0.24]} />
        <meshStandardMaterial
          color="#fff7ed"
          emissive="#fbbf24"
          emissiveIntensity={2.2}
        />
      </mesh>
    </group>
  );
}

export function ExteriorScene() {
  const username = useVideoStore((s) => s.username);
  const spawnFromInterior = useVideoStore((s) => s.spawnFromInterior);
  const transitionToScene = useVideoStore((s) => s.transitionToScene);
  const setInteractionPrompt = useVideoStore((s) => s.setInteractionPrompt);

  const [taxiCollider, setTaxiCollider] = useState<AABB>(DEFAULT_TAXI_COLLIDER);
  const nearDoorRef = useRef(false);
  const lastPromptRef = useRef<string | null>(null);

  const colliders = useMemo(
    () => [...BASE_EXTERIOR_COLLIDERS, taxiCollider],
    [taxiCollider]
  );

  const asphalt = useMemo(() => getAsphaltTextures(), []);
  const concrete = useMemo(() => getConcreteTexture(), []);
  const brick = useMemo(() => getBrickTextures(), []);
  const posterLeft = useMemo(() => getRetroPosterTexture(0), []);
  const posterRight = useMemo(() => getRetroPosterTexture(1), []);

  const marqueeText = `${(username || "VIDEO").toUpperCase()}'S VIDEO STORE`;

  const initialSpawn = useMemo<[number, number, number]>(
    () => (spawnFromInterior ? [-0.5, 1.68, -3.5] : [1.4, 1.68, 5.8]),
    [spawnFromInterior]
  );
  const initialYaw = spawnFromInterior ? 2.55 : 0.12;

  const handleFramePosition = useCallback(
    (pos: THREE.Vector3) => {
      const isNear = Math.abs(pos.x) < 2.25 && pos.z < -4.2 && pos.z > -7.1;
      nearDoorRef.current = isNear;
      const nextPrompt = isNear ? "Enter Store [E]" : null;
      if (nextPrompt !== lastPromptRef.current) {
        lastPromptRef.current = nextPrompt;
        setInteractionPrompt(nextPrompt);
      }
    },
    [setInteractionPrompt]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "KeyE" && nearDoorRef.current) {
        transitionToScene("interior");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [transitionToScene]);

  const handleDoorClick = () => {
    transitionToScene("interior");
  };

  return (
    <>
      <color attach="background" args={[DUSK_FOG_COLOR]} />
      <fog attach="fog" args={[DUSK_FOG_COLOR, 35, 115]} />

      {/* Downloaded 360° dusk HDRI — mounted ONLY in ExteriorScene */}
      <Suspense fallback={null}>
        <Environment
          files="/hdri/exterior_dusk.hdr"
          background
          backgroundIntensity={0.68}
          environmentIntensity={0.78}
          backgroundRotation={[0, HDRI_ROT_Y, 0]}
          environmentRotation={[0, HDRI_ROT_Y, 0]}
        />
      </Suspense>

      {/* Re-balanced twilight fill + PCFShadowMap directional + warm streetlamp/soffit pools */}
      <hemisphereLight args={["#7a8ec2", "#262430", 0.52]} />
      <directionalLight
        position={[-12, 16, 12]}
        intensity={0.72}
        color="#b8c9f2"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-camera-near={2}
        shadow-camera-far={48}
        shadow-bias={-0.0004}
      />
      <pointLight
        position={[-6.7, 4.5, -4.8]}
        color="#ffbe73"
        intensity={18}
        distance={20}
        decay={1.7}
      />
      <pointLight
        position={[6.7, 4.5, -4.8]}
        color="#ffbe73"
        intensity={18}
        distance={20}
        decay={1.7}
      />
      <pointLight
        position={[0, 3.65, -5.5]}
        color="#ffd49e"
        intensity={15}
        distance={14}
        decay={1.6}
      />
      <pointLight
        position={[0, 2.7, -8.3]}
        color="#ffb36b"
        intensity={14}
        distance={10}
        decay={1.6}
      />

      <FirstPersonRig
        initialPosition={initialSpawn}
        initialYaw={initialYaw}
        colliders={colliders}
        bounds={EXTERIOR_BOUNDS}
        onFramePosition={handleFramePosition}
      />

      {/* Wide surrounding dark-asphalt ground apron for seamless 360° horizon fog blend */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[260, 260]} />
        <meshStandardMaterial color="#1f212b" roughness={0.95} metalness={0.05} />
      </mesh>

      {/* Parking Lot Ground & Stalls (with optional parking.glb override) */}
      <OptionalGltf
        modelName="parking.glb"
        fallback={
          <group>
            {/* Clean asphalt surface */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 1.5]} receiveShadow>
              <planeGeometry args={[36, 36]} />
              <meshStandardMaterial
                map={asphalt.map}
                roughnessMap={asphalt.roughnessMap}
                roughness={0.86}
                metalness={0.08}
              />
            </mesh>

            {/* Distinct light-grey raised concrete sidewalk curb */}
            <mesh position={[0, 0.08, -5.8]} receiveShadow>
              <boxGeometry args={[19, 0.16, 2.5]} />
              <meshStandardMaterial map={concrete} roughness={0.84} />
            </mesh>
            {/* Curb edge strip */}
            <mesh position={[0, 0.085, -4.54]} receiveShadow>
              <boxGeometry args={[19, 0.17, 0.12]} />
              <meshStandardMaterial color="#a6adb8" roughness={0.8} />
            </mesh>

            {/* 5 painted white parking stall dividers + concrete wheel stops */}
            {[-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].map((xLine, i) => (
              <mesh
                key={i}
                rotation={[-Math.PI / 2, 0, 0]}
                position={[xLine, 0.012, -1.7]}
                receiveShadow
              >
                <planeGeometry args={[0.11, 4.9]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.75} />
              </mesh>
            ))}

            {[-6, -3, 0, 3, 6].map((xCenter, i) => (
              <mesh key={i} position={[xCenter, 0.08, -3.85]} castShadow receiveShadow>
                <boxGeometry args={[1.9, 0.16, 0.24]} />
                <meshStandardMaterial color="#94a3b8" roughness={0.88} />
              </mesh>
            ))}

            {/* Subtle foreground drive-lane center dashed markings */}
            {[-10, -5, 0, 5, 10].map((xDash, i) => (
              <mesh
                key={i}
                rotation={[-Math.PI / 2, 0, 0]}
                position={[xDash, 0.01, 4.5]}
                receiveShadow
              >
                <planeGeometry args={[2.2, 0.12]} />
                <meshStandardMaterial color="#fbbf24" roughness={0.75} />
              </mesh>
            ))}

            {/* Streetlamps */}
            <StreetLamp position={[-7.65, 0.16, -4.95]} />
            <StreetLamp position={[7.65, 0.16, -4.95]} />
          </group>
        }
      />

      {/* Downloaded realistic taxi.glb with exact Box3 scale, ground contact & AABB */}
      <TaxiModel onColliderReady={setTaxiCollider} />

      {/* Weathered Brick Storefront (with optional building.glb override) */}
      <OptionalGltf
        modelName="building.glb"
        fallback={
          <group>
            <mesh position={[-5.1, 2.75, -10.8]} castShadow receiveShadow>
              <boxGeometry args={[6.8, 5.5, 7.6]} />
              <meshStandardMaterial
                map={brick.map}
                bumpMap={brick.bumpMap}
                bumpScale={0.04}
                roughness={0.85}
              />
            </mesh>
            <mesh position={[5.1, 2.75, -10.8]} castShadow receiveShadow>
              <boxGeometry args={[6.8, 5.5, 7.6]} />
              <meshStandardMaterial
                map={brick.map}
                bumpMap={brick.bumpMap}
                bumpScale={0.04}
                roughness={0.85}
              />
            </mesh>
            <mesh position={[0, 4.25, -10.8]} castShadow receiveShadow>
              <boxGeometry args={[3.4, 2.5, 7.6]} />
              <meshStandardMaterial
                map={brick.map}
                bumpMap={brick.bumpMap}
                bumpScale={0.04}
                roughness={0.85}
              />
            </mesh>

            <mesh position={[0, 5.58, -10.7]}>
              <boxGeometry args={[17.4, 0.28, 7.9]} />
              <meshStandardMaterial color="#334155" roughness={0.65} />
            </mesh>

            <mesh position={[0, 3.62, -6.15]} castShadow>
              <boxGeometry args={[15.8, 0.24, 1.8]} />
              <meshStandardMaterial color="#1e293b" roughness={0.55} metalness={0.25} />
            </mesh>
            {[-5.2, -2.6, 0, 2.6, 5.2].map((lx, idx) => (
              <mesh key={idx} position={[lx, 3.49, -6.05]}>
                <boxGeometry args={[0.55, 0.04, 0.35]} />
                <meshStandardMaterial
                  color="#fffbeb"
                  emissive="#fbbf24"
                  emissiveIntensity={2.0}
                />
              </mesh>
            ))}

            <mesh position={[0, 1.8, -8.5]}>
              <boxGeometry args={[9.4, 3.6, 3.0]} />
              <meshStandardMaterial color="#2c1d18" side={THREE.BackSide} roughness={0.9} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -8.3]}>
              <planeGeometry args={[9.0, 3.2]} />
              <meshStandardMaterial color="#2d2042" roughness={0.9} />
            </mesh>
            <mesh position={[0, 1.15, -9.6]}>
              <boxGeometry args={[3.4, 2.1, 0.4]} />
              <meshStandardMaterial color="#5c3822" roughness={0.75} />
            </mesh>

            <group position={[2.75, 1.95, -7.15]}>
              <mesh>
                <boxGeometry args={[1.05, 0.46, 0.06]} />
                <meshStandardMaterial color="#0f172a" roughness={0.4} />
              </mesh>
              <Text
                position={[0, 0, 0.04]}
                fontSize={0.24}
                color="#fb7185"
                anchorX="center"
                anchorY="middle"
              >
                OPEN
              </Text>
            </group>

            <group position={[0, 1.5, -6.95]}>
              <mesh
                onClick={handleDoorClick}
                onPointerOver={() => {
                  document.body.style.cursor = "pointer";
                }}
                onPointerOut={() => {
                  document.body.style.cursor = "auto";
                }}
              >
                <boxGeometry args={[3.15, 2.95, 0.06]} />
                <meshStandardMaterial
                  color="#93c5fd"
                  transparent
                  opacity={0.35}
                  roughness={0.12}
                  metalness={0.2}
                />
              </mesh>
              <mesh position={[0, 0, 0]}>
                <boxGeometry args={[0.08, 2.95, 0.09]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
              </mesh>
              {[-1.56, 1.56].map((fx, i) => (
                <mesh key={i} position={[fx, 0, 0]}>
                  <boxGeometry args={[0.1, 2.98, 0.1]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
                </mesh>
              ))}
              {[-0.22, 0.22].map((hx, i) => (
                <mesh key={i} position={[hx, -0.1, 0.07]}>
                  <boxGeometry args={[0.05, 0.65, 0.06]} />
                  <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.2} />
                </mesh>
              ))}
            </group>

            {[
              { x: -4.25, tex: posterLeft },
              { x: 4.25, tex: posterRight },
            ].map(({ x, tex }, idx) => (
              <group key={idx} position={[x, 1.85, -6.92]}>
                <mesh>
                  <boxGeometry args={[1.55, 2.25, 0.12]} />
                  <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.5} />
                </mesh>
                <mesh position={[0, 0, 0.07]}>
                  <planeGeometry args={[1.34, 2.02]} />
                  <meshStandardMaterial
                    map={tex}
                    emissive="#ffffff"
                    emissiveMap={tex}
                    emissiveIntensity={0.65}
                    roughness={0.35}
                  />
                </mesh>
              </group>
            ))}

            <group position={[0, 4.45, -6.68]}>
              <mesh>
                <boxGeometry args={[11.4, 1.18, 0.42]} />
                <meshStandardMaterial color="#111827" roughness={0.45} metalness={0.35} />
              </mesh>
              <mesh position={[0, 0, 0.22]}>
                <planeGeometry args={[10.9, 0.94]} />
                <meshStandardMaterial
                  color="#1f142e"
                  emissive="#4c1d95"
                  emissiveIntensity={0.55}
                  roughness={0.3}
                />
              </mesh>
              <mesh position={[0, 0.52, 0.23]}>
                <boxGeometry args={[11.1, 0.06, 0.04]} />
                <meshStandardMaterial
                  color="#fb7185"
                  emissive="#f43f5e"
                  emissiveIntensity={2.0}
                />
              </mesh>
              <mesh position={[0, -0.52, 0.23]}>
                <boxGeometry args={[11.1, 0.06, 0.04]} />
                <meshStandardMaterial
                  color="#38bdf8"
                  emissive="#0ea5e9"
                  emissiveIntensity={2.0}
                />
              </mesh>
              <Text
                position={[0, 0.02, 0.25]}
                fontSize={0.54}
                maxWidth={10.4}
                color="#fde68a"
                outlineColor="#f59e0b"
                outlineWidth={0.015}
                anchorX="center"
                anchorY="middle"
              >
                {marqueeText}
              </Text>
            </group>
          </group>
        }
      />
    </>
  );
}
