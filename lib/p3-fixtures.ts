/**
 * Shared Batch 1 synthetic fixture ID mapping for local testing and handoff.
 * All identifiers are deterministic local UUIDs / synthetic test values.
 * No real accounts, real domains, or live provider credentials are used.
 */
export const P3_SYNTHETIC_FIXTURES = {
  applicants: {
    C1: {
      alias: "C1",
      id: "11111111-1111-4111-8111-111111111101",
      name: "Candidate One (C1)",
      email: "c1.applicant@example.test",
      phone: "+63 917 000 0101",
      linkedEmployeeAlias: "E1",
      linkedEmployeeFixtureId: "55555555-5555-4555-8555-555555555501",
    },
    C2: {
      alias: "C2",
      id: "11111111-1111-4111-8111-111111111102",
      name: "Candidate Two (C2)",
      email: "c2.applicant@example.test",
      phone: "+63 917 000 0102",
      linkedEmployeeAlias: null,
      linkedEmployeeFixtureId: null,
    },
  },
  careersStaff: {
    R1: {
      alias: "R1",
      id: "22222222-2222-4222-8222-222222222201",
      name: "Test Recruiter (R1)",
      email: "r1.recruiter@example.test",
      role: "recruiter" as const,
    },
    ADM1: {
      alias: "ADM1",
      id: "22222222-2222-4222-8222-222222222202",
      name: "Test Careers Admin (ADM1)",
      email: "adm1.careers@example.test",
      role: "admin" as const,
    },
  },
  externalFixtures: {
    // External references owned by other Batch 1 repositories (local fixtures only).
    staff: {
      S1: {
        alias: "S1",
        id: "33333333-3333-4333-8333-333333333301",
        scopeNote: "deal and Partnerships access (external fixture)",
      },
      S2: {
        alias: "S2",
        id: "33333333-3333-4333-8333-333333333302",
        scopeNote: "deal access only (external fixture)",
      },
      S3: {
        alias: "S3",
        id: "33333333-3333-4333-8333-333333333303",
        scopeNote: "assigned manager (external fixture)",
      },
    },
    deals: {
      D1: "44444444-4444-4444-8444-444444444401",
      D2: "44444444-4444-4444-8444-444444444402",
    },
    threads: {
      T1: "66666666-6666-4666-8666-666666666601",
    },
    projects: {
      A: "77777777-7777-4777-8777-777777777701",
      B: "77777777-7777-4777-8777-777777777702",
    },
    employees: {
      E1: "55555555-5555-4555-8555-555555555501",
    },
    offers: {
      OFFER_A_C1: "88888888-8888-4888-8888-888888888801",
      OFFER_B_C2: "88888888-8888-4888-8888-888888888802",
    },
  },
  jobs: {
    JOB_EVAL: "99999999-9999-4999-8999-999999999901",
    JOB_QA: "99999999-9999-4999-8999-999999999902",
  },
} as const;
