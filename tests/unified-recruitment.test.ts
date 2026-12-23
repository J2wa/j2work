import assert from "node:assert/strict";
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
  jobs,
  user,
} from "../lib/db/schema";
import { CURRENT_PRIVACY_NOTICE_VERSION } from "../lib/consent-constants";
import {
  applyWorkzoneOnboardingEvent,
  fetchWorkzoneRecruitmentProxy,
  getRecruitmentApplicant,
  listRecruitmentApplicants,
} from "../lib/unified-recruitment";
import { GET as getApplicantsRoute } from "../app/api/v1/workzone/recruitment/applicants/route";
import { GET as getSingleApplicantRoute } from "../app/api/v1/workzone/recruitment/applicants/[applicantId]/route";
import { POST as postEventRoute } from "../app/api/v1/workzone/recruitment/events/route";
import { GET as getAdminProjectsRoute } from "../app/api/admin/recruitment/workzone-projects/route";
import { POST as postAdminOnboardRoute } from "../app/api/admin/recruitment/onboard/route";

const SERVICE_TOKEN = "test-workzone-service-token-1234567890";

async function withTempDb(fn: () => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), "j2work-unified-"));
  const saved = {
    TURSO_DATABASE_URL: process.env.TURSO_DATABASE_URL,
    CAREERS_UNIFIED_RECRUITMENT_ENABLED:
      process.env.CAREERS_UNIFIED_RECRUITMENT_ENABLED,
    CAREERS_WORKZONE_SERVICE_TOKEN: process.env.CAREERS_WORKZONE_SERVICE_TOKEN,
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
  };
  process.env.TURSO_DATABASE_URL = `file:${join(dir, "careers.db")}`;
  process.env.CAREERS_WORKZONE_SERVICE_TOKEN = SERVICE_TOKEN;
  process.env.BETTER_AUTH_SECRET = "test-secret-key-at-least-32-chars-long";
  resetDbForTest();
  try {
    await migrate(db(), { migrationsFolder: "./drizzle" });
    await fn();
  } finally {
    resetDbForTest();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await rm(dir, { recursive: true, force: true });
  }
}

test("unified recruitment flag defaults OFF and returns 404 feature_disabled", async () => {
  await withTempDb(async () => {
    delete process.env.CAREERS_UNIFIED_RECRUITMENT_ENABLED;
    const req = new NextRequest(
      "http://localhost:3000/api/v1/workzone/recruitment/applicants",
      {
        headers: {
          "x-aces-service": "workzone",
          Authorization: `Bearer ${SERVICE_TOKEN}`,
        },
      },
    );
    const res = await getApplicantsRoute(req);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.code, "feature_disabled");

    const adminRes = await getAdminProjectsRoute();
    assert.equal(adminRes.status, 404);

    const onboardRes = await postAdminOnboardRoute(
      new NextRequest("http://localhost:3000/api/admin/recruitment/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ action: "preview", applicantIds: ["a1"] }),
      }),
    );
    assert.equal(onboardRes.status, 404);
  });
});

test("service auth, privacy filtering, email verification sync, hired gate, dedupe & stale rejection", async () => {
  await withTempDb(async () => {
    process.env.CAREERS_UNIFIED_RECRUITMENT_ENABLED = "true";
    const now = new Date();

    await db().insert(jobs).values({
      id: "job-1",
      title: "Senior Audio Annotator",
      department: "Operations",
      roleType: "Annotator",
      workSetting: "Project-Basis",
      location: "Remote",
      remote: true,
      summary: "Audio annotation role",
      description: "Full description",
      requirements: "Detail oriented",
      isActive: true,
    });

    await db().insert(user).values([
      {
        id: "app-shortlisted",
        name: "Ana Shortlisted",
        email: "ana@example.test",
        emailVerified: false,
        role: "user",
        preferredWorkSetting: "Project-Basis",
        resumeUrl: "https://secret.blob.local/ana-resume.pdf",
        resumeName: "ana.pdf",
        talentPoolOptIn: true,
        talentPoolConsentStatus: "opted_in",
        talentPoolConsentVersion: CURRENT_PRIVACY_NOTICE_VERSION,
        talentPoolConsentDecidedAt: now,
        timeZone: "Asia/Manila",
        availableHoursPerWeek: 25,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "app-legacy",
        name: "Ben Legacy",
        email: "ben@example.test",
        emailVerified: true,
        role: "user",
        preferredWorkSetting: "Full-Time",
        talentPoolOptIn: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await db().insert(applications).values({
      id: "application-ana-1",
      applicantId: "app-shortlisted",
      jobId: "job-1",
      status: "shortlisted",
      coverNote: "CONFIDENTIAL COVER NOTE",
      resumeUrl: "https://secret.blob.local/ana-resume.pdf",
      submittedAt: now,
    });

    // Reject missing/bad token
    const badAuth = await getApplicantsRoute(
      new NextRequest("http://localhost:3000/api/v1/workzone/recruitment/applicants", {
        headers: { "x-aces-service": "workzone", Authorization: "Bearer wrong" },
      }),
    );
    assert.equal(badAuth.status, 401);

    // Reject wrong service header
    const badService = await getApplicantsRoute(
      new NextRequest("http://localhost:3000/api/v1/workzone/recruitment/applicants", {
        headers: { "x-aces-service": "leads", Authorization: `Bearer ${SERVICE_TOKEN}` },
      }),
    );
    assert.equal(badService.status, 403);

    // Reject email address used as applicantId
    const badId = await getSingleApplicantRoute(
      new NextRequest(
        "http://localhost:3000/api/v1/workzone/recruitment/applicants/ana@example.test",
        {
          headers: {
            "x-aces-service": "workzone",
            Authorization: `Bearer ${SERVICE_TOKEN}`,
          },
        },
      ),
      { params: Promise.resolve({ applicantId: "ana@example.test" }) },
    );
    assert.equal(badId.status, 400);

    // List omits resumeUrl, coverNote, and password
    const list = await listRecruitmentApplicants({ applicationStatus: "shortlisted" });
    assert.equal(list.total, 1);
    const rawJson = JSON.stringify(list);
    assert.equal(rawJson.includes("resumeUrl"), false);
    assert.equal(rawJson.includes("CONFIDENTIAL COVER NOTE"), false);
    assert.equal(rawJson.includes("ana-resume.pdf"), false);
    assert.equal(list.items[0].eligibleForOnboarding, true);
    assert.ok(list.items[0].blockers.includes("email_unverified_needs_proof"));

    // Legacy consent without notice version is flagged as ineligible
    const legacy = await getRecruitmentApplicant("app-legacy");
    assert.ok(legacy);
    assert.equal(legacy.eligibleForOnboarding, false);
    assert.ok(legacy.blockers.includes("consent_missing_or_legacy"));

    // Event 1: invited — must NOT verify email or mark application hired!
    const invitedRes = await applyWorkzoneOnboardingEvent({
      schemaVersion: "1.0",
      id: "evt_0001",
      source: "aces-workzone",
      type: "workzone.onboarding.invited",
      recordIds: {
        applicantId: "app-shortlisted",
        onboardingId: "ob-1",
        workzoneUserId: "wz-ana",
        applicationId: "application-ana-1",
      },
      sequence: 1,
      occurredAt: new Date().toISOString(),
      payload: {
        onboardingState: "onboarding_invited",
        statusReason: "Invitation sent",
      },
    });
    assert.equal(invitedRes.ok, true);
    if (invitedRes.ok && invitedRes.status === "applied") {
      assert.equal(invitedRes.emailVerifiedSynced, false);
      assert.equal(invitedRes.applicationMarkedHired, false);
    }

    let [anaRow] = await db().select().from(user).where(eq(user.id, "app-shortlisted"));
    let [appRow] = await db()
      .select()
      .from(applications)
      .where(eq(applications.id, "application-ana-1"));
    assert.equal(anaRow.emailVerified, false);
    assert.equal(appRow.status, "shortlisted");

    // Duplicate event id ignored
    const dupRes = await applyWorkzoneOnboardingEvent({
      schemaVersion: "1.0",
      id: "evt_0001",
      source: "aces-workzone",
      type: "workzone.onboarding.invited",
      recordIds: { applicantId: "app-shortlisted", onboardingId: "ob-1" },
      sequence: 1,
      occurredAt: new Date().toISOString(),
      payload: { onboardingState: "onboarding_invited" },
    });
    assert.equal(dupRes.ok, true);
    if (dupRes.ok) assert.equal(dupRes.status, "duplicate");

    // Event 2: email_verified via onboarding link updates emailVerified=true and writes outbox event
    const verifyRes = await postEventRoute(
      new NextRequest("http://localhost:3000/api/v1/workzone/recruitment/events", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-aces-service": "workzone",
          Authorization: `Bearer ${SERVICE_TOKEN}`,
        },
        body: JSON.stringify({
          schemaVersion: "1.0",
          id: "evt_0002",
          source: "aces-workzone",
          type: "workzone.onboarding.email_verified",
          recordIds: {
            applicantId: "app-shortlisted",
            onboardingId: "ob-1",
            workzoneUserId: "wz-ana",
            applicationId: "application-ana-1",
          },
          sequence: 2,
          occurredAt: new Date().toISOString(),
          payload: {
            onboardingState: "email_verified",
            emailVerifiedViaLink: true,
            verifiedEmail: "ana@example.test",
          },
        }),
      }),
    );
    assert.equal(verifyRes.status, 200);
    const verifyBody = await verifyRes.json();
    assert.equal(verifyBody.emailVerifiedSynced, true);

    [anaRow] = await db().select().from(user).where(eq(user.id, "app-shortlisted"));
    assert.equal(anaRow.emailVerified, true);
    const outbox = await db()
      .select()
      .from(careersOutboxEvents)
      .where(eq(careersOutboxEvents.applicantId, "app-shortlisted"));
    assert.equal(outbox.length, 1);
    assert.equal(outbox[0].type, "careers.eligibility.updated");

    // Stale event rejected
    const staleRes = await applyWorkzoneOnboardingEvent({
      schemaVersion: "1.0",
      id: "evt_stale",
      source: "aces-workzone",
      type: "workzone.onboarding.invited",
      recordIds: { applicantId: "app-shortlisted", onboardingId: "ob-1" },
      sequence: 1,
      occurredAt: new Date().toISOString(),
      payload: { onboardingState: "onboarding_invited" },
    });
    assert.equal(staleRes.ok, true);
    if (staleRes.ok) assert.equal(staleRes.status, "stale");

    // Event 3: activated marks shortlisted application as hired
    const activatedRes = await applyWorkzoneOnboardingEvent({
      schemaVersion: "1.0",
      id: "evt_0003",
      source: "aces-workzone",
      type: "workzone.onboarding.activated",
      recordIds: {
        applicantId: "app-shortlisted",
        onboardingId: "ob-1",
        workzoneUserId: "wz-ana",
        applicationId: "application-ana-1",
      },
      sequence: 3,
      occurredAt: new Date().toISOString(),
      payload: { onboardingState: "active_assigned" },
    });
    assert.equal(activatedRes.ok, true);
    if (activatedRes.ok && activatedRes.status === "applied") {
      assert.equal(activatedRes.applicationMarkedHired, true);
    }
    [appRow] = await db()
      .select()
      .from(applications)
      .where(eq(applications.id, "application-ana-1"));
    assert.equal(appRow.status, "hired");

    const followup = {
      schemaVersion: "1.0", id: "evt_new_project", source: "aces-workzone",
      type: "workzone.onboarding.ready_for_activation",
      recordIds: { applicantId: "app-shortlisted", onboardingId: "ob-2", workzoneUserId: "wz-ana", projectId: "proj-2" },
      sequence: 1, occurredAt: new Date().toISOString(),
      payload: { onboardingState: "ready_for_activation", targetProjectName: "Second project" },
    };
    assert.equal((await applyWorkzoneOnboardingEvent(followup)).status, "applied");
    assert.equal((await applyWorkzoneOnboardingEvent({
      ...followup, id: "evt_delayed", sequence: 4,
      recordIds: { ...followup.recordIds, onboardingId: "ob-1" },
    })).status, "stale");
    assert.equal((await getRecruitmentApplicant("app-shortlisted"))?.onboarding?.targetProjectName,"Second project");

    // Cross-origin calls to admin onboard proxy rejected with 403
    const crossOriginOnboard = await postAdminOnboardRoute(
      new NextRequest("http://localhost:3000/api/admin/recruitment/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json", origin: "https://evil.example" },
        body: JSON.stringify({ action: "preview", applicantIds: ["app-shortlisted"] }),
      }),
    );
    assert.equal(crossOriginOnboard.status, 403);
  });
});

test("the onboarding proxy supplies the Workzone POST origin and service identity", async (t) => {
  const previous = { ...process.env };
  const origin = "https://workplace.acesintelligence.xyz";
  process.env.WORKZONE_ORIGIN = origin;
  process.env.WORKZONE_CAREERS_SERVICE_TOKEN = SERVICE_TOKEN;
  try {
    const request = t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
      const headers = new Headers(init.headers);
      assert.equal(headers.get("origin"), origin);
      assert.equal(headers.get("x-aces-service"), "careers");
      assert.equal(headers.get("x-aces-actor-id"), "test-admin");
      assert.equal(headers.get("authorization"), "Bearer " + SERVICE_TOKEN);
      assert.equal(init.redirect, "error");
      return Response.json({ eligibleCount: 0 });
    });
    const result = await fetchWorkzoneRecruitmentProxy(
      "/api/v1/recruitment/onboard/preview", "POST", "test-admin", { applicantIds: ["test-applicant"] },
    );
    assert.equal(result.ok, true);
    assert.equal(request.mock.callCount(), 1);
  } finally {
    for (const key of ["WORKZONE_ORIGIN", "WORKZONE_CAREERS_SERVICE_TOKEN"]) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});
