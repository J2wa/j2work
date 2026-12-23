import { NextResponse } from "next/server";

function envTrue(name: string): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

/**
 * All Prompt 3 capabilities default to OFF unless explicitly enabled via
 * environment flags. Keep new features disabled by default in production.
 */
export function isP3MasterEnabled(): boolean {
  return envTrue("CAREERS_P3_ENABLED");
}

export function isEmailVerificationEnabled(): boolean {
  return isP3MasterEnabled() || envTrue("CAREERS_EMAIL_VERIFICATION_ENABLED");
}

export function isRecruiterResolutionEnabled(): boolean {
  return isP3MasterEnabled() || envTrue("CAREERS_RECRUITER_RESOLUTION_ENABLED");
}

export function isWorkzoneEligibilityEnabled(): boolean {
  return isP3MasterEnabled() || envTrue("CAREERS_WORKZONE_ELIGIBILITY_ENABLED");
}

export function isWorkzoneSignerEnabled(): boolean {
  return isP3MasterEnabled() || envTrue("CAREERS_WORKZONE_SIGNER_ENABLED");
}

export function isUnifiedRecruitmentEnabled(): boolean {
  return envTrue("CAREERS_UNIFIED_RECRUITMENT_ENABLED");
}

/**
 * Prompt 3 verification and invitation flows default to local mock delivery.
 * Set CAREERS_MAIL_DELIVERY_MODE=live in production only after Resend is verified.
 */
export function isMockMailDeliveryOnly(): boolean {
  return process.env.CAREERS_MAIL_DELIVERY_MODE?.trim().toLowerCase() !== "live";
}

export function featureDisabledResponse(feature: string) {
  return NextResponse.json(
    {
      error: "This feature is not enabled.",
      code: "feature_disabled",
      feature,
    },
    { status: 404 },
  );
}
