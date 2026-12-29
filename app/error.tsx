"use client";
import Link from "next/link";

export default function Error({ reset }: { reset: () => void }) {
  return (
    <>
      <header className="site-header">
        <div className="shell header-row">
          <Link href="/" className="brand" aria-label="ACES Careers home">
            <span>
              <strong>ACES</strong>
              <small>INTELLIGENCE</small>
            </span>
            <span className="brand-divider" aria-hidden="true" />
            <span className="brand-careers">CAREERS</span>
          </Link>
        </div>
      </header>
      <main id="main" className="shell portal-main">
        <div className="empty-state">
          <span className="eyebrow">Something went wrong</span>
          <h1>We couldn’t load this page.</h1>
          <p>
            The portal may be temporarily unavailable. Please retry in a moment.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button onClick={reset} className="button">
              Try again
            </button>
            <Link href="/" className="button secondary">
              Back to home
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}
