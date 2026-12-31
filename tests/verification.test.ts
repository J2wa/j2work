import test from "node:test";
import { verificationBlock } from "../lib/verification/application";
import {
  createEmailedApplicationIntake,
  resolveEmailedApplication,
} from "../lib/recruiter-resolution";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { once } from "node:events";
import { unzipSync } from "fflate";
import { migrate } from "drizzle-orm/libsql/migrator";
import { db, resetDbForTest } from "../lib/db";
import { dashboard, perform, validate } from "../lib/verification/server";
import { blank, presets, rating } from "../lib/verification/model";
import { checkVault } from "../lib/verification/storage";
import {
  upload,
  readFile,
  purge,
  validateFile,
} from "../lib/verification/files";
import { wave } from "../lib/verification/wav";
import { authorized, archive, sheet, report } from "../lib/verification/export";
import { withQualifications } from "../lib/linguists/store";
const pcm = (seconds: number, level = 2500) =>
  Buffer.from(
    wave(new Uint8Array(new Int16Array(16000 * seconds).fill(level).buffer)),
  );
test("Audio requirements, segment boundaries and weighted rubric", () => {
  const spec = { ...presets[0], prompts: presets[0].prompts.slice(0, 4) };
  assert.throws(() => validateFile(spec, "intro", pcm(44)));
  assert.throws(() => validateFile(spec, "sentence0", pcm(1, 0)));
  assert.throws(() => validateFile(spec, "sentence4", pcm(1)));
  assert.equal(rating([60, 100, 100, 100, 100, 100], true), 90);
  const form = {
    ...blank(spec),
    mode: "Continuous" as const,
    home: "Test",
    current: "Test",
    first: "Yes",
    cuts: [46, 47, 48, 49],
  };
  const files = [
    { slot: "combined", id: "file", mime: "audio/wav", seconds: 50 },
  ];
  validate(spec, form, files);
  assert.throws(() =>
    validate(spec, { ...form, cuts: [44, 43, 47, 48] }, files),
  );
});
test("Opt-in case, scoped evidence, independent ratings, consent, export, Workzone and withdrawal", async () => {
  const dir = await mkdtemp(join(tmpdir(), "verification-"));
  const store = new Map<string, Buffer>();
  const server = createServer(async (req, res) => {
    const key = String(req.headers["x-object"]),
      op = req.headers["x-operation"];
    if (req.headers["x-careers-key"] !== "fixture")
      return res.writeHead(401).end();
    if (op === "write") {
      const chunks = [];
      for await (const block of req) chunks.push(block);
      store.set(key, Buffer.concat(chunks));
    }
    if (op === "read") return res.end(store.get(key));
    if (op === "delete") store.delete(key);
    res.writeHead(204).end();
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  process.env.CAREERS_STORAGE_URL =
    "http://127.0.0.1:" + addr.port + "/careers-storage";
  process.env.CAREERS_STORAGE_KEY = "fixture";
  process.env.TURSO_DATABASE_URL = "file:" + dir + "/test.db";
  resetDbForTest();
  const q = db().$client;
  try {
    await checkVault();
    assert.equal(store.size, 0);
    await migrate(db(), { migrationsFolder: "./drizzle" });
    for (const id of ["a", "b", "admin", "super_admin"])
      await q.execute({
        sql: "INSERT INTO applicants(id,full_name,email,preferred_work_setting,role,created_at,updated_at) VALUES (?,?,?,'Part-Time',?,0,0)",
        args: [id, id, id + "@example.org", id.length > 1 ? id : "user"],
      });
    await q.execute(
      "INSERT INTO jobs(id,title,department,role_type,work_setting,location,summary,description,requirements,created_at,is_active) VALUES('j','Evaluator','QA','QA','Part-Time','PH','text','text','text',1,1)",
    );
    await q.execute(
      "INSERT INTO applications(id,applicant_id,job_id,resume_url,submitted_at,status) VALUES('x','a','j','legacy.pdf',1,'shortlisted')",
    );
    const act = async (who: string, b: unknown) =>
      JSON.parse(JSON.stringify(await perform(who, b)));
    const spec = {
      ...presets[6],
      intro: false,
      job: "j",
      client: "Test Partner",
    };
    await q.execute("UPDATE jobs SET is_active=0 WHERE id='j'");
    await assert.rejects(act("a", { action: "template", spec, draft: true }));
    await assert.rejects(act("admin", { action: "template", spec }));
    await act("admin", { action: "template", spec, draft: true });
    const manager = await dashboard("admin", true);
    assert.equal(manager.jobs[0].active, false);
    const draft = manager.templates[0];
    assert.equal(draft.enabled, false);
    const enable = { action: "toggle", id: draft.id, enabled: true };
    await assert.rejects(act("admin", enable));
    const tryStart = { action: "start", template: draft.id, consent: true };
    await assert.rejects(act("a", tryStart));
    await q.execute("UPDATE jobs SET is_active=1 WHERE id='j'");
    assert.ok(!(await dashboard("a")).templates.some((t) => t.id === draft.id));
    await act("admin", enable);
    await q.execute("UPDATE jobs SET is_active=0 WHERE id='j'");
    await assert.rejects(act("a", tryStart));
    await q.execute("UPDATE jobs SET is_active=1 WHERE id='j'");
    const view = await dashboard("a");
    assert.equal(view.cases.length, 0);
    const start = {
      action: "start",
      template: view.templates[0].id,
      consent: true,
    };
    await assert.rejects(act("a", { ...start, consent: false }));
    const { id } = await act("a", start);
    const open = { action: "open", id };
    await assert.rejects(act("b", open));
    assert.equal((await act("a", open)).spec.prompts.length, 4);
    assert.equal((await dashboard("admin", true)).cases.length, 0);
    const form = {
      ...blank(spec),
      first: "Yes",
      home: "Example home",
      current: "Example country",
      Identity: {
        kind: "Passport",
        country: "Example",
        expiry: "",
        back: false,
      },
      Residence: {
        kind: "Residence permit",
        country: "Example",
        expiry: "",
        back: false,
      },
    };
    const submit = { action: "save", id, form, submit: true, sharing: true };
    await assert.rejects(act("a", submit));
    for (let i = 0; i < 4; i++) await upload("a", id, "sentence" + i, pcm(1));
    await assert.rejects(act("a", submit));
    const doc = Buffer.from("%PDF-1.4\n" + "a".repeat(120) + "%%EOF");
    const file = await upload("a", id, "Identity", doc);
    await upload("a", id, "Residence", doc);
    assert.ok(!store.get(file.id)?.includes(doc));
    await act("a", submit);
    assert.ok(
      !String(
        (await q.execute("SELECT form FROM verification_cases")).rows[0].form,
      ).includes(form.home),
    );
    await assert.rejects(upload("a", id, "Identity", doc));
    await assert.rejects(readFile("b", id, file.id));
    await assert.rejects(readFile("admin", id, file.id));
    await assert.rejects(act("admin", { ...open, key: "Identity" }));
    const speech = await act("admin", { ...open, key: "Speech" });
    assert.equal(speech.form.Identity.kind, "");
    assert.equal(speech.files.length, 4);
    const grant = { action: "grant", reviewer: "admin", grant: true };
    await act("super_admin", grant);
    assert.deepEqual((await readFile("admin", id, file.id)).bytes, doc);
    await act("super_admin", { ...grant, grant: false });
    await assert.rejects(readFile("admin", id, file.id));
    const review = {
      action: "review",
      id,
      key: "Speech",
      notes: "Reviewed evidence",
      marks: [],
      read: false,
      intro: false,
      native: false,
      regional: false,
      outcome: "Approved",
    };
    for (const key of ["Identity", "Residence"])
      await act("super_admin", { ...review, key });
    const low = { ...review, marks: Array(5).fill(85), read: true };
    await assert.rejects(act("admin", low));
    await act("admin", { ...low, outcome: "Review" });
    const pass = { ...low, marks: Array(5).fill(97), native: true };
    await assert.rejects(act("admin", pass));
    assert.equal((await act("super_admin", pass)).state, "Approved");
    const sync = async (consent = "current") =>
      JSON.stringify(
        await withQualifications([
          {
            applicationId: "x",
            applicantId: "a",
            applicationStatus: "shortlisted",
            onboardingConsent: consent,
          } as never,
        ]),
      );
    assert.match(await sync(), /Advanced proficiency/);
    assert.doesNotMatch(await sync(), /Passport|Example home|Test Partner/);
    assert.doesNotMatch(await sync("missing"), /Advanced proficiency/);
    const { token } = await act("admin", { action: "share", id });
    const records = await authorized([], "", token, "Test download");
    assert.ok(unzipSync(sheet(records))["xl/worksheets/sheet1.xml"]);
    assert.equal(
      Buffer.from(await report(records))
        .subarray(0, 4)
        .toString(),
      "%PDF",
    );
    const zip = unzipSync(
      new Uint8Array(await new Response(archive(records)).arrayBuffer()),
    );
    assert.equal(Object.keys(zip).filter((k) => k.endsWith(".wav")).length, 5);
    assert.ok(!Object.values(zip).some((v) => Buffer.from(v).includes(doc)));
    await act("a", { action: "revoke", id });
    await assert.rejects(authorized([], "", token, "Test download"));
    await assert.rejects(authorized([id], "admin", "", "Test download"));
    await act("a", { action: "withdraw", id });
    assert.doesNotMatch(await sync(), /Advanced proficiency/);
    await assert.rejects(readFile("super_admin", id, file.id));
    await purge();
    assert.equal(store.size, 0);
    assert.equal(
      (await q.execute("SELECT status FROM applications")).rows[0].status,
      "shortlisted",
    );
  } finally {
    server.close();
    server.closeAllConnections();
    q.close();
    resetDbForTest();
    await rm(dir, { recursive: true, force: true });
  }
});

test("Only the six regional roles require approval for the same account, job and variety", async () => {
  const roles = [
    ["83c9c083-02b6-4406-b530-b166a4642470", "American English"],
    ["8e031a0b-66cb-4e46-bec6-e129a39058f5", "British English"],
    ["7c9e6e78-53dc-4e6a-8b3a-fbaf2f05de52", "Canadian English"],
    ["3a23475b-b3eb-4b66-942f-bbba0beed7c4", "Australian English"],
    ["694a0fd8-ae16-49f0-b7ae-537d0f303bfb", "South African English"],
    ["3429adba-3b90-4236-99c5-1d2bf15ba5dc", "Singapore English"],
  ];
  const dir = await mkdtemp(join(tmpdir(), "project-verification-"));
  process.env.TURSO_DATABASE_URL = "file:" + dir + "/test.db";
  resetDbForTest();
  const q = db().$client;
  try {
    await migrate(db(), { migrationsFolder: "./drizzle" });
    for (const id of ["a", "b", "admin"])
      await q.execute({
        sql: "INSERT INTO applicants(id,full_name,email,preferred_work_setting,role,created_at,updated_at) VALUES (?,?,?,'Part-Time',?,0,0)",
        args: [id, id, id + "@example.org", id === "admin" ? "admin" : "user"],
      });
    for (const id of [
      "2203b5f9-00e2-412b-9772-569458d2b3d4",
      "616157fc-fd6d-4c85-86be-820fda0004ae",
      "unrelated",
    ])
      assert.equal(await verificationBlock(db(), id, "a"), null);
    for (const [job, variety] of roles) {
      const check = () => verificationBlock(db(), job, "a");
      assert.equal((await check())?.variety, variety);
      assert.ok(await verificationBlock(db(), job));
      const set = async (state: string, target = job, region = variety) =>
        q.execute({
          sql: "INSERT OR REPLACE INTO verification_cases (id,owner,template,spec,attempt,state,created,expires) VALUES (?,'a',?,?,1,?,1,2)",
          args: [
            job,
            job,
            JSON.stringify({ ...presets[2], job: target, variety: region }),
            state,
          ],
        });
      await set("Approved", "");
      assert.ok(await check());
      await set("Approved", job, "Different region");
      assert.ok(await check());
      for (const state of [
        "Draft",
        "Submitted",
        "Retake",
        "Withdrawn",
        "Expired",
      ]) {
        await set(state);
        assert.ok(await check());
      }
      await set("Approved");
      assert.equal(await check(), null);
      assert.ok(await verificationBlock(db(), job, "b"));
    }
    const job = roles[0][0];
    await q.execute({
      sql: "INSERT INTO jobs(id,title,department,role_type,work_setting,location,summary,description,requirements,created_at,is_active) VALUES(?,'Renamed role','QA','QA','Part-Time','PH','text','text','text',1,1)",
      args: [job],
    });
    const intake = await createEmailedApplicationIntake("admin", {
      externalMessageRef: "mail:test:verify",
      senderEmail: "a@example.org",
      claimedName: "a",
      claimedPhone: "",
      jobId: job,
      submittedResumeRef: "local-fixture://test.pdf",
      submittedResumeName: "test.pdf",
    });
    if (!intake.ok) assert.fail(intake.error);
    const resolve = () =>
      resolveEmailedApplication("admin", intake.intake.id, {
        applicantId: "a",
        manualReviewConfirmed: true,
      });
    await q.execute({
      sql: "UPDATE verification_cases SET state='Withdrawn' WHERE id=?",
      args: [job],
    });
    const blocked = await resolve();
    assert.ok(!blocked.ok && blocked.code === "project_verification_required");
    assert.equal(
      (await q.execute("SELECT count(*) n FROM applications")).rows[0].n,
      0,
    );
    assert.equal(
      (await q.execute("SELECT count(*) n FROM resume_versions")).rows[0].n,
      0,
    );
    await q.execute({
      sql: "UPDATE verification_cases SET state='Approved' WHERE id=?",
      args: [job],
    });
    assert.ok((await resolve()).ok);
    await perform("a", { action: "withdraw", id: job });
    assert.ok(await verificationBlock(db(), job, "a"));
    assert.equal(
      (await q.execute("SELECT status FROM applications")).rows[0].status,
      "submitted",
    );
  } finally {
    q.close();
    resetDbForTest();
    await rm(dir, { recursive: true, force: true });
  }
});
