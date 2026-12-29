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
  pathKeys,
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
      <p>Choose as many as you like. You can change your choices later.</p>
      <small aria-live="polite">
        {value.length ? value.length + " selected" : ""}
      </small>
      <div className="ac-paths">
        {pathKeys.map((key) => {
          const Icon = icons[key],
            on = value.includes(key);
          return (
            <button
              className="ac-path"
              type="button"
              key={key}
              aria-pressed={on}
              onClick={() =>
                onChange(on ? value.filter((p) => p !== key) : [...value, key])
              }
            >
              <Icon size={21} />
              <span>
                <strong>{pathways[key][0]}</strong>
                <small>{pathways[key][1]}</small>
              </span>
              {on && <Check size={17} />}
            </button>
          );
        })}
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
      <label className="field">
        Fields of expertise
        <input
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
export function Fields({
  keys,
  values,
  change,
  spec,
}: {
  keys: string[];
  values: Details["values"];
  change: (k: string, v: string) => void;
  spec?: FormSpec;
}) {
  return (
    <div className="ac-grid">
      {keys.map((k) => {
        const val = values[k] || "";
        if (k === "domains")
          return <Domains key={k} value={val} change={(v) => change(k, v)} />;
        const required = spec && requiredFields(spec).includes(k);
        const number = ["hours", "years"].includes(k);
        return (
          <label className="field" key={k}>
            {k === "document" && spec?.documentLabel
              ? spec.documentLabel
              : labels[k]}
            {required ? " *" : ""}
            <input
              type={links.includes(k) ? "url" : number ? "number" : "text"}
              min={k === "years" ? (spec?.minYears ?? 0) : 0}
              max={k === "hours" ? 80 : 100}
              required={required}
              maxLength={["skills", "languages"].includes(k) ? 2500 : 500}
              value={val}
              placeholder={links.includes(k) ? "https://…" : hints[k]}
              onChange={(e) => change(k, e.target.value)}
            />
          </label>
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
