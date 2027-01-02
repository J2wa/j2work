"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  FileText,
  Download,
  LoaderCircle,
  Check,
  CheckCircle2,
  Circle,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Field, ResumePicker } from "./fields";
import { ResumePreview } from "./resume-preview";
import { RoleChecklist } from "./role-checklist";
import { TagInput } from "./tag-input";
import { TimeZonePicker } from "./timezone-picker";
import { profileSchema, resumeError, settings } from "@/lib/validation";
import { trackCareersEvent } from "@/lib/analytics-client";
import { uploadResume } from "@/lib/upload-client";
import { formatRoleLabel } from "@/lib/role-display";
import { CURRENT_PRIVACY_NOTICE_VERSION } from "@/lib/consent-constants";
import type { ProfileReadiness } from "@/lib/verification-badges";
import styles from "@/app/careers/profile/profile.module.css";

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
  readiness,
}: {
  profile: Profile;
  availableRoles?: string[];
  emailVerificationEnabled?: boolean;
  readiness?: ProfileReadiness;
}) {
  const router = useRouter();
  const [poolEdited, setPoolEdited] = useState(false);
  const [v, setV] = useState({
    ...profile,
    talentPoolOptIn:
      profile.talentPoolOptIn &&
      profile.consentState === "opted_in" &&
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
  const wasOptedIn = Boolean(
    profile.talentPoolOptIn && profile.consentState === "opted_in",
  );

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
        toast.success(
          "Verification email sent. Open the link in your inbox or paste the token below.",
        );
      } else {
        setDeliveryMode("mock");
        setShowVerifyInput(true);
        toast.success(
          "Verification request created (mock delivery). Enter your token below.",
        );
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
    <div className={styles.profileProcedure}>
      <form className="profile-panel form-stack" onSubmit={save} noValidate>
        {/* Section 1: Identity & contact */}
        <section className={styles.formSection} aria-labelledby="sec-identity">
          <div className={styles.formSectionHead}>
            <span className="eyebrow">01 · Identity</span>
            <h2 id="sec-identity">Your details</h2>
            <p>
              Keep your name, contact email, and phone up to date for project
              outreach and onboarding.
            </p>
          </div>

          <div className={styles.formRow2}>
            <Field
              label="Full name"
              value={v.name}
              onChange={(e) => setV({ ...v, name: e.target.value })}
              required
              autoComplete="name"
            />
            <Field
              label="Phone number"
              type="tel"
              optional
              value={v.phone}
              onChange={(e) => setV({ ...v, phone: e.target.value })}
            />
          </div>

          <Field label="Email address" type="email" value={v.email} readOnly />
          <div className={styles.emailStatusRow}>
            <span>
              Your email is used to sign in. Contact ACES if you need to change
              it.
            </span>
            {emailVerificationEnabled ? (
              <>
                <span
                  className={
                    v.emailVerified ? styles.emailBadgeOk : styles.emailBadgeWarn
                  }
                >
                  {v.emailVerified ? (
                    <>
                      <CheckCircle2 size={13} aria-hidden="true" /> Verified
                    </>
                  ) : (
                    "Unverified"
                  )}
                </span>
                {!v.emailVerified ? (
                  <>
                    <button
                      type="button"
                      className="text-link"
                      disabled={verifying}
                      onClick={requestVerification}
                    >
                      {verifying ? "Sending…" : "Verify personal email"}
                    </button>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => setShowVerifyInput((s) => !s)}
                    >
                      {showVerifyInput
                        ? "Hide token entry"
                        : "Enter verification token"}
                    </button>
                  </>
                ) : null}
              </>
            ) : null}
          </div>

          {emailVerificationEnabled && !v.emailVerified && showVerifyInput ? (
            <div
              className="panel grid gap-3"
              role="region"
              aria-label="Confirm email verification"
            >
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
        </section>

        {/* Section 2: Résumé */}
        <ProfileResumeControl initialResumeName={profile.resumeName} />

        {/* Section 3: Work & availability */}
        <section className={styles.formSection} aria-labelledby="sec-work">
          <div className={styles.formSectionHead}>
            <span className="eyebrow">03 · Availability</span>
            <h2 id="sec-work">Work setting &amp; schedule</h2>
            <p>
              Help recruiters match you with pods that fit your time zone and
              weekly bandwidth.
            </p>
          </div>

          <div className={styles.formRow2}>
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
          </div>

          <div className={styles.formRow2}>
            <TimeZonePicker
              label="Time zone"
              optional
              value={v.timeZone ?? ""}
              onChange={(next) => setV({ ...v, timeZone: next })}
            />
            <Field
              label="Referred by"
              optional
              value={v.referredBy}
              onChange={(e) => setV({ ...v, referredBy: e.target.value })}
            />
          </div>
        </section>

        {/* Section 4: Skills, languages & roles */}
        <section className={styles.formSection} aria-labelledby="sec-skills">
          <div className={styles.formSectionHead}>
            <span className="eyebrow">04 · Fit &amp; Tags</span>
            <h2 id="sec-skills">Skills, languages &amp; target roles</h2>
            <p>
              Add concise tags to improve project recommendations. Badges unlock
              only after assessment or verification.
            </p>
          </div>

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
        </section>

        {/* Section 5: Talent-pool matching */}
        <section className={styles.formSection} aria-labelledby="sec-consent">
          <div className={styles.formSectionHead}>
            <span className="eyebrow">05 · Matching</span>
            <h2 id="sec-consent">Talent-pool preferences</h2>
          </div>

          <label id="talent-pool-consent" className="checkbox-card">
            <input
              type="checkbox"
              checked={v.talentPoolOptIn}
              onChange={(e) => {
                setPoolEdited(true);
                setV({ ...v, talentPoolOptIn: e.target.checked });
              }}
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
                <code>{CURRENT_PRIVACY_NOTICE_VERSION}</code> to allow
                talent-pool matching and opportunity notifications. Saving with
                this selected confirms your current availability for 30 days.
                Add skills, languages, a time zone and positive weekly hours,
                then verify your email to appear on the bench. Individual job
                applications remain independent, and you can withdraw at any
                time.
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
        </section>

        {error ? (
          <p role="alert" className="error-box">
            {error}
          </p>
        ) : null}

        <div className={styles.saveBar}>
          <small>Changes sync immediately across your applicant profile.</small>
          <button className="button accent" disabled={busy}>
            {busy ? (
              <>
                <LoaderCircle
                  className="animate-spin"
                  size={17}
                  aria-hidden="true"
                />{" "}
                Saving…
              </>
            ) : (
              <>
                Save changes <Check size={17} aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>

      {readiness ? (
        <aside
          className={styles.checklistCard}
          aria-labelledby="readiness-checklist-heading"
        >
          <div className={styles.checklistHead}>
            <h3 id="readiness-checklist-heading">Readiness checklist</h3>
            <span className={styles.checklistScore}>
              {readiness.completedCount}/{readiness.totalCount} done
            </span>
          </div>
          <ul className={styles.checklistList}>
            {readiness.items.map((item) => {
              const isHash = item.href.startsWith("#");
              return (
                <li
                  key={item.id}
                  className={`${styles.checklistItem} ${item.complete ? styles.checklistItemDone : ""}`}
                >
                  <div className={styles.checklistItemLeft}>
                    {item.complete ? (
                      <CheckCircle2
                        size={16}
                        className={styles.checkIconDone}
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle
                        size={16}
                        className={styles.checkIconPending}
                        aria-hidden="true"
                      />
                    )}
                    <div>
                      <strong>{item.label}</strong>
                      <small>{item.detail}</small>
                    </div>
                  </div>
                  {!item.complete ? (
                    isHash ? (
                      <a href={item.href} className={styles.checklistAction}>
                        {item.actionLabel}
                      </a>
                    ) : (
                      <Link
                        href={item.href}
                        className={styles.checklistAction}
                      >
                        {item.actionLabel}
                      </Link>
                    )
                  ) : null}
                </li>
              );
            })}
          </ul>
        </aside>
      ) : null}
    </div>
  );
}

function ProfileResumeControl({
  initialResumeName,
}: {
  initialResumeName?: string | null;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadedName, setUploadedName] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  const currentName = uploadedName ?? initialResumeName ?? null;

  async function uploadSelectedFile(selected: File | null) {
    const validationError = resumeError(selected);
    if (validationError || !selected) {
      if (selected) {
        trackCareersEvent({
          eventName: "upload_failure",
          flowType: "standard",
        });
      }
      setError(validationError || "Choose a PDF or DOCX résumé.");
      return;
    }

    setPendingFile(selected);
    setBusy(true);
    setProgress(0);
    setError("");
    try {
      await uploadResume(selected, setProgress);
      setUploadedName(selected.name);
      setPendingFile(null);
      toast.success("Your résumé is saved.");
      router.refresh();
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Upload failed. Please retry.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      id="profile-resume"
      className={styles.formSection}
      aria-labelledby="sec-resume"
    >
      <div className={styles.formSectionHead}>
        <span className="eyebrow">02 · Résumé</span>
        <div className={styles.resumeTitleRow}>
          <h2 id="sec-resume">Your résumé</h2>
          <span
            className={currentName ? styles.hubStatusDone : styles.hubStatus}
          >
            {currentName ? "On file" : "Recommended"}
          </span>
        </div>
        <p>
          Upload or replace your PDF/DOCX résumé (up to 5 MB). Future
          applications use the latest version; previous applications keep what
          you submitted.
        </p>
      </div>

      <div
        className={`${styles.resumeBar} ${dragging ? styles.resumeBarDragging : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!busy) void uploadSelectedFile(e.dataTransfer.files[0] || null);
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          disabled={busy}
          aria-label={currentName ? "Replace résumé file" : "Upload résumé file"}
          onChange={(e) => {
            const selected = e.currentTarget.files?.[0] || null;
            e.currentTarget.value = "";
            if (selected) void uploadSelectedFile(selected);
          }}
        />
        <div className={styles.resumeBarInfo}>
          <span className={styles.resumeBarIcon} aria-hidden="true">
            <FileText size={20} />
          </span>
          <div className={styles.resumeBarText}>
            <strong>{currentName || "No résumé uploaded yet"}</strong>
            <small>
              {currentName
                ? "Saved privately · Ready for future applications"
                : "PDF or DOCX · Up to 5 MB · Drag a file here or click Upload"}
            </small>
          </div>
        </div>
        <div className={styles.resumeBarActions}>
          {currentName ? (
            <a
              href="/api/resume/download"
              className="button secondary small"
            >
              <Download size={15} aria-hidden="true" /> Download
            </a>
          ) : null}
          <button
            type="button"
            className={
              currentName ? "button secondary small" : "button small"
            }
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
          >
            {busy ? (
              <>
                <LoaderCircle
                  size={15}
                  className="animate-spin"
                  aria-hidden="true"
                />{" "}
                Uploading…
              </>
            ) : currentName ? (
              <>
                <Upload size={15} aria-hidden="true" /> Replace résumé
              </>
            ) : (
              <>
                <Upload size={15} aria-hidden="true" /> Upload résumé
              </>
            )}
          </button>
        </div>
      </div>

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

      {error ? (
        <div className={styles.resumeErrorRow}>
          <p role="alert" className="field-error">
            {error}
          </p>
          {pendingFile && !busy ? (
            <button
              type="button"
              className="text-link"
              onClick={() => void uploadSelectedFile(pendingFile)}
            >
              Retry upload
            </button>
          ) : null}
        </div>
      ) : null}

      {currentName ? (
        <div className={styles.resumePreviewRow}>
          <ResumePreview name={currentName} />
        </div>
      ) : null}
    </section>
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
