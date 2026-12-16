import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-gradient-to-r from-slate-950 via-blue-900 to-blue-700 text-white shadow-sm shadow-blue-900/20 hover:from-blue-900 hover:via-blue-700 hover:to-blue-600 focus-visible:ring-blue-600 disabled:from-slate-300 disabled:to-slate-300 disabled:text-slate-500 dark:from-blue-600 dark:via-blue-600 dark:to-blue-500 dark:text-white dark:shadow-blue-600/25 dark:hover:from-blue-500 dark:hover:to-sky-500 dark:disabled:from-slate-800 dark:disabled:to-slate-800 dark:disabled:text-slate-500",
  secondary:
    "border border-blue-200 bg-white text-slate-900 hover:border-blue-400 hover:bg-blue-50/70 focus-visible:ring-blue-500 disabled:text-slate-400 dark:border-blue-500/30 dark:bg-obsidian-800/90 dark:text-slate-100 dark:hover:border-blue-400/60 dark:hover:bg-obsidian-700 dark:disabled:border-slate-800 dark:disabled:text-slate-600",
  danger:
    "bg-rose-600 text-white shadow-sm shadow-rose-900/20 hover:bg-rose-700 focus-visible:ring-rose-500 disabled:bg-rose-300 dark:bg-rose-600 dark:hover:bg-rose-500 dark:disabled:bg-rose-950 dark:disabled:text-rose-400",
  ghost:
    "bg-transparent text-slate-700 hover:bg-blue-50 hover:text-blue-800 focus-visible:ring-blue-500 disabled:text-slate-400 dark:text-slate-300 dark:hover:bg-blue-500/15 dark:hover:text-sky-300 dark:disabled:text-slate-600"
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
  children: ReactNode;
}

export function Button({
  variant = "primary",
  loading = false,
  disabled,
  className = "",
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-obsidian-950 disabled:cursor-not-allowed disabled:active:scale-100 ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    >
      {loading && (
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
      {children}
    </button>
  );
}
