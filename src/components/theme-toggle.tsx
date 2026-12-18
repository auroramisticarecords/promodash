"use client";
import { useEffect, useState } from "react";
import { Icon } from "./icons";

/** Flips <html data-theme> and remembers it in a cookie the server reads on the next request. */
export function ThemeToggle({ className }: { className?: string }) {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);
  const flip = () => {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
    setDark(!dark);
  };
  return (
    <button type="button" onClick={flip} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} className={className}>
      <Icon name={dark ? "sun" : "moon"} size={15} />
    </button>
  );
}
