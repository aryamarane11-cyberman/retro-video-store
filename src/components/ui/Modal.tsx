"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerExtra?: ReactNode;
  maxWidthClass?: string;
  children: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  headerExtra,
  maxWidthClass = "max-w-4xl",
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      style={{ zIndex: "var(--z-modal)" }}
      className="safe-area-viewport fixed inset-0 flex items-center justify-center sm:p-5"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`vsw-panel-elevated relative z-10 flex max-h-[90dvh] w-full flex-col overflow-y-auto rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.65)] sm:overflow-hidden ${maxWidthClass}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--surface-border)] px-5 py-4 sm:px-6">
          <div className="min-w-0 flex-1">
            {subtitle && (
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--accent)]">
                {subtitle}
              </p>
            )}
            <h2 className="mt-0.5 truncate text-lg font-bold text-[var(--text-primary)] sm:text-xl">
              {title}
            </h2>
            {headerExtra && <div className="mt-2">{headerExtra}</div>}
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close modal"
            title="Close (Esc)"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {children}
      </div>
    </div>
  );
}
