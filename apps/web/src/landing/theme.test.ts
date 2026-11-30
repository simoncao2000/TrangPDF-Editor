/// <reference types="bun" />

import { expect, test } from "bun:test";
import { advanceTheme } from "./theme";

const key = "trangpdf-theme";

test.each([
  [undefined, "light"],
  ["light", "dark"],
  ["dark", undefined],
] as const)("advances the saved theme from %s to %s", (saved, next) => {
  const stored = new Map(saved ? [[key, saved]] : []);
  const html = { dataset: saved ? { theme: saved } : {} };
  advanceTheme(html, {
    localStorage: {
      setItem: stored.set.bind(stored),
      removeItem: stored.delete.bind(stored),
    },
  });
  expect(html.dataset).toEqual(next ? { theme: next } : {});
  expect(stored.get(key)).toBe(next);
});
