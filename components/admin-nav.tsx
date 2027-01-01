"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { SignOutButton } from "./sign-out-button";

type NavItem = { href: string; label: string; description?: string; badge?: number };

export function AdminNav({
  talentEnabled = false,
  recruiterResolutionEnabled = false,
  pendingProofsCount = 0,
  inline = false,
}: {
  talentEnabled?: boolean;
  recruiterResolutionEnabled?: boolean;
  pendingProofsCount?: number;
  inline?: boolean;
}) {
  const path = usePathname();
  const [openMenu, setOpenMenu] = useState<"talent" | "outreach" | null>(null);
  const navRef = useRef<HTMLDivElement>(null);

  const primaryItems: NavItem[] = [
    { href: "/admin", label: "Overview" },
    { href: "/admin/applications", label: "Applications" },
    { href: "/admin/jobs", label: "Jobs" },
  ];

  const talentItems: NavItem[] = [
    {
      href: "/admin/specialists?view=proofs",
      label: "Domain proofs",
      description: "Review applicant photos and Medical/Legal credentials",
      badge: pendingProofsCount,
    },
    {
      href: "/admin/verification",
      label: "Verification center",
      description: "Review evidence, manage templates and prepare client packages",
    },
    {
      href: "/admin/network",
      label: "Talent directory",
      description: "Search opted-in talent and project applicants",
    },
    {
      href: "/admin/linguists",
      label: "Linguist directory",
      description: "Review languages, qualifications and assessment requests",
    },
    {
      href: "/admin/specialists",
      label: "Specialist bench",
      description: "Calibrated specialists and quick registrations",
    },
    ...(talentEnabled
      ? [
          {
            href: "/talent",
            label: "Talent bench",
            description: "Confirmed availability and Workzone capacity",
          },
        ]
      : []),
  ];

  const outreachItems: NavItem[] = [
    ...(recruiterResolutionEnabled
      ? [
          {
            href: "/admin/intake",
            label: "Emailed intake",
            description: "Resolve emailed applications",
          },
        ]
      : []),
    ...(talentEnabled
      ? [
          {
            href: "/admin/contacts",
            label: "Recruiter contacts",
            description: "External recruiter contact roster",
          },
        ]
      : []),
  ];

  const talentActive = talentItems.some((item) => {
    const base = item.href.split("?")[0];
    return path === base;
  });
  const outreachActive = outreachItems.some((item) => path === item.href);

  useEffect(() => {
    if (!openMenu) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenMenu(null);
    }
    function onMouseDown(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onMouseDown);
    };
  }, [openMenu]);

  const navContent = (
    <nav
      className={`portal-nav admin-nav-grouped${inline ? " portal-nav-inline" : ""}`}
      aria-label="Administration"
    >
      {primaryItems.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={path === item.href ? "active" : ""}
          aria-current={path === item.href ? "page" : undefined}
          onClick={() => setOpenMenu(null)}
        >
          {item.label}
        </Link>
      ))}

      <div className="admin-nav-group">
        <button
          type="button"
          className={`admin-nav-trigger${talentActive ? " active" : ""}`}
          aria-haspopup="menu"
          aria-expanded={openMenu === "talent"}
          onClick={() =>
            setOpenMenu((current) => (current === "talent" ? null : "talent"))
          }
        >
          <span>Talent</span>
          {pendingProofsCount > 0 ? (
            <span
              className="nav-count-pill nav-count-pill-warn"
              aria-label={`${pendingProofsCount} pending domain proofs`}
            >
              {pendingProofsCount}
            </span>
          ) : null}
          <ChevronDown
            size={15}
            aria-hidden="true"
            className={openMenu === "talent" ? "rotate-180" : undefined}
          />
        </button>
        {openMenu === "talent" && (
          <div className="admin-nav-dropdown" role="menu" aria-label="Talent destinations">
            {talentItems.map((item) => {
              const base = item.href.split("?")[0];
              const isItemActive = path === base && !item.href.includes("?");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  className={isItemActive ? "active" : ""}
                  aria-current={isItemActive ? "page" : undefined}
                  onClick={() => setOpenMenu(null)}
                >
                  <strong className="flex items-center justify-between gap-2">
                    <span>{item.label}</span>
                    {item.badge && item.badge > 0 ? (
                      <span className="nav-count-pill nav-count-pill-warn">
                        {item.badge}
                      </span>
                    ) : null}
                  </strong>
                  {item.description && <span>{item.description}</span>}
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {outreachItems.length > 0 && (
        <div className="admin-nav-group">
          <button
            type="button"
            className={`admin-nav-trigger${outreachActive ? " active" : ""}`}
            aria-haspopup="menu"
            aria-expanded={openMenu === "outreach"}
            onClick={() =>
              setOpenMenu((current) =>
                current === "outreach" ? null : "outreach",
              )
            }
          >
            Outreach{" "}
            <ChevronDown
              size={15}
              aria-hidden="true"
              className={openMenu === "outreach" ? "rotate-180" : undefined}
            />
          </button>
          {openMenu === "outreach" && (
            <div
              className="admin-nav-dropdown"
              role="menu"
              aria-label="Outreach destinations"
            >
              {outreachItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  className={path === item.href ? "active" : ""}
                  aria-current={path === item.href ? "page" : undefined}
                  onClick={() => setOpenMenu(null)}
                >
                  <strong>{item.label}</strong>
                  {item.description && <span>{item.description}</span>}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      <Link
        href="/admin/settings"
        className={path === "/admin/settings" ? "active" : ""}
        aria-current={path === "/admin/settings" ? "page" : undefined}
        onClick={() => setOpenMenu(null)}
      >
        Settings
      </Link>
    </nav>
  );

  if (inline) {
    return (
      <div className="admin-nav-inline-host" ref={navRef}>
        {navContent}
      </div>
    );
  }

  return (
    <div className="portal-nav-wrap" ref={navRef}>
      {navContent}
      <SignOutButton />
    </div>
  );
}
