import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { NextRequest } from "next/server";
import { auth } from "../lib/auth";
import { db, resetDbForTest } from "../lib/db";
import {
  applications,
  jobs,
  recruiterAuditLog,
  session as sessionTable,
  user,
  workzoneAccountStatusCache,
} from "../lib/db/schema";
import { CURRENT_PRIVACY_NOTICE_VERSION } from "../lib/consent-constants";
import {
  WORKZONE_ACCOUNT_STATUSES,
  countWorkzoneStatuses,
  filterByWorkzoneStatus,
  selectOnboardableWithoutAccount,
  type WorkzoneAccountDetectionItem,
} from "../lib/workzone-account-status-shared";
import { loadSavedWorkzoneAccountStatuses } from "../lib/workzone-account-detection";
import { POST as accountStatusRoute } from "../app/api/admin/recruitment/account-status/route";
import { POST as linkEmployeeRoute } from "../app/api/admin/recruitment/link-employee/route";
import { POST as onboardRoute } from "../app/api/admin/recruitment/onboard/route";

const ORIGIN = "http://localhost:3000";
const SERVICE_TOKEN = "test-wz-careers-det-token-1234567890";

async function startMockWorkzoneServer() {
  let unavailable = false;
  let batchCallCount = 0;
  let lastBatchBody: Record<string, unknown> | null = null;
  let lastLinkBody: Record<string, unknown> | null = null;

  const statusByEmail: Record<string, { status: string; label: string; reason: string; verifiedBinding?: boolean; canOnboardNew?: boolean; canReviewExisting?: boolean; wz?: Record<string, unknown> | null }> = {
    "new.app@example.test": {
      status: "no_existing_account",
      label: "No existing account",
      reason: "no_match",
      canOnboardNew: true,
    },
    "active.app@example.test": {
      status: "existing_active_account",
      label: "Existing active account",
      reason: "verified_active_employee",
      verifiedBinding: true,
      canReviewExisting: true,
      wz: {
        workzoneUserId: "wz-active-1",
        displayName: "Active Employee",
        maskedEmail: "ac******@example.test",
        accountActive: true,
        hasLoginCredentials: true,
        role: "EMPLOYEE",
        onboardingStatus: null,
        onboardingId: null,
        assignedProjectCount: 1,
        assignedProjects: [{ projectId: "p1", name: "Core Project", role: "Lead" }],
        signedContractCount: 1,
        unsignedContractCount: 0,
        linkReviewEligible: false,
      },
    },
    "pending.app@example.test": {
      status: "pending_onboarding",
      label: "Pending onboarding",
      reason: "active_onboarding_onboarding_invited",
      canReviewExisting: true,
    },
    "inactive.app@example.test": {
      status: "inactive_account",
      label: "Inactive account",
      reason: "inactive_user",
      canReviewExisting: true,
    },
    "bind.app@example.test": {
      status: "existing_requires_binding",
      label: "Existing account requires identity binding",
      reason: "unlinked_email_match",
      canReviewExisting: true,
      wz: {
        workzoneUserId: "wz-bind-1",
        displayName: "Bind Employee",
        maskedEmail: "bi**@example.test",
        accountActive: true,
        hasLoginCredentials: true,
        role: "EMPLOYEE",
        onboardingStatus: null,
        onboardingId: null,
        assignedProjectCount: 0,
        assignedProjects: [],
        signedContractCount: 0,
        unsignedContractCount: 0,
        linkReviewEligible: true,
      },
    },
    "ambig.app@example.test": {
      status: "ambiguous_or_unavailable",
      label: "Ambiguous match / unable to verify",
      reason: "multiple_email_matches",
    },
    "contact.new@example.test": {
      status: "no_existing_account",
      label: "No existing account",
      reason: "no_match",
      canOnboardNew: true,
    },
  };

  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    res.setHeader("Content-Type", "application/json");
    if (
      req.headers["x-aces-service"] !== "careers" ||
      req.headers.authorization !== `Bearer ${SERVICE_TOKEN}`
    ) {
      res.statusCode = 401;
      res.end(JSON.stringify({ error: "Unauthorized" }));
      return;
    }
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");

    if (unavailable) {
      res.statusCode = 503;
      res.end(JSON.stringify({ error: "Workzone database temporarily unavailable." }));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/v1/recruitment/account-status/batch") {
      batchCallCount++;
      lastBatchBody = body;
      const items = (body.items as Array<{ key: string; applicantId: string | null; email: string | null }>).map((it) => {
        const key = (it.email || "").trim().toLowerCase();
        const cfg = statusByEmail[key] ?? {
          status: "ambiguous_or_unavailable",
          label: "Ambiguous match / unable to verify",
          reason: "multiple_email_matches",
        };
        return {
          key: it.key,
          applicantId: it.applicantId,
          status: cfg.status,
          statusLabel: cfg.label,
          reasonCode: cfg.reason,
          verifiedBinding: Boolean(cfg.verifiedBinding),
          canOnboardNew: Boolean(cfg.canOnboardNew),
          canReviewExisting: Boolean(cfg.canReviewExisting),
          workzoneAccount: cfg.wz ?? null,
        };
      });
      res.end(JSON.stringify({ batchId: "wz-batch-1", checkedAt: new Date().toISOString(), items }));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/v1/recruitment/link-employee") {
      lastLinkBody = body;
      res.end(JSON.stringify({ linked: true }));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/v1/recruitment/onboard/preview") {
      res.end(
        JSON.stringify({
          previewHash: "a".repeat(64),
          canIssueInvitation: true,
          targetProjectId: body.targetProjectId ?? null,
          targetProjectName: null,
          targetProjectRole: body.targetProjectRole ?? "Contributor",
          eligibleCount: (body.applicantIds as string[]).length,
          blockedCount: 0,
          items: [],
        }),
      );
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/v1/recruitment/onboard/confirm") {
      res.end(
        JSON.stringify({
          invited: 1,
          employeeReviews: 0,
          failed: 0,
          results: [{ applicantId: body.applicantIds[0], mailState: "mock_sent", status: "onboarding_invited" }],
        }),
      );
      return;
    }

    res.statusCode = 404;
    res.end(JSON.stringify({ error: "Not found" }));
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  return {
    origin: `http://127.0.0.1:${addr.port}`,
    setUnavailable(flag: boolean) {
      unavailable = flag;
    },
    getBatchCallCount: () => batchCallCount,
    getLastBatchBody: () => lastBatchBody,
    getLastLinkBody: () => lastLinkBody,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

async function createSessionCookie(userId: string) {
  const ctx = await auth().$context;
  const created = await ctx.internalAdapter.createSession(userId, false);
  const { createHmac } = await import("node:crypto");
  const sig = createHmac("sha256", process.env.BETTER_AUTH_SECRET!)
    .update(created.token)
    .digest("base64");
  const signed = encodeURIComponent(`${created.token}.${sig}`);
  return `better-auth.session_token=${signed}`;
}

test("Careers Workzone account detection enforces Admin/Super Admin auth, handles unavailable lookups fail-safely, filters accurately, and audits decisions", async () => {
  const wz = await startMockWorkzoneServer();
  const dir = await mkdtemp(join(tmpdir(), "j2work-det-"));
  const saved = { ...process.env };
  process.env.TURSO_DATABASE_URL = `file:${join(dir, "careers.db")}`;
  process.env.BETTER_AUTH_SECRET = "test-secret-for-account-detection-32-chars!";
  process.env.BETTER_AUTH_URL = ORIGIN;
  process.env.WORKZONE_ORIGIN = wz.origin;
  process.env.WORKZONE_CAREERS_SERVICE_TOKEN = SERVICE_TOKEN;
  process.env.CAREERS_UNIFIED_RECRUITMENT_ENABLED = "false";
  resetDbForTest();

  try {
    await migrate(db(), { migrationsFolder: "./drizzle" });
    const now = new Date();

    await db().insert(jobs).values({
      id: "job-det-1",
      title: "Quality Reviewer",
      department: "Ops",
      roleType: "Reviewer",
      workSetting: "Project-Basis",
      location: "Remote",
      remote: true,
      summary: "Review role",
      description: "Desc",
      requirements: "Req",
      isActive: true,
    });

    await db().insert(user).values([
      { id: "u-admin", name: "Admin", email: "admin@example.test", emailVerified: true, role: "admin", preferredWorkSetting: "Full-Time", createdAt: now, updatedAt: now },
      { id: "u-super", name: "Super Admin", email: "super@example.test", emailVerified: true, role: "super_admin", preferredWorkSetting: "Full-Time", createdAt: now, updatedAt: now },
      { id: "u-banned-admin", name: "Banned Admin", email: "banned.admin@example.test", emailVerified: true, role: "admin", banned: false, preferredWorkSetting: "Full-Time", createdAt: now, updatedAt: now },
      { id: "u-recruiter", name: "Restricted Recruiter", email: "recruiter@example.test", emailVerified: true, role: "recruiter", preferredWorkSetting: "Full-Time", createdAt: now, updatedAt: now },
      { id: "u-regular", name: "Regular Applicant", email: "regular@example.test", emailVerified: true, role: "user", preferredWorkSetting: "Part-Time", createdAt: now, updatedAt: now },
      {
        id: "app-new",
        name: "New Candidate",
        email: "new.app@example.test",
        emailVerified: true,
        role: "user",
        preferredWorkSetting: "Project-Basis",
        resumeUrl: "https://secret.local/private-resume.pdf",
        talentPoolOptIn: true,
        talentPoolConsentStatus: "opted_in",
        talentPoolConsentVersion: CURRENT_PRIVACY_NOTICE_VERSION,
        talentPoolConsentDecidedAt: now,
        createdAt: now,
        updatedAt: now,
      },
      { id: "app-active", name: "Active Employee", email: "active.app@example.test", emailVerified: true, role: "user", preferredWorkSetting: "Project-Basis", talentPoolOptIn: true, talentPoolConsentStatus: "opted_in", talentPoolConsentVersion: CURRENT_PRIVACY_NOTICE_VERSION, talentPoolConsentDecidedAt: now, createdAt: now, updatedAt: now },
      { id: "app-pending", name: "Pending Candidate", email: "pending.app@example.test", emailVerified: false, role: "user", preferredWorkSetting: "Project-Basis", talentPoolOptIn: true, talentPoolConsentStatus: "opted_in", talentPoolConsentVersion: CURRENT_PRIVACY_NOTICE_VERSION, talentPoolConsentDecidedAt: now, createdAt: now, updatedAt: now },
      { id: "app-inactive", name: "Inactive Candidate", email: "inactive.app@example.test", emailVerified: true, role: "user", preferredWorkSetting: "Project-Basis", talentPoolOptIn: true, talentPoolConsentStatus: "opted_in", talentPoolConsentVersion: CURRENT_PRIVACY_NOTICE_VERSION, talentPoolConsentDecidedAt: now, createdAt: now, updatedAt: now },
      { id: "app-bind", name: "Bind Employee", email: "bind.app@example.test", emailVerified: true, role: "user", preferredWorkSetting: "Project-Basis", talentPoolOptIn: true, talentPoolConsentStatus: "opted_in", talentPoolConsentVersion: CURRENT_PRIVACY_NOTICE_VERSION, talentPoolConsentDecidedAt: now, createdAt: now, updatedAt: now },
      { id: "app-ambig", name: "Ambiguous Candidate", email: "ambig.app@example.test", emailVerified: true, role: "user", preferredWorkSetting: "Project-Basis", talentPoolOptIn: true, talentPoolConsentStatus: "opted_in", talentPoolConsentVersion: CURRENT_PRIVACY_NOTICE_VERSION, talentPoolConsentDecidedAt: now, createdAt: now, updatedAt: now },
    ]);

    await db().insert(applications).values({
      id: "appl-new-1",
      applicantId: "app-new",
      jobId: "job-det-1",
      status: "shortlisted",
      coverNote: "SECRET COVER NOTE",
      resumeUrl: "https://secret.local/private-resume.pdf",
      submittedAt: now,
    });

    await db().$client.execute({
      sql: `INSERT INTO recruiter_contacts(email,full_name,profile,imported_by,imported_at) VALUES(?,?,?,?,?)`,
      args: [
        "contact.new@example.test",
        "Private Contact",
        JSON.stringify({ name: "Private Contact", email: "contact.new@example.test", source: "Email", role: "Editor", domain: "Video", status: "", info: {}, docs: [], check: "" }),
        "u-admin",
        Date.now(),
      ],
    });

    const post = (
      handler: (req: NextRequest) => Promise<Response>,
      path: string,
      cookie: string | null,
      body: unknown,
      origin = ORIGIN,
    ) =>
      handler(
        new NextRequest(`${ORIGIN}${path}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            origin,
            ...(cookie ? { cookie } : {}),
          },
          body: JSON.stringify(body),
        }),
      );

    const adminCookie = await createSessionCookie("u-admin");
    const superCookie = await createSessionCookie("u-super");
    const bannedCookie = await createSessionCookie("u-banned-admin");
    await db().update(user).set({ banned: true }).where(eq(user.id, "u-banned-admin"));
    const recruiterCookie = await createSessionCookie("u-recruiter");
    const regularCookie = await createSessionCookie("u-regular");

    const samplePayload = {
      source: "applications",
      mode: "batch",
      targets: [
        // Attempted email spoof for app-new: server MUST use authoritative DB email!
        { key: "k-new", applicantId: "app-new", email: "spoofed@example.test" },
        { key: "k-active", applicantId: "app-active" },
        { key: "k-pending", applicantId: "app-pending" },
        { key: "k-inactive", applicantId: "app-inactive" },
        { key: "k-bind", applicantId: "app-bind" },
        { key: "k-ambig", applicantId: "app-ambig" },
      ],
    };

    // 1. Flag OFF -> 404
    assert.equal(
      (await post(accountStatusRoute, "/api/admin/recruitment/account-status", adminCookie, samplePayload)).status,
      404,
    );

    process.env.CAREERS_UNIFIED_RECRUITMENT_ENABLED = "true";

    // 2. Authorization enforcement (Admin & Super Admin ONLY)
    assert.equal((await post(accountStatusRoute, "/api/admin/recruitment/account-status", null, samplePayload)).status, 401);
    assert.equal((await post(accountStatusRoute, "/api/admin/recruitment/account-status", regularCookie, samplePayload)).status, 403);
    assert.equal((await post(accountStatusRoute, "/api/admin/recruitment/account-status", recruiterCookie, samplePayload)).status, 403);
    assert.equal((await post(accountStatusRoute, "/api/admin/recruitment/account-status", bannedCookie, samplePayload)).status, 403);
    assert.equal((await post(accountStatusRoute, "/api/admin/recruitment/account-status", adminCookie, samplePayload, "https://evil.example")).status, 403);

    // 3. Admin lookup returns all 6 statuses accurately, ignores spoofed email, leaks no private data
    const adminRes = await post(accountStatusRoute, "/api/admin/recruitment/account-status", adminCookie, samplePayload);
    assert.equal(adminRes.status, 200);
    const adminData = await adminRes.json();
    assert.equal(adminData.lookupAvailable, true);
    const rawText = JSON.stringify(adminData);
    assert.equal(rawText.includes("private-resume.pdf"), false);
    assert.equal(rawText.includes("SECRET COVER NOTE"), false);
    assert.equal(rawText.includes("spoofed@example.test"), false);

    // Verify Careers sent authoritative DB email to Workzone
    const forwardedItems = (wz.getLastBatchBody()?.items as Array<{ key: string; email: string }>) ?? [];
    assert.equal(forwardedItems.find((i) => i.key === "k-new")?.email, "new.app@example.test");

    // 4. Filter accuracy, counts, and safe selection helpers
    const items = adminData.items as WorkzoneAccountDetectionItem[];
    const counts = countWorkzoneStatuses(items);
    assert.equal(counts.total, 6);
    for (const st of WORKZONE_ACCOUNT_STATUSES) {
      assert.equal(counts[st], 1, `Expected count 1 for status ${st}`);
      assert.equal(filterByWorkzoneStatus(items, st).length, 1);
    }
    assert.equal(filterByWorkzoneStatus(items, "all").length, 6);
    const safeNew = selectOnboardableWithoutAccount(items);
    assert.deepEqual(
      safeNew.map((i) => i.key),
      ["k-new"],
    );

    // 5. Super Admin also succeeds (including recruiter_contacts source)
    const superRes = await post(accountStatusRoute, "/api/admin/recruitment/account-status", superCookie, {
      source: "recruiter_contacts",
      mode: "auto",
      targets: [{ key: "contact.new@example.test", email: "  CONTACT.NEW@Example.Test " }],
    });
    assert.equal(superRes.status, 200);
    const superData = await superRes.json();
    assert.equal(superData.items[0].status, "no_existing_account");

    // 5b. Server-side cache persistence: SSR loader returns saved rows & auto mode makes 0 live Workzone calls (even while unavailable)
    const hydrated = await loadSavedWorkzoneAccountStatuses([
      { key: "k-new", applicantId: "app-new", email: "new.app@example.test" },
      { key: "k-active", applicantId: "app-active", email: "active.app@example.test" },
    ]);
    assert.equal(hydrated.itemsByKey["k-new"]?.status, "no_existing_account");
    assert.equal(hydrated.itemsByKey["k-active"]?.status, "existing_active_account");
    assert.ok(hydrated.latestCheckedAt);

    const callsBeforeAutoHit = wz.getBatchCallCount();
    wz.setUnavailable(true);
    const cachedAutoRes = await post(accountStatusRoute, "/api/admin/recruitment/account-status", adminCookie, {
      ...samplePayload,
      mode: "auto",
    });
    assert.equal(cachedAutoRes.status, 200);
    const cachedAutoData = await cachedAutoRes.json();
    assert.equal(cachedAutoData.batchId, "cached");
    assert.equal(cachedAutoData.lookupAvailable, true);
    assert.equal(cachedAutoData.items.length, 6);
    assert.equal(wz.getBatchCallCount(), callsBeforeAutoHit, "auto mode must reuse saved server results without calling Workzone");
    wz.setUnavailable(false);

    // 5c. Mixed auto batch (1 cached + 1 uncached) forwards ONLY the uncached target to Workzone
    await db().delete(workzoneAccountStatusCache).where(eq(workzoneAccountStatusCache.applicantId, "app-inactive"));
    const mixedRes = await post(accountStatusRoute, "/api/admin/recruitment/account-status", adminCookie, {
      source: "applications",
      mode: "auto",
      targets: [
        { key: "k-new", applicantId: "app-new" },
        { key: "k-inactive", applicantId: "app-inactive" },
      ],
    });
    assert.equal(mixedRes.status, 200);
    const mixedForwarded = (wz.getLastBatchBody()?.items as Array<{ key: string }>) ?? [];
    assert.deepEqual(mixedForwarded.map((i) => i.key), ["k-inactive"]);
    const mixedData = await mixedRes.json();
    assert.equal(mixedData.items.find((i: WorkzoneAccountDetectionItem) => i.key === "k-new")?.status, "no_existing_account");
    assert.equal(mixedData.items.find((i: WorkzoneAccountDetectionItem) => i.key === "k-inactive")?.status, "inactive_account");

    // 6. Explicit batch refresh against unavailable lookup: MUST return ambiguous_or_unavailable, NEVER no_existing_account or overwrite cache!
    wz.setUnavailable(true);
    const unavailRes = await post(accountStatusRoute, "/api/admin/recruitment/account-status", adminCookie, samplePayload);
    assert.equal(unavailRes.status, 200);
    const unavailData = await unavailRes.json();
    assert.equal(unavailData.lookupAvailable, false);
    assert.equal(unavailData.counts.no_existing_account, 0);
    assert.equal(unavailData.counts.ambiguous_or_unavailable, 6);
    assert.equal(selectOnboardableWithoutAccount(unavailData.items).length, 0);
    for (const item of unavailData.items as WorkzoneAccountDetectionItem[]) {
      assert.equal(item.status, "ambiguous_or_unavailable");
      assert.equal(item.reasonCode, "lookup_unavailable");
      assert.equal(item.canOnboardNew, false);
    }
    wz.setUnavailable(false);

    // Failed live refresh must not have overwritten previously saved cache row for app-new
    const stillCached = await loadSavedWorkzoneAccountStatuses([
      { key: "k-new", applicantId: "app-new" },
    ]);
    assert.equal(stillCached.itemsByKey["k-new"]?.status, "no_existing_account");

    // 7. Verified identity binding proxy uses authoritative Careers email/name and invalidates cache
    const linkRes = await post(linkEmployeeRoute, "/api/admin/recruitment/link-employee", adminCookie, {
      applicantId: "app-bind",
      employeeId: "wz-bind-1",
      employeeName: "Bind Employee",
      confirmed: true,
    });
    assert.equal(linkRes.status, 200);
    assert.equal(wz.getLastLinkBody()?.email, "bind.app@example.test");
    assert.equal(wz.getLastLinkBody()?.applicantName, "Bind Employee");
    const afterLink = await db()
      .select()
      .from(workzoneAccountStatusCache)
      .where(eq(workzoneAccountStatusCache.applicantId, "app-bind"));
    assert.equal(afterLink.length, 0, "linking an account must invalidate its cached detection status");

    // Restricted recruiter denied link-employee
    assert.equal(
      (await post(linkEmployeeRoute, "/api/admin/recruitment/link-employee", recruiterCookie, {
        applicantId: "app-bind",
        employeeId: "wz-bind-1",
        employeeName: "Bind Employee",
        confirmed: true,
      })).status,
      403,
    );

    // 8. Onboarding preview & confirm write audit entries and confirm invalidates cache
    const prevRes = await post(onboardRoute, "/api/admin/recruitment/onboard", adminCookie, {
      action: "preview",
      applicantIds: ["app-new"],
      targetProjectId: null,
      targetProjectRole: "Contributor",
    });
    assert.equal(prevRes.status, 200);
    const confRes = await post(onboardRoute, "/api/admin/recruitment/onboard", adminCookie, {
      action: "confirm",
      applicantIds: ["app-new"],
      targetProjectId: null,
      targetProjectRole: "Contributor",
      previewHash: "a".repeat(64),
      confirmed: true,
    });
    assert.equal(confRes.status, 200);
    const afterConfirm = await db()
      .select()
      .from(workzoneAccountStatusCache)
      .where(eq(workzoneAccountStatusCache.applicantId, "app-new"));
    assert.equal(afterConfirm.length, 0, "confirming onboarding must invalidate cached detection status");

    // Verify all audit trail actions recorded
    const audits = await db().select().from(recruiterAuditLog);
    const actions = new Set(audits.map((a) => a.action));
    assert.ok(actions.has("workzone_account_status_check"));
    assert.ok(actions.has("workzone_existing_account_link"));
    assert.ok(actions.has("workzone_onboarding_preview"));
    assert.ok(actions.has("workzone_onboarding_confirm"));

    // Clean up session check sanity
    const sessions = await db().select().from(sessionTable).where(eq(sessionTable.userId, "u-admin"));
    assert.ok(sessions.length >= 1);
  } finally {
    resetDbForTest();
    await wz.close();
    for (const k of Object.keys(process.env)) {
      if (!(k in saved)) delete process.env[k];
    }
    Object.assign(process.env, saved);
    await rm(dir, { recursive: true, force: true });
  }
});
