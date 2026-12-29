"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  BriefcaseBusiness,
  Files,
  UserRound,
  Users,
} from "lucide-react";
import { SignOutButton } from "./sign-out-button";
export function PortalNav({ talentEnabled = false }: { talentEnabled?: boolean }) {
  const pathname = usePathname();
  const items = [
    { href: "/careers", label: "Open roles", icon: BriefcaseBusiness },
    {
      href: "/calibration",
      label: "Calibration",
      icon: Award,
    },
    {
      href: "/careers/applications",
      label: "My applications",
      icon: Files,
    },
    {href:"/careers/expertise",label:"My expertise",icon:Users},
    { href: "/careers/profile", label: "My profile", icon: UserRound },
    ...(talentEnabled
      ? [{ href: "/talent", label: "Talent pool", icon: Users }]
      : []),
  ];
  return (
    <div className="portal-nav-wrap">
      <nav className="portal-nav" aria-label="Applicant navigation">
        {items.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/careers"
              ? pathname === "/careers" || pathname.includes("/jobs/")
              : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              href={href}
              key={href}
              className={active ? "active" : ""}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={17} aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>
      <SignOutButton />
    </div>
  );
}
