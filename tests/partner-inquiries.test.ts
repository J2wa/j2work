import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { db, resetDbForTest } from "../lib/db";
import { partnerInquiries, user } from "../lib/db/schema";
import {
  formatPartnerReferenceCode,
  parsePartnerDomains,
  partnerInquiryCreateSchema,
  partnerInquiryUpdateSchema,
} from "../lib/partner-inquiries";

test("partnerInquiryCreateSchema validates and normalizes input strictly", () => {
  const valid = partnerInquiryCreateSchema.safeParse({
    companyName: "  Acme AI Labs  ",
    contactName: "  Jordan Rivera  ",
    workEmail: "  JORDAN@ACME-AI.COM ",
    domains: ["Medical & Clinical", "Multimodal VLM"],
    podSize: "pilot_5_10",
    timeline: "immediate",
    workflowNotes: " Need EHR safety adjudication pod. ",
  });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.companyName, "Acme AI Labs");
    assert.equal(valid.data.contactName, "Jordan Rivera");
    assert.equal(valid.data.workEmail, "jordan@acme-ai.com");
    assert.equal(valid.data.workflowNotes, "Need EHR safety adjudication pod.");
  }

  assert.equal(
    partnerInquiryCreateSchema.safeParse({
      companyName: "A",
      contactName: "Jordan",
      workEmail: "jordan@acme.com",
      domains: ["Medical & Clinical"],
      podSize: "pilot_5_10",
    }).success,
    false,
  );
  assert.equal(
    partnerInquiryCreateSchema.safeParse({
      companyName: "Acme",
      contactName: "Jordan",
      workEmail: "not-an-email",
      domains: ["Medical & Clinical"],
      podSize: "pilot_5_10",
    }).success,
    false,
  );
  assert.equal(
    partnerInquiryCreateSchema.safeParse({
      companyName: "Acme",
      contactName: "Jordan",
      workEmail: "jordan@acme.com",
      domains: [],
      podSize: "pilot_5_10",
    }).success,
    false,
  );
  assert.equal(
    partnerInquiryCreateSchema.safeParse({
      companyName: "Acme",
      contactName: "Jordan",
      workEmail: "jordan@acme.com",
      domains: ["Unknown Bench"],
      podSize: "pilot_5_10",
    }).success,
    false,
  );
  assert.equal(
    partnerInquiryCreateSchema.safeParse({
      companyName: "Acme",
      contactName: "Jordan",
      workEmail: "jordan@acme.com",
      domains: ["Medical & Clinical"],
      podSize: "pilot_5_10",
      extraUnexpectedField: true,
    }).success,
    false,
  );
});

test("partnerInquiryUpdateSchema and helper functions behave safely", () => {
  assert.equal(
    partnerInquiryUpdateSchema.safeParse({
      status: "scoping",
      reviewerNotes: "NDA sent",
    }).success,
    true,
  );
  assert.equal(
    partnerInquiryUpdateSchema.safeParse({ status: "invalid_status" }).success,
    false,
  );
  assert.equal(
    partnerInquiryUpdateSchema.safeParse({ status: "new", extra: 1 }).success,
    false,
  );
  assert.equal(
    formatPartnerReferenceCode("a1b2c3d4-e5f6-7890-abcd-ef1234567890"),
    "POD-A1B2C3D4",
  );
  assert.deepEqual(
    parsePartnerDomains('["Medical & Clinical","Legal & Compliance"]'),
    ["Medical & Clinical", "Legal & Compliance"],
  );
  assert.deepEqual(parsePartnerDomains("not-json"), []);
  assert.deepEqual(parsePartnerDomains('{"bad":true}'), []);
  assert.deepEqual(parsePartnerDomains('[1, "Valid", null]'), ["Valid"]);
});

test("partner_inquiries migration is idempotent and supports insert, status filter, and admin update", async () => {
  const dir = await mkdtemp(join(tmpdir(), "j2work-partner-inq-"));
  const savedUrl = process.env.TURSO_DATABASE_URL;
  process.env.TURSO_DATABASE_URL = `file:${join(dir, "inquiries.db")}`;
  resetDbForTest();

  try {
    await migrate(db(), { migrationsFolder: "./drizzle" });
    await migrate(db(), { migrationsFolder: "./drizzle" });

    const now = new Date();
    await db().insert(user).values({
      id: "admin-inq-1",
      name: "Admin Reviewer",
      email: "admin-inq@example.test",
      emailVerified: true,
      role: "admin",
      preferredWorkSetting: "Full-Time",
      createdAt: now,
      updatedAt: now,
    });

    await db().insert(partnerInquiries).values({
      id: "inq-1",
      companyName: "Northstar AI",
      contactName: "Sam Lee",
      workEmail: "sam@northstar.test",
      domainsJson: JSON.stringify(["Medical & Clinical", "Legal & Compliance"]),
      podSize: "standard_10_30",
      timeline: "this_month",
      workflowNotes: "Clinical safety evaluation cohort.",
      status: "new",
      createdAt: now,
      updatedAt: now,
    });

    const newRows = await db()
      .select()
      .from(partnerInquiries)
      .where(eq(partnerInquiries.status, "new"));
    assert.equal(newRows.length, 1);
    assert.equal(newRows[0].companyName, "Northstar AI");
    assert.deepEqual(parsePartnerDomains(newRows[0].domainsJson), [
      "Medical & Clinical",
      "Legal & Compliance",
    ]);

    const updatedAt = new Date(now.getTime() + 60_000);
    const [updated] = await db()
      .update(partnerInquiries)
      .set({
        status: "scoping",
        reviewerNotes: "Sent client-blind sample roster.",
        reviewedBy: "admin-inq-1",
        reviewedAt: updatedAt,
        updatedAt,
      })
      .where(eq(partnerInquiries.id, "inq-1"))
      .returning();

    assert.equal(updated.status, "scoping");
    assert.equal(updated.reviewedBy, "admin-inq-1");
    assert.equal(updated.reviewerNotes, "Sent client-blind sample roster.");
  } finally {
    resetDbForTest();
    if (savedUrl === undefined) delete process.env.TURSO_DATABASE_URL;
    else process.env.TURSO_DATABASE_URL = savedUrl;
    await rm(dir, { recursive: true, force: true });
  }
});
