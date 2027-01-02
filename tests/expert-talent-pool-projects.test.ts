import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { eq } from "drizzle-orm";
import { auditJobBeforePublish } from "../lib/admin-helpers";
import { isDomainProofRequired } from "../lib/assessment-gates";
import * as schema from "../lib/db/schema";
import {
  EXPERT_TALENT_POOL_PROJECTS,
  ensureExpertTalentPoolProjects,
} from "../lib/expert-talent-pool-projects";
import { formSchema } from "../lib/intake";
import {
  classifyOpportunity,
  formatCompensationSummary,
} from "../lib/role-metadata";
import { jobSchema } from "../lib/validation";

test("expert talent pool definitions satisfy job, intake, metadata, gate, and audit checks", () => {
  assert.equal(EXPERT_TALENT_POOL_PROJECTS.length, 3);
  const byId = new Map(EXPERT_TALENT_POOL_PROJECTS.map((p) => [p.id, p]));
  assert.ok(byId.has("medical-expert-talent-pool"));
  assert.ok(byId.has("legal-expert-talent-pool"));
  assert.ok(byId.has("vlm-expert-talent-pool"));

  for (const project of EXPERT_TALENT_POOL_PROJECTS) {
    const { id, ...jobPayload } = project;
    assert.ok(id.length > 0);
    const parsedJob = jobSchema.safeParse(jobPayload);
    assert.equal(
      parsedJob.success,
      true,
      `jobSchema rejected ${id}: ${parsedJob.success ? "" : parsedJob.error.message}`,
    );

    const parsedForm = formSchema.safeParse(project.intakeForm);
    assert.equal(
      parsedForm.success,
      true,
      `formSchema rejected ${project.id}: ${parsedForm.success ? "" : parsedForm.error.message}`,
    );

    assert.deepEqual(classifyOpportunity(project), {
      category: "talent_pool",
      label: "Future project pool",
      isSupplier: false,
    });

    const comp = formatCompensationSummary(project);
    assert.equal(comp.basis, "project");
    assert.equal(comp.primary, "Paid per project");

    assert.deepEqual(auditJobBeforePublish(project, "none"), []);
  }

  assert.equal(
    isDomainProofRequired(
      byId.get("medical-expert-talent-pool")!.intakeForm.assessment,
    ),
    true,
  );
  assert.equal(
    isDomainProofRequired(
      byId.get("legal-expert-talent-pool")!.intakeForm.assessment,
    ),
    true,
  );
  assert.equal(
    isDomainProofRequired(
      byId.get("vlm-expert-talent-pool")!.intakeForm.assessment,
    ),
    false,
  );
});

test("ensureExpertTalentPoolProjects seeds once and preserves admin edits on re-run", async () => {
  const dir = await mkdtemp(join(tmpdir(), "aces-expert-pools-"));
  const url = `file:${join(dir, "pools.db")}`;
  const client = createClient({ url });
  const database = drizzle(client, { schema });

  try {
    await migrate(database, { migrationsFolder: "./drizzle" });

    const first = await ensureExpertTalentPoolProjects(
      database as unknown as ReturnType<typeof import("../lib/db").db>,
    );
    assert.equal(first.inserted, 3);
    assert.equal(first.total, 3);

    const rows = await database.select().from(schema.jobs);
    assert.equal(rows.length, 3);
    const byId = new Map(rows.map((r) => [r.id, r]));
    assert.equal(
      byId.get("medical-expert-talent-pool")?.intakeForm?.assessment,
      "medical_clinical",
    );
    assert.equal(
      byId.get("legal-expert-talent-pool")?.intakeForm?.assessment,
      "legal_compliance",
    );
    assert.equal(
      byId.get("vlm-expert-talent-pool")?.intakeForm?.assessment,
      "vlm_multimodal",
    );
    for (const row of rows) {
      assert.equal(row.isActive, true);
      assert.equal(row.opportunityType, "future_project_pool");
    }

    const second = await ensureExpertTalentPoolProjects(
      database as unknown as ReturnType<typeof import("../lib/db").db>,
    );
    assert.equal(second.inserted, 0);

    await database
      .update(schema.jobs)
      .set({ title: "Custom Medical Title", isActive: false })
      .where(eq(schema.jobs.id, "medical-expert-talent-pool"));

    const third = await ensureExpertTalentPoolProjects(
      database as unknown as ReturnType<typeof import("../lib/db").db>,
    );
    assert.equal(third.inserted, 0);

    const edited = await database.query.jobs.findFirst({
      where: eq(schema.jobs.id, "medical-expert-talent-pool"),
    });
    assert.equal(edited?.title, "Custom Medical Title");
    assert.equal(edited?.isActive, false);
  } finally {
    client.close();
    await rm(dir, { recursive: true, force: true });
  }
});
