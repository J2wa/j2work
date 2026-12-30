"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import {
  CANONICAL_SPECIALIST_DOMAINS,
  CREDENTIAL_LEVELS,
  EXPERIENCE_LEVELS,
  LEGACY_SPECIALIST_DOMAIN_MAP,
  normalizeSpecialistDomain,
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

const legacyAliasesByCanonical = new Map<string, string[]>();
for (const [legacy, canonical] of Object.entries(LEGACY_SPECIALIST_DOMAIN_MAP)) {
  const existing = legacyAliasesByCanonical.get(canonical) ?? [];
  existing.push(legacy.toLowerCase());
  legacyAliasesByCanonical.set(canonical, existing);
}

export function SpecialistPoolForm() {
  const [values, setValues] = useState(initialValues);
  const [domainQuery, setDomainQuery] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const filteredDomains = useMemo(() => {
    const q = domainQuery.trim().toLowerCase();
    if (!q) return CANONICAL_SPECIALIST_DOMAINS;
    return CANONICAL_SPECIALIST_DOMAINS.filter((domain) => {
      if (domain.toLowerCase().includes(q)) return true;
      const aliases = legacyAliasesByCanonical.get(domain) ?? [];
      return aliases.some((alias) => alias.includes(q));
    });
  }, [domainQuery]);

  function update(key: keyof typeof initialValues, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: "", form: "" }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    const normalizedValues = {
      ...values,
      primaryDomain: values.primaryDomain
        ? normalizeSpecialistDomain(values.primaryDomain)
        : "",
    };
    const parsed = specialistSchema.safeParse(normalizedValues);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      const firstKey = Object.keys(nextErrors)[0];
      const fieldIdMap: Record<string, string> = {
        fullName: "sp-name",
        email: "sp-email",
        primaryDomain: "sp-domain-search",
        highestCredential: "sp-credential",
        specialtyDetails: "sp-specialty",
        yearsExperience: "sp-years",
        portfolioUrl: "sp-portfolio",
      };
      if (firstKey && fieldIdMap[firstKey]) {
        document.getElementById(fieldIdMap[firstKey])?.focus();
      }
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
          ACES Recruitment will contact you by email if your experience matches
          an upcoming project. This registration did not create an account. For
          help correcting your details, contact ACES through the{" "}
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
        <h3 id="specialist-form-title">Quick specialist registration</h3>
        <p>
          Share your domain credentials once. We’ll contact you directly for
          future expert-level AI training, review, and research engagements.
        </p>
        <p className="specialist-disclosure">
          <strong>What this saves:</strong> Your name, email, domain,
          credentials, experience, preferred engagement, optional portfolio link,
          and notes. <strong>It does not create an account.</strong> Updates
          arrive by email when a matching project opens.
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
                <p id="sp-name-error" className="field-error">
                  {errors.fullName}
                </p>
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
                <p id="sp-email-error" className="field-error">
                  {errors.email}
                </p>
              ) : null}
            </div>
          </div>

          <div className="field">
            <label htmlFor="sp-domain-search">Primary domain</label>
            <input
              id="sp-domain-search"
              type="search"
              placeholder="Search fields (e.g. Law, Medicine, Finance, Engineering)"
              value={domainQuery}
              onChange={(e) => setDomainQuery(e.target.value)}
              aria-invalid={Boolean(errors.primaryDomain)}
              aria-describedby={
                errors.primaryDomain ? "sp-domain-error" : "sp-domain-help"
              }
            />
            {values.primaryDomain ? (
              <p className="field-help">
                Selected: <strong>{values.primaryDomain}</strong>{" "}
                <button
                  type="button"
                  className="text-link inline-clear-btn"
                  onClick={() => update("primaryDomain", "")}
                >
                  Change
                </button>
              </p>
            ) : (
              <p id="sp-domain-help" className="field-help">
                Pick the closest field below. Duplicate categories have been merged.
              </p>
            )}
            <div
              className="ac-row"
              role="radiogroup"
              aria-label="Choose your primary domain"
            >
              {filteredDomains.map((domain) => {
                const active = values.primaryDomain === domain;
                return (
                  <button
                    key={domain}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`ac-chip${active ? " selected" : ""}`}
                    onClick={() => update("primaryDomain", domain)}
                  >
                    {domain}
                  </button>
                );
              })}
              {filteredDomains.length === 0 ? (
                <p className="field-help">
                  No matching field. Try another keyword or pick{" "}
                  <button
                    type="button"
                    className="text-link inline-clear-btn"
                    onClick={() => {
                      update("primaryDomain", "Other Specialized Domain");
                      setDomainQuery("");
                    }}
                  >
                    Other Specialized Domain
                  </button>
                  .
                </p>
              ) : null}
            </div>
            {errors.primaryDomain ? (
              <p id="sp-domain-error" className="field-error">
                {errors.primaryDomain}
              </p>
            ) : null}
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="sp-credential">Highest credential</label>
              <select
                id="sp-credential"
                value={values.highestCredential}
                onChange={(e) => update("highestCredential", e.target.value)}
                aria-invalid={Boolean(errors.highestCredential)}
                aria-describedby={
                  errors.highestCredential ? "sp-credential-error" : undefined
                }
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
                <p id="sp-credential-error" className="field-error">
                  {errors.highestCredential}
                </p>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="sp-years">Experience</label>
              <select
                id="sp-years"
                value={values.yearsExperience}
                onChange={(e) => update("yearsExperience", e.target.value)}
                aria-invalid={Boolean(errors.yearsExperience)}
                aria-describedby={
                  errors.yearsExperience ? "sp-years-error" : undefined
                }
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
                <p id="sp-years-error" className="field-error">
                  {errors.yearsExperience}
                </p>
              ) : null}
            </div>
          </div>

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
              aria-describedby={
                errors.specialtyDetails ? "sp-specialty-error" : undefined
              }
              required
            />
            {errors.specialtyDetails ? (
              <p id="sp-specialty-error" className="field-error">
                {errors.specialtyDetails}
              </p>
            ) : null}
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
              aria-describedby={
                errors.portfolioUrl ? "sp-portfolio-error" : undefined
              }
            />
            {errors.portfolioUrl ? (
              <p id="sp-portfolio-error" className="field-error">
                {errors.portfolioUrl}
              </p>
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
            Submit specialist registration{" "}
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
