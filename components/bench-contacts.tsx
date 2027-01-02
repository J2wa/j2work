"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Mail, RefreshCw } from "lucide-react";
import { ReviewExistingAccountModal } from "./review-existing-account-modal";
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

type Person = {
  email:string; name:string; role:string; domain:string; source:string;
  state:"accepted"|"sending"|"failed"|"uncertain"|null; status:string; warning:string;
};
type Preview = {
  recipients:Person[]; batch:string; expires:number; preview:string; skipped:number;
  subject:string; body:string; enabled:boolean;
};
type Props = {
  request:<T>(body:object,signal?:AbortSignal)=>Promise<T>;
  onCount:(count:number)=>void;
  setBusy:(busy:boolean)=>void;
  busy:boolean;
  workzoneDetectionEnabled?: boolean;
};
const pageSize=20;
const limit=100;

export function BenchContacts({request,onCount,setBusy,busy,workzoneDetectionEnabled=false}:Props) {
  const [rows,setRows]=useState<Person[]>();
  const [version,refresh]=useState(0);
  const [search,setSearch]=useState("");
  const [filter,setFilter]=useState("");
  const [page,setPage]=useState(0);
  const [selected,select]=useState<string[]>([]);
  const [preview,review]=useState<Preview>();
  const [approved,approve]=useState(false);
  const [notice,setNotice]=useState("");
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
  const [reviewItem, setReviewItem] = useState<WorkzoneAccountDetectionItem | null>(null);

  useEffect(()=>{
    const controller=new AbortController();
    request<{rows:Person[]}>({op:"contactList"},controller.signal).then(data=>{
      if(controller.signal.aborted) return;
      setRows(data.rows); onCount(data.rows.length);
    }).catch(()=>{if(!controller.signal.aborted) setError("Could not load contacts. Refresh to retry.");});
    return ()=>controller.abort();
  },[version,request,onCount]);

  const runWorkzoneCheck = useCallback(
    async (mode: "auto" | "manual" | "batch", targetRows: Person[]) => {
      if (!workzoneDetectionEnabled || !targetRows.length) return;
      if (mode === "manual" && targetRows.length === 1) {
        setWzRefreshingKeys((prev) => ({ ...prev, [targetRows[0].email]: true }));
      } else {
        setWzChecking(true);
      }
      try {
        const res = await fetchWorkzoneAccountStatusesClient({
          source: "recruiter_contacts",
          mode,
          targets: targetRows.map((r) => ({ key: r.email, email: r.email })),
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
      } finally {
        if (mode === "manual" && targetRows.length === 1) {
          setWzRefreshingKeys((prev) => {
            const next = { ...prev };
            delete next[targetRows[0].email];
            return next;
          });
        } else {
          setWzChecking(false);
        }
      }
    },
    [workzoneDetectionEnabled],
  );

  useEffect(() => {
    if (!workzoneDetectionEnabled || !rows?.length) return;
    const uncheckedRows = rows.filter((r) => !detectionByKeyRef.current[r.email]);
    if (!uncheckedRows.length) return;
    const timer = window.setTimeout(() => {
      void runWorkzoneCheck("auto", uncheckedRows);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [workzoneDetectionEnabled, rows, runWorkzoneCheck]);

  const query=search.toLowerCase().trim();
  const baseResults=(rows??[]).filter(r=>(!filter||r.source.includes(filter)) &&
    [r.name,r.email,r.role,r.domain].join(" ").toLowerCase().includes(query));
  const detectionItems = useMemo(
    () =>
      baseResults
        .map((r) => detectionByKey[r.email])
        .filter((v): v is WorkzoneAccountDetectionItem => Boolean(v)),
    [baseResults, detectionByKey],
  );
  const wzCounts = useMemo(() => countWorkzoneStatuses(detectionItems), [detectionItems]);
  const results = useMemo(() => {
    if (!workzoneDetectionEnabled || wzFilter === "all") return baseResults;
    return baseResults.filter((r) => detectionByKey[r.email]?.status === wzFilter);
  }, [baseResults, workzoneDetectionEnabled, wzFilter, detectionByKey]);
  const noAccountInviteable = useMemo(() => {
    const inviteable = baseResults.filter((r) => !r.state || r.state === "failed");
    if (!workzoneDetectionEnabled || !wzLookupAvailable) return [];
    const safeKeys = new Set(selectOnboardableWithoutAccount(detectionItems).map((i) => i.key));
    return inviteable.filter((r) => safeKeys.has(r.email)).map((r) => r.email);
  }, [baseResults, workzoneDetectionEnabled, wzLookupAvailable, detectionItems]);

  const available=results.filter(r=>{
    const unlocked = !r.state||r.state==="failed";
    if (!workzoneDetectionEnabled) return unlocked;
    return unlocked && detectionByKey[r.email]?.status === "no_existing_account";
  }).map(r=>r.email);
  const visible=results.slice(page*pageSize,(page+1)*pageSize);
  const pages=Math.max(1,Math.ceil(results.length/pageSize));
  const allSelected=!!available.length && available.length===selected.length;
  const flagged=preview?.recipients.filter(p=>p.warning||p.status==="Inactive").length??0;
  function resetSelection() {
    select([]); review(undefined); approve(false); setNotice(""); setError(""); setPage(0);
  }
  function reload() {resetSelection(); setRows(undefined); refresh(v=>v+1);}
  async function showPreview(){
    if(busy || !selected.length) return;
    setBusy(true);setError("");setNotice("");approve(false);
    try {
      review(await request<Preview>({op:"contactPreview",emails:selected}));
    } catch { setError("No invitations sent. Refresh the contacts and try the preview again."); }
    finally {setBusy(false);}
  }
  async function deliver(){
    if(!preview?.enabled||!approved||busy||!preview.recipients.length) return;
    if(Date.now()>=preview.expires){review(undefined);approve(false);setError("Review expired. Preview the selection again.");return;}
    setBusy(true);
    try {
      const result=await request<{count:number;state:string}>({
        op:"contactSend", emails:preview.recipients.map(r=>r.email),
        batch:preview.batch,expires:preview.expires,preview:preview.preview,
        permissionConfirmed:true,confirmed:true,
      });
      reload();
      setNotice(result.state==="accepted"?result.count+" invitations accepted for delivery.":
        result.state==="failed"?"The email service rejected the batch. Check delivery settings.":
        "Delivery is unconfirmed. Check email history before taking further action.");
    } catch {
      reload();
      setError("The selection changed or delivery could not be confirmed. Check invitation status before retrying.");
    } finally {setBusy(false);}
  }
  return <>
    <p className={styles.note}>Private contacts without a Careers account. Inviting someone lets them register and choose whether to join the talent pool. Leads availability is separate from confirmed availability.</p>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert" className="error-box">{error}</p>}
    {preview ? <section className={styles.preview} aria-label="Bulk invitation preview">
      <h2>Review {preview.recipients.length} Careers invitations</h2>
      <p>Each contact will receive a separate email. {preview.skipped} skipped after rechecking accounts and prior invitations. This review expires in 10 minutes.</p>
      {!!flagged && <p className="font-semibold text-[var(--warning)]">{flagged} selected contacts have review notes or an inactive Leads status. Check these before sending.</p>}
      <ul>{preview.recipients.map(p=><li key={p.email} className="py-1">{p.name} · {p.email}
        {p.status==="Inactive" && <strong> · Inactive in Leads</strong>}
        {p.warning && <small className="block">{p.warning}</small>}</li>)}</ul>
      <strong>{preview.subject}</strong>
      <p style={{whiteSpace:"pre-line"}}>{preview.body}</p>
      {!preview.enabled && <p role="status">Email delivery is disabled. You can still review this selection.</p>}
      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-1" checked={approved} disabled={busy||!preview.enabled||!preview.recipients.length}
          onChange={e=>approve(e.target.checked)}/>
        I have checked the recipients and have permission to email each person this invitation.
      </label>
      <div className={styles.controls}>
        <button className="button secondary" type="button" disabled={busy} onClick={()=>{review(undefined);approve(false);}}>Back to contacts</button>
        <button className="button" type="button" disabled={busy||!approved||!preview.enabled||!preview.recipients.length}
          onClick={()=>void deliver()}>{busy?"Sending…":"Send "+preview.recipients.length+" email invitation"+(preview.recipients.length===1?"":"s")}</button>
      </div>
    </section> : <>
      <div className={styles.toolbar}>
        <label className="field"><span>Search recruiter contacts</span>
          <input type="search" value={search} placeholder="Name, email, role or domain" disabled={busy}
            onChange={e=>{resetSelection();setSearch(e.target.value);}}/>
        </label>
        <label className="field"><span>Source</span>
          <select value={filter} disabled={busy} onChange={e=>{resetSelection();setFilter(e.target.value);}}>
            <option value="">All sources</option><option>Leads</option><option>Email</option>
          </select>
        </label>
        <button type="button" className="button secondary" disabled={busy} onClick={reload}><RefreshCw size={16}/>Refresh</button>
        <button type="button" className="button" disabled={busy||!selected.length} onClick={()=>void showPreview()}>
          <Mail size={16}/>Review bulk invitations ({selected.length})
        </button>
      </div>
      {workzoneDetectionEnabled && rows && (
        <WorkzoneStatusFilterBar
          counts={wzCounts}
          activeFilter={wzFilter}
          onFilterChange={(next) => { resetSelection(); setWzFilter(next); }}
          checking={wzChecking}
          lookupAvailable={wzLookupAvailable}
          lookupError={wzLookupError}
          checkedAt={wzCheckedAt}
          onBatchRefresh={() => void runWorkzoneCheck("batch", baseResults)}
          noAccountCount={noAccountInviteable.length}
          selectedCount={selected.length}
          onSelectNoAccount={() => select(noAccountInviteable.slice(0, limit))}
          onClearSelection={() => select([])}
          selectButtonLabel={`Select contacts without existing account (${noAccountInviteable.length})`}
        />
      )}
      {!rows && !error && <p role="status">Loading recruiter contacts…</p>}
      {rows && <>
        <div className={styles.summary}>
          <span><b>{results.length}</b> contacts</span>
          <span><b>{selected.length}</b> selected</span>
          <span><b>{results.filter(r=>r.state==="accepted").length}</b> invited</span>
        </div>
        <p className={styles.note}>Select across pages, up to 100 contacts. Changing the search or source clears the selection. Previewing sends nothing.</p>
        <div className={styles.table}>
          <label className={styles.selectAll}>
            <input type="checkbox" checked={allSelected} disabled={busy||!available.length||available.length>limit}
              onChange={e=>select(e.target.checked?available:[])}/>
            Select all {available.length} matching contacts across pages
          </label>
          {workzoneDetectionEnabled && (
            <div className={styles.colHeader} aria-hidden="true">
              <span />
              <span>Contact</span>
              <span>Role / Source</span>
              <span>Careers Invite</span>
              <span>Workzone Account</span>
            </div>
          )}
          {available.length>limit && <p className={styles.empty}>Narrow your search or select up to 100 individually.</p>}
          {!visible.length && <p className={styles.empty}>No matching recruiter contacts.</p>}
          {visible.map(r=>{
            const detection = detectionByKey[r.email];
            const chosen=selected.includes(r.email);
            const locked=!!r.state&&r.state!=="failed";
            const wzLocked = workzoneDetectionEnabled && detection?.status !== "no_existing_account";
            return <div key={r.email} className={`${styles.row} ${workzoneDetectionEnabled ? styles.rowWithWz : ""}`}>
              <input type="checkbox" aria-label={"Select "+r.name+" "+r.email} checked={chosen}
                disabled={busy||locked||wzLocked||(!chosen&&selected.length>=limit)}
                onChange={e=>select(e.target.checked?[...selected,r.email]:selected.filter(v=>v!==r.email))}/>
              <div><strong>{r.name}</strong><small>{r.email}</small></div>
              <div>{r.role}<small>{[r.domain,r.source].filter(Boolean).join(" · ")}</small></div>
              <div><span className={styles.badge}>{r.state==="accepted"?"Invited":r.state==="failed"?"Send failed":locked?"Check delivery":"Not invited"}</span>
                {r.status==="Inactive"&&<small>Inactive in Leads</small>}{r.warning&&<small>Needs review</small>}</div>
              {workzoneDetectionEnabled && (
                <div>
                  <WorkzoneStatusBadge
                    item={detection}
                    loading={wzChecking}
                    refreshing={Boolean(wzRefreshingKeys[r.email])}
                    onRefresh={() => void runWorkzoneCheck("manual", [r])}
                    onReviewExisting={(item) => setReviewItem(item)}
                  />
                </div>
              )}
            </div>;
          })}
        </div>
        <div className={styles.controls}>
          <button className="button small secondary" disabled={busy||!selected.length} type="button" onClick={()=>select([])}>Clear selection</button>
          <button className="button small secondary" disabled={busy||page===0} type="button" onClick={()=>setPage(page-1)}>Previous</button>
          <span>Page {page+1} of {pages}</span>
          <button className="button small secondary" disabled={busy||page+1>=pages} type="button" onClick={()=>setPage(page+1)}>Next</button>
        </div>
      </>}
    </>}
    {reviewItem && (
      <ReviewExistingAccountModal
        item={reviewItem}
        onClose={() => setReviewItem(null)}
        onUpdated={async () => {
          const target = rows?.find((r) => r.email === reviewItem.key);
          if (target) await runWorkzoneCheck("manual", [target]);
        }}
      />
    )}
  </>;
}
