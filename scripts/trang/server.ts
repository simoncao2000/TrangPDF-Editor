import { existsSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { connect } from "node:net";
import { dirname, resolve } from "node:path";
import { start } from "./process";

export const defaultUrl = "http://127.0.0.1:5199";
const root = realpathSync(resolve(import.meta.dir, "../.."));
const web = resolve(root, "apps/web");

/** @param target Editor base URL. @returns The app entry URL. */
export function editorUrl(target: string) {
  const url = new URL(target);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Expected an HTTP(S) URL");
  return new URL("/app", url);
}

/** @param url Editor URL. @returns The listening PID and its canonical working directory, when known. */
function listener(url: URL) {
  const port = url.port || (url.protocol === "https:" ? "443" : "80");
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) return { pid: null, root: null };
  const sockets = Bun.spawnSync(["lsof", "-nP", "-a", "-iTCP:" + port, "-sTCP:LISTEN", "-Fp"]);
  const pids = sockets.stdout.toString().match(/^p\d+$/gm) ?? [];
  if (pids.length !== 1) return { pid: null, root: null };
  const pid = Number(pids[0]!.slice(1));
  const cwd = Bun.spawnSync(["lsof", "-a", "-p", String(pid), "-d", "cwd", "-Fn"]);
  const path = cwd.stdout.toString().match(/^n(.+)$/m)?.[1];
  const checkout = path?.endsWith("/apps/web") ? resolve(path, "../..") : undefined;
  return { pid, root: checkout && existsSync(resolve(checkout, ".git")) ? checkout : (path ?? null) };
}

/** @param url Editor URL. @returns Whether the port is accepting TCP connections. */
function listening(url: URL) {
  return new Promise<boolean>((done) => {
    const socket = connect(
      Number(url.port || (url.protocol === "https:" ? 443 : 80)),
      url.hostname.replace(/^\[|\]$/g, ""),
    );
    /** @param connected Whether TCP connected. @returns Nothing. */
    const finish = (connected: boolean) => {
      socket.destroy();
      done(connected);
    };
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
    socket.setTimeout(1500, () => finish(false));
  });
}

/** @param url Editor URL. @returns Whether the URL serves the TrangPDF editor. */
async function isEditor(url: URL) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(2500), redirect: "error" });
    const html = await response.text();
    return response.ok && html.includes("<title>TrangPDF</title>") && html.includes('src="/editor-gestures.js"');
  } catch {
    return false;
  }
}

/** @param target Editor base URL. @returns Port ownership and the observed server root. */
export async function portState(target: string): Promise<{
  port: "free" | "ours" | "foreign";
  root: string | null;
  url: string;
}> {
  const url = editorUrl(target);
  if (!(await listening(url))) {
    if (target === defaultUrl) return portState("http://[::1]:5199");
    return { port: "free", root: null, url: url.origin };
  }
  const owner = listener(url);
  const ours = owner.root === root && (await isEditor(url)) && owner.pid === listener(url).pid;
  return { port: ours ? "ours" : "foreign", root: owner.root, url: url.origin };
}

/** @param run Action on the editor. @param options Server mode or explicit URL. @returns The action result. */
export async function withServer<T>(
  run: (url: string, root: string | null) => Promise<T>,
  options: { explicit?: string; production?: boolean; reuse?: boolean } = {},
): Promise<T> {
  if (options.explicit) return run(options.explicit, (await portState(options.explicit)).root);
  if (options.reuse && !options.production) {
    const existing = await portState(defaultUrl);
    if (existing.port === "ours") return run(existing.url, root);
  }

  const host = options.production ? "localhost" : "127.0.0.1";
  const require = createRequire(resolve(web, "package.json"));
  const vite = resolve(dirname(require.resolve("vite/package.json")), "bin/vite.js");
  for (let attempt = 0; attempt < 3; attempt++) {
    const probe = Bun.serve({
      hostname: host,
      port: 0,
      /** @returns A placeholder response for the port reservation. */
      fetch() {
        return new Response();
      },
    });
    const port = String(probe.port);
    await probe.stop(true);
    const url = new URL("http://" + host + ":" + port);
    const argv = options.production
      ? [process.execPath, "e2e/serve-dist.ts"]
      : [process.execPath, vite, "--host", host, "--port", port, "--strictPort"];
    const server = start(argv, {
      cwd: options.production ? root : web,
      env: { ...process.env, PORT: port },
    });
    void server.child.stdout.pipeTo(new WritableStream());
    void server.child.stderr.pipeTo(new WritableStream());
    try {
      const deadline = Date.now() + 30_000;
      while (Date.now() < deadline && server.child.exitCode === null && server.child.signalCode === null) {
        if (server.child.pid && listener(url).pid === server.child.pid && (await isEditor(editorUrl(url.href)))) {
          return await run(url.origin, root);
        }
        if (!server.child.pid) break;
        await Bun.sleep(150);
      }
      if (!(await listening(url)) || listener(url).pid === server.child.pid) {
        throw new Error("Editor server failed on port " + port);
      }
    } finally {
      await server.stop();
    }
  }
  throw new Error("Could not acquire an editor port");
}
