import Link from "next/link";
import { desc } from "drizzle-orm";
import { ArrowRight } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { partnerInquiries } from "@/lib/db/schema";
import {
  PARTNER_INQUIRY_STATUSES,
  PARTNER_STATUS_LABELS,
  formatPartnerReferenceCode,
  parsePartnerDomains,
  type PartnerInquiryStatus,
} from "@/lib/partner-inquiries";
import {
  AdminPartnerInquiries,
  type AdminPartnerInquiryItem,
} from "@/components/admin-partner-inquiries";

export const metadata = { title: "Partner inquiries" };
export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const statusFilter = PARTNER_INQUIRY_STATUSES.find(
    (s) => s === params.status,
  ) as PartnerInquiryStatus | undefined;

  const allRows = await db()
    .select()
    .from(partnerInquiries)
    .orderBy(desc(partnerInquiries.createdAt));

  const counts: Record<PartnerInquiryStatus, number> = {
    new: 0,
    reviewing: 0,
    scoping: 0,
    closed: 0,
  };
  for (const row of allRows) {
    counts[row.status] = (counts[row.status] ?? 0) + 1;
  }

  const filtered = statusFilter
    ? allRows.filter((row) => row.status === statusFilter)
    : allRows;

  const items: AdminPartnerInquiryItem[] = filtered.map((row) => ({
    id: row.id,
    referenceCode: formatPartnerReferenceCode(row.id),
    companyName: row.companyName,
    contactName: row.contactName,
    workEmail: row.workEmail,
    domains: parsePartnerDomains(row.domainsJson),
    podSize: row.podSize,
    timeline: row.timeline,
    workflowNotes: row.workflowNotes,
    status: row.status,
    reviewerNotes: row.reviewerNotes ?? "",
    reviewedAtIso: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    createdAtIso: row.createdAt.toISOString(),
  }));

  const kpis = [
    {
      label: "All inquiries",
      value: allRows.length,
      href: "/admin/inquiries",
      active: !statusFilter,
      cta: "Show all",
    },
    ...PARTNER_INQUIRY_STATUSES.map((s) => ({
      label: PARTNER_STATUS_LABELS[s],
      value: counts[s],
      href: `/admin/inquiries?status=${s}`,
      active: statusFilter === s,
      cta: s === "new" && counts[s] > 0 ? "Review now" : `Filter ${PARTNER_STATUS_LABELS[s].toLowerCase()}`,
    })),
  ];

  return (
    <div className="grid gap-6">
      <div className="portal-welcome">
        <div>
          <span className="eyebrow">Enterprise Outreach</span>
          <h1>Partner inquiries</h1>
          <p className="max-w-[66ch]">
            Verified pod requests submitted from the{" "}
            <Link className="text-link" href="/?mode=partners#partner-inquiry">
              For Partners landing mode
            </Link>
            . Dates shown in Manila time.
          </p>
        </div>
        <Link href="/?mode=partners" className="button secondary small">
          Preview partner page <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>

      <div className="admin-stats">
        {kpis.map(({ label, value, href, active, cta }) => (
          <Link
            key={label}
            href={href}
            className={`panel admin-stat-link${active ? " is-priority" : ""}`}
          >
            <span>{label}</span>
            <strong>{value}</strong>
            <small className="admin-stat-cta">
              {cta} <ArrowRight size={13} aria-hidden="true" />
            </small>
          </Link>
        ))}
      </div>

      {items.length > 0 ? (
        <AdminPartnerInquiries items={items} />
      ) : (
        <div className="empty-state">
          <h2>No partner inquiries found</h2>
          <p>
            {statusFilter
              ? `There are no inquiries marked ${PARTNER_STATUS_LABELS[statusFilter]}.`
              : "Enterprise and AI lab pod requests submitted on the landing page will appear here."}
          </p>
        </div>
      )}
    </div>
  );
}
