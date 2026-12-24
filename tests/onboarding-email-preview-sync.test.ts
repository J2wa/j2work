import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { NextRequest } from "next/server";
import { db, resetDbForTest } from "../lib/db";
import {
  applications,
  careersOutboxEvents,
  emailVerificationTokens,
  jobs,
  mockEmailOutbox,
  recruiterAuditLog,
  session as sessionTable,
  user,
} from "../lib/db/schema";
import { CURRENT_PRIVACY_NOTICE_VERSION } from "../lib/consent-constants";
import {
  DEFAULT_ACES_LOGO_URL,
  DEFAULT_RECRUITMENT_REPLY_TO,
  renderOnboardingEmail,
  sanitizeAdminWelcomeNote,
} from "../lib/onboarding-email-templates";
import { POST as postInvitationRelay } from "../app/api/v1/workzone/recruitment/invitation/route";
import { POST as postEventRoute } from "../app/api/v1/workzone/recruitment/events/route";
import { POST as postAdminOnboardRoute } from "../app/api/admin/recruitment/onboard/route";
import { auth } from "../lib/auth";

const SERVICE_TOKEN = "test-workzone-service-token-1234567890";
const RELAY_SECRET = randomBytes(48).toString("hex");

async function withTempDb(fn: () => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), "j2work-email-sync-"));
  const saved = { ...process.env };
  process.env.TURSO_DATABASE_URL = `file:${join(dir, "careers.db")}`;
  process.env.CAREERS_UNIFIED_RECRUITMENT_ENABLED = "true";
  process.env.CAREERS_WORKZONE_SERVICE_TOKEN = SERVICE_TOKEN;
  process.env.WORKZONE_ONBOARDING_RELAY_SECRET = RELAY_SECRET;
  process.env.BETTER_AUTH_SECRET = "test-secret-key-at-least-32-chars-long";
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
  resetDbForTest();
  try {
    await migrate(db(), { migrationsFolder: "./drizzle" });
    await fn();
  } finally {
    resetDbForTest();
    for (const k of Object.keys(process.env)) {
      if (!(k in saved)) delete process.env[k];
    }
    Object.assign(process.env, saved);
    await rm(dir, { recursive: true, force: true });
  }
}

test("branded responsive onboarding email templates cover all 3 types with HTML escaping and confidentiality guardrails", () => {
  const maliciousNote = 'Welcome aboard!\r\n<script>alert(1)</script> & <b>hi</b>\u0007';
  const sanitized = sanitizeAdminWelcomeNote(maliciousNote);
  assert.ok(sanitized && !sanitized.includes("\u0007") && !sanitized.includes("\r"));

  // 1. New applicant invitation
  const invite = renderOnboardingEmail({
    templateType: "new_applicant_invitation",
    recipientName: "Maria Santos",
    recipientEmail: "maria@example.test",
    targetProjectName: "Audio Evaluation Phase 2",
    targetProjectRole: "Contributor",
    actionUrl: "https://workplace.acesintelligence.xyz/onboard#" + "a".repeat(64),
    adminNote: maliciousNote,
    senderEmail: "ACES Recruitment <recruitment@acesintelligence.xyz>",
    replyToEmail: DEFAULT_RECRUITMENT_REPLY_TO,
  });
  assert.equal(invite.subject, "Complete your ACES Workzone onboarding");
  assert.equal(invite.ctaLabel, "Complete Onboarding");
  assert.equal(invite.replyTo, DEFAULT_RECRUITMENT_REPLY_TO);
  assert.match(invite.html, /#0B1730/);
  assert.match(invite.html, /#0A3594/);
  assert.match(invite.html, new RegExp(DEFAULT_ACES_LOGO_URL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(invite.html, /@media only screen and \(max-width: 600px\)/);
  assert.match(invite.html, /Hi Maria,/);
  assert.match(invite.html, /Audio Evaluation Phase 2/);
  assert.match(invite.html, /Contributor/);
  assert.match(invite.html, /48 hours/);
  assert.match(invite.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.ok(!invite.html.includes("<script>"));
  assert.match(invite.text, /1\. Verify your email address/);
  assert.match(invite.text, /2\. Set up your Workzone account/);
  assert.match(invite.text, /3\. Review and sign required agreements/);
  assert.match(invite.text, /4\. Project activation/);
  assert.match(invite.text, /careers@acesintelligence\.xyz/);
  assert.ok(!/rate_cents|pay_basis|hourly_target/i.test(invite.html + invite.text));

  // 2. Existing employee assignment confirmation
  const confirmed = renderOnboardingEmail({
    templateType: "existing_employee_assignment",
    recipientName: "Leo Reyes",
    recipientEmail: "leo@example.test",
    targetProjectName: "Data Quality Core",
    targetProjectRole: "Lead",
    actionUrl: "https://workplace.acesintelligence.xyz",
  });
  assert.equal(confirmed.subject, "ACES Workzone | Project Assignment Confirmation");
  assert.equal(confirmed.ctaLabel, "Sign In to ACES Workzone");
  assert.match(confirmed.html, /Project Assignment Confirmed/);
  assert.match(confirmed.html, /Existing account preserved/);
  assert.match(confirmed.html, /Data Quality Core/);
  assert.match(confirmed.text, /No duplicate account was created/);

  // 3. Existing employee agreement required notice
  const agreement = renderOnboardingEmail({
    templateType: "existing_employee_agreement_required",
    recipientName: "Nina Cruz",
    recipientEmail: "nina@example.test",
    targetProjectName: "Benchmark Review",
    targetProjectRole: "QA",
    actionUrl: "https://workplace.acesintelligence.xyz",
    missingAgreementSummary: "Project-specific agreement for Benchmark Review",
  });
  assert.equal(
    agreement.subject,
    "ACES Workzone | Action Required: Complete Project Agreement",
  );
  assert.match(agreement.html, /not active yet/i);
  assert.match(agreement.html, /Project-specific agreement for Benchmark Review/);
  assert.ok(!/Project Assignment Confirmed/i.test(agreement.html + agreement.text));
  assert.match(agreement.text, /does not grant active access/i);

  // Preview mode shows read-only banner and placeholder link without token
  const preview = renderOnboardingEmail({
    templateType: "new_applicant_invitation",
    recipientName: "Preview User",
    recipientEmail: "preview@example.test",
    actionUrl: "#preview-secure-onboarding-link",
    isPreview: true,
  });
  assert.match(preview.html, /READ-ONLY PREVIEW/);
  assert.ok(!/[a-f0-9]{64}/.test(preview.html));
});

test("Careers invitation relay delivers branded HTML + plain text for all 3 templates and rejects invalid/unauthorized requests", async (t) => {
  await withTempDb(async () => {
    const now = new Date();
    process.env.VERCEL_ENV = "production";
    process.env.WORKZONE_ORIGIN = "https://workplace.acesintelligence.xyz";
    process.env.RESEND_API_KEY = "test-only";
    process.env.RESEND_FROM_EMAIL = "sender@acesintelligence.xyz";
    process.env.CAREERS_ONBOARDING_MAIL_MODE = "live";
    process.env.CAREERS_ADMIN_EMAIL = "careers@acesintelligence.xyz";

    await db().insert(jobs).values({
      id: "job-1",
      title: "AI Reviewer",
      department: "Operations",
      roleType: "Reviewer",
      workSetting: "Project-Basis",
      location: "Remote",
      remote: true,
      summary: "Review tasks",
      description: "Full description",
      requirements: "Detail",
      isActive: true,
    });
    await db().insert(user).values([
      {
        id: "cand-new",
        name: "Ana Verified",
        email: "ana@example.test",
        emailVerified: false,
        role: "user",
        preferredWorkSetting: "Project-Basis",
        talentPoolOptIn: true,
        talentPoolConsentStatus: "opted_in",
        talentPoolConsentVersion: CURRENT_PRIVACY_NOTICE_VERSION,
        talentPoolConsentDecidedAt: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "cand-banned",
        name: "Banned User",
        email: "banned@example.test",
        emailVerified: true,
        banned: true,
        role: "user",
        preferredWorkSetting: "Project-Basis",
        talentPoolOptIn: true,
        talentPoolConsentStatus: "opted_in",
        talentPoolConsentVersion: CURRENT_PRIVACY_NOTICE_VERSION,
        talentPoolConsentDecidedAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    await db().insert(applications).values([
      {
        id: "app-new",
        applicantId: "cand-new",
        jobId: "job-1",
        status: "shortlisted",
        resumeUrl: "https://example.test/r.pdf",
        submittedAt: now,
      },
      {
        id: "app-banned",
        applicantId: "cand-banned",
        jobId: "job-1",
        status: "shortlisted",
        resumeUrl: "https://example.test/b.pdf",
        submittedAt: now,
      },
    ]);

    const sentPayloads: Array<Record<string, unknown>> = [];
    t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
      sentPayloads.push(JSON.parse(String(init.body)));
      return Response.json({ id: randomUUID() });
    });

    const invoke = (payload: Record<string, unknown>, validProof = true, token = SERVICE_TOKEN) => {
      const body = JSON.stringify(payload);
      return postInvitationRelay(
        new NextRequest("https://careers.acesintelligence.xyz/api/v1/workzone/recruitment/invitation", {
          method: "POST",
          body,
          headers: {
            "x-aces-service": "workzone",
            Authorization: `Bearer ${token}`,
            "x-aces-mail-proof": validProof
              ? createHmac("sha256", RELAY_SECRET).update("request/v1:" + body).digest("hex")
              : "0".repeat(64),
          },
        }),
      );
    };

    const base = {
      mailId: randomUUID(),
      nonce: randomBytes(32).toString("hex"),
      applicantId: "cand-new",
      applicationId: "app-new",
      email: "ana@example.test",
      issuedAt: Date.now(),
      pilot: false,
      targetProjectName: "Atlas Eval",
      targetProjectRole: "Contributor",
      adminNote: "Excited to welcome you!",
    };

    // Unauthorized / bad HMAC / banned / email mismatch / recipient override
    assert.equal((await invoke(base, true, "wrong-token")).status, 401);
    assert.equal((await invoke(base, false)).status, 403);
    assert.equal((await invoke({ ...base, applicantId: "cand-banned", applicationId: "app-banned", email: "banned@example.test" })).status, 409);
    assert.equal((await invoke({ ...base, email: "spoof@example.test" })).status, 409);
    assert.equal((await invoke({ ...base, cc: "evil@example.test" })).status, 400);
    assert.equal(sentPayloads.length, 0);

    // 1. New applicant invitation via relay derives #64-hex token and sends branded HTML + text + reply_to
    const r1 = await invoke({ ...base, templateType: "new_applicant_invitation", recipientName: "Spoofed Name" });
    assert.equal(r1.status, 200);
    const p1 = sentPayloads[0];
    assert.equal(p1.subject, "Complete your ACES Workzone onboarding");
    assert.equal(p1.reply_to, "careers@acesintelligence.xyz");
    assert.match(String(p1.html), /Hi Ana,/); // uses authoritative DB name, ignores Spoofed Name!
    assert.ok(!String(p1.html).includes("Spoofed"));
    assert.match(String(p1.html), /Excited to welcome you!/);
    assert.match(String(p1.text), /https:\/\/workplace\.acesintelligence\.xyz\/onboard#[a-f0-9]{64}/);
    assert.match(String(p1.html), /https:\/\/workplace\.acesintelligence\.xyz\/onboard#[a-f0-9]{64}/);

    // 2. Existing employee assignment confirmation — NO onboarding token generated!
    const r2 = await invoke({
      ...base,
      mailId: randomUUID(),
      nonce: randomBytes(32).toString("hex"),
      templateType: "existing_employee_assignment",
      targetProjectRole: "Lead",
    });
    assert.equal(r2.status, 200);
    const p2 = sentPayloads[1];
    assert.equal(p2.subject, "ACES Workzone | Project Assignment Confirmation");
    assert.ok(!String(p2.html).includes("/onboard#"));
    assert.ok(!String(p2.text).includes("/onboard#"));

    // 3. Existing employee agreement required — clearly not active yet, NO onboarding token!
    const r3 = await invoke({
      ...base,
      mailId: randomUUID(),
      nonce: randomBytes(32).toString("hex"),
      templateType: "existing_employee_agreement_required",
      missingAgreementSummary: "Independent Contractor Agreement",
    });
    assert.equal(r3.status, 200);
    const p3 = sentPayloads[2];
    assert.equal(p3.subject, "ACES Workzone | Action Required: Complete Project Agreement");
    assert.match(String(p3.html), /Independent Contractor Agreement/);
    assert.ok(!String(p3.html).includes("/onboard#"));
  });
});

test("unified verification sync enforces matching identity/email, cancels duplicate tokens, rejects mismatches, and never verifies on shortlist alone", async () => {
  await withTempDb(async () => {
    const now = new Date();
    const origVerifiedAt = new Date("2026-01-15T10:00:00.000Z");
    await db().insert(jobs).values({
      id: "job-v",
      title: "Annotator",
      department: "Ops",
      roleType: "Annotator",
      workSetting: "Project-Basis",
      location: "Remote",
      remote: true,
      summary: "Annotate",
      description: "Desc",
      requirements: "Req",
      isActive: true,
    });
    await db().insert(user).values([
      {
        id: "u-unverified",
        name: "Sam Applicant",
        email: "sam@example.test",
        emailVerified: false,
        role: "user",
        preferredWorkSetting: "Project-Basis",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "u-verified",
        name: "Already Verified",
        email: "already@example.test",
        emailVerified: true,
        emailVerifiedAt: origVerifiedAt,
        role: "user",
        preferredWorkSetting: "Project-Basis",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "u-ambig",
        name: "Ambiguous Person",
        email: "ambig@example.test",
        emailVerified: false,
        role: "user",
        preferredWorkSetting: "Project-Basis",
        createdAt: now,
        updatedAt: now,
      },
    ]);
    await db().insert(applications).values({
      id: "app-sam",
      applicantId: "u-unverified",
      jobId: "job-v",
      status: "shortlisted",
      resumeUrl: "https://example.test/sam.pdf",
      submittedAt: now,
    });
    // Mark u-ambig as ambiguous in p5_profiles
    await db().$client.execute({
      sql: "INSERT INTO p5_profiles(applicant, ref, ambiguous, hours, seq) VALUES(?, ?, 1, 20, 1)",
      args: ["u-ambig", "ref-ambig"],
    });
    // Seed an obsolete Careers verification token & queued mock email
    await db().insert(emailVerificationTokens).values({
      id: "tok-old",
      applicantId: "u-unverified",
      email: "sam@example.test",
      tokenHash: "hash-old",
      expiresAt: new Date(Date.now() + 3600_000),
      createdAt: now,
    });
    await db().insert(mockEmailOutbox).values({
      id: "mock-old",
      kind: "email_verification",
      applicantId: "u-unverified",
      recipientEmail: "sam@example.test",
      subject: "Verify email",
      verificationUrl: "http://localhost:3000/verify?token=old",
      tokenPreview: "old",
      status: "queued",
      createdAt: now,
    });

    const postEvent = (payload: Record<string, unknown>) =>
      postEventRoute(
        new NextRequest("http://localhost:3000/api/v1/workzone/recruitment/events", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-aces-service": "workzone",
            Authorization: `Bearer ${SERVICE_TOKEN}`,
          },
          body: JSON.stringify(payload),
        }),
      );

    // 1. Shortlisting or hired alone never verifies email
    const [samBefore] = await db().select().from(user).where(eq(user.id, "u-unverified"));
    assert.equal(samBefore.emailVerified, false);

    // 2. Reject missing link proof (409)
    const missingProof = await postEvent({
      schemaVersion: "1.0",
      id: "evt_no_proof",
      source: "aces-workzone",
      type: "workzone.onboarding.email_verified",
      recordIds: { applicantId: "u-unverified", onboardingId: "ob-sam", applicationId: "app-sam" },
      sequence: 2,
      occurredAt: new Date().toISOString(),
      payload: {
        onboardingState: "email_verified",
        emailVerifiedViaLink: false,
        verifiedEmail: "sam@example.test",
      },
    });
    assert.equal(missingProof.status, 409);
    assert.equal((await missingProof.json()).code, "missing_link_proof");

    // 3. Reject email mismatch (409) — must NOT write inbox event or flip email_verified!
    const mismatch = await postEvent({
      schemaVersion: "1.0",
      id: "evt_mismatch",
      source: "aces-workzone",
      type: "workzone.onboarding.email_verified",
      recordIds: { applicantId: "u-unverified", onboardingId: "ob-sam", applicationId: "app-sam" },
      sequence: 2,
      occurredAt: new Date().toISOString(),
      payload: {
        onboardingState: "email_verified",
        emailVerifiedViaLink: true,
        verifiedEmail: "wrong@example.test",
      },
    });
    assert.equal(mismatch.status, 409);
    assert.equal((await mismatch.json()).code, "identity_email_mismatch");

    // 4. Reject ambiguous identity (409)
    const ambig = await postEvent({
      schemaVersion: "1.0",
      id: "evt_ambig",
      source: "aces-workzone",
      type: "workzone.onboarding.email_verified",
      recordIds: { applicantId: "u-ambig", onboardingId: "ob-ambig" },
      sequence: 2,
      occurredAt: new Date().toISOString(),
      payload: {
        onboardingState: "email_verified",
        emailVerifiedViaLink: true,
        verifiedEmail: "ambig@example.test",
      },
    });
    assert.equal(ambig.status, 409);
    assert.equal((await ambig.json()).code, "ambiguous_identity");

    // Confirm u-unverified is still unverified after rejected events
    const [samStill] = await db().select().from(user).where(eq(user.id, "u-unverified"));
    assert.equal(samStill.emailVerified, false);

    // 5. Valid link verification with mixed-case email synchronizes atomically & cancels duplicate tokens!
    const okRes = await postEvent({
      schemaVersion: "1.0",
      id: "evt_sam_verified",
      source: "aces-workzone",
      type: "workzone.onboarding.email_verified",
      recordIds: { applicantId: "u-unverified", onboardingId: "ob-sam", applicationId: "app-sam" },
      sequence: 2,
      occurredAt: new Date().toISOString(),
      payload: {
        onboardingState: "email_verified",
        emailVerifiedViaLink: true,
        verifiedEmail: "  SAM@Example.Test ",
      },
    });
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.emailVerifiedSynced, true);

    const [samAfter] = await db().select().from(user).where(eq(user.id, "u-unverified"));
    assert.equal(samAfter.emailVerified, true);
    const [tokAfter] = await db()
      .select()
      .from(emailVerificationTokens)
      .where(eq(emailVerificationTokens.id, "tok-old"));
    assert.ok(tokAfter.consumedAt !== null);
    const [mockAfter] = await db()
      .select()
      .from(mockEmailOutbox)
      .where(eq(mockEmailOutbox.id, "mock-old"));
    assert.equal(mockAfter.status, "cancelled");
    const outbox = await db()
      .select()
      .from(careersOutboxEvents)
      .where(eq(careersOutboxEvents.applicantId, "u-unverified"));
    assert.equal(outbox.length, 1);

    // 6. Already-verified applicant preserves original emailVerifiedAt timestamp
    const alreadyRes = await postEvent({
      schemaVersion: "1.0",
      id: "evt_already_verified",
      source: "aces-workzone",
      type: "workzone.onboarding.email_verified",
      recordIds: { applicantId: "u-verified", onboardingId: "ob-ver" },
      sequence: 2,
      occurredAt: new Date().toISOString(),
      payload: {
        onboardingState: "email_verified",
        emailVerifiedViaLink: true,
        verifiedEmail: "already@example.test",
      },
    });
    assert.equal(alreadyRes.status, 200);
    const alreadyBody = await alreadyRes.json();
    assert.equal(alreadyBody.emailVerifiedSynced, false);
    assert.equal(alreadyBody.alreadyVerified, true);
    const [verAfter] = await db().select().from(user).where(eq(user.id, "u-verified"));
    assert.equal(verAfter.emailVerifiedAt?.getTime(), origVerifiedAt.getTime());
  });
});

test("Careers admin onboard proxy enforces Admin/Super Admin RBAC, rejects recipient/link overrides, enriches sender, and audits decisions", async (t) => {
  await withTempDb(async () => {
    process.env.WORKZONE_ORIGIN = "https://workplace.acesintelligence.xyz";
    process.env.WORKZONE_CAREERS_SERVICE_TOKEN = SERVICE_TOKEN;
    process.env.RESEND_API_KEY = "test-only";
    process.env.RESEND_FROM_EMAIL = "verified-sender@acesintelligence.xyz";
    process.env.CAREERS_ADMIN_EMAIL = "careers@acesintelligence.xyz";

    const createSessionCookie = async (role: "user" | "admin" | "super_admin", id: string) => {
      const email = `${id}@example.test`;
      await auth().api.signUpEmail({
        body: {
          name: id,
          email,
          password: "StrongPassword!12345",
          preferredWorkSetting: "Project-Basis",
        },
      });
      const [created] = await db().select().from(user).where(eq(user.email, email));
      await db().update(user).set({ role, emailVerified: true }).where(eq(user.id, created.id));
      const signIn = await auth().api.signInEmail({
        body: { email, password: "StrongPassword!12345" },
        asResponse: true,
      });
      const cookie = signIn.headers.get("set-cookie")?.split(";")[0] ?? "";
      assert.ok(cookie);
      return { cookie, userId: created.id };
    };

    const regular = await createSessionCookie("user", "reg-user");
    const superAdmin = await createSessionCookie("super_admin", "super-1");

    const fetchMock = t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
      const sent = JSON.parse(String(init.body));
      assert.equal(sent.adminNote, "Welcome!");
      return Response.json({
        previewHash: "a".repeat(64),
        canIssueInvitation: true,
        deliveryChannel: "careers_relay",
        eligibleCount: 1,
        blockedCount: 0,
        items: [
          {
            applicantId: "cand-1",
            eligible: true,
            emailPreview: {
              templateType: "new_applicant_invitation",
              sender: "placeholder@example.test",
              replyTo: "placeholder@example.test",
            },
          },
        ],
      });
    });

    const callProxy = (cookie: string, body: object) =>
      postAdminOnboardRoute(
        new NextRequest("http://localhost:3000/api/admin/recruitment/onboard", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            origin: "http://localhost:3000",
            cookie,
          },
          body: JSON.stringify(body),
        }),
      );

    // Non-admin blocked
    assert.equal(
      (await callProxy(regular.cookie, { action: "preview", applicantIds: ["cand-1"] })).status,
      403,
    );

    // Recipient/link overrides rejected by strict Zod schema
    assert.equal(
      (
        await callProxy(superAdmin.cookie, {
          action: "preview",
          applicantIds: ["cand-1"],
          recipientOverride: "attacker@example.test",
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await callProxy(superAdmin.cookie, {
          action: "preview",
          applicantIds: ["cand-1"],
          linkOverride: "https://evil.example",
        })
      ).status,
      400,
    );

    // Super Admin preview succeeds, forwards adminNote, enriches sender/replyTo, and audits
    const res = await callProxy(superAdmin.cookie, {
      action: "preview",
      applicantIds: ["cand-1"],
      adminNote: "Welcome!",
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(
      data.items[0].emailPreview.sender,
      "verified-sender@acesintelligence.xyz",
    );
    assert.equal(data.items[0].emailPreview.replyTo, "careers@acesintelligence.xyz");
    assert.equal(fetchMock.mock.callCount(), 1);

    const audits = await db().select().from(recruiterAuditLog);
    assert.ok(audits.some((a) => a.action === "workzone_onboarding_preview"));
    const sessions = await db().select().from(sessionTable);
    assert.ok(sessions.length >= 2);
  });
});
