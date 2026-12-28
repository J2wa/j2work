import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { once } from "node:events";

// The HTTP tests use an isolated, in-memory substitute for the private buckets.
export async function storageFixture() {
  const files = new Map<string, Buffer>();
  const key = randomUUID();
  const server = createServer(async (req, res) => {
    const body: Buffer[] = [];
    for await (const part of req) body.push(part);
    const data = Buffer.concat(body);
    const path = req.url!.slice(1);
    if (req.method === "POST" && req.headers["x-careers-key"] === key) {
      const { action, path: object } = JSON.parse(data.toString());
      if (action === "read" && !files.has(object))
        return res.writeHead(404).end();
      if (action === "discard") files.delete(object);
      return res.end(JSON.stringify({ url: origin + "/" + object }));
    }
    if (req.method === "PUT" && !files.has(path)) {
      files.set(path, data);
      return res.end();
    }
    if (req.method === "GET" && files.has(path))
      return res.end(files.get(path));
    res.writeHead(403).end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No test port");
  const origin = "http://127.0.0.1:" + address.port;
  return {
    env: { CAREERS_STORAGE_KEY: key, CAREERS_STORAGE_URL: origin },
    files,
    close: () => server.close(),
  };
}
