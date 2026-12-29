import Link from "next/link";
import { PublicHeader, Footer } from "@/components/brand";

export default function Forbidden() {
  return (
    <>
      <PublicHeader />
      <main id="main" className="shell portal-main">
        <div className="empty-state">
          <span className="eyebrow">Access restricted</span>
          <h1>Administrator access required</h1>
          <p>Your account does not have access to recruitment management.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link className="button" href="/careers">
              Back to careers
            </Link>
            <Link className="button secondary" href="/">
              Back to home
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
