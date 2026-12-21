# P3-careers.md — Prompt 3 Handoff: Careers Intake, Applicant Identity, Eligibility & Signer Adapter

- **Repository owned:** `J2wa/j2work` (ACES Careers)
- **Starting revision (`main`):** `2fcff77d50129ade7dcd8c252de8e3605adc4cc6`
- **Local isolated branch:** `feat/p3-careers-identity-eligibility` (local only; no push, merge, deployment, shared DB migration, DNS change, or live mail)
- **Privacy notice version:** `2026-12-careers-v1`
- **Event / interface schema version:** `1.0`

---

## 1. Repository Review & Differences From Baseline Plan

### Findings from existing `J2wa/j2work` at `2fcff77`

1. **Applicant profiles (`applicants` table):** Better Auth credential users with stable `id`, unique `email`, unused `email_verified` boolean (`false`), `role` (`user`/`admin`), `banned`, `phone`, `preferred_work_setting`, `referred_by`, `resume_url`, `resume_name`, `talent_pool_opt_in` (unversioned boolean), and `interested_roles`. Lacked structured `skills`, `languages`, `time_zone`, `available_hours_per_week`, `availability_confirmed_at`, versioned privacy-notice consent fields, and monotonic `eligibility_sequence`.
2. **Applications & résumé versions (`applications`, `resume_uploads`):** Unique `(applicant_id, job_id)` index (`one_application_per_job`) already preserved `applications.resume_url` at submission time, while replacing a profile résumé updated `applicants.resume_url` for future applications. Added explicit immutable `resume_versions` rows plus `applications.resume_version_id`, `resume_name`, `intake_source`, and `email_intake_ref`.
3. **Consent:** Legacy `talent_pool_opt_in` had no privacy notice version, decision timestamp, or withdrawal record. Migration `0008_p3_identity_consent_eligibility.sql` is strictly additive and **never** upgrades legacy `talent_pool_opt_in = 1` or missing rows into versioned consent (`resolveConsentState` classifies them as `legacy_missing_version` with `current: false`).
4. **Email verification:** Previously unconfigured. Implemented mock-only personal email verification (`email_verification_tokens` hashed with SHA-256 + `mock_email_outbox` local persistent store; zero Resend calls).
5. **Recruiter controls:** Previously only `adminAccess()` (`role === "admin"`) existed. Added `recruiterAccess()` (`role === "recruiter" || role === "admin"`) strictly scoped to `/api/recruiter/*`, keeping `/api/admin/*` restricted to `role === "admin"`.
6. **Applicant email history:** `applicant_email_history` and `application_emails` store recruiter/applicant communications and are **strictly excluded** from all Workzone eligibility responses and outbox events.

### Differences & Environment Notes

- `J2wa/j2work` was not pre-mounted under `/home/antigravity/J2wa`; it was cloned locally (read-only from GitHub) into `/home/antigravity/J2wa/j2work` and branched locally. No other repositories were modified.
- `npm run build` failed in this offline VM sandbox solely because `app/layout.tsx` (pre-existing, untouched) fetches Google Fonts (`Instrument Serif`, `JetBrains Mono`) from `fonts.googleapis.com`, which is blocked by the sandbox proxy (`HTTP 400`). Therefore, `npm run test:integration` (which requires a `.next` production build) could not run here. `npm run test:p3-integration` automatically falls back to `next dev` when `.next/BUILD_ID` is absent and verified all Prompt 3 HTTP endpoints end-to-end against a real local Next.js server and isolated SQLite database.

---

## 2. Single Canonical Intake Route (Workzone & Recruiter Reuse)

ACES Careers remains the **single applicant intake** across the ecosystem. No parallel signup flow or shared applicant database is created.

| Entry Point | URL | Behavior |
|---|---|---|
| Standard Careers intake | `/signup` (`/register` redirects to `/signup`) | Existing two-step applicant account creation + résumé upload; `talentPoolOptIn` defaults to `false`. |
| Workzone **Join the ACES Talent Pool** link | `/signup?source=workzone&intent=talent-pool` (prod: `https://careers.acesintelligence.xyz/signup?source=workzone&intent=talent-pool`) | Reuses `/signup`, shows contextual talent-pool guidance and privacy notice version `2026-12-careers-v1`, **never pre-checks consent**. Signed-in applicants manage consent and availability at `/careers/profile`. |
| Recruiter prepared intake invitation | `/signup?source=recruiter_invite&invite=<invitationId>` | Prepared in `intake_invitations` + `mock_email_outbox` (`status: "prepared"`). Never sends live mail. |

---

## 3. Identity, Résumé Versioning & Consent Model

### Identity Invariants
- **Canonical actor key:** Stable `applicants.id` derived exclusively from the verified Better Auth session (`session.user.id`) or scoped service lookup by `applicantId`.
- **Never trusted as identity:** Email addresses, client-supplied `applicantId`/`userId`/`id` in write payloads, or client-supplied `role` headers/fields.
- **Self-only profile editing:** `GET /api/profile` and `PATCH /api/profile` always scope queries to `session.user.id`. Any mismatched `applicantId`/`userId`/`id` in `PATCH /api/profile` returns `403`.
- **Personal email verification (mock delivery):**
  - `POST /api/profile/verify-email/request` creates a 32-byte random token, stores only `SHA-256(token)` in `email_verification_tokens` bound to `(applicant_id, normalized_email)` with a 30-minute TTL, and records a local `mock_email_outbox` row (`deliveryMode: "mock"`).
  - `POST /api/profile/verify-email/confirm` requires an authenticated session and matches `(token_hash, session.user.id, current_email, unconsumed, unexpired)`. Applicant `C2` cannot verify `C1`'s token.
- **Résumé versioning:** `resume_versions` stores immutable snapshots (`id`, `applicant_id`, `resume_url`, `resume_name`, `sha256`, `source`). Each `applications` row pins `resume_version_id`, `resume_url`, `resume_name`, `intake_source` (`portal` | `email_resolved`), and optional `email_intake_ref`. Updating a profile résumé or resolving an emailed application never overwrites prior applications or résumé versions.

### Consent & Withdrawal Invariants
- **Current privacy notice version:** `2026-12-careers-v1` (displayed on `/privacy`, `/signup`, and `/careers/profile`).
- **States returned by `resolveConsentState`:**
  - `opted_in` (`current: true` iff `privacyNoticeVersion === "2026-12-careers-v1"` and `decidedAt != null`)
  - `withdrawn` (`current: false`, `withdrawnAt != null`, `suppressed: true`)
  - `legacy_missing_version` (`talentPoolOptIn === true` without versioned status — **never upgraded to valid consent**, `current: false`, `eligible: false`)
  - `not_opted_in` (`current: false`, `eligible: false`)
- **Audit trail:** Every explicit opt-in or withdrawal appends an immutable row to `applicant_consent_events`.
- **Independence from job applications:** `POST /api/applications` never requires talent-pool consent; withdrawing consent never alters or deletes existing job applications.
- **Withdrawal side effects (single DB transaction):**
  1. Sets `talent_pool_opt_in = false`, `talent_pool_consent_status = "withdrawn"`, `talent_pool_withdrawn_at = now`, increments `eligibility_sequence`.
  2. Appends `applicant_consent_events` (`decision: "withdrawn"`).
  3. Cancels all `status = "queued"` rows for the applicant in `talent_pool_outreach_queue` (`status = "cancelled"`, `cancel_reason = "consent_withdrawn"`).
  4. Emits a minimal non-PII `careers.talent_pool.consent_withdrawn` event to `careers_outbox_events`.

### Default-Off Feature Flags (`.env.example`, `lib/p3-flags.ts`)
All new Prompt 3 endpoints return `404 { "code": "feature_disabled" }` unless explicitly enabled:
- `CAREERS_P3_ENABLED=false` (master opt-in)
- `CAREERS_EMAIL_VERIFICATION_ENABLED=false`
- `CAREERS_RECRUITER_RESOLUTION_ENABLED=false`
- `CAREERS_WORKZONE_ELIGIBILITY_ENABLED=false`
- `CAREERS_WORKZONE_SIGNER_ENABLED=false`

---

## 4. Downstream Consumer v1 Interfaces (Working vs. Proposed)

### Status Legend
- **WORKING (Flag-Gated):** Implemented and locally tested on branch `feat/p3-careers-identity-eligibility`; off by default.
- **PROPOSED (Not Yet Wired Live):** Contract specification for downstream repositories (Prompt 5 Workzone / ACES Mail) using local fixtures/stubs in Batch 1.

---

### Consumer A: Workzone (`J2wa/acesworkplace`) — Eligibility & Withdrawal Sync

#### A1. Single Applicant Eligibility — **WORKING (Flag-Gated)**
- **Endpoint:** `GET /api/v1/workzone/eligibility/:applicantId`
- **Flag:** `CAREERS_WORKZONE_ELIGIBILITY_ENABLED=true` (or `CAREERS_P3_ENABLED=true`)
- **Actor / Service Auth Checks:**
  - Header `x-aces-service: workzone` required (`403 invalid_service_identity` otherwise).
  - Header `Authorization: Bearer <CAREERS_WORKZONE_SERVICE_TOKEN>` verified in constant time (`503 service_unconfigured` if unset, `401 missing_service_token` / `401 invalid_service_token`).
  - Optional `x-aces-actor-id: <opaque-workzone-staff-id>` (audit correlation only; never grants privileges).
  - Rejects email addresses in `:applicantId` with `400 invalid_applicant_id`.
- **Denial & Fail-Closed Behavior:**
  - Unknown applicant -> `404` with `{ "eligible": false, "eligibilityReason": "applicant_not_found", "failClosed": true }`.
  - Unverified email -> `200` with `eligible: false`, `eligibilityReason: "email_unverified"`.
  - Legacy unversioned consent -> `200` with `eligible: false`, `eligibilityReason: "legacy_consent_unconfirmed"`.
  - Withdrawn consent -> `200` with `eligible: false`, `suppressed: true`, `eligibilityReason: "consent_withdrawn"`.
  - Banned account -> `200` with `eligible: false`, `suppressed: true`, `eligibilityReason: "account_unavailable"`.
  - Network/5xx/timeout/stale cache -> Workzone **must fail closed** and deny new grants.
- **Retry Behavior:** Safe idempotent `GET`; exponential backoff with jitter on `503`/network errors; never grant while degraded.

**Example v1 Eligibility Response (`200 OK`):**
```json
{
  "schemaVersion": "1.0",
  "source": "aces-careers",
  "applicantId": "11111111-1111-4111-8111-111111111101",
  "sequence": 4,
  "asOf": "2026-12-20T20:45:00.000Z",
  "eligible": true,
  "suppressed": false,
  "eligibilityReason": "eligible",
  "verified": {
    "email": true,
    "emailVerifiedAt": "2026-12-20T20:40:00.000Z"
  },
  "consent": {
    "state": "opted_in",
    "current": true,
    "privacyNoticeVersion": "2026-12-careers-v1",
    "decidedAt": "2026-12-20T20:42:00.000Z",
    "withdrawnAt": null
  },
  "skills": ["clinical-review", "rubric-grading"],
  "languages": ["en", "tl"],
  "vetting": {
    "primaryDomain": "medical_clinical",
    "qualityTier": "calibrated",
    "credentialVerified": true,
    "podReady": true,
    "calibrationScore": 95
  },
  "timeZone": "Asia/Manila",
  "availableHoursPerWeek": 25,
  "lastConfirmedAt": "2026-12-20T20:41:00.000Z"
}
```
**Explicitly Excluded Fields:** `email`, `phone`, `password`, `resumeUrl`, `resumeName`, `coverNote`, `reviewerNotes`, `referredBy`, `applicantEmailHistory`, `applicationEmails`, and any private files or inbox content.

#### A2. Batch Eligibility Lookup — **WORKING (Flag-Gated)**
- **Endpoint:** `POST /api/v1/workzone/eligibility/query`
- **Input:** `{ "applicantIds": ["11111111-1111-4111-8111-111111111101", "..."] }` (1–50 stable IDs; rejects emails with `400`).
- **Output:** `{ "schemaVersion": "1.0", "source": "aces-careers", "items": [ ...WorkzoneEligibilityRecord ] }` (unknown IDs return `eligible: false`, `eligibilityReason: "applicant_not_found"`).

#### A3. Versioned Outbox Events Pull — **WORKING (Flag-Gated)**
- **Endpoint:** `GET /api/v1/workzone/events?applicantId=<id>&afterSequence=<n>&limit=<1..100>`
- **Same service auth** (`x-aces-service: workzone` + Bearer token).
- **Consumer Sync Rules (implemented in local reference client `lib/workzone-eligibility-consumer.ts`):**
  1. **Duplicate `event.id`** -> ignore (`ignored_duplicate`).
  2. **Stale `event.sequence <= localSequence`** -> ignore (`ignored_stale`).
  3. **Gap `event.sequence > localSequence + 1` or missing baseline** -> fetch authoritative current state via `GET /api/v1/workzone/eligibility/:applicantId` (`resynced_after_gap`); if fetch fails, invalidate cache and fail closed (`resync_failed_closed`).
  4. **Staleness window exceeded (`now - syncedAt > maxStalenessMs`)** -> deny new grant (`eligibility_stale`).

**Example Withdrawal Event (`careers.talent_pool.consent_withdrawn`):**
```json
{
  "id": "evt_7f4c9d3e-1a9b-4c72-9d51-1234567890ab",
  "schemaVersion": "1.0",
  "source": "aces-careers",
  "type": "careers.talent_pool.consent_withdrawn",
  "recordIds": {
    "applicantId": "11111111-1111-4111-8111-111111111101",
    "consentEventId": "ce_8b21a5f4-3c10-4e2f-89a1-abcdef123456",
    "cancelledOutreachIds": ["outreach_c1_1", "outreach_c1_2"]
  },
  "sequence": 5,
  "occurredAt": "2026-12-20T20:46:12.000Z",
  "payload": {
    "eligible": false,
    "suppressed": true,
    "consentState": "withdrawn",
    "privacyNoticeVersion": "2026-12-careers-v1",
    "cancelledOutreachCount": 2
  }
}
```

#### A4. Push Webhook Delivery — **PROPOSED (Not Yet Implemented)**
- Optional future push transport from `careers_outbox_events` to Workzone using HMAC-signed payloads with the exact envelope above, retaining `GET /api/v1/workzone/events` and `GET /api/v1/workzone/eligibility/:applicantId` as authoritative gap-recovery and reconciliation paths.

---

### Consumer B: Workzone (`J2wa/acesworkplace`) — Prompt 5 Verified Signer Identity Adapter

#### B1. Verified Careers Offer-Session Adapter — **WORKING (Flag-Gated, Local Boundary Stub)**
- **Endpoint:** `POST /api/v1/careers/offer-session`
- **Flag:** `CAREERS_WORKZONE_SIGNER_ENABLED=true` (or `CAREERS_P3_ENABLED=true`)
- **Actor Checks:**
  - `sameOrigin(request)` (`403` on cross-origin).
  - Verified Better Auth session (`401` if unauthenticated).
  - Re-reads `applicants` by `session.user.id`: rejects banned (`403`) or unverified email (`403 email_not_verified`).
  - Strict request schema `{ "offerId": "<id>" }` — rejects any client-supplied `applicantId`, `userId`, `email`, `role`, `terms`, `signature`, or `activate` fields (`400`).
- **Boundary Ownership:** Careers mints only a short-lived (5-minute TTL) HMAC-SHA256 `CareersSignerAssertion` (`lib/signer-adapter.ts`). Project terms, signatures, employee provisioning, and project activation remain strictly in Workzone (`lib/workzone-offer-stub.ts` simulates that boundary locally).

**Example Input (`C1` signed into Careers):**
```json
{
  "offerId": "88888888-8888-4888-8888-888888888801"
}
```

**Example Signer Assertion Payload (decoded from `assertionToken`):**
```json
{
  "schemaVersion": "1.0",
  "assertionId": "csa_5a4e9f21-6c3a-4b11-9c22-000000000001",
  "issuer": "aces-careers",
  "audience": "aces-workzone",
  "purpose": "offer_review_session",
  "applicantId": "11111111-1111-4111-8111-111111111101",
  "sessionId": "sess_c1_verified",
  "emailVerified": true,
  "emailVerifiedAt": "2026-12-20T20:40:00.000Z",
  "issuedAt": "2026-12-20T20:47:00.000Z",
  "expiresAt": "2026-12-20T20:52:00.000Z"
}
```

**Example Success Output (`200 OK`, local stub boundary):**
```json
{
  "schemaVersion": "1.0",
  "boundaryMode": "local_stub",
  "signer": {
    "applicantId": "11111111-1111-4111-8111-111111111101",
    "sessionId": "sess_c1_verified",
    "emailVerified": true,
    "emailVerifiedAt": "2026-12-20T20:40:00.000Z",
    "assertionId": "csa_5a4e9f21-6c3a-4b11-9c22-000000000001",
    "issuedAt": "2026-12-20T20:47:00.000Z",
    "expiresAt": "2026-12-20T20:52:00.000Z"
  },
  "assertionToken": "<base64url-payload>.<hmac-sha256-base64url>",
  "workzoneOfferBoundary": {
    "ok": true,
    "boundaryMode": "local_stub",
    "offerId": "88888888-8888-4888-8888-888888888801",
    "projectId": "77777777-7777-4777-8777-777777777701",
    "applicantId": "11111111-1111-4111-8111-111111111101",
    "status": "pending_workzone_review",
    "ownership": {
      "identityVerifiedBy": "aces-careers",
      "termsOwnedBy": "aces-workzone",
      "signatureOwnedBy": "aces-workzone",
      "activationOwnedBy": "aces-workzone"
    },
    "workzoneReviewHandoffPath": "/workzone/offers/88888888-8888-4888-8888-888888888801/review",
    "grantsCreated": {
      "employeeAccount": false,
      "projectMembership": false,
      "signatureRecordedInCareers": false
    }
  }
}
```

**Example Cross-Applicant Denial (`C2` attempting `C1`'s offer -> `403 Forbidden`):**
```json
{
  "error": "Verified signer identity does not match the target applicant for this offer.",
  "code": "signer_applicant_mismatch",
  "boundaryMode": "local_stub"
}
```

#### B2. Live Workzone Offer Review Exchange — **PROPOSED (Prompt 5 Target)**
- Replace `reviewWorkzoneOfferViaLocalStub` with a server-to-server call from Careers (or signed handoff redirect) to Workzone's Prompt 5 endpoint `POST /api/v1/workzone/offers/:offerId/review-session` passing `assertionToken`, where Workzone verifies signature, expiry, `issuer === "aces-careers"`, `audience === "aces-workzone"`, `emailVerified === true`, and `assertion.applicantId === offer.targetApplicantId` before displaying private project terms or accepting a signature.

---

### Consumer C: Recruiter Controls & ACES Mail (`J2wa/aces-mail`) Boundary

#### C1. Recruiter Emailed-Application Queue & Resolution — **WORKING (Flag-Gated)**
- **Flag:** `CAREERS_RECRUITER_RESOLUTION_ENABLED=true` (or `CAREERS_P3_ENABLED=true`)
- **Actor Checks:** `recruiterAccess()` (session -> DB re-read -> `role in ('recruiter','admin')` and `!banned`) + `sameOrigin` + hourly rate limit (`allowRecruiterAction`). Ordinary applicants get `403`. Recruiters (`role === "recruiter"`) get `403` on `/api/admin/*`.
- **Endpoints:**
  - `GET /api/recruiter/emailed-applications` — lists emailed intakes with match classification (`pending`, `manual_review`, `resolved`, `invitation_prepared`).
  - `POST /api/recruiter/emailed-applications` — records opaque `externalMessageRef`, `senderEmail`, `claimedName`, `claimedPhone`, `jobId`, `submittedResumeRef`, `submittedResumeName` (never raw email bodies). Automatically flags ambiguous matches (`> 1` candidate), secondary-attribute-only matches, and unverified email matches as `manual_review`.
  - `POST /api/recruiter/emailed-applications/:id/resolve` — resolves to an existing `applicantId`; requires `manualReviewConfirmed: true` for any `manual_review` row (`409 manual_review_required` otherwise). Creates a separate `applications` row + separate `resume_versions` row (`409 duplicate_application_for_job` if applicant already applied for that job). Never overwrites profile résumé, never grants employment/project access, and never sends live mail.
  - `POST /api/recruiter/emailed-applications/:id/prepare-invitation` — prepares an invitation pointing to `/signup?source=recruiter_invite&invite=<id>` in `intake_invitations` + `mock_email_outbox` (`status: "prepared"`). Zero live mail sent.

#### C2. Automated ACES Mail -> Careers Emailed-Intake Push — **PROPOSED (Not Yet Wired Live)**
- ACES Mail (in its own repo) may later forward strictly metadata + private attachment reference (`externalMessageRef`, sender address, claimed name/phone, target `jobId`, private résumé ref) to a service-scoped intake ingestion endpoint; raw thread content (`T1`) and deal records (`D1`, `D2`) remain outside Careers.

---

## 5. Shared Synthetic Fixture ID Mapping (`lib/p3-fixtures.ts`)

| Alias | Scope / Owner | Local Synthetic Fixture ID | Notes |
|---|---|---|---|
| `C1` | Careers applicant | `11111111-1111-4111-8111-111111111101` | `c1.applicant@example.test`, linked to `E1` in external Workzone fixture |
| `C2` | Careers applicant | `11111111-1111-4111-8111-111111111102` | `c2.applicant@example.test`, cross-applicant isolation actor |
| `R1` | Careers recruiter (test-only) | `22222222-2222-4222-8222-222222222201` | `r1.recruiter@example.test`, `role = "recruiter"` |
| `ADM1` | Careers admin (test-only) | `22222222-2222-4222-8222-222222222202` | `adm1.careers@example.test`, `role = "admin"` |
| `E1` | Workzone employee (fixture) | `55555555-5555-4555-8555-555555555501` | External fixture only; Careers never creates employee accounts |
| `A` | Workzone project (fixture) | `77777777-7777-4777-8777-777777777701` | External project fixture for `OFFER_A_C1` |
| `B` | Workzone project (fixture) | `77777777-7777-4777-8777-777777777702` | External project fixture for `OFFER_B_C2` |
| `S1` | Staff (deal + Partnerships, fixture) | `33333333-3333-4333-8333-333333333301` | External staff actor ID passed as `x-aces-actor-id` in tests |
| `S2` | Staff (deal only, fixture) | `33333333-3333-4333-8333-333333333302` | External fixture |
| `S3` | Staff (assigned manager, fixture) | `33333333-3333-4333-8333-333333333303` | External fixture |
| `D1`, `D2` | Deals sharing contact (fixture) | `44444444-4444-4444-8444-444444444401` / `...02` | External fixtures; never stored in Careers |
| `T1` | Thread belonging to `D1` (fixture) | `66666666-6666-4666-8666-666666666601` | Used only as opaque `externalMessageRef` prefix in tests |
| `OFFER_A_C1` | Workzone offer stub for `C1` on `A` | `88888888-8888-4888-8888-888888888801` | Target applicant `C1`; `C2` denied with `403` |
| `OFFER_B_C2` | Workzone offer stub for `C2` on `B` | `88888888-8888-4888-8888-888888888802` | Target applicant `C2` |
| `JOB_EVAL` / `JOB_QA` | Careers jobs | `99999999-9999-4999-8999-999999999901` / `...02` | Active test jobs for multi-application tests |

---

## 6. Integration Steps for Prompt 5 (Workzone)

1. **Link Talent Pool Intake:** Point Workzone's "Join the ACES Talent Pool" CTA to `https://careers.acesintelligence.xyz/signup?source=workzone&intent=talent-pool` (and `/careers/profile` for already-registered applicants). Do not build a second signup form in Workzone.
2. **Provision Scoped Secrets (Separate Per Environment):**
   - Configure `CAREERS_WORKZONE_SERVICE_TOKEN` (>= 24 chars) on both Careers and Workzone for `GET /api/v1/workzone/eligibility/*` and `GET /api/v1/workzone/events`.
   - Configure `CAREERS_WORKZONE_SIGNER_SECRET` (>= 24 chars) on both Careers and Workzone for `CareersSignerAssertion` verification (`verifyCareersSignerAssertion` in `lib/signer-adapter.ts`).
3. **Implement Fail-Closed Eligibility Gate Before Any New Offer/Grant:**
   - Query by stable `applicantId` only (never email).
   - Sync `GET /api/v1/workzone/events` using the exact deduplication, stale-sequence discard, and gap-resync algorithm in `lib/workzone-eligibility-consumer.ts`.
   - Deny new offers/grants whenever eligibility is unknown, stale (`age > maxStalenessMs`), unverified, `suppressed === true`, or `consent.current !== true`.
   - On `careers.talent_pool.consent_withdrawn`, immediately suppress future matching and cancel any Workzone-side queued talent-pool outreach.
4. **Wire Live Offer Review Boundary:**
   - Verify `assertionToken` from `POST /api/v1/careers/offer-session` (HMAC signature, `issuer === "aces-careers"`, `audience === "aces-workzone"`, `purpose === "offer_review_session"`, `emailVerified === true`, non-expired).
   - Enforce `assertion.applicantId === offer.targetApplicantId` (never accept a client-supplied applicant ID).
   - Keep all project terms, signature capture, employee account creation (`E1`), and project membership activation strictly inside Workzone's database and authorization layer.
5. **Gradual Rollout:** Apply additive migration `0008_p3_identity_consent_eligibility.sql` first, verify zero legacy consent upgrades, then enable individual flags (`CAREERS_EMAIL_VERIFICATION_ENABLED`, `CAREERS_RECRUITER_RESOLUTION_ENABLED`, `CAREERS_WORKZONE_ELIGIBILITY_ENABLED`, `CAREERS_WORKZONE_SIGNER_ENABLED`) per environment.

---

## 7. Verification Results, Risks & Rollback

### Checks Executed (Local Isolated Store & Mocks Only — NOT Against Live ACES Services)
- `npm run lint` — **PASSED** (0 errors, 0 warnings)
- `npm run typecheck` — **PASSED** (`tsc --noEmit`, 0 errors)
- `npm test` — **PASSED** (27/27 tests passed, including `tests/p3-careers.test.ts` and `tests/migration.test.ts`)
- `npm run test:p3-integration` — **PASSED** (1/1 comprehensive HTTP acceptance test passed against local Next.js dev server fallback with isolated temporary SQLite DB; zero external mail/AI/Workzone calls)
- `npm run build` — **FAILED (Environment-blocked):** `next/font/google` in untouched `app/layout.tsx` could not fetch `Instrument Serif` / `JetBrains Mono` from `fonts.googleapis.com` (`HTTP 400` from offline sandbox proxy).
- `npm run test:integration` — **SKIPPED (Blocked by `npm run build`):** Requires `.next` production build directory to launch `next start`.

> **Simulation Boundary Notice:** All passing tests ran against local SQLite databases, mock email outbox tables, and local Workzone boundary stubs. No test was run against live Turso, live Resend, live Vercel Blob, live ACES Mail, or live ACES Workzone. This is **not** a combined cross-service pass.

### Remaining Risks
1. Production `next build` and existing `npm run test:integration` must be re-run in an environment with `fonts.googleapis.com` access (or CI) before merging.
2. Personal email verification currently delivers only to `mock_email_outbox`; real provider delivery (with strict rate limits, non-logged tokens, and verified Resend domain) requires explicit release approval before enabling `CAREERS_EMAIL_VERIFICATION_ENABLED` in production.
3. `CAREERS_WORKZONE_SERVICE_TOKEN` and `CAREERS_WORKZONE_SIGNER_SECRET` rotation/key-ID (`kid`) support should be added before long-term production rollout.
4. No admin/recruiter UI page was built for `/api/recruiter/emailed-applications` (API-only behind flag in Batch 1).

### Rollback Steps
1. **Immediate kill switch (no deploy needed):** Set `CAREERS_P3_ENABLED=false` and all four granular `CAREERS_*_ENABLED=false` env vars; all new P3 routes immediately return `404 feature_disabled`.
2. **Code rollback:** `git checkout main` (revision `2fcff77d50129ade7dcd8c252de8e3605adc4cc6`) and delete local branch `feat/p3-careers-identity-eligibility` (`git branch -D feat/p3-careers-identity-eligibility`).
3. **Database rollback:** Migration `0008_p3_identity_consent_eligibility.sql` is strictly additive and preserves all existing tables, columns, legacy rows, and constraints. Previous application code at `2fcff77` can run cleanly without dropping the additive tables/columns; if cleaning a test database, discard the local SQLite file.
