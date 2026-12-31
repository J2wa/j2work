import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { db, resetDbForTest } from "../lib/db";
import { executeAction, grade, clip } from "../lib/linguists/actions";
import {
  directory,
  mine,
  offers,
  withQualifications,
  requirement,
} from "../lib/linguists/store";
import { getRecruitmentApplicant } from "../lib/unified-recruitment";
import { skillTasks } from "../lib/linguists/tasks";
test("Cutoffs, critical misses, fresh prompts and audio constraints", () => {
  assert.ok(grade([1, 2], "", false).pass);
  assert.ok(!grade([2, 2], "", true).pass);
  const scores = [...Array(9).fill(1), 0];
  assert.ok(grade(scores, "Speech evaluator", false).pass);
  assert.ok(!grade(scores, "QA reviewer", false).pass);
  assert.ok(
    grade([...scores, ...Array(10).fill(1)], "QA reviewer", false).pass,
  );
  const original = skillTasks("Tagalog", "Listening", []);
  assert.equal(original.length, 2);
  assert.ok(
    skillTasks("Tagalog", "Listening", original).every(
      (t) => !original.some((o) => o.listen === t.listen),
    ),
  );
  assert.throws(() =>
    clip(
      "data:audio/webm;base64," +
        Buffer.from("invalid".repeat(100)).toString("base64"),
    ),
  );
});
test("Legacy isolation, independent grading, per-job gates, consent, and minimal Workzone data", async () => {
  const dir = await mkdtemp(join(tmpdir(), "linguist-"));
  process.env.TURSO_DATABASE_URL = "file:" + dir + "/test.db";
  resetDbForTest();
  const client = db().$client;
  try {
    await migrate(db(), { migrationsFolder: "./drizzle" });
    for (const id of ["a", "b", "r1", "r2", "r3"]) {
      await client.execute({
        sql: `INSERT INTO applicants(id,full_name,email,preferred_work_setting,languages_json,role,created_at,updated_at) VALUES (?,?,?,'Part-Time','["tl","English"]',?,0,0)`,
        args: [
          id,
          id,
          id + "@example.org",
          id.startsWith("r") ? "admin" : "user",
        ],
      });
    }
    await client.execute(
      "INSERT INTO jobs(id,title,department,role_type,work_setting,location,summary,description,requirements,created_at,is_active) VALUES('j','Evaluator','QA','QA','Part-Time','PH','text','text','text',1,1)",
    );
    await client.execute(
      "INSERT INTO applications(id,applicant_id,job_id,resume_url,submitted_at,status) VALUES('x','a','j','legacy.pdf',1,'shortlisted')",
    );
    const act = async (data: unknown, actor = "a") =>
      JSON.parse(
        JSON.stringify(await executeAction(data, actor, actor.startsWith("r"))),
      );
    const before = await mine("a");
    assert.deepEqual(before.legacy, ["Tagalog", "English"]);
    assert.equal(before.cards.length, 0);
    const profile = {
      language: "Tagalog",
      variety: "Manila",
      background: "First language",
      context: "Private childhood narrative",
      levels: Array(4).fill("Advanced"),
      roles: ["Speech evaluator"],
      years: "2",
      pairs: "",
      credentials: "",
      experience: "",
    };
    const { card } = await act({ action: "save", profile });
    await assert.rejects(
      act({ action: "save", profile: { ...profile, verified: true } }),
    );
    await assert.rejects(
      act({ action: "start", card, track: "Speaking" }, "b"),
    );
    const review = async (id: string, marks: number[], actor: string) => {
      await act({ action: "claim", id }, actor);
      return act(
        {
          action: "review",
          id,
          marks,
          outcome: "Score",
          critical: false,
          feedback: "Private feedback",
        },
        actor,
      );
    };
    const decl = await act({ action: "start", card, track: "Background" });
    await assert.rejects(act({ action: "claim", id: decl.id }, "b"));
    await review(decl.id, [2], "r1");
    assert.equal((await mine("a")).cards[0].attempts[0].state, "Passed");
    await act({
      action: "save",
      id: card,
      revision: 1,
      profile: { ...profile, context: "Revised background" },
    });
    assert.equal((await mine("a")).cards[0].attempts.length, 0);
    const exam = {
      language: "Tagalog",
      variety: "",
      title: "Translator pilot",
      role: "Translator",
      job: "j",
      required: true,
      skills: ["Reading"],
      guidelines: "Translate both sentences.",
      cases: [
        { prompt: "Translate the first sentence", key: "Private key one" },
        { prompt: "Translate the second sentence", key: "Private key two" },
      ],
    };
    assert.ok(!(await db().all(requirement("j", "a")))[0]);
    await assert.rejects(act({ action: "publish", exam }));
    await act({ action: "publish", exam }, "r1");
    const list = await offers();
    assert.ok(!JSON.stringify(list).includes("Private"));
    assert.ok((await db().all(requirement("j", "a")))[0]);
    await assert.rejects(act({ action: "start", track: list[0].id, card }));
    for (const track of ["Reading", list[0].id]) {
      const start = await act({ action: "start", track, card });
      assert.ok(!JSON.stringify(start).includes("Private key"));
      const { id } = start;
      const req = {
        action: "submit",
        id,
        answers: ["answer one", "answer two"],
        consent: true,
      };
      await assert.rejects(act(req, "b"));
      await act(req);
      await assert.rejects(act(req));
      const marks = track === "Reading" ? [2, 2] : [1, 1];
      assert.equal((await review(id, marks, "r1")).state, "Second review");
      await assert.rejects(review(id, marks, "r1"));
      if (track === "Reading") {
        assert.equal((await review(id, [0, 1], "r2")).state, "Adjudication");
        assert.equal((await review(id, marks, "r3")).state, "Passed");
      } else assert.equal((await review(id, marks, "r2")).state, "Passed");
    }
    assert.ok(!(await db().all(requirement("j", "a")))[0]);
    assert.ok((await db().all(requirement("j", "b")))[0]);
    assert.equal((await directory("r1")).entries.length, 0);
    const feed = async () =>
      withQualifications([(await getRecruitmentApplicant("a"))!]);
    assert.ok(!("languageQualifications" in (await feed())[0]));
    await client.execute(
      "UPDATE applicants SET talent_pool_opt_in=1,talent_pool_consent_status='opted_in',talent_pool_consent_version='2026-12-careers-v1',talent_pool_consent_decided_at=10 WHERE id='a'",
    );
    assert.equal((await directory("r1")).entries.length, 1);
    const allowed = await feed();
    assert.ok(JSON.stringify(allowed).includes("Translator pilot"));
    assert.ok(!JSON.stringify(allowed).includes("Private"));
    await client.execute(
      "UPDATE applicants SET talent_pool_consent_status='withdrawn' WHERE id='a'",
    );
    assert.ok(!("languageQualifications" in (await feed())[0]));
    assert.equal((await directory("r1")).entries.length, 0);
    assert.deepEqual((await mine("a")).legacy, before.legacy);
    assert.equal(
      (await client.execute("SELECT resume_url FROM applications WHERE id='x'"))
        .rows[0].resume_url,
      "legacy.pdf",
    );
  } finally {
    client.close();
    resetDbForTest();
    await rm(dir, { recursive: true, force: true });
  }
});
