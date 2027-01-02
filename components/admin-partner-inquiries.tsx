"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle, Mail } from "lucide-react";
import { toast } from "sonner";
import {
  PARTNER_INQUIRY_STATUSES,
  PARTNER_POD_SIZE_LABELS,
  PARTNER_STATUS_LABELS,
  PARTNER_TIMELINE_LABELS,
  type PartnerInquiryStatus,
  type PartnerPodSize,
  type PartnerTimeline,
} from "@/lib/partner-inquiries";

export type AdminPartnerInquiryItem = {
  id: string;
  referenceCode: string;
  companyName: string;
  contactName: string;
  workEmail: string;
  domains: string[];
  podSize: PartnerPodSize;
  timeline: PartnerTimeline;
  workflowNotes: string;
  status: PartnerInquiryStatus;
  reviewerNotes: string;
  reviewedAtIso: string | null;
  createdAtIso: string;
};

const STATUS_BADGE_CLASS: Record<PartnerInquiryStatus, string> = {
  new: "submitted",
  reviewing: "reviewing",
  scoping: "shortlisted",
  closed: "not_selected",
};

function formatManila(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return (
    date.toLocaleString("en-PH", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Manila",
    }) + " PHT"
  );
}

function InquiryCard({ item }: { item: AdminPartnerInquiryItem }) {
  const router = useRouter();
  const [status, setStatus] = useState<PartnerInquiryStatus>(item.status);
  const [notes, setNotes] = useState(item.reviewerNotes);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);

  const dirty = status !== item.status || notes.trim() !== item.reviewerNotes.trim();

  async function saveUpdate() {
    setSaving(true);
    setError("");
    setSavedNotice(false);
    try {
      const res = await fetch(`/api/admin/partner-inquiries/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          reviewerNotes: notes.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not update partner inquiry.");
        return;
      }
      setSavedNotice(true);
      toast.success(`Updated ${item.referenceCode} to ${PARTNER_STATUS_LABELS[status]}.`);
      router.refresh();
    } catch {
      setError("Network error while saving inquiry update.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="panel grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 grid gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-primary-ink">
              {item.referenceCode}
            </span>
            <span className={`status-badge ${STATUS_BADGE_CLASS[status]}`}>
              {PARTNER_STATUS_LABELS[status]}
            </span>
            <span className="text-xs text-muted">
              Submitted {formatManila(item.createdAtIso)}
            </span>
          </div>
          <h2 className="text-lg font-bold m-0">{item.companyName}</h2>
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
            <span>{item.contactName}</span>
            <a
              href={`mailto:${item.workEmail}`}
              className="text-link inline-flex items-center gap-1.5"
            >
              <Mail size={14} aria-hidden="true" />
              {item.workEmail}
            </a>
          </div>
        </div>
        <div className="grid gap-1 text-right text-xs text-muted">
          <strong className="text-sm text-[var(--ink)]">
            {PARTNER_POD_SIZE_LABELS[item.podSize] ?? item.podSize}
          </strong>
          <span>{PARTNER_TIMELINE_LABELS[item.timeline] ?? item.timeline}</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {item.domains.map((domain) => (
          <span
            key={domain}
            className="status-badge reviewing"
            style={{ fontSize: "12px" }}
          >
            {domain}
          </span>
        ))}
      </div>

      {item.workflowNotes && (
        <div
          className="rounded-lg p-3 text-sm whitespace-pre-wrap"
          style={{
            background: "var(--surface)",
            border: "1px solid var(--line)",
            color: "var(--ink-secondary)",
          }}
        >
          {item.workflowNotes}
        </div>
      )}

      <div
        className="grid gap-3 pt-3"
        style={{ borderTop: "1px solid var(--line)" }}
      >
        <div className="grid gap-3 sm:grid-cols-[220px_minmax(0,1fr)]">
          <label className="field">
            Status
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as PartnerInquiryStatus)}
              disabled={saving}
            >
              {PARTNER_INQUIRY_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {PARTNER_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Internal reviewer notes
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Scoping owner, NDA status, pod target start date…"
              disabled={saving}
            />
          </label>
        </div>

        {error && (
          <p className="text-sm font-medium text-red-500" role="alert">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted">
            {item.reviewedAtIso
              ? `Last updated ${formatManila(item.reviewedAtIso)}`
              : "Not reviewed yet"}
          </span>
          <button
            type="button"
            className="button small"
            onClick={saveUpdate}
            disabled={saving || (!dirty && !error)}
          >
            {saving ? (
              <>
                <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />
                Saving…
              </>
            ) : savedNotice && !dirty ? (
              <>
                <Check size={14} aria-hidden="true" />
                Saved
              </>
            ) : (
              "Save update"
            )}
          </button>
        </div>
      </div>
    </article>
  );
}

export function AdminPartnerInquiries({
  items,
}: {
  items: AdminPartnerInquiryItem[];
}) {
  return (
    <div className="grid gap-4">
      {items.map((item) => (
        <InquiryCard key={item.id} item={item} />
      ))}
    </div>
  );
}
