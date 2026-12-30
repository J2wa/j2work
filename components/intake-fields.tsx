"use client";

import { useState } from "react";
import {
  Check,
  BookOpen,
  Bot,
  ScanLine,
  Languages,
  Mic,
  Camera,
  Palette,
  CodeXml,
  ShieldCheck,
  BriefcaseBusiness,
  Users,
  Sprout,
  Plus,
} from "lucide-react";
import {
  domains,
  labels,
  pathways,
  links,
  splitTags,
  type Pathway,
  type Snapshot,
  type Details,
  type FormSpec,
  requiredFields,
  isLink,
} from "@/lib/intake";
import { TagInput } from "./tag-input";
import { TimeZonePicker } from "./timezone-picker";

const icons = {
  expert: BookOpen,
  ai: Bot,
  annotation: ScanLine,
  language: Languages,
  voice: Mic,
  collection: Camera,
  creative: Palette,
  tech: CodeXml,
  qa: ShieldCheck,
  ops: BriefcaseBusiness,
  study: Users,
  general: Sprout,
  other: Plus,
};

const PATH_GROUPS: Array<{ title: string; keys: Pathway[] }> = [
  {
    title: "Evaluate AI",
    keys: ["ai", "annotation", "qa"],
  },
  {
    title: "Contribute data",
    keys: ["language", "voice", "collection", "study"],
  },
  {
    title: "Use professional expertise",
    keys: ["expert", "creative"],
  },
  {
    title: "Build or manage projects",
    keys: ["tech", "ops"],
  },
  {
    title: "Flexible starting points",
    keys: ["general", "other"],
  },
];

export function PathPicker({
  value,
  onChange,
}: {
  value: Pathway[];
  onChange: (p: Pathway[]) => void;
}) {
  return (
    <fieldset className="ac-intake">
      <legend>What would you like to do?</legend>
      <p>
        Choose as many options as fit your skills. You can update these choices
        later or pick “Choose later”.
      </p>
      <small aria-live="polite">
        {value.length ? `${value.length} selected` : "None selected yet"}
      </small>
      <div className="ac-path-groups">
        {PATH_GROUPS.map((group) => (
          <div key={group.title} className="ac-path-group">
            <h3>{group.title}</h3>
            <div className="ac-paths">
              {group.keys.map((key) => {
                const Icon = icons[key];
                const on = value.includes(key);
                return (
                  <button
                    className="ac-path"
                    type="button"
                    key={key}
                    aria-pressed={on}
                    onClick={() =>
                      onChange(
                        on ? value.filter((p) => p !== key) : [...value, key],
                      )
                    }
                  >
                    <Icon size={21} aria-hidden="true" />
                    <span>
                      <strong>{pathways[key][0]}</strong>
                      <small>{pathways[key][1]}</small>
                    </span>
                    {on && <Check size={17} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

function Domains({
  value,
  change,
}: {
  value: string;
  change: (v: string) => void;
}) {
  const [query, set] = useState("");
  const selected = splitTags(value);
  const matches = domains.filter(
    (d) =>
      d.toLowerCase().includes(query.trim().toLowerCase()) &&
      !selected.includes(d),
  );
  function add(v: string) {
    const next = [...new Set([...selected, ...splitTags(v)])].join(", ");
    if (next.length <= 500) {
      change(next);
      set("");
    }
  }
  return (
    <div className="ac-full">
      <label className="field" htmlFor="intake-field-domains">
        Fields of expertise
        <input
          id="intake-field-domains"
          type="search"
          maxLength={100}
          placeholder="Search or type your own field"
          value={query}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(query);
            }
          }}
        />
      </label>
      <div className="ac-row">
        {selected.map((d) => (
          <button
            key={d}
            type="button"
            className="ac-chip selected"
            aria-label={`Remove ${d}`}
            onClick={() => change(selected.filter((x) => x !== d).join(", "))}
          >
            {d} ×
          </button>
        ))}
      </div>
      <div className="ac-row ac-scroll">
        {query.trim() && (
          <button className="ac-chip" type="button" onClick={() => add(query)}>
            + Add “{query.trim()}”
          </button>
        )}
        {matches.map((d) => (
          <button
            key={d}
            className="ac-chip"
            type="button"
            onClick={() => add(d)}
          >
            {d}
          </button>
        ))}
      </div>
    </div>
  );
}

const hints: Record<string, string> = {
  skills: "Transcription, editing, QA",
  languages: "Tagalog, English",
  proficiency: "Tagalog – native, English – fluent",
  specialty: "Add one or more specialties",
  credentials: "Name and issuer only, no ID numbers",
  equipment: "Phone model, computer, microphone",
  schedule: "Weekdays, 6–9 pm",
  timezone: "Asia/Manila",
  years: "Enter 0 if new",
  modalities: "Speech, video, text, image, LiDAR",
  tasks: "Review model answers, create prompts",
  techniques: "Segmentation, polygons, bounding boxes",
  range: "Conversational, alto, character voices",
  pairs: "English → Filipino",
};

const fieldWhy: Record<string, string> = {
  equipment:
    "Why we ask: some audio, voice, or capture projects require specific hardware.",
  timezone:
    "Why we ask: helps match you with shifts and review windows that fit your day.",
  dialect:
    "Why we ask: regional accents and dialects are matched separately from general language fluency.",
  studio:
    "Why we ask: helps confirm whether your space meets noise requirements for voice projects.",
  credentials:
    "Why we ask: share names and issuers only — never enter government ID or license numbers.",
  hours: "Why we ask: helps recruitment avoid inviting you to projects above your capacity.",
  sample:
    "Why we ask: optional or required HTTPS link to work you are allowed to share publicly.",
  document:
    "Why we ask: supporting proof requested for this specific project only.",
};

export function Fields({
  keys,
  values,
  change,
  spec,
  errors = {},
}: {
  keys: string[];
  values: Details["values"];
  change: (k: string, v: string) => void;
  spec?: FormSpec;
  errors?: Record<string, string>;
}) {
  return (
    <div className="ac-grid">
      {keys.map((k) => {
        const val = values[k] || "";
        const fieldId = `intake-field-${k}`;
        const required = Boolean(spec && requiredFields(spec).includes(k));
        const fieldError = errors[k];

        if (k === "domains") {
          return <Domains key={k} value={val} change={(v) => change(k, v)} />;
        }

        if (k === "skills" || k === "languages") {
          return (
            <div key={k} className="ac-full">
              <TagInput
                id={fieldId}
                label={labels[k]}
                value={splitTags(val)}
                onChange={(next) => change(k, next.join(", "))}
                placeholder={hints[k]}
                helpText="Press Enter or comma to add. You can also paste a comma-separated list."
                required={required}
                error={fieldError}
              />
            </div>
          );
        }

        if (k === "timezone") {
          return (
            <div key={k} className="ac-full">
              <TimeZonePicker
                id={fieldId}
                label={labels[k]}
                value={val}
                onChange={(next) => change(k, next)}
                helpText={fieldWhy.timezone}
                required={required}
                error={fieldError}
              />
            </div>
          );
        }

        const number = ["hours", "years"].includes(k);
        const why = fieldWhy[k];
        return (
          <div className="field" key={k}>
            <label htmlFor={fieldId}>
              {k === "document" && spec?.documentLabel
                ? spec.documentLabel
                : labels[k]}
              {required ? " *" : ""}
            </label>
            <input
              id={fieldId}
              type={links.includes(k) ? "url" : number ? "number" : "text"}
              min={k === "years" ? (spec?.minYears ?? 0) : 0}
              max={k === "hours" ? 80 : 100}
              required={required}
              maxLength={500}
              value={val}
              placeholder={links.includes(k) ? "https://…" : hints[k]}
              aria-invalid={Boolean(fieldError)}
              aria-describedby={fieldError || why ? `${fieldId}-help` : undefined}
              onChange={(e) => change(k, e.target.value)}
            />
            {fieldError || why ? (
              <p
                id={`${fieldId}-help`}
                className={fieldError ? "field-error" : "field-help"}
              >
                {fieldError || why}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function DetailsList({ details }: { details: Details }) {
  return (
    <dl className="ac-answers">
      <dt>Interests</dt>
      <dd>{details.paths.map((p) => pathways[p][0]).join(", ")}</dd>
      {Object.entries(details.values).map(
        ([k, v]) =>
          v && (
            <div key={k}>
              <dt>{labels[k]}</dt>
              <dd>
                {links.includes(k) && isLink(v) ? (
                  <a
                    href={v}
                    className="text-link"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {v}
                  </a>
                ) : (
                  v
                )}
              </dd>
            </div>
          ),
      )}
    </dl>
  );
}

export function Answers({ snapshot: s }: { snapshot: Snapshot }) {
  return (
    <>
      <DetailsList details={s.details} />
      <dl className="ac-answers">
        {s.form.questions.map((q, i) => (
          <div key={i}>
            <dt>{q.label}</dt>
            <dd>{s.answers[i] || "Skipped"}</dd>
          </div>
        ))}
        <dt>Requirements confirmed</dt>
        <dd>{s.confirmed ? "Yes" : "No"}</dd>
      </dl>
    </>
  );
}
