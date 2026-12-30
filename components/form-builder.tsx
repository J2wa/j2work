"use client";
import { useState } from "react";
import { toast } from "sonner";
import {
  pathways,
  pathKeys,
  defaultForm,
  examNames,
  formSchema,
  fieldsFor,
  labels,
  type FormSpec,
} from "@/lib/intake";
import { hasCustomIntakeForm } from "@/lib/admin-helpers";
export type Template = { name: string; form: FormSpec };
const examples: Template[] = [
  {
    name: "Speech QA",
    form: {
      ...defaultForm("qa"),
      language: "Native or fluent speaker",
      equipment: "Headphones",
      questions: [
        {
          label: "Which languages and accents can you review?",
          required: true,
        },
      ],
    },
  },
  {
    name: "Music annotation",
    form: {
      ...defaultForm("creative"),
      expertise: "Music theory",
      questions: [
        {
          label: "Which instruments or genres do you work with?",
          required: true,
        },
      ],
    },
  },
  {
    name: "Medical evaluation",
    form: {
      ...defaultForm("expert"),
      expertise: "Clinical practice",
      credentials: "required",
      resume: "required",
    },
  },
  {
    name: "Voice recording",
    form: {
      ...defaultForm("voice"),
      sample: "required",
      equipment: "Microphone",
    },
  },
  {
    name: "Image collection",
    form: {
      ...defaultForm("collection"),
      equipment: "Smartphone or camera",
      questions: [{ label: "Where can you capture images?", required: true }],
    },
  },
];
export function FormBuilder({
  value: s,
  change,
  initial,
}: {
  value?: FormSpec | null;
  change: (s: FormSpec | null) => void;
  initial: Template[];
}) {
  const [templates, set] = useState([...examples, ...initial]);
  const [name, rename] = useState("");
  const [saving, wait] = useState(false);
  const [pendingReset, setPendingReset] = useState<{
    label: string;
    nextForm: FormSpec | null;
  } | null>(null);
  function patch(d: Partial<FormSpec>) {
    if (s) change({ ...s, ...d });
  }
  function requestFormChange(label: string, nextForm: FormSpec | null) {
    if (hasCustomIntakeForm(s)) {
      setPendingReset({ label, nextForm });
      return;
    }
    setPendingReset(null);
    change(nextForm);
  }
  async function save() {
    if (!s || !name.trim() || !formSchema.safeParse(s).success)
      return toast.error("Name the template and check all fields.");
    wait(true);
    try {
      const res = await fetch("/api/admin/network", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "template", name, form: s }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      set([...templates, { name, form: s }]);
      rename("");
      toast.success("Template saved for recruitment.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save template.");
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset className="ac-intake ac-box">
      <legend>Application form</legend>
      <div className="ac-grid">
        <label className="field">
          Opportunity pathway
          <select
            value={s?.path || ""}
            onChange={(e) => {
              const value = e.target.value;
              if (pathKeys.includes(value as FormSpec["path"])) {
                const pathway = value as FormSpec["path"];
                requestFormChange(pathways[pathway][0], defaultForm(pathway));
              } else {
                requestFormChange("Standard · résumé required", null);
              }
            }}
          >
            <option value="">Standard · résumé required</option>
            {pathKeys.map((p) => (
              <option key={p} value={p}>
                {pathways[p][0]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Load a template
          <select
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              const tpl = templates[Number(e.target.value)];
              if (tpl) requestFormChange(`template "${tpl.name}"`, tpl.form);
            }}
          >
            <option value="">Choose a preset or saved form</option>
            {templates.map((t, i) => (
              <option key={i} value={i}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {pendingReset && (
        <div className="warning-banner form-reset-warning" role="alert">
          <p>
            <strong>Replace customized requirements?</strong> Switching to{" "}
            {pendingReset.label} will reset your current requirements and
            screening questions. Earlier submissions remain intact.
          </p>
          <div className="flex flex-wrap gap-2 mt-2">
            <button
              type="button"
              className="button small"
              onClick={() => {
                change(pendingReset.nextForm);
                setPendingReset(null);
              }}
            >
              Replace form requirements
            </button>
            <button
              type="button"
              className="button small secondary"
              onClick={() => setPendingReset(null)}
            >
              Keep current requirements
            </button>
          </div>
        </div>
      )}
      <small>
        Changing pathways or loading a template resets form requirements. It
        leaves the listing and earlier submissions intact.
      </small>
      {s && (
        <>
          <div className="ac-grid">
            {(["resume", "sample", "credentials", "document"] as const).map(
              (k, i) => (
                <label key={k} className="field">
                  {["Résumé", "Sample link", "Credentials", "Document link"][i]}
                  <select
                    value={s[k]}
                    onChange={(e) => patch({ [k]: e.target.value })}
                  >
                    {["none", "optional", "recommended", "required"].map(
                      (x) => (
                        <option value={x} key={x}>
                          {x === "none" ? "Do not collect" : x}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              ),
            )}
            {(
              [
                "expertise",
                "language",
                "equipment",
                "eligibility",
                "documentLabel",
              ] as const
            ).map((k, i) =>
              k === "documentLabel" && s.document === "none" ? null : (
                <label key={k} className="field">
                  {
                    [
                      "Required expertise",
                      "Required languages",
                      "Required equipment",
                      "Eligibility criteria",
                      "Document requested",
                    ][i]
                  }
                  <input
                    maxLength={500}
                    value={s[k]}
                    onChange={(e) => patch({ [k]: e.target.value })}
                  />
                </label>
              ),
            )}
            {(["minYears", "headcount"] as const).map((k, i) => (
              <label className="field" key={k}>
                {i ? "Target headcount" : "Minimum years"}
                <input
                  type="number"
                  min={0}
                  max={i ? 1000000 : 100}
                  placeholder="No limit"
                  value={s[k] || ""}
                  onChange={(e) => patch({ [k]: Number(e.target.value) })}
                />
              </label>
            ))}
            <label className="field">
              Deadline · Manila time
              <input
                type="date"
                value={s.deadline}
                onChange={(e) => patch({ deadline: e.target.value })}
              />
            </label>
            <label className="field">
              Required calibration
              <select
                value={s.assessment}
                onChange={(e) =>
                  patch({
                    assessment: e.target.value as FormSpec["assessment"],
                  })
                }
              >
                <option value="">No assessment</option>
                {Object.entries(examNames).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <h3>Screening questions</h3>
          {s.questions.map((q, i) => (
            <div key={i} className="ac-row">
              <label className="field grow">
                Question {i + 1}
                <input
                  value={q.label}
                  maxLength={240}
                  required
                  onChange={(e) =>
                    patch({
                      questions: s.questions.map((a, j) =>
                        i === j ? { ...a, label: e.target.value } : a,
                      ),
                    })
                  }
                />
              </label>
              <label className="ac-check">
                <input
                  type="checkbox"
                  checked={q.required}
                  onChange={(e) =>
                    patch({
                      questions: s.questions.map((a, j) =>
                        i === j ? { ...a, required: e.target.checked } : a,
                      ),
                    })
                  }
                />
                Required
              </label>
              <button
                type="button"
                className="text-link"
                onClick={() =>
                  patch({ questions: s.questions.filter((_, j) => i !== j) })
                }
              >
                Remove
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={s.questions.length >= 12}
            className="button secondary small"
            onClick={() =>
              patch({
                questions: [...s.questions, { label: "", required: false }],
              })
            }
          >
            + Add question
          </button>
          <details>
            <summary>Preview applicant fields</summary>
            <p>
              {fieldsFor([s.path], s)
                .map((k) => labels[k])
                .join(" · ")}
            </p>
            <small>
              Recruiters review free-text criteria. The form enforces required
              answers, experience, résumé rules, assessment and deadline.
              Headcount is a recruitment target.
            </small>
          </details>
          <div className="ac-row">
            <label className="field grow">
              Reusable template name
              <input
                maxLength={80}
                value={name}
                onChange={(e) => rename(e.target.value)}
              />
            </label>
            <button
              className="button small secondary"
              disabled={saving}
              type="button"
              onClick={save}
            >
              Save as template
            </button>
          </div>
        </>
      )}
    </fieldset>
  );
}
