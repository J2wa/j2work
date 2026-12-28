import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { getSessionCookie } from "better-auth/cookies";
import { admin } from "better-auth/plugins";
import { adminAc, defaultRoles } from "better-auth/plugins/admin/access";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "./db";
import * as schema from "./db/schema";
import {
  hashResetIdentifier,
  onPasswordReset,
  resetMinutes,
  sendResetPassword,
} from "./password-recovery";

let instance: ReturnType<typeof createAuth> | undefined;
function createAuth() {
  if (!process.env.BETTER_AUTH_SECRET)
    throw new Error("Authentication is not configured");
  return betterAuth({
    appName: "ACES Careers",
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db(), { provider: "sqlite", schema }),
    verification: {
      storeIdentifier: {
        default: "plain",
        overrides: { "reset-password:": { hash: hashResetIdentifier } },
      },
    },
    emailAndPassword: {
      sendResetPassword,
      onPasswordReset,
      resetPasswordTokenExpiresIn: resetMinutes * 60,
      revokeSessionsOnPasswordReset: true,
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      // Renew through the browser's POST so the database and cookie expire together.
      deferSessionRefresh: true,
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 30,
      customRules: {
        "/request-password-reset": { window: 60, max: 3 },
        "/reset-password": { window: 60, max: 8 },
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 3 },
      },
    },
    user: {
      additionalFields: {
        phone: { type: "string", required: false, defaultValue: "" },
        preferredWorkSetting: {
          type: ["Full-Time", "Part-Time", "Project-Basis"],
          required: true,
        },
        referredBy: { type: "string", required: false, defaultValue: "" },
        talentPoolOptIn: {
          type: "boolean",
          required: false,
          defaultValue: false,
        },
        interestedRoles: {
          type: "string",
          required: false,
          defaultValue: "[]",
        },
        resumeUrl: { type: "string", required: false, input: false },
        resumeName: { type: "string", required: false, input: false },
      },
    },
    plugins: [
      admin({
        defaultRole: "user",
        adminRoles: ["admin", "super_admin"],
        roles: { ...defaultRoles, super_admin: adminAc },
      }),
      nextCookies(),
    ],
  });
}
export function auth() {
  return (instance ??= createAuth());
}
export const getSession = cache(async () => {
  const h = await headers();
  if (!getSessionCookie(h)) return null;
  return auth().api.getSession({ headers: h });
});
export async function requireApplicant(complete = true) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (complete && !session.user.resumeUrl) redirect("/onboarding");
  return session.user;
}
