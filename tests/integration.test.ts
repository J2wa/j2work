import { storageFixture } from "./storage-fixture";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { getAnswerKeyForTesting } from "../lib/calibration-grading";
const origin = "http://127.0.0.1:3198";
test(
  "HTTP flow: signup, incomplete profile, application ownership and duplicate protection",
  { timeout: 120000 },
  async () => {
    const directory = await mkdtemp(join(tmpdir(), "aces-careers-test-"));
    const url = `file:${join(directory, "test.db")}`;
    const client = createClient({ url });
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    const storage = await storageFixture();
    const child = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "--port",
        "3198",
        "--hostname",
        "127.0.0.1",
      ],
      {
        env: {
          ...process.env,
          ...storage.env,
          TURSO_DATABASE_URL: url,
          BETTER_AUTH_SECRET: randomBytes(48).toString("hex"),
          BETTER_AUTH_URL: origin,
          NODE_ENV: "production",
          RESEND_API_KEY: "",
          TURSO_AUTH_TOKEN: "",
          VERCEL: "",
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let output = "";
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    const post = (
      path: string,
      body: unknown,
      cookie = "",
      requestOrigin = origin,
    ) =>
      fetch(origin + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: requestOrigin,
          Cookie: cookie,
        },
        body: JSON.stringify(body),
        redirect: "manual",
      });
    try {
      let ready = false;
      for (let i = 0; i < 60; i++) {
        if (child.exitCode !== null) throw new Error(output);
        try {
          const r = await fetch(origin, { signal: AbortSignal.timeout(2000) });
          if (r.ok) {
            ready = true;
            break;
          }
        } catch {}
        await new Promise((r) => setTimeout(r, 500));
      }
      assert.ok(ready, output);
      const specialist = {
        fullName: "Test Specialist",
        email: "specialist@example.com",
        primaryDomain: "Medicine & Healthcare",
        specialtyDetails: "Clinical documentation review",
        yearsExperience: "3–5 years",
        highestCredential: "Master’s degree",
      };
      for (const response of await Promise.all([
        post("/api/specialists", specialist),
        post("/api/specialists", specialist),
      ])) {
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), { ok: true });
      }
      const specialistRows = await client.execute({
        sql: "SELECT specialty_details FROM domain_specialists WHERE email = ?",
        args: [specialist.email],
      });
      assert.equal(specialistRows.rows.length, 1);
      assert.equal(
        specialistRows.rows[0].specialty_details,
        specialist.specialtyDetails,
      );
      const unauth = await fetch(origin + "/careers");
      assert.equal(unauth.status, 200, "Active jobs are publicly browsable");
      assert.match(await unauth.text(), /no open roles right now/i);
      const privatePage = await fetch(origin + "/careers/applications", {
        redirect: "manual",
      });
      assert.ok(
        privatePage.headers.get("location")?.endsWith("/login") ||
          (await privatePage.text()).includes("url=/login"),
      );
      const invalid = await post("/api/auth/sign-up/email", {
        name: "A",
        email: "bad",
        password: "short",
      });
      assert.equal(invalid.status, 400);
      const input = {
        name: "Test Applicant",
        email: "test-flow@example.com",
        phone: "",
        password: "test-only-long-password",
        preferredWorkSetting: "Part-Time",
        referredBy: "",
        talentPoolOptIn: false,
      };
      const forgedResume = await post("/api/auth/sign-up/email", {
        ...input,
        resumeUrl: "https://attacker.example/resume.pdf",
      });
      assert.equal(forgedResume.status, 400);
      const signup = await post("/api/auth/sign-up/email", input);
      const signupBody = await signup.json();
      assert.equal(signup.status, 200, JSON.stringify(signupBody));
      const cookie = signup.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; ");
      assert.ok(cookie.includes("session_token"));
      const id = signupBody.user.id;
      const stored = await client.execute({
        sql: "SELECT resume_url,email FROM applicants WHERE id=?",
        args: [id],
      });
      assert.equal(
        stored.rows[0].resume_url,
        null,
        "Client cannot set trusted resume URL",
      );
      const gated = await fetch(origin + "/careers/profile", {
        headers: { Cookie: cookie },
        redirect: "manual",
      });
      assert.equal(gated.status,200);
      assert.match(await gated.text(), /Edit expertise/);
      assert.equal(
        (
          await client.execute({
            sql: "SELECT role FROM applicants WHERE id=?",
            args: [id],
          })
        ).rows[0].role,
        "user",
      );
      const anonymousAdmin = await post("/api/admin/jobs", {});
      assert.equal(anonymousAdmin.status, 401);
      for (const action of ["polish", "header-image"]) {
        const route = `/api/admin/jobs/${action}`;
        assert.equal((await post(route, {})).status, 401);
        assert.equal((await post(route, {}, cookie)).status, 403);
        assert.equal(
          (await post(route, {}, cookie, "https://example.test")).status,
          403,
        );
      }
      assert.equal((await post("/api/admin/job-images", {})).status, 401);
      assert.equal(
        (await post("/api/admin/job-images", {}, cookie)).status,
        403,
      );
      assert.equal(
        (await fetch(origin + "/api/job-images/resume.pdf")).status,
        404,
      );
      assert.equal((await post("/api/admin/jobs", {}, cookie)).status, 403);
      assert.equal(
        (
          await post(
            "/api/auth/admin/set-role",
            { userId: id, role: "admin" },
            cookie,
          )
        ).status,
        403,
      );
      const forbiddenPage = await fetch(origin + "/admin", {
        headers: { Cookie: cookie },
      });
      assert.match(await forbiddenPage.text(), /Administrator access required/);
      const before = await post(
        "/api/applications",
        { jobId: "test-job" },
        cookie,
      );
      assert.equal(before.status, 422);
      const uploadRoute = "/api/resume/upload";
      const complete = (pathname: string, who = cookie) =>
        post("/api/resume/complete", { pathname }, who);
      const begin = async (text: string, filename = "RESUME.pdf") => {
        const response = await post(uploadRoute, { filename, size: text.length }, cookie);
        assert.equal(response.status, 200);
        const { pathname, url, contentType } = await response.json();
        assert.ok(pathname.startsWith("resumes/" + id + "/"));
        assert.equal(contentType, "application/pdf");
        assert.equal((await fetch(url, { method: "PUT", body: text, headers: { "Content-Type": contentType } })).status, 200);
        return pathname;
      };
      assert.equal((await post(uploadRoute, {})).status, 401);
      assert.equal((await post(uploadRoute, {}, cookie, "https://example.test")).status, 403);
      assert.equal((await post(uploadRoute, {filename:"wrong.html",size:123}, cookie)).status, 400);
      assert.equal((await post(uploadRoute, {filename:"big.pdf",size:5242881}, cookie)).status, 400);
      const invalidFile = await begin("invalid content");
      assert.equal((await complete(invalidFile)).status, 400);
      assert.equal(storage.files.has(invalidFile), false);
      const original = "%PDF-1.7 original";
      const saved = await begin(original);
      assert.equal((await complete(saved)).status, 200);
      assert.equal((await complete(saved)).status, 200);
      assert.equal((await client.execute("SELECT id FROM resume_versions")).rows.length, 1);
      const preview = async (url: string) => {
        const file = await fetch(url + "?preview=1", {headers:{Cookie:cookie}});
        assert.equal(file.status, 200);
        assert.equal(file.headers.get("content-type"), "application/pdf");
        assert.equal(file.headers.get("cache-control"), "private, no-store");
        return file.text();
      };
      assert.equal(await preview(origin + "/api/resume/download"), original);
      const legacy = "https://fixture.example/" + saved;
      const setReference = (value: string) => client.execute({
        sql: "UPDATE applicants SET resume_url=? WHERE id=?", args: [value, id],
      });
      await setReference(legacy);
      assert.equal(await preview(origin + "/api/resume/download"), original);
      await setReference(legacy.replace(id, "someoneelse"));
      assert.equal((await fetch(origin + "/api/resume/download", {headers:{Cookie:cookie}})).status,404);
      assert.equal((await post("/api/applications", {jobId:"test-job"}, cookie)).status,422);
      await setReference(saved);
      await client.execute({
        sql: "INSERT INTO jobs (id,title,department,role_type,work_setting,location,remote,summary,description,requirements,is_active,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        args: [
          "test-job",
          "Test role",
          "Quality",
          "QA",
          "Part-Time",
          "Philippines",
          1,
          "Test summary",
          "Test description",
          "Test requirements",
          1,
          Date.now(),
        ],
      });
      const dashboard = await fetch(origin + "/careers", {
        headers: { Cookie: cookie },
      });
      assert.equal(dashboard.status, 200);
      assert.match(await dashboard.text(), /Test role/);
      assert.match(await (await fetch(origin)).text(), /Test role/);
      const anonymous = await post("/api/applications", { jobId: "test-job" });
      assert.equal(anonymous.status, 401);
      const forged = await post(
        "/api/applications",
        { jobId: "test-job" },
        cookie,
        "https://attacker.example",
      );
      assert.equal(forged.status, 403);
      const responses = await Promise.all([
        post(
          "/api/applications",
          {
            jobId: "test-job",
            coverNote: "First application",
            applicantId: "someone-else",
          },
          cookie,
        ),
        post("/api/applications", { jobId: "test-job" }, cookie),
      ]);
      assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409]);
      const records = await client.execute(
        "SELECT applicant_id,resume_url FROM applications",
      );
      assert.equal(records.rows.length, 1);
      assert.equal(records.rows[0].applicant_id, id);
      assert.equal(records.rows[0].resume_url, saved);
      const updated = "%PDF-1.7 replacement";
      assert.equal((await complete(await begin(updated))).status, 200);
      assert.equal(await preview(origin + "/api/resume/download"), updated);
      const profile = await fetch(origin + "/api/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: origin,
          Cookie: cookie,
        },
        body: JSON.stringify({
          ...input,
          name: "Updated Applicant",
          talentPoolOptIn: true,
        }),
      });
      assert.equal(profile.status, 200);
      const login = await post("/api/auth/sign-in/email", {
        email: input.email,
        password: input.password,
      });
      assert.equal(login.status, 200);
      const sessionCookies = login.headers.getSetCookie();
      assert.ok(
        sessionCookies.some((value) => /session_token=.*Max-Age=604800/i.test(value)),
      );
      const loginCookie = sessionCookies
        .map((value) => value.split(";")[0])
        .join("; ");
      const sessionPath = "/api/auth/get-session";
      const readSession = () =>
        fetch(origin + sessionPath, { headers: { Cookie: loginCookie } });
      const { session: activeSession } = await (
        await readSession()
      ).json();
      const expiresTomorrow = Date.now() + 24 * 60 * 60 * 1000;
      await client.execute({
        sql: "UPDATE sessions SET expires_at=? WHERE id=?",
        args: [expiresTomorrow, activeSession.id],
      });
      const signedInPage = (path: string) =>
        fetch(origin + path, {
          headers: { Cookie: loginCookie },
          redirect: "manual",
        });
      for (const path of [
        "/careers/profile",
        "/careers/applications",
        "/careers/profile",
      ]) {
        const page = await signedInPage(path);
        assert.equal(page.status, 200);
        assert.match(await page.text(), /Sign out/);
      }
      assert.equal(
        (await client.execute({
          sql: "SELECT expires_at FROM sessions WHERE id=?",
          args: [activeSession.id],
        })).rows[0].expires_at,
        expiresTomorrow,
        "Rendering a page must leave renewal to a response that can update the browser cookie",
      );
      assert.match(await (await signedInPage("/")).text(), /My profile/);
      const loginPage = await signedInPage("/login?next=/careers/profile");
      assert.ok(
        loginPage.headers.get("location") === "/careers/profile" ||
          (await loginPage.text()).includes("url=/careers/profile"),
      );
      const due = await readSession();
      assert.equal((await due.json()).needsRefresh, true);
      assert.deepEqual(due.headers.getSetCookie(), []);
      assert.equal(
        (await post(sessionPath, {}, loginCookie, "https://example.test")).status,
        403,
      );
      const renewed = await post(sessionPath, {}, loginCookie);
      assert.equal(renewed.status, 200);
      assert.ok(
        renewed.headers.getSetCookie().some((value) =>
          /session_token=.*Max-Age=604800/i.test(value),
        ),
      );
      assert.ok(Date.parse((await renewed.json()).session.expiresAt) > expiresTomorrow);
      assert.equal((await (await readSession()).json()).needsRefresh, false);
      await client.execute("DELETE FROM rate_limits");
      const second = await post("/api/auth/sign-up/email", {
        ...input,
        email: "second@example.com",
      });
      assert.equal(second.status, 200);
      const secondCookie = second.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; ");
      assert.equal(
        (
          await fetch(origin + "/api/resume/download", {
            headers: { Cookie: secondCookie },
          })
        ).status,
        404,
      );
      assert.equal((await complete(saved, secondCookie)).status, 404);
      const duplicate = await post("/api/auth/sign-up/email", {
        ...input,
        email: input.email.toUpperCase(),
      });
      assert.notEqual(duplicate.status, 200);
      const mutate = (
        path: string,
        body: unknown,
        who = cookie,
        requestOrigin = origin,
      ) =>
        fetch(origin + path, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Origin: requestOrigin,
            Cookie: who,
          },
          body: JSON.stringify(body),
        });
      const applicationId = String(
        (await client.execute("SELECT id FROM applications")).rows[0].id,
      );
      const queued = await client.execute("SELECT * FROM application_emails");
      assert.equal(
        queued.rows.length,
        1,
        "Duplicate apply creates only one notification",
      );
      assert.equal(
        queued.rows[0].state,
        "pending",
        "Unconfigured email does not invalidate applications",
      );
      assert.equal(
        (
          await mutate(
            `/api/admin/applications/${applicationId}`,
            { status: "hired" },
            secondCookie,
          )
        ).status,
        403,
      );
      const submittedResumeUrl = origin + `/api/admin/applications/${applicationId}/resume`;
      for (const suffix of ["", "?preview=1"]) {
        assert.equal((await fetch(submittedResumeUrl + suffix)).status, 401);
        assert.equal(
          (await fetch(submittedResumeUrl + suffix, { headers: { Cookie: secondCookie } })).status,
          403,
        );
      }
      assert.equal(
        (
          await post(
            `/api/admin/applications/${applicationId}/email`,
            {},
            secondCookie,
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await mutate(
            "/api/profile",
            { ...input, role: "admin" },
            secondCookie,
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await client.execute(
            "SELECT role FROM applicants WHERE email='second@example.com'",
          )
        ).rows[0].role,
        "user",
        "Profile cannot elevate privileges",
      );
      await client.execute("DELETE FROM rate_limits");
      const forgedAdmin = await post("/api/auth/sign-up/email", {
        ...input,
        email: "forged-admin@example.com",
        role: "admin",
        banned: false,
      });
      if (forgedAdmin.ok)
        assert.equal(
          (
            await client.execute(
              "SELECT role FROM applicants WHERE email='forged-admin@example.com'",
            )
          ).rows[0].role,
          "user",
        );
      else assert.equal(forgedAdmin.status, 400);
      // Promote an existing account; its credentials and existing session survive.
      await client.execute({
        sql: "UPDATE applicants SET role='admin' WHERE id=?",
        args: [id],
      });
      const adminPage = await fetch(origin + "/admin", {
        headers: { Cookie: cookie },
      });
      assert.equal(adminPage.status, 200);
      assert.match(await adminPage.text(), /Dashboard/);
      const adminApplications = await fetch(origin + "/admin/applications", {
        headers: { Cookie: cookie },
      });
      const adminApplicationsHtml = await adminApplications.text();
      assert.ok(adminApplicationsHtml.includes(`/api/admin/applications/${applicationId}/resume?preview=1`));
      assert.doesNotMatch(adminApplicationsHtml, /fixture\.private\.blob\.vercel-storage\.com/);
      assert.ok(!adminApplicationsHtml.includes(saved));
      assert.equal(await preview(submittedResumeUrl), original);
      const image = new FormData();
      const png = Uint8Array.from([137,80,78,71,13,10,26,10]);
      image.append("image", new Blob([png], {type:"image/png"}), "image.png");
      const createdImage = await fetch(origin + "/api/admin/job-images", {
        method:"POST", headers:{Cookie:cookie, Origin:origin}, body:image,
      });
      assert.equal(createdImage.status, 201);
      const publicImage = await fetch(origin + (await createdImage.json()).url);
      assert.equal(publicImage.headers.get("content-type"), "image/png");
      assert.deepEqual(new Uint8Array(await publicImage.arrayBuffer()), png);
      const invalidImage = new FormData();
      invalidImage.append(
        "image",
        new Blob(["not a real image"], { type: "image/png" }),
        "fake.png",
      );
      assert.equal(
        (
          await fetch(origin + "/api/admin/job-images", {
            method: "POST",
            headers: { Cookie: cookie, Origin: origin },
            body: invalidImage,
          })
        ).status,
        400,
      );
      const jobInput = {
        hourlyRatePhpCents: 25050,
        hourlyRateUsdCents: 500,
        title: "Admin created role",
        department: "Engineering",
        roleType: "Developer",
        workSetting: "Part-Time",
        location: "Philippines",
        remote: true,
        summary: "Summary",
        description: "Description",
        requirements: "Experience",
        isActive: true,
      };
      const created = await post("/api/admin/jobs", jobInput, cookie);
      assert.equal(created.status, 201);
      const createdJob = (await created.json()).job;
      const jobId = createdJob.id;
      assert.equal(createdJob.hourlyRatePhpCents, 25050);
      assert.equal(createdJob.hourlyRateUsdCents, 500);
      assert.match(
        await (await fetch(origin + `/careers/jobs/${jobId}`)).text(),
        /₱250\.50\/hr/,
      );
      const preflight = await fetch(origin + "/api/jobs", {
        method: "OPTIONS",
      });
      assert.equal(preflight.status, 204);
      assert.equal(preflight.headers.get("access-control-allow-origin"), "*");
      const publicFeed = await fetch(origin + "/api/jobs");
      assert.equal(publicFeed.status, 200);
      assert.equal(publicFeed.headers.get("access-control-allow-origin"), "*");
      const publicFeedBody = await publicFeed.json();
      assert.equal(publicFeedBody.count, publicFeedBody.jobs.length);
      const publicJob = publicFeedBody.jobs.find(
        (job: { id: string }) => job.id === jobId,
      );
      assert.ok(publicJob);
      assert.equal(publicJob.url, `${origin}/careers/jobs/${jobId}`);
      assert.equal(publicJob.hourlyRatePhpCents, 25050);
      assert.equal(publicJob.hourlyRateUsdCents, 500);
      for (const key of [
        "description",
        "requirements",
        "isActive",
        "applicantId",
      ]) {
        assert.equal(
          Object.hasOwn(publicJob, key),
          false,
          `Public job omits ${key}`,
        );
      }
      assert.equal(
        (
          await post(
            "/api/admin/jobs",
            { ...jobInput, hourlyRatePhpCents: -1 },
            cookie,
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await mutate(`/api/admin/jobs/${jobId}`, {
            ...jobInput,
            hourlyRatePhpCents: null,
            hourlyRatePhpMaxCents: null,
            hourlyRateUsdCents: 700,
            hourlyRateUsdMaxCents: 900,
          })
        ).status,
        200,
      );
      assert.equal(
        (await mutate(`/api/admin/jobs/${jobId}`, { isUrgent: true })).status,
        200,
      );
      const rangedHtml = await (
        await fetch(origin + `/careers/jobs/${jobId}`)
      ).text();
      assert.match(rangedHtml, /\$7–\$9\/hr/);
      assert.match(rangedHtml, /Urgent hiring/);
      assert.equal(
        (
          await mutate(`/api/admin/jobs/${jobId}`, {
            ...jobInput,
            hourlyRatePhpCents: null,
            hourlyRatePhpMaxCents: null,
            hourlyRateUsdCents: null,
            hourlyRateUsdMaxCents: null,
          })
        ).status,
        200,
      );
      const cleared = await client.execute({
        sql: "SELECT hourly_rate_php_cents, hourly_rate_usd_cents, hourly_rate_usd_max_cents FROM jobs WHERE id=?",
        args: [jobId],
      });
      assert.equal(cleared.rows[0].hourly_rate_php_cents, null);
      assert.equal(cleared.rows[0].hourly_rate_usd_cents, null);
      assert.equal(cleared.rows[0].hourly_rate_usd_max_cents, null);
      assert.equal(
        (
          await mutate(`/api/admin/jobs/${jobId}`, {
            ...jobInput,
            title: "Updated role",
          })
        ).status,
        200,
      );
      assert.equal(
        (await mutate(`/api/admin/jobs/${jobId}`, { isActive: false })).status,
        200,
      );
      assert.equal(
        (
          await mutate(
            `/api/admin/jobs/${jobId}`,
            { isActive: true },
            secondCookie,
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await mutate(
            `/api/admin/jobs/${jobId}`,
            { isActive: true },
            cookie,
            "https://attacker.example",
          )
        ).status,
        403,
      );
      const hidden = await (
        await fetch(origin + `/careers/jobs/${jobId}`)
      ).text();
      assert.match(hidden, /Page unavailable/);
      assert.doesNotMatch(hidden, /Updated role/);
      const feedAfterHide = await (await fetch(origin + "/api/jobs")).json();
      assert.ok(
        !feedAfterHide.jobs.some((j: { id: string }) => j.id === jobId),
        "Public jobs API hides inactive jobs",
      );
      const closed = await mutate("/api/admin/jobs/test-job", {
        isActive: false,
      });
      assert.equal(closed.status, 200);
      assert.doesNotMatch(await (await fetch(origin)).text(), /Test role/);
      const closedDetails = await (
        await fetch(origin + "/careers/jobs/test-job", {
          headers: { Cookie: cookie },
        })
      ).text();
      assert.match(closedDetails, /Page unavailable/);
      assert.doesNotMatch(
        closedDetails,
        /Test role/,
        "Closed details hidden even from prior applicants",
      );
      assert.equal(
        (await post("/api/applications", { jobId: "test-job" }, cookie)).status,
        404,
      );
      assert.doesNotMatch(
        await (await fetch(origin + "/careers")).text(),
        /Updated role|Test role/,
      );
      assert.match(
        await (
          await fetch(origin + "/careers/applications", {
            headers: { Cookie: cookie },
          })
        ).text(),
        /Test role/,
      );
      assert.equal(
        (
          await mutate(`/api/admin/applications/${applicationId}`, {
            status: "accepted",
          })
        ).status,
        400,
      );
      for (const status of [
        "reviewing",
        "shortlisted",
        "hired",
        "not_selected",
        "submitted",
      ]) {
        assert.equal(
          (await mutate(`/api/admin/applications/${applicationId}`, { status }))
            .status,
          200,
        );
        assert.equal(
          (
            await client.execute({
              sql: "SELECT status FROM applications WHERE id=?",
              args: [applicationId],
            })
          ).rows[0].status,
          status,
        );
      }
      assert.equal(
        (
          await post(
            `/api/admin/applications/${applicationId}/email`,
            {},
            cookie,
          )
        ).status,
        503,
      );
      const search = await fetch(
        origin + "/admin/applications?q=Updated&status=submitted",
        { headers: { Cookie: cookie } },
      );
      assert.match(await search.text(), /Updated Applicant/);
      const noMatches = await fetch(
        origin + "/admin/applications?q=NoSuchName",
        { headers: { Cookie: cookie } },
      );
      assert.match(await noMatches.text(), /No applications found/);
      const ownSecondHistory = await fetch(origin + "/careers/applications", {
        headers: { Cookie: secondCookie },
        redirect: "manual",
      });
      assert.doesNotMatch(await ownSecondHistory.text(), /First application/);
      assert.equal(
        (
          await post(
            `/api/admin/applications/${applicationId}/applicant-email`,
            {
              subject: "Update",
              body: "Thank you for applying to ACES Intelligence.",
            },
            secondCookie,
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await post(
            `/api/admin/applications/${applicationId}/applicant-email/draft`,
            { notes: "Invite to interview" },
            secondCookie,
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await post(
            `/api/admin/applications/${applicationId}/applicant-email`,
            {
              subject: "Update",
              body: "Thank you for applying to ACES Intelligence.",
            },
            cookie,
          )
        ).status,
        503,
      );
      assert.equal(
        (
          await fetch(origin + `/api/admin/applications/${applicationId}`, {
            method: "DELETE",
            headers: { Origin: origin, Cookie: secondCookie },
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await fetch(origin + `/api/admin/applications/${applicationId}`, {
            method: "DELETE",
            headers: { Origin: origin, Cookie: cookie },
          })
        ).status,
        200,
      );
      assert.equal(
        (await client.execute("SELECT COUNT(*) AS n FROM applications")).rows[0]
          .n,
        0,
        "Admin deletion removes application record",
      );
      assert.equal(
        (await client.execute("SELECT COUNT(*) AS n FROM application_emails"))
          .rows[0].n,
        0,
        "Deleting application cascades email queue row",
      );
      // Specialist Calibration & Quality Tiering HTTP Integration Flow
      const unauthCalibrationPage = await fetch(origin + "/calibration", {
        redirect: "manual",
      });
      assert.ok(
        unauthCalibrationPage.headers.get("location")?.endsWith("/login") ||
          (await unauthCalibrationPage.text()).includes("url=/login"),
        "Unauthenticated /calibration redirects to /login",
      );
      assert.equal(
        (await fetch(origin + "/api/calibration")).status,
        401,
        "Unauthenticated GET /api/calibration returns 401",
      );
      assert.equal(
        (await post("/api/calibration", {})).status,
        401,
        "Unauthenticated POST /api/calibration returns 401",
      );

      const secondId = String(
        (
          await client.execute(
            "SELECT id FROM applicants WHERE email='second@example.com'",
          )
        ).rows[0].id,
      );

      const medAnswers = getAnswerKeyForTesting("medical_clinical");
      const medRationale =
        "Severity 1 patient-safety fabrication: potassium 3.1 mEq/L does not appear in source EHR lines, and recommending potassium supplementation risks severe hyperkalemia. Fail provenance and require source-grounded rewrite.";

      // Cross-origin calibration write blocked
      assert.equal(
        (
          await post(
            "/api/calibration",
            {
              domain: "medical_clinical",
              credentialType: "PRC MD",
              shiftAvailability: "manila_overnight",
              answers: medAnswers,
              rationaleText: medRationale,
            },
            secondCookie,
            "https://attacker.example",
          )
        ).status,
        403,
      );

      // Forged role / qualityTier escalation rejected
      for (const forgedExtra of [
        { role: "admin" },
        { qualityTier: "senior_adjudicator" },
        { podReady: true },
      ]) {
        const forgedRes = await post(
          "/api/calibration",
          {
            domain: "medical_clinical",
            credentialType: "PRC MD",
            shiftAvailability: "manila_overnight",
            answers: medAnswers,
            rationaleText: medRationale,
            ...forgedExtra,
          },
          secondCookie,
        );
        assert.equal(forgedRes.status, 400);
      }

      // Missing profile photo blocks calibration submission (403)
      const noPhotoRes = await post(
        "/api/calibration",
        {
          domain: "medical_clinical",
          credentialType: "PRC MD",
          shiftAvailability: "manila_overnight",
          answers: medAnswers,
          rationaleText: medRationale,
        },
        secondCookie,
      );
      assert.equal(noPhotoRes.status, 403);
      assert.equal((await noPhotoRes.json()).code, "profile_photo_required");

      // Seed encrypted photo reference for applicant
      await client.execute({
        sql: "UPDATE applicants SET image='vault:00000000-0000-4000-8000-000000000001:jpg' WHERE id=?",
        args: [secondId],
      });

      // Credentialed domain blocks submission until admin approves domain proof (403)
      const noProofRes = await post(
        "/api/calibration",
        {
          domain: "medical_clinical",
          credentialType: "PRC MD",
          shiftAvailability: "manila_overnight",
          answers: medAnswers,
          rationaleText: medRationale,
        },
        secondCookie,
      );
      assert.equal(noProofRes.status, 403);
      assert.equal((await noProofRes.json()).code, "domain_proof_required");

      // Seed approved domain proof for medical_clinical
      await client.execute({
        sql: "INSERT INTO domain_expert_proofs(id,applicant_id,domain,credential_title,proof_summary,supporting_url,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)",
        args: [
          "proof-med-second",
          secondId,
          "medical_clinical",
          "PRC MD",
          "Verified PRC licensed physician in internal medicine.",
          "https://www.linkedin.com/in/example-md",
          "approved",
          Date.now(),
          Date.now(),
        ],
      });

      // Valid applicant calibration exam submission auto-promotes applicant -> calibrated
      const calSubmit = await post(
        "/api/calibration",
        {
          domain: "medical_clinical",
          credentialType: "PRC MD",
          shiftAvailability: "manila_overnight",
          answers: medAnswers,
          rationaleText: medRationale,
        },
        secondCookie,
      );
      assert.equal(calSubmit.status, 201);
      const calBody = await calSubmit.json();
      assert.equal(calBody.summary.objectiveScore, 100);
      assert.equal(calBody.summary.maxScore, 100);
      assert.equal(calBody.summary.status, "passed");
      assert.equal(calBody.summary.qualityTier, "calibrated");
      assert.equal(calBody.summary.promoted, true);
      assert.equal(calBody.profile.credentialVerified, true);
      const attemptId = String(calBody.attempt.id);

      assert.equal(
        (
          await client.execute({
            sql: "SELECT role FROM applicants WHERE id=?",
            args: [secondId],
          })
        ).rows[0].role,
        "user",
        "Passing calibration never grants admin privileges",
      );

      const calPage = await fetch(origin + "/calibration", {
        headers: { Cookie: secondCookie },
      });
      assert.equal(calPage.status, 200);
      const calPageHtml = await calPage.text();
      assert.match(calPageHtml, /Domain Calibration/);
      assert.match(calPageHtml, /Calibrated/);

      // Admin-only 401/403 checks on /admin/specialists and /api/admin/specialists/*
      const unauthAdminSpecPage = await fetch(origin + "/admin/specialists", {
        redirect: "manual",
      });
      assert.ok(
        unauthAdminSpecPage.headers.get("location")?.endsWith("/login") ||
          (await unauthAdminSpecPage.text()).includes("url=/login"),
      );
      const forbiddenAdminSpecPage = await fetch(
        origin + "/admin/specialists",
        { headers: { Cookie: secondCookie } },
      );
      assert.match(
        await forbiddenAdminSpecPage.text(),
        /Administrator access required/,
      );
      assert.equal((await fetch(origin + "/api/admin/specialists")).status, 401);
      assert.equal(
        (
          await fetch(origin + "/api/admin/specialists", {
            headers: { Cookie: secondCookie },
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await mutate(
            `/api/admin/specialists/${secondId}`,
            { qualityTier: "senior_adjudicator", podReady: true },
            secondCookie,
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await mutate(
            `/api/admin/specialists/attempts/${attemptId}`,
            { status: "passed" },
            secondCookie,
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await mutate(
            `/api/admin/specialists/${secondId}`,
            { podReady: true },
            cookie,
            "https://attacker.example",
          )
        ).status,
        403,
      );

      // Admin inspects bench, updates tier/IAA/verification/pod_ready/notes & filters pod-ready
      const adminSpecPage = await fetch(origin + "/admin/specialists", {
        headers: { Cookie: cookie },
      });
      assert.equal(adminSpecPage.status, 200);
      const adminSpecHtml = await adminSpecPage.text();
      assert.match(adminSpecHtml, /Specialist Bench/);
      assert.match(adminSpecHtml, /second@example\.com/);

      const tierUpdate = await mutate(
        `/api/admin/specialists/${secondId}`,
        {
          qualityTier: "verified_specialist",
          iaaScore: 95,
          credentialVerified: true,
          ndaSigned: true,
          podReady: true,
          reviewerNotes: "Verified PRC MD license and clinical adjudication rigor.",
          attemptUpdate: { attemptId, status: "passed" },
        },
        cookie,
      );
      assert.equal(tierUpdate.status, 200);
      const tierBody = await tierUpdate.json();
      assert.equal(tierBody.specialist.qualityTier, "verified_specialist");
      assert.equal(tierBody.specialist.iaaScore, 95);
      assert.equal(tierBody.specialist.credentialVerified, true);
      assert.equal(tierBody.specialist.ndaSigned, true);
      assert.equal(tierBody.specialist.podReady, true);

      // Applicant GET /api/calibration must never leak internal reviewerNotes
      const applicantCalGet = await fetch(origin + "/api/calibration", {
        headers: { Cookie: secondCookie },
      });
      assert.equal(applicantCalGet.status, 200);
      const applicantCalData = await applicantCalGet.json();
      assert.equal(
        Object.hasOwn(applicantCalData.profile, "reviewerNotes"),
        false,
        "Internal reviewerNotes must not be exposed to applicants",
      );

      // Submitting a failing attempt later must not downgrade verified_specialist
      const failedAnswers = Object.fromEntries(
        Object.entries(medAnswers).map(([k, v]) => [k, v === "A" ? "D" : "A"]),
      );
      const retryFail = await post(
        "/api/calibration",
        {
          domain: "medical_clinical",
          credentialType: "PRC MD",
          shiftAvailability: "manila_overnight",
          answers: failedAnswers,
          rationaleText: medRationale,
        },
        secondCookie,
      );
      assert.equal(retryFail.status, 201);
      const retryFailBody = await retryFail.json();
      assert.equal(retryFailBody.summary.status, "failed");
      assert.equal(retryFailBody.summary.qualityTier, "verified_specialist");

      // Pod-ready filtering via /api/admin/specialists
      const filteredMatch = await fetch(
        origin +
          "/api/admin/specialists?domain=medical_clinical&quality_tier=verified_specialist&shift_availability=manila_overnight&pod_ready=true",
        { headers: { Cookie: cookie } },
      );
      assert.equal(filteredMatch.status, 200);
      const filteredMatchBody = await filteredMatch.json();
      assert.equal(filteredMatchBody.specialists.length, 1);
      assert.equal(filteredMatchBody.specialists[0].applicantId, secondId);
      assert.equal(filteredMatchBody.summary.podReadyTotal, 1);
      assert.equal(filteredMatchBody.summary.podReadyManilaOvernight, 1);
      assert.equal(
        filteredMatchBody.summary.podReadyByDomain.medical_clinical,
        1,
      );

      const filteredEmpty = await fetch(
        origin +
          "/api/admin/specialists?domain=legal_compliance&pod_ready=true",
        { headers: { Cookie: cookie } },
      );
      assert.equal(filteredEmpty.status, 200);
      assert.equal((await filteredEmpty.json()).specialists.length, 0);

      // /admin overview renders specialist bench summary
      const adminOverviewHtml = await (
        await fetch(origin + "/admin", { headers: { Cookie: cookie } })
      ).text();
      assert.match(adminOverviewHtml, /Pod-Ready bench/);
      assert.match(adminOverviewHtml, /\/admin\/specialists/);

      await client.execute({
        sql: "UPDATE applicants SET role='user' WHERE id=?",
        args: [id],
      });
      assert.equal(
        (
          await mutate(`/api/admin/applications/${applicationId}`, {
            status: "hired",
          })
        ).status,
        403,
        "Demotion revokes admin access for current session",
      );
      assert.equal(
        (
          await fetch(origin + "/api/admin/specialists", {
            headers: { Cookie: cookie },
          })
        ).status,
        403,
        "Demotion revokes specialist bench GET access",
      );
      assert.equal(
        (
          await mutate(
            `/api/admin/specialists/${secondId}`,
            { podReady: false },
            cookie,
          )
        ).status,
        403,
        "Demotion revokes specialist bench PATCH access",
      );
      const logout = await post("/api/auth/sign-out", {}, cookie);
      assert.equal(logout.status, 200);
      const stale = await post(
        "/api/applications",
        { jobId: "test-job" },
        cookie,
      );
      assert.equal(stale.status, 401);
    } catch (error) {
      console.error(output);
      throw error;
    } finally {
      child.kill("SIGTERM");
      await new Promise((resolve) => {
        if (child.exitCode !== null) resolve(null);
        else child.once("exit", resolve);
      });
      storage.close();
      client.close();
      await rm(directory, { recursive: true, force: true });
    }
  },
);
