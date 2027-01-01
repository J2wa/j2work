import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { db, resetDbForTest } from "../lib/db";
import {
  DOMAIN_PROOF_REQUIRED_DOMAINS,
  SKILL_COOLDOWN_WINDOW_MS,
  adminDomainProofReviewSchema,
  buildVaultPhotoRef,
  domainProofSubmitSchema,
  evaluateDomainGate,
  evaluateSkillCooldown,
  hasBasicSkillProfile,
  hasProfilePhoto,
  isDomainProofRequired,
  parseVaultPhotoRef,
  sanitizeProofFileName,
  sniffProofFile,
} from "../lib/assessment-gates";

test("Domain proof requirement separates credentialed domains from skill tracks", () => {
  assert.deepEqual(
    [...DOMAIN_PROOF_REQUIRED_DOMAINS],
    ["medical_clinical", "legal_compliance"],
  );
  assert.equal(isDomainProofRequired("medical_clinical"), true);
  assert.equal(isDomainProofRequired("legal_compliance"), true);
  assert.equal(isDomainProofRequired("vlm_multimodal"), false);
  assert.equal(isDomainProofRequired("speech_vla"), false);
});

test("Profile photo vault reference validation and parsing", () => {
  const id = "11111111-2222-4333-8444-555555555555";
  const ref = buildVaultPhotoRef(id, "jpg");
  assert.equal(ref, `vault:${id}:jpg`);
  assert.equal(hasProfilePhoto(ref), true);
  assert.deepEqual(parseVaultPhotoRef(ref), {
    objectId: id,
    ext: "jpg",
    mime: "image/jpeg",
  });
  assert.equal(hasProfilePhoto("https://example.com/photo.png"), true);
  assert.equal(hasProfilePhoto("http://example.com/photo.png"), false);
  assert.equal(hasProfilePhoto("vault:bad:jpg"), false);
  assert.equal(hasProfilePhoto(""), false);
  assert.equal(hasProfilePhoto(null), false);
});

test("sniffProofFile validates magic bytes for PDF, JPG, PNG, and WebP", () => {
  const pdfBytes = Buffer.from("%PDF-1.7\n1 0 obj<<>>endobj\n%%EOF");
  assert.deepEqual(sniffProofFile(pdfBytes), {
    ext: "pdf",
    mime: "application/pdf",
  });
  const truncatedPdf = Buffer.from("%PDF-1.7\nno end marker");
  assert.equal(sniffProofFile(truncatedPdf), null);

  const jpgBytes = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1,
  ]);
  assert.deepEqual(sniffProofFile(jpgBytes), {
    ext: "jpg",
    mime: "image/jpeg",
  });

  const pngBytes = new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13,
  ]);
  assert.deepEqual(sniffProofFile(pngBytes), {
    ext: "png",
    mime: "image/png",
  });

  const webpBytes = Buffer.from("RIFF\x24\x00\x00\x00WEBP");
  assert.deepEqual(sniffProofFile(webpBytes), {
    ext: "webp",
    mime: "image/webp",
  });

  assert.equal(sniffProofFile(Buffer.from("plain text file content")), null);
  assert.equal(
    sanitizeProofFileName("../../PRC License (2026).JPEG", "jpg"),
    "PRC License _2026_.jpg",
  );
});

test("hasBasicSkillProfile and evaluateSkillCooldown enforce Performance-Gated Ladder rules", () => {
  assert.deepEqual(
    hasBasicSkillProfile({
      name: "Maria",
      timeZone: "Asia/Manila",
      skills: ["RLHF"],
      languages: [],
    }),
    { ok: true, missing: [] },
  );
  const incomplete = hasBasicSkillProfile({
    name: "",
    timeZone: "",
    skills: [],
    languages: [],
  });
  assert.equal(incomplete.ok, false);
  assert.equal(incomplete.missing.length, 3);

  const now = 1_800_000_000_000;
  assert.equal(evaluateSkillCooldown([now - 1000], now).blocked, false);
  const blocked = evaluateSkillCooldown([now - 2000, now - 1000], now);
  assert.equal(blocked.blocked, true);
  assert.equal(blocked.failedInWindow, 2);
  assert.equal(blocked.retryAfterMs, now - 2000 + SKILL_COOLDOWN_WINDOW_MS);

  const expired = evaluateSkillCooldown(
    [now - SKILL_COOLDOWN_WINDOW_MS - 1000, now - 1000],
    now,
  );
  assert.equal(expired.blocked, false);
  assert.equal(expired.failedInWindow, 1);
});

test("evaluateDomainGate enforces photo, domain proof, grandfathering, and cooldown", () => {
  const okBasic = { ok: true, missing: [] };
  const noBasic = { ok: false, missing: ["time zone"] };

  // Missing photo blocks everything
  assert.equal(
    evaluateDomainGate({
      domain: "vlm_multimodal",
      hasProfilePhoto: false,
      basicProfile: okBasic,
      proofStatus: null,
      failedTimestampsMs: [],
    }).reason,
    "profile_photo_required",
  );

  // Credentialed domain blocks until proof approved
  for (const status of [null, "pending", "needs_revision", "rejected"] as const) {
    const res = evaluateDomainGate({
      domain: "medical_clinical",
      hasProfilePhoto: true,
      basicProfile: okBasic,
      proofStatus: status,
      failedTimestampsMs: [],
    });
    assert.equal(res.allowed, false);
    assert.equal(res.reason, "domain_proof_required");
    assert.equal(res.proofStatus, status);
  }

  // Approved or grandfathered unlocks credentialed domain
  assert.equal(
    evaluateDomainGate({
      domain: "legal_compliance",
      hasProfilePhoto: true,
      basicProfile: okBasic,
      proofStatus: "approved",
      failedTimestampsMs: [],
    }).allowed,
    true,
  );
  assert.equal(
    evaluateDomainGate({
      domain: "medical_clinical",
      hasProfilePhoto: true,
      basicProfile: okBasic,
      proofStatus: null,
      failedTimestampsMs: [],
      alreadyPassedDomain: true,
    }).allowed,
    true,
  );

  // Skill track requires basic profile (no proof needed) and enforces cooldown
  assert.equal(
    evaluateDomainGate({
      domain: "speech_vla",
      hasProfilePhoto: true,
      basicProfile: noBasic,
      proofStatus: null,
      failedTimestampsMs: [],
    }).reason,
    "profile_details_required",
  );
  const now = Date.now();
  assert.equal(
    evaluateDomainGate({
      domain: "vlm_multimodal",
      hasProfilePhoto: true,
      basicProfile: okBasic,
      proofStatus: null,
      failedTimestampsMs: [now - 5000, now - 1000],
      nowMs: now,
    }).reason,
    "cooldown",
  );
  assert.equal(
    evaluateDomainGate({
      domain: "vlm_multimodal",
      hasProfilePhoto: true,
      basicProfile: okBasic,
      proofStatus: null,
      failedTimestampsMs: [],
    }).allowed,
    true,
  );
});

test("Zod schemas validate domain proof submission and admin review feedback", () => {
  assert.equal(
    domainProofSubmitSchema.safeParse({
      domain: "medical_clinical",
      credentialTitle: "PRC RN",
      proofSummary:
        "Licensed registered nurse in the Philippines with 5 years ICU experience.",
      supportingUrl: "https://www.linkedin.com/in/example-rn",
    }).success,
    true,
  );
  // Non-credentialed domain rejected
  assert.equal(
    domainProofSubmitSchema.safeParse({
      domain: "vlm_multimodal",
      credentialTitle: "QA Lead",
      proofSummary: "Experienced multimodal reviewer working on OCR datasets.",
      supportingUrl: "",
    }).success,
    false,
  );
  // Insecure URL rejected
  assert.equal(
    domainProofSubmitSchema.safeParse({
      domain: "legal_compliance",
      credentialTitle: "Attorney",
      proofSummary: "Bar admitted attorney with corporate contract QA background.",
      supportingUrl: "http://example.com/profile",
    }).success,
    false,
  );
  // Admin review requires note for rejection/revision
  assert.equal(
    adminDomainProofReviewSchema.safeParse({ status: "approved" }).success,
    true,
  );
  assert.equal(
    adminDomainProofReviewSchema.safeParse({
      status: "needs_revision",
      reviewerNotes: "",
    }).success,
    false,
  );
  assert.equal(
    adminDomainProofReviewSchema.safeParse({
      status: "rejected",
      reviewerNotes: "Document name does not match applicant profile.",
    }).success,
    true,
  );
});

test("Migration 0020 creates domain_expert_proofs and cascades file deletion", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gates-"));
  process.env.TURSO_DATABASE_URL = "file:" + dir + "/test.db";
  resetDbForTest();
  const client = db().$client;
  try {
    await migrate(db(), { migrationsFolder: "./drizzle" });
    await client.execute({
      sql: `INSERT INTO applicants(id,full_name,email,preferred_work_setting,created_at,updated_at) VALUES ('u1','Test Doc','doc@example.com','Part-Time',1,1)`,
      args: [],
    });
    await client.execute({
      sql: `INSERT INTO domain_expert_proofs(id,applicant_id,domain,credential_title,proof_summary,supporting_url,status,created_at,updated_at) VALUES ('p1','u1','medical_clinical','PRC MD','Board certified internal medicine physician.','', 'pending',1,1)`,
      args: [],
    });
    await client.execute({
      sql: `INSERT INTO domain_expert_proof_files(id,proof_id,applicant_id,file_name,mime_type,size_bytes,created_at) VALUES ('f1','p1','u1','license.pdf','application/pdf',2048,1)`,
      args: [],
    });

    // Unique (applicant_id, domain) enforced
    await assert.rejects(() =>
      client.execute({
        sql: `INSERT INTO domain_expert_proofs(id,applicant_id,domain,credential_title,proof_summary,supporting_url,status,created_at,updated_at) VALUES ('p2','u1','medical_clinical','PRC RN','Duplicate domain row should fail.','', 'pending',2,2)`,
        args: [],
      }),
    );

    // Deleting applicant cascades proof and proof file rows
    await client.execute({ sql: "PRAGMA foreign_keys = ON" });
    await client.execute({ sql: "DELETE FROM applicants WHERE id='u1'" });
    assert.equal(
      (await client.execute("SELECT count(*) n FROM domain_expert_proofs")).rows[0]
        .n,
      0,
    );
    assert.equal(
      (await client.execute("SELECT count(*) n FROM domain_expert_proof_files"))
        .rows[0].n,
      0,
    );
  } finally {
    resetDbForTest();
    await rm(dir, { recursive: true, force: true });
  }
});
