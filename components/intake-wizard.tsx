"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { trackCareersEvent } from "@/lib/analytics-client";
import { PathPicker, Fields, DetailsList } from "./intake-fields";
import {
  fieldsFor,
  clean,
  labels,
  requirements,
  requiredFields,
  availability,
  examNames,
  invalidDetails,
  validateSubmission,
  type FormSpec,
  type Pathway,
} from "@/lib/intake";
import type { talentCard } from "@/lib/talent-card";

type Card = NonNullable<Awaited<ReturnType<typeof talentCard>>>;
const proofs = ["portfolio", "sample", "document", "credentials", "research"];

interface ReviewIssue {
  message: string;
  stepIndex: number;
  stepName: string;
  fieldId?: string;
}

export function IntakeWizard({
  id,
  card,
  spec,
  jobId,
  initialPaths = [],
  isSupplier = false,
}: {
  id: string;
  card: Card;
  spec?: FormSpec;
  jobId?: string;
  initialPaths?: Pathway[];
  isSupplier?: boolean;
}) {
  const router = useRouter();
  const top = useRef<HTMLHeadingElement>(null);
  const version = JSON.stringify(spec || {});
  const scopeKey = jobId ? `job:${jobId}` : "profile";
  const key = "aces-intake:" + id + ":" + (jobId || "profile");
  const [draft, set] = useState({
    paths: spec
      ? [spec.path]
      : card.details.paths.length
        ? card.details.paths
        : initialPaths,
    values: { ...card.details.values },
    answers: spec?.questions.map(() => "") || [],
    note: "",
    step: 0,
    attach: spec?.resume === "required",
  });
  const [ready, start] = useState(false);
  const [status, show] = useState("");
  const [draftSyncState, setDraftSyncState] = useState<"local" | "account" | "error">("local");
  const [saveFailed, setSaveFailed] = useState(false);
  const [confirmed, confirm] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [reviewIssues, setReviewIssues] = useState<ReviewIssue[]>([]);
  const submittedRef = useRef(false);
  const latestStepRef = useRef(0);
  const latestDraftRef = useRef(draft);

  const { paths, values, answers, note, step, attach } = draft;
  const keys = fieldsFor(paths, spec);
  const hasSupporting = keys.some((k) => proofs.includes(k)) || Boolean(spec);
  const steps = [
    ...(!spec ? ["Interests"] : []),
    "Your experience",
    "Availability",
    ...(hasSupporting ? ["Supporting details"] : []),
    "Review",
  ];
  const title = steps[step];
  const nextTitle = steps[step + 1] ?? null;
  const last = title === "Review";
  const details = clean({ paths, values }, spec);
  const body = { details, version, attach, answers, confirmed };
  const needsExam = Boolean(
    spec?.assessment && !card.passed.includes(spec.assessment),
  );

  const expStepIdx = steps.indexOf("Your experience");
  const availStepIdx = steps.indexOf("Availability");
  const supportStepIdx = steps.indexOf("Supporting details");

  useEffect(() => {
    latestStepRef.current = step;
    latestDraftRef.current = draft;
  }, [step, draft]);

  useEffect(() => {
    let active = true;
    async function restore() {
      let restored = false;
      try {
        const res = await fetch(
          `/api/intake-drafts?scope=${encodeURIComponent(scopeKey)}`,
          { cache: "no-store" },
        );
        if (res.ok) {
          const data = await res.json();
          if (
            active &&
            data?.draft &&
            typeof data.draft === "object" &&
            data.specVersion === version &&
            data.cardRevision === card.revision
          ) {
            set(data.draft as typeof draft);
            setDraftSyncState("account");
            show("Draft restored from your account");
            restored = true;
          }
        }
      } catch {
        // Fall back to same-tab storage below.
      }
      if (!restored && active) {
        try {
          const d = JSON.parse(sessionStorage.getItem(key) || "null");
          if (
            d &&
            d.version === version &&
            d.revision === card.revision &&
            (spec || d.sequence === card.sequence) &&
            d.until > Date.now()
          ) {
            set(d.draft);
            show("Draft restored from this tab");
          }
        } catch {
          // Ignore storage read errors.
        }
      }
      if (active) start(true);
    }
    const timer = window.setTimeout(() => {
      void restore();
      if (spec && jobId) {
        trackCareersEvent({
          eventName: "application_start",
          flowType: "project",
          jobId,
        });
      }
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [key, scopeKey, version, card.revision, card.sequence, spec, jobId]);

  useEffect(() => {
    if (!ready || busy || submittedRef.current) return;
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({
          draft,
          version,
          revision: card.revision,
          sequence: card.sequence,
          until: Date.now() + 86400000,
        }),
      );
      const localTimer = window.setTimeout(() => setSaveFailed(false), 0);
      const syncTimer = window.setTimeout(() => {
        void fetch("/api/intake-drafts", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scopeKey,
            specVersion: version,
            cardRevision: card.revision,
            draft,
          }),
        })
          .then((res) => {
            if (res.ok) {
              setDraftSyncState("account");
              show("Saved to your account · resumes across devices");
            }
          })
          .catch(() => {
            setDraftSyncState("local");
          });
      }, 800);
      return () => {
        window.clearTimeout(localTimer);
        window.clearTimeout(syncTimer);
      };
    } catch {
      const timer = window.setTimeout(() => {
        setSaveFailed(true);
        setDraftSyncState("error");
        show("Could not save draft in this tab");
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [key, scopeKey, draft, version, card.revision, card.sequence, ready, busy]);

  useEffect(() => {
    if (!spec || !jobId) return;
    function onPageHide() {
      if (!submittedRef.current && latestDraftRef.current) {
        trackCareersEvent({
          eventName: "application_step_exit",
          flowType: "project",
          stepIndex: latestStepRef.current,
          jobId,
        });
      }
    }
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, [spec, jobId]);

  useEffect(() => {
    if (!saveFailed) return;
    function warnLeave(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener("beforeunload", warnLeave);
    return () => window.removeEventListener("beforeunload", warnLeave);
  }, [saveFailed]);

  function focusField(fieldId?: string) {
    if (!fieldId) return;
    window.setTimeout(() => {
      const el = document.getElementById(fieldId);
      el?.focus();
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  }

  function move(to: number, focusId?: string) {
    fail("");
    setFieldErrors({});
    setReviewIssues([]);
    confirm(false);
    set({ ...draft, step: to });
    requestAnimationFrame(() => {
      if (focusId) {
        focusField(focusId);
      } else {
        top.current?.focus();
        top.current?.scrollIntoView({ block: "start" });
      }
    });
  }

  function stepForField(fieldKey: string): { index: number; name: string } {
    if (availability.includes(fieldKey) && availStepIdx >= 0) {
      return { index: availStepIdx, name: "Availability" };
    }
    if (proofs.includes(fieldKey) && supportStepIdx >= 0) {
      return { index: supportStepIdx, name: "Supporting details" };
    }
    return { index: Math.max(0, expStepIdx), name: "Your experience" };
  }

  function collectReviewIssues(): ReviewIssue[] {
    if (!spec) return [];
    const found: ReviewIssue[] = [];
    for (const k of requiredFields(spec)) {
      if (!details.values[k]?.trim()) {
        const target = stepForField(k);
        found.push({
          message: `${labels[k]} is required.`,
          stepIndex: target.index,
          stepName: target.name,
          fieldId: `intake-field-${k}`,
        });
      }
    }
    if (spec.minYears && Number(details.values.years) < spec.minYears) {
      const target = stepForField("years");
      found.push({
        message: `At least ${spec.minYears} years of experience required.`,
        stepIndex: target.index,
        stepName: target.name,
        fieldId: "intake-field-years",
      });
    }
    spec.questions.forEach((q, i) => {
      if (q.required && !answers[i]?.trim()) {
        found.push({
          message: `Answer required: ${q.label}`,
          stepIndex: Math.max(0, supportStepIdx),
          stepName: "Supporting details",
          fieldId: `intake-question-${i}`,
        });
      }
    });
    if (spec.resume === "required" && !attach) {
      found.push({
        message: "Attach a résumé to apply.",
        stepIndex: Math.max(0, supportStepIdx),
        stepName: "Supporting details",
      });
    }
    if (!confirmed) {
      found.push({
        message: "Confirm the project requirements before submitting.",
        stepIndex: steps.length - 1,
        stepName: "Review",
        fieldId: "intake-confirm-checkbox",
      });
    }
    return found;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setFieldErrors({});
    setReviewIssues([]);

    if (!paths.length) {
      fail("Choose at least one area of interest.");
      return;
    }

    const issue = invalidDetails({
      paths,
      values: Object.fromEntries(
        Object.entries(details.values).filter(([k]) => fieldKeys.includes(k)),
      ),
    });
    if (issue) {
      const matchedKey = fieldKeys.find((k) =>
        issue.toLowerCase().includes((labels[k] || k).toLowerCase()),
      );
      if (matchedKey) {
        setFieldErrors({ [matchedKey]: issue });
        focusField(`intake-field-${matchedKey}`);
      }
      fail(issue);
      return;
    }

    if (!last) {
      // Check required fields for current step before advancing
      if (spec) {
        const missing = requiredFields(spec).filter(
          (k) => fieldKeys.includes(k) && !details.values[k]?.trim(),
        );
        if (missing.length > 0) {
          const nextFieldErrors: Record<string, string> = {};
          for (const k of missing) {
            nextFieldErrors[k] = `${labels[k]} is required.`;
          }
          setFieldErrors(nextFieldErrors);
          fail(`Please complete: ${missing.map((k) => labels[k]).join(", ")}.`);
          focusField(`intake-field-${missing[0]}`);
          return;
        }
      }
      move(step + 1);
      return;
    }

    if (spec) {
      const issues = collectReviewIssues();
      if (issues.length > 0) {
        setReviewIssues(issues);
        fail(issues[0].message);
        if (issues[0].stepIndex === step && issues[0].fieldId) {
          focusField(issues[0].fieldId);
        }
        return;
      }
      const serverIssue = validateSubmission(spec, body);
      if (serverIssue) {
        fail(serverIssue);
        return;
      }
    }

    wait(true);
    fail("");
    try {
      const res = await fetch(spec ? "/api/applications" : "/api/expertise", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          spec
            ? { jobId, coverNote: note, submission: body }
            : { details, revision: card.revision, sequence: card.sequence },
        ),
      });
      const result = await res.json();
      if (!res.ok) {
        throw new Error(
          result.error || "Please review the form and try again.",
        );
      }
      submittedRef.current = true;
      try {
        sessionStorage.removeItem(key);
      } catch {
        // Ignore storage errors.
      }
      void fetch(`/api/intake-drafts?scope=${encodeURIComponent(scopeKey)}`, {
        method: "DELETE",
      }).catch(() => {});
      if (spec && jobId) {
        trackCareersEvent({
          eventName: "application_submit",
          flowType: "project",
          jobId,
        });
      }
      toast.success(
        spec
          ? isSupplier
            ? "Inquiry sent"
            : "Application submitted"
          : "Expertise saved",
      );
      window.scrollTo(0, 0);
      router.push(
        spec
          ? `/careers/applications?submitted=${encodeURIComponent(result.id)}#app-${encodeURIComponent(result.id)}`
          : "/careers/expertise?saved=1",
      );
      router.refresh();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Please retry.");
      wait(false);
    }
  }

  const fieldKeys =
    title === "Your experience"
      ? keys.filter((k) => !proofs.includes(k) && !availability.includes(k))
      : title === "Availability"
        ? availability
        : title === "Supporting details"
          ? keys.filter((k) => proofs.includes(k))
          : [];

  return (
    <form className="ac-intake ac-wizard panel" onSubmit={submit} noValidate>
      <div className="ac-row ac-between">
        <span className="eyebrow">
          Step {step + 1} of {steps.length}
          {nextTitle ? ` · Next: ${nextTitle}` : " · Final step"}
        </span>
        <small role="status" aria-live="polite">
          {saveFailed
            ? "Could not save draft"
            : status ||
              (ready
                ? draftSyncState === "account"
                  ? "Saved to your account · resumes across devices"
                  : "Saved in this tab (syncs when signed in)"
                : "")}
        </small>
      </div>
      <progress
        value={step + 1}
        max={steps.length}
        aria-label="Form progress"
      />

      {needsExam && spec?.assessment ? (
        <div className="wizard-alert mb-4" role="note">
          <AlertCircle size={18} aria-hidden="true" />
          <div>
            <strong>Required assessment before submitting</strong>
            <p className="text-sm m-0">
              You can finish filling out this form, and complete the{" "}
              <Link
                className="text-link inline"
                href={
                  "/calibration?domain=" +
                  spec.assessment +
                  (jobId
                    ? "&next=" +
                      encodeURIComponent("/careers/jobs/" + jobId + "/apply")
                    : "")
                }
              >
                {examNames[spec.assessment]} assessment
              </Link>{" "}
              to return and submit.
            </p>
          </div>
        </div>
      ) : null}

      <h2 ref={top} tabIndex={-1}>
        {title}
      </h2>

      <fieldset disabled={!ready || busy}>
        {title === "Interests" && (
          <PathPicker
            value={paths}
            onChange={(paths) => set({ ...draft, paths })}
          />
        )}
        {spec && step === 0 && (
          <ul>
            {requirements(spec).map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        )}
        {title === "Supporting details" && (
          <p>
            Only share work you can disclose. Use HTTPS links accessible to
            recruitment. Leave out personal ID numbers and confidential client
            material.
          </p>
        )}
        {fieldKeys.length > 0 && (
          <>
            <p>
              {spec
                ? "Fields marked * are required for this project."
                : "All details are optional and can be updated anytime."}
            </p>
            <Fields
              spec={spec}
              keys={fieldKeys}
              values={values}
              errors={fieldErrors}
              change={(k, v) => {
                set({ ...draft, values: { ...values, [k]: v } });
                if (fieldErrors[k]) {
                  setFieldErrors((prev) => ({ ...prev, [k]: "" }));
                }
              }}
            />
          </>
        )}
        {spec && title === "Supporting details" && (
          <>
            {spec.questions.map((q, i) => (
              <label key={i} className="field" htmlFor={`intake-question-${i}`}>
                {q.label}
                {q.required ? " *" : ""}
                <textarea
                  id={`intake-question-${i}`}
                  maxLength={500}
                  required={q.required}
                  value={answers[i]}
                  onChange={(e) =>
                    set({
                      ...draft,
                      answers: answers.map((a, j) =>
                        i === j ? e.target.value : a,
                      ),
                    })
                  }
                />
              </label>
            ))}
            <label className="field" htmlFor="intake-cover-note">
              Cover note (optional)
              <textarea
                id="intake-cover-note"
                rows={3}
                maxLength={3000}
                value={note}
                onChange={(e) => set({ ...draft, note: e.target.value })}
              />
            </label>
            {spec.resume !== "none" && (
              <>
                <label className="ac-check">
                  <input
                    type="checkbox"
                    checked={attach}
                    disabled={!card.resume || spec.resume === "required"}
                    onChange={(e) =>
                      set({ ...draft, attach: e.target.checked })
                    }
                  />
                  Attach {card.resume || "a résumé"} · {spec.resume}
                </label>
                <Link
                  className="text-link"
                  href={
                    card.resume
                      ? "/careers/profile#profile-resume"
                      : "/onboarding?next=" +
                        encodeURIComponent("/careers/jobs/" + jobId + "/apply")
                  }
                >
                  {card.resume
                    ? "View profile to change résumé"
                    : "Upload résumé (PDF or DOCX, up to 5 MB)"}
                </Link>
              </>
            )}
          </>
        )}

        {last && (
          <div className="wizard-review">
            <p className="text-sm text-muted">
              Submitting as <strong>{card.name}</strong> ({card.email})
            </p>

            <div className="review-section">
              <div className="review-section-head">
                <h3>Experience &amp; availability</h3>
                <div className="flex flex-wrap gap-2">
                  {expStepIdx >= 0 ? (
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => move(expStepIdx)}
                    >
                      Edit experience
                    </button>
                  ) : null}
                  {availStepIdx >= 0 ? (
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => move(availStepIdx)}
                    >
                      Edit availability
                    </button>
                  ) : null}
                </div>
              </div>
              <DetailsList details={details} />
            </div>

            {spec ? (
              <>
                {spec.questions.length > 0 || note || spec.resume !== "none" ? (
                  <div className="review-section">
                    <div className="review-section-head">
                      <h3>Supporting details</h3>
                      {supportStepIdx >= 0 ? (
                        <button
                          type="button"
                          className="text-link"
                          onClick={() => move(supportStepIdx)}
                        >
                          Edit
                        </button>
                      ) : null}
                    </div>
                    {spec.questions.length > 0 ? (
                      <dl className="ac-answers">
                        {spec.questions.map((q, i) => (
                          <div key={i}>
                            <dt>{q.label}</dt>
                            <dd>{answers[i] || "Skipped"}</dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}
                    {note ? (
                      <p className="text-sm">
                        <strong>Cover note:</strong> {note}
                      </p>
                    ) : null}
                    <p className="text-sm">
                      <strong>Résumé:</strong>{" "}
                      {attach
                        ? card.resume || "Upload required"
                        : "No résumé attached"}
                    </p>
                  </div>
                ) : null}

                <div className="review-section">
                  <h3>Consent for this project</h3>
                  <p className="text-sm text-muted">
                    These answers are shared with ACES recruitment for{" "}
                    <strong>this project only</strong>. Submitting here does not
                    change your optional future talent-pool matching setting (
                    <strong>
                      {card.consent ? "currently on" : "currently off"}
                    </strong>
                    ).
                  </p>
                  <label className="ac-check">
                    <input
                      id="intake-confirm-checkbox"
                      type="checkbox"
                      required
                      checked={confirmed}
                      onChange={(e) => confirm(e.target.checked)}
                    />
                    I meet the listed requirements and agree to share these
                    answers with ACES recruitment for this project.
                  </label>
                  <p className="text-xs text-muted mt-2">
                    Review our{" "}
                    <Link href="/privacy" className="underline">
                      applicant privacy notice
                    </Link>{" "}
                    and{" "}
                    <a
                      href="https://acesintelligence.xyz/legal"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                    >
                      full terms
                    </a>
                    .
                  </p>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted">
                Saving updates your skills, languages, time zone and hours in My
                profile, and confirms your availability. Your talent-pool
                matching preference (
                <strong>{card.consent ? "currently on" : "currently off"}</strong>
                ) stays unchanged.
              </p>
            )}
          </div>
        )}

        {reviewIssues.length > 0 ? (
          <div className="error-box" role="alert">
            <strong>Please fix the following before submitting:</strong>
            <ul className="list-disc pl-5 mt-2 grid gap-1">
              {reviewIssues.map((item, idx) => (
                <li key={idx}>
                  {item.stepIndex !== step ? (
                    <button
                      type="button"
                      className="underline font-semibold"
                      onClick={() => move(item.stepIndex, item.fieldId)}
                    >
                      {item.message} (Edit {item.stepName})
                    </button>
                  ) : (
                    <span>{item.message}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="ac-row ac-between">
          {step > 0 && (
            <button
              type="button"
              className="button secondary"
              onClick={() => move(step - 1)}
            >
              Back
            </button>
          )}
          <button
            key={title}
            type="submit"
            disabled={Boolean(last && (needsExam || (attach && !card.resume)))}
            className="button"
          >
            {busy
              ? "Saving…"
              : last
                ? spec
                  ? isSupplier
                    ? "Send inquiry"
                    : "Submit application"
                  : "Save expertise"
                : nextTitle
                  ? `Continue to ${nextTitle}`
                  : "Continue"}
          </button>
        </div>
      </fieldset>
      <button
        type="button"
        className="text-link"
        disabled={busy}
        onClick={() => {
          if (window.confirm("Discard your unsaved changes?")) {
            try {
              sessionStorage.removeItem(key);
            } catch {
              // Ignore storage errors.
            }
            window.location.reload();
          }
        }}
      >
        Discard draft
      </button>
    </form>
  );
}
