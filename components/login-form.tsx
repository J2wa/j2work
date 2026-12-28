"use client";
import Link from "next/link";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Field, PasswordField } from "./fields";
import { authClient } from "@/lib/auth-client";
import { loginSchema } from "@/lib/validation";
import { withReturnPath } from "@/lib/return-path";
export function LoginForm({ next }: { next?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(
          parsed.error.issues.map((i) => [i.path[0], i.message]),
        ),
      );
      return;
    }
    setBusy(true);
    try {
      const response = await authClient.signIn.email(parsed.data);
      if (response.error)
        throw new Error(
          response.error.message || "Check your email and password.",
        );
      toast.success("Welcome back.");
      window.location.replace(
        next ?? (response.data?.user.role === "admin" ? "/admin" : "/careers"),
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not sign in. Try again.";
      setErrors({ form: message });
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h1>Log in</h1>
      <p className="panel-intro">
        New here?{" "}
        <Link href={withReturnPath("/signup", next)}>Create profile</Link>
      </p>
      <form onSubmit={submit} className="form-stack" noValidate>
        <Field
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          required
        />
        <PasswordField
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          required
        />
        <Link
          href={withReturnPath("/forgot-password", next)}
          className="text-link justify-self-end -my-3 underline underline-offset-4"
        >
          Forgot password?
        </Link>
        {errors.form ? (
          <div className="error-box" role="alert">
            {errors.form}
          </div>
        ) : null}
        <button type="submit" className="button accent w-full" disabled={busy}>
          {busy ? (
            <>
              <LoaderCircle size={17} className="animate-spin" /> Signing in…
            </>
          ) : (
            <>Log in </>
          )}
        </button>
      </form>
      <p className="mt-6 text-center text-xs text-muted">
        Need help accessing your account?{" "}
        <a className="underline" href="https://acesintelligence.xyz/inquiry">
          Contact ACES
        </a>
      </p>
    </>
  );
}
