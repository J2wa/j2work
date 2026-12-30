import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  copyFile,
  rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
test("Upgrade preserves existing users, credentials, resumes, jobs, applications and unique constraint; promotion is idempotent", async () => {
  const directory = await mkdtemp(join(tmpdir(), "aces-migration-test-"));
  const url = `file:${join(directory, "legacy.db")}`;
  const client = createClient({ url });
  try {
    const old = join(directory, "drizzle");
    await mkdir(join(old, "meta"), { recursive: true });
    const journal = JSON.parse(
      await readFile("drizzle/meta/_journal.json", "utf8"),
    );
    journal.entries = journal.entries.slice(0, 1);
    await writeFile(join(old, "meta/_journal.json"), JSON.stringify(journal));
    await copyFile(
      "drizzle/0000_green_adam_warlock.sql",
      join(old, "0000_green_adam_warlock.sql"),
    );
    await migrate(drizzle(client), { migrationsFolder: old });
    await client.execute(
      "INSERT INTO applicants (id,full_name,email,preferred_work_setting,resume_url,created_at,updated_at) VALUES ('a','Existing User','existing@example.com','Part-Time','private-resume',0,0)",
    );
    await client.execute(
      "INSERT INTO accounts (id,account_id,provider_id,user_id,password,created_at,updated_at) VALUES ('account','a','credential','a','existing-password-hash',0,0)",
    );
    await client.execute(
      "INSERT INTO jobs (id,title,department,role_type,work_setting,location,summary,description,requirements,created_at) VALUES ('j','Existing Job','QA','QA','Part-Time','PH','Summary','Description','Requirements',0)",
    );
    await client.execute(
      "INSERT INTO applications (id,applicant_id,job_id,resume_url,submitted_at) VALUES ('application','a','j','submitted-resume',0)",
    );
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    const row = (await client.execute("SELECT * FROM applicants")).rows[0];
    assert.equal(row.role, "user");
    assert.equal(row.resume_url, "private-resume");
    assert.equal(
      (await client.execute("SELECT password FROM accounts")).rows[0].password,
      "existing-password-hash",
    );
    assert.equal(
      (await client.execute("SELECT resume_url FROM applications")).rows[0]
        .resume_url,
      "submitted-resume",
    );
    assert.equal(
      (await client.execute("SELECT COUNT(*) AS n FROM application_emails"))
        .rows[0].n,
      0,
      "Do not retroactively notify for old applications",
    );
    await assert.rejects(
      client.execute(
        "INSERT INTO applications (id,applicant_id,job_id,resume_url,submitted_at) VALUES ('duplicate','a','j','another',0)",
      ),
    );
    const run = (email: string) =>
      spawnSync(
        process.execPath,
        ["--import", "tsx", "scripts/promote-admin.ts", email],
        {
          env: {
            ...process.env,
            TURSO_DATABASE_URL: url,
            TURSO_AUTH_TOKEN: "",
            VERCEL: "",
          },
          encoding: "utf8",
        },
      );
    assert.equal(run("missing@example.com").status, 1);
    assert.equal(run("not-an-email").status, 1);
    for (let i = 0; i < 2; i++) {
      const result = run("EXISTING@example.com");
      assert.equal(result.status, 0, result.stderr);
    }
    assert.equal(
      (await client.execute("SELECT role FROM applicants")).rows[0].role,
      "admin",
    );
    assert.equal(
      (await client.execute("SELECT password FROM accounts")).rows[0].password,
      "existing-password-hash",
    );
    // Verify additive specialist_profiles & calibration_attempts tables and 1:1 unique index
    assert.equal(
      (await client.execute("SELECT COUNT(*) AS n FROM specialist_profiles"))
        .rows[0].n,
      0,
    );
    assert.equal(
      (await client.execute("SELECT COUNT(*) AS n FROM calibration_attempts"))
        .rows[0].n,
      0,
    );
    await client.execute(
      "INSERT INTO specialist_profiles (id,applicant_id,primary_domain,quality_tier,shift_availability,calibration_score,updated_at) VALUES ('sp1','a','medical_clinical','calibrated','manila_overnight',100,0)",
    );
    await assert.rejects(
      client.execute(
        "INSERT INTO specialist_profiles (id,applicant_id,primary_domain,quality_tier,shift_availability,calibration_score,updated_at) VALUES ('sp2','a','legal_compliance','calibrated','manila_overnight',80,0)",
      ),
      "specialist_profiles enforces 1:1 unique index on applicant_id",
    );
    await client.execute(
      "INSERT INTO calibration_attempts (id,applicant_id,domain,objective_score,max_score,answers_json,rationale_text,status,created_at) VALUES ('ca1','a','medical_clinical',100,100,'{}','Detailed clinical adjudication rationale for migration verification test.','passed',0)",
    );
    assert.equal(
      (
        await client.execute(
          "SELECT quality_tier, credential_verified, nda_signed, pod_ready FROM specialist_profiles WHERE applicant_id='a'",
        )
      ).rows[0].pod_ready,
      0,
    );
    // Verify migration 0017 additive columns and tables
    await client.execute(
      "SELECT opportunity_type, pay_unit, pay_summary_note, eligible_country, languages_text FROM jobs LIMIT 0",
    );
    await client.execute(
      "INSERT INTO intake_drafts (applicant_id, scope_key, spec_version, card_revision, draft_json, updated_at, expires_at) VALUES ('a', 'job:j', '{}', 'rev1', '{}', 0, 1000)",
    );
    assert.equal(
      (await client.execute("SELECT COUNT(*) AS n FROM intake_drafts")).rows[0].n,
      1,
    );
    await client.execute(
      "INSERT INTO application_activity_events (id, application_id, event_type, label, actor_role, created_at) VALUES ('ev1', 'application', 'submitted', 'Application submitted', 'applicant', 0)",
    );
    assert.equal(
      (
        await client.execute(
          "SELECT COUNT(*) AS n FROM application_activity_events",
        )
      ).rows[0].n,
      1,
    );
    await client.execute(
      "INSERT INTO careers_funnel_events (id, event_name, device_class, flow_type, created_at) VALUES ('fn1', 'role_view', 'mobile', 'standard', 0)",
    );
    assert.equal(
      (await client.execute("SELECT COUNT(*) AS n FROM careers_funnel_events"))
        .rows[0].n,
      1,
    );
  } finally {
    client.close();
    await rm(directory, { recursive: true, force: true });
  }
});
