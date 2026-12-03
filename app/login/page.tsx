import { redirect } from "next/navigation";
import { SetupNotice } from "@/components/setup-notice";
import { AuthShell } from "@/components/auth-shell";
import { LoginForm } from "@/components/login-form";
import { getSession } from "@/lib/auth";
import { safeReturnPath } from "@/lib/return-path";
export const metadata = { title: "Log in" };
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const next = safeReturnPath((await searchParams).next);
  if (process.env.TURSO_DATABASE_URL) {
    const session = await getSession();
    if (session) {
      redirect(next ?? (session.user.role === "admin" ? "/admin" : "/careers"));
    }
  }
  return (
    <AuthShell>
      {process.env.TURSO_DATABASE_URL ? (
        <LoginForm next={next} />
      ) : (
        <SetupNotice />
      )}
    </AuthShell>
  );
}
