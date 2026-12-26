import { db } from "./db";
import { ONBOARDING_NOTICE_VERSION } from "./consent-constants";
import type { ResolvedConsent } from "./consent";

export type OnboardingConsent = "current" | "withdrawn" | "missing";

export function resolveOnboardingConsent(
  pool: ResolvedConsent,
  row: Record<string, unknown>,
): OnboardingConsent {
  if (pool.state === "withdrawn" || row.onboarding_decision === "withdrawn") return "withdrawn";
  // Maintain existing eligibility only when there is no application decision.
  if (row.onboarding_decision == null) return pool.current ? "current" : "missing";
  return row.onboarding_decision === "approved" &&
    row.onboarding_version === ONBOARDING_NOTICE_VERSION ? "current" : "missing";
}

export function latestConsentJoin(alias: "app" | "x") {
  return `LEFT JOIN application_onboarding_consent oc ON oc.id = (
    SELECT c.id FROM application_onboarding_consent c
    WHERE c.application_id = ${alias}.id AND c.applicant_id = ${alias}.applicant_id
    ORDER BY c.id DESC LIMIT 1
  )`;
}

export async function recordApplicationConsent(
  applicantId: string,
  applicationId: string,
  decision: "approved" | "withdrawn",
  version: string,
) {
  if (version !== ONBOARDING_NOTICE_VERSION) return false;
  // Check ownership and current status in the same statement as the append.
  const result = await db().$client.execute({
    sql: `INSERT INTO application_onboarding_consent
      (application_id, applicant_id, decision, notice_version, decided_at)
      SELECT x.id, a.id, ?, ?, ?
      FROM applications x JOIN applicants a ON a.id = x.applicant_id
      WHERE x.id = ? AND a.id = ? AND a.role = 'user' AND a.banned = 0
        AND x.intake_source = 'email_resolved' AND x.status = 'shortlisted'
        AND (? = 'withdrawn' OR coalesce(a.talent_pool_consent_status, '') <> 'withdrawn')`,
    args: [decision, version, Date.now(), applicationId, applicantId, decision],
  });
  return result.rowsAffected === 1;
}
