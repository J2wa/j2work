import {
  CALIBRATION_EXAMS,
  QUALITY_TIER_LABELS,
  type CalibrationDomain,
  type QualityTier,
  type ShiftAvailability,
} from "./calibration-catalog";
import {
  computeProfileReadiness,
  resolveApplicantBadges,
  type ProfileReadiness,
} from "./verification-badges";

export type PassportStanding = QualityTier;

export interface PassportTitleEntitlement {
  id: string;
  title: string;
  code: string;
  earned: boolean;
  evidence: string;
  requirement: string;
  domain?: CalibrationDomain;
}

export interface PassportStamp {
  id: string;
  top: string;
  mid: string;
  bot: string;
  tone: "emerald" | "cobalt" | "gold";
}

export interface PassportProofSummary {
  domain: CalibrationDomain;
  status: "pending" | "approved" | "rejected" | "needs_revision";
  credentialTitle: string;
  updatedAt: string;
}

export interface ApplicantPassportInput {
  applicantId: string;
  fullName: string;
  email: string;
  phone: string;
  hasPhoto: boolean;
  emailVerified: boolean;
  preferredWorkSetting: string;
  timeZone: string;
  availableHoursPerWeek: number | null;
  resumeName: string | null;
  talentPoolConsentState: string;
  talentPoolOptedIn: boolean;
  skills: string[];
  languages: string[];
  interestedRoles: string[];
  createdAt: Date | string;
  applicationCount: number;
  specialistProfile: {
    primaryDomain: CalibrationDomain;
    qualityTier: QualityTier;
    calibrationScore: number | null;
    iaaScore: number | null;
    credentialType: string | null;
    credentialVerified: boolean;
    ndaSigned: boolean;
    shiftAvailability: ShiftAvailability;
    podReady: boolean;
  } | null;
  passedDomains: CalibrationDomain[];
  bestScoreByDomain: Partial<Record<CalibrationDomain, number>>;
  proofs: PassportProofSummary[];
  hasTalentCard: boolean;
  talentCardVerified: boolean;
  expertisePaths: string[];
  approvedVoiceVerification: boolean;
  passedLinguistAssessment: boolean;
  emailVerificationEnabled: boolean;
}

export type ApplicantBadgeState = ReturnType<typeof resolveApplicantBadges>;

export interface ApplicantPassport {
  passportNumber: string;
  applicantId: string;
  fullName: string;
  initialsName: string;
  avatarInitials: string;
  email: string;
  phone: string;
  hasPhoto: boolean;
  emailVerified: boolean;
  preferredWorkSetting: string;
  timeZone: string;
  availableHoursPerWeek: number | null;
  resumeName: string | null;
  talentPoolConsentState: string;
  talentPoolOptedIn: boolean;
  skills: string[];
  languages: string[];
  interestedRoles: string[];
  createdAt: string;
  issuedDateLabel: string;
  applicationCount: number;
  standing: PassportStanding;
  standingLabel: string;
  primaryDomain: CalibrationDomain | null;
  shiftAvailability: ShiftAvailability | null;
  calibrationScore: number | null;
  iaaScore: number | null;
  credentialType: string | null;
  credentialVerified: boolean;
  ndaSigned: boolean;
  podReady: boolean;
  attestationSummary: string;
  headlineTitle: string;
  earnedTitles: PassportTitleEntitlement[];
  lockedTitles: PassportTitleEntitlement[];
  stamps: PassportStamp[];
  mrz: { line1: string; line2: string };
  mrzInitials: { line1: string; line2: string };
  passportReady: boolean;
  pendingProofCount: number;
  badges: ApplicantBadgeState;
  readiness: ProfileReadiness;
}

const BASE32_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const HON_PREFIX_RE = /^(dr\.?|atty\.?|engr\.?|mr\.?|mrs\.?|ms\.?|prof\.?)$/i;
const SUFFIX_RE = /^(md|jd|do|rn|rph|phd|cpa|np|pa|pt|llb|llm|jr\.?|sr\.?)$/i;

function fnv1a(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Generates a deterministic, human-readable passport ID (`ACES-AI-YYYY-XXXX`)
 * scoped to the applicant account ID and creation year.
 */
export function generatePassportNumber(
  applicantId: string,
  createdAt: Date | string,
): string {
  const date = createdAt instanceof Date ? createdAt : new Date(createdAt);
  const year = Number.isNaN(date.getTime()) ? 2027 : date.getUTCFullYear();
  let hash = fnv1a(`aces-passport:${applicantId}`);
  let code = "";
  for (let i = 0; i < 4; i += 1) {
    code += BASE32_ALPHABET[hash % BASE32_ALPHABET.length];
    hash = Math.floor(hash / BASE32_ALPHABET.length) ^ (i * 7 + 13);
    hash >>>= 0;
  }
  return `ACES-AI-${year}-${code}`;
}

function splitNameTokens(fullName: string): {
  core: string[];
  suffixes: string[];
} {
  const [beforeComma, ...afterCommaParts] = fullName.split(",");
  const rawTokens = beforeComma
    .trim()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const suffixes = afterCommaParts
    .join(" ")
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter((t) => Boolean(t) && SUFFIX_RE.test(t.replace(/\.$/, "")));

  const core = rawTokens.filter((token, idx) => {
    if (idx === 0 && HON_PREFIX_RE.test(token)) return false;
    if (idx === rawTokens.length - 1 && SUFFIX_RE.test(token.replace(/\.$/, ""))) {
      suffixes.push(token.replace(/\.$/, "").toUpperCase());
      return false;
    }
    return true;
  });

  return {
    core: core.length > 0 ? core : rawTokens,
    suffixes: [...new Set(suffixes.map((s) => s.replace(/\.$/, "").toUpperCase()))],
  };
}

/**
 * Formats a specialist name into client-blind initials while preserving
 * recognized professional credentials (MD, JD, RN, RPh, PhD, CPA, etc.).
 */
export function formatClientBlindInitials(fullName: string): string {
  const { core, suffixes } = splitNameTokens(fullName.trim());
  if (!core.length) return "A. H.";
  const initials = core
    .map((token) => token.replace(/[^A-Za-z]/g, "").charAt(0).toUpperCase())
    .filter(Boolean)
    .slice(0, 3)
    .map((ch) => `${ch}.`)
    .join(" ");
  if (!initials) return "A. H.";
  return suffixes.length > 0 ? `${initials}, ${suffixes.join(" ")}` : initials;
}

function getAvatarInitials(fullName: string): string {
  const { core } = splitNameTokens(fullName.trim());
  if (!core.length) return "AC";
  const first = core[0].replace(/[^A-Za-z]/g, "").charAt(0).toUpperCase();
  const last =
    core.length > 1
      ? core[core.length - 1].replace(/[^A-Za-z]/g, "").charAt(0).toUpperCase()
      : core[0].replace(/[^A-Za-z]/g, "").charAt(1).toUpperCase();
  return `${first || "A"}${last || "C"}`;
}

function toMrzToken(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "<")
    .replace(/^<+|<+$/g, "");
}

function padMrz(raw: string, length: number): string {
  return (raw + "<".repeat(length)).slice(0, length);
}

function shortMonthYear(date: Date): string {
  if (Number.isNaN(date.getTime())) return "JAN 2027";
  return date
    .toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    })
    .toUpperCase();
}

function issuedDateLabel(date: Date): string {
  if (Number.isNaN(date.getTime())) return "02 JAN 2027";
  return date
    .toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    })
    .toUpperCase();
}

function mrzDate(date: Date): string {
  if (Number.isNaN(date.getTime())) return "270102";
  const yy = String(date.getUTCFullYear()).slice(-2);
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}${mm}${dd}`;
}

function mrzCheckDigit(text: string): string {
  const sum = fnv1a(text) % 97;
  return String(sum).padStart(2, "0");
}

function shortDomainTag(domain: CalibrationDomain): string {
  switch (domain) {
    case "medical_clinical":
      return "MED";
    case "legal_compliance":
      return "LEG";
    case "vlm_multimodal":
      return "VLM";
    case "speech_vla":
      return "SPC";
  }
}

function domainShortName(domain: CalibrationDomain): string {
  switch (domain) {
    case "medical_clinical":
      return "Clinical";
    case "legal_compliance":
      return "Legal";
    case "vlm_multimodal":
      return "Multimodal";
    case "speech_vla":
      return "Speech & Audio";
  }
}

/**
 * Pure canonical builder for an applicant's AI Verification Passport.
 * Computes earned-titles-only entitlements, NDA-safe attestations, stamps,
 * optical MRZ strips, badge state, and profile readiness from verified DB facts.
 */
export function buildApplicantPassport(
  input: ApplicantPassportInput,
): ApplicantPassport {
  const createdDate =
    input.createdAt instanceof Date
      ? input.createdAt
      : new Date(input.createdAt);
  const safeCreatedIso = Number.isNaN(createdDate.getTime())
    ? new Date(0).toISOString()
    : createdDate.toISOString();

  const passportNumber = generatePassportNumber(input.applicantId, createdDate);
  const initialsName = formatClientBlindInitials(input.fullName);
  const avatarInitials = getAvatarInitials(input.fullName);

  const sp = input.specialistProfile;
  const standing: PassportStanding = sp?.qualityTier ?? "applicant";
  const standingLabel = QUALITY_TIER_LABELS[standing];
  const primaryDomain = sp?.primaryDomain ?? null;

  const passedSet = new Set<CalibrationDomain>(input.passedDomains);
  const approvedProofDomains = new Set<CalibrationDomain>(
    input.proofs.filter((p) => p.status === "approved").map((p) => p.domain),
  );
  const pendingProofCount = input.proofs.filter(
    (p) => p.status === "pending",
  ).length;

  const hasMedicalApproved = approvedProofDomains.has("medical_clinical");
  const hasLegalApproved = approvedProofDomains.has("legal_compliance");
  const hasMedicalPassed = passedSet.has("medical_clinical");
  const hasLegalPassed = passedSet.has("legal_compliance");
  const hasVlmPassed = passedSet.has("vlm_multimodal");
  const hasSpeechPassed = passedSet.has("speech_vla");

  const titles: PassportTitleEntitlement[] = [];

  // 1. Senior Adjudicator (highest prestige)
  if (primaryDomain) {
    const label = domainShortName(primaryDomain);
    titles.push({
      id: "senior_adjudicator",
      title: `Senior ${label} Adjudicator`,
      code: "SA",
      earned: standing === "senior_adjudicator",
      evidence: `Senior Adjudicator standing verified in ${CALIBRATION_EXAMS[primaryDomain].shortTitle}`,
      requirement: "Promote to Senior Adjudicator tier through QA adjudication audits",
      domain: primaryDomain,
    });
  }

  // 2. Domain-Verified Specialist Tracks (Proof + Calibration)
  titles.push({
    id: "medical_verified",
    title: "Verified Medical AI Specialist",
    code: "M1",
    earned: hasMedicalApproved && hasMedicalPassed,
    evidence: `Clinical proof approved + MED-2026 passed${input.bestScoreByDomain.medical_clinical != null ? ` (${input.bestScoreByDomain.medical_clinical}%)` : ""}`,
    requirement: "Approve Medical domain proof + pass MED-2026 (≥ 80%)",
    domain: "medical_clinical",
  });

  titles.push({
    id: "legal_verified",
    title: "Verified Legal AI Specialist",
    code: "L1",
    earned: hasLegalApproved && hasLegalPassed,
    evidence: `Legal proof approved + LEG-2026 passed${input.bestScoreByDomain.legal_compliance != null ? ` (${input.bestScoreByDomain.legal_compliance}%)` : ""}`,
    requirement: "Approve Legal domain proof + pass LEG-2026 (≥ 80%)",
    domain: "legal_compliance",
  });

  // 3. Verified Adjudicator / Specialist Tier
  if (primaryDomain) {
    const label = domainShortName(primaryDomain);
    titles.push({
      id: "verified_adjudicator",
      title: `Verified ${label} Specialist`,
      code: "VS",
      earned:
        standing === "verified_specialist" || standing === "senior_adjudicator",
      evidence: `${QUALITY_TIER_LABELS[standing]} tier active in ${CALIBRATION_EXAMS[primaryDomain].shortTitle}`,
      requirement: "Reach Verified Specialist standing through calibration and admin QA review",
      domain: primaryDomain,
    });
  }

  // 4. Instant Skill Tracks
  titles.push({
    id: "vlm_calibrated",
    title: "Calibrated Multimodal VLM Expert",
    code: "V1",
    earned: hasVlmPassed,
    evidence: `Passed VLM-2026 instant skill track${input.bestScoreByDomain.vlm_multimodal != null ? ` (${input.bestScoreByDomain.vlm_multimodal}%)` : ""}`,
    requirement: "Pass VLM-2026 calibration assessment (≥ 80%)",
    domain: "vlm_multimodal",
  });

  titles.push({
    id: "speech_calibrated",
    title: "Calibrated Speech & Audio Specialist",
    code: "S1",
    earned: hasSpeechPassed,
    evidence: `Passed SPEECH-2026 instant skill track${input.bestScoreByDomain.speech_vla != null ? ` (${input.bestScoreByDomain.speech_vla}%)` : ""}`,
    requirement: "Pass SPEECH-2026 calibration assessment (≥ 80%)",
    domain: "speech_vla",
  });

  // 5. Verified Linguist & Voice Credentials
  titles.push({
    id: "linguist_verified",
    title: "Verified Bilingual Linguist",
    code: "LG",
    earned: input.passedLinguistAssessment,
    evidence: "Passed ACES Linguist proficiency review",
    requirement: "Complete and pass a language proficiency evaluation",
  });

  titles.push({
    id: "voice_verified",
    title: "Verified Regional Voice Contributor",
    code: "VC",
    earned: input.approvedVoiceVerification,
    evidence: "Approved voice and identity verification review",
    requirement: "Complete and pass the Verification Center speech review",
  });

  const earnedTitles = titles.filter((t) => t.earned);
  const lockedTitles = titles.filter((t) => !t.earned);
  const headlineTitle =
    earnedTitles[0]?.title ?? "Careers Account · Verification Pending";

  // Build up to 4 verified stamps (no raw license IDs or client names)
  const stampDate = shortMonthYear(createdDate);
  const stamps: PassportStamp[] = [];

  for (const domain of [
    "medical_clinical",
    "legal_compliance",
    "vlm_multimodal",
    "speech_vla",
  ] as const) {
    if (stamps.length >= 4) break;
    if (!passedSet.has(domain)) continue;
    const score = input.bestScoreByDomain[domain];
    stamps.push({
      id: `cal_${domain}`,
      top: CALIBRATION_EXAMS[domain].practiceCode,
      mid: score != null ? `PASS ${score}%` : "PASSED",
      bot: stampDate,
      tone: "emerald",
    });
  }

  if (stamps.length < 4 && approvedProofDomains.size > 0) {
    stamps.push({
      id: "proof_approved",
      top: "DOMAIN PROOF",
      mid: "APPROVED",
      bot: "VAULT OK",
      tone: "cobalt",
    });
  }

  if (stamps.length < 4 && input.approvedVoiceVerification) {
    stamps.push({
      id: "voice_ok",
      top: "VOICE CHECK",
      mid: "VERIFIED",
      bot: "CENTER OK",
      tone: "cobalt",
    });
  }

  if (stamps.length < 4 && input.passedLinguistAssessment) {
    stamps.push({
      id: "linguist_ok",
      top: "LINGUIST",
      mid: "PASSED",
      bot: "QA OK",
      tone: "cobalt",
    });
  }

  if (stamps.length < 4 && (sp?.iaaScore != null || sp?.ndaSigned)) {
    stamps.push({
      id: "quality_nda",
      top: "QUALITY",
      mid: sp?.iaaScore != null ? `IAA ${sp.iaaScore}%` : "NDA SIGNED",
      bot: sp?.ndaSigned ? "NDA ACTIVE" : "BENCH",
      tone: "gold",
    });
  }

  // Zero-exposure credential attestation summary
  let attestationSummary = "Identity & credential verification pending";
  if (hasMedicalApproved && hasLegalApproved) {
    attestationSummary =
      "Medical & Legal proofs verified · Redacted private vault";
  } else if (hasMedicalApproved) {
    attestationSummary = "Clinical proof verified · Redacted private vault";
  } else if (hasLegalApproved) {
    attestationSummary = "Legal proof verified · Redacted private vault";
  } else if (sp?.credentialVerified) {
    attestationSummary = `${sp.credentialType || "Domain credential"} verified · Redacted private vault`;
  } else if (input.approvedVoiceVerification) {
    attestationSummary = "Voice & identity review approved · Private vault";
  } else if (input.passedDomains.length > 0) {
    attestationSummary = input.hasPhoto
      ? "Calibrated skill track · Encrypted profile photo on file"
      : "Calibrated skill track · Profile photo pending";
  } else if (input.hasPhoto) {
    attestationSummary = "Encrypted profile photo on file · Proof review pending";
  }

  // Machine-Readable Zone (optical 38-char lines, zero raw license IDs)
  const compactPassport = passportNumber.replace(/[^A-Z0-9]/g, "");
  const domTag = primaryDomain
    ? shortDomainTag(primaryDomain)
    : input.passedDomains[0]
      ? shortDomainTag(input.passedDomains[0])
      : "GEN";
  const scorePart = String(sp?.calibrationScore ?? 0).padStart(2, "0").slice(-2);
  const iaaPart = String(sp?.iaaScore ?? 0).padStart(2, "0").slice(-2);
  const titleCode = earnedTitles[0]?.code ?? "00";
  const line2Body = `${compactPassport.slice(-10)}${mrzDate(createdDate)}${domTag}${scorePart}IAA${iaaPart}${titleCode}`;
  const line2 = padMrz(line2Body, 36) + mrzCheckDigit(line2Body);

  const mrz = {
    line1: padMrz(`P<ACES${toMrzToken(input.fullName)}`, 38),
    line2,
  };
  const mrzInitials = {
    line1: padMrz(`P<ACES${toMrzToken(initialsName)}`, 38),
    line2,
  };

  const badges = resolveApplicantBadges({
    specialistProfile: sp
      ? {
          primaryDomain: sp.primaryDomain,
          qualityTier: sp.qualityTier,
          calibrationScore: sp.calibrationScore,
          iaaScore: sp.iaaScore,
          credentialVerified: sp.credentialVerified,
          ndaSigned: sp.ndaSigned,
          podReady: sp.podReady,
        }
      : null,
    passedCalibrationDomains: input.passedDomains,
    skills: input.skills,
    languages: input.languages,
    interestedRoles: input.interestedRoles,
    expertisePaths: input.expertisePaths,
    talentCardVerified: input.talentCardVerified,
    approvedVoiceVerification: input.approvedVoiceVerification,
    passedLinguistAssessment: input.passedLinguistAssessment,
  });

  const readiness = computeProfileReadiness({
    name: input.fullName,
    timeZone: input.timeZone,
    availableHoursPerWeek: input.availableHoursPerWeek,
    hasProfilePhoto: input.hasPhoto,
    emailVerificationEnabled: input.emailVerificationEnabled,
    emailVerified: input.emailVerified,
    resumeName: input.resumeName,
    skills: input.skills,
    languages: input.languages,
    hasTalentCard: input.hasTalentCard,
    passedCalibrationCount: input.passedDomains.length,
    qualityTier: sp?.qualityTier ?? null,
    talentPoolOptedIn: input.talentPoolOptedIn,
  });

  const passportReady =
    input.hasPhoto &&
    (earnedTitles.length > 0 ||
      input.passedDomains.length > 0 ||
      approvedProofDomains.size > 0);

  return {
    passportNumber,
    applicantId: input.applicantId,
    fullName: input.fullName,
    initialsName,
    avatarInitials,
    email: input.email,
    phone: input.phone,
    hasPhoto: input.hasPhoto,
    emailVerified: input.emailVerified,
    preferredWorkSetting: input.preferredWorkSetting,
    timeZone: input.timeZone,
    availableHoursPerWeek: input.availableHoursPerWeek,
    resumeName: input.resumeName,
    talentPoolConsentState: input.talentPoolConsentState,
    talentPoolOptedIn: input.talentPoolOptedIn,
    skills: input.skills,
    languages: input.languages,
    interestedRoles: input.interestedRoles,
    createdAt: safeCreatedIso,
    issuedDateLabel: issuedDateLabel(createdDate),
    applicationCount: input.applicationCount,
    standing,
    standingLabel,
    primaryDomain,
    shiftAvailability: sp?.shiftAvailability ?? null,
    calibrationScore: sp?.calibrationScore ?? null,
    iaaScore: sp?.iaaScore ?? null,
    credentialType: sp?.credentialType ?? null,
    credentialVerified: Boolean(sp?.credentialVerified),
    ndaSigned: Boolean(sp?.ndaSigned),
    podReady: Boolean(sp?.podReady),
    attestationSummary,
    headlineTitle,
    earnedTitles,
    lockedTitles,
    stamps,
    mrz,
    mrzInitials,
    passportReady,
    pendingProofCount,
    badges,
    readiness,
  };
}
