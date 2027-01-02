import { expired } from "@/lib/intake";
import type { MetadataRoute } from "next";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { jobs } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = "https://careers.acesintelligence.xyz";
  const openings = process.env.TURSO_DATABASE_URL
    ? await db()
        .select({ id: jobs.id, intake: jobs.intakeForm })
        .from(jobs)
        .where(eq(jobs.isActive, true))
        .orderBy(jobs.id)
    : [];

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
    ...openings
      .filter((j) => !j.intake || !expired(j.intake))
      .map(({ id }) => ({
        url: `${base}/careers/jobs/${encodeURIComponent(id)}`,
      })),
  ];
}
