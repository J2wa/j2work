import { P3_SYNTHETIC_FIXTURES } from "./p3-fixtures";
import { verifyCareersSignerAssertion } from "./signer-adapter";

export interface LocalStubOfferFixture {
  offerId: string;
  projectId: string;
  projectAlias: string;
  targetApplicantId: string;
  status: "pending_workzone_review";
}

/**
 * Default local stub fixtures representing Workzone-owned offers for Batch 1
 * local testing. Careers NEVER stores project terms, signatures, or activation
 * decisions; those remain strictly inside Workzone (Prompt 5).
 */
export function defaultWorkzoneOfferStubFixtures(): LocalStubOfferFixture[] {
  const customRaw = process.env.CAREERS_WORKZONE_OFFER_STUB_FIXTURES?.trim();
  if (customRaw) {
    try {
      const parsed = JSON.parse(customRaw);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (item): item is LocalStubOfferFixture =>
            item &&
            typeof item === "object" &&
            typeof item.offerId === "string" &&
            typeof item.projectId === "string" &&
            typeof item.projectAlias === "string" &&
            typeof item.targetApplicantId === "string" &&
            item.status === "pending_workzone_review",
        );
        if (valid.length > 0) return valid;
      }
    } catch {
      // Ignore malformed custom fixture JSON and fall back to defaults.
    }
  }
  return [
    {
      offerId: P3_SYNTHETIC_FIXTURES.externalFixtures.offers.OFFER_A_C1,
      projectId: P3_SYNTHETIC_FIXTURES.externalFixtures.projects.A,
      projectAlias: "A",
      targetApplicantId: P3_SYNTHETIC_FIXTURES.applicants.C1.id,
      status: "pending_workzone_review",
    },
    {
      offerId: P3_SYNTHETIC_FIXTURES.externalFixtures.offers.OFFER_B_C2,
      projectId: P3_SYNTHETIC_FIXTURES.externalFixtures.projects.B,
      projectAlias: "B",
      targetApplicantId: P3_SYNTHETIC_FIXTURES.applicants.C2.id,
      status: "pending_workzone_review",
    },
  ];
}

export type WorkzoneOfferStubResult =
  | {
      ok: true;
      boundaryMode: "local_stub";
      offerId: string;
      projectId: string;
      applicantId: string;
      status: "pending_workzone_review";
      ownership: {
        identityVerifiedBy: "aces-careers";
        termsOwnedBy: "aces-workzone";
        signatureOwnedBy: "aces-workzone";
        activationOwnedBy: "aces-workzone";
      };
      workzoneReviewHandoffPath: string;
      grantsCreated: {
        employeeAccount: false;
        projectMembership: false;
        signatureRecordedInCareers: false;
      };
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
    };

/**
 * Local stub boundary simulating Workzone validating a Careers signer
 * assertion for an individual offer review. Rejects cross-applicant access
 * (e.g. C2 attempting to open C1's offer).
 */
export function reviewWorkzoneOfferViaLocalStub(input: {
  assertionToken: string;
  offerId: string;
  secret: string;
  fixtures?: LocalStubOfferFixture[];
  now?: Date;
}): WorkzoneOfferStubResult {
  const verified = verifyCareersSignerAssertion(
    input.assertionToken,
    input.secret,
    input.now,
  );
  if (!verified.ok) {
    return {
      ok: false,
      status: 401,
      code: verified.code,
      error: verified.error,
    };
  }

  const offers = input.fixtures ?? defaultWorkzoneOfferStubFixtures();
  const offer = offers.find((item) => item.offerId === input.offerId);
  if (!offer) {
    return {
      ok: false,
      status: 404,
      code: "offer_not_found",
      error: "Offer was not found in the local Workzone boundary stub.",
    };
  }

  if (offer.targetApplicantId !== verified.payload.applicantId) {
    return {
      ok: false,
      status: 403,
      code: "signer_applicant_mismatch",
      error: "Verified signer identity does not match the target applicant for this offer.",
    };
  }

  return {
    ok: true,
    boundaryMode: "local_stub",
    offerId: offer.offerId,
    projectId: offer.projectId,
    applicantId: verified.payload.applicantId,
    status: offer.status,
    ownership: {
      identityVerifiedBy: "aces-careers",
      termsOwnedBy: "aces-workzone",
      signatureOwnedBy: "aces-workzone",
      activationOwnedBy: "aces-workzone",
    },
    workzoneReviewHandoffPath: `/workzone/offers/${encodeURIComponent(offer.offerId)}/review`,
    grantsCreated: {
      employeeAccount: false,
      projectMembership: false,
      signatureRecordedInCareers: false,
    },
  };
}
