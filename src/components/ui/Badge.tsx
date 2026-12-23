"use client";

import type { ReactNode } from "react";

type BadgeTone = "neutral" | "accent" | "success" | "warn";

interface BadgeProps {
  tone?: BadgeTone;
  mono?: boolean;
  className?: string;
  children: ReactNode;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral:
    "border-[var(--surface-border)] bg-white/5 text-[var(--text-muted)]",
  accent:
    "border-[var(--accent)]/40 bg-[var(--accent)]/15 text-[#f7c59b]",
  success:
    "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
  warn:
    "border-amber-400/35 bg-amber-500/15 text-amber-200",
};

export function Badge({
  tone = "neutral",
  mono = false,
  className = "",
  children,
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs ${
        mono ? "font-mono text-[11px]" : "font-medium"
      } ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
