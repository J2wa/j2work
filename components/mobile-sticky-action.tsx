"use client";

import { useEffect, useState } from "react";

export function MobileStickyAction({
  label,
  targetId = "apply-panel",
}: {
  label: string;
  targetId?: string;
}) {
  const [targetVisible, setTargetVisible] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const target =
      document.querySelector("[data-final-submit]") ??
      document.getElementById(targetId);
    if (!target || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        setTargetVisible(entries.some((entry) => entry.isIntersecting));
      },
      { threshold: 0.1 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [targetId]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const baseHeight = window.innerHeight;
    function onResize() {
      const shrunk = baseHeight - (viewport?.height ?? baseHeight) > 150;
      setKeyboardOpen(shrunk);
    }
    viewport.addEventListener("resize", onResize);
    return () => viewport.removeEventListener("resize", onResize);
  }, []);

  if (targetVisible || keyboardOpen) return null;

  return (
    <div className="mobile-sticky-bar" aria-label="Quick application action">
      <a
        href={`#${targetId}`}
        className="button w-full"
        onClick={(e) => {
          const el = document.getElementById(targetId);
          if (el) {
            e.preventDefault();
            el.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }}
      >
        {label}
      </a>
    </div>
  );
}
