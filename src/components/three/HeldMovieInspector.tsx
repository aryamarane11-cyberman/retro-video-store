"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import {
  getBackCoverCanvasTexture,
  getSpineCanvasTexture,
} from "@/lib/caseCoverTextures";
import {
  getCachedPosterTexture,
  subscribePosterTexture,
} from "@/lib/posterTextures";
import { getFallbackCoverTexture } from "@/lib/proceduralTextures";
import { useVideoStore } from "@/store/useVideoStore";
import type { MovieItem } from "@/types/movie";

export function HeldMovieInspector({
  movie,
}: {
  movie: MovieItem;
}) {
  const { camera, gl } = useThree();
  const putBackMovie = useVideoStore((s) => s.putBackMovie);
  const flipCounter = useVideoStore((s) => s.flipCounter);
  const updateMovieEnrichment = useVideoStore((s) => s.updateMovieEnrichment);

  const anchorRef = useRef<THREE.Group | null>(null);
  const spinRef = useRef<THREE.Group | null>(null);
  const backdropMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const frontMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const [frontTexture, setFrontTexture] = useState<THREE.Texture>(
    () => getCachedPosterTexture(movie) ?? getFallbackCoverTexture(movie)
  );
  const spineTexture = useMemo(() => getSpineCanvasTexture(movie), [movie]);
  const backTexture = useMemo(() => getBackCoverCanvasTexture(movie), [movie]);

  // Subscribe to real poster texture (in case it wasn't loaded yet before pickup)
  useEffect(() => {
    let active = true;
    const { unsubscribe } = subscribePosterTexture(
      movie,
      0,
      (realTex) => {
        if (!active) return;
        setFrontTexture(realTex);
        if (frontMatRef.current) {
          frontMatRef.current.map = realTex;
          frontMatRef.current.emissiveMap = realTex;
          frontMatRef.current.needsUpdate = true;
        }
      },
      updateMovieEnrichment
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [movie, updateMovieEnrichment]);

  // Animation & interaction refs (mutated smoothly inside useFrame)
  const enterProgressRef = useRef(0);
  const currentYawRef = useRef(-0.22);
  const targetYawRef = useRef(0);
  const currentPitchRef = useRef(0.06);
  const targetPitchRef = useRef(0);
  const velYawRef = useRef(0);
  const velPitchRef = useRef(0);
  const currentZoomRef = useRef(1.0);
  const targetZoomRef = useRef(1.0);

  const isDraggingRef = useRef(false);
  const dragDistanceRef = useRef(0);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const lastPinchDistRef = useRef<number | null>(null);
  const touchCapturedIdRef = useRef<number | null>(null);
  const prevFlipCounterRef = useRef(flipCounter);

  const forwardVec = useRef(new THREE.Vector3());
  const rightVec = useRef(new THREE.Vector3());
  const upVec = useRef(new THREE.Vector3());

  // Reset inspection pose whenever a new movie is picked up
  useEffect(() => {
    enterProgressRef.current = 0;
    currentYawRef.current = -0.26;
    targetYawRef.current = 0;
    currentPitchRef.current = 0.08;
    targetPitchRef.current = 0;
    velYawRef.current = 0;
    velPitchRef.current = 0;
    currentZoomRef.current = 1.0;
    targetZoomRef.current = 1.0;
  }, [movie.id]);

  // Handle "Flip Front / Back" button trigger
  useEffect(() => {
    if (flipCounter !== prevFlipCounterRef.current) {
      prevFlipCounterRef.current = flipCounter;
      const halfTurns = Math.round(targetYawRef.current / Math.PI);
      targetYawRef.current = (halfTurns + 1) * Math.PI;
    }
  }, [flipCounter]);

  // Mouse & touch drag (single-finger rotate + 2-finger pinch zoom), wheel zoom, double-click flip, Escape close
  useEffect(() => {
    const dom = gl.domElement;
    const activePointers = pointersRef.current;

    const getPinchDistance = (): number | null => {
      if (activePointers.size < 2) return null;
      const pts = Array.from(activePointers.values());
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch" && e.button !== 0) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 1) {
        isDraggingRef.current = true;
        dragDistanceRef.current = 0;
        velYawRef.current = 0;
        velPitchRef.current = 0;
        lastPointerRef.current = { x: e.clientX, y: e.clientY };
        lastPinchDistRef.current = null;
      } else if (activePointers.size === 2) {
        isDraggingRef.current = false;
        dragDistanceRef.current = 12; // Never treat 2-finger pinch as backdrop click
        velYawRef.current = 0;
        velPitchRef.current = 0;
        lastPinchDistRef.current = getPinchDistance();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (activePointers.size >= 2) {
        const dist = getPinchDistance();
        if (dist !== null && lastPinchDistRef.current !== null) {
          const deltaDist = dist - lastPinchDistRef.current;
          targetZoomRef.current = Math.max(
            0.75,
            Math.min(1.55, targetZoomRef.current + deltaDist * 0.0045)
          );
        }
        lastPinchDistRef.current = dist;
        return;
      }

      if (!isDraggingRef.current) return;
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };

      dragDistanceRef.current += Math.hypot(dx, dy);

      if (
        e.pointerType === "touch" &&
        touchCapturedIdRef.current !== e.pointerId &&
        dragDistanceRef.current > 4
      ) {
        touchCapturedIdRef.current = e.pointerId;
        try {
          dom.setPointerCapture(e.pointerId);
        } catch {}
      }

      const dYaw = dx * (e.pointerType === "touch" ? 0.013 : 0.011);
      const dPitch = dy * (e.pointerType === "touch" ? 0.0105 : 0.009);
      targetYawRef.current += dYaw;
      targetPitchRef.current = Math.max(
        -1.2,
        Math.min(1.2, targetPitchRef.current + dPitch)
      );
      velYawRef.current = dYaw * 18;
      velPitchRef.current = dPitch * 18;
    };

    const onPointerUp = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (touchCapturedIdRef.current === e.pointerId) {
        try {
          dom.releasePointerCapture(e.pointerId);
        } catch {}
        touchCapturedIdRef.current = null;
      }
      if (activePointers.size === 1) {
        const [remaining] = Array.from(activePointers.values());
        lastPointerRef.current = { x: remaining.x, y: remaining.y };
        lastPinchDistRef.current = null;
        isDraggingRef.current = true;
      } else if (activePointers.size === 0) {
        isDraggingRef.current = false;
        lastPinchDistRef.current = null;
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetZoomRef.current = Math.max(
        0.75,
        Math.min(1.55, targetZoomRef.current - e.deltaY * 0.0008)
      );
    };

    const onDblClick = () => {
      const halfTurns = Math.round(targetYawRef.current / Math.PI);
      targetYawRef.current = (halfTurns + 1) * Math.PI;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        putBackMovie();
      }
    };

    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    dom.addEventListener("wheel", onWheel, { passive: false });
    dom.addEventListener("dblclick", onDblClick);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      activePointers.clear();
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      dom.removeEventListener("wheel", onWheel);
      dom.removeEventListener("dblclick", onDblClick);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [gl.domElement, putBackMovie]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);

    // Smooth ~300ms entrance lerp
    enterProgressRef.current = Math.min(
      1,
      enterProgressRef.current + delta / 0.3
    );
    const t = enterProgressRef.current;
    const eased = 1 - Math.pow(1 - t, 3);

    // Light rotational inertia after releasing mouse drag
    if (!isDraggingRef.current) {
      targetYawRef.current += velYawRef.current * delta;
      targetPitchRef.current = Math.max(
        -1.2,
        Math.min(1.2, targetPitchRef.current + velPitchRef.current * delta)
      );
      const friction = Math.exp(-7 * delta);
      velYawRef.current *= friction;
      velPitchRef.current *= friction;
    }

    const damp = 1 - Math.exp(-14 * delta);
    currentYawRef.current += (targetYawRef.current - currentYawRef.current) * damp;
    currentPitchRef.current +=
      (targetPitchRef.current - currentPitchRef.current) * damp;
    currentZoomRef.current +=
      (targetZoomRef.current - currentZoomRef.current) * damp;

    if (anchorRef.current) {
      forwardVec.current.set(0, 0, -1).applyQuaternion(camera.quaternion);
      rightVec.current.set(1, 0, 0).applyQuaternion(camera.quaternion);
      upVec.current.set(0, 1, 0).applyQuaternion(camera.quaternion);

      const baseDist = 0.5 / currentZoomRef.current;
      const dist = THREE.MathUtils.lerp(0.95, baseDist, eased);
      const slideX = (1 - eased) * 0.22;
      const slideY = (1 - eased) * -0.18;

      anchorRef.current.position
        .copy(camera.position)
        .addScaledVector(forwardVec.current, dist)
        .addScaledVector(rightVec.current, slideX)
        .addScaledVector(upVec.current, slideY);
      anchorRef.current.quaternion.copy(camera.quaternion);
    }

    if (spinRef.current) {
      spinRef.current.rotation.set(
        currentPitchRef.current,
        currentYawRef.current,
        0,
        "YXZ"
      );
    }

    if (backdropMatRef.current) {
      backdropMatRef.current.opacity = 0.52 * eased;
    }
  });

  const handleBackdropClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (dragDistanceRef.current < 6) {
      putBackMovie();
    }
  };

  return (
    <group ref={anchorRef}>
      {/* Dedicated studio lighting so front, spine & back are crisp from any aisle */}
      <pointLight position={[0.45, 0.55, 0.65]} intensity={1.9} color="#fff7ed" />
      <pointLight position={[-0.55, -0.25, 0.45]} intensity={1.1} color="#bae6fd" />

      {/* Lightly dimmed background vignette behind the held case */}
      <mesh position={[0, 0, -0.55]} onClick={handleBackdropClick}>
        <planeGeometry args={[4.5, 4.5]} />
        <meshBasicMaterial
          ref={backdropMatRef}
          color="#070812"
          transparent
          opacity={0.52}
          depthWrite={false}
        />
      </mesh>

      {/* Tactile 3D 2:3 VHS/DVD Case */}
      <group
        ref={spinRef}
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        {/* Main dark charcoal plastic shell */}
        <mesh>
          <boxGeometry args={[0.24, 0.36, 0.044]} />
          <meshStandardMaterial color="#17171c" roughness={0.5} metalness={0.08} />
        </mesh>

        {/* Subtle plastic rim / edge lip */}
        <mesh position={[0.1205, 0, 0]}>
          <boxGeometry args={[0.002, 0.354, 0.036]} />
          <meshStandardMaterial color="#27272f" roughness={0.62} />
        </mesh>

        {/* Front Cover (high-res real movie poster) */}
        <mesh position={[0, 0, 0.0235]}>
          <planeGeometry args={[0.232, 0.348]} />
          <meshStandardMaterial
            ref={frontMatRef}
            color="#ffffff"
            map={frontTexture}
            emissive="#ffffff"
            emissiveMap={frontTexture}
            emissiveIntensity={0.14}
            roughness={0.34}
            metalness={0.04}
          />
        </mesh>

        {/* Back Cover (high-DPI 1024x1536 retro VHS back cover, non-mirrored) */}
        <mesh position={[0, 0, -0.0235]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.232, 0.348]} />
          <meshStandardMaterial
            color="#ffffff"
            map={backTexture}
            emissive="#ffffff"
            emissiveMap={backTexture}
            emissiveIntensity={0.16}
            roughness={0.42}
            metalness={0.03}
          />
        </mesh>

        {/* Left Spine Edge */}
        <mesh position={[-0.1215, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[0.042, 0.348]} />
          <meshStandardMaterial
            color="#ffffff"
            map={spineTexture}
            emissive="#ffffff"
            emissiveMap={spineTexture}
            emissiveIntensity={0.14}
            roughness={0.42}
          />
        </mesh>
      </group>
    </group>
  );
}
