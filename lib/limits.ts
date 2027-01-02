import { sql } from "drizzle-orm";
import { db } from "./db";
import { rateLimit } from "./db/schema";
async function allowHourly(scope: string, userId: string, limit: number) {
  const now = Date.now();
  const key = `${scope}:${userId}:${Math.floor(now / 3600000)}`;
  const [row] = await db()
    .insert(rateLimit)
    .values({ id: crypto.randomUUID(), key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: { count: sql`${rateLimit.count}+1`, lastRequest: now },
    })
    .returning({ count: rateLimit.count });
  return row.count <= limit;
}

export function allowUpload(userId: string) {
  return allowHourly("resume", userId, 10);
}

export function allowEmailRetry(userId: string) {
  return allowHourly("email-retry", userId, 20);
}

export function allowAi(userId: string, kind: "polish" | "image") {
  return allowHourly(`ai-${kind}`, userId, kind === "image" ? 10 : 30);
}

export function allowSpecialistEntry(key: string) {
  return allowHourly("specialist-pool", key, 10);
}

export function allowApplicantEmail(userId: string) {
  return allowHourly("applicant-email", userId, 30);
}

export function allowCalibrationSubmit(userId: string) {
  return allowHourly("calibration-submit", userId, 20);
}

export function allowEmailVerificationRequest(userId: string) {
  return allowHourly("email-verify-request", userId, 10);
}

export function allowRecruiterAction(actorId: string) {
  return allowHourly("recruiter-action", actorId, 60);
}

export function allowPasswordResetEmail(userId: string) {
  return allowHourly("careers-recovery", userId, 5);
}

export function allowLinguistAction(id: string) {
  return allowHourly("linguist", id, 120);
}

export function allowVerification(id: string) {
  return allowHourly("verification-center", id, 180);
}

export function allowPartnerInquiry(key: string) {
  return allowHourly("partner-inquiry", key, 8);
}
