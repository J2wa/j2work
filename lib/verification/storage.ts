import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
  randomUUID,
} from "node:crypto";
function secret() {
  const key = process.env.CAREERS_STORAGE_KEY?.trim();
  if (!key) throw Error("Missing verification storage configuration");
  return key;
}
function derived(id: string) {
  return Buffer.from(
    hkdfSync("sha256", secret(), "aces-verification-v1", id, 32),
  );
}
export function seal(id: string, data: Buffer) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", derived(id), nonce);
  return Buffer.concat([
    nonce,
    cipher.update(data),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
}
export function unseal(id: string, box: Buffer) {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    derived(id),
    box.subarray(0, 12),
  );
  decipher.setAuthTag(box.subarray(-16));
  return Buffer.concat([
    decipher.update(box.subarray(12, -16)),
    decipher.final(),
  ]);
}
export async function vault(
  operation: "initialize" | "read" | "write" | "delete",
  id = "",
  data?: Buffer,
) {
  const url = new URL(process.env.CAREERS_STORAGE_URL!.trim());
  url.pathname = url.pathname.replace(
    /careers-storage\/?$/,
    "careers-verification",
  );
  if (!url.pathname.endsWith("/careers-verification"))
    throw Error("Unexpected verification endpoint");
  const result = await fetch(url, {
    method: "POST",
    headers: {
      "x-careers-key": secret(),
      "x-object": id,
      "x-operation": operation,
      "content-type": "application/octet-stream",
    },
    body: data ? new Uint8Array(seal(id, data)) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
  if (!result.ok) throw Error("Private storage failed " + result.status);
  return operation === "read"
    ? unseal(id, Buffer.from(await result.arrayBuffer()))
    : Buffer.alloc(0);
}
export async function checkVault() {
  await vault("initialize");
  const id = randomUUID(),
    test = randomBytes(80);
  await vault("write", id, test);
  try {
    if (!(await vault("read", id)).equals(test))
      throw Error("Private storage mismatch");
  } finally {
    await vault("delete", id);
  }
}
