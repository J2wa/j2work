import { sql } from "drizzle-orm";
import type { db } from "../db";
import { matchesProject, requiredVariety } from "./projects";
import type { Spec } from "./model";

// Call from the application write transaction as well as the read-only pages.
// An approval survives deletion of the original evidence. Withdrawal removes
// the approval. The immutable case snapshot identifies the job at review time.
export async function verificationBlock(
  connection: Pick<ReturnType<typeof db>, "all">,
  jobId: string,
  owner?: string,
) {
  const variety = requiredVariety(jobId);
  if (!variety) return null;
  const records = owner
    ? await connection.all<{ state: string; spec: string }>(
        sql`SELECT state,spec FROM verification_cases
        WHERE owner=${owner} AND json_extract(spec,'$.job')=${jobId}
          AND state IN ('Approved','Submitted','Draft','Retake')
        ORDER BY created DESC`,
      )
    : [];
  const matching = records.filter((r) =>
    matchesProject(JSON.parse(r.spec) as Spec, jobId),
  );
  if (matching.some((r) => r.state === "Approved")) return null;
  const state = matching[0]?.state;
  return {
    variety,
    action: !owner
      ? "Sign in to verify"
      : state === "Submitted"
        ? "View verification status"
        : state === "Draft"
          ? "Resume verification"
          : state === "Retake"
            ? "Review feedback"
            : "Start verification",
    message:
      state === "Submitted"
        ? `Your ${variety} submission is under review. You can apply once ACES approves it.`
        : state === "Retake"
          ? `Review your ${variety} feedback and resubmit for approval before applying.`
          : `Complete the ${variety} assessment for this role and wait for ACES approval before applying.`,
  };
}
