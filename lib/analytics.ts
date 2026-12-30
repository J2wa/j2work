import { gte } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { careersFunnelEvents } from "./db/schema";

export const funnelEventNames = [
  "role_view",
  "application_start",
  "application_step_exit",
  "application_submit",
  "upload_failure",
  "first_recruiter_review",
] as const;

export const funnelEventSchema = z
  .object({
    eventName: z.enum(funnelEventNames),
    deviceClass: z.enum(["mobile", "desktop", "unknown"]),
    flowType: z.enum(["standard", "project", "unknown"]),
    stepIndex: z.number().int().min(0).max(20).nullable().optional(),
    durationMs: z
      .number()
      .int()
      .min(0)
      .max(86400000 * 30)
      .nullable()
      .optional(),
    jobId: z.string().trim().max(80).nullable().optional(),
  })
  .strict();

export type FunnelEventInput = z.infer<typeof funnelEventSchema>;

export async function recordFunnelEvent(input: FunnelEventInput): Promise<void> {
  try {
    await db().insert(careersFunnelEvents).values({
      id: `fnl_${crypto.randomUUID()}`,
      eventName: input.eventName,
      deviceClass: input.deviceClass,
      flowType: input.flowType,
      stepIndex: input.stepIndex ?? null,
      durationMs: input.durationMs ?? null,
      jobId: input.jobId || null,
      createdAt: new Date(),
    });
  } catch {
    // Analytics must never interrupt applicant or recruiter flows.
  }
}

export interface FunnelSummaryRow {
  eventName: string;
  deviceClass: string;
  flowType: string;
  total: number;
}

export interface FunnelSummary {
  days: number;
  rows: FunnelSummaryRow[];
  totalEvents: number;
  avgFirstReviewHours: number | null;
}

export async function getFunnelSummary(days = 30): Promise<FunnelSummary> {
  try {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const events = await db()
      .select({
        eventName: careersFunnelEvents.eventName,
        deviceClass: careersFunnelEvents.deviceClass,
        flowType: careersFunnelEvents.flowType,
        durationMs: careersFunnelEvents.durationMs,
      })
      .from(careersFunnelEvents)
      .where(gte(careersFunnelEvents.createdAt, cutoff));

    const buckets = new Map<string, FunnelSummaryRow>();
    let reviewDurationSum = 0;
    let reviewDurationCount = 0;

    for (const ev of events) {
      const key = `${ev.eventName}|${ev.deviceClass}|${ev.flowType}`;
      const existing = buckets.get(key);
      if (existing) {
        existing.total += 1;
      } else {
        buckets.set(key, {
          eventName: ev.eventName,
          deviceClass: ev.deviceClass,
          flowType: ev.flowType,
          total: 1,
        });
      }
      if (
        ev.eventName === "first_recruiter_review" &&
        typeof ev.durationMs === "number" &&
        ev.durationMs >= 0
      ) {
        reviewDurationSum += ev.durationMs;
        reviewDurationCount += 1;
      }
    }

    const rows = [...buckets.values()].sort(
      (a, b) =>
        a.eventName.localeCompare(b.eventName) ||
        a.deviceClass.localeCompare(b.deviceClass) ||
        a.flowType.localeCompare(b.flowType),
    );

    const avgFirstReviewHours =
      reviewDurationCount > 0
        ? Math.round((reviewDurationSum / reviewDurationCount / 3600000) * 10) /
          10
        : null;

    return {
      days,
      rows,
      totalEvents: events.length,
      avgFirstReviewHours,
    };
  } catch {
    return {
      days,
      rows: [],
      totalEvents: 0,
      avgFirstReviewHours: null,
    };
  }
}
