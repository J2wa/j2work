import {
  formatCompensationSummary,
  type JobTextFields,
  type RateFields,
} from "@/lib/role-metadata";

function formatAmount(cents: number) {
  return (cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function formatRangeWithCode(
  code: string,
  minCents: number | null,
  maxCents?: number | null,
) {
  if (minCents === null) return null;
  if (maxCents != null && maxCents > minCents) {
    return `${code} ${formatAmount(minCents)}–${formatAmount(maxCents)}/hr`;
  }
  return `${code} ${formatAmount(minCents)}/hr`;
}

export function HourlyRates({ job }: { job: RateFields }) {
  const available = [
    formatRangeWithCode("PHP", job.hourlyRatePhpCents, job.hourlyRatePhpMaxCents),
    formatRangeWithCode("USD", job.hourlyRateUsdCents, job.hourlyRateUsdMaxCents),
  ].filter(Boolean);
  if (!available.length) return null;
  return (
    <p className="text-sm font-semibold text-accent">{available.join(" · ")}</p>
  );
}

export function RoleHourlyRates({
  job,
}: {
  job: RateFields & JobTextFields;
}) {
  const summary = formatCompensationSummary(job);
  return (
    <div className="role-pay" data-basis={summary.basis}>
      {summary.primary ? (
        <>
          <strong>{summary.primary}</strong>
          {summary.secondary ? <span>{summary.secondary}</span> : null}
          {summary.fallback ? (
            <span className="role-pay-note">{summary.fallback}</span>
          ) : null}
        </>
      ) : (
        <span className="role-pay-note">{summary.fallback}</span>
      )}
    </div>
  );
}
