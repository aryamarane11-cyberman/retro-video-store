"use client";

import type { HTMLAttributes, ReactNode } from "react";

interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
  children: ReactNode;
}

export function Panel({
  elevated = false,
  className = "",
  children,
  ...rest
}: PanelProps) {
  return (
    <div
      className={`${
        elevated ? "vsw-panel-elevated" : "vsw-panel"
      } rounded-2xl shadow-[0_12px_40px_rgba(0,0,0,0.45)] ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
