import { createUploadUrl } from "./careers-storage";

export const MAX_JOB_HEADER_BYTES = 2 * 1024 * 1024;

export function sniffImageExt(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte))
    return "png";
  const decoder = new TextDecoder();
  if (
    decoder.decode(bytes.subarray(0, 4)) === "RIFF" &&
    decoder.decode(bytes.subarray(8, 12)) === "WEBP"
  )
    return "webp";
  return null;
}

export async function storeJobHeader(
  bytes: Uint8Array,
  ext: NonNullable<ReturnType<typeof sniffImageExt>>,
) {
  const name = `${crypto.randomUUID()}.${ext}`;
  const url = await createUploadUrl("job-headers/" + name);
  const response = await fetch(url, {
    method: "PUT",
    body: Buffer.from(bytes),
    headers: { "Content-Type": ext === "jpg" ? "image/jpeg" : "image/" + ext },
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error("Header upload failed");
  return `/api/job-images/${name}`;
}
