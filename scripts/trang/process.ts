import type { BrowserType, LaunchOptions } from "playwright";

let stopping = false;
const cleanups = new Set<() => Promise<void>>();

/** @param cleanup Releases an owned resource. @returns A function that removes the cleanup. */
function own(cleanup: () => Promise<void>) {
  cleanups.add(cleanup);
  if (stopping) void cleanup().catch(() => undefined);
  return () => cleanups.delete(cleanup);
}

/** @param engine Browser engine. @param options Launch settings. @returns The owned browser and its cleanup. */
export async function launchBrowser(engine: BrowserType, options?: LaunchOptions) {
  if (stopping) throw new Error("Interrupted");
  const pending = engine.launch({ ...options, handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false });
  const release = own(close);
  try {
    return { browser: await pending, close };
  } catch (error) {
    release();
    throw error;
  }

  /** @returns Once the browser exits. */
  async function close() {
    try {
      await (await pending).close();
    } finally {
      release();
    }
  }
}

/** @returns Once all owned resources have been released. */
export async function stopChildren() {
  stopping = true;
  await Promise.allSettled([...cleanups].map((cleanup) => cleanup()));
}

/** @param argv Child arguments. @param options Child cwd and environment. @returns The child and its lifecycle. */
export function start(argv: string[], options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}) {
  if (stopping) throw new Error("Interrupted");
  const child = Bun.spawn(argv, { ...options, stdout: "pipe", stderr: "pipe", detached: true });
  const exited = child.exited.catch(() => 1);

  /** @param signal Signal for the owned process group. @returns Nothing. */
  function signalGroup(signal: NodeJS.Signals) {
    if (!child.pid) return;
    try {
      process.kill(-child.pid, signal);
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "ESRCH")) throw error;
    }
  }

  /** @returns Once the owned process group has shut down. */
  async function stop() {
    signalGroup("SIGTERM");
    const timeout = setTimeout(() => signalGroup("SIGKILL"), 2000);
    try {
      await exited;
      signalGroup("SIGKILL");
    } finally {
      clearTimeout(timeout);
    }
  }

  const release = own(stop);
  void exited.then(release);
  return { child, exited, stop };
}

/** @param message Error or diagnostic text. @returns Its first nonempty line without ANSI formatting. */
export function firstLine(message: string) {
  return stripAnsi(message).trim().split("\n")[0] ?? "";
}

/** @param message Diagnostic text. @returns Text without ANSI formatting. */
export function stripAnsi(message: string) {
  return Bun.stripANSI(message);
}
