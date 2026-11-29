import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/applicant", "/api"],
      },
    ],
    sitemap: "https://careers.acesintelligence.xyz/sitemap.xml",
  };
}
