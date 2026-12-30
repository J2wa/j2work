"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Download, LoaderCircle, Check } from "lucide-react";
import { toast } from "sonner";
import { Field, ResumePicker } from "./fields";
import { ResumePreview } from "./resume-preview";
import { RoleChecklist } from "./role-checklist";
import { TagInput } from "./tag-input";
import { TimeZonePicker } from "./timezone-picker";
import { profileSchema, settings } from "@/lib/validation";
import { uploadResume } from "@/lib/upload-client";
import { formatRoleLabel } from "@/lib/role-display";

import { CURRENT_PRIVACY_NOTICE_VERSION } from "@/lib/consent-constants";

type Profile = {
  id: string;
  name: string;
  email: string;
  emailVerified?: boolean;
  phone: string;
  preferredWorkSetting: string;
  referredBy: string;
  talentPoolOptIn: boolean;
  consentState?: string;
  consentVersion?: string | null;
  interestedRoles: string[];
  skills?: string[];
  languages?: string[];
  timeZone?: string;
  availableHoursPerWeek?: number | null;
  resumeName?: string | null;
};

export function ProfileForm({
  profile,
  availableRoles = [],
  emailVerificationEnabled = false,
}: {
  profile: Profile;
  availableRoles?: string[];
  emailVerificationEnabled?: boolean;
}) {
  const router = useRouter();
  const [poolEdited, setPoolEdited] = useState(false);
  const [v, setV] = useState({
    ...profile,
    talentPoolOptIn: profile.talentPoolOptIn && profile.consentState === "opted_in" &&
      profile.consentVersion === CURRENT_PRIVACY_NOTICE_VERSION,
  });
  const [skillsList, setSkillsList] = useState<string[]>(profile.skills ?? []);
  const [languagesList, setLanguagesList] = useState<string[]>(
    profile.languages ?? [],
  );
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [showVerifyInput, setShowVerifyInput] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState<"live" | "mock" | null>(null);
  const [verifyToken, setVerifyToken] = useState("");
  const [confirmingToken, setConfirmingToken] = useState(false);
  const [error, setError] = useState("");
  const wasOptedIn = Boolean(profile.talentPoolOptIn && profile.consentState === "opted_in");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get("verifyToken")?.trim();
    if (!token) return;
    window.history.replaceState(null, "", window.location.pathname);
    if (profile.emailVerified) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setVerifyToken(token);
      setShowVerifyInput(true);
    });
    return () => {
      active = false;
    };
  }, [profile.emailVerified]);

  async function requestVerification() {
    setVerifying(true);
    try {
      const res = await fetch("/api/profile/verify-email/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start verification.");
      if (data.alreadyVerified) {
        setV((prev) => ({ ...prev, emailVerified: true }));
        toast.success("Your email is already verified.");
      } else if (data.deliveryMode === "live") {
        setDeliveryMode("live");
        setShowVerifyInput(true);
        toast.success("Verification email sent. Open the link in your inbox or paste the token below.");
      } else {
        setDeliveryMode("mock");
        setShowVerifyInput(true);
        toast.success("Verification request created (mock delivery). Enter your token below.");
      }
      router.refresh();
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Could not request verification.",
      );
    } finally {
      setVerifying(false);
    }
  }

  async function confirmVerification() {
    const token = verifyToken.trim();
    if (token.length < 16) {
      toast.error("Enter the full verification token (at least 16 characters).");
      return;
    }
    setConfirmingToken(true);
    try {
      const res = await fetch("/api/profile/verify-email/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid verification token.");
      setV((prev) => ({ ...prev, emailVerified: true }));
      setVerifyToken("");
      setShowVerifyInput(false);
      toast.success("Personal email verified.");
      router.refresh();
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Could not confirm verification token.",
      );
    } finally {
      setConfirmingToken(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const skills = skillsList;
    const languages = languagesList;
    const payload = {
      name: v.name,
      phone: v.phone,
      preferredWorkSetting: v.preferredWorkSetting,
      referredBy: v.referredBy,
      // Preserve a legacy preference on unrelated saves without renewing consent.
      talentPoolOptIn: poolEdited ? v.talentPoolOptIn : profile.talentPoolOptIn,
      interestedRoles: v.interestedRoles,
      skills,
      languages,
      timeZone: v.timeZone ?? "",
      availableHoursPerWeek: v.availableHoursPerWeek ?? null,
      confirmAvailability: true,
      ...(v.talentPoolOptIn
        ? { privacyNoticeVersion: CURRENT_PRIVACY_NOTICE_VERSION }
        : {}),
    };
    const parsed = profileSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success("Your profile has been updated.");
      router.refresh();
    } catch (e) {
      const m =
        e instanceof Error ? e.message : "Could not save. Please retry.";
      setError(m);
      toast.error(m);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="profile-grid">
      <form className="profile-panel form-stack" onSubmit={save} noValidate>
        <div>
          <h2>Your details</h2>
        </div>
        <Field
          label="Full name"
          value={v.name}
          onChange={(e) => setV({ ...v, name: e.target.value })}
          required
          autoComplete="name"
        />
        <Field label="Email address" type="email" value={v.email} readOnly />
        <p className="field-help">
          Your email is used to sign in. Contact ACES if you need to change it.
          {emailVerificationEnabled ? (
            <>
              {" "}
              Status:{" "}
              <strong>{v.emailVerified ? "Verified" : "Unverified"}</strong>.{" "}
              {!v.emailVerified ? (
                <>
                  <button
                    type="button"
                    className="text-link"
                    disabled={verifying}
                    onClick={requestVerification}
                  >
                    {verifying ? "Sending…" : "Verify personal email"}
                  </button>{" "}
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => setShowVerifyInput((s) => !s)}
                  >
                    {showVerifyInput ? "Hide token entry" : "Enter verification token"}
                  </button>
                </>
              ) : null}
            </>
          ) : null}
        </p>
        {emailVerificationEnabled && !v.emailVerified && showVerifyInput ? (
          <div className="panel grid gap-3" role="region" aria-label="Confirm email verification">
            <Field
              label={
                deliveryMode === "mock"
                  ? "Verification token (from mock delivery)"
                  : "Verification code from your email"
              }
              value={verifyToken}
              onChange={(e) => setVerifyToken(e.target.value)}
              placeholder="Paste verification code"
              autoComplete="off"
            />
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="button primary small"
                disabled={confirmingToken}
                onClick={confirmVerification}
              >
                {confirmingToken ? "Confirming…" : "Confirm email token"}
              </button>
              <button
                type="button"
                className="button secondary small"
                onClick={() => setShowVerifyInput(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}
        <Field
          label="Phone number"
          type="tel"
          optional
          value={v.phone}
          onChange={(e) => setV({ ...v, phone: e.target.value })}
        />
        <div className="field">
          <label htmlFor="profile-setting">Preferred work setting</label>
          <select
            id="profile-setting"
            value={v.preferredWorkSetting}
            onChange={(e) =>
              setV({ ...v, preferredWorkSetting: e.target.value })
            }
          >
            {settings.map((s) => (
              <option key={s} value={s}>
                {formatRoleLabel(s)}
              </option>
            ))}
          </select>
        </div>
        <TimeZonePicker
          label="Time zone"
          optional
          value={v.timeZone ?? ""}
          onChange={(next) => setV({ ...v, timeZone: next })}
        />
        <Field
          label="Available hours per week"
          type="number"
          optional
          min={0}
          max={80}
          value={
            v.availableHoursPerWeek == null
              ? ""
              : String(v.availableHoursPerWeek)
          }
          onChange={(e) =>
            setV({
              ...v,
              availableHoursPerWeek: e.target.value.trim()
                ? Number.parseInt(e.target.value, 10)
                : null,
            })
          }
        />
        <TagInput
          label="Skills"
          optional
          placeholder="e.g. clinical-review, rubric-grading"
          helpText="Press Enter or comma to add. You can also paste a list."
          value={skillsList}
          onChange={setSkillsList}
          disabled={busy}
        />
        <TagInput
          label="Languages"
          optional
          placeholder="e.g. English, Tagalog"
          helpText="Press Enter or comma to add. You can also paste a list."
          value={languagesList}
          onChange={setLanguagesList}
          disabled={busy}
        />
        <RoleChecklist
          selected={v.interestedRoles}
          onChange={(interestedRoles) => setV({ ...v, interestedRoles })}
          extraRoles={availableRoles}
          disabled={busy}
        />
        <Field
          label="Referred by"
          optional
          value={v.referredBy}
          onChange={(e) => setV({ ...v, referredBy: e.target.value })}
        />
        <label id="talent-pool-consent" className="checkbox-card">
          <input
            type="checkbox"
            checked={v.talentPoolOptIn}
            onChange={(e) => { setPoolEdited(true); setV({ ...v, talentPoolOptIn: e.target.checked }); }}
          />
          <span>
            <strong>
              Future talent pool{" "}
              <span
                className="status-badge"
                data-status={
                  v.consentState === "opted_in"
                    ? "shortlisted"
                    : v.consentState === "withdrawn"
                      ? "not_selected"
                      : "submitted"
                }
              >
                {v.consentState === "opted_in"
                  ? `Opted in${v.consentVersion ? ` · v${v.consentVersion}` : ""}`
                  : v.consentState === "withdrawn"
                    ? "Withdrawn"
                    : v.consentState === "legacy_missing_version"
                      ? "Legacy — re-consent required"
                      : "Not opted in"}
              </span>
            </strong>
            <small>
              Opt in under privacy notice{" "}
              <code>{CURRENT_PRIVACY_NOTICE_VERSION}</code> to allow talent-pool
              matching and opportunity notifications. Saving with this selected confirms your current availability for 30 days. Add skills, languages, a time zone and positive weekly hours, then verify your email to appear on the bench. Individual job applications
              remain independent, and you can withdraw at any time.
            </small>
          </span>
        </label>
        {wasOptedIn && !v.talentPoolOptIn ? (
          <p role="status" className="field-help consent-warning-note">
            Saving with Future talent pool unchecked will record consent
            withdrawal, suppress future matching, and cancel any queued pool
            outreach. Your individual job applications remain active.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="error-box">
            {error}
          </p>
        ) : null}
        <button className="button accent" disabled={busy}>
          {busy ? (
            <>
              <LoaderCircle className="animate-spin" size={17} aria-hidden="true" /> Saving…
            </>
          ) : (
            <>
              Save changes <Check size={17} aria-hidden="true" />
            </>
          )}
        </button>
      </form>
      <div id="profile-resume">
        <div className="profile-panel">
          <h2>Your résumé</h2>
          {profile.resumeName?<><div className="saved-resume">
            <FileText size={22} aria-hidden="true" />
            <span>{profile.resumeName || "Saved résumé"}</span>
            <a href="/api/resume/download" aria-label="Download your résumé">
              <Download size={18} aria-hidden="true" />
            </a>
          </div>
          <ResumePreview name={profile.resumeName} /></>:<p>Upload a résumé when a project requires one.</p>}
          <p className="text-sm text-muted my-5">
            A new résumé will be used for future applications. Previous
            applications keep the version you submitted.
          </p>
          <ResumeForm savedFileName={profile.resumeName} />
        </div>
      </div>
    </div>
  );
}

export function ResumeForm({
  onboarding = false,
  next,
  savedFileName,
}: {
  onboarding?: boolean;
  next?: string;
  savedFileName?: string | null;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  async function runUpload() {
    if (!file) {
      setError("Choose your résumé first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await uploadResume(file, setProgress);
      toast.success("Your résumé is saved.");
      if (onboarding) router.push(next ?? "/careers");
      router.refresh();
      setFile(null);
    } catch (e) {
      const m = e instanceof Error ? e.message : "Upload failed. Please retry.";
      setError(m);
      toast.error(m);
    } finally {
      setBusy(false);
    }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await runUpload();
  }
  return (
    <form onSubmit={submit}>
      <ResumePicker
        file={file}
        savedFileName={savedFileName}
        onChange={(f) => {
          setFile(f);
          setError("");
        }}
        onRetry={() => {
          void runUpload();
        }}
        error={error}
        disabled={busy}
      />
      {busy ? (
        <div className="upload-progress" role="status">
          <span>
            {progress === 100
              ? "Verifying your résumé…"
              : `Uploading… ${progress}%`}
          </span>
          <progress
            max={100}
            value={progress}
            aria-label="Résumé upload progress"
          />
        </div>
      ) : null}
      <button className="button w-full mt-5" disabled={busy}>
        {busy ? (
          <>
            <LoaderCircle size={17} className="animate-spin" /> Please wait
          </>
        ) : onboarding ? (
          "Save résumé"
        ) : (
          "Update résumé"
        )}
      </button>
    </form>
  );
}
