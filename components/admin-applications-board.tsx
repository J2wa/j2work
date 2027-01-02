"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, FileText, PanelRightOpen } from "lucide-react";
import { statusLabels, type applicationStatuses } from "@/lib/validation";
import type { SentApplicantEmail } from "@/lib/applicant-email-history";
import {
  countWorkzoneStatuses,
  type WorkzoneAccountDetectionItem,
  type WorkzoneAccountStatus,
} from "@/lib/workzone-account-status-shared";
import { ApplicantReviewDrawer } from "./applicant-review-drawer";
import { ReviewExistingAccountModal } from "./review-existing-account-modal";
import { BatchReviewOnboardModal } from "./review-onboard-modal";
import {
  WorkzoneStatusBadge,
  WorkzoneStatusFilterBar,
  fetchWorkzoneAccountStatusesClient,
} from "./workzone-account-ui";

export type AdminApplicationRow = {
  id: string;
  portalApplication: boolean;
  applicantId: string;
  name: string;
  email: string;
  emailVerified?: boolean;
  phone: string;
  title: string;
  resumeExt: string;
  snapshot?: import("@/lib/intake").Snapshot | null;
  submittedAtLabel: string;
  status: (typeof applicationStatuses)[number];
  note: string;
  delivery: string | null;
  emailError: string | null;
  onboardingStatus: string | null;
  onboardingProjectName: string | null;
  emails: SentApplicantEmail[];
  activity?: Array<{ label: string; dateIso: string }>;
};

function canReview(item: WorkzoneAccountDetectionItem | undefined) {
  return (
    (item?.status === "no_existing_account" && item.canOnboardNew) ||
    (item?.status === "existing_active_account" && item.verifiedBinding)
  );
}

export function AdminApplicationsBoard({
  rows,
  careersFromEmail,
  aiDraftAvailable,
  unifiedRecruitmentEnabled,
  initialSelectedId = null,
  initialWorkzoneDetection = {},
  initialWorkzoneCheckedAt = null,
}: {
  rows: AdminApplicationRow[];
  careersFromEmail: string | null;
  aiDraftAvailable: boolean;
  unifiedRecruitmentEnabled: boolean;
  initialSelectedId?: string | null;
  initialWorkzoneDetection?: Record<string, WorkzoneAccountDetectionItem>;
  initialWorkzoneCheckedAt?: string | null;
}) {
  const router = useRouter();
  const [detectionByKey, setDetectionByKey] = useState<
    Record<string, WorkzoneAccountDetectionItem>
  >(initialWorkzoneDetection);
  const detectionByKeyRef = useRef(detectionByKey);
  useEffect(() => {
    detectionByKeyRef.current = detectionByKey;
  }, [detectionByKey]);
  const [checking, setChecking] = useState(false);
  const [refreshingKeys, setRefreshingKeys] = useState<Record<string, boolean>>(
    {},
  );
  const [lookupAvailable, setLookupAvailable] = useState(true);
  const [lookupError, setLookupError] = useState<string | undefined>();
  const [checkedAt, setCheckedAt] = useState<string | null>(
    initialWorkzoneCheckedAt,
  );
  const [statusFilter, setStatusFilter] = useState<
    "all" | WorkzoneAccountStatus
  >("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeRowId, setActiveRowId] = useState<string | null>(
    initialSelectedId,
  );
  const [reviewItem, setReviewItem] = useState<{
    item: WorkzoneAccountDetectionItem;
    applicationId: string;
  } | null>(null);
  const [batchModalOpen, setBatchModalOpen] = useState(false);

  const runCheck = useCallback(
    async (
      mode: "auto" | "manual" | "batch",
      targetRows: AdminApplicationRow[],
    ) => {
      if (!unifiedRecruitmentEnabled || !targetRows.length) return;
      if (mode === "manual" && targetRows.length === 1) {
        setRefreshingKeys((prev) => ({ ...prev, [targetRows[0].id]: true }));
      } else {
        setChecking(true);
      }
      try {
        const res = await fetchWorkzoneAccountStatusesClient({
          source: "applications",
          mode,
          targets: targetRows.map((r) => ({
            key: r.id,
            applicantId: r.applicantId,
            email: r.email,
          })),
        });
        setDetectionByKey((prev) => {
          const next = { ...prev };
          for (const item of res.items) next[item.key] = item;
          detectionByKeyRef.current = next;
          return next;
        });
        setLookupAvailable(res.lookupAvailable);
        setLookupError(res.error);
        setCheckedAt(res.checkedAt);
        if (mode !== "manual") {
          setSelectedIds((prev) =>
            prev.filter((appId) => {
              const found = res.items.find((i) => i.key === appId);
              return found ? canReview(found) : true;
            }),
          );
        }
      } finally {
        if (mode === "manual" && targetRows.length === 1) {
          setRefreshingKeys((prev) => {
            const next = { ...prev };
            delete next[targetRows[0].id];
            return next;
          });
        } else {
          setChecking(false);
        }
      }
    },
    [unifiedRecruitmentEnabled],
  );

  useEffect(() => {
    if (!unifiedRecruitmentEnabled || !rows.length) return;
    const uncheckedRows = rows.filter((r) => !detectionByKeyRef.current[r.id]);
    if (!uncheckedRows.length) return;
    const timer = window.setTimeout(() => {
      void runCheck("auto", uncheckedRows);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [unifiedRecruitmentEnabled, rows, runCheck]);

  const detectionItems = useMemo(
    () =>
      rows
        .map((r) => detectionByKey[r.id])
        .filter((v): v is WorkzoneAccountDetectionItem => Boolean(v)),
    [rows, detectionByKey],
  );

  const counts = useMemo(
    () => countWorkzoneStatuses(detectionItems),
    [detectionItems],
  );

  const visibleRows = useMemo(() => {
    if (!unifiedRecruitmentEnabled || statusFilter === "all") return rows;
    return rows.filter((r) => detectionByKey[r.id]?.status === statusFilter);
  }, [unifiedRecruitmentEnabled, statusFilter, rows, detectionByKey]);

  const activeIndex = useMemo(
    () =>
      activeRowId ? visibleRows.findIndex((r) => r.id === activeRowId) : -1,
    [activeRowId, visibleRows],
  );
  const activeRow = activeIndex >= 0 ? visibleRows[activeIndex] : null;

  const onboardableRows = useMemo(() => {
    if (!unifiedRecruitmentEnabled || !lookupAvailable) return [];
    return visibleRows.filter(
      (r) =>
        (r.portalApplication || r.status === "shortlisted") &&
        canReview(detectionByKey[r.id]) &&
        !(
          r.onboardingStatus &&
          ![
            "expired",
            "failed",
            "withdrawn",
            "cancelled",
            "active_assigned",
          ].includes(r.onboardingStatus)
        ),
    );
  }, [unifiedRecruitmentEnabled, lookupAvailable, detectionByKey, visibleRows]);

  // The backend accepts one application per person in a batch.
  const batchRows = useMemo(
    () =>
      onboardableRows.filter(
        (row, index) =>
          onboardableRows.findIndex(
            (other) => other.applicantId === row.applicantId,
          ) === index,
      ),
    [onboardableRows],
  );

  const selectedApplicants = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    const seen = new Set<string>();
    const list: Array<{
      applicantId: string;
      applicantName: string;
      applicationId: string;
    }> = [];
    for (const r of onboardableRows) {
      if (selectedSet.has(r.id) && !seen.has(r.applicantId)) {
        seen.add(r.applicantId);
        list.push({
          applicantId: r.applicantId,
          applicantName: r.name,
          applicationId: r.id,
        });
      }
    }
    return list;
  }, [selectedIds, onboardableRows]);

  function toggleRow(row: AdminApplicationRow, checked: boolean) {
    setSelectedIds((prev) => {
      if (!checked) return prev.filter((id) => id !== row.id);
      const others = prev.filter(
        (id) => rows.find((r) => r.id === id)?.applicantId !== row.applicantId,
      );
      return [...others, row.id];
    });
  }

  return (
    <>
      {unifiedRecruitmentEnabled && (
        <WorkzoneStatusFilterBar
          counts={counts}
          activeFilter={statusFilter}
          onFilterChange={(filter) => {
            setSelectedIds([]);
            setStatusFilter(filter);
          }}
          checking={checking}
          lookupAvailable={lookupAvailable}
          lookupError={lookupError}
          checkedAt={checkedAt}
          onBatchRefresh={() => void runCheck("batch", rows)}
          noAccountCount={batchRows.length}
          selectedCount={selectedApplicants.length}
          onSelectNoAccount={() => setSelectedIds(batchRows.map((r) => r.id))}
          onClearSelection={() => setSelectedIds([])}
          onBatchOnboard={() => setBatchModalOpen(true)}
          selectButtonLabel={`Select applicants (${batchRows.length})`}
        />
      )}

      {visibleRows.length ? (
        <div className="admin-table admin-applications-list">
          <table>
            <caption className="sr-only">Recruitment applications</caption>
            <thead>
              <tr>
                {unifiedRecruitmentEnabled && (
                  <th scope="col" className="wz-check-col">
                    Select
                  </th>
                )}
                <th scope="col">Applicant</th>
                <th scope="col">Role</th>
                <th scope="col">Submitted</th>
                <th scope="col">Status</th>
                <th scope="col">Next action</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((a) => {
                const detection = detectionByKey[a.id];
                const isEligibleForSelect = onboardableRows.some(
                  (r) => r.id === a.id,
                );
                const isSelected = selectedIds.includes(a.id);
                const isActive = activeRowId === a.id;
                const hasDeliveryIssue =
                  a.delivery === "failed" || a.delivery === "needs_review";
                const isDocx = a.resumeExt.toLowerCase() === "docx";

                return (
                  <tr
                    key={a.id}
                    className={isActive ? "is-reviewing-row" : undefined}
                  >
                    {unifiedRecruitmentEnabled && (
                      <td data-label="Select" className="wz-check-col">
                        <input
                          type="checkbox"
                          className="wz-row-checkbox"
                          aria-label={`Select ${a.name} for onboarding`}
                          checked={isSelected}
                          disabled={!isEligibleForSelect || checking}
                          onChange={(e) => toggleRow(a, e.target.checked)}
                        />
                      </td>
                    )}
                    <td data-label="Applicant">
                      <strong>{a.name}</strong>
                      <span>{a.email}</span>
                      {a.emailVerified !== undefined && (
                        <small
                          className={`wz-email-verify-pill ${a.emailVerified ? "is-verified" : "is-unverified"}`}
                        >
                          {a.emailVerified
                            ? "Email verified"
                            : "Email unverified"}
                        </small>
                      )}
                    </td>
                    <td data-label="Role">
                      <strong>{a.title}</strong>
                      <div className="application-row-meta">
                        {a.resumeExt ? (
                          <a
                            className="text-link"
                            href={`/api/admin/applications/${a.id}/resume${isDocx ? "" : "?preview=1"}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <FileText size={13} aria-hidden="true" />
                            {isDocx ? "Download résumé" : "Preview résumé"}
                          </a>
                        ) : (
                          <small className="text-muted">No résumé</small>
                        )}
                        {a.snapshot && <small className="text-muted">· Answers</small>}
                        {a.note && <small className="text-muted">· Cover note</small>}
                      </div>
                    </td>
                    <td data-label="Submitted">{a.submittedAtLabel}</td>
                    <td data-label="Status">
                      <div className="space-y-2">
                        <span className={`status-badge ${a.status}`}>
                          {statusLabels[a.status]}
                        </span>
                        {hasDeliveryIssue && (
                          <small className="application-row-alert">
                            <AlertCircle size={12} aria-hidden="true" />
                            Notification {a.delivery === "needs_review" ? "needs review" : "failed"}
                          </small>
                        )}
                        {a.emails.length > 0 && (
                          <small className="text-muted block">
                            {a.emails.length}{" "}
                            {a.emails.length === 1 ? "email" : "emails"} sent
                          </small>
                        )}
                        {unifiedRecruitmentEnabled && (
                          <WorkzoneStatusBadge
                            item={detection}
                            loading={checking}
                            refreshing={Boolean(refreshingKeys[a.id])}
                            onRefresh={() => void runCheck("manual", [a])}
                            onReviewExisting={(item) =>
                              setReviewItem({ item, applicationId: a.id })
                            }
                          />
                        )}
                      </div>
                    </td>
                    <td data-label="Next action">
                      <button
                        type="button"
                        className="button small"
                        onClick={() => setActiveRowId(a.id)}
                      >
                        <PanelRightOpen size={14} aria-hidden="true" />
                        Review
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state">
          <h2>No applications match this filter</h2>
          <p>Try another Workzone account status filter or clear your search.</p>
        </div>
      )}

      {activeRow && (
        <ApplicantReviewDrawer
          row={activeRow}
          index={activeIndex}
          totalCount={visibleRows.length}
          onClose={() => setActiveRowId(null)}
          onSelectIndex={(nextIndex) => {
            const next = visibleRows[nextIndex];
            if (next) setActiveRowId(next.id);
          }}
          careersFromEmail={careersFromEmail}
          aiDraftAvailable={aiDraftAvailable}
          unifiedRecruitmentEnabled={unifiedRecruitmentEnabled}
          detection={detectionByKey[activeRow.id]}
          checking={checking}
          refreshing={Boolean(refreshingKeys[activeRow.id])}
          lookupAvailable={lookupAvailable}
          onRefreshWorkzone={() => void runCheck("manual", [activeRow])}
          onReviewExistingAccount={(item) =>
            setReviewItem({ item, applicationId: activeRow.id })
          }
          onUpdated={() => {
            void runCheck("manual", [activeRow]);
            router.refresh();
          }}
        />
      )}

      {reviewItem && (
        <ReviewExistingAccountModal
          item={reviewItem.item}
          applicationId={reviewItem.applicationId}
          onClose={() => setReviewItem(null)}
          onUpdated={async () => {
            const target = rows.find((r) => r.id === reviewItem.applicationId);
            if (target) await runCheck("manual", [target]);
            router.refresh();
          }}
        />
      )}

      {batchModalOpen && (
        <BatchReviewOnboardModal
          applicants={selectedApplicants}
          onClose={() => setBatchModalOpen(false)}
          onDone={() => {
            setSelectedIds([]);
            void runCheck("batch", rows);
            router.refresh();
          }}
        />
      )}
    </>
  );
}
