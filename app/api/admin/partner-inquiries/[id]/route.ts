import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { adminAccess } from "@/lib/admin";
import { db } from "@/lib/db";
import { partnerInquiries } from "@/lib/db/schema";
import { fail, sameOrigin, serviceError } from "@/lib/http";
import { partnerInquiryUpdateSchema } from "@/lib/partner-inquiries";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const access = await adminAccess(request.headers);
    if (access.error) return access.error;

    const body = await request.json().catch(() => null);
    const parsed = partnerInquiryUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return fail(parsed.error.issues[0].message, 400);
    }

    const { id } = await params;
    const now = new Date();
    const notes = parsed.data.reviewerNotes?.trim() || null;

    const [updated] = await db()
      .update(partnerInquiries)
      .set({
        status: parsed.data.status,
        reviewerNotes: notes,
        reviewedBy: access.user!.id,
        reviewedAt: now,
        updatedAt: now,
      })
      .where(eq(partnerInquiries.id, id))
      .returning();

    if (!updated) return fail("Partner inquiry not found.", 404);

    return Response.json(
      {
        inquiry: {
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
