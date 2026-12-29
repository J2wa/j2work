"use client";

import { HomeSectionLink } from "./home-section-link";
import { SignOutButton } from "./sign-out-button";
import Link from "next/link";
import { Menu } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function PublicNavigation({
  accountRole,
}: {
  accountRole?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !nav.current?.contains(event.target) && !toggle.current?.contains(event.target)) {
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
      <button type="button" ref={toggle} className="nav-toggle" aria-controls="public-navigation"
        aria-expanded={open} onClick={() => setOpen(!open)}>
        Menu <Menu size={16} aria-hidden="true" />
      </button>
      <nav ref={nav} id="public-navigation" aria-label="Main navigation"
        className={`public-nav site-nav${open ? " is-open" : ""}`}
        onClick={(event) => { if (event.target instanceof Element && event.target.closest("a")) setOpen(false); }}>
        <Link className="company-link" href="/careers">Open roles</Link>
        <HomeSectionLink className="company-link" section="calibration-tracks">Calibration</HomeSectionLink>
        <HomeSectionLink className="company-link" section="specialist-pool">Specialist pool</HomeSectionLink>
        <HomeSectionLink className="company-link" section="how-to-apply">How to apply</HomeSectionLink>
        {accountRole ? (
          <>
            <Link
              className="button small"
              href={accountRole === "admin" ? "/admin" : "/careers/profile"}
            >
              {accountRole === "admin" ? "Admin dashboard" : "My profile"}
            </Link>
            <SignOutButton />
          </>
        ) : (
          <>
            <Link className="text-link" href="/login">Log in</Link>
            <Link className="button small" href="/signup" data-magnetic="">Create profile</Link>
          </>
        )}
      </nav>
    </>
  );
}
