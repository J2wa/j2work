import { eq } from "drizzle-orm";
import { getSessionCookie } from "better-auth/cookies";
import { redirect, forbidden } from "next/navigation";
import { auth, getSession } from "./auth";
import { db } from "./db";
import { user } from "./db/schema";
import { fail } from "./http";

export function isAdminRole(role: string | null | undefined): boolean {
  return role === "admin" || role === "super_admin";
}

// Re-read the role so demotion takes effect even for an existing session.
export async function adminAccess(reqHeaders?: Headers) {
  const session = reqHeaders
    ? getSessionCookie(reqHeaders)
      ? await auth().api.getSession({ headers: reqHeaders })
      : null
    : await getSession();
  if (!session) return { error: fail("Please sign in.", 401) };
  const account = await db().query.user.findFirst({
    where: eq(user.id, session.user.id),
  });
  if (!account || !isAdminRole(account.role) || account.banned)
    return { error: fail("Administrator access required.", 403) };
  return { user: account };
}
export async function requireAdmin() {
  const access = await adminAccess();
  if (access.error) {
    if (access.error.status === 401) redirect("/login");
    forbidden();
  }
  return access.user!;
}
