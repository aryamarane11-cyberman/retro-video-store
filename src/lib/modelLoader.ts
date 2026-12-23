"use client";

export type OptionalModelName = "taxi.glb" | "parking.glb" | "building.glb";

const modelAvailabilityCache = new Map<OptionalModelName, Promise<boolean>>();

/**
 * Safely checks whether an optional `.glb` override exists in `public/models/`
 * using a cached HEAD request against `/api/models`, avoiding 404 console errors
 * when optional models are absent.
 */
export function checkOptionalModel(name: OptionalModelName): Promise<boolean> {
  const existing = modelAvailabilityCache.get(name);
  if (existing) {
    return existing;
  }

  const checkPromise = (async () => {
    try {
      const response = await fetch(
        `/api/models?file=${encodeURIComponent(name)}`,
        {
          method: "HEAD",
          cache: "force-cache",
        }
      );
      if (!response.ok) {
        return false;
      }
      return response.headers.get("X-Model-Available") === "true";
    } catch {
      return false;
    }
  })();

  modelAvailabilityCache.set(name, checkPromise);
  return checkPromise;
}
