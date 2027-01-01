import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Footer, PublicHeader } from "@/components/brand";
import { SessionRefresh } from "@/components/session-refresh";
import { getSession } from "@/lib/auth";
import {
  CALIBRATION_DOMAINS,
  QUALITY_TIERS,
  QUALITY_TIER_LABELS,
  getPublicCalibrationExam,
} from "@/lib/calibration-catalog";
import { VerificationBadge } from "@/components/verification-badge";
import { mapCalibrationDomainToBadgeId } from "@/lib/verification-badges";
import styles from "../roles-footer.module.css";

export const metadata = {
  title: "Assessments",
  description:
    "Explore ACES Domain Calibration assessment tracks for Medical, Legal, Multimodal QA, and Speech & VLA specialists.",
  alternates: { canonical: "/assessments" },
};
export const dynamic = "force-dynamic";

const domainCredentials: Record<string, string> = {
  medical_clinical: "PRC MDs, RNs, PTs & RPhs",
  legal_compliance: "Bar-admitted attorneys & legal analysts",
  vlm_multimodal: "Multimodal QA leads, CPAs & analysts",
  speech_vla: "Linguists, native Taglish speakers & VLA annotators",
};

export default async function AssessmentsPage() {
  const session = process.env.TURSO_DATABASE_URL ? await getSession() : null;
  const calibrationTracks = CALIBRATION_DOMAINS.map((domain) =>
    getPublicCalibrationExam(domain),
  );

  return (
    <>
      {session && <SessionRefresh />}
      <PublicHeader accountRole={session?.user.role} />
      <main id="main" className="shell portal-main">
        <div className="portal-welcome">
          <div>
            <span className="eyebrow">Assessments</span>
            <h1>Domain Calibration assessments</h1>
            <p className="max-w-[64ch]">
              Some specialist projects ask you to complete a short rubric-based{" "}
              <strong>Domain Calibration</strong> assessment inside your account.
              Passing qualifies you faster for specialist pods and higher review
              tiers.
            </p>
          </div>
          <Link
            href={session ? "/calibration" : "/signup?next=/calibration"}
            className="button"
          >
            {session ? "Open assessments" : "Create profile to start"}{" "}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>

        <div className={styles.tierStrip} aria-label="Specialist tier progression">
          <strong>Tier progression:</strong>
          {QUALITY_TIERS.map((tier, idx) => (
            <span key={tier} className="inline-flex items-center gap-2">
              <span className={styles.tierPill}>
                {QUALITY_TIER_LABELS[tier]}
              </span>
              {idx < QUALITY_TIERS.length - 1 ? (
                <ArrowRight size={13} aria-hidden="true" />
              ) : null}
            </span>
          ))}
        </div>

        <div className={styles.trackGrid}>
          {calibrationTracks.map((exam) => {
            const preview = exam.questions[0];
            return (
              <article className={styles.trackCard} key={exam.domain}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <VerificationBadge
                      variant="token"
                      kind="domain"
                      id={mapCalibrationDomainToBadgeId(exam.domain)}
                      tier="verified_specialist"
                      size={56}
                    />
                    <span className={styles.trackMeta}>
                      {exam.practiceCode} · ~{exam.estimatedMinutes} min
                    </span>
                  </div>
                  <span className="status-badge">Pass ≥{exam.passingScore}%</span>
                </div>
                <h2>{exam.title}</h2>
                <p>{exam.summary}</p>
                <p className="text-sm text-muted">
                  <strong>Target profiles:</strong>{" "}
                  {domainCredentials[exam.domain]}
                </p>
                {preview ? (
                  <details className="sample-collapse">
                    <summary>Preview sample scenario · {preview.tag}</summary>
                    <div className={styles.sampleBox}>
                      {preview.scenario.replace(/\s+/g, " ")}
                    </div>
                  </details>
                ) : null}
                <Link
                  className="text-link"
                  href={
                    session
                      ? `/calibration?domain=${exam.domain}`
                      : `/signup?next=${encodeURIComponent(`/calibration?domain=${exam.domain}`)}`
                  }
                >
                  {session
                    ? "Start this assessment"
                    : "Create profile to start"}{" "}
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </article>
            );
          })}
        </div>
      </main>
      <Footer />
    </>
  );
}
