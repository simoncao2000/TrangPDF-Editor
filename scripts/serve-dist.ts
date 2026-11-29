import { resolve, sep } from "node:path";

const root = resolve("apps/web/dist");

/**
 * Compile a `_headers` path pattern, treating everything except the wildcard literally.
 * @param pattern Path from the `_headers` file.
 * @returns Anchored matcher for the request pathname.
 */
function matcher(pattern: string): RegExp {
  return new RegExp("^" + pattern.split("*").map(RegExp.escape).join(".*") + "$");
}

const rules: { path: RegExp; headers: Headers }[] = [];
for (const line of (await Bun.file(resolve(root, "_headers")).text()).split(/\r?\n/)) {
  const value = line.trim();
  if (!value || value.startsWith("#")) continue;
  if (value.startsWith("/")) {
    rules.push({ path: matcher(value), headers: new Headers() });
  } else {
    const colon = value.indexOf(":");
    rules.at(-1)!.headers.append(value.slice(0, colon), value.slice(colon + 1).trim());
  }
}

Bun.serve({
  hostname: "localhost",
  port: Number(process.env.PORT ?? 5199),
  /**
   * Serve existing assets, falling back to index.html like Cloudflare Pages' single-page fallback.
   * @param request Incoming browser request.
   * @returns Static response with all matching `_headers` rules.
   */
  async fetch(request) {
    if (!["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405 });
    let path: string;
    try {
      path = decodeURIComponent(new URL(request.url).pathname);
    } catch {
      return new Response(null, { status: 400 });
    }
    if (path.includes("\0") || path.split("/").includes("..") || path.includes("\\")) {
      return new Response(null, { status: 400 });
    }
    if (path.replace(/\/{2,}/g, "/") === "/_headers") return new Response(null, { status: 404 });
    let served = path.endsWith("/") ? path + "index.html" : path;
    let file = Bun.file(resolve(root, "." + served));
    if (!(await file.exists())) {
      if (/\.[a-z0-9]+$/i.test(path)) return new Response(null, { status: 404 });
      served = "/index.html";
      file = Bun.file(resolve(root, "." + served));
    }
    if (!file.name?.startsWith(root + sep) || !(await file.exists())) return new Response(null, { status: 404 });
    const headers = new Headers();
    for (const rule of rules) {
      if (rule.path.test(path) || (served !== path && rule.path.test(served))) {
        for (const [name, value] of rule.headers) headers.append(name, value);
      }
    }
    headers.set("Content-Type", served.endsWith(".wasm") ? "application/wasm" : file.type);
    return new Response(request.method === "HEAD" ? null : file, { headers });
  },
});
