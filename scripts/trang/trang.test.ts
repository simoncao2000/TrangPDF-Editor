import { expect, test } from "bun:test";
import { parse, parseSteps, viewportSize } from "./args";
import { parseFailures } from "./ci";

import { portState } from "./server";

/** @returns Nothing. */
function parsesFlags() {
  const input = parse(["do", "--device", "pixel-7", "--json", "aria", "type", "open", "aria", "toolbar:Tools"]);
  expect(input).toMatchObject({ command: "do", device: "pixel-7", json: true });
  expect(parseSteps(input.operands)).toEqual([
    { verb: "aria", args: [] },
    { verb: "type", args: ["open"] },
    { verb: "aria", args: ["toolbar:Tools"] },
  ]);
}

test("parses command flags and consumes step operands in order", parsesFlags);

/** @returns Nothing. */
function rejectsInvalidInput() {
  expect(
    /** @returns The parsed result or a validation error. */ () => parse(["do", "--device", "tablet", "aria"]),
  ).toThrow("Unknown device");
  expect(
    /** @returns The parsed result or a validation error. */ () => parse(["do", "--pdf", "../x.pdf", "aria"]),
  ).toThrow("Expected a PDF filename");
  expect(/** @returns The parsed result or a validation error. */ () => parse(["bench", "--runs", "0"])).toThrow(
    "positive integer",
  );
  expect(/** @returns The parsed result or a validation error. */ () => parseSteps(["drag", "text:From"])).toThrow(
    "Missing operand",
  );
  expect(/** @returns The parsed result or a validation error. */ () => parse(["unknown"])).toThrow("Usage:");
  expect(/** @returns The parsed result or a validation error. */ () => parse(["bench", "--pdf", "text.pdf"])).toThrow(
    "large-1000-pages.pdf",
  );
}

test("rejects invalid flags, fixtures and missing step operands", rejectsInvalidInput);

/** @returns Once the listener is stopped. */
async function checksPortState() {
  let editor = false;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    /** @param request HTTP request. @returns A sample editor or foreign response. */
    fetch(request) {
      if (editor && new URL(request.url).pathname === "/app") {
        return new Response('<title>TrangPDF</title><script src="/editor-gestures.js"></script>');
      }
      return new Response("<title>TrangPDF</title>");
    },
  });
  const url = server.url.href;
  try {
    expect(await portState(url)).toMatchObject({ port: "foreign" });
    editor = true;
    expect(await portState(url)).toMatchObject({ port: "ours", root: process.cwd() });
  } finally {
    await server.stop(true);
  }
  expect(await portState(url)).toMatchObject({ port: "free", root: null });
}

test("distinguishes an editor, foreign listener and released port", checksPortState);

/** @returns Nothing. */
function checksViewportStep() {
  expect(parseSteps(["viewport", "320x640", "shot", "small"])).toEqual([
    { verb: "viewport", args: ["320x640"] },
    { verb: "shot", args: ["small"] },
  ]);
  expect(viewportSize("320x640")).toEqual({ width: 320, height: 640 });
  expect(/** @returns A validation error. */ () => viewportSize("0x640")).toThrow("Expected viewport dimensions");
}

test("parses viewport steps and rejects invalid sizes", checksViewportStep);

/** @returns Nothing. */
function parsesCiFailures() {
  const playwright = "[desktop] › edit.spec.ts:7:3 › saves text";
  const log = [
    "e2e\tRun tests\t2026-12-02T10:30:00.123Z \u001b[31m1) " + playwright + "\u001b[0m",
    "2026-12-02T10:30:00Z (fail) opens PDF [1ms]",
    "error: missing fixture",
    "##[error]Process completed with exit code 1.",
    playwright,
    "ordinary output",
  ].join("\n");
  expect(parseFailures(log)).toEqual([
    playwright,
    "(fail) opens PDF [1ms]",
    "error: missing fixture",
    "##[error]Process completed with exit code 1.",
  ]);
  const longErrors = Array.from(
    { length: 11 },
    /** @param _ Empty entry. @param index Error index. @returns A long error line. */
    (_, index) => "error: " + index + " " + "x".repeat(200),
  );
  expect(parseFailures(longErrors.join("\n"))).toEqual(
    longErrors.slice(0, 10).map(
      /** @param line Error line. @returns Short error line. */
      (line) => line.slice(0, 160),
    ),
  );
}

test("extracts, deduplicates and caps CI failures", parsesCiFailures);
