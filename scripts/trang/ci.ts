import { firstLine, stripAnsi } from "./process";

type Run = (argv: string[]) => Promise<{ status: number; stdout: string; stderr: string }>;

/** @param log Failed job output. @returns Up to ten distinct, short failure lines. */
export function parseFailures(log: string): string[] {
  const failures = new Set<string>();
  for (const raw of stripAnsi(log).split(/\r?\n/)) {
    const line = raw
      .replace(/^(?:[^\t]*\t){2}/, "")
      .replace(/^\s*\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z\s*/, "")
      .trim();
    const failure = /\[[^\]]+\]\s*›\s*.+:\d+(?::\d+)?\s*›\s*.+|^\(fail\)\s+.+|##\[error\].*|\berror:.*/i.exec(line);
    if (!failure) continue;
    failures.add(failure[0].slice(0, 160));
    if (failures.size === 10) break;
  }
  return [...failures];
}

/** @param run Process runner. @param args GitHub CLI arguments. @returns GitHub CLI output. */
async function gh(run: Run, args: string[]) {
  const result = await run(["gh", ...args]);
  if (result.status) throw new Error(firstLine(result.stderr || result.stdout) || "gh command failed");
  return result.stdout;
}

/** @param operand PR number or branch. @param run Process runner. @returns The latest CI job results. */
export async function ci(operand: string, run: Run) {
  if (!Bun.which("gh")) throw new Error("GitHub CLI (gh) is required");
  const filter = /^\d+$/.test(operand)
    ? ["--commit", (await gh(run, ["pr", "view", operand, "--json", "headRefOid", "--jq", ".headRefOid"])).trim()]
    : ["--branch", operand];
  const id = (
    await gh(run, [
      "run",
      "list",
      "--workflow",
      "ci.yml",
      ...filter,
      "--limit",
      "1",
      "--json",
      "databaseId",
      "--jq",
      ".[0].databaseId",
    ])
  ).trim();
  if (!/^\d+$/.test(id)) throw new Error("No CI run found for " + operand);

  const { jobs }: { jobs: { name: string; status: string; conclusion: string; url: string; databaseId: number }[] } =
    JSON.parse(await gh(run, ["run", "view", id, "--json", "jobs"]));
  const results = [];
  for (const job of jobs) {
    const status = job.status !== "completed" ? "pending" : job.conclusion === "success" ? "pass" : job.conclusion;
    const row = { job: job.name, status, url: job.url };
    if (status === "failure") {
      const log = await gh(run, ["run", "view", id, "--job", String(job.databaseId), "--log-failed"]);
      results.push({ ...row, failures: parseFailures(log) });
    } else {
      results.push(row);
    }
  }
  return { ok: results.length > 0 && results.every(({ status }) => status === "pass"), results };
}
