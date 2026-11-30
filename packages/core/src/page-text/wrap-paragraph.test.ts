import { describe, expect, it } from "bun:test";
import type { TextRun } from "./page-text";
import { joinLineRuns, runWidthKey, wrapParagraph, wrapProbes } from "./wrap-paragraph";

const BLACK = { r: 0, g: 0, b: 0 };
const EM = 0.5;

/** @param text The text. @param over Style overrides. @returns A run. */
function run(text: string, over: Partial<TextRun> = {}): TextRun {
  return {
    text,
    fontFamily: "Helvetica",
    fontSize: 10,
    color: BLACK,
    bold: false,
    italic: false,
    underline: false,
    ...over,
  };
}

/** @param probe A run to measure. @returns Half an em per character. */
const measure = (probe: TextRun) => probe.text.length * probe.fontSize * EM;

/** @param runs Runs. @param width Line width. @param rest Width of later lines. @returns The wrapped line texts. */
function wrapped(runs: TextRun[], width: number, rest = width) {
  const lines = wrapParagraph(runs, { firstWidth: width, restWidth: rest }, measure);
  return lines?.map((line) => line.map(({ text }) => text).join(""));
}

describe("wrapParagraph", () => {
  it("keeps text that fits on one line", () => {
    expect(wrapped([run("one two")], 100)).toEqual(["one two"]);
  });

  it("wraps at spaces and drops the space at the break", () => {
    expect(wrapped([run("aaa bbb ccc ddd")], 40)).toEqual(["aaa bbb", "ccc ddd"]);
  });

  it("lets a word longer than the line overflow on its own line", () => {
    expect(wrapped([run("hi extraordinarily ok")], 30)).toEqual(["hi", "extraordinarily", "ok"]);
  });

  it("keeps each style across a wrap", () => {
    const lines = wrapParagraph(
      [run("aaa "), run("bbb ccc", { bold: true })],
      { firstWidth: 40, restWidth: 40 },
      measure,
    )!;
    expect(lines.map((line) => line.map(({ text, bold }) => [text, bold]))).toEqual([
      [
        ["aaa ", false],
        ["bbb", true],
      ],
      [["ccc", true]],
    ]);
  });

  it("keeps pieces of one word in different styles together", () => {
    expect(wrapped([run("aa"), run("bb", { bold: true }), run(" cc")], 25)).toEqual(["aabb", "cc"]);
  });

  it("gives later lines their own width for a hanging indent", () => {
    expect(wrapped([run("aaa bbb ccc ddd eee")], 40, 25)).toEqual(["aaa bbb", "ccc", "ddd", "eee"]);
  });

  it("fails when a run cannot be measured", () => {
    expect(wrapParagraph([run("a b")], { firstWidth: 9, restWidth: 9 }, () => null)).toBeNull();
  });

  it("asks only for the runs it lists", () => {
    const runs = [run("aa bb aa")];
    const probes = new Set(wrapProbes(runs).map((probe) => runWidthKey(probe) + probe.text));
    wrapParagraph(runs, { firstWidth: 20, restWidth: 20 }, (probe) => {
      expect(probes.has(runWidthKey(probe) + probe.text)).toBe(true);
      return measure(probe);
    });
    expect(probes.size).toBe(3);
  });
});

describe("joinLineRuns", () => {
  it("joins lines with a space", () => {
    expect(
      joinLineRuns([[run("one")], [run("two")]])
        .map(({ text }) => text)
        .join(""),
    ).toBe("one two");
  });

  it("joins a hyphenated word without a space", () => {
    expect(
      joinLineRuns([[run("com-")], [run("plete")]])
        .map(({ text }) => text)
        .join(""),
    ).toBe("com-plete");
  });

  it("keeps a dash that stands alone", () => {
    expect(
      joinLineRuns([[run("a -")], [run("b")]])
        .map(({ text }) => text)
        .join(""),
    ).toBe("a - b");
  });
});
