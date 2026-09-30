import { useEffect, useState } from "react";

type Theme = "light" | "dark";
const STORAGE_KEY = "selia-theme";
const DEFAULT_THEME: Theme = "light";
// Keep the dark-theme implementation available, but disable it product-wide
// until it is intentionally re-enabled.
const DARK_THEME_ENABLED = false;

function readInitial(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY);
  // Dark theme support stays in place for now, but the product is currently
  // light-only and should not restore an old dark-mode preference.
  if (stored === "light") return stored;
  return DEFAULT_THEME;
}

export function applyTheme(theme: Theme): void {
  const activeTheme = DARK_THEME_ENABLED ? theme : DEFAULT_THEME;
  document.documentElement.classList.toggle("dark", activeTheme === "dark");
}

/** Called once at startup so the stored/default theme applies before render. */
export function initTheme(): void {
  applyTheme(DEFAULT_THEME);
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readInitial);

  useEffect(() => {
    applyTheme(theme);
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  return {
    theme,
    setTheme,
    toggle: () => setTheme((t) => (t === "dark" ? "light" : "dark")),
  };
}
