import type { ReactNode } from "react";

export type BadgeTone = "slate" | "blue" | "amber" | "emerald" | "rose";

const TONE_CLASSES: Record<BadgeTone, string> = {
  slate: "bg-slate-100 text-slate-700 border-slate-200",
  blue: "bg-blue-50 text-blue-700 border-blue-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
  rose: "bg-rose-50 text-rose-700 border-rose-200"
};

export function Badge({
  children,
  tone = "slate",
  className = ""
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium tracking-tight ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
