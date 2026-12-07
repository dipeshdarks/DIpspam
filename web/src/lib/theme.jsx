import { createContext, useContext, useEffect, useMemo, useState } from "react";

const ThemeContext = createContext({ theme: "dark", toggle: () => {}, setTheme: () => {} });

const STORAGE_KEY = "dipspam_theme";

function initialTheme() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    /* ignore */
  }
  return "dark";
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(initialTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  const value = useMemo(
    () => ({
      theme,
      setTheme: setThemeState,
      toggle: () => setThemeState((t) => (t === "dark" ? "light" : "dark")),
    }),
    [theme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}

/**
 * Chart palette resolved from the live CSS custom properties so Recharts
 * series stay correct in both light and dark mode.
 */
export function useChartColors() {
  const { theme } = useTheme();
  return useMemo(() => {
    const css = getComputedStyle(document.documentElement);
    const v = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
    return {
      theme,
      ham: v("--ham", "#10b981"),
      spam: v("--spam", "#f43f5e"),
      blue: v("--blue", "#3b82f6"),
      violet: v("--violet", "#8b5cf6"),
      cyan: v("--cyan", "#22d3ee"),
      grid: v("--text-faint", "#64748b"),
      axis: v("--text-dim", "#94a3b8"),
      panel: v("--panel", "#111827"),
      text: v("--text", "#e5eaf3"),
      muted: "rgba(148, 163, 184, 0.22)",
    };
  }, [theme]);
}
