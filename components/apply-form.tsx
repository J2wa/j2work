"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LoaderCircle, FileText } from "lucide-react";
import { toast } from "sonner";
import { trackCareersEvent } from "@/lib/analytics-client";
import type { MaterialCondition } from "@/lib/role-metadata";
import { ResumePreview } from "./resume-preview";
import {
  ApplicationReceipt,
  type ApplicationReceiptData,
} from "./application-receipt";

export function ApplyForm({
  jobId,
  title,
  isSupplier = false,
  applied,
  existingApplication,
  resumeName,
  materialConditions = [],
}: {
  jobId: string;
  title: string;
  isSupplier?: boolean;
  applied: boolean;
  existingApplication?: ApplicationReceiptData | null;
  resumeName: string;
  materialConditions?: MaterialCondition[];
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [alreadySubmitted, setAlreadySubmitted] = useState(applied);
  const [receipt, setReceipt] = useState<ApplicationReceiptData | null>(
    existingApplication ?? null,
  );
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, coverNote: note }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        const existing: ApplicationReceiptData = data.application ?? {
          id: existingApplication?.id ?? "",
          submittedAt: new Date().toISOString(),
          resumeName: resumeName || null,
          status: "submitted",
        };
        setAlreadySubmitted(true);
        setReceipt(existing);
        toast.info("You have already applied for this role.");
        router.refresh();
        return;
      }
      if (!res.ok) throw new Error(data.error || "Could not submit. Please retry.");
      const created: ApplicationReceiptData = {
        id: String(data.id),
        submittedAt: String(data.submittedAt || new Date().toISOString()),
        resumeName:
          data.resumeName !== undefined ? data.resumeName : resumeName || null,
        status: String(data.status || "submitted"),
      };
      trackCareersEvent({
        eventName: "application_submit",
        flowType: "standard",
        jobId,
      });
      setReceipt(created);
      toast.success(
        isSupplier ? "Inquiry submitted." : "Application submitted. Good luck!",
      );
      router.refresh();
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Could not submit. Please retry.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  const submitLabel = isSupplier ? "Send inquiry" : "Submit application";
  const submitAccessibleLabel = isSupplier
    ? `Send an inquiry for ${title}`
    : `Submit application for ${title}`;

  return (
    <aside id="apply-panel" className="apply-panel">
      {receipt || alreadySubmitted ? (
        <ApplicationReceipt
          title={title}
          isSupplier={isSupplier}
          alreadySubmitted={alreadySubmitted}
          receipt={
            receipt ?? {
              id: "",
              submittedAt: new Date().toISOString(),
              resumeName: resumeName || null,
              status: "submitted",
            }
          }
        />
      ) : (
        <>
          <h2>{isSupplier ? "Send an inquiry" : "Review application"}</h2>
          <p>
            {isSupplier
              ? "Share details about your organization or available data."
              : "Confirm your saved résumé and optionally add a note before submitting."}
          </p>
          <div className="saved-resume">
            <FileText size={20} aria-hidden="true" />
            <span>{resumeName}</span>
            <Link href="/careers/profile">Change</Link>
          </div>
          <ResumePreview name={resumeName} />
          {materialConditions.length > 0 && (
            <div className="review-conditions mt-4">
              <strong>Before you submit</strong>
              <ul>
                {materialConditions.slice(0, 4).map((c) => (
                  <li key={`${c.kind}-${c.label}`}>
                    <strong>{c.label}:</strong> {c.detail}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <form onSubmit={submit} className="mt-4">
            <div className="field">
              <label htmlFor="cover-note">
                {isSupplier
                  ? "Organization & inquiry details"
                  : "A note to our team"}{" "}
                <span>Optional</span>
              </label>
              <textarea
                id="cover-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={3000}
                rows={5}
                placeholder={
                  isSupplier
                    ? "Describe the dataset, licensing scope, or partnership request."
                    : "Tell us what makes this role a good fit for you."
                }
              />
              <p className="field-help text-right">{note.length} / 3,000</p>
            </div>
            {error ? (
              <p className="field-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="apply-action">
              <button
                type="submit"
                className="button w-full"
                disabled={busy}
                aria-label={submitAccessibleLabel}
                data-final-submit="true"
              >
                {busy ? (
                  <>
                    <LoaderCircle
                      size={17}
                      className="animate-spin"
                      aria-hidden="true"
                    />{" "}
                    Submitting…
                  </>
                ) : (
                  submitLabel
                )}
              </button>
            </div>
            <p className="text-xs text-muted mt-4">
              Your profile and saved résumé will be shared with the ACES hiring
              team for this {isSupplier ? "inquiry" : "role"}. See our{" "}
              <Link href="/privacy" className="underline">
                applicant privacy notice
              </Link>{" "}
              and{" "}
              <a
                href="https://acesintelligence.xyz/legal"
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                full terms
              </a>
              .
            </p>
          </form>
        </>
      )}
    </aside>
  );
}
