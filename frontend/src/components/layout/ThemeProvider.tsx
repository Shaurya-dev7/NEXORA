"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";

export type NexoraTheme = "dark" | "light";

const STORAGE_KEY = "nexora-theme";

interface ThemeContextValue {
  theme: NexoraTheme;
  setTheme: (next: NexoraTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyThemeToDom(theme: NexoraTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
  root.setAttribute("data-theme", theme);
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota or sandboxed iframe restrictions.
  }
}

export function readStoredTheme(): NexoraTheme {
  if (typeof document !== "undefined") {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "light" || saved === "dark") return saved;
    } catch {
      // Ignore storage access failures.
    }
    return document.documentElement.classList.contains("dark") ? "dark" : "light";
  }
  return "dark";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<NexoraTheme>("dark");

  useEffect(() => {
    const initial = readStoredTheme();
    setThemeState(initial);
    applyThemeToDom(initial);
  }, []);

  const setTheme = useCallback((next: NexoraTheme) => {
    setThemeState(next);
    applyThemeToDom(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: NexoraTheme = prev === "dark" ? "light" : "dark";
      applyThemeToDom(next);
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  const [standaloneTheme, setStandaloneTheme] = useState<NexoraTheme>("dark");

  useEffect(() => {
    if (!ctx) {
      setStandaloneTheme(readStoredTheme());
    }
  }, [ctx]);

  if (ctx) return ctx;

  return {
    theme: standaloneTheme,
    setTheme: (next) => {
      setStandaloneTheme(next);
      applyThemeToDom(next);
    },
    toggleTheme: () => {
      const next: NexoraTheme = standaloneTheme === "dark" ? "light" : "dark";
      setStandaloneTheme(next);
      applyThemeToDom(next);
    }
  };
}
