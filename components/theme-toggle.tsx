"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { Toaster } from "sonner";

export type AcesTheme = "dark" | "light";

const STORAGE_KEY = "aces-theme";
const THEME_EVENT = "aces:theme-change";

function readDocumentTheme(): AcesTheme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function getServerTheme(): AcesTheme {
  return "light";
}

function subscribeTheme(onChange: () => void) {
  function onThemeChange() {
    onChange();
  }

  function onStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY) {
      const next: AcesTheme = event.newValue === "dark" ? "dark" : "light";
      document.documentElement.dataset.theme = next;
      document.documentElement.style.colorScheme = next;
      onChange();
    }
  }

  window.addEventListener(THEME_EVENT, onThemeChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(THEME_EVENT, onThemeChange);
    window.removeEventListener("storage", onStorage);
  };
}

function applyTheme(next: AcesTheme) {
  document.documentElement.dataset.theme = next;
  document.documentElement.style.colorScheme = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage errors (private mode / blocked storage).
  }
  window.dispatchEvent(new CustomEvent<AcesTheme>(THEME_EVENT, { detail: next }));
}

function useSyncedTheme(): AcesTheme {
  return useSyncExternalStore(subscribeTheme, readDocumentTheme, getServerTheme);
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const theme = useSyncedTheme();
  const isDark = theme === "dark";
  const next: AcesTheme = isDark ? "light" : "dark";
  const label = isDark ? "Light" : "Dark";
  const ariaLabel = isDark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={() => applyTheme(next)}
      aria-label={ariaLabel}
      title={ariaLabel}
    >
      {isDark ? (
        <Sun size={15} aria-hidden="true" />
      ) : (
        <Moon size={15} aria-hidden="true" />
      )}
      {compact ? null : <span className="theme-toggle-label">{label}</span>}
    </button>
  );
}

export function ThemedToaster() {
  const theme = useSyncedTheme();
  return <Toaster position="bottom-right" richColors closeButton theme={theme} />;
}
