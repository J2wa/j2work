"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  CheckCircle2,
  LoaderCircle,
  Lock,
  ShieldAlert,
  Upload,
  X,
} from "lucide-react";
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

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
  const previewUrlRef = useRef<string | null>(null);
  const [hasPhoto, setHasPhoto] = useState(initialHasPhoto);
  const [photoUrl, setPhotoUrl] = useState<string | null>(
    initialPhotoUrl ?? (initialHasPhoto ? "/api/profile/photo" : null),
  );
  const [imgFailed, setImgFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  function clearPending() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPendingFile(null);
    setPendingPreviewUrl(null);
  }

  function validateFile(file: File): string | null {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return "Choose a JPG, PNG, or WebP photo.";
    }
    if (file.size === 0 || file.size > MAX_PROFILE_PHOTO_BYTES) {
      return "Photo must be 2 MB or smaller.";
    }
    return null;
  }

  async function uploadFile(file: File) {
    setError("");
    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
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
      clearPending();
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

  function stageOrUpload(file: File | undefined) {
    if (!file) return;
    setError("");
    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (variant === "avatar") {
      void uploadFile(file);
      return;
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setPendingFile(file);
    setPendingPreviewUrl(url);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    stageOrUpload(file);
  }

  function handleDragEnter(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!busy) setIsDragging(true);
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!busy && !isDragging) setIsDragging(true);
  }

  function handleDragLeave(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    const nextTarget = e.relatedTarget as Node | null;
    if (!nextTarget || !e.currentTarget.contains(nextTarget)) {
      setIsDragging(false);
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (busy) return;
    const file = e.dataTransfer.files?.[0];
    stageOrUpload(file);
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
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`group relative w-[68px] h-[68px] rounded-[18px] overflow-hidden border-[1.5px] bg-gradient-to-br from-[#2f7bff] to-[#0a3594] text-white shadow-lg flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white transition-transform ${
            isDragging
              ? "border-white scale-105 ring-4 ring-white/30"
              : "border-blue-200/60"
          }`}
          title={hasPhoto ? "Click or drop to change profile photo" : "Click or drop to upload profile photo"}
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
            className={`absolute inset-0 bg-[#061b4d]/65 transition-opacity flex items-center justify-center ${
              isDragging
                ? "opacity-100"
                : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
            }`}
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
      className={`panel grid gap-4 ${compact ? "mb-5" : "mb-6"} ${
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
      <div className="flex flex-wrap items-start justify-between gap-4">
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
                : "Upload a clear JPG, PNG, or WebP headshot (up to 2 MB). Photos are never shown publicly and are required for all assessments and verifications."}
            </p>
          </div>
        </div>
        {hasPhoto && photoUrl && !imgFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoUrl}
            alt={`${name} profile photo`}
            className="w-12 h-12 rounded-xl object-cover border border-[var(--line-strong)] shrink-0"
            onError={() => setImgFailed(true)}
          />
        ) : null}
      </div>

      {pendingFile && pendingPreviewUrl ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--primary-border)] bg-[var(--primary-soft)] p-3.5">
          <div className="flex items-center gap-3.5 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pendingPreviewUrl}
              alt="Selected profile photo preview"
              className="w-[76px] h-[76px] rounded-2xl object-cover border border-[var(--line-strong)] shrink-0"
            />
            <div className="min-w-0">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--primary-ink)]">
                Square crop preview
              </span>
              <p className="text-sm font-semibold m-0 truncate max-w-[260px]">
                {pendingFile.name}
              </p>
              <p className="text-xs text-muted m-0">
                {formatBytes(pendingFile.size)} · Ready to encrypt &amp; save
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={busy}
              onClick={() => void uploadFile(pendingFile)}
              className="button small"
            >
              {busy ? (
                <>
                  <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />
                  Encrypting…
                </>
              ) : (
                <>
                  <Lock size={14} aria-hidden="true" />
                  Save encrypted photo
                </>
              )}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className="button small secondary"
            >
              Choose different
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={clearPending}
              className="button small secondary"
              aria-label="Cancel selected photo"
            >
              <X size={14} aria-hidden="true" />
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`vault-dropzone w-full text-center${isDragging ? " is-dragging" : ""}`}
        >
          <span className="vault-dropzone-icon" aria-hidden="true">
            {busy ? (
              <LoaderCircle size={20} className="animate-spin" />
            ) : (
              <Upload size={20} />
            )}
          </span>
          <span className="vault-dropzone-title">
            {hasPhoto
              ? "Drop a new headshot here or click to replace"
              : "Drop a headshot here or click to browse"}
          </span>
          <span className="vault-dropzone-sub">
            JPG, PNG, or WebP · max 2 MB · previewed before saving
          </span>
          <span className="vault-trust-pill">
            <Lock size={12} aria-hidden="true" />
            AES-256-GCM Private Vault · Admin-only
          </span>
        </button>
      )}

      {error ? (
        <p role="alert" className="field-error m-0">
          {error}
        </p>
      ) : null}
    </section>
  );
}
