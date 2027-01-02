import { PublicHeader, Footer } from "@/components/brand";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Applicant privacy",
  description: "Learn how ACES Intelligence handles applicant profiles, résumés, and job applications, and how to request access or removal.",
  alternates: { canonical: "/privacy" },
};

export default async function Page() {
  const session = process.env.TURSO_DATABASE_URL ? await getSession() : null;
  return (
    <>
      <PublicHeader accountRole={session?.user.role} />
      <main id="main" className="shell privacy-page">
        <article className="privacy-card">
          <span className="eyebrow">
            Privacy Notice · Version 2026-12-careers-v1
          </span>
          <h1>Applicant privacy</h1>
          <p>
            This notice explains how this careers portal uses the information
            you share with ACES Intelligence.
          </p>
          <h2>Information you provide</h2>
          <p>
            We collect your name, email, optional phone number and referral,
            preferred work setting, resume, talent pool preference, and
            applications. Authentication records support account access;
            passwords are stored as hashes.
          </p>
          <p>Depending on the role, you can share specialties, languages, availability, devices, work sample links, credentials and screening answers. Only share materials you have permission to disclose. Drafts stay in the current tab and are discarded on sign-out. Applications keep a copy of the submitted answers. Authorized recruiters can review them, verify qualifications and shortlist candidates. Opting in to future opportunities enables matching and invitations in the portal.</p>
          <h2>How we use it</h2>
          <p>
            Your profile, resume, and cover notes support recruitment and
            application review by authorized ACES personnel. Your application
            retains the resume version you submitted. Choosing the optional
            talent pool checkbox records your permission to receive future
            opportunity emails. It does not affect your ability to apply.
          </p>
          <p>
            If you submit the specialist talent pool form, authorized
            recruitment staff use your contact details, credentials, and any
            portfolio link or availability notes you share to assess your fit
            for upcoming projects and contact you about them.
          </p>
          <h2>Workzone onboarding</h2>
          <p>
            When you apply through Careers, ACES recruitment administrators can
            use your name, email and application details to invite you to Workzone
            and assign you to a project. You do not need to join the talent pool or
            approve a separate onboarding request. Future opportunity emails remain
            optional. For applications received by email, we may ask you to approve
            onboarding in My applications. You can withdraw that approval there
            while onboarding is pending.
          </p>
          <h2>Verification center</h2>
          <p>Verification is optional at signup. The six regional English Audio Evaluator roles require approval of the matching assessment before you can apply. Identity and residence documents remain optional for these roles.</p>
          <p>After signup, you may submit voice samples, language history, education and redacted identity or residence evidence. Only designated document reviewers can access identity and residency documents. We log access and use these materials for recruitment verification only. We do not sell them or use them for AI training.</p>
          <p>We encrypt files in private Supabase storage. Drafts expire after 14 days, pending evidence after 60 days and completed evidence 30 days after the decision. A daily cleanup removes expired files. Review results and access records remain for recruitment and accountability. Withdraw in the verification center to remove your verification status and disable access.</p>
          <p>For selected applications with current onboarding consent, Workzone may show approved verification results. A named client can receive your approved package only with separate permission. Packages exclude ID and residence documents, private notes and written childhood history. Audio may contain details you say aloud. Revoking access disables future downloads. It cannot recall downloaded copies.</p>
          <h2>Storage and access</h2>
          <p>
            The portal uses Turso for account and application records, and
            private Supabase Storage for new resumes. Earlier files may remain in private storage with Vercel. Resume downloads require
            authenticated access. Hosting and storage providers process
            information to operate the service.
          </p>
          <h2>Your choices</h2>
          <p>
            You can edit your profile, replace your resume, and withdraw talent
            pool email consent in My profile. To request access, corrections,
            account deletion, or assistance, contact ACES through the{" "}
            <a href="https://acesintelligence.xyz/inquiry">
              company inquiry page
            </a>
            . Information is retained for recruitment and account
            administration; contact us to discuss removal.
          </p>
          <h2>Saved roles and job discovery</h2>
          <p>Bookmarks and optional new-match alerts are saved in this browser. Remove bookmarks, turn alerts off or clear browser storage to remove them. Email matching uses your separate talent-pool preference. We measure aggregate searches, empty results, skill shortcut use and time to first role by device category. These counters do not store search terms or applicant IDs.</p>
          <h2>Essential cookies</h2>
          <p>
            We use essential authentication cookies to keep you signed in. This
            application does not add advertising or third-party analytics
            cookies.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
