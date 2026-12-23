"use client";

import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { VideoStoreWorld } from "@/components/three/VideoStoreWorld";
import { useDeviceCapabilities } from "@/lib/deviceProfile";

export function VideoStoreCanvas() {
  const { isMobilePerf } = useDeviceCapabilities();

  return (
    <div
      className="fixed inset-0 z-0 h-dvh w-full touch-none select-none [&_canvas]:touch-none"
      style={{ touchAction: "none" }}
    >
      <Canvas
        dpr={isMobilePerf ? 1 : [1, 1.5]}
        shadows
        camera={{ fov: 62, near: 0.18, far: 650 }}
        onCreated={({ gl }) => {
          gl.shadowMap.enabled = true;
          gl.shadowMap.type = THREE.PCFShadowMap;
          gl.domElement.style.touchAction = "none";
        }}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.0,
        }}
      >
        <VideoStoreWorld />
      </Canvas>
    </div>
  );
}
