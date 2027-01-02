import type { InValue } from "@libsql/client";
import { z } from "zod";
import { db } from "./db";
import {
  CAREERS_EVENT_SCHEMA_VERSION,
  CAREERS_EVENT_SOURCE,
  parseStringListJson,
  resolveConsentState,
} from "./consent";
import { latestConsentJoin, resolveOnboardingConsent, type OnboardingConsent } from "./application-consent";
import { parsePeerOrigin } from "./service-origins";

export const ONBOARDING_STATES = [
  "shortlisted",
  "onboarding_invited",
  "email_verified",
  "contract_pending",
  "ready_for_activation",
  "active_assigned",
  "expired",
  "failed",
  "withdrawn",
  "cancelled",
] as const;

export type OnboardingState = (typeof ONBOARDING_STATES)[number];

export interface RecruitmentApplicantItem {
  applicantId: string;
  fullName: string;
  email: string;
  appliedRole: string | null;
  applicationId: string | null;
  applicationStatus: string | null;
  submittedAt: string | null;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  banned: boolean;
  consent: ReturnType<typeof resolveConsentState>;
  portalApplication: boolean;
  onboardingConsent: OnboardingConsent;
  availability: {
    timeZone: string | null;
    availableHoursPerWeek: number | null;
    confirmedAt: string | null;
    vetting: string;
    skills: string[];
    languages: string[];
  };
  ambiguousIdentity: boolean;
  onboarding: {
    onboardingId: string;
    workzoneUserId: string | null;
    status: OnboardingState;
    statusReason: string;
    targetProjectId: string | null;
    targetProjectName: string | null;
    targetProjectRole: string | null;
    lastSequence: number;
    updatedAt: string;
  } | null;
  blockers: string[];
  eligibleForOnboarding: boolean;
}

export interface RecruitmentApplicationSummary {
  portalApplication: boolean;
  onboardingConsent: OnboardingConsent;
  applicationId: string;
  jobId: string;
  jobTitle: string;
  status: string;
  submittedAt: string;
}

const VALID_APP_STATUSES = new Set([
  "submitted",
  "reviewing",
  "shortlisted",
  "hired",
  "not_selected",
]);

function toBoolean(value: unknown): boolean {
  return value === true || value === 1 || value === "1";
}

function toIso(value: unknown): string | null {
  if (value == null) return null;
  const num = Number(value);
  if (Number.isFinite(num) && num > 0) return new Date(num).toISOString();
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  }
  return null;
}

function toDate(value: unknown): Date | null {
  if (value == null) return null;
  const num = Number(value);
  if (Number.isFinite(num) && num > 0) return new Date(num);
  return null;
}

function computeApplicantRow(row: Record<string, unknown>): RecruitmentApplicantItem {
  const consent = resolveConsentState({
    talentPoolOptIn: toBoolean(row.talent_pool_opt_in),
    talentPoolConsentStatus:
      row.talent_pool_consent_status === "opted_in" ||
      row.talent_pool_consent_status === "withdrawn"
        ? row.talent_pool_consent_status
        : null,
    talentPoolConsentVersion:
      typeof row.talent_pool_consent_version === "string"
        ? row.talent_pool_consent_version
        : null,
    talentPoolConsentDecidedAt: toDate(row.talent_pool_consent_decided_at),
    talentPoolWithdrawnAt: toDate(row.talent_pool_withdrawn_at),
  });

  const banned = toBoolean(row.banned);
  const emailVerified = toBoolean(row.email_verified);
  const ambiguousIdentity = toBoolean(row.ambiguous_identity);
  const applicationStatus =
    typeof row.application_status === "string" ? row.application_status : null;
  const onboardingStatus =
    typeof row.onboarding_status === "string" &&
    (ONBOARDING_STATES as readonly string[]).includes(row.onboarding_status)
      ? (row.onboarding_status as OnboardingState)
      : null;

  const portalApplication = row.intake_source === "portal" && Boolean(row.application_id)
    && VALID_APP_STATUSES.has(applicationStatus ?? "");
  const onboardingConsent = resolveOnboardingConsent(consent, row);
  const blockers: string[] = [];
  if (banned) blockers.push("account_banned");
  if (!portalApplication) {
    if (onboardingConsent === "withdrawn") blockers.push("consent_withdrawn");
    else if (onboardingConsent !== "current") blockers.push("consent_missing_or_legacy");
    if (applicationStatus !== "shortlisted") blockers.push("not_shortlisted");
  }
  if (ambiguousIdentity) blockers.push("ambiguous_identity");
  if (!emailVerified) blockers.push("email_unverified_needs_proof");

  const blockingOnboarding =
    onboardingStatus !== null &&
    !["expired", "failed", "withdrawn", "cancelled", "active_assigned"].includes(onboardingStatus);

  // Unverified email is informational/tracked as a gate; candidate proves mailbox
  // control via the single-use onboarding link without blocking invitation issuance.
  const hardBlockers = blockers.filter((b) => b !== "email_unverified_needs_proof");
  const eligibleForOnboarding = hardBlockers.length === 0 && !blockingOnboarding;

  return {
    applicantId: String(row.id),
    fullName: String(row.full_name || ""),
    email: String(row.email || "").trim().toLowerCase(),
    appliedRole: typeof row.applied_role === "string" ? row.applied_role : null,
    applicationId: typeof row.application_id === "string" ? row.application_id : null,
    applicationStatus,
    submittedAt: toIso(row.submitted_at),
    emailVerified,
    emailVerifiedAt: toIso(row.email_verified_at),
    banned,
    consent,
    portalApplication,
    onboardingConsent,
    availability: {
      timeZone: typeof row.time_zone === "string" && row.time_zone.trim() ? row.time_zone.trim() : null,
      availableHoursPerWeek:
        row.available_hours_per_week != null ? Number(row.available_hours_per_week) : null,
      confirmedAt: toIso(row.availability_confirmed_at),
      vetting: typeof row.vetting === "string" ? row.vetting : "pending",
      skills: parseStringListJson(row.skills_json),
      languages: parseStringListJson(row.languages_json),
    },
    ambiguousIdentity,
    onboarding: onboardingStatus
      ? {
          onboardingId: String(row.onboarding_id),
          workzoneUserId:
            typeof row.workzone_user_id === "string" ? row.workzone_user_id : null,
          status: onboardingStatus,
          statusReason: typeof row.status_reason === "string" ? row.status_reason : "",
          targetProjectId:
            typeof row.target_project_id === "string" ? row.target_project_id : null,
          targetProjectName:
            typeof row.target_project_name === "string" ? row.target_project_name : null,
          targetProjectRole:
            typeof row.target_project_role === "string" ? row.target_project_role : null,
          lastSequence: Number(row.last_sequence ?? 0),
          updatedAt: toIso(row.onboarding_updated_at) ?? new Date(0).toISOString(),
        }
      : null,
    blockers,
    eligibleForOnboarding,
  };
}

const BASE_APPLICANT_SELECT = `
  SELECT
    a.id,
    a.full_name,
    a.email,
    a.email_verified,
    a.email_verified_at,
    a.banned,
    a.talent_pool_opt_in,
    a.talent_pool_consent_status,
    a.talent_pool_consent_version,
    a.talent_pool_consent_decided_at,
    a.talent_pool_withdrawn_at,
    a.skills_json,
    a.languages_json,
    a.time_zone,
    a.available_hours_per_week,
    a.availability_confirmed_at,
    a.created_at,
    oc.decision AS onboarding_decision, oc.notice_version AS onboarding_version,
    app.intake_source,
    app.id AS application_id,
    app.status AS application_status,
    app.submitted_at AS submitted_at,
    j.title AS applied_role,
    coalesce(p.ambiguous, 0) AS ambiguous_identity,
    coalesce(p.vetting, 'pending') AS vetting,
    s.onboarding_id,
    s.workzone_user_id,
    s.onboarding_status,
    s.status_reason,
    s.target_project_id,
    s.target_project_name,
    s.target_project_role,
    s.last_sequence,
    s.updated_at AS onboarding_updated_at
  FROM applicants a
  LEFT JOIN applications app
    ON app.id = (
      SELECT x.id FROM applications x
      WHERE x.applicant_id = a.id
      ORDER BY CASE WHEN x.intake_source = 'portal' THEN 0 ELSE 1 END,
               CASE WHEN x.status = 'shortlisted' THEN 0 ELSE 1 END, x.submitted_at DESC, x.id DESC
      LIMIT 1
    )
  ${latestConsentJoin("app")}
  LEFT JOIN jobs j ON j.id = app.job_id
  LEFT JOIN p5_profiles p ON p.applicant = a.id
  LEFT JOIN careers_onboarding_sync s ON s.applicant_id = a.id
`;

export interface ListRecruitmentParams {
  search?: string;
  applicationStatus?: string;
  consentState?: string;
  emailVerified?: string;
  onboardingStatus?: string;
  sort?: string;
  page?: number;
  limit?: number;
}

/**
 * Lists applicants for Workzone's admin-only Unified Recruitment view.
 * Explicitly excludes private resume URLs/files, cover notes, reviewer notes,
 * credentials, and applicant email history.
 */
export async function listRecruitmentApplicants(params: ListRecruitmentParams = {}) {
  const search = (params.search || "").trim().toLowerCase().slice(0, 120);
  const appStatus =
    params.applicationStatus && VALID_APP_STATUSES.has(params.applicationStatus)
      ? params.applicationStatus
      : undefined;
  const emailVerified =
    params.emailVerified === "true" || params.emailVerified === "1"
      ? true
      : params.emailVerified === "false" || params.emailVerified === "0"
        ? false
        : undefined;
  const onboardingStatus =
    params.onboardingStatus &&
    (params.onboardingStatus === "none" ||
      (ONBOARDING_STATES as readonly string[]).includes(params.onboardingStatus))
      ? params.onboardingStatus
      : undefined;
  const consentFilter =
    params.consentState &&
    ["opted_in", "withdrawn", "legacy_missing_version", "not_opted_in"].includes(
      params.consentState,
    )
      ? params.consentState
      : undefined;
  const page = Math.max(1, Math.min(10000, Math.floor(params.page ?? 1)));
  const limit = Math.max(1, Math.min(50, Math.floor(params.limit ?? 25)));

  const whereParts: string[] = [
    "(a.role = 'user' OR EXISTS (SELECT 1 FROM applications x WHERE x.applicant_id = a.id))",
  ];
  const args: InValue[] = [];

  if (search) {
    whereParts.push(
      "(instr(lower(a.full_name), ?) > 0 OR instr(lower(a.email), ?) > 0 OR instr(lower(coalesce(j.title, '')), ?) > 0)",
    );
    args.push(search, search, search);
  }
  if (appStatus) {
    whereParts.push("app.status = ?");
    args.push(appStatus);
  }
  if (emailVerified !== undefined) {
    whereParts.push("a.email_verified = ?");
    args.push(emailVerified ? 1 : 0);
  }
  if (onboardingStatus === "none") {
    whereParts.push("s.onboarding_status IS NULL");
  } else if (onboardingStatus) {
    whereParts.push("s.onboarding_status = ?");
    args.push(onboardingStatus);
  }

  let orderBy = "coalesce(app.submitted_at, a.created_at) DESC, a.id DESC";
  if (params.sort === "submitted_asc") {
    orderBy = "coalesce(app.submitted_at, a.created_at) ASC, a.id ASC";
  } else if (params.sort === "name_asc") {
    orderBy = "lower(a.full_name) ASC, a.id ASC";
  } else if (params.sort === "name_desc") {
    orderBy = "lower(a.full_name) DESC, a.id DESC";
  }

  const sql = `${BASE_APPLICANT_SELECT} WHERE ${whereParts.join(" AND ")} ORDER BY ${orderBy}`;
  const res = await db().$client.execute({ sql, args });
  let items = res.rows.map((r) => computeApplicantRow(r as Record<string, unknown>));

  if (consentFilter) {
    items = items.filter((item) => item.consent.state === consentFilter);
  }

  const total = items.length;
  const start = (page - 1) * limit;
  const sliced = items.slice(start, start + limit);

  return {
    schemaVersion: CAREERS_EVENT_SCHEMA_VERSION,
    source: CAREERS_EVENT_SOURCE,
    total,
    page,
    limit,
    items: sliced,
  };
}

/**
 * Fetches one authoritative applicant recruitment record by stable applicantId
 * plus non-private application summaries.
 */
export async function getRecruitmentApplicant(
  applicantId: string,
): Promise<(RecruitmentApplicantItem & { applications: RecruitmentApplicationSummary[] }) | null> {
  const client = db().$client;
  const [applicantRes, appsRes] = await client.batch(
    [
      {
        sql: `${BASE_APPLICANT_SELECT} WHERE a.id = ? LIMIT 1`,
        args: [applicantId],
      },
      {
        sql: `SELECT x.id AS application_id, x.intake_source, x.job_id, j.title AS job_title, x.status, x.submitted_at,
                     oc.decision AS onboarding_decision, oc.notice_version AS onboarding_version
              FROM applications x
              ${latestConsentJoin("x")}
              JOIN jobs j ON j.id = x.job_id
              WHERE x.applicant_id = ?
              ORDER BY x.submitted_at DESC, x.id DESC`,
        args: [applicantId],
      },
    ],
    "read",
  );
  const row = applicantRes.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;

  const applicant = computeApplicantRow(row);
  return {
    ...applicant,
    applications: appsRes.rows.map((r) => ({
      portalApplication: r.intake_source === "portal" && VALID_APP_STATUSES.has(String(r.status)),
      onboardingConsent: resolveOnboardingConsent(applicant.consent, r),
      applicationId: String(r.application_id),
      jobId: String(r.job_id),
      jobTitle: String(r.job_title),
      status: String(r.status),
      submittedAt: toIso(r.submitted_at) ?? new Date(0).toISOString(),
    })),
  };
}

export const workzoneOnboardingEventSchema = z.strictObject({
  schemaVersion: z.literal("1.0"),
  id: z.string().trim().min(4).max(120),
  source: z.literal("aces-workzone"),
  type: z.enum([
    "workzone.onboarding.invited",
    "workzone.onboarding.email_verified",
    "workzone.onboarding.contract_pending",
    "workzone.onboarding.ready_for_activation",
    "workzone.onboarding.activated",
    "workzone.onboarding.expired",
    "workzone.onboarding.failed",
    "workzone.onboarding.withdrawn",
    "workzone.onboarding.cancelled",
  ]),
  recordIds: z.strictObject({
    applicantId: z.string().trim().min(1).max(100),
    onboardingId: z.string().trim().min(1).max(120),
    workzoneUserId: z.string().trim().min(1).max(120).nullable().optional(),
    projectId: z.string().trim().min(1).max(120).nullable().optional(),
    applicationId: z.string().trim().min(1).max(120).nullable().optional(),
  }),
  sequence: z.number().int().positive().safe(),
  occurredAt: z.string().datetime(),
  payload: z.strictObject({
    onboardingState: z.enum(ONBOARDING_STATES),
    statusReason: z.string().max(400).optional().default(""),
    targetProjectName: z.string().max(200).nullable().optional(),
    targetProjectRole: z.string().max(100).nullable().optional(),
    emailVerifiedViaLink: z.boolean().optional(),
    verifiedEmail: z.string().max(254).optional(),
  }),
});

export type WorkzoneOnboardingEvent = z.infer<typeof workzoneOnboardingEventSchema>;

/**
 * Applies a versioned onboarding sync event from ACES Workzone idempotently.
 * - Rejects duplicate event IDs (`duplicate`) and stale sequences (`stale`).
 * - NEVER marks `email_verified = 1` except on `workzone.onboarding.email_verified`
 *   with `emailVerifiedViaLink === true` and matching normalized email.
 * - NEVER marks an application `hired` except on `workzone.onboarding.activated`
 *   with `onboardingState === "active_assigned"`.
 */
export async function applyWorkzoneOnboardingEvent(rawInput: unknown) {
  const event = workzoneOnboardingEventSchema.parse(rawInput);
  const { applicantId, onboardingId, workzoneUserId, projectId, applicationId } =
    event.recordIds;

  if (applicantId.includes("@")) {
    return { ok: false as const, status: 400, code: "invalid_applicant_id" };
  }

  const client = db().$client;
  const tx = await client.transaction("write");
  try {
    const dupRes = await tx.execute({
      sql: "SELECT 1 FROM careers_workzone_inbox_events WHERE event_id = ? LIMIT 1",
      args: [event.id],
    });
    if (dupRes.rows.length > 0) {
      await tx.commit();
      return { ok: true as const, status: "duplicate" as const };
    }

    const applicantRes = await tx.execute({
      sql: "SELECT id, email, email_verified, banned, eligibility_sequence FROM applicants WHERE id = ? LIMIT 1",
      args: [applicantId],
    });
    const applicant = applicantRes.rows[0];
    if (!applicant) {
      await tx.rollback();
      return { ok: false as const, status: 404, code: "applicant_not_found" };
    }

    const normalizedApplicantEmail = String(applicant.email).trim().toLowerCase();
    const normalizedVerifiedEmail = (event.payload.verifiedEmail || "").trim().toLowerCase();

    // Reject invalid/mismatched/ambiguous email verification events BEFORE mutating sync or applicant state.
    if (event.type === "workzone.onboarding.email_verified") {
      if (event.payload.emailVerifiedViaLink !== true) {
        await tx.rollback();
        return { ok: false as const, status: 409, code: "missing_link_proof" };
      }
      if (!normalizedVerifiedEmail || normalizedVerifiedEmail !== normalizedApplicantEmail) {
        await tx.rollback();
        return { ok: false as const, status: 409, code: "identity_email_mismatch" };
      }
      if (toBoolean(applicant.banned)) {
        await tx.rollback();
        return { ok: false as const, status: 409, code: "applicant_banned" };
      }
      const hasP5Profiles = await tx.execute({
        sql: "SELECT 1 FROM sqlite_master WHERE type='table' AND name='p5_profiles' LIMIT 1",
        args: [],
      });
      if (hasP5Profiles.rows.length > 0) {
        const p5Row = await tx.execute({
          sql: "SELECT ambiguous FROM p5_profiles WHERE applicant = ? LIMIT 1",
          args: [applicantId],
        });
        if (p5Row.rows[0] && toBoolean(p5Row.rows[0].ambiguous)) {
          await tx.rollback();
          return { ok: false as const, status: 409, code: "ambiguous_identity" };
        }
      }
    }

    const syncRes = await tx.execute({
      sql: "SELECT onboarding_id, last_sequence FROM careers_onboarding_sync WHERE applicant_id = ? LIMIT 1",
      args: [applicantId],
    });
    const existingSync = syncRes.rows[0];
    // Do not let a delayed retry from a previous project replace the current review.
    if (existingSync && String(existingSync.onboarding_id) !== onboardingId) {
      const prior = await tx.execute({
        sql: "SELECT 1 FROM careers_workzone_inbox_events WHERE applicant_id=? AND onboarding_id=? LIMIT 1",
        args: [applicantId, onboardingId],
      });
      if (prior.rows.length) {
        await tx.commit();
        return { ok: true as const, status: "stale" as const };
      }
    }
    if (
      existingSync &&
      String(existingSync.onboarding_id) === onboardingId &&
      event.sequence <= Number(existingSync.last_sequence ?? 0)
    ) {
      await tx.commit();
      return { ok: true as const, status: "stale" as const };
    }

    const nowMs = Date.now();
    await tx.execute({
      sql: `INSERT INTO careers_workzone_inbox_events
            (event_id, source, applicant_id, onboarding_id, event_type, sequence, received_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [event.id, event.source, applicantId, onboardingId, event.type, event.sequence, nowMs],
    });

    await tx.execute({
      sql: `INSERT INTO careers_onboarding_sync
            (applicant_id, onboarding_id, workzone_user_id, onboarding_status, status_reason,
             target_project_id, target_project_name, target_project_role, last_sequence, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(applicant_id) DO UPDATE SET
              onboarding_id = excluded.onboarding_id,
              workzone_user_id = COALESCE(excluded.workzone_user_id, careers_onboarding_sync.workzone_user_id),
              onboarding_status = excluded.onboarding_status,
              status_reason = excluded.status_reason,
              target_project_id = CASE WHEN excluded.onboarding_id = careers_onboarding_sync.onboarding_id THEN COALESCE(excluded.target_project_id, careers_onboarding_sync.target_project_id) ELSE excluded.target_project_id END,
              target_project_name = CASE WHEN excluded.onboarding_id = careers_onboarding_sync.onboarding_id THEN COALESCE(excluded.target_project_name, careers_onboarding_sync.target_project_name) ELSE excluded.target_project_name END,
              target_project_role = CASE WHEN excluded.onboarding_id = careers_onboarding_sync.onboarding_id THEN COALESCE(excluded.target_project_role, careers_onboarding_sync.target_project_role) ELSE excluded.target_project_role END,
              last_sequence = excluded.last_sequence,
              updated_at = excluded.updated_at`,
      args: [
        applicantId,
        onboardingId,
        workzoneUserId ?? null,
        event.payload.onboardingState,
        event.payload.statusReason ?? "",
        projectId ?? null,
        event.payload.targetProjectName ?? null,
        event.payload.targetProjectRole ?? null,
        event.sequence,
        nowMs,
      ],
    });

    let emailVerifiedSynced = false;
    let alreadyVerified = false;
    if (
      event.type === "workzone.onboarding.email_verified" &&
      event.payload.emailVerifiedViaLink === true &&
      normalizedVerifiedEmail === normalizedApplicantEmail &&
      !toBoolean(applicant.banned)
    ) {
      if (!toBoolean(applicant.email_verified)) {
        const nextEligibilitySeq = Number(applicant.eligibility_sequence ?? 1) + 1;
        await tx.execute({
          sql: `UPDATE applicants
                SET email_verified = 1,
                    email_verified_at = ?,
                    eligibility_sequence = ?,
                    updated_at = ?
                WHERE id = ? AND email_verified = 0`,
          args: [nowMs, nextEligibilitySeq, nowMs, applicantId],
        });
        // Cancel any obsolete unconsumed Careers verification tokens/outbox rows so no duplicate verification is needed.
        await tx.execute({
          sql: `UPDATE email_verification_tokens
                SET consumed_at = ?
                WHERE applicant_id = ? AND consumed_at IS NULL`,
          args: [nowMs, applicantId],
        });
        await tx.execute({
          sql: `UPDATE mock_email_outbox
                SET status = 'cancelled',
                    cancelled_at = ?,
                    cancel_reason = 'verified_via_workzone_onboarding_link'
                WHERE applicant_id = ? AND kind = 'email_verification' AND status = 'queued'`,
          args: [nowMs, applicantId],
        });
        await tx.execute({
          sql: `INSERT INTO careers_outbox_events
                (id, schema_version, source, type, applicant_id, record_ids_json, sequence, occurred_at, payload_json)
                VALUES (?, ?, ?, 'careers.eligibility.updated', ?, ?, ?, ?, ?)`,
          args: [
            `evt_${crypto.randomUUID()}`,
            CAREERS_EVENT_SCHEMA_VERSION,
            CAREERS_EVENT_SOURCE,
            applicantId,
            JSON.stringify({ applicantId, onboardingId }),
            nextEligibilitySeq,
            nowMs,
            JSON.stringify({
              emailVerified: true,
              verificationSource: "workzone_onboarding_link",
            }),
          ],
        });
        emailVerifiedSynced = true;
      } else {
        alreadyVerified = true;
      }
    }

    let applicationMarkedHired = false;
    if (
      event.type === "workzone.onboarding.activated" &&
      event.payload.onboardingState === "active_assigned" &&
      applicationId
    ) {
      const updateApp = await tx.execute({
        sql: `UPDATE applications
              SET status = 'hired'
              WHERE id = ? AND applicant_id = ? AND status <> 'hired'
                AND (intake_source = 'portal' OR status = 'shortlisted')`,
        args: [applicationId, applicantId],
      });
      applicationMarkedHired = updateApp.rowsAffected > 0;
    }

    await tx.execute({
      sql: "DELETE FROM workzone_account_status_cache WHERE applicant_id = ?",
      args: [applicantId],
    });

    await tx.commit();
    return {
      ok: true as const,
      status: "applied" as const,
      emailVerifiedSynced,
      alreadyVerified,
      applicationMarkedHired,
      onboardingState: event.payload.onboardingState,
    };
  } catch (error) {
    try {
      await tx.rollback();
    } catch {
      // ignore rollback failure if already closed
    }
    throw error;
  } finally {
    tx.close();
  }
}

/**
 * Fetches onboarding sync states keyed by applicantId for Careers admin views.
 */
export async function getOnboardingSyncMap(applicantIds: string[]) {
  const unique = [...new Set(applicantIds.filter(Boolean))];
  const map = new Map<
    string,
    {
      onboardingId: string;
      status: OnboardingState;
      statusReason: string;
      targetProjectName: string | null;
      targetProjectRole: string | null;
      workzoneUserId: string | null;
    }
  >();
  if (!unique.length) return map;

  const placeholders = unique.map(() => "?").join(",");
  const res = await db().$client.execute({
    sql: `SELECT applicant_id, onboarding_id, onboarding_status, status_reason,
                 target_project_name, target_project_role, workzone_user_id
          FROM careers_onboarding_sync
          WHERE applicant_id IN (${placeholders})`,
    args: unique,
  });
  for (const row of res.rows) {
    const status = String(row.onboarding_status);
    if ((ONBOARDING_STATES as readonly string[]).includes(status)) {
      map.set(String(row.applicant_id), {
        onboardingId: String(row.onboarding_id),
        status: status as OnboardingState,
        statusReason: String(row.status_reason || ""),
        targetProjectName:
          typeof row.target_project_name === "string" ? row.target_project_name : null,
        targetProjectRole:
          typeof row.target_project_role === "string" ? row.target_project_role : null,
        workzoneUserId:
          typeof row.workzone_user_id === "string" ? row.workzone_user_id : null,
      });
    }
  }
  return map;
}

/**
 * Authenticated server-to-server proxy from Careers Admin to Workzone's
 * `/api/v1/recruitment/*` endpoints. Fails closed when unconfigured.
 */
export async function fetchWorkzoneRecruitmentProxy(
  path: string,
  method: "GET" | "POST",
  actorId: string,
  body?: unknown,
): Promise<{ ok: true; status: number; data: unknown } | { ok: false; status: number; error: string }> {
  const origin = parsePeerOrigin(process.env.WORKZONE_ORIGIN);
  const token = process.env.WORKZONE_CAREERS_SERVICE_TOKEN?.trim();
  if (!origin || !token || token.length < 24) {
    return {
      ok: false,
      status: 503,
      error: "Workzone recruitment service is not configured.",
    };
  }
  const safePath = path.startsWith("/") ? path : `/${path}`;
  if (!safePath.startsWith("/api/v1/recruitment/")) {
    return { ok: false, status: 400, error: "Invalid recruitment proxy path." };
  }
  try {
    const res = await fetch(`${origin}${safePath}`, {
      method,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        // Workzone requires its canonical origin on POST in addition to service auth.
        ...(method === "POST" ? { Origin: origin } : {}),
        "x-aces-service": "careers",
        "x-aces-actor-id": actorId,
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        data && typeof data === "object" && "error" in data && typeof data.error === "string"
          ? data.error
          : "Workzone rejected the recruitment request.";
      return { ok: false, status: res.status, error: msg };
    }
    return { ok: true, status: res.status, data };
  } catch {
    return {
      ok: false,
      status: 503,
      error: "Workzone recruitment service is currently unavailable.",
    };
  }
}
