import { NextRequest } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { adminAccess } from "@/lib/admin";
import { db } from "@/lib/db";
import {
  domainExpertProofFiles,
  domainExpertProofs,
  user,
} from "@/lib/db/schema";
import { serviceError } from "@/lib/http";
import {
  DOMAIN_PROOF_STATUSES,
  hasProfilePhoto,
  type DomainProofStatus,
} from "@/lib/assessment-gates";

const STATUS_PRIORITY: Record<DomainProofStatus, number> = {
  pending: 0,
  needs_revision: 1,
  rejected: 2,
  approved: 3,
};

export async function GET(request: NextRequest) {
  try {
    const access = await adminAccess();
    if (access.error) return access.error;

    const rawStatus = request.nextUrl.searchParams.get("status");
    const statusFilter =
      rawStatus &&
      (DOMAIN_PROOF_STATUSES as readonly string[]).includes(rawStatus)
        ? (rawStatus as DomainProofStatus)
        : undefined;

    const proofs = await db()
      .select({
        id: domainExpertProofs.id,
        applicantId: domainExpertProofs.applicantId,
        applicantName: user.name,
        applicantEmail: user.email,
        applicantImage: user.image,
        applicantResumeName: user.resumeName,
        domain: domainExpertProofs.domain,
        credentialTitle: domainExpertProofs.credentialTitle,
        proofSummary: domainExpertProofs.proofSummary,
        supportingUrl: domainExpertProofs.supportingUrl,
        status: domainExpertProofs.status,
        reviewerNotes: domainExpertProofs.reviewerNotes,
        reviewedAt: domainExpertProofs.reviewedAt,
        createdAt: domainExpertProofs.createdAt,
        updatedAt: domainExpertProofs.updatedAt,
      })
      .from(domainExpertProofs)
      .innerJoin(user, eq(domainExpertProofs.applicantId, user.id))
      .where(statusFilter ? eq(domainExpertProofs.status, statusFilter) : undefined)
      .orderBy(desc(domainExpertProofs.updatedAt))
      .limit(200);

    const proofIds = proofs.map((p) => p.id);
    const files =
      proofIds.length > 0
        ? await db()
            .select()
            .from(domainExpertProofFiles)
            .where(inArray(domainExpertProofFiles.proofId, proofIds))
        : [];

    const sorted = [...proofs].sort((a, b) => {
      const pDiff = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
      if (pDiff !== 0) return pDiff;
      return b.updatedAt.getTime() - a.updatedAt.getTime();
    });

    return Response.json(
      {
        proofs: sorted.map((p) => ({
          id: p.id,
          applicantId: p.applicantId,
          applicantName: p.applicantName,
          applicantEmail: p.applicantEmail,
          hasPhoto: hasProfilePhoto(p.applicantImage),
          applicantResumeName: p.applicantResumeName,
          domain: p.domain,
          credentialTitle: p.credentialTitle,
          proofSummary: p.proofSummary,
          supportingUrl: p.supportingUrl,
          status: p.status,
          reviewerNotes: p.reviewerNotes,
          reviewedAt: p.reviewedAt ? p.reviewedAt.toISOString() : null,
          createdAt: p.createdAt.toISOString(),
          updatedAt: p.updatedAt.toISOString(),
          files: files
            .filter((f) => f.proofId === p.id)
            .map((f) => ({
              id: f.id,
              proofId: f.proofId,
              fileName: f.fileName,
              mimeType: f.mimeType,
              sizeBytes: f.sizeBytes,
              createdAt: f.createdAt.toISOString(),
            })),
        })),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return serviceError(error);
  }
}
