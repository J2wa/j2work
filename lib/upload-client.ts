"use client";
const retry = "We couldn’t upload your resume. Please try again.";

async function post(path: string, body: object) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  const data = await res?.json().catch(() => null);
  if (!res?.ok || !data) throw new Error(data?.error || retry);
  return data;
}

export async function uploadResume(
  file: File,
  onProgress: (value: number) => void,
) {
  onProgress(0);
  const { url, pathname, contentType } = await post("/api/resume/upload", {
    filename: file.name,
    size: file.size,
  });
  // Direct, write-only transfer keeps the full 5 MiB limit and progress events.
  await new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    const failed = () => reject(new Error(retry));
    request.open("PUT", url);
    request.timeout = 120000;
    request.setRequestHeader("Content-Type", contentType);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable)
        onProgress(Math.round((95 * event.loaded) / event.total));
    };
    request.onerror = request.ontimeout = request.onabort = failed;
    request.onload = () =>
      request.status >= 200 && request.status < 300 ? resolve() : failed();
    request.send(file);
  });
  await post("/api/resume/complete", { pathname });
  onProgress(100);
}
