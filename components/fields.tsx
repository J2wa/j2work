"use client";
import { useId, useState } from "react";
import { Eye, EyeOff, UploadCloud, FileText, X } from "lucide-react";
import { resumeError } from "@/lib/validation";
import { trackCareersEvent } from "@/lib/analytics-client";
import { ResumePreview } from "./resume-preview";
export function Field({
  label,
  error,
  optional,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  optional?: boolean;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>
        {label} {optional ? <span>Optional</span> : null}
      </label>
      <input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? id + "-error" : undefined}
        {...props}
      />
      {error ? (
        <p className="field-error" id={id + "-error"}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
export function PasswordField({
  error,
  label = "Password",
  hint = "At least 12 characters. A memorable phrase works well.",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { error?: string; label?: string; hint?: string }) {
  const [shown, setShown] = useState(false);
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password-wrap">
        <input
          id={id}
          type={shown ? "text" : "password"}
          aria-invalid={Boolean(error)}
          aria-describedby={id + "-help"}
          {...props}
        />
        <button
          type="button"
          aria-label={(shown ? "Hide " : "Show ") + label.toLowerCase()}
          onClick={() => setShown(!shown)}
        >
          {shown ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      <p id={id + "-help"} className={error ? "field-error" : "field-help"}>
        {error || hint}
      </p>
    </div>
  );
}
export function ResumePicker({
  optional = false,
  file,
  savedFileName,
  onChange,
  onRetry,
  error,
  disabled = false,
}: {
  optional?: boolean;
  file: File | null;
  savedFileName?: string | null;
  onChange: (file: File | null) => void;
  onRetry?: () => void;
  error?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const [drag, setDrag] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  function choose(f: File | null) {
    const e = resumeError(f);
    if (e && f) {
      trackCareersEvent({
        eventName: "upload_failure",
        flowType: "standard",
      });
    }
    setLocalError(e);
    onChange(e ? null : f);
  }
  return (
    <div className="field">
      <label htmlFor={id}>
        Your résumé <span>{optional ? "Optional" : "Required"}</span>
      </label>
      <div
        className={`upload-zone ${drag ? "dragging" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (!disabled) choose(e.dataTransfer.files[0] || null);
        }}
      >
        {file ? (
          <div className="selected-file">
            <FileText size={26} aria-hidden="true" />
            <div>
              <strong>{file.name}</strong>
              <small>
                {(file.size / 1024 / 1024).toFixed(2)} MB · Ready to upload
              </small>
            </div>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange(null)}
              aria-label="Remove selected résumé"
            >
              <X size={17} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <>
            <UploadCloud size={28} strokeWidth={1.5} aria-hidden="true" />
            <p>
              <strong>Choose a file</strong> or drag it here
            </p>
            <small>PDF or DOCX · Up to 5 MB</small>
          </>
        )}
        <input
          id={id}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          disabled={disabled}
          aria-invalid={Boolean(error || localError)}
          aria-describedby={id + "-help"}
          onChange={(e) => {
            choose(e.currentTarget.files?.[0] || null);
            e.currentTarget.value = "";
          }}
        />
      </div>
      {file && <ResumePreview file={file} />}
      <div id={id + "-help"} className="flex flex-wrap items-center justify-between gap-2">
        <p className={error || localError ? "field-error" : "field-help"}>
          {error ||
            localError ||
            (savedFileName
              ? `Currently saved: ${savedFileName} · PDF or DOCX up to 5 MB`
              : "PDF or DOCX up to 5 MB. Stored privately for your applications.")}
        </p>
        {error && file && onRetry && !disabled ? (
          <button type="button" className="text-link" onClick={onRetry}>
            Retry upload
          </button>
        ) : null}
      </div>
    </div>
  );
}
