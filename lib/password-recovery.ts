import { createHash } from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import { after } from "next/server";
import { db } from "./db";
import { verification } from "./db/schema";
import { applicantEmailConfiguration } from "./email";
import { escapeHtml } from "./email-template";
import { allowPasswordResetEmail } from "./limits";
import { isMockMailDeliveryOnly } from "./p3-flags";

const prefix = "careers-reset:";
export const resetMinutes = 30;

export async function hashResetIdentifier(identifier: string) {
  return prefix + createHash("sha256").update(identifier).digest("hex");
}

export function recoveryConfig() {
  if (isMockMailDeliveryOnly() || process.env.VERCEL_ENV === "preview")
    return null;
  const config = applicantEmailConfiguration();
  return config?.site ? { from: config.from, site: config.site } : null;
}

type Recipient = { id: string; email: string };

function queueMail(user: Recipient, token?: string) {
  // Keep delivery latency and provider responses out of the public response.
  after(async () => {
    try {
      const config = recoveryConfig();
      if (!config) throw new Error();
      if (token && !(await allowPasswordResetEmail(user.id))) return;
      const link = token
        ? config.site + "/reset-password#" + encodeURIComponent(token)
        : "";
      const subject = token
        ? "Reset your ACES Careers password"
        : "Your ACES Careers password was changed";
      const intro = token
        ? "Use this link within " +
          resetMinutes +
          " minutes to choose a new password. It works once."
        : "Your password was changed and all active Careers sessions were signed out.";
      const note = token
        ? "If you didn’t request this, you can ignore this email. Your password hasn’t changed."
        : "If you didn’t make this change, contact ACES immediately at careers@acesintelligence.xyz.";
      const button = link
        ? '<p><a style="display:inline-block;padding:14px 20px;color:#fff;background:#0a3594;border-radius:8px;text-decoration:none" href="' +
          escapeHtml(link) +
          '">Reset password</a></p>'
        : "";
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: "Bearer " + process.env.RESEND_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: config.from,
          to: [user.email],
          subject,
          text: [intro, link, note, "ACES Intelligence Careers"]
            .filter(Boolean)
            .join("\n\n"),
          html:
            '<div style="max-width:500px;margin:24px auto;padding:24px;font:16px/1.55 Arial,sans-serif;color:#0c1b36"><strong style="color:#0a3594">ACES Intelligence Careers</strong><h1 style="font-size:23px">' +
            subject +
            "</h1><p>" +
            intro +
            "</p>" +
            button +
            "<p>" +
            note +
            "</p></div>",
        }),
      });
      if (!response.ok) throw new Error();
    } catch {
      console.error("Careers password recovery email delivery failed.");
    }
  });
}

export async function sendResetPassword({
  user,
  token,
}: {
  user: Recipient;
  token: string;
}) {
  queueMail(user, token);
}

export async function onPasswordReset({ user }: { user: Recipient }) {
  // Better Auth consumes this token. Retire other outstanding reset links too.
  await db()
    .delete(verification)
    .where(
      and(
        eq(verification.value, user.id),
        like(verification.identifier, prefix + "%"),
      ),
    );
  queueMail(user);
}
