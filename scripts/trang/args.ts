import { parseArgs } from "node:util";

const arity = {
  open: 1,
  paint: 1,
  palette: 1,
  click: 1,
  tap: 1,
  dblclick: 1,
  drag: 2,
  type: 1,
  press: 1,
  "edit-word": 1,
  wait: 1,
  bounds: 1,
  viewport: 1,
  aria: 0,
  shot: 1,
  save: 1,
  eval: 1,
} as const;
const commandArity = { doctor: 0, do: "steps", story: 1, bench: 0, e2e: 1, check: 0, ci: 1 } as const;
const usage =
  "Usage: trang doctor | do [--pdf PDF] <steps> | story <substring> | bench [--runs N] [--dev] | e2e <grep> | check" +
  " | ci <PR number | branch>" +
  ". A leading open step overrides --pdf.";

/** @param value Command token. @returns Whether it names a command. */
function isCommand(value: string): value is keyof typeof commandArity {
  return Object.hasOwn(commandArity, value);
}

type Verb = keyof typeof arity;
export type Step = { verb: Verb; args: string[] };

/** @param value Command token. @returns Whether the token is a step verb. */
function isVerb(value: string): value is Verb {
  return Object.hasOwn(arity, value);
}

/** @param tokens Ordered step tokens. @returns Steps with their operands. */
export function parseSteps(tokens: string[]): Step[] {
  const steps: Step[] = [];
  for (let i = 0; i < tokens.length;) {
    const verb = tokens[i++]!;
    if (!isVerb(verb)) throw new Error("Unknown step " + verb);
    const next = tokens[i];
    const count = verb === "aria" && next && !isVerb(next) ? 1 : arity[verb];
    const args = tokens.slice(i, i + count);
    if (args.length !== count) throw new Error("Missing operand for " + verb);
    steps.push({ verb, args });
    i += count;
  }
  return steps;
}

/** @param value Width and height joined by x. @returns Positive viewport dimensions in CSS pixels. */
export function viewportSize(value: string) {
  const match = /^([1-9]\d*)x([1-9]\d*)$/.exec(value);
  const width = Number(match?.[1]);
  const height = Number(match?.[2]);
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height)) {
    throw new Error("Expected viewport dimensions as WxH, e.g. 320x640");
  }
  return { width, height };
}

/** @param value User-supplied filename. @returns A plain PDF fixture or artifact name. */
export function pdfName(value: string) {
  if (!/^[^/\\\0]+\.pdf$/i.test(value)) throw new Error("Expected a PDF filename");
  return value;
}

/** @param args CLI tokens. @returns Validated options and command operands. */
export function parse(args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      json: { type: "boolean" },
      url: { type: "string" },
      device: { type: "string", default: "desktop" },
      pdf: { type: "string" },
      out: { type: "string" },
      dev: { type: "boolean" },
      runs: { type: "string", default: "3" },
      project: { type: "string" },
      "fail-fast": { type: "boolean" },
    },
  });
  const [command, ...operands] = positionals;
  if (!command || !isCommand(command)) throw new Error(usage);
  const count = commandArity[command];
  if (count === "steps" ? !operands.length : operands.length !== count) throw new Error(usage);
  if (command === "ci" && !/^[^-\s\p{Cc}][^\s\p{Cc}]*$/u.test(operands[0] ?? "")) {
    throw new Error("Expected a PR number or branch name that does not start with '-'");
  }
  if (command === "bench" && values.pdf !== undefined) throw new Error("bench uses large-1000-pages.pdf");
  if (command !== "bench" && values.dev) throw new Error("--dev is only valid for bench");
  const { device } = values;
  if (device !== "desktop" && device !== "pixel-7" && device !== "iphone") throw new Error("Unknown device " + device);
  const runs = Number(values.runs);
  if (!Number.isSafeInteger(runs) || runs < 1) throw new Error("--runs must be a positive integer");
  return { command, operands, ...values, device, runs, pdf: values.pdf && pdfName(values.pdf) };
}
