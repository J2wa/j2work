"use client";
import { FormBuilder, type Template } from "./form-builder";
import { JobHeaderImage } from "@/components/job-header-image";
import { JobEditorPreview } from "./job-editor-preview";
import { AiDraftPanel } from "./ai-draft-panel";
import { HourlyRates } from "./hourly-rates";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { Zap } from "lucide-react";
import { toast } from "sonner";
import { auditJobBeforePublish } from "@/lib/admin-helpers";
import type { Job } from "@/lib/db/schema";
import {
  jobSchema,
  opportunityTypeLabels,
  opportunityTypes,
  payUnitLabels,
  payUnits,
  settings,
} from "@/lib/validation";
import type { z } from "zod";

type Input = z.infer<typeof jobSchema>;

const empty: Input = {
  title: "",
  department: "",
  roleType: "",
  workSetting: "Full-Time",
  location: "",
  remote: true,
  summary: "",
  description: "",
  requirements: "",
  isUrgent: false,
  isActive: false,
  headerImageUrl: null,
  hourlyRatePhpCents: null,
  hourlyRatePhpMaxCents: null,
  hourlyRateUsdCents: null,
  hourlyRateUsdMaxCents: null,
  opportunityType: null,
  payUnit: null,
  paySummaryNote: null,
  eligibleCountry: null,
  languagesText: null,
};

export function JobManagement({
  jobs,
  templates,
  initialCreate = false,
}: {
  jobs: Job[];
  templates: Template[];
  initialCreate?: boolean;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<Input>(empty);
  const [show, setShow] = useState(initialCreate);
  const [formVersion, setFormVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [imageStatus, setImageStatus] = useState<{
    url: string | null;
    state: "none" | "loading" | "loaded" | "error";
  }>({ url: null, state: "none" });
  const [confirmWarnings, setConfirmWarnings] = useState(false);
  const router = useRouter();

  const effectiveImageState: "none" | "loading" | "loaded" | "error" =
    !form.headerImageUrl
      ? "none"
      : imageStatus.url === form.headerImageUrl
        ? imageStatus.state
        : "loading";

  const prePublishWarnings = auditJobBeforePublish(
    {
      ...form,
      hourlyRatePhpCents: form.hourlyRatePhpCents ?? null,
      hourlyRatePhpMaxCents: form.hourlyRatePhpMaxCents ?? null,
      hourlyRateUsdCents: form.hourlyRateUsdCents ?? null,
      hourlyRateUsdMaxCents: form.hourlyRateUsdMaxCents ?? null,
    },
    effectiveImageState,
  );

  const handleImageStatus = useCallback(
    (url: string | null, state: "loading" | "loaded" | "error") => {
      setImageStatus({ url, state });
    },
    [],
  );

  async function save(
    id: string | null,
    data: Input | { isActive: boolean } | { isUrgent: boolean },
  ) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/jobs${id ? `/${id}` : ""}`, {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Could not save job.");
      if ("isUrgent" in data && Object.keys(data).length === 1) {
        toast.success(
          data.isUrgent
            ? "Marked as urgent hiring."
            : "Removed urgent hiring badge.",
        );
      } else {
        toast.success("Job saved.");
        setShow(false);
        setConfirmWarnings(false);
      }
      router.refresh();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not save job.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  function field(name: keyof Input, value: string | boolean | number | null) {
    setConfirmWarnings(false);
    setForm((f) => ({ ...f, [name]: value }));
  }

  function centsValue(cents: number | null | undefined) {
    return cents == null ? "" : cents / 100;
  }

  function parseCents(raw: string) {
    return raw === "" ? null : Math.round(Number(raw) * 100);
  }

  return (
    <>
      <button
        className="button mb-6"
        disabled={busy}
        onClick={() => {
          setFormVersion((version) => version + 1);
          setEditing(null);
          setForm(empty);
          setImageStatus({ url: null, state: "none" });
          setConfirmWarnings(false);
          setShow(true);
          setError("");
        }}
      >
        Create job
      </button>
      {show && (
        <form
          className="panel form-stack mb-6"
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = jobSchema.safeParse(form);
            if (!parsed.success) {
              setError(parsed.error.issues[0].message);
              return;
            }
            if (
              parsed.data.isActive &&
              prePublishWarnings.length > 0 &&
              !confirmWarnings
            ) {
              setConfirmWarnings(true);
              return;
            }
            save(editing, parsed.data);
          }}
        >
          <h2>{editing ? "Edit job" : "New job"}</h2>
          <AiDraftPanel
            key={formVersion}
            form={form}
            disabled={busy}
            onApply={(patch) =>
              setForm((current) => ({ ...current, ...patch }))
            }
          />
          <div className="form-grid">
            {(
              [
                ["title", "Job title", 160],
                ["department", "Department", 120],
                ["roleType", "Role type", 120],
                ["location", "Location", 160],
              ] as const
            ).map(([name, label, max]) => (
              <label key={name} className="field">
                {label}
                <input
                  required
                  maxLength={max}
                  value={form[name]}
                  disabled={busy}
                  onChange={(e) => field(name, e.target.value)}
                />
              </label>
            ))}
            <label className="field">
              Work setting
              <select
                value={form.workSetting}
                disabled={busy}
                onChange={(e) => field("workSetting", e.target.value)}
              >
                {settings.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="form-grid">
            <label className="field">
              Hourly rate (PHP min / fixed) — optional
              <input
                type="number"
                min="0"
                max="1000000"
                step="0.01"
                inputMode="decimal"
                placeholder="e.g. 350"
                value={centsValue(form.hourlyRatePhpCents)}
                disabled={busy}
                onChange={(e) =>
                  field("hourlyRatePhpCents", parseCents(e.target.value))
                }
              />
            </label>
            <label className="field">
              Hourly rate (PHP max — optional range)
              <input
                type="number"
                min="0"
                max="1000000"
                step="0.01"
                inputMode="decimal"
                placeholder="e.g. 500"
                value={centsValue(form.hourlyRatePhpMaxCents)}
                disabled={busy}
                onChange={(e) =>
                  field("hourlyRatePhpMaxCents", parseCents(e.target.value))
                }
              />
            </label>
            <label className="field">
              Hourly rate (USD min / fixed) — optional
              <input
                type="number"
                min="0"
                max="1000000"
                step="0.01"
                inputMode="decimal"
                placeholder="e.g. 7"
                value={centsValue(form.hourlyRateUsdCents)}
                disabled={busy}
                onChange={(e) =>
                  field("hourlyRateUsdCents", parseCents(e.target.value))
                }
              />
            </label>
            <label className="field">
              Hourly rate (USD max — optional range)
              <input
                type="number"
                min="0"
                max="1000000"
                step="0.01"
                inputMode="decimal"
                placeholder="e.g. 9"
                value={centsValue(form.hourlyRateUsdMaxCents)}
                disabled={busy}
                onChange={(e) =>
                  field("hourlyRateUsdMaxCents", parseCents(e.target.value))
                }
              />
            </label>
          </div>
          <p className="field-help">
            Enter a min rate alone for a fixed rate, or both min and max for a
            range (for example, 7 and 9 displays as $7–$9/hr). Currencies are
            entered independently without automatic conversion.
          </p>
          <fieldset className="ac-intake ac-box">
            <legend>Structured listing metadata (optional)</legend>
            <div className="form-grid">
              <label className="field">
                Opportunity type
                <select
                  value={form.opportunityType ?? ""}
                  disabled={busy}
                  onChange={(e) =>
                    field(
                      "opportunityType",
                      e.target.value
                        ? (e.target.value as NonNullable<Input["opportunityType"]>)
                        : null,
                    )
                  }
                >
                  <option value="">Auto-detect from listing text</option>
                  {opportunityTypes.map((type) => (
                    <option key={type} value={type}>
                      {opportunityTypeLabels[type]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Pay unit
                <select
                  value={form.payUnit ?? ""}
                  disabled={busy}
                  onChange={(e) =>
                    field(
                      "payUnit",
                      e.target.value
                        ? (e.target.value as NonNullable<Input["payUnit"]>)
                        : null,
                    )
                  }
                >
                  <option value="">Auto-detect from rates or text</option>
                  {payUnits.map((unit) => (
                    <option key={unit} value={unit}>
                      {payUnitLabels[unit]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Pay summary note
                <input
                  maxLength={240}
                  placeholder="e.g. PHP 400 per accepted recording"
                  value={form.paySummaryNote ?? ""}
                  disabled={busy}
                  onChange={(e) =>
                    field("paySummaryNote", e.target.value || null)
                  }
                />
              </label>
              <label className="field">
                Eligible country or region
                <input
                  maxLength={120}
                  placeholder="e.g. Philippines or Global"
                  value={form.eligibleCountry ?? ""}
                  disabled={busy}
                  onChange={(e) =>
                    field("eligibleCountry", e.target.value || null)
                  }
                />
              </label>
              <label className="field">
                Languages (comma-separated)
                <input
                  maxLength={240}
                  placeholder="e.g. English, Tagalog"
                  value={form.languagesText ?? ""}
                  disabled={busy}
                  onChange={(e) =>
                    field("languagesText", e.target.value || null)
                  }
                />
              </label>
            </div>
            <p className="field-help">
              Used for role badges, filters, and compensation summaries. Leave
              blank to keep automatic detection from existing listing fields.
            </p>
          </fieldset>
          <div className="field">
            <label htmlFor="job-header-upload">Header image — optional</label>
            <input
              id="job-header-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                if (file.size > 2 * 1024 * 1024) {
                  setError("Choose an image up to 2 MB.");
                  return;
                }
                setBusy(true);
                setError("");
                try {
                  const body = new FormData();
                  body.append("image", file);
                  const response = await fetch("/api/admin/job-images", {
                    method: "POST",
                    body,
                  });
                  const result = await response.json();
                  if (!response.ok)
                    throw new Error(
                      result.error || "Upload failed. Please try again.",
                    );
                  field("headerImageUrl", result.url);
                  toast.success("Image uploaded. Save the job to publish it.");
                } catch (error) {
                  setError(
                    error instanceof Error ? error.message : "Upload failed.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            />
            <p className="field-help">
              JPG, PNG or WebP, up to 2 MB. A wide image works best. Save the
              job after changing its image.
            </p>
            {busy && <p role="status">Please wait…</p>}
            {form.headerImageUrl && (
              <>
                <JobHeaderImage
                  url={form.headerImageUrl}
                  onStatusChange={(state) =>
                    handleImageStatus(form.headerImageUrl ?? null, state)
                  }
                />
                <button
                  type="button"
                  className="button small secondary"
                  disabled={busy}
                  onClick={() => field("headerImageUrl", null)}
                >
                  Remove image
                </button>
              </>
            )}
          </div>
          {(
            [
              ["summary", "Brief summary", 500],
              ["description", "Description", 15000],
              ["requirements", "Requirements (one per line)", 10000],
            ] as const
          ).map(([name, label, max]) => (
            <label className="field" key={name}>
              {label}
              <textarea
                required
                rows={name === "summary" ? 2 : 5}
                maxLength={max}
                value={form[name]}
                disabled={busy}
                onChange={(e) => field(name, e.target.value)}
              />
            </label>
          ))}
          <FormBuilder
            key={formVersion}
            initial={templates}
            value={form.intakeForm}
            change={(intakeForm) => {
              setConfirmWarnings(false);
              setForm((f) => ({ ...f, intakeForm }));
            }}
          />
          <JobEditorPreview form={form} imageState={effectiveImageState} />
          <label className="checkbox-card">
            <input
              type="checkbox"
              checked={form.remote}
              disabled={busy}
              onChange={(e) => field("remote", e.target.checked)}
            />
            <span>
              <strong>Remote work available</strong>
            </span>
          </label>
          <label className="checkbox-card">
            <input
              type="checkbox"
              checked={form.isUrgent}
              disabled={busy}
              onChange={(e) => field("isUrgent", e.target.checked)}
            />
            <span>
              <strong>Urgent hiring</strong>
              <small>
                Highlights this role with an Urgent hiring badge and prioritizes
                it at the top of public listings.
              </small>
            </span>
          </label>
          <label className="checkbox-card">
            <input
              type="checkbox"
              checked={form.isActive}
              disabled={busy}
              onChange={(e) => field("isActive", e.target.checked)}
            />
            <span>
              <strong>Active — visible to applicants</strong>
            </span>
          </label>
          {confirmWarnings && form.isActive && prePublishWarnings.length > 0 && (
            <div className="warning-banner" role="alert">
              <strong>
                This active listing has {prePublishWarnings.length} pre-publish{" "}
                {prePublishWarnings.length === 1 ? "warning" : "warnings"}.
              </strong>{" "}
              Review the flags above or click <strong>Publish anyway</strong> to
              save and show this role publicly.
            </div>
          )}
          {error && (
            <p role="alert" className="field-error">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button disabled={busy} className="button">
              {busy
                ? "Saving…"
                : confirmWarnings &&
                    form.isActive &&
                    prePublishWarnings.length > 0
                  ? "Publish anyway"
                  : "Save job"}
            </button>
            <button
              type="button"
              disabled={busy}
              className="button secondary"
              onClick={() => {
                setConfirmWarnings(false);
                setShow(false);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      <div className="job-grid">
        {jobs.map((job) => (
          <article className="job-card" key={job.id}>
            <JobHeaderImage url={job.headerImageUrl} />
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`status-badge ${job.isActive ? "submitted" : "not_selected"}`}
              >
                {job.isActive ? "Active" : "Inactive"}
              </span>
              {job.isUrgent ? (
                <span className="urgent-badge">
                  <Zap size={12} aria-hidden="true" /> Urgent hiring
                </span>
              ) : null}
            </div>
            <h2 className="mt-1">{job.title}</h2>
            <HourlyRates job={job} />
            <p>
              {job.department} · {job.workSetting} · {job.location}
            </p>
            <div className="job-card-actions">
              <button
                className="button small secondary"
                disabled={busy}
                onClick={() => {
                  setFormVersion((version) => version + 1);
                  setForm(
                    jobSchema.parse({
                      title: job.title,
                      headerImageUrl: job.headerImageUrl,
                      hourlyRatePhpCents: job.hourlyRatePhpCents,
                      hourlyRatePhpMaxCents: job.hourlyRatePhpMaxCents,
                      hourlyRateUsdCents: job.hourlyRateUsdCents,
                      hourlyRateUsdMaxCents: job.hourlyRateUsdMaxCents,
                      opportunityType: job.opportunityType ?? null,
                      payUnit: job.payUnit ?? null,
                      paySummaryNote: job.paySummaryNote ?? null,
                      eligibleCountry: job.eligibleCountry ?? null,
                      languagesText: job.languagesText ?? null,
                      department: job.department,
                      roleType: job.roleType,
                      workSetting: job.workSetting,
                      location: job.location,
                      remote: job.remote,
                      summary: job.summary,
                      description: job.description,
                      requirements: job.requirements,
                      intakeForm: job.intakeForm,
                      isUrgent: job.isUrgent,
                      isActive: job.isActive,
                    }),
                  );
                  setEditing(job.id);
                  setImageStatus({ url: null, state: "none" });
                  setConfirmWarnings(false);
                  setShow(true);
                  setError("");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                Edit
              </button>
              <button
                className={`button small ${job.isUrgent ? "urgent-active" : "secondary"}`}
                disabled={busy}
                onClick={() => save(job.id, { isUrgent: !job.isUrgent })}
                aria-pressed={job.isUrgent}
              >
                <Zap size={14} aria-hidden="true" />
                {job.isUrgent ? "Urgent hiring" : "Mark urgent"}
              </button>
              <button
                className="button small secondary"
                disabled={busy}
                onClick={() => save(job.id, { isActive: !job.isActive })}
              >
                {job.isActive ? "Deactivate" : "Activate"}
              </button>
            </div>
          </article>
        ))}
      </div>
      {!jobs.length && (
        <div className="empty-state">
          <h2>No jobs yet</h2>
          <p>
            Create a job and activate it when you are ready to accept
            applications.
          </p>
        </div>
      )}
    </>
  );
}
