import type { OnboardingState } from "./unified-recruitment";
import { statusLabels, type applicationStatuses } from "./validation";

export type ApplicationStatus = (typeof applicationStatuses)[number];

export interface OnboardingSummaryInput {
  status: OnboardingState;
  targetProjectName?: string | null;
  targetProjectRole?: string | null;
  updatedAt?: string | null;
}

export interface TimelineEvent {
  label: string;
  dateIso: string;
}

export interface DescribedApplicationStatus {
  label: string;
  explanation: string;
  whoActsNext: "ACES recruitment" | "You" | "No action needed";
  latestDateIso: string;
  timeline: TimelineEvent[];
}

export interface WorkzoneTransitionView {
  state: "pending" | "ready" | "completed" | "needs_help" | "none";
  badgeLabel: string;
  title: string;
  explanation: string;
  accountNote: string;
  nextScreenNote: string;
  showAction: boolean;
  actionLabel?: string;
  actionHref?: string;
  helpHref?: string;
}

const WORKZONE_HOME_URL = "https://workplace.acesintelligence.xyz";
const HELP_MAILTO = "mailto:careers@acesintelligence.xyz?subject=ACES%20Workzone%20onboarding%20help";

function parseTime(iso?: string | null): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export function describeApplicationStatus(
  status: ApplicationStatus,
  submittedAt: string,
  onboarding?: OnboardingSummaryInput | null,
  latestEmailAt?: string | null,
  recordedEvents?: TimelineEvent[],
): DescribedApplicationStatus {
  const label = statusLabels[status];
  const rawTimeline: TimelineEvent[] = [
    { label: "Application submitted", dateIso: submittedAt },
  ];

  if (latestEmailAt) {
    rawTimeline.push({
      label: "Latest message from recruitment",
      dateIso: latestEmailAt,
    });
  }

  if (onboarding?.updatedAt) {
    const onboardingEventLabel: Partial<Record<OnboardingState, string>> = {
      onboarding_invited: "Workzone invitation sent",
      email_verified: "Workzone email verified",
      contract_pending: "Workzone agreement pending",
      ready_for_activation: "Workzone activation pending",
      active_assigned: "Active in ACES Workzone",
      expired: "Workzone invitation expired",
      failed: "Workzone invitation needs help",
      withdrawn: "Workzone onboarding withdrawn",
      cancelled: "Workzone invitation cancelled",
    };
    const eventLabel = onboardingEventLabel[onboarding.status];
    if (eventLabel) {
      rawTimeline.push({ label: eventLabel, dateIso: onboarding.updatedAt });
    }
  }

  if (recordedEvents?.length) {
    rawTimeline.push(...recordedEvents);
  }

  const seen = new Set<string>();
  const timeline: TimelineEvent[] = [];
  for (const event of rawTimeline) {
    const ms = parseTime(event.dateIso);
    const minuteBucket = ms ? Math.floor(ms / 60000) : 0;
    const key = `${event.label.toLowerCase()}|${minuteBucket}`;
    if (seen.has(key)) continue;
    seen.add(key);
    timeline.push(event);
  }

  timeline.sort((a, b) => parseTime(a.dateIso) - parseTime(b.dateIso));
  const latestDateIso = timeline[timeline.length - 1]?.dateIso ?? submittedAt;

  if (onboarding) {
    if (
      onboarding.status === "onboarding_invited" ||
      onboarding.status === "email_verified" ||
      onboarding.status === "contract_pending"
    ) {
      return {
        label,
        explanation:
          onboarding.status === "contract_pending"
            ? "Your ACES Workzone agreement is waiting for your signature."
            : "Your ACES Workzone onboarding invitation is ready to complete.",
        whoActsNext: "You",
        latestDateIso,
        timeline,
      };
    }
    if (onboarding.status === "ready_for_activation") {
      return {
        label,
        explanation:
          "You finished setup. Recruitment is completing final activation in ACES Workzone.",
        whoActsNext: "ACES recruitment",
        latestDateIso,
        timeline,
      };
    }
    if (onboarding.status === "active_assigned") {
      return {
        label,
        explanation: "You are active and assigned to your project in ACES Workzone.",
        whoActsNext: "No action needed",
        latestDateIso,
        timeline,
      };
    }
    if (
      onboarding.status === "expired" ||
      onboarding.status === "failed" ||
      onboarding.status === "cancelled" ||
      onboarding.status === "withdrawn"
    ) {
      return {
        label,
        explanation:
          "There is an issue with your ACES Workzone invitation. Contact recruitment for a fresh link or status check.",
        whoActsNext: "You",
        latestDateIso,
        timeline,
      };
    }
  }

  switch (status) {
    case "submitted":
      return {
        label,
        explanation:
          "Your application is in the queue. Recruitment will review your profile and submitted materials.",
        whoActsNext: "ACES recruitment",
        latestDateIso,
        timeline,
      };
    case "reviewing":
      return {
        label,
        explanation:
          "Recruitment is currently reviewing your application for this role.",
        whoActsNext: "ACES recruitment",
        latestDateIso,
        timeline,
      };
    case "shortlisted":
      return {
        label,
        explanation:
          "Recruitment is reviewing project assignments. No ACES Workzone onboarding link has been issued yet.",
        whoActsNext: "ACES recruitment",
        latestDateIso,
        timeline,
      };
    case "hired":
      return {
        label,
        explanation:
          "You have been selected for this role. Check your email or onboarding details below for ACES Workzone access.",
        whoActsNext: "ACES recruitment",
        latestDateIso,
        timeline,
      };
    case "not_selected":
      return {
        label,
        explanation:
          "This application was not selected for this role. Your record remains here for reference.",
        whoActsNext: "No action needed",
        latestDateIso,
        timeline,
      };
  }
}

export function describeWorkzoneTransition(
  applicationStatus: ApplicationStatus,
  onboarding: OnboardingSummaryInput | null | undefined,
  applicantEmail: string,
): WorkzoneTransitionView {
  const emailHint = applicantEmail
    ? `Use your ${applicantEmail} account.`
    : "Use the same email address attached to your ACES Careers profile.";

  if (onboarding) {
    switch (onboarding.status) {
      case "onboarding_invited":
      case "email_verified":
        return {
          state: "ready",
          badgeLabel: "Ready",
          title: "Complete ACES Workzone setup",
          explanation:
            "Your invitation has been issued. Open your invitation email or sign in to finish setting up your account.",
          accountNote: emailHint,
          nextScreenNote:
            "Next screen asks you to confirm your email, set up login access, and review your contractor agreement.",
          showAction: true,
          actionLabel: "Open ACES Workzone",
          actionHref: WORKZONE_HOME_URL,
        };
      case "contract_pending":
        return {
          state: "ready",
          badgeLabel: "Action needed",
          title: "Sign your agreement in ACES Workzone",
          explanation:
            "Your account is active, and a project agreement is waiting for your electronic signature.",
          accountNote: emailHint,
          nextScreenNote:
            "Next screen shows your pending agreement(s) for review and e-signature.",
          showAction: true,
          actionLabel: "Open ACES Workzone",
          actionHref: WORKZONE_HOME_URL,
        };
      case "ready_for_activation":
        return {
          state: "pending",
          badgeLabel: "Pending approval",
          title: "Awaiting final activation",
          explanation:
            "Your onboarding steps are submitted. The ACES team is finishing final project activation.",
          accountNote: emailHint,
          nextScreenNote:
            "No further form is needed right now. You will receive an email once your project unlocks.",
          showAction: false,
        };
      case "active_assigned":
        return {
          state: "completed",
          badgeLabel: "Completed",
          title: "Active in ACES Workzone",
          explanation: onboarding.targetProjectName
            ? `Your assignment to ${onboarding.targetProjectName} is active.`
            : "Your ACES Workzone account and project assignment are active.",
          accountNote: emailHint,
          nextScreenNote:
            "Open Workzone to view project guidelines, claim tasks, and track payouts.",
          showAction: true,
          actionLabel: "Open ACES Workzone",
          actionHref: WORKZONE_HOME_URL,
        };
      case "expired":
      case "failed":
      case "cancelled":
      case "withdrawn":
        return {
          state: "needs_help",
          badgeLabel: "Needs help",
          title:
            onboarding.status === "expired"
              ? "Invitation expired"
              : onboarding.status === "withdrawn"
                ? "Onboarding withdrawn"
                : "Onboarding needs attention",
          explanation:
            "This Workzone invitation cannot be used right now. Contact ACES recruitment so we can issue a fresh link or clarify next steps.",
          accountNote: emailHint,
          nextScreenNote:
            "Do not create a duplicate Workzone account with a different email address.",
          showAction: false,
          helpHref: HELP_MAILTO,
        };
      case "shortlisted":
        break;
    }
  }

  if (applicationStatus === "shortlisted" || applicationStatus === "hired") {
    return {
      state: "pending",
      badgeLabel: "Pending",
      title:
        applicationStatus === "hired"
          ? "Workzone invitation pending"
          : "No Workzone link issued yet",
      explanation:
        applicationStatus === "hired"
          ? "You are marked as hired, and your ACES Workzone invitation is being prepared."
          : "Being shortlisted does not automatically start onboarding. If selected for assignment, recruitment will send a single-use invitation link.",
      accountNote: `We will email ${applicantEmail || "your profile email"} when an invitation is ready.`,
      nextScreenNote:
        "When invited, Workzone will ask you to verify your email, review terms, and sign your agreement.",
      showAction: false,
    };
  }

  return {
    state: "none",
    badgeLabel: "",
    title: "",
    explanation: "",
    accountNote: "",
    nextScreenNote: "",
    showAction: false,
  };
}
