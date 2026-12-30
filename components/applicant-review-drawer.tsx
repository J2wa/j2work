"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useDialogA11y } from "@/lib/use-dialog-a11y";
import { statusLabels } from "@/lib/validation";
import type { WorkzoneAccountDetectionItem } from "@/lib/workzone-account-status-shared";
import { ApplicationActions } from "./admin-applications";
import type { AdminApplicationRow } from "./admin-applications-board";
import { ApplicantEmailHistory } from "./applicant-email-history";
import { Answers } from "./intake-fields";
import { ResumePreview } from "./resume-preview";
import { ReviewOnboardButton } from "./review-onboard-modal";
import { WorkzoneStatusBadge } from "./workzone-account-ui";

export function ApplicantReviewDrawer({
  row,
  index,
  totalCount,
  onClose,
  onSelectIndex,
  careersFromEmail,
  aiDraftAvailable,
  unifiedRecruitmentEnabled,
  detection,
  checking,
  refreshing,
  lookupAvailable,
  onRefreshWorkzone,
  onReviewExistingAccount,
  onUpdated,
}: {
  row: AdminApplicationRow;
  index: number;
  totalCount: number;
  onClose: () => void;
  onSelectIndex: (index: number) => void;
  careersFromEmail: string | null;
  aiDraftAvailable: boolean;
  unifiedRecruitmentEnabled: boolean;
  detection?: WorkzoneAccountDetectionItem;
  checking: boolean;
  refreshing: boolean;
  lookupAvailable: boolean;
  onRefreshWorkzone: () => void;
  onReviewExistingAccount: (item: WorkzoneAccountDetectionItem) => void;
  onUpdated: () => void;
}) {
  const drawerRef = useDialogA11y(true, onClose);
  const canPrev = index > 0;
  const canNext = index >= 0 && index < totalCount - 1;

  return (
    <div
      className="applicant-review-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        ref={drawerRef}
        tabIndex={-1}
        className="applicant-review-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`applicant-drawer-title-${row.id}`}
      >
        <div className="applicant-drawer-header">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className={`status-badge ${row.status}`}>
                {statusLabels[row.status]}
              </span>
              {row.emailVerified !== undefined && (
                <small
                  className={`wz-email-verify-pill ${row.emailVerified ? "is-verified" : "is-unverified"}`}
                >
                  {row.emailVerified ? "Email verified" : "Email unverified"}
                </small>
              )}
              <span className="text-xs text-muted">
                {index + 1} of {totalCount}
              </span>
            </div>
            <h2 id={`applicant-drawer-title-${row.id}`}>{row.name}</h2>
            <p className="text-sm text-muted">
              {row.email}
              {row.phone ? ` · ${row.phone}` : ""}
            </p>
            <p className="text-sm mt-1">
              <strong>{row.title}</strong> · Submitted {row.submittedAtLabel}
            </p>
          </div>
          <div className="applicant-drawer-controls">
            <button
              type="button"
              className="button small secondary"
              disabled={!canPrev}
              aria-label="Previous applicant"
              onClick={() => onSelectIndex(index - 1)}
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="button small secondary"
              disabled={!canNext}
              aria-label="Next applicant"
              onClick={() => onSelectIndex(index + 1)}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="button small secondary"
              aria-label="Close applicant review panel"
              onClick={onClose}
            >
              <X size={16} aria-hidden="true" />
              <span className="hidden sm:inline">Close</span>
            </button>
          </div>
        </div>

        <div className="applicant-drawer-body">
          <section className="review-drawer-section" aria-label="Submitted materials">
            <h3>Submitted materials</h3>
            <div className="space-y-3">
              <div>
                <strong className="text-sm block mb-1">Résumé</strong>
                {row.resumeExt ? (
                  <div className="flex flex-wrap items-center gap-4">
                    <a
                      className="text-link"
                      href={`/api/admin/applications/${row.id}/resume`}
                    >
                      Download submitted résumé
                    </a>
                    <ResumePreview
                      name={`resume.${row.resumeExt}`}
                      downloadUrl={`/api/admin/applications/${row.id}/resume`}
                    />
                  </div>
                ) : (
                  <p className="text-sm text-muted">No résumé attached</p>
                )}
              </div>

              {row.note && (
                <div>
                  <strong className="text-sm block mb-1">Cover note</strong>
                  <p className="text-sm whitespace-pre-wrap rounded border p-3 bg-surface">
                    {row.note}
                  </p>
                </div>
              )}

              {row.snapshot && (
                <div className="ac-intake">
                  <strong className="text-sm block mb-1">Submitted answers</strong>
                  <Answers snapshot={row.snapshot} />
                </div>
              )}

              {row.activity && row.activity.length > 0 && (
                <div>
                  <strong className="text-sm block mb-1">
                    Recorded activity ({row.activity.length})
                  </strong>
                  <ol className="recorded-timeline">
                    {row.activity.map((event, idx) => (
                      <li key={`${event.label}-${idx}`}>
                        <strong>{event.label}</strong>
                        <span>
                          {new Date(event.dateIso).toLocaleString("en-PH", {
                            dateStyle: "medium",
                            timeStyle: "short",
                            timeZone: "Asia/Manila",
                          })}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </section>

          <ApplicationActions
            key={row.id}
            id={row.id}
            applicantName={row.name}
            applicantEmail={row.email}
            jobTitle={row.title}
            status={row.status}
            delivery={row.delivery}
            emailError={row.emailError}
            careersFromEmail={careersFromEmail}
            aiDraftAvailable={aiDraftAvailable}
            unifiedRecruitmentEnabled={unifiedRecruitmentEnabled}
            hideInlineOnboard={unifiedRecruitmentEnabled}
            applicantId={row.applicantId}
            onboardingStatus={row.onboardingStatus}
            onboardingProjectName={row.onboardingProjectName}
            layout="separated"
            onDeleted={onClose}
            emailHistorySlot={
              <div className="mt-3 pt-3 border-t">
                <strong className="text-sm block mb-2">
                  Sent applicant correspondence
                </strong>
                <ApplicantEmailHistory
                  emails={row.emails.length ? row.emails : undefined}
                />
                {!row.emails.length && (
                  <span className="text-xs text-muted">
                    No applicant emails recorded
                  </span>
                )}
              </div>
            }
          />

          {unifiedRecruitmentEnabled && (
            <section
              className="review-drawer-section"
              aria-label="ACES Workzone onboarding"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3>3. ACES Workzone onboarding</h3>
                <span className="text-xs text-muted">
                  Separate from status updates &amp; emails
                </span>
              </div>
              <div className="mt-2 space-y-3">
                <WorkzoneStatusBadge
                  item={detection}
                  loading={checking}
                  refreshing={refreshing}
                  onRefresh={onRefreshWorkzone}
                  onReviewExisting={onReviewExistingAccount}
                />
                {(row.portalApplication || row.status === "shortlisted") &&
                  detection?.status === "no_existing_account" &&
                  detection.canOnboardNew &&
                  lookupAvailable && (
                    <div>
                      <ReviewOnboardButton
                        canStart
                        applicantId={row.applicantId}
                        applicantName={row.name}
                        applicationId={row.id}
                        onboardingStatus={row.onboardingStatus}
                        onboardingProjectName={row.onboardingProjectName}
                        workzoneStatus={detection.status}
                        onDone={onUpdated}
                      />
                    </div>
                  )}
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
