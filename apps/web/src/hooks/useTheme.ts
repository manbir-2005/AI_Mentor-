import { useEffect, useState } from "react";

export type Theme = "dark" | "light";
const KEY = "ai-mentor.theme";
const EVENT = "ai-tutor:theme";

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* storage disabled */
  }
  return "dark";
}

function paint(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* storage disabled */
  }
}

/**
 * One preference for the whole product. Every mounted hook listens for the same
 * event, so toggling in Settings cannot leave the sidebar or landing page behind.
 */
export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(readTheme);

  useEffect(() => {
    paint(theme);
    const sync = () => setThemeState(readTheme());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [theme]);

  const setTheme = (next: Theme) => {
    paint(next);
    setThemeState(next);
    window.dispatchEvent(new Event(EVENT));
  };

  return {
    theme,
    setTheme,
    toggle: () => setTheme(theme === "dark" ? "light" : "dark"),
  };
}
