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
  newInquiriesCount = 0,
  inline = false,
}: {
  talentEnabled?: boolean;
  recruiterResolutionEnabled?: boolean;
  pendingProofsCount?: number;
  newInquiriesCount?: number;
  inline?: boolean;
}) {
  const path = usePathname();
  const [openMenu, setOpenMenu] = useState<"verifications" | "outreach" | null>(
    null,
  );
  const navRef = useRef<HTMLDivElement>(null);

  const primaryItems: NavItem[] = [
    { href: "/admin", label: "Overview" },
    { href: "/admin/applications", label: "Applications" },
    { href: "/admin/jobs", label: "Jobs" },
    { href: "/admin/talent-bench", label: "Talent bench" },
  ];

  const verificationItems: NavItem[] = [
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
      href: "/admin/linguists",
      label: "Linguist directory",
      description: "Review languages, qualifications and assessment requests",
    },
  ];

  const outreachItems: NavItem[] = [
    {
      href: "/admin/inquiries",
      label: "Partner inquiries",
      description: "Enterprise & AI lab verified pod requests",
      badge: newInquiriesCount,
    },
    {
      href: "/admin/specialists?view=pool",
      label: "Quick public leads",
      description: "Non-account specialist talent-pool submissions",
    },
    {
      href: "/admin/network",
      label: "Bulk directory",
      description: "Search opted-in talent and bulk invite to jobs",
    },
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
          {
            href: "/talent",
            label: "Availability queue",
            description: "Confirmed availability and Workzone capacity",
          },
        ]
      : []),
  ];

  const isPrimaryActive = (href: string) => {
    if (href === "/admin/talent-bench") {
      return (
        path === "/admin/talent-bench" ||
        path.startsWith("/admin/talent-bench/")
      );
    }
    return path === href;
  };

  const verificationsActive = verificationItems.some((item) => {
    const base = item.href.split("?")[0];
    return path === base;
  });
  const outreachActive = outreachItems.some((item) => {
    const base = item.href.split("?")[0];
    return path === base;
  });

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
          className={isPrimaryActive(item.href) ? "active" : ""}
          aria-current={isPrimaryActive(item.href) ? "page" : undefined}
          onClick={() => setOpenMenu(null)}
        >
          {item.label}
        </Link>
      ))}

      <div className="admin-nav-group">
        <button
          type="button"
          className={`admin-nav-trigger${verificationsActive ? " active" : ""}`}
          aria-haspopup="menu"
          aria-expanded={openMenu === "verifications"}
          onClick={() =>
            setOpenMenu((current) =>
              current === "verifications" ? null : "verifications",
            )
          }
        >
          <span>Verifications</span>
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
            className={openMenu === "verifications" ? "rotate-180" : undefined}
          />
        </button>
        {openMenu === "verifications" && (
          <div
            className="admin-nav-dropdown"
            role="menu"
            aria-label="Verification destinations"
          >
            {verificationItems.map((item) => {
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
            <span>Outreach</span>
            {newInquiriesCount > 0 ? (
              <span
                className="nav-count-pill nav-count-pill-warn"
                aria-label={`${newInquiriesCount} new partner inquiries`}
              >
                {newInquiriesCount}
              </span>
            ) : null}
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
