import { z } from "zod";
import { db } from "./db";

export const discoveryPayload = z.strictObject({
  metric: z.enum(["search", "empty_search", "shortcut", "first_open"]),
  device: z.enum(["desktop", "mobile", "unknown"]),
  elapsed: z.number().int().min(0).max(1800000).optional(),
});
export async function countDiscovery(input: z.infer<typeof discoveryPayload>) {
  await db().$client.execute({
    sql: `INSERT INTO careers_discovery_totals(day,device,metric,hits,elapsed_ms)
        VALUES(date('now','+8 hours'),?,?,1,?) ON CONFLICT(day,device,metric)
        DO UPDATE SET hits=hits+1,elapsed_ms=elapsed_ms+excluded.elapsed_ms`,
    args: [
      input.device,
      input.metric,
      input.metric === "first_open" ? (input.elapsed ?? 0) : 0,
    ],
  });
}
export async function discoveryStats() {
  const [metrics, verification] = await Promise.all([
    db().$client.execute(
      `SELECT device,metric,SUM(hits) n,SUM(elapsed_ms) ms FROM careers_discovery_totals WHERE day>=date('now','+8 hours','-29 days') GROUP BY device,metric`,
    ),
    db().$client.execute(
      `SELECT count(*) n, count(CASE WHEN state='Approved' THEN 1 END) approved FROM verification_cases WHERE created>=unixepoch('now','-30 days')*1000`,
    ),
  ]);
  return {
    devices: ["mobile", "desktop"].map((device) => {
      const row = (metric: string) =>
        metrics.rows.find((r) => r.device === device && r.metric === metric);
      const count = (metric: string) => Number(row(metric)?.n ?? 0);
      return {
        device,
        searches: count("search") + count("empty_search"),
        empty: count("empty_search"),
        shortcuts: count("shortcut"),
        seconds: count("first_open")
          ? Math.round(
              Number(row("first_open")?.ms) / count("first_open") / 100,
            ) / 10
          : null,
      };
    }),
    total: Number(verification.rows[0].n),
    approved: Number(verification.rows[0].approved),
  };
}
