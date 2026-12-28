// Server only. Never persist signed URLs or accept a destination from a client.
export function storageConfigured() {
  return Boolean(
    process.env.CAREERS_STORAGE_URL?.trim() &&
    process.env.CAREERS_STORAGE_KEY?.trim(),
  );
}

async function requestStorage(
  action: "upload" | "read" | "discard",
  path: string,
) {
  const endpoint = process.env.CAREERS_STORAGE_URL?.trim();
  const key = process.env.CAREERS_STORAGE_KEY?.trim();
  if (!endpoint || !key) throw new Error("Storage unavailable");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-careers-key": key },
    body: JSON.stringify({ action, path }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (action === "read" && response.status === 404) return null;
  if (!response.ok) throw new Error("Storage operation failed");
  if (action === "discard") return null;
  const { url } = await response.json();
  if (
    typeof url !== "string" ||
    new URL(url).origin !== new URL(endpoint).origin
  )
    throw new Error("Invalid storage response");
  return url;
}

export async function createUploadUrl(path: string) {
  const url = await requestStorage("upload", path);
  if (!url) throw new Error("Upload unavailable");
  return url;
}

export function discardInvalidResume(path: string) {
  return requestStorage("discard", path);
}

export async function readStoredFile(path: string) {
  const url = await requestStorage("read", path);
  if (!url) return null;
  const result = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  if (result.status === 404) return null;
  if (result.status !== 200 || !result.body) throw new Error("Download failed");
  return result;
}

// Older rows contain absolute URLs. Resolve only the original object key in
// our private bucket, and never fetch that URL or another applicant's file.
export function resumeKey(reference: string, applicantId: string) {
  const path = reference.startsWith("https://")
    ? URL.parse(reference)
        ?.pathname.slice(1)
        .replace(
          /^storage\/v1\/object\/(?:authenticated\/)?careers-resumes\//,
          "",
        )
    : reference;
  if (
    !path ||
    !/^resumes\/[\w-]{1,128}\/[a-f0-9-]{36}\.(pdf|docx)$/.test(path) ||
    path.split("/")[1] !== applicantId
  )
    return null;
  return path;
}

export function readResume(reference: string, applicantId: string) {
  const path = resumeKey(reference, applicantId);
  return path ? readStoredFile(path) : null;
}

// Legacy profiles may point at objects that have not yet been recovered.
// Check before the application transaction, without downloading the resume.
export async function legacyResumeAvailable(
  reference: string,
  applicantId: string,
) {
  const path = resumeKey(reference, applicantId);
  return Boolean(path && (await requestStorage("read", path)));
}
