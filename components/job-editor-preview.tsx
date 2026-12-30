"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Smartphone, Zap } from "lucide-react";
import type { z } from "zod";
import { auditJobBeforePublish } from "@/lib/admin-helpers";
import { fieldsFor, labels } from "@/lib/intake";
import {
  buildPreparationChecklist,
  classifyOpportunity,
  extractMaterialConditions,
  formatCleanLocation,
  formatCompensationSummary,
  formatLanguagesSummary,
  oneSentenceSummary,
  parseStructuredDescription,
} from "@/lib/role-metadata";
import type { jobSchema } from "@/lib/validation";
import { JobHeaderImage } from "./job-header-image";

type JobInput = z.infer<typeof jobSchema>;

export function JobEditorPreview({
  form,
  imageState,
}: {
  form: JobInput;
  imageState: "none" | "loading" | "loaded" | "error";
}) {
  const [tab, setTab] = useState<"card" | "detail" | "mobile">("card");

  const normalizedForm = {
    ...form,
    hourlyRatePhpCents: form.hourlyRatePhpCents ?? null,
    hourlyRatePhpMaxCents: form.hourlyRatePhpMaxCents ?? null,
    hourlyRateUsdCents: form.hourlyRateUsdCents ?? null,
    hourlyRateUsdMaxCents: form.hourlyRateUsdMaxCents ?? null,
  };
  const warnings = auditJobBeforePublish(normalizedForm, imageState);
  const opportunity = classifyOpportunity(normalizedForm);
  const compensation = formatCompensationSummary(normalizedForm);
  const languageSummary = formatLanguagesSummary(normalizedForm, 4);
  const cleanLocation = formatCleanLocation(
    form.eligibleCountry?.trim() || form.location,
    form.remote,
  );
  const summaryLine = oneSentenceSummary(form.summary);
  const conditions = extractMaterialConditions(form);
  const sections = parseStructuredDescription(form.description || "");
  const checklist = buildPreparationChecklist(form, {
    jobId: "preview",
    signedIn: true,
    resumeReady: false,
  });

  const activeFields = form.intakeForm
    ? fieldsFor([form.intakeForm.path], form.intakeForm).map(
        (key) => labels[key] || key,
      )
    : ["Résumé (PDF or DOCX)", "Cover note (optional)"];

  const ctaLabel = opportunity.isSupplier
    ? "Start supplier inquiry"
    : form.intakeForm
      ? "Apply for project"
      : "Apply now";

  return (
    <section className="job-preview-shell" aria-label="Listing preview and checks">
      <div className="prepublish-checks" role="region" aria-label="Pre-publish checks">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <strong className="text-sm">Pre-publish checks</strong>
          <span
            className={`status-badge ${warnings.length === 0 ? "shortlisted" : warnings.some((w) => w.severity === "error") ? "not_selected" : "reviewing"}`}
          >
            {warnings.length === 0
              ? "Ready to publish"
              : `${warnings.length} ${warnings.length === 1 ? "flag" : "flags"}`}
          </span>
        </div>
        {warnings.length === 0 ? (
          <p className="text-sm text-muted flex items-center gap-2">
            <CheckCircle2 size={15} aria-hidden="true" />
            Compensation context, dates, and header artwork look clear.
          </p>
        ) : (
          <ul className="prepublish-list">
            {warnings.map((w) => (
              <li key={w.id} className="prepublish-item" data-severity={w.severity}>
                <AlertTriangle size={15} aria-hidden="true" />
                <div>
                  <strong>{w.title}</strong>
                  <p>{w.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="job-preview-header">
        <strong className="text-sm">Applicant preview</strong>
        <div className="job-preview-tabs" role="tablist" aria-label="Preview modes">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "card"}
            className={tab === "card" ? "active" : undefined}
            onClick={() => setTab("card")}
          >
            Role card
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "detail"}
            className={tab === "detail" ? "active" : undefined}
            onClick={() => setTab("detail")}
          >
            Role detail
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "mobile"}
            className={tab === "mobile" ? "active" : undefined}
            onClick={() => setTab("mobile")}
          >
            <Smartphone size={14} aria-hidden="true" /> Mobile application
          </button>
        </div>
      </div>

      <div className="job-preview-stage" role="tabpanel">
        {tab === "card" && (
          <article className="job-preview-card">
            {form.headerImageUrl && imageState !== "error" && (
              <div className="job-preview-image">
                <JobHeaderImage url={form.headerImageUrl} />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span className="status-badge">{opportunity.label}</span>
              {form.isUrgent && (
                <span className="urgent-badge">
                  <Zap size={12} aria-hidden="true" /> Urgent hiring
                </span>
              )}
              <span className="text-xs text-muted">{form.workSetting}</span>
            </div>
            <h3>{form.title || "Untitled role"}</h3>
            <p className="text-sm text-muted">
              {cleanLocation}
              {languageSummary ? ` · ${languageSummary}` : ""}
            </p>
            <p className="text-sm">
              {compensation.primary ? (
                <>
                  <strong>{compensation.primary}</strong>
                  {compensation.secondary ? ` · ${compensation.secondary}` : ""}
                  {compensation.fallback ? (
                    <span className="text-muted block mt-1">{compensation.fallback}</span>
                  ) : null}
                </>
              ) : (
                <span className="text-muted">{compensation.fallback}</span>
              )}
            </p>
            {summaryLine && <p className="text-sm text-muted">{summaryLine}</p>}
            <div className="pt-2">
              <span className="button small" aria-hidden="true">
                {ctaLabel}
              </span>
            </div>
          </article>
        )}

        {tab === "detail" && (
          <div className="job-preview-detail space-y-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="status-badge">{opportunity.label}</span>
                {form.isUrgent && (
                  <span className="urgent-badge">
                    <Zap size={12} aria-hidden="true" /> Urgent hiring
                  </span>
                )}
              </div>
              <h3>{form.title || "Untitled role"}</h3>
              <p className="text-sm text-muted">
                {form.department || "Department"} · {form.workSetting} ·{" "}
                {cleanLocation}
                {languageSummary ? ` · ${languageSummary}` : ""}
              </p>
              <p className="text-sm mt-2">
                {compensation.primary ? (
                  <>
                    <strong>{compensation.primary}</strong>
                    {compensation.secondary ? ` · ${compensation.secondary}` : ""}
                    {compensation.fallback ? (
                      <span className="text-muted block mt-1">{compensation.fallback}</span>
                    ) : null}
                  </>
                ) : (
                  <span className="text-muted">{compensation.fallback}</span>
                )}
              </p>
            </div>

            {conditions.length > 0 && (
              <div className="rounded border p-3 bg-surface space-y-1">
                <strong className="text-xs uppercase tracking-wider text-muted">
                  Key conditions
                </strong>
                <ul className="text-sm list-disc pl-4 space-y-1">
                  {conditions.map((c) => (
                    <li key={`${c.kind}-${c.label}`}>
                      <strong>{c.label}:</strong> {c.detail}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-3">
              {sections.length > 0 ? (
                sections.slice(0, 4).map((sec, i) => (
                  <div key={i}>
                    {sec.heading && <h4 className="text-sm font-semibold">{sec.heading}</h4>}
                    {sec.paragraphs.map((p, j) => (
                      <p key={j} className="text-sm text-muted mt-1">
                        {p}
                      </p>
                    ))}
                    {sec.bullets.length > 0 && (
                      <ul className="list-disc pl-4 text-sm text-muted mt-1">
                        {sec.bullets.map((b, k) => (
                          <li key={k}>{b}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted">
                  Add a description to preview structured headings and sections.
                </p>
              )}
            </div>

            {checklist.length > 0 && (
              <div className="rounded border p-3 space-y-2">
                <strong className="text-sm">What to prepare</strong>
                <ul className="text-xs space-y-1">
                  {checklist.map((item) => (
                    <li key={item.key} className="flex items-center justify-between gap-2">
                      <span>{item.label}</span>
                      <span className="status-badge">{item.statusLabel}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {tab === "mobile" && (
          <div className="job-preview-mobile-frame" aria-label="Mobile application preview (375px)">
            <div className="mobile-frame-bar">Mobile preview · 375 px</div>
            <div className="space-y-3">
              <span className="status-badge">{opportunity.label}</span>
              <h3>{form.title || "Untitled role"}</h3>
              <p className="text-xs text-muted">{cleanLocation}</p>
              <p className="text-xs">
                <strong>{compensation.primary || compensation.fallback}</strong>
              </p>
              <div className="border-t pt-3 space-y-2">
                <strong className="text-xs block">Application fields</strong>
                <ul className="text-xs text-muted space-y-1">
                  {activeFields.slice(0, 8).map((label) => (
                    <li key={label} className="rounded border px-2 py-1.5 bg-surface">
                      {label}
                    </li>
                  ))}
                  {activeFields.length > 8 && (
                    <li className="text-muted">
                      + {activeFields.length - 8} more fields
                    </li>
                  )}
                </ul>
                {form.intakeForm && form.intakeForm.questions.length > 0 && (
                  <div className="pt-2 space-y-1">
                    <strong className="text-xs block">Screening questions</strong>
                    {form.intakeForm.questions.map((q, i) => (
                      <div key={i} className="text-xs rounded border px-2 py-1.5">
                        {q.label || `Question ${i + 1}`}
                        {q.required ? " *" : ""}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="mobile-frame-sticky">
                <span className="button small w-full justify-center" aria-hidden="true">
                  {ctaLabel}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
