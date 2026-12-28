import { AuthShell } from "@/components/auth-shell";
import { ResetPasswordForm } from "@/components/password-recovery";

export const metadata = {
  title: "Reset password",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};

export default function Page() {
  return (
    <AuthShell>
      <ResetPasswordForm />
    </AuthShell>
  );
}
