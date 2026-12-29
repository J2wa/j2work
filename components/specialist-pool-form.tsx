"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import {
  CREDENTIAL_LEVELS,
  EXPERIENCE_LEVELS,
  SPECIALIST_DOMAINS,
} from "@/lib/role-catalog";
import { formatRoleLabel } from "@/lib/role-display";
import { settings, specialistSchema } from "@/lib/validation";

const initialValues = {
  fullName: "",
  email: "",
  primaryDomain: "" as string,
  specialtyDetails: "",
  yearsExperience: "" as string,
  highestCredential: "" as string,
  preferredWorkSetting: "Project-Basis" as (typeof settings)[number],
  portfolioUrl: "",
  availabilityNotes: "",
};

export function SpecialistPoolForm() {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  function update(key: keyof typeof initialValues, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: "", form: "" }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    const parsed = specialistSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/specialists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error || "Could not submit your details. Please try again.",
        );
      }
      setSubmitted(true);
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

  if (submitted) {
    return (
      <div className="specialist-card specialist-success" role="status">
        <div className="specialist-success-icon">
          <CheckCircle2 size={28} aria-hidden="true" />
        </div>
        <h3>Thanks for your interest</h3>
        <p>
          ACES Recruitment will contact you if your experience matches an
          upcoming project. For help correcting your details, contact ACES
          through the{" "}
          <a className="text-link" href="https://acesintelligence.xyz/inquiry">
            company inquiry page
          </a>
          .
        </p>
        <div className="specialist-success-actions">
          <Link href="/signup" className="button">
            Create full applicant profile{" "}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      className="specialist-card"
      onSubmit={onSubmit}
      noValidate
      aria-labelledby="specialist-form-title"
    >
      <div className="specialist-card-head">
        <h3 id="specialist-form-title">Join the Domain Specialist Pool</h3>
        <p>
          Share your domain credentials once. We’ll contact you directly for
          future expert-level AI training, review, and research engagements.
        </p>
      </div>

      <fieldset disabled={busy} className="contents">
        <div className="form-stack specialist-stack">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="sp-name">Full name</label>
              <input
                id="sp-name"
                type="text"
                autoComplete="name"
                placeholder="Dr. Maria Santos"
                value={values.fullName}
                onChange={(e) => update("fullName", e.target.value)}
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? "sp-name-error" : undefined}
                required
              />
              {errors.fullName ? (
                <p id="sp-name-error" className="field-error">{errors.fullName}</p>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="sp-email">Email address</label>
              <input
                id="sp-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={values.email}
                onChange={(e) => update("email", e.target.value)}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "sp-email-error" : undefined}
                required
              />
              {errors.email ? (
                <p id="sp-email-error" className="field-error">{errors.email}</p>
              ) : null}
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="sp-domain">Primary domain</label>
              <select
                id="sp-domain"
                value={values.primaryDomain}
                onChange={(e) => update("primaryDomain", e.target.value)}
                aria-invalid={Boolean(errors.primaryDomain)}
                aria-describedby={errors.primaryDomain ? "sp-domain-error" : undefined}
                required
              >
                <option value="">Select your field…</option>
                {SPECIALIST_DOMAINS.map((domain) => (
                  <option key={domain} value={domain}>
                    {domain}
                  </option>
                ))}
              </select>
              {errors.primaryDomain ? (
                <p id="sp-domain-error" className="field-error">{errors.primaryDomain}</p>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="sp-credential">Highest credential</label>
              <select
                id="sp-credential"
                value={values.highestCredential}
                onChange={(e) => update("highestCredential", e.target.value)}
                aria-invalid={Boolean(errors.highestCredential)}
                aria-describedby={errors.highestCredential ? "sp-credential-error" : undefined}
                required
              >
                <option value="">Select credential…</option>
                {CREDENTIAL_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
              {errors.highestCredential ? (
                <p id="sp-credential-error" className="field-error">{errors.highestCredential}</p>
              ) : null}
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="sp-specialty">Specialty / role focus</label>
              <input
                id="sp-specialty"
                type="text"
                placeholder="e.g. Internal Medicine MD, Rust/Python, CPA Audit"
                maxLength={240}
                value={values.specialtyDetails}
                onChange={(e) => update("specialtyDetails", e.target.value)}
                aria-invalid={Boolean(errors.specialtyDetails)}
                aria-describedby={errors.specialtyDetails ? "sp-specialty-error" : undefined}
                required
              />
              {errors.specialtyDetails ? (
                <p id="sp-specialty-error" className="field-error">{errors.specialtyDetails}</p>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="sp-years">Experience</label>
              <select
                id="sp-years"
                value={values.yearsExperience}
                onChange={(e) => update("yearsExperience", e.target.value)}
                aria-invalid={Boolean(errors.yearsExperience)}
                aria-describedby={errors.yearsExperience ? "sp-years-error" : undefined}
                required
              >
                <option value="">Years in field…</option>
                {EXPERIENCE_LEVELS.map((exp) => (
                  <option key={exp} value={exp}>
                    {exp}
                  </option>
                ))}
              </select>
              {errors.yearsExperience ? (
                <p id="sp-years-error" className="field-error">{errors.yearsExperience}</p>
              ) : null}
            </div>
          </div>

          <fieldset className="work-setting">
            <legend>Preferred engagement</legend>
            <div>
              {settings.map((s) => (
                <label
                  key={s}
                  className={
                    values.preferredWorkSetting === s ? "selected" : ""
                  }
                >
                  <input
                    type="radio"
                    name="specialistWorkSetting"
                    value={s}
                    checked={values.preferredWorkSetting === s}
                    onChange={() => update("preferredWorkSetting", s)}
                  />
                  {formatRoleLabel(s)}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="field">
            <label htmlFor="sp-portfolio">
              LinkedIn, Scholar, GitHub, or portfolio <span>Optional</span>
            </label>
            <input
              id="sp-portfolio"
              type="url"
              placeholder="https://linkedin.com/in/your-profile"
              maxLength={500}
              value={values.portfolioUrl}
              onChange={(e) => update("portfolioUrl", e.target.value)}
              aria-invalid={Boolean(errors.portfolioUrl)}
              aria-describedby={errors.portfolioUrl ? "sp-portfolio-error" : undefined}
            />
            {errors.portfolioUrl ? (
              <p id="sp-portfolio-error" className="field-error">{errors.portfolioUrl}</p>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="sp-notes">
              Availability, languages, or topics <span>Optional</span>
            </label>
            <textarea
              id="sp-notes"
              rows={2}
              maxLength={1000}
              placeholder="Share weekly hours available, languages spoken, or niche subfields."
              value={values.availabilityNotes}
              onChange={(e) => update("availabilityNotes", e.target.value)}
            />
          </div>
        </div>
      </fieldset>

      {errors.form ? (
        <div className="error-box" role="alert">
          {errors.form}
        </div>
      ) : null}

      <button type="submit" className="button w-full mt-5" disabled={busy}>
        {busy ? (
          <>
            <LoaderCircle size={17} className="animate-spin" /> Submitting…
          </>
        ) : (
          <>
            Join specialist talent pool{" "}
            <ArrowRight size={16} aria-hidden="true" />
          </>
        )}
      </button>
      <p className="specialist-footnote">
        No commitment required. Your details are reviewed solely by ACES
        Intelligence for upcoming specialist projects.{" "}
        <Link href="/privacy">Privacy notice</Link>
      </p>
    </form>
  );
}
