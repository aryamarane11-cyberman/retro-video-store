"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCw, Smartphone, X } from "lucide-react";
import { useDeviceCapabilities } from "@/lib/deviceProfile";
import { touchInputBridge } from "@/lib/touchInput";
import { useVideoStore } from "@/store/useVideoStore";

const JOYSTICK_MAX_RADIUS = 40;

function VirtualJoystick() {
  const [joystickActive, setJoystickActive] = useState(false);
  const baseRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  const updateJoystickFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist > JOYSTICK_MAX_RADIUS) {
      const scale = JOYSTICK_MAX_RADIUS / dist;
      dx *= scale;
      dy *= scale;
    }

    const normX = dx / JOYSTICK_MAX_RADIUS;
    const normY = -dy / JOYSTICK_MAX_RADIUS; // Pushing up = forward (+1)
    const mag = Math.min(1, dist / JOYSTICK_MAX_RADIUS);

    touchInputBridge.moveX = Math.abs(normX) < 0.08 ? 0 : normX;
    touchInputBridge.moveY = Math.abs(normY) < 0.08 ? 0 : normY;
    touchInputBridge.sprint = mag > 0.88;
    if (thumbRef.current) {
      thumbRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    }
  };

  const resetJoystick = () => {
    activePointerIdRef.current = null;
    touchInputBridge.reset();
    setJoystickActive(false);
    if (thumbRef.current) {
      thumbRef.current.style.transform = "translate3d(0px, 0px, 0)";
    }
  };

  return (
    <div
      ref={baseRef}
      role="application"
      aria-label="Movement joystick"
      onPointerDown={(e) => {
        e.stopPropagation();
        e.preventDefault();
        if (activePointerIdRef.current !== null) return;
        activePointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        setJoystickActive(true);
        updateJoystickFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (activePointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        e.preventDefault();
        updateJoystickFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (activePointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {}
        resetJoystick();
      }}
      onPointerCancel={(e) => {
        if (activePointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        resetJoystick();
      }}
      onLostPointerCapture={() => {
        resetJoystick();
      }}
      style={{
        touchAction: "none",
        bottom: "max(1.25rem, calc(env(safe-area-inset-bottom) + 0.75rem))",
        left: "max(1rem, calc(env(safe-area-inset-left) + 0.75rem))",
      }}
      className={`pointer-events-auto fixed flex h-[116px] w-[116px] items-center justify-center rounded-full border backdrop-blur-md transition-colors ${
        joystickActive
          ? "border-[var(--accent)] bg-[var(--surface-elevated)] shadow-[0_0_24px_rgba(217,139,78,0.28)]"
          : "border-[var(--surface-border)] bg-[var(--surface-panel)] shadow-lg"
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-white/15"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2 font-mono text-[9px] uppercase tracking-widest text-[var(--text-muted)]"
      >
        Move
      </span>

      <div
        ref={thumbRef}
        aria-hidden="true"
        style={{
          transform: "translate3d(0px, 0px, 0)",
        }}
        className={`pointer-events-none h-12 w-12 rounded-full border shadow-md transition-colors ${
          joystickActive
            ? "border-[#f7c59b] bg-[var(--accent)]"
            : "border-[var(--accent)]/60 bg-[var(--surface-elevated)]"
        }`}
      />
    </div>
  );
}

export function TouchControlsOverlay() {
  const { isTouchPrimary, isPortraitPhone } = useDeviceCapabilities();
  const heldMovie = useVideoStore((s) => s.heldMovie);
  const selectedList = useVideoStore((s) => s.selectedList);
  const isSearchOpen = useVideoStore((s) => s.isSearchOpen);
  const hoveredMovieId = useVideoStore((s) => s.hoveredMovieId);
  const isHoveringInteractable = useVideoStore((s) => s.isHoveringInteractable);

  const isOverlayOpen =
    Boolean(heldMovie) || Boolean(selectedList) || isSearchOpen;
  const isAimingTarget = Boolean(hoveredMovieId) || isHoveringInteractable;

  const [dismissedRotateHint, setDismissedRotateHint] = useState(false);

  useEffect(() => {
    if (!isTouchPrimary || isOverlayOpen) {
      touchInputBridge.reset();
    }
    return () => {
      touchInputBridge.reset();
    };
  }, [isTouchPrimary, isOverlayOpen]);

  if (!isTouchPrimary || isOverlayOpen) return null;

  return (
    <div
      style={{ zIndex: "var(--z-hud)" }}
      className="pointer-events-none fixed inset-0"
    >
      {/* Subtle touch reticle */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border transition-all duration-150 ${
          isAimingTarget
            ? "h-3.5 w-3.5 border-[var(--accent)] bg-[var(--accent)]/40 shadow-[0_0_12px_rgba(217,139,78,0.5)]"
            : "h-2 w-2 border-[var(--accent)]/80 bg-[var(--accent)]/30"
        }`}
      />

      {/* Portrait Rotate-to-Landscape Suggestion (dismissible, portrait still fully usable) */}
      {isPortraitPhone && !dismissedRotateHint && (
        <div
          style={{ zIndex: "var(--z-tooltip)" }}
          className="vsw-panel-elevated pointer-events-auto fixed left-1/2 top-[max(4.5rem,calc(env(safe-area-inset-top)+3.75rem))] flex -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-1.5 font-mono text-[11px] text-[var(--text-primary)] shadow-lg"
          role="status"
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          <RotateCw className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
          <span className="whitespace-nowrap">Rotate to Landscape</span>
          <button
            type="button"
            onClick={() => setDismissedRotateHint(true)}
            aria-label="Dismiss rotate hint"
            className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-white/10 hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <VirtualJoystick />

      {/* Non-blocking right-side touch look hint */}
      <div
        aria-hidden="true"
        style={{
          bottom: "max(5.5rem, calc(env(safe-area-inset-bottom) + 5rem))",
          right: "max(1rem, calc(env(safe-area-inset-right) + 0.75rem))",
        }}
        className="vsw-panel pointer-events-none fixed hidden rounded-full px-3 py-1 font-mono text-[10px] text-[var(--text-muted)] sm:block"
      >
        Drag right side to look · Tap case / monitor
      </div>
    </div>
  );
}
