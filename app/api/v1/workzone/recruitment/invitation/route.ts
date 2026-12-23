import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { applicantEmailConfiguration } from "@/lib/email";
import { verifyWorkzoneServiceRequest } from "@/lib/service-auth";
import { isUnifiedRecruitmentEnabled } from "@/lib/p3-flags";
import { getRecruitmentApplicant } from "@/lib/unified-recruitment";

const requestSchema = z.strictObject({
  mailId: z.uuid(), nonce: z.string().regex(/^[0-9a-f]{64}$/),
  applicantId: z.string().min(1).max(100), applicationId: z.string().min(1).max(120),
  email: z.email(), issuedAt: z.number().int(), pilot: z.boolean()
});
const reply = (status: number, data: object = {}) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(req: NextRequest) {
  const mode = process.env.CAREERS_ONBOARDING_MAIL_MODE;
  if (process.env.VERCEL_ENV !== "production" || !isUnifiedRecruitmentEnabled() ||
      (mode !== "live" && mode !== "pilot")) return reply(404);
  const auth = verifyWorkzoneServiceRequest(req, "recruitment:invite");
  if (!auth.ok) return auth.response;
  const secret = process.env.WORKZONE_ONBOARDING_RELAY_SECRET;
  const config = applicantEmailConfiguration();
  if (!secret || secret.length < 43 || !config || process.env.WORKZONE_ORIGIN !== "https://workplace.acesintelligence.xyz")
    return reply(503);
  try {
    const raw = await req.text();
    if (raw.length > 2048) return reply(413);
    const sign = (value: string) => createHmac("sha256", secret).update(value).digest();
    const proof = req.headers.get("x-aces-mail-proof") ?? "";
    if (!/^[0-9a-f]{64}$/.test(proof) || !timingSafeEqual(Buffer.from(proof,"hex"), sign("request/v1:"+raw))) return reply(403);
    const parsed = requestSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return reply(400);
    const b = parsed.data;
    if (Math.abs(Date.now() - b.issuedAt) > 120000 || b.pilot !== (mode === "pilot")) return reply(403);
    const to = b.email.toLowerCase();
    if (b.pilot) {
      if (to !== process.env.CAREERS_ONBOARDING_PILOT_TO?.trim().toLowerCase() ||
          b.applicantId !== "pilot-candidate" || b.applicationId !== "pilot-application") return reply(403);
    } else {
      const candidate = await getRecruitmentApplicant(b.applicantId);
      if (!candidate || candidate.banned || candidate.ambiguousIdentity || !candidate.consent.current ||
          candidate.consent.state === "withdrawn" || candidate.email.trim().toLowerCase() !== to ||
          !candidate.applications.some(a => a.applicationId === b.applicationId && a.status === "shortlisted"))
        return reply(409);
    }
    // Regenerate the same 32-byte key here. No usable link in a service request, response or log.
    const token = sign("link/v1:"+b.mailId+":"+b.nonce).toString("hex");
    const link = "https://workplace.acesintelligence.xyz/onboard#" + token;
    const subject = (b.pilot ? "[TEST] " : "") + "Complete your ACES Workzone onboarding";
    const body = b.pilot
      ? "This is an automated ACES Workzone onboarding test. No action is required. The test uses the single-use link below in an isolated workspace and expires it immediately. It cannot access a real account or contract.\n\n"+link
      : "Welcome to ACES Workzone. Open this single-use link within 48 hours to confirm your email and finish onboarding. Never share this link.\n\n"+link;
    const headers = { Authorization: "Bearer "+process.env.RESEND_API_KEY };
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { ...headers, "Content-Type": "application/json",
        "Idempotency-Key": b.pilot ? "workzone-onboard/initial-pilot-v1" : "workzone-onboard/"+b.mailId },
      body: JSON.stringify({from: config.from, to: [to], subject, text: body})
    });
    if (!res.ok) return reply(502, { providerStatus: res.status });
    const { id } = await res.json();
    if (!z.uuid().safeParse(id).success) return reply(502);
    if (!b.pilot) return reply(200, { id });
    // Only this test message can be inspected, and no mail contents are returned.
    let delivery = "accepted";
    let linkVerified = false;
    for (let n = 0; n < 6; n++) {
      await new Promise(resolve => setTimeout(resolve, 1600));
      try {
        const check = await fetch("https://api.resend.com/emails/"+id, {
          headers, cache:"no-store", redirect:"error", signal: AbortSignal.timeout(3000)
        });
        if (!check.ok) { delivery = "status_unavailable"; break; }
        const msg = await check.json();
        if (msg.id !== id || msg.to?.length !== 1 || msg.to[0].toLowerCase() !== to) { delivery="mismatch"; break; }
        linkVerified = typeof msg.text === "string" && msg.text.includes(link);
        if (["delivered","opened","clicked","bounced","failed","suppressed","complained"].includes(msg.last_event)) {
          delivery = msg.last_event;
          break;
        }
      } catch { break; }
    }
    return reply(200, {id, delivery, linkVerified});
  } catch { return reply(502); }
}
