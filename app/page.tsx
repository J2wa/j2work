import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowDown,
  ArrowRight,
  AudioLines,
  Languages,
  ScanLine,
  UserRoundPlus,
  Send,
  ListChecks,
} from "lucide-react";
import { PublicHeader, Footer } from "@/components/brand";
import { OpenRoles } from "@/components/open-roles";
import { RoleRowsSkeleton } from "@/components/role-rows-skeleton";
import { SessionRefresh } from "@/components/session-refresh";
import { SpecialistPoolForm } from "@/components/specialist-pool-form";
import { getSession } from "@/lib/auth";
import { pilot } from "@/lib/p5-local";
import styles from "./roles-footer.module.css";

export const metadata = { alternates: { canonical: "/" } };
export const dynamic = "force-dynamic";

const specialistDomainsPreview = [
  "Medicine & Healthcare",
  "Software Engineering & CS",
  "Law & Compliance",
  "Finance & Accounting",
  "Math, Physics & Sciences",
  "Linguistics & Editorial",
];

const steps = [
  {
    icon: UserRoundPlus,
    title: "Create your profile",
    description:
      "Choose the work you’re interested in, set your availability and upload your resume.",
  },
  {
    icon: Send,
    title: "Apply for a role",
    description:
      "Review the requirements and apply with your saved resume in one click.",
  },
  {
    icon: ListChecks,
    title: "Track your applications",
    description:
      "Check your application status and follow the next steps in your ACES portal.",
  },
];

export default async function Home() {
  const session = process.env.TURSO_DATABASE_URL ? await getSession() : null;
  const admin = session?.user.role === "admin";
  return (
    <>
      {session && <SessionRefresh />}
      <PublicHeader accountRole={session?.user.role} />
      <main id="main">
        <section className={styles.hero} aria-labelledby="careers-title">
          <div className={`shell ${styles.intro}`}>
            <div className={styles.copy}>
              <span className={styles.kicker}>
                Careers at ACES Intelligence
              </span>
              <h1 id="careers-title">
                Remote work that
                <br /> makes <em>AI better.</em>
              </h1>
              <p>
                Bring your language skills, technical knowledge or industry
                experience to AI projects around the world.
              </p>
              <div className={styles.actions}>
                <a href="#open-roles" className="button">
                  Explore open roles <ArrowDown size={17} aria-hidden="true" />
                </a>
                <a href="#specialist-pool" className="button secondary">
                  Join specialist pool
                </a>
              </div>
            </div>
            <div className={styles.network} aria-hidden="true">
              {/* Orthographic projection centered on Asia using Natural Earth land outlines. */}
              <Image
                src="/global-network.avif"
                alt=""
                width={1330}
                height={998}
                unoptimized
                preload
              />
              <span>
                <AudioLines />
              </span>
              <span>
                <Languages />
              </span>
              <span>
                <ScanLine />
              </span>
            </div>
          </div>
        </section>
        <section
          className={`shell ${styles.roles}`}
          aria-labelledby="open-roles"
        >
          {process.env.TURSO_DATABASE_URL ? (
            <Suspense
              fallback={
                <>
                  <h2 id="open-roles">Open roles</h2>
                  <RoleRowsSkeleton />
                </>
              }
            >
              <OpenRoles home />
            </Suspense>
          ) : (
            <>
              <h2 id="open-roles">Open roles</h2>
              <p className="empty-roles">
                Openings are temporarily unavailable. Please check back soon.
              </p>
            </>
          )}
          {pilot() && (
            <div className={styles.pool}>
              <span>
                {admin ? "Recruiter tools" : "Interested in future projects?"}
              </span>
              <Link className="text-link" href="/talent">
                {admin
                  ? "Open talent bench"
                  : session
                    ? "Manage talent pool profile"
                    : "Join the ACES Talent Pool"}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          )}
        </section>

        {/* Domain Specialist Talent Pool */}
        <section
          id="specialist-pool"
          className={`specialist-band ${styles.specialists}`}
          aria-labelledby="specialist-heading"
        >
          <div className="shell specialist-grid">
            <div className="specialist-pitch">
              <span className="specialist-eyebrow">Domain specialist pool</span>
              <h2 id="specialist-heading">
                Help AI understand{" "}
                <span className="accent-serif accent-serif-light">
                  your field.
                </span>
              </h2>
              <p className="specialist-lead">
                Review AI answers in your field, identify mistakes, and explain
                what a strong response should include. Share your credentials
                for projects that match your specialty.
              </p>

              <div className="specialist-domains-box">
                <h3>Areas of expertise</h3>
                <ul className="specialist-domains-list">
                  {specialistDomainsPreview.map((domain) => (
                    <li key={domain}>{domain}</li>
                  ))}
                </ul>
              </div>

              <dl className="specialist-highlights">
                <div>
                  <dt>Flexible schedule</dt>
                  <dd>Remote project-based, part-time, or full-time options</dd>
                </div>
                <div>
                  <dt>Project invitations</dt>
                  <dd>
                    Our team contacts you when your expertise matches a project.
                  </dd>
                </div>
              </dl>
            </div>

            <div>
              <SpecialistPoolForm />
            </div>
          </div>
        </section>

        <section
          className={`shell ${styles.steps}`}
          aria-labelledby="how-to-apply"
        >
          <div className="section-header">
            <h2 id="how-to-apply">How to apply</h2>
            <Link
              href={session ? "/careers/profile" : "/signup"}
              className="button small"
            >
              {session ? "My profile" : "Create profile"}{" "}
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <ol>
            {steps.map(({ icon: Icon, title, description }, index) => (
              <li key={title}>
                <Icon size={23} aria-hidden="true" />
                <h3>
                  {index + 1}. {title}
                </h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
      <Footer />
    </>
  );
}
