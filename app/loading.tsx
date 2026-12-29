export default function Loading() {
  return (
    <main id="main" className="shell portal-main">
      <div className="page-loading-shell" role="status" aria-live="polite">
        <span className="sr-only">Loading page…</span>
        <div className="skeleton-meta" aria-hidden="true" />
        <div className="skeleton-title" aria-hidden="true" />
        <div className="skeleton-meta" aria-hidden="true" />
      </div>
    </main>
  );
}
