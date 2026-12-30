import { useSyncExternalStore } from "react";
import type { IconType } from "react-icons";
import { LuFile, LuFileCode, LuFileText, LuFileType, LuMoon, LuSun } from "react-icons/lu";

export const FOCUS_RING =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]";

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const FILE_TYPES: Record<string, { Icon: IconType; color: string }> = {
  pdf: { Icon: LuFileText, color: "text-[#ff453a]" },
  docx: { Icon: LuFileType, color: "text-[#0a84ff]" },
  md: { Icon: LuFileCode, color: "text-[#bf5af2]" },
  txt: { Icon: LuFile, color: "text-[#ff9f0a]" },
};

export const getExtension = (fileName: string) =>
  fileName.split(".").pop()?.toLowerCase() ?? "";

export function FileIcon({
  fileName,
  className = "h-4 w-4",
  mono = false,
}: {
  fileName: string;
  className?: string;
  mono?: boolean; // inherit text color, for accent-filled rows
}) {
  const { Icon, color } = FILE_TYPES[getExtension(fileName)] ?? FILE_TYPES.txt;
  return <Icon aria-hidden="true" className={`shrink-0 ${className} ${mono ? "" : color}`} />;
}

export function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  );
}

// ---- Persisted preferences ----

const listeners = new Set<() => void>();
const cache = new Map<string, boolean>();

function readFlag(key: string): boolean {
  if (!cache.has(key)) {
    let value = false;
    try {
      value = window.localStorage.getItem(key) === "1";
    } catch {
      // Storage blocked: fall back to the default
    }
    cache.set(key, value);
  }
  return cache.get(key)!;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePersistedFlag(key: string): [boolean, () => void] {
  const value = useSyncExternalStore(subscribe, () => readFlag(key), () => false);
  const toggle = () => {
    const next = !readFlag(key);
    cache.set(key, next);
    try {
      window.localStorage.setItem(key, next ? "1" : "0");
    } catch {
      // Storage blocked: the choice lasts until reload
    }
    listeners.forEach((l) => l());
  };
  return [value, toggle];
}

// ---- Theme ----

export type Theme = "dark" | "light";

const THEME_KEY = "grimoire-light";
const themeListeners = new Set<() => void>();
let themeCache: Theme | null = null;
let mediaCleanup: (() => void) | null = null;


function getSystemTheme(): Theme {
  if (typeof window === "undefined" || !window.matchMedia) return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function readTheme(): Theme {
  if (themeCache) return themeCache;
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === "1") themeCache = "light";
    else if (saved === "0") themeCache = "dark";
    else themeCache = getSystemTheme();
  } catch {
    themeCache = getSystemTheme();
  }
  return themeCache;
}

function subscribeTheme(listener: () => void) {
  themeListeners.add(listener);

  // Live-sync with OS theme changes while user has no manual override saved
  if (themeListeners.size === 1 && typeof window !== "undefined" && window.matchMedia) {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = (e: MediaQueryListEvent) => {
      try {
        if (window.localStorage.getItem(THEME_KEY) !== null) return;
      } catch {
        // Storage blocked: still follow system theme
      }
      themeCache = e.matches ? "light" : "dark";
      themeListeners.forEach((l) => l());
    };
    mq.addEventListener("change", onChange);
    mediaCleanup = () => mq.removeEventListener("change", onChange);
  }

  return () => {
    themeListeners.delete(listener);
    if (themeListeners.size === 0 && mediaCleanup) {
      mediaCleanup();
      mediaCleanup = null;
    }
  };
}

export function useTheme() {
  const theme = useSyncExternalStore(
    subscribeTheme,
    readTheme,
    () => "dark" as Theme
  );

  const toggleTheme = () => {
    const next: Theme = readTheme() === "light" ? "dark" : "light";
    themeCache = next;
    try {
      window.localStorage.setItem(THEME_KEY, next === "light" ? "1" : "0");
    } catch {
      // Storage blocked: the choice lasts until reload
    }
    themeListeners.forEach((l) => l());
  };

  return { theme, toggleTheme };
}
export function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const isLight = theme === "light";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isLight}
      aria-label="Light mode"
      title={isLight ? "Switch to dark mode" : "Switch to light mode"}
      onClick={onToggle}
      className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-300 ${FOCUS_RING} ${isLight ? "bg-[#34c759]" : "bg-[#39393d]"
        }`}
    >
      <span
        className={`absolute left-[2px] top-[2px] flex h-[27px] w-[27px] items-center justify-center rounded-full bg-white shadow-md transition-transform duration-300 ${isLight ? "translate-x-5" : "translate-x-0"
          }`}
      >
        {isLight ? (
          <LuSun aria-hidden="true" className="h-4 w-4 text-[#ff9500]" />
        ) : (
          <LuMoon aria-hidden="true" className="h-4 w-4 text-[#5e5ce6]" />
        )}
      </span>
    </button>
  );
}