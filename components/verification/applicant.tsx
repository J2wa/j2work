"use client";
import { useState } from "react";
import type { Dashboard } from "@/lib/verification/server";
import {
  type Case,
  type Form,
  type Evidence,
  emptySchool,
  eduTypes,
  idTypes,
  residenceTypes,
  slots,
  requested,
  checks,
} from "@/lib/verification/model";
import { date, Options } from "../linguists/shared";
import { Proof, Tags, request, usePanel, s } from "./shared";
import { requiredVariety, matchesProject } from "@/lib/verification/projects";
import { Recorder } from "./audio";

const labels = {
  first: "Is this one of your first languages?",
  home: "Languages used at home",
  current: "Current country or region",
  birth: "Country of birth (optional)",
  early: "Region at ages 0–6",
  child: "Region at ages 7–12",
  teen: "Region at ages 13–18 (optional)",
  school: "Main language of instruction",
  other: "Other languages",
  years: "Years of experience",
  statement: "Personal statement (optional)",
};
const schools = {
  institution: "Institution",
  country: "Country",
  years: "Years attended",
  language: "Language of instruction",
  qualification: "Qualification (optional)",
};
function Editor({ c, close }: { c: Case; close: () => void }) {
  const [f, change] = useState<Form>(c.form!),
    [files, set] = useState(c.files),
    [part, go] = useState("Background"),
    [sharing, share] = useState(false);
  const { run, notice, busy } = usePanel();
  const t = c.spec;
  const available = (slot: string) => files.find((item) => item.slot === slot);
  const steps = [
    "Background",
    ...(t.Education === "Off" ? [] : ["Education"]),
    "Recording",
    ...(t.Identity === "Off" && t.Residence === "Off" ? [] : ["Documents"]),
    "Submit",
  ];
  const idx = steps.indexOf(part);
  const patch = (changes: Partial<Form>) => change({ ...f, ...changes });
  const save = async (submit = false) =>
    request({
      action: "save",
      id: c.id,
      form: f,
      submit,
      sharing: submit && sharing,
    });
  function move(step: string) {
    void run(async () => {
      await save();
      go(step);
      window.scrollTo(0, 0);
    });
  }
  async function upload(slot: string, file: Blob) {
    await save();
    const item = await request<Evidence>(
      {},
      "/file?case=" + c.id + "&slot=" + slot,
      file,
    );
    set((list) => [...list.filter((x) => x.slot !== slot), item]);
  }
  function document(slot: string, label: string) {
    const item = available(slot);
    return (
      <div className={s.stack}>
        <label>
          {label}
          <input
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file)
                void run(async () => {
                  if (file.size > 4000000)
                    throw Error("Choose a file under 4 MB.");
                  await upload(slot, file);
                }, "Private document saved.");
            }}
          />
        </label>
        {item && <Proof id={c.id} item={item} />}
      </div>
    );
  }
  const sections = requested(t, f);
  return (
    <section className={s.stack}>
      {notice}
      <fieldset disabled={busy} className={s.stack}>
        <div className={s.line}>
          <div>
            <h2>
              {t.variety || t.language} · {t.title}
            </h2>
            <small>
              Step {idx + 1} of {steps.length} · Draft until {date(c.expires)}
            </small>
          </div>
          <button
            onClick={() =>
              run(async () => {
                await save();
                close();
              })
            }
          >
            Save and exit
          </button>
        </div>
        <nav className={s.row}>
          {steps.map((k) => (
            <button key={k} aria-pressed={part === k} onClick={() => move(k)}>
              {k}
            </button>
          ))}
        </nav>
        {part === "Background" && (
          <section className={s.box}>
            <h2>Your language background</h2>
            <p>
              Describe your own experience. Use broad regions only. For
              childhood questions you can provide an alternative explanation.
              Leave out street addresses and ID numbers.
            </p>
            <div className={s.grid}>
              {(Object.keys(labels) as (keyof typeof labels)[])
                .filter(
                  (k) =>
                    t.history ||
                    !["early", "child", "teen", "birth"].includes(k),
                )
                .map((k) => (
                  <label key={k}>
                    {labels[k]}
                    {k === "first" ? (
                      <select
                        value={f.first}
                        onChange={(e) => patch({ first: e.target.value })}
                      >
                        <option value="">Select</option>
                        <Options values={["Yes", "No", "Prefer not to say"]} />
                      </select>
                    ) : k === "statement" ? (
                      <textarea
                        maxLength={700}
                        value={f[k]}
                        onChange={(e) => patch({ [k]: e.target.value })}
                      />
                    ) : (
                      <input
                        maxLength={120}
                        value={f[k]}
                        onChange={(e) => patch({ [k]: e.target.value })}
                      />
                    )}
                  </label>
                ))}
            </div>
          </section>
        )}
        {part === "Education" && (
          <section className={s.box}>
            <h2>Education · {t.Education}</h2>
            <p>
              Include primary school onward if requested by the project.
              Supporting documents are optional. Cover unrelated personal
              information first.
            </p>
            {f.education.map((rec, i) => {
              function update(k: string, val: string) {
                patch({
                  education: f.education.map((r, j) =>
                    j === i ? { ...r, [k]: val } : r,
                  ),
                });
              }
              return (
                <div className={s.inset} key={i}>
                  <label>
                    Level
                    <select
                      value={rec.level}
                      onChange={(e) => update("level", e.target.value)}
                    >
                      <Options values={eduTypes} />
                    </select>
                  </label>
                  <div className={s.grid}>
                    {(Object.keys(schools) as (keyof typeof schools)[]).map(
                      (k) => (
                        <label key={k}>
                          {schools[k]}
                          <input
                            maxLength={120}
                            value={rec[k]}
                            onChange={(e) => update(k, e.target.value)}
                          />
                        </label>
                      ),
                    )}
                  </div>
                  {document(
                    "school" + i,
                    "Supporting file · JPG, PNG or PDF under 4 MB",
                  )}
                  {i === f.education.length - 1 && (
                    <button
                      onClick={() =>
                        patch({ education: f.education.slice(0, -1) })
                      }
                    >
                      Remove last record
                    </button>
                  )}
                </div>
              );
            })}
            <button
              disabled={f.education.length >= 16}
              onClick={() =>
                patch({ education: [...f.education, { ...emptySchool }] })
              }
            >
              + Add education
            </button>
          </section>
        )}
        {part === "Documents" && (
          <section className={s.box}>
            <h2>Private document review</h2>
            <p>
              Only designated reviewers can view your documents. Show the name,
              issuer, validity and relevant region. Cover document numbers,
              financial details, signatures and unnecessary address details.
              Upload JPG, PNG or PDF under 4 MB.
            </p>
            {(["Identity", "Residence"] as const)
              .filter((k) => t[k] !== "Off")
              .map((k) => {
                const p = f[k],
                  update = (data: Partial<typeof p>) =>
                    patch({ [k]: { ...p, ...data } });
                return (
                  <div className={s.inset} key={k}>
                    <h3>
                      {k === "Residence"
                        ? "Proof of residence"
                        : "Identity document"}{" "}
                      · {t[k]}
                    </h3>
                    <label>
                      Document type
                      <select
                        value={p.kind}
                        onChange={(e) => update({ kind: e.target.value })}
                      >
                        <option value="">
                          {t[k] === "Required"
                            ? "Select a document"
                            : "Skip optional proof"}
                        </option>
                        <Options
                          values={k === "Identity" ? idTypes : residenceTypes}
                        />
                      </select>
                    </label>
                    {p.kind && (
                      <>
                        <div className={s.grid}>
                          <label>
                            Issuing country
                            <input
                              maxLength={120}
                              value={p.country}
                              onChange={(e) =>
                                update({ country: e.target.value })
                              }
                            />
                          </label>
                          <label>
                            Expiry date, if any
                            <input
                              type="date"
                              value={p.expiry}
                              onChange={(e) =>
                                update({ expiry: e.target.value })
                              }
                            />
                          </label>
                        </div>
                        {document(k, "Front or complete document")}
                        <label>
                          <input
                            type="checkbox"
                            checked={p.back}
                            onChange={(e) => update({ back: e.target.checked })}
                          />
                          The back contains required information
                        </label>
                        {p.back && document(k + "Back", "Back of document")}
                      </>
                    )}
                  </div>
                );
              })}
          </section>
        )}
        {part === "Recording" && (
          <section className={s.box}>
            <h2>Voice sample</h2>
            <p>Only submit recordings you are comfortable sharing with reviewers. Client access requires separate permission. <a href="/privacy" target="_blank" rel="noopener">File retention and withdrawal</a></p>
            <p>
              Use a quiet space. Your microphone test stays on this device.
              Select “Use this recording” for each sample you want to save.
            </p>
            <details>
              <summary>Microphone check</summary>
              <Recorder limit={10} min={1} test />
            </details>
            {t.recording === "Either" && (
              <label>
                Recording mode
                <select
                  value={f.mode}
                  onChange={(e) =>
                    patch({ mode: e.target.value as Form["mode"] })
                  }
                >
                  <Options values={["Separate", "Continuous"]} />
                </select>
              </label>
            )}
            {t.intro && (
              <p>
                Introduce yourself in {t.language} for 45–
                {Math.min(90, t.seconds)} seconds. Use a first name or
                reference. Explain which languages you grew up using and use
                today.
                {t.history
                  ? " Describe the regions you lived in at ages 0–6 and 7–12 or explain your circumstances."
                  : ""}{" "}
                Leave out exact addresses and document information.
              </p>
            )}
            {f.mode === "Continuous" && (
              <>
                <p>
                  Record every part in order in one take, up to 120 seconds.
                </p>
                <ol style={{ listStyle: "decimal", paddingLeft: 22 }}>
                  {t.prompts.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ol>
              </>
            )}
            {slots(t, f).map((slot) => {
              const item = available(slot);
              return (
                <div className={s.inset} key={slot}>
                  <h3>
                    {slot === "combined"
                      ? "Continuous recording"
                      : slot === "intro"
                        ? "Self-introduction"
                        : Number(slot.slice(8)) +
                          1 +
                          ". " +
                          t.prompts[Number(slot.slice(8))]}
                  </h3>
                  {item && <Proof item={item} id={c.id} />}
                  <Recorder
                    min={slot === "intro" ? 45 : 0.5}
                    limit={
                      slot === "intro"
                        ? Math.min(90, t.seconds)
                        : slot === "combined"
                          ? 120
                          : 30
                    }
                    save={(blob) =>
                      run(() => upload(slot, blob), "Recording saved.")
                    }
                  />
                </div>
              );
            })}
            {f.mode === "Continuous" && available("combined") && (
              <>
                <h3>Mark the end of each part</h3>
                <p>
                  Play back the recording and enter elapsed seconds so we can
                  separate your sentences. The last sentence ends with the
                  recording.
                </p>
                <div className={s.grid}>
                  {Array.from(
                    { length: t.count - 1 + Number(t.intro) },
                    (_, i) => (
                      <label key={i}>
                        {t.intro && !i
                          ? "Introduction"
                          : "Sentence " + (i + 1 - Number(t.intro))}{" "}
                        ends at
                        <input
                          type="number"
                          min={0.5}
                          step={0.1}
                          value={f.cuts[i] || ""}
                          onChange={(e) => {
                            const cuts = f.cuts.slice();
                            cuts[i] = Number(e.target.value);
                            patch({ cuts });
                          }}
                        />
                      </label>
                    ),
                  )}
                </div>
              </>
            )}
          </section>
        )}
        {part === "Submit" && (
          <section className={s.box}>
            <h2>Review and submit</h2>
            <p>
              {f.current || "Current region missing"} ·{" "}
              {f.home || "Home languages missing"} · {f.education.length}{" "}
              education records
            </p>
            <p>
              {slots(t, f).filter(available).length} of {slots(t, f).length}{" "}
              recordings saved · {f.mode}
            </p>
            {sections
              .filter((k) => k === "Identity" || k === "Residence")
              .map((k) => (
                <p key={k}>
                  {k} ·{" "}
                  {available(k)
                    ? f[k].kind || "Choose document type"
                    : "File required"}
                </p>
              ))}
            <p>
              Submitting sends this evidence for internal review. Identity and
              residency documents are excluded from client packages. You can
              withdraw in your dashboard.
            </p>
            {t.client && (
              <label>
                <input
                  type="checkbox"
                  checked={sharing}
                  onChange={(e) => share(e.target.checked)}
                />
                I authorize ACES to share my name,{" "}
                {c.hasResume ? "current résumé, " : ""}education summary,
                recordings, verification outcomes and score with {t.client} for
                this assessment. This is optional. Anything I say in my audio
                will be included. I can revoke future access, but copies already
                downloaded cannot be recalled.
              </label>
            )}
            <button
              className={s.primary}
              onClick={() =>
                run(async () => {
                  await save(true);
                  close();
                })
              }
            >
              Submit for review
            </button>
          </section>
        )}
        <div className={s.row}>
          {idx > 0 && (
            <button onClick={() => move(steps[idx - 1])}>Back</button>
          )}
          {idx < steps.length - 1 && (
            <button className={s.primary} onClick={() => move(steps[idx + 1])}>
              Save and continue
            </button>
          )}
        </div>
      </fieldset>
    </section>
  );
}
export function Applicant({
  data,
  project,
}: {
  data: Dashboard;
  project?: string;
}) {
  const pending = project && data.cases.some((c) => c.state === "Submitted");
  const approved = project && data.cases.some((c) => c.state === "Approved");
  const draft = project && data.cases.some((c) => c.state === "Draft");
  const [selected, choose] = useState(data.templates[0]?.id || ""),
    [editing, edit] = useState<Case | null>(null),
    [accept, consent] = useState(false);
  const { busy, notice, run } = usePanel();
  const t = data.templates.find((x) => x.id === selected);
  async function open(id: string) {
    edit(await request<Case>({ action: "open", id }));
    window.scrollTo(0, 0);
  }
  const [history, view] = useState<{
    id: string;
    events: Case["events"];
  } | null>(null);
  return (
    <div className={s.root}>
      <div className={s.head}>
        <span className="eyebrow">Applicant portal</span>
        <h1>Verification center</h1>
      </div>
      {editing ? (
        <Editor
          key={editing.id}
          c={editing}
          close={() => {
            edit(null);
            consent(false);
          }}
        />
      ) : (
        <fieldset disabled={busy} className={s.stack}>
          {notice}
          <section className={s.inset}>
            <h3>Your checklist</h3>
            <p>
              Email · {data.emailVerified ? "Verified" : "Unverified"} &nbsp; /
              &nbsp; Résumé · {data.resume ? "On file" : "Not uploaded"}
            </p>
            {project ? (
              <>
                <strong>{requiredVariety(project)} Audio Evaluator</strong>
                <p>
                  {approved
                    ? "Verification approved. Return to the role to apply."
                    : pending
                      ? "Your submission is under review. Applications open for you once ACES approves this assessment."
                      : draft
                        ? "Resume your draft below and submit it for review before applying."
                        : t
                          ? "Submit this assessment for review. You can apply after ACES approves it. Identity and residence documents are optional."
                          : "This assessment is currently unavailable. Contact careers@acesintelligence.xyz for help."}
                </p>
                <a href={`/careers/jobs/${project}#apply-panel`}>
                  Return to role →
                </a>
                <a href="/careers/verification">All verifications</a>
              </>
            ) : (
              <>
                <p>
                  Approval is required before applying for the six regional
                  English Audio Evaluator roles. Verification is optional for
                  other jobs. Existing applications stay unchanged.
                </p>
                <a href="/careers/languages">
                  View language skills and role certifications →
                </a>
              </>
            )}
          </section>
          {data.cases.map((c) => (
            <section className={s.box} key={c.id}>
              <h2>
                {c.spec.variety || c.spec.language} · {c.spec.title}
              </h2>
              <Tags c={c} />
              <small>
                Attempt {c.attempt} · {date(c.created)} · Evidence expires{" "}
                {date(c.expires)}
              </small>
              <p>
                Language profile · {c.hasProfile ? "On file" : "Not added"} ·
                Background ·{" "}
                {c.state === "Withdrawn"
                  ? "Withdrawn"
                  : c.submitted
                    ? "Submitted"
                    : "Pending"}
              </p>
              {checks
                .filter((k) => k === "Speech" || c.spec[k] !== "Off")
                .map((k) => (
                  <div className={s.line} key={k}>
                    <strong>
                      {k === "Speech"
                        ? c.spec.intro
                          ? "Introduction and sentence reading"
                          : "Sentence reading"
                        : k}
                    </strong>
                    <span>
                      {c.decisions[k]?.outcome ||
                        (c.state === "Approved" || c.state === "Retake"
                          ? "Not reviewed"
                          : k === "Speech"
                            ? "Pending"
                            : c.spec[k])}
                    </span>
                    {c.decisions[k] && (
                      <p>
                        {c.decisions[k]?.score != null
                          ? c.decisions[k]?.score + "% · "
                          : ""}
                        {c.decisions[k]?.notes}
                      </p>
                    )}
                  </div>
                ))}
              <div className={s.row}>
                {c.state === "Retake" &&
                  data.templates.some((x) => x.id === c.template) &&
                  !data.cases.some(
                    (x) => x.template === c.template && x.attempt > c.attempt,
                  ) && (
                    <button
                      onClick={() => {
                        choose(c.template);
                        consent(false);
                        document
                          .getElementById("start-assessment")
                          ?.scrollIntoView({ block: "center" });
                      }}
                    >
                      Review retake requirements
                    </button>
                  )}
                {c.state === "Draft" && (
                  <button
                    className={s.primary}
                    onClick={() => run(() => open(c.id))}
                  >
                    Resume draft
                  </button>
                )}
                {c.state === "Approved" &&
                  matchesProject(c.spec, c.spec.job) && (
                    <a
                      className={s.primary}
                      href={`/careers/jobs/${c.spec.job}#apply-panel`}
                    >
                      View role and apply →
                    </a>
                  )}
                {c.sharing && (
                  <button
                    onClick={() =>
                      run(async () => {
                        await request({ action: "revoke", id: c.id });
                      }, "Client access revoked.")
                    }
                  >
                    Revoke sharing
                  </button>
                )}
                {c.state !== "Withdrawn" && (
                  <button
                    onClick={() => {
                      if (
                        confirm(
                          "Withdraw this assessment? This removes its badges, disables access and schedules deletion.",
                        )
                      )
                        void run(async () => {
                          await request({ action: "withdraw", id: c.id });
                        });
                    }}
                  >
                    Withdraw
                  </button>
                )}
                <button
                  onClick={() =>
                    run(async () => {
                      const result = await request<{ events: Case["events"] }>({
                        action: "audit",
                        id: c.id,
                      });
                      view({ ...result, id: c.id });
                    })
                  }
                >
                  Access history
                </button>
              </div>
              {history?.id === c.id &&
                history.events?.map((e, i) => (
                  <small key={i}>
                    {date(e.created)} · {e.actor} · {e.action}
                  </small>
                ))}
            </section>
          ))}
          {t && !approved && !pending && !draft && (
            <section className={s.box}>
              <h2 id="start-assessment">Start an assessment</h2>
              <p>Allow about {t.spec.count>6?"15–20":"10–15"} minutes with your materials ready. Need an accommodation? <a href="mailto:careers@acesintelligence.xyz">Contact recruitment</a>.</p>
              <label>
                Assessment
                <select
                  value={selected}
                  onChange={(e) => {
                    choose(e.target.value);
                    consent(false);
                  }}
                >
                  {data.templates.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.spec.variety || x.spec.language} · {x.spec.title}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                {t.spec.intro ? "Introduction and " : ""}
                {t.spec.count} sentences · {t.spec.attempts} attempts ·{" "}
                {t.spec.recording} recording
              </p>
              <div className={s.row}>
                {(["Education", "Identity", "Residence"] as const).map((k) => (
                  <span className={s.tag} key={k}>
                    {k} · {t.spec[k]}
                  </span>
                ))}
              </div>
              <p>
                Drafts expire in 14 days. Pending evidence expires after 60
                days. Completed files and background details expire 30 days
                after a decision. No AI training or resale.{" "}
                <a href="/privacy" target="_blank">
                  Privacy notice
                </a>
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={accept}
                  onChange={(e) => consent(e.target.checked)}
                />
                I consent to ACES storing and reviewing my recordings,
                background and any documents I choose to submit under these
                terms.
              </label>
              <button
                className={s.primary}
                disabled={!accept}
                onClick={() =>
                  run(async () => {
                    const start = await request<{ id: string }>({
                      action: "start",
                      template: t.id,
                      consent: true,
                    });
                    await open(start.id);
                  })
                }
              >
                Start assessment
              </button>
            </section>
          )}
        </fieldset>
      )}
    </div>
  );
}
