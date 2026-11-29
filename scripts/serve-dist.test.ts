import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

let port: number;
let origin: string;
let server: ReturnType<typeof spawn>;

beforeAll(async () => {
  const reservation = createServer();
  await new Promise<void>((resolve) => reservation.listen(0, "127.0.0.1", resolve));
  port = (reservation.address() as { port: number }).port;
  await new Promise<void>((resolve, reject) => reservation.close((error) => (error ? reject(error) : resolve())));
  origin = `http://localhost:${port}`;
  server = spawn("bun", ["scripts/serve-dist.ts"], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port) },
    stdio: "ignore",
  });
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const response = await fetch(origin);
      if (response.ok) return;
    } catch {
      // The server has not bound its port yet.
    }
    await Bun.sleep(50);
  }
  throw new Error("serve-dist did not start");
});

afterAll(() => server?.kill());

describe("production static server", () => {
  test("merges wildcard and exact path headers", async () => {
    const root = await fetch(origin);
    expect(root.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
    expect(root.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(root.headers.get("Cache-Control")).toBe("no-cache");

    const index = await fetch(`${origin}/index.html`);
    expect(index.headers.get("Cache-Control")).toBe("no-cache");
    expect(index.headers.get("Content-Security-Policy")).toContain("default-src 'self'");

    const asset = await fetch(`${origin}/assets/pdfium-BJ2Yip8Q.wasm`);
    expect(asset.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(asset.headers.get("Content-Type")).toBe("application/wasm");
  });

  test("serves real files before applying the SPA fallback", async () => {
    const asset = await fetch(`${origin}/favicon.svg`);
    expect(asset.status).toBe(200);
    expect(asset.headers.get("Content-Type")).toContain("image/svg+xml");

    const route = await fetch(`${origin}/editor/123`);
    expect(route.status).toBe(200);
    expect(await route.text()).toContain('<div id="root">');

    const missing = await fetch(`${origin}/assets/not-present.js`);
    expect(missing.status).toBe(404);
  });
});
