"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ApplicationActions } from "./admin-applications";
import { ApplicantEmailHistory } from "./applicant-email-history";
import type { SentApplicantEmail } from "@/lib/applicant-email-history";
import { Answers } from "./intake-fields";
import { ResumePreview } from "./resume-preview";
import {
  BatchReviewOnboardModal,
  ReviewOnboardButton,
} from "./review-onboard-modal";
import { ReviewExistingAccountModal } from "./review-existing-account-modal";
import {
  WorkzoneStatusBadge,
  WorkzoneStatusFilterBar,
  fetchWorkzoneAccountStatusesClient,
} from "./workzone-account-ui";
import {
  countWorkzoneStatuses,
  type WorkzoneAccountDetectionItem,
  type WorkzoneAccountStatus,
} from "@/lib/workzone-account-status-shared";
import type { applicationStatuses } from "@/lib/validation";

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
  snapshot?:import("@/lib/intake").Snapshot|null;
  submittedAtLabel: string;
  status: (typeof applicationStatuses)[number];
  note: string;
  delivery: string | null;
  emailError: string | null;
  onboardingStatus: string | null;
  onboardingProjectName: string | null;
  emails: SentApplicantEmail[];
};

function canReview(item: WorkzoneAccountDetectionItem | undefined) {
  return (item?.status === "no_existing_account" && item.canOnboardNew) ||
    (item?.status === "existing_active_account" && item.verifiedBinding);
}

export function AdminApplicationsBoard({
  rows,
  careersFromEmail,
  aiDraftAvailable,
  unifiedRecruitmentEnabled,
}: {
  rows: AdminApplicationRow[];
  careersFromEmail: string | null;
  aiDraftAvailable: boolean;
  unifiedRecruitmentEnabled: boolean;
}) {
  const router = useRouter();
  const [detectionByKey, setDetectionByKey] = useState<
    Record<string, WorkzoneAccountDetectionItem>
  >({});
  const [checking, setChecking] = useState(false);
  const [refreshingKeys, setRefreshingKeys] = useState<Record<string, boolean>>({});
  const [lookupAvailable, setLookupAvailable] = useState(true);
  const [lookupError, setLookupError] = useState<string | undefined>();
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | WorkzoneAccountStatus>("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [reviewItem, setReviewItem] = useState<{
    item: WorkzoneAccountDetectionItem;
    applicationId: string;
  } | null>(null);
  const [batchModalOpen, setBatchModalOpen] = useState(false);

  const runCheck = useCallback(
    async (mode: "auto" | "manual" | "batch", targetRows: AdminApplicationRow[]) => {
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
    const timer = window.setTimeout(() => {
      void runCheck("auto", rows);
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

  const counts = useMemo(() => countWorkzoneStatuses(detectionItems), [detectionItems]);

  const visibleRows = useMemo(() => {
    if (!unifiedRecruitmentEnabled || statusFilter === "all") return rows;
    return rows.filter((r) => detectionByKey[r.id]?.status === statusFilter);
  }, [unifiedRecruitmentEnabled, statusFilter, rows, detectionByKey]);

  const onboardableRows = useMemo(() => {
    if (!unifiedRecruitmentEnabled || !lookupAvailable) return [];
    return visibleRows.filter(
      (r) =>
        (r.portalApplication || r.status === "shortlisted") &&
        canReview(detectionByKey[r.id]) &&
        !(
          r.onboardingStatus &&
          !["expired", "failed", "withdrawn", "cancelled", "active_assigned"].includes(
            r.onboardingStatus,
          )
        ),
    );
  }, [unifiedRecruitmentEnabled, lookupAvailable, detectionByKey, visibleRows]);

  // The backend accepts one application per person in a batch.
  const batchRows = useMemo(() => onboardableRows.filter((row, index) =>
    onboardableRows.findIndex(other => other.applicantId === row.applicantId) === index
  ), [onboardableRows]);

  const selectedApplicants = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    const seen = new Set<string>();
    const list: Array<{ applicantId: string; applicantName: string; applicationId: string }> = [];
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
      if (!checked) return prev.filter(id => id !== row.id);
      const others = prev.filter(id => rows.find(r => r.id === id)?.applicantId !== row.applicantId);
      return [...others, row.id];
    });
  }

  return (
    <>
      {unifiedRecruitmentEnabled && (
        <WorkzoneStatusFilterBar
          counts={counts}
          activeFilter={statusFilter}
          onFilterChange={(filter) => { setSelectedIds([]); setStatusFilter(filter); }}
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
        <div className="admin-table">
          <table>
            <caption className="sr-only">Recruitment applications</caption>
            <thead>
              <tr>
                {unifiedRecruitmentEnabled && <th scope="col" className="wz-check-col">Select</th>}
                <th scope="col">Applicant</th>
                <th scope="col">Job / resume</th>
                <th scope="col">Date</th>
                {unifiedRecruitmentEnabled && <th scope="col">Workzone Account</th>}
                <th scope="col">Status / actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((a) => {
                const detection = detectionByKey[a.id];
                const isEligibleForSelect = onboardableRows.some((r) => r.id === a.id);
                const isSelected = selectedIds.includes(a.id);
                return (
                  <tr key={a.id}>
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
                      {a.phone && <span>{a.phone}</span>}
                      {a.emailVerified !== undefined && (
                        <small
                          className={`wz-email-verify-pill ${a.emailVerified ? "is-verified" : "is-unverified"}`}
                        >
                          {a.emailVerified ? "Email verified" : "Email unverified"}
                        </small>
                      )}
                    </td>
                    <td data-label="Job / resume">
                      <strong>{a.title}</strong>
                      {a.snapshot&&<details className="ac-intake"><summary>Submitted answers</summary><Answers snapshot={a.snapshot}/></details>}
                      {a.resumeExt?<>
                      <a
                        className="text-link mt-2"
                        href={`/api/admin/applications/${a.id}/resume`}
                      >
                        Download submitted resume
                      </a>
                      <div className="mt-2">
                        <ResumePreview
                          name={`resume.${a.resumeExt}`}
                          downloadUrl={`/api/admin/applications/${a.id}/resume`}
                        />
                      </div>
                      </>:<small>No résumé attached</small>}
                      {a.note && (
                        <details className="mt-3">
                          <summary>Cover note</summary>
                          <p className="whitespace-pre-wrap">{a.note}</p>
                        </details>
                      )}
                    </td>
                    <td data-label="Date">{a.submittedAtLabel}</td>
                    {unifiedRecruitmentEnabled && (
                      <td data-label="Workzone Account">
                        <WorkzoneStatusBadge
                          item={detection}
                          loading={checking}
                          refreshing={Boolean(refreshingKeys[a.id])}
                          onRefresh={() => void runCheck("manual", [a])}
                          onReviewExisting={(item) =>
                            setReviewItem({ item, applicationId: a.id })
                          }
                        />
                        {(a.portalApplication || a.status === "shortlisted") &&
                          detection?.status === "no_existing_account" &&
                          detection.canOnboardNew &&
                          lookupAvailable && (
                            <div className="mt-2">
                              <ReviewOnboardButton
                                canStart
                                applicantId={a.applicantId}
                                applicantName={a.name}
                                applicationId={a.id}
                                onboardingStatus={a.onboardingStatus}
                                onboardingProjectName={a.onboardingProjectName}
                                workzoneStatus={detection.status}
                                onDone={() => {
                                  void runCheck("manual", [a]);
                                  router.refresh();
                                }}
                              />
                            </div>
                          )}
                      </td>
                    )}
                    <td data-label="Status / actions">
                      <ApplicationActions
                        id={a.id}
                        applicantName={a.name}
                        applicantEmail={a.email}
                        jobTitle={a.title}
                        status={a.status}
                        delivery={a.delivery}
                        emailError={a.emailError}
                        careersFromEmail={careersFromEmail}
                        aiDraftAvailable={aiDraftAvailable}
                        unifiedRecruitmentEnabled={unifiedRecruitmentEnabled}
                        hideInlineOnboard={unifiedRecruitmentEnabled}
                        applicantId={a.applicantId}
                        onboardingStatus={a.onboardingStatus}
                        onboardingProjectName={a.onboardingProjectName}
                      />
                      <ApplicantEmailHistory emails={a.emails.length ? a.emails : undefined} />
                      {!a.emails.length && (
                        <span className="text-xs text-muted">No applicant emails recorded</span>
                      )}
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
