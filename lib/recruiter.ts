import { eq } from "drizzle-orm";
import { getSession } from "./auth";
import { db } from "./db";
import { user } from "./db/schema";
import { fail } from "./http";

const ALLOWED_RECRUITER_ROLES = new Set(["recruiter", "admin"]);

/**
 * Restricted recruiter authorization helper.
 * Always derives the actor ID from the verified session and re-reads current
 * owner-side role and ban state from the Careers database. Never trusts client
 * headers, email addresses, or cached session roles.
 *
 * Recruiters cannot access full admin routes (`adminAccess()` remains strictly
 * `role === "admin"`) and cannot grant employment or project access.
 */
export async function recruiterAccess() {
  const session = await getSession();
  if (!session) return { error: fail("Please sign in.", 401) };
  const account = await db().query.user.findFirst({
    where: eq(user.id, session.user.id),
  });
  if (!account || account.banned || !ALLOWED_RECRUITER_ROLES.has(account.role)) {
    return { error: fail("Recruiter access required.", 403) };
  }
  return { user: account };
}
