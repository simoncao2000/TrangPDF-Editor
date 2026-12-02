import { mkdir, mkdtemp, stat, symlink } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, webkit } from "playwright";
import type { JSONReport, JSONReportSuite } from "playwright/types/testReporter";
import { parse, parseSteps } from "./args";
import { ci } from "./ci";
import { drive } from "./drive";
import { firstLine, launchBrowser, start, stopChildren, stripAnsi } from "./process";
import { defaultUrl, portState, withServer } from "./server";
import { openStory, serveStories, storyIds } from "./story-server";

const checks = ["typecheck", "lint", "format:check", "build", "test"];
type Result = { ok?: boolean; results: unknown[]; artifacts?: string[] };

/** @param argv Child argv. @param options Child cwd and environment. @returns Captured status and output. */
async function run(argv: string[], options?: { cwd?: string; env?: NodeJS.ProcessEnv }) {
  const { child, exited } = start(argv, options);
  const [status, stdout, stderr] = await Promise.all([
    exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  return { status, stdout, stderr };
}

/** @param path Build entry. @returns Build state relative to source modification times. */
async function buildState(path: string) {
  const info = await stat(path).catch(() => null);
  if (!info) return "missing";
  for (const pattern of ["packages/**/src/**/*", "apps/web/src/**/*", ".storybook/**/*"]) {
    for await (const source of new Bun.Glob(pattern).scan({ dot: true })) {
      if ((await stat(source)).mtimeMs > info.mtimeMs) return "stale";
    }
  }
  return "current";
}

/** @param engine Browser engine. @returns Browser availability and any launch error. */
async function browserAvailable(engine: typeof chromium) {
  try {
    const { close } = await launchBrowser(engine);
    await close();
    return { available: true };
  } catch (error) {
    return { available: false, error: firstLine(String(error)) };
  }
}

/** @param url Target editor. @returns Environment report. */
async function doctor(url: string): Promise<Result> {
  const [chrome, safari, python, pypdf, corpus, server, dist, storybook] = await Promise.all([
    browserAvailable(chromium),
    browserAvailable(webkit),
    run(["python3", "--version"]).then((r) => r.status === 0),
    run(["python3", "-c", "import pypdf"]).then((r) => r.status === 0),
    Bun.file("test-corpus/text.pdf").exists(),
    portState(url),
    buildState("apps/web/dist/app/index.html"),
    buildState("storybook-static/index.json"),
  ]);
  return {
    ok:
      chrome.available &&
      safari.available &&
      pypdf &&
      corpus &&
      (server.port === "ours" || (url === defaultUrl && server.port === "free")),
    results: [{ chromium: chrome, webkit: safari, python3: python, pypdf, corpus, ...server, dist, storybook }],
  };
}

/** @param pattern Story ID substring. @param out Artifact directory. @returns Matching screenshots. */
async function story(pattern: string, out: string): Promise<Result> {
  if ((await buildState("storybook-static/index.json")) !== "current") {
    const built = await run(["bun", "run", "build-storybook"]);
    if (built.status) throw new Error(firstLine(built.stderr || built.stdout));
  }
  const ids = (await storyIds()).filter((id) => id.toLowerCase().includes(pattern.toLowerCase()));
  if (!ids.length) throw new Error("No matching stories");
  const server = serveStories();
  try {
    const { browser, close } = await launchBrowser(chromium, { executablePath: process.env.STORYBOOK_CHROME });
    try {
      const page = await browser.newPage();
      const artifacts = [];
      for (const id of ids) {
        await openStory(page, server.url, id);
        const path = resolve(out, id + ".png");
        await page.screenshot({ path });
        artifacts.push(path);
      }
      return { results: ids.map((id) => ({ story: id })), artifacts };
    } finally {
      await close();
    }
  } finally {
    await server.stop(true);
  }
}

/** @param result Captured Playwright process. @returns Parsed JSON reporter output. */
function parseReport(result: Awaited<ReturnType<typeof run>>): JSONReport {
  try {
    return JSON.parse(result.stdout);
  } catch {
    throw new Error(firstLine(result.stderr) || "Playwright did not produce a JSON report");
  }
}

/** @param suites Playwright suites. @returns Flattened test results. */
function tests(suites: JSONReportSuite[]) {
  return suites.flatMap((suite): { test: JSONReportSuite["specs"][number]["tests"][number]; title: string }[] => [
    ...suite.specs.flatMap((spec) => spec.tests.map((test) => ({ test, title: spec.title }))),
    ...tests(suite.suites ?? []),
  ]);
}

/** @param url Editor server. @param grep Test filter. @param options Project and paths. @returns Process output. */
function playwright(
  url: string,
  grep: string,
  options: { project?: string; out: string; cwd?: string; production: boolean },
) {
  return run(
    [
      "bun",
      resolve("node_modules/.bin/playwright"),
      "test",
      "--config",
      resolve("scripts/trang/playwright.config.ts"),
      "--grep",
      grep,
      "--reporter=json",
      "--output",
      options.out,
      ...(options.project ? ["--project", options.project] : []),
    ],
    { cwd: options.cwd, env: { ...process.env, TRANG_E2E_URL: url, E2E_PROD: options.production ? "1" : "0" } },
  );
}

/** @returns Once a fresh production build exists. */
async function ensureBuild() {
  if ((await buildState("apps/web/dist/app/index.html")) === "current") return;
  const built = await run(["bun", "run", "build"]);
  if (built.status) throw new Error(firstLine(built.stderr || built.stdout));
}

/** @param grep Playwright grep. @param project Optional project. @param out Artifacts. @returns Test evidence. */
async function e2e(grep: string, project: string | undefined, out: string): Promise<Result> {
  const production = process.env.E2E_PROD === "1";
  if (production) await ensureBuild();
  await mkdir(out, { recursive: true });
  const suiteDir = await mkdtemp(resolve(out, "suite-"));
  const result = await withServer(
    (url) => playwright(url, grep, { project, out: resolve(suiteDir, "playwright"), production }),
    {
      production,
    },
  );
  const path = resolve(suiteDir, "report.json");
  const parsed = parseReport(result);
  await Bun.write(path, result.stdout);
  const results = tests(parsed.suites).map(({ test, title }) => {
    const last = test.results.at(-1);
    const error = firstLine(last?.error?.message ?? "");
    return {
      status: last?.status ?? test.status,
      project: test.projectName,
      ms: last?.duration ?? 0,
      test: title,
      ...(error && { error }),
    };
  });
  return {
    ok: result.status === 0,
    artifacts: [path],
    results: [...results, ...parsed.errors.map(({ message }) => ({ error: firstLine(message ?? "") }))],
  };
}

/** @param runs Trial count. @param out Artifact directory. @param dev Use Vite dev server. @returns Measurements. */
async function bench(runs: number, out: string, dev: boolean): Promise<Result> {
  const mode = dev ? "dev" : "prod";
  if (!dev) await ensureBuild();
  const fixture = resolve("test-corpus/large-1000-pages.pdf");
  await stat(fixture);
  await mkdir(out, { recursive: true });
  const samples: { measurements: Record<string, number | null>; path: string }[] = [];
  const failures: { run: number; error: string }[] = [];
  await withServer(
    async (url) => {
      for (let i = 1; i <= runs; i++) {
        try {
          const cwd = await mkdtemp(resolve(out, "run-" + i + "-"));
          await mkdir(resolve(cwd, "test-corpus"), { recursive: true });
          await symlink(fixture, resolve(cwd, "test-corpus/large-1000-pages.pdf"));
          const result = await playwright(url, "1000 pages, scroll and zoom", {
            project: "desktop",
            production: !dev,
            out: resolve(cwd, "playwright"),
            cwd,
          });
          const path = resolve(cwd, "e2e/results/perf.json");
          if (result.status || !(await Bun.file(path).exists())) {
            const parsed = parseReport(result);
            const error = parsed.errors[0] ?? tests(parsed.suites)[0]?.test.results.at(-1)?.error;
            throw new Error(firstLine(error?.message ?? result.stderr) || "Performance scenario produced no data");
          }
          const { desktop }: { desktop: Record<string, number | null> } = await Bun.file(path).json();
          samples.push({ measurements: desktop, path });
        } catch (error) {
          failures.push({ run: i, error: firstLine(error instanceof Error ? error.message : String(error)) });
        }
      }
    },
    { production: !dev },
  );
  const measurements = samples.flatMap(({ measurements }) => Object.entries(measurements));
  const metrics = [...new Set(measurements.map(([metric]) => metric))].flatMap((metric) => {
    const values = measurements
      .flatMap(([key, value]) => (key === metric && value !== null ? [value] : []))
      .toSorted((a, b) => a - b);
    if (!values.length) return [];
    const median = (values[Math.floor((values.length - 1) / 2)]! + values[Math.floor(values.length / 2)]!) / 2;
    return [{ metric, runs: values.length, median, min: values[0], max: values.at(-1) }];
  });
  return {
    ok: failures.length === 0,
    results: [{ mode, runs }, ...failures, ...metrics],
    artifacts: samples.map(({ path }) => path),
  };
}

/** @param failFast Stop once a check fails. @returns Check statuses. */
async function check(failFast: boolean): Promise<Result> {
  const results = [];
  for (const name of checks) {
    const start = performance.now();
    const result = await run(["bun", "run", name]);
    const seconds = Number(((performance.now() - start) / 1000).toFixed(2));
    const failed = result.status !== 0;
    const lines = stripAnsi(result.stderr || result.stdout)
      .trim()
      .split("\n");
    const error = lines.find((line) => /\(fail\)|\[warn\]|\[error\]|^error:/.test(line)) ?? lines.at(-1);
    results.push({ check: name, status: failed ? "fail" : "pass", seconds, ...(failed && { error }) });
    if (failed && failFast) break;
  }
  return { ok: results.every(({ status }) => status === "pass"), results };
}

/** @param args Validated command arguments. @param out Artifact directory. @returns Command results. */
function execute(args: ReturnType<typeof parse>, out: string): Promise<Result> {
  switch (args.command) {
    case "doctor":
      return doctor(args.url ?? defaultUrl);
    case "do":
      return drive(args, parseSteps(args.operands), out);
    case "story":
      return story(args.operands[0]!, out);
    case "e2e":
      return e2e(args.operands[0]!, args.project, out);
    case "bench":
      return bench(args.runs, out, args.dev ?? false);
    case "ci":
      return ci(args.operands[0]!, run);
    case "check":
      return check(args["fail-fast"] ?? false);
  }
}

/** @param argv CLI tokens. @returns Once the command report has been printed. */
async function main(argv: string[]) {
  let args: ReturnType<typeof parse> | undefined;
  let result: Result;
  try {
    args = parse(argv);
    const out = resolve(
      args.out ?? "e2e/results/trang/" + new Date().toISOString().replace(/:/g, "-") + "-" + process.pid,
    );
    result = await execute(args, out);
  } catch (error) {
    result = { ok: false, results: [{ error: firstLine(error instanceof Error ? error.message : String(error)) }] };
  }
  const { ok = true, artifacts = [], results } = result;
  if (args?.json) console.log(JSON.stringify({ ok, command: args.command, results, artifacts }));
  else {
    for (const row of results) console.log(JSON.stringify(row));
    for (const artifact of artifacts) console.log(artifact);
  }
  process.exitCode = ok ? 0 : 1;
}

/** @returns Nothing. */
function interrupted() {
  void stopChildren().then(() => process.exit(1));
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, interrupted);
await main(process.argv.slice(2));
