import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { adminAccess } from "@/lib/admin";
import { applicantEmailConfiguration } from "@/lib/email";
import { fail, sameOrigin, serviceError } from "@/lib/http";
import { DEFAULT_RECRUITMENT_REPLY_TO } from "@/lib/onboarding-email-templates";
import {
  featureDisabledResponse,
  isUnifiedRecruitmentEnabled,
} from "@/lib/p3-flags";
import { fetchWorkzoneRecruitmentProxy } from "@/lib/unified-recruitment";
import {
  auditOnboardingDecision,
  invalidateWorkzoneAccountCache,
} from "@/lib/workzone-account-detection";

const previewSchema = z.strictObject({
  action: z.literal("preview"),
  applicantIds: z.array(z.string().trim().min(1).max(100)).min(1).max(25),
  targetProjectId: z.string().trim().min(1).max(100).nullable().optional(),
  targetProjectRole: z
    .enum(["Contributor", "Lead", "QA", "Manager"])
    .optional()
    .default("Contributor"),
  applicationMap: z.record(z.string(), z.string().max(120)).optional(),
  adminNote: z.string().max(600).nullable().optional(),
});

const confirmSchema = z.strictObject({
  action: z.literal("confirm"),
  applicantIds: z.array(z.string().trim().min(1).max(100)).min(1).max(25),
  targetProjectId: z.string().trim().min(1).max(100).nullable().optional(),
  targetProjectRole: z
    .enum(["Contributor", "Lead", "QA", "Manager"])
    .optional()
    .default("Contributor"),
  previewHash: z.string().regex(/^[a-f0-9]{64}$/),
  confirmed: z.literal(true),
  applicationMap: z.record(z.string(), z.string().max(120)).optional(),
  adminNote: z.string().max(600).nullable().optional(),
});

const requestSchema = z.discriminatedUnion("action", [
  previewSchema,
  confirmSchema,
]);

export async function POST(request: NextRequest) {
  try {
    if (!isUnifiedRecruitmentEnabled()) {
      return featureDisabledResponse("unified_recruitment");
    }

    if (!sameOrigin(request)) {
      return fail("Request origin rejected.", 403);
    }

    const access = await adminAccess(request.headers);
    if (access.error) return access.error;

    const body = requestSchema.parse(await request.json());
    const targetPath =
      body.action === "preview"
        ? "/api/v1/recruitment/onboard/preview"
        : "/api/v1/recruitment/onboard/confirm";

    const payload =
      body.action === "preview"
        ? {
            applicantIds: body.applicantIds,
            targetProjectId: body.targetProjectId ?? null,
            targetProjectRole: body.targetProjectRole,
            applicationMap: body.applicationMap,
            ...(body.adminNote !== undefined ? { adminNote: body.adminNote } : {}),
          }
        : {
            applicantIds: body.applicantIds,
            targetProjectId: body.targetProjectId ?? null,
            targetProjectRole: body.targetProjectRole,
            previewHash: body.previewHash,
            confirmed: body.confirmed,
            applicationMap: body.applicationMap,
            ...(body.adminNote !== undefined ? { adminNote: body.adminNote } : {}),
          };

    const proxied = await fetchWorkzoneRecruitmentProxy(
      targetPath,
      "POST",
      access.user!.id,
      payload,
    );
    const singleApplicantId =
      body.applicantIds.length === 1 ? body.applicantIds[0] : null;
    const summaryData =
      proxied.ok && proxied.data && typeof proxied.data === "object"
        ? (proxied.data as Record<string, unknown>)
        : null;
    await auditOnboardingDecision(
      access.user!.id,
      body.action === "preview"
        ? "workzone_onboarding_preview"
        : "workzone_onboarding_confirm",
      body.action === "confirm" ? body.previewHash.slice(0, 24) : crypto.randomUUID(),
      singleApplicantId,
      {
        ok: proxied.ok,
        status: proxied.status,
        requestedCount: body.applicantIds.length,
        targetProjectId: body.targetProjectId ?? null,
        targetProjectRole: body.targetProjectRole,
        ...(body.action === "preview" && summaryData
          ? {
              eligibleCount: summaryData.eligibleCount ?? null,
              blockedCount: summaryData.blockedCount ?? null,
            }
          : {}),
        ...(body.action === "confirm" && summaryData
          ? {
              invited: summaryData.invited ?? 0,
              employeeReviews: summaryData.employeeReviews ?? 0,
              assignedExisting: summaryData.assignedExisting ?? 0,
              agreementRequested: summaryData.agreementRequested ?? 0,
              failed: summaryData.failed ?? 0,
            }
          : {}),
      },
    ).catch(() => undefined);

    if (!proxied.ok) {
      return NextResponse.json(
        { error: proxied.error },
        { status: proxied.status },
      );
    }

    if (body.action === "confirm") {
      await invalidateWorkzoneAccountCache({
        applicantIds: body.applicantIds,
      }).catch(() => undefined);
    }

    // Enrich sender & reply-to metadata on read-only previews when Careers relay is configured.
    if (body.action === "preview" && summaryData && Array.isArray(summaryData.items)) {
      const mailConfig = applicantEmailConfiguration();
      const replyTo =
        process.env.CAREERS_RECRUITMENT_REPLY_TO?.trim() ||
        process.env.CAREERS_ADMIN_EMAIL?.trim() ||
        DEFAULT_RECRUITMENT_REPLY_TO;
      const relayActive = summaryData.deliveryChannel === "careers_relay";
      if (mailConfig?.from && relayActive) {
        summaryData.items = summaryData.items.map((item) => {
          if (!item || typeof item !== "object") return item;
          const rec = item as Record<string, unknown>;
          if (!rec.emailPreview || typeof rec.emailPreview !== "object") return item;
          return {
            ...rec,
            emailPreview: {
              ...(rec.emailPreview as Record<string, unknown>),
              sender: mailConfig.from,
              replyTo,
            },
          };
        });
      }
    }

    return NextResponse.json(proxied.data, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return fail("Check onboarding request fields.", 400);
    }
    return serviceError(error);
  }
}
