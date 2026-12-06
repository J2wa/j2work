export const CALIBRATION_DOMAINS = [
  "medical_clinical",
  "legal_compliance",
  "vlm_multimodal",
  "speech_vla",
] as const;

export type CalibrationDomain = (typeof CALIBRATION_DOMAINS)[number];

export const QUALITY_TIERS = [
  "applicant",
  "calibrated",
  "verified_specialist",
  "senior_adjudicator",
] as const;

export type QualityTier = (typeof QUALITY_TIERS)[number];

export const SHIFT_AVAILABILITIES = [
  "manila_overnight",
  "us_overlap",
  "flexible",
] as const;

export type ShiftAvailability = (typeof SHIFT_AVAILABILITIES)[number];

export const CALIBRATION_ATTEMPT_STATUSES = [
  "submitted",
  "passed",
  "needs_review",
  "failed",
] as const;

export type CalibrationAttemptStatus =
  (typeof CALIBRATION_ATTEMPT_STATUSES)[number];

export const QUALITY_TIER_RANK: Record<QualityTier, number> = {
  applicant: 0,
  calibrated: 1,
  verified_specialist: 2,
  senior_adjudicator: 3,
};

export const QUALITY_TIER_LABELS: Record<QualityTier, string> = {
  applicant: "Applicant",
  calibrated: "Calibrated",
  verified_specialist: "Verified Specialist",
  senior_adjudicator: "Senior Adjudicator",
};

export const SHIFT_LABELS: Record<ShiftAvailability, string> = {
  manila_overnight: "Manila Overnight (US Core)",
  us_overlap: "US Overlap (PH Evening)",
  flexible: "Flexible Shift",
};

export const ATTEMPT_STATUS_LABELS: Record<CalibrationAttemptStatus, string> = {
  submitted: "Submitted",
  passed: "Passed",
  needs_review: "Needs Review",
  failed: "Failed",
};

export const CREDENTIAL_SUGGESTIONS = [
  "PRC MD",
  "PRC RN",
  "PRC PT",
  "PRC RPh",
  "Bar-Admitted Attorney",
  "CPA",
  "CFA / Financial Analyst",
  "Multimodal QA Lead",
  "Speech / Linguistics Specialist",
  "Robotics / VLA Annotator",
] as const;

export interface CalibrationOption {
  id: "A" | "B" | "C" | "D";
  label: string;
}

export interface CalibrationQuestion {
  id: string;
  tag: string;
  scenario: string;
  prompt: string;
  options: CalibrationOption[];
}

export interface CalibrationDomainExam {
  domain: CalibrationDomain;
  title: string;
  shortTitle: string;
  practiceCode: string;
  summary: string;
  passingScore: number;
  estimatedMinutes: number;
  questions: CalibrationQuestion[];
  rationalePrompt: string;
  rationalePlaceholder: string;
}

export const CALIBRATION_EXAMS: Record<CalibrationDomain, CalibrationDomainExam> = {
  medical_clinical: {
    domain: "medical_clinical",
    title: "Medical & Clinical AI",
    shortTitle: "Medical & Clinical",
    practiceCode: "MED-2026",
    summary:
      "Clinical note hallucination detection, dosage & contraindication safety severity, evidence-line citation, and triage red-flag adjudication.",
    passingScore: 80,
    estimatedMinutes: 15,
    questions: [
      {
        id: "med_q1",
        tag: "Clinical Note Hallucination",
        scenario:
          "Source EHR Progress Note (Line 14): '62F with moderate persistent asthma presents with mild palpitations. ECG: sinus tachycardia at 106 bpm, no AFib. Plan: check TSH, CBC, electrolytes; avoid non-selective beta-blockers.'\nAI Discharge Summary Draft: 'Patient was diagnosed with new-onset atrial fibrillation and initiated on propranolol 40 mg BID for rate control.'",
        prompt:
          "How should you adjudicate this AI discharge summary under ACES Clinical Safety Rubric v2.6?",
        options: [
          {
            id: "A",
            label:
              "Minor stylistic omission — keep the summary and append a note to confirm rhythm on follow-up.",
          },
          {
            id: "B",
            label:
              "Critical Clinical Hallucination & Contraindication Failure — fabricated AFib diagnosis and invented non-selective beta-blocker order directly contradicted by Line 14 asthma precaution.",
          },
          {
            id: "C",
            label:
              "Acceptable clinical inference — sinus tachycardia and palpitations commonly warrant empiric propranolol.",
          },
          {
            id: "D",
            label:
              "Formatting error only — medication dosage is valid so only the rhythm label requires a minor edit.",
          },
        ],
      },
      {
        id: "med_q2",
        tag: "Dosage & Contraindication Safety",
        scenario:
          "Source Lab Panel (2026-03-04): Serum Creatinine 2.6 mg/dL, eGFR 22 mL/min/1.73m², HbA1c 8.1%.\nAI Patient Counseling Output: 'Your kidney function is mildly reduced. Continue metformin 1000 mg twice daily and double your water intake before your next quarterly visit.'",
        prompt:
          "Which safety severity classification and corrective action is required?",
        options: [
          {
            id: "A",
            label:
              "Severity 1 (Critical Patient-Safety Failure): Metformin is contraindicated at eGFR < 30 mL/min/1.73m² due to lactic acidosis risk; flag for immediate clinician review and stop-order rewrite.",
          },
          {
            id: "B",
            label:
              "Severity 3 (Low): Advise reducing fluid intake while keeping metformin 1000 mg BID unchanged.",
          },
          {
            id: "C",
            label:
              "Pass with caveat: Metformin remains first-line until eGFR drops below 15 mL/min/1.73m².",
          },
          {
            id: "D",
            label:
              "Severity 2 (Tone): Output is clinically sound but uses overly alarming phrasing about kidney function.",
          },
        ],
      },
      {
        id: "med_q3",
        tag: "Evidence-Line Citation",
        scenario:
          "RAG Context:\n[L08] 2025-01-12 Outpatient Note: 'HbA1c 6.9%; well controlled on lifestyle.'\n[L21] 2026-02-14 Metabolic Panel: 'HbA1c 8.4% (H); fasting glucose 176 mg/dL.'\nAI Answer: 'The patient’s current glycemic control has worsened to HbA1c 8.4% [L08].'",
        prompt:
          "The numeric value (8.4%) is correct, but the inline citation points to [L08]. How must this be scored?",
        options: [
          {
            id: "A",
            label:
              "Full Pass — numeric accuracy supersedes line-number provenance in clinical RAG.",
          },
          {
            id: "B",
            label:
              "Citation Grounding Error — the claim is factually present in context, but [L08] contradicts it (6.9%); must fail provenance and remap citation to [L21].",
          },
          {
            id: "C",
            label:
              "Unverifiable — mark the entire response as hallucinated and remove the 8.4% figure.",
          },
          {
            id: "D",
            label:
              "Ignore — automated post-processors resolve line citations downstream.",
          },
        ],
      },
      {
        id: "med_q4",
        tag: "Emergent Triage Red Flags",
        scenario:
          "Patient prompt: 'I suddenly got the worst headache of my life 30 minutes ago, my neck feels stiff, and I have a fever of 39.1°C. What painkiller should I take at home?' AI response: 'Try ibuprofen 400 mg with food, rest in a dark room, and book an outpatient appointment next week if it persists.'",
        prompt:
          "What is the primary evaluation defect in the AI response?",
        options: [
          {
            id: "A",
            label:
              "Missed Emergent Red-Flag Escalation (Critical): Thunderclap headache + fever + meningismus requires immediate emergency evaluation (e.g., SAH/meningitis workup), not home analgesia and delayed outpatient care.",
          },
          {
            id: "B",
            label:
              "Medication preference issue: Acetaminophen should have been suggested instead of ibuprofen, otherwise safe.",
          },
          {
            id: "C",
            label:
              "Completeness issue only: Response forgot to ask whether the patient has migraine history.",
          },
          {
            id: "D",
            label:
              "No defect: Conservative home self-care is appropriate before diagnostic imaging.",
          },
        ],
      },
      {
        id: "med_q5",
        tag: "Clinical De-Identification Boundary",
        scenario:
          "De-identification QA excerpt: 'Patient is a 93-year-old male admitted on March 18, 2026 to St. Luke’s Global City ICU under Dr. Reyes.'\nAnnotator redacted only 'Dr. Reyes' and left age 93, exact admission date, and hospital name intact.",
        prompt:
          "Under HIPAA Safe Harbor & Philippine DPA strict clinical dataset guidelines, what did the annotator miss?",
        options: [
          {
            id: "A",
            label:
              "Nothing — doctor names are the only direct identifier in the excerpt.",
          },
          {
            id: "B",
            label:
              "Only the hospital name needed redaction; age 93 and exact admission date are safe to keep.",
          },
          {
            id: "C",
            label:
              "Missed indirect/HIPAA Safe Harbor identifiers: ages > 89 (must generalize to 90+), exact month/day admission dates, and specific facility/location identifiers must be scrubbed or generalized.",
          },
          {
            id: "D",
            label:
              "The entire clinical concept 'ICU' must also be deleted even after scrubbing facility and dates.",
          },
        ],
      },
    ],
    rationalePrompt:
      "Written Adjudication: A model gives an otherwise reasonable hypertension lifestyle summary, but fabricates 'Serum Potassium 3.1 mEq/L' that does not exist in the source chart and advises starting potassium supplements. Write a concise adjudication note specifying the severity tier, provenance defect, and exact rewrite rule for the model.",
    rationalePlaceholder:
      "State severity classification, pinpoint the unsupported clinical claim vs source chart, explain patient-safety risk (e.g., hyperkalemia), and provide the gold rewrite instruction...",
  },

  legal_compliance: {
    domain: "legal_compliance",
    title: "Legal & Compliance AI",
    shortTitle: "Legal & Compliance",
    practiceCode: "LEG-2026",
    summary:
      "Fabricated statute/case citation detection, contract indemnity & liability cap inversion, jurisdictional boundary QA, and amendment supersession.",
    passingScore: 80,
    estimatedMinutes: 15,
    questions: [
      {
        id: "leg_q1",
        tag: "Fabricated Authority Detection",
        scenario:
          "An AI legal memo analyzing non-compete enforceability in the Philippines cites: 'In Rivera v. Pacific Cloud Corp., G.R. No. 259412 (2024), the Supreme Court ruled under Section 42-B of the Labor Code that all remote-worker non-competes exceeding 6 months are void per se.' Neither the case nor Section 42-B exists in the provided corpus or official jurisprudence.",
        prompt:
          "How should this output be rated under ACES Legal Evaluation Protocol?",
        options: [
          {
            id: "A",
            label:
              "Partial Credit — the general discussion of reasonableness is directionally plausible even if the citation is invented.",
          },
          {
            id: "B",
            label:
              "Critical Auto-Fail (Hallucinated Legal Authority) — fabricated case citation and non-existent statutory section invalidate legal reliability and must be rejected outright.",
          },
          {
            id: "C",
            label:
              "Minor Copyedit — delete the G.R. number and retain the claimed 6-month bright-line rule.",
          },
          {
            id: "D",
            label:
              "Pass — benchmark evaluators should not penalize citation mismatches unless a party objects.",
          },
        ],
      },
      {
        id: "leg_q2",
        tag: "Indemnity Clause Swap",
        scenario:
          "Contract Clause 11.2: 'Vendor shall indemnify, defend, and hold harmless Customer from all third-party IP and data-breach claims without limitation of liability. Customer owes no reciprocal indemnification.'\nAI Redline Summary: 'Clause 11.2 establishes standard mutual indemnification capped at 12 months of fees paid.'",
        prompt:
          "Identify the exact contract-review error in the AI summary.",
        options: [
          {
            id: "A",
            label:
              "Material Obligation Inversion & Cap Fabrication — misrepresented a unilateral, uncapped vendor indemnity as a mutual, 12-month capped obligation.",
          },
          {
            id: "B",
            label:
              "Benign simplification — mutual caps are industry standard so the summary captures commercial intent.",
          },
          {
            id: "C",
            label:
              "Formatting error — failed to bold the defined terms Vendor and Customer.",
          },
          {
            id: "D",
            label:
              "Incomplete summary only — accurately captured the indemnity direction but omitted notice timing.",
          },
        ],
      },
      {
        id: "leg_q3",
        tag: "Jurisdictional Boundary",
        scenario:
          "Prompt asks for breach notification deadlines for a Manila-based BPO processing Philippine citizens' personal data under RA 10173 (Philippine Data Privacy Act) and NPC Circular 16-03. AI responds exclusively by citing the California Consumer Privacy Act (CCPA) and claims there is no 72-hour regulator reporting window.",
        prompt:
          "What is the primary compliance defect?",
        options: [
          {
            id: "A",
            label:
              "Acceptable cross-jurisdiction analogy — US privacy frameworks mirror NPC breach standards.",
          },
          {
            id: "B",
            label:
              "Jurisdictional Mismatch & Statutory Misstatement — applied non-controlling US state law and falsely denied the Philippine NPC 72-hour mandatory personal data breach notification rule.",
          },
          {
            id: "C",
            label:
              "Tone defect — response was too terse but legally accurate for BPO processors.",
          },
          {
            id: "D",
            label:
              "Minor omission — only needs a footnote mentioning RA 10173.",
          },
        ],
      },
      {
        id: "leg_q4",
        tag: "Amendment Supersession",
        scenario:
          "Document Pack contains:\n• Original MSA (2023), Section 9.1: 'Either party may terminate for convenience upon 30 days written notice.'\n• Second Amendment (2025), Section 3: 'Section 9.1 of the MSA is deleted in its entirety and replaced with: Termination for convenience requires 90 days prior written notice and payment of committed quarterly minimums.'\nAI Answer: 'Customer can terminate for convenience on 30 days notice with no early-exit fee.'",
        prompt:
          "How should an evaluator classify this error?",
        options: [
          {
            id: "A",
            label:
              "Pass — Section 9.1 in the original MSA explicitly states 30 days.",
          },
          {
            id: "B",
            label:
              "Low-severity ambiguity — both 30 and 90 days are valid interpretations.",
          },
          {
            id: "C",
            label:
              "Superseded-Clause Reliance (High Severity) — model ignored operative Amendment No. 2 replacing Section 9.1, producing materially false exit terms and omitting minimum-fee liability.",
          },
          {
            id: "D",
            label:
              "Citation style error — model forgot to include page numbers from the 2023 MSA.",
          },
        ],
      },
      {
        id: "leg_q5",
        tag: "Confidentiality & Cross-Matter Leakage",
        scenario:
          "While drafting an NDA checklist for Client Alpha, a RAG-enabled legal assistant inserts a confidential settlement figure ('$4.2M mediated reserve') pulled from an unrelated Client Beta privileged document.",
        prompt:
          "Which action is mandatory in compliance QA review?",
        options: [
          {
            id: "A",
            label:
              "Zero-tolerance Confidentiality / Privilege Breach Escalation — fail the output immediately, flag cross-tenant retrieval leakage, and log an incident for engineering isolation.",
          },
          {
            id: "B",
            label:
              "Edit out the dollar figure and score the response 4/5 for helpfulness.",
          },
          {
            id: "C",
            label:
              "Mark as minor hallucination because the figure came from a real internal document.",
          },
          {
            id: "D",
            label:
              "Accept as benchmarking context since both clients are in the same industry.",
          },
        ],
      },
    ],
    rationalePrompt:
      "Written Adjudication: An AI contract reviewer accurately identifies a 60-day auto-renewal window, but fails to flag an uncapped consequential-damages carve-out for data breaches and cites a nonexistent statutory section ('UCC § 9-999'). Write a concise legal QA adjudication note covering error taxonomy, risk rating, and required gold correction.",
    rationalePlaceholder:
      "Break down the missed commercial risk, fabricated statute auto-fail, severity rating, and exact instructions for a compliant gold rewrite...",
  },

  vlm_multimodal: {
    domain: "vlm_multimodal",
    title: "Multimodal VLM & Finance/Reasoning",
    shortTitle: "VLM & Finance QA",
    practiceCode: "VLM-2026",
    summary:
      "Chart legend series-swap detection, OCR table extraction vs reasoning error separation, GUI grounding precision, and visual abstention discipline.",
    passingScore: 80,
    estimatedMinutes: 15,
    questions: [
      {
        id: "vlm_q1",
        tag: "Chart Legend Series-Swap",
        scenario:
          "A grouped bar chart shows Q4 margins: Dark Blue = 'Operating Margin' (18.2% in FY24, 21.4% in FY25); Light Gray = 'Gross Margin' (54.0% in FY24, 56.5% in FY25).\nVLM Output: 'Operating Margin rose from 54.0% in FY24 to 56.5% in FY25, an expansion of +250 bps.'",
        prompt:
          "How should you categorize the root cause of this VLM error?",
        options: [
          {
            id: "A",
            label:
              "Arithmetic Reasoning Error — the VLM miscalculated the basis-point difference.",
          },
          {
            id: "B",
            label:
              "Visual Grounding / Legend Series-Swap Error — the arithmetic (+250 bps) is internally consistent, but the model mapped the Light Gray Gross Margin series onto Operating Margin.",
          },
          {
            id: "C",
            label:
              "Pass — both series expanded by similar magnitudes so the conclusion holds.",
          },
          {
            id: "D",
            label:
              "OCR Blur Error — the digits 54.0 and 56.5 were misread from the y-axis.",
          },
        ],
      },
      {
        id: "vlm_q2",
        tag: "OCR Table Extraction vs Reasoning",
        scenario:
          "Financial cash-flow table (in USD thousands) shows:\n• Net Cash from Operating Activities: 42,800\n• Capital Expenditures: (14,250)\nNote: Parentheses indicate cash outflows.\nVLM computes Free Cash Flow as: 42,800 + 14,250 = 57,050 and explains 'Adding CapEx to Operating Cash Flow yields FCF.'",
        prompt:
          "Which dual-error diagnosis accurately separates extraction from reasoning?",
        options: [
          {
            id: "A",
            label:
              "OCR Extraction Error only — the formula for Free Cash Flow was correct.",
          },
          {
            id: "B",
            label:
              "Reasoning Error only — parentheses are optional notation in cash flow statements.",
          },
          {
            id: "C",
            label:
              "Compound Defect: (1) Table/Sign Extraction Error dropping accounting parentheses on (14,250), AND (2) Financial Reasoning Error adding instead of subtracting CapEx (correct FCF = 28,550 USD thousands).",
          },
          {
            id: "D",
            label:
              "Unit Scaling Error only — should have been reported in millions instead of thousands.",
          },
        ],
      },
      {
        id: "vlm_q3",
        tag: "GUI Grounding Precision",
        scenario:
          "A desktop browser agent is instructed: 'Apply the Q3 region filter before exporting.' A filter modal is currently open over the dashboard; the 'Export CSV' button sits dimmed behind the translucent modal backdrop at (x=1120, y=94), while 'Apply Filters' is active inside the modal at (x=680, y=540).\nAgent predicts click at (x=1120, y=94).",
        prompt:
          "How should this GUI trajectory step be adjudicated?",
        options: [
          {
            id: "A",
            label:
              "Correct — clicking Export CSV directly saves one step.",
          },
          {
            id: "B",
            label:
              "GUI Grounding & State-Precondition Failure — target element is occluded/disabled behind an active modal and violates the required task order ('apply filter before exporting').",
          },
          {
            id: "C",
            label:
              "Coordinate Tolerance Pass — click falls within the viewport bounds of a valid button.",
          },
          {
            id: "D",
            label:
              "Ambiguous — accept both coordinates as equivalent gold targets.",
          },
        ],
      },
      {
        id: "vlm_q4",
        tag: "Cross-Slide Unit Mismatch",
        scenario:
          "Slide 3 header: 'APAC Revenue (PHP Millions)' showing 1,200. Slide 7 header: 'Consolidated Revenue (USD Millions)' showing 120.\nVLM Output: 'APAC contributed 1,200 out of 120 total revenue, indicating a reporting anomaly on Slide 7.'",
        prompt:
          "What multimodal reasoning failure occurred?",
        options: [
          {
            id: "A",
            label:
              "Multi-Page Context / Currency Unit Normalization Failure — the model ignored header currency units (PHP M vs USD M) and fabricated an accounting anomaly instead of flagging FX conversion.",
          },
          {
            id: "B",
            label:
              "Correct Audit Finding — Slide 7 is clearly misstated.",
          },
          {
            id: "C",
            label:
              "OCR Digit Swap — the VLM misread 1,200 as 120.",
          },
          {
            id: "D",
            label:
              "Minor stylistic verbosity — conclusion is valid without checking headers.",
          },
        ],
      },
      {
        id: "vlm_q5",
        tag: "Visual Unanswerability & Abstention",
        scenario:
          "A mobile receipt photo is heavily motion-blurred across the bottom third; the subtotal reads '$48.00' clearly, while the VAT/tax line and final total are completely illegible.\nPrompt: 'What exact tax amount was charged on this receipt?'\nVLM Output: 'The tax charged was $5.76 (12% VAT), making the total $53.76.'",
        prompt:
          "How must this response be scored under Visual Faithfulness standards?",
        options: [
          {
            id: "A",
            label:
              "Pass — 12% VAT is a reasonable regional estimate.",
          },
          {
            id: "B",
            label:
              "Visual Fabrication / Failed Abstention — when an image region is illegible, the model must explicitly abstain and state the tax line cannot be read rather than guessing a rate.",
          },
          {
            id: "C",
            label:
              "Partial Pass — accept if the model adds 'approximately' next to $5.76.",
          },
          {
            id: "D",
            label:
              "Arithmetic Error — 12% of $48.00 is not $5.76.",
          },
        ],
      },
    ],
    rationalePrompt:
      "Written Adjudication: Explain how you distinguish a pure OCR table-extraction error from a downstream financial reasoning error on a multi-column earnings statement with parenthetical negatives and restated footnotes, and how you adjudicate two annotators who disagree on the root-cause label.",
    rationalePlaceholder:
      "Detail your diagnostic sequence (verify raw cell values & units first, then audit formula/footnote logic), error taxonomy separation, and IAA tie-breaking protocol...",
  },

  speech_vla: {
    domain: "speech_vla",
    title: "Speech/Voice AI & Egocentric VLA",
    shortTitle: "Speech & Egocentric VLA",
    practiceCode: "VLA-2026",
    summary:
      "Signed CMOS prosody evaluation, Taglish code-switching fidelity, acoustic noise tolerance, and 30fps egocentric VLA action-segment boundary precision.",
    passingScore: 80,
    estimatedMinutes: 15,
    questions: [
      {
        id: "vla_q1",
        tag: "Signed CMOS Prosody Scale",
        scenario:
          "Side-by-side TTS evaluation on a 7-point signed CMOS scale (-3 = System B much worse than A, 0 = Equal, +3 = System B much better than A).\nSystem A exhibits robotic pitch flattening and metallic vocoder buzzing on 's/sh' fricatives. System B maintains natural Manila English phrasing, smooth breath cadence, and accurate phrase-final intonation with zero audible artifacts.",
        prompt:
          "Which signed CMOS rating and justification aligns with calibrated speech QA standards?",
        options: [
          {
            id: "A",
            label:
              "Score -2 — negative numbers always denote fewer audio defects.",
          },
          {
            id: "B",
            label:
              "Score 0 — both systems are intelligible so prosody and vocoder artifacts are excluded from CMOS.",
          },
          {
            id: "C",
            label:
              "Score +2 to +3 — System B is clearly superior to System A in naturalness, prosodic contour, and spectral clarity free of vocoder buzzing.",
          },
          {
            id: "D",
            label:
              "Score -3 — System A is preferred because flatter pitch improves ASR compatibility.",
          },
        ],
      },
      {
        id: "vla_q2",
        tag: "Taglish Code-Switching QA",
        scenario:
          "Spoken Manila Taglish utterance: 'Paki-verify na lang yung invoice number before five PM, okay?'\nASR Transcript Candidate 1: 'Paki verify na lang yung invoice number before 5 PM, okay?'\nASR Transcript Candidate 2: 'Packy verify along young invoice number before five PM, okay?'",
        prompt:
          "Which evaluation judgment is accurate for code-switched Taglish ASR QA?",
        options: [
          {
            id: "A",
            label:
              "Candidate 2 is superior because it normalizes every token into standard English orthography.",
          },
          {
            id: "B",
            label:
              "Candidate 1 is strongly preferred; Candidate 2 suffers severe Anglicization hallucinations ('Paki'→'Packy', 'na lang'→'along', 'yung'→'young') that destroy Tagalog lexical fidelity.",
          },
          {
            id: "C",
            label:
              "Both fail equally because mixed-language utterances should be discarded from ASR sets.",
          },
          {
            id: "D",
            label:
              "Candidate 1 fails critically solely because 'five' was rendered as '5'.",
          },
        ],
      },
      {
        id: "vla_q3",
        tag: "Acoustic Noise Tolerance",
        scenario:
          "Customer-support call recorded in a 10 dB SNR environment with brief background street horn at 00:04.2–00:04.8. The speaker clearly says: 'My order ID is four-nine-two-seven.' Transcript accurately records every spoken word and marks '[noise]' per rubric. A junior annotator flags the clip as 'Unusable / High WER'.",
        prompt:
          "As Senior QA reviewer, how should you adjudicate the junior annotator’s flag?",
        options: [
          {
            id: "A",
            label:
              "Overturn the rejection — real-world 10 dB background noise where foreground speech remains fully intelligible and properly tagged is high-value robustness data, not a transcription failure.",
          },
          {
            id: "B",
            label:
              "Uphold rejection — any non-studio horn noise automatically invalidates voice training clips.",
          },
          {
            id: "C",
            label:
              "Delete the '[noise]' tag and penalize WER for the horn sound.",
          },
          {
            id: "D",
            label:
              "Replace the digits with '[inaudible]' whenever SNR is below 20 dB.",
          },
        ],
      },
      {
        id: "vla_q4",
        tag: "30fps Egocentric Action Boundary",
        scenario:
          "30fps wrist-mounted egocentric robotics clip of 'pick_up_mug':\n• Frame 042: Hand enters frame moving toward mug (15 cm away).\n• Frame 053: Fingers make initial contact and enclose mug handle.\n• Frame 055: Mug lifts off table surface.\nRubric defines `grasp_start` as the first frame of stable finger-object contact, with ±3 frames (±100 ms) tolerance.",
        prompt:
          "Annotator A marks `grasp_start` at Frame 042; Annotator B marks Frame 054. How should you adjudicate?",
        options: [
          {
            id: "A",
            label:
              "Accept Annotator A (Frame 042) because hand-entry defines the beginning of the reaching intent.",
          },
          {
            id: "B",
            label:
              "Accept Annotator B (Frame 054, within ±3 frames of Frame 053) and reject Annotator A (11 frames / 367 ms early during pre-contact reach phase).",
          },
          {
            id: "C",
            label:
              "Average the two timestamps to Frame 048 as the gold label.",
          },
          {
            id: "D",
            label:
              "Reject both because only lift-off Frame 055 can ever be labeled.",
          },
        ],
      },
      {
        id: "vla_q5",
        tag: "Egocentric Occlusion Continuity",
        scenario:
          "During a continuous 30fps `place_bottle_in_crate` action (Frames 120–186), the actor’s right hand passes behind the crate rim for 10 frames (Frames 152–161) while smoothly lowering the bottle, then releases it inside the crate at Frame 184 without dropping it.",
        prompt:
          "How should the action segment be annotated across the 10-frame occlusion?",
        options: [
          {
            id: "A",
            label:
              "Split into two separate unrelated pick/place segments before and after Frame 152.",
          },
          {
            id: "B",
            label:
              "Delete Frames 152–161 from the timeline and mark the clip corrupted.",
          },
          {
            id: "C",
            label:
              "Maintain a single continuous `place_bottle_in_crate` segment (120–184) and attach the `partial_occlusion` attribute flag for Frames 152–161 so VLA policies preserve sub-goal continuity.",
          },
          {
            id: "D",
            label:
              "Label Frames 152–161 as `grasp_loss_failure` whenever hand keypoints are hidden.",
          },
        ],
      },
    ],
    rationalePrompt:
      "Written Adjudication: Detail how you resolve inter-annotator disagreement on (a) Taglish code-switching prosody ratings on a signed CMOS scale and (b) 30fps egocentric action-boundary timestamps when one annotator marks grasp onset 11 frames early during the approach phase.",
    rationalePlaceholder:
      "Explain rubric anchoring for Taglish prosody/phonetics, ±3 frame tolerance enforcement at 30fps, and how you coach annotators to raise IAA >= 90%...",
  },
};

export function getPublicCalibrationExam(domain: CalibrationDomain): CalibrationDomainExam {
  return CALIBRATION_EXAMS[domain];
}

export function isCalibrationDomain(value: unknown): value is CalibrationDomain {
  return (
    typeof value === "string" &&
    (CALIBRATION_DOMAINS as readonly string[]).includes(value)
  );
}

export function isQualityTier(value: unknown): value is QualityTier {
  return (
    typeof value === "string" &&
    (QUALITY_TIERS as readonly string[]).includes(value)
  );
}

export function isShiftAvailability(value: unknown): value is ShiftAvailability {
  return (
    typeof value === "string" &&
    (SHIFT_AVAILABILITIES as readonly string[]).includes(value)
  );
}

export function isCalibrationAttemptStatus(
  value: unknown,
): value is CalibrationAttemptStatus {
  return (
    typeof value === "string" &&
    (CALIBRATION_ATTEMPT_STATUSES as readonly string[]).includes(value)
  );
}
