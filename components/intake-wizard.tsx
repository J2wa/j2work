"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { PathPicker, Fields, DetailsList } from "./intake-fields";
import {
  fieldsFor,
  clean,
  requirements,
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
export function IntakeWizard({
  id,
  card,
  spec,
  jobId,
  initialPaths = [],
}: {
  id: string;
  card: Card;
  spec?: FormSpec;
  jobId?: string;
  initialPaths?: Pathway[];
}) {
  const router = useRouter();
  const top = useRef<HTMLHeadingElement>(null);
  const version = JSON.stringify(spec || {});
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
  const [ready, start] = useState(false),
    [status, show] = useState(""),
    [confirmed, confirm] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const { paths, values, answers, note, step, attach } = draft;
  const keys = fieldsFor(paths, spec);
  const steps = [
    ...(!spec ? ["Interests"] : []),
    "Your experience",
    "Availability",
    ...(keys.some((k) => proofs.includes(k)) || spec
      ? ["Supporting details"]
      : []),
    "Review",
  ];
  const title = steps[step];
  const last = title === "Review";
  const details = clean({ paths, values }, spec);
  const body = { details, version, attach, answers, confirmed };
  const needsExam = spec?.assessment && !card.passed.includes(spec.assessment);
  useEffect(() => {
    const timer = window.setTimeout(() => {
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
          show("Draft restored in this tab");
        }
      } catch {}
      start(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [key, version, card.revision, card.sequence, spec]);
  useEffect(() => {
    if (!ready || busy) return;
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
    } catch {
      const timer = window.setTimeout(
        () => show("Draft storage unavailable"),
        0,
      );
      return () => window.clearTimeout(timer);
    }
  }, [key, draft, version, card.revision, card.sequence, ready, busy]);
  function move(to: number) {
    fail("");
    confirm(false);
    set({ ...draft, step: to });
    requestAnimationFrame(() => {
      top.current?.focus();
      top.current?.scrollIntoView({ block: "start" });
    });
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!paths.length) return fail("Choose at least one opportunity.");
    const issue = invalidDetails({
      paths,
      values: Object.fromEntries(
        Object.entries(details.values).filter(([k]) => fieldKeys.includes(k)),
      ),
    });
    if (issue) return fail(issue);
    if (!last) {
      move(step + 1);
      return;
    }
    if (spec) {
      const issue = validateSubmission(spec, body);
      if (issue) return fail(issue);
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
      if (!res.ok)
        throw new Error(
          result.error || "Please review the form and try again.",
        );
      try {
        sessionStorage.removeItem(key);
      } catch {}
      toast.success(spec ? "Application submitted" : "Expertise saved");
      window.scrollTo(0, 0);
      router.push(
        spec ? "/careers/applications" : "/careers/expertise?saved=1",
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
    <form className="ac-intake ac-wizard panel" onSubmit={submit}>
      <div className="ac-row ac-between">
        <span className="eyebrow">
          Step {step + 1} of {steps.length}
        </span>
        <small>{status || (ready ? "Draft saved in this tab" : "")}</small>
      </div>
      <progress
        value={step + 1}
        max={steps.length}
        aria-label="Form progress"
      />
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
                ? "Fields marked * are required."
                : "These details are optional."}{" "}
              Separate multiple items with commas.
            </p>
            <Fields
              spec={spec}
              keys={fieldKeys}
              values={values}
              change={(k, v) =>
                set({ ...draft, values: { ...values, [k]: v } })
              }
            />
          </>
        )}
        {spec && title === "Supporting details" && (
          <>
            {spec.questions.map((q, i) => (
              <label key={i} className="field">
                {q.label}
                {q.required ? " *" : ""}
                <textarea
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
            <label className="field">
              Cover note (optional)
              <textarea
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
                      ? "/careers/profile"
                      : "/onboarding?next=" +
                        encodeURIComponent("/careers/jobs/" + jobId + "/apply")
                  }
                >
                  {card.resume
                    ? "View profile to change résumé"
                    : "Upload résumé"}
                </Link>
              </>
            )}
          </>
        )}
        {last && (
          <>
            <p>
              {card.name} · {card.email}
            </p>
            <DetailsList details={details} />
            {spec ? (
              <>
                <dl className="ac-answers">
                  {spec.questions.map((q, i) => (
                    <div key={i}>
                      <dt>{q.label}</dt>
                      <dd>{answers[i] || "Skipped"}</dd>
                    </div>
                  ))}
                </dl>
                {note && <p>{note}</p>}
                <p>
                  {attach
                    ? "Résumé · " + (card.resume || "Upload required")
                    : "No résumé attached"}
                </p>
                <ul>
                  {requirements(spec).map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                {needsExam && spec.assessment && (
                  <p>
                    Pass{" "}
                    <Link
                      className="text-link"
                      href={"/calibration?domain=" + spec.assessment}
                    >
                      {examNames[spec.assessment]} calibration
                    </Link>{" "}
                    and return to this application.
                  </p>
                )}
                <label className="ac-check">
                  <input
                    type="checkbox"
                    required
                    checked={confirmed}
                    onChange={(e) => confirm(e.target.checked)}
                  />
                  I meet the listed requirements and agree to share these
                  answers with ACES recruitment for this project.
                </label>
              </>
            ) : (
              <p>
                Saving updates your skills, languages, time zone and hours in My
                profile, and confirms your availability. Your talent pool
                preference stays unchanged.
              </p>
            )}
          </>
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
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
            disabled={!!(last && (needsExam || (attach && !card.resume)))}
            className="button"
          >
            {busy
              ? "Saving…"
              : last
                ? spec
                  ? "Submit application"
                  : "Save expertise"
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
            } catch {}
            window.location.reload();
          }
        }}
      >
        Discard draft
      </button>
    </form>
  );
}
