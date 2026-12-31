"use client";
import { useState } from "react";
import {
  skills,
  roles,
  passed,
  type Entry,
  type Offer,
  type QueueItem,
  type ReviewItem,
} from "@/lib/linguists/model";
import {
  Options,
  LanguagesList,
  Badges,
  styles as s,
  date,
  useCommand,
  type Send,
} from "./shared";
type Job = { id: string; title: string };
function Publisher({
  jobs,
  send,
  offers,
}: {
  jobs: Job[];
  send: Send;
  offers: Offer[];
}) {
  const [error, setError] = useState("");
  return (
    <>
      <form
        className={s.box}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          const cases = String(f.get("cases"))
            .trim()
            .split("\n")
            .map((row) => {
              const [prompt, ...rest] = row.split("|");
              return { prompt, key: rest.join("|") };
            });
          if (!cases.every((c) => c.key.trim())) {
            setError(
              "Give each case a prompt and a reviewer reference separated by |.",
            );
            return;
          }
          setError("");
          send(
            {
              action: "publish",
              exam: {
                ...Object.fromEntries(f),
                cases,
                skills: f.getAll("skills"),
                required: f.has("required"),
              },
            },
            () => form.reset(),
            "Calibration published.",
          );
        }}
      >
        <h2>Publish a calibration</h2>
        <p>
          Use approved, non-confidential cases. Candidates see the guidelines
          and prompts. Answer keys stay with reviewers.
        </p>
        <div className={s.grid}>
          <label>
            Assessment title
            <input
              name="title"
              maxLength={80}
              required
              placeholder="Tagalog speech QA · Batch 1"
            />
          </label>
          <label>
            Specialization
            <select name="role">
              <Options values={roles} />
            </select>
          </label>
          <label>
            Language
            <input
              name="language"
              required
              list="language-list"
              maxLength={80}
            />
          </label>
          <label>
            Variety (blank for any)
            <input name="variety" maxLength={80} />
          </label>
        </div>
        <label>
          Linked job
          <select name="job">
            <option value="">Standalone qualification</option>
            {jobs.map((j) => (
              <option value={j.id} key={j.id}>
                {j.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input type="checkbox" name="required" />
          Require a pass for future applications to this job
        </label>
        <small>
          Existing submissions stay intact. Leave unchecked for optional
          qualification. Link to a job for consent-based Workzone sharing.
        </small>
        <fieldset>
          <legend>Required verified skills</legend>
          <div className={s.grid}>
            {skills.map((k) => (
              <label key={k}>
                <input type="checkbox" value={k} name="skills" />
                {k}
              </label>
            ))}
          </div>
        </fieldset>
        <label>
          Project training and scoring guidelines
          <textarea
            name="guidelines"
            minLength={10}
            maxLength={2000}
            required
            placeholder="Explain the project rules, critical errors and required rationale."
          />
        </label>
        <label>
          Reference cases · one per line
          <textarea
            name="cases"
            required
            rows={8}
            placeholder="Prompt or scenario | Correct decision and reason"
          />
        </label>
        <small>
          Use 10–30 distinct cases for speech evaluators, 20–30 for QA reviewers
          and leads, or 2–30 for other roles. Publish each translation direction
          separately. Omit unresolved examples.
        </small>
        {error && <p role="alert">{error}</p>}
        <button className={s.primary}>Publish calibration</button>
      </form>
      {offers.map((o) => (
        <div key={o.id} className={s.box}>
          <strong>
            {o.title} · {o.language} · {o.role}
          </strong>
          <p>
            {o.active ? (o.required ? "Required" : "Optional") : "Retired"} ·{" "}
            {o.count} cases · {o.skills.join(", ")}
          </p>
          {o.active && (
            <button
              onClick={() => {
                if (
                  confirm(
                    "Close this assessment to new attempts and remove any application requirement?",
                  )
                )
                  send({ action: "retire", id: o.id });
              }}
            >
              Retire assessment
            </button>
          )}
        </div>
      ))}
    </>
  );
}
function Review({
  item,
  send,
  done,
}: {
  item: ReviewItem;
  send: Send;
  done: () => void;
}) {
  const bg = item.track === "Background";
  return (
    <form
      className={s.box}
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        send<{ state: string }>(
          {
            action: "review",
            id: item.id,
            marks: f.getAll("mark").map(Number),
            critical: f.has("critical"),
            feedback: f.get("feedback"),
            outcome: f.get("outcome"),
          },
          done,
          "Review recorded.",
        );
      }}
    >
      <h2>
        {item.label} · {item.state}
      </h2>
      <small>
        Review only a language and variety you are qualified to assess. Release
        the request if you cannot evaluate it.
      </small>
      {item.contact && (
        <p>
          Arrange two live tasks via {item.contact}. Score only after the
          session. Record what you tested in your feedback.
        </p>
      )}
      {item.criteria && <p>{item.criteria}</p>}
      {item.credentials && (
        <p>Self-reported supporting information · {item.credentials}</p>
      )}
      {item.appeal && <p>Appeal · {item.appeal}</p>}
      {item.prior?.map((v, i) => {
        const r = JSON.parse(v);
        return (
          <p key={i}>
            Review {i + 1} · {r.verdict} · {r.feedback}
          </p>
        );
      })}
      <p>
        {bg
          ? "Review only the declaration. Never infer background from a name, accent, location or passport."
          : item.criteria
            ? "Check the decision, error category and rationale against the reference."
            : "Score each task on meaning, accuracy and appropriateness. Accept equivalent regional wording."}
      </p>
      {item.tasks.map((t, i) => (
        <div key={i} className={s.inset}>
          <strong>
            {i + 1}. {t.prompt}
          </strong>
          {(t.key || t.listen) && <p>Reference · {t.key || t.listen}</p>}
          <p>{item.answers[i]}</p>
          {item.audio.includes(i) && (
            <audio
              controls
              preload="none"
              src={"/api/linguists/audio?id=" + item.id + "&slot=" + i}
            />
          )}
          <label>
            Decision
            <select name="mark" required defaultValue="">
              <option value="" disabled>
                Choose a rating
              </option>
              <option value="0">
                {bg
                  ? "Unconfirmed"
                  : item.criteria
                    ? "Incorrect"
                    : "0 · Material error"}
              </option>
              {!bg && (
                <option value="1">
                  {item.criteria ? "Correct" : "1 · Partial"}
                </option>
              )}
              {!item.criteria && (
                <option value="2">
                  {bg ? "Declaration reviewed" : "2 · Meets brief"}
                </option>
              )}
            </select>
          </label>
        </div>
      ))}
      {!bg && (
        <label>
          <input name="critical" type="checkbox" />
          Critical error or meaning reversal
        </label>
      )}
      <label>
        Outcome
        <select name="outcome">
          <option value="Score">Use ratings</option>
          <option value="Clarify">Request clarification</option>
          <option value="Resubmit">Technical issue · resubmit</option>
          <option value="Escalate">Request independent review</option>
        </select>
      </label>
      <label>
        Feedback to applicant
        <textarea
          required
          minLength={5}
          name="feedback"
          maxLength={1000}
          placeholder="One strength, a specific correction and a practice suggestion. Do not include private notes."
        />
      </label>
      <div className={s.row}>
        <button className={s.primary}>Save review</button>
        <button
          type="button"
          onClick={() => send({ action: "release", id: item.id }, done)}
        >
          Release request
        </button>
      </div>
    </form>
  );
}
const count = (rows: Entry[]) => new Set(rows.map((e) => e.owner)).size;
function Search({ entries, offers }: { entries: Entry[]; offers: Offer[] }) {
  const [filters, set] = useState<Record<string, string>>({});
  const [limit, more] = useState(24);
  function field(key: string) {
    return {
      value: filters[key] || "",
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
      ) => {
        set({ ...filters, [key]: e.target.value });
        more(24);
      },
    };
  }
  const has = (s: string, k: string) =>
    !filters[k] || s.toLowerCase().includes(filters[k].toLowerCase().trim());
  const verified = (e: Entry) => skills.some((v) => passed(e.card, v));
  const qualified = (e: Entry) => offers.some((o) => passed(e.card, o.id));
  const rows = entries.filter((e) => {
    const c = e.card,
      f = filters;
    return (
      has(e.name, "name") &&
      has(c.language, "language") &&
      has(c.variety, "variety") &&
      has(c.pairs, "pairs") &&
      has(e.zone, "zone") &&
      (!f.role || c.roles.some((v) => v === f.role)) &&
      (!f.project || passed(c, f.project)) &&
      (!f.bg || passed(c, "Background")) &&
      (!f.available || e.ready) &&
      (!f.hours || e.hours >= Number(f.hours)) &&
      (!f.quality || (e.quality != null && e.quality >= Number(f.quality))) &&
      skills.every((k) => !f[k] || passed(c, k))
    );
  });
  return (
    <>
      <section className={s.box}>
        <div className={s.line}>
          <h2>Find linguists</h2>
          <button onClick={() => set({})}>Clear filters</button>
        </div>
        <p>
          Opted-in language profiles only. Availability follows the talent
          pool’s existing confirmation rules.
        </p>
        <div className={s.grid}>
          <label>
            Language
            <input {...field("language")} list="language-list" />
          </label>
          <label>
            Variety
            <input {...field("variety")} />
          </label>
          <label>
            Work interest
            <select {...field("role")}>
              <option value="">Any interest</option>
              <Options values={roles} />
            </select>
          </label>
          <label>
            Passed project
            <select {...field("project")}>
              <option value="">Any project</option>
              {offers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title} · {o.role}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className={s.row}>
          {skills.map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={!!filters[k]}
                onChange={(e) =>
                  set({ ...filters, [k]: e.target.checked ? "yes" : "" })
                }
              />
              {k} verified
            </label>
          ))}
        </div>
        <details>
          <summary>Availability, background and more</summary>
          <div className={s.grid}>
            <label>
              Name
              <input {...field("name")} />
            </label>
            <label>
              Translation direction
              <input {...field("pairs")} />
            </label>
            <label>
              Time zone
              <input {...field("zone")} />
            </label>
            <label>
              Minimum hours per week
              <input type="number" min="0" {...field("hours")} />
            </label>
            <label>
              Minimum reviewer agreement
              <input type="number" min="0" {...field("quality")} />
            </label>
            <label>
              Availability
              <select {...field("available")}>
                <option value="">Any</option>
                <option value="ready">Currently available</option>
              </select>
            </label>
            <label>
              First-language requirement
              <select {...field("bg")}>
                <option value="">No requirement</option>
                <option value="yes">Declaration reviewed</option>
              </select>
            </label>
          </div>
        </details>
      </section>
      <div className={s.stats}>
        {[
          ["Listed", count(rows)],
          ["Skills verified", count(rows.filter(verified))],
          ["Project qualified", count(rows.filter(qualified))],
          ["Available", count(rows.filter((e) => e.ready))],
        ].map(([k, v]) => (
          <div className={s.inset} key={k}>
            <strong>{v}</strong>
            <small>{k}</small>
          </div>
        ))}
      </div>
      <details className={s.box}>
        <summary>Counts by language</summary>
        {Array.from(new Set(rows.map((e) => e.card.language)))
          .sort()
          .map((k) => {
            const group = rows.filter((e) => e.card.language === k);
            return (
              <p key={k}>
                <b>{k}</b> · {count(group)} listed ·{" "}
                {count(group.filter(verified))} verified ·{" "}
                {count(group.filter(qualified))} qualified ·{" "}
                {count(group.filter((e) => e.ready))} available
              </p>
            );
          })}
      </details>
      {!rows.length && (
        <p>
          No matching language cards. Existing profiles remain in the{" "}
          <a href="/admin/network">talent directory</a>.
        </p>
      )}
      <div className={s.cards}>
        {rows
          .slice(0, limit)
          .map(({ name, zone, hours, ready, confirmed, quality, card: c }) => (
            <section key={c.id} className={s.box}>
              <h3>{name}</h3>
              <strong>
                {c.language} · {c.variety || "General"}
              </strong>
              <Badges card={c} />
              <p>
                {c.roles.join(" · ")} {c.pairs}
              </p>
              <small>
                {zone} ·{" "}
                {ready ? hours + " h/week" : "Availability unconfirmed"}{" "}
                {confirmed ? " · Last confirmed " + date(confirmed) : ""}
                {quality != null ? " · Agreement " + quality : ""}
              </small>
              <details>
                <summary>Skill details</summary>
                {c.years && <p>Years of experience · {c.years}</p>}
                {c.attempts.map((a) => (
                  <p key={a.id}>
                    {a.label} · {a.decided && date(a.decided)}
                  </p>
                ))}
                {skills.map((k, i) => (
                  <p key={k}>
                    {k} · {c.levels[i]} ·{" "}
                    {passed(c, k) ? "Verified" : "Self-reported"}
                  </p>
                ))}
              </details>
            </section>
          ))}
      </div>
      {rows.length > limit && (
        <button onClick={() => more(limit + 24)}>Show more</button>
      )}
    </>
  );
}
export function Directory({
  entries,
  queue,
  jobs,
  offers,
}: {
  entries: Entry[];
  queue: QueueItem[];
  jobs: Job[];
  offers: Offer[];
}) {
  const [tab, setTab] = useState("Directory"),
    [review, open] = useState<ReviewItem | null>(null);
  const { busy, notice, send } = useCommand();
  return (
    <div className={s.root}>
      <LanguagesList />
      <div className={s.head}>
        <div>
          <span className="eyebrow">Recruitment</span>
          <h1>Linguist directory</h1>
          <a href="/admin/verification">Open verification center →</a>
        </div>
      </div>
      {notice}
      <fieldset disabled={busy} className={s.stack}>
        {!review && (
          <nav className={s.row} aria-label="Recruitment tools">
            {["Directory", "Review queue", "Calibrations"].map((v) => (
              <button
                key={v}
                aria-pressed={tab === v}
                onClick={() => setTab(v)}
              >
                {v}
                {v === "Review queue" ? " (" + queue.length + ")" : ""}
              </button>
            ))}
          </nav>
        )}
        {review ? (
          <Review item={review} send={send} done={() => open(null)} />
        ) : tab === "Directory" ? (
          <Search entries={entries} offers={offers} />
        ) : tab === "Calibrations" ? (
          <Publisher offers={offers} jobs={jobs} send={send} />
        ) : (
          <section className={s.box}>
            <h2>Requests for review</h2>
            <p>
              Claim only requests you can assess. Claims last one hour. First
              pilot submissions and borderline decisions require independent
              review.
            </p>
            {!queue.length && <p>No requests waiting for your review.</p>}
            {queue.map((q) => (
              <div className={s.line} key={q.id}>
                <div>
                  <strong>
                    {q.language} {q.variety} · {q.label}
                  </strong>
                  <small>
                    {q.state} · {date(q.submitted)}
                  </small>
                </div>
                <button
                  disabled={q.busy}
                  onClick={() =>
                    send<ReviewItem>({ action: "claim", id: q.id }, (r) =>
                      open(r),
                    )
                  }
                >
                  {q.busy ? "Assigned" : q.mine ? "Resume" : "Claim review"}
                </button>
              </div>
            ))}
          </section>
        )}
      </fieldset>
    </div>
  );
}
