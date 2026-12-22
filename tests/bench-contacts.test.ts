import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { db, resetDbForTest } from "../lib/db";
import { run, input } from "../lib/p5-bench";
import { runContacts } from "../lib/contact-invitations";
import { insertContacts } from "../lib/recruiter-contacts";

test("private contacts, read-only preview, explicit permission, account and repeat suppression", async () => {
  const path=await mkdtemp(join(tmpdir(),"bench-contacts-"));
  const old={...process.env};
  try {
    delete process.env.VERCEL;
    delete process.env.TURSO_AUTH_TOKEN;
    process.env.TURSO_DATABASE_URL="file:"+join(path,"test.db");
    process.env.CAREERS_MAIL_DELIVERY_MODE="mock";
    resetDbForTest();
    await migrate(db(),{migrationsFolder:"./drizzle"});
    const c=db().$client;
    const add=(id:string,email:string)=>c.execute({
      sql:`INSERT INTO applicants(id,full_name,email,preferred_work_setting,role,email_verified,created_at,updated_at)
        VALUES(?,?,?,'Part-Time',?,1,1,1)`,
      args:[id,id,email,id==="r"?"admin":"user"],
    });
    await add("r","r@example.org");
    await add("user","user@example.org");
    await c.execute("INSERT INTO p5_recruiters VALUES('r','worker')");
    const rows=Array.from({length:80},(_,i)=>({name:"Test "+i,email:"person"+i+"@example.org",
      role:"Analyst",source:"Leads",status:i<4?"Inactive":"Available",check:"",domain:"QA"}));
    const emails=rows.map(r=>r.email);
    await c.execute({sql:insertContacts,args:["r",Date.now(),JSON.stringify(rows)]});
    const preview={op:"contactPreview" as const,emails};
    await assert.rejects(run("user",{op:"contactList"}));
    await assert.rejects(run("user",preview));
    const list=await runContacts("r",{op:"contactList"});
    assert.equal(list.rows?.length,80);
    const summary=await run("r",{op:"directory",search:"",page:0,pending:false});
    assert.ok("contacts" in summary && summary.contacts===80);
    const delivered:string[][]=[];
    const mock=()=>async (to:string[])=>{delivered.push(to);return "accepted" as const;};
    const view=await runContacts("r",{...preview,emails:[...emails,emails[0]]},mock);
    assert.ok(view.recipients && view.recipients.length===80);
    assert.equal(delivered.length,0);
    for(const table of ["contact_invitations","talent_invitations","talent_pool_outreach_queue"])
      assert.equal((await c.execute("SELECT * FROM "+table)).rows.length,0);
    const send={op:"contactSend" as const,emails,batch:view.batch,expires:view.expires,
      preview:view.preview,confirmed:true as const,permissionConfirmed:true as const};
    assert.throws(()=>input.parse({...send,confirmed:false}));
    assert.throws(()=>input.parse({...send,permissionConfirmed:false}));
    await assert.rejects(runContacts("r",{...send,emails:emails.slice(1)},mock));
    await assert.rejects(runContacts("r",{...send,expires:0},mock));
    await assert.rejects(runContacts("r",send,()=>undefined));
    await add("new","Person0@example.org");
    await assert.rejects(runContacts("r",send,mock));
    assert.equal(delivered.length,0);
    const updated=await runContacts("r",preview,mock);
    assert.ok(updated.recipients && updated.recipients.length===79);
    const confirmed={...send,emails:emails.slice(1),batch:updated.batch,expires:updated.expires,preview:updated.preview};
    await runContacts("r",confirmed,mock);
    await assert.rejects(runContacts("r",confirmed,mock));
    assert.deepEqual(delivered,[emails.slice(1).sort()]);
    assert.equal((await c.execute("SELECT * FROM applicants")).rows.length,3);
    assert.equal((await c.execute("SELECT * FROM contact_invitations WHERE state='accepted'")).rows.length,79);
    assert.equal((await c.execute("SELECT * FROM talent_invitations")).rows.length,0);
  } finally {
    db().$client.close(); resetDbForTest(); process.env=old;
    await rm(path,{recursive:true,force:true});
  }
});
