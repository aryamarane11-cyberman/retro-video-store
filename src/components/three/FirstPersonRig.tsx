"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { resolveHorizontalCollision, type AABB } from "@/lib/collision";
import { useDeviceCapabilities } from "@/lib/deviceProfile";
import { touchInputBridge } from "@/lib/touchInput";
import { useVideoStore } from "@/store/useVideoStore";

interface FirstPersonRigProps {
  initialPosition: [number, number, number];
  initialYaw: number;
  colliders: AABB[];
  bounds: AABB;
  eyeHeight?: number;
  getGroundHeight?: (x: number, z: number) => number;
  dynamicDoorColliderRef?: React.MutableRefObject<AABB | null>;
  onFramePosition?: (pos: THREE.Vector3) => void;
}

export function FirstPersonRig({
  initialPosition,
  initialYaw,
  colliders,
  bounds,
  eyeHeight = 1.64,
  getGroundHeight,
  dynamicDoorColliderRef,
  onFramePosition,
}: FirstPersonRigProps) {
  const { camera, gl } = useThree();
  const { isTouchPrimary } = useDeviceCapabilities();
  const hasEntered = useVideoStore((s) => s.hasEntered);
  const isPointerLockWanted = useVideoStore((s) => s.isPointerLockWanted);
  const setPointerLockWanted = useVideoStore((s) => s.setPointerLockWanted);
  const heldMovie = useVideoStore((s) => s.heldMovie);
  const selectedList = useVideoStore((s) => s.selectedList);
  const isSearchOpen = useVideoStore((s) => s.isSearchOpen);

  const isPaused =
    !hasEntered || Boolean(heldMovie) || Boolean(selectedList) || isSearchOpen;
  const reportedMovedRef = useRef(false);

  const keysRef = useRef<Set<string>>(new Set());
  const hasInitializedRef = useRef(false);
  const yawRef = useRef(initialYaw);
  const pitchRef = useRef(-0.02);
  const posRef = useRef(
    new THREE.Vector3(initialPosition[0], initialPosition[1], initialPosition[2])
  );
  const velRef = useRef(new THREE.Vector2(0, 0));

  const collidersRef = useRef(colliders);
  const boundsRef = useRef(bounds);
  const eyeHeightRef = useRef(eyeHeight);
  const getGroundHeightRef = useRef(getGroundHeight);
  const onFramePosRef = useRef(onFramePosition);

  const isDraggingRef = useRef(false);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const activeTouchIdRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchCapturedRef = useRef(false);
  const isTouchPrimaryRef = useRef(isTouchPrimary);
  const forwardVec = useRef(new THREE.Vector3());
  const rightVec = useRef(new THREE.Vector3());
  const eulerRef = useRef(new THREE.Euler(0, 0, 0, "YXZ"));

  useEffect(() => {
    collidersRef.current = colliders;
    boundsRef.current = bounds;
    eyeHeightRef.current = eyeHeight;
    getGroundHeightRef.current = getGroundHeight;
    onFramePosRef.current = onFramePosition;
    isTouchPrimaryRef.current = isTouchPrimary;
  }, [bounds, colliders, eyeHeight, getGroundHeight, isTouchPrimary, onFramePosition]);

  // Initialize player spawn strictly once on mount
  useEffect(() => {
    if (hasInitializedRef.current) return;
    hasInitializedRef.current = true;
    const groundY = getGroundHeightRef.current
      ? getGroundHeightRef.current(initialPosition[0], initialPosition[2])
      : 0;
    posRef.current.set(
      initialPosition[0],
      groundY + eyeHeight,
      initialPosition[2]
    );
    yawRef.current = initialYaw;
    pitchRef.current = 0.02;
    camera.position.copy(posRef.current);
    eulerRef.current.set(pitchRef.current, yawRef.current, 0, "YXZ");
    camera.quaternion.setFromEuler(eulerRef.current);
  }, [camera, eyeHeight, initialPosition, initialYaw]);

  // Sync optional Pointer Lock state with browser (disabled on touch-primary devices)
  useEffect(() => {
    const dom = gl.domElement;
    if (isTouchPrimary) {
      if (document.pointerLockElement === dom) {
        document.exitPointerLock();
      }
      if (isPointerLockWanted) {
        setPointerLockWanted(false);
      }
      return;
    }
    if (isPointerLockWanted && !isPaused) {
      if (document.pointerLockElement !== dom) {
        try {
          const maybePromise = dom.requestPointerLock() as unknown as
            | Promise<void>
            | undefined;
          if (maybePromise && typeof maybePromise.catch === "function") {
            maybePromise.catch(() => setPointerLockWanted(false));
          }
        } catch {
          setPointerLockWanted(false);
        }
      }
    } else if (!isPointerLockWanted && document.pointerLockElement === dom) {
      document.exitPointerLock();
    }
  }, [gl.domElement, isPaused, isPointerLockWanted, isTouchPrimary, setPointerLockWanted]);

  useEffect(() => {
    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === gl.domElement;
      if (!locked && useVideoStore.getState().isPointerLockWanted) {
        setPointerLockWanted(false);
      }
    };
    document.addEventListener("pointerlockchange", onPointerLockChange);
    return () => {
      document.removeEventListener("pointerlockchange", onPointerLockChange);
    };
  }, [gl.domElement, setPointerLockWanted]);

  useEffect(() => {
    if (isPaused) {
      isDraggingRef.current = false;
      activeTouchIdRef.current = null;
      touchCapturedRef.current = false;
      touchInputBridge.reset();
      keysRef.current.clear();
    }
  }, [isPaused]);

  // Keyboard & mouse-drag look listeners
  useEffect(() => {
    const dom = gl.domElement;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      keysRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onBlur = () => {
      keysRef.current.clear();
      isDraggingRef.current = false;
      activeTouchIdRef.current = null;
      touchCapturedRef.current = false;
      touchInputBridge.reset();
    };

    const onPointerDown = (e: PointerEvent) => {
      const st = useVideoStore.getState();
      if (!st.hasEntered || st.heldMovie || st.selectedList || st.isSearchOpen) {
        return;
      }
      if (e.pointerType === "touch") {
        if (activeTouchIdRef.current !== null) return;
        activeTouchIdRef.current = e.pointerId;
        touchStartRef.current = { x: e.clientX, y: e.clientY };
        lastPointerRef.current = { x: e.clientX, y: e.clientY };
        touchCapturedRef.current = false;
        return;
      }
      if (e.button !== 0) return;
      isDraggingRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        if (activeTouchIdRef.current === e.pointerId) {
          if (touchCapturedRef.current) {
            try {
              dom.releasePointerCapture(e.pointerId);
            } catch {}
          }
          activeTouchIdRef.current = null;
          touchCapturedRef.current = false;
        }
        return;
      }
      isDraggingRef.current = false;
    };

    const onPointerMove = (e: PointerEvent) => {
      const st = useVideoStore.getState();
      if (!st.hasEntered || st.heldMovie || st.selectedList || st.isSearchOpen) {
        return;
      }

      if (e.pointerType === "touch") {
        if (activeTouchIdRef.current !== e.pointerId) return;
        const dx = e.clientX - lastPointerRef.current.x;
        const dy = e.clientY - lastPointerRef.current.y;
        const totalMove = Math.hypot(
          e.clientX - touchStartRef.current.x,
          e.clientY - touchStartRef.current.y
        );

        // Capture only once finger moves > 6px so clean taps fire Three.js onClick
        if (!touchCapturedRef.current && totalMove > 6) {
          touchCapturedRef.current = true;
          try {
            dom.setPointerCapture(e.pointerId);
          } catch {}
        }

        lastPointerRef.current = { x: e.clientX, y: e.clientY };
        if (touchCapturedRef.current) {
          yawRef.current -= dx * 0.0052;
          pitchRef.current = Math.max(
            -1.15,
            Math.min(1.15, pitchRef.current - dy * 0.0042)
          );
        }
        return;
      }

      if (document.pointerLockElement === dom) {
        yawRef.current -= e.movementX * 0.0022;
        pitchRef.current = Math.max(
          -1.15,
          Math.min(1.15, pitchRef.current - e.movementY * 0.002)
        );
        return;
      }

      if (!isDraggingRef.current) return;
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };

      yawRef.current -= dx * 0.0038;
      pitchRef.current = Math.max(
        -1.15,
        Math.min(1.15, pitchRef.current - dy * 0.0034)
      );
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("pointermove", onPointerMove);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, [gl.domElement]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);

    if (document.pointerLockElement === gl.domElement) {
      state.pointer.set(0, 0);
    }

    eulerRef.current.set(pitchRef.current, yawRef.current, 0, "YXZ");
    camera.quaternion.setFromEuler(eulerRef.current);

    if (isPaused) {
      velRef.current.set(0, 0);
      camera.position.copy(posRef.current);
      return;
    }

    const keys = keysRef.current;
    let moveForward = 0;
    let moveRight = 0;

    if (keys.has("KeyW") || keys.has("ArrowUp")) moveForward += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) moveForward -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) moveRight += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) moveRight -= 1;

    moveForward += touchInputBridge.moveY;
    moveRight += touchInputBridge.moveX;

    forwardVec.current.set(-Math.sin(yawRef.current), 0, -Math.cos(yawRef.current));
    rightVec.current.set(Math.cos(yawRef.current), 0, -Math.sin(yawRef.current));

    let desiredX =
      forwardVec.current.x * moveForward + rightVec.current.x * moveRight;
    let desiredZ =
      forwardVec.current.z * moveForward + rightVec.current.z * moveRight;

    const inputMag = Math.min(1, Math.hypot(moveForward, moveRight));
    const len = Math.hypot(desiredX, desiredZ);
    const isSprinting =
      keys.has("ShiftLeft") || keys.has("ShiftRight") || touchInputBridge.sprint;
    const speed = isSprinting ? 6.0 : 4.3;
    if (len > 0.001) {
      desiredX = (desiredX / len) * speed * inputMag;
      desiredZ = (desiredZ / len) * speed * inputMag;
      if (!reportedMovedRef.current && inputMag > 0.1) {
        reportedMovedRef.current = true;
        useVideoStore.getState().setHasPlayerMoved();
      }
    }

    const blend = 1 - Math.exp(-14 * delta);
    velRef.current.x += (desiredX - velRef.current.x) * blend;
    velRef.current.y += (desiredZ - velRef.current.y) * blend;

    const prevX = posRef.current.x;
    const prevZ = posRef.current.z;
    const nextX = prevX + velRef.current.x * delta;
    const nextZ = prevZ + velRef.current.y * delta;

    let hitBox = null as AABB | null;
    const resolved = resolveHorizontalCollision(
      nextX,
      nextZ,
      0.32,
      collidersRef.current,
      boundsRef.current,
      prevX,
      prevZ,
      dynamicDoorColliderRef?.current ?? null,
      (box) => {
        hitBox = box;
      }
    );

    const targetGroundY = getGroundHeightRef.current
      ? getGroundHeightRef.current(resolved.x, resolved.z)
      : 0;
    const targetEyeY = targetGroundY + eyeHeightRef.current;
    const yBlend = 1 - Math.exp(-16 * delta);
    const nextEyeY =
      posRef.current.y + (targetEyeY - posRef.current.y) * yBlend;

    posRef.current.set(resolved.x, nextEyeY, resolved.z);
    camera.position.copy(posRef.current);

    if (typeof window !== "undefined") {
      const dbg = ((window as unknown as { __VSW_DEBUG__?: Record<string, unknown> })
        .__VSW_DEBUG__ ??= {});
      dbg.playerPos = {
        x: Number(resolved.x.toFixed(3)),
        y: Number(nextEyeY.toFixed(3)),
        z: Number(resolved.z.toFixed(3)),
      };
      dbg.yaw = Number(yawRef.current.toFixed(3));
      dbg.blockedBy = hitBox ? hitBox.label ?? hitBox : null;
      if (hitBox) {
        dbg.lastBlockedBy = hitBox;
      }
    }

    onFramePosRef.current?.(posRef.current);
  });

  return null;
}
