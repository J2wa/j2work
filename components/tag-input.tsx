"use client";

import { useId, useState } from "react";
import { X } from "lucide-react";

function splitPasted(raw: string): string[] {
  return raw
    .split(/[,;\n\r]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function TagInput({
  id,
  label,
  value,
  onChange,
  placeholder = "Type and press Enter, or paste a list",
  helpText,
  maxItems = 30,
  maxItemLength = 80,
  error,
  required = false,
  optional = false,
  disabled = false,
}: {
  id?: string;
  label: string;
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  helpText?: string;
  maxItems?: number;
  maxItemLength?: number;
  error?: string;
  required?: boolean;
  optional?: boolean;
  disabled?: boolean;
}) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [draft, setDraft] = useState("");

  function commit(raw: string) {
    const incoming = splitPasted(raw)
      .map((item) => item.slice(0, maxItemLength))
      .filter(Boolean);
    if (!incoming.length) {
      setDraft("");
      return;
    }
    const existingLower = new Set(value.map((v) => v.toLowerCase()));
    const merged = [...value];
    for (const item of incoming) {
      if (merged.length >= maxItems) break;
      if (!existingLower.has(item.toLowerCase())) {
        existingLower.add(item.toLowerCase());
        merged.push(item);
      }
    }
    onChange(merged);
    setDraft("");
  }

  function remove(target: string) {
    onChange(value.filter((item) => item !== target));
  }

  return (
    <div className="field tag-input-field">
      <label htmlFor={inputId}>
        {label}
        {required ? " *" : optional ? <span>Optional</span> : null}
      </label>

      {value.length > 0 ? (
        <ul className="tag-chip-list" aria-label={`${label} selected`}>
          {value.map((item) => (
            <li key={item}>
              <button
                type="button"
                className="tag-chip"
                disabled={disabled}
                aria-label={`Remove ${item}`}
                onClick={() => remove(item)}
              >
                <span>{item}</span>
                <X size={13} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <input
        id={inputId}
        type="text"
        disabled={disabled}
        value={draft}
        placeholder={value.length >= maxItems ? `Maximum ${maxItems} items` : placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error || helpText ? `${inputId}-help` : undefined}
        onChange={(e) => {
          const next = e.target.value;
          if (/[,;\n]/.test(next)) {
            commit(next);
          } else {
            setDraft(next);
          }
        }}
        onPaste={(e) => {
          const pasted = e.clipboardData.getData("text");
          if (/[,;\n\r]/.test(pasted)) {
            e.preventDefault();
            commit(`${draft} ${pasted}`);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit(draft);
          } else if (e.key === "Backspace" && !draft && value.length > 0) {
            remove(value[value.length - 1]);
          }
        }}
        onBlur={() => {
          if (draft.trim()) commit(draft);
        }}
      />
      {error || helpText ? (
        <p
          id={`${inputId}-help`}
          className={error ? "field-error" : "field-help"}
        >
          {error || helpText}
        </p>
      ) : null}
    </div>
  );
}
