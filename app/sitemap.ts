import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://careers.acesintelligence.xyz";
  return [
    {
      url: `${base}/`,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${base}/careers`,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${base}/privacy`,
      changeFrequency: "monthly",
      priority: 0.4,
    },
  ];
}
