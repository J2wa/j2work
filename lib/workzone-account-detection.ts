import { randomUUID } from "node:crypto";
import { inArray, or } from "drizzle-orm";
import { z } from "zod";
import { resolveConsentState } from "./consent";
import { db } from "./db";
import { recruiterAuditLog, workzoneAccountStatusCache } from "./db/schema";
import { fetchWorkzoneRecruitmentProxy } from "./unified-recruitment";
import {
  WORKZONE_ACCOUNT_STATUSES,
  WORKZONE_ACCOUNT_STATUS_LABELS,
  countWorkzoneStatuses,
  normalizeEmail,
  type WorkzoneAccountDetectionItem,
  type WorkzoneAccountStatus,
  type WorkzoneAccountStatusResponse,
  type WorkzoneAccountSummary,
} from "./workzone-account-status-shared";

const targetSchema = z.strictObject({
  key: z.string().trim().min(1).max(160),
  applicantId: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_-]{1,100}$/)
    .nullable()
    .optional(),
  email: z.string().max(254).nullable().optional(),
});

export const accountStatusCheckSchema = z.strictObject({
  source: z.enum(["applications", "talent_bench", "recruiter_contacts"]),
  mode: z.enum(["auto", "manual", "batch"]).optional().default("auto"),
  targets: z.array(targetSchema).min(1).max(100),
});

export const linkEmployeeRequestSchema = z.strictObject({
  applicantId: z.string().trim().regex(/^[a-zA-Z0-9_-]{1,100}$/),
  employeeId: z.string().trim().min(1).max(100),
  employeeName: z.string().min(1).max(250),
  confirmed: z.literal(true),
});

const workzoneAccountSummarySchema = z.object({
  workzoneUserId: z.string(),
  displayName: z.string(),
  maskedEmail: z.string(),
  accountActive: z.boolean(),
  hasLoginCredentials: z.boolean(),
  role: z.literal("EMPLOYEE"),
  onboardingStatus: z.string().nullable(),
  onboardingId: z.string().nullable(),
  assignedProjectCount: z.number().int().nonnegative(),
  assignedProjects: z.array(
    z.object({
      projectId: z.string(),
      name: z.string(),
      role: z.string(),
    }),
  ),
  signedContractCount: z.number().int().nonnegative(),
  unsignedContractCount: z.number().int().nonnegative(),
  linkReviewEligible: z.boolean(),
});

const workzoneBatchResponseSchema = z.object({
  batchId: z.string(),
  checkedAt: z.string(),
  items: z.array(
    z.object({
      key: z.string(),
      applicantId: z.string().nullable(),
      status: z.enum(WORKZONE_ACCOUNT_STATUSES),
      statusLabel: z.string(),
      reasonCode: z.string(),
      verifiedBinding: z.boolean(),
      canOnboardNew: z.boolean(),
      canReviewExisting: z.boolean(),
      workzoneAccount: workzoneAccountSummarySchema.nullable(),
    }),
  ),
});

type AuthoritativeApplicant = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  consentCurrent: boolean;
  banned: boolean;
  ambiguousIdentity: boolean;
  shortlistedApplicationId: string | null;
};

function toBool(v: unknown): boolean {
  return v === true || v === 1 || v === "1";
}

function toDate(v: unknown): Date | null {
  const num = Number(v);
  return Number.isFinite(num) && num > 0 ? new Date(num) : null;
}

async function recordRecruitmentAudit(
  actorId: string,
  action: string,
  recordId: string,
  targetApplicantId: string | null,
  outcome: string,
): Promise<void> {
  await db().insert(recruiterAuditLog).values({
    id: `aud_${randomUUID()}`,
    actorId,
    action,
    recordId: recordId.slice(0, 120),
    targetApplicantId,
    outcome: outcome.slice(0, 1000),
    createdAt: new Date(),
  });
}

async function loadAuthoritativeApplicantsById(
  ids: string[],
): Promise<Map<string, AuthoritativeApplicant>> {
  const unique = [...new Set(ids.filter(Boolean))];
  const map = new Map<string, AuthoritativeApplicant>();
  if (!unique.length) return map;

  const placeholders = unique.map(() => "?").join(",");
  const res = await db().$client.execute({
    sql: `SELECT a.id, a.full_name, a.email, a.email_verified, a.banned,
                 a.talent_pool_opt_in, a.talent_pool_consent_status,
                 a.talent_pool_consent_version, a.talent_pool_consent_decided_at,
                 a.talent_pool_withdrawn_at,
                 coalesce(p.ambiguous, 0) AS ambiguous_identity,
                 (SELECT x.id FROM applications x
                  WHERE x.applicant_id = a.id AND x.status = 'shortlisted'
                  ORDER BY x.submitted_at DESC, x.id DESC
                  LIMIT 1) AS shortlisted_application_id
          FROM applicants a
          LEFT JOIN p5_profiles p ON p.applicant = a.id
          WHERE a.id IN (${placeholders})`,
    args: unique,
  });

  for (const row of res.rows) {
    const consent = resolveConsentState({
      talentPoolOptIn: toBool(row.talent_pool_opt_in),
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
    const id = String(row.id);
    map.set(id, {
      id,
      name: String(row.full_name || ""),
      email: normalizeEmail(String(row.email || "")),
      emailVerified: toBool(row.email_verified),
      consentCurrent: consent.current,
      banned: toBool(row.banned),
      ambiguousIdentity: toBool(row.ambiguous_identity),
      shortlistedApplicationId:
        typeof row.shortlisted_application_id === "string"
          ? row.shortlisted_application_id
          : null,
    });
  }
  return map;
}

async function loadAuthoritativeApplicantsByEmail(
  emails: string[],
): Promise<Map<string, AuthoritativeApplicant[]>> {
  const unique = [...new Set(emails.filter(Boolean).map(normalizeEmail))];
  const map = new Map<string, AuthoritativeApplicant[]>();
  if (!unique.length) return map;

  const placeholders = unique.map(() => "?").join(",");
  const res = await db().$client.execute({
    sql: `SELECT a.id, a.full_name, a.email, a.email_verified, a.banned,
                 a.talent_pool_opt_in, a.talent_pool_consent_status,
                 a.talent_pool_consent_version, a.talent_pool_consent_decided_at,
                 a.talent_pool_withdrawn_at,
                 coalesce(p.ambiguous, 0) AS ambiguous_identity,
                 (SELECT x.id FROM applications x
                  WHERE x.applicant_id = a.id AND x.status = 'shortlisted'
                  ORDER BY x.submitted_at DESC, x.id DESC
                  LIMIT 1) AS shortlisted_application_id
          FROM applicants a
          LEFT JOIN p5_profiles p ON p.applicant = a.id
          WHERE lower(trim(a.email)) IN (${placeholders})`,
    args: unique,
  });

  for (const row of res.rows) {
    const email = normalizeEmail(String(row.email || ""));
    const consent = resolveConsentState({
      talentPoolOptIn: toBool(row.talent_pool_opt_in),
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
    const entry: AuthoritativeApplicant = {
      id: String(row.id),
      name: String(row.full_name || ""),
      email,
      emailVerified: toBool(row.email_verified),
      consentCurrent: consent.current,
      banned: toBool(row.banned),
      ambiguousIdentity: toBool(row.ambiguous_identity),
      shortlistedApplicationId:
        typeof row.shortlisted_application_id === "string"
          ? row.shortlisted_application_id
          : null,
    };
    const list = map.get(email) ?? [];
    list.push(entry);
    map.set(email, list);
  }
  return map;
}

async function loadRecruiterContactEmails(emails: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(emails.filter(Boolean).map(normalizeEmail))];
  const map = new Map<string, string>();
  if (!unique.length) return map;

  const placeholders = unique.map(() => "?").join(",");
  const res = await db().$client.execute({
    sql: `SELECT email, full_name FROM recruiter_contacts
          WHERE lower(trim(email)) IN (${placeholders})`,
    args: unique,
  });
  for (const row of res.rows) {
    map.set(normalizeEmail(String(row.email || "")), String(row.full_name || ""));
  }
  return map;
}

function unavailableItem(
  key: string,
  meta: {
    applicantId: string | null;
    applicantName: string | null;
    applicantEmail: string | null;
    emailVerified: boolean;
    consentCurrent: boolean;
    banned: boolean;
    shortlistedApplicationId: string | null;
  },
  reasonCode = "lookup_unavailable",
): WorkzoneAccountDetectionItem {
  const status: WorkzoneAccountStatus = "ambiguous_or_unavailable";
  return {
    key,
    applicantId: meta.applicantId,
    applicantName: meta.applicantName,
    applicantEmail: meta.applicantEmail,
    emailVerified: meta.emailVerified,
    consentCurrent: meta.consentCurrent,
    banned: meta.banned,
    shortlistedApplicationId: meta.shortlistedApplicationId,
    status,
    statusLabel: WORKZONE_ACCOUNT_STATUS_LABELS[status],
    reasonCode,
    verifiedBinding: false,
    canOnboardNew: false,
    canReviewExisting: false,
    workzoneAccount: null,
  };
}

const TRANSIENT_FAILURE_REASON_CODES = new Set([
  "lookup_unavailable",
  "invalid_lookup_input",
  "invalid_response",
]);

function makeWorkzoneCacheKey(
  applicantId: string | null,
  normalizedEmail: string | null,
): string | null {
  if (applicantId) return `applicant:${applicantId}`;
  if (normalizedEmail) return `email:${normalizeEmail(normalizedEmail)}`;
  return null;
}

function isPersistableWorkzoneResult(
  status: WorkzoneAccountStatus,
  reasonCode: string,
): boolean {
  return !(
    status === "ambiguous_or_unavailable" &&
    TRANSIENT_FAILURE_REASON_CODES.has(reasonCode)
  );
}

function parseCachedWorkzoneAccount(
  raw: string | null,
): WorkzoneAccountSummary | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const validated = workzoneAccountSummarySchema.safeParse(parsed);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

type CachedWorkzoneRow = typeof workzoneAccountStatusCache.$inferSelect;

async function loadCacheRowsByKeys(
  cacheKeys: string[],
): Promise<Map<string, CachedWorkzoneRow>> {
  const unique = [...new Set(cacheKeys.filter(Boolean))];
  const map = new Map<string, CachedWorkzoneRow>();
  if (!unique.length) return map;

  const CHUNK = 100;
  for (let i = 0; i < unique.length; i += CHUNK) {
    const slice = unique.slice(i, i + CHUNK);
    const rows = await db()
      .select()
      .from(workzoneAccountStatusCache)
      .where(inArray(workzoneAccountStatusCache.cacheKey, slice));
    for (const row of rows) {
      map.set(row.cacheKey, row);
    }
  }
  return map;
}

function cacheMatchesEmail(
  cached: CachedWorkzoneRow,
  applicantEmail: string | null,
): boolean {
  if (cached.normalizedEmail && applicantEmail) {
    return normalizeEmail(cached.normalizedEmail) === normalizeEmail(applicantEmail);
  }
  return true;
}

async function persistWorkzoneDetectionResults(
  actorId: string,
  checkedAtIso: string,
  entries: Array<{
    applicantId: string | null;
    normalizedEmail: string | null;
    status: WorkzoneAccountStatus;
    reasonCode: string;
    verifiedBinding: boolean;
    canOnboardNew: boolean;
    canReviewExisting: boolean;
    workzoneAccount: WorkzoneAccountSummary | null;
  }>,
): Promise<void> {
  const checkedMs = Date.parse(checkedAtIso);
  const checkedAt = Number.isFinite(checkedMs) ? new Date(checkedMs) : new Date();
  const updatedAt = new Date();

  const seen = new Set<string>();
  for (const entry of entries) {
    if (!isPersistableWorkzoneResult(entry.status, entry.reasonCode)) continue;
    const normalizedEmail = entry.normalizedEmail
      ? normalizeEmail(entry.normalizedEmail)
      : null;
    const cacheKey = makeWorkzoneCacheKey(entry.applicantId, normalizedEmail);
    if (!cacheKey || seen.has(cacheKey)) continue;
    seen.add(cacheKey);

    const values = {
      cacheKey,
      applicantId: entry.applicantId,
      normalizedEmail,
      status: entry.status,
      reasonCode: entry.reasonCode,
      verifiedBinding: entry.verifiedBinding,
      canOnboardNew: entry.canOnboardNew,
      canReviewExisting: entry.canReviewExisting,
      workzoneAccountJson: entry.workzoneAccount
        ? JSON.stringify(entry.workzoneAccount)
        : null,
      checkedBy: actorId,
      checkedAt,
      updatedAt,
    };

    await db()
      .insert(workzoneAccountStatusCache)
      .values(values)
      .onConflictDoUpdate({
        target: workzoneAccountStatusCache.cacheKey,
        set: {
          applicantId: values.applicantId,
          normalizedEmail: values.normalizedEmail,
          status: values.status,
          reasonCode: values.reasonCode,
          verifiedBinding: values.verifiedBinding,
          canOnboardNew: values.canOnboardNew,
          canReviewExisting: values.canReviewExisting,
          workzoneAccountJson: values.workzoneAccountJson,
          checkedBy: values.checkedBy,
          checkedAt: values.checkedAt,
          updatedAt: values.updatedAt,
        },
      });
  }
}

export async function invalidateWorkzoneAccountCache(params: {
  applicantIds?: string[];
  emails?: string[];
}): Promise<void> {
  const ids = [...new Set((params.applicantIds ?? []).filter(Boolean))];
  const emails = [
    ...new Set((params.emails ?? []).filter(Boolean).map(normalizeEmail)),
  ];
  const conditions = [];
  if (ids.length) {
    conditions.push(inArray(workzoneAccountStatusCache.applicantId, ids));
    conditions.push(
      inArray(
        workzoneAccountStatusCache.cacheKey,
        ids.map((id) => `applicant:${id}`),
      ),
    );
  }
  if (emails.length) {
    conditions.push(inArray(workzoneAccountStatusCache.normalizedEmail, emails));
    conditions.push(
      inArray(
        workzoneAccountStatusCache.cacheKey,
        emails.map((email) => `email:${email}`),
      ),
    );
  }
  if (!conditions.length) return;
  await db()
    .delete(workzoneAccountStatusCache)
    .where(or(...conditions));
}

function hydrateCachedDetectionItem(
  key: string,
  meta: {
    applicantId: string | null;
    applicantName: string | null;
    applicantEmail: string | null;
    emailVerified: boolean;
    consentCurrent: boolean;
    banned: boolean;
    shortlistedApplicationId: string | null;
  },
  cached: CachedWorkzoneRow,
): WorkzoneAccountDetectionItem {
  return {
    key,
    applicantId: meta.applicantId,
    applicantName: meta.applicantName,
    applicantEmail: meta.applicantEmail,
    emailVerified: meta.emailVerified,
    consentCurrent: meta.consentCurrent,
    banned: meta.banned,
    shortlistedApplicationId: meta.shortlistedApplicationId,
    status: cached.status,
    statusLabel: WORKZONE_ACCOUNT_STATUS_LABELS[cached.status],
    reasonCode: cached.reasonCode,
    verifiedBinding: cached.verifiedBinding,
    canOnboardNew: cached.canOnboardNew,
    canReviewExisting: cached.canReviewExisting,
    workzoneAccount: parseCachedWorkzoneAccount(cached.workzoneAccountJson),
  };
}

export async function loadSavedWorkzoneAccountStatuses(
  targets: Array<{ key: string; applicantId?: string | null; email?: string | null }>,
): Promise<{
  itemsByKey: Record<string, WorkzoneAccountDetectionItem>;
  latestCheckedAt: string | null;
}> {
  if (!targets.length) {
    return { itemsByKey: {}, latestCheckedAt: null };
  }

  const applicantIds = targets
    .map((t) => t.applicantId ?? null)
    .filter((v): v is string => Boolean(v));
  const emailTargets = targets
    .filter((t) => !t.applicantId && t.email)
    .map((t) => normalizeEmail(t.email!));

  const [byId, byEmail] = await Promise.all([
    loadAuthoritativeApplicantsById(applicantIds),
    loadAuthoritativeApplicantsByEmail(emailTargets),
  ]);

  const resolvedTargets: Array<{
    key: string;
    cacheKey: string;
    meta: {
      applicantId: string | null;
      applicantName: string | null;
      applicantEmail: string | null;
      emailVerified: boolean;
      consentCurrent: boolean;
      banned: boolean;
      shortlistedApplicationId: string | null;
    };
  }> = [];

  for (const target of targets) {
    if (target.applicantId) {
      const a = byId.get(target.applicantId);
      if (!a) continue;
      const cacheKey = makeWorkzoneCacheKey(a.id, a.email);
      if (!cacheKey) continue;
      resolvedTargets.push({
        key: target.key,
        cacheKey,
        meta: {
          applicantId: a.id,
          applicantName: a.name,
          applicantEmail: a.email,
          emailVerified: a.emailVerified,
          consentCurrent: a.consentCurrent,
          banned: a.banned,
          shortlistedApplicationId: a.shortlistedApplicationId,
        },
      });
      continue;
    }

    const normalized = target.email ? normalizeEmail(target.email) : "";
    if (!normalized) continue;
    const matched = byEmail.get(normalized) ?? [];
    if (matched.length === 1) {
      const a = matched[0];
      const cacheKey = makeWorkzoneCacheKey(a.id, a.email);
      if (!cacheKey) continue;
      resolvedTargets.push({
        key: target.key,
        cacheKey,
        meta: {
          applicantId: a.id,
          applicantName: a.name,
          applicantEmail: a.email,
          emailVerified: a.emailVerified,
          consentCurrent: a.consentCurrent,
          banned: a.banned,
          shortlistedApplicationId: a.shortlistedApplicationId,
        },
      });
    } else if (matched.length === 0) {
      const cacheKey = makeWorkzoneCacheKey(null, normalized);
      if (!cacheKey) continue;
      resolvedTargets.push({
        key: target.key,
        cacheKey,
        meta: {
          applicantId: null,
          applicantName: null,
          applicantEmail: normalized,
          emailVerified: false,
          consentCurrent: false,
          banned: false,
          shortlistedApplicationId: null,
        },
      });
    }
  }

  const cachedMap = await loadCacheRowsByKeys(
    resolvedTargets.map((r) => r.cacheKey),
  );
  const itemsByKey: Record<string, WorkzoneAccountDetectionItem> = {};
  let latestMs = 0;

  for (const target of resolvedTargets) {
    const cached = cachedMap.get(target.cacheKey);
    if (!cached) continue;
    if (!cacheMatchesEmail(cached, target.meta.applicantEmail)) continue;
    if (!isPersistableWorkzoneResult(cached.status, cached.reasonCode)) continue;
    itemsByKey[target.key] = hydrateCachedDetectionItem(
      target.key,
      target.meta,
      cached,
    );
    const ms = cached.checkedAt.getTime();
    if (Number.isFinite(ms) && ms > latestMs) latestMs = ms;
  }

  return {
    itemsByKey,
    latestCheckedAt: latestMs > 0 ? new Date(latestMs).toISOString() : null,
  };
}

export async function checkWorkzoneAccountStatuses(
  actorId: string,
  rawInput: unknown,
): Promise<WorkzoneAccountStatusResponse> {
  const parsed = accountStatusCheckSchema.parse(rawInput);

  const applicantIds = parsed.targets
    .map((t) => t.applicantId ?? null)
    .filter((v): v is string => Boolean(v));
  const emailTargets = parsed.targets
    .filter((t) => !t.applicantId && t.email)
    .map((t) => normalizeEmail(t.email!));

  const [byId, byEmail, contactNames] = await Promise.all([
    loadAuthoritativeApplicantsById(applicantIds),
    loadAuthoritativeApplicantsByEmail(emailTargets),
    parsed.source === "recruiter_contacts"
      ? loadRecruiterContactEmails(emailTargets)
      : Promise.resolve(new Map<string, string>()),
  ]);

  type ResolvedMeta = {
    key: string;
    applicantId: string | null;
    applicantName: string | null;
    applicantEmail: string | null;
    emailVerified: boolean;
    consentCurrent: boolean;
    banned: boolean;
    ambiguousIdentity: boolean;
    shortlistedApplicationId: string | null;
    valid: boolean;
  };

  const resolvedMeta = new Map<string, ResolvedMeta>();
  const proxyItems: Array<{
    key: string;
    applicantId: string | null;
    email: string | null;
    careersAmbiguousIdentity: boolean;
  }> = [];

  for (const target of parsed.targets) {
    if (target.applicantId) {
      const authRow = byId.get(target.applicantId);
      if (!authRow) {
        resolvedMeta.set(target.key, {
          key: target.key,
          applicantId: target.applicantId,
          applicantName: null,
          applicantEmail: null,
          emailVerified: false,
          consentCurrent: false,
          banned: false,
          ambiguousIdentity: false,
          shortlistedApplicationId: null,
          valid: false,
        });
        continue;
      }
      resolvedMeta.set(target.key, {
        key: target.key,
        applicantId: authRow.id,
        applicantName: authRow.name,
        applicantEmail: authRow.email,
        emailVerified: authRow.emailVerified,
        consentCurrent: authRow.consentCurrent,
        banned: authRow.banned,
        ambiguousIdentity: authRow.ambiguousIdentity,
        shortlistedApplicationId: authRow.shortlistedApplicationId,
        valid: true,
      });
      proxyItems.push({
        key: target.key,
        applicantId: authRow.id,
        email: authRow.email,
        careersAmbiguousIdentity: authRow.ambiguousIdentity,
      });
      continue;
    }

    const normalized = target.email ? normalizeEmail(target.email) : "";
    if (!normalized || !z.string().email().safeParse(normalized).success) {
      resolvedMeta.set(target.key, {
        key: target.key,
        applicantId: null,
        applicantName: null,
        applicantEmail: null,
        emailVerified: false,
        consentCurrent: false,
        banned: false,
        ambiguousIdentity: false,
        shortlistedApplicationId: null,
        valid: false,
      });
      continue;
    }

    const matchedApplicants = byEmail.get(normalized) ?? [];
    if (matchedApplicants.length > 1) {
      resolvedMeta.set(target.key, {
        key: target.key,
        applicantId: null,
        applicantName: contactNames.get(normalized) ?? null,
        applicantEmail: normalized,
        emailVerified: false,
        consentCurrent: false,
        banned: false,
        ambiguousIdentity: true,
        shortlistedApplicationId: null,
        valid: true,
      });
      proxyItems.push({
        key: target.key,
        applicantId: null,
        email: normalized,
        careersAmbiguousIdentity: true,
      });
      continue;
    }

    if (matchedApplicants.length === 1) {
      const a = matchedApplicants[0];
      resolvedMeta.set(target.key, {
        key: target.key,
        applicantId: a.id,
        applicantName: a.name,
        applicantEmail: a.email,
        emailVerified: a.emailVerified,
        consentCurrent: a.consentCurrent,
        banned: a.banned,
        ambiguousIdentity: a.ambiguousIdentity,
        shortlistedApplicationId: a.shortlistedApplicationId,
        valid: true,
      });
      proxyItems.push({
        key: target.key,
        applicantId: a.id,
        email: a.email,
        careersAmbiguousIdentity: a.ambiguousIdentity,
      });
      continue;
    }

    const contactName = contactNames.get(normalized) ?? null;
    if (parsed.source === "recruiter_contacts" && !contactNames.has(normalized)) {
      resolvedMeta.set(target.key, {
        key: target.key,
        applicantId: null,
        applicantName: null,
        applicantEmail: null,
        emailVerified: false,
        consentCurrent: false,
        banned: false,
        ambiguousIdentity: false,
        shortlistedApplicationId: null,
        valid: false,
      });
      continue;
    }

    resolvedMeta.set(target.key, {
      key: target.key,
      applicantId: null,
      applicantName: contactName,
      applicantEmail: normalized,
      emailVerified: false,
      consentCurrent: false,
      banned: false,
      ambiguousIdentity: false,
      shortlistedApplicationId: null,
      valid: true,
    });
    proxyItems.push({
      key: target.key,
      applicantId: null,
      email: normalized,
      careersAmbiguousIdentity: false,
    });
  }

  const singleApplicantId =
    parsed.targets.length === 1
      ? (resolvedMeta.get(parsed.targets[0].key)?.applicantId ?? null)
      : null;

  if (!proxyItems.length) {
    const fallbackBatchId = `wzdet_${randomUUID()}`;
    const checkedAt = new Date().toISOString();
    const items = parsed.targets.map((t) =>
      unavailableItem(
        t.key,
        resolvedMeta.get(t.key) ?? {
          applicantId: null,
          applicantName: null,
          applicantEmail: null,
          emailVerified: false,
          consentCurrent: false,
          banned: false,
          shortlistedApplicationId: null,
        },
        "invalid_lookup_input",
      ),
    );
    const counts = countWorkzoneStatuses(items);
    await recordRecruitmentAudit(
      actorId,
      "workzone_account_status_check",
      fallbackBatchId,
      singleApplicantId,
      JSON.stringify({
        mode: parsed.mode,
        source: parsed.source,
        requestedCount: parsed.targets.length,
        lookupAvailable: false,
        counts,
      }),
    );
    return {
      batchId: fallbackBatchId,
      checkedAt,
      lookupAvailable: false,
      error: "No valid applicant or recruiter contact records to verify.",
      counts,
      items,
    };
  }

  const cachedResultsByKey = new Map<string, WorkzoneAccountDetectionItem>();
  let uncachedProxyItems = proxyItems;
  let latestCachedMs = 0;

  if (parsed.mode === "auto") {
    const candidateCacheKeys: string[] = [];
    for (const p of proxyItems) {
      const ck = makeWorkzoneCacheKey(p.applicantId, p.email);
      if (ck) candidateCacheKeys.push(ck);
    }
    const cacheMap = await loadCacheRowsByKeys(candidateCacheKeys);
    uncachedProxyItems = [];
    for (const p of proxyItems) {
      const meta = resolvedMeta.get(p.key)!;
      const ck = makeWorkzoneCacheKey(meta.applicantId, meta.applicantEmail);
      const cached = ck ? cacheMap.get(ck) : undefined;
      if (
        cached &&
        cacheMatchesEmail(cached, meta.applicantEmail) &&
        isPersistableWorkzoneResult(cached.status, cached.reasonCode)
      ) {
        cachedResultsByKey.set(
          p.key,
          hydrateCachedDetectionItem(p.key, meta, cached),
        );
        const ms = cached.checkedAt.getTime();
        if (Number.isFinite(ms) && ms > latestCachedMs) latestCachedMs = ms;
      } else {
        uncachedProxyItems.push(p);
      }
    }

    if (uncachedProxyItems.length === 0) {
      const checkedAt =
        latestCachedMs > 0
          ? new Date(latestCachedMs).toISOString()
          : new Date().toISOString();
      const items = parsed.targets.map((t) => {
        const meta = resolvedMeta.get(t.key)!;
        if (!meta.valid) return unavailableItem(t.key, meta, "invalid_lookup_input");
        return (
          cachedResultsByKey.get(t.key) ??
          unavailableItem(t.key, meta, "lookup_unavailable")
        );
      });
      const counts = countWorkzoneStatuses(items);
      await recordRecruitmentAudit(
        actorId,
        "workzone_account_status_check",
        "cached",
        singleApplicantId,
        JSON.stringify({
          mode: parsed.mode,
          source: parsed.source,
          requestedCount: parsed.targets.length,
          lookupAvailable: true,
          cachedHits: cachedResultsByKey.size,
          liveChecked: 0,
          counts,
        }),
      );
      return {
        batchId: "cached",
        checkedAt,
        lookupAvailable: true,
        counts,
        items,
      };
    }
  }

  const proxied = await fetchWorkzoneRecruitmentProxy(
    "/api/v1/recruitment/account-status/batch",
    "POST",
    actorId,
    {
      items: uncachedProxyItems,
      mode: parsed.mode,
      source: parsed.source,
    },
  );

  if (!proxied.ok) {
    const fallbackBatchId = `wzdet_${randomUUID()}`;
    const checkedAt = new Date().toISOString();
    const items = parsed.targets.map((t) => {
      const meta = resolvedMeta.get(t.key)!;
      if (!meta.valid) return unavailableItem(t.key, meta, "invalid_lookup_input");
      const cached = cachedResultsByKey.get(t.key);
      if (cached) return cached;
      return unavailableItem(t.key, meta, "lookup_unavailable");
    });
    const counts = countWorkzoneStatuses(items);
    await recordRecruitmentAudit(
      actorId,
      "workzone_account_status_check",
      fallbackBatchId,
      singleApplicantId,
      JSON.stringify({
        mode: parsed.mode,
        source: parsed.source,
        requestedCount: parsed.targets.length,
        lookupAvailable: false,
        cachedHits: cachedResultsByKey.size,
        liveChecked: uncachedProxyItems.length,
        errorStatus: proxied.status,
        counts,
      }),
    );
    return {
      batchId: fallbackBatchId,
      checkedAt,
      lookupAvailable: false,
      error: proxied.error || "Unable to verify Workzone account status.",
      counts,
      items,
    };
  }

  const validated = workzoneBatchResponseSchema.safeParse(proxied.data);
  if (!validated.success) {
    const fallbackBatchId = `wzdet_${randomUUID()}`;
    const checkedAt = new Date().toISOString();
    const items = parsed.targets.map((t) => {
      const meta = resolvedMeta.get(t.key)!;
      if (!meta.valid) return unavailableItem(t.key, meta, "invalid_lookup_input");
      const cached = cachedResultsByKey.get(t.key);
      if (cached) return cached;
      return unavailableItem(t.key, meta, "invalid_response");
    });
    const counts = countWorkzoneStatuses(items);
    await recordRecruitmentAudit(
      actorId,
      "workzone_account_status_check",
      fallbackBatchId,
      singleApplicantId,
      JSON.stringify({
        mode: parsed.mode,
        source: parsed.source,
        requestedCount: parsed.targets.length,
        lookupAvailable: false,
        cachedHits: cachedResultsByKey.size,
        liveChecked: uncachedProxyItems.length,
        errorStatus: "invalid_response",
        counts,
      }),
    );
    return {
      batchId: fallbackBatchId,
      checkedAt,
      lookupAvailable: false,
      error: "Unable to validate Workzone account verification response.",
      counts,
      items,
    };
  }

  const byKey = new Map(validated.data.items.map((item) => [item.key, item]));
  const toPersist: Array<{
    applicantId: string | null;
    normalizedEmail: string | null;
    status: WorkzoneAccountStatus;
    reasonCode: string;
    verifiedBinding: boolean;
    canOnboardNew: boolean;
    canReviewExisting: boolean;
    workzoneAccount: WorkzoneAccountSummary | null;
  }> = [];

  const items: WorkzoneAccountDetectionItem[] = parsed.targets.map((t) => {
    const meta = resolvedMeta.get(t.key)!;
    if (!meta.valid) {
      return unavailableItem(t.key, meta, "invalid_lookup_input");
    }
    const cached = cachedResultsByKey.get(t.key);
    if (cached) return cached;
    const found = byKey.get(t.key);
    if (!found) {
      return unavailableItem(t.key, meta, "lookup_unavailable");
    }
    toPersist.push({
      applicantId: meta.applicantId,
      normalizedEmail: meta.applicantEmail,
      status: found.status,
      reasonCode: found.reasonCode,
      verifiedBinding: found.verifiedBinding,
      canOnboardNew: found.canOnboardNew,
      canReviewExisting: found.canReviewExisting,
      workzoneAccount: found.workzoneAccount,
    });
    return {
      key: t.key,
      applicantId: meta.applicantId,
      applicantName: meta.applicantName,
      applicantEmail: meta.applicantEmail,
      emailVerified: meta.emailVerified,
      consentCurrent: meta.consentCurrent,
      banned: meta.banned,
      shortlistedApplicationId: meta.shortlistedApplicationId,
      status: found.status,
      statusLabel: WORKZONE_ACCOUNT_STATUS_LABELS[found.status],
      reasonCode: found.reasonCode,
      verifiedBinding: found.verifiedBinding,
      canOnboardNew: found.canOnboardNew,
      canReviewExisting: found.canReviewExisting,
      workzoneAccount: found.workzoneAccount,
    };
  });

  if (toPersist.length > 0) {
    await persistWorkzoneDetectionResults(
      actorId,
      validated.data.checkedAt,
      toPersist,
    );
  }

  const counts = countWorkzoneStatuses(items);
  await recordRecruitmentAudit(
    actorId,
    "workzone_account_status_check",
    validated.data.batchId,
    singleApplicantId,
    JSON.stringify({
      mode: parsed.mode,
      source: parsed.source,
      requestedCount: parsed.targets.length,
      lookupAvailable: true,
      cachedHits: cachedResultsByKey.size,
      liveChecked: uncachedProxyItems.length,
      counts,
    }),
  );

  return {
    batchId: validated.data.batchId,
    checkedAt: validated.data.checkedAt,
    lookupAvailable: true,
    counts,
    items,
  };
}

export async function approveWorkzoneAccountLink(
  actorId: string,
  rawInput: unknown,
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  const parsed = linkEmployeeRequestSchema.parse(rawInput);
  const byId = await loadAuthoritativeApplicantsById([parsed.applicantId]);
  const applicant = byId.get(parsed.applicantId);
  if (!applicant) {
    await recordRecruitmentAudit(
      actorId,
      "workzone_existing_account_link",
      parsed.applicantId,
      parsed.applicantId,
      "rejected:applicant_not_found",
    );
    return { ok: false, status: 404, error: "Applicant account not found." };
  }

  const proxied = await fetchWorkzoneRecruitmentProxy(
    "/api/v1/recruitment/link-employee",
    "POST",
    actorId,
    {
      applicantId: applicant.id,
      applicantName: applicant.name,
      employeeId: parsed.employeeId,
      employeeName: parsed.employeeName,
      email: applicant.email,
      confirmed: true,
    },
  );

  if (proxied.ok) {
    await invalidateWorkzoneAccountCache({
      applicantIds: [applicant.id],
      emails: [applicant.email],
    }).catch(() => undefined);
  }

  await recordRecruitmentAudit(
    actorId,
    "workzone_existing_account_link",
    applicant.id,
    applicant.id,
    proxied.ok ? `approved:${parsed.employeeId}` : `rejected:${proxied.status}`,
  );

  if (!proxied.ok) {
    return { ok: false, status: proxied.status, error: proxied.error };
  }
  return { ok: true, data: proxied.data };
}

export async function auditOnboardingDecision(
  actorId: string,
  action: "workzone_onboarding_preview" | "workzone_onboarding_confirm",
  recordId: string,
  targetApplicantId: string | null,
  details: Record<string, unknown>,
): Promise<void> {
  await recordRecruitmentAudit(
    actorId,
    action,
    recordId,
    targetApplicantId,
    JSON.stringify(details),
  );
}
