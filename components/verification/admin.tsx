"use client";
import { useState } from "react";
import type { Dashboard } from "@/lib/verification/server";
import {
  type Spec,
  type Template,
  type Case,
  type Section,
  criteria,
  weights,
  banks,
  presets,
  modes,
  slots,
  checks,
  rating,
  resultLabel,
} from "@/lib/verification/model";
import { Options, date } from "../linguists/shared";
import { s, Proof, request, Tags, usePanel, Downloads } from "./shared";
function Templates({ data }: { data: Dashboard }) {
  const [editing, edit] = useState<Template | null>(null),
    [t, set] = useState<Spec>(presets[0]);
  const { busy, notice, run } = usePanel();
  const canPublish = (spec: Spec) =>
    !spec.job || data.jobs.some((j) => j.id === spec.job && j.active);
  function change(p: Partial<Spec>) {
    set({ ...t, ...p });
  }
  function select(item: Template | null, spec: Spec) {
    edit(item);
    set(spec);
    window.scrollTo(0, 0);
  }
  return (
    <fieldset disabled={busy} className={s.stack}>
      {notice}
      <form
        className={s.box}
        onSubmit={(e) => {
          e.preventDefault();
          const draft =
            (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") !==
            "publish";
          if (draft && editing?.enabled) return;
          void run(
            async () => {
              await request({
                action: "template",
                id: editing?.id,
                spec: t,
                draft,
              });
              select(null, presets[0]);
            },
            draft
              ? "Private draft saved. Activate the job and enable its assessment when ready."
              : "Published. Existing assessments keep their original settings.",
          );
        }}
      >
        <h2>{editing ? "Revise template" : "Create a template"}</h2>
        <label>
          Start from a preset
          <select
            value=""
            onChange={(e) => select(null, presets[Number(e.target.value)])}
          >
            <option disabled value="">
              Choose a preset
            </option>
            {presets.map((p, i) => (
              <option value={i} key={i}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
        <div className={s.grid}>
          {(["title", "language", "variety", "client"] as const).map((k, i) => (
            <label key={k}>
              {
                [
                  "Title",
                  "Language",
                  "Regional variety",
                  "Authorized client (optional)",
                ][i]
              }
              <input
                value={t[k]}
                required={i < 2}
                maxLength={120}
                onChange={(e) => change({ [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <label>
          Workzone matching job
          <select
            value={t.job}
            onChange={(e) => change({ job: e.target.value })}
          >
            <option value="">Standalone assessment</option>
            {data.jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
                {!j.active ? " (inactive)" : ""}
              </option>
            ))}
          </select>
        </label>
        <small>
          Linking a job shares approved status for selected, consenting
          applicants. It does not change who can apply. A named client enables
          separate sharing consent.
        </small>
        <div className={s.grid}>
          {(["Identity", "Residence", "Education"] as const).map((k) => (
            <label key={k}>
              {k}
              <select
                value={t[k]}
                onChange={(e) => change({ [k]: e.target.value })}
              >
                <Options values={modes} />
              </select>
            </label>
          ))}
          <label>
            Recording mode
            <select
              value={t.recording}
              onChange={(e) =>
                change({ recording: e.target.value as Spec["recording"] })
              }
            >
              <Options values={["Separate", "Continuous", "Either"]} />
            </select>
          </label>
          <label>
            Reading count
            <select
              value={t.count}
              onChange={(e) => change({ count: Number(e.target.value) })}
            >
              <Options values={["4", "6", "8", "10"]} />
            </select>
          </label>
          <label>
            Maximum attempts
            <input
              type="number"
              required
              min={1}
              max={10}
              value={t.attempts}
              onChange={(e) => change({ attempts: Number(e.target.value) })}
            />
          </label>
          <label>
            Introduction limit in seconds
            <input
              required
              type="number"
              min={45}
              max={90}
              value={t.seconds}
              onChange={(e) => change({ seconds: Number(e.target.value) })}
            />
          </label>
        </div>
        <label>
          <input
            type="checkbox"
            checked={t.history}
            onChange={(e) => change({ history: e.target.checked })}
          />
          Request childhood regions or an alternative explanation
        </label>
        <label>
          <input
            type="checkbox"
            checked={t.intro}
            onChange={(e) => change({ intro: e.target.checked })}
          />
          Require a spoken introduction
        </label>
        <label>
          <input
            type="checkbox"
            checked={t.random}
            onChange={(e) => change({ random: e.target.checked })}
          />
          Draw random sentences instead of using the first {t.count} in order
        </label>
        <div className={s.row}>
          {(["English", "Tagalog"] as const).map((k) => (
            <button
              type="button"
              key={k}
              onClick={() => change({ language: k, prompts: banks[k] })}
            >
              Load {k} bank
            </button>
          ))}
        </div>
        <label>
          Approved sentences · one per line
          <textarea
            required
            rows={9}
            value={t.prompts.join("\n")}
            onChange={(e) => change({ prompts: e.target.value.split("\n") })}
          />
        </label>
        <small>
          Use only scripts cleared for applicant access. Each published template
          is available after sign-in. Private drafts stay in this admin panel.
          Inactive jobs must be activated before their assessments can be
          published.
        </small>
        <div className={s.row}>
          {!editing?.enabled && (
            <button type="submit" value="draft">
              Save private draft
            </button>
          )}
          <button
            type="submit"
            value="publish"
            className={s.primary}
            disabled={!canPublish(t)}
          >
            {editing ? "Publish revision" : "Publish template"}
          </button>
          {editing && (
            <button type="button" onClick={() => select(null, t)}>
              Use as new template
            </button>
          )}
        </div>
      </form>
      {data.templates.map((item) => (
        <div key={item.id} className={s.box}>
          <strong>
            {item.spec.title} · {item.spec.variety || item.spec.language}
          </strong>
          <small>
            {item.spec.count} sentences ·{" "}
            {item.enabled ? "Available" : "Paused"}
          </small>
          {item.spec.job && (
            <small>
              Linked job ·{" "}
              {data.jobs.find((j) => j.id === item.spec.job)?.title ||
                "Unavailable"}
              {!canPublish(item.spec) ? " · Inactive" : ""}
            </small>
          )}
          <div className={s.row}>
            <button onClick={() => select(item, item.spec)}>Edit</button>
            <button
              disabled={!item.enabled && !canPublish(item.spec)}
              onClick={() =>
                run(async () => {
                  await request({
                    action: "toggle",
                    id: item.id,
                    enabled: !item.enabled,
                  });
                })
              }
            >
              {item.enabled ? "Pause" : "Enable"}
            </button>
          </div>
        </div>
      ))}
    </fieldset>
  );
}
function Review({ c, k, close }: { c: Case; k: Section; close: () => void }) {
  const f = c.form!,
    t = c.spec,
    audio = k === "Speech";
  const { run, busy, notice } = usePanel();
  const [scores, mark] = useState<string[]>(Array(t.intro ? 6 : 5).fill(""));
  const total = rating(scores.map(Number), t.intro);
  function display(slot: string) {
    const item = c.files.find((v) => v.slot === slot);
    return item ? <Proof item={item} id={c.id} /> : null;
  }
  return (
    <fieldset className={s.stack} disabled={busy}>
      {notice}
      <div className={s.line}>
        <h2>
          {k} · {c.name}
        </h2>
        <button onClick={close}>Return to queue</button>
      </div>
      <p>
        {t.title} · {t.language} · {t.variety} · Attempt {c.attempt}
      </p>
      {c.decisions[k] && <p>Earlier feedback · {c.decisions[k]?.notes}</p>}
      {audio && (
        <section className={s.box}>
          <h3>Language background</h3>
          <p>
            First language · {f.first} <br />
            Home · {f.home}
            <br />
            Education · {f.school || "Unspecified"}
            <br />
            Other languages · {f.other || "Unspecified"}
            <br />
            Experience · {f.years || "Unspecified"}
          </p>
          {t.history && (
            <p>
              Ages 0–6 · {f.early}
              <br />
              Ages 7–12 · {f.child}
              <br />
              Ages 13–18 · {f.teen}
            </p>
          )}
          <p>{f.statement}</p>
          <h3>Recordings and script</h3>
          {slots(t, f).map((slot) => (
            <div className={s.inset} key={slot}>
              <strong>
                {slot === "combined"
                  ? "Continuous take"
                  : slot === "intro"
                    ? "Introduction"
                    : t.prompts[Number(slot.slice(8))]}
              </strong>
              {display(slot)}
            </div>
          ))}
          {f.mode === "Continuous" &&
            t.prompts.map((line, i) => (
              <p key={i}>
                {(f.cuts[i + Number(t.intro) - 1] || 0).toFixed(1)}s · {line}
              </p>
            ))}
        </section>
      )}
      {k === "Education" &&
        f.education.map((rec, i) => (
          <section key={i} className={s.box}>
            <strong>
              {rec.level} · {rec.institution}
            </strong>
            <p>
              {rec.country} · {rec.years} · {rec.language} · {rec.qualification}
            </p>
            {display("school" + i)}
          </section>
        ))}
      {(k === "Identity" || k === "Residence") && (
        <section className={s.box}>
          <h3>
            {f[k].kind} · {f[k].country}
          </h3>
          <p>Expiry · {f[k].expiry || "Not specified"}</p>
          {k === "Residence" && <p>Declared residence · {f.current}</p>}
          {display(k)}
          {f[k].back && display(k + "Back")}
          <small>
            Compare only relevant details. Never copy ID numbers or full
            addresses into feedback.
          </small>
        </section>
      )}
      {c.state === "Submitted" && c.decisions[k]?.outcome !== "Approved" && (
        <form
          className={s.box}
          onSubmit={(e) => {
            e.preventDefault();
            const v = new FormData(e.currentTarget);
            void run(async () => {
              await request({
                action: "review",
                id: c.id,
                key: k,
                notes: v.get("notes"),
                outcome: v.get("outcome"),
                marks: audio ? scores.map(Number) : [],
                intro: v.has("intro"),
                read: v.has("read"),
                regional: v.has("regional"),
                native: v.has("native"),
              });
              close();
            });
          }}
        >
          {audio && (
            <>
              <h2>Speech scoring</h2>
              <p>
                Rate each criterion from 0 to 100. Scores of 80–89 need
                independent review. Judge comprehensibility and task
                performance. Do not infer personal history from accent.
              </p>
              <div className={s.grid}>
                {scores.map((v, i) => (
                  <label key={i}>
                    {criteria[i]} · {weights[i]} points
                    <input
                      type="number"
                      min={0}
                      max={100}
                      required
                      value={v}
                      onChange={(e) =>
                        mark(
                          scores.map((n, j) => (j === i ? e.target.value : n)),
                        )
                      }
                    />
                  </label>
                ))}
              </div>
              {scores.every((v) => v !== "") && (
                <strong>
                  {total}% · {resultLabel(total)}
                </strong>
              )}
              {t.intro && (
                <label>
                  <input name="intro" type="checkbox" />
                  Introduction meets the brief
                </label>
              )}
              <label>
                <input name="read" type="checkbox" />
                All {t.count} sentences read correctly
              </label>
              {f.first === "Yes" && (
                <label>
                  <input name="native" type="checkbox" />I reviewed the
                  first-language declaration
                </label>
              )}
              {t.variety && (
                <label>
                  <input name="regional" type="checkbox" />
                  Meets the regional speech brief
                </label>
              )}
            </>
          )}
          <label>
            Decision
            <select name="outcome" defaultValue="" required>
              <option disabled value="">
                Choose a decision
              </option>
              <option value="Approved">Approve this section</option>
              <option value="Review">Independent review</option>
              <option value="Retake">Request resubmission</option>
            </select>
          </label>
          <label>
            Feedback visible to applicant
            <textarea name="notes" required minLength={4} maxLength={500} />
          </label>
          <button className={s.primary}>Record decision</button>
        </form>
      )}
    </fieldset>
  );
}
export function Admin({ data }: { data: Dashboard }) {
  const [tab, choose] = useState("Review queue"),
    [term, search] = useState(""),
    [state, status] = useState("Submitted");
  const [review, open] = useState<{ c: Case; k: Section } | null>(null),
    [link, show] = useState(""),
    [selected, select] = useState<string[]>([]);
  const [audit, log] = useState<{ id: string; events: Case["events"] } | null>(
    null,
  );
  const { notice, run, busy } = usePanel();
  const exportsOnly = tab === "Client packages";
  const list = data.cases.filter(
    (c) =>
      (exportsOnly
        ? c.sharing && c.state === "Approved"
        : !state || c.state === state) &&
      [c.name, c.spec.client, c.spec.title, c.spec.language, c.spec.variety]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  );
  const counts = ["Submitted", "Approved", "Retake", "Expired"];
  return (
    <div className={s.root}>
      <div className={s.head}>
        <span className="eyebrow">Recruitment</span>
        <h1>Verification center</h1>
      </div>
      {review ? (
        <Review {...review} close={() => open(null)} />
      ) : (
        <fieldset className={s.stack} disabled={busy}>
          {notice}
          <nav className={s.row}>
            {[
              "Review queue",
              "Templates",
              "Client packages",
              ...(data.manager ? ["Access"] : []),
            ].map((k) => (
              <button
                key={k}
                aria-pressed={tab === k}
                onClick={() => {
                  choose(k);
                  show("");
                  select([]);
                  search("");
                }}
              >
                {k}
              </button>
            ))}
          </nav>
          {tab === "Templates" ? (
            <Templates data={data} />
          ) : tab === "Access" ? (
            <section className={s.box}>
              <h2>Document reviewers</h2>
              <p>
                Only grant access to designated administrators authorized to
                inspect redacted ID and residency evidence. Super admins and the
                Careers admin mailbox have oversight access.
              </p>
              {data.reviewers.map((r) => (
                <div className={s.line} key={r.id}>
                  <strong>{r.name}</strong>
                  <button
                    onClick={() => {
                      if (confirm("Change document access for " + r.name + "?"))
                        void run(async () => {
                          await request({
                            action: "grant",
                            reviewer: r.id,
                            grant: !r.granted,
                          });
                        });
                    }}
                  >
                    {r.granted
                      ? "Revoke document access"
                      : "Grant document access"}
                  </button>
                </div>
              ))}
            </section>
          ) : (
            <>
              <div className={s.stats}>
                {counts.map((k) => (
                  <div key={k} className={s.inset}>
                    <strong>
                      {data.cases.filter((c) => c.state === k).length}
                    </strong>
                    <small>{k}</small>
                  </div>
                ))}
              </div>
              <section className={s.box}>
                <div className={s.grid}>
                  <label>
                    Candidate, client or language
                    <input
                      type="search"
                      value={term}
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
                  {!exportsOnly && (
                    <label>
                      Status
                      <select
                        value={state}
                        onChange={(e) => status(e.target.value)}
                      >
                        <option value="">All</option>
                        <Options values={counts} />
                      </select>
                    </label>
                  )}
                </div>
                {exportsOnly && (
                  <>
                    <p>
                      Choose up to 10 approved candidates for one client with
                      active sharing consent. Evidence documents and private
                      notes are excluded. No files are sent automatically.
                    </p>
                    <strong>{selected.length} selected</strong>
                    <Downloads ids={selected} />
                    {link && (
                      <label>
                        Private link · expires within 24 hours
                        <input
                          readOnly
                          onFocus={(e) => e.target.select()}
                          value={link}
                        />
                      </label>
                    )}
                  </>
                )}
              </section>
              {!list.length && <p>No matching submissions.</p>}
              {list.map((c) => (
                <section className={s.box} key={c.id}>
                  <h2>
                    {c.name} · {c.spec.variety || c.spec.language}
                  </h2>
                  <Tags c={c} />
                  <small>
                    {c.spec.title} · {c.spec.client || "Internal"} · Attempt{" "}
                    {c.attempt} · {date(c.submitted)}
                  </small>
                  {exportsOnly ? (
                    <>
                      <label>
                        <input
                          type="checkbox"
                          checked={selected.includes(c.id)}
                          disabled={
                            !selected.includes(c.id) && selected.length >= 10
                          }
                          onChange={(e) =>
                            select(
                              e.target.checked
                                ? [...selected, c.id]
                                : selected.filter((id) => id !== c.id),
                            )
                          }
                        />
                        Include in export
                      </label>
                      <div className={s.row}>
                        <button
                          onClick={() =>
                            run(async () => {
                              const res = await request<{ token: string }>({
                                action: "share",
                                id: c.id,
                              });
                              show(
                                location.origin +
                                  "/verification-review#" +
                                  res.token,
                              );
                              window.scrollTo(0, 0);
                            })
                          }
                        >
                          Create private link
                        </button>
                        <button
                          onClick={() => {
                            if (
                              confirm(
                                "Disable future client sharing and revoke all existing links?",
                              )
                            )
                              void run(async () => {
                                await request({ action: "revoke", id: c.id });
                                show("");
                                select([]);
                              });
                          }}
                        >
                          Revoke sharing
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className={s.row}>
                        {checks
                          .filter((k) => c.sections.includes(k))
                          .map((k) => (
                            <button
                              key={k}
                              disabled={
                                !data.documents &&
                                ["Identity", "Residence"].includes(k)
                              }
                              onClick={() =>
                                run(async () => {
                                  const record = await request<Case>({
                                    action: "open",
                                    id: c.id,
                                    key: k,
                                  });
                                  open({ c: record, k });
                                  window.scrollTo(0, 0);
                                })
                              }
                            >
                              {k} · {c.decisions[k]?.outcome || "Pending"}
                            </button>
                          ))}
                      </div>
                      {!c.sections.length && <small>Evidence expired</small>}
                      {data.manager && (
                        <button
                          onClick={() =>
                            run(async () => {
                              const a = await request<{
                                events: Case["events"];
                              }>({ action: "audit", id: c.id });
                              log({ ...a, id: c.id });
                            })
                          }
                        >
                          Access history
                        </button>
                      )}
                      {audit?.id === c.id &&
                        audit.events?.map((v, i) => (
                          <small key={i}>
                            {new Date(v.created).toLocaleString()} · {v.actor} ·{" "}
                            {v.action}
                          </small>
                        ))}
                    </>
                  )}
                </section>
              ))}
            </>
          )}
        </fieldset>
      )}
    </div>
  );
}
