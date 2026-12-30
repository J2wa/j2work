"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const ECOSYSTEM_LINKS = [
  {
    href: "https://business.acesintelligence.xyz",
    short: "Business",
    full: "ACES Business",
    title: "ACES Business — Booking systems, retail POS, payroll & wholesale B2B",
    internal: false,
    current: false,
  },
  {
    href: "https://agents.acesintelligence.xyz",
    short: "Agents",
    full: "ACES Agents",
    title: "ACES Agents — Dedicated AI employees for daily operations",
    internal: false,
    current: false,
  },
  {
    href: "/",
    short: "Careers",
    full: "ACES Careers",
    title: "ACES Careers",
    internal: true,
    current: true,
  },
  {
    href: "https://workplace.acesintelligence.xyz",
    short: "Workzone",
    full: "ACES Workzone",
    title: "ACES Workzone — Team task tracking, QA & payroll portal",
    internal: false,
    current: false,
  },
  {
    href: "https://news.acesintelligence.xyz",
    short: "News",
    full: "ACES News",
    title: "ACES News — Editorials, founder's notes & AI research",
    internal: false,
    current: false,
  },
] as const;

export function EcosystemBar() {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !wrapRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={wrapRef}
      className="aces-eco-bar"
      role="region"
      aria-label="ACES Intelligence Ecosystem switcher"
    >
      <div className="shell aces-eco-bar__inner">
        <a
          className="aces-eco-bar__brand"
          href="https://acesintelligence.xyz"
          title="ACES Intelligence"
          aria-label="ACES Intelligence main website"
        >
          ACES<span className="eco-extra">&nbsp;Intelligence</span>
        </a>

        <button
          ref={buttonRef}
          type="button"
          className="aces-eco-apps-toggle"
          aria-expanded={open}
          aria-controls="aces-ecosystem-menu"
          onClick={() => setOpen((prev) => !prev)}
        >
          ACES apps{" "}
          <ChevronDown
            size={15}
            aria-hidden="true"
            className={open ? "rotate-180" : undefined}
          />
        </button>

        <div
          id="aces-ecosystem-menu"
          className={`aces-eco-bar__tabs${open ? " is-open" : ""}`}
        >
          {ECOSYSTEM_LINKS.map((item) =>
            item.internal ? (
              <Link
                key={item.href}
                className="aces-eco-tab is-current"
                href={item.href}
                aria-current="page"
                onClick={() => setOpen(false)}
              >
                <span className="aces-eco-tab__dot" aria-hidden="true" />
                <span className="eco-extra">ACES&nbsp;</span>
                {item.short}
              </Link>
            ) : (
              <a
                key={item.href}
                className="aces-eco-tab"
                href={item.href}
                title={item.title}
                onClick={() => setOpen(false)}
              >
                <span className="eco-extra">ACES&nbsp;</span>
                {item.short}
              </a>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
