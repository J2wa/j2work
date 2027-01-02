import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { partnerInquiries } from "@/lib/db/schema";
import { fail, sameOrigin, serviceError } from "@/lib/http";
import { allowPartnerInquiry } from "@/lib/limits";
import {
  formatPartnerReferenceCode,
  partnerInquiryCreateSchema,
} from "@/lib/partner-inquiries";

export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    if (!process.env.TURSO_DATABASE_URL) {
      return fail(
        "Partner pod requests are getting ready. Please use acesintelligence.xyz/inquiry in the meantime.",
        503,
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = partnerInquiryCreateSchema.safeParse(body);
    if (!parsed.success) {
      return fail(parsed.error.issues[0].message, 400);
    }

    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "anonymous";
    const allowed = await allowPartnerInquiry(
      `${ip}:${parsed.data.workEmail.slice(0, 80)}`,
    );
    if (!allowed) {
      return fail(
        "Too many pod requests right now. Please try again shortly.",
        429,
      );
    }

    const id = crypto.randomUUID();
    const now = new Date();
    const domains = Array.from(new Set(parsed.data.domains));

    await db().insert(partnerInquiries).values({
      id,
      companyName: parsed.data.companyName,
      contactName: parsed.data.contactName,
      workEmail: parsed.data.workEmail,
      domainsJson: JSON.stringify(domains),
      podSize: parsed.data.podSize,
      timeline: parsed.data.timeline,
      workflowNotes: parsed.data.workflowNotes,
      status: "new",
      createdAt: now,
      updatedAt: now,
    });

    return Response.json(
      {
        ok: true,
        id,
        referenceCode: formatPartnerReferenceCode(id),
      },
      { status: 201 },
    );
  } catch (error) {
    return serviceError(error);
  }
}
