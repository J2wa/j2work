"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Clock } from "lucide-react";

const FALLBACK_TIME_ZONES = [
  "Asia/Manila",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Seoul",
  "Asia/Bangkok",
  "Asia/Jakarta",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Paris",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "America/Sao_Paulo",
  "Australia/Sydney",
  "Pacific/Auckland",
  "UTC",
];

function getTimeZoneList(): string[] {
  try {
    const supported = (
      Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
    ).supportedValuesOf?.("timeZone");
    if (Array.isArray(supported) && supported.length > 0) {
      return [...new Set([...FALLBACK_TIME_ZONES, ...supported])].sort();
    }
  } catch {
    // Fallback below.
  }
  return FALLBACK_TIME_ZONES;
}

function formatLocalPreview(zone: string): string | null {
  if (!zone.trim()) return null;
  try {
    const formatted = new Intl.DateTimeFormat("en-US", {
      timeZone: zone.trim(),
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      weekday: "short",
    }).format(new Date());
    return `${zone.trim()} · ${formatted} local time`;
  } catch {
    return null;
  }
}

export function TimeZonePicker({
  id,
  label = "Time zone",
  value,
  onChange,
  helpText,
  error,
  required = false,
  optional = false,
  disabled = false,
}: {
  id?: string;
  label?: string;
  value: string;
  onChange: (next: string) => void;
  helpText?: string;
  error?: string;
  required?: boolean;
  optional?: boolean;
  disabled?: boolean;
}) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const listId = `${inputId}-options`;
  const zones = useMemo(() => getTimeZoneList(), []);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPreview(formatLocalPreview(value));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [value]);

  function useDeviceZone() {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) onChange(detected);
    } catch {
      // Ignore unsupported environments.
    }
  }

  return (
    <div className="field tz-picker-field">
      <label htmlFor={inputId}>
        {label}
        {required ? " *" : optional ? <span>Optional</span> : null}
      </label>
      <input
        id={inputId}
        type="text"
        list={listId}
        disabled={disabled}
        value={value}
        placeholder="Search e.g. Asia/Manila"
        aria-invalid={Boolean(error)}
        aria-describedby={`${inputId}-help`}
        onChange={(e) => onChange(e.target.value)}
      />
      <datalist id={listId}>
        {zones.map((tz) => (
          <option key={tz} value={tz} />
        ))}
      </datalist>
      <div className="tz-picker-foot">
        <p id={`${inputId}-help`} className={error ? "field-error" : "field-help"}>
          {error ? (
            error
          ) : preview ? (
            <span className="tz-preview">
              <Clock size={13} aria-hidden="true" /> {preview}
            </span>
          ) : (
            helpText || "Start typing a city or region (for example, Asia/Manila)."
          )}
        </p>
        <button
          type="button"
          className="text-link tz-detect-btn"
          disabled={disabled}
          onClick={useDeviceZone}
        >
          Use device time zone
        </button>
      </div>
    </div>
  );
}
