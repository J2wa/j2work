import assert from "node:assert/strict";
import test from "node:test";
import { defaultForm, expired } from "../lib/intake";
import {
  locations,
  roleMatches,
  roleTime,
  mixFamilies,
  applicationMinutes,
} from "../lib/role-discovery";
import {
  countDiscovery,
  discoveryPayload,
  discoveryStats,
} from "../lib/discovery-metrics";
import { db, resetDbForTest } from "../lib/db";
import { migrate } from "drizzle-orm/libsql/migrator";

test("Location options separate countries, remote status, languages and home equipment", () => {
  assert.deepEqual(
    locations({ location: "Philippines · Home with equipment coordination" }),
    ["Philippines"],
  );
  assert.deepEqual(locations({ location: "Remote", remote: true }), []);
  assert.deepEqual(
    locations({ location: "British English", remote: true }),
    [],
  );
  assert.deepEqual(
    locations({ eligibleCountry: "Canada; Philippines", remote: true }),
    ["Canada", "Philippines"],
  );
  assert.deepEqual(
    locations({ location: "Philippines (Tagalog/English Remote)" }),
    ["Philippines"],
  );
  assert.deepEqual(
    locations({ location: "Southeast / East Asian languages" }),
    ["Southeast & East Asia"],
  );
});
test("Keywords match the active project data and include common aliases", () => {
  const role = {
    title: "AI Image Evaluator",
    workSetting: "Project-Basis",
    location: "Singapore",
    remote: true,
    summary: "Quality rating",
    languagesText: "English",
  };
  for (const term of [
    "multimodal",
    "qa Singapore",
    "Remote",
    "english",
    "image",
  ])
    assert.ok(roleMatches(role, term));
  assert.equal(roleMatches(role, "Attorney"), false);
  assert.equal(roleMatches({ ...role, remote: false }, "remote"), false);
});
test("Featured families keep each role and respect order within a discipline", () => {
  const list = [
    "Music",
    "Visual QA",
    "Audio QA",
    "Audio test",
    "Language rating",
  ].map((title) => ({ title }));
  assert.deepEqual(mixFamilies(list), [
    list[0],
    list[2],
    list[4],
    list[1],
    list[3],
  ]);
});
test("Estimates and schedule display do not conflate time and age", () => {
  const intakeForm = {
    ...defaultForm("voice"),
    eligibility:
      "18 or older · At least 8 hours per working day · One-year project",
    deadline: "2027-01-02",
  };
  assert.equal(
    roleTime({ intakeForm }),
    "At least 8 hours per working day · One-year project",
  );
  assert.ok(applicationMinutes({ intakeForm }) >= 3);
  assert.equal(expired(intakeForm, Date.parse("2027-01-02T15:59:59Z")), false);
  assert.equal(expired(intakeForm, Date.parse("2027-01-02T16:00:00Z")), true);
});
test("Anonymous search totals are aggregated without query or applicant data", async () => {
  assert.equal(
    discoveryPayload.safeParse({
      metric: "search",
      device: "mobile",
      query: "personal",
    }).success,
    false,
  );
  assert.equal(
    discoveryPayload.safeParse({
      metric: "search",
      device: "mobile",
      email: "example",
    }).success,
    false,
  );
  process.env.TURSO_DATABASE_URL = "file::memory:";
  resetDbForTest();
  try {
    await migrate(db(), { migrationsFolder: "./drizzle" });
    for (const metric of [
      "search",
      "empty_search",
      "empty_search",
      "first_open",
    ] as const)
      await countDiscovery({ device: "mobile", metric, elapsed: 2100 });
    const stats = await discoveryStats();
    assert.deepEqual(stats.devices[0], {
      device: "mobile",
      searches: 3,
      empty: 2,
      shortcuts: 0,
      seconds: 2.1,
    });
  } finally {
    db().$client.close();
    resetDbForTest();
  }
});
