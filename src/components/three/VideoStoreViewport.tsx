"use client";

import dynamic from "next/dynamic";

const VideoStoreCanvas = dynamic(
  () =>
    import("@/components/three/VideoStoreCanvas").then(
      (mod) => mod.VideoStoreCanvas
    ),
  {
    ssr: false,
    loading: () => (
      <div className="fixed inset-0 flex items-center justify-center bg-[#0b0d17] font-mono text-sm text-amber-300">
        Warming up 3D projection booth...
      </div>
    ),
  }
);

export function VideoStoreViewport() {
  return <VideoStoreCanvas />;
}
