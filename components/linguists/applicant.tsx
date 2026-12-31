"use client";
import { useState } from "react";
import {
  skills,
  skillTips,
  background,
  roles,
  levels,
  active,
  passed,
  matches,
  cutoff,
  type Card,
  type Offer,
  type Task,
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
import { Recorder, Listen } from "./audio";

function Editor({
  card,
  name,
  save,
  close,
}: {
  card?: Card;
  name: string;
  save: Send;
  close: () => void;
}) {
  const [bg, setBg] = useState<string>(card?.background || "Prefer not to say");
  return (
    <form
      className={s.box}
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const values = Object.fromEntries(f);
        save(
          {
            action: "save",
            id: card?.id,
            revision: card?.revision,
            profile: {
              ...values,
              levels: f.getAll("levels"),
              roles: f.getAll("roles"),
            },
          },
          close,
          "Language saved.",
        );
      }}
    >
      <h2>{card ? "Edit language" : "Add a language"}</h2>
      <div className={s.grid}>
        <label>
          Language
          <input
            name="language"
            list="language-list"
            required
            maxLength={80}
            defaultValue={card?.language || name}
            readOnly={!!card}
            placeholder="Search or type a language"
          />
        </label>
        <label>
          Variety or region
          <input
            name="variety"
            maxLength={80}
            readOnly={!!card}
            defaultValue={card?.variety}
            placeholder="e.g. Philippines or Unsure"
          />
        </label>
      </div>
      <small>
        {card
          ? "Add another card to assess a different language or variety."
          : "If you use Bisaya, specify which variety when known. You can list several first languages."}
      </small>
      <label>
        How did you learn this language?
        <select
          name="background"
          value={bg}
          onChange={(e) => setBg(e.target.value)}
        >
          <Options values={background} />
        </select>
      </label>
      <label>
        How did you use it growing up, and where do you use it today?
        <textarea
          name="context"
          maxLength={600}
          required={bg === "First language"}
          minLength={bg === "First language" ? 5 : undefined}
          defaultValue={card?.context}
          placeholder="Avoid personal addresses, names and ID numbers."
        />
      </label>
      <small>
        Changing this declaration resets its review. Verified skills stay on
        your card.
      </small>
      <h3>Self-assessment</h3>
      <div className={s.grid}>
        {skills.map((v, i) => (
          <label key={v}>
            {v}
            <select name="levels" defaultValue={card?.levels[i]}>
              <Options values={levels} />
            </select>
          </label>
        ))}
      </div>
      <fieldset>
        <legend>Work interests</legend>
        <div className={s.grid}>
          {roles.map((r) => (
            <label key={r}>
              <input
                type="checkbox"
                name="roles"
                value={r}
                defaultChecked={card?.roles.includes(r)}
              />
              {r}
            </label>
          ))}
        </div>
      </fieldset>
      <div className={s.grid}>
        <label>
          Years of experience
          <input
            name="years"
            type="number"
            min="0"
            max="99"
            defaultValue={card?.years}
          />
        </label>
        <label>
          Translation directions
          <input
            name="pairs"
            maxLength={300}
            defaultValue={card?.pairs}
            placeholder="English → Tagalog"
          />
        </label>
      </div>
      <label>
        Domains, tools and work experience
        <textarea
          name="experience"
          maxLength={500}
          defaultValue={card?.experience}
        />
      </label>
      <label>
        Certificates or supporting document links
        <textarea
          name="credentials"
          maxLength={400}
          defaultValue={card?.credentials}
          placeholder="Optional. Only include material you can share with reviewers."
        />
      </label>
      <div className={s.row}>
        <button className={s.primary}>Save language</button>
        <button type="button" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}

type Draft = { id: string; tasks: Task[]; track: string };
function Assessment({
  draft,
  card,
  send,
  close,
  offer,
}: {
  draft: Draft;
  card: Card;
  send: Send;
  close: () => void;
  offer?: Offer;
}) {
  const [consent, setConsent] = useState(false);
  const [clips, setClips] = useState<string[]>(["", ""]);
  const speaking = draft.track === "Speaking";
  return (
    <form
      className={s.box}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        send(
          {
            action: "submit",
            id: draft.id,
            consent,
            answers: speaking
              ? clips.map(() => "Voice sample")
              : form.getAll("answer"),
            clips: speaking ? clips : undefined,
          },
          close,
          "Submitted for review.",
        );
      }}
    >
      <h2>
        {card.language} · {offer?.title || draft.track}
      </h2>
      {offer && <p>{offer.guidelines}</p>}
      <p>
        Respond in {card.language}. Your prompts are saved. Submit before
        leaving to keep your answers.
      </p>
      {speaking && (
        <p>
          Check your sound before submitting. Only assigned ACES reviewers can
          play samples. Audio expires after 30 days and is deleted in the daily
          cleanup. It will not be sold or used for AI training.
        </p>
      )}
      <label>
        <input
          type="checkbox"
          required
          checked={consent}
          onChange={(e) => {
            setConsent(e.target.checked);
            if (!e.target.checked) setClips(["", ""]);
          }}
        />
        I agree to{" "}
        {speaking ? "record and share these samples" : "share my answers"} for
        ACES language assessment.
      </label>
      {draft.tasks.map((t, i) => (
        <div className={s.inset} key={i}>
          <h3>
            {i + 1}. {t.prompt}
          </h3>
          {t.listen && <Listen line={t.listen} language={card.language} />}
          {speaking ? (
            consent && (
              <Recorder
                onClip={(val) =>
                  setClips((c) => c.map((v, j) => (j === i ? val : v)))
                }
              />
            )
          ) : (
            <textarea
              name="answer"
              aria-label={"Answer " + (i + 1)}
              maxLength={1800}
              required
            />
          )}
        </div>
      ))}
      <div className={s.row}>
        <button
          className={s.primary}
          disabled={!consent || (speaking && !clips.every(Boolean))}
        >
          Submit for review
        </button>
        <button
          type="button"
          onClick={() => {
            if (window.confirm("Discard these answers and prompts?"))
              send({ action: "cancel", id: draft.id }, close);
          }}
        >
          Discard draft
        </button>
      </div>
    </form>
  );
}

function Learn({ card }: { card: Card }) {
  const [show, setShow] = useState(false);
  const tl = card.language.toLowerCase() === "tagalog";
  return (
    <section className={s.box}>
      <h2>Learning center</h2>
      {skills.map((k) => (
        <div key={k} className={s.inset}>
          <strong>
            {k} · {passed(card, k) ? "Verified" : "Practice"}
          </strong>
          <p>{skillTips[k]}</p>
          {card.attempts.find((a) => a.track === k && a.feedback)?.feedback && (
            <p>
              Reviewer tip ·{" "}
              {card.attempts.find((a) => a.track === k && a.feedback)?.feedback}
            </p>
          )}
        </div>
      ))}
      <details className={s.inset}>
        <summary>Pronunciation practice</summary>
        <p>
          Say the sentence once for a friend and once for a customer. Listen for
          clear endings, word stress and natural pauses. Practice recordings
          stay on this device.
        </p>
        <strong>
          {tl
            ? "Bukas ng umaga, sa bagong istasyon na tayo magkikita."
            : "We’ll meet at the new station tomorrow morning."}
        </strong>
        <Recorder onClip={() => {}} />
      </details>
      <details className={s.inset}>
        <summary>Listening practice</summary>
        {["tagalog", "english"].includes(card.language.toLowerCase()) ? (
          <Listen
            language={card.language}
            line={
              tl
                ? "Sa ikatlong kanto ka kumanan, hindi sa pangalawa."
                : "Turn right at the third corner, not the second."
            }
          />
        ) : (
          <p>
            Ask a partner to give two directions in {card.language} and change
            one of them.
          </p>
        )}
        <p>Which instruction was corrected? Repeat the final instruction.</p>
        {["tagalog", "english"].includes(card.language.toLowerCase()) && (
          <details>
            <summary>Check the correct turn</summary>Turn right at the third
            corner.
          </details>
        )}
      </details>
      <h3>Practice · Meaning and register</h3>
      <p>
        {tl
          ? "“Bago ka umalis, pakitawagan muna ako.” Kailan ka tatawag? Gawing mas magalang ang kahilingan."
          : "“Please call before you leave.” When should the call happen? Rewrite the request politely in " +
            card.language +
            "."}
      </p>
      <textarea
        aria-label="Practice answer"
        placeholder="Practice privately on this device"
      />
      <button type="button" onClick={() => setShow(!show)}>
        {show ? "Hide example" : "Check your answer"}
      </button>
      {show && (
        <p>
          {tl
            ? "Bago umalis. “Puwede po ba ninyo akong tawagan bago kayo umalis?”"
            : "Call before leaving. Preserve the sequence and use a polite request, such as “Would you mind calling me before you leave?”"}
        </p>
      )}
    </section>
  );
}

export function Languages({
  legacy,
  cards,
  offers,
  initial,
}: {
  legacy: string[];
  cards: Card[];
  offers: Offer[];
  initial: string;
}) {
  const [tab, setTab] = useState(initial === "assess" ? "assess" : "profile");
  const [edit, setEdit] = useState<{ card?: Card; name: string } | null>(null);
  const [selected, select] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const { busy, notice, send } = useCommand();
  const card = cards.find((c) => c.id === selected) || cards[0];
  function start(track: string, live = false) {
    if (
      live &&
      !window.confirm(
        "Request a live assessment? ACES reviewers can use your account email to arrange a session.",
      )
    )
      return;
    send<Draft>({ action: "start", card: card.id, track, live }, (res) => {
      if (res.tasks.length) setDraft({ ...res, track });
    });
  }
  function control(track: string, offer?: Offer) {
    const current = active(card, track);
    const last = card.attempts.find((a) => a.track === track);
    const liveOnly =
      !["tagalog", "english"].includes(card.language.toLowerCase()) &&
      !offer &&
      track !== "Background";
    const missing = offer?.skills.filter((k) => !passed(card, k)) || [];
    if (passed(card, track))
      return (
        <span className={s.ok}>
          {track === "Background" ? "Declaration reviewed" : "Passed"}
        </span>
      );
    if (current && current.state !== "Draft")
      return <span className={s.tag}>{current.state}</span>;
    if (missing.length)
      return <small>Verify first · {missing.join(", ")}</small>;
    return (
      <div className={s.row}>
        {!liveOnly && (
          <button type="button" onClick={() => start(track)}>
            {current
              ? "Resume"
              : last
                ? "Try again"
                : track === "Background"
                  ? "Request review"
                  : "Start"}
          </button>
        )}
        {!current && !offer && track !== "Background" && (
          <button type="button" onClick={() => start(track, true)}>
            Live review
          </button>
        )}
      </div>
    );
  }
  return (
    <div className={s.root}>
      <LanguagesList />
      <div className={s.head}>
        <div>
          <span className="eyebrow">Applicant portal</span>
          <h1>Languages &amp; linguistics</h1>
          <a href="/careers/verification">Open verification center →</a>
          <p>
            Build your profile at your own pace. Only roles marked as requiring
            an assessment need a passing result.
          </p>
        </div>
      </div>
      {notice}
      <fieldset disabled={busy} className={s.stack}>
        {card && !draft && !edit && (
          <nav className={s.row} aria-label="Language workspace">
            {[
              ["profile", "My languages"],
              ["assess", "Assessments & results"],
              ["learn", "Learning center"],
            ].map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={tab === key}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </nav>
        )}
        {edit ? (
          <Editor {...edit} save={send} close={() => setEdit(null)} />
        ) : draft ? (
          <Assessment
            card={card}
            draft={draft}
            offer={offers.find((o) => o.id === draft.track)}
            send={send}
            close={() => setDraft(null)}
          />
        ) : tab === "profile" || !card ? (
          <>
            <div className={s.row}>
              <button
                className={s.primary}
                onClick={() => setEdit({ name: "" })}
              >
                + Add language
              </button>
              <a href="/careers/profile#talent-pool-consent">
                Matching &amp; availability →
              </a>
            </div>
            {!!legacy.filter(
              (v) =>
                !cards.some(
                  (c) => c.language.toLowerCase() === v.toLowerCase(),
                ),
            ).length && (
              <section className={s.inset}>
                <h3>From your existing profile</h3>
                <p>
                  Confirm each language to create a card. Your original entries
                  stay in place.
                </p>
                <div className={s.row}>
                  {legacy
                    .filter(
                      (v) =>
                        !cards.some(
                          (c) => c.language.toLowerCase() === v.toLowerCase(),
                        ),
                    )
                    .map((v) => (
                      <button key={v} onClick={() => setEdit({ name: v })}>
                        + {v}
                      </button>
                    ))}
                </div>
              </section>
            )}
            {!card && (
              <section className={s.box}>
                <h2>Start with one language</h2>
                <p>
                  Choose a language and variety, rate four skills and select the
                  work you want. Then choose a sample or live review.
                </p>
              </section>
            )}
            <div className={s.cards}>
              {cards.map((c) => (
                <section className={s.box} key={c.id}>
                  <h2>
                    {c.language} {c.variety && "· " + c.variety}
                  </h2>
                  <Badges card={c} />
                  <small>{c.background} · Self-assessment</small>
                  <div className={s.grid}>
                    {skills.map((k, i) => (
                      <div key={k}>
                        <small>{k}</small>
                        <div>{c.levels[i]}</div>
                      </div>
                    ))}
                  </div>
                  <p>{c.roles.join(" · ")}</p>
                  <div className={s.row}>
                    <button
                      className={s.primary}
                      onClick={() => {
                        select(c.id);
                        setTab("assess");
                      }}
                    >
                      Assess skills
                    </button>
                    <button
                      onClick={() => setEdit({ card: c, name: c.language })}
                    >
                      Edit
                    </button>
                  </div>
                </section>
              ))}
            </div>
            <small>
              To update general matching tags, visit{" "}
              <a href="/careers/profile">Profile</a>. Verified qualifications
              for a selected role can appear in Workzone with current onboarding
              consent.
            </small>
          </>
        ) : (
          <>
            <label>
              Language
              <select value={card.id} onChange={(e) => select(e.target.value)}>
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.language} · {c.variety || "General"}
                  </option>
                ))}
              </select>
            </label>
            {tab === "learn" ? (
              <Learn key={card.id} card={card} />
            ) : (
              <>
                <section className={s.box}>
                  <h2>Language verification</h2>
                  <Badges card={card} />
                  {card.background === "First language" && (
                    <div className={s.line}>
                      <div>
                        <strong>Native-language declaration</strong>
                        <p>
                          Review of your stated background, separate from skill
                          verification.
                        </p>
                      </div>
                      {control("Background")}
                    </div>
                  )}
                  <p>
                    Two tasks per skill. A score of 3 out of 4 with no critical
                    error passes. Choose live review if you need assistance or a
                    different format.
                  </p>
                  {skills.map((k) => (
                    <div className={s.line} key={k}>
                      <strong>{k}</strong>
                      {control(k)}
                    </div>
                  ))}
                </section>
                <section className={s.box}>
                  <h2>Project qualifications</h2>
                  <small>
                    Check the training notes before attempting a project. For a
                    different language or regional variety, choose the matching
                    card above.
                  </small>
                  {!offers.some((o) => matches(card, o)) && (
                    <p>No project assessments are open for this variety yet.</p>
                  )}
                  {offers
                    .filter((o) => matches(card, o))
                    .map((o) => (
                      <div key={o.id} className={s.inset}>
                        <h3>
                          {o.title} · {o.role}
                        </h3>
                        <small>
                          {o.count} cases · {cutoff(o.role)}% required · No
                          critical misses
                        </small>
                        <p>{o.guidelines}</p>
                        {control(o.id, o)}
                        {o.job && (
                          <a href={"/careers/jobs/" + o.job}>View role →</a>
                        )}
                      </div>
                    ))}
                </section>
                <section className={s.box}>
                  <h2>Assessment history</h2>
                  {!card.attempts.length && (
                    <p>Your results and reviewer feedback will appear here.</p>
                  )}
                  {card.attempts.map((a) => (
                    <div key={a.id} className={s.inset}>
                      <strong>
                        {a.label} · {a.state}
                        {a.score != null && " · " + a.score + "%"}
                      </strong>
                      <small>
                        {date(a.decided || a.created)} · {a.version}
                      </small>
                      <p>{a.feedback}</p>
                      {a.state === "Clarify" && a.track === "Background" && (
                        <p>
                          Edit your language background under My languages, then
                          request a new review.
                        </p>
                      )}
                      {["Clarify", "Retry", "Resubmit"].includes(a.state) &&
                        card.attempts.find((t) => t.track === a.track)?.id ===
                          a.id && (
                          <details>
                            <summary>Request another review</summary>
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                send({
                                  action: "appeal",
                                  id: a.id,
                                  reason: new FormData(e.currentTarget).get(
                                    "reason",
                                  ),
                                });
                              }}
                            >
                              <label>
                                Reason
                                <textarea
                                  name="reason"
                                  minLength={4}
                                  maxLength={500}
                                  required
                                />
                              </label>
                              <button>Request independent review</button>
                            </form>
                          </details>
                        )}
                    </div>
                  ))}
                </section>
              </>
            )}
          </>
        )}
      </fieldset>
    </div>
  );
}
