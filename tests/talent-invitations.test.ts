import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { db, resetDbForTest } from "../lib/db";
import { runDirectory } from "../lib/talent-directory";
import { run, input } from "../lib/p5-bench";

test("directory and invitations use recruiter permissions, live consent and duplicate suppression", async () => {
  const path=await mkdtemp(join(tmpdir(),"careers-directory-"));
  const old={...process.env};
  try {
    delete process.env.VERCEL;
    delete process.env.TURSO_AUTH_TOKEN;
    process.env.TURSO_DATABASE_URL="file:"+join(path,"test.db");
    process.env.CAREERS_MAIL_DELIVERY_MODE="mock";
    resetDbForTest();
    await migrate(db(),{migrationsFolder:"./drizzle"});
    const c=db().$client;
    for(const id of ["r","one","two","legacy","optout"]){
      await c.execute({
        sql:`INSERT INTO applicants(id,full_name,email,preferred_work_setting,role,email_verified,
          talent_pool_opt_in,talent_pool_consent_status,talent_pool_consent_version,
          talent_pool_consent_decided_at,created_at,updated_at)
          VALUES(?,?,?,'Part-Time',?,1,1,'opted_in',?,1,1,1)`,
        args:[id,id,id+"@example.org",id==="r"?"admin":"user",id==="legacy"?null:"2026-12-careers-v1"]
      });
    }
    await c.execute("INSERT INTO p5_recruiters VALUES('r','employee')");
    await c.execute("UPDATE applicants SET talent_pool_consent_status='withdrawn' WHERE id='optout'");
    const list={op:"directory",pending:false,page:0,search:""} as const;
    await assert.rejects(run("one",list));
    const page=await runDirectory("r",list);
    assert.ok("total" in page && page.total===4 && page.pending===3);
    const ids=["one","two","one","legacy","optout"];
    const sent:string[]=[];
    const mock=()=>async (email:string)=>{ sent.push(email); return "sent" as const; };
    const preview=await runDirectory("r",{op:"previewInvites",ids},mock);
    assert.ok("recipients" in preview && preview.recipients.length===3);
    assert.equal(sent.length,0);
    assert.equal(preview.recipients.find(r=>r.id==="legacy")?.channel,"portal");
    const cmd={op:"sendInvites" as const,ids:preview.recipients.map(r=>String(r.id)),batch:crypto.randomUUID(),preview:preview.preview,confirmed:true as const};
    assert.throws(()=>input.parse({...cmd,confirmed:false}));
    await assert.rejects(runDirectory("r",{...cmd,ids},mock));
    await c.execute("UPDATE applicants SET email='new@example.org' WHERE id='two'");
    await assert.rejects(runDirectory("r",cmd,mock));
    await c.execute("UPDATE applicants SET email='two@example.org',talent_pool_opt_in=0 WHERE id='two'");
    await runDirectory("r",cmd,mock);
    await runDirectory("r",cmd,mock);
    await runDirectory("r",{...cmd,batch:crypto.randomUUID()},mock);
    assert.deepEqual(sent,["one@example.org"]);
    const rows=await c.execute("SELECT state FROM talent_invitations");
    assert.equal(rows.rows.length,2);
    const notices=await c.execute("SELECT applicant FROM talent_active_notices");
    assert.deepEqual(notices.rows.map(r=>r.applicant),["legacy"]);
    await c.execute("UPDATE applicants SET talent_pool_opt_in=0 WHERE id='legacy'");
    assert.equal((await c.execute("SELECT applicant FROM talent_active_notices")).rows.length,0);
    assert.equal(rows.rows[0].state,"sent");
    await run("one",{op:"confirm",skills:["QA"],languages:["tl"],zone:"Asia/Manila",hours:10});
    const {snapshot}=await import("../lib/p5-bench");
    assert.equal((await snapshot("one")).available,10);
    const active=await runDirectory("r",list);
    assert.ok("ready" in active && active.ready===1);
  } finally {
    db().$client.close();
    resetDbForTest();
    process.env=old;
    await rm(path,{recursive:true,force:true});
  }
});
