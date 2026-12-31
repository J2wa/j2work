"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  ShieldCheck,
  Languages,
  BriefcaseBusiness,
  Files,
  UserRound,
} from "lucide-react";
import { SignOutButton } from "./sign-out-button";

export function PortalNav() {
  const pathname = usePathname();
  const items = [
    { href: "/careers", label: "Open roles", icon: BriefcaseBusiness },
    { href: "/careers/applications", label: "My applications", icon: Files },
    { href: "/careers/languages", label: "Languages", icon: Languages },
    { href: "/careers/verification", label: "Verification", icon: ShieldCheck },
    { href: "/calibration", label: "Assessments", icon: Award },
    { href: "/careers/profile", label: "Profile", icon: UserRound },
  ];

  return (
    <div className="portal-nav-wrap applicant-nav-wrap">
      <nav className="portal-nav" aria-label="Applicant navigation">
        {items.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/careers"
              ? pathname === "/careers" || pathname.includes("/jobs/")
              : href === "/careers/profile"
                ? pathname.startsWith("/careers/profile") ||
                  pathname.startsWith("/careers/expertise") ||
                  pathname === "/talent"
                : pathname === href || pathname.startsWith(`${href}/`);
          // A document navigation applies the route-specific microphone policy in both directions.
          const Destination =
            href === "/careers/languages" || href === "/careers/verification" ||
            pathname === "/careers/languages" || pathname === "/careers/verification"
              ? "a"
              : Link;
          return (
            <Destination
              href={href}
              key={href}
              className={active ? "active" : ""}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={17} aria-hidden="true" />
              {label}
            </Destination>
          );
        })}
      </nav>
      <SignOutButton />
    </div>
  );
}
