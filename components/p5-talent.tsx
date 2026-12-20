"use client";
import { useState } from "react";
type Offer = {
  offerId: string;
  project: string;
  digest: string;
  version: number;
  stage: string;
  terms: {
    role: string;
    hours: number;
    qualification: string;
    scope: string;
    rateCents: number;
    currency: string;
    unit: string;
    start: string;
    end: string;
    expires: number;
  };
};
type Match = {
  id: string;
  skills: string[];
  languages: string[];
  zone: string;
  available: number;
  vetting: string;
  confirmed: number;
};
const words = (s: string) =>
  s
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
export function Talent({ staff }: { staff: boolean }) {
  const [message, set] = useState(""),
    [offers, show] = useState<Offer[]>([]),
    [matches, results] = useState<Match[]>([]);
  async function send(body: Record<string, unknown>) {
    set("Checking…");
    try {
      const r = await fetch("/api/workforce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await r.json();
      if (!r.ok) throw Error();
      if (data.offers) show(data.offers);
      if (data.matches) results(data.matches);
      if (body.op === "sign" || body.op === "decline")
        show(offers.filter((o) => o.offerId !== body.offerId));
      set(
        data.receiptId
          ? (body.op === "decline" ? "Declined" : "Signed") +
              " · Receipt " +
              data.receiptId
          : data.state
            ? data.state + " " + (data.id || "")
            : data.offers
              ? "Current offers · " + data.offers.length
              : data.matches
                ? "Available people · " + data.matches.length
                : "Saved",
      );
    } catch {
      show([]);
      results([]);
      set(
        "Could not confirm this request. Verify your account and refresh before retrying.",
      );
    }
  }
  return (
    <div className="grid gap-6">
      <h1>{staff ? "Talent Bench" : "Join the ACES Talent Pool"}</h1>
      <p role="status" className="break-all text-blue-800">
        {message}
      </p>
      <form
        className="panel grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const val = (k: string) => String(f.get(k) || "").trim();
          void send(
            staff
              ? {
                  op: "bench",
                  skill: val("skills") || undefined,
                  language: val("languages") || undefined,
                  zone: val("zone") || undefined,
                  hours: Number(val("hours")),
                  since: Date.parse(val("since")) || 0,
                  vetting: val("vetting") || undefined,
                }
              : {
                  op: "confirm",
                  skills: words(val("skills")),
                  languages: words(val("languages")),
                  zone: val("zone"),
                  hours: Number(val("hours")),
                },
          );
        }}
      >
        {Object.entries({
          skills: staff ? "Skill" : "Skills, comma separated",
          languages: staff ? "Language" : "Languages, comma separated",
          zone: "Time zone (Asia/Manila)",
          hours: "Available hours",
        }).map(([k, label]) => (
          <label key={k}>
            {label}
            <input
              name={k}
              type={k === "hours" ? "number" : "text"}
              min="0"
              required={!staff}
            />
          </label>
        ))}
        {staff ? (
          <>
            <label>
              Confirmed since
              <input type="date" name="since" />
            </label>
            <label>
              Vetting
              <select name="vetting">
                <option value="">All</option>
                <option>pending</option>
                <option>passed</option>
                <option>failed</option>
              </select>
            </label>
          </>
        ) : (
          <label>
            <input type="checkbox" required /> I consent to matching and
            outreach. I can withdraw at any time. Reconfirm within 30 days.
          </label>
        )}
        <button className="button primary">
          {staff ? "Find available people" : "Confirm availability"}
        </button>
      </form>
      {staff ? (
        matches.map((m) => (
          <section className="panel grid gap-3" key={m.id}>
            <strong>
              {m.id} · {m.vetting}
            </strong>
            <p>
              {m.skills.join(", ")} · {m.languages.join(", ")} · {m.zone} ·{" "}
              {m.available} h · {new Date(m.confirmed).toLocaleDateString()}
            </p>
            <div className="flex gap-3">
              {["passed", "failed"].map((v) => (
                <button
                  className="button secondary"
                  key={v}
                  onClick={() =>
                    send({ op: "vet", applicant: m.id, vetting: v })
                  }
                >
                  Mark {v}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send({
                  op: "queue",
                  applicant: m.id,
                  hours: Number(new FormData(e.currentTarget).get("hours")),
                });
              }}
            >
              <label>
                Hours requested
                <input
                  name="hours"
                  type="number"
                  min="1"
                  max={m.available}
                  required
                />
              </label>
              <button className="button secondary">Queue outreach</button>
            </form>
          </section>
        ))
      ) : (
        <>
          <div className="flex flex-wrap gap-4">
            <button
              className="button secondary"
              onClick={() => send({ op: "withdraw" })}
            >
              Withdraw from pool
            </button>
            <button
              className="button primary"
              onClick={() => send({ op: "mine" })}
            >
              Review my offers
            </button>
          </div>
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              void send({
                op: "link",
                code: new FormData(e.currentTarget).get("code"),
              });
              e.currentTarget.reset();
            }}
          >
            <label>
              One-time code from your own Workzone account
              <input name="code" type="password" required />
            </label>
            <button className="button secondary">Request employee link</button>
          </form>
          {offers.map(
            ({ offerId, project, digest, version, stage, terms: t }) => (
              <section className="panel grid gap-3" key={offerId}>
                <h2>
                  {project} · Version {version} · {stage}
                </h2>
                <p>
                  {t.role} · {t.hours} hours · {t.qualification}
                </p>
                <p className="whitespace-pre-wrap">{t.scope}</p>
                <p>
                  {t.currency} {(t.rateCents / 100).toFixed(2)} per {t.unit} ·{" "}
                  {t.start} to {t.end} (Manila)
                </p>
                <p>Accept by {new Date(t.expires).toLocaleString()}</p>
                {stage === "pending" && (
                  <form
                    className="grid gap-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void send({
                        op: "sign",
                        offerId,
                        digest,
                        agree: true,
                        signature: new FormData(e.currentTarget).get(
                          "signature",
                        ),
                      });
                    }}
                  >
                    <label>
                      Type your full name
                      <input name="signature" required minLength={2} />
                    </label>
                    <label>
                      <input type="checkbox" required /> I agree to this exact
                      version and sign electronically.
                    </label>
                    <button className="button primary">
                      Sign this version
                    </button>
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => send({ op: "decline", offerId })}
                    >
                      Decline offer
                    </button>
                  </form>
                )}
              </section>
            ),
          )}
        </>
      )}
    </div>
  );
}
