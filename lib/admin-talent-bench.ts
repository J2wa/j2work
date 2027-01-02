import { desc, eq, inArray } from "drizzle-orm";
import { hasProfilePhoto } from "./assessment-gates";
import {
  getSpecialistDetail,
  type SpecialistBenchRow,
} from "./admin-specialists";
import {
  type CalibrationDomain,
  type QualityTier,
} from "./calibration-catalog";
import { parseStringListJson, resolveConsentState } from "./consent";
import { db } from "./db";
import {
  applications,
  calibrationAttempts,
  domainExpertProofFiles,
  domainExpertProofs,
  jobs,
  specialistProfiles,
  user,
} from "./db/schema";
import { isEmailVerificationEnabled } from "./p3-flags";
import {
  buildApplicantPassport,
  type ApplicantPassport,
  type PassportProofSummary,
} from "./passport";
import { parseInterestedRoles } from "./role-catalog";

export type TalentBenchStatusFilter =
  | "passport_ready"
  | "pod_ready"
  | "pending_proof"
  | "opted_in"
  | "calibrated";

export interface AdminTalentBenchFilters {
  q?: string;
  domain?: CalibrationDomain;
  tier?: QualityTier;
  status?: TalentBenchStatusFilter;
}

export interface AdminTalentBenchSummary {
  totalAccounts: number;
  passportReadyCount: number;
  podReadyCount: number;
  pendingProofAccounts: number;
  optedInCount: number;
  calibratedCount: number;
}

export interface AdminTalentBenchItem {
  passport: ApplicantPassport;
  pendingProofCount: number;
  passedDomains: CalibrationDomain[];
  proofDomains: CalibrationDomain[];
}

export interface UnifiedTalentProofFile {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface UnifiedTalentProofRow {
  id: string;
  domain: CalibrationDomain;
  credentialTitle: string;
  proofSummary: string;
  supportingUrl: string;
  status: "pending" | "approved" | "rejected" | "needs_revision";
  reviewerNotes: string | null;
  reviewedAt: string | null;
  updatedAt: string;
  files: UnifiedTalentProofFile[];
}

export interface UnifiedTalentApplicationRow {
  id: string;
  jobId: string;
  jobTitle: string;
  status: string;
  submittedAt: string;
  resumeName: string | null;
  hasResume: boolean;
}

export interface UnifiedTalentProfile {
  passport: ApplicantPassport;
  specialistDetail: SpecialistBenchRow | null;
  domainProofs: UnifiedTalentProofRow[];
  applications: UnifiedTalentApplicationRow[];
  talentCard: {
    revision: string;
    verifiedAt: string | null;
    paths: string[];
    values: Record<string, string>;
  } | null;
  verificationCases: Array<{
    id: string;
    state: string;
    kind: string;
    updatedAt: string;
  }>;
  linguistSummary: {
    totalCards: number;
    passedAttempts: number;
  };
}

function safeParseTalentCardDetails(raw: unknown): {
  paths: string[];
  values: Record<string, string>;
} {
  if (typeof raw !== "string" || !raw.trim()) return { paths: [], values: {} };
  try {
    const parsed = JSON.parse(raw) as { paths?: unknown; values?: unknown };
    const paths = Array.isArray(parsed?.paths)
      ? parsed.paths.filter((p): p is string => typeof p === "string")
      : [];
    const values: Record<string, string> = {};
    if (parsed?.values && typeof parsed.values === "object") {
      for (const [k, v] of Object.entries(parsed.values as Record<string, unknown>)) {
        if (typeof v === "string" && v.trim()) values[k] = v.trim();
      }
    }
    return { paths, values };
  } catch {
    return { paths: [], values: {} };
  }
}

export async function queryAdminTalentBench(
  filters: AdminTalentBenchFilters = {},
): Promise<{
  summary: AdminTalentBenchSummary;
  items: AdminTalentBenchItem[];
}> {
  const emailVerificationEnabled = isEmailVerificationEnabled();

  const accounts = await db()
    .select()
    .from(user)
    .where(eq(user.role, "user"))
    .orderBy(desc(user.createdAt))
    .limit(500);

  if (accounts.length === 0) {
    return {
      summary: {
        totalAccounts: 0,
        passportReadyCount: 0,
        podReadyCount: 0,
        pendingProofAccounts: 0,
        optedInCount: 0,
        calibratedCount: 0,
      },
      items: [],
    };
  }

  const applicantIds = accounts.map((a) => a.id);

  const [spRows, attemptRows, proofRows, appRows] = await Promise.all([
    db()
      .select()
      .from(specialistProfiles)
      .where(inArray(specialistProfiles.applicantId, applicantIds)),
    db()
      .select({
        applicantId: calibrationAttempts.applicantId,
        domain: calibrationAttempts.domain,
        objectiveScore: calibrationAttempts.objectiveScore,
        status: calibrationAttempts.status,
      })
      .from(calibrationAttempts)
      .where(inArray(calibrationAttempts.applicantId, applicantIds)),
    db()
      .select({
        applicantId: domainExpertProofs.applicantId,
        domain: domainExpertProofs.domain,
        status: domainExpertProofs.status,
        credentialTitle: domainExpertProofs.credentialTitle,
        updatedAt: domainExpertProofs.updatedAt,
      })
      .from(domainExpertProofs)
      .where(inArray(domainExpertProofs.applicantId, applicantIds)),
    db()
      .select({ applicantId: applications.applicantId })
      .from(applications)
      .where(inArray(applications.applicantId, applicantIds)),
  ]);

  const talentCardMap = new Map<
    string,
    { hasCard: boolean; verified: boolean; paths: string[] }
  >();
  try {
    const tcRes = await db().$client.execute(
      "SELECT applicant, revision, verified_at, details FROM talent_cards",
    );
    for (const row of tcRes.rows) {
      const id = String(row.applicant ?? "");
      if (!id) continue;
      const details = safeParseTalentCardDetails(row.details);
      talentCardMap.set(id, {
        hasCard: Boolean(row.revision),
        verified: Boolean(row.verified_at),
        paths: details.paths,
      });
    }
  } catch {
    // Optional table unavailable in minimal schemas.
  }

  const approvedVoiceSet = new Set<string>();
  try {
    const vcRes = await db().$client.execute(
      "SELECT DISTINCT owner FROM verification_cases WHERE state='Approved'",
    );
    for (const row of vcRes.rows) {
      if (row.owner) approvedVoiceSet.add(String(row.owner));
    }
  } catch {
    // Optional table unavailable in minimal schemas.
  }

  const passedLinguistSet = new Set<string>();
  try {
    const lgRes = await db().$client.execute(
      "SELECT DISTINCT c.owner FROM linguist_attempts a JOIN linguist_cards c ON c.id=a.card WHERE a.state='Passed'",
    );
    for (const row of lgRes.rows) {
      if (row.owner) passedLinguistSet.add(String(row.owner));
    }
  } catch {
    // Optional table unavailable in minimal schemas.
  }

  const spById = new Map(spRows.map((row) => [row.applicantId, row]));

  const passedDomainsById = new Map<string, Set<CalibrationDomain>>();
  const bestScoreById = new Map<string, Partial<Record<CalibrationDomain, number>>>();
  for (const row of attemptRows) {
    if (row.status === "passed") {
      const set = passedDomainsById.get(row.applicantId) ?? new Set();
      set.add(row.domain);
      passedDomainsById.set(row.applicantId, set);
    }
    const scores = bestScoreById.get(row.applicantId) ?? {};
    const prev = scores[row.domain];
    if (prev == null || row.objectiveScore > prev) {
      scores[row.domain] = row.objectiveScore;
    }
    bestScoreById.set(row.applicantId, scores);
  }

  const proofsById = new Map<string, PassportProofSummary[]>();
  for (const row of proofRows) {
    const list = proofsById.get(row.applicantId) ?? [];
    list.push({
      domain: row.domain as CalibrationDomain,
      status: row.status as PassportProofSummary["status"],
      credentialTitle: row.credentialTitle,
      updatedAt: row.updatedAt.toISOString(),
    });
    proofsById.set(row.applicantId, list);
  }

  const appCountById = new Map<string, number>();
  for (const row of appRows) {
    appCountById.set(
      row.applicantId,
      (appCountById.get(row.applicantId) ?? 0) + 1,
    );
  }

  const allItems: AdminTalentBenchItem[] = accounts.map((acc) => {
    const sp = spById.get(acc.id) ?? null;
    const passedDomains = [...(passedDomainsById.get(acc.id) ?? [])];
    const bestScoreByDomain = bestScoreById.get(acc.id) ?? {};
    const proofs = proofsById.get(acc.id) ?? [];
    const tc = talentCardMap.get(acc.id);
    const consent = resolveConsentState(acc);
    const talentPoolOptedIn = Boolean(
      acc.talentPoolOptIn && consent.state === "opted_in",
    );

    const passport = buildApplicantPassport({
      applicantId: acc.id,
      fullName: acc.name,
      email: acc.email,
      phone: acc.phone || "",
      hasPhoto: hasProfilePhoto(acc.image),
      emailVerified: Boolean(acc.emailVerified),
      preferredWorkSetting: acc.preferredWorkSetting,
      timeZone: acc.timeZone || "",
      availableHoursPerWeek: acc.availableHoursPerWeek ?? null,
      resumeName: acc.resumeName ?? null,
      talentPoolConsentState: consent.state,
      talentPoolOptedIn,
      skills: parseStringListJson(acc.skillsJson),
      languages: parseStringListJson(acc.languagesJson),
      interestedRoles: parseInterestedRoles(acc.interestedRoles),
      createdAt: acc.createdAt,
      applicationCount: appCountById.get(acc.id) ?? 0,
      specialistProfile: sp
        ? {
            primaryDomain: sp.primaryDomain,
            qualityTier: sp.qualityTier,
            calibrationScore: sp.calibrationScore,
            iaaScore: sp.iaaScore,
            credentialType: sp.credentialType,
            credentialVerified: sp.credentialVerified,
            ndaSigned: sp.ndaSigned,
            shiftAvailability: sp.shiftAvailability,
            podReady: sp.podReady,
          }
        : null,
      passedDomains,
      bestScoreByDomain,
      proofs,
      hasTalentCard: Boolean(tc?.hasCard),
      talentCardVerified: Boolean(tc?.verified),
      expertisePaths: tc?.paths ?? [],
      approvedVoiceVerification: approvedVoiceSet.has(acc.id),
      passedLinguistAssessment: passedLinguistSet.has(acc.id),
      emailVerificationEnabled,
    });

    return {
      passport,
      pendingProofCount: passport.pendingProofCount,
      passedDomains,
      proofDomains: proofs.map((p) => p.domain),
    };
  });

  const summary: AdminTalentBenchSummary = {
    totalAccounts: allItems.length,
    passportReadyCount: allItems.filter((i) => i.passport.passportReady).length,
    podReadyCount: allItems.filter((i) => i.passport.podReady).length,
    pendingProofAccounts: allItems.filter((i) => i.pendingProofCount > 0).length,
    optedInCount: allItems.filter((i) => i.passport.talentPoolOptedIn).length,
    calibratedCount: allItems.filter((i) => i.passport.standing !== "applicant")
      .length,
  };

  const q = (filters.q ?? "").trim().toLowerCase();
  const filtered = allItems
    .filter((item) => {
      const p = item.passport;
      if (filters.domain) {
        const hasDomain =
          p.primaryDomain === filters.domain ||
          item.passedDomains.includes(filters.domain) ||
          item.proofDomains.includes(filters.domain);
        if (!hasDomain) return false;
      }
      if (filters.tier && p.standing !== filters.tier) return false;
      if (filters.status === "passport_ready" && !p.passportReady) return false;
      if (filters.status === "pod_ready" && !p.podReady) return false;
      if (filters.status === "pending_proof" && item.pendingProofCount === 0)
        return false;
      if (filters.status === "opted_in" && !p.talentPoolOptedIn) return false;
      if (filters.status === "calibrated" && p.standing === "applicant")
        return false;
      if (q) {
        const haystack = [
          p.fullName,
          p.email,
          p.passportNumber,
          p.headlineTitle,
          p.credentialType ?? "",
          ...p.skills,
          ...p.languages,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.passport.podReady !== b.passport.podReady) {
        return Number(b.passport.podReady) - Number(a.passport.podReady);
      }
      if (a.passport.passportReady !== b.passport.passportReady) {
        return (
          Number(b.passport.passportReady) - Number(a.passport.passportReady)
        );
      }
      if (a.pendingProofCount !== b.pendingProofCount) {
        return b.pendingProofCount - a.pendingProofCount;
      }
      if (a.passport.readiness.percent !== b.passport.readiness.percent) {
        return b.passport.readiness.percent - a.passport.readiness.percent;
      }
      return b.passport.createdAt.localeCompare(a.passport.createdAt);
    });

  return { summary, items: filtered };
}

export async function getUnifiedTalentProfile(
  applicantId: string,
): Promise<UnifiedTalentProfile | null> {
  const account = await db().query.user.findFirst({
    where: eq(user.id, applicantId),
  });
  if (!account) return null;

  const [specialistDetail, attemptRows, proofRows, appRows] = await Promise.all([
    getSpecialistDetail(applicantId),
    db()
      .select({
        domain: calibrationAttempts.domain,
        objectiveScore: calibrationAttempts.objectiveScore,
        status: calibrationAttempts.status,
      })
      .from(calibrationAttempts)
      .where(eq(calibrationAttempts.applicantId, applicantId)),
    db()
      .select()
      .from(domainExpertProofs)
      .where(eq(domainExpertProofs.applicantId, applicantId))
      .orderBy(desc(domainExpertProofs.updatedAt)),
    db()
      .select({
        id: applications.id,
        jobId: applications.jobId,
        jobTitle: jobs.title,
        status: applications.status,
        submittedAt: applications.submittedAt,
        resumeName: applications.resumeName,
        resumeUrl: applications.resumeUrl,
      })
      .from(applications)
      .innerJoin(jobs, eq(applications.jobId, jobs.id))
      .where(eq(applications.applicantId, applicantId))
      .orderBy(desc(applications.submittedAt)),
  ]);

  const proofIds = proofRows.map((p) => p.id);
  const proofFiles =
    proofIds.length > 0
      ? await db()
          .select()
          .from(domainExpertProofFiles)
          .where(inArray(domainExpertProofFiles.proofId, proofIds))
      : [];

  let talentCard: UnifiedTalentProfile["talentCard"] = null;
  try {
    const tcRes = await db().$client.execute({
      sql: "SELECT revision, verified_at, details FROM talent_cards WHERE applicant=? LIMIT 1",
      args: [applicantId],
    });
    const row = tcRes.rows[0];
    if (row) {
      const details = safeParseTalentCardDetails(row.details);
      talentCard = {
        revision: String(row.revision ?? ""),
        verifiedAt: row.verified_at ? String(row.verified_at) : null,
        paths: details.paths,
        values: details.values,
      };
    }
  } catch {
    talentCard = null;
  }

  const verificationCases: UnifiedTalentProfile["verificationCases"] = [];
  let approvedVoiceVerification = false;
  try {
    const vcRes = await db().$client.execute({
      sql: "SELECT id, state, kind, updated FROM verification_cases WHERE owner=? ORDER BY updated DESC LIMIT 20",
      args: [applicantId],
    });
    for (const row of vcRes.rows) {
      const state = String(row.state ?? "");
      if (state === "Approved") approvedVoiceVerification = true;
      verificationCases.push({
        id: String(row.id ?? ""),
        state,
        kind: String(row.kind ?? "Voice & Identity"),
        updatedAt: row.updated
          ? new Date(Number(row.updated)).toISOString()
          : "",
      });
    }
  } catch {
    // Optional table unavailable in minimal schemas.
  }

  const linguistSummary = { totalCards: 0, passedAttempts: 0 };
  try {
    const [cardsRes, passedRes] = await Promise.all([
      db().$client.execute({
        sql: "SELECT count(*) AS total FROM linguist_cards WHERE owner=?",
        args: [applicantId],
      }),
      db().$client.execute({
        sql: "SELECT count(*) AS total FROM linguist_attempts a JOIN linguist_cards c ON c.id=a.card WHERE c.owner=? AND a.state='Passed'",
        args: [applicantId],
      }),
    ]);
    linguistSummary.totalCards = Number(cardsRes.rows[0]?.total ?? 0);
    linguistSummary.passedAttempts = Number(passedRes.rows[0]?.total ?? 0);
  } catch {
    // Optional table unavailable in minimal schemas.
  }

  const passedDomainsSet = new Set<CalibrationDomain>();
  const bestScoreByDomain: Partial<Record<CalibrationDomain, number>> = {};
  for (const row of attemptRows) {
    if (row.status === "passed") passedDomainsSet.add(row.domain);
    const prev = bestScoreByDomain[row.domain];
    if (prev == null || row.objectiveScore > prev) {
      bestScoreByDomain[row.domain] = row.objectiveScore;
    }
  }

  const consent = resolveConsentState(account);
  const talentPoolOptedIn = Boolean(
    account.talentPoolOptIn && consent.state === "opted_in",
  );

  const proofSummaries: PassportProofSummary[] = proofRows.map((p) => ({
    domain: p.domain as CalibrationDomain,
    status: p.status as PassportProofSummary["status"],
    credentialTitle: p.credentialTitle,
    updatedAt: p.updatedAt.toISOString(),
  }));

  const passport = buildApplicantPassport({
    applicantId: account.id,
    fullName: account.name,
    email: account.email,
    phone: account.phone || "",
    hasPhoto: hasProfilePhoto(account.image),
    emailVerified: Boolean(account.emailVerified),
    preferredWorkSetting: account.preferredWorkSetting,
    timeZone: account.timeZone || "",
    availableHoursPerWeek: account.availableHoursPerWeek ?? null,
    resumeName: account.resumeName ?? null,
    talentPoolConsentState: consent.state,
    talentPoolOptedIn,
    skills: parseStringListJson(account.skillsJson),
    languages: parseStringListJson(account.languagesJson),
    interestedRoles: parseInterestedRoles(account.interestedRoles),
    createdAt: account.createdAt,
    applicationCount: appRows.length,
    specialistProfile: specialistDetail
      ? {
          primaryDomain: specialistDetail.primaryDomain,
          qualityTier: specialistDetail.qualityTier,
          calibrationScore: specialistDetail.calibrationScore,
          iaaScore: specialistDetail.iaaScore,
          credentialType: specialistDetail.credentialType,
          credentialVerified: specialistDetail.credentialVerified,
          ndaSigned: specialistDetail.ndaSigned,
          shiftAvailability: specialistDetail.shiftAvailability,
          podReady: specialistDetail.podReady,
        }
      : null,
    passedDomains: [...passedDomainsSet],
    bestScoreByDomain,
    proofs: proofSummaries,
    hasTalentCard: Boolean(talentCard?.revision),
    talentCardVerified: Boolean(talentCard?.verifiedAt),
    expertisePaths: talentCard?.paths ?? [],
    approvedVoiceVerification,
    passedLinguistAssessment: linguistSummary.passedAttempts > 0,
    emailVerificationEnabled: isEmailVerificationEnabled(),
  });

  return {
    passport,
    specialistDetail,
    domainProofs: proofRows.map((p) => ({
      id: p.id,
      domain: p.domain as CalibrationDomain,
      credentialTitle: p.credentialTitle,
      proofSummary: p.proofSummary,
      supportingUrl: p.supportingUrl,
      status: p.status as UnifiedTalentProofRow["status"],
      reviewerNotes: p.reviewerNotes,
      reviewedAt: p.reviewedAt ? p.reviewedAt.toISOString() : null,
      updatedAt: p.updatedAt.toISOString(),
      files: proofFiles
        .filter((f) => f.proofId === p.id)
        .map((f) => ({
          id: f.id,
          fileName: f.fileName,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
          createdAt: f.createdAt.toISOString(),
        })),
    })),
    applications: appRows.map((a) => ({
      id: a.id,
      jobId: a.jobId,
      jobTitle: a.jobTitle,
      status: a.status,
      submittedAt: a.submittedAt.toISOString(),
      resumeName: a.resumeName,
      hasResume: Boolean(a.resumeUrl),
    })),
    talentCard,
    verificationCases,
    linguistSummary,
  };
}
