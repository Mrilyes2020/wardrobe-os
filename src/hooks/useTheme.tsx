import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import type { ThemePreference } from "@/types/wardrobe";

const THEME_STORAGE_KEY = "wardrobe-os-theme";

interface SetThemeOptions {
  syncRemote?: boolean;
}

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: "light" | "dark";
  setTheme: (nextTheme: ThemePreference, options?: SetThemeOptions) => void;
  syncFromRemoteTheme: (remoteTheme: ThemePreference | null | undefined) => void;
  syncThemeFromSettings: (remoteTheme: ThemePreference | null | undefined) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function isThemePreference(value: string | null): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

function getSystemTheme(): "light" | "dark" {
  if (typeof window === "undefined" || !window.matchMedia) {
    return "light";
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function readStoredTheme(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

function applyThemeToDocument(resolved: "light" | "dark"): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (resolved === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
  root.style.colorScheme = resolved;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemePreference>(readStoredTheme);
  const [systemTheme, setSystemTheme] = useState<"light" | "dark">(getSystemTheme);

  const resolvedTheme: "light" | "dark" =
    theme === "system" ? systemTheme : theme;

  useEffect(() => {
    applyThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? "dark" : "light");
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => {
      mediaQuery.removeEventListener("change", handleChange);
    };
  }, []);

  const persistLocalTheme = useCallback((nextTheme: ThemePreference) => {
    setThemeState(nextTheme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, []);

  const setTheme = useCallback(
    (nextTheme: ThemePreference, options: SetThemeOptions = {}) => {
      persistLocalTheme(nextTheme);

      if (options.syncRemote !== false && isSupabaseConfigured) {
        supabase.auth
          .getSession()
          .then(({ data }) => {
            const userId = data.session?.user?.id;
            if (!userId) return;
            return supabase
              .from("user_settings")
              .update({ theme: nextTheme })
              .eq("user_id", userId);
          })
          .catch(() => {
            // Non-blocking remote sync
          });
      }
    },
    [persistLocalTheme]
  );

  const syncFromRemoteTheme = useCallback(
    (remoteTheme: ThemePreference | null | undefined) => {
      if (!remoteTheme || !isThemePreference(remoteTheme)) return;
      persistLocalTheme(remoteTheme);
    },
    [persistLocalTheme]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme,
      setTheme,
      syncFromRemoteTheme,
      syncThemeFromSettings: syncFromRemoteTheme,
    }),
    [theme, resolvedTheme, setTheme, syncFromRemoteTheme]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return context;
}
