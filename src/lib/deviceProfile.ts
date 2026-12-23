"use client";

import { useEffect, useState } from "react";

export interface DeviceCapabilities {
  isTouchPrimary: boolean;
  isMobilePerf: boolean;
  isPortraitPhone: boolean;
  viewportWidth: number;
  viewportHeight: number;
}

const DESKTOP_DEFAULTS: DeviceCapabilities = {
  isTouchPrimary: false,
  isMobilePerf: false,
  isPortraitPhone: false,
  viewportWidth: 1440,
  viewportHeight: 900,
};

export function getDeviceCapabilities(): DeviceCapabilities {
  if (typeof window === "undefined") {
    return DESKTOP_DEFAULTS;
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const coarsePointer =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  const hasTouch =
    typeof navigator !== "undefined" && navigator.maxTouchPoints > 0;

  // Treat coarse-pointer devices (or narrow <=1024 touch screens) as touch-primary
  // so laptops with touchscreens + fine mouse keep desktop Pointer Lock intact.
  const isTouchPrimary = coarsePointer || (hasTouch && vw <= 1024);
  const isMobilePerf = isTouchPrimary || vw <= 920;
  const isPortraitPhone = isTouchPrimary && vh > vw && vw < 640;

  return {
    isTouchPrimary,
    isMobilePerf,
    isPortraitPhone,
    viewportWidth: vw,
    viewportHeight: vh,
  };
}

export function useDeviceCapabilities(): DeviceCapabilities {
  const [caps, setCaps] = useState<DeviceCapabilities>(() =>
    getDeviceCapabilities()
  );

  useEffect(() => {
    const update = () => {
      const next = getDeviceCapabilities();
      setCaps((prev) =>
        prev.isTouchPrimary === next.isTouchPrimary &&
        prev.isMobilePerf === next.isMobilePerf &&
        prev.isPortraitPhone === next.isPortraitPhone &&
        prev.viewportWidth === next.viewportWidth &&
        prev.viewportHeight === next.viewportHeight
          ? prev
          : next
      );
    };

    update();
    const mq =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(pointer: coarse)")
        : null;

    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    mq?.addEventListener?.("change", update);

    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      mq?.removeEventListener?.("change", update);
    };
  }, []);

  return caps;
}
