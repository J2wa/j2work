"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";

export function SiteAnalytics() {
  const path = usePathname();
  // Keep third-party scripts off pages opened with a recovery secret.
  if (path.includes("verification") || path === "/reset-password" || path === "/forgot-password") return null;
  return (
    <Script
      src="https://cdn.vercel-insights.com/v1/script.js"
      strategy="afterInteractive"
    />
  );
}
