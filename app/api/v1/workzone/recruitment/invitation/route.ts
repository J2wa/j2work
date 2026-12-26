import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { applicantEmailConfiguration } from "@/lib/email";
import {
  DEFAULT_CAREERS_URL,
  DEFAULT_RECRUITMENT_REPLY_TO,
  renderOnboardingEmail,
  sanitizeAdminWelcomeNote,
} from "@/lib/onboarding-email-templates";
import { verifyWorkzoneServiceRequest } from "@/lib/service-auth";
import { isUnifiedRecruitmentEnabled } from "@/lib/p3-flags";
import { getRecruitmentApplicant } from "@/lib/unified-recruitment";

const requestSchema = z.strictObject({
  mailId: z.uuid(),
  nonce: z.string().regex(/^[0-9a-f]{64}$/),
  applicantId: z.string().min(1).max(100),
  applicationId: z.string().min(1).max(120),
  email: z.email(),
  issuedAt: z.number().int(),
  pilot: z.boolean(),
  templateType: z
    .enum([
      "new_applicant_invitation",
      "existing_employee_assignment",
      "existing_employee_agreement_required",
    ])
    .optional()
    .default("new_applicant_invitation"),
  recipientName: z.string().max(120).optional(),
  targetProjectName: z.string().max(160).nullable().optional(),
  targetProjectRole: z
    .enum(["Contributor", "Lead", "QA", "Manager"])
    .nullable()
    .optional(),
  adminNote: z.string().max(600).nullable().optional(),
  missingAgreementSummary: z.string().max(300).nullable().optional(),
});

const reply = (status: number, data: object = {}) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

function allowLocalStagingRelay(): boolean {
  return (
    !process.env.VERCEL &&
    !process.env.VERCEL_ENV &&
    process.env.CAREERS_ALLOW_LOCAL_RELAY === "true"
  );
}

function resolveAllowedWorkzoneOrigin(): string | null {
  const configured = process.env.WORKZONE_ORIGIN?.trim();
  if (configured === "https://workplace.acesintelligence.xyz") {
    return configured;
  }
  if (configured && allowLocalStagingRelay()) {
    try {
      const u = new URL(configured);
      if (u.protocol === "http:" && (u.hostname === "127.0.0.1" || u.hostname === "localhost")) {
        return u.origin;
      }
    } catch {
      return null;
    }
  }
  return null;
}

function resolveResendBaseUrl(): string {
  if (allowLocalStagingRelay()) {
    const raw = process.env.RESEND_API_BASE_URL?.trim();
    if (raw) {
      try {
        const u = new URL(raw);
        if (u.protocol === "http:" && (u.hostname === "127.0.0.1" || u.hostname === "localhost")) {
          return u.origin;
        }
      } catch {
        // fall back to official Resend API
      }
    }
  }
  return "https://api.resend.com";
}

export async function POST(req: NextRequest) {
  const mode = process.env.CAREERS_ONBOARDING_MAIL_MODE;
  const localStaging = allowLocalStagingRelay();
  if (
    (!localStaging && process.env.VERCEL_ENV !== "production") ||
    !isUnifiedRecruitmentEnabled() ||
    (mode !== "live" && mode !== "pilot")
  ) {
    return reply(404);
  }
  const auth = verifyWorkzoneServiceRequest(req, "recruitment:invite");
  if (!auth.ok) return auth.response;
  const secret = process.env.WORKZONE_ONBOARDING_RELAY_SECRET;
  const config = applicantEmailConfiguration();
  const workzoneOrigin = resolveAllowedWorkzoneOrigin();
  if (!secret || secret.length < 43 || !config || !workzoneOrigin) {
    return reply(503);
  }
  try {
    const raw = await req.text();
    if (raw.length > 4096) return reply(413);
    const sign = (value: string) => createHmac("sha256", secret).update(value).digest();
    const proof = req.headers.get("x-aces-mail-proof") ?? "";
    if (!/^[0-9a-f]{64}$/.test(proof) || !timingSafeEqual(Buffer.from(proof, "hex"), sign("request/v1:" + raw))) {
      return reply(403);
    }
    const parsed = requestSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return reply(400);
    const b = parsed.data;
    if (Math.abs(Date.now() - b.issuedAt) > 120000 || b.pilot !== (mode === "pilot")) {
      return reply(403);
    }
    const to = b.email.trim().toLowerCase();
    let recipientName = b.recipientName?.trim() || "";
    if (b.pilot) {
      if (
        to !== process.env.CAREERS_ONBOARDING_PILOT_TO?.trim().toLowerCase() ||
        b.applicantId !== "pilot-candidate" ||
        b.applicationId !== "pilot-application"
      ) {
        return reply(403);
      }
      if (!recipientName) recipientName = "Pilot Candidate";
    } else {
      const candidate = await getRecruitmentApplicant(b.applicantId);
      if (
        !candidate ||
        candidate.banned ||
        candidate.ambiguousIdentity ||
        candidate.applications.find((app) => app.applicationId === b.applicationId)?.onboardingConsent !== "current" ||
        candidate.consent.state === "withdrawn" ||
        candidate.email.trim().toLowerCase() !== to
      ) {
        return reply(409);
      }
      if (b.templateType === "existing_employee_assignment") {
        const validApp = candidate.applications.some(
          (a) =>
            a.applicationId === b.applicationId &&
            (a.status === "shortlisted" || a.status === "hired"),
        );
        if (!validApp || !b.targetProjectName?.trim()) return reply(409);
      } else {
        const validApp = candidate.applications.some(
          (a) => a.applicationId === b.applicationId && a.status === "shortlisted",
        );
        if (!validApp) return reply(409);
      }
      // Authoritatively use Careers DB name in live mode.
      recipientName = candidate.fullName;
    }

    // Regenerate the same 32-byte key ONLY for new-applicant onboarding invitations.
    // No usable link ever crosses a service request, response, or log.
    const actionUrl =
      b.templateType === "new_applicant_invitation"
        ? `${workzoneOrigin}/onboard#${sign("link/v1:" + b.mailId + ":" + b.nonce).toString("hex")}`
        : workzoneOrigin;

    const careersOrigin =
      localStaging && process.env.CAREERS_SITE_URL?.startsWith("http://127.0.0.1")
        ? new URL(process.env.CAREERS_SITE_URL).origin
        : config.site || DEFAULT_CAREERS_URL;
    const replyTo =
      process.env.CAREERS_RECRUITMENT_REPLY_TO?.trim() ||
      process.env.CAREERS_ADMIN_EMAIL?.trim() ||
      DEFAULT_RECRUITMENT_REPLY_TO;
    const rendered = renderOnboardingEmail({
      templateType: b.templateType,
      recipientName,
      recipientEmail: to,
      targetProjectName: b.targetProjectName ?? null,
      targetProjectRole: b.targetProjectRole ?? null,
      actionUrl,
      adminNote: sanitizeAdminWelcomeNote(b.adminNote),
      missingAgreementSummary: b.missingAgreementSummary ?? null,
      senderEmail: config.from,
      replyToEmail: replyTo,
      logoUrl: `${careersOrigin}/aces-logo.png`,
      careersUrl: careersOrigin,
      workzoneUrl: workzoneOrigin,
      isPilot: b.pilot,
    });

    const resendBase = resolveResendBaseUrl();
    const headers = { Authorization: "Bearer " + process.env.RESEND_API_KEY };
    const res = await fetch(`${resendBase}/emails`, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        ...headers,
        "Content-Type": "application/json",
        "Idempotency-Key": b.pilot
          ? "workzone-onboard/initial-pilot-v1"
          : "workzone-onboard/" + b.mailId,
      },
      body: JSON.stringify({
        from: config.from,
        to: [to],
        reply_to: rendered.replyTo,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      }),
    });
    if (!res.ok) return reply(502, { providerStatus: res.status });
    const { id } = await res.json();
    if (!z.uuid().safeParse(id).success) return reply(502);
    if (!b.pilot) return reply(200, { id, templateType: b.templateType });

    // Only this test message can be inspected, and no mail contents are returned.
    let delivery = "accepted";
    let linkVerified = false;
    for (let n = 0; n < 6; n++) {
      await new Promise((resolve) => setTimeout(resolve, 1600));
      try {
        const check = await fetch(`${resendBase}/emails/${id}`, {
          headers,
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(3000),
        });
        if (!check.ok) {
          delivery = "status_unavailable";
          break;
        }
        const msg = await check.json();
        if (msg.id !== id || msg.to?.length !== 1 || msg.to[0].toLowerCase() !== to) {
          delivery = "mismatch";
          break;
        }
        const textHasLink = typeof msg.text === "string" && msg.text.includes(actionUrl);
        const htmlHasLink = typeof msg.html === "string" ? msg.html.includes(actionUrl) : true;
        linkVerified = textHasLink && htmlHasLink;
        if (["delivered", "opened", "clicked", "bounced", "failed", "suppressed", "complained"].includes(msg.last_event)) {
          delivery = msg.last_event;
          break;
        }
      } catch {
        break;
      }
    }
    return reply(200, { id, delivery, linkVerified });
  } catch {
    return reply(502);
  }
}
