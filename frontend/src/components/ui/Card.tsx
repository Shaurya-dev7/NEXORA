import type { ReactNode } from "react";

export function Card({
  children,
  className = ""
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-blue-200/80 bg-white/90 p-6 shadow-light-card backdrop-blur-sm transition-colors dark:border-blue-500/25 dark:bg-obsidian-900/85 dark:shadow-blue-card ${className}`}
    >
      {children}
    </div>
  );
}
