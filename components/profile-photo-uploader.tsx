"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, CheckCircle2, LoaderCircle, ShieldAlert, Upload } from "lucide-react";
import { toast } from "sonner";
import { MAX_PROFILE_PHOTO_BYTES } from "@/lib/assessment-gates";

function initialsFor(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "AC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ProfilePhotoUploader({
  name,
  initialHasPhoto,
  initialPhotoUrl = null,
  variant = "avatar",
  context = "assessments and verification",
  compact = false,
  onUploaded,
}: {
  name: string;
  initialHasPhoto: boolean;
  initialPhotoUrl?: string | null;
  variant?: "avatar" | "gate";
  context?: string;
  compact?: boolean;
  onUploaded?: (photoUrl: string) => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [hasPhoto, setHasPhoto] = useState(initialHasPhoto);
  const [photoUrl, setPhotoUrl] = useState<string | null>(
    initialPhotoUrl ?? (initialHasPhoto ? "/api/profile/photo" : null),
  );
  const [imgFailed, setImgFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPG, PNG, or WebP photo.");
      return;
    }
    if (file.size === 0 || file.size > MAX_PROFILE_PHOTO_BYTES) {
      setError("Photo must be 2 MB or smaller.");
      return;
    }

    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("photo", file);
      const res = await fetch("/api/profile/photo", {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not upload profile photo.");
      }
      setHasPhoto(true);
      setImgFailed(false);
      setPhotoUrl(data.photoUrl || `/api/profile/photo?v=${Date.now()}`);
      toast.success("Profile photo saved securely.");
      onUploaded?.(data.photoUrl);
      router.refresh();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not upload profile photo.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  if (variant === "avatar") {
    return (
      <div
        id="profile-photo"
        className="flex flex-col items-center gap-1.5 shrink-0"
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={handleFileChange}
          aria-label="Upload profile photo"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="group relative w-[68px] h-[68px] rounded-[18px] overflow-hidden border-[1.5px] border-blue-200/60 bg-gradient-to-br from-[#2f7bff] to-[#0a3594] text-white shadow-lg flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          title={hasPhoto ? "Change profile photo" : "Upload profile photo"}
        >
          {hasPhoto && photoUrl && !imgFailed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoUrl}
              alt={`${name} profile photo`}
              className="w-full h-full object-cover"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <span className="text-xl font-extrabold tracking-tight">
              {initialsFor(name)}
            </span>
          )}
          <span
            className="absolute inset-0 bg-[#061b4d]/65 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity flex items-center justify-center"
            aria-hidden="true"
          >
            {busy ? (
              <LoaderCircle size={18} className="animate-spin text-white" />
            ) : (
              <Camera size={18} className="text-white" />
            )}
          </span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="text-[11.5px] font-semibold text-blue-100 hover:text-white underline-offset-2 hover:underline whitespace-nowrap"
        >
          {busy ? "Uploading…" : hasPhoto ? "Change photo" : "Upload photo"}
        </button>
        {error ? (
          <span
            role="alert"
            className="text-[11px] font-medium text-amber-200 max-w-[140px] text-center"
          >
            {error}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <section
      id="profile-photo-gate"
      className={`panel ${compact ? "mb-5" : "mb-6"} ${
        hasPhoto
          ? "border-[var(--success-border)] bg-[var(--paper)]"
          : "border-[var(--warning-border)] bg-[var(--paper)]"
      }`}
      role="region"
      aria-label="Profile photo required"
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={handleFileChange}
        aria-label="Upload profile photo to unlock access"
      />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0 max-w-[68ch]">
          <div
            className={`w-12 h-12 rounded-2xl shrink-0 border flex items-center justify-center ${
              hasPhoto
                ? "bg-[var(--success-bg)] border-[var(--success-border)] text-[var(--success)]"
                : "bg-[var(--warning-bg)] border-[var(--warning-border)] text-[var(--warning)]"
            }`}
          >
            {hasPhoto ? (
              <CheckCircle2 size={22} aria-hidden="true" />
            ) : (
              <ShieldAlert size={22} aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <span className="eyebrow">Required Prerequisite · Identity Photo</span>
            <h2 className="mt-0.5 text-lg font-bold">
              {hasPhoto
                ? "Profile photo uploaded"
                : `Upload a profile photo before accessing ${context}`}
            </h2>
            <p className="text-sm text-muted mt-1 m-0">
              {hasPhoto
                ? "Your encrypted headshot is saved privately and visible only to you and authorized ACES reviewers."
                : "Upload a clear JPG, PNG, or WebP headshot (up to 2 MB). Photos are AES-256-GCM encrypted in ACES private storage — never shown publicly — and are required for all assessments and verifications."}
            </p>
            {error ? (
              <p role="alert" className="field-error mt-2 mb-0">
                {error}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {hasPhoto && photoUrl && !imgFailed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoUrl}
              alt={`${name} profile photo`}
              className="w-12 h-12 rounded-xl object-cover border border-[var(--line-strong)]"
              onError={() => setImgFailed(true)}
            />
          ) : null}
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="button"
          >
            {busy ? (
              <>
                <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                Uploading…
              </>
            ) : (
              <>
                <Upload size={16} aria-hidden="true" />
                {hasPhoto ? "Replace photo" : "Upload profile photo"}
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
