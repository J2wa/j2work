import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, copyFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { eq } from "drizzle-orm";
import { P3_SYNTHETIC_FIXTURES } from "../lib/p3-fixtures";
import {
  CURRENT_PRIVACY_NOTICE_VERSION,
  recordTalentPoolOptIn,
  resolveConsentState,
  withdrawTalentPoolConsent,
} from "../lib/consent";
import {
  confirmPersonalEmailVerification,
  requestPersonalEmailVerification,
} from "../lib/email-verification";
import {
  createEmailedApplicationIntake,
  prepareIntakeInvitation,
  resolveEmailedApplication,
} from "../lib/recruiter-resolution";
import {
  getApplicantEligibility,
  getBatchApplicantEligibility,
  listCareersOutboxEvents,
} from "../lib/eligibility";
import { WorkzoneEligibilityConsumer } from "../lib/workzone-eligibility-consumer";
import {
  createCareersSignerAssertion,
  verifyCareersSignerAssertion,
} from "../lib/signer-adapter";
import { reviewWorkzoneOfferViaLocalStub } from "../lib/workzone-offer-stub";
import {
  isEmailVerificationEnabled,
  isP3MasterEnabled,
  isRecruiterResolutionEnabled,
  isWorkzoneEligibilityEnabled,
  isWorkzoneSignerEnabled,
} from "../lib/p3-flags";

const F = P3_SYNTHETIC_FIXTURES;

test("Prompt 3 feature flags default to OFF when environment variables are unset", () => {
  const keys = [
    "CAREERS_P3_ENABLED",
    "CAREERS_EMAIL_VERIFICATION_ENABLED",
    "CAREERS_RECRUITER_RESOLUTION_ENABLED",
    "CAREERS_WORKZONE_ELIGIBILITY_ENABLED",
    "CAREERS_WORKZONE_SIGNER_ENABLED",
  ] as const;
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  try {
    for (const k of keys) delete process.env[k];
    assert.equal(isP3MasterEnabled(), false);
    assert.equal(isEmailVerificationEnabled(), false);
    assert.equal(isRecruiterResolutionEnabled(), false);
    assert.equal(isWorkzoneEligibilityEnabled(), false);
    assert.equal(isWorkzoneSignerEnabled(), false);
  } finally {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});

test("Legacy migration 0000 -> 0008 never upgrades legacy talent_pool_opt_in into versioned consent", async () => {
  const dir = await mkdtemp(join(tmpdir(), "aces-p3-legacy-consent-"));
  const url = `file:${join(dir, "legacy.db")}`;
  const client = createClient({ url });
  try {
    const old = join(dir, "drizzle");
    await mkdir(join(old, "meta"), { recursive: true });
    const journal = JSON.parse(
      await readFile("drizzle/meta/_journal.json", "utf8"),
    );
    journal.entries = journal.entries.slice(0, 1);
    await writeFile(join(old, "meta/_journal.json"), JSON.stringify(journal));
    await copyFile(
      "drizzle/0000_green_adam_warlock.sql",
      join(old, "0000_green_adam_warlock.sql"),
    );
    await migrate(drizzle(client), { migrationsFolder: old });
    await client.execute(
      `INSERT INTO applicants (id,full_name,email,email_verified,preferred_work_setting,talent_pool_opt_in,created_at,updated_at)
       VALUES ('legacy-c1','Legacy Candidate','legacy@example.test',1,'Part-Time',1,0,0)`,
    );
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });

    const row = (
      await client.execute(
        "SELECT talent_pool_opt_in, talent_pool_consent_status, talent_pool_consent_version, talent_pool_consent_decided_at FROM applicants WHERE id='legacy-c1'",
      )
    ).rows[0];
    assert.equal(row.talent_pool_opt_in, 1);
    assert.equal(row.talent_pool_consent_status, null);
    assert.equal(row.talent_pool_consent_version, null);
    assert.equal(row.talent_pool_consent_decided_at, null);

    const resolved = resolveConsentState({
      talentPoolOptIn: true,
      talentPoolConsentStatus: null,
      talentPoolConsentVersion: null,
      talentPoolConsentDecidedAt: null,
      talentPoolWithdrawnAt: null,
    });
    assert.equal(resolved.state, "legacy_missing_version");
    assert.equal(resolved.current, false);
  } finally {
    client.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("End-to-end DB acceptance: verification, consent, withdrawal suppression, recruiter manual review, separate resume versions, eligibility privacy, stale consumer, and C2 cannot act as C1", async () => {
  const dir = await mkdtemp(join(tmpdir(), "aces-p3-db-acceptance-"));
  const dbUrl = `file:${join(dir, "p3.db")}`;
  const prevUrl = process.env.TURSO_DATABASE_URL;
  const prevResend = process.env.RESEND_API_KEY;
  process.env.TURSO_DATABASE_URL = dbUrl;
  process.env.RESEND_API_KEY = "";

  const client = createClient({ url: dbUrl });
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });

  // Dynamic import of db/schema so singleton picks up the isolated test DB URL
  // if not yet initialized; check if db() was already initialized in this process.
  // Because tests run in separate files via node --test, each test file has its own module instance.
  const { db } = await import("../lib/db");
  const {
    applicantEmailHistory,
    applications,
    applicationEmails,
    jobs,
    mockEmailOutbox,
    resumeVersions,
    specialistProfiles,
    talentPoolOutreachQueue,
    user,
  } = await import("../lib/db/schema");

  try {
    const now = new Date();
    // Seed jobs, C1, C2, and recruiter R1 with deterministic local fixture IDs.
    await db().insert(jobs).values([
      {
        id: F.jobs.JOB_EVAL,
        title: "AI Model Evaluator",
        department: "Evaluation",
        roleType: "Evaluator",
        workSetting: "Project-Basis",
        location: "Remote",
        remote: true,
        summary: "Evaluate frontier AI outputs.",
        description: "Detailed evaluation description.",
        requirements: "Strong analytical skills.",
        isActive: true,
        createdAt: now,
      },
      {
        id: F.jobs.JOB_QA,
        title: "Multimodal QA Reviewer",
        department: "Quality",
        roleType: "QA",
        workSetting: "Part-Time",
        location: "Remote",
        remote: true,
        summary: "Review multimodal datasets.",
        description: "Detailed QA description.",
        requirements: "Attention to detail.",
        isActive: true,
        createdAt: now,
      },
    ]);

    await db().insert(user).values([
      {
        id: F.applicants.C1.id,
        name: F.applicants.C1.name,
        email: F.applicants.C1.email,
        emailVerified: false,
        role: "user",
        banned: false,
        phone: F.applicants.C1.phone,
        preferredWorkSetting: "Project-Basis",
        referredBy: "Private Referral Note",
        resumeUrl: "local-fixture://resumes/c1-v1.pdf",
        resumeName: "c1-v1.pdf",
        talentPoolOptIn: false,
        interestedRoles: JSON.stringify(["AI Model Evaluator"]),
        skillsJson: JSON.stringify(["clinical-review", "rubric-grading"]),
        languagesJson: JSON.stringify(["en", "tl"]),
        timeZone: "Asia/Manila",
        availableHoursPerWeek: 25,
        availabilityConfirmedAt: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: F.applicants.C2.id,
        name: F.applicants.C2.name,
        email: F.applicants.C2.email,
        emailVerified: true,
        emailVerifiedAt: now,
        role: "user",
        banned: false,
        phone: F.applicants.C2.phone,
        preferredWorkSetting: "Part-Time",
        referredBy: "",
        resumeUrl: "local-fixture://resumes/c2-v1.pdf",
        resumeName: "c2-v1.pdf",
        talentPoolOptIn: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: F.careersStaff.R1.id,
        name: F.careersStaff.R1.name,
        email: F.careersStaff.R1.email,
        emailVerified: true,
        emailVerifiedAt: now,
        role: "recruiter",
        banned: false,
        phone: "",
        preferredWorkSetting: "Full-Time",
        referredBy: "",
        talentPoolOptIn: false,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await db().insert(specialistProfiles).values({
      id: "sp_c1",
      applicantId: F.applicants.C1.id,
      primaryDomain: "medical_clinical",
      qualityTier: "calibrated",
      credentialType: "PRC MD",
      credentialVerified: true,
      ndaSigned: false,
      shiftAvailability: "manila_overnight",
      calibrationScore: 95,
      podReady: true,
      reviewerNotes: "CONFIDENTIAL INTERNAL REVIEWER NOTE DO NOT LEAK",
      updatedAt: now,
    });

    // 1. Application without pool opt-in + private applicant email history (must stay excluded from eligibility).
    const rv1Id = "rv_c1_portal_v1";
    await db().insert(resumeVersions).values({
      id: rv1Id,
      applicantId: F.applicants.C1.id,
      resumeUrl: "local-fixture://resumes/c1-v1.pdf",
      resumeName: "c1-v1.pdf",
      source: "profile_upload",
      createdAt: now,
    });
    const app1Id = "app_c1_job_eval";
    await db().insert(applications).values({
      id: app1Id,
      applicantId: F.applicants.C1.id,
      jobId: F.jobs.JOB_EVAL,
      coverNote: "PRIVATE COVER NOTE CONTENT",
      resumeUrl: "local-fixture://resumes/c1-v1.pdf",
      resumeVersionId: rv1Id,
      resumeName: "c1-v1.pdf",
      intakeSource: "portal",
      submittedAt: now,
    });
    await db().insert(applicantEmailHistory).values({
      id: "hist_c1_1",
      applicationId: app1Id,
      status: "reviewing",
      subject: "PRIVATE INBOX SUBJECT LINE",
      payloadHash: "abc123",
      startedAt: now,
      sentAt: now,
      providerId: "mock-provider-hist",
    });

    // 2. Unverified contact fails eligibility closed.
    const eligUnverified = await getApplicantEligibility(F.applicants.C1.id);
    assert.ok(eligUnverified);
    assert.equal(eligUnverified.eligible, false);
    assert.equal(eligUnverified.eligibilityReason, "email_unverified");

    // 3. Emailed application matching unverified C1 -> flagged manual_review.
    const intakeUnverified = await createEmailedApplicationIntake(
      F.careersStaff.R1.id,
      {
        externalMessageRef: `mail:${F.externalFixtures.threads.T1}:msg-unverified`,
        senderEmail: F.applicants.C1.email,
        claimedName: F.applicants.C1.name,
        claimedPhone: "",
        jobId: F.jobs.JOB_QA,
        submittedResumeRef: "local-fixture://resumes/c1-emailed-v2.pdf",
        submittedResumeName: "c1-emailed-v2.pdf",
      },
    );
    assert.equal(intakeUnverified.ok, true);
    if (!intakeUnverified.ok) throw new Error("Expected ok");
    assert.equal(intakeUnverified.intake.status, "manual_review");
    assert.equal(
      intakeUnverified.intake.matchReason,
      "unverified_contact_requires_review",
    );

    // Resolving manual_review without explicit manualReviewConfirmed fails 409.
    const blockedResolve = await resolveEmailedApplication(
      F.careersStaff.R1.id,
      intakeUnverified.intake.id,
      { applicantId: F.applicants.C1.id, manualReviewConfirmed: false },
    );
    assert.equal(blockedResolve.ok, false);
    if (blockedResolve.ok) throw new Error("Expected failure");
    assert.equal(blockedResolve.status, 409);
    assert.equal(blockedResolve.code, "manual_review_required");

    // 4. Duplicate identity review (ambiguous match: sender email matches C1, phone matches C2).
    const ambiguousIntake = await createEmailedApplicationIntake(
      F.careersStaff.R1.id,
      {
        externalMessageRef: `mail:${F.externalFixtures.threads.T1}:msg-ambiguous`,
        senderEmail: F.applicants.C1.email,
        claimedName: "Ambiguous Sender",
        claimedPhone: F.applicants.C2.phone,
        jobId: F.jobs.JOB_QA,
        submittedResumeRef: "local-fixture://resumes/ambiguous-v1.pdf",
        submittedResumeName: "ambiguous-v1.pdf",
      },
    );
    assert.equal(ambiguousIntake.ok, true);
    if (!ambiguousIntake.ok) throw new Error("Expected ok");
    assert.equal(ambiguousIntake.intake.status, "manual_review");
    assert.equal(
      ambiguousIntake.intake.matchReason,
      "ambiguous_identity_match",
    );
    assert.equal(ambiguousIntake.intake.candidateApplicantIds.length, 2);
    assert.ok(
      ambiguousIntake.intake.candidateApplicantIds.includes(F.applicants.C1.id),
    );
    assert.ok(
      ambiguousIntake.intake.candidateApplicantIds.includes(F.applicants.C2.id),
    );

    // 5. Recruiter resolves emailed application with manualReviewConfirmed=true ->
    // creates 2nd separate application with separate resume version, preserving app 1 & profile resume.
    const resolvedApp2 = await resolveEmailedApplication(
      F.careersStaff.R1.id,
      intakeUnverified.intake.id,
      { applicantId: F.applicants.C1.id, manualReviewConfirmed: true },
    );
    assert.equal(resolvedApp2.ok, true);
    if (!resolvedApp2.ok) throw new Error("Expected resolved");
    assert.equal(resolvedApp2.grantsCreated.employeeAccount, false);
    assert.equal(resolvedApp2.grantsCreated.projectAccess, false);
    assert.equal(resolvedApp2.grantsCreated.providerEmailSent, false);

    const c1Apps = await db()
      .select()
      .from(applications)
      .where(eq(applications.applicantId, F.applicants.C1.id));
    assert.equal(c1Apps.length, 2, "Two separate applications for C1 preserved");
    const appEvalRow = c1Apps.find((a) => a.jobId === F.jobs.JOB_EVAL)!;
    const appQaRow = c1Apps.find((a) => a.jobId === F.jobs.JOB_QA)!;
    assert.notEqual(appEvalRow.id, appQaRow.id);
    assert.notEqual(appEvalRow.resumeVersionId, appQaRow.resumeVersionId);
    assert.equal(appEvalRow.resumeUrl, "local-fixture://resumes/c1-v1.pdf");
    assert.equal(appQaRow.resumeUrl, "local-fixture://resumes/c1-emailed-v2.pdf");
    assert.equal(appQaRow.intakeSource, "email_resolved");

    // Profile resume remains untouched by emailed application resolution.
    const c1AfterResolve = await db().query.user.findFirst({
      where: eq(user.id, F.applicants.C1.id),
    });
    assert.equal(c1AfterResolve?.resumeUrl, "local-fixture://resumes/c1-v1.pdf");
    assert.equal(c1AfterResolve?.role, "user");

    // 6. Unknown sender emailed intake -> prepare intake invitation pointing to existing /signup.
    const unknownIntake = await createEmailedApplicationIntake(
      F.careersStaff.R1.id,
      {
        externalMessageRef: "mail:new-candidate:msg-1",
        senderEmail: "brand.new@example.test",
        claimedName: "Brand New Applicant",
        claimedPhone: "",
        jobId: F.jobs.JOB_EVAL,
        submittedResumeRef: "local-fixture://resumes/new-v1.pdf",
        submittedResumeName: "new-v1.pdf",
      },
    );
    assert.equal(unknownIntake.ok, true);
    if (!unknownIntake.ok) throw new Error("Expected ok");
    assert.equal(unknownIntake.intake.matchReason, "no_existing_applicant");
    const inv = await prepareIntakeInvitation(
      F.careersStaff.R1.id,
      unknownIntake.intake.id,
    );
    assert.equal(inv.ok, true);
    if (!inv.ok) throw new Error("Expected invitation");
    assert.match(inv.invitation.intakeUrl, /\/signup\?source=recruiter_invite&invite=inv_/);
    assert.equal(inv.grantsCreated.providerEmailSent, false);

    // 7. Personal email verification via mock delivery + cross-applicant token rejection (C2 cannot verify C1).
    const verReq = await requestPersonalEmailVerification(F.applicants.C1.id);
    assert.equal(verReq.ok, true);
    if (!verReq.ok || verReq.alreadyVerified) throw new Error("Expected mock delivery");
    assert.equal(verReq.deliveryMode, "mock");
    const outboxRow = await db().query.mockEmailOutbox.findFirst({
      where: eq(mockEmailOutbox.id, verReq.outboxId),
    });
    assert.ok(outboxRow?.tokenPreview);

    // C2 tries to confirm C1's verification token -> rejected!
    const c2StealAttempt = await confirmPersonalEmailVerification(
      F.applicants.C2.id,
      outboxRow!.tokenPreview!,
    );
    assert.equal(c2StealAttempt.ok, false);
    const c1StillUnverified = await db().query.user.findFirst({
      where: eq(user.id, F.applicants.C1.id),
    });
    assert.equal(c1StillUnverified?.emailVerified, false);

    // C1 confirms own token -> verified!
    const c1Confirm = await confirmPersonalEmailVerification(
      F.applicants.C1.id,
      outboxRow!.tokenPreview!,
    );
    assert.equal(c1Confirm.ok, true);

    // Still ineligible without explicit versioned talent-pool consent!
    const eligBeforeConsent = await getApplicantEligibility(F.applicants.C1.id);
    assert.equal(eligBeforeConsent?.eligible, false);
    assert.equal(eligBeforeConsent?.eligibilityReason, "consent_not_granted");

    // 8. Opt-in rejects outdated privacy notice version, accepts current version.
    const badVersion = await recordTalentPoolOptIn({
      applicantId: F.applicants.C1.id,
      privacyNoticeVersion: "2020-old-v0",
      source: "consent_api",
    });
    assert.equal(badVersion.ok, false);

    const optIn = await recordTalentPoolOptIn({
      applicantId: F.applicants.C1.id,
      privacyNoticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
      source: "consent_api",
    });
    assert.equal(optIn.ok, true);

    // Eligibility is now true, and excludes private files, email, phone, cover notes, reviewer notes, inbox!
    const eligNow = await getApplicantEligibility(F.applicants.C1.id);
    assert.ok(eligNow);
    assert.equal(eligNow.eligible, true);
    assert.equal(eligNow.suppressed, false);
    assert.deepEqual(eligNow.skills, ["clinical-review", "rubric-grading"]);
    assert.deepEqual(eligNow.languages, ["en", "tl"]);
    assert.equal(eligNow.timeZone, "Asia/Manila");
    assert.equal(eligNow.availableHoursPerWeek, 25);
    assert.equal(eligNow.vetting.qualityTier, "calibrated");
    const serializedElig = JSON.stringify(eligNow);
    for (const forbidden of [
      F.applicants.C1.email,
      F.applicants.C1.phone,
      "c1-v1.pdf",
      "PRIVATE COVER NOTE",
      "CONFIDENTIAL INTERNAL REVIEWER NOTE",
      "PRIVATE INBOX SUBJECT LINE",
      "Private Referral Note",
    ]) {
      assert.ok(
        !serializedElig.includes(forbidden),
        `Eligibility payload leaked forbidden field: ${forbidden}`,
      );
    }

    // Batch lookup fails closed for unknown applicant IDs.
    const batch = await getBatchApplicantEligibility([
      F.applicants.C1.id,
      "unknown-applicant-id",
    ]);
    assert.equal(batch[0].eligible, true);
    assert.equal(batch[1].eligible, false);
    assert.equal(batch[1].eligibilityReason, "applicant_not_found");

    // 9. Withdrawal with queued pool outreach cancels outreach, emits minimal versioned event,
    // suppresses matching, and keeps job applications intact.
    await db().insert(talentPoolOutreachQueue).values([
      {
        id: "outreach_c1_1",
        applicantId: F.applicants.C1.id,
        campaignRef: "project-a-invite-wave-1",
        status: "queued",
        consentVersionAtQueue: CURRENT_PRIVACY_NOTICE_VERSION,
        queuedAt: now,
      },
      {
        id: "outreach_c1_2",
        applicantId: F.applicants.C1.id,
        campaignRef: "project-b-invite-wave-1",
        status: "queued",
        consentVersionAtQueue: CURRENT_PRIVACY_NOTICE_VERSION,
        queuedAt: now,
      },
    ]);

    const withdrawn = await withdrawTalentPoolConsent({
      applicantId: F.applicants.C1.id,
      source: "consent_api",
    });
    assert.equal(withdrawn.ok, true);
    if (!withdrawn.ok) throw new Error("Expected withdrawal");
    assert.equal(withdrawn.cancelledOutreachIds.length, 2);
    assert.equal(withdrawn.event.type, "careers.talent_pool.consent_withdrawn");
    assert.equal(withdrawn.event.schemaVersion, "1.0");
    assert.equal(withdrawn.event.source, "aces-careers");
    assert.equal(withdrawn.event.sequence, withdrawn.sequence);
    const serializedEvent = JSON.stringify(withdrawn.event);
    assert.ok(!serializedEvent.includes(F.applicants.C1.email));
    assert.ok(!serializedEvent.includes("c1-v1.pdf"));

    const outreachRows = await db()
      .select()
      .from(talentPoolOutreachQueue)
      .where(eq(talentPoolOutreachQueue.applicantId, F.applicants.C1.id));
    assert.ok(
      outreachRows.every(
        (r) => r.status === "cancelled" && r.cancelReason === "consent_withdrawn",
      ),
    );

    const eligAfterWithdraw = await getApplicantEligibility(F.applicants.C1.id);
    assert.equal(eligAfterWithdraw?.eligible, false);
    assert.equal(eligAfterWithdraw?.suppressed, true);
    assert.equal(eligAfterWithdraw?.eligibilityReason, "consent_withdrawn");
    assert.ok(eligAfterWithdraw?.consent.withdrawnAt);

    // Individual job applications still intact after withdrawal.
    const c1AppsAfterWithdraw = await db()
      .select()
      .from(applications)
      .where(eq(applications.applicantId, F.applicants.C1.id));
    assert.equal(c1AppsAfterWithdraw.length, 2);

    // 10. Workzone consumer: duplicate event ignored, stale sequence ignored,
    // sequence gap fetches current state, stale/unknown eligibility denies grants!
    let fakeNowMs = Date.now();
    let fetchCalls = 0;
    const consumer = new WorkzoneEligibilityConsumer(
      async (id) => {
        fetchCalls += 1;
        return getApplicantEligibility(id);
      },
      () => fakeNowMs,
    );

    // Unknown applicant -> fail closed!
    assert.deepEqual(consumer.evaluateNewGrantEligibility(F.applicants.C1.id), {
      allowed: false,
      reason: "eligibility_unknown",
    });

    // Seed an earlier eligible snapshot (sequence = eligNow.sequence).
    consumer.seedSnapshot(eligNow, fakeNowMs);
    assert.equal(
      consumer.evaluateNewGrantEligibility(F.applicants.C1.id, 60_000).allowed,
      true,
    );

    // Advance clock beyond maxStalenessMs -> stale eligibility denies new grant!
    fakeNowMs += 120_000;
    assert.deepEqual(
      consumer.evaluateNewGrantEligibility(F.applicants.C1.id, 60_000),
      { allowed: false, reason: "eligibility_stale" },
    );

    // Ingest sequential withdrawal event -> applied & suppressed!
    const applied = await consumer.ingestEvent(withdrawn.event);
    assert.equal(applied.action, "applied");
    assert.deepEqual(
      consumer.evaluateNewGrantEligibility(F.applicants.C1.id, 60_000),
      { allowed: false, reason: "eligibility_suppressed" },
    );

    // Duplicate event ID -> ignored!
    const dup = await consumer.ingestEvent(withdrawn.event);
    assert.equal(dup.action, "ignored_duplicate");

    // Stale older event -> ignored!
    const allEvents = await listCareersOutboxEvents({
      applicantId: F.applicants.C1.id,
    });
    const earlierEvent = allEvents.find((e) => e.sequence < withdrawn.event.sequence)!;
    const staleRes = await consumer.ingestEvent(earlierEvent);
    assert.equal(staleRes.action, "ignored_stale");

    // Gap event (sequence + 5) -> fetches authoritative current state!
    const gapRes = await consumer.ingestEvent({
      ...withdrawn.event,
      id: "evt_gap_test",
      sequence: withdrawn.event.sequence + 5,
    });
    assert.equal(gapRes.action, "resynced_after_gap");
    assert.equal(fetchCalls, 1);

    // 11. Verified Careers Signer Adapter + Local Workzone Offer Stub:
    // C1 succeeds on C1's offer; C2 cannot act as C1 on OFFER_A_C1!
    const signerSecret = "test-only-local-signer-secret-0123456789";
    const c1Assertion = createCareersSignerAssertion(
      {
        applicantId: F.applicants.C1.id,
        sessionId: "sess_c1",
        emailVerifiedAt: now,
      },
      signerSecret,
    );
    const verifiedC1 = verifyCareersSignerAssertion(
      c1Assertion.token,
      signerSecret,
    );
    assert.equal(verifiedC1.ok, true);

    const c1OfferReview = reviewWorkzoneOfferViaLocalStub({
      assertionToken: c1Assertion.token,
      offerId: F.externalFixtures.offers.OFFER_A_C1,
      secret: signerSecret,
    });
    assert.equal(c1OfferReview.ok, true);
    if (!c1OfferReview.ok) throw new Error("Expected ok");
    assert.equal(c1OfferReview.boundaryMode, "local_stub");
    assert.equal(c1OfferReview.applicantId, F.applicants.C1.id);
    assert.equal(c1OfferReview.ownership.termsOwnedBy, "aces-workzone");
    assert.equal(c1OfferReview.grantsCreated.employeeAccount, false);
    assert.equal(c1OfferReview.grantsCreated.projectMembership, false);

    // C2 tries to open C1's offer with C2's verified signer assertion -> 403!
    const c2Assertion = createCareersSignerAssertion(
      {
        applicantId: F.applicants.C2.id,
        sessionId: "sess_c2",
        emailVerifiedAt: now,
      },
      signerSecret,
    );
    const c2Impersonation = reviewWorkzoneOfferViaLocalStub({
      assertionToken: c2Assertion.token,
      offerId: F.externalFixtures.offers.OFFER_A_C1,
      secret: signerSecret,
    });
    assert.equal(c2Impersonation.ok, false);
    if (c2Impersonation.ok) throw new Error("Expected 403");
    assert.equal(c2Impersonation.status, 403);
    assert.equal(c2Impersonation.code, "signer_applicant_mismatch");

    // 12. Confirm zero live provider sends were queued/sent in application_emails.
    const liveMailRows = await db().select().from(applicationEmails);
    assert.equal(liveMailRows.length, 0);
  } finally {
    client.close();
    if (prevUrl === undefined) delete process.env.TURSO_DATABASE_URL;
    else process.env.TURSO_DATABASE_URL = prevUrl;
    if (prevResend === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevResend;
    await rm(dir, { recursive: true, force: true });
  }
});
