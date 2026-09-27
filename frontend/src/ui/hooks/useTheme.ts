import { useEffect, useState } from "react";

type Theme = "light" | "dark";
const STORAGE_KEY = "selia-theme";

function readInitial(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === "light" || stored === "dark") return stored;
  // Start in the product's light theme. Dark mode remains an explicit choice
  // through the theme control rather than following the operating system.
  return "light";
}

export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle("dark", theme === "dark");
}

/** Called once at startup so the stored/default theme applies before render. */
export function initTheme(): void {
  applyTheme(readInitial());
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
