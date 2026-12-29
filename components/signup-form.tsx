"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Field, PasswordField, ResumePicker } from "./fields";
import { RoleChecklist } from "./role-checklist";
import { signupSchema, settings, resumeError } from "@/lib/validation";
import { serializeInterestedRoles } from "@/lib/role-catalog";
import { authClient } from "@/lib/auth-client";
import { uploadResume } from "@/lib/upload-client";
import { withReturnPath } from "@/lib/return-path";
import { formatRoleLabel } from "@/lib/role-display";

import { CURRENT_PRIVACY_NOTICE_VERSION } from "@/lib/consent-constants";

export function SignupForm({
  next,
  availableRoles = [],
  talentPoolIntent = false,
}: {
  next?: string;
  availableRoles?: string[];
  talentPoolIntent?: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [values, setValues] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    preferredWorkSetting: "" as string,
    referredBy: "",
    talentPoolOptIn: false,
    interestedRoles: [] as string[],
  });

  function change(key: string, value: string | boolean | string[]) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    const result = signupSchema.safeParse(values);
    const issues: Record<string, string> = {};
    if (!result.success)
      for (const i of result.error.issues)
        issues[String(i.path[0])] = i.message;
    if (step === 1) {
      const initial = Object.fromEntries(
        Object.entries(issues).filter(([k]) =>
          ["name", "email", "phone", "password"].includes(k),
        ),
      );
      if (Object.keys(initial).length) {
        setErrors(initial);
        return;
      }
      setStep(2);
      return;
    }
    const fileError = resumeError(file);
    if (fileError) issues.resume = fileError;
    if (Object.keys(issues).length) {
      setErrors(issues);
      return;
    }
    if (!result.success || !file) return;
    setBusy(true);
    try {
      let id = accountId;
      if (!id) {
        setStage("Creating your account…");
        const { interestedRoles, ...signupFields } = result.data;
        const response = await authClient.signUp.email({
          ...signupFields,
          interestedRoles: serializeInterestedRoles(interestedRoles),
        });
        if (response.error)
          throw new Error(
            response.error.message || "We couldn’t create your account.",
          );
        id = response.data.user.id;
        setAccountId(id);
        if (result.data.talentPoolOptIn) {
          await fetch("/api/profile", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: result.data.name,
              phone: result.data.phone,
              preferredWorkSetting: result.data.preferredWorkSetting,
              referredBy: result.data.referredBy,
              talentPoolOptIn: true,
              interestedRoles,
              privacyNoticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
            }),
          }).catch(() => undefined);
        }
      }
      setStage("Uploading your resume…");
      await uploadResume(file, setProgress);
      setStage("Opening your portal…");
      toast.success("Your profile is ready. Welcome to ACES!");
      router.push(next ?? "/careers");
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again.";
      setErrors({ form: message });
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>{talentPoolIntent ? "Join the ACES Talent Pool" : "Create profile"}</h1>
      {talentPoolIntent ? (
        <p className="panel-intro">
          ACES Careers is our single applicant intake. Create your profile
          below; talent-pool matching is optional and recorded under privacy
          notice <code>{CURRENT_PRIVACY_NOTICE_VERSION}</code> only if you
          explicitly opt in on step 2.
        </p>
      ) : null}
      <p className="panel-intro">
        Already have a profile?{" "}
        <Link href={withReturnPath("/login", next)}>Log in</Link>
      </p>
      <div className="form-steps">
        <span className={step === 1 ? "active" : "done"}>
          <b>{step > 1 ? <Check size={12} aria-hidden="true" /> : 1}</b>Your details
        </span>
        <span className={step === 2 ? "active" : ""}>
          <b>2</b>Roles, preferences &amp; resume
        </span>
      </div>
      <form onSubmit={submit} noValidate>
        <fieldset disabled={busy} className="contents">
          {step === 1 ? (
            <div className="form-stack">
              <Field
                label="Full name"
                autoComplete="name"
                placeholder="Your first and last name"
                value={values.name}
                onChange={(e) => change("name", e.target.value)}
                error={errors.name}
                required
              />
              <Field
                label="Email address"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={values.email}
                onChange={(e) => change("email", e.target.value)}
                error={errors.email}
                required
              />
              <Field
                label="Phone number"
                type="tel"
                autoComplete="tel"
                placeholder="+63 9XX XXX XXXX"
                value={values.phone}
                onChange={(e) => change("phone", e.target.value)}
                error={errors.phone}
                optional
              />
              <PasswordField
                autoComplete="new-password"
                placeholder="Create a secure password"
                value={values.password}
                onChange={(e) => change("password", e.target.value)}
                error={errors.password}
                required
              />
            </div>
          ) : (
            <div className="form-stack">
              <fieldset className="work-setting">
                <legend>How would you like to work?</legend>
                <div>
                  {settings.map((s) => (
                    <label
                      className={
                        values.preferredWorkSetting === s ? "selected" : ""
                      }
                      key={s}
                    >
                      <input
                        type="radio"
                        name="preferredWorkSetting"
                        value={s}
                        checked={values.preferredWorkSetting === s}
                        onChange={() => change("preferredWorkSetting", s)}
                      />
                      {formatRoleLabel(s)}
                    </label>
                  ))}
                </div>
                {errors.preferredWorkSetting ? (
                  <p className="field-error">{errors.preferredWorkSetting}</p>
                ) : null}
              </fieldset>
              <RoleChecklist
                selected={values.interestedRoles}
                onChange={(roles) => change("interestedRoles", roles)}
                extraRoles={availableRoles}
                disabled={busy}
                error={errors.interestedRoles}
              />
              <Field
                label="Referred by"
                placeholder="Name of the person who referred you"
                optional
                value={values.referredBy}
                onChange={(e) => change("referredBy", e.target.value)}
                error={errors.referredBy}
              />
              <ResumePicker
                file={file}
                onChange={(f) => {
                  setFile(f);
                  setErrors((e) => ({ ...e, resume: "" }));
                }}
                error={errors.resume}
                disabled={busy}
              />
              <label className="checkbox-card">
                <input
                  type="checkbox"
                  checked={values.talentPoolOptIn}
                  onChange={(e) => change("talentPoolOptIn", e.target.checked)}
                />
                <span>
                  <strong>Keep me in the loop</strong>
                  <small>
                    Opt in to receive email notifications for future projects,
                    short-term contracts, and long-term hiring opportunities.
                  </small>
                </span>
              </label>
              <p className="text-xs text-muted">
                This is optional. You can change your preference in your
                profile.
              </p>
            </div>
          )}
        </fieldset>
        {errors.form ? (
          <div className="error-box" role="alert">
            {errors.form}
            {accountId ? (
              <p>
                Your account is saved. Retry the upload below, or log in later
                to finish.
              </p>
            ) : null}
          </div>
        ) : null}
        {busy ? (
          <div className="upload-progress" role="status">
            <span>
              {stage}
              {stage.includes("Uploading") ? ` ${progress}%` : ""}
            </span>
            <progress
              max={100}
              value={progress}
              aria-label="Resume upload progress"
            />
          </div>
        ) : null}
        <div className="form-actions">
          {step === 2 && !accountId ? (
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => setStep(1)}
            >
              Back
            </button>
          ) : null}
          <button
            className="button accent flex-1"
            disabled={busy}
            type="submit"
          >
            {busy ? (
              <>
                <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> Please wait
              </>
            ) : step === 1 ? (
              <>Continue</>
            ) : accountId ? (
              "Retry resume upload"
            ) : (
              <>Create profile</>
            )}
          </button>
        </div>
        <p className="privacy-note">
          <ShieldCheck size={15} aria-hidden="true" /> Your information is handled with care.{" "}
          <Link href="/privacy">Privacy notice</Link>
        </p>
      </form>
    </>
  );
}
