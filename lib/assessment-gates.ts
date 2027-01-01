import { z } from "zod";
import {
  CALIBRATION_DOMAINS,
  CALIBRATION_EXAMS,
  type CalibrationDomain,
} from "./calibration-catalog";

export const DOMAIN_PROOF_REQUIRED_DOMAINS = [
  "medical_clinical",
  "legal_compliance",
] as const satisfies readonly CalibrationDomain[];

export const SKILL_ASSESSMENT_DOMAINS = [
  "vlm_multimodal",
  "speech_vla",
] as const satisfies readonly CalibrationDomain[];

export const DOMAIN_PROOF_STATUSES = [
  "pending",
  "approved",
  "needs_revision",
  "rejected",
] as const;

export type DomainProofStatus = (typeof DOMAIN_PROOF_STATUSES)[number];

export const DOMAIN_PROOF_STATUS_LABELS: Record<DomainProofStatus, string> = {
  pending: "Pending review",
  approved: "Approved",
  needs_revision: "Needs revision",
  rejected: "Rejected",
};

export const MAX_PROFILE_PHOTO_BYTES = 2 * 1024 * 1024;
export const MAX_PROOF_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_PROOF_FILES_PER_DOMAIN = 3;
export const SKILL_COOLDOWN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
export const SKILL_MAX_FAILED_ATTEMPTS_PER_WINDOW = 2;

export type PhotoExt = "jpg" | "png" | "webp";
export type ProofFileExt = "pdf" | "jpg" | "png" | "webp";

export interface DomainProofFileMeta {
  id: string;
  proofId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface ApplicantDomainProofDTO {
  id: string;
  domain: CalibrationDomain;
  credentialTitle: string;
  proofSummary: string;
  supportingUrl: string;
  status: DomainProofStatus;
  reviewerNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  files: DomainProofFileMeta[];
}

export function isDomainProofRequired(domain: CalibrationDomain): boolean {
  return (DOMAIN_PROOF_REQUIRED_DOMAINS as readonly string[]).includes(domain);
}

const VAULT_PHOTO_RE = /^vault:([a-f0-9-]{36}):(jpg|png|webp)$/;

export function buildVaultPhotoRef(objectId: string, ext: PhotoExt): string {
  return `vault:${objectId}:${ext}`;
}

export function parseVaultPhotoRef(
  image: string | null | undefined,
): { objectId: string; ext: PhotoExt; mime: string } | null {
  if (!image) return null;
  const m = VAULT_PHOTO_RE.exec(image.trim());
  if (!m) return null;
  const ext = m[2] as PhotoExt;
  return {
    objectId: m[1],
    ext,
    mime: ext === "jpg" ? "image/jpeg" : `image/${ext}`,
  };
}

export function hasProfilePhoto(image: string | null | undefined): boolean {
  if (!image) return false;
  const trimmed = image.trim();
  if (!trimmed) return false;
  if (VAULT_PHOTO_RE.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function sniffProofFile(
  bytes: Uint8Array,
): { ext: ProofFileExt; mime: string } | null {
  if (bytes.byteLength < 12) return null;
  // PDF: starts with %PDF- and ends with %%EOF in last 1024 bytes
  const header5 = String.fromCharCode(
    bytes[0],
    bytes[1],
    bytes[2],
    bytes[3],
    bytes[4],
  );
  if (header5 === "%PDF-") {
    const tailStart = Math.max(0, bytes.byteLength - 1024);
    let tail = "";
    for (let i = tailStart; i < bytes.byteLength; i++) {
      tail += String.fromCharCode(bytes[i]);
    }
    if (tail.includes("%%EOF")) {
      return { ext: "pdf", mime: "application/pdf" };
    }
    return null;
  }
  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }
  // PNG
  const pngSig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (pngSig.every((b, i) => bytes[i] === b)) {
    return { ext: "png", mime: "image/png" };
  }
  // WebP
  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const webp = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (riff === "RIFF" && webp === "WEBP") {
    return { ext: "webp", mime: "image/webp" };
  }
  return null;
}

export function sanitizeProofFileName(
  rawName: string,
  ext: ProofFileExt,
): string {
  const base = rawName
    .split(/[\\/]/)
    .pop()
    ?.replace(/[^a-zA-Z0-9._ -]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  if (!base) return `proof.${ext}`;
  const withoutExt = base.replace(/\.(pdf|jpe?g|png|webp)$/i, "").slice(0, 72);
  return `${withoutExt || "proof"}.${ext}`;
}

export function hasBasicSkillProfile(input: {
  name: string;
  timeZone: string;
  skills: string[];
  languages: string[];
}): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!input.name.trim()) missing.push("full name");
  if (!input.timeZone.trim()) missing.push("time zone");
  if (input.skills.length === 0 && input.languages.length === 0) {
    missing.push("at least one skill or language");
  }
  return { ok: missing.length === 0, missing };
}

export function evaluateSkillCooldown(
  failedTimestampsMs: number[],
  nowMs = Date.now(),
): {
  blocked: boolean;
  failedInWindow: number;
  retryAfterMs: number | null;
} {
  const windowStart = nowMs - SKILL_COOLDOWN_WINDOW_MS;
  const recent = failedTimestampsMs
    .filter((ts) => Number.isFinite(ts) && ts > windowStart && ts <= nowMs + 60_000)
    .sort((a, b) => a - b);

  if (recent.length < SKILL_MAX_FAILED_ATTEMPTS_PER_WINDOW) {
    return { blocked: false, failedInWindow: recent.length, retryAfterMs: null };
  }

  // Oldest attempt among the blocking window determines when a retry opens up.
  const indexToExpire =
    recent.length - SKILL_MAX_FAILED_ATTEMPTS_PER_WINDOW;
  const unlockAt = recent[indexToExpire] + SKILL_COOLDOWN_WINDOW_MS;
  return {
    blocked: unlockAt > nowMs,
    failedInWindow: recent.length,
    retryAfterMs: unlockAt > nowMs ? unlockAt : null,
  };
}

export interface DomainGateResult {
  allowed: boolean;
  reason:
    | "ok"
    | "profile_photo_required"
    | "domain_proof_required"
    | "profile_details_required"
    | "cooldown";
  message?: string;
  proofStatus?: DomainProofStatus | null;
  missing?: string[];
  retryAfterMs?: number | null;
}

export function evaluateDomainGate(input: {
  domain: CalibrationDomain;
  hasProfilePhoto: boolean;
  basicProfile: { ok: boolean; missing: string[] };
  proofStatus: DomainProofStatus | null;
  failedTimestampsMs: number[];
  alreadyPassedDomain?: boolean;
  specialistCredentialVerified?: boolean;
  nowMs?: number;
}): DomainGateResult {
  const title = CALIBRATION_EXAMS[input.domain].shortTitle;

  if (!input.hasProfilePhoto) {
    return {
      allowed: false,
      reason: "profile_photo_required",
      message:
        "Upload a profile photo first before accessing assessments or verification.",
    };
  }

  if (isDomainProofRequired(input.domain)) {
    const grandfathered = Boolean(
      input.alreadyPassedDomain || input.specialistCredentialVerified,
    );
    if (input.proofStatus === "approved" || grandfathered) {
      return { allowed: true, reason: "ok", proofStatus: input.proofStatus };
    }
    if (input.proofStatus === "pending") {
      return {
        allowed: false,
        reason: "domain_proof_required",
        proofStatus: "pending",
        message: `Your ${title} domain proof is awaiting manual admin review. You will be unlocked once approved.`,
      };
    }
    if (input.proofStatus === "needs_revision") {
      return {
        allowed: false,
        reason: "domain_proof_required",
        proofStatus: "needs_revision",
        message: `Please update and resubmit your ${title} domain proof based on reviewer feedback.`,
      };
    }
    if (input.proofStatus === "rejected") {
      return {
        allowed: false,
        reason: "domain_proof_required",
        proofStatus: "rejected",
        message: `Your previous ${title} domain proof was not approved. Submit stronger supporting proof for manual review.`,
      };
    }
    return {
      allowed: false,
      reason: "domain_proof_required",
      proofStatus: null,
      message: `${title} requires manual admin-approved domain proof before you can start the exam.`,
    };
  }

  // Non-domain skill tracks: Performance-Gated Ladder
  if (!input.alreadyPassedDomain && !input.basicProfile.ok) {
    return {
      allowed: false,
      reason: "profile_details_required",
      missing: input.basicProfile.missing,
      message: `Complete your profile (${input.basicProfile.missing.join(", ")}) before starting ${title}.`,
    };
  }

  const cooldown = evaluateSkillCooldown(input.failedTimestampsMs, input.nowMs);
  if (cooldown.blocked) {
    return {
      allowed: false,
      reason: "cooldown",
      retryAfterMs: cooldown.retryAfterMs,
      message: `Retry cooldown active after ${cooldown.failedInWindow} recent failed attempts in ${title}. Try again after the 7-day window resets.`,
    };
  }

  return { allowed: true, reason: "ok", retryAfterMs: null };
}

function isSafeHttpsUrl(value: string): boolean {
  if (!value) return true;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}

export const domainProofSubmitSchema = z
  .object({
    domain: z.enum(DOMAIN_PROOF_REQUIRED_DOMAINS, {
      error: "Select a domain track that requires proof review.",
    }),
    credentialTitle: z
      .string()
      .trim()
      .min(3, "Enter your claimed credential, license, or role title.")
      .max(120, "Credential title must be 120 characters or fewer."),
    proofSummary: z
      .string()
      .trim()
      .min(20, "Briefly explain how your proof supports your domain expertise (at least 20 characters).")
      .max(1500, "Proof explanation must be 1,500 characters or fewer."),
    supportingUrl: z
      .string()
      .trim()
      .max(500, "Supporting URL must be 500 characters or fewer.")
      .refine(
        isSafeHttpsUrl,
        "Use a valid https:// link (LinkedIn, PRC lookup, Scholar, or portfolio).",
      )
      .default(""),
  })
  .strict();

export const adminDomainProofReviewSchema = z
  .object({
    status: z.enum(["approved", "needs_revision", "rejected"]),
    reviewerNotes: z.string().trim().max(1000).optional().default(""),
  })
  .strict()
  .refine(
    (data) =>
      data.status === "approved" || data.reviewerNotes.trim().length >= 5,
    {
      message:
        "Add brief feedback (at least 5 characters) when requesting revision or rejecting.",
      path: ["reviewerNotes"],
    },
  );

export function isValidCalibrationDomainValue(
  value: string,
): value is CalibrationDomain {
  return (CALIBRATION_DOMAINS as readonly string[]).includes(value);
}
