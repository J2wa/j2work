"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, ExternalLink, LoaderCircle } from "lucide-react";
import {
  PARTNER_BENCH_OPTIONS,
  PARTNER_POD_SIZES,
  PARTNER_POD_SIZE_LABELS,
  PARTNER_TIMELINES,
  PARTNER_TIMELINE_LABELS,
  type PartnerBenchOption,
  type PartnerPodSize,
  type PartnerTimeline,
} from "@/lib/partner-inquiries";
import styles from "@/app/landing-dark.module.css";

export function LandingPartnerInquiry({
  domains,
  onToggleDomain,
  submittedRef,
  onSubmittedRefChange,
}: {
  domains: PartnerBenchOption[];
  onToggleDomain: (option: PartnerBenchOption) => void;
  submittedRef: string | null;
  onSubmittedRefChange: (next: string | null) => void;
}) {
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [workEmail, setWorkEmail] = useState("");
  const [podSize, setPodSize] = useState<PartnerPodSize>("pilot_5_10");
  const [timeline, setTimeline] = useState<PartnerTimeline>("this_month");
  const [workflowNotes, setWorkflowNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (domains.length === 0) {
      setError("Select at least one expert bench for your pod.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/partner-inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: companyName.trim(),
          contactName: contactName.trim(),
          workEmail: workEmail.trim(),
          domains,
          podSize,
          timeline,
          workflowNotes: workflowNotes.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        referenceCode?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(
          data.error ||
            "Could not submit your pod request right now. Please try again.",
        );
        return;
      }
      onSubmittedRefChange(data.referenceCode || "POD-RECEIVED");
    } catch {
      setError("Network error while submitting your request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
    setCompanyName("");
    setContactName("");
    setWorkEmail("");
    setWorkflowNotes("");
    setError("");
    onSubmittedRefChange(null);
  }

  return (
    <div className={styles.inquiryShell}>
      {submittedRef ? (
        <div className={styles.inquirySuccess} role="status" aria-live="polite">
          <div className={styles.inquirySuccessHead}>
            <CheckCircle2 size={24} aria-hidden="true" />
            <div>
              <h3>Pod request received</h3>
              <p>
                Our enterprise scoping team will follow up at{" "}
                <strong>{workEmail || "your work email"}</strong> with
                anonymized bench availability and calibration details.
              </p>
            </div>
          </div>
          <div className={styles.inquiryRefBox}>
            <span>REFERENCE ID</span>
            <strong>{submittedRef}</strong>
          </div>
          <div className={styles.inquirySuccessActions}>
            <button
              type="button"
              className={styles.outlineBtn}
              onClick={resetForm}
            >
              Submit another request
            </button>
            <a
              href="https://business.acesintelligence.xyz"
              className={styles.enterpriseLink}
            >
              Explore ACES Business
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className={styles.inquiryForm} noValidate>
          <div className={styles.inquiryGrid}>
            <label className={styles.inquiryField}>
              <span>Company or AI lab</span>
              <input
                type="text"
                name="companyName"
                required
                minLength={2}
                maxLength={140}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Acme AI Research"
                disabled={submitting}
              />
            </label>

            <label className={styles.inquiryField}>
              <span>Your name</span>
              <input
                type="text"
                name="contactName"
                required
                minLength={2}
                maxLength={120}
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Jordan Rivera"
                disabled={submitting}
              />
            </label>

            <label className={styles.inquiryField}>
              <span>Work email</span>
              <input
                type="email"
                name="workEmail"
                required
                maxLength={254}
                value={workEmail}
                onChange={(e) => setWorkEmail(e.target.value)}
                placeholder="name@company.com"
                disabled={submitting}
              />
            </label>

            <label className={styles.inquiryField}>
              <span>Target pod size</span>
              <select
                name="podSize"
                value={podSize}
                onChange={(e) => setPodSize(e.target.value as PartnerPodSize)}
                disabled={submitting}
              >
                {PARTNER_POD_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {PARTNER_POD_SIZE_LABELS[size]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <fieldset className={styles.inquiryFieldset} disabled={submitting}>
            <legend>Expert benches needed (select at least one)</legend>
            <div className={styles.benchChipGrid}>
              {PARTNER_BENCH_OPTIONS.map((option) => {
                const active = domains.includes(option);
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={active}
                    className={`${styles.benchChip}${active ? ` ${styles.benchChipActive}` : ""}`}
                    onClick={() => onToggleDomain(option)}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className={styles.inquiryGridSingle}>
            <label className={styles.inquiryField}>
              <span>Target kickoff timeline</span>
              <select
                name="timeline"
                value={timeline}
                onChange={(e) => setTimeline(e.target.value as PartnerTimeline)}
                disabled={submitting}
              >
                {PARTNER_TIMELINES.map((option) => (
                  <option key={option} value={option}>
                    {PARTNER_TIMELINE_LABELS[option]}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.inquiryField}>
              <span>Scope, rubric &amp; SLA notes (optional)</span>
              <textarea
                name="workflowNotes"
                rows={3}
                maxLength={2000}
                value={workflowNotes}
                onChange={(e) => setWorkflowNotes(e.target.value)}
                placeholder="Share task taxonomy, preferred languages or jurisdictions, target IAA, or overlap hours…"
                disabled={submitting}
              />
            </label>
          </div>

          {error && (
            <div className={styles.inquiryError} role="alert">
              {error}
            </div>
          )}

          <div className={styles.inquirySubmitRow}>
            <p className={styles.inquiryHint}>
              Client-blind AI Verification Passports are shared under NDA prior
              to kickoff.
            </p>
            <button
              type="submit"
              className={styles.inquirySubmitBtn}
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                  Submitting…
                </>
              ) : (
                <>
                  Submit pod request
                  <ArrowRight size={16} aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </form>
      )}

      <div className={styles.enterpriseBridge}>
        <span>Prefer direct enterprise intake?</span>
        <div className={styles.enterpriseBridgeLinks}>
          <a
            href="https://acesintelligence.xyz/inquiry"
            className={styles.enterpriseLink}
          >
            ACES Enterprise Inquiry
            <ExternalLink size={13} aria-hidden="true" />
          </a>
          <a
            href="https://business.acesintelligence.xyz"
            className={styles.enterpriseLink}
          >
            ACES Business
            <ExternalLink size={13} aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
