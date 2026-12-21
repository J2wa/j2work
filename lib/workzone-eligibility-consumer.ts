import type { CareersVersionedEvent } from "./consent";
import type { WorkzoneEligibilityRecord } from "./eligibility";

export interface CachedEligibilityEntry {
  record: WorkzoneEligibilityRecord;
  syncedAtMs: number;
}

export type EventIngestOutcome =
  | { action: "ignored_duplicate"; eventId: string }
  | { action: "ignored_stale"; eventId: string; currentSequence: number }
  | { action: "resynced_after_gap"; eventId: string; sequence: number }
  | { action: "applied"; eventId: string; sequence: number }
  | { action: "resync_failed_closed"; eventId: string };

/**
 * Local reference consumer demonstrating how Workzone consumes Careers v1
 * eligibility snapshots and versioned outbox events:
 * - Ignores duplicate event IDs
 * - Ignores stale sequence updates (event.sequence <= lastSequence)
 * - Fetches authoritative current state on sequence gaps (event.sequence > lastSequence + 1)
 * - Fails closed on any grant check when eligibility is unknown, stale,
 *   unverified, withdrawn, or suppressed
 */
export class WorkzoneEligibilityConsumer {
  private readonly seenEventIds = new Set<string>();
  private readonly cache = new Map<string, CachedEligibilityEntry>();

  constructor(
    private readonly fetchCurrentState: (
      applicantId: string,
    ) => Promise<WorkzoneEligibilityRecord | null>,
    private readonly nowProvider: () => number = () => Date.now(),
  ) {}

  seedSnapshot(record: WorkzoneEligibilityRecord, syncedAtMs?: number) {
    const existing = this.cache.get(record.applicantId);
    if (existing && record.sequence < existing.record.sequence) {
      return;
    }
    this.cache.set(record.applicantId, {
      record,
      syncedAtMs: syncedAtMs ?? this.nowProvider(),
    });
  }

  getCached(applicantId: string): CachedEligibilityEntry | undefined {
    return this.cache.get(applicantId);
  }

  async ingestEvent(event: CareersVersionedEvent): Promise<EventIngestOutcome> {
    if (this.seenEventIds.has(event.id)) {
      return { action: "ignored_duplicate", eventId: event.id };
    }

    const applicantId =
      typeof event.recordIds.applicantId === "string"
        ? event.recordIds.applicantId
        : "";
    if (!applicantId) {
      return { action: "resync_failed_closed", eventId: event.id };
    }

    const existing = this.cache.get(applicantId);
    if (existing && event.sequence <= existing.record.sequence) {
      this.seenEventIds.add(event.id);
      return {
        action: "ignored_stale",
        eventId: event.id,
        currentSequence: existing.record.sequence,
      };
    }

    // Gap detected or no baseline snapshot yet -> fetch authoritative current state.
    const isGap = !existing || event.sequence > existing.record.sequence + 1;
    if (isGap) {
      try {
        const fresh = await this.fetchCurrentState(applicantId);
        if (!fresh) {
          this.cache.delete(applicantId);
          return { action: "resync_failed_closed", eventId: event.id };
        }
        this.seenEventIds.add(event.id);
        this.cache.set(applicantId, {
          record: fresh,
          syncedAtMs: this.nowProvider(),
        });
        return {
          action: "resynced_after_gap",
          eventId: event.id,
          sequence: fresh.sequence,
        };
      } catch {
        // Fail closed by invalidating stale local cache on resync failure.
        this.cache.delete(applicantId);
        return { action: "resync_failed_closed", eventId: event.id };
      }
    }

    // Sequential update (event.sequence === existing.record.sequence + 1).
    this.seenEventIds.add(event.id);
    if (event.type === "careers.talent_pool.consent_withdrawn") {
      this.cache.set(applicantId, {
        record: {
          ...existing.record,
          sequence: event.sequence,
          asOf: event.occurredAt,
          eligible: false,
          suppressed: true,
          eligibilityReason: "consent_withdrawn",
          consent: {
            ...existing.record.consent,
            state: "withdrawn",
            current: false,
            withdrawnAt: event.occurredAt,
          },
        },
        syncedAtMs: this.nowProvider(),
      });
      return { action: "applied", eventId: event.id, sequence: event.sequence };
    }

    // For general eligibility updates, fetch authoritative snapshot to stay exact.
    try {
      const fresh = await this.fetchCurrentState(applicantId);
      if (!fresh) {
        this.cache.delete(applicantId);
        return { action: "resync_failed_closed", eventId: event.id };
      }
      this.cache.set(applicantId, {
        record: fresh,
        syncedAtMs: this.nowProvider(),
      });
      return { action: "applied", eventId: event.id, sequence: fresh.sequence };
    } catch {
      this.cache.delete(applicantId);
      return { action: "resync_failed_closed", eventId: event.id };
    }
  }

  /**
   * Fail-closed gate before Workzone creates a new project grant or offer.
   */
  evaluateNewGrantEligibility(
    applicantId: string,
    maxStalenessMs = 15 * 60 * 1000,
  ): { allowed: boolean; reason: string } {
    const entry = this.cache.get(applicantId);
    if (!entry) {
      return { allowed: false, reason: "eligibility_unknown" };
    }
    const ageMs = this.nowProvider() - entry.syncedAtMs;
    if (ageMs < 0 || ageMs > maxStalenessMs) {
      return { allowed: false, reason: "eligibility_stale" };
    }
    if (entry.record.suppressed) {
      return { allowed: false, reason: "eligibility_suppressed" };
    }
    if (!entry.record.verified.email) {
      return { allowed: false, reason: "email_unverified" };
    }
    if (
      entry.record.consent.state !== "opted_in" ||
      !entry.record.consent.current
    ) {
      return { allowed: false, reason: entry.record.eligibilityReason };
    }
    if (!entry.record.eligible) {
      return { allowed: false, reason: entry.record.eligibilityReason };
    }
    return { allowed: true, reason: "eligible" };
  }
}
