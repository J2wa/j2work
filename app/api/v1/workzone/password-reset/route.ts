import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { applicantEmailConfiguration } from "@/lib/email";
import { verifyWorkzoneServiceRequest } from "@/lib/service-auth";

const requestSchema = z.strictObject({
  mailId: z.uuid(), nonce: z.string().regex(/^[0-9a-f]{64}$/),
  email: z.email().max(254), issuedAt: z.number().int(), kind: z.enum(["link","changed"])
});
const reply = (status: number, data: object = {}) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(req: NextRequest) {
  if (process.env.VERCEL_ENV !== "production") return reply(404);
  const auth = verifyWorkzoneServiceRequest(req, "password:reset");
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
    if (!/^[0-9a-f]{64}$/.test(proof) || !timingSafeEqual(Buffer.from(proof,"hex"), sign("reset-request/v1:"+raw))) return reply(403);
    const parsed = requestSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return reply(400);
    const b = parsed.data;
    if (Math.abs(Date.now() - b.issuedAt) > 120000) return reply(403);
    const token = sign("reset-link/v1:"+b.mailId+":"+b.nonce).toString("hex");
    const link = "https://workplace.acesintelligence.xyz/reset-password#" + token;
    const subject = b.kind === "link" ? "Reset your ACES Workzone password" : "Your ACES Workzone password was changed";
    const message = b.kind === "link"
      ? "Use this link within 30 minutes to choose a new Workzone password. It works once. Never share it.\n\n" + link +
        "\n\nIf you did not request this, you can ignore this message. Your password has not changed."
      : "Your Workzone password was reset and your sessions were signed out. If you did not do this, contact your Workzone administrator immediately.";
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { Authorization: "Bearer "+process.env.RESEND_API_KEY, "Content-Type": "application/json",
        "Idempotency-Key": "workzone-recovery/"+b.mailId },
      body: JSON.stringify({from: config.from, to: [b.email], subject, text: message})
    });
    if (!res.ok || !z.uuid().safeParse((await res.json()).id).success) return reply(502);
    return reply(200, { accepted: true });
  } catch { return reply(502); }
}
