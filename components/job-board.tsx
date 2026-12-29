"use client";

import { HomeSectionLink } from "./home-section-link";
import { useDeferredValue, useEffect, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { formatLocation, formatRoleLabel } from "@/lib/role-display";
import { RoleRow, type ListedJob } from "./role-row";
import styles from "./job-board.module.css";

type SortMode = "featured" | "newest" | "rate";

function maxRateScore(j: ListedJob): number {
  const usd = j.hourlyRateUsdMaxCents ?? j.hourlyRateUsdCents ?? 0;
  const php = j.hourlyRatePhpMaxCents ?? j.hourlyRatePhpCents ?? 0;
  // Normalize roughly to USD-equivalent cents only for sorting order across mixed currencies.
  return usd > 0 ? usd : Math.round(php / 56);
}

export function JobBoard({
  jobs,
  appliedIds,
  signedIn,
  resumeReady,
  home,
}: {
  jobs: ListedJob[];
  appliedIds: string[];
  signedIn: boolean;
  resumeReady: boolean;
  home: boolean;
}) {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [role, setRole] = useState("");
  const [setting, setSetting] = useState("");
  const [sort, setSort] = useState<SortMode>("featured");
  const [list, setList] = useState(!home);
  const [expanded, setExpanded] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextQ = params.get("q") ?? "";
    const nextDept = params.get("department") ?? "";
    const nextRole = params.get("role") ?? "";
    const nextSetting = params.get("setting") ?? "";
    const nextSort = params.get("sort");
    const nextView = params.get("view");
    const timer = window.setTimeout(() => {
      if (nextQ) setQuery(nextQ);
      if (nextDept) setDepartment(nextDept);
      if (nextRole) setRole(nextRole);
      if (nextSetting) setSetting(nextSetting);
      if (nextSort === "newest" || nextSort === "rate" || nextSort === "featured") {
        setSort(nextSort);
      }
      if (nextView === "grid") setList(false);
      else if (nextView === "list") setList(true);
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!hydrated || home) return;
    const params = new URLSearchParams(window.location.search);
    const entries: Array<[string, string]> = [
      ["q", query.trim()],
      ["department", department],
      ["role", role],
      ["setting", setting],
      ["sort", sort === "featured" ? "" : sort],
      ["view", list ? "" : "grid"],
    ];
    for (const [k, v] of entries) {
      if (v) params.set(k, v);
      else params.delete(k);
    }
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", nextUrl);
  }, [hydrated, home, query, department, role, setting, sort, list]);

  const search = useDeferredValue(query.trim().toLowerCase());
  const filtered = jobs
    .filter(
      (j) =>
        (!search ||
          [
            j.title,
            j.summary,
            j.department,
            formatLocation(j.location, j.remote),
            formatRoleLabel(j.roleType),
            formatRoleLabel(j.workSetting),
          ]
            .join(" ")
            .toLowerCase()
            .includes(search)) &&
        (!department || j.department === department) &&
        (!role || j.roleType === role) &&
        (!setting || j.workSetting === setting),
    )
    .sort((a, b) => {
      if (sort === "newest") {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sort === "rate") {
        return maxRateScore(b) - maxRateScore(a);
      }
      if (a.isUrgent !== b.isUrgent) return Number(b.isUrgent) - Number(a.isUrgent);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const filters = [
    {
      key: "department",
      id: "department",
      label: "departments",
      value: department,
      change: setDepartment,
    },
    {
      key: "roleType",
      id: "role-type",
      label: "role types",
      value: role,
      change: setRole,
    },
    {
      key: "workSetting",
      id: "work-setting",
      label: "work settings",
      value: setting,
      change: setSetting,
    },
  ] as const;
  const active = filters.filter((f) => f.value).length + (sort !== "featured" ? 1 : 0);
  const hasFilters = Boolean(query.trim() || active);
  const visible =
    home && !expanded && !hasFilters ? filtered.slice(0, 6) : filtered;
  const Heading = home ? "h2" : "h1";
  function clear() {
    setQuery("");
    setDepartment("");
    setRole("");
    setSetting("");
    setSort("featured");
    document.getElementById("job-search")?.focus();
  }

  return (
    <div className={styles.board}>
      <div className={styles.title}>
        <Heading id="open-roles">Open roles</Heading>
        <span className={styles.count} role="status" aria-atomic="true">
          {filtered.length}
          <span className="sr-only">
            {" "}
            {filtered.length === 1 ? "role" : "roles"}
            {hasFilters
              ? ` matching your search out of ${jobs.length}`
              : " available"}
          </span>
        </span>
        {jobs.length > 0 && (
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
      {jobs.length > 0 && (
        <div role="search" aria-label="Open roles" className={styles.search}>
          <label className={styles.input}>
            <Search size={19} aria-hidden="true" />
            <span className="sr-only">Search roles</span>
            <input
              id="job-search"
              type="search"
              placeholder="Search roles"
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
            {filters.map(({ key, id, label, value, change }) => (
              <label key={id}>
                <span className="sr-only">{label}</span>
                <select
                  id={id}
                  value={value}
                  onChange={(e) => change(e.target.value)}
                >
                  <option value="">All {label}</option>
                  {[...new Set(jobs.map((job) => job[key]))]
                    .sort()
                    .map((option) => (
                      <option key={option} value={option}>
                        {formatRoleLabel(option)}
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
                value={sort}
                onChange={(e) => setSort(e.target.value as SortMode)}
              >
                <option value="featured">Featured &amp; urgent</option>
                <option value="newest">Newest first</option>
                <option value="rate">Highest hourly rate</option>
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </label>
          </div>
        </div>
      )}
      {hasFilters && (
        <div className={styles.results}>
          {filtered.length} of {jobs.length}{" "}
          {jobs.length === 1 ? "role" : "roles"}
          <button type="button" className="text-link" onClick={clear}>
            <X size={15} aria-hidden="true" />
            Clear filters
          </button>
        </div>
      )}
      {visible.length ? (
        <ul className={styles.jobs} data-list={list} role="list">
          {visible.map((job) => (
            <RoleRow
              key={job.id}
              job={job}
              heading={home ? "h3" : "h2"}
              applied={appliedIds.includes(job.id)}
              signedIn={signedIn}
              resumeReady={resumeReady}
              showThumbnail={!list}
            />
          ))}
        </ul>
      ) : (
        <div className="empty-roles">
          <p>
            {hasFilters
              ? "No roles match your filters. Try a different keyword or clear your filters."
              : "There are no open roles right now."}
          </p>
          <HomeSectionLink className="text-link" section="specialist-pool">
            Join the specialist pool <ArrowRight size={16} aria-hidden="true" />
          </HomeSectionLink>
        </div>
      )}
      {visible.length < filtered.length && (
        <button
          className={`button secondary ${styles.more}`}
          type="button"
          onClick={() => setExpanded(true)}
        >
          Show all {filtered.length} roles{" "}
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      )}
      {!home && visible.length > 0 && (
        <p className={styles.invite}>
          Don’t see your field?{" "}
          <HomeSectionLink section="specialist-pool" className="text-link">
            Join the specialist pool <ArrowRight size={15} aria-hidden="true" />
          </HomeSectionLink>
        </p>
      )}
    </div>
  );
}
