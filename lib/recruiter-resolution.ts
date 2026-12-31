import { verificationBlock } from "./verification/application";
import { createHash, randomBytes } from "node:crypto";
import { Resend } from "resend";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "./db";
import {
  applications,
  emailedApplicationIntakes,
  intakeInvitations,
  jobs,
  mockEmailOutbox,
  recruiterAuditLog,
  resumeVersions,
  user,
} from "./db/schema";
import { applicantEmailConfiguration } from "./email";
import { isMockMailDeliveryOnly } from "./p3-flags";

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type IntakeEmailSender = (
  payload: {
    from: string;
    to: string;
    subject: string;
    text: string;
    html: string;
  },
  idempotencyKey: string,
) => Promise<{ data: { id: string } | null; error: unknown }>;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function normalizeDigits(phone: string): string {
  return phone.replace(/\D/g, "");
}

function intakeBaseUrl(): string {
  const raw =
    process.env.CAREERS_SITE_URL ||
    process.env.BETTER_AUTH_URL ||
    "http://localhost:3000";
  try {
    return new URL(raw).origin;
  } catch {
    return "http://localhost:3000";
  }
}

export interface EmailedIntakeSummary {
  id: string;
  externalMessageRef: string;
  senderEmailNormalized: string;
  claimedName: string;
  claimedPhone: string;
  jobId: string;
  submittedResumeName: string;
  status: (typeof emailedApplicationIntakes.$inferSelect)["status"];
  matchReason: string | null;
  candidateApplicantIds: string[];
  resolvedApplicantId: string | null;
  resolvedApplicationId: string | null;
  resolvedResumeVersionId: string | null;
  preparedInvitationId: string | null;
  reviewedByActorId: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

function toSummary(
  row: typeof emailedApplicationIntakes.$inferSelect,
): EmailedIntakeSummary {
  let candidates: string[] = [];
  try {
    const parsed = JSON.parse(row.candidateApplicantIdsJson);
    if (Array.isArray(parsed)) {
      candidates = parsed.filter((v): v is string => typeof v === "string");
    }
  } catch {
    candidates = [];
  }
  return {
    id: row.id,
    externalMessageRef: row.externalMessageRef,
    senderEmailNormalized: row.senderEmailNormalized,
    claimedName: row.claimedName,
    claimedPhone: row.claimedPhone,
    jobId: row.jobId,
    submittedResumeName: row.submittedResumeName,
    status: row.status,
    matchReason: row.matchReason,
    candidateApplicantIds: candidates,
    resolvedApplicantId: row.resolvedApplicantId,
    resolvedApplicationId: row.resolvedApplicationId,
    resolvedResumeVersionId: row.resolvedResumeVersionId,
    preparedInvitationId: row.preparedInvitationId,
    reviewedByActorId: row.reviewedByActorId,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listEmailedApplicationIntakes(limit = 50) {
  const clamped = Math.min(Math.max(limit, 1), 100);
  const rows = await db()
    .select()
    .from(emailedApplicationIntakes)
    .orderBy(desc(emailedApplicationIntakes.createdAt))
    .limit(clamped);
  return rows.map(toSummary);
}

/**
 * Records an emailed application intake reference for restricted recruiter review.
 * Never trusts sender email alone as verified identity:
 * - Multiple candidate matches across email, phone, or exact name -> manual_review
 * - Single email match whose personal email is unverified -> manual_review
 * - Name/phone match with a different email -> manual_review
 * - Single verified email match with no conflicting candidates -> pending (ready for explicit recruiter resolution)
 * - No candidates -> pending (ready to prepare an intake invitation to /signup)
 */
export async function createEmailedApplicationIntake(
  actorId: string,
  input: {
    externalMessageRef: string;
    senderEmail: string;
    claimedName: string;
    claimedPhone: string;
    jobId: string;
    submittedResumeRef: string;
    submittedResumeName: string;
  },
) {
  const normalizedEmail = input.senderEmail.trim().toLowerCase();
  const normalizedName = input.claimedName.trim().toLowerCase();
  const normalizedPhoneDigits = normalizeDigits(input.claimedPhone || "");

  return db().transaction(async (tx) => {
    const job = await tx.query.jobs.findFirst({
      where: eq(jobs.id, input.jobId),
    });
    if (!job) {
      return {
        ok: false as const,
        status: 404,
        code: "job_not_found",
        error: "Target job was not found.",
      };
    }

    const existingRef = await tx.query.emailedApplicationIntakes.findFirst({
      where: eq(
        emailedApplicationIntakes.externalMessageRef,
        input.externalMessageRef,
      ),
    });
    if (existingRef) {
      return {
        ok: false as const,
        status: 409,
        code: "duplicate_message_ref",
        error: "An emailed application intake for this message reference already exists.",
      };
    }

    const emailMatches = await tx
      .select({
        id: user.id,
        email: user.email,
        emailVerified: user.emailVerified,
        name: user.name,
        phone: user.phone,
      })
      .from(user)
      .where(sql`lower(${user.email}) = ${normalizedEmail}`);

    const nameMatches = await tx
      .select({
        id: user.id,
        email: user.email,
        emailVerified: user.emailVerified,
        name: user.name,
        phone: user.phone,
      })
      .from(user)
      .where(sql`lower(${user.name}) = ${normalizedName}`);

    const phoneMatches =
      normalizedPhoneDigits.length >= 7
        ? (
            await tx
              .select({
                id: user.id,
                email: user.email,
                emailVerified: user.emailVerified,
                name: user.name,
                phone: user.phone,
              })
              .from(user)
          ).filter(
            (candidate) =>
              normalizeDigits(candidate.phone) === normalizedPhoneDigits,
          )
        : [];

    const candidateMap = new Map<
      string,
      {
        id: string;
        emailVerified: boolean;
        matchedByEmail: boolean;
      }
    >();

    for (const c of emailMatches) {
      candidateMap.set(c.id, {
        id: c.id,
        emailVerified: c.emailVerified,
        matchedByEmail: true,
      });
    }
    for (const c of [...nameMatches, ...phoneMatches]) {
      if (!candidateMap.has(c.id)) {
        candidateMap.set(c.id, {
          id: c.id,
          emailVerified: c.emailVerified,
          matchedByEmail: false,
        });
      }
    }

    const candidates = [...candidateMap.values()];
    const candidateIds = candidates.map((c) => c.id);

    let status: "pending" | "manual_review" = "pending";
    let matchReason = "no_existing_applicant";

    if (candidates.length > 1) {
      status = "manual_review";
      matchReason = "ambiguous_identity_match";
    } else if (candidates.length === 1) {
      const only = candidates[0];
      if (!only.matchedByEmail) {
        status = "manual_review";
        matchReason = "secondary_attribute_match_only";
      } else if (!only.emailVerified) {
        status = "manual_review";
        matchReason = "unverified_contact_requires_review";
      } else {
        status = "pending";
        matchReason = "verified_email_candidate";
      }
    }

    const now = new Date();
    const id = `ei_${crypto.randomUUID()}`;
    const [inserted] = await tx
      .insert(emailedApplicationIntakes)
      .values({
        id,
        externalMessageRef: input.externalMessageRef,
        senderEmailNormalized: normalizedEmail,
        claimedName: input.claimedName.trim(),
        claimedPhone: input.claimedPhone.trim(),
        jobId: job.id,
        submittedResumeRef: input.submittedResumeRef,
        submittedResumeName: input.submittedResumeName,
        status,
        matchReason,
        candidateApplicantIdsJson: JSON.stringify(candidateIds),
        createdAt: now,
      })
      .returning();

    await tx.insert(recruiterAuditLog).values({
      id: `ral_${crypto.randomUUID()}`,
      actorId,
      action:
        status === "manual_review"
          ? "intake_flagged_manual_review"
          : "intake_recorded",
      recordId: id,
      targetApplicantId: candidateIds.length === 1 ? candidateIds[0] : null,
      outcome: matchReason,
      createdAt: now,
    });

    return {
      ok: true as const,
      intake: toSummary(inserted),
    };
  });
}

/**
 * Resolves an emailed application intake to an existing applicant reference.
 * - Enforces manual review confirmation when identity is ambiguous or unverified.
 * - Preserves separate applications and immutable submitted resume versions
 *   without overwriting the applicant's profile resume or prior applications.
 * - Never grants employment, project access, roles, or talent-pool consent.
 */
export async function resolveEmailedApplication(
  actorId: string,
  intakeId: string,
  input: {
    applicantId: string;
    manualReviewConfirmed: boolean;
  },
) {
  const now = new Date();
  return db().transaction(async (tx) => {
    const intake = await tx.query.emailedApplicationIntakes.findFirst({
      where: eq(emailedApplicationIntakes.id, intakeId),
    });
    if (!intake) {
      return {
        ok: false as const,
        status: 404,
        code: "intake_not_found",
        error: "Emailed application intake not found.",
      };
    }

    if (intake.status !== "pending" && intake.status !== "manual_review") {
      return {
        ok: false as const,
        status: 409,
        code: "intake_already_handled",
        error: `Intake is already in state '${intake.status}'.`,
      };
    }

    if (intake.status === "manual_review" && !input.manualReviewConfirmed) {
      return {
        ok: false as const,
        status: 409,
        code: "manual_review_required",
        error:
          "Ambiguous or unverified identity match requires explicit manual review confirmation before resolving.",
      };
    }

    const applicant = await tx.query.user.findFirst({
      where: eq(user.id, input.applicantId),
    });
    if (!applicant) {
      return {
        ok: false as const,
        status: 404,
        code: "applicant_not_found",
        error: "Target applicant reference was not found.",
      };
    }
    if (applicant.banned) {
      return {
        ok: false as const,
        status: 403,
        code: "applicant_unavailable",
        error: "Target applicant account is unavailable.",
      };
    }

    const block = await verificationBlock(tx, intake.jobId, applicant.id);
    if (block) {
      return {
        ok: false as const,
        status: 422,
        code: "project_verification_required",
        error: `The applicant needs approved ${block.variety} verification for this job. This intake remains unresolved.`,
      };
    }

    const resumeVersionId = `rv_${crypto.randomUUID()}`;
    await tx.insert(resumeVersions).values({
      id: resumeVersionId,
      applicantId: applicant.id,
      resumeUrl: intake.submittedResumeRef,
      resumeName: intake.submittedResumeName,
      source: "email_attachment_ref",
      createdAt: now,
    });

    const applicationId = crypto.randomUUID();
    const inserted = await tx
      .insert(applications)
      .values({
        id: applicationId,
        applicantId: applicant.id,
        jobId: intake.jobId,
        status: "submitted",
        coverNote: "",
        resumeUrl: intake.submittedResumeRef,
        resumeVersionId,
        resumeName: intake.submittedResumeName,
        intakeSource: "email_resolved",
        emailIntakeRef: intake.externalMessageRef,
        submittedAt: now,
      })
      .onConflictDoNothing({
        target: [applications.applicantId, applications.jobId],
      })
      .returning({ id: applications.id });

    if (!inserted.length) {
      return {
        ok: false as const,
        status: 409,
        code: "duplicate_application_for_job",
        error:
          "This applicant already has an application for that job. Existing applications and resume versions are preserved.",
      };
    }

    const [updatedIntake] = await tx
      .update(emailedApplicationIntakes)
      .set({
        status: "resolved",
        resolvedApplicantId: applicant.id,
        resolvedApplicationId: applicationId,
        resolvedResumeVersionId: resumeVersionId,
        reviewedByActorId: actorId,
        reviewedAt: now,
      })
      .where(eq(emailedApplicationIntakes.id, intake.id))
      .returning();

    await tx.insert(recruiterAuditLog).values({
      id: `ral_${crypto.randomUUID()}`,
      actorId,
      action: "intake_resolved_to_applicant",
      recordId: intake.id,
      targetApplicantId: applicant.id,
      outcome: `resolved:${applicationId}`,
      createdAt: now,
    });

    return {
      ok: true as const,
      intake: toSummary(updatedIntake),
      application: {
        id: applicationId,
        applicantId: applicant.id,
        jobId: intake.jobId,
        resumeVersionId,
        resumeName: intake.submittedResumeName,
        intakeSource: "email_resolved" as const,
      },
      grantsCreated: {
        employeeAccount: false as const,
        projectAccess: false as const,
        providerEmailSent: false as const,
      },
    };
  });
}

/**
 * Prepares a Careers intake invitation pointing to the existing `/signup`
 * intake route. Defaults to a prepared mock-outbox entry; sends via Resend
 * outside the DB transaction only when CAREERS_MAIL_DELIVERY_MODE=live. Never
 * creates employee or project access.
 */
export async function prepareIntakeInvitation(
  actorId: string,
  intakeId: string,
  sender?: IntakeEmailSender,
) {
  const mockOnly = isMockMailDeliveryOnly();
  const liveConfig = mockOnly ? null : applicantEmailConfiguration();
  if (!mockOnly && !liveConfig) {
    return {
      ok: false as const,
      status: 503,
      code: "email_not_configured",
      error: "Email delivery is not configured.",
    };
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);

  const txResult = await db().transaction(async (tx) => {
    const intake = await tx.query.emailedApplicationIntakes.findFirst({
      where: eq(emailedApplicationIntakes.id, intakeId),
    });
    if (!intake) {
      return {
        ok: false as const,
        status: 404,
        code: "intake_not_found",
        error: "Emailed application intake not found.",
      };
    }

    if (intake.status === "resolved" || intake.status === "rejected") {
      return {
        ok: false as const,
        status: 409,
        code: "intake_already_handled",
        error: `Cannot prepare an invitation for intake in state '${intake.status}'.`,
      };
    }

    const invitationId = `inv_${crypto.randomUUID()}`;
    const rawToken = randomBytes(24).toString("hex");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    const intakeUrl = `${intakeBaseUrl()}/signup?source=recruiter_invite&invite=${encodeURIComponent(invitationId)}`;
    const outboxId = `mock_${crypto.randomUUID()}`;

    await tx.insert(intakeInvitations).values({
      id: invitationId,
      emailedIntakeId: intake.id,
      targetEmail: intake.senderEmailNormalized,
      jobId: intake.jobId,
      tokenHash,
      intakeUrl,
      status: "prepared",
      preparedByActorId: actorId,
      expiresAt,
      createdAt: now,
    });

    await tx.insert(mockEmailOutbox).values({
      id: outboxId,
      kind: "intake_invitation",
      applicantId: null,
      recipientEmail: intake.senderEmailNormalized,
      subject: "Complete your ACES Careers applicant profile",
      verificationUrl: intakeUrl,
      tokenPreview: null,
      status: mockOnly ? "prepared" : "queued",
      createdAt: now,
    });

    const [updatedIntake] = await tx
      .update(emailedApplicationIntakes)
      .set({
        status: "invitation_prepared",
        preparedInvitationId: invitationId,
        reviewedByActorId: actorId,
        reviewedAt: now,
      })
      .where(eq(emailedApplicationIntakes.id, intake.id))
      .returning();

    await tx.insert(recruiterAuditLog).values({
      id: `ral_${crypto.randomUUID()}`,
      actorId,
      action: "invitation_prepared",
      recordId: intake.id,
      targetApplicantId: null,
      outcome: `prepared:${invitationId}`,
      createdAt: now,
    });

    return {
      ok: true as const,
      intake: toSummary(updatedIntake),
      outboxId,
      recipientEmail: intake.senderEmailNormalized,
      invitation: {
        id: invitationId,
        intakeUrl,
        status: "prepared" as const,
        expiresAt: expiresAt.toISOString(),
        deliveryMode: mockOnly
          ? ("prepared_mock_only" as const)
          : ("live" as const),
      },
      grantsCreated: {
        employeeAccount: false as const,
        projectAccess: false as const,
        providerEmailSent: false as const,
      },
    };
  });

  if (!txResult.ok || mockOnly) {
    if (!txResult.ok) return txResult;
    return {
      ok: true as const,
      intake: txResult.intake,
      invitation: txResult.invitation,
      grantsCreated: txResult.grantsCreated,
    };
  }

  const send: IntakeEmailSender =
    sender ||
    (async (message, idempotencyKey) => {
      const resend = new Resend(process.env.RESEND_API_KEY);
      return resend.emails.send(message, { idempotencyKey });
    });

  const payload = {
    from: liveConfig!.from,
    to: txResult.recipientEmail,
    subject: "Complete your ACES Careers applicant profile",
    text: `Please complete your ACES Careers applicant profile using the official intake link:\n\n${txResult.invitation.intakeUrl}\n\nThis link expires at ${txResult.invitation.expiresAt}. Submitting your profile does not create an employment account or project access.`,
    html: `<p>Please complete your ACES Careers applicant profile using the official intake link:</p><p><a href="${escapeHtml(txResult.invitation.intakeUrl)}">Complete applicant profile</a></p><p>This link expires at ${escapeHtml(txResult.invitation.expiresAt)}. Submitting your profile does not create an employment account or project access.</p>`,
  };

  try {
    const result = await send(payload, `intake-invite/${txResult.invitation.id}`);
    if (result.error || !result.data?.id) {
      throw new Error("IntakeInvitationDeliveryFailed");
    }
    await db()
      .update(mockEmailOutbox)
      .set({ status: "sent" })
      .where(eq(mockEmailOutbox.id, txResult.outboxId));
    return {
      ok: true as const,
      intake: txResult.intake,
      invitation: txResult.invitation,
      grantsCreated: {
        employeeAccount: false as const,
        projectAccess: false as const,
        providerEmailSent: true as const,
      },
    };
  } catch {
    console.error("Intake invitation email delivery failed.");
    await db()
      .update(mockEmailOutbox)
      .set({ status: "failed" })
      .where(eq(mockEmailOutbox.id, txResult.outboxId));
    return {
      ok: false as const,
      status: 502,
      code: "delivery_failed",
      error: "Invitation was prepared, but email delivery failed. Please retry.",
    };
  }
}
