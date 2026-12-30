"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { safeReturnPath } from "@/lib/return-path";

export const BOARD_RETURN_STORAGE_KEY = "aces-board-return";

export function BackToRolesLink() {
  const [href, setHref] = useState("/careers");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = sessionStorage.getItem(BOARD_RETURN_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as { url?: string; ts?: number };
        if (
          parsed &&
          typeof parsed.ts === "number" &&
          Date.now() - parsed.ts < 30 * 60 * 1000
        ) {
          const valid = safeReturnPath(parsed.url);
          if (valid && (valid.startsWith("/careers") || valid.startsWith("/?") || valid === "/" || valid.startsWith("/#"))) {
            setHref(valid);
          }
        }
      } catch {
        // Ignore storage read errors.
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <Link className="text-link role-back" href={href}>
      <ArrowLeft size={16} aria-hidden="true" /> Open roles
    </Link>
  );
}
