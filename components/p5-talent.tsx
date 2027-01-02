"use client";
import { TalentDirectory } from "./talent-directory";
import { ReviewExistingAccountModal } from "./review-existing-account-modal";
import { ReviewOnboardButton } from "./review-onboard-modal";
import {
  WorkzoneStatusBadge,
  WorkzoneStatusFilterBar,
  fetchWorkzoneAccountStatusesClient,
} from "./workzone-account-ui";
import {
  countWorkzoneStatuses,
  type WorkzoneAccountDetectionItem,
  type WorkzoneAccountStatus,
} from "@/lib/workzone-account-status-shared";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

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
  name?: string;
  email?: string;
  shortlistedApplicationId?: string | null;
  skills: string[];
  languages: string[];
  zone: string;
  available: number;
  vetting: string;
  confirmed: number;
};

type InitialProfile = {
  name: string;
  emailVerified: boolean;
  consentState: string;
  consentVersion: string | null;
  skills: string[];
  languages: string[];
  zone: string;
  hours: number | null;
};

type OutreachRow = {
  id: string;
  applicant: string;
  applicantName?: string;
  hours: number;
  state: string;
  created: number;
};

type ReceiptCard = {
  receiptId: string;
  action: "Signed" | "Declined";
  project: string;
  role: string;
  version: number;
  at: string;
};

const words = (s: string) =>
  s
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

function formatManila(ms: number | string): string {
  const parsed = typeof ms === "number" ? ms : Date.parse(ms);
  if (!Number.isFinite(parsed)) return String(ms);
  return (
    new Date(parsed).toLocaleString("en-PH", {
      timeZone: "Asia/Manila",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }) + " PHT"
  );
}

function consentLabel(state: string, version: string | null): string {
  if (state === "opted_in") return `Opted in${version ? ` · v${version}` : ""}`;
  if (state === "withdrawn") return "Withdrawn";
  if (state === "legacy_missing_version") return "Legacy — re-consent required";
  return "Not opted in";
}

function shortId(id: string): string {
  return id.length > 14 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

export function Talent({
  staff,
  unifiedRecruitmentEnabled = false,
  initialProfile,
  initialOutreach = [],
}: {
  staff: boolean;
  unifiedRecruitmentEnabled?: boolean;
  initialProfile?: InitialProfile;
  initialOutreach?: OutreachRow[];
}) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [wzByKey, setWzByKey] = useState<Record<string, WorkzoneAccountDetectionItem>>({});
  const wzByKeyRef = useRef(wzByKey);
  useEffect(() => {
    wzByKeyRef.current = wzByKey;
  }, [wzByKey]);
  const [wzChecking, setWzChecking] = useState(false);
  const [wzRefreshing, setWzRefreshing] = useState<Record<string, boolean>>({});
  const [wzAvailable, setWzAvailable] = useState(true);
  const [wzError, setWzError] = useState<string | undefined>();
  const [wzCheckedAt, setWzCheckedAt] = useState<string | null>(null);
  const [wzFilter, setWzFilter] = useState<"all" | WorkzoneAccountStatus>("all");
  const [wzReview, setWzReview] = useState<{ item: WorkzoneAccountDetectionItem; applicationId: string | null } | null>(null);
  const [outreach, setOutreach] = useState<OutreachRow[]>(initialOutreach);
  const [receipts, setReceipts] = useState<ReceiptCard[]>([]);
  const [copiedReceipt, setCopiedReceipt] = useState<string | null>(null);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [confirmDeclineId, setConfirmDeclineId] = useState<string | null>(null);
  const [consentState, setConsentState] = useState(
    initialProfile?.consentState || "not_opted_in",
  );
  const [consentVersion, setConsentVersion] = useState<string | null>(
    initialProfile?.consentVersion ?? null,
  );
  const [skillsInput, setSkillsInput] = useState(
    staff ? "" : (initialProfile?.skills ?? []).join(", "),
  );
  const [languagesInput, setLanguagesInput] = useState(
    staff ? "" : (initialProfile?.languages ?? []).join(", "),
  );
  const [zoneInput, setZoneInput] = useState(
    staff ? "" : initialProfile?.zone || "Asia/Manila",
  );
  const [hoursInput, setHoursInput] = useState(
    staff
      ? ""
      : initialProfile?.hours != null
        ? String(initialProfile.hours)
        : "",
  );

  const runWorkzoneCheck = useCallback(
    async (mode: "auto" | "manual" | "batch", targetMatches: Match[]) => {
      if (!staff || !unifiedRecruitmentEnabled || !targetMatches.length) return;
      if (mode === "manual" && targetMatches.length === 1) {
        setWzRefreshing((prev) => ({ ...prev, [targetMatches[0].id]: true }));
      } else {
        setWzChecking(true);
      }
      try {
        const res = await fetchWorkzoneAccountStatusesClient({
          source: "talent_bench",
          mode,
          targets: targetMatches.map((m) => ({
            key: m.id,
            applicantId: m.id,
            email: m.email ?? null,
          })),
        });
        setWzByKey((prev) => {
          const next = { ...prev };
          for (const item of res.items) next[item.key] = item;
          wzByKeyRef.current = next;
          return next;
        });
        setWzAvailable(res.lookupAvailable);
        setWzError(res.error);
        setWzCheckedAt(res.checkedAt);
      } finally {
        if (mode === "manual" && targetMatches.length === 1) {
          setWzRefreshing((prev) => {
            const next = { ...prev };
            delete next[targetMatches[0].id];
            return next;
          });
        } else {
          setWzChecking(false);
        }
      }
    },
    [staff, unifiedRecruitmentEnabled],
  );

  useEffect(() => {
    if (!staff || !unifiedRecruitmentEnabled || !matches.length) return;
    const uncheckedMatches = matches.filter((m) => !wzByKeyRef.current[m.id]);
    if (!uncheckedMatches.length) return;
    const timer = window.setTimeout(() => {
      void runWorkzoneCheck("auto", uncheckedMatches);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [staff, unifiedRecruitmentEnabled, matches, runWorkzoneCheck]);

  const wzItems = useMemo(
    () => matches.map((m) => wzByKey[m.id]).filter((v): v is WorkzoneAccountDetectionItem => Boolean(v)),
    [matches, wzByKey],
  );
  const wzCounts = useMemo(() => countWorkzoneStatuses(wzItems), [wzItems]);
  const visibleMatches = useMemo(() => {
    if (!staff || !unifiedRecruitmentEnabled || wzFilter === "all") return matches;
    return matches.filter((m) => wzByKey[m.id]?.status === wzFilter);
  }, [staff, unifiedRecruitmentEnabled, wzFilter, matches, wzByKey]);

  // Non-blocking auto-fetch for applicant offers; keeps "Review my offers" clickable at all times.
  useEffect(() => {
    if (staff) return;
    const ctl = new AbortController();
    fetch("/api/workforce", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctl.signal,
      body: JSON.stringify({ op: "mine" }),
    })
      .then(async (r) => {
        if (!r.ok) return;
        const data = (await r.json()) as { offers?: Offer[] };
        if (!ctl.signal.aborted && Array.isArray(data.offers)) {
          setOffers(data.offers);
          setMessage((prev) => prev || `Current offers · ${data.offers!.length}`);
        }
      })
      .catch(() => {
        // Silent background fetch; user can explicitly click "Review my offers".
      });
    return () => ctl.abort();
  }, [staff]);

  async function send(
    body: Record<string, unknown>,
    context?: { offer?: Offer; match?: Match; hours?: number },
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("Checking…");
    try {
      const r = await fetch("/api/workforce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "Request denied.");
      if (data.offers) setOffers(data.offers);
      if (data.matches) setMatches(data.matches);
      if (body.op === "confirm") {
        setConsentState("opted_in");
        setConsentVersion("2026-12-careers-v1");
      }
      if (body.op === "withdraw") {
        setConsentState("withdrawn");
        setConfirmWithdraw(false);
      }
      if (body.op === "vet" && typeof body.applicant === "string") {
        setMatches((prev) =>
          prev.map((m) =>
            m.id === body.applicant
              ? { ...m, vetting: String(body.vetting) }
              : m,
          ),
        );
      }
      if (body.op === "queue" && data.id && context?.match) {
        setOutreach((prev) => [
          {
            id: String(data.id),
            applicant: context.match!.id,
            applicantName: context.match!.name,
            hours: Number(context.hours || body.hours || 0),
            state: String(data.state || "queued"),
            created: Date.now(),
          },
          ...prev,
        ]);
      }
      if (body.op === "dispatch" && data.state && typeof body.id === "string") {
        setOutreach((prev) =>
          prev.map((row) =>
            row.id === body.id ? { ...row, state: String(data.state) } : row,
          ),
        );
      }
      if (body.op === "sign" || body.op === "decline") {
        setConfirmDeclineId(null);
        setOffers((prev) => prev.filter((o) => o.offerId !== body.offerId));
        if (data.receiptId) {
          setReceipts((prev) => [
            {
              receiptId: String(data.receiptId),
              action: body.op === "decline" ? "Declined" : "Signed",
              project: context?.offer?.project || String(body.offerId),
              role: context?.offer?.terms.role || "Offer",
              version: context?.offer?.version || 1,
              at: new Date().toISOString(),
            },
            ...prev,
          ]);
        }
      }
      setMessage(
        data.receiptId
          ? `${body.op === "decline" ? "Offer declined" : "Offer signed"} — receipt ID: ${data.receiptId}`
          : data.state
            ? `Employee link status: ${String(data.state).replace(/_/g, " ")}`
            : data.offers
              ? data.offers.length === 0
                ? "No active project offers right now."
                : `You have ${data.offers.length} active project ${data.offers.length === 1 ? "offer" : "offers"}.`
              : data.matches
                ? `${data.matches.length} matching ${data.matches.length === 1 ? "specialist" : "specialists"} available.`
                : body.op === "withdraw"
                  ? "Withdrawn from talent pool."
                  : body.op === "vet"
                    ? `Vetting updated to ${String(body.vetting)}.`
                    : "Changes saved.",
      );
    } catch (e) {
      // Preserve currently displayed offers/matches on transient errors.
      setMessage("");
      setError(
        e instanceof Error && e.message
          ? `${e.message} Verify your account and refresh before retrying.`
          : "Could not confirm this request. Verify your account and refresh before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }

  const body = (
    <>
      {message && (
        <p role="status" className="break-all text-[var(--primary-ink)] font-medium">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="error-box">
          {error}
        </p>
      )}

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
                  hours: Number(val("hours")) || undefined,
                  since: Date.parse(val("since")) || 0,
                  vetting: val("vetting") || undefined,
                }
              : {
                  op: "confirm",
                  skills: words(skillsInput),
                  languages: words(languagesInput),
                  zone: zoneInput.trim(),
                  hours: Number(hoursInput),
                },
          );
        }}
      >
        <label className="field">
          <span>{staff ? "Skill" : "Skills, comma separated"}</span>
          <input
            name="skills"
            value={skillsInput}
            onChange={(e) => setSkillsInput(e.target.value)}
            required={!staff}
            placeholder="clinical-review, rubric-grading"
          />
        </label>
        <label className="field">
          <span>{staff ? "Language" : "Languages, comma separated"}</span>
          <input
            name="languages"
            value={languagesInput}
            onChange={(e) => setLanguagesInput(e.target.value)}
            required={!staff}
            placeholder="en, tl"
          />
        </label>
        <label className="field">
          <span>Time zone (Asia/Manila)</span>
          <input
            name="zone"
            value={zoneInput}
            onChange={(e) => setZoneInput(e.target.value)}
            required={!staff}
            placeholder="Asia/Manila"
          />
        </label>
        <label className="field">
          <span>Available hours</span>
          <input
            name="hours"
            type="number"
            min="0"
            value={hoursInput}
            onChange={(e) => setHoursInput(e.target.value)}
            required={!staff}
          />
        </label>
        {staff ? (
          <>
            <label className="field">
              <span>Confirmed since</span>
              <input type="date" name="since" />
            </label>
            <label className="field">
              <span>Vetting</span>
              <select name="vetting">
                <option value="">All</option>
                <option value="pending">pending</option>
                <option value="passed">passed</option>
                <option value="failed">failed</option>
              </select>
            </label>
          </>
        ) : (
          <label className="sm:col-span-2 flex items-start gap-2 text-sm">
            <input type="checkbox" required />
            <span>
              I consent to matching and outreach under privacy notice{" "}
              <code>2026-12-careers-v1</code>. I can withdraw at any time.
              Reconfirm within 30 days.
            </span>
          </label>
        )}
        <div className="sm:col-span-2">
          <button className="button primary" disabled={busy}>
            {staff ? "Find available people" : "Confirm availability"}
          </button>
        </div>
      </form>

      {staff ? (
        <>
          {unifiedRecruitmentEnabled && matches.length > 0 && (
            <WorkzoneStatusFilterBar
              counts={wzCounts}
              activeFilter={wzFilter}
              onFilterChange={setWzFilter}
              checking={wzChecking}
              lookupAvailable={wzAvailable}
              lookupError={wzError}
              checkedAt={wzCheckedAt}
              onBatchRefresh={() => void runWorkzoneCheck("batch", matches)}
            />
          )}
          {visibleMatches.map((m) => (
            <section className="panel grid gap-3" key={m.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>
                  {m.name || shortId(m.id)}{" "}
                  <span className="text-muted text-xs">({shortId(m.id)})</span>
                </strong>
                <span
                  className="status-badge"
                  data-status={
                    m.vetting === "passed"
                      ? "shortlisted"
                      : m.vetting === "failed"
                        ? "not_selected"
                        : "submitted"
                  }
                >
                  {m.vetting}
                </span>
              </div>
              <p className="text-sm">
                {m.skills.join(", ")} · {m.languages.join(", ")} · {m.zone} ·{" "}
                {m.available} h · Confirmed {formatManila(m.confirmed)}
              </p>
              {unifiedRecruitmentEnabled && (
                <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3">
                  <small className="block font-semibold text-muted mb-1">Workzone Account</small>
                  <WorkzoneStatusBadge
                    item={wzByKey[m.id]}
                    loading={wzChecking}
                    refreshing={Boolean(wzRefreshing[m.id])}
                    onRefresh={() => void runWorkzoneCheck("manual", [m])}
                    onReviewExisting={(item) =>
                      setWzReview({ item, applicationId: m.shortlistedApplicationId ?? null })
                    }
                  />
                  {wzByKey[m.id]?.status === "no_existing_account" &&
                    wzByKey[m.id]?.canOnboardNew &&
                    wzAvailable &&
                    m.shortlistedApplicationId && (
                      <div className="mt-2">
                        <ReviewOnboardButton
                          canStart
                          applicantId={m.id}
                          applicantName={m.name || shortId(m.id)}
                          applicationId={m.shortlistedApplicationId}
                          workzoneStatus={wzByKey[m.id]?.status}
                          onDone={() => void runWorkzoneCheck("manual", [m])}
                        />
                      </div>
                    )}
                </div>
              )}
              <div className="flex flex-wrap gap-3">
                {(["passed", "failed"] as const).map((v) => (
                  <button
                    className="button secondary"
                    key={v}
                    disabled={busy}
                    onClick={() =>
                      send({ op: "vet", applicant: m.id, vetting: v })
                    }
                  >
                    Mark {v}
                  </button>
                ))}
              </div>
              <form
                className="flex flex-wrap items-end gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const reqHours = Number(
                    new FormData(e.currentTarget).get("hours"),
                  );
                  void send(
                    {
                      op: "queue",
                      applicant: m.id,
                      hours: reqHours,
                    },
                    { match: m, hours: reqHours },
                  );
                }}
              >
                <label className="field">
                  <span>Hours requested</span>
                  <input
                    name="hours"
                    type="number"
                    min="1"
                    max={m.available}
                    required
                  />
                </label>
                <button className="button secondary" disabled={busy}>
                  Queue outreach
                </button>
              </form>
            </section>
          ))}

          {outreach.length > 0 && (
            <section className="panel grid gap-3">
              <h2>Queued outreach</h2>
              {outreach.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-3"
                >
                  <div className="text-sm">
                    <strong>{row.applicantName || shortId(row.applicant)}</strong>{" "}
                    · {row.hours} h ·{" "}
                    <span className="status-badge">{row.state}</span>
                    <div className="text-muted text-xs">
                      {shortId(row.id)} · {formatManila(row.created)}
                    </div>
                  </div>
                  {row.state === "queued" && (
                    <button
                      type="button"
                      className="button secondary small"
                      disabled={busy}
                      onClick={() => send({ op: "dispatch", id: row.id })}
                    >
                      Dispatch simulated outreach
                    </button>
                  )}
                </div>
              ))}
            </section>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-4">
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => setConfirmWithdraw(true)}
            >
              Withdraw from pool
            </button>
            <button
              type="button"
              className="button primary"
              onClick={() => send({ op: "mine" })}
            >
              Review my offers
            </button>
          </div>

          {confirmWithdraw && (
            <div className="panel grid gap-3" role="region" aria-label="Confirm pool withdrawal">
              <p className="text-sm">
                <strong>Withdraw from the talent pool?</strong> Future matching
                will stop and any queued pool outreach will be cancelled.
                Individual job applications remain active.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className="button primary"
                  disabled={busy}
                  onClick={() => send({ op: "withdraw" })}
                >
                  Confirm withdrawal
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setConfirmWithdraw(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {receipts.length > 0 && (
            <section className="panel grid gap-3" aria-label="Offer receipts">
              <h2>Offer receipts</h2>
              {receipts.map((rec) => (
                <div
                  key={rec.receiptId}
                  className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-3"
                >
                  <div className="text-sm">
                    <strong>
                      {rec.action} · {rec.project}
                    </strong>{" "}
                    ({rec.role}, v{rec.version})
                    <div className="text-muted text-xs">
                      Receipt <code>{rec.receiptId}</code> · {formatManila(rec.at)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="button secondary small"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(rec.receiptId);
                        setCopiedReceipt(rec.receiptId);
                        window.setTimeout(() => setCopiedReceipt(null), 2000);
                      } catch {
                        setError("Could not copy receipt ID automatically.");
                      }
                    }}
                  >
                    {copiedReceipt === rec.receiptId ? "Copied" : "Copy receipt ID"}
                  </button>
                </div>
              ))}
            </section>
          )}

          <form
            className="panel grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void send({
                op: "link",
                code: String(new FormData(e.currentTarget).get("code") || "").trim(),
              });
              e.currentTarget.reset();
            }}
          >
            <div>
              <h2 className="text-base font-bold">Link an existing ACES Workplace account</h2>
              <ol className="list-decimal pl-5 mt-2 space-y-1 text-sm text-muted">
                <li>
                  Sign in to{" "}
                  <a
                    className="text-link"
                    href="https://workplace.acesintelligence.xyz"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    ACES Workplace
                  </a>{" "}
                  and generate a one-time Careers link code from your profile.
                </li>
                <li>Paste that code below to submit an employee link request for verification.</li>
              </ol>
            </div>
            <label className="field">
              <span>One-time code from ACES Workplace</span>
              <input name="code" type="password" autoComplete="one-time-code" required />
            </label>
            <button className="button secondary" disabled={busy}>
              Request employee link
            </button>
          </form>

          {offers.map((offer) => {
            const { offerId, project, digest, version, stage, terms: t } = offer;
            return (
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
                <p className="text-sm text-muted">
                  Accept by {formatManila(t.expires)}
                </p>
                {stage === "pending" && (
                  <form
                    className="grid gap-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void send(
                        {
                          op: "sign",
                          offerId,
                          digest,
                          agree: true,
                          signature: String(
                            new FormData(e.currentTarget).get("signature") || "",
                          ).trim(),
                        },
                        { offer },
                      );
                    }}
                  >
                    <label className="field">
                      <span>Type your full name</span>
                      <input name="signature" required minLength={2} />
                    </label>
                    <label className="flex items-start gap-2 text-sm">
                      <input type="checkbox" required />
                      <span>
                        I agree to this exact version and sign electronically.
                      </span>
                    </label>
                    <div className="flex flex-wrap gap-3">
                      <button className="button primary" disabled={busy}>
                        Sign this version
                      </button>
                      {confirmDeclineId !== offerId && (
                        <button
                          type="button"
                          className="button secondary"
                          disabled={busy}
                          onClick={() => setConfirmDeclineId(offerId)}
                        >
                          Decline offer
                        </button>
                      )}
                    </div>
                    {confirmDeclineId === offerId && (
                      <div className="border border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--ink)] rounded-md p-3 grid gap-2">
                        <p className="text-sm">
                          Decline version {version} for {project}? This decision
                          is recorded with a receipt.
                        </p>
                        <div className="flex flex-wrap gap-3">
                          <button
                            type="button"
                            className="button primary"
                            disabled={busy}
                            onClick={() =>
                              send({ op: "decline", offerId }, { offer })
                            }
                          >
                            Confirm decline
                          </button>
                          <button
                            type="button"
                            className="button secondary"
                            onClick={() => setConfirmDeclineId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </form>
                )}
              </section>
            );
          })}
        </>
      )}
      {wzReview && (
        <ReviewExistingAccountModal
          item={wzReview.item}
          applicationId={wzReview.applicationId}
          onClose={() => setWzReview(null)}
          onUpdated={async () => {
            const target = matches.find((m) => m.id === wzReview.item.applicantId);
            if (target) await runWorkzoneCheck("manual", [target]);
          }}
        />
      )}
    </>
  );
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="eyebrow">
            {staff ? "Recruiter Workspace" : "ACES Talent Pool"}
          </span>
          <h1>{staff ? "Talent Bench" : "Join the ACES Talent Pool"}</h1>
          {!staff && (
            <div className="flex flex-wrap gap-2 mt-2">
              <span
                className="status-badge"
                data-status={
                  initialProfile?.emailVerified ? "shortlisted" : "reviewing"
                }
              >
                {initialProfile?.emailVerified
                  ? "Email verified"
                  : "Email unverified"}
              </span>
              <span
                className="status-badge"
                data-status={
                  consentState === "opted_in"
                    ? "shortlisted"
                    : consentState === "withdrawn"
                      ? "not_selected"
                      : "submitted"
                }
              >
                Consent: {consentLabel(consentState, consentVersion)}
              </span>
            </div>
          )}
        </div>
        <Link
          href={staff ? "/admin" : "/careers/profile"}
          className="button secondary small"
        >
          {staff ? "Back to admin" : "Edit profile"}
        </Link>
      </div>

      {staff ? (
        <TalentDirectory unifiedRecruitmentEnabled={unifiedRecruitmentEnabled}>
          {body}
        </TalentDirectory>
      ) : (
        body
      )}
    </div>
  );
}
