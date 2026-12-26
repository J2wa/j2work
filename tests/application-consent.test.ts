import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { db, resetDbForTest } from "../lib/db";
import { applications, jobs, user } from "../lib/db/schema";
import { recordApplicationConsent } from "../lib/application-consent";
import { ONBOARDING_NOTICE_VERSION } from "../lib/consent-constants";
import { getRecruitmentApplicant, applyWorkzoneOnboardingEvent } from "../lib/unified-recruitment";

async function withTempDb(fn: () => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), "application-permissions-"));
  const previous = process.env.TURSO_DATABASE_URL;
  process.env.TURSO_DATABASE_URL = `file:${join(dir, "test.db")}`;
  resetDbForTest();
  try {
    await migrate(db(), { migrationsFolder: "./drizzle" });
    await fn();
  } finally {
    resetDbForTest();
    if (previous === undefined) delete process.env.TURSO_DATABASE_URL;
    else process.env.TURSO_DATABASE_URL = previous;
    await rm(dir, { recursive: true, force: true });
  }
}

test("email intake still requires approval from its owner without a future email opt-in", async () => {
  await withTempDb(async () => {
    for (const id of ["owner", "other"]) {
      await db().insert(user).values({
        id, name: id, email: id + "@example.test", role: "user",
        preferredWorkSetting: "Part-Time", talentPoolOptIn: false, createdAt: new Date(), updatedAt: new Date(),
      });
    }
    for (const id of ["one", "two", "pending"]) {
      await db().insert(jobs).values({
        id, title: id, department: "Operations", roleType: "Annotator",
        workSetting: "Project-Basis", location: "Remote", remote: true,
        summary: "Audio", description: "Review", requirements: "QA", isActive: true,
      });
      await db().insert(applications).values({
        id, jobId: id, applicantId: "owner", resumeUrl: "fixture",
        intakeSource: "email_resolved", status: id === "pending" ? "submitted" : "shortlisted",
      });
    }
    const read = async () => (await getRecruitmentApplicant("owner"))!;
    const version = ONBOARDING_NOTICE_VERSION;
    assert.equal((await read()).eligibleForOnboarding, false);
    assert.equal(await recordApplicationConsent("other", "one", "approved", version), false);
    assert.equal(await recordApplicationConsent("owner", "pending", "approved", version), false);
    assert.equal(await recordApplicationConsent("owner", "one", "approved", "old"), false);
    const id = (await read()).applicationId!;
    assert.equal(await recordApplicationConsent("owner", id, "approved", version), true);
    const approved = await read();
    assert.equal(approved.eligibleForOnboarding, true);
    assert.equal(approved.consent.state, "not_opted_in");
    assert.equal(approved.emailVerified, false);
    assert.deepEqual(approved.applications.filter(a => a.onboardingConsent === "current").map(a => a.applicationId), [id]);
    assert.equal(await recordApplicationConsent("owner", id, "withdrawn", version), true);
    assert.ok((await read()).blockers.includes("consent_withdrawn"));
    await db().update(user).set({ banned: true }).where(eq(user.id, "owner"));
    assert.equal(await recordApplicationConsent("owner", id, "approved", version), false);
    const history = await db().$client.execute("SELECT decision FROM application_onboarding_consent ORDER BY id");
    assert.deepEqual(history.rows.map(row => row.decision), ["approved", "withdrawn"]);
  });
});

test("admin onboarding uses the selected portal application across statuses without a pool opt-in", async () => {
  await withTempDb(async () => {
    const now = new Date();
    await db().insert(user).values({
      id: "portal-owner", name: "Fixture", email: "portal@example.test", role: "user",
      preferredWorkSetting: "Part-Time", talentPoolOptIn: false, createdAt: now, updatedAt: now,
    });
    const read = async () => (await getRecruitmentApplicant("portal-owner"))!;
    assert.equal((await read()).eligibleForOnboarding, false);
    for (const id of ["portal-role", "email-role"]) {
      await db().insert(jobs).values({
        id, title: id, department: "Operations", roleType: "Annotator",
        workSetting: "Project-Basis", location: "Remote", remote: true,
        summary: "Audio", description: "Review", requirements: "QA", isActive: true,
      });
      await db().insert(applications).values({
        id, jobId: id, applicantId: "portal-owner", resumeUrl: "fixture",
        intakeSource: id === "portal-role" ? "portal" : "email_resolved",
        status: id === "portal-role" ? "submitted" : "shortlisted",
      });
    }
    for (const status of ["shortlisted", "not_selected", "hired", "reviewing", "submitted"] as const) {
      await db().update(applications).set({ status }).where(eq(applications.id, "portal-role"));
      const applicant = await read();
      assert.equal(applicant.applicationId, "portal-role");
      assert.equal(applicant.portalApplication, true);
      assert.equal(applicant.eligibleForOnboarding, true);
      assert.equal(applicant.emailVerified, false);
      assert.equal(applicant.onboardingConsent, "missing");
      assert.equal(applicant.applications.find(a => a.applicationId === "email-role")?.portalApplication, false);
    }
    await db().update(user).set({ talentPoolConsentStatus: "withdrawn" }).where(eq(user.id, "portal-owner"));
    assert.equal((await read()).eligibleForOnboarding, true);
    const result = await applyWorkzoneOnboardingEvent({
      schemaVersion: "1.0", source: "aces-workzone", type: "workzone.onboarding.activated",
      id: "evt_portal_1", sequence: 1, occurredAt: new Date().toISOString(),
      recordIds: { applicantId: "portal-owner", applicationId: "portal-role", onboardingId: "ob-portal" },
      payload: { onboardingState: "active_assigned" },
    });
    assert.equal(result.ok, true);
    const after = await read();
    assert.equal(after.applicationStatus, "hired");
    assert.equal(after.applications.find(a => a.applicationId === "email-role")?.status, "shortlisted");
    assert.equal(after.consent.state, "withdrawn");
    assert.equal(after.emailVerified, false);
    assert.equal((await db().$client.execute("SELECT count(*) AS n FROM application_onboarding_consent")).rows[0].n, 0);
    await db().update(user).set({ banned: true }).where(eq(user.id, "portal-owner"));
    assert.equal((await read()).eligibleForOnboarding, false);
  });
});
