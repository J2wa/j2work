import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { eq } from "drizzle-orm";
import { isHosted, parsePeerOrigin } from "../lib/service-origins";
import { pilot } from "../lib/p5-local";
import { isMockMailDeliveryOnly } from "../lib/p3-flags";

function saveEnv(keys: string[]) {
  const prev = new Map<string, string | undefined>();
  for (const k of keys) prev.set(k, process.env[k]);
  return () => {
    for (const [k, v] of prev.entries()) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };
}

test("parsePeerOrigin enforces HTTPS allowlist in hosted mode and permits loopback only locally", () => {
  const restore = saveEnv(["VERCEL", "VERCEL_ENV", "ACES_ALLOWED_PEER_ORIGINS"]);
  try {
    delete process.env.VERCEL;
    delete process.env.VERCEL_ENV;
    delete process.env.ACES_ALLOWED_PEER_ORIGINS;
    assert.equal(isHosted(), false);
    assert.equal(parsePeerOrigin("http://127.0.0.1:4100"), "http://127.0.0.1:4100");
    assert.equal(parsePeerOrigin("http://localhost:4100"), null);
    assert.equal(parsePeerOrigin("https://workplace.acesintelligence.xyz"), "https://workplace.acesintelligence.xyz");

    process.env.VERCEL = "1";
    process.env.VERCEL_ENV = "production";
    assert.equal(isHosted(), true);
    assert.equal(parsePeerOrigin("http://127.0.0.1:4100"), null);
    assert.equal(parsePeerOrigin("http://workplace.acesintelligence.xyz"), null);
    assert.equal(parsePeerOrigin("https://evil.example.com"), null);
    assert.equal(parsePeerOrigin("https://workplace.acesintelligence.xyz/api"), null);
    assert.equal(parsePeerOrigin("https://workplace.acesintelligence.xyz?a=1"), null);
    assert.equal(parsePeerOrigin("https://user:pass@workplace.acesintelligence.xyz"), null);
    assert.equal(parsePeerOrigin("https://workplace.acesintelligence.xyz"), "https://workplace.acesintelligence.xyz");
    assert.equal(parsePeerOrigin("https://aces-intelligence-workhub.vercel.app"), "https://aces-intelligence-workhub.vercel.app");

    process.env.ACES_ALLOWED_PEER_ORIGINS = "https://custom.example.org,http://insecure.example.org";
    assert.equal(parsePeerOrigin("https://custom.example.org"), "https://custom.example.org");
    assert.equal(parsePeerOrigin("http://insecure.example.org"), null);
  } finally {
    restore();
  }
});

test("isMockMailDeliveryOnly defaults to mock and flips only on explicit live mode", () => {
  const restore = saveEnv(["CAREERS_MAIL_DELIVERY_MODE"]);
  try {
    delete process.env.CAREERS_MAIL_DELIVERY_MODE;
    assert.equal(isMockMailDeliveryOnly(), true);
    process.env.CAREERS_MAIL_DELIVERY_MODE = "mock";
    assert.equal(isMockMailDeliveryOnly(), true);
    process.env.CAREERS_MAIL_DELIVERY_MODE = "true";
    assert.equal(isMockMailDeliveryOnly(), true);
    process.env.CAREERS_MAIL_DELIVERY_MODE = "LIVE";
    assert.equal(isMockMailDeliveryOnly(), false);
  } finally {
    restore();
  }
});

test("pilot() stays off by default, blocks Vercel preview, and allows gated production", () => {
  const restore = saveEnv(["VERCEL", "VERCEL_ENV", "P5_LOCAL", "P5_WORKFORCE_ENABLED", "TURSO_DATABASE_URL"]);
  try {
    delete process.env.VERCEL;
    delete process.env.VERCEL_ENV;
    delete process.env.P5_LOCAL;
    delete process.env.P5_WORKFORCE_ENABLED;
    process.env.TURSO_DATABASE_URL = "file:/tmp/test.careers.db";
    assert.equal(pilot(), false);
    process.env.P5_LOCAL = "1";
    assert.equal(pilot(), true);

    process.env.VERCEL = "1";
    process.env.VERCEL_ENV = "preview";
    process.env.P5_WORKFORCE_ENABLED = "1";
    process.env.TURSO_DATABASE_URL = "libsql://example.turso.io";
    assert.equal(pilot(), false);

    process.env.VERCEL_ENV = "production";
    assert.equal(pilot(), true);

    delete process.env.P5_WORKFORCE_ENABLED;
    assert.equal(pilot(), false);
  } finally {
    restore();
  }
});

test("migration 0009 applies cleanly and is idempotent with tests/fixtures/p5-careers.sql", async () => {
  const dir = await mkdtemp(join(tmpdir(), "aces-p5-mig-"));
  const url = `file:${join(dir, "test.careers.db")}`;
  const client = createClient({ url });
  try {
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    const fixtureSql = await readFile("tests/fixtures/p5-careers.sql", "utf8");
    await client.executeMultiple(fixtureSql);

    const tables = await client.execute(
      "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'p5_%' ORDER BY name",
    );
    assert.deepEqual(
      tables.rows.map((r) => r.name),
      ["p5_events", "p5_exits", "p5_nonces", "p5_outreach", "p5_profiles", "p5_recruiters"],
    );
  } finally {
    client.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("live delivery mode for email verification and intake invites sends outside tx and omits raw token from outbox", async () => {
  const restore = saveEnv([
    "TURSO_DATABASE_URL",
    "TURSO_AUTH_TOKEN",
    "CAREERS_MAIL_DELIVERY_MODE",
    "RESEND_API_KEY",
    "RESEND_FROM_EMAIL",
    "CAREERS_SITE_URL",
  ]);
  const dir = await mkdtemp(join(tmpdir(), "aces-p3-live-"));
  const url = `file:${join(dir, "test.careers.db")}`;
  const client = createClient({ url });
  try {
    process.env.TURSO_DATABASE_URL = url;
    delete process.env.TURSO_AUTH_TOKEN;
    process.env.CAREERS_SITE_URL = "https://careers.acesintelligence.xyz";
    process.env.CAREERS_MAIL_DELIVERY_MODE = "live";
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;

    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });

    const { db, resetDbForTest } = await import("../lib/db");
    const schema = await import("../lib/db/schema");
    resetDbForTest?.();
    await db().insert(schema.user).values([
      {
        id: "cand_live_1",
        name: "Live Test Applicant",
        email: "live-applicant@example.test",
        emailVerified: false,
        preferredWorkSetting: "Part-Time",
        resumeUrl: "resume-1",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: "recruiter_1",
        name: "Test Recruiter",
        email: "recruiter-test@example.test",
        emailVerified: true,
        role: "admin",
        preferredWorkSetting: "Part-Time",
        resumeUrl: "resume-rec",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    await db().insert(schema.jobs).values({
      id: "job_live_1",
      title: "QA Reviewer",
      department: "QA",
      roleType: "QA",
      workSetting: "Part-Time",
      location: "PH",
      summary: "Summary",
      description: "Description",
      requirements: "Requirements",
      createdAt: new Date(),
    });

    const { requestPersonalEmailVerification } = await import("../lib/email-verification");
    const { createEmailedApplicationIntake, prepareIntakeInvitation } = await import(
      "../lib/recruiter-resolution"
    );

    // Fails closed with 503 when Resend env vars are missing.
    const missingCfg = await requestPersonalEmailVerification("cand_live_1");
    assert.equal(missingCfg.ok, false);
    assert.equal(missingCfg.status, 503);

    process.env.RESEND_API_KEY = "re_test_synthetic_key_only";
    process.env.RESEND_FROM_EMAIL = "noreply@acesintelligence.xyz";

    const sentMessages: Array<{ key: string; to: string; text: string }> = [];
    const okRes = await requestPersonalEmailVerification("cand_live_1", async (payload, key) => {
      sentMessages.push({ key, to: payload.to, text: payload.text });
      return { data: { id: "msg_verify_1" }, error: null };
    });
    assert.equal(okRes.ok, true);
    if (!okRes.ok || okRes.alreadyVerified) return;
    assert.equal(okRes.deliveryMode, "live");
    assert.equal(sentMessages.length, 1);
    assert.equal(sentMessages[0].key, `email-verify/${okRes.verificationId}`);
    assert.match(sentMessages[0].text, /verifyToken=/);

    const outboxRow = await db().query.mockEmailOutbox.findFirst({
      where: eq(schema.mockEmailOutbox.id, okRes.outboxId),
    });
    assert.equal(outboxRow?.status, "sent");
    assert.equal(outboxRow?.tokenPreview, null);
    assert.equal(outboxRow?.verificationUrl?.includes("verifyToken="), false);

    // Provider failure records failed status and returns 502.
    const failRes = await requestPersonalEmailVerification("cand_live_1", async () => ({
      data: null,
      error: { message: "provider down" },
    }));
    assert.equal(failRes.ok, false);
    assert.equal(failRes.status, 502);

    // Recruiter intake invite in live mode uses idempotency key and never creates grants.
    const intake = await createEmailedApplicationIntake("recruiter_1", {
      externalMessageRef: "msg-ref-live-1",
      senderEmail: "new-candidate@example.test",
      claimedName: "New Candidate",
      claimedPhone: "",
      jobId: "job_live_1",
      submittedResumeRef: "ref-resume-1",
      submittedResumeName: "resume.pdf",
    });
    assert.equal(intake.ok, true);
    if (!intake.ok) return;

    const invRes = await prepareIntakeInvitation("recruiter_1", intake.intake.id, async (payload, key) => {
      sentMessages.push({ key, to: payload.to, text: payload.text });
      return { data: { id: "msg_inv_1" }, error: null };
    });
    assert.equal(invRes.ok, true);
    if (!invRes.ok) return;
    assert.equal(invRes.invitation.deliveryMode, "live");
    assert.equal(invRes.grantsCreated.employeeAccount, false);
    assert.equal(invRes.grantsCreated.projectAccess, false);
    assert.equal(invRes.grantsCreated.providerEmailSent, true);
    assert.equal(sentMessages[1].key, `intake-invite/${invRes.invitation.id}`);
  } finally {
    const { resetDbForTest } = await import("../lib/db");
    resetDbForTest();
    client.close();
    restore();
    await rm(dir, { recursive: true, force: true });
  }
});
