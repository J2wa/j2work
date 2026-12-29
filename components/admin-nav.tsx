"use client";
import { SignOutButton } from "./sign-out-button";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function AdminNav({
  talentEnabled = false,
  recruiterResolutionEnabled = false,
}: {
  talentEnabled?: boolean;
  recruiterResolutionEnabled?: boolean;
}) {
  const path = usePathname();
  const items = [
    ["/admin", "Overview"],
    ["/admin/applications", "Applications"],
    ["/admin/jobs", "Jobs"],
    ["/admin/network","Talent directory"],
    ["/admin/specialists", "Specialist bench"],
    ...(recruiterResolutionEnabled ? [["/admin/intake", "Emailed intake"]] : []),
    ...(talentEnabled ? [["/talent", "Talent bench"], ["/admin/contacts", "Recruiter contacts"]] : []),
  ];
  return (
    <div className="portal-nav-wrap">
      <nav className="portal-nav" aria-label="Administration">
        {items.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className={path === href ? "active" : ""}
            aria-current={path === href ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      <SignOutButton />
    </div>
  );
}
