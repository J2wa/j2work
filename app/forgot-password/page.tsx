import { AuthShell } from "@/components/auth-shell";
import { ForgotPasswordForm } from "@/components/password-recovery";
import { safeReturnPath, withReturnPath } from "@/lib/return-path";

export const metadata = { title: "Forgot password", robots: { index: false } };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const next = safeReturnPath((await searchParams).next);
  return (
    <AuthShell>
      <ForgotPasswordForm login={withReturnPath("/login", next)} />
    </AuthShell>
  );
}
