"use client";

import { AlertTriangle, LoaderCircle, RefreshCw, UserCheck, UserPlus } from "lucide-react";
import {
  WORKZONE_ACCOUNT_STATUSES,
  WORKZONE_ACCOUNT_STATUS_LABELS,
  describeWorkzoneReason,
  type WorkzoneAccountDetectionItem,
  type WorkzoneAccountStatus,
  type WorkzoneAccountStatusCounts,
  type WorkzoneAccountStatusResponse,
} from "@/lib/workzone-account-status-shared";

export type WorkzoneDetectionTarget = {
  key: string;
  applicantId?: string | null;
  email?: string | null;
};

const CHUNK_SIZE = 100;

export async function fetchWorkzoneAccountStatusesClient(params: {
  source: "applications" | "talent_bench" | "recruiter_contacts";
  mode: "auto" | "manual" | "batch";
  targets: WorkzoneDetectionTarget[];
  signal?: AbortSignal;
}): Promise<WorkzoneAccountStatusResponse> {
  const { source, mode, targets, signal } = params;
  if (!targets.length) {
    return {
      batchId: "empty",
      checkedAt: new Date().toISOString(),
      lookupAvailable: true,
      counts: {
        no_existing_account: 0,
        existing_active_account: 0,
        pending_onboarding: 0,
        inactive_account: 0,
        existing_requires_binding: 0,
        ambiguous_or_unavailable: 0,
        total: 0,
      },
      items: [],
    };
  }

  const allItems: WorkzoneAccountDetectionItem[] = [];
  let lookupAvailable = true;
  let lastError: string | undefined;
  let lastBatchId = "";
  let lastCheckedAt = new Date().toISOString();

  for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
    const chunk = targets.slice(i, i + CHUNK_SIZE);
    const res = await fetch("/api/admin/recruitment/account-status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      signal,
      body: JSON.stringify({
        source,
        mode,
        targets: chunk.map((t) => ({
          key: t.key,
          ...(t.applicantId ? { applicantId: t.applicantId } : {}),
          ...(t.email ? { email: t.email } : {}),
        })),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<WorkzoneAccountStatusResponse> & {
      error?: string;
    };
    if (!res.ok || !Array.isArray(data.items)) {
      lookupAvailable = false;
      lastError = data.error || "Unable to verify Workzone account status.";
      for (const t of chunk) {
        allItems.push({
          key: t.key,
          applicantId: t.applicantId ?? null,
          applicantName: null,
          applicantEmail: t.email ? t.email.trim().toLowerCase() : null,
          emailVerified: false,
          consentCurrent: false,
          banned: false,
          shortlistedApplicationId: null,
          status: "ambiguous_or_unavailable",
          statusLabel: WORKZONE_ACCOUNT_STATUS_LABELS.ambiguous_or_unavailable,
          reasonCode: "lookup_unavailable",
          verifiedBinding: false,
          canOnboardNew: false,
          canReviewExisting: false,
          workzoneAccount: null,
        });
      }
      continue;
    }
    if (data.lookupAvailable === false) {
      lookupAvailable = false;
      lastError = data.error || lastError;
    }
    if (data.batchId) lastBatchId = data.batchId;
    if (data.checkedAt) lastCheckedAt = data.checkedAt;
    allItems.push(...data.items);
  }

  const counts: WorkzoneAccountStatusCounts = {
    no_existing_account: 0,
    existing_active_account: 0,
    pending_onboarding: 0,
    inactive_account: 0,
    existing_requires_binding: 0,
    ambiguous_or_unavailable: 0,
    total: 0,
  };
  for (const item of allItems) {
    counts[item.status]++;
    counts.total++;
  }

  return {
    batchId: lastBatchId || "batch",
    checkedAt: lastCheckedAt,
    lookupAvailable,
    ...(lastError ? { error: lastError } : {}),
    counts,
    items: allItems,
  };
}

export function WorkzoneStatusBadge({
  item,
  loading = false,
  refreshing = false,
  onRefresh,
  onReviewExisting,
}: {
  item?: WorkzoneAccountDetectionItem | null;
  loading?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onReviewExisting?: (item: WorkzoneAccountDetectionItem) => void;
}) {
  if (loading && !item) {
    return (
      <div className="wz-status-cell">
        <span className="wz-status-badge wz-status-checking">
          <LoaderCircle size={13} className="animate-spin" aria-hidden="true" />
          Checking Workzone…
        </span>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="wz-status-cell">
        <span className="wz-status-badge wz-status-ambiguous_or_unavailable">
          Not checked yet
        </span>
        {onRefresh && (
          <button
            type="button"
            className="wz-inline-refresh"
            disabled={refreshing}
            onClick={onRefresh}
            aria-label="Check Workzone account status"
          >
            <RefreshCw size={12} aria-hidden="true" /> Check
          </button>
        )}
      </div>
    );
  }

  const subDetail =
    item.status === "existing_active_account" && item.workzoneAccount
      ? `Verified · ${item.workzoneAccount.assignedProjectCount} project${item.workzoneAccount.assignedProjectCount === 1 ? "" : "s"}`
      : item.status === "existing_requires_binding" && item.workzoneAccount
        ? `Match: ${item.workzoneAccount.maskedEmail}`
        : describeWorkzoneReason(item.reasonCode);

  const showReviewExisting =
    Boolean(onReviewExisting) &&
    item.canReviewExisting &&
    item.status !== "no_existing_account";

  return (
    <div className="wz-status-cell">
      <span className={`wz-status-badge wz-status-${item.status}`}>
        {WORKZONE_ACCOUNT_STATUS_LABELS[item.status]}
      </span>
      <small className="wz-status-detail">{subDetail}</small>
      <div className="wz-status-actions">
        {onRefresh && (
          <button
            type="button"
            className="wz-inline-refresh"
            disabled={refreshing}
            onClick={onRefresh}
            aria-label={`Refresh Workzone status for ${item.applicantName || item.applicantEmail || item.key}`}
          >
            {refreshing ? (
              <LoaderCircle size={12} className="animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw size={12} aria-hidden="true" />
            )}
            Refresh
          </button>
        )}
        {showReviewExisting && onReviewExisting && (
          <button
            type="button"
            className="button small secondary wz-review-btn"
            onClick={() => onReviewExisting(item)}
          >
            <UserCheck size={13} aria-hidden="true" />
            Review Existing Account
          </button>
        )}
      </div>
    </div>
  );
}

export function WorkzoneStatusFilterBar({
  counts,
  activeFilter,
  onFilterChange,
  checking,
  lookupAvailable,
  lookupError,
  checkedAt,
  onBatchRefresh,
  noAccountCount,
  selectedCount = 0,
  onSelectNoAccount,
  onClearSelection,
  onBatchOnboard,
  selectButtonLabel,
  onboardButtonLabel,
}: {
  counts: WorkzoneAccountStatusCounts;
  activeFilter: "all" | WorkzoneAccountStatus;
  onFilterChange: (next: "all" | WorkzoneAccountStatus) => void;
  checking: boolean;
  lookupAvailable: boolean;
  lookupError?: string;
  checkedAt?: string | null;
  onBatchRefresh: () => void;
  noAccountCount?: number;
  selectedCount?: number;
  onSelectNoAccount?: () => void;
  onClearSelection?: () => void;
  onBatchOnboard?: () => void;
  selectButtonLabel?: string;
  onboardButtonLabel?: string;
}) {
  const formattedTime = checkedAt
    ? new Date(checkedAt).toLocaleTimeString("en-PH", {
        hour: "numeric",
        minute: "2-digit",
        timeZone: "Asia/Manila",
      }) + " PHT"
    : null;

  return (
    <section className="wz-filter-panel" aria-label="Workzone account detection controls">
      <div className="wz-filter-top">
        <div className="wz-filter-meta">
          <strong>Workzone Account Detection</strong>
          <span>
            {checking
              ? "Verifying accounts with Workzone…"
              : formattedTime
                ? `Saved on server · Checked ${formattedTime}`
                : "Automatic check ready"}
          </span>
        </div>
        <div className="wz-filter-buttons">
          <button
            type="button"
            className="button small secondary"
            disabled={checking}
            onClick={onBatchRefresh}
          >
            {checking ? (
              <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw size={14} aria-hidden="true" />
            )}
            Batch Check / Refresh All
          </button>
          {onSelectNoAccount && (noAccountCount ?? 0) > 0 && (
            <button
              type="button"
              className="button small secondary"
              disabled={checking || !lookupAvailable}
              onClick={onSelectNoAccount}
            >
              {selectButtonLabel ||
                `Select without existing account (${noAccountCount})`}
            </button>
          )}
          {onClearSelection && selectedCount > 0 && (
            <button
              type="button"
              className="button small secondary"
              disabled={checking}
              onClick={onClearSelection}
            >
              Clear ({selectedCount})
            </button>
          )}
          {onBatchOnboard && selectedCount > 0 && (
            <button
              type="button"
              className="button small"
              disabled={checking}
              onClick={onBatchOnboard}
            >
              <UserPlus size={14} aria-hidden="true" />
              {onboardButtonLabel || `Review & Onboard Selected (${selectedCount})`}
            </button>
          )}
        </div>
      </div>

      {!lookupAvailable && (
        <div className="wz-unavailable-alert" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <div>
            <strong>Unable to verify Workzone accounts.</strong>{" "}
            {lookupError || "Workzone verification is temporarily unavailable."}{" "}
            No applicant is treated as lacking an account until verification succeeds.
          </div>
          <button
            type="button"
            className="button small secondary"
            disabled={checking}
            onClick={onBatchRefresh}
          >
            Retry verification
          </button>
        </div>
      )}

      <div className="wz-status-pills" role="group" aria-label="Filter by Workzone account status">
        <button
          type="button"
          className="wz-pill"
          aria-pressed={activeFilter === "all"}
          onClick={() => onFilterChange("all")}
        >
          All <b>{counts.total}</b>
        </button>
        {WORKZONE_ACCOUNT_STATUSES.map((status) => (
          <button
            type="button"
            key={status}
            className={`wz-pill wz-pill-${status}`}
            aria-pressed={activeFilter === status}
            onClick={() => onFilterChange(status)}
          >
            {WORKZONE_ACCOUNT_STATUS_LABELS[status]} <b>{counts[status]}</b>
          </button>
        ))}
      </div>
    </section>
  );
}
