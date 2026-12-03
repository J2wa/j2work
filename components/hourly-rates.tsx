type RateFields = {
  hourlyRatePhpCents: number | null;
  hourlyRatePhpMaxCents?: number | null;
  hourlyRateUsdCents: number | null;
  hourlyRateUsdMaxCents?: number | null;
};

function formatAmount(cents: number) {
  return (cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function formatRangeWithSymbol(
  symbol: string,
  minCents: number | null,
  maxCents?: number | null,
) {
  if (minCents === null) return null;
  if (maxCents != null && maxCents > minCents) {
    return `${symbol}${formatAmount(minCents)}–${symbol}${formatAmount(maxCents)}/hr`;
  }
  return `${symbol}${formatAmount(minCents)}/hr`;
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

export function RoleHourlyRates({ job }: { job: RateFields }) {
  const phpRate = formatRangeWithSymbol(
    "₱",
    job.hourlyRatePhpCents,
    job.hourlyRatePhpMaxCents,
  );
  const usdRate = formatRangeWithSymbol(
    "$",
    job.hourlyRateUsdCents,
    job.hourlyRateUsdMaxCents,
  );
  return (
    <div className="role-pay">
      {phpRate || usdRate ? (
        <>
          <strong>{phpRate ?? usdRate}</strong>
          {phpRate && usdRate && <span>{usdRate}</span>}
        </>
      ) : (
        <span>Rate not listed</span>
      )}
    </div>
  );
}
