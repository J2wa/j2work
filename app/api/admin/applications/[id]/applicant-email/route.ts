import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { adminAccess } from "@/lib/admin";
import { db } from "@/lib/db";
import { applications, user } from "@/lib/db/schema";
import { sendApplicantEmailSchema } from "@/lib/validation";
import { applicantEmailConfiguration, sendApplicantEmail } from "@/lib/email";
import { allowApplicantEmail } from "@/lib/limits";
import { fail, sameOrigin, serviceError } from "@/lib/http";
import { recordApplicationActivity } from "@/lib/application-activity";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const access = await adminAccess();
    if (access.error) return access.error;

    if (!applicantEmailConfiguration()) {
      return fail(
        "Configure RESEND_API_KEY and RESEND_FROM_EMAIL before sending emails to applicants.",
        503,
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = sendApplicantEmailSchema.safeParse(body);
    if (!parsed.success) {
      return fail(parsed.error.issues[0].message, 400);
    }

    if (!(await allowApplicantEmail(access.user!.id))) {
      return fail("Too many applicant emails sent this hour. Try again later.", 429);
    }

    const { id } = await params;
    const [record] = await db()
      .select({
        id: applications.id,
        status: applications.status,
        applicantEmail: user.email,
      })
      .from(applications)
      .innerJoin(user, eq(user.id, applications.applicantId))
      .where(eq(applications.id, id));

    if (!record) return fail("Application not found.", 404);

    const sent = await sendApplicantEmail({
      applicationId: record.id,
      requestId: parsed.data.requestId ?? crypto.randomUUID(),
      status: parsed.data.status ?? record.status,
      to: record.applicantEmail,
      subject: parsed.data.subject,
      body: parsed.data.body,
    });

    await recordApplicationActivity({
      applicationId: record.id,
      eventType: "email_sent",
      label: "Message sent from recruitment",
      actorRole: "recruiter",
    });

    return Response.json({
      ok: true,
      id: sent.id,
      from: sent.from,
      to: sent.to,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "EmailRequestConflict") {
      return fail("The original send used different details. Check the email history before sending again.", 409);
    }
    if (error instanceof Error && error.message === "EmailRetryExpired") {
      return fail("Check Resend for the original email before attempting another send.", 409);
    }
    if (error instanceof Error && error.message === "EmailNotConfigured") {
      return fail(
        "Configure RESEND_API_KEY and RESEND_FROM_EMAIL before sending emails to applicants.",
        503,
      );
    }
    if (error instanceof Error && error.message === "EmailDeliveryFailed") {
      return fail(
        "Could not send email via Resend. Check your API key and verified sender domain.",
        502,
      );
    }
    return serviceError(error);
  }
}
