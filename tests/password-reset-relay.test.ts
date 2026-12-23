import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { POST } from "../app/api/v1/workzone/password-reset/route";

test("recovery mail is signed, single-recipient and separate from invitations", async t => {
  const secret = randomBytes(48).toString("hex");
  const service = randomBytes(32).toString("hex");
  const recipient = "test@example.test";
  const b = {mailId:randomUUID(),nonce:randomBytes(32).toString("hex"),email:recipient,issuedAt:Date.now(),kind:"link"};
  const call = (payload:object, valid=true) => {
    const body = JSON.stringify(payload);
    return POST(new NextRequest("https://careers.acesintelligence.xyz/api/v1/workzone/password-reset",{
      method:"POST",body,headers:{"x-aces-service":"workzone",Authorization:"Bearer "+service,
      "x-aces-mail-proof":valid?createHmac("sha256",secret).update("reset-request/v1:"+body).digest("hex"):"bad"}}));
  };
  const saved={...process.env};
  try {
    Object.assign(process.env,{VERCEL_ENV:"preview",
      CAREERS_WORKZONE_SERVICE_TOKEN:service,WORKZONE_ONBOARDING_RELAY_SECRET:secret,
      WORKZONE_ORIGIN:"https://workplace.acesintelligence.xyz",RESEND_API_KEY:"test-only",
      RESEND_FROM_EMAIL:"sender@example.test"});
    const id = randomUUID();
    let target: string[] = [];
    let message = "";
    const send = t.mock.method(globalThis,"fetch",async (_url:string, init:RequestInit)=>{
      if (init.method==="POST") {
        const mail=JSON.parse(String(init.body)); target=mail.to; message=mail.text;
        return Response.json({id});
      }
      return Response.json({id,to:target,text:message,last_event:"delivered"});
    });
    assert.equal((await call(b)).status,404);
    process.env.VERCEL_ENV="production";
    assert.equal((await call(b,false)).status,403);
    assert.equal((await call({...b,pilot:false})).status,400);
    assert.equal((await call({...b,issuedAt:0})).status,403);
    assert.equal((await call({...b,cc:recipient})).status,400);
    assert.equal(send.mock.callCount(),0);
    const result=await call(b);
    assert.deepEqual(await result.json(),{accepted:true});
    assert.deepEqual(target,[recipient]);
    const token = createHmac("sha256",secret).update("reset-link/v1:"+b.mailId+":"+b.nonce).digest("hex");
    assert.ok(message.includes("https://workplace.acesintelligence.xyz/reset-password#"+token));
    assert.equal((await call({...b,mailId:randomUUID(),kind:"changed"})).status,200);
    assert.ok(!message.includes("https://"));
    assert.equal(send.mock.callCount(),2);
  } finally {process.env=saved;}
});
