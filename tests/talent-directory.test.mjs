import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const read = p => readFileSync(p,"utf8");
const migrations = JSON.parse(read("drizzle/meta/_journal.json")).entries
  .map(({tag})=>read("drizzle/"+tag+".sql"));
const setup = migrations.findIndex(s=>s.includes("CREATE VIEW IF NOT EXISTS talent_source"));
const now=Date.now();
function fixture(){
  const db=new DatabaseSync(":memory:");
  for(const sql of migrations.slice(0,setup)) db.exec(sql);
  const add=db.prepare(`INSERT INTO applicants(id,full_name,email,preferred_work_setting,
    email_verified,talent_pool_opt_in,talent_pool_consent_status,talent_pool_consent_version,
    talent_pool_consent_decided_at,availability_confirmed_at,available_hours_per_week,
    skills_json,languages_json,time_zone,created_at,updated_at)
    VALUES(?,?,?,'Part-Time',1,1,'opted_in','2026-12-careers-v1',?,?,20,'["QA"]','["tl"]','Asia/Manila',?,?)`);
  for (const id of ["ready","legacy","old","verify","blocked","withdrawn","zero","missing","review","bad","none"])
    add.run(id,id,id+"@example.org",now,now,now,now);
  db.exec(`UPDATE applicants SET talent_pool_consent_version=NULL WHERE id='legacy';
    UPDATE applicants SET availability_confirmed_at=1 WHERE id='old';
    UPDATE applicants SET email_verified=0 WHERE id='verify';
    UPDATE applicants SET banned=1 WHERE id='blocked';
    UPDATE applicants SET talent_pool_consent_status='withdrawn' WHERE id='withdrawn';
    UPDATE applicants SET available_hours_per_week=0 WHERE id='zero';
    UPDATE applicants SET availability_confirmed_at=NULL WHERE id='missing';
    UPDATE applicants SET languages_json='oops' WHERE id='bad';
    UPDATE applicants SET talent_pool_opt_in=0 WHERE id='none';
    INSERT INTO p5_profiles(applicant,ambiguous,vetting,ref) VALUES('review',1,'failed','review-id');
    INSERT INTO jobs(id,title,department,role_type,work_setting,location,summary,description,requirements,created_at)
      VALUES ('a','First','QA','QA','Part-Time','PH','s','d','r',1),('b','Second','QA','QA','Part-Time','PH','s','d','r',2);
    INSERT INTO applications(id,applicant_id,job_id,resume_url,submitted_at)
      VALUES ('app1','ready','a','doc',1),('app2','ready','b','doc',2);`);
  db.exec(migrations[setup]);
  return db;
}

test("upgrade deduplicates applications and preserves evidence, history and consent",()=>{
  const db=fixture();
  const rows=db.prepare("SELECT * FROM talent_directory").all();
  assert.equal(rows.length,11);
  const matches=Object.fromEntries(rows.map(r=>[r.id,r.reason]));
  assert.deepEqual(matches,{ready:"ready",legacy:"renew",old:"expired",verify:"verify",blocked:"blocked",
    withdrawn:"withdrawn",zero:"hours",missing:"confirm",review:"review",bad:"details",none:"consent"});
  const applicant=rows.find(r=>r.id==="ready");
  assert.equal(applicant.application_count,2);
  assert.equal(applicant.latest_job,"Second");
  assert.equal(db.prepare("SELECT count(*) n FROM talent_invitations").get().n,0);
  const before=db.prepare("SELECT * FROM p5_profiles ORDER BY applicant").all();
  assert.equal(before.length,2);
  assert.equal(before[0].confirmed,now);
  assert.match(before[0].ref,/^[a-f0-9]{8}-.{4}-4.{3}-8.{3}-.{12}$/);
  db.exec(migrations[setup]);
  assert.deepEqual(db.prepare("SELECT * FROM p5_profiles ORDER BY applicant").all(),before);
  db.close();
});
test("verification and profile edits sync without replacing vetting or reactivating withdrawal",()=>{
  const db=fixture();
  const profile=()=>db.prepare("SELECT * FROM p5_profiles WHERE applicant='verify'").get();
  assert.equal(profile(),undefined);
  db.exec("UPDATE applicants SET email_verified=1 WHERE id='verify'");
  const ref=profile().ref;
  db.exec(`UPDATE p5_profiles SET vetting='passed', examiner='examiner' WHERE applicant='verify';
    UPDATE applicants SET availability_confirmed_at=availability_confirmed_at+1,available_hours_per_week=12 WHERE id='verify';`);
  assert.equal(profile().ref,ref);
  assert.equal(profile().vetting,"passed");
  assert.equal(profile().hours,12);
  db.exec("UPDATE applicants SET talent_pool_opt_in=0,talent_pool_consent_status='withdrawn' WHERE id='verify'");
  assert.equal(profile().confirmed,null);
  db.exec("UPDATE applicants SET availability_confirmed_at=availability_confirmed_at+1 WHERE id='verify'");
  assert.equal(profile().confirmed,null);
  db.close();
});
