import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/api",
          "/careers/applications",
          "/careers/profile",
          "/onboarding",
          "/calibration",
          "/talent",
          "/forgot-password",
          "/reset-password",
        ],
      },
    ],
    sitemap: "https://careers.acesintelligence.xyz/sitemap.xml",
  };
}
