import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { CURRENT_PRIVACY_NOTICE_VERSION } from "../lib/consent-constants";
import { P3_SYNTHETIC_FIXTURES } from "../lib/p3-fixtures";

const F = P3_SYNTHETIC_FIXTURES;
const HAS_PROD_BUILD = existsSync(join(process.cwd(), ".next", "BUILD_ID"));

async function startServer(port: number, env: Record<string, string>) {
  const origin = `http://127.0.0.1:${port}`;
  const mode = HAS_PROD_BUILD ? "start" : "dev";
  const child = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      mode,
      "--port",
      String(port),
      "--hostname",
      "127.0.0.1",
    ],
    {
      env: {
        ...process.env,
        BETTER_AUTH_SECRET: randomBytes(48).toString("hex"),
        BETTER_AUTH_URL: origin,
        NODE_ENV: HAS_PROD_BUILD ? "production" : "development",
        RESEND_API_KEY: "",
        TURSO_AUTH_TOKEN: "",
        VERCEL: "",
        ...env,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "";
  child.stdout.on("data", (d) => (output += d));
  child.stderr.on("data", (d) => (output += d));

  let ready = false;
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error(output);
    try {
      const r = await fetch(`${origin}/api/jobs`, {
        signal: AbortSignal.timeout(2000),
      });
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!ready) {
    await stopServer(child);
    assert.ok(ready, output);
  }
  return { origin, child, mode };
}

async function stopServer(child: ReturnType<typeof spawn>) {
  if (child.exitCode !== null) return;
  const exited = new Promise<void>((resolve) => {
    child.once("exit", () => resolve());
  });
  child.kill("SIGTERM");
  await Promise.race([exited, new Promise((r) => setTimeout(r, 5000))]);
  if (child.exitCode === null) {
    child.kill("SIGKILL");
  }
}

test(
  "HTTP P3 acceptance: default-off flags, two applications, duplicate identity review, unverified contact, recruiter isolation, withdrawal suppression, Workzone eligibility, and C2 cannot act as C1",
  { timeout: 120000 },
  async () => {
    const dir = await mkdtemp(join(tmpdir(), "aces-p3-http-"));
    const url = `file:${join(dir, "p3-http.db")}`;
    const client = createClient({ url });
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    // Let application activity writes finish before this separate fixture connection updates the resume.
    await client.execute("PRAGMA busy_timeout = 5000");

    // Phase A: verify all new P3 routes are OFF by default (404 feature_disabled).
    const offServer = await startServer(3194, {
      TURSO_DATABASE_URL: url,
    });
    try {
      for (const [method, path] of [
        ["POST", "/api/profile/verify-email/request"],
        ["POST", "/api/profile/verify-email/confirm"],
        ["POST", "/api/profile/consent"],
        ["GET", "/api/recruiter/emailed-applications"],
        ["GET", `/api/v1/workzone/eligibility/${F.applicants.C1.id}`],
        ["POST", "/api/v1/workzone/eligibility/query"],
        ["GET", "/api/v1/workzone/events"],
        ["POST", "/api/v1/careers/offer-session"],
      ] as const) {
        const res = await fetch(offServer.origin + path, {
          method,
          headers: {
            "Content-Type": "application/json",
            Origin: offServer.origin,
          },
          body: method === "POST" ? "{}" : undefined,
        });
        assert.equal(res.status, 404, `${method} ${path} must be off by default`);
        const json = await res.json();
        assert.equal(json.code, "feature_disabled");
      }

      if (HAS_PROD_BUILD) {
        // Existing /signup intake supports Workzone talent-pool link without pre-checking consent.
        const intakePage = await fetch(
          `${offServer.origin}/signup?source=workzone&intent=talent-pool`,
        );
        assert.equal(intakePage.status, 200);
        const html = await intakePage.text();
        // This route embeds the full-profile tab alongside quick registration.
        assert.match(html, /Create your talent-pool profile/);
        assert.match(html, /talent-pool matching is optional/);
        assert.match(html, /Quick specialist registration/);
        assert.doesNotMatch(html, /name="(?:background|levels|variety)"/);
        assert.match(html, new RegExp(CURRENT_PRIVACY_NOTICE_VERSION));
      }
    } finally {
      await stopServer(offServer.child);
    }

    // Phase B: enable P3 flags against isolated test DB + test-only tokens.
    const serviceToken = "test-workzone-service-token-9876543210";
    const signerSecret = "test-workzone-signer-secret-9876543210";

    // Seed three active jobs (two for portal applications + one for recruiter emailed resolution).
    const nowMs = Date.now();
    const jobEmail = "99999999-9999-4999-8999-999999999903";
    for (const [id, title, dept, roleType] of [
      [F.jobs.JOB_EVAL, "AI Model Evaluator", "Evaluation", "Evaluator"],
      [F.jobs.JOB_QA, "Multimodal QA Reviewer", "Quality", "QA"],
      [jobEmail, "Domain Rubric Reviewer", "Evaluation", "Reviewer"],
    ]) {
      await client.execute({
        sql: "INSERT INTO jobs (id,title,department,role_type,work_setting,location,remote,summary,description,requirements,is_active,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        args: [
          id,
          title,
          dept,
          roleType,
          "Project-Basis",
          "Philippines",
          1,
          "Role summary.",
          "Role description.",
          "Role requirements.",
          1,
          nowMs,
        ],
      });
    }

    const onServer = await startServer(3197, {
      TURSO_DATABASE_URL: url,
      CAREERS_P3_ENABLED: "true",
      CAREERS_WORKZONE_SERVICE_TOKEN: serviceToken,
      CAREERS_WORKZONE_SIGNER_SECRET: signerSecret,
    });

    const origin = onServer.origin;
    const post = (
      path: string,
      body: unknown,
      cookie = "",
      extraHeaders: Record<string, string> = {},
    ) =>
      fetch(origin + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: origin,
          ...(cookie ? { Cookie: cookie } : {}),
          ...extraHeaders,
        },
        body: JSON.stringify(body),
      });

    const patch = (path: string, body: unknown, cookie: string) =>
      fetch(origin + path, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: origin,
          Cookie: cookie,
        },
        body: JSON.stringify(body),
      });

    try {
      async function signupUser(
        name: string,
        email: string,
        phone: string,
      ): Promise<{ id: string; cookie: string }> {
        const res = await post("/api/auth/sign-up/email", {
          name,
          email,
          phone,
          password: "test-only-secure-password-123",
          preferredWorkSetting: "Project-Basis",
          referredBy: "",
          talentPoolOptIn: false,
        });
        assert.equal(res.status, 200);
        const data = await res.json();
        const cookie = res.headers
          .getSetCookie()
          .map((c) => c.split(";")[0])
          .join("; ");
        return { id: data.user.id, cookie };
      }

      const c1 = await signupUser(
        F.applicants.C1.name,
        F.applicants.C1.email,
        F.applicants.C1.phone,
      );
      const c2 = await signupUser(
        F.applicants.C2.name,
        F.applicants.C2.email,
        F.applicants.C2.phone,
      );
      const r1 = await signupUser(
        F.careersStaff.R1.name,
        F.careersStaff.R1.email,
        "",
      );

      // Assign restricted recruiter role to R1 in local test DB (never via signup!).
      await client.execute({
        sql: "UPDATE applicants SET role='recruiter' WHERE id=?",
        args: [r1.id],
      });

      // Next sends the HTTP response before its activity and email queue writes.
      // Wait for the isolated no-mail fixture to settle before mutating it again.
      async function waitForApplicationWrites(applicationId: string) {
        for (let i = 0; i < 100; i++) {
          const result = await client.execute({
            sql: "SELECT error_code FROM application_emails WHERE application_id=?",
            args: [applicationId],
          });
          if (result.rows[0]?.error_code === "not_configured") return;
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        assert.fail("Application email queue did not settle in the no-mail fixture");
      }

      // Set C1's initial resume v1 and submit Application #1 without pool opt-in.
      await client.execute({
        sql: "UPDATE applicants SET resume_url=?, resume_name=? WHERE id=?",
        args: [
          `resumes/${c1.id}/00000000-0000-4000-8000-000000000001.pdf`,
          "c1-resume-v1.pdf",
          c1.id,
        ],
      });
      const app1Res = await post(
        "/api/applications",
        { jobId: F.jobs.JOB_EVAL, coverNote: "Applying without pool opt-in" },
        c1.cookie,
      );
      assert.equal(app1Res.status, 201);
      const app1 = await app1Res.json();
      assert.ok(app1.id);
      assert.ok(app1.resumeVersionId);
      await waitForApplicationWrites(app1.id);

      // Update C1's profile resume to v2 and submit Application #2 -> distinct resume versions!
      await client.execute({
        sql: "UPDATE applicants SET resume_url=?, resume_name=? WHERE id=?",
        args: [
          `resumes/${c1.id}/00000000-0000-4000-8000-000000000002.pdf`,
          "c1-resume-v2.pdf",
          c1.id,
        ],
      });
      const app2Res = await post(
        "/api/applications",
        { jobId: F.jobs.JOB_QA, coverNote: "Second application with resume v2" },
        c1.cookie,
      );
      assert.equal(app2Res.status, 201);
      const app2 = await app2Res.json();
      assert.notEqual(app1.id, app2.id);
      assert.notEqual(app1.resumeVersionId, app2.resumeVersionId);
      await waitForApplicationWrites(app2.id);

      // C2 cannot edit C1's profile!
      const c2EditC1 = await patch(
        "/api/profile",
        {
          applicantId: c1.id,
          name: "Hijacked Name",
          phone: "",
          preferredWorkSetting: "Part-Time",
          referredBy: "",
          talentPoolOptIn: false,
          interestedRoles: [],
        },
        c2.cookie,
      );
      assert.equal(c2EditC1.status, 403);

      // Recruiter role isolation: R1 can access /api/recruiter/*, CANNOT access /api/admin/*; C1 gets 403 on /api/recruiter/*.
      assert.equal(
        (
          await fetch(origin + "/api/recruiter/emailed-applications", {
            headers: { Cookie: c1.cookie },
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await fetch(origin + "/api/recruiter/emailed-applications", {
            headers: { Cookie: r1.cookie },
          })
        ).status,
        200,
      );
      assert.equal((await post("/api/admin/jobs", {}, r1.cookie)).status, 403);

      // Recruiter records an ambiguous emailed application (C1's email + C2's phone) -> manual_review!
      const ambigRes = await post(
        "/api/recruiter/emailed-applications",
        {
          externalMessageRef: `http:${F.externalFixtures.threads.T1}:ambig`,
          senderEmail: F.applicants.C1.email,
          claimedName: "Ambiguous HTTP Applicant",
          claimedPhone: F.applicants.C2.phone,
          jobId: jobEmail,
          submittedResumeRef: "local-fixture://resumes/c1-email-v3.pdf",
          submittedResumeName: "c1-email-v3.pdf",
        },
        r1.cookie,
      );
      assert.equal(ambigRes.status, 201);
      const ambigJson = await ambigRes.json();
      assert.equal(ambigJson.intake.status, "manual_review");
      assert.equal(ambigJson.intake.matchReason, "ambiguous_identity_match");

      // Resolving without manualReviewConfirmed -> 409; with manualReviewConfirmed -> 200 preserving separate resume version!
      const unconfirmedResolve = await post(
        `/api/recruiter/emailed-applications/${ambigJson.intake.id}/resolve`,
        { applicantId: c1.id, manualReviewConfirmed: false },
        r1.cookie,
      );
      assert.equal(unconfirmedResolve.status, 409);

      const confirmedResolve = await post(
        `/api/recruiter/emailed-applications/${ambigJson.intake.id}/resolve`,
        { applicantId: c1.id, manualReviewConfirmed: true },
        r1.cookie,
      );
      assert.equal(confirmedResolve.status, 200);
      const resolvedJson = await confirmedResolve.json();
      assert.equal(resolvedJson.grantsCreated.employeeAccount, false);
      assert.equal(resolvedJson.grantsCreated.projectAccess, false);
      assert.equal(resolvedJson.grantsCreated.providerEmailSent, false);

      // Unknown sender -> prepare intake invitation pointing to /signup without live mail send!
      const unknownRes = await post(
        "/api/recruiter/emailed-applications",
        {
          externalMessageRef: "http:unknown:msg-1",
          senderEmail: "new.emailed@example.test",
          claimedName: "New Emailed Person",
          claimedPhone: "",
          jobId: jobEmail,
          submittedResumeRef: "local-fixture://resumes/new-v1.pdf",
          submittedResumeName: "new-v1.pdf",
        },
        r1.cookie,
      );
      assert.equal(unknownRes.status, 201);
      const unknownJson = await unknownRes.json();
      const invRes = await post(
        `/api/recruiter/emailed-applications/${unknownJson.intake.id}/prepare-invitation`,
        {},
        r1.cookie,
      );
      assert.equal(invRes.status, 201);
      const invJson = await invRes.json();
      assert.match(invJson.invitation.intakeUrl, /\/signup\?source=recruiter_invite&invite=inv_/);
      assert.equal(invJson.grantsCreated.providerEmailSent, false);

      // Unverified C1 cannot open a verified Careers offer session (403 email_not_verified).
      const unverifiedSigner = await post(
        "/api/v1/careers/offer-session",
        { offerId: F.externalFixtures.offers.OFFER_A_C1 },
        c1.cookie,
      );
      assert.equal(unverifiedSigner.status, 403);
      assert.equal((await unverifiedSigner.json()).code, "email_not_verified");

      // Personal email verification via mock delivery + C2 cannot consume C1's token!
      const reqVer = await post("/api/profile/verify-email/request", {}, c1.cookie);
      assert.equal(reqVer.status, 200);
      const reqVerJson = await reqVer.json();
      assert.equal(reqVerJson.deliveryMode, "mock");
      const mockOutbox = await client.execute({
        sql: "SELECT token_preview FROM mock_email_outbox WHERE id=?",
        args: [reqVerJson.outboxId],
      });
      const token = String(mockOutbox.rows[0].token_preview);

      const c2ConfirmC1 = await post(
        "/api/profile/verify-email/confirm",
        { token },
        c2.cookie,
      );
      assert.equal(c2ConfirmC1.status, 400);

      const c1Confirm = await post(
        "/api/profile/verify-email/confirm",
        { token },
        c1.cookie,
      );
      assert.equal(c1Confirm.status, 200);
      assert.equal((await c1Confirm.json()).emailVerified, true);

      // Verify C2 as well, then confirm C2 STILL cannot open C1's offer!
      await client.execute({
        sql: "UPDATE applicants SET email_verified=1, email_verified_at=? WHERE id=?",
        args: [Date.now(), c2.id],
      });

      // C1 updates own availability & explicitly opts into current privacy notice version.
      const availPatch = await patch(
        "/api/profile",
        {
          name: F.applicants.C1.name,
          phone: F.applicants.C1.phone,
          preferredWorkSetting: "Project-Basis",
          referredBy: "",
          talentPoolOptIn: true,
          interestedRoles: ["AI Model Evaluator"],
          skills: ["clinical-review"],
          languages: ["en", "tl"],
          timeZone: "Asia/Manila",
          availableHoursPerWeek: 20,
          confirmAvailability: true,
          privacyNoticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
        },
        c1.cookie,
      );
      assert.equal(availPatch.status, 200);

      // Workzone eligibility API rejects missing token (401), email as ID (400), and succeeds with scoped token!
      assert.equal(
        (
          await fetch(origin + `/api/v1/workzone/eligibility/${c1.id}`, {
            headers: { "x-aces-service": "workzone" },
          })
        ).status,
        401,
      );
      assert.equal(
        (
          await fetch(
            origin + `/api/v1/workzone/eligibility/${encodeURIComponent(F.applicants.C1.email)}`,
            {
              headers: {
                "x-aces-service": "workzone",
                Authorization: `Bearer ${serviceToken}`,
              },
            },
          )
        ).status,
        400,
      );

      const eligRes = await fetch(
        origin + `/api/v1/workzone/eligibility/${c1.id}`,
        {
          headers: {
            "x-aces-service": "workzone",
            "x-aces-actor-id": F.externalFixtures.staff.S1.id,
            Authorization: `Bearer ${serviceToken}`,
          },
        },
      );
      assert.equal(eligRes.status, 200);
      const eligJson = await eligRes.json();
      assert.equal(eligJson.eligible, true);
      assert.equal(eligJson.timeZone, "Asia/Manila");
      assert.equal(eligJson.availableHoursPerWeek, 20);
      assert.ok(!JSON.stringify(eligJson).includes(F.applicants.C1.email));
      assert.ok(!JSON.stringify(eligJson).includes("c1-resume-v2.pdf"));

      // Queue talent pool outreach for C1, then withdraw via POST /api/profile/consent.
      await client.execute({
        sql: "INSERT INTO talent_pool_outreach_queue (id,applicant_id,campaign_ref,status,consent_version_at_queue,queued_at) VALUES (?,?,?,?,?,?)",
        args: [
          "oq_http_1",
          c1.id,
          "project-a-outreach",
          "queued",
          CURRENT_PRIVACY_NOTICE_VERSION,
          Date.now(),
        ],
      });
      const withdrawRes = await post(
        "/api/profile/consent",
        { decision: "withdrawn" },
        c1.cookie,
      );
      assert.equal(withdrawRes.status, 200);
      const withdrawJson = await withdrawRes.json();
      assert.equal(withdrawJson.cancelledOutreachIds.length, 1);
      assert.equal(
        withdrawJson.event.type,
        "careers.talent_pool.consent_withdrawn",
      );

      // Events endpoint returns the minimal versioned withdrawal event!
      const eventsRes = await fetch(
        origin + `/api/v1/workzone/events?applicantId=${encodeURIComponent(c1.id)}`,
        {
          headers: {
            "x-aces-service": "workzone",
            Authorization: `Bearer ${serviceToken}`,
          },
        },
      );
      assert.equal(eventsRes.status, 200);
      const eventsJson = await eventsRes.json();
      assert.ok(
        eventsJson.events.some(
          (e: { type: string }) =>
            e.type === "careers.talent_pool.consent_withdrawn",
        ),
      );

      // Forged client applicantId on offer-session rejected (400 strict schema)!
      const forgedSigner = await post(
        "/api/v1/careers/offer-session",
        {
          offerId: F.externalFixtures.offers.OFFER_A_C1,
          applicantId: c1.id,
        },
        c2.cookie,
      );
      assert.equal(forgedSigner.status, 400);

      // C2 attempting to open C1's offer fails closed with 403 signer_applicant_mismatch!
      const c2OfferRes = await post(
        "/api/v1/careers/offer-session",
        { offerId: F.externalFixtures.offers.OFFER_A_C1 },
        c2.cookie,
      );
      assert.equal(c2OfferRes.status, 403);
      assert.equal((await c2OfferRes.json()).code, "signer_applicant_mismatch");

      // Confirm zero live Resend sends occurred (application_emails sent_at IS NOT NULL count == 0).
      const sentCount = await client.execute(
        "SELECT COUNT(*) AS n FROM application_emails WHERE sent_at IS NOT NULL",
      );
      assert.equal(sentCount.rows[0].n, 0);
    } finally {
      await stopServer(onServer.child);
      client.close();
      await rm(dir, { recursive: true, force: true });
    }
  },
);
