import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand, Footer } from "./brand";
import { ThemeToggle } from "./theme-toggle";

export function AuthShell({
  children,
  wide = false,
}: {
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="auth-page-bg">
      <header className="shell auth-header">
        <Brand />
        <div className="header-actions-group">
          <Link href="/careers" className="text-link role-back">
            <ArrowLeft size={15} aria-hidden="true" /> Open roles
          </Link>
          <ThemeToggle compact />
        </div>
      </header>
      <main id="main" className={`auth-main ${wide ? "auth-main-wide" : ""}`}>
        <section className="auth-panel">{children}</section>
      </main>
      <Footer />
    </div>
  );
}
