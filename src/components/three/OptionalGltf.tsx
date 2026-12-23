"use client";

import { Component, Suspense, useEffect, useState, type ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import { checkOptionalModel, type OptionalModelName } from "@/lib/modelLoader";

class GltfErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: ReactNode; children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function LoadedGltfMesh({
  url,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}: {
  url: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}) {
  const gltf = useGLTF(url);
  return (
    <primitive
      object={gltf.scene.clone()}
      position={position}
      rotation={rotation}
      scale={scale}
    />
  );
}

interface OptionalModelProps {
  modelName: OptionalModelName;
  fallback: ReactNode;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}

export function OptionalGltf({
  modelName,
  fallback,
  position,
  rotation,
  scale,
}: OptionalModelProps) {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    checkOptionalModel(modelName).then((exists) => {
      if (active && exists) {
        setAvailable(true);
      }
    });
    return () => {
      active = false;
    };
  }, [modelName]);

  if (!available) {
    return <>{fallback}</>;
  }

  return (
    <GltfErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <LoadedGltfMesh
          url={`/models/${modelName}`}
          position={position}
          rotation={rotation}
          scale={scale}
        />
      </Suspense>
    </GltfErrorBoundary>
  );
}
