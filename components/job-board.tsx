"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Building2,
  ChevronDown,
  Layers,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { CalibrationDomain } from "@/lib/calibration-catalog";
import {
  classifyOpportunity,
  extractEligibleCountry,
  extractLanguages,
  extractWorkType,
  formatCleanLocation,
  formatCompensationSummary,
  isSupplierOpportunity,
} from "@/lib/role-metadata";
import { formatRoleLabel } from "@/lib/role-display";
import { BOARD_RETURN_STORAGE_KEY } from "./back-to-roles-link";
import { RoleRow, type ListedJob } from "./role-row";
import styles from "./job-board.module.css";

type SortMode = "featured" | "newest" | "rate";
type AudienceMode = "roles" | "talent_pools" | "organizations";

function maxRateScore(j: ListedJob): number {
  const usd = j.hourlyRateUsdMaxCents ?? j.hourlyRateUsdCents ?? 0;
  const php = j.hourlyRatePhpMaxCents ?? j.hourlyRatePhpCents ?? 0;
  return usd > 0 ? usd : Math.round(php / 56);
}

export function JobBoard({
  jobs,
  appliedIds,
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
  const [list, setList] = useState(!home);
  const [expanded, setExpanded] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const scrollRestoredRef = useRef(false);

  const { individualRoles, talentPoolRoles, partnerOpportunities } = useMemo(() => {
    const individual: ListedJob[] = [];
    const talentPools: ListedJob[] = [];
    const partners: ListedJob[] = [];
    for (const job of jobs) {
      if (isSupplierOpportunity(job)) {
        partners.push(job);
      } else {
        individual.push(job);
        if (classifyOpportunity(job).category === "talent_pool") {
          talentPools.push(job);
        }
      }
    }
    return {
      individualRoles: individual,
      talentPoolRoles: talentPools,
      partnerOpportunities: partners,
    };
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
      } else if (nextAudience === "talent_pools" && talentPoolRoles.length > 0) {
        setAudience("talent_pools");
      }
      if (nextQ) setQuery(nextQ);
      if (nextLang) setLanguage(nextLang);
      if (nextCountry) setCountry(nextCountry);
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
  }, [partnerOpportunities.length, talentPoolRoles.length]);

  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams(window.location.search);
    const entries: Array<[string, string]> = [
      ["audience", audience === "roles" ? "" : audience],
      ["q", query.trim()],
      ["language", language],
      ["country", country],
      ["role", workType],
      ["department", department],
      ["setting", setting],
      ["sort", sort === "featured" ? "" : sort],
      ["view", home ? (list ? "list" : "") : list ? "" : "grid"],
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

  function rememberBoardState() {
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

  useEffect(() => {
    function onHeroFilter(event: Event) {
      const detail = (
        event as CustomEvent<{ query?: string; audience?: AudienceMode }>
      ).detail;
      if (!detail) return;
      if (detail.audience === "organizations" && partnerOpportunities.length > 0) {
        setAudience("organizations");
      } else if (detail.audience === "talent_pools" && talentPoolRoles.length > 0) {
        setAudience("talent_pools");
      } else {
        setAudience("roles");
      }
      if (typeof detail.query === "string") {
        setQuery(detail.query);
        if (detail.query.trim()) {
          setExpanded(true);
        }
      }
    }
    window.addEventListener("aces:filter-roles", onHeroFilter);
    return () => window.removeEventListener("aces:filter-roles", onHeroFilter);
  }, [partnerOpportunities.length, talentPoolRoles.length]);

  const audienceJobs =
    audience === "organizations"
      ? partnerOpportunities
      : audience === "talent_pools"
        ? talentPoolRoles
        : individualRoles;

  const hasHourlyRates = useMemo(
    () => audienceJobs.some((j) => formatCompensationSummary(j).hasHourlyRate),
    [audienceJobs],
  );

  const effectiveSort: SortMode =
    sort === "rate" && !hasHourlyRates ? "featured" : sort;

  const options = useMemo(() => {
    const languages = new Set<string>();
    const countries = new Set<string>();
    const workTypes = new Set<string>();
    const settings = new Set<string>();

    for (const job of audienceJobs) {
      for (const lang of extractLanguages(job)) languages.add(lang);
      const eligibleCountry = extractEligibleCountry(job);
      if (eligibleCountry) countries.add(eligibleCountry);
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

  const search = useDeferredValue(query.trim().toLowerCase());

  function matchesSearch(j: ListedJob) {
    if (!search) return true;
    const langs = extractLanguages(j).join(" ");
    const eligibleCountry = extractEligibleCountry(j);
    return [
      j.title,
      j.summary,
      j.department,
      langs,
      eligibleCountry,
      formatCleanLocation(j.location, j.remote),
      extractWorkType(j),
      formatRoleLabel(j.roleType),
      formatRoleLabel(j.workSetting),
    ]
      .join(" ")
      .toLowerCase()
      .includes(search);
  }

  const filtered = audienceJobs
    .filter(
      (j) =>
        matchesSearch(j) &&
        (!language || extractLanguages(j).includes(language)) &&
        (!country || extractEligibleCountry(j) === country) &&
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

  const matchingPartnerCount =
    audience === "roles" && search
      ? partnerOpportunities.filter(matchesSearch).length
      : 0;

  const filterControls = [
    {
      id: "filter-language",
      label: "All languages",
      srLabel: "Filter by language",
      value: language,
      options: options.languages.map((l) => ({ value: l, label: l })),
      change: setLanguage,
    },
    {
      id: "filter-country",
      label: "All locations",
      srLabel: "Filter by eligible location",
      value: country,
      options: options.countries.map((c) => ({ value: c, label: c })),
      change: setCountry,
    },
    {
      id: "filter-work-type",
      label: "All types of work",
      srLabel: "Filter by type of work",
      value: workType,
      options: options.workTypes.map((wt) => ({ value: wt, label: wt })),
      change: setWorkType,
    },
    {
      id: "filter-work-setting",
      label: "All work settings",
      srLabel: "Filter by work setting",
      value: setting,
      options: options.settings.map((s) => ({
        value: s,
        label: formatRoleLabel(s),
      })),
      change: setSetting,
    },
  ].filter((f) => f.options.length >= 2 || Boolean(f.value));

  const active =
    filterControls.filter((f) => f.value).length +
    (department ? 1 : 0) +
    (effectiveSort !== "featured" ? 1 : 0);
  const hasFilters = Boolean(query.trim() || active);
  const visible =
    home && !expanded && !hasFilters ? filtered.slice(0, 6) : filtered;
  const Heading = home ? "h2" : "h1";
  const remaining = filtered.length - visible.length;

  function clear() {
    setQuery("");
    setLanguage("");
    setCountry("");
    setWorkType("");
    setDepartment("");
    setSetting("");
    setSort("featured");
    document.getElementById("job-search")?.focus();
  }

  return (
    <div className={styles.board} data-theme={theme}>
      <div className={styles.title}>
        <Heading id="open-roles">
          {audience === "organizations"
            ? "For organizations"
            : audience === "talent_pools"
              ? "Expert & project talent pools"
              : "Open roles"}
        </Heading>
        <span className={styles.count} role="status" aria-atomic="true">
          {filtered.length}
          <span className="sr-only">
            {" "}
            {filtered.length === 1 ? "opportunity" : "opportunities"}
            {hasFilters
              ? ` matching your search out of ${audienceJobs.length}`
              : " available"}
          </span>
        </span>
        {audienceJobs.length > 0 && (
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
              <LayoutGrid size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="List view"
              aria-pressed={list}
              onClick={() => setList(true)}
            >
              <List size={20} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {(talentPoolRoles.length > 0 || partnerOpportunities.length > 0) && (
        <div
          className={styles.audienceBar}
          role="tablist"
          aria-label="Opportunity type"
        >
          <button
            type="button"
            role="tab"
            aria-selected={audience === "roles"}
            className={styles.audienceTab}
            onClick={() => {
              setAudience("roles");
              setExpanded(false);
            }}
          >
            Open roles ({individualRoles.length})
          </button>
          {talentPoolRoles.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={audience === "talent_pools"}
              className={styles.audienceTab}
              onClick={() => {
                setAudience("talent_pools");
                setExpanded(false);
              }}
            >
              <Layers size={15} aria-hidden="true" /> Talent pools (
              {talentPoolRoles.length})
            </button>
          )}
          {partnerOpportunities.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={audience === "organizations"}
              className={styles.audienceTab}
              onClick={() => {
                setAudience("organizations");
                setExpanded(false);
              }}
            >
              <Building2 size={15} aria-hidden="true" /> For organizations (
              {partnerOpportunities.length})
            </button>
          )}
        </div>
      )}

      {audienceJobs.length > 0 && (
        <div role="search" aria-label="Open roles" className={styles.search}>
          <label className={styles.input}>
            <Search size={19} aria-hidden="true" />
            <span className="sr-only">Search roles, languages or skills</span>
            <input
              id="job-search"
              type="search"
              placeholder="Search roles, languages or skills"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button
            className={styles.toggle}
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="role-filters"
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            <SlidersHorizontal size={17} aria-hidden="true" /> Filters
            {active > 0 && ` (${active})`}
          </button>
          <div
            id="role-filters"
            className={styles.filters}
            data-open={filtersOpen}
          >
            {filterControls.map(({ id, label, srLabel, value, options: opts, change }) => (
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
            ))}
            <label key="sort">
              <span className="sr-only">Sort roles</span>
              <select
                id="role-sort"
                value={effectiveSort}
                onChange={(e) => setSort(e.target.value as SortMode)}
              >
                <option value="featured">Featured</option>
                <option value="newest">Newest first</option>
                {hasHourlyRates && (
                  <option value="rate">Highest hourly rate</option>
                )}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </label>
          </div>
        </div>
      )}

      {hasFilters && (
        <div className={styles.activeFiltersBar}>
          <div className={styles.results}>
            <span role="status" aria-live="polite">
              Showing {visible.length} of {filtered.length} matching (
              {audienceJobs.length} total)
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

      {!hasFilters && remaining > 0 && (
        <div className={styles.results}>
          <span>
            Showing {visible.length} of {filtered.length}
          </span>
        </div>
      )}

      {matchingPartnerCount > 0 && (
        <p className={styles.partnerHint}>
          Looking for licensing or supplier partnerships?{" "}
          <button
            type="button"
            className="text-link"
            onClick={() => setAudience("organizations")}
          >
            View {matchingPartnerCount} matching{" "}
            {matchingPartnerCount === 1 ? "inquiry" : "inquiries"} for
            organizations <ArrowRight size={15} aria-hidden="true" />
          </button>
        </p>
      )}

      {visible.length ? (
        <ul className={styles.jobs} data-list={list} role="list">
          {visible.map((job) => (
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
            />
          ))}
        </ul>
      ) : (
        <div className="empty-roles">
          <p>
            {hasFilters
              ? "No roles match your current search and filters. Try removing a filter or using a broader keyword."
              : audience === "organizations"
                ? "There are no supplier or licensing inquiries open right now."
                : audience === "talent_pools"
                  ? "There are no project talent pools open right now."
                  : "There are no open roles right now."}
          </p>
          <div className="flex flex-wrap justify-center gap-3 mt-2">
            {hasFilters ? (
              <button type="button" className="button secondary small" onClick={clear}>
                Clear all filters
              </button>
            ) : null}
            {(audience === "organizations" || audience === "talent_pools") &&
            individualRoles.length > 0 ? (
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
          onClick={() => setExpanded(true)}
        >
          Show {remaining} more <ChevronDown size={16} aria-hidden="true" />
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
    </div>
  );
}
