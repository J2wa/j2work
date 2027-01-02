import { HomeSectionLink } from "./home-section-link";
import { PublicNavigation } from "./public-navigation";
import { ThemeToggle } from "./theme-toggle";
import Link from "next/link";

const BODY_PATH =
  "M342 783L797 327V706H863V452H940V783H720V517L528 706H672V783Z";

export function AcesLogoMark({
  size = 46,
  theme = "light",
  wordmark = "hide",
  animate = "none",
  track = "on",
  className = "",
}: {
  size?: number;
  theme?: "light" | "dark" | "mono" | "auto";
  wordmark?: "auto" | "show" | "hide";
  animate?: "intro" | "none";
  track?: "on" | "off";
  className?: string;
}) {
  const fill = theme === "dark" ? "#FFFFFF" : "var(--aces-color, #FFFFFF)";
  return (
    <aces-logo
      className={`aces-logo-el ${className}`.trim()}
      size={size}
      theme={theme}
      wordmark={wordmark}
      animate={animate}
      track={track}
      style={{ width: `${size}px` }}
      aria-hidden="true"
    >
      {/* Inline SVG renders immediately during SSR until Shadow DOM upgrades */}
      <svg
        viewBox="320 305 640 500"
        width={size}
        height={Math.round((size * 500) / 640)}
        aria-hidden="true"
        style={{ display: "block", width: "100%", height: "auto" }}
      >
        <path d={BODY_PATH} fill={fill} />
        <rect x="863" y="327" width="77" height="78" fill={fill} />
      </svg>
    </aces-logo>
  );
}

export { EcosystemBar } from "./ecosystem-bar";

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link
      href="/"
      className={`brand ${light ? "brand-light" : ""}`}
      aria-label="ACES Careers home"
    >
      <AcesLogoMark
        size={44}
        theme={light ? "dark" : "light"}
        wordmark="hide"
        animate="none"
        className="brand-logo"
      />
      <span>
        <strong>ACES</strong>
        <small>INTELLIGENCE</small>
      </span>
      <span className="brand-divider" aria-hidden="true" />
      <span className="brand-careers">CAREERS</span>
    </Link>
  );
}

export function PublicHeader({
  accountRole,
  surface,
}: {
  accountRole?: string | null;
  surface?: "light" | "dark";
}) {
  const forceDark = surface === "dark";
  return (
    <header className={forceDark ? "site-header site-header-dark" : "site-header"}>
      <div className="shell header-row">
        <Brand light={forceDark} />
        <div className="header-actions-group">
          <PublicNavigation accountRole={accountRole} />
          <ThemeToggle compact />
        </div>
      </div>
      <div className="scroll-progress" id="scrollProgress" aria-hidden="true" />
    </header>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="shell">
        <div className="footer-top">
          <div className="footer-brand-col">
            <Brand light />
            <p className="footer-tagline">
              Remote roles and domain specialist opportunities shaping better
              AI. Part of the ACES Intelligence Ecosystem.
            </p>
          </div>
          <div className="footer-cols">
            <div>
              <h3 className="footer-col-title">ACES Careers</h3>
              <ul className="footer-col-list">
                <li>
                  <Link href="/careers">Open roles</Link>
                </li>
                <li>
                  <Link href="/assessments">Assessments</Link>
                </li>
                <li>
                  <Link href="/talent-pool">Talent pool</Link>
                </li>
                <li>
                  <Link href="/?mode=partners">For Partners</Link>
                </li>
                <li>
                  <HomeSectionLink section="careers-faq">Applicant FAQ</HomeSectionLink>
                </li>
                <li>
                  <Link href="/signup">Create profile</Link>
                </li>
                <li>
                  <Link href="/privacy">Applicant privacy</Link>
                </li>
                <li>
                  <a href="mailto:careers@acesintelligence.xyz">
                    careers@acesintelligence.xyz
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="footer-col-title">ACES Ecosystem</h3>
              <ul className="footer-col-list">
                <li>
                  <a href="https://acesintelligence.xyz">ACES Intelligence</a>
                </li>
                <li>
                  <a href="https://acesintelligence.xyz/ecosystem">
                    ACES Ecosystem
                  </a>
                </li>
                <li>
                  <a href="https://workplace.acesintelligence.xyz">
                    ACES Workzone
                  </a>
                </li>
                <li>
                  <a href="https://business.acesintelligence.xyz">
                    ACES Business
                  </a>
                </li>
                <li>
                  <a href="https://agents.acesintelligence.xyz">ACES Agents</a>
                </li>
                <li>
                  <Link href="/">ACES Careers</Link>
                </li>
                <li>
                  <a href="https://news.acesintelligence.xyz">ACES News</a>
                </li>
                <li>
                  <a href="https://acesintelligence.xyz/security">
                    Security &amp; NDA
                  </a>
                </li>
                <li>
                  <a href="https://acesintelligence.xyz/legal">
                    Privacy &amp; Terms
                  </a>
                </li>
                <li>
                  <a
                    href="https://x.com/acesintelHQ"
                    target="_blank"
                    rel="noopener"
                  >
                    @acesintelHQ (X)
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <span>
            © {new Date().getFullYear()} ACES Intelligence. All rights reserved.
          </span>
          <span>Quezon City, Metro Manila, Philippines · Working globally</span>
        </div>
      </div>
    </footer>
  );
}
