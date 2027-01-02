"use client";

import { HomeSectionLink } from "./home-section-link";
import { SignOutButton } from "./sign-out-button";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent } from "react";

export function PublicNavigation({
  accountRole,
}: {
  accountRole?: string | null;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const nav = useRef<HTMLElement>(null);

  function handlePartnersClick(event: MouseEvent<HTMLAnchorElement>) {
    setOpen(false);
    if (pathname === "/") {
      event.preventDefault();
      window.dispatchEvent(
        new CustomEvent("aces:set-landing-mode", { detail: "partners" }),
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !nav.current?.contains(event.target) &&
        !toggle.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        ref={toggle}
        className="nav-toggle"
        aria-controls="public-navigation"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Menu <Menu size={16} aria-hidden="true" />
      </button>
      <nav
        ref={nav}
        id="public-navigation"
        aria-label="Main navigation"
        className={`public-nav site-nav${open ? " is-open" : ""}`}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) {
            setOpen(false);
          }
        }}
      >
        <Link className="company-link" href="/careers">
          Open roles
        </Link>
        <Link
          className="company-link"
          href="/?mode=partners"
          onClick={handlePartnersClick}
        >
          For Partners
        </Link>
        {accountRole ? (
          <>
            <Link className="company-link" href="/careers/applications">
              My applications
            </Link>
            <Link className="company-link" href="/calibration">
              Assessments
            </Link>
            <Link className="button small" href="/careers/profile">
              Profile
            </Link>
            <SignOutButton />
          </>
        ) : (
          <>
            <Link className="company-link" href="/talent-pool">
              Talent pool
            </Link>
            <HomeSectionLink className="company-link" section="how-to-apply">
              How to apply
            </HomeSectionLink>
            <Link className="text-link" href="/login">
              Sign in
            </Link>
            <Link className="button small" href="/signup" data-magnetic="">
              Create profile
            </Link>
          </>
        )}
      </nav>
    </>
  );
}
