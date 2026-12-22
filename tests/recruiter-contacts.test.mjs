import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { parseContacts, insertContacts, listContacts } from "../lib/recruiter-contacts.ts";

const row = {name:"Demo",email:"Example@example.org",source:"Email",role:"Video",
  domain:"",status:"",info:{},docs:[],check:""};
test("validate private imports without granting account privileges", () => {
  for (const change of [{email:""}, {role:""}, {consent:true}, {docs:[["Bad","javascript:void(0)"]]}]) {
    assert.throws(() => parseContacts(JSON.stringify([{...row,...change}])));
  }
  assert.throws(() => parseContacts(JSON.stringify([row,{...row,email:"example@example.org"}])));
  assert.equal(parseContacts(JSON.stringify([row]))[0].email, "example@example.org");
});
test("skip existing accounts and repeats without mutating users or creating outreach", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE applicants(email TEXT); INSERT INTO applicants VALUES ('KNOWN@example.org');");
  db.exec(readFileSync("drizzle/0012_recruiter_contacts.sql","utf8"));
  const items = parseContacts(JSON.stringify([row,{...row,email:"known@example.org"}]));
  const insert = () => db.prepare(insertContacts).run("actor",Date.now(),JSON.stringify(items)).changes;
  assert.equal(insert(),1);
  assert.equal(insert(),0);
  assert.equal(db.prepare(listContacts).all().length,1);
  assert.equal(db.prepare("SELECT count(*) AS n FROM applicants").get().n,1);
  db.exec("INSERT INTO applicants VALUES ('example@example.org')");
  assert.equal(db.prepare(listContacts).all().length,0);
  db.close();
});
