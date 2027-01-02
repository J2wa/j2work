"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BenchContacts } from "./bench-contacts";
import { ContactRound, Users, CircleCheck, Clock3, Mail, RefreshCw } from "lucide-react";
import { noticeTitle, noticeBody } from "@/lib/talent-notice";
import { ReviewExistingAccountModal } from "./review-existing-account-modal";
import { BatchReviewOnboardModal, ReviewOnboardButton } from "./review-onboard-modal";
import {
  WorkzoneStatusBadge,
  WorkzoneStatusFilterBar,
  fetchWorkzoneAccountStatusesClient,
} from "./workzone-account-ui";
import {
  countWorkzoneStatuses,
  selectOnboardableWithoutAccount,
  type WorkzoneAccountDetectionItem,
  type WorkzoneAccountStatus,
} from "@/lib/workzone-account-status-shared";
import styles from "./talent-directory.module.css";

const tabs = [
  { id:"all", label:"All Applicants", icon: Users },
  { id:"contacts", label:"Recruiter contacts", icon: ContactRound },
  { id:"available", label:"Available Talent", icon: CircleCheck },
  { id:"pending", label:"Pending Activation", icon: Clock3 },
] as const;
type Tab = typeof tabs[number]["id"];
const labels: Record<string,string> = {
  ready:"Availability confirmed", verify:"Verify email", consent:"Opt-in needed",
  renew:"Renew consent", confirm:"Confirm availability", expired:"Confirmation expired",
  hours:"No weekly hours", details:"Complete profile", withdrawn:"Withdrawn",
  blocked:"Account blocked", review:"Identity review",
};
type Person = { id:string; name:string; email:string; applications:number; job:string;
  reason:string; canInvite:boolean; recent:boolean; shortlistedApplicationId?: string | null };
type Page = { contacts:number; rows:Person[]; total:number; pending:number; ready:number };
type Preview = { recipients:{channel:"email"|"portal";id:string;name:string;email:string}[]; skipped:number; preview:string;
  subject:string; body:string; enabled:boolean };
type Result = {posted:number;sent:number; skipped:number; failed:number; uncertain:number};

async function request<T>(body:object, signal?:AbortSignal):Promise<T> {
  const response=await fetch("/api/workforce",{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal,
    cache:"no-store",
  });
  if(!response.ok) throw new Error("Unable to complete this request. Refresh the directory and check access.");
  return response.json();
}

export function TalentDirectory({
  children,
  unifiedRecruitmentEnabled = false,
}: {
  children: ReactNode;
  unifiedRecruitmentEnabled?: boolean;
}) {
  const [tab,setTab]=useState<Tab>("all");
  const [search,setSearch]=useState("");
  const [page,setPage]=useState(0);
  const [version,refresh]=useState(0);
  const [data,setData]=useState<Page>();
  const [contactCount,setContactCount]=useState<number>();
  const [selected,select]=useState<string[]>([]);
  const [preview,review]=useState<Preview>();
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [lastResult,setLastResult]=useState<{posted:number;sent:number;skipped:number;failed:number;uncertain:number}|null>(null);
  const [error,setError]=useState("");
  const [detectionByKey, setDetectionByKey] = useState<Record<string, WorkzoneAccountDetectionItem>>({});
  const detectionByKeyRef = useRef(detectionByKey);
  useEffect(() => {
    detectionByKeyRef.current = detectionByKey;
  }, [detectionByKey]);
  const [wzChecking, setWzChecking] = useState(false);
  const [wzRefreshingKeys, setWzRefreshingKeys] = useState<Record<string, boolean>>({});
  const [wzLookupAvailable, setWzLookupAvailable] = useState(true);
  const [wzLookupError, setWzLookupError] = useState<string | undefined>();
  const [wzCheckedAt, setWzCheckedAt] = useState<string | null>(null);
  const [wzFilter, setWzFilter] = useState<"all" | WorkzoneAccountStatus>("all");
  const [reviewItem, setReviewItem] = useState<{ item: WorkzoneAccountDetectionItem; applicationId: string | null } | null>(null);
  const [wzOnboardSelected, setWzOnboardSelected] = useState<string[]>([]);
  const [batchOnboardOpen, setBatchOnboardOpen] = useState(false);

  useEffect(()=>{
    if(tab==="available"||tab==="contacts") return;
    const controller=new AbortController();
    const timeout=setTimeout(()=>{
      request<Page>({op:"directory",pending:tab==="pending",page,search:search.trim()},controller.signal)
        .then(next=>{if(!controller.signal.aborted) {setData(next);setContactCount(next.contacts);}})
        .catch(()=>{if(!controller.signal.aborted) setError("Directory unavailable. Please refresh.");});
    },search?250:0);
    return ()=>{clearTimeout(timeout);controller.abort();};
  },[page,search,tab,version]);

  const runWorkzoneCheck = useCallback(
    async (mode: "auto" | "manual" | "batch", targetRows: Person[]) => {
      if (!unifiedRecruitmentEnabled || !targetRows.length) return;
      if (mode === "manual" && targetRows.length === 1) {
        setWzRefreshingKeys((prev) => ({ ...prev, [targetRows[0].id]: true }));
      } else {
        setWzChecking(true);
      }
      try {
        const res = await fetchWorkzoneAccountStatusesClient({
          source: "talent_bench",
          mode,
          targets: targetRows.map((r) => ({ key: r.id, applicantId: r.id, email: r.email })),
        });
        setDetectionByKey((prev) => {
          const next = { ...prev };
          for (const item of res.items) next[item.key] = item;
          detectionByKeyRef.current = next;
          return next;
        });
        setWzLookupAvailable(res.lookupAvailable);
        setWzLookupError(res.error);
        setWzCheckedAt(res.checkedAt);
        if (mode !== "manual") {
          setWzOnboardSelected((prev) =>
            prev.filter((id) => {
              const found = res.items.find((i) => i.key === id);
              return found ? found.status === "no_existing_account" && found.canOnboardNew : true;
            }),
          );
        }
      } finally {
        if (mode === "manual" && targetRows.length === 1) {
          setWzRefreshingKeys((prev) => {
            const next = { ...prev };
            delete next[targetRows[0].id];
            return next;
          });
        } else {
          setWzChecking(false);
        }
      }
    },
    [unifiedRecruitmentEnabled],
  );

  useEffect(() => {
    if (!unifiedRecruitmentEnabled || tab === "available" || tab === "contacts" || !data?.rows.length) return;
    const uncheckedRows = data.rows.filter((r) => !detectionByKeyRef.current[r.id]);
    if (!uncheckedRows.length) return;
    const timer = window.setTimeout(() => {
      void runWorkzoneCheck("auto", uncheckedRows);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [unifiedRecruitmentEnabled, tab, data?.rows, runWorkzoneCheck]);

  const detectionItems = useMemo(
    () =>
      (data?.rows ?? [])
        .map((r) => detectionByKey[r.id])
        .filter((v): v is WorkzoneAccountDetectionItem => Boolean(v)),
    [data?.rows, detectionByKey],
  );
  const wzCounts = useMemo(() => countWorkzoneStatuses(detectionItems), [detectionItems]);
  const visibleRows = useMemo(() => {
    const base = data?.rows ?? [];
    if (!unifiedRecruitmentEnabled || wzFilter === "all") return base;
    return base.filter((r) => detectionByKey[r.id]?.status === wzFilter);
  }, [data?.rows, unifiedRecruitmentEnabled, wzFilter, detectionByKey]);
  const noAccountRows = useMemo(() => {
    if (!unifiedRecruitmentEnabled || !wzLookupAvailable) return [];
    const safeKeys = new Set(selectOnboardableWithoutAccount(detectionItems).map((i) => i.key));
    return (data?.rows ?? []).filter((r) => safeKeys.has(r.id));
  }, [unifiedRecruitmentEnabled, wzLookupAvailable, detectionItems, data?.rows]);
  const onboardableApplicants = useMemo(
    () => noAccountRows.filter((r) => Boolean(r.shortlistedApplicationId)),
    [noAccountRows],
  );

  function clear() {
    setData(undefined); select([]); review(undefined); setError(""); setNotice(""); setLastResult(null);
    setWzOnboardSelected([]); setWzFilter("all");
  }
  function reset(next:Tab) {
    clear(); setTab(next); setSearch(""); setPage(0); refresh(n=>n+1);
  }
  const eligible=visibleRows.filter(r=>r.canInvite).map(r=>r.id);
  const total=data ? (tab==="all"?data.total:data.pending) : 0;
  const tabScopeText =
    tab === "all"
      ? "Viewing: All Careers applicants"
      : tab === "contacts"
        ? "Viewing: Recruiter contact roster"
        : tab === "available"
          ? "Viewing: Available opted-in talent"
          : "Viewing: Pending activation profiles";
  async function invite() {
    if (busy || !selected.length) return;
    setBusy(true); setError(""); setNotice(""); setLastResult(null);
    try {
      if(!preview) {
        review(await request<Preview>({op:"previewInvites",ids:selected}));
      } else {
        const r=await request<Result>({op:"sendInvites",ids:preview.recipients.map(r=>r.id),batch:crypto.randomUUID(),
          preview:preview.preview,confirmed:true});
        const totalSkipped = r.skipped + preview.skipped;
        clear(); refresh(v=>v+1);
        setLastResult({
          posted: r.posted,
          sent: r.sent,
          skipped: totalSkipped,
          failed: r.failed,
          uncertain: r.uncertain,
        });
      }
    } catch {
      setError(preview ? "Delivery could not be confirmed. Refresh and check recent invitations before retrying." :
        "Cannot load the invitation preview. Refresh and try again.");
      review(undefined);
    } finally {setBusy(false);}
  }
  const portalCount = preview ? preview.recipients.filter(r => r.channel === "portal").length : 0;
  const emailCount = preview ? preview.recipients.filter(r => r.channel === "email").length : 0;
  return <div className={styles.root}>
    <nav className={styles.tabs} aria-label="Talent views">
      {tabs.map(({id,label,icon:Icon})=><button type="button" key={id} disabled={busy}
        aria-pressed={tab===id} onClick={()=>reset(id)}>
        <Icon size={18} aria-hidden="true"/>{label}{id==="contacts"&&contactCount!==undefined?" ("+contactCount+")":""}
      </button>)}
    </nav>
    <p className={styles.note}><strong>{tabScopeText}</strong></p>
    {tab==="contacts" ? <BenchContacts request={request} onCount={setContactCount} busy={busy} setBusy={setBusy} workzoneDetectionEnabled={unifiedRecruitmentEnabled}/> : tab==="available" ? <>
      <p className={styles.note}>Search confirmed profiles for hours still available after Workzone commitments. Leave all fields blank to see everyone with capacity.</p>
      {children}
    </> : <>
      <div className={styles.toolbar}>
        <label className="field">
          <span>Search {tab==="all"?"applicants":"pending profiles"}</span>
          <input type="search" value={search} maxLength={120} disabled={busy||!!preview}
            placeholder="Name, email or latest role" onChange={e=>{
              clear();setPage(0);setSearch(e.target.value);
            }}/>
        </label>
        <button className="button secondary" disabled={busy||!!preview} onClick={()=>{clear();refresh(v=>v+1);}}>
          <RefreshCw size={16} aria-hidden="true"/> Refresh
        </button>
        <button className="button" disabled={busy||!selected.length||!!preview} onClick={()=>void invite()}>
          <Mail size={16} aria-hidden="true"/> Review invitations ({selected.length})
        </button>
      </div>
      {unifiedRecruitmentEnabled && data && (
        <WorkzoneStatusFilterBar
          counts={wzCounts}
          activeFilter={wzFilter}
          onFilterChange={setWzFilter}
          checking={wzChecking}
          lookupAvailable={wzLookupAvailable}
          lookupError={wzLookupError}
          checkedAt={wzCheckedAt}
          onBatchRefresh={() => void runWorkzoneCheck("batch", data.rows)}
          noAccountCount={onboardableApplicants.length}
          selectedCount={wzOnboardSelected.length}
          onSelectNoAccount={() => setWzOnboardSelected(onboardableApplicants.map((r) => r.id))}
          onClearSelection={() => setWzOnboardSelected([])}
          onBatchOnboard={() => setBatchOnboardOpen(true)}
          selectButtonLabel={`Select without existing account (${onboardableApplicants.length})`}
        />
      )}
      {error && <p role="alert" className="error-box">{error}</p>}
      {notice && <p role="status" className={styles.summary}>{notice}</p>}
      {lastResult && <div role="status" className="bulk-result-card">
        <strong>Invitation batch complete</strong>
        <p className="text-sm mt-1">
          <b>{lastResult.posted}</b> posted in Careers portal · <b>{lastResult.sent}</b> emailed ·{" "}
          <b>{lastResult.skipped}</b> skipped (duplicates, ineligible, or cooldown) ·{" "}
          <b>{lastResult.failed}</b> failed · <b>{lastResult.uncertain}</b> awaiting confirmation
        </p>
        {(lastResult.failed > 0 || lastResult.uncertain > 0) && (
          <p className="text-xs text-muted mt-1">
            Refresh the directory before retrying failed or unconfirmed items to avoid duplicate outreach.
          </p>
        )}
      </div>}
      {preview && <section className={styles.preview} aria-label="Invitation preview">
        <h2>Review invitations</h2>
        <p>
          <strong>{portalCount}</strong> Careers portal {portalCount === 1 ? "notice" : "notices"} ·{" "}
          <strong>{emailCount}</strong> individual {emailCount === 1 ? "email" : "emails"} ·{" "}
          <strong>{preview.skipped}</strong> skipped after eligibility checks.
          Portal notices appear only when the recipient signs in and expire after 30 days.
        </p>
        <ul>{preview.recipients.map(r=><li key={r.email}>{r.name} · {r.email} · <b>{r.channel==="portal"?"Careers portal only":"Individual email"}</b></li>)}</ul>
        {portalCount > 0 && <>
          <strong>Careers portal · {noticeTitle}</strong>
          <p>{noticeBody}</p>
        </>}
        {emailCount > 0 && <>
        <strong>Email · {preview.subject}</strong>
        <p style={{whiteSpace:"pre-line"}}>{preview.body}</p></>}
        {!preview.enabled && <p role="alert">Live delivery is disabled.</p>}
        <div className={styles.controls}>
          <button className="button secondary" disabled={busy} onClick={()=>review(undefined)}>Cancel</button>
          <button className="button" disabled={busy||!preview.enabled||!preview.recipients.length}
            onClick={()=>void invite()}>{busy?"Sending…":"Send "+preview.recipients.length+" invitation"+(preview.recipients.length===1?"":"s")}</button>
        </div>
      </section>}
      {!data && !error && <p role="status">Loading Careers applicants…</p>}
      {data && <>
        <div className={styles.summary}>
          <span><b>{data.total}</b> applicants</span><span><b>{data.ready}</b> confirmed</span>
          <span><b>{data.pending}</b> pending activation</span>
        </div>
        <p className={styles.note}>One row per Careers account. Select up to 20 per page. People renewing consent receive a notice inside Careers only. Email requires current consent. Invitations have a seven-day cooldown.</p>
        <details className={styles.share}>
          <summary>Share the opt-in link</summary>
          <p>Applicants can sign in, verify their email and confirm their own availability using this link. Sharing it gives no recruiter permissions.</p>
          <div className={styles.shareLink}>
            <code>https://careers.acesintelligence.xyz/talent</code>
            <button type="button" className="button secondary small" onClick={async()=>{
              try {
                await navigator.clipboard.writeText("https://careers.acesintelligence.xyz/talent");
                setNotice("Opt-in link copied.");
              } catch { setNotice("Select and copy the link shown below."); }
            }}>Copy link</button>
          </div>
        </details>
        <div className={styles.table}>
          <label className={styles.selectAll}>
            <input type="checkbox" disabled={!eligible.length||busy||!!preview}
              checked={!!eligible.length&&eligible.length===selected.length}
              onChange={e=>select(e.target.checked?eligible:[])}/>
            Select eligible for availability invite on this page ({eligible.length})
          </label>
          {unifiedRecruitmentEnabled && (
            <div className={styles.colHeader} aria-hidden="true">
              <span />
              <span>Applicant</span>
              <span>Role / Applications</span>
              <span>Talent Pool</span>
              <span>Workzone Account</span>
            </div>
          )}
          {!visibleRows.length && <p className={styles.empty}>{wzFilter!=="all"?"No applicants match this Workzone account status.":search?"No matching applicants.":tab==="pending"?"No applicants awaiting activation.":"No Careers applicants yet."}</p>}
          {visibleRows.map(r=>{
            const detection = detectionByKey[r.id];
            return <div key={r.id} className={`${styles.row} ${unifiedRecruitmentEnabled ? styles.rowWithWz : ""}`}>
              <input aria-label={"Select "+r.name+" "+r.email} type="checkbox" checked={selected.includes(r.id)}
                disabled={busy||!!preview||!r.canInvite} onChange={e=>select(e.target.checked?[...selected,r.id]:selected.filter(i=>i!==r.id))}/>
              <div><strong>{r.name}</strong><small>{r.email}</small></div>
              <div>{r.job||"Careers profile"}<small>{r.applications} application{r.applications===1?"":"s"}</small></div>
              <div><span className={styles.badge} data-ready={r.reason==="ready"}>{labels[r.reason]||"Review"}</span>
                {r.canInvite && <small>{r.reason==="renew"?"Portal invitation":"Email invitation"}</small>}
                {r.recent && <small>Recently invited</small>}</div>
              {unifiedRecruitmentEnabled && (
                <div>
                  <WorkzoneStatusBadge
                    item={detection}
                    loading={wzChecking}
                    refreshing={Boolean(wzRefreshingKeys[r.id])}
                    onRefresh={() => void runWorkzoneCheck("manual", [r])}
                    onReviewExisting={(item) =>
                      setReviewItem({ item, applicationId: r.shortlistedApplicationId ?? null })
                    }
                  />
                  {detection?.status === "no_existing_account" &&
                    detection.canOnboardNew &&
                    wzLookupAvailable &&
                    r.shortlistedApplicationId && (
                      <div className="mt-2">
                        <ReviewOnboardButton
                          canStart
                          applicantId={r.id}
                          applicantName={r.name}
                          applicationId={r.shortlistedApplicationId}
                          workzoneStatus={detection.status}
                          onDone={() => void runWorkzoneCheck("manual", [r])}
                        />
                      </div>
                    )}
                </div>
              )}
            </div>;
          })}
        </div>
        <div className={styles.controls}>
          <button className="button secondary small" disabled={busy||!!preview||!page}
            onClick={()=>{clear();setPage(page-1);}}>Previous</button>
          <span>Page {page+1} of {Math.max(1,Math.ceil(total/20))}</span>
          <button className="button secondary small" disabled={busy||!!preview||(page+1)*20>=total}
            onClick={()=>{clear();setPage(page+1);}}>Next</button>
        </div>
      </>}
    </>}

    {reviewItem && (
      <ReviewExistingAccountModal
        item={reviewItem.item}
        applicationId={reviewItem.applicationId}
        onClose={() => setReviewItem(null)}
        onUpdated={async () => {
          const target = data?.rows.find((r) => r.id === reviewItem.item.applicantId);
          if (target) await runWorkzoneCheck("manual", [target]);
        }}
      />
    )}

    {batchOnboardOpen && (
      <BatchReviewOnboardModal
        applicants={onboardableApplicants
          .filter((r) => wzOnboardSelected.includes(r.id))
          .map((r) => ({
            applicantId: r.id,
            applicantName: r.name,
            applicationId: r.shortlistedApplicationId ?? null,
          }))}
        onClose={() => setBatchOnboardOpen(false)}
        onDone={() => {
          setWzOnboardSelected([]);
          if (data?.rows.length) void runWorkzoneCheck("batch", data.rows);
        }}
      />
    )}
  </div>;
}
