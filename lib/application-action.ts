import type { CalibrationDomain } from "./calibration-catalog";
import { requiredVariety } from "./verification/projects";
import { withReturnPath } from "./return-path";

export type ApplicationActionState =
  | "signed_out"
  | "resume_missing"
  | "resume_ready"
  | "project_questions"
  | "draft_available"
  | "assessment_required"
  | "ready_to_submit"
  | "submitted"
  | "supplier";

export type ApplicationActionType = "link" | "review_modal" | "submit";

export interface ApplicationActionInput {
  jobId: string;
  title: string;
  adaptive: boolean;
  isSupplier: boolean;
  applied: boolean;
  applicationId?: string | null;
  signedIn: boolean;
  resumeRequired: boolean;
  resumeReady: boolean;
  hasDraft: boolean;
  assessmentTrack?: CalibrationDomain | "" | null;
  assessmentPassed?: boolean;
  surface: "card" | "detail";
}

export interface ResolvedApplicationAction {
  state: ApplicationActionState;
  label: string;
  accessibleLabel: string;
  actionType: ApplicationActionType;
  href?: string;
}

export function resolveApplicationAction(
  input: ApplicationActionInput,
): ResolvedApplicationAction {
  const {
    jobId,
    title,
    adaptive,
    isSupplier,
    applied,
    applicationId,
    signedIn,
    resumeRequired,
    resumeReady,
    hasDraft,
    assessmentTrack,
    assessmentPassed = false,
    surface,
  } = input;

  const targetPath = adaptive
    ? `/careers/jobs/${jobId}/apply`
    : `/careers/jobs/${jobId}`;

  if (applied) {
    return {
      state: "submitted",
      label: "View application",
      accessibleLabel: `View application for ${title}`,
      actionType: "link",
      href: `/careers/applications${applicationId ? `#app-${encodeURIComponent(applicationId)}` : ""}`,
    };
  }

  if (surface === "card" && requiredVariety(jobId)) {
    return {
      state: "assessment_required",
      label: "Verification & application",
      accessibleLabel: `Verification and application for ${title}`,
      actionType: "link",
      href: `/careers/jobs/${jobId}#apply-panel`,
    };
  }

  if (isSupplier) {
    return {
      state: "supplier",
      label: "Send an inquiry",
      accessibleLabel: `Send an inquiry for ${title}`,
      actionType: surface === "card" ? "link" : "submit",
      ...(surface === "card" ? { href: `/careers/jobs/${jobId}#apply-panel` } : {}),
    };
  }

  if (!signedIn) {
    return {
      state: "signed_out",
      label: "Sign in to apply",
      accessibleLabel: `Sign in to apply for ${title}`,
      actionType: "link",
      href: withReturnPath("/login", targetPath),
    };
  }

  if (assessmentTrack && !assessmentPassed) {
    return {
      state: "assessment_required",
      label: "Take required assessment",
      accessibleLabel: `Take required assessment for ${title}`,
      actionType: "link",
      href: `/calibration?domain=${encodeURIComponent(assessmentTrack)}&next=${encodeURIComponent(targetPath)}`,
    };
  }

  if (adaptive && hasDraft) {
    return {
      state: "draft_available",
      label: "Continue application",
      accessibleLabel: `Continue application for ${title}`,
      actionType: "link",
      href: `/careers/jobs/${jobId}/apply`,
    };
  }

  if (resumeRequired && !resumeReady) {
    return {
      state: "resume_missing",
      label: "Add résumé",
      accessibleLabel: `Add résumé for ${title}`,
      actionType: "link",
      href: withReturnPath("/onboarding", targetPath),
    };
  }

  if (adaptive) {
    return {
      state: "project_questions",
      label: "Start application",
      accessibleLabel: `Start application for ${title}`,
      actionType: "link",
      href: `/careers/jobs/${jobId}/apply`,
    };
  }

  if (surface === "card") {
    return {
      state: "resume_ready",
      label: "Review application",
      accessibleLabel: `Review application for ${title}`,
      actionType: "review_modal",
    };
  }

  return {
    state: "ready_to_submit",
    label: "Submit application",
    accessibleLabel: `Submit application for ${title}`,
    actionType: "submit",
  };
}
