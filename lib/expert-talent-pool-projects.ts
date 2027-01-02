import type { CalibrationDomain } from "./calibration-catalog";
import type { FormSpec } from "./intake";
import type { db } from "./db";
import { jobs } from "./db/schema";

export type ExpertTalentPoolProject = Omit<
  typeof jobs.$inferInsert,
  | "id"
  | "createdAt"
  | "intakeForm"
  | "hourlyRatePhpCents"
  | "hourlyRatePhpMaxCents"
  | "hourlyRateUsdCents"
  | "hourlyRateUsdMaxCents"
> & {
  id: string;
  hourlyRatePhpCents: number | null;
  hourlyRatePhpMaxCents: number | null;
  hourlyRateUsdCents: number | null;
  hourlyRateUsdMaxCents: number | null;
  intakeForm: Omit<FormSpec, "assessment"> & { assessment: CalibrationDomain };
};

export const EXPERT_TALENT_POOL_PROJECTS: readonly ExpertTalentPoolProject[] = [
  {
    id: "medical-expert-talent-pool",
    title: "Medical & Clinical AI Expert — Talent Pool",
    department: "Medical & Clinical",
    roleType: "Domain Expert",
    workSetting: "Project-Basis",
    location: "Global (Remote)",
    eligibleCountry: "Global",
    remote: true,
    headerImageUrl: null,
    hourlyRatePhpCents: null,
    hourlyRatePhpMaxCents: null,
    hourlyRateUsdCents: null,
    hourlyRateUsdMaxCents: null,
    opportunityType: "future_project_pool",
    payUnit: "per_project",
    paySummaryNote:
      "Project-based specialist rates (USD/PHP) confirmed before you accept an assignment.",
    languagesText: "English",
    isUrgent: false,
    isActive: true,
    summary:
      "Join our verified clinical specialist talent pool for upcoming medical AI evaluation, EHR safety auditing, and clinical reasoning projects.",
    description: `Overview
ACES Intelligence maintains a verified roster of clinicians and medical specialists for upcoming AI evaluation and safety-auditing engagements. Submitting to this pool prepares your profile for priority matching as soon as clinical projects open.

What you'll do
- Identify clinical note hallucinations, fabricated diagnoses, and unsupported treatment plans against source EHR text.
- Flag dosage, allergy, renal-function, and contraindication safety risks using structured severity rubrics.
- Audit line-level evidence citations to verify clinical RAG claims map to the exact supporting source line.
- Adjudicate triage red flags, clinical reasoning chains, and patient-facing counseling drafts.

Schedule
Flexible, asynchronous remote project blocks. Availability and target hours are confirmed before each project engagement starts.

Pay & terms
Project-based specialist rates (USD or PHP) are confirmed before you accept any assignment. All clinical evaluation work is governed by a confidentiality and non-disclosure agreement (NDA).

Next steps
- Upload your profile photo and submit verifiable domain proof (redacted license, hospital badge, diploma, or public registry link) for manual admin review.
- Once approved, complete the MED-2026 calibration assessment with a score of 80% or higher to unlock this pool application.
- Matched specialists receive an ACES Workzone invitation to activate onboarding and review assignment terms.`,
    requirements: `Verifiable clinical training or active licensure (MD, DO, RN, RPh, PT, NP, PA, or qualified clinical researcher)
Strong command of clinical guidelines, pharmacology safety, and differential reasoning
High precision verifying line-by-line evidence grounding and medical terminology
Profile photo upload, approved manual domain proof review, and 80% or higher on the MED-2026 calibration assessment
Strong written English and a reliable laptop or desktop computer with stable internet access`,
    intakeForm: {
      path: "expert",
      resume: "recommended",
      sample: "none",
      credentials: "required",
      document: "none",
      expertise:
        "Clinical specialty or practice area (e.g., Internal Medicine, Nursing, Pharmacy, Cardiology, Pediatrics, Emergency Medicine)",
      language: "English",
      equipment: "Laptop or desktop computer with stable internet connection",
      eligibility:
        "Licensed or verifiable clinical practitioners (Global, remote)",
      documentLabel: "",
      minYears: 1,
      headcount: 0,
      deadline: "",
      assessment: "medical_clinical",
      questions: [
        {
          label:
            "List your clinical specialty, practice setting, and active licensure jurisdiction (omit license ID numbers).",
          required: true,
        },
        {
          label:
            "Describe any prior experience reviewing medical AI outputs, clinical rubrics, EHR documentation, or peer-reviewed literature.",
          required: false,
        },
      ],
    },
  },
  {
    id: "legal-expert-talent-pool",
    title: "Legal & Compliance AI Expert — Talent Pool",
    department: "Legal & Compliance",
    roleType: "Domain Expert",
    workSetting: "Project-Basis",
    location: "Global (Remote)",
    eligibleCountry: "Global",
    remote: true,
    headerImageUrl: null,
    hourlyRatePhpCents: null,
    hourlyRatePhpMaxCents: null,
    hourlyRateUsdCents: null,
    hourlyRateUsdMaxCents: null,
    opportunityType: "future_project_pool",
    payUnit: "per_project",
    paySummaryNote:
      "Project-based specialist rates (USD/PHP) confirmed before you accept an assignment.",
    languagesText: "English",
    isUrgent: false,
    isActive: true,
    summary:
      "Join our verified legal specialist talent pool for upcoming AI contract review, authority verification, and regulatory compliance evaluation projects.",
    description: `Overview
ACES Intelligence maintains a verified roster of attorneys, legal scholars, and compliance specialists for upcoming legal AI evaluation engagements. Joining this pool places your verified profile in our priority queue for future contract, research, and regulatory review projects.

What you'll do
- Detect fabricated case citations, invented statutory sections, and misquoted holdings in AI-generated legal memos.
- Audit contract redlines for inverted indemnity clauses, missing liability caps, and materially altered commercial terms.
- Validate jurisdictional boundaries across controlling frameworks (such as RA 10173, GDPR, and US federal or state law).
- Catch superseded clauses across original agreements and amendments, and escalate confidentiality or cross-matter leakage.

Schedule
Flexible, asynchronous remote project blocks. Expected turnaround windows and volume are shared before each assignment begins.

Pay & terms
Project-based specialist rates (USD or PHP) are confirmed before you accept any assignment. All legal evaluation work is governed by a confidentiality and non-disclosure agreement (NDA).

Next steps
- Upload your profile photo and submit verifiable domain proof (redacted bar/attorney credential, firm or in-house affiliation, law degree, or public directory link) for manual admin review.
- Once approved, complete the LEG-2026 calibration assessment with a score of 80% or higher to unlock this pool application.
- Matched specialists receive an ACES Workzone invitation to activate onboarding and review assignment terms.`,
    requirements: `Bar-admitted attorney, JD or LL.B. graduate, in-house counsel, or accredited regulatory compliance specialist
Demonstrated rigor in statutory and case-law citation verification, contract redlining, and legal analysis
Zero-tolerance accuracy for fabricated authorities, superseded clauses, and confidentiality risks
Profile photo upload, approved manual domain proof review, and 80% or higher on the LEG-2026 calibration assessment
Clear legal writing in English and a reliable laptop or desktop computer with stable internet access`,
    intakeForm: {
      path: "expert",
      resume: "recommended",
      sample: "none",
      credentials: "required",
      document: "none",
      expertise:
        "Practice area and jurisdiction (e.g., Commercial Contracts, Corporate, Data Privacy, Litigation, IP, Regulatory Compliance)",
      language: "English",
      equipment: "Laptop or desktop computer with stable internet connection",
      eligibility:
        "Bar-admitted attorneys, JD/LL.B. holders, and accredited compliance professionals (Global, remote)",
      documentLabel: "",
      minYears: 1,
      headcount: 0,
      deadline: "",
      assessment: "legal_compliance",
      questions: [
        {
          label:
            "List your primary legal practice areas, jurisdictions admitted or trained in, and bar or compliance credential name (omit ID numbers).",
          required: true,
        },
        {
          label:
            "Describe any experience with contract review, legal research auditing, or evaluating AI-generated legal memos.",
          required: false,
        },
      ],
    },
  },
  {
    id: "vlm-expert-talent-pool",
    title: "Multimodal & VLM AI Expert — Talent Pool",
    department: "Multimodal & VLM",
    roleType: "Multimodal Evaluation",
    workSetting: "Project-Basis",
    location: "Global (Remote)",
    eligibleCountry: "Global",
    remote: true,
    headerImageUrl: null,
    hourlyRatePhpCents: null,
    hourlyRatePhpMaxCents: null,
    hourlyRateUsdCents: null,
    hourlyRateUsdMaxCents: null,
    opportunityType: "future_project_pool",
    payUnit: "per_project",
    paySummaryNote:
      "Project-based specialist rates (USD/PHP) confirmed before you accept an assignment.",
    languagesText: "English",
    isUrgent: false,
    isActive: true,
    summary:
      "Join our Vision-Language Model (VLM) expert talent pool for upcoming chart, document OCR, GUI agent grounding, and multimodal reasoning projects.",
    description: `Overview
ACES Intelligence is expanding its Vision-Language Model (VLM) evaluation bench for upcoming multimodal reasoning, document intelligence, and computer-use agent projects. Because this is a technical skill track rather than a licensed domain, you can unlock calibration immediately after uploading your profile photo—no manual domain proof review is required.

What you'll do
- Diagnose chart legend series-swaps, axis misreads, and visual grounding errors across bar, line, and stacked plots.
- Separate OCR and table-extraction failures (such as dropped accounting parentheses or scaling signs) from downstream arithmetic or financial reasoning errors.
- Evaluate GUI agent trajectories, click-coordinate precision, occluded controls, and modal state preconditions.
- Verify cross-slide unit normalization, multi-page document consistency, and visual abstention when evidence is missing or illegible.

Schedule
Flexible, asynchronous remote project blocks. Scope and estimated hours are confirmed prior to accepting each assignment.

Pay & terms
Project-based specialist rates (USD or PHP) are confirmed before you accept any assignment. All multimodal project work is governed by a confidentiality and non-disclosure agreement (NDA).

Next steps
- Upload your profile photo to unlock the VLM-2026 instant skill track immediately (no manual domain proof required).
- Complete the VLM-2026 calibration assessment with a score of 80% or higher to qualify for this pool application.
- Matched specialists receive an ACES Workzone invitation to activate onboarding and review assignment terms.`,
    requirements: `Strong analytical accuracy interpreting charts, tables, financial slides, technical diagrams, and UI screenshots
Ability to distinguish visual perception or OCR extraction errors from downstream mathematical or logic failures
Background in VLM evaluation, multimodal QA, computer-use agent trajectories, or STEM and finance analytics
Profile photo upload and 80% or higher on the VLM-2026 instant skill track assessment
Clear written English and a laptop or desktop display with stable internet access`,
    intakeForm: {
      path: "ai",
      resume: "recommended",
      sample: "optional",
      credentials: "optional",
      document: "none",
      expertise:
        "Multimodal focus (e.g., Chart & Table QA, Document OCR, Financial/STEM Visual Reasoning, GUI/Computer-Use Grounding)",
      language: "English",
      equipment:
        "Laptop or desktop computer with clear display and stable internet connection",
      eligibility:
        "Multimodal AI evaluators, data analysts, STEM/finance reviewers, and VLM specialists (Global, remote)",
      documentLabel: "",
      minYears: 0,
      headcount: 0,
      deadline: "",
      assessment: "vlm_multimodal",
      questions: [
        {
          label:
            "Which multimodal tasks have you evaluated or built rubrics for (charts, tables/OCR, financial slides, GUI agents, diagrams, or code)?",
          required: true,
        },
        {
          label:
            "Share a brief note on your experience diagnosing visual grounding versus reasoning errors in Vision-Language Models.",
          required: false,
        },
      ],
    },
  },
];

/**
 * Idempotently inserts the default Medical, Legal, and VLM expert talent pool
 * projects. Uses `onConflictDoNothing` on `jobs.id` so subsequent deploys never
 * overwrite admin edits to rates, copy, or active status.
 */
export async function ensureExpertTalentPoolProjects(
  database: ReturnType<typeof db>,
  now: Date = new Date(),
): Promise<{ inserted: number; total: number; ids: string[] }> {
  const rows = EXPERT_TALENT_POOL_PROJECTS.map((project, idx) => ({
    ...project,
    createdAt: new Date(now.getTime() - idx * 1000),
  }));
  const inserted = await database
    .insert(jobs)
    .values(rows)
    .onConflictDoNothing({ target: jobs.id })
    .returning({ id: jobs.id });
  return {
    inserted: inserted.length,
    total: EXPERT_TALENT_POOL_PROJECTS.length,
    ids: inserted.map((row) => row.id),
  };
}
