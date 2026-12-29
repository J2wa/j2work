import test from "node:test";
import assert from "node:assert/strict";
import {
  clean,
  defaultForm,
  detailsSchema,
  expired,
  fieldsFor,
  formSchema,
  invalidDetails,
  pathKeys,
  validateSubmission,
  type Submission,
} from "../lib/intake";
test("each pathway supports optional details and multi-path deduplication", () => {
  for (const path of pathKeys) {
    const s = defaultForm(path);
    assert.ok(formSchema.safeParse(s).success);
    assert.ok(detailsSchema.safeParse({ paths: [path], values: {} }).success);
    const keys = fieldsFor([path, "general"], s);
    assert.equal(keys.length, new Set(keys).size);
  }
  assert.deepEqual(
    clean({
      paths: ["collection"],
      values: {
        equipment: "Phone",
        credentials: "hidden",
        specialty: "hidden",
      },
    }).values,
    { equipment: "Phone" },
  );
  assert.ok(
    invalidDetails({
      paths: ["voice"],
      values: { sample: "javascript:alert(1)" },
    }),
  );
  assert.equal(
    detailsSchema.safeParse({ paths: ["expert"], values: { verified: "yes" } })
      .success,
    false,
  );
});
test("form validation enforces project rules, confirmation, version and Manila deadline", () => {
  const s = {
    ...defaultForm("collection"),
    equipment: "Phone",
    questions: [{ label: "City?", required: true }],
  };
  const x: Submission = {
    details: {
      paths: ["collection"],
      values: { country: "PH", equipment: "Camera" },
    },
    answers: ["Manila"],
    version: JSON.stringify(s),
    confirmed: true,
    attach: false,
  };
  assert.equal(validateSubmission(s, x), undefined);
  for (const changes of [
    { confirmed: false },
    { version: "old" },
    { attach: true },
    { answers: [""] },
    { details: { paths: ["study"], values: {} } },
  ])
    assert.ok(validateSubmission(s, { ...x, ...changes } as Submission));
  s.deadline = "2026-12-30";
  assert.equal(expired(s, Date.parse("2026-12-30T15:59:59Z")), false);
  assert.equal(expired(s, Date.parse("2026-12-30T16:00:00Z")), true);
});
test("credentials, evidence and experience apply only when requested", () => {
  const form = defaultForm("expert");
  form.minYears = 2;
  form.credentials = "required";
  form.document = "required";
  form.sample = "required";
  form.resume = "required";
  const x: Submission = {
    details: {
      paths: ["expert"],
      values: {
        country: "PH",
        years: "2",
        credentials: "RN",
        document: "https://example.org/evidence",
        sample: "https://example.org/work",
      },
    },
    answers: [],
    confirmed: true,
    version: JSON.stringify(form),
    attach: true,
  };
  assert.equal(validateSubmission(form, x), undefined);
  for (const key of ["credentials", "document", "sample", "years"]) {
    assert.ok(
      validateSubmission(form, {
        ...x,
        details: {
          paths: ["expert"],
          values: { ...x.details.values, [key]: "" },
        },
      }),
    );
  }
  assert.ok(validateSubmission(form, { ...x, attach: false }));
  x.details.values.years = "1";
  assert.ok(validateSubmission(form, x));
});
