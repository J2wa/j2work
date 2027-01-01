import { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { adminAccess } from "@/lib/admin";
import { db } from "@/lib/db";
import { domainExpertProofs, specialistProfiles } from "@/lib/db/schema";
import { fail, sameOrigin, serviceError } from "@/lib/http";
import { adminDomainProofReviewSchema } from "@/lib/assessment-gates";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ proofId: string }> },
) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const access = await adminAccess();
    if (access.error) return access.error;

    const body = await request.json().catch(() => null);
    const parsed = adminDomainProofReviewSchema.safeParse(body);
    if (!parsed.success) {
      return fail(parsed.error.issues[0].message, 400);
    }

    const { proofId } = await params;
    const now = new Date();

    const updated = await db().transaction(async (tx) => {
      const existing = await tx.query.domainExpertProofs.findFirst({
        where: eq(domainExpertProofs.id, proofId),
      });
      if (!existing) return null;

      const notes = parsed.data.reviewerNotes?.trim() || null;
      const [row] = await tx
        .update(domainExpertProofs)
        .set({
          status: parsed.data.status,
          reviewerNotes: notes,
          reviewedBy: access.user!.id,
          reviewedAt: now,
          updatedAt: now,
        })
        .where(eq(domainExpertProofs.id, proofId))
        .returning();

      if (parsed.data.status === "approved") {
        const sp = await tx.query.specialistProfiles.findFirst({
          where: and(
            eq(specialistProfiles.applicantId, existing.applicantId),
            eq(specialistProfiles.primaryDomain, existing.domain),
          ),
        });
        if (sp) {
          await tx
            .update(specialistProfiles)
            .set({
              credentialVerified: true,
              credentialType: sp.credentialType || existing.credentialTitle,
              updatedAt: now,
            })
            .where(eq(specialistProfiles.id, sp.id));
        }
      }

      return row;
    });

    if (!updated) return fail("Domain proof not found.", 404);

    return Response.json(
      {
        proof: {
          id: updated.id,
          status: updated.status,
          reviewerNotes: updated.reviewerNotes,
          reviewedAt: updated.reviewedAt
            ? updated.reviewedAt.toISOString()
            : null,
          updatedAt: updated.updatedAt.toISOString(),
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return serviceError(error);
  }
}
