"use client";

import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { Text, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import type { AABB } from "@/lib/collision";
import { checkOptionalModel } from "@/lib/modelLoader";
import { getRadialShadowTexture } from "@/lib/proceduralTextures";
import {
  DEFAULT_EAST_TAXI_COLLIDER,
  EAST_TAXI_STALL_POSITION,
  EAST_TAXI_STALL_YAW,
} from "@/lib/siteLayout";

export const TAXI_STALL_POSITION = EAST_TAXI_STALL_POSITION;
export const TAXI_STALL_ROTATION_Y = EAST_TAXI_STALL_YAW;
export const DEFAULT_TAXI_COLLIDER = DEFAULT_EAST_TAXI_COLLIDER;

export function ProceduralYellowTaxi() {
  return (
    <group position={TAXI_STALL_POSITION} rotation={[0, TAXI_STALL_ROTATION_Y, 0]}>
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.92, 0.56, 4.15]} />
        <meshStandardMaterial color="#f5b800" roughness={0.38} metalness={0.25} />
      </mesh>
      <mesh position={[0, 1.02, 0.08]} castShadow>
        <boxGeometry args={[1.66, 0.58, 2.02]} />
        <meshStandardMaterial color="#f5b800" roughness={0.38} metalness={0.22} />
      </mesh>
      <group position={[0, 1.4, 0.06]}>
        <mesh>
          <boxGeometry args={[0.68, 0.18, 0.28]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive="#facc15"
            emissiveIntensity={1.6}
          />
        </mesh>
        <Text
          position={[0, 0, 0.15]}
          fontSize={0.11}
          color="#111827"
          anchorX="center"
          anchorY="middle"
        >
          TAXI
        </Text>
      </group>
      {[
        [-0.94, 0.3, -1.32],
        [0.94, 0.3, -1.32],
        [-0.94, 0.3, 1.32],
        [0.94, 0.3, 1.32],
      ].map(([wx, wy, wz], i) => (
        <mesh key={i} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.3, 0.3, 0.22, 16]} />
          <meshStandardMaterial color="#18181b" roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
}

function LoadedTaxiGlb({
  onColliderReady,
}: {
  onColliderReady: (collider: AABB) => void;
}) {
  const gltf = useGLTF("/models/taxi.glb");
  const contactShadowTex = useMemo(() => getRadialShadowTexture(), []);

  const prepared = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const clonedMaterials: THREE.Material[] = [];

    clone.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = true;
      obj.receiveShadow = true;

      const tuneMaterial = (srcMat: THREE.Material): THREE.Material => {
        const mat = srcMat.clone();
        clonedMaterials.push(mat);

        if (mat instanceof THREE.MeshStandardMaterial) {
          const name = mat.name.toLowerCase();
          if (name === "glass" || name === "glasssign") {
            mat.envMapIntensity = 1.55;
            mat.roughness = Math.min(mat.roughness, 0.16);
          } else if (name === "body" || name === "parts" || name === "gascap") {
            mat.envMapIntensity = 1.4;
          } else if (name === "headlight") {
            mat.emissive = new THREE.Color("#fff3c4");
            mat.emissiveIntensity = 1.9;
            mat.envMapIntensity = 1.3;
          } else if (name === "tailight" || name === "taillight") {
            mat.emissive = new THREE.Color("#ef4444");
            mat.emissiveIntensity = 1.6;
            mat.envMapIntensity = 1.2;
          } else if (name === "taxisign") {
            mat.emissive = new THREE.Color("#fde047");
            mat.emissiveIntensity = 0.45;
            mat.envMapIntensity = 1.1;
          } else {
            // Matte tires, undercarriage, interior
            mat.envMapIntensity = 0.78;
          }
          mat.needsUpdate = true;
        }
        return mat;
      };

      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map(tuneMaterial);
      } else if (obj.material) {
        obj.material = tuneMaterial(obj.material);
      }
    });

    clone.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(clone);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);

    const longestHorizontal = Math.max(rawSize.x, rawSize.z, 0.001);
    const uniformScale = 4.4 / longestHorizontal;
    clone.scale.setScalar(uniformScale);
    clone.updateMatrixWorld(true);

    // Detect nose (headlight vs taillight) axis in GLB local space so front bumper strictly faces -Z
    const headSum = new THREE.Vector3();
    let headCount = 0;
    const tailSum = new THREE.Vector3();
    let tailCount = 0;
    const tmpBox = new THREE.Box3();
    const tmpPt = new THREE.Vector3();

    clone.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const hasHead = mats.some((m) => m?.name?.toLowerCase().includes("headlight"));
      const hasTail = mats.some((m) => {
        const n = m?.name?.toLowerCase() ?? "";
        return n.includes("tailight") || n.includes("taillight");
      });
      if (!hasHead && !hasTail) return;
      tmpBox.setFromObject(obj);
      tmpBox.getCenter(tmpPt);
      if (hasHead) {
        headSum.add(tmpPt);
        headCount++;
      }
      if (hasTail) {
        tailSum.add(tmpPt);
        tailCount++;
      }
    });

    const carPivot = new THREE.Group();
    carPivot.add(clone);

    if (headCount > 0 && tailCount > 0) {
      headSum.divideScalar(headCount);
      tailSum.divideScalar(tailCount);
      const fwd = headSum.sub(tailSum);
      fwd.y = 0;
      if (fwd.lengthSq() > 0.01) {
        const currentYawFromPlusZ = Math.atan2(fwd.x, fwd.z);
        // Rotate clone around Y so fwd vector aligns strictly with local -Z (atan2(0, -1) = PI)
        clone.rotation.y = Math.PI - currentYawFromPlusZ;
      }
    } else if (rawSize.x > rawSize.z) {
      // Fallback if asset is oriented along X instead of Z
      clone.rotation.y = Math.PI / 2;
    }

    carPivot.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(carPivot);
    const scaledCenter = new THREE.Vector3();
    const scaledSize = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);
    scaledBox.getSize(scaledSize);

    // Seat tires exactly at y = 0 and center horizontally on local (0, 0)
    carPivot.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);
    carPivot.updateMatrixWorld(true);

    const localHalfX = scaledSize.x / 2;
    const localHalfZ = scaledSize.z / 2;

    // Compute world-space AABB after stall position & rotationY
    const rootWrapper = new THREE.Group();
    rootWrapper.position.set(...TAXI_STALL_POSITION);
    rootWrapper.rotation.set(0, TAXI_STALL_ROTATION_Y, 0);
    rootWrapper.add(carPivot);
    rootWrapper.updateMatrixWorld(true);
    const worldBox = new THREE.Box3().setFromObject(rootWrapper);
    rootWrapper.remove(carPivot);

    const padding = 0.15;
    const worldCollider: AABB = {
      label: "yellow-taxi",
      minX: worldBox.min.x - padding,
      maxX: worldBox.max.x + padding,
      minZ: worldBox.min.z - padding,
      maxZ: worldBox.max.z + padding,
    };

    return {
      carPivot,
      clonedMaterials,
      scaledSize,
      localHalfX,
      localHalfZ,
      worldCollider,
    };
  }, [gltf.scene]);

  useEffect(() => {
    onColliderReady(prepared.worldCollider);
  }, [onColliderReady, prepared.worldCollider]);

  useEffect(() => {
    return () => {
      for (const mat of prepared.clonedMaterials) {
        mat.dispose();
      }
    };
  }, [prepared.clonedMaterials]);

  const frontZ = -prepared.localHalfZ;
  const rearZ = prepared.localHalfZ;

  return (
    <group position={TAXI_STALL_POSITION} rotation={[0, TAXI_STALL_ROTATION_Y, 0]}>
      <primitive object={prepared.carPivot} />

      {/* Subtle dark radial contact-shadow decal under chassis */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.005, 0]}
        renderOrder={1}
      >
        <planeGeometry
          args={[prepared.scaledSize.x * 1.16, prepared.scaledSize.z * 1.06]}
        />
        <meshBasicMaterial
          map={contactShadowTex}
          transparent
          opacity={0.76}
          depthWrite={false}
        />
      </mesh>

      {/* 4 darker tire-contact shadow decals seated under the wheel wells */}
      {[
        [-prepared.localHalfX * 0.74, -prepared.localHalfZ * 0.6],
        [prepared.localHalfX * 0.74, -prepared.localHalfZ * 0.6],
        [-prepared.localHalfX * 0.74, prepared.localHalfZ * 0.58],
        [prepared.localHalfX * 0.74, prepared.localHalfZ * 0.58],
      ].map(([wx, wz], idx) => (
        <mesh
          key={idx}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[wx, 0.0055, wz]}
          renderOrder={2}
        >
          <planeGeometry args={[0.56, 0.88]} />
          <meshBasicMaterial
            map={contactShadowTex}
            transparent
            opacity={0.85}
            depthWrite={false}
          />
        </mesh>
      ))}

      {/* Subtle parked-car headlight & taillight glow positioned from scaled Box3 bounds */}
      <pointLight
        position={[0, 0.65, frontZ - 0.55]}
        color="#ffefc2"
        intensity={2.4}
        distance={6.5}
        decay={2}
      />
      <pointLight
        position={[0, 0.68, rearZ + 0.35]}
        color="#ef4444"
        intensity={1.1}
        distance={3.2}
        decay={2}
      />
    </group>
  );
}

export function TaxiModel({
  onColliderReady,
  fallback = <ProceduralYellowTaxi />,
}: {
  onColliderReady: (collider: AABB) => void;
  fallback?: ReactNode;
}) {
  const [hasTaxiGlb, setHasTaxiGlb] = useState(false);

  useEffect(() => {
    let active = true;
    checkOptionalModel("taxi.glb").then((exists) => {
      if (active && exists) {
        setHasTaxiGlb(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (!hasTaxiGlb) {
    return <>{fallback}</>;
  }

  return (
    <Suspense fallback={fallback}>
      <LoadedTaxiGlb onColliderReady={onColliderReady} />
    </Suspense>
  );
}
