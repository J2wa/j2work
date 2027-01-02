"use client";
import { trackDiscovery } from "@/lib/analytics-client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  MapPin,
  ChevronDown,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { CalibrationDomain } from "@/lib/calibration-catalog";
import {
  extractLanguages,
  extractWorkType,
  formatCompensationSummary,
  isSupplierOpportunity,
} from "@/lib/role-metadata";
import { formatRoleLabel } from "@/lib/role-display";
import { BOARD_RETURN_STORAGE_KEY } from "./back-to-roles-link";
import { RoleRow, type ListedJob } from "./role-row";
import { LandingHeroPanel } from "./landing-hero-panel";
import { locations, roleMatches, mixFamilies } from "@/lib/role-discovery";
import { requiredVariety } from "@/lib/verification/projects";
import { toast } from "sonner";
import styles from "./job-board.module.css";

type SortMode = "featured" | "newest" | "rate";
type AudienceMode = "roles" | "organizations";

export function JobBoard({
  jobs,
  appliedIds,
  recommendedIds = [],
  appliedByJobId = {},
  passedDomains = [],
  cardRevision = "",
  userId = null,
  signedIn,
  resumeReady,
  resumeName,
  home,
  theme = "light",
}: {
  jobs: ListedJob[];
  appliedIds: string[];
  recommendedIds?: string[];
  appliedByJobId?: Record<string, string>;
  passedDomains?: CalibrationDomain[];
  cardRevision?: string;
  userId?: string | null;
  signedIn: boolean;
  resumeReady: boolean;
  resumeName?: string;
  home: boolean;
  theme?: "light" | "dark";
}) {
  const [audience, setAudience] = useState<AudienceMode>("roles");
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState("");
  const [country, setCountry] = useState("");
  const [workType, setWorkType] = useState("");
  const [department, setDepartment] = useState("");
  const [setting, setSetting] = useState("");
  const [sort, setSort] = useState<SortMode>("featured");
  const [list, setList] = useState(true);
  const [setup, setSetup] = useState("");
  const [scope, setScope] = useState("");
  const [alertSince, setAlertSince] = useState<number | null>(null);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const storageKey = "aces-saved-roles:" + (userId ?? "guest");
  const alertKey = "aces-new-matches:" + userId;
  function updateAlerts(timestamp: number | null) {
    try {
      if (timestamp === null) localStorage.removeItem(alertKey);
      else localStorage.setItem(alertKey, String(timestamp));
      setAlertSince(timestamp);
      toast.success(
        timestamp
          ? "New matches will appear here on your next visit."
          : "Browser alerts turned off.",
      );
    } catch {
      toast.error("Browser storage is unavailable.");
    }
  }
  const heading = useRef<HTMLHeadingElement>(null);
  const focusResults = () => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start", behavior: "instant" });
  };
  function save(job: ListedJob) {
    const remove = bookmarks.includes(job.id);
    const next = remove
      ? bookmarks.filter((id) => id !== job.id)
      : [...bookmarks, job.id];
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      toast.error(
        "Browser storage is unavailable. Allow storage to save roles.",
      );
      return;
    }
    setBookmarks(next);
    toast.success(
      remove ? "Role removed from saved jobs" : "Role saved in this browser",
    );
    if (remove && scope === "saved") focusResults();
  }
  const [expanded, setExpanded] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const scrollRestoredRef = useRef(false);

  const { individualRoles, partnerOpportunities } = useMemo(() => {
    const individual: ListedJob[] = [];
    const partners: ListedJob[] = [];
    for (const job of jobs) {
      if (isSupplierOpportunity(job)) partners.push(job);
      else individual.push(job);
    }
    return { individualRoles: individual, partnerOpportunities: partners };
  }, [jobs]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextAudience = params.get("audience");
    const nextQ = params.get("q") ?? "";
    const nextLang = params.get("language") ?? "";
    const nextCountry = params.get("country") ?? "";
    const nextRole = params.get("role") ?? "";
    const nextDept = params.get("department") ?? "";
    const nextSetting = params.get("setting") ?? "";
    const nextSort = params.get("sort");
    const nextView = params.get("view");
    const nextAll = params.get("all");

    const timer = window.setTimeout(() => {
      if (nextAudience === "organizations" && partnerOpportunities.length > 0) {
        setAudience("organizations");
      }
      if (nextQ) setQuery(nextQ);
      if (nextLang) setLanguage(nextLang);
      if (nextCountry && nextCountry !== "Remote") setCountry(nextCountry);
      setSetup(
        nextCountry === "Remote" ? "remote" : (params.get("setup") ?? ""),
      );
      const filter = params.get("show");
      if (filter === "saved" || (filter === "recommended" && signedIn))
        setScope(filter);
      try {
        const since = Number(localStorage.getItem(alertKey));
        setAlertSince(signedIn && since > 0 ? since : null);
        const stored = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
        setBookmarks(
          Array.isArray(stored)
            ? stored.filter((id) => typeof id === "string")
            : [],
        );
      } catch {
        setBookmarks([]);
      }
      if (nextRole) setWorkType(nextRole);
      if (nextDept) setDepartment(nextDept);
      if (nextSetting) setSetting(nextSetting);
      if (
        nextSort === "newest" ||
        nextSort === "rate" ||
        nextSort === "featured"
      ) {
        setSort(nextSort);
      }
      if (nextView === "grid") setList(false);
      else if (nextView === "list") setList(true);
      else if (window.matchMedia("(max-width: 660px)").matches) setList(true);
      if (nextAll === "1") setExpanded(true);
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [partnerOpportunities.length, storageKey, signedIn, alertKey]);

  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams(window.location.search);
    const entries: Array<[string, string]> = [
      ["audience", audience === "organizations" ? "organizations" : ""],
      ["q", query.trim()],
      ["language", language],
      ["country", country],
      ["role", workType],
      ["department", department],
      ["setting", setting],
      ["setup", setup],
      ["show", scope],
      ["sort", sort === "featured" ? "" : sort],
      ["view", list ? "" : "grid"],
      ["all", home && expanded ? "1" : ""],
    ];
    for (const [k, v] of entries) {
      if (v) params.set(k, v);
      else params.delete(k);
    }
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", nextUrl);
  }, [
    hydrated,
    setup,
    scope,
    home,
    audience,
    query,
    language,
    country,
    workType,
    department,
    setting,
    sort,
    list,
    expanded,
  ]);

  useEffect(() => {
    if (!hydrated || scrollRestoredRef.current) return;
    scrollRestoredRef.current = true;
    try {
      const raw = sessionStorage.getItem(BOARD_RETURN_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        url?: string;
        scrollY?: number;
        ts?: number;
      };
      const current = `${window.location.pathname}${window.location.search}`;
      if (
        saved &&
        saved.url === current &&
        typeof saved.scrollY === "number" &&
        typeof saved.ts === "number" &&
        Date.now() - saved.ts < 30 * 60 * 1000
      ) {
        const y = saved.scrollY;
        sessionStorage.removeItem(BOARD_RETURN_STORAGE_KEY);
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: y, behavior: "instant" });
        });
      }
    } catch {
      // Ignore storage access errors.
    }
  }, [hydrated]);

  const firstOpened = useRef(false);
  const started = useRef<number | null>(null);
  useEffect(() => {
    started.current = performance.now();
  }, []);
  function rememberBoardState() {
    if (!firstOpened.current && started.current !== null) {
      firstOpened.current = true;
      const elapsed = Math.round(performance.now() - started.current);
      if (elapsed <= 1800000) trackDiscovery("first_open", elapsed);
    }
    try {
      sessionStorage.setItem(
        BOARD_RETURN_STORAGE_KEY,
        JSON.stringify({
          url: `${window.location.pathname}${window.location.search}`,
          scrollY: window.scrollY,
          ts: Date.now(),
        }),
      );
    } catch {
      // Ignore storage errors.
    }
  }

  const audienceJobs =
    audience === "organizations" ? partnerOpportunities : individualRoles;

  const hourly = audienceJobs.filter(
    (j) => formatCompensationSummary(j).hasHourlyRate,
  );
  const rateCurrency = hourly.every((j) => j.hourlyRateUsdCents != null)
    ? "USD"
    : hourly.every((j) => j.hourlyRatePhpCents != null)
      ? "PHP"
      : null;
  const hasHourlyRates = hourly.length >= 2 && rateCurrency !== null;
  function maxRateScore(j: ListedJob) {
    return rateCurrency === "USD"
      ? (j.hourlyRateUsdMaxCents ?? j.hourlyRateUsdCents ?? 0)
      : (j.hourlyRatePhpMaxCents ?? j.hourlyRatePhpCents ?? 0);
  }

  const effectiveSort: SortMode =
    sort === "rate" && !hasHourlyRates ? "featured" : sort;

  const options = useMemo(() => {
    const languages = new Set<string>();
    const countries = new Set<string>();
    const workTypes = new Set<string>();
    const settings = new Set<string>();

    for (const job of audienceJobs) {
      for (const lang of extractLanguages(job)) languages.add(lang);
      for (const country of locations(job)) countries.add(country);
      const wt = extractWorkType(job);
      if (wt) workTypes.add(wt);
      if (job.workSetting) settings.add(job.workSetting);
    }

    return {
      languages: [...languages].sort(),
      countries: [...countries].sort(),
      workTypes: [...workTypes].sort(),
      settings: [...settings].sort(),
    };
  }, [audienceJobs]);

  const search = query.trim().toLowerCase();

  const matchesSearch = (j: ListedJob) => roleMatches(j, search);
  const savedCount = audienceJobs.filter((j) =>
    bookmarks.includes(j.id),
  ).length;
  const suggested = audienceJobs.filter((j) => recommendedIds.includes(j.id));
  const newMatches = suggested.filter(
    (job) =>
      alertSince !== null && new Date(job.createdAt).getTime() > alertSince,
  );
  const sorted = audienceJobs
    .filter(
      (j) =>
        matchesSearch(j) &&
        (!language || extractLanguages(j).includes(language)) &&
        (!country ||
          locations(j).includes(country) ||
          locations(j).includes("Global")) &&
        (!setup || (setup === "remote" ? j.remote : !j.remote)) &&
        (scope === "saved"
          ? bookmarks.includes(j.id)
          : scope === "recommended"
            ? recommendedIds.includes(j.id)
            : true) &&
        (!workType ||
          extractWorkType(j) === workType ||
          j.roleType === workType) &&
        (!department || j.department === department) &&
        (!setting || j.workSetting === setting),
    )
    .sort((a, b) => {
      if (effectiveSort === "newest") {
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }
      if (effectiveSort === "rate") {
        return maxRateScore(b) - maxRateScore(a);
      }
      if (a.isUrgent !== b.isUrgent) {
        return Number(b.isUrgent) - Number(a.isUrgent);
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const filtered = effectiveSort === "featured" ? mixFamilies(sorted) : sorted;
  const matchingPartnerCount =
    audience === "roles" && search
      ? partnerOpportunities.filter(matchesSearch).length
      : 0;

  const filterControls = [
    {
      id: "filter-language",
      label: "Language",
      srLabel: "Filter by language",
      value: language,
      options: options.languages.map((l) => ({ value: l, label: l })),
      change: setLanguage,
    },
    {
      id: "filter-setup",
      label: "Work setup",
      srLabel: "Filter by work setup",
      value: setup,
      options: [
        { value: "remote", label: "Remote" },
        { value: "site", label: "On site" },
      ].filter((opt) =>
        audienceJobs.some((j) => j.remote === (opt.value === "remote")),
      ),
      change: setSetup,
    },
    {
      id: "filter-work-type",
      label: "Work type",
      srLabel: "Filter by type of work",
      value: workType,
      options: options.workTypes.map((wt) => ({ value: wt, label: wt })),
      change: setWorkType,
    },
    {
      id: "filter-work-setting",
      label: "Schedule",
      srLabel: "Filter by work setting",
      value: setting,
      options: options.settings.map((s) => ({
        value: s,
        label: formatRoleLabel(s),
      })),
      change: setSetting,
    },
  ].filter(
    (f) =>
      f.options.length >= (f.id === "filter-setup" ? 1 : 2) || Boolean(f.value),
  );

  const active =
    filterControls.filter((f) => f.value).length +
    (department ? 1 : 0) +
    (country ? 1 : 0) +
    (scope ? 1 : 0) +
    (effectiveSort !== "featured" ? 1 : 0);
  const hasFilters = Boolean(query.trim() || active);
  const compact = home && !expanded && !hasFilters && audience === "roles";
  const varieties = compact
    ? filtered.filter((j) => requiredVariety(j.id))
    : [];
  const preview = filtered.filter(
    (j) => !requiredVariety(j.id) || j === varieties[0] || !compact,
  );
  const visible = compact ? preview.slice(0, 3) : filtered;
  const firstNew = filtered.find((j) => !visible.includes(j));
  const shortcuts = [
    ...new Set([
      ...options.languages.filter((l) =>
        ["Tagalog", "Taglish", "English"].includes(l),
      ),
      ...options.workTypes,
    ]),
  ]
    .filter((term) => audienceJobs.some((j) => roleMatches(j, term)))
    .slice(0, 6);
  const Heading = home ? "h2" : "h1";
  const remaining = filtered.length - visible.length;

  function clear() {
    setQuery("");
    setLanguage("");
    setCountry("");
    setWorkType("");
    setDepartment("");
    setScope("");
    setSetup("");
    setSetting("");
    setSort("featured");
    document.getElementById("job-search")?.focus();
  }

  function switchAudience() {
    clear();
    setAudience(audience === "roles" ? "organizations" : "roles");
    setExpanded(false);
    focusResults();
  }
  function renderRole(job: ListedJob) {
    return (
      <RoleRow
        key={job.id}
        job={job}
        heading={home ? "h3" : "h2"}
        applied={appliedIds.includes(job.id)}
        applicationId={appliedByJobId[job.id] ?? null}
        signedIn={signedIn}
        resumeReady={resumeReady}
        resumeName={resumeName}
        userId={userId}
        passedDomains={passedDomains}
        cardRevision={cardRevision}
        showThumbnail={!list}
        onOpenRole={rememberBoardState}
        saved={bookmarks.includes(job.id)}
        onSave={() => save(job)}
        related={
          job === varieties[0] && varieties.length > 1 ? (
            <details className={styles.variants}>
              <summary>
                Explore all {varieties.length} English varieties
              </summary>
              {varieties.map((v) => (
                <a
                  key={v.id}
                  href={`/careers/jobs/${v.id}`}
                  onClick={rememberBoardState}
                >
                  {requiredVariety(v.id)} →
                </a>
              ))}
            </details>
          ) : null
        }
      />
    );
  }
  const searchForm = (
    <form
      className={styles.find}
      role="search"
      aria-label="Open roles"
      action="/careers"
      onSubmit={(e) => {
        e.preventDefault();
        trackDiscovery(filtered.length ? "search" : "empty_search");
        setExpanded(true);
        focusResults();
      }}
    >
      <label>
        <Search size={22} aria-hidden="true" />
        <span className="sr-only">Search roles, languages or skills</span>
        <input
          id="job-search"
          type="search"
          name="q"
          list="role-suggestions"
          placeholder="Search by role, language or skill"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <datalist id="role-suggestions">
          {shortcuts.map((term) => (
            <option key={term} value={term} />
          ))}
        </datalist>
      </label>
      <label>
        <MapPin size={20} aria-hidden="true" />
        <span className="sr-only">Filter by eligible location</span>
        <select
          id="filter-country"
          name="country"
          value={country}
          onChange={(e) => setCountry(e.target.value)}
        >
          <option value="">All locations</option>
          {options.countries.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </label>
      <button type="submit">
        Search {audience === "roles" ? "roles" : "inquiries"}
      </button>
    </form>
  );
  return (
    <div className={styles.board} data-board-theme={theme}>
      {home && <LandingHeroPanel>{searchForm}</LandingHeroPanel>}
      <section
        className={home ? `shell ${styles.resultsArea}` : styles.directory}
        aria-labelledby="open-roles"
      >
        <div className={styles.title}>
          <Heading id="open-roles" tabIndex={-1} ref={heading}>
            {audience === "organizations" ? "For organizations" : "Open roles"}
          </Heading>
          <span className={styles.count} role="status" aria-atomic="true">
            {filtered.length}
            <span className="sr-only">
              {" "}
              {audience === "roles" ? "roles" : "inquiries"}{" "}
              {hasFilters ? "matching your filters" : "available"}
            </span>
          </span>
          <div className={styles.tools}>
            {suggested.length > 0 && (
              <button
                type="button"
                aria-pressed={scope === "recommended"}
                onClick={() =>
                  setScope(scope === "recommended" ? "" : "recommended")
                }
              >
                For you ({suggested.length})
                {newMatches.length ? ` · ${newMatches.length} new` : ""}
              </button>
            )}
            <button
              type="button"
              aria-pressed={scope === "saved"}
              onClick={() => setScope(scope === "saved" ? "" : "saved")}
            >
              <Bookmark size={17} aria-hidden="true" />
              Saved ({savedCount})
            </button>
            {partnerOpportunities.length > 0 && (
              <button type="button" onClick={switchAudience}>
                {audience === "roles" ? "For organizations" : "Open roles"}{" "}
                <ArrowUpRight size={17} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        {!home && searchForm}
        <div className={styles.search}>
          <button
            type="button"
            className={styles.toggle}
            aria-expanded={filtersOpen}
            aria-controls="role-filters"
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            <SlidersHorizontal size={17} aria-hidden="true" />
            Filters {active > 0 ? `(${active})` : ""}
          </button>
          <div
            id="role-filters"
            className={styles.filters}
            data-open={filtersOpen}
          >
            {filterControls.map(
              ({ id, label, srLabel, value, options: opts, change }) => (
                <label key={id}>
                  <span className="sr-only">{srLabel}</span>
                  <select
                    id={id}
                    value={value}
                    onChange={(e) => change(e.target.value)}
                  >
                    <option value="">{label}</option>
                    {opts.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden="true" />
                </label>
              ),
            )}
            <label key="sort">
              <span className="sr-only">Sort roles</span>
              <select
                id="role-sort"
                value={effectiveSort}
                onChange={(e) => setSort(e.target.value as SortMode)}
              >
                <option value="featured">Sort by: Featured</option>
                <option value="newest">Newest first</option>
                {hasHourlyRates && (
                  <option value="rate">Highest hourly rate</option>
                )}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </label>
          </div>
          <div
            className={styles.switcher}
            role="group"
            aria-label="Results layout"
          >
            <button
              type="button"
              aria-label="Grid view"
              aria-pressed={!list}
              onClick={() => setList(false)}
            >
              <LayoutGrid size={18} />
            </button>
            <button
              type="button"
              aria-label="List view"
              aria-pressed={list}
              onClick={() => setList(true)}
            >
              <List size={19} />
            </button>
          </div>
        </div>
        {scope === "saved" && (
          <p className={styles.help}>
            Saved in this browser. Only active roles are shown.
          </p>
        )}
        {scope === "recommended" && (
          <p className={styles.help}>
            Based on your expertise and invitations.{" "}
            <a href="/careers/expertise">Manage expertise</a>
          </p>
        )}
        {hasFilters && (
          <div className={styles.activeFiltersBar}>
            <div className={styles.results}>
              <span>
                {filtered.length} of {audienceJobs.length} match
              </span>
              <button type="button" className="text-link" onClick={clear}>
                <X size={15} aria-hidden="true" />
                Clear all
              </button>
            </div>
            <ul className={styles.filterTags} aria-label="Active filters">
              {query.trim() ? (
                <li>
                  <button
                    type="button"
                    className={styles.filterTag}
                    aria-label={`Remove search query ${query.trim()}`}
                    onClick={() => setQuery("")}
                  >
                    Search: {query.trim()} <X size={14} aria-hidden="true" />
                  </button>
                </li>
              ) : null}
              {language ? (
                <li>
                  <button
                    type="button"
                    className={styles.filterTag}
                    aria-label={`Remove language filter ${language}`}
                    onClick={() => setLanguage("")}
                  >
                    Language: {language} <X size={14} aria-hidden="true" />
                  </button>
                </li>
              ) : null}
              {country ? (
                <li>
                  <button
                    type="button"
                    className={styles.filterTag}
                    aria-label={`Remove location filter ${country}`}
                    onClick={() => setCountry("")}
                  >
                    Location: {country} <X size={14} aria-hidden="true" />
                  </button>
                </li>
              ) : null}
              {workType ? (
                <li>
                  <button
                    type="button"
                    className={styles.filterTag}
                    aria-label={`Remove work type filter ${workType}`}
                    onClick={() => setWorkType("")}
                  >
                    Type: {workType} <X size={14} aria-hidden="true" />
                  </button>
                </li>
              ) : null}
              {department ? (
                <li>
                  <button
                    type="button"
                    className={styles.filterTag}
                    aria-label={`Remove department filter ${department}`}
                    onClick={() => setDepartment("")}
                  >
                    Department: {formatRoleLabel(department)}{" "}
                    <X size={14} aria-hidden="true" />
                  </button>
                </li>
              ) : null}
              {setup && (
                <li>
                  <button
                    type="button"
                    className={styles.filterTag}
                    onClick={() => setSetup("")}
                  >
                    {setup === "remote" ? "Remote" : "On site"}{" "}
                    <X size={15} aria-hidden="true" />
                  </button>
                </li>
              )}
              {setting ? (
                <li>
                  <button
                    type="button"
                    className={styles.filterTag}
                    aria-label={`Remove work setting filter ${formatRoleLabel(setting)}`}
                    onClick={() => setSetting("")}
                  >
                    Setting: {formatRoleLabel(setting)}{" "}
                    <X size={14} aria-hidden="true" />
                  </button>
                </li>
              ) : null}
              {effectiveSort !== "featured" ? (
                <li>
                  <button
                    type="button"
                    className={styles.filterTag}
                    aria-label="Reset sort order to Featured"
                    onClick={() => setSort("featured")}
                  >
                    Sort:{" "}
                    {effectiveSort === "newest"
                      ? "Newest first"
                      : "Highest hourly rate"}{" "}
                    <X size={14} aria-hidden="true" />
                  </button>
                </li>
              ) : null}
            </ul>
          </div>
        )}

        {matchingPartnerCount > 0 && (
          <p className={styles.partnerHint}>
            Looking for licensing or supplier partnerships?{" "}
            <button
              type="button"
              className="text-link"
              onClick={() => {
                setAudience("organizations");
                setScope("");
                focusResults();
              }}
            >
              View {matchingPartnerCount} matching{" "}
              {matchingPartnerCount === 1 ? "inquiry" : "inquiries"} for
              organizations <ArrowRight size={15} aria-hidden="true" />
            </button>
          </p>
        )}

        {visible.length ? (
          <ul className={styles.jobs} data-list={list} role="list">
            {visible.map(renderRole)}
          </ul>
        ) : (
          <div className="empty-roles">
            <p>
              {scope === "saved" && !savedCount
                ? "Use the bookmark on a role to save it here."
                : hasFilters
                  ? "No roles match your current search and filters. Try removing a filter or using a broader keyword."
                  : audience === "organizations"
                    ? "There are no supplier or licensing inquiries open right now."
                    : "There are no open roles right now."}
            </p>
            <div className="flex flex-wrap justify-center gap-3 mt-2">
              {hasFilters ? (
                <button
                  type="button"
                  className="button secondary small"
                  onClick={clear}
                >
                  Clear all filters
                </button>
              ) : null}
              {audience === "organizations" && individualRoles.length > 0 ? (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setAudience("roles")}
                >
                  Browse open roles <ArrowRight size={16} aria-hidden="true" />
                </button>
              ) : (
                <a className="text-link" href="/talent-pool">
                  Join the talent pool (optional){" "}
                  <ArrowRight size={16} aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        )}

        {remaining > 0 && (
          <button
            className={`button secondary ${styles.more}`}
            type="button"
            onClick={() => {
              setExpanded(true);
              requestAnimationFrame(() =>
                document.getElementById("role-" + firstNew?.id)?.focus(),
              );
            }}
          >
            View all {filtered.length} roles{" "}
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        )}

        {!home && visible.length > 0 && audience === "roles" && (
          <p className={styles.invite}>
            Don’t see your field?{" "}
            <a href="/talent-pool" className="text-link">
              Join the talent pool <ArrowRight size={15} aria-hidden="true" />
            </a>
          </p>
        )}
        {home &&
          audience === "roles" &&
          !hasFilters &&
          shortcuts.length > 0 && (
            <div className={styles.suggestions}>
              <strong>Browse by skill</strong>
              {shortcuts.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    trackDiscovery("shortcut");
                    setQuery(term);
                    focusResults();
                  }}
                >
                  {term} (
                  {audienceJobs.filter((j) => roleMatches(j, term)).length})
                </button>
              ))}
            </div>
          )}
        {signedIn && audience === "roles" && (
          <details className={styles.alerts}>
            <summary>
              Job alerts {alertSince ? "· On in this browser" : ""}
            </summary>
            <p>
              Show new roles matching your expertise when you return to this
              browser. You can turn this off at any time.
            </p>
            {newMatches.map((j) => (
              <a
                key={j.id}
                href={`/careers/jobs/${j.id}`}
                onClick={rememberBoardState}
              >
                {j.title} →
              </a>
            ))}
            {newMatches.length > 0 && (
              <button type="button" onClick={() => updateAlerts(Date.now())}>
                Mark as seen
              </button>
            )}
            <button
              type="button"
              onClick={() => updateAlerts(alertSince ? null : Date.now())}
            >
              {alertSince
                ? "Turn off browser alerts"
                : "Turn on browser alerts"}
            </button>
            <a href="/careers/profile#talent-pool-consent">
              Manage email invitations separately →
            </a>
          </details>
        )}
        {home && (
          <div className={styles.follow}>
            {!signedIn && <a href="/talent-pool">Get job alerts</a>}
            {signedIn && (
              <>
                <a href="/careers/profile">Profile progress</a>
                <a href="/careers/applications">Track applications</a>
                <a href="/careers/verification">Verification status</a>
              </>
            )}
            <a href="mailto:careers@acesintelligence.xyz">Request assistance</a>
          </div>
        )}
      </section>
    </div>
  );
}
