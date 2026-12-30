"use client";

import Link from "next/link";
import { ArrowUpRight, CheckCircle2, FileText } from "lucide-react";
import { statusLabels } from "@/lib/validation";

export interface ApplicationReceiptData {
  id: string;
  submittedAt: string;
  resumeName: string | null;
  status: string;
}

function formatManilaDateTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  });
}

export function ApplicationReceipt({
  title,
  receipt,
  isSupplier = false,
  alreadySubmitted = false,
  compact = false,
}: {
  title: string;
  receipt: ApplicationReceiptData;
  isSupplier?: boolean;
  alreadySubmitted?: boolean;
  compact?: boolean;
}) {
  const statusLabel =
    Object.hasOwn(statusLabels, receipt.status)
      ? statusLabels[receipt.status as keyof typeof statusLabels]
      : receipt.status;
  const href = `/careers/applications#app-${encodeURIComponent(receipt.id)}`;

  return (
    <div id="application-receipt" className="application-receipt" role="status">
      <div className="application-receipt-head">
        <CheckCircle2 size={24} className="text-success" aria-hidden="true" />
        <div>
          <h3>
            {isSupplier
              ? alreadySubmitted
                ? "Inquiry already sent"
                : "Inquiry received"
              : alreadySubmitted
                ? "Application already submitted"
                : "Application submitted"}
          </h3>
          <p className="application-receipt-role">{title}</p>
        </div>
      </div>

      <dl className="application-receipt-meta">
        <div>
          <dt>Submitted</dt>
          <dd>{formatManilaDateTime(receipt.submittedAt)} (Manila time)</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>
            <span className={`status-badge ${receipt.status}`}>
              {statusLabel}
            </span>
          </dd>
        </div>
        <div>
          <dt>Attached file</dt>
          <dd className="application-receipt-file">
            <FileText size={15} aria-hidden="true" />
            <span>{receipt.resumeName || "No résumé attached"}</span>
          </dd>
        </div>
      </dl>

      <div className={compact ? "mt-4" : "mt-5"}>
        <Link href={href} className="button w-full">
          View in My applications <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
