import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { defaultForm } from "../lib/intake";
import { emptyFilters } from "../lib/network";
import { CURRENT_PRIVACY_NOTICE_VERSION } from "../lib/consent-constants";
test(
  "adaptive intake, snapshots, opt-in directory, invitations and access controls",
  { timeout: 90000 },
  async () => {
    const dir = await mkdtemp(join(tmpdir(), "ac-intake-"));
    const url = "file:" + join(dir, "careers.db"),
      origin = "http://127.0.0.1:3211";
    const client = createClient({ url });
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    const server = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        "3211",
      ],
      {
        env: {
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          TURSO_DATABASE_URL: url,
          BETTER_AUTH_SECRET: randomUUID() + randomUUID(),
          BETTER_AUTH_URL: origin,
          NODE_ENV: "production",
        },
        stdio: "inherit",
      },
    );
    const post = (path: string, data: unknown, cookie = "", method = "POST") =>
      fetch(origin + "/api/" + path, {
        method,
        headers: { cookie, origin, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    async function ok(response: Promise<Response>) {
      const r = await response;
      const body = await r.json();
      assert.ok(r.ok, JSON.stringify([r.url, r.status, body]));
      return body;
    }
    const info = {
      name: "Example Person",
      preferredWorkSetting: "Project-Basis",
      referredBy: "",
      phone: "",
      interestedRoles: [],
    };
    async function register(email: string) {
      const res = await post("auth/sign-up/email", {
        ...info,
        talentPoolOptIn: false,
        interestedRoles: "[]",
        password: randomUUID(),
        email,
      });
      if (!res.ok) assert.fail(await res.text());
      return {
        id: (await res.json()).user.id,
        cookie: res.headers
          .getSetCookie()
          .map((x) => x.split(";")[0])
          .join("; "),
      };
    }
    try {
      for (let i = 0; i < 80; i++) {
        try {
          if ((await fetch(origin + "/api/jobs")).ok) break;
        } catch {}
        await delay(250);
      }
      const { id, cookie } = await register("person@example.org");
      const admin = await register("admin@example.org");
      await client.execute({
        sql: "UPDATE applicants SET role='admin' WHERE id=?",
        args: [admin.id],
      });
      const action = (data: unknown) =>
        ok(post("admin/network", data, admin.cookie));
      const search = (extra = {}) =>
        action({
          op: "search",
          filters: { ...emptyFilters, ...extra },
          page: 0,
        });
      assert.equal((await post("admin/network", {}, cookie)).status, 403);
      assert.equal((await post("expertise", {})).status, 401);
      const details = {
        paths: ["expert", "collection"],
        values: {
          country: "PH",
          equipment: "Camera",
          credentials: "RN",
          specialty: "Nursing",
          hours: "20",
          languages: "Tagalog",
          skills: "Speech QA",
        },
      };
      const profile = await ok(
        post("expertise", { details, sequence: 1, revision: "" }, cookie),
      );
      assert.equal(
        (
          await post(
            "expertise",
            { details, sequence: profile.sequence, revision: "" },
            cookie,
          )
        ).status,
        409,
      );
      assert.equal((await search()).total, 0);
      const consent = (value: boolean) =>
        ok(
          post(
            "profile",
            {
              ...info,
              talentPoolOptIn: value,
              privacyNoticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
            },
            cookie,
            "PATCH",
          ),
        );
      const accepted = await consent(true);
      await client.execute({
        sql: "UPDATE applicants SET email_verified=1 WHERE id=?",
        args: [id],
      });
      assert.equal(
        (
          await search({
            domain: "nursing",
            language: "tagalog",
            equipment: "camera",
            path: "expert",
            available: true,
            skills: "speech",
            minimum: 20,
          })
        ).total,
        1,
      );
      await action({
        op: "verify",
        id,
        revision: profile.revision,
        verified: true,
      });
      assert.equal((await search({ verified: true })).total, 1);
      await action({
        op: "shortlist",
        ids: [id],
        item: "Batch A",
        remove: false,
      });
      assert.equal((await search({ shortlist: "Batch A" })).total, 1);
      await action({ op: "assessment", ids: [id], item: "speech_vla" });
      const form = {
        ...defaultForm("collection"),
        equipment: "Phone",
        questions: [{ label: "Capture setting", required: true }],
      };
      await action({ op: "template", name: "Mobile", form });
      const { job } = await ok(
        post(
          "admin/jobs",
          {
            title: "Photo collection",
            department: "Collection",
            roleType: "Contributor",
            workSetting: "Project-Basis",
            location: "Philippines",
            remote: true,
            summary: "Take photos",
            description: "Take original photos",
            requirements: "Smartphone",
            isActive: true,
            intakeForm: form,
          },
          admin.cookie,
        ),
      );
      const jobId = job.id;
      assert.equal(
        (await action({ op: "invite", ids: [id], item: jobId })).count,
        1,
      );
      const portal = await (
        await fetch(origin + "/careers/expertise", { headers: { cookie } })
      ).text();
      assert.match(portal, /Project invitation/);
      assert.match(portal, /Requested ·/);
      const submission = {
        details: { paths: ["collection"], values: details.values },
        version: JSON.stringify(job.intakeForm),
        attach: false,
        confirmed: true,
        answers: ["Home"],
      };
      assert.equal((await post("applications", { jobId }, cookie)).status, 422);
      assert.equal(
        (
          await post(
            "applications",
            { jobId, submission: { ...submission, answers: [""] } },
            cookie,
          )
        ).status,
        422,
      );
      const app = await ok(post("applications", { jobId, submission }, cookie));
      assert.equal(
        (await post("applications", { jobId, submission }, cookie)).status,
        409,
      );
      const entry = (await client.execute("SELECT * FROM applications"))
        .rows[0];
      assert.equal(entry.resume_url, "");
      assert.equal(entry.resume_version_id, null);
      assert.ok(!String(entry.submitted_answers).includes("Nursing"));
      assert.equal(
        (
          await fetch(
            origin + "/api/admin/applications/" + app.id + "/resume",
            { headers: { cookie: admin.cookie } },
          )
        ).status,
        404,
      );
      details.values.credentials = "Changed";
      await ok(
        post(
          "expertise",
          {
            details,
            sequence: accepted.eligibilitySequence,
            revision: profile.revision,
          },
          cookie,
        ),
      );
      assert.equal((await search({ verified: true })).total, 0);
      await consent(false);
      assert.equal((await search()).total, 0);
      assert.equal((await search({ job: jobId })).rows[0].application, app.id);
      assert.equal(
        (
          await action({
            op: "assessment",
            ids: [id],
            item: "medical_clinical",
          })
        ).count,
        0,
      );
      assert.equal(
        (await client.execute("SELECT submitted_answers FROM applications"))
          .rows[0].submitted_answers,
        entry.submitted_answers,
      );
    } finally {
      server.kill();
      client.close();
      await rm(dir, { recursive: true, force: true });
    }
  },
);
