"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { useTheme } from "./ThemeProvider";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted ? theme === "dark" : true;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={isDark}
      title={isDark ? "Switch to Light Mode (Blue & Porcelain)" : "Switch to Dark Mode (Blue & Obsidian)"}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-blue-500/25 bg-white/80 text-slate-800 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/60 hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-blue-500/30 dark:bg-obsidian-800/90 dark:text-blue-300 dark:hover:border-blue-400 dark:hover:bg-obsidian-700 dark:hover:text-white"
    >
      {isDark ? (
        <Sun className="h-4 w-4 transition-transform duration-300 hover:rotate-45" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 transition-transform duration-300 hover:-rotate-12" aria-hidden="true" />
      )}
    </button>
  );
}
