import type { ApplicationStatus, OnboardingSummaryInput, TimelineEvent } from "./applicant-portal";

export type MilestoneState =
  | "completed"
  | "current"
  | "upcoming"
  | "stopped"
  | "issue";

export interface ApplicationMilestoneStep {
  key:
    | "submitted"
    | "review"
    | "shortlisted"
    | "workzone_invite"
    | "active_pod";
  label: string;
  state: MilestoneState;
  detail: string;
  dateIso: string | null;
}

function findTimelineDate(
  timeline: TimelineEvent[] | undefined,
  patterns: RegExp[],
): string | null {
  if (!timeline?.length) return null;
  for (const event of timeline) {
    if (patterns.some((pattern) => pattern.test(event.label))) {
      return event.dateIso || null;
    }
  }
  return null;
}

export function buildApplicationMilestones({
  status,
  submittedAtIso,
  onboarding,
  timeline,
}: {
  status: ApplicationStatus;
  submittedAtIso: string;
  onboarding?: OnboardingSummaryInput | null;
  timeline?: TimelineEvent[];
}): ApplicationMilestoneStep[] {
  const onboardingStatus = onboarding?.status ?? null;
  const hasRealOnboarding = Boolean(
    onboardingStatus && onboardingStatus !== "shortlisted",
  );
  const onboardingUpdatedAt = onboarding?.updatedAt ?? null;

  const isReviewCompleted =
    status === "shortlisted" ||
    status === "hired" ||
    status === "not_selected" ||
    hasRealOnboarding;

  const reviewStep: ApplicationMilestoneStep = isReviewCompleted
    ? {
        key: "review",
        label: "Review",
        state: "completed",
        detail: "Reviewed",
        dateIso: findTimelineDate(timeline, [
          /review/i,
          /shortlist/i,
          /hired/i,
          /not selected/i,
        ]),
      }
    : status === "reviewing"
      ? {
          key: "review",
          label: "Review",
          state: "current",
          detail: "Under review",
          dateIso: findTimelineDate(timeline, [/review/i]),
        }
      : {
          key: "review",
          label: "Review",
          state: "current",
          detail: "In queue",
          dateIso: null,
        };

  let shortlistedStep: ApplicationMilestoneStep;
  if (status === "not_selected") {
    shortlistedStep = {
      key: "shortlisted",
      label: "Shortlisted",
      state: "stopped",
      detail: "Not selected",
      dateIso: findTimelineDate(timeline, [/not selected/i]),
    };
  } else if (status === "hired" || hasRealOnboarding) {
    shortlistedStep = {
      key: "shortlisted",
      label: "Shortlisted",
      state: "completed",
      detail: "Selected",
      dateIso: findTimelineDate(timeline, [/shortlist/i, /hired/i]),
    };
  } else if (status === "shortlisted") {
    shortlistedStep = {
      key: "shortlisted",
      label: "Shortlisted",
      state: "current",
      detail: "Selection review — no link yet",
      dateIso: findTimelineDate(timeline, [/shortlist/i]),
    };
  } else {
    shortlistedStep = {
      key: "shortlisted",
      label: "Shortlisted",
      state: "upcoming",
      detail: "Pending review",
      dateIso: null,
    };
  }

  let inviteStep: ApplicationMilestoneStep;
  if (
    onboardingStatus === "ready_for_activation" ||
    onboardingStatus === "active_assigned"
  ) {
    inviteStep = {
      key: "workzone_invite",
      label: "Workzone Invite",
      state: "completed",
      detail: "Completed",
      dateIso: onboardingUpdatedAt,
    };
  } else if (
    onboardingStatus === "onboarding_invited" ||
    onboardingStatus === "email_verified" ||
    onboardingStatus === "contract_pending"
  ) {
    inviteStep = {
      key: "workzone_invite",
      label: "Workzone Invite",
      state: "current",
      detail:
        onboardingStatus === "contract_pending"
          ? "Agreement pending"
          : "Action needed",
      dateIso: onboardingUpdatedAt,
    };
  } else if (
    onboardingStatus === "expired" ||
    onboardingStatus === "failed" ||
    onboardingStatus === "cancelled" ||
    onboardingStatus === "withdrawn"
  ) {
    inviteStep = {
      key: "workzone_invite",
      label: "Workzone Invite",
      state: "issue",
      detail: "Needs help",
      dateIso: onboardingUpdatedAt,
    };
  } else if (status === "not_selected") {
    inviteStep = {
      key: "workzone_invite",
      label: "Workzone Invite",
      state: "stopped",
      detail: "Closed",
      dateIso: null,
    };
  } else {
    inviteStep = {
      key: "workzone_invite",
      label: "Workzone Invite",
      state: "upcoming",
      detail: status === "hired" ? "Preparing invite" : "If selected",
      dateIso: null,
    };
  }

  let activePodStep: ApplicationMilestoneStep;
  if (onboardingStatus === "active_assigned") {
    activePodStep = {
      key: "active_pod",
      label: "Active Pod",
      state: "completed",
      detail: onboarding?.targetProjectName || "Active",
      dateIso: onboardingUpdatedAt,
    };
  } else if (onboardingStatus === "ready_for_activation") {
    activePodStep = {
      key: "active_pod",
      label: "Active Pod",
      state: "current",
      detail: "Final activation",
      dateIso: onboardingUpdatedAt,
    };
  } else {
    activePodStep = {
      key: "active_pod",
      label: "Active Pod",
      state: "upcoming",
      detail: "Project start",
      dateIso: null,
    };
  }

  return [
    {
      key: "submitted",
      label: "Submitted",
      state: "completed",
      detail: "Received",
      dateIso: submittedAtIso,
    },
    reviewStep,
    shortlistedStep,
    inviteStep,
    activePodStep,
  ];
}
