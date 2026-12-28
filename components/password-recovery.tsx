"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { signupSchema } from "@/lib/validation";
import { Field, PasswordField } from "./fields";

function BackToLogin({ href = "/login" }: { href?: string }) {
  return (
    <p className="text-center mt-6">
      <Link className="text-link" href={href}>
        Back to log in
      </Link>
    </p>
  );
}

const unavailable =
  "Password recovery is temporarily unavailable. Please try again later.";
const limited = "Too many attempts. Wait a minute and try again.";

export function ForgotPasswordForm({ login }: { login: string }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const parsed = signupSchema.shape.email.safeParse(email.trim());
    if (!parsed.success) return setError("Enter a valid email address.");
    setBusy(true);
    try {
      const result = await authClient.requestPasswordReset({
        email: parsed.data,
      });
      if (result.error)
        setError(result.error.status === 429 ? limited : unavailable);
      else setSent(true);
    } catch {
      setError(unavailable);
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <>
        <h1>Check your inbox</h1>
        <p className="panel-intro" role="status">
          If that email matches an ACES Careers account, you’ll receive a reset
          link valid for 30 minutes. Check your spam folder if you don’t see it.
        </p>
        <button
          className="button secondary w-full"
          onClick={() => setSent(false)}
        >
          Try another email
        </button>
        <BackToLogin href={login} />
      </>
    );
  return (
    <>
      <h1>Forgot password?</h1>
      <p className="panel-intro">
        Enter the email you use for ACES Careers. We’ll send you a link to reset
        your password.
      </p>
      <form className="form-stack" onSubmit={submit} noValidate>
        <Field
          type="email"
          label="Email address"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        {error && (
          <div role="alert" className="error-box">
            {error}
          </div>
        )}
        <button className="button accent w-full" disabled={busy}>
          {busy ? "Requesting link…" : "Send reset link"}
        </button>
      </form>
      <BackToLogin href={login} />
    </>
  );
}

export function ResetPasswordForm() {
  const token = useRef("");
  const [state, setState] = useState<"loading" | "ready" | "invalid" | "done">(
    "loading",
  );
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    function readLink() {
      const value = window.location.hash.slice(1);
      if (!value && token.current) return;
      token.current = /^[a-zA-Z0-9_-]{20,128}$/.test(value) ? value : "";
      if (value)
        window.history.replaceState(
          window.history.state,
          "",
          "/reset-password",
        );
      setState(token.current ? "ready" : "invalid");
    }
    readLink();
    window.addEventListener("hashchange", readLink);
    return () => window.removeEventListener("hashchange", readLink);
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (!signupSchema.shape.password.safeParse(password).success)
      return setError("Use 12 to 128 characters.");
    if (password !== confirm)
      return setError("The passwords don’t match. Check both fields.");
    setBusy(true);
    try {
      const { error } = await authClient.resetPassword({
        token: token.current,
        newPassword: password,
      });
      if (!error || error.code === "INVALID_TOKEN") {
        token.current = "";
        setPassword("");
        setConfirm("");
        setState(error ? "invalid" : "done");
      } else setError(error.status === 429 ? limited : unavailable);
    } catch {
      setError(unavailable);
    } finally {
      setBusy(false);
    }
  }
  if (state === "loading") return <p role="status">Opening reset link…</p>;
  if (state === "invalid")
    return (
      <>
        <h1>Request a new link</h1>
        <p className="panel-intro" role="alert">
          This reset link is missing, expired or already used. Open the link in
          your email again or request a new one.
        </p>
        <Link className="button accent w-full" href="/forgot-password">
          Request reset link
        </Link>
        <BackToLogin />
      </>
    );
  if (state === "done")
    return (
      <>
        <h1>Password changed</h1>
        <p className="panel-intro" role="status">
          You’ve been signed out of Careers on all devices. Log in with your new
          password.
        </p>
        <a className="button accent w-full" href="/login">
          Log in
        </a>
      </>
    );
  return (
    <>
      <h1>Choose a new password</h1>
      <p className="panel-intro">
        This changes your ACES Careers password only.
      </p>
      <form className="form-stack" onSubmit={submit} noValidate>
        <PasswordField
          label="New password"
          autoComplete="new-password"
          maxLength={128}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <PasswordField
          label="Confirm new password"
          hint="Enter the same password again."
          autoComplete="new-password"
          maxLength={128}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
        />
        {error && (
          <div role="alert" className="error-box">
            {error}
          </div>
        )}
        <button className="button accent w-full" disabled={busy}>
          {busy ? "Saving…" : "Reset password"}
        </button>
      </form>
      <BackToLogin />
    </>
  );
}
