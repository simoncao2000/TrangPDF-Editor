import { expect, test } from "bun:test";
import { parse, parseSteps } from "./args";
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
