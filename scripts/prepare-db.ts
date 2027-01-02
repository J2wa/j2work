// A new dedicated database is migrated on deployment; absent credentials never
// fall back to ephemeral filesystem storage in production.
if (process.env.VERCEL_ENV === "preview") {
  const { execFileSync } = await import("node:child_process");
  execFileSync(process.execPath, ["--import", "tsx", "--test", "tests/verification.test.ts", "tests/application-consent.test.ts", "tests/unified-recruitment.test.ts", "tests/workzone-account-detection.test.ts", "tests/invitation-relay.test.ts", "tests/password-reset-relay.test.ts", "tests/onboarding-email-preview-sync.test.ts"], {
    stdio: "inherit",
    env: { PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: "test" },
  });
  execFileSync("npm", ["run", "test:talent"], { stdio: "inherit" });
}
if (process.env.TURSO_DATABASE_URL) {
  const { migrate } = await import("drizzle-orm/libsql/migrator");
  const { db } = await import("../lib/db");
  await migrate(db(), { migrationsFolder: "./drizzle" });
  const objects = await db().$client.execute(
    "SELECT name FROM sqlite_master WHERE name IN ('careers_onboarding_sync','careers_workzone_inbox_events','idx_careers_onboarding_status','idx_careers_wz_inbox_applicant')"
  );
  if (objects.rows.length !== 4) throw new Error("Careers migration 0014 is incomplete");
  await db().$client.execute("SELECT c.state, c.sections, f.slot, t.spec, r.granted, l.digest, e.action FROM verification_cases c, verification_files f, verification_templates t, verification_reviewers r, verification_links l, verification_events e LIMIT 0");
  if (process.env.VERCEL_ENV === "production") {
    const { checkVault } = await import("../lib/verification/storage");
    await checkVault();
    console.log("Verification 0019 and encrypted evidence storage round trip verified.");
  }
  // Fail the build before serving a form against an incomplete schema.
  await db().$client.execute("SELECT j.intake_form, a.submitted_answers FROM jobs j, applications a, talent_cards, intake_templates, recruitment_actions, recruitment_searches LIMIT 0");
  await db().$client.execute("SELECT j.opportunity_type, j.pay_unit, j.eligible_country, j.languages_text FROM jobs j, intake_drafts, application_activity_events, careers_funnel_events LIMIT 0");
  await db().$client.execute("SELECT c.revision, e.required, a.double_review, r.result, v.expires FROM linguist_cards c, linguist_exams e, linguist_attempts a, linguist_reviews r, linguist_audio v LIMIT 0");
  await db().$client.execute("SELECT p.status, f.mime_type FROM domain_expert_proofs p, domain_expert_proof_files f LIMIT 0");
  await db().$client.execute("SELECT i.status, i.pod_size, i.domains_json FROM partner_inquiries i LIMIT 0");
  await db().$client.execute("SELECT w.cache_key, w.status, w.checked_at FROM workzone_account_status_cache w LIMIT 0");
  console.log("Database migrations applied. Careers migrations 0014, 0016, 0017, 0018, 0019, 0020, 0021 and 0022 verified.");
  const { ensureExpertTalentPoolProjects } = await import("../lib/expert-talent-pool-projects");
  const seeded = await ensureExpertTalentPoolProjects(db());
  console.log(`Expert talent pool projects verified (${seeded.inserted} created, ${seeded.total} configured).`);
  if (process.env.VERCEL_ENV === "production" && process.env.P5_WORKFORCE_ENABLED === "1") {
    // Verify the directory migration without logging individual applicant information.
    const result = await db().$client.execute(
      "SELECT reason, count(*) AS total FROM talent_directory GROUP BY reason ORDER BY reason"
    );
    const audit = await db().$client.execute(
      `SELECT (SELECT count(*) FROM applications) AS applications,
              (SELECT count(DISTINCT applicant_id) FROM applications) AS applicants,
              (SELECT count(*) FROM talent_directory WHERE application_count>0) AS listed,
              (SELECT count(*) FROM talent_invitations WHERE state='sent' AND channel='email') AS emailsSent,
              (SELECT count(*) FROM talent_active_notices) AS activePortalNotices`
    );
    const totals = audit.rows[0];
    if (Number(totals.applicants) !== Number(totals.listed)) {
      throw new Error("Careers directory is missing applicants");
    }
    console.log("Careers application coverage", JSON.stringify(totals));
    console.log("Careers directory totals", JSON.stringify(Object.fromEntries(
      result.rows.map(row => [String(row.reason), Number(row.total)])
    )));
  }
} else {
  console.log(
    "Turso is not connected yet. Publishing the public pages with registration paused.",
  );
}

export {};
