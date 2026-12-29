import { clean, validateSubmission, type Snapshot } from "@/lib/intake";
import { legacyResumeAvailable } from "@/lib/careers-storage";
import { after, NextRequest } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  applications,
  calibrationAttempts,
  jobs,
  user,
  applicationEmails,
  resumeVersions,
} from "@/lib/db/schema";
import { applicationSchema } from "@/lib/validation";
import { sameOrigin, fail, serviceError } from "@/lib/http";
import { deliverApplicationEmail } from "@/lib/email";
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);
    const parsed = applicationSchema.safeParse(await request.json());
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    const previous = session.user.resumeUrl;
    const recovered =
      (!parsed.data.submission || parsed.data.submission.attach) &&
      previous?.startsWith("https://") &&
      (await legacyResumeAvailable(previous, session.user.id));
    const result = await db().transaction(async (tx) => {
      const applicant = await tx.query.user.findFirst({
        where: eq(user.id, session.user.id),
      });
      const job = await tx.query.jobs.findFirst({
        where: and(eq(jobs.id, parsed.data.jobId), eq(jobs.isActive, true)),
      });
      if (!applicant || applicant.banned)
        return { error: "Unavailable account.", status: 403 };
      const form = job?.intakeForm;
      const input = parsed.data.submission;
      let snapshot: Snapshot | null = null;
      if (form) {
        if (!input)
          return { error: "Open the project form to apply.", status: 422 };
        const issue = validateSubmission(form, input);
        if (issue) return { error: issue, status: 422 };
        if (form.assessment) {
          const passed = await tx.query.calibrationAttempts.findFirst({
            where: and(
              eq(calibrationAttempts.applicantId, applicant.id),
              eq(calibrationAttempts.domain, form.assessment),
              eq(calibrationAttempts.status, "passed"),
            ),
          });
          if (!passed)
            return {
              error: "Pass the required calibration before applying.",
              status: 422,
            };
        }
        snapshot = {
          form,
          details: clean(input.details, form),
          answers: input.answers,
          confirmed: input.confirmed,
        };
      } else if (input)
        return {
          error: "This form changed. Please reopen the role.",
          status: 422,
        };
      const attach = !form || !!input?.attach;
      if (attach && !applicant.resumeUrl)
        return { error: "Upload a resume first.", status: 422 };
      const resumeUrl = attach ? applicant.resumeUrl || "" : "";
      if (
        resumeUrl.startsWith("https://") &&
        (!recovered || resumeUrl !== previous)
      )
        return {
          error:
            "Your earlier resume is unavailable. Upload it again in My profile, then retry your application.",
          status: 422,
        };
      if (!job)
        return {
          error: "This role is no longer accepting applications.",
          status: 404,
        };
      // Reuse or create an immutable resume version record matching the
      // applicant's currently saved resume URL so separate applications retain
      // distinct submitted resume versions.
      const existingVersion = !resumeUrl
        ? []
        : await tx
            .select({
              id: resumeVersions.id,
              resumeName: resumeVersions.resumeName,
            })
            .from(resumeVersions)
            .where(
              and(
                eq(resumeVersions.applicantId, applicant.id),
                eq(resumeVersions.resumeUrl, resumeUrl),
              ),
            )
            .orderBy(desc(resumeVersions.createdAt))
            .limit(1);

      let resumeVersionId = existingVersion[0]?.id;
      const snapshotResumeName =
        existingVersion[0]?.resumeName ?? applicant.resumeName ?? "resume.pdf";
      if (resumeUrl && !resumeVersionId) {
        resumeVersionId = `rv_${crypto.randomUUID()}`;
        await tx.insert(resumeVersions).values({
          id: resumeVersionId,
          applicantId: applicant.id,
          resumeUrl,
          resumeName: snapshotResumeName,
          source: "profile_upload",
          createdAt: new Date(),
        });
      }

      const inserted = await tx
        .insert(applications)
        .values({
          id: crypto.randomUUID(),
          applicantId: applicant.id,
          jobId: job.id,
          coverNote: parsed.data.coverNote,
          resumeUrl,
          resumeVersionId,
          submittedAnswers: snapshot,
          resumeName: resumeUrl ? snapshotResumeName : null,
          intakeSource: "portal",
        })
        .onConflictDoNothing({
          target: [applications.applicantId, applications.jobId],
        })
        .returning({ id: applications.id });
      if (!inserted.length)
        return {
          error: "You have already applied for this role.",
          status: 409,
        };
      await tx
        .insert(applicationEmails)
        .values({ applicationId: inserted[0].id });
      return { id: inserted[0].id, resumeVersionId };
    });
    if ("error" in result) return fail(result.error!, result.status);
    after(() => deliverApplicationEmail(result.id!));
    return Response.json(result, { status: 201 });
  } catch (error) {
    return serviceError(error);
  }
}
