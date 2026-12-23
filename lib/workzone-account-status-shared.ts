export const WORKZONE_ACCOUNT_STATUSES = [
  "no_existing_account",
  "existing_active_account",
  "pending_onboarding",
  "inactive_account",
  "existing_requires_binding",
  "ambiguous_or_unavailable",
] as const;

export type WorkzoneAccountStatus = (typeof WORKZONE_ACCOUNT_STATUSES)[number];

export const WORKZONE_ACCOUNT_STATUS_LABELS: Record<WorkzoneAccountStatus, string> = {
  no_existing_account: "No existing account",
  existing_active_account: "Existing active account",
  pending_onboarding: "Pending onboarding",
  inactive_account: "Inactive account",
  existing_requires_binding: "Existing account requires identity binding",
  ambiguous_or_unavailable: "Ambiguous match / unable to verify",
};

export type WorkzoneAccountSummary = {
  workzoneUserId: string;
  displayName: string;
  maskedEmail: string;
  accountActive: boolean;
  hasLoginCredentials: boolean;
  role: "EMPLOYEE";
  onboardingStatus: string | null;
  onboardingId: string | null;
  assignedProjectCount: number;
  assignedProjects: Array<{ projectId: string; name: string; role: string }>;
  signedContractCount: number;
  unsignedContractCount: number;
  linkReviewEligible: boolean;
};

export type WorkzoneAccountDetectionItem = {
  key: string;
  applicantId: string | null;
  applicantName: string | null;
  applicantEmail: string | null;
  emailVerified: boolean;
  consentCurrent: boolean;
  banned: boolean;
  shortlistedApplicationId: string | null;
  status: WorkzoneAccountStatus;
  statusLabel: string;
  reasonCode: string;
  verifiedBinding: boolean;
  canOnboardNew: boolean;
  canReviewExisting: boolean;
  workzoneAccount: WorkzoneAccountSummary | null;
};

export type WorkzoneAccountStatusCounts = Record<WorkzoneAccountStatus, number> & {
  total: number;
};

export type WorkzoneAccountStatusResponse = {
  batchId: string;
  checkedAt: string;
  lookupAvailable: boolean;
  error?: string;
  counts: WorkzoneAccountStatusCounts;
  items: WorkzoneAccountDetectionItem[];
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function emptyStatusCounts(): WorkzoneAccountStatusCounts {
  return {
    no_existing_account: 0,
    existing_active_account: 0,
    pending_onboarding: 0,
    inactive_account: 0,
    existing_requires_binding: 0,
    ambiguous_or_unavailable: 0,
    total: 0,
  };
}

export function countWorkzoneStatuses(
  items: ReadonlyArray<{ status: WorkzoneAccountStatus }>,
): WorkzoneAccountStatusCounts {
  const counts = emptyStatusCounts();
  for (const item of items) {
    counts[item.status] = (counts[item.status] ?? 0) + 1;
    counts.total++;
  }
  return counts;
}

export function filterByWorkzoneStatus<T extends { status: WorkzoneAccountStatus }>(
  items: ReadonlyArray<T>,
  statusFilter: string | null | undefined,
): T[] {
  if (!statusFilter || statusFilter === "all") return [...items];
  if (!(WORKZONE_ACCOUNT_STATUSES as readonly string[]).includes(statusFilter)) {
    return [];
  }
  return items.filter((item) => item.status === statusFilter);
}

/**
 * Only selects records confirmed to have NO existing Workzone account.
 * Never selects ambiguous, unavailable, pending, inactive, or existing matches.
 */
export function selectOnboardableWithoutAccount<
  T extends { status: WorkzoneAccountStatus; canOnboardNew: boolean },
>(items: ReadonlyArray<T>): T[] {
  return items.filter(
    (item) => item.status === "no_existing_account" && item.canOnboardNew === true,
  );
}

export function describeWorkzoneReason(reasonCode: string): string {
  const labels: Record<string, string> = {
    no_match: "No matching Workzone employee account found",
    verified_active_employee: "Verified active Workzone employee binding",
    pending_identity_link_approval: "Identity link pending approval in Workzone",
    unlinked_email_match: "Email matches an existing Workzone account; verified binding required",
    deleted_user: "Linked Workzone account is deleted",
    exited_employee: "Workzone employee has been offboarded",
    inactive_user: "Workzone account is deactivated",
    onboarding_incomplete_inactive: "Previous onboarding ended before activation",
    pending_account_setup: "Account exists awaiting initial password/setup",
    active_onboarding_email_match: "Pending onboarding matches this email",
    careers_ambiguous_identity: "Careers identity is flagged for manual review",
    verified_binding_email_mismatch: "Verified binding email differs from Careers email",
    multiple_email_matches: "Multiple Workzone accounts share this normalized email",
    reserved_or_admin_account: "Matches a reserved or administrator account",
    bound_to_different_applicant: "Workzone account is bound to a different applicant",
    lookup_unavailable: "Workzone verification service unavailable",
    invalid_lookup_input: "Missing or invalid identity information",
    invalid_response: "Could not validate Workzone verification response",
  };
  if (labels[reasonCode]) return labels[reasonCode];
  if (reasonCode.startsWith("active_onboarding_")) {
    const stage = reasonCode.slice("active_onboarding_".length).replaceAll("_", " ");
    return `Onboarding in progress (${stage})`;
  }
  return reasonCode.replaceAll("_", " ");
}
